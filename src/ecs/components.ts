import { MAX_ENTITIES } from '../constants';
import { componentBit, World } from './world';

// ── Component bits ──
export const POSITION = componentBit();
export const VELOCITY = componentBit();
export const HEALTH = componentBit();
export const ATTACK = componentBit();
export const MOVEMENT = componentBit();
export const SELECTABLE = componentBit();
export const RENDERABLE = componentBit();
export const UNIT_TYPE = componentBit();
export const ABILITY = componentBit();
export const RESOURCE = componentBit();
export const WORKER = componentBit();
export const BUILDING = componentBit();
export const SUPPLY = componentBit();

// ── Position (x, y) ──
export const posX = new Float32Array(MAX_ENTITIES);
export const posY = new Float32Array(MAX_ENTITIES);

// ── Velocity (vx, vy) ──
export const velX = new Float32Array(MAX_ENTITIES);
export const velY = new Float32Array(MAX_ENTITIES);

// ── Health (current, max) ──
export const hpCurrent = new Float32Array(MAX_ENTITIES);
export const hpMax = new Float32Array(MAX_ENTITIES);

// ── Attack ──
export const atkDamage = new Float32Array(MAX_ENTITIES);
export const atkRange = new Float32Array(MAX_ENTITIES);
export const atkCooldown = new Float32Array(MAX_ENTITIES);
export const atkLastTime = new Float32Array(MAX_ENTITIES);
/** Game time from which the unit's ability with a cooldown (Yamato, Bile, charge, Fungal, Lock On) can be used again. Attacks do not touch it. */
export const abilityReadyAt = new Float32Array(MAX_ENTITIES);
/** Whom the attack that has started will hit at its damage point; 0 while no blow is under way. */
export const blowTarget = new Int32Array(MAX_ENTITIES);
/** When that attack started, and `atkLastTime` before it, given back if the blow is called off. */
export const blowStart = new Float32Array(MAX_ENTITIES);
/** When it may next call for help. */
export const nextHelpCall = new Float64Array(MAX_ENTITIES);
/** Where its last attack went, in radians. */
export const aim = new Float32Array(MAX_ENTITIES);
export const blowBefore = new Float32Array(MAX_ENTITIES);
export const atkSplash = new Float32Array(MAX_ENTITIES);
export const atkMinRange = new Float32Array(MAX_ENTITIES);

// ── Movement ──
export const moveSpeed = new Float32Array(MAX_ENTITIES);
export const groupSpeed = new Float32Array(MAX_ENTITIES); // 0 = use own speed, >0 = capped group speed
/** -1: no goal. The corner of the map at 0 is a place like any other. */
export const moveTargetX = new Float32Array(MAX_ENTITIES).fill(-1);
export const moveTargetY = new Float32Array(MAX_ENTITIES).fill(-1);
/** Index into path array, -1 = no path */
export const movePathIndex = new Int16Array(MAX_ENTITIES);

// ── Selectable ──
/** 0 = not selected, 1 = selected */
export const selected = new Uint8Array(MAX_ENTITIES);
/** Faction enum value */
export const faction = new Uint8Array(MAX_ENTITIES);

// ── Renderable ──
/** Collision radius in pixels; half the footprint width for structures. */
export const bodyRadius = new Float32Array(MAX_ENTITIES);
export const renderWidth = new Float32Array(MAX_ENTITIES);
export const renderHeight = new Float32Array(MAX_ENTITIES);
export const renderTint = new Uint32Array(MAX_ENTITIES);

// ── Unit type ──
export const unitType = new Uint8Array(MAX_ENTITIES);

// ── Air / targeting capability ──
/** 1 = this unit is an air unit (flies over terrain, separate z-layer) */
export const isAir = new Uint8Array(MAX_ENTITIES);
/** 1 = this unit can attack ground targets */
export const canTargetGround = new Uint8Array(MAX_ENTITIES);
/** 1 = this unit can attack air targets */
export const canTargetAir = new Uint8Array(MAX_ENTITIES);

// ── Combat target ──
/** Entity ID of current attack target, -1 = no target */
export const targetEntity = new Int16Array(MAX_ENTITIES);

// ── Command mode ──
/** CommandMode enum value: Idle=0, Move=1, AttackMove=2, AttackTarget=3 */
export const commandMode = new Uint8Array(MAX_ENTITIES);

// ── Attack flash timer (seconds remaining) ──
export const atkFlashTimer = new Float32Array(MAX_ENTITIES);

