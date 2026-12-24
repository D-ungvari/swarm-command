import { block, cylinder, lathe, ModelBuilder, plate, S, tint, type Model } from '../../../kit';
import { blink, chip, dish, hazard, loft, radial, Rig, rod, slab, T } from './parts';

const FLUID = tint(S.lightGreen, 0x20d8b0, { glow: 1.2 });
const POWER = tint(S.lightWarm, 0xff5a14, { glow: 1.8 });

/** Shared 2x2 footing with the docking coupler on -X, the side that faces the parent building. */
function footing(r: Rig): void {
  r.add(loft([[0, 1.8, 1.8, 0.34], [0.1, 1.8, 1.8, 0.34], [0.15, 1.7, 1.7, 0.32]]), S.hull);
  r.add(block(0.2, 0.44, 0.66, { bevel: 0.04 }), S.steel, [-0.82, 0.32, 0]);
  r.add(block(0.09, 0.52, 0.76, { bevel: 0.025 }), S.gunmetal, [-0.89, 0.32, 0]);
  r.add(chip(0.05, 0.03, 0.6), S.hazard, [-0.89, 0.585, 0]);
  r.add(chip(0.02, 0.32, 0.5), S.hazard, [-0.935, 0.32, 0]);
  r.add(chip(0.02, 0.24, 0.42), T.black, [-0.94, 0.32, 0]);
}

/** Research add-on: octagonal lab with specimen tubes, a centrifuge crown and a small dish. */
export function techLab(): Model {
  const b = new ModelBuilder();
  b.part('body').part('crown', [-0.08, 1.0, -0.14]).part('dish', [0.56, 0.7, -0.52]).part('fluid', [0, 0.32, 0.6]).part('lamps', [0, 0.3, 0]);
  const r = new Rig(b, 'body');
  footing(r);
  const lab = r.frame([-0.08, 0, -0.14]);
  lab.add(loft([[0.14, 1.12, 1.12, 0.33], [0.54, 1.06, 1.06, 0.31], [0.6, 1.14, 1.14, 0.335], [0.68, 1.14, 1.14, 0.335], [0.88, 0.62, 0.62, 0.18]]), S.armor);
  lab.add(loft([[0.42, 1.095, 1.095, 0.322], [0.52, 1.085, 1.085, 0.32]]), T.window);
  radial(8, Math.PI / 8, (a) => {
    const f = lab.frame([0, 0, 0], a);
    f.add(chip(0.09, 0.5, 0.07), T.pale, [0, 0.38, 0.575]);
    f.add(block(0.07, 0.05, 0.3, { bevel: 0.012 }), T.pale, [0, 0.79, 0.46], [0.66, 0, 0]);
  });
  lab.add(cylinder(0.3, 0.32, 0.08, 18), S.gunmetal, [0, 0.9, 0]);
  const crown = r.on('crown').frame([-0.08, 0, -0.14]);
  crown.add(cylinder(0.08, 0.14, 0.1, 12), S.steel, [0, 0.98, 0]);
  radial(4, 0, (a) => {
    const f = crown.frame([0, 0, 0], a);
    f.add(chip(0.045, 0.035, 0.2), S.steel, [0, 0.99, 0.15]);
    f.add(rod(0.05, 0.12, 8), S.hazard, [0, 1.0, 0.24], [0.5, 0, 0]);
  });
  crown.add(rod(0.05, 0.02, 10), T.windowBlue, [0, 1.04, 0]);
  // Specimen tubes along the front
  for (const x of [-0.42, 0, 0.42]) {
    const f = r.frame([x, 0, 0.62]);
    f.add(cylinder(0.13, 0.15, 0.1, 12), S.steel, [0, 0.19, 0]);
    f.add(rod(0.085, 0.36, 12), S.glass, [0, 0.4, 0]);
    r.on('fluid').add(rod(0.092, 0.24, 12), FLUID, [x, 0.36, 0.62]);
    f.add(cylinder(0.1, 0.13, 0.09, 12), S.armor, [0, 0.6, 0]);
  }
  r.pipe([[-0.42, 0.63, 0.62], [-0.4, 0.74, 0.54], [-0.34, 0.7, 0.36]], 0.03, S.brass, 6);
  r.pipe([[0.42, 0.63, 0.62], [0.4, 0.74, 0.54], [0.28, 0.7, 0.36]], 0.03, S.brass, 6);
  r.add(slab(0.34, 0.4, 0.34, 0.09, 0.03, 0.85), T.pale, [0.62, 0.34, -0.52]);
  const d = r.on('dish');
  d.add(cylinder(0.05, 0.08, 0.12, 8), S.gunmetal, [0.62, 0.6, -0.52]);
  dish(d.frame([0.62, 0, -0.52]), [0, 0.74, 0.01], 0.2, 0.6, T.pale, 12);
  r.on('lamps').add(rod(0.03, 0.05, 6), S.lightRed, [0.7, 0.17, 0.34]).add(rod(0.03, 0.05, 6), S.lightRed, [-0.62, 0.17, -0.66]);
  return b.build({ height: 1.1, radius: 1.05 }, (p, s) => {
    p.crown.ry = s.time * (0.4 + s.busy * 11);
    p.dish.ry = s.time * 0.7;
    p.fluid.sy = 0.85 + 0.12 * Math.sin(s.time * (1.2 + s.busy * 4)) + s.busy * 0.1;
    p.lamps.y = blink(s.time, 1.3, 0.45, s.seed) ? 0 : -0.05;
  });
}

