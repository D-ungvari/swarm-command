import { block, cylinder, ModelBuilder, S, type Model } from '../../../kit';
import { blink, bolts, chip, digits, fanBlades, fanWell, hazard, loft, radial, Rig, rod, slab, T, vent } from './parts';

/** How far the block sinks when lowered: its roof then sits just above the ground collar. */
const DROP = 0.765;

/** Armoured storage block on four corner jacks. `alt` = 1 sinks it flush into its ground collar. */
export function supplyDepot(): Model {
  const b = new ModelBuilder();
  b.part('collar').part('box').part('fan', [0.36, 0.86, -0.36], 'box').part('lamps', [0, 0.86, 0], 'box').part('hatch', [-0.36, 0.86, -0.36], 'box');
  const collar = new Rig(b, 'collar');
  const box = collar.on('box');

  // Ground collar with hazard edges: all that shows beside the roof once the block is down
  radial(4, 0, (a) => {
    const f = collar.frame([0, 0, 0], a);
    f.add(block(1.5, 0.09, 0.15, { bevel: 0.025 }), S.gunmetal, [0, 0.04, 0.845]);
    hazard(f, [0, 0.092, 0.85], 0.9, 0.07);
    f.add(block(0.12, 0.06, 0.12, { bevel: 0.015 }), S.steel, [0.56, 0.1, 0.845], [0, 0, 0], true);
  });
  radial(4, Math.PI / 4, (a) => {
    const f = collar.frame([0, 0, 0], a);
    f.add(slab(0.5, 0.12, 0.24, 0.08, 0.025), S.steel, [0, 0.05, 1.08]);
    f.add(rod(0.035, 0.03, 8), T.windowBlue, [0, 0.12, 1.1]);
  });

  collar.add(chip(1.56, 0.02, 1.56), T.black, [0, 0.012, 0]);

  // Block: dark core, side armour, vents and stacked crates of plating
  box.add(loft([[0, 1.42, 1.42, 0.2], [0.72, 1.42, 1.42, 0.2]]), S.gunmetal);
  box.add(loft([[0.64, 1.44, 1.44, 0.2], [0.68, 1.54, 1.54, 0.24], [0.76, 1.54, 1.54, 0.24], [0.8, 1.46, 1.46, 0.22]]), T.pale);
  radial(4, 0, (a, i) => {
    const f = box.frame([0, 0, 0], a);
    f.add(block(0.5, 0.52, 0.08, { bevel: 0.025, taper: [1, 0.8] }), S.armor, [0.33, 0.36, 0.72], [0, 0, 0], true);
    f.add(block(0.4, 0.1, 0.04, { bevel: 0.012 }), S.armorDark, [0.33, 0.48, 0.765], [0, 0, 0], true);
    f.add(chip(0.3, 0.05, 0.02), S.gunmetal, [0.33, 0.28, 0.765], [0, 0, 0], true);
    f.add(block(0.12, 0.56, 0.12, { bevel: 0.025 }), S.steel, [0, 0.38, 0.72]);
    f.add(chip(0.05, 0.16, 0.02), i % 2 ? T.windowBlue : T.window, [0, 0.48, 0.785]);
  });
  radial(4, Math.PI / 4, (a) => {
    const f = box.frame([0, 0, 0], a);
    f.add(cylinder(0.1, 0.1, 0.66, 12), S.steel, [0, 0.36, 0.92]);
    f.add(cylinder(0.125, 0.125, 0.1, 12), S.hazard, [0, 0.56, 0.92]);
    f.add(block(0.32, 0.1, 0.22, { bevel: 0.025, taper: [0.8, 0.8] }), S.armorDark, [0, 0.72, 0.92]);
  });

  // Roof: four cells split by a cross of structural beams
  box.add(chip(1.3, 0.02, 1.3), T.black, [0, 0.8, 0]);
  box.add(block(0.13, 0.08, 1.42, { bevel: 0.02 }), T.pale, [0, 0.825, 0]);
  box.add(block(1.42, 0.08, 0.13, { bevel: 0.02 }), T.pale, [0, 0.825, 0]);
  box.add(slab(0.32, 0.06, 0.32, 0.08, 0.02), S.gunmetal, [0, 0.87, 0], [0, Math.PI / 4, 0]);
  box.add(rod(0.07, 0.02, 12), T.windowBlue, [0, 0.905, 0]);
  for (const [x, z] of [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.36], [0.36, -0.36]] as const) {
    box.add(slab(0.58, 0.05, 0.58, 0.1, 0.02), S.armor, [x, 0.825, z]);
    bolts(box, [x, 0.856, z], 0.46, 0.46, 0.022, T.pale);
  }
  vent(box, [0.36, 0.86, 0.36], 0.4, 0.38, 5);
  digits(box, [-0.36, 0.856, 0.36], '02', 0.24);
  box.add(chip(0.4, 0.012, 0.03), T.mark, [-0.36, 0.854, 0.56]);
  fanWell(box, [0.36, 0.84, -0.36], 0.19);
  fanBlades(box.on('fan'), [0.36, 0.84, -0.36], 0.18, 5);
  const hatch = box.on('hatch');
  hatch.add(cylinder(0.19, 0.21, 0.05, 16), S.steel, [-0.36, 0.87, -0.36]);
  hatch.add(chip(0.3, 0.025, 0.045), S.hazard, [-0.36, 0.9, -0.36]);
  hatch.add(chip(0.045, 0.025, 0.3), S.hazard, [-0.36, 0.9, -0.36]);
  for (const [x, z] of [[-0.67, 0.67], [0.67, 0.67], [0.67, -0.67], [-0.67, -0.67]] as const) box.on('lamps').add(chip(0.07, 0.03, 0.07), S.lightBlue, [x * 0.96, 0.8, z * 0.96], [0, Math.PI / 4, 0]);

  return b.build({ height: 0.92, radius: 1.05 }, (p, s) => {
    p.box.y = -DROP * s.alt;
    p.fan.ry = s.time * (1.2 + s.busy * 8) * (1 - s.alt);
    p.hatch.ry = Math.max(0, Math.sin(s.time * 0.5)) * 1.2;
    p.lamps.y = blink(s.time, 2.4, 0.5, s.seed) ? 0 : -0.05;
  });
}
