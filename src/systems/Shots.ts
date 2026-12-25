import { TILE_SIZE } from '../constants';
import { PACE, THRUST, timeToGo, type Missile, type Volley } from '../data/missiles';
import { FASTER } from '../data/castTimes';
import { bodyGap, gapToPoint } from '../ecs/bodies';
import { bodyRadius, faction, hpCurrent, isAir, loadedInto, posX, posY } from '../ecs/components';
import type { World } from '../ecs/world';
import { standReach, stowed } from './CargoSystem';

/**
 * The shots of all weapons between the muzzle and their target, as part of the state of a match: the live ones are packed in 0..shotCount - 1, oldest first.
 * A shot follows its target whatever that does. If the target dies, goes aboard something or jumps away, it flies on to where that was last (PointFallback):
 * a single hit is lost, a blast goes off there. Nobody takes a shot under way into account when choosing a target.
 */
const CAPACITY = 4096;

export let shotCount = 0;
/** A number of its own for every shot of a match, never used twice. */
export const shotId = new Uint32Array(CAPACITY);
/** Who fired it, or 0 once that is dead. */
export const shotFrom = new Int32Array(CAPACITY);
/** Whom it follows, or 0 once that is lost: then it only heads for shotToX/Y. */
export const shotTarget = new Int32Array(CAPACITY);
export const shotOwner = new Uint8Array(CAPACITY);
/** UnitType of the attacker (0 for a structure) and BuildingType (0 for a unit). */
export const shotWeapon = new Uint8Array(CAPACITY);
export const shotStructure = new Uint8Array(CAPACITY);
/** 1 for the weapon of the second form: landed Viking, Liberator over its zone, Thor with its Explosive Payload. */
export const shotForm = new Uint8Array(CAPACITY);
/** 1 if it was fired at a flyer. */
export const shotAir = new Uint8Array(CAPACITY);
/** 0, 1, 2... within its volley; for the glaive of a Mutalisk how often it has bounced. */
export const shotIndex = new Uint8Array(CAPACITY);
/** 0 while it waits for its turn in the volley: it leaves at shotLaunch and is not to be seen yet. */
export const shotAway = new Uint8Array(CAPACITY);
/** Seconds of the match. The arrival is reckoned afresh every tick, for the target moves. */
export const shotLaunch = new Float64Array(CAPACITY);
export const shotArrive = new Float64Array(CAPACITY);
/** Pixels: where it left (the edge of the attacker), where it is, and the middle of its target. */
export const shotFromX = new Float32Array(CAPACITY);
export const shotFromY = new Float32Array(CAPACITY);
export const shotX = new Float32Array(CAPACITY);
export const shotY = new Float32Array(CAPACITY);
export const shotToX = new Float32Array(CAPACITY);
export const shotToY = new Float32Array(CAPACITY);

/** What it does, for the rules: damage and bonus of this one shot, before upgrades and armour, and what every weapon level adds to them. */
export const shotDamage = new Float32Array(CAPACITY);
export const shotBonus = new Float32Array(CAPACITY);
export const shotVersus = new Int32Array(CAPACITY);
export const shotStep = new Float32Array(CAPACITY);
export const shotBonusStep = new Float32Array(CAPACITY);
/** Whom a glaive has hit before. */
export const shotSkipA = new Int32Array(CAPACITY);
export const shotSkipB = new Int32Array(CAPACITY);

const fromGeneration = new Uint32Array(CAPACITY);
const targetGeneration = new Uint32Array(CAPACITY);
const speed = new Float32Array(CAPACITY);
const lead = new Float32Array(CAPACITY);
/** Pixels that the target may be away when a later shot of the volley leaves; 0 for no limit. */
const within = new Float32Array(CAPACITY);
const channelled = new Uint8Array(CAPACITY);
const groundOnly = new Uint8Array(CAPACITY);
const missiles: (Missile | undefined)[] = new Array(CAPACITY).fill(undefined);

