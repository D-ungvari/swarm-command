import { block, cylinder, lathe, ModelBuilder, plate, S, type Model } from '../../../kit';
import { antenna, blink, chip, digits, fanBlades, fanWell, hazard, lamp, loft, radial, railing, Rig, rod, roofPlate, slab, T, vent } from './parts';

const AX = 0.72; // work yard centre

/** Barrel-vaulted workshop beside an open yard, where a big jointed arm works a part on a turntable. */
export function engineeringBay(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('table', [AX, 0.3, 0.28])
    .part('arm', [AX + 0.06, 0.46, -0.52]).part('boom', [AX + 0.06, 0.78, -0.52], 'arm').part('fore', [AX + 0.06, 1.34, -0.2], 'boom')
    .part('spark', [AX, 0.66, 0.3], 'fore')
    .part('fan', [-1.0, 1.12, -0.5]).part('gear', [0.12, 0.5, 0.8]).part('lamps', [0, 0.9, 0]);
  const r = new Rig(b, 'body');

  r.add(loft([[0, 2.74, 1.76, 0.24], [0.1, 2.74, 1.76, 0.24], [0.15, 2.64, 1.66, 0.22]]), S.gunmetal);

  // Vaulted hall: ribbed barrel roof running front to back
  const hall = r.frame([-0.58, 0, -0.02]);
  hall.add(loft([[0.1, 1.44, 1.52, 0.1], [0.62, 1.42, 1.5, 0.1]]), T.pale);
  const vault = (radius: number, sides: number): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI;
      pts.push([Math.cos(a) * radius, Math.sin(a) * radius * 0.86]);
    }
    return pts;
  };
  hall.add(plate(vault(0.7, 14), 1.4, 0.02), S.steel, [0, 0.56, 0]);
  for (const z of [-0.47, 0, 0.47]) hall.add(plate(vault(0.745, 14), 0.38, 0.02), S.armor, [0, 0.56, z]);
  for (const z of [-0.7, -0.235, 0.235, 0.7]) hall.add(plate(vault(0.785, 14), 0.08, 0.018), T.pale, [0, 0.55, z]);
  hall.add(block(0.34, 0.07, 1.34, { bevel: 0.02 }), S.gunmetal, [0, 1.2, 0]);
  digits(hall, [0, 1.24, 0.34], '06', 0.22);
  for (const z of [-0.36, -0.1]) hall.add(chip(0.2, 0.02, 0.1), T.windowBlue, [0, 1.24, z]);
  // Glazed gable with a small door
  hall.add(plate(vault(0.56, 12), 0.04, 0.008), S.glass, [0, 0.6, 0.735]);
  hall.add(plate(vault(0.4, 12), 0.03, 0.006), T.window, [0, 0.64, 0.752]);
  for (const x of [-0.22, 0, 0.22]) hall.add(chip(0.035, 0.5, 0.04), S.gunmetal, [x, 0.82, 0.765]);
  hall.add(chip(1.0, 0.04, 0.05), S.gunmetal, [0, 0.8, 0.765]);
  hall.add(block(1.3, 0.1, 0.12, { bevel: 0.025 }), S.armorDark, [0, 0.58, 0.78]);
  hall.add(block(0.52, 0.4, 0.05, { bevel: 0.015 }), T.mid, [0, 0.33, 0.77]);
  hall.add(block(0.07, 0.44, 0.1, { bevel: 0.02 }), S.hazard, [0.29, 0.34, 0.78], [0, 0, 0], true);
  hall.add(chip(0.4, 0.03, 0.02), T.windowBlue, [0, 0.44, 0.8]);
  for (const s of [1, -1]) hall.add(block(0.24, 0.42, 0.14, { bevel: 0.03, taper: [0.9, 0.5] }), S.armor, [0.54 * s, 0.32, 0.77]);
  // West flank buttresses
  for (const z of [-0.5, 0, 0.5]) hall.add(block(0.16, 0.5, 0.2, { bevel: 0.03, taper: [0.4, 0.9], shear: [0.05, 0] }), S.armorDark, [-0.74, 0.36, z]);
  fanWell(r, [-1.0, 1.12, -0.5], 0.14);
  fanBlades(r.on('fan'), [-1.0, 1.12, -0.5], 0.13, 5);
  r.add(cylinder(0.2, 0.24, 0.3, 14), S.gunmetal, [-1.0, 0.96, -0.5]);

  // Work yard: floor, turntable, tool rack wall
  r.add(slab(1.16, 0.12, 1.5, 0.16, 0.03), S.steel, [AX, 0.18, -0.02]);
  hazard(r, [AX, 0.245, 0.68], 0.9, 0.08);
  r.add(cylinder(0.4, 0.44, 0.08, 28), S.gunmetal, [AX, 0.26, 0.28]);
  const table = r.on('table').frame([AX, 0, 0.28]);
  table.add(cylinder(0.35, 0.35, 0.06, 24), T.pale, [0, 0.32, 0]);
  radial(6, 0, (a) => table.add(chip(0.04, 0.02, 0.13), S.hazard, [Math.sin(a) * 0.27, 0.355, Math.cos(a) * 0.27], [0, a, 0]));
  // Workpiece: a missile body in a cradle
  table.add(cylinder(0.075, 0.09, 0.42, 12), S.armor, [0, 0.5, 0], [Math.PI / 2, 0, 0]);
  table.add(cylinder(0.01, 0.075, 0.14, 12), T.mark, [0, 0.5, 0.28], [Math.PI / 2, 0, 0]);
  for (const a of [0, Math.PI / 2]) table.add(chip(0.32, 0.012, 0.1), S.hazard, [0, 0.5, -0.17], [0, 0, a + 0.78]);
  for (const z of [-0.1, 0.12]) table.add(block(0.2, 0.12, 0.05, { bevel: 0.012 }), S.gunmetal, [0, 0.4, z]);

  // Robotic arm
  r.add(cylinder(0.22, 0.28, 0.2, 18), S.gunmetal, [AX + 0.06, 0.33, -0.52]);
  const arm = r.on('arm').frame([AX + 0.06, 0, -0.52]);
  arm.add(cylinder(0.19, 0.21, 0.12, 18), S.hazard, [0, 0.48, 0]);
  arm.add(block(0.09, 0.4, 0.26, { bevel: 0.025, taper: [1, 0.6] }), S.armor, [0.13, 0.7, 0], [0, 0, 0], true);
  arm.add(cylinder(0.1, 0.1, 0.38, 14), S.gunmetal, [0, 0.8, 0], [0, 0, Math.PI / 2]);
  const boom = r.on('boom').frame([AX + 0.06, 0, -0.52]);
  boom.add(block(0.15, 0.7, 0.18, { bevel: 0.035, taper: [0.8, 0.8] }), S.hazard, [0, 1.06, 0.16], [0.5, 0, 0]);
  boom.add(cylinder(0.035, 0.035, 0.5, 8), T.pale, [0.1, 1.02, 0.02], [0.5, 0, 0], true);
  boom.add(cylinder(0.095, 0.095, 0.24, 14), S.gunmetal, [0, 1.34, 0.32], [0, 0, Math.PI / 2]);
  const fore = r.on('fore').frame([AX + 0.06, 0, -0.52]);
  fore.add(block(0.12, 0.13, 0.56, { bevel: 0.03, taper: [0.9, 0.9] }), S.armor, [-0.02, 1.2, 0.56], [0.62, 0, 0]);
  fore.add(cylinder(0.065, 0.08, 0.14, 12), S.gunmetal, [-0.04, 0.99, 0.79]);
  fore.add(cylinder(0.02, 0.035, 0.16, 8), T.pale, [-0.04, 0.86, 0.79], [Math.PI, 0, 0]);
  r.on('spark').add(lathe([[0, 0.62], [0.04, 0.68], [0.055, 0.74], [0, 0.8]], 7), T.weld, [AX + 0.02, 0, 0.27]);

  // Rack wall at the back and stacked parts
  r.add(block(1.1, 0.62, 0.12, { bevel: 0.03 }), S.armor, [AX, 0.5, -0.8]);
  r.add(block(1.16, 0.08, 0.2, { bevel: 0.02 }), S.gunmetal, [AX, 0.84, -0.78]);
  for (let i = 0; i < 4; i++) r.add(chip(0.05, 0.02, 0.1), T.window, [AX - 0.36 + i * 0.24, 0.885, -0.78]);
  r.add(block(0.22, 0.2, 0.3, { bevel: 0.03 }), T.pale, [1.22, 0.34, -0.28]);
  r.add(block(0.18, 0.12, 0.22, { bevel: 0.025 }), S.armorDark, [1.21, 0.5, -0.29], [0, 0.3, 0]);
  railing(r, [1.27, 0.24, 0.3], 0.62, 4, Math.PI / 2, 0.13);
  r.pipe([[0.24, 0.84, -0.8], [0.16, 0.98, -0.74], [0.04, 0.9, -0.64]], 0.045, S.brass);
  r.pipe([[AX + 0.4, 0.3, -0.7], [AX + 0.36, 0.28, -0.5], [AX + 0.22, 0.32, -0.5]], 0.03, S.rubber);
  vent(r, [0.13, 0.32, 0.56], 0.16, 0.3, 4);
  // Drive gear on the front corner
  const gear = r.on('gear');
  gear.add(cylinder(0.14, 0.14, 0.05, 14), S.hazard, [0.12, 0.5, 0.8], [Math.PI / 2, 0, 0]);
  r.add(block(0.2, 0.46, 0.1, { bevel: 0.025 }), S.gunmetal, [0.12, 0.36, 0.73]);
  radial(8, 0, (a) => gear.add(chip(0.045, 0.05, 0.045), S.hazard, [0.12 + Math.sin(a) * 0.15, 0.5 + Math.cos(a) * 0.15, 0.8], [0, 0, -a]));
  antenna(r, [-0.15, 0.94, -0.68], 0.62);
  lamp(r, [0.24, 0.27, -0.6], T.windowBlue);
  for (const [x, z] of [[1.22, 0.66], [0.22, 0.72]] as const) {
    r.add(cylinder(0.05, 0.06, 0.24, 8), S.hazard, [x, 0.3, z]);
    r.on('lamps').add(rod(0.035, 0.05, 8, 0.028), S.lightRed, [x, 0.44, z]);
  }
  roofPlate(r, [-0.58, 0.6, -0.84], 1.2, 0.12, [0, 0, 0], S.armorDark, 0.05);

  return b.build({ height: 1.5, radius: 1.5 }, (p, s) => {
    const w = s.busy;
    p.table.ry = s.time * (0.12 + w * 0.9);
    p.arm.ry = Math.sin(s.time * 0.9) * (0.08 + 0.2 * w);
    p.boom.rx = -0.22 * (1 - w) + 0.07 * Math.sin(s.time * 1.7) * w;
    p.fore.rx = -0.3 * (1 - w) - 0.07 * Math.sin(s.time * 1.7) * w;
    if (s.build < 1) {
      // Overhanging pieces would be printed in mid-air, so they arrive with the finished building
      p.arm.sx = p.arm.sy = p.arm.sz = 0.001;
    }
    const flash = w * (Math.sin(s.time * 41) * Math.sin(s.time * 7) > -0.2 ? 1.1 : 0.2);
    p.spark.sx = p.spark.sy = p.spark.sz = 0.001 + flash;
    p.gear.rz = s.time * (0.5 + w * 4);
    p.fan.ry = s.time * (1 + w * 9);
    p.lamps.y = blink(s.time, 1.5, 0.45, s.seed) ? 0 : -0.06;
  });
}
