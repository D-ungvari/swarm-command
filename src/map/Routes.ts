import { ARRIVAL_THRESHOLD, MAX_ENTITIES, TILE_SIZE } from '../constants';
import { bodyRadius, hpCurrent, isAir, jumpToX, jumpToY, movePathIndex, pathLengths, posX, posY, setPath, waypointX, waypointY } from '../ecs/components';
import { jumping, jumpsCliffs } from '../ecs/jumping';
import { findNearestWalkableTile, type MapData, tileToWorld, worldToTile } from './MapData';
import { findPath } from './Pathfinder';
import { asGroup, groupGoal, groupPath, isRough, mayGoOn, nextTick, waysFound, withKnownWays } from './SharedField';
import { closeAlong, closeForBody, reopen, standsInside } from './TankGround';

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
  // On ground that is closed for the others it sees another grid than they do
  const path = walkTo(eid, x, y, map, standsInside() ? -1 : bodyRadius[eid]);
  reopen(map);
  // Hemmed in by tanks: squeeze out as well as it goes
  return path.length > 0 || Math.hypot(x - posX[eid], y - posY[eid]) < 2 * TILE_SIZE ? path : walkTo(eid, x, y, map);
}

/** `width` names the grid as it is now, for a group that is sent off together; -1 when this unit alone sees it so. */
export function walkTo(eid: number, x: number, y: number, map: MapData, width = 0): Array<[number, number]> {
  // Over a cliff the way begins where it will land
  const from = jumping(eid) ? worldToTile(jumpToX[eid], jumpToY[eid]) : worldToTile(posX[eid], posY[eid]);
  const wanted = worldToTile(x, y);
  const to = open(map, wanted.col, wanted.row) ? wanted : findNearestWalkableTile(map, wanted.col, wanted.row, from) ?? wanted;
  const exact = to.col === wanted.col && to.row === wanted.row;
  const centre = tileToWorld(to.col, to.row);
  const goal: [number, number] = exact ? [x, y] : [centre.x, centre.y];
  if (from.col === to.col && from.row === to.row) return !exact && Math.hypot(goal[0] - posX[eid], goal[1] - posY[eid]) < TILE_SIZE / 2 ? [] : [goal];
  const jumps = jumpsCliffs(eid);
  const shared = width < 0 || jumps ? null : groupPath(map, from.col, from.row, to.col, to.row, width);
  if (comparing && !shared) return [];
  if (shared && !comparing) {
    if (found !== waysFound()) { found = waysFound(); ofLastFound = sent.length; }
    sent.push(eid);
    if (isRough()) askAgain(eid, map, goal);
  }
  const tiles = shared ?? findPath(map, from.col, from.row, to.col, to.row, jumps);
  if (tiles.length === 0) return [];
  const path = tiles.map(([col, row]) => { const at = tileToWorld(col, row); return [at.x, at.y] as [number, number]; });
  const [col, row] = tiles[tiles.length - 1];
  if (exact && col === to.col && row === to.row) path[path.length - 1] = goal;
  // It stands on the first corner already: passing it would cost the tick in which it is to set off
  if (path.length > 1 && !jumping(eid) && Math.hypot(path[0][0] - posX[eid], path[0][1] - posY[eid]) < ARRIVAL_THRESHOLD) path.shift();
  return path;
}

/** Way for a walker to any spot from which the edge of a structure is within `reach` of its middle. Empty when no way leads any closer. */
export function routeBeside(eid: number, structure: number, reach: number, map: MapData): Array<[number, number]> {
  const from = worldToTile(posX[eid], posY[eid]);
  const to = worldToTile(posX[structure], posY[structure]);
  // From the middle of a tile next to it, corners included, a last step leads up to the wall
  const beside = { half: bodyRadius[structure] / TILE_SIZE, x: posX[structure] / TILE_SIZE, y: posY[structure] / TILE_SIZE, reach: Math.max(reach / TILE_SIZE, 0.71) };
  const closed = closeForBody(eid, map);
  const tiles = findPath(map, from.col, from.row, to.col, to.row, jumpsCliffs(eid), beside);
  if (closed) reopen(map);
  return tiles.map(([col, row]) => { const at = tileToWorld(col, row); return [at.x, at.y]; });
}

/** Put a unit on its way. False when there is none. */
export function sendTo(eid: number, x: number, y: number, map: MapData): boolean {
  const path = routeTo(eid, x, y, map);
  if (path.length === 0) return false;
  setPath(eid, path);
  return true;
}

