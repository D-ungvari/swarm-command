import { BoxGeometry, type BufferGeometry } from 'three';
import {
  block, cylinder, horn, lathe, ModelBuilder, plate, ring, S, sphere, tint, type Model, type PartPose, type Surface, type Vec3,
} from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hull, louvres, MECH, PALE, rod, turned } from '../terran/parts';

const RUST: Surface = tint(S.hull, 0x7a5f4a, { metal: 0.5, rough: 0.7 });
const RUST_DARK: Surface = tint(S.hull, 0x4d3a2e, { metal: 0.45, rough: 0.8 });
const OLIVE: Surface = tint(S.hull, 0x6d7058, { metal: 0.4, rough: 0.6 });
const OLIVE_DARK: Surface = tint(S.hull, 0x494c3c, { metal: 0.4, rough: 0.65 });
const TAN: Surface = tint(S.hull, 0x8c7a56, { metal: 0.3, rough: 0.65 });
const BLACK: Surface = tint(S.frame, 0x0d0e11, { rough: 0.85 });
const STENCIL: Surface = tint(S.hull, 0xc9ccc4, { metal: 0.1, rough: 0.7 });

/** Plain box for trims too small for a chamfer. */
function chip(w: number, h: number, d: number): BufferGeometry { return new BoxGeometry(w, h, d); }

/** Points on a horizontal circle. */
function circle(n: number, r: number, y: number, cx = 0, cz = 0, offset = 0): Vec3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + offset;
    return [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
  });
}

/** Slanted black bars for a warning strip of width `w` in the XY plane, facing +Z. */
function bars(w: number, h: number, n: number): BufferGeometry {
  const pitch = w / n;
  const bar = plate([[-pitch * 0.45, -h / 2], [pitch * 0.05, -h / 2], [pitch * 0.45, h / 2], [-pitch * 0.05, h / 2]], 0.004, 0);
  return fuse(Array.from({ length: n }, (_, i) => [bar, { at: [-w / 2 + (i + 0.5) * pitch, 0, 0] as Vec3 }]));
}

function blinkLight(p: PartPose, time: number, period: number): void {
  const t = time / period;
  p.sx = p.sy = p.sz = t - Math.floor(t) < 0.35 ? 1 : 0.35;
}

