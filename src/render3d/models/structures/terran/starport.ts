import { block, cylinder, lathe, ModelBuilder, plate, S, type Model } from '../../../kit';
import { antenna, blink, bolts, chip, digits, dish, fanBlades, fanWell, hazard, loft, radial, railing, Rig, rod, roofPlate, slab, T, vent } from './parts';

const PX = 0.2;
const PZ = 0.26;
const DECK = 0.62;

/** Raised octagonal landing deck with lit guide marks, a control tower and two jointed service arms. */
export function starport(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('armL', [1.22, 0.9, -0.62]).part('foreL', [1.16, 1.36, -0.16], 'armL')
    .part('armR', [-0.86, 0.9, -0.62]).part('foreR', [-0.78, 1.36, -0.16], 'armR')
    .part('weldL', [1.02, 1.06, 0.41], 'foreL').part('weldR', [-0.62, 1.06, 0.41], 'foreR')
    .part('dish', [-1.0, 1.98, -1.0]).part('fan', [1.02, 0.98, -1.06])
    .part('lampA', [0, DECK, 0]).part('lampB', [0, DECK, 0]).part('lift', [PX, DECK, PZ]).part('beam', [PX, DECK, PZ]);
  const r = new Rig(b, 'body');

  // Deck on raked pylons
  const pad = r.frame([PX, 0, PZ]);
  pad.add(loft([[0.02, 1.7, 1.7, 0.5], [0.4, 1.8, 1.8, 0.53]]), S.frame);
  pad.add(loft([[0.36, 1.9, 1.9, 0.56], [0.48, 2.24, 2.24, 0.66], [0.58, 2.24, 2.24, 0.66], [DECK, 2.14, 2.14, 0.63]]), T.pale);
  pad.add(loft([[0.5, 2.26, 2.26, 0.665], [0.52, 2.28, 2.28, 0.67], [0.555, 2.28, 2.28, 0.67], [0.57, 2.26, 2.26, 0.665]]), S.hazard);
  radial(8, 0, (a, i) => {
    const f = pad.frame([0, 0, 0], a);
    f.add(block(0.3, 0.46, 0.26, { bevel: 0.05, taper: [1.1, 0.5], shear: [0, 0.06] }), i % 2 ? S.gunmetal : S.armor, [0, 0.24, 1.0]);
    if (i % 2 === 0) f.add(chip(0.16, 0.05, 0.03), T.windowBlue, [0, 0.3, 1.13]);
  });
  // Deck surface: eight team-coloured wedges round a central lift
  const wedge = plate([[-0.16, 0.4], [0.16, 0.4], [0.36, 0.92], [-0.36, 0.92]], 0.035, 0.012);
  pad.add(loft([[DECK - 0.01, 2.08, 2.08, 0.61], [DECK + 0.006, 2.08, 2.08, 0.61]]), S.gunmetal);
  radial(8, 0, (a) => {
    const f = pad.frame([0, 0, 0], a + Math.PI);
    f.add(wedge, S.armor, [0, DECK + 0.012, 0], [-Math.PI / 2, 0, 0]);
    f.add(chip(0.07, 0.012, 0.24), T.mark, [0, DECK + 0.034, -0.62]);
  });
  pad.add(lathe([[0.5, DECK + 0.028], [0.5, DECK + 0.04], [0.56, DECK + 0.04], [0.56, DECK + 0.028]], 32, true), T.mark);
  pad.add(cylinder(0.4, 0.42, 0.05, 24), S.gunmetal, [0, DECK + 0.01, 0]);
  const lift = r.on('lift').frame([PX, 0, PZ]);
  lift.add(cylinder(0.33, 0.33, 0.06, 24), S.steel, [0, DECK + 0.025, 0]);
  lift.add(chip(0.36, 0.012, 0.07), S.hazard, [0, DECK + 0.06, 0]).add(chip(0.07, 0.012, 0.36), S.hazard, [0, DECK + 0.06, 0]);
  r.on('beam').frame([PX, 0, PZ]).add(lathe([[0.34, DECK + 0.02], [0.375, DECK + 0.02], [0.375, DECK + 0.05], [0.34, DECK + 0.05]], 28, true), T.windowBlue);
  radial(16, 0, (a, i) => {
    const rr = i % 2 ? 1.06 : 0.99;
    const f = pad.frame([0, 0, 0], a);
    f.add(rod(0.05, 0.035, 8), T.black, [0, DECK + 0.016, rr]);
    r.on(i % 2 ? 'lampA' : 'lampB').frame([PX, 0, PZ], a).add(rod(0.036, 0.03, 8), i % 2 ? T.windowBlue : T.window, [0, DECK + 0.035, rr]);
  });

  // Control tower, rear left
  const tower = r.frame([-1.0, 0, -1.0]);
  tower.add(loft([[0, 0.76, 0.76, 0.16], [0.12, 0.76, 0.76, 0.16], [0.16, 0.7, 0.7, 0.15], [1.2, 0.5, 0.5, 0.12]]), T.pale);
  for (const yaw of [0, Math.PI / 2]) {
    const f = tower.frame([0, 0, 0], yaw);
    f.add(block(0.2, 0.96, 0.07, { bevel: 0.02 }), S.armor, [0, 0.62, 0.31], [-0.1, 0, 0]);
    f.add(chip(0.05, 0.6, 0.02), T.window, [0, 0.66, 0.345], [-0.1, 0, 0]);
  }
  tower.add(loft([[1.12, 0.5, 0.5, 0.12], [1.3, 0.8, 0.8, 0.2], [1.36, 0.8, 0.8, 0.2]]), S.gunmetal);
  tower.add(loft([[1.34, 0.7, 0.7, 0.18], [1.56, 0.76, 0.76, 0.2]]), S.glass);
  tower.add(loft([[1.4, 0.73, 0.73, 0.188], [1.44, 0.74, 0.74, 0.19]]), T.window);
  tower.add(loft([[1.54, 0.8, 0.8, 0.2], [1.58, 0.88, 0.88, 0.23], [1.66, 0.88, 0.88, 0.23], [1.74, 0.6, 0.6, 0.15]]), S.armor);
  tower.add(cylinder(0.14, 0.18, 0.1, 12), S.gunmetal, [0, 1.77, 0]);
  const head = r.on('dish').frame([-1.0, 0, -1.0]);
  head.add(cylinder(0.05, 0.06, 0.14, 8), S.steel, [0, 1.87, 0]);
  dish(head, [0, 1.98, 0.02], 0.26, 0.5);
  antenna(tower, [-0.3, 1.68, -0.28], 0.45, S.lightRed);

  // Hangar block along the back edge with fan and fuel tanks
  r.add(loft([[0, 1.72, 0.76, 0.16], [0.1, 1.72, 0.76, 0.16], [0.14, 1.64, 0.68, 0.14], [0.8, 1.6, 0.62, 0.14], [0.9, 1.46, 0.5, 0.1]]), T.pale, [0.42, 0, -1.02]);
  roofPlate(r, [0.24, 0.92, -1.02], 0.86, 0.46);
  digits(r, [0.24, 0.97, -1.06], '05', 0.16);
  fanWell(r, [1.02, 0.94, -1.04], 0.19);
  fanBlades(r.on('fan'), [1.02, 0.94, -1.04], 0.18, 5);
  vent(r, [0.42, 0.62, -1.4], 1.0, 0.24, 5, [-Math.PI / 2, 0, 0]);
  for (const z of [0.16, 0.52]) {
    r.add(cylinder(0.15, 0.15, 0.52, 14, 0.05), S.hull, [-1.16, 0.3, z + 0.1]);
    r.add(cylinder(0.165, 0.165, 0.06, 14), S.hazard, [-1.16, 0.42, z + 0.1]);
  }
  r.pipe([[-1.16, 0.56, 0.26], [-1.16, 0.7, 0.3], [-1.02, 0.72, 0.36], [-0.86, 0.56, 0.4]], 0.035, S.brass);
  r.add(slab(0.44, 0.08, 0.9, 0.1), S.gunmetal, [-1.14, 0.04, 0.44]);

  // Service arms: shoulder blocks at the back of the deck, booms reaching over it
  for (const [x, s, arm, fore] of [[1.22, 1, 'armL', 'foreL'], [-0.82, -1, 'armR', 'foreR']] as const) {
    r.add(slab(0.4, 0.84, 0.44, 0.1, 0.04, 0.85), S.armorDark, [x, 0.44, -0.62]);
    r.add(cylinder(0.15, 0.18, 0.12, 14), S.gunmetal, [x, 0.9, -0.62]);
    const a = r.on(arm).frame([x, 0, -0.62]);
    a.add(block(0.22, 0.24, 0.26, { bevel: 0.04 }), S.hazard, [0, 1.02, 0]);
    a.add(block(0.15, 0.17, 0.72, { bevel: 0.035, taper: [0.85, 0.95] }), T.pale, [0, 1.2, 0.24], [-0.72, 0, 0]);
    a.add(cylinder(0.035, 0.035, 0.5, 8), S.steel, [0.1 * s, 1.08, 0.26], [0.88, 0, 0]);
    const f = r.on(fore).frame([x, 0, -0.62]);
    f.add(cylinder(0.11, 0.11, 0.22, 12), S.gunmetal, [0, 1.4, 0.48], [0, 0, Math.PI / 2]);
    f.add(block(0.13, 0.13, 0.62, { bevel: 0.03, taper: [0.8, 1] }), S.armor, [-0.1 * s, 1.36, 0.76], [0.14, -0.35 * s, 0]);
    f.add(cylinder(0.075, 0.09, 0.14, 10), S.gunmetal, [-0.2 * s, 1.26, 1.03]);
    f.add(rod(0.012, 0.16, 6), S.steel, [-0.2 * s, 1.14, 1.03]);
    r.on(s > 0 ? 'weldL' : 'weldR').frame([x, 0, -0.62]).add(lathe([[0, 1.02], [0.035, 1.05], [0.045, 1.08], [0, 1.11]], 6), T.weld, [-0.2 * s, 0, 1.03]);
    f.add(chip(0.05, 0.02, 0.2), T.window, [-0.09 * s, 1.44, 0.7], [0.14, -0.35 * s, 0]);
  }
  // Front stairs, edge rails and warning strip
  const stair = r.frame([-0.78, 0, 1.2], -Math.PI / 4);
  for (let i = 0; i < 5; i++) stair.add(block(0.4, 0.035, 0.11, { bevel: 0.008 }), S.steel, [0, 0.09 + i * 0.115, -i * 0.075]);
  stair.add(block(0.04, 0.72, 0.12, { bevel: 0.01 }), S.hazard, [0.22, 0.3, -0.13], [-0.58, 0, 0], true);
  hazard(pad, [0, DECK + 0.03, 0.985], 0.6, 0.08);
  railing(pad, [1.08, DECK, 0], 0.8, 4, Math.PI / 2, 0.12);
  bolts(pad, [0, DECK + 0.03, 0], 1.3, 1.3, 0.03, T.pale);

  return b.build({ height: 2.0, radius: 1.62 }, (p, s) => {
    const w = s.busy;
    const a = Math.sin(s.time * 1.3) * w;
    const c = Math.sin(s.time * 1.7 + 1.2) * w;
    p.armL.ry = -0.12 + 0.25 * a - 0.16 * w + 0.03 * Math.sin(s.time * 0.5);
    p.armR.ry = 0.12 + 0.25 * c + 0.16 * w - 0.03 * Math.sin(s.time * 0.45);
    p.foreL.rx = -0.25 + 0.4 * w + 0.16 * c;
    p.foreR.rx = -0.25 + 0.4 * w + 0.16 * a;
    p.weldL.sx = p.weldL.sy = p.weldL.sz = 0.001 + w * (Math.sin(s.time * 43) * Math.sin(s.time * 5) > 0 ? 1.2 : 0.2);
    p.weldR.sx = p.weldR.sy = p.weldR.sz = 0.001 + w * (Math.sin(s.time * 39) * Math.sin(s.time * 4 + 1) > 0 ? 1.2 : 0.2);
    if (s.build < 1) {
      // Overhanging pieces would be printed in mid-air, so they arrive with the finished building
      p.foreL.sx = p.foreL.sy = p.foreL.sz = p.foreR.sx = p.foreR.sy = p.foreR.sz = 0.001;
    }
    p.dish.ry = s.time * 0.6;
    p.fan.ry = s.time * (0.9 + w * 9);
    const chase = blink(s.time, 1.6 - w, 0.5);
    p.lampA.y = chase ? 0 : -0.03;
    p.lampB.y = chase ? -0.03 : 0;
    p.lift.y = w * (0.05 + 0.05 * Math.sin(s.time * 1.1));
    p.beam.y = 0.012 * w;
    const pulse = 1 + 0.03 * w * Math.sin(s.time * 4);
    p.beam.sx = p.beam.sz = pulse;
  });
}
