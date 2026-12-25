import type { BufferGeometry } from 'three';
import { block, clamp01, cylinder, Detail, horn, lathe, lerp, ModelBuilder, plate, ring, S, smooth, sphere, tint, type AnimState, type Model, type PartPose, type Poses, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { AFT, blink, hull, merge, wing } from './airkit';
import { flight, heartbeat, hump, type Flight } from './dropshipMotion';
import { chip, on, panel, repeat, shellOf, tube, wingOf } from './panelling';

/** Bare hull plating, a cool worn grey between the team colour and the dark frame. */
const GREY = tint(S.hull, 0x78828c, { metal: 0.5, rough: 0.46 });
/** The deck is paler than the shoulders of the troops it hovers over; nose and wing tips keep the colour of the side. */
const DECK = tint(S.hull, 0xc6cccf, { metal: 0.12, rough: 0.55, wear: 0.45 });
const LIGHT = tint(S.hull, 0xc9ced2, { metal: 0.35, rough: 0.48 });
/** The sign is painted in bright green on a dark field, a whole panel of the wing. */
const MINT = tint(S.hull, 0x35e08c, { metal: 0.05, rough: 0.5, wear: 0.15, glow: 0.35 });
const INK = tint(S.hull, 0x10282a, { metal: 0.1, rough: 0.8, wear: 0.1 });
const BEAT = tint(S.lightGreen, 0x4dff9e, { glow: 2.6 });
const DARK = tint(S.gunmetal, 0x33383f, { metal: 0.65 });
const GLASS = tint(S.glass, 0x123a52);
/** The whole sign lights up while it heals. */
const CARE = tint(S.lightGreen, 0x46e697, { glow: 1.1, detail: Detail.None });
const PLUME = tint(S.thruster, 0x2a78ff, { glow: 1.5 });
const CORE = tint(S.thruster, 0xa8dcff, { glow: 3.2 });

/** Flat stroke through [x, z] points. */
function stroke(points: ReadonlyArray<readonly [number, number]>, width: number, h: number): Array<readonly [BufferGeometry, { at: Vec3; rot: Vec3 }]> {
  return points.slice(1).map(([x, z], i) => {
    const dx = x - points[i][0];
    const dz = z - points[i][1];
    return [chip(width, h, Math.hypot(dx, dz) + width * 0.7, 1), {
      at: [points[i][0] + dx / 2, 0, points[i][1] + dz / 2], rot: [0, Math.atan2(dx, dz), 0],
    }] as const;
  });
}

/** Our medical sign: one broad chevron pointing ahead, a single beat of a heart. Painted as a plate of its own, so that it is still there from far away. */
function beat(k: number, width: number, h: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const line: ReadonlyArray<readonly [number, number]> = [[-0.085, -0.05], [0, 0.045], [0.085, -0.05]];
  return merge(stroke(line.map(([x, z]) => [x * k, z * k] as const), width, h));
}

/** Flat, wide hexagonal field for the sign, points to the sides. */
function field(r: number, h: number): BufferGeometry {
  return plate([[r, 0], [r * 0.6, r * 0.74], [-r * 0.6, r * 0.74], [-r, 0], [-r * 0.6, -r * 0.74], [r * 0.6, -r * 0.74]], h, 0.002).rotateX(-Math.PI / 2);
}

/** Engine nozzle facing -Z with petals and a hot throat; the plume is its own part, standing at the throat, one unit of length per `r`. */
function nozzle(b: ModelBuilder, part: string, plume: string, at: Vec3, r: number, h: number, petals: number, mirror: readonly [string, string]): void {
  const [x, y, z] = at;
  b.add(part, lathe([
    [0, h * 0.1], [r * 0.7, h * 0.05], [r * 0.86, -h * 0.6], [r * 0.95, -h * 0.6], [r, h * 0.2], [r * 0.9, h * 0.5],
  ], 16, true), S.steel, { at, rot: AFT }, mirror[0]);
  const petal = chip(r * 0.56, r * 0.1, h * 0.56, 0.86).rotateX(-0.12);
  b.add(part, merge(Array.from({ length: petals }, (_, i) => {
    const a = (i / petals) * Math.PI * 2;
    return [petal, { at: [Math.sin(a) * r, Math.cos(a) * r, 0], rot: [0, 0, -a] }] as const;
  })), S.gunmetal, { at: [x, y, z - h * 0.32] }, mirror[0]);
  b.add(plume, cylinder(r * 0.66, r * 0.66, 0.006, 10, 0), S.thruster, { at: [x, y, z - h * 0.02], rot: AFT }, mirror[1]);
  // Plume with one shock ring; the bright heart lies inside
  b.add(plume, lathe([[0, -r * 2.5], [r * 0.1, -r * 2.1], [r * 0.3, -r * 1.45], [r * 0.42, -r * 1.05], [r * 0.4, -r * 0.8], [r * 0.6, -r * 0.35], [r * 0.56, 0]], 10), PLUME, { at: [x, y, z - h * 0.1], rot: AFT }, mirror[1]);
  b.add(plume, lathe([[r * 0.34, -r * 0.34], [r * 0.64, -r * 0.4], [r * 0.62, -r * 0.28], [r * 0.4, -r * 0.2]], 10), CORE, { at: [x, y, z - h * 0.1], rot: AFT }, mirror[1]);
}

/** Low handrail along Z on two feet. */
function rail(length: number): BufferGeometry {
  return merge([
    [chip(0.007, 0.006, length, 0.95), { at: [0, 0.012, 0] }],
    [chip(0.008, 0.013, 0.008), { at: [0, 0, length * 0.42] }], [chip(0.008, 0.013, 0.008), { at: [0, 0, -length * 0.42] }],
  ]);
}

/**
 * Dropship ambulance: a bubble cockpit between two heavy drooping shoulder wings, a cargo hold slung
 * below, and behind them two big turbine pods that swivel from hover to cruise beside a twin-boom tail.
 */
export function medivac(): Model {
  const b = new ModelBuilder();
  const POD: Vec3 = [0.455, 0.12, -0.37];
  /** Afterburner beside the stern. */
  const KEG: Vec3 = [0.225, 0.13, -0.41];
  b.part('body')
    .part('podL', POD, 'body')
    .part('podR', [-POD[0], POD[1], POD[2]], 'body')
    .part('fanL', POD, 'podL')
    .part('fanR', [-POD[0], POD[1], POD[2]], 'podR')
    .part('fireL', [POD[0], POD[1], POD[2] - 0.24], 'podL')
    .part('fireR', [-POD[0], POD[1], POD[2] - 0.24], 'podR')
    .part('boostL', [KEG[0], KEG[1], KEG[2] - 0.16], 'body')
    .part('boostR', [-KEG[0], KEG[1], KEG[2] - 0.16], 'body')
    .part('tail', [0, 0.13, -0.4], 'body')
    .part('rudderL', [0.17, 0.18, -0.735], 'tail')
    .part('rudderR', [-0.17, 0.18, -0.735], 'tail')
    .part('arm', [0, -0.1, 0.55], 'body')
    .part('boom', [0, -0.13, 0.55], 'arm')
    .part('fore', [0, -0.13, 0.68], 'boom')
    .part('iris', [0, -0.13, 0.84], 'fore')
    .part('beam', [0, -0.13, 0.87], 'fore')
    .part('doorL', [0.24, -0.13, 0.14], 'body')
    .part('doorR', [-0.24, -0.13, 0.14], 'body')
    .part('ramp', [0, -0.246, -0.368], 'body')
    .part('feet', [0, -0.28, 0], 'body')
    .part('bay', [0, 0.1, -0.44], 'body')
    .part('beacon', [0, 0.27, -0.2], 'body')
    .part('strobe', [0, 0, 0], 'body');

  // Main fuselage: rounded back between the shoulders
  const back = tube([
    { z: -0.46, y: 0.08, w: 0.13, up: 0.07, down: 0.1 },
    { z: -0.36, y: 0.08, w: 0.18, up: 0.11, down: 0.14 },
    { z: -0.16, y: 0.08, w: 0.21, up: 0.16, down: 0.16 },
    { z: 0.06, y: 0.07, w: 0.21, up: 0.17, down: 0.16 },
    { z: 0.24, y: 0.05, w: 0.18, up: 0.13, down: 0.15 },
    { z: 0.36, y: 0.03, w: 0.15, up: 0.08, down: 0.12 },
  ], 2.4);
  b.add('body', shellOf(back, 7, 18), DARK);
  b.add('body', cylinder(0.12, 0.12, 0.03, 16), S.gunmetal, { at: [0, 0.01, 0.352], rot: AFT, scale: [1.18, 1, 0.8] });
  b.add('body', cylinder(0.12, 0.13, 0.03, 16), S.gunmetal, { at: [0, 0.075, -0.465], rot: AFT, scale: [1, 1, 0.7] });
  b.add('body', panel(back, 0.52, 0.8, -0.085, 0.085, { lift: 0.018, nv: 6 }), S.armor);
  b.add('body', panel(back, 0.05, 0.5, -0.05, 0.05, { lift: 0.016 }), S.frame);
  b.add('body', panel(back, 0.05, 0.27, 0.06, [0.15, 0.17], { lift: 0.014 }), S.armor, {}, true);
  b.add('body', panel(back, 0.29, 0.5, 0.06, 0.17, { lift: 0.014 }), DECK, {}, true);

  // Cargo hold: square box under the wings with a loading ramp in the bow
  b.add('body', hull([
    { z: -0.5, w: 0.17, top: 0.02, bot: -0.12, ct: [0.02, 0.02] },
    { z: -0.36, w: 0.23, top: 0.02, bot: -0.25, ct: [0.02, 0.02], cb: [0.05, 0.05] },
    { z: 0.34, w: 0.23, top: 0.0, bot: -0.27, ct: [0.02, 0.02], cb: [0.05, 0.05] },
    { z: 0.42, w: 0.2, top: -0.03, bot: -0.23, ct: [0.04, 0.03], cb: [0.04, 0.04] },
  ], 0.014), DARK);
  // Bow door between two buffers, striped along the sill
  b.add('body', block(0.25, 0.13, 0.025, { bevel: 0.007 }), GREY, { at: [0, -0.115, 0.422] });
  b.add('body', block(0.012, 0.11, 0.03, { bevel: 0.003 }), DARK, { at: [0, -0.115, 0.424] });
  b.add('body', block(0.3, 0.03, 0.045, { bevel: 0.006 }), S.gunmetal, { at: [0, -0.205, 0.425] });
  b.add('body', merge(Array.from({ length: 8 }, (_, i) => [chip(0.017, 0.004, 0.034, 1), { at: [(i - 3.5) * 0.036, 0, 0], rot: [0, 0.6, 0] }] as const)), S.hazard, { at: [0, -0.205, 0.447], rot: [Math.PI / 2, 0, 0] });
  b.add('body', block(0.045, 0.19, 0.07, { bevel: 0.012, taper: [0.8, 0.7] }), S.armor, { at: [0.175, -0.13, 0.415] }, true);
  b.add('body', chip(0.022, 0.006, 0.05), S.lightWarm, { at: [0.173, -0.14, 0.446], rot: [Math.PI / 2 - 0.08, 0, 0] }, true);
  b.add('body', block(0.012, 0.135, 0.2, { bevel: 0.003 }), S.frame, { at: [0.227, -0.13, 0.14] }, true);
  b.add('body', merge(repeat(chip(0.012, 0.004, 0.11), 3, 0.06, 'x')), S.lightWarm, { at: [0.232, -0.13, 0.14], rot: [Math.PI / 2, Math.PI / 2, 0] }, true);
  b.add('doorL', block(0.022, 0.15, 0.24, { bevel: 0.007 }), S.armorDark, { at: [0.245, -0.13, 0.14] }, 'doorR');
  b.add('doorL', chip(0.012, 0.008, 0.07), S.steel, { at: [0.256, -0.16, 0.06], rot: [0, 0, -Math.PI / 2] }, 'doorR');
  b.add('body', block(0.02, 0.15, 0.22, { bevel: 0.007 }), GREY, { at: [0.232, -0.13, -0.11] }, true);
  b.add('doorL', merge(repeat(chip(0.03, 0.006, 0.035), 3, 0.06, 'z')), S.lightWarm, { at: [0.255, -0.1, 0.14], rot: [0, 0, -Math.PI / 2] }, 'doorR');
  b.add('body', block(0.03, 0.02, 0.52, { bevel: 0.006 }), S.steel, { at: [0.24, -0.215, 0.02] }, true);
  // Stern hatch, belly plates
  b.add('body', block(0.21, 0.012, 0.14, { bevel: 0.003 }), S.frame, { at: [0, -0.183, -0.428], rot: [0.75, 0, 0] });
  b.add('body', merge(repeat(chip(0.17, 0.005, 0.014), 3, 0.042, 'z')), S.lightWarm, { at: [0, -0.187, -0.432], rot: [0.75 + Math.PI, 0, 0] });
  b.add('ramp', block(0.25, 0.02, 0.17, { bevel: 0.006 }), S.armorDark, { at: [0, -0.187, -0.441], rot: [0.75, 0, 0] });
  b.add('ramp', merge(repeat(chip(0.19, 0.01, 0.014), 4, 0.034, 'z')), tint(S.lightWarm, 0xffb450, { glow: 1.3 }), { at: [0, -0.174, -0.429], rot: [0.75, 0, 0] });
  b.add('ramp', merge(repeat(chip(0.02, 0.005, 0.15), 2, 0.2, 'x')), S.hazard, { at: [0, -0.18, -0.434], rot: [0.75, 0, 0] });
  b.add('body', block(0.34, 0.014, 0.2, { bevel: 0.005 }), S.armorDark, { at: [0, -0.266, -0.13] });
  b.add('body', block(0.34, 0.014, 0.2, { bevel: 0.005 }), S.armorDark, { at: [0, -0.272, 0.1] });
  // Folded landing feet
  for (const z of [0.2, -0.28]) {
    b.add('feet', cylinder(0.02, 0.02, 0.16, 7, 0), S.steel, { at: [0.15, -0.25, z] }, true);
    b.add('body', cylinder(0.032, 0.034, 0.04, 8, 0), DARK, { at: [0.15, -0.275, z] }, true);
    b.add('feet', block(0.1, 0.022, 0.13, { bevel: 0.008, taper: [0.7, 0.7] }), S.gunmetal, { at: [0.15, -0.318, z] }, true);
  }

  // Cockpit: long bubble canopy in a painted frame
  const nose = tube([
    { z: 0.14, y: 0.12, w: 0.1, up: 0.1, down: 0.1 },
    { z: 0.28, y: 0.1, w: 0.122, up: 0.125, down: 0.13 },
    { z: 0.41, y: 0.075, w: 0.128, up: 0.122, down: 0.14 },
    { z: 0.53, y: 0.045, w: 0.118, up: 0.102, down: 0.125 },
    { z: 0.62, y: 0.02, w: 0.09, up: 0.072, down: 0.09 },
    { z: 0.665, y: 0.0, w: 0.052, up: 0.036, down: 0.05 },
    { z: 0.675, y: -0.004, w: 0.004, up: 0.004, down: 0.004 },
  ]);
  b.add('body', shellOf(nose, 14, 16, 0, 1, -0.32, 0.32), GLASS);
  b.add('body', panel(nose, 0.05, 0.62, 0.27, 0.73, { lift: 0.014, nu: 8, nv: 10 }), S.armor);
  b.add('body', panel(nose, 0.63, 0.94, 0.3, 0.7, { lift: 0.014, nu: 5, nv: 8 }), GREY);
  b.add('body', panel(nose, 0.05, 0.15, -0.255, 0.255, { lift: 0.018, nu: 2, nv: 12 }), S.armor);
  b.add('body', panel(nose, 0.52, 0.575, -0.262, 0.262, { lift: 0.016, nu: 2, nv: 14 }), S.armor);
  b.add('body', panel(nose, 0.16, 0.51, -0.018, 0.018, { lift: 0.013, nu: 6, nv: 1 }), S.armorDark);
  b.add('body', panel(nose, 0.33, 0.35, 0.022, 0.24, { lift: 0.009, bevel: 0.003, nu: 1, nv: 6 }), S.steel, {}, true);
  b.add('body', panel(nose, 0.585, 0.88, [0.1, 0.085], [0.122, 0.12], { lift: 0.01, bevel: 0.003, nu: 5, nv: 1 }), S.armorDark, {}, true);
  b.add('body', panel(nose, 0.16, 0.95, 0.24, [0.262, 0.29], { lift: 0.02, nu: 8, nv: 1 }), S.steel, {}, true);
  // Chin lamps, probes, wipers
  b.add('body', cylinder(0.017, 0.02, 0.03, 10), S.gunmetal, { at: [0.045, -0.045, 0.665], rot: AFT }, true);
  b.add('body', cylinder(0.012, 0.012, 0.01, 10, 0), S.lightWarm, { at: [0.045, -0.045, 0.681], rot: AFT }, true);
  b.add('body', horn([[0.1, -0.05, 0.5], [0.13, -0.08, 0.6], [0.15, -0.1, 0.74]], 0.007, 0.002, 5, 4), S.steel, {}, true);

  // Shoulder nacelles flanking the canopy: gills on top, a round lamp at the front
  const shoulder = tube([
    { z: -0.3, x: 0.155, y: 0.11, w: 0.045, up: 0.045, down: 0.08 },
    { z: -0.18, x: 0.165, y: 0.115, w: 0.064, up: 0.066, down: 0.1 },
    { z: 0.0, x: 0.172, y: 0.105, w: 0.072, up: 0.08, down: 0.1 },
    { z: 0.2, x: 0.172, y: 0.085, w: 0.066, up: 0.074, down: 0.1 },
    { z: 0.34, x: 0.17, y: 0.065, w: 0.05, up: 0.054, down: 0.07 },
  ], 2.3);
  b.add('body', shellOf(shoulder, 6, 12), DARK, {}, true);
  b.add('body', panel(shoulder, 0.04, 0.3, -0.2, 0.24, { nv: 8 }), DECK, {}, true);
  b.add('body', panel(shoulder, 0.32, 0.72, 0.075, 0.24, { nv: 4 }), DECK, {}, true);
  b.add('body', panel(shoulder, 0.32, 0.72, -0.24, -0.06, { nv: 4 }), DECK, {}, true);
  b.add('body', panel(shoulder, 0.74, 0.98, -0.26, 0.26, { nv: 10 }), DECK, {}, true);
  for (let i = 0; i < 7; i++) {
    b.add('body', chip(0.074, 0.014, 0.02), S.steel, on(shoulder, 0.355 + i * 0.055, 0.008, 'u', 0.0), true);
  }
  b.add('body', lathe([[0.056, -0.02], [0.058, 0.015], [0.044, 0.035], [0.036, 0.035], [0.034, 0.02], [0, 0.02]], 14, true), GREY, { at: [0.17, 0.063, 0.35], rot: AFT, scale: [0.86, 1, 0.86] }, true);
  b.add('body', lathe([[0.032, 0], [0.027, 0.02], [0.014, 0.032], [0, 0.035]], 12), S.lightWarm, { at: [0.17, 0.063, 0.372], rot: AFT, scale: [0.86, 1, 0.86] }, true);

  // Drooping wings: dark core, then plates in three bays
  const span = wingOf([
    { x: 0.18, y: 0.04, front: 0.31, back: -0.28, t: 0.13, lean: 0.05 },
    { x: 0.29, y: 0.045, front: 0.33, back: -0.23, t: 0.13, lean: 0.12 },
    { x: 0.4, y: 0.025, front: 0.35, back: -0.14, t: 0.115, lean: 0.36 },
    { x: 0.505, y: -0.035, front: 0.35, back: -0.06, t: 0.092, lean: 0.75 },
    { x: 0.575, y: -0.13, front: 0.31, back: 0.01, t: 0.065, lean: 1.02 },
    { x: 0.615, y: -0.24, front: 0.24, back: 0.08, t: 0.036, lean: 1.2 },
  ]);
  b.add('body', shellOf(span, 9, 14), DARK, {}, true);
  b.add('body', panel(span, 0.12, 0.29, 0.09, 0.27, { lift: 0.022 }), DECK, {}, true);
  b.add('body', panel(span, 0.12, 0.29, 0.285, 0.46, { lift: 0.016 }), DECK, {}, true);
  b.add('body', panel(span, 0.31, 0.605, 0.085, 0.3, { lift: 0.018, nu: 6, nv: 5 }), INK, {}, true);
  b.add('body', panel(span, 0.31, 0.45, 0.315, 0.465, { lift: 0.014, nu: 3, nv: 3 }), DECK, {}, true);
  b.add('body', panel(span, 0.465, 0.605, 0.315, 0.465, { lift: 0.014, nu: 3, nv: 3 }), DECK, {}, true);
  b.add('body', panel(span, 0.625, 0.8, 0.09, 0.46, { lift: 0.02, nu: 4, nv: 5 }), DECK, {}, true);
  b.add('body', panel(span, 0.815, 0.98, 0.09, 0.46, { lift: 0.016, nu: 3, nv: 5 }), S.armor, {}, true);
  b.add('body', panel(span, 0.31, 0.605, -0.07, 0.07, { lift: 0.014, nu: 6, nv: 4 }), LIGHT, {}, true);
  b.add('body', panel(span, 0.625, 0.985, -0.07, 0.075, { lift: 0.014, nu: 6, nv: 4 }), LIGHT, {}, true);
  b.add('body', panel(span, 0.2, 0.9, 0.56, 0.86, { lift: 0.01, nu: 6, nv: 2 }), S.armorDark, {}, true);
  // Intake in the root's leading edge: dark mouth, upright vanes, painted lip
  b.add('body', block(0.115, 0.075, 0.07, { bevel: 0.01 }), S.frame, { at: [0.285, 0.05, 0.3], rot: [0, 0.08, -0.1] }, true);
  b.add('body', merge(repeat(chip(0.009, 0.026, 0.07), 5, 0.021, 'x')), S.steel, { at: [0.285, 0.05, 0.331], rot: [Math.PI / 2, 0.08, -0.1] }, true);
  b.add('body', block(0.13, 0.018, 0.075, { bevel: 0.005 }), S.armor, { at: [0.288, 0.092, 0.315], rot: [0.12, 0.08, -0.1] }, true);
  b.add('body', block(0.128, 0.016, 0.07, { bevel: 0.005 }), GREY, { at: [0.28, 0.01, 0.315], rot: [0, 0.08, -0.1] }, true);
  // Medical mark, handrails, hatches, bolts
  const sign = on(span, 0.45, 0.2, '-v', 0.022);
  b.add('body', field(0.142, 0.014), INK, on(span, 0.45, 0.2, '-v', 0.019), true);
  b.add('body', beat(1.15, 0.07, 0.014), MINT, sign, true);
  // The line lights up in time with the healing beam
  const [gx, gy, gz] = sign.at!;
  b.part('signL', [gx, gy, gz], 'body').part('signR', [-gx, gy, gz], 'body');
  b.add('signL', beat(1.18, 0.078, 0.022), CARE, sign, 'signR');
  b.add('body', block(0.05, 0.008, 0.06, { bevel: 0.003 }), S.armorDark, on(span, 0.2, 0.2, '-v', 0.024), true);
  b.add('body', block(0.05, 0.008, 0.035, { bevel: 0.003 }), LIGHT, on(span, 0.21, 0.36, '-v', 0.018), true);
  for (const [u, v, turn] of [[0.205, 0.14, Math.PI / 2]] as const) {
    b.add('body', rail(0.09), S.steel, on(span, u, v, '-v', 0.012, turn), true);
  }
  b.add('body', chip(0.045, 0.008, 0.075), S.armorDark, on(span, 0.38, 0.39, '-v', 0.012), true);
  b.add('body', panel(span, 0.655, 0.675, 0.1, 0.45, { lift: 0.022, bevel: 0.001, nu: 1, nv: 5 }), LIGHT, {}, true);
  b.add('body', chip(0.052, 0.008, 0.08), S.armorDark, on(span, 0.735, 0.24, '-v', 0.018), true);
  b.add('body', merge(repeat(chip(0.036, 0.006, 0.009), 4, 0.017, 'z')), S.steel, on(span, 0.735, 0.24, '-v', 0.025), true);
  b.add('body', merge(repeat(chip(0.04, 0.008, 0.01), 4, 0.018, 'z')), DARK, on(span, 0.535, 0.39, '-v', 0.012), true);
  const bolt = chip(0.013, 0.007, 0.013, 0.7);
  for (const [u, v] of [[0.33, 0.1], [0.59, 0.1], [0.14, 0.11], [0.27, 0.11], [0.14, 0.44], [0.645, 0.11], [0.645, 0.44], [0.785, 0.44], [0.835, 0.12]]) {
    b.add('body', bolt, S.steel, on(span, u, v, '-v', 0.016), true);
  }
  b.add('body', block(0.014, 0.014, 0.05, { bevel: 0.004 }), S.steel, on(span, 0.985, 0.1, '-v', 0.0), true);
  b.add('strobe', sphere(0.013, 8), S.lightGreen, on(span, 0.99, 0.02, '-v', 0.012), true);

  // Boosters tucked behind the shoulders
  const keg = lathe([[0.05, -0.14], [0.062, -0.12], [0.07, -0.04], [0.07, 0.03], [0.078, 0.04], [0.078, 0.1], [0.068, 0.13], [0.056, 0.13], [0.052, 0.09], [0, 0.09]], 13, true);
  b.add('body', keg, GREY, { at: KEG, rot: AFT }, true);
  b.add('body', lathe([[0.071, -0.035], [0.08, -0.03], [0.08, 0.02], [0.071, 0.025]], 16, true), S.armor, { at: [KEG[0], KEG[1], KEG[2] - 0.03], rot: AFT }, true);
  b.add('body', merge(Array.from({ length: 6 }, (_, i) => [chip(0.1, 0.012, 0.012), { rot: [Math.PI / 2, 0, (i / 6) * Math.PI] }] as const)), S.steel, { at: [KEG[0], KEG[1], KEG[2] + 0.11] }, true);
  nozzle(b, 'body', 'boostL', [KEG[0], KEG[1], KEG[2] - 0.15], 0.058, 0.09, 7, ['body', 'boostR']);

  // Tail: two booms, a cross spar and canted fins with working rudders
  for (const [z, len, y] of [[-0.55, 0.4, 0.14]] as const) {
    b.add('tail', block(0.055, 0.065, len, { bevel: 0.012 }), GREY, { at: [0.115, y, z], rot: [0.09, 0, 0] }, true);
    b.add('tail', block(0.036, 0.02, len * 0.5, { bevel: 0.005 }), S.armor, { at: [0.115, y + 0.03, z + 0.06], rot: [0.09, 0, 0] }, true);
    b.add('tail', block(0.06, 0.07, 0.03, { bevel: 0.006 }), S.hazard, { at: [0.115, y + 0.012, z - 0.12], rot: [0.09, 0, 0] }, true);
  }
  b.add('tail', block(0.29, 0.05, 0.07, { bevel: 0.012 }), S.gunmetal, { at: [0, 0.155, -0.69] });
  b.add('tail', block(0.12, 0.06, 0.09, { bevel: 0.014 }), GREY, { at: [0, 0.158, -0.69] });
  const fin = wingOf([
    { x: -0.11, y: 0, front: 0.02, back: -0.08, t: 0.028, lean: 0 },
    { x: -0.03, y: 0, front: 0.12, back: -0.085, t: 0.045, lean: 0 },
    { x: 0.07, y: 0, front: 0.11, back: -0.085, t: 0.045, lean: 0 },
    { x: 0.16, y: 0, front: 0.03, back: -0.09, t: 0.035, lean: 0 },
    { x: 0.22, y: 0, front: -0.05, back: -0.1, t: 0.02, lean: 0 },
  ]);
  const cant = 1.08;
  const finAt = { at: [0.17, 0.16, -0.66], rot: [0, 0, cant] } as const;
  b.add('tail', shellOf(fin, 6, 10), GREY, finAt, true);
  for (const [v0, v1] of [[0.1, 0.42], [0.58, 0.9]]) {
    b.add('tail', panel(fin, 0.4, 0.94, v0, v1, { lift: 0.009, bevel: 0.004, nu: 4, nv: 3 }), S.armor, finAt, true);
    b.add('tail', panel(fin, 0.05, 0.37, v0, v1, { lift: 0.009, bevel: 0.004, nu: 3, nv: 3 }), S.armorDark, finAt, true);
  }
  b.add('tail', block(0.045, 0.09, 0.16, { bevel: 0.012 }), DARK, { at: [0.16, 0.16, -0.66], rot: [0, 0, cant - Math.PI / 2] }, true);
  b.add('rudderL', wing([
    { x: 0.02, y: 0, front: 0.0, back: -0.045, t: 0.028 },
    { x: 0.14, y: 0, front: -0.004, back: -0.045, t: 0.022 },
    { x: 0.18, y: 0, front: -0.008, back: -0.03, t: 0.016 },
  ]), GREY, { at: [0.17, 0.16, -0.742], rot: [0, 0, cant] }, 'rudderR');

  // Arms and swivel collars
  b.add('body', block(0.2, 0.06, 0.09, { bevel: 0.014 }), DARK, { at: [0.27, 0.075, -0.37], rot: [0, 0, 0.2] }, true);
  b.add('body', cylinder(0.062, 0.062, 0.05, 12, 0), S.steel, { at: [0.35, 0.11, -0.37], rot: [0, 0, Math.PI / 2] }, true);

    b.add('body', horn([[0.2, 0.12, -0.33], [0.26, 0.17, -0.33], [0.32, 0.165, -0.35], [0.36, 0.14, -0.37]], 0.011, 0.011, 5, 6), S.rubber, {}, true);
  // Turbine pods
  const [px, py, pz] = POD;
  const cowl = tube([
    { z: pz - 0.2, x: px, y: py, w: 0.11, up: 0.11, down: 0.11 },
    { z: pz - 0.1, x: px, y: py, w: 0.138, up: 0.138, down: 0.138 },
    { z: pz, x: px, y: py, w: 0.145, up: 0.145, down: 0.145 },
    { z: pz + 0.1, x: px, y: py, w: 0.143, up: 0.143, down: 0.143 },
    { z: pz + 0.2, x: px, y: py, w: 0.138, up: 0.138, down: 0.138 },
  ]);
  b.add('podL', shellOf(cowl, 3, 18), DARK, {}, 'podR');
  b.add('podL', lathe([[0.14, -0.05], [0.16, -0.045], [0.166, -0.01], [0.163, 0.03], [0.148, 0.052], [0.13, 0.05], [0.122, 0.03], [0.12, -0.06], [0, -0.06]], 20, true), LIGHT, { at: [px, py, pz + 0.2], rot: AFT }, 'podR');
  b.add('podL', lathe([[0.121, -0.055], [0.119, 0.02]], 20, true), S.frame, { at: [px, py, pz + 0.2], rot: AFT, scale: [-0.99, 1, 0.99] }, 'podR');
  for (let i = 0; i < 6; i++) {
    b.add('podL', panel(cowl, 0.6, 0.83, i / 6 + 0.008, (i + 1) / 6 - 0.008, { lift: 0.016, nv: 3, nu: 1 }), i % 2 ? GREY : S.steel, {}, 'podR');
    b.add('podL', panel(cowl, 0.3, 0.57, (i + 0.5) / 6 + 0.008, (i + 1.5) / 6 - 0.008, { lift: 0.012, nv: 3, nu: 2 }), i === 3 ? DARK : GREY, {}, 'podR');
  }
  b.add('podL', merge(repeat(chip(0.06, 0.01, 0.012), 4, 0.02, 'z')), DARK, on(cowl, 0.43, -0.085, 'u', 0.01), 'podR');
  b.add('podL', lathe([[0.13, -0.03], [0.142, -0.02], [0.148, 0.02], [0.144, 0.03]], 24, true), S.steel, { at: [px, py, pz - 0.115], rot: AFT }, 'podR');
  // Outer armour fin, standing off the cowl
  const guard = tube([
    { z: pz - 0.27, x: px + 0.012, y: py, w: 0.165, up: 0.17, down: 0.17 },
    { z: pz - 0.05, x: px + 0.018, y: py, w: 0.185, up: 0.18, down: 0.18 },
    { z: pz + 0.15, x: px + 0.012, y: py, w: 0.18, up: 0.18, down: 0.18 },
  ], 2.3);
  b.add('podL', panel(guard, 0, 0.98, [0.2, 0.15], [0.3, 0.35], { lift: 0.018, sink: 0.004, nu: 5, nv: 6 }), S.armor, {}, 'podR');
  b.add('podL', panel(guard, 0.12, 0.9, [0.1, 0.075], [0.185, 0.137], { lift: 0.012, sink: 0.004, nu: 4, nv: 3 }), S.armor, {}, 'podR');
  b.add('podL', panel(guard, 0.12, 0.9, [0.315, 0.363], [0.4, 0.425], { lift: 0.012, sink: 0.004, nu: 4, nv: 3 }), S.armor, {}, 'podR');
  for (const z of [-0.08, 0.07]) b.add('podL', block(0.05, 0.16, 0.03, { bevel: 0.006 }), S.gunmetal, { at: [px + 0.155, py, pz + z] }, 'podR');
  b.add('podL', field(0.09, 0.01), INK, on(guard, 0.52, 0.25, 'u', 0.018), 'podR');
  b.add('podL', beat(0.68, 0.036, 0.008), MINT, on(guard, 0.52, 0.25, 'u', 0.022, Math.PI / 2), 'podR');
  // Actuator box on the crown
  b.add('podL', block(0.05, 0.03, 0.13, { bevel: 0.01, taper: [0.7, 0.8] }), S.hull, { at: [px - 0.02, py + 0.165, pz] }, 'podR');
  b.add('podL', block(0.02, 0.01, 0.05, { bevel: 0.003 }), S.lightBlue, { at: [px - 0.02, py + 0.181, pz] }, 'podR');
  nozzle(b, 'podL', 'fireL', [px, py, pz - 0.22], 0.108, 0.15, 10, ['podR', 'fireR']);
  const blades = merge(Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * Math.PI * 2;
    return [plate([[-0.012, 0.028], [0.01, 0.028], [0.036, 0.08], [0.036, 0.113], [0.002, 0.118], [-0.002, 0.08]], 0.005, 0), { rot: [0, 0, -a] }] as const;
  }));
  b.add('fanL', blades, LIGHT, { at: [px, py, pz + 0.185] }, 'fanR');
  b.add('fanL', lathe([[0.042, -0.02], [0.04, 0.008], [0.032, 0.014], [0.012, 0.045], [0, 0.047]], 12, true), S.steel, { at: [px, py, pz + 0.185], rot: AFT }, 'fanR');
  b.add('fanL', lathe([[0.034, 0.012], [0.035, 0.016], [0.025, 0.029], [0.023, 0.026]], 12, true), S.hazard, { at: [px, py, pz + 0.185], rot: AFT }, 'fanR');

  // Spine: round hatch, sensor dish, beacon
  b.add('body', cylinder(0.034, 0.036, 0.016, 14), S.steel, on(back, 0.2, 0, 'u', 0.02));
  b.add('body', ring(0.02, 0.005, 12, 5), S.brass, on(back, 0.2, 0, 'u', 0.03));
  for (let i = 0; i < 4; i++) b.add('body', chip(0.075, 0.012, 0.016), S.steel, on(back, 0.32 + i * 0.045, 0, 'u', 0.014));
  b.add('beacon', block(0.07, 0.025, 0.025, { bevel: 0.007 }), S.lightRed, on(back, 0.51, 0, 'u', 0.03));

  b.add('body', block(0.05, 0.012, 0.085, { bevel: 0.004 }), S.gunmetal, { at: [0.1, 0.165, -0.42] }, true);
  b.add('bay', block(0.036, 0.022, 0.07, { bevel: 0.005 }), tint(S.lightWarm, 0xffa726), { at: [0.1, 0.176, -0.42] }, true);

  // Healing arm: turntable under the chin, boom, forearm and an emitter with three spinning prongs. Drawn stretched out.
  b.add('body', cylinder(0.05, 0.062, 0.04, 14), S.steel, { at: [0, -0.09, 0.55] });
  b.add('arm', cylinder(0.044, 0.04, 0.03, 14), S.gunmetal, { at: [0, -0.118, 0.55] });
  b.add('arm', block(0.016, 0.05, 0.05, { bevel: 0.005 }), GREY, { at: [0.03, -0.135, 0.55] }, true);
  b.add('boom', block(0.036, 0.032, 0.13, { bevel: 0.008 }), GREY, { at: [0, -0.13, 0.612] });
  b.add('boom', cylinder(0.021, 0.021, 0.056, 10), S.steel, { at: [0, -0.13, 0.55], rot: [0, 0, Math.PI / 2] });
  b.add('boom', cylinder(0.009, 0.009, 0.1, 8, 0), S.steel, { at: [0, -0.106, 0.61], rot: AFT });
  b.add('fore', cylinder(0.022, 0.022, 0.05, 10), S.steel, { at: [0, -0.13, 0.68], rot: [0, 0, Math.PI / 2] });
  b.add('fore', block(0.03, 0.028, 0.09, { bevel: 0.007, taper: [0.8, 1] }), S.armor, { at: [0, -0.13, 0.735] });
  b.add('fore', lathe([[0, -0.03], [0.026, -0.03], [0.044, -0.01], [0.066, 0.022], [0.066, 0.038], [0.054, 0.038], [0.044, 0.012], [0, 0.012]], 14, true), S.gunmetal, { at: [0, -0.13, 0.81], rot: AFT });
  b.add('fore', horn([[0.02, -0.15, 0.7], [0.034, -0.165, 0.75], [0.026, -0.15, 0.8]], 0.006, 0.006, 5, 5), S.rubber, {}, true);
  b.add('iris', ring(0.062, 0.009, 16, 5), S.brass, { at: [0, -0.13, 0.848], rot: AFT });
  b.add('iris', merge(Array.from({ length: 3 }, (_, i) => {
    const a = (i / 3) * Math.PI * 2;
    return [block(0.022, 0.016, 0.06, { bevel: 0.004, taper: [0.7, 0.8] }), { at: [Math.sin(a) * 0.062, Math.cos(a) * 0.062, 0], rot: [0, 0, -a] }] as const;
  })), LIGHT, { at: [0, -0.13, 0.866] });
  b.add('beam', sphere(0.058, 10), BEAT, { at: [0, -0.13, 0.85], scale: [1, 1, 0.6] });

  return b.build({
    height: 0.45, radius: 0.76, hover: 2.6, muzzles: [{ part: 'beam', at: [0, -0.13, 0.9] }],
    exhausts: [
      { part: 'podL', at: [px, py, pz - 0.32] }, { part: 'podR', at: [-px, py, pz - 0.32] },
      { part: 'body', at: [KEG[0], KEG[1], KEG[2] - 0.22] }, { part: 'body', at: [-KEG[0], KEG[1], KEG[2] - 0.22] },
    ],
  }, animate);
}

