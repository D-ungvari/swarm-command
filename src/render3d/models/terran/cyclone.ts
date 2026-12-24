import { block, clamp01, cylinder, horn, kick, ModelBuilder, S, sphere, tint, type Model } from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hub, hull, louvres, MECH, PALE, piston, rod, turned, tyre } from './parts';

const R = 0.225;
const WARHEAD = tint(S.lightRed, 0xe03a20, { glow: 0.5, rough: 0.35 });
const LOCK = tint(S.lightRed, 0xff1a10, { glow: 1.5 });

/** Four-wheeled missile truck: raised cab, armoured fenders, and a tall twin-box launcher with a tracking dish. */
export function cyclone(): Model {
  const b = new ModelBuilder();
  b.part('chassis', [0, 0.24, 0])
    .part('turret', [0, 0.56, -0.2], 'chassis')
    .part('cradle', [0, 0.74, -0.2], 'turret')
    .part('podL', [0.22, 0.76, -0.1], 'cradle')
    .part('podR', [-0.22, 0.76, -0.1], 'cradle')
    .part('dish', [0, 0.96, -0.24], 'cradle');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`wheelF${n}`, [0.45 * side, R, 0.43]).part(`wheelR${n}`, [0.45 * side, R, -0.43]);
  }

  // Frame and boat-shaped hull
  b.add('chassis', block(0.4, 0.13, 1.16, { bevel: 0.025 }), DARK, { at: [0, 0.23, 0] });
  for (const z of [0.43, -0.43]) {
    b.add('chassis', rod([-0.4, R, z], [0.4, R, z], 0.045, 10), MECH);
    b.add('chassis', beam([0.16, 0.34, z - 0.12], [0.36, 0.24, z - 0.02], 0.05, 0.05), S.hazard, {}, true);
  }
  b.add('chassis', hull([[-0.68, 0.3], [-0.6, 0.24], [0.5, 0.24], [0.69, 0.29], [0.7, 0.36], [0.56, 0.43], [0.36, 0.44], [0.24, 0.5], [-0.6, 0.5], [-0.7, 0.42]], 0.5, { bevel: 0.028, top: 0.92 }), S.hull);
  // Flank lockers between the wheels
  b.add('chassis', hull([[-0.17, 0.2], [0.17, 0.2], [0.14, 0.45], [-0.14, 0.45]], 0.17, { bevel: 0.018, top: 0.8 }), S.hull, { at: [0.33, 0, 0] }, true);
  b.add('chassis', block(0.02, 0.1, 0.16, { bevel: 0.006 }), S.hazard, { at: [0.412, 0.32, 0], rot: [0, 0, 0.12] }, true);
  b.add('chassis', louvres(0.1, 0.18, 4, 0.03), DARK, { at: [0.33, 0.455, 0] }, true);

  // Cab: angular greenhouse pushed to the nose
  b.add('chassis', hull([[0.14, 0.44], [0.6, 0.41], [0.63, 0.45], [0.46, 0.63], [0.2, 0.66], [0.12, 0.6]], 0.42, { bevel: 0.022, top: 0.78 }), S.armor);
  b.add('chassis', hull([[0.0, 0], [0.155, -0.16], [0.17, -0.15], [0.015, 0.01]], 0.29, { bevel: 0.005, top: 0.84 }), tint(S.glass, 0x1d5f86, { glow: 0.14 }), { at: [0, 0.622, 0.457] });
  b.add('chassis', hull([[0.24, 0.48], [0.46, 0.46], [0.4, 0.59], [0.26, 0.6]], 0.02, { bevel: 0.005 }), tint(S.glass, 0x1d5f86, { glow: 0.14 }), { at: [0.187, 0, 0], rot: [0, 0, 0.21] }, true);
  b.add('chassis', block(0.22, 0.025, 0.14, { bevel: 0.008 }), PALE, { at: [0, 0.655, 0.32], rot: [0.1, 0, 0] });
  b.add('chassis', fuse([-0.09, -0.03, 0.03, 0.09].map((x) => [cylinder(0.02, 0.024, 0.03, 8, 0.004).rotateX(HALF_PI), { at: [x, 0.685, 0.39] }])), DARK);
  b.add('chassis', fuse([-0.09, -0.03, 0.03, 0.09].map((x) => [cylinder(0.016, 0.016, 0.008, 8, 0).rotateX(HALF_PI), { at: [x, 0.685, 0.408] }])), S.lightWarm);

  b.add('chassis', hull([[-0.56, 0.49], [-0.38, 0.49], [-0.4, 0.52], [-0.54, 0.52]], 0.34, { bevel: 0.008 }), S.armor);
  // Nose: winch, bull bar, lamps
  b.add('chassis', hull([[0.66, 0.2], [0.74, 0.24], [0.74, 0.33], [0.66, 0.37]], 0.44, { bevel: 0.014 }), S.hazard);
  b.add('chassis', fuse([-0.15, -0.075, 0, 0.075, 0.15].map((x) => [block(0.03, 0.085, 0.012, { bevel: 0.003, shear: [0.035, 0] }), { at: [x - 0.017, 0.285, 0.742] }])), S.frame);
  b.add('chassis', block(0.07, 0.04, 0.03, { bevel: 0.008 }), S.lightWarm, { at: [0.17, 0.4, 0.655], rot: [-0.6, 0, 0] }, true);

  // Tail: generator, coolers
  b.add('chassis', block(0.4, 0.15, 0.14, { bevel: 0.02 }), S.hull, { at: [0, 0.44, -0.66] });
  b.add('chassis', louvres(0.3, 0.11, 4, 0.035), DARK, { at: [0, 0.44, -0.73], rot: [-HALF_PI, 0, 0] });
  b.add('chassis', horn([[0.17, 0.48, -0.66], [0.2, 0.6, -0.68], [0.2, 0.68, -0.72]], 0.03, 0.034, 8), DARK, {}, true);
  b.add('chassis', block(0.05, 0.025, 0.012, { bevel: 0.003 }), S.lightRed, { at: [0.17, 0.35, -0.7] }, true);

  // Slab fenders over fat wheels
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    for (const [w, z] of [[`wheelF${n}`, 0.43], [`wheelR${n}`, -0.43]] as const) {
      const f = Math.sign(z);
      b.add(w, tyre(R, 0.2, 8), S.rubber, { at: [0.46 * side, R, z] });
      b.add(w, hub(R * 0.62, 0.18), MECH, { at: [0.468 * side, R, z], rot: [0, side > 0 ? 0 : Math.PI, 0] });
      const arch = ([[-0.24, 0.29], [-0.15, 0.44], [0.12, 0.45], [0.255, 0.31], [0.275, 0.33], [0.14, 0.5], [-0.16, 0.49], [-0.265, 0.31]] as const);
      const outline = f > 0 ? arch : [...arch].reverse().map(([q, y]) => [-q, y] as const);
      b.add('chassis', hull(outline, 0.24, { bevel: 0.01 }), S.armor, { at: [0.45 * side, 0, z] });
      b.add('chassis', block(0.12, 0.018, 0.17, { bevel: 0.006 }), PALE, { at: [0.46 * side, 0.498, z], rot: [-0.03 * f, 0, 0] });
      b.add('chassis', bolts([[0.075, 0, 0.1], [-0.075, 0, 0.1], [0.075, 0, -0.1], [-0.075, 0, -0.1]], 0.012), DARK, { at: [0.45 * side, 0.494, z] });
    }
  }

  // Launcher base and yoke
  b.add('turret', cylinder(0.2, 0.23, 0.07, 18, 0.014), DARK, { at: [0, 0.53, -0.2] });
  b.add('turret', hull([[-0.16, 0.55], [0.14, 0.55], [0.17, 0.62], [0.08, 0.74], [-0.1, 0.74], [-0.18, 0.64]], 0.2, { bevel: 0.02, top: 0.8 }), S.hull, { at: [0, 0, -0.2] });
  b.add('turret', block(0.05, 0.03, 0.02, { bevel: 0.005 }), S.lightBlue, { at: [0, 0.62, -0.02] });
  b.add('cradle', cylinder(0.05, 0.05, 0.36, 12, 0.01).rotateZ(HALF_PI), MECH, { at: [0, 0.74, -0.2] });
  b.add('cradle', hull([[-0.13, 0.68], [0.12, 0.68], [0.18, 0.74], [0.12, 0.86], [-0.12, 0.88]], 0.13, { bevel: 0.016, top: 0.8 }), S.armorDark, { at: [0, 0, -0.2] });
  // Lock-on emitter between the boxes
  b.add('cradle', turned([[0, 0], [0.04, 0], [0.045, 0.02], [0.045, 0.1], [0.034, 0.12], [0.03, 0.09], [0, 0.09]], 12), DARK, { at: [0, 0.77, -0.04] });
  b.add('cradle', sphere(0.026, 10), LOCK, { at: [0, 0.77, 0.055] });
  b.add('turret', piston([0.06, 0.6, -0.36], [0.06, 0.74, -0.31], 0.022)[0], MECH, {}, true);

  for (const [side, n] of [[1, 'podL'], [-1, 'podR']] as const) {
    const x = 0.225 * side;
    // Box with open tubes on both ends, six rounds each
    b.add(n, hull([[-0.27, 0.67], [0.2, 0.67], [0.23, 0.7], [0.23, 0.87], [0.17, 0.9], [-0.22, 0.9], [-0.27, 0.86]], 0.21, { bevel: 0.02 }), S.armor, { at: [x, 0, -0.1] });
    b.add(n, block(0.235, 0.05, 0.06, { bevel: 0.012 }), PALE, { at: [x, 0.9, 0.07] });
    b.add(n, block(0.225, 0.26, 0.035, { bevel: 0.012 }), DARK, { at: [x, 0.785, 0.125] });
    b.add(n, block(0.23, 0.245, 0.03, { bevel: 0.01 }), S.hazard, { at: [x, 0.785, -0.24] });
    b.add(n, block(0.12, 0.018, 0.2, { bevel: 0.006 }), S.armorDark, { at: [x, 0.905, -0.11] });
    b.add(n, block(0.02, 0.12, 0.28, { bevel: 0.007 }), S.hull, { at: [x + 0.108 * side, 0.785, -0.08] });
    const cells: Array<readonly [number, number]> = [];
    for (const cx of [-0.05, 0.05]) for (const cy of [-0.073, 0, 0.073]) cells.push([x + cx, 0.785 + cy]);
    b.add(n, fuse(cells.map(([cx, cy]) => [turned([[0.03, 0], [0.041, 0], [0.041, 0.035], [0.03, 0.035], [0.03, 0]], 10), { at: [cx, cy, 0.13] }])), MECH);
    b.add(n, fuse(cells.map(([cx, cy]) => [turned([[0, 0], [0.027, 0], [0.024, 0.016], [0, 0.05]], 8), { at: [cx, cy, 0.142] }])), WARHEAD);
    b.add(n, fuse(cells.map(([cx, cy]) => [cylinder(0.028, 0.022, 0.03, 8, 0).rotateX(HALF_PI), { at: [cx, cy, -0.255] }])), S.frame);
  }

  // Tracking dish spins slowly on a mast
  b.add('cradle', cylinder(0.018, 0.026, 0.1, 8), DARK, { at: [0, 0.91, -0.24] });
  b.add('dish', hull([[-0.02, -0.03], [0.02, -0.045], [0.035, 0.05], [0.0, 0.06]], 0.17, { bevel: 0.007, top: 0.8 }), PALE, { at: [0, 0.99, -0.24] });
  b.add('dish', rod([0, 0.97, -0.22], [0, 1.0, -0.15], 0.008), DARK);
  b.add('dish', sphere(0.014, 8), LOCK, { at: [0, 1.0, -0.15] });

  return b.build({
    height: 1.02, radius: 0.7,
    muzzles: [{ part: 'podL', at: [0.225, 0.785, 0.2] }, { part: 'podR', at: [-0.225, 0.785, 0.2] }],
    exhausts: [{ part: 'chassis', at: [0.2, 0.7, -0.73] }, { part: 'chassis', at: [-0.2, 0.7, -0.73] }],
  }, (p, s) => {
    const lean = Math.max(-1, Math.min(1, s.turn * 0.3));
    const spin = s.stride / R;
    p.wheelFL.rx = p.wheelFR.rx = p.wheelRL.rx = p.wheelRR.rx = spin;
    p.wheelFL.ry = p.wheelFR.ry = lean * 0.4;
    p.wheelRL.ry = p.wheelRR.ry = -lean * 0.2;
    // Pods ripple left then right
    const shotL = kick(s.sinceAttack, 0.35);
    const shotR = s.sinceAttack > 0.13 ? kick(s.sinceAttack - 0.13, 0.35) : 0;
    const both = shotL + shotR;
    p.chassis.y = Math.sin(s.stride * 6.1 + s.seed * 6) * 0.01 * s.move + Math.sin(s.time * 28) * 0.001;
    p.chassis.rx = Math.sin(s.stride * 3.7) * 0.014 * s.move - both * 0.025 * Math.cos(s.aim) * s.combat;
    p.chassis.rz = lean * 0.07 + Math.sin(s.stride * 4.7) * 0.01 * s.move + both * 0.02 * Math.sin(s.aim) * s.combat;
    p.turret.ry = s.aim * s.combat + Math.sin(s.time * 0.4 + s.seed * 15) * 0.3 * (1 - s.combat) * (1 - s.move);
    p.cradle.rx = -0.05 - 0.17 * s.combat;
    p.podL.z = -shotL * 0.1;
    p.podR.z = -shotR * 0.1;
    p.dish.ry = s.combat > 0.5 ? 0 : s.time * 1.6 + s.seed * 6;
    if (s.death > 0) {
      const t = clamp01(s.death * 2.4);
      const hop = Math.sin(t * Math.PI);
      p.chassis.y = hop * 0.12 - 0.1 * t;
      p.chassis.rz = -0.13 * t;
      p.turret.y = hop * 0.16;
      p.turret.rx = 0.25 * t;
      p.podL.rz = -0.5 * t;
      p.podL.y = -0.12 * t;
      p.podL.x = 0.06 * t;
      p.wheelFL.rz = 0.7 * t;
      p.wheelFL.x = 0.08 * t;
      p.wheelRR.rz = 0.6 * t;
      p.wheelRR.x = -0.06 * t;
      p.wheelFR.rz = -0.3 * t;
    }
  });
}
