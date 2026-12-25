import { PlaneGeometry, type BufferGeometry } from 'three';
import { block, cylinder, horn, lathe, ModelBuilder, Pattern, S, sphere, tint, type Model, type Surface, type Vec3 } from '../../kit';
import { AFT, Face, facet, hull, louvres, merge, plates, row, slab, type Station } from './airkit';
import { animateLiberator } from './liberatorMotion';
import { beam, hull as profile, rod } from './parts';

/** Unpainted armour in two greys, so neighbouring plates stay apart. */
const PLATE = tint(S.hull, 0xb0b7be, { metal: 0.28, rough: 0.48 });
const SLATE = tint(S.steel, 0x747d87, { metal: 0.6, rough: 0.44 });
/** Machinery in the gaps: dark, but never a black hole. */
const INNER = tint(S.gunmetal, 0x474e58, { metal: 0.65 });
const EMBER = tint(S.lightWarm, 0xff7a26, { glow: 3.4 });
const LAMP = tint(S.lightWarm, 0xffb45a, { glow: 2.4 });
/** Light of the second form: nothing on the ship glows blue until it has taken its post. */
const ARC = tint(S.lightBlue, 0x7fe2ff, { glow: 2.4 });
/** Broad painted faces: a little lighter than small plates, so that they carry the ship from far above. */
const PAINT = tint(S.armor, 0xb2bdca, { metal: 0.1, rough: 0.5, wear: 0.35 });
const SHELL = tint(S.hull, 0xdadcd8, { metal: 0.1, rough: 0.5, wear: 0.25 });
const TIP = tint(S.hazard, 0xe0452c, { metal: 0.1, rough: 0.45, wear: 0.2 });

const BODY: readonly Station[] = [
  { z: -0.76, w: 0.07, top: 0.1, bot: 0.0 }, { z: -0.6, w: 0.125, top: 0.15, bot: -0.07 }, { z: -0.2, w: 0.165, top: 0.17, bot: -0.13 },
  { z: 0.2, w: 0.165, top: 0.165, bot: -0.15 }, { z: 0.46, w: 0.145, top: 0.125, bot: -0.145 },
];
/** Left half of the prow. */
const JAW: readonly Station[] = [
  { z: 0.47, w: 0.072, x: 0.074, top: 0.125, bot: -0.145 }, { z: 0.72, w: 0.062, x: 0.064, top: 0.075, bot: -0.135 },
  { z: 0.92, w: 0.042, x: 0.044, top: 0.005, bot: -0.115 }, { z: 1.02, w: 0.02, x: 0.022, top: -0.04, bot: -0.095 },
];

/** Hinge of a blade, and the engine at its far end. */
const HINGE: Vec3 = [0.19, 0.07, 0.32];
const ENGINE: Vec3 = [0.465, 0.06, -0.6];
const NOZZLE = -0.82;
const POD: Vec3 = [0.315, -0.03, 0.4];
/** Bore of the long gun, folded away in the trench along the back; the animator slides it out through the prow. */
const BORE = 0.135;
const MUZZLE = 0.64;

/**
 * Arrowhead that turns into a crossbow. In flight two broad blades in the owner's colour lie folded along a pale spine, an engine at
 * the end of each, missiles beside the nose. Over its zone the blades swing out to the sides, their engines turn down and hold the
 * ship, the prow parts and a gun as long as the hull slides out ahead.
 */
