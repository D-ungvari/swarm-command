import { block, cylinder, lathe, ModelBuilder, ring, S, sphere, tint, type Model, type Surface } from '../../kit';
import { rod } from './propkit';

const RUST: Surface = tint(S.hull, 0x7a5f4a, { metal: 0.5, rough: 0.7 });
const OLIVE: Surface = tint(S.hull, 0x6d7058, { metal: 0.4, rough: 0.6 });

function blinkLight(p: { sx: number; sy: number; sz: number }, time: number, period: number): void {
  const t = time / period;
  p.sx = p.sy = p.sz = t - Math.floor(t) < 0.35 ? 1 : 0.35;
}

/** Industrial vent stack: concrete footing, flanged pipe with an elbow, grille mouth and warning lights. */
export function pipe(): Model {
  const b = new ModelBuilder();
  b.part('all').part('light', [0, 1.12, 0], 'all');
  b.add('all', block(0.62, 0.12, 0.5, { bevel: 0.03, taper: [0.92, 0.9] }), S.concrete, { at: [0, 0.06, 0] });
  b.add('all', lathe([[0.2, 0.1], [0.2, 0.16], [0.15, 0.18], [0.15, 0.5], [0.185, 0.51], [0.185, 0.56], [0.15, 0.57], [0.15, 0.92], [0.2, 1.0], [0.2, 1.1], [0.16, 1.1], [0.15, 0.98], [0, 0.98]], 12, true), RUST, { at: [-0.08, 0, 0] });
  b.add('all', cylinder(0.148, 0.148, 0.01, 12, 0), S.frame, { at: [-0.08, 1.0, 0] });
  for (const z of [-0.06, 0.02, 0.1]) b.add('all', block(0.27, 0.015, 0.03, { bevel: 0.004 }), S.steel, { at: [-0.08, 1.075, z - 0.02] });
  b.add('all', block(0.31, 0.04, 0.05, { bevel: 0.008 }), S.hazard, { at: [-0.08, 0.78, 0.135], scale: [0.6, 1, 0.8] });
  // Side line and valve
  b.add('all', lathe([[0.075, 0.1], [0.075, 0.38], [0.095, 0.39], [0.095, 0.43], [0.06, 0.45], [0, 0.45]], 8, true), S.steel, { at: [0.2, 0, 0.04] });
  b.add('all', cylinder(0.045, 0.045, 0.2, 8, 0), S.steel, { at: [0.09, 0.3, 0.04], rot: [0, 0, Math.PI / 2] });
  b.add('all', ring(0.055, 0.011, 10, 3), S.brass, { at: [0.2, 0.5, 0.04] });
  b.add('all', cylinder(0.012, 0.012, 0.08, 5, 0), S.steel, { at: [0.2, 0.47, 0.04] });
  // Control box
  b.add('all', block(0.12, 0.17, 0.08, { bevel: 0.014 }), OLIVE, { at: [-0.08, 0.36, 0.18] });
  b.add('all', block(0.07, 0.03, 0.01, { bevel: 0.002 }), S.lightGreen, { at: [-0.08, 0.4, 0.224] });
  b.add('light', block(0.035, 0.05, 0.035, { bevel: 0.008 }), S.lightRed, { at: [0.11, 1.12, 0] });
  b.add('light', block(0.035, 0.05, 0.035, { bevel: 0.008 }), S.lightRed, { at: [-0.27, 1.12, 0] });
  return b.build({ height: 1.15, radius: 0.4 }, (p, s) => blinkLight(p.light, s.time + s.seed * 5, 1.4));
}

