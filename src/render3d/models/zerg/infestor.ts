import {
  Detail, lerp, ModelBuilder, noise3, S, smooth, sphere, tint, lathe, TAU,
  type Model, type PartPose, type Surface, type Vec3,
} from '../../kit';
import { blob } from './acidKit';
import { burrow, mix, plant, tube, type LegRest } from './anatomy';
import { brokenGround, loft } from './carapace';
import { emptied, fluted, footing, kneeAt, nowAndThen, rearUp, ridgePlate, step, type Ridge } from './hostKit';

const PLATE = tint(S.chitin, 0x7c6a48, { rough: 0.62 });
const PLATE_DARK = tint(S.chitin, 0x352a24, { rough: 0.6 });
const PLATE_EDGE = tint(S.chitin, 0xc4b083, { rough: 0.55 });
const PLATE_TEAM = tint(S.chitinTeam, 0x74564e, { team: 0.86, rough: 0.6 });
const HORN = tint(S.bone, 0x8f7c54);
const HORN_DARK = tint(S.bone, 0x44372c);
const HORN_TIP = tint(S.bone, 0xe0d2a8);
const UNDER = tint(S.fleshDark, 0x35202e);
const FLESH = tint(S.flesh, 0x75405a);
const FLESH_DARK = tint(S.fleshDark, 0x3a1c30);
const BELLY = tint(S.fleshPale, 0x9a6c5a);
const TENTACLE = tint(S.flesh, 0x6a3560);
const SUCKER = tint(S.flesh, 0xc47aa0);
const SAC: Surface = { color: 0xb32a80, metal: 0, rough: 0.2, glow: 0.24, team: 0.45, detail: Detail.Membrane };
const SAC_HOT: Surface = { color: 0xff62b6, metal: 0, rough: 0.16, glow: 0.7, team: 0.2, detail: Detail.Membrane };
const SAC_DEEP: Surface = { color: 0x4a143c, metal: 0, rough: 0.26, glow: 0.05, team: 0.3, detail: Detail.Membrane };
const CORE: Surface = { color: 0xff5ab8, metal: 0, rough: 0.2, glow: 2.6, detail: Detail.Fluid };
const VENT: Surface = { color: 0xff4a9c, metal: 0, rough: 0.2, glow: 1.2, detail: Detail.Light };

const PIVOT: Vec3 = [0, 0.16, -0.12];
const MID: Vec3 = [0, 0.26, -0.02];
const REAR: Vec3 = [0, 0.26, -0.3];
const TAIL: Vec3 = [0, 0.2, -0.6];

/** Soft body from the neck to the tail: centre line and radii. The first and last lie hidden under head and claws. */
const TRUNK: ReadonlyArray<Vec3> = [[0, 0.27, 0.6], [0, 0.28, 0.42], [0, 0.29, 0.2], [0, 0.31, -0.02], [0, 0.31, -0.24], [0, 0.31, -0.46], [0, 0.3, -0.64], [0, 0.235, -0.8], [0, 0.3, -0.93], [0, 0.4, -0.94]];
const GIRTH = [0.11, 0.17, 0.22, 0.25, 0.245, 0.195, 0.135, 0.085, 0.055, 0.04];
const TRUNK_STEPS = 45;
/** Pieces of the trunk by step, each skinned into the next one behind it. */
const PIECES: ReadonlyArray<readonly [part: string, from: number, to: number, next: string | null]> = [
  ['body', 0, 13, 'mid'], ['mid', 13, 20, 'rear'], ['rear', 20, 29, 'tail'], ['tail', 29, 45, null],
];