/** The members of the present group that have got a way so far. */
const sent: number[] = [];
/** Who among them found a way that is new to all before it. */
let ofLastFound = 0;
let found = 0;
let comparing = false;

/**
 * While `send` runs, everybody who is sent somewhere belongs to one group on its way to this tile. The first ones cannot
 * know what the others will find, so in the end all of them look once more whether one of those ways is shorter. That
 * also keeps them on the same side of an obstacle.
 */
export function sendTogether(map: MapData, goal: number, send: () => void): void {
  asGroup(map, goal, () => {
    sent.length = ofLastFound = 0;
    send();
    comparing = true;
    withKnownWays(() => {
      for (let i = 0; i < ofLastFound; i++) if (movePathIndex[sent[i]] >= 0) shorten(sent[i], pathLengths[sent[i]] - 1, map, 1, 1);
    });
    comparing = false;
  });
}

/** Those who set off along the way of their group and are still to get one of their own, in the order they were sent. */
const asking = new Int32Array(MAX_ENTITIES);
const isAsking = new Uint8Array(MAX_ENTITIES);
/** Where their group goes, and the end of their own way. */
const groupTo = new Int32Array(MAX_ENTITIES);
const askedX = new Float32Array(MAX_ENTITIES);
const askedY = new Float32Array(MAX_ENTITIES);
let askers = 0;
let askedOn: MapData | null = null;
/** A unit only changes its way for one that is this much shorter, and still shorter when it would have to turn for it. */
const WORTHWHILE = TILE_SIZE;
const WORTH_A_TURN = 2.5 * TILE_SIZE;
/** Cosine of 20 degrees, a turn that nobody sees in units that have just set off. */
const SAME_HEADING = 0.94;

function askAgain(eid: number, map: MapData, [x, y]: [number, number]): void {
  if (askedOn !== map) { askedOn = map; askers = 0; isAsking.fill(0); }
  groupTo[eid] = groupGoal();
  askedX[eid] = x;
  askedY[eid] = y;
  if (isAsking[eid] === 1) return;
  isAsking[eid] = 1;
  asking[askers++] = eid;
}

/** Runs every tick before the units walk: as many of them get their own way as fits, those with the same goal together. */
export function betterWays(map: MapData): void {
  if (askedOn === map && askers > 0 && mayGoOn()) asGroup(map, groupTo[asking[0]], () => { improve(map); });
  nextTick();
}

function improve(map: MapData): void {
  const goal = groupGoal();
  const count = askers;
  askers = 0;
  for (let i = 0; i < count; i++) {
    const eid = asking[i];
    if (groupTo[eid] !== goal || !mayGoOn()) { asking[askers++] = eid; continue; }
    const end = pathLengths[eid] - 1;
    // Whoever has been sent elsewhere since then, or has arrived, asks no longer
    if (hpCurrent[eid] > 0 && movePathIndex[eid] >= 0 && movePathIndex[eid] <= end && waypointX(eid, end) === askedX[eid] && waypointY(eid, end) === askedY[eid]) shorten(eid, end, map, WORTHWHILE, WORTH_A_TURN);
    isAsking[eid] = 0;
  }
}

/** Give a unit another way to where it is going if that is shorter by so much, and by so much when it would have to turn for it. */
function shorten(eid: number, end: number, map: MapData, worthwhile: number, worthATurn: number): void {
  let left = 0;
  let x = posX[eid], y = posY[eid];
  for (let i = movePathIndex[eid]; i <= end; i++) {
    left += Math.hypot(waypointX(eid, i) - x, waypointY(eid, i) - y);
    x = waypointX(eid, i);
    y = waypointY(eid, i);
  }
  const way = routeTo(eid, x, y, map);
  let own = 0;
  let fromX = posX[eid], fromY = posY[eid];
  for (const [toX, toY] of way) { own += Math.hypot(toX - fromX, toY - fromY); fromX = toX; fromY = toY; }
  // A way that ends elsewhere is no better
  if (way.length === 0 || Math.hypot(fromX - x, fromY - y) >= 1) return;
  const nowX = waypointX(eid, movePathIndex[eid]) - posX[eid], nowY = waypointY(eid, movePathIndex[eid]) - posY[eid];
  const thenX = way[0][0] - posX[eid], thenY = way[0][1] - posY[eid];
  const turns = nowX * thenX + nowY * thenY < SAME_HEADING * Math.hypot(nowX, nowY) * Math.hypot(thenX, thenY);
  if (own < left - (turns ? worthATurn : worthwhile)) setPath(eid, way);
}