const FIELDS = [
  shotId, shotFrom, shotTarget, shotOwner, shotWeapon, shotStructure, shotForm, shotAir, shotIndex, shotAway, shotLaunch, shotArrive, shotFromX, shotFromY, shotX, shotY,
  shotToX, shotToY, shotDamage, shotBonus, shotVersus, shotStep, shotBonusStep, shotSkipA, shotSkipB, fromGeneration, targetGeneration, speed, lead, within,
  channelled, groundOnly,
];

let nextId = 1;
let match: World | null = null;

/** Shots belong to one match. */
export function resetShots(world: World | null = null): void {
  shotCount = 0;
  nextId = 1;
  match = world;
}

/**
 * Get a shot ready and return its place. It counts only after `send`: whatever hits at once is dealt with from here and never enters the list.
 * The caller sets what it does.
 */
export function load(world: World, from: number, target: number, volley: Volley, index: number, gameTime: number): number {
  if (match !== world) resetShots(world);
  const i = Math.min(shotCount, CAPACITY - 1);
  shotId[i] = nextId++;
  shotFrom[i] = from;
  shotTarget[i] = target;
  fromGeneration[i] = world.generation[from];
  targetGeneration[i] = world.generation[target];
  shotOwner[i] = faction[from];
  shotIndex[i] = index;
  shotAir[i] = isAir[target];
  shotSkipA[i] = shotSkipB[i] = 0;
  shotLaunch[i] = shotArrive[i] = gameTime + (volley.shots[index] ?? 0) / FASTER;
  channelled[i] = volley.channelled ? 1 : 0;
  groundOnly[i] = volley.groundOnly ? 1 : 0;
  within[i] = volley.within && index > 0 ? volley.within * TILE_SIZE + standReach(from) : 0;
  const { near } = volley;
  missiles[i] = near && bodyGap(from, target) <= near.within * TILE_SIZE ? near.missile : volley.missile;
  shotToX[i] = posX[target]; shotToY[i] = posY[target];
  const gunner = loadedInto[from] > 0 ? loadedInto[from] : from;
  muzzle(i, posX[from], posY[from], bodyRadius[gunner]);
  shotAway[i] = shotLaunch[i] <= gameTime ? 1 : 0;
  return i;
}

/** Another flight of the same shot, from a point on: the bounce of a glaive. */
export function passOn(world: World, i: number, target: number, x: number, y: number, gameTime: number): number {
  const next = Math.min(shotCount, CAPACITY - 1);
  copy(i, next);
  shotId[next] = nextId++;
  shotTarget[next] = target;
  targetGeneration[next] = world.generation[target];
  shotIndex[next] = shotIndex[i] + 1;
  shotAir[next] = isAir[target];
  shotLaunch[next] = gameTime;
  shotToX[next] = posX[target]; shotToY[next] = posY[target];
  muzzle(next, x, y, 0);
  return next;
}

/** Put the shot that was got ready last on its way. False when there is no room, which takes thousands of them: it hits at once then. */
export function send(i: number, gameTime: number): boolean {
  if (shotCount >= CAPACITY - 1) return false;
  shotCount++;
  shotArrive[i] = shotLaunch[i] + rest(i);
  if (shotAway[i] === 0) shotArrive[i] = Math.max(shotArrive[i], gameTime);
  return true;
}

export const flies = (i: number): boolean => missiles[i] !== undefined;

function muzzle(i: number, x: number, y: number, radius: number): void {
  const dx = shotToX[i] - x;
  const dy = shotToY[i] - y;
  const way = Math.hypot(dx, dy);
  const out = way > 0 ? Math.min(1, radius / way) : 0;
  shotX[i] = shotFromX[i] = x + dx * out;
  shotY[i] = shotFromY[i] = y + dy * out;
  const missile = missiles[i];
  speed[i] = (missile?.speed ?? 0) * PACE;
  lead[i] = (missile?.lead?.time ?? 0) / FASTER;
}

