import { castProgress } from '../ecs/casting';
import { blindingCloudEndTime, digState, jammedUntil, jumpChannelEnd, neuralEndTime, neuralTarget, parasiticBombEndTime, zoneState } from '../ecs/components';
import type { MapData } from '../map/MapData';
import { Vector3 } from 'three';
import {
  AUTO_TURRET, BLINDING_CLOUD_DURATION, BuildingType, BuildState, BURROW_TIME, NEURAL_PARASITE_DURATION, PARASITIC_BOMB_DURATION, TACTICAL_JUMP_CHANNEL, CommandMode, Faction, INJECT_LARVA_COST, INJECT_LARVA_TIME, isHatchType, KD8_DELAY, MAX_ENTITIES, MULE_LIFETIME, ResourceType, SiegeMode, TILE_SIZE, TileType, UnitType, WorkerState,
} from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { bodyGap } from '../ecs/bodies';
import { damagePoint, weaponCooldown, weaponRange } from '../systems/weapons';
import {
  addonPending, addonProgress, addonTimeTotal, addonType, atkCooldown, atkDamage, atkLastTime, bileLandTime, blowTarget, boostEndTime, cargoCount, lockOnEndTime, lockOnTarget, bileLandX, bileLandY, BUILDING, builderEid, buildingType, buildProgress, buildState, burrowed, cloaked, commandMode, deathTime,
  depotLowered, energy, expiresAt, faction, fungalLandTime, fungalLandX, fungalLandY, HEALTH, hellbatMode, hpCurrent, hpMax, injectQueue, injectTimer, isAir, kd8LandTime, kd8LandX, kd8LandY, labProgress, labResearch, labTimeTotal, larvaCount, loadedInto, morphProgress, morphTarget, morphTimeTotal, moveSpeed,
  POSITION, posX, posY, PROD_QUEUE_MAX, prodProgress, prodQueue, prodQueueLen, prodQueueProgress, prodQueueTimeTotal, prodSlot2Progress, prodSlot2TimeTotal, prodSlot2UnitType, prodTimeTotal,
  prodUnitType, RESOURCE, vanished, resourceRemaining, resourceType, revealed, siegeMode, snipeEnd, stimEndTime, targetEntity, thorMode, unitType, UNIT_TYPE, upgradeProgress, upgradeTimeTotal, upgradingTo,
  workerCarrying, workerState, workerTargetEid, movePathIndex, RENDERABLE,
} from '../ecs/components';
import { hasComponentsIncludingDead, type World } from '../ecs/world';
import { tumorReady } from '../systems/CreepTumorSystem';
import { isTileVisible } from '../systems/FogSystem';
import { MOBILE_FORMS } from '../data/mobileStructures';
import { takesMoves } from '../systems/MobileStructures';
import { activeScans } from '../systems/OrbitalSystem';
import { UPGRADE_RESEARCH_OFFSET } from '../systems/UpgradeSystem';
import { isZergStructure, LANDS_WHEN_ALTERNATE, propModel, SLOW_TURN, structureModel, TURRETED, unitModel } from './entityModels';
import { chainedAttack, contactTime, HALF_TICK, lungeFor, squareEdge, STALE, travelTime, usualReach } from './fx/attackTiming';
import type { AttackShot, Bodies, CombatEffects } from './fx/CombatEffects';
import { Decal, type GroundDecals } from './fx/GroundDecals';
import { HitFlash, hitStrength, Tint } from './fx/HitFlash';
import { substanceOf, type Substance } from './fx/matter';
import { Ruins, Stuff } from './fx/Ruins';
import { isMelee, weaponLook } from './fx/weapons';
import { type AnimState, blow, coil, type Model, smooth, transformPoint } from './kit';
import type { InstanceLook, ModelField } from './ModelField';
import { teamColor } from './TeamColors';
import { ended } from './production';
import type { WorldCamera } from './WorldCamera';
import type { TerrainField } from './world/TerrainField';

const DEFAULT_HOVER = 2.6;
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
/** Seconds from the order to the impact of Corrosive Bile. */
const BILE_FLIGHT = 2;
/** A Baneling's damage and splash come at once, so its skin is already tearing when they do. */
const SKIN_TEARS = 0.05;
/** Seconds a Reaper takes to throw its charge. */
const THROW_TIME = 0.55;
/** Share of the throw after which the hand lets go. */
const LETS_GO = 0.6;
/** Progress of the transformation at which the siege legs hit the ground, as in the model, and at which a Viking does. */
const LEGS_DOWN = 0.34;
const VIKING_DOWN = 0.94;
/** Seconds from the order of a fungal to its landing. */
const FUNGAL_DELAY = 1;
/** Length of the movement with which something is thrown. */
const CAST_PERIOD = 1;
/** The main gun of a Battlecruiser stays out this long after its shot. The rules let it hit at once, so there is no time to charge. */
const YAMATO_GLOW = 0.9;
/** Energy that nobody loses but by casting. */
const SPELL = 20;
/** Seconds from a cast to the moment its movement lets go, where the rules know no windup. */
const SPELL_CONTACT = 0.12;
/** Seconds a Raven takes to lower a turret, and in which that unfolds, and folds up again at the end. */
const LOWERING = 0.65;
const TURRET_UNFOLDS = 0.6;
/** A Viper pulls its prey in over this time, tongue included; the rules move it at once. */
const DRAGGED = 0.5;
/** Tiles from the Viper at which the prey arrives, in the rules. */
const PREY_AT = 2;
const SPITS = -1;
/** Place of the big gun among the muzzles of a Battlecruiser. */
const YAMATO_MUZZLE = 6;
/** A kill waits this long at most for the shot that did it, and a hit this fresh was the one. */
const DEATH_WAIT = 0.18;
const JUST_NOW = 0.03;
const enum Care { None, Feed, Heal }
/** Seconds a Queen is seen to feed a hatchery and to heal. */
const FEED_TIME = 1.7;
const HEAL_TIME = 1.1;
/** Nothing but a transfusion gives this much health back within a frame. */
const MENDED = 12;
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
/** Seconds in which the maws of a hatchery close after injected larvae have come. */
const BURST_FADE = 0.8;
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
/** Their spells work at once, so the movement that goes with one is quick. */
const SPELLCASTERS = new Set<number>([UnitType.Viper, UnitType.Raven, UnitType.Infestor]);
/** Engines that burn orange instead of blue, as their models show them. */
const WARM_ENGINES = new Set<number>([UnitType.Battlecruiser, UnitType.Liberator, UnitType.SiegeTank, UnitType.Hellion, UnitType.Cyclone, UnitType.Thor]);
/** Walkers heavy enough to raise dust with every step. */
const HEAVY = new Set<number>([UnitType.Thor, UnitType.Ultralisk]);

/** Joints of a Spine Crawler's arm, from the body to the spear. */
const ARM = ['arm0', 'arm1', 'arm2', 'arm3', 'arm4', 'arm5'];
const ARM_JOINTS = ARM.length;

const enum Attack { None, Started, Swinging }

