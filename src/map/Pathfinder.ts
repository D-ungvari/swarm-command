import { isCliffFace } from './Cliffs';
import { type MapData, setPathfinderInvalidator } from './MapData';

/**
 * A* over the tile grid with reusable typed-array scratch space, followed by string pulling so
 * units walk straight lines instead of 45° staircases. No allocation happens during the search.
 */

let capacity = 0;
let gScore = new Float32Array(0);
let parent = new Int32Array(0);
let visitedStamp = new Uint32Array(0);
let closedStamp = new Uint32Array(0);
let heap = new Int32Array(0);
let heapScore = new Float32Array(0);
let heapSize = 0;
let stamp = 0;
/** Bumped whenever the walkable grid changes; lets callers drop cached routes. */
let gridRevision = 0;

setPathfinderInvalidator(() => { gridRevision++; });

export function pathGridRevision(): number {
  return gridRevision;
}

const SQRT2 = Math.SQRT2;

function ensureCapacity(size: number): void {
  if (size <= capacity) return;
  capacity = size;
  gScore = new Float32Array(size);
  parent = new Int32Array(size);
  visitedStamp = new Uint32Array(size);
  closedStamp = new Uint32Array(size);
  heap = new Int32Array(size * 8);
  heapScore = new Float32Array(size * 8);
}

function push(node: number, score: number): void {
  let i = heapSize++;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (heapScore[up] <= score) break;
    heap[i] = heap[up];
    heapScore[i] = heapScore[up];
    i = up;
  }
  heap[i] = node;
  heapScore[i] = score;
}

function pop(): number {
  const top = heap[0];
  heapSize--;
  if (heapSize > 0) {
    const node = heap[heapSize];
    const score = heapScore[heapSize];
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= heapSize) break;
      if (child + 1 < heapSize && heapScore[child + 1] < heapScore[child]) child++;
      if (heapScore[child] >= score) break;
      heap[i] = heap[child];
      heapScore[i] = heapScore[child];
      i = child;
    }
    heap[i] = node;
    heapScore[i] = score;
  }
  return top;
}

function isOpen(map: MapData, col: number, row: number, cliffJump: boolean): boolean {
  if (col < 0 || col >= map.cols || row < 0 || row >= map.rows) return false;
  return map.walkable[row * map.cols + col] === 1 || (cliffJump && isCliffFace(map, col, row));
}

/** What a jump costs on top of its length, in tiles: nobody leaps along the edge of a cliff when walking beside it is as short. */
const JUMP_COST = 1;

/**
 * Find a path from (startCol, startRow) to (endCol, endRow).
 * Returns array of [col, row] waypoints (excluding start). When the goal is blocked or cut off, the
 * path leads to the closest tile that can be reached, as in SC2. Returns [] when no step helps.
 * With cliffJump the way may lead over the faces of cliffs, as for Reapers, but never ends on one.
 * With beside, any tile whose middle is that close to the square around the goal will do: a structure behind a cliff or a wall
 * may well be open to attack from another side.
 */
