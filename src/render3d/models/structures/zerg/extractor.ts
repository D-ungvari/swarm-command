import { ModelBuilder, noise3, S, smooth, TAU, type AnimState, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { blister, during, frac, grid, HIDE, lake, puff, put, sleeve, sleevedHorn, spotOn, thorn, track } from './organParts';
import { addRoots, along, glowPair, growBody, grown, mix, muscle, polar, scale, squarish, step, tusk } from './shared';

/** A horned hump of the crescent: side, ground x and z, foot radius, socket x, y, z, horn length, thickness, lean inward and along z. */
interface Hump { x: number; z: number; foot: number; top: Vec3; length: number; thick: number; lean: number; drift: number }
const hump = (x: number, z: number, foot: number, top: Vec3, length: number, thick: number, lean: number, drift: number): Hump => ({ x, z, foot, top, length, thick, lean, drift });
const HUMPS: ReadonlyArray<Hump> = [
  hump(0.6, 0.5, 0.37, [0.62, 0.62, 0.46], 0.78, 0.175, 0.2, -0.2), hump(0.66, -0.12, 0.33, [0.7, 0.74, -0.14], 0.72, 0.165, 0.3, 0.0), hump(0.5, -0.62, 0.38, [0.48, 0.74, -0.66], 0.6, 0.145, 0.2, 0.2),
  hump(-0.61, 0.46, 0.37, [-0.64, 0.68, 0.4], 0.68, 0.165, 0.24, -0.14), hump(-0.66, -0.18, 0.33, [-0.69, 0.8, -0.22], 0.82, 0.18, 0.28, 0.08), hump(-0.47, -0.64, 0.38, [-0.44, 0.7, -0.69], 0.52, 0.135, 0.18, 0.2),
];
const HOOD = 0.21;
/** Outline of a hump from the ground up and into the horn socket: share of the foot's extra width, share of the height. */
const FLARE = [1.12, 1, 0.94, 0.84, 0.68, 0.46, 0.24, 0.1, 0.06, -0.25, -0.35];
const RISE = [-0.03, 0.05, 0.16, 0.32, 0.5, 0.67, 0.8, 0.9, 0.98, 1.0, 0.93];

/** Cords of muscle on the flank, wrinkled rings around the socket; 0..1. */
function folds(h: Hump, a: number, v: number): number {
  const n = noise3(Math.sin(a) * 1.7 + h.x * 5, v * 2.4, Math.cos(a) * 1.7 + h.z * 5);
  const cords = muscle(a + v * 0.5 + n * 0.3, 12);
  const rings = Math.abs(Math.cos(v * 30 + n * 2));
  return cords + (rings - cords) * step(0.52, 0.66, v);
}

function skin(h: Hump, u: number, v: number): Vec3 {
  const a = u * TAU;
  if (v === 1) return [h.top[0], h.top[1] * 0.93, h.top[2]];
  const f = along(FLARE, v);
  const lean = smooth(Math.min(1, v * 1.25));
  const flank = step(0.02, 0.15, v) * step(0.9, 0.8, v);
  const r = HOOD + (h.foot * squarish(a, 0.25) - HOOD) * f + (folds(h, a, v) - 0.55) * 0.05 * flank + noise3(Math.sin(a) * 2 + h.z * 7, v * 4, Math.cos(a) * 2) * 0.03 * flank;
  return [h.x + (h.top[0] - h.x) * lean + Math.sin(a) * r, h.top[1] * along(RISE, v), h.z + (h.top[2] - h.z) * lean + Math.cos(a) * r];
}

/** Chitin of the gullet in the owner's colour. */
const BAND = { ...S.chitinTeam, color: 0xb46c9a, rough: 0.38, team: 0.85 };
const RINGS = 8;
/** Course of the gullet: clamped over the geyser, up, and bent forward into the maw. */
const GULLET = track([[0, 0.02, -0.12], [0, 0.32, -0.2], [0, 0.66, -0.2], [0, 0.94, -0.06], [0, 1.06, 0.16], [0, 1.09, 0.32]], [0, 0, 1], 32);
/** Width along the gullet. */
const GIRTH = [0.4, 0.315, 0.285, 0.275, 0.262, 0.25, 0.245];
const MOUTH = GULLET(1, 0, 0);
/** Direction the maw points: up and toward the viewer. */
const OUT: Vec3 = ((): Vec3 => {
  const p = GULLET(0.92, 0, 0);
  const d: Vec3 = [0, MOUTH[1] - p[1] + 0.05, MOUTH[2] - p[2]];
  const l = Math.hypot(...d);
  return [0, d[1] / l, d[2] / l];
})();

/** Point of the maw at angle `a` from its upper edge, distance `r` from the middle and `h` outward. */
const rim = (a: number, r: number, h: number): Vec3 => [Math.sin(a) * r, MOUTH[1] + OUT[2] * Math.cos(a) * r + OUT[1] * h, MOUTH[2] - OUT[1] * Math.cos(a) * r + OUT[2] * h];

const RING_NAMES = Array.from({ length: RINGS }, (_, i) => `ring${i}`);
const LOBE_NAMES = HUMPS.map((_, i) => `lobe${i}`);
const HORN_NAMES = HUMPS.map((_, i) => `horn${i}`);
const PETALS = ['petalT', 'petalL', 'petalR'] as const;
const CLOUDS = ['cloudA', 'cloudB', 'cloudC'] as const;
/** Leaks at the seams: ring below, side. */
const LEAKS: ReadonlyArray<readonly [number, number]> = [[2, 1], [4, -1], [5, 1]];
const LEAK_NAMES = LEAKS.map((_, i) => `leak${i}`);

/** Gullet clamped over a geyser: it swallows gas in slow gulps, leaks at the seams and belches between six great horns. */
export function extractor(): Model {
  const b = new ModelBuilder();
  const gas = glowPair(0x24560a, 0x7be018, 0.95);
  const haze = glowPair(0x57a81a, 0xb4f04a, 0.85);
  b.part('root').part('spill', [0, 0, 0.5], 'root').part('gullet', [0, 0.1, -0.14], 'root');
  RING_NAMES.forEach((name, i) => b.part(name, GULLET((i + 0.5) / RINGS, 0, 0), 'gullet'));
  b.part('maw', GULLET(0.97, 0, 0), 'gullet');
  b.part('petalT', [0, MOUTH[1] + 0.13, MOUTH[2] - 0.17], 'maw').part('petalL', [0.2, MOUTH[1] - 0.02, MOUTH[2] - 0.03], 'maw').part('petalR', [-0.2, MOUTH[1] - 0.02, MOUTH[2] - 0.03], 'maw');
  for (const name of CLOUDS) b.part(name, MOUTH, 'gullet');
  LEAKS.forEach(([i, side], k) => b.part(LEAK_NAMES[k], GULLET((i + 1) / RINGS, 0.08, side * along(GIRTH, (i + 1) / RINGS)), 'gullet'));
  HUMPS.forEach((h, i) => { b.part(LOBE_NAMES[i], [h.x, 0, h.z], 'root').part(HORN_NAMES[i], h.top, LOBE_NAMES[i]); });

  // Pad of flesh that grips the ground around the vent
  b.addSculpt('root', grid(56, 6, true, (u, v) => {
    const a = u * TAU;
    const n = noise3(Math.sin(a) * 3, 2, Math.cos(a) * 3);
    const edge = 0.88 * squarish(a, 0.3) + n * 0.07;
    const r = edge * [1.04, 0.98, 0.88, 0.7, 0.55, 0.4, 0.05][Math.round(v * 6)];
    return [Math.sin(a) * r, [-0.03, 0.04, 0.075, 0.09, 0.12, 0.13, 0.05][Math.round(v * 6)] + (muscle(a + v, 22) - 0.5) * 0.035 * step(0, 0.3, v), Math.cos(a) * r];
  }, (u, v) => mix(mix(HIDE.plumDark, mix(HIDE.plum, HIDE.ochre, v * 0.5), muscle(u * TAU + v, 22) * 0.8), { ...HIDE.ochre, color: 0x66a81a, glow: 0.45 }, step(0.7, 0.95, v))));
  // Tendrils of the gullet's foot grip the pad
  for (const [k, a] of [0.1, 0.52, -0.38, -0.85, 1.55, -1.6, 2.7, -2.6, 3.2].entries()) {
    const reach = 0.72 + noise3(k * 2.3, 4, 1) * 0.16;
    const turn = (k % 2 ? 1 : -1) * 0.22;
    b.addSculpt('root', tusk([polar(a, 0.3, 0.3), polar(a + turn * 0.4, 0.46, 0.21), polar(a + turn * 1.2, reach * 0.82, 0.13), polar(a + turn * 0.6, reach + 0.14, 0.05)], [0.075, 0.056, 0.04, 0.008], {
      segments: 8, steps: 12, rings: 7, ringDepth: 0.22, paint: (q, x, y, z) => mix(mix(HIDE.gum, HIDE.plum, q * 1.3), HIDE.plumDark, step(0, 0.6, noise3(x * 10, y * 10, z * 10))),
    }));
  }
  // Lake of raw gas that runs out at the end
  b.addSculpt('spill', lake([0, 0.02, 0.56], 0.56, gas, 7, (_x, z) => 0.13 * step(1.02, 0.7, z)));
  addRoots(b, 'root', 14, 0.72, 0.96, 0.05, 7, 0.32);

  HUMPS.forEach((h, i) => addHump(b, h, i, gas));

  // Inner tube: burns through wherever two rings part
  b.addSculpt('gullet', sleeve(GULLET, 14, Array.from({ length: 13 }, (_, i): [number, number, Surface] => [i / 13, along(GIRTH, i / 13) * 0.88, { ...S.acid, color: 0x6fd41a, glow: 0.8 }]).concat([[0.94, 0.12, S.acid], [0.945, 0.001, S.acid]])));
  for (let i = 0; i < RINGS; i++) addRing(b, i);
  addMaw(b, gas);

  // Ducts carry the gas from the gullet into the humps
  for (const [i, u, bow] of [[0, 0.42, 0.16], [3, 0.36, 0.13], [1, 0.52, 0.1], [4, 0.58, 0.12], [2, 0.3, 0.06], [5, 0.34, 0.06]] as const) {
    const h = HUMPS[i];
    const s = Math.sign(h.x);
    const from = GULLET(u, 0, s * 0.2);
    const to: Vec3 = [h.x - s * 0.14, h.top[1] * 0.72, h.z];
    b.addSculpt(LOBE_NAMES[i], tusk([from, [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + bow * 0.5, (from[2] + to[2]) / 2 + bow * 0.4], to], [0.05, 0.036, 0.044, 0.036, 0.06], {
      segments: 8, steps: 14, rings: 6, ringDepth: 0.35, paint: (_t, x, y, z) => mix(HIDE.plum, HIDE.ochreDark, 0.4 + noise3(x * 12, y * 12, z * 12) * 0.6),
    }), {}, { skin: { part: 'gullet', weight: (x) => step(0.32, 0.12, Math.abs(x)) } });
  }

  // Gas: a belch in three waves and a wisp at each leaking seam
  CLOUDS.forEach((name, i) => {
    for (let k = 0; k < 2; k++) {
      const p = polar(k * 2.8 + i, 0.05 + i * 0.012, 0);
      b.addSculpt(name, puff([MOUTH[0] + p[0], MOUTH[1] + p[2] * 0.6, MOUTH[2] + p[2] * 0.5], 0.155 - k * 0.04, haze, i * 3 + k, 18, 12));
    }
  });
  LEAKS.forEach(([i, side], k) => {
    const at = GULLET((i + 1) / RINGS, 0.08, side * along(GIRTH, (i + 1) / RINGS));
    b.addSculpt(LEAK_NAMES[k], puff(at, 0.05, haze, k * 5, 8, 5)).addSculpt(LEAK_NAMES[k], puff([at[0] + side * 0.045, at[1] + 0.04, at[2] + 0.02], 0.032, haze, k * 5 + 2, 7, 4));
  });
  return b.build({ height: 1.5, radius: 1.08 }, animate);
}

function addHump(b: ModelBuilder, h: Hump, i: number, gas: ReturnType<typeof glowPair>): void {
  const s = Math.sign(h.x);
  const lobe = LOBE_NAMES[i];
  const surface = (u: number, v: number): Vec3 => skin(h, u, v);
  // Glands: bearing measured outward from the front, height, radius
  const GLANDS: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
    [[0.05, 0.31, 0.155], [1.15, 0.36, 0.115], [0.62, 0.55, 0.062], [-0.42, 0.56, 0.05]],
    [[1.35, 0.4, 0.125], [0.62, 0.52, 0.06], [2.1, 0.5, 0.055]],
    [[2.45, 0.38, 0.125], [1.55, 0.5, 0.07], [-0.55, 0.53, 0.085]],
  ];
  const glands = GLANDS[i % 3].map(([a, v, r]) => ({ spot: spotOn(surface, (s * a) / TAU, v, 0.004), r }));
  b.addSculpt(lobe, grid(36, 18, true, surface, (u, v, p) => {
    const a = u * TAU;
    const c = step(0.35, 0.95, folds(h, a, v));
    const n = noise3(p[0] * 5, p[1] * 5, p[2] * 5);
    const flank = mix(HIDE.ochreDark, HIDE.ochre, c * step(-0.05, 0.3, v + n * 0.06));
    // Hood in the owner's colour, plum foot
    const hood = mix(HIDE.plumDark, HIDE.team, 0.25 + c * 0.75);
    let tone = mix(mix(flank, mix(HIDE.plumDark, HIDE.plum, c), step(0.2, 0.05, v)), hood, step(0.5, 0.62, v + n * 0.05) * step(0.99, 0.88, v));
    // Skin around the glands is lit from inside
    for (const { spot, r } of glands) tone = mix(tone, { ...HIDE.ochre, color: 0x4f7a1c, glow: 0.12 }, step(2.1, 1.25, Math.hypot(p[0] - spot.at[0], p[1] - spot.at[1], p[2] - spot.at[2]) / r) * 0.6);
    // Raw, lit socket: seen only until the horn has broken through
    return v > 0.93 ? mix(HIDE.plumDark, { ...HIDE.ochre, color: 0x6aa31c, glow: 0.35 }, step(0.93, 1, v)) : tone;
  }, (u, v) => 1 - 0.5 * step(0.5, 0.1, folds(h, u * TAU, v)) * step(0.9, 0.8, v)));
  glands.forEach(({ spot, r }, k) => put(b, lobe, blister(spot, r, gas, i * 3 + k * 1.7, 0.5, HIDE.ochre, r > 0.1 ? 20 : 13)));
  // Thorns around the socket and on the flank
  for (let k = 0; k < 7; k++) {
    const u = (k + noise3(k * 3.1, i, 2) * 0.3) / 7;
    b.addSculpt(lobe, thorn(spotOn(surface, u, 0.68 + (k % 2) * 0.07), 0.085 + ((k * 5 + i) % 3) * 0.02, 0.022, [0, 0.03, 0]));
  }
  for (const [a, v] of [[0.7, 0.18], [1.9, 0.2], [-0.3, 0.13]] as const) b.addSculpt(lobe, thorn(spotOn(surface, (s * a) / TAU, v), 0.12, 0.03));
  const [x, y, z] = h.top;
  const p = (u: number, q: number): Vec3 => [x - s * h.lean * q, y - 0.08 + h.length * u, z + h.drift * q];
  put(b, HORN_NAMES[i], sleevedHorn([p(0, 0), p(0.36, 0.05), p(0.7, 0.36), p(1, 1)], h.thick, i % 3 === 2 ? [0.42] : [0.3 + (i % 2) * 0.05, 0.58], i + 1));
}

