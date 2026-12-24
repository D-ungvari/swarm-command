import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { Detail, noise3, S, TAU, tint, type PartPose, type Sculpt, type Sdf, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import { along, loft, mix, step } from './shared';

/** Organs shared by the Baneling Nest and the Roach Warren: egg pods, acid bladders, spray, webbing, big claws, barbs, height-field beds. */

export const BONE: { pale: Surface; groove: Surface; base: Surface; worn: Surface } = {
  pale: { color: 0xb8a67e, metal: 0, rough: 0.46, detail: Detail.Bone },
  groove: { color: 0x5e4a36, metal: 0, rough: 0.62, detail: Detail.Bone },
  base: { color: 0x4a352c, metal: 0, rough: 0.55, detail: Detail.Bone },
  worn: { color: 0xe2d4b0, metal: 0, rough: 0.36, detail: Detail.Bone },
};

const v = (p: Vec3): Vector3 => new Vector3(p[0], p[1], p[2]);
const point = (p: Vector3): Vec3 => [p.x, p.y, p.z];

function finish(positions: number[], normals: number[] | null, indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  if (normals) geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  else geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/** Where a ray from outside toward `centre` meets the shape, coming from direction `dir`; with the surface normal. */
export function onSurface(sdf: Sdf, centre: Vec3, dir: Vec3, reach = 2.5): { at: Vec3; normal: Vec3 } {
  const d = v(dir).normalize();
  const c = v(centre);
  let t = reach;
  for (let i = 0; i < 60 && t > 0; i++) {
    const gap = sdf(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t);
    if (gap < 0.0015) break;
    t -= gap * 0.8;
  }
  const at: Vec3 = [c.x + d.x * t, c.y + d.y * t, c.z + d.z * t];
  return { at, normal: gradient(sdf, at) };
}

function gradient(sdf: Sdf, [x, y, z]: Vec3, e = 0.02): Vec3 {
  return point(new Vector3(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e)).normalize());
}

export interface PodPaint { rim: Surface; body: Surface; core: Surface; embryo?: Surface }

/** Taut glossy egg seated in a socket: dark at the rim, lit from within, with something curled up inside. */
export function pod(at: Vec3, normal: Vec3, r: number, paint: PodPaint, o: { dome?: number; seed?: number; rings?: number; segments?: number; stretch?: number; along?: Vec3 } = {}): Sculpt {
  if (skeleton.on) return stubSculpt();
  const rings = o.rings ?? 7;
  const segments = o.segments ?? 16;
  const dome = o.dome ?? 0.75;
  const seed = o.seed ?? 0;
  const n = v(normal).normalize();
  const side = v(o.along ?? (Math.abs(n.z) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
  side.addScaledVector(n, -side.dot(n)).normalize();
  const other = new Vector3().crossVectors(n, side);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const spin = seed * 2.7;
  for (let i = 0; i <= rings; i++) {
    const q = i / rings;
    // Goes a little below the socket rim so that no gap opens when the egg pulses
    const lat = q * 1.95;
    const h = Math.cos(lat) * r * dome;
    for (let j = 0; j < (i === 0 ? 1 : segments); j++) {
      const a = (j / segments) * TAU;
      const lx = Math.sin(lat) * Math.cos(a);
      const lz = Math.sin(lat) * Math.sin(a);
      const lump = 1 + noise3(lx * 1.6 + seed, 2, lz * 1.6) * 0.05;
      const w = r * lump;
      const p = v(at).addScaledVector(side, lx * w * (o.stretch ?? 1)).addScaledVector(other, lz * w).addScaledVector(n, h);
      positions.push(p.x, p.y, p.z);
      const vein = Math.max(0, 1 - Math.abs(noise3(lx * 2.6 + seed * 3, seed, lz * 2.6)) * 6) * step(0.25, 0.7, q);
      let s = q < 0.42 ? mix(paint.core, paint.body, step(0.05, 0.42, q)) : mix(paint.body, paint.rim, step(0.42, 0.86, q));
      s = mix(s, paint.rim, vein * 0.8);
      if (paint.embryo) {
        // Comma-shaped shadow
        const turn = Math.atan2(lz, lx) + spin;
        const curl = Math.hypot(Math.max(0, 0.35 - Math.cos(turn)) * 0.3, Math.hypot(lx, lz) - 0.36);
        s = mix(s, paint.embryo, step(0.2, 0.04, curl) * 0.7);
      }
      surfaces.push(s);
      if (i === 0) continue;
      const next = (j + 1) % segments;
      const base = 1 + (i - 1) * segments;
      if (i === 1) indices.push(0, base + j, base + next);
      else indices.push(base - segments + j, base + j, base - segments + next, base - segments + next, base + j, base + next);
    }
  }
  return finish(positions, null, indices, surfaces);
}

/** Heavy fluted claw or fang with growth rings near the root and a worn tip. */
export function claw(points: ReadonlyArray<Vec3>, r: number, o: { segments?: number; steps?: number; up?: Vec3; flat?: number; seed?: number; tones?: typeof BONE } = {}): Sculpt {
  const segments = o.segments ?? 12;
  const bones = o.tones ?? BONE;
  const flat = o.flat ?? 0.82;
  const seed = o.seed ?? 0;
  const profile = [0.93, 1.02, 1, 0.92, 0.78, 0.6, 0.38, 0.13, 0.012];
  const flute = (j: number): number => Math.cos((j / segments) * TAU * Math.round(segments / 2));
  return loft(points, {
    segments, steps: o.steps ?? 14, up: o.up ?? [0, 0, 1],
    section: (u, j) => {
      const a = (j / segments) * TAU;
      const ring = Math.sin(u * 46 + seed) * 0.025 * step(0.45, 0.1, u);
      const w = Math.max(0.0025, r * along(profile, u) * (1 + flute(j) * 0.055 * step(0.95, 0.5, u) + ring));
      // Sharper along the inside of the curve
      return [Math.cos(a) * w * (Math.cos(a) < 0 ? 1.12 : flat), Math.sin(a) * w * flat];
    },
    paint: (u, j, x, y, z) => {
      const n = noise3(x * 7 + seed, y * 7, z * 7);
      const bone = mix(bones.pale, bones.groove, Math.max(0, -flute(j)) * step(0.8, 0.25, u) * 0.75 + Math.max(0, n) * 0.4);
      const lower = mix(bones.base, bone, step(0.02, 0.34, u + n * 0.08));
      return mix(lower, bones.worn, step(0.62, 0.92, u));
    },
  });
}

/** Swollen, scalloped gum around the root of a claw. `dir` points along the claw. */
export function gum(at: Vec3, dir: Vec3, r: number, o: { length?: number; inner?: Surface; outer?: Surface; segments?: number; lobes?: number } = {}): Sculpt {
  const d = v(dir).normalize();
  const c = v(at);
  const length = o.length ?? r * 1.1;
  const lobes = o.lobes ?? 5;
  const segments = o.segments ?? 15;
  const outer = o.outer ?? S.fleshDark;
  const inner = o.inner ?? S.flesh;
  const profile = [1.45, 1.42, 1.34, 1.3, 1.16, 1.12, 1.0, 0.9];
  const up: Vec3 = Math.abs(d.y) > 0.8 ? [0, 0, 1] : [0, 1, 0];
  return loft([point(c.clone().addScaledVector(d, -length * 0.55)), point(c), point(c.clone().addScaledVector(d, length * 0.5))], {
    segments, steps: 9, up,
    section: (u, j) => {
      const a = (j / segments) * TAU;
      const w = r * along(profile, u) * (1 + Math.cos(a * lobes) * 0.06 + Math.sin(u * 19) * 0.035);
      return [Math.cos(a) * w, Math.sin(a) * w];
    },
    paint: (u, j) => mix(mix(outer, inner, step(0.25, 0.75, u)), outer, Math.max(0, -Math.cos((j / segments) * TAU * lobes)) * 0.7),
  });
}

/** Pointed plate that rises from a joint: dark ribbed root, team-coloured blade, pale edge. */
export function barb(points: ReadonlyArray<Vec3>, width: number, up: Vec3, o: { root?: Surface; blade?: Surface; steps?: number; from?: number; thick?: number; segments?: number } = {}): Sculpt {
  const segments = o.segments ?? 10;
  const root = o.root ?? LEG.dark;
  const blade = o.blade ?? TEAM;
  const profile = [0.6, 0.95, 1, 0.74, 0.46, 0.22, 0.012];
  const from = o.from ?? 0.3;
  const thick = o.thick ?? 0.36;
  return loft(points, {
    segments, steps: o.steps ?? 8, up,
    section: (u, j) => {
      const a = (j / segments) * TAU;
      const w = Math.max(0.003, width * along(profile, u));
      const c = Math.cos(a);
      // Keel outside, hollow inside, thin sides
      return [(c > 0 ? c ** 1.6 * 1.25 : -(Math.abs(c) ** 0.8) * 0.42) * w * thick / 0.5, Math.sin(a) * w];
    },
    paint: (u, j, x, y, z) => {
      const c = Math.cos((j / segments) * TAU);
      const n = noise3(x * 9, y * 9, z * 9) * 0.1;
      if (c < -0.3) return LEG.dark;
      const body = mix(root, blade, step(from, from + 0.3, u + n));
      return mix(body, LEG.edge, step(0.8, 1, Math.max(Math.abs(Math.sin((j / segments) * TAU)) * 0.97, step(0.7, 1, u)) + n) * 0.55);
    },
  });
}

const TEAM = tint(S.chitinTeam, 0x9a6a80);
export const LEG = {
  dark: tint(S.chitin, 0x33211f, { rough: 0.44 }),
  mid: tint(S.chitin, 0x5e4038, { rough: 0.4 }),
  edge: tint(S.chitin, 0xa88870, { rough: 0.36 }),
} as const;

/** Tapering horny limb with grooves that wind around it. Radii are spread evenly along the points. */
export function hornyLimb(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, o: { segments?: number; steps?: number; up?: Vec3; twist?: number; depth?: number; low?: Surface; high?: Surface } = {}): Sculpt {
  const segments = o.segments ?? 10;
  const twist = o.twist ?? 1.2;
  const groove = (u: number, j: number): number => Math.cos((j / segments) * TAU * Math.floor(segments / 3) + u * twist * 5);
  const depth = o.depth ?? 0.12;
  const low = o.low ?? LEG.dark;
  const high = o.high ?? LEG.mid;
  return loft(points, {
    segments, steps: o.steps ?? 12, up: o.up ?? [0, 0, 1],
    section: (u, j) => {
      const a = (j / segments) * TAU;
      const w = Math.max(0.002, along(radii, u)) * (1 + groove(u, j) * depth);
      return [Math.cos(a) * w, Math.sin(a) * w];
    },
    paint: (u, j, x, y, z) => {
      const n = noise3(x * 6, y * 6, z * 6) * 0.2;
      const g = groove(u, j);
      const body = mix(low, high, step(0.1, 0.9, u + n));
      return g > 0 ? mix(body, LEG.edge, g * 0.3) : mix(body, LEG.dark, -g * 0.8);
    },
  });
}

/**
 * Stretched slime: a sheet torn into rounded holes, thick where strands meet. `surface` maps (u, v) in 0..1 to space.
 * `ragged` is the chance that a cell is missing altogether, so the sheet frays.
 */
export function web(surface: (u: number, v: number) => Vec3, columns: number, rows: number, o: { thickness?: number; hole?: number; ragged?: number; seed?: number; strand: Surface; skin: Surface }): Sculpt {
  if (skeleton.on) return stubSculpt();
  const thickness = o.thickness ?? 0.016;
  const seed = o.seed ?? 0;
  const positions: number[] = [];
  const normals: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const corner = (k: number, j: number): [number, number] => {
    const edge = j === 0 || j === rows;
    const zig = (k - (j % 2)) % 2 !== 0 ? -0.17 : 0.17;
    return [
      (k + noise3(k * 1.7 + seed, j * 2.3, 4.5) * 0.42) / (columns * 2 + 1),
      edge ? j / rows : (j + zig + noise3(k * 2.1, j * 1.9 + seed, 8.5) * 0.3) / rows,
    ];
  };
  const p = new Vector3();
  const du = new Vector3();
  const dv = new Vector3();
  const E = 0.01;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const chance = noise3(i * 3.3 + seed, j * 4.1, seed) * 0.5 + 0.5;
      if (chance < (o.ragged ?? 0)) continue;
      const k = i * 2 + (j % 2);
      const six = [corner(k, j), corner(k + 1, j), corner(k + 2, j), corner(k + 2, j + 1), corner(k + 1, j + 1), corner(k, j + 1)];
      let cu = 0;
      let cv = 0;
      for (const [a, b] of six) { cu += a / 6; cv += b / 6; }
      let mean = 0;
      for (const [a, b] of six) mean += Math.hypot((a - cu) * columns, (b - cv) * rows) / 6;
      const open = (o.hole ?? 0.7) * (0.72 + chance * 0.42);
      const outline: Array<[number, number, boolean]> = [];
      for (let c = 0; c < 6; c++) {
        const a = six[c];
        const b = six[(c + 1) % 6];
        outline.push([a[0], a[1], true], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, false]);
      }
      for (const face of [1, -1]) {
        const base = positions.length / 3;
        for (let c = 0; c < 12; c++) {
          const [a, b, node] = outline[c];
          const x = (a - cu) * columns;
          const y = (b - cv) * rows;
          const len = Math.hypot(x, y) || 1;
          // Holes are rounder than the cells around them
          const inner = Math.min(len * 0.92, (len * 0.45 + mean * 0.5) * open);
          for (const ring of [0, 1]) {
            const uu = ring === 0 ? a : cu + (x / len) * inner / columns;
            const vv = ring === 0 ? b : cv + (y / len) * inner / rows;
            p.set(...surface(uu, vv));
            du.set(...surface(uu + E, vv)).sub(p);
            dv.set(...surface(uu, vv + E)).sub(p);
            const n = du.clone().cross(dv).normalize().multiplyScalar(face);
            const bulge = ring === 0 ? thickness * (node ? 1.35 : 0.9) : 0;
            positions.push(p.x + n.x * bulge, p.y + n.y * bulge, p.z + n.z * bulge);
            if (ring === 1) n.addScaledVector(du.normalize(), -x / len * 0.8).addScaledVector(dv.normalize(), -y / len * 0.8).normalize();
            normals.push(n.x, n.y, n.z);
            surfaces.push(ring === 0 ? mix(o.strand, o.skin, node ? 0 : 0.25) : o.skin);
          }
        }
        for (let c = 0; c < 12; c++) {
          const a = base + c * 2;
          const b = base + ((c + 1) % 12) * 2;
          if (face > 0) indices.push(a, b, a + 1, b, b + 1, a + 1);
          else indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
  }
  return finish(positions, normals, indices, surfaces);
}

/** Ground bed from a height function over a disc whose edge follows `reach(angle)`. Finer than a sculpt for its cost. */
export function bed(
  height: (x: number, z: number) => number, reach: (angle: number) => number, rings: number, segments: number,
  paint: (x: number, y: number, z: number, slope: number) => Surface,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [0, height(0, 0), 0];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < segments; j++) {
      const a = ((j + (i % 2) * 0.5) / segments) * TAU;
      const r = reach(a) * (i / rings) ** 0.8;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      positions.push(x, height(x, z), z);
      const next = (j + 1) % segments;
      const b = 1 + (i - 1) * segments;
      if (i === 1) indices.push(0, b + j, b + next);
      else if (i % 2) indices.push(b - segments + j, b + j, b - segments + next, b - segments + next, b + j, b + next);
      else indices.push(b - segments + j, b + j, b + next, b - segments + j, b + next, b - segments + next);
    }
  }
  const mesh = finish(positions, null, indices, surfaces);
  const normal = mesh.geometry.getAttribute('normal');
  for (let i = 0; i < positions.length / 3; i++) surfaces.push(paint(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], normal.getY(i)));
  return { ...mesh, occlusion: new Float32Array(surfaces.length).fill(1) };
}

