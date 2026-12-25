import {
  ball, blendAll, blow, carve, coil, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, recoil, ring, S, sculpt, smooth, sphere, TAU, tint, union,
  type Model, type PartPose, type Surface, type Vec3,
} from '../../kit';
import { BONE, burrow, mix, mound } from './anatomy';
import {
  hoofLeg, loft, plating, round, saw, standOn, streaks, TALON, TALON_EDGE, team, thorn, through, walk, type LegRig,
} from './roachKit';

const FLESH = tint(S.flesh, 0x54303a);
const FLESH_DARK = tint(S.fleshDark, 0x2c1a22);
const SINEW = tint(S.fleshPale, 0x7a4c46);
const SHELL = tint(S.chitin, 0x44302a, { rough: 0.56 });
const SHELL_DARK = tint(S.chitin, 0x271a1c);
const OCHRE = tint(S.chitin, 0x5c3c2e, { rough: 0.56 });
const RIM = tint(S.chitin, 0x7e5238, { rough: 0.46 });
const EDGE = mix(RIM, SHELL_DARK, 0.6);
const TEAM = tint(team(0x8c5046, 0.9), 0x8c5046, { rough: 0.6 });
const TEAM_LIGHT = tint(team(0xd48e7c, 0.93), 0xd48e7c, { rough: 0.62 });
const MAW: Surface = { color: 0x3a1420, metal: 0, rough: 0.25, detail: Detail.Flesh };
const ACID = tint(S.acid, 0x8fe61e, { rough: 0.12, glow: 0.95 });
/** Skin of the throat, stretched thin over the bile. */
const GORGE = tint(S.acid, 0x7cc81c, { rough: 0.2, glow: 0.7 });
const GULLET = tint(S.acid, 0x3a1a28, { rough: 0.35, glow: 0.06 });
const EYE = tint(S.eye, 0xffb428, { glow: 2.2 });

const BODY: Vec3 = [0, 0.24, 0];
/** Ground covered in one step cycle, in tiles: short legs under a heavy shell. */
const STEP = 0.9;

/** Hump of the back in plain profile: half width, crown height and rim height by z. */
const wide = (z: number): number => through([0.16, 0.28, 0.345, 0.365, 0.345, 0.29], (z + 0.42) / 0.8);
const crown = (z: number): number => through([0.32, 0.42, 0.48, 0.5, 0.48, 0.43], (z + 0.42) / 0.8);
const skirt = (z: number): number => through([0.26, 0.265, 0.265, 0.26, 0.25, 0.21], (z + 0.42) / 0.8);
const ARCH = 1.5;
const FOOT = Math.cos(ARCH) ** 0.8;
/** The shell breaks into flat faces between ridges at these places across. */
const RIDGES = [0, 1 / 3, 2 / 3, 1] as const;

/** Point on the carapace for `u` (-1..1 across) at `z`, raised by `lift`. */
function dome(u: number, z: number, lift: number): [number, number, number] {
  const x = Math.abs(u);
  const low = skirt(z);
  const w = wide(z) + lift;
  const h = crown(z) + lift - low;
  const px = (k: number): number => w * Math.sin(k * ARCH) ** 0.9;
  const py = (k: number): number => (h * (Math.cos(k * ARCH) ** 0.8 - FOOT)) / (1 - FOOT);
  const face = Math.min(2, Math.floor(x * 3));
  const t = x * 3 - face;
  const flat = 0.72;
  const crest = 0.013 * Math.max(0, 1 - Math.min(t, 1 - t) * 3.5) * (x > 0.9 ? 0 : 1);
  const mixed = (f: (k: number) => number): number => f(x) * (1 - flat) + (f(RIDGES[face]) * (1 - t) + f(RIDGES[face + 1]) * t) * flat;
  const a = x * ARCH;
  return [Math.sign(u) * (mixed(px) + Math.sin(a) * crest), low + mixed(py) + Math.cos(a) * crest, z];
}
/** Rear outline of a plate: drawn out to points where the ridges end, broken away between them. */
const outline = (u: number): number => { const t = Math.abs(u) * 3; return 1 - 0.75 * Math.sin((t - Math.floor(t)) * Math.PI) ** 0.8; };
/** One heavy growth step before the rear edge of a plate. */
const step = (v: number): number => (v > 0.62 ? -0.012 : 0.004);