/** Tiles per second without the afterburner; tells the boost apart from cruising. */
const TOP_SPEED = 3.5;
/** Seconds between two looks at the engines while nothing else is to do. */
const CHECK = 13;

/** The pods are drawn large and fitted here: across and along. */
const POD_WIDTH = 0.8;
const POD_LENGTH = 0.72;

function animate(p: Poses, s: AnimState): void {
  const f = flight(s, TOP_SPEED);
  const calm = 1 - clamp01(f.speed);
  const t = s.time;

  // Heavy, soft hover: drifts to one side, leans back against it, sinks and rises more slowly still
  const drift = Math.sin(t * 0.95 + s.seed * 6.3);
  const heave = Math.sin(t * 1.3 + s.seed * 11) * 0.7 + Math.sin(t * 0.57 + s.seed * 4) * 0.5;
  // Engine check: one pod after the other dips and spools up, and the hull gives way to it
  const check = ((t / CHECK + s.seed * 3.7) % 1) * CHECK;
  const free = calm * (1 - f.arm) * (1 - s.work);
  const testL = hump(check, 0, 1.3) * free;
  const testR = hump(check, 1.1, 2.4) * free;
  const load = smooth(s.work);

  p.body.x = drift * 0.035 * calm;
  p.body.y = heave * 0.034 * (0.35 + 0.65 * calm) + f.lift - load * 0.13;
  p.body.rx = f.pitch + Math.sin(t * 0.83 + 1) * 0.02 * calm + f.arm * 0.07 * calm + (testL + testR) * 0.035;
  p.body.rz = f.roll - Math.cos(t * 0.95 + s.seed * 6.3) * 0.045 * calm + (testL - testR) * 0.05;
  p.body.ry = Math.sin(t * 0.41 + s.seed * 5) * 0.04 * calm;

  // Pods balance the sway, so they are never quite still
  const trim = (Math.sin(t * 0.83 + 1.7) * 0.05 + Math.cos(t * 0.57) * 0.03) * calm;
  p.podL.rx = f.left - trim + Math.cos(t * 0.95 + s.seed * 6.3) * 0.05 * calm + testL * 0.75 - load * 0.12;
  p.podR.rx = f.right - trim - Math.cos(t * 0.95 + s.seed * 6.3) * 0.05 * calm + testR * 0.75 - load * 0.12;
  for (const pod of [p.podL, p.podR]) {
    pod.sx = pod.sy = POD_WIDTH;
    pod.sz = POD_LENGTH;
  }
  // While the hold is open they lean out of the way of the troops
  p.podL.rz = -load * 0.3;
  p.podR.rz = load * 0.3;
  p.fanL.rz = f.fan;
  p.fanR.rz = -f.fan;
  const flicker = Math.sin(t * 47) * 0.05 + Math.sin(t * 31 + 2) * 0.05;
  flame(p.fireL, f.thrust + testL * 0.45 + heave * 0.05 * calm, flicker);
  flame(p.fireR, f.thrust + testR * 0.45 + heave * 0.05 * calm, -flicker);
  // The kegs beside the spine are the afterburner: a pilot light in cruise, a long flame when it is lit
  const keg = clamp01(f.speed) * 0.25 + f.boost * (2.7 + f.flare * 1.3);
  flame(p.boostL, keg, flicker * 1.6);
  flame(p.boostR, keg, -flicker * 1.6);

  p.tail.ry = f.tail;
  // The twin boom swings up over the stern ramp
  p.tail.rx = f.pitchV * -0.03 + smooth((s.work - 0.05) / 0.8) * 0.42;
  p.rudderL.ry = p.rudderR.ry = Math.max(-0.45, Math.min(0.45, s.turn * 0.22)) + (testL - testR) * 0.3;

  arm(p, s, f);

  // Loading: side doors run back along the hull, the stern ramp drops, feet reach down
  p.doorL.x = Math.min(1, load * 5) * 0.022;
  p.doorR.x = -p.doorL.x;
  p.doorL.z = p.doorR.z = -smooth((s.work - 0.15) / 0.85) * 0.215;
  p.ramp.rx = -smooth((s.work - 0.1) / 0.8) * 1.12;
  p.ramp.sz = 1 + load * 0.5;
  p.feet.y = -load * 0.06;
  blink(p.bay, t, 0.5, s.work > 0.02 ? 0.55 : 0);

  blink(p.beacon, t, 1.4, 0.35);
  blink(p.strobe, t, 1.7, 0.12, 0.4);
  if (s.death > 0) die(p, s, flicker);
}

