import { casting } from '../ecs/casting';
import { onCreep } from './CreepSystem';
import { canStartResearch, getUpgradeCost, startResearch } from './UpgradeSystem';
import { isLevelled } from '../data/upgrades';
import { bitesStructures, buildProgress, siegeMode, stimEndTime } from '../ecs/components';
import { ArmorClass, SiegeMode } from '../constants';
import { castRange } from './castRanges';
import { burrowed, isAir, zoneState } from '../ecs/components';
import { isBunker } from './CargoSystem';
import { isTumor, tumorReady, tumorSpot } from './CreepTumorSystem';
import { canTargetAir, canTargetGround, cargoCapacity, cargoCount, loadedInto, moveSpeed, plannedBuilding, prodUnitType } from '../ecs/components';
import { CREEP_TUMOR_COST, DEFENDER_ZONE, LOCUST, TRANSFUSE_ENERGY_COST } from '../constants';
import { isMule, nearestTownHall } from './OrbitalSystem';
import { shutsPassage } from './TankRoom';
import { transforming } from './Transform';
import { BILE_RADIUS } from '../data/castTimes';
import { bodyGap, gapToPoint } from '../ecs/bodies';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { giveOrder } from '../simulation/AiOrders';
import { hasCastOrder } from './CastOrders';
import { unitOrders } from '../simulation/Orders';
import { ADDON_OFFSET, isAddon, MOBILE_FORMS, takesAddon } from '../data/mobileStructures';
import { adrift, takesMoves, whyItStays } from './MobileStructures';
import { armorClass, cloaked, hellbatMode, lastCombatTime, revealed } from '../ecs/components';
import { type World, entityExists, hasComponents } from '../ecs/world';
import { registerEntityLifecycleCleanup } from '../ecs/EntityLifecycle';
import {
  POSITION, BUILDING, HEALTH, UNIT_TYPE, WORKER, posX, posY, faction, hpCurrent, hpMax, commandMode, unitType, buildingType, buildState,
  addonHost, targetEntity, movePathIndex, abilityReadyAt, energy, injectTimer, atkDamage, atkRange, atkCooldown, atkLastTime, addonPending, upgradingTo, upgradeProgress,
  upgradeTimeTotal, larvaCount, workerState, workerTargetEid, workerBaseX, workerBaseY, resourceRemaining, addonType, morphTarget, supplyCost,
} from '../ecs/components';
import { findNearbyMinerals, findNearestMineral, hasCompletedBuilding } from '../ecs/queries';
import {
  Faction, UnitType, CommandMode, MAX_LIVE_ENTITIES, TILE_SIZE, BuildingType, BuildState, MAP_COLS, MAP_ROWS, UpgradeType, Difficulty,
  INJECT_LARVA_COST, WorkerState, AddonType, isHatchType, MORPH_DEFS, TECHLAB_UNITS, isCommandCenter, isTownHall,
  ORBITAL_CALL_COST, TileType,
} from '../constants';
import { findPath } from '../map/Pathfinder';
import { spatialHash } from '../ecs/SpatialHash';
import {
  worldToTile, tileToWorld, findNearestWalkableTile, snapToGeyser,
  playerStart, enemyStart, expansionSites, type MapData,
} from '../map/MapData';
import type { TilePos } from '../map/layouts';
import type { PlayerResources } from '../types';
import { productionOrder, UNIT_TECH } from '../data/techTree';
import { addUnitsInProduction, countOf, enqueueProduction, hasLarvaFor, hasQueueRoom, hasSupplyFor, queuedCount, SUPPLY_CAP, supplyInProduction } from './ProductionQueue';
import { canPlace, startAddon, type CreateBuilding } from './Construction';
import { resolveOrderRelationship } from '../simulation/OrderTransitions';
import { UNIT_DEFS } from '../data/units';
import { BUILDING_DEFS } from '../data/buildings';
import { rng } from '../utils/SeededRng';
import { fightingWorth, forceNear, fullPrice } from './ArmyWorth';
import { isLost } from './AiConcede';
import { windingUp } from './weapons';
import { hidingWish } from './AiHiding';
import { rooted } from './SpecialistSystem';
import { keepWall, waitingBuilder, wallSite } from './AiWall';
import { sideSees } from './FogSystem';
import { AI_LEVELS, type AiLevel } from '../data/aiLevels';
import { choosePlan, planId, planName, RESEARCH_OCCASIONS, type BuildOrderStep, type CompositionTarget, type Plan, type Share } from '../data/aiPlans';

// ─────────────────────────────────────────
// Orders: everything a player would click goes through the same command code
// ─────────────────────────────────────────
function order(world: World, type: CommandType, units: number[], extra: Partial<GameCommand> = {}): void {
  if (units.length === 0) return;
  for (const eid of units) brain.ordered.add(eid);
  brain.ordersGiven++;
  brain.apmBudget--;
  // Target 0 means the ground, whoever happens to stand there
  giveOrder(world, { type, units, targetEid: 0, ...extra });
}

function moveTo(world: World, units: number[], x: number, y: number): void {
  for (const eid of units) brain.goals.delete(eid);
  order(world, CommandType.Move, units, { wx: x, wy: y });
}

/** Attack-move, by way of a point if one is given. The units remember where they were going. */
function march(world: World, units: number[], x: number, y: number, by?: { x: number; y: number }): void {
  if (units.length === 0) return;
  const goal = { x, y };
  for (const eid of units) brain.goals.set(eid, goal);
  order(world, CommandType.StructureAttack, units.filter((eid) => unitType[eid] === UnitType.Baneling && bitesStructures[eid] === 0), { data: 1 });
  if (by) order(world, CommandType.AttackMove, units, { wx: by.x, wy: by.y });
  order(world, CommandType.AttackMove, units, { wx: x, wy: y, shiftHeld: by !== undefined });
}

/** After a bit of micro, go on to where the unit was sent. */
function carryOn(world: World, eid: number): void {
  const goal = brain.goals.get(eid);
  if (goal) order(world, CommandType.AttackMove, [eid], { wx: goal.x, wy: goal.y, shiftHeld: true });
}

/** Standing around with nothing to do and nothing to shoot at. */
function idle(world: World, eid: number): boolean {
  return commandMode[eid] === CommandMode.Idle && movePathIndex[eid] < 0 && targetEntity[eid] <= 0 && loadedInto[eid] === 0 &&
    !brain.ordered.has(eid) && !hasCastOrder(world, eid);
}

function living(world: World, units: Iterable<number>): number[] {
  return [...units].filter((eid) => entityExists(world, eid) && hpCurrent[eid] > 0);
}

/** One small correction per unit and `seconds`; without the pause they would twitch between two ideas. */
function mayMicro(eid: number, seconds: number): boolean {
  // An order now would cost it the shot it is about to fire
  if (windingUp(eid) || casting(eid) || brain.cachedGameTime < brain.microAt[eid] || brain.ordered.has(eid)) return false;
  brain.microAt[eid] = brain.cachedGameTime + seconds;
  return true;
}

/** A point on the way from one place to another, `tiles` along it or halfway. */
function pointOnWay(map: MapData, from: { x: number; y: number }, to: { x: number; y: number }, tiles?: number): { x: number; y: number } {
  const goal = worldToTile(to.x, to.y);
  const start = worldToTile(from.x, from.y);
  const leave = findNearestWalkableTile(map, start.col, start.row, goal) ?? start;
  const arrive = findNearestWalkableTile(map, goal.col, goal.row, leave) ?? goal;
  const path = findPath(map, leave.col, leave.row, arrive.col, arrive.row);
  if (path.length === 0) return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const points = [from, ...path.map(([col, row]) => tileToWorld(col, row))];
  const legs = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y));
  let left = tiles === undefined ? legs.reduce((sum, leg) => sum + leg, 0) / 2 : tiles * TILE_SIZE;
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i]) return { x: points[i].x + ((points[i + 1].x - points[i].x) * left) / legs[i], y: points[i].y + ((points[i + 1].y - points[i].y) * left) / legs[i] };
    left -= legs[i];
  }
  return points[points.length - 1];
}

/** Tiles that must stay open across a passage before a tank may set up in it. */
const TANK_ROOM = 7;

/** Whether the ground is wide enough here that a sieged tank does not shut the army in behind it. */
function roomToPass(map: MapData, x: number, y: number): boolean {
  const { col, row } = worldToTile(x, y);
  const open = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < map.cols && r < map.rows && map.walkable[r * map.cols + c] === 1;
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let width = 1;
    for (let i = 1; i < TANK_ROOM && open(col + dc * i, row + dr * i); i++) width++;
    for (let i = 1; i < TANK_ROOM && open(col - dc * i, row - dr * i); i++) width++;
    if (width < TANK_ROOM) return false;
  }
  return true;
}

/** Where the army waits: in front of the base closest to the enemy. */
function rallyPoint(world: World, map: MapData): { x: number; y: number } {
  const [goalX, goalY] = towardsEnemy();
  let front = 0;
  let distance = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !isTownHall(buildingType[eid]) || buildState[eid] !== BuildState.Complete) continue;
    const d = Math.hypot(posX[eid] - goalX, posY[eid] - goalY);
    if (d < distance) { distance = d; front = eid; }
  }
  if (front === 0) return tileToWorld(brain.aiBaseTile.col, brain.aiBaseTile.row);
  if (front !== brain.rallyBase) {
    brain.rallyBase = front;
    brain.rally = pointOnWay(map, { x: posX[front], y: posY[front] }, { x: goalX, y: goalY }, RALLY_TILES);
  }
  return brain.rally;
}
const RALLY_TILES = 9;

/** Fresh troops walk to the rally point instead of standing where they hatched. */
function gatherTroops(world: World, map: MapData, army: Set<number>): void {
  if (brain.cachedGameTime < brain.nextGather) return;
  brain.nextGather = brain.cachedGameTime + 3;
  const at = rallyPoint(world, map);
  const stray = living(world, army).filter((eid) => (!brain.isAttacking || !brain.goals.has(eid)) && !brain.held.has(eid) && idle(world, eid) && Math.hypot(posX[eid] - at.x, posY[eid] - at.y) > 7 * TILE_SIZE);
  order(world, CommandType.AttackMove, stray, { wx: at.x, wy: at.y });
}

/**
 * Medivacs fly with the soldiers, not to where those are sent: they are faster, and with nobody hurt nearby an
 * attack-move would take them over the enemy alone.
 */
function escort(world: World, map: MapData, army: Set<number>): void {
  if (!(brain.isAttacking || brain.isStaging || brain.defending) || brain.cachedGameTime < brain.nextEscort) return;
  brain.nextEscort = brain.cachedGameTime + 1;
  const soldiers = living(world, army).filter((eid) => atkDamage[eid] > 0 && isAir[eid] === 0 && loadedInto[eid] === 0 && brain.goals.has(eid));
  for (const eid of army) {
    if (unitType[eid] !== UnitType.Medivac || hpCurrent[eid] <= 0 || targetEntity[eid] > 0 || loadedInto[eid] > 0 || brain.ordered.has(eid) || hasCastOrder(world, eid) || resting(eid)) continue;
    let nearest = 0, distance = Infinity;
    for (const other of soldiers) {
      const away = (posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2;
      if (away < distance) { distance = away; nearest = other; }
    }
    if (nearest === 0) {
      // Nobody left to look after
      const home = rallyPoint(world, map);
      if (brain.goals.delete(eid)) order(world, CommandType.AttackMove, [eid], { wx: home.x, wy: home.y });
      continue;
    }
    let x = 0, y = 0, count = 0;
    for (const other of soldiers) if (Math.hypot(posX[other] - posX[nearest], posY[other] - posY[nearest]) < 6 * TILE_SIZE) { x += posX[other]; y += posY[other]; count++; }
    x /= count;
    y /= count;
    const sent = unitOrders(world).active(eid);
    const bound = sent ? Math.hypot(sent.x - x, sent.y - y) : Math.hypot(posX[eid] - x, posY[eid] - y);
    // Several at one spot push each other apart, which is no reason to call them back
    if (bound < (sent ? 2 : 4) * TILE_SIZE) continue;
    brain.goals.set(eid, { x, y });
    order(world, CommandType.AttackMove, [eid], { wx: x, wy: y });
  }
}

/** Troops that reached their goal and found nothing left to fight go for the closest structure they know of, or look for one. */
function pressOn(world: World, army: Set<number>): void {
  if (!brain.isAttacking || brain.cachedGameTime < brain.nextPress) return;
  brain.nextPress = brain.cachedGameTime + 2;
  const waiting = living(world, army).filter((eid) => unitType[eid] !== UnitType.Medivac && brain.goals.has(eid) && idle(world, eid) && !resting(eid) && !inFight(eid));
  if (waiting.length === 0) return;
  const lead = waiting[0];
  const next = placesLeft(world, waiting, posX[lead], posY[lead], 1)[0];
  if (!next) return;
  // Whoever has no weapon for it can do no more over the structure than it already does
  march(world, waiting.filter((eid) => canTargetGround[eid] === 1 || Math.hypot(posX[eid] - next.x, posY[eid] - next.y) > 5 * TILE_SIZE), next.x, next.y);
}

/** Structures this close together are one place to go to. */
const ONE_PLACE = 11 * TILE_SIZE;
/** Seconds after which a place is worth another look. */
const LOOK_AGAIN = 120;

/** Up to `most` places these troops could go for, the best first: known structures they can shoot at, then sites nobody has looked at lately. */
function placesLeft(world: World, troops: readonly number[], x: number, y: number, most: number): Array<{ x: number; y: number }> {
  const reachesAir = troops.some((eid) => canTargetAir[eid] === 1);
  const found: Array<{ x: number; y: number; far: number }> = [];
  for (const { type, air, x: atX, y: atY } of brain.knownStructures.values()) {
    if (air && !reachesAir) continue;
    // Without its bases the enemy is done: they come first unless something else is much closer
    found.push({ x: atX, y: atY, far: Math.hypot(atX - x, atY - y) - (isTownHall(type) ? 15 * TILE_SIZE : 0) });
  }
  found.sort((a, b) => a.far - b.far);
  const places: Array<{ x: number; y: number }> = [];
  const add = (at: { x: number; y: number }): void => {
    if (places.length < most && !places.some((other) => Math.hypot(other.x - at.x, other.y - at.y) < ONE_PLACE)) places.push({ x: at.x, y: at.y });
  };
  found.forEach(add);
  // Nobody has found them yet: everybody goes where they started
  const start = brain.lookOuts[0];
  if (places.length === 0 && start && brain.cachedGameTime - start.seen > LOOK_AGAIN) return [{ x: start.x, y: start.y }];
  // As long as somebody defends what is known, nobody goes looking for more
  if (places.length > 0 && brain.enemyKnown > 500) return places;
  for (const likely of [true, false]) {
    if (places.length >= most || (!likely && places.length > 0)) break;
    brain.lookOuts.filter((place) => place.likely === likely && brain.cachedGameTime - place.seen > LOOK_AGAIN)
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).forEach(add);
  }
  return places;
}

// ─────────────────────────────────────────
// Money and building sites
// ─────────────────────────────────────────
/** A structure whose worker is on the way. It is paid for on arrival, so its price is kept back until then. */
interface Site {
  type: BuildingType;
  col: number;
  row: number;
  worker: number;
  tries: number;
  /** Undo whatever was ticked off when the worker set out. */
  giveUp?: () => void;
}

/** Take money out of this decision's budget; it returns to the bank at the end and the order itself pays. */
function reserve(res: PlayerResources, minerals: number, gas: number): void {
  res.minerals -= minerals;
  res.gas -= gas;
  brain.heldMinerals += minerals;
  brain.heldGas += gas;
}

function releaseMoney(res: PlayerResources | undefined): void {
  if (res) { res.minerals += brain.heldMinerals; res.gas += brain.heldGas; }
  brain.heldMinerals = brain.heldGas = 0;
}

function sendBuilder(world: World, site: Site): void {
  const at = tileToWorld(site.col, site.row);
  order(world, CommandType.BuildPlace, [site.worker], { data: site.type, wx: at.x, wy: at.y, targetEid: undefined });
}

/** Tick off sites that are under way and find a new worker for those that lost theirs. */
function watchSites(world: World, map: MapData): void {
  brain.sites = brain.sites.filter((site) => {
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING) || buildingType[eid] !== site.type || hpCurrent[eid] <= 0) continue;
      const tile = worldToTile(posX[eid], posY[eid]);
      if (Math.abs(tile.col - site.col) <= 1 && Math.abs(tile.row - site.row) <= 1) return false;
    }
    if (hpCurrent[site.worker] > 0 && commandMode[site.worker] === CommandMode.Build && plannedBuilding[site.worker] === site.type) return true;
    const at = tileToWorld(site.col, site.row);
    const worker = ++site.tries > 4 || !canPlace(map, brain.currentAIFaction, site.type, site.col, site.row) ? 0 : findAIBuilder(world, at.x, at.y);
    if (worker === 0) { site.giveUp?.(); return false; }
    site.worker = worker;
    sendBuilder(world, site);
    return true;
  });
}

/** Structures of a type that a worker is walking to. */
function sitesOf(type: BuildingType): number {
  return brain.sites.reduce((count, site) => count + (site.type === type ? 1 : 0), 0);
}

/** Ground a structure takes, with the place for its add-on. Bounds are inclusive. */
interface Plot { left: number; top: number; right: number; bottom: number }

function plotOf(type: number, col: number, row: number): Plot {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  const left = col - (tileWidth >> 1);
  const top = row - (tileHeight >> 1);
  const plot = { left, top, right: left + tileWidth - 1, bottom: top + tileHeight - 1 };
  if (takesAddon(type)) plot.right = col + ADDON_OFFSET.col;
  return plot;
}

/** Whether two plots come closer than `lane` free tiles to each other. */
const tooClose = (a: Plot, b: Plot, lane: number): boolean =>
  a.left - lane <= b.right && b.left - lane <= a.right && a.top - lane <= b.bottom && b.top - lane <= a.bottom;

const crossesSite = (plot: Plot, lane: number): boolean => brain.sites.some((site) => tooClose(plot, plotOf(site.type, site.col, site.row), lane));

// ─────────────────────────────────────────
// Fair-play production: queue units through buildings
// ─────────────────────────────────────────
/** Not held back by the pace at which a level turns money into soldiers. */
const CIVILIANS: ReadonlySet<number> = new Set([UnitType.SCV, UnitType.Drone, UnitType.Overlord]);

function aiQueueUnit(
  world: World,
  uType: number,
  resources: Record<number, PlayerResources>,
): boolean {
  const res = resources[brain.currentAIFaction];
  if (!res) return false;

  const uDef = UNIT_DEFS[uType];
  if (!uDef) return false;
  const tech = UNIT_TECH[uType];
  if (tech !== undefined && !hasCompletedBuilding(world, brain.currentAIFaction, tech)) return false;

  // Check resources
  const price = productionOrder(uType);
  if (res.minerals < price.minerals || res.gas < price.gas) return false;
  if (!hasSupplyFor(world, brain.currentAIFaction, res, uType)) return false;
  const soldier = !CIVILIANS.has(uType);
  if (soldier && brain.cachedGameTime < brain.nextSoldier) return false;
  const paid = (): true => {
    if (soldier) brain.nextSoldier = brain.cachedGameTime + (price.minerals + price.gas) / level().armySpending;
    return true;
  };

  // Morph units (Baneling, Ravager, Lurker): find a source unit and morph it
  const morphDef = MORPH_DEFS.find(d => d.to === uType);
  if (morphDef) {
    if (!hasCompletedBuilding(world, brain.currentAIFaction, morphDef.requires)) return false;
    // Check morph cost (morph cost replaces unit cost)
    if (res.minerals < morphDef.minerals || res.gas < morphDef.gas) return false;
    // Find a source unit that isn't already morphing
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (unitType[eid] !== morphDef.from) continue;
      if (hpCurrent[eid] <= 0) continue;
      if (morphTarget[eid] !== 0 || brain.ordered.has(eid)) continue;
      reserve(res, morphDef.minerals, morphDef.gas);
      order(world, CommandType.Morph, [eid], { data: morphDef.to });
      // What hatches keeps its number, but starts afresh with the army: a Baneling is no raider
      brain.harassEids.delete(eid);
      brain.goals.delete(eid);
      return paid();
    }
    return false; // no source unit available
  }

  // Find a completed production building that can produce this unit
  // Zerg: pick the Hatchery with the most larva (distribute production)
  let prodBuilding = 0;
  let bestLarva = -1;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;

    const bDef = BUILDING_DEFS[buildingType[eid]];
    if (!bDef || !bDef.produces.includes(uType)) continue;

    if (adrift(eid) || (TECHLAB_UNITS.has(uType) && addonType[eid] !== AddonType.TechLab)) continue;
    // One in training at a time, two with a Reactor: money goes to other buildings first
    if (!isHatchType(buildingType[eid]) && queuedCount(eid) >= (addonType[eid] === AddonType.Reactor ? 2 : 1)) continue;

    // Check queue not full
    if (addonPending[eid] > 0 || (upgradingTo[eid] > 0 && (!isHatchType(buildingType[eid]) || uType === UnitType.Queen)) || !hasQueueRoom(eid, uType) || !hasLarvaFor(eid, uType)) continue;

    // Zerg: check larva — pick building with most larva
    if (isHatchType(buildingType[eid])) {
      if (larvaCount[eid] > bestLarva) {
        bestLarva = larvaCount[eid];
        prodBuilding = eid;
      }
    } else {
      // Non-Zerg buildings (Barracks etc.): first found
      prodBuilding = eid;
      break;
    }
  }

  if (prodBuilding === 0) return false;

  // Deduct resources
  res.minerals -= price.minerals;
  res.gas -= price.gas;
  enqueueProduction(prodBuilding, uType);
  return paid();
}

// ─────────────────────────────────────────
// Claim newly produced AI units into army sets
// ─────────────────────────────────────────
function claimNewUnits(world: World): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH | UNIT_TYPE)) continue;
    if (hasComponents(world, eid, BUILDING)) continue;
    if (hasComponents(world, eid, WORKER)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (unitType[eid] === UnitType.Overlord || SUMMONED.has(unitType[eid])) continue;

    // Queens go to dedicated roster (stay home for inject)
    if (unitType[eid] === UnitType.Queen) {
      if (!brain.queenEids.has(eid)) brain.queenEids.add(eid);
      continue;
    }

    // Check if already in any roster
    if (brain.armyEids.has(eid) || brain.harassEids.has(eid) || brain.scoutEids.has(eid) || brain.garrisonEids.has(eid) || [...brain.towerGuards.values()].includes(eid)) continue;

    brain.armyEids.add(eid);
  }
}

// ─────────────────────────────────────────
// Macro management helpers
// ─────────────────────────────────────────
const BASE_MINERAL_RANGE = 12 * TILE_SIZE;

/** The minerals that go to this town hall. Of two halls beside each other only the nearer one gets them, and counts the workers. */
function patchesOf(world: World, hall: number): number[] {
  return findNearbyMinerals(world, posX[hall], posY[hall], BASE_MINERAL_RANGE).filter((patch) => nearestTownHall(world, brain.currentAIFaction, posX[patch], posY[patch]) === hall);
}

/** Finished bases that still have minerals, with how many workers mine at each. */
function findMiningBases(world: World): Array<{ eid: number; patches: number; load: number }> {
  const bases: Array<{ eid: number; patches: number; load: number }> = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (buildState[eid] !== BuildState.Complete || !isTownHall(buildingType[eid]) || adrift(eid) || brain.unsafe.has(eid)) continue;
    const patches = patchesOf(world, eid).length;
    if (patches > 0) bases.push({ eid, patches, load: 0 });
  }
  for (let w = 1; w < world.nextEid; w++) {
    if (!hasComponents(world, w, WORKER) || isMule(w) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0) continue;
    if (workerState[w] === WorkerState.Idle || hasComponents(world, workerTargetEid[w], BUILDING)) continue;
    const home = bases.find((base) => Math.hypot(workerBaseX[w] - posX[base.eid], workerBaseY[w] - posY[base.eid]) <= TILE_SIZE);
    if (home) home.load++;
  }
  return bases;
}