// ── Bonus damage & armor ──
/** Extra damage applied when target has matching armor tag */
export const bonusDmg = new Float32Array(MAX_ENTITIES);
/** ArmorClass bits that trigger the bonus (-1 = no bonus) */
export const bonusVsTag = new Int8Array(MAX_ENTITIES);
/** ArmorClass bits */
export const armorClass = new Uint8Array(MAX_ENTITIES);
/** Flat damage reduction applied before final damage (upgraded by armor upgrades) */
export const baseArmor = new Float32Array(MAX_ENTITIES);
/** Sum of committed incoming damage from pending attacks — used for overkill prevention */
export const pendingDamage = new Float32Array(MAX_ENTITIES);
/** Lifetime kill count for this entity */
export const killCount = new Uint16Array(MAX_ENTITIES);
/** Veterancy level: 0=Novice, 1=Veteran, 2=Elite, 3=Hero */
export const veterancyLevel = new Uint8Array(MAX_ENTITIES);
/** gameTime when next auto-acquire is allowed (0.15s cooldown between scans) */
export const nextAutoAcquireTime = new Float32Array(MAX_ENTITIES);
/** 1 = an idle unit has gone after somebody by itself and belongs at postX, postY (systems/Posts.ts). */
/** Abilities whose automatic use the player has switched the other way from how it stands at first (`data/autocast.ts`). */
export const autocastFlip = new Uint8Array(MAX_ENTITIES);
export const awayFromPost = new Uint8Array(MAX_ENTITIES);
export const postX = new Float32Array(MAX_ENTITIES);
export const postY = new Float32Array(MAX_ENTITIES);
/** 1 = it went too far and minds no enemy until it is back. */
export const overextended = new Uint8Array(MAX_ENTITIES);
export const homeTries = new Uint8Array(MAX_ENTITIES);
export const nextHomeTry = new Float32Array(MAX_ENTITIES);

// ── Ability: Stim Pack ──
/** gameTime when stim expires, 0 = not stimmed */
export const stimEndTime = new Float32Array(MAX_ENTITIES);

// ── Ability: Concussive Shells (debuff on target) ──
/** gameTime when slow expires, 0 = not slowed */
export const slowEndTime = new Float32Array(MAX_ENTITIES);
/** Speed reduction multiplier (0.5 = 50% slower), 0 = no slow */
export const slowFactor = new Float32Array(MAX_ENTITIES);

// ── Ability: Siege Mode ──
/** SiegeMode enum: 0=Mobile, 1=Sieged, 2=Packing, 3=Unpacking */
export const siegeMode = new Uint8Array(MAX_ENTITIES);
/** gameTime when pack/unpack transition completes */
export const siegeTransitionEnd = new Float32Array(MAX_ENTITIES);

// ── Ability: Roach Regen ──
/** gameTime of last attack-dealt or damage-received */
export const lastCombatTime = new Float32Array(MAX_ENTITIES);

// ── Death animation ──
/** gameTime when unit died (0 = alive). Used for shrink/fade-out animation. */
export const deathTime = new Float32Array(MAX_ENTITIES);

// ── Cloak ──
/** Energy pool for cloaking. Max 200, drains 0.5/s while cloaked. */
export const energy = new Float32Array(MAX_ENTITIES);
/** 1 = cloaked, 0 = visible */
export const cloaked = new Uint8Array(MAX_ENTITIES);
/** 1 = burrowed, 0 = above ground. Separate from cloak. */
export const burrowed = new Uint8Array(MAX_ENTITIES);
/** 1 = an Overlord that spreads creep wherever it stands still. */
export const creepGen = new Uint8Array(MAX_ENTITIES);

// ── Detection ──
/** 1 = this entity is a detector (MissileTurret, SporeCrawler, Overseer, Raven) */
export const isDetector = new Uint8Array(MAX_ENTITIES);
/** Detection range in world pixels */
export const detectionRange = new Float32Array(MAX_ENTITIES);
/** 1 = revealed by detection this tick (reset each frame) */
export const revealed = new Uint8Array(MAX_ENTITIES);

// ── Tactical Jump (Battlecruiser) ──
/** Game time when jump channel completes (0 = not channeling) */
export const jumpChannelEnd = new Float32Array(MAX_ENTITIES);
/** Cooldown expiry time (0 = available) */
export const jumpCooldownEnd = new Float32Array(MAX_ENTITIES);
/** Target coordinates for the jump */
export const jumpTargetX = new Float32Array(MAX_ENTITIES);
export const jumpTargetY = new Float32Array(MAX_ENTITIES);

// ── Transport / Cargo ──
/** Max number of units this entity can carry (Medivac=8) */
export const cargoCapacity = new Uint8Array(MAX_ENTITIES);
/** Current number of loaded units */
export const cargoCount = new Uint8Array(MAX_ENTITIES);
/** Entity ID of the transport this unit is loaded into (0 = not loaded) */
export const loadedInto = new Int16Array(MAX_ENTITIES);
/** 1 = told to get out of its transport as soon as it can */
export const steppingOut = new Uint8Array(MAX_ENTITIES);
/** Game time at which a transport may let the next one out */
export const nextUnloadAt = new Float32Array(MAX_ENTITIES);
/** Medivac Boost: game time when boost expires (0 = no boost) */
export const boostEndTime = new Float32Array(MAX_ENTITIES);
/** Medivac Boost: game time when cooldown expires (0 = available) */
export const boostCooldownEnd = new Float32Array(MAX_ENTITIES);

