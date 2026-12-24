import {
  blendAll, blow, clamp01, coil, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, recoil, S, sculpt, smooth, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, mix, tube } from './anatomy';
import { blob, holdBody, lamella, limbOf, lip, plant, plateOver, step, stepTo, thorn, type Limb } from './acidKit';
import { membrane } from './flyerKit';

/** Short-lived spawn of larger hosts: the Broodling of the Brood Lord and the Locust of the Swarm Host. */

const SHELL = tint(S.chitin, 0x62482f);
const SHELL_DARK = tint(S.chitin, 0x2f2218);
const RIM = tint(S.chitin, 0xb0925e, { rough: 0.42 });
const TEAM_SHELL = tint(S.chitinTeam, 0x8a6680);
/** Bare muscle in the colour of the brood. */
const MUSCLE: Surface = { color: 0x9c6c94, metal: 0, rough: 0.4, team: 0.85, detail: Detail.Flesh };
const MUSCLE_DARK: Surface = { color: 0x3a2030, metal: 0, rough: 0.45, team: 0.5, detail: Detail.Flesh };
const BELLY = tint(S.fleshPale, 0x8f6a52);
const GUM = tint(S.fleshDark, 0x35100f, { rough: 0.22 });
const FANG = tint(BONE, 0xddd2b4);
const SCYTHE = tint(BONE, 0xc3c3a8);
const SCYTHE_ROOT = tint(BONE, 0x5d5238);
/** Taut, wet warts, lighter than the muscle they sit in. */
const WART: Surface = { color: 0xc08cb0, metal: 0, rough: 0.34, team: 0.75, glow: 0.3, detail: Detail.Membrane };
const SPORE: Surface = { color: 0xc8f050, metal: 0, rough: 0.2, glow: 1.2, detail: Detail.Light };

const BROOD_PIVOT: Vec3 = [0, 0.14, 0];
const ARM_KNEE = [0.125, 0.045] as const;
const ARM_TIP = [0.185, -0.138] as const;
const LEG_KNEE = [0.085, 0.045] as const;
const LEG_TIP = [0.125, -0.13] as const;
/** Bounds along: the blades land one just after the other, then the four hind legs shove. */
const BROOD_ARMS: ReadonlyArray<readonly [string, string, number, Limb]> = [
  ['armL', 'bladeL', 0.0, limbOf(1, BROOD_PIVOT, [0.08, 0.14, 0.05], ARM_KNEE, ARM_TIP, [0.215, 0, 0.17])],
  ['armR', 'bladeR', 0.12, limbOf(-1, BROOD_PIVOT, [-0.08, 0.14, 0.05], ARM_KNEE, ARM_TIP, [-0.215, 0, 0.17])],
];
const BROOD_LEGS: ReadonlyArray<readonly [string, string, number, Limb]> = [
  ['midL', 'midFootL', 0.52, limbOf(1, BROOD_PIVOT, [0.055, 0.13, -0.03], LEG_KNEE, LEG_TIP, [0.175, 0, -0.03])],
  ['midR', 'midFootR', 0.6, limbOf(-1, BROOD_PIVOT, [-0.055, 0.13, -0.03], LEG_KNEE, LEG_TIP, [-0.175, 0, -0.03])],
  ['hindL', 'hindFootL', 0.42, limbOf(1, BROOD_PIVOT, [0.05, 0.13, -0.095], LEG_KNEE, LEG_TIP, [0.15, 0, -0.17])],
  ['hindR', 'hindFootR', 0.5, limbOf(-1, BROOD_PIVOT, [-0.05, 0.13, -0.095], LEG_KNEE, LEG_TIP, [-0.15, 0, -0.17])],
];
const BROOD_STRIDE = 0.62;

