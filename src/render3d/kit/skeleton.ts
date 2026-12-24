import { BufferAttribute, BufferGeometry } from 'three';
import type { Sculpt } from './sdf';
import { S } from './surfaces';

/**
 * While `on`, shape helpers return one small triangle and builders skip their vertices: a model then has its joints, its
 * measurements and its animation, but no shape. Workers make the shapes; see `modelPool.ts`.
 * Helpers in model files that do real work begin with `if (skeleton.on) return stubShape(false)`, or `stubSculpt()`. One that
 * keeps shapes to use again must do so before it reads or fills its store.
 */
export const skeleton = { on: false };

export function runSkeleton<T>(build: () => T): T {
  skeleton.on = true;
  try { return build(); } finally { skeleton.on = false; }
}

/** Stand-in for a shape nobody will see. */
export function stubShape(indexed: boolean): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.of(0, 0, 0, 0.01, 0, 0, 0, 0, 0.01), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.of(0, 1, 0, 0, 1, 0, 0, 1, 0), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(3), 1));
  if (indexed) geometry.setIndex([0, 1, 2]);
  return geometry;
}

export function stubSculpt(): Sculpt { return { geometry: stubShape(true), surfaces: [S.chitin, S.chitin, S.chitin], occlusion: new Float32Array(3).fill(1) }; }
