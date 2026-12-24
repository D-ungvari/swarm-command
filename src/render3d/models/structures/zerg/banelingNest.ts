import { Detail, ellipsoid, blendAll, ModelBuilder, noise3, S, sculpt, smooth, sphere, TAU, tint, type Model, type Poses, type AnimState, type Surface, type Vec3 } from '../../../kit';
import {
  barb, bed, bladder, claw, droplet, during, frac, glide, hornyLimb, LEG, pod, sample, spray, throb, web, type BladderPaint, type PodPaint,
} from './nestParts';
import { addRoots, collapse, growBody, grown, mix, muscle, polar, scale, shell, squarish, step, tusk } from './shared';

const skin = (color: number, glow = 0, rough = 0.4): Surface => ({ color, metal: 0, rough, glow, detail: Detail.Flesh });
const thin = (color: number, glow = 0, rough = 0.16): Surface => ({ color, metal: 0, rough, glow, detail: Detail.Membrane });

// The Baneling's own colours: brown shell, bile under a thin green skin
const HIDE = { fold: skin(0x17170a), side: skin(0x33330f), bulge: skin(0x4c5216), hot: skin(0x7d8f22, 0.06) };
const ACID: BladderPaint = {
  liquid: thin(0x4c880a, 0.75), hot: thin(0xb4d81c, 1.7), film: thin(0x5a7a1c, 0.28), vein: thin(0x1f3808, 0.12), neck: thin(0x2c3410, 0.05, 0.3),
};
const GLOW: Surface = { color: 0x8fc814, metal: 0, rough: 0.3, glow: 1.5, detail: Detail.Light };
const VEIN = tint(S.flesh, 0x36400f, { rough: 0.3 });
const EGG: PodPaint = { rim: thin(0x1c2c08, 0.05), body: thin(0x4c7a10, 0.4), core: thin(0x86b81c, 0.8), embryo: thin(0x243c0a, 0.12) };
const TRAY = {
  deep: tint(S.fleshDark, 0x241316, { rough: 0.85 }), low: tint(S.flesh, 0x4a2a30, { rough: 0.7 }),
  rim: tint(S.flesh, 0x7d4a4a, { rough: 0.4 }), lit: skin(0x4f6414, 0.08),
};
const TEAM = tint(S.chitinTeam, 0x9a6a80);
const THIGH = tint(S.flesh, 0x4a3020, { rough: 0.42 });
const SHELL = { base: tint(S.chitin, 0x3b2c22), rim: tint(S.chitinTeam, 0xb08a78, { rough: 0.45, team: 0.55 }) } as const;
const SLIME = { strand: thin(0x8a9450, 0.1, 0.3), skin: thin(0x44521e, 0.05, 0.3) };

/** Eggs in the tray: x, z, radius. The biggest ripen under the sac's right end. */
const EGGS: ReadonlyArray<readonly [number, number, number]> = [
  [0.62, 0.32, 0.26], [0.58, 0.88, 0.2], [0.17, 0.66, 0.2], [0.12, 1.06, 0.15], [-0.46, 0.76, 0.2], [-0.27, 1.12, 0.12], [-0.86, 0.46, 0.16],
];
/** Acid has eaten a pit where the big bladder drips: x, z, radius. */
const PIT = [-0.2, 0.42, 0.15] as const;
/** Bladders: root on the brood, direction, size. The first hangs over the front and drips. */
const BLADDERS: ReadonlyArray<readonly [Vec3, Vec3, number]> = [
  [[-0.16, 1.36, 0.16], [-0.12, -0.35, 1], 0.23], [[0.27, 1.42, 0.14], [0.3, -0.1, 1], 0.2], [[0.05, 1.56, -0.12], [0.05, 1, 0.25], 0.29],
  [[-0.36, 1.46, -0.02], [-0.45, 0.8, 0.45], 0.19], [[0.42, 1.58, -0.1], [0.25, 1, 0.3], 0.18], [[-0.2, 1.52, -0.46], [-0.3, 1, -0.5], 0.21], [[0.3, 1.58, -0.46], [0.3, 1, -0.5], 0.19],
];
const BLADDER_NAMES = BLADDERS.map((_, i) => `bag${i}`);
const EGG_NAMES = EGGS.map((_, i) => `egg${i}`);
const SAC: Vec3 = [0, 1.3, -0.2];
const LEGS = 8;
/** Eight legs, wide open at the front so that the eggs can be seen. */
const legAngle = (i: number): number => (i < 4 ? 1 : -1) * [0.78, 1.38, 2.02, 2.7][i % 4] + noise3(i * 5.3, 2, 7) * 0.1;

