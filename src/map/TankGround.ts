import { TILE_SIZE } from '../constants';
import { bodyRadius, posX, posY } from '../ecs/components';
import type { MapData } from './MapData';

/** Tiles each dug-in tank closes for everybody, so that ways lead around it instead of into it. */
interface TankGround { byTank: Map<number, number[]>; count: Map<number, number>; tanks: number[] }
const grounds = new WeakMap<MapData, TankGround>();

export function tankGround(map: MapData): TankGround {
  let ground = grounds.get(map);
  if (!ground) { ground = { byTank: new Map(), count: new Map(), tanks: [] }; grounds.set(map, ground); }
  return ground;
}

/** Whether this tile is only closed because a tank stands there. */
export function closedByTank(map: MapData, tile: number): boolean {
  return (grounds.get(map)?.count.get(tile) ?? 0) > 0;
}

/** How far a body may be pressed into a tank and still slide past it. */
const GIVE = TILE_SIZE / 4;
/** Tiles this close to the line between two tanks are the gap between them; wide enough that no diagonal step slips through. */
const GAP = 0.75 * TILE_SIZE;
const shut: number[] = [];
/** The ground closed for bodies of one width by one set of tanks: the same for a whole group that is ordered about. */
interface Closure { map: MapData | null; radius: number; tanks: number[]; x: number[]; y: number[]; tiles: number[] }
const closures: Closure[] = Array.from({ length: 8 }, () => ({ map: null, radius: 0, tanks: [], x: [], y: [], tiles: [] }));
let oldest = 0;
let busy = false;
let inside = false;

/** Whether the unit whose ground was closed last stands on some of it: its own tile stayed open, so nobody else sees the same grid. */
export const standsInside = (): boolean => inside;

/** The one that fits this unit and these tanks where they stand now. */
function closureFor(eid: number, map: MapData, tanks: readonly number[]): Closure {
  const count = tanks.length;
  search: for (const closure of closures) {
    if (closure.map !== map || closure.radius !== bodyRadius[eid] || closure.tanks.length !== count) continue;
    for (let i = 0; i < count; i++) if (closure.tanks[i] !== tanks[i] || closure.x[i] !== posX[tanks[i]] || closure.y[i] !== posY[tanks[i]]) continue search;
    return closure;
  }
  const closure = closures[oldest];
  oldest = (oldest + 1) % closures.length;
  closure.map = map;
  closure.radius = bodyRadius[eid];
  closure.tanks.length = closure.x.length = closure.y.length = closure.tiles.length = 0;
  for (const tank of tanks) { closure.tanks.push(tank); closure.x.push(posX[tank]); closure.y.push(posY[tank]); }
  survey(closure, eid, map, tanks);
  return closure;
}

function shutTile(closure: Closure, map: MapData, col: number, row: number): void {
  if (col >= 0 && row >= 0 && col < map.cols && row < map.rows) closure.tiles.push(row * map.cols + col);
}

/**
 * Close the ground this unit's body cannot pass for dug-in tanks, all but the tile it stands on: two of them may leave
 * room for a Marine and none for a Marauder. False when there is nothing to close; otherwise `reopen` has to follow.
 */
export function closeForBody(eid: number, map: MapData): boolean {
  const tanks = grounds.get(map)?.tanks;
  return tanks !== undefined && tanks.length > 0 && !busy && close(eid, map, tanks);
}

/** The same for a straight walk: only tanks beside it matter, which most of the time are none. */
export function closeAlong(eid: number, map: MapData, x0: number, y0: number, x1: number, y1: number): boolean {
  const tanks = grounds.get(map)?.tanks;
  if (!tanks || tanks.length === 0 || busy) return false;
  const dx = x1 - x0, dy = y1 - y0;
  const length = Math.max(1, dx * dx + dy * dy);
  for (const tank of tanks) {
    const along = Math.max(0, Math.min(1, ((posX[tank] - x0) * dx + (posY[tank] - y0) * dy) / length));
    // Both ends of a gap that touches the walk are this close to it
    const reach = 2 * (bodyRadius[tank] + bodyRadius[eid]) + 3 * TILE_SIZE;
    if (Math.abs(posX[tank] - x0 - dx * along) < reach && Math.abs(posY[tank] - y0 - dy * along) < reach) return close(eid, map, tanks);
  }
  return false;
}

function close(eid: number, map: MapData, tanks: readonly number[]): boolean {
  const own = Math.floor(posY[eid] / TILE_SIZE) * map.cols + Math.floor(posX[eid] / TILE_SIZE);
  inside = false;
  // A tank that has dug in itself is not in its own way, which makes its ground different from everybody else's
  if (tanks.includes(eid)) { tanks = tanks.filter((tank) => tank !== eid); if (tanks.length === 0) return false; }
  for (const tile of closureFor(eid, map, tanks).tiles) {
    if (map.walkable[tile] !== 1) continue;
    if (tile === own) { inside = true; continue; }
    shut.push(tile);
    map.walkable[tile] = 0;
  }
  busy = shut.length > 0;
  return busy;
}

/** Every tile too close to a tank, or to the line between two of them, for a body as wide as this unit's. */
function survey(closure: Closure, eid: number, map: MapData, tanks: readonly number[]): void {
  for (let i = 0; i < tanks.length; i++) {
    const tank = tanks[i];
    const x = posX[tank], y = posY[tank];
    const reach = bodyRadius[tank] + bodyRadius[eid] - GIVE;
    for (let row = Math.floor((y - reach) / TILE_SIZE); row * TILE_SIZE < y + reach; row++) {
      for (let col = Math.floor((x - reach) / TILE_SIZE); col * TILE_SIZE < x + reach; col++) {
        if (Math.hypot((col + 0.5) * TILE_SIZE - x, (row + 0.5) * TILE_SIZE - y) < reach) shutTile(closure, map, col, row);
      }
    }
    for (let j = i + 1; j < tanks.length; j++) {
      const dx = posX[tanks[j]] - x, dy = posY[tanks[j]] - y;
      const apart = Math.hypot(dx, dy);
      if (apart < 1 || apart >= bodyRadius[tank] + bodyRadius[tanks[j]] + 2 * bodyRadius[eid] - 2) continue;
      for (let row = Math.floor((Math.min(y, y + dy) - GAP) / TILE_SIZE); row * TILE_SIZE < Math.max(y, y + dy) + GAP; row++) {
        for (let col = Math.floor((Math.min(x, x + dx) - GAP) / TILE_SIZE); col * TILE_SIZE < Math.max(x, x + dx) + GAP; col++) {
          const cx = (col + 0.5) * TILE_SIZE - x, cy = (row + 0.5) * TILE_SIZE - y;
          const along = Math.max(0, Math.min(1, (cx * dx + cy * dy) / (apart * apart)));
          if (Math.hypot(cx - dx * along, cy - dy * along) < GAP) shutTile(closure, map, col, row);
        }
      }
    }
  }
}

export function reopen(map: MapData): void {
  while (shut.length > 0) map.walkable[shut.pop()!] = 1;
  busy = false;
}