interface Corpse {
  model: Model; x: number; y: number; z: number; yaw: number; start: number; faction: number; seed: number; air: boolean; alt: number; stride: number;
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

/** Tells units of one kind apart in their movements. */
const seedOf = (eid: number): number => ((eid * 73) % 97) / 97;

/** Done part of a job of which `left` seconds remain. */
const share = (left: number, total: number): number => (total > 0 ? Math.max(0, Math.min(1, 1 - left / total)) : 0);

const fraction = (v: number): number => v - Math.floor(v);

function wrapAngle(a: number): number {
  return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
}

/** Turns simulation state into posed, lit models, and answers "what is under the cursor". */
export class EntityRenderer implements Bodies {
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
  /** What a Queen is doing for others: until when, which of the two, and for which hatchery. Read from her energy; the rules have no such state. */
  private readonly careUntil = new Float32Array(MAX_ENTITIES);
  private readonly care = new Uint8Array(MAX_ENTITIES);
  private readonly careFor = new Int32Array(MAX_ENTITIES);
  private readonly lastEnergy = new Float32Array(MAX_ENTITIES);
  /** Spells without a clock of their own: when the last one was cast and where to, and when a Raven last lowered a turret. */
  private readonly castAt = new Float32Array(MAX_ENTITIES);
  private readonly castX = new Float32Array(MAX_ENTITIES);
  private readonly castZ = new Float32Array(MAX_ENTITIES);
  private readonly loweredAt = new Float32Array(MAX_ENTITIES);
  /** Prey of a Viper: how far it still seemed to be from its new place when the pull began, when that was, and who pulls. */
  private readonly dragX = new Float32Array(MAX_ENTITIES);
  private readonly dragZ = new Float32Array(MAX_ENTITIES);
  private readonly dragAt = new Float32Array(MAX_ENTITIES);
  private readonly dragger = new Int32Array(MAX_ENTITIES);
  /** Viper: whom it pulls, or `SPITS` while a clot waits for the frame in which its mouth has been posed. */
  private readonly prey = new Int32Array(MAX_ENTITIES);
  private readonly lastInject = new Float32Array(MAX_ENTITIES);
  private readonly lastInjectQueue = new Uint8Array(MAX_ENTITIES);
  /** Hatchery that received eggs since the last frame, and somebody who got back much of their health at once. */
  private fed = 0;
  private mended = 0;
  /** Landing time of the last bile or charge that was seen to leave. */
  private readonly lastThrown = new Float32Array(MAX_ENTITIES);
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
  private readonly scannedAt = new Float32Array(MAX_ENTITIES);
  /** Drawn speed in tiles per second. */
  readonly velocityX = new Float32Array(MAX_ENTITIES);
  readonly velocityZ = new Float32Array(MAX_ENTITIES);
  readonly found = new Int32Array(64);
  private readonly flash = new HitFlash();
  private readonly ruins = new Ruins();
  /** Until when a blow or shot is on its way to this body. */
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
  /** Shift towards the target when a blow lands. */
  private readonly lungeX = new Float32Array(MAX_ENTITIES);
  private readonly lungeZ = new Float32Array(MAX_ENTITIES);
  private readonly shot: AttackShot = {
    look: weaponLook(0, 0, false), attacker: 0, target: 0, muzzles: new Float32Array(MOST_MUZZLES * 3), muzzleCount: 0, count: 0, veiled: false, due: 0, damage: 0, range: 0, x: 0, y: 0, z: 0, radius: 0, slender: 1,
  };
  private world!: World;
  private time = 0;
  /** Frame in which each entity was last drawn: `drawn` is still being filled while effects ask who is near. */
  private readonly lastFrame = new Uint32Array(MAX_ENTITIES);
  private frame = 1;
  private fogEnabled = false;
  private playerFaction = 0;
  private readonly lastHp = new Float32Array(MAX_ENTITIES);
  private readonly lastAttack = new Float32Array(MAX_ENTITIES);
  private readonly generation = new Int32Array(MAX_ENTITIES).fill(-1);
  private readonly remembered = new Uint8Array(MAX_ENTITIES);
  private readonly constructing = new Uint8Array(MAX_ENTITIES);
  private corpses: Corpse[] = [];
  private effects!: CombatEffects;
  private decals!: GroundDecals;
  private field!: TerrainField;
  private map!: MapData;
  /** Tiles holding a gas building this frame; the geyser under it is not drawn. */
  private readonly tapped = new Set<number>();
  private sparkClock = 0;

  private readonly state: AnimState = {
    time: 0, seed: 0, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, contactAt: 0.119, chained: 1, combat: 0, cast: 0, aim: 0, aloft: 0, lock: 0, alt: 0, work: 0, cargo: 0,
    death: 0, build: 1, busy: 0, open: 0, sinceOpen: 99, progress: 0, research: 0, sinceScan: 99, health: 1,
  };
  private readonly look: { -readonly [K in keyof InstanceLook]: InstanceLook[K] } = { team: teamColor(0) };
  private readonly point = new Vector3();

  constructor(private readonly models: ModelField, private readonly view: WorldCamera) {
    view.pickEntity = (sx, sy, tolerance, accept) => this.pick(sx, sy, tolerance, accept);
    view.entityScreenBounds = (eid) => this.screenBounds(eid);
  }

  attach(map: MapData, field: TerrainField, effects: CombatEffects, decals: GroundDecals): void {
    this.map = map;
    this.field = field;
    this.effects = effects;
    effects.attach(this);
    this.decals = decals;
  }

  /** Call right before each simulation tick. */
  capturePositions(world: World): void {
    const n = world.nextEid;
    this.previousX.set(posX.subarray(0, n));
    this.previousY.set(posY.subarray(0, n));
  }