const DRIP: Vec3 = [-0.2, 1.06, 0.42];
/** Feeding cords from the brood down to the eggs. */
const CORDS: ReadonlyArray<ReadonlyArray<Vec3>> = [
  [[-0.36, 1.16, 0.1], [-0.52, 0.94, 0.36], [-0.56, 0.6, 0.62], [-0.5, 0.36, 0.74]],
  [[0.44, 1.2, 0.08], [0.62, 0.96, 0.3], [0.68, 0.64, 0.5], [0.62, 0.42, 0.42]],
  [[0.1, 1.08, 0.14], [0.2, 0.8, 0.34], [0.22, 0.55, 0.56], [0.18, 0.34, 0.66]],
];

/** Brood hung with acid bladders, held up on barbed legs over a bed of ripening eggs, with slime stretched between them. */
export function banelingNest(): Model {
  const b = new ModelBuilder();
  b.part('root').part('sac', SAC, 'root').part('flood', [0, 0, 0], 'root');
  b.part('legsL', [1.1, 0, -0.1], 'root').part('legsR', [-1.1, 0, -0.1], 'root');
  EGGS.forEach(([x, z], i) => b.part(EGG_NAMES[i], [x, trayHeight(x, z), z], 'root'));
  BLADDERS.forEach(([at], i) => b.part(BLADDER_NAMES[i], at, 'sac'));
  b.part('drip', DRIP, 'root').part('hiss', [PIT[0], 0.2, PIT[1]], 'root').part('burst', SAC, 'sac');

  // ---- Egg bed ----
  b.addSculpt('root', bed(trayHeight, trayEdge, 28, 76, (x, y, z, ny) => {
    let near = 9;
    for (const [ex, ez, er] of EGGS) near = Math.min(near, Math.hypot(x - ex, z - ez) / er);
    const pit = Math.hypot(x - PIT[0], z - PIT[1]) / PIT[2];
    const n = noise3(x * 6, y * 6, z * 6);
    const r = Math.hypot(x, z) / squarish(Math.atan2(x, z), 0.3);
    const m = muscle(Math.atan2(x, z) + r * 0.25, 26);
    const flesh = mix(mix(TRAY.deep, TRAY.low, step(0.05, 0.8, m + n * 0.3)), TRAY.rim, step(0.55, 1, ny) * step(1.05, 0.6, r) * (0.35 + n * 0.3));
    const lip = mix(flesh, TRAY.rim, Math.exp(-(((near - 1.14) / 0.13) ** 2)));
    return mix(mix(mix(lip, TRAY.lit, step(1.12, 0.92, near)), skin(0x6d8a18, 0.3, 0.2), step(1.15, 0.55, pit + n * 0.2)), TRAY.deep, Math.max(step(0.1, 0.0, y), step(0.95, 1.25, r) * 0.75));
  }));
  addRoots(b, 'root', 15, 1.08, 1.42, 0.065, 9, 0.36);
  EGGS.forEach(([x, z, r], i) => {
    const e = 0.06;
    const normal: Vec3 = [(trayBase(x - e, z) - trayBase(x + e, z)) / 2, e, (trayBase(x, z - e) - trayBase(x, z + e)) / 2];
    b.addSculpt(EGG_NAMES[i], pod([x, trayBase(x, z) - 0.045, z], normal, r * 0.93, EGG, { seed: i, dome: 0.82, segments: r > 0.18 ? 16 : 11, rings: r > 0.18 ? 7 : 5 }));
  });

  // Thorns around the edge of the bed
  THORNS.forEach(([a, k], i) => {
    const at = thornFoot(a);
    const tip = polar(a, 0.14 * k, 0);
    b.addSculpt('root', claw([[at[0], trayHeight(at[0], at[2]) - 0.05, at[2]], [at[0] + tip[0] * 0.8, at[1] + 0.2 * k, at[2] + tip[2] * 0.8], [at[0] + tip[0] * 0.6, at[1] + 0.38 * k, at[2] + tip[2] * 0.6]], 0.1 * k, { segments: 10, steps: 9, up: polar(a, 1, 0), seed: i }));
  });

  // ---- Brood sac ----
  const lumps: Array<readonly [number, number, number, number]> = [];
  for (let i = 0; i < 24; i++) {
    const t = (i + 0.5) / 24;
    const a = i * 2.39996 + 0.5;
    const r = Math.sqrt(t) * 1.02 + noise3(i * 2.3, 1, 6) * 0.08;
    lumps.push([
      Math.cos(a) * r * 0.7, Math.sqrt(Math.max(0, 1.08 - r * r)) * 0.38, Math.sin(a) * r * 0.51,
      0.2 - t * 0.045 + noise3(i * 3.1, 5, 1) * 0.05]);
  }
  // Folded like a brain: overlapping domes with sharp creases where they meet
  const lumpHeight = (x: number, y: number, z: number): number => {
    let best = 0;
    for (const [lx, ly, lz, r] of lumps) {
      const q = 1 - ((x - lx) ** 2 + (y - ly) ** 2 + (z - lz) ** 2) / (r * r);
      if (q > best) best = q;
    }
    return Math.sqrt(best);
  };
  const pleat = (x: number, y: number, z: number): number => {
    const a = Math.atan2(x / 0.8, z / 0.58);
    return Math.abs(Math.sin(a * 11 + Math.sin(y * 9 + a * 3) * 0.35));
  };
  const hull = blendAll(0.2, ellipsoid(0, 0, 0, 0.78, 0.38, 0.55), ellipsoid(0.3, 0.05, -0.05, 0.46, 0.38, 0.46), ellipsoid(-0.08, -0.16, 0.02, 0.5, 0.36, 0.4));
  // Lopsided: the right end rides higher
  const TILT = 0.15;
  b.addSculpt('sac', sculpt((x, y, z) => {
    const h = y - TILT * x;
    const d = hull(x, h, z);
    if (d > 0.11 || d < -0.1) return d;
    const above = step(-0.06, 0.14, h);
    return d - lumpHeight(x, h * 0.85, z) * 0.105 * above - (1 - pleat(x, h, z)) * 0.05 * (1 - above) - noise3(x * 7, h * 7, z * 7) * 0.012 + 0.05 * above;
  }, {
    min: [-0.92, -0.72, -0.72], max: [0.92, 0.68, 0.72], cell: 0.06, occlusion: 0.12,
    paint: (x, y, z) => {
      const h = y - TILT * x;
      const above = step(-0.06, 0.14, h);
      const bump = lumpHeight(x, h, z);
      const n = noise3(x * 8, h * 8, z * 8);
      const vein = Math.max(0, 1 - Math.abs(noise3(x * 5 + 3, h * 5, z * 5)) * 7);
      const heat = step(0.75, 0.1, Math.hypot(x * 1.1, z * 1.6 - 0.2));
      const top = mix(mix(HIDE.fold, HIDE.bulge, 0.3 + 0.7 * step(0.15, 0.7, bump + n * 0.12)), HIDE.hot, step(0.55, 1, bump) * (heat * 0.9 + 0.12 + n * 0.25));
      const flank = mix(HIDE.fold, HIDE.side, step(0.8, 0.1, pleat(x, h, z)) * (0.9 + n * 0.4));
      return mix(mix(flank, top, above), HIDE.fold, Math.max(vein * 0.5, step(-0.3, -0.52, h) * 0.6));
    },
  }), { at: SAC });
  // Ringed bulbs at both ends carry the owner's colour
  for (const s of [1, -1]) {
    const y = SAC[1] + TILT * s * 0.6;
    const z = SAC[2];
    b.addSculpt('sac', tusk([[s * 0.42, y + 0.03, z], [s * 0.66, y + 0.05, z], [s * 0.85, y + 0.05, z], [s * 0.98, y + 0.02, z]], [0.31, 0.35, 0.345, 0.3, 0.21, 0.08], {
      segments: 18, steps: 20, rings: 5, ringDepth: 0.085, paint: (u, x, py, pz) => {
        const f = u * 5 - Math.floor(u * 5);
        const n = noise3(x * 8, py * 8, pz * 8) * 0.15;
        return mix(mix(LEG.dark, TEAM, step(0.0, 0.3, f + n)), LEG.edge, step(0.5, 0.0, f) * step(0.12, 0.3, f) * 0.35);
      },
    }));
  }
  // Shell plates over the hind end shingle down toward the ground
  for (const [x, z, w, k] of [[-0.02, -0.36, 0.34, 1], [0.02, -0.56, 0.3, 0.85]] as const) {
    const y = SAC[1] + 0.42 - (1 - k) * 1.0;
    b.addSculpt('sac', shell([[x, y - 0.06, z + 0.16], [x, y + 0.03, z], [x, y - 0.1, z - 0.18], [x, y - 0.3, z - 0.26]], [w * 0.8, w, w * 0.8, 0.02], { ...SHELL, arch: 1, steps: 11, across: 8, rings: 3, keel: 0.05, thickness: 0.06, team: 1 }));
  }
  BLADDERS.forEach(([at, dir, r], i) => b.addSculpt(BLADDER_NAMES[i], bladder(at, dir, r, ACID, { seed: i * 2.3 + 1, segments: r > 0.2 ? 20 : 16, rows: r > 0.2 ? 13 : 10 })));
  // What a bladder leaves when it goes: torn skin, and drops flung outward
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + noise3(i * 3.1, 2, 2) * 0.4;
    const k = 1 + noise3(i * 5.3, 1, 7) * 0.4;
    const put = (r: number, y: number): Vec3 => [SAC[0] + Math.sin(a) * r, SAC[1] + y, SAC[2] + Math.cos(a) * r];
    b.addSculpt('burst', tusk([put(0.05, 0), put(0.14, 0.07 * k), put(0.21 * k, 0.05), put(0.25 * k, -0.02)], [0.035, 0.045, 0.026, 0.003], { segments: 5, steps: 6, flat: 0.4, paint: (u) => mix(ACID.film, GLOW, step(0.3, 1, u)) }));
    b.addSculpt('burst', droplet(put(0.27 * k, 0.12 * k), 0.022 * k, GLOW));
  }
  b.addSculpt('drip', droplet(DRIP, 0.034, GLOW));
  for (const drop of spray([PIT[0], 0.2, PIT[1]], [0, 0.34, 0], 0.15, 9, 0.024, 1, GLOW)) b.addSculpt('hiss', drop);
  // Spilled acid that spreads when the brood is dead
  b.addSculpt('flood', bed((x, z) => 0.03 + noise3(x * 4, 2, z * 4) * 0.015, (a) => 1.05 + 0.2 * noise3(Math.sin(a) * 2, 5, Math.cos(a) * 2), 6, 30, (x, _y, z) => mix(FLUID.acid, FLUID.murk, step(0.35, 1.05, Math.hypot(x, z) + noise3(x * 3, 4, z * 3) * 0.4))));

  // ---- Veins: a lit bead runs down each, a second one only while the nest works ----
  const beads: Array<{ path: Vec3[]; names: ReadonlyArray<string> }> = [];
  const vein = (points: ReadonlyArray<Vec3>, r: number, double = true): void => {
    const path = sample(points, 14);
    const i = beads.length;
    const names = double ? [`bead${i}`, `rush${i}`] : [`bead${i}`];
    b.addSculpt('root', tusk(points, [r * 1.7, r, r, r, r * 1.6], { segments: 7, steps: 14, rings: 7, ringDepth: 0.16, paint: (u) => mix(VEIN, HIDE.side, step(0.7, 1, u)) }), {}, onSac);
    for (const name of names) {
      b.part(name, path[0], 'root').add(name, sphere(r * 1.45, 9), GLOW, { at: path[0], scale: [1, 1.5, 1.1] });
    }
    beads.push({ path, names });
  };
  const onSac = { skin: { part: 'sac', weight: (_x: number, y: number) => step(0.05, 1.05, y) } };
  CORDS.forEach((points, i) => vein(points, 0.036 - i * 0.003));

  // ---- Legs ----
  for (let i = 0; i < LEGS; i++) {
    const a = legAngle(i);
    const side = Math.sin(a);
    const part = side > 0 ? 'legsL' : 'legsR';
    const lift = side * TILT * 0.8;
    const tall = 1 + noise3(i * 2.7, 9, 3) * 0.12;
    const out = polar(a, 1, 0);
    const at = (r: number, y: number, turn = 0): Vec3 => {
      const p = polar(a + turn, r * squarish(a, 0.22), y);
      return [p[0], p[1], p[2] * 0.96 - 0.1 * step(0, 1.2, y)];
    };
    const foot = at(1.36, 0);
    const shin = at(1.31, 0.34 * tall);
    const knee = at(1.19, 0.7 * tall);
    const thigh = at(1.07, 0.94 * tall + lift * 0.5);
    const shoulder = at(0.93, 1.1 * tall + lift);
    const hip: Vec3 = [side * 0.38, 1.27 + lift * 0.6, SAC[2] + Math.cos(a) * 0.2];
    b.addSculpt(part, hornyLimb([foot, shin, knee, at(1.15, 0.79 * tall)], [0.005, 0.04, 0.068, 0.095, 0.085], { segments: 9, steps: 11, up: out }), {}, onSac);
    b.addSculpt(part, hornyLimb([knee, thigh, shoulder, hip], [0.045, 0.075, 0.115, 0.125, 0.1, 0.12, 0.17, 0.19], {
      segments: 12, steps: 15, up: out, twist: 0.5, high: THIGH, depth: 0.16,
    }), {}, onSac);
    // Veins feed the front legs from above
    if (i % 4 === 0) vein([[hip[0] * 1.3, hip[1] + 0.12, hip[2] + Math.cos(a) * 0.12], at(0.8, 1.22 + lift), at(0.98, 1.05 * tall + lift), at(1.09, 0.78 * tall), at(1.2, 0.5 * tall)], 0.028, false);
    // Shell over the thigh
    b.addSculpt(part, shell([at(0.72, 1.25 + lift), at(0.86, 1.25 + lift), at(1.0, 1.12 * tall + lift), at(1.09, 0.93 * tall + lift)], [0.07, 0.13, 0.12, 0.01], { ...SHELL, arch: 1.1, steps: 7, across: 6, rings: 2, keel: 0.03, thickness: 0.04, up: [out[0] * 0.4, 1, out[2] * 0.4], team: 0.25 }), {}, onSac);
    // Ragged barbs flare out of each joint like sepals, the outer one longest
    b.addSculpt(part, barb([at(1.2, 0.44 * tall), at(1.27, 0.7 * tall), at(1.37, 1.0 * tall)], 0.088, out, { from: 0.45, steps: 7 }), {}, onSac);
    b.addSculpt(part, barb([at(1.03, 0.86 * tall + lift), at(1.08, 1.16 * tall + lift), at(1.15, 1.42 * tall + lift), at(1.13, 1.66 * tall + lift)], 0.125, out, { from: 0.32, steps: 10 }), {}, onSac);
    b.addSculpt(part, barb([at(1.27, 0.3 * tall), at(1.34, 0.42 * tall), at(1.42, 0.56 * tall)], 0.045, out, { from: 0.5, steps: 4, segments: 6 }), {}, onSac);
    for (const t of [1, -1]) {
      const k = 1 + noise3(i * 1.9, t * 3, 5) * 0.35;
      b.addSculpt(part, barb([at(1.17, 0.52 * tall, t * 0.04), at(1.22, 0.7 * tall, t * 0.1), at(1.27, (0.7 + 0.16 * k) * tall, t * 0.19)], 0.055, polar(a + t * 0.9, 1, 0), { from: 0.5, steps: 5, segments: 6 }), {}, onSac);
      b.addSculpt(part, barb([at(1.0, 0.92 * tall + lift, t * 0.05), at(1.04, 1.14 * tall + lift, t * 0.15), at(1.06, (1.14 + 0.24 * k) * tall + lift, t * 0.27)], 0.075, polar(a + t * 0.9, 1, 0), { from: 0.42, steps: 6, segments: 6 }), {}, onSac);
    }
  }

  // ---- Slime ----
  const START = 0.95;
  const sheet = (u: number, v: number): Vec3 => {
    const a = START + u * (TAU - START * 2);
    const waist = 1 - Math.sin(v * Math.PI) * (0.17 + 0.06 * Math.sin(a * 5));
    const r = (1.18 + (0.62 - 1.18) * v) * waist * squarish(a, 0.25 * (1 - v));
    const y = 0.16 + v * 0.88 - Math.sin(v * Math.PI) * 0.06;
    return [Math.sin(a) * r * (1 + v * 0.18), y + Math.sin(a) * v * 0.08, Math.cos(a) * r - v * 0.16];
  };
  b.addSculpt('root', web(sheet, 15, 5, { seed: 3, hole: 0.8, ragged: 0.3, thickness: 0.013, ...SLIME }), {}, onSac);

  return b.build({ height: 1.95, radius: 1.5 }, (p, s) => {
    const clock = s.time + s.seed * 40;
    body(p, s, clock);
    bladders(p, s, clock);
    for (let i = 0; i < beads.length; i++) {
      const { path, names } = beads[i];
      const f = frac(clock * 0.21 + i * 0.37);
      run(p, s, names[0], path, f, 0.8 + 0.45 * s.busy);
      if (names.length > 1) run(p, s, names[1], path, frac(f + 0.5), 1.25 * s.busy);
    }
    drips(p, s, clock);
    collapse(p.root, s);
  });
}

