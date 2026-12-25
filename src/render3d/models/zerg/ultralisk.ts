import {
  ball, blendAll, carve, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint, blow, clamp01, coil, footAhead, HOLD, lerp, TAU,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { HORN, burrow, mix, mound, spike, tube } from './anatomy';
import { atSize, greave, legRig, plant, profile, relief, scythe, sized, slab } from './ultraliskParts';

const FLESH = tint(S.flesh, 0x5f3a3d);
const MUSCLE = tint(S.flesh, 0x824c46, { rough: 0.42 });
const DEEP = tint(S.fleshDark, 0x35191f);
const BELLY = tint(S.fleshPale, 0xa9775f);
const SHELL = tint(S.chitin, 0x46302c);
const SHELL_DARK = tint(S.chitin, 0x2b1c20);
const RIM = tint(HORN, 0x85674a);
/** The owner's colour lies in one broad band from hood to tail; a warm, pale base keeps it bright. */
const TEAM = tint(S.chitinTeam, 0xb27c70, { team: 0.94, rough: 0.46 });
const TEAM_DEEP = tint(S.chitinTeam, 0x5c302c, { team: 0.9, rough: 0.52 });
const CLAW = tint(S.claw, 0x2a1f22);
const IVORY = tint(S.bone, 0xc4b188, { rough: 0.3 });
const EDGE = tint(S.bone, 0xd8caa6, { rough: 0.2 });
const STAIN = tint(S.bone, 0x6f5440);
const MOUTH = tint(S.fleshDark, 0x5e1420, { rough: 0.25 });

/** The carapace as one shield: crest height, rim height and half width along Z. Plates are bands of it. */
const CREST = profile([[-1.35, 1.2], [-0.95, 1.46], [-0.5, 1.78], [-0.05, 2.03], [0.3, 2.1], [0.62, 1.94], [0.88, 1.62], [1.1, 1.34]]);
const EAVES = profile([[-1.35, 1.08], [-0.9, 1.1], [-0.4, 1.05], [0.05, 1.08], [0.5, 1.26], [0.9, 1.3], [1.1, 1.22]]);
const HALF = profile([[-1.35, 0.34], [-0.95, 0.56], [-0.5, 0.74], [0, 0.84], [0.35, 0.82], [0.65, 0.66], [0.9, 0.46], [1.1, 0.28]]);

const fract = (v: number): number => v - Math.floor(v);
const TEETH = [0.05, 0.18, 0.31, 0.44] as const;

function carapacePlate(front: number, rear: number, lift: number, band: number, seed: number, brow: boolean): Sculpt {
  return slab({
    at: (u, v) => {
      const edge = Math.abs(u);
      // Points along the free edge: one over the keel, the largest at the sides
      const scallop = 0.5 - Math.abs(((edge * 2.6 + 0.5) % 1) - 0.5);
      // The hood juts out over the head in a beak with a notch to either side
      const beak = brow ? (0.12 * Math.max(0, 1 - edge * 3.4) - 0.07 * Math.exp(-(((edge - 0.4) * 9) ** 2)) + 0.05 * Math.exp(-(((edge - 0.62) * 9) ** 2))) * (1 - v) ** 2 : 0;
      const z = front + beak - (brow ? 0.34 : 0.2) * edge ** 2.2 + (rear - front) * v * (0.94 + 0.12 * edge * edge) - (0.09 * (1 - scallop * 2) + 0.05 * edge) * v ** 3;
      const a = u * 1.62;
      const w = HALF(z);
      const rim = EAVES(z);
      const out = smooth((edge - 0.72) / 0.28);
      const flute = Math.cos(edge * 2.6 * Math.PI * 2) * 0.014 * v * v;
      // Growth steps down to the rear edge like stacked lamellae
      const line = v * 2.5 + edge * 0.35;
      const growth = 0.06 * ((line - Math.floor(line)) ** 2.4 - 0.3) * Math.min(1, v * 6) * Math.min(1, (1 - v) * 5);
      const raise = growth + lift * (0.12 + v ** 1.7) + 0.045 * Math.exp(-((u * 9) ** 2)) * (0.4 + v) + flute
        + 0.026 * smooth((band + 0.03 - edge) * 16) + 0.022 * Math.exp(-(((edge - 0.66) * 12) ** 2))
        + noise3(u * 4 + seed, v * 3, seed) * 0.014
        + 0.04 * Math.exp(-(((edge - 0.5) * 9) ** 2) - ((v - 0.74) * 5.5) ** 2)
        + (brow ? 0.085 * Math.exp(-(((edge - 0.32 - v * 0.1) * 10) ** 2)) + 0.05 * Math.exp(-((u * 7) ** 2)) * (1 - v) + 0.03 * (1 - v) ** 4 : 0);
      const slope = Math.sin(Math.min(Math.PI / 2, Math.abs(a)));
      return [
        Math.sign(u) * ((w + raise * 0.9) * slope + out * (0.05 + 0.11 * v * v)),
        rim + (CREST(z) - rim) * Math.max(0, Math.cos(a)) ** 0.86 + raise * (1 - slope * 0.68) + out * (0.04 - 0.17 * v * v),
        z - out * 0.1 * v * v,
      ];
    },
    paint: (u, v) => {
      const edge = Math.abs(u);
      const wear = noise3(u * 7 + seed * 3, v * 4, seed) * 0.1;
      const groove = Math.max(0, -Math.cos(edge * 2.6 * Math.PI * 2)) * v;
      const side = mix(SHELL, SHELL_DARK, groove * 0.7 + wear * 2 + (0.5 - v) * 0.5 - (fract(v * 2.5 + edge * 0.35) - 0.5) * 0.5);
      const red = mix(TEAM, TEAM_DEEP, (brow ? 0 : 1 - v * 2.2) + wear * 2 + (Math.abs(u) < 0.03 ? -0.3 : 0));
      const body = mix(mix(red, side, (edge - band * 1.45 + wear) * 14), SHELL_DARK, brow ? 0 : (0.16 - v) * 4);
      return mix(body, RIM, Math.max((edge - 0.93) * 11, (v - 0.9 + wear * 0.4) * 11, brow ? (0.12 - v) * 9 : 0));
    },
    core: [0, 1.1, (front + rear) / 2], grid: [26, brow ? 10 : 8], thickness: 0.05, rim: RIM, tuck: 0.16, closed: brow,
  });
}

/** Horn with a swollen root, so it grows out of the plate instead of standing on it. */
function thorn(points: ReadonlyArray<Vec3>, r: number, segments = 6): Sculpt {
  return tube(points, [r * 1.75, r * 1.02, r * 0.72, r * 0.36, r * 0.02], (t) => mix(mix(SHELL_DARK, STAIN, t * 4 - 0.6), IVORY, t * 2.2 - 0.9), { segments, steps: 4 });
}

/** Claw whose root lies buried in a sleeve, so it needs no swelling. */
function claw(points: ReadonlyArray<Vec3>, r: number): Sculpt {
  return tube(points, [r * 0.4, r * 1.1, r * 0.75, r * 0.4, r * 0.02], (t) => mix(mix(SHELL, STAIN, t * 3 - 0.6), IVORY, t * 2.2 - 0.9), { segments: 6, steps: 4 });
}

/** It is drawn at the size of its bulk and brought down to the ground it occupies: the scythes may reach past the body the rules give it, the shell may not. */
const SIZE = 0.85;
/** Ground covered by one full cycle of steps at the drawn size, and the share of it each foot stands. */
const STEP = 2.4;
const STANCE = 0.5;
/** Of a foot, from the ankle: claw tips ahead, heel behind, sole below; and how far it tips up as it leaves. */
const TIPS = 0.46;
const HEEL = -0.27;
const SOLE = 0.17;
const PEEL = 0.38;
/** Seat of the trunk's joints; the legs need them to find the ground. */
const BODY: Vec3 = [0, 1.1, 0];
const HIPS: Vec3 = [0, 1.1, -0.25];

const FRONT = { hip: [0.48, 1.1, 0.42], knee: [0.7, 0.66, 0.65], ankle: [0.73, 0.17, 0.43] } as const;
const BACK = { hip: [0.46, 1.04, -0.5], knee: [0.74, 0.64, -0.27], ankle: [0.77, 0.17, -0.6] } as const;
// Diagonal pairs with the hind foot landing just before the front one: ba-DUM
/** How far the scythe arms turn about the shoulder when it lies on its right flank. */
const LIE = { upper: -1.15, under: 0.55 };
const LEGS = [
  { side: 'FL', rear: false, offset: 0, rig: legRig(FRONT.hip, FRONT.knee, FRONT.ankle, 1) }, { side: 'FR', rear: false, offset: 0.5, rig: legRig(FRONT.hip, FRONT.knee, FRONT.ankle, -1) },
  { side: 'BL', rear: true, offset: 0.62, rig: legRig(BACK.hip, BACK.knee, BACK.ankle, 1) }, { side: 'BR', rear: true, offset: 0.12, rig: legRig(BACK.hip, BACK.knee, BACK.ankle, -1) },
] as const;
const THIGHS = LEGS.map((l) => `thigh${l.side}`);
const SHINS = LEGS.map((l) => `shin${l.side}`);
const FEET = LEGS.map((l) => `foot${l.side}`);

/** The body drops onto a landed foot at once and is heaved up again slowly; `t` counts from the landing. */
function sink(t: number): number { return t < 0.26 ? smooth(t / 0.26) : 1 - smooth((t - 0.26) / 0.74); }
/** Loose shell rattles after a jolt and settles. */
function rattle(t: number): number { return t < 0 || t > 1.2 ? 0 : Math.exp(-t * 4.5) * Math.sin(t * 21) * (1 - t / 1.2); }
/** Progress 0..1 of a habit of `seconds` that comes round every `period`, -1 in between. */
function habit(time: number, period: number, seconds: number): number {
  const t = time - Math.floor(time / period) * period;
  return t < seconds ? t / seconds : -1;
}

function body(b: ModelBuilder): void {
  // Slab-sided trunk hung under the shield: heavy shoulders, tucked waist, broad haunches
  const trunk = relief(blendAll(0.22,
    ellipsoid(0, 1.2, 0.34, 0.56, 0.5, 0.5), ellipsoid(0, 1.12, -0.42, 0.52, 0.44, 0.54), ellipsoid(0, 0.86, -0.02, 0.4, 0.3, 0.6),
    limb([0, 1.2, 0.6], [0, 1.16, 1.02], 0.36, 0.24), limb([0, 1.05, -0.8], [0, 0.9, -1.12], 0.3, 0.17),
    mirrorX(ball(0.42, 1.18, 0.46, 0.26)), mirrorX(ball(0.42, 1.04, -0.5, 0.28))), (x, y, z) => {
    const side = Math.min(1, Math.max(0, (Math.abs(x) - 0.2) * 5));
    // Ribs show through the flank, folds hang at the belly
    const ribs = y > 0.72 && y < 1.2 ? Math.max(0, Math.sin((z + y * 0.35) * 26)) * 0.022 * side * Math.max(0, 1 - Math.abs(z + 0.04) * 2.4) : 0;
    const folds = y < 0.8 ? Math.abs(Math.sin(z * 13 + noise3(x * 3, y * 3, z * 3))) * 0.022 : 0;
    return ribs - folds + noise3(x * 6, y * 6, z * 6) * 0.02;
  });
  const paint = (x: number, y: number, z: number): Surface => {
    const n = noise3(x * 6 + 1, y * 6, z * 6);
    const rib = Math.max(0, Math.sin((z + y * 0.35) * 26));
    const hide = mix(mix(DEEP, FLESH, 0.45 + n * 0.4 + rib * 0.5), MUSCLE, n * 1.2 + rib * 0.4 - 0.2);
    return mix(BELLY, hide, (y - 0.7 + n * 0.08) * 6);
  };
  b.addSculpt('body', sculpt(trunk, { min: [-0.86, 0.46, -0.1], max: [0.86, 1.5, 1.3], cell: 0.1, paint }));
  b.addSculpt('hips', sculpt(trunk, { min: [-0.86, 0.46, -1.4], max: [0.86, 1.4, -0.04], cell: 0.1, paint }));

  // Stacked scutes down the throat and breast
  for (let i = 0; i < 5; i++) {
    const y = 1.0 - i * 0.085;
    const z = 1.02 - i * 0.075 - i * i * 0.012;
    b.addSculpt('body', greave({ from: [0, y + 0.08, z - 0.24], to: [0, y - 0.1, z - 0.2], radii: [0.2 + i * 0.012, 0.23 + i * 0.012, 0.23 + i * 0.012], facing: [0, -0.35, 1], wrap: 1.05, point: 0.07, flare: 0.05, thickness: 0.026, grid: [10, 3] }, mix(SHELL, BELLY, 0.35), RIM));
  }

  b.addSculpt('tail', tube([[0, 1.02, -0.86], [0, 0.94, -1.12], [0, 0.74, -1.36], [0, 0.6, -1.62]], [0.24, 0.19, 0.12, 0.05], (t) => mix(FLESH, SHELL_DARK, t * 1.6 - 0.5), { segments: 10, steps: 9 }));
  for (const [y, z, r, tilt] of [[1.04, -1.06, 0.21, 0.6], [0.9, -1.25, 0.16, 0.75], [0.75, -1.43, 0.11, 0.6]] as const) {
    b.addSculpt('tail', greave({ from: [0, y - 0.04, z + 0.1], to: [0, y - 0.04 - tilt * 0.22, z - 0.14], radii: [r, r * 1.08, r * 0.8], facing: [0, 1, 0], wrap: 1.4, point: 0.09, flare: 0.05, thickness: 0.026, grid: [10, 4] }, SHELL, RIM, TEAM));
  }
  for (const side of [-1, 1]) b.addSculpt('tail', thorn([[0.03 * side, 0.63, -1.52], [0.12 * side, 0.6, -1.66], [0.17 * side, 0.68, -1.84]], 0.04, 6));
}

function carapace(b: ModelBuilder): void {
  // Every plate slides under the one before it; the painted band is widest over the shoulders
  const plates: Array<[string, number, number, number, number]> = [
    ['shellR', -0.86, -1.26, 0.0, 0.2], ['shellR', -0.58, -1.0, 0.035, 0.24], ['shellR', -0.26, -0.7, 0.06, 0.25],
    ['shellM', 0.08, -0.37, 0.085, 0.27], ['shellM', 0.42, -0.02, 0.1, 0.28], ['shellF', 0.76, 0.33, 0.11, 0.26], ['shellF', 1.03, 0.68, 0.12, 0.24],
  ];
  plates.forEach(([part, front, rear, lift, band], i) => b.addSculpt(part, carapacePlate(front, rear, lift, band, i * 1.7 + 0.4, i === plates.length - 1)));

  // Great backswept hooks at the rear corners
  b.addSculpt('shellR', tube([[0.46, 1.24, -0.56], [0.72, 1.28, -0.8], [0.93, 1.38, -1.1], [1.02, 1.55, -1.42], [0.96, 1.74, -1.68]], [0.2, 0.2, 0.15, 0.09, 0.002],
    (t) => mix(mix(SHELL, RIM, t * 2.4 - 0.7), IVORY, t * 2.4 - 1.3), { segments: 10, steps: 12, flat: { axis: [0.5, 0.75, -0.2], amount: 0.62 } }), {}, { mirror: true });
  b.addSculpt('shellR', tube([[0.28, 1.24, -0.9], [0.44, 1.28, -1.16], [0.53, 1.38, -1.44], [0.5, 1.52, -1.68]], [0.14, 0.13, 0.08, 0.002],
    (t) => mix(mix(SHELL, RIM, t * 2.4 - 0.7), IVORY, t * 2.4 - 1.3), { segments: 9, steps: 9, flat: { axis: [0.3, 0.8, -0.3], amount: 0.65 } }), {}, { mirror: true });

  // Spines: a row on the keel, a rank down either flank
  for (const [part, z, h, lean] of [['shellF', 0.52, 0.27, 0.16], ['shellM', 0.14, 0.31, 0.2], ['shellM', -0.22, 0.27, 0.2], ['shellR', -0.57, 0.21, 0.18], ['shellR', -0.88, 0.16, 0.14]] as const) {
    const y = CREST(z) + 0.05;
    b.addSculpt(part, thorn([[0, y - 0.03, z + 0.03], [0, y + h * 0.42, z - lean * 0.3], [0, y + h, z - lean]], 0.06));
  }
  for (const [part, u, z, h] of [['shellF', 0.62, 0.62, 0.2], ['shellM', 0.66, 0.24, 0.26], ['shellM', 0.66, -0.14, 0.25], ['shellR', 0.62, -0.5, 0.2]] as const) {
    const a = u * 1.62;
    const x = HALF(z) * Math.sin(a) + 0.04;
    const y = EAVES(z) + (CREST(z) - EAVES(z)) * Math.cos(a) ** 0.86 + 0.02;
    b.addSculpt(part, thorn([[x - 0.02, y - 0.02, z], [x + h * 0.55, y + h * 0.42, z - 0.05], [x + h * 0.85, y + h, z - 0.17]], 0.058), {}, { mirror: true });
  }
  // Two horns grow forward from the ridges of the hood
  b.addSculpt('shellF', thorn([[0.24, 1.56, 0.8], [0.32, 1.7, 1.0], [0.35, 1.88, 1.12]], 0.058), {}, { mirror: true });
  // Barbs under the brow of the hood
  for (const [x, y, z, l] of [[0.2, 1.36, 0.93, 0.12], [0.38, 1.35, 0.78, 0.16], [0.54, 1.33, 0.62, 0.18]] as const) {
    b.addSculpt('shellF', thorn([[x, y, z - 0.04], [x * 1.12, y - 0.01, z + l * 0.5], [x * 1.14, y - 0.07, z + l]], 0.034, 6), {}, { mirror: true });
  }
}

function head(b: ModelBuilder): void {
  const skull = carve(0.05, blendAll(0.09,
    ellipsoid(0, 1.13, 1.2, 0.25, 0.19, 0.27), ellipsoid(0, 1.07, 1.44, 0.17, 0.115, 0.17), limb([0, 1.18, 0.84], [0, 1.14, 1.16], 0.24, 0.2),
    mirrorX(limb([0.09, 1.185, 1.52], [0.25, 1.21, 1.2], 0.045, 0.08)), mirrorX(ball(0.2, 1.03, 1.18, 0.1)), mirrorX(ball(0.07, 1.08, 1.55, 0.055))),
  blendAll(0.03, mirrorX(ball(0.21, 1.125, 1.36, 0.045)), mirrorX(ball(0.05, 1.1, 1.63, 0.022)), ellipsoid(0, 0.92, 1.4, 0.13, 0.09, 0.3)));
  b.addSculpt('head', sculpt(relief(skull, (x, y, z) => noise3(x * 13, y * 13, z * 13) * 0.009), {
    min: [-0.38, 0.84, 0.7], max: [0.38, 1.4, 1.68], cell: 0.05,
    paint: (x, y, z) => {
      const n = noise3(x * 9, y * 9, z * 9);
      const socket = Math.hypot(Math.abs(x) - 0.21, y - 1.125, z - 1.36);
      const hide = mix(BELLY, mix(FLESH, SHELL, (y - 1.12) * 8 + n * 0.5), (y - 0.98) * 12);
      return mix(mix(MOUTH, hide, (y - 0.955 + Math.max(0, Math.abs(x) - 0.13) * 2) * 24), DEEP, (0.085 - socket) * 30);
    },
  }));
  // Helmet: three shields stepping down to the snout
  const crest = (from: Vec3, to: Vec3, r: number, wrap: number, point: number): Sculpt => greave({ from, to, radii: [r * 0.94, r, r * 0.86], facing: [0, 1, 0.1], wrap, point, flare: 0.035, tuck: 0.06, keel: 0.03, thickness: 0.03, grid: [14, 4] }, SHELL, RIM, TEAM);
  b.addSculpt('head', crest([0, 1.09, 0.84], [0, 1.09, 1.14], 0.36, 1.2, 0.1));
  b.addSculpt('head', crest([0, 1.08, 1.06], [0, 1.08, 1.34], 0.31, 1.0, 0.1));
  b.addSculpt('head', crest([0, 1.08, 1.26], [0, 1.045, 1.48], 0.235, 0.8, 0.1));
  // Nose horn, cheek horns and brow barbs
  b.addSculpt('head', thorn([[0, 1.15, 1.5], [0, 1.3, 1.62], [0, 1.47, 1.68], [0, 1.66, 1.62]], 0.062, 9));
  b.addSculpt('head', thorn([[0.24, 1.12, 1.08], [0.4, 1.12, 1.12], [0.5, 1.2, 1.04], [0.54, 1.33, 0.94]], 0.05), {}, { mirror: true });
  b.addSculpt('head', thorn([[0.24, 1.22, 1.26], [0.31, 1.3, 1.27], [0.35, 1.41, 1.2]], 0.034, 6), {}, { mirror: true });
  b.add('head', sphere(0.036, 10), S.eyeRed, { at: [0.183, 1.122, 1.365], rot: [0, 0.35, 0.35], scale: [0.9, 0.6, 1.2] }, true);
  b.add('head', sphere(0.018, 8), S.eyeRed, { at: [0.15, 1.095, 1.455], scale: [0.8, 0.7, 1.2] }, true);
  TEETH.forEach((t, i) => {
    const x = 0.126 - t * 0.19;
    const z = 1.3 + t * 0.5;
    b.addSculpt('head', spike([[x, 1.04, z], [x * 1.08, 0.955, z + 0.018], [x * 0.98, 0.885 + (i % 2) * 0.025, z + 0.012]], 0.021, RIM, IVORY, 6), {}, { mirror: true });
  });

  const mandible = carve(0.03, blendAll(0.06, limb([0, 0.92, 1.0], [0, 0.85, 1.42], 0.15, 0.085), mirrorX(limb([0.15, 0.97, 1.08], [0.08, 0.87, 1.5], 0.07, 0.045))), ellipsoid(0, 0.96, 1.36, 0.085, 0.07, 0.22));
  b.addSculpt('jaw', sculpt(mandible, {
    min: [-0.27, 0.68, 0.82], max: [0.27, 1.08, 1.6], cell: 0.055, paint: (x, y, z) => mix(mix(SHELL, FLESH, (y - 0.79) * 14 + noise3(x * 9, y * 9, z * 9) * 0.4), MOUTH, (0.1 - Math.abs(x)) * 30 * Math.max(0, y - 0.84) * 8),
  }));
  b.addSculpt('jaw', tube([[0, 0.92, 1.12], [0, 0.93, 1.34], [0, 0.91, 1.5]], [0.06, 0.055, 0.012], tint(S.flesh, 0x9c3040, { rough: 0.22 }), { segments: 7, steps: 5, flat: { axis: [0, 1, 0], amount: 0.5 } }));
  TEETH.forEach((t, i) => {
    const x = 0.118 - t * 0.17;
    const z = 1.22 + t * 0.52;
    b.addSculpt('jaw', spike([[x, 0.875, z], [x * 1.1, 0.95, z + 0.012], [x * 1.02, 1.0 + (i % 2) * 0.02, z]], 0.019, RIM, IVORY, 6), {}, { mirror: true });
  });
  // Feelers under the chin
  for (const [x, z, l] of [[0.03, 1.36, 0.3], [-0.07, 1.26, 0.36], [0.1, 1.2, 0.27], [-0.02, 1.14, 0.33]] as const) {
    b.addSculpt('jaw', tube([[x, 0.84, z], [x * 1.4, 0.84 - l * 0.5, z + 0.05], [x * 1.1, 0.84 - l * 0.85, z + 0.01], [x * 1.6, 0.84 - l, z + 0.06]], [0.026, 0.018, 0.012, 0.003], (t) => mix(MUSCLE, DEEP, t), { segments: 5, steps: 6 }));
  }
  // Tusks that curl round from the cheeks
  for (const [side, name] of [[1, 'tuskL'], [-1, 'tuskR']] as const) {
    b.addSculpt(name, tube([[0.19 * side, 0.98, 1.16], [0.38 * side, 0.92, 1.3], [0.4 * side, 0.86, 1.56], [0.25 * side, 0.9, 1.76], [0.15 * side, 1.0, 1.8]], [0.085, 0.078, 0.064, 0.04, 0.002],
      (t) => mix(mix(SHELL_DARK, STAIN, t * 4 - 0.8), IVORY, t * 2.4 - 0.8), { segments: 8, steps: 10 }));
  }
}

function arms(b: ModelBuilder): void {
  // Upper pair: thick shoulders under the hood carry the great scythes
  const muscle = (sdf: ReturnType<typeof limb>, min: Vec3, max: Vec3): Sculpt => sculpt(relief(sdf, (x, y, z) => Math.max(0, Math.sin((y + z * 0.6) * 38 + x * 9)) * 0.012 + noise3(x * 9, y * 9, z * 9) * 0.014), {
    min, max, cell: 0.078, paint: (x, y, z) => mix(mix(DEEP, FLESH, 0.4 + noise3(x * 8, y * 8, z * 8) * 0.6), MUSCLE, Math.sin((y + z * 0.6) * 38 + x * 9) * 0.6),
  });
  b.addSculpt('armL', muscle(blendAll(0.1, limb([0.44, 1.24, 0.56], [0.78, 1.3, 0.62], 0.2, 0.17), limb([0.78, 1.3, 0.62], [1.06, 1.22, 0.72], 0.17, 0.12), ball(0.72, 1.34, 0.58, 0.17)), [0.24, 0.98, 0.3], [1.24, 1.58, 0.92]), {}, { mirror: 'armR' });
  b.addSculpt('lowL', muscle(blendAll(0.08, limb([0.4, 0.98, 0.74], [0.64, 0.9, 0.86], 0.15, 0.13), limb([0.64, 0.9, 0.86], [0.84, 0.84, 0.98], 0.13, 0.095)), [0.22, 0.7, 0.54], [0.98, 1.16, 1.12]), {}, { mirror: 'lowR' });
  const guard = (from: Vec3, to: Vec3, r: number, crest: Surface): Sculpt => greave({ from, to, radii: [r * 0.9, r * 1.12, r], facing: [0.1, 1, 0.15], wrap: 1.25, point: 0.12, flare: 0.05, keel: 0.035, thickness: 0.034, grid: [12, 5] }, SHELL, RIM, crest);
  b.addSculpt('armL', guard([0.52, 1.29, 0.57], [0.8, 1.32, 0.61], 0.215, TEAM), {}, { mirror: 'armR' });
  b.addSculpt('armL', guard([0.76, 1.29, 0.61], [1.0, 1.24, 0.69], 0.175, SHELL), {}, { mirror: 'armR' });
  b.addSculpt('lowL', guard([0.5, 0.94, 0.79], [0.74, 0.87, 0.92], 0.14, SHELL), {}, { mirror: 'lowR' });
  b.addSculpt('armL', thorn([[0.84, 1.46, 0.62], [0.95, 1.58, 0.56], [1.0, 1.74, 0.42]], 0.05), {}, { mirror: 'armR' });

  // Dark horn at the root wears through brown to old ivory; the ground bevel shows palest
  const keen = (t: number, across: number): Surface => {
    const streak = noise3(t * 22, across * 4, 2) * 0.22 + noise3(t * 7, across * 9, 5) * 0.2;
    const grown = mix(mix(SHELL_DARK, STAIN, t * 5 - 0.5), IVORY, t * 1.9 - 0.55 + streak * 1.4);
    const back = mix(grown, STAIN, (-0.2 - across) * 3.4 * (1 - t * 0.8));
    return mix(back, EDGE, across > 0.2 ? clamp01(t * 3 - 0.35) : 0);
  };
  b.addSculpt('bladeL', scythe({
    points: [[1.02, 1.24, 0.67], [1.34, 1.22, 0.8], [1.6, 1.15, 1.14], [1.56, 1.03, 1.64], [1.2, 0.93, 2.06], [0.62, 0.93, 2.26]],
    width: [0.16, 0.25, 0.35, 0.33, 0.27, 0.18, 0.0], thickness: [0.2, 0.17, 0.13, 0.1, 0.08, 0.05, 0.004], up: [0.3, 1, 0.12], edge: 1, steps: 26, rings: 0.12,
  }, keen), {}, { mirror: 'bladeR' });
  b.addSculpt('scytheL', scythe({
    points: [[0.78, 0.86, 0.94], [1.02, 0.8, 1.08], [1.12, 0.7, 1.36], [0.98, 0.6, 1.68], [0.66, 0.56, 1.9], [0.3, 0.58, 1.98]],
    width: [0.12, 0.18, 0.235, 0.21, 0.16, 0.1, 0.0], thickness: [0.15, 0.13, 0.1, 0.08, 0.06, 0.04, 0.004], up: [0.3, 1, 0.12], edge: 1, steps: 20, rings: 0.12,
  }, keen), {}, { mirror: 'scytheR' });
  // Chitin sleeves grip the blade roots with a frill of claws, barbs stand along the back
  const sleeve = (points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>): Sculpt =>
    tube(points, radii, (t) => mix(mix(FLESH, SHELL, t * 4), RIM, t * 5 - 4.2), { segments: 10, steps: 5, flat: { axis: [0.2, 1, 0.1], amount: 0.84 } });
  b.addSculpt('bladeL', sleeve([[0.94, 1.25, 0.65], [1.08, 1.25, 0.69], [1.2, 1.24, 0.735], [1.33, 1.22, 0.8]], [0.12, 0.165, 0.18, 0.195]), {}, { mirror: 'bladeR' });
  b.addSculpt('scytheL', sleeve([[0.75, 0.87, 0.92], [0.88, 0.85, 0.975], [1.0, 0.815, 1.06]], [0.092, 0.125, 0.137]), {}, { mirror: 'scytheR' });
  const grip: Array<[string, string, Vec3, Vec3, Vec3, Vec3, number]> = [
    ['bladeL', 'bladeR', [1.08, 1.32, 0.7], [1.26, 1.375, 0.8], [1.43, 1.32, 0.94], [1.54, 1.22, 1.14], 0.05], ['bladeL', 'bladeR', [1.16, 1.28, 0.64], [1.4, 1.31, 0.72], [1.6, 1.26, 0.88], [1.73, 1.17, 1.12], 0.052],
    ['bladeL', 'bladeR', [1.06, 1.27, 0.76], [1.19, 1.31, 0.9], [1.31, 1.27, 1.05], [1.38, 1.18, 1.24], 0.045], ['bladeL', 'bladeR', [1.1, 1.18, 0.74], [1.28, 1.1, 0.86], [1.44, 1.05, 1.02], [1.54, 1.04, 1.22], 0.048],
    ['scytheL', 'scytheR', [0.84, 0.9, 0.98], [0.97, 0.915, 1.08], [1.08, 0.86, 1.2], [1.12, 0.77, 1.36], 0.038], ['scytheL', 'scytheR', [0.9, 0.87, 0.93], [1.07, 0.87, 1.01], [1.2, 0.81, 1.14], [1.27, 0.72, 1.34], 0.04],
  ];
  for (const [left, right, p0, p1, p2, p3, r] of grip) b.addSculpt(left, claw([p0, p1, p2, p3], r), {}, { mirror: right });
  const barbs: Array<[string, string, Vec3, Vec3, Vec3, number]> = [
    ['bladeL', 'bladeR', [1.13, 1.33, 0.7], [1.23, 1.48, 0.56], [1.27, 1.62, 0.36], 0.055], ['bladeL', 'bladeR', [1.69, 1.12, 1.12], [1.85, 1.09, 1.07], [1.97, 1.11, 0.94], 0.042],
    ['bladeL', 'bladeR', [1.68, 1.058, 1.38], [1.82, 1.025, 1.36], [1.92, 1.04, 1.27], 0.036], ['scytheL', 'scytheR', [0.9, 0.9, 0.96], [1.02, 1.0, 0.86], [1.1, 1.1, 0.72], 0.04],
  ];
  for (const [left, right, p0, p1, p2, r] of barbs) b.addSculpt(left, claw([p0, p1, p2], r), {}, { mirror: right });
}

function legs(b: ModelBuilder): void {
  LEGS.forEach((leg, i) => {
    const plan = leg.rear ? BACK : FRONT;
    const s = leg.rig.side;
    const at = (p: Vec3): Vec3 => [p[0] * s, p[1], p[2]];
    b.part(THIGHS[i], at(plan.hip), leg.rear ? 'hips' : 'body').part(SHINS[i], at(plan.knee), THIGHS[i]).part(FEET[i], at(plan.ankle), SHINS[i]);
  });
  for (const i of [0, 2]) {
    const { rear } = LEGS[i];
    const { hip, knee, ankle } = rear ? BACK : FRONT;
    const [upper, shin, foot] = [THIGHS[i], SHINS[i], FEET[i]];
    const mirror = { upper: { mirror: THIGHS[i + 1] }, shin: { mirror: SHINS[i + 1] }, foot: { mirror: FEET[i + 1] } };
    const r = rear ? 0.31 : 0.27;
    const thigh = relief(blendAll(0.1, limb(hip, knee, r, r * 0.66), ellipsoid(hip[0] + 0.08, hip[1] - 0.12, hip[2] - 0.03, r * 0.92, r * 1.15, r * 1.05), ball(knee[0], knee[1], knee[2] + 0.02, r * 0.68)),
      (x, y, z) => Math.sin((y * 1.2 + z) * 24) * 0.009 + noise3(x * 9, y * 9, z * 9) * 0.016);
    b.addSculpt(upper, sculpt(thigh, {
      min: [hip[0] - r - 0.02, knee[1] - r * 0.85, Math.min(hip[2], knee[2]) - r - 0.12], max: [knee[0] + r + 0.06, hip[1] + r + 0.14, Math.max(hip[2], knee[2]) + r + 0.06], cell: 0.092,
      paint: (x, y, z) => mix(mix(DEEP, FLESH, 0.7 + noise3(x * 7, y * 7, z * 7) * 0.7), MUSCLE, Math.sin((y * 1.2 + z) * 24) * 0.45 + 0.1),
    }), {}, mirror.upper);
    const column = relief(blendAll(0.09, limb(knee, ankle, r * 0.68, r * 0.56), ellipsoid((knee[0] + ankle[0]) / 2, 0.44, (knee[2] + ankle[2]) / 2 - 0.05, r * 0.66, 0.2, r * 0.62), ball(ankle[0], ankle[1], ankle[2], r * 0.6)),
      (x, y, z) => -Math.abs(Math.sin(y * 21 + z * 4)) * 0.016 + noise3(x * 11, y * 11, z * 11) * 0.01);
    b.addSculpt(shin, sculpt(column, {
      min: [ankle[0] - r - 0.02, 0.0, Math.min(knee[2], ankle[2]) - r - 0.04], max: [ankle[0] + r + 0.04, knee[1] + r, Math.max(knee[2], ankle[2]) + r + 0.04], cell: 0.095,
      paint: (x, y, z) => mix(mix(DEEP, FLESH, Math.abs(Math.sin(y * 21 + z * 4)) * 0.4 + 0.55), MUSCLE, noise3(x * 8, y * 8, z * 8) * 0.8),
    }), {}, mirror.shin);
    const pad = blendAll(0.07, ellipsoid(ankle[0], 0.12, ankle[2] + 0.03, r * 0.86, 0.13, r * 0.92), limb([ankle[0], 0.2, ankle[2]], [ankle[0], 0.1, ankle[2]], r * 0.6, r * 0.78));
    b.addSculpt(foot, sculpt((x, y, z) => Math.max(pad(x, y, z), 0.006 - y), {
      min: [ankle[0] - r - 0.04, -0.03, ankle[2] - r - 0.04], max: [ankle[0] + r + 0.04, 0.4, ankle[2] + r + 0.09], cell: 0.078,
      paint: (x, y, z) => mix(SHELL_DARK, FLESH, (y - 0.06) * 6 + noise3(x * 9, y * 9, z * 9) * 0.5),
    }), {}, mirror.foot);

    const out: Vec3 = [1, 0.25, rear ? 0.12 : 0.42];
    // Plates down the outside of the thigh, a knee cap, greaves and a skirt over the foot
    b.addSculpt(upper, greave({ from: [hip[0] + 0.05, hip[1] + 0.02, hip[2]], to: [knee[0] - 0.03, knee[1] + 0.12, knee[2] - 0.02], radii: [r * 0.95, r * 1.2, r * 1.02], facing: out, wrap: 1.05, point: 0.13, flare: 0.06, grid: [12, 5] }, SHELL, RIM, TEAM), {}, mirror.upper);
    b.addSculpt(upper, greave({ from: [knee[0] - 0.02, knee[1] + 0.17, knee[2] - 0.04], to: [knee[0], knee[1] - 0.02, knee[2]], radii: [r * 0.56, r * 0.92, r * 0.84], facing: [0.7, 0.1, 1], wrap: 1.15, point: 0.09, flare: 0.05, grid: [10, 4] }, SHELL, RIM), {}, mirror.upper);
    b.addSculpt(upper, thorn([[knee[0] + 0.1, knee[1] + 0.05, knee[2] + r * 0.62], [knee[0] + 0.15, knee[1] + 0.1, knee[2] + r * 1.05], [knee[0] + 0.17, knee[1] + 0.22, knee[2] + r * 1.3]], 0.042, 7), {}, mirror.upper);
    b.addSculpt(shin, greave({ from: [knee[0], knee[1] - 0.11, knee[2] - 0.05], to: [ankle[0], ankle[1] + 0.16, ankle[2]], radii: [r * 0.42, r * 0.86, r * 0.74], facing: [0.45, 0, 1], wrap: 1.2, point: 0.08, flare: 0.04, grid: [10, 4] }, SHELL, RIM), {}, mirror.shin);
    b.addSculpt(shin, greave({ from: [ankle[0], ankle[1] + 0.2, ankle[2]], to: [ankle[0], ankle[1] + 0.02, ankle[2] + 0.01], radii: [r * 0.66, r * 0.76, r * 0.84], facing: [0.3, 0, 1], wrap: 1.9, point: 0.05, flare: 0.05, keel: 0.015, thickness: 0.026, grid: [14, 3] }, SHELL, RIM), {}, mirror.shin);
    // Blunt hooves: three before, one spur behind
    for (const [a, len, wide] of [[-0.72, 0.21, 0.085], [0.06, 0.25, 0.1], [0.84, 0.21, 0.085], [2.7, 0.15, 0.06]] as const) {
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      const spot = (d: number, y: number): Vec3 => [ankle[0] + dx * d, y, ankle[2] + 0.03 + dz * d];
      b.addSculpt(foot, tube([spot(r * 0.55, 0.13), spot(r * 0.6 + len * 0.5, 0.115), spot(r * 0.6 + len, 0.02)], [wide * 0.9, wide, wide * 0.18], (t) => mix(CLAW, STAIN, t * 1.7 - 0.6), { segments: 7, steps: 5 }), {}, mirror.foot);
    }
  }
}

/** Walking siege: a domed shield of layered shell on pillar legs, and four reaping scythes swung from the shoulders. */
export function ultralisk(): Model {
  const b = sized(new ModelBuilder(), SIZE);
  b.part('body', BODY)
    .part('hips', HIPS, 'body')
    .part('shellF', [0, 1.3, 0.3], 'body').part('shellM', [0, 1.3, -0.05], 'body').part('shellR', [0, 1.3, -0.45], 'hips')
    .part('tail', [0, 1.0, -0.95], 'hips')
    .part('head', [0, 1.15, 0.9], 'body')
    .part('jaw', [0, 0.98, 1.08], 'head')
    .part('tuskL', [0.19, 0.98, 1.16], 'head').part('tuskR', [-0.19, 0.98, 1.16], 'head')
    .part('armL', [0.44, 1.24, 0.56], 'body').part('bladeL', [1.02, 1.24, 0.7], 'armL')
    .part('armR', [-0.44, 1.24, 0.56], 'body').part('bladeR', [-1.02, 1.24, 0.7], 'armR')
    .part('lowL', [0.4, 0.98, 0.74], 'body').part('scytheL', [0.81, 0.85, 0.96], 'lowL')
    .part('lowR', [-0.4, 0.98, 0.74], 'body').part('scytheR', [-0.81, 0.85, 0.96], 'lowR');
  mound(b, 1.05, 0.22);
  body(b);
  carapace(b);
  head(b);
  arms(b);
  legs(b);

  return b.build({ height: 1.98, radius: 1.12, strikeReach: 2.27 }, atSize(SIZE, (p, s) => {
    const awake = 1 - smooth(s.alt);
    // Full strides at any speed, or planted feet would slide
    const go = smooth(s.move * 2.2);
    const calm = (1 - go) * (1 - s.combat) * awake;
    const cycle = s.stride / STEP + s.seed;
    const a = cycle * TAU;
    const breath = s.time * 1.5 + s.seed * 6;
    const breathe = Math.sin(breath);

    // Which side reaps: told by when the attack began, so the two take turns
    const contact = Math.min(s.contactAt, s.attackPeriod * 0.7);
    const side = Math.round((s.time - s.sinceAttack) / Math.max(0.1, s.attackPeriod)) % 2 === 0 ? 1 : -1;
    const hit = blow(s, 0.34);
    const wind = coil(s, 0.17);
    const past = s.sinceAttack - contact - HOLD;
    const through = past > 0 ? smooth(past / 0.09) * (1 - smooth((past - 0.09) / 0.27)) * s.combat : 0;
    // Between attacks the coil already belongs to the other side
    const windSide = s.sinceAttack < contact ? side : -side;
    const windL = windSide > 0 ? wind : 0;
    const windR = wind - windL;
    const hitL = side > 0 ? hit : 0;
    const hitR = hit - hitL;
    const throughL = side > 0 ? through : 0;
    const throughR = through - throughL;

    // Habits: a snort that shakes the whole head, and a scythe dragged over the ground, left and right in turn
    const clock = s.time + s.seed * 23;
    const snort = habit(clock, 7.3, 1.1);
    const puff = snort < 0 ? 0 : lerp(-0.5 * smooth(snort / 0.35), 1.4 * Math.exp(-(snort - 0.35) * 6), smooth((snort - 0.35) / 0.09)) * calm;
    const scrape = habit(clock + 3.1, 10.7, 3);
    const lean = scrape < 0 ? 0 : smooth(scrape * 5) * smooth((1 - scrape) * 5) * calm;
    const drag = Math.cos(scrape * TAU * 1.5) * lean;
    const scrapeL = Math.floor((clock + 3.1) / 10.7) % 2 === 0 ? 1 : 0;
    const scrapeR = 1 - scrapeL;

    // Every front foot that lands takes the whole weight: down at once, up slowly, over to that side
    const landed = fract(cycle * 2);
    const hind = fract(cycle * 2 + 0.24);
    const front = sink(landed);
    const lean2 = Math.sin(a + 0.75) * go;
    const jolt = rattle(landed * 0.9 - 0.12) * go + (past > -HOLD ? rattle((past + HOLD) * 2.2) * s.combat * 1.2 : 0) + (snort > 0.35 ? rattle((snort - 0.35) * 1.4) * 0.6 * calm : 0);
    const twist = (windL - windR) * 0.2 - (hitL - hitR) * 0.2 - (throughL - throughR) * 0.14;
    p.body.y = -(0.035 + front * 0.1) * go + breathe * 0.012 * awake * (1 - go) - s.combat * 0.035 - wind * 0.06 - hit * 0.07;
    p.body.x = lean2 * 0.065 + (windL - windR) * 0.09 - (hitL - hitR) * 0.05 + (scrapeL - scrapeR) * lean * 0.03;
    // The whole bulk is thrown behind the blade; the feet stay where they are
    p.body.z = hit * 0.47 + through * 0.05 - wind * 0.2;
    p.body.rx = (front - sink(hind)) * 0.045 * go - wind * 0.07 + hit * 0.08 + lean * 0.03;
    p.body.ry = twist + Math.sin(a + 0.2) * 0.035 * go;
    p.body.rz = -lean2 * 0.07 - s.turn * 0.02 - (windL - windR) * 0.075 + (hitL - hitR) * 0.06 - (scrapeL - scrapeR) * lean * 0.035;
    p.hips.rz = Math.sin(a - 0.1) * 0.06 * go + (windL - windR) * 0.04;
    p.hips.ry = -Math.sin(a - 0.4) * 0.05 * go - s.turn * 0.04 - twist * 0.45;

    // Loose shell follows a moment later, each band after the one before
    p.shellF.y = jolt * 0.03 + breathe * 0.006 * awake;
    p.shellF.rx = -jolt * 0.03 + front * 0.018 * go - wind * 0.03;
    const late = rattle(landed * 0.9 - 0.2) * go + (past > 0 ? rattle(past * 2.2) * s.combat : 0);
    p.shellM.y = late * 0.034 + breathe * 0.01 * awake;
    p.shellM.rx = late * 0.02;
    p.shellM.rz = Math.sin(a - 0.5) * 0.012 * go;
    const last = rattle(landed * 0.9 - 0.3) * go + (past > 0.04 ? rattle((past - 0.04) * 2.2) * s.combat : 0);
    p.shellR.y = last * 0.036 + breathe * 0.008 * awake;
    p.shellR.rx = last * 0.045 - Math.max(0, breathe) * 0.012 * awake - hit * 0.02;
    p.tail.ry = Math.sin(a - 1.2) * 0.26 * go + Math.sin(s.time * 0.9 + s.seed * 5) * 0.2 * (1 - go) - twist * 0.8;
    p.tail.rx = -last * 0.16 + breathe * 0.04 - hit * 0.15;

    p.head.rx = sink(fract(cycle * 2 - 0.16)) * 0.13 * go - 0.05 * go + breathe * 0.03 * awake - wind * 0.12 + hit * 0.14 + puff * 0.22 + lean * 0.16;
    p.head.ry = Math.sin(a - 0.1) * 0.11 * go + Math.sin(s.time * 0.5 + s.seed * 9) * 0.16 * calm * (1 - lean) - twist * 0.6 + Math.max(-0.35, Math.min(0.35, s.aim)) * s.combat + (scrapeL - scrapeR) * lean * 0.3;
    p.head.rz = Math.sin(a - 0.7) * 0.06 * go + (snort > 0.35 ? Math.sin(s.time * 26) * 0.05 * (1 - snort) * calm : 0);
    p.jaw.rx = 0.04 + Math.max(0, breathe) * 0.06 + sink(fract(cycle * 2 - 0.24)) * 0.1 * go + s.combat * 0.08 + wind * 0.22 + hit * 0.3 + Math.max(0, puff) * 0.32;
    p.tuskL.ry = 0.04 + breathe * 0.03 + Math.max(0, puff) * 0.16 + wind * 0.2 - hit * 0.12;
    p.tuskR.ry = -p.tuskL.ry;

    // Scythes hang on the shoulders' roll and dip after every step
    const sway = Math.sin(a + 0.1) * 0.13 * go;
    const dip = sink(fract(cycle * 2 - 0.12)) * 0.07 * go;
    const drift = Math.sin(breath - 0.8) * 0.03 * awake;
    const guard = s.combat * 0.1;
    p.armL.ry = sway + drift + guard + windL * 0.68 - hitL * 0.24 - throughL * 0.5 + (hitR + throughR) * 0.2 + scrapeL * (drag * 0.3 + lean * 0.12);
    p.armR.ry = sway - drift - guard - windR * 0.68 + hitR * 0.24 + throughR * 0.5 - (hitL + throughL) * 0.2 - scrapeR * (drag * 0.3 + lean * 0.12);
    p.armL.rz = drift * 0.7 + windL * 0.26 - throughL * 0.06;
    p.armR.rz = -drift * 0.7 - windR * 0.26 + throughR * 0.06;
    p.armL.rx = dip - windL * 0.12 + hitL * 0.1 + scrapeL * lean * 0.345;
    p.armR.rx = dip - windR * 0.12 + hitR * 0.1 + scrapeR * lean * 0.345;
    const trail = Math.sin(a - 0.6) * 0.09 * go;
    p.bladeL.ry = trail + guard * 0.6 + windL * 0.55 - hitL * 0.12 - throughL * 0.42;
    p.bladeR.ry = trail - guard * 0.6 - windR * 0.55 + hitR * 0.12 + throughR * 0.42;
    p.bladeL.rx = drift * 0.8 + dip * 0.6 + scrapeL * lean * 0.2;
    p.bladeR.rx = -drift * 0.8 + dip * 0.6 + scrapeR * lean * 0.2;
    p.lowL.ry = sway * 0.7 + drift * 0.8 + guard + windL * 0.52 - hitL * 0.12 - throughL * 0.42 + (hitR + throughR) * 0.16;
    p.lowR.ry = sway * 0.7 - drift * 0.8 - guard - windR * 0.52 + hitR * 0.12 + throughR * 0.42 - (hitL + throughL) * 0.16;
    p.lowL.rx = -drift * 0.6 + dip * 0.7 - lean * scrapeL * 0.08;
    p.lowR.rx = drift * 0.6 + dip * 0.7 - lean * scrapeR * 0.08;
    p.scytheL.ry = trail * 0.8 + guard * 0.5 + windL * 0.4 - throughL * 0.3;
    p.scytheR.ry = trail * 0.8 - guard * 0.5 - windR * 0.4 + throughR * 0.3;

    if (s.alt > 0) {
      const down = smooth(s.alt);
      p.head.rx += 0.35 * down;
      p.armL.rx += 0.7 * down; p.armR.rx += 0.7 * down;
      p.armL.rz -= 0.55 * down; p.armR.rz += 0.55 * down;
      p.lowL.rx += 0.5 * down; p.lowR.rx += 0.5 * down;
      p.shellR.rx -= 0.2 * down;
    }
    let limp = 0;
    if (s.death > 0) {
      // A last heave, the front knees give, the chin hits the ground, then the haunches follow and it topples onto its flank
      const heave = Math.sin(clamp01(s.death * 8) * Math.PI) * 0.5;
      const front = smooth((s.death + 0.02) / 0.16);
      const back = smooth((s.death - 0.14) / 0.2);
      const roll = clamp01((s.death - 0.2) / 0.34) ** 2;
      const thud = rattle((s.death - 0.14) * 2.4) * (1 - roll) + rattle((s.death - 0.54) * 4) * 1.4;
      const spent = smooth((s.death - 0.54) / 0.2);
      limp = smooth((s.death - 0.18) / 0.26);
      p.body.y = 0.05 * heave - 0.26 * front - 0.3 * back - 0.06 * roll + thud * 0.02;
      p.body.x = 0; p.body.z = 0.12 * front;
      p.body.rx = -0.1 * heave + 0.34 * front - 0.32 * back;
      p.body.ry = 0.16 * roll; p.body.rz = 1.42 * roll;
      p.body.sx = 1 - 0.24 * spent;
      p.hips.rz = -0.08 * back + 0.1 * roll; p.hips.ry = 0;
      p.shellF.y = thud * 0.05; p.shellM.y = thud * 0.045; p.shellR.y = thud * 0.04;
      p.shellF.rx = p.shellM.rx = 0; p.shellR.rx = thud * 0.05;
      p.head.rx = -0.4 * heave + 0.12 * front + 0.1 * roll; p.head.ry = -0.35 * roll; p.head.rz = 0.2 * roll;
      p.jaw.rx = 0.5 * Math.max(heave, 0.8 * front);
      // The scythes of the upper side fall across the body and hang to the ground, those below are buried under it
      p.armL.ry = 0.5 * heave + 0.25 * front; p.armR.ry = -0.5 * heave - 0.25 * front + 0.2 * roll;
      p.armL.rx = -0.2 * front; p.armR.rx = -0.2 * front;
      p.armL.rz = 0.25 * heave + 0.2 * front + LIE.upper * roll; p.armR.rz = -0.25 * heave - 0.2 * front + LIE.under * roll;
      p.lowL.rx = p.lowR.rx = -0.3 * front * (1 - roll);
      p.lowL.rz = 0.15 * front + LIE.upper * 0.9 * roll; p.lowR.rz = -0.15 * front + LIE.under * roll;
      p.bladeL.ry = p.bladeR.ry = p.scytheL.ry = p.scytheR.ry = 0;
      p.bladeL.rz = p.scytheL.rz = -0.35 * roll;
      p.tail.ry = 0.5 * roll; p.tail.rx = 0.25 * heave;
    }

    for (let i = 0; i < LEGS.length; i++) {
      const { rear, offset, rig } = LEGS[i];
      const thigh = p[THIGHS[i]];
      const shin = p[SHINS[i]];
      const foot = p[FEET[i]];
      const u = fract(cycle + offset);
      let dz = footAhead(s.stride, STEP, s.seed + offset, STANCE) - (rear ? 0.02 : 0.05);
      let dy = 0;
      let toe = 0;
      if (u < STANCE) {
        // The heel peels off and the foot leaves over its claws
        toe = PEEL * smooth((u / STANCE - 0.72) / 0.28);
      } else {
        const w = (u - STANCE) / (1 - STANCE);
        toe = PEEL * (1 - smooth(w * 1.9)) + Math.sin(w * Math.PI) * 0.12 - 0.22 * Math.sin(clamp01((w - 0.5) * 2) * Math.PI);
        dy = Math.sin(w ** 0.75 * Math.PI) * 0.22;
      }
      // The foot turns about its claw tips when it leaves and about its heel when it lands, never about the ankle
      const pad = toe > 0 ? TIPS : HEEL;
      dy += pad * Math.sin(toe) - SOLE * (1 - Math.cos(toe));
      dz += SOLE * Math.sin(toe) + pad * (1 - Math.cos(toe));
      // In a fight the hind legs brace wide and far back
      const brace = s.combat * (1 - go);
      plant(rig, thigh, shin, foot, rig.side * brace * 0.05, dy * go, dz * go + brace * (rear ? -0.1 : 0.06), toe * go,
        p.body, BODY, rear ? p.hips : null, HIPS);
      if (limp > 0) {
        const near = rig.side < 0 ? 1 : 0;
        thigh.rx += ((rear ? -0.35 : -0.5) - thigh.rx) * limp;
        thigh.rz += ((near ? 0.3 : -0.35) - thigh.rz) * limp;
        shin.rx += ((rear ? 0.9 : 1.15) - shin.rx) * limp;
        foot.rx += ((rear ? 0.1 : 0.45) - foot.rx) * limp;
        foot.ry *= 1 - limp;
        foot.rz *= 1 - limp;
      }
    }
    burrow(p, p.body, s.alt, s.time, 1.66);
  }));
}