/** Hatchling fighter flung by Brood Lords: a horned mantle over a round maw, on two long stabbing legs. */
export function broodling(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.14, 0]).part('head', [0, 0.13, 0.08], 'body').part('tail', [0, 0.17, -0.13], 'body');

  const torso = blendAll(0.05, ellipsoid(0, 0.135, 0.03, 0.082, 0.056, 0.1), ellipsoid(0, 0.15, -0.09, 0.05, 0.045, 0.08));
  b.addSculpt('body', sculpt(displace(torso, (_x, y, z) => Math.max(0, Math.sin(z * 110)) * 0.007 * clamp01((0.15 - y) * 30)), {
    min: [-0.11, 0.06, -0.19], max: [0.11, 0.22, 0.15], cell: 0.0185, paint: (x, y, z) => mix(BELLY, MUSCLE, (y - 0.105 + noise3(x * 30, y * 30, z * 30) * 0.01) * 26),
  }));

  // Mantle: one broad plate whose corners sweep back into horns, with cords of muscle running out to them
  const cord = (u: number, v: number): number => Math.max(0, Math.sin((v + Math.abs(u) * 0.35) * 15)) * clamp01(Math.abs(u) * 5 - 0.5) * clamp01(3 - Math.abs(u) * 3.2);
  const mantle = (u: number, v: number): Vec3 => {
    const a = Math.abs(u);
    const front = 0.135 - 0.15 * a ** 1.7;
    const length = 0.2 * (1 - 0.72 * a ** 1.6);
    return [
      u * (0.19 + 0.012 * v) * (1 - 0.06 * v), 0.196 + 0.03 * (1 - a * a) + 0.018 * Math.sin(v * Math.PI) - 0.052 * a ** 2.4 - 0.012 * v
        + 0.012 * Math.exp(-((u * 7) ** 2)) + 0.009 * cord(u, v) + noise3(u * 7, v * 4, 4) * 0.005, front - length * v,
    ];
  };
  b.addSculpt('body', plateOver(mantle, {
    grid: [22, 9], thickness: 0.016, rim: mix(TEAM_SHELL, RIM, 0.8), under: MUSCLE_DARK,
    paint: (u, v) => mix(mix(mix(MUSCLE_DARK, MUSCLE, 0.45 + cord(u, v) * 0.7 + noise3(u * 9, v * 5, 2) * 0.25), SHELL, (Math.abs(u) - 0.62) * 2.2), RIM, (0.09 - v) * 7),
  }));
  for (const m of [1, -1]) {
    b.addSculpt('body', tube([[0.15 * m, 0.17, -0.0], [0.196 * m, 0.152, -0.04], [0.226 * m, 0.13, -0.09], [0.225 * m, 0.095, -0.15]], [0.025, 0.021, 0.014, 0.001],
      (t) => mix(SHELL, FANG, t * 2.4 - 0.8), { segments: 7, steps: 7, flat: { axis: [0, 1, 0], amount: 0.65 } }));
    b.addSculpt('body', thorn([[0.2 * m, 0.155, -0.05], [0.222 * m, 0.17, -0.07], [0.236 * m, 0.178, -0.1]], 0.009, SHELL, FANG, 5));
  }
  // Swollen pores along the leading edge
  for (const [u, v, r] of [[0.17, 0.22, 0.02], [0.36, 0.26, 0.026], [0.55, 0.36, 0.019], [0.3, 0.58, 0.015], [0.5, 0.68, 0.011]] as const) {
    const p = mantle(u, v);
    // Low swellings in the skin, not pearls lying on it
    b.addSculpt('body', blob({ at: [p[0], p[1] - r * 0.32, p[2]], radii: [r * 1.2, r * 0.62, r * 1.5], grid: [12, 7], relief: (x, _y, z) => noise3(x * 1.7 + u * 20, z * 1.7, 3) * r * 0.16, paint: (_x, y) => mix(tint(WART, 0x5a3350, { glow: 0 }), WART, (y - 0.62) * 3.4) }), {}, { mirror: true });
  }
  // Bare brown segments down the back, each under the one before
  for (let i = 2; i >= 0; i--) {
    const w = 0.062 - i * 0.011;
    const z = 0.055 - i * 0.062;
    const y = 0.222 - i * 0.008;
    b.addSculpt('body', plateOver((u, v) => [
      Math.sin(u * 1.25) * w * (0.8 + 0.25 * v), y + 0.026 * (Math.cos(u * 1.25) - 0.6) + 0.014 * v + 0.008 * Math.exp(-((u * 4) ** 2)), z - v * 0.085 - 0.028 * (1 - Math.abs(u)) * v * v,
    ], { grid: [8, 3], thickness: 0.011, rim: RIM, under: SHELL_DARK, paint: (u, v) => mix(mix(SHELL, RIM, Math.abs(u) * 0.3 + v * 0.2 - 0.1), SHELL_DARK, 0.85 - v * 1.3 - Math.abs(u) * 0.2) }));
    b.addSculpt('body', thorn([[0, y + 0.018, z - 0.075], [0, y + 0.048, z - 0.095], [0, y + 0.062, z - 0.13]], 0.011, SHELL, FANG, 5));
  }
  // Raised, thorned tail
  b.addSculpt('tail', tube([[0, 0.165, -0.1], [0, 0.18, -0.17], [0, 0.235, -0.24], [0, 0.315, -0.29]], [0.046, 0.038, 0.022, 0.001],
    (t) => mix(mix(MUSCLE, SHELL, t * 4 - 0.4), FANG, t * 3 - 2), { segments: 9, steps: 9 }));
  for (const [y, z, r, up] of [[0.198, -0.165, 0.034, 1], [0.24, -0.222, 0.024, 1], [0.165, -0.205, 0.024, -1]] as const) {
    b.addSculpt('tail', thorn([[r * 0.7, y, z], [r * 1.5, y + 0.018 * up, z - 0.012], [r * 2.1, y + 0.03 * up, z - 0.032]], 0.009, SHELL, FANG, 5), {}, { mirror: true });
  }

  // Round lamprey maw below the mantle
  b.addSculpt('head', blob({ at: [0, 0.134, 0.115], radii: [0.062, 0.055, 0.06], grid: [16, 9], axis: 'z', relief: (x, y, z) => Math.sin(Math.atan2(y, x) * 9) * 0.003 - smooth(z * 8 - 6.2) * 0.03,
    paint: (_x, y, z) => mix(mix(BELLY, MUSCLE, y * 1.5 + 0.5), GUM, z * 8 - 5.6) }));
  b.addSculpt('head', lip((t) => [Math.sin(t * Math.PI * 2) * 0.037, 0.132 + Math.cos(t * Math.PI * 2) * 0.033, 0.163], 14, 0.0095, mix(MUSCLE, BELLY, 0.5), 5));
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2;
    const x = Math.sin(a);
    const y = Math.cos(a);
    b.addSculpt('head', thorn([[x * 0.033, 0.132 + y * 0.03, 0.162], [x * 0.022, 0.132 + y * 0.02, 0.172], [x * 0.011, 0.132 + y * 0.01, 0.167]], 0.0065, FANG, FANG, 4, 2));
  }
  for (const [x, y, z, r] of [[0.027, 0.176, 0.14, 0.01], [0.042, 0.166, 0.134, 0.0085], [0.052, 0.15, 0.126, 0.007]] as const) {
    b.addSculpt('head', blob({ at: [x, y, z], radii: [r * 0.75, r * 0.62, r * 1.15], grid: [7, 5], paint: tint(S.eyeRed, 0xff5a18, { glow: 1.5 }) }), {}, { mirror: true });
    // Lid of shell pulled down over it
    b.addSculpt('head', thorn([[x * 0.86, y + r * 0.85, z - 0.018], [x * 1.1, y + r * 0.75, z + 0.001], [x * 1.1, y + r * 0.2, z + 0.014]], r * 0.75, SHELL_DARK, SHELL, 5), {}, { mirror: true });
  }
  b.addSculpt('head', tube([[0.05, 0.11, 0.115], [0.082, 0.098, 0.15], [0.062, 0.085, 0.2]], [0.015, 0.013, 0.0008], (t) => mix(SHELL, FANG, t * 2.4 - 0.7), { segments: 6, steps: 5 }), {}, { mirror: true });

  // Limbs are modelled pointing straight out; `plant` puts them where they belong
  for (const [arm, blade, , limb] of BROOD_ARMS) {
    const at = (out: number, up: number, z = 0): Vec3 => [limb.hip[0] + out * limb.side, limb.hip[1] + BROOD_PIVOT[1] + up, limb.hip[2] + z];
    b.part(arm, at(0, 0), 'body').part(blade, at(ARM_KNEE[0], ARM_KNEE[1]), arm);
    b.addSculpt(arm, tube([at(-0.052, -0.022), at(-0.02, 0.0), at(0.03, 0.02), at(0.07, 0.034)], [0.004, 0.027, 0.029, 0.017], (t) => mix(MUSCLE, SHELL_DARK, t * 3 - 1.6), { segments: 7, steps: 5 }));
    b.addSculpt(arm, tube([at(0.055, 0.03), at(0.095, 0.045), at(ARM_KNEE[0] + 0.004, ARM_KNEE[1])], [0.018, 0.025, 0.018], (t) => mix(SHELL_DARK, SHELL, t * 3), { segments: 7, steps: 4 }));
    // Heavy cuff, then the blade it stands and kills with
    b.addSculpt(blade, tube([at(0.116, 0.054), at(0.152, 0.028), at(0.176, -0.032)], [0.022, 0.034, 0.023], (t) => mix(mix(SHELL_DARK, SHELL, t * 4), RIM, t * 3 - 2.1), { segments: 8, steps: 5, flat: { axis: [0, 0, 1], amount: 0.72 } }));
    b.addSculpt(blade, tube([at(0.166, -0.008), at(0.196, -0.07), at(ARM_TIP[0], ARM_TIP[1])], [0.021, 0.025, 0.001], (t) => mix(SCYTHE_ROOT, FANG, t * 2.4 - 0.4), { segments: 7, steps: 6, flat: { axis: [0, 0, 1], amount: 0.5 } }));
    b.addSculpt(blade, thorn([at(0.128, 0.056), at(0.15, 0.08), at(0.15, 0.112)], 0.012, SHELL, FANG, 5));
    b.addSculpt(blade, thorn([at(0.196, -0.02), at(0.218, -0.026), at(0.234, -0.05)], 0.008, SHELL, FANG, 4));
  }
  for (const [upper, lower, , limb] of BROOD_LEGS) {
    const at = (out: number, up: number, z = 0): Vec3 => [limb.hip[0] + out * limb.side, limb.hip[1] + BROOD_PIVOT[1] + up, limb.hip[2] + z];
    b.part(upper, at(0, 0), 'body').part(lower, at(LEG_KNEE[0], LEG_KNEE[1]), upper);
    b.addSculpt(upper, tube([at(-0.015, -0.005), at(0.04, 0.03), at(LEG_KNEE[0], LEG_KNEE[1])], [0.02, 0.021, 0.012], (t) => mix(MUSCLE_DARK, SHELL, t * 2.4 - 0.6), { segments: 6, steps: 5 }));
    b.addSculpt(lower, tube([at(LEG_KNEE[0] - 0.012, LEG_KNEE[1] + 0.008), at(LEG_KNEE[0] + 0.022, LEG_KNEE[1] - 0.02), at(LEG_KNEE[0] + 0.04, -0.05), at(LEG_TIP[0], LEG_TIP[1])], [0.013, 0.02, 0.013, 0.001], (t) => mix(SHELL, FANG, t * 2.6 - 1.1), { segments: 6, steps: 7 }));
    b.addSculpt(lower, thorn([at(LEG_KNEE[0], LEG_KNEE[1] + 0.006), at(LEG_KNEE[0] + 0.012, LEG_KNEE[1] + 0.024), at(LEG_KNEE[0] + 0.008, LEG_KNEE[1] + 0.044)], 0.009, SHELL, FANG, 4));
  }

  return b.build({ height: 0.31, radius: 0.25, strikeReach: 0.36 }, (p, s) => {
    const t = s.time + s.seed * 20;
    const going = smooth(s.move * 4);
    const beat = (s.stride / BROOD_STRIDE + s.seed) * Math.PI * 2;
    const still = 1 - s.move;
    const rear = coil(s, 0.16);
    const hit = blow(s, 0.2);
    // It cannot keep still: short hops on the spot, some of them half a turn off
    const q = t * 1.1;
    const hopTurn = Math.floor(q);
    const u = Math.min(1, (q - hopTurn) * 3.2);
    const fidget = Math.sin(hopTurn * 12.9) > 0.15 ? still * (1 - s.combat) : 0;
    const hop = Math.sin(u * Math.PI) * fidget;
    const before = Math.sin(Math.floor(hopTurn - 1) * 7.3);
    const facing = (before + (Math.sin(hopTurn * 7.3) - before) * smooth(u)) * 0.3 * still * (1 - s.combat);

    // One bound per cycle: nose up as the hind legs shove, down onto the blades
    p.body.y = (0.03 + Math.sin(beat - 0.9) * 0.036) * going + hop * 0.05 + rear * 0.035 + hit * 0.012 + Math.sin(t * 9) * 0.002;
    p.body.rx = Math.sin(beat + 0.6) * 0.2 * going - rear * 0.5 + hit * 0.2 - hop * 0.12;
    p.body.z = -rear * 0.035 + hit * 0.05;
    p.body.rz = Math.sin(beat * 0.5) * 0.06 * going - s.turn * 0.03 * going;
    p.body.ry = facing;
    p.head.rx = -p.body.rx * 0.7 + rear * 0.15 + hit * 0.12 + Math.sin(t * 3.4) * 0.06;
    p.head.ry = Math.sin(t * 2.9) * 0.22 * still * (1 - s.combat);
    p.head.z = hit * 0.045;
    // The maw flares before it clamps on
    const gape = Math.sin(t * 6) * 0.03 + rear * 0.22 - hit * 0.12;
    p.head.sx = p.head.sy = 1 + gape * 0.7;
    p.head.sz = 1 + gape * 0.4 + hit * 0.12;
    p.tail.rx = -Math.sin(beat - 0.7) * 0.3 * going + rear * 0.45 - hit * 0.3 + Math.sin(t * 2.3) * 0.08 - hop * 0.2;
    p.tail.ry = Math.sin(t * 5.2) * 0.14 - Math.max(-0.4, Math.min(0.4, s.turn * 0.1));

    holdBody(p.body, BROOD_PIVOT);
    const armed = Math.min(1, rear + hit);
    for (const [arm, blade, offset, limb] of BROOD_ARMS) {
      stepTo(limb, s, BROOD_STRIDE, offset, 0.4, going, 0.085);
      const { side } = limb;
      // Drawn up beside the head, then both driven into the prey
      const x = step.x + (side * 0.2 - step.x) * rear + (side * 0.055 - step.x) * hit;
      const y = Math.max(step.y, hop * 0.06) * (1 - armed) + 0.25 * rear + 0.13 * hit;
      const z = step.z + (0.13 - step.z) * rear + (0.36 - step.z) * hit;
      plant(p[arm], p[blade], limb, x, y, z);
    }
    for (const [upper, lower, offset, limb] of BROOD_LEGS) {
      stepTo(limb, s, BROOD_STRIDE, offset, 0.4, going, 0.07);
      plant(p[upper], p[lower], limb, step.x, Math.max(step.y, hop * 0.042), step.z);
    }
    if (s.death > 0) {
      // Flips on its back, legs still kicking, then curling
      const k = smooth(s.death * 2.6);
      const curl = smooth((s.death - 0.3) * 1.8);
      const twitch = Math.sin(s.death * 46) * 0.22 * (1 - s.death);
      p.body.rz = 2.95 * k; p.body.ry = 0.5 * k; p.body.rx = 0.12 * k;
      p.body.y = 0.17 * Math.sin(k * Math.PI) + 0.012 * k; p.body.z = 0;
      p.tail.rx = 0.5 * k;
      for (const [arm, blade, , limb] of BROOD_ARMS) { p[arm].rx *= 1 - k; p[arm].ry *= 1 - k; p[blade].rx *= 1 - k; p[blade].ry *= 1 - k; p[arm].rz = limb.side * (0.5 * k + twitch); p[blade].rz = -limb.side * (0.4 * k + 1.1 * curl); }
      for (const [upper, lower, , limb] of BROOD_LEGS) { p[upper].rx *= 1 - k; p[upper].ry *= 1 - k; p[lower].rx *= 1 - k; p[lower].ry *= 1 - k; p[upper].rz = limb.side * (0.55 * k - twitch); p[lower].rz = -limb.side * 1.2 * curl; }
    }
  });
}

