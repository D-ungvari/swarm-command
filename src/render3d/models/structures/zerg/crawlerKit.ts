import { BufferAttribute, BufferGeometry } from 'three';
import {
  footAhead, footLift, ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type PartPose, type Poses, type Sculpt, type Surface, type Vec3,
} from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';
import { loft as limbLoft, plateOf, polished } from '../../zerg/carapace';
import { carry, plant, plantedLeg, type PlantedLeg } from '../../zerg/plantedLeg';
import { loft, mix, polar, step, tusk } from './shared';

/** What the two crawlers have in common: colours, shell plates, digging in and pulling out. Body and five clawed legs are the Spine Crawler's. */

export const C = {
  /** Brown carapace, its deep seams and its worn edge. */
  shell: tint(S.chitin, 0x6a4531, { rough: 0.44 }),
  shellDeep: tint(S.chitin, 0x2a1a16, { rough: 0.55 }),
  stained: tint(S.chitinTeam, 0x84507a, { team: 0.85, rough: 0.42 }),
  rim: tint(S.chitin, 0xb0865a, { rough: 0.44 }),
  thornBase: tint(S.bone, 0x4a2e1e, { rough: 0.4 }),
  thornTip: tint(S.bone, 0xe0c08e, { rough: 0.34 }),
  /** Taut wet hide in the owner's colour, and the same hide in the folds. */
  hide: { ...S.flesh, color: 0x8a4a78, rough: 0.34, team: 0.76 },
  hideDeep: { ...S.flesh, color: 0x3a1a30, rough: 0.42, team: 0.35 },
  /** Bare muscle. */
  arm: tint(S.flesh, 0x7c3c46, { rough: 0.36 }),
  armDeep: tint(S.fleshDark, 0x391824, { rough: 0.42 }),
  sinew: tint(S.flesh, 0x7e4040, { rough: 0.38 }),
  gullet: tint(S.fleshDark, 0x23090f, { rough: 0.3 }),
} satisfies Record<string, Surface>;

// ---- Shapes ----

/** Angular distance to the nearest leg. */
export function toLeg(a: number): number {
  let best = Infinity;
  for (const bearing of LEG_BEARINGS) best = Math.min(best, Math.abs(Math.atan2(Math.sin(a - bearing), Math.cos(a - bearing))));
  return best;
}

/** Curved thorn growing out of a wide root. `dir` need not be normalised; the point bends toward `bend`. */
export function thorn(at: Vec3, dir: Vec3, length: number, radius: number, bend: Vec3 = [0, 0.25, 0], segments = 6, pale = 1): Sculpt {
  const n = Math.hypot(...dir);
  const along = (t: number, b: number): Vec3 => [
    at[0] + (dir[0] / n * t + bend[0] * b) * length, at[1] + (dir[1] / n * t + bend[1] * b) * length, at[2] + (dir[2] / n * t + bend[2] * b) * length,
  ];
  return tusk([along(-0.25, 0), along(0.3, 0.05), along(1, 1)], [radius * 1.3, radius * 0.95, radius * 0.5, 0.001], {
    segments, steps: 5, paint: (u) => mix(C.thornBase, C.thornTip, step(0.25, 0.75, u) * pale),
  });
}

/** Ring of thorns leaning outward and up. */
export function thornRing(b: ModelBuilder, part: string, count: number, r: number, y: number, lift: number, length: number, radius: number, turn = 0): void {
  for (let i = 0; i < count; i++) {
    const n = noise3(i * 2.7 + r * 31, y * 17, 4.4);
    const a = turn + ((i + n * 0.18) / count) * TAU;
    b.addSculpt(part, thorn(polar(a, r, y + n * 0.008), [Math.sin(a) * Math.cos(lift), Math.sin(lift), Math.cos(a) * Math.cos(lift)], length * (1 + n * 0.3), radius * (1 + n * 0.15)));
  }
}

/** Angles of mesh columns around the axis: `parts` equal sectors, each cut at the given fractions. Lines on the seams keep them crisp. */
export function columns(parts: number, cuts: ReadonlyArray<number>, offset = 0): number[] {
  const out: number[] = [];
  for (let i = 0; i < parts; i++) for (const c of cuts) out.push(((i + c - offset) / parts) * TAU);
  return out;
}

