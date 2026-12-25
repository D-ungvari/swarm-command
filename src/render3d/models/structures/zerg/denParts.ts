import { BufferAttribute, BufferGeometry } from 'three';
import { noise3, S, tint, type Sculpt, type Sdf, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import { along, loft, mix, step, tusk, Z, type Glow } from './shared';

/** Organs shared by the hydralisk den and the lurker den, which grows out of it. */

export const D = {
  /** Thick, grooved leather between the bones. */
  hide: tint(S.flesh, 0x6c4344, { rough: 0.58 }),
  hideWorn: tint(S.flesh, 0xa0766a, { rough: 0.62 }),
  groove: tint(S.fleshDark, 0x2b161a, { rough: 0.6 }),
  foot: tint(S.fleshDark, 0x3a2030, { rough: 0.5 }),
  lip: tint(S.flesh, 0xa8584a, { rough: 0.32 }),
  gullet: tint(S.fleshDark, 0x3a0f16, { rough: 0.28 }),
  /** Horn as it leaves the flesh, along the shaft and at the worn tip; one detail kind, since a kind cannot fade into another. */
  hornRoot: tint(S.bone, 0x4a3322, { rough: 0.5 }),
  hornShaft: tint(S.bone, 0xa0805a, { rough: 0.44 }),
  hornTip: tint(S.bone, 0xe9dcba, { rough: 0.3 }),
  tooth: tint(S.bone, 0xe9dcba, { rough: 0.26 }),
} as const;

export interface Spot { at: Vec3; n: Vec3 }

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** `a + n * k` */
export const push = (a: Vec3, n: Vec3, k: number): Vec3 => [a[0] + n[0] * k, a[1] + n[1] * k, a[2] + n[2] * k];

/** First point of a body on a ray, so that ornaments sit in the skin instead of floating over it. */
export function hit(sdf: Sdf, from: Vec3, dir: Vec3): Spot {
  const d = unit(dir);
  let t = 0;
  for (let i = 0; i < 48; i++) {
    const gap = sdf(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t);
    if (gap < 0.002) break;
    t += gap * 0.8;
    if (t > 4) break;
  }
  const at = push(from, d, t);
  const e = 0.03;
  return {
    at, n: unit([
      sdf(at[0] + e, at[1], at[2]) - sdf(at[0] - e, at[1], at[2]),
      sdf(at[0], at[1] + e, at[2]) - sdf(at[0], at[1] - e, at[2]),
      sdf(at[0], at[1], at[2] + e) - sdf(at[0], at[1], at[2] - e),
    ]),
  };
}
/** Skin straight below a point of the map; the ground where there is none. */
export function above(sdf: Sdf, x: number, z: number): Spot {
  const spot = hit(sdf, [x, 2, z], [0, -1, 0]);
  return spot.at[1] > 0.01 ? spot : { at: [x, 0.01, z], n: [0, 1, 0] };
}
/** Skin seen from outside at the bearing `a` (0 = +Z) and height `y`. */
export const beside = (sdf: Sdf, a: number, y: number, r = 1.8): Spot => hit(sdf, [Math.sin(a) * r, y, Math.cos(a) * r], [-Math.sin(a), 0, -Math.cos(a)]);

function finish(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

export function merge(...parts: Sculpt[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  for (const part of parts) {
    const base = surfaces.length;
    const p = part.geometry.getAttribute('position').array;
    const n = part.geometry.getAttribute('normal').array;
    const index = part.geometry.getIndex()!.array;
    for (let i = 0; i < p.length; i++) { positions.push(p[i]); normals.push(n[i]); }
    for (let i = 0; i < index.length; i++) indices.push(index[i] + base);
    for (const s of part.surfaces) surfaces.push(s);
    for (const o of part.occlusion) occlusion.push(o);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  return { geometry, surfaces, occlusion: new Float32Array(occlusion) };
}

/** Shape turned around the skin normal. `profile` is [radius, height] from the rim to the middle. */
export function turned(
  spot: Spot, profile: ReadonlyArray<readonly [number, number]>, segments: number,
  paint: (ring: number, a: number, x: number, y: number, z: number) => Surface, lump = 0, seed = 0,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const { at, n } = spot;
  const u = unit(cross(Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], n));
  const v = cross(n, u);
  const positions: number[] = [];
  const indices: number[] = [];
  const surfaces: Surface[] = [];
  profile.forEach(([r, h], i) => {
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const k = r * (1 + noise3(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, seed * 1.7) * lump);
      const c = Math.cos(a) * k;
      const s = Math.sin(a) * k;
      const x = at[0] + u[0] * c + v[0] * s + n[0] * h;
      const y = at[1] + u[1] * c + v[1] * s + n[1] * h;
      const z = at[2] + u[2] * c + v[2] * s + n[2] * h;
      positions.push(x, y, z);
      surfaces.push(paint(i, a, x, y, z));
      if (i === 0) continue;
      const p = (i - 1) * segments + j;
      const q = (i - 1) * segments + ((j + 1) % segments);
      indices.push(p, q, p + segments, q, q + segments, p + segments);
    }
  });
  return finish(positions, indices, surfaces);
}

/** Puckered ring of flesh that something grows out of. */
export function collar(spot: Spot, r: number, h: number, seed = 0, segments = 10, lip: Surface = D.lip): Sculpt {
  const tones = [D.foot, D.hide, mix(D.hideWorn, lip, 0.5), lip, D.gullet];
  return turned(spot, [[r * 1.75, -h * 0.5], [r * 1.5, h * 0.35], [r * 1.2, h], [r * 0.98, h * 1.02], [r * 0.7, h * 0.2]], segments,
    (i, a) => mix(tones[i], D.groove, i < 4 && Math.sin(a * 5 + seed) > 0.55 ? 0.45 : 0), 0.22, seed);
}

/** Glowing sac bulging through a torn eyelid of skin, held down by strands. */
export function blister(spot: Spot, r: number, glow: Glow, seed = 0, segments = 14): Sculpt {
  if (skeleton.on) return stubSculpt();
  const rows = 6;
  const dome: Array<readonly [number, number]> = [];
  for (let i = 0; i <= rows; i++) {
    const a = (i / rows) * Math.PI * 0.56;
    dome.push([Math.max(0.001, Math.cos(a - 0.19) * r), Math.sin(a - 0.19) * r * 0.86]);
  }
  const hot = { ...glow.hot, rough: 0.28 };
  const bulb = turned(spot, dome, segments, (i, _a, x, y, z) => {
    const f = 5.2 / (r * 5);
    const n = Math.abs(noise3(x * 9 * f + seed, y * 9 * f, z * 9 * f + seed));
    const vein = step(0.2, 0.04, n);
    return mix(mix(glow.deep, hot, step(0, rows, i) * 1.1 + 0.1), D.gullet, Math.max(vein * 0.7, i === 0 ? 1 : 0));
  }, 0.12, seed);
  const strands: Sculpt[] = [];
  for (let i = 0; i < 2; i++) {
    const a = seed * 2.1 + (i ? 0.22 : 0);
    const arc = turnedArc(spot, a, r * 1.12, r * 0.86, r * (i ? 0.5 : -0.42));
    strands.push(tusk(arc, [r * 0.2, r * 0.09, r * 0.07, r * 0.08, r * 0.2], { segments: 5, steps: 9, up: spot.n, paint: (u) => mix(D.hide, D.lip, 1 - Math.abs(u * 2 - 1)) }));
  }
  return merge(bulb, collar(spot, r * 0.98, r * 0.3, seed, segments), ...strands);
}
function turnedArc(spot: Spot, a: number, r: number, h: number, skew: number): Vec3[] {
  const u = unit(cross(Math.abs(spot.n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], spot.n));
  const v = cross(spot.n, u);
  const point = (d: number, up: number, side: number): Vec3 => {
    const c = Math.cos(a) * d - Math.sin(a) * side;
    const s = Math.sin(a) * d + Math.cos(a) * side;
    return [spot.at[0] + u[0] * c + v[0] * s + spot.n[0] * up, spot.at[1] + u[1] * c + v[1] * s + spot.n[1] * up, spot.at[2] + u[2] * c + v[2] * s + spot.n[2] * up];
  };
  return [point(-r, 0, 0), point(-r * 0.72, h * 0.68, skew), point(0, h * 1.02, skew * 1.3), point(r * 0.72, h * 0.68, skew), point(r, 0, 0)];
}

/** Heap of creep and torn hide pushed up around something driven into the ground. */
export function heap(at: Vec3, r: number, h: number, seed = 0): Sculpt {
  const tones = [D.foot, D.foot, D.hide, D.hide, D.gullet];
  return turned({ at, n: [0, 1, 0] }, [[r, -0.01], [r * 0.82, h * 0.35], [r * 0.6, h * 0.9], [r * 0.42, h], [r * 0.24, h * 0.5]], 11,
    (i, _a, x, y, z) => mix(tones[i], D.groove, 0.25 + noise3(x * 14, y * 14, z * 14) * 0.8), 0.5, seed * 1.3 + 0.5);
}

/** Low wart on the skin. */
export function wart(spot: Spot, r: number, seed = 0, top: Surface = D.hideWorn): Sculpt {
  return turned(spot, [[r * 1.3, -r * 0.3], [r, r * 0.3], [r * 0.55, r * 0.62], [0.001, r * 0.7]], 7, (i) => mix(D.hide, top, i / 2.4), 0.25, seed);
}

/** Cord lying on the skin through points given on the map. */
export function cord(sdf: Sdf, path: ReadonlyArray<readonly [number, number]>, r: number, a: Surface = D.hideWorn, b: Surface = D.foot): Sculpt {
  if (skeleton.on) return stubSculpt();
  const points = path.map(([x, z]): Vec3 => {
    const s = above(sdf, x, z);
    return push(s.at, s.n, r * 0.25);
  });
  return tusk(points, [r * 1.1, r, r * 0.8, r * 0.25], { segments: 6, steps: path.length * 4, paint: (u) => mix(a, b, u * 1.2 - 0.1) });
}

export interface HornOptions {
  segments?: number;
  steps?: number;
  /** Growth rings and their depth. */
  rings?: number;
  depth?: number;
  /** Long grooves around the shaft. */
  flutes?: number;
  /** Direction of the flattened side and how thin it is. */
  up?: Vec3;
  flat?: number;
  /** Fractions where the shaft colour and the pale tip begin. */
  shaft?: number;
  tip?: number;
  root?: Surface;
  shaftTone?: Surface;
  tipTone?: Surface;
}

/** Heavy fluted horn: dark and ringed at the root, cracked shaft, worn pale tip. */
export function hornOf(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, o: HornOptions = {}): Sculpt {
  const { segments = 10, rings = 7, depth = 0.12, flutes = 3, flat = 1, shaft = 0.1, tip = 0.6 } = o;
  // Whole samples per ring, otherwise the steps beat against the mesh
  const steps = rings > 0 ? rings * Math.max(2, Math.round((o.steps ?? 18) / rings)) : o.steps ?? 18;
  const root = o.root ?? D.hornRoot;
  const middle = o.shaftTone ?? D.hornShaft;
  const end = o.tipTone ?? D.hornTip;
  const phase = (u: number): number => u * rings + 1e-6;
  return loft(points, {
    segments, steps, up: o.up ?? [0, 1, 0],
    section: (u, j) => {
      const f = phase(u) % 1;
      const a = (j / segments) * Math.PI * 2;
      const fade = 1 - u;
      const r = Math.max(0.0015, along(radii, u) * (1 + (rings > 0 ? (1 - f) * depth * (0.35 + fade) : 0) + (j % 2 ? 0.05 : -0.05) * flutes * 0.4 * fade));
      return [Math.cos(a) * r * flat, Math.sin(a) * r];
    },
    paint: (u, j, x, y, z) => {
      const n = noise3(x * 8, y * 8, z * 8) * 0.1;
      const f = phase(u) % 1;
      let s = mix(root, middle, step(shaft, shaft + 0.28, u + n));
      s = mix(s, end, step(tip, 0.97, u + n));
      const crack = (f < 0.22 && rings > 0 ? 0.6 : 0) + (j % 2 || flutes === 0 ? 0 : 0.28) + n * 1.2;
      return mix(s, D.hornRoot, crack * (1 - u * 0.85));
    },
  });
}

/** Scythe blade: thick at the back, honed along the inner edge. `back` points away from the cutting side. */
export function scythe(points: ReadonlyArray<Vec3>, widths: ReadonlyArray<number>, thin: number, back: Vec3, shell: number, blade: Surface, steps = 18): Sculpt {
  const spine = tint(S.claw, shell, { rough: 0.34 });
  const segments = 10;
  return loft(points, {
    segments, steps, up: back,
    section: (u, j) => {
      const a = (j / segments) * Math.PI * 2;
      const w = Math.max(0.0015, along(widths, u));
      const c = Math.cos(a);
      const notch = 1 + (c < -0.7 ? (((u * 11) % 1) - 0.5) * 0.22 : 0);
      return [c * w * notch, Math.sin(a) * w * thin * (0.62 + 0.5 * c)];
    },
    paint: (u, j, x, y, z) => {
      const c = Math.cos((j / segments) * Math.PI * 2) + noise3(x * 9, y * 9, z * 9) * 0.35;
      return mix(mix(spine, D.hornShaft, step(0.3, 0.85, u) * 0.7), blade, Math.max(step(0.1, -0.7, c), step(0.75, 1, u)));
    },
  });
}

export interface CarapaceOptions {
  /** Half angle of the arch. */
  arch?: number;
  keel?: number;
  thickness?: number;
  /** Overlapping growth steps from front to back, and their height. */
  rings?: number;
  ringDepth?: number;
  /** Teeth along each side and how far they jut out, as a share of the width. */
  teeth?: number;
  toothDepth?: number;
  /** Long ridges on each side of the keel. */
  ribs?: number;
  ribDepth?: number;
  up?: Vec3;
  steps?: number;
  across?: number;
  team?: number;
  /** What the owner's colour is painted on. */
  colour?: Surface;
  /** Half width of the coloured field, 0..1. */
  field?: number;
  base?: Surface;
  rim?: Surface;
}

/** Large armour plate with a serrated horn rim, growth steps and ribs that fan back from the keel. */
export function carapace(points: ReadonlyArray<Vec3>, widths: ReadonlyArray<number>, o: CarapaceOptions = {}): Sculpt {
  const { arch = 1, keel = 0.05, thickness = 0.06, rings = 5, ringDepth = 0.035, teeth = 0, toothDepth = 0.18, ribs = 2, ribDepth = 0.02, across = 14, team = 1, field = 0.7 } = o;
  const steps = rings * Math.max(2, Math.round((o.steps ?? 24) / rings));
  const base = o.base ?? Z.shellDark;
  const rim = o.rim ?? Z.shellRim;
  const colour = mix(base, o.colour ?? S.chitinTeam, team);
  const segments = (across + 1) * 2;
  const drop = Math.cos(arch);
  const side = (j: number): { v: number; inner: boolean } => (j <= across
    ? { v: (j / across) * 2 - 1, inner: false } : { v: 1 - ((j - across - 1) / across) * 2, inner: true });
  const growth = (u: number): number => u * rings + 1e-6;
  const rib = (v: number): number => Math.cos(Math.abs(v) * Math.PI * (ribs + 0.5) * 2) * 0.5 + 0.5;
  return loft(points, {
    segments, steps, up: o.up ?? [0, 1, 0],
    section: (u, j) => {
      const { v, inner } = side(j);
      const saw = teeth > 0 ? (((u * teeth) % 1) ** 1.5) * toothDepth * step(0.05, 0.2, u) : 0;
      const w = Math.max(0.004, along(widths, u)) * (1 + saw * Math.abs(v) ** 5);
      const radius = w / Math.sin(Math.min(arch, Math.PI / 2));
      const a = v * arch;
      const open = Math.min(1, w * 7);
      const g = growth(u);
      let h = (Math.cos(a) - drop) * radius + keel * Math.exp(-v * v * 26) * open + (g - Math.floor(g)) * ringDepth * open;
      h += rib(v) * ribDepth * open * (1 - v * v);
      if (inner) h -= thickness * (0.3 + 0.7 * (1 - v * v)) + ringDepth * 0.6;
      return [h, Math.sin(a) * radius * (inner ? 0.95 : 1)];
    },
    paint: (u, j, x, y, z) => {
      const { v, inner } = side(j);
      if (inner) return mix(D.gullet, D.lip, step(0.5, 1, Math.abs(v)) * 0.5);
      const n = noise3(x * 6, y * 6, z * 6) * 0.1;
      const g = growth(u);
      const f = g - Math.floor(g);
      const reach = Math.abs(v) + n;
      let s = mix(colour, base, step(field - 0.12, field + 0.1, reach + step(0.86, 1, u) * 0.4));
      s = mix(s, base, (f < 0.2 ? 0.62 : 0) + (1 - rib(v)) * 0.16);
      if (Math.abs(v) < 0.09) s = mix(s, rim, 0.45);
      return mix(s, rim, Math.max(step(0.84, 1, reach), step(0.93, 1, u + n * 0.4)));
    },
  });
}

/** Leather relief: long folds with a sharp valley, and finer creases across them. Returns 0..1. */
export function folds(along01: number, over: number): number {
  const a = Math.abs(Math.sin(along01 * Math.PI));
  const b = Math.abs(Math.sin((over + a * 0.15) * Math.PI));
  return Math.sqrt(a) * 0.78 + Math.sqrt(b) * 0.22;
}