export function liberator(): Model {
  const b = new ModelBuilder();
  const mirror = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
  b.part('body')
    .part('jawL', [0.13, 0, 0.47], 'body')
    .part('jawR', [-0.13, 0, 0.47], 'body')
    .part('wingL', HINGE, 'body')
    .part('wingR', mirror(HINGE), 'body')
    .part('engL', ENGINE, 'wingL')
    .part('engR', mirror(ENGINE), 'wingR')
    .part('ringL', [ENGINE[0], ENGINE[1], ENGINE[2] + 0.13], 'engL')
    .part('ringR', [-ENGINE[0], ENGINE[1], ENGINE[2] + 0.13], 'engR')
    .part('fireL', [ENGINE[0], ENGINE[1], NOZZLE], 'engL')
    .part('fireR', [-ENGINE[0], ENGINE[1], NOZZLE], 'engR')
    .part('podL', POD, 'body')
    .part('podR', mirror(POD), 'body')
    .part('flapL', [0.08, 0.1, -0.7], 'body')
    .part('flapR', [-0.08, 0.1, -0.7], 'body')
    .part('sensor', [0, 0.17, -0.63], 'body')
    .part('gun', [0, BORE, -0.1], 'body')
    .part('rails', [0, BORE, 0.1], 'gun')
    .part('charge', [0, BORE, 0.5], 'rails')
    .part('core', [0, 0.012, -0.2], 'body')
    .part('strobe', [0, 0.2, -0.7], 'body');
  fuselage(b);
  prow(b);
  blades(b);
  engines(b);
  missiles(b);
  longGun(b);

  return b.build({
    height: 0.42, radius: 0.75, hover: 2.75,
    muzzles: [
      { part: 'rails', at: [0, BORE, MUZZLE + 0.03] },
      { part: 'podL', at: [POD[0], POD[1] + 0.02, POD[2] + 0.28] },
      { part: 'podR', at: [-POD[0], POD[1] + 0.02, POD[2] + 0.28] },
    ],
    exhausts: [{ part: 'fireL', at: [ENGINE[0], ENGINE[1], NOZZLE - 0.2] }, { part: 'fireR', at: [-ENGINE[0], ENGINE[1], NOZZLE - 0.2] }],
  }, animateLiberator);
}

