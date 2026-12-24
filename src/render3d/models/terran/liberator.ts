import type { BufferGeometry } from 'three';
import { block, cylinder, horn, lathe, ModelBuilder, Pattern, plate, S, sphere, tint, type Model, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { AFT, hull, louvres, merge, row } from './airkit';
import { form, formPlate, formSkin, seat, type FormPlateOptions } from './formplate';
import { animateLiberator } from './liberatorMotion';
import { beam, hull as profile, rod } from './parts';

const TURN = Math.PI * 2;

/** Unpainted armour in two greys, so neighbouring plates stay apart. */
const PLATE = tint(S.hull, 0xbcc2c8, { metal: 0.32, rough: 0.46 });
const SLATE = tint(S.steel, 0x78818b, { metal: 0.6, rough: 0.44 });
const MID = tint(S.hull, 0x98a1aa, { metal: 0.38, rough: 0.46 });
/** Machinery in the gaps: dark, but never a black hole. */
const INNER = tint(S.gunmetal, 0x3d434b, { metal: 0.7 });
const EMBER = tint(S.lightWarm, 0xff7a26, { glow: 3.4 });
const LAMP = tint(S.lightWarm, 0xffb45a, { glow: 2.6 });
const ARC = tint(S.lightBlue, 0x9fe8ff, { glow: 3 });

/** The great drooping head: broad shoulders, blunt low snout. */
const HEAD = form([
  { z: -0.3, w: 0.27, top: 0.19, mid: 0.0, bot: -0.12 },
  { z: 0.0, w: 0.355, top: 0.27, mid: 0.0, bot: -0.17 },
  { z: 0.2, w: 0.37, top: 0.285, mid: -0.005, bot: -0.19 },
  { z: 0.42, w: 0.345, top: 0.255, mid: -0.02, bot: -0.205 },
  { z: 0.6, w: 0.3, top: 0.2, mid: -0.05, bot: -0.215 },
  { z: 0.78, w: 0.24, top: 0.125, mid: -0.085, bot: -0.22 },
  { z: 0.92, w: 0.17, top: 0.03, mid: -0.12, bot: -0.215 },
  { z: 0.98, w: 0.12, top: -0.035, mid: -0.135, bot: -0.2 },
], 3.1);

/** Flat outline seen from above, [x, distance aft], given a height. */
function slab(outline: ReadonlyArray<readonly [number, number]>, height: number, bevel = 0.01): BufferGeometry {
  return plate(outline, height, bevel).rotateX(-Math.PI / 2);
}

/** Segment of a rim around the X axis; angles run from the top toward the nose. */
function sector(r0: number, r1: number, width: number, from: number, to: number, bevel = 0.008): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const steps = Math.max(2, Math.ceil((to - from) / 0.3));
  const outline: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) { const t = from + ((to - from) * i) / steps; outline.push([-Math.sin(t) * r1, Math.cos(t) * r1]); }
  for (let i = steps; i >= 0; i--) { const t = from + ((to - from) * i) / steps; outline.push([-Math.sin(t) * r0, Math.cos(t) * r0]); }
  return plate(outline, width, bevel).rotateY(Math.PI / 2);
}

/** Half the distance between the cannon's rails. */
const RAIL = 0.185;
const DRUM: Vec3 = [0.5, 0.01, -0.17];
/** Tip of the outrigger, where its lift jet sits. */
const JET: Vec3 = [0.48, -0.5, -0.29];
/** Launcher hatch in the rim of the drum, by its angle from the top toward the nose. */
const HATCH = 0.72;
const HATCH_END = 1.5;
const LID: Vec3 = [DRUM[0], DRUM[1] + Math.cos(HATCH) * 0.235, DRUM[2] + Math.sin(HATCH) * 0.235];
const ENGINE: Vec3 = [0.36, 0.2, -0.42];
/** The cannon is modelled deployed, where it is seen; in flight the animator folds it against the belly. */
const ARM_FOOT: Vec3 = [0, -0.53, 0.13];

/**
 * Heavy gunship without wings: a whale-like armoured head, launcher drums at the shoulders and two
 * horseshoe thrusters behind. Deployed, the thrusters turn down, the snout splits and a twin-rail
 * cannon folds out from under the belly.
 */