const LOCUST_ARMS = [['armL', 'clawL', 0, 1], ['armR', 'clawR', 0.5, -1]] as const;
const LOCUST_PIVOT: Vec3 = [0, 0.18, 0];
const LOCUST_KNEE = [0.115, 0.045] as const;
const LOCUST_TIP = [0.165, -0.148] as const;
const LOCUST_LEGS: ReadonlyArray<readonly [string, string, number, Limb]> = [
  ['midL', 'midFootL', 0.5, limbOf(1, LOCUST_PIVOT, [0.085, 0.145, 0.0], LOCUST_KNEE, LOCUST_TIP, [0.245, 0, 0.05])],
  ['midR', 'midFootR', 0, limbOf(-1, LOCUST_PIVOT, [-0.085, 0.145, 0.0], LOCUST_KNEE, LOCUST_TIP, [-0.245, 0, 0.05])],
  ['hindL', 'hindFootL', 0.05, limbOf(1, LOCUST_PIVOT, [0.085, 0.15, -0.14], LOCUST_KNEE, LOCUST_TIP, [0.225, 0, -0.23])],
  ['hindR', 'hindFootR', 0.55, limbOf(-1, LOCUST_PIVOT, [-0.085, 0.15, -0.14], LOCUST_KNEE, LOCUST_TIP, [-0.225, 0, -0.23])],
];
const LOCUST_STRIDE = 0.5;