/** Healing arm folds under the chin; in use it reaches out, follows the patient and beats like a heart. */
function arm(p: Poses, s: AnimState, f: Flight): void {
  const out = smooth(f.arm);
  const reach = smooth(f.arm * 1.6 - 0.6);
  p.arm.ry = Math.max(-2, Math.min(2, s.aim)) * out;
  p.boom.rx = lerp(0.06, 0.62, out);
  p.fore.rx = lerp(2.62, -0.12, reach) + Math.sin(s.time * 2.3) * 0.1 * reach;
  p.fore.ry = Math.sin(s.time * 1.7) * 0.16 * reach;
  p.iris.rz = s.time * 7 * out;
  const beat = heartbeat(s.time, 0.95);
  p.beam.sx = p.beam.sy = p.beam.sz = 0.6 + reach * (0.4 + beat * 0.4);
  // Lit as long as it heals, and larger with every beat
  const lit = Math.max(0.001, reach * (0.95 + beat * 0.25));
  p.signL.sx = p.signL.sy = p.signL.sz = p.signR.sx = p.signR.sy = p.signR.sz = lit;
}

/** `power` 0 is out, 1 a full flame. */
function flame(p: PartPose, power: number, flicker: number): void {
  const w = Math.max(0.001, Math.min(1.35, 0.55 + power * 0.45 - Math.max(0, power - 1) * 0.25) * Math.min(1, power * 5));
  p.sx = p.sy = w * (1 + flicker * 0.4);
  p.sz = Math.max(0.001, power * (1 + flicker));
}