/** Whether a finished town hall of ours stands that the workers have not been sent away from. */
function hasQuietHall(world: World): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (isTownHall(buildingType[eid]) && hasComponents(world, eid, BUILDING) && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && buildState[eid] === BuildState.Complete && !adrift(eid) && !brain.unsafe.has(eid)) return true;
  }
  return false;
}

/** Our finished town hall that a gas structure belongs to, or 0. */
function hallBeside(world: World, well: number): number {
  let best = 0;
  let distance = BASE_MINERAL_RANGE;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!isTownHall(buildingType[eid]) || !hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete || adrift(eid)) continue;
    const away = Math.hypot(posX[eid] - posX[well], posY[eid] - posY[well]);
    if (away < distance) { distance = away; best = eid; }
  }
  return best;
}

function assignIdleWorkers(world: World, res: PlayerResources, map: MapData): void {
  // Pre-scan: count workers currently targeting each Refinery
  const gasWorkerCounts = new Map<number, number>();
  for (let w = 1; w < world.nextEid; w++) {
    if (!hasComponents(world, w, WORKER | POSITION)) continue;
    if (faction[w] !== brain.currentAIFaction) continue;
    if (hpCurrent[w] <= 0) continue;
    if (workerState[w] === WorkerState.Idle) continue;
    const tgt = workerTargetEid[w];
    if (tgt > 0 && hasComponents(world, tgt, BUILDING) && (buildingType[tgt] === BuildingType.Refinery || buildingType[tgt] === BuildingType.Extractor)) {
      gasWorkerCounts.set(tgt, (gasWorkerCounts.get(tgt) || 0) + 1);
    }
  }

  // Gas nobody can use without minerals: half of its workers go back to those
  if (res.gas > 200 && res.minerals < 200) brain.gasCrew = 1;
  else if (res.gas < 100) brain.gasCrew = 3;

  // Find completed Refineries that need workers
  const unsaturatedRefineries: number[] = [];
  for (let b = 1; b < world.nextEid; b++) {
    if (!hasComponents(world, b, BUILDING | POSITION)) continue;
    if (faction[b] !== brain.currentAIFaction) continue;
    if (buildingType[b] !== BuildingType.Refinery && buildingType[b] !== BuildingType.Extractor) continue;
    if (buildState[b] !== BuildState.Complete) continue;
    if (hpCurrent[b] <= 0) continue;
    if (resourceRemaining[b] <= 0) continue;
    // Nobody is sent to a base that is being overrun, nor to a well whose base is gone
    const hall = hallBeside(world, b);
    if (hall === 0 || brain.unsafe.has(hall)) continue;
    const count = gasWorkerCounts.get(b) || 0;
    if (count < brain.gasCrew) unsaturatedRefineries.push(b);
  }
  const mayGoTo = (w: number, refinery: number): boolean => wayIsSafe(world, map, posX[w], posY[w], hallBeside(world, refinery));

  /** Workers taken off their job, to be given a new one below. */
  const freed = new Set<number>();
  for (let w = 1; w < world.nextEid && brain.gasCrew < 3; w++) {
    if (!hasComponents(world, w, WORKER | POSITION) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0 || workerState[w] !== WorkerState.MovingToResource || brain.ordered.has(w)) continue;
    const at = workerTargetEid[w];
    if ((gasWorkerCounts.get(at) ?? 0) <= brain.gasCrew) continue;
    freed.add(w);
    gasWorkerCounts.set(at, gasWorkerCounts.get(at)! - 1);
    break;
  }
  // Spread out: one worker per decision leaves a full base for an emptier one
  const bases = findMiningBases(world);
  if (bases.length > 1) {
    const full = bases.reduce((a, b) => (b.load / b.patches > a.load / a.patches ? b : a));
    const roomy = bases.reduce((a, b) => (b.load / b.patches < a.load / a.patches ? b : a));
    if (full.load / full.patches - roomy.load / roomy.patches > 0.6 && full.load > full.patches) {
      for (let w = 1; w < world.nextEid; w++) {
        if (!hasComponents(world, w, WORKER | POSITION) || isMule(w) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0) continue;
        if (workerState[w] !== WorkerState.MovingToResource || hasComponents(world, workerTargetEid[w], BUILDING)) continue;
        if (Math.hypot(workerBaseX[w] - posX[full.eid], workerBaseY[w] - posY[full.eid]) > TILE_SIZE) continue;
        // Whoever cannot get there would only be sent back, and again the next time
        if (brain.ordered.has(w) || !wayIsSafe(world, map, posX[w], posY[w], roomy.eid)) continue;
        freed.add(w);
        full.load--;
        break;
      }
    }
  }

  // Nobody idle: move a worker from minerals to gas, one per decision
  if (unsaturatedRefineries.length > 0) {
    const refinery = unsaturatedRefineries[0];
    let nearest = 0;
    let nearestDist = Infinity;
    for (let w = 1; w < world.nextEid; w++) {
      if (!hasComponents(world, w, WORKER | POSITION) || isMule(w) || faction[w] !== brain.currentAIFaction || hpCurrent[w] <= 0) continue;
      if (workerState[w] !== WorkerState.MovingToResource || hasComponents(world, workerTargetEid[w], BUILDING)) continue;
      const distance = Math.hypot(posX[w] - posX[refinery], posY[w] - posY[refinery]);
      if (distance < nearestDist && mayGoTo(w, refinery)) { nearest = w; nearestDist = distance; }
    }
    if (nearest > 0) freed.add(nearest);
  }

  const landing = bases.length === 0 ? landingSite(world) : null;
  const shelter = bases.length > 0 || hasQuietHall(world);
  const crews = new Map<number, number[]>();
  const ahead = waitingBuilder(world, brain.cachedGameTime);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (brain.ordered.has(eid) || brain.militia.has(eid) || eid === ahead || (!freed.has(eid) && (workerState[eid] !== WorkerState.Idle || commandMode[eid] === CommandMode.Build))) continue;

    // Gas first if a Refinery needs workers
    const refinery = isMule(eid) ? 0 : unsaturatedRefineries.find((b) => (gasWorkerCounts.get(b) || 0) < brain.gasCrew && mayGoTo(eid, b)) ?? 0;
    if (refinery > 0) {
      gasWorkerCounts.set(refinery, (gasWorkerCounts.get(refinery) || 0) + 1);
      order(world, CommandType.Move, [eid], { wx: posX[refinery], wy: posY[refinery], targetEid: refinery });
      continue;
    }

    // The only base is in the air: walk to where it comes down and wait there
    if (landing) {
      if (movePathIndex[eid] < 0 && Math.hypot(posX[eid] - landing.x, posY[eid] - landing.y) > 8 * TILE_SIZE) moveTo(world, [eid], landing.x, landing.y);
      continue;
    }

    // Otherwise mine at the base with the most room, on its least crowded patch
    let base: (typeof bases)[number] | null = null;
    for (const other of bases) {
      if ((!base || other.load / other.patches < base.load / base.patches) && wayIsSafe(world, map, posX[eid], posY[eid], other.eid)) base = other;
    }
    if (!base && (bases.length > 0 || !shelter)) {
      // Every way is watched, or no town hall is left that is not being overrun: keep out of sight
      if (dangerAt(world, posX[eid], posY[eid]) > 0 && movePathIndex[eid] < 0) { const spot = hidingPlace(world, map, posX[eid], posY[eid]); order(world, CommandType.Move, [eid], { wx: spot.x, wy: spot.y }); }
      continue;
    }
    const patch = base ? patchesOf(world, base.eid)[0] ?? 0 : findNearestMineral(world, posX[eid], posY[eid]);
    if (patch === 0) continue;
    if (base) base.load++;
    const crew = crews.get(patch);
    if (crew) crew.push(eid); else crews.set(patch, [eid]);
  }
  // One click per base: the order itself spreads a crew over the patches around
  for (const [patch, crew] of crews) order(world, CommandType.Move, crew, { wx: posX[patch], wy: posY[patch], targetEid: patch });
}

/** Where the last Command Center is about to land, or null while one still stands. */
function landingSite(world: World): { x: number; y: number } | null {
  if (brain.currentAIFaction !== Faction.Terran || findTerranCC(world) > 0) return null;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !adrift(eid) || !isTownHall(buildingType[eid]) || !hasComponents(world, eid, BUILDING)) continue;
    const next = unitOrders(world).active(eid);
    return next ? { x: next.x, y: next.y } : { x: posX[eid], y: posY[eid] };
  }
  return null;
}

function countAIWorkers(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    if (hpCurrent[eid] <= 0) continue;
    count++;
  }
  return count;
}

function countAIBases(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (faction[eid] !== brain.currentAIFaction) continue;
    const isBase = brain.currentAIFaction === Faction.Zerg
      ? isHatchType(buildingType[eid])
      : isCommandCenter(buildingType[eid]);
    if (!isBase) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;
    count++;
  }
  return count;
}

function findTerranCC(world: World): number {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
    if (faction[eid] !== Faction.Terran) continue;
    if (!isCommandCenter(buildingType[eid]) || adrift(eid)) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;
    return eid;
  }
  return 0;
}

const BUILD_SEARCH_RADIUS = 14;
/** Free tiles between a structure and the next one, so that the widest units pass. */
const LANE = 2;
/** Free tiles between a structure and minerals, geysers or a ramp. */
const KEEP_CLEAR = 3;

/** Whether a structure can stand here without shutting anybody in: open ground all around it, away from mining and ramps. */
function leavesRoom(map: MapData, plot: Plot, lane: number, kept: readonly Plot[]): boolean {
  const { cols, rows } = map;
  for (let row = plot.top - KEEP_CLEAR; row <= plot.bottom + KEEP_CLEAR; row++) {
    for (let col = plot.left - KEEP_CLEAR; col <= plot.right + KEEP_CLEAR; col++) {
      const away = Math.max(plot.left - col, col - plot.right, plot.top - row, row - plot.bottom);
      const tile = row * cols + col;
      if (col < 0 || row < 0 || col >= cols || row >= rows) { if (away <= 1) return false; continue; }
      const kind = map.tiles[tile];
      if (kind === TileType.Minerals || kind === TileType.Gas || kind === TileType.Ramp) return false;
      const open = kind === TileType.Ground && map.walkable[tile] === 1 && !map.taken?.has(tile);
      // The next step may hit a cliff, but not another structure
      if (!open && (away <= 1 || (away <= lane && kind === TileType.Ground))) return false;
    }
  }
  return !kept.some((other) => tooClose(plot, other, lane));
}

/** Ground that is spoken for although nothing stands there yet: sites under way, town halls to come and room for add-ons. */
function keptGround(world: World): Plot[] {
  const kept = brain.sites.map((site) => plotOf(site.type, site.col, site.row));
  for (const { col, row } of brain.expansionLocations) kept.push(plotOf(BuildingType.CommandCenter, col, row));
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!takesAddon(buildingType[eid]) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || adrift(eid) || !hasComponents(world, eid, BUILDING)) continue;
    const at = worldToTile(posX[eid], posY[eid]);
    kept.push(plotOf(buildingType[eid], at.col, at.row));
  }
  return kept;
}

/** Nearest site for a structure to the wanted tile. Lanes get narrower only where a base is full. */
function findOpenSite(world: World, map: MapData, type: number, col: number, row: number): TilePos | null {
  const kept = keptGround(world);
  for (let lane = LANE; lane > 0; lane--) {
    for (let radius = 0; radius <= BUILD_SEARCH_RADIUS; radius++) {
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc += Math.abs(dr) === radius ? 1 : Math.max(1, radius * 2)) {
          const c = col + dc;
          const r = row + dr;
          if (canPlace(map, brain.currentAIFaction, type, c, r) && leavesRoom(map, plotOf(type, c, r), lane, kept)) return { col: c, row: r };
        }
      }
    }
  }
  return null;
}

/** A site at the wanted place, or where that base is full, beside the nearest other one. */
function findSiteAtBases(world: World, map: MapData, type: number, col: number, row: number): TilePos | null {
  if ((brain.noRoomUntil.get(type) ?? 0) > brain.cachedGameTime) return null;
  const spot = findOpenSite(world, map, type, col, row);
  if (spot) return spot;
  const bases: TilePos[] = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || !isTownHall(buildingType[eid]) || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete || adrift(eid)) continue;
    bases.push(worldToTile(posX[eid], posY[eid]));
  }
  const away = (at: TilePos): number => Math.hypot(at.col - col, at.row - row);
  for (const base of bases.sort((a, b) => away(a) - away(b))) {
    const other = findOpenSite(world, map, type, base.col, base.row);
    if (other) return other;
  }
  // Looking everywhere takes a while, and room does not appear at once
  brain.noRoomUntil.set(type, brain.cachedGameTime + 5);
  return null;
}

const GUARDS: ReadonlySet<number> = new Set([BuildingType.Bunker, BuildingType.SporeCrawler, BuildingType.MissileTurret]);

function aiBuildBuilding(
  world: World,
  bType: number,
  col: number,
  row: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
  giveUp?: () => void,
): boolean {
  const res = resources[brain.currentAIFaction];
  if (!res) return false;
  const bDef = BUILDING_DEFS[bType];
  if (!bDef) return false;
  if (res.minerals < bDef.costMinerals || res.gas < bDef.costGas) return false;
  if (bDef.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, bDef.requires)) return false;

  // Gas building: snap to nearest gas tile instead of using fixed offset
  let placeCol = col;
  let placeRow = row;
  if (bType === BuildingType.Refinery || bType === BuildingType.Extractor) {
    const spot = snapToGeyser(map, col, row, 12, (c, r) => brain.sites.some((site) => site.col === c && site.row === r));
    if (!spot) return false;
    placeCol = spot.col;
    placeRow = spot.row;
  } else {
    // What guards one base is of no use at another
    const spot = wallSite(world, map, brain.currentAIFaction, bType, brain.cachedGameTime, brain.sites) ?? (GUARDS.has(bType) ? findOpenSite : findSiteAtBases)(world, map, bType, col, row);
    if (!spot) return false;
    placeCol = spot.col;
    placeRow = spot.row;
  }

  const at = tileToWorld(placeCol, placeRow);
  const worker = findAIBuilder(world, at.x, at.y);
  if (worker === 0) return false;
  reserve(res, bDef.costMinerals, bDef.costGas);
  const site: Site = { type: bType, col: placeCol, row: placeRow, worker, tries: 0, giveUp };
  brain.sites.push(site);
  sendBuilder(world, site);
  return true;
}

/** Closest worker free to build something, or 0. */
function findAIBuilder(world: World, x: number, y: number): number {
  const ahead = waitingBuilder(world, brain.cachedGameTime);
  if (ahead > 0 && brain.currentAIFaction === Faction.Terran) return ahead;
  let best = 0;
  let bestDist = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (commandMode[eid] === CommandMode.Build || brain.ordered.has(eid)) continue;
    const distance = Math.hypot(posX[eid] - x, posY[eid] - y);
    if (distance < bestDist) { best = eid; bestDist = distance; }
  }
  return best;
}

/** More of the enemy than of our own stands around an unfinished structure, in its own sight: whoever is sent there dies. */
function underFire(world: World, site: number): boolean {
  const reach = (8 * TILE_SIZE) ** 2;
  let danger = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.enemyFaction || canTargetGround[eid] !== 1 || hidden(eid) || (posX[eid] - posX[site]) ** 2 + (posY[eid] - posY[site]) ** 2 > reach) continue;
    danger += fightingWorth(world, eid);
  }
  return danger > 60 && danger > forceNear(world, brain.currentAIFaction, posX[site], posY[site], 8) * 0.8;
}

/** Send a new SCV to any structure whose builder was lost, once the enemy has left it. */
function resumeConstruction(world: World): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING | POSITION) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (buildState[eid] !== BuildState.UnderConstruction || isAddon(buildingType[eid]) || resolveOrderRelationship(world, 'builder', eid) !== null) continue;
    if (underFire(world, eid)) continue;
    const worker = findAIBuilder(world, posX[eid], posY[eid]);
    if (worker > 0) order(world, CommandType.Move, [worker], { wx: posX[eid], wy: posY[eid], targetEid: eid });
  }
}

/** When each extra base is due, in seconds. Zerg expand first because their larva depend on it. */
const EXPANSION_TIMES = {
  [Faction.Zerg]: [30, 170, 330],
  [Faction.Terran]: [45, 240, 420],
};

/** Zerg need more workers for the same economy: every structure takes a Drone. */
const DRONE_PAUSE = 0.75;

function basesDue(gameTime: number): number {
  const times = brain.plan.opening.bases ?? (brain.currentAIFaction === Faction.Zerg ? EXPANSION_TIMES[Faction.Zerg] : EXPANSION_TIMES[Faction.Terran]);
  const { baseDelay, mostBases } = level();
  return Math.min(mostBases, 1 + times.filter((time) => gameTime >= time * baseDelay).length);
}

/** Bases standing, under construction or with a worker on the way. */
function basesStarted(world: World): number {
  let count = sitesOf(BuildingType.Hatchery) + sitesOf(BuildingType.CommandCenter);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (isTownHall(buildingType[eid])) count++;
  }
  return count;
}

/** Whether tech can be paid now. If it is close, nothing else is bought until then, at most once per `TECH_SAVING_GAP`. Overdue tech is saved for from nothing. */
function payable(res: PlayerResources, minerals: number, gas: number, gameTime: number, overdue = false): boolean {
  if (res.minerals >= minerals && res.gas >= gas) { brain.techSavingFrom = gameTime + TECH_SAVING_GAP; return true; }
  if (gameTime > brain.techSavingFrom && ((brain.strong && res.gas >= gas * 0.6) || (overdue && !brain.weak))) brain.savingForTech = true;
  return false;
}

/** From ten minutes on the late tech goes before more troops, unless the army is too small. */
const HIVE_OVERDUE = 600;

/** Zerg tech: Lair after the third minute, Hive after the seventh. */
function advanceHatchery(world: World, res: PlayerResources, gameTime: number): void {
  const next = !hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.Lair) ? BuildingType.Lair : BuildingType.Hive;
  if (gameTime < (next === BuildingType.Lair ? 180 : 420) || brain.threat.force > 150 || brain.unsafe.size > 0) return;
  const def = BUILDING_DEFS[next]!;
  if (def.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, def.requires)) return;
  const from = next === BuildingType.Lair ? BuildingType.Hatchery : BuildingType.Lair;
  let hall = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    if (upgradingTo[eid] !== 0 || buildingType[eid] === BuildingType.Hive) return;
    if (hall === 0 && buildingType[eid] === from && buildState[eid] === BuildState.Complete && countOf(eid, UnitType.Queen) === 0) hall = eid;
  }
  if (hall === 0 || !payable(res, def.costMinerals, def.costGas, gameTime, gameTime > HIVE_OVERDUE)) return;
  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  upgradingTo[hall] = next;
  upgradeProgress[hall] = upgradeTimeTotal[hall] = def.buildTime;
}

/** Whether the plan's army has Brood Lords and the Spire has yet to grow for them. */
function spireShouldGrow(world: World): boolean {
  return brain.plan.style.army.some(([type]) => type === UnitType.BroodLord) && brain.currentDifficulty !== Difficulty.Easy &&
    hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.Hive) && !hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.GreaterSpire);
}

function growSpire(world: World, res: PlayerResources, gameTime: number): void {
  if (brain.threat.force > 150 || brain.unsafe.size > 0 || !spireShouldGrow(world)) return;
  let spire = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || buildingType[eid] !== BuildingType.Spire || buildState[eid] !== BuildState.Complete) continue;
    if (upgradingTo[eid] !== 0) return;
    if (queuedCount(eid) === 0) spire = eid;
  }
  const def = BUILDING_DEFS[BuildingType.GreaterSpire]!;
  if (spire === 0 || !payable(res, def.costMinerals, def.costGas, gameTime, gameTime > HIVE_OVERDUE)) return;
  reserve(res, def.costMinerals, def.costGas);
  order(world, CommandType.BuildingUpgrade, [spire], { data: BuildingType.GreaterSpire });
}

/** Upgrade Command Centers and spend their energy. True while the next upgrade is being saved for. */
function runOrbitals(world: World, res: PlayerResources, gameTime: number): boolean {
  let site = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete || adrift(eid)) continue;
    if (buildingType[eid] === BuildingType.OrbitalCommand && energy[eid] >= ORBITAL_CALL_COST) {
      const patch = findNearbyMinerals(world, posX[eid], posY[eid], BASE_MINERAL_RANGE)
        .reduce((best, other) => (best === 0 || resourceRemaining[other] > resourceRemaining[best] ? other : best), 0);
      if (patch > 0) {
        order(world, CommandType.CalldownMule, [eid], { wx: posX[patch], wy: posY[patch], targetEid: patch });
      }
    } else if (buildingType[eid] === BuildingType.CommandCenter && upgradingTo[eid] === 0) {
      site = eid;
    }
  }
  if (site === 0 || brain.currentDifficulty === Difficulty.Easy) return false;
  // Two Orbitals pay for themselves; later bases are far from home and get guns
  const next = countBuildings(world, BuildingType.OrbitalCommand) >= 2 ? BuildingType.PlanetaryFortress : BuildingType.OrbitalCommand;
  const def = BUILDING_DEFS[next]!;
  if (def.requires !== null && !hasCompletedBuilding(world, brain.currentAIFaction, def.requires)) return false;
  if (res.gas < def.costGas) return false;
  // Let the last SCV finish and save up meanwhile
  if (res.minerals < def.costMinerals || queuedCount(site) > 0) return true;
  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  upgradingTo[site] = next;
  upgradeProgress[site] = upgradeTimeTotal[site] = def.buildTime;
  return false;
}

function countBuildings(world: World, type: BuildingType): number {
  let count = sitesOf(type);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hasComponents(world, eid, BUILDING) && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && buildingType[eid] === type) count++;
  }
  return count;
}

function countGasBuildings(world: World): number {
  return countBuildings(world, BuildingType.Refinery) + countBuildings(world, BuildingType.Extractor);
}

function isBuildingNow(world: World, type: BuildingType): boolean {
  if (sitesOf(type) > 0) return true;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hasComponents(world, eid, BUILDING) && faction[eid] === brain.currentAIFaction && buildingType[eid] === type &&
      buildState[eid] === BuildState.UnderConstruction && hpCurrent[eid] > 0) return true;
  }
  return false;
}

function queensDue(world: World): boolean {
  if (!hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.SpawningPool)) return false;
  let queens = brain.queenEids.size;
  let idleHall = false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !isHatchType(buildingType[eid]) || buildState[eid] !== BuildState.Complete) continue;
    if (prodUnitType[eid] === UnitType.Queen) queens++; else if (upgradingTo[eid] === 0) idleHall = true;
  }
  return idleHall && queens < Math.min(4, countAIBases(world) + (brain.currentDifficulty === Difficulty.Easy ? 0 : 1));
}

/** Supply from depots going up and Overlords in eggs. */
function supplyComing(world: World): number {
  if (brain.currentAIFaction === Faction.Zerg) {
    unitsComing.fill(0);
    addUnitsInProduction(world, Faction.Zerg, unitsComing);
    return unitsComing[UnitType.Overlord] * 8;
  }
  let coming = sitesOf(BuildingType.SupplyDepot) * 8;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.UnderConstruction) continue;
    if (buildingType[eid] === BuildingType.SupplyDepot) coming += 8;
    else if (buildingType[eid] === BuildingType.CommandCenter && buildProgress[eid] > 0.75) coming += 15;
  }
  return coming;
}
const unitsComing = new Uint16Array(256);

/** Whether a building of this kind trains nothing: then another one would only cost soldiers. */
function standsIdle(world: World, type: BuildingType): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (buildingType[eid] !== type || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    if (buildState[eid] === BuildState.Complete && addonPending[eid] === 0 && queuedCount(eid) === 0) return true;
  }
  return false;
}

/** Supply the finished production buildings can fill in about the 21 seconds a depot takes. */
function supplyMargin(world: World): number {
  let margin = 2;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
    const type = buildingType[eid];
    if (isHatchType(type)) margin += 3;
    else if (isTownHall(type)) margin += 2;
    else if (type === BuildingType.Barracks || type === BuildingType.Factory || type === BuildingType.Starport) margin += queuedCount(eid) === 0 ? 1 : addonType[eid] === AddonType.Reactor ? 3 : 2;
  }
  return Math.min(24, margin);
}

