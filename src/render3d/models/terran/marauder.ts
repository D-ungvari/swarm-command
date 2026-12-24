import { block, clamp01, cylinder, kick, lerp, ModelBuilder, S, sphere, stepCycle, tint, type Model } from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hull, legSolver, louvres, MECH, PALE, rod, turned } from './parts';

/** Walking bunker of a trooper: slab pauldrons, head sunk in the chest, a drum-fed launcher on each forearm. */
export function marauder(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.46, 0])
    .part('torso', [0, 0.52, 0], 'hips')
    .part('head', [0, 0.88, 0.09], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`arm${n}`, [0.33 * side, 0.78, 0], 'torso')
      .part(`gun${n}`, [0.4 * side, 0.55, 0.05], `arm${n}`)
      .part(`drum${n}`, [0.485 * side, 0.53, 0.08], `gun${n}`)
      .part(`thigh${n}`, [0.14 * side, 0.45, 0], 'hips')
      .part(`shin${n}`, [0.17 * side, 0.285, 0.05], `thigh${n}`)
      .part(`foot${n}`, [0.185 * side, 0.09, -0.02], `shin${n}`);
  }

  // Pelvis
  b.add('hips', block(0.3, 0.13, 0.22, { bevel: 0.035 }), DARK, { at: [0, 0.46, 0] });
  b.add('hips', hull([[-0.03, -0.11], [0.03, -0.11], [0.06, 0.06], [-0.03, 0.06]], 0.13, { bevel: 0.014, top: 1.5 }), S.hazard, { at: [0, 0.44, 0.1] });
  b.add('hips', hull([[-0.1, -0.09], [0.1, -0.09], [0.11, 0.07], [-0.11, 0.07]], 0.05, { bevel: 0.014 }), S.armorDark, { at: [0.185, 0.46, 0], rot: [0, 0, 0.25] }, true);

  // Torso: a forward-leaning keg of armour with a deep collar
  b.add('torso', cylinder(0.15, 0.13, 0.13, 12), S.frame, { at: [0, 0.55, 0] });
  b.add('torso', hull([[-0.17, 0.02], [0.13, 0], [0.225, 0.09], [0.23, 0.17], [0.16, 0.27], [-0.05, 0.33], [-0.19, 0.3]], 0.46, { bevel: 0.032, top: 1.06 }), S.armor, { at: [0, 0.58, 0] });
  b.add('torso', hull([[-0.02, 0], [0.03, 0.02], [0.03, 0.1], [-0.02, 0.13]], 0.16, { bevel: 0.012, top: 0.85 }), PALE, { at: [0.115, 0.645, 0.205], rot: [0, 0.14, 0] }, true);
  b.add('torso', hull([[-0.02, 0], [0.035, 0.02], [0.04, 0.13], [-0.02, 0.16]], 0.055, { bevel: 0.01 }), DARK, { at: [0, 0.62, 0.21] });
  b.add('torso', fuse([0, 1, 2].map((i) => [block(0.032, 0.016, 0.02, { bevel: 0.004 }), { at: [0, 0.665 + i * 0.03, 0.247] }])), S.lightWarm);
  b.add('torso', hull([[-0.09, 0], [0.1, 0], [0.13, 0.075], [0.1, 0.08], [-0.04, 0.1], [-0.1, 0.12]], 0.27, { bevel: 0.014, top: 1.08 }), DARK, { at: [0, 0.845, 0.03] });
  b.add('torso', louvres(0.12, 0.09, 3, 0.03), MECH, { at: [0.145, 0.725, 0.215], rot: [1.2, 0.05, 0] }, true);
  b.add('torso', bolts([[0.19, 0, 0.1], [0.19, 0, 0.02], [0.19, 0, -0.1]], 0.014), MECH, { at: [0, 0.885, 0] }, true);

  // Reactor pack: a turbine drum between two stacks
  b.add('torso', block(0.34, 0.27, 0.13, { bevel: 0.03, taper: [0.86, 0.7] }), S.hull, { at: [0, 0.74, -0.215] });
  b.add('torso', cylinder(0.095, 0.095, 0.07, 16, 0.014).rotateX(HALF_PI), MECH, { at: [0, 0.75, -0.285] });
  b.add('torso', cylinder(0.07, 0.07, 0.074, 16, 0).rotateX(HALF_PI), S.frame, { at: [0, 0.75, -0.287] });
  b.add('torso', fuse([0, 1, 2, 3].map((i) => [block(0.14, 0.018, 0.02, { bevel: 0.004 }), { at: [0, 0.75, -0.322], rot: [0, 0, (i * Math.PI) / 4] }])), PALE);
  b.add('torso', cylinder(0.034, 0.045, 0.2, 10), DARK, { at: [0.15, 0.87, -0.23], rot: [-0.2, 0, 0] }, true);
  b.add('torso', cylinder(0.042, 0.042, 0.035, 10), S.hazard, { at: [0.15, 0.93, -0.243], rot: [-0.2, 0, 0] }, true);

  // Head: a low cupola with a slit visor
  b.add('head', sphere(0.095, 14), S.armor, { at: [0, 0.935, 0.075], scale: [1, 0.86, 1.1] });
  b.add('head', hull([[-0.1, 0], [0.1, 0], [0.14, 0.018], [0.05, 0.05], [-0.08, 0.05]], 0.16, { bevel: 0.012, top: 0.6 }), S.armorDark, { at: [0, 0.975, 0.065] });
  b.add('head', sphere(0.09, 16), DARK, { at: [0, 0.93, 0.095], scale: [0.98, 0.56, 1.03] });
  b.add('head', sphere(0.09, 16), S.visor, { at: [0, 0.935, 0.103], scale: [0.9, 0.26, 1.03] });
  b.add('head', block(0.12, 0.05, 0.05, { bevel: 0.014 }), MECH, { at: [0, 0.885, 0.16] });

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const arm = `arm${n}`;
    const gun = `gun${n}`;
    const X = 0.4 * side;
    // Slab pauldron: stacked angular plates instead of the marine's dome
    b.add(arm, sphere(0.085, 12), S.frame, { at: [0.3 * side, 0.76, 0] });
    b.add(arm, hull([[-0.17, -0.1], [0.17, -0.1], [0.2, -0.02], [0.13, 0.13], [-0.12, 0.14], [-0.19, 0]], 0.23, { bevel: 0.028, top: 0.66 }), S.armor, { at: [0.395 * side, 0.825, 0], rot: [0, 0, -0.2 * side] });
    b.add(arm, hull([[-0.13, -0.02], [0.13, -0.02], [0.1, 0.035], [-0.1, 0.035]], 0.13, { bevel: 0.012, top: 0.8 }), PALE, { at: [0.415 * side, 0.97, 0], rot: [0, 0, -0.2 * side] });
    b.add(arm, hull([[-0.12, -0.05], [0.12, -0.05], [0.14, 0.03], [-0.14, 0.03]], 0.05, { bevel: 0.012 }), S.hazard, { at: [0.515 * side, 0.77, 0], rot: [0, 0, 0.05 * side] });
    b.add(arm, bolts([[0, 0, 0.09], [0, 0, 0.03], [0, 0, -0.03], [0, 0, -0.09]], 0.013), DARK, { at: [0.54 * side, 0.77, 0], rot: [0, 0, -HALF_PI * side] });
    b.add(arm, block(0.03, 0.03, 0.1, { bevel: 0.006 }), S.lightBlue, { at: [0.33 * side, 0.945, 0.08], rot: [0.5, 0, 0] });
    b.add(arm, rod([0.33 * side, 0.74, 0], [0.4 * side, 0.57, -0.07], 0.068, 10, 0.058), S.frame);
    b.add(arm, sphere(0.082, 12), MECH, { at: [0.4 * side, 0.555, -0.08] });

    // Launcher: receiver, fat bored barrel, side drum, top rail
    b.add(gun, hull([[-0.14, -0.06], [0.14, -0.075], [0.18, -0.02], [0.17, 0.07], [-0.06, 0.09], [-0.15, 0.04]], 0.19, { bevel: 0.022, top: 0.85 }), S.armor, { at: [X, 0.55, 0.04] });
    b.add(gun, turned([[0, 0], [0.088, 0], [0.088, 0.05], [0.074, 0.06], [0.074, 0.17], [0.092, 0.18], [0.092, 0.24], [0.08, 0.255], [0.058, 0.255], [0.052, 0.12], [0, 0.12]], 16), MECH, { at: [X, 0.555, 0.2] });
    b.add(gun, turned([[0.094, 0], [0.098, 0.006], [0.098, 0.03], [0.094, 0.036]], 16), S.hazard, { at: [X, 0.555, 0.39] });
    b.add(gun, block(0.06, 0.035, 0.26, { bevel: 0.01 }), PALE, { at: [X, 0.648, 0.08] });
    b.add(gun, block(0.06, 0.05, 0.16, { bevel: 0.014 }), DARK, { at: [X, 0.455, 0.12] });
    b.add(gun, rod([X - 0.075 * side, 0.6, -0.05], [X - 0.075 * side, 0.61, 0.24], 0.016), MECH);
    b.add(gun, block(0.12, 0.02, 0.03, { bevel: 0.005 }), S.lightWarm, { at: [X, 0.64, -0.06], rot: [0.3, 0, 0] });
    // The drum turns a chamber with every shot
    b.add(`drum${n}`, turned([[0, 0], [0.08, 0], [0.092, 0.015], [0.092, 0.1], [0.08, 0.115], [0, 0.115]], 12), DARK, { at: [X + 0.085 * side, 0.53, 0.02] });
    b.add(`drum${n}`, fuse(Array.from({ length: 6 }, (_, i) => [cylinder(0.02, 0.02, 0.13, 8, 0.004).rotateX(HALF_PI), { at: [X + 0.085 * side + Math.cos(i * 1.047) * 0.06, 0.53 + Math.sin(i * 1.047) * 0.06, 0.08] }])), S.brass);

    // Legs: pillars
    b.add(`thigh${n}`, sphere(0.085, 10), S.frame, { at: [0.14 * side, 0.45, 0] });
    b.add(`thigh${n}`, block(0.15, 0.19, 0.18, { bevel: 0.036, taper: [1.1, 1.1] }), PALE, { at: [0.158 * side, 0.375, 0.025], rot: [-0.2, 0, 0] });
    b.add(`thigh${n}`, block(0.04, 0.13, 0.13, { bevel: 0.012 }), S.armorDark, { at: [0.24 * side, 0.385, 0.015], rot: [-0.2, 0, 0] });
    b.add(`shin${n}`, cylinder(0.06, 0.06, 0.19, 12).rotateZ(HALF_PI), DARK, { at: [0.17 * side, 0.285, 0.05] });
    b.add(`shin${n}`, hull([[-0.1, -0.15], [0.09, -0.15], [0.13, -0.06], [0.12, 0.04], [0.08, 0.09], [-0.03, 0.035], [-0.12, 0.03], [-0.15, -0.06]], 0.2, { bevel: 0.024, top: 0.86 }), S.armor, { at: [0.182 * side, 0.235, 0] });
    b.add(`shin${n}`, hull([[0, 0], [0.025, 0.012], [0.025, 0.1], [0, 0.13]], 0.11, { bevel: 0.008, top: 0.8 }), PALE, { at: [0.182 * side, 0.145, 0.112] });
    b.add(`shin${n}`, louvres(0.09, 0.09, 3, 0.03), MECH, { at: [0.182 * side, 0.2, -0.142], rot: [-HALF_PI, 0, 0] });
    b.add(`foot${n}`, hull([[-0.15, -0.045], [0.19, -0.045], [0.2, -0.01], [0.13, 0.04], [0.06, 0.075], [-0.11, 0.07], [-0.155, 0]], 0.22, { bevel: 0.018, top: 0.8 }), DARK, { at: [0.185 * side, 0.047, 0] });
    b.add(`foot${n}`, fuse([-0.065, 0, 0.065].map((x) => [block(0.05, 0.04, 0.08, { bevel: 0.012, taper: [0.8, 0.8] }), { at: [0.185 * side + x, 0.03, 0.185] }])), tint(S.steel, 0x9aa3ab));
  }
  b.add('torso', beam([-0.3, 0.76, 0], [0.3, 0.76, 0], 0.1, 0.1), S.frame);

  const legL = legSolver('thighL', 'shinL', 'footL', [0.45, 0], [0.285, 0.05], [0.09, -0.02]);
  const legR = legSolver('thighR', 'shinR', 'footR', [0.45, 0], [0.285, 0.05], [0.09, -0.02]);

  return b.build({
    height: 1.08, radius: 0.5,
    muzzles: [{ part: 'gunL', at: [0.4, 0.555, 0.46] }, { part: 'gunR', at: [-0.4, 0.555, 0.46] }],
  }, (p, s) => {
    const phase = s.stride * 0.78 + s.seed;
    const wave = phase * Math.PI * 2;
    const breathe = Math.sin(s.time * 1.5 + s.seed * 9) * (1 - s.move);
    const kickL = kick(s.sinceAttack, 0.32);
    const kickR = s.sinceAttack > 0.11 ? kick(s.sinceAttack - 0.11, 0.32) : 0;
    const hipY = (Math.abs(Math.sin(wave)) * 0.045 - 0.03) * s.move - 0.018 - (kickL + kickR) * 0.012;
    p.hips.y = hipY;
    p.hips.rz = Math.sin(wave) * 0.07 * s.move;
    p.hips.x = -Math.sin(wave) * 0.02 * s.move;
    const l = stepCycle(phase, 0.52);
    const r = stepCycle(phase + 0.5, 0.52);
    legL(p, l.lift * 0.1 * s.move - hipY, l.swing * 0.26 * s.move + 0.05 * s.combat, l.lift * 0.4 * s.move);
    legR(p, r.lift * 0.1 * s.move - hipY, r.swing * 0.26 * s.move - 0.06 * s.combat, r.lift * 0.4 * s.move);
    p.torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat + Math.cos(wave) * 0.13 * s.move + (kickR - kickL) * 0.07;
    p.torso.rx = 0.1 * s.move + breathe * 0.01 - (kickL + kickR) * 0.06;
    p.head.ry = Math.sin(s.time * 0.5 + s.seed * 20) * 0.35 * (1 - s.combat) * (1 - s.move);
    p.armL.rx = lerp(0.42 + breathe * 0.02 + Math.cos(wave) * 0.2 * s.move, 0, s.combat) - kickL * 0.14;
    p.armR.rx = lerp(0.42 + breathe * 0.02 - Math.cos(wave) * 0.2 * s.move, 0, s.combat) - kickR * 0.14;
    p.armL.rz = 0.06 * (1 - s.combat);
    p.armR.rz = -0.06 * (1 - s.combat);
    p.gunL.z = -kickL * 0.09;
    p.gunR.z = -kickR * 0.09;
    // Advance one of six chambers after each shot
    const turn = (1 - clamp01((s.sinceAttack - 0.15) / 0.3)) * (Math.PI / 3);
    p.drumL.rz = turn;
    p.drumR.rz = -turn;
    if (s.death > 0) {
      const fall = clamp01(s.death * 2);
      const t = fall * fall;
      p.hips.rx = 1.35 * t;
      p.hips.y = -0.24 * t;
      p.hips.z = 0.1 * t;
      p.thighL.rx = 0.25 * fall;
      p.thighR.rx = -0.3 * fall;
      p.shinL.rx = 0.2;
      p.shinR.rx = 0.7 * fall;
      p.footL.rx = p.footR.rx = 0.3 * fall;
      p.armL.rx = -1.1 * fall;
      p.armR.rx = -0.5 * fall;
      p.armL.rz = 0.35 * fall;
      p.armR.rz = -0.5 * fall;
    }
  });
}
