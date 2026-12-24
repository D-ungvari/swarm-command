import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Quaternion, Vector3 } from 'three';
import { clamp01, cylinder, lathe, S, smooth, tint, type Sculpt, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt, stubShape } from '../../../kit/skeleton';
import { arc, box, chip, radial, rod, T, type Rig } from './parts';

/** Shapes shared by the three research structures: armory, ghost academy and fusion core. */

export const L = {
  /** Safety-orange trim around decks and footings. */
  orange: tint(S.hazard, 0xc2701a, { metal: 0.35 }),
  /** Dark, slightly warm casing metal: lighter than gunmetal, so black gaps still show against it. */
  casing: tint(S.hull, 0x8a9098, { metal: 0.4, rough: 0.5 }),
  casingDark: tint(S.hull, 0x444a52, { metal: 0.4, rough: 0.55 }),
  green: tint(S.lightGreen, 0x1ee84a, { glow: 0.6 }),
  greenSoft: tint(S.lightGreen, 0x12a03a, { glow: 0.5 }),
  /** Colourless light that seeps out of the academy. */
  cold: tint(S.lightBlue, 0x52c4ff, { glow: 1 }),
  coldSoft: tint(S.lightBlue, 0x2f8ec0, { glow: 0.45 }),
  amber: tint(S.lightWarm, 0xff9a2c, { glow: 0.85 }),
} as const;

/** Colour a shape point by point. `paint` gets the vertex in the shape's own space. */
export function painted(geometry: BufferGeometry, paint: (x: number, y: number, z: number) => Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const p = geometry.getAttribute('position');
  const surfaces: Surface[] = [];
  for (let i = 0; i < p.count; i++) surfaces.push(paint(p.getX(i), p.getY(i), p.getZ(i)));
  return { geometry, surfaces, occlusion: new Float32Array(p.count).fill(1) };
}

/** Add a shape painted with `painted` in the rig's frame (no tilt). */
export function addPainted(rig: Rig, shape: Sculpt, at: Vec3 = [0, 0, 0]): void {
  rig.b.addSculpt(rig.part, shape, { at: rig.place(at), rot: [0, rig.yaw, 0] });
}

/** `arc` between two angles around Y (0 = +Z, growing toward +X): a closed [radius, y] outline swept from `a0` to `a1`. */
export function arcSweep(profile: ReadonlyArray<readonly [number, number]>, a0: number, a1: number, steps: number): BufferGeometry {
  return arc(profile, a1 - a0, steps, { bevel: 0.008, chamfer: 0.035 }).rotateY((a0 + a1) / 2);
}

/** Box-section arc with chamfered long edges: `r0..r1` by `y0..y1`. */
export function arcBlock(r0: number, r1: number, y0: number, y1: number, a0: number, a1: number, steps = 4, bevel = 0.02): BufferGeometry {
  const c = Math.min(bevel, (r1 - r0) * 0.4, (y1 - y0) * 0.4);
  return arcSweep([[r1 - c, y0], [r1, y0 + c], [r1, y1 - c], [r1 - c, y1], [r0 + c, y1], [r0, y1 - c], [r0, y0 + c], [r0 + c, y0]], a0, a1, steps);
}

/**
 * Jointed pipe through `points`: `count` sleeves with sunk seams between them. `fill` is the share of the pitch a sleeve
 * takes: near 0.6 reads as a corrugated hose, near 0.15 as smooth pipe with collars (give those `between` extra rings to
 * follow the bend, and a light `seam`).
 */
export function jointedPipe(rig: Rig, points: ReadonlyArray<Vec3>, r: number, count: number, options: { fill?: number; depth?: number; surface?: Surface; seam?: Surface; segments?: number; end?: number; between?: number } = {}): void {
  const { fill = 0.6, depth = 0.16, surface = L.casing, seam = T.black, segments = 10, end = r, between = 0 } = options;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  // Rings along the pipe: [t, radius factor, in the seam]
  const rings: [number, number, boolean][] = [];
  const lip = fill * 0.14;
  for (let i = 0; i < count; i++) {
    const a = (1 - fill) / 2;
    rings.push([(i + a) / count, 1 - depth, true], [(i + a) / count, 1 - depth, false], [(i + a + lip) / count, 1, false],
      [(i + 0.5) / count, 1, false], [(i + 1 - a - lip) / count, 1, false], [(i + 1 - a) / count, 1 - depth, false], [(i + 1 - a) / count, 1 - depth, true]);
    if (i < count - 1) for (let k = 1; k <= between; k++) rings.push([(i + 1 - a + (2 * a * k) / (between + 1)) / count, 1 - depth, true]);
  }
  const position: number[] = [];
  const index: number[] = [];
  const dark: boolean[] = [];
  const at = new Vector3();
  const tangent = new Vector3();
  const from = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  const q = new Quaternion();
  rings.forEach(([t, k, inSeam], i) => {
    curve.getPointAt(t, at);
    curve.getTangentAt(t, tangent);
    if (i === 0) side.set(tangent.y, -tangent.x, 0).lengthSq() > 0.01 ? side.normalize() : side.set(1, 0, 0);
    else side.applyQuaternion(q.setFromUnitVectors(from, tangent));
    from.copy(tangent);
    side.addScaledVector(tangent, -side.dot(tangent)).normalize();
    up.crossVectors(tangent, side);
    const radius = (r + (end - r) * t) * k;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const c = Math.cos(a) * radius;
      const d = Math.sin(a) * radius;
      position.push(at.x + side.x * c + up.x * d, at.y + side.y * c + up.y * d, at.z + side.z * c + up.z * d);
      dark.push(inSeam);
    }
  });
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < segments; s++) {
      const a = i * segments + s;
      const b = i * segments + ((s + 1) % segments);
      index.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  rig.b.addSculpt(rig.part, { geometry, surfaces: dark.map((d) => (d ? seam : surface)), occlusion: new Float32Array(dark.length).fill(1) }, { at: rig.origin, rot: [0, rig.yaw, 0] });
}