/** Whether the plan's flyers mostly need a Tech Lab. */
function wantsStarportLab(): boolean {
  return brain.plan.style.army.concat(brain.plan.opening.id === 'banshee' ? [[UnitType.Banshee, 1]] : []).some(([type, share]) => share >= 0.2 && (type === UnitType.Banshee || type === UnitType.Battlecruiser));
}

/** More minerals than this in the bank do not win anything. */
const RICH = 900;

/** Money that the production cannot use: faster upgrades, then guns for the bases. One structure per kind at a time. */
function investSurplus(world: World, map: MapData, resources: Record<number, PlayerResources>, res: PlayerResources): void {
  const zerg = brain.currentAIFaction === Faction.Zerg;
  const hall = zerg ? findZergHatchery(world) : findTerranCC(world);
  if (hall === 0) return;
  const at = worldToTile(posX[hall], posY[hall]);
  const labs = zerg ? [BuildingType.EvolutionChamber] : brain.plan.style.production === BuildingType.Barracks ? [BuildingType.EngineeringBay, BuildingType.Armory] : [BuildingType.Armory, BuildingType.EngineeringBay];
  for (const type of labs) {
    if (countBuildings(world, type) < 2 && !isBuildingNow(world, type) && aiBuildBuilding(world, type, at.col - 4, at.row + 7, map, resources)) return;
  }
  // Drones that turn into Spine Crawlers make room for soldiers at the supply cap
  if (zerg && res.supplyUsed < FULL) return;
  const [guns, each] = zerg ? [BuildingType.SpineCrawler, 2] : [BuildingType.MissileTurret, 1];
  if (isBuildingNow(world, guns)) return;
  const [goalX, goalY] = towardsEnemy();
  for (const { eid } of findMiningBases(world)) {
    let near = 0;
    for (let other = 1; other < world.nextEid; other++) {
      if (buildingType[other] === guns && faction[other] === brain.currentAIFaction && hpCurrent[other] > 0 && hasComponents(world, other, BUILDING) && Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]) < BASE_MINERAL_RANGE) near++;
    }
    if (near >= each) continue;
    const base = worldToTile(posX[eid], posY[eid]);
    const angle = Math.atan2(goalY - posY[eid], goalX - posX[eid]);
    if (aiBuildBuilding(world, guns, Math.round(base.col + Math.cos(angle) * 6), Math.round(base.row + Math.sin(angle) * 6), map, resources)) return;
  }
}

function runMacroManagement(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  gameTime: number,
): void {
  const res = resources[brain.currentAIFaction];
  if (!res) return;

  brain.savingForTech = false;

  // 1. Assign idle workers to mine
  saveWorkers(world, gameTime, map);
  assignIdleWorkers(world, res, map);
  if (brain.currentAIFaction === Faction.Terran) resumeConstruction(world);

  // 2. Supply ahead of what the production can use up while the next batch is made
  const gap = res.supplyProvided + supplyComing(world) - res.supplyUsed - supplyInProduction(world, brain.currentAIFaction);
  if (res.supplyProvided < SUPPLY_CAP && gap < supplyMargin(world)) {
    if (brain.currentAIFaction === Faction.Zerg) {
      aiQueueUnit(world, UnitType.Overlord, resources);
    } else {
      const cc = findTerranCC(world);
      if (cc > 0 && res.minerals >= 100) {
        const ccTile = worldToTile(posX[cc], posY[cc]);
        aiBuildBuilding(world, BuildingType.SupplyDepot, ccTile.col + 4 + rng.nextInt(3), ccTile.row + rng.nextInt(3) - 1, map, resources);
      }
    }
  }

  if (gameTime >= brain.nextResearchCheck) {
    brain.nextResearchCheck = gameTime + (brain.currentAIFaction === Faction.Zerg ? 0 : 1);
    runResearch(world, res, gameTime);
  }

  if (brain.currentAIFaction === Faction.Terran && runOrbitals(world, res, gameTime)) return;

  // Workers without a break until every base is full; a base on its way counts
  const zerg = brain.currentAIFaction === Faction.Zerg;
  const workerCount = countAIWorkers(world);
  const baseCount = countAIBases(world);
  const wanted = Math.min(level().mostWorkers, brain.workerCap + (basesStarted(world) - 1) * 16 + countGasBuildings(world) * 3);
  // Past the opening, workers and troops grow together. Zerg leans on Queens and larvae for safety, so its Drones run further ahead
  const due = zerg && brain.currentDifficulty !== Difficulty.Easy ? armyDue(world, gameTime) : 0;
  const armyLags = zerg ? workerCount > 14 && armyWorth(world, due) < due * (brain.threat.eid > 0 ? 1 : workerCount < 20 + baseCount * 7 ? 0.5 : 1)
    : gameTime > 150 && workerCount > 20 + baseCount * 7 && worthOf(world, brain.armyEids) < workerCount * 34;
  brain.dronesWanted = zerg && workerCount < wanted;
  // The first Zerg structures wait for no more Drones than a player would make first
  const opening = zerg && (basesStarted(world) < 2 || countBuildings(world, BuildingType.SpawningPool) === 0) && workerCount >= 16;
  if (workerCount < wanted && !opening && res.minerals >= 50 && (!armyLags || res.minerals >= 400) && gameTime >= brain.nextWorker) {
    if (aiQueueUnit(world, zerg ? UnitType.Drone : UnitType.SCV, resources)) brain.nextWorker = gameTime + level().workerPause * (zerg ? DRONE_PAUSE : 1);
  }

  // Without a Spawning Pool there are no Queens and no army: once the natural is down, save for it
  if (brain.currentAIFaction === Faction.Zerg && gameTime > 45 && res.minerals < 200 && basesStarted(world) > 1 && countBuildings(world, BuildingType.SpawningPool) === 0) {
    brain.savingForTech = true;
    return;
  }

  // A Queen for every base and one more for creep come before anything else that costs minerals
  if (brain.currentAIFaction === Faction.Zerg && queensDue(world)) {
    if (!aiQueueUnit(world, UnitType.Queen, resources) && res.minerals < UNIT_DEFS[UnitType.Queen]!.costMinerals && !brain.weak) {
      brain.savingForTech = true;
      return;
    }
  }

  // Bases go down on a clock, and everything else waits until this one is paid for
  const started = basesStarted(world);
  const rich = res.minerals >= RICH;
  // Without any base there is nothing to wait for; with a full bank one more pays before its time
  brain.savingForBase = (!brain.weak || started === 0) && (!brain.short || started < 2 || (brain.readiness > 0.7 && workerCount >= (findMiningBases(world).length + started - baseCount) * 16)) && started < Math.min(level().mostBases, basesDue(gameTime) + (rich && brain.currentDifficulty !== Difficulty.Easy ? 1 : 0)) && nextBaseSite(world) !== null;
  if (brain.savingForBase) {
    attemptExpansion(world, resources);
    return;
  }

  if (brain.currentAIFaction === Faction.Zerg) { advanceHatchery(world, res, gameTime); growSpire(world, res, gameTime); }

  // Terran: more production once what stands cannot spend the income
  const production = brain.plan.style.production ?? BuildingType.Barracks;
  if (brain.currentAIFaction === Faction.Terran && gameTime > 150 && res.minerals >= 350 && (res.minerals >= 700 || (!isBuildingNow(world, production) && !standsIdle(world, production)))) {
    const cc = findTerranCC(world);
    // Machines cost gas: fewer buildings use up the same income
    if (cc > 0 && countBuildings(world, production) < Math.min(level().mostProduction, 1 + baseCount * (production === BuildingType.Barracks ? 2 : 1.5) + (rich ? Math.min(5, res.minerals / RICH) : 0))) {
      const at = worldToTile(posX[cc], posY[cc]);
      aiBuildBuilding(world, production, at.col - 6 - rng.nextInt(6), at.row - 7 + rng.nextInt(8), map, resources);
    }
  }

  guardMinerals(world, map, resources, gameTime);

  // Gas for the better units and upgrades keeps pace with the bases
  const gasBuilding = zerg ? BuildingType.Extractor : BuildingType.Refinery;
  const gasWanted = zerg ? Math.min(baseCount * 2, Math.floor((workerCount - 12) / 7)) : Math.min(production === BuildingType.Barracks ? baseCount + 1 : baseCount * 2, Math.floor(workerCount / 8));
  if (gameTime > (zerg ? 150 : 200) && res.gas < (zerg ? 400 : 150) && res.minerals >= BUILDING_DEFS[gasBuilding]!.costMinerals && countGasBuildings(world) < gasWanted && sitesOf(gasBuilding) === 0 && (zerg || !isBuildingNow(world, gasBuilding))) {
    for (const base of findMiningBases(world)) {
      const at = worldToTile(posX[base.eid], posY[base.eid]);
      if (aiBuildBuilding(world, gasBuilding, at.col, at.row, map, resources)) break;
    }
  }

  // 4. Terran AI: build addons on completed production buildings
  if (brain.currentAIFaction === Faction.Terran && res.minerals >= 50 && res.gas >= 25) {
    let firstBarracks = true;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (buildState[eid] !== BuildState.Complete) continue;
      if (hpCurrent[eid] <= 0) continue;
      const bt = buildingType[eid];
      if (bt !== BuildingType.Barracks && bt !== BuildingType.Factory && bt !== BuildingType.Starport) continue;
      if (addonType[eid] !== AddonType.None || addonPending[eid] !== AddonType.None) {
        if (bt === BuildingType.Barracks) firstBarracks = false;
        continue;
      }
      // Tech Labs for Marauders and Siege Tanks, Reactors elsewhere
      const addon = bt === BuildingType.Factory || (bt === BuildingType.Starport && wantsStarportLab()) || (bt === BuildingType.Barracks && firstBarracks) ? AddonType.TechLab : AddonType.Reactor;
      // Wait for a gap in training, as a player would
      if (queuedCount(eid) === 0 && raise) startAddon(world, eid, addon, res, map, raise);
      if (bt === BuildingType.Barracks) firstBarracks = false;
    }
  }

  if (rich && brain.currentDifficulty !== Difficulty.Easy) investSurplus(world, map, resources, res);

  // 5. Build tech buildings on schedule
  if (brain.currentAIFaction === Faction.Terran) {
    checkTerranBuildingSchedule(world, map, resources, gameTime);
  } else {
    checkAIBuildingSchedule(world, map, resources, gameTime);
  }
}

// ─────────────────────────────────────────
// B.1 — Defense tuning constants
// ─────────────────────────────────────────
const DEFENSE_DETECTION_RANGE = 12;

// ─────────────────────────────────────────
// Actions: every command takes one from the budget of the level, and thinking about micro takes some more
// ─────────────────────────────────────────
const APM_COST_SPAWN = 2;        // spawning a unit (legacy — used by Terran AI)
const APM_COST_MACRO = 1;        // macro actions: production, supply, workers (muscle memory)
const APM_COST_MICRO = 3;        // kiting, splitting, pulling back wounded
const APM_COST_SCOUT = 1;        // sending a scout
const APM_COST_ATTACK_DECISION = 5; // committing to an attack wave

/** A flurry of commands costs the next seconds at most, or a slow player would freeze after every fight. */
const MOST_PAUSE = 8;

function refillAPM(elapsed: number): void {
  const maxApm = level().commands;
  const pointsPerSecond = maxApm / 60;
  brain.apmBudget = Math.min(maxApm / 4, Math.max(-pointsPerSecond * MOST_PAUSE, brain.apmBudget) + pointsPerSecond * elapsed);
}

function spendAPM(cost: number): boolean {
  if (brain.apmBudget >= cost) {
    // The command itself takes the last point
    brain.apmBudget -= cost - 1;
    brain.apmSpentTotal += cost;
    return true;
  }
  return false;
}

// ─────────────────────────────────────────
// Tuning constants
// ─────────────────────────────────────────
const MAX_SPAWNS_PER_DECISION = 6;


// ─────────────────────────────────────────
// Iteration 2: Micro behavior constants
// ─────────────────────────────────────────
const BANELING_CLUMP_THRESHOLD = 3; // enemies within splash range to detonate on
const SURROUND_SPREAD_ANGLE = 0.4;  // radians — spread angle for zergling surround
const WOUNDED_PULL_RATIO = 0.25;   // pull unit back when HP drops below 25%
const ROACH_REGEN_PULL_RATIO = 0.3; // pull Roaches back at 30% to regen

// ─────────────────────────────────────────
// Iteration 5: Combat awareness constants
// ─────────────────────────────────────────
const SNIPE_HP_THRESHOLD = 0.2;    // focus units below 20% HP for kills

// ─────────────────────────────────────────
// Per-game personality (randomized at init)
// ─────────────────────────────────────────
interface AIPersonality {
  aggressionMult: number;   // 0.7 (passive) to 1.3 (aggressive)
  timingOffset: number;     // -5 to +5 seconds on wave timing
  preferredStyle: 'rush' | 'balanced' | 'heavy';
}

function randomPersonality(): AIPersonality {
  const roll = rng.next();
  return {
    aggressionMult: 0.7 + rng.next() * 0.6,  // 0.7 to 1.3
    timingOffset: (rng.next() - 0.5) * 10,     // -5 to +5
    preferredStyle: roll < 0.33 ? 'rush' : roll < 0.66 ? 'balanced' : 'heavy',
  };
}

// ─────────────────────────────────────────
// Scout waypoints (locations to check)
// ─────────────────────────────────────────
const MAP_CENTER = { col: 64, row: 64 };

// ─────────────────────────────────────────
// Build Order driven state
// ─────────────────────────────────────────

/** Everything one computer player knows and plans. Two of them can play each other. */
class Brain {
  constructor(public plan: Plan) {}
  activeBuildOrder: BuildOrderStep[] | null = null;
  buildOrderIndex = 0;
  savingForBase = false;
  /** Set while a Queen or a late tech building waits for minerals, so that Zerglings do not eat every coin. */
  savingForTech = false;
  techSavingFrom = 0;
  nextResearchCheck = 0;
  nextAirGuard = 0;
  /** Flyers that go for workers were seen at some time. */
  airRaiders = false;
  /** Base -> how often a guard against them was built there: once, and once more when it fell. */
  readonly airGuards = new Map<number, number>();
  apmBudget = 0; // current action points available this tick
  nextWorker = 0;
  nextSoldier = 0;
  apmSpentTotal = 0; // lifetime APM spent (for stats)
  /** Commands given so far. */
  ordersGiven = 0;
  personality = randomPersonality();
  /** Rebuilt per map in initAI: player base, map centre, then the player's likely expansions. */
  scoutWaypoints: TilePos[] = [{ col: 15, row: 15 }, MAP_CENTER];
  currentDifficulty: Difficulty = Difficulty.Normal;
  currentAIFaction: Faction = Faction.Zerg;
  playerBaseTile: TilePos = { col: 15, row: 15 }; // where the player base is
  aiBaseTile: TilePos = { col: 112, row: 112 };
  enemyFaction: Faction = Faction.Terran; // who the AI is fighting
  waveCount = 0;
  tickCounter = 0;
  lastDecisionTime = 0;
  isAttacking = false;
  attackEndTime = 0;
  lastHarassTime = 0;
  lastScoutSendTime = 0;
  retreating = false;
  /** The army is dealing with somebody at one of our bases. */
  defending = false;
  threat: Threat = { eid: 0, force: 0 };
  /** Where the army is fighting, and until when it sticks to that. */
  focus = { x: 0, y: 0 };
  focusUntil = 0;
  /** The fight the pack was told to join in this decision, and whether anybody there can be hit on the ground or in the air. */
  fight: Fight | null = null;
  /** Strong enough to meet whoever came; it takes more than a few losses to change that. */
  standing = false;
  /** Told to wait until the slower ones have caught up. */
  readonly held = new Set<number>();
  /** Once let go, a unit is not told to wait again before then. */
  readonly holdAfter = new Float32Array(MAX_LIVE_ENTITIES);
  /** Badly hurt units keep out of the fight until then. */
  readonly restUntil = new Float32Array(MAX_LIVE_ENTITIES);
  enemyKnown = 0;
  enemyGuess = 0;
  readonly sightedWorth = new Float32Array(MAX_LIVE_ENTITIES);
  /** Too few troops for this time of the match: they come before tech and new bases. */
  weak = false;
  /** Troops enough: money may be put aside for tech. */
  strong = false;
  /** Share of the army that is due which stands, and whether Terran falls short of it. */
  readiness = 1;
  short = false;
  /** Enemy soldiers and guns, with the time they were last seen. */
  readonly sightings = new Map<number, number>();
  /** When each enemy was last in sight, and the structures that somebody has laid eyes on. */
  readonly seenAt = new Float32Array(MAX_LIVE_ENTITIES).fill(-Infinity);
  /** Where that was. */
  readonly seenX = new Float32Array(MAX_LIVE_ENTITIES);
  readonly seenY = new Float32Array(MAX_LIVE_ENTITIES);
  readonly knownStructures = new Map<number, Remembered>();
  /** Places where a base may hide, most likely ones first, with the time when somebody last had a look. */
  lookOuts: LookOut[] = [];
  /** The enemy is as good as beaten; see `sweep`. */
  sweeping = false;
  nextSweep = 0;
  /** The army stands among enemy structures and would see what defends them. */
  inside = false;
  mostHalls = 0;
  /** Since when the match has looked lost, or 0. */
  lostSince = 0;
  conceded = false;
  /** SCV -> what it was told to repair. */
  readonly repairs = new Map<number, number>();
  nextRepair = 0;
  /** The Overlord over the enemy base, and whether it is on its way out. */
  flyingScout = 0;
  scoutLeft = false;
  /** Overlord -> the place in overlordPosts it watches. */
  readonly overlordPost = new Map<number, number>();
  /** Enemy Barracks and Factories that were seen. */
  readonly knownBarracks = new Set<number>();
  /** Bases whose workers were sent away, with the time until which they stay away. */
  readonly unsafe = new Map<number, number>();
  /** Workers called to arms because the base would fall without them. */
  readonly militia = new Set<number>();
  /** The town hall they fight for, and when they may be called again after they were stood down. */
  militiaPost = 0;
  nextMuster = 0;
  dronesWanted = false;
  /** Workers per gas structure at the moment. */
  gasCrew = 3;
  lastRetreatTime = 0;
  /** Until then the army waits for its stragglers, and from when on it may do that again. */
  closingUp = 0;
  nextClosingUp = 0;
  regroupX = 0;
  regroupY = 0;
  readonly armyEids = new Set<number>();
  readonly harassEids = new Set<number>();
  readonly scoutEids = new Set<number>();
  queenEids: Set<number> = new Set();
  isStaging = false;
  stagingX = 0;
  stagingY = 0;
  stagingStartTime = 0;
  aiBuildingsPlaced: Set<number> = new Set();
  terranBuildingsPlaced: Set<number> = new Set();
  readonly towerGuards = new Map<number, number>();
  nextTower = 0;
  expansionCount = 0;
  currentMap: MapData | null = null;
  cachedResources: Record<number, PlayerResources> | null = null;
  cachedGameTime = 0;
  workerCap = 16;
  activeComposition: CompositionTarget | null = null;
  shouldAttackWhenReady = false;
  /** One bunker in front of each outer base, kept full of Marines. */
  readonly bunkerSites = new Set<number>();
  /** Kind of structure -> time until which there is no use in looking for a site. */
  readonly noRoomUntil = new Map<number, number>();
  readonly garrisonEids = new Set<number>();
  /** Units that must dig in, deploy or call help to be worth anything. */
  nextSpecialists = 0;
  readonly regroup = new Map<number, number>();
  /** Where each unit was last sent to fight. */
  readonly goals = new Map<number, { x: number; y: number }>();
  /** Units that got an order in this decision; it takes effect with the next tick. */
  readonly ordered = new Set<number>();
  readonly microAt = new Float32Array(MAX_LIVE_ENTITIES);
  sites: Site[] = [];
  heldMinerals = 0;
  heldGas = 0;
  rallyBase = 0;
  rally = { x: 0, y: 0 };
  nextGather = 0;
  nextPress = 0;
  nextEscort = 0;
  expansionLocations: TilePos[] = [];
}
const brains = new Map<Faction, Brain>();
/** The level of the one who is thinking. */
const level = (): AiLevel => AI_LEVELS[brain.currentDifficulty];
/** The one that is thinking right now. */
let brain = new Brain(choosePlan(Faction.Zerg, Difficulty.Normal, 0.7, 0));

export type StartSide = 'player' | 'enemy';

/** Every base site, then a net of points over the rest of the map for structures put up anywhere else. */
function placesToLook(map: MapData, sites: readonly TilePos[]): LookOut[] {
  const places: LookOut[] = sites.map(({ col, row }) => ({ ...tileToWorld(col, row), seen: -Infinity, likely: true }));
  for (let row = 8; row < map.rows - 4; row += 14) {
    for (let col = 8; col < map.cols - 4; col += 14) if (map.walkable[row * map.cols + col] === 1) places.push({ ...tileToWorld(col, row), seen: -Infinity, likely: false });
  }
  return places;
}

/** Start with a single computer player. It sits on the far side unless told otherwise. */
export function initAI(difficulty: Difficulty = Difficulty.Normal, aiFaction: Faction = Faction.Zerg, map?: MapData, side: StartSide = 'enemy', plan?: string): void {
  brains.clear();
  addAI(difficulty, aiFaction, map, side, plan);
}

/** Add a computer player for another faction. */
export function addAI(difficulty: Difficulty, aiFaction: Faction, map?: MapData, side: StartSide = 'enemy', plan?: string): void {
  // Unless the player asked for one: a new plan every match, from the match's own number, so that a replay gets the same one
  brain = new Brain(choosePlan(aiFaction, difficulty, rng.next(), rng.next(), plan));
  brains.set(aiFaction, brain);
  brain.currentDifficulty = difficulty;
  brain.currentAIFaction = aiFaction;
  brain.enemyFaction = aiFaction === Faction.Zerg ? Faction.Terran : Faction.Zerg;
  if (map) {
    const own = side === 'enemy' ? enemyStart(map) : playerStart(map);
    const other = side === 'enemy' ? playerStart(map) : enemyStart(map);
    brain.playerBaseTile = other;
    brain.aiBaseTile = own;
    brain.expansionLocations = expansionSites(map, side);
    brain.scoutWaypoints = [other, MAP_CENTER, ...expansionSites(map, side === 'enemy' ? 'player' : 'enemy')];
    brain.lookOuts = placesToLook(map, [other, ...expansionSites(map, side === 'enemy' ? 'player' : 'enemy'), ...[...brain.expansionLocations].reverse()]);
  }

  brain.activeBuildOrder = brain.plan.opening.steps.map((step) => ({ ...step, done: false, startedAt: undefined }));
}

export function getAIState(owner?: Faction) {
  if (owner !== undefined) brain = brains.get(owner) ?? brain;
  const res = brain.cachedResources?.[brain.currentAIFaction];
  return { ordersGiven: brain.ordersGiven, structuresKnown: brain.knownStructures.size, aiMinerals: res?.minerals ?? 0, aiGas: res?.gas ?? 0, waveCount: brain.waveCount, isAttacking: brain.isAttacking, armySize: brain.armyEids.size, defenseSize: brain.defending ? brain.armyEids.size : 0, apmBudget: Math.round(brain.apmBudget), plan: planId(brain.plan), opening: brain.plan.opening.name, planName: planName(brain.plan), phase: brain.defending ? 'defending' : brain.retreating ? 'retreating' : brain.isStaging ? 'marching' : brain.isAttacking ? 'attacking' : 'home', threat: brain.threat.force, seen: brain.knownBarracks.size };
}

export function setAIMinerals(m: number, g: number = 0): void {
  const res = brain.cachedResources?.[brain.currentAIFaction];
  if (res) {
    res.minerals = m;
    res.gas = g;
  }
}

// ─────────────────────────────────────────
// Build Order Execution
// ─────────────────────────────────────────
/** After this, unit choice follows tech and what was scouted. */
const OPENING_ENDS = 390;

function endOpening(): void {
  brain.activeBuildOrder = null;
  brain.activeComposition = null;
  brain.workerCap = Math.max(brain.workerCap, brain.currentDifficulty === Difficulty.Easy ? 24 : 38);
}

