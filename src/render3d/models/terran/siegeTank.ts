import { BoxGeometry, type BufferGeometry } from 'three';
import { block, clamp01, cylinder, horn, lathe, lerp, ModelBuilder, plate, S, smooth, tint, type Model, type Placement, type Poses, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { beam, DARK, fuse, HALF_PI, hull, MECH, PALE, piston, rod, stage, turned } from './parts';
import { bump, drive, rock, scan, sinceShot, slide } from './tankMotion';
import { buildTrack, declareTrack, runTrack, trackLayout, type TrackSpec } from './tracks';

type Point = readonly [number, number];

const GUN_Y = 0.757;
const BARREL_X = 0.082;
const BARREL_Y = 0.764;
const MOUTH = 1.2;
const POD_X = 0.53;
const FRONT = { front: { z: 0.64, links: 12 }, back: { z: 0.3, links: 10 } };
const REAR = { front: { z: -0.3, links: 10 }, back: { z: -0.64, links: 11 } };
/** Track pods: name, side, front or back. */
const PODS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]] as const;
const spec = (n: string, side: number, end: number): TrackSpec => ({
  name: `t${n}`, parent: `pod${n}`, x: POD_X * side, width: 0.25, pitch: 0.12, ...(end > 0 ? FRONT : REAR),
});
const LAYOUT_F = trackLayout(spec('', 1, 1));
const LAYOUT_B = trackLayout(spec('', 1, -1));
const RUN = PODS.map(([n, side, end]) => ({
  pod: `pod${n}`, side, end, layout: end > 0 ? LAYOUT_F : LAYOUT_B, names: [`t${n}Top`, `t${n}Front`, `t${n}Back`] as const,
}));

/** Slate plating, so that the team panels and the pale guns stand out. */
const SLATE = tint(S.hull, 0x515a64, { metal: 0.4, rough: 0.5 });
const SKIRT = tint(MECH, 0x4a525b);
const TRIM = tint(S.hull, 0x79828b, { metal: 0.45 });
const GUN = tint(S.hull, 0xc9cbc6, { metal: 0.3, rough: 0.42, wear: 0.35 });
/** The long gun is the whitest thing on the ground: a tank that has dug in is known by it from far away. */
const LONG_GUN = tint(S.hull, 0xd2d3cd, { metal: 0.05, rough: 0.65, wear: 0.12, glow: 0.08 });
/** Bright yellow for what only comes out to dig in: it lies low, in the shadow of the hull. */
const WARNING = tint(S.hazard, 0xffc21f, { metal: 0.05, wear: 0.2, glow: 0.16 });
const BLACK = tint(S.frame, 0x0b0c0e, { metal: 0.3, rough: 0.85 });
const COIL = tint(S.lightBlue, 0x2f94ff, { glow: 1.5 });
const EMBER = tint(S.lightWarm, 0xff7a2a, { glow: 1.1 });

/** Unbevelled box for slots, stripes and slats too small for a chamfer to show. */
const chip = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);

/** Bolt heads facing +Y without the hidden underside. */
function bolts(points: readonly Vec3[], r: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const head = lathe([[r, -r * 0.5], [r * 0.8, r * 0.5], [0, r * 0.5]], 6, true);
  return fuse(points.map((at) => [head, { at }] as const));
}

/** Louvred vent facing +Y: `n` tilted slats across Z over a black backing. */
function louvres(w: number, d: number, n: number, h: number): BufferGeometry {
  const pitch = d / n;
  const slat = chip(w, h * 0.4, pitch * 0.8);
  return fuse(Array.from({ length: n }, (_, i) => [slat, { at: [0, 0, (i + 0.5) * pitch - d / 2], rot: [0.45, 0, 0] }] as const));
}

/** Outline seen from above, [x, z], extruded along Y and centred on it. */
function plan(outline: ReadonlyArray<Point>, height: number, bevel = 0.015): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  return plate(outline.map(([x, z]) => [x, -z] as const), height, bevel).rotateX(-HALF_PI);
}

/** Placement for a detail lying on the slope from a to b ([z, y] points): local +Y is the surface normal. */
function lay(a: Point, b: Point, x = 0, along = 0.5, lift = 0): Placement {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return {
    at: [x, a[1] + (b[1] - a[1]) * along + Math.cos(angle) * lift, a[0] + (b[0] - a[0]) * along - Math.sin(angle) * lift],
    rot: [-angle, 0, 0],
  };
}

/** Hip, knee and ankle of the left bracing leg as [x, y], and the links between them. */
const HIP: Point = [0.36, 0.5];
const KNEE: Point = [0.74, 0.515];
const ANKLE: Point = [0.935, 0.13];
const ARM = Math.hypot(KNEE[0] - HIP[0], KNEE[1] - HIP[1]);
const SHIN = Math.hypot(ANKLE[0] - KNEE[0], ANKLE[1] - KNEE[1]);
const ARM_REST = Math.atan2(KNEE[1] - HIP[1], KNEE[0] - HIP[0]);
const SHIN_REST = Math.atan2(ANKLE[1] - KNEE[1], ANKLE[0] - KNEE[0]);
const HULL_Y = 0.35;
const planted = { arm: 0, shin: 0 };

/** Bend of a bracing leg that keeps its claw where it landed while the hull sits `dx`, `dy` off its place and `roll` over to that side. */
function plant(dx: number, dy: number, roll: number): void {
  const ox = ANKLE[0] - dx;
  const oy = ANKLE[1] - HULL_Y - dy;
  const cs = Math.cos(roll);
  const sn = Math.sin(roll);
  const x = ox * cs + oy * sn - HIP[0];
  const y = oy * cs - ox * sn + HULL_Y - HIP[1];
  const d = Math.min(ARM + SHIN - 1e-3, Math.hypot(x, y));
  const lead = Math.atan2(y, x);
  planted.arm = lead + Math.acos(Math.max(-1, Math.min(1, (ARM * ARM + d * d - SHIN * SHIN) / (2 * ARM * d)))) - ARM_REST;
  const kx = Math.cos(planted.arm + ARM_REST) * ARM;
  const ky = Math.sin(planted.arm + ARM_REST) * ARM;
  planted.shin = Math.atan2(y - ky, x - kx) - SHIN_REST - planted.arm;
}

