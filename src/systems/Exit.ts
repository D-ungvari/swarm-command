import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS } from '../data/units';
import { isHatchType, type UnitType } from '../constants';
import { buildingType, posX, posY } from '../ecs/components';
import type { World } from '../ecs/world';
import { siteAt } from '../map/Footprint';
import { findNearestWalkableTile, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import { findPath } from '../map/Pathfinder';
import { forEachRallyLeg } from './Rally';

/** A way counts as getting there if it ends this close to the rally point, which may lie on a mineral field or a structure. */
const NEAR_ENOUGH = 3;

/**
 * Where a finished unit steps out. As in StarCraft II it is the side that faces the rally point; without one it is below.
 * Larvae wait below a hatchery, so what hatches starts there.
 */
export function exitFrom(world: World, map: MapData, building: number, unit: number): { x: number; y: number } | null {
  const type = buildingType[building];
  const def = BUILDING_DEFS[type];
  const middle = worldToTile(posX[building], posY[building]);
  let rally: { x: number; y: number } | null = null;
  if (def && !isHatchType(type)) forEachRallyLeg(world, building, false, (x, y) => { rally ??= { x, y }; });
  if (def && rally) {
    const { x, y } = rally;
    const flies = UNIT_DEFS[unit as UnitType]?.isAir === 1;
    const site = siteAt(type, posX[building], posY[building]);
    const left = site.col - (def.tileWidth >> 1);
    const top = site.row - (def.tileHeight >> 1);
    const ring: Array<{ col: number; row: number; away: number }> = [];
    for (let row = top - 1; row <= top + def.tileHeight; row++) {
      for (let col = left - 1; col <= left + def.tileWidth; col++) {
        if (row >= top && row < top + def.tileHeight && col >= left && col < left + def.tileWidth) continue;
        if (col < 0 || row < 0 || col >= map.cols || row >= map.rows || (!flies && map.walkable[row * map.cols + col] !== 1)) continue;
        const at = tileToWorld(col, row);
        ring.push({ col, row, away: Math.hypot(at.x - x, at.y - y) });
      }
    }
    ring.sort((a, b) => a.away - b.away);
    const goal = worldToTile(x, y);
    for (const tile of ring) {
      if (flies) return tileToWorld(tile.col, tile.row);
      const way = findPath(map, tile.col, tile.row, goal.col, goal.row);
      const [col, row] = way.length > 0 ? way[way.length - 1] : [tile.col, tile.row];
      if (Math.hypot(col - goal.col, row - goal.row) <= NEAR_ENOUGH) return tileToWorld(tile.col, tile.row);
    }
  }
  const below = findNearestWalkableTile(map, middle.col, middle.row + (def ? Math.ceil(def.tileHeight / 2) + 1 : 2));
  return below ? tileToWorld(below.col, below.row) : null;
}