const FLUID = {
  acid: { color: 0x84b41c, metal: 0, rough: 0.2, glow: 0.45, detail: Detail.Fluid }, murk: { color: 0x2c5010, metal: 0, rough: 0.2, glow: 0.1, detail: Detail.Fluid },
} satisfies Record<string, Surface>;

function body(p: Poses, s: AnimState, clock: number): void {
  growBody(p.root, s);
  const air = Math.sin(clock * 1.15);
  const pulse = throb(clock, 0.62) * (1 - s.busy) * 0.6 + throb(clock, 1.55) * s.busy;
  // The bed spreads first, then the legs heave the brood off it
  const raised = grown(s.build, 0.2, 0.8);
  const { sac } = p;
  const dead = smooth(s.death * 1.6);
  const hurt = 1 - s.health;
  // Under load it rides lower and jolts; wounded it hangs in its legs
  sac.y = air * 0.036 - (1 - raised) * 0.95 - s.busy * (0.05 - pulse * 0.05) - hurt * 0.08 - dead * 0.85;
  sac.x = Math.sin(clock * 0.5) * 0.03 + Math.sin(clock * 3.1) * 0.012 * s.busy;
  sac.rz = Math.sin(clock * 0.7) * 0.026 + Math.sin(clock * 2.6) * 0.022 * s.busy + dead * 0.3 + hurt * 0.05;
  sac.rx = Math.cos(clock * 0.55) * 0.022;
  const full = 0.35 + 0.65 * raised;
  sac.sx = full * (1 + pulse * 0.02 + dead * 0.25);
  sac.sz = full * (1 + pulse * 0.03 + air * 0.01 + dead * 0.3);
  sac.sy = full * (1 + pulse * (0.035 + s.busy * 0.03) + air * 0.012) * (1 - dead * 0.5);
  // The legs brace against every breath; at work they shift their weight from side to side
  const stamp = Math.sin(clock * 3.1);
  p.legsL.rz = -air * 0.012 - Math.max(0, stamp) * 0.05 * s.busy;
  p.legsR.rz = air * 0.012 + Math.max(0, -stamp) * 0.05 * s.busy;
  for (let i = 0; i < EGGS.length; i++) {
    const egg = p[EGG_NAMES[i]];
    const g = grown(s.build, 0.15 + (i % 4) * 0.12, 0.6 + (i % 4) * 0.12);
    // One kicks now and then; at work they all jostle
    const kick = Math.max(during(frac(clock / 9 + i * 0.37), 0, 0.11), s.busy * (0.35 + 0.35 * Math.sin(clock * 2.1 + i * 2)));
    const swell = 0.03 * Math.sin(clock * 1.15 - i * 0.7) + pulse * 0.05;
    egg.sx = egg.sz = g * (1 + swell * 0.4);
    egg.sy = g * (1 + swell + kick * 0.16) * (1 - dead * 0.3);
    egg.rz = Math.sin(clock * 13 + i) * 0.07 * kick;
    egg.rx = Math.cos(clock * 11 + i) * 0.05 * kick;
  }
  const flood = smooth(s.death * 1.5 - 0.3);
  p.flood.sx = p.flood.sz = Math.max(0.001, flood);
  p.flood.sy = Math.max(0.001, flood * 3);
  p.flood.y = flood * 0.42;
}