function fuselage(b: ModelBuilder): void {
  b.add('body', hull(BODY, 0.012), INNER);
  // Flank and shoulder armour, with gaps that show the machinery
  for (let i = 1; i < 4; i++) {
    b.add('body', plates(facet(BODY, i, Face.Flank), 2, 1, { t: 0.014, gap: 0.014 }), i === 2 ? SLATE : PLATE, {}, true);
    b.add('body', plates(facet(BODY, i, Face.Chine), 2, 1, { t: 0.012, gap: 0.014 }), SLATE, {}, true);
    b.add('body', plates(facet(BODY, i, Face.Belly), 2, 2, { t: 0.012, gap: 0.016 }), i === 2 ? PLATE : SLATE);
  }
  // Pale decks on both sides of the trench in which the gun lies
  const deck = (z0: number, y0: number, z1: number, y1: number, w: number, surface: Surface): void => {
    b.add('body', beam([0.108, y0, z0], [0.108, y1, z1], w, 0.05, { bevel: 0.012 }), surface, {}, true);
  };
  deck(-0.57, 0.155, -0.36, 0.17, 0.085, PLATE);
  deck(-0.34, 0.172, -0.06, 0.182, 0.094, SLATE);
  deck(-0.04, 0.182, 0.2, 0.18, 0.094, PLATE);
  deck(0.22, 0.176, 0.45, 0.14, 0.09, PLATE);
  b.add('body', row(0.05, 0.012, 0.016, 5, 0.034), S.frame, { at: [0.108, 0.206, -0.2] }, true);
  b.add('body', merge([-0.52, -0.42].map((z) => [block(0.05, 0.012, 0.05, { bevel: 0.004 }), { at: [0, 0, z], rot: [-0.07, 0, 0] }] as const)), S.armor, { at: [0.108, 0.189, 0] }, true);
  b.add('body', block(0.03, 0.012, 0.13, { bevel: 0.003 }), { ...S.hazard, pattern: Pattern.Hazard }, { at: [0.136, 0.207, 0.08] }, true);
  // Trench: floor, pipes and the coils the gun runs through
  b.add('body', merge([-0.47, -0.31, -0.15, 0.01, 0.17].map((z) => [block(0.105, 0.02, 0.13, { bevel: 0.006 }), { at: [0, 0, z] }] as const)), SLATE, { at: [0, 0.166, 0] });
  b.add('body', merge([-0.39, -0.23, -0.07, 0.09, 0.27].map((z) => [block(0.12, 0.03, 0.022, { bevel: 0.005 }), { at: [0, 0.17, z] }] as const)), S.brass);
  // Lit crew windows ahead of the hinges
  b.add('body', merge([-0.028, 0, 0.028].map((z) => [block(0.05, 0.008, 0.018, { bevel: 0.002 }), { at: [0, 0, z] }] as const)), LAMP, { at: [0.108, 0.186, 0.33], rot: [0.155, 0, 0] }, true);

  // Shelf under each blade with the cooling fins that come to light when the blade swings away
  b.add('body', slab([[0.14, 0.16], [0.24, 0.08], [0.345, -0.3], [0.33, -0.46], [0.14, -0.54]], 0.04, 0.008), INNER, { at: [0, -0.022, 0] }, true);
  b.add('body', slab([[0.225, 0.1], [0.25, 0.085], [0.355, -0.3], [0.34, -0.47], [0.32, -0.46], [0.33, -0.3]], 0.05, 0.008), PLATE, { at: [0, -0.02, 0] }, true);
  const fins = [0, 1, 2].map((i) => ({ at: [0.232 + i * 0.012, 0, -0.03 - i * 0.155] as Vec3, rot: [0, -0.24, 0] as Vec3 }));
  b.add('body', merge(fins.map((fin) => [block(0.115, 0.05, 0.105, { bevel: 0.008 }), fin] as const)), S.gunmetal, { at: [0, 0.006, 0] }, true);
  // Plain squares, and few of them: a part this simple stays whole at every level of detail
  b.add('core', merge(fins.map((fin) => [new PlaneGeometry(0.1, 0.09).rotateX(-Math.PI / 2), fin] as const)), ARC, { at: [0, 0.033, 0] }, true);
  // Hinges: broad drums on the shoulders
  b.add('body', cylinder(0.088, 0.1, 0.16, 16, 0.01), SLATE, { at: [HINGE[0], 0.045, HINGE[2]] }, true);
  b.add('body', cylinder(0.074, 0.084, 0.03, 16, 0.008), PAINT, { at: [HINGE[0], 0.142, HINGE[2]] }, true);
  b.add('body', merge(Array.from({ length: 6 }, (_, i) => [cylinder(0.008, 0.009, 0.01, 6, 0), { at: [Math.sin(i * 1.047) * 0.055, 0, Math.cos(i * 1.047) * 0.055] as Vec3 }] as const)), S.steel, { at: [HINGE[0], 0.16, HINGE[2]] }, true);
  b.add('body', cylinder(0.024, 0.024, 0.012, 10, 0.003), S.frame, { at: [HINGE[0], 0.162, HINGE[2]] }, true);
  // Rams that push the blades out
  b.add('body', rod([0.16, 0.02, -0.02], [0.2, 0.03, 0.22], 0.022), S.steel, {}, true);

  // Tail: grille, hoses, brake flaps and a small swivelling eye
  b.add('body', hull([{ z: -0.62, w: 0.1, top: 0.165, bot: -0.06 }, { z: -0.72, w: 0.085, top: 0.14, bot: -0.03 }, { z: -0.79, w: 0.05, top: 0.1, bot: 0 }], 0.012), SLATE);
  b.add('body', louvres(0.1, 0.12, 5, 0.018), S.frame, { at: [0, 0.158, -0.7], rot: [-0.35, 0, 0] });
  b.add('body', block(0.05, 0.026, 0.02, { bevel: 0.006 }), S.lightRed, { at: [0, 0.05, -0.79] });
  b.add('body', horn([[0.09, 0.13, -0.68], [0.14, 0.12, -0.62], [0.15, 0.09, -0.52], [0.15, 0.07, -0.42]], 0.013, 0.013, 7, 8), S.rubber, {}, true);
  b.add('flapL', block(0.11, 0.018, 0.17, { bevel: 0.006, taper: [0.8, 0.95] }), S.armor, { at: [0.085, 0.1, -0.79], rot: [0, 0.14, 0] }, 'flapR');
  b.add('flapL', block(0.08, 0.022, 0.03, { bevel: 0.005 }), S.steel, { at: [0.082, 0.1, -0.71] }, 'flapR');
  b.add('body', cylinder(0.05, 0.056, 0.03, 12), S.steel, { at: [0, 0.17, -0.63] });
  b.add('sensor', block(0.09, 0.045, 0.075, { bevel: 0.012, taper: [0.8, 0.75] }), PLATE, { at: [0, 0.205, -0.63] });
  b.add('sensor', block(0.05, 0.02, 0.014, { bevel: 0.004 }), LAMP, { at: [0, 0.206, -0.594], rot: [-0.2, 0, 0] });
  b.add('sensor', horn([[0.03, 0.22, -0.65], [0.035, 0.29, -0.68], [0.037, 0.33, -0.7]], 0.006, 0.002, 5, 3), S.steel, {}, true);
  b.add('strobe', sphere(0.014, 6), S.lightGreen, { at: [0, 0.2, -0.7] });
  // Keel with its landing light
  b.add('body', hull([{ z: -0.5, w: 0.05, top: -0.06, bot: -0.13 }, { z: -0.2, w: 0.075, top: -0.1, bot: -0.19 }, { z: 0.24, w: 0.075, top: -0.12, bot: -0.2 }, { z: 0.42, w: 0.05, top: -0.12, bot: -0.17 }], 0.012), PLATE);
  b.add('body', cylinder(0.03, 0.03, 0.01, 10, 0), LAMP, { at: [0, -0.2, 0.1] });
}

