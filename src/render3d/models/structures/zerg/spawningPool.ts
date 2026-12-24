import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { Detail, ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Poses, type Sculpt, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import {
  addRoots, along, glowPair, growBody, grown, loft, mix, muscle, polar, sac, scale, shell, shellAlong, spikePaint,
  squarish, step, tusk, Z,
} from './shared';

/** Bearings of the claws, front pair first; the front stays open for the spill. */
const CLAWS = [0.62, 1.27, 1.98, 2.7, -2.76, -2.05, -1.3, -0.6];
/** Height of each claw: low in front so they never hide the liquid, towering at the back. */
const TALL = [0.74, 0.98, 1.2, 1.42, 1.34, 1.24, 0.94, 0.8];
/** Bearings between neighbouring claws, where the shell lips sit. */
const GAPS = [...CLAWS.slice(0, -1).map((a, i) => (i === 3 ? Math.PI : (a + CLAWS[i + 1]) / 2)), 0.33, -0.31];
/** Bearing, distance, size and the place in the common cycle at which it bursts; one at a time, so they share one splash. */
const BUBBLES: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.3, 0.14, 0.15, 0.02], [2.1, 0.45, 0.125, 0.23], [3.6, 0.34, 0.165, 0.41], [4.9, 0.56, 0.1, 0.62], [5.8, 0.42, 0.135, 0.8],
];
const FLUID_Y = 0.36;
const FLUID_R = 0.9;

// The shell of the Zergling, which hatches from what is brewed here
const SHELL = tint(S.chitin, 0x37323f, { rough: 0.52, metal: 0.04 });
const RIM = tint(S.chitin, 0x94805f, { rough: 0.55 });
const PLATE = { base: SHELL, rim: RIM } as const;

const FLUID = {
  abyss: { color: 0x15300a, metal: 0, rough: 0.14, glow: 0.14, detail: Detail.None },
  deep: { color: 0x3f7a10, metal: 0, rough: 0.14, glow: 0.3, detail: Detail.None },
  hot: { color: 0x9acb1e, metal: 0, rough: 0.2, glow: 0.5, detail: Detail.None },
  core: { color: 0xe2f062, metal: 0, rough: 0.3, glow: 0.75, detail: Detail.None },
  film: { color: 0x5a8c1a, metal: 0, rough: 0.07, glow: 0.35, detail: Detail.None },
  /** Edge of the seething skin; same kind as `boil`, since a kind cannot fade into another. */
  murk: { color: 0x3a7410, metal: 0, rough: 0.2, glow: 0.45, detail: Detail.Fluid },
  boil: { color: 0xa4dc1c, metal: 0, rough: 0.2, glow: 1.15, detail: Detail.Fluid },
} satisfies Record<string, Surface>;

type Point = [number, number, number];

/** Smooth surface over a grid of `u` (0..1 around or across) and `v` (0..1 along). */
function grid(
  nu: number, nv: number, closed: boolean, at: (u: number, v: number) => Point,
  paint: (u: number, v: number, p: Point) => Surface, open: (u: number, v: number) => number = () => 1,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  const stride = closed ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i < stride; i++) {
      const p = at(i / nu, j / nv);
      positions.push(...p);
      surfaces.push(paint(i / nu, j / nv, p));
      occlusion.push(open(i / nu, j / nv));
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * stride + i;
      const b = j * stride + ((i + 1) % stride);
      indices.push(a, b, a + stride, b, b + stride, a + stride);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(occlusion) };
}

// ---- Basin ----

/** Cross-section of the basin from the ground outside, over the lip, down to the floor of the pool. */
const PROFILE_R = [1.42, 1.33, 1.26, 1.22, 1.17, 1.09, 1.0, 0.92, 0.87, 0.87, 0.9, 0.84, 0.5, 0.001];
const PROFILE_Y = [-0.03, 0.05, 0.18, 0.33, 0.47, 0.56, 0.585, 0.55, 0.47, 0.38, 0.28, 0.17, 0.12, 0.1];

const around = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** Muscle strands run up the flank and twist a little on the way. */
const strands = (a: number, v: number): number => muscle(a + v * 0.5 + noise3(Math.sin(a) * 2, v * 3, Math.cos(a) * 2) * 0.07, 34);

/** Point of the basin at bearing `a`; `v` runs along the profile. */
function basin(a: number, v: number): Point {
  const flank = step(0, 0.1, v) * step(0.62, 0.42, v);
  const lip = step(0.36, 0.5, v) * step(0.72, 0.6, v);
  let socket = 0;
  for (const c of CLAWS) {
    const d = around(a, c) / 0.15;
    if (d * d < 9) socket = Math.max(socket, Math.exp(-d * d));
  }
  const x = Math.sin(a);
  const z = Math.cos(a);
  const front = around(a, 0);
  const spout = Math.exp(-(front * front) / 0.04);
  const outer = step(0.6, 0.35, v);
  const toes = 0.5 + 0.5 * noise3(x * 5.5, 4, z * 5.5);
  let out = flank * ((strands(a, v) - 0.6) * 0.055 + socket * 0.075 + noise3(x * 4, v * 9, z * 4) * 0.03);
  // Gum folds pinch the lip into uneven lobes
  out += lip * ((muscle(a * 1 + 0.2, 26) - 0.7) * 0.05 + noise3(x * 6, v * 12, z * 6) * 0.025);
  // The spill has eaten itself a channel
  out -= 0.1 * Math.exp(-(front * front) / 0.013) * step(0.8, 0.55, v);
  const r = along(PROFILE_R, v) * (1 + (squarish(a, 0.3) - 1) * outer) + (toes - 0.5) * 0.16 * step(0.16, 0, v);
  const slope = Math.atan2(along(PROFILE_R, v - 0.03) - along(PROFILE_R, v + 0.03), along(PROFILE_Y, v + 0.03) - along(PROFILE_Y, v - 0.03));
  const y = along(PROFILE_Y, v);
  const dip = spout * 0.27 * step(0.3, 0.55, y);
  const reach = r + Math.cos(slope) * out;
  return [x * reach, y + Math.sin(slope) * out - dip + socket * lip * 0.04, z * reach];
}

