import { CLIFF_JUMP } from '../data/cliffJump';
import { castProgress, CastStage, inTransit, unfolding } from '../ecs/casting';
import { jumping } from '../ecs/jumping';
import { castAbility, castStage, castTarget, digState, draggedSince, draggedUntil, jammedUntil, jumpFromX, jumpFromY, jumpLength, jumpTime, jumpToX, jumpToY, zoneState, zoneX, zoneY } from '../ecs/components';
import { BILE_FLIGHT, faster } from '../data/castTimes';
import { CommandType } from '../input/CommandQueue';
import type { MapData } from '../map/MapData';
import { Vector3 } from 'three';
import {
  AUTO_TURRET, BuildingType, BuildState, BURROW_TIME, UNBURROW_TIME, CommandMode, Faction, INJECT_LARVA_TIME, isHatchType, KD8_DELAY, LOCUST, MAX_ENTITIES, MINERAL_PER_PATCH, MULE_LIFETIME, ResourceType, SIEGE_PACK_TIME, SiegeMode, TILE_SIZE, UnitType, WorkerState,
} from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { LIBERATOR_AREA, MINE_AREA, reachOf, THOR_AREA } from '../data/areas';
import { flightOver } from '../data/missiles';
import { bodyGap, gapToPoint } from '../ecs/bodies';
import {
  shotAir, shotArrive, shotAway, shotCount, shotDamage, shotForm, shotFrom, shotFromX, shotFromY, shotId, shotIndex, shotLaunch, shotOwner, shotStructure, shotTarget,
  shotToX, shotToY, shotWeapon, shotX, shotY,
} from '../systems/Shots';
import { damagePoint, volleyInUse, weaponCooldown, weaponRange } from '../systems/weapons';
import {
  addonEid, addonHost, atkCooldown, atkDamage, atkLastTime, bileLandTime, blowTarget, boostEndTime, cargoCount, lockOnEndTime, lockOnTarget, BUILDING, builderEid, buildingType, buildProgress, buildState, burrowed, cloaked, commandMode, deathTime,
  depotLowered, energy, expiresAt, faction, HEALTH, hellbatMode, hpCurrent, hpMax, injectTimer, isAir, kd8LandTime, labResearch, larvaCount, loadedInto, morphProgress, morphTarget, morphTimeTotal, moveSpeed,
  POSITION, posX, posY, PROD_QUEUE_MAX, prodProgress, prodQueue, prodQueueLen, prodQueueProgress, prodQueueTimeTotal, prodSlot2Progress, prodSlot2TimeTotal, prodSlot2UnitType, prodTimeTotal,
  prodUnitType, RESOURCE, vanished, resourceRemaining, resourceType, revealed, siegeMode, siegeTransitionEnd, snipeEnd, stimEndTime, targetEntity, thorMode, unitType, UNIT_TYPE, upgradeProgress, upgradeTimeTotal, upgradingTo,
  workerCarrying, workerState, workerTargetEid, movePathIndex, RENDERABLE, eggHome, eggSpot,
} from '../ecs/components';
import { hasComponentsIncludingDead, type World } from '../ecs/world';
import { tumorReady } from '../systems/CreepTumorSystem';
import { inSight, isTileVisible } from '../systems/FogSystem';
import { isAddon, MOBILE_FORMS } from '../data/mobileStructures';
import { broodSpot, forEachEgg } from '../systems/Eggs';
import { memories, memoryOf, seenAt } from '../systems/Memory';
import { takesMoves } from '../systems/MobileStructures';
import { activeScans } from '../systems/OrbitalSystem';
import { UPGRADE_RESEARCH_OFFSET } from '../systems/UpgradeSystem';
import { isZergStructure, LANDS_WHEN_ALTERNATE, propModel, SLOW_TURN, structureModel, TURRETED, unitModel } from './entityModels';
import { chainedAttack, contactTime, HALF_TICK, lungeFor, squareEdge, STALE, THROW_TIME, travelTime, usualReach } from './fx/attackTiming';
import { EGGS, Injection, lumpLands } from './fx/Injection';
import { Wounds, WOUNDS, woundsAt } from './fx/Wounds';
import { patchRim, patchYaw, type Reach, reachFor, type Tool, TOOLS } from './fx/mining';
import { type AttackShot, type CombatEffects, GLAIVE_SHRINKS } from './fx/CombatEffects';
import { Decal, type GroundDecals } from './fx/GroundDecals';
import type { GroundLines } from './fx/GroundLines';
import { HitFlash, hitStrength, Tint } from './fx/HitFlash';
import { substanceOf, type Substance } from './fx/matter';
import type { Particles } from './fx/Particles';
import { Ruins, Stuff } from './fx/Ruins';
import { type Casters, Spells } from './fx/Spells';
import { isMelee, weaponLook } from './fx/weapons';
import { beddedAt, formOf, sizeOf } from './growth';
import { type AnimState, blow, coil, type Model, smooth, transformPoint } from './kit';
import { type InstanceLook, type ModelField, RIPPLE } from './ModelField';
import { teamColor } from './TeamColors';
import { ended } from './production';
import { FLYER_LAYER } from './UnitMaterial';
import type { WorldCamera } from './WorldCamera';
import type { TerrainField } from './world/TerrainField';

const DEFAULT_HOVER = 2.6;
/**
 * `meta.hover` of the flyers goes by kind, heavy ones low and light ones high, and each keeps a little above or below its kind. So those in
 * a heap never cut through each other, and the upper ones throw their shadows on the lower. Tiles.
 */
const OWN_HEIGHT = 0.22;
/** Height from which the falls in the death poses were measured, if not from the usual one. */
const FALLS_FROM: Partial<Record<number, number>> = { [UnitType.Battlecruiser]: 3, [UnitType.BroodLord]: 2.7, [UnitType.Liberator]: 2.7, [UnitType.Raven]: 2.7 };
/** Share of the death by which a flyer has struck the ground. */
const FALLEN = 0.72;
/** Height over the ground at which flyers are in full light; those under it are darker. */
const LIT_FROM = 3.7;
/** Tiles per second at which a flyer of a new kind climbs or sinks to its height. */
const CLIMB = 0.5;
const TELEPORT_TILES = 2.5;
const CORPSE_SECONDS = 1.1;
const CORPSE_SINK_SECONDS = 1.2;
/** Seconds before contact at which a swing that is seen on its way begins. */
const SWING_LEAD = 0.07;
/** A unit raises its weapon when its target is this close to its range, in pixels. */
const READY_MARGIN = TILE_SIZE;
/** How far the models of flying structures raise themselves, in tiles. */
const FLIGHT_HEIGHT = 1.7;
/** A shot out of the fog comes into view this far from its target. */
const VEIL_TILES = 3;
/** A visible hit is expected this long after a shot; until then a loss of health does not flash by itself. */
const FLIGHT_ALLOWANCE = 0.6;
/** Share of the way a foot covers on the rim of the body when it turns on the spot. */
const TURN_STEP = 0.6;
/** Tiles walked per radian of turning where the feet stand far outside the body. */
const WIDE_STANCE: Readonly<Record<number, number>> = { [UnitType.Lurker]: 0.77 };
/** A Baneling's damage and splash come at once, so its skin is already tearing when they do. */
const SKIN_TEARS = 0.05;
/** Progress of the transformation at which the siege legs hit the ground, as in the model, and at which a Viking does. */
const LEGS_DOWN = 0.34;
const VIKING_DOWN = 0.94;
/** Length of the movement with which something is thrown. */
const CAST_PERIOD = 1;
/** The main gun of a Battlecruiser stays out this long after its shot. */
const YAMATO_GLOW = 0.9;
/** Seconds from a cast to the moment its movement lets go. */
const SPELL_CONTACT = 0.12;
/** Seconds a Viper takes to rear up, spit and come down again. */
const SPIT = 0.5;
/** Seconds a Raven takes to lower a turret, and in which that unfolds, and folds up again at the end. */
const LOWERING = 0.65;
const TURRET_UNFOLDS = 0.6;
/** Seconds in which the pod of a Locust drops to the ground, after which it bursts, and that the empty husk stays when the Locust has left it. */
const POD_FALLS = 0.13;
const POD_BURSTS = 0.55;
const HUSK_STAYS = 1.1;
/** A kill waits this long at most for the shot that did it, and a hit this fresh was the one. */
const DEATH_WAIT = 0.18;
/** Tiles around the impact of a missile in which others are hurt. */
const BLASTS: Partial<Record<number, number>> = { [UnitType.WidowMine]: reachOf(MINE_AREA), [UnitType.Thor]: reachOf(THOR_AREA), [UnitType.Liberator]: reachOf(LIBERATOR_AREA) };

/** 0..1: which part of its way a shot of the rules has behind it. */
function comeOf(i: number): number {
  const done = Math.hypot(shotX[i] - shotFromX[i], shotY[i] - shotFromY[i]);
  const left = shotTarget[i] > 0 ? gapToPoint(shotTarget[i], shotX[i], shotY[i]) : Math.hypot(shotToX[i] - shotX[i], shotToY[i] - shotY[i]);
  return done + left > 0 ? done / (done + left) : 0;
}

/** Radians a second. */
const GLAIVE_SPIN = 27;
const JUST_NOW = 0.03;
const enum Care { None, Feed, Heal }
/** Seconds a Queen is seen to feed a hatchery and to heal. */
const FEED_TIME = 1.7;
const HEAL_TIME = 1.1;
/** Seconds in which a blow that was called off is taken back. Short: whoever gave the order must not notice a delay. */
const TAKEN_BACK = 0.08;
/** Seconds the doors of a Medivac stay open after somebody went in or out. */
const DOORS_OPEN = 0.85;
/** Where engines cough when the gun goes off. */
const STACKS: Readonly<Record<number, { at: NonNullable<Model['meta']['exhausts']>; size: number; delay: number } | undefined>> = {
  [UnitType.SiegeTank]: { at: [{ part: 'hull', at: [0.12, 0.57, -0.95] }, { part: 'hull', at: [-0.12, 0.57, -0.95] }], size: 0.2, delay: 0.03 },
};
/** Glowing pouch under the Queen's jaw, on her part `gland`: her healing comes from there. */
const QUEEN_POUCH: readonly [number, number, number] = [0, 0.86, 0.74];
/** Doors of a structure: seconds they stay open after a unit is done. Production that ends with less than this left was not called off. */
const OPEN_FOR = 1.1;
const ALMOST_DONE = 0.12;
/** What grows in an egg is at work already, so that its lights are on. */
const EGG_LIGHT = 0.75;
/** Seconds in which the maws of a hatchery close after injected larvae have come. */
const BURST_FADE = 0.8;
/** Seconds between the eggs of an injection as they burst, and that a larva is in the air; tiles from the middle of the maw to an egg. */
const HATCH_APART = 0.16;
const LEAP_TIME = 0.6;
const EGG_CIRCLE = 0.75;
const TAU = Math.PI * 2;
const mawHeight = (type: number): number => (type === BuildingType.Hatchery ? 1.42 : type === BuildingType.Lair ? 1.82 : 1.98);
/** An Orbital Command spends at least this much energy at once. */
const ORBITAL_CALL = 30;
/** Share of the way down at which the roof of a Supply Depot meets the ground, and how fast it goes. */
const DEPOT_DOWN = 0.6;
const DEPOT_SPEED = 1.3;
/** Seconds a MULE unfolds after its landing, and in which it tires before it leaves. */
const MULE_UNFOLDS = 1;
const MULE_TIRES = 8;
/** The crew of a Bunker stays at the slits this long after a shot. */
const AT_THE_SLITS = 1.4;
/** Their tracers are finer than in the open. */
const BUNKER_SLENDER = 0.8;
const MOST_MUZZLES = 24;
/** Their spells leave at once, so the movement that goes with one is quick. */
const SPELLCASTERS = new Set<number>([UnitType.Viper, UnitType.Raven, UnitType.Infestor]);
/** Engines that burn orange instead of blue, as their models show them. */
const WARM_ENGINES = new Set<number>([UnitType.Battlecruiser, UnitType.Liberator, UnitType.SiegeTank, UnitType.Hellion, UnitType.Cyclone, UnitType.Thor]);
/** Walkers heavy enough to raise dust with every step. */
/** Seconds in which a cloak closes, and how glassy a unit in the ground gets. */
const VEIL_TIME = 0.4;
const DUG_IN_VEIL = 0.5;
/** Tiles before the rim of a patch at which a tool counts as in it. */
const BITES_WITHIN = 0.08;
const HEAVY = new Set<number>([UnitType.Thor, UnitType.Ultralisk]);

/** Joints of a Spine Crawler's arm, from the body to the spear. */
const ARM = ['arm0', 'arm1', 'arm2', 'arm3', 'arm4', 'arm5'];
const ARM_JOINTS = ARM.length;

/** Abilities that hold something with the mouth or let it run out of it. */
const HELD_OPEN = new Set<number>([CommandType.Abduct, CommandType.ViperConsume, CommandType.NeuralParasite, CommandType.CausticSpray]);
/** Tiles that prey is lifted on its way to a Viper. */
const DRAG_HEIGHT = 0.9;

/**
 * How a flyer gives way to a push: seconds until it does, radians for each tile per second forwards and sideways, and the most it leans. It comes on top of what the
 * models do by themselves; those of the Terrans and the Mutalisk already pitch, so their share is smaller.
 */
interface Sway { after: number; pitch: number; bank: number; most: number }
const USUAL_SWAY: Sway = { after: 0.2, pitch: 0.1, bank: 0.12, most: 0.26 };
const SWAY: Partial<Record<number, Sway>> = {
  [UnitType.Mutalisk]: { after: 0.1, pitch: 0.07, bank: 0.2, most: 0.42 }, [UnitType.Viking]: { after: 0.13, pitch: 0.12, bank: 0.17, most: 0.36 },
  [UnitType.Banshee]: { after: 0.15, pitch: 0.06, bank: 0.14, most: 0.28 }, [UnitType.Medivac]: { after: 0.18, pitch: 0.04, bank: 0.1, most: 0.2 },
  [UnitType.Raven]: { after: 0.18, pitch: 0.05, bank: 0.1, most: 0.2 }, [UnitType.Liberator]: { after: 0.22, pitch: 0.05, bank: 0.1, most: 0.2 },
  [UnitType.Corruptor]: { after: 0.16, pitch: 0.12, bank: 0.13, most: 0.3 }, [UnitType.Viper]: { after: 0.15, pitch: 0.12, bank: 0.13, most: 0.3 },
  [UnitType.BroodLord]: { after: 0.34, pitch: 0.12, bank: 0.1, most: 0.16 }, [UnitType.Overlord]: { after: 0.45, pitch: 0.12, bank: 0.1, most: 0.14 },
  [UnitType.OverlordTransport]: { after: 0.45, pitch: 0.12, bank: 0.1, most: 0.14 },
  [UnitType.Battlecruiser]: { after: 0.55, pitch: 0.05, bank: 0.06, most: 0.07 },
};
const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

const enum Attack { None, Started, Swinging }

interface Corpse {
  model: Model; x: number; y: number; z: number; yaw: number; start: number; faction: number; seed: number; air: boolean; alt: number; stride: number;
  /** Seconds in which it sinks: among many dead less, or they would lie in heaps between the living. */
  sinks: number;
  /** How much higher it flew than its death pose falls. */
  over: number;
}

export interface FrameContext {
  world: World;
  playerFaction: Faction;
  /** Interpolated simulation time in seconds. */
  time: number;
  /** Interpolation between the last two ticks. */
  alpha: number;
  /** Simulation seconds since the previous frame. */
  dt: number;
  fogEnabled: boolean;
}

