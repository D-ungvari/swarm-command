import { block, cylinder, horn, kick, lathe, lerp, ModelBuilder, plate, ring, S, smooth, sphere, clamp01, type Model } from '../../kit';
import { AFT, blink, burn, CANOPY, engine, fly, hull, louvres, merge, PALE, row, wing } from './airkit';

/** Broad-shouldered gunship built around one siege cannon; deployed, the wings swing up and the gun hangs down. */
export function liberator(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('wingL', [0.26, 0.04, -0.12], 'body')
    .part('wingR', [-0.26, 0.04, -0.12], 'body')
    .part('tipL', [0.62, 0.05, -0.14], 'wingL')
    .part('tipR', [-0.62, 0.05, -0.14], 'wingR')
    .part('fireL', [0.42, 0.04, -0.56], 'wingL')
    .part('fireR', [-0.42, 0.04, -0.56], 'wingR')
    .part('gun', [0, -0.12, 0.0], 'body')
    .part('barrel', [0, -0.16, 0.5], 'gun')
    .part('charge', [0, -0.16, 0.3], 'gun')
    .part('legL', [0.15, -0.12, -0.32], 'body')
    .part('legR', [-0.15, -0.12, -0.32], 'body')
    .part('strobe', [0, 0, 0], 'tipL');

  // Core hull: dark chassis, stepped armour, short hooded cockpit
  b.add('body', hull([
    { z: 0.42, w: 0.14, top: 0.06, bot: -0.08 },
    { z: 0.2, w: 0.24, top: 0.1, bot: -0.12 },
    { z: -0.4, w: 0.25, top: 0.1, bot: -0.12 },
    { z: -0.62, w: 0.16, top: 0.07, bot: -0.05 },
  ], 0.014), S.gunmetal);
  b.add('body', hull([
    { z: 0.36, w: 0.13, top: 0.12, bot: 0.02, ct: [0.05, 0.05] },
    { z: 0.14, w: 0.25, top: 0.2, bot: 0.0, ct: [0.09, 0.08] },
    { z: -0.36, w: 0.26, top: 0.2, bot: 0.0, ct: [0.09, 0.08] },
    { z: -0.58, w: 0.16, top: 0.13, bot: 0.02, ct: [0.06, 0.05] },
  ], 0.018), S.armor);
  b.add('body', hull([
    { z: 0.68, w: 0.05, top: 0.02, bot: -0.05, ct: [0.02, 0.02] },
    { z: 0.54, w: 0.12, top: 0.07, bot: -0.08, ct: [0.05, 0.05] },
    { z: 0.32, w: 0.17, top: 0.11, bot: -0.1, ct: [0.06, 0.06] },
  ], 0.014), S.armor);
  b.add('body', hull([
    { z: 0.56, w: 0.05, top: 0.085, bot: 0.02, ct: [0.025, 0.03] },
    { z: 0.42, w: 0.095, top: 0.165, bot: 0.02, ct: [0.04, 0.06] },
    { z: 0.26, w: 0.1, top: 0.21, bot: 0.02, ct: [0.045, 0.06] },
  ], 0.009), CANOPY);
  b.add('body', block(0.2, 0.026, 0.04, { bevel: 0.008 }), S.steel, { at: [0, 0.178, 0.38], rot: [0.35, 0, 0] });
  b.add('body', block(0.22, 0.06, 0.1, { bevel: 0.016, taper: [0.85, 0.7] }), S.armorDark, { at: [0, 0.205, 0.22] });
  // Spine: ammunition drum feeding the cannon, louvres
  b.add('body', cylinder(0.095, 0.095, 0.24, 16), S.steel, { at: [0, 0.2, -0.06], rot: [0, 0, Math.PI / 2] });
  b.add('body', merge([-0.07, 0, 0.07].map((x) => [ring(0.097, 0.009, 16, 5), { at: [x, 0, 0], rot: [0, 0, Math.PI / 2] }] as const)), S.brass, { at: [0, 0.2, -0.06] });
  b.add('body', block(0.08, 0.05, 0.12, { bevel: 0.012 }), S.gunmetal, { at: [0, 0.225, 0.08] });
  b.add('body', block(0.26, 0.012, 0.2, { bevel: 0.004 }), S.frame, { at: [0, 0.2, -0.3] });
  b.add('body', louvres(0.23, 0.18, 6, 0.018), S.steel, { at: [0, 0.208, -0.3] });
  b.add('body', block(0.02, 0.02, 0.16, { bevel: 0.005 }), S.lightBlue, { at: [0.155, 0.202, -0.3], scale: [0.6, 0.5, 1] }, true);
  // Tail booms
  b.add('body', hull([
    { z: -0.3, w: 0.05, top: 0.1, bot: 0.0 }, { z: -0.8, w: 0.035, top: 0.08, bot: 0.01 },
  ]), S.armorDark, { at: [0.17, 0.02, 0] }, true);
  b.add('body', wing([
    { x: 0, y: 0, front: -0.56, back: -0.84, t: 0.045 }, { x: 0.17, y: 0, front: -0.72, back: -0.92, t: 0.026 }, { x: 0.22, y: 0, front: -0.8, back: -0.94, t: 0.014 },
  ]), S.armor, { at: [0.17, 0.1, 0], rot: [0, 0, 1.3] }, true);
  b.add('body', wing([{ x: -0.17, y: 0, front: -0.64, back: -0.8, t: 0.03 }, { x: 0.17, y: 0, front: -0.64, back: -0.8, t: 0.03 }]), S.hull, { at: [0, 0.07, 0] });

  // Wings: thick shoulder, engine pod, armoured tip
  b.add('wingL', cylinder(0.085, 0.085, 0.1, 14), S.steel, { at: [0.27, 0.04, -0.12], rot: [0, 0, Math.PI / 2] }, 'wingR');
  b.add('wingL', wing([
    { x: 0.27, y: 0.05, front: 0.2, back: -0.42, t: 0.15 },
    { x: 0.6, y: 0.05, front: 0.06, back: -0.38, t: 0.1 },
  ], 0.014), S.armor, {}, 'wingR');
  b.add('wingL', block(0.14, 0.02, 0.18, { bevel: 0.007 }), S.armorDark, { at: [0.42, 0.115, -0.02], rot: [0.12, 0, -0.07] }, 'wingR');
  b.add('wingL', row(0.02, 0.012, 0.1, 5, 0.032, 0), S.gunmetal, { at: [0.42, 0.13, -0.02], rot: [0.12, 0, -0.07] }, 'wingR');
  b.add('wingL', hull([
    { z: 0.02, w: 0.05, top: 0.1, bot: -0.04 }, { z: -0.1, w: 0.1, top: 0.16, bot: -0.08 }, { z: -0.38, w: 0.1, top: 0.15, bot: -0.08 },
  ], 0.012), PALE, { at: [0.42, 0, -0.03] }, 'wingR');
  engine(b, 'wingL', 'fireL', [0.42, 0.035, -0.48], 0.095, 0.2, ['wingR', 'fireR']);
  b.add('tipL', wing([
    { x: 0.61, y: 0.05, front: 0.13, back: -0.44, t: 0.11 },
    { x: 0.8, y: 0.02, front: 0.0, back: -0.44, t: 0.06 },
    { x: 0.92, y: -0.02, front: -0.18, back: -0.46, t: 0.03 },
  ], 0.01), S.armor, {}, 'tipR');
  b.add('tipL', wing([
    { x: 0.7, y: 0.036, front: 0.085, back: -0.452, t: 0.093 }, { x: 0.745, y: 0.029, front: 0.055, back: -0.452, t: 0.084 },
  ], 0.004), S.hazard, {}, 'tipR');
  b.add('wingL', cylinder(0.068, 0.068, 0.5, 12), S.steel, { at: [0.61, 0.05, -0.15], rot: AFT }, 'wingR');
  b.add('wingL', cylinder(0.075, 0.075, 0.09, 12), S.gunmetal, { at: [0.61, 0.05, 0.0], rot: AFT }, 'wingR');
  // Anti-air missile racks under the tips
  b.add('tipL', plate([[-0.05, -0.03], [0.05, -0.03], [0.06, 0.03], [-0.06, 0.03]], 0.26, 0.01), S.hull, { at: [0.7, -0.04, 0.02] }, 'tipR');
  b.add('tipL', merge([-0.028, 0.028].map((x) => [cylinder(0.004, 0.018, 0.05, 8, 0), { at: [x, 0, 0], rot: AFT }] as const)), S.lightRed, { at: [0.7, -0.04, 0.165] }, 'tipR');
  b.add('strobe', sphere(0.015, 6), S.lightGreen, { at: [0.915, -0.015, -0.3] });

  // Siege cannon: breech, recoil sleeves, long finned barrel with a glowing coil
  b.add('body', block(0.24, 0.07, 0.3, { bevel: 0.016 }), S.steel, { at: [0, -0.12, 0.0] });
  b.add('gun', cylinder(0.09, 0.09, 0.2, 16), S.gunmetal, { at: [0, -0.14, 0.0], rot: [0, 0, Math.PI / 2] });
  b.add('gun', hull([
    { z: -0.24, w: 0.07, top: -0.09, bot: -0.22 }, { z: -0.1, w: 0.1, top: -0.07, bot: -0.25 }, { z: 0.26, w: 0.09, top: -0.08, bot: -0.24 }, { z: 0.34, w: 0.06, top: -0.1, bot: -0.21 },
  ], 0.012), PALE);
  b.add('gun', block(0.022, 0.08, 0.34, { bevel: 0.007 }), S.armor, { at: [0.1, -0.16, 0.1] }, true);
  b.add('gun', cylinder(0.02, 0.02, 0.36, 8), S.brass, { at: [0.055, -0.09, 0.26], rot: AFT }, true);
  b.add('barrel', cylinder(0.042, 0.052, 0.5, 14), PALE, { at: [0, -0.16, 0.56], rot: AFT });
  b.add('barrel', merge([0, 1, 2, 3, 4].map((i) => [cylinder(0.064, 0.064, 0.022, 14), { at: [0, 0, i * 0.045], rot: AFT }] as const)), S.steel, { at: [0, -0.16, 0.42] });
  b.add('barrel', lathe([[0.03, 0.06], [0.036, -0.07], [0.066, -0.07], [0.074, -0.04], [0.074, 0.04], [0.06, 0.06], [0.03, 0.06]], 14, true), S.hull, { at: [0, -0.16, 0.82], rot: AFT });
  b.add('barrel', block(0.17, 0.035, 0.05, { bevel: 0.01 }), S.steel, { at: [0, -0.16, 0.82] });
  b.add('charge', merge([0, 1, 2].map((i) => [ring(0.055, 0.012, 14, 5), { at: [0, 0, i * 0.055], rot: AFT }] as const)), S.lightBlue, { at: [0, -0.16, 0.36] });

  // Stabiliser legs (deployed mode) folded along the belly in flight
  b.add('legL', block(0.05, 0.05, 0.3, { bevel: 0.012 }), S.steel, { at: [0.16, -0.13, -0.42] }, 'legR');
  b.add('legL', block(0.1, 0.035, 0.12, { bevel: 0.012 }), S.gunmetal, { at: [0.16, -0.14, -0.56] }, 'legR');
  b.add('body', horn([[0.1, 0.18, -0.42], [0.11, 0.3, -0.48], [0.115, 0.4, -0.51]], 0.008, 0.002, 5, 3), S.steel);
  b.add('body', row(0.006, 0.02, 0.03, 4, 0.05), S.lightWarm, { at: [0.252, -0.03, 0.1] }, true);

  return b.build({
    height: 0.45, radius: 0.75, hover: 2.7, muzzles: [{ part: 'barrel', at: [0, -0.16, 0.9] }, { part: 'tipL', at: [0.7, -0.04, 0.2] }, { part: 'tipR', at: [-0.7, -0.04, 0.2] }],
    exhausts: [{ part: 'wingL', at: [0.42, 0.035, -0.6] }, { part: 'wingR', at: [-0.42, 0.035, -0.6] }],
  }, (p, s) => {
    fly(p.body, s, 0.12, 0.09);
    // Deployment is staged: wings first, then the gun drops, then the legs lock
    const open = smooth(clamp01(s.alt * 1.6));
    const drop = smooth(clamp01(s.alt * 1.8 - 0.8));
    const flex = Math.sin(s.time * 1.5 + s.seed * 6.3) * 0.02;
    p.wingL.rz = open * 0.5 + flex;
    p.wingR.rz = -open * 0.5 - flex;
    p.wingL.rx = -open * 0.5 - s.move * 0.05;
    p.wingR.rx = -open * 0.5 - s.move * 0.05;
    p.tipL.rz = lerp(0, -0.9, open);
    p.tipR.rz = lerp(0, 0.9, open);
    p.gun.rx = drop * 0.55;
    p.gun.y = -drop * 0.09;
    p.gun.z = drop * 0.14;
    p.gun.ry = Math.max(-0.5, Math.min(0.5, s.aim)) * s.combat * (0.3 + 0.7 * drop);
    p.legL.rx = p.legR.rx = drop * 0.9;
    p.legL.rz = drop * 0.45;
    p.legR.rz = -drop * 0.45;
    p.body.y += drop * 0.08;
    const recoil = kick(s.sinceAttack, 0.4);
    p.barrel.z = drop * 0.12 - recoil * 0.16;
    p.body.rx -= recoil * 0.05 * (0.4 + drop);
    const hot = 0.86 + s.combat * 0.2 + recoil * 0.45 + drop * 0.1;
    p.charge.sx = p.charge.sy = hot;
    burn(p.fireL, s, 0);
    burn(p.fireR, s, 2.4);
    blink(p.strobe, s.time, 1.2, 0.2);
  });
}