// ── Morph ──
/** Target unit type to morph into (0 = not morphing) */
export const morphTarget = new Uint8Array(MAX_ENTITIES);
/** Morph timer remaining (seconds) */
export const morphProgress = new Float32Array(MAX_ENTITIES);
/** Total morph time for progress bar */
export const morphTimeTotal = new Float32Array(MAX_ENTITIES);

// ── Resource node ──
/** ResourceType enum: Mineral=1, Gas=2 */
export const resourceType = new Uint8Array(MAX_ENTITIES);
export const resourceRemaining = new Float32Array(MAX_ENTITIES);
/** How many workers are currently mining this resource entity */
export const workerCountOnResource = new Uint8Array(MAX_ENTITIES);

// ── Worker ──
/** WorkerState enum: Idle=0, MovingToResource=1, Mining=2, ReturningToBase=3 */
export const workerState = new Uint8Array(MAX_ENTITIES);
export const workerCarrying = new Float32Array(MAX_ENTITIES);
/** Resource entity being gathered from, -1 = none */
export const workerTargetEid = new Int16Array(MAX_ENTITIES);
export const workerMineTimer = new Float32Array(MAX_ENTITIES);
export const workerBaseX = new Float32Array(MAX_ENTITIES);
export const workerBaseY = new Float32Array(MAX_ENTITIES);
/** Where the field or well was that a worker last set out for, so that one like it is looked for there once it is gone. */
export const workerSpotX = new Float32Array(MAX_ENTITIES);
export const workerSpotY = new Float32Array(MAX_ENTITIES);

// ── Patrol ──
/** World position where patrol command was issued (one end of patrol route) */
export const patrolOriginX = new Float32Array(MAX_ENTITIES);
export const patrolOriginY = new Float32Array(MAX_ENTITIES);

// ── Stuck detection ──
/** gameTime when this entity last moved (path-following) */
export const lastMovedTime = new Float32Array(MAX_ENTITIES);

// ── Larva (Zerg Hatchery production) ──
/** Current larva count on this Hatchery (0-LARVA_MAX) */
export const larvaCount = new Uint8Array(MAX_ENTITIES);
/** Countdown to next larva spawn, in seconds */
export const larvaRegenTimer = new Float32Array(MAX_ENTITIES);
/** GameTime when inject larva completes (0 = no inject active) */
export const injectTimer = new Float32Array(MAX_ENTITIES);
/** Further injects waiting behind the running one. */
export const injectQueue = new Uint8Array(MAX_ENTITIES);

// ── Ability: Corrosive Bile (Ravager) ──
/** gameTime when the bile impacts the target location, 0 = inactive */
export const bileLandTime = new Float32Array(MAX_ENTITIES);
/** World X position of the bile impact */
export const bileLandX = new Float32Array(MAX_ENTITIES);
/** World Y position of the bile impact */
export const bileLandY = new Float32Array(MAX_ENTITIES);

// ── Ability: Fungal Growth (Infestor) ──
/** gameTime when the fungal growth impacts the target location, 0 = inactive */
export const fungalLandTime = new Float32Array(MAX_ENTITIES);
/** World X position of the fungal impact */
export const fungalLandX = new Float32Array(MAX_ENTITIES);
/** World Y position of the fungal impact */
export const fungalLandY = new Float32Array(MAX_ENTITIES);

// ── Ability: KD8 Charge (Reaper) ──
/** gameTime when the KD8 charge detonates at the target location, 0 = inactive */
export const kd8LandTime = new Float32Array(MAX_ENTITIES);
/** World X position of the KD8 charge detonation */
export const kd8LandX = new Float32Array(MAX_ENTITIES);
/** World Y position of the KD8 charge detonation */
export const kd8LandY = new Float32Array(MAX_ENTITIES);

// ── Ability: Caustic Spray (Corruptor) ──
/** Entity ID of the building being channeled on, -1 = no channel */
export const causticTarget = new Int16Array(MAX_ENTITIES);
/** When the unit was last told to stop. */
export const stoppedAt = new Float32Array(MAX_ENTITIES);
/** Ghost taking aim: its target, when the shot goes off (0 = not aiming) and its own health when it started. */
export const snipeTarget = new Int16Array(MAX_ENTITIES);
export const snipeEnd = new Float32Array(MAX_ENTITIES);
export const snipeHealth = new Float32Array(MAX_ENTITIES);
/**
 * The ability a unit is casting, as its CommandType (0 = none), and the stage it is in; see ecs/casting.ts. While a cast runs the unit stands.
 * The stage began at `castStart` and takes `castLength` seconds; target (-1 = a spot) and spot are what it was aimed at.
 */