const STAIN: Surface = { color: 0x55701c, metal: 0, rough: 0.3, glow: 0.25, detail: Detail.Flesh };

function basinPaint(a: number, v: number, p: Point): Surface {
  const n = noise3(p[0] * 5, p[1] * 7, p[2] * 5);
  // Stained and lit by the liquid just above it
  if (v > 0.6) return mix(mix(mix(Z.gut, Z.gutDark, 0.4 + n * 0.4), STAIN, step(0.6, 0.72, v + n * 0.03) * 0.7), FLUID.abyss, step(0.73, 0.8, v));
  const m = strands(a, v);
  const skin = mix(Z.gutDark, mix(S.fleshDark, S.flesh, step(0.05, 0.35, v + n * 0.08)), step(0.15, 0.8, m + n * 0.2));
  const gum = mix(Z.gut, Z.sinew, step(0.3, 0.95, muscle(a + 0.2, 26) + n * 0.3));
  return mix(skin, gum, step(0.36, 0.5, v + n * 0.05));
}

// ---- Liquid ----

/** How far the liquid has wound up at radius `r`; the mesh follows it so streaks stay smooth. */
const vortex = (r: number): number => 3.4 * Math.max(0, 1 - r) ** 1.5;

/** 0..1 brightness of the slowly turning liquid: bright filaments wound into a spiral. */
function swirl(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const turn = vortex(r);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const u = x * c - z * s;
  const w = x * s + z * c;
  const warp = noise3(u * 3, 2, w * 3) * 0.5;
  const broad = noise3(u * 2.6 + warp, 5, w * 2.6 - warp);
  const fine = 1 - Math.min(1, Math.abs(noise3(u * 5.2 + warp * 2, 9, w * 5.2)) * 3.2);
  return 0.42 + broad * 0.55 + fine * 0.38 - step(0.55, 0.88, r) * 0.5;
}

function fluidPaint(x: number, z: number): Surface {
  const v = swirl(x, z);
  if (v < 0.3) return mix(FLUID.abyss, FLUID.deep, step(-0.15, 0.3, v));
  return v < 0.75 ? mix(FLUID.deep, FLUID.hot, step(0.3, 0.75, v)) : mix(FLUID.hot, FLUID.core, step(0.75, 1.25, v));
}

function fluidSurface(): Sculpt {
  return grid(54, 15, true, (u, v) => {
    const r = Math.max(0.002, FLUID_R * (1 - v) ** 0.85);
    const a = u * TAU + vortex(r) * 0.8;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    return [x, FLUID_Y + noise3(x * 5, 1.5, z * 5) * 0.022 + step(0.8, 0.9, r) * 0.012, z];
  }, (_u, _v, p) => fluidPaint(p[0], p[2]));
}

const DOME_R = [1.32, 1.18, 1.04, 0.99, 0.93, 0.78, 0.55, 0.28, 0.01];
const DOME_Y = [-0.12, 0.06, 0.1, 0.24, 0.48, 0.72, 0.9, 1.0, 1.03];

/** Bubble pushing through the skin of the liquid: raised collar, dark waterline, thin bright crown. */
function bubble(at: Vec3, r: number, seed: number, segments = 14, rows = 8): Sculpt {
  return grid(segments, rows, true, (u, v) => {
    const a = u * TAU;
    const q = along(DOME_R, v) * r * (1 + noise3(Math.sin(a) + seed, v, Math.cos(a)) * 0.08);
    return [at[0] + Math.sin(a) * q, at[1] + along(DOME_Y, v) * r * 0.85, at[2] + Math.cos(a) * q];
  }, (_u, v, p) => {
    if (v < 0.13) return FLUID.hot;
    const film = mix(FLUID.deep, FLUID.film, step(0.2, 0.6, v + noise3(p[0] * 20, p[1] * 20, p[2] * 20) * 0.15));
    return mix(film, { ...FLUID.hot, rough: 0.07 }, step(0.6, 1, v) * 0.7);
  });
}

/** Course of the spill in the plane x = 0: out of the pool, over the notch and down its channel to the ground. */
const COURSE = new CatmullRomCurve3(([
  [1.485, -0.01], [1.43, 0.035], [1.35, 0.14], [1.285, 0.27], [1.19, 0.36], [1.04, 0.395], [0.88, 0.392], [0.74, 0.38], [0.6, 0.335],
] as const).map(([z, y]) => new Vector3(0, y, z)), false, 'centripetal');

