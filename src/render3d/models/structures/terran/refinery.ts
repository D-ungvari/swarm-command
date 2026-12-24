import { block, capsule, cylinder, lathe, ModelBuilder, plate, S, sphere, tint, type Model } from '../../../kit';
import { blink, chip, hazard, loft, radial, railing, Rig, rod, slab, T } from './parts';

const GAS = tint(S.lightGreen, 0x1fe05a, { glow: 1.5 });
const GAS_DIM = tint(S.lightGreen, 0x18b84a, { glow: 1.1 });

/** Gas works built over the geyser: domed separator, storage tanks, flare stack and a rocking pump. */
export function refinery(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('beam', [0.34, 0.98, 0.34]).part('rod', [0.34, 0.6, 0.7], 'body').part('valve', [-0.3, 1.04, 0.12])
    .part('flare', [0.5, 1.56, -0.5]).part('lamps', [0, 0.5, 0]).part('pumpL', [-0.36, 0.25, 0.86]);
  const r = new Rig(b, 'body');

  // Skid frame with corner anchors straddling the vent
  r.add(loft([[0, 1.78, 1.78, 0.34], [0.08, 1.78, 1.78, 0.34], [0.13, 1.7, 1.7, 0.32]]), S.gunmetal);
  r.add(chip(1.3, 0.02, 1.3), T.mid, [0, 0.135, 0]);
  radial(4, Math.PI / 4, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.42, 0.24, 0.3, { bevel: 0.05, taper: [0.7, 0.6] }), S.armor, [0, 0.18, 1.02]);
    f.add(cylinder(0.05, 0.05, 0.1, 8), T.pale, [0, 0.32, 1.02]);
  });
  hazard(r, [0, 0.14, 0.8], 0.9, 0.07);

  // Domed separator with a green sight ring
  const tank = r.frame([-0.3, 0, 0.12]);
  tank.add(cylinder(0.52, 0.58, 0.18, 24), S.gunmetal, [0, 0.2, 0]);
  tank.add(lathe([[0.48, 0.28], [0.48, 0.62], [0.44, 0.78], [0.34, 0.9], [0.18, 0.97], [0, 0.98]], 28), S.armor);
  tank.add(lathe([[0.47, 0.43], [0.5, 0.45], [0.5, 0.51], [0.47, 0.53]], 28, true), GAS_DIM);
  tank.add(lathe([[0.48, 0.38], [0.53, 0.39], [0.53, 0.43], [0.48, 0.44]], 24, true), S.steel);
  tank.add(lathe([[0.48, 0.52], [0.53, 0.53], [0.53, 0.57], [0.48, 0.58]], 24, true), S.steel);
  radial(6, 0.3, (a) => {
    const f = tank.frame([0, 0, 0], a);
    f.add(block(0.09, 0.42, 0.07, { bevel: 0.015 }), T.pale, [0, 0.5, 0.5]);
    f.add(block(0.08, 0.05, 0.3, { bevel: 0.012 }), T.pale, [0, 0.83, 0.38], [0.66, 0, 0]);
  });
  tank.add(cylinder(0.14, 0.18, 0.1, 14), S.steel, [0, 0.99, 0]);
  const valve = r.on('valve').frame([-0.3, 0, 0.12]);
  valve.add(lathe([[0.13, 1.09], [0.16, 1.08], [0.16, 1.12], [0.13, 1.13]], 16, true), S.hazard);
  valve.add(chip(0.28, 0.02, 0.03), S.hazard, [0, 1.105, 0]).add(chip(0.03, 0.02, 0.28), S.hazard, [0, 1.105, 0]);

  // Flare stack on a braced base, burning green
  const stack = r.frame([0.5, 0, -0.5]);
  stack.add(slab(0.56, 0.3, 0.56, 0.14, 0.04, 0.85), S.armorDark, [0, 0.26, 0]);
  stack.add(cylinder(0.14, 0.2, 1.05, 16), T.pale, [0, 0.9, 0]);
  for (const y of [0.62, 0.92, 1.2]) stack.add(cylinder(0.2 - y * 0.03, 0.205 - y * 0.03, 0.06, 16), S.gunmetal, [0, y, 0]);
  stack.add(lathe([[0.14, 1.38], [0.21, 1.46], [0.21, 1.56], [0.17, 1.56], [0.13, 1.48]], 18, true), S.gunmetal);
  stack.add(rod(0.15, 0.02, 16), T.black, [0, 1.47, 0]);
  radial(4, 0, (a) => {
    const f = stack.frame([0, 0, 0], a);
    f.add(chip(0.035, 0.8, 0.035), S.steel, [0, 0.68, 0.26], [-0.2, 0, 0]);
  });
  const flare = r.on('flare');
  flare.add(lathe([[0.11, 1.48], [0.12, 1.54], [0.09, 1.66], [0.05, 1.72], [0, 1.735]], 14), GAS, [0.5, 0, -0.5]);
  // Burner basket: curved bars closing over the flame
  radial(6, 0, (a) => stack.pipe([[Math.sin(a) * 0.18, 1.52, Math.cos(a) * 0.18], [Math.sin(a) * 0.185, 1.66, Math.cos(a) * 0.185], [Math.sin(a) * 0.09, 1.8, Math.cos(a) * 0.09]], 0.018, S.gunmetal, 6));
  stack.add(cylinder(0.08, 0.11, 0.06, 12), S.steel, [0, 1.82, 0]);

  // Storage: two upright bullets at the back left, one lying tank on the right
  for (const [x, z, h] of [[-0.62, -0.58, 0.72], [-0.18, -0.62, 0.6]] as const) {
    r.add(capsule(0.19, h - 0.2, 16), S.hull, [x, 0.14 + h / 2 + 0.06, z]);
    r.add(cylinder(0.215, 0.215, 0.07, 16), S.armor, [x, 0.14 + h * 0.68, z]);
    r.add(cylinder(0.215, 0.215, 0.05, 16), S.gunmetal, [x, 0.3, z]);
    r.add(cylinder(0.05, 0.06, 0.08, 8), S.steel, [x, h + 0.29, z]);
    r.add(chip(0.045, h * 0.36, 0.03), GAS_DIM, [x, 0.46, z + 0.185]);
  }
  // Pipework
  r.pipe([[-0.62, 0.98, -0.58], [-0.62, 1.1, -0.5], [-0.42, 1.1, -0.36], [-0.32, 0.95, -0.16]], 0.04, S.brass);
  r.pipe([[-0.18, 0.86, -0.62], [-0.1, 0.98, -0.62], [0.14, 0.98, -0.58], [0.36, 0.9, -0.52]], 0.045, S.steel);
  r.pipe([[0.14, 0.56, 0.0], [0.34, 0.56, -0.06], [0.46, 0.5, -0.26]], 0.06, S.steel);
  r.pipe([[0.72, 0.2, -0.3], [0.78, 0.34, 0], [0.72, 0.2, 0.36]], 0.04, S.brass);
  r.pipe([[-0.74, 0.2, 0.4], [-0.84, 0.3, 0.1], [-0.76, 0.24, -0.4]], 0.035, S.rubber);
  for (const [x, y, z] of [[0.24, 0.56, -0.03], [0.02, 0.985, -0.6]] as const) r.add(cylinder(0.085, 0.085, 0.05, 10), S.gunmetal, [x, y, z], [0, 0, Math.PI / 2]);

  // Rocking pump over the well head
  const pump = r.frame([0.34, 0, 0.34]);
  pump.add(slab(0.62, 0.12, 0.8, 0.12, 0.03), S.steel, [0.06, 0.18, 0.08]);
  const side = plate([[-0.22, 0], [0.22, 0], [0.06, 0.8], [-0.06, 0.8]], 0.05, 0.012);
  pump.add(side, S.hazard, [0.15, 0.2, 0], [0, Math.PI / 2, 0], true);
  pump.add(cylinder(0.06, 0.06, 0.4, 10), S.gunmetal, [0, 0.98, 0], [0, 0, Math.PI / 2]);
  const beam = r.on('beam').frame([0.34, 0, 0.34]);
  beam.add(block(0.15, 0.14, 0.9, { bevel: 0.03 }), S.armor, [0, 1.0, 0.02]);
  beam.add(block(0.24, 0.26, 0.16, { bevel: 0.04 }), S.gunmetal, [0, 0.95, -0.42]);
  beam.add(block(0.2, 0.24, 0.13, { bevel: 0.03, taper: [1, 0.6] }), T.pale, [0, 0.95, 0.46]);
  beam.add(chip(0.09, 0.012, 0.4), T.mark, [0, 1.075, 0.02]);
  const plunger = r.on('rod').frame([0.34, 0, 0.34]);
  plunger.add(rod(0.03, 0.5, 8), T.pale, [0, 0.64, 0.46]);
  pump.add(cylinder(0.09, 0.12, 0.26, 12), S.gunmetal, [0, 0.34, 0.46]);
  pump.add(lathe([[0.1, 0.42], [0.13, 0.43], [0.13, 0.46], [0.1, 0.47]], 14, true), GAS, [0, 0, 0.46]);
  // Collection hopper at the front where gas canisters are filled
  r.add(block(0.4, 0.3, 0.24, { bevel: 0.04, taper: [0.9, 0.6], shear: [0, -0.05] }), T.pale, [-0.36, 0.26, 0.76]);
  r.on('pumpL').add(chip(0.24, 0.09, 0.03), GAS, [-0.36, 0.25, 0.86], [-0.25, 0, 0]);
  railing(r, [-0.86, 0.13, 0.05], 0.8, 4, Math.PI / 2, 0.13);
  for (const [x, z] of [[0.72, 0.72], [-0.72, 0.72]] as const) r.on('lamps').add(sphere(0.035, 8), S.lightWarm, [x, 0.385, z]);

  return b.build({ height: 1.85, radius: 1.05 }, (p, s) => {
    const rate = 1.7 + s.busy * 2.2;
    const rock = Math.sin(s.time * rate);
    p.beam.rx = rock * 0.17;
    p.rod.y = -rock * 0.075;
    p.valve.ry = Math.sin(s.time * 0.35) * 2;
    const flicker = 0.85 + 0.12 * Math.sin(s.time * 13) + 0.08 * Math.sin(s.time * 31);
    p.flare.sy = 0.75 + flicker * 0.2 + s.busy * 0.15;
    p.flare.sx = p.flare.sz = 0.8 + s.busy * 0.25 + 0.08 * Math.sin(s.time * 17);
    p.lamps.y = blink(s.time, 2, 0.5) ? 0 : -0.06;
    p.pumpL.sx = 0.75 + 0.25 * Math.sin(s.time * 1.7);
  });
}
