import { block, cylinder, lathe, ModelBuilder, plate, S, type Model } from '../../../kit';
import { blink, bolts, chip, digits, hazard, loft, radial, railing, Rig, rod, roofPlate, slab, T, vent } from './parts';

/** Heavy assembly bay: an open roof pit under a travelling gantry, twin smokestacks and a wide vehicle door. */
export function factory(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('gantry', [-0.3, 1.5, 0]).part('trolley', [-0.3, 1.52, 0], 'gantry').part('hook', [-0.3, 1.45, 0], 'trolley')
    .part('weld', [-0.3, 0.86, 0], 'hook')
    .part('door', [-0.3, 0.72, 1.2]).part('stackGlow', [1.02, 2.0, -0.6]).part('lamps', [0, 1.3, 0])
    .part('flywheel', [1.35, 0.55, 0.42]).part('hull', [-0.3, 0.7, 0]);
  const r = new Rig(b, 'body');
  const px = -0.3; // pit centre

  r.add(loft([[0, 2.74, 2.72, 0.3], [0.1, 2.74, 2.72, 0.3], [0.15, 2.64, 2.62, 0.28]]), S.gunmetal);
  // Bay walls around an open pit
  for (const s of [1, -1]) {
    r.add(block(0.26, 0.98, 2.3, { bevel: 0.05, taper: [0.8, 0.98] }), T.pale, [px + 0.9 * s, 0.6, 0]);
    r.add(block(0.3, 0.1, 2.34, { bevel: 0.025 }), S.gunmetal, [px + 0.9 * s, 0.52, 0]);
    r.add(block(0.2, 0.1, 2.36, { bevel: 0.025 }), S.steel, [px + 0.88 * s, 1.14, 0]);
    r.add(chip(0.05, 0.05, 2.3), S.hazard, [px + 0.88 * s, 1.21, 0]);
  }
  r.add(block(2.0, 1.12, 0.4, { bevel: 0.05, taper: [0.96, 0.7] }), T.pale, [px, 0.66, -1.02]);
  r.add(block(2.0, 0.34, 0.34, { bevel: 0.05, taper: [0.96, 0.7] }), S.armorDark, [px, 1.02, 1.0]);
  r.add(chip(1.6, 0.04, 2.0), T.mid, [px, 0.36, 0]);
  r.add(chip(0.12, 0.02, 1.6), S.hazard, [px + 0.5, 0.39, 0]).add(chip(0.12, 0.02, 1.6), S.hazard, [px - 0.5, 0.39, 0]);
  for (let i = -2; i <= 2; i++) r.add(chip(0.05, 0.04, 0.28), T.furnace, [px + 0.755, 0.86, i * 0.36], [0, 0, 0]).add(chip(0.05, 0.04, 0.28), T.furnace, [px - 0.755, 0.86, i * 0.36]);

  // Half-built vehicle on the line
  const car = r.on('hull').frame([px, 0, 0]);
  car.add(block(0.62, 0.16, 0.92, { bevel: 0.04, taper: [0.9, 0.85] }), S.armor, [0, 0.62, 0]);
  car.add(cylinder(0.2, 0.23, 0.12, 14), S.steel, [0, 0.75, -0.06]);
  car.add(block(0.2, 0.18, 1.02, { bevel: 0.05 }), S.gunmetal, [0.36, 0.5, 0], [0, 0, 0], true);
  for (let i = 0; i < 4; i++) car.add(cylinder(0.085, 0.085, 0.05, 10), S.steel, [0.47, 0.49, -0.36 + i * 0.24], [0, 0, Math.PI / 2], true);
  car.add(rod(0.035, 0.5, 8), T.pale, [0, 0.77, 0.3], [Math.PI / 2, 0, 0]);

  // Side armour with ribs, west flank
  const west = r.frame([px, 0, 0], -Math.PI / 2);
  for (const z of [-0.78, 0, 0.78]) {
    west.add(block(0.62, 0.6, 0.12, { bevel: 0.035, taper: [0.95, 0.5] }), S.armor, [z, 0.5, 1.03]);
    west.add(block(0.3, 0.1, 0.05, { bevel: 0.012 }), S.gunmetal, [z, 0.42, 1.095]);
  }
  // Roof shutters folded back on both sides of the pit
  for (const z of [-0.74, 0, 0.74]) {
    roofPlate(r.frame([px - 0.82, 1.28, z], -Math.PI / 2), [0, 0, 0], 0.68, 0.4, [0.35, 0, 0]);
    r.add(cylinder(0.04, 0.04, 0.16, 8), S.steel, [px - 0.62, 1.22, z], [0, 0, 0]);
  }

  // Vehicle door, wide and low, with a loading apron
  r.add(block(0.24, 0.86, 0.36, { bevel: 0.05, taper: [0.9, 0.7] }), S.armor, [px + 0.86, 0.55, 1.12]);
  r.add(block(0.24, 0.86, 0.36, { bevel: 0.05, taper: [0.9, 0.7] }), S.armor, [px - 0.86, 0.55, 1.12]);
  r.add(chip(1.5, 0.6, 0.02), T.furnace, [px, 0.46, 1.1]);
  for (let i = -3; i <= 3; i++) r.add(chip(0.04, 0.6, 0.02), S.frame, [px + i * 0.21, 0.46, 1.112]);
  const door = r.on('door');
  for (let i = 0; i < 4; i++) door.add(block(1.5, 0.145, 0.06, { bevel: 0.02 }), i === 3 ? S.hazard : T.pale, [px, 0.76 - i * 0.155, 1.16]);
  door.add(block(0.5, 0.05, 0.04, { bevel: 0.01 }), S.gunmetal, [px, 0.45, 1.2]);
  r.add(block(1.66, 0.2, 0.34, { bevel: 0.05, taper: [0.97, 0.6] }), S.armor, [px, 0.96, 1.12]);
  hazard(r, [px, 0.88, 1.295], 1.4, 0.08, [Math.PI / 2 - 0.1, 0, 0]);
  r.add(block(1.62, 0.1, 0.3, { bevel: 0.03, taper: [0.95, 0.5], shear: [0, -0.06] }), S.gunmetal, [px, 0.05, 1.32]);
  digits(r, [px - 0.55, 1.07, 1.06], '04', 0.14);

  // Travelling gantry crane
  const g = r.on('gantry');
  for (const s of [1, -1]) {
    g.add(block(0.14, 0.34, 0.4, { bevel: 0.03, taper: [0.9, 0.5] }), S.hazard, [px + 0.88 * s, 1.38, 0]);
    g.add(cylinder(0.06, 0.06, 0.1, 10), S.gunmetal, [px + 0.88 * s, 1.25, 0.13], [0, 0, Math.PI / 2]);
    g.add(cylinder(0.06, 0.06, 0.1, 10), S.gunmetal, [px + 0.88 * s, 1.25, -0.13], [0, 0, Math.PI / 2]);
    g.add(block(1.9, 0.13, 0.07, { bevel: 0.02 }), S.hazard, [px, 1.55, 0.12 * s]);
    for (let i = -4; i <= 4; i++) g.add(chip(0.07, 0.1, 0.012), T.black, [px + i * 0.2, 1.55, 0.158 * s], [0, 0, 0.5]);
  }
  const t = r.on('trolley').frame([px, 0, 0]);
  t.add(block(0.34, 0.16, 0.36, { bevel: 0.04 }), S.armor, [0, 1.65, 0]);
  t.add(cylinder(0.07, 0.07, 0.3, 10), S.gunmetal, [0, 1.76, 0], [Math.PI / 2, 0, 0]);
  const hook = r.on('hook').frame([px, 0, 0]);
  hook.add(rod(0.025, 0.42, 6), S.steel, [0.06, 1.38, 0], [0, 0, 0], true);
  hook.add(block(0.24, 0.12, 0.2, { bevel: 0.03 }), S.gunmetal, [0, 1.16, 0]);
  hook.add(block(0.05, 0.2, 0.07, { bevel: 0.012 }), T.pale, [0.1, 1.04, 0], [0, 0, -0.35], true);
  r.on('weld').add(lathe([[0, 0.82], [0.05, 0.88], [0.07, 0.94], [0, 1.0]], 8), T.weld, [px, 0, 0]);

  // Power house on the east side with two smokestacks
  r.add(loft([[0.1, 0.66, 2.3, 0.14], [1.0, 0.62, 2.26, 0.14], [1.12, 0.5, 2.1, 0.1]]), S.hull, [1.0, 0, 0]);
  for (const z of [-0.6, 0.02]) {
    const stack = r.frame([1.02, 0, z]);
    stack.add(slab(0.5, 0.2, 0.5, 0.13, 0.04, 0.85), S.armor, [0, 1.18, 0]);
    stack.add(cylinder(0.14, 0.19, 0.75, 16), T.pale, [0, 1.6, 0]);
    stack.add(cylinder(0.18, 0.18, 0.09, 16), S.gunmetal, [0, 1.5, 0]);
    stack.add(cylinder(0.172, 0.176, 0.1, 16), S.hazard, [0, 1.75, 0]);
    stack.add(lathe([[0.14, 1.9], [0.19, 1.95], [0.19, 2.05], [0.14, 2.05], [0.12, 1.97]], 16, true), S.gunmetal);
    stack.add(rod(0.13, 0.02, 12), T.black, [0, 1.96, 0]);
    r.on('stackGlow').add(rod(0.115, 0.02, 12), T.furnace, [1.02, 1.995, z]);
  }
  roofPlate(r, [1.0, 1.14, 0.68], 0.46, 0.6);
  vent(r, [1.0, 1.19, 0.72], 0.26, 0.3, 4);
  const east = r.frame([1.0, 0, 0], Math.PI / 2);
  east.add(block(0.62, 0.5, 0.08, { bevel: 0.03 }), S.armor, [0.62, 0.56, 0.32]);
  east.add(block(0.5, 0.36, 0.08, { bevel: 0.03 }), S.gunmetal, [-0.42, 0.55, 0.32]);
  radial(8, 0, (a) => r.on('flywheel').add(chip(0.05, 0.2, 0.05), S.steel, [1.38, 0.55 + Math.cos(a) * 0.12, 0.42 + Math.sin(a) * 0.12], [a, 0, 0]));
  r.on('flywheel').add(cylinder(0.08, 0.08, 0.08, 12), S.hazard, [1.38, 0.55, 0.42], [0, 0, Math.PI / 2]);
  r.on('flywheel').add(lathe([[0.2, -0.03], [0.24, -0.03], [0.24, 0.03], [0.2, 0.03]], 18, true), S.steel, [1.38, 0.55, 0.42], [0, 0, Math.PI / 2]);
  r.pipe([[1.28, 1.0, -0.9], [1.3, 1.24, -0.88], [1.16, 1.36, -0.7]], 0.045, S.brass);
  r.pipe([[0.72, 1.06, 0.36], [0.68, 1.22, 0.36], [0.62, 1.2, 0.36], [0.6, 1.02, 0.36]], 0.04, S.brass);
  // Back wall machinery
  const back = r.frame([px, 0, -1.2], Math.PI);
  back.add(plate([[-0.8, 0], [0.8, 0], [0.62, 0.6], [-0.62, 0.6]], 0.12, 0.025), S.armor, [0, 0.3, 0.02], [-0.1, 0, 0]);
  roofPlate(r, [px, 1.24, -1.02], 1.5, 0.26);
  bolts(r, [px, 1.29, -1.02], 1.36, 0.16, 0.02, T.pale);
  railing(r, [px, 1.19, 1.02], 1.5, 6, 0, 0.1);
  for (const [x, z] of [[px + 0.86, 1.12], [px - 0.86, 1.12], [px - 0.86, -1.06]] as const) {
    r.add(rod(0.05, 0.08, 8), S.gunmetal, [x, 1.02 + (z < 0 ? 0.22 : 0), z]);
    r.on('lamps').add(rod(0.034, 0.06, 8, 0.025), T.furnace, [x, 1.08 + (z < 0 ? 0.22 : 0), z]);
  }

  return b.build({ height: 2.1, radius: 1.62 }, (p, s) => {
    const w = s.busy;
    const sweep = s.time * (0.12 + w * 0.55);
    p.gantry.z = Math.sin(sweep) * 0.62 * (0.35 + 0.65 * w) - 0.25 * (1 - w);
    p.trolley.x = Math.sin(s.time * 0.83) * 0.4 * w;
    p.hook.y = -0.07 * w + 0.07 * Math.sin(s.time * 1.9) * w;
    const spark = w * (Math.sin(s.time * 47) * Math.sin(s.time * 6.1) > 0 ? 1 : 0.15);
    p.weld.sx = p.weld.sy = p.weld.sz = 0.001 + spark;
    if (s.build < 1) {
      // Overhanging pieces would be printed in mid-air, so they arrive with the finished building
      p.gantry.sx = p.gantry.sy = p.gantry.sz = 0.001;
    }
    p.door.y = 0.3 * w;
    p.door.sy = 1 - 0.55 * w;
    p.stackGlow.y = -0.07 + w * 0.07;
    p.lamps.y = blink(s.time, 1.1, 0.5) ? 0 : -0.05;
    p.flywheel.rx = s.time * (0.8 + w * 7);
    p.hull.y = 0.015 * Math.sin(s.time * 24) * w;
  });
}
