import { block, cylinder, horn, lathe, ModelBuilder, plate, ring, S, sphere, tint, type Model } from '../../../kit';
import { bayDoor, blink, chip, loft, radial, railing, Rig, rod, slab, T, vent } from './parts';

const PLASMA = tint(S.lightBlue, 0x22b4ff, { glow: 2.2 });
const PLASMA_SOFT = tint(S.lightBlue, 0x1c86e8, { glow: 1.2 });

/** Containment reactor: a segmented torus on pylons, gimbal rings and a burning core between four coil towers. */
export function fusionCore(): Model {
  const b = new ModelBuilder();
  b.part('body').part('core', [0, 0.92, 0]).part('gimbalA', [0, 0.92, 0]).part('gimbalB', [0, 0.92, 0])
    .part('rotor', [0, 0.78, 0]).part('arcA', [0, 0.92, 0]).part('arcB', [0, 0.92, 0]).part('lamps', [0, 0.4, 0]);
  const r = new Rig(b, 'body');

  r.add(loft([[0, 2.74, 2.74, 0.5], [0.12, 2.74, 2.74, 0.5], [0.18, 2.6, 2.6, 0.46]]), S.gunmetal);
  r.add(loft([[0.16, 2.3, 2.3, 0.62], [0.32, 2.2, 2.2, 0.6], [0.36, 2.1, 2.1, 0.57]]), T.pale);

  // Reactor bowl
  r.add(lathe([[0.96, 0.34], [0.86, 0.5], [0.74, 0.54], [0.6, 0.5], [0.3, 0.42], [0, 0.4]], 32, true), S.hull);
  r.add(lathe([[0.6, 0.51], [0.64, 0.535], [0.7, 0.55], [0.72, 0.545]], 32, true), PLASMA_SOFT);
  radial(8, 0, (a) => r.frame([0, 0, 0], a).add(block(0.07, 0.05, 0.4, { bevel: 0.012 }), S.steel, [0, 0.475, 0.42], [-0.22, 0, 0]));
  r.add(cylinder(0.14, 0.24, 0.2, 14), S.steel, [0, 0.5, 0]);

  // Torus: dark tube, eight armoured sleeves, glowing seams between them
  r.add(ring(0.96, 0.17, 40, 10), S.frame, [0, 0.78, 0]);
  r.add(ring(0.96, 0.178, 40, 8), PLASMA_SOFT, [0, 0.78, 0], [0, 0, 0], false, [1, 0.55, 1]);
  radial(8, Math.PI / 8, (a) => {
    const f = r.frame([0, 0, 0], a);
    // Sleeve of three chamfered plates wrapping the tube
    f.add(plate([[-0.33, -0.2], [0.33, -0.2], [0.24, 0.2], [-0.24, 0.2]], 0.09, 0.022), S.armor, [0, 0.95, 0.98], [-Math.PI / 2, Math.PI, 0]);
    f.add(block(0.62, 0.24, 0.09, { bevel: 0.025, taper: [0.94, 0.9] }), T.pale, [0, 0.77, 1.17]);
    f.add(block(0.42, 0.2, 0.07, { bevel: 0.02 }), S.steel, [0, 0.78, 0.765]);
    f.add(chip(0.24, 0.02, 0.08), S.gunmetal, [0, 1.0, 1.04]);
    f.add(chip(0.05, 0.02, 0.2), T.mark, [0.17, 1.0, 0.98], [0, 0, 0], true);
    f.add(chip(0.2, 0.05, 0.02), T.windowBlue, [0, 0.77, 1.22]);
    f.add(block(0.22, 0.5, 0.16, { bevel: 0.035, taper: [0.8, 0.9], shear: [0, -0.06] }), S.gunmetal, [0, 0.45, 1.14]);
  });

  // Rotor ring spinning inside the torus mouth
  const rotor = r.on('rotor');
  rotor.add(lathe([[0.6, 0.72], [0.67, 0.73], [0.67, 0.8], [0.6, 0.82]], 32, true), S.steel);
  radial(6, 0, (a, i) => rotor.frame([0, 0, 0], a).add(block(0.18, 0.12, 0.12, { bevel: 0.025 }), i % 2 ? S.hazard : S.gunmetal, [0, 0.79, 0.62]));

  // Core with two gimbal rings
  const core = r.on('core');
  core.add(sphere(0.25, 20), PLASMA, [0, 0.92, 0]);
  radial(4, Math.PI / 4, (a) => core.frame([0, 0, 0], a).add(block(0.09, 0.2, 0.05, { bevel: 0.015 }), S.gunmetal, [0, 0.92, 0.25]));
  core.add(cylinder(0.05, 0.17, 0.1, 16), S.gunmetal, [0, 1.15, 0]).add(cylinder(0.17, 0.05, 0.1, 16), S.gunmetal, [0, 0.69, 0]);
  const hoop = lathe([[0.4, -0.03], [0.46, -0.035], [0.46, 0.035], [0.4, 0.03]], 32, true);
  const a1 = r.on('gimbalA');
  a1.add(hoop, T.pale, [0, 0.92, 0]);
  radial(2, 0, (a) => a1.frame([0, 0, 0], a).add(block(0.12, 0.12, 0.1, { bevel: 0.025 }), S.hazard, [0, 0.92, 0.44]));
  const a2 = r.on('gimbalB');
  a2.add(hoop, S.brass, [0, 0.92, 0], [0, 0, 0], false, 0.82);
  radial(3, 0.5, (a) => a2.frame([0, 0, 0], a).add(chip(0.07, 0.07, 0.05), PLASMA, [0, 0.92, 0.36]));

  // Coil towers leaning over the corners
  radial(4, Math.PI / 4, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(slab(0.5, 0.34, 0.42, 0.1, 0.04, 0.85), S.armor, [0, 0.32, 1.5]);
    f.add(cylinder(0.08, 0.12, 0.85, 12), S.gunmetal, [0, 0.86, 1.47], [-0.14, 0, 0]);
    for (let i = 0; i < 4; i++) f.add(cylinder(0.15 - i * 0.012, 0.15 - i * 0.012, 0.055, 14), i % 2 ? S.brass : T.pale, [0, 0.64 + i * 0.125, 1.5 - i * 0.018], [-0.14, 0, 0]);
    f.add(horn([[0, 1.18, 1.44], [0, 1.36, 1.38], [0, 1.44, 1.2], [0, 1.4, 1.04]], 0.075, 0.03, 8, 10), S.steel);
    f.add(block(0.2, 0.14, 0.26, { bevel: 0.035, taper: [0.8, 0.7] }), S.armor, [0, 1.38, 1.37], [0.5, 0, 0]);
    r.frame([0, 0, 0], a).add(sphere(0.055, 10), PLASMA, [0, 1.39, 1.0]);
  });
  // Arcs from the towers to the core, only while busy
  for (const [part, offset] of [['arcA', Math.PI / 4], ['arcB', Math.PI * 0.75]] as const) {
    radial(2, offset, (a) => r.on(part).frame([0, 0, 0], a).add(horn([[0, 1.39, 0.98], [0.07, 1.36, 0.8], [-0.06, 1.2, 0.64], [0.05, 1.16, 0.46], [0, 1.02, 0.2]], 0.018, 0.012, 4, 10), T.weld));
  }

  // Control block at the front, plumbing at the back
  r.add(loft([[0.12, 1.0, 0.36, 0.08], [0.5, 0.92, 0.28, 0.07], [0.56, 0.82, 0.18, 0.04]]), S.hull, [0, 0, 1.12]);
  bayDoor(r, [0, 0.13, 1.32], 0.34, 0.28, { segments: 2, depth: 0.1, frame: S.gunmetal });
  for (const s of [1, -1]) r.add(chip(0.16, 0.07, 0.02), T.window, [0.31 * s, 0.36, 1.285], [-0.1, 0, 0]);
  const back = r.frame([0, 0, 0], Math.PI);
  for (const x of [-0.3, 0, 0.3]) back.pipe([[x, 0.3, 1.3], [x, 0.62, 1.33], [x * 0.9, 0.82, 1.14]], 0.06, x === 0 ? S.brass : S.steel);
  for (const s of [1, -1]) {
    const f = r.frame([0, 0, 0], (Math.PI / 2) * s);
    f.add(block(0.8, 0.26, 0.2, { bevel: 0.04, taper: [0.9, 0.6] }), S.steel, [0, 0.3, 1.24]);
    vent(f, [0, 0.45, 1.23], 0.56, 0.11, 3);
    railing(f, [0, 0.18, 1.33], 0.7, 4, 0, 0.12);
  }
  for (const [x, z] of [[1.24, 0.72], [-1.24, 0.72], [1.24, -0.72], [-1.24, -0.72]] as const) {
    r.add(cylinder(0.045, 0.06, 0.14, 8), S.gunmetal, [x, 0.24, z]);
    r.on('lamps').add(rod(0.032, 0.05, 8, 0.024), S.lightRed, [x, 0.325, z]);
  }

  return b.build({ height: 1.5, radius: 1.65 }, (p, s) => {
    const w = s.busy;
    const pulse = 1 + Math.sin(s.time * (2 + w * 5)) * (0.04 + w * 0.05) + w * 0.12;
    p.core.sx = p.core.sy = p.core.sz = pulse;
    p.core.y = Math.sin(s.time * 1.1) * 0.02;
    p.core.ry = s.time * 0.4;
    const spin = s.time * (0.5 + w * 2.6);
    p.gimbalA.rx = 0.5 + spin;
    p.gimbalA.ry = s.time * 0.3;
    p.gimbalB.rz = 0.9 - spin * 1.2;
    p.gimbalB.ry = -s.time * 0.4;
    p.rotor.ry = -s.time * (0.25 + w * 2.2);
    const strobe = Math.sin(s.time * 37) * Math.sin(s.time * 5.3);
    p.arcA.sx = p.arcA.sy = p.arcA.sz = w > 0.4 && strobe > 0 ? 1 : 0.001;
    p.arcB.sx = p.arcB.sy = p.arcB.sz = w > 0.4 && strobe < -0.15 ? 1 : 0.001;
    p.lamps.y = blink(s.time, w > 0.5 ? 0.7 : 1.9, 0.45, s.seed) ? 0 : -0.05;
  });
}