function approach(current: number, target: number, step: number): number {
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}

/** The longer side of a footprint, in tiles. */
const widthOf = (type: number): number => Math.max(BUILDING_DEFS[type]?.tileWidth ?? 1, BUILDING_DEFS[type]?.tileHeight ?? 1);

/** Tells units of one kind apart in their movements. */
const seedOf = (eid: number): number => ((eid * 73) % 97) / 97;

/** Done part of a job of which `left` seconds remain. */
const share = (left: number, total: number): number => (total > 0 ? Math.max(0, Math.min(1, 1 - left / total)) : 0);

const fraction = (v: number): number => v - Math.floor(v);

function wrapAngle(a: number): number {
  return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
}

/** Which body stands for a unit: its type, and whether it is in a cocoon. */
const bodyOf = (eid: number): number => unitType[eid] + 256 * morphTarget[eid];

/** Turns simulation state into posed, lit models, and answers "what is under the cursor". */
export class EntityRenderer implements Casters {
  // Interpolated draw state, indexed by entity
  readonly x = new Float32Array(MAX_ENTITIES);
  readonly z = new Float32Array(MAX_ENTITIES);
  readonly y = new Float32Array(MAX_ENTITIES);
  /** Model height and radius actually used this frame. */
  readonly height = new Float32Array(MAX_ENTITIES);
  readonly radius = new Float32Array(MAX_ENTITIES);
  /** 1 when the entity was drawn this frame. */
  readonly drawn = new Uint8Array(MAX_ENTITIES);
  private readonly previousX = new Float32Array(MAX_ENTITIES);
  private readonly previousY = new Float32Array(MAX_ENTITIES);
  private readonly yaw = new Float32Array(MAX_ENTITIES);
  private readonly turn = new Float32Array(MAX_ENTITIES);
  private readonly stride = new Float32Array(MAX_ENTITIES);
  private readonly move = new Float32Array(MAX_ENTITIES);
  private readonly combat = new Float32Array(MAX_ENTITIES);
  private readonly aim = new Float32Array(MAX_ENTITIES);
  private readonly alt = new Float32Array(MAX_ENTITIES);
  private readonly work = new Float32Array(MAX_ENTITIES);
  private readonly busy = new Float32Array(MAX_ENTITIES);
  private readonly aloft = new Float32Array(MAX_ENTITIES);
  /** When something was last seen to hit it, and since when it has been dead without having fallen yet. */
  private readonly struckAt = new Float32Array(MAX_ENTITIES);
  private readonly dyingSince = new Float32Array(MAX_ENTITIES);
  private readonly lock = new Float32Array(MAX_ENTITIES);
  /** Medivac: its load in the last frame, and until when its doors stay open. */
  private readonly lastCargo = new Uint8Array(MAX_ENTITIES);
  private readonly doorsUntil = new Float32Array(MAX_ENTITIES);
  /** Where in the bone matrices of this frame the unit was written. */
  private readonly boneOffset = new Int32Array(MAX_ENTITIES);
  /** What a Queen is doing for others: until when, which of the two, and for whom. */
  private readonly careUntil = new Float32Array(MAX_ENTITIES);
  private readonly care = new Uint8Array(MAX_ENTITIES);
  private readonly careFor = new Int32Array(MAX_ENTITIES);
  private readonly lastEnergy = new Float32Array(MAX_ENTITIES);
  /** When the last spell was cast and where to, and when a Raven last lowered a turret. */
  private readonly castAt = new Float32Array(MAX_ENTITIES);
  private readonly castX = new Float32Array(MAX_ENTITIES);
  private readonly castZ = new Float32Array(MAX_ENTITIES);
  /** When and where the pod of a Locust came down. */
  private readonly landedAt = new Float32Array(MAX_ENTITIES).fill(-99);
  private readonly podX = new Float32Array(MAX_ENTITIES);
  private readonly podZ = new Float32Array(MAX_ENTITIES);
  private readonly podYaw = new Float32Array(MAX_ENTITIES);
  private readonly loweredAt = new Float32Array(MAX_ENTITIES);
  private readonly lastInject = new Float32Array(MAX_ENTITIES);
  /** 1 for a Bunker with troops in it and for a gas building that workers gather from; and who of the crew fired last. */
  private readonly manned = new Uint8Array(MAX_ENTITIES);
  private readonly gunner = new Int32Array(MAX_ENTITIES);
  /** Structures: time left on both production slots in the last frame, until when the doors are open and how far, research, larvae bursting out, last scan. */
  private readonly lastProduction = new Float32Array(MAX_ENTITIES);
  private readonly lastSecond = new Float32Array(MAX_ENTITIES);
  private readonly openUntil = new Float32Array(MAX_ENTITIES);
  private readonly open = new Float32Array(MAX_ENTITIES);
  private readonly research = new Float32Array(MAX_ENTITIES);
  private readonly larvaBurst = new Float32Array(MAX_ENTITIES);
  /** When the last injection was ripe. */
  private readonly hatchedAt = new Float32Array(MAX_ENTITIES);
  private readonly scannedAt = new Float32Array(MAX_ENTITIES);
  /** Drawn speed in tiles per second. */
  readonly velocityX = new Float32Array(MAX_ENTITIES);
  readonly velocityZ = new Float32Array(MAX_ENTITIES);
  readonly found = new Int32Array(64);
  private readonly flash = new HitFlash();
  private readonly ruins = new Ruins();
  /** Until when a blow or shot is on its way to this body. */
  /** The weapon in use fires missiles that the rules keep track of. */
  private readonly missiles = new Uint8Array(MAX_ENTITIES);
  /** Spine Crawlers: when the arm was last on its way out. */
  private readonly armAt = new Float32Array(MAX_ENTITIES);
  private readonly expected = new Float32Array(MAX_ENTITIES);
  private readonly phase = new Uint8Array(MAX_ENTITIES);
  private readonly victim = new Int32Array(MAX_ENTITIES);
  /** When a blow was last called off, and how far it had got, in seconds. */
  private readonly calledOff = new Float32Array(MAX_ENTITIES);
  private readonly windup = new Float32Array(MAX_ENTITIES);
  private readonly chained = new Uint8Array(MAX_ENTITIES);
  /** Seconds by which the last shot left before its damage. */
  private readonly lead = new Float32Array(MAX_ENTITIES);
  private readonly attacks = new Uint16Array(MAX_ENTITIES);
  /** Flyers: their speed as it was a moment ago, and that once more; what lies between the two is the push they feel. */
  private readonly windX = new Float32Array(MAX_ENTITIES);
  private readonly windZ = new Float32Array(MAX_ENTITIES);
  private readonly lateX = new Float32Array(MAX_ENTITIES);
  private readonly lateZ = new Float32Array(MAX_ENTITIES);
  /** Shift towards the target when a blow lands. */
  private readonly lungeX = new Float32Array(MAX_ENTITIES);
  private readonly veil = new Float32Array(MAX_ENTITIES);
  private readonly hover = new Float32Array(MAX_ENTITIES);
  /** Frame in which `veil` was last kept up. */
  private readonly veiledAt = new Int32Array(MAX_ENTITIES);
  private readonly lungeZ = new Float32Array(MAX_ENTITIES);
  /** How far a miner is drawn from its place when it is at work, and the scratch for it. */
  private readonly minesAtX = new Float32Array(MAX_ENTITIES);
  private readonly minesAtZ = new Float32Array(MAX_ENTITIES);
  private readonly reach: Reach = { x: 0, z: 0 };
  private readonly shot: AttackShot = {
    look: weaponLook(0, 0, false), attacker: 0, target: 0, muzzles: new Float32Array(MOST_MUZZLES * 3), muzzleCount: 0, count: 0, veiled: false, airborne: false, due: 0, damage: 0, range: 0, x: 0, y: 0, z: 0, radius: 0, slender: 1,
  };
  private world!: World;
  private time = 0;
  /** Frame in which each entity was last drawn: `drawn` is still being filled while effects ask who is near. */
  private readonly lastFrame = new Uint32Array(MAX_ENTITIES);
  private frame = 1;
  private fogEnabled = false;
  private playerFaction = 0;
  private readonly lastHp = new Float32Array(MAX_ENTITIES);
  /** What was drawn last under this number: units turn into others and stay who they are. */
  private readonly form = new Uint16Array(MAX_ENTITIES);
  private readonly lastAttack = new Float32Array(MAX_ENTITIES);
  private readonly generation = new Int32Array(MAX_ENTITIES).fill(-1);
  private readonly constructing = new Uint8Array(MAX_ENTITIES);
  private corpses: Corpse[] = [];
  private effects!: CombatEffects;
  private decals!: GroundDecals;
  private spells!: Spells;
  private injection!: Injection;
  private wounds!: Wounds;
  /** Structures of the swarm: open wounds, blood on the ground (0..1), and when that was last worked out. */
  private readonly torn = new Float32Array(MAX_ENTITIES);
  private readonly spilt = new Float32Array(MAX_ENTITIES);
  private readonly bledAt = new Float32Array(MAX_ENTITIES);
  private field!: TerrainField;
  private map!: MapData;
  /** Middles of the geysers with gas works on them this frame; those are not drawn. */
  private readonly tapped = new Set<number>();
  private sparkClock = 0;

  private readonly state: AnimState = {
    time: 0, seed: 0, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, contactAt: 0.119, chained: 1, combat: 0, cast: 0, aim: 0, aloft: 0, lock: 0, alt: 0, work: 0, cargo: 0,
    death: 0, build: 1, busy: 0, open: 0, sinceOpen: 99, progress: 0, research: 0, sinceScan: 99, health: 1,
  };
  private readonly look: { -readonly [K in keyof InstanceLook]: InstanceLook[K] } = { team: teamColor(0) };
  /** Paint of the unit being drawn: a little lighter or darker than that of its neighbours, so that a crowd is not one surface. */
  private readonly paint: [number, number, number] = [0, 0, 0];
  private readonly point = new Vector3();
  private readonly spot = { x: 0, z: 0 };

  constructor(private readonly models: ModelField, private readonly view: WorldCamera) {
    view.pickEntity = (sx, sy, tolerance, accept) => this.pick(sx, sy, tolerance, accept);
    view.entityScreenBounds = (eid) => this.screenBounds(eid);
  }

  attach(map: MapData, field: TerrainField, effects: CombatEffects, decals: GroundDecals, lines: GroundLines, particles: Particles): void {
    this.map = map;
    this.field = field;
    this.effects = effects;
    effects.attach(this);
    this.decals = decals;
    this.injection = new Injection(particles, effects.bursts);
    this.wounds = new Wounds(particles, effects.bursts, decals, this.models);
    this.spells = new Spells(particles, decals, lines, field, effects, this);
  }

  /** Call right before each simulation tick. */
  capturePositions(world: World): void {
    const n = world.nextEid;
    this.previousX.set(posX.subarray(0, n));
    this.previousY.set(posY.subarray(0, n));
  }

  /** It is another unit from here on, in the same place: its health and its attacks do not go on from those of the old one. */
  private changeForm(eid: number): void {
    this.form[eid] = bodyOf(eid);
    this.lastHp[eid] = hpCurrent[eid];
    this.lastAttack[eid] = atkLastTime[eid];
    this.phase[eid] = Attack.None;
    this.expected[eid] = this.victim[eid] = this.chained[eid] = this.attacks[eid] = 0;
    this.move[eid] = this.combat[eid] = this.aim[eid] = this.alt[eid] = this.work[eid] = this.busy[eid] = 0;
  }

  private reset(world: World, eid: number): void {
    this.generation[eid] = world.generation[eid];
    this.previousX[eid] = posX[eid];
    this.previousY[eid] = posY[eid];
    this.x[eid] = posX[eid] / TILE_SIZE;
    this.z[eid] = posY[eid] / TILE_SIZE;
    // New units face the camera, slightly varied
    this.yaw[eid] = ((eid * 37) % 100) / 100 - 0.5;
    this.turn[eid] = 0;
    // Nobody marches in step
    this.stride[eid] = ((eid * 37) % 89) / 89 * 4;
    this.minesAtX[eid] = this.minesAtZ[eid] = 0;
    this.flash.reset(eid);
    this.lastCargo[eid] = cargoCount[eid];
    this.boneOffset[eid] = -1;
    this.aloft[eid] = this.lock[eid] = this.struckAt[eid] = this.dyingSince[eid] = this.doorsUntil[eid] = this.careUntil[eid] = this.care[eid] = this.careFor[eid] = 0;
    this.lastProduction[eid] = this.lastSecond[eid] = this.openUntil[eid] = this.open[eid] = this.research[eid] = this.larvaBurst[eid] = 0;
    this.hatchedAt[eid] = this.scannedAt[eid] = this.castAt[eid] = this.landedAt[eid] = this.loweredAt[eid] = this.calledOff[eid] = -99;
    this.windX[eid] = this.windZ[eid] = this.lateX[eid] = this.lateZ[eid] = 0;
    this.lastEnergy[eid] = energy[eid];
    this.lastInject[eid] = injectTimer[eid];
    this.changeForm(eid);
    this.torn[eid] = this.spilt[eid] = 0;
    this.bledAt[eid] = -99;
    this.height[eid] = 0;
    this.lastFrame[eid] = 0;
  }

  private resetState(time: number, eid: number): AnimState {
    const s = this.state;
    s.seed = seedOf(eid);
    s.time = time + s.seed * 7;
    s.move = 0; s.stride = 0; s.turn = 0; s.sinceAttack = 99; s.attackPeriod = 1; s.contactAt = 0.119; s.chained = 1; s.combat = 0; s.aim = 0; s.aloft = 0; s.lock = 0; s.alt = 0; s.work = 0; s.cargo = 0;
    s.cast = castProgress(eid, time);
    s.death = 0; s.build = 1; s.busy = 0; s.open = 0; s.sinceOpen = 99; s.progress = 0; s.research = 0; s.sinceScan = 99; s.health = 1;
    return s;
  }

  private resetLook(owner: number): typeof this.look {
    const l = this.look;
    l.team = teamColor(owner);
    l.clipY = undefined;
    l.fade = l.flash = l.shimmer = l.veil = 0;
    l.flashTint = 0;
    return l;
  }

