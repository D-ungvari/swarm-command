import type { ModelBuilder, Poses, Surface, Vec3 } from '../../../kit';
import { chip, T, type Rig } from './parts';

/**
 * The painted number of a structure. Every structure of a kind is the same mesh, so both digits carry all seven strokes, each a part
 * of its own, and the pose folds away the ones that the number does not need. A model has room for one number.
 */

const STROKES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
const PLACES = ['tens', 'ones'] as const;
const NAMES = PLACES.map((place) => STROKES.map((stroke) => `${place}${stroke}`));
/** Strokes of 0 to 9 as bits: A top, B and C right, D bottom, E and F left, G middle. */
const LIT = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111] as const;

/** Declares the parts. `at` is the middle of the number, on the surface it is painted on. */
export function declareNumber(b: ModelBuilder, at: Vec3, parent: string): void {
  // The strokes shrink into a point below the paint
  for (const place of NAMES) for (const name of place) b.part(name, [at[0], at[1] - 0.02, at[2]], parent);
}

/** Paints the strokes, `size` high, at the same `at`. */
export function paintNumber(rig: Rig, at: Vec3, size: number, surface: Surface = T.mark): void {
  const w = size * 0.6;
  const t = size * 0.13;
  NAMES.forEach((place, i) => {
    const x = at[0] + (i - 0.5) * size * 0.85;
    place.forEach((name, k) => {
      const across = k === 0 || k === 3 || k === 6;
      const right = k === 1 || k === 2 ? 1 : -1;
      const low = k === 2 || k === 4 ? 1 : -1;
      if (across) rig.on(name).add(chip(w, 0.01, t), surface, [x, at[1], at[2] + (k === 0 ? -1 : k === 3 ? 1 : 0) * (size - t) / 2]);
      else rig.on(name).add(chip(t, 0.01, size / 2), surface, [x + right * (w - t) / 2, at[1], at[2] + low * size / 4]);
    });
  });
}

/**
 * Shows the number that belongs to a seed: 1 to 97, no two alike among 97 entities made one after the other. The renderer makes the
 * seed as (entity * 73 mod 97) / 97, so the numbers are in no order: in order they would tell how much the enemy has made so far.
 */
export function showNumber(p: Poses, seed: number): void {
  const n = Math.round(seed * 97) % 97 || 97;
  for (let i = 0; i < 2; i++) {
    const bits = LIT[i === 0 ? Math.floor(n / 10) : n % 10];
    for (let k = 0; k < 7; k++) {
      const stroke = p[NAMES[i][k]];
      stroke.sx = stroke.sy = stroke.sz = (bits >> k) & 1 ? 1 : 0.001;
    }
  }
}
