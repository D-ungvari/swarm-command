import {
  block, clamp01, cylinder, horn, lerp, ModelBuilder, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Placement, type Surface, type Vec3,
} from '../../kit';
import {
  armSolver, barrel, beam, bolts, DARK, distance, fuse, HALF_PI, hull, legSolver, MECH, PALE, rod, solid, turned, wrap,
} from './parts';
import {
  bellows, boot, bootStep, canister, chance, chip, fist, goggle, hold, onLimb, pulse, shell, tube, type Gait, type TubeRing,
} from './suitKit';

const CYAN = tint(S.lightBlue, 0x38d8ff, { glow: 2.1 });
const CYAN_SOFT = tint(S.lightBlue, 0x46c8e8, { glow: 1.5 });
const MASK = tint(S.gunmetal, 0x4a515b, { metal: 0.6, rough: 0.4 });
/** Lighter than the other suits: thin limbs have to stand out from the ground. */
const SUIT = tint(S.rubber, 0x717c8b, { rough: 0.62, metal: 0.1 });
const SUIT_DARK = tint(S.rubber, 0x3f4854, { rough: 0.7 });
/** Light trim on shoulders, crest and bracers: the edges that carry the outline from above. */
const TRIM = tint(S.hull, 0xc6cdd4, { metal: 0.3, rough: 0.45, wear: 0.35 });

// Rest joints: [x (left side), y, z]
const HIP: Vec3 = [0.056, 0.5, 0];
const KNEE: Vec3 = [0.07, 0.285, 0.03];
const ANKLE: Vec3 = [0.08, 0.078, -0.022];
const SHOULDER: Vec3 = [0.13, 0.735, 0];
const ELBOW: Vec3 = [0.205, 0.588, -0.032];
const WRIST: Vec3 = [0.125, 0.56, 0.158];
/** Bore of the rifle at rest; the part turns about the pistol grip. */
const BORE: Vec3 = [-0.075, 0.7, 0];
const GRIP: Vec3 = [-0.075, 0.634, 0.097];
const THICK = 1.22;
const LONG = 0.82;
/** Wrists on the rifle, from the grip. */
const RIGHT_WRIST: Vec3 = [-0.022, 0.002, -0.036];
const LEFT_WRIST: Vec3 = [0.034, -0.008, 0.165];

const GAIT: Gait = { cycle: 1.56, stance: 0.33, lift: 0.075, split: 0.02, match: 0.04, push: 0.72, land: -0.16, ankle: ANKLE[1], tip: 0.103, heel: 0.062 };

/**
 * Slim infiltrator: tight muscled suit under a few curved plates, smooth helmet with big lit goggles, cloak generator
 * on the spine and a canister rifle as long as its body. The rest pose holds the rifle level at the shoulder.
 */