/** Industrial vent stack: concrete footing, flanged riser with a cowl and fan, side line with a valve, ladder and lamps. */
export function pipe(): Model {
  const b = new ModelBuilder();
  b.part('all').part('fan', [-0.08, 1.02, 0], 'all').part('light', [0, 1.16, 0], 'all');
  b.add('all', block(0.64, 0.1, 0.52, { bevel: 0.022, taper: [0.95, 0.94] }), S.concrete, { at: [0, 0.05, 0] });
  b.add('all', block(0.46, 0.05, 0.4, { bevel: 0.014 }), S.concrete, { at: [-0.03, 0.115, 0] });
  b.add('all', bolts([[-0.27, 0.1, 0.21], [0.27, 0.1, 0.21], [-0.27, 0.1, -0.21], [0.27, 0.1, -0.21]], 0.018, 0.02), DARK);
  const main = { at: [-0.08, 0, 0] as Vec3 };
  // Riser in three flanged lengths
  b.add('all', lathe([[0.205, 0.135], [0.205, 0.165], [0.17, 0.175], [0.15, 0.2], [0.15, 0.47], [0.158, 0.475]], 18, true), RUST, main);
  b.add('all', lathe([[0.15, 0.49], [0.186, 0.49], [0.186, 0.512], [0.176, 0.515], [0.176, 0.525], [0.186, 0.528], [0.186, 0.55], [0.15, 0.55]], 18, true), MECH, main);
  b.add('all', lathe([[0.146, 0.55], [0.146, 0.79], [0.156, 0.8], [0.156, 0.83], [0.146, 0.84], [0.146, 0.9]], 18, true), RUST, main);
  b.add('all', bolts(circle(10, 0.187, 0.166, -0.08), 0.011, 0.014), DARK);
  b.add('all', bolts(circle(10, 0.171, 0.556, -0.08), 0.0095, 0.012), DARK);
  // Cowl: skirt, louvred drum, rolled rim over a dark throat
  b.add('all', lathe([[0.146, 0.88], [0.172, 0.905], [0.205, 0.95], [0.212, 0.96], [0.212, 1.065], [0.222, 1.075], [0.222, 1.1], [0.206, 1.108], [0.186, 1.1], [0.18, 1.07], [0.18, 1.0]], 18, true), RUST, main);
  b.add('all', cylinder(0.182, 0.182, 0.02, 18, 0), BLACK, { at: [-0.08, 0.99, 0] });
  b.add('all', fuse(circle(12, 0.213, 1.01, -0.08).map((at, i) => [chip(0.052, 0.07, 0.006), { at, rot: [-0.18, (i / 12) * Math.PI * 2, 0] as Vec3 }] as const)), RUST_DARK);
  b.add('fan', fuse(Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [chip(0.055, 0.008, 0.13), { at: [-0.08 + Math.sin(a) * 0.09, 1.02, Math.cos(a) * 0.09], rot: [0, a, 0.5] as Vec3 }] as const;
  })), MECH);
  b.add('fan', cylinder(0.026, 0.034, 0.04, 10, 0.006), DARK, { at: [-0.08, 1.025, 0] });
  b.add('all', fuse([0, Math.PI / 3, (Math.PI * 2) / 3].map((a) => [chip(0.4, 0.014, 0.018), { at: [-0.08, 1.085, 0], rot: [0, a, 0] as Vec3 }] as const)), MECH);
  b.add('all', ring(0.1, 0.007, 18, 5), MECH, { at: [-0.08, 1.087, 0] });
  // Warning band on the front
  b.add('all', fuse([-0.62, -0.31, 0, 0.31, 0.62].map((a) => [chip(0.047, 0.05, 0.008), { at: [-0.08 + Math.sin(a) * 0.147, 0.72, Math.cos(a) * 0.147], rot: [0, a, 0] as Vec3 }] as const)), S.hazard);
  b.add('all', fuse([-0.62, -0.31, 0, 0.31, 0.62].map((a) => [chip(0.013, 0.056, 0.004), { at: [-0.08 + Math.sin(a) * 0.152, 0.72, Math.cos(a) * 0.152], rot: [0, a, -0.5] as Vec3 }] as const)), BLACK);
  // Side line: riser, elbow into the stack, handwheel, gauge
  b.add('all', lathe([[0.1, 0.1], [0.1, 0.125], [0.072, 0.13], [0.072, 0.2], [0.062, 0.21], [0.062, 0.28], [0.078, 0.285], [0.078, 0.31], [0, 0.31]], 12, true), MECH, { at: [0.2, 0, 0.04] });
  b.add('all', horn([[0.2, 0.3, 0.04], [0.2, 0.39, 0.04], [0.17, 0.43, 0.035], [0.05, 0.43, 0.02]], 0.05, 0.05, 12, 14), MECH);
  b.add('all', cylinder(0.068, 0.068, 0.026, 12, 0.004), DARK, { at: [0.085, 0.43, 0.024], rot: [0, 0, HALF_PI] });
  b.add('all', block(0.085, 0.07, 0.085, { bevel: 0.014 }), RUST_DARK, { at: [0.2, 0.245, 0.04] });
  b.add('all', cylinder(0.012, 0.012, 0.08, 8, 0), PALE, { at: [0.2, 0.25, 0.115], rot: [HALF_PI, 0, 0] });
  b.add('all', ring(0.05, 0.009, 16, 6), S.hazard, { at: [0.2, 0.25, 0.15], rot: [HALF_PI, 0, 0] });
  b.add('all', fuse([0, 1, 2].map((k) => [chip(0.095, 0.009, 0.007), { at: [0.2, 0.25, 0.15], rot: [0, 0, (k * Math.PI) / 3] as Vec3 }] as const)), S.hazard);
  b.add('all', cylinder(0.024, 0.024, 0.02, 12, 0.003), S.brass, { at: [0.2, 0.44, 0.085], rot: [HALF_PI, 0, 0] });
  b.add('all', cylinder(0.018, 0.018, 0.004, 12, 0), STENCIL, { at: [0.2, 0.44, 0.0965], rot: [HALF_PI, 0, 0] });
  // Control box, conduit, access hatch
  b.add('all', block(0.13, 0.18, 0.07, { bevel: 0.012 }), OLIVE, { at: [-0.1, 0.34, 0.178] });
  b.add('all', block(0.104, 0.15, 0.01, { bevel: 0.003 }), OLIVE_DARK, { at: [-0.1, 0.338, 0.214] });
  b.add('all', chip(0.05, 0.022, 0.006), S.lightGreen, { at: [-0.112, 0.385, 0.22] });
  b.add('all', fuse([0, 1, 2].map((k) => [chip(0.06, 0.006, 0.006), { at: [-0.1, 0.3 - k * 0.016, 0.22] as Vec3 }] as const)), BLACK);
  b.add('all', horn([[-0.06, 0.25, 0.19], [-0.055, 0.18, 0.2], [0.02, 0.15, 0.21], [0.13, 0.15, 0.16], [0.18, 0.16, 0.1]], 0.01, 0.01, 6, 12), S.rubber);
  // Ladder up the back
  b.add('all', fuse([-0.05, 0.05].map((x) => [rod([-0.08 + x, 0.14, -0.2], [-0.08 + x, 0.98, -0.21], 0.008, 6)] as const)), MECH);
  b.add('all', fuse(Array.from({ length: 8 }, (_, k) => [rod([-0.13, 0.2 + k * 0.1, -0.2], [-0.03, 0.2 + k * 0.1, -0.2], 0.006, 5)] as const)), MECH);
  for (const x of [0.135, -0.295]) {
    b.add('all', block(0.03, 0.07, 0.03, { bevel: 0.005 }), DARK, { at: [x, 1.09, 0] });
    b.add('light', cylinder(0.014, 0.017, 0.04, 10, 0.005), S.lightRed, { at: [x, 1.145, 0] });
  }
  return b.build({ height: 1.17, radius: 0.4 }, (p, s) => {
    blinkLight(p.light, s.time + s.seed * 5, 1.4);
    p.fan.ry = s.time * (1.6 + s.seed);
  });
}

