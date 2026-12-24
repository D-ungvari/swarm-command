import { block, cylinder, ModelBuilder, S, type Model, type Vec3 } from '../../../kit';
import { blink, bolts, chip, digits, hazard, lamp, loft, radial, Rig, rod, roofPlate, slab, T, vent } from './parts';

const PORTS = 8;

/** Low octagonal strongpoint: sloped armour, a firing slit on every face, sandbags and a rotating periscope. */
export function bunker(): Model {
  const b = new ModelBuilder();
  b.part('body').part('scope', [0, 1.12, 0]).part('lamps', [0, 1, 0]);
  const r = new Rig(b, 'body');
  r.add(loft([[0, 2.72, 2.72, 0.8], [0.12, 2.72, 2.72, 0.8], [0.2, 2.56, 2.56, 0.75]]), S.gunmetal);
  r.add(loft([[0.16, 2.46, 2.46, 0.72], [0.46, 2.34, 2.34, 0.69]]), T.pale);
  // Dark slot all the way round, then the heavy roof
  r.add(loft([[0.44, 2.2, 2.2, 0.65], [0.66, 2.16, 2.16, 0.64]]), T.black);
  r.add(loft([[0.62, 2.42, 2.42, 0.71], [0.68, 2.5, 2.5, 0.73], [0.78, 2.46, 2.46, 0.72], [0.98, 1.7, 1.7, 0.5], [1.02, 1.6, 1.6, 0.47]]), S.steel);
  radial(PORTS, 0, (a, i) => {
    const straight = i % 2 === 0;
    const f = r.frame([0, 0, 0], a);
    const out = straight ? 1.2 : 1.24;
    // Buttresses between the ports, a hooded port in the middle
    f.add(block(0.13, 0.5, 0.26, { bevel: 0.03, taper: [0.8, 0.5], shear: [0, -0.06] }), S.gunmetal, [straight ? 0.52 : 0.4, 0.42, out], [0, 0, 0], true);
    f.add(block(straight ? 0.66 : 0.5, 0.06, 0.2, { bevel: 0.015 }), S.hazard, [0, 0.44, out + 0.02]);
    f.add(chip(straight ? 0.56 : 0.42, 0.08, 0.02), T.window, [0, 0.55, out - 0.13]);
    f.add(cylinder(0.035, 0.035, 0.26, 8), S.gunmetal, [0.12, 0.55, out], [Math.PI / 2, 0, 0], true);
    if (straight) roofPlate(f, [0, 0.89, 0.98], 0.92, 0.36, [0.46, 0, 0]);
    else f.add(slab(0.62, 0.06, 0.34, 0.08, 0.02), T.pale, [0, 0.87, 1.02], [0.46, 0, 0]);
    // Sandbags on the diagonals
    if (!straight) for (const [x, y] of [[-0.24, 0.1], [0.02, 0.1], [0.27, 0.1], [-0.1, 0.22], [0.14, 0.22]] as const) {
      f.add(block(0.25, 0.13, 0.17, { bevel: 0.05 }), S.rubber, [x, y, 1.42 - y * 0.2]);
    }
  });
  // Entrance at the front
  r.add(block(0.62, 0.5, 0.3, { bevel: 0.04, taper: [0.9, 0.7] }), S.armor, [0, 0.27, 1.26]);
  r.add(chip(0.36, 0.34, 0.03), T.black, [0, 0.22, 1.415]);
  r.add(chip(0.28, 0.05, 0.03), T.windowBlue, [0, 0.42, 1.38]);
  hazard(r, [0, 0.03, 1.4], 0.6, 0.1);
  // Roof deck
  r.add(slab(1.5, 0.05, 1.5, 0.44, 0.02), S.gunmetal, [0, 1.03, 0]);
  digits(r, [-0.4, 1.06, 0.42], '04', 0.22);
  vent(r, [0.4, 1.06, -0.4], 0.36, 0.3, 4);
  bolts(r, [0, 1.056, 0], 1.2, 1.2, 0.028, T.pale);
  r.add(rod(0.2, 0.04, 16), S.steel, [0.4, 1.07, 0.4]);
  r.add(rod(0.14, 0.05, 16), S.hazard, [0.4, 1.08, 0.4]);
  for (const s of [1, -1]) lamp(r, [0.42 * s, 0.5, 1.38], T.window);
  const scope = r.on('scope');
  scope.add(cylinder(0.2, 0.24, 0.1, 16), S.steel, [0, 1.09, 0]);
  scope.add(cylinder(0.06, 0.07, 0.3, 10), S.gunmetal, [0, 1.26, 0]);
  scope.add(block(0.22, 0.12, 0.26, { bevel: 0.03 }), S.armor, [0, 1.42, 0.02]);
  scope.add(chip(0.14, 0.05, 0.02), T.windowBlue, [0, 1.43, 0.155]);
  for (const [x, z] of [[1.1, 0], [-1.1, 0]] as const) r.on('lamps').add(rod(0.03, 0.05, 6), S.lightRed, [x, 0.8, z]);
  const muzzles = Array.from({ length: PORTS }, (_, i): { part: string; at: Vec3 } => {
    const a = (i / PORTS) * Math.PI * 2;
    return { part: 'body', at: [Math.sin(a) * 1.38, 0.56, Math.cos(a) * 1.38] };
  });
  return b.build({ height: 1.5, radius: 1.45, muzzles }, (p, s) => {
    p.scope.ry = Math.sin(s.time * 0.35 + s.seed * 6) * 2.4;
    p.lamps.y = blink(s.time, 1.8, 0.4) ? 0 : -0.06;
  });
}
