import { TILE_SIZE } from '../constants';
import type { Area } from '../data/areas';
import { gapToPoint } from '../ecs/bodies';
import { bodyRadius, BUILDING, faction, HEALTH, hpCurrent, isAir, loadedInto, POSITION, posX, posY } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { getElevationAtWorld, type MapData } from '../map/MapData';

const RAMP = 2;

/** On a ramp one is next to both levels. */
function cliffBetween(map: MapData, x: number, y: number, eid: number): boolean {
  const here = getElevationAtWorld(map, x, y);
  const there = getElevationAtWorld(map, posX[eid], posY[eid]);
  return here !== there && here !== RAMP && there !== RAMP;
}

/** Whether a body reaches into the sector of so many degrees around a direction. */
function inArc(eid: number, x: number, y: number, towards: number, arc: number): boolean {
  const dx = posX[eid] - x;
  const dy = posY[eid] - y;
  const along = dx * Math.cos(towards) + dy * Math.sin(towards);
  const aside = Math.abs(dy * Math.cos(towards) - dx * Math.sin(towards));
  const half = (arc / 360) * Math.PI;
  if (Math.atan2(aside, along) <= half) return true;
  // Distance to the nearer edge of the sector
  const ahead = along * Math.cos(half) + aside * Math.sin(half);
  const off = ahead > 0 ? Math.abs(aside * Math.cos(half) - along * Math.sin(half)) : Math.hypot(dx, dy);
  return off <= bodyRadius[eid];
}

/**
 * Everybody that an area effect at a point hits, each with its share of the damage. A body counts from its edge. `spared` has been dealt with already;
 * `towards` is the direction of an area with an arc, `wider` pixels are added to its reach.
 */
export function eachInArea(
  world: World, area: Area, owner: number, x: number, y: number, map: MapData | undefined, visit: (eid: number, share: number) => void, spared = 0, towards = 0, wider = 0,
): void {
  const { zones, layer, arc } = area;
  const reach = zones[zones.length - 1][0] * TILE_SIZE + wider;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (eid === spared || faction[eid] === 0 || (faction[eid] === owner && !area.friends) || hpCurrent[eid] <= 0 || loadedInto[eid] > 0) continue;
    if ((layer === 'ground' && isAir[eid] === 1) || (layer === 'air' && isAir[eid] === 0) || !hasComponents(world, eid, POSITION | HEALTH)) continue;
    if (area.unitsOnly && hasComponents(world, eid, BUILDING)) continue;
    const gap = gapToPoint(eid, x, y);
    if (gap > reach || (arc !== undefined && !inArc(eid, x, y, towards, arc)) || (area.sameCliff && map && cliffBetween(map, x, y, eid))) continue;
    let zone = 0;
    while (zone < zones.length - 1 && gap > zones[zone][0] * TILE_SIZE) zone++;
    visit(eid, zones[zone][1]);
  }
}
