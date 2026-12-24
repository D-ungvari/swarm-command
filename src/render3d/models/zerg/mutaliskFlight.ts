import { type AnimState } from '../../kit';

/**
 * What a flying body needs beyond the state of the moment: how long ago it stopped, how the turn runs down the tail. Animators are
 * shared by all units of a kind, so a small table keeps the last frames of each one, found again by its seed and distance flown.
 * A unit that was not drawn for a while starts from the steady state of its present motion.
 */
export const enum Late {
  /** Speed as the heavy body feels it: above `move` right after stopping, below it when setting off. */
  Move = 0,
  /** The same for the tail, later still. */
  Tail = 1,
  /** Turn rate felt by the body, then by the root, middle and tip of the tail. */
  Turn = 2,
}
const FIELDS = 6;
const SEEDS = 97;
/** Units that share a seed. */
const TWINS = 4;
const LONGEST_GAP = 0.25;
/** Tiles per second no Mutalisk ever reaches; a larger step belongs to another unit. */
const FASTEST = 12;

const seen = new Float64Array(SEEDS * TWINS).fill(-1e9);
const flown = new Float32Array(SEEDS * TWINS);
/** Speed, turn rate and `move` when last seen: twins that have flown equally far are told apart by them. */
const pace = new Float32Array(SEEDS * TWINS);
const turned = new Float32Array(SEEDS * TWINS);
const moved = new Float32Array(SEEDS * TWINS);
/** Distance flown starts again here. */
const LAP = 4096;
/** Six values per unit; read with the offset from `follow`. */
export const late = new Float32Array(SEEDS * TWINS * FIELDS);

const share = (dt: number, seconds: number): number => 1 - Math.exp(-dt / seconds);

/** Bring the memory of this unit up to the present; returns its offset in `late`. */
export function follow(s: AnimState): number {
  const first = (Math.round(s.seed * SEEDS) % SEEDS) * TWINS;
  let slot = -1;
  let oldest = first;
  let closest = Infinity;
  let step = 0;
  for (let i = first; i < first + TWINS; i++) {
    if (seen[i] < seen[oldest]) oldest = i;
    const dt = s.time - seen[i];
    if (dt < 0 || dt > LONGEST_GAP) continue;
    let way = s.stride - flown[i];
    if (way < -LAP / 2) way += LAP;
    if (way < -1e-3 || way > dt * FASTEST + 1e-3) continue;
    const change = Math.abs(way - pace[i] * dt) * 4 + Math.abs(s.turn - turned[i]) + Math.abs(s.move - moved[i]);
    // Already drawn at this moment: the same unit only if nothing about it differs (a paused game)
    if (change >= closest || (dt < 1e-6 && change > 1e-3)) continue;
    closest = change;
    slot = i;
    step = way;
  }
  if (slot < 0) {
    slot = oldest;
    pace[slot] = 0;
    const at = slot * FIELDS;
    late[at] = late[at + 1] = s.move;
    for (let k = 2; k < FIELDS; k++) late[at + k] = s.turn;
  } else {
    const dt = s.time - seen[slot];
    const at = slot * FIELDS;
    if (dt > 1e-6) pace[slot] = step / dt;
    late[at] += (s.move - late[at]) * share(dt, s.move < late[at] ? 0.34 : 0.26);
    late[at + 1] += (late[at] - late[at + 1]) * share(dt, 0.3);
    late[at + 2] += (s.turn - late[at + 2]) * share(dt, 0.15);
    for (let k = 3; k < FIELDS; k++) late[at + k] += (late[at + k - 1] - late[at + k]) * share(dt, 0.14);
  }
  seen[slot] = s.time;
  flown[slot] = s.stride;
  turned[slot] = s.turn;
  moved[slot] = s.move;
  return slot * FIELDS;
}

/** Share of a wing beat spent on the way down: short and hard against a slower recovery. */
const DOWN = 0.38;
const part = (phase: number): number => phase - Math.floor(phase);

/** Wing height over one beat: 1 at the top, -1 at the bottom. */
export function wingHeight(phase: number): number {
  const t = part(phase);
  return t < DOWN ? Math.cos((Math.PI * t) / DOWN) : -Math.cos((Math.PI * (t - DOWN)) / (1 - DOWN));
}

/** Air under the wing: 1 in the middle of the down-stroke, slightly negative while it rises. */
export function wingLoad(phase: number): number {
  const t = part(phase);
  return t < DOWN ? Math.sin((Math.PI * t) / DOWN) : -0.45 * Math.sin((Math.PI * (t - DOWN)) / (1 - DOWN));
}

/** 0..1: how far the wing is drawn in on its way up. */
export function wingFold(phase: number): number {
  const t = part(phase);
  return t < DOWN ? 0 : Math.sin((Math.PI * (t - DOWN)) / (1 - DOWN));
}

const roll = (n: number): number => { const v = Math.sin(n * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };

/** -1..1: rests on one point for a while, then moves quickly to another, as a head does that looks round. */
export function glance(time: number, hold: number, seed: number): number {
  const t = time / hold + seed * 13;
  const i = Math.floor(t);
  const u = Math.min(1, (t - i) * (hold / 0.32));
  const from = roll(i + seed * 91);
  return from + (roll(i + 1 + seed * 91) - from) * u * u * (3 - 2 * u);
}

/** Seconds since a habit last began that repeats every `every` seconds. */
export function sinceHabit(time: number, every: number, offset: number): number {
  const t = time / every + offset;
  return (t - Math.floor(t)) * every;
}
