import { block, cylinder, horn, lathe, lerp, ModelBuilder, plate, ring, S, sphere, type Model } from '../../kit';
import { AFT, blink, burn, CANOPY, engine, fly, hull, louvres, merge, PALE, row, wing } from './airkit';

/** Dropship ambulance: fat cargo hull between two tilting turbine nacelles, healing emitter slung under the chin. */
export function medivac(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('nacL', [0.5, 0.06, -0.08], 'body')
    .part('nacR', [-0.5, 0.06, -0.08], 'body')
    .part('fanL', [0.5, 0.06, 0.2], 'nacL')
    .part('fanR', [-0.5, 0.06, 0.2], 'nacR')
    .part('fireL', [0.5, 0.06, -0.34], 'nacL')
    .part('fireR', [-0.5, 0.06, -0.34], 'nacR')
    .part('tailFire', [0, 0.16, -0.76], 'body')
    .part('emitter', [0, -0.2, 0.36], 'body')
    .part('beam', [0, -0.27, 0.44], 'emitter')
    .part('beacon', [0, 0.3, -0.14], 'body')
    .part('strobe', [0, 0, 0], 'body');

  // Fuselage: lower dark keel, team-coloured upper shell, pale nose
  b.add('body', hull([
    { z: 0.62, w: 0.1, top: 0.02, bot: -0.1 },
    { z: 0.5, w: 0.19, top: 0.09, bot: -0.17 },
    { z: 0.25, w: 0.25, top: 0.13, bot: -0.21 },
    { z: -0.5, w: 0.26, top: 0.13, bot: -0.21 },
    { z: -0.72, w: 0.2, top: 0.13, bot: -0.08 },
  ], 0.016), S.gunmetal);
  b.add('body', hull([
    { z: 0.34, w: 0.18, top: 0.2, bot: 0.0, ct: [0.06, 0.07] },
    { z: 0.22, w: 0.27, top: 0.25, bot: -0.04, ct: [0.1, 0.09] },
    { z: -0.38, w: 0.28, top: 0.25, bot: -0.04, ct: [0.1, 0.09] },
    { z: -0.62, w: 0.21, top: 0.19, bot: 0.0, ct: [0.08, 0.08] },
  ], 0.018), S.armor);
  // Nose shell and cockpit
  b.add('body', hull([
    { z: 0.7, w: 0.07, top: -0.01, bot: -0.09, ct: [0.03, 0.03] },
    { z: 0.58, w: 0.15, top: 0.05, bot: -0.12, ct: [0.06, 0.06] },
    { z: 0.36, w: 0.215, top: 0.09, bot: -0.14, ct: [0.06, 0.08] },
  ], 0.014), PALE);
  b.add('body', hull([
    { z: 0.575, w: 0.075, top: 0.07, bot: 0.0, ct: [0.03, 0.04] },
    { z: 0.46, w: 0.125, top: 0.16, bot: 0.0, ct: [0.05, 0.07] },
    { z: 0.3, w: 0.145, top: 0.215, bot: 0.0, ct: [0.06, 0.08] },
  ], 0.01), CANOPY);
  for (const z of [0.52, 0.4]) {
    b.add('body', block(0.016, 0.02, 0.2, { bevel: 0.005 }), S.steel, { at: [0.055, z === 0.52 ? 0.128 : 0.2, z], rot: [z === 0.52 ? 0.6 : 0.38, 0, 0] }, true);
  }
  b.add('body', block(0.27, 0.03, 0.035, { bevel: 0.008 }), S.steel, { at: [0, 0.165, 0.42], rot: [0.5, 0, 0] });

  // Roof: spine rail, hatch, louvres, folded stretcher-crane housings
  b.add('body', block(0.12, 0.05, 0.62, { bevel: 0.014, taper: [0.75, 0.94] }), S.armorDark, { at: [0, 0.265, -0.1] });
  b.add('body', block(0.05, 0.02, 0.3, { bevel: 0.006 }), S.hazard, { at: [0, 0.293, 0.02] });
  b.add('body', block(0.12, 0.02, 0.2, { bevel: 0.006 }), S.frame, { at: [0.12, 0.25, -0.24] }, true);
  b.add('body', louvres(0.105, 0.18, 6, 0.014), S.steel, { at: [0.12, 0.262, -0.24] }, true);
  b.add('body', block(0.1, 0.018, 0.17, { bevel: 0.007 }), S.armorDark, { at: [0.12, 0.254, 0.05] }, true);
  // Medical chevrons in pale paint
  const chevron = plate([[-0.035, -0.03], [0, -0.005], [0.035, -0.03], [0.035, 0.0], [0, 0.028], [-0.035, 0.0]], 0.01, 0.002);
  b.add('body', chevron, S.lightGreen, { at: [0.12, 0.266, 0.075], rot: [Math.PI / 2, 0, 0] }, true);
  b.add('body', chevron, S.hull, { at: [0.12, 0.264, 0.02], rot: [Math.PI / 2, 0, 0] }, true);

  // Flanks: sliding cargo doors with window lights
  b.add('body', block(0.03, 0.17, 0.3, { bevel: 0.01 }), PALE, { at: [0.268, -0.06, 0.14] }, true);
  b.add('body', row(0.01, 0.035, 0.04, 4, 0.062), S.lightWarm, { at: [0.285, -0.02, 0.14] }, true);
  b.add('body', block(0.03, 0.02, 0.34, { bevel: 0.006 }), S.steel, { at: [0.275, 0.036, 0.14] }, true);
  b.add('body', block(0.04, 0.05, 0.42, { bevel: 0.012 }), S.armorDark, { at: [0.255, -0.185, -0.1] }, true);

  // Landing skids tucked under the keel
  b.add('body', horn([[0.17, -0.26, 0.28], [0.17, -0.28, 0.1], [0.17, -0.28, -0.35], [0.17, -0.25, -0.46]], 0.016, 0.016, 6), S.steel, {}, true);
  for (const z of [0.12, -0.3]) b.add('body', block(0.03, 0.09, 0.04, { bevel: 0.008 }), S.gunmetal, { at: [0.17, -0.235, z] }, true);

  // Tail: ramp, twin fins, small booster
  b.add('body', block(0.34, 0.03, 0.26, { bevel: 0.01 }), S.steel, { at: [0, -0.14, -0.6], rot: [0.55, 0, 0] });
  b.add('body', row(0.26, 0.012, 0.012, 4, 0.05), S.hazard, { at: [0, -0.155, -0.61], rot: [0.55, 0, 0] });
  b.add('body', wing([
    { x: 0, y: 0, front: -0.34, back: -0.66, t: 0.05 },
    { x: 0.2, y: 0, front: -0.52, back: -0.78, t: 0.035 },
    { x: 0.27, y: 0, front: -0.62, back: -0.8, t: 0.02 },
  ]), S.armor, { at: [0.15, 0.17, 0], rot: [0, 0, 1.05] }, true);
  b.add('body', block(0.02, 0.05, 0.1, { bevel: 0.006 }), S.lightRed, { at: [0.29, 0.41, -0.74], rot: [0, 0, -0.5], scale: [0.6, 0.5, 0.7] }, true);
  engine(b, 'body', 'tailFire', [0, 0.16, -0.7], 0.085, 0.16);

  // Pylons and tilting nacelles
  b.add('body', wing([
    { x: 0.2, y: 0.08, front: 0.16, back: -0.36, t: 0.13 },
    { x: 0.42, y: 0.06, front: 0.06, back: -0.24, t: 0.1 },
  ], 0.012), S.armorDark, {}, true);
  b.add('body', cylinder(0.075, 0.075, 0.06, 14), S.steel, { at: [0.37, 0.06, -0.08], rot: [0, 0, Math.PI / 2] }, true);
  // Nacelle shell is a tube: open intake in front, bell at the back
  const cowl = lathe([
    [0.145, -0.2], [0.175, -0.16], [0.19, -0.02], [0.19, 0.17], [0.172, 0.25], [0.155, 0.27], [0.142, 0.25], [0.142, 0.16], [0, 0.15],
  ], 20, true);
  b.add('nacL', cowl, S.armor, { at: [0.5, 0.06, -0.04], rot: AFT }, 'nacR');
  b.add('nacL', lathe([[0.178, -0.035], [0.196, -0.03], [0.18, 0.035], [0.166, 0.045]], 20, true), PALE, { at: [0.5, 0.06, 0.18], rot: AFT }, 'nacR');
  b.add('nacL', ring(0.155, 0.014, 20, 6), S.steel, { at: [0.5, 0.06, 0.225], rot: AFT }, 'nacR');
  b.add('nacL', lathe([[0.191, -0.03], [0.2, -0.02], [0.2, 0.02], [0.191, 0.03]], 20, true), S.gunmetal, { at: [0.5, 0.06, -0.06], rot: AFT }, 'nacR');
  b.add('nacL', block(0.05, 0.05, 0.3, { bevel: 0.014, taper: [0.7, 0.8] }), S.armorDark, { at: [0.5, 0.258, -0.03] }, 'nacR');
  b.add('nacL', block(0.02, 0.012, 0.12, { bevel: 0.003 }), S.lightBlue, { at: [0.5, 0.286, 0] }, 'nacR');
  b.add('nacL', block(0.05, 0.12, 0.2, { bevel: 0.014 }), S.hull, { at: [0.69, 0.06, -0.02] }, 'nacR');
  b.add('nacL', row(0.012, 0.014, 0.014, 5, 0.035), S.gunmetal, { at: [0.716, 0.06, -0.02] }, 'nacR');
  engine(b, 'nacL', 'fireL', [0.5, 0.06, -0.27], 0.14, 0.2, ['nacR', 'fireR']);
  const blades = merge(Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [block(0.035, 0.1, 0.008, { bevel: 0.002 }), { at: [Math.sin(a) * 0.085, Math.cos(a) * 0.085, 0], rot: [0, 0, -a] }] as const;
  }));
  b.add('fanL', blades, S.steel, { at: [0.5, 0.06, 0.16] }, 'fanR');
  b.add('fanL', lathe([[0.045, 0], [0.04, 0.03], [0.02, 0.055], [0, 0.062]], 12), S.hazard, { at: [0.5, 0.06, 0.15], rot: AFT }, 'fanR');

  // Healing emitter: gimballed ring and lens under the chin
  b.add('body', cylinder(0.1, 0.12, 0.05, 16), S.steel, { at: [0, -0.2, 0.36] });
  b.add('emitter', block(0.05, 0.1, 0.07, { bevel: 0.014 }), S.hull, { at: [0.085, -0.25, 0.38] }, true);
  b.add('emitter', cylinder(0.075, 0.06, 0.12, 14), S.gunmetal, { at: [0, -0.265, 0.4], rot: [1.15, 0, 0] });
  b.add('emitter', ring(0.075, 0.014, 18, 6), S.brass, { at: [0, -0.287, 0.45], rot: [1.15, 0, 0] });
  b.add('beam', sphere(0.055, 12), S.lightGreen, { at: [0, -0.287, 0.45], scale: [1, 0.7, 1] });

  // Ambulance beacons and wing-tip strobes
  b.add('beacon', block(0.1, 0.035, 0.035, { bevel: 0.01 }), S.lightRed, { at: [0, 0.31, -0.14] });
  b.add('body', block(0.13, 0.015, 0.06, { bevel: 0.004 }), S.gunmetal, { at: [0, 0.292, -0.14] });
  b.add('strobe', sphere(0.014, 6), S.lightGreen, { at: [0.72, 0.12, 0.07] }, true);
  b.add('body', horn([[0.07, 0.27, -0.32], [0.075, 0.38, -0.38], [0.08, 0.5, -0.42]], 0.008, 0.003, 5, 3), S.steel);

  return b.build({
    height: 0.5, radius: 0.7, hover: 2.6, muzzles: [{ part: 'beam', at: [0, -0.3, 0.48] }],
    exhausts: [{ part: 'nacL', at: [0.5, 0.06, -0.38] }, { part: 'nacR', at: [-0.5, 0.06, -0.38] }, { part: 'body', at: [0, 0.16, -0.8] }],
  }, (p, s) => {
    fly(p.body, s, 0.14, 0.1);
    const tilt = lerp(-1.05, -0.12, s.move);
    p.nacL.rx = tilt + s.turn * 0.1;
    p.nacR.rx = tilt - s.turn * 0.1;
    p.fanL.rz = s.time * 19;
    p.fanR.rz = -s.time * 19;
    burn(p.fireL, s, 0);
    burn(p.fireR, s, 2);
    burn(p.tailFire, s, 4);
    p.tailFire.sz *= s.move;
    // Attack pose = healing: the lens swells and the gimbal tracks the patient
    p.emitter.ry = Math.max(-0.9, Math.min(0.9, s.aim)) * s.combat;
    p.emitter.rx = 0.35 * s.combat;
    const pulse = 0.65 + s.combat * (0.65 + Math.sin(s.time * 11) * 0.18);
    p.beam.sx = p.beam.sy = p.beam.sz = pulse;
    blink(p.beacon, s.time, 0.9, 0.55);
    blink(p.strobe, s.time, 1.3, 0.18, 0.4);
  });
}