function executeBuildOrder(
  world: World,
  resources: Record<number, PlayerResources>,
  gameTime: number,
  map: MapData,
): void {
  if (brain.savingForBase || brain.savingForTech) return;
  // The opening is over: its last step would otherwise repeat for the rest of the match
  if (brain.currentAIFaction === Faction.Zerg && gameTime > OPENING_ENDS) endOpening();
  if (!brain.activeBuildOrder || brain.buildOrderIndex >= brain.activeBuildOrder.length) return;
  if (world.nextEid >= MAX_LIVE_ENTITIES - 50) return; // entity cap safety

  const res = resources[brain.currentAIFaction];
  if (!res) return;

  // Process multiple steps per tick (instant actions like set_worker_cap shouldn't stall)
  let stepsThisTick = 0;
  const MAX_STEPS_PER_TICK = 4;

  while (brain.buildOrderIndex < brain.activeBuildOrder.length && stepsThisTick < MAX_STEPS_PER_TICK) {
    const step = brain.activeBuildOrder[brain.buildOrderIndex];
    if (!step) break;
    if (step.done) { brain.buildOrderIndex++; continue; }

    // Check trigger
    let triggered = false;
    switch (step.trigger) {
      case 'supply':
        triggered = res.supplyUsed >= step.triggerValue;
        break;
      case 'time':
        triggered = gameTime >= step.triggerValue;
        break;
      case 'unit_count':
        triggered = brain.armyEids.size >= step.triggerValue;
        break;
      case 'worker_count':
        triggered = countAIWorkers(world) >= step.triggerValue;
        break;
      case 'building_done': {
        // Check if a building of the specified type is complete
        let found = false;
        if (step.triggerBuildingType !== undefined) {
          for (let eid = 1; eid < world.nextEid; eid++) {
            if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
            if (faction[eid] !== brain.currentAIFaction) continue;
            if (buildingType[eid] !== step.triggerBuildingType) continue;
            if (buildState[eid] !== BuildState.Complete) continue;
            if (hpCurrent[eid] <= 0) continue;
            found = true;
            break;
          }
        }
        triggered = found;
        break;
      }
      case 'minerals_above':
        triggered = res.minerals >= step.triggerValue;
        break;
      case 'always':
        triggered = true;
        break;
    }

    if (!triggered) break; // Wait for trigger

    // Timeout: skip stuck steps
    if (step.timeout) {
      if (!step.startedAt) {
        step.startedAt = gameTime;
      } else if (gameTime - step.startedAt > step.timeout) {
        step.done = true;
        brain.buildOrderIndex++;
        stepsThisTick++;
        continue;
      }
    }

    // Execute action
    let completed = false;
    switch (step.action.kind) {
      case 'unit': {
        const def = UNIT_DEFS[step.action.type];
        if (!def) { completed = true; break; }
        const count = step.action.count ?? 1;
        // Queue as many as possible (up to count)
        let queued = 0;
        for (let i = 0; i < count; i++) {
          if (aiQueueUnit(world, step.action.type, resources)) queued++;
          else break;
        }
        // Complete if we queued at least one (don't stall on multi-queue)
        if (queued > 0) completed = true;
        break;
      }
      case 'worker': {
        const workerType = brain.currentAIFaction === Faction.Zerg ? UnitType.Drone : UnitType.SCV;
        if (countAIWorkers(world) >= brain.workerCap) {
          completed = true; // Already at cap, skip
        } else {
          completed = aiQueueUnit(world, workerType, resources);
        }
        break;
      }
      case 'overlord': {
        completed = aiQueueUnit(world, UnitType.Overlord, resources);
        break;
      }
      case 'queen': {
        completed = aiQueueUnit(world, UnitType.Queen, resources);
        break;
      }
      case 'building': {
        // The schedule may have been quicker
        const { type } = step.action;
        const planned = brain.activeBuildOrder.slice(0, brain.buildOrderIndex + 1).filter(({ action }) => action.kind === 'building' && action.type === type).length;
        if (countBuildings(world, type) + sitesOf(type) >= planned) { completed = true; break; }
        const hatch = brain.currentAIFaction === Faction.Zerg ? findZergHatchery(world) : findTerranCC(world);
        if (hatch > 0) {
          const hatchTile = worldToTile(posX[hatch], posY[hatch]);
          const col = hatchTile.col + step.action.colOffset;
          const row = hatchTile.row + step.action.rowOffset;
          completed = aiBuildBuilding(world, step.action.type, col, row, map, resources);
          if (completed) {
            // Mark in aiBuildingsPlaced to avoid duplicate from schedule
            for (let i = 0; i < brain.plan.schedule.length; i++) {
              if (brain.plan.schedule[i].type === step.action.type && !brain.aiBuildingsPlaced.has(i)) {
                brain.aiBuildingsPlaced.add(i);
                break;
              }
            }
          }
        }
        break;
      }
      case 'over':
        endOpening();
        return;
      case 'attack':
        brain.shouldAttackWhenReady = true;
        completed = true;
        break;
      case 'expand':
        // Likewise: the clock for bases may have come first
        if (basesStarted(world) > brain.activeBuildOrder.slice(0, brain.buildOrderIndex + 1).filter(({ action }) => action.kind === 'expand').length) { completed = true; break; }
        if (attemptExpansion(world, resources)) {
          completed = true;
        }
        break;
      case 'set_worker_cap':
        brain.workerCap = step.action.count;
        completed = true;
        break;
      case 'set_composition':
        brain.activeComposition = step.action.comp;
        completed = true;
        break;
    }

    if (completed) {
      step.done = true;
      // 'always' trigger on terminal step = infinite loop (continuous production)
      if (step.trigger === 'always' && brain.buildOrderIndex === brain.activeBuildOrder.length - 1) {
        // Reset the last step so it repeats
        step.done = false;
        step.startedAt = undefined;
      } else {
        brain.buildOrderIndex++;
      }
      stepsThisTick++;
    } else {
      break; // Can't complete this step yet, wait
    }
  }
}

// ─────────────────────────────────────────
// Base Defense (B.1)
// ─────────────────────────────────────────
/** An enemy that can fight within `tiles` of a structure worth defending, or 0. Enemy structures and our outlying tumors do not count. */
/** Cloaked or burrowed, and no detector of ours sees it: nobody can shoot at it, so nobody is sent after it. */
const hidden = (eid: number): boolean => (cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] === 0;

function threatNearBase(world: World, tiles: number): number {
  const reach = (tiles * TILE_SIZE) ** 2;
  threats.length = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || atkDamage[eid] <= 0 || !known(eid) || hidden(eid)) continue;
    if (hasComponents(world, eid, UNIT_TYPE | POSITION) && !hasComponents(world, eid, BUILDING)) threats.push(eid);
  }
  if (threats.length === 0) return 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || isTumor(eid)) continue;
    for (const other of threats) if ((posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 < reach) return other;
  }
  return 0;
}
const threats: number[] = [];

// ─────────────────────────────────────────
// B.4 — Auto-build buildings as waves progress
// ─────────────────────────────────────────
function checkAIBuildingSchedule(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  gameTime: number,
): void {
  if (world.nextEid >= MAX_LIVE_ENTITIES - 50) return;

  // Find the AI Hatchery to offset from
  const hatch = findZergHatchery(world);
  if (hatch === 0) return;
  const hatchTile = worldToTile(posX[hatch], posY[hatch]);

  for (let i = 0; i < brain.plan.schedule.length; i++) {
    if (brain.aiBuildingsPlaced.has(i)) continue;
    const entry = brain.plan.schedule[i];
    if (gameTime >= entry.minTime * level().techDelay) {
      const col = hatchTile.col + entry.colOffset;
      const row = hatchTile.row + entry.rowOffset;
      if (aiBuildBuilding(world, entry.type, col, row, map, resources, () => brain.aiBuildingsPlaced.delete(i))) {
        brain.aiBuildingsPlaced.add(i);
        brain.techSavingFrom = gameTime + TECH_SAVING_GAP;
      } else if (!brain.weak && gameTime > brain.techSavingFrom && gameTime > entry.minTime * level().techDelay + 10) {
        const def = BUILDING_DEFS[entry.type]!;
        const possible = def.requires === null || hasCompletedBuilding(world, brain.currentAIFaction, def.requires);
        const bank = resources[brain.currentAIFaction];
        if (possible && bank.gas >= def.costGas && bank.minerals < def.costMinerals) brain.savingForTech = true;
      }
    }
  }
}
/** Seconds of normal spending between two tech buildings that had to be saved for. */
const TECH_SAVING_GAP = 15;

/** Rebuild critical buildings if destroyed (prevents permanent tech death) */
function checkCriticalBuildings(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
): void {
  if (world.nextEid >= MAX_LIVE_ENTITIES - 50) return;
  const res = resources[brain.currentAIFaction];
  if (!res || res.minerals < 200) return;

  const hatch = findZergHatchery(world);
  if (hatch === 0) return;
  const hatchTile = worldToTile(posX[hatch], posY[hatch]);

  const criticals: Array<{ type: number; colOffset: number; rowOffset: number }> = [
    { type: BuildingType.SpawningPool, colOffset: -4, rowOffset: 0 },
    { type: BuildingType.RoachWarren, colOffset: 5, rowOffset: 0 },
    { type: BuildingType.HydraliskDen, colOffset: 5, rowOffset: 5 },
  ];

  for (const crit of criticals) {
    // Check if we ever built one via schedule
    let wasBuilt = false;
    for (let i = 0; i < brain.plan.schedule.length; i++) {
      if (brain.plan.schedule[i].type === crit.type && brain.aiBuildingsPlaced.has(i)) {
        wasBuilt = true;
        break;
      }
    }
    if (!wasBuilt) continue;

    // Check if a living instance exists
    let exists = sitesOf(crit.type) > 0;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING | POSITION)) continue;
      if (faction[eid] !== brain.currentAIFaction) continue;
      if (buildingType[eid] !== crit.type) continue;
      if (hpCurrent[eid] <= 0) continue;
      exists = true;
      break;
    }
    if (exists) continue;

    aiBuildBuilding(world, crit.type, hatchTile.col + crit.colOffset, hatchTile.row + crit.rowOffset, map, resources);
  }
}

// ─────────────────────────────────────────
// B.4b — Auto-build Terran buildings on time schedule
// ─────────────────────────────────────────
/** A second building of a kind and the last tech come after the soldiers when those are short. */
function canWait(world: World, type: BuildingType): boolean {
  if (type === BuildingType.GhostAcademy || type === BuildingType.FusionCore) return true;
  return type !== BuildingType.Refinery && countBuildings(world, type) > 0 && (brain.plan.style.production !== type || standsIdle(world, type));
}

function checkTerranBuildingSchedule(
  world: World,
  map: MapData,
  resources: Record<number, PlayerResources>,
  gameTime: number,
): void {
  const cc = findTerranCC(world);
  if (cc === 0) return;
  const ccTile = worldToTile(posX[cc], posY[cc]);

  for (let i = 0; i < brain.plan.schedule.length; i++) {
    if (brain.terranBuildingsPlaced.has(i)) continue;
    const entry = brain.plan.schedule[i];
    if (gameTime >= entry.minTime * level().techDelay) {
      if (brain.short && canWait(world, entry.type)) continue;
      const col = ccTile.col + entry.colOffset;
      const row = ccTile.row + entry.rowOffset;
      if (aiBuildBuilding(world, entry.type, col, row, map, resources, () => brain.terranBuildingsPlaced.delete(i))) {
        brain.terranBuildingsPlaced.add(i);
      }
    }
  }
}

// ─────────────────────────────────────────
// B.6 — Persistent Harassment Squad Logic
// ─────────────────────────────────────────
/** Find actual enemy worker clusters for harassment targeting */
function findHarassTarget(world: World, secondary: boolean): { col: number; row: number } {
  // Scan for enemy workers
  let bestEid = 0;
  let bestDist = secondary ? -Infinity : Infinity;
  const baseTile = brain.playerBaseTile;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | HEALTH | WORKER)) continue;
    if (faction[eid] === brain.currentAIFaction || faction[eid] === 0) continue;
    // Workers seen within the last minutes: they rarely move house
    if (hpCurrent[eid] <= 0 || brain.cachedGameTime - brain.seenAt[eid] > REMEMBERED) continue;
    const dx = brain.seenX[eid] / TILE_SIZE - baseTile.col;
    const dy = brain.seenY[eid] / TILE_SIZE - baseTile.row;
    const distSq = dx * dx + dy * dy;
    // Primary: closest worker cluster to player base. Secondary: furthest (expansion workers).
    if (secondary ? distSq > bestDist : distSq < bestDist) {
      bestDist = distSq;
      bestEid = eid;
    }
  }
  if (bestEid > 0) {
    return worldToTile(brain.seenX[bestEid], brain.seenY[bestEid]);
  }
  // Nobody seen yet: a base that somebody has seen, or a place where one is likely
  for (const { type, x, y } of brain.knownStructures.values()) if (isTownHall(type) && (secondary || Math.hypot(x / TILE_SIZE - baseTile.col, y / TILE_SIZE - baseTile.row) < 6)) return worldToTile(x, y);
  return secondary ? brain.scoutWaypoints[brain.scoutWaypoints.length - 1] : brain.playerBaseTile;
}

/** One cheap soldier stands at each watchtower for its sight. */
function holdTowers(world: World, map: MapData, army: Set<number>): void {
  // A guard that chased somebody off goes back to its tower
  for (const [i, guard] of brain.towerGuards) {
    const { col, row } = map.watchtowerPositions[i];
    const tower = tileToWorld(col, row);
    if (hpCurrent[guard] > 0 && idle(world, guard) && Math.hypot(posX[guard] - tower.x, posY[guard] - tower.y) > 2.5 * TILE_SIZE) march(world, [guard], tower.x, tower.y);
  }
  if (brain.isAttacking || army.size < TOWER_ARMY || brain.cachedGameTime < brain.nextTower) return;
  brain.nextTower = brain.cachedGameTime + 20;
  const kind = brain.currentAIFaction === Faction.Zerg ? UnitType.Zergling : UnitType.Marine;
  for (let i = 0; i < map.watchtowerPositions.length; i++) {
    if (brain.towerGuards.has(i)) continue;
    const guard = living(world, army).find((eid) => unitType[eid] === kind);
    if (guard === undefined) return;
    army.delete(guard);
    brain.towerGuards.set(i, guard);
    const at = tileToWorld(map.watchtowerPositions[i].col, map.watchtowerPositions[i].row);
    march(world, [guard], at.x, at.y);
  }
}
/** Fewer soldiers than this stay together. */
const TOWER_ARMY = 6;

// ─────────────────────────────────────────
// B.7 — AI Ability Usage
// ─────────────────────────────────────────
function manageQueens(world: World, map: MapData): void {
  if (brain.currentAIFaction !== Faction.Zerg) return;
  if (world.nextEid >= MAX_LIVE_ENTITIES - 50) return;

  // Every Queen has a hatchery of her own; spare ones double up from the main on
  const halls: number[] = [];
  for (let h = 1; h < world.nextEid; h++) {
    if (hasComponents(world, h, BUILDING) && faction[h] === brain.currentAIFaction && isHatchType(buildingType[h]) && buildState[h] === BuildState.Complete && hpCurrent[h] > 0) halls.push(h);
  }
  if (halls.length === 0) return;
  let rank = -1;
  for (const eid of brain.queenEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    rank++;
    const home = halls[rank % halls.length];
    const distance = Math.hypot(posX[home] - posX[eid], posY[home] - posY[eid]);

    if (hasCastOrder(world, eid)) continue;
    const layer = creepLayer(world, eid);
    const patient = energy[eid] >= TRANSFUSE_ENERGY_COST && onCreep(map, eid) ? woundedNear(world, eid) : 0;
    if (patient > 0 && spendAPM(APM_COST_MACRO)) {
      order(world, CommandType.Transfuse, [eid], { targetEid: patient });
      if (brain.goals.has(eid)) carryOn(world, eid);
    } else if (energy[eid] >= INJECT_LARVA_COST && injectTimer[home] <= 0 && !layer && distance <= QUEEN_LEASH) {
      if (spendAPM(APM_COST_MACRO)) order(world, CommandType.InjectLarva, [eid], { targetEid: home });
    } else if (energy[eid] >= CREEP_TUMOR_COST && (layer || energy[eid] >= 2 * INJECT_LARVA_COST) && countTumors(world) < MAX_STARTER_TUMORS && spendAPM(APM_COST_MACRO)) {
      // Injects first; spare energy goes into creep
      const spot = tumorSpot(map, posX[eid], posY[eid], ...towardsEnemy(), 3);
      if (spot) order(world, CommandType.PlantTumor, [eid], { wx: spot.x, wy: spot.y, targetEid: undefined });
    } else if (distance > QUEEN_LEASH && idle(world, eid) && !inFight(eid) && !brain.held.has(eid)) {
      moveTo(world, [eid], posX[home], posY[home]);
    }
  }
}

/** The worst hurt friend close enough to be worth a Transfuse, or 0. */
function woundedNear(world: World, queen: number): number {
  let best = 0;
  let worst = 0.4;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === queen || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || hpMax[eid] < TRANSFUSE_WORTH || !hasComponents(world, eid, POSITION | HEALTH) || hasComponents(world, eid, BUILDING)) continue;
    const left = hpCurrent[eid] / hpMax[eid];
    if (left < worst && Math.hypot(posX[eid] - posX[queen], posY[eid] - posY[queen]) < 8 * TILE_SIZE) { worst = left; best = eid; }
  }
  return best;
}
/** Life a unit needs at full health for the energy to be well spent. */
const TRANSFUSE_WORTH = 120;

const QUEEN_LEASH = 8 * TILE_SIZE;

/** Queens lay tumors until this many stand; from there each one spreads by itself. */
const MAX_STARTER_TUMORS = 6;

/** The Queens beyond one per base look after creep, unless enough of it stands already. */
function creepLayer(world: World, queen: number): boolean {
  let rank = 0;
  for (const eid of brain.queenEids) { if (eid === queen) break; rank++; }
  return (rank === 1 || rank >= countAIBases(world)) && brain.queenEids.size > 1 && countTumors(world) < MAX_STARTER_TUMORS;
}

function countTumors(world: World): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) if (isTumor(eid) && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && hasComponents(world, eid, BUILDING)) count++;
  return count;
}

function towardsEnemy(): [number, number] {
  const at = tileToWorld(brain.playerBaseTile.col, brain.playerBaseTile.row);
  return [at.x, at.y];
}

/** Chain creep towards the enemy, stopping short of their base. */
function spreadCreep(world: World, map: MapData, gameTime: number): void {
  const [goalX, goalY] = towardsEnemy();
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!tumorReady(eid, gameTime) || faction[eid] !== brain.currentAIFaction || !hasComponents(world, eid, BUILDING)) continue;
    if (Math.hypot(posX[eid] - goalX, posY[eid] - goalY) < 30 * TILE_SIZE || !spendAPM(APM_COST_MACRO)) continue;
    // A little sideways variety keeps the chains from running into one line
    const spread = ((eid % 3) - 1) * 12 * TILE_SIZE;
    const spot = tumorSpot(map, posX[eid], posY[eid], goalX + spread, goalY - spread);
    if (spot) order(world, CommandType.PlantTumor, [eid], { wx: spot.x, wy: spot.y, targetEid: undefined });
  }
}

function runBunkers(world: World, map: MapData, resources: Record<number, PlayerResources>, gameTime: number): void {
  if (gameTime < 150) return;
  const [goalX, goalY] = towardsEnemy();
  for (let i = 0; i < Math.min(2, brain.expansionCount); i++) {
    if (brain.bunkerSites.has(i) || brain.armyEids.size < 4) continue;
    const loc = brain.expansionLocations[i];
    const at = tileToWorld(loc.col, loc.row);
    const angle = Math.atan2(goalY - at.y, goalX - at.x);
    if (aiBuildBuilding(world, BuildingType.Bunker, Math.round(loc.col + Math.cos(angle) * 7), Math.round(loc.row + Math.sin(angle) * 7), map, resources, () => brain.bunkerSites.delete(i))) brain.bunkerSites.add(i);
  }
  for (const eid of brain.garrisonEids) if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.garrisonEids.delete(eid);
  let free = [...brain.garrisonEids].filter((eid) => loadedInto[eid] === 0);
  for (let bunker = 1; bunker < world.nextEid; bunker++) {
    if (!hasComponents(world, bunker, BUILDING) || !isBunker(bunker) || faction[bunker] !== brain.currentAIFaction || hpCurrent[bunker] <= 0 || buildState[bunker] !== BuildState.Complete) continue;
    const near = (a: number, b: number): number => Math.hypot(posX[a] - posX[bunker], posY[a] - posY[bunker]) - Math.hypot(posX[b] - posX[bunker], posY[b] - posY[bunker]);
    const wanted = cargoCapacity[bunker] - cargoCount[bunker];
    const coming = free.sort(near).slice(0, wanted);
    if (coming.length < wanted && brain.armyEids.size > 4) {
      const recruit = [...brain.armyEids].filter((eid) => unitType[eid] === UnitType.Marine && hpCurrent[eid] > 0).sort(near)[0];
      if (recruit !== undefined) { brain.armyEids.delete(recruit); brain.garrisonEids.add(recruit); coming.push(recruit); }
    }
    free = free.filter((eid) => !coming.includes(eid));
    for (const eid of coming) {
      if (!hasCastOrder(world, eid)) order(world, CommandType.LoadTransport, [bunker], { data: eid, targetEid: undefined });
    }
  }
  // Nobody to guard any more: back to the army
  for (const eid of free) brain.garrisonEids.delete(eid);
}

/** SCVs walk this far for a repair. */
const REPAIR_WALK = 16 * TILE_SIZE;

/** Units that SCVs can mend. */
const MACHINES: ReadonlySet<number> = new Set([
  UnitType.Hellion, UnitType.SiegeTank, UnitType.Cyclone, UnitType.Thor, UnitType.WidowMine, UnitType.Viking, UnitType.Medivac, UnitType.Liberator, UnitType.Raven, UnitType.Banshee, UnitType.Battlecruiser,
]);

/** SCVs mend Bunkers and fortresses under fire first, then machines that came home hurt, then other structures. */
function runRepairs(world: World, resources: Record<number, PlayerResources>, gameTime: number): void {
  const most = level().repairCrew;
  if (most === 0 || gameTime < brain.nextRepair) return;
  brain.nextRepair = gameTime + 1;
  for (const [scv, patient] of brain.repairs) if (workerState[scv] !== WorkerState.Repairing || hpCurrent[patient] <= 0 || hpCurrent[patient] >= hpMax[patient]) brain.repairs.delete(scv);
  if (resources[brain.currentAIFaction].minerals < 50) return;
  while (brain.repairs.size < most) {
    let patient = 0, need = 0.12;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || hpCurrent[eid] >= hpMax[eid] * 0.9 || loadedInto[eid] > 0) continue;
      const structure = hasComponents(world, eid, BUILDING);
      if (structure ? buildState[eid] !== BuildState.Complete || adrift(eid) : !MACHINES.has(unitType[eid]) || movePathIndex[eid] >= 0) continue;
      const guns = structure && (isBunker(eid) || buildingType[eid] === BuildingType.PlanetaryFortress);
      let hands = 0;
      for (const other of brain.repairs.values()) if (other === eid) hands++;
      if (hands >= (guns ? 4 : 2)) continue;
      // Nobody walks into a fight with a wrench, except behind a Bunker
      if (!guns && dangerAt(world, posX[eid], posY[eid]) > 0) continue;
      const wants = (1 - hpCurrent[eid] / hpMax[eid]) * (guns ? 3 : structure ? 0.5 : 1);
      if (wants > need) { need = wants; patient = eid; }
    }
    if (patient === 0) return;
    const ahead = waitingBuilder(world, gameTime);
    let scv = 0, distance = REPAIR_WALK;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] < hpMax[eid] * 0.5) continue;
      if (eid === ahead || commandMode[eid] === CommandMode.Build || brain.ordered.has(eid) || brain.militia.has(eid) || brain.repairs.has(eid)) continue;
      const away = Math.hypot(posX[eid] - posX[patient], posY[eid] - posY[patient]);
      if (away < distance) { distance = away; scv = eid; }
    }
    if (scv === 0) return;
    brain.repairs.set(scv, patient);
    // Repair, not a click: a click on a Refinery means mining it, and the order would come back every second
    order(world, CommandType.Repair, [scv], { targetEid: patient });
  }
}

