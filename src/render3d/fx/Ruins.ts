import type { AnimState, Model } from '../kit';
import type { InstanceLook, ModelField } from '../ModelField';
import { formOf, sizeOf } from '../growth';
import type { CombatEffects } from './CombatEffects';

/** Seconds until a wreck lies: small ones fall at once, the largest within this time. */
const FALL = 1.15;
const FALL_SMALL = 0.7;
/** The wreck then sinks away and is gone by this age. */
const GONE = 2.6;
/** The place smoulders this long. */
const SMOULDER = 6;
/** Share of the fall at which the weight hits the ground. */
const IMPACT = 0.5;
const BLASTS = 4;
/** What still stands after the death pose is pushed below this share of the height. */
const LEFT_STANDING = 0.3;
/** The same for walls: a hall that keeps its shape would still pass for a hall. */
const LEFT_OF_WALLS = 0.17;
/** Share of the model that counts as its hull. */
const HULL = 0.85;
/** Every so many vertices are asked how high they lie. */
const SAMPLE = 64;

export const enum Stuff { Steel, Growth, Rock }

interface Ruin {
  model: Model | null;
  /** What a Zerg structure was still growing in. */
  egg: Model | null;
  x: number; y: number; z: number; yaw: number;
  /** Height of the ground below; differs from y for something shot out of the sky. */
  floor: number;
  start: number; fall: number; seed: number;
  faction: number; stuff: Stuff;
  /** Half its width in tiles. */
  size: number;
  alt: number; build: number;
  /** Model height at which an unfinished structure ends. */
  clip: number;
  /** Lifted off when it died: comes down while it dies. */
  flying: boolean;
  blasts: number;
  hit: boolean;
}

const smooth = (t: number): number => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };
const fraction = (v: number): number => v - Math.floor(v);

/** Height a model still has at the end of its own death pose; models without one keep all of it. */
const fallen = new WeakMap<Model, { top: number; posed: boolean }>();

export function fallenHeight(model: Model, state: AnimState): { top: number; posed: boolean } {
  const known = fallen.get(model);
  if (known) return known;
  const size = model.partCount * 12;
  const alive = new Float32Array(size);
  const dead = new Float32Array(size);
  const death = state.death;
  state.death = 0;
  model.write(alive, 0, state, 0, 0, 0, 0, 0, 0, 1);
  state.death = 1;
  model.write(dead, 0, state, 0, 0, 0, 0, 0, 0, 1);
  state.death = death;
  let moved = 0;
  for (let i = 0; i < size; i++) moved = Math.max(moved, Math.abs(alive[i] - dead[i]));
  const position = model.geometry.getAttribute('position');
  const bone = model.geometry.getAttribute('aBone');
  const heights: number[] = [];
  for (let i = 0; i < position.count; i += SAMPLE) {
    const m = Math.round(bone.getX(i)) * 12;
    heights.push(dead[m + 4] * position.getX(i) + dead[m + 5] * position.getY(i) + dead[m + 6] * position.getZ(i) + dead[m + 7]);
  }
  // Of the hull: masts and towers may stick out of the wreck
  heights.sort((a, b) => a - b);
  const top = heights[Math.floor((heights.length - 1) * HULL)] ?? 0;
  const result = { top: Math.min(top, model.meta.height * 1.2), posed: moved > 0.05 };
  fallen.set(model, result);
  return result;
}

/**
 * Structures that were destroyed. The rules free the ground at once, so the wreck breaks at its seams, falls and is gone within
 * seconds; only the mark on the ground stays.
 */
export class Ruins {
  private readonly pool: Ruin[] = Array.from({ length: 20 }, () => ({
    model: null, egg: null, x: 0, y: 0, z: 0, yaw: 0, floor: 0, start: 0, fall: 1, seed: 0, faction: 0, stuff: Stuff.Steel, size: 1, alt: 0, build: 1, clip: 0, flying: false, blasts: 0, hit: false,
  }));
  private next = 0;
  private readonly at = { x: 0, y: 0, z: 0 };

  add(model: Model, x: number, y: number, z: number, floor: number, yaw: number, faction: number, stuff: Stuff, size: number, time: number, seed: number, alt: number, build: number, flying: boolean, egg: Model | null = null): void {
    const r = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    r.model = model;
    r.egg = egg;
    r.x = x; r.y = y; r.z = z; r.yaw = yaw; r.floor = floor;
    r.faction = faction; r.stuff = stuff; r.size = size;
    r.start = time;
    r.fall = size < 0.9 ? FALL_SMALL : FALL;
    r.seed = seed;
    r.alt = alt;
    r.build = build;
    r.clip = build < 1 && stuff === Stuff.Steel ? Math.max(0.06, build * model.meta.height * 1.02) : 0;
    r.flying = flying;
    r.blasts = 0;
    r.hit = false;
  }

