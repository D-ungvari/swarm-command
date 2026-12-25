import type { MapData } from './MapData';
import { findPath, hasLineOfSight } from './Pathfinder';

/**
 * How far every tile is from one goal. The search runs backwards from there, and only as far as it has to for whoever has
 * asked so far. For everybody who is sent to the same place at once it is worked out a single time.
 */
class Field {
  private map!: MapData;
  private stamp = 0;
  private level = 0;
  private left = 0;
  private used = 0;
  private stamps = new Uint32Array(0);
  private cost = new Int32Array(0);
  private onward = new Int32Array(0);
  private settled = new Uint8Array(0);
  /** Tiles waiting at each cost, as chains through one pool: with steps of 10 and 14 there are never more than 15 costs open. */
  private readonly heads = new Int32Array(16);
  private tiles = new Int32Array(0);
  private chain = new Int32Array(0);

  aim(map: MapData, goal: number): void {
    const size = map.cols * map.rows;
    if (this.stamps.length < size) {
      this.stamps = new Uint32Array(size);
      if (trail.length < size) trail = new Int32Array(size);
      this.cost = new Int32Array(size);
      this.onward = new Int32Array(size);
      this.settled = new Uint8Array(size);
      this.tiles = new Int32Array(size * 8);
      this.chain = new Int32Array(size * 8);
      this.stamp = 0;
    }
    if (++this.stamp === 0xffffffff) { this.stamps.fill(0); this.stamp = 1; }
    this.map = map;
    this.heads.fill(-1);
    this.level = this.left = this.used = 0;
    this.offer(goal, 0, -1);
  }

  /** Whether a way leads from this tile to the goal. */
  reaches(tile: number): boolean {
    const { stamps, settled } = this;
    while (stamps[tile] !== this.stamp || settled[tile] === 0) {
      if (this.left === 0) return false;
      while (this.heads[this.level & 15] < 0) this.level++;
      const entry = this.heads[this.level & 15];
      this.heads[this.level & 15] = this.chain[entry];
      this.left--;
      const node = this.tiles[entry];
      if (settled[node] === 1) continue;
      settled[node] = 1;
      this.spread(node, this.level);
    }
    return true;
  }

  /** Ten for each straight step to the goal, 14 for each diagonal one. Only for tiles that it `reaches`. */
  from(tile: number): number { return this.cost[tile]; }

  /** The next tile on the way to the goal, or -1 there. Only for tiles that it `reaches`. */
  next(tile: number): number { return this.onward[tile]; }

  private spread(node: number, cost: number): void {
    const { cols, rows, walkable } = this.map;
    const col = node % cols;
    const row = (node - col) / cols;
    const up = row > 0 && walkable[node - cols] === 1, down = row < rows - 1 && walkable[node + cols] === 1;
    const left = col > 0 && walkable[node - 1] === 1, right = col < cols - 1 && walkable[node + 1] === 1;
    // Never cut a blocked corner
    if (up && left && walkable[node - cols - 1] === 1) this.offer(node - cols - 1, cost + 14, node);
    if (up && right && walkable[node - cols + 1] === 1) this.offer(node - cols + 1, cost + 14, node);
    if (down && left && walkable[node + cols - 1] === 1) this.offer(node + cols - 1, cost + 14, node);
    if (down && right && walkable[node + cols + 1] === 1) this.offer(node + cols + 1, cost + 14, node);
    if (up) this.offer(node - cols, cost + 10, node);
    if (left) this.offer(node - 1, cost + 10, node);
    if (right) this.offer(node + 1, cost + 10, node);
    if (down) this.offer(node + cols, cost + 10, node);
  }

  private offer(tile: number, cost: number, from: number): void {
    if (this.stamps[tile] !== this.stamp) { this.stamps[tile] = this.stamp; this.settled[tile] = 0; } else if (this.settled[tile] === 1 || cost >= this.cost[tile]) return;
    this.cost[tile] = cost;
    this.onward[tile] = from;
    const entry = this.used++;
    this.tiles[entry] = tile;
    this.chain[entry] = this.heads[cost & 15];
    this.heads[cost & 15] = entry;
    this.left++;
  }
}