/** Below this share of its life, and still under fire, a structure is given up where it stands. */
const FALLING = 0.35;
/** An enemy force worth less than this near a landing site does not keep a structure in the air. */
const NO_THREAT = 60;

const threatened = (world: World, x: number, y: number, tiles = 13): boolean => enemyForce(world, x, y, tiles, 20) > NO_THREAT;

/** Lift off what is about to fall and halls that have nothing left to mine, and set them down again where it is quiet. */
function runLiftOffs(world: World, map: MapData, gameTime: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || !MOBILE_FORMS[buildingType[eid]] || buildState[eid] !== BuildState.Complete) continue;
    const hall = isTownHall(buildingType[eid]);
    if (takesMoves(eid)) {
      if (unitOrders(world).count(eid) === 0) bringDown(world, map, eid, hall);
      continue;
    }
    if (adrift(eid)) continue;
    const falling = hpCurrent[eid] < hpMax[eid] * FALLING && gameTime - lastCombatTime[eid] < 4 && lastCombatTime[eid] > 0
      && enemyForce(world, posX[eid], posY[eid], 10) > forceNear(world, brain.currentAIFaction, posX[eid], posY[eid], 12) * 1.5;
    if (!falling && !(hall && minedOut(world, eid) && nextHallSite(world, map, eid) !== null)) continue;
    // Whoever is still in training is called off first; the money comes back
    if (queuedCount(eid) > 0) { if (falling) order(world, CommandType.Cancel, [eid]); } else if (whyItStays(eid) === null) order(world, CommandType.LeaveGround, [eid]);
  }
}

/** Neither minerals nor a working gas structure in reach. */
function minedOut(world: World, hall: number): boolean {
  if (findNearbyMinerals(world, posX[hall], posY[hall], BASE_MINERAL_RANGE).length > 0) return false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (buildingType[eid] !== BuildingType.Refinery || hpCurrent[eid] <= 0 || resourceRemaining[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    if (Math.hypot(posX[eid] - posX[hall], posY[eid] - posY[hall]) < BASE_MINERAL_RANGE) return false;
  }
  return true;
}

/** The closest quiet base site with minerals on our side of the map, or null. */
function nextHallSite(world: World, map: MapData, hall: number): TilePos | null {
  let best: TilePos | null = null;
  let distance = Infinity;
  for (const site of [brain.aiBaseTile, ...brain.expansionLocations.slice(0, brain.expansionCount + 1)]) {
    const at = tileToWorld(site.col, site.row);
    const away = Math.hypot(at.x - posX[hall], at.y - posY[hall]);
    if (away >= distance || !canPlace(map, brain.currentAIFaction, buildingType[hall], site.col, site.row) || crossesSite(plotOf(buildingType[hall], site.col, site.row), 1)) continue;
    if (threatened(world, at.x, at.y) || goesDownAt(world, hall, at.x, at.y) || findNearbyMinerals(world, at.x, at.y, BASE_MINERAL_RANGE).length < 3) continue;
    best = site;
    distance = away;
  }
  return best;
}

/** Whether another structure of ours is on its way to this very place. */
function goesDownAt(world: World, except: number, x: number, y: number): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === except || faction[eid] !== brain.currentAIFaction || !takesMoves(eid) || !hasComponents(world, eid, BUILDING)) continue;
    const next = unitOrders(world).active(eid);
    if (next?.kind === 'Settle' && Math.hypot(next.x - x, next.y - y) < 5 * TILE_SIZE) return true;
  }
  return false;
}

function bringDown(world: World, map: MapData, eid: number, hall: boolean): void {
  if (brain.ordered.has(eid)) return;
  let site = hall ? nextHallSite(world, map, eid) : null;
  if (!site && !threatened(world, posX[eid], posY[eid])) {
    site = hall ? null : freeAddon(world, map, eid);
    const near = findTerranCC(world);
    const from = worldToTile(posX[near > 0 && !threatened(world, posX[near], posY[near]) ? near : eid], posY[near > 0 && !threatened(world, posX[near], posY[near]) ? near : eid]);
    site ??= findOpenSite(world, map, buildingType[eid], from.col + (near > 0 ? 7 : 0), from.row);
  }
  if (site) {
    const at = tileToWorld(site.col, site.row);
    order(world, CommandType.Settle, [eid], { wx: at.x, wy: at.y, data: buildingType[eid] });
    return;
  }
  // Nowhere to land yet: away from whoever drove it off
  if (!threatened(world, posX[eid], posY[eid])) return;
  const foe = closestFighter(world, posX[eid], posY[eid], 13);
  if (foe === 0) return;
  const angle = Math.atan2(posY[eid] - posY[foe], posX[eid] - posX[foe]);
  const clamp = (value: number, tiles: number): number => Math.max(3 * TILE_SIZE, Math.min((tiles - 3) * TILE_SIZE, value));
  moveTo(world, [eid], clamp(posX[eid] + Math.cos(angle) * 8 * TILE_SIZE, map.cols), clamp(posY[eid] + Math.sin(angle) * 8 * TILE_SIZE, map.rows));
}

/** Where a building would stand to take over an add-on that lost its own. */
function freeAddon(world: World, map: MapData, eid: number): TilePos | null {
  for (let addon = 1; addon < world.nextEid; addon++) {
    if (!isAddon(buildingType[addon]) || addonHost[addon] > 0 || faction[addon] !== brain.currentAIFaction || hpCurrent[addon] <= 0 || !hasComponents(world, addon, BUILDING)) continue;
    const at = worldToTile(posX[addon], posY[addon]);
    const site = { col: at.col - ADDON_OFFSET.col, row: at.row - ADDON_OFFSET.row };
    if (canPlace(map, brain.currentAIFaction, buildingType[eid], site.col, site.row) && !threatened(world, posX[addon], posY[addon]) && !goesDownAt(world, eid, tileToWorld(site.col, site.row).x, tileToWorld(site.col, site.row).y)) return site;
  }
  return null;
}

/** Short-lived units fight by themselves and never join an army. */
const SUMMONED: ReadonlySet<number> = new Set([UnitType.Locust, UnitType.Broodling, UnitType.AutoTurret]);

function nearestEnemy(world: World, eid: number, tiles: number, wants: (other: number) => boolean): number {
  let best = 0;
  let bestDistance = (tiles * TILE_SIZE) ** 2;
  for (let other = 1; other < world.nextEid; other++) {
    if (faction[other] !== brain.enemyFaction || hpCurrent[other] <= 0 || loadedInto[other] > 0 || !known(other) || !hasComponents(world, other, POSITION | HEALTH) || !wants(other)) continue;
    const distance = (posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2;
    if (distance < bestDistance) { bestDistance = distance; best = other; }
  }
  return best;
}

/** Whether something of ours stands so close to a spot that a blast there would hurt it. */
function friendsAt(world: World, x: number, y: number, tiles: number): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && loadedInto[eid] === 0 && gapToPoint(eid, x, y) <= tiles * TILE_SIZE && hasComponents(world, eid, POSITION | HEALTH)) return true;
  }
  return false;
}

/** Whether at least `count` enemy units are close. */
function enemiesWithin(world: World, eid: number, tiles: number, count: number): boolean {
  const reach = (tiles * TILE_SIZE) ** 2;
  for (let other = 1; other < world.nextEid; other++) {
    if (faction[other] !== brain.enemyFaction || hpCurrent[other] <= 0 || !known(other) || !hasComponents(world, other, UNIT_TYPE) || hasComponents(world, other, BUILDING)) continue;
    if ((posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 <= reach && --count === 0) return true;
  }
  return false;
}

/** Waiting in front of the bases for whoever comes: a tank does that dug in. */
const onGuard = (eid: number): boolean =>
  brain.currentDifficulty !== Difficulty.Easy && !brain.isAttacking && !brain.isStaging && !brain.retreating && !(brain.defending && brain.goals.has(eid)) &&
  movePathIndex[eid] < 0 && Math.hypot(posX[eid] - brain.rally.x, posY[eid] - brain.rally.y) < 7 * TILE_SIZE;
/** Tanks told to dig in during this decision. */
const diggers: number[] = [];

function runSpecialists(world: World, map: MapData, gameTime: number): void {
  if (gameTime < brain.nextSpecialists) return;
  diggers.length = 0;
  brain.nextSpecialists = gameTime + 0.25;
  const grounded = (other: number): boolean => isAir[other] === 0;
  const groundUnit = (other: number): boolean => isAir[other] === 0 && !hasComponents(world, other, BUILDING);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, UNIT_TYPE) || hasComponents(world, eid, BUILDING) || loadedInto[eid] > 0 || hasCastOrder(world, eid) || windingUp(eid)) continue;
    let resume = false;
    switch (unitType[eid]) {
      case UnitType.Lurker:
      case UnitType.WidowMine: {
        // From middle to middle; the missile's 5 count from edge to edge
        const reach = unitType[eid] === UnitType.Lurker ? 8 : 6.5;
        const seek = unitType[eid] === UnitType.Lurker ? grounded : (other: number): boolean => !hasComponents(world, other, BUILDING);
        if (burrowed[eid] === 0) { if (nearestEnemy(world, eid, reach, seek) > 0) order(world, CommandType.Burrow, [eid], { data: 1 }); }
        else if (nearestEnemy(world, eid, reach + 3, seek) === 0) { order(world, CommandType.Burrow, [eid], { data: 2 }); resume = true; }
        break;
      }
      case UnitType.SiegeTank: {
        const worthAShell = (other: number): boolean => isAir[other] === 0 && !isTumor(other);
        const post = onGuard(eid);
        if (siegeMode[eid] === SiegeMode.Mobile) {
          if ((post || (!brain.retreating && nearestEnemy(world, eid, 12, worthAShell) > 0)) && roomToPass(map, posX[eid], posY[eid]) && !shutsPassage(map, eid, diggers)) {
            order(world, CommandType.SiegeToggle, [eid], { data: 1 });
            diggers.push(eid);
          }
        } else if (siegeMode[eid] === SiegeMode.Sieged && !post) {
          // Left behind by an army that went home, only soldiers are worth staying for
          const out = brain.isAttacking || brain.isStaging || brain.defending;
          if (nearestEnemy(world, eid, 15, out ? worthAShell : groundUnit) === 0) { order(world, CommandType.SiegeToggle, [eid], { data: 2 }); resume = true; }
        }
        break;
      }
      case UnitType.Hellion: {
        // Quick while they hunt workers, sturdy in front of the tanks
        const form = !brain.harassEids.has(eid) && hellbats(world) ? 1 : 0;
        // It takes a moment and drops their orders, so not in front of the enemy
        if (hellbatMode[eid] === form || transforming(eid) || brain.retreating || nearestEnemy(world, eid, 14, groundUnit) > 0) break;
        order(world, CommandType.SiegeToggle, [eid], { data: form === 1 ? 1 : 2 });
        resume = true;
        break;
      }
      case UnitType.Marine:
      case UnitType.Marauder: {
        // Stim for a fight, not for a lone scout, and never on a wounded soldier
        if (brain.currentDifficulty === Difficulty.Easy || !brain.cachedResources?.[brain.currentAIFaction]?.upgrades[UpgradeType.StimPack]) break;
        if (stimEndTime[eid] > gameTime || hpCurrent[eid] < hpMax[eid] * 0.6 || targetEntity[eid] <= 0) break;
        if (enemiesWithin(world, eid, 8, 4)) order(world, CommandType.Stim, [eid]);
        break;
      }
      case UnitType.SwarmHost: {
        if (atkLastTime[eid] > 0 && gameTime - atkLastTime[eid] < LOCUST.cooldown) break;
        const target = nearestEnemy(world, eid, 16, grounded);
        if (target > 0) order(world, CommandType.SpawnLocusts, [eid], { wx: posX[target], wy: posY[target] });
        break;
      }
      case UnitType.Liberator: {
        if (zoneState[eid] === 0) {
          const reach = castRange(CommandType.DefenderZone, eid);
          const target = nearestEnemy(world, eid, reach + DEFENDER_ZONE.radius - 1, groundUnit);
          if (target > 0 && nearestEnemy(world, eid, 7, (other) => isAir[other] === 1) === 0) {
            // From here, without flying closer: the circle lies towards the enemy and has them in it
            const [dx, dy] = [posX[target] - posX[eid], posY[target] - posY[eid]];
            const part = Math.min(1, (reach * TILE_SIZE) / Math.max(1, Math.hypot(dx, dy)));
            order(world, CommandType.DefenderZone, [eid], { wx: posX[eid] + dx * part, wy: posY[eid] + dy * part });
          }
        } else if (nearestEnemy(world, eid, 16, groundUnit) === 0) { order(world, CommandType.FighterMode, [eid]); resume = true; }
        break;
      }
      case UnitType.Raven: {
        if (energy[eid] < 50) break;
        const target = nearestEnemy(world, eid, 7, grounded);
        if (target > 0) order(world, CommandType.AutoTurret, [eid], { wx: (posX[eid] + posX[target]) / 2, wy: (posY[eid] + posY[target]) / 2 });
        break;
      }
      case UnitType.Ravager: {
        if (abilityReadyAt[eid] > gameTime) break;
        const target = nearestEnemy(world, eid, 9, (other) => grounded(other) && !friendsAt(world, posX[other], posY[other], BILE_RADIUS + 0.5));
        if (target > 0) order(world, CommandType.CorrosiveBile, [eid], { wx: posX[target], wy: posY[target] });
        break;
      }
      case UnitType.Roach:
      case UnitType.Banshee:
      case UnitType.Ghost: {
        const wish = brain.currentDifficulty === Difficulty.Easy ? null : hidingWish(world, eid, brain.cachedResources?.[brain.currentAIFaction]?.upgrades);
        if (wish === null) break;
        const digs = unitType[eid] === UnitType.Roach;
        order(world, digs ? CommandType.Burrow : CommandType.Cloak, [eid], { data: wish === 'hide' ? 1 : 2 });
        resume = digs && wish === 'show';
        break;
      }
      default: break;
    }
    if (resume) brain.regroup.set(eid, gameTime + 3);
  }
  // Back to the attack once they can move again
  for (const [eid, at] of brain.regroup) {
    if (gameTime < at) continue;
    brain.regroup.delete(eid);
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    if (!(brain.isAttacking || brain.isStaging || brain.defending)) {
      // Tank Mode drops what a tank was doing: one that was going home has to be told again
      if (unitType[eid] === UnitType.SiegeTank && brain.rally.x > 0) moveTo(world, [eid], brain.rally.x, brain.rally.y);
      continue;
    }
    const goal = brain.goals.get(eid) ?? findAttackTarget();
    march(world, [eid], goal.x, goal.y);
  }
}

// ─────────────────────────────────────────
// Terran AI Module
// ─────────────────────────────────────────

registerEntityLifecycleCleanup((_world, eid) => {
  for (const mind of brains.values()) {
    for (const roster of [mind.armyEids, mind.harassEids, mind.scoutEids, mind.queenEids, mind.garrisonEids, mind.militia]) roster.delete(eid);
    mind.regroup.delete(eid);
    for (const [tower, guard] of mind.towerGuards) if (guard === eid) mind.towerGuards.delete(tower);
    mind.goals.delete(eid);
    mind.microAt[eid] = mind.restUntil[eid] = mind.holdAfter[eid] = 0;
    mind.held.delete(eid);
    // Nobody knows of a death that nobody saw
    if (mind.cachedGameTime - (mind.sightings.get(eid) ?? -Infinity) < 3) mind.enemyGuess -= mind.sightedWorth[eid];
    mind.sightings.delete(eid);
    mind.seenAt[eid] = -Infinity;
    mind.repairs.delete(eid);
    mind.knownBarracks.delete(eid);
    if (mind.flyingScout === eid) mind.flyingScout = -1;
    mind.unsafe.delete(eid);
    mind.airGuards.delete(eid);
    mind.overlordPost.delete(eid);
  }
});

/** Queue what the plan's army lacks most and can be made now; Marines and Hellions use up the rest. */
function trainTerranUnit(world: World, resources: Record<number, PlayerResources>): boolean {
  if (brain.savingForBase || world.nextEid >= MAX_LIVE_ENTITIES - 50) return false;
  const { production } = brain.plan.style;
  const army = terranShares(world);
  const have = countArmy(world, brain.armyEids);
  let total = 0;
  for (const [type, count] of have) total += count * UNIT_DEFS[type]!.supply;
  // At least one of each kind, dearest first, then whatever is furthest behind
  const lack = ([type, share]: Share): number => share - (have.get(type) ?? 0) * UNIT_DEFS[type]!.supply / Math.max(20, total);
  const wish = army.filter((entry) => lack(entry) > 0).sort((a, b) => lack(b) - lack(a)).map(([type]) => type);
  // Hellions burn Zerglings but die to Roaches: against those the minerals go into Marines first
  wish.push(UnitType.Marine);
  const seen = seenKinds();
  if (production === BuildingType.Factory && (hellbats(world) || !mostlyArmoured(seen.armoured, seen.light))) wish.push(UnitType.Hellion);
  // An idle building that could make something better than a Marine gets the minerals first, as long as the gas is there
  const res = resources[brain.currentAIFaction];
  for (const type of wish) {
    const { costMinerals, costGas } = UNIT_DEFS[type]!;
    // Machines and flyers need the money more than Marines do, once there are enough to hold the ramp
    if (type === UnitType.Marine && production !== BuildingType.Barracks && total > 16 && res.minerals < 200) continue;
    if (aiQueueUnit(world, type, resources)) return true;
    if (type !== UnitType.Marine && res.minerals < 400 && res.gas >= costGas && res.minerals < costMinerals && hasIdleProducer(world, type)) return false;
  }
  return false;
}

/** Hellions can fight as Hellbats once there is an Armory. */
const hellbats = (world: World): boolean => brain.currentDifficulty !== Difficulty.Easy && hasCompletedBuilding(world, brain.currentAIFaction, BuildingType.Armory);

const mostlyArmoured = (armoured: number, light: number): boolean => armoured > 300 && armoured > light;

/** What was seen of the enemy army lately, by what works against it, in money. */
function seenKinds(): { armoured: number; light: number; air: number } {
  let armoured = 0, light = 0, air = 0;
  for (const eid of brain.sightings.keys()) {
    if (isAir[eid] === 1) { if (unitType[eid] !== UnitType.Overlord) air += brain.sightedWorth[eid]; }
    else if (armorClass[eid] === ArmorClass.Armored) armoured += brain.sightedWorth[eid];
    else light += brain.sightedWorth[eid];
  }
  return { armoured, light, air };
}

/** The plan's army with an answer to what was seen: armour, small and quick things, or flyers. */
function terranShares(world: World): Share[] {
  const { army } = brain.plan.style;
  if (!level().answers) return [...army];
  const { armoured, light, air } = seenKinds();
  const shares: Share[] = [];
  for (const [type, share] of army) {
    if (type === UnitType.Viking && air < 200) continue;
    if (mostlyArmoured(armoured, light)) {
      if ((type === UnitType.Hellion && !hellbats(world)) || type === UnitType.WidowMine) { shares.push([type, share * 0.4]); continue; }
      if (type === UnitType.Marauder || type === UnitType.SiegeTank || type === UnitType.Cyclone) { shares.push([type, share * 1.35]); continue; }
    } else if (light > 300 && light > armoured * 1.5) {
      if (type === UnitType.Hellion || type === UnitType.WidowMine) { shares.push([type, share * 1.4]); continue; }
      if (type === UnitType.Marauder) { shares.push([type, share * 0.6]); continue; }
    }
    shares.push(type === UnitType.Thor && air > 600 ? [type, share + 0.15] : [type, share]);
  }
  return shares;
}

function hasIdleProducer(world: World, type: UnitType): boolean {
  const tech = UNIT_TECH[type];
  if (tech !== undefined && !hasCompletedBuilding(world, brain.currentAIFaction, tech)) return false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
    if (addonPending[eid] > 0 || adrift(eid) || !BUILDING_DEFS[buildingType[eid]]!.produces.includes(type) || (TECHLAB_UNITS.has(type) && addonType[eid] !== AddonType.TechLab)) continue;
    if (queuedCount(eid) < (addonType[eid] === AddonType.Reactor ? 2 : 1)) return true;
  }
  return false;
}

function countArmy(world: World, army: Set<number>): Map<UnitType, number> {
  const count = new Map<UnitType, number>();
  for (const eid of army) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;
    const type = unitType[eid] as UnitType;
    count.set(type, (count.get(type) ?? 0) + 1);
  }
  return count;
}

// ─────────────────────────────────────────
// Main system entry
// ─────────────────────────────────────────
/** How a structure comes into the world, for the add-ons. */
let raise: CreateBuilding | undefined;

export function aiSystem(
  world: World,
  dt: number,
  gameTime: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
  createBuilding?: CreateBuilding,
): void {
  raise = createBuilding;
  for (const mind of brains.values()) {
    brain = mind;
    brain.ordered.clear();
    watchSites(world, map);
    const res = resources[brain.currentAIFaction];
    if (res) for (const site of brain.sites) reserve(res, BUILDING_DEFS[site.type]!.costMinerals, BUILDING_DEFS[site.type]!.costGas);
    think(world, dt, gameTime, map, resources);
    keepWall(world, map, brain.currentAIFaction, gameTime, res?.minerals ?? 0);
    releaseMoney(res);
  }
}

function think(
  world: World,
  _dt: number,
  gameTime: number,
  map: MapData,
  resources: Record<number, PlayerResources>,
): void {
  brain.currentMap = map;
  brain.cachedResources = resources;
  brain.cachedGameTime = gameTime;
  const zerg = brain.currentAIFaction === Faction.Zerg;
  if (zerg && gameTime < level().wakesUp + brain.personality.timingOffset) return;

  brain.tickCounter++;
  if (brain.tickCounter < level().thinksEvery) return;
  brain.tickCounter = 0;

  const elapsed = gameTime - brain.lastDecisionTime;
  brain.lastDecisionTime = gameTime;
  if (elapsed <= 0) return;

  // ── Iteration 1: Refill APM budget ──
  refillAPM(elapsed);
  // Hands that are still busy with the last commands give no new ones
  if (brain.apmBudget < 0) return;

  pruneDeadUnits(world);
  claimNewUnits(world);
  lookAround(world, map);
  reckonEnemy(world, elapsed);

  brain.threat = strongestThreat(world);
  const due = armyDue(world, gameTime);
  const readiness = brain.currentDifficulty === Difficulty.Easy || due < 100 ? 1 : armyWorth(world, due) / due;
  // Bunkers, tanks and SCVs with tools let Terran get by with less
  brain.weak = brain.threat.force > 300 || readiness < (zerg ? 0.6 : 0.4);
  brain.readiness = readiness;
  brain.short = !zerg && brain.currentDifficulty !== Difficulty.Easy && readiness < 1;
  brain.strong = brain.currentDifficulty !== Difficulty.Easy && brain.threat.force < 300 && readiness >= 1;
  if (thinkOfGivingUp(world, resources, gameTime)) return;

  if (!zerg) executeBuildOrder(world, resources, gameTime, map);
  // Macro management (idle workers, supply, worker production, tech buildings)
  runMacroManagement(world, map, resources, gameTime);

  if (zerg) {
    // Injects and creep before the army gets to spend the action budget
    manageQueens(world, map);
    spreadCreep(world, map, gameTime);
  } else {
    runBunkers(world, map, resources, gameTime);
    runLiftOffs(world, map, gameTime);
    runRepairs(world, resources, gameTime);
  }
  runSpecialists(world, map, gameTime);

  if (zerg) {
    // Rebuild critical buildings if destroyed
    checkCriticalBuildings(world, map, resources);
    executeBuildOrder(world, resources, gameTime, map);
  }
  for (let i = 0; i < MAX_SPAWNS_PER_DECISION; i++) if (!(zerg ? hatchArmy(world, resources, gameTime) : trainTerranUnit(world, resources))) break;

  // Scouting (APM-gated)
  const { scoutPause, scouts, scoutsFrom } = level();
  if (gameTime > (zerg ? scoutsFrom : Math.max(150, scoutsFrom)) && gameTime - brain.lastScoutSendTime > (zerg ? scoutPause : scoutPause * 2) && brain.scoutEids.size < (zerg ? scouts : Math.min(1, scouts)) && spendAPM(APM_COST_SCOUT)) sendScout(world, gameTime);
  if (zerg) { flyScout(world, gameTime); postOverlords(world, map); }
  keepScouting(world);

  holdTowers(world, map, brain.armyEids);
  if (zerg || brain.plan.style.raiders) runRaiders(world, gameTime, brain.armyEids);
  commandArmy(world, map, gameTime, level().attackPause);
  if (!brain.isStaging && !brain.retreating && !brain.defending) gatherTroops(world, map, brain.armyEids);
  pressOn(world, brain.armyEids);
  if (!zerg) escort(world, map, brain.armyEids);

  if (brain.isAttacking || brain.defending || brain.isStaging) {
    runTacticalMicro(world, gameTime);
    runCombatAwareness(world);
  }
}