export function ghost(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.5, 0])
    .part('torso', [0, 0.55, 0], 'hips')
    .part('head', [0, 0.8, 0], 'torso')
    .part('rifle', GRIP, 'torso')
    .part('bolt', GRIP, 'rifle');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const m = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
    b.part(`arm${n}`, m(SHOULDER), 'torso')
      .part(`fore${n}`, m(ELBOW), `arm${n}`)
      .part(`thigh${n}`, m(HIP), 'hips')
      .part(`shin${n}`, m(KNEE), `thigh${n}`)
      .part(`foot${n}`, m(ANKLE), `shin${n}`);
  }

  // Body suit: ribcage tapering to a narrow waist
  const trunk = wrap([
    { at: 0.515, w: 0.075, d: 0.054, n: 2.2 }, { at: 0.575, w: 0.07, d: 0.052, z: 0.002, n: 2.2 }, { at: 0.64, w: 0.095, d: 0.068, z: 0.002, n: 2.3 },
    { at: 0.7, w: 0.114, d: 0.08, z: 0.002, n: 2.4 }, { at: 0.755, w: 0.108, d: 0.064, n: 2.3 }, { at: 0.81, w: 0.052, d: 0.044, z: 0.004, n: 2.1 },
  ]);
  b.add('torso', solid(trunk, 0.515, 0.81, 12, 6, 0.008), SUIT);
  b.add('torso', tube([[-0.01, 0.03, 0.03], [0.05, 0.036, 0.038], [0.1, 0.042, 0.044], [0.12, 0.03, 0.032]], 8), SUIT, onLimb([0.03, 0.788, -0.004], [0.14, 0.742, 0], 0), true);
  b.add('torso', shell([[0.58, 0.073, 0.054, 0.55], [0.65, 0.1, 0.071, 0.5]], { turn: HALF_PI, thickness: 0.008, bevel: 0, across: 4 }), SUIT_DARK, {}, true);
  const pelvis = wrap([{ at: 0.43, w: 0.05, d: 0.046, n: 2.4 }, { at: 0.465, w: 0.09, d: 0.06, n: 2.5 }, { at: 0.51, w: 0.086, d: 0.06, n: 2.4 }, { at: 0.55, w: 0.074, d: 0.053, n: 2.3 }]);
  b.add('hips', solid(pelvis, 0.43, 0.55, 10, 3, 0.008), SUIT_DARK);

  // Breastplates, ribbed belly guard, collar
  b.add('torso', shell([[0.655, 0.1, 0.082, 0.4], [0.69, 0.122, 0.098, 0.56], [0.735, 0.124, 0.092, 0.6], [0.762, 0.108, 0.07, 0.44]],
    { turn: 0.66, thickness: 0.018, bevel: 0.0065 }), S.armor, {}, true);
  b.add('torso', shell([[0.652, 0.1, 0.082, 0.1], [0.7, 0.116, 0.1, 0.09], [0.758, 0.1, 0.076, 0.13]], { thickness: 0.016, across: 2 }), DARK);
  b.add('torso', block(0.013, 0.05, 0.01, { bevel: 0.003 }), CYAN, { at: [0, 0.708, 0.1], rot: [0.06, 0, 0] });
  b.add('torso', fuse([0, 1, 2].map((i) => [shell([
    [0.555 + i * 0.03, 0.074 + i * 0.005, 0.06 + i * 0.005, 0.62], [0.578 + i * 0.03, 0.079 + i * 0.006, 0.066 + i * 0.006, 0.7],
  ], { thickness: 0.012, across: 4 })])), MASK);
  b.add('torso', shell([[0.765, 0.078, 0.07, 2.3], [0.79, 0.074, 0.07, 2.3], [0.822, 0.08, 0.078, 1.9]], { turn: Math.PI, thickness: 0.012, across: 10, inner: true }), TRIM);
  b.add('torso', tube([[-0.02, 0.05, 0.05], [0.03, 0.045, 0.045]], 9), SUIT_DARK, { at: [0, 0.8, 0.002] });

  // Cloak generator along the spine with two coolant flasks
  b.add('torso', hull([[0.02, -0.14], [-0.022, -0.125], [-0.044, -0.03], [-0.05, 0.05], [-0.03, 0.1], [0.02, 0.1]], 0.094, { bevel: 0.012, top: 1.35 }), S.hull, { at: [0, 0.675, -0.07] });
  b.add('torso', hull([[0.006, -0.1], [-0.014, -0.09], [-0.018, 0.045], [0.004, 0.07]], 0.052, { bevel: 0.006, top: 1.25 }), DARK, { at: [0, 0.675, -0.108], rot: [-0.09, 0, 0] });
  b.add('torso', fuse([0, 1, 2, 3].map((i) => [chip(0.034 + i * 0.004, 0.011, 0.014), { at: [0, 0.606 + i * 0.028, -0.119 - i * 0.0026] }])), CYAN);
  b.add('torso', canister(0.022, 0.17, 9), MASK, { at: [0.071, 0.685, -0.094], rot: [0.06, 0, -0.14] }, true);
  b.add('torso', fuse([-0.03, 0.036].map((y) => [cylinder(0.0235, 0.0235, 0.012, 9, 0), { at: [0, y, 0] }])), S.armorDark, { at: [0.071, 0.685, -0.094], rot: [0.06, 0, -0.14] }, true);
  b.add('torso', horn([[0.082, 0.765, -0.096], [0.09, 0.79, -0.06], [0.074, 0.788, 0.02], [0.05, 0.775, 0.062]], 0.0085, 0.0085, 6, 7), S.rubber, {}, true);
  b.add('torso', cylinder(0.012, 0.012, 0.018, 8).rotateX(HALF_PI), MECH, { at: [0.049, 0.774, 0.066] }, true);

  // Pauldrons: two stacked shells, a bright rim and a trim strip that show from above
  b.add('torso', shell([[-0.036, 0.064, 0.07, 1.25], [-0.004, 0.067, 0.075, 1.35], [0.03, 0.053, 0.063, 1.4], [0.05, 0.028, 0.036, 1.5], [0.055, 0.005, 0.008, 1.5]],
    { turn: HALF_PI, thickness: 0.014, bevel: 0.006, across: 8 }), S.armor, { at: [0.124, 0.75, 0], rot: [0, 0, -0.16] }, true);
  b.add('torso', shell([[-0.036, 0.067, 0.073, 1.26], [-0.02, 0.071, 0.078, 1.32]], { turn: HALF_PI, thickness: 0.006, bevel: 0, across: 8 }), TRIM, { at: [0.124, 0.75, 0], rot: [0, 0, -0.16] }, true);
  b.add('torso', shell([[-0.08, 0.055, 0.055, 0.75], [-0.055, 0.059, 0.064, 0.95], [-0.03, 0.056, 0.064, 1.05]],
    { turn: HALF_PI, thickness: 0.011, bevel: 0, across: 6 }), S.armorDark, { at: [0.128, 0.75, 0], rot: [0, 0, -0.1] }, true);
  b.add('torso', shell([[-0.012, 0.069, 0.077, 0.13], [0.03, 0.057, 0.068, 0.13], [0.052, 0.03, 0.04, 0.2]],
    { turn: HALF_PI, thickness: 0.008, bevel: 0.003, across: 2 }), TRIM, { at: [0.124, 0.75, 0], rot: [0, 0, -0.16] }, true);

  b.add('torso', shell([[0.625, 0.098, 0.07, 0.28], [0.67, 0.122, 0.084, 0.42], [0.72, 0.124, 0.082, 0.44], [0.748, 0.108, 0.07, 0.3]],
    { turn: Math.PI - 0.95, thickness: 0.014, across: 5 }), S.armor, {}, true);

  // Belt with pouches, holster on the left hip, target designator on the right
  b.add('hips', shell([[0.507, 0.088, 0.066, Math.PI], [0.533, 0.085, 0.064, Math.PI]], { thickness: 0.014, across: 14, bevel: 0 }), DARK);
  b.add('hips', block(0.036, 0.034, 0.014, { bevel: 0.006 }), PALE, { at: [0, 0.52, 0.068] });
  b.add('hips', fuse([0.62, 1.05, 2.25, 2.75].map((a) => [
    block(0.03, 0.042, 0.02, { bevel: 0.005, taper: [0.92, 0.8] }), { at: [Math.sin(a) * 0.088, 0.508, Math.cos(a) * 0.067], rot: [0, a, 0] },
  ])), MASK, {}, true);
  b.add('hips', shell([[0.415, 0.09, 0.066, 0.36], [0.46, 0.1, 0.074, 0.62], [0.503, 0.096, 0.07, 0.66]], { turn: HALF_PI, thickness: 0.013 }), S.armor, {}, true);
  b.add('hips', hull([[-0.022, -0.07], [0.012, -0.07], [0.026, 0.028], [-0.022, 0.028]], 0.04, { bevel: 0.006, top: 1.25 }), S.armorDark, { at: [0, 0.475, 0.055], rot: [0.12, 0, 0] });

  // Helmet: smooth shell, dark face, big goggles, breather
  const skull = wrap([
    { at: 0.8, w: 0.038, d: 0.044, z: 0.008, n: 2.2 }, { at: 0.832, w: 0.052, d: 0.064, z: 0.002, n: 2.3 }, { at: 0.868, w: 0.0605, d: 0.083, z: -0.009, n: 2.2 },
    { at: 0.9, w: 0.058, d: 0.082, z: -0.013, n: 2.2 }, { at: 0.926, w: 0.043, d: 0.064, z: -0.014, n: 2.1 }, { at: 0.94, w: 0.013, d: 0.022, z: -0.016, n: 2 },
  ]);
  b.add('head', solid(skull, 0.8, 0.858, 10, 3, 0.004), SUIT_DARK);
  b.add('head', solid(skull, 0.852, 0.94, 16, 5, 0.004), S.armor);
  b.add('head', shell([[0.85, 0.059, 0.078, 1.1], [0.888, 0.062, 0.079, 1.1]], { thickness: 0.01, bevel: 0, across: 8 }), MASK, { at: [0, 0, -0.004] });
  b.add('head', hull([[-0.1, -0.034], [-0.034, 0.016], [0.028, 0.019], [0.07, -0.014], [0.062, -0.024], [0.026, 0.004], [-0.03, 0.002], [-0.094, -0.042]], 0.022, { bevel: 0.004, front: 0.7 }), TRIM, { at: [0, 0.932, -0.006] });
  b.add('head', shell([[0.883, 0.063, 0.084, 1.15], [0.898, 0.063, 0.086, 0.95], [0.912, 0.057, 0.075, 0.7]], { thickness: 0.012, bevel: 0.005, across: 8 }), S.armor);
  const [housing, lens] = goggle(0.025, 0.036, 11);
  b.add('head', housing, DARK, { at: [0.0295, 0.873, 0.056], rot: [-0.06, 0.3, 0] }, true);
  b.add('head', lens, CYAN, { at: [0.0295, 0.873, 0.056], rot: [-0.06, 0.3, 0] }, true);
  b.add('head', block(0.02, 0.016, 0.02, { bevel: 0.004 }), MECH, { at: [0, 0.874, 0.073] });
  b.add('head', hull([[-0.03, -0.022], [0.02, -0.026], [0.034, -0.008], [0.022, 0.016], [-0.03, 0.018]], 0.042, { bevel: 0.007, top: 0.8 }), S.hull, { at: [0, 0.836, 0.07] });
  b.add('head', fuse([0, 1, 2].map((i) => [chip(0.022, 0.0045, 0.008), { at: [0, 0.827 + i * 0.0085, 0.104 - i * 0.002] }])), S.rubber);
  b.add('head', cylinder(0.013, 0.0145, 0.026, 8, 0).rotateX(HALF_PI), DARK, { at: [0.027, 0.829, 0.08], rot: [0.1, 0.5, 0] }, true);
  b.add('head', horn([[0.034, 0.826, 0.082], [0.058, 0.822, 0.05], [0.058, 0.828, 0.0], [0.04, 0.835, -0.06]], 0.0065, 0.0065, 5, 7), S.rubber, {}, true);
  b.add('head', cylinder(0.021, 0.024, 0.016, 9, 0).rotateZ(-HALF_PI), DARK, { at: [0.061, 0.873, 0.0] }, true);
  b.add('head', cylinder(0.011, 0.011, 0.008, 8, 0).rotateZ(-HALF_PI), CYAN_SOFT, { at: [0.071, 0.873, 0.0] }, true);
  // The goggle band carries on around the temples as a line of light, so the eyes show from behind and above too
  b.add('head', shell([[0.8845, 0.0655, 0.089, 0.6], [0.8935, 0.0645, 0.088, 0.6]], { turn: HALF_PI + 0.38, thickness: 0.006, bevel: 0, across: 6 }), CYAN, { at: [0, 0, -0.012] }, true);
  // Cheek guards run from the ears down to the breather
  b.add('head', shell([[0.822, 0.05, 0.072, 0.3], [0.843, 0.06, 0.08, 0.42], [0.862, 0.064, 0.08, 0.34]], { turn: 0.98, thickness: 0.011, bevel: 0.0035, across: 4 }), S.armor, {}, true);
  // Rangefinder and aerial on the right temple
  b.add('head', turned([[0, 0], [0.011, 0], [0.011, 0.04], [0.0135, 0.044], [0.0135, 0.056], [0, 0.056]], 8), MECH, { at: [-0.071, 0.898, 0.012] });
  b.add('head', cylinder(0.009, 0.009, 0.003, 8, 0).rotateX(HALF_PI), tint(S.lightRed, 0xff3a2a, { glow: 2 }), { at: [-0.071, 0.898, 0.069] });
  b.add('head', rod([-0.074, 0.895, -0.004], [-0.086, 0.985, -0.045], 0.0035, 5, 0.002), DARK);
  b.add('head', block(0.03, 0.01, 0.01, { bevel: 0.003 }), CYAN_SOFT, { at: [0, 0.866, -0.099] });

  addRifle(b);

  addArms(b);

  // Legs
  const quads = (a: number, row: number): number => 1 + (row > 0 && row < 5 ? 0.05 * Math.cos(a * 4 + 0.4) : 0);
  b.add('thighL', tube([[-0.01, 0.03, 0.032], [0.03, 0.034, 0.037, 0.004], [0.08, 0.043, 0.046, 0.004], [0.135, 0.051, 0.053, 0.002], [0.18, 0.053, 0.056], [0.215, 0.047, 0.052], [0.235, 0.03, 0.035]], 14, quads), SUIT, onLimb(KNEE, HIP, 0), 'thighR');
  b.add('shinL', tube([[-0.01, 0.024, 0.026], [0.04, 0.026, 0.029, -0.003], [0.085, 0.032, 0.037, -0.009], [0.13, 0.035, 0.041, -0.012], [0.17, 0.031, 0.035, -0.006], [0.215, 0.03, 0.032]], 12), SUIT, onLimb(ANKLE, KNEE, 0), 'shinR');
  b.add('thighL', shell([[-0.064, 0.042, 0.046, 0.55], [-0.045, 0.048, 0.053, 0.85], [0.03, 0.054, 0.06, 0.95], [0.062, 0.05, 0.057, 0.5]],
    { turn: 0.35, thickness: 0.014, across: 7 }), S.armor, onLimb(KNEE, HIP, 0.5), 'thighR');
  b.add('thighL', shell([[-0.007, 0.05, 0.052, Math.PI], [0.007, 0.051, 0.053, Math.PI]], { thickness: 0.008, across: 12, bevel: 0 }), S.rubber, onLimb(KNEE, HIP, 0.7), 'thighR');
  b.add('thighL', shell([[-0.05, 0.043, 0.047, 0.4], [-0.02, 0.05, 0.054, 0.6], [0.045, 0.056, 0.061, 0.5]], { turn: Math.PI - 0.35, thickness: 0.011, across: 4 }), S.armorDark, onLimb(KNEE, HIP, 0.5), 'thighR');
  // Sidearm in a thigh holster on the left, two spare canisters on the right
  b.add('thighL', hull([[-0.028, -0.05], [0.0, -0.055], [0.024, 0.02], [0.02, 0.035], [-0.034, 0.03]], 0.028, { bevel: 0.006 }), DARK, { at: [0.122, 0.415, 0.002], rot: [-0.1, 0, 0.06] });
  b.add('thighL', hull([[-0.034, 0], [-0.012, 0.004], [-0.016, 0.034], [-0.04, 0.03]], 0.018, { bevel: 0.004 }), MECH, { at: [0.122, 0.442, 0.002], rot: [-0.1, 0, 0.06] });
  b.add('thighR', fuse([-0.018, 0.018].map((z) => [canister(0.0145, 0.066, 7), { at: [-0.118, 0.42, z] }])), PALE);
  b.add('thighR', block(0.012, 0.026, 0.07, { bevel: 0.003 }), DARK, { at: [-0.112, 0.418, 0] });
  // Knee cup, greave, calf plate, boots
  b.add('shinL', shell([[-0.034, 0.03, 0.034, 0.6], [-0.012, 0.038, 0.045, 1.05], [0.014, 0.038, 0.046, 1.05], [0.036, 0.028, 0.034, 0.6]], { thickness: 0.013 }), S.hull, { at: [KNEE[0], KNEE[1] - 0.002, KNEE[2] - 0.002] }, 'shinR');
  b.add('shinL', shell([[-0.074, 0.03, 0.034, 0.7], [-0.052, 0.034, 0.038, 1.0], [0.03, 0.04, 0.046, 1.15], [0.05, 0.038, 0.044, 0.75]], { thickness: 0.013 }), S.armor, onLimb(ANKLE, KNEE, 0.52), 'shinR');
  b.add('shinL', shell([[-0.06, 0.03, 0.037, 0.5], [-0.02, 0.037, 0.049, 0.75], [0.03, 0.041, 0.055, 0.85], [0.055, 0.038, 0.046, 0.5]], { turn: Math.PI, thickness: 0.011, across: 5 }), S.armor, onLimb(ANKLE, KNEE, 0.6), 'shinR');
  b.add('shinL', bellows(0.034, 0.034, 2, 9), SUIT_DARK, onLimb(ANKLE, KNEE, 0.1), 'shinR');
  const [upper, sole, cap] = boot(0.068, 0.172, ANKLE[1]);
  b.add('footL', upper, SUIT_DARK, { at: ANKLE, rot: [0, 0.1, 0] }, 'footR');
  b.add('footL', sole, DARK, { at: ANKLE, rot: [0, 0.1, 0] }, 'footR');
  b.add('footL', cap, MASK, { at: ANKLE, rot: [0, 0.1, 0] }, 'footR');

  const legL = legSolver('thighL', 'shinL', 'footL', [HIP[1], HIP[2]], [KNEE[1], KNEE[2]], [ANKLE[1], ANKLE[2]]);
  const legR = legSolver('thighR', 'shinR', 'footR', [HIP[1], HIP[2]], [KNEE[1], KNEE[2]], [ANKLE[1], ANKLE[2]]);

  const mirror = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
  const armL = armSolver('armL', 'foreL', SHOULDER, ELBOW, WRIST);
  const armR = armSolver('armR', 'foreR', mirror(SHOULDER), mirror(ELBOW), mirror(WRIST));

  return b.build({ height: 0.98, radius: 0.34, muzzles: [{ part: 'rifle', at: [BORE[0], BORE[1] + 0.003, 0.996 * LONG] }] }, (p, s) => {
    const run = smooth(s.move / 0.35);
    const still = 1 - run;
    // Steady aim: down on one knee, rifle up, whether or not it has begun to fire
    const kneel = smooth(s.alt) * still;
    const step = (s.stride / GAIT.cycle + s.seed) * 2;
    const wave = step * Math.PI;

    // One habit at a time while waiting: sweep the ground through the scope, listen to the helmet, look over a shoulder
    let scan = 0;
    let sweep = 0;
    let call = 0;
    let look = 0;
    const free = still * (1 - smooth(s.combat)) * (1 - kneel);
    if (free > 0.01) {
      const slot = s.time / 5.4 + s.seed * 13;
      const n = Math.floor(slot);
      const u = slot - n;
      const pick = chance(n, s.seed);
      if (pick < 0.4) { scan = hold(u, 0.13) * free; sweep = Math.sin((u - 0.13) * TAU * 1.05) * 0.5 * scan; }
      else if (pick < 0.68) call = hold(u, 0.12) * free;
      else look = Math.sin(u * TAU) * hold(u, 0.12) * free;
    }
    const ready = Math.max(smooth(s.combat) * still, kneel, scan);
    const planted = Math.max(smooth(s.combat) * still, kneel);
    const relaxed = still * (1 - ready);
    const breath = Math.sin(s.time * 1.5 + s.seed * 9) * still * (1 - planted * 0.7);

    // One heavy shot: a hard shove, a slow climb, then the muzzle sinks back onto the target while the breech cycles
    const t = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
    const settle = t < 0 ? smooth(1 + t / 0.11) * s.combat : 0;
    const shove = pulse(t, 0.025, 0.34);
    const climb = pulse(t, 0.075, 0.72) - pulse(t - 0.5, 0.12, 0.3) * 0.1;
    const breech = smooth((t - 0.16) / 0.1) * smooth((0.5 - t) / 0.16);

    // Runs low and level: almost no bounce, only the hips roll
    const bob = Math.cos(wave * 2 - 0.9) * 0.009;
    const hipY = lerp(-0.014, -0.088 + bob, run) - 0.05 * planted * (1 - kneel) - 0.187 * kneel - 0.02 * call + breath * 0.002 - shove * 0.008;
    const hipX = 0.012 * Math.sin(s.time * 0.4 + s.seed * 30) * relaxed + 0.012 * relaxed;
    p.hips.x = hipX;
    p.hips.y = hipY;
    p.hips.z = -shove * 0.022 + 0.012 * planted;
    p.hips.ry = -Math.cos(wave) * 0.12 * run - 0.2 * planted;
    p.thighL.ry = p.thighR.ry = -p.hips.ry;
    const spread = 0.06 * planted + 0.02 * relaxed;
    p.thighL.rz = spread - hipX * 2.4;
    p.thighR.rz = -spread - hipX * 2.4;
    const shuffle = still * clamp01(Math.abs(s.turn) / 2.5) * (1 - kneel);
    const twist = Math.sin(p.hips.ry) * HIP[0];
    const front = lerp(0.13 * planted + 0.02 * relaxed, 0.165, kneel);
    const rear = lerp(-0.14 * planted - 0.025 * relaxed, -0.245, kneel);
    bootStep(legL, p, p.thighL, p.shinL, p.footL, GAIT, s.stride, s.seed, run, shuffle, hipY, front + twist - p.hips.z, 0.12 * still);
    bootStep(legR, p, p.thighR, p.shinR, p.footR, GAIT, s.stride, s.seed + 0.5, run, shuffle, hipY, rear - twist - p.hips.z, -0.3 * still * (1 - kneel), 1.15 * kneel);

    // Side-on behind the rifle, everything else follows the muzzle
    const blade = 0.44 * ready;
    p.torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat - blade - p.hips.ry + Math.cos(wave) * 0.1 * run + sweep + look * 0.2 - shove * 0.07 + 0.1 * call;
    p.torso.rx = 0.03 + 0.42 * run + 0.13 * ready - 0.05 * kneel + breath * 0.012 + settle * 0.03 - shove * 0.1 - climb * 0.05;
    p.torso.rz = -s.turn * 0.02 + Math.sin(wave) * 0.03 * run - 0.05 * call;
    p.head.rx = -0.38 * run - 0.05 * ready + 0.05 * relaxed + 0.1 * call + settle * 0.03 + climb * 0.04;
    p.head.ry = blade * 0.92 - (p.torso.ry + p.hips.ry) * run * 0.6 + look * 0.85 + 0.3 * call * Math.sin(s.time * 1.3) - s.turn * 0.04;
    p.head.rz = 0.2 * ready - 0.16 * call + shove * 0.05;
    p.head.x = -0.02 * ready;
    p.head.z = 0.012 * ready + 0.014 * run;

    // Rifle: low ready across the thighs, tucked against the chest on the run, stock in the shoulder to aim
    const g = p.rifle;
    g.ry = lerp(lerp(0.5 - 0.15 * call, 0.98, run), blade, ready);
    g.rx = lerp(lerp(0.44 + breath * 0.012 + 0.2 * call, 0.12 + bob * 2, run), -p.torso.rx - 0.004, ready) + settle * 0.02 - climb * 0.19;
    g.rz = lerp(-0.12 * still - 0.3 * run, 0, ready);
    g.x = lerp(lerp(-0.005, -0.03, run), -0.022, ready);
    g.y = lerp(lerp(-0.045, 0, run), 0.056, ready) + breath * 0.003 + climb * 0.012;
    g.z = lerp(lerp(0.02, 0.05, run), 0.03, ready) - shove * 0.075;
    p.bolt.z = -breech * 0.05;

    const fall = s.death > 0 ? die(p, s) : 0;
    const cy = Math.cos(g.ry);
    const sy = Math.sin(g.ry);
    const cx = Math.cos(g.rx);
    const sx = Math.sin(g.rx);
    carry(RIGHT_WRIST, g, cy, sy, cx, sx);
    armR(p, hand, -0.6, -0.9, -0.35);
    carry(LEFT_WRIST, g, cy, sy, cx, sx);
    if (fall > 0) {
      hand[0] = lerp(hand[0], 0.36, fall);
      hand[1] = lerp(hand[1], 0.86, fall);
      hand[2] = lerp(hand[2], p.hips.rx > 0.2 ? 0.08 : -0.04, fall);
      armL(p, hand, 0.8, -0.5, -0.2);
    } else {
      hand[0] = lerp(hand[0], 0.1, call);
      hand[1] = lerp(hand[1], 0.835, call);
      hand[2] = lerp(hand[2], 0.05, call);
      armL(p, hand, 0.8, lerp(-0.8, -0.35, call), lerp(0.05, 0.4, call));
    }
  });
}