/** Relay mast: braced lattice on a bolted pad, a turning dish on a yoke, sector panels, cabinet and a blinking tip. */
export function antenna(): Model {
  const b = new ModelBuilder();
  b.part('all').part('head', [0, 1.1, 0], 'all').part('light', [0, 1.83, 0], 'all');
  b.add('all', block(0.44, 0.08, 0.44, { bevel: 0.02, taper: [0.94, 0.94] }), S.concrete, { at: [0, 0.04, 0] });
  b.add('all', block(0.34, 0.03, 0.34, { bevel: 0.008 }), DARK, { at: [0, 0.092, 0] });
  b.add('all', bolts([[-0.18, 0.082, -0.18], [0.18, 0.082, -0.18], [-0.18, 0.082, 0.18], [0.18, 0.082, 0.18]], 0.013, 0.016), PALE);
  const TOP = 1.36;
  const leg = (i: number, y: number): Vec3 => {
    const a = (i / 3) * Math.PI * 2;
    const r = 0.15 * (1 - y / 1.7);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const struts: Array<readonly [BufferGeometry]> = [];
  const rails: Array<readonly [BufferGeometry]> = [];
  for (let i = 0; i < 3; i++) {
    rails.push([rod(leg(i, 0.1), leg(i, TOP), 0.0135, 6)]);
    b.add('all', cylinder(0.02, 0.03, 0.05, 8, 0.004), MECH, { at: leg(i, 0.12) });
    [0.13, 0.36, 0.58, 0.78, 0.96, 1.12].forEach((y, k, all) => {
      const next = all[k + 1] ?? 1.27;
      struts.push([rod(leg(i, y), leg(i + 1, next), 0.006, 4)], [rod(leg(i, next), leg(i + 1, y), 0.006, 4)], [rod(leg(i, next), leg(i + 1, next), 0.0065, 4)]);
    });
  }
  b.add('all', fuse(rails), PALE);
  b.add('all', fuse(struts), MECH);
  // Cable run and its clamps
  b.add('all', horn([[0.09, 0.2, 0.09], [0.05, 0.32, 0.05], [0.03, 0.7, 0.04], [0.02, 1.05, 0.03]], 0.011, 0.011, 5, 7), S.rubber);
  b.add('all', cylinder(0.05, 0.06, 0.04, 12, 0.008), DARK, { at: [0, TOP, 0] });
  b.add('all', rod([0, 1.36, 0], [0, 1.81, 0], 0.012, 8, 0.007), PALE);
  // Yagi rungs near the tip and a guard ring
  b.add('all', fuse([[1.5, 0.18], [1.57, 0.15], [1.64, 0.12], [1.7, 0.09]].map(([y, w]) => [rod([-w / 2, y, 0], [w / 2, y, 0], 0.005, 5)] as const)), PALE);
  // Three sector panels round the top of the lattice
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    b.add('all', block(0.055, 0.2, 0.022, { bevel: 0.006 }), PALE, { at: at(0.105, 1.31), rot: [0.07, a, 0] });
    b.add('all', chip(0.042, 0.03, 0.006), OLIVE_DARK, { at: at(0.117, 1.25), rot: [0.07, a, 0] });
    b.add('all', fuse([1.26, 1.35].map((y) => [rod(at(0.03, y), at(0.1, y), 0.007, 4)] as const)), DARK);
  }
  // Equipment cabinet with louvres, status lamps and a warning strip
  b.add('all', block(0.17, 0.22, 0.11, { bevel: 0.014 }), OLIVE, { at: [0.09, 0.215, 0.13] });
  b.add('all', block(0.19, 0.02, 0.13, { bevel: 0.006 }), OLIVE_DARK, { at: [0.09, 0.332, 0.13] });
  b.add('all', fuse([[louvres(0.1, 0.07, 4, 0.014), { at: [0.09, 0.195, 0.187], rot: [HALF_PI, 0, 0] }]]), OLIVE_DARK);
  b.add('all', chip(0.03, 0.014, 0.006), S.lightBlue, { at: [0.05, 0.28, 0.187] });
  b.add('all', chip(0.014, 0.014, 0.006), S.lightGreen, { at: [0.105, 0.28, 0.187] });
  b.add('all', chip(0.15, 0.022, 0.005), S.hazard, { at: [0.09, 0.128, 0.186] });
  b.add('all', bars(0.15, 0.022, 6), BLACK, { at: [0.09, 0.128, 0.189] });

  // Dish: yoke, ribbed bowl, feed horn on three stays
  const face = { at: [0, 1.13, 0.075] as Vec3, rot: [-0.5, 0, 0] as Vec3 };
  const dish = (g: BufferGeometry, s: Surface): void => { b.add('head', fuse([[g, face]]), s); };
  b.add('head', cylinder(0.052, 0.058, 0.09, 12, 0.01), DARK, { at: [0, 1.1, 0] });
  b.add('head', fuse([-1, 1].map((s) => [beam([s * 0.03, 1.1, -0.02], [s * 0.05, 1.13, 0.08], 0.016, 0.04, { bevel: 0.003 })] as const)), MECH);
  dish(turned([[0, -0.03], [0.04, -0.035], [0.12, 0.0], [0.19, 0.05], [0.228, 0.092], [0.234, 0.1], [0.224, 0.102], [0.18, 0.062], [0.11, 0.018], [0.03, -0.006], [0, -0.008]], 20), PALE);
  dish(fuse(Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * Math.PI * 2;
    return [rod([Math.sin(a) * 0.05, Math.cos(a) * 0.05, -0.036], [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.053], 0.007, 4)] as const;
  })), MECH);
  dish(turned([[0.05, -0.05], [0.06, -0.045], [0.06, -0.02], [0.05, -0.015]], 14), DARK);
  dish(turned([[0.234, 0.09], [0.24, 0.094], [0.24, 0.1], [0.234, 0.104]], 20), S.hazard);
  dish(fuse([0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2;
    return [rod([Math.sin(a) * 0.19, Math.cos(a) * 0.19, 0.07], [0, 0, 0.2], 0.005, 5)] as const;
  })), DARK);
  dish(turned([[0, 0.175], [0.024, 0.175], [0.018, 0.21], [0.012, 0.225], [0, 0.225]], 10), MECH);
  dish(fuse([[sphere(0.011, 6), { at: [0, 0, 0.228] }]]), S.lightBlue);
  b.add('all', cylinder(0.02, 0.02, 0.014, 10, 0.003), DARK, { at: [0, 1.81, 0] });
  b.add('light', cylinder(0.014, 0.018, 0.045, 10, 0.006), S.lightRed, { at: [0, 1.838, 0] });
  return b.build({ height: 1.86, radius: 0.3 }, (p, s) => {
    p.head.ry = Math.sin(s.time * 0.25 + s.seed * 6.3) * 1.2;
    blinkLight(p.light, s.time + s.seed * 5, 1.8);
  });
}