/** Seconds between two bladders giving way while the nest works. */
const POP = 2.7;
/** Order in which they go, so that neighbours never follow each other. */
const ORDER = [2, 0, 5, 1, 3, 6, 4] as const;

/** They fill and sag in a slow wave; at work they stand taut and shiver until one goes, hangs limp and fills again. */
function bladders(p: Poses, s: AnimState, clock: number): void {
  const beatNo = clock / POP;
  const n = ORDER.length;
  for (let k = 0; k < n; k++) {
    const i = ORDER[k];
    const bag = p[BLADDER_NAMES[i]];
    const g = grown(s.build, 0.5 + k * 0.05, 0.68 + k * 0.05);
    const wave = Math.sin(clock * 0.95 - i * 0.9);
    // Time since this one last went, in pops; it goes at 0
    const since = frac((beatNo - k) / n) * n;
    const empty = since * POP;
    const refill = 0.4 + 0.6 * smooth(empty / 7);
    const strain = step(n - 1.1, n, since);
    const taut = (1.14 * refill + 0.22 * strain) * (1 + Math.sin(clock * 27 + i) * 0.028 * (0.3 + strain));
    const limp = 1 - refill;
    // Death: they burst one after another
    const gone = smooth((s.death - 0.05 - k * 0.055) * 9);
    const calm = 1 + wave * 0.085;
    const width = (calm + (taut * (1 + limp * 0.45) - calm) * s.busy) * (1 + gone * 0.15);
    const height = (1 + wave * 0.13 + (taut * (1 - limp * 0.35) - 1 - wave * 0.13) * s.busy) * (1 - gone * 0.75);
    bag.sx = bag.sz = Math.max(0.001, g * width);
    bag.sy = Math.max(0.001, g * height);
    bag.y = -0.02 * (1 - wave) * (1 - s.busy);
    bag.rz = Math.sin(clock * 0.8 + i * 1.7) * 0.05;
    bag.rx = Math.cos(clock * 0.7 + i * 2.1) * 0.05;
  }
  // The splash stands where the last one was
  const last = ORDER[((Math.floor(beatNo) % n) + n) % n];
  const age = (frac(beatNo) * POP) / 0.55;
  const up = age < 1 ? Math.sin(Math.sqrt(age) * Math.PI) * step(0.4, 0.8, s.busy) * (s.death > 0 ? 0 : 1) : 0;
  const [at, dir, r] = BLADDERS[last];
  const { burst } = p;
  burst.x = at[0] + dir[0] * r * 0.8 - SAC[0];
  burst.y = at[1] + dir[1] * r * 0.4 - SAC[1] + up * 0.06;
  burst.z = at[2] + dir[2] * r * 0.8 - SAC[2];
  burst.sx = burst.sz = Math.max(0.001, up > 0 ? (0.7 + 1.0 * Math.min(1, age)) * (r / 0.2) : 0);
  burst.sy = Math.max(0.001, up * 1.7);
}

