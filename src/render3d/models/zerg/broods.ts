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

/** Hatchling skin in the owner's colour, darker shell down the middle and pale horns: a crescent that opens to the rear. */
const HATCH: Surface = { color: 0xc48a7c, metal: 0, rough: 0.46, team: 0.93, detail: Detail.Flesh };
const HATCH_DARK: Surface = { color: 0x5c3030, metal: 0, rough: 0.5, team: 0.85, detail: Detail.Flesh };
const HATCH_SPOT: Surface = { color: 0xe8b8a4, metal: 0, rough: 0.36, team: 0.75, glow: 0.1, detail: Detail.Membrane };
const HATCH_SHELL = tint(S.chitin, 0x3a2822);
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
const BROOD_STRIDE = 1.04;
/** Share of a bound that each leg stands; for the rest of it the brood is in the air. */
const BROOD_STANCE = 0.3;

/** Hatchling fighter flung by Brood Lords: a horned mantle over a round maw, on two long stabbing legs. */
export function broodling(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.14, 0]).part('head', [0, 0.13, 0.08], 'body').part('tail', [0, 0.17, -0.13], 'body');

  const torso = blendAll(0.05, ellipsoid(0, 0.135, 0.03, 0.082, 0.056, 0.1), ellipsoid(0, 0.15, -0.09, 0.05, 0.045, 0.08));
  b.addSculpt('body', sculpt(displace(torso, (_x, y, z) => Math.max(0, Math.sin(z * 110)) * 0.007 * clamp01((0.15 - y) * 30)), {
    min: [-0.11, 0.06, -0.19], max: [0.11, 0.22, 0.15], cell: 0.0185, paint: (x, y, z) => mix(BELLY, HATCH, (y - 0.105 + noise3(x * 30, y * 30, z * 30) * 0.01) * 26),
  }));

  // Mantle: one broad plate whose corners sweep back into horns, with cords of muscle running out to them
  const cord = (u: number, v: number): number => Math.max(0, Math.sin((v + Math.abs(u) * 0.35) * 15)) * clamp01(Math.abs(u) * 5 - 0.5) * clamp01(3 - Math.abs(u) * 3.2);
  const mantle = (u: number, v: number): Vec3 => {
    const a = Math.abs(u);
    const front = 0.135 - 0.17 * a ** 1.7;
    const length = 0.2 * (1 - 0.72 * a ** 1.6);
    return [
      u * (0.208 + 0.012 * v) * (1 - 0.06 * v), 0.196 + 0.03 * (1 - a * a) + 0.018 * Math.sin(v * Math.PI) - 0.052 * a ** 2.4 - 0.012 * v
        + 0.012 * Math.exp(-((u * 7) ** 2)) + 0.009 * cord(u, v) + noise3(u * 7, v * 4, 4) * 0.005, front - length * v,
    ];
  };
  b.addSculpt('body', plateOver(mantle, {
    grid: [22, 9], thickness: 0.016, rim: mix(HATCH_SHELL, RIM, 0.5), under: HATCH_DARK,
    paint: (u, v) => mix(mix(mix(HATCH_DARK, HATCH, 0.45 + cord(u, v) * 0.7 + noise3(u * 9, v * 5, 2) * 0.25), HATCH_SHELL, (Math.abs(u) - 0.8) * 3), HATCH_SPOT, (0.07 - v) * 5),
  }));
  for (const m of [1, -1]) {
    b.addSculpt('body', tube([[0.155 * m, 0.172, 0.0], [0.224 * m, 0.164, -0.045], [0.272 * m, 0.16, -0.12], [0.262 * m, 0.168, -0.215]], [0.03, 0.03, 0.021, 0.001],
      (t) => mix(HATCH_SHELL, FANG, t * 2.5 - 0.6), { segments: 7, steps: 7, flat: { axis: [0, 1, 0], amount: 0.65 } }));
    b.addSculpt('body', thorn([[0.226 * m, 0.17, -0.05], [0.256 * m, 0.19, -0.065], [0.282 * m, 0.2, -0.1]], 0.01, SHELL, FANG, 5));
  }
  // Swollen pores along the leading edge
  for (const [u, v, r] of [[0.3, 0.3, 0.024], [0.5, 0.42, 0.018], [0.34, 0.68, 0.014]] as const) {
    const p = mantle(u, v);
    // Low swellings in the skin, not pearls lying on it
    b.addSculpt('body', blob({ at: [p[0], p[1] - r * 0.32, p[2]], radii: [r * 1.2, r * 0.62, r * 1.5], grid: [9, 5], relief: (x, _y, z) => noise3(x * 1.7 + u * 20, z * 1.7, 3) * r * 0.16, paint: (_x, y) => mix(HATCH, HATCH_SPOT, (y - 0.5) * 3) }), {}, { mirror: true });
  }
  // Bare brown segments down the back, each under the one before
  for (let i = 2; i >= 0; i--) {
    const w = 0.062 - i * 0.011;
    const z = 0.055 - i * 0.062;
    const y = 0.222 - i * 0.008;
    b.addSculpt('body', plateOver((u, v) => [
      Math.sin(u * 1.25) * w * (0.8 + 0.25 * v), y + 0.026 * (Math.cos(u * 1.25) - 0.6) + 0.014 * v + 0.008 * Math.exp(-((u * 4) ** 2)), z - v * 0.085 - 0.028 * (1 - Math.abs(u)) * v * v,
    ], { grid: [8, 3], thickness: 0.011, rim: SHELL, under: SHELL_DARK, paint: (_u, v) => mix(HATCH_SHELL, SHELL_DARK, 0.85 - v * 1.3) }));
    b.addSculpt('body', thorn([[0, y + 0.018, z - 0.075], [0, y + 0.048, z - 0.095], [0, y + 0.062, z - 0.13]], 0.011, SHELL, FANG, 5));
  }
  // Raised, thorned tail
  b.addSculpt('tail', tube([[0, 0.165, -0.1], [0, 0.18, -0.17], [0, 0.235, -0.24], [0, 0.315, -0.29]], [0.046, 0.038, 0.022, 0.001],
    (t) => mix(mix(HATCH, SHELL, t * 4 - 0.4), FANG, t * 3 - 2), { segments: 9, steps: 9 }));
  for (const [y, z, r, up] of [[0.198, -0.165, 0.034, 1], [0.24, -0.222, 0.024, 1], [0.165, -0.205, 0.024, -1]] as const) {
    b.addSculpt('tail', thorn([[r * 0.7, y, z], [r * 1.5, y + 0.018 * up, z - 0.012], [r * 2.1, y + 0.03 * up, z - 0.032]], 0.009, SHELL, FANG, 5), {}, { mirror: true });
  }

  // Round lamprey maw below the mantle
  b.addSculpt('head', blob({ at: [0, 0.134, 0.115], radii: [0.062, 0.055, 0.06], grid: [16, 9], axis: 'z', relief: (x, y, z) => Math.sin(Math.atan2(y, x) * 9) * 0.003 - smooth(z * 8 - 6.2) * 0.03,
    paint: (_x, y, z) => mix(mix(BELLY, HATCH, y * 1.5 + 0.5), GUM, z * 8 - 5.6) }));
  b.addSculpt('head', lip((t) => [Math.sin(t * Math.PI * 2) * 0.037, 0.132 + Math.cos(t * Math.PI * 2) * 0.033, 0.163], 14, 0.0095, mix(HATCH, BELLY, 0.5), 5));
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
    b.addSculpt(arm, tube([at(-0.052, -0.022), at(-0.02, 0.0), at(0.03, 0.02), at(0.07, 0.034)], [0.004, 0.027, 0.029, 0.017], (t) => mix(HATCH, SHELL_DARK, t * 3 - 1.6), { segments: 7, steps: 5 }));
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
    b.addSculpt(upper, tube([at(-0.015, -0.005), at(0.04, 0.03), at(LEG_KNEE[0], LEG_KNEE[1])], [0.02, 0.021, 0.012], (t) => mix(HATCH_DARK, SHELL, t * 2.4 - 0.6), { segments: 6, steps: 5 }));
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
    // It breathes fast, and now and then it hops round on the spot
    const q = t * 0.42;
    const hopTurn = Math.floor(q);
    const u = Math.min(1, (q - hopTurn) * 7);
    const fidget = Math.sin(hopTurn * 12.9) > 0.15 ? still * (1 - s.combat) : 0;
    const hop = Math.sin(u * Math.PI) * fidget;
    const before = Math.sin(Math.floor(hopTurn - 1) * 7.3);
    const facing = (before + (Math.sin(hopTurn * 7.3) - before) * smooth(u)) * 0.3 * still * (1 - s.combat);

    // One bound per cycle: nose up as the hind legs shove, down onto the blades
    p.body.y = (0.035 + Math.sin(beat - 0.9) * 0.05) * going + hop * 0.05 + rear * 0.035 + hit * 0.012 + Math.sin(t * 5) * 0.004;
    p.body.rx = Math.sin(beat + 0.6) * 0.26 * going - rear * 0.5 + hit * 0.2 - hop * 0.12;
    p.body.z = -rear * 0.035 + hit * 0.05;
    p.body.rz = Math.sin(beat * 0.5) * 0.06 * going - s.turn * 0.03 * going;
    p.body.ry = facing;
    p.head.rx = -p.body.rx * 0.7 + rear * 0.15 + hit * 0.12 + Math.sin(t * 1.7) * 0.05;
    p.head.ry = Math.sin(t * 1.3) * 0.2 * still * (1 - s.combat);
    p.head.z = hit * 0.045;
    // The maw flares before it clamps on
    const gape = Math.sin(t * 6) * 0.03 + rear * 0.22 - hit * 0.12;
    p.head.sx = p.head.sy = 1 + gape * 0.7;
    p.head.sz = 1 + gape * 0.4 + hit * 0.12;
    p.tail.rx = -Math.sin(beat - 0.7) * 0.3 * going + rear * 0.45 - hit * 0.3 + Math.sin(t * 2.3) * 0.08 - hop * 0.2;
    p.tail.ry = Math.sin(t * 2.6) * 0.12 - Math.max(-0.4, Math.min(0.4, s.turn * 0.1));

    holdBody(p.body, BROOD_PIVOT);
    const armed = Math.min(1, rear + hit);
    for (const [arm, blade, offset, limb] of BROOD_ARMS) {
      stepTo(limb, s, BROOD_STRIDE, offset, BROOD_STANCE, going, 0.11);
      const { side } = limb;
      // Drawn up beside the head, then both driven into the prey
      const x = step.x + (side * 0.2 - step.x) * rear + (side * 0.055 - step.x) * hit;
      const y = Math.max(step.y, hop * 0.06) * (1 - armed) + 0.25 * rear + 0.13 * hit;
      const z = step.z + (0.13 - step.z) * rear + (0.36 - step.z) * hit;
      plant(p[arm], p[blade], limb, x, y, z);
    }
    for (const [upper, lower, offset, limb] of BROOD_LEGS) {
      stepTo(limb, s, BROOD_STRIDE, offset, BROOD_STANCE, going, 0.09);
      plant(p[upper], p[lower], limb, step.x, Math.max(step.y, hop * 0.042), step.z);
    }
    if (s.death > 0) {
      // The legs give at once, the shock rolls it onto its back, a last kick, then the legs fall open
      const k = smooth(s.death * 3.4);
      const curl = smooth((s.death - 0.3) * 2.6);
      const twitch = Math.sin(s.death * 46) * 0.22 * (1 - s.death);
      p.body.rz = 2.95 * k; p.body.ry = 0.5 * k; p.body.rx = 0.12 * k;
      p.body.sy = 1 - 0.3 * curl;
      p.body.y = 0.075 * Math.sin(k * Math.PI) - 0.035 * smooth(s.death * 12) * (1 - k) - 0.012 * k; p.body.z = 0;
      p.tail.rx = 0.5 * k;
      for (const [arm, blade, , limb] of BROOD_ARMS) { p[arm].rx *= 1 - k; p[arm].ry *= 1 - k; p[blade].rx *= 1 - k; p[blade].ry *= 1 - k; p[arm].rz = limb.side * (0.2 * k + 0.35 * curl + twitch); p[blade].rz = limb.side * (0.55 * curl - 0.4 * k * (1 - curl)); }
      for (const [upper, lower, , limb] of BROOD_LEGS) { p[upper].rx *= 1 - k; p[upper].ry *= 1 - k; p[lower].rx *= 1 - k; p[lower].ry *= 1 - k; p[upper].rz = limb.side * (0.2 * k + 0.3 * curl - twitch); p[lower].rz = limb.side * (0.5 * curl - 0.5 * k * (1 - curl)); }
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
  ['hindL', 'hindFootL', 0.05, limbOf(1, LOCUST_PIVOT, [0.085, 0.15, -0.14], LOCUST_KNEE, LOCUST_TIP, [0.225, 0, -0.2])],
  ['hindR', 'hindFootR', 0.55, limbOf(-1, LOCUST_PIVOT, [-0.085, 0.15, -0.14], LOCUST_KNEE, LOCUST_TIP, [-0.225, 0, -0.2])],
];
const LOCUST_STRIDE = 0.66;