/** One track unit with its fender, skirts and the arm that joins it to the hull. */
function buildPod(b: ModelBuilder, n: string, side: number, end: number): void {
  const pod = `pod${n}`;
  const t = spec(n, side, end);
  buildTrack(b, t);
  const x = POD_X * side;
  const outer = x + 0.15 * side;
  const inner = x - 0.145 * side;
  const front = end > 0;

  // Skirts leave the shoes proud all round
  const skirt: Point[] = front
    ? [[0.14, 0.14], [0.22, 0.06], [0.68, 0.06], [0.8, 0.12], [0.85, 0.24], [0.81, 0.36], [0.7, 0.44], [0.28, 0.42], [0.15, 0.33]]
    : [[-0.82, 0.13], [-0.72, 0.06], [-0.24, 0.06], [-0.14, 0.14], [-0.13, 0.3], [-0.22, 0.38], [-0.68, 0.42], [-0.8, 0.35]];
  b.add(pod, hull(skirt, 0.055, { bevel: 0.014 }), SKIRT, { at: [outer, 0, 0] });
  b.add(pod, hull(skirt, 0.045, { bevel: 0.01 }), SKIRT, { at: [inner, 0, 0] });
  const raised: Point[] = front
    ? [[0.33, 0.1], [0.66, 0.1], [0.76, 0.15], [0.795, 0.24], [0.76, 0.33], [0.52, 0.33], [0.46, 0.27], [0.33, 0.27]]
    : [[-0.76, 0.16], [-0.68, 0.1], [-0.28, 0.1], [-0.19, 0.16], [-0.19, 0.27], [-0.27, 0.33], [-0.64, 0.35], [-0.75, 0.3]];
  b.add(pod, hull(raised, 0.03, { bevel: 0.009 }), TRIM, { at: [outer + 0.032 * side, 0, 0] });
  const face = outer + 0.049 * side;
  const flat: Vec3 = [0, 0, -HALF_PI * side];
  // Service hatch, slots and bolts on the skirt
  const hz = front ? 0.63 : -0.36;
  b.add(pod, fuse([0, 1, 2, 3].map((i) => [chip(0.012, 0.014, 0.1), { at: [0, i * 0.03, 0] }])), S.frame, { at: [face - 0.002 * side, front ? 0.17 : 0.16, hz] });
  b.add(pod, block(0.014, 0.1, 0.13, { bevel: 0.005 }), SLATE, { at: [face, front ? 0.185 : 0.21, front ? 0.42 : -0.58] });
  b.add(pod, chip(0.014, 0.018, 0.06), DARK, { at: [face + 0.008 * side, front ? 0.185 : 0.24, front ? 0.42 : -0.58] });
  const studs: Point[] = front ? [[0.36, 0.125], [0.64, 0.125], [0.745, 0.295], [0.56, 0.305]] : [[-0.66, 0.125], [-0.3, 0.125], [-0.22, 0.25], [-0.3, 0.305], [-0.62, 0.32]];
  b.add(pod, bolts(studs.map(([z, y]) => [-y * side, 0, z] as Vec3), 0.013), DARK, { at: [face - 0.002 * side, 0, 0], rot: flat });
  const boss: Vec3 = front ? [outer + 0.03 * side, 0.36, 0.25] : [outer + 0.03 * side, 0.4, -0.3];
  if (front) {
    b.add(pod, cylinder(0.085, 0.1, 0.05, 8, 0.012), SLATE, { at: boss, rot: flat });
    b.add(pod, cylinder(0.05, 0.05, 0.065, 8, 0.01), DARK, { at: boss, rot: flat });
  }
  // Grab rail and stowage straps on the cheek
  if (front) {
    const rx = outer + 0.062 * side;
    b.add(pod, rod([rx, 0.5, 0.36], [rx, 0.5, 0.64], 0.009, 6), PALE);
    b.add(pod, fuse([0.36, 0.5, 0.64].map((z) => [chip(0.03, 0.02, 0.016), { at: [rx - 0.012 * side, 0.5, z] }])), DARK);
    b.add(pod, fuse([0, 1].map((i) => [chip(0.012, 0.05, 0.02), { at: [outer + 0.044 * side, 0.41, 0.44 + i * 0.05] }])), S.hazard);
  }
  // Running gear on the inner side, seen once the pods swing out
  for (const z of front ? [0.33, 0.62] : [-0.32, -0.62]) {
    b.add(pod, cylinder(0.11, 0.12, 0.04, 10, 0.01), DARK, { at: [inner - 0.025 * side, 0.21, z], rot: [0, 0, HALF_PI * side] });
    b.add(pod, cylinder(0.045, 0.05, 0.07, 8, 0.01), PALE, { at: [inner - 0.03 * side, 0.21, z], rot: [0, 0, HALF_PI * side] });
  }

  // Fender: wraps over the top and down the leading face, with a team panel let into it
  const cover: Point[] = front
    ? [[0.905, 0.385], [0.955, 0.37], [0.962, 0.415], [0.895, 0.505], [0.7, 0.61], [0.24, 0.61], [0.08, 0.54], [0.03, 0.41], [0.09, 0.41], [0.13, 0.48], [0.26, 0.545], [0.7, 0.545], [0.83, 0.475]]
    : [[-0.88, 0.37], [-0.825, 0.445], [-0.67, 0.51], [-0.37, 0.485], [-0.33, 0.52], [-0.4, 0.57], [-0.7, 0.575], [-0.87, 0.49], [-0.935, 0.4], [-0.93, 0.355]];
  b.add(pod, hull(cover, 0.345, { bevel: 0.013 }), SLATE, { at: [x + 0.005 * side, 0, 0] });
  const flash: Point[] = front
    ? [[0.17, 0.585], [0.25, 0.6], [0.7, 0.6], [0.888, 0.497], [0.93, 0.44], [0.945, 0.45], [0.9, 0.517], [0.709, 0.627], [0.24, 0.627], [0.16, 0.6]]
    : [[-0.385, 0.55], [-0.405, 0.588], [-0.708, 0.594], [-0.88, 0.502], [-0.925, 0.436], [-0.91, 0.43], [-0.86, 0.48], [-0.7, 0.56]];
  b.add(pod, hull(flash, 0.31, { bevel: 0.009 }), S.armor, { at: [x + 0.005 * side, 0, 0] });
  // Cheek that ties the fender to the skirt
  const cheek: Point[] = front
    ? [[0.05, 0.4], [0.2, 0.34], [0.56, 0.36], [0.66, 0.43], [0.84, 0.485], [0.7, 0.575], [0.24, 0.58], [0.09, 0.52]]
    : [[-0.88, 0.39], [-0.78, 0.36], [-0.66, 0.42], [-0.4, 0.44], [-0.38, 0.53], [-0.7, 0.545], [-0.85, 0.45]];
  b.add(pod, hull(cheek, 0.04, { bevel: 0.012 }), SLATE, { at: [outer + 0.022 * side, 0, 0] });
  if (front) {
    const a: Point = [0.7, 0.627];
    const c: Point = [0.9, 0.517];
    b.add(pod, fuse([-0.045, -0.015, 0.015, 0.045].map((dx) => [chip(0.016, 0.016, 0.075), lay([0.36, 0.627], a, dx, 0.2, 0.002)])), DARK, { at: [x, 0, 0] });
    b.add(pod, chip(0.18, 0.012, 0.02), S.hazard, lay(a, c, x + 0.005 * side, 0.86, 0.003));
    b.add(pod, chip(0.24, 0.014, 0.012), S.frame, lay([0.36, 0.627], a, x + 0.005 * side, 0.48, 0));
    b.add(pod, bolts([[0.13, 0, 0], [-0.13, 0, 0]].map(([dx]) => [dx, 0, 0] as Vec3), 0.013), DARK, lay([0.24, 0.627], [0.7, 0.627], x, 0.9, 0.002));
    b.add(pod, bolts([[0.128, 0, 0], [-0.128, 0, 0]], 0.013), DARK, lay([0.709, 0.627], [0.9, 0.517], x, 0.6, 0.003));
    b.add(pod, block(0.06, 0.03, 0.03, { bevel: 0.007 }), S.lightWarm, { at: [x - 0.09 * side, 0.41, 0.956], rot: [-0.15, 0, 0] });
    b.add(pod, block(0.09, 0.05, 0.025, { bevel: 0.008 }), DARK, { at: [x - 0.09 * side, 0.41, 0.95], rot: [-0.15, 0, 0] });
  } else {
    b.add(pod, chip(0.17, 0.012, 0.15), S.frame, { at: [x, 0.592, -0.6] });
    b.add(pod, louvres(0.15, 0.14, 4, 0.034), MECH, { at: [x, 0.604, -0.6] });
    b.add(pod, chip(0.18, 0.012, 0.02), S.hazard, lay([-0.88, 0.502], [-0.708, 0.594], x, 0.3, 0.003));
    b.add(pod, chip(0.07, 0.03, 0.02), S.lightRed, { at: [x + 0.08 * side, 0.385, -0.928] });
    b.add(pod, bolts([[0.128, 0, 0], [-0.128, 0, 0]], 0.013), DARK, { at: [x, 0.593, -0.44] });
  }

  // Arm: a boxed beam and a ram that slide out of the hull with the pod
  const z = 0.46 * end;
  b.add(pod, beam([x - 0.13 * side, 0.27, z], [0.02 * side, 0.29, z], 0.15, 0.13, { bevel: 0.025 }), WARNING);
  b.add(pod, cylinder(0.1, 0.1, 0.2, 12, 0.018), DARK, { at: [x - 0.18 * side, 0.27, z] });
  const [sleeve, shaft] = piston([x - 0.15 * side, 0.4, z - 0.09 * end], [0.03 * side, 0.36, z - 0.09 * end], 0.032, 0.45);
  b.add(pod, sleeve, S.hazard);
  b.add(pod, shaft, PALE);
}

