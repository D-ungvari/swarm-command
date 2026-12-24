import { block, clamp01, cylinder, horn, kick, lathe, lerp, ModelBuilder, plate, ring, S, smooth, sphere, stepCycle, type Model } from '../../kit';
import { AFT, blink, burn, CANOPY, engine, fly, hull, louvres, merge, PALE, row, wing } from './airkit';

/** How far the body rises over the origin when it stands on its legs. */
const STAND = 0.64;

/**
 * Swept-wing fighter whose two engine nacelles are also its legs. alt = 1 folds them down, splays the
 * toes off the nozzles, swings the wings up behind the shoulders and pushes the gatling pods out as arms.
 */
export function viking(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('nose', [0, -0.01, 0.3], 'body')
    .part('wingL', [0.17, 0.07, -0.12], 'body')
    .part('wingR', [-0.17, 0.07, -0.12], 'body')
    .part('gunL', [0.2, -0.01, 0.06], 'body')
    .part('gunR', [-0.2, -0.01, 0.06], 'body')
    .part('spinL', [0.31, -0.06, 0.3], 'gunL')
    .part('spinR', [-0.31, -0.06, 0.3], 'gunR')
    .part('thighL', [0.17, -0.05, -0.12], 'body')
    .part('thighR', [-0.17, -0.05, -0.12], 'body')
    .part('shinL', [0.17, -0.05, -0.38], 'thighL')
    .part('shinR', [-0.17, -0.05, -0.38], 'thighR')
    .part('toeL', [0.17, -0.125, -0.66], 'shinL')
    .part('toeR', [-0.17, -0.125, -0.66], 'shinR')
    .part('heelL', [0.17, 0.035, -0.66], 'shinL')
    .part('heelR', [-0.17, 0.035, -0.66], 'shinR')
    .part('fireL', [0.17, -0.045, -0.7], 'shinL')
    .part('fireR', [-0.17, -0.045, -0.7], 'shinR')
    .part('strobe', [0, 0, 0], 'body');

  // Centre body: dark core, armoured back, cockpit
  b.add('body', hull([
    { z: 0.32, w: 0.09, top: 0.04, bot: -0.09 }, { z: 0.1, w: 0.15, top: 0.07, bot: -0.12 }, { z: -0.25, w: 0.15, top: 0.07, bot: -0.1 }, { z: -0.42, w: 0.09, top: 0.06, bot: -0.03 },
  ], 0.012), S.gunmetal);
  b.add('body', hull([
    { z: 0.32, w: 0.1, top: 0.075, bot: -0.02, ct: [0.045, 0.05] },
    { z: 0.12, w: 0.16, top: 0.12, bot: 0.0, ct: [0.07, 0.07] },
    { z: -0.2, w: 0.165, top: 0.15, bot: 0.0, ct: [0.07, 0.07] },
    { z: -0.44, w: 0.09, top: 0.1, bot: 0.01, ct: [0.04, 0.04] },
  ], 0.014), S.armor);
  b.add('body', hull([
    { z: 0.36, w: 0.035, top: 0.08, bot: 0.02, ct: [0.02, 0.03] },
    { z: 0.24, w: 0.07, top: 0.155, bot: 0.03, ct: [0.03, 0.05] },
    { z: 0.08, w: 0.078, top: 0.19, bot: 0.03, ct: [0.036, 0.055] },
    { z: -0.04, w: 0.06, top: 0.16, bot: 0.03, ct: [0.03, 0.04] },
  ], 0.007), CANOPY);
  b.add('body', block(0.155, 0.02, 0.026, { bevel: 0.006 }), S.steel, { at: [0, 0.173, 0.15], rot: [0.2, 0, 0] });
  b.add('body', block(0.07, 0.05, 0.3, { bevel: 0.014, taper: [0.6, 0.8] }), S.armorDark, { at: [0, 0.165, -0.2] });
  b.add('body', louvres(0.07, 0.14, 5, 0.012), S.steel, { at: [0.1, 0.145, -0.14], rot: [0, 0, -0.45] }, true);
  b.add('body', wing([{ x: 0, y: 0, front: -0.2, back: -0.46, t: 0.035 }, { x: 0.16, y: 0, front: -0.38, back: -0.52, t: 0.02 }, { x: 0.2, y: 0, front: -0.44, back: -0.53, t: 0.01 }]), S.armor, { at: [0.07, 0.12, 0], rot: [0, 0, 1.15] }, true);
  // Intakes flanking the cockpit
  b.add('body', hull([
    { z: 0.2, w: 0.045, top: 0.07, bot: -0.05, ct: [0.015, 0.015] }, { z: -0.1, w: 0.055, top: 0.09, bot: -0.06, ct: [0.02, 0.02] },
  ], 0.008), S.hull, { at: [0.165, 0, 0] }, true);
  b.add('body', block(0.06, 0.09, 0.02, { bevel: 0.006 }), S.frame, { at: [0.165, 0.01, 0.2] }, true);
  b.add('body', block(0.008, 0.02, 0.05, { bevel: 0.002 }), S.lightWarm, { at: [0.215, 0.02, 0.1] }, true);

  // Nose spear; folds down as a chest guard when walking
  b.add('nose', hull([
    { z: 0.84, w: 0.018, top: -0.01, bot: -0.035 }, { z: 0.7, w: 0.05, top: 0.015, bot: -0.055 }, { z: 0.48, w: 0.085, top: 0.05, bot: -0.075 }, { z: 0.3, w: 0.1, top: 0.07, bot: -0.08 },
  ], 0.01), S.armor);
  b.add('nose', hull([{ z: 0.846, w: 0.022, top: -0.005, bot: -0.04 }, { z: 0.72, w: 0.052, top: 0.014, bot: -0.054 }], 0.006), PALE);
  b.add('nose', wing([{ x: 0.06, y: 0, front: 0.62, back: 0.42, t: 0.024 }, { x: 0.2, y: 0, front: 0.46, back: 0.38, t: 0.012 }]), S.armorDark, { at: [0, -0.01, 0] }, true);
  b.add('nose', block(0.03, 0.012, 0.14, { bevel: 0.004 }), S.hazard, { at: [0, 0.052, 0.5], rot: [0.12, 0, 0] });
  b.add('nose', horn([[0, -0.022, 0.83], [0, -0.022, 0.92]], 0.007, 0.002, 5, 2), S.steel);
  b.add('nose', sphere(0.024, 8), S.lightRed, { at: [0, -0.06, 0.62] });

  // Wings with missile boxes on top
  b.add('wingL', cylinder(0.05, 0.05, 0.3, 12), S.steel, { at: [0.19, 0.07, -0.14], rot: AFT }, 'wingR');
  b.add('wingL', wing([
    { x: 0.18, y: 0.07, front: 0.12, back: -0.34, t: 0.075 }, { x: 0.52, y: 0.05, front: -0.14, back: -0.42, t: 0.05 }, { x: 0.88, y: 0.02, front: -0.42, back: -0.56, t: 0.02 },
  ], 0.01), S.armor, {}, 'wingR');
  b.add('wingL', wing([
    { x: 0.62, y: 0.0415, front: -0.216, back: -0.462, t: 0.05 }, { x: 0.68, y: 0.036, front: -0.262, back: -0.482, t: 0.044 },
  ], 0.003), S.hazard, {}, 'wingR');
  b.add('wingL', wing([{ x: 0, y: 0, front: -0.36, back: -0.57, t: 0.024 }, { x: 0.13, y: 0, front: -0.5, back: -0.6, t: 0.01 }]), S.armorDark, { at: [0.87, 0.02, 0], rot: [0, 0, 1.2] }, 'wingR');
  b.add('wingL', plate([[-0.07, -0.045], [0.07, -0.045], [0.07, 0.025], [0.045, 0.05], [-0.045, 0.05], [-0.07, 0.025]], 0.26, 0.01), S.hull, { at: [0.4, 0.13, -0.16] }, 'wingR');
  b.add('wingL', block(0.09, 0.014, 0.14, { bevel: 0.004 }), S.armor, { at: [0.4, 0.183, -0.17] }, 'wingR');
  const cells = [-0.034, 0.034].flatMap((x) => [-0.02, 0.022].map((y) => [x, y] as const));
  b.add('wingL', merge(cells.map(([x, y]) => [block(0.05, 0.034, 0.01, { bevel: 0.004 }), { at: [x, y, 0] }] as const)), S.frame, { at: [0.4, 0.13, -0.03] }, 'wingR');
  b.add('wingL', merge(cells.map(([x, y]) => [cylinder(0.002, 0.011, 0.02, 6, 0), { at: [x, y, 0], rot: AFT }] as const)), S.lightRed, { at: [0.4, 0.13, -0.018] }, 'wingR');

  // Gatling pods: shoulder link, drum, six spinning barrels
  b.add('gunL', cylinder(0.045, 0.045, 0.08, 12), S.steel, { at: [0.21, -0.02, 0.06], rot: [0, 0, Math.PI / 2] }, 'gunR');
  b.add('gunL', block(0.1, 0.05, 0.07, { bevel: 0.012 }), S.gunmetal, { at: [0.26, -0.035, 0.07], rot: [0, 0, -0.35] }, 'gunR');
  b.add('gunL', hull([
    { z: -0.12, w: 0.04, top: -0.02, bot: -0.1 }, { z: -0.02, w: 0.062, top: 0.0, bot: -0.125 }, { z: 0.22, w: 0.062, top: 0.0, bot: -0.125 }, { z: 0.3, w: 0.045, top: -0.015, bot: -0.105 },
  ], 0.01), S.armor, { at: [0.31, 0, 0] }, 'gunR');
  b.add('gunL', cylinder(0.05, 0.05, 0.05, 12), S.brass, { at: [0.31, -0.06, -0.06], rot: [0, 0, Math.PI / 2], scale: [1.35, 1, 1.35] }, 'gunR');
  b.add('gunL', block(0.03, 0.012, 0.12, { bevel: 0.003 }), S.armorDark, { at: [0.31, 0.004, 0.1] }, 'gunR');
  const barrels = merge(Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [cylinder(0.011, 0.011, 0.26, 6, 0), { at: [Math.sin(a) * 0.028, Math.cos(a) * 0.028, 0], rot: AFT }] as const;
  }));
  b.add('spinL', barrels, S.steel, { at: [0.31, -0.06, 0.4] }, 'spinR');
  b.add('spinL', merge([0.36, 0.5].map((z) => [cylinder(0.043, 0.043, 0.022, 12), { at: [0.31, -0.06, z], rot: AFT }] as const)), S.gunmetal, {}, 'spinR');

  // Nacelle legs. Thigh = compressor barrel, shin = burner with the bell, toe and heel = nozzle petals
  b.add('body', cylinder(0.075, 0.075, 0.1, 14), S.steel, { at: [0.17, -0.05, -0.12], rot: [0, 0, Math.PI / 2] }, true);
  b.add('thighL', hull([
    { z: -0.05, w: 0.05, top: 0.01, bot: -0.1 }, { z: -0.12, w: 0.068, top: 0.025, bot: -0.125 }, { z: -0.36, w: 0.062, top: 0.015, bot: -0.115 },
  ], 0.01), S.hull, { at: [0.17, 0, 0] }, 'thighR');
  b.add('thighL', block(0.02, 0.09, 0.18, { bevel: 0.007 }), S.armor, { at: [0.241, -0.05, -0.23] }, 'thighR');
  b.add('thighL', cylinder(0.015, 0.015, 0.2, 7), S.brass, { at: [0.13, -0.128, -0.26], rot: AFT }, 'thighR');
  b.add('shinL', cylinder(0.062, 0.062, 0.155, 14), S.gunmetal, { at: [0.17, -0.05, -0.38], rot: [0, 0, Math.PI / 2] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.36, w: 0.055, top: 0.012, bot: -0.105 }, { z: -0.44, w: 0.085, top: 0.04, bot: -0.135 }, { z: -0.58, w: 0.082, top: 0.035, bot: -0.13 }, { z: -0.63, w: 0.066, top: 0.015, bot: -0.11 },
  ], 0.012), S.armor, { at: [0.17, 0, 0] }, 'shinR');
  b.add('shinL', ring(0.082, 0.012, 16, 5), S.steel, { at: [0.17, -0.047, -0.62], rot: AFT }, 'shinR');
  b.add('shinL', row(0.02, 0.01, 0.02, 3, 0.04), S.gunmetal, { at: [0.17, 0.04, -0.51] }, 'shinR');
  engine(b, 'shinL', 'fireL', [0.17, -0.047, -0.655], 0.072, 0.13, ['shinR', 'fireR']);
  for (const s of [-1, 1]) {
    b.add('toeL', block(0.055, 0.045, 0.2, { bevel: 0.013, taper: [0.8, 0.85] }), S.armorDark, { at: [0.17 + s * 0.036, -0.135, -0.57], rot: [0, s * 0.1, 0] }, 'toeR');
  }
  b.add('toeL', cylinder(0.026, 0.026, 0.13, 10), S.steel, { at: [0.17, -0.125, -0.655], rot: [0, 0, Math.PI / 2] }, 'toeR');
  b.add('heelL', block(0.1, 0.04, 0.12, { bevel: 0.012, taper: [0.8, 0.85] }), S.armorDark, { at: [0.17, 0.045, -0.6] }, 'heelR');
  b.add('heelL', cylinder(0.022, 0.022, 0.11, 10), S.steel, { at: [0.17, 0.035, -0.655], rot: [0, 0, Math.PI / 2] }, 'heelR');
  b.add('strobe', sphere(0.013, 6), S.lightRed, { at: [0, 0.2, -0.34] });
  b.add('body', lathe([[0.03, 0], [0.026, 0.02], [0, 0.024]], 10, true), S.gunmetal, { at: [0, 0.178, -0.34] });

  return b.build({
    height: 0.6, radius: 0.65, hover: 2.6,
    muzzles: [{ part: 'gunL', at: [0.31, -0.06, 0.56] }, { part: 'gunR', at: [-0.31, -0.06, 0.56] }, { part: 'wingL', at: [0.4, 0.13, 0.02] }, { part: 'wingR', at: [-0.4, 0.13, 0.02] }],
    exhausts: [{ part: 'shinL', at: [0.17, -0.047, -0.74] }, { part: 'shinR', at: [-0.17, -0.047, -0.74] }],
  }, (p, s) => {
    const alt = s.alt;
    const air = 1 - alt;
    const legs = smooth(clamp01(alt * 1.5));
    const arms = smooth(clamp01(alt * 1.7 - 0.7));
    const walk = s.move * legs;
    const phase = s.stride * 0.55 + s.seed;
    const flown = s.death > 0 && alt > 0.5;
    if (!flown) fly(p.body, s, 0.2 * air, 0.14 * air, 0.03 * air);
    const recoil = kick(s.sinceAttack, 0.16);
    // Gait: hips dip as weight transfers, body rocks over the planted foot
    p.body.y += legs * STAND - legs * 0.012 - Math.abs(Math.sin(phase * Math.PI * 2)) * 0.03 * walk;
    p.body.rz += Math.sin(phase * Math.PI * 2) * 0.05 * walk;
    p.body.rx += -0.14 * legs + 0.1 * walk - recoil * 0.05 * legs;
    p.body.ry += Math.max(-0.7, Math.min(0.7, s.aim)) * s.combat * legs * 0.6;
    p.nose.rx = arms * 1.12;
    p.nose.z = -arms * 0.12;
    p.nose.y = arms * 0.03;
    const level = -p.body.rx;
    for (const side of [0, 1]) {
      const left = side === 0;
      const sign = left ? 1 : -1;
      const c = stepCycle(phase + side * 0.5);
      // Rest is stretched out behind; -PI/2 is straight down, further is forward
      const thigh = legs * -2.0 - (c.swing * 0.42 + c.lift * 0.35) * walk;
      const shin = legs * 0.88 + c.lift * 0.75 * walk - c.swing * 0.06 * walk;
      const T = left ? p.thighL : p.thighR;
      const K = left ? p.shinL : p.shinR;
      T.rx = thigh + level * legs;
      T.ry = -p.body.ry * legs;
      T.rz = sign * 0.1 * legs;
      T.x = sign * 0.03 * legs;
      K.rx = shin;
      const flat = -(thigh + shin);
      (left ? p.toeL : p.toeR).rx = flat * legs - c.lift * 0.35 * walk;
      (left ? p.heelL : p.heelR).rx = (flat - Math.PI) * legs;
      const W = left ? p.wingL : p.wingR;
      W.rz = sign * (0.95 * legs + Math.sin(s.time * 1.7 + s.seed * 5) * 0.012);
      W.ry = sign * 0.35 * legs;
      W.x = -sign * 0.03 * legs;
      W.z = -0.05 * legs;
      const G = left ? p.gunL : p.gunR;
      G.x = sign * 0.05 * arms;
      G.y = -0.02 * arms;
      G.z = -recoil * 0.04 + arms * 0.04;
      G.rx = arms * (0.1 * (1 - s.combat) + c.swing * 0.12 * walk) + arms * level;
      G.sx = G.sy = G.sz = lerp(1, 1.3, arms);
      const F = left ? p.fireL : p.fireR;
      burn(F, s, side * 3);
      F.sx *= air; F.sy *= air; F.sz *= air;
    }
    // Barrels wind up while engaged
    p.spinL.rz = s.time * (0.4 + (s.combat > 0.3 ? 24 : 0));
    p.spinR.rz = -p.spinL.rz;
    blink(p.strobe, s.time, 1, 0.2);
    if (flown) {
      const f = Math.min(1, s.death * 1.8);
      const e = f * f;
      p.body.rx = -0.14 + e * 0.75;
      p.body.y = STAND - e * 0.36;
      p.body.z = e * 0.12;
      p.body.rz = e * 0.35;
      p.thighL.rx = -2.0 - e * 0.6; p.thighR.rx = -2.0 + e * 0.3;
      p.shinL.rx = 0.88 + e * 0.9; p.shinR.rx = 0.88 + e * 0.5;
      p.nose.rx = 1.12 - e * 1.5;
      p.gunL.rx = -e * 0.7; p.gunR.rx = -e * 1.0;
    }
  });
}