/** The cell it hatched in, still on its back: the same pink as the nest of the Swarm Host. */
const CELL_AT: Vec3 = [0, 0.27, -0.1];
const CELL_SIZE: Vec3 = [0.13, 0.11, 0.147];
const EGG: Surface = { color: 0xa02456, metal: 0, rough: 0.18, glow: 0.12, detail: Detail.Membrane };
const EGG_LIT: Surface = { color: 0xff74ac, metal: 0, rough: 0.12, glow: 0.6, detail: Detail.Membrane };
const EGG_DEEP: Surface = { color: 0x420c22, metal: 0, rough: 0.26, glow: 0.02, detail: Detail.Membrane };
/** Shield and cup are the owner's; a pale base keeps the colour bright. */
const GUARD = tint(S.chitinTeam, 0xdc9c90, { team: 0.94, rough: 0.5 });
const GUARD_DEEP = tint(S.chitinTeam, 0x5e3038, { team: 0.8, rough: 0.55 });
const GUARD_RIM = tint(S.chitin, 0x3a2424, { rough: 0.5 });

/** Swarm Host spawn: a firefly of a spitter, a glowing brood cell on legs behind a round shield. Unfolds wings to swoop at its prey. */
export function locust(): Model {
  const b = new ModelBuilder();
  b.part('body', LOCUST_PIVOT)
    .part('head', [0, 0.17, 0.14], 'body')
    .part('jaw', [0, 0.145, 0.19], 'head')
    .part('egg', [0, 0.2, -0.1], 'body')
    .part('wingL', [0.1, 0.27, 0.02], 'body')
    .part('wingR', [-0.1, 0.27, 0.02], 'body');

  b.addSculpt('body', sculpt(blendAll(0.05, ellipsoid(0, 0.17, 0.05, 0.095, 0.08, 0.12), ellipsoid(0, 0.165, -0.12, 0.105, 0.075, 0.15), limb([0, 0.17, 0.12], [0, 0.18, 0.19], 0.05, 0.042)), {
    min: [-0.14, 0.06, -0.31], max: [0.14, 0.28, 0.26], cell: 0.031, paint: (_x, y, z) => mix(BELLY, MUSCLE_DARK, (y - 0.12) * 20 + Math.sin(z * 90) * 0.35),
  }));

  // The cell: a taut glowing drop with something dark curled up inside
  b.addSculpt('egg', blob({
    at: CELL_AT, radii: CELL_SIZE, grid: [22, 14], relief: (x, y, z) => noise3(x * 4, y * 4, z * 4) * 0.007,
    paint: (x, y, z) => {
      const curl = Math.hypot(x - 0.25 * Math.sin(z * 3 + 0.6), z * 0.55 + 0.1);
      const grub = y > 0.2 && Math.abs(curl - 0.42) < 0.13 ? 0.32 : 0;
      return mix(mix(EGG_DEEP, EGG, y * 1.6 + 0.35 - grub * 1.6 + noise3(x * 3, y * 3 + 4, z * 3) * 0.5), EGG_LIT, 0.95 - Math.hypot(x - 0.3, y - 0.85, z + 0.15) * 1.8 - grub * 1.6 + noise3(x * 5, y * 5, z * 5) * 0.3);
    },
  }));
  // Six petals hold it, as the walls of a honeycomb hold a cell
  for (let i = 0; i < 6; i++) {
    const at = (i / 6) * Math.PI * 2 + Math.PI / 6;
    b.addSculpt('body', plateOver((u, v) => {
      const a = at + u * 0.5 * (1 - 0.75 * v ** 1.6);
      const low = 1.95 - v * 0.88;
      const lift = 1.1 + 0.07 * v + 0.05 * (1 - u * u);
      return [CELL_AT[0] + Math.sin(a) * Math.sin(low) * CELL_SIZE[0] * lift, CELL_AT[1] + Math.cos(low) * CELL_SIZE[1] * lift, CELL_AT[2] + Math.cos(a) * Math.sin(low) * CELL_SIZE[2] * lift];
    }, { grid: [6, 4], thickness: 0.014, rim: GUARD_RIM, under: SHELL_DARK, paint: (u, v) => mix(mix(GUARD_DEEP, GUARD, v * 1.6 + 0.2 - Math.abs(u) * 0.3), GUARD_RIM, (v - 0.9) * 5) }));
  }

  // Round shield over neck and shoulders, stepped like a shell that has grown
  b.addSculpt('body', plateOver((u, v) => {
    const a = u * 1.62;
    const out = 1 - v * 0.96;
    const notch = 1 - 0.1 * Math.max(0, Math.cos(a * 5)) ** 3 * (1 - v) ** 2;
    return [Math.sin(a) * 0.205 * out * notch, 0.345 - 0.115 * out ** 2 + lamella(out, 3) * 0.012 + (0.016 * Math.exp(-((a * 4.5) ** 2)) + 0.009 * Math.max(0, Math.cos(a * 5)) ** 2) * out, 0.075 + Math.cos(a) * 0.185 * out * notch];
  }, { grid: [28, 10], thickness: 0.016, rim: GUARD_RIM, under: SHELL_DARK, paint: (u, v) => mix(mix(GUARD, GUARD_DEEP, (v - 0.72) * 3 + Math.max(0, -Math.cos(u * 8.1)) * 0.45 - 0.05 + (1 - lamella(1 - v, 3)) * 0.35 + noise3(u * 7, v * 5, 4) * 0.4), GUARD_RIM, (0.1 - v) * 8) }));

  // Beaked skull that looks out from under the shield
  b.addSculpt('head', sculpt(blendAll(0.03, ellipsoid(0, 0.178, 0.205, 0.052, 0.045, 0.075), ellipsoid(0, 0.165, 0.29, 0.03, 0.025, 0.06), mirrorX(limb([0.04, 0.165, 0.2], [0.026, 0.155, 0.29], 0.02, 0.012))), {
    min: [-0.08, 0.11, 0.11], max: [0.08, 0.25, 0.37], cell: 0.0185, paint: (_x, y, z) => mix(mix(GUM, SHELL_DARK, (y - 0.148) * 60), EGG_DEEP, (z - 0.24) * 5),
  }));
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
    b.addSculpt(claw, tube([v(0.2, 0.222, 0.108), v(0.252, 0.2, 0.15), v(0.262, 0.15, 0.23), v(0.215, 0.11, 0.31), v(0.135, 0.09, 0.345)], [0.024, 0.034, 0.034, 0.021, 0.001],
      (t) => mix(mix(SHELL_DARK, SCYTHE_ROOT, t * 3), SCYTHE, t * 2.4 - 1.05 + Math.sin(t * 34) * 0.12), { segments: 10, steps: 14, flat, relief: (t, a) => 1 + 0.13 * Math.exp(-(((Math.cos(a) + 0.2) * 3) ** 2)) + 0.03 * Math.sin(t * 40) * (1 - t) }));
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
  const ribs: ReadonlyArray<Vec3> = [[0.27, 0.1, 0.06], [0.33, 0.08, -0.06], [0.28, 0.05, -0.17]];
  const root: Vec3 = [0.1, 0.27, 0.02];
  const sail = (s: number, v: number): Vec3 => {
    const f = v * (ribs.length - 1);
    const i = Math.min(ribs.length - 2, Math.floor(f));
    const k = f - i;
    // Torn edge: the skin hangs back between the ribs
    const reach = s * (1 - Math.sin(k * Math.PI) * (0.2 + 0.09 * i) * s * s);
    const at = (n: 0 | 1 | 2): number => root[n] + (ribs[i][n] + (ribs[i + 1][n] - ribs[i][n]) * k) * reach;
    return [at(0), at(1) + Math.sin(s * Math.PI) * 0.03 - Math.sin(k * Math.PI) * 0.014 * s, at(2) + s * s * 0.0];
  };
  const skinDark = tint(S.membrane, 0x7c2c4c, { team: 0.45 });
  const skinLit = tint(S.membrane, 0xffa6c8, { team: 0.3, glow: 0.2 });
  const skin = membrane(sail, 5, 8, (s, v) => mix(skinDark, skinLit, Math.abs(Math.sin(v * 2 * Math.PI)) * 0.9 + s * 0.4 - 0.2), 0.006);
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
    // No two stand turned quite alike
    p.body.ry = Math.cos(beat) * 0.07 * walk + (s.seed * 9.1 - Math.floor(s.seed * 9.1) - 0.5) * 0.5 * still * (1 - s.combat);
    // Gulps, then snaps the skull forward as the spit leaves
    p.head.rx = -draw * 0.35 + spit * 0.1 + Math.sin(t * 2.6) * 0.06 - 0.12 * fly;
    p.head.z = -draw * 0.035 + spit * 0.06;
    p.head.ry = Math.sin(t * 1.7) * 0.25 * still * (1 - s.combat);
    p.jaw.rx = 0.06 + Math.max(0, Math.sin(t * 2.1)) * 0.1 + draw * 0.12 + spit * 0.5;
    // The cell throbs, swells as it gulps and wrings itself out into every shot
    const throb = Math.max(0, Math.sin(t * 3.1)) ** 3 * 0.05;
    p.egg.sx = 1 + throb + draw * 0.12 - spit * 0.12; p.egg.sz = p.egg.sx; p.egg.sy = 1 + throb + draw * 0.1 - spit * 0.26;
    // At rest the wings lie along the flanks; now and then it fans itself with them, and every shot makes them clap
    const fan = Math.max(0, Math.sin(t * 0.8)) ** 8 * (1 - fly) * (1 - s.combat);
    const clap = spit * 0.35 + fan * (0.4 + Math.sin(t * 21) * 0.2);
    const open = 0.45 + 0.55 * fly;
    p.wingL.sx = p.wingR.sx = p.wingL.sy = p.wingR.sy = p.wingL.sz = p.wingR.sz = open;
    p.wingL.rz = -0.55 * (1 - fly) + clap + (flap * 0.42 + 0.05) * fly; p.wingR.rz = -p.wingL.rz;
    p.wingL.ry = 0.95 * (1 - fly) - flap * 0.1 * fly; p.wingR.ry = -p.wingL.ry;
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
      const k = 1 - (1 - Math.min(1, s.death * 2.2)) ** 2;
      const way = s.seed < 0.5 ? 1 : -1;
      // Drops on its belly, the cell runs out, wings and legs fall flat
      p.body.y = -0.1 * k; p.body.sy = 1 - 0.5 * k; p.body.rx = 0.05 * k; p.body.rz = way * 0.3 * k; p.body.ry += way * 0.4 * k; p.body.z = 0;
      p.head.rx = 0.25 * k; p.head.ry = -way * 0.5 * k; p.head.z = 0; p.jaw.rx = 0.4 * k;
      const burst = Math.sin(Math.min(1, s.death * 5) * Math.PI);
      p.egg.sx = p.egg.sz = 1 + 0.12 * burst - 0.45 * k; p.egg.sy = 1 - 0.94 * k;
      p.wingL.sx = p.wingL.sy = p.wingL.sz = p.wingR.sx = p.wingR.sy = p.wingR.sz = 0.45 + 0.4 * k;
      p.wingL.ry = 0.5 * k; p.wingR.ry = -0.9 * k; p.wingL.rz = -0.25 * k; p.wingR.rz = 0.2 * k;
      for (const [arm, claw, , side] of LOCUST_ARMS) { p[arm].rz = side * 0.6 * k; p[claw].ry = -side * 0.7 * k; }
      for (const [upper, lower, , limb] of LOCUST_LEGS) { p[upper].rx *= 1 - k; p[upper].ry *= 1 - k; p[lower].rx *= 1 - k; p[lower].ry *= 1 - k; p[upper].rz = limb.side * 0.6 * k; p[lower].rz = -limb.side * 0.9 * k; }
    }
  });
}