/** Two halves that lie closed as a sharp pale nose and part for the gun. */
function prow(b: ModelBuilder): void {
  const add = (geometry: BufferGeometry, surface: Surface, at: Vec3 = [0, 0, 0], rot?: Vec3): void => { b.add('jawL', geometry, surface, { at, rot }, 'jawR'); };
  add(hull(JAW, 0.012), INNER);
  const beside: Vec3 = [0.05, -0.02, 0.7];
  for (let i = 0; i < 3; i++) {
    add(plates(facet(JAW, i, Face.Flank), i === 0 ? 2 : 1, 1, { t: 0.014, gap: 0.012, from: beside }), PLATE);
    add(plates(facet(JAW, i, Face.Shoulder), 1, 1, { t: 0.014, gap: 0.01, from: beside }), i === 1 ? S.armor : PLATE);
    add(plates(facet(JAW, i, Face.Chine), 1, 1, { t: 0.012, gap: 0.012, from: beside }), SLATE);
  }
  add(beam([0.066, 0.135, 0.49], [0.058, 0.086, 0.71], 0.07, 0.03, { bevel: 0.009 }), PLATE);
  add(beam([0.055, 0.08, 0.73], [0.038, 0.015, 0.91], 0.05, 0.026, { bevel: 0.008 }), PLATE);
  add(beam([0.036, 0.008, 0.92], [0.022, -0.05, 1.035], 0.038, 0.034, { bevel: 0.01 }), PAINT);
  add(row(0.036, 0.008, 0.012, 4, 0.026), S.frame, [0.064, 0.127, 0.59], [0.22, 0, 0]);
  add(block(0.03, 0.03, 0.05, { bevel: 0.008 }), S.gunmetal, [0.022, -0.068, 1.02]);
  add(block(0.014, 0.014, 0.09, { bevel: 0.004 }), LAMP, [0.105, -0.05, 0.83], [0.05, 0.2, 0]);
}

/** Broad blades in the owner's colour: the arrowhead in flight, the arms of the crossbow over the zone. */
function blades(b: ModelBuilder): void {
  const add = (geometry: BufferGeometry, surface: Surface, at: Vec3 = [0, 0, 0], rot?: Vec3): void => { b.add('wingL', geometry, surface, { at, rot }, 'wingR'); };
  const y = HINGE[1];
  add(slab([[0.165, 0.42], [0.225, 0.47], [0.27, 0.44], [0.64, -0.38], [0.64, -0.5], [0.58, -0.6], [0.27, -0.6], [0.2, -0.5], [0.175, -0.1]], 0.07, 0.014), INNER, [0, y, 0]);
  // Four painted panels with narrow seams: together the largest face of the ship
  const top = y + 0.042;
  add(slab([[0.215, 0.2], [0.35, 0.2], [0.43, 0.03], [0.19, 0.03]], 0.034, 0.009), PAINT, [0, top, 0]);
  add(slab([[0.188, 0.012], [0.438, 0.012], [0.52, -0.17], [0.196, -0.17]], 0.034, 0.009), PAINT, [0, top, 0]);
  add(slab([[0.198, -0.188], [0.528, -0.188], [0.608, -0.37], [0.608, -0.45], [0.225, -0.45]], 0.034, 0.009), PAINT, [0, top, 0]);
  // Pale leading edge
  add(beam([0.262, y + 0.01, 0.45], [0.642, y + 0.01, -0.395], 0.046, 0.088, { bevel: 0.014 }), PLATE);
  add(beam([0.642, y + 0.01, -0.39], [0.642, y + 0.01, -0.5], 0.046, 0.088, { bevel: 0.014 }), PLATE);
  // Two pale bars across the wide end, a vent and bolts
  add(slab([[0.24, -0.215], [0.51, -0.215], [0.523, -0.248], [0.244, -0.248]], 0.01, 0.002), SHELL, [0, top + 0.019, 0]);
  add(slab([[0.246, -0.268], [0.531, -0.268], [0.545, -0.301], [0.25, -0.301]], 0.01, 0.002), SHELL, [0, top + 0.019, 0]);
  add(louvres(0.09, 0.1, 5, 0.014), S.frame, [0.28, top + 0.016, -0.07]);
  add(merge(([[0.24, 0.17], [0.33, 0.17], [0.385, 0.06], [0.22, 0.06], [0.41, -0.02], [0.47, -0.14], [0.55, -0.4], [0.33, -0.41]] as const).map(([x, z]) => [cylinder(0.007, 0.008, 0.008, 6, 0), { at: [x, 0, z] }] as const)), S.steel, [0, top + 0.019, 0]);
  add(cylinder(0.066, 0.066, 0.05, 14, 0.008), S.steel, [HINGE[0], y + 0.02, HINGE[2]]);
  // Underside
  add(slab([[0.2, 0.2], [0.33, 0.2], [0.5, -0.2], [0.24, -0.2]], 0.02, 0.006), SLATE, [0, y - 0.042, 0]);
  add(slab([[0.25, -0.22], [0.51, -0.22], [0.585, -0.4], [0.3, -0.42]], 0.02, 0.006), S.armorDark, [0, y - 0.042, 0]);
}