/** Bracing leg, authored planted. Folded, the arm is the wing between the pods and the shin tucks in under it. */
function buildLeg(b: ModelBuilder, n: string, side: number): void {
  const z = -0.02;
  const arm = `leg${n}`;
  const shin = `shin${n}`;
  const foot = `foot${n}`;
  const at = (x: number, y: number, dz = 0): Vec3 => [x * side, y, z + dz];
  b.add(arm, cylinder(0.07, 0.07, 0.24, 12, 0.014).rotateX(HALF_PI), DARK, { at: at(0.36, 0.5) });
  b.add(arm, beam(at(0.36, 0.5), at(0.74, 0.52), 0.13, 0.09, { bevel: 0.02 }), MECH);
  const wing: Point[] = [[0.3, -0.17], [0.58, -0.15], [0.8, -0.1], [0.845, -0.02], [0.8, 0.07], [0.52, 0.085], [0.3, 0.1]];
  b.add(arm, plan(wing.map(([x, dz]) => [x * side, dz + z] as const), 0.055, 0.014), SLATE, { at: [0, 0.603, 0] });
  b.add(arm, plan(([[0.53, -0.115], [0.77, -0.07], [0.8, -0.02], [0.77, 0.04], [0.53, 0.05]] as Point[]).map(([x, dz]) => [x * side, dz + z] as const), 0.03, 0.008), S.armor, { at: [0, 0.633, 0] });
  b.add(arm, fuse([0, 1, 2].map((i) => [chip(0.022, 0.02, 0.1), { at: [(0.39 + i * 0.035) * side, 0.63, z - 0.035] }])), DARK);
  b.add(arm, bolts([[0.34, 0.632, -0.13], [0.34, 0.632, 0.06], [0.5, 0.632, -0.12], [0.5, 0.632, 0.06]].map(([x, y, dz]) => [x * side, y, dz + z] as Vec3), 0.012), DARK);

  b.add(shin, cylinder(0.058, 0.058, 0.17, 12, 0.012).rotateX(HALF_PI), DARK, { at: at(0.74, 0.515) });
  b.add(shin, cylinder(0.036, 0.036, 0.19, 10, 0.008).rotateX(HALF_PI), PALE, { at: at(0.74, 0.515) });
  b.add(shin, beam(at(0.74, 0.52), at(0.93, 0.14), 0.09, 0.12, { bevel: 0.02 }), MECH);
  b.add(shin, beam(at(0.795, 0.48), at(0.93, 0.22), 0.05, 0.13, { bevel: 0.016 }), SLATE);
  b.add(shin, beam(at(0.832, 0.46), at(0.937, 0.26), 0.03, 0.085, { bevel: 0.009 }), S.armor);
  const [sleeve, shaft] = piston(at(0.68, 0.48), at(0.87, 0.17), 0.032, 0.5);
  b.add(shin, sleeve, DARK);
  b.add(shin, shaft, PALE);
  b.add(shin, chip(0.03, 0.025, 0.14), S.hazard, { at: at(0.955, 0.205), rot: [0, 0, 0.47 * side] });

  // A pad in warning colours, two toes outward and a heel spur
  b.add(foot, cylinder(0.05, 0.05, 0.075, 12, 0.012).rotateX(HALF_PI), DARK, { at: at(0.935, 0.13) });
  b.add(foot, plan(([[0.82, -0.1], [1, -0.14], [1.05, 0], [1, 0.14], [0.82, 0.1]] as Point[]).map(([x, dz]) => [x * side, dz + z] as const), 0.075, 0.016), WARNING, { at: [0, 0.06, 0] });
  b.add(foot, fuse([-0.094, -0.034, 0.03, 0.09].map((dz) => [plan([[-0.105, dz - 0.012], [0.095, dz + 0.004], [0.095, dz + 0.034], [-0.105, dz + 0.018]].map(([x, along]) => [x * side, along] as const), 0.012, 0.002), {}])), BLACK, { at: at(0.935, 0.101) });
  for (const f of [1, -1]) {
    b.add(foot, hull([[0, 0], [0.13, 0], [0.15, 0.015], [0.08, 0.085], [0, 0.095]], 0.1, { bevel: 0.014, front: 0.6 }), WARNING, { at: at(0.97, 0.002, 0.082 * f), rot: [0, (HALF_PI - 0.22 * f * side) * side, 0] });
    b.add(foot, block(0.05, 0.02, 0.05, { bevel: 0.006 }), DARK, { at: at(1.04, 0.088, 0.096 * f), rot: [0, 0, -0.55 * side] });
  }
  b.add(foot, hull([[0, 0], [0.11, 0], [0.12, 0.015], [0, 0.07]], 0.09, { bevel: 0.012, front: 0.6 }), DARK, { at: at(0.84, 0.002), rot: [0, -HALF_PI * side, 0] });
}