interface Plate { front: number; back: number; lift: number; reach: number; grid: readonly [number, number] }
const HOOD: Plate = { front: 0.345, back: 0.05, lift: 0.062, reach: 0.085, grid: [24, 10] };
const MIDDLE: Plate = { front: 0.09, back: -0.11, lift: 0.03, reach: 0.075, grid: [24, 7] };
const TAIL: Plate = { front: -0.07, back: -0.25, lift: 0, reach: 0.075, grid: [18, 7] };

/** Point on a plate: `v` runs 0..1 from its front to its rear edge, which stands clear of the plate behind. */
function onPlate(q: Plate, u: number, v: number): [number, number, number] {
  const x = Math.abs(u);
  const hood = q === HOOD;
  const brim = hood ? Math.max(0, 1 - v * 4) : 0;
  const z = q.front + (q.back - q.front) * v - q.reach * outline(u) * v * v + (hood ? 0.05 * (1 - x * x) + 0.02 * x ** 4 : 0);
  const p = dome(u, z, q.lift + 0.022 * v * v + step(v));
  // The hood flares into a visor over the head and hangs lower at the cheeks
  p[1] += brim * brim * 0.03 * (1 - x) - (hood ? 0.012 * x ** 6 * (1 - v) : 0);
  p[0] *= 1 + brim * brim * 0.06 + 0.08 * x ** 8 * v;
  return p;
}

/** Two old claw marks, 0..1, that run back across one side of the hood. */
const scars = (u: number, v: number): number => {
  const run = v > 0.12 && v < 0.88 ? Math.sin(((v - 0.12) / 0.76) * Math.PI) ** 0.5 : 0;
  return run * Math.max(...[-0.5, -0.29].map((from) => Math.exp(-(((u - from + 0.24 * v) * 15) ** 2))));
};

/** The owner's colour is lightest where a plate comes out from under the one before it and dull toward its worn rear edge. */
function coat(u: number, v: number, z: number, scarred: boolean): Surface {
  const x = Math.abs(u);
  const brush = streaks(u * 0.4 + 2, z);
  const base = x < 0.66 ? mix(mix(TEAM, TEAM_LIGHT, 0.75 - v * 0.95 + brush * 1.2 + (x < 0.3 ? 0.2 : 0)), SHELL_DARK, scarred ? scars(u, v) * 0.85 : 0) : mix(SHELL_DARK, SHELL, brush + 0.4);
  return mix(base, RIM, Math.max(x - 0.95, v - 0.93 + brush * 0.06) * 9);
}
const isRidge = (u: number): number => (Math.min(Math.abs(Math.abs(u) - 1 / 3), Math.abs(Math.abs(u) - 2 / 3), Math.abs(u)) < 0.02 ? 1 : 0);

/** Spines grow from the rear edge of each plate and lie back over the next one: plate, across, along, length, radius. */
const SPINES: ReadonlyArray<readonly [Plate, number, number, number, number]> = [
  [HOOD, 0, 0.46, 0.37, 0.062], [HOOD, 1 / 3, 0.72, 0.3, 0.054], [HOOD, -1 / 3, 0.7, 0.31, 0.055], [HOOD, 2 / 3, 0.8, 0.21, 0.042], [HOOD, -2 / 3, 0.82, 0.2, 0.042],
  [MIDDLE, 0, 0.72, 0.27, 0.05], [MIDDLE, 0.5, 0.8, 0.22, 0.044], [MIDDLE, -0.5, 0.82, 0.21, 0.043],
  [TAIL, 0.3, 0.72, 0.2, 0.04], [TAIL, -0.3, 0.7, 0.21, 0.041],
];
/** A number of its own in 0..1 for each trait `k`, so that a group does not look stamped. */
const trait = (seed: number, k: number): number => { const v = seed * (12.1 + k * 7.9) + k * 0.29; return v - Math.floor(v); };

