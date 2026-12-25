import { TILE_SIZE } from '../constants';
import { isAir, jumpToX, jumpToY, posX, posY, setPath } from '../ecs/components';
import { jumping, jumpsCliffs } from '../ecs/jumping';
import { findNearestWalkableTile, type MapData, tileToWorld, worldToTile } from './MapData';
import { findPath } from './Pathfinder';
import { closeAlong, closeForBody, reopen } from './TankGround';

const open = (map: MapData, col: number, row: number): boolean =>
  col >= 0 && row >= 0 && col < map.cols && row < map.rows && map.walkable[row * map.cols + col] === 1;

/** Whether every tile a straight line touches is open ground. */
function clearLine(map: MapData, x0: number, y0: number, x1: number, y1: number): boolean {
  let col = Math.floor(x0 / TILE_SIZE);
  let row = Math.floor(y0 / TILE_SIZE);
  const endCol = Math.floor(x1 / TILE_SIZE);
  const endRow = Math.floor(y1 / TILE_SIZE);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const stepCol = Math.sign(dx);
  const stepRow = Math.sign(dy);
  const perCol = dx === 0 ? Infinity : Math.abs(TILE_SIZE / dx);
  const perRow = dy === 0 ? Infinity : Math.abs(TILE_SIZE / dy);
  let nextCol = dx === 0 ? Infinity : (stepCol > 0 ? (col + 1) * TILE_SIZE - x0 : x0 - col * TILE_SIZE) / Math.abs(dx);
  let nextRow = dy === 0 ? Infinity : (stepRow > 0 ? (row + 1) * TILE_SIZE - y0 : y0 - row * TILE_SIZE) / Math.abs(dy);
  for (let left = Math.abs(endCol - col) + Math.abs(endRow - row); ; left--) {
    if (!open(map, col, row)) return false;
    if (left <= 0) return true;
    if (nextCol < nextRow) { nextCol += perCol; col += stepCol; } else { nextRow += perRow; row += stepRow; }
  }
}

/** Whether a body this wide can walk straight from one point to another. */
export function clearWalk(map: MapData, x0: number, y0: number, x1: number, y1: number, radius: number): boolean {
  const length = Math.hypot(x1 - x0, y1 - y0);
  if (length < 1) return true;
  // Paths may lead through gaps one tile wide, so nobody counts as wider than that
  const side = Math.min(radius, TILE_SIZE * 0.45) / length;
  const ox = -(y1 - y0) * side;
  const oy = (x1 - x0) * side;
  return clearLine(map, x0 + ox, y0 + oy, x1 + ox, y1 + oy) && clearLine(map, x0 - ox, y0 - oy, x1 - ox, y1 - oy);
}

/** The same for one particular unit, which may be too wide to get between two dug-in tanks. */
export function clearWalkFor(eid: number, map: MapData, x0: number, y0: number, x1: number, y1: number, radius: number): boolean {
  if (!clearWalk(map, x0, y0, x1, y1, radius)) return false;
  if (!closeAlong(eid, map, x0, y0, x1, y1)) return true;
  const clear = clearWalk(map, x0, y0, x1, y1, radius);
  reopen(map);
  return clear;
}

/**
 * Way for a unit from where it is to a point. Flyers go straight. Walkers end on the exact point,
 * or on the nearest open tile if something solid is there. Empty when no way leads any closer.
 */
export function routeTo(eid: number, x: number, y: number, map: MapData): Array<[number, number]> {
  if (isAir[eid] === 1) return [[x, y]];
  if (!closeForBody(eid, map)) return walkTo(eid, x, y, map);
  const path = walkTo(eid, x, y, map);
  reopen(map);
  // Hemmed in by tanks: squeeze out as well as it goes
  return path.length > 0 || Math.hypot(x - posX[eid], y - posY[eid]) < 2 * TILE_SIZE ? path : walkTo(eid, x, y, map);
}

function walkTo(eid: number, x: number, y: number, map: MapData): Array<[number, number]> {
  // Over a cliff the way begins where it will land
  const from = jumping(eid) ? worldToTile(jumpToX[eid], jumpToY[eid]) : worldToTile(posX[eid], posY[eid]);
  const wanted = worldToTile(x, y);
  const to = open(map, wanted.col, wanted.row) ? wanted : findNearestWalkableTile(map, wanted.col, wanted.row, from) ?? wanted;
  const exact = to.col === wanted.col && to.row === wanted.row;
  const centre = tileToWorld(to.col, to.row);
  const goal: [number, number] = exact ? [x, y] : [centre.x, centre.y];
  if (from.col === to.col && from.row === to.row) return !exact && Math.hypot(goal[0] - posX[eid], goal[1] - posY[eid]) < TILE_SIZE / 2 ? [] : [goal];
  const tiles = findPath(map, from.col, from.row, to.col, to.row, jumpsCliffs(eid));
  if (tiles.length === 0) return [];
  const path = tiles.map(([col, row]) => { const at = tileToWorld(col, row); return [at.x, at.y] as [number, number]; });
  const [col, row] = tiles[tiles.length - 1];
  if (exact && col === to.col && row === to.row) path[path.length - 1] = goal;
  return path;
}

/** Put a unit on its way. False when there is none. */
export function sendTo(eid: number, x: number, y: number, map: MapData): boolean {
  const path = routeTo(eid, x, y, map);
  if (path.length === 0) return false;
  setPath(eid, path);
  return true;
}