export const castAbility = new Uint8Array(MAX_ENTITIES);
export const castStage = new Uint8Array(MAX_ENTITIES);
export const castStart = new Float32Array(MAX_ENTITIES);
export const castLength = new Float32Array(MAX_ENTITIES);
export const castTarget = new Int16Array(MAX_ENTITIES);
export const castTargetGeneration = new Uint32Array(MAX_ENTITIES);
export const castX = new Float32Array(MAX_ENTITIES);
export const castY = new Float32Array(MAX_ENTITIES);
/** Caught by a Viper: helpless until then, on the way since `draggedSince`, to `draggedBy`. */
export const draggedUntil = new Float32Array(MAX_ENTITIES);
export const draggedSince = new Float32Array(MAX_ENTITIES);
export const draggedBy = new Int16Array(MAX_ENTITIES);
/** A jump over a cliff, see ecs/jumping.ts: seconds since its start, how long it takes (0 = none), and from where to where. */
export const jumpTime = new Float32Array(MAX_ENTITIES);
export const jumpLength = new Float32Array(MAX_ENTITIES);
export const jumpFromX = new Float32Array(MAX_ENTITIES);
export const jumpFromY = new Float32Array(MAX_ENTITIES);
export const jumpToX = new Float32Array(MAX_ENTITIES);
export const jumpToY = new Float32Array(MAX_ENTITIES);
/** Fungal Growth eats at the unit until then. */
export const fungalEnd = new Float32Array(MAX_ENTITIES);
/** Until when whoever has attacked stays in its victim's view, and whether it is now (AttackReveal). */
export const shownUntil = new Float32Array(MAX_ENTITIES);
export const shownByAttack = new Uint8Array(MAX_ENTITIES);
/** Until when a Transfuse goes on healing. */
export const transfuseEnd = new Float32Array(MAX_ENTITIES);
/** Until when an EMP keeps a cloaked unit in view. */
export const empRevealEnd = new Float32Array(MAX_ENTITIES);

// ── Ability: Cyclone Lock-On ──
/** Target entity ID for Lock-On channel, -1 = no lock */
export const lockOnTarget = new Int16Array(MAX_ENTITIES);
/** gameTime when Lock-On expires (0 = inactive) */
export const lockOnEndTime = new Float32Array(MAX_ENTITIES);

// ── Ability: Thor Anti-Air Mode ──
/** 0 = High Impact Payload (one large target, range 11), 1 = Explosive Payload (splash, range 10); numbers in systems/weapons.ts */
export const thorMode = new Uint8Array(MAX_ENTITIES);

// ── Ability: Blinding Cloud (debuff on victim) ──
/** gameTime when blinding cloud range reduction expires (0 = not affected) */
export const blindingCloudEndTime = new Float32Array(MAX_ENTITIES);

// ── Ability: Parasitic Bomb (debuff on target air unit) ──
/** gameTime when parasitic bomb expires (0 = not affected) */
export const parasiticBombEndTime = new Float32Array(MAX_ENTITIES);
/** Faction of the caster who applied the parasitic bomb */
export const parasiticBombCasterFaction = new Uint8Array(MAX_ENTITIES);

// ── Ability: Neural Parasite (Infestor) ──
/** Entity ID of the target being mind-controlled, -1 = none (on Infestor) */
export const neuralTarget = new Int16Array(MAX_ENTITIES);
/** gameTime when the channel ends (on Infestor) */
export const neuralEndTime = new Float32Array(MAX_ENTITIES);
/** The side a unit under a Neural Parasite came from and goes back to; 0 = it is its own master. */
export const mindHome = new Uint8Array(MAX_ENTITIES);

// ── Supply Depot lowered state ──
/** 0 = raised (default), 1 = lowered (walkable) */
export const depotLowered = new Uint8Array(MAX_ENTITIES);

// ── Structures that fly or walk ──
/** Mobility: 0 = stands in its place, 1 = lifting off or uprooting, 2 = on the move, 3 = landing or rooting */
export const mobility = new Uint8Array(MAX_ENTITIES);
/** gameTime when it is up, or down again */
export const mobilityUntil = new Float32Array(MAX_ENTITIES);
/** Tile it is settling on */
export const landCol = new Uint16Array(MAX_ENTITIES);
export const landRow = new Uint16Array(MAX_ENTITIES);

// ── Ability: Hellion/Hellbat Transform ──
/** 0 = Hellion (ranged), 1 = Hellbat (melee) */
export const hellbatMode = new Uint8Array(MAX_ENTITIES);