// ─────────────────────────────────────────
// Giving up
// ─────────────────────────────────────────

/** Whether a computer player has left the match. */
export const hasConceded = (owner: Faction): boolean => brains.get(owner)?.conceded === true;

/** Once the match has looked lost for this many seconds, the computer says "gg". Nobody gives up in the opening. */
const LOST_SECONDS = 10;
const CONCEDE_FROM = 180;

function thinkOfGivingUp(world: World, resources: Record<number, PlayerResources>, gameTime: number): boolean {
  if (brain.conceded) return true;
  const res = resources[brain.currentAIFaction];
  let halls = sitesOf(BuildingType.Hatchery) + sitesOf(BuildingType.CommandCenter);
  let own = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0) continue;
    own += fightingWorth(world, eid);
    if (isTownHall(buildingType[eid]) && hasComponents(world, eid, BUILDING)) halls++;
  }
  brain.mostHalls = Math.max(brain.mostHalls, halls);
  // Practice opponents without a base of their own do not judge a match
  if (!res || gameTime < CONCEDE_FROM || brain.mostHalls === 0) return false;
  unitsComing.fill(0);
  addUnitsInProduction(world, brain.currentAIFaction, unitsComing);
  for (let type = 0; type < unitsComing.length; type++) if (unitsComing[type] > 0 && UNIT_DEFS[type]!.damage > 0 && type !== UnitType.SCV && type !== UnitType.Drone) own += unitsComing[type] * fullPrice(type);
  let enemy = 0;
  for (const [eid, seen] of brain.sightings) if (gameTime - seen < 60) enemy += brain.sightedWorth[eid];
  // Money that waits for a structure is still money
  const minerals = res.minerals + brain.heldMinerals, bank = minerals + res.gas + brain.heldGas;
  const hallPrice = BUILDING_DEFS[brain.currentAIFaction === Faction.Zerg ? BuildingType.Hatchery : BuildingType.CommandCenter]!.costMinerals;
  const workers = countAIWorkers(world);
  const lost = isLost({ halls, mostHalls: brain.mostHalls, canWork: halls > 0 && (workers > 0 || minerals >= 50), canRebuild: minerals >= hallPrice && workers > 0, canTrain: canTrainSoldier(world, minerals), own, bank, enemy });
  if (!lost) brain.lostSince = 0;
  else if (brain.lostSince === 0) brain.lostSince = gameTime;
  // Whoever is left alone has won
  brain.conceded = lost && gameTime - brain.lostSince >= LOST_SECONDS && !hasConceded(brain.enemyFaction);
  return brain.conceded;
}

/** Something stands that can make a soldier, and there is money for the cheapest one. */
function canTrainSoldier(world: World, minerals: number): boolean {
  if (minerals < 50) return false;
  const zerg = brain.currentAIFaction === Faction.Zerg;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
    const type = buildingType[eid];
    if (zerg ? isHatchType(type) && hasCompletedBuilding(world, Faction.Zerg, BuildingType.SpawningPool) : type === BuildingType.Barracks || (minerals >= 100 && type === BuildingType.Factory) || (minerals >= 150 && type === BuildingType.Starport)) return true;
  }
  return false;
}

// ─────────────────────────────────────────
// The army: gather, march together, fight when it pays, go home when it does not
// ─────────────────────────────────────────
interface Threat { eid: number; force: number }
/** An enemy structure as it was when somebody last saw it. It may be gone by now, which only another look can tell. */
interface Remembered { type: BuildingType; generation: number; x: number; y: number; air: boolean }
interface LookOut { x: number; y: number; seen: number; likely: boolean }

/** The largest group of enemy soldiers near one of our structures. */
function strongestThreat(world: World): Threat {
  const eid = threatNearBase(world, DEFENSE_DETECTION_RANGE);
  return eid === 0 ? { eid: 0, force: 0 } : { eid, force: enemyForce(world, posX[eid], posY[eid], 11) };
}

/**
 * What the enemy army is probably worth. Nobody sees everything, so the guess grows like an ordinary army would,
 * drops with every soldier seen dying and is never below what was seen lately.
 */
function reckonEnemy(world: World, elapsed: number): void {
  let known = 0;
  for (const [eid, seen] of brain.sightings) {
    if (!entityExists(world, eid) || faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0) {
      // Nobody knows of a death that nobody saw
      if (brain.cachedGameTime - seen < 3) brain.enemyGuess -= brain.sightedWorth[eid];
      brain.sightings.delete(eid);
    } else if (brain.cachedGameTime - seen > REMEMBERED) brain.sightings.delete(eid);
    else known += brain.sightedWorth[eid];
  }
  const since = brain.cachedGameTime - 180;
  if (since > 0) brain.enemyGuess += elapsed * Math.min(28, 6 + since / 18) * level().enemyPace;
  // Whoever stands in the enemy's base sees what there is to see
  if (brain.isAttacking && brain.inside && brain.enemyGuess > known) brain.enemyGuess -= (brain.enemyGuess - known) * Math.min(1, elapsed * 0.05);
  brain.enemyKnown = known;
  brain.enemyGuess = Math.min(MOST_ENEMY, Math.max(known, brain.enemyGuess));
}
/** About what an army of 140 supply costs. */
const MOST_ENEMY = 9000;
/** Seconds after which a sighting says nothing any more. */
const REMEMBERED = 150;

function worthOf(world: World, units: Iterable<number>): number {
  let worth = 0;
  for (const eid of units) worth += fightingWorth(world, eid);
  return worth;
}

function centreOf(units: number[]): { x: number; y: number } {
  let x = 0, y = 0;
  for (const eid of units) { x += posX[eid]; y += posY[eid]; }
  return { x: x / units.length, y: y / units.length };
}

/** The enemy soldier or gun closest to a point, or 0. Armed structures only count when nobody stands closer. */
function closestFighter(world: World, x: number, y: number, tiles: number): number {
  let best = 0;
  let distance = (tiles * TILE_SIZE) ** 2;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0) continue;
    const d = (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2;
    if (d < distance && known(eid) && !hidden(eid) && fightingWorth(world, eid) > 0) { distance = d; best = eid; }
  }
  return best;
}

/** Enemy soldiers and guns around a point, as money: those in sight, and with `memory` also those seen there within so many seconds. */
function enemyForce(world: World, x: number, y: number, tiles: number, memory = 0): number {
  const reach = (tiles * TILE_SIZE) ** 2;
  let force = 0;
  for (const [eid, seen] of brain.sightings) {
    const age = brain.cachedGameTime - seen;
    if (age > Math.max(1, memory) && !brain.knownStructures.has(eid)) continue;
    if ((brain.seenX[eid] - x) ** 2 + (brain.seenY[eid] - y) ** 2 <= reach) force += age < 1 ? fightingWorth(world, eid) : brain.sightedWorth[eid];
  }
  return force;
}

interface Fight { x: number; y: number; ground: boolean; air: boolean }

/** What a unit can shoot at around a point. Whoever is cloaked and not detected does not count. */
function fightAt(world: World, x: number, y: number): Fight {
  const fight: Fight = { x, y, ground: false, air: false };
  for (let eid = 1; eid < world.nextEid && !(fight.ground && fight.air); eid++) {
    if (faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0 || (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2 > (13 * TILE_SIZE) ** 2) continue;
    if (!known(eid) || hidden(eid) || fightingWorth(world, eid) <= 0) continue;
    if (isAir[eid] === 1) fight.air = true; else fight.ground = true;
  }
  return fight;
}

/** Zerglings under a flock of Banshees have nothing to do there. Those without a weapon stay with the pack. */
const canJoin = (eid: number, { ground, air }: Fight): boolean =>
  atkDamage[eid] <= 0 || (ground && canTargetGround[eid] === 1) || (air && canTargetAir[eid] === 1);

/** Sent to the fight that is going on, and of use there. */
function inFight(eid: number): boolean {
  const goal = brain.goals.get(eid);
  return brain.fight !== null && goal !== undefined && canJoin(eid, brain.fight) && Math.hypot(goal.x - brain.fight.x, goal.y - brain.fight.y) <= 4 * TILE_SIZE;
}

const resting = (eid: number): boolean => brain.cachedGameTime < brain.restUntil[eid];

/** Where to fight now. It stays the same for a few seconds, or the pack would run to and fro after whoever moves. */
function focusOf(world: World, x: number, y: number): { x: number; y: number } | null {
  if (focusHolds(world) && Math.hypot(brain.focus.x - x, brain.focus.y - y) < 20 * TILE_SIZE) return brain.focus;
  const eid = closestFighter(world, x, y, 14);
  if (eid === 0) return null;
  // What was fought over elsewhere does not matter here
  if (Math.hypot(brain.focus.x - x, brain.focus.y - y) >= 20 * TILE_SIZE) brain.focusUntil = 0;
  return stickTo(world, eid);
}

/** The point with most of the party around it. The centre of a party on the march is often a place where nobody is. */
function bodyOf(world: World, party: readonly number[]): { x: number; y: number } {
  let best = party[0], most = -1;
  for (const eid of party) {
    let worth = 0;
    for (const other of party) if ((posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 < BODY) worth += fightingWorth(world, other);
    if (worth > most) { most = worth; best = eid; }
  }
  return { x: posX[best], y: posY[best] };
}
const BODY = (9 * TILE_SIZE) ** 2;

/** What of a party can take part in a fight at one point within a few seconds, counted from there and from where most of it is. */
function readyFor(world: World, party: readonly number[], body: { x: number; y: number }, fight: { x: number; y: number }): number {
  let worth = 0;
  for (const eid of party) if (Math.hypot(posX[eid] - fight.x, posY[eid] - fight.y) < 14 * TILE_SIZE || Math.hypot(posX[eid] - body.x, posY[eid] - body.y) < 14 * TILE_SIZE) worth += fightingWorth(world, eid);
  return worth;
}

const focusHolds = (world: World): boolean =>
  brain.cachedGameTime < brain.focusUntil && enemyForce(world, brain.focus.x, brain.focus.y, 6) > 0;

/** Fight where this enemy is, unless the pack has only just been sent somewhere else that still has enemies. */
function stickTo(world: World, eid: number): { x: number; y: number } {
  if (focusHolds(world)) return brain.focus;
  brain.focus = { x: posX[eid], y: posY[eid] };
  brain.focusUntil = brain.cachedGameTime + 4;
  return brain.focus;
}

/** Tiles from the enemy at which the first to arrive wait for the rest. */
const STANDOFF = 11;
/** A pack counts as together when this share of it arrives within this many seconds. */
const TOGETHER_SHARE = 0.7;
const TOGETHER_SECONDS = 1.5;
const HOLD_PAUSE = 8;

/**
 * Hold back whoever would arrive alone: Zerglings outrun the rest, and a pack that comes in drips dies in drips.
 * Banelings go in first, so that their blast meets the enemy still standing close. Returns who may go.
 */
function arriveTogether(world: World, units: number[], x: number, y: number): number[] {
  if (brain.currentDifficulty === Difficulty.Easy || units.length < 6) return units;
  const timed = units.map((eid) => {
    const distance = Math.hypot(posX[eid] - x, posY[eid] - y) / TILE_SIZE;
    return { eid, distance, worth: fightingWorth(world, eid), late: Math.max(0, distance - STANDOFF) * TILE_SIZE / Math.max(1, moveSpeed[eid]) };
  }).sort((a, b) => a.late - b.late);
  const total = timed.reduce((sum, { worth }) => sum + worth, 0);
  let sum = 0, late = 0, fighting = 0, lead = Infinity, blasts = 0;
  for (const unit of timed) {
    if (sum < total * TOGETHER_SHARE) late = unit.late;
    sum += unit.worth;
    if (targetEntity[unit.eid] > 0 || unit.distance < STANDOFF - 3) fighting += unit.worth;
    if (unitType[unit.eid] === UnitType.Baneling) { blasts++; lead = Math.min(lead, unit.distance); }
  }
  // Too late to wait, or whoever is missing is too far away
  if (fighting > total * 0.3 || late > 12) return units;
  const apart = late > TOGETHER_SECONDS;
  const wait: number[] = [];
  const go: number[] = [];
  for (const { eid, distance, late: own } of timed) {
    const early = apart ? own < late - TOGETHER_SECONDS : blasts >= 4 && unitType[eid] !== UnitType.Baneling && lead > distance - 0.5;
    if (!early || brain.cachedGameTime < brain.holdAfter[eid] || distance < STANDOFF - 3 || distance > STANDOFF + 6 || targetEntity[eid] > 0) go.push(eid);
    else if (!brain.held.has(eid)) wait.push(eid);
  }
  for (const eid of wait) { brain.goals.delete(eid); brain.held.add(eid); }
  order(world, CommandType.Stop, wait);
  return go;
}

/** Send everybody who can do something there, is not fighting yet, and is not already on the way. */
function closeIn(world: World, units: number[], x: number, y: number): void {
  const fight = brain.fight = fightAt(world, x, y);
  const going = arriveTogether(world, units.filter((eid) => unitType[eid] !== UnitType.Medivac && !resting(eid) && canJoin(eid, fight)), x, y);
  for (const eid of going) if (brain.held.delete(eid)) brain.holdAfter[eid] = brain.cachedGameTime + HOLD_PAUSE;
  march(world, going.filter((eid) => {
    if (targetEntity[eid] > 0 || brain.ordered.has(eid)) return false;
    const goal = brain.goals.get(eid);
    return !goal || Math.hypot(goal.x - x, goal.y - y) > 4 * TILE_SIZE || (idle(world, eid) && Math.hypot(posX[eid] - x, posY[eid] - y) > 4 * TILE_SIZE);
  }), x, y);
}

/** Price of the army the next attack should have, before counting the enemy. */
function attackWorth(): number {
  const [first, growth] = level().attackWorth;
  return (first * (brain.plan.opening.haste ?? 1) + brain.waveCount * growth) * brain.plan.style.patience * brain.personality.aggressionMult;
}
/** How much stronger than the known enemy the swarm wants to be; it loses ground against bunkers and tanks. */
const EDGE = 1.35;
/** Below this share of the enemy's force nearby, a march turns back and a running fight is broken off. */
const TURN_BACK = 0.9;
const BREAK_OFF = 0.45;
/** With no room for more troops, a costly fight is better than none: the money for the next army is there. */
const BREAK_OFF_FULL = 0.25;
const FULL = 185;
/** Seconds into the match from which waiting for a better moment counts as waiting. */
const FIRST_ATTACK = 420;
/** Tiles per hop on the way to the enemy, so that slow units keep up. */
const HOP = 15;
const HOP_SECONDS = 16;

function commandArmy(world: World, map: MapData, gameTime: number, pause: number): void {
  const army = living(world, brain.armyEids);
  brain.fight = null;
  if (army.length === 0) { brain.isStaging = brain.isAttacking = brain.retreating = brain.defending = brain.sweeping = false; return; }
  const worth = worthOf(world, army);
  const at = centreOf(army);
  const away = brain.isAttacking || brain.isStaging;
  for (const eid of brain.held) if (!brain.armyEids.has(eid) && !brain.queenEids.has(eid)) brain.held.delete(eid);

  // Home first, unless the army is out and what came is a small raid
  const { eid: intruder, force } = brain.threat;
  brain.defending = intruder > 0 && (!away || force > Math.max(400, worth * 0.3));
  if (brain.defending) {
    if (away) { brain.isAttacking = brain.isStaging = false; brain.attackEndTime = gameTime; brain.focusUntil = 0; }
    brain.retreating = brain.sweeping = false;
    const { x, y } = stickTo(world, intruder);
    army.sort((a, b) => Math.hypot(posX[a] - x, posY[a] - y) - Math.hypot(posX[b] - x, posY[b] - y));
    // As many as it takes with room to spare; the rest keeps its place
    let sent = 0;
    const squad = army.filter((eid) => { if (sent > force * 2.5 + 200) return false; sent += fightingWorth(world, eid); return true; });
    const queens = living(world, brain.queenEids).filter((eid) => Math.hypot(posX[eid] - x, posY[eid] - y) < 16 * TILE_SIZE);
    brain.standing = sent + worthOf(world, queens) + gunsNear(world, x, y) >= force * (brain.standing ? 0.4 : 0.6);
    if (brain.standing || Math.hypot(at.x - x, at.y - y) < 9 * TILE_SIZE) closeIn(world, squad.concat(queens), x, y);
    else gatherBehind(world, squad, x, y);
    return;
  }

  brain.standing = false;
  if (!away) brain.held.clear();
  if (brain.retreating) {
    const back = army.filter((eid) => Math.hypot(posX[eid] - brain.regroupX, posY[eid] - brain.regroupY) < 10 * TILE_SIZE).length;
    if (gameTime > brain.lastRetreatTime + 4 && (back >= army.length * 0.7 || gameTime > brain.lastRetreatTime + RETREAT_SECONDS)) {
      brain.retreating = false;
      brain.attackEndTime = gameTime;
    }
    return;
  }

  if (sweep(world, army, worth, gameTime)) return;
  const target = findAttackTarget();
  const full = (brain.cachedResources?.[brain.currentAIFaction]?.supplyUsed ?? 0) >= FULL;
  if (away) {
    // Only those who set out: troops hatched meanwhile are still at home
    const party = army.filter((eid) => brain.goals.has(eid) || brain.held.has(eid));
    if (party.length === 0) { brain.isAttacking = brain.isStaging = false; brain.attackEndTime = gameTime; return; }
    const lead = bodyOf(world, party);
    brain.inside = amongEnemies(lead.x, lead.y);
    const seen = focusOf(world, lead.x, lead.y);
    if (seen && brain.currentDifficulty !== Difficulty.Easy) {
      const theirs = enemyForce(world, seen.x, seen.y, 13);
      // Tanks have the time to dig in before it comes to blows; on the run they die
      const ours = readyFor(world, party, lead, seen) + tanksOf(party, SiegeMode.Mobile) * TANK_DUG_IN;
      const share = brain.isAttacking ? (full ? BREAK_OFF_FULL : BREAK_OFF) : full ? BREAK_OFF : TURN_BACK;
      if (gameTime < brain.closingUp) { if (ours < theirs) return; brain.closingUp = 0; }
      if (theirs > 150 && ours < theirs * share) {
        // Strung out rather than beaten: whoever is ahead falls back on the rest, once
        if (gameTime > brain.nextClosingUp && worthOf(world, party) > theirs) closeUp(world, party, lead, gameTime); else pullOut(world, map, party, gameTime);
        return;
      }
      // The whole pack joins in, not just those that were shot at
      if (theirs > 150) closeIn(world, party, seen.x, seen.y);
      if (brain.isStaging) { brain.isStaging = false; brain.isAttacking = true; }
    } else if (brain.isStaging) {
      const there = party.filter((eid) => Math.hypot(posX[eid] - brain.stagingX, posY[eid] - brain.stagingY) < 6 * TILE_SIZE).length;
      if (there >= party.length * 0.75 || gameTime - brain.stagingStartTime > HOP_SECONDS) hop(world, map, party, target, gameTime);
    }
    // Nobody left to wait for a fight with
    if (brain.fight === null && brain.held.size > 0) {
      const goal = brain.isStaging ? { x: brain.stagingX, y: brain.stagingY } : target;
      march(world, army.filter((eid) => brain.held.has(eid) && !brain.ordered.has(eid)), goal.x, goal.y);
      brain.held.clear();
    }
    // Reinforcements leave together, and only for a fight that is going on
    const fresh = army.filter((eid) => !party.includes(eid) && !resting(eid));
    if (brain.isAttacking && worthOf(world, fresh) > Math.max(500, worthOf(world, party) * 0.4)) march(world, fresh, target.x, target.y);
    return;
  }

  if (gameTime < level().attacksFrom) return;
  const rested = full || brain.attackEndTime === 0 || gameTime - brain.attackEndTime > pause;
  if (!rested && !brain.shouldAttackWhenReady) return;
  // Sure of itself at first, the swarm gets restless when it has waited for long
  const waited = gameTime - Math.max(brain.attackEndTime, FIRST_ATTACK);
  const edge = Math.max(0.7, EDGE - Math.max(0, waited - 60) / 240);
  // Dug in at home the tanks are worth more than on the way
  const onTheMove = worth - tanksOf(army, SiegeMode.Sieged) * TANK_DUG_IN;
  // A planned timing attack goes as soon as its troops are there, whatever waits for them
  if (brain.shouldAttackWhenReady ? worth < (brain.plan.opening.strike ?? 250) : !full && (onTheMove < attackWorth() || onTheMove < brain.enemyGuess * edge)) return;
  if (!spendAPM(APM_COST_ATTACK_DECISION)) return;
  brain.shouldAttackWhenReady = false;
  brain.waveCount++;
  hop(world, map, army, target, gameTime);
}
const RETREAT_SECONDS = 25;
/** What digging in adds to a tank, as in `fightingWorth`. */
const TANK_DUG_IN = fullPrice(UnitType.SiegeTank) * 0.5;

const tanksOf = (units: readonly number[], mode: SiegeMode): number => units.reduce((count, eid) => count + (unitType[eid] === UnitType.SiegeTank && siegeMode[eid] === mode ? 1 : 0), 0);

/** Price of an army from which on it may count as a sure win, and how many times what the enemy may have it must be. */
const SWEEP_WORTH = 2500;
const SWEEP_EDGE = 3;
/** Each party is worth this much at least. */
const PARTY_WORTH = 1500;
const MOST_PARTIES = 4;

/**
 * An army several times as strong as what the enemy can still have does not wait, regroup or run after single
 * soldiers together: it splits up and goes for several places at once. False while there is still a fight to win.
 */
function sweep(world: World, army: readonly number[], worth: number, gameTime: number): boolean {
  if (brain.currentDifficulty === Difficulty.Easy) return false;
  const was = brain.sweeping;
  brain.sweeping = was ? worth >= SWEEP_WORTH / 2 && worth > brain.enemyKnown * 1.5 : worth >= SWEEP_WORTH && worth > brain.enemyGuess * SWEEP_EDGE;
  if (!brain.sweeping) return false;
  if (!was) { brain.waveCount++; brain.nextSweep = 0; brain.focusUntil = 0; }
  brain.isAttacking = true;
  brain.isStaging = brain.shouldAttackWhenReady = false;
  brain.held.clear();
  if (gameTime < brain.nextSweep) return true;
  brain.nextSweep = gameTime + 2;
  const at = centreOf(army as number[]);
  brain.inside = amongEnemies(at.x, at.y);
  const able = army.filter((eid) => unitType[eid] !== UnitType.Medivac && !resting(eid) && !brain.ordered.has(eid));
  const places = placesLeft(world, able, at.x, at.y, Math.max(1, Math.min(MOST_PARTIES, Math.floor(worth / PARTY_WORTH))));
  if (places.length === 0) return true;
  const share = worth / places.length;
  const parties = places.map((): number[] => []);
  const strength = places.map(() => 0);
  const join = (eid: number, i: number): void => { parties[i].push(eid); strength[i] += fightingWorth(world, eid); };
  const free: number[] = [];
  for (const eid of able) {
    const goal = brain.goals.get(eid);
    const i = goal ? places.findIndex(({ x, y }) => Math.hypot(goal.x - x, goal.y - y) < ONE_PLACE) : -1;
    if (i < 0) free.push(eid); else join(eid, i);
  }
  const news = places.map((): number[] => []);
  // Whoever has nothing to do goes where few are, rather to a close place than to a distant one
  for (const eid of free) {
    let best = 0, least = Infinity;
    places.forEach(({ x, y }, i) => { const need = strength[i] / share + Math.hypot(posX[eid] - x, posY[eid] - y) / (60 * TILE_SIZE); if (need < least) { least = need; best = i; } });
    join(eid, best);
    news[best].push(eid);
  }
  // A place nobody goes for gets half of the largest party
  places.forEach(({ x, y }, i) => {
    if (strength[i] > 0) return;
    const from = strength.indexOf(Math.max(...strength));
    if (strength[from] < 2 * PARTY_WORTH) return;
    const half = strength[from] / 2;
    parties[from].sort((a, b) => Math.hypot(posX[a] - x, posY[a] - y) - Math.hypot(posX[b] - x, posY[b] - y));
    while (strength[i] < half && parties[from].length > 1) {
      const eid = parties[from].shift()!;
      strength[from] -= fightingWorth(world, eid);
      news[from] = news[from].filter((other) => other !== eid);
      join(eid, i);
      news[i].push(eid);
    }
  });
  places.forEach(({ x, y }, i) => { march(world, news[i], x, y); });
  return true;
}

const amongEnemies = (x: number, y: number): boolean => {
  for (const at of brain.knownStructures.values()) if (Math.hypot(at.x - x, at.y - y) < 9 * TILE_SIZE) return true;
  return false;
};

/** Our armed structures around a point. */
function gunsNear(world: World, x: number, y: number): number {
  let worth = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && hasComponents(world, eid, BUILDING) && Math.hypot(posX[eid] - x, posY[eid] - y) < 9 * TILE_SIZE) worth += fightingWorth(world, eid);
  }
  return worth;
}