export function liberator(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('jawL', [0.12, 0.08, 0.4], 'body')
    .part('jawR', [-0.12, 0.08, 0.4], 'body')
    .part('drumL', DRUM, 'body')
    .part('drumR', [-DRUM[0], DRUM[1], DRUM[2]], 'body')
    .part('finL', [0.48, -0.16, -0.2], 'body')
    .part('finR', [-0.48, -0.16, -0.2], 'body')
    .part('engL', ENGINE, 'body')
    .part('engR', [-ENGINE[0], ENGINE[1], ENGINE[2]], 'body')
    .part('fireL', [0.36, 0.2, -0.64], 'engL')
    .part('fireR', [-0.36, 0.2, -0.64], 'engR')
    .part('jetL', JET, 'finL')
    .part('jetR', [-JET[0], JET[1], JET[2]], 'finR')
    .part('lidL', LID, 'drumL')
    .part('lidR', [-LID[0], LID[1], LID[2]], 'drumR')
    .part('sensor', [0, 0.25, -0.36], 'body')
    .part('flapL', [0.09, 0.1, -0.68], 'body')
    .part('flapR', [-0.09, 0.1, -0.68], 'body')
    .part('arm', [0, -0.17, 0.02], 'body')
    .part('gun', ARM_FOOT, 'arm')
    .part('rails', [0, -0.53, 1.1], 'gun')
    .part('charge', [0, -0.53, 1.36], 'rails')
    .part('arc', [0, -0.53, 1.36], 'rails')
    .part('strobe', [0, 0.37, -0.42], 'sensor');

  const skin = (part: string, outline: ReadonlyArray<readonly [number, number]>, surface: Surface, options?: FormPlateOptions, mirror: string | true = true): void => {
    b.add(part, formPlate(HEAD, outline, options), surface, {}, mirror);
  };

  // Head, fixed half: dark pressure hull under spaced plates
  b.add('body', formSkin(HEAD, 0, TURN, -0.3, 0.44, -0.012, 24, 6), INNER);
  // Spine deck, two rows either side of a cable trench
  skin('body', [[0.05, -0.24], [0.4, -0.24], [0.46, -0.1], [0.46, -0.02], [0.05, -0.02]], SLATE, { steps: 2 });
  skin('body', [[0.05, 0.005], [0.46, 0.005], [0.42, 0.2], [0.3, 0.3], [0.05, 0.3]], PLATE, { lift: 0.03 });
  skin('body', [[0.05, 0.33], [0.29, 0.33], [0.4, 0.23], [0.4, 0.42], [0.05, 0.42]], SLATE);
  b.add('body', row(0.05, 0.012, 0.012, 14, 0.032), S.steel, { at: [0, 0.27, 0.05], rot: [-0.03, 0, 0] });
  // Shoulder plates in the owner's colour
  skin('body', [[0.54, 0.02], [0.66, -0.09], [1.06, -0.11], [1.2, 0.0], [1.18, 0.27], [0.94, 0.36], [0.54, 0.24]], INNER, { lift: 0.022, bevel: 0.006, steps: 2 });
  skin('body', [[0.58, 0.035], [0.69, -0.07], [1.04, -0.09], [1.16, 0.01], [1.14, 0.255], [0.93, 0.33], [0.58, 0.225]], S.armor, { lift: 0.046, bevel: 0.012 });
  skin('body', [[1.28, -0.04], [1.62, -0.08], [1.92, 0.0], [1.92, 0.3], [1.66, 0.36], [1.26, 0.3]], S.armor, { lift: 0.026 });
  skin('body', [[2.0, -0.04], [2.5, 0.0], [2.5, 0.28], [2.0, 0.32]], SLATE, { lift: 0.02, steps: 2 });
  skin('body', [[0.55, 0.28], [0.92, 0.395], [0.92, 0.44], [0.55, 0.44]], SLATE);
  for (const z of [0.05, 0.095, 0.14]) {
    skin('body', [[0.66, z], [0.98, z + 0.02], [0.98, z + 0.034], [0.66, z + 0.014]], S.frame, { lift: 0.0505, foot: 0.03, bevel: 0.002, steps: 2 });
  }

  // Exposed ribs where the snout hinges
  for (const z of [0.355, 0.395]) skin('body', [[0.98, z], [1.95, z], [1.95, z + 0.02], [0.98, z + 0.02]], S.steel, { lift: 0.014, bevel: 0.005, steps: 4 });
  for (const a of [1.2, 1.42, 1.64]) b.add('body', block(0.045, 0.014, 0.012, { bevel: 0.003 }), S.lightGreen, seat(HEAD, a, 0.386, -0.004), true);
  // Bolts on the shoulder armour
  for (const [a, z] of [[0.66, 0.2], [1.06, 0.225], [1.08, 0.0], [0.73, -0.035], [1.36, 0.0]] as const) {
    b.add('body', cylinder(0.007, 0.009, 0.008, 6, 0), S.steel, seat(HEAD, a, z, a < 1.2 ? 0.049 : 0.029), true);
  }

  // Split snout: each half hangs on its own hinge
  b.add('jawL', formSkin(HEAD, 0.02, Math.PI - 0.02, 0.45, 0.965, -0.014, 12, 6), INNER, {}, 'jawR');
  const jaw = (outline: ReadonlyArray<readonly [number, number]>, surface: Surface, options?: FormPlateOptions): void => skin('jawL', outline, surface, options, 'jawR');
  jaw([[0.5, 0.47], [0.98, 0.47], [1.16, 0.54], [1.02, 0.66], [0.6, 0.68], [0.46, 0.6]], INNER, { lift: 0.022, bevel: 0.006, steps: 2 });
  jaw([[0.54, 0.482], [0.96, 0.482], [1.11, 0.545], [0.99, 0.648], [0.62, 0.668], [0.5, 0.6]], PLATE, { lift: 0.044, bevel: 0.011 });
  jaw([[0.62, 0.71], [1.08, 0.69], [1.26, 0.56], [1.84, 0.52], [1.98, 0.84], [1.7, 0.91], [0.68, 0.9]], PLATE, { lift: 0.03, bevel: 0.012 });
  // Painted chevrons and brow stripe
  jaw([[0.72, 0.74], [1.12, 0.72], [1.28, 0.62], [1.42, 0.61], [1.2, 0.76], [0.9, 0.87], [0.74, 0.87]], S.armor, { lift: 0.037, foot: 0.02, bevel: 0.006 });
  for (const a of [1.44, 1.58, 1.72]) jaw([[a, 0.62], [a + 0.09, 0.62], [a + 0.16, 0.71], [a + 0.07, 0.71]], S.armor, { lift: 0.036, foot: 0.02, bevel: 0.004, steps: 1 });
  jaw([[1.24, 0.46], [1.8, 0.46], [1.8, 0.49], [1.22, 0.52]], S.frame, { lift: 0.012 });
  jaw([[0.06, 0.47], [0.38, 0.47], [0.41, 0.585], [0.06, 0.585]], S.armor, { lift: 0.018 });
  jaw([[0.06, 0.605], [0.415, 0.605], [0.52, 0.72], [0.56, 0.86], [0.06, 0.86]], MID, { lift: 0.012 });
  jaw([[2.08, 0.6], [2.7, 0.56], [2.7, 0.88], [2.08, 0.9]], SLATE, { lift: 0.016, steps: 2 });
  for (const z of [0.64, 0.7, 0.76]) {
    jaw([[0.1, z], [0.34, z + 0.02], [0.34, z + 0.04], [0.1, z + 0.02]], S.frame, { lift: 0.0175, foot: 0.004, bevel: 0.002, steps: 2 });
  }
  // Launch ports in the brow
  for (const [a, z] of [[0.72, 0.535], [0.72, 0.62], [0.95, 0.58]] as const) {
    b.add('jawL', lathe([[0.027, -0.002], [0.023, 0.007], [0.015, 0.007], [0.015, -0.004]], 8, true), S.steel, seat(HEAD, a, z, 0.044), 'jawR');
    b.add('jawL', cylinder(0.015, 0.015, 0.003, 8, 0), S.frame, seat(HEAD, a, z, 0.045), 'jawR');
  }
  // Blunt prow: ribbed snout wrapping over the front, a chin guard and lamps between
  b.add('jawL', hull([
    { z: 0.86, w: 0.078, top: 0.04, bot: -0.215, x: 0.094 }, { z: 0.965, w: 0.066, top: -0.02, bot: -0.215, x: 0.08 }, { z: 0.99, w: 0.056, top: -0.06, bot: -0.2, x: 0.07 },
  ], 0.01), INNER, {}, 'jawR');
  b.add('jawL', merge([0.034, 0.072, 0.11, 0.148].map((x) => [
    profile([[0.84, 0.06 - x * 0.2], [0.965, 0.002 - x * 0.2], [1.015 - x * 0.35, -0.065], [1.0 - x * 0.35, -0.135], [0.97 - x * 0.35, -0.135], [0.9, 0.0], [0.84, 0.0]], 0.022, { bevel: 0.005 }), { at: [x, 0, 0] },
  ] as const)), SLATE, {}, 'jawR');
  b.add('jawL', hull([
    { z: 0.84, w: 0.084, top: -0.155, bot: -0.238, x: 0.1 }, { z: 0.965, w: 0.072, top: -0.165, bot: -0.238, x: 0.086 }, { z: 0.998, w: 0.054, top: -0.18, bot: -0.23, x: 0.068 },
  ], 0.012), PLATE, {}, 'jawR');
  b.add('jawL', merge([0.053, 0.091, 0.129].map((x) => [block(0.014, 0.022, 0.02, { bevel: 0.003 }), { at: [x, -0.148, 0.992 - x * 0.3] }] as const)), LAMP, {}, 'jawR');

  // Keel, coolant coils and rams that show when the snout is open
  b.add('body', rod([0.05, 0.1, 0.4], [0.05, 0.0, 0.7], 0.02), S.steel, {}, true);
  b.add('body', block(0.06, 0.16, 0.34, { bevel: 0.014, taper: [0.8, 0.8] }), SLATE, { at: [0, -0.03, 0.57] });
  b.add('body', block(0.024, 0.02, 0.24, { bevel: 0.005 }), LAMP, { at: [0, 0.053, 0.54] });
  b.add('body', merge([0.47, 0.53, 0.59, 0.65].map((z) => [block(0.076, 0.1, 0.018, { bevel: 0.004 }), { at: [0, -0.02, z] }] as const)), S.brass);

  // Lift jets under the jaw line
  b.add('body', block(0.12, 0.1, 0.16, { bevel: 0.014 }), S.gunmetal, { at: [0.255, -0.17, 0.36], rot: [0, 0.1, 0.25] }, true);
  b.add('body', merge([-0.03, 0.015].map((z) => [block(0.09, 0.03, 0.026, { bevel: 0.004 }), { at: [0.285, -0.19, 0.4 + z], rot: [0, 0.1, 0.25] }] as const)), LAMP, {}, true);

  // Neck and shoulder beam that carries drums and thrusters
  b.add('body', hull([
    { z: -0.24, w: 0.25, top: 0.17, bot: -0.11 }, { z: -0.42, w: 0.19, top: 0.19, bot: -0.12 }, { z: -0.62, w: 0.125, top: 0.15, bot: -0.08 }, { z: -0.7, w: 0.085, top: 0.11, bot: -0.03 },
  ], 0.012), INNER);
  b.add('body', cylinder(0.1, 0.1, 0.84, 14), S.steel, { at: [0, 0.01, -0.17], rot: [0, 0, Math.PI / 2] });
  b.add('body', cylinder(0.115, 0.115, 0.05, 14), SLATE, { at: [0.365, 0.01, -0.17], rot: [0, 0, Math.PI / 2] }, true);
  b.add('body', block(0.62, 0.1, 0.12, { bevel: 0.018 }), INNER, { at: [0, 0.17, -0.42] });
  b.add('body', block(0.12, 0.05, 0.2, { bevel: 0.012, taper: [0.8, 0.85] }), S.armor, { at: [0.125, 0.22, -0.39], rot: [0, 0, -0.12] }, true);
  b.add('body', merge([0.2, 0.4].map((x) => [block(0.036, 0.17, 0.17, { bevel: 0.02, taper: [1, 0.75] }), { at: [x, 0.17, -0.4] }] as const)), SLATE, {}, true);
  b.add('body', block(0.24, 0.05, 0.05, { bevel: 0.012 }), S.steel, { at: [0.3, 0.16, -0.31] }, true);
  // Tail: armoured stub, grille, cable runs
  b.add('body', hull([
    { z: -0.5, w: 0.17, top: 0.13, bot: -0.02 }, { z: -0.64, w: 0.125, top: 0.12, bot: -0.02 }, { z: -0.725, w: 0.08, top: 0.09, bot: -0.0 },
  ], 0.012), SLATE);
  b.add('body', block(0.14, 0.03, 0.16, { bevel: 0.01, taper: [0.8, 0.9] }), INNER, { at: [0, 0.165, -0.57], rot: [-0.24, 0, 0] });
  b.add('body', louvres(0.12, 0.13, 5, 0.018), S.steel, { at: [0, 0.183, -0.57], rot: [-0.24, 0, 0] });
  b.add('body', block(0.05, 0.05, 0.03, { bevel: 0.008 }), S.lightRed, { at: [0, 0.045, -0.725], scale: [1, 0.5, 1] });
  b.add('body', horn([[0.1, 0.13, -0.6], [0.15, 0.17, -0.57], [0.18, 0.19, -0.5], [0.19, 0.18, -0.44]], 0.013, 0.013, 7, 8), S.rubber, {}, true);
  // Brake flaps on the tail
  b.add('flapL', block(0.13, 0.018, 0.16, { bevel: 0.006, taper: [0.9, 0.95] }), S.armor, { at: [0.1, 0.1, -0.765], rot: [0, 0.12, 0] }, 'flapR');
  b.add('flapL', block(0.09, 0.02, 0.03, { bevel: 0.005 }), S.steel, { at: [0.095, 0.098, -0.69] }, 'flapR');
  // Sensor bridge on a swivel
  b.add('body', cylinder(0.08, 0.09, 0.04, 14), S.steel, { at: [0, 0.2, -0.36] });
  b.add('sensor', hull([
    { z: -0.2, w: 0.05, top: 0.27, bot: 0.17 }, { z: -0.26, w: 0.085, top: 0.32, bot: 0.17 }, { z: -0.4, w: 0.09, top: 0.35, bot: 0.17 }, { z: -0.5, w: 0.06, top: 0.31, bot: 0.17 },
  ], 0.01), PLATE);
  b.add('sensor', block(0.07, 0.016, 0.13, { bevel: 0.006, taper: [0.8, 0.9] }), S.armor, { at: [0, 0.342, -0.345], rot: [-0.2, 0, 0] });
  b.add('sensor', horn([[0.06, 0.3, -0.46], [0.07, 0.4, -0.53], [0.075, 0.47, -0.58]], 0.007, 0.002, 5, 3), S.steel, {}, true);
  b.add('sensor', block(0.05, 0.016, 0.03, { bevel: 0.004 }), LAMP, { at: [0.042, 0.297, -0.235], rot: [0.9, 0.35, 0] }, true);

  // Shoulder drums
  const drum = (geometry: BufferGeometry, surface: Surface, x = 0): void => {
    b.add('drumL', geometry, surface, { at: [DRUM[0] + x, DRUM[1], DRUM[2]] }, 'drumR');
  };
  const across: Vec3 = [0, 0, -Math.PI / 2];
  b.add('drumL', cylinder(0.205, 0.205, 0.17, 18), S.gunmetal, { at: DRUM, rot: across }, 'drumR');
  const SEGMENTS = 6;
  for (let i = 0; i < SEGMENTS; i++) {
    const a = HATCH_END + 0.09 + (i / SEGMENTS) * (TURN - HATCH_END + HATCH - 0.09);
    drum(sector(0.18, 0.24, 0.16, a, a + (TURN - HATCH_END + HATCH - 0.09) / SEGMENTS - 0.09, 0.01), i > 3 ? S.armor : SLATE);
  }
  // Missile tubes behind a hatch that points up and ahead
  b.add('lidL', sector(0.215, 0.243, 0.16, HATCH, HATCH_END, 0.008), S.armor, { at: DRUM }, 'lidR');
  b.add('lidL', sector(0.243, 0.25, 0.05, HATCH + 0.16, HATCH_END - 0.16, 0.003), PLATE, { at: DRUM }, 'lidR');
  const aim = (HATCH + HATCH_END) / 2;
  for (const side of [-0.036, 0.036]) {
    for (const [spread, tip] of [[-0.17, 0.2], [0.17, 0.2]] as const) {
      const a = aim + spread;
      b.add('drumL', lathe([[0.031, -0.06], [0.031, 0.02], [0.024, 0.02], [0.024, -0.03]], 9, true), S.steel, { at: [DRUM[0] + side, DRUM[1] + Math.cos(a) * 0.19, DRUM[2] + Math.sin(a) * 0.19], rot: [a, 0, 0] }, 'drumR');
      b.add('drumL', lathe([[0.02, -0.03], [0.02, 0], [0, 0.026]], 8), S.lightRed, { at: [DRUM[0] + side, DRUM[1] + Math.cos(a) * tip * 0.93, DRUM[2] + Math.sin(a) * tip * 0.93], rot: [a, 0, 0] }, 'drumR');
    }
  }
  b.add('drumL', lathe([[0.215, 0.07], [0.215, 0.105], [0.19, 0.13], [0.15, 0.13], [0.13, 0.11], [0.13, 0.08]], 22, true), PLATE, { at: DRUM, rot: across }, 'drumR');
  b.add('drumL', cylinder(0.135, 0.135, 0.19, 16), S.frame, { at: DRUM, rot: across }, 'drumR');
  b.add('drumL', lathe([[0.1, 0.095], [0.085, 0.108], [0, 0.108]], 18, true), SLATE, { at: DRUM, rot: across }, 'drumR');
  drum(merge([[block(0.012, 0.075, 0.026, { bevel: 0.004 }), {}]]), S.frame, 0.109);
  drum(merge([-1, 1].map((s) => [block(0.014, 0.026, 0.045, { bevel: 0.004 }), { at: [0, s * 0.113, 0] }] as const)), S.lightRed, 0.095);
  drum(merge([0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * TURN + 0.4;
    return [cylinder(0.008, 0.009, 0.01, 6, 0), { at: [0, Math.cos(a) * 0.17, Math.sin(a) * 0.17], rot: across }] as const;
  })), S.steel, 0.132);

  // Warning bars on the uppermost segment
  drum(merge([-0.05, -0.02, 0.01].map((z) => [block(0.05, 0.008, 0.014, { bevel: 0.002 }), { at: [0, 0.241, z - 0.01], rot: [-0.05, 0.5, 0] }] as const)), S.hazard, -0.045);

  // Landing blades under the drums
  const blade = (outline: ReadonlyArray<readonly [number, number]>, width: number, surface: Surface, x: number): void => {
    b.add('finL', profile(outline, width, { bevel: 0.01 }), surface, { at: [x, 0, 0] }, 'finR');
  };
  b.add('finL', cylinder(0.05, 0.05, 0.13, 12), S.steel, { at: [0.48, -0.18, -0.2], rot: across }, 'finR');
  blade([[-0.02, -0.12], [-0.05, -0.26], [-0.2, -0.48], [-0.33, -0.51], [-0.34, -0.43], [-0.27, -0.27], [-0.36, -0.17], [-0.34, -0.1]], 0.05, SLATE, 0.48);
  blade([[-0.09, -0.25], [-0.21, -0.43], [-0.3, -0.46], [-0.26, -0.32], [-0.2, -0.25]], 0.03, S.armor, 0.508);
  blade([[-0.17, -0.14], [-0.2, -0.22], [-0.27, -0.23], [-0.33, -0.17], [-0.32, -0.13]], 0.03, PLATE, 0.508);
  b.add('finL', cylinder(0.03, 0.036, 0.05, 10), S.steel, { at: [JET[0], JET[1] + 0.01, JET[2]] }, 'finR');
  b.add('jetL', cylinder(0.024, 0.024, 0.008, 10, 0), EMBER, { at: [JET[0], JET[1] - 0.016, JET[2]] }, 'jetR');
  b.add('jetL', lathe([[0, -0.2], [0.01, -0.15], [0.022, -0.07], [0.018, 0]], 8), tint(S.lightWarm, 0xff8a3a, { glow: 2 }), { at: [JET[0], JET[1] - 0.018, JET[2]] }, 'jetR');

  // Horseshoe thrusters, open aft
  const engine = (geometry: BufferGeometry, surface: Surface, at: Vec3, rot?: Vec3): void => {
    b.add('engL', geometry, surface, { at: [ENGINE[0] + at[0], ENGINE[1] + at[1], ENGINE[2] + at[2]], rot }, 'engR');
  };
  const horseshoe = (w: number, front: number, aft: number, slot: number, depth: number): Array<[number, number]> => [
    [-w, front + 0.09], [-w + 0.08, front], [w - 0.08, front], [w, front + 0.09], [w, aft], [slot, aft],
    [slot, depth + 0.04], [slot - 0.03, depth], [-slot + 0.03, depth], [-slot, depth + 0.04], [-slot, aft], [-w, aft],
  ];
  // Hinge on the shoulder beam
  engine(cylinder(0.078, 0.078, 0.13, 14), SLATE, [-0.06, 0, 0.015], [0, 0, Math.PI / 2]);
  engine(cylinder(0.084, 0.084, 0.03, 16), PLATE, [-0.06, 0, 0.015], [0, 0, Math.PI / 2]);
  engine(block(0.2, 0.15, 0.1, { bevel: 0.024 }), SLATE, [0.03, 0, -0.03]);
  engine(slab(horseshoe(0.165, 0.02, 0.49, 0.072, 0.17), 0.25), INNER, [0, 0, 0]);
  engine(slab(horseshoe(0.185, 0, 0.52, 0.08, 0.18), 0.07, 0.014), SLATE, [0, 0.085, 0]);
  engine(slab(horseshoe(0.18, 0.01, 0.5, 0.08, 0.18), 0.05, 0.012), SLATE, [0, -0.095, 0]);
  engine(slab([[-0.155, 0.09], [-0.085, 0.02], [0.085, 0.02], [0.155, 0.09], [0.155, 0.14], [0.1, 0.165], [-0.1, 0.165], [-0.155, 0.14]], 0.03, 0.008), S.armor, [0, 0.122, 0]);
  for (const side of [1, -1]) {
    engine(slab([[0.098, 0.185], [0.165, 0.165], [0.165, 0.45], [0.14, 0.495], [0.098, 0.495]].map(([x, z]) => [x * side, z] as const), 0.03, 0.008), PLATE, [0, 0.122, 0]);
    // Flank plate, corner vent and hot strip on each prong
    engine(block(0.02, 0.1, 0.19, { bevel: 0.008 }), PLATE, [0.172 * side, -0.008, -0.22]);
    engine(block(0.014, 0.022, 0.13, { bevel: 0.004 }), S.lightRed, [0.17 * side, 0.022, -0.405]);
    engine(block(0.014, 0.022, 0.13, { bevel: 0.004 }), S.lightRed, [0.17 * side, -0.03, -0.405]);
    engine(block(0.074, 0.05, 0.014, { bevel: 0.003 }), { ...S.hazard, pattern: Pattern.Hazard }, [0.137 * side, 0.0, -0.05], [0, side * 0.79, 0]);
    engine(louvres(0.045, 0.1, 5, 0.014), S.frame, [0.131 * side, 0.142, -0.4]);
  }
  engine(block(0.14, 0.17, 0.05, { bevel: 0.01 }), S.steel, [0, 0, -0.19]);
  engine(merge([-0.045, 0.045].map((y) => [block(0.1, 0.06, 0.02, { bevel: 0.006 }), { at: [0, y, 0] }] as const)), EMBER, [0, 0, -0.218]);
  // Lower booster, canted down
  const booster: Vec3 = [0.12, 0, 0];
  engine(hull([
    { z: 0.04, w: 0.09, top: 0.0, bot: -0.12 }, { z: -0.12, w: 0.13, top: 0.03, bot: -0.17 }, { z: -0.3, w: 0.11, top: 0.02, bot: -0.15 },
  ], 0.012), SLATE, [0, -0.15, 0.02], booster);
  engine(block(0.17, 0.03, 0.15, { bevel: 0.01, taper: [0.8, 0.8] }), S.armor, [0, -0.315, -0.09], [Math.PI + 0.12, 0, 0]);
  engine(block(0.17, 0.12, 0.03, { bevel: 0.01 }), S.frame, [0, -0.175, -0.285], booster);
  engine(merge([-0.045, 0, 0.045].map((x) => [block(0.032, 0.085, 0.02, { bevel: 0.006 }), { at: [x, 0, 0] }] as const)), EMBER, [0, -0.175, -0.298], booster);
  // Exhaust: white at the nozzle, cooling along the tongue
  const flame: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.038, 0.044, 0xffd9a0, 2.6], [0.044, 0.041, 0xffb866, 2.4], [0.041, 0.034, 0xff9440, 2.1], [0.034, 0.024, 0xff7024, 1.8], [0.024, 0.013, 0xf0501a, 1.5], [0.013, 0, 0xd83c14, 1.3],
  ];
  flame.forEach(([r0, r1, color, glow], i) => {
    b.add('fireL', lathe([[r1, -0.058 * (i + 1)], [r0, -0.058 * i]], 9), { color, glow, metal: 0, rough: 1 }, { at: [ENGINE[0], ENGINE[1], -0.64], rot: AFT, scale: [1, 1, 1.7] }, 'fireR');
  });

  // Twin-rail cannon
  const [, FY, FZ] = ARM_FOOT;
  b.add('body', block(0.3, 0.06, 0.14, { bevel: 0.014 }), S.steel, { at: [0, -0.185, 0.02] });
  b.add('arm', cylinder(0.055, 0.055, 0.32, 12), S.steel, { at: [0, -0.17, 0.02], rot: across });
  b.add('arm', beam([0.125, -0.15, 0.02], [0.125, FY - 0.02, FZ], 0.06, 0.1, { bevel: 0.016 }), SLATE, {}, true);
  b.add('arm', beam([0.16, -0.24, 0.07], [0.16, FY + 0.09, FZ + 0.005], 0.02, 0.06, { bevel: 0.007 }), PLATE, {}, true);
  b.add('arm', rod([0.045, -0.19, 0.04], [0.045, -0.36, 0.1], 0.028), INNER, {}, true);
  b.add('arm', rod([0.045, -0.36, 0.1], [0.045, FY, FZ + 0.02], 0.015), S.steel, {}, true);
  // Yoke and power cell
  b.add('gun', cylinder(0.066, 0.066, 0.33, 14), S.steel, { at: ARM_FOOT, rot: across });
  b.add('gun', block(0.26, 0.1, 0.15, { bevel: 0.018 }), INNER, { at: [0, FY, FZ + 0.08] });
  b.add('gun', cylinder(0.042, 0.052, 0.14, 12), SLATE, { at: [0, FY, FZ + 0.2], rot: AFT });
  b.add('gun', merge([0, 1, 2].map((i) => [cylinder(0.055, 0.055, 0.014, 12, 0.003), { at: [0, 0, i * 0.035], rot: AFT }] as const)), S.brass, { at: [0, FY, FZ + 0.17] });
  b.add('gun', cylinder(0.03, 0.034, 0.03, 12), ARC, { at: [0, FY, FZ + 0.28], rot: AFT });
  const rail = (part: string, geometry: BufferGeometry, surface: Surface, y: number, z: number, x = 0): void => {
    b.add(part, geometry, surface, { at: [RAIL + x, FY + y, FZ + z] }, true);
  };
  rail('gun', block(0.11, 0.13, 0.66, { bevel: 0.02 }), SLATE, 0, 0.3);
  rail('gun', block(0.08, 0.024, 0.24, { bevel: 0.008 }), S.armor, 0.07, 0.15);
  rail('gun', block(0.08, 0.024, 0.2, { bevel: 0.008 }), PLATE, 0.07, 0.4);
  rail('gun', row(0.05, 0.01, 0.012, 5, 0.03), S.frame, 0.084, 0.4);
  rail('gun', block(0.02, 0.085, 0.24, { bevel: 0.008 }), S.armor, 0, 0.15, 0.056);
  rail('gun', block(0.02, 0.085, 0.18, { bevel: 0.008 }), PLATE, 0, 0.4, 0.056);
  rail('gun', block(0.014, 0.032, 0.06, { bevel: 0.004 }), S.frame, 0, 0.4, 0.064);
  rail('gun', block(0.126, 0.146, 0.035, { bevel: 0.012 }), S.gunmetal, 0, 0.62);
  // Sliding prongs
  rail('rails', block(0.075, 0.09, 0.76, { bevel: 0.014 }), INNER, 0, 0.92);
  rail('rails', block(0.052, 0.022, 0.42, { bevel: 0.007 }), PLATE, 0.046, 0.94);
  rail('rails', block(0.018, 0.055, 0.42, { bevel: 0.006 }), SLATE, 0, 0.94, 0.038);
  rail('rails', merge([0, 1, 2, 3, 4, 5, 6].map((i) => [block(0.014, 0.06, 0.028, { bevel: 0.004 }), { at: [0, 0, i * 0.06] }] as const)), S.brass, 0, 0.76, -0.037);
  rail('rails', block(0.1, 0.116, 0.16, { bevel: 0.02 }), SLATE, 0, 1.24);
  rail('charge', block(0.108, 0.124, 0.024, { bevel: 0.007 }), ARC, 0, 1.2);
  rail('charge', block(0.108, 0.124, 0.016, { bevel: 0.006 }), ARC, 0, 1.255);
  rail('charge', block(0.014, 0.032, 0.06, { bevel: 0.004 }), ARC, 0, 0.94, 0.045);
  rail('rails', block(0.076, 0.09, 0.09, { bevel: 0.02 }), S.gunmetal, 0, 1.35);
  b.add('arc', horn([[-RAIL + 0.03, FY, 1.36], [-0.1, FY + 0.015, 1.38], [-0.03, FY - 0.01, 1.35], [0.05, FY + 0.01, 1.375], [0.11, FY - 0.005, 1.35], [RAIL - 0.03, FY, 1.36]], 0.011, 0.011, 4, 9), ARC);

  b.add('strobe', sphere(0.014, 6), S.lightGreen, { at: [0, 0.37, -0.42] });

  return b.build({
    height: 0.5, radius: 0.75, hover: 2.7,
    muzzles: [
      { part: 'gun', at: [0, FY, FZ + 1.42] },
      { part: 'drumL', at: [DRUM[0], DRUM[1] + Math.cos(aim) * 0.27, DRUM[2] + Math.sin(aim) * 0.27] },
      { part: 'drumR', at: [-DRUM[0], DRUM[1] + Math.cos(aim) * 0.27, DRUM[2] + Math.sin(aim) * 0.27] },
    ],
    exhausts: [{ part: 'fireL', at: [0.35, 0.22, -0.9] }, { part: 'fireR', at: [-0.35, 0.22, -0.9] }],
  }, animateLiberator);
}