// ── Addon (Tech Lab / Reactor) ──
/** 0=none, 1=TechLab, 2=Reactor */
export const addonType = new Uint8Array(MAX_ENTITIES);
/** Add-on under construction (AddonType); the building cannot train meanwhile. */
export const addonPending = new Uint8Array(MAX_ENTITIES);
/** The add-on's own entity, and of an add-on the building it belongs to; 0 = none. Only `ecs/addons.ts` writes these four. */
export const addonEid = new Uint32Array(MAX_ENTITIES);
export const addonHost = new Uint32Array(MAX_ENTITIES);
/** 1 when the entity turned into something else and leaves no corpse. */
export const vanished = new Uint8Array(MAX_ENTITIES);
/** 1 when a structure under construction was cancelled by its owner: it falls apart, but nobody has lost it. */
export const calledOff = new Uint8Array(MAX_ENTITIES);
/** Health of the Drone that went into an unfinished structure and comes out again when that is cancelled. */
export const droneInside = new Float32Array(MAX_ENTITIES);
/** Banelings: 1 = "Enable Structure Attack". */
export const bitesStructures = new Uint8Array(MAX_ENTITIES);
/** Structure a worker is walking to place (BuildingType, 0 = none) and its tile. */
export const plannedBuilding = new Uint8Array(MAX_ENTITIES);
export const plannedCol = new Uint16Array(MAX_ENTITIES);
export const plannedRow = new Uint16Array(MAX_ENTITIES);
/** Part of a Shift-queued list: the worker waits at the site until there is money. 2 = the player has been told. */
export const plannedPatience = new Uint8Array(MAX_ENTITIES);

// ── Building ──
/** BuildingType enum value */
export const buildingType = new Uint8Array(MAX_ENTITIES);
/** BuildState enum: 0=none, 1=UnderConstruction, 2=Complete */
export const buildState = new Uint8Array(MAX_ENTITIES);
/** Construction progress 0.0 to 1.0 */
export const buildProgress = new Float32Array(MAX_ENTITIES);
/** Total build time in seconds */
export const buildTimeTotal = new Float32Array(MAX_ENTITIES);
/** Entity ID of the SCV constructing this building, -1 = none */
export const builderEid = new Int16Array(MAX_ENTITIES);
/** Rally point world position, -1 = no rally */
export const rallyX = new Float32Array(MAX_ENTITIES);
export const rallyY = new Float32Array(MAX_ENTITIES);
/** Entity ID of rally target (resource/unit). 0 = no specific target. */
export const rallyTargetEid = new Int16Array(MAX_ENTITIES);

// ── Building Upgrade (Hatchery→Lair→Hive) ──
/** Target BuildingType being upgraded to, 0 = not upgrading */
export const upgradingTo = new Uint8Array(MAX_ENTITIES);
/** Upgrade timer remaining (seconds) */
export const upgradeProgress = new Float32Array(MAX_ENTITIES);
/** Total upgrade time */
export const upgradeTimeTotal = new Float32Array(MAX_ENTITIES);
/** UnitType currently being produced, 0 = idle */
export const prodUnitType = new Uint8Array(MAX_ENTITIES);
/** Production timer remaining (seconds) */
export const prodProgress = new Float32Array(MAX_ENTITIES);
/** Total production time for current unit */
export const prodTimeTotal = new Float32Array(MAX_ENTITIES);

// ── Reactor Slot 2 (parallel production for Reactor-equipped buildings) ──
export const prodSlot2UnitType = new Uint8Array(MAX_ENTITIES);
export const prodSlot2Progress = new Float32Array(MAX_ENTITIES);
export const prodSlot2TimeTotal = new Float32Array(MAX_ENTITIES);