const hand = new Float64Array(3);

/** Where a point of the rifle, given from its grip, is now in the space of the chest. */
function carry(o: Vec3, g: PartPose, cy: number, sy: number, cx: number, sx: number): void {
  const y = o[1] * cx - o[2] * sx;
  const z = o[1] * sx + o[2] * cx;
  hand[0] = GRIP[0] + g.x + o[0] * cy + z * sy;
  hand[1] = GRIP[1] + g.y + y;
  hand[2] = GRIP[2] + g.z - o[0] * sy + z * cy;
}

/** Thrown back off the feet, or sinks to the knees and folds over the rifle. Returns the progress of the fall. */
function die(p: Record<string, PartPose>, s: AnimState): number {
  const { hips, torso, head, thighL, thighR, shinL, shinR, footL, footR, rifle: g } = p;
  hips.x = hips.z = 0;
  hips.ry = 0;
  thighL.ry = thighR.ry = 0;
  thighL.rz = 0.08;
  thighR.rz = -0.14;
  footL.ry = footR.ry = footL.rz = footR.rz = 0;
  head.x = head.z = 0;
  g.rz = 0;
  if ((s.seed * 7.31) % 1 < 0.5) {
    const fall = clamp01(s.death * 2.1);
    const t = fall * fall;
    const slam = pulse(s.death * 2.1 - 1, 0.08, 0.4);
    hips.rx = -1.5 * t;
    hips.y = -0.4 * t + slam * 0.025;
    hips.rz = 0.12 * t;
    torso.rx = 0.3 * fall * (1 - t) - 0.03 * t;
    torso.ry = 0.25 * t;
    torso.rz = 0;
    head.rx = 0.25 * fall * (1 - t) - 0.2 * t + slam * 0.2;
    head.ry = 0.5 * t;
    head.rz = 0;
    thighL.rx = -0.85 * fall;
    shinL.rx = 1.3 * fall;
    thighR.rx = -0.1 * fall;
    shinR.rx = 0.22 * fall;
    footL.rx = 0.3 * fall;
    footR.rx = 0.4 * fall;
    g.ry = lerp(0.5, 1.66, fall);
    g.rx = lerp(0.44, 0.05, fall);
    g.y = lerp(-0.04, 0.0, fall);
    g.z = 0.04;
    return t;
  }
  const knees = smooth(s.death * 3.2);
  const over = clamp01((s.death - 0.3) * 2.6) ** 2;
  const slam = pulse(s.death * 2.6 - 1.78, 0.1, 0.4);
  hips.rx = 1.45 * over;
  hips.y = lerp(-0.2 * knees, -0.4, over) + slam * 0.02;
  hips.z = 0.1 * over;
  thighL.rx = lerp(-0.4 * knees, 0, over);
  thighR.rx = lerp(-0.6 * knees, -0.22, over);
  shinL.rx = lerp(1.9 * knees, 0.08, over);
  shinR.rx = lerp(2.0 * knees, 0.42, over);
  footL.rx = lerp(0.5 * knees, 0.9, over);
  footR.rx = lerp(0.5 * knees, 0.8, over);
  torso.rx = 0.4 * knees * (1 - over) - 0.05 * over;
  torso.ry = 0.2 * knees;
  torso.rz = 0;
  head.rx = 0.5 * knees * (1 - over) - 0.3 * over + slam * 0.2;
  head.ry = -0.6 * over;
  head.rz = 0;
  g.ry = lerp(0.5, 1.3, over);
  g.rx = lerp(0.44 - 0.6 * knees, 0.1, over);
  g.x = 0;
  g.y = lerp(-0.05, 0.1, over);
  g.z = 0.05;
  return over;
}

