import {
  BuildingType, BuildState, CREEP_TUMOR_COOLDOWN, CREEP_TUMOR_COST, CREEP_TUMOR_RANGE, Faction, TILE_SIZE, UnitType,
} from '../constants';
import { flightSeconds } from '../data/castTimes';
import { BUILDING, buildingType, buildState, energy, faction, hpCurrent, loadedInto, posX, posY, tumorReadyAt, unitType } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { CommandType } from '../input/CommandQueue';
import { tileToWorld, worldToTile, type MapData } from '../map/MapData';
import { canPlace, type CreateBuilding } from './Construction';
import { launch } from './Projectiles';

export const isTumor = (eid: number): boolean => buildingType[eid] === BuildingType.CreepTumor;

/** A tumor may grow one more tumor in its life, once it has settled in. */
export function tumorReady(eid: number, gameTime: number): boolean {
  return isTumor(eid) && buildState[eid] === BuildState.Complete && hpCurrent[eid] > 0 && tumorReadyAt[eid] > 0 && gameTime >= tumorReadyAt[eid];
}

/** Called when a tumor finishes growing. */
export function settleTumor(eid: number, gameTime: number): void { tumorReadyAt[eid] = gameTime + CREEP_TUMOR_COOLDOWN; }

export type TumorRefusal = 'insufficient-energy' | 'on-cooldown' | 'invalid-location' | 'unavailable';

/** Why no tumor can come from this Queen or older tumor now, or null. */
export function refusesTumor(world: World, source: number, x: number, y: number, map: MapData, gameTime: number): TumorRefusal | null {
  const queen = unitType[source] === UnitType.Queen && !hasComponents(world, source, BUILDING);
  if ((!queen && !isTumor(source)) || hpCurrent[source] <= 0) return 'unavailable';
  if (queen ? energy[source] < CREEP_TUMOR_COST : !tumorReady(source, gameTime)) return queen ? 'insufficient-energy' : 'on-cooldown';
  const tile = worldToTile(x, y);
  const at = tileToWorld(tile.col, tile.row);
  if (!queen && Math.hypot(at.x - posX[source], at.y - posY[source]) > (CREEP_TUMOR_RANGE + 0.5) * TILE_SIZE) return 'invalid-location';
  return canPlace(map, Faction.Zerg, BuildingType.CreepTumor, tile.col, tile.row) ? null : 'invalid-location';
}

/** Plant a tumor from a Queen, who puts it down at her feet, or from an older tumor, which throws it. Returns null on success. */
export function plantTumor(
  world: World, source: number, x: number, y: number, map: MapData, gameTime: number, createBuilding: CreateBuilding,
): TumorRefusal | null {
  const refusal = refusesTumor(world, source, x, y, map, gameTime);
  if (refusal !== null) return refusal;
  const tile = worldToTile(x, y);
  const tumor = createBuilding(BuildingType.CreepTumor, faction[source] as Faction, tile.col, tile.row);
  if (!isTumor(source)) { energy[source] -= CREEP_TUMOR_COST; return null; }
  tumorReadyAt[source] = 0;
  if (tumor <= 0) return null;
  // Its place is taken at once, but nobody can touch it, and it hardly grows, until it has landed
  const lands = gameTime + flightSeconds(CommandType.PlantTumor, Math.hypot(posX[tumor] - posX[source], posY[tumor] - posY[source]) / TILE_SIZE);
  loadedInto[tumor] = tumor;
  tumorReadyAt[tumor] = lands;
  launch(world, CommandType.PlantTumor, source, 0, posX[tumor], posY[tumor], gameTime, undefined, lands);
  return null;
}

/** Best tile for the next tumor: on creep, within reach, as far towards the goal as it goes. */
export function tumorSpot(map: MapData, fromX: number, fromY: number, goalX: number, goalY: number, reach = CREEP_TUMOR_RANGE): { x: number; y: number } | null {
  const from = worldToTile(fromX, fromY);
  let best: { x: number; y: number } | null = null;
  let bestScore = Infinity;
  for (let dr = -reach; dr <= reach; dr++) {
    for (let dc = -reach; dc <= reach; dc++) {
      if (dr * dr + dc * dc > reach * reach) continue;
      const col = from.col + dc;
      const row = from.row + dr;
      if (col < 0 || row < 0 || col >= map.cols || row >= map.rows || map.creepMap[row * map.cols + col] !== 1) continue;
      const at = tileToWorld(col, row);
      const score = Math.hypot(at.x - goalX, at.y - goalY);
      if (score < bestScore && canPlace(map, Faction.Zerg, BuildingType.CreepTumor, col, row)) { bestScore = score; best = at; }
    }
  }
  return best;
}