/** Send a bead of light along a vein; it fades in at the brood and out at the end. */
function run(p: Poses, s: AnimState, name: string, path: ReadonlyArray<Vec3>, f: number, size: number): void {
  const bead = p[name];
  glide(bead, path, path[0], f);
  bead.y += p.sac.y * step(0.05, 1.05, path[0][1] + bead.y);
  scale(bead, s.build < 0.95 || s.death > 0 ? 0.001 : Math.max(0.001, Math.min(1, f * 7, (1 - f) * 7) * size));
}

const HOPS = [1, 0.6, 0.4, 0.22] as const;

/** Acid gathers under the big bladder, falls, and hisses where it lands. */
function drips(p: Poses, s: AnimState, clock: number): void {
  const PERIOD = 3.1;
  const f = frac(clock / PERIOD);
  const on = s.build < 0.98 || s.death > 0 ? 0 : 1;
  const t = Math.max(0, f - 0.62) * PERIOD;
  const drop = 4.4 * t * t;
  const landed = drop > 0.82;
  p.drip.y = p.sac.y * (landed ? 0 : 1) - (landed ? 0 : drop);
  scale(p.drip, on && !landed ? Math.max(0.001, Math.min(1, f * 1.8) * (1 + 0.3 * s.busy)) : 0.001);
  // It spits and boils where the drop lands, high at first, then in ever smaller hops
  const age = frac(f - 0.62 - 0.43 / PERIOD) * PERIOD;
  const hop = age * 2.2;
  const height = hop < 4 ? Math.abs(Math.sin(hop * Math.PI)) * HOPS[Math.floor(hop)] : 0;
  const { hiss } = p;
  hiss.sy = Math.max(0.001, on * height * (1.1 + 0.6 * s.busy));
  hiss.sx = hiss.sz = Math.max(0.001, height > 0 ? on * (0.5 + frac(hop) * 0.8) * (1 + 0.3 * s.busy) * Math.min(1, height * 5) : 0);
  hiss.ry = Math.floor(clock / PERIOD - 0.76) * 1.9 + Math.floor(hop) * 2.2;
}