/** The next leg of the march, or the attack itself once the target is close. */
function hop(world: World, map: MapData, party: number[], target: { x: number; y: number }, gameTime: number): void {
  const at = centreOf(party);
  if (Math.hypot(target.x - at.x, target.y - at.y) < (HOP + 6) * TILE_SIZE) {
    brain.isStaging = false;
    brain.isAttacking = true;
    march(world, party, target.x, target.y);
    return;
  }
  const next = pointOnWay(map, at, target, HOP);
  brain.isStaging = true;
  brain.stagingStartTime = gameTime;
  brain.stagingX = next.x;
  brain.stagingY = next.y;
  march(world, party, next.x, next.y);
}

function closeUp(world: World, party: number[], at: { x: number; y: number }, gameTime: number): void {
  brain.closingUp = gameTime + CLOSE_UP_SECONDS;
  brain.nextClosingUp = gameTime + 3 * CLOSE_UP_SECONDS;
  brain.held.clear();
  const [ahead, behind]: [number[], number[]] = [[], []];
  for (const eid of party) if (Math.hypot(posX[eid] - at.x, posY[eid] - at.y) > 4 * TILE_SIZE) (targetEntity[eid] > 0 ? ahead : behind).push(eid);
  march(world, behind, at.x, at.y);
  moveTo(world, ahead, at.x, at.y);
  for (const eid of ahead) brain.goals.set(eid, { x: at.x, y: at.y });
}
const CLOSE_UP_SECONDS = 10;

function pullOut(world: World, map: MapData, party: number[], gameTime: number): void {
  brain.isAttacking = brain.isStaging = false;
  brain.retreating = true;
  brain.held.clear();
  brain.lastRetreatTime = gameTime;
  brain.closingUp = 0;
  const home = rallyPoint(world, map);
  brain.regroupX = home.x;
  brain.regroupY = home.y;
  // Banelings already in the enemy's face are worth more there
  moveTo(world, party.filter((eid) => unitType[eid] !== UnitType.Baneling || targetEntity[eid] <= 0), home.x, home.y);
}

/** Too weak to win: wait for more at a Bunker nearby or at the base furthest from the enemy instead of dying one by one. */
function gatherBehind(world: World, units: number[], x: number, y: number): void {
  let spotAt = 0;
  let best = 0;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete || adrift(eid)) continue;
    const armed = fightingWorth(world, eid) > 0;
    if (!armed && !isTownHall(buildingType[eid])) continue;
    const distance = Math.hypot(posX[eid] - x, posY[eid] - y);
    if (distance >= 45 * TILE_SIZE || distance < (armed ? 10 : 14) * TILE_SIZE) continue;
    const value = armed ? 90 * TILE_SIZE - distance : distance;
    if (value > best) { best = value; spotAt = eid; }
  }
  if (spotAt === 0) { closeIn(world, units, x, y); return; }
  const away = Math.hypot(posX[spotAt] - x, posY[spotAt] - y);
  const step = (fightingWorth(world, spotAt) > 0 ? -3 : 5) * TILE_SIZE / away;
  const spot = { x: posX[spotAt] + (x - posX[spotAt]) * step, y: posY[spotAt] + (y - posY[spotAt]) * step };
  moveTo(world, units.filter((eid) => !brain.ordered.has(eid) && Math.hypot(posX[eid] - spot.x, posY[eid] - spot.y) > 6 * TILE_SIZE && movePathIndex[eid] < 0), spot.x, spot.y);
}

/** Now and then a small party slips past the armies into a mineral line. */
function runRaiders(world: World, gameTime: number, troops: Set<number>): void {
  const raiders = living(world, brain.harassEids);
  if (raiders.length > 0) {
    // Raiders are for workers: from soldiers who would beat them they run, and join the army again
    const { x, y } = centreOf(raiders);
    let guards = 0;
    for (const eid of brain.sightings.keys()) if (known(eid) && Math.hypot(posX[eid] - x, posY[eid] - y) < 9 * TILE_SIZE && canTargetAir[eid] + canTargetGround[eid] > 0 && (isAir[raiders[0]] === 1 ? canTargetAir : canTargetGround)[eid] === 1) guards += brain.sightedWorth[eid];
    if (brain.currentDifficulty >= Difficulty.Normal && guards > worthOf(world, raiders) * RUN_FROM) {
      for (const eid of raiders) { brain.harassEids.delete(eid); troops.add(eid); }
      brain.lastHarassTime = gameTime;
      const home = brain.rallyBase > 0 ? brain.rally : tileToWorld(brain.aiBaseTile.col, brain.aiBaseTile.row);
      moveTo(world, raiders, home.x, home.y);
      return;
    }
    // Whoever finds nobody left goes for the next workers
    const lost = raiders.filter((eid) => idle(world, eid));
    if (lost.length > 0) { const at = findHarassTarget(world, rng.next() < 0.5); const goal = tileToWorld(at.col, at.row); march(world, lost, goal.x, goal.y); }
    return;
  }
  if (brain.currentDifficulty === Difficulty.Easy || brain.threat.eid > 0 || gameTime - brain.lastHarassTime < level().raidPause * brain.personality.aggressionMult) return;
  const [kind, size] = brain.plan.style.raiders ?? USUAL_RAIDERS;
  const army = living(world, troops);
  let party = army.filter((eid) => unitType[eid] === kind && targetEntity[eid] <= 0);
  let count = size;
  // Until the plan's own raiders are there, Zerglings do it
  if (party.length < size && brain.currentAIFaction === Faction.Zerg) { party = army.filter((eid) => unitType[eid] === UnitType.Zergling && targetEntity[eid] <= 0); count = USUAL_RAIDERS[1]; }
  if (party.length < count || (kind === unitType[party[0]] && kind !== UnitType.Zergling ? false : army.length < count * 2.5)) return;
  brain.lastHarassTime = gameTime;
  party = party.slice(0, count);
  for (const eid of party) { troops.delete(eid); brain.harassEids.add(eid); }
  const at = findHarassTarget(world, true);
  const goal = tileToWorld(at.col, at.row);
  march(world, party, goal.x, goal.y);
}
/** How much more than themselves raiders put up with near them. */
const RUN_FROM = 1.2;
const USUAL_RAIDERS: readonly [UnitType, number] = [UnitType.Zergling, 6];

// ─────────────────────────────────────────
// What to hatch
// ─────────────────────────────────────────

/** Shares of the army's price, by the best tech that stands. */
function wantedShares(world: World): Share[] {
  const has = (type: BuildingType): boolean => hasCompletedBuilding(world, brain.currentAIFaction, type);
  if (brain.activeComposition) return brain.activeComposition.units.map((entry) => [entry.type, entry.ratio] as const).filter(([type]) => UNIT_TECH[type] === undefined || has(UNIT_TECH[type]!));
  let light = 0, heavy = 0, air = 0;
  if (level().answers) for (const eid of brain.sightings.keys()) {
    const worth = brain.sightedWorth[eid];
    if (isAir[eid] === 1 && unitType[eid] !== UnitType.Medivac) air += worth;
    else if (unitType[eid] === UnitType.Marine) light += worth;
    else if (atkDamage[eid] > 0) heavy += worth;
  }
  // A plan's Corruptors are there to become Brood Lords
  const shares = brain.plan.style.army.filter(([type]) => has(type === UnitType.Corruptor ? BuildingType.GreaterSpire : UNIT_TECH[type]!)).map(([type, share]): Share => {
    if (type === UnitType.Hydralisk && air > 400) return [type, share + 0.15];
    if (type === UnitType.Ravager && heavy > 400) return [type, share + 0.05];
    // Banelings are for Marines, and roll past everything else
    if (type === UnitType.Baneling && light < heavy) return [type, share * 0.3];
    return [type, share];
  });
  // Every plan answers what it sees
  if (light > 400 && light > heavy && has(BuildingType.BanelingNest) && !shares.some(([type]) => type === UnitType.Baneling)) shares.push([UnitType.Baneling, 0.1]);
  if (air > 1500 && has(BuildingType.Spire)) shares.push([UnitType.Corruptor, 0.2]);
  return shares;
}

/** Until then Queens keep the bases safe and every larva becomes a Drone. */
const ARMY_FROM = 230;

/** Price of the army that should stand by now: more as time goes on, and enough for what was seen. */
function armyDue(world: World, gameTime: number): number {
  if (brain.currentDifficulty === Difficulty.Easy) return Infinity;
  // Many Barracks early on, or some and no second base, mean that an attack is coming before the usual army would stand
  const barracks = brain.knownBarracks.size + (hallsKnown() < 2 ? 1 : 0);
  const rush = barracks >= 3 && gameTime > 110 && gameTime < 360 ? (Math.min(gameTime, 300) - 110) * barracks * 2.6 : 0;
  const pace = level().armyPace;
  // A few soldiers in front of their own base are nobody's business yet; more of them are coming over
  const seen = gameTime > ARMY_FROM ? brain.enemyKnown : gameTime > 140 ? brain.enemyKnown * 1.3 - 200 : 0;
  return Math.max(Math.max(0, gameTime - ARMY_FROM) * pace, seen, brain.threat.force * 1.5, rush);
}

/** Queens hold a base but are slow off the creep: they stand in for half of the army that is due at most. */
function armyWorth(world: World, due: number): number {
  let worth = worthOf(world, brain.armyEids) + Math.min(worthOf(world, brain.queenEids), due * 0.5);
  unitsComing.fill(0);
  addUnitsInProduction(world, brain.currentAIFaction, unitsComing);
  for (const [type, price] of ARMY_PRICES) worth += unitsComing[type] * price;
  return worth;
}
const ARMY_PRICES: ReadonlyArray<readonly [UnitType, number]> = [UnitType.Zergling, UnitType.Roach, UnitType.Hydralisk, UnitType.Ultralisk, UnitType.Corruptor, UnitType.Mutalisk]
  .map((type) => [type, fullPrice(type)] as const);

/** Hatch or morph the unit the army lacks most. False once nothing more should be bought in this decision. */
function hatchArmy(world: World, resources: Record<number, PlayerResources>, gameTime: number): boolean {
  if (brain.savingForBase || brain.savingForTech || world.nextEid >= MAX_LIVE_ENTITIES - 50) return false;
  const res = resources[brain.currentAIFaction];
  if (!res) return false;
  // Drones first while it is safe; money that they cannot use still becomes troops
  if (brain.dronesWanted && res.minerals < 300) {
    const due = armyDue(world, gameTime);
    if (armyWorth(world, due) >= due) return false;
  }

  const have = new Map<number, number>();
  let total = 0;
  for (const eid of brain.armyEids) {
    const worth = fightingWorth(world, eid);
    have.set(unitType[eid], (have.get(unitType[eid]) ?? 0) + worth);
    total += worth;
  }
  unitsComing.fill(0);
  addUnitsInProduction(world, brain.currentAIFaction, unitsComing);
  for (const [type, price] of ARMY_PRICES) { have.set(type, (have.get(type) ?? 0) + unitsComing[type] * price); total += unitsComing[type] * price; }
  const shares = wantedShares(world);
  const sum = shares.reduce((all, [, share]) => all + share, 0);
  const lack = ([type, share]: Share): number => share / sum - (have.get(type) ?? 0) / Math.max(200, total);
  shares.sort((a, b) => lack(b) - lack(a));
  const pressed = brain.threat.eid > 0;
  for (const [type] of shares) {
    if (aiQueueUnit(world, type, resources)) return true;
    const price = productionOrder(type);
    // Short of minerals only: wait for them rather than spend them on something worse
    if (!pressed && res.gas >= price.gas && res.minerals < price.minerals) return false;
  }
  return false;
}

/** Enemies seen lately that can hurt workers. */
const dangers: number[] = [];
/** Ways looked at during this decision, by rough start and by base. */
const waysChecked = new Map<number, boolean>();

function noteDangers(world: World, gameTime: number): void {
  dangers.length = 0;
  waysChecked.clear();
  for (const [eid, seen] of brain.sightings) if (gameTime - seen < 12 && canTargetGround[eid] === 1 && fightingWorth(world, eid) > 0) dangers.push(eid);
}

function dangerAt(world: World, x: number, y: number): number {
  let danger = 0;
  for (const eid of dangers) if ((brain.seenX[eid] - x) ** 2 + (brain.seenY[eid] - y) ** 2 < (8 * TILE_SIZE) ** 2) danger += brain.sightedWorth[eid];
  return danger;
}

/** Whether workers can walk to a base without running into more of the enemy than there is where they are. */
function wayIsSafe(world: World, map: MapData, x: number, y: number, hall: number): boolean {
  if (dangers.length === 0) return true;
  const from = worldToTile(x, y);
  const key = ((from.row >> 2) * map.cols + (from.col >> 2)) * 16384 + hall;
  const known = waysChecked.get(key);
  if (known !== undefined) return known;
  const bearable = dangerAt(world, x, y) + 60;
  const to = worldToTile(posX[hall], posY[hall]);
  let safe = true;
  let fromX = x, fromY = y;
  for (const [col, row] of findPath(map, from.col, from.row, to.col, to.row)) {
    const at = tileToWorld(col, row);
    const steps = Math.ceil(Math.hypot(at.x - fromX, at.y - fromY) / (4 * TILE_SIZE));
    for (let i = 1; i <= steps && safe; i++) safe = dangerAt(world, fromX + (at.x - fromX) * i / steps, fromY + (at.y - fromY) * i / steps) <= bearable;
    if (!safe) break;
    fromX = at.x;
    fromY = at.y;
  }
  waysChecked.set(key, safe);
  return safe;
}

/** A corner near the base the enemy is furthest from, for workers with nowhere better to go. */
function hidingPlace(world: World, map: MapData, x: number, y: number): { x: number; y: number } {
  let best = { x, y };
  let least = dangerAt(world, x, y);
  let furthest = 0;
  for (let i = 0; i < 12; i++) {
    const at = { x: x + Math.cos(i * Math.PI / 6) * 13 * TILE_SIZE, y: y + Math.sin(i * Math.PI / 6) * 13 * TILE_SIZE };
    const tile = worldToTile(at.x, at.y);
    if (tile.col < 1 || tile.row < 1 || tile.col >= map.cols - 1 || tile.row >= map.rows - 1 || map.walkable[tile.row * map.cols + tile.col] !== 1) continue;
    const danger = dangerAt(world, at.x, at.y);
    let distance = Infinity;
    for (const eid of dangers) distance = Math.min(distance, Math.hypot(brain.seenX[eid] - at.x, brain.seenY[eid] - at.y));
    if (danger < least || (danger === least && distance > furthest)) { best = at; least = danger; furthest = distance; }
  }
  return best;
}

/**
 * Workers of a base that is being overrun go to another one, if the way there is clear, or out of
 * sight until it is over. Fighters nearby that can hold their own let the work go on.
 */
function saveWorkers(world: World, gameTime: number, map: MapData): void {
  noteDangers(world, gameTime);
  const halls: number[] = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !isTownHall(buildingType[eid]) || buildState[eid] !== BuildState.Complete || adrift(eid)) continue;
    halls.push(eid);
    // Once left, a base stays empty until the enemy is well away from it
    const left = brain.unsafe.has(eid);
    const danger = enemyForce(world, posX[eid], posY[eid], left ? 15 : 10);
    if (danger > (left ? 150 : 250) && danger > forceNear(world, brain.currentAIFaction, posX[eid], posY[eid], 12) * 0.8) brain.unsafe.set(eid, gameTime + 6);
  }
  for (const [hall, until] of brain.unsafe) if (gameTime > until || hpCurrent[hall] <= 0) brain.unsafe.delete(hall);
  if (brain.currentDifficulty !== Difficulty.Easy) callToArms(world, halls);
  if (dangers.length === 0) return;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || brain.militia.has(eid) || brain.repairs.has(eid)) continue;
    if (commandMode[eid] === CommandMode.Build || brain.ordered.has(eid) || workerState[eid] === WorkerState.Idle) continue;
    const hall = halls.find((at) => Math.hypot(workerBaseX[eid] - posX[at], workerBaseY[eid] - posY[at]) < TILE_SIZE) ?? 0;
    const travelling = hall === 0 || Math.hypot(posX[eid] - posX[hall], posY[eid] - posY[hall]) > 13 * TILE_SIZE;
    if (hall > 0 && !brain.unsafe.has(hall) && (!travelling || wayIsSafe(world, map, posX[eid], posY[eid], hall))) continue;
    findRefuge(world, map, eid, halls);
  }
}

/** Workers join the fight for their base when the soldiers there cannot win it alone but together they can. */
function callToArms(world: World, halls: readonly number[]): void {
  let post = 0, force = 0, own = 0;
  const militia = living(world, brain.militia);
  if (militia.length === 0 && brain.cachedGameTime < brain.nextMuster) return;
  for (const hall of halls) {
    // Whoever is in a fight sees it through: neither one enemy more or less nor trouble elsewhere calls them off
    if (militia.length > 0) {
      if (hall !== brain.militiaPost) continue;
      force = enemyForce(world, posX[hall], posY[hall], 16);
      own = forceNear(world, brain.currentAIFaction, posX[hall], posY[hall], 14);
      if (force > 60) post = hall;
      continue;
    }
    const here = enemyForce(world, posX[hall], posY[hall], 14);
    if (here <= Math.max(200, force)) continue;
    const guard = forceNear(world, brain.currentAIFaction, posX[hall], posY[hall], 14);
    if (guard < here * 1.1) { post = hall; force = here; own = guard; }
  }
  // The nearest one on the ground; workers are no use where one shot kills several
  let target = 0, distance = 16 * TILE_SIZE, butchers = false;
  if (post > 0) {
    for (const eid of dangers) {
      const away = Math.hypot(posX[eid] - posX[post], posY[eid] - posY[post]);
      if (away > 16 * TILE_SIZE) continue;
      if (BUTCHERS.has(unitType[eid])) butchers = true;
      if (isAir[eid] === 0 && away < distance) { target = eid; distance = away; }
    }
  }
  const crew: number[] = [];
  if (target > 0 && !butchers) {
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, WORKER | POSITION) || isMule(eid) || faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || brain.militia.has(eid)) continue;
      if (commandMode[eid] !== CommandMode.Build && hpCurrent[eid] > hpMax[eid] * 0.6 && Math.hypot(posX[eid] - posX[post], posY[eid] - posY[post]) < 14 * TILE_SIZE) crew.push(eid);
    }
  }
  // Once in the fight they stay as long as it is not hopeless: running away costs more
  const most = own + (militia.length + crew.length) * WORKER_WORTH;
  if (target === 0 || butchers || most < force * (militia.length > 0 ? 0.7 : 1.2)) {
    brain.militia.clear();
    if (militia.length > 0) brain.nextMuster = brain.cachedGameTime + MUSTER_PAUSE;
    order(world, CommandType.Stop, militia.filter((eid) => !brain.ordered.has(eid)));
    return;
  }
  brain.militiaPost = post;
  const x = posX[target], y = posY[target];
  crew.sort((a, b) => Math.hypot(posX[a] - x, posY[a] - y) - Math.hypot(posX[b] - x, posY[b] - y));
  for (let have = own + militia.length * WORKER_WORTH; have < force * 1.5 && crew.length > 0; have += WORKER_WORTH) {
    const eid = crew.shift()!;
    brain.militia.add(eid);
    militia.push(eid);
  }
  order(world, CommandType.AttackMove, militia.filter((eid) => !brain.ordered.has(eid) && targetEntity[eid] <= 0 && commandMode[eid] !== CommandMode.AttackMove), { wx: x, wy: y });
}
/** What a worker adds to a fight in the money of `fightingWorth`. */
const WORKER_WORTH = 20;
/** Seconds before workers that were stood down are called again. */
const MUSTER_PAUSE = 6;
const BUTCHERS: ReadonlySet<number> = new Set([UnitType.Hellion, UnitType.SiegeTank, UnitType.Thor, UnitType.Banshee, UnitType.Battlecruiser, UnitType.WidowMine, UnitType.Liberator, UnitType.Baneling, UnitType.Ultralisk, UnitType.Lurker, UnitType.BroodLord]);

function findRefuge(world: World, map: MapData, worker: number, halls: readonly number[]): void {
  let refuge = 0, patch = 0, distance = Infinity;
  for (const other of halls) {
    const away = Math.hypot(posX[other] - posX[worker], posY[other] - posY[worker]);
    if (brain.unsafe.has(other) || away >= distance || !wayIsSafe(world, map, posX[worker], posY[worker], other)) continue;
    const mineral = findNearbyMinerals(world, posX[other], posY[other], BASE_MINERAL_RANGE)[0] ?? 0;
    if (mineral > 0) { refuge = other; patch = mineral; distance = away; }
  }
  if (refuge > 0) { order(world, CommandType.Move, [worker], { wx: posX[patch], wy: posY[patch], targetEid: patch }); return; }
  if (dangerAt(world, posX[worker], posY[worker]) === 0) return;
  const spot = hidingPlace(world, map, posX[worker], posY[worker]);
  order(world, CommandType.Move, [worker], { wx: spot.x, wy: spot.y });
}

/** What everybody together sees right now, by the rules of the fog of war. */
function lookAround(world: World, map: MapData): void {
  const now = brain.cachedGameTime;
  eyes.length = 0;
  for (let eid = 1; eid < world.nextEid; eid++) if (faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && loadedInto[eid] === 0) eyes.push(eid);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.enemyFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, POSITION | HEALTH) || hidden(eid)) continue;
    const structure = hasComponents(world, eid, BUILDING);
    const worth = fightingWorth(world, eid);
    if (!sideSees(world, brain.currentAIFaction, eid, map)) continue;
    brain.seenAt[eid] = now;
    brain.seenX[eid] = posX[eid];
    brain.seenY[eid] = posY[eid];
    if (structure && !isTumor(eid)) {
      brain.knownStructures.set(eid, { type: buildingType[eid], generation: world.generation[eid], x: posX[eid], y: posY[eid], air: isAir[eid] === 1 });
      if (buildingType[eid] === BuildingType.Barracks || buildingType[eid] === BuildingType.Factory) brain.knownBarracks.add(eid);
    }
    if (worth > 0) { brain.sightings.set(eid, now); brain.sightedWorth[eid] = worth; }
  }
  // What is not there any more is forgotten once somebody has looked
  for (const [eid, was] of brain.knownStructures) {
    if (brain.seenAt[eid] === now || !eyes.some((eye) => (posX[eye] - was.x) ** 2 + (posY[eye] - was.y) ** 2 < LOOK_OUT_SIGHT)) continue;
    if (hpCurrent[eid] <= 0 || world.generation[eid] !== was.generation || faction[eid] !== brain.enemyFaction || Math.hypot(posX[eid] - was.x, posY[eid] - was.y) > TILE_SIZE) { brain.knownStructures.delete(eid); brain.sightings.delete(eid); }
  }
  for (const place of brain.lookOuts) if (eyes.some((eye) => (posX[eye] - place.x) ** 2 + (posY[eye] - place.y) ** 2 < LOOK_OUT_SIGHT)) place.seen = now;
}
const LOOK_OUT_SIGHT = (7 * TILE_SIZE) ** 2;