/** Beetle-backed bruiser: a hooded shell with spines swept back over six hooves, with two scythes folded over the shoulders. */
export function roach(): Model {
  const b = new ModelBuilder();
  b.part('body', BODY)
    .part('rear', [0, 0.27, -0.17], 'body')
    .part('head', [0, 0.27, 0.27], 'body')
    .part('jaw', [0, 0.2, 0.34], 'head')
    .part('throat', [0, 0.215, 0.29], 'body')
    .part('armL', [0.27, 0.34, 0.14], 'body')
    .part('armR', [-0.27, 0.34, 0.14], 'body')
    .part('bladeL', [0.42, 0.5, 0.06], 'armL')
    .part('bladeR', [-0.42, 0.5, 0.06], 'armR');
  mound(b, 0.46, 0.1);

  const legs: LegRig[] = [];
  for (const [name, hip, foot, size, phase, spike] of [
    ['F', [0.19, 0.225, 0.2], [0.415, 0.004, 0.4], 0.068, 0, 0.085], ['M', [0.21, 0.225, 0.03], [0.5, 0.004, 0.06], 0.06, 0.5, 0.075], ['B', [0.18, 0.225, -0.13], [0.43, 0.004, -0.29], 0.058, 0.08, 0.07],
  ] as const) {
    for (const side of [1, -1] as const) {
      const s = side > 0 ? 'L' : 'R';
      legs.push(hoofLeg(b, `leg${name}${s}`, `foot${name}${s}`, 'body', side, phase + (side > 0 ? 0 : 0.5), {
        hip, foot, knee: 0.29, bend: 0.52, size, flesh: FLESH, shell: SHELL, rim: RIM, spike,
      }));
    }
  }

  // Trunk under the shell
  const trunk = blendAll(0.1, ellipsoid(0, 0.29, 0.04, 0.29, 0.17, 0.29), limb([0, 0.29, 0.2], [0, 0.27, 0.36], 0.15, 0.11), mirrorX(ball(0.22, 0.27, 0.17, 0.09)), mirrorX(ball(0.17, 0.22, -0.13, 0.08)));
  b.addSculpt('body', sculpt(displace(trunk, (x, y, z) => 0.008 * Math.sin((z + Math.abs(x) * 0.4) * 60) * (y < 0.3 ? 1 : 0)), {
    min: [-0.36, 0.08, -0.29], max: [0.36, 0.5, 0.5], cell: 0.05,
    paint: (x, y, z) => mix(SINEW, mix(FLESH, FLESH_DARK, z * 4 - 0.6), (y - 0.13 + noise3(x * 11, y * 11, z * 11) * 0.03) * 12),
  }));

  // Abdomen: soft folds below, three stout scutes on top
  const HIND: Vec3[] = [[0, 0.285, -0.08], [0, 0.27, -0.26], [0, 0.235, -0.42], [0, 0.205, -0.5]];
  const girth = (t: number): number => 0.178 * Math.max(0.06, Math.sin(Math.min(1, 0.3 + t * 0.78) * Math.PI)) ** 0.62;
  b.addSculpt('rear', loft(HIND, {
    segments: 16, steps: 15,
    shape: (t, a) => { const q = girth(t) * (0.92 + 0.1 * saw(t * 5)); return [Math.cos(a) * q * 0.92, Math.sin(a) * q * 1.08]; },
    paint: (t, a) => mix(SINEW, FLESH, Math.cos(a) * 1.4 + 0.7 + Math.sin(a * 7 + t * 9) * 0.2),
    cavity: (t) => 0.4 + 0.6 * smooth(saw(t * 5) * 3),
  }));
  for (const [from, to, lift] of [[0.62, 0.98, 0.004], [0.38, 0.74, 0.016], [0.12, 0.5, 0.028]] as const) {
    b.addSculpt('rear', plating({
      at: (u, v) => {
        const x = Math.abs(u);
        const t = from + (to - from) * v * (1 - 0.3 * x * (1 - x) * 4 * v);
        const q = girth(Math.min(0.97, t)) + lift + 0.014 * v + 0.01 * Math.max(0, 1 - x * 4);
        const a = u * 1.3;
        const f = Math.min(2, t * 3 | 0);
        const g = t * 3 - f;
        const at = (k: 1 | 2): number => HIND[f][k] + (HIND[f + 1][k] - HIND[f][k]) * g;
        return [Math.sin(a) * q * 1.08, at(1) + Math.cos(a) * q * 0.92, at(2)];
      },
      grid: [10, 4], thickness: 0.02, rim: EDGE, worn: (u) => (Math.abs(u) < 0.05 ? 0.6 : 0), cavity: (_u, v) => 0.45 + 0.55 * smooth(v * 3),
      paint: (u, v) => mix(mix(OCHRE, SHELL, Math.abs(u) * 1.4 - 0.1 + streaks(u, v) * 0.3), RIM, Math.max(v - 0.85, Math.abs(u) - 0.92) * 6),
    }));
  }
  for (const [x, y, z, h] of [[0.115, 0.385, -0.3, 0.08], [0.085, 0.33, -0.42, 0.07]] as const) {
    b.addSculpt('rear', thorn([[x, y - 0.01, z], [x * 1.25, y + h * 0.45, z - h * 0.5], [x * 1.35, y + h * 0.75, z - h * 1.2]], 0.026, SHELL, 3, 6), {}, { mirror: true });
  }
  b.addSculpt('rear', thorn([[0, 0.215, -0.47], [0, 0.23, -0.54], [0, 0.285, -0.61]], 0.036, SHELL, 4));

  // Shell in three heavy plates; each lies over the one behind it, the hood last
  for (const q of [TAIL, MIDDLE, HOOD]) {
    const hood = q === HOOD;
    b.addSculpt('body', plating({
      at: (u, v) => onPlate(q, u, v), grid: q.grid, thickness: hood ? 0.046 : 0.036, rim: EDGE, worn: isRidge, thin: (u) => 1 - 0.45 * u ** 4,
      lining: hood ? FLESH_DARK : undefined,
      cavity: (_u, v) => (hood ? 1 : 0.35 + 0.65 * smooth(v * 2.4)) * (v > 0.6 && v < 0.75 ? 0.75 : 1),
      paint: (u, v) => mix(coat(u, v, q.front + (q.back - q.front) * v, hood), RIM, hood ? (0.05 - v) * 20 : 0),
    }));
  }
  for (const [q, u, v, h, size] of SPINES) {
    const [x, y, z] = onPlate(q, u, v);
    const a = u * ARCH * 0.8;
    const nx = Math.sin(a);
    const ny = Math.cos(a);
    // Rises out of the shell, then lies down over it and spreads a little to the side
    b.addSculpt('body', thorn([[x - nx * size * 0.4, y - ny * size * 0.4, z + size * 0.6], [x + nx * h * 0.17, y + ny * h * 0.17, z - h * 0.2], [x + nx * h * 0.34, y + ny * h * 0.22, z - h * 0.62], [x + nx * h * 0.46, y + ny * h * 0.16, z - h]], size, SHELL_DARK, 4));
  }

  // Throat sac: hidden between jaw and chest until bile fills it
  b.addSculpt('throat', loft([[0, 0.225, 0.235], [0, 0.205, 0.33], [0, 0.185, 0.425]], {
    segments: 14, steps: 9,
    shape: round((t, a) => 0.09 * Math.sqrt(Math.max(0.004, 1 - (2 * t - 1) ** 2)) * (1 + 0.07 * Math.cos(t * 20)) * (1 - 0.1 * Math.max(0, Math.cos(a)))),
    paint: (t, a) => mix(GORGE, GULLET, 0.95 - 2.4 * Math.abs(Math.sin(a * 2.5 + Math.sin(t * 9) * 0.7)) * Math.sin(t * Math.PI) + Math.cos(t * 20) * -0.3),
    cavity: (t) => 0.8 + 0.2 * Math.cos(t * 20),
  }));

  buildHead(b);

  // Scythe arms: up and out from the shoulder, then the blade hooks forward over the head
  for (const side of [1, -1] as const) {
    const arm = side > 0 ? 'armL' : 'armR';
    const blade = side > 0 ? 'bladeL' : 'bladeR';
    b.add('body', ring(0.062, 0.021, 14, 6), SHELL, { at: [0.315 * side, 0.375, 0.12], rot: [-0.25, 0, -0.75 * side] });
    b.addSculpt(arm, loft([[0.24 * side, 0.31, 0.15], [0.33 * side, 0.395, 0.11], [0.43 * side, 0.52, 0.055]], {
      segments: 9, steps: 10,
      shape: round((t, a) => through([0.052, 0.056, 0.046, 0.054], t) * (1 + (t > 0.45 ? 0.16 * smooth(Math.cos(a) * 1.6 + 0.2) * (t < 0.92 ? 1 : 0.2) : 0.08 * Math.cos(t * 10 * Math.PI)))),
      paint: (t, a) => mix(FLESH, mix(SHELL_DARK, RIM, (t - 0.8) * 4), t < 0.4 ? 0 : Math.cos(a) * 1.8 + 0.4),
      cavity: (t) => (t < 0.45 ? 0.8 + 0.2 * Math.cos(t * 10 * Math.PI) : 1),
    }));
    b.addSculpt(arm, thorn([[0.42 * side, 0.525, 0.05], [0.445 * side, 0.565, 0.015], [0.45 * side, 0.6, -0.045]], 0.03, SHELL, 3, 6));
    const path: Vec3[] = [[0.41 * side, 0.49, 0.045], [0.5 * side, 0.56, 0.17], [0.49 * side, 0.525, 0.36], [0.39 * side, 0.375, 0.5], [0.33 * side, 0.27, 0.535]];
    // Thick knuckled back, keen inner edge
    b.addSculpt(blade, loft(path, {
      segments: 10, steps: 20, up: [0.25 * side, 1, 0.15],
      shape: (t, a) => {
        const r = through([0.044, 0.062, 0.064, 0.048, 0.024, 0.002], t);
        const c = Math.cos(a);
        const knuckle = c > 0 && t < 0.86 ? 0.22 * Math.abs(Math.sin(t * 24)) * c : 0;
        return [r * (c > 0 ? c * (0.85 + knuckle) : c * 1.5), Math.sin(a) * r * 0.5 * (c < 0 ? 1 - c * c * 0.8 : 1)];
      },
      paint: (t, a) => {
        const back = Math.cos(a);
        const shell = mix(SHELL, SHELL_DARK, back * 1.2 + Math.sin(t * 48) * 0.2);
        return mix(mix(shell, tint(RIM, 0xe0b070), -back * 1.4 + 0.3), tint(RIM, 0xeacb92, { rough: 0.3 }), (t - 0.6) * 3.2);
      },
      cavity: (t, a) => 1 - 0.4 * Math.exp(-((Math.sin(a) * 1.8 - 1.8) ** 2) * 6) * (1 - t),
    }));
    for (let i = 0; i < 4; i++) {
      const t = 0.16 + i * 0.155;
      const f = t * 4;
      const k = Math.min(3, Math.floor(f));
      const q = f - k;
      const at = (axis: 0 | 1 | 2): number => path[k][axis] + (path[k + 1][axis] - path[k][axis]) * q;
      const h = 0.052 - Math.abs(i - 1.5) * 0.006;
      const x = at(0) + side * (0.012 + i * 0.004);
      const y = at(1) + 0.045 - i * 0.002;
      const z = at(2) + i * 0.006;
      b.addSculpt(blade, thorn([[x, y, z], [x + side * h * 0.3, y + h * 0.6, z - h * 0.35], [x + side * h * 0.45, y + h * 0.8, z - h]], 0.022, SHELL, 2, 5));
    }
  }

  return b.build({ height: 0.62, radius: 0.5, muzzles: [{ part: 'head', at: [0, 0.23, 0.56] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const going = Math.min(1, s.move * 2) * awake;
    // Two tripods of legs: the body rolls once and dips twice in a cycle, everything loose follows late
    const c = (s.stride / STEP) * TAU;
    const roll = Math.sin(c + 0.4);
    const dip = Math.cos(c * 2 + 0.9);
    const late = Math.sin(c - 0.5);
    const slant = trait(s.seed, 0) - 0.5;
    const low = trait(s.seed, 1) - 0.5;
    const dipLate = Math.cos(c * 2 - 0.5);
    const breathe = Math.sin(s.time * 2.1 + s.seed * 6);
    // Spit: draws back over its hind legs while the throat fills, then throws its whole weight after the acid, jaw wide open, and
    // rocks back into its stand
    const gather = coil(s, 0.3);
    const spit = blow(s, 0.34);
    const after = recoil(s, 0.6);
    const rock = after * Math.sin(Math.max(0, s.sinceAttack - s.contactAt) * 13);
    const idle = (1 - going) * (1 - s.combat) * awake;
    // Habit: now and then it drags one scythe over the ground, twice, like whetting a knife
    const turnTaken = s.time * 0.13 + s.seed * 7;
    const whet = turnTaken - Math.floor(turnTaken);
    const busy = idle * smooth(whet * 14) * smooth((0.34 - whet) * 14);
    const drag = Math.sin(whet * 14 * Math.PI) * busy;
    const left = Math.floor(turnTaken) % 2 === 0 ? 1 : 0;

    const stood = idle * (s.death > 0 ? 0 : 1);
    p.body.y = -0.012 * going + low * 0.035 * stood + dip * 0.013 * going + breathe * 0.006 * awake + gather * 0.028 - spit * 0.03 - s.combat * 0.008 - busy * 0.015;
    p.body.x = roll * 0.024 * going + (left ? 0.02 : -0.02) * busy;
    p.body.z = spit * 0.16 - gather * 0.16 - rock * 0.09;
    p.body.rx = -gather * 0.34 + spit * 0.24 - rock * 0.16 + dip * 0.02 * going + busy * 0.05;
    p.body.ry = late * 0.05 * going + slant * 0.4 * stood;
    p.body.rz = -roll * 0.075 * going - s.turn * 0.035 + (left ? -0.05 : 0.05) * busy;

    p.rear.ry = -Math.sin(c - 0.9) * 0.13 * going - s.turn * 0.1 + Math.sin(s.time * 0.9 + s.seed * 4) * 0.05 * awake - slant * 0.6 * stood;
    p.rear.rz = late * 0.06 * going;
    p.rear.rx = breathe * 0.03 + spit * 0.36 - gather * 0.3 - rock * 0.12 + dipLate * 0.045 * going;
    p.rear.sx = p.rear.sy = 1 + breathe * 0.018 + gather * 0.15 - spit * 0.12;

    p.head.rx = -gather * 0.3 - spit * 0.34 - after * 0.05 - dipLate * 0.04 * going + breathe * 0.02 + busy * 0.12;
    p.head.z = spit * 0.13 - gather * 0.06;
    p.head.y = gather * 0.012 + spit * 0.035;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.2 * idle * (1 - busy) + low * 0.4 * stood + (left ? 0.3 : -0.3) * busy - p.body.ry * 1.3 + Math.max(-0.35, Math.min(0.35, s.aim)) * s.combat;
    p.head.rz = roll * 0.05 * going;
    p.jaw.rx = 0.05 + Math.max(0, breathe) * 0.05 + gather * 0.12 + Math.max(spit, after * 0.6) * 0.62 + s.combat * 0.06;

    const fill = gather - spit * 0.25;
    p.throat.sx = 0.74 + fill * 0.52 + breathe * 0.02;
    p.throat.sy = 0.74 + fill * 0.5;
    p.throat.sz = 0.8 + fill * 0.3;
    p.throat.y = 0.03 - fill * 0.035 + spit * 0.02;
    p.throat.z = -0.02 + fill * 0.05 + spit * 0.06;

    // Scythes ride on the rolling shoulders, fly up with the windup and sweep back with the spit
    const knead = Math.sin(s.time * 1.3 + s.seed * 7) * 0.05 * awake;
    const own = (trait(s.seed, 2) - 0.5) * 0.35 * stood;
    const sweep = gather * 0.75 - spit * 0.42 - after * 0.08;
    pose(p.armL, p.bladeL, 1, knead + own + slant * 0.3 * stood + sweep + Math.sin(c - 0.6) * 0.14 * going - (left ? busy * 0.95 + drag * 0.2 : 0), s.alt);
    pose(p.armR, p.bladeR, -1, -knead + own - slant * 0.3 * stood + sweep - Math.sin(c - 0.6) * 0.14 * going - (left ? 0 : busy * 0.95 + drag * 0.2), s.alt);

    burrow(p, p.body, s.alt, s.time, 0.4);
    if (s.death > 0) {
      // Legs give way at once and it slams down, then the shock rolls it over its flank onto the back, legs drawn up
      const drop = smooth(s.death / 0.08);
      const roll = smooth((s.death - 0.04) / 0.34);
      const last = smooth((s.death - 0.3) / 0.25);
      const way = slant > 0 ? 1 : -1;
      p.body.y = -0.125 * drop * (1 - roll) + 0.16 * Math.sin(roll * Math.PI) - 0.05 * roll;
      p.body.rz = way * 2.85 * roll;
      p.body.rx = 0.12 * drop * (1 - roll);
      p.body.sy = 1 - 0.3 * last;
      p.head.rx = -0.34 * drop * (1 - last) - 0.3 * last;
      p.head.ry = way * 0.45 * last;
      p.jaw.rx = 0.75 * drop - 0.2 * last;
      p.rear.ry = -way * 0.3 * roll; p.rear.rx = 0.1 * drop;
      p.throat.sx = p.throat.sy = 0.72 - 0.3 * drop;
      p.armL.rz = -0.45 * drop - 0.3 * roll; p.armR.rz = 0.45 * drop + 0.3 * roll;
      p.bladeL.rx = 0.25 * roll; p.bladeR.rx = 0.25 * roll;
    }
    standOn(p.body, BODY);
    walk(p, legs, s, STEP, 0.085, 1, 0.58);
  });
}

/** Raise (positive) or drop one scythe arm; burrowing folds both along the flanks. */
function pose(arm: PartPose, blade: PartPose, side: number, raise: number, alt: number): void {
  arm.y = -0.2 * alt;
  arm.rz = side * (raise * 0.6 - alt * 0.9);
  arm.rx = -raise * 0.5 + alt * 0.1;
  blade.rx = -raise * 0.9 - alt * 0.25;
  blade.ry = -side * raise * 0.25;
}

/** Blunt, scowling head tucked under the hood, acid pooling behind its teeth. */
function buildHead(b: ModelBuilder): void {
  const skull = carve(0.02,
    blendAll(0.045, ellipsoid(0, 0.27, 0.4, 0.135, 0.08, 0.13), ellipsoid(0, 0.25, 0.51, 0.088, 0.045, 0.075), mirrorX(limb([0.115, 0.275, 0.42], [0.055, 0.268, 0.55], 0.032, 0.018)), mirrorX(ball(0.112, 0.225, 0.43, 0.042))),
    ellipsoid(0, 0.2, 0.55, 0.075, 0.04, 0.13));
  const sockets = carve(0.012, skull, mirrorX(union(ellipsoid(0.084, 0.27, 0.535, 0.03, 0.02, 0.03), ellipsoid(0.024, 0.274, 0.6, 0.012, 0.009, 0.03))));
  b.addSculpt('head', sculpt(sockets, {
    min: [-0.18, 0.15, 0.25], max: [0.18, 0.37, 0.61], cell: 0.0215,
    paint: (x, y, z) => {
      if (z > 0.42 && y < 0.222 && Math.abs(x) < 0.08) return mix(MAW, ACID, (z - 0.42) * 5 - 0.1);
      if (Math.hypot(Math.abs(x) - 0.084, y - 0.268, (z - 0.53) * 0.8) < 0.032) return FLESH_DARK;
      return mix(mix(SINEW, FLESH, (y - 0.2) * 18), SHELL, (y - 0.275 + noise3(x * 20, y * 20, z * 20) * 0.02) * 22);
    },
  }));
  // Brow crest: a peaked visor whose corners sweep back into horns
  b.addSculpt('head', plating({
    at: (u, v) => {
      const x = Math.abs(u);
      const z = 0.6 - 0.115 * x ** 1.25 - v * (0.17 + 0.07 * x ** 3);
      const w = 0.125 + 0.05 * smooth(v * 1.3) + 0.03 * v * x ** 4;
      const ridge = Math.exp(-((u * 5) ** 2));
      return [u * w, 0.302 + 0.062 * smooth(v * 1.5) * (1 - x * x) + 0.022 * ridge - 0.03 * x ** 2 + 0.016 * Math.exp(-(((x - 0.62) * 5) ** 2)) + 0.045 * v * x ** 4 + 0.018 * (1 - v) ** 4, z];
    },
    grid: [14, 6], thickness: 0.026, rim: EDGE, cavity: (u) => 1 - 0.45 * Math.exp(-(((Math.abs(u) - 0.32) * 8) ** 2)),
    paint: (u, v) => mix(mix(TEAM, SHELL, (Math.abs(u) - 0.3) * 4), RIM, Math.max(1 - v * 4, Math.abs(u) * 5 - 4, v * 4 - 3.2)),
  }));
  b.add('head', sphere(0.02, 8), EYE, { at: [0.079, 0.268, 0.528], rot: [0, 0.5, 0.35], scale: [1.1, 0.6, 0.8] }, true);
  b.add('head', sphere(0.011, 6), EYE, { at: [0.117, 0.262, 0.492] }, true);
  b.addSculpt('head', thorn([[0, 0.36, 0.455], [0, 0.395, 0.465], [0, 0.43, 0.5]], 0.021, RIM, 3, 6));
  for (let i = 0; i < 4; i++) {
    const x = 0.012 + i * 0.018;
    const z = 0.574 - i * i * 0.0065;
    const h = [0.034, 0.052, 0.04, 0.048][i];
    b.addSculpt('head', fang([x, 0.236, z], [x * 1.06, 0.236 - h, z + 0.008], 0.0085), {}, { mirror: true });
  }
  for (const [x, y, z, h, size] of [[0.145, 0.24, 0.43, 0.06, 0.02], [0.15, 0.275, 0.37, 0.07, 0.022]] as const) {
    b.addSculpt('head', thorn([[x, y, z], [x + h * 0.7, y - 0.004, z - h * 0.25], [x + h, y + 0.012, z - h * 0.9]], size, FLESH, 2, 6), {}, { mirror: true });
  }
  // Jaw with a pool of acid and two hooked tusks
  b.addSculpt('jaw', sculpt(carve(0.018, blendAll(0.04, limb([0, 0.18, 0.34], [0, 0.17, 0.5], 0.075, 0.045), mirrorX(limb([0.075, 0.195, 0.35], [0.045, 0.18, 0.53], 0.03, 0.02))), ellipsoid(0, 0.212, 0.5, 0.045, 0.03, 0.1)), {
    min: [-0.13, 0.09, 0.25], max: [0.13, 0.25, 0.58], cell: 0.022,
    paint: (x, y, z) => (y > 0.178 && z > 0.38 && Math.abs(x) < 0.048 ? mix(MAW, ACID, (z - 0.4) * 9) : mix(SINEW, FLESH, (y - 0.13) * 14)),
  }));
  for (let i = 0; i < 3; i++) {
    const x = 0.02 + i * 0.019;
    b.addSculpt('jaw', fang([x, 0.185, 0.545 - i * i * 0.009], [x * 1.1, 0.222 + (i % 2) * 0.014, 0.555 - i * i * 0.009], 0.008), {}, { mirror: true });
  }
  b.addSculpt('jaw', loft([[0.085, 0.185, 0.43], [0.13, 0.165, 0.51], [0.115, 0.18, 0.585], [0.075, 0.205, 0.625]], {
    segments: 7, steps: 8, shape: round((t) => 0.027 * (1 - t) ** 0.7), paint: (t) => mix(SHELL, t > 0.6 ? TALON_EDGE : TALON, t * 2.5 - 0.3),
  }), {}, { mirror: true });
}

function fang(from: Vec3, to: Vec3, radius: number) {
  return loft([from, to], { segments: 5, steps: 3, up: [0.2, 0, 1], shape: round((t) => radius * (1 - t) ** 0.7), paint: BONE });
}
