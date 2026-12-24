import {
  ball, blend, blendAll, block, carve, clamp01, cylinder, ellipsoid, horn, kick, lerp, limb, mirrorX, ModelBuilder, S, sculpt,
  sphere, stepCycle, tint, type Model, type Vec3,
} from '../../kit';
import { barrel, beam, DARK, dome, fuse, HALF_PI, hull, legSolver, MECH, PALE, rod, turned } from './parts';

const SUIT = tint(S.frame, 0x48515f, { metal: 0.3, rough: 0.48 });
const CYAN = tint(S.lightBlue, 0x6ff0ff, { glow: 2 });

/** Slim infiltrator: hooded cowl with lit eyes, fitted suit with floating plates, a rifle as long as its body. */
export function ghost(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.48, 0])
    .part('torso', [0, 0.52, 0], 'hips')
    .part('head', [0, 0.77, 0.01], 'torso')
    .part('arms', [0, 0.72, 0], 'torso')
    .part('rifle', [-0.07, 0.6, 0.2], 'arms')
    .part('tail', [0, 0.5, -0.06], 'hips');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`thigh${n}`, [0.06 * side, 0.47, 0], 'hips')
      .part(`shin${n}`, [0.075 * side, 0.275, 0.035], `thigh${n}`)
      .part(`foot${n}`, [0.085 * side, 0.07, -0.02], `shin${n}`);
  }

  // Fitted suit
  b.addSculpt('torso', sculpt(blendAll(0.05,
    ellipsoid(0, 0.67, 0.005, 0.118, 0.085, 0.078),
    ellipsoid(0, 0.55, 0.0, 0.075, 0.08, 0.058),
    mirrorX(ball(0.115, 0.7, 0, 0.042)),
    limb([0, 0.7, 0], [0, 0.79, 0.005], 0.045, 0.04)),
  { min: [-0.18, 0.45, -0.1], max: [0.18, 0.83, 0.1], cell: 0.017, paint: SUIT }));
  b.add('hips', block(0.15, 0.08, 0.11, { bevel: 0.026 }), SUIT, { at: [0, 0.475, 0] });
  b.add('hips', fuse([-0.045, 0, 0.045].map((x) => [block(0.03, 0.04, 0.026, { bevel: 0.007 }), { at: [x, 0.485, 0.062] }])), MECH);
  b.add('hips', hull([[-0.045, -0.09], [0.035, -0.06], [0.05, 0.03], [-0.045, 0.03]], 0.022, { bevel: 0.007 }), S.armor, { at: [0.09, 0.475, 0], rot: [0, 0, 0.3] }, true);
  // Split coat tail
  b.add('tail', hull([[-0.01, 0], [0.012, 0], [0.004, -0.23], [-0.022, -0.22]], 0.075, { bevel: 0.006, top: 0.75 }), S.armorDark, { at: [0.04, 0.5, -0.065], rot: [0.22, 0, 0.08] }, true);

  // Plates
  b.add('torso', hull([[-0.015, 0], [0.02, 0.01], [0.026, 0.07], [0, 0.1], [-0.015, 0.1]], 0.1, { bevel: 0.009, top: 1.1 }), S.armor, { at: [0.053, 0.645, 0.065], rot: [-0.08, 0.32, 0] }, true);
  b.add('torso', fuse([0, 1, 2].map((i) => [block(0.1 - i * 0.01, 0.022, 0.02, { bevel: 0.006 }), { at: [0, 0.615 - i * 0.03, 0.062 - i * 0.004] }])), DARK);
  b.add('torso', block(0.014, 0.05, 0.012, { bevel: 0.003 }), CYAN, { at: [0, 0.69, 0.088], rot: [-0.15, 0, 0] });
  // Slim cloak generator down the spine
  b.add('torso', hull([[0, -0.12], [-0.035, -0.09], [-0.05, 0.04], [-0.02, 0.09], [0, 0.08]], 0.1, { bevel: 0.012, top: 1.25 }), S.hull, { at: [0, 0.65, -0.07] });
  b.add('torso', fuse([0, 1, 2, 3].map((i) => [block(0.045, 0.012, 0.014, { bevel: 0.003 }), { at: [0, 0.6 + i * 0.026, -0.115 - i * 0.0025] }])), CYAN);
  for (const side of [1, -1]) {
    b.add('torso', dome(0.066, 0.055, 14, 0.008), S.armor, { at: [0.142 * side, 0.715, 0], rot: [0, 0, -0.5 * side], scale: [1, 1, 1.2] });
    b.add('torso', hull([[-0.05, 0], [0.05, 0], [0.03, 0.035], [-0.075, 0.04]], 0.016, { bevel: 0.005 }), PALE, { at: [0.178 * side, 0.725, 0], rot: [0, 0, 0.2 * side] });
  }

  // Cowl: hood carved open at the face, eyes burning in the dark
  const hood = carve(0.02,
    blendAll(0.04, ellipsoid(0, 0.855, -0.005, 0.078, 0.085, 0.088), limb([0, 0.9, -0.03], [0, 0.875, -0.105], 0.045, 0.012), ellipsoid(0, 0.785, -0.015, 0.1, 0.04, 0.085)),
    blend(0.02, ellipsoid(0, 0.84, 0.085, 0.052, 0.062, 0.07), ellipsoid(0, 0.8, 0.09, 0.04, 0.05, 0.06)));
  b.addSculpt('head', sculpt(hood, { min: [-0.12, 0.73, -0.14], max: [0.12, 0.96, 0.11], cell: 0.0135, paint: tint(S.armorDark, 0x6a7480, { team: 0.6 }) }));
  b.add('head', sphere(0.058, 12), S.frame, { at: [0, 0.838, 0.02], scale: [0.95, 1.1, 0.95] });
  b.add('head', sphere(0.0125, 10), CYAN, { at: [0.023, 0.848, 0.071], scale: [1.35, 0.55, 0.8], rot: [0, 0, 0.3] }, true);
  b.add('head', hull([[-0.015, -0.02], [0.012, -0.018], [0.02, 0.005], [0, 0.02], [-0.015, 0.02]], 0.05, { bevel: 0.006 }), MECH, { at: [0, 0.806, 0.066] });
  b.add('head', hull([[-0.1, 0.01], [-0.01, -0.004], [0.07, -0.035], [0.06, -0.012], [0, 0.018], [-0.1, 0.032]], 0.022, { bevel: 0.005 }), PALE, { at: [0, 0.935, 0] });

  // Rifle: skeletal stock, long shrouded barrel, big lit scope
  const X = -0.07;
  b.add('rifle', hull([[-0.12, -0.03], [0.12, -0.035], [0.2, -0.012], [0.2, 0.02], [0.05, 0.035], [-0.12, 0.03]], 0.044, { bevel: 0.009 }), DARK, { at: [X, 0.6, 0.18] });
  b.add('rifle', hull([[-0.15, -0.06], [-0.12, -0.065], [-0.09, -0.02], [0.02, -0.015], [0.02, 0.015], [-0.14, 0.02]], 0.034, { bevel: 0.007 }), S.armorDark, { at: [X, 0.6, 0.06] });
  b.add('rifle', turned([[0, 0], [0.024, 0], [0.024, 0.2], [0.018, 0.215], [0.018, 0.25], [0, 0.25]], 10), PALE, { at: [X, 0.603, 0.37] });
  b.add('rifle', barrel(0.0125, 0.36, 10, 2), MECH, { at: [X, 0.603, 0.55] });
  b.add('rifle', fuse([0, 1, 2, 3].map((i) => [block(0.053, 0.03, 0.01, { bevel: 0.003 }), { at: [X, 0.603, 0.41 + i * 0.04] }])), DARK);
  b.add('rifle', turned([[0, 0], [0.02, 0], [0.024, 0.02], [0.018, 0.04], [0.018, 0.1], [0.028, 0.13], [0.028, 0.17], [0.022, 0.17], [0.02, 0.155], [0, 0.155]], 12), MECH, { at: [X, 0.668, 0.12] });
  b.add('rifle', cylinder(0.02, 0.02, 0.008, 12, 0).rotateX(HALF_PI), CYAN, { at: [X, 0.668, 0.28] });
  b.add('rifle', cylinder(0.014, 0.014, 0.008, 10, 0).rotateX(HALF_PI), CYAN, { at: [X, 0.668, 0.119] });
  b.add('rifle', block(0.016, 0.03, 0.06, { bevel: 0.004 }), DARK, { at: [X, 0.64, 0.2] });
  b.add('rifle', hull([[-0.02, 0], [0.025, 0], [0.04, -0.08], [0, -0.085]], 0.03, { bevel: 0.006 }), MECH, { at: [X, 0.575, 0.24] });
  b.add('rifle', block(0.05, 0.008, 0.1, { bevel: 0.002 }), CYAN, { at: [X, 0.607, 0.27] });

  const arm = (shoulder: Vec3, elbow: Vec3, hand: Vec3): void => {
    b.add('arms', rod(shoulder, elbow, 0.03, 10, 0.025), SUIT);
    b.add('arms', sphere(0.028, 10), SUIT, { at: elbow });
    const wrist: Vec3 = [lerp(elbow[0], hand[0], 0.8), lerp(elbow[1], hand[1], 0.8), lerp(elbow[2], hand[2], 0.8)];
    b.add('arms', rod(elbow, hand, 0.026, 10, 0.02), SUIT);
    b.add('arms', beam(elbow, wrist, 0.052, 0.05, { bevel: 0.014, taper: [0.8, 0.95] }), S.hull);
    b.add('arms', beam(wrist, hand, 0.042, 0.046, { bevel: 0.012 }), DARK);
  };
  arm([-0.135, 0.71, 0], [-0.185, 0.6, -0.02], [-0.085, 0.565, 0.13]);
  arm([0.135, 0.71, 0], [0.145, 0.595, 0.11], [-0.05, 0.575, 0.36]);
  b.add('torso', horn([[0.04, 0.6, -0.1], [0.11, 0.6, -0.08], [0.13, 0.67, -0.04]], 0.008, 0.008, 6), S.rubber);

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.add(`thigh${n}`, rod([0.06 * side, 0.475, 0], [0.075 * side, 0.275, 0.035], 0.05, 12, 0.036), SUIT);
    b.add(`thigh${n}`, hull([[-0.02, -0.06], [0.015, -0.07], [0.028, 0], [0.015, 0.06], [-0.02, 0.05]], 0.06, { bevel: 0.009 }), S.armorDark, { at: [0.076 * side, 0.37, 0.05], rot: [-0.18, 0.2 * side, 0] });
    b.add(`shin${n}`, sphere(0.038, 10), SUIT, { at: [0.075 * side, 0.275, 0.035] });
    b.add(`shin${n}`, rod([0.075 * side, 0.275, 0.035], [0.085 * side, 0.07, -0.02], 0.04, 12, 0.03), SUIT);
    b.add(`shin${n}`, hull([[0, -0.11], [0.026, -0.1], [0.045, 0.01], [0.03, 0.06], [0.005, 0.045]], 0.062, { bevel: 0.009, top: 1.05 }), S.armor, { at: [0.08 * side, 0.225, 0.015], rot: [0.18, 0, 0] });
    b.add(`foot${n}`, hull([[-0.06, -0.033], [0.1, -0.033], [0.11, -0.012], [0.05, 0.02], [0.015, 0.045], [-0.045, 0.045], [-0.065, 0]], 0.074, { bevel: 0.01, top: 0.8 }), DARK, { at: [0.085 * side, 0.035, 0] });
  }

  const legL = legSolver('thighL', 'shinL', 'footL', [0.475, 0], [0.275, 0.035], [0.07, -0.02]);
  const legR = legSolver('thighR', 'shinR', 'footR', [0.475, 0], [0.275, 0.035], [0.07, -0.02]);

  return b.build({ height: 0.95, radius: 0.34, muzzles: [{ part: 'rifle', at: [X, 0.603, 0.92] }] }, (p, s) => {
    const phase = s.stride * 0.82 + s.seed;
    const wave = phase * Math.PI * 2;
    const recoil = kick(s.sinceAttack, 0.3);
    const breathe = Math.sin(s.time * 1.6 + s.seed * 9) * (1 - s.move);
    // Kneels slightly into the shot, runs low and level
    const hipY = (Math.abs(Math.sin(wave)) * 0.03 - 0.035) * s.move - 0.015 - 0.05 * s.combat;
    p.hips.y = hipY;
    const l = stepCycle(phase, 0.45);
    const r = stepCycle(phase + 0.5, 0.45);
    legL(p, l.lift * 0.11 * s.move - hipY, l.swing * 0.26 * s.move + 0.1 * s.combat, l.lift * 0.6 * s.move);
    legR(p, r.lift * 0.11 * s.move - hipY, r.swing * 0.26 * s.move - 0.12 * s.combat, r.lift * 0.6 * s.move);
    p.torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat + Math.cos(wave) * 0.12 * s.move;
    p.torso.rx = 0.24 * s.move + 0.07 * s.combat + breathe * 0.01 - recoil * 0.07;
    p.head.sx = p.head.sy = p.head.sz = 0.88;
    p.head.rx = -0.16 * s.move + 0.05 * s.combat;
    p.head.ry = Math.sin(s.time * 0.6 + s.seed * 20) * 0.5 * (1 - s.combat) * (1 - s.move);
    p.arms.rx = lerp(0.36 + breathe * 0.012, -0.08, s.combat) - recoil * 0.1;
    p.arms.ry = lerp(0.25, 0, s.combat);
    p.arms.z = -recoil * 0.03;
    p.rifle.z = -recoil * 0.035;
    p.tail.rx = 0.45 * s.move + Math.sin(wave * 2) * 0.1 * s.move + breathe * 0.02;
    if (s.death > 0) {
      const fall = clamp01(s.death * 2.2);
      const t = fall * fall;
      p.hips.rx = -1.45 * t;
      p.hips.y = -0.4 * t;
      p.hips.rz = 0.2 * t;
      p.thighL.rx = -0.7 * fall;
      p.shinL.rx = 1.1 * fall;
      p.thighR.rx = -0.1;
      p.shinR.rx = 0.2;
      p.footL.rx = p.footR.rx = 0.2;
      p.arms.rx = 1.0 * fall;
      p.head.rx = -0.2 * fall;
      p.tail.rx = -0.2;
    }
  });
}