  private reset(world: World, eid: number): void {
    this.generation[eid] = world.generation[eid];
    this.previousX[eid] = posX[eid];
    this.previousY[eid] = posY[eid];
    this.x[eid] = posX[eid] / TILE_SIZE;
    this.z[eid] = posY[eid] / TILE_SIZE;
    // New units face the camera, slightly varied
    this.yaw[eid] = ((eid * 37) % 100) / 100 - 0.5;
    this.move[eid] = this.combat[eid] = this.aim[eid] = this.alt[eid] = this.work[eid] = this.busy[eid] = this.turn[eid] = 0;
    // Nobody marches in step
    this.stride[eid] = ((eid * 37) % 89) / 89 * 4;
    this.flash.reset(eid);
    this.lastCargo[eid] = cargoCount[eid];
    this.boneOffset[eid] = -1;
    this.aloft[eid] = this.lock[eid] = this.struckAt[eid] = this.dyingSince[eid] = this.doorsUntil[eid] = this.careUntil[eid] = this.care[eid] = this.careFor[eid] = this.lastThrown[eid] = 0;
    this.lastProduction[eid] = this.lastSecond[eid] = this.openUntil[eid] = this.open[eid] = this.research[eid] = this.larvaBurst[eid] = 0;
    this.scannedAt[eid] = this.castAt[eid] = this.loweredAt[eid] = this.dragAt[eid] = this.calledOff[eid] = -99;
    this.dragger[eid] = this.prey[eid] = 0;
    this.lastEnergy[eid] = energy[eid];
    this.lastInject[eid] = injectTimer[eid];
    this.lastInjectQueue[eid] = injectQueue[eid];
    this.expected[eid] = this.phase[eid] = this.victim[eid] = this.chained[eid] = this.attacks[eid] = 0;
    this.lastHp[eid] = hpCurrent[eid];
    this.lastAttack[eid] = atkLastTime[eid];
    this.remembered[eid] = 0;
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
    l.fade = l.flash = l.shimmer = 0;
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
    this.drawn.fill(0, 0, world.nextEid);
    this.constructing.fill(0, 0, world.nextEid);
    this.manned.fill(0, 0, world.nextEid);
    this.gunner.fill(0, 0, world.nextEid);
    this.sparkClock += ctx.dt;
    this.tapped.clear();
    this.fed = this.mended = 0;
    const needed = POSITION | HEALTH;
    for (let eid = 1; eid < world.nextEid; eid++) {
      // Before anybody is drawn, so that a body knows that a visible blow is on its way when its health drops
      if (atkLastTime[eid] !== this.lastAttack[eid] && this.generation[eid] === world.generation[eid]) this.noteAttack(eid);
      if (hpCurrent[eid] - this.lastHp[eid] > MENDED && this.lastHp[eid] > 0 && this.generation[eid] === world.generation[eid]) this.mended = eid;
      if (!hasComponentsIncludingDead(world, eid, BUILDING)) { if (hpCurrent[eid] > 0) this.noteCrew(eid); continue; }
      if (hpCurrent[eid] > 0 && (buildingType[eid] === BuildingType.Refinery || buildingType[eid] === BuildingType.Extractor)) {
        this.tapped.add(Math.floor(posY[eid] / TILE_SIZE) * this.map.cols + Math.floor(posX[eid] / TILE_SIZE));
      }
      if (injectTimer[eid] > this.lastInject[eid] || injectQueue[eid] > this.lastInjectQueue[eid]) this.fed = eid;
      if (this.lastInject[eid] > 0 && injectTimer[eid] !== this.lastInject[eid] && ctx.time >= this.lastInject[eid] - 0.1) this.larvaBurst[eid] = 1;
      this.lastInject[eid] = injectTimer[eid];
      this.lastInjectQueue[eid] = injectQueue[eid];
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
        if (this.isVisible(ctx, eid, true)) {
          if (dead) this.die(ctx, eid, true); else this.drawStructure(ctx, eid, onScreen);
        }
      } else if (hasComponentsIncludingDead(world, eid, UNIT_TYPE | RENDERABLE)) {
        if (loadedInto[eid] > 0 && this.drawn[loadedInto[eid]] === 1 && buildingType[loadedInto[eid]] === BuildingType.Bunker && !dead) this.fireFromBunker(ctx, eid, loadedInto[eid]);
        if (loadedInto[eid] > 0) { this.previousX[eid] = posX[eid]; this.previousY[eid] = posY[eid]; continue; }
        if (!this.isVisible(ctx, eid, false)) { this.trackQuietly(eid); continue; }
        if (dead) { if (!this.standsYet(ctx, eid, onScreen)) this.die(ctx, eid, false); } else this.drawUnit(ctx, eid, onScreen);
      }
    }
    this.drawCorpses(ctx);
    this.effects.forEachThrown(this.drawThrown);
  }

  private interpolate(eid: number, alpha: number): void {
    const dx = posX[eid] - this.previousX[eid];
    const dy = posY[eid] - this.previousY[eid];
    const jump = Math.abs(dx) + Math.abs(dy) > TELEPORT_TILES * TILE_SIZE;
    const t = jump ? 1 : alpha;
    const beforeX = this.x[eid];
    const beforeZ = this.z[eid];
    this.x[eid] = (this.previousX[eid] + dx * t) / TILE_SIZE;
    this.z[eid] = (this.previousY[eid] + dy * t) / TILE_SIZE;
    if (this.dragger[eid] > 0) this.pullIn(eid);
    else if (Math.abs(this.x[eid] - beforeX) + Math.abs(this.z[eid] - beforeZ) > 1 && unitType[eid] > 0 && loadedInto[eid] === 0 && this.lastFrame[eid] >= this.frame - 2) this.leapt(eid, beforeX, beforeZ);
    // Even-sized footprints are centred on a tile corner; the simulation stores the tile centre
    const def = buildingType[eid] > 0 ? BUILDING_DEFS[buildingType[eid]] : undefined;
    if (def && def.tileWidth % 2 === 0) this.x[eid] -= 0.5;
    if (def && def.tileHeight % 2 === 0) this.z[eid] -= 0.5;
    this.velocityX[eid] = jump ? 0 : (dx / TILE_SIZE) * 60;
    this.velocityZ[eid] = jump ? 0 : (dy / TILE_SIZE) * 60;
  }

  /** Something seen a moment ago is in a very different place: a tactical jump, or a Viper has caught it. */
  private leapt(eid: number, fromX: number, fromZ: number): void {
    const x = this.x[eid];
    const z = this.z[eid];
    if (unitType[eid] === UnitType.Battlecruiser) {
      const from = !this.fogEnabled || faction[eid] === this.playerFaction || isTileVisible(fromX * TILE_SIZE, fromZ * TILE_SIZE);
      if (from) this.effects.warp(fromX, this.y[eid] + 0.3, fromZ, true);
      if (this.sees(eid)) this.effects.warp(x, this.elevation(eid, unitModel(UnitType.Battlecruiser)?.meta.hover, this.field.heightAt(x, z)) + 0.3, z, false);
      return;
    }
    for (let viper = 1; viper < this.world.nextEid; viper++) {
      if (unitType[viper] !== UnitType.Viper || hpCurrent[viper] <= 0) continue;
      if (Math.abs(posX[viper] / TILE_SIZE + PREY_AT - x) > 0.6 || Math.abs(posY[viper] / TILE_SIZE - z) > 0.6) continue;
      this.dragX[eid] = fromX - x;
      this.dragZ[eid] = fromZ - z;
      this.dragAt[eid] = this.time;
      this.dragger[eid] = viper;
      this.prey[viper] = eid;
      this.castNow(viper, fromX, fromZ);
      this.pullIn(eid);
      return;
    }
  }

  /** First the tongue shoots out, then it brings its prey along. */
  private pullIn(eid: number): void {
    const u = (this.time - this.dragAt[eid] - SPELL_CONTACT) / (DRAGGED - SPELL_CONTACT);
    if (u >= 1 || u < -1) { this.dragger[eid] = 0; return; }
    const left = 1 - smooth(Math.max(0, u));
    this.x[eid] += this.dragX[eid] * left;
    this.z[eid] += this.dragZ[eid] * left;
  }

  private castNow(eid: number, x: number, z: number): void {
    this.castAt[eid] = this.time;
    this.castX[eid] = x;
    this.castZ[eid] = z;
  }