/** Share of the death after which the wreck lies on the ground; the renderer sets off the crash at the same time. */
const CRASH = 0.72;

/** One engine fails and swings loose, the other drives the ship round and down on the dead side. */
function die(p: Poses, s: AnimState, flicker: number): void {
  const d = s.death;
  const side = s.seed * 7 % 1 > 0.5 ? 1 : -1;
  const fall = Math.min(1, d / CRASH);
  const down = smooth((d - 0.05) / 0.3);
  const after = clamp01((d - CRASH) / (1 - CRASH));
  const jolt = d > CRASH ? Math.abs(Math.sin(after * Math.PI * 1.5)) * (1 - after) * 0.12 : 0;
  p.body.y = -2.36 * fall ** 2.3 + Math.sin(Math.min(1, d / 0.16) * Math.PI) * 0.05 + jolt;
  p.body.x = side * fall * fall * 0.3;
  p.body.ry = -side * fall ** 1.6 * 5.2;
  p.body.rz = -side * (down * 0.62 - smooth((d - CRASH + 0.06) / 0.12) * 0.36);
  p.body.rx = down * 0.34 * (1 - after * 0.75) - jolt * 0.5;
  const dead = side > 0 ? p.podL : p.podR;
  const live = side > 0 ? p.podR : p.podL;
  const deadFire = side > 0 ? p.fireL : p.fireR;
  const liveFire = side > 0 ? p.fireR : p.fireL;
  dead.rx = -1.18 + down * 1.75 + Math.sin(d * 26) * 0.16 * (1 - after);
  // It is torn off when the wreck strikes and lies beside the hull
  const torn = smooth((d - CRASH) / 0.09);
  dead.x = side * 0.17 * torn;
  dead.y = -0.05 * torn;
  dead.ry = side * 0.7 * torn;
  dead.rz = side * -down * 0.3 - side * 0.5 * torn;
  live.rx = -1.18 - down * 0.35 + Math.sin(d * 41) * 0.12 * (1 - after) + after * 0.5;
  (side > 0 ? p.fanL : p.fanR).rz = Math.min(d, 0.35) * 9;
  // The failing engine coughs twice and goes out
  flame(deadFire, d < 0.05 ? 1.4 : d > 0.12 && d < 0.17 ? 0.9 : 0, flicker);
  flame(liveFire, d < CRASH ? 0.6 + down * 0.75 : 0, flicker * 2);
  flame(p.boostL, 0, 0);
  flame(p.boostR, 0, 0);
  p.body.sy = 1 - 0.16 * torn;
  p.tail.ry = side * (down * 0.12 + 0.55 * torn);
  p.tail.rx = smooth((d - CRASH) / 0.08) * 0.42;
  p.boom.rx = 0.5 * down;
  p.fore.rx = 2.62 - down * 1.2;
  p.beam.sx = p.beam.sy = p.beam.sz = 0.01;
  if (d > CRASH) p.beacon.sx = p.beacon.sy = p.beacon.sz = p.strobe.sx = p.strobe.sy = p.strobe.sz = 0.01;
}
