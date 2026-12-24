import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { cylinder, horn, lathe, S, tint, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { between, fuse, HALF_PI, type Patch } from './parts';

/** Pieces shared by the two mining machines. */

export const YELLOW = tint(S.hazard, 0xd9981c, { rough: 0.5 });
export const AMBER = tint(S.lightWarm, 0xff8a1c, { glow: 2.6 });
export const LAMP = tint(S.lightWarm, 0xffe2a8, { glow: 2.6 });
export const FLAME = tint(S.lightWarm, 0xff8a30, { glow: 3.2 });
export const FLAME_CORE = tint(S.lightWarm, 0xffe0a0, { glow: 5 });
export const CRYSTAL = tint(S.lightBlue, 0x3f9fe8, { glow: 0.5, rough: 0.1, metal: 0.15 });
export const CRYSTAL_PALE = tint(S.lightBlue, 0x8fd4ff, { glow: 0.65, rough: 0.1, metal: 0.1 });

/** Strip between two rings of equal length; smooth around, hard against its neighbour. */
function strip(a: readonly Vec3[], b: readonly Vec3[], edgeA: number, edgeB: number): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const n = a.length;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b].flat()), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(n * 2).map((_, i) => (i < n ? edgeA : edgeB)), 1));
  const index: number[] = [];
  for (let i = 0; i < n - 1; i++) index.push(i, i + 1, n + i, i + 1, n + i + 1, n + i);
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Conical mining bit along +Z: one screw thread with an undercut step, base at z = 0. */
export function drillBit(r: number, length: number, turns = 5, segments = 16): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const pitch = length / turns;
  const crest: Vec3[] = [];
  const root: Vec3[] = [];
  const next: Vec3[] = [];
  const radius = (z: number): number => r * Math.max(0, 1 - z / length) ** 0.82;
  const at = (z: number, a: number, depth: number): Vec3 => {
    const c = Math.max(0, Math.min(length, z));
    const q = radius(c) * depth;
    return [Math.cos(a) * q, Math.sin(a) * q, c];
  };
  for (let i = 0; i <= (turns + 1) * segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const z = (i / segments - 1) * pitch;
    crest.push(at(z, a, 1));
    root.push(at(z + pitch * 0.16, a, 0.72));
    next.push(at(z + pitch, a, 1));
  }
  return fuse([[strip(crest, root, 1, 0)], [strip(root, next, 0, 0.6)]]);
}

/** Armoured hose with clamps along its length. */
export function hose(points: readonly Vec3[], r: number, bands = 5, segments = 7): readonly [BufferGeometry, BufferGeometry] {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const band = cylinder(r * 1.3, r * 1.3, r * 1.1, segments + 1, 0).rotateX(HALF_PI);
  const rings = Array.from({ length: bands }, (_, i) => {
    const u = bands === 1 ? 0.5 : i / (bands - 1);
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    return [band, between([p.x - t.x, p.y - t.y, p.z - t.z], [p.x + t.x, p.y + t.y, p.z + t.z])] as const;
  });
  return [horn(points, r, r, segments, (points.length - 1) * 3), fuse(rings)];
}

/** Six-sided crystal along Y with uneven bevelled tips. */
export function shard(r: number, h: number): BufferGeometry {
  return lathe([[0, -h * 0.5], [r * 0.72, -h * 0.36], [r, h * 0.12], [r * 0.82, h * 0.28], [0, h * 0.5]], 6, true);
}

/** Handrail: a bar on two posts, running along X, standing up in +Y. */
export function handle(w: number, h: number, r = 0.007): BufferGeometry {
  return horn([[-w / 2, 0, 0], [-w / 2, h * 0.8, 0], [-w * 0.36, h, 0], [w * 0.36, h, 0], [w / 2, h * 0.8, 0], [w / 2, 0, 0]], r, r, 4, 9);
}

/** Plain box for slats and marks too small to need a chamfer. */
export function slab(w: number, h: number, d: number): BufferGeometry {
  return new BoxGeometry(w, h, d);
}

/** Tilted slats stacked along Y, facing +Z. */
export function grille(w: number, h: number, n: number, depth = 0.014): BufferGeometry {
  const pitch = h / n;
  return fuse(Array.from({ length: n }, (_, i) => [slab(w, pitch * 0.45, depth), { at: [0, (i + 0.5) * pitch - h / 2, 0], rot: [0.5, 0, 0] }] as const));
}

/** Rivet heads facing +Y. */
export function rivets(points: readonly Vec3[], r = 0.007): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const head = lathe([[r, 0], [r * 0.65, r * 0.8], [0, r * 0.8]], 6, true);
  return fuse(points.map((at) => [head, { at }] as const));
}

/** Inner face of a surface, one-sided: from outside the near half vanishes and the far half shows, like glass. */
export function inward(patch: Patch, u: readonly [number, number], v: readonly [number, number], nu: number, nv: number): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) position.push(...patch(u[0] + (u[1] - u[0]) * (i / nu), v[0] + (v[1] - v[0]) * (j / nv)));
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const c = a + nu + 1;
      index.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export const CHIPS = tint(S.lightWarm, 0xffd890, { glow: 4 });

/** Glowing chips that fly off a cutting tool: a ragged star around the origin. */
export function chips(r: number, length: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const chip = cylinder(0, 0.006, length, 3, 0);
  return fuse([0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = i * 0.8976;
    const d = r * (1 + (i % 3) * 0.44);
    return [chip, { at: [Math.cos(a) * d, Math.sin(a) * d, -0.02 - (i % 2) * 0.02], rot: [HALF_PI * 0.75 * Math.sin(a), 0, a - HALF_PI] }] as const;
  }));
}
