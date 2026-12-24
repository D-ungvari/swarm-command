import { block, clamp01, cylinder, horn, kick, ModelBuilder, S, sphere, stepCycle, tint, type Model, type Vec3 } from '../../kit';
import { beam, bolts, DARK, dome, fuse, HALF_PI, hull, legSolver, louvres, MECH, PALE, piston, rod, turned } from './parts';

const GLASS = tint(S.glass, 0x2a86b8, { glow: 0.35, rough: 0.06 });

/** Walking fortress: a slab torso on pillar legs, a twin-barrelled cannon for each arm, four siege tubes on its back. */
export function thor(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 1.0, 0])
    .part('torso', [0, 1.14, 0], 'hips')
    .part('cockpit', [0, 1.5, 0.42], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`arm${n}`, [0.72 * side, 1.62, 0], 'torso')
      .part(`fore${n}`, [0.88 * side, 1.24, -0.06], `arm${n}`)
      .part(`in${n}`, [0.79 * side, 1.18, 0.4], `fore${n}`)
      .part(`out${n}`, [0.97 * side, 1.18, 0.4], `fore${n}`)
      .part(`back${n}`, [0.33 * side, 1.93, -0.34], 'torso')
      .part(`tube${n}`, [0.33 * side, 2.0, 0], `back${n}`)
      .part(`thigh${n}`, [0.34 * side, 1.0, 0], 'hips')
      .part(`shin${n}`, [0.42 * side, 0.64, 0.24], `thigh${n}`)
      .part(`foot${n}`, [0.47 * side, 0.22, -0.04], `shin${n}`);
  }

  // Pelvis: axle, turntable and skirt plates
  b.add('hips', cylinder(0.15, 0.15, 0.64, 16, 0.03).rotateZ(HALF_PI), DARK, { at: [0, 1.0, 0] });
  b.add('hips', block(0.42, 0.26, 0.4, { bevel: 0.05 }), S.hull, { at: [0, 1.0, 0] });
  b.add('hips', hull([[-0.05, -0.24], [0.05, -0.24], [0.1, 0.1], [-0.05, 0.12]], 0.26, { bevel: 0.022, top: 1.5 }), S.armor, { at: [0, 0.98, 0.21] });
  b.add('hips', block(0.12, 0.05, 0.05, { bevel: 0.01 }), S.hazard, { at: [0, 0.98, 0.31] });
  b.add('hips', cylinder(0.27, 0.3, 0.12, 20, 0.022), MECH, { at: [0, 1.15, 0] });
  b.add('hips', bolts(Array.from({ length: 10 }, (_, i) => [Math.sin(i * 0.628) * 0.28, 1.1, Math.cos(i * 0.628) * 0.28] as Vec3), 0.02, 0.03), DARK);

  // Torso: deep prow, stepped shoulders, open engine bay behind
  b.add('torso', hull([[-0.46, 1.24], [0.26, 1.18], [0.52, 1.3], [0.58, 1.44], [0.42, 1.64], [0.2, 1.84], [-0.4, 1.86], [-0.54, 1.66]], 0.86, { bevel: 0.05, top: 1.06 }), S.hull);
  b.add('torso', hull([[0.2, 1.17], [0.56, 1.28], [0.63, 1.43], [0.5, 1.56], [0.3, 1.6]], 0.26, { bevel: 0.03, top: 0.9 }), S.armor, { at: [0.33, 0, 0], rot: [0, 0.1, 0] }, true);
  b.add('torso', hull([[0.6, 1.36], [0.655, 1.42], [0.6, 1.49], [0.57, 1.47]], 0.17, { bevel: 0.01 }), PALE, { at: [0.33, 0, 0.0], rot: [0, 0.1, 0] }, true);
  b.add('torso', hull([[-0.32, 1.82], [0.24, 1.8], [0.38, 1.66], [0.42, 1.68], [0.28, 1.88], [-0.32, 1.92]], 0.3, { bevel: 0.02 }), S.armor, { at: [0.31, 0, 0] }, true);
  b.add('torso', hull([[0.26, 1.78], [0.38, 1.655], [0.415, 1.67], [0.29, 1.82]], 0.18, { bevel: 0.008 }), S.hazard, { at: [0.31, 0.02, 0.012] }, true);
  b.add('torso', block(0.3, 0.12, 0.4, { bevel: 0.03, taper: [0.8, 0.9] }), S.armorDark, { at: [0, 1.91, -0.08] });
  b.add('torso', louvres(0.2, 0.28, 5, 0.05), DARK, { at: [0, 1.975, -0.08] });
  b.add('torso', bolts([[0.2, 0, 0.12], [0.42, 0, 0.12], [0.2, 0, -0.26], [0.42, 0, -0.26]], 0.024), DARK, { at: [0, 1.905, 0] }, true);
  // Chin: coolant lines and searchlights
  b.add('torso', horn([[0.12, 1.2, 0.3], [0.17, 1.08, 0.36], [0.13, 1.0, 0.22]], 0.028, 0.028, 8), S.rubber, {}, true);
  b.add('torso', block(0.1, 0.055, 0.04, { bevel: 0.012 }), S.lightWarm, { at: [0.33, 1.33, 0.635], rot: [0.35, 0.1, 0] }, true);

  // Cockpit: a faceted cab set between the chest plates
  b.add('cockpit', hull([[0.2, 1.3], [0.58, 1.28], [0.76, 1.38], [0.78, 1.45], [0.6, 1.68], [0.34, 1.76], [0.2, 1.74]], 0.34, { bevel: 0.03, front: 0.72 }), S.armorDark);
  b.add('cockpit', hull([[0.6, 1.465], [0.785, 1.44], [0.625, 1.665], [0.56, 1.68]], 0.23, { bevel: 0.012, top: 0.92 }), GLASS, { at: [0, 0.008, 0.012] });
  b.add('cockpit', block(0.022, 0.03, 0.27, { bevel: 0.006 }), DARK, { at: [0, 1.572, 0.728], rot: [0.94, 0, 0] });
  b.add('cockpit', hull([[0.6, 1.27], [0.78, 1.35], [0.8, 1.42], [0.74, 1.43], [0.6, 1.36]], 0.2, { bevel: 0.016 }), PALE);
  b.add('cockpit', hull([[0.36, 1.755], [0.6, 1.69], [0.66, 1.7], [0.5, 1.8], [0.34, 1.82]], 0.2, { bevel: 0.014, front: 0.8 }), S.armor);
  b.add('cockpit', cylinder(0.025, 0.025, 0.24, 8).rotateX(HALF_PI), DARK, { at: [0.09, 1.285, 0.79] }, true);

  // Engine bay: twin turbines, stacks, heat glow
  b.add('torso', block(0.74, 0.5, 0.2, { bevel: 0.05, taper: [0.88, 0.7] }), S.armorDark, { at: [0, 1.55, -0.56] });
  b.add('torso', cylinder(0.145, 0.145, 0.1, 18, 0.02).rotateX(HALF_PI), MECH, { at: [0.19, 1.53, -0.66] }, true);
  b.add('torso', cylinder(0.11, 0.11, 0.102, 18, 0).rotateX(HALF_PI), tint(S.bile, 0xff6a20, { glow: 0.9 }), { at: [0.19, 1.53, -0.662] }, true);
  b.add('torso', fuse([0, 1, 2, 3].map((i) => [block(0.23, 0.03, 0.03, { bevel: 0.006 }), { rot: [0, 0, (i * Math.PI) / 4] as Vec3 }])), DARK, { at: [0.19, 1.53, -0.715] }, true);
  b.add('torso', turned([[0, 0], [0.06, 0], [0.075, 0.03], [0.075, 0.16], [0.06, 0.2], [0.05, 0.2], [0.05, 0.1], [0, 0.1]], 12).rotateX(-HALF_PI), DARK, { at: [0.09, 1.83, -0.55], rot: [-0.3, 0, 0] }, true);
  b.add('torso', turned([[0.077, 0], [0.085, 0.006], [0.085, 0.035], [0.077, 0.04]], 12).rotateX(-HALF_PI), S.hazard, { at: [0.09, 1.93, -0.58], rot: [-0.3, 0, 0] }, true);
  b.add('torso', block(0.08, 0.035, 0.02, { bevel: 0.006 }), S.lightRed, { at: [0, 1.36, -0.665] });

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const arm = `arm${n}`;
    const fore = `fore${n}`;
    // Shoulder: exposed bearing under layered plates
    b.add('torso', cylinder(0.17, 0.17, 0.24, 18, 0.03).rotateZ(HALF_PI), DARK, { at: [0.52 * side, 1.62, 0] });
    b.add(arm, sphere(0.185, 14), DARK, { at: [0.72 * side, 1.6, 0] });
    b.add(arm, hull([[-0.36, 1.58], [0.36, 1.58], [0.42, 1.7], [0.27, 1.92], [-0.24, 1.94], [-0.4, 1.74]], 0.52, { bevel: 0.05, top: 0.7 }), S.armor, { at: [0.79 * side, 0.03, 0], rot: [0, 0, -0.14 * side] });
    b.add(arm, hull([[-0.2, 0], [0.22, 0], [0.16, 0.05], [-0.16, 0.05]], 0.2, { bevel: 0.014, top: 0.8 }), PALE, { at: [1.12 * side, 1.79, 0], rot: [0, 0, -0.16 * side] });
    b.add(arm, hull([[-0.32, 1.5], [0.32, 1.5], [0.36, 1.62], [-0.36, 1.62]], 0.09, { bevel: 0.018 }), S.armorDark, { at: [1.06 * side, 0.02, 0], rot: [0, 0, 0.04 * side] });
    b.add(arm, fuse([-0.21, -0.07, 0.07, 0.21].map((z) => [block(0.022, 0.09, 0.05, { bevel: 0.005 }), { at: [1.112 * side, 1.585, z], rot: [0.4, 0, 0.04 * side] }])), S.hazard);
    b.add(arm, block(0.06, 0.05, 0.1, { bevel: 0.012 }), S.lightBlue, { at: [0.78 * side, 1.74, 0.39] });
    // Upper arm and elbow
    b.add(arm, beam([0.76 * side, 1.58, 0], [0.88 * side, 1.24, -0.06], 0.22, 0.24, { bevel: 0.045 }), DARK);
    const [sleeve, shaft] = piston([0.72 * side, 1.52, -0.17], [0.86 * side, 1.18, -0.24], 0.045);
    b.add(arm, sleeve, MECH);
    b.add(arm, shaft, PALE);
    b.add(fore, cylinder(0.15, 0.15, 0.36, 16, 0.03).rotateZ(HALF_PI), MECH, { at: [0.88 * side, 1.24, -0.06] });
    // Cannon housing with ammunition drum outboard
    b.add(fore, hull([[-0.36, 1.08], [0.3, 1.02], [0.44, 1.1], [0.44, 1.26], [0.3, 1.36], [-0.3, 1.38], [-0.4, 1.26]], 0.42, { bevel: 0.04, top: 0.84 }), S.armor, { at: [0.88 * side, 0, 0] });
    b.add(fore, hull([[-0.22, 1.36], [0.28, 1.34], [0.22, 1.42], [-0.18, 1.43]], 0.16, { bevel: 0.014, top: 0.8 }), PALE, { at: [0.88 * side, 0, 0] });
    b.add(fore, block(0.42, 0.25, 0.06, { bevel: 0.018 }), DARK, { at: [0.88 * side, 1.18, 0.44] });
    b.add(fore, cylinder(0.14, 0.14, 0.16, 16, 0.02).rotateZ(HALF_PI), S.hazard, { at: [1.13 * side, 1.16, -0.14] });
    b.add(fore, cylinder(0.09, 0.09, 0.18, 12, 0.02).rotateZ(HALF_PI), DARK, { at: [1.14 * side, 1.16, -0.14] });
    b.add(fore, louvres(0.18, 0.24, 4, 0.05), DARK, { at: [0.88 * side, 1.025, -0.02], rot: [Math.PI, 0, 0] });
    b.add(fore, block(0.2, 0.03, 0.03, { bevel: 0.006 }), S.lightWarm, { at: [0.88 * side, 1.36, 0.335], rot: [0.6, 0, 0] });
    for (const [name, x] of [[`in${n}`, 0.77], [`out${n}`, 0.99]] as const) {
      b.add(name, turned([
        [0, 0], [0.085, 0], [0.085, 0.16], [0.07, 0.19], [0.058, 0.21], [0.058, 0.46], [0.078, 0.48], [0.078, 0.54], [0.062, 0.55],
        [0.062, 0.575], [0.078, 0.585], [0.078, 0.66], [0.066, 0.68], [0.042, 0.68], [0.036, 0.52], [0, 0.52],
      ], 14), MECH, { at: [x * side, 1.18, 0.44], scale: [1.24, 1.24, 1.08] });
      b.add(name, turned([[0.088, 0], [0.095, 0.008], [0.095, 0.06], [0.088, 0.068]], 14), S.hazard, { at: [x * side, 1.18, 0.5], scale: [1.24, 1.24, 1] });
    }

    // Back battery: two long tubes per side on a pitching cradle
    const back = `back${n}`;
    b.add('torso', hull([[-0.5, 1.8], [-0.2, 1.8], [-0.24, 1.98], [-0.42, 1.99]], 0.28, { bevel: 0.02 }), DARK, { at: [0.33 * side, 0, 0] });
    b.add(back, cylinder(0.08, 0.08, 0.36, 14, 0.015).rotateZ(HALF_PI), MECH, { at: [0.33 * side, 1.95, -0.34] });
    b.add(back, hull([[-0.72, 1.94], [-0.1, 1.92], [0.0, 1.98], [-0.02, 2.1], [-0.16, 2.14], [-0.66, 2.14], [-0.76, 2.04]], 0.33, { bevel: 0.03, top: 0.86 }), S.armor, { at: [0.33 * side, 0, 0] });
    b.add(back, hull([[-0.6, 2.13], [-0.2, 2.13], [-0.24, 2.17], [-0.56, 2.17]], 0.14, { bevel: 0.01 }), PALE, { at: [0.33 * side, 0, 0] });
    b.add(back, block(0.35, 0.06, 0.05, { bevel: 0.012 }), S.hazard, { at: [0.33 * side, 2.03, -0.62] });
    for (const x of [0.255, 0.405]) {
      b.add(`tube${n}`, turned([
        [0, 0], [0.07, 0], [0.07, 0.1], [0.052, 0.13], [0.046, 0.62], [0.066, 0.64], [0.066, 0.76], [0.055, 0.78], [0.034, 0.78], [0.03, 0.62], [0, 0.62],
      ], 12), PALE, { at: [x * side, 2.03, -0.03] });
      b.add(`tube${n}`, turned([[0.053, 0], [0.064, 0.006], [0.064, 0.05], [0.053, 0.056]], 12), DARK, { at: [x * side, 2.03, 0.25] });
      b.add(back, turned([[0, 0], [0.05, 0], [0.06, 0.04], [0.06, 0.1], [0, 0.1]], 10), DARK, { at: [x * side, 2.03, -0.82] });
    }
    b.add(`tube${n}`, block(0.2, 0.05, 0.08, { bevel: 0.012 }), S.armorDark, { at: [0.33 * side, 2.03, 0.4] });

    // Legs: broad thigh, knee shield, flared greave, three-toed plate foot
    b.add(`thigh${n}`, sphere(0.19, 14), MECH, { at: [0.36 * side, 1.0, 0] });
    b.add(`thigh${n}`, beam([0.36 * side, 1.02, 0], [0.42 * side, 0.66, 0.23], 0.27, 0.3, { bevel: 0.05, taper: [0.9, 1.05] }), S.hull);
    b.add(`thigh${n}`, beam([0.5 * side, 0.98, 0.04], [0.54 * side, 0.72, 0.2], 0.05, 0.22, { bevel: 0.016 }), S.armor);
    const [thighSleeve, thighShaft] = piston([0.3 * side, 0.94, -0.17], [0.38 * side, 0.58, -0.02], 0.05);
    b.add(`thigh${n}`, thighSleeve, DARK);
    b.add(`thigh${n}`, thighShaft, PALE);
    b.add(`shin${n}`, cylinder(0.13, 0.13, 0.36, 16, 0.025).rotateZ(HALF_PI), DARK, { at: [0.42 * side, 0.64, 0.24] });
    b.add(`shin${n}`, beam([0.42 * side, 0.64, 0.22], [0.47 * side, 0.2, -0.04], 0.22, 0.24, { bevel: 0.04 }), DARK);
    b.add(`shin${n}`, hull([[-0.2, 0.2], [0.12, 0.18], [0.26, 0.34], [0.38, 0.62], [0.34, 0.78], [0.22, 0.76], [0.18, 0.56], [-0.04, 0.54], [-0.22, 0.4]], 0.38, { bevel: 0.04, top: 0.82 }), S.armor, { at: [0.46 * side, 0, 0] });
    b.add(`shin${n}`, hull([[0.15, 0.2], [0.29, 0.34], [0.39, 0.58], [0.36, 0.59], [0.24, 0.37], [0.12, 0.23]], 0.18, { bevel: 0.008 }), PALE, { at: [0.46 * side, 0, 0.012] });
    b.add(`shin${n}`, block(0.2, 0.05, 0.04, { bevel: 0.01 }), S.hazard, { at: [0.45 * side, 0.69, 0.375], rot: [-0.25, 0, 0] });
    b.add(`shin${n}`, louvres(0.2, 0.2, 4, 0.05), MECH, { at: [0.46 * side, 0.4, -0.2], rot: [-HALF_PI - 0.1, 0, 0] });
    b.add(`shin${n}`, bolts([[0, 0, 0.1], [0, 0, -0.02], [0, 0, -0.14]], 0.022), DARK, { at: [0.64 * side, 0.42, 0.06], rot: [0, 0, -1.45 * side] });
    b.add(`foot${n}`, cylinder(0.11, 0.11, 0.34, 14, 0.02).rotateZ(HALF_PI), MECH, { at: [0.47 * side, 0.21, -0.04] });
    b.add(`foot${n}`, hull([[-0.34, 0], [0.3, 0], [0.32, 0.08], [0.12, 0.22], [-0.2, 0.22], [-0.36, 0.1]], 0.42, { bevel: 0.03, top: 0.72 }), S.armorDark, { at: [0.48 * side, 0, 0] });
    b.add(`foot${n}`, fuse([-0.14, 0, 0.14].map((x) => [hull([[0.24, 0.0], [0.5, 0], [0.5, 0.045], [0.36, 0.12], [0.24, 0.13]], 0.115, { bevel: 0.018, front: 0.85 }), { at: [0.48 * side + x, 0, 0], rot: [0, x * 1.1, 0] }])), S.hull);
    b.add(`foot${n}`, hull([[-0.46, 0], [-0.3, 0], [-0.28, 0.12], [-0.38, 0.1]], 0.2, { bevel: 0.016 }), S.hull, { at: [0.48 * side, 0, 0] });
    b.add(`foot${n}`, block(0.24, 0.025, 0.1, { bevel: 0.008 }), S.hazard, { at: [0.48 * side, 0.175, 0.19], rot: [0.62, 0, 0] });
  }
  // Flanks: cooling ribs, cable looms to the arms, side skirts over the hip axle
  b.add('torso', fuse([0, 1, 2, 3].map((i) => [block(0.05, 0.05, 0.34, { bevel: 0.012 }), { at: [0.435 + i * 0.006, 1.32 + i * 0.08, 0.02] }])), DARK, {}, true);
  b.add('torso', horn([[0.36, 1.78, -0.52], [0.56, 1.86, -0.46], [0.66, 1.74, -0.26]], 0.035, 0.03, 8), S.rubber, {}, true);
  b.add('torso', horn([[0.3, 1.36, -0.6], [0.52, 1.3, -0.5], [0.5, 1.46, -0.3]], 0.03, 0.03, 8), S.hazard, {}, true);
  b.add('hips', hull([[-0.2, -0.2], [0.18, -0.2], [0.22, 0.08], [-0.24, 0.08]], 0.07, { bevel: 0.02 }), S.armorDark, { at: [0.53, 1.03, -0.02], rot: [0, 0, 0.2] }, true);
  b.add('torso', cylinder(0.05, 0.05, 0.12, 10, 0.01), MECH, { at: [0.14, 1.97, 0.2], rot: [0.9, 0, 0] }, true);
  b.add('torso', horn([[-0.42, 1.9, -0.3], [-0.45, 2.25, -0.36], [-0.47, 2.55, -0.46]], 0.014, 0.005, 5), DARK);
  b.add('torso', dome(0.05, 0.05, 10, 0.006), S.lightRed, { at: [0, 1.985, 0.09] });

  const legL = legSolver('thighL', 'shinL', 'footL', [1.0, 0], [0.64, 0.24], [0.22, -0.04]);
  const legR = legSolver('thighR', 'shinR', 'footR', [1.0, 0], [0.64, 0.24], [0.22, -0.04]);

  return b.build({
    height: 2.3, radius: 1.25,
    muzzles: [
      { part: 'outL', at: [0.99, 1.18, 1.18] }, { part: 'outR', at: [-0.99, 1.18, 1.18] },
      { part: 'inL', at: [0.77, 1.18, 1.18] }, { part: 'inR', at: [-0.77, 1.18, 1.18] },
      { part: 'tubeL', at: [0.33, 2.03, 0.78] }, { part: 'tubeR', at: [-0.33, 2.03, 0.78] },
    ],
    exhausts: [{ part: 'torso', at: [0.09, 2.03, -0.62] }, { part: 'torso', at: [-0.09, 2.03, -0.62] }],
  }, (p, s) => {
    const phase = s.stride * 0.56 + s.seed;
    const wave = phase * Math.PI * 2;
    const m = s.move;
    const l = stepCycle(phase, 0.56);
    const r = stepCycle(phase + 0.5, 0.56);
    const breathe = Math.sin(s.time * 1.1 + s.seed * 9) * (1 - m);
    // Four barrels ripple: outer pair, then inner pair
    const outer = kick(s.sinceAttack, 0.4);
    const inner = s.sinceAttack > 0.12 ? kick(s.sinceAttack - 0.12, 0.4) : 0;
    const back = s.sinceAttack > 0.2 ? kick(s.sinceAttack - 0.2, 0.6) * s.alt : 0;
    const shock = outer + inner + back * 1.5;

    // Weight drops onto each planted foot, then the torso follows late
    const hipY = (Math.abs(Math.sin(wave)) * 0.075 - 0.09) * m - 0.02 + breathe * 0.006 - shock * 0.012;
    p.hips.y = hipY;
    p.hips.x = -Math.sin(wave) * 0.06 * m;
    p.hips.rz = -Math.sin(wave) * 0.035 * m;
    p.hips.ry = -Math.cos(wave) * 0.09 * m;
    legL(p, l.lift * 0.22 * m - hipY, l.swing * 0.46 * m, l.lift * 0.22 * m);
    legR(p, r.lift * 0.22 * m - hipY, r.swing * 0.46 * m, r.lift * 0.22 * m);
    const aim = Math.max(-1.3, Math.min(1.3, s.aim)) * s.combat;
    p.torso.ry = aim + Math.cos(wave - 0.4) * 0.12 * m + Math.sin(s.time * 0.3 + s.seed * 11) * 0.1 * (1 - s.combat) * (1 - m);
    p.torso.rx = 0.04 * m + Math.cos(wave * 2 - 0.6) * 0.018 * m + breathe * 0.006 - shock * 0.03;
    p.torso.rz = Math.sin(wave - 0.5) * 0.045 * m;
    p.cockpit.ry = Math.sin(s.time * 0.45 + s.seed * 7) * 0.12 * (1 - s.combat);

    const relaxed = 1 - s.combat;
    p.armL.rx = Math.cos(wave) * 0.13 * m + 0.06 * relaxed + breathe * 0.012 - shock * 0.03;
    p.armR.rx = -Math.cos(wave) * 0.13 * m + 0.06 * relaxed + breathe * 0.012 - shock * 0.03;
    p.foreL.rx = p.foreR.rx = 0.2 * relaxed + shock * 0.012;
    p.foreL.ry = -0.05 * s.combat;
    p.foreR.ry = 0.05 * s.combat;
    p.outL.z = p.outR.z = -outer * 0.24;
    p.inL.z = p.inR.z = -inner * 0.24;
    // Battery rides raised; `alt` levels it to fire with the arms
    p.backL.rx = p.backR.rx = -0.5 * (1 - s.alt) - 0.06 - back * 0.08;
    p.tubeL.z = p.tubeR.z = -0.12 * (1 - s.alt) - back * 0.3;

    if (s.death > 0) {
      const t = clamp01(s.death * 1.3);
      const drop = t * t;
      // Knees buckle first, then the hull settles forward
      p.hips.y = -0.42 * drop;
      p.hips.x = 0;
      p.hips.rx = 0.2 * drop;
      p.hips.rz = 0.1 * drop;
      legL(p, 0.42 * drop, 0.12 * drop, -0.2 * drop);
      legR(p, 0.42 * drop, -0.2 * drop, -0.2 * drop);
      p.torso.rx = 0.38 * drop;
      p.torso.rz = 0.14 * drop;
      p.armL.rx = 0.25 * drop;
      p.armR.rx = 0.45 * drop;
      p.foreL.rx = 0.2 * drop;
      p.foreR.rx = 0.1 * drop;
      p.armL.rz = 0.2 * drop;
      p.backL.rx = 0.2 * drop;
      p.backR.rx = -0.7 * drop;
    }
  });
}
