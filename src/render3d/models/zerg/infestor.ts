import {
  Detail, lerp, ModelBuilder, noise3, S, smooth, sphere, tint, lathe, TAU,
  type Model, type PartPose, type Surface, type Vec3,
} from '../../kit';
import { blob } from './acidKit';
import { burrow, mix, plant, tube, type LegRest } from './anatomy';
import { brokenGround, loft } from './carapace';
import { fluted, footing, kneeAt, nowAndThen, rearUp, ridgePlate, step, type Ridge } from './hostKit';

const PLATE_DARK = tint(S.chitin, 0x2e2028, { rough: 0.6 });
const PLATE_EDGE = tint(S.chitin, 0x5c4238, { rough: 0.55 });
/** The shield over the forebody is the owner's, whole, but a shade deeper than the light in the sac. */
const PLATE_TEAM = tint(S.chitinTeam, 0xb8807a, { team: 0.92, rough: 0.54 });
const HORN = tint(S.bone, 0x6a5444);
const HORN_DARK = tint(S.bone, 0x33262a);
const HORN_TIP = tint(S.bone, 0xcdb890);
const UNDER = tint(S.fleshDark, 0x35202e);
const FLESH = tint(S.flesh, 0x75405a);
const FLESH_DARK = tint(S.fleshDark, 0x3a1c30);
const BELLY = tint(S.fleshPale, 0x9a6c5a);
const TENTACLE = tint(S.flesh, 0x7c3480);
const SUCKER = tint(S.flesh, 0xd486c8);
/** The one great sac: wine-dark flesh under tension, lit from inside in a few places only. */
const SAC: Surface = { color: 0x68183e, metal: 0, rough: 0.2, glow: 0.04, detail: Detail.Membrane };
const SAC_DEEP: Surface = { color: 0x320e1c, metal: 0, rough: 0.34, glow: 0, detail: Detail.Membrane };
const SAC_VEIN: Surface = { color: 0x1e0814, metal: 0, rough: 0.3, glow: 0, detail: Detail.Membrane };
const SAC_LIT: Surface = { color: 0xe22a98, metal: 0, rough: 0.14, glow: 0.65, detail: Detail.Membrane };
const SAC_HOT: Surface = { color: 0xff7cd0, metal: 0, rough: 0.12, glow: 1.6, detail: Detail.Membrane };
/** What glows inside, seen from above: middle, reach and strength of each pocket on the unit ball. */
const POCKETS: ReadonlyArray<readonly [x: number, y: number, z: number, reach: number, power: number]> = [
  [0.42, 0.9, -0.06, 0.58, 1.08], [-0.45, 0.74, -0.5, 0.47, 1], [-0.42, 0.86, 0.26, 0.3, 0.9], [-0.95, 0.2, -0.1, 0.32, 0.6], [0.82, 0.1, -0.55, 0.32, 0.6],
];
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

const RIDGE: Ridge = [[0.72, 0.33, 0.15, 0.1], [0.54, 0.47, 0.29, 0.2], [0.33, 0.555, 0.39, 0.26], [0.12, 0.6, 0.4, 0.28], [-0.06, 0.62, 0.35, 0.29]];
/** Scales on the tail behind the sac. */
const TAIL_RIDGE: Ridge = [[-0.62, 0.46, 0.2, 0.2], [-0.74, 0.35, 0.14, 0.15], [-0.86, 0.27, 0.09, 0.09]];
const PLATES: ReadonlyArray<readonly [part: string, ridge: Ridge, from: number, to: number, tip: number, ribs: number]> = [
  ['head', RIDGE, 0.0, 0.3, 0.04, 7], ['body', RIDGE, 0.24, 0.55, 0.05, 9], ['plateA', RIDGE, 0.48, 0.8, 0.055, 9], ['plateB', RIDGE, 0.73, 1, 0.06, 9],
  ['tail', TAIL_RIDGE, 0.0, 0.55, 0.04, 5], ['tail', TAIL_RIDGE, 0.45, 1, 0.03, 4],
];
/** Middle and size of the sac. */
const SAC_AT: Vec3 = [0, 0.49, -0.4];
const SAC_SIZE: Vec3 = [0.4, 0.32, 0.41];

