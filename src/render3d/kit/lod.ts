import { BufferAttribute, type BufferGeometry } from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

/** Detail levels, from the full model to the one used for shadows and slow machines. */
export const enum Lod { Full = 0, Medium = 1, Light = 2 }
export interface LodRange { start: number; count: number }

const LEVELS = [
  { keep: 0.45, error: 0.02 },
  { keep: 0.16, error: 0.06 },
] as const;
const TRAIT_WEIGHTS = [0.35, 0.35, 0.35, 0.25, 0.25, 0.25];

let ready = false;
/** Models built before this resolves only have their full detail. */
export const simplifierReady: Promise<void> = MeshoptSimplifier.ready.then(() => { ready = MeshoptSimplifier.supported; });

/**
 * Append lighter versions of the model to its index buffer. All levels share the vertices, so switching
 * is only a different draw range. Each moving part is reduced alone and never fuses with its neighbour.
 */
export function buildLods(geometry: BufferGeometry): LodRange[] {
  const full = geometry.index!.array as Uint32Array;
  const ranges: LodRange[] = [{ start: 0, count: full.length }];
  if (!ready) return ranges;

  const position = geometry.getAttribute('position').array as Float32Array;
  const packed = geometry.getAttribute('normal').array;
  const color = geometry.getAttribute('aColor').array;
  const bone = geometry.getAttribute('aBone');
  const shape = geometry.getAttribute('aShape').array;
  const vertices = position.length / 3;
  const normal = new Float32Array(vertices * 3);
  const traits = new Float32Array(vertices * 6);
  const chamfer = new Uint8Array(vertices);
  for (let v = 0; v < vertices; v++) {
    chamfer[v] = shape[v * 4 + 2] > 127 ? 1 : 0;
    for (let k = 0; k < 3; k++) {
      traits[v * 6 + k] = normal[v * 3 + k] = packed[v * 4 + k] / 32767;
      traits[v * 6 + 3 + k] = color[v * 4 + k] / 255;
    }
  }

  const welded = MeshoptSimplifier.generatePositionRemap(position, 3);
  const byPart = new Map<number, number[]>();
  for (let i = 0; i < full.length; i += 3) {
    const part = bone.getX(full[i]);
    let list = byPart.get(part);
    if (!list) byPart.set(part, list = []);
    list.push(full[i], full[i + 1], full[i + 2]);
  }

  const chunks: Uint32Array[] = [full];
  let length = full.length;
  for (const level of LEVELS) {
    const start = length;
    for (const list of byPart.values()) {
      const target = Math.max(36, Math.floor((list.length * level.keep) / 3) * 3);
      const indices = new Uint32Array(list);
      let reduced: Uint32Array = indices;
      if (list.length > target) {
        [reduced] = MeshoptSimplifier.simplifyWithAttributes(indices, position, 3, traits, 6, TRAIT_WEIGHTS, null, target, level.error);
        // Bevelled plates have a separate vertex per face and barely shrink that way
        if (reduced.length > target * 1.3) reduced = simplifyHardSurface(indices, position, normal, chamfer, welded, target, level.error);
      }
      chunks.push(reduced);
      length += reduced.length;
    }
    ranges.push({ start, count: length - start });
  }

  const merged = new Uint32Array(length);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.length; }
  geometry.setIndex(new BufferAttribute(merged, 1));
  return ranges;
}

/** Reduce the bare shape, then give every corner the original vertex whose normal suits the new face best. */
function simplifyHardSurface(
  indices: Uint32Array, position: Float32Array, normal: Float32Array, chamfer: Uint8Array, welded: Uint32Array, target: number, error: number,
): Uint32Array {
  const twins = new Map<number, number[]>();
  const shape = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const at = welded[indices[i]];
    shape[i] = at;
    const list = twins.get(at);
    if (!list) twins.set(at, [indices[i]]); else if (!list.includes(indices[i])) list.push(indices[i]);
  }
  const [reduced] = MeshoptSimplifier.simplify(shape, position, 3, target, error, ['Prune']);
  const result = new Uint32Array(reduced.length);
  for (let i = 0; i < reduced.length; i += 3) {
    const a = reduced[i] * 3;
    const b = reduced[i + 1] * 3;
    const c = reduced[i + 2] * 3;
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    // A flat face must not pick up the worn look of the chamfer next to it
    const penalty = Math.hypot(nx, ny, nz) * 0.05;
    for (let k = 0; k < 3; k++) {
      let best = reduced[i + k];
      let bestFit = -Infinity;
      for (const twin of twins.get(best)!) {
        const fit = normal[twin * 3] * nx + normal[twin * 3 + 1] * ny + normal[twin * 3 + 2] * nz - chamfer[twin] * penalty;
        if (fit > bestFit) { bestFit = fit; best = twin; }
      }
      result[i + k] = best;
    }
  }
  return result;
}