/** Relay mast: tripod lattice, tilted dish, panel aerials, blinking tip. */
export function antenna(): Model {
  const b = new ModelBuilder();
  b.part('all').part('head', [0, 1.1, 0], 'all').part('light', [0, 1.82, 0], 'all');
  b.add('all', block(0.4, 0.1, 0.4, { bevel: 0.025, taper: [0.88, 0.88] }), S.concrete, { at: [0, 0.05, 0] });
  b.add('all', block(0.16, 0.16, 0.12, { bevel: 0.018 }), OLIVE, { at: [0.1, 0.18, 0.12] });
  b.add('all', block(0.08, 0.02, 0.01, { bevel: 0.002 }), S.lightBlue, { at: [0.1, 0.21, 0.183] });
  const leg = (i: number, y: number): [number, number, number] => {
    const a = (i / 3) * Math.PI * 2; const r = 0.15 * (1 - y / 1.6);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  for (let i = 0; i < 3; i++) {
    b.add('all', rod(leg(i, 0.08), leg(i, 1.35), 0.014, 4), S.steel);
    for (const y of [0.15, 0.45, 0.75, 1.0]) b.add('all', rod(leg(i, y), leg(i + 1, y + 0.27), 0.007, 3), S.gunmetal);
  }
  b.add('all', rod([0, 1.3, 0], [0, 1.8, 0], 0.012, 5), S.steel);
  b.add('all', block(0.16, 0.012, 0.012, { bevel: 0.003 }), S.steel, { at: [0, 1.55, 0] });
  b.add('all', block(0.1, 0.012, 0.012, { bevel: 0.003 }), S.steel, { at: [0, 1.65, 0] });
  const tilt: [number, number, number] = [1.05, 0, 0];
  b.add('head', cylinder(0.05, 0.05, 0.1, 8), S.gunmetal, { at: [0, 1.1, 0] });
  b.add('head', lathe([[0.02, 0], [0.12, 0.02], [0.2, 0.07], [0.215, 0.075], [0.2, 0.045], [0.12, -0.01], [0.02, -0.03]], 14, true), S.hull, { at: [0, 1.12, 0.08], rot: tilt });
  b.add('head', rod([0, 1.12, 0.08], [0, 1.21, 0.24], 0.009, 4), S.steel);
  b.add('head', block(0.03, 0.03, 0.03, { bevel: 0.007 }), S.lightBlue, { at: [0, 1.215, 0.25] });
  b.add('light', sphere(0.022, 6), S.lightRed, { at: [0, 1.82, 0] });
  return b.build({ height: 1.85, radius: 0.3 }, (p, s) => {
    p.head.ry = Math.sin(s.time * 0.25 + s.seed * 6.3) * 1.2;
    blinkLight(p.light, s.time + s.seed * 5, 1.8);
  });
}

/** Supply crates: one strapped container with a smaller one dropped on top. */
export function crate(): Model {
  const b = new ModelBuilder();
  b.part('all');
  b.add('all', block(0.58, 0.36, 0.42, { bevel: 0.03 }), OLIVE, { at: [0, 0.2, 0] });
  for (const x of [-0.25, 0.25]) for (const z of [-0.17, 0.17]) b.add('all', block(0.1, 0.4, 0.1, { bevel: 0.02 }), S.gunmetal, { at: [x, 0.2, z] });
  for (const x of [-0.1, 0.1]) b.add('all', block(0.04, 0.38, 0.44, { bevel: 0.01 }), S.steel, { at: [x, 0.205, 0] });
  b.add('all', block(0.13, 0.12, 0.02, { bevel: 0.006 }), S.hazard, { at: [0, 0.22, 0.213] });
  b.add('all', block(0.03, 0.03, 0.015, { bevel: 0.004 }), S.lightGreen, { at: [0.17, 0.3, 0.215] });
  b.add('all', block(0.3, 0.2, 0.26, { bevel: 0.022 }), tint(S.hull, 0x8c7a56, { metal: 0.3, rough: 0.65 }), { at: [-0.1, 0.49, -0.02], rot: [0, 0.4, 0] });
  b.add('all', block(0.05, 0.215, 0.275, { bevel: 0.008 }), S.gunmetal, { at: [-0.1, 0.49, -0.02], rot: [0, 0.4, 0] });
  b.add('all', block(0.09, 0.07, 0.015, { bevel: 0.004 }), S.lightWarm, { at: [-0.005, 0.5, 0.083], rot: [0, 0.4, 0], scale: [0.5, 0.3, 1] });
  return b.build({ height: 0.6, radius: 0.4 });
}

/** Refined gas flask: caged, glowing green sight glass. */
export function gasCanister(): Model {
  const b = new ModelBuilder();
  b.part('all').part('gas', [0, 0.13, 0], 'all');
  b.add('all', lathe([[0, 0], [0.07, 0], [0.085, 0.015], [0.085, 0.05], [0.06, 0.06], [0, 0.06]], 14, true), S.gunmetal);
  b.add('all', lathe([[0, 0.2], [0.06, 0.2], [0.085, 0.21], [0.085, 0.24], [0.05, 0.265], [0.03, 0.27], [0.03, 0.295], [0, 0.295]], 14, true), S.hull);
  b.add('gas', cylinder(0.062, 0.062, 0.145, 14, 0), { color: 0x35f07a, metal: 0, rough: 0.2, glow: 1.3 }, { at: [0, 0.13, 0] });
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + 0.4;
    b.add('all', block(0.022, 0.16, 0.018, { bevel: 0.004 }), S.steel, { at: [Math.sin(a) * 0.075, 0.13, Math.cos(a) * 0.075], rot: [0, a, 0] });
  }
  b.add('all', ring(0.075, 0.009, 14, 5), S.hazard, { at: [0, 0.13, 0] });
  b.add('all', ring(0.03, 0.007, 10, 4), S.steel, { at: [0, 0.31, 0], rot: [Math.PI / 2, 0, 0] });
  return b.build({ height: 0.33, radius: 0.12 });
}
