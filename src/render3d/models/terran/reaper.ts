import { block, clamp01, cylinder, horn, kick, lerp, ModelBuilder, S, sphere, stepCycle, tint, type Model, type Vec3 } from '../../kit';
import { barrel, beam, bolts, DARK, dome, fuse, HALF_PI, hide, hull, legSolver, louvres, MECH, PALE, rod, turned } from './parts';

const RED = tint(S.lightRed, 0xff2a1a, { glow: 1.7 });

/** Light raider: lean armour, twin tilted jet pods with swept fins, a pistol in each fist. Bounds when it moves. */
export function reaper(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.46, 0])
    .part('torso', [0, 0.5, 0], 'hips')
    .part('head', [0, 0.77, 0.03], 'torso')
    .part('flame', [0, 0.455, -0.253], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`arm${n}`, [0.17 * side, 0.71, 0], 'torso')
      .part(`gun${n}`, [0.2 * side, 0.57, 0.17], `arm${n}`)
      .part(`thigh${n}`, [0.075 * side, 0.45, 0], 'hips')
      .part(`shin${n}`, [0.095 * side, 0.27, 0.05], `thigh${n}`)
      .part(`foot${n}`, [0.105 * side, 0.075, -0.02], `shin${n}`);
  }

  b.add('hips', block(0.17, 0.09, 0.13, { bevel: 0.024 }), DARK, { at: [0, 0.455, 0] });
  b.add('hips', hull([[-0.015, -0.1], [0.02, -0.1], [0.04, 0.04], [-0.015, 0.04]], 0.08, { bevel: 0.01, top: 1.5 }), S.armor, { at: [0, 0.44, 0.06] });
  b.add('hips', hull([[-0.06, -0.1], [0.05, -0.08], [0.06, 0.03], [-0.06, 0.03]], 0.03, { bevel: 0.009 }), S.armorDark, { at: [0.1, 0.46, -0.01], rot: [0, 0, 0.35] }, true);
  b.add('hips', fuse([-0.05, 0, 0.05].map((x) => [block(0.034, 0.05, 0.035, { bevel: 0.008 }), { at: [x, 0.47, 0.075] }])), S.brass);

  // Lean chest with crossed harness
  b.add('torso', cylinder(0.075, 0.07, 0.1, 12), S.frame, { at: [0, 0.525, 0] });
  b.add('torso', hull([[-0.085, 0], [0.07, 0], [0.12, 0.07], [0.105, 0.13], [0.04, 0.17], [-0.085, 0.17]], 0.23, { bevel: 0.022, top: 1.15 }), S.armor, { at: [0, 0.565, 0] });
  b.add('torso', hull([[-0.015, 0], [0.018, 0.008], [0.018, 0.07], [-0.015, 0.08]], 0.085, { bevel: 0.008, top: 0.85 }), PALE, { at: [0.063, 0.59, 0.105], rot: [-0.05, 0.18, 0] }, true);
  b.add('torso', beam([0.1, 0.735, 0.05], [-0.07, 0.575, 0.115], 0.03, 0.02, { bevel: 0.006 }), S.rubber);
  b.add('torso', fuse([0.2, 0.42, 0.64].map((t) => [cylinder(0.014, 0.014, 0.045, 8, 0.004), { at: [0.1 - 0.17 * t, 0.75 - 0.16 * t, 0.07 + 0.065 * t] }])), S.hazard);
  b.add('torso', cylinder(0.07, 0.085, 0.05, 12, 0.01), DARK, { at: [0, 0.75, 0.01] });

  // Jet pack: yoke plus two pods, tilted out so both read from above
  b.add('torso', block(0.2, 0.16, 0.09, { bevel: 0.022, taper: [0.8, 0.7] }), S.hull, { at: [0, 0.66, -0.12] });
  b.add('torso', louvres(0.1, 0.09, 4, 0.026), DARK, { at: [0, 0.665, -0.165], rot: [-HALF_PI + 0.1, 0, 0] });
  b.add('torso', block(0.05, 0.02, 0.02, { bevel: 0.005 }), S.lightWarm, { at: [0, 0.735, -0.155] });
  for (const side of [1, -1]) {
    const place = { at: [0.13 * side, 0.67, -0.19] as Vec3, rot: [0.3, 0, 0.16 * side] as Vec3 };
    const pod = (profile: ReadonlyArray<readonly [number, number]>, segments = 14) => turned(profile, segments).rotateX(-HALF_PI);
    b.add('torso', pod([[0, -0.15], [0.05, -0.16], [0.07, -0.13], [0.078, -0.05], [0.078, 0.1], [0.066, 0.16], [0.05, 0.17], [0.044, 0.12], [0, 0.12]]), S.armor, place);
    b.add('torso', pod([[0.081, 0.06], [0.086, 0.066], [0.086, 0.094], [0.081, 0.1]]), S.hazard, place);
    b.add('torso', pod([[0.081, -0.07], [0.086, -0.064], [0.086, -0.036], [0.081, -0.03]]), PALE, place);
    b.add('torso', pod([[0.03, -0.12], [0.056, -0.15], [0.07, -0.235], [0.063, -0.24], [0.045, -0.17], [0, -0.17]]), MECH, place);
    b.add('torso', cylinder(0.043, 0.043, 0.012, 12, 0).translate(0, -0.176, 0), S.thruster, place);
    b.add('torso', hull([[0.02, 0.02], [-0.03, 0.14], [-0.14, 0.2], [-0.11, 0.06], [-0.05, -0.1], [0.02, -0.1]], 0.02, { bevel: 0.006 }).translate(0, 0, -0.06), S.armorDark, { ...place, rot: [0.3, -0.7 * side, 0.16 * side] });
    b.add('torso', horn([[0.05 * side, 0.6, -0.12], [0.1 * side, 0.52, -0.16], [0.13 * side, 0.55, -0.2]], 0.014, 0.014), S.rubber);
    b.add('flame', horn([[0.165 * side, 0.455, -0.253], [0.18 * side, 0.36, -0.285], [0.196 * side, 0.25, -0.318]], 0.044, 0.002, 10), tint(S.thruster, 0x3f9cff, { glow: 1.7 }));

    // Small layered shoulder caps
    b.add('torso', dome(0.074, 0.07, 14, 0.009), S.armor, { at: [0.185 * side, 0.715, 0], rot: [0, 0, -0.45 * side], scale: [1, 1, 1.15] });
    b.add('torso', block(0.02, 0.05, 0.1, { bevel: 0.007 }), PALE, { at: [0.253 * side, 0.7, 0], rot: [0, 0, 0.2 * side] });
  }

  // Head: crested helmet, twin red lenses, respirator
  b.add('head', sphere(0.075, 16), S.armor, { at: [0, 0.83, 0.01], scale: [0.94, 1.02, 1.1] });
  b.add('head', hull([[-0.11, 0.01], [-0.02, 0], [0.075, -0.012], [0.06, 0.012], [0, 0.04], [-0.12, 0.05]], 0.03, { bevel: 0.007 }), PALE, { at: [0, 0.89, 0] });
  b.add('head', sphere(0.07, 14), DARK, { at: [0, 0.822, 0.025], scale: [0.97, 0.7, 1.05] });
  b.add('head', cylinder(0.024, 0.028, 0.025, 12, 0.004).rotateX(HALF_PI), MECH, { at: [0.031, 0.838, 0.092], rot: [0, 0.22, 0] }, true);
  b.add('head', cylinder(0.018, 0.018, 0.012, 12, 0).rotateX(HALF_PI), RED, { at: [0.034, 0.838, 0.104], rot: [0, 0.22, 0] }, true);
  b.add('head', hull([[-0.03, -0.03], [0.035, -0.025], [0.045, 0.0], [0.02, 0.025], [-0.03, 0.02]], 0.065, { bevel: 0.01 }), MECH, { at: [0, 0.79, 0.075] });
  b.add('head', cylinder(0.018, 0.018, 0.04, 10, 0.004).rotateX(HALF_PI), DARK, { at: [0.04, 0.778, 0.085], rot: [0.3, 0.5, 0] }, true);

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const elbow: Vec3 = [0.225 * side, 0.58, -0.03];
    const hand: Vec3 = [0.2 * side, 0.57, 0.16];
    b.add(`arm${n}`, rod([0.175 * side, 0.7, 0], elbow, 0.033, 10, 0.028), S.frame);
    b.add(`arm${n}`, sphere(0.037, 10), MECH, { at: elbow });
    b.add(`arm${n}`, beam(elbow, [0.208 * side, 0.573, 0.12], 0.062, 0.064, { bevel: 0.016 }), S.armorDark);
    b.add(`arm${n}`, block(0.02, 0.05, 0.09, { bevel: 0.006 }), PALE, { at: [0.247 * side, 0.585, 0.04], rot: [0, -0.1 * side, 0] });
    b.add(`arm${n}`, block(0.045, 0.055, 0.045, { bevel: 0.013 }), DARK, { at: hand });
    // Heavy machine pistol
    b.add(`gun${n}`, hull([[-0.07, 0], [0.13, 0], [0.14, 0.03], [0.11, 0.055], [-0.05, 0.055], [-0.08, 0.03]], 0.044, { bevel: 0.008 }), MECH, { at: [0.2 * side, 0.6, 0.18] });
    b.add(`gun${n}`, barrel(0.013, 0.1, 10, 1.5), DARK, { at: [0.2 * side, 0.628, 0.31] });
    b.add(`gun${n}`, hull([[-0.02, -0.1], [0.012, -0.1], [0.025, 0.01], [-0.012, 0.01]], 0.03, { bevel: 0.006 }), DARK, { at: [0.2 * side, 0.6, 0.23] });
    b.add(`gun${n}`, block(0.02, 0.016, 0.1, { bevel: 0.004 }), S.hazard, { at: [0.2 * side, 0.66, 0.21] });
    b.add(`gun${n}`, block(0.05, 0.01, 0.03, { bevel: 0.002 }), RED, { at: [0.2 * side, 0.63, 0.26] });

    // Runner's legs
    b.add(`thigh${n}`, sphere(0.045, 10), S.frame, { at: [0.075 * side, 0.45, 0] });
    b.add(`thigh${n}`, rod([0.076 * side, 0.45, 0], [0.095 * side, 0.27, 0.05], 0.05, 10, 0.038), S.frame);
    b.add(`thigh${n}`, hull([[-0.03, -0.07], [0.025, -0.08], [0.045, 0], [0.03, 0.07], [-0.03, 0.06]], 0.075, { bevel: 0.012 }), S.armorDark, { at: [0.09 * side, 0.37, 0.045], rot: [-0.25, 0, 0] });
    b.add(`shin${n}`, hull([[0, -0.035], [0.03, -0.03], [0.045, 0.01], [0.02, 0.05], [0, 0.04]], 0.075, { bevel: 0.01 }), PALE, { at: [0.095 * side, 0.27, 0.055] });
    b.add(`shin${n}`, hull([[-0.045, -0.1], [0.035, -0.1], [0.06, 0], [0.05, 0.075], [-0.02, 0.07], [-0.075, 0.03], [-0.07, -0.05]], 0.085, { bevel: 0.013, top: 0.9 }), S.hull, { at: [0.1 * side, 0.175, 0.005] });
    b.add(`shin${n}`, bolts([[0, 0, 0.02], [0, 0, -0.03]], 0.009), DARK, { at: [0.144 * side, 0.2, 0.005], rot: [0, 0, -HALF_PI * side] });
    b.add(`foot${n}`, hull([[-0.07, -0.035], [0.12, -0.035], [0.13, -0.01], [0.06, 0.03], [0.02, 0.05], [-0.05, 0.05], [-0.08, 0]], 0.095, { bevel: 0.011, top: 0.8 }), DARK, { at: [0.105 * side, 0.037, 0] });
    b.add(`foot${n}`, block(0.075, 0.022, 0.05, { bevel: 0.008 }), MECH, { at: [0.105 * side, 0.028, 0.11] });
  }

  const legL = legSolver('thighL', 'shinL', 'footL', [0.45, 0], [0.27, 0.05], [0.075, -0.02]);
  const legR = legSolver('thighR', 'shinR', 'footR', [0.45, 0], [0.27, 0.05], [0.075, -0.02]);

  return b.build({
    height: 0.95, radius: 0.36,
    muzzles: [{ part: 'gunL', at: [0.2, 0.628, 0.41] }, { part: 'gunR', at: [-0.2, 0.628, 0.41] }],
    exhausts: [{ part: 'torso', at: [0.165, 0.455, -0.255] }, { part: 'torso', at: [-0.165, 0.455, -0.255] }],
  }, (p, s) => {
    const phase = s.stride * 0.66 + s.seed;
    const wave = phase * Math.PI * 2;
    const breathe = Math.sin(s.time * 2 + s.seed * 9) * (1 - s.move);
    const hop = Math.abs(Math.sin(wave));
    const hipY = (hop * 0.09 - 0.05) * s.move - 0.025;
    p.hips.y = hipY;
    p.hips.rz = Math.sin(wave) * 0.05 * s.move;
    const l = stepCycle(phase, 0.38);
    const r = stepCycle(phase + 0.5, 0.38);
    legL(p, l.lift * 0.17 * s.move - hipY, l.swing * 0.27 * s.move + 0.05 * s.combat, l.lift * 0.8 * s.move);
    legR(p, r.lift * 0.17 * s.move - hipY, r.swing * 0.27 * s.move - 0.06 * s.combat, r.lift * 0.8 * s.move);
    // Pistols fire in quick alternation
    const kickL = kick(s.sinceAttack, 0.14);
    const kickR = s.sinceAttack > 0.12 ? kick(s.sinceAttack - 0.12, 0.14) : 0;
    p.torso.ry = Math.max(-1.2, Math.min(1.2, s.aim)) * s.combat + Math.cos(wave) * 0.12 * s.move;
    p.torso.rx = 0.32 * s.move + 0.05 + breathe * 0.012;
    p.head.rx = -0.26 * s.move - 0.05;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 20) * 0.45 * (1 - s.combat) * (1 - s.move);
    p.armL.rx = lerp(0.7 + breathe * 0.02 + Math.cos(wave) * 0.45 * s.move, -0.05, s.combat) - kickL * 0.18;
    p.armR.rx = lerp(0.7 + breathe * 0.02 - Math.cos(wave) * 0.45 * s.move, -0.05, s.combat) - kickR * 0.18;
    p.armL.ry = -0.16 * s.combat;
    p.armR.ry = 0.16 * s.combat;
    p.gunL.rx = -kickL * 0.25;
    p.gunR.rx = -kickR * 0.25;
    const burn = s.death > 0 ? 0 : s.move * (0.75 + 0.35 * hop) * (0.85 + 0.15 * Math.sin(s.time * 47)) + (1 - s.move) * 0.22;
    hide(p, 'flame', burn > 0 ? 1 : 0);
    if (burn > 0) p.flame.sy = burn;
    if (s.death > 0) {
      const fall = clamp01(s.death * 2.4);
      const t = fall * fall;
      p.hips.rx = 1.4 * t;
      p.hips.y = -0.34 * t;
      p.hips.rz = 0.25 * t;
      p.torso.rx = 0.1;
      p.thighL.rx = 0.2;
      p.thighR.rx = -0.5 * fall;
      p.shinL.rx = 0.3;
      p.shinR.rx = 0.9 * fall;
      p.footL.rx = p.footR.rx = 0.5 * fall;
      p.armL.rx = -1.3 * fall;
      p.armR.rx = -0.2;
      p.armL.rz = 0.5 * fall;
      p.armR.rz = -0.9 * fall;
    }
  });
}