function spill(width: ReadonlyArray<number>): Sculpt {
  return grid(10, 22, false, (u, t) => {
    const side = u * 2 - 1;
    const w = along(width, t) * (1 + noise3(t * 6 + 3, side > 0 ? 1 : 5, 3) * 0.28);
    const at = COURSE.getPointAt(t);
    const run = COURSE.getTangentAt(t);
    const round = Math.sqrt(Math.max(0, 1 - side * side));
    const h = round * (0.045 + 0.022 * noise3(t * 7, 3, 1) + 0.03 * noise3(side * 3.2, t * 3 + 3, 4)) - 0.03;
    // Off the course to its upper, outer side
    return [side * w, Math.max(0.004 + round * 0.018, at.y - run.z * h), at.z + run.y * h];
  }, (u, t, p) => {
    const edge = Math.abs(u * 2 - 1);
    // Streaks run with the flow
    const n = noise3(p[0] * 22, t * 3 + 3, 1);
    return mix(mix(FLUID.film, FLUID.hot, step(-0.35, 0.6, n)), FLUID.deep, Math.max(step(0.45, 1, edge + n * 0.25), (1 - t) * 0.5, step(0.72, 0.95, t + n * 0.05) * 0.85));
  });
}

// ---- Claws ----

/** Path of one claw in the plane of its bearing (+Z outward): out over the flank, then hooked in across the pool. */
function clawPath(i: number): Vec3[] {
  const h = TALL[i];
  const foot = 1.17 * squarish(CLAWS[i], 0.3);
  const lean = Math.sign(CLAWS[i]) * (0.05 + 0.05 * noise3(i * 3.3, 4, 1));
  return [[0, 0.1, foot - 0.04], [lean * 0.2, h * 0.42, foot + 0.1], [lean * 0.7, h * 0.8, foot + 0.02], [lean * 1.4, h, foot - 0.26], [lean * 2, h * 0.9, foot * 0.5]];
}

const CLAW_R = [0.15, 0.135, 0.115, 0.085, 0.048, 0.002];

/** Bone claw: rounded back, keen inner edge, swollen growth rings toward the root. */
function claw(path: ReadonlyArray<Vec3>, size: number): Sculpt {
  return loft(path, {
    segments: 10, steps: 21, up: [0, 0, 1],
    section: (u, j) => {
      const a = (j / 10) * TAU;
      const c = Math.cos(a);
      const f = u * 11 - Math.floor(u * 11);
      const r = Math.max(0.0015, along(CLAW_R, u) * size * (1 + (1 - f) * 0.17 * step(0.8, 0.45, u)));
      return [c > 0 ? c * r : c * r * 1.45, Math.sin(a) * r * (c < -0.5 ? 0.62 : 0.86)];
    },
    paint: (u, j, x, y, z) => {
      const n = noise3(x * 7, y * 7, z * 7) * 0.07;
      const f = u * 11 - Math.floor(u * 11);
      const keen = Math.max(0, -Math.cos((j / 10) * TAU));
      const horn = mix(mix(S.fleshDark, Z.boneDark, step(0.16, 0.42, u + n)), Z.boneTip, step(0.5, 0.92, u + n + keen * 0.12));
      return mix(horn, Z.shellDark, (f > 0.84 || f < 0.05 ? 0.55 : 0) * step(0.85, 0.5, u));
    },
  });
}

function addClaw(b: ModelBuilder, i: number): void {
  const part = `rib${i}`;
  const path = clawPath(i);
  const size = 0.82 + TALL[i] * 0.16;
  const placed = { rot: [0, CLAWS[i], 0] as Vec3 };
  b.addSculpt(part, claw(path, size), placed);
  // Two scutes climb the back; the hook stays bare bone
  const SCUTES: ReadonlyArray<readonly [number, number, number, number]> = [[0.0, 0.36, 0.17, 0.25], [0.2, 0.62, 0.15, 1]];
  for (const [from, to, w, team] of SCUTES) {
    b.addSculpt(part, shellAlong(path, from, to, [0.05, 0.075, 0.09, 0.085], [w * 0.95 * size, w * size, w * 0.88 * size, w * 0.55 * size, 0.01],
      { ...PLATE, arch: 1.15, up: [0, 0, 1], steps: 9, across: 6, rings: 3, ringDepth: 0.028, keel: 0.045, thickness: 0.05, team }), placed);
  }
  const curve = new CatmullRomCurve3(path.map((q) => new Vector3(...q)), false, 'centripetal');
  // Thorns stand on the scutes
  for (let k = 0; k < 2; k++) {
    const q = curve.getPointAt(0.3 + k * 0.2);
    const z = q.z + 0.15 - k * 0.01;
    b.addSculpt(part, tusk([[q.x, q.y - 0.03, z - 0.05], [q.x, q.y + 0.03, z + 0.05], [q.x, q.y + 0.13 - k * 0.02, z + 0.085]], [0.045 - k * 0.008, 0.03, 0.002],
      { segments: 5, steps: 5, paint: spikePaint(Z.spike, Z.boneTip, 0.35) }), placed);
  }
  // Barbs along the inner edge
  for (let k = 0; k < 3; k++) {
    const u = 0.42 + k * 0.13;
    const q = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    // Inward normal in the plane of the claw
    const ny = t.z;
    const nz = -t.y;
    const r = along(CLAW_R, u) * size;
    const l = 0.13 - k * 0.018;
    const from = r * 0.9;
    const tip = r * 1.3 + l;
    b.addSculpt(part, tusk([[q.x, q.y + ny * from, q.z + nz * from], [q.x, q.y + ny * (from + l * 0.6) + t.y * 0.01, q.z + nz * (from + l * 0.6) + t.z * 0.01],
      [q.x, q.y + ny * tip + t.y * 0.06, q.z + nz * tip + t.z * 0.06]],
    [0.04 - k * 0.005, 0.024, 0.002], { segments: 5, steps: 4, paint: spikePaint(Z.boneDark, Z.boneTip, 0.2) }), placed);
  }
}