/** Thorns on the rim: bearing, size. */
const THORNS: ReadonlyArray<readonly [number, number]> = [[0.16, 0.75], [0.52, 1.25], [1.02, 0.85], [-0.2, 1], [-0.6, 1.35], [-1.06, 0.8], [1.72, 0.8], [-1.7, 1], [2.4, 0.9], [-2.36, 0.85], [3.1, 1]];
const thornFoot = (a: number): Vec3 => polar(a, 1.17 * squarish(a, 0.27), 0.14);
const THORN_FEET = THORNS.map(([a, k]) => [thornFoot(a)[0], thornFoot(a)[2], 0.13 * k] as const);

const trayEdge = (a: number): number => 1.36 * squarish(a, 0.3) * (0.97 + 0.045 * Math.sin(a * 7 + 1) * Math.sin(a * 3));

/** Mound under the eggs: high at the back, spilling out to the front. */
function trayBase(x: number, z: number): number {
  const a = Math.atan2(x, z);
  const r = (Math.hypot(x, z) / trayEdge(a)) * 1.36;
  const top = 0.35 - z * 0.12 + noise3(x * 1.8, 4, z * 1.8) * 0.05;
  return top * Math.sqrt(step(1.42, 0.86, r)) - 0.025;
}

function trayHeight(x: number, z: number): number {
  const a = Math.atan2(x, z);
  const r = (Math.hypot(x, z) / trayEdge(a)) * 1.36;
  let h = trayBase(x, z);
  h += (muscle(a + r * 0.25, 26) - 0.55) * 0.1 * step(0.75, 1.1, r) * step(1.37, 1.2, r) + noise3(x * 7, 1, z * 7) * 0.012;
  for (const [ex, ez, er] of EGGS) {
    const d = Math.hypot(x - ex, z - ez) / er;
    if (d > 1.7) continue;
    h += 0.055 * Math.exp(-(((d - 1.16) / 0.17) ** 2)) - 0.08 * step(1.05, 0.7, d);
  }
  const pit = Math.hypot(x - PIT[0], z - PIT[1]) / PIT[2];
  if (pit < 2) h += 0.04 * Math.exp(-(((pit - 1.2) / 0.25) ** 2)) - 0.12 * step(1.1, 0.4, pit);
  // Gums around the thorns
  for (const [tx, tz, tr] of THORN_FEET) {
    const d = Math.hypot(x - tx, z - tz) / tr;
    if (d < 2.4) h += 0.085 * Math.exp(-(((d - 0.8) / 0.55) ** 2));
  }
  return Math.max(-0.03, h);
}