/** One armoured ring of the gullet: dark hem, swollen belly in the owner's colour, folded hide. */
function addRing(b: ModelBuilder, i: number): void {
  const from = i / RINGS;
  const l = 1 / RINGS;
  const r = along(GIRTH, from + l / 2);
  const base = i === 0 ? 1.22 : 1;
  const rows: Array<[number, number, Surface]> = ([[0.03, 0.9], [0.06, 1.0], [0.2, 1.11], [0.42, 1.16], [0.64, 1.13], [0.84, 1.04], [0.95, 0.96], [0.97, 0.86]] as const)
    .map(([t, k]) => [from + l * t, r * k * (t < 0.3 ? base : 1), HIDE.shell]);
  const pleat = (row: number, a: number): number => Math.abs(Math.sin(row * 1.35 + Math.cos(a) * 1.2 + noise3(Math.sin(a) * 1.5, i, Math.cos(a) * 1.5) * 2.2));
  b.addSculpt(RING_NAMES[i], sleeve(GULLET, 28, rows, (row, a) => [0, 1 + (row > 1 && row < 6 ? pleat(row, a) * 0.06 - 0.03 : 0)], 1, (row, a, _s, p) => {
    if (row === 0 || row === 7) return HIDE.shellDark;
    const n = noise3(p[0] * 9, p[1] * 9, p[2] * 9) * 0.25;
    // The back of the bend is plain hide, front and flanks carry the colour
    const face = step(-0.75, -0.2, Math.cos(a) + n);
    const belly = mix(HIDE.shell, BAND, face * (0.55 + 0.45 * pleat(row, a)) + n);
    return row === 1 || row === 6 ? mix(BAND, HIDE.shellDark, 0.35 + n) : belly;
  }));
  if (i === RINGS - 1) return;
  for (const a of [1.15, -1.15]) {
    const c = GULLET(from + l * 0.45, 0, 0);
    const at = GULLET(from + l * 0.45, Math.cos(a) * r * 1.12 * (i === 0 ? 1.1 : 1), Math.sin(a) * r * 1.12 * (i === 0 ? 1.1 : 1));
    b.addSculpt(RING_NAMES[i], thorn({ at, normal: [at[0] - c[0], at[1] - c[1], at[2] - c[2]] }, 0.13 - i * 0.006, 0.034 - i * 0.0015, [0, 0.03, 0.02]));
  }
}