  render(time: number, dt: number, models: ModelField, effects: CombatEffects, reset: (seed: number) => AnimState, dress: (faction: number) => { -readonly [K in keyof InstanceLook]: InstanceLook[K] }): void {
    for (const r of this.pool) {
      if (!r.model) continue;
      const age = time - r.start;
      if (age < -1 || age > SMOULDER) { r.model = null; continue; }
      if (age >= 0) this.effectsOf(r, age, dt, effects);
      if (age > GONE) continue;
      const { model } = r;
      const height = r.clip > 0 ? Math.min(r.clip, model.meta.height) : model.meta.height;
      const fallen = fallenHeight(model, reset(r.seed));
      const s = reset(r.seed);
      const u = Math.max(0, age) / r.fall;
      s.death = Math.min(1, u);
      s.health = 0.05;
      const young = r.stuff === Stuff.Growth && r.build < 1;
      s.build = young ? formOf(r.build) : r.build;
      const crash = Math.min(1, u / IMPACT);
      s.alt = r.flying ? r.alt * (1 - crash * crash) : r.alt;
      const look = dress(r.faction);
      if (r.clip > 0) look.clipY = r.y + r.clip;
      // Its lights go out and it chars while it burns
      look.shimmer = (r.stuff === Stuff.Growth ? -0.8 : -0.9) * smooth(u * 1.4);
      const gone = Math.max(0, (age - r.fall) / (GONE - r.fall));
      look.fade = smooth((gone - 0.2) / 0.8);
      // What the pose leaves standing breaks through into the cellar
      const steel = r.stuff !== Stuff.Growth;
      const left = steel ? LEFT_OF_WALLS : LEFT_STANDING;
      const top = Math.min(height, fallen.top);
      const drop = smooth((u - 0.22) / 0.78) * Math.max(0, top - height * left) + gone * gone * height * (left + 0.15);
      const tilt = (fallen.posed ? (steel ? 0.6 : 0) : 1) * smooth((u - 0.1) / 0.7);
      const side = r.seed < 0.5 ? -1 : 1;
      const rattle = Math.sin(age * 60) * 0.012 * (1 - Math.min(1, u));
      const y = r.flying ? r.y + (r.floor - r.y) * crash * crash : r.y;
      models.add(model, s, r.x, y - drop, r.z, r.yaw, look, young ? sizeOf(r.build) : 1, tilt * 0.12, side * tilt * (0.12 + 0.08 * r.seed) + rattle);
      if (!r.egg) continue;
      const shell = reset(r.seed);
      shell.build = r.build;
      shell.death = Math.min(1, u * 1.4);
      models.add(r.egg, shell, r.x, y - gone * 0.3, r.z, 0, look, (r.size * 2) / 3);
    }
  }

  private effectsOf(r: Ruin, age: number, dt: number, effects: CombatEffects): void {
    const { size, floor, x, z, stuff } = r;
    const height = Math.max(0.4, (r.model?.meta.height ?? 1) * r.build);
    const { at } = this;
    if (r.blasts === 0) effects.ruinMark(x, z, size, stuff);
    const blasts = size < 0.9 ? 1 : size < 1.4 ? 3 : BLASTS;
    // One seam after the other, most of them on the side of the camera
    while (r.blasts < blasts && age >= r.blasts * r.fall * 0.13) {
      const i = r.blasts++;
      const a = (i * 0.38 + r.seed) * Math.PI * 1.25 - 0.3;
      at.x = x + Math.cos(a) * size * 0.72;
      at.z = z + Math.sin(a) * size * 0.62;
      at.y = r.y + height * (0.2 + 0.45 * fraction(r.seed * 7 + i * 0.62));
      effects.seamBreaks(at, size, stuff, at.x - x, at.z - z);
    }
    if (!r.hit && age >= r.fall * IMPACT) {
      r.hit = true;
      at.x = x; at.z = z;
      at.y = floor + height * 0.3;
      effects.ruinFalls(at, size, stuff, floor);
    }
    effects.smoulder(x, floor, z, size, stuff, age / SMOULDER, dt);
  }
}