/** Slanted warning marks wrapped round a cylinder of radius `r`; half paint, half gap. `slant` is the lean in mark widths. */
export function slantBand(r: number, y0: number, y1: number, count: number, slant = 0.8): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const out: number[] = [];
  const normals: number[] = [];
  const pitch = (Math.PI * 2) / count;
  const corner = (a: number, y: number): void => {
    out.push(Math.sin(a) * r, y, Math.cos(a) * r);
    normals.push(Math.sin(a), 0, Math.cos(a));
  };
  for (let i = 0; i < count; i++) {
    const a = i * pitch;
    const b = a + pitch / 2;
    const lean = (pitch / 2) * slant;
    corner(a, y0); corner(b, y0); corner(b + lean, y1);
    corner(a, y0); corner(b + lean, y1); corner(a + lean, y1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  return geometry;
}

/** Round footing that carries a tower: brick-dark drum, steel shoulder and a coloured trim ring. */
export function footing(rig: Rig, r: number, h = 0.2, trim: Surface = L.orange, segments = 24): void {
  rig.add(lathe([[r, 0], [r, h * 0.62], [r * 0.95, h * 0.86], [r * 0.9, h * 0.9]], segments, true), L.casingDark);
  rig.add(lathe([[r * 0.955, h * 0.8], [r * 0.955, h * 0.98], [r * 0.93, h * 1.06], [r * 0.85, h * 1.06], [r * 0.83, h * 0.96]], segments, true), trim);
  rig.add(lathe([[r * 0.84, h * 0.94], [r * 0.8, h * 1.0], [0, h * 1.0]], segments, true), S.steel);
  const count = Math.round(r * 9) * 2;
  radial(count, 0.2, (a, i) => {
    const f = rig.frame([0, 0, 0], a);
    f.add(chip(0.018, h * 0.6, 0.02), T.black, [0, h * 0.32, r * 0.992]);
    const g = rig.frame([0, 0, 0], a + Math.PI / count);
    if (i % 2) for (const y of [0.24, 0.42]) g.add(chip(r * 0.32, h * 0.09, 0.02), T.black, [0, h * y, r * 0.99]);
    else g.add(box(r * 0.36, h * 0.46, 0.03, { bevel: 0.01 }), L.casing, [0, h * 0.33, r * 0.99]);
    f.add(rod(0.014, 0.02, 6), S.steel, [0, h * 1.07, r * 0.89]);
  });
}

/** Round cap: soft-shouldered lid with a lit slot across the top. `y` is the seam below the lid. */
export function slotCap(rig: Rig, y: number, r: number, h: number, light: Surface = L.green, surface: Surface = T.pale, yaw = 0.5): void {
  rig.add(lathe([[r * 0.92, y], [r, y + h * 0.15], [r, y + h * 0.5], [r * 0.9, y + h * 0.78], [r * 0.7, y + h * 0.92]], 20, true), L.casing);
  rig.add(lathe([[r * 0.72, y + h * 0.88], [r * 0.68, y + h * 0.98], [r * 0.5, y + h * 1.04], [0, y + h * 1.06]], 20, true), surface);
  const f = rig.frame([0, 0, 0], yaw);
  f.add(chip(r * 1.02, 0.014, r * 0.34), T.black, [0, y + h * 1.06, 0]);
  f.add(chip(r * 0.88, 0.016, r * 0.17), light, [0, y + h * 1.06 + 0.006, 0]);
}

/** Recessed round lamp in a dark bezel, facing up. */
export function roundLamp(rig: Rig, at: Vec3, r: number, light: Surface = L.green): void {
  rig.add(cylinder(r * 1.5, r * 1.75, 0.05, 8, 0.012), S.gunmetal, at);
  rig.add(rod(r, 0.02, 10), light, [at[0], at[1] + 0.026, at[2]]);
}

/** Upright light bar in a dark frame on a wall facing local +Z. */
export function lightBar(rig: Rig, at: Vec3, w: number, h: number, light: Surface = L.amber, rot: Vec3 = [0, 0, 0]): void {
  rig.add(box(w + 0.05, h + 0.05, 0.03, { bevel: 0.01 }), S.gunmetal, at, rot);
  const c = Math.cos(rot[0]);
  const s = Math.sin(rot[0]);
  rig.add(chip(w, h, 0.02), light, [at[0], at[1] - s * 0.012, at[2] + c * 0.012], rot);
}

/** 0 before `from`, 1 after `to`, eased between. */
export const ramped = (v: number, from: number, to: number): number => smooth((v - from) / (to - from));

export const frac = (v: number): number => v - Math.floor(v);

/** Repeatable 0..1 noise for step `n`: sparks, arcs and failing lamps. */
export function jitter(n: number): number {
  return frac(Math.sin(n * 12.9898) * 43758.5453);
}

/** Drop of something that lets go at `from` and lands at `to`, with one small bounce. 0..1. */
export function crash(v: number, from: number, to: number): number {
  const t = clamp01((v - from) / (to - from));
  if (v <= to) return t * t;
  const u = (v - to) / (to - from) / 0.6;
  return u < 1 ? 1 - 0.1 * Math.sin(u * Math.PI) : 1;
}