export function findPath(
  map: MapData,
  startCol: number,
  startRow: number,
  endCol: number,
  endRow: number,
  cliffJump = false,
  beside?: { half: number; x: number; y: number; reach: number },
): Array<[number, number]> {
  const { cols, rows, walkable } = map;
  startCol = clamp(startCol, 0, cols - 1);
  startRow = clamp(startRow, 0, rows - 1);
  endCol = clamp(endCol, 0, cols - 1);
  endRow = clamp(endRow, 0, rows - 1);
  /** Tiles still missing to the goal. */
  const left = (col: number, row: number): number => (beside
    ? Math.max(0, Math.hypot(Math.max(0, Math.abs(col + 0.5 - beside.x) - beside.half), Math.max(0, Math.abs(row + 0.5 - beside.y) - beside.half)) - beside.reach)
    : octile(col - endCol, row - endRow));
  if (beside ? left(startCol, startRow) === 0 : startCol === endCol && startRow === endRow) return [];
  if (!beside && hasLineOfSight(startCol, startRow, endCol, endRow, map)) return [[endCol, endRow]];

  // Searching for a blocked tile would flood the whole map: aim for the open tile beside it
  if (!beside && !isOpen(map, endCol, endRow, false)) {
    const open = nearestOpenTile(map, endCol, endRow, startCol, startRow);
    if (open >= 0) {
      endCol = open % cols;
      endRow = (open - endCol) / cols;
      if (startCol === endCol && startRow === endRow) return [];
      if (hasLineOfSight(startCol, startRow, endCol, endRow, map)) return [[endCol, endRow]];
    }
  }

  ensureCapacity(cols * rows);
  if (++stamp === 0xffffffff) { visitedStamp.fill(0); closedStamp.fill(0); stamp = 1; }
  heapSize = 0;

  const start = startRow * cols + startCol;
  const goal = endRow * cols + endCol;
  gScore[start] = 0;
  parent[start] = -1;
  visitedStamp[start] = stamp;
  let best = start;
  let bestH = left(startCol, startRow);
  push(start, bestH);
  let found = -1;

  while (heapSize > 0) {
    const node = pop();
    if (closedStamp[node] === stamp) continue;
    closedStamp[node] = stamp;
    const col = node % cols;
    const row = (node - col) / cols;
    const h = left(col, row);
    if (beside ? h === 0 && map.walkable[node] === 1 : node === goal) { found = node; break; }
    if (h < bestH && (!cliffJump || map.walkable[node] === 1)) { bestH = h; best = node; }

    if (!beside && !cliffJump && col > 0 && row > 0 && col < cols - 1 && row < rows - 1) {
      // The same neighbours in the same order as below, without a look at the edge of the map for each
      const g = gScore[node];
      const up = walkable[node - cols] === 1, left = walkable[node - 1] === 1, right = walkable[node + 1] === 1, down = walkable[node + cols] === 1;
      if (up && left && walkable[node - cols - 1] === 1) reach(node, node - cols - 1, g + SQRT2, octile(col - 1 - endCol, row - 1 - endRow));
      if (up) reach(node, node - cols, g + 1, octile(col - endCol, row - 1 - endRow));
      if (up && right && walkable[node - cols + 1] === 1) reach(node, node - cols + 1, g + SQRT2, octile(col + 1 - endCol, row - 1 - endRow));
      if (left) reach(node, node - 1, g + 1, octile(col - 1 - endCol, row - endRow));
      if (right) reach(node, node + 1, g + 1, octile(col + 1 - endCol, row - endRow));
      if (down && left && walkable[node + cols - 1] === 1) reach(node, node + cols - 1, g + SQRT2, octile(col - 1 - endCol, row + 1 - endRow));
      if (down) reach(node, node + cols, g + 1, octile(col - endCol, row + 1 - endRow));
      if (down && right && walkable[node + cols + 1] === 1) reach(node, node + cols + 1, g + SQRT2, octile(col + 1 - endCol, row + 1 - endRow));
      continue;
    }
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const c = col + dc;
        const r = row + dr;
        if (!isOpen(map, c, r, cliffJump)) continue;
        // Never cut a blocked corner
        if (dc !== 0 && dr !== 0 && (!isOpen(map, c, row, cliffJump) || !isOpen(map, col, r, cliffJump))) continue;
        const next = r * cols + c;
        reach(node, next, gScore[node] + (dc !== 0 && dr !== 0 ? SQRT2 : 1) + (cliffJump && walkable[next] !== 1 ? JUMP_COST : 0), left(c, r));
      }
    }
  }

  let node = found >= 0 ? found : best;
  if (node === start) return [];
  const raw: Array<[number, number]> = [];
  while (node !== -1) {
    const col = node % cols;
    raw.push([col, (node - col) / cols]);
    node = parent[node];
  }
  raw.reverse();
  return pullString(raw, map, cliffJump);
}

/** A step from one tile to the next, from where so much is still missing to the goal. */
function reach(node: number, next: number, g: number, missing: number): void {
  if (closedStamp[next] === stamp || (visitedStamp[next] === stamp && g >= gScore[next])) return;
  visitedStamp[next] = stamp;
  gScore[next] = g;
  parent[next] = node;
  push(next, g + missing);
}

