import { BufferAttribute, type BufferGeometry } from 'three';
import { modelAttribute } from './attributes';
import { computeLods, type LodInput, type LodRange, type LodResult } from './lodCore';

export { simplifierReady, type LodRange } from './lodCore';

/** Detail levels, from the full model to the one used for shadows and slow machines. */
export const enum Lod { Full = 0, Medium = 1, Light = 2 }

/** Append lighter versions of a model to its index buffer (see `computeLods`) and say where each level lies. Needs `simplifierReady`. */
export function buildLods(geometry: BufferGeometry): LodRange[] { return applyLods(geometry, computeLods(readLodInput(geometry))); }

export function applyLods(geometry: BufferGeometry, result: LodResult): LodRange[] {
  appendVertices(geometry, result);
  geometry.setIndex(new BufferAttribute(result.index, 1));
  return result.ranges;
}

export function readLodInput(geometry: BufferGeometry): LodInput {
  const bone = geometry.getAttribute('aBone');
  const part = new Uint8Array(bone.count);
  for (let i = 0; i < part.length; i++) part[i] = bone.getX(i);
  return {
    index: geometry.index!.array as LodInput['index'],
    position: geometry.getAttribute('position').array as Float32Array,
    normal: geometry.getAttribute('normal').array as Int8Array,
    color: geometry.getAttribute('aColor').array as Uint8Array,
    shape: geometry.getAttribute('aShape').array as Uint8Array,
    part,
  };
}

function appendVertices(geometry: BufferGeometry, extra: LodResult): void {
  const count = extra.source.length;
  if (count === 0) return;
  const first = geometry.getAttribute('position').count;
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize;
    const old = attribute.array;
    const grown = new (old.constructor as new (length: number) => typeof old)(old.length + count * size);
    grown.set(old);
    const from = name === 'position' ? extra.place : extra.source;
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < size; k++) {
        grown[old.length + i * size + k] = name === 'normal' ? extra.normal[i * 4 + k] : old[from[i] * size + k];
      }
    }
    // The new faces are no longer the plate their sample lay on: no borders, seams or worn edges
    if (name === 'aFace') grown.fill(0, first * size);
    if (name === 'aShape') for (let i = first; i < first + count; i++) grown[i * size + 2] = 0;
    geometry.setAttribute(name, modelAttribute(name, grown, size, attribute.normalized));
  }
}
