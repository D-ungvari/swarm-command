import { AddonType, BuildingType, BuildState, CommandMode, Faction, Mobility, TILE_SIZE } from '../constants';
import { CRAWLER_RADIUS } from '../data/bodies';
import { BUILDING_DEFS } from '../data/buildings';
import { ADDON_BUILDING, ADDON_OFFSET, isAddon, MOBILE_FORMS, takesAddon } from '../data/mobileStructures';
import {
  addonPending, addonType, atkDamage, atkRange, ATTACK, bodyRadius, BUILDING, buildingType, buildProgress, buildState, burrowed, canTargetAir, canTargetGround, commandMode,
  detectionRange, faction, hpCurrent, hpMax, isAir, isDetector, labResearch, landCol, landRow, lastMovedTime, mobility, mobilityUntil, MOVEMENT, movePathIndex, moveSpeed,
  posX, posY, targetEntity, upgradingTo, vanished, velX, velY, VELOCITY,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { occupyGround, siteCentre, vacateGround } from '../map/Footprint';
import { worldToTile, type MapData } from '../map/MapData';
import { activateOrderRoute, activateUnitOrder, finishActiveOrder, unitOrders } from '../simulation/Orders';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { armStructure, startDetecting } from './BuildSystem';
import { addonSite, canPlace, clearFootprint, siteProblem, type CreateBuilding } from './Construction';
import { queuedCount } from './ProductionQueue';
import { clearRally } from './Rally';
import { rooted } from './SpecialistSystem';
import { callOff } from './weapons';

/** How near to the middle of its site a structure has to be before it goes down, in px. */
const OVER_SITE = 8;

/** Whether a structure is away from its place, on the way up or not quite down again. It does nothing useful meanwhile. */
export const adrift = (eid: number): boolean => mobility[eid] !== Mobility.Fixed;

/** Whether it takes orders like a unit. While it goes up they wait until it is there. */
export const takesMoves = (eid: number): boolean => mobility[eid] === Mobility.Rising || mobility[eid] === Mobility.Loose;

/** A structure that cannot be sent anywhere. */
export const standsStill = (world: World, eid: number): boolean => hasComponents(world, eid, BUILDING) && !takesMoves(eid);

/** Why a structure cannot leave its place now, or null when it can. */
export function whyItStays(eid: number): string | null {
  if (!MOBILE_FORMS[buildingType[eid]] || buildState[eid] !== BuildState.Complete || hpCurrent[eid] <= 0 || adrift(eid)) return 'Not possible now';
  if (addonPending[eid] > 0) return 'Finish the add-on first';
  if (upgradingTo[eid] > 0) return 'Finish the upgrade first';
  if (labResearch[eid] > 0) return 'Finish the research first';
  return queuedCount(eid) > 0 ? 'Finish training first' : null;
}

/** Lift off or uproot. The ground is free from the first moment; an add-on stays behind. */
export function leaveGround(world: World, eid: number, map: MapData, gameTime: number, createBuilding?: CreateBuilding): boolean {
  if (whyItStays(eid) !== null || (addonType[eid] !== AddonType.None && !createBuilding)) return false;
  const type = buildingType[eid];
  const { col, row } = worldToTile(posX[eid], posY[eid]);
  vacateGround(map, type, col, row);
  if (addonType[eid] !== AddonType.None) leaveAddon(eid, createBuilding!);
  mobility[eid] = Mobility.Rising;
  mobilityUntil[eid] = gameTime + MOBILE_FORMS[type]!.leaveTime;
  // Its weapon and eyes are packed up, and nobody comes out of it any more
  callOff(eid);
  world.mask[eid] &= ~ATTACK;
  atkDamage[eid] = atkRange[eid] = canTargetGround[eid] = canTargetAir[eid] = 0;
  isDetector[eid] = detectionRange[eid] = 0;
  targetEntity[eid] = -1;
  commandMode[eid] = CommandMode.Idle;
  clearRally(world, eid);
  unitOrders(world).clear(eid);
  return true;
}

function leaveAddon(eid: number, createBuilding: CreateBuilding): void {
  const type = ADDON_BUILDING[addonType[eid] as AddonType.TechLab | AddonType.Reactor];
  const { col, row } = addonSite(eid);
  addonType[eid] = AddonType.None;
  const addon = createBuilding(type, faction[eid] as Faction, col, row);
  buildState[addon] = BuildState.Complete;
  buildProgress[addon] = 1;
  hpCurrent[addon] = hpMax[addon];
}

/** Add-on without a building that waits for one on this site, or 0. */
export function waitingAddon(world: World, owner: number, col: number, row: number): number {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!isAddon(buildingType[eid]) || faction[eid] !== owner || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    const spot = worldToTile(posX[eid], posY[eid]);
    if (spot.col === col + ADDON_OFFSET.col && spot.row === row + ADDON_OFFSET.row) return eid;
  }
  return 0;
}

/** A Barracks, Factory or Starport that stands where an add-on of its owner waits makes it its own. */
export function takeOverAddon(world: World, eid: number): void {
  if (!takesAddon(buildingType[eid]) || addonType[eid] !== AddonType.None || addonPending[eid] > 0) return;
  const at = worldToTile(posX[eid], posY[eid]);
  const addon = waitingAddon(world, faction[eid], at.col, at.row);
  if (addon === 0) return;
  addonType[eid] = buildingType[addon] === BuildingType.TechLab ? AddonType.TechLab : AddonType.Reactor;
  vanished[addon] = 1;
  hpCurrent[addon] = 0;
}