/** An engine at the end of each blade; its lit intake looks up once it has turned down. */
function engines(b: ModelBuilder): void {
  const [x, y, z] = ENGINE;
  const add = (geometry: BufferGeometry, surface: Surface, at: Vec3 = [0, 0, 0], rot?: Vec3): void => {
    b.add('engL', geometry, surface, { at: [x + at[0], y + at[1], z + at[2]], rot }, 'engR');
  };
  add(lathe([[0.085, -0.17], [0.112, -0.13], [0.128, -0.02], [0.128, 0.08], [0.118, 0.13], [0.092, 0.145], [0.08, 0.12]], 12, true), SLATE, [0, 0, 0], AFT);
  add(lathe([[0.131, -0.012], [0.136, 0.0], [0.136, 0.05], [0.131, 0.062]], 12, true), PLATE, [0, 0, 0], AFT);
  add(cylinder(0.082, 0.082, 0.02, 12, 0), S.frame, [0, 0, 0.115], AFT);
  b.add('ringL', lathe([[0.084, 0.125], [0.08, 0.142], [0.052, 0.142], [0.048, 0.125]], 14, true), ARC, { at: ENGINE, rot: AFT }, 'ringR');
  add(cylinder(0.03, 0.04, 0.04, 10, 0.008), PLATE, [0, 0, 0.13], AFT);
  // Nozzle
  add(lathe([[0.062, -0.215], [0.088, -0.22], [0.094, -0.2], [0.1, -0.15], [0.08, -0.14]], 12, true), S.gunmetal, [0, 0, 0], AFT);
  add(cylinder(0.07, 0.07, 0.012, 12, 0), EMBER, [0, 0, -0.19], AFT);
  // Painted hood on top, fins on the outside
  add(profile([[-0.12, 0.09], [-0.09, 0.12], [0.07, 0.142], [0.1, 0.12], [0.08, 0.09]], 0.13, { bevel: 0.012 }), S.armor);
  add(block(0.014, 0.05, 0.15, { bevel: 0.005 }), S.lightRed, [0.122, 0, -0.06], [0, -0.12, 0]);
  add(block(0.03, 0.12, 0.1, { bevel: 0.01 }), PLATE, [-0.12, 0, 0.01]);
  // Exhaust: white at the nozzle, cooling along the tongue
  const flame: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.05, 0.058, 0xffd9a0, 2.6], [0.058, 0.053, 0xffb866, 2.4], [0.053, 0.044, 0xff9440, 2.1], [0.044, 0.031, 0xff7024, 1.8], [0.031, 0.016, 0xf0501a, 1.5], [0.016, 0, 0xd83c14, 1.3],
  ];
  flame.forEach(([r0, r1, color, glow], i) => {
    b.add('fireL', lathe([[r1, -0.058 * (i + 1)], [r0, -0.058 * i]], 9), { color, glow, metal: 0, rough: 1 }, { at: [x, y, NOZZLE], rot: AFT, scale: [1, 1, 1.5] }, 'fireR');
  });
}

