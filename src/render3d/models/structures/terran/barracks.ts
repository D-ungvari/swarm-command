import { block, cylinder, ModelBuilder, plate, S, type Model } from '../../../kit';
import { antenna, blink, chip, digits, fanBlades, fanWell, hazard, lamp, loft, railing, Rig, rod, roofPlate, slab, T, vent } from './parts';

/** Fortified troop hall: ridged armour roof, twin gate towers and a tall blast door that opens onto a ramp. */
export function barracks(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('doorL', [0.24, 0.4, 1.08]).part('doorR', [-0.24, 0.4, 1.08])
    .part('scanL', [0.92, 1.62, 0.86]).part('scanR', [-0.92, 1.62, 0.86])
    .part('fan', [0, 1.56, -0.82]).part('lamps', [0, 1.5, 0]).part('gateLamps', [0, 1.02, 1.2])
    .part('liftL', [1.16, 0.9, -0.35]).part('liftR', [-1.16, 0.9, -0.35]);
  const r = new Rig(b, 'body');

  // Foundation and walls
  r.add(loft([[0, 2.72, 2.6, 0.32], [0.1, 2.72, 2.6, 0.32], [0.15, 2.62, 2.5, 0.3]]), S.gunmetal, [0, 0, -0.04]);
  r.add(loft([[0.1, 2.3, 2.1, 0.26], [0.8, 2.3, 2.1, 0.26], [0.95, 2.16, 1.96, 0.24]]), T.pale, [0, 0, -0.2]);
  r.add(loft([[0.52, 2.36, 2.16, 0.28], [0.54, 2.4, 2.2, 0.29], [0.62, 2.4, 2.2, 0.29], [0.64, 2.36, 2.16, 0.28]]), S.gunmetal, [0, 0, -0.2]);
  for (const s of [1, -1]) {
    const side = r.frame([0, 0, -0.2], (Math.PI / 2) * s);
    // Sloped buttress armour down each flank, ammunition lifts between them
    for (const z of [-0.72, 0.62]) {
      side.add(block(0.42, 0.78, 0.34, { bevel: 0.05, taper: [0.85, 0.35], shear: [0, -0.09] }), S.armor, [z, 0.5, 1.2]);
      side.add(chip(0.2, 0.04, 0.03), T.windowBlue, [z, 0.66, 1.235], [-0.5, 0, 0]);
    }
    side.add(block(0.72, 0.62, 0.12, { bevel: 0.03 }), S.gunmetal, [-0.05, 0.44, 1.17]);
    for (let i = 0; i < 3; i++) side.add(block(0.14, 0.4, 0.08, { bevel: 0.02 }), S.steel, [-0.25 + i * 0.2, 0.42, 1.25]);
    r.on(s > 0 ? 'liftL' : 'liftR').frame([0, 0, -0.2], (Math.PI / 2) * s).add(block(0.6, 0.09, 0.14, { bevel: 0.02 }), S.hazard, [-0.05, 0.7, 1.24]);
  }

  // Ridged roof: sloping team plates either side of a raised spine, with a stepped front gable
  const gable = plate([[-1.02, 0], [1.02, 0], [0.98, 0.16], [0.42, 0.52], [-0.42, 0.52], [-0.98, 0.16]], 1.76, 0.03);
  r.add(gable, S.gunmetal, [0, 0.9, -0.22]);
  for (const s of [1, -1]) {
    for (const [z, d] of [[-0.8, 0.5], [-0.24, 0.52], [0.32, 0.5]] as const) {
      const f = r.frame([0.74 * s, 1.28, z], (Math.PI / 2) * s);
      roofPlate(f, [0, 0, 0], d, 0.62, [0.57, 0, 0]);
    }
  }
  r.add(loft([[1.38, 0.7, 1.84, 0.12], [1.5, 0.62, 1.76, 0.1], [1.54, 0.56, 1.7, 0.08]]), T.pale, [0, 0, -0.22]);
  r.add(block(0.42, 0.05, 1.1, { bevel: 0.015 }), S.armorDark, [0, 1.555, 0.02]);
  digits(r, [0, 1.588, 0.32], '03', 0.24);
  // Painted chevrons point at the door
  for (let i = 0; i < 3; i++) r.add(chip(0.2, 0.012, 0.055), T.mark, [0.065, 1.585, -0.02 - i * 0.14], [0, 0.6, 0], true);
  fanWell(r, [0, 1.56, -0.82], 0.2);
  fanBlades(r.on('fan'), [0, 1.56, -0.82], 0.19, 5);

  // Gate towers
  for (const s of [1, -1]) {
    const tower = r.frame([0.92 * s, 0, 0.86]);
    tower.add(loft([[0.08, 0.8, 0.84, 0.18], [0.3, 0.76, 0.8, 0.17], [1.16, 0.62, 0.66, 0.14]]), S.armor);
    tower.add(loft([[0.12, 0.86, 0.9, 0.2], [0.24, 0.86, 0.9, 0.2], [0.28, 0.78, 0.82, 0.18]]), S.gunmetal);
    tower.add(block(0.3, 0.66, 0.06, { bevel: 0.02 }), T.pale, [0, 0.68, 0.37], [-0.08, 0, 0]);
    tower.add(chip(0.05, 0.4, 0.02), T.windowBlue, [0, 0.72, 0.4], [-0.08, 0, 0]);
    tower.add(loft([[1.12, 0.62, 0.66, 0.14], [1.2, 0.8, 0.84, 0.2], [1.24, 0.8, 0.84, 0.2]]), S.gunmetal);
    tower.add(loft([[1.22, 0.7, 0.74, 0.17], [1.38, 0.68, 0.72, 0.16]]), S.glass);
    for (const [x, z, yaw] of [[0, 0.37, 0], [0.35, 0, Math.PI / 2], [-0.35, 0, Math.PI / 2]] as const) tower.add(chip(0.36, 0.05, 0.015), T.window, [x, 1.3, z], [0, yaw, 0]);
    tower.add(loft([[1.37, 0.78, 0.82, 0.18], [1.41, 0.84, 0.88, 0.2], [1.47, 0.84, 0.88, 0.2], [1.56, 0.54, 0.58, 0.13]]), S.armor);
    tower.add(cylinder(0.14, 0.17, 0.05, 12), S.gunmetal, [0, 1.58, 0]);
    tower.add(block(0.09, 0.05, 0.3, { bevel: 0.015 }), S.steel, [0.29 * s, 1.52, 0]);
    // Searchlight that sweeps the approach
    const scan = r.on(s > 0 ? 'scanL' : 'scanR').frame([0.92 * s, 0, 0.86]);
    scan.add(block(0.05, 0.12, 0.08, { bevel: 0.01 }), S.steel, [0.09, 1.65, 0], [0, 0, 0], true);
    scan.add(cylinder(0.075, 0.06, 0.16, 12), T.pale, [0, 1.69, 0.02], [Math.PI / 2 + 0.25, 0, 0]);
    scan.add(rod(0.058, 0.02, 12), S.lightWarm, [0, 1.668, 0.105], [Math.PI / 2 + 0.25, 0, 0]);
  }

  // Blast door between the towers
  r.add(block(1.16, 0.96, 0.24, { bevel: 0.04 }), S.steel, [0, 0.58, 0.88]);
  r.add(chip(0.88, 0.72, 0.02), T.furnace, [0, 0.48, 1.012]);
  for (const x of [-0.36, -0.18, 0, 0.18, 0.36]) r.add(chip(0.03, 0.72, 0.025), S.frame, [x, 0.48, 1.022]);
  for (const [part, s] of [['doorL', 1], ['doorR', -1]] as const) {
    const leaf = r.on(part);
    leaf.add(block(0.48, 0.74, 0.07, { bevel: 0.02 }), T.pale, [0.242 * s, 0.48, 1.07]);
    leaf.add(block(0.3, 0.26, 0.04, { bevel: 0.015 }), S.armorDark, [0.25 * s, 0.66, 1.1]);
    leaf.add(block(0.3, 0.26, 0.04, { bevel: 0.015 }), S.armorDark, [0.25 * s, 0.32, 1.1]);
    leaf.add(chip(0.045, 0.7, 0.03), S.hazard, [0.035 * s, 0.48, 1.1]);
  }
  r.add(block(1.12, 0.16, 0.34, { bevel: 0.04, taper: [0.95, 0.7] }), S.gunmetal, [0, 0.95, 1.04]);
  hazard(r, [0, 0.95, 1.2], 0.9, 0.09, [Math.PI / 2 - 0.3, 0, 0]);
  roofPlate(r, [0, 1.1, 0.88], 0.96, 0.36, [0.42, 0, 0]);
  r.add(block(0.98, 0.09, 0.44, { bevel: 0.03, taper: [0.94, 0.6], shear: [0, -0.08] }), S.gunmetal, [0, 0.05, 1.2]);
  for (let i = 0; i < 4; i++) r.add(chip(0.84, 0.015, 0.025), S.steel, [0, 0.07 + i * 0.012, 1.36 - i * 0.07]);
  for (const s of [1, -1]) {
    r.add(rod(0.04, 0.04, 8), S.gunmetal, [0.44 * s, 1.03, 1.14]);
    r.on('gateLamps').add(rod(0.03, 0.05, 8, 0.02), S.lightWarm, [0.44 * s, 1.06, 1.14]);
  }

  // Rear: chimneys, comms mast and generator housing
  for (const s of [1, -1]) {
    r.add(cylinder(0.1, 0.13, 0.7, 12), S.steel, [0.86 * s, 1.3, -1.05]);
    r.add(cylinder(0.13, 0.13, 0.1, 12), S.gunmetal, [0.86 * s, 1.64, -1.05]);
    r.add(rod(0.075, 0.02, 10), T.furnace, [0.86 * s, 1.69, -1.05]);
    r.pipe([[0.86 * s, 0.5, -1.3], [0.86 * s, 0.9, -1.28], [0.6 * s, 1.05, -1.1]], 0.05, S.brass);
  }
  r.add(block(1.1, 0.62, 0.22, { bevel: 0.05, taper: [0.9, 0.7] }), S.gunmetal, [0, 0.4, -1.26]);
  vent(r, [0, 0.76, -1.24], 0.8, 0.16, 4);
  antenna(r, [0.5, 1.4, -0.95], 0.75);
  antenna(r, [-0.44, 1.4, -0.95], 0.5);
  for (const s of [1, -1]) railing(r, [1.07 * s, 0.95, -0.3], 1.1, 5, Math.PI / 2, 0.12);
  for (const [x, z] of [[1.0, -1.02], [-1.0, -1.02]] as const) lamp(r, [x, 0.96, z], T.window);
  r.on('lamps').add(chip(0.045, 0.06, 0.045), S.lightRed, [0.5, 2.18, -0.95]).add(chip(0.045, 0.06, 0.045), S.lightRed, [-0.44, 1.93, -0.95]);

  return b.build({ height: 1.75, radius: 1.6 }, (p, s) => {
    const open = s.busy * (0.17 + 0.04 * Math.sin(s.time * 1.7));
    p.doorL.x = open;
    p.doorR.x = -open;
    p.doorL.sx = p.doorR.sx = 1 - 0.45 * s.busy;
    p.scanL.ry = Math.sin(s.time * 0.7) * 0.8 + 0.2;
    p.scanR.ry = Math.sin(s.time * 0.6 + 2) * 0.8 - 0.2;
    p.fan.ry = s.time * (1 + s.busy * 10);
    const lit = blink(s.time, 1.8, 0.4, s.seed);
    p.lamps.sx = p.lamps.sz = 1;
    p.lamps.y = lit ? 0 : -0.07;
    p.gateLamps.y = s.busy > 0.5 ? (blink(s.time, 0.7, 0.5) ? 0 : -0.04) : -0.02;
    p.liftL.y = Math.sin(s.time * 2.6) * 0.08 * s.busy - 0.04;
    p.liftR.y = -Math.sin(s.time * 2.6) * 0.08 * s.busy - 0.04;
  });
}