/** Four-tracked assault gun. Digs in on two clawed legs, swings its track units out and splits the gun into a long shock cannon. */
export function siegeTank(): Model {
  const b = new ModelBuilder();
  b.part('base').part('hull', [0, 0.35, 0], 'base');
  for (const [n, side, end] of PODS) {
    b.part(`pod${n}`, [0.32 * side, 0.27, 0.46 * end], 'base');
    declareTrack(b, spec(n, side, end));
  }
  b.part('turret', [0, 0.56, -0.12], 'hull')
    .part('cradle', [0, 0.75, 0.06], 'turret')
    .part('tube', [0, GUN_Y, 0.3], 'cradle')
    .part('core', [0, GUN_Y, 0.55], 'tube')
    .part('breech', [0, 0.68, -0.615], 'turret')
    .part('case', [0, 0.745, -0.54], 'turret')
    .part('antenna', [0.21, 0.89, -0.44], 'turret')
    .part('sight', [-0.2, 0.9, 0], 'turret')
    .part('lamp', [0.06, 0.96, -0.2], 'turret')
    .part('flaps', [0, 0.578, -0.905], 'hull');
  for (const [n, side] of [['L', 1], ['R', -1]] as const) {
    b.part(`rail${n}`, [0.062 * side, GUN_Y, 0.4], 'cradle')
      .part(`shroud${n}`, [0.19 * side, GUN_Y, 0.4], 'cradle')
      .part(`leg${n}`, [0.36 * side, 0.5, -0.02], 'hull')
      .part(`shin${n}`, [0.74 * side, 0.52, -0.02], `leg${n}`)
      .part(`foot${n}`, [ANKLE[0] * side, 0.13, -0.02], `shin${n}`);
  }
  for (const [n, side, end] of PODS) buildPod(b, n, side, end);
  buildLeg(b, 'L', 1);
  buildLeg(b, 'R', -1);

  // Chassis: a narrow keel that the arms slide out of, under a wider deck
  b.add('hull', hull([[-0.82, 0.22], [-0.74, 0.14], [0.6, 0.14], [0.74, 0.2], [0.76, 0.4], [0.66, 0.48], [-0.74, 0.48], [-0.84, 0.4]], 0.5, { bevel: 0.03 }), MECH);
  // Flanks bared when the pods swing out: a belly panel and the collars the arms slide through
  b.add('hull', hull([[-0.27, 0.2], [0.27, 0.2], [0.27, 0.36], [0.22, 0.42], [-0.22, 0.42], [-0.27, 0.36]], 0.03, { bevel: 0.01 }), SLATE, { at: [0.262, 0, 0] }, true);
  b.add('hull', fuse([0, 1, 2, 3].map((i) => [chip(0.012, 0.014, 0.16), { at: [0.281, 0.25 + i * 0.032, 0.12] }])), S.frame, {}, true);
  for (const z of [0.46, -0.46]) b.add('hull', block(0.06, 0.2, 0.22, { bevel: 0.018 }), DARK, { at: [0.265, 0.28, z] }, true);
  const deck: Point[] = [[0.17, 0.78], [0.31, 0.62], [0.33, 0.2], [0.36, 0.1], [0.36, -0.2], [0.33, -0.3], [0.31, -0.74], [0.2, -0.86]];
  b.add('hull', plan([...deck, ...[...deck].reverse().map(([x, z]) => [-x, z] as const)], 0.11, 0.022), SLATE, { at: [0, 0.5, 0] });
  // Nose: bolted glacis, perforated intake, tow eyes
  b.add('hull', hull([[0.7, 0.14], [0.82, 0.2], [0.83, 0.4], [0.74, 0.53], [0.66, 0.53]], 0.34, { bevel: 0.018, top: 0.86 }), SLATE);
  b.add('hull', hull([[0.81, 0.37], [0.845, 0.39], [0.75, 0.55], [0.6, 0.572], [0.6, 0.545], [0.73, 0.53]], 0.17, { bevel: 0.008 }), S.armorDark);
  b.add('hull', block(0.24, 0.15, 0.02, { bevel: 0.006 }), S.frame, { at: [0, 0.275, 0.823], rot: [-0.03, 0, 0] });
  b.add('hull', fuse([-0.09, -0.045, 0, 0.045, 0.09].map((x) => [chip(0.014, 0.14, 0.02), { at: [x, 0.275, 0.835] }])), MECH);
  b.add('hull', bolts([[0.13, 0, -0.03], [-0.13, 0, -0.03], [0.13, 0, 0.09], [-0.13, 0, 0.09]], 0.014), DARK, { at: [0, 0.35, 0.828], rot: [HALF_PI, 0, 0] });
  b.add('hull', beam([0.1, 0.17, 0.76], [0.1, 0.19, 0.88], 0.045, 0.05, { bevel: 0.01 }), S.hazard, {}, true);
  b.add('hull', block(0.075, 0.07, 0.05, { bevel: 0.012 }), DARK, { at: [0.215, 0.4, 0.752] }, true);
  b.add('hull', block(0.05, 0.03, 0.012, { bevel: 0.004 }), S.lightWarm, { at: [0.215, 0.405, 0.781] }, true);
  // Deck furniture between the fenders
  b.add('hull', louvres(0.12, 0.16, 5, 0.035), DARK, { at: [0.22, 0.565, 0.42] }, true);
  b.add('hull', chip(0.36, 0.02, 0.25), S.frame, { at: [0, 0.556, -0.7] });
  b.add('hull', louvres(0.34, 0.24, 6, 0.045), MECH, { at: [0, 0.575, -0.7] });
  b.add('hull', fuse([-1, 1].map((s) => [block(0.03, 0.045, 0.26, { bevel: 0.008 }), { at: [0.19 * s, 0.57, -0.7] }])), PALE);
  // Spine from the ring to the nose with the driver's hatch and periscopes
  b.add('hull', hull([[0.2, 0.545], [0.66, 0.545], [0.62, 0.585], [0.2, 0.6]], 0.2, { bevel: 0.01, top: 0.82, front: 0.8 }), SLATE);
  b.add('hull', plan([[0.05, 0.6], [0.065, 0.56], [0.065, 0.46], [0.05, 0.42], [-0.05, 0.42], [-0.065, 0.46], [-0.065, 0.56], [-0.05, 0.6]], 0.02, 0.006), PALE, { at: [0, 0.592, 0], rot: [0.04, 0, 0] });
  b.add('hull', fuse([-0.035, 0, 0.035].map((x) => [chip(0.026, 0.02, 0.02), { at: [x, 0.592, 0.625] }])), DARK);
  b.add('hull', fuse([-0.035, 0, 0.035].map((x) => [chip(0.018, 0.01, 0.006), { at: [x, 0.594, 0.635] }])), S.lightBlue);
  b.add('hull', chip(0.045, 0.012, 0.012), DARK, { at: [0, 0.606, 0.45] });
  b.add('hull', bolts([[0.13, 0.555, 0.68], [0.24, 0.555, 0.58], [0.29, 0.555, 0.28], [0.27, 0.555, -0.52], [0.27, 0.555, -0.72]], 0.013), DARK, {}, true);
  b.add('hull', beam([0.17, 0.558, 0.62], [0.28, 0.558, 0.5], 0.03, 0.02, { bevel: 0.006 }), S.hazard, {}, true);
  b.add('hull', horn([[0.3, 0.56, -0.44], [0.28, 0.6, -0.4], [0.22, 0.61, -0.36], [0.16, 0.6, -0.34]], 0.018, 0.018, 6, 6), S.rubber, {}, true);
  // Tail: engine block, twin exhausts, coolant bottles
  b.add('hull', hull([[-0.93, 0.26], [-0.9, 0.2], [-0.78, 0.2], [-0.78, 0.5], [-0.88, 0.5], [-0.93, 0.44]], 0.4, { bevel: 0.018, top: 0.9 }), SLATE);
  b.add('hull', louvres(0.26, 0.14, 4, 0.04), DARK, { at: [0, 0.35, -0.935], rot: [-HALF_PI, 0, 0] });
  b.add('hull', chip(0.12, 0.025, 0.012), S.lightRed, { at: [0, 0.465, -0.918], rot: [-0.6, 0, 0] });
  b.add('hull', turned([[0, 0], [0.045, 0], [0.05, 0.02], [0.05, 0.11], [0.042, 0.12], [0.033, 0.06], [0, 0.06]], 12).rotateY(Math.PI), MECH, { at: [0.12, 0.525, -0.84], rot: [0.35, 0, 0] }, true);
  b.add('hull', cylinder(0.032, 0.032, 0.01, 10, 0).rotateX(HALF_PI), EMBER, { at: [0.12, 0.548, -0.903], rot: [0.35, 0, 0] }, true);

  for (const x of [0.12, -0.12]) {
    b.add('flaps', cylinder(0.05, 0.05, 0.01, 10, 0.003).rotateX(HALF_PI), DARK, { at: [x, 0.532, -0.92], rot: [0.35, 0, 0] });
    b.add('flaps', chip(0.03, 0.02, 0.03), MECH, { at: [x, 0.578, -0.9] });
  }

  // Turret ring and faceted body
  b.add('turret', cylinder(0.33, 0.36, 0.07, 24, 0.014), DARK, { at: [0, 0.585, -0.12] });
  const body: Point[] = [[-0.52, 0.68], [-0.45, 0.61], [0.12, 0.61], [0.2, 0.68], [0.17, 0.8], [0.02, 0.9], [-0.34, 0.9], [-0.52, 0.8]];
  b.add('turret', hull(body, 0.56, { bevel: 0.026, top: 0.8 }), SLATE);
  // Shoulder blocks: the turret's broad outline, with a yellow band and a team flank
  for (const side of [1, -1]) {
    const sh: Point[] = [[-0.2, -0.09], [-0.15, -0.14], [0.13, -0.14], [0.19, -0.08], [0.18, 0.05], [0.09, 0.14], [-0.12, 0.14], [-0.2, 0.06]];
    const place: Placement = { at: [0.345 * side, 0.77, -0.21], rot: [0, -0.06 * side, 0] };
    b.add('turret', hull(sh, 0.2, { bevel: 0.02, top: 0.86 }), SLATE, place);
    b.add('turret', hull([[-0.15, -0.06], [-0.11, -0.1], [0.08, -0.1], [0.14, -0.05], [0.13, 0.04], [0.07, 0.09], [-0.1, 0.09], [-0.15, 0.04]], 0.03, { bevel: 0.009 }), S.armor, { at: [0.445 * side, 0.77, -0.205], rot: [0, -0.06 * side, 0.08 * side] });
    b.add('turret', hull([[0.045, 0.1], [0.075, 0.1], [0.075, 0.153], [0.045, 0.153]], 0.185, { bevel: 0.005 }), S.hazard, place);
    b.add('turret', hull([[-0.125, 0.125], [0.032, 0.125], [0.032, 0.163], [-0.115, 0.163]], 0.168, { bevel: 0.008 }), S.armor, place);
    b.add('turret', louvres(0.12, 0.1, 3, 0.03), DARK, { at: [0.345 * side, 0.75, -0.413], rot: [-HALF_PI, 0, 0] });
    b.add('turret', beam([0.25 * side, 0.64, 0.02], [0.37 * side, 0.68, -0.1], 0.09, 0.08, { bevel: 0.016 }), MECH);
    // Smoke dischargers
    b.add('turret', fuse([0, 1, 2].map((i) => [cylinder(0.02, 0.02, 0.08, 8, 0.004), { at: [(0.27 + i * 0.045) * side, 0.75 - i * 0.008, 0.02 - i * 0.03], rot: [1.1, 0.35 * side, 0] }])), DARK);
  }
  // Roof: hatch with a team inlay in a recess, sight, vents
  b.add('turret', plan([[0.13, 0.03], [0.17, -0.03], [0.17, -0.24], [0.11, -0.3], [-0.11, -0.3], [-0.17, -0.24], [-0.17, -0.03], [-0.13, 0.03]], 0.045, 0.012), TRIM, { at: [0, 0.912, -0.03] });
  b.add('turret', plan([[0.11, 0.02], [0.15, -0.03], [0.15, -0.21], [0.1, -0.26], [-0.1, -0.26], [-0.15, -0.21], [-0.15, -0.03], [-0.11, 0.02]], 0.03, 0.008), S.armor, { at: [0, 0.938, -0.045] });
  b.add('turret', chip(0.1, 0.018, 0.03), DARK, { at: [0, 0.957, -0.25] });
  b.add('turret', fuse([0, 1].map((i) => [chip(0.05, 0.016, 0.02), { at: [0, 0.957, -0.11 - i * 0.04] }])), S.hazard);
  b.add('turret', chip(0.3, 0.02, 0.15), S.frame, { at: [0, 0.893, -0.385], rot: [-0.25, 0, 0] });
  b.add('turret', louvres(0.28, 0.14, 4, 0.035), MECH, { at: [0, 0.908, -0.388], rot: [-0.25, 0, 0] });
  // Commander's sight on its own ring, hatch light
  b.add('turret', cylinder(0.05, 0.055, 0.03, 10, 0.006), MECH, { at: [-0.2, 0.89, 0] });
  b.add('sight', block(0.075, 0.075, 0.1, { bevel: 0.014, taper: [0.85, 0.8] }), DARK, { at: [-0.2, 0.935, 0.0] });
  b.add('sight', chip(0.05, 0.03, 0.012), S.lightBlue, { at: [-0.2, 0.937, 0.05], rot: [-0.1, 0, 0] });
  b.add('sight', cylinder(0.016, 0.016, 0.06, 8, 0.003), MECH, { at: [-0.155, 0.93, -0.01] });
  b.add('turret', cylinder(0.024, 0.026, 0.014, 8, 0.003), DARK, { at: [0.06, 0.955, -0.2] });
  b.add('lamp', cylinder(0.012, 0.016, 0.02, 8, 0.004), S.lightRed, { at: [0.06, 0.968, -0.2] });
  // Breech block at the back: its door carries the radiator and drops open to throw out a case
  b.add('turret', hull([[-0.6, 0.67], [-0.57, 0.65], [-0.46, 0.65], [-0.46, 0.83], [-0.56, 0.82], [-0.6, 0.8]], 0.36, { bevel: 0.016 }), MECH);
  b.add('turret', chip(0.22, 0.12, 0.006), S.frame, { at: [0, 0.735, -0.602] });
  b.add('turret', turned([[0.04, 0], [0.056, 0], [0.056, 0.016], [0.046, 0.02], [0.04, 0.02]], 12).rotateY(Math.PI), PALE, { at: [0, 0.74, -0.6] });
  b.add('turret', cylinder(0.04, 0.04, 0.008, 12, 0).rotateX(HALF_PI), EMBER, { at: [0, 0.74, -0.605] });
  b.add('turret', fuse([-0.12, 0.12].map((x) => [chip(0.03, 0.14, 0.03), { at: [x, 0.735, -0.608] }])), DARK);
  b.add('breech', block(0.25, 0.13, 0.022, { bevel: 0.007 }), SLATE, { at: [0, 0.74, -0.622] });
  b.add('breech', louvres(0.18, 0.09, 4, 0.026), MECH, { at: [0, 0.745, -0.638], rot: [-HALF_PI, 0, 0] });
  b.add('breech', cylinder(0.014, 0.014, 0.24, 8, 0.003).rotateZ(HALF_PI), DARK, { at: [0, 0.68, -0.625] });
  b.add('case', turned([[0, 0], [0.05, 0], [0.05, 0.012], [0.042, 0.018], [0.042, 0.13], [0.034, 0.15], [0.034, 0.17], [0.026, 0.165], [0.024, 0.05], [0, 0.05]], 10), S.brass, { at: [0, 0.745, -0.625] });
  b.add('turret', hull([[-0.6, 0.8], [-0.46, 0.83], [-0.46, 0.85], [-0.57, 0.835]], 0.12, { bevel: 0.006 }), S.armor, { at: [0.105, 0, -0.005] }, true);
  b.add('turret', chip(0.045, 0.02, 0.012), S.lightRed, { at: [0.14, 0.735, -0.618] }, true);
  b.add('turret', fuse([-0.09, 0.09].map((x) => [beam([x, 0.61, -0.44], [x, 0.66, -0.52], 0.05, 0.04, { bevel: 0.01 })])), DARK);
  b.add('antenna', horn([[0.21, 0.88, -0.44], [0.21, 1.02, -0.46], [0.22, 1.2, -0.5]], 0.009, 0.004, 5), DARK);
  b.add('turret', cylinder(0.02, 0.024, 0.05, 8), MECH, { at: [0.21, 0.885, -0.44] });

  // Power lines from the shoulder blocks into the gun mount
  b.add('turret', horn([[0.27, 0.84, -0.1], [0.27, 0.9, -0.02], [0.23, 0.88, 0.08], [0.18, 0.8, 0.1]], 0.02, 0.02, 6, 7), S.rubber, {}, true);
  // Gun collar: pitches with the gun, wears the brightest team panel
  b.add('cradle', hull([[-0.06, 0.66], [0.26, 0.645], [0.34, 0.69], [0.35, 0.81], [0.25, 0.895], [0.02, 0.935], [-0.08, 0.9]], 0.44, { bevel: 0.024, front: 0.86, top: 0.9 }), SLATE);
  b.add('cradle', hull([[0.05, 0.92], [0.25, 0.885], [0.34, 0.81], [0.357, 0.82], [0.262, 0.905], [0.05, 0.945]], 0.35, { bevel: 0.007 }), S.armor);
  b.add('cradle', fuse([-0.07, 0, 0.07].map((x) => [chip(0.03, 0.014, 0.09), lay([0.05, 0.945], [0.262, 0.905], x, 0.45, 0.001)])), DARK);
  b.add('cradle', cylinder(0.075, 0.075, 0.5, 12, 0.014).rotateZ(HALF_PI), DARK, { at: [0, 0.72, 0.06] });
  b.add('cradle', block(0.3, 0.2, 0.05, { bevel: 0.012 }), DARK, { at: [0, GUN_Y, 0.345] });

  for (const [n, side] of [['L', 1], ['R', -1]] as const) {
    const rail = `rail${n}`;
    const x = 0.062 * side;
    b.add(rail, hull([[-0.12, 0.675], [0.6, 0.675], [0.68, 0.7], [0.7, 0.74], [0.7, 0.79], [0.66, 0.82], [0.5, 0.845], [-0.12, 0.845]], 0.115, { bevel: 0.013 }), SLATE, { at: [x, 0, 0] });
    // Outer rib and an armour cap over the breech
    b.add(rail, hull([[0.36, 0.71], [0.62, 0.715], [0.66, 0.74], [0.62, 0.775], [0.36, 0.79]], 0.03, { bevel: 0.008 }), MECH, { at: [x + 0.06 * side, 0, 0] });
    b.add(rail, hull([[0.38, 0.838], [0.62, 0.828], [0.6, 0.862], [0.4, 0.868]], 0.09, { bevel: 0.007 }), S.armor, { at: [x, 0, 0] });
    // Long pale barrel, far out over the nose: collar, bare tube, muzzle brake with a dark slot and a black mouth
    b.add(rail, turned([
      [0.03, 0.62], [0.066, 0.62], [0.066, 0.74], [0.054, 0.76], [0.05, 0.98], [0.07, 1.0], [0.072, 1.05], [0.056, 1.055], [0.056, 1.085], [0.072, 1.09], [0.07, 1.16], [0.058, 1.175], [0.036, 1.175],
    ], 11), GUN, { at: [BARREL_X * side, BARREL_Y, 0] });
    b.add(rail, cylinder(0.038, 0.038, 0.012, 10, 0).rotateX(HALF_PI), S.rubber, { at: [BARREL_X * side, BARREL_Y, 1.168] });
    b.add(rail, turned([[0.06, 0], [0.0735, 0.002], [0.0735, 0.024], [0.06, 0.026]], 11), DARK, { at: [BARREL_X * side, BARREL_Y, 0.68] });
    // Charged inner face, only bared when the gun splits
    b.add(rail, chip(0.01, 0.045, 0.46), COIL, { at: [0.006 * side, GUN_Y + 0.02, 0.42] });
    b.add(rail, fuse([0, 1, 2, 3].map((i) => [chip(0.014, 0.13, 0.03), { at: [0.007 * side, GUN_Y, 0.24 + i * 0.13] }])), DARK);

    const shroud = `shroud${n}`;
    const sx = 0.188 * side;
    b.add(shroud, hull([[0.28, 0.67], [0.56, 0.67], [0.63, 0.71], [0.64, 0.79], [0.57, 0.85], [0.28, 0.85]], 0.115, { bevel: 0.016 }), S.armor, { at: [sx, 0, 0] });
    b.add(shroud, hull([[0.34, 0.72], [0.52, 0.72], [0.57, 0.75], [0.52, 0.8], [0.34, 0.8]], 0.02, { bevel: 0.006 }), PALE, { at: [sx + 0.058 * side, 0, 0] });
    b.add(shroud, block(0.08, 0.1, 0.03, { bevel: 0.01 }), DARK, { at: [sx, 0.75, 0.64] });
    b.add(shroud, beam([0.1 * side, 0.74, 0.32], [sx, 0.74, 0.32], 0.09, 0.05, { bevel: 0.01 }), MECH);
  }

  // Shock cannon: drawn back into the turret while the gun is closed
  b.add('tube', turned([
    [0, 0], [0.062, 0], [0.062, 0.2], [0.05, 0.22], [0.046, 0.8], [0.076, 0.83], [0.078, 0.91], [0.056, 0.92], [0.056, 0.95],
    [0.078, 0.96], [0.076, 1.05], [0.062, 1.07], [0.034, 1.07], [0.03, 0.96], [0, 0.96],
  ], 12), LONG_GUN, { at: [0, GUN_Y, -0.16] });
  b.add('tube', fuse([0, 1, 2, 3, 4, 5].map((i) => [turned([[0.045, 0], [0.062, 0.006], [0.062, 0.03], [0.045, 0.036]], 9), { at: [0, GUN_Y, 0.12 + i * 0.1] }])), LONG_GUN);
  b.add('core', fuse([0, 1, 2, 3, 4].map((i) => [turned([[0.047, 0], [0.054, 0.004], [0.054, 0.03], [0.047, 0.034]], 10), { at: [0, GUN_Y, 0.171 + i * 0.1] }])), COIL);

  return b.build({
    height: 1.0, radius: 0.85,
    // The first one is on the centre line in both modes
    muzzles: [
      { part: 'tube', at: [0, GUN_Y, 0.93] }, { part: 'railL', at: [BARREL_X, BARREL_Y, MOUTH] }, { part: 'railR', at: [-BARREL_X, BARREL_Y, MOUTH] },
    ],
    exhausts: [{ part: 'hull', at: [0.12, 0.57, -0.95] }, { part: 'hull', at: [-0.12, 0.57, -0.95] }],
  }, (p, s) => {
    const a = clamp01(s.alt);
    const armed = 1 - a;
    const idle = (1 - s.combat) * (1 - s.move);
    const d = drive(s, s.aim * s.combat + lookout(s.time) * lerp(0.62, 0.22, a) * idle, POD_X);
    // Every few seconds the driver revs the engine: the hull rocks against its springs and the exhaust flaps fly open
    const beatOf = s.time / REV + s.seed * 7.3;
    const since = (beatOf - Math.floor(beatOf)) * REV;
    const rev = bump(since, 0, 1.5) * idle * (1 - 0.7 * a);
    const throb = rock(since - 0.12, 9.5, 2.6) * idle * (1 - 0.7 * a);
    // In between a gunner runs one barrel out and back
    const slipL = bump(since, 3.2, 3.9) * idle * armed;
    const slipR = bump(since, 3.65, 4.35) * idle * armed;

    // --- Siege: squat, legs out, slam, lift, tracks out, gun up, gun long, lock. Plays backwards just as well
    const squat = bump(a, 0, 0.36);
    const unfold = stage(a, 0.05, 0.24);
    const slam = clamp01((a - 0.25) / 0.09) ** 3;
    const jolt = rock((a - 0.34) * 2.4, 22, 7) * (a < 1 ? 1 : 0);
    const lift = stage(a, 0.36, 0.5) + bump(a, 0.47, 0.6) * 0.16;
    const splayFront = stage(a, 0.46, 0.62);
    const splayBack = stage(a, 0.52, 0.68);
    const raise = stage(a, 0.62, 0.78) + bump(a, 0.75, 0.86) * 0.07;
    const open = stage(a, 0.66, 0.76);
    const rails = stage(a, 0.74, 0.86) + bump(a, 0.84, 0.91) * 0.05;
    const extend = stage(a, 0.8, 0.94) + bump(a, 0.92, 1) * 0.07;

    // --- Shots, all from the moment the shell leaves
    const t = sinceShot(s);
    const c = Math.cos(d.yaw);
    const side = Math.sin(d.yaw);
    const shotL = slide(t, 0.02, 0.34) * armed;
    const shotR = slide(t - VOLLEY, 0.02, 0.34) * armed;
    const buck = (rock(t, 13, 5.5) + rock(t - VOLLEY, 13, 5.5)) * armed;
    // Steadies itself before the big shot, then sinks into the legs and pushes back up
    const brace = t < 0 && s.sinceAttack < 9 ? smooth(s.sinceAttack / Math.max(0.04, s.sinceAttack - t)) * a * s.combat : 0;
    const blast = slide(t, 0.16, 1.15) * a;
    const sink = rock(t, 6.5, 3.4) * a;

    // --- Hull
    const go = s.move * armed;
    const shiver = (Math.sin(s.time * 41 + s.seed * 40) + 0.6 * Math.sin(s.time * 27 + s.seed * 17)) * (1 + rev * 1.6) * (1 - 0.55 * a);
    const w = s.stride + s.seed * 5;
    const hullY = shiver * 0.0028 + throb * 0.014 - 0.045 * squat + 0.11 * lift - 0.02 * jolt - 0.095 * sink - 0.008 * brace
      + (Math.sin(w * 7.3) * 0.009 + Math.sin(w * 3.1) * 0.008) * go;
    const hullRoll = d.roll * armed + Math.sin(w * 2.7 + 1) * 0.014 * go + (buck * 0.034 + sink * 0.035) * side + shiver * 0.0024 + throb * 0.03 * (s.seed > 0.5 ? 1 : -1);
    p.hull.y = hullY;
    p.hull.z = -(buck * 0.05 + sink * 0.055) * c;
    p.hull.rx = d.pitch + Math.sin(w * 3.9) * 0.018 * go - (buck * 0.055 + sink * 0.075) * c + jolt * 0.012 - throb * 0.022;
    p.hull.rz = hullRoll;

    // --- Track units: own springs, own steering, true speed on each side
    for (const { pod, side: sd, end, layout, names } of RUN) {
      runTrack(p, layout, names, s.stride - d.spin * sd);
      const q = p[pod];
      const splay = end > 0 ? splayFront : splayBack;
      const over = Math.sin(w * 6.3 + end * 1.3 + sd * 0.9);
      q.y = Math.max(0, over) * 0.02 * go + Math.sin(splay * Math.PI) * 0.07;
      q.rx = Math.cos(w * 6.3 + end * 1.3 + sd * 0.9) * 0.028 * go - d.pitch * 0.35 - Math.sin(splay * Math.PI) * 0.1 * end;
      q.rz = Math.sin(splay * Math.PI) * 0.1 * sd;
      q.x = 0.17 * splay * sd;
      q.z = 0.13 * splay * end - (sink * 0.012 + (shotL + shotR) * 0.006) * c;
      q.ry = 0.62 * splay * sd * end + Math.max(-0.13, Math.min(0.13, s.turn * 0.045)) * end * armed;
    }

    // --- Bracing legs: folded wing, then high and wide, then down hard; planted, they bend under the hull
    for (const [sd, leg, shin, foot] of LEG_PARTS) {
      plant(0, hullY, hullRoll * sd);
      const arm = slam > 0 ? lerp(0.68, planted.arm, slam) : lerp(-0.02, 0.68, unfold);
      const knee = slam > 0 ? lerp(-0.3, planted.shin, slam) : lerp(-1.72, -0.3, unfold);
      p[leg].x = -0.05 * (1 - unfold) * sd;
      // The hull slides and tips over the legs, not with them
      p[leg].z = -p.hull.z * slam;
      p[leg].rx = -p.hull.rx * slam;
      p[leg].rz = arm * sd;
      p[shin].rz = knee * sd;
      // Toes high on the way down, flat on the ground after it
      const flat = -(arm + knee + hullRoll * sd);
      p[foot].rz = (slam > 0 ? lerp(0.35, flat, slam) : lerp(0.5, 0.35, unfold)) * sd;
      p[foot].sx = lerp(0.75, 1.75, unfold);
      p[foot].sy = lerp(0.75, 1, unfold);
      p[foot].sz = lerp(0.42, 2.3, unfold);
    }

    // --- Turret and gun
    p.turret.ry = d.yaw;
    p.turret.z = -sink * 0.03 * c;
    p.turret.x = -sink * 0.03 * side;
    p.cradle.rx = -0.52 * raise - (shotL + shotR) * 0.025 - sink * 0.05 - (0.05 + scan(s.time + 5, HOLD, SLEW) * 0.07) * idle * armed + d.pitch * -0.4;
    p.cradle.y = 0.05 * raise;
    p.railL.x = 0.078 * open;
    p.railR.x = -0.078 * open;
    p.railL.z = -0.3 * rails - shotL * 0.24 - slipL * 0.2 - blast * 0.06;
    p.railR.z = -0.3 * rails - shotR * 0.24 - slipR * 0.2 - blast * 0.06;
    p.shroudL.x = 0.085 * open;
    p.shroudR.x = -0.085 * open;
    p.shroudL.z = p.shroudR.z = 0.05 * rails;
    p.tube.z = lerp(-0.22, 0.62, extend) - blast * 0.4;
    p.tube.sx = p.tube.sy = 1 + 0.55 * open;
    // Coils hum while the gun stands ready, swell before the shot and die down after it
    p.core.sx = p.core.sy = 1 + brace * 0.3 + blast * 0.25 + Math.sin(s.time * 3 + s.seed * 6) * 0.08 * a;

    // --- Breech door, then a hot case over the back; it tumbles, lands, rolls and is gone before the next one
    const door = a > 0.99 ? stage(t, 0.24, 0.36) - stage(t, 1.05, 1.35) : 0;
    p.breech.rx = -1.75 * door;
    const te = t - 0.36;
    if (a > 0.99 && te > 0 && te < 1.45) {
      const air = Math.min(te, 0.534);
      const after = te - air;
      p.case.y = air * 0.75 - air * air * 4.1 + Math.abs(Math.sin(Math.min(1, after / 0.24) * Math.PI)) * 0.05 - 0.02 * smooth((te - 1.25) / 0.2) - 0.03;
      p.case.z = -air * 1.05 - (1 - Math.exp(-after * 5)) * 0.12;
      p.case.x = air * 0.12 + (1 - Math.exp(-after * 4)) * 0.1;
      p.case.rx = -air * 11.766 - 0.1 * bump(after, 0, 0.24);
      p.case.ry = (1 - Math.exp(-after * 5)) * 0.9;
      p.case.sx = p.case.sy = p.case.sz = Math.min(1.35, 1 + te * 4) - 1.33 * smooth((te - 1.25) / 0.2);
    }

    // --- Small life
    const shake = t > 0 && t < 2 ? Math.sin(t * 19) * Math.exp(-t * 2.6) : 0;
    p.antenna.rx = d.whip + shake * (0.16 + 0.2 * a) * c + Math.sin(s.time * 1.7 + s.seed * 9) * 0.03 + shiver * 0.012 - throb * 0.12 + Math.sin(w * 11) * 0.05 * go;
    p.antenna.rz = d.sway - shake * (0.16 + 0.2 * a) * side + Math.sin(w * 8.3) * 0.03 * go;
    p.sight.ry = scan(s.time * 1.3 + 40, 0.9, 0.3) * 1.5 * (1 - s.combat);
    const beat = s.time * 0.8 + s.seed;
    p.lamp.sx = p.lamp.sy = p.lamp.sz = beat - Math.floor(beat) < 0.16 || (a > 0.01 && a < 0.99 && (s.time * 5) % 1 < 0.5) ? 1.5 : 0.35;
    const puff = rev * 0.8 + Math.max(0, t > 0 ? Math.exp(-t * 6) : 0) + s.move * armed * 0.8 + bump(a, 0.36, 0.52) + Math.max(0, -d.pitch) * 8;
    p.flaps.rx = 0.12 + Math.min(1.1, puff) * 0.75 + Math.sin(s.time * 37) * 0.05 * (0.4 + puff);

    if (s.death > 0) wreck(p, s.death, s.seed);
  });
}