/** Open tile closest to a blocked goal, on the walker's side when several are equally close. -1 when none is near. */
function nearestOpenTile(map: MapData, col: number, row: number, fromCol: number, fromRow: number): number {
  let best = -1;
  let bestCost = Infinity;
  for (let radius = 1; radius <= 10 && radius <= bestCost; radius++) {
    for (let r = row - radius; r <= row + radius; r++) {
      const edge = r === row - radius || r === row + radius;
      for (let c = col - radius; c <= col + radius; c += edge ? 1 : radius * 2) {
        if (!isOpen(map, c, r, false)) continue;
        const cost = Math.hypot(c - col, r - row) + Math.hypot(c - fromCol, r - fromRow) * 1e-3;
        if (cost < bestCost) { bestCost = cost; best = r * map.cols + c; }
      }
    }
  }
  return best;
}

function octile(dc: number, dr: number): number {
  const a = Math.abs(dc);
  const b = Math.abs(dr);
  return a > b ? a + (SQRT2 - 1) * b : b + (SQRT2 - 1) * a;
}

/** Drop every waypoint that can be skipped by walking straight. Result excludes the start tile. */
function pullString(path: Array<[number, number]>, map: MapData, cliffJump: boolean): Array<[number, number]> {
  const result: Array<[number, number]> = [];
  let anchor = 0;
  while (anchor < path.length - 1) {
    let furthest = anchor + 1;
    // A jump may be pulled straight, but none added
    let jumps = cliffJump && map.walkable[path[furthest][1] * map.cols + path[furthest][0]] !== 1;
    for (let test = anchor + 2; test < path.length; test++) {
      jumps ||= cliffJump && map.walkable[path[test][1] * map.cols + path[test][0]] !== 1;
      if (!hasLineOfSight(path[anchor][0], path[anchor][1], path[test][0], path[test][1], map, jumps)) break;
      furthest = test;
    }
    result.push(path[furthest]);
    anchor = furthest;
  }
  return result;
}

/** Every tile the straight line touches must be open, corners included. */
export function hasLineOfSight(c0: number, r0: number, c1: number, r1: number, map: MapData, cliffJump = false): boolean {
  let col = c0;
  let row = r0;
  const dc = Math.abs(c1 - c0);
  const dr = Math.abs(r1 - r0);
  const sc = c1 > c0 ? 1 : -1;
  const sr = r1 > r0 ? 1 : -1;
  let error = dc - dr;
  let steps = 1 + dc + dr;
  const { cols, rows, walkable } = map;
  if (!cliffJump && c0 >= 0 && r0 >= 0 && c0 < cols && r0 < rows && c1 >= 0 && r1 >= 0 && c1 < cols && r1 < rows) {
    // Between two tiles of the map a line never leaves it, so that nothing has to be asked but the grid
    const end = r1 * cols + c1, down = sr * cols;
    for (let tile = r0 * cols + c0; steps-- > 0;) {
      if (walkable[tile] !== 1) return false;
      if (error > 0) {
        tile += sc;
        error -= dr * 2;
      } else if (error < 0) {
        tile += down;
        error += dc * 2;
      } else {
        if (tile === end) return true;
        if (walkable[tile + sc] !== 1 || walkable[tile + down] !== 1) return false;
        tile += sc + down;
        error += (dc - dr) * 2;
        steps--;
      }
    }
    return true;
  }
  while (steps-- > 0) {
    if (!isOpen(map, col, row, cliffJump)) return false;
    if (error > 0) {
      col += sc;
      error -= dr * 2;
    } else if (error < 0) {
      row += sr;
      error += dc * 2;
    } else {
      if (col === c1 && row === r1) return true;
      if (!isOpen(map, col + sc, row, cliffJump) || !isOpen(map, col, row + sr, cliffJump)) return false;
      col += sc;
      row += sr;
      error += (dc - dr) * 2;
      steps--;
    }
  }
  return true;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