const ARMS = [['armL', 'clawL', 1, 0.1], ['armR', 'clawR', -1, 0.6]] as const;
/** Walking claws as [name, side, z, place in the gait]: the step runs up the body from back to front. */
const LEGS = [
  ['leg0L', 1, 0.2, 0.66], ['leg0R', -1, 0.2, 0.16], ['leg1L', 1, -0.14, 0.33], ['leg1R', -1, -0.14, 0.83],
  ['leg2L', 1, -0.48, 0.0], ['leg2R', -1, -0.48, 0.5],
] as const;
const LEG_ROOT = 0.16;
const LEG_OUT = 0.54;
const STANCE = 0.54;
/** Ground covered by one cycle of the legs, and by one wave of the belly. */
const STRIDE = 1.08;
const TURN_RADIUS = 0.625;

const armRest = (side: number): LegRest => {
  const hip: Vec3 = [0.16 * side, 0.32, 0.36];
  const foot: Vec3 = [0.42 * side, 0.0, 0.68];
  return { hip, knee: kneeAt(hip, foot, 0.72, 0.46), foot };
};
const ARM_REST = [armRest(1), armRest(-1)] as const;

/** Creases between the rolls of fat, 0 in a crease and 1 on a roll. */
const roll = (t: number, a: number): number => Math.sqrt(Math.abs(Math.sin(t * 46 + Math.cos(a) * 0.9)));