/** Shell lip between two claws: a broad scute folded over the gum and a skirt scute tucked under it. */
function addLip(b: ModelBuilder, part: string, a: number, i: number): void {
  const k = squarish(a, 0.3);
  const j = noise3(i * 4.1, 7, 3);
  const w = i > 6 ? 0.72 : 1 + j * 0.16;
  const placed = { rot: [0, a + j * 0.05, 0] as Vec3 };
  // Every other lip has split down the middle, one half riding over the other
  const halves = i % 2 && i < 7 ? [-1, 1] : [0];
  for (const h of halves) {
    const x = h * 0.13;
    const up = h > 0 ? 0.03 : 0;
    const half = (h ? 0.64 : 1) * w;
    const long = h > 0 ? 0.05 : 0;
    b.addSculpt(part, shell([[x * 1.1, 0.27 + up, 1.35 * k], [x, 0.5 + up, 1.265 * k], [x, 0.655 + up, 1.1 * k], [x * 1.05, 0.655 + up, 0.96], [x * 0.95, 0.55 + up, 0.82 - long]],
      [0.23 * half, 0.275 * half, 0.26 * half, 0.17 * half, 0.006],
      { ...PLATE, arch: 0.92, up: [0, 0, 1], steps: 16, across: 6, rings: 4, ringDepth: 0.05, keel: 0.045, thickness: 0.055, team: h > 0 ? 0.65 : 1 }), placed);
    b.addSculpt(part, tusk([[x, 0.6 + up, 1.17 * k], [x, 0.7 + up, 1.24 * k], [x, 0.81 + up, 1.24 * k]], [0.05, 0.034, 0.002],
      { segments: 5, steps: 5, up: [0, 0, 1], paint: spikePaint(Z.spike, Z.boneTip, 0.35) }), placed);
  }
  b.addSculpt(part, shell([[0, 0.38, 1.24 * k], [0, 0.24, 1.335 * k], [0, 0.1, 1.41 * k], [0, 0.0, 1.48 * k]], [0.24 * w, 0.24 * w, 0.17 * w, 0.01],
    { ...PLATE, arch: 0.9, up: [0, 1, 0], steps: 9, across: 6, rings: 3, ringDepth: 0.045, keel: 0.035, thickness: 0.05, team: 0.15 }), placed);
}

// ---- What swims in it ----

/** Plated back of something nearly hatched, lying at the surface along +Z. */
function addSwimmer(b: ModelBuilder): void {
  const y = FLUID_Y;
  const spine: Vec3[] = [[0, y - 0.14, -0.34], [0, y - 0.02, -0.19], [0, y + 0.03, 0], [0, y - 0.02, 0.18], [0, y - 0.13, 0.31]];
  b.addSculpt('swim', tusk(spine, [0.03, 0.09, 0.115, 0.1, 0.05], { segments: 9, steps: 10, flat: 0.8, paint: () => tint(S.fleshDark, 0x5e3230, { rough: 0.2 }) }));
  for (let i = 0; i < 4; i++) {
    const from = 0.1 + i * 0.19;
    b.addSculpt('swim', shellAlong(spine, from, from + 0.25, [0.075, 0.09, 0.1], [0.07, 0.085, 0.065, 0.008],
      { ...PLATE, arch: 1.2, steps: 5, across: 5, rings: 1, ringDepth: 0.012, keel: 0.02, thickness: 0.02, team: i % 2 ? 0.6 : 1 }));
    const z = -0.2 + i * 0.12;
    b.addSculpt('swim', tusk([[0, y + 0.06, z], [0, y + 0.13, z - 0.03], [0, y + 0.17 - Math.abs(i - 1.5) * 0.02, z - 0.08]], [0.02, 0.013, 0.001], { segments: 5, steps: 4 }));
  }
  // Water piled up over it, darkened by the body below
  b.addSculpt('shade', grid(22, 5, true, (u, v) => {
    const a = u * TAU;
    const tail = Math.cos(a) < 0 ? 1.35 : 1;
    const q = Math.max(0.004, 1 - v);
    return [Math.sin(a) * q * 0.17, y + 0.034 * (1 - q * q) - 0.014, Math.cos(a) * q * 0.36 * tail];
  }, (_u, v) => mix(FLUID.hot, FLUID.abyss, step(0, 0.55, v) * 0.85)));
  // A reaping claw, still soft at the root
  const arm: Vec3[] = [[0, y - 0.16, -0.03], [0, y + 0.06, -0.06], [0, y + 0.22, 0.0]];
  b.addSculpt('claw', tusk(arm, [0.04, 0.045, 0.03], { segments: 7, steps: 5, paint: (u) => mix(tint(S.flesh, 0x5e3230), SHELL, u) }));
  b.addSculpt('claw', tusk([[0, y + 0.19, -0.04], [0, y + 0.32, 0.03], [0, y + 0.32, 0.17], [0, y + 0.2, 0.28]], [0.032, 0.036, 0.024, 0.001],
    { segments: 7, steps: 9, flat: 1.5, paint: spikePaint(Z.boneDark, Z.boneTip, 0.1) }));
  b.addSculpt('claw', tusk([[0, y + 0.22, -0.03], [0, y + 0.3, -0.07], [0, y + 0.33, -0.14]], [0.022, 0.014, 0.001], { segments: 5, steps: 4 }));
}