/** Power add-on: two banded cylinders whose glowing coils light in turn. */
export function reactor(): Model {
  const b = new ModelBuilder();
  b.part('body').part('capL', [0.42, 0.96, 0]).part('capR', [-0.36, 0.96, 0]).part('coilL', [0.42, 0.55, 0]).part('coilR', [-0.36, 0.55, 0]).part('lamps', [0, 0.3, 0]);
  const r = new Rig(b, 'body');
  footing(r);
  r.add(slab(1.5, 0.16, 1.1, 0.24, 0.03), S.armorDark, [0.03, 0.22, 0]);
  for (const [x, cap, coil] of [[0.42, 'capL', 'coilL'], [-0.36, 'capR', 'coilR']] as const) {
    const f = r.frame([x, 0, 0]);
    f.add(cylinder(0.33, 0.38, 0.14, 20), S.gunmetal, [0, 0.34, 0]);
    f.add(rod(0.25, 0.54, 18), S.frame, [0, 0.62, 0]);
    for (const y of [0.5, 0.64, 0.78]) r.on(coil).add(lathe([[0.26, -0.035], [0.292, -0.025], [0.292, 0.025], [0.26, 0.035]], 20, true), POWER, [x, y, 0]);
    radial(4, Math.PI / 4, (a) => f.frame([0, 0, 0], a).add(block(0.13, 0.6, 0.09, { bevel: 0.025 }), T.pale, [0, 0.62, 0.31]));
    f.add(lathe([[0.27, 0.86], [0.36, 0.88], [0.36, 0.96], [0.3, 1.02], [0.18, 1.02]], 20, true), S.armor);
    f.add(rod(0.19, 0.02, 14), T.black, [0, 0.99, 0]);
    const c = r.on(cap).frame([x, 0, 0]);
    radial(5, 0, (a) => c.add(chip(0.07, 0.02, 0.15), T.pale, [Math.sin(a) * 0.1, 1.02, Math.cos(a) * 0.1], [0, a, 0.4]));
    c.add(rod(0.05, 0.05, 8), POWER, [0, 1.03, 0]);
  }
  // Bridge between the cells, feeder pipes and control box
  r.add(block(0.22, 0.2, 0.3, { bevel: 0.03 }), S.hazard, [0.03, 0.72, 0]);
  for (const s of [1, -1]) r.pipe([[0.42, 0.34, 0.42 * s], [0.3, 0.42, 0.62 * s], [-0.24, 0.42, 0.62 * s], [-0.36, 0.34, 0.42 * s]], 0.045, s > 0 ? S.brass : S.steel, 6);
  hazard(r, [0, 0.155, 0.78], 0.9, 0.07);
  r.add(block(0.26, 0.24, 0.18, { bevel: 0.03, taper: [1, 0.6] }), S.armor, [0.03, 0.4, 0.6]);
  r.add(chip(0.16, 0.05, 0.02), T.windowBlue, [0.03, 0.42, 0.685], [-0.3, 0, 0]);
  for (const [x, z] of [[0.7, 0.6], [0.7, -0.6]] as const) r.on('lamps').add(rod(0.03, 0.05, 6), S.lightRed, [x, 0.17, z]);
  return b.build({ height: 1.1, radius: 1.05 }, (p, s) => {
    const rate = 1.4 + s.busy * 5;
    p.coilL.sx = p.coilL.sz = 1.0 + 0.04 * Math.sin(s.time * rate) + 0.02 * s.busy;
    p.coilR.sx = p.coilR.sz = 1.0 - 0.04 * Math.sin(s.time * rate) + 0.02 * s.busy;
    p.capL.ry = s.time * (0.6 + s.busy * 10);
    p.capR.ry = -s.time * (0.6 + s.busy * 10);
    p.lamps.y = blink(s.time, 1.5, 0.45, s.seed) ? 0 : -0.05;
  });
}