/** Open racks beside the nose: two fat white missiles with red heads on each side, large enough to be kept at every level of detail. */
function missiles(b: ModelBuilder): void {
  const add = (geometry: BufferGeometry, surface: Surface, at: Vec3 = [0, 0, 0], rot?: Vec3): void => {
    b.add('podL', geometry, surface, { at: [POD[0] + at[0], POD[1] + at[1], POD[2] + at[2]], rot }, 'podR');
  };
  add(block(0.17, 0.05, 0.3, { bevel: 0.012 }), INNER, [0, -0.035, -0.03]);
  add(block(0.18, 0.075, 0.05, { bevel: 0.01 }), SLATE, [0, -0.01, -0.16]);
  add(block(0.18, 0.04, 0.035, { bevel: 0.008 }), SLATE, [0, -0.02, 0.09]);
  add(block(0.024, 0.07, 0.3, { bevel: 0.008 }), S.armor, [0.094, -0.012, -0.02]);
  add(block(0.14, 0.04, 0.07, { bevel: 0.01 }), S.steel, [-0.1, -0.04, -0.04]);
  for (const x of [-0.04, 0.045]) {
    const ahead = x < 0 ? 0.045 : 0;
    add(cylinder(0.038, 0.038, 0.28, 8, 0), SHELL, [x, 0.03, 0.0 + ahead], AFT);
    add(lathe([[0, -0.1], [0.042, -0.1], [0.042, 0.03], [0.026, 0.08], [0, 0.11]], 8, true), TIP, [x, 0.03, 0.14 + ahead], AFT);
    add(block(0.007, 0.03, 0.05, { bevel: 0.002 }), S.steel, [x, 0.07, -0.1 + ahead]);
  }
}

/** Twin-rail gun: breech and sleeve on one slide, the rails on a second, so that it more than doubles its length. */
function longGun(b: ModelBuilder): void {
  const add = (part: string, geometry: BufferGeometry, surface: Surface, x: number, y: number, z: number, both = false): void => {
    b.add(part, geometry, surface, { at: [x, BORE + y, z] }, both || undefined);
  };
  add('gun', block(0.1, 0.085, 0.24, { bevel: 0.014 }), SLATE, 0, 0.012, -0.42);
  add('gun', block(0.07, 0.022, 0.17, { bevel: 0.007 }), S.armor, 0, 0.062, -0.42);
  add('gun', block(0.085, 0.07, 0.05, { bevel: 0.01 }), S.brass, 0, 0.012, -0.275);
  // Sleeve of two pale slabs with the rails between them
  add('gun', block(0.022, 0.075, 0.62, { bevel: 0.007 }), PLATE, 0.045, 0.012, 0.06, true);
  add('gun', merge([-0.16, -0.02, 0.12, 0.26].map((z) => [block(0.106, 0.018, 0.045, { bevel: 0.005 }), { at: [0, 0, z] }] as const)), PLATE, 0, 0.054, 0.02);
  add('gun', block(0.118, 0.095, 0.04, { bevel: 0.012 }), S.gunmetal, 0, 0.012, 0.36);
  add('rails', block(0.024, 0.052, 0.86, { bevel: 0.007 }), SHELL, 0.02, 0.01, 0.12, true);
  add('rails', row(0.07, 0.05, 0.02, 7, 0.1), S.brass, 0, 0.0, 0.08);
  add('rails', block(0.088, 0.078, 0.11, { bevel: 0.014 }), SLATE, 0, 0.01, 0.5);
  add('rails', block(0.03, 0.06, 0.1, { bevel: 0.01 }), SHELL, 0.026, 0.008, MUZZLE - 0.05, true);
  // Coils that light up when the gun is out
  add('charge', merge([0.46, 0.5, 0.54].map((z) => [block(0.096, 0.086, 0.014, { bevel: 0.005 }), { at: [0, 0, z] }] as const)), ARC, 0, 0.01, 0);
  add('charge', block(0.018, 0.02, 0.44, { bevel: 0.004 }), ARC, 0, 0.03, 0.24);
}