  render(ctx: FrameContext): void {
    const { world } = ctx;
    this.world = world;
    this.time = ctx.time;
    this.frame++;
    this.fogEnabled = ctx.fogEnabled;
    this.playerFaction = ctx.playerFaction;
    this.wounds.begin();
    this.drawn.fill(0);
    this.constructing.fill(0, 0, world.nextEid);
    this.manned.fill(0, 0, world.nextEid);
    this.gunner.fill(0, 0, world.nextEid);
    this.sparkClock += ctx.dt;
    this.tapped.clear();
    const needed = POSITION | HEALTH;
    for (let eid = 1; eid < world.nextEid; eid++) {
      // Before anybody is drawn, so that a body knows that a visible blow is on its way when its health drops
      if (this.form[eid] !== bodyOf(eid) && this.generation[eid] === world.generation[eid]) this.changeForm(eid);
      if (atkLastTime[eid] !== this.lastAttack[eid] && this.generation[eid] === world.generation[eid]) this.noteAttack(eid);
      if (!hasComponentsIncludingDead(world, eid, BUILDING)) { if (hpCurrent[eid] > 0) this.noteCrew(eid); continue; }
      if (hpCurrent[eid] > 0 && (buildingType[eid] === BuildingType.Refinery || buildingType[eid] === BuildingType.Extractor)) {
        this.tapped.add(Math.floor(posY[eid] / TILE_SIZE) * this.map.cols + Math.floor(posX[eid] / TILE_SIZE));
      }
      if (this.lastInject[eid] > 0 && injectTimer[eid] !== this.lastInject[eid] && ctx.time >= this.lastInject[eid] - 0.1) { this.larvaBurst[eid] = 1; this.hatchedAt[eid] = ctx.time; }
      this.lastInject[eid] = injectTimer[eid];
      if (buildState[eid] === BuildState.UnderConstruction && builderEid[eid] > 0 && hpCurrent[eid] > 0) this.constructing[builderEid[eid]] = 1;
    }
    const seen = this.view.visibleTiles(5);
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponentsIncludingDead(world, eid, needed)) continue;
      if (this.generation[eid] !== world.generation[eid]) this.reset(world, eid);
      const dead = deathTime[eid] > 0 || hpCurrent[eid] <= 0;
      this.interpolate(eid, ctx.alpha);
      const x = this.x[eid];
      const z = this.z[eid];
      const onScreen = x > seen.left && x < seen.right && z > seen.top && z < seen.bottom;
      if (hasComponentsIncludingDead(world, eid, RESOURCE) && !hasComponentsIncludingDead(world, eid, BUILDING)) {
        if (!dead && onScreen) this.drawResource(ctx, eid);
      } else if (hasComponentsIncludingDead(world, eid, BUILDING)) {
        // A tumor that is still in the air is drawn as what flies
        if (inTransit(eid)) continue;
        if (!this.isVisible(ctx, eid)) {
          // Whatever it does unseen is not made up for when it comes into sight again
          this.lastHp[eid] = hpCurrent[eid];
          this.lastProduction[eid] = this.lastSecond[eid] = 0;
          this.alt[eid] = takesMoves(eid) || burrowed[eid] === 1 || depotLowered[eid] === 1 ? 1 : 0;
        } else if (dead) this.die(ctx, eid, true); else this.drawStructure(ctx, eid, onScreen);
      } else if (hasComponentsIncludingDead(world, eid, UNIT_TYPE | RENDERABLE)) {
        if (loadedInto[eid] > 0 && this.drawn[loadedInto[eid]] === 1 && buildingType[loadedInto[eid]] === BuildingType.Bunker && !dead) this.fireFromBunker(ctx, eid, loadedInto[eid]);
        if (loadedInto[eid] > 0 && !unfolding(eid)) { this.previousX[eid] = posX[eid]; this.previousY[eid] = posY[eid]; continue; }
        if (!this.isVisible(ctx, eid)) { this.trackQuietly(eid); if (onScreen && !dead) this.stir(ctx, eid); continue; }
        if (dead) { if (!this.standsYet(ctx, eid, onScreen)) this.die(ctx, eid, false); } else this.drawUnit(ctx, eid, onScreen);
      }
    }
    if (ctx.fogEnabled) for (const id of memories) this.drawMemory(world, id, seen);
    this.drawCorpses(ctx);
    this.drawShots(ctx);
    this.effects.forEachThrown('brood', this.drawThrown);
    this.effects.forEachThrown('glaive', this.drawGlaive);
    this.spells.render(world, ctx.time, ctx.dt, ctx.alpha);
    this.spells.forEachTossed(this.drawTossed);
  }

  private interpolate(eid: number, alpha: number): void {
    const dx = posX[eid] - this.previousX[eid];
    const dy = posY[eid] - this.previousY[eid];
    const jump = Math.abs(dx) + Math.abs(dy) > TELEPORT_TILES * TILE_SIZE;
    const t = jump ? 1 : alpha;
    this.x[eid] = (this.previousX[eid] + dx * t) / TILE_SIZE;
    this.z[eid] = (this.previousY[eid] + dy * t) / TILE_SIZE;
    this.velocityX[eid] = jump ? 0 : (dx / TILE_SIZE) * 60;
    this.velocityZ[eid] = jump ? 0 : (dy / TILE_SIZE) * 60;
  }

  // ---- Casters, as the spells see them ----

  casts(eid: number, x: number, z: number): void {
    this.castX[eid] = x;
    this.castZ[eid] = z;
    const ability = castAbility[eid];
    // They get ready in poses of their own; the shot of a Yamato is a new cast
    if (unitType[eid] === UnitType.Queen || ability === CommandType.Yamato || ability === CommandType.TacticalJump || ability === CommandType.Snipe) return;
    this.castAt[eid] = this.time;
  }

  watched(eid: number, x: number, z: number): boolean { return !this.fogEnabled || faction[eid] === this.playerFaction || isTileVisible(x * TILE_SIZE, z * TILE_SIZE); }

  /** A turret shows in the energy of the Raven, and in nothing else. */
  private noteTurret(eid: number): void {
    const spent = this.lastEnergy[eid] - energy[eid];
    this.lastEnergy[eid] = energy[eid];
    if (spent > AUTO_TURRET.energy * 0.8 && spent < (AUTO_TURRET.energy + 75) / 2) this.loweredAt[eid] = this.time;
  }

  private trackQuietly(eid: number): void {
    this.lastHp[eid] = hpCurrent[eid];
    this.lastEnergy[eid] = energy[eid];
    if (hpCurrent[eid] <= 0) return;
    this.releaseUnseen(eid);
  }

  /** The attacker is cloaked, dug in, in the fog or off the screen, but its shot still arrives where it can be seen. */
  private releaseUnseen(eid: number): void {
    this.noteAttack(eid);
    if (this.phase[eid] === Attack.None) return;
    const contact = this.firesAt(eid);
    const since = this.time - atkLastTime[eid];
    if (since < contact - HALF_TICK) return;
    this.phase[eid] = Attack.None;
    if (this.missiles[eid] === 1) return;
    const target = this.victim[eid];
    if (since > contact + STALE || target <= 0 || this.height[target] === 0) return;
    const inFog = !this.sees(eid);
    if (inFog && !this.sees(target)) return;
    const { shot } = this;
    this.aimShot(eid, target);
    const ground = this.field.heightAt(this.x[eid], this.z[eid]);
    shot.x = this.x[eid]; shot.z = this.z[eid];
    shot.y = this.elevation(eid, unitModel(unitType[eid])?.meta.hover, ground);
    shot.radius = unitModel(unitType[eid])?.meta.radius ?? 0.5;
    if (inFog) {
      // Out of the dark: it comes into view shortly before it lands, without a flash to give the place away
      const dx = this.x[target] - shot.x;
      const dz = this.z[target] - shot.z;
      const skip = Math.max(0, 1 - VEIL_TILES / Math.max(0.1, Math.hypot(dx, dz)));
      shot.x += dx * skip; shot.z += dz * skip;
      shot.range = Math.min(shot.range, VEIL_TILES + 1);
      shot.veiled = true;
    }
    shot.muzzleCount = 0;
    this.addMuzzle(shot.x, shot.y + 0.5, shot.z);
    this.effects.attack(shot);
  }

  private sees(eid: number): boolean { return !this.fogEnabled || faction[eid] === this.playerFaction || isTileVisible(posX[eid], posY[eid]); }

  private isVisible(ctx: FrameContext, eid: number): boolean {
    const owner = faction[eid];
    // A burrowed tumor is hidden like any burrowed unit. What was scouted and is out of sight again is drawn from memory.
    return owner === ctx.playerFaction || owner === Faction.None || (ctx.fogEnabled ? inSight(eid) : (cloaked[eid] === 0 && burrowed[eid] === 0) || revealed[eid] === 1);
  }

  private drawResource(ctx: FrameContext, eid: number): void {
    const gas = resourceType[eid] === ResourceType.Gas;
    if (gas && this.tapped.has(Math.floor(posY[eid] / TILE_SIZE) * this.map.cols + Math.floor(posX[eid] / TILE_SIZE))) return;
    const model = propModel(gas ? 'geyser' : 'minerals');
    if (!model) return;
    const s = this.resetState(ctx.time, eid);
    s.health = hpMax[eid] > 0 ? Math.max(0.05, resourceRemaining[eid] / hpMax[eid]) : 1;
    if (!gas && hpMax[eid] > MINERAL_PER_PATCH) s.alt = 1;
    const y = this.field.heightAt(this.x[eid], this.z[eid]);
    if (gas) this.effects.chimney(this.x[eid] - 0.08, y + 0.68, this.z[eid] - 0.06, 0, ctx.dt, 0x9fe8a8);
    this.models.add(model, s, this.x[eid], y, this.z[eid], gas ? 0 : patchYaw(eid), this.resetLook(0));
    this.remember(eid, model, y);
  }

  private remember(eid: number, model: Model, y: number): void {
    this.y[eid] = y;
    this.height[eid] = model.meta.height;
    this.radius[eid] = model.meta.radius;
    this.drawn[eid] = 1;
    this.lastFrame[eid] = this.frame;
  }

  private drawStructure(ctx: FrameContext, eid: number, onScreen: boolean): void {
    const type = buildingType[eid];
    // A Spire that is changing is drawn as the larger one, which starts out with the shape of the smaller
    const growing = upgradingTo[eid] === BuildingType.GreaterSpire;
    const model = structureModel(growing ? BuildingType.GreaterSpire : type);
    if (!model) return;
    const x = this.x[eid];
    const z = this.z[eid];
    const y = this.field.heightAt(x, z);
    const zerg = isZergStructure(type);
    const building = buildState[eid] === BuildState.UnderConstruction;
    const progress = building ? Math.max(0, Math.min(1, buildProgress[eid])) : 1;
    const health = hpMax[eid] > 0 ? hpCurrent[eid] / hpMax[eid] : 1;
    this.noteDamage(eid, ctx.dt);
    const form = MOBILE_FORMS[type];
    const up = form !== undefined && takesMoves(eid);
    const tumor = type === BuildingType.CreepTumor;
    const bunker = type === BuildingType.Bunker;
    const gas = type === BuildingType.Refinery || type === BuildingType.Extractor;
    const altBefore = this.alt[eid];
    const pose = up ? 1 : tumor ? burrowed[eid] : gas ? (!building && resourceRemaining[eid] <= 0 ? 1 : 0) : depotLowered[eid];
    this.alt[eid] = approach(altBefore, pose, ctx.dt * (form ? 1 / (up ? form.leaveTime : form.settleTime) : tumor ? 0.9 : gas ? 0.5 : DEPOT_SPEED));
    // The models raise themselves; the height here is for rings, bars, shots and clicks
    const lift = this.flightOf(eid);
    this.remember(eid, model, y + lift);
    this.noteProduction(ctx, eid);
    if (!onScreen) { this.trackQuietly(eid); return; }

    if (type === BuildingType.SupplyDepot && altBefore !== this.alt[eid]) this.depotDust(x, y, z, altBefore, this.alt[eid]);
    const own = ctx.playerFaction === Faction.None || ctx.playerFaction === faction[eid];
    const hatching = building && zerg;
    const working = !building && (tumor ? own && tumorReady(eid, ctx.time) : bunker || gas ? this.manned[eid] === 1 : prodUnitType[eid] > 0 || prodSlot2UnitType[eid] > 0 || prodQueueLen[eid] > 0 || upgradingTo[eid] > 0);
    this.busy[eid] = approach(this.busy[eid], working ? 1 : hatching ? EGG_LIGHT : 0, ctx.dt * 2);
    this.open[eid] = approach(this.open[eid], this.openUntil[eid] > ctx.time ? 1 : 0, ctx.dt * (this.openUntil[eid] > ctx.time ? 6 : 1.8));
    const researching = labResearch[eid] > 0 || prodUnitType[eid] >= UPGRADE_RESEARCH_OFFSET || prodUnitType[addonEid[eid]] >= UPGRADE_RESEARCH_OFFSET;
    this.research[eid] = approach(this.research[eid], researching ? 1 : 0, ctx.dt * 2);
    this.larvaBurst[eid] = approach(this.larvaBurst[eid], 0, ctx.dt / BURST_FADE);
    const s = this.resetState(ctx.time, eid);
    s.busy = this.busy[eid];
    s.alt = this.alt[eid];
    s.open = this.open[eid];
    s.sinceOpen = this.sinceOpen(eid);
    s.research = this.research[eid];
    s.progress = this.progressOf(eid);
    s.sinceScan = ctx.time - this.scannedAt[eid];
    if (growing) s.alt = 1 - s.progress;
    const host = addonHost[eid];
    if (host > 0) {
      // An add-on lives along with the structure it works for
      s.busy = building ? 1 : Math.max(s.busy, s.research, this.busy[host]);
      s.open = this.open[host];
      s.sinceOpen = this.sinceOpen(host);
      if (prodUnitType[eid] === 0) s.progress = this.progressOf(host);
    }
    if (isHatchType(type)) {
      s.alt = upgradingTo[eid] > 0 ? s.progress : 0;
      s.work = injectTimer[eid] > 0 ? Math.max(0, Math.min(1, 1 - (injectTimer[eid] - ctx.time) / INJECT_LARVA_TIME)) : 0;
      s.cargo = this.larvaBurst[eid];
    }
    s.build = hatching ? formOf(progress) : progress;
    s.health = health;
    this.applyAttack(ctx, eid, s, 0);
    if (bunker) this.crewFire(ctx, eid, s);
    const look = this.resetLook(type === BuildingType.Rock ? Faction.None : faction[eid]);
    this.applyFlash(eid, look);
    if (building && !zerg) look.clipY = y + Math.max(0.06, progress * model.meta.height * 1.02);
    const yaw = type === BuildingType.Rock ? ((eid * 13) % 4) * (Math.PI / 2) : form && !form.air ? this.crawl(eid, s, up, ctx.dt, model.meta.fit ?? 1) : 0;
    const size = widthOf(type);
    const offset = this.models.add(model, s, x, y + (hatching ? beddedAt(progress, size) : 0), z, yaw, look, hatching ? sizeOf(progress) : 1);
    this.boneOffset[eid] = offset;
    if (type === BuildingType.SpineCrawler) this.reachOut(eid, model, offset);
    this.release(s, eid, model, offset, x, z);
    if (!building) this.smokeOf(eid, model, offset, ctx.dt);

    if (building) {
      this.drawBuildSite(ctx.time, eid, model, zerg, progress, x, y, z);
      if (!zerg && Math.random() < ctx.dt * 7) {
        const a = Math.random() * 4 | 0;
        const u = (Math.random() - 0.5) * size * 0.85;
        const edge = size * 0.43;
        this.effects.spark({ x: x + (a === 0 ? edge : a === 1 ? -edge : u), y: y + progress * model.meta.height * 0.95, z: z + (a === 2 ? edge : a === 3 ? -edge : u) });
      }
    } else if (zerg) this.bleed(ctx, eid, model, x, y, z, yaw, 1 - health);
    else if (health < 0.67 && type !== BuildingType.Rock) this.effects.burning(x, y + lift, z, size * 0.5, 1 - health, ctx.dt);
    if (type !== BuildingType.Rock) this.decals.contact(x, z, size * 0.72, 0.75 * (form?.air ? 1 - this.alt[eid] : 1));
    if (isHatchType(type) && !building) { this.drawInjected(ctx, eid, x, z); this.drawBrood(ctx, eid, x, z); }
  }

  /** What stands around a structure that is going up. */
  private drawBuildSite(time: number, eid: number, model: Model, zerg: boolean, progress: number, x: number, y: number, z: number): void {
    const helper = propModel(zerg ? 'buildCocoon' : 'bunkerScaffold');
    if (!helper || buildingType[eid] === BuildingType.Rock || isAddon(buildingType[eid])) return;
    const h = this.resetState(time, eid);
    h.busy = 1;
    h.build = progress;
    const size = widthOf(buildingType[eid]);
    const room = size / 3;
    h.alt = zerg ? (beddedAt(progress, size) + model.meta.height * (model.meta.fit ?? 1) * (buildingType[eid] === BuildingType.SpineCrawler ? 0.66 : 1) * sizeOf(progress) * 1.03) / room : 0;
    // What is left of the shell slips under the finished structure
    this.models.add(helper, h, x, y, z, 0, this.resetLook(faction[eid]), room * (zerg ? Math.min(1, (1 - progress) * 40 + 0.02) : 1));
  }

  /** A structure as it was when it was last seen: a still picture in the dark, without smoke, fire or work. */
  private drawMemory(world: World, id: number, seen: { left: number; right: number; top: number; bottom: number }): void {
    const type = buildingType[id];
    const model = structureModel(type);
    if (!model) return;
    const original = memoryOf[id];
    if (this.generation[id] !== world.generation[id]) {
      this.reset(world, id);
      this.yaw[id] = this.yaw[original];
      this.torn[id] = this.torn[original];
      this.spilt[id] = this.spilt[original];
    }
    const x = this.x[id];
    const z = this.z[id];
    const y = this.field.heightAt(x, z);
    const form = MOBILE_FORMS[type];
    const up = form !== undefined && takesMoves(id);
    const building = buildState[id] === BuildState.UnderConstruction;
    this.alt[id] = up || (type === BuildingType.CreepTumor && burrowed[id] === 1) || depotLowered[id] === 1 || ((type === BuildingType.Refinery || type === BuildingType.Extractor) && !building && resourceRemaining[id] <= 0) ? 1 : 0;
    this.remember(id, model, y + this.flightOf(id));
    if (x < seen.left || x > seen.right || z < seen.top || z > seen.bottom) return;
    const progress = building ? Math.max(0, Math.min(1, buildProgress[id])) : 1;
    const zerg = isZergStructure(type);
    const still = (): AnimState => {
      const s = this.resetState(seenAt[id], original); // looks like its own self, not like another
      s.cast = 0;
      return s;
    };
    const s = still();
    s.alt = isHatchType(type) ? (upgradingTo[id] > 0 ? share(upgradeProgress[id], upgradeTimeTotal[id]) : 0) : this.alt[id];
    const hatching = building && zerg;
    s.build = hatching ? formOf(progress) : progress;
    s.health = hpMax[id] > 0 ? hpCurrent[id] / hpMax[id] : 1;
    const look = this.resetLook(faction[id]);
    if (building && !zerg) look.clipY = y + Math.max(0.06, progress * model.meta.height * 1.02);
    const size = widthOf(type);
    const yaw = form && !form.air && up ? this.yaw[id] : 0;
    this.models.add(model, s, x, y + (hatching ? beddedAt(progress, size) : 0), z, yaw, look, hatching ? sizeOf(progress) : 1);
    const gash = propModel('gash');
    if (gash && zerg && !building && this.torn[id] > 0) this.wounds.bleed(gash, model, still(), this.resetLook(faction[id]), x, y, z, yaw, this.torn[id], this.spilt[id], seedOf(original), 0);
    if (building) this.drawBuildSite(seenAt[id], id, model, zerg, progress, x, y, z);
    this.decals.add(Decal.Contact, x, z, size * 0.72, 0, 0.75 * (form?.air ? 1 - this.alt[id] : 1));
  }

  /** Wounds tear open within a second and close slowly as it heals; the pools under them take half a minute to grow. */
  private bleed(ctx: FrameContext, eid: number, model: Model, x: number, y: number, z: number, yaw: number, lost: number): void {
    // Also what happened while nobody looked
    const passed = Math.max(0, ctx.time - this.bledAt[eid]);
    this.bledAt[eid] = ctx.time;
    const wounds = woundsAt(lost);
    if (wounds === 0 && this.torn[eid] === 0) { this.spilt[eid] = 0; return; }
    this.torn[eid] = approach(this.torn[eid], wounds, passed * (wounds > this.torn[eid] ? 1.6 : 0.4));
    this.spilt[eid] = approach(this.spilt[eid], this.torn[eid] / WOUNDS, passed * 0.03);
    const gash = propModel('gash');
    if (!gash || this.torn[eid] === 0) return;
    this.wounds.bleed(gash, model, this.resetState(ctx.time, eid), this.resetLook(faction[eid]), x, y, z, yaw, this.torn[eid], this.spilt[eid], seedOf(eid), ctx.dt);
  }

  /** How far a flying structure has raised itself. */
  private flightOf(eid: number): number { return MOBILE_FORMS[buildingType[eid]]?.air ? FLIGHT_HEIGHT * this.alt[eid] : 0; }

  /** Steps and heading of a Crawler on its roots. Rooted ones face the camera like every structure. */
  private crawl(eid: number, s: AnimState, up: boolean, dt: number, fit: number): number {
    const vx = (posX[eid] - this.previousX[eid]) / TILE_SIZE * 60;
    const vz = (posY[eid] - this.previousY[eid]) / TILE_SIZE * 60;
    const speed = up ? Math.hypot(vx, vz) : 0;
    const walking = speed > 0.25 && speed < 40;
    if (this.alt[eid] === 0) this.yaw[eid] = 0;
    if (dt > 0) {
      const step = wrapAngle((walking ? Math.atan2(vx, vz) : up ? this.yaw[eid] : 0) - this.yaw[eid]) * (1 - Math.exp(-dt * 7));
      this.yaw[eid] = wrapAngle(this.yaw[eid] + step);
      this.turn[eid] += (Math.max(-4, Math.min(4, step / dt)) - this.turn[eid]) * (1 - Math.exp(-dt * 7));
      this.move[eid] += ((walking ? 1 : 0) - this.move[eid]) * (1 - Math.exp(-dt * 9));
      this.stride[eid] = (this.stride[eid] + (walking ? (speed * dt) / fit : 0)) % 4096;
    }
    s.move = Math.min(this.move[eid], this.alt[eid]);
    s.stride = this.stride[eid];
    s.turn = this.turn[eid];
    return this.yaw[eid];
  }

  /** Who sits in a Bunker or works at a gas building. */
  private noteCrew(eid: number): void {
    const bunker = loadedInto[eid];
    if (bunker > 0) {
      this.manned[bunker] = 1;
      if (this.gunner[bunker] === 0 || atkLastTime[eid] > atkLastTime[this.gunner[bunker]]) this.gunner[bunker] = eid;
    } else if (workerState[eid] !== WorkerState.Idle && workerState[eid] !== WorkerState.Repairing && workerTargetEid[eid] > 0) this.manned[workerTargetEid[eid]] = 1;
  }

  /** A Bunker fights with its crew: it has the last shot any of them fired. */
  private crewFire(ctx: FrameContext, bunker: number, s: AnimState): void {
    const eid = this.gunner[bunker];
    const since = eid > 0 && atkLastTime[eid] > 0 ? Math.max(0, ctx.time - atkLastTime[eid]) : 99;
    const target = eid > 0 ? this.victim[eid] : 0;
    const live = since < AT_THE_SLITS && target > 0;
    this.combat[bunker] = approach(this.combat[bunker], live ? 1 : 0, ctx.dt * (live ? 6 : 1.5));
    s.combat = this.combat[bunker];
    if (live) this.aim[bunker] = Math.atan2(this.x[target] - this.x[bunker], this.z[target] - this.z[bunker]);
    s.aim = this.aim[bunker];
    if (eid === 0) return;
    s.sinceAttack = since;
    s.contactAt = this.firesAt(eid);
    // A blow that was called off runs backwards to where it began
    const undone = (ctx.time - this.calledOff[eid]) / TAKEN_BACK;
    if (undone < 1 && this.phase[eid] === Attack.None) s.sinceAttack = this.windup[eid] * (1 - undone);
    s.attackPeriod = Math.max(0.15, weaponCooldown(eid, false) / 1000);
  }

  /** Seconds since its last unit was finished. */
  private sinceOpen(eid: number): number { return this.openUntil[eid] > 0 ? this.time - this.openUntil[eid] + OPEN_FOR : 99; }

  /** How far the work of a structure has come. */
  private progressOf(eid: number): number {
    if (upgradingTo[eid] > 0) return share(upgradeProgress[eid], upgradeTimeTotal[eid]);
    const first = prodUnitType[eid] > 0 ? share(prodProgress[eid], prodTimeTotal[eid]) : 0;
    return Math.max(first, prodSlot2UnitType[eid] > 0 ? share(prodSlot2Progress[eid], prodSlot2TimeTotal[eid]) : 0);
  }

  /** Sees a unit finished: its time ran out, while a cancelled one still had some left. And sees an Orbital Command call a scan. */
  private noteProduction(ctx: FrameContext, eid: number): void {
    const almost = Math.max(ALMOST_DONE, ctx.dt * 2);
    const first = prodUnitType[eid] > 0 && prodUnitType[eid] < UPGRADE_RESEARCH_OFFSET ? prodProgress[eid] : 0;
    const second = prodSlot2UnitType[eid] > 0 ? prodSlot2Progress[eid] : 0;
    if (ended(this.lastProduction[eid], first, almost) || ended(this.lastSecond[eid], second, almost)) this.openUntil[eid] = ctx.time + OPEN_FOR;
    this.lastProduction[eid] = first;
    this.lastSecond[eid] = second;
    if (buildingType[eid] !== BuildingType.OrbitalCommand) return;
    if (this.lastEnergy[eid] - energy[eid] > ORBITAL_CALL) {
      for (const scan of activeScans(ctx.world)) if (scan.faction === faction[eid] && ctx.time - scan.start < 0.25) this.scannedAt[eid] = scan.start;
    }
    this.lastEnergy[eid] = energy[eid];
  }

  /** The roof of a depot pushes the air out of its pit as it goes in, and breaks the dirt loose as it comes up. */
  private depotDust(x: number, y: number, z: number, before: number, now: number): void {
    const falls = before < DEPOT_DOWN && now >= DEPOT_DOWN;
    if (!falls && !(before === 1 && now < 1)) return;
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      this.effects.dust(x + (i % 2 === 0 ? side * 0.95 : 0), y, z + (i % 2 === 0 ? 0 : side * 0.95), falls ? 3 : 1, falls ? 0.6 : 0.45);
    }
  }

  /** Chimneys and welders of a structure. */
  private smokeOf(eid: number, model: Model, offset: number, dt: number): void {
    const { exhausts, welds } = model.meta;
    const busy = this.busy[eid];
    const { matrices } = this.models;
    const dry = (buildingType[eid] === BuildingType.Refinery || buildingType[eid] === BuildingType.Extractor) && this.alt[eid] > 0.5;
    if (exhausts && !dry) {
      for (const e of exhausts) {
        const p = transformPoint(matrices, offset + (model.partIndex.get(e.part) ?? 0) * 12, e.at, this.point);
        this.effects.chimney(p.x, p.y, p.z, busy, dt, model.meta.exhaustColor ?? (buildingType[eid] === BuildingType.Refinery ? 0xc8ccc4 : undefined));
      }
    }
    if (welds && busy > 0.5) {
      for (const w of welds) this.effects.weld(transformPoint(matrices, offset + (model.partIndex.get(w.part) ?? 0) * 12, w.at, this.point), busy, dt);
    }
  }

  /** What a Queen has laid sits around the maw, swells there, and bursts one egg after the other. */
  private drawInjected(ctx: FrameContext, eid: number, x: number, z: number): void {
    const egg = propModel('egg');
    if (!egg) return;
    const age = injectTimer[eid] > 0 ? ctx.time - injectTimer[eid] + INJECT_LARVA_TIME : -1;
    const hatched = ctx.time - this.hatchedAt[eid];
    const y = this.field.heightAt(x, z) + mawHeight(buildingType[eid]);
    for (let i = 0; i < EGGS; i++) {
      const since = hatched - i * HATCH_APART;
      const old = since < 0;
      if (!old && since - ctx.dt < 0 && hatched < 1) { this.eggAt(i, x, z); this.injection.hatch(this.spot.x, y, this.spot.z); }
      const size = old ? 1 : smooth((age - lumpLands(i)) / 0.6);
      if (size <= 0) continue;
      this.eggAt(i, x, z);
      const ripe = old ? 1 : age / INJECT_LARVA_TIME;
      const s = this.resetState(ctx.time, eid + i * 13);
      s.busy = ripe;
      this.models.add(egg, s, this.spot.x, y - 0.12, this.spot.z, i * 2.1, this.resetLook(faction[eid]), size * (0.85 + ripe * 0.35));
      this.injection.ripen(this.spot.x, y, this.spot.z, ripe, ctx.time, i);
    }
  }

  private eggAt(i: number, x: number, z: number): void {
    const angle = (i - 1) * 1.05;
    this.spot.x = x + Math.sin(angle) * EGG_CIRCLE;
    this.spot.z = z + Math.cos(angle) * EGG_CIRCLE;
  }

  /** Larvae and eggs lie in front of their hatchery. */
  private drawBrood(ctx: FrameContext, eid: number, x: number, z: number): void {
    const larva = propModel('larva');
    const egg = propModel('egg');
    // Eggs keep the places they were laid in; larvae fill the ones left
    const taken = new Set<number>();
    forEachEgg(ctx.world, (id) => {
      if (eggHome[id] !== eid) return;
      taken.add(eggSpot[id]);
      if (!egg) return;
      const ex = posX[id] / TILE_SIZE;
      const ez = posY[id] / TILE_SIZE;
      const s = this.resetState(ctx.time, eid + eggSpot[id] * 11);
      s.busy = prodTimeTotal[id] > 0 ? 1 - Math.max(0, prodProgress[id]) / prodTimeTotal[id] : 0;
      const ey = this.field.heightAt(ex, ez);
      this.models.add(egg, s, ex, ey, ez, eggSpot[id] * 0.7, this.resetLook(faction[id]));
      // Drawn like any other entity: it can be picked, and wears a ring and a health bar
      this.x[id] = ex; this.y[id] = ey; this.z[id] = ez;
      this.height[id] = egg.meta.height;
      this.radius[id] = egg.meta.radius;
      this.drawn[id] = 1;
      this.decals.contact(ex, ez, 0.4, 0.8);
    });
    let slot = 0;
    const place = (): { x: number; z: number } => {
      while (taken.has(slot)) slot++;
      const at = broodSpot(slot++);
      return { x: x + at.x, z: z + at.z };
    };
    if (larva) {
      const count = Math.min(19, larvaCount[eid]);
      for (let i = 0; i < count; i++) {
        const at = place();
        const wander = ctx.time * 0.35 + i * 2.1 + eid;
        let lx = at.x + Math.sin(wander) * 0.22;
        let lz = at.z + Math.cos(wander * 0.8) * 0.16;
        // The last ones of an injection leap from their eggs, one after the other
        const leaper = i - count + EGGS;
        const since = leaper < 0 ? 99 : ctx.time - this.hatchedAt[eid] - leaper * HATCH_APART;
        if (since < 0) continue;
        if (since < LEAP_TIME) {
          this.eggAt(leaper, x, z);
          const u = since / LEAP_TIME;
          const top = this.field.heightAt(x, z) + mawHeight(buildingType[eid]) + 0.2;
          const low = this.field.heightAt(lx, lz);
          if (since + ctx.dt >= LEAP_TIME) this.injection.land(lx, lz);
          lx = this.spot.x + (lx - this.spot.x) * u;
          lz = this.spot.z + (lz - this.spot.z) * u;
          const leap = this.resetState(ctx.time, eid + i * 7);
          leap.move = 1;
          leap.stride = ctx.time * 3;
          const ly = top + (low - top) * u * u + Math.sin(u * Math.PI) * 0.7;
          this.models.add(larva, leap, lx, ly, lz, wander + Math.PI / 2, this.resetLook(faction[eid]), 1.5 - u * 0.5, u * TAU, u * 2);
          this.injection.leap(lx, ly, lz, u);
          continue;
        }
        const s = this.resetState(ctx.time, eid + i * 7);
        s.move = 1;
        s.stride = ctx.time * 0.4;
        this.models.add(larva, s, lx, this.field.heightAt(lx, lz), lz, wander + Math.PI / 2, this.resetLook(faction[eid]));
        this.decals.contact(lx, lz, 0.24, 0.7);
      }
    }
  }

  drawProp(model: Model, x: number, z: number, owner: number, time: number): void {
    this.models.add(model, this.resetState(time, 1), x, this.field.heightAt(x, z), z, 0, this.resetLook(owner));
  }

  /** See-through structure that does not stand yet: under the cursor, or waiting for its builder. */
  drawPlacement(type: number, x: number, z: number, valid: boolean, owner: number, fade = 0.35): void {
    const model = structureModel(type);
    if (!model) return;
    const look = this.resetLook(owner);
    look.fade = fade;
    look.shimmer = valid ? 2 : 3;
    this.models.add(model, this.resetState(0, 1), x, this.field.heightAt(x, z), z, 0, look);
  }

  /** Damage without a visible blow or shot, such as a storm or a splash, still shows: a faint glow all over. */
  private noteDamage(eid: number, dt: number): void {
    const lost = this.lastHp[eid] - hpCurrent[eid];
    if (lost > 0.4 && this.time > this.expected[eid]) {
      this.flash.hit(eid, this.time, hitStrength(lost, hpMax[eid]) * 0.4, Tint.Plain, 0, this.height[eid] * 0.5, 0, this.radius[eid] * 1.8 + 0.2);
    }
    this.lastHp[eid] = hpCurrent[eid];
    this.flash.fade(eid, dt);
  }

  private applyFlash(eid: number, look: typeof this.look): void {
    const { flash } = this;
    look.flash = flash.level[eid];
    look.flashTint = flash.tint[eid];
    look.flashX = this.x[eid] + flash.x[eid];
    look.flashY = this.y[eid] + flash.y[eid];
    look.flashZ = this.z[eid] + flash.z[eid];
    look.flashReach = flash.reach[eid];
  }

  // ---- Bodies, as the effects see them ----

  airborne(eid: number): boolean { return isAir[eid] === 1; }

  substance(eid: number): Substance { return substanceOf(unitType[eid], buildingType[eid]); }

  halfWidth(eid: number): number { return buildingType[eid] > 0 ? (BUILDING_DEFS[buildingType[eid]]?.tileWidth ?? 1) / 2 : 0; }

  expect(eid: number, seconds: number): void { this.expected[eid] = Math.max(this.expected[eid], this.time + seconds); }

  struck(eid: number, damage: number, tint: Tint, x: number, y: number, z: number): void {
    const strength = hitStrength(damage, hpMax[eid]);
    this.expected[eid] = this.time + 0.1;
    this.struckAt[eid] = this.time;
    this.flash.hit(eid, this.time, strength, tint, x - this.x[eid], y - this.y[eid], z - this.z[eid], 0.24 + this.radius[eid] * (0.3 + strength * 0.35));
  }

  near(x: number, z: number, radius: number, attacker: number, except: number): number {
    const { found } = this;
    let count = 0;
    for (let eid = 1; eid < this.world.nextEid && count < found.length; eid++) {
      if (this.frame - this.lastFrame[eid] > 1 || eid === except || eid === attacker || this.lastHp[eid] === -1 || (resourceType[eid] > 0 && buildingType[eid] === 0)) continue;
      if (attacker > 0 && faction[eid] === faction[attacker]) continue;
      const reach = radius + this.radius[eid] * 0.7;
      const dx = this.x[eid] - x;
      const dz = this.z[eid] - z;
      if (dx * dx + dz * dz <= reach * reach) found[count++] = eid;
    }
    return count;
  }

  /** Alternate form 0..1: siege, burrow, hellbat, landed. */
  private alternate(eid: number): number {
    const siege = siegeMode[eid];
    // Packing leaves siege mode, so only "sieged" and "unpacking into siege" count
    return siege === SiegeMode.Sieged || siege === SiegeMode.Unpacking || (unitType[eid] === UnitType.Viking && isAir[eid] === 0) || burrowed[eid] === 1 || digState[eid] === 1 || zoneState[eid] === 1 || zoneState[eid] === 2 || hellbatMode[eid] === 1 ? 1 : 0;
  }

  /** How high a Reaper is above the ground at this point of its jump: an arc between the heights it leaves and reaches. */
  private hopOf(eid: number, ground: number): number {
    if (!jumping(eid)) return 0;
    const flight = jumpLength[eid] - CLIFF_JUMP.launch - CLIFF_JUMP.land;
    const done = Math.max(0, Math.min(1, (jumpTime[eid] - CLIFF_JUMP.launch) / flight));
    const from = this.field.heightAt(jumpFromX[eid] / TILE_SIZE, jumpFromY[eid] / TILE_SIZE), to = this.field.heightAt(jumpToX[eid] / TILE_SIZE, jumpToY[eid] / TILE_SIZE);
    // Over the higher end by its clearance at the top
    const arch = CLIFF_JUMP.clearance + Math.abs(to - from) / 2;
    return Math.max(0, from + (to - from) * done + Math.sin(Math.PI * done) * arch - ground);
  }

  /** A tank is done with its legs when the rules let it fire or drive. */
  private siegeRate(eid: number, pose: number): number {
    const left = siegeTransitionEnd[eid] - this.time;
    return left > 0 && left < SIEGE_PACK_TIME ? Math.abs(pose - this.alt[eid]) / Math.max(left, 1 / 60) : 1 / SIEGE_PACK_TIME;
  }

  /** Turns to glass as it vanishes, and back. Dug in it stays half solid: earth is no glass. */
  private veilOf(eid: number, dt: number): number {
    const wanted = burrowed[eid] === 1 ? DUG_IN_VEIL : cloaked[eid] === 1 ? 1 : 0;
    // Whoever was out of sight until now is not seen changing
    this.veil[eid] = this.veiledAt[eid] < this.frame - 1 ? wanted : approach(this.veil[eid], wanted, dt / VEIL_TIME);
    this.veiledAt[eid] = this.frame;
    return this.veil[eid];
  }

  /** The air stirs a little where something cloaked stands that no detector sees. What is dug in gives itself away by nothing. */
  private stir(ctx: FrameContext, eid: number): void {
    if (cloaked[eid] !== 1 || burrowed[eid] === 1 || (ctx.fogEnabled && !isTileVisible(posX[eid], posY[eid]))) return;
    const model = unitModel(unitType[eid]);
    if (!model) return;
    const vx = this.velocityX[eid];
    const vz = this.velocityZ[eid];
    const speed = Math.hypot(vx, vz);
    if (speed > 0.25) this.yaw[eid] = wrapAngle(this.yaw[eid] + wrapAngle(Math.atan2(vx, vz) - this.yaw[eid]) * (1 - Math.exp(-ctx.dt * 22)));
    this.move[eid] = approach(this.move[eid], speed > 0.25 ? 1 : 0, ctx.dt * 6);
    this.stride[eid] = (this.stride[eid] + speed * ctx.dt) % 4096;
    const s = this.resetState(ctx.time, eid);
    s.move = this.move[eid];
    s.stride = this.stride[eid];
    const look = this.resetLook(faction[eid]);
    // The moment in which it vanishes is seen by all
    look.veil = RIPPLE + 0.26 + 0.17 * this.move[eid] + (1 - this.veilOf(eid, ctx.dt)) * 2.4;
    const x = this.x[eid];
    const z = this.z[eid];
    this.models.add(model, s, x, this.elevation(eid, model.meta.hover, this.field.heightAt(x, z)), z, this.yaw[eid], look);
  }

  /** What a Cyclone holds with Lock On, or 0. */
  private lockedOn(eid: number): number {
    const target = lockOnTarget[eid];
    return unitType[eid] === UnitType.Cyclone && lockOnEndTime[eid] > this.time && target > 0 && hpCurrent[target] > 0 ? target : 0;
  }

  /** Height of its feet, or of its keel. Whatever lands in its other form comes down with the transformation, not with the rules. */
  private elevation(eid: number, hover: number | undefined, ground: number): number {
    const share = LANDS_WHEN_ALTERNATE.has(unitType[eid]) ? 1 - this.alt[eid] : isAir[eid];
    return ground + (Math.max(ground, 0.4) + (hover ?? DEFAULT_HOVER) + (seedOf(eid) - 0.5) * OWN_HEIGHT - ground) * share;
  }

  /** The same for what is drawn: whoever has become another kind of flyer climbs or sinks to its new height. */
  private flies(eid: number, hover: number | undefined, ground: number, dt: number): number {
    const wanted = hover ?? DEFAULT_HOVER;
    this.hover[eid] = this.lastFrame[eid] < this.frame - 1 ? wanted : approach(this.hover[eid], wanted, dt * CLIMB);
    return this.elevation(eid, this.hover[eid], ground);
  }

  /** Where a weapon or an emitter of a unit is in this very frame. False when the unit was not drawn. */
  muzzleOf(eid: number, index: number, out: Vector3): boolean {
    const model = this.modelOf(eid);
    const muzzle = model?.meta.muzzles?.[index];
    if (!muzzle || this.drawn[eid] !== 1 || this.boneOffset[eid] < 0) return false;
    transformPoint(this.models.matrices, this.boneOffset[eid] + (model?.partIndex.get(muzzle.part) ?? 0) * 12, muzzle.at, out);
    return true;
  }

  private modelOf(eid: number): Model | null { return buildingType[eid] > 0 ? structureModel(buildingType[eid]) : unitModel(unitType[eid]); }

  /** Seconds from the start of its attack until the damage, or until its missile leaves, by the same rule as the simulation. */
  private damagePoint(eid: number): number { return damagePoint(eid, this.victim[eid] > 0 && isAir[this.victim[eid]] === 1); }

  /** Seconds after the start of an attack at which the weapon goes off: early enough for the shot to arrive with its damage. */
  private firesAt(eid: number): number { return Math.max(0.001, this.landsAt(eid) - this.lead[eid]); }

  private landsAt(eid: number): number {
    const target = this.victim[eid];
    return contactTime(this.damagePoint(eid), Math.max(0.15, weaponCooldown(eid, target > 0 && isAir[target] === 1) / 1000));
  }

  private drawUnit(ctx: FrameContext, eid: number, onScreen: boolean): void {
    const type = unitType[eid];
    const model = unitModel(type);
    if (!model) return;
    const { dt } = ctx;
    const x = this.x[eid];
    const z = this.z[eid];
    this.noteDamage(eid, dt);

    // Motion from the simulation step, so it is exact at any frame rate
    const vx = (posX[eid] - this.previousX[eid]) / TILE_SIZE * 60;
    const vz = (posY[eid] - this.previousY[eid]) / TILE_SIZE * 60;
    const speed = Math.hypot(vx, vz);
    // On the tongue of a Viper nobody walks
    const dragged = draggedUntil[eid] > ctx.time ? share(draggedUntil[eid] - ctx.time, draggedUntil[eid] - draggedSince[eid]) : -1;
    const travelling = speed > 0.25 && speed < 40 && dragged < 0;
    const full = Math.max(1, moveSpeed[eid] / TILE_SIZE);
    // Legs step round while the body turns on the spot
    const pivot = travelling || isAir[eid] === 1 ? 0 : Math.abs(this.turn[eid]);
    const strideBefore = this.stride[eid];
    if (dt > 0) {
      this.move[eid] += (Math.min(1, travelling ? speed / full + 0.15 : Math.min(0.35, pivot * 0.3)) - this.move[eid]) * (1 - Math.exp(-dt * (travelling ? 14 : 9)));
      this.stride[eid] = (this.stride[eid] + (travelling ? speed : pivot > 0.15 ? pivot * ((WIDE_STANCE[type] as number | undefined) ?? model.meta.radius * TURN_STEP) : 0) * dt) % 4096;
    }

    const locked = this.lockedOn(eid);
    const target = locked > 0 ? locked : targetEntity[eid];
    const engaged = target > 0 && hpCurrent[target] > 0;
    const fighting = engaged && (locked > 0 || (atkLastTime[eid] > 0 && ctx.time - atkLastTime[eid] < Math.max(0.7, (atkCooldown[eid] / 1000) * 1.3)) || (!travelling && this.ready(eid, target)));
    let targetYaw = this.yaw[eid];
    if (fighting) targetYaw = Math.atan2(this.x[target] - x, this.z[target] - z);
    let desired = this.yaw[eid];
    if (type === UnitType.Raven) this.noteTurret(eid);
    const cast = this.castSince(eid);
    const casting = cast < CAST_PERIOD;
    const ability = castAbility[eid];
    if (travelling) desired = Math.atan2(vx, vz);
    else if (casting || ability !== 0) desired = this.castYaw(eid);
    else if (fighting && !TURRETED.has(type)) desired = targetYaw;
    // Over its zone a Liberator looks at it before anybody walks in, or its first shot would leave the gun sideways
    else if (zoneState[eid] > 0) desired = Math.atan2(zoneX[eid] / TILE_SIZE - x, zoneY[eid] / TILE_SIZE - z);
    else if (this.careFor[eid] > 0 && this.careUntil[eid] > ctx.time) desired = Math.atan2(this.x[this.careFor[eid]] - x, this.z[this.careFor[eid]] - z);
    else if (hasWork(eid, this.constructing[eid]) && workerTargetEid[eid] > 0) desired = Math.atan2(this.x[workerTargetEid[eid]] - x, this.z[workerTargetEid[eid]] - z);
    if (dt > 0) {
      const rate = SLOW_TURN[type];
      const delta = wrapAngle(desired - this.yaw[eid]);
      const step = rate ? Math.max(-rate * dt, Math.min(rate * dt, delta)) : delta * (1 - Math.exp(-dt * 22));
      this.yaw[eid] = wrapAngle(this.yaw[eid] + step);
      this.turn[eid] += (Math.max(-4, Math.min(4, step / dt)) - this.turn[eid]) * (1 - Math.exp(-dt * 7));
      this.combat[eid] = approach(this.combat[eid], fighting ? 1 : 0, dt * (fighting ? 9 : 2.2));
      const aimAt = fighting ? wrapAngle(targetYaw - this.yaw[eid]) : 0;
      this.aim[eid] = wrapAngle(this.aim[eid] + wrapAngle(aimAt - this.aim[eid]) * (1 - Math.exp(-dt * 16)));
      const pose = (type === UnitType.Ghost && snipeEnd[eid] > ctx.time) || (type === UnitType.Thor && thorMode[eid] === 1) || (type === UnitType.Medivac && boostEndTime[eid] > ctx.time)
        || (type === UnitType.Battlecruiser && (ability === CommandType.Yamato || cast < YAMATO_GLOW)) ? 1 : this.alternate(eid);
      const dig = (pose === 1 ? BURROW_TIME : UNBURROW_TIME)[type as UnitType];
      const next = approach(this.alt[eid], pose, dt * (type === UnitType.SiegeTank ? this.siegeRate(eid, pose) : type === UnitType.Ghost ? 5 : type === UnitType.Battlecruiser && pose === 1 ? 2.4 : dig ? 1 / dig : 1.6));
      this.settle(eid, type, model, x, z, next);
      this.alt[eid] = next;
      if (type === UnitType.Queen) {
        this.noteCare(eid, ctx.time);
        const caring = this.careUntil[eid] > ctx.time ? this.care[eid] : Care.None;
        this.work[eid] = approach(this.work[eid], caring === Care.Feed ? 1 : 0, dt * 4);
        this.busy[eid] = approach(this.busy[eid], caring === Care.Heal ? 1 : 0, dt * 4);
      } else if (type === UnitType.Medivac || type === UnitType.OverlordTransport) {
        if (cargoCount[eid] !== this.lastCargo[eid]) this.doorsUntil[eid] = ctx.time + DOORS_OPEN;
        this.lastCargo[eid] = cargoCount[eid];
        this.work[eid] = approach(this.work[eid], this.doorsUntil[eid] > ctx.time ? 1 : 0, dt * 4);
      } else if (type === UnitType.Battlecruiser) {
        const jump = ability === CommandType.TacticalJump ? castProgress(eid, ctx.time) : 0;
        this.work[eid] = jump > 0 ? jump : approach(this.work[eid], 0, dt * 2.5);
      } else if (type === UnitType.Reaper) {
        this.work[eid] = approach(this.work[eid], jumping(eid) ? 1 : 0, dt * 8);
      } else if (type === UnitType.Corruptor) {
        // Its pose for the spray; the clock of the cast would let it snap back in a single frame at the end
        this.work[eid] = approach(this.work[eid], ability === CommandType.CausticSpray ? 1 : 0, dt * 5);
      } else {
        this.work[eid] = approach(this.work[eid], hasWork(eid, this.constructing[eid]) ? 1 : 0, dt * 6);
        if (type === UnitType.SCV) this.busy[eid] = approach(this.busy[eid], workerState[eid] !== WorkerState.Mining && hasWork(eid, this.constructing[eid]) ? 1 : 0, dt * 6);
      }
    }

    const ground = this.field.heightAt(x, z);
    const y = this.flies(eid, model.meta.hover, ground, dt) + (dragged > 0 && isAir[eid] === 0 ? Math.sin(dragged * Math.PI) * DRAG_HEIGHT : 0) + this.hopOf(eid, ground);
    this.remember(eid, model, y);
    // Workers vanish inside the refinery while they collect gas
    if (workerState[eid] === WorkerState.Mining && workerTargetEid[eid] > 0 && resourceType[workerTargetEid[eid]] === ResourceType.Gas) {
      this.drawn[eid] = 0;
      this.lastFrame[eid] = 0;
      return;
    }
    if (!onScreen) { this.trackQuietly(eid); return; }

    const hatches = type === UnitType.Locust && unfolding(eid);
    if (hatches) {
      if (this.landedAt[eid] < 0) { this.landedAt[eid] = ctx.time; this.podX[eid] = x; this.podZ[eid] = z; this.podYaw[eid] = this.yaw[eid]; }
      // At the end it shakes out its wings, and is off
      this.move[eid] = smooth((this.sinceLanded(eid) - POD_BURSTS - 0.45) / 0.4) * 0.34;
    }
    if (type === UnitType.Locust) this.drawPod(eid, dt);
    if (hatches && this.sinceLanded(eid) < POD_BURSTS) { this.trackQuietly(eid); return; }
    const s = this.resetState(ctx.time, eid);
    s.move = this.move[eid];
    s.stride = this.stride[eid];
    s.turn = this.turn[eid];
    s.alt = this.alt[eid];
    s.work = this.work[eid];
    this.lock[eid] = approach(this.lock[eid], locked > 0 ? 1 : 0, dt * 4);
    s.lock = this.lock[eid];
    s.busy = this.busy[eid];
    if (type === UnitType.MULE && expiresAt[eid] > 0) {
      const left = expiresAt[eid] - ctx.time;
      s.busy = Math.max(0, 1 - (MULE_LIFETIME - left) / MULE_UNFOLDS);
      s.alt = Math.max(0, Math.min(1, 1 - left / MULE_TIRES));
    }
    if (type === UnitType.AutoTurret && expiresAt[eid] > 0) {
      const left = expiresAt[eid] - ctx.time;
      s.alt = Math.max(0, Math.min(1, Math.max(1 - (AUTO_TURRET.life - left) / TURRET_UNFOLDS, 1 - left / TURRET_UNFOLDS)));
    }
    if (type === UnitType.Raven && ctx.time - this.loweredAt[eid] < LOWERING) s.alt = Math.max(0.001, (ctx.time - this.loweredAt[eid]) / LOWERING);
    s.health = hpMax[eid] > 0 ? hpCurrent[eid] / hpMax[eid] : 1;
    s.cargo = workerCarrying[eid] > 0 ? (workerTargetEid[eid] > 0 && resourceType[workerTargetEid[eid]] === ResourceType.Gas ? 2 : 1) : 0;
    this.applyAttack(ctx, eid, s, this.aim[eid]);
    // The mouth stays open as long as something hangs on it or runs out of it
    const channel = HELD_OPEN.has(ability) && castStage[eid] !== CastStage.Prepare;
    if (casting || channel) s.contactAt = SPELLCASTERS.has(type) ? SPELL_CONTACT : this.damagePoint(eid);
    if (type === UnitType.Battlecruiser && cast < YAMATO_GLOW) s.sinceAttack = cast;
    else if (casting && type !== UnitType.Reaper && cast < s.sinceAttack) {
      // The model throws bile and fungal with the movement of its attack
      s.sinceAttack = cast;
      s.attackPeriod = CAST_PERIOD;
      s.combat = Math.max(s.combat, Math.min(1, cast / (contactTime(s.contactAt, CAST_PERIOD) * 0.7)));
      this.combat[eid] = s.combat;
    }
    if (channel) {
      s.sinceAttack = s.contactAt * (1 + Math.sin(ctx.time * 9) * 0.03);
      s.attackPeriod = CAST_PERIOD;
      s.combat = this.combat[eid] = 1;
    }
    if (type === UnitType.Viper && (casting || ability !== 0)) {
      // It rears up with an open mouth. The tongue of its model stays inside: that of the spells reaches its prey, and a spit needs none
      s.sinceAttack = SPELL_CONTACT * 0.4;
      s.combat = this.combat[eid] = ability !== 0 ? 1 : Math.sin(Math.PI * Math.min(1, cast / SPIT));
    }
    if (type === UnitType.Reaper && kd8LandTime[eid] > 0) {
      s.alt = Math.max(0, Math.min(1, (ctx.time - kd8LandTime[eid] + KD8_DELAY) / THROW_TIME));
    }
    const look = this.resetLook(faction[eid]);
    const shade = 0.84 + 0.34 * fraction(s.seed * 13);
    for (let i = 0; i < 3; i++) this.paint[i] = look.team[i] * shade;
    look.team = this.paint;
    this.applyFlash(eid, look);
    // A burrowed unit is a disturbed patch of ground, not a ghost
    look.veil = this.veilOf(eid, dt);
    if (isAir[eid] === 1) look.clipY = FLYER_LAYER + ground + LIT_FROM;
    if (jammedUntil[eid] > ctx.time) look.shimmer = 0.8;
    const dark = this.spells.dark(eid, ctx.time);
    if (dark > 0) look.shimmer = -0.85 * dark;
    if (stimEndTime[eid] > ctx.time) this.effects.stimmed(x, y + model.meta.height * 0.8, z, model.meta.radius, dt);
    const slopeX = isAir[eid] === 1 || jumping(eid) ? 0 : this.field.heightAt(x + 0.3, z) - this.field.heightAt(x - 0.3, z);
    const slopeZ = isAir[eid] === 1 || jumping(eid) ? 0 : this.field.heightAt(x, z + 0.3) - this.field.heightAt(x, z - 0.3);
    const yaw = this.yaw[eid];
    // Lean with the ramp
    let pitch = -Math.atan((slopeX * Math.sin(yaw) + slopeZ * Math.cos(yaw)) / 0.6) * 0.8;
    let roll = 0;
    if (isAir[eid] === 1) {
      const sway = SWAY[type] ?? USUAL_SWAY;
      this.feelPush(eid, vx, vz, travelling || speed < 40 ? dt : 0, sway.after);
      const pushX = this.windX[eid] - this.lateX[eid];
      const pushZ = this.windZ[eid] - this.lateZ[eid];
      pitch = clamp((pushX * Math.sin(yaw) + pushZ * Math.cos(yaw)) * sway.pitch, sway.most);
      roll = clamp(-(pushX * Math.cos(yaw) - pushZ * Math.sin(yaw)) * sway.bank, sway.most);
    }
    if (dragged >= 0) {
      pitch += Math.sin(ctx.time * 17 + eid) * 0.22;
      roll += Math.sin(ctx.time * 13 + eid * 2) * 0.3;
    }

    if (morphTarget[eid] > 0 && morphTimeTotal[eid] > 0) {
      const cocoon = propModel(isAir[eid] === 1 ? 'airCocoon' : 'cocoon');
      if (cocoon) {
        s.busy = 1 - Math.max(0, morphProgress[eid]) / morphTimeTotal[eid];
        this.models.add(cocoon, s, x, y, z, yaw, look);
        this.boneOffset[eid] = -1;
        this.decals.contact(x, z, 0.6, 0.8);
        return;
      }
    }
    const tool = TOOLS[type as UnitType];
    if (tool) this.stepUp(eid, tool);
    // A melee attacker is drawn where its weapon touches the target; the unit itself, its ring and its health bar stay
    const lunge = this.lunge(eid, model, s);
    const drawX = this.x[eid] + this.lungeX[eid] * lunge;
    const drawZ = this.z[eid] + this.lungeZ[eid] * lunge;
    const grown = hatches ? smooth((this.sinceLanded(eid) - POD_BURSTS) / 0.6) : 1;
    const offset = this.models.add(model, s, drawX, y + (grown < 1 ? Math.sin(grown * Math.PI) * 0.12 + (1 - grown) * 0.06 : 0), drawZ, yaw, look, 0.45 + 0.55 * grown, pitch, roll);
    this.boneOffset[eid] = offset;
    const airborne = y - ground;
    this.decals.contact(drawX, drawZ, model.meta.radius * (airborne > 1 ? 1.1 : 1.3), (airborne > 1 ? 0.45 : 0.9) * (1 - this.veil[eid] * 0.6));
    this.release(s, eid, model, offset, drawX, drawZ);
    if (type === UnitType.Queen && this.care[eid] === Care.Heal && this.careUntil[eid] > ctx.time && this.careFor[eid] > 0) {
      transformPoint(this.models.matrices, offset + (model.partIndex.get('gland') ?? 0) * 12, QUEEN_POUCH, this.point);
      this.effects.transfusion(this.point, this.careFor[eid], HEAL_TIME - this.careUntil[eid] + ctx.time, dt);
    }
    if (type === UnitType.Queen && this.care[eid] === Care.Feed && this.careUntil[eid] > ctx.time && this.careFor[eid] > 0) {
      const hall = this.careFor[eid];
      transformPoint(this.models.matrices, offset + (model.partIndex.get('gland') ?? 0) * 12, QUEEN_POUCH, this.point);
      this.injection.feed(this.point, this.x[hall], this.field.heightAt(this.x[hall], this.z[hall]) + mawHeight(buildingType[hall]), this.z[hall], FEED_TIME - this.careUntil[eid] + ctx.time, dt);
    }
    if (HEAVY.has(type)) {
      const step = model.meta.radius * 0.95;
      const steps = Math.floor(this.stride[eid] / step);
      if (steps !== Math.floor(strideBefore / step)) {
        const side = (steps % 2 === 0 ? 1 : -1) * model.meta.radius * 0.5;
        this.effects.footfall(x + Math.cos(yaw) * side + Math.sin(yaw) * 0.35, z - Math.sin(yaw) * side + Math.cos(yaw) * 0.35, model.meta.radius);
      }
    }

    if (model.meta.exhausts && this.move[eid] > 0.3 && Math.random() < dt * 40) {
      const e = model.meta.exhausts[(Math.random() * model.meta.exhausts.length) | 0];
      transformPoint(this.models.matrices, offset + (model.partIndex.get(e.part) ?? 0) * 12, e.at, this.point);
      this.effects.exhaust(this.point, WARM_ENGINES.has(type) ? 0xff9a4a : 0x6fc0ff, model.meta.radius * 0.45);
    }
    if (this.move[eid] > 0.6 && airborne < 1 && model.meta.radius > 0.55 && !HEAVY.has(type) && Math.random() < dt * 7) this.effects.dust(x - Math.sin(yaw) * 0.4, ground, z - Math.cos(yaw) * 0.4, 1, model.meta.radius * 0.8);
    if (type === UnitType.Medivac && this.work[eid] > 0.05) this.effects.loadingBay(x, y, z, ground, this.work[eid], dt);
    if (type === UnitType.SCV && this.busy[eid] > 0.5 && this.muzzleOf(eid, 0, this.point)) this.effects.weld(this.point, 1.5, dt);
    if (tool && this.work[eid] > 0.5) this.chipAway(eid, tool, model, offset, dt);
  }

  /** Moves a miner up to its crystals, as far as its tool falls short of them, and eases it back when the load is cut. Ring, bar and pointer go with it. */
  private stepUp(eid: number, tool: Tool): void {
    if (this.work[eid] <= 0) { this.minesAtX[eid] = this.minesAtZ[eid] = 0; return; }
    const patch = workerTargetEid[eid];
    if (workerState[eid] === WorkerState.Mining && patch > 0) {
      reachFor(tool, this.x[eid], this.z[eid], this.x[patch], this.z[patch], patchYaw(patch), this.reach);
      this.minesAtX[eid] = this.reach.x;
      this.minesAtZ[eid] = this.reach.z;
    }
    const share = smooth(this.work[eid]);
    this.x[eid] += this.minesAtX[eid] * share;
    this.z[eid] += this.minesAtZ[eid] * share;
  }

  /** Crystal flies from the very point of the tool while that is in the patch. */
  private chipAway(eid: number, tool: Tool, model: Model, offset: number, dt: number): void {
    const patch = workerTargetEid[eid];
    if (workerState[eid] !== WorkerState.Mining || patch <= 0) return;
    const bone = offset + (model.partIndex.get(tool.part) ?? 0) * 12;
    const { matrices } = this.models;
    // The spark at a drill is only there while it bites
    if (matrices[bone + 5] === 0 && matrices[bone + 1] === 0) return;
    const point = transformPoint(matrices, bone, tool.tip, this.point);
    const dx = this.x[patch] - this.x[eid];
    const dz = this.z[patch] - this.z[eid];
    const away = Math.max(0.01, Math.hypot(dx, dz));
    const rim = patchRim(patchYaw(patch), dx / away, dz / away);
    const short = ((this.x[patch] - point.x) * dx + (this.z[patch] - point.z) * dz) / away - rim;
    if (short < BITES_WITHIN) this.effects.mine(point, dx / away, dz / away, tool.steel, dt);
  }

  /** Dust when something heavy comes down: siege legs, tracks that take the weight again, a Viking that lands. */
  private settle(eid: number, type: number, model: Model, x: number, z: number, next: number): void {
    const before = this.alt[eid];
    const down = type === UnitType.SiegeTank ? LEGS_DOWN : type === UnitType.Viking ? VIKING_DOWN : 0;
    if (down === 0 || (before < down) === (next < down) || (type === UnitType.Viking && next < before)) return;
    const { radius } = model.meta;
    const sin = Math.sin(this.yaw[eid]);
    const cos = Math.cos(this.yaw[eid]);
    const hard = type === UnitType.SiegeTank && next > before;
    for (let side = -1; side <= 1; side += 2) this.effects.slam(x + cos * side * radius * 1.15, z - sin * side * radius * 1.15, hard ? 0.62 : 0.45, hard);
  }

  private noteCare(eid: number, time: number): void {
    const ability = castAbility[eid];
    if (ability !== CommandType.InjectLarva && ability !== CommandType.Transfuse) return;
    const care = ability === CommandType.InjectLarva ? Care.Feed : Care.Heal;
    // The strength she gives flows on after she is free again
    if (this.careUntil[eid] <= time) this.careUntil[eid] = time + (care === Care.Feed ? FEED_TIME : HEAL_TIME);
    this.care[eid] = care;
    this.careFor[eid] = castTarget[eid];
  }

  /** The push of speeding up, braking and turning, which comes late and wears off. `after` is the time it takes, longer for heavier bodies. */
  private feelPush(eid: number, vx: number, vz: number, dt: number, after: number): void {
    if (dt <= 0) return;
    const k = 1 - Math.exp(-dt / after);
    this.windX[eid] += (vx - this.windX[eid]) * k;
    this.windZ[eid] += (vz - this.windZ[eid]) * k;
    this.lateX[eid] += (this.windX[eid] - this.lateX[eid]) * k;
    this.lateZ[eid] += (this.windZ[eid] - this.lateZ[eid]) * k;
  }

  /** Weapons come up when the target is almost in reach, so that the first blow has a windup. */
  private ready(eid: number, target: number): boolean {
    return atkDamage[eid] > 0 && bodyGap(eid, target) <= weaponRange(eid, isAir[target] === 1) + READY_MARGIN;
  }

  private applyAttack(ctx: FrameContext, eid: number, s: AnimState, aim: number): void {
    this.noteAttack(eid);
    const target = targetEntity[eid];
    s.attackPeriod = Math.max(0.15, weaponCooldown(eid, target > 0 && isAir[target] === 1) / 1000);
    s.sinceAttack = atkLastTime[eid] > 0 ? Math.max(0, ctx.time - atkLastTime[eid]) : 99;
    s.contactAt = this.firesAt(eid);
    const watched = this.lockedOn(eid) || target;
    this.aloft[eid] = approach(this.aloft[eid], watched > 0 && hpCurrent[watched] > 0 && isAir[watched] === 1 ? 1 : 0, ctx.dt * 5);
    s.aloft = this.aloft[eid];
    s.chained = this.chained[eid];
    if (buildingType[eid] > 0) {
      const live = target > 0 && hpCurrent[target] > 0 && (s.sinceAttack < 2 || this.ready(eid, target));
      this.combat[eid] = approach(this.combat[eid], live ? 1 : 0, ctx.dt * 4);
      if (live) {
        const wanted = Math.atan2(this.x[target] - this.x[eid], this.z[target] - this.z[eid]);
        this.aim[eid] = wrapAngle(this.aim[eid] + wrapAngle(wanted - this.aim[eid]) * (1 - Math.exp(-ctx.dt * 14)));
      }
      aim = this.aim[eid];
    }
    // However sudden the attack, the weapon is fully in use when it lands
    const contact = contactTime(s.contactAt, s.attackPeriod);
    if (this.phase[eid] !== Attack.None) this.combat[eid] = Math.max(this.combat[eid], s.sinceAttack >= contact - HALF_TICK ? 1 : s.sinceAttack / (contact - HALF_TICK));
    s.combat = this.combat[eid];
    s.aim = aim;
  }

  /** Seconds since the unit began to throw or to cast; large when it did not. */
  private castSince(eid: number): number {
    const type = unitType[eid];
    const lands = type === UnitType.Ravager ? bileLandTime[eid] : type === UnitType.Reaper ? kd8LandTime[eid] : 0;
    const since = lands > 0 ? this.time - lands + (type === UnitType.Ravager ? faster(BILE_FLIGHT) : KD8_DELAY) : this.time - this.castAt[eid];
    return since >= 0 ? since : 99;
  }

  /** Yaw towards the spot a cast is meant for. */
  private castYaw(eid: number): number {
    const target = castAbility[eid] !== 0 ? castTarget[eid] : 0;
    return target > 0 ? Math.atan2(this.x[target] - this.x[eid], this.z[target] - this.z[eid]) : Math.atan2(this.castX[eid] - this.x[eid], this.castZ[eid] - this.z[eid]);
  }

  /** Notices the start of an attack. Its shot or blow follows at contact; see release. */
  private noteAttack(eid: number): void {
    const start = atkLastTime[eid];
    const before = this.lastAttack[eid];
    if (start === before) return;
    this.lastAttack[eid] = start;
    // A start that is taken back means that the attack was broken off
    if (start < before || start <= 0 || atkDamage[eid] <= 0) {
      const flown = this.time - before < this.damagePoint(eid);
      // The shot may have left already: it comes to nothing
      if (flown) this.effects.recall(eid);
      if (flown || this.phase[eid] !== Attack.None) {
        this.calledOff[eid] = this.time;
        this.windup[eid] = Math.max(0, Math.min(this.time - before, this.damagePoint(eid)));
      }
      this.phase[eid] = Attack.None;
      return;
    }
    const period = Math.max(0.15, weaponCooldown(eid, false) / 1000);
    this.chained[eid] = chainedAttack(start, before, period);
    this.attacks[eid]++;
    this.phase[eid] = Attack.Started;
    const target = blowTarget[eid] > 0 ? blowTarget[eid] : targetEntity[eid];
    if (target > 0) this.victim[eid] = target;
    if (this.victim[eid] > 0 && !volleyInUse(eid, isAir[this.victim[eid]] === 1).missile) this.expected[this.victim[eid]] = Math.max(this.expected[this.victim[eid]], start + this.damagePoint(eid) + FLIGHT_ALLOWANCE);
    this.lead[eid] = 0;
    if (target <= 0) return;
    const versusAir = isAir[target] === 1;
    // The rules know where its missile is: that is drawn from there and leaves with the damage point. An arm has to arrive with its blow
    const { missile } = volleyInUse(eid, versusAir);
    this.missiles[eid] = missile ? 1 : 0;
    if (missile) { if (buildingType[eid] === BuildingType.SpineCrawler) this.lead[eid] = -flightOver(missile, bodyGap(eid, target) / TILE_SIZE); return; }
    if (this.height[target] === 0) return;
    // Those in the blast lose health with the rules, but light up when the round arrives
    const look = weaponLook(unitType[eid], buildingType[eid], this.alternate(eid) === 1 || thorMode[eid] === 1, versusAir);
    const away = Math.hypot(this.x[target] - this.x[eid], this.y[target] - this.y[eid], this.z[target] - this.z[eid]);
    const way = Math.max(0.2, away - this.radius[target] * 0.68 - this.radius[eid] * 0.8);
    this.lead[eid] = travelTime(look.delivery, way, look.speed, weaponRange(eid, versusAir) / TILE_SIZE + this.radius[eid]);
    const splash = look.splash ?? 0;
    if (splash > 0) {
      const until = start + this.damagePoint(eid) + FLIGHT_ALLOWANCE;
      for (let i = this.near(this.x[target], this.z[target], splash, eid, target) - 1; i >= 0; i--) this.expected[this.found[i]] = Math.max(this.expected[this.found[i]], until);
    }
  }

  /** 0..1: how much of the lunge is due now, a hint of a step back before it. Keeps the vector up to date. */
  private lunge(eid: number, model: Model, s: AnimState): number {
    if (s.combat <= 0 || s.sinceAttack > s.attackPeriod + 0.3 || !isMelee(weaponLook(unitType[eid], 0, false))) return 0;
    const target = this.victim[eid];
    if (target > 0 && this.height[target] > 0 && (this.phase[eid] !== Attack.None || hpCurrent[target] > 0)) {
      const dx = this.x[target] - this.x[eid];
      const dz = this.z[target] - this.z[eid];
      const away = Math.max(0.01, Math.hypot(dx, dz));
      const half = this.halfWidth(target);
      const surface = away - (half > 0 ? squareEdge(half, dx / away, dz / away) * 0.9 : this.radius[target] * 0.72);
      const { radius, strikeReach } = model.meta;
      const length = lungeFor(surface, strikeReach ?? usualReach(radius), radius);
      this.lungeX[eid] = (dx / away) * length;
      this.lungeZ[eid] = (dz / away) * length;
    }
    return blow(s) - coil(s) * 0.12;
  }

  /** Sends off the shot, or lands the blow, once the moment of contact has come. */
  private release(s: AnimState, eid: number, model: Model, offset: number, x: number, z: number): void {
    const phase = this.phase[eid];
    if (phase === Attack.None) return;
    const target = this.victim[eid];
    // By the clock of the weapon: the pose may show a cast at this moment
    const since = this.time - atkLastTime[eid];
    const contact = this.firesAt(eid);
    if (since < contact - SWING_LEAD) return;
    const late = since > contact + STALE;
    // Without a target there is nothing to aim at
    if (late || target <= 0 || this.height[target] === 0) { this.phase[eid] = Attack.None; return; }
    const { shot } = this;
    this.aimShot(eid, target);
    shot.x = x; shot.y = this.y[eid]; shot.z = z;
    shot.radius = model.meta.radius;
    shot.muzzleCount = 0;
    this.addMuzzles(model, offset);
    if (shot.muzzleCount === 0) this.addMuzzle(x, this.y[eid] + model.meta.height * 0.6, z);
    if (phase === Attack.Started) {
      this.phase[eid] = Attack.Swinging;
      this.effects.swing(shot, Math.max(0, contact - since));
    }
    if (since < contact - HALF_TICK) return;
    this.phase[eid] = Attack.None;
    if (this.missiles[eid] === 0) this.effects.attack(shot);
    const stacks = STACKS[unitType[eid]];
    if (!stacks) return;
    const size = stacks.size * (unitType[eid] === UnitType.SiegeTank ? 1 + this.alt[eid] * 0.8 : 1);
    for (const { part, at } of stacks.at) {
      transformPoint(this.models.matrices, offset + (model.partIndex.get(part) ?? 0) * 12, at, this.point);
      this.effects.stackPuff(this.point.x, this.point.y, this.point.z, size, stacks.delay);
    }
  }

  /** The arm of a Spine Crawler stretches until its spear is in the prey, and shrinks back. All its joints share the way, so that it stays in one piece. */
  private reachOut(eid: number, model: Model, offset: number): void {
    const target = this.victim[eid];
    const since = this.time - atkLastTime[eid];
    if (atkLastTime[eid] <= 0 || since > 2 || target <= 0 || this.height[target] === 0) return;
    // In the rules the arm is a missile: it is as far out as that has come, and stays in the prey for a moment
    let out = 0;
    for (let i = 0; i < shotCount && out === 0; i++) if (shotFrom[i] === eid && shotAway[i] === 1) { out = Math.max(0.01, comeOf(i)); this.armAt[eid] = this.time; }
    if (out === 0) {
      const back = Math.max(0, (this.time - this.armAt[eid] - 0.09) / 0.24);
      if (back < 1) out = 1 - back * back * (3 - 2 * back);
    }
    const spear = model.partIndex.get('spear');
    const muzzle = model.meta.muzzles?.[0];
    if (out <= 0 || spear === undefined || !muzzle) return;
    const { matrices } = this.models;
    const tip = transformPoint(matrices, offset + spear * 12, muzzle.at, this.point);
    const dx = this.x[target] - tip.x;
    const dz = this.z[target] - tip.z;
    const away = Math.max(0.01, Math.hypot(dx, dz));
    const share = Math.max(0, 1 - this.radius[target] * 0.45 / away) * out;
    const dy = (this.y[target] + this.height[target] * 0.5 - tip.y) * out;
    for (let i = 0; i <= ARM_JOINTS; i++) {
      const part = i === ARM_JOINTS ? spear : model.partIndex.get(ARM[i]);
      if (part === undefined) continue;
      const o = offset + part * 12;
      const u = i / ARM_JOINTS;
      matrices[o + 3] += dx * share * u;
      matrices[o + 7] += dy * u;
      matrices[o + 11] += dz * share * u;
    }
  }

  private aimShot(eid: number, target: number): void {
    const { shot } = this;
    const versusAir = isAir[target] === 1;
    shot.look = weaponLook(unitType[eid], buildingType[eid], this.alternate(eid) === 1 || thorMode[eid] === 1, versusAir);
    shot.attacker = eid;
    shot.target = target;
    shot.veiled = false;
    shot.airborne = versusAir;
    shot.count = this.attacks[eid];
    const lands = this.landsAt(eid);
    shot.due = lands > 0.02 ? Math.max(0.03, lands - this.time + atkLastTime[eid]) : 0;
    shot.damage = atkDamage[eid];
    shot.range = weaponRange(eid, versusAir) / TILE_SIZE;
  }

  private addMuzzle(x: number, y: number, z: number): void {
    const { shot } = this;
    const i = shot.muzzleCount++ * 3;
    shot.muzzles[i] = x; shot.muzzles[i + 1] = y; shot.muzzles[i + 2] = z;
  }

  /** Troops inside fire out of the slit that faces the target. */
  private fireFromBunker(ctx: FrameContext, eid: number, bunker: number): void {
    this.noteAttack(eid);
    const target = this.victim[eid];
    if (this.phase[eid] === Attack.None || ctx.time - atkLastTime[eid] < this.firesAt(eid) - HALF_TICK) return;
    this.phase[eid] = Attack.None;
    if (this.missiles[eid] === 1 || target <= 0 || this.height[target] === 0) return;
    this.aimShot(eid, target);
    if (this.atSlit(eid, bunker, target)) this.effects.attack(this.shot);
    this.shot.slender = 1;
  }

  /** Puts the gun of a soldier in a Bunker into the slit from which it fires at this target. */
  private atSlit(eid: number, bunker: number, target: number): boolean {
    const slits = structureModel(buildingType[bunker])?.meta.muzzles;
    if (!slits) return false;
    const angle = Math.atan2(this.x[target] - this.x[bunker], this.z[target] - this.z[bunker]);
    let best = slits[0].at;
    let facing = -Infinity;
    // Neighbours in the bunker take neighbouring slits
    const lean = angle + ((eid % 3) - 1) * 0.35;
    for (const { at } of slits) {
      const f = at[0] * Math.sin(lean) + at[2] * Math.cos(lean);
      if (f > facing) { facing = f; best = at; }
    }
    const { shot } = this;
    shot.x = this.x[bunker]; shot.y = this.y[bunker]; shot.z = this.z[bunker];
    shot.radius = this.radius[eid] || 0.4;
    shot.muzzleCount = 0;
    // Along the slit, which runs across the direction to it
    const aside = (((eid * 7) % 5) / 4 - 0.5) * 0.5;
    const across = Math.hypot(best[0], best[2]) || 1;
    this.addMuzzle(this.x[bunker] + best[0] + (best[2] / across) * aside, this.y[bunker] + best[1], this.z[bunker] + best[2] - (best[0] / across) * aside);
    shot.slender = BUNKER_SLENDER;
    return true;
  }

  // ---- Missiles ----

  /** Every missile that the rules have in the air. It leaves the gun in the frame in which the rules let it go, and lands when they have done with it. */
  private drawShots(ctx: FrameContext): void {
    const { effects } = this;
    for (let i = 0; i < shotCount; i++) {
      if (shotAway[i] === 0) {
        // A later blow of a volley: its shell is on its way already
        if (shotTarget[i] > 0 && shotLaunch[i] - ctx.time < 0.1) this.expect(shotTarget[i], 0.1);
        continue;
      }
      const id = shotId[i];
      const target = shotTarget[i];
      const hidden = this.fogEnabled && shotOwner[i] !== this.playerFaction && !isTileVisible(shotX[i], shotY[i]);
      if (!effects.knows(id)) this.fireMissile(i, hidden);
      effects.guide(id, target, shotToX[i] / TILE_SIZE, shotToY[i] / TILE_SIZE, comeOf(i), ctx.alpha, hidden);
      if (target > 0) this.expect(target, 0.1);
      const splash = shotArrive[i] - ctx.time < 0.06 ? BLASTS[shotWeapon[i]] ?? 0 : 0;
      if (splash > 0) for (let k = this.near(shotToX[i] / TILE_SIZE, shotToY[i] / TILE_SIZE, splash, 0, target) - 1; k >= 0; k--) this.expect(this.found[k], 0.1);
    }
    effects.settle();
  }

  private fireMissile(i: number, hidden: boolean): void {
    const { shot } = this;
    const eid = shotFrom[i];
    const target = shotTarget[i];
    const x = shotFromX[i] / TILE_SIZE;
    const z = shotFromY[i] / TILE_SIZE;
    shot.look = weaponLook(shotWeapon[i], shotStructure[i], shotForm[i] === 1, shotAir[i] === 1);
    shot.attacker = eid;
    shot.target = target;
    shot.airborne = shotAir[i] === 1;
    shot.veiled = hidden;
    shot.count = this.attacks[eid];
    if (shotWeapon[i] === UnitType.Battlecruiser) shot.count = this.battery(eid);
    shot.damage = shotDamage[i];
    shot.x = x; shot.z = z;
    shot.y = this.field.heightAt(x, z) + 0.6;
    shot.radius = this.radius[eid];
    shot.muzzleCount = 0;
    const hop = shotWeapon[i] === UnitType.Mutalisk && shotIndex[i] > 0;
    if (hop) this.addMuzzle(x, this.bouncesAt(x, z, shot.airborne), z);
    else if (eid > 0 && loadedInto[eid] > 0) this.atSlit(eid, loadedInto[eid], target);
    else if (eid > 0 && this.drawn[eid] === 1 && this.boneOffset[eid] >= 0) this.addMuzzles(this.modelOf(eid), this.boneOffset[eid]);
    if (shot.muzzleCount === 0) {
      // Cloaked, off the screen or dead
      if (eid > 0 && buildingType[eid] === 0) shot.y = this.elevation(eid, unitModel(unitType[eid])?.meta.hover, this.field.heightAt(x, z)) + 0.5;
      this.addMuzzle(x, shot.y, z);
    }
    this.effects.fire(shotId[i], shot, shotIndex[i], shotLaunch[i], shotArrive[i] - shotLaunch[i], shotToX[i] / TILE_SIZE, shotToY[i] / TILE_SIZE);
    shot.slender = 1;
  }

  /** Height at which a glaive springs off the body that it has just cut. */
  private bouncesAt(x: number, z: number, airborne: boolean): number {
    let best = 0;
    let nearest = 1.5;
    for (let n = this.near(x, z, 1, 0, 0) - 1; n >= 0; n--) {
      const eid = this.found[n];
      const away = Math.hypot(this.x[eid] - x, this.z[eid] - z) - this.radius[eid];
      if (away < nearest && this.struckAt[eid] > this.time - 0.1) { nearest = away; best = eid; }
    }
    return best > 0 ? this.y[best] + this.height[best] * 0.55 : this.field.heightAt(x, z) + (airborne ? 2.4 : 0.6);
  }

  private addMuzzles(model: Model | null, offset: number): void {
    const muzzles = this.shot.look.ports ?? model?.meta.muzzles;
    if (!model || !muzzles) return;
    for (let i = 0; i < muzzles.length && i < MOST_MUZZLES; i++) {
      transformPoint(this.models.matrices, offset + (model.partIndex.get(muzzles[i].part) ?? 0) * 12, muzzles[i].at, this.point);
      this.addMuzzle(this.point.x, this.point.y, this.point.z);
    }
  }

  /** The gun that is seen to recoil is the one that fires; same reckoning as in battlecruiserMotion.ts */
  private battery(eid: number): number { return Math.round((atkLastTime[eid] + seedOf(eid) * 7) * 6) >>> 0; }

  /** Young on their way from a Brood Lord to its prey: rolled up as they lay in the nest, head over heels, thrown open just before they land. */
  private readonly drawThrown = (x: number, y: number, z: number, heading: number, progress: number, seed: number, thrower: number): void => {
    const model = propModel('thrownBrood');
    if (!model) return;
    const s = this.resetState(this.time, 1);
    s.seed = seed;
    s.alt = smooth((progress - 0.75) / 0.25);
    this.models.add(model, s, x, y, z, heading, this.resetLook(faction[thrower]), 1, progress * 9 + seed * 6);
  };

  /** Spins about its own axis, flat in the air. */
  private readonly drawGlaive = (x: number, y: number, z: number, _heading: number, _progress: number, seed: number, _thrower: number, hop: number): void => {
    const model = propModel('glaive');
    if (model) this.models.add(model, this.resetState(this.time, 1), x, y, z, -(this.time * GLAIVE_SPIN + seed * 6), this.resetLook(Faction.None), GLAIVE_SHRINKS ** hop, 0, 0);
  };

  /** A creep seed on its way, and a turret on its way down: folded up, upright, on its jets. */
  private readonly drawTossed = (ability: number, owner: number, x: number, y: number, z: number, heading: number, slope: number, done: number, seed: number): void => {
    const s = this.resetState(this.time, 1);
    s.seed = seed;
    if (ability === CommandType.AutoTurret) {
      const model = unitModel(UnitType.AutoTurret);
      s.alt = 1;
      if (model) this.models.add(model, s, x, y - 0.15, z, seed * 0.6 - 0.3, this.resetLook(owner), 1, Math.sin(this.time * 14 + seed * 9) * 0.07 * (1 - done), Math.cos(this.time * 11) * 0.07 * (1 - done));
      return;
    }
    const model = propModel('creepSeed');
    s.alt = smooth((done - 0.86) / 0.14);
    if (model) this.models.add(model, s, x, y, z, heading, this.resetLook(owner), Math.min(1, 0.6 + done * 4), -slope, this.time * 7 + seed * 6);
  };

  /** Seconds since a Locust came down in its pod. */
  private sinceLanded(eid: number): number { return this.time - this.landedAt[eid]; }

  /** Whoever lands in a pod lies still in it, kicks, bursts it open, and rises out of it wet. The husk stays behind for a moment. */
  private drawPod(eid: number, dt: number): void {
    const since = this.sinceLanded(eid);
    const pod = since < LOCUST.unfold + HUSK_STAYS ? propModel('locustPod') : null;
    if (!pod) return;
    const x = this.podX[eid];
    const z = this.podZ[eid];
    const y = this.field.heightAt(x, z);
    const down = Math.min(1, since / POD_FALLS);
    if (down === 1 && since - dt < POD_FALLS) this.effects.dust(x, y, z, 2, 0.3);
    if (since >= POD_BURSTS && since - dt < POD_BURSTS) this.injection.crack(x, y + 0.3, z);
    const s = this.resetState(this.time, eid);
    // The halves swing past their rest and back
    const u = Math.max(0, since - POD_BURSTS);
    s.alt = u > 0 ? 1 - Math.exp(-u * 9) * Math.cos(u * 13) : 0;
    s.work = Math.max(0, Math.min(1, (since - LOCUST.unfold) / HUSK_STAYS));
    this.models.add(pod, s, x, y + (1 - down * down) * 0.8, z, this.podYaw[eid], this.resetLook(faction[eid]), 0.7 + 0.3 * down);
  }

  private die(ctx: FrameContext, eid: number, structure: boolean): void {
    if (vanished[eid] === 1) return;
    if (this.drawnDeath(eid)) return;
    const type = structure ? buildingType[eid] : unitType[eid];
    const model = structure ? structureModel(type) : unitModel(type);
    if (!model) return;
    const y = this.y[eid] || this.field.heightAt(this.x[eid], this.z[eid]);
    if (structure) { this.collapse(ctx, eid, model, y); return; }
    const ground = this.field.heightAt(this.x[eid], this.z[eid]);
    this.effects.unitDeath(this.x[eid], y, this.z[eid], model.meta.radius, faction[eid], type, this.substance(eid));
    if (this.corpses.length > 80) this.corpses.shift();
    this.corpses.push({
      model, x: this.x[eid], y, z: this.z[eid], yaw: this.yaw[eid], start: ctx.time - (type === UnitType.Baneling ? SKIN_TEARS : 0), faction: faction[eid], seed: this.state.seed,
      air: isAir[eid] === 1, alt: this.alt[eid], stride: this.stride[eid], sinks: CORPSE_SINK_SECONDS * Math.max(0.5, this.effects.crowd.room(this.x[eid], this.z[eid])),
      over: isAir[eid] === 1 ? y - Math.max(ground, 0.4) - (FALLS_FROM[type] ?? DEFAULT_HOVER) : 0,
    });
  }

  private collapse(ctx: FrameContext, eid: number, model: Model, y: number): void {
    const type = buildingType[eid];
    const x = this.x[eid];
    const z = this.z[eid];
    const width = BUILDING_DEFS[type]?.tileWidth ?? 1;
    const rock = type === BuildingType.Rock;
    const stuff = rock ? Stuff.Rock : isZergStructure(type) ? Stuff.Growth : Stuff.Steel;
    const seed = ((eid * 73) % 97) / 97;
    const build = buildState[eid] === BuildState.UnderConstruction ? Math.max(0.03, Math.min(1, buildProgress[eid])) : 1;
    const owner = rock ? Faction.None : faction[eid];
    this.ruins.add(model, x, y - this.flightOf(eid), z, this.field.heightAt(x, z), rock ? ((eid * 13) % 4) * (Math.PI / 2) : MOBILE_FORMS[type]?.air === false ? this.yaw[eid] : 0, owner, stuff, width / 2, ctx.time, seed, this.alt[eid], build, isAir[eid] === 1, build < 1 && stuff === Stuff.Growth ? propModel('buildCocoon') : null);
  }

  /** Killed by a shot that has not been seen to arrive: it falls when that hits, a few frames later. */
  private standsYet(ctx: FrameContext, eid: number, onScreen: boolean): boolean {
    if (!onScreen || this.lastHp[eid] === -1 || vanished[eid] === 1 || unitType[eid] === UnitType.Baneling || morphTarget[eid] > 0) return false;
    if (this.dyingSince[eid] === 0) {
      if (this.expected[eid] <= ctx.time && !this.effects.inbound(eid)) return false;
      this.dyingSince[eid] = ctx.time;
      // Its own blow is not going to land any more
      this.phase[eid] = Attack.None;
    }
    const since = this.dyingSince[eid];
    if (this.struckAt[eid] >= since - JUST_NOW || ctx.time - since > DEATH_WAIT) return false;
    this.drawUnit(ctx, eid, true);
    return this.lastHp[eid] !== -1;
  }

  /** Marks the death as handled; true if it already was. */
  private drawnDeath(eid: number): boolean {
    if (this.lastHp[eid] === -1) return true;
    this.lastHp[eid] = -1;
    return false;
  }

  private drawCorpses(ctx: FrameContext): void {
    let kept = 0;
    // Nothing is left of a Baneling but what flies about
    const burst = unitModel(UnitType.Baneling);
    for (const c of this.corpses) {
      const age = ctx.time - c.start;
      if (age > CORPSE_SECONDS + c.sinks || age < 0 || (age > SKIN_TEARS * 2 && c.model === burst)) continue;
      this.corpses[kept++] = c;
      const s = this.resetState(ctx.time, 1);
      s.seed = c.seed;
      s.stride = c.stride;
      s.alt = c.alt;
      s.death = Math.min(1, age / CORPSE_SECONDS);
      const look = this.resetLook(c.faction);
      const sink = Math.max(0, (age - CORPSE_SECONDS) / c.sinks);
      // They sink into the ground whole; only the last remains dissolve, since that shows as a pattern of dots
      look.fade = Math.max(0, sink - 0.75) * 4;
      // The dead darken, so that the living stand out
      look.shimmer = -1 - Math.min(1, age / 0.35);
      const y = c.y - c.over * Math.min(1, s.death / FALLEN) ** 2 - sink * sink * Math.max(0.35, c.model.meta.radius * 1.1);
      // Flyers tumble inside their own death pose; mark the crash. What has engines burns, whoever owned it, and flesh bursts
      if (c.air && age >= 0.8 && age - ctx.dt < 0.8) {
        this.effects.explosion({ x: c.x, y: this.field.heightAt(c.x, c.z) + 0.4, z: c.z }, c.model.meta.radius, !c.model.meta.exhausts);
      }
      const offset = this.models.add(c.model, s, c.x, y, c.z, c.yaw, look);
      const torn = c.air && age < 0.8 ? c.model.meta.exhausts : undefined;
      if (torn && offset >= 0) {
        const { part, at } = torn[kept % torn.length];
        transformPoint(this.models.matrices, offset + (c.model.partIndex.get(part) ?? 0) * 12, at, this.point);
        this.effects.falling(this.point, c.model.meta.radius, ctx.dt);
      }
    }
    this.corpses.length = kept;
    this.ruins.render(ctx.time, ctx.dt, this.models, this.effects, this.poseOf, this.lookOf);
  }

  private readonly poseOf = (seed: number): AnimState => {
    const s = this.resetState(this.time, 1);
    s.seed = seed;
    return s;
  };

  private readonly lookOf = (owner: number): typeof this.look => this.resetLook(owner);

  private readonly projected = { x: 0, y: 0, scale: 1 };

  screenBounds(eid: number): { x: number; y: number; halfWidth: number; halfHeight: number } | null {
    if (this.drawn[eid] !== 1) return null;
    const h = this.height[eid];
    const r = this.radius[eid];
    const airborne = isAir[eid] === 1;
    if (!this.view.project(this.x[eid], this.y[eid] + (airborne ? 0 : h * 0.5), this.z[eid], this.projected)) return null;
    const k = this.projected.scale;
    return { x: this.projected.x, y: this.projected.y, halfWidth: r * k, halfHeight: (r * 0.83 + h * 0.28) * k };
  }

  /** Entity whose model is under a screen point: units first, then structures, then resources. */
  private pick(screenX: number, screenY: number, tolerance = 5, accept?: (eid: number) => boolean): number {
    let best = 0;
    let bestScore = Infinity;
    const ground = this.view.toWorld(screenX, screenY);
    for (let eid = 1; eid < MAX_ENTITIES; eid++) {
      if (this.drawn[eid] !== 1 || hpCurrent[eid] <= 0 || (accept && !accept(eid))) continue;
      const b = this.screenBounds(eid);
      if (!b) continue;
      const isBuilding = buildingType[eid] > 0;
      const isResource = !isBuilding && resourceType[eid] > 0;
      let score: number;
      const dx = Math.abs(screenX - b.x) / (b.halfWidth + tolerance);
      const dy = Math.abs(screenY - b.y) / (b.halfHeight + tolerance);
      if (isBuilding) {
        const def = BUILDING_DEFS[buildingType[eid]];
        const inside = Math.abs(ground.x - this.x[eid] * TILE_SIZE) <= ((def?.tileWidth ?? 1) * TILE_SIZE) / 2 + 2
          && Math.abs(ground.y - this.z[eid] * TILE_SIZE) <= ((def?.tileHeight ?? 1) * TILE_SIZE) / 2 + 2;
        if (!inside && (dx > 0.92 || dy > 0.92)) continue;
        score = 10 + (inside ? 0 : 1) + dx + dy;
      } else {
        // Elliptical hit area hugs a unit better than its box
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        score = (isResource ? 20 : 0) + Math.sqrt(d);
      }
      if (score < bestScore) { bestScore = score; best = eid; }
    }
    return best;
  }
}

function hasWork(eid: number, constructing: number): boolean {
  return workerState[eid] === WorkerState.Mining || workerState[eid] === WorkerState.Repairing
    || (constructing === 1 && commandMode[eid] === CommandMode.Build && movePathIndex[eid] < 0);
}