/** Pixels to the edge of the target, or to the point where it was. */
const left = (i: number): number => (shotTarget[i] > 0 ? gapToPoint(shotTarget[i], shotX[i], shotY[i]) : Math.hypot(shotToX[i] - shotX[i], shotToY[i] - shotY[i]));
const rest = (i: number): number => { const missile = missiles[i]; return missile ? timeToGo(missile, left(i), speed[i], lead[i]) : 0; };

function copy(from: number, to: number): void {
  for (const field of FIELDS) field[to] = field[from];
  missiles[to] = missiles[from];
}

/** Move every shot on, and let `hit` deal with those that arrive. */
export function flyShots(world: World, dt: number, gameTime: number, hit: (i: number) => void): void {
  if (match !== world) resetShots(world);
  const before = shotCount;
  let kept = 0;
  for (let i = 0; i < before; i++) {
    follow(world, i);
    if (shotAway[i] === 0) {
      if (gameTime < shotLaunch[i] - dt / 2) { if (kept !== i) copy(i, kept); kept++; continue; }
      if (!leaves(i)) continue;
      if (!flies(i)) { hit(i); continue; }
    } else if (advance(i, dt)) { hit(i); continue; }
    shotArrive[i] = gameTime + rest(i);
    if (kept !== i) copy(i, kept);
    kept++;
  }
  // Glaives that have just bounced stand behind the others
  for (let i = before; i < shotCount; i++, kept++) if (kept !== i) copy(i, kept);
  shotCount = kept;
}

function follow(world: World, i: number): void {
  const from = shotFrom[i];
  if (from > 0 && (world.generation[from] !== fromGeneration[i] || hpCurrent[from] <= 0)) shotFrom[i] = 0;
  const target = shotTarget[i];
  if (target <= 0) return;
  if (world.generation[target] !== targetGeneration[i] || hpCurrent[target] <= 0 || loadedInto[target] > 0) { shotTarget[i] = 0; return; }
  shotToX[i] = posX[target]; shotToY[i] = posY[target];
}

/** A later shot of a volley leaves only at a target that is still there. */
function leaves(i: number): boolean {
  const from = shotFrom[i];
  const target = shotTarget[i];
  if (target === 0 || (channelled[i] === 1 && (from === 0 || stowed(from))) || (groundOnly[i] === 1 && isAir[target] === 1)) return false;
  if (within[i] > 0 && (from > 0 ? bodyGap(from, target) : left(i)) > within[i]) return false;
  if (from > 0) muzzle(i, posX[from], posY[from], bodyRadius[loadedInto[from] > 0 ? loadedInto[from] : from]);
  shotAway[i] = 1;
  return true;
}

/** One tick of flight. True when it has arrived, to the nearest tick. */
function advance(i: number, dt: number): boolean {
  const missile = missiles[i];
  if (!missile) return true;
  const way = left(i);
  let step = 0;
  let time = dt;
  if (lead[i] > 0 && missile.lead) {
    const used = Math.min(time, lead[i]);
    step = (used * missile.lead.gain * PACE) / missile.lead.time;
    lead[i] = lead[i] - used < 1e-6 ? 0 : lead[i] - used;
    time -= used;
  }
  if (time > 0) {
    const { tail } = missile;
    const last = tail !== undefined && way - step <= tail.within * TILE_SIZE;
    const top = Math.max(speed[i], (last ? tail.top : missile.top ?? missile.speed) * PACE);
    const reached = Math.min(top, speed[i] + (last ? tail.acceleration : missile.acceleration ?? 0) * THRUST * time);
    step += ((speed[i] + reached) / 2) * time;
    speed[i] = reached;
  }
  const share = way > 0 ? Math.min(1, step / way) : 1;
  const dx = shotToX[i] - shotX[i];
  const dy = shotToY[i] - shotY[i];
  const middle = Math.hypot(dx, dy);
  if (middle > 0) {
    shotX[i] += (dx / middle) * way * share;
    shotY[i] += (dy / middle) * way * share;
  }
  return step >= way || rest(i) <= dt / 2;
}
