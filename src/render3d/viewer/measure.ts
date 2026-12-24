import type { AnimState, Model } from '../kit';
import { type Facts, restState, stateAt } from './poses';

/** Corners of a model by the part that carries them, so that motion can be followed without a screen. */
class Skin {
  readonly count: number;
  private readonly position: ArrayLike<number>;
  /** Two parts per corner and the share of the second. */
  private readonly first: Uint16Array;
  private readonly second: Uint16Array;
  private readonly share: Float32Array;
  readonly owner: Uint16Array;
  private readonly matrices: Float32Array;

  constructor(private readonly model: Model) {
    const position = model.geometry.getAttribute('position');
    const bone = model.geometry.getAttribute('aBone');
    this.count = position.count;
    this.position = position.array;
    this.first = new Uint16Array(this.count);
    this.second = new Uint16Array(this.count);
    this.share = new Float32Array(this.count);
    this.owner = new Uint16Array(this.count);
    for (let i = 0; i < this.count; i++) {
      this.first[i] = bone.getX(i);
      this.second[i] = bone.getY(i);
      this.share[i] = bone.getZ(i);
      this.owner[i] = this.share[i] > 0.5 ? this.second[i] : this.first[i];
    }
    this.matrices = new Float32Array(model.partCount * 12);
  }

  /** Pose the model with its origin `forward` tiles along +Z. */
  pose(state: AnimState, forward = 0): void { this.model.write(this.matrices, 0, state, 0, 0, forward, 0, 0, 0, 1); }

  /** Coordinate `axis` (0 x, 1 y, 2 z) of a corner in the present pose. */
  at(i: number, axis: number): number {
    const from = (part: number): number => {
      const o = part * 12 + axis * 4;
      const m = this.matrices;
      return m[o] * this.position[i * 3] + m[o + 1] * this.position[i * 3 + 1] + m[o + 2] * this.position[i * 3 + 2] + m[o + 3];
    };
    const w = this.share[i];
    return w > 0.001 ? from(this.first[i]) * (1 - w) + from(this.second[i]) * w : from(this.first[i]);
  }
}

export interface Foot {
  part: string;
  /** Ground covered by the planted foot as a share of the ground covered by the body: 0 stands still, 1 is dragged along. */
  slide: number;
  /** Share of the time on the ground. */
  stance: number;
  /** Highest lift in tiles. */
  lift: number;
  /** Lowest height of the sole; should be about 0. */
  floor: number;
}

export interface Gait {
  feet: Foot[];
  /** Ground covered until the feet repeat their motion; 0 when they do not. */
  strideLength: number;
}

const STEPS = 480;
/** Parts that never come closer to the ground than this are not feet. */
const NEAR_GROUND = 0.12;

/** A track that runs in a loop snaps back by one link now and then. Nobody sees that, and it is no slide. */
const jumps = (move: Float32Array, i: number, step: number): boolean =>
  move[i] > step * 2.5 && (move[i - 1] ?? 0) < move[i] / 2 && (move[i + 1] ?? 0) < move[i] / 2;

/** Steps after which a signal repeats itself; 0 when it does not. */
function repeatAfter(signal: Float32Array): number {
  let low = Infinity;
  let high = -Infinity;
  for (const v of signal) { low = Math.min(low, v); high = Math.max(high, v); }
  const half = signal.length >> 1;
  const unlike = (lag: number): number => {
    let sum = 0;
    for (let i = 0; i < half; i++) sum += Math.abs(signal[i] - signal[i + lag]);
    return sum / half / (high - low);
  };
  for (let lag = 6, before = unlike(5), here = unlike(6); lag < half; lag++) {
    const after = unlike(lag + 1);
    if (here < 0.08 && here <= before && here < after) return lag;
    before = here;
    here = after;
  }
  return 0;
}