const RIDGE: Ridge = [[0.74, 0.31, 0.12, 0.09], [0.55, 0.46, 0.2, 0.18], [0.32, 0.545, 0.255, 0.24], [0.1, 0.59, 0.285, 0.27], [-0.1, 0.615, 0.3, 0.29]];
/** Bands strapped over the sac, narrower towards the tail. */
const SAC_RIDGE: Ridge = [[-0.02, 0.63, 0.31, 0.3], [-0.2, 0.72, 0.36, 0.36], [-0.4, 0.69, 0.345, 0.35], [-0.57, 0.545, 0.26, 0.29], [-0.68, 0.37, 0.16, 0.18], [-0.78, 0.275, 0.1, 0.1]];
const PLATES: ReadonlyArray<readonly [part: string, ridge: Ridge, from: number, to: number, tip: number, ribs: number]> = [
  ['head', RIDGE, 0.0, 0.3, 0.05, 7], ['body', RIDGE, 0.24, 0.55, 0.075, 8], ['plateA', RIDGE, 0.48, 0.8, 0.09, 8], ['plateB', RIDGE, 0.73, 1, 0.09, 8],
  ['rear', SAC_RIDGE, 0.14, 0.31, 0.085, 8], ['rear', SAC_RIDGE, 0.35, 0.49, 0.075, 8], ['rear', SAC_RIDGE, 0.53, 0.67, 0.06, 7], ['tail', SAC_RIDGE, 0.7, 0.83, 0.05, 5], ['tail', SAC_RIDGE, 0.8, 1, 0.04, 4],
];

const ARMS = [['armL', 'clawL', 1, 0.1], ['armR', 'clawR', -1, 0.6]] as const;
/** Small legs as [name, side, z, place in the gait]: the step runs down the body from front to back. */
const LEGS = [
  ['leg0L', 1, 0.24, 0.42], ['leg0R', -1, 0.24, 0.92], ['leg1L', 1, 0.02, 0.24], ['leg1R', -1, 0.02, 0.74],
  ['leg2L', 1, -0.2, 0.06], ['leg2R', -1, -0.2, 0.56], ['leg3L', 1, -0.42, 0.88], ['leg3R', -1, -0.42, 0.38],
] as const;
const LEG_OUT = 0.36;
const STANCE = 0.62;
const STRIDE = 0.62;
const TURN_RADIUS = 0.625;

const armRest = (side: number): LegRest => {
  const hip: Vec3 = [0.16 * side, 0.32, 0.36];
  const foot: Vec3 = [0.42 * side, 0.0, 0.68];
  return { hip, knee: kneeAt(hip, foot, 0.72, 0.46), foot };
};
const ARM_REST = [armRest(1), armRest(-1)] as const;

/** Creases between the rolls of fat, 0 in a crease and 1 on a roll. */
const roll = (t: number, a: number): number => Math.sqrt(Math.abs(Math.sin(t * 46 + Math.cos(a) * 0.9)));

function addTrunk(b: ModelBuilder): void {
  for (const [part, from, to, next] of PIECES) {
    const start = TRUNK[Math.round((from / TRUNK_STEPS) * 9)][2];
    const end = TRUNK[Math.round((to / TRUNK_STEPS) * 9)][2];
    b.addSculpt(part, loft(TRUNK, GIRTH, (t, a) => {
      const up = 0.5 - Math.cos(a) * 0.5;
      const spots = noise3(t * 30, Math.sin(a) * 3, up * 5);
      return mix(mix(BELLY, FLESH, up * 2.4 - 0.5 + spots * 0.6), FLESH_DARK, (1 - roll(t, a)) * 1.2 + (up - 0.75) * 1.6);
    }, {
      steps: TRUNK_STEPS, segments: 18, side: [1, 0, 0], range: [from, to],
      // Flat on the ground, wide at the hem
      section: (_t, a) => [Math.cos(a) > 0 ? 0.86 : 1, 1.12 + 0.12 * Math.max(0, Math.cos(a))],
      relief: (t, a) => (roll(t, a) - 0.75) * 0.02,
    }), {}, next ? { skin: { part: next, weight: (_x, _y, z) => smooth(1 - (z - end) / ((start - end) * 0.8)) } } : {});
  }
}

const horn = (t: number, groove: number): Surface => mix(mix(HORN_DARK, HORN, t * 3 + 0.1 - groove * 0.7), HORN_TIP, t * 1.7 - 0.7 - groove * 0.3);