/** Suited arms with ribbed elbows, bracers and gloves; the left glove cradles the fore-end from below. */
function addArms(b: ModelBuilder): void {
  const upperLength = distance(ELBOW, SHOULDER);
  const reach = distance(ELBOW, WRIST);
  const scaled = (rings: readonly TubeRing[], length: number): TubeRing[] => rings.map(([y, x, z, dz]) => [y * length, x, z, dz] as const);
  b.add('armL', tube(scaled([[-0.05, 0.026, 0.026], [0.2, 0.031, 0.032], [0.45, 0.036, 0.039, 0.003], [0.68, 0.034, 0.036], [0.9, 0.04, 0.042], [1.12, 0.03, 0.03]], upperLength), 10), SUIT, onLimb(ELBOW, SHOULDER, 0), 'armR');
  b.add('foreL', tube(scaled([[0, 0.022, 0.022], [0.38, 0.03, 0.031], [0.72, 0.034, 0.036], [1.04, 0.026, 0.027]], reach), 10), SUIT, onLimb(WRIST, ELBOW, 0), 'foreR');
  b.add('armL', bellows(0.031, 0.04, 2, 9), SUIT_DARK, onLimb(ELBOW, SHOULDER, 0.04), 'armR');
  b.add('foreL', shell([[-0.03, 0.032, 0.032, 0.9], [0, 0.036, 0.038, 1.2], [0.022, 0.032, 0.034, 0.8]], { turn: Math.PI, thickness: 0.01 }), S.hull, onLimb(ELBOW, SHOULDER, 0.04), 'foreR');
  b.add('foreL', shell([[-0.07, 0.029, 0.029, 1.35], [-0.05, 0.033, 0.033, 1.6], [0.03, 0.042, 0.041, 1.7], [0.062, 0.039, 0.038, 1.1]], { turn: Math.PI, thickness: 0.012, across: 8 }), S.hull, onLimb(WRIST, ELBOW, 0.48), 'foreR');
  b.add('foreL', shell([[-0.045, 0.036, 0.036, 0.32], [0.03, 0.047, 0.046, 0.45]], { turn: Math.PI, thickness: 0.01, across: 3 }), S.armor, onLimb(WRIST, ELBOW, 0.48), 'foreR');
  b.add('foreL', bellows(0.029, 0.026, 2, 9), DARK, onLimb(WRIST, ELBOW, 0.04), 'foreR');
  const palm: Vec3 = [WRIST[0] - 0.016, WRIST[1] - 0.004, WRIST[2] + 0.036];
  b.add('foreR', fist(1.12), SUIT_DARK, { at: [-palm[0], palm[1], palm[2]], rot: [0.1, 0.4, 0], scale: [-1, 1, 1] });
  b.add('foreL', fist(1.18), SUIT_DARK, { at: palm, rot: [0.1, -0.5, -HALF_PI] });
}