/** The suspension breaks, the turret is blown off and lies upside down beside the hull, the track units fall away to all sides. */
function wreck(p: Poses, death: number, seed: number): void {
  const side = seed < 0.5 ? 1 : -1;
  const drop = clamp01(death / 0.09) ** 2;
  const t = smooth(death / 0.3);
  const fly = clamp01(death / 0.38);
  const hop = Math.sin(fly * Math.PI);
  const { hull, turret } = p;
  hull.y = -0.15 * drop - 0.04 * t;
  hull.rz = side * (0.05 * drop + 0.17 * t);
  hull.rx = 0.05 * drop + 0.05 * t;
  hull.sy = 1 - 0.18 * t;
  for (let i = 0; i < 4; i++) {
    const [name, own, end] = UNITS[i];
    const pod = p[name];
    const near = own === side ? 1 : 0;
    // Each one breaks away by itself: the pair under the falling turret is pressed flat, one of the others rolls off
    pod.rz = own * (near ? 0.55 : end > 0 ? 0.95 : 0.2) * t;
    pod.x += own * (near ? 0.07 : end > 0 ? 0.16 : 0.03) * t;
    pod.y = -(near ? 0.07 : end > 0 ? 0.05 : 0.02) * t;
    pod.ry += own * end * (near ? 0.14 : 0.32) * t;
    pod.rx = 0;
  }
  turret.x = side * 0.6 * fly;
  turret.y = 0.42 * hop - 0.24 * fly * fly;
  turret.z = -0.06 * fly;
  turret.rz = -side * 2.5 * fly;
  turret.rx = 0.12 * fly;
  turret.ry = turret.ry * (1 - fly) + side * 0.55 * fly;
  p.cradle.rx = p.cradle.rx * (1 - t) - 0.1 * t;
  p.cradle.y *= 1 - t;
  p.railL.x += 0.03 * t;
  p.railL.ry = 0.1 * t;
  p.antenna.rz = 0.9 * t;
  p.flaps.rx = 1.2 * t;
  for (const [own, leg, shin, foot] of LEG_PARTS) {
    p[leg].rz += own * 0.24 * t;
    p[shin].rz += own * 0.1 * t;
    p[foot].rz += own * 0.2 * t;
  }
  p.lamp.sx = p.lamp.sy = p.lamp.sz = p.core.sx = p.core.sy = 0.01;
}

const UNITS = [['podFL', 1, 1], ['podFR', -1, 1], ['podBL', 1, -1], ['podBR', -1, -1]] as const;

/** Bearing of the turret while nothing is to be shot at, -1..1: from one side to the other, never twice the same. */
function lookout(time: number): number {
  const turn = scan(time, HOLD, SLEW);
  const c = time / (HOLD + SLEW);
  const u = smooth(((c - Math.floor(c)) * (HOLD + SLEW) - HOLD) / SLEW);
  const side = Math.floor(c) % 2 === 0 ? 1 : -1;
  return turn * 0.4 + side * (1 - 2 * u) * 0.6;
}

const HOLD = 1.5;
const SLEW = 0.9;
/** Seconds from one rev of the idling engine to the next, and between the two barrels of a volley, as the effects draw them. */
const REV = 6.4;
const VOLLEY = 0.05;
const LEG_PARTS = [[1, 'legL', 'shinL', 'footL'], [-1, 'legR', 'shinR', 'footR']] as const;