// ── Supply ──
/** How much supply this entity provides */
export const supplyProvided = new Uint8Array(MAX_ENTITIES);
/** Game time at which a temporary unit ends, or 0. */
/** Game time at which a creep tumor may plant another; 0 when it cannot. */
export const tumorReadyAt = new Float32Array(MAX_ENTITIES);
/** Burrowing or unburrowing (Dig in SpecialistSystem), until `digUntil`. */
export const digState = new Uint8Array(MAX_ENTITIES);
export const digUntil = new Float32Array(MAX_ENTITIES);
/** Liberator Defender Mode (Zone in SpecialistSystem) and its target circle. */
export const zoneState = new Uint8Array(MAX_ENTITIES);
export const zoneUntil = new Float32Array(MAX_ENTITIES);
export const zoneX = new Float32Array(MAX_ENTITIES);
export const zoneY = new Float32Array(MAX_ENTITIES);
/** Finished upgrades that the rules ask about on the unit itself: `Trait` bits from data/upgrades.ts. */
export const traits = new Uint16Array(MAX_ENTITIES);
/** Game time at which a Hellion, Viking or Thor has changed its shape, or 0. */
export const transformUntil = new Float32Array(MAX_ENTITIES);
/** Raven effects: cannot attack or cast; loses armour. */
export const jammedUntil = new Float32Array(MAX_ENTITIES);
export const armorShredEnd = new Float32Array(MAX_ENTITIES);
/** Research that goes on beside the production queue, in hatcheries only: upgrade type + 1, or 0. A Tech Lab researches in its own prodUnitType. */
export const labResearch = new Uint8Array(MAX_ENTITIES);
export const labProgress = new Float32Array(MAX_ENTITIES);
export const labTimeTotal = new Float32Array(MAX_ENTITIES);
/** Research that waits behind the one under way, in the structure or its Tech Lab: upgrade type + 1. */
export const RESEARCH_WAITING_MAX = 4;
export const researchWaiting = new Uint8Array(MAX_ENTITIES * RESEARCH_WAITING_MAX);
export const researchWaitingLen = new Uint8Array(MAX_ENTITIES);
export const expiresAt = new Float32Array(MAX_ENTITIES);
/** Speed cap (px/s) for the current mining leg; 0 = no cap. */
export const gatherLegSpeed = new Float32Array(MAX_ENTITIES);
/** On such a leg: how fast it goes right now, and the pixels it still has to walk. */
export const gatherSpeed = new Float32Array(MAX_ENTITIES);
export const gatherLeft = new Float32Array(MAX_ENTITIES);
/** How much supply this entity costs (1 for units, 0 for buildings) */
export const supplyCost = new Float32Array(MAX_ENTITIES);

// ── Production Queue ──
/** Storage per building. A hatchery full of injected larvae can hold this many eggs; other queues stop earlier. */
export const PROD_QUEUE_MAX = 20;
/** Flat queue: prodQueue[eid * PROD_QUEUE_MAX + i] = UnitType values */
export const prodQueue = new Uint8Array(MAX_ENTITIES * PROD_QUEUE_MAX);
/** Parallel morph timers for Zerg queue items (all morph simultaneously) */
export const prodQueueProgress = new Float32Array(MAX_ENTITIES * PROD_QUEUE_MAX);
export const prodQueueTimeTotal = new Float32Array(MAX_ENTITIES * PROD_QUEUE_MAX);
/** Number of items currently in the queue for each entity */
export const prodQueueLen = new Uint8Array(MAX_ENTITIES);
/** A number of its own for every egg, beside the order it grows from, and kept by what hatches. The rules do not read them. */
export const prodSerial = new Uint32Array(MAX_ENTITIES);
export const prodQueueSerial = new Uint32Array(MAX_ENTITIES * PROD_QUEUE_MAX);
export const hatchedFrom = new Uint32Array(MAX_ENTITIES);
/** Of an egg: its hatchery, the number of its order there (0 = no egg), and its place in front of the hatchery. */
export const eggHome = new Int32Array(MAX_ENTITIES);
export const eggSerial = new Uint32Array(MAX_ENTITIES);
export const eggSpot = new Uint8Array(MAX_ENTITIES);

// ── Path storage (per-entity, up to 64 waypoints) ──
const MAX_PATH_LENGTH = 64;
export const paths: Float32Array[] = new Array(MAX_ENTITIES);
export const pathLengths = new Uint8Array(MAX_ENTITIES);

export function setPath(eid: number, waypoints: Array<[number, number]>): void {
  gatherLegSpeed[eid] = gatherSpeed[eid] = 0; // a new path always starts uncapped
  const len = Math.min(waypoints.length, MAX_PATH_LENGTH);
  if (!paths[eid]) {
    paths[eid] = new Float32Array(MAX_PATH_LENGTH * 2);
  }
  for (let i = 0; i < len; i++) {
    paths[eid][i * 2] = waypoints[i][0];
    paths[eid][i * 2 + 1] = waypoints[i][1];
  }
  pathLengths[eid] = len;
  movePathIndex[eid] = 0;
}

/** Append waypoints to an existing path (for shift-queue commands) */
export function appendPath(eid: number, waypoints: Array<[number, number]>): void {
  if (!paths[eid]) {
    paths[eid] = new Float32Array(MAX_PATH_LENGTH * 2);
  }
  const currentLen = pathLengths[eid];
  const addLen = Math.min(waypoints.length, MAX_PATH_LENGTH - currentLen);
  for (let i = 0; i < addLen; i++) {
    paths[eid][(currentLen + i) * 2] = waypoints[i][0];
    paths[eid][(currentLen + i) * 2 + 1] = waypoints[i][1];
  }
  pathLengths[eid] = currentLen + addLen;
  // If unit was idle (no path), start following from the beginning of the appended segment
  if (movePathIndex[eid] < 0) {
    movePathIndex[eid] = currentLen;
  }
}

