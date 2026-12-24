import { block, clamp01, cylinder, horn, kick, lerp, ModelBuilder, S, sphere, stepCycle, tint, type Model, type Vec3 } from '../../kit';
import { barrel, beam, bolts, DARK, dome, fuse, HALF_PI, hull, legSolver, louvres, MECH, PALE, rod } from './parts';

/** Heavy powered infantry: huge rimmed pauldrons, barrel chest, sunken helmet, rifle held in both hands. */
export function marine(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.42, 0])
    .part('torso', [0, 0.48, 0], 'hips')
    .part('head', [0, 0.77, 0.04], 'torso')
    // Both arms and the rifle turn together about the shoulder line, so the hands never leave the grips
    .part('arms', [0, 0.7, 0], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`thigh${n}`, [0.1 * side, 0.42, 0], 'hips')
      .part(`shin${n}`, [0.12 * side, 0.255, 0.035], `thigh${n}`)
      .part(`foot${n}`, [0.128 * side, 0.075, -0.01], `shin${n}`);
  }

  // Pelvis: belt, codpiece and hip guards
  b.add('hips', block(0.23, 0.11, 0.17, { bevel: 0.03 }), DARK, { at: [0, 0.425, 0] });
  b.add('hips', hull([[-0.02, -0.08], [0.03, -0.08], [0.05, 0.05], [-0.02, 0.05]], 0.11, { bevel: 0.012, top: 1.4 }), S.armor, { at: [0, 0.4, 0.075] });
  b.add('hips', block(0.05, 0.12, 0.15, { bevel: 0.015, taper: [0.7, 0.85] }), S.armorDark, { at: [0.135, 0.42, 0], rot: [0, 0, 0.28] }, true);
  b.add('hips', block(0.07, 0.07, 0.05, { bevel: 0.012 }), MECH, { at: [0.06, 0.44, -0.095] }, true);

  // Chest: a wedge breastplate split down the middle, over a ribbed waist
  b.add('torso', cylinder(0.105, 0.09, 0.1, 12), S.frame, { at: [0, 0.5, 0] });
  b.add('torso', fuse([0, 1, 2].map((i) => [block(0.2 - i * 0.01, 0.018, 0.17, { bevel: 0.006 }), { at: [0, 0.475 + i * 0.027, 0.012] }])), MECH);
  b.add('torso', hull([[-0.12, 0], [0.1, 0], [0.155, 0.08], [0.14, 0.15], [0.06, 0.2], [-0.12, 0.2]], 0.31, { bevel: 0.025, top: 1.12 }), S.armor, { at: [0, 0.545, 0] });
  b.add('torso', hull([[-0.02, 0], [0.022, 0.01], [0.022, 0.08], [-0.02, 0.1]], 0.115, { bevel: 0.01, top: 0.8 }), PALE, { at: [0.082, 0.585, 0.135], rot: [-0.05, 0.16, 0] }, true);
  b.add('torso', block(0.03, 0.15, 0.04, { bevel: 0.008 }), DARK, { at: [0, 0.62, 0.142], rot: [-0.1, 0, 0] });
  b.add('torso', block(0.014, 0.05, 0.02, { bevel: 0.004 }), S.lightBlue, { at: [0, 0.625, 0.158], rot: [-0.1, 0, 0] });
  b.add('torso', bolts([[0.13, 0, 0], [0.13, 0, -0.06], [0.04, 0, -0.06]], 0.009), MECH, { at: [0, 0.747, 0] }, true);
  // Gorget: a raised collar the helmet sits inside
  b.add('torso', cylinder(0.105, 0.135, 0.07, 14, 0.016), DARK, { at: [0, 0.755, 0.01] });
  b.add('torso', hull([[-0.03, 0], [0.03, 0], [0.012, 0.085], [-0.03, 0.085]], 0.2, { bevel: 0.012, top: 0.8 }), S.armor, { at: [0, 0.735, -0.105] });
  // Power pack with canisters, radiator and exhaust stubs
  b.add('torso', block(0.23, 0.23, 0.11, { bevel: 0.028, taper: [0.85, 0.75] }), S.hull, { at: [0, 0.635, -0.165] });
  b.add('torso', louvres(0.09, 0.12, 5, 0.03), MECH, { at: [0, 0.63, -0.222], rot: [-HALF_PI, 0, 0] });
  b.add('torso', cylinder(0.042, 0.042, 0.2, 12, 0.012), PALE, { at: [0.09, 0.63, -0.215] }, true);
  b.add('torso', fuse([-0.05, 0.05].map((y) => [cylinder(0.046, 0.046, 0.018, 12, 0), { at: [0.09, 0.63 + y, -0.215] }])), S.hazard, {}, true);
  b.add('torso', cylinder(0.02, 0.028, 0.06, 8), DARK, { at: [0.09, 0.755, -0.215], rot: [-0.25, 0, 0] }, true);
  b.add('torso', block(0.06, 0.016, 0.012, { bevel: 0.004 }), S.lightWarm, { at: [0, 0.735, -0.21] });

  // Helmet: brow, wide visor, jaw and side intakes
  b.add('head', sphere(0.088, 16), S.armor, { at: [0, 0.822, 0.02], scale: [0.95, 0.98, 1.08] });
  b.add('head', hull([[-0.09, 0], [0.085, 0], [0.105, 0.02], [0.03, 0.048], [-0.07, 0.044]], 0.055, { bevel: 0.009 }), S.armorDark, { at: [0, 0.868, 0.005] });
  b.add('head', sphere(0.081, 18), DARK, { at: [0, 0.82, 0.036], scale: [0.99, 0.6, 1.04] });
  b.add('head', sphere(0.081, 18), S.visor, { at: [0, 0.824, 0.044], scale: [0.9, 0.38, 1.04] });
  b.add('head', block(0.1, 0.045, 0.06, { bevel: 0.014, taper: [1.1, 0.8] }), MECH, { at: [0, 0.768, 0.09] });
  b.add('head', cylinder(0.026, 0.026, 0.03, 8), MECH, { at: [0.088, 0.81, 0.0], rot: [0, 0, HALF_PI] }, true);

  // Pauldrons: rimmed domes with a hazard band. They stay on the torso and frame the head
  for (const side of [1, -1]) {
    b.add('torso', dome(0.128, 0.135, 16, 0.014), S.armor, { at: [0.258 * side, 0.7, 0], rot: [0, 0, -0.42 * side], scale: [0.95, 1, 1.12] });
    b.add('torso', block(0.19, 0.05, 0.05, { bevel: 0.014, taper: [0.6, 0.8] }), S.armorDark, { at: [0.29 * side, 0.822, 0], rot: [0, 0, -0.5 * side] });
    b.add('torso', block(0.045, 0.075, 0.17, { bevel: 0.012, taper: [0.7, 0.85] }), S.hazard, { at: [0.375 * side, 0.69, 0], rot: [0, 0, 0.12 * side] });
    b.add('torso', bolts([[0, 0, 0.06], [0, 0, 0], [0, 0, -0.06]], 0.011), DARK, { at: [0.4 * side, 0.7, 0], rot: [0, 0, -1.45 * side] });
    b.add('torso', sphere(0.06, 10), S.frame, { at: [0.215 * side, 0.69, 0] });
  }

  // Rifle, held across the front to the right
  const gx = -0.1;
  b.add('arms', hull([[-0.14, -0.05], [0.16, -0.045], [0.2, 0.0], [0.17, 0.05], [-0.1, 0.055], [-0.16, 0.02]], 0.068, { bevel: 0.012 }), DARK, { at: [gx, 0.555, 0.22] });
  b.add('arms', block(0.05, 0.035, 0.24, { bevel: 0.01, taper: [0.7, 0.9] }), PALE, { at: [gx, 0.622, 0.2] });
  b.add('arms', barrel(0.022, 0.29, 10, 1.6), MECH, { at: [gx, 0.565, 0.38] });
  b.add('arms', cylinder(0.014, 0.014, 0.14, 8).rotateX(HALF_PI), DARK, { at: [gx, 0.527, 0.44] });
  b.add('arms', hull([[-0.03, 0], [0.03, 0], [0.05, -0.12], [-0.005, -0.125]], 0.046, { bevel: 0.009 }), MECH, { at: [gx, 0.51, 0.27] });
  b.add('arms', block(0.075, 0.014, 0.045, { bevel: 0.004 }), S.lightBlue, { at: [gx, 0.585, 0.31] });
  b.add('arms', hull([[-0.07, -0.04], [0.02, -0.03], [0.02, 0.03], [-0.07, 0.025]], 0.05, { bevel: 0.01 }), S.armorDark, { at: [gx, 0.55, 0.065] });
  b.add('arms', horn([[-0.07, 0.52, 0.12], [0.02, 0.42, 0.1], [0.08, 0.47, -0.08]], 0.014, 0.014), S.rubber);

  // Arms: shoulder to elbow to fist, gauntlets twice as thick as the upper arm
  const arm = (shoulder: Vec3, elbow: Vec3, hand: Vec3): void => {
    b.add('arms', rod(shoulder, elbow, 0.047, 10, 0.04), S.frame);
    b.add('arms', sphere(0.05, 10), MECH, { at: elbow });
    const wrist: Vec3 = [lerp(elbow[0], hand[0], 0.8), lerp(elbow[1], hand[1], 0.8), lerp(elbow[2], hand[2], 0.8)];
    b.add('arms', beam(elbow, wrist, 0.105, 0.105, { bevel: 0.026, taper: [0.8, 0.95] }), S.hull);
    const cuff: Vec3 = [lerp(elbow[0], hand[0], 0.68), lerp(elbow[1], hand[1], 0.68), lerp(elbow[2], hand[2], 0.68)];
    b.add('arms', beam(cuff, wrist, 0.118, 0.115, { bevel: 0.012 }), S.armor);
    b.add('arms', beam(wrist, hand, 0.075, 0.08, { bevel: 0.022 }), DARK);
  };
  arm([-0.235, 0.68, 0], [-0.27, 0.545, -0.02], [-0.115, 0.525, 0.15]);
  arm([0.235, 0.68, 0], [0.265, 0.55, 0.07], [-0.055, 0.525, 0.33]);

  // Legs: narrow thigh, enormous flared greave and boot
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.add(`thigh${n}`, sphere(0.06, 10), S.frame, { at: [0.1 * side, 0.41, 0] });
    b.add(`thigh${n}`, block(0.105, 0.17, 0.125, { bevel: 0.028, taper: [1.12, 1.1] }), PALE, { at: [0.112 * side, 0.335, 0.02], rot: [-0.15, 0, 0] });
    b.add(`thigh${n}`, block(0.03, 0.12, 0.09, { bevel: 0.01 }), S.armorDark, { at: [0.168 * side, 0.345, 0.015], rot: [-0.15, 0, 0] });
    b.add(`shin${n}`, cylinder(0.045, 0.045, 0.13, 10).rotateZ(HALF_PI), DARK, { at: [0.12 * side, 0.255, 0.035] });
    b.add(`shin${n}`, hull([[-0.07, -0.13], [0.06, -0.13], [0.085, -0.06], [0.08, 0.03], [0.05, 0.075], [-0.02, 0.03], [-0.08, 0.02], [-0.1, -0.06]], 0.13, { bevel: 0.018, top: 0.84 }), S.armor, { at: [0.126 * side, 0.2, 0] });
    b.add(`shin${n}`, hull([[0, 0], [0.018, 0.01], [0.018, 0.09], [0, 0.12]], 0.07, { bevel: 0.006, top: 0.8 }), PALE, { at: [0.126 * side, 0.125, 0.075] });
    b.add(`shin${n}`, block(0.06, 0.07, 0.04, { bevel: 0.01 }), DARK, { at: [0.126 * side, 0.18, -0.092] });
    b.add(`foot${n}`, hull([[-0.1, -0.04], [0.15, -0.04], [0.155, -0.012], [0.1, 0.028], [0.04, 0.06], [-0.075, 0.055], [-0.105, 0]], 0.15, { bevel: 0.014, top: 0.78 }), S.armorDark, { at: [0.128 * side, 0.042, 0] });
    b.add(`foot${n}`, block(0.11, 0.028, 0.05, { bevel: 0.01 }), tint(S.steel, 0x9aa3ab), { at: [0.128 * side, 0.03, 0.137] });
  }

  const legL = legSolver('thighL', 'shinL', 'footL', [0.42, 0], [0.255, 0.035], [0.075, -0.01]);
  const legR = legSolver('thighR', 'shinR', 'footR', [0.42, 0], [0.255, 0.035], [0.075, -0.01]);

  return b.build({
    height: 0.95, radius: 0.34,
    muzzles: [{ part: 'arms', at: [gx, 0.565, 0.68] }],
  }, (p, s) => {
    const phase = s.stride * 0.85 + s.seed;
    const wave = phase * Math.PI * 2;
    const recoil = kick(s.sinceAttack, 0.12);
    const breathe = Math.sin(s.time * 1.8 + s.seed * 9) * (1 - s.move);
    const hipY = (Math.abs(Math.sin(wave)) * 0.035 - 0.02) * s.move - 0.014 - recoil * 0.008;
    p.hips.y = hipY;
    p.hips.rz = Math.sin(wave) * 0.05 * s.move;
    p.hips.ry = -Math.cos(wave) * 0.1 * s.move;
    const l = stepCycle(phase, 0.46);
    const r = stepCycle(phase + 0.5, 0.46);
    legL(p, l.lift * 0.1 * s.move - hipY, l.swing * 0.24 * s.move + 0.03 * s.combat, l.lift * 0.5 * s.move);
    legR(p, r.lift * 0.1 * s.move - hipY, r.swing * 0.24 * s.move - 0.04 * s.combat, r.lift * 0.5 * s.move);
    p.torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat + Math.cos(wave) * 0.16 * s.move;
    p.torso.rx = 0.14 * s.move + breathe * 0.012 - recoil * 0.06;
    p.head.rx = -0.1 * s.move + breathe * 0.02;
    p.head.ry = Math.sin(s.time * 0.55 + s.seed * 20) * 0.35 * (1 - s.combat) * (1 - s.move);
    // Low ready when relaxed, shouldered in combat
    p.arms.rx = lerp(0.3 + breathe * 0.015, -0.03, s.combat) - recoil * 0.05;
    p.arms.ry = lerp(0.12, 0, s.combat);
    p.arms.z = -recoil * 0.04;
    if (s.death > 0) {
      const fall = clamp01(s.death * 2.2);
      const t = fall * fall;
      p.hips.rx = -1.45 * t;
      p.hips.y = -0.31 * t;
      p.thighL.rx = -0.5 * fall;
      p.thighR.rx = -0.1;
      p.shinL.rx = 0.8 * fall;
      p.shinR.rx = 0.3 * fall;
      p.footL.rx = p.footR.rx = 0;
      p.arms.rx = 1.0 * fall;
      p.head.rx = -0.3 * fall;
    }
  });
}