/** Supply drop: a ribbed container with corner castings, a strapped smaller box on its lid and two fuel cans. */
export function crate(): Model {
  const b = new ModelBuilder();
  b.part('all');
  // Skids and shell
  b.add('all', fuse([-0.2, 0.2].map((x) => [block(0.07, 0.04, 0.44, { bevel: 0.008 }), { at: [x, 0.02, 0] as Vec3 }] as const)), DARK);
  b.add('all', block(0.56, 0.29, 0.4, { bevel: 0.016 }), OLIVE_DARK, { at: [0, 0.185, 0] });
  b.add('all', block(0.575, 0.05, 0.415, { bevel: 0.012, taper: [0.96, 0.95] }), OLIVE, { at: [0, 0.35, 0] });
  // Raised wall panels, long sides and ends
  const rib = block(0.036, 0.22, 0.02, { bevel: 0.006, taper: [0.9, 0.7] });
  const sides: Array<readonly [BufferGeometry, { at: Vec3; rot: Vec3 }]> = [];
  for (const s of [1, -1]) {
    for (const x of [-0.19, -0.115, 0.115, 0.19]) sides.push([rib, { at: [x, 0.185, s * 0.204], rot: [0, s > 0 ? 0 : Math.PI, 0] }]);
    for (const z of [-0.09, 0, 0.09]) sides.push([rib, { at: [s * 0.284, 0.185, z], rot: [0, s * HALF_PI, 0] }]);
  }
  b.add('all', fuse(sides), OLIVE);
  // Corner posts with castings and lifting holes
  for (const x of [-0.262, 0.262]) {
    for (const z of [-0.182, 0.182]) {
      b.add('all', block(0.05, 0.3, 0.05, { bevel: 0.008 }), MECH, { at: [x, 0.19, z] });
      b.add('all', fuse([0.05, 0.352].map((y) => [block(0.074, 0.06, 0.074, { bevel: 0.01 }), { at: [x, y, z] as Vec3 }] as const)), DARK);
      b.add('all', cylinder(0.018, 0.018, 0.005, 10, 0), BLACK, { at: [x, 0.3835, z] });
    }
  }
  // Doors: latch panel, lock lamp, stencil and warning strip
  b.add('all', block(0.16, 0.2, 0.018, { bevel: 0.006 }), OLIVE, { at: [0, 0.19, 0.206] });
  b.add('all', chip(0.006, 0.19, 0.004), BLACK, { at: [0, 0.19, 0.216] });
  b.add('all', fuse([-0.03, 0.03].map((x) => [rod([x, 0.1, 0.224], [x, 0.28, 0.224], 0.0065, 6)] as const)), PALE);
  b.add('all', fuse([-0.03, 0.03].map((x) => [block(0.036, 0.016, 0.014, { bevel: 0.003 }), { at: [x + Math.sign(x) * 0.012, 0.19, 0.228] as Vec3 }] as const)), PALE);
  b.add('all', chip(0.14, 0.024, 0.005), S.hazard, { at: [0, 0.083, 0.2165] });
  b.add('all', bars(0.14, 0.024, 6), BLACK, { at: [0, 0.083, 0.22] });
  b.add('all', fuse([0, 1, 2].map((k) => [chip(0.05 - k * 0.012, 0.012, 0.004), { at: [0.152 - k * 0.006, 0.26 - k * 0.022, 0.2015] as Vec3 }] as const)), STENCIL);
  b.add('all', chip(0.026, 0.012, 0.006), S.lightGreen, { at: [0.054, 0.264, 0.217] });
  // Lid: seams, hinges, stencil bars
  b.add('all', fuse([-0.14, 0.14].map((x) => [block(0.03, 0.012, 0.42, { bevel: 0.004 }), { at: [x, 0.377, 0] as Vec3 }] as const)), MECH);
  b.add('all', fuse([-1, 1].map((s) => [block(0.034, 0.27, 0.014, { bevel: 0.004 }), { at: [0.14 * s, 0.25, 0.212] as Vec3 }] as const)), MECH);

  // Smaller box dropped on the lid at an angle
  const at: Vec3 = [-0.085, 0.383, -0.03];
  const small = (g: BufferGeometry, s: Surface, offset: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0]): void => {
    b.add('all', fuse([[fuse([[g, { at: offset, rot }]]), { at, rot: [0, 0.4, 0] }]]), s);
  };
  small(block(0.29, 0.13, 0.22, { bevel: 0.012 }), TAN, [0, 0.067, 0]);
  small(block(0.302, 0.045, 0.232, { bevel: 0.01, taper: [0.95, 0.93] }), TAN, [0, 0.157, 0]);
  small(fuse([-0.085, 0.085].map((x) => [block(0.024, 0.19, 0.246, { bevel: 0.004 }), { at: [x, 0.092, 0] as Vec3 }] as const)), S.rubber);
  small(fuse([-0.085, 0.085].map((x) => [block(0.034, 0.03, 0.012, { bevel: 0.003 }), { at: [x, 0.115, 0.124] as Vec3 }] as const)), PALE);
  small(fuse([-1, 1].map((s) => [horn([[s * 0.147, 0.09, -0.04], [s * 0.168, 0.085, -0.03], [s * 0.168, 0.085, 0.03], [s * 0.147, 0.09, 0.04]], 0.006, 0.006, 5, 8)] as const)), DARK);
  small(chip(0.06, 0.03, 0.004), S.hazard, [0, 0.08, 0.1115]);
  small(plate([[-0.012, -0.009], [0.012, -0.009], [0, 0.011]], 0.004, 0), BLACK, [0, 0.08, 0.1145]);
  small(fuse([0, 1].map((k) => [chip(0.07, 0.004, 0.012), { at: [0, 0.181, 0.02 - k * 0.03] as Vec3 }] as const)), STENCIL);
  // Two fuel cans beside it
  for (const [x, z, yaw] of [[0.19, 0.06, 0.15], [0.2, -0.09, -0.1]] as const) {
    const can = (g: BufferGeometry, s: Surface, offset: Vec3, rot: Vec3 = [0, 0, 0]): void => {
      b.add('all', fuse([[fuse([[g, { at: offset, rot }]]), { at: [x, 0.373, z], rot: [0, yaw, 0] }]]), s);
    };
    can(hull([[-0.05, 0], [0.05, 0], [0.056, 0.02], [0.056, 0.12], [0.03, 0.15], [-0.05, 0.15], [-0.056, 0.13], [-0.056, 0.02]], 0.07, { bevel: 0.01 }), z > 0 ? RUST : S.hazard, [0, 0, 0]);
    can(fuse([-0.6, 0.6].map((r) => [chip(0.074, 0.1, 0.009), { at: [0, 0.07, 0], rot: [r, 0, 0] as Vec3 }] as const)), DARK, [0, 0, 0]);
    can(horn([[0, 0.14, -0.042], [0, 0.17, -0.036], [0, 0.174, -0.008], [0, 0.17, 0.018], [0, 0.14, 0.024]], 0.007, 0.007, 6, 10), DARK, [0, 0, 0]);
    can(cylinder(0.013, 0.015, 0.025, 8, 0.003), DARK, [0, 0.148, 0.043], [0.7, 0, 0]);
  }
  return b.build({ height: 0.6, radius: 0.4 });
}

