import { block, clamp01, cylinder, kick, lathe, ModelBuilder, S, sphere, stepCycle, tint, type Model, type Vec3 } from '../../kit';
import { beam, bolts, DARK, dome, fuse, hull, MECH, PALE, rod, stage } from './parts';

const RED = tint(S.lightRed, 0xff1a10, { glow: 1.5 });
const LEGS = 6;
/** Yaw of each leg around the body; none points straight ahead. */
const yawOf = (i: number): number => ((i + 0.5) / LEGS) * Math.PI * 2;
const HIP = 0.15;
const KNEE: readonly [number, number] = [0.31, 0.36];
const TIP: readonly [number, number] = [0.47, 0];

/** Crawling mine: a squat armoured drum with a red sensor eye, carried on six stiletto legs. Sinks until only its cap shows. */
export function widowMine(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.24, 0])
    .part('cap', [0, 0.34, 0], 'body')
    .part('petals', [0, 0.34, 0], 'body');
  for (let i = 0; i < LEGS; i++) {
    const a = yawOf(i);
    b.part(`hip${i}`, [Math.sin(a) * HIP, 0.23, Math.cos(a) * HIP], 'body')
      .part(`shin${i}`, [Math.sin(a) * KNEE[0], KNEE[1], Math.cos(a) * KNEE[0]], `hip${i}`);
  }

  // Drum: warhead belly, ribbed waist, armoured shoulders split into plates
  b.add('body', lathe([[0, 0.08], [0.06, 0.09], [0.13, 0.14], [0.15, 0.19], [0.15, 0.25], [0.12, 0.27], [0, 0.27]], 18, true), DARK);
  b.add('body', cylinder(0.05, 0.035, 0.05, 10), S.hazard, { at: [0, 0.075, 0] });
  b.add('body', lathe([[0.15, 0.2], [0.172, 0.205], [0.172, 0.235], [0.15, 0.24]], 18, true), MECH);
  const wedge = hull([[0.075, 0.255], [0.185, 0.225], [0.205, 0.245], [0.17, 0.305], [0.1, 0.345], [0.075, 0.345]], 0.17, { bevel: 0.012, front: 1.25, top: 0.72 });
  const stripe = hull([[0.105, 0.342], [0.172, 0.302], [0.178, 0.31], [0.11, 0.352]], 0.035, { bevel: 0.003 });
  b.add('body', fuse(Array.from({ length: LEGS }, (_, i) => [wedge, { rot: [0, (i / LEGS) * Math.PI * 2, 0] as Vec3 }])), S.armor);
  b.add('body', fuse([0, 2, 4].map((i) => [stripe, { rot: [0, (i / LEGS) * Math.PI * 2, 0] as Vec3 }])), S.hazard);
  b.add('body', fuse([1, 3, 5].map((i) => [stripe, { rot: [0, (i / LEGS) * Math.PI * 2, 0] as Vec3 }])), PALE);
  for (let i = 0; i < LEGS; i++) {
    const a = (i / LEGS) * Math.PI * 2;
    b.add('body', block(0.045, 0.018, 0.014, { bevel: 0.004 }), RED, { at: [Math.sin(a) * 0.178, 0.22, Math.cos(a) * 0.178], rot: [0, a, 0] });
  }

  // Launch cap: collar, dome and the big sensor lens
  b.add('cap', cylinder(0.085, 0.1, 0.045, 16, 0.01), MECH, { at: [0, 0.355, 0] });
  b.add('cap', dome(0.075, 0.055, 16, 0.008), DARK, { at: [0, 0.375, 0] });
  b.add('cap', sphere(0.045, 14), RED, { at: [0, 0.412, 0], scale: [1, 0.72, 1] });
  b.add('cap', fuse([0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    return [beam([Math.sin(a) * 0.09, 0.365, Math.cos(a) * 0.09], [Math.sin(a) * 0.035, 0.45, Math.cos(a) * 0.035], 0.018, 0.018, { bevel: 0.004 })] as const;
  })), PALE);
  b.add('cap', bolts(Array.from({ length: 8 }, (_, i) => [Math.sin(i * 0.785) * 0.09, 0.38, Math.cos(i * 0.785) * 0.09] as Vec3), 0.008), DARK);
  // Dirt-breaking petals fan out around the cap once dug in
  b.add('petals', fuse(Array.from({ length: LEGS }, (_, i) => [
    hull([[0.1, 0.325], [0.2, 0.3], [0.215, 0.31], [0.16, 0.355], [0.1, 0.36]], 0.075, { bevel: 0.006, front: 0.5 }), { rot: [0, yawOf(i), 0] as Vec3 },
  ])), S.hull);

  // Stiletto legs
  for (let i = 0; i < LEGS; i++) {
    const a = yawOf(i);
    const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    const place = { rot: [0, a, 0] as Vec3 };
    b.add(`hip${i}`, sphere(0.035, 8), MECH, { at: at(HIP, 0.23) });
    b.add(`hip${i}`, beam(at(HIP, 0.235), at(KNEE[0], KNEE[1]), 0.042, 0.046, { bevel: 0.012, taper: [0.75, 1] }), DARK);
    b.add(`hip${i}`, hull([[0.19, 0.29], [0.29, 0.372], [0.35, 0.385], [0.33, 0.41], [0.27, 0.4], [0.18, 0.325]], 0.062, { bevel: 0.008, front: 0.75 }), S.armor, place);
    b.add(`hip${i}`, rod(at(0.17, 0.205), at(0.285, 0.31), 0.009, 6), PALE);
    b.add(`shin${i}`, cylinder(0.028, 0.028, 0.06, 10, 0.005).rotateZ(Math.PI / 2), MECH, { at: at(KNEE[0], KNEE[1]), rot: [0, a, 0] });
    b.add(`shin${i}`, hull([[0.3, 0.385], [0.345, 0.365], [0.42, 0.18], [0.475, 0.0], [0.465, 0], [0.375, 0.15], [0.29, 0.33]], 0.042, { bevel: 0.007, front: 0.45 }), PALE, place);
    b.add(`shin${i}`, hull([[0.335, 0.36], [0.355, 0.36], [0.42, 0.2], [0.4, 0.2]], 0.03, { bevel: 0.004 }), S.armorDark, place);
  }

  // Per-leg constants: tangent of forward motion resolved into swing and reach
  const sinA = Array.from({ length: LEGS }, (_, i) => Math.sin(yawOf(i)));
  const cosA = Array.from({ length: LEGS }, (_, i) => Math.cos(yawOf(i)));

  return b.build({ height: 0.48, radius: 0.45, muzzles: [{ part: 'cap', at: [0, 0.46, 0] }] }, (p, s) => {
    const dig = clamp01(s.alt);
    const sink = stage(dig, 0.25, 1);
    const tuck = stage(dig, 0, 0.6);
    const shot = kick(s.sinceAttack, 0.5);
    const phase = s.stride * 1.7 + s.seed;
    const breathe = Math.sin(s.time * 2.2 + s.seed * 9) * 0.006 * (1 - s.move) * (1 - dig);
    // Shuffles from side to side as it drills down, then lies with the cap proud of the soil
    p.body.y = Math.sin(phase * Math.PI * 4) * 0.012 * s.move + breathe - 0.315 * sink - shot * 0.02;
    p.body.ry = Math.sin(dig * 40) * 0.12 * Math.sin(dig * Math.PI);
    p.body.rz = Math.sin(phase * Math.PI * 2) * 0.03 * s.move;
    p.cap.y = shot * 0.07 + 0.02 * sink + (s.combat > 0.5 ? Math.sin(s.time * 40) * 0.002 : 0);
    p.cap.ry = s.time * (0.35 + s.combat * 5) * (1 - s.move);
    // Sensor breathes slowly when buried, so an attentive player can spot it
    const pulse = 1 + 0.05 * Math.sin(s.time * 3 + s.seed * 6);
    p.cap.sx = p.cap.sz = pulse;
    const bloom = stage(dig, 0.7, 1);
    p.petals.sx = p.petals.sz = 0.72 + 0.75 * bloom;
    p.petals.y = 0.004 * bloom;

    // Once below the surface the folded legs would only poke back out, so they are dropped
    const legScale = Math.max(0.0001, 1 - stage(dig, 0.6, 0.9));
    for (let i = 0; i < LEGS; i++) {
      const c = stepCycle(phase + (i % 2) * 0.5, 0.55);
      const hip = p[HIPS[i]];
      const shin = p[SHINS[i]];
      hip.sx = hip.sy = hip.sz = legScale;
      const step = c.swing * 0.16 * s.move;
      // Rotation about the leg's own tangent axis, written as YXZ angles for a leg at yaw a
      const lift = -c.lift * 0.4 * s.move - tuck * 0.95;
      const curl = c.lift * 0.35 * s.move + tuck * 2.25;
      hip.ry = -step * sinA[i] * 2.1;
      hip.rx = lift * cosA[i] - step * cosA[i] * 0.9;
      hip.rz = -lift * sinA[i];
      shin.rx = curl * cosA[i] * 1 - step * cosA[i] * 0.4;
      shin.rz = -curl * sinA[i];
      if (s.death > 0) {
        const t = clamp01(s.death * 3 - i * 0.12);
        hip.rx = -0.5 * t * cosA[i];
        hip.rz = 0.5 * t * sinA[i];
        shin.rx = 0.9 * t * cosA[i];
        shin.rz = -0.9 * t * sinA[i];
      }
    }
    if (s.death > 0) {
      const t = clamp01(s.death * 2.4);
      p.body.y = Math.sin(t * Math.PI) * 0.1 - 0.1 * t;
      p.body.rz = 0.3 * t;
      p.cap.y = 0.05 * t;
      p.cap.rx = 0.5 * t;
    }
  });
}

const HIPS = Array.from({ length: LEGS }, (_, i) => `hip${i}`);
const SHINS = Array.from({ length: LEGS }, (_, i) => `shin${i}`);