type Way = Array<[number, number]>;
/**
 * One field for each width of body, since dug-in tanks close more ground for wide ones. `cutOff` is the ground of those who
 * cannot get to the goal, `ways` a few that were found for single units and lead around other corners than each other. */
interface Slot { field: Field; width: number; cutOff: boolean; ways: Way[] }
const fields: Slot[] = Array.from({ length: 8 }, () => ({ field: new Field(), width: -1, cutOff: false, ways: [] }));
function fieldFor(map: MapData, width: number, cutOff: boolean, goal: () => number): Slot | null {
  for (const slot of fields) {
    if (slot.width === width && slot.cutOff === cutOff) return slot;
    if (slot.width >= 0) continue;
    const tile = goal();
    if (map.walkable[tile] !== 1) return null;
    slot.width = width;
    slot.cutOff = cutOff;
    slot.ways.length = 0;
    slot.field.aim(map, tile);
    return slot;
  }
  return null;
}

/** Where the fields lead, and the ground as it was when they were begun. */
let aimedOn: MapData | null = null;
let aimedAt = -1;
let ground = new Uint8Array(0);
let inGroup = false;

/** What the searches of groups may cost in one tick, in tiles they look at: about two milliseconds. */
const ALLOWANCE = 12000;
/** What it may be overdrawn by for those who would take a long way round without a search. */
const RESERVE = 6000;
let allowance = ALLOWANCE;
let rough = false;

/** Whether the last way from `groupPath` only follows the others, and may be a detour for this one. */
export const isRough = (): boolean => rough;
/** The tile the present group is on its way to. */
export const groupGoal = (): number => aimedAt;
/** Whether the searches of this tick may go on. Counts what they look at and never the time, so equal matches stay equal. */
export const mayGoOn = (): boolean => allowance > 0;
export function nextTick(): void { allowance = ALLOWANCE; }

function changed(walkable: Uint8Array): boolean {
  for (let i = 0; i < walkable.length; i++) if (walkable[i] !== ground[i]) return true;
  return false;
}

/** While `send` runs, everybody who is sent somewhere is taken to belong to one group on its way to this tile. */
export function asGroup(map: MapData, goal: number, send: () => void): void {
  if (inGroup) { send(); return; }
  if (aimedOn !== map) { allowance = ALLOWANCE; ground = new Uint8Array(map.walkable.length); }
  if (aimedOn !== map || aimedAt !== goal || changed(map.walkable)) {
    aimedOn = map;
    aimedAt = goal;
    ground.set(map.walkable);
    for (const slot of fields) slot.width = -1;
  }
  inGroup = true;
  try { send(); } finally { inGroup = false; }
}

/** While `ask` runs, `groupPath` only answers with ways that others of the group have found, or null when none comes past. */
export function withKnownWays(ask: () => void): void {
  comparing = true;
  try { ask(); } finally { comparing = false; }
}
let comparing = false;
/** Counts the ways that are kept for others: whoever has got one since the last of them need not look again. */
export const waysFound = (): number => found;
let found = 0;

/**
 * Way for one of a group, as `findPath` gives it and as short, or null when the group is of no use to it. The width tells
 * the grids apart that bodies of different size see.
 */