/** Rally beacon: tripod projector with a floating marker and turning pennants. */
export function rallyFlag(): Model {
  const b = new ModelBuilder();
  b.part('base').part('marker', [0, 0.62, 0]).part('halo', [0, 0.2, 0]);
  const r = new Rig(b, 'base');
  r.add(cylinder(0.11, 0.15, 0.06, 12), S.gunmetal, [0, 0.05, 0]);
  radial(3, 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.06, 0.04, 0.16, { bevel: 0.012 }), S.armor, [0, 0.035, 0.18]);
    f.add(block(0.05, 0.025, 0.05, { bevel: 0.008 }), S.hazard, [0, 0.06, 0.24]);
  });
  r.add(cylinder(0.06, 0.09, 0.05, 12), T.pale, [0, 0.1, 0]);
  r.add(rod(0.04, 0.02, 10), T.windowBlue, [0, 0.13, 0]);
  r.add(rod(0.01, 0.4, 5), T.windowBlue, [0, 0.33, 0]);
  const m = r.on('marker');
  m.add(rod(0.014, 0.3, 6), S.steel, [0, 0.64, 0]);
  m.add(lathe([[0, 0.44], [0.055, 0.52], [0, 0.6]], 4, true), T.windowBlue);
  const pennant = plate([[0, 0.08], [0.24, 0.0], [0.17, -0.02], [0.24, -0.05], [0, -0.09]], 0.018, 0.005);
  radial(2, 0, (a) => m.frame([0, 0, 0], a).add(pennant, S.armor, [0.014, 0.71, 0]).add(chip(0.012, 0.17, 0.026), T.mark, [0.02, 0.705, 0]));
  m.add(rod(0.022, 0.04, 6, 0.004), T.windowBlue, [0, 0.81, 0]);
  r.on('halo').add(lathe([[0.15, 0.195], [0.17, 0.195], [0.17, 0.205], [0.15, 0.205]], 20, true), T.windowBlue);
  return b.build({ height: 0.84, radius: 0.28 }, (p, s) => {
    p.marker.ry = s.time * 1.6;
    p.marker.y = Math.sin(s.time * 2.2) * 0.02;
    const t = (s.time * 0.7) % 1;
    p.halo.y = t * 0.28;
    p.halo.sx = p.halo.sz = 1 - t * 0.75;
  });
}

/** Light tubular scaffold round a 3x3 site: corner masts, two ledger levels, planks and work lights. */
export function bunkerScaffold(): Model {
  const b = new ModelBuilder();
  b.part('frame');
  const r = new Rig(b, 'frame');
  const e = 1.36;
  const steel = tint(S.steel, 0x7a828a);
  radial(4, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    // Corner mast (right-hand corner of each side)
    f.add(slab(0.24, 0.06, 0.24, 0.05, 0.015), S.gunmetal, [e, 0.03, e]);
    f.add(rod(0.04, 1.4, 6), S.hazard, [e, 0.72, e]);
    f.add(block(0.13, 0.1, 0.13, { bevel: 0.02 }), S.armor, [e, 1.38, e]);
    // Mid posts, ledgers and cross braces
    f.add(rod(0.026, 1.3, 5), steel, [0, 0.65, e]);
    for (const y of [0.66, 1.3]) {
      f.add(rod(0.026, e * 2, 5), y > 1 ? S.hazard : steel, [0, y, e], [0, 0, Math.PI / 2]);
      f.add(chip(0.07, 0.07, 0.07), S.gunmetal, [0, y, e]);
    }
    const len = Math.hypot(e, 0.64);
    const lean = Math.atan2(0.64, e);
    f.add(rod(0.016, len, 4), steel, [e / 2, 0.98, e], [0, 0, Math.PI / 2 - lean]);
    f.add(rod(0.016, len, 4), steel, [-e / 2, 0.98, e], [0, 0, Math.PI / 2 + lean]);
    f.add(rod(0.016, len, 4), steel, [e / 2, 0.34, e], [0, 0, Math.PI / 2 + lean]);
    f.add(rod(0.016, len, 4), steel, [-e / 2, 0.34, e], [0, 0, Math.PI / 2 - lean]);
    // Plank decks on alternating halves
    const side = i % 2 ? 1 : -1;
    f.add(chip(1.2, 0.03, 0.17), T.mid, [0.66 * side, 0.69, e - 0.1]);
    f.add(chip(1.2, 0.012, 0.03), S.hazard, [0.66 * side, 0.71, e - 0.03]);
    for (const x of [0.3, 0.66, 1.02]) f.add(chip(0.03, 0.02, 0.18), S.gunmetal, [x * side, 0.675, e - 0.1]);
    // Work light aimed at the site
    f.add(block(0.14, 0.1, 0.07, { bevel: 0.018 }), S.gunmetal, [e - 0.02, 1.47, e - 0.02], [0.5, Math.PI * 1.25, 0]);
    f.add(chip(0.1, 0.06, 0.02), S.lightWarm, [e - 0.05, 1.455, e - 0.05], [0.5, Math.PI * 1.25, 0]);
  });
  return b.build({ height: 1.5, radius: 1.7 });
}