export function getPathWaypoint(eid: number, index: number): [number, number] | null {
  if (index < 0 || index >= pathLengths[eid]) return null;
  return [paths[eid][index * 2], paths[eid][index * 2 + 1]];
}

/** One coordinate of a waypoint that exists; for hot paths, where `getPathWaypoint` would make an array each time. */
export const waypointX = (eid: number, index: number): number => paths[eid][index * 2];
export const waypointY = (eid: number, index: number): number => paths[eid][index * 2 + 1];

/** Add all components for a unit entity */
export function addUnitComponents(world: World, eid: number): void {
  world.mask[eid] |= POSITION | VELOCITY | HEALTH | ATTACK | MOVEMENT | SELECTABLE | RENDERABLE | UNIT_TYPE | ABILITY;
}

/** Add WORKER component to an existing unit entity */
export function addWorkerComponent(world: World, eid: number): void {
  world.mask[eid] |= WORKER;
}

/** Add components for a resource node entity (mineral patch, gas geyser) */
export function addResourceComponents(world: World, eid: number): void {
  world.mask[eid] |= POSITION | HEALTH | SELECTABLE | RENDERABLE | RESOURCE;
  workerCountOnResource[eid] = 0; // entity ids are recycled; a stale count would block the patch
}

/** Add components for a building entity */
export function addBuildingComponents(world: World, eid: number): void {
  world.mask[eid] |= POSITION | HEALTH | SELECTABLE | RENDERABLE | BUILDING | SUPPLY;
  workerCountOnResource[eid] = 0;
}