export function groupPath(map: MapData, startCol: number, startRow: number, endCol: number, endRow: number, width: number): Array<[number, number]> | null {
  rough = false;
  if (!inGroup || aimedOn !== map) return null;
  const { walkable } = map;
  cols = map.cols;
  const start = startRow * cols + startCol;
  let end = endRow * cols + endCol;
  if (walkable[start] !== 1 || walkable[end] !== 1) return null;
  if (hasLineOfSight(startCol, startRow, endCol, endRow, map)) return start === end ? [] : [[endCol, endRow]];
  const goal = aimedAt;
  let slot = fieldFor(map, width, false, () => goal);
  if (slot && !slot.field.reaches(start)) {
    // The goal is shut off, as behind a wall of structures. Where the first one ends up is ground that the others get to as well
    slot = fieldFor(map, width, true, () => {
      const [col, row] = findPath(map, startCol, startRow, goal % cols, Math.floor(goal / cols)).at(-1) ?? [startCol, startRow];
      return row * cols + col;
    });
    if (!slot?.field.reaches(start)) return null;
    end = closestOn(slot.field, map, endCol, endRow);
    if (end === start) return [];
  }
  if (!slot || !slot.field.reaches(end)) return null;
  if (comparing) { const way = alongside(map, slot.ways, start, end, null); return way && tighten(way, start, map); }
  if (allowance <= 0) {
    rough = true;
    const count = downhill(map, slot.field, start, end);
    const way = alongside(map, slot.ways, start, end, count > 0 ? pull(count, map) : null);
    // Whoever would clearly go a long way round searches all the same, as long as there are not too many of them
    if (way && (allowance <= -RESERVE || lengthOf(start, way) < SUSPICIOUS + Math.max(octile(startCol - endCol, startRow - endRow), Math.abs(slot.field.from(start) - slot.field.from(end))) / 10)) return tighten(way, start, map);
    rough = false;
  }
  const own = search(map, slot.field, start, end);
  if (!own) return null;
  const known = alongside(map, slot.ways, start, end, null);
  const way = known && tighten(known, start, map);
  const gain = way ? lengthOf(start, way) - lengthOf(start, own) : Infinity;
  // Only ways that lead others somewhere new are worth keeping
  if (gain > NEWS && slot.ways.length < EXAMPLES) { slot.ways.push(own.slice()); found++; }
  return gain > 0 ? own : way;
}

/** A way is no shorter than the straight line, nor than what one end is farther from the goal than the other. This many tiles above that it may be a detour. */
const SUSPICIOUS = 4;
/** How many different ways of a group are kept for others to follow. */
const EXAMPLES = 8;
/** By how many tiles a way has to beat them to be kept too. */
const NEWS = 0.3;

/**
 * The shorter one of a unit's own way and those that others of the group have found, joined where it can be seen. That
 * keeps neighbours on the same side of whatever is between them and the goal where both sides are about as far.
 */
function alongside(map: MapData, ways: readonly Way[], start: number, end: number, own: Way | null): Way | null {
  let best = own;
  let least = own ? lengthOf(start, own) - 0.01 : Infinity;
  const col = start % cols, row = (start - col) / cols;
  const toCol = end % cols, toRow = (end - toCol) / cols;
  for (const way of ways) {
    let first = Math.min(way.length - 1, JOIN);
    while (first >= 0 && !hasLineOfSight(col, row, way[first][0], way[first][1], map)) first--;
    if (first < 0) continue;
    let last = first;
    while (last < way.length && !hasLineOfSight(way[last][0], way[last][1], toCol, toRow, map)) last++;
    if (last === way.length) continue;
    const length = lengthOf(start, way, first, last + 1) + Math.hypot(way[last][0] - toCol, way[last][1] - toRow);
    if (length >= least) continue;
    least = length;
    best = [...way.slice(first, last + 1), [toCol, toRow]];
  }
  return best;
}
/** Which corner of another way a unit may see at first. */
const JOIN = 3;

/** Of a way from a tile, or of one that begins and ends at certain corners of it. */
function lengthOf(start: number, way: Way, first = 0, after = way.length): number {
  let length = 0;
  let col = start % cols, row = Math.floor(start / cols);
  for (let i = first; i < after; i++) { length += Math.hypot(way[i][0] - col, way[i][1] - row); [col, row] = way[i]; }
  return length;
}

/** So near its spot a unit may bend off to it, in tiles. */
const BEND = 24;

/** Lay the way of the whole group into the trail, up to the first tile from where this unit's own spot can be seen. Returns how many tiles that is, 0 when there is none. */
function downhill(map: MapData, field: Field, start: number, end: number): number {
  const toCol = end % cols, toRow = (end - toCol) / cols;
  let count = 0;
  for (let tile = start; tile >= 0; tile = field.next(tile)) {
    const col = tile % cols, row = (tile - col) / cols;
    trail[count++] = tile;
    if (Math.abs(toCol - col) > BEND || Math.abs(toRow - row) > BEND || !hasLineOfSight(col, row, toCol, toRow, map)) continue;
    if (tile !== end) trail[count++] = end;
    return count;
  }
  return 0;
}

/** The tiles of a way before it is pulled straight. */
let trail = new Int32Array(0);

