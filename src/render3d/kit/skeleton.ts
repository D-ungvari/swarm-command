import { BufferAttribute, BufferGeometry } from 'three';

/**
 * While `on`, shape helpers return one small triangle and builders skip their vertices: a model then has its joints, its
 * measurements and its animation, but no shape. Workers make the shapes; see `modelPool.ts`. A shape that a model file keeps
 * for the next model must not come from a stubbed helper.
 */
export const skeleton = { on: false };

/** Stand-in for a shape nobody will see. */
export function stubShape(indexed: boolean): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.of(0, 0, 0, 0.01, 0, 0, 0, 0, 0.01), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.of(0, 1, 0, 0, 1, 0, 0, 1, 0), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(3), 1));
  if (indexed) geometry.setIndex([0, 1, 2]);
  return geometry;
}