function comeLoose(world: World, eid: number, gameTime: number): void {
  const form = MOBILE_FORMS[buildingType[eid]]!;
  mobility[eid] = Mobility.Loose;
  world.mask[eid] |= MOVEMENT | VELOCITY;
  isAir[eid] = form.air ? 1 : 0;
  if (!form.air) bodyRadius[eid] = CRAWLER_RADIUS * TILE_SIZE;
  moveSpeed[eid] = form.speed * TILE_SIZE;
  movePathIndex[eid] = -1;
  velX[eid] = velY[eid] = 0;
  lastMovedTime[eid] = gameTime;
}

/** Whether somebody dug in on the site, who cannot be sent off. */
function buriedOn(world: World, type: number, col: number, row: number): boolean {
  const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
  const at = siteCentre(type, col, row);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (isAir[eid] === 1 || hpCurrent[eid] <= 0 || !hasComponents(world, eid, MOVEMENT) || (burrowed[eid] === 0 && !rooted(eid))) continue;
    if (Math.abs(posX[eid] - at.x) < (tileWidth * TILE_SIZE) / 2 + 4 && Math.abs(posY[eid] - at.y) < (tileHeight * TILE_SIZE) / 2 + 4) return true;
  }
  return false;
}

/** Go down on a site if it is still open. Whoever stands there is sent off. */
function settle(world: World, eid: number, map: MapData, col: number, row: number, gameTime: number): boolean {
  const type = buildingType[eid];
  if (!canPlace(map, faction[eid] as Faction, type, col, row) || buriedOn(world, type, col, row)) return false;
  world.mask[eid] &= ~MOVEMENT;
  occupyGround(map, type, col, row);
  bodyRadius[eid] = (BUILDING_DEFS[type]!.tileWidth * TILE_SIZE) / 2;
  clearFootprint(world, eid, type, col, row, map);
  mobility[eid] = Mobility.Settling;
  mobilityUntil[eid] = gameTime + MOBILE_FORMS[type]!.settleTime;
  landCol[eid] = col;
  landRow[eid] = row;
  movePathIndex[eid] = targetEntity[eid] = -1;
  velX[eid] = velY[eid] = 0;
  return true;
}

/** Pull half-grown roots out again. A landing cannot be called off. */
export function stopRooting(world: World, eid: number, map: MapData, gameTime: number): boolean {
  if (mobility[eid] !== Mobility.Settling || MOBILE_FORMS[buildingType[eid]]!.air) return false;
  vacateGround(map, buildingType[eid], landCol[eid], landRow[eid]);
  unitOrders(world).clear(eid);
  commandMode[eid] = CommandMode.Idle;
  comeLoose(world, eid, gameTime);
  return true;
}

function touchDown(world: World, eid: number): void {
  const type = buildingType[eid];
  const at = siteCentre(type, landCol[eid], landRow[eid]);
  posX[eid] = at.x;
  posY[eid] = at.y;
  mobility[eid] = Mobility.Fixed;
  isAir[eid] = 0;
  moveSpeed[eid] = 0;
  commandMode[eid] = CommandMode.Idle;
  armStructure(world, eid, BUILDING_DEFS[type]!);
  startDetecting(eid);
  takeOverAddon(world, eid);
}

/** Take structures up, over their landing site and down again. Movement itself is the same as for units. */
export function mobileStructureSystem(world: World, dt: number, gameTime: number, map: MapData, createBuilding?: CreateBuilding, events?: SimulationEventSink): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (mobility[eid] === Mobility.Fixed || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING)) continue;
    if (mobility[eid] === Mobility.Rising) {
      if (gameTime < mobilityUntil[eid]) continue;
      comeLoose(world, eid, gameTime);
      // Orders given on the way up start here
      activateUnitOrder(world, eid, map);
    } else if (mobility[eid] === Mobility.Settling) {
      const at = siteCentre(buildingType[eid], landCol[eid], landRow[eid]);
      const pull = Math.min(1, dt * 6);
      posX[eid] += (at.x - posX[eid]) * pull;
      posY[eid] += (at.y - posY[eid]) * pull;
      if (gameTime < mobilityUntil[eid]) continue;
      touchDown(world, eid);
      // Down for good, unless the next order in line is to go up again
      const next = unitOrders(world).active(eid);
      if (next?.kind !== 'LeaveGround' || !leaveInTurn(world, eid, map, gameTime, createBuilding)) unitOrders(world).clear(eid);
      continue;
    }
    const order = unitOrders(world).active(eid);
    if (order?.kind === 'LeaveGround') { if (finishActiveOrder(world, eid)) activateUnitOrder(world, eid, map); continue; }
    if (order?.kind !== 'Settle') continue;
    if (Math.hypot(order.x - posX[eid], order.y - posY[eid]) > OVER_SITE) {
      if (movePathIndex[eid] >= 0) continue;
      activateOrderRoute(world, eid, map);
      if (movePathIndex[eid] >= 0) continue;
    } else {
      const { col, row } = worldToTile(order.x, order.y);
      if (settle(world, eid, map, col, row, gameTime)) { finishActiveOrder(world, eid); commandMode[eid] = CommandMode.Idle; continue; }
    }
    // Something stands there by now, or no way leads to it
    const { col, row } = worldToTile(order.x, order.y);
    events?.emit({ type: 'build-failed', faction: faction[eid], reason: siteProblem(map, faction[eid] as Faction, buildingType[eid], col, row) ?? 'invalid-location' });
    if (finishActiveOrder(world, eid)) activateUnitOrder(world, eid, map);
  }
}

/** Lift off as the next of several orders, and keep the ones behind it. */
function leaveInTurn(world: World, eid: number, map: MapData, gameTime: number, createBuilding?: CreateBuilding): boolean {
  const store = unitOrders(world);
  const rest = store.snapshot(eid).slice(1);
  if (!leaveGround(world, eid, map, gameTime, createBuilding)) return false;
  for (const { token: _token, ...order } of rest) store.issue(eid, order, true);
  return true;
}