const sees = (from: number, to: number, map: MapData): boolean => {
  const a = trail[from], b = trail[to];
  return hasLineOfSight(a % cols, Math.floor(a / cols), b % cols, Math.floor(b / cols), map);
};

/** Leave out of the trail what can be skipped by walking straight, start included: feels ahead in leaps that double as long as it can see. */
function pull(count: number, map: MapData): Array<[number, number]> {
  const way: Array<[number, number]> = [];
  const end = count - 1;
  for (let at = 0; at < end;) {
    let reach = 1;
    while (at + reach < end && sees(at, Math.min(end, at + reach * 2), map)) reach *= 2;
    reach = Math.min(reach, end - at);
    for (let step = reach >> 1; step > 0; step >>= 1) if (at + reach + step <= end && sees(at, at + reach + step, map)) reach += step;
    at += reach;
    way.push([trail[at] % cols, Math.floor(trail[at] / cols)]);
  }
  return way;
}

/** The tile nearest to a spot that somebody on the ground of this field can get to, or -1. */
function closestOn(field: Field, map: MapData, col: number, row: number): number {
  let best = -1;
  let least = Infinity;
  for (let radius = 0; radius < map.cols && radius * 10 < least; radius++) {
    for (let r = Math.max(0, row - radius); r <= Math.min(map.rows - 1, row + radius); r++) {
      const edge = r === row - radius || r === row + radius;
      for (let c = col - radius; c <= col + radius; c += edge ? 1 : Math.max(1, radius * 2)) {
        const tile = r * map.cols + c;
        if (c < 0 || c >= map.cols || map.walkable[tile] !== 1) continue;
        const away = octile(c - col, r - row);
        if (away < least && field.reaches(tile)) { least = away; best = tile; }
      }
    }
  }
  return best;
}

function octile(dc: number, dr: number): number {
  const a = Math.abs(dc), b = Math.abs(dr);
  return a > b ? 10 * a + 4 * b : 10 * b + 4 * a;
}

/**
 * A* that knows how far every tile is from the group's goal. A way from one tile to another is never shorter than the
 * difference between the two, which leads it around everything that `findPath` would have to feel its way along.
 */
let stamps = new Uint32Array(0);
let closed = new Uint32Array(0);
let cost = new Int32Array(0);
let parent = new Int32Array(0);
let left = new Int32Array(0);
let waiting = new Int32Array(0);
let chain = new Int32Array(0);
/** One chain for each sum of way and estimate; a step adds at most 28 to it. */
const heads = new Int32Array(32);
let stamp = 0;
let used = 0;
let field: Field;
let endCol = 0, endRow = 0, cols = 0, beyond = 0;

function search(map: MapData, guide: Field, start: number, end: number): Array<[number, number]> | null {
  const size = map.cols * map.rows;
  if (stamps.length < size) {
    stamps = new Uint32Array(size);
    closed = new Uint32Array(size);
    cost = new Int32Array(size);
    parent = new Int32Array(size);
    left = new Int32Array(size);
    waiting = new Int32Array(size * 8);
    chain = new Int32Array(size * 8);
    stamp = 0;
  }
  if (++stamp === 0xffffffff) { stamps.fill(0); closed.fill(0); stamp = 1; }
  field = guide;
  endCol = end % cols;
  endRow = (end - endCol) / cols;
  beyond = field.from(end);
  used = 0;
  heads.fill(-1);
  const { walkable } = map;
  const { rows } = map;
  const startCol = start % cols, startRow = (start - startCol) / cols;
  const lineCol = endCol - startCol, lineRow = endRow - startRow;
  let level = estimate(start);
  offer(start, 0, -1);
  for (;;) {
    let empty = 0;
    while (heads[level & 31] < 0) { level++; if (++empty > 32) return null; }
    const entry = heads[level & 31];
    heads[level & 31] = chain[entry];
    const node = waiting[entry];
    if (closed[node] === stamp) continue;
    closed[node] = stamp;
    allowance--;
    if (node === end) break;
    const g = cost[node];
    const col = node % cols, row = (node - col) / cols;
    const up = row > 0 && walkable[node - cols] === 1, down = row < rows - 1 && walkable[node + cols] === 1;
    const back = col > 0 && walkable[node - 1] === 1, right = col < cols - 1 && walkable[node + 1] === 1;
    // What is offered last is tried first. Of equal ways the one along the straight line bends least
    const toCol = Math.sign(endCol - col), toRow = Math.sign(endRow - row);
    const off = (col - startCol) * lineRow - (row - startRow) * lineCol;
    const straightOff = Math.abs(endCol - col) > Math.abs(endRow - row) ? off + toCol * lineRow : off - toRow * lineCol;
    const slantFirst = Math.abs(off + toCol * lineRow - toRow * lineCol) <= Math.abs(straightOff);
    for (let pass = 0; pass < 2; pass++) {
      if ((pass === 0) === slantFirst) {
        if (up) offer(node - cols, g + 10, node);
        if (back) offer(node - 1, g + 10, node);
        if (right) offer(node + 1, g + 10, node);
        if (down) offer(node + cols, g + 10, node);
      } else {
        // Never cut a blocked corner
        if (up && back && walkable[node - cols - 1] === 1) offer(node - cols - 1, g + 14, node);
        if (up && right && walkable[node - cols + 1] === 1) offer(node - cols + 1, g + 14, node);
        if (down && back && walkable[node + cols - 1] === 1) offer(node + cols - 1, g + 14, node);
        if (down && right && walkable[node + cols + 1] === 1) offer(node + cols + 1, g + 14, node);
      }
    }
  }
  let count = 0;
  for (let tile = end; tile >= 0; tile = parent[tile]) trail[count++] = tile;
  trail.subarray(0, count).reverse();
  return tighten(pull(count, map), start, map);
}