export interface BladderPaint { liquid: Surface; hot: Surface; film: Surface; vein: Surface; neck: Surface }

/** Heavy bag of acid growing from `at` along `dir`: a pinched neck, a belly that hangs, a waterline and veins over the skin. */
export function bladder(at: Vec3, dir: Vec3, r: number, paint: BladderPaint, o: { seed?: number; segments?: number; rows?: number; long?: number } = {}): Sculpt {
  if (skeleton.on) return stubSculpt();
  const segments = o.segments ?? 18;
  const rows = o.rows ?? 12;
  const seed = o.seed ?? 0;
  const long = o.long ?? 1.12;
  const d = v(dir).normalize();
  const side = new Vector3(Math.abs(d.x) > 0.9 ? 0 : 1, 0, Math.abs(d.x) > 0.9 ? 1 : 0).addScaledVector(d, -(Math.abs(d.x) > 0.9 ? d.z : d.x)).normalize();
  const other = new Vector3().crossVectors(d, side);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const n = new Vector3();
  for (let i = 0; i <= rows; i++) {
    const polarAngle = Math.PI * (1 - i / rows);
    const c = Math.cos(polarAngle);
    const w = Math.sin(polarAngle) ** 0.78 * (1 - 0.42 * step(-0.35, -0.95, c));
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * TAU;
      n.set(0, 0, 0).addScaledVector(d, c).addScaledVector(side, Math.cos(a) * w).addScaledVector(other, Math.sin(a) * w);
      // Folds gather at the neck; the belly sinks and spreads
      const fold = Math.cos(a * 7 + seed) * 0.07 * step(0.1, -0.75, c);
      const lump = 1 + noise3(n.x * 1.5 + seed, n.y * 1.5, n.z * 1.5 + seed) * 0.13 + fold;
      const sag = 1 + 0.16 * step(0.5, -0.7, n.y);
      const x = n.x * sag * lump * r;
      const y = (n.y * long * lump - 0.07) * r;
      const z = n.z * sag * lump * r;
      positions.push(at[0] + d.x * r * 0.8 + x, at[1] + d.y * r * 0.8 + y, at[2] + d.z * r * 0.8 + z);
      const rough = noise3(n.x * 3 + seed, n.y * 3, n.z * 3 - seed);
      const branch = Math.max(1 - Math.abs(noise3(n.x * 2.3 + seed * 3, n.y * 2.3, n.z * 2.3)) * 8, 0.75 - Math.abs(noise3(n.x * 4.4, n.y * 4.4 + seed, n.z * 4.4)) * 7);
      const filled = step(0.42, 0.26, n.y + rough * 0.12);
      const acid = mix(paint.liquid, paint.hot, step(0.05, 0.75, 0.45 - Math.abs(n.y + 0.2) * 0.7 + rough * 0.7));
      surfaces.push(mix(mix(mix(paint.film, acid, filled), paint.vein, Math.max(0, branch) * 0.85), paint.neck, step(-0.62, -0.86, c)));
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * segments + j;
      const b = i * segments + ((j + 1) % segments);
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  return finish(positions, null, indices, surfaces);
}

/** Hanging drop, `r` wide, with its lowest point just under `at`. */
export function droplet(at: Vec3, r: number, paint: Surface, segments = 6): Sculpt {
  return loft([[at[0], at[1] + r * 3, at[2]], [at[0], at[1] + r, at[2]], [at[0], at[1] - r, at[2]]], {
    segments, steps: 6, up: [1, 0, 0],
    section: (u, j) => {
      const w = Math.max(0.002, r * along([0.05, 0.18, 0.45, 0.95, 1.05, 0.75, 0.05], u));
      return [Math.cos((j / segments) * TAU) * w, Math.sin((j / segments) * TAU) * w];
    },
    paint: () => paint,
  });
}

/** Loose drops thrown from `at`: they lie further apart and get smaller the further they are along `throwTo`. Scale the part to spread them. */
export function spray(at: Vec3, throwTo: Vec3, spread: number, count: number, r: number, seed: number, paint: Surface): Sculpt[] {
  return Array.from({ length: count }, (_, i) => {
    const u = (i + 0.5) / count;
    const a = i * 2.4 + seed;
    const w = spread * Math.sqrt(u) * (0.55 + 0.45 * noise3(i * 3.7, seed, 1));
    const k = 1.25 - u * 0.8;
    return droplet([at[0] + throwTo[0] * u + Math.cos(a) * w, at[1] + throwTo[1] * u + Math.sin(a * 1.7) * w * 0.35, at[2] + throwTo[2] * u + Math.sin(a) * w], r * k, paint);
  });
}

/** Skin pushed up from below by something with knuckles; meant to slide out along `normal`. `peaks` are x, y, height, width in units of `r`. */
export function bulge(at: Vec3, normal: Vec3, r: number, peaks: ReadonlyArray<readonly [number, number, number, number]>, skin: Surface, taut: Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const n = v(normal).normalize();
  const side = new Vector3(0, 1, 0).cross(n).normalize();
  const up = new Vector3().crossVectors(n, side);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const RINGS = 6;
  const SEGMENTS = 16;
  for (let i = 0; i <= RINGS; i++) {
    for (let j = 0; j < SEGMENTS; j++) {
      const a = (j / SEGMENTS) * TAU;
      const q = Math.max(0.01, 1 - i / RINGS);
      const x = Math.cos(a) * q;
      const y = Math.sin(a) * q;
      let h = 0;
      for (const [px, py, ph, pw] of peaks) h = Math.max(h, ph * Math.exp(-Math.hypot(x - px, y - py) / pw));
      const p = v(at).addScaledVector(side, x * r).addScaledVector(up, y * r).addScaledVector(n, (h * step(1, 0.75, q) + (1 - q * q) * 0.25 - 0.3 * step(0.8, 1, q)) * r);
      positions.push(p.x, p.y, p.z);
      surfaces.push(mix(skin, taut, step(0.25, 0.8, h)));
      if (i === RINGS) continue;
      const next = (j + 1) % SEGMENTS;
      const b = i * SEGMENTS;
      indices.push(b + j, b + next, b + SEGMENTS + j, b + next, b + SEGMENTS + next, b + SEGMENTS + j);
    }
  }
  return finish(positions, null, indices, surfaces);
}

/** Offset a part from its pivot to the point `f` (0..1) of a sampled path. */
export function glide(p: PartPose, path: ReadonlyArray<Vec3>, pivot: Vec3, f: number): void {
  const at = Math.max(0, Math.min(1, f)) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(at));
  const t = at - i;
  const a = path[i];
  const b = path[i + 1];
  p.x = a[0] + (b[0] - a[0]) * t - pivot[0];
  p.y = a[1] + (b[1] - a[1]) * t - pivot[1];
  p.z = a[2] + (b[2] - a[2]) * t - pivot[2];
}

/** Evenly spaced points of a smooth curve. */
export function sample(points: ReadonlyArray<Vec3>, count: number): Vec3[] {
  return new CatmullRomCurve3(points.map(v), false, 'centripetal').getSpacedPoints(count).map(point);
}

// ---- Clockwork. Busy changes how far things move, never the clock they run on, or they would race when work begins ----

export const frac = (x: number): number => x - Math.floor(x);
/** 0..1..0 between two moments. */
export const during = (f: number, from: number, to: number): number => (f <= from || f >= to ? 0 : Math.sin(((f - from) / (to - from)) * Math.PI));
/** A heartbeat every 1/rate seconds, 0..1. */
export const throb = (clock: number, rate: number): number => Math.exp(-frac(clock * rate) * 5) * Math.min(1, frac(clock * rate) * 14);