/** Skin of the sac at a point of the unit ball: plum over wine, dark in the creases, bright where a pocket of brood lies under it. */
function sacPaint(x: number, y: number, z: number, crease: number, heat: number): Surface {
  let light = heat;
  for (const [px, py, pz, reach, power] of POCKETS) {
    const far = Math.hypot(x - px, y - py, z - pz) / reach + noise3(x * 4, y * 4 + 7, z * 4) * 0.35;
    light = Math.max(light, power * (1 - far * far * 0.8) + heat);
  }
  // Dark at the base and the back, and in the shadow of the shield
  const shade = Math.max(0, 0.3 - y) * 1.1 + smooth((-0.45 - z) * 2.2) * 0.7 + smooth((z - 0.42) * 3.6) * 1.3;
  const skin = mix(SAC, SAC_DEEP, shade + noise3(x * 3, y * 3, z * 3) * 0.35);
  const lit = mix(mix(skin, SAC_LIT, light * 2.4 - 0.5 - shade * 0.4), SAC_HOT, light * 2 - 1.15 - shade);
  // Veins in the creases, and two bands of sinew across
  const band = Math.exp(-(((z + 0.28 + Math.sin(x * 4) * 0.07) / 0.07) ** 2)) * 0.85 + Math.exp(-(((z - 0.2 - Math.sin(x * 3 + 1) * 0.08) / 0.06) ** 2)) * 0.6;
  return mix(lit, SAC_VEIN, Math.max((0.7 - crease) * 2.6, band));
}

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
    .part('sac', [0, 0.36, -0.36], 'rear').part('core', [0, 0.42, -0.4], 'rear').part('bubble', [0.22, 0.72, -0.36], 'rear')
    .part('head', [0, 0.3, 0.46], 'body')
    .part('beardL', [0.05, 0.22, 0.6], 'head').part('beardR', [-0.05, 0.22, 0.6], 'head')
    .part('plateA', [0, 0.36, 0.2], 'body').part('plateB', [0, 0.38, 0.0], 'mid');
  brokenGround(b, 0.55, 0.12);
  addTrunk(b);

  // The sac: taut skin that swells out behind the shield, light showing where it is thin
  const pleat = (x: number, y: number, z: number): number => Math.abs(Math.sin(Math.atan2(x, y + 0.35) * 3.4 + z * 1.5 * Math.sign(x) + noise3(x * 3, y * 3, z * 3) * 0.6)) ** 0.5;
  b.addSculpt('sac', blob({
    at: SAC_AT, radii: SAC_SIZE, grid: [32, 20], axis: 'z',
    relief: (x, y, z) => (pleat(x, y, z) - 0.8) * 0.026 + noise3(x * 5, y * 5, z * 5) * 0.012 - Math.max(0, -y - 0.3) * 0.16,
    paint: (x, y, z) => sacPaint(x, y, z, pleat(x, y, z), 0),
  }));
  // Hidden until the sac empties and shrinks below it
  b.addSculpt('core', blob({ at: SAC_AT, radii: [SAC_SIZE[0] * 0.84, SAC_SIZE[1] * 0.82, SAC_SIZE[2] * 0.8], grid: [14, 9], axis: 'z', paint: (x, y, z) => sacPaint(x, y, z, 1, 0.3) }));
  for (const [x, y, z, r] of [[0.22, 0.72, -0.36, 0.075], [0.29, 0.68, -0.3, 0.045], [0.17, 0.77, -0.28, 0.036]] as const) {
    b.addSculpt('bubble', blob({ at: [x, y, z], radii: [r, r, r], grid: [10, 7], paint: (_x, up) => mix(SAC, SAC_LIT, up * 1.2 + 0.2) }));
  }
  // Dark ribs hold it from below like the claws of a setting
  for (const [z, high] of [[-0.2, 0.7], [-0.42, 0.74], [-0.62, 0.62]] as const) {
    const wide = Math.sqrt(1 - ((z - SAC_AT[2]) / 0.46) ** 2);
    b.addSculpt('rear', fluted([[0.2 * wide, 0.2, z], [0.41 * wide, 0.33, z], [0.445 * wide, 0.52, z - 0.02], [0.3 * wide, high, z - 0.05]],
      [0.045, 0.05, 0.034, 0.001], (t, g) => mix(HORN_DARK, HORN, t * 1.2 - g * 0.5), { flutes: 4, steps: 7, depth: 0.16, flat: { axis: [0, 0, 1], amount: 1.2 } }), {}, { mirror: true });
  }

  // Overlapping plates of the shield, and scales on the tail
  for (const [part, ridge, from, to, tip, ribs] of PLATES) {
    const tail = ridge === TAIL_RIDGE;
    b.addSculpt(part, ridgePlate(ridge, {
      from, to, tip, ribs, steps: tail ? 4 : 6, flare: tail ? 0.018 : 0.026, trail: tail ? 0.02 : 0.06, wrap: tail ? 1.42 : 1.3, ribDepth: 0.011, thickness: tail ? 0.03 : 0.036,
      edge: PLATE_EDGE, under: UNDER,
      paint: (u, v, groove) => {
        const wear = noise3(u * 5 + from * 40, v * 4, 3) * 0.3 + noise3(u * 13, v * 9 + from * 30, 8) * 0.2;
        const crest = smooth((1.02 - Math.abs(u)) * 5) * (1 - 0.3 * Math.exp(-((u * 9) ** 2)));
        return mix(mix(PLATE_DARK, PLATE_TEAM, crest * (v * 3 + 0.25 - groove * 0.2 + wear)), PLATE_EDGE, (v - 0.92) * 9);
      },
    }));
  }

  // Breathing pipes behind the shield
  const pipe = lathe([[0.044, 0], [0.03, 0.035], [0.027, 0.07], [0.037, 0.098], [0.032, 0.108], [0.022, 0.1], [0.02, 0.08]], 8);
  for (const [part, x, y, z] of [['body', 0.33, 0.33, 0.12], ['mid', 0.32, 0.36, -0.04]] as const) {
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

  // Walking claws. They hang from the ground, not from the body, so the body can ripple over them
  LEGS.forEach(([name, side, z]) => {
    const p = (x: number, y: number, dz: number): Vec3 => [x * side, y, z + dz];
    b.part(name, p(LEG_ROOT, 0.2, 0));
    b.addSculpt(name, tube([p(0.12, 0.19, 0), p(0.3, 0.31, 0), p(0.44, 0.27, 0.0)], [0.075, 0.056, 0.036], (t) => mix(FLESH, FLESH_DARK, t), { segments: 6, steps: 4 }));
    b.addSculpt(name, fluted([p(0.37, 0.39, -0.01), p(0.45, 0.29, 0), p(0.545, 0.14, 0.01), p(LEG_OUT, 0, 0.02)], [0.02, 0.058, 0.044, 0.001], horn, { flutes: 4, steps: 6, flat: { axis: [0, 0, 1], amount: 0.8 } }));
  });

  // The tail curls up and ends in three hooks
  for (const [x, back] of [[0, 1], [0.045, 0.4]] as const) {
    b.addSculpt('tail', fluted([[x * 0.6, 0.34, -0.935], [x * 2.2, 0.41, -0.955 - back * 0.05], [x * 2.6, 0.5, -0.93 - back * 0.05], [x * 1.3, 0.57, -0.84]], [0.03, 0.036, 0.023, 0.001], horn, { flutes: 4, steps: 6 }), {}, x > 0 ? { mirror: true } : {});
  }

  /** Planted claw without a knee: turns most of the way and slides its hidden root for the rest. */
  const crawlOn = (leg: PartPose, side: number): void => {
    const reach = (LEG_OUT - LEG_ROOT) * side;
    leg.ry = -side * Math.max(-0.6, Math.min(0.6, (step.ahead * 0.7) / Math.abs(reach)));
    leg.x = step.out + reach - (Math.cos(leg.ry) * reach + Math.sin(leg.ry) * 0.02);
    leg.z = step.ahead + 0.02 - (Math.cos(leg.ry) * 0.02 - Math.sin(leg.ry) * reach);
    leg.y = step.up;
  };
  /** Wave of the belly at `z`: it lies still on the ground while the body creeps over it. */
  const at = { y: 0, z: 0, tilt: 0 };
  const ripple = (phase: number, z: number, move: number): void => {
    const a = phase + (z / STRIDE) * TAU;
    at.y = Math.sin(a) * 0.045 * move;
    // Pressed down it stays behind, raised it catches up
    at.z = -Math.cos(a) * 0.055 * move;
    at.tilt = -Math.cos(a) * 0.045 * (TAU / STRIDE) * 0.55 * move;
  };

  return b.build({ height: 0.86, radius: 0.72, muzzles: [{ part: 'head', at: [0, 0.2, 0.74] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const still = (1 - s.move) * awake;
    const t = s.time + s.seed * 30;
    const breathe = Math.sin(t * 1.5);
    // How this one likes to lie: curved to one side or the other
    const curve = (s.seed * 7.3 - Math.floor(s.seed * 7.3) - 0.5) * still;
    const a = (s.stride / STRIDE + s.seed) * TAU;
    const cast = rearUp(s, 0.18, 0.55);
    // Wrung out over the time a hand needs to close, not in one blink
    const since = s.sinceAttack - Math.max(0.04, s.contactAt);
    const empty = since < 0 ? 0 : since < 0.4 ? smooth(since / 0.4) : 1 - smooth((since - 0.4) / 1.3);

    // Waves run along the belly, one to each step of the legs: shoulders, waist, sac and tail rise one after the other
    ripple(a, 0.3, s.move);
    const { y: y0, z: z0, tilt: r0 } = at;
    ripple(a, -0.02, s.move);
    const { y: y1, z: z1, tilt: r1 } = at;
    ripple(a, -0.36, s.move);
    const { y: y2, z: z2, tilt: r2 } = at;
    ripple(a, -0.72, s.move);
    const { y: y3, z: z3, tilt: r3 } = at;
    p.body.y = 0.03 * s.move + y0 * 0.8 + breathe * 0.004 * awake + cast * 0.1;
    p.body.z = z0 * 0.8;
    p.body.rx = r0 * 0.4 - cast * 0.52;
    p.body.ry = Math.sin(a) * 0.05 * s.move;
    p.mid.y = y1 - y0 * 0.8 - cast * 0.04;
    p.mid.z = z1 - z0 * 0.8;
    p.mid.rx = r1 * 0.6 - r0 * 0.4 + cast * 0.3;
    p.mid.ry = -Math.sin(a - 0.8) * 0.08 * s.move - s.turn * 0.05 + curve * 0.3;
    p.mid.sx = 1 - y1 * 1.2 + breathe * 0.008;
    p.rear.y = y2 - y1;
    p.rear.z = z2 - z1;
    p.rear.rx = r2 * 0.6 - r1 * 0.6 + cast * 0.22;
    p.rear.ry = -Math.sin(a - 1.6) * 0.08 * s.move - s.turn * 0.07 + curve * 0.35;
    p.tail.y = y3 * 0.7 - y2 + 0.05 * s.move;
    p.tail.z = (z3 - z2) * 0.7;
    p.tail.ry = -Math.sin(a - 2.6) * 0.18 * s.move - s.turn * 0.1 + Math.sin(t * 0.9) * 0.14 * still;
    p.tail.rx = r3 * 0.5 - r2 * 0.6 + Math.sin(t * 1.1) * 0.05 * still - cast * 0.35 + 0.2 * s.move;

    // The sac beats like a heart, sloshes after every swell, and wrings itself out into a spell
    const heart = t * 1.05;
    const beat = Math.exp(-((heart - Math.floor(heart)) * 9)) + 0.6 * Math.exp(-(((heart + 0.78) - Math.floor(heart + 0.78)) * 9));
    const fill = 1 + beat * 0.045 * awake + cast * 0.1 * (1 - empty) - empty * 0.24;
    // Heavy liquid: it lags behind every wave of the body
    const slosh = Math.sin(a + (-0.36 / STRIDE) * TAU - 1.1) * s.move;
    p.sac.sx = fill * (1 + slosh * 0.05); p.sac.sz = fill * (1 + slosh * 0.02); p.sac.sy = fill * (1 - slosh * 0.07);
    p.sac.rz = Math.sin(a - 2.2) * 0.05 * s.move;
    p.sac.rx = -Math.cos(a - 3.1) * 0.04 * s.move;
    p.core.sx = p.core.sy = p.core.sz = 0.82 + empty * 0.2;
    // A blister swells up on its skin, and bursts
    const c = t * 0.31;
    const rise = c - Math.floor(c);
    const blister = (rise < 0.8 ? 0.05 + 1.05 * smooth(rise / 0.8) + Math.sin(rise * 60) * 0.05 * rise : Math.max(0.03, 1.35 - (rise - 0.8) * 22)) * (1 - empty * 0.95);
    p.bubble.sx = p.bubble.sy = p.bubble.sz = Math.max(0.03, blister);

    const gill = Math.max(0, breathe) * 0.035 * awake + cast * 0.24;
    p.plateA.rx = gill + y0 * 0.8; p.plateB.rx = gill * 0.9 + y1 * 0.8;

    // It looks for a scent: the head sinks and swings while one feeler after the other dabs at the ground
    const search = nowAndThen(t, 7.5, 0.55) * still;
    p.head.rx = breathe * 0.025 * awake + (Math.cos(a + 1.9) * 0.07 - 0.09) * s.move - r0 * 0.3 + search * 0.16 - cast * 0.1;
    p.head.ry = Math.sin(t * 0.62) * 0.2 * still + Math.sin(t * 2.2) * 0.12 * search - p.body.ry * 1.6;
    p.head.rz = Math.sin(t * 1.7) * 0.06 * search;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1;
      const root = i ? p.feelR : p.feelL;
      const tip = i ? p.smellR : p.smellL;
      const dab = Math.max(0, Math.sin(t * 1.9 + i * Math.PI)) * search;
      const sniff = Math.sin(t * 17 + i) * 0.05 * dab;
      root.rx = Math.sin(t * 1.3 + i * 2.1) * 0.14 + dab * 0.75 + 0.1 * s.move + Math.cos(a + 1.3 - i * 0.7) * 0.12 * s.move - cast * 0.35;
      root.rz = -side * (cast * 0.7 + 0.08 * Math.sin(t * 0.9 + i * 1.3) - dab * 0.25);
      root.ry = Math.sin(t * 0.8 + i * 2.6) * 0.16 + side * s.move * -0.1 - s.turn * 0.06;
      tip.rx = Math.sin(t * 1.9 + 1 + i * 2.2) * 0.26 + dab * 0.55 + sniff + Math.cos(a + 0.5 - i * 0.7) * 0.18 * s.move - cast * 0.7;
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
      footing([LEG_OUT * side, 0, z], s, STRIDE, offset, STANCE, 0.1, TURN_RADIUS);
      crawlOn(leg, side);
      leg.rz = step.up * 1.6 * side;
      // Front legs leave the ground with the body, and paw at the air
      const hang = cast * Math.max(0, z + 0.12);
      leg.y += hang * 0.75 - 1.1 * smooth(s.alt);
      leg.rx = Math.sin(t * 14 + i * 1.9) * hang * 0.6;
    }
    burrow(p, p.body, s.alt, s.time, 0.62);
    if (s.alt > 0) {
      // Feelers and beard fold away below, and the ground heaves as the body worms along under it
      const under = smooth(s.alt);
      // The sac is drawn in, or it would shine out of the hole
      p.sac.sx *= 1 - 0.45 * under; p.sac.sz *= 1 - 0.45 * under; p.sac.sy *= 1 - 0.55 * under;
      p.core.sx = p.core.sy = p.core.sz = p.core.sx * (1 - 0.7 * under);
      p.bubble.sx = p.bubble.sy = p.bubble.sz = Math.max(0.03, p.bubble.sx * (1 - under));
      p.feelL.rx = lerp(p.feelL.rx, 1.5, under); p.feelR.rx = lerp(p.feelR.rx, 1.5, under);
      p.smellL.rx = lerp(p.smellL.rx, 0.9, under); p.smellR.rx = lerp(p.smellR.rx, 0.9, under);
      p.beardL.rx = lerp(p.beardL.rx, 0.4, under); p.beardR.rx = lerp(p.beardR.rx, 0.4, under);
      // The tail hooks point down, or they would comb the ground behind the mound
      p.tail.rx = lerp(p.tail.rx, -0.75, under); p.rear.rx = lerp(p.rear.rx, -0.12, under);
      // and the ribs around the sac are pulled down below its edge
      p.rear.y -= 0.32 * under;
      p.mound.sy *= 1 + (Math.sin(a) * 0.22 + 0.2) * s.move + breathe * 0.05;
      p.mound.sz *= 1 + Math.cos(a) * 0.09 * s.move;
      p.mound.rx = Math.sin(a - 0.8) * 0.05 * s.move * under;
    }
    if (s.death > 0) {
      const d = 1 - (1 - Math.min(1, s.death * 2.4)) ** 2;
      const burst = Math.sin(Math.min(1, s.death * 4) * Math.PI);
      // The legs give way at once, the sac bursts, and the slug rolls onto its side, belly and limp legs to the light
      const way = s.seed < 0.5 ? 1 : -1;
      p.body.y = -0.14 * d; p.body.rx = -0.16 * burst + 0.03 * d; p.body.rz = way * 1.25 * d; p.body.sy = 1 - 0.3 * d; p.body.sx = 1 - 0.28 * d;
      p.mid.rx = 0.1 * burst; p.rear.ry += 0.25 * d; p.tail.ry = 0.5 * d; p.tail.rx = -0.4 * burst + 0.12 * d;
      const flat = 1 + burst * 0.22;
      p.sac.sx = flat - 0.42 * d; p.sac.sz = flat - 0.36 * d; p.sac.sy = flat - 0.93 * d;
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