const hallsKnown = (): number => { let count = 0; for (const { type } of brain.knownStructures.values()) if (isTownHall(type)) count++; return count; };

/** Whether this enemy is in sight, or a structure that somebody has seen before. */
const known = (eid: number): boolean => brain.knownStructures.get(eid)?.type === buildingType[eid] || brain.cachedGameTime - brain.seenAt[eid] < 1;
const eyes: number[] = [];

// ─────────────────────────────────────────
// Scouting
// ─────────────────────────────────────────
const SCOUTS = [UnitType.Zergling, UnitType.Reaper, UnitType.Hellion, UnitType.Marine] as const;

function sendScout(world: World, gameTime: number): void {
  brain.lastScoutSendTime = gameTime;

  // The cheapest quick one goes
  let scoutEid = 0;
  for (const kind of SCOUTS) {
    for (const eid of brain.armyEids) if (scoutEid === 0 && unitType[eid] === kind && entityExists(world, eid) && hpCurrent[eid] > 0) scoutEid = eid;
  }
  if (scoutEid === 0) {
    // No Zergling to send yet: a pair is worth knowing what comes
    const res = brain.cachedResources?.[brain.currentAIFaction];
    if (res && brain.currentAIFaction === Faction.Zerg && gameTime > 95 && gameTime < 200 && brain.currentDifficulty !== Difficulty.Easy && brain.knownBarracks.size === 0) {
      if (!aiQueueUnit(world, UnitType.Zergling, brain.cachedResources!)) brain.lastScoutSendTime = gameTime - level().scoutPause + 2;
    }
    return;
  }

  brain.armyEids.delete(scoutEid);
  brain.scoutEids.add(scoutEid);

  // The first one looks at what the enemy builds, the others anywhere
  const wp = brain.knownBarracks.size === 0 && gameTime < 240 ? brain.playerBaseTile : brain.scoutWaypoints[rng.nextInt(brain.scoutWaypoints.length)];
  const dest = tileToWorld(wp.col, wp.row);

  moveTo(world, [scoutEid], dest.x, dest.y);
}

/** The first Overlord floats over to the enemy, has a look at the production and hangs back out of reach. */
function flyScout(world: World, gameTime: number): void {
  if (level().scouts === 0 || gameTime > 330) return;
  if (brain.flyingScout === 0) {
    if (gameTime > 20) return;
    for (let eid = 1; eid < world.nextEid; eid++) if (faction[eid] === brain.currentAIFaction && unitType[eid] === UnitType.Overlord && hpCurrent[eid] > 0 && hasComponents(world, eid, UNIT_TYPE)) { brain.flyingScout = eid; break; }
    if (brain.flyingScout === 0) return;
  }
  const eid = brain.flyingScout;
  if (eid < 0) return;
  if (hpCurrent[eid] <= 0 || unitType[eid] !== UnitType.Overlord) return;
  const enemy = tileToWorld(brain.playerBaseTile.col, brain.playerBaseTile.row);
  const home = tileToWorld(brain.aiBaseTile.col, brain.aiBaseTile.row);
  const way = Math.hypot(home.x - enemy.x, home.y - enemy.y);
  // What it sees is worth more than the Overlord: it turns back only once it has seen something
  const leave = brain.knownBarracks.size >= (hpCurrent[eid] < hpMax[eid] * 0.8 ? 1 : 3);
  if (leave === brain.scoutLeft && (leave || gameTime > 20)) return;
  brain.scoutLeft = leave;
  const share = (leave ? 26 : 5) * TILE_SIZE / way;
  moveTo(world, [eid], enemy.x + (home.x - enemy.x) * share, enemy.y + (home.y - enemy.y) * share);
}

/** Rings of six round the first bases, after a look-out at each way in. */
const OVERLORDS_ROUND_A_BASE = 6;
const BASES_WITH_OVERLORDS = 4;

/** Where the nth Overlord hangs: first over the next bases, on the side of the enemy, then spread round the bases. In world pixels. */
function overlordPost(n: number, map: MapData): { x: number; y: number } {
  const sites = [brain.aiBaseTile, ...brain.expansionLocations].slice(0, BASES_WITH_OVERLORDS);
  const ahead = sites.length - 1;
  const lookOut = n < ahead;
  const site = lookOut ? sites[n + 1] : sites[Math.floor((n - ahead) / OVERLORDS_ROUND_A_BASE) % sites.length];
  const towards = Math.atan2(brain.playerBaseTile.row - site.row, brain.playerBaseTile.col - site.col);
  const angle = lookOut ? towards : towards + Math.PI + ((n - ahead) % OVERLORDS_ROUND_A_BASE) * (Math.PI * 2 / OVERLORDS_ROUND_A_BASE);
  const away = lookOut ? 9 : 10;
  const inside = (tile: number, size: number): number => Math.max(3, Math.min(size - 4, tile));
  return tileToWorld(Math.round(inside(site.col + Math.cos(angle) * away, map.cols)), Math.round(inside(site.row + Math.sin(angle) * away, map.rows)));
}

/** Enemy soldiers were seen near this place. */
function seenThere(x: number, y: number): boolean {
  for (const foe of brain.sightings.keys()) if (Math.hypot(brain.seenX[foe] - x, brain.seenY[foe] - y) < 11 * TILE_SIZE) return true;
  return false;
}

/** Overlords do not pile up over the Hatchery: each one has a place of its own, where it sees something and hides nothing. */
function postOverlords(world: World, map: MapData): void {
  if (brain.currentDifficulty === Difficulty.Easy) return;
  for (const eid of brain.overlordPost.keys()) if (hpCurrent[eid] <= 0 || unitType[eid] !== UnitType.Overlord) brain.overlordPost.delete(eid);
  const taken = new Set(brain.overlordPost.values());
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] !== brain.currentAIFaction || unitType[eid] !== UnitType.Overlord || hpCurrent[eid] <= 0 || eid === brain.flyingScout) continue;
    if (!hasComponents(world, eid, UNIT_TYPE) || !idle(world, eid)) continue;
    let post = brain.overlordPost.get(eid);
    if (post === undefined) {
      post = 0;
      while (taken.has(post)) post++;
      taken.add(post);
      brain.overlordPost.set(eid, post);
    }
    const { x, y } = overlordPost(post, map);
    if (Math.hypot(posX[eid] - x, posY[eid] - y) < 1.5 * TILE_SIZE || seenThere(x, y)) continue;
    moveTo(world, [eid], x, y);
  }
}

/** A scout that has seen one place goes on to the next. */
function keepScouting(world: World): void {
  for (const eid of living(world, brain.scoutEids)) {
    if (!idle(world, eid)) continue;
    const next = brain.scoutWaypoints[rng.nextInt(brain.scoutWaypoints.length)];
    const dest = tileToWorld(next.col, next.row);
    if (Math.hypot(posX[eid] - dest.x, posY[eid] - dest.y) > 6 * TILE_SIZE) moveTo(world, [eid], dest.x, dest.y);
  }
}

// ─────────────────────────────────────────
// Attack target selection (fog-aware, uses intel)
// ─────────────────────────────────────────
function findAttackTarget(): { x: number; y: number } {
  // The known enemy base closest to ours, usually the newest and weakest; without one, the place they started from
  const home = tileToWorld(brain.aiBaseTile.col, brain.aiBaseTile.row);
  let target: { x: number; y: number } | null = null;
  let distance = Infinity;
  for (const { type, x, y } of brain.knownStructures.values()) {
    if (!isTownHall(type)) continue;
    // A fortress is a last choice
    const d = Math.hypot(x - home.x, y - home.y) + (type === BuildingType.PlanetaryFortress ? 40 * TILE_SIZE : 0);
    if (d < distance) { distance = d; target = { x, y }; }
  }
  if (target) return target;
  return tileToWorld(brain.playerBaseTile.col, brain.playerBaseTile.row);
}

// ─────────────────────────────────────────
// Core functions
// ─────────────────────────────────────────
function pruneDeadUnits(world: World): void {
  for (const eid of brain.armyEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.armyEids.delete(eid);
  }
  for (const eid of brain.harassEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.harassEids.delete(eid);
  }
  for (const eid of brain.scoutEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.scoutEids.delete(eid);
  }
  // Prune queens
  for (const eid of brain.queenEids) {
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) brain.queenEids.delete(eid);
  }
  if (brain.isAttacking && brain.armyEids.size === 0) {
    brain.isAttacking = false;
    brain.attackEndTime = brain.lastDecisionTime;
  }
}

// ─────────────────────────────────────────
// Expansion logic
// ─────────────────────────────────────────

function attemptExpansion(
  world: World,
  resources: Record<number, PlayerResources>,
): boolean {
  const res = resources[brain.currentAIFaction];
  const base = brain.currentAIFaction === Faction.Zerg ? BuildingType.Hatchery : BuildingType.CommandCenter;
  const cost = BUILDING_DEFS[base]!.costMinerals;
  if (!res || res.minerals < cost) return false;

  const loc = nextBaseSite(world);
  if (!loc) return false;
  const site = tileToWorld(loc.col, loc.row);
  const worker = findAIBuilder(world, site.x, site.y);
  if (worker === 0) return false;
  reserve(res, cost, 0);
  brain.expansionCount = Math.max(brain.expansionCount, brain.expansionLocations.indexOf(loc) + 1);
  const plan: Site = { type: base, col: loc.col, row: loc.row, worker, tries: 0 };
  brain.sites.push(plan);
  sendBuilder(world, plan);
  return true;
}

/** The first of our sites that is free, has something to mine and is not known to be watched. A base that fell is built up again. */
function nextBaseSite(world: World): TilePos | null {
  const map = brain.currentMap;
  if (!map) return null;
  const hall = brain.currentAIFaction === Faction.Zerg ? BuildingType.Hatchery : BuildingType.CommandCenter;
  for (const site of [brain.aiBaseTile, ...brain.expansionLocations]) {
    if (!canPlace(map, brain.currentAIFaction, hall, site.col, site.row) || crossesSite(plotOf(hall, site.col, site.row), 1)) continue;
    const at = tileToWorld(site.col, site.row);
    if (dangerAt(world, at.x, at.y) <= NO_THREAT && findNearbyMinerals(world, at.x, at.y, BASE_MINERAL_RANGE).length >= 3) return site;
  }
  return null;
}

/**
 * Once flyers that go for workers were seen: a Spore Crawler or Missile Turret at every mineral line.
 * Queens cannot see a cloaked Banshee, and the army is somewhere else when Mutalisks come.
 */
function guardMinerals(world: World, map: MapData, resources: Record<number, PlayerResources>, gameTime: number): void {
  if (gameTime < brain.nextAirGuard || brain.currentDifficulty === Difficulty.Easy) return;
  brain.nextAirGuard = gameTime + 5;
  const [raider, guard] = brain.currentAIFaction === Faction.Zerg ? [UnitType.Banshee, BuildingType.SporeCrawler] : [UnitType.Mutalisk, BuildingType.MissileTurret];
  if (!brain.airRaiders) for (const eid of brain.sightings.keys()) if (unitType[eid] === raider && isAir[eid] === 1 && !hasComponents(world, eid, BUILDING)) { brain.airRaiders = true; break; }
  if (!brain.airRaiders || isBuildingNow(world, guard)) return;
  for (const { eid } of findMiningBases(world)) {
    const patches = findNearbyMinerals(world, posX[eid], posY[eid], BASE_MINERAL_RANGE);
    if (patches.length === 0) continue;
    let x = 0, y = 0;
    for (const patch of patches) { x += posX[patch] / patches.length; y += posY[patch] / patches.length; }
    // It may stand behind the minerals, where there is room
    let guarded = false;
    for (let other = 1; other < world.nextEid && !guarded; other++) {
      guarded = faction[other] === brain.currentAIFaction && buildingType[other] === guard && hpCurrent[other] > 0 && hasComponents(world, other, BUILDING)
        && Math.min(Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]), Math.hypot(posX[other] - x, posY[other] - y)) < 9 * TILE_SIZE;
    }
    const built = brain.airGuards.get(eid) ?? 0;
    if (guarded || built === 2) continue;
    const at = worldToTile(posX[eid] + (x - posX[eid]) * 0.7, posY[eid] + (y - posY[eid]) * 0.7);
    if (aiBuildBuilding(world, guard, at.col, at.row, map, resources)) { brain.airGuards.set(eid, built + 1); return; }
  }
}

/** Whether there is something that this research would help now. */
function worthResearching(world: World, type: UpgradeType): boolean {
  const occasion = RESEARCH_OCCASIONS[type];
  if (!occasion) return true;
  const { units, structures, flyers } = occasion;
  if (structures && countBuildings(world, structures[0]) < structures[1]) return false;
  if (units) {
    let count = 0;
    for (let eid = 1; eid < world.nextEid; eid++) if (unitType[eid] === units[0] && faction[eid] === brain.currentAIFaction && hpCurrent[eid] > 0 && hasComponents(world, eid, UNIT_TYPE) && !hasComponents(world, eid, BUILDING)) count++;
    if (count < units[1]) return false;
  }
  if (flyers === undefined) return true;
  let seen = 0;
  for (const eid of brain.sightings.keys()) if (isAir[eid] === 1) seen += fightingWorth(world, eid);
  return seen >= flyers;
}

/** Same buildings, prices and times as the player. Easy never gets past the single-step upgrades. */
function runResearch(world: World, res: PlayerResources, gameTime: number): void {
  for (const [type, from] of brain.plan.style.research) {
    if (gameTime < from || (brain.currentDifficulty === Difficulty.Easy && isLevelled(type))) continue;
    const cost = getUpgradeCost(type, res.upgrades[type]);
    if (cost === null || !worthResearching(world, type)) continue;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (faction[eid] !== brain.currentAIFaction || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) continue;
      if (!canStartResearch(eid, type) || (buildingType[eid] === BuildingType.Spire && spireShouldGrow(world))) continue;
      const result = startResearch(world, eid, type, res);
      if (result === 'started') { brain.techSavingFrom = gameTime + TECH_SAVING_GAP; return; }
      if (result === 'too-expensive' && brain.currentAIFaction === Faction.Zerg) { payable(res, cost.minerals, cost.gas, gameTime); return; }
    }
  }
}

function findZergHatchery(world: World): number {
  const bits = POSITION | BUILDING;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (faction[eid] !== Faction.Zerg) continue;
    if (!isHatchType(buildingType[eid])) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    if (hpCurrent[eid] <= 0) continue;
    return eid;
  }
  return 0;
}

// ═══════════════════════════════════════════
// ITERATION 2: Tactical Micro Behaviors
// ═══════════════════════════════════════════
const KITERS: ReadonlySet<UnitType> = new Set([UnitType.Hydralisk, UnitType.Roach, UnitType.Marine, UnitType.Marauder, UnitType.Hellion, UnitType.Reaper, UnitType.Cyclone]);

function runTacticalMicro(world: World, gameTime: number): void {
  // Only run micro for difficulties that have APM budget for it
  if (brain.currentDifficulty === Difficulty.Easy) return;

  const activeUnits = brain.armyEids;
  let microActions = 0;
  const maxMicroPerTick = brain.currentDifficulty === Difficulty.Brutal ? 8 : brain.currentDifficulty === Difficulty.Hard ? 4 : 2;

  for (const eid of activeUnits) {
    if (microActions >= maxMicroPerTick) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0 || rooted(eid)) continue;

    const ut = unitType[eid] as UnitType;

    // ── Ranged kiting (Hydralisks, Roaches) ──
    if (KITERS.has(ut)) {
      if (tryKiteBack(world, eid, gameTime)) {
        microActions++;
        continue;
      }
    }

    // ── Baneling target optimization ──
    if (ut === UnitType.Baneling) {
      if (tryBanelingClumpTarget(world, eid)) {
        microActions++;
        continue;
      }
    }

    // ── Zergling surround ──
    if (ut === UnitType.Zergling) {
      if (trySurroundTarget(world, eid)) {
        microActions++;
        continue;
      }
    }

    // ── Pull wounded units back (not Zerglings — expendable) ──
    if (ut !== UnitType.Zergling && ut !== UnitType.Baneling) {
      const hpRatio = hpCurrent[eid] / Math.max(1, hpMax[eid]);
      const pullThreshold = ut === UnitType.Roach ? ROACH_REGEN_PULL_RATIO : WOUNDED_PULL_RATIO;
      if (hpRatio < pullThreshold && hpRatio > 0) {
        if (tryPullBack(world, eid)) {
          microActions++;
          continue;
        }
      }
    }
  }
}

/** Ranged units stutter-step: attack then back off during cooldown */
function tryKiteBack(world: World, eid: number, gameTime: number): boolean {
  const tgtEid = targetEntity[eid];
  if (tgtEid < 1 || !entityExists(world, tgtEid) || hpCurrent[tgtEid] <= 0) return false;

  // Backing off only pays against something with a shorter reach
  if (atkRange[eid] <= atkRange[tgtEid] || hasComponents(world, tgtEid, BUILDING)) return false;
  const wait = atkCooldown[eid] / 1000 - (gameTime - atkLastTime[eid]);
  if (wait < 0.2 || bodyGap(eid, tgtEid) > atkRange[eid] - TILE_SIZE / 2) return false;
  const dx = posX[eid] - posX[tgtEid];
  const dy = posY[eid] - posY[tgtEid];
  const dist = Math.hypot(dx, dy);
  if (dist < 0.01 || !mayMicro(eid, wait) || !spendAPM(APM_COST_MICRO)) return false;

  // As far as it gets before the weapon is ready again
  const step = Math.min(2 * TILE_SIZE, moveSpeed[eid] * wait);
  order(world, CommandType.Move, [eid], { wx: posX[eid] + (dx / dist) * step, wy: posY[eid] + (dy / dist) * step });
  if (brain.goals.has(eid)) carryOn(world, eid);
  else order(world, CommandType.AttackMove, [eid], { wx: posX[tgtEid], wy: posY[tgtEid], shiftHeld: true });
  return true;
}

/** Banelings seek the densest enemy clump to maximize splash */
function tryBanelingClumpTarget(world: World, eid: number): boolean {
  let bestClump = 0;
  let bestX = 0, bestY = 0;
  const scanRange = 10 * TILE_SIZE;
  const scanRangeSq = scanRange * scanRange;
  const splashRange = 2 * TILE_SIZE;

  // Find enemy with most nearby allies
  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;

    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    if (dx * dx + dy * dy > scanRangeSq) continue;

    // Count enemies near this one using spatial hash
    let clumpCount = 1;
    const nearby = spatialHash.queryRadius(posX[other], posY[other], splashRange);
    for (const n of nearby) {
      if (n === other) continue;
      if (faction[n] === brain.currentAIFaction || faction[n] === 0) continue;
      if (hpCurrent[n] <= 0) continue;
      clumpCount++;
    }

    if (clumpCount > bestClump) {
      bestClump = clumpCount;
      bestX = posX[other];
      bestY = posY[other];
    }
  }

  if (bestClump >= BANELING_CLUMP_THRESHOLD) {
    if (!mayMicro(eid, 1) || !spendAPM(APM_COST_MICRO)) return false;
    order(world, CommandType.Move, [eid], { wx: bestX, wy: bestY });
    carryOn(world, eid);
    return true;
  }
  return false;
}

/** Zerglings try to surround the target instead of a-moving head-on */
function trySurroundTarget(world: World, eid: number): boolean {
  const tgtEid = targetEntity[eid];
  if (tgtEid < 1 || !entityExists(world, tgtEid) || hpCurrent[tgtEid] <= 0) return false;

  const dx = posX[eid] - posX[tgtEid];
  const dy = posY[eid] - posY[tgtEid];
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Only surround when approaching (3-6 tiles out)
  if (dist < 2 * TILE_SIZE || dist > 6 * TILE_SIZE || hasComponents(world, tgtEid, BUILDING)) return false;

  if (!mayMicro(eid, 3) || !spendAPM(APM_COST_MICRO)) return false;

  // Calculate angle to target and offset perpendicular
  const baseAngle = Math.atan2(dy, dx);
  const offset = (rng.next() > 0.5 ? 1 : -1) * (Math.PI * 0.5 + rng.next() * SURROUND_SPREAD_ANGLE);
  const surroundAngle = baseAngle + offset;

  // Move to a flanking position near the target
  const surroundDist = 1.5 * TILE_SIZE;
  const sx = posX[tgtEid] + Math.cos(surroundAngle) * surroundDist;
  const sy = posY[tgtEid] + Math.sin(surroundAngle) * surroundDist;

  order(world, CommandType.Move, [eid], { wx: sx, wy: sy });
  carryOn(world, eid);
  return true;
}

/** Seconds a wounded unit stays out of the fight, and fights on after that. */
const REST = 6;

/** Pull a wounded unit back towards the main base, to heal or to be repaired */
function tryPullBack(world: World, eid: number): boolean {
  if (brain.cachedGameTime < brain.restUntil[eid] + REST || closestFighter(world, posX[eid], posY[eid], 12) === 0) return false;

  const hall = brain.currentAIFaction === Faction.Zerg ? findZergHatchery(world) : findTerranCC(world);
  if (hall === 0 || siegeMode[eid] !== SiegeMode.Mobile) return false;
  const safeX = posX[hall], safeY = posY[hall];

  // Move toward safe point but not all the way — just behind the front line
  const dx = safeX - posX[eid];
  const dy = safeY - posY[eid];
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 3 * TILE_SIZE) return false; // already near safe zone

  const pullDist = Math.min(4 * TILE_SIZE, dist * 0.5);
  const nx = dx / dist;
  const ny = dy / dist;

  if (!mayMicro(eid, 2) || !spendAPM(APM_COST_MICRO)) return false;
  moveTo(world, [eid], posX[eid] + nx * pullDist, posY[eid] + ny * pullDist);
  brain.restUntil[eid] = brain.cachedGameTime + REST;
  return true;
}

// ═══════════════════════════════════════════
// ITERATION 5: Advanced Combat Awareness
// ═══════════════════════════════════════════
function runCombatAwareness(world: World): void {
  if (brain.currentDifficulty < Difficulty.Hard) return;

  let actionsThisTick = 0;
  const maxActions = brain.currentDifficulty === Difficulty.Brutal ? 6 : 3;

  const activeUnits = brain.armyEids;

  for (const eid of activeUnits) {
    if (actionsThisTick >= maxActions) break;
    if (!entityExists(world, eid) || hpCurrent[eid] <= 0) continue;

    // ── Snipe low-HP targets for quick kills ──
    if (trySnipeLowHP(world, eid)) {
      actionsThisTick++;
      continue;
    }
  }
}

/** Retarget to an enemy with very low HP for a guaranteed kill */
function trySnipeLowHP(world: World, eid: number): boolean {
  if (atkRange[eid] <= 0) return false; // melee units don't snipe

  const scanRange = atkRange[eid] + TILE_SIZE / 2;
  const scanRangeSq = scanRange * scanRange;

  let bestTarget = 0;
  let bestHpRatio = SNIPE_HP_THRESHOLD;

  for (let other = 1; other < world.nextEid; other++) {
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    if (faction[other] === brain.currentAIFaction || faction[other] === 0) continue;
    if (hpCurrent[other] <= 0) continue;
    if (hasComponents(world, other, BUILDING) || loadedInto[other] > 0 || (isAir[other] === 1 ? canTargetAir[eid] : canTargetGround[eid]) !== 1) continue;

    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    if (dx * dx + dy * dy > scanRangeSq) continue;

    const ratio = hpCurrent[other] / Math.max(1, hpMax[other]);
    if (ratio < bestHpRatio) {
      bestHpRatio = ratio;
      bestTarget = other;
    }
  }

  if (bestTarget > 0 && bestTarget !== targetEntity[eid]) {
    if (!mayMicro(eid, 1.5) || !spendAPM(APM_COST_MICRO)) return false;
    order(world, CommandType.Move, [eid], { wx: posX[bestTarget], wy: posY[bestTarget], targetEid: bestTarget });
    carryOn(world, eid);
    return true;
  }
  return false;
}