/** Lipped mouth at the end of the gullet with a burning throat, inward teeth and three folding scutes. */
function addMaw(b: ModelBuilder, gas: ReturnType<typeof glowPair>): void {
  const LIP: ReadonlyArray<readonly [number, number]> = [[0.225, -0.1], [0.25, -0.03], [0.272, 0.03], [0.262, 0.075], [0.222, 0.088], [0.19, 0.06], [0.172, 0.0], [0.158, -0.08]];
  b.addSculpt('maw', grid(36, LIP.length - 1, true, (u, v) => {
    const k = Math.round(v * (LIP.length - 1));
    const a = -u * TAU;
    return rim(a, LIP[k][0] * (1 + (k > 0 && k < 6 ? (muscle(a, 18) - 0.6) * 0.09 : 0)), LIP[k][1]);
  }, (u, v) => (v > 0.8 ? mix(HIDE.plumDark, { ...HIDE.gum, color: 0x3d6a14, glow: 0.2 }, 0.6) : mix(HIDE.plumDark, HIDE.gum, muscle(-u * TAU, 18) * step(0.1, 0.45, v)))));
  b.addSculpt('maw', blister({ at: [MOUTH[0] - OUT[0] * 0.075, MOUTH[1] - OUT[1] * 0.075, MOUTH[2] - OUT[2] * 0.075], normal: OUT }, 0.16, gas, 3, 0.16, HIDE.plum, 16)[1]);
  for (let k = 0; k < 9; k++) {
    const a = ((k + 0.5) / 9) * TAU;
    b.addSculpt('maw', tusk([rim(a, 0.21, 0.06), rim(a, 0.165, 0.085), rim(a, 0.095 - (k % 2) * 0.02, 0.03)], [0.028, 0.022, 0.001], { segments: 5, steps: 4, paint: (u) => mix(HIDE.horn, HIDE.tip, u * 1.4) }));
  }
  for (const [name, a0, a1, reach] of [['petalT', -0.78, 0.78, 0.2], ['petalL', 0.95, 2.35, 0.13], ['petalR', -2.35, -0.95, 0.13]] as const) {
    for (const under of [false, true]) {
      b.addSculpt(name, grid(16, 7, false, (u, v) => {
        const x = u * 2 - 1;
        const a = (a0 + a1) / 2 + (a1 - a0) / 2 * x * (under ? 1 : -1) * (1 - 0.35 * v * v);
        const point = reach * v * (1 - 0.55 * x * x) + 0.02 * Math.cos(x * 9) * v;
        const thick = under ? -0.028 * (1 - Math.max(Math.abs(x) ** 4, v ** 5)) : 0.018 * Math.exp(-x * x * 30);
        return rim(a, 0.268 + 0.05 * Math.sin(v * 2.4) + thick, -0.03 + point);
      }, (u, v) => {
        if (under) return mix(HIDE.shell, { ...HIDE.shell, color: 0xa8483e }, step(0, 0.5, v));
        const x = Math.abs(u * 2 - 1);
        return mix(mix(HIDE.shell, BAND, step(0, 0.3, v)), HIDE.shellRim, Math.max(step(0.75, 1, v), step(0.8, 1, x), 0.5 * Math.exp(-x * x * 90)));
      }));
    }
  }
}