  /**
   * An ability projectile that names no attacker, from the place of its caster, in tiles. It leaves the gun of whoever stands there;
   * false when nobody is seen there.
   */
  castBolt(type: number, fromX: number, fromZ: number, toX: number, toZ: number, speed: number): boolean {
    // Nothing has been drawn before the first frame
    if (this.frame === 1) return false;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (unitType[eid] !== type || hpCurrent[eid] <= 0 || Math.abs(posX[eid] / TILE_SIZE - fromX) + Math.abs(posY[eid] / TILE_SIZE - fromZ) > 0.2) continue;
      this.castNow(eid, toX, toZ);
      if (!this.muzzleOf(eid, type === UnitType.Battlecruiser ? YAMATO_MUZZLE : 0, this.point)) return false;
      this.throwBolt(type, toX, toZ, speed);
      return true;
    }
    return false;
  }

  /** From `point` to whatever is at that spot. */
  private throwBolt(type: number, toX: number, toZ: number, speed: number): void {
    let y = this.field.heightAt(toX, toZ) + 0.3;
    if (this.near(toX, toZ, 0.12, 0, -1) > 0) y = this.y[this.found[0]] + this.height[this.found[0]] * 0.5;
    this.effects.bolt({ x: this.point.x, y: this.point.y, z: this.point.z }, { x: toX, y, z: toZ }, type, speed);
  }

  /** Spells show in the energy of the caster; where they went, in what they did. */
  private noteSpell(eid: number, type: number): void {
    const spent = this.lastEnergy[eid] - energy[eid];
    this.lastEnergy[eid] = energy[eid];
    if (spent < SPELL) return;
    if (type === UnitType.Raven) { if (spent < (AUTO_TURRET.energy + 75) / 2) this.loweredAt[eid] = this.time; return; }
    // The prey has told already
    if (type !== UnitType.Viper || this.castAt[eid] >= this.time - 0.05) return;
    let x = 0;
    let z = 0;
    let hits = 0;
    for (let other = 1; other < this.world.nextEid; other++) {
      if (hpCurrent[other] <= 0) continue;
      const fresh = this.time - 0.08;
      if (parasiticBombEndTime[other] - PARASITIC_BOMB_DURATION < fresh && blindingCloudEndTime[other] - BLINDING_CLOUD_DURATION < fresh) continue;
      if (Math.hypot(this.x[other] - this.x[eid], this.z[other] - this.z[eid]) > 14) continue;
      x += this.x[other]; z += this.z[other]; hits++;
    }
    const yaw = this.yaw[eid];
    if (hits === 0) { this.castNow(eid, this.x[eid] + Math.sin(yaw) * 4, this.z[eid] + Math.cos(yaw) * 4); return; }
    this.castNow(eid, x / hits, z / hits);
    this.prey[eid] = SPITS;
  }

  /** What comes out of the mouth of a Viper: a clot, or the tongue for as long as it holds its prey. */
  private lash(viper: number): void {
    const prey = this.prey[viper];
    if (prey !== SPITS && this.dragger[prey] !== viper) { this.prey[viper] = 0; return; }
    if (!this.muzzleOf(viper, 0, this.point)) return;
    if (prey === SPITS) {
      if (this.time - this.castAt[viper] < SPELL_CONTACT) return;
      this.prey[viper] = 0;
      this.throwBolt(UnitType.Viper, this.castX[viper], this.castZ[viper], 22);
      return;
    }
    this.effects.tongue(this.point, this.x[prey], this.y[prey] + this.height[prey] * 0.5, this.z[prey], Math.min(1, (this.time - this.dragAt[prey]) / SPELL_CONTACT));
  }

  private trackQuietly(eid: number): void {
    this.lastHp[eid] = hpCurrent[eid];
    this.lastEnergy[eid] = energy[eid];
    if (hpCurrent[eid] <= 0) return;
    this.releaseUnseen(eid);
    if (this.throwDue(eid)) this.throwFrom(eid, this.x[eid], this.field.heightAt(this.x[eid], this.z[eid]) + 0.6, this.z[eid]);
  }

  /** The attacker is cloaked, dug in, in the fog or off the screen, but its shot still arrives where it can be seen. */
  private releaseUnseen(eid: number): void {
    this.noteAttack(eid);
    if (this.phase[eid] === Attack.None) return;
    const contact = this.firesAt(eid);
    const since = this.time - atkLastTime[eid];
    if (since < contact - HALF_TICK) return;
    this.phase[eid] = Attack.None;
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

  private isVisible(ctx: FrameContext, eid: number, structure: boolean): boolean {
    const owner = faction[eid];
    if (owner === ctx.playerFaction || !ctx.fogEnabled || owner === Faction.None) {
      if ((structure && burrowed[eid] === 0) || owner === ctx.playerFaction || owner === Faction.None) return true;
    }
    // A burrowed tumor is hidden like any burrowed unit
    if (structure && owner !== ctx.playerFaction && owner !== Faction.None && burrowed[eid] === 1 && revealed[eid] !== 1) return false;
    const inSight = !ctx.fogEnabled || isTileVisible(posX[eid], posY[eid]);
    if (structure) {
      // Scouted structures stay on the map until someone looks again
      if (inSight) this.remembered[eid] = 1;
      // but not the ones that got up and left
      if (!inSight && takesMoves(eid)) this.remembered[eid] = 0;
      return this.remembered[eid] === 1;
    }
    if (!inSight) return false;
    return !((cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] !== 1);
  }

  private drawResource(ctx: FrameContext, eid: number): void {
    const gas = resourceType[eid] === ResourceType.Gas;
    if (gas && !this.isGeyserAnchor(eid)) return;
    const model = propModel(gas ? 'geyser' : (['mineralA', 'mineralB', 'mineralC'] as const)[eid % 3]);
    if (!model) return;
    const s = this.resetState(ctx.time, eid);
    s.health = hpMax[eid] > 0 ? Math.max(0.05, resourceRemaining[eid] / hpMax[eid]) : 1;
    const y = this.field.heightAt(this.x[eid], this.z[eid]);
    this.models.add(model, s, this.x[eid], y, this.z[eid], gas ? 0 : ((eid * 29) % 7) * 0.12 - 0.36, this.resetLook(0));
    this.remember(eid, model, y);
  }

  /** A geyser is a 2x2 block of resource tiles; its bottom-right tile carries the model for all four. */
  private isGeyserAnchor(eid: number): boolean {
    const col = Math.floor(posX[eid] / TILE_SIZE);
    const row = Math.floor(posY[eid] / TILE_SIZE);
    const gasAt = (c: number, r: number): boolean => c >= 0 && r >= 0 && this.map.tiles[r * this.map.cols + c] === TileType.Gas;
    let left = 0;
    let up = 0;
    while (gasAt(col - left - 1, row)) left++;
    while (gasAt(col, row - up - 1)) up++;
    if (left % 2 === 0 || up % 2 === 0 || this.tapped.has(row * this.map.cols + col)) return false;
    this.x[eid] -= 0.5;
    this.z[eid] -= 0.5;
    return true;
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
    const model = structureModel(type);
    if (!model) return;
    const def = BUILDING_DEFS[type];
    const x = this.x[eid];
    const z = this.z[eid];
    const y = type === BuildingType.Rock ? this.field.heightAt(x, z) : this.field.heightAt(x, z);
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
    const working = !building && (tumor ? own && tumorReady(eid, ctx.time) : bunker || gas ? this.manned[eid] === 1 : prodUnitType[eid] > 0 || prodSlot2UnitType[eid] > 0 || prodQueueLen[eid] > 0 || upgradingTo[eid] > 0);
    this.busy[eid] = approach(this.busy[eid], working ? 1 : 0, ctx.dt * 2);
    this.open[eid] = approach(this.open[eid], this.openUntil[eid] > ctx.time ? 1 : 0, ctx.dt * (this.openUntil[eid] > ctx.time ? 6 : 1.8));
    this.research[eid] = approach(this.research[eid], labResearch[eid] > 0 || prodUnitType[eid] >= UPGRADE_RESEARCH_OFFSET ? 1 : 0, ctx.dt * 2);
    this.larvaBurst[eid] = approach(this.larvaBurst[eid], 0, ctx.dt / BURST_FADE);
    const s = this.resetState(ctx.time, eid);
    s.busy = this.busy[eid];
    s.alt = this.alt[eid];
    s.open = this.open[eid];
    s.sinceOpen = this.sinceOpen(eid);
    s.research = this.research[eid];
    s.progress = this.progressOf(eid);
    s.sinceScan = ctx.time - this.scannedAt[eid];
    if (isHatchType(type)) {
      s.alt = upgradingTo[eid] > 0 ? s.progress : 0;
      s.work = injectTimer[eid] > 0 ? Math.max(0, Math.min(1, 1 - (injectTimer[eid] - ctx.time) / INJECT_LARVA_TIME)) : 0;
      s.cargo = this.larvaBurst[eid];
    }
    s.build = progress;
    s.health = health;
    this.applyAttack(ctx, eid, s, 0);
    if (bunker) this.crewFire(ctx, eid, s);
    const look = this.resetLook(type === BuildingType.Rock ? Faction.None : faction[eid]);
    this.applyFlash(eid, look);
    if (building && !zerg) look.clipY = y + Math.max(0.06, progress * model.meta.height * 1.02);
    const yaw = type === BuildingType.Rock ? ((eid * 13) % 4) * (Math.PI / 2) : form && !form.air ? this.crawl(eid, s, up, ctx.dt) : 0;
    const offset = this.models.add(model, s, x, y, z, yaw, look);
    if (type === BuildingType.SpineCrawler) this.reachOut(eid, model, offset);
    this.release(s, eid, model, offset, x, z);
    if (!building) this.smokeOf(eid, model, offset, ctx.dt);

    const size = Math.max(def?.tileWidth ?? 1, def?.tileHeight ?? 1);
    if (building) {
      const name = zerg ? 'buildCocoon' : 'bunkerScaffold';
      const helper = propModel(name);
      const shrink = zerg ? 1 - Math.max(0, (progress - 0.55) / 0.45) : 1;
      if (helper && shrink > 0.02 && type !== BuildingType.Rock) {
        const h = this.resetState(ctx.time, eid);
        h.busy = 1;
        this.models.add(helper, h, x, y, z, 0, this.resetLook(faction[eid]), (size / 3) * (zerg ? 0.55 + 0.45 * shrink : 1) * Math.max(0.02, Math.min(1, shrink * 3)));
      }
      if (!zerg && Math.random() < ctx.dt * 7) {
        const a = Math.random() * 4 | 0;
        const u = (Math.random() - 0.5) * size * 0.85;
        const edge = size * 0.43;
        this.effects.spark({ x: x + (a === 0 ? edge : a === 1 ? -edge : u), y: y + progress * model.meta.height * 0.95, z: z + (a === 2 ? edge : a === 3 ? -edge : u) });
      }
    } else if (health < 0.67 && type !== BuildingType.Rock) {
      this.effects.burning(x, y + lift, z, size * 0.5, 1 - health, !zerg, ctx.dt);
    }
    if (type !== BuildingType.Rock) this.decals.add(Decal.Contact, x, z, size * 0.72, 0, 0.75 * (form?.air ? 1 - this.alt[eid] : 1));
    const addonKind = addonType[eid] || addonPending[eid];
    if (addonKind > 0) {
      const addon = propModel(addonKind === 1 ? 'techLab' : 'reactor');
      if (addon) {
        const progress = labResearch[eid] > 0 ? share(labProgress[eid], labTimeTotal[eid]) : this.progressOf(eid);
        const a = this.resetState(ctx.time, eid);
        a.progress = progress;
        a.busy = addonPending[eid] > 0 ? 1 : Math.max(this.busy[eid], this.research[eid]);
        a.open = this.open[eid];
        a.sinceOpen = this.sinceOpen(eid);
        a.research = this.research[eid];
        const ax = x + size / 2 + 1;
        const az = z + size / 2 - 1;
        const ay = this.field.heightAt(ax, az);
        const addonLook = this.resetLook(faction[eid]);
        if (addonPending[eid] > 0) {
          a.build = 1 - addonProgress[eid] / addonTimeTotal[eid];
          addonLook.clipY = ay + Math.max(0.05, a.build * addon.meta.height);
        }
        this.models.add(addon, a, ax, ay, az, 0, addonLook);
      }
    }
    if (isHatchType(type) && !building) this.drawBrood(ctx, eid, x, z);
  }

  /** How far a flying structure has raised itself. */
  private flightOf(eid: number): number { return MOBILE_FORMS[buildingType[eid]]?.air ? FLIGHT_HEIGHT * this.alt[eid] : 0; }

  /** Steps and heading of a Crawler on its roots. Rooted ones face the camera like every structure. */
  private crawl(eid: number, s: AnimState, up: boolean, dt: number): number {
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
      this.stride[eid] = (this.stride[eid] + (walking ? speed * dt : 0)) % 4096;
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

  /** Larvae and eggs lie in front of their hatchery. */
  private drawBrood(ctx: FrameContext, eid: number, x: number, z: number): void {
    const larva = propModel('larva');
    const egg = propModel('egg');
    let slot = 0;
    const place = (): { x: number; z: number } => {
      const row = (slot / 5) | 0;
      const col = slot % 5;
      slot++;
      return { x: x + (col - 2) * 0.85 + (row % 2) * 0.4, z: z + 3.1 + row * 0.7 };
    };
    if (egg) {
      const count = Math.min(PROD_QUEUE_MAX, prodQueueLen[eid]);
      const drawEgg = (remaining: number, total: number): void => {
        const at = place();
        const s = this.resetState(ctx.time, eid + slot * 11);
        s.busy = total > 0 ? 1 - Math.max(0, remaining) / total : 0;
        const y = this.field.heightAt(at.x, at.z);
        this.models.add(egg, s, at.x, y, at.z, slot * 0.7, this.resetLook(faction[eid]));
        this.decals.add(Decal.Contact, at.x, at.z, 0.4, 0, 0.8);
      };
      if (prodUnitType[eid] > 0) drawEgg(prodProgress[eid], prodTimeTotal[eid]);
      for (let i = 0; i < count; i++) {
        const q = eid * PROD_QUEUE_MAX + i;
        if (prodQueue[q] > 0 && prodQueueTimeTotal[q] > 0) drawEgg(prodQueueProgress[q], prodQueueTimeTotal[q]);
      }
    }
    if (larva) {
      const count = Math.min(19, larvaCount[eid]);
      for (let i = 0; i < count; i++) {
        const at = place();
        const wander = ctx.time * 0.35 + i * 2.1 + eid;
        const lx = at.x + Math.sin(wander) * 0.22;
        const lz = at.z + Math.cos(wander * 0.8) * 0.16;
        const s = this.resetState(ctx.time, eid + i * 7);
        s.move = 1;
        s.stride = ctx.time * 0.4;
        this.models.add(larva, s, lx, this.field.heightAt(lx, lz), lz, wander + Math.PI / 2, this.resetLook(faction[eid]));
        this.decals.add(Decal.Contact, lx, lz, 0.24, 0, 0.7);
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

  /** What a Cyclone holds with Lock On, or 0. */
  private lockedOn(eid: number): number {
    const target = lockOnTarget[eid];
    return unitType[eid] === UnitType.Cyclone && lockOnEndTime[eid] > this.time && target > 0 && hpCurrent[target] > 0 ? target : 0;
  }

  /** Height of its feet, or of its keel. Whatever lands in its other form comes down with the transformation, not with the rules. */
  private elevation(eid: number, hover: number | undefined, ground: number): number {
    const share = LANDS_WHEN_ALTERNATE.has(unitType[eid]) ? 1 - this.alt[eid] : isAir[eid];
    return ground + (Math.max(ground, 0.4) + (hover ?? DEFAULT_HOVER) - ground) * share;
  }

  /** Where a weapon or an emitter of a unit is in this very frame. False when the unit was not drawn. */
  muzzleOf(eid: number, index: number, out: Vector3): boolean {
    const muzzle = unitModel(unitType[eid])?.meta.muzzles?.[index];
    if (!muzzle || this.drawn[eid] !== 1 || this.boneOffset[eid] < 0) return false;
    transformPoint(this.models.matrices, this.boneOffset[eid] + (unitModel(unitType[eid])?.partIndex.get(muzzle.part) ?? 0) * 12, muzzle.at, out);
    return true;
  }

  /** Seconds from the start of its attack until the damage, by the same rule as the simulation. */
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
    const travelling = speed > 0.25 && speed < 40;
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
    if (type === UnitType.Viper || type === UnitType.Raven) this.noteSpell(eid, type);
    const cast = this.castSince(eid);
    const casting = cast < CAST_PERIOD;
    if (travelling) desired = Math.atan2(vx, vz);
    else if (casting) desired = this.castYaw(eid);
    else if (type === UnitType.Infestor && neuralEndTime[eid] > ctx.time && neuralTarget[eid] > 0) desired = Math.atan2(this.x[neuralTarget[eid]] - x, this.z[neuralTarget[eid]] - z);
    else if (fighting && !TURRETED.has(type)) desired = targetYaw;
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
        || (type === UnitType.Battlecruiser && cast < YAMATO_GLOW) ? 1 : this.alternate(eid);
      const dig = BURROW_TIME[type as UnitType];
      const next = approach(this.alt[eid], pose, dt * (type === UnitType.SiegeTank ? 0.42 : type === UnitType.Ghost ? 5 : type === UnitType.Battlecruiser && pose === 1 ? 14 : dig ? 1 / dig : 1.6));
      this.settle(eid, type, model, x, z, next);
      this.alt[eid] = next;
      if (type === UnitType.Queen) {
        this.noteCare(eid, ctx.time);
        const caring = this.careUntil[eid] > ctx.time ? this.care[eid] : Care.None;
        this.work[eid] = approach(this.work[eid], caring === Care.Feed ? 1 : 0, dt * 4);
        this.busy[eid] = approach(this.busy[eid], caring === Care.Heal ? 1 : 0, dt * 4);
      } else if (type === UnitType.Medivac) {
        if (cargoCount[eid] !== this.lastCargo[eid]) this.doorsUntil[eid] = ctx.time + DOORS_OPEN;
        this.lastCargo[eid] = cargoCount[eid];
        this.work[eid] = approach(this.work[eid], this.doorsUntil[eid] > ctx.time ? 1 : 0, dt * 4);
      } else if (type === UnitType.Battlecruiser) {
        const jump = jumpChannelEnd[eid] > 0 ? Math.max(0, Math.min(1, 1 - (jumpChannelEnd[eid] - ctx.time) / TACTICAL_JUMP_CHANNEL)) : 0;
        this.work[eid] = jump > 0 ? jump : approach(this.work[eid], 0, dt * 2.5);
      } else {
        this.work[eid] = approach(this.work[eid], hasWork(eid, this.constructing[eid]) ? 1 : 0, dt * 6);
        if (type === UnitType.SCV) this.busy[eid] = approach(this.busy[eid], workerState[eid] !== WorkerState.Mining && hasWork(eid, this.constructing[eid]) ? 1 : 0, dt * 6);
      }
    }

    const ground = this.field.heightAt(x, z);
    const y = this.elevation(eid, model.meta.hover, ground);
    this.remember(eid, model, y);
    // Workers vanish inside the refinery while they collect gas
    if (workerState[eid] === WorkerState.Mining && workerTargetEid[eid] > 0 && resourceType[workerTargetEid[eid]] === ResourceType.Gas) {
      this.drawn[eid] = 0;
      this.lastFrame[eid] = 0;
      return;
    }
    if (!onScreen) { this.trackQuietly(eid); return; }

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
    const channel = type === UnitType.Infestor && neuralEndTime[eid] > ctx.time && neuralTarget[eid] > 0;
    if (casting || channel) s.contactAt = SPELLCASTERS.has(type) ? SPELL_CONTACT : this.damagePoint(eid);
    if (type === UnitType.Battlecruiser && cast < YAMATO_GLOW) s.sinceAttack = cast;
    else if (casting && type !== UnitType.Reaper && cast < s.sinceAttack) {
      // The model throws bile and fungal with the movement of its attack
      s.sinceAttack = cast;
      s.attackPeriod = CAST_PERIOD;
      s.combat = Math.max(s.combat, Math.min(1, cast / (contactTime(s.contactAt, CAST_PERIOD) * 0.7)));
      this.combat[eid] = s.combat;
    }
    // Neural parasite holds the arms where the cast put them for as long as it lasts
    if (channel) {
      s.sinceAttack = Math.min(ctx.time - neuralEndTime[eid] + NEURAL_PARASITE_DURATION, SPELL_CONTACT * (1 + Math.sin(ctx.time * 9) * 0.03));
      s.attackPeriod = CAST_PERIOD;
      s.combat = this.combat[eid] = 1;
    }
    if (type === UnitType.Reaper && kd8LandTime[eid] > 0) {
      s.alt = Math.max(0, Math.min(1, (ctx.time - kd8LandTime[eid] + KD8_DELAY) / THROW_TIME));
    }
    const look = this.resetLook(faction[eid]);
    this.applyFlash(eid, look);
    // A burrowed unit is a disturbed patch of ground, not a ghost
    if (cloaked[eid] === 1 && burrowed[eid] === 0) { look.fade = 0.55; look.shimmer = 1; }
    if (jammedUntil[eid] > ctx.time) look.shimmer = 0.8;
    if (stimEndTime[eid] > ctx.time) this.effects.stimmed(x, y + model.meta.height * 0.8, z, model.meta.radius, dt);
    const slopeX = isAir[eid] === 1 ? 0 : this.field.heightAt(x + 0.3, z) - this.field.heightAt(x - 0.3, z);
    const slopeZ = isAir[eid] === 1 ? 0 : this.field.heightAt(x, z + 0.3) - this.field.heightAt(x, z - 0.3);
    const yaw = this.yaw[eid];
    // Lean with the ramp
    const pitch = -Math.atan((slopeX * Math.sin(yaw) + slopeZ * Math.cos(yaw)) / 0.6) * 0.8;

    if (morphTarget[eid] > 0 && morphTimeTotal[eid] > 0) {
      const cocoon = propModel(isAir[eid] === 1 ? 'airCocoon' : 'cocoon');
      if (cocoon) {
        s.busy = 1 - Math.max(0, morphProgress[eid]) / morphTimeTotal[eid];
        this.models.add(cocoon, s, x, y, z, yaw, look);
        this.boneOffset[eid] = -1;
        this.decals.add(Decal.Contact, x, z, 0.6, 0, 0.8);
        return;
      }
    }
    // A melee attacker is drawn where its weapon touches the target; the unit itself, its ring and its health bar stay
    const lunge = this.lunge(eid, model, s);
    const drawX = x + this.lungeX[eid] * lunge;
    const drawZ = z + this.lungeZ[eid] * lunge;
    const offset = this.models.add(model, s, drawX, y, drawZ, yaw, look, 1, pitch);
    this.boneOffset[eid] = offset;
    const airborne = y - ground;
    this.decals.add(Decal.Contact, drawX, drawZ, model.meta.radius * (airborne > 1 ? 1.1 : 1.3), 0, airborne > 1 ? 0.45 : 0.9);
    this.release(s, eid, model, offset, drawX, drawZ);
    if (type === UnitType.Queen && this.care[eid] === Care.Heal && this.careUntil[eid] > ctx.time && this.careFor[eid] > 0) {
      transformPoint(this.models.matrices, offset + (model.partIndex.get('gland') ?? 0) * 12, QUEEN_POUCH, this.point);
      this.effects.transfusion(this.point, this.careFor[eid], HEAL_TIME - this.careUntil[eid] + ctx.time, dt);
    }
    if (type === UnitType.Viper && this.prey[eid] !== 0) this.lash(eid);
    if (this.throwDue(eid)) {
      const from = model.meta.muzzles?.[type === UnitType.Reaper ? 1 : 0];
      if (from) transformPoint(this.models.matrices, offset + (model.partIndex.get(from.part) ?? 0) * 12, from.at, this.point);
      else this.point.set(x, y + model.meta.height, z);
      this.throwFrom(eid, this.point.x, this.point.y, this.point.z);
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
      this.effects.exhaust({ x: this.point.x, y: this.point.y, z: this.point.z }, WARM_ENGINES.has(type) ? 0xff9a4a : 0x6fc0ff, model.meta.radius * 0.45);
    }
    if (this.move[eid] > 0.6 && airborne < 1 && model.meta.radius > 0.55 && !HEAVY.has(type) && Math.random() < dt * 7) this.effects.dust(x - Math.sin(yaw) * 0.4, ground, z - Math.cos(yaw) * 0.4, 1, model.meta.radius * 0.8);
    if (type === UnitType.Medivac && this.work[eid] > 0.05) this.effects.loadingBay(x, y, z, ground, this.work[eid], dt);
    if (type === UnitType.SCV && this.busy[eid] > 0.5 && this.muzzleOf(eid, 0, this.point)) this.effects.weld(this.point, 1.5, dt);
    if (this.work[eid] > 0.5 && (type === UnitType.SCV || type === UnitType.Drone || type === UnitType.MULE) && Math.random() < dt * 9) {
      const reach = model.meta.radius + 0.25;
      const at = { x: x + Math.sin(yaw) * reach, y: y + 0.4, z: z + Math.cos(yaw) * reach };
      if (type === UnitType.Drone) this.effects.dust(at.x, y, at.z, 1, 0.2, 0, 0x6fa8d8);
      else if (type !== UnitType.SCV || this.busy[eid] < 0.5) this.effects.spark(at);
    }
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

  /** Her energy tells what a Queen has just done: eggs for a hatchery, a transfusion, or a tumor. */
  private noteCare(eid: number, time: number): void {
    const spent = this.lastEnergy[eid] - energy[eid];
    this.lastEnergy[eid] = energy[eid];
    if (spent < INJECT_LARVA_COST * 0.8) return;
    if (spent > INJECT_LARVA_COST * 1.5) { this.care[eid] = Care.Heal; this.careFor[eid] = this.mended; this.careUntil[eid] = time + HEAL_TIME; return; }
    if (this.fed === 0) return;
    this.care[eid] = Care.Feed;
    this.careFor[eid] = this.fed;
    this.careUntil[eid] = time + FEED_TIME;
  }

  /** The moment at which bile or charge leaves the thrower has come. */
  private throwDue(eid: number): boolean {
    const type = unitType[eid];
    const lands = type === UnitType.Ravager ? bileLandTime[eid] : type === UnitType.Reaper ? kd8LandTime[eid] : 0;
    if (lands <= 0 || lands === this.lastThrown[eid]) return false;
    return this.time >= lands - (type === UnitType.Reaper ? KD8_DELAY - THROW_TIME * LETS_GO : BILE_FLIGHT - contactTime(this.damagePoint(eid), CAST_PERIOD));
  }

  private throwFrom(eid: number, x: number, y: number, z: number): void {
    const bile = unitType[eid] === UnitType.Ravager;
    const lands = bile ? bileLandTime[eid] : kd8LandTime[eid];
    this.lastThrown[eid] = lands;
    const toX = (bile ? bileLandX[eid] : kd8LandX[eid]) / TILE_SIZE;
    const toZ = (bile ? bileLandY[eid] : kd8LandY[eid]) / TILE_SIZE;
    if (lands > this.time) this.effects.lob(unitType[eid], x, y, z, toX, this.field.heightAt(toX, toZ), toZ, lands - this.time);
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

  /** Seconds since the unit began to throw bile, a charge or a fungal; large when it did not. Abilities have clocks of their own. */
  private castSince(eid: number): number {
    const type = unitType[eid];
    if (type === UnitType.Viper || type === UnitType.Raven || type === UnitType.Battlecruiser) return this.time >= this.castAt[eid] ? this.time - this.castAt[eid] : 99;
    const lands = type === UnitType.Ravager ? bileLandTime[eid] : type === UnitType.Reaper ? kd8LandTime[eid] : type === UnitType.Infestor ? fungalLandTime[eid] : 0;
    if (lands <= 0) return 99;
    const since = this.time - lands + (type === UnitType.Ravager ? BILE_FLIGHT : type === UnitType.Reaper ? KD8_DELAY : FUNGAL_DELAY);
    return since >= 0 ? since : 99;
  }

  /** Yaw towards the spot a cast is meant for. */
  private castYaw(eid: number): number {
    const type = unitType[eid];
    if (type === UnitType.Viper || type === UnitType.Raven || type === UnitType.Battlecruiser) return Math.atan2(this.castX[eid] - this.x[eid], this.castZ[eid] - this.z[eid]);
    const toX = type === UnitType.Ravager ? bileLandX[eid] : type === UnitType.Reaper ? kd8LandX[eid] : fungalLandX[eid];
    const toY = type === UnitType.Ravager ? bileLandY[eid] : type === UnitType.Reaper ? kd8LandY[eid] : fungalLandY[eid];
    return Math.atan2(toX - posX[eid], toY - posY[eid]);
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
    if (this.victim[eid] > 0) this.expected[this.victim[eid]] = Math.max(this.expected[this.victim[eid]], start + this.damagePoint(eid) + FLIGHT_ALLOWANCE);
    // Those in the blast lose health with the rules, but light up when the round arrives
    this.lead[eid] = 0;
    if (target <= 0 || this.height[target] === 0) return;
    const versusAir = isAir[target] === 1;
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
    const muzzles = shot.look.ports ?? model.meta.muzzles;
    shot.muzzleCount = 0;
    if (muzzles) {
      for (let i = 0; i < muzzles.length && i < MOST_MUZZLES; i++) {
        transformPoint(this.models.matrices, offset + (model.partIndex.get(muzzles[i].part) ?? 0) * 12, muzzles[i].at, this.point);
        this.addMuzzle(this.point.x, this.point.y, this.point.z);
      }
    }
    if (shot.muzzleCount === 0) this.addMuzzle(x, this.y[eid] + model.meta.height * 0.6, z);
    if (phase === Attack.Started) {
      this.phase[eid] = Attack.Swinging;
      this.effects.swing(shot, Math.max(0, contact - since));
    }
    if (since < contact - HALF_TICK) return;
    this.phase[eid] = Attack.None;
    this.effects.attack(shot);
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
    const contact = this.landsAt(eid);
    const since = this.time - atkLastTime[eid];
    if (atkLastTime[eid] <= 0 || since > contact + 0.32 || target <= 0 || this.height[target] === 0 || (this.phase[eid] === Attack.None && since < contact - HALF_TICK)) return;
    const back = Math.max(0, (since - contact - 0.08) / 0.24);
    const out = since < contact ? Math.max(0, (since / contact - 0.4) / 0.6) ** 1.6 : 1 - back * back * (3 - 2 * back);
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
    shot.count = this.attacks[eid];
    // The gun that is seen to recoil is the one that fires; same reckoning as in battlecruiserMotion.ts
    if (unitType[eid] === UnitType.Battlecruiser) shot.count = Math.round((atkLastTime[eid] + seedOf(eid) * 7) * 6) >>> 0;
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
    const slits = structureModel(buildingType[bunker])?.meta.muzzles;
    if (target <= 0 || this.height[target] === 0 || !slits) return;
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
    this.aimShot(eid, target);
    shot.x = this.x[bunker]; shot.y = this.y[bunker]; shot.z = this.z[bunker];
    shot.radius = this.radius[eid] || 0.4;
    shot.muzzleCount = 0;
    // Along the slit, which runs across the direction to it
    const aside = (((eid * 7) % 5) / 4 - 0.5) * 0.5;
    const across = Math.hypot(best[0], best[2]) || 1;
    this.addMuzzle(this.x[bunker] + best[0] + (best[2] / across) * aside, this.y[bunker] + best[1], this.z[bunker] + best[2] - (best[0] / across) * aside);
    shot.slender = BUNKER_SLENDER;
    this.effects.attack(shot);
    shot.slender = 1;
  }

  /** Young on their way from a Brood Lord to the ground, legs flailing. */
  private readonly drawThrown = (x: number, y: number, z: number, heading: number, progress: number, seed: number, thrower: number): void => {
    const model = unitModel(UnitType.Broodling);
    if (!model) return;
    const s = this.resetState(this.time, 1);
    s.seed = seed;
    s.move = 1;
    s.stride = progress * 3;
    this.models.add(model, s, x, y - 0.2, z, heading, this.resetLook(faction[thrower]), 1, progress * 7 + seed * 6, seed * 3);
  };

  private die(ctx: FrameContext, eid: number, structure: boolean): void {
    if (vanished[eid] === 1) return;
    if (this.drawnDeath(eid)) return;
    const type = structure ? buildingType[eid] : unitType[eid];
    const model = structure ? structureModel(type) : unitModel(type);
    if (!model) return;
    const y = this.y[eid] || this.field.heightAt(this.x[eid], this.z[eid]);
    if (structure) { this.collapse(ctx, eid, model, y); return; }
    this.effects.unitDeath(this.x[eid], y, this.z[eid], model.meta.radius, faction[eid], type, this.substance(eid));
    if (this.corpses.length > 80) this.corpses.shift();
    this.corpses.push({
      model, x: this.x[eid], y, z: this.z[eid], yaw: this.yaw[eid], start: ctx.time - (type === UnitType.Baneling ? SKIN_TEARS : 0), faction: faction[eid], seed: this.state.seed,
      air: isAir[eid] === 1, alt: this.alt[eid], stride: this.stride[eid],
    });
  }

  /** A structure breaks down, its add-on a moment after it. */
  private collapse(ctx: FrameContext, eid: number, model: Model, y: number): void {
    const type = buildingType[eid];
    const x = this.x[eid];
    const z = this.z[eid];
    const width = BUILDING_DEFS[type]?.tileWidth ?? 1;
    const size = Math.max(width, BUILDING_DEFS[type]?.tileHeight ?? 1);
    const rock = type === BuildingType.Rock;
    const stuff = rock ? Stuff.Rock : isZergStructure(type) ? Stuff.Growth : Stuff.Steel;
    const seed = ((eid * 73) % 97) / 97;
    const build = buildState[eid] === BuildState.UnderConstruction ? Math.max(0.03, Math.min(1, buildProgress[eid])) : 1;
    const owner = rock ? Faction.None : faction[eid];
    this.ruins.add(model, x, y - this.flightOf(eid), z, this.field.heightAt(x, z), rock ? ((eid * 13) % 4) * (Math.PI / 2) : MOBILE_FORMS[type]?.air === false ? this.yaw[eid] : 0, owner, stuff, width / 2, ctx.time, seed, this.alt[eid], build, isAir[eid] === 1);
    const kind = addonType[eid] || addonPending[eid];
    const addon = kind > 0 ? propModel(kind === 1 ? 'techLab' : 'reactor') : null;
    if (!addon) return;
    const ax = x + size / 2 + 1;
    const az = z + size / 2 - 1;
    const ay = this.field.heightAt(ax, az);
    this.ruins.add(addon, ax, ay, az, ay, 0, owner, stuff, 1, ctx.time + 0.22, fraction(seed * 3 + 0.4), 0, addonPending[eid] > 0 ? Math.max(0.03, 1 - addonProgress[eid] / addonTimeTotal[eid]) : 1, false);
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
      if (age > CORPSE_SECONDS + CORPSE_SINK_SECONDS || age < 0 || (age > SKIN_TEARS * 2 && c.model === burst)) continue;
      this.corpses[kept++] = c;
      const s = this.resetState(ctx.time, 1);
      s.seed = c.seed;
      s.stride = c.stride;
      s.alt = c.alt;
      s.death = Math.min(1, age / CORPSE_SECONDS);
      const look = this.resetLook(c.faction);
      const sink = Math.max(0, (age - CORPSE_SECONDS) / CORPSE_SINK_SECONDS);
      // They sink into the ground whole; only the last remains dissolve, since that shows as a pattern of dots
      look.fade = Math.max(0, sink - 0.75) * 4;
      // The dead darken, so that the living stand out
      look.shimmer = -0.7 * Math.min(1, age / 0.45);
      const y = c.y - sink * sink * Math.max(0.35, c.model.meta.radius * 1.1);
      // Flyers tumble inside their own death pose; mark the crash
      if (c.air && age >= 0.8 && age - ctx.dt < 0.8) {
        this.effects.explosion({ x: c.x, y: this.field.heightAt(c.x, c.z) + 0.4, z: c.z }, c.model.meta.radius, c.faction === Faction.Zerg);
      }
      const offset = this.models.add(c.model, s, c.x, y, c.z, c.yaw, look);
      const torn = c.air && age < 0.8 && c.faction === Faction.Terran ? c.model.meta.exhausts : undefined;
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
