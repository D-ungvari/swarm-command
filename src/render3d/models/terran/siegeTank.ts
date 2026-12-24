import { block, clamp01, cylinder, horn, kick, lerp, ModelBuilder, S, sphere, tint, type Model } from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hide, hull, louvres, MECH, PALE, piston, rod, stage, turned } from './parts';
import { buildTrack, declareTrack, runTrack, type TrackSpec } from './tracks';

const GUN_Y = 0.71;
const TRACK = { width: 0.29, z0: -0.5, z1: 0.5, y: 0.225, linksPerTurn: 12, pitch: 0.1, roadWheels: 3, parent: 'base' };
const LEFT: TrackSpec = { ...TRACK, name: 'tl', x: 0.5 };
const RIGHT: TrackSpec = { ...TRACK, name: 'tr', x: -0.5 };
const LEFT_PARTS = ['tlTop', 'tlLow', 'tlFront', 'tlBack'] as const;
const RIGHT_PARTS = ['trTop', 'trLow', 'trFront', 'trBack'] as const;
/** Outriggers: name, side, front or back. */
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]] as const;

/** Heavy tank with twin guns; plants four outriggers and telescopes one enormous cannon for siege. */
export function siegeTank(): Model {
  const b = new ModelBuilder();
  b.part('base', [0, 0, 0]);
  declareTrack(b, LEFT);
  declareTrack(b, RIGHT);
  b.part('hull', [0, 0.35, 0], 'base')
    .part('turret', [0, 0.52, -0.1], 'hull')
    .part('cradle', [0, GUN_Y, 0.12], 'turret')
    .part('twinL', [0.115, GUN_Y, 0.2], 'cradle')
    .part('twinR', [-0.115, GUN_Y, 0.2], 'cradle')
    .part('tube', [0, GUN_Y + 0.02, 0.2], 'cradle')
    .part('muzzle', [0, GUN_Y + 0.02, 0.62], 'tube');
  for (const [n, side, end] of LEGS) {
    b.part(`leg${n}`, [0.6 * side, 0.42, 0.4 * end], 'hull')
      .part(`foot${n}`, [0.98 * side, 0.36, 0.4 * end], `leg${n}`);
  }

  buildTrack(b, LEFT);
  buildTrack(b, RIGHT);

  // Chassis: belly, glacis wedge, engine deck
  b.add('base', block(0.68, 0.2, 1.14, { bevel: 0.03 }), DARK, { at: [0, 0.23, 0] });
  b.add('hull', hull([[-0.72, 0.24], [0.56, 0.17], [0.78, 0.29], [0.76, 0.35], [0.4, 0.5], [-0.66, 0.5], [-0.76, 0.42]], 0.72, { bevel: 0.03, top: 0.92 }), S.armor);
  b.add('hull', hull([[0.42, 0.485], [0.7, 0.37], [0.7, 0.395], [0.44, 0.515]], 0.42, { bevel: 0.008 }), PALE);
  b.add('hull', bolts([[-0.16, 0, 0], [0, 0, 0], [0.16, 0, 0]], 0.018), DARK, { at: [0, 0.462, 0.57], rot: [0.42, 0, 0] });
  b.add('hull', hull([[0.7, 0.2], [0.8, 0.24], [0.8, 0.32], [0.7, 0.34]], 0.5, { bevel: 0.014 }), S.hazard);
  b.add('hull', fuse([-0.18, -0.09, 0, 0.09, 0.18].map((x) => [block(0.035, 0.09, 0.012, { bevel: 0.003, shear: [0.04, 0] }), { at: [x - 0.02, 0.28, 0.802] }])), S.frame);
  b.add('hull', block(0.07, 0.045, 0.05, { bevel: 0.01 }), S.lightWarm, { at: [0.29, 0.345, 0.755], rot: [-0.3, 0, 0] }, true);
  b.add('hull', hull([[-0.765, 0.43], [-0.67, 0.5], [-0.46, 0.5], [-0.46, 0.525], [-0.67, 0.525], [-0.79, 0.44]], 0.56, { bevel: 0.008 }), S.hull);
  b.add('hull', louvres(0.42, 0.2, 5, 0.045), DARK, { at: [0, 0.535, -0.58] });
  b.add('hull', turned([[0, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.1], [0.045, 0.11], [0.035, 0.05], [0, 0.05]], 12).rotateY(Math.PI), MECH, { at: [0.22, 0.37, -0.74] }, true);
  b.add('hull', block(0.1, 0.03, 0.015, { bevel: 0.004 }), S.lightRed, { at: [0, 0.37, -0.76] });

  // Fenders cover the top run and carry team colour; the skirts are the folded outriggers
  for (const side of [1, -1]) {
    b.add('hull', hull([[-0.74, 0.34], [-0.7, 0.33], [-0.52, 0.465], [0.5, 0.465], [0.7, 0.34], [0.74, 0.35], [0.54, 0.515], [-0.56, 0.515]], 0.33, { bevel: 0.012 }), S.armor, { at: [0.49 * side, 0, 0] });
    b.add('hull', block(0.2, 0.05, 0.26, { bevel: 0.012 }), S.hull, { at: [0.48 * side, 0.53, -0.34] });
    b.add('hull', louvres(0.15, 0.18, 4, 0.03), DARK, { at: [0.48 * side, 0.56, -0.34] });
    b.add('hull', block(0.17, 0.045, 0.2, { bevel: 0.012 }), S.armorDark, { at: [0.49 * side, 0.53, 0.28] });
    // Unpainted wear plates on the fender noses
    b.add('hull', hull([[0.53, 0.505], [0.71, 0.355], [0.74, 0.36], [0.55, 0.525]], 0.24, { bevel: 0.006 }), S.hull, { at: [0.49 * side, 0, 0] });
    b.add('hull', rod([0.4 * side, 0.545, 0.05], [0.4 * side, 0.545, -0.18], 0.022), S.hazard);
    b.add('hull', bolts([[0, 0, 0.42], [0, 0, 0.12], [0, 0, -0.12], [0, 0, -0.5]], 0.014), MECH, { at: [0.61 * side, 0.513, 0] });
  }

  // Turret: broad wedge cheeks, bustle, hatch
  b.add('turret', cylinder(0.3, 0.33, 0.07, 20, 0.014), DARK, { at: [0, 0.53, -0.1] });
  b.add('turret', hull([[-0.46, 0.6], [-0.42, 0.55], [0.12, 0.55], [0.2, 0.62], [0.17, 0.74], [0.02, 0.86], [-0.34, 0.86], [-0.46, 0.76]], 0.62, { bevel: 0.03, top: 0.74, front: 0.86 }), S.armor);
  for (const side of [1, -1]) {
    b.add('turret', hull([[-0.24, 0.57], [0.2, 0.57], [0.28, 0.64], [0.24, 0.76], [0.02, 0.82], [-0.24, 0.8]], 0.12, { bevel: 0.018, top: 0.7 }), S.armorDark, { at: [0.29 * side, 0, 0], rot: [0, -0.1 * side, 0] });
    b.add('turret', hull([[-0.1, 0.63], [0.12, 0.63], [0.1, 0.75], [-0.1, 0.76]], 0.03, { bevel: 0.008 }), PALE, { at: [0.342 * side, 0, 0], rot: [0, -0.1 * side, -0.17 * -side] });
    // Smoke dischargers
    b.add('turret', fuse([0, 1, 2].map((i) => [cylinder(0.018, 0.018, 0.08, 8, 0.004), { at: [0.3 * side, 0.83, -0.24 + i * 0.045], rot: [0.5, 0, -0.6 * side] }])), DARK);
  }
  b.add('turret', block(0.4, 0.17, 0.14, { bevel: 0.026 }), S.hull, { at: [0, 0.68, -0.5] });
  b.add('turret', louvres(0.3, 0.12, 4, 0.035), DARK, { at: [0, 0.68, -0.57], rot: [-HALF_PI, 0, 0] });
  b.add('turret', cylinder(0.085, 0.095, 0.05, 14, 0.012), MECH, { at: [0.13, 0.875, -0.2] });
  b.add('turret', cylinder(0.07, 0.07, 0.025, 14, 0.01), S.hazard, { at: [0.13, 0.905, -0.2] });
  b.add('turret', block(0.12, 0.05, 0.13, { bevel: 0.014, taper: [0.8, 0.7] }), DARK, { at: [-0.14, 0.88, -0.12] });
  b.add('turret', block(0.07, 0.025, 0.012, { bevel: 0.003 }), S.lightBlue, { at: [-0.14, 0.885, -0.057], rot: [-0.25, 0, 0] });
  b.add('turret', block(0.26, 0.02, 0.1, { bevel: 0.006 }), PALE, { at: [0, 0.865, -0.32] });
  b.add('turret', horn([[-0.2, 0.84, -0.4], [-0.2, 1.02, -0.42], [-0.21, 1.18, -0.46]], 0.009, 0.004, 5), DARK);
  b.add('turret', sphere(0.012, 6), S.lightRed, { at: [-0.21, 1.18, -0.46] });

  // Mantlet, twin guns, and the siege tube between them
  b.add('cradle', hull([[-0.12, 0.61], [0.18, 0.62], [0.24, 0.67], [0.24, 0.77], [0.18, 0.83], [-0.1, 0.84]], 0.4, { bevel: 0.022, front: 0.9 }), S.hull, { at: [0, 0, 0.05] });
  b.add('cradle', block(0.41, 0.035, 0.05, { bevel: 0.01 }), S.hazard, { at: [0, 0.725, 0.275] });
  for (const [side, n] of [[1, 'twinL'], [-1, 'twinR']] as const) {
    b.add(n, turned([
      [0, 0], [0.062, 0], [0.062, 0.16], [0.05, 0.18], [0.043, 0.2], [0.043, 0.5], [0.06, 0.51], [0.06, 0.56], [0.05, 0.57],
      [0.05, 0.58], [0.06, 0.59], [0.06, 0.64], [0.052, 0.65], [0.03, 0.65], [0.028, 0.56], [0, 0.56],
    ], 14), MECH, { at: [0.115 * side, GUN_Y, 0.22] });
    b.add(n, turned([[0.063, 0], [0.068, 0.006], [0.068, 0.05], [0.063, 0.056]], 14), S.armor, { at: [0.115 * side, GUN_Y, 0.3] });
  }
  const y = GUN_Y + 0.02;
  b.add('tube', turned([[0, 0], [0.125, 0], [0.125, 0.12], [0.11, 0.14], [0.105, 0.42], [0.12, 0.43], [0.12, 0.5], [0.1, 0.52], [0, 0.52]], 18), MECH, { at: [0, y, 0.2] });
  b.add('tube', fuse([0, 1, 2, 3].map((i) => [turned([[0.108, 0], [0.12, 0.006], [0.12, 0.022], [0.108, 0.028]], 18), { at: [0, y, 0.37 + i * 0.055] }])), DARK);
  b.add('tube', block(0.09, 0.05, 0.4, { bevel: 0.012 }), S.armor, { at: [0, y + 0.115, 0.42] });
  b.add('tube', rod([0.115, y - 0.06, 0.25], [0.105, y - 0.06, 0.68], 0.026), S.hazard);
  b.add('tube', rod([-0.115, y - 0.06, 0.25], [-0.105, y - 0.06, 0.68], 0.026), S.hazard);
  b.add('muzzle', turned([
    [0, 0], [0.088, 0], [0.088, 0.06], [0.078, 0.08], [0.072, 0.5], [0.1, 0.52], [0.108, 0.55], [0.108, 0.6], [0.085, 0.61], [0.085, 0.64],
    [0.108, 0.65], [0.108, 0.7], [0.085, 0.71], [0.085, 0.74], [0.108, 0.75], [0.108, 0.8], [0.095, 0.82], [0.058, 0.82], [0.052, 0.62], [0, 0.62],
  ], 18), PALE, { at: [0, y, 0.68] });
  b.add('muzzle', turned([[0.079, 0], [0.09, 0.008], [0.09, 0.07], [0.079, 0.078]], 18), S.armor, { at: [0, y, 0.94] });
  b.add('muzzle', turned([[0, 0], [0.05, 0], [0, 0.004]], 14), tint(S.lightWarm, 0xff8a3a, { glow: 1.2 }), { at: [0, y, 1.302] });

  // Outriggers, authored deployed: a boxed arm, a ram, and a wide spade foot
  for (const [n, side, end] of LEGS) {
    const z = 0.4 * end;
    b.add(`leg${n}`, cylinder(0.075, 0.075, 0.14, 12, 0.014), MECH, { at: [0.62 * side, 0.41, z] });
    b.add(`leg${n}`, beam([0.63 * side, 0.43, z], [0.98 * side, 0.38, z], 0.15, 0.1, { bevel: 0.022 }), S.armor);
    b.add(`leg${n}`, beam([0.7 * side, 0.475, z], [0.92 * side, 0.445, z], 0.07, 0.03, { bevel: 0.008 }), PALE);
    b.add(`leg${n}`, bolts([[0.68 * side, 0.475, z + 0.05], [0.68 * side, 0.475, z - 0.05]], 0.013), DARK);
    const [sleeve, shaft] = piston([0.66 * side, 0.36, z], [0.95 * side, 0.22, z], 0.03);
    b.add(`leg${n}`, sleeve, MECH);
    b.add(`leg${n}`, shaft, PALE);
    b.add(`foot${n}`, cylinder(0.058, 0.058, 0.19, 12, 0.012).rotateX(HALF_PI), DARK, { at: [0.98 * side, 0.36, z] });
    b.add(`foot${n}`, beam([0.98 * side, 0.36, z], [1.0 * side, 0.1, z], 0.1, 0.085, { bevel: 0.018 }), S.hull);
    b.add(`foot${n}`, block(0.24, 0.05, 0.25, { bevel: 0.016, taper: [0.72, 0.72] }), DARK, { at: [1.0 * side, 0.075, z] });
    b.add(`foot${n}`, block(0.26, 0.05, 0.27, { bevel: 0.01 }), S.hazard, { at: [1.0 * side, 0.027, z] });
  }

  return b.build({
    height: 1.0, radius: 0.8,
    muzzles: [
      { part: 'twinL', at: [0.115, GUN_Y, 0.9] }, { part: 'twinR', at: [-0.115, GUN_Y, 0.9] },
      { part: 'muzzle', at: [0, y, 1.54] },
    ],
    exhausts: [{ part: 'hull', at: [0.22, 0.37, -0.86] }, { part: 'hull', at: [-0.22, 0.37, -0.86] }],
  }, (p, s) => {
    const a = clamp01(s.alt);
    const swing = stage(a, 0, 0.42);
    const plant = stage(a, 0.28, 0.62);
    const jack = stage(a, 0.55, 0.75);
    const extend = stage(a, 0.5, 1);
    const tankShot = kick(s.sinceAttack, 0.28) * (1 - a);
    const tankShot2 = s.sinceAttack > 0.09 ? kick(s.sinceAttack - 0.09, 0.28) * (1 - a) : 0;
    // The big gun slams back at once and creeps home over a second
    const blast = kick(s.sinceAttack, 1.1) * a;
    const slam = kick(s.sinceAttack, 0.35) * a;

    runTrack(p, LEFT, LEFT_PARTS, s.stride);
    runTrack(p, RIGHT, RIGHT_PARTS, s.stride);

    const c = Math.cos(s.aim) * s.combat;
    const d = Math.sin(s.aim) * s.combat;
    const rumble = Math.sin(s.stride * 13 + s.seed * 9) * 0.006 * s.move + Math.sin(s.time * 31) * 0.0012;
    p.hull.y = 0.05 * jack + rumble - slam * 0.035;
    p.hull.rx = Math.sin(s.stride * 4.1) * 0.014 * s.move - (tankShot + tankShot2) * 0.022 * c - slam * 0.075 * c;
    p.hull.rz = Math.sin(s.stride * 3.3 + 1) * 0.01 * s.move + (tankShot + tankShot2) * 0.022 * d + slam * 0.075 * d + s.turn * 0.012;
    p.base.z = -slam * 0.03 * c;

    p.turret.ry = s.aim * s.combat + (1 - s.combat) * Math.sin(s.time * 0.35 + s.seed * 12) * 0.22 * (1 - s.move) * (1 - a);
    p.turret.z = -slam * 0.05;
    p.cradle.rx = -0.52 * extend - (tankShot + tankShot2) * 0.02 - slam * 0.05;
    p.cradle.y = 0.07 * extend;
    p.twinL.z = -tankShot * 0.16 - 0.1 * extend;
    p.twinR.z = -tankShot2 * 0.16 - 0.1 * extend;
    p.twinL.sz = p.twinR.sz = 1 - 0.62 * extend;
    p.tube.sz = lerp(0.3, 1, extend);
    p.tube.z = -blast * 0.22;
    p.muzzle.z = -0.38 * (1 - extend) - blast * 0.32;
    hide(p, 'muzzle', a > 0.45 ? 1 : 0);

    for (const [n, side, end] of LEGS) {
      const leg = p[`leg${n}`];
      const foot = p[`foot${n}`];
      // Folded: arm lies along the skirt, foot tucked beneath it. Deployed: splayed to the corner
      leg.ry = lerp(HALF_PI, -0.38, swing) * side * end;
      leg.rz = (lerp(0.02, 0.14 - 0.14 * plant, swing)) * side;
      leg.x = 0.03 * side * (1 - swing);
      foot.rz = -HALF_PI * 1.02 * (1 - plant) * side;
      // The hull rises on the jacks while the spades stay on the ground
      foot.y = -0.05 * jack - rumble * jack + slam * 0.035;
    }

    if (s.death > 0) {
      const t = clamp01(s.death * 2.5);
      const hop = Math.sin(t * Math.PI);
      // Slumps onto one broken track
      p.base.rz = 0.09 * t;
      p.base.rx = -0.04 * t;
      p.base.y = 0.03 * t;
      p.tlFront.x = 0.05 * t;
      p.tlFront.rz = 0.12 * t;
      p.turret.y = hop * 0.28 + 0.02 * t;
      p.turret.x = 0.12 * t;
      p.turret.rz = -0.24 * t;
      p.turret.ry += 0.5 * t;
      p.cradle.rx = 0.22 * t * (1 - a) - 0.2 * a;
    }
  });
}