// ---- Motion. Work changes how far things move and blends in a second rhythm; the clocks themselves never change ----

/** Seconds between two swallows, at rest and at work; and between two belches at rest. */
const CALM = 3.4;
const FAST = 1.25;
const BELCH = 9.6;

/** 0..1: how swollen the gullet is at height `u` when a gulp of phase `f` runs from the vent (0) to the maw (1). */
function gulp(f: number, u: number, width: number): number {
  const d = (f * 1.35 - 0.12 - u) / width;
  return Math.exp(-d * d);
}

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const alive = 1 - s.death;
  const busy = s.busy;
  const slow = frac(clock / CALM);
  const quick = frac(clock / FAST);
  // Belch: now and then at rest, after every other swallow at work
  const rest = frac(clock / BELCH) * BELCH;
  const work = frac(clock / (FAST * 2)) * FAST * 2;
  const heave = (during(rest, 0, 1.1) * (1 - busy) + during(work, 0.1, 1.1) * busy) * alive;
  const squirm = Math.sin(clock * 0.8);

  const up = grown(s.build, 0.2, 0.85);
  p.gullet.sy = up * (1 - heave * 0.05) * (1 - 0.6 * smooth(s.death * 1.5));
  p.gullet.sx = p.gullet.sz = (0.4 + 0.6 * up) * (1 + s.death * 0.12);
  p.gullet.rx = squirm * 0.025 - heave * 0.07 + smooth(s.death * 1.7) * 0.5;
  p.gullet.rz = Math.sin(clock * 0.55 + 1) * 0.03 + s.death * 0.25;
  for (let i = 0; i < RINGS; i++) {
    const u = (i + 0.5) / RINGS;
    const swell = Math.max(gulp(slow, u, 0.13) * (1 - busy), gulp(quick, u, 0.17) * busy) * alive;
    const ring = p[RING_NAMES[i]];
    ring.sx = ring.sz = 1 + swell * 0.2 - 0.02;
    // Lower rings are pressed flat by the gulp, so that the seams gape
    ring.sy = 1 + swell * (i < 5 ? -0.12 : 0.16);
    ring.y = Math.sin(clock * 1.1 - i * 0.6) * 0.006;
  }
  const arrived = Math.max(gulp(slow, 1.02, 0.12) * (1 - busy), gulp(quick, 1.02, 0.14) * busy) * alive;
  scale(p.maw, grown(s.build, 0.55, 0.95) * (1 + arrived * 0.08 + heave * 0.14));
  const gape = -0.12 + 0.05 * squirm + heave * 0.75 + arrived * 0.2 + s.death * 0.6;
  p.petalT.rx = -gape;
  p.petalL.rz = -gape * 0.8;
  p.petalR.rz = gape * 0.8;

  // Gas shrinks away while one rhythm hands over to the other, so that nothing jumps
  const shown = Math.min(1, Math.abs(busy - 0.5) * 2.5) * alive * (s.build < 1 ? 0 : 1);
  // The cloud leaves in three waves, rises and is gone
  for (let i = 0; i < CLOUDS.length; i++) {
    const f = busy > 0.5 ? (work - 0.35 - i * 0.16) / 1.15 : (rest - 0.4 - i * 0.22) / 1.5;
    cloud(p[CLOUDS[i]], f, (busy > 0.5 ? 1.12 : 0.75) * shown, i);
  }
  for (let k = 0; k < LEAKS.length; k++) {
    const [i, side] = LEAKS[k];
    // Squeezed out when the swell has just passed the seam
    const f = busy > 0.5 ? frac(quick - (i + 1) / RINGS * 0.74 - 0.1) * 1.6 : frac(slow - (i + 1) / RINGS * 0.74 - 0.08) * 2.4;
    const wisp = p[LEAK_NAMES[k]];
    const size = f < 1 ? Math.sin(Math.sqrt(f) * Math.PI) * shown : 0;
    scale(wisp, Math.max(0.001, size * 1.25));
    wisp.x = side * f * 0.12;
    wisp.y = f * 0.16;
  }

  const hurt = (1 - s.health) * 0.06;
  for (let i = 0; i < HUMPS.length; i++) {
    const h = HUMPS[i];
    const lobe = p[LOBE_NAMES[i]];
    const g = grown(s.build, 0.05 + (i % 3) * 0.06, 0.6 + (i % 3) * 0.08);
    // Breath runs round the crescent; the humps fill when a gulp has arrived
    const wave = Math.sin(clock * 1.15 - i * 0.9);
    const fill = arrived * (0.5 + 0.5 * busy);
    lobe.sy = g * (1 + wave * 0.022 + fill * 0.05 - hurt) * (1 - 0.45 * smooth(s.death * 1.4 - (i % 3) * 0.15));
    lobe.sx = lobe.sz = (0.5 + 0.5 * g) * (1 - wave * 0.01 + fill * 0.02);
    const horn = p[HORN_NAMES[i]];
    scale(horn, grown(s.build, 0.45 + (i % 3) * 0.08, 0.75 + (i % 3) * 0.08));
    const side = Math.sign(h.x);
    // Horns lean back to let the belch out and topple outward at the end
    const fall = smooth(s.death * 2 - 0.2 - (i % 4) * 0.14);
    horn.rz = side * (Math.sin(clock * 0.6 + i * 1.9) * 0.035 - heave * 0.09 + arrived * busy * 0.05 - fall * (0.9 + (i % 3) * 0.25));
    horn.rx = Math.cos(clock * 0.5 + i * 1.3) * 0.03 + Math.sign(h.z) * fall * 0.4;
  }
  scale(p.spill, 0.001 + smooth((s.death - 0.25) * 1.6));
  if (s.death > 0) {
    p.root.sx *= 1 + 0.08 * s.death;
    p.root.sz *= 1 + 0.08 * s.death;
    p.root.rz += Math.sin(s.death * 40) * 0.025 * (1 - s.death);
  }
}

/** One puff of the belch at `f` 0..1 of its life. */
function cloud(q: Poses[string], f: number, size: number, i: number): void {
  if (f <= 0 || f >= 1 || size <= 0) { scale(q, 0.001); q.y = -0.12; return; }
  const far = 1 - (1 - f) ** 2;
  scale(q, Math.max(0.001, size * Math.min(1, f * 5) * (1 - f ** 3) * (0.7 + far * 0.75)));
  q.y = -0.08 + far * 0.5 + f * f * 0.12;
  q.z = -0.06 + far * 0.2;
  q.x = (i - 1) * 0.12 * far;
  q.ry = f * 2 + i;
}