/** Canister rifle: skeleton stock, deep receiver fed by a lit canister, long shrouded barrel, big scope. */
function addRifle(b: ModelBuilder): void {
  const at = (y: number, z: number): { at: Vec3 } => ({ at: [0, y, z] });
  /** Shapes are placed around the bore and then thickened together. */
  const add = (geometry: ReturnType<typeof block>, surface: Surface, placement: Placement = {}, part = 'rifle'): void => {
    b.add(part, fuse([[geometry, placement]]), surface, { at: BORE, scale: [THICK, THICK, LONG] });
  };
  // Stock: butt plate, cheek rest and an open strut below
  add(hull([[-0.012, -0.055], [0.01, -0.055], [0.014, 0.024], [-0.008, 0.03]], 0.034, { bevel: 0.006 }), S.rubber, at(0, -0.062));
  add(hull([[-0.055, -0.004], [0.07, -0.012], [0.07, 0.022], [-0.04, 0.03], [-0.055, 0.022]], 0.03, { bevel: 0.006 }), S.armorDark, at(0, 0));
  add(beam([0, -0.046, -0.054], [0, -0.02, 0.07], 0.018, 0.014, { bevel: 0.003 }), MECH);
  // Receiver and grips
  add(hull([[-0.06, -0.026], [0.05, -0.034], [0.15, -0.03], [0.17, -0.012], [0.17, 0.02], [0.12, 0.032], [-0.045, 0.032], [-0.06, 0.018]], 0.046, { bevel: 0.008 }), DARK, at(0, 0.12));
  add(hull([[-0.045, -0.014], [0.03, -0.016], [0.045, 0.0], [0.03, 0.018], [-0.045, 0.018]], 0.054, { bevel: 0.005 }), S.armor, at(0.006, 0.12));
  add(hull([[-0.012, 0], [0.018, 0], [0.006, -0.062], [-0.028, -0.058]], 0.024, { bevel: 0.005 }), DARK, at(-0.026, 0.118));
  add(fuse([[chip(0.008, 0.005, 0.044), { at: [0, -0.052, 0.155] }], [chip(0.008, 0.026, 0.005), { at: [0, -0.04, 0.176] }]]), MECH, at(0, 0));
  // Breech block with its handle: slides back after every shot
  add(block(0.052, 0.014, 0.05, { bevel: 0.003 }), S.brass, at(0.014, 0.17), 'bolt');
  add(rod([-0.024, 0.014, 0.178], [-0.05, 0.006, 0.174], 0.0055, 6), MECH, {}, 'bolt');
  // The canister sits across the breech, glowing through its window
  add(canister(0.027, 0.088, 9), PALE, { ...at(-0.052, 0.222), rot: [0.16, 0, 0] });
  add(cylinder(0.0245, 0.0245, 0.026, 9, 0), CYAN, { ...at(-0.056, 0.222), rot: [0.16, 0, 0] });
  // Shroud: slab sides, open cooling slots, rail on top
  add(hull([[0, -0.026], [0.2, -0.022], [0.245, -0.01], [0.245, 0.012], [0.21, 0.025], [0, 0.028]], 0.044, { bevel: 0.009 }), S.hull, at(0.002, 0.285));
  add(fuse([0, 1, 2, 3, 4].map((i) => [chip(0.048, 0.013, 0.02), { at: [0, 0.004, 0.335 + i * 0.034], rot: [0.35, 0, 0] }])), S.rubber, at(0, 0));
  add(block(0.018, 0.01, 0.33, { bevel: 0.002 }), DARK, at(0.036, 0.315));
  add(fuse(Array.from({ length: 9 }, (_, i) => [chip(0.022, 0.007, 0.012), { at: [0, 0.042, 0.29 + i * 0.022] }] as const)), DARK, at(0, 0));
  add(block(0.049, 0.006, 0.11, { bevel: 0.002 }), CYAN_SOFT, at(-0.013, 0.43));
  // Barrel with a gas tube above and a slotted brake
  add(barrel(0.0135, 0.4, 8, 1.2), MECH, at(0.002, 0.52));
  add(rod([0, 0.026, 0.5], [0, 0.026, 0.7], 0.006, 6), DARK);
  add(block(0.03, 0.044, 0.02, { bevel: 0.005 }), DARK, at(0.01, 0.7));
  add(turned([[0.013, 0], [0.024, 0.008], [0.024, 0.026], [0.018, 0.03], [0.018, 0.042], [0.024, 0.046], [0.024, 0.064], [0.018, 0.068], [0.018, 0.08], [0.0235, 0.084], [0.0235, 0.1], [0.019, 0.106], [0.009, 0.106], [0.008, 0.08], [0, 0.08]], 10), DARK, at(0.002, 0.89));
  // Folded bipod
  add(rod([0.017, -0.02, 0.51], [0.016, -0.022, 0.68], 0.0055, 6), MECH);
  add(rod([-0.017, -0.02, 0.51], [-0.016, -0.022, 0.68], 0.0055, 6), MECH);
  // Scope
  add(turned([[0, 0], [0.018, 0], [0.021, 0.008], [0.021, 0.024], [0.015, 0.032], [0.015, 0.096], [0.027, 0.124], [0.027, 0.166], [0.0235, 0.17], [0.021, 0.156], [0, 0.156]], 9), MASK, at(0.073, 0.085));
  add(cylinder(0.0212, 0.0212, 0.004, 14, 0).rotateX(HALF_PI), CYAN, at(0.073, 0.243));
  add(cylinder(0.013, 0.013, 0.004, 10, 0).rotateX(HALF_PI), CYAN, at(0.073, 0.084));
  add(fuse([0.13, 0.17].map((z) => [block(0.02, 0.032, 0.014, { bevel: 0.003 }), { at: [0, 0.048, z] }])), DARK, at(0, 0));
  add(cylinder(0.009, 0.01, 0.014, 8, 0.002), MECH, at(0.094, 0.15));
  add(bolts([[0, 0, 0.085], [0, 0, 0.155]], 0.006), DARK, { at: [-0.027, 0.004, 0], rot: [0, 0, HALF_PI] });
}