/** Reset all component data for an entity */
export function resetComponents(eid: number): void {
  posX[eid] = 0; posY[eid] = 0;
  velX[eid] = 0; velY[eid] = 0;
  hpCurrent[eid] = 0; hpMax[eid] = 0;
  atkDamage[eid] = 0; atkRange[eid] = 0; atkCooldown[eid] = 0;
  blowTarget[eid] = 0; blowStart[eid] = 0; blowBefore[eid] = 0; aim[eid] = 0; nextHelpCall[eid] = 0;
  atkLastTime[eid] = 0; abilityReadyAt[eid] = 0; atkSplash[eid] = 0; atkMinRange[eid] = 0;
  prodSerial[eid] = 0; hatchedFrom[eid] = 0; eggHome[eid] = eggSerial[eid] = eggSpot[eid] = 0; prodQueueSerial.fill(0, eid * PROD_QUEUE_MAX, (eid + 1) * PROD_QUEUE_MAX);
  bonusDmg[eid] = 0; bonusVsTag[eid] = -1; armorClass[eid] = 0; baseArmor[eid] = 0;
  pendingDamage[eid] = 0; killCount[eid] = 0; veterancyLevel[eid] = 0;
  nextAutoAcquireTime[eid] = 0;
  autocastFlip[eid] = 0;
  awayFromPost[eid] = overextended[eid] = homeTries[eid] = 0;
  nextHomeTry[eid] = 0;
  moveSpeed[eid] = 0; moveTargetX[eid] = -1; moveTargetY[eid] = -1;
  groupSpeed[eid] = 0;
  movePathIndex[eid] = -1;
  selected[eid] = 0; faction[eid] = 0;
  bodyRadius[eid] = 0; renderWidth[eid] = 0; renderHeight[eid] = 0; renderTint[eid] = 0;
  unitType[eid] = 0;
  isAir[eid] = 0;
  canTargetGround[eid] = 0;
  canTargetAir[eid] = 0;
  pathLengths[eid] = 0;
  targetEntity[eid] = -1;
  commandMode[eid] = 0;
  atkFlashTimer[eid] = 0;
  stimEndTime[eid] = 0;
  slowEndTime[eid] = 0;
  slowFactor[eid] = 0;
  siegeMode[eid] = 0;
  siegeTransitionEnd[eid] = 0;
  lastCombatTime[eid] = 0;
  deathTime[eid] = 0;
  energy[eid] = 0;
  cloaked[eid] = 0;
  burrowed[eid] = 0;
  creepGen[eid] = 0;
  isDetector[eid] = 0;
  detectionRange[eid] = 0;
  revealed[eid] = 0;
  jumpChannelEnd[eid] = 0;
  jumpCooldownEnd[eid] = 0;
  jumpTargetX[eid] = 0;
  jumpTargetY[eid] = 0;
  cargoCapacity[eid] = 0;
  cargoCount[eid] = 0;
  loadedInto[eid] = 0;
  steppingOut[eid] = 0;
  nextUnloadAt[eid] = 0;
  boostEndTime[eid] = 0;
  boostCooldownEnd[eid] = 0;
  morphTarget[eid] = 0;
  morphProgress[eid] = 0;
  morphTimeTotal[eid] = 0;
  resourceType[eid] = 0;
  resourceRemaining[eid] = 0;
  workerCountOnResource[eid] = 0;
  workerState[eid] = 0;
  workerCarrying[eid] = 0;
  workerTargetEid[eid] = -1;
  workerMineTimer[eid] = 0;
  workerBaseX[eid] = 0;
  workerBaseY[eid] = 0;
  workerSpotX[eid] = workerSpotY[eid] = 0;
  patrolOriginX[eid] = 0;
  patrolOriginY[eid] = 0;
  lastMovedTime[eid] = 0;
  larvaCount[eid] = 0;
  larvaRegenTimer[eid] = 0;
  injectTimer[eid] = 0;
  injectQueue[eid] = 0;
  bileLandTime[eid] = 0;
  bileLandX[eid] = 0;
  bileLandY[eid] = 0;
  fungalLandTime[eid] = 0;
  fungalLandX[eid] = 0;
  fungalLandY[eid] = 0;
  kd8LandTime[eid] = 0;
  kd8LandX[eid] = 0;
  kd8LandY[eid] = 0;
  causticTarget[eid] = -1;
  stoppedAt[eid] = 0;
  snipeEnd[eid] = 0;
  snipeTarget[eid] = -1;
  castAbility[eid] = 0; castStage[eid] = 0; castStart[eid] = 0; castLength[eid] = 0;
  castTarget[eid] = -1; castTargetGeneration[eid] = 0; castX[eid] = 0; castY[eid] = 0;
  draggedUntil[eid] = 0; draggedSince[eid] = 0; draggedBy[eid] = -1;
  jumpTime[eid] = 0; jumpLength[eid] = 0;
  fungalEnd[eid] = 0;
  empRevealEnd[eid] = 0;
  transfuseEnd[eid] = 0;
  shownUntil[eid] = 0;
  shownByAttack[eid] = 0;
  lockOnTarget[eid] = -1;
  lockOnEndTime[eid] = 0;
  thorMode[eid] = 0;
  hellbatMode[eid] = 0;
  blindingCloudEndTime[eid] = 0;
  parasiticBombEndTime[eid] = 0;
  parasiticBombCasterFaction[eid] = 0;
  neuralTarget[eid] = -1;
  neuralEndTime[eid] = 0;
  mindHome[eid] = 0;
  depotLowered[eid] = 0;
  mobility[eid] = 0;
  mobilityUntil[eid] = 0;
  landCol[eid] = 0;
  landRow[eid] = 0;
  addonType[eid] = 0;
  addonPending[eid] = 0;
  addonEid[eid] = 0;
  addonHost[eid] = 0;
  plannedBuilding[eid] = 0;
  plannedPatience[eid] = 0;
  vanished[eid] = 0; droneInside[eid] = calledOff[eid] = 0;
  bitesStructures[eid] = 0;
  buildingType[eid] = 0;
  buildState[eid] = 0;
  buildProgress[eid] = 0;
  buildTimeTotal[eid] = 0;
  builderEid[eid] = -1;
  rallyX[eid] = -1;
  rallyY[eid] = -1;
  rallyTargetEid[eid] = 0;
  upgradingTo[eid] = 0;
  upgradeProgress[eid] = 0;
  upgradeTimeTotal[eid] = 0;
  prodUnitType[eid] = 0;
  prodProgress[eid] = 0;
  prodTimeTotal[eid] = 0;
  prodSlot2UnitType[eid] = 0;
  prodSlot2Progress[eid] = 0;
  prodSlot2TimeTotal[eid] = 0;
  supplyProvided[eid] = 0;
  expiresAt[eid] = 0;
  labResearch[eid] = 0; labProgress[eid] = 0; labTimeTotal[eid] = 0;
  researchWaitingLen[eid] = 0;
  traits[eid] = 0;
  transformUntil[eid] = 0;
  digState[eid] = 0;
  digUntil[eid] = 0;
  zoneState[eid] = 0;
  zoneUntil[eid] = 0;
  zoneX[eid] = 0;
  zoneY[eid] = 0;
  jammedUntil[eid] = 0;
  armorShredEnd[eid] = 0;
  tumorReadyAt[eid] = 0;
  gatherLegSpeed[eid] = gatherSpeed[eid] = gatherLeft[eid] = 0;
  supplyCost[eid] = 0;
  // Clear production queue
  prodQueueLen[eid] = 0;
  const qBase = eid * PROD_QUEUE_MAX;
  for (let i = 0; i < PROD_QUEUE_MAX; i++) {
    prodQueue[qBase + i] = 0;
    prodQueueProgress[qBase + i] = 0;
    prodQueueTimeTotal[qBase + i] = 0;
  }
}