/**
 * Of all the ways that are equally short on the grid some bend for no reason. Draw every corner in towards the straight
 * line between its neighbours, as far as both can still be seen from it.
 */
function tighten(way: Array<[number, number]>, start: number, map: MapData): Array<[number, number]> {
  for (let sweep = 0; sweep < 3; sweep++) {
    let fromCol = start % cols, fromRow = Math.floor(start / cols);
    let moved = false;
    for (let i = 0; i < way.length - 1; i++) {
      const [col, row] = way[i];
      const [toCol, toRow] = way[i + 1];
      if (hasLineOfSight(fromCol, fromRow, toCol, toRow, map)) { way.splice(i--, 1); moved = true; continue; }
      const dc = toCol - fromCol, dr = toRow - fromRow;
      const along = Math.max(0, Math.min(1, ((col - fromCol) * dc + (row - fromRow) * dr) / (dc * dc + dr * dr)));
      const inCol = fromCol + dc * along - col, inRow = fromRow + dr * along - row;
      let bestCol = col, bestRow = row;
      for (let step = 0.5, part = 0.5; step > 0.03; step /= 2) {
        const c = Math.round(col + inCol * part), r = Math.round(row + inRow * part);
        const clear = map.walkable[r * cols + c] === 1 && hasLineOfSight(fromCol, fromRow, c, r, map) && hasLineOfSight(c, r, toCol, toRow, map);
        if (clear) { bestCol = c; bestRow = r; }
        part += clear ? step / 2 : -step / 2;
      }
      if ((bestCol !== col || bestRow !== row) && Math.hypot(bestCol - fromCol, bestRow - fromRow) + Math.hypot(toCol - bestCol, toRow - bestRow) < Math.hypot(col - fromCol, row - fromRow) + Math.hypot(toCol - col, toRow - row)) {
        way[i] = [bestCol, bestRow];
        moved = true;
      }
      [fromCol, fromRow] = way[i];
    }
    if (!moved) break;
  }
  return way;
}

function estimate(tile: number): number {
  const col = tile % cols;
  const straight = octile(col - endCol, (tile - col) / cols - endRow);
  return field.reaches(tile) ? Math.max(straight, Math.abs(field.from(tile) - beyond)) : straight;
}

function offer(tile: number, g: number, from: number): void {
  if (closed[tile] === stamp || (stamps[tile] === stamp && g >= cost[tile])) return;
  if (stamps[tile] !== stamp) { stamps[tile] = stamp; left[tile] = estimate(tile); }
  cost[tile] = g;
  parent[tile] = from;
  const at = (g + left[tile]) & 31;
  const entry = used++;
  waiting[entry] = tile;
  chain[entry] = heads[at];
  heads[at] = entry;
}