/** Plague slug: a horn-plated crawler that carries a glowing brood sac under its plates and feels its way with long tentacles. */
export function infestor(): Model {
  const b = new ModelBuilder();
  b.part('body', PIVOT)
    .part('mid', MID, 'body').part('rear', REAR, 'mid').part('tail', TAIL, 'rear')
    .part('sac', [0, 0.4, -0.3], 'rear').part('core', [0, 0.42, -0.32], 'rear').part('bubble', [0.17, 0.6, -0.31], 'rear')
    .part('head', [0, 0.3, 0.46], 'body')
    .part('beardL', [0.05, 0.22, 0.6], 'head').part('beardR', [-0.05, 0.22, 0.6], 'head')
    .part('plateA', [0, 0.36, 0.2], 'body').part('plateB', [0, 0.38, 0.0], 'mid');
  brokenGround(b, 0.55, 0.12);
  addTrunk(b);

  // The sac: taut skin with deep pleats that runs under the bands, light showing where it is thin
  const pleat = (x: number, y: number, z: number): number => Math.abs(Math.sin(Math.atan2(x, y + 0.35) * 3.4 + z * 1.5 * Math.sign(x) + noise3(x * 3, y * 3, z * 3) * 0.6)) ** 0.5;
  b.addSculpt('sac', blob({
    at: [0, 0.43, -0.31], radii: [0.305, 0.25, 0.345], grid: [34, 20], axis: 'z',
    relief: (x, y, z) => (pleat(x, y, z) - 0.8) * 0.045 + noise3(x * 5, y * 5, z * 5) * 0.012 - Math.max(0, -y - 0.3) * 0.16,
    paint: (x, y, z) => {
      const thin = (pleat(x, y, z) - 0.55) * 2.4 + noise3(x * 4, y * 4 + 7, z * 4) * 0.9 - Math.max(0, -0.1 - y) * 3;
      return mix(mix(SAC_DEEP, SAC, thin + 0.35), SAC_HOT, thin * 1.2 - 0.75);
    },
  }));
  // Hidden until the sac empties and shrinks below it
  b.addSculpt('core', blob({ at: [0, 0.43, -0.31], radii: [0.26, 0.205, 0.265], grid: [14, 9], axis: 'z', paint: CORE }));
  for (const [x, y, z, r] of [[0.17, 0.6, -0.31, 0.055], [0.215, 0.585, -0.27, 0.032], [0.14, 0.635, -0.265, 0.026]] as const) {
    b.addSculpt('bubble', blob({ at: [x, y, z], radii: [r, r, r], grid: [10, 7], paint: (_x, up) => mix(SAC, SAC_HOT, up * 1.2 + 0.2) }));
  }

  // Overlapping back plates; the last ones are straps with the sac swelling between them
  for (const [part, ridge, from, to, tip, ribs] of PLATES) {
    const strap = ridge === SAC_RIDGE;
    b.addSculpt(part, ridgePlate(ridge, {
      from, to, tip, ribs, steps: strap ? 5 : 6, flare: strap ? 0.018 : 0.026, trail: strap ? 0.02 : 0.05, wrap: strap ? 1.42 : 1.3, ribDepth: strap ? 0.01 : 0.015, thickness: strap ? 0.03 : 0.036,
      edge: PLATE_EDGE, under: UNDER,
      paint: (u, v, groove) => {
        const wear = noise3(u * 5 + from * 40, v * 4, 3) * 0.45 + noise3(u * 13, v * 9 + from * 30, 8) * 0.25;
        const crest = smooth((0.2 + v * 0.36 - Math.abs(u)) * 10);
        return mix(mix(PLATE_DARK, mix(PLATE, PLATE_TEAM, crest), v * 2.6 + 0.05 - groove * 0.3 + wear), PLATE_EDGE, (v - 0.88) * 8 - groove * 0.5 + wear * 0.6);
      },
    }));
  }

  // Flank horns sweep back, breathing pipes between them
  for (const [part, y, z, reach, r] of [['body', 0.32, 0.18, 0.26, 0.055], ['mid', 0.37, 0.0, 0.32, 0.07], ['rear', 0.4, -0.2, 0.34, 0.07]] as const) {
    const x = part === 'body' ? 0.21 : part === 'mid' ? 0.25 : 0.29;
    b.addSculpt(part, fluted([[x, y, z], [x + 0.12, y, z - reach * 0.3], [x + 0.16, y + 0.0, z - reach * 0.7], [x + 0.12, y + 0.02, z - reach * 1.1]],
      [r, r * 0.95, r * 0.5, 0.001], horn, { flutes: 4, steps: 7, depth: 0.16, flat: { axis: [1, 0, 0.3], amount: 0.65 } }), {}, { mirror: true });
  }
  const pipe = lathe([[0.044, 0], [0.03, 0.035], [0.027, 0.07], [0.037, 0.098], [0.032, 0.108], [0.022, 0.1], [0.02, 0.08]], 8);
  for (const [part, x, y, z] of [['body', 0.23, 0.38, 0.1], ['mid', 0.27, 0.43, -0.09]] as const) {
    b.add(part, pipe, TENTACLE, { at: [x, y, z], rot: [-0.25, 0, -0.75] }, true);
    b.add(part, sphere(0.023, 7), VENT, { at: [x + 0.062, y + 0.066, z - 0.018] }, true);
  }

  // Head: eyes in deep sockets beside a blunt snout, fangs under the brow
  b.addSculpt('head', loft([[0, 0.29, 0.4], [0, 0.28, 0.52], [0, 0.24, 0.64], [0, 0.2, 0.72], [0, 0.18, 0.735]], [0.13, 0.145, 0.115, 0.07, 0.02],
    (t, a) => mix(FLESH, FLESH_DARK, t * 1.5 - 0.5 + noise3(t * 9, Math.sin(a) * 3, Math.cos(a) * 3) * 0.6), {
      segments: 14, steps: 10, side: [1, 0, 0], section: () => [0.86, 1.05],
      relief: (t, a) => { const socket = Math.hypot((t - 0.6) * 4, Math.abs(Math.abs(a - Math.PI) - 1.8) * 1.6); return socket < 1 ? -0.028 * (1 - socket * socket) : 0; },
    }));
  b.add('head', sphere(0.025, 9), VENT, { at: [0.107, 0.275, 0.625] }, true);
  b.add('head', sphere(0.014, 7), VENT, { at: [0.118, 0.235, 0.6] }, true);
  b.addSculpt('head', fluted([[0.13, 0.32, 0.5], [0.19, 0.27, 0.61], [0.165, 0.17, 0.71]], [0.055, 0.046, 0.001], horn, { flutes: 4, steps: 6, flat: { axis: [1, 0, 0], amount: 0.5 } }), {}, { mirror: true });
  for (const [x, z, l] of [[0.03, 0.735, 0.085], [0.075, 0.715, 0.075]] as const) {
    b.addSculpt('head', fluted([[x, 0.27, z - 0.02], [x * 1.15, 0.27 - l * 0.5, z + 0.03], [x * 1.1, 0.27 - l, z + 0.02]], [0.02, 0.016, 0.001], horn, { flutes: 3, steps: 3 }), {}, { mirror: true });
  }
  const limbPaint = (t: number, a: number): Surface => mix(mix(FLESH_DARK, TENTACLE, t * 3), SUCKER, Math.cos(a) * 1.5 - 0.7 + Math.sin(t * 60) * 0.5);
  for (const [side, name] of [[1, 'beardL'], [-1, 'beardR']] as const) {
    for (const [x, out, reach, r, low] of [[0.02, 0.02, 0.17, 0.024, 0.08], [0.055, 0.1, 0.14, 0.027, 0.07], [0.085, 0.17, 0.08, 0.024, 0.09]] as const) {
      b.addSculpt(name, tube([[x * side, 0.2, 0.66], [(x + out * 0.6) * side, 0.17, 0.68 + reach * 0.5], [(x + out) * side, low, 0.68 + reach * 0.8], [(x + out * 0.8) * side, low + 0.012, 0.68 + reach * 1.25]],
        [r, r * 0.95, r * 0.65, 0.004], limbPaint, { segments: 6, steps: 9 }));
    }
  }
  // Two long feelers from the temples: what it smells with
  for (const [side, root, tip] of [[1, 'feelL', 'smellL'], [-1, 'feelR', 'smellR']] as const) {
    const base: Vec3 = [0.1 * side, 0.36, 0.6];
    const joint: Vec3 = [0.2 * side, 0.6, 0.72];
    b.part(root, base, 'head').part(tip, joint, root);
    b.addSculpt(root, tube([base, [0.16 * side, 0.45, 0.63], joint], [0.036, 0.031, 0.024], limbPaint, { segments: 7, steps: 8, relief: (t) => 1 + Math.sin(t * 44) * 0.07 }));
    b.addSculpt(tip, tube([joint, [0.225 * side, 0.66, 0.8], [0.24 * side, 0.63, 0.9], [0.225 * side, 0.58, 0.95]], [0.024, 0.02, 0.016, 0.026], limbPaint, { segments: 7, steps: 9, relief: (t) => 1 + Math.sin(t * 44) * 0.07 }));
    b.add(tip, sphere(0.021, 8), VENT, { at: [0.223 * side, 0.572, 0.957] });
  }

  // Front claws: spurred shoulder, collar at the elbow, long blade
  ARMS.forEach(([upper, lower, side], i) => {
    const { hip, knee, foot } = ARM_REST[i];
    const p = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    b.part(upper, hip, 'body').part(lower, knee, upper);
    const kx = knee[0] * side;
    const kz = knee[2];
    b.addSculpt(upper, tube([hip, p(0.26, 0.45, 0.47), knee], [0.07, 0.056, 0.036], (t) => mix(FLESH, FLESH_DARK, t), { segments: 8, steps: 6, relief: (t, a) => 1 + Math.sin(t * 20) * 0.05 + Math.max(0, -Math.cos(a)) * 0.12 }));
    b.addSculpt(upper, fluted([p(0.2, 0.33, 0.43), p(0.27, 0.44, 0.48), p(0.31, 0.56, 0.48), p(0.29, 0.7, 0.42)], [0.055, 0.082, 0.044, 0.001], horn, { flutes: 5, steps: 7 }));
    b.addSculpt(lower, fluted([p(kx - 0.02, knee[1] + 0.07, kz - 0.03), p(kx + 0.01, knee[1] + 0.01, kz + 0.005), p(kx + 0.03, 0.3, kz + 0.035)], [0.062, 0.064, 0.036], (t, g) => mix(HORN_TIP, mix(HORN, HORN_DARK, t * 1.2 - 0.3), t * 4 - g * 0.5), { flutes: 5, steps: 5 }));
    b.addSculpt(lower, fluted([p(kx + 0.02, 0.36, kz + 0.02), p(kx + 0.05, 0.29, kz + 0.05), p(kx + 0.05, 0.16, kz + 0.08), foot], [0.05, 0.062, 0.042, 0.001], (t, g) => mix(mix(HORN_TIP, HORN, t * 5 - g * 0.6), HORN_TIP, t * 1.6 - 0.8), { flutes: 5, steps: 7, depth: 0.2 }));
  });

  // Small walking claws. They hang from the ground, not from the body, so the body can ripple over them
  LEGS.forEach(([name, side, z]) => {
    const p = (x: number, y: number, dz: number): Vec3 => [x * side, y, z + dz];
    b.part(name, p(0.16, 0.18, 0));
    b.addSculpt(name, tube([p(0.12, 0.17, 0), p(0.24, 0.22, 0), p(0.31, 0.19, 0.0)], [0.06, 0.042, 0.028], (t) => mix(FLESH, FLESH_DARK, t), { segments: 6, steps: 4 }));
    b.addSculpt(name, fluted([p(0.275, 0.27, -0.01), p(0.325, 0.205, 0), p(0.375, 0.1, 0.01), p(LEG_OUT, 0, 0.02)], [0.018, 0.046, 0.034, 0.001], horn, { flutes: 4, steps: 6, flat: { axis: [0, 0, 1], amount: 0.8 } }));
  });

  // The tail curls up and ends in three hooks
  for (const [x, back] of [[0, 1], [0.045, 0.4]] as const) {
    b.addSculpt('tail', fluted([[x * 0.6, 0.34, -0.935], [x * 2.2, 0.41, -0.955 - back * 0.05], [x * 2.6, 0.5, -0.93 - back * 0.05], [x * 1.3, 0.57, -0.84]], [0.03, 0.036, 0.023, 0.001], horn, { flutes: 4, steps: 6 }), {}, x > 0 ? { mirror: true } : {});
  }

  /** Planted claw without a knee: turns half of the way and slides its hidden root for the rest. */
  const crawlOn = (leg: PartPose, side: number): void => {
    leg.ry = -side * Math.max(-0.7, Math.min(0.7, (step.ahead * 0.62) / 0.2));
    const reach = (LEG_OUT - 0.16) * side;
    leg.x = step.out + reach - (Math.cos(leg.ry) * reach + Math.sin(leg.ry) * 0.02);
    leg.z = step.ahead + 0.02 - (Math.cos(leg.ry) * 0.02 - Math.sin(leg.ry) * reach);
    leg.y = step.up;
  };

  return b.build({ height: 0.86, radius: 0.72, muzzles: [{ part: 'head', at: [0, 0.2, 0.74] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const still = (1 - s.move) * awake;
    const t = s.time + s.seed * 30;
    const breathe = Math.sin(t * 1.5);
    // One slow swell runs from the head to the tail for every two steps
    const a = ((s.stride / STRIDE + s.seed) * TAU) / 2;
    const swell = (lag: number): number => Math.sin(a - lag) * s.move;
    const cast = rearUp(s, 0.18, 0.55);
    const empty = emptied(s, 1.5);

    const y0 = swell(0) * 0.03;
    const y1 = swell(1.1) * 0.04;
    const y2 = swell(2.2) * 0.045;
    const y3 = swell(3.4) * 0.022;
    p.body.y = 0.012 * s.move + y0 + breathe * 0.004 * awake + cast * 0.1;
    p.body.rx = -Math.cos(a) * 0.05 * s.move - cast * 0.52;
    p.body.ry = Math.sin(a * 0.5) * 0.045 * s.move;
    p.mid.y = y1 - y0 - cast * 0.04;
    p.mid.rx = (Math.cos(a) * 0.05 - Math.cos(a - 1.1) * 0.06) * s.move + cast * 0.3;
    p.mid.ry = -Math.sin(a * 0.5 - 0.6) * 0.07 * s.move - s.turn * 0.05;
    p.mid.sz = 1 + Math.cos(a - 1.1) * 0.05 * s.move;
    p.mid.sx = 1 - swell(1.1) * 0.05 + breathe * 0.008;
    p.rear.y = y2 - y1;
    p.rear.rx = (Math.cos(a - 1.1) * 0.06 - Math.cos(a - 2.2) * 0.055) * s.move + cast * 0.22;
    p.rear.ry = -Math.sin(a * 0.5 - 1.2) * 0.08 * s.move - s.turn * 0.07;
    p.rear.sx = 1 - (swell(2.2) - swell(1.1)) * 0.04;
    p.tail.y = y3 - y2 + 0.06 * s.move;
    p.tail.ry = -Math.sin(a * 0.5 - 1.9) * 0.16 * s.move - s.turn * 0.1 + Math.sin(t * 0.9) * 0.14 * still;
    p.tail.rx = Math.cos(a - 3.4) * 0.05 * s.move + Math.sin(t * 1.1) * 0.05 * still - cast * 0.35 + 0.26 * s.move;

    // The sac beats like a heart, sloshes after every swell, and wrings itself out into a spell
    const heart = t * 1.05;
    const beat = Math.exp(-((heart - Math.floor(heart)) * 9)) + 0.6 * Math.exp(-(((heart + 0.78) - Math.floor(heart + 0.78)) * 9));
    const fill = 1 + beat * 0.045 * awake + (cast - empty) * 0.1 * (empty > 0 ? 0 : 1) - empty * 0.24;
    p.sac.sx = fill * (1 + swell(2.6) * 0.05); p.sac.sz = fill; p.sac.sy = fill * (1 - swell(2.6) * 0.05);
    p.sac.rz = Math.sin(a * 0.5 - 1.7) * 0.06 * s.move;
    p.core.sx = p.core.sy = p.core.sz = 0.82 + empty * 0.2;
    // A blister swells up on its skin, and bursts
    const c = t * 0.31;
    const rise = c - Math.floor(c);
    const blister = (rise < 0.8 ? 0.05 + 1.05 * smooth(rise / 0.8) + Math.sin(rise * 60) * 0.05 * rise : Math.max(0.03, 1.35 - (rise - 0.8) * 22)) * (1 - empty * 0.95);
    p.bubble.sx = p.bubble.sy = p.bubble.sz = Math.max(0.03, blister);

    const gill = Math.max(0, breathe) * 0.035 * awake + cast * 0.24;
    p.plateA.rx = gill + swell(0.6) * 0.03; p.plateB.rx = gill * 0.9 + swell(1.4) * 0.03;

    // It looks for a scent: the head sinks and swings while one feeler after the other dabs at the ground
    const search = nowAndThen(t, 7.5, 0.55) * still;
    p.head.rx = breathe * 0.025 * awake + (Math.cos(a - 5.6) * 0.06 - 0.09) * s.move + search * 0.16 - cast * 0.1;
    p.head.ry = Math.sin(t * 0.62) * 0.2 * still + Math.sin(t * 2.2) * 0.12 * search - p.body.ry * 1.6;
    p.head.rz = Math.sin(t * 1.7) * 0.06 * search;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const root = i ? p.feelR : p.feelL;
      const tip = i ? p.smellR : p.smellL;
      const dab = Math.max(0, Math.sin(t * 1.9 + i * Math.PI)) * search;
      const sniff = Math.sin(t * 17 + i) * 0.05 * dab;
      root.rx = Math.sin(t * 1.3 + i * 2.1) * 0.14 + dab * 0.75 + 0.1 * s.move + Math.cos(a - 5 - i * 0.7) * 0.12 * s.move - cast * 0.35;
      root.rz = -side * (cast * 0.7 + 0.08 * Math.sin(t * 0.9 + i * 1.3) - dab * 0.25);
      root.ry = Math.sin(t * 0.8 + i * 2.6) * 0.16 + side * s.move * -0.1 - s.turn * 0.06;
      tip.rx = Math.sin(t * 1.9 + 1 + i * 2.2) * 0.26 + dab * 0.55 + sniff + Math.cos(a - 5.8 - i * 0.7) * 0.18 * s.move - cast * 0.7;
      tip.ry = Math.sin(t * 1.45 + i * 1.7) * 0.3 + side * cast * 0.4;
      const beard = i ? p.beardR : p.beardL;
      beard.ry = side * (0.06 + Math.sin(t * 2.3 + i) * 0.1 * (0.5 + search) + cast * 0.55);
      beard.rx = Math.sin(t * 1.8 + i * 1.9) * 0.06 + Math.cos(a - i) * 0.05 * s.move - 0.75 * s.move - cast * 0.85 - search * 0.12;
    }

    for (let i = 0; i < 2; i++) {
      const [upper, lower, side, offset] = ARMS[i];
      const { foot } = ARM_REST[i];
      footing(foot, s, STRIDE, offset, STANCE, 0.13, TURN_RADIUS);
      const knead = nowAndThen(t + i * 2.3, 4.6, 0.16) * still * (1 - cast);
      plant(p[upper], p[lower], ARM_REST[i], step.ahead + knead * 0.03 + cast * 0.05, step.up + knead * 0.06 + cast * 0.46 - smooth(s.alt) * 0.7,
        step.out + side * cast * 0.2, p.body, PIVOT);
    }
    for (let i = 0; i < LEGS.length; i++) {
      const [name, side, z, offset] = LEGS[i];
      const leg = p[name];
      footing([LEG_OUT * side, 0, z], s, STRIDE, offset, STANCE, 0.085, TURN_RADIUS);
      crawlOn(leg, side);
      leg.rz = step.up * 2.4 * side;
      // Front legs leave the ground with the body, and paw at the air
      const hang = cast * Math.max(0, z + 0.12);
      leg.y += hang * 0.75 - 1.1 * smooth(s.alt);
      leg.rx = Math.sin(t * 14 + i * 1.9) * hang * 0.6;
    }
    burrow(p, p.body, s.alt, s.time, 0.62);
    if (s.alt > 0) {
      // Feelers and beard fold away below, and the ground heaves as the body worms along under it
      const under = smooth(s.alt);
      p.feelL.rx = lerp(p.feelL.rx, 1.5, under); p.feelR.rx = lerp(p.feelR.rx, 1.5, under);
      p.smellL.rx = lerp(p.smellL.rx, 0.9, under); p.smellR.rx = lerp(p.smellR.rx, 0.9, under);
      p.beardL.rx = lerp(p.beardL.rx, 0.4, under); p.beardR.rx = lerp(p.beardR.rx, 0.4, under);
      p.mound.sy *= 1 + (Math.sin(a) * 0.22 + 0.2) * s.move + breathe * 0.05;
      p.mound.sz *= 1 + Math.cos(a) * 0.09 * s.move;
      p.mound.rx = Math.sin(a - 0.8) * 0.05 * s.move * under;
    }
    if (s.death > 0) {
      const d = smooth(s.death * 1.7);
      const burst = Math.sin(Math.min(1, s.death * 4) * Math.PI);
      // Rears once, bursts, and runs out flat over one side
      p.body.y = 0.07 * burst - 0.13 * d; p.body.rx = -0.34 * burst + 0.03 * d; p.body.rz = 0.3 * d; p.body.sy = 1 - 0.2 * d;
      p.mid.rx = 0.1 * burst; p.rear.ry = 0.25 * d; p.tail.ry = 0.5 * d; p.tail.rx = -0.4 * burst + 0.12 * d;
      const flat = 1 + burst * 0.22;
      p.sac.sx = flat + 0.1 * d; p.sac.sz = flat; p.sac.sy = flat - 0.55 * d;
      p.core.sx = p.core.sy = p.core.sz = 0.6 - 0.5 * d;
      p.bubble.sx = p.bubble.sy = p.bubble.sz = Math.max(0.03, burst);
      p.plateB.rz = 0.1 * d; p.plateB.rx = 0.2 * burst; p.plateA.rx = 0.2 * burst;
      p.head.rx = -0.3 * burst + 0.28 * d; p.head.ry = 0.35 * d;
      p.feelL.rx = 0.9 * d; p.feelR.rx = 1.1 * d; p.feelL.rz = -0.5 * d; p.feelR.rz = 0.6 * d; p.smellL.rx = 0.3 * d; p.smellR.rx = 0.1 * d;
      for (let i = 0; i < 2; i++) plant(p[ARMS[i][0]], p[ARMS[i][1]], ARM_REST[i], (i ? 0.06 : -0.1) * d, burst * 0.2, ARMS[i][2] * 0.1 * d, p.body, PIVOT);
      for (let i = 0; i < LEGS.length; i++) {
        const [name, side] = LEGS[i];
        const leg = p[name];
        leg.y = 0.05 * burst; leg.rz = side * (0.45 + (i % 3) * 0.18) * d; leg.ry = side * ((i % 4) - 1.5) * 0.25 * d;
      }
    }
  });
}