/** Refined gas flask: capped pressure glass in a bolted cage with a carrying handle. */
export function gasCanister(): Model {
  const b = new ModelBuilder();
  b.part('all').part('gas', [0, 0.13, 0], 'all');
  const gas: Surface = { color: 0x14b84c, metal: 0, rough: 0.2, glow: 0.7 };
  b.add('all', lathe([[0, 0], [0.066, 0], [0.074, 0.008], [0.088, 0.012], [0.088, 0.034], [0.08, 0.04], [0.084, 0.046], [0.084, 0.058], [0.062, 0.066], [0, 0.066]], 16, true), DARK);
  b.add('all', lathe([[0.062, 0.196], [0.084, 0.2], [0.084, 0.212], [0.079, 0.216], [0.088, 0.222], [0.088, 0.238], [0.074, 0.252], [0.05, 0.264], [0.036, 0.268], [0.036, 0.284], [0.026, 0.292], [0, 0.292]], 16, true), PALE);
  b.add('gas', lathe([[0.05, 0.06], [0.06, 0.075], [0.062, 0.13], [0.06, 0.185], [0.05, 0.2]], 16), gas);
  b.add('gas', fuse([0.09, 0.13, 0.17].map((y) => [cylinder(0.0635, 0.0635, 0.005, 16, 0), { at: [0, y, 0] as Vec3 }] as const)), tint(gas, 0x0a5a28, { glow: 0.25 }));
  for (let i = 0; i < 4; i++) {
    const a = i * HALF_PI + 0.4;
    const out = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    b.add('all', block(0.022, 0.165, 0.014, { bevel: 0.004 }), MECH, { at: out(0.079, 0.13), rot: [0, a, 0] });
    b.add('all', fuse([0.05, 0.21].map((y) => [cylinder(0.006, 0.006, 0.006, 6, 0), { at: out(0.089, y), rot: [HALF_PI, a, 0] as Vec3 }] as const)), DARK);
  }
  b.add('all', lathe([[0.081, 0.12], [0.089, 0.123], [0.089, 0.137], [0.081, 0.14]], 16, true), S.hazard);
  b.add('all', cylinder(0.014, 0.018, 0.02, 8, 0.003), S.brass, { at: [0.045, 0.265, 0.03], rot: [0.5, 0, -0.5] });
  b.add('all', horn([[-0.032, 0.284, 0], [-0.034, 0.318, 0], [0, 0.33, 0], [0.034, 0.318, 0], [0.032, 0.284, 0]], 0.0065, 0.0065, 7, 14), DARK);
  b.add('all', chip(0.018, 0.01, 0.004), S.lightGreen, { at: [0, 0.23, 0.0885] });
  return b.build({ height: 0.34, radius: 0.12 }, (p, s) => {
    // The charge shivers inside its glass
    p.gas.sx = p.gas.sz = 1 + 0.012 * Math.sin(s.time * 5 + s.seed * 9);
  });
}