/** Walks a model over the ground at its real speed and follows the sole of every foot. */
export function measureGait(model: Model, facts: Facts, pose = 'walk'): Gait {
  const none: Gait = { feet: [], strideLength: 0 };
  if (facts.speed <= 0 || (model.meta.hover ?? 0) > 0) return none;
  const skin = new Skin(model);
  const distance = Math.max(5, model.meta.radius * 10);
  const forward = (i: number): number => (distance * i) / STEPS;
  const set = (i: number): void => skin.pose(stateAt(pose, forward(i) / facts.speed, facts), forward(i));

  // A rough first walk finds the corners that ever come near the lowest point of their part
  const parts = model.partCount;
  const lowest = new Float32Array(skin.count).fill(Infinity);
  const floor = new Float32Array(parts).fill(Infinity);
  for (let i = 0; i < STEPS; i += 8) {
    set(i);
    for (let v = 0; v < skin.count; v++) {
      const y = skin.at(v, 1);
      if (y < lowest[v]) lowest[v] = y;
      if (y < floor[skin.owner[v]]) floor[skin.owner[v]] = y;
    }
  }
  const soles = new Map<number, number[]>();
  for (let v = 0; v < skin.count; v++) {
    const part = skin.owner[v];
    if (floor[part] > NEAR_GROUND || lowest[v] > floor[part] + 0.05) continue;
    if (!soles.has(part)) soles.set(part, []);
    soles.get(part)!.push(v);
  }
  // Of a leg only its last part on the ground counts
  const touching = [...soles.keys()];
  for (const part of touching) {
    for (let up = model.parts[part].parent; up >= 0; up = model.parts[up].parent) soles.delete(up);
  }

  const tracks = [...soles].map(([part, corners]) => ({
    part, corners, height: new Float32Array(STEPS), move: new Float32Array(STEPS), ahead: new Float32Array(STEPS), side: new Float32Array(STEPS),
  }));
  const sole = new Int32Array(tracks.length);
  const x = new Float32Array(tracks.length);
  const z = new Float32Array(tracks.length);
  for (let i = 0; i < STEPS; i++) {
    set(i);
    tracks.forEach((track, k) => {
      if (i > 0) track.move[i - 1] = Math.hypot(skin.at(sole[k], 0) - x[k], skin.at(sole[k], 2) - z[k]);
      let low = Infinity;
      for (const v of track.corners) {
        const y = skin.at(v, 1);
        if (y < low) { low = y; sole[k] = v; }
      }
      track.height[i] = low;
      x[k] = skin.at(sole[k], 0);
      z[k] = skin.at(sole[k], 2);
      track.ahead[i] = skin.at(track.corners[0], 2) - forward(i);
      track.side[i] = skin.at(track.corners[0], 0);
    });
  }

  const feet: Foot[] = [];
  let strideLength = 0;
  let widest = 0;
  for (const track of tracks) {
    const ground = Math.min(...track.height);
    const lift = Math.max(...track.height) - ground;
    const swing = Math.max(...track.ahead) - Math.min(...track.ahead) + Math.max(...track.side) - Math.min(...track.side);
    // What hangs still under the body is belly or tail
    if (lift < 0.015 && swing < 0.03) continue;
    // A sole that dips into the ground stands on it all the while
    const planted = Math.max(0.012, ground + Math.max(0.008, lift * 0.12));
    let slide = 0;
    let stance = 0;
    for (let i = 0; i < STEPS; i++) {
      if (track.height[i] > planted) continue;
      stance++;
      if (i < STEPS - 1 && track.height[i + 1] <= planted && !jumps(track.move, i, distance / STEPS)) slide += track.move[i];
    }
    if (swing > widest) { widest = swing; strideLength = forward(repeatAfter(track.ahead)); }
    feet.push({ part: model.parts[track.part].name, slide: slide / distance, stance: stance / STEPS, lift, floor: ground });
  }
  feet.sort((a, b) => b.slide - a.slide);
  return { feet, strideLength };
}

export interface Reach {
  /** The striking part, the one furthest forward of those that move into the blow. */
  part: string;
  /** Tiles from the origin to its tip at contact: the value for `meta.strikeReach`. */
  atContact: number;
  /** Furthest it ever gets, and when. Contact and peak should be the same moment. */
  furthest: number;
  furthestAt: number;
}

/** How far forward the weapon reaches when the blow lands. Null when nothing moves forward. */
export function measureReach(model: Model, facts: Facts, pose = 'attack'): Reach | null {
  const skin = new Skin(model);
  const tips = (state: AnimState): Float32Array => {
    const tip = new Float32Array(model.partCount).fill(-Infinity);
    skin.pose(state);
    for (let v = 0; v < skin.count; v++) tip[skin.owner[v]] = Math.max(tip[skin.owner[v]], skin.at(v, 2));
    return tip;
  };
  const ready = restState(facts.contactAt);
  ready.combat = 1;
  ready.alt = pose === 'altattack' ? 1 : 0;
  ready.attackPeriod = facts.attackPeriod;
  ready.contactAt = facts.contactAt;
  const before = tips(ready);
  const landed = tips(stateAt(pose, facts.contactAt, facts));
  let weapon = -1;
  landed.forEach((tip, part) => { if (tip - before[part] > 0.015 && (weapon < 0 || tip > landed[weapon])) weapon = part; });
  if (weapon < 0) return null;
  let furthest = -Infinity;
  let furthestAt = 0;
  for (let i = 0; i <= 90; i++) {
    const t = (facts.attackPeriod * i) / 90;
    const tip = tips(stateAt(pose, t, facts))[weapon];
    if (tip > furthest + 1e-4) { furthest = tip; furthestAt = t; }
  }
  if (landed[weapon] >= furthest - 1e-3) { furthest = landed[weapon]; furthestAt = facts.contactAt; }
  return { part: model.parts[weapon].name, atContact: landed[weapon], furthest, furthestAt };
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

export function describeGait({ feet, strideLength }: Gait, facts: Facts): string {
  if (feet.length === 0) return 'feet: none on the ground';
  const mean = feet.reduce((sum, foot) => sum + foot.slide, 0) / feet.length;
  const pace = strideLength > 0 ? `stride ${strideLength.toFixed(2)} tiles, ${(facts.speed / strideLength).toFixed(1)} cycles/s` : 'no regular cycle';
  const list = feet.slice(0, 8).map((f) => `${f.part} ${percent(f.slide)} (on ground ${percent(f.stance)}, lift ${f.lift.toFixed(2)}${Math.abs(f.floor) > 0.03 ? `, sole down to ${f.floor.toFixed(2)}` : ''})`);
  return `foot slide: mean ${percent(mean)}, worst ${percent(feet[0].slide)} of the stride [aim: under 5%]; ${pace}\n  ${list.join('; ')}`;
}

export function describeReach(reach: Reach | null, facts: Facts, strikeReach: number | undefined): string {
  if (!reach) return `reach: nothing moves forward at contact (${facts.contactAt.toFixed(3)} s)`;
  const set = strikeReach === undefined ? 'meta.strikeReach is not set' : `meta.strikeReach is ${strikeReach.toFixed(2)}`;
  const late = Math.abs(reach.furthestAt - facts.contactAt) > 0.04 ? `  ! furthest ${reach.furthest.toFixed(2)} only at ${reach.furthestAt.toFixed(3)} s` : '';
  return `reach at contact (${facts.contactAt.toFixed(3)} s): ${reach.atContact.toFixed(2)} tiles, ${reach.part}; ${set}${late}`;
}
