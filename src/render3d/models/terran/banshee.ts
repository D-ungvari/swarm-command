import { block, cylinder, horn, lathe, ModelBuilder, plate, ring, S, sphere, kick, type Model } from '../../kit';
import { AFT, blink, burn, CANOPY, engine, fly, hull, louvres, merge, PALE, row, wing } from './airkit';

/** Tilting-duct gunship: two big open rotors either side of a wasp-thin fuselage, rocket pods on the outer rims. */
export function banshee(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('ductL', [0.42, 0.04, -0.04], 'body')
    .part('ductR', [-0.42, 0.04, -0.04], 'body')
    .part('rotorL', [0.42, 0.05, -0.04], 'ductL')
    .part('rotorR', [-0.42, 0.05, -0.04], 'ductR')
    .part('chin', [0, -0.13, 0.44], 'body')
    .part('podL', [0.25, -0.06, 0.3], 'body')
    .part('podR', [-0.25, -0.06, 0.3], 'body')
    .part('fireL', [0.1, 0.02, -0.4], 'body')
    .part('fireR', [-0.1, 0.02, -0.4], 'body')
    .part('strobe', [0, 0, 0], 'body');

  // Fuselage: narrow, stepped, long tail boom
  b.add('body', hull([
    { z: 0.7, w: 0.045, top: -0.02, bot: -0.08 },
    { z: 0.55, w: 0.095, top: 0.03, bot: -0.12 },
    { z: 0.25, w: 0.13, top: 0.07, bot: -0.14 },
    { z: -0.2, w: 0.14, top: 0.08, bot: -0.12 },
    { z: -0.42, w: 0.07, top: 0.07, bot: -0.04 },
    { z: -0.95, w: 0.035, top: 0.07, bot: 0.0 },
  ], 0.012), S.gunmetal);
  b.add('body', hull([
    { z: 0.72, w: 0.04, top: 0.0, bot: -0.05, ct: [0.02, 0.02] },
    { z: 0.56, w: 0.1, top: 0.055, bot: -0.06, ct: [0.045, 0.045] },
    { z: 0.42, w: 0.12, top: 0.08, bot: -0.06, ct: [0.045, 0.05] },
  ], 0.012), S.armor);
  b.add('body', hull([
    { z: 0.6, w: 0.04, top: 0.06, bot: 0.0, ct: [0.02, 0.03] },
    { z: 0.44, w: 0.075, top: 0.145, bot: 0.0, ct: [0.035, 0.06] },
    { z: 0.27, w: 0.085, top: 0.17, bot: 0.0, ct: [0.04, 0.06] },
    { z: 0.14, w: 0.07, top: 0.14, bot: 0.0, ct: [0.035, 0.05] },
  ], 0.008), CANOPY);
  b.add('body', block(0.165, 0.025, 0.03, { bevel: 0.007 }), S.steel, { at: [0, 0.148, 0.36], rot: [0.2, 0, 0] });
  b.add('body', block(0.014, 0.018, 0.3, { bevel: 0.004 }), S.steel, { at: [0, 0.163, 0.35], rot: [0.16, 0, 0] });
  // Engine hump behind the cockpit
  b.add('body', hull([
    { z: 0.2, w: 0.09, top: 0.12, bot: 0.0, ct: [0.04, 0.05] },
    { z: 0.1, w: 0.15, top: 0.19, bot: 0.0, ct: [0.06, 0.07] },
    { z: -0.24, w: 0.155, top: 0.18, bot: 0.0, ct: [0.06, 0.07] },
    { z: -0.38, w: 0.1, top: 0.12, bot: 0.02, ct: [0.04, 0.05] },
  ], 0.014), S.armor);
  b.add('body', louvres(0.14, 0.2, 6, 0.016), S.steel, { at: [0, 0.188, -0.08] });
  b.add('body', block(0.16, 0.012, 0.22, { bevel: 0.004 }), S.frame, { at: [0, 0.18, -0.08] });
  b.add('body', block(0.03, 0.07, 0.12, { bevel: 0.01, taper: [0.9, 0.7] }), S.frame, { at: [0.135, 0.1, 0.12] }, true);
  engine(b, 'body', 'fireL', [0.1, 0.05, -0.36], 0.055, 0.14);
  engine(b, 'body', 'fireR', [-0.1, 0.05, -0.36], 0.055, 0.14);

  // Tail boom: spine, V fins, tail skid
  b.add('body', block(0.05, 0.03, 0.44, { bevel: 0.009, taper: [0.7, 0.96] }), S.armorDark, { at: [0, 0.085, -0.62] });
  b.add('body', block(0.09, 0.05, 0.05, { bevel: 0.012 }), S.steel, { at: [0, 0.035, -0.5] });
  b.add('body', wing([
    { x: 0, y: 0, front: -0.74, back: -0.95, t: 0.045 },
    { x: 0.2, y: 0, front: -0.86, back: -1.02, t: 0.03 },
    { x: 0.26, y: 0, front: -0.94, back: -1.04, t: 0.016 },
  ]), S.armor, { at: [0.02, 0.05, 0], rot: [0, 0, 0.72] }, true);
  b.add('body', wing([
    { x: 0.17, y: 0, front: -0.84, back: -1.01, t: 0.038 },
    { x: 0.21, y: 0, front: -0.865, back: -1.03, t: 0.036 },
  ]), S.hazard, { at: [0.02, 0.05, 0], rot: [0, 0, 0.72] }, true);
  b.add('body', wing([
    { x: 0, y: 0, front: -0.78, back: -0.92, t: 0.03 },
    { x: 0.13, y: 0, front: -0.87, back: -0.95, t: 0.016 },
  ]), S.armorDark, { at: [0, 0.01, 0], rot: [0, 0, -1.2] }, true);

  // Rotor ducts: thick team-coloured ring, stators, spinner
  const duct = lathe([
    [0.25, -0.075], [0.28, -0.085], [0.325, -0.05], [0.335, 0.02], [0.31, 0.07], [0.28, 0.085], [0.255, 0.07], [0.25, -0.075],
  ], 28, true);
  b.add('ductL', duct, S.armor, { at: [0.42, 0.04, -0.04] }, 'ductR');
  b.add('ductL', ring(0.266, 0.012, 28, 5), S.steel, { at: [0.42, 0.118, -0.04] }, 'ductR');
  b.add('ductL', ring(0.262, 0.009, 28, 5), S.lightBlue, { at: [0.42, -0.045, -0.04] }, 'ductR');
  for (let i = 0; i < 3; i++) {
    b.add('ductL', block(0.52, 0.03, 0.022, { bevel: 0.006 }), S.steel, { at: [0.42, -0.03, -0.04], rot: [0, (i * Math.PI) / 3 + 0.3, 0] }, 'ductR');
  }
  // Hazard blocks and bolts around the rim
  for (const a of [0.5, 1.57, 2.64]) {
    b.add('ductL', block(0.05, 0.13, 0.12, { bevel: 0.014, taper: [0.7, 0.85] }), S.armorDark, { at: [0.42 + Math.sin(a) * 0.32, 0.045, -0.04 + Math.cos(a) * 0.32], rot: [0, a - Math.PI / 2, 0] }, 'ductR');
  }
  b.add('ductL', block(0.012, 0.03, 0.05, { bevel: 0.004 }), S.hazard, { at: [0.768, 0.045, -0.04] }, 'ductR');
  const blade = wing([{ x: 0.03, y: 0, front: 0.03, back: -0.02, t: 0.012 }, { x: 0.24, y: 0, front: 0.045, back: -0.04, t: 0.007 }], 0.002);
  const blades = merge(Array.from({ length: 6 }, (_, i) => [blade, { rot: [-0.28, (i / 6) * Math.PI * 2, 0] }] as const));
  b.add('rotorL', blades, S.steel, { at: [0.42, 0.055, -0.04] }, 'rotorR');
  b.add('rotorL', lathe([[0.055, -0.05], [0.055, 0.02], [0.035, 0.06], [0, 0.075]], 12), S.hazard, { at: [0.42, 0.05, -0.04] }, 'rotorR');
  // Pale armour saddles over the ring, front and back
  const saddle = block(0.11, 0.18, 0.13, { bevel: 0.02, taper: [0.7, 0.85] });
  for (const a of [-0.35, 3.5]) {
    b.add('ductL', saddle, PALE, { at: [0.42 + Math.sin(a) * 0.3, 0.04, -0.04 + Math.cos(a) * 0.3], rot: [0, a - Math.PI / 2, 0] }, 'ductR');
  }
  // Pylons
  b.add('body', hull([
    { z: 0.08, w: 0.12, top: 0.06, bot: -0.03, ct: [0.02, 0.03] },
    { z: -0.16, w: 0.12, top: 0.07, bot: -0.03, ct: [0.02, 0.03] },
  ]), S.armorDark, { at: [0.14, 0, 0] }, true);

  // Rocket pods on stub pylons ahead of the ducts, big enough to read from above
  const pod = plate([[-0.065, -0.05], [0.065, -0.05], [0.085, 0], [0.065, 0.05], [-0.065, 0.05], [-0.085, 0]], 0.32, 0.012);
  b.add('podL', pod, S.hull, { at: [0.25, -0.06, 0.4] }, 'podR');
  b.add('podL', block(0.15, 0.03, 0.15, { bevel: 0.008 }), S.armorDark, { at: [0.25, -0.003, 0.38] }, 'podR');
  b.add('podL', block(0.155, 0.012, 0.03, { bevel: 0.003 }), S.hazard, { at: [0.25, -0.004, 0.5] }, 'podR');
  b.add('body', block(0.2, 0.06, 0.12, { bevel: 0.014, taper: [1, 0.6] }), S.gunmetal, { at: [0.15, -0.055, 0.31] }, true);
  const grid = [-0.045, 0, 0.045].flatMap((x) => [-0.022, 0.022].map((y) => [x, y] as const));
  b.add('podL', merge(grid.map(([x, y]) => [cylinder(0.018, 0.018, 0.03, 8, 0), { at: [x, y, 0], rot: AFT }] as const)), S.frame, { at: [0.25, -0.06, 0.555] }, 'podR');
  b.add('podL', merge(grid.map(([x, y]) => [cylinder(0.002, 0.012, 0.035, 6, 0), { at: [x, y, 0], rot: AFT }] as const)), S.lightRed, { at: [0.25, -0.06, 0.57] }, 'podR');

  // Chin gun and sensor ball
  b.add('chin', sphere(0.055, 12), S.steel, { at: [0, -0.13, 0.46] });
  b.add('chin', cylinder(0.014, 0.018, 0.2, 8), S.gunmetal, { at: [0.018, -0.14, 0.57], rot: AFT }, true);
  b.add('body', sphere(0.022, 8), S.lightRed, { at: [0, -0.045, 0.715] });
  b.add('body', block(0.09, 0.014, 0.05, { bevel: 0.004 }), PALE, { at: [0, 0.062, 0.6], rot: [0.32, 0, 0], scale: [0.6, 1, 1.2] });
  b.add('body', row(0.006, 0.02, 0.03, 3, 0.05), S.lightWarm, { at: [0.143, -0.02, 0.0] }, true);
  b.add('body', horn([[0.13, -0.15, 0.24], [0.14, -0.2, 0.18], [0.14, -0.2, -0.2], [0.12, -0.13, -0.26]], 0.011, 0.011, 5), S.steel, {}, true);
  b.add('strobe', sphere(0.014, 6), S.lightRed, { at: [0.42, 0.06, -0.385] }, true);
  b.add('body', horn([[0, 0.17, -0.27], [0, 0.26, -0.32], [0, 0.33, -0.36]], 0.007, 0.002, 5, 3), S.steel);

  return b.build({
    height: 0.4, radius: 0.65, hover: 2.6,
    muzzles: [{ part: 'podL', at: [0.25, -0.06, 0.6] }, { part: 'podR', at: [-0.25, -0.06, 0.6] }],
    exhausts: [{ part: 'body', at: [0.1, 0.05, -0.46] }, { part: 'body', at: [-0.1, 0.05, -0.46] }],
  }, (p, s) => {
    fly(p.body, s, 0.2, 0.2, 0.035);
    p.ductL.rx = s.move * 0.22 + s.turn * 0.12;
    p.ductR.rx = s.move * 0.22 - s.turn * 0.12;
    p.rotorL.ry = s.time * 23;
    p.rotorR.ry = -s.time * 23;
    burn(p.fireL, s, 0);
    burn(p.fireR, s, 3);
    const recoil = kick(s.sinceAttack, 0.25);
    p.podL.z = p.podR.z = -recoil * 0.05;
    p.body.rx -= recoil * 0.06;
    const aim = Math.max(-0.7, Math.min(0.7, s.aim)) * s.combat;
    p.chin.ry = aim;
    p.chin.rx = 0.45 * s.combat;
    p.podL.rx = p.podR.rx = 0.2 * s.combat;
    blink(p.strobe, s.time, 1.1, 0.2);
  });
}