/** One ring of a turned shape: radius and height, colour and light at bearing `a`. */
export interface Ring { at: (a: number) => readonly [number, number]; paint: (a: number, x: number, y: number, z: number) => Surface; light?: number }

/** Shape turned around the upright axis whose rings may bulge, dip and fold back. Rings run up the outside and down the inside. */
export function turned(angles: ReadonlyArray<number>, rings: ReadonlyArray<Ring>): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  const n = angles.length;
  rings.forEach((ring, j) => {
    for (let i = 0; i < n; i++) {
      const a = angles[i];
      const [r, y] = ring.at(a);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      positions.push(x, y, z);
      surfaces.push(ring.paint(a, x, y, z));
      occlusion.push(ring.light ?? 1);
      if (j === 0) continue;
      const k = (i + 1) % n;
      const p = (j - 1) * n;
      indices.push(p + i, p + k, p + n + i, p + k, p + n + k, p + n + i);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(occlusion) };
}

/** Diamond cross-section with rounded flats: keeled armour and blades. */
function keeled(a: number, sharp: number): number {
  return 1 / (Math.abs(Math.cos(a)) ** sharp + Math.abs(Math.sin(a)) ** sharp) ** (1 / sharp);
}

interface SpikeOptions { segments?: number; steps?: number; up?: Vec3; flat?: number; sharp?: number; paint: (u: number, a: number, x: number, y: number, z: number) => Surface }

/** Tapering keeled spike or sleeve; `radius` gives the half width at `u`. */
export function keeledSpike(points: ReadonlyArray<Vec3>, radius: (u: number) => number, o: SpikeOptions): Sculpt {
  const segments = o.segments ?? 8;
  const flat = o.flat ?? 1;
  const sharp = o.sharp ?? 1.35;
  return loft(points, {
    segments, steps: o.steps ?? 12, up: o.up ?? [0, 0, 1],
    section: (u, j) => {
      const a = (j / segments) * TAU;
      const r = Math.max(0.001, radius(u)) * keeled(a, sharp);
      return [Math.cos(a) * r * flat, Math.sin(a) * r];
    },
    paint: (u, j, x, y, z) => o.paint(u, (j / segments) * TAU, x, y, z),
  });
}

// ---- Body ----

const PLATES = 10;
/** Place within one of the overlapping scutes of the cap, 0..1. */
function scute(a: number): number {
  const f = (a / TAU) * PLATES + 0.25;
  return f - Math.floor(f);
}
/** Columns of the cap: a pair of lines at every seam, where one plate steps down onto the next. */
export const CAP_COLUMNS = columns(PLATES, [0, 0.16, 0.36, 0.56, 0.74, 0.88, 0.965], 0.25);
/** A scute rises toward its free edge and has a low keel. */
export function overlap(a: number): number {
  const f = scute(a);
  return f > 0.95 || f < 0.001 ? (f > 0.95 ? 1 : 0) : (f / 0.95) ** 1.4 * 0.95 + 0.28 * Math.exp(-(((f - 0.46) / 0.1) ** 2));
}
/** Colour of a plate: dark where it slides under its neighbour, worn along its free edge. `lip` 1 on the lower border. */
export function capPaint(a: number, lip = 0): Surface {
  const f = scute(a);
  const streak = step(0, 0.55, noise3(Math.sin(a) * 9, 2, Math.cos(a) * 9)) * 0.45;
  if (f < 0.03) return C.shellDeep;
  // The plates between the legs are stained in the owner's colour
  const between = Math.floor((a / TAU) * PLATES + 0.25 + PLATES) % 2 === 1;
  const base = between ? mix(C.shell, C.stained, step(0.12, 0.3, f) * step(0.92, 0.72, f)) : C.shell;
  return mix(mix(mix(C.shellDeep, base, step(0, 0.3, f)), C.shellDeep, streak), C.rim, Math.max(step(0.72, 0.95, f), lip, 0.55 * Math.exp(-(((f - 0.46) / 0.08) ** 2))));
}

/** Hide of the belly from the middle of the underside up to the shell: radius, height. */
const HIDE: ReadonlyArray<readonly [number, number]> = [[0.02, -0.1], [0.19, -0.095], [0.3, -0.062], [0.37, -0.01], [0.402, 0.045], [0.41, 0.1], [0.398, 0.15], [0.362, 0.195]];
/** Bags bulge between the legs; over each hip a shoulder swells. */
function hideRadius(r: number, y: number, a: number): number {
  const near = toLeg(a);
  return r * (0.88 + 0.14 * step(0.08, 0.5, near) + 0.018 * noise3(Math.sin(a) * 5, y * 9, Math.cos(a) * 5)) + 0.05 * Math.exp(-((near / 0.17) ** 2)) * Math.max(0, 1 - Math.abs(y - 0.17) / 0.11);
}

/** Rings of the belly and of the shell cap above it. `top` is the ring where the cap ends. */
export function bodyRings(top: readonly [number, number]): Ring[] {
  const rings: Ring[] = HIDE.map(([r, y], i) => ({
    at: (a) => [hideRadius(r, y, a), y],
    paint: (a, x, h, z) => mix(mix(C.hide, C.hideDeep, step(0.4, 0.06, toLeg(a)) * 0.75 + step(3, 0, i) + noise3(x * 9, h * 14, z * 9) * 0.45), S.fleshDark, step(2.5, 0.5, i)),
    light: i === HIDE.length - 1 ? 0.4 : 1,
  }));
  // Lower border: a rounded tab per scute, raised where a leg passes under it
  const rim = (a: number): number => 0.205 + 0.03 * step(0.34, 0.05, toLeg(a)) - 0.034 * Math.sin(scute(a) * Math.PI) ** 0.7;
  const CROWN = 7;
  rings.push(
    { at: (a) => [0.365, rim(a) + 0.012], paint: () => C.shellDeep, light: 0.4 },
    { at: (a) => [0.418 + 0.03 * overlap(a), rim(a)], paint: (a) => capPaint(a, 1) },
    { at: (a) => [0.422 + 0.03 * overlap(a), rim(a) + 0.014], paint: (a) => capPaint(a, 0.8) },
  );
  for (let k = 1; k <= CROWN; k++) {
    const q = (k / CROWN) * Math.PI * 0.5;
    // Growth steps run across the plates
    const grow = k % 2 ? 0.006 : -0.002;
    rings.push({
      at: (a) => {
        const h = (0.03 - 0.018 * (k / CROWN)) * overlap(a) + grow;
        const y0 = rim(a) + 0.03;
        return [0.42 - (0.42 - top[0]) * (1 - Math.cos(q)) + h * Math.cos(q), y0 + (top[1] - y0) * Math.sin(q) + h * Math.sin(q)];
      },
      paint: (a) => mix(capPaint(a), C.shellDeep, k % 2 ? 0 : 0.35),
    });
  }
  return rings;
}

/** Swollen veins over the bags, forking down from under the shell. */
export function addVeins(b: ModelBuilder, part: string): void {
  for (let i = 0; i < 10; i++) {
    const n = noise3(i * 4.3, 2, 5);
    const side = i % 2 ? 1 : -1;
    const start = (Math.floor(i / 2) + 0.5) * (TAU / 5) + side * 0.05;
    const points: Vec3[] = [];
    for (let k = 7; k > 2; k--) {
      const a = start + side * (0.03 + (7 - k) * 0.075) + Math.sin(k * 2.3 + i) * 0.035 + n * 0.05;
      const [r, y] = HIDE[k];
      points.push(polar(a, hideRadius(r, y, a) + 0.003, y));
    }
    b.addSculpt(part, tusk(points, [0.013, 0.016, 0.013, 0.01, 0.003], { segments: 5, steps: 8, paint: () => C.hideDeep }));
  }
}

// ---- Legs ----

/** Bearings of the legs: one in front, two at the sides, two behind. */
export const LEG_BEARINGS: ReadonlyArray<number> = [0, 1.22, -1.22, 2.46, -2.46];
/** Distance from the middle, height: dug in, with the points under the ground. */
const HIP: readonly [number, number] = [0.25, 0.19];
const KNEE: readonly [number, number] = [0.42, 0.375];
const FOOT: readonly [number, number] = [0.5, -0.12];
/** Where the points stand when it walks. */
const STEP_OUT = 0.6;
/** The walk: ground covered in a cycle, planted share, and each leg's place in it. One or two legs swing at a time. */
export const STRIDE = 0.74;
const STANCE = 0.7;
const OFFSETS: ReadonlyArray<number> = [0, 0.4, 0.8, 0.6, 0.2];
/** Height the body is carried at when it walks. */
const RAISED = 0.13;

export const FRAME: Vec3 = [0, 0.18, 0];
const LEGS: ReadonlyArray<readonly [string, string, number, number, PlantedLeg]> = LEG_BEARINGS.map((a, i) => [
  `leg${i}`, `claw${i}`, Math.sin(a), Math.cos(a), plantedLeg(polar(a, HIP[0], HIP[1]), a, [KNEE[0] - HIP[0], KNEE[1]], [FOOT[0] - HIP[0], FOOT[1]]),
] as const);

/** Declares `root` and `frame`, the part that carries body, legs and weapon and moves as one mass. */
export function addFrame(b: ModelBuilder): void { b.part('root').part('frame', FRAME, 'root'); }

/** Declares and models the five legs. Each is `leg<i>` (thigh, turns at the hip) with a child `claw<i>` (turns at the knee). */
export function addLegs(b: ModelBuilder): void {
  const across: Vec3 = [1, 0, 0];
  const [hr, hy] = HIP;
  const [kr, ky] = KNEE;
  /** Point along the thigh, `up` out of its back. */
  const thighAt = (f: number, up: number, x = 0): Vec3 => [x, hy + (ky - hy) * f + up * 0.68, hr + (kr - hr) * f - up * 0.73];
  const thigh = limbLoft([thighAt(-0.35, 0), thighAt(0.2, 0.01), thighAt(0.7, 0.006), thighAt(1.12, 0)], [0.062, 0.07, 0.052, 0.04],
    (t, a) => mix(Math.cos(a * 4) > 0 ? C.sinew : C.armDeep, C.hideDeep, t * 1.4 - 0.8), { segments: 8, steps: 7, side: across, relief: (t, a) => Math.cos(a * 4) * 0.008 * Math.sin(t * Math.PI) });
  // Two saddles of shell over the thigh, the upper one tucked under the lower
  const cuff = (f0: number, f1: number, w: number, spur: number): Sculpt => plateOf({
    grid: [8, 4], thickness: 0.018, rim: C.rim, flush: true,
    at: (u, v) => {
      const r = w * (0.84 + 0.2 * Math.sin(Math.max(0, v) * Math.PI));
      return thighAt(f0 + (f1 - f0) * (v + (1 - Math.abs(u)) * v * 0.2), r * Math.cos(u * 1.6) + Math.max(0, v) ** 3 * spur, -r * Math.sin(u * 1.6));
    },
    relief: (u) => (Math.abs(u) < 0.05 ? 0.012 : 0),
    paint: (u, v) => mix(mix(C.shellDeep, C.shell, v * 2.2), C.rim, Math.max(v * 5 - 4, Math.abs(u) * 5 - 4, Math.abs(u) < 0.05 ? 0.5 : 0)),
  });
  const cuffs = [cuff(0.08, 0.68, 0.082, 0.02), cuff(0.52, 1.06, 0.066, 0.034)];
  // Hinge pin across the knee
  const pin = limbLoft([[-0.062, ky, kr], [-0.045, ky, kr], [0.045, ky, kr], [0.062, ky, kr]], [0.026, 0.038, 0.038, 0.024], (t) => polished(Math.abs(t - 0.5) > 0.4 ? C.shell : C.shellDeep), { segments: 7, steps: 5, side: [0, 1, 0] });
  // The claw: a leaf-shaped guard that peaks above the knee, a barbed head below it, all one keeled point
  const guard = keeledSpike([[0, 0.6, 0.372], [0, 0.48, 0.437], [0, 0.37, 0.476], [0, 0.262, 0.492]], (u) => (u < 0.72 ? 0.092 * Math.sin((u / 0.72) * Math.PI * 0.5) ** 1.15 : 0.092 - 0.03 * ((u - 0.72) / 0.28) ** 2), {
    segments: 12, steps: 10, flat: 0.64, sharp: 1.12,
    paint: (u, a) => (u < 0.3 ? mix(C.thornTip, C.shell, step(0.08, 0.3, u))
      : mix(mix(C.shell, C.shellDeep, step(0, 0.6, noise3(a * 5, u * 2, 7)) * 0.5), C.rim, Math.max(step(0.8, 0.95, u), Math.abs(Math.sin(a)) ** 8, Math.max(0, Math.cos(a)) ** 14 * 0.7))),
  });
  const head = keeledSpike([[0, 0.29, 0.49], [0, 0.18, 0.516], [0, 0.05, 0.522], [0, FOOT[1], FOOT[0]]],
    (u) => (u < 0.3 ? 0.038 + 0.04 * (u / 0.3) ** 1.6 : 0.078 * ((1 - u) / 0.7) ** 0.95), {
      segments: 10, steps: 12, flat: 0.72, sharp: 1.12,
      paint: (u, a) => (u < 0.42 ? mix(mix(C.shellDeep, C.shell, u * 5), C.rim, step(0.2, 0.34, u) * (0.35 + 0.65 * Math.abs(Math.sin(a)) ** 6)) : polished(mix(C.shell, C.thornTip, step(0.42, 0.75, u)))),
    });
  const collar = tusk([[0, 0.3, 0.487], [0, 0.245, 0.496]], [0.046, 0.056, 0.046], { segments: 8, steps: 3, paint: () => C.hideDeep });
  const tendon = tusk([[0, ky - 0.02, kr], [0, 0.3, 0.45], [0, 0.24, 0.49]], [0.036, 0.03, 0.03], { segments: 6, steps: 4, paint: () => C.sinew });
  const spur = thorn([0, 0.4, 0.51], [0, 0.35, 1], 0.06, 0.024, [0, 0.25, 0], 6, 0.5);
  const barb = thorn([0.066, 0.165, 0.516], [1, 0.75, 0], 0.05, 0.017, [0, 0.2, 0], 5, 0.6);
  LEG_BEARINGS.forEach((a, i) => {
    const placed = { rot: [0, a, 0] as Vec3 };
    b.part(`leg${i}`, polar(a, hr, hy), 'frame').part(`claw${i}`, polar(a, kr, ky), `leg${i}`);
    for (const s of [thigh, ...cuffs]) b.addSculpt(`leg${i}`, s, placed);
    for (const s of [guard, head, collar, tendon, pin, spur, barb]) b.addSculpt(`claw${i}`, s, placed);
    b.addSculpt(`claw${i}`, barb, { ...placed, scale: [-1, 1, 1] });
  });
}

/** Turn a part about the level axis across the bearing given by its sine and cosine; positive tips it outward and down. */
export function tip(p: PartPose, sine: number, cosine: number, angle: number): void {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  p.rx = Math.asin(cosine * sin);
  p.ry = Math.atan2(-(1 - cos) * cosine * sine, cos + (1 - cos) * sine * sine);
  p.rz = Math.atan2(-sine * sin, cos);
}

// ---- Motion ----

/** 1 = pulled out of the ground and on its feet. There is no such state in the rules yet; walking implies it. */
export function uprooted(s: AnimState): number { return Math.max(s.alt, s.move); }

/** Bud that swells up under the cocoon. The model already keeps a margin to its footprint. */
export function swellUp(p: PartPose, s: AnimState): void {
  if (s.build >= 1) return;
  const throb = Math.sin(s.time * 5) * 0.025 * (1 - s.build);
  p.sx = p.sz = 0.42 + 0.58 * Math.sqrt(smooth(s.build)) + throb;
  p.sy = Math.max(0.1, 0.2 + 0.8 * s.build ** 0.75 - throb * 2);
}

/**
 * Carries the frame: buried and still, or hauled along between the legs. Rooting runs in stages as `up` falls from 1 to 0: the body sinks,
 * screwing itself down against the planted legs; then the claws let go one by one and stab in close; the roots creep out last.
 * Call before anything is added to the frame.
 */
export function poseFrame(p: Poses, s: AnimState, up: number): void {
  const { frame } = p;
  const down = 1 - up;
  const sink = Math.max(0, Math.min(1, (down - 0.08) / 0.52));
  const gait = s.move * up;
  const cycle = (s.stride / STRIDE) * TAU;
  // Two heaves a cycle: it is dragged forward, sags and rolls over the legs that hold it
  frame.y = RAISED * (1 - smooth(sink)) + (Math.sin(cycle * 2) * 0.018 - 0.008) * gait - Math.sin(sink * Math.PI * 3) ** 2 * 0.012;
  frame.z = Math.sin(cycle * 2 - 0.9) * 0.02 * gait;
  frame.x = Math.sin(cycle + 0.6) * 0.024 * gait;
  frame.rz = -Math.sin(cycle + 0.2) * 0.075 * gait + Math.sin(sink * Math.PI * 4) * 0.06;
  frame.rx = (0.05 + Math.sin(cycle * 2 + 0.7) * 0.05) * gait;
  frame.ry = Math.cos(cycle + 0.4) * 0.08 * gait + Math.sin(sink * Math.PI * 3) * 0.42 * (1 - sink * 0.4) - s.turn * 0.05;
  const grip = s.build < 1 ? smooth((s.build - 0.75) / 0.25) : smooth((down - 0.68) / 0.32);
  p.roots.sx = p.roots.sz = Math.max(0.02, grip) * (1 + Math.sin(s.time * 0.9 + s.seed * 6) * 0.012);
  p.roots.sy = Math.max(0.02, grip);
}

/** Plants the legs. Call last, when the frame has its final pose. `brace` presses them outward against a blow. */
export function poseLegs(p: Poses, s: AnimState, up: number, brace: number): void {
  carry(p.frame, FRAME);
  const down = 1 - up;
  const gait = s.move * up;
  const spin = Math.min(1, Math.abs(s.turn) * 1.5) * up * (1 - gait);
  const spun = (s.turn < 0 ? -1 : 1) * spin * 2;
  const calm = (1 - s.combat) * (1 - gait) * (1 - s.death);
  for (let i = 0; i < LEGS.length; i++) {
    const [upper, lower, sin, cos, leg] = LEGS[i];
    // Dig in: each claw is torn loose, raised and driven down close to the body
    const stab = Math.max(0, Math.min(1, (down - 0.44 - OFFSETS[i] * 0.42) / 0.2));
    const dug = smooth(stab * 1.15);
    let out = STEP_OUT + (FOOT[0] - STEP_OUT) * dug;
    let ty = FOOT[1] * smooth((stab - 0.5) * 2) + Math.sin(Math.min(1, stab * 1.2) * Math.PI) * 0.2 * (1 - stab * stab);
    // Now and then a planted leg loosens its grip, feels about and drives itself in again
    const f = s.time * 0.09 + s.seed + i * 0.37;
    const u = (f - Math.floor(f)) * 13;
    if (u < 1) {
      const lift = Math.sin(u * Math.PI) ** 0.7 * calm * dug;
      ty += lift * 0.17;
      out += lift * 0.05 * Math.sin(u * 19);
    }
    out += brace * 0.012 * dug;
    ty -= brace * 0.03 * dug;
    if (s.build < 1) {
      // Hatching: the legs lie folded under the skin and break out one after the other
      const free = Math.max(0, Math.min(1, (s.build - 0.32 - OFFSETS[i] * 0.4) / 0.2));
      out += (0.4 - out) * (1 - smooth(free));
      ty += (0.04 - ty) * (1 - smooth(free)) + Math.sin(free * Math.PI) * 0.22;
      p[upper].sx = p[upper].sy = p[upper].sz = 0.25 + 0.75 * smooth(free * 1.4);
    }
    if (s.death > 0) {
      // Cramp: the claws tear loose and close over the body, uneven and one after the other
      const curl = smooth(s.death * 2.4 - 0.75 - OFFSETS[i] * 0.8);
      const twitch = Math.sin(s.death * 55 + i * 2) * 0.03 * (1 - s.death);
      out += (0.47 - out) * curl;
      ty += (0.24 - ty) * curl * (i % 2 ? 0.75 : 1) + twitch;
    }
    const ahead = footAhead(s.stride, STRIDE, OFFSETS[i], STANCE);
    const swing = footLift(s.stride, STRIDE, OFFSETS[i], STANCE) * Math.max(gait, spin);
    // On the spot the planted feet run round the middle against the turn
    const round = ahead * spun;
    const x = (sin * Math.cos(round) + cos * Math.sin(round)) * (out + swing * 0.03);
    const z = (cos * Math.cos(round) - sin * Math.sin(round)) * (out + swing * 0.03);
    plant(leg, p[upper], p[lower], x, ty + swing * 0.13, z + ahead * gait);
  }
}