/** Ring of drops thrown up where a bubble has burst, drawn once and moved about. */
function addSplash(b: ModelBuilder): void {
  const y = FLUID_Y;
  b.addSculpt('splash', grid(24, 4, true, (u, v) => {
    const a = u * TAU;
    const jag = 0.75 + 0.25 * Math.sin(u * TAU * 5) + 0.15 * Math.sin(u * TAU * 3 + 1);
    return [Math.sin(a) * [0.17, 0.15, 0.145, 0.12, 0.09][v * 4], y + [-0.03, 0.02, 0.05 * jag + 0.02, 0.02, -0.03][v * 4], Math.cos(a) * [0.17, 0.15, 0.145, 0.12, 0.09][v * 4]];
  }, (_u, v) => (v === 0.5 ? FLUID.core : FLUID.hot)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + noise3(i * 3.3, 1, 1) * 0.4;
    const h = 0.12 + 0.07 * noise3(i * 5.7, 2, 1);
    b.addSculpt('splash', tusk([polar(a, 0.178, y + h - 0.02), polar(a, 0.19, y + h + 0.018)], [0.004, 0.016, 0.019, 0.015, 0.004], { segments: 6, steps: 4, paint: () => FLUID.core }));
  }
}

const RIB_NAMES = CLAWS.map((_, i) => `rib${i}`);
const BUBBLE_NAMES = BUBBLES.map((_, i) => `bubble${i}`);
/** Lip plates move in three sections, so that a breath can run round the rim. */
const SECTIONS = ['platesR', 'platesB', 'platesL'] as const;
const sectionOf = (a: number): string => (Math.cos(a) < -0.55 ? 'platesB' : a > 0 ? 'platesR' : 'platesL');
/** Path of the blob that creeps down the spill. */
const SLIDE = COURSE.getSpacedPoints(18).slice(1, 12).reverse().map((q): Point => [0, q.y + 0.015, q.z + 0.01]);
/** Tip of the claw that drips. */
const DRIPPER = 1;
const TIP = ((): Point => {
  const path = clawPath(DRIPPER);
  const [x, y, z] = path[path.length - 1];
  const c = Math.cos(CLAWS[DRIPPER]);
  const s = Math.sin(CLAWS[DRIPPER]);
  return [x * c + z * s, y, z * c - x * s];
})();

/** Living basin: spawn fluid that rolls and bubbles over something that swims, gripped by claws that hook in from between shell lips. */
export function spawningPool(): Model {
  const b = new ModelBuilder();
  b.part('root').part('lip', [0, 0.3, 0], 'root').part('fluid', [0, FLUID_Y, 0], 'root').part('swell', [0, FLUID_Y, 0], 'fluid')
    .part('boil', [0, FLUID_Y, 0], 'root').part('frothA', [0, FLUID_Y, 0], 'fluid').part('frothB', [0, FLUID_Y, 0], 'fluid').part('splash', [0, FLUID_Y, 0], 'fluid')
    .part('shade', [0, FLUID_Y, 0], 'root').part('swim', [0, FLUID_Y, 0], 'root').part('claw', [0, FLUID_Y - 0.1, 0], 'root')
    .part('sacs', [0, 0.06, 0], 'root').part('spill', [0, 0, 1.4], 'root').part('drip', [0, 0.4, 1.1], 'spill');
  for (const name of SECTIONS) b.part(name, [name === 'platesB' ? 0 : name === 'platesR' ? 1.1 : -1.1, 0.12, name === 'platesB' ? -1.1 : 0.3], 'root');
  BUBBLES.forEach(([a, r], i) => b.part(BUBBLE_NAMES[i], polar(a, r, FLUID_Y), 'fluid'));
  CLAWS.forEach((a, i) => b.part(RIB_NAMES[i], polar(a, 1.12, 0.12), 'root'));
  b.part('drop', TIP, RIB_NAMES[DRIPPER]);

  b.addSculpt('root', grid(136, 30, true, (u, v) => basin(u * TAU, v), (u, v, p) => basinPaint(u * TAU, v, p),
    (u, v) => 1 - 0.45 * step(0.5, 0.05, strands(u * TAU, v)) * step(0.5, 0.35, v)),
  {}, { skin: { part: 'lip', weight: (x, y, z) => step(0.2, 0.5, y) * step(0.7, 0.95, Math.hypot(x, z)) } });
  addRoots(b, 'root', 15, 1.2, 1.44, 0.06, 4, 0.33);

  b.addSculpt('fluid', fluidSurface(), {}, { skin: { part: 'swell', weight: (x, _y, z) => 0.5 + noise3(x * 2.8, 3, z * 2.8) * 0.9 } });
  // Seething skin that pushes through from below while the pool works; it also is what floods the ground at the end
  b.addSculpt('boil', grid(48, 9, true, (u, v) => {
    const a = u * TAU;
    const r = Math.max(0.002, (1 - v) * 0.88 * (1 - v * 0.1 + (1 - v) * 0.13 * noise3(Math.sin(a) * 2.6, 3, Math.cos(a) * 2.6)));
    return [Math.sin(a) * r, FLUID_Y + noise3(Math.sin(a) * r * 4.5, 8, Math.cos(a) * r * 4.5) * 0.06 - step(0.1, 0, v) * 0.03, Math.cos(a) * r];
  }, (_u, v, p) => mix(FLUID.boil, FLUID.murk, step(0.3, 0, v) * 0.6 + step(0.02, -0.05, p[1] - FLUID_Y) * 0.7)));
  BUBBLES.forEach(([a, r, size], i) => b.addSculpt(BUBBLE_NAMES[i], bubble(polar(a, r, FLUID_Y), size, i * 3)));
  for (let i = 0; i < 26; i++) {
    const n = noise3(i * 7.7, 2, 5);
    const r = i % 3 ? 0.74 + n * 0.08 : 0.2 + (0.5 + n * 0.5) * 0.45;
    b.addSculpt(i % 2 ? 'frothA' : 'frothB', bubble(polar(i * 2.4 + n, r, FLUID_Y), 0.036 + 0.02 * noise3(i * 3.1, 9, 1), i, 7, 5));
  }
  addSplash(b);
  addSwimmer(b);
  b.addSculpt('spill', spill([0.2, 0.135, 0.1, 0.095, 0.1, 0.13, 0.19, 0.26]));
  b.addSculpt('drip', bubble([0, 0.4, 1.1], 0.05, 2, 9, 6));
  b.addSculpt('drop', tusk([[TIP[0], TIP[1] + 0.05, TIP[2]], [TIP[0], TIP[1] - 0.02, TIP[2]], [TIP[0], TIP[1] - 0.05, TIP[2]]], [0.003, 0.014, 0.023, 0.005],
    { segments: 6, steps: 6, up: [1, 0, 0], paint: () => FLUID.hot }));

  // Gum teeth lean in over the waterline
  const TEETH = 30;
  for (let i = 0; i < TEETH; i++) {
    const n = noise3(i * 5.3, 1, 8);
    const a = ((i + 0.5 + n * 0.3) / TEETH) * TAU;
    if (Math.cos(a) > 0.95) continue;
    const l = 0.13 + n * 0.05;
    b.addSculpt('root', tusk([polar(a, 0.95, 0.52), polar(a, 0.86, 0.56), polar(a, 0.86 - l, 0.5)], [0.04, 0.032, 0.002],
      { segments: 5, steps: 4, paint: spikePaint(Z.boneDark, Z.boneTip, 0.15) }), {}, { skin: { part: 'lip', weight: () => 1 } });
  }
  CLAWS.forEach((_, i) => addClaw(b, i));
  GAPS.forEach((a, i) => addLip(b, sectionOf(a), a, i));

  // Spawn sacs swell out of the flank beside the spill and behind the side claws
  const spawn = glowPair(0x2c4a10, 0x8cc22c, 0.6);
  for (const [a, r, y, size] of [
    [0.45, 1.27, 0.15, 0.115], [0.5, 1.36, 0.05, 0.085], [-0.45, 1.27, 0.16, 0.11], [1.08, 1.3, 0.17, 0.115], [-1.52, 1.25, 0.18, 0.12], [-1.44, 1.34, 0.06, 0.085],
  ] as const) {
    b.addSculpt('sacs', sac([0, 0, 0], size, spawn, a * 9, 1.15, 10, 0.9), { at: polar(a, r, y), rot: [0.9, a, 0] });
    // Lids of flesh hold each sac in its socket
    b.addSculpt('sacs', grid(12, 3, true, (u, v) => {
      const at = -u * TAU;
      const q = size * [1.02, 1.2, 1.32, 1.3][v * 3 | 0] * (1 + 0.08 * Math.sin(at * 3 + a * 7));
      return [Math.sin(at) * q, size * ([0.5, 0.42, 0.05, -0.5][v * 3 | 0] + 0.12 * Math.sin(at * 2 + a * 5)), Math.cos(at) * q];
    }, (_u, v) => mix(tint(S.flesh, 0x8a5a40), Z.gutDark, v)), { at: polar(a, r, y), rot: [0.9, a, 0] });
  }

  return b.build({ height: 1.4, radius: 1.5 }, animate);
}

// ---- Motion. Busy changes how far things move, never the clock they run on, or they would race when work begins ----

const frac = (v: number): number => v - Math.floor(v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0..1..0 between two moments. */
const during = (f: number, from: number, to: number): number => (f <= from || f >= to ? 0 : Math.sin(((f - from) / (to - from)) * Math.PI));

/** Seconds from one bubble's birth to its next, idle and boiling. */
const CALM = 6.2;
const BOIL = 1.9;

/** Size of a bubble at `f` of its life: a slow swell, a tremble, then gone. */
function swellOf(f: number): number {
  if (f > 0.965) return Math.max(0.001, (1 - f) / 0.035) * 1.12;
  return 0.12 + 0.95 * Math.sqrt(f) + (f > 0.8 ? Math.sin(f * 150) * 0.03 : 0);
}

function bubbles(p: Poses, s: AnimState, clock: number): void {
  const slow = clock / CALM;
  const fast = clock / BOIL;
  const boiling = s.busy > 0.5;
  // The bubble that burst last throws the splash
  let last = 0;
  let youngest = 1;
  for (let i = 0; i < BUBBLES.length; i++) {
    const offset = BUBBLES[i][3];
    const calm = frac(slow + offset);
    const wild = frac(fast + offset);
    const size = lerp(swellOf(calm), swellOf(wild) * 1.45, s.busy) * (1 - s.death);
    const dome = p[BUBBLE_NAMES[i]];
    dome.sx = dome.sz = Math.max(0.001, size);
    dome.sy = Math.max(0.001, size * (1 + 0.12 * Math.sin(clock * 4 + i * 2)));
    dome.y = size * 0.01;
    const f = boiling ? wild : calm;
    if (f < youngest) { youngest = f; last = i; }
  }
  const age = (youngest * (boiling ? BOIL : CALM)) / 0.5;
  const [a, r, size] = BUBBLES[last];
  p.splash.x = Math.sin(a) * r;
  p.splash.z = Math.cos(a) * r;
  const k = size / 0.13;
  const up = age < 1 && s.death === 0 ? Math.sin(Math.sqrt(age) * Math.PI) : 0;
  p.splash.sx = p.splash.sz = Math.max(0.001, k * (0.55 + 0.75 * Math.min(1, age)));
  p.splash.sy = Math.max(0.001, up * k * (1.05 + 0.3 * s.busy));
  p.splash.y = up * 0.03 - (1 - up) * 0.05;
}

/** It circles below, humps over the surface once in a while, and later puts one claw out. */
function swimmer(p: Poses, s: AnimState, clock: number): void {
  const f = frac(clock / 8.5);
  const thrash = s.busy * (0.55 + 0.45 * Math.sin(clock * 2.3));
  const hump = Math.max(during(f, 0.12, 0.34), thrash) * (1 - s.death);
  const reach = Math.max(during(f, 0.6, 0.78), s.busy * during(frac(clock / 2.6), 0.2, 0.75)) * (1 - s.death);
  const a = clock * 0.55 + Math.sin(clock * 0.4) * 0.5;
  const r = 0.44 + 0.1 * Math.sin(clock * 0.31);
  const heading = a + Math.PI / 2;
  const grownUp = grown(s.build, 0.75, 1);
  const { swim, shade, claw } = p;
  swim.x = shade.x = Math.sin(a) * r;
  swim.z = shade.z = Math.cos(a) * r;
  swim.ry = shade.ry = heading;
  swim.y = shade.y = p.fluid.y;
  swim.y += lerp(-0.24, 0.035, hump);
  // Rolls through like a dolphin: head first up, then down
  swim.rx = Math.cos(Math.max(0, Math.min(1, (f - 0.12) / 0.22)) * Math.PI) * -0.4 * (1 - s.busy) + Math.sin(clock * 5) * 0.12 * s.busy;
  swim.rz = Math.sin(clock * 3.1) * (0.08 + 0.15 * s.busy);
  scale(swim, grownUp);
  shade.y += -0.02 + 0.02 * Math.max(hump, reach) + 0.012 * Math.sin(clock * 0.9);
  shade.sx = grownUp * (0.85 + 0.35 * hump);
  shade.sz = grownUp * (0.9 + 0.2 * hump);
  shade.sy = grownUp * (1 + 0.5 * hump);
  claw.x = Math.sin(a + 0.75) * (r + 0.02);
  claw.z = Math.cos(a + 0.75) * (r + 0.02);
  claw.ry = heading + 0.6;
  claw.y = p.fluid.y + lerp(-0.42, 0, Math.min(1, reach * 1.6));
  // Gropes at the air, then hooks down
  claw.rx = -0.5 + 0.9 * reach + Math.sin(clock * 7) * 0.12 * reach;
  scale(claw, grownUp);
}

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const alive = 1 - s.death;
  const calmBreath = Math.sin(clock * 1.25);
  const beat = Math.exp(-frac(clock * 0.62) * 6) * lerp(0.5, 0, s.busy) + Math.exp(-frac(clock * 1.7) * 4) * s.busy;
  const hurt = 1 - s.health;

  p.lip.sx = p.lip.sz = 1 + calmBreath * 0.014 + beat * 0.02;
  p.lip.sy = 1 + beat * 0.07 + calmBreath * 0.02 - 0.45 * smooth(s.death * 1.6);
  p.lip.rz = Math.sin(clock * 0.7) * 0.008;

  // --- Fluid: rolls about slowly tilting axes, sinks when the basin is wounded
  const level = -0.22 * (1 - grown(s.build, 0.1, 0.7)) - 0.07 * hurt - 0.4 * smooth(s.death * 1.5);
  p.fluid.y = calmBreath * 0.012 + s.busy * (0.02 + 0.012 * Math.sin(clock * 6)) + level;
  p.fluid.ry = clock * 0.13;
  p.swell.y = Math.sin(clock * 1.5) * 0.026 + Math.sin(clock * 5.3) * 0.022 * s.busy;
  p.swell.rx = Math.sin(clock * 0.9) * 0.035;
  p.swell.rz = Math.cos(clock * 0.75) * 0.035;
  p.boil.y = p.fluid.y - 0.1 + s.busy * (0.1 + 0.014 * Math.sin(clock * 4.1));
  p.boil.ry = -clock * 0.2;
  p.boil.sy = 1 + s.busy * 0.6 * Math.sin(clock * 3.3);
  const pop = Math.sin(clock * 8.5);
  p.frothA.sy = 0.5 + 0.12 * calmBreath + s.busy * (0.9 + 0.6 * pop);
  p.frothB.sy = 0.5 - 0.12 * calmBreath + s.busy * (0.9 - 0.6 * pop);
  p.frothA.y = p.frothB.y = -0.006 + s.busy * 0.012;
  p.frothA.ry = 0.2 * Math.sin(clock * 0.3);
  bubbles(p, s, clock);
  swimmer(p, s, clock);

  // --- Rim: a breath runs round it from the right over the back to the left
  const open = grown(s.build, 0.3, 0.8);
  for (let i = 0; i < SECTIONS.length; i++) section(p[SECTIONS[i]], s, open, i, Math.sin(clock * 1.25 - i * 1.1), Math.sin(clock * 3.4 - i * 1.6));
  p.sacs.sy = grown(s.build, 0.4, 0.9) * (1 + 0.06 * Math.sin(clock * 1.9) + beat * 0.2) * (1 - 0.6 * s.death);
  p.sacs.sx = p.sacs.sz = 1 + beat * 0.02;

  // --- Claws: at rest they sway one after another and each stretches in turn; at work they knead the pool in a wave
  for (let i = 0; i < CLAWS.length; i++) {
    const rib = p[RIB_NAMES[i]];
    const g = grown(s.build, 0.15 + (i % 4) * 0.07, 0.75 + (i % 4) * 0.08);
    scale(rib, g);
    const turn = i / CLAWS.length;
    const stretch = during(frac(clock / 11 - turn), 0, 0.2);
    const knead = Math.max(0, Math.sin(clock * 3.2 - turn * TAU * 2)) ** 1.5;
    const topple = smooth(s.death * 2.2 - noise3(i * 3.7, 1, 4) * 0.5 - 0.3);
    const flex = Math.sin(clock * 1.25 - turn * TAU) * 0.035 * alive + stretch * 0.1 * (1 - s.busy) - s.busy * knead * 0.3 - (1 - g) * 0.7
      + hurt * 0.08 + topple * (1.4 + 0.35 * noise3(i * 2.3, 6, 1));
    // Each one falls its own way
    rib.rx = flex * Math.cos(CLAWS[i]);
    rib.rz = -flex * Math.sin(CLAWS[i]);
    rib.ry = (Math.sin(clock * 0.8 + i * 2.1) * 0.05 + s.busy * 0.12 * Math.sin(clock * 3.2 - turn * TAU * 2 + 1.2)) * alive + topple * 0.5 * noise3(i * 1.9, 2, 8);
    rib.y = -s.busy * knead * 0.03 - topple * 0.06;
  }

  drips(p, s, clock);
  if (s.death > 0) burst(p, s.death);
}

/** One stretch of the shell lips: lifts a little with the breath, claps while busy, breaks off at the end. */
function section(plates: PartPose, s: AnimState, open: number, i: number, wave: number, work: number): void {
  const lift = wave * 0.02 * (1 - s.busy) + Math.max(0, work) * 0.075 * s.busy + smooth(s.death * 2 - i * 0.18) * (0.6 + i * 0.1);
  plates.sy = open * (1 + wave * 0.015);
  if (i === 1) plates.rx = -lift;
  else plates.rz = i === 0 ? -lift : lift;
  plates.y = -0.1 * s.death;
}

/** A blob creeps down the spill; a drop gathers at a claw tip and falls. */
function drips(p: Poses, s: AnimState, clock: number): void {
  const slide = frac(clock * 0.17);
  const at = slide * (SLIDE.length - 1);
  const k = Math.min(SLIDE.length - 2, Math.floor(at));
  p.drip.y = lerp(SLIDE[k][1], SLIDE[k + 1][1], at - k) - 0.43;
  p.drip.z = lerp(SLIDE[k][2], SLIDE[k + 1][2], at - k) - 1.1;
  scale(p.drip, Math.max(0.001, Math.sin(slide * Math.PI)) * grown(s.build, 0.7, 1));
  const f = frac(clock / 3.7);
  const fall = Math.max(0, f - 0.86) * 3.7;
  p.drop.y = -Math.min(4.9 * fall * fall, TIP[1] - FLUID_Y);
  const size = Math.min(1, f * 1.6) * (1 - s.busy) * (1 - s.death) * grown(s.build, 0.9, 1);
  p.drop.sx = p.drop.sz = Math.max(0.001, size * (fall > 0 ? 0.8 : 1));
  p.drop.sy = Math.max(0.001, size * (1 + 0.5 * f));
}

/** The rim gives way, the claws topple outward and the fluid runs out over the ground. */
function burst(p: Poses, death: number): void {
  const t = smooth(death);
  const flood = smooth(death * 1.5 - 0.2);
  p.root.sy *= 1 - 0.42 * t;
  p.root.sx *= 1 + 0.05 * t;
  p.root.sz *= 1 + 0.05 * t;
  p.root.rz += Math.sin(death * 40) * 0.025 * (1 - t);
  p.boil.y = lerp(p.boil.y, 0.045 - FLUID_Y, smooth(death * 5));
  p.boil.sx = p.boil.sz = 1 + 1.12 * flood;
  p.boil.sy = 1;
  p.spill.sy = Math.max(0.05, 1 - 1.3 * t);
  p.spill.sz = 1 - 0.5 * t;
}