/** Point on the humped back: `a` from the crown (radians, + = right), `t` from neck to rump, raised by `lift`. */
function hump(a: number, t: number, lift = 0): Vec3 {
  const e = Math.sin(Math.PI * clamp01(0.06 + t * 0.9) ** 0.92) ** 0.62;
  const w = 0.15 * e + lift;
  const h = (0.125 + 0.075 * Math.sin(clamp01(t * 1.15) * Math.PI)) * e + lift;
  return [w * Math.sin(a), 0.165 + 0.03 * t + h * Math.cos(a), 0.16 - 0.43 * t - 0.055 * Math.cos(a) - lift * (t - 0.4)];
}

/** Swarm Host spawn: a hunched, plated spitter behind two sickle arms. Unfolds wings to swoop at its prey. */
export function locust(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.18, 0])
    .part('head', [0, 0.17, 0.14], 'body')
    .part('jaw', [0, 0.145, 0.19], 'head')
    .part('caseL', [0.06, 0.32, 0.03], 'body')
    .part('caseR', [-0.06, 0.32, 0.03], 'body')
    .part('wingL', [0.045, 0.34, -0.02], 'body')
    .part('wingR', [-0.045, 0.34, -0.02], 'body');

  // Muscle of the back, striped like a drawn bellows; most of the mesh goes to the crown, where it shows
  const fold = (u: number): number => Math.sign(u) * Math.abs(u) ** 1.7 * 2.5;
  b.addSculpt('body', plateOver((u, v) => {
    const a = fold(u);
    return hump(a, v, (Math.cos(a * 21) * 0.5 + 0.5) * 0.007 * Math.min(1, v * 5, (1 - v) * 5));
  }, { grid: [42, 9], thickness: 0.01, rim: MUSCLE_DARK, under: MUSCLE_DARK, openFront: true, paint: (u, v) => {
    const a = fold(u);
    if (Math.abs(a) > 1.75) return mix(MUSCLE_DARK, BELLY, (Math.abs(a) - 1.75) * 4);
    return mix(MUSCLE_DARK, MUSCLE, Math.cos(a * 21) * 0.6 + 0.7 - v * 0.15);
  } }));
  b.addSculpt('body', sculpt(blendAll(0.05, ellipsoid(0, 0.16, 0.05, 0.085, 0.07, 0.12), ellipsoid(0, 0.17, -0.12, 0.1, 0.07, 0.14), limb([0, 0.17, 0.12], [0, 0.18, 0.19], 0.05, 0.042)), {
    min: [-0.14, 0.07, -0.3], max: [0.14, 0.27, 0.26], cell: 0.031, paint: (_x, y, z) => mix(BELLY, MUSCLE, (y - 0.13) * 20 + Math.sin(z * 90) * 0.3),
  }));

  // Overlapping petals of shell in two rows a side; the lower ones are the wing cases
  const petal = (part: string, a0: number, a1: number, t0: number, length: number, lift: number, point: number, mirror: string | true): void => {
    b.addSculpt(part, plateOver((u, v) => {
      // The rear edge runs out in a point with a notch on either side
      const across = 1 - Math.abs(u) ** 1.7 - 0.09 * Math.max(0, Math.sin(Math.abs(u) * 9.5 - 1.6)) * v;
      const t = t0 + length * v * (1 - point + point * across);
      const narrow = 1 - 0.18 * v * v;
      const a = (a0 + a1) / 2 + ((a1 - a0) / 2) * u * narrow;
      // Stepped growth and a raised keel break up the light on it
      const keel = Math.exp(-((u * 4.5) ** 2)) * 0.011 * Math.sin(Math.min(1, v * 1.4) * Math.PI * 0.5);
      return hump(a, t, 0.006 + lift * v + 0.012 * across * (0.5 + 0.5 * v) + keel + lamella(v + 0.12 * Math.abs(u), 3) * 0.007 * (1 - v ** 4) + noise3(u * 2.5 + a0 * 9, v * 2.5, t0 * 11) * 0.004);
    }, {
      grid: [10, 8], thickness: 0.013, rim: RIM, under: SHELL_DARK,
      paint: (u, v) => mix(mix(SHELL, RIM, (v - 0.6) * 1.2 + noise3(u * 4 + a0 * 5, v * 2, t0 * 9) * 0.35), SHELL_DARK, 0.95 - v * 1.9 + Math.abs(Math.sin(u * 5)) * 0.35),
    }), {}, { mirror });
  };
  for (const [t0, length, a] of [[0.66, 0.34, 0.14], [0.36, 0.42, 0.18], [0.08, 0.38, 0.12]] as const) petal('body', a + 0.13, a + 0.95, t0, length, 0.028, 0.5, true);
  petal('body', 0.95, 2.0, 0.6, 0.4, 0.03, 0.5, true);
  petal('caseL', 0.86, 2.02, 0.3, 0.5, 0.034, 0.55, 'caseR');
  petal('caseL', 0.8, 1.9, 0.04, 0.42, 0.036, 0.5, 'caseR');
  // Collar that closes the gap behind the skull
  b.addSculpt('body', plateOver((u, v) => [Math.sin(u * 1.35) * (0.062 + 0.034 * v), 0.17 + (0.058 + 0.035 * v) * Math.cos(u * 1.35) + 0.01 * v, 0.165 - v * 0.085 - 0.03 * (1 - Math.abs(u)) * v],
    { grid: [10, 3], thickness: 0.012, rim: RIM, under: SHELL_DARK, paint: (u, v) => mix(TEAM_SHELL, SHELL, Math.abs(u) * 2.4 - 0.5 + v * 0.3) }));
  // Frill of thorns over the rump
  for (const [a, l] of [[0, 0.075], [0.42, 0.06], [0.85, 0.05], [1.3, 0.04]] as const) {
    const root = hump(a, 0.9, 0);
    const mid = hump(a, 0.93, l * 0.45);
    b.addSculpt('body', thorn([root, mid, [mid[0] * 1.1, mid[1] + l * 0.35, mid[2] - l * 0.7]], 0.017, SHELL, FANG, 6), {}, a === 0 ? {} : { mirror: true });
  }

  // Beaked skull under a long helm
  b.addSculpt('head', sculpt(blendAll(0.03, ellipsoid(0, 0.178, 0.205, 0.052, 0.045, 0.075), ellipsoid(0, 0.165, 0.29, 0.03, 0.025, 0.06), mirrorX(limb([0.04, 0.165, 0.2], [0.026, 0.155, 0.29], 0.02, 0.012))), {
    min: [-0.08, 0.11, 0.11], max: [0.08, 0.25, 0.37], cell: 0.0185, paint: (_x, y) => mix(GUM, MUSCLE, (y - 0.148) * 60),
  }));
  b.addSculpt('head', plateOver((u, v) => {
    const w = 0.02 + 0.043 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.5);
    return [Math.sin(u * 1.35) * w, 0.166 + (0.026 + 0.034 * Math.sin(v * 1.9)) * Math.cos(u * 1.35) + 0.007 * Math.sin(v * 26) * v + 0.01 * Math.exp(-((u * 3.5) ** 2)), 0.36 - v * 0.225 - 0.035 * (1 - Math.abs(u)) * v * v - 0.018 * u * u * (1 - v)];
  }, { grid: [10, 7], thickness: 0.011, rim: RIM, under: SHELL_DARK, paint: (u, v) => mix(mix(TEAM_SHELL, SHELL, Math.abs(u) * 3 - 0.9 + (0.45 - v) * 1.6), RIM, (0.2 - v) * 4) }));
  b.addSculpt('head', thorn([[0, 0.186, 0.345], [0, 0.174, 0.374], [0, 0.146, 0.384]], 0.017, RIM, SCYTHE_ROOT, 6));
  for (const [x, y, z, r] of [[0.053, 0.182, 0.255, 0.0085], [0.058, 0.176, 0.232, 0.007], [0.06, 0.168, 0.21, 0.0055]] as const) {
    b.addSculpt('head', blob({ at: [x, y, z], radii: [r * 0.6, r * 0.62, r * 1.3], grid: [7, 5], paint: SPORE }), {}, { mirror: true });
  }
  for (let i = 0; i < 4; i++) {
    const z = 0.345 - i * 0.024;
    const x = 0.019 + i * 0.0055;
    b.addSculpt('head', thorn([[x, 0.153, z], [x * 1.12, 0.141, z + 0.002], [x * 1.05, 0.13, z]], 0.0062, FANG, FANG, 4, 2), {}, { mirror: true });
  }
  b.addSculpt('jaw', tube([[0, 0.137, 0.19], [0, 0.126, 0.26], [0, 0.133, 0.345]], [0.034, 0.026, 0.004], (t) => mix(SHELL_DARK, SHELL, t * 2), { segments: 8, steps: 6, flat: { axis: [0, 1, 0], amount: 0.5 } }));

  for (const [arm, claw, , side] of LOCUST_ARMS) {
    const v = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    b.part(arm, v(0.09, 0.17, 0.09), 'body').part(claw, v(0.205, 0.215, 0.12), arm);
    b.addSculpt(arm, tube([v(0.07, 0.165, 0.08), v(0.14, 0.215, 0.09), v(0.205, 0.215, 0.12)], [0.034, 0.03, 0.02], (t) => mix(MUSCLE, SHELL, t * 2.2 - 0.7), { segments: 8, steps: 6 }));
    b.addSculpt(arm, tube([v(0.125, 0.228, 0.082), v(0.19, 0.24, 0.112), v(0.238, 0.262, 0.1)], [0.022, 0.021, 0.001], (t) => mix(SHELL, RIM, t * 2 - 0.4), { segments: 6, steps: 5 }));
    // Sickle: broad at the wrist, hooked round in front of the head
    const flat = { axis: [0.35 * side, 1, 0] as Vec3, amount: 0.34 };
    b.addSculpt(claw, tube([v(0.2, 0.222, 0.108), v(0.268, 0.19, 0.16), v(0.285, 0.13, 0.27), v(0.215, 0.07, 0.375), v(0.105, 0.045, 0.42)], [0.026, 0.042, 0.043, 0.026, 0.001],
      (t) => mix(mix(SHELL, SCYTHE_ROOT, t * 4), SCYTHE, t * 2.6 - 0.75 + Math.sin(t * 34) * 0.12), { segments: 10, steps: 14, flat, relief: (t, a) => 1 + 0.13 * Math.exp(-(((Math.cos(a) + 0.2) * 3) ** 2)) + 0.03 * Math.sin(t * 40) * (1 - t) }));
    for (const [x, y, z, l] of [[0.318, 0.15, 0.225, 0.045], [0.31, 0.112, 0.31, 0.036]] as const) {
      b.addSculpt(claw, thorn([v(x - 0.022, y, z - 0.012), v(x + l * 0.35, y + 0.006, z + l * 0.1), v(x + l * 0.7, y + 0.004, z - l * 0.65)], 0.014, SCYTHE_ROOT, SCYTHE, 5));
    }
  }
  for (const [upper, lower, , limb] of LOCUST_LEGS) {
    const at = (out: number, up: number, z = 0): Vec3 => [limb.hip[0] + out * limb.side, limb.hip[1] + LOCUST_PIVOT[1] + up, limb.hip[2] + z];
    b.part(upper, at(0, 0), 'body').part(lower, at(LOCUST_KNEE[0], LOCUST_KNEE[1]), upper);
    b.addSculpt(upper, tube([at(-0.02, -0.008), at(0.055, 0.032), at(LOCUST_KNEE[0], LOCUST_KNEE[1])], [0.034, 0.036, 0.017], (t) => mix(MUSCLE, SHELL_DARK, t * 3 - 1.7), { segments: 8, steps: 6, relief: (t) => 1 + 0.06 * Math.sin(t * 30) }));
    b.addSculpt(upper, tube([at(0.03, 0.046), at(0.085, 0.066), at(0.14, 0.088)], [0.024, 0.02, 0.001], (t) => mix(SHELL, RIM, t * 2 - 0.6), { segments: 6, steps: 4 }));
    b.addSculpt(lower, tube([at(LOCUST_KNEE[0] - 0.012, LOCUST_KNEE[1] + 0.008), at(LOCUST_KNEE[0] + 0.026, 0.02), at(0.163, -0.07), at(LOCUST_TIP[0], LOCUST_TIP[1])], [0.016, 0.026, 0.015, 0.001], (t) => mix(SHELL, FANG, t * 2.8 - 1.3), { segments: 7, steps: 8 }));
    for (const z of [1, -1]) b.addSculpt(lower, thorn([at(0.16, -0.105, z * 0.008), at(0.17, -0.125, z * 0.026), at(0.178, -0.138, z * 0.032)], 0.007, SCYTHE_ROOT, FANG, 4, 2));
  }

  // Ragged wings, modelled spread; the animator folds them under the cases
  const ribs: ReadonlyArray<Vec3> = [[0.27, 0.2, 0.015], [0.31, 0.15, -0.09], [0.27, 0.09, -0.17], [0.17, 0.04, -0.19]];
  const root: Vec3 = [0.045, 0.34, -0.02];
  const sail = (s: number, v: number): Vec3 => {
    const f = v * (ribs.length - 1);
    const i = Math.min(ribs.length - 2, Math.floor(f));
    const k = f - i;
    // Torn edge: the skin hangs back between the ribs
    const reach = s * (1 - Math.sin(k * Math.PI) * (0.2 + 0.09 * i) * s * s);
    const at = (n: 0 | 1 | 2): number => root[n] + (ribs[i][n] + (ribs[i + 1][n] - ribs[i][n]) * k) * reach;
    return [at(0), at(1) + Math.sin(s * Math.PI) * 0.03 - Math.sin(k * Math.PI) * 0.014 * s, at(2) + s * s * 0.0];
  };
  const skinDark = tint(S.membrane, 0x3b2832, { team: 0.35 });
  const skinLit = tint(S.membrane, 0xa87a96, { team: 0.6, glow: 0.12 });
  const skin = membrane(sail, 6, 9, (s, v) => mix(skinDark, skinLit, Math.abs(Math.sin(v * 3 * Math.PI)) * 0.8 + s * 0.4 - 0.25), 0.006);
  b.addSculpt('wingL', skin).addSculpt('wingR', skin, { scale: [-1, 1, 1] });
  ribs.forEach((_, i) => {
    const v = i / (ribs.length - 1);
    const tip = sail(1, v);
    const bone = tube([sail(0, v), sail(0.5, v), tip, [tip[0] + ribs[i][0] * 0.13, tip[1] + 0.004, tip[2] + ribs[i][2] * 0.16 - 0.012]], i === 0 ? [0.016, 0.012, 0.007, 0.0008] : [0.009, 0.006, 0.004, 0.0006],
      (t) => mix(SHELL_DARK, RIM, t * 1.6 - 0.3), { segments: i === 0 ? 6 : 4, steps: 6 });
    b.addSculpt('wingL', bone).addSculpt('wingR', bone, { scale: [-1, 1, 1] });
  });

  return b.build({ height: 0.45, radius: 0.34, muzzles: [{ part: 'head', at: [0, 0.145, 0.38] }] }, (p, s) => {
    const beat = (s.stride / LOCUST_STRIDE + s.seed) * Math.PI * 2;
    const t = s.time + s.seed * 20;
    const draw = coil(s, 0.12);
    const spit = recoil(s, 0.26) * s.combat;
    const still = 1 - s.move;
    // Swoops on open wings until it has something to fight, then stalks on foot
    const fly = smooth(s.move * 3 * (1 - s.combat));
    const walk = smooth(s.move * 4) * (1 - fly);
    const flap = Math.sin(t * 36);
    p.body.y = fly * (0.17 + Math.sin(t * 5.3) * 0.025) + Math.cos(beat * 2) * 0.012 * walk + Math.sin(t * 3) * 0.005 - draw * 0.012 + spit * 0.02;
    p.body.rx = 0.16 * fly - draw * 0.26 - spit * 0.05 + Math.sin(beat * 2) * 0.05 * walk;
    p.body.rz = -s.turn * 0.1 * fly + Math.sin(beat) * 0.08 * walk + Math.sin(t * 3.7) * 0.05 * fly;
    p.body.z = -draw * 0.05 + spit * 0.03;
    p.body.ry = Math.cos(beat) * 0.07 * walk;
    // Gulps, then snaps the skull forward as the spit leaves
    p.head.rx = -draw * 0.35 + spit * 0.1 + Math.sin(t * 2.6) * 0.06 - 0.12 * fly;
    p.head.z = -draw * 0.035 + spit * 0.06;
    p.head.ry = Math.sin(t * 1.7) * 0.25 * still * (1 - s.combat);
    p.jaw.rx = 0.06 + Math.max(0, Math.sin(t * 2.1)) * 0.1 + draw * 0.12 + spit * 0.5;
    // Fans itself with the cases now and then; every shot makes them clap
    const fan = Math.max(0, Math.sin(t * 0.8)) ** 8 * (1 - fly) * (1 - s.combat);
    const pump = Math.sin(t * 4) * 0.02 + draw * 0.12 + spit * 0.28 + fan * (0.3 + Math.sin(t * 21) * 0.12);
    // Cases swing up and out of the way of the wings
    p.caseL.rz = fly * 0.75 + pump; p.caseR.rz = -p.caseL.rz;
    p.caseL.ry = fly * 0.3; p.caseR.ry = -p.caseL.ry;
    const open = 0.32 + 0.68 * fly;
    p.wingL.sx = p.wingR.sx = p.wingL.sy = p.wingR.sy = p.wingL.sz = p.wingR.sz = open;
    p.wingL.rz = -0.75 * (1 - fly) + (flap * 0.4 - 0.28) * fly; p.wingR.rz = -p.wingL.rz;
    p.wingL.ry = 1.15 * (1 - fly) - flap * 0.08 * fly; p.wingR.ry = -p.wingL.ry;
    for (const [arm, claw, offset, side] of LOCUST_ARMS) {
      p[arm].rx = 0.25 * fly - draw * 0.3 - spit * 0.12 + Math.sin(beat + offset * 6.28) * 0.12 * walk;
      p[arm].ry = side * (0.18 * fly + draw * 0.3 - spit * 0.28 + Math.sin(t * 1.9 + side) * 0.05 * still);
      p[claw].ry = -side * (0.35 * fly - draw * 0.25 + Math.max(0, Math.sin(t * 1.1 + side)) ** 10 * 0.3 * still);
      p[arm].rz = side * (0.1 * s.combat + spit * 0.12);
    }
    holdBody(p.body, LOCUST_PIVOT);
    for (const [upper, lower, offset, limb] of LOCUST_LEGS) {
      stepTo(limb, s, LOCUST_STRIDE, offset, 0.55, walk, 0.06);
      // In flight the legs hang and trail
      const hang = p.body.y * fly * 1.1 + Math.sin(t * 7 + offset * 6) * 0.012 * fly;
      plant(p[upper], p[lower], limb, step.x * (1 - 0.25 * fly), step.y * (1 - fly) + hang, step.z - 0.09 * fly);
    }
    if (s.death > 0) {
      const k = smooth(s.death * 2.4);
      p.body.rz = 2.5 * k;
      p.body.y = 0.14 * Math.sin(k * Math.PI) - 0.02 * k;
      p.caseL.rz = 0.5 * k; p.caseR.rz = -0.9 * k;
      p.wingL.sx = p.wingL.sy = p.wingL.sz = p.wingR.sx = p.wingR.sy = p.wingR.sz = 0.32 + 0.5 * k;
      p.wingL.rz = 0.3 * k; p.wingR.rz = -0.9 * k;
      for (const [arm, claw, , side] of LOCUST_ARMS) { p[arm].rz = side * 0.6 * k; p[claw].ry = -side * 0.7 * k; }
      for (const [upper, lower, , limb] of LOCUST_LEGS) { p[upper].rx *= 1 - k; p[upper].ry *= 1 - k; p[lower].rx *= 1 - k; p[lower].ry *= 1 - k; p[upper].rz = limb.side * 0.6 * k; p[lower].rz = -limb.side * 0.9 * k; }
    }
  });
}
