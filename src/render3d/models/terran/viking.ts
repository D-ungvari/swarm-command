import { block, cylinder, horn, lathe, ModelBuilder, Pattern, plate, ring, S, tint, type Model, type Vec3 } from '../../kit';
import { AFT, CANOPY, engine, hull, merge, PALE, row, wing } from './airkit';
import { beam, bolts, piston, rod } from './parts';
import { ANKLE_Z, animateViking, HIP, KNEE_Z, LEG_X, SOLE } from './vikingMotion';

const HALF_PI = Math.PI / 2;
const SIDEWAYS: Vec3 = [0, 0, HALF_PI];

const GUN: Vec3 = [0.36, -0.075, 0];
/** Upper front edge of a missile box, where its lid is hinged; and the point shots leave from. */
const LID: Vec3 = [0.43, 0.2, -0.028];
const MUZZLE: Vec3 = [GUN[0], GUN[1], 0.6];
const GRILLE = tint(S.frame, 0x24282e, { pattern: Pattern.Grille });
const MECH = tint(S.steel, 0x767e87, { rough: 0.44 });

/**
 * Swept-wing interceptor whose two engine nacelles are also its legs. alt = 1 stands it up: nozzle
 * petals open into feet, wings hinge up and fold over as shoulder shields, the nose doubles back under
 * the chest and the gatling pods swing out on arms.
 */
export function viking(): Model {
  const b = new ModelBuilder();
  // 'frame' is the pelvis: it carries the legs, the torso twists on top of it
  b.part('frame')
    .part('body', [0, 0.02, HIP[1]], 'frame')
    .part('nose', [0, -0.03, 0.36], 'body')
    .part('tip', [0, -0.05, 0.62], 'nose')
    .part('wingL', [0.17, 0.08, -0.14], 'body')
    .part('wingR', [-0.17, 0.08, -0.14], 'body')
    .part('outerL', [0.56, 0.07, -0.24], 'wingL')
    .part('outerR', [-0.56, 0.07, -0.24], 'wingR')
    .part('flapL', [0.36, 0.06, -0.37], 'wingL')
    .part('flapR', [-0.36, 0.06, -0.37], 'wingR')
    .part('armL', [0.2, 0, 0.05], 'body')
    .part('armR', [-0.2, 0, 0.05], 'body')
    .part('gunL', [0.31, -0.05, 0.05], 'armL')
    .part('gunR', [-0.31, -0.05, 0.05], 'armR')
    .part('spinL', [GUN[0], GUN[1], 0.3], 'gunL')
    .part('spinR', [-GUN[0], GUN[1], 0.3], 'gunR')
    .part('thighL', [LEG_X, HIP[0], HIP[1]], 'frame')
    .part('thighR', [-LEG_X, HIP[0], HIP[1]], 'frame')
    .part('shinL', [LEG_X, HIP[0], KNEE_Z], 'thighL')
    .part('shinR', [-LEG_X, HIP[0], KNEE_Z], 'thighR')
    .part('toeL', [LEG_X, HIP[0], ANKLE_Z], 'shinL')
    .part('toeR', [-LEG_X, HIP[0], ANKLE_Z], 'shinR')
    .part('heelL', [LEG_X, HIP[0], ANKLE_Z], 'shinL')
    .part('heelR', [-LEG_X, HIP[0], ANKLE_Z], 'shinR')
    .part('fireL', [LEG_X, HIP[0], ANKLE_Z], 'shinL')
    .part('fireR', [-LEG_X, HIP[0], ANKLE_Z], 'shinR')
    .part('lidL', LID, 'wingL')
    .part('lidR', [-LID[0], LID[1], LID[2]], 'wingR')
    .part('launchL', MUZZLE, 'gunL')
    .part('launchR', [-MUZZLE[0], MUZZLE[1], MUZZLE[2]], 'gunR');

  fuselage(b);
  nose(b);
  wings(b);
  arms(b);
  legs(b);

  return b.build({
    height: 0.75, radius: 0.65, hover: 2.6,
    muzzles: [{ part: 'launchL', at: MUZZLE }, { part: 'launchR', at: [-MUZZLE[0], MUZZLE[1], MUZZLE[2]] }],
    exhausts: [{ part: 'shinL', at: [LEG_X, HIP[0], -0.82] }, { part: 'shinR', at: [-LEG_X, HIP[0], -0.82] }],
  }, animateViking);
}

function fuselage(b: ModelBuilder): void {
  // Dark core; every armour panel sits on it with a gap
  b.add('body', hull([
    { z: 0.36, w: 0.08, top: 0.05, bot: -0.09 }, { z: 0.14, w: 0.135, top: 0.08, bot: -0.12 },
    { z: -0.26, w: 0.14, top: 0.09, bot: -0.09 }, { z: -0.44, w: 0.08, top: 0.08, bot: -0.02 },
  ], 0.012), S.gunmetal);
  // Cheeks beside the cockpit, shoulders behind them
  b.add('body', hull([
    { z: 0.37, w: 0.03, top: 0.055, bot: -0.05, x: 0.064 }, { z: 0.22, w: 0.042, top: 0.09, bot: -0.07, x: 0.092 }, { z: 0.075, w: 0.046, top: 0.115, bot: -0.075, x: 0.108 },
  ], 0.008), S.armor, {}, true);
  b.add('body', hull([
    { z: 0.35, w: 0.02, top: -0.012, bot: -0.07, x: 0.066 }, { z: 0.22, w: 0.03, top: -0.006, bot: -0.105, x: 0.11 }, { z: 0.08, w: 0.034, top: 0.0, bot: -0.12, x: 0.122 },
  ], 0.007), S.hull, {}, true);
  b.add('body', hull([
    { z: 0.05, w: 0.052, top: 0.13, bot: 0.03, x: 0.102 }, { z: -0.1, w: 0.058, top: 0.152, bot: 0.03, x: 0.104 }, { z: -0.2, w: 0.056, top: 0.15, bot: 0.03, x: 0.1 },
  ], 0.009), S.armor, {}, true);
  b.add('body', hull([
    { z: -0.215, w: 0.052, top: 0.14, bot: 0.02, x: 0.094 }, { z: -0.36, w: 0.04, top: 0.115, bot: 0.02, x: 0.072 }, { z: -0.46, w: 0.022, top: 0.085, bot: 0.03, x: 0.046 },
  ], 0.008), S.armorDark, {}, true);
  // Spine: raised dorsal ridge with cooling slats either side and a beacon
  b.add('body', hull([
    { z: 0.0, w: 0.036, top: 0.185, bot: 0.09 }, { z: -0.12, w: 0.034, top: 0.2, bot: 0.09 }, { z: -0.3, w: 0.028, top: 0.18, bot: 0.08 }, { z: -0.48, w: 0.014, top: 0.12, bot: 0.06 },
  ], 0.007), S.hull);
  b.add('body', block(0.066, 0.014, 0.15, { bevel: 0.004 }), GRILLE, { at: [0.102, 0.151, -0.105] }, true);

  b.add('body', lathe([[0.022, 0], [0.018, 0.018], [0, 0.02]], 10, true), S.gunmetal, { at: [0, 0.184, -0.27] });
  b.add('body', block(0.02, 0.01, 0.075, { bevel: 0.003 }), S.hazard, { at: [0, 0.198, -0.12], rot: [0, 0, 0] });
  b.add('body', horn([[0.022, 0.175, -0.2], [0.026, 0.23, -0.235], [0.026, 0.285, -0.28]], 0.004, 0.0015, 5, 3), S.steel);
  b.add('body', bolts([[0.075, 0.124, 0.03], [0.128, 0.124, 0.03], [0.115, 0.13, -0.23]], 0.007), S.steel, {}, true);

  // Cockpit: dark tub, glazing in a frame of ribs, headrest and coaming
  b.add('body', hull([
    { z: 0.4, w: 0.045, top: 0.066, bot: 0.0, ct: [0.018, 0.02] }, { z: 0.25, w: 0.069, top: 0.106, bot: 0.0, ct: [0.02, 0.03] },
    { z: 0.08, w: 0.074, top: 0.135, bot: 0.0, ct: [0.02, 0.03] }, { z: -0.02, w: 0.06, top: 0.15, bot: 0.0, ct: [0.02, 0.03] },
  ], 0.006), S.frame);
  b.add('body', hull([
    { z: 0.385, w: 0.022, top: 0.072, bot: 0.03, ct: [0.012, 0.02] }, { z: 0.27, w: 0.05, top: 0.138, bot: 0.04, ct: [0.026, 0.045] },
    { z: 0.13, w: 0.058, top: 0.182, bot: 0.05, ct: [0.03, 0.055] }, { z: 0.02, w: 0.05, top: 0.182, bot: 0.05, ct: [0.026, 0.045] },
  ], 0.005), CANOPY);
  for (const [z, w, top, tilt] of [[0.265, 0.053, 0.142, 0.42], [0.14, 0.061, 0.184, 0.2], [0.018, 0.054, 0.188, 0]] as const) {
    b.add('body', plate([
      [-w, 0.09], [-w + 0.007, 0.09], [-w + 0.007, top - 0.052], [-w * 0.42, top - 0.007], [w * 0.42, top - 0.007], [w - 0.007, top - 0.052], [w - 0.007, 0.09],
      [w, 0.09], [w, top - 0.045], [w * 0.48, top + 0.003], [-w * 0.48, top + 0.003], [-w, top - 0.045],
    ], 0.014, 0.002), S.hull, { at: [0, 0.004 + 0.09 * (1 - Math.cos(tilt)), z + 0.09 * Math.sin(tilt)], rot: [-tilt, 0, 0] });
  }

  // Ram intakes: lipped mouth, dark throat with vanes, bleed slots on the outer cheek
  b.add('body', hull([
    { z: 0.19, w: 0.04, top: 0.05, bot: -0.075, ct: [0.014, 0.014] }, { z: 0.02, w: 0.046, top: 0.065, bot: -0.08, ct: [0.016, 0.016] }, { z: -0.12, w: 0.036, top: 0.06, bot: -0.06, ct: [0.016, 0.016] },
  ], 0.008), S.hull, { at: [0.178, 0, 0] }, true);
  b.add('body', merge([
    [block(0.084, 0.014, 0.03, { bevel: 0.004 }), { at: [0, 0.052, 0.195] }], [block(0.084, 0.014, 0.03, { bevel: 0.004 }), { at: [0, -0.075, 0.18] }],
    [block(0.014, 0.12, 0.03, { bevel: 0.004 }), { at: [0.036, -0.012, 0.187], rot: [-0.12, 0, 0] }], [block(0.014, 0.12, 0.03, { bevel: 0.004 }), { at: [-0.036, -0.012, 0.187], rot: [-0.12, 0, 0] }],
  ]), PALE, { at: [0.178, 0, 0] }, true);
  b.add('body', block(0.06, 0.112, 0.008, { bevel: 0.002 }), S.frame, { at: [0.178, -0.012, 0.19], rot: [-0.12, 0, 0] }, true);
  b.add('body', row(0.05, 0.007, 0.012, 3, 0.03, 1), S.steel, { at: [0.178, -0.012, 0.194] }, true);
  b.add('body', block(0.008, 0.05, 0.1, { bevel: 0.002 }), GRILLE, { at: [0.221, 0.004, -0.01], rot: [0, -0.05, 0.05] }, true);
  b.add('body', block(0.006, 0.014, 0.036, { bevel: 0.002 }), S.lightWarm, { at: [0.219, 0.02, 0.11], rot: [0, -0.04, 0] }, true);

  // Twin canted fins with a separate rudder and a pale cap
  const fin = { at: [0.075, 0.115, 0] as Vec3, rot: [0, 0, 1.12] as Vec3 };
  b.add('body', wing([{ x: -0.01, y: 0, front: -0.2, back: -0.4, t: 0.03 }, { x: 0.14, y: 0, front: -0.345, back: -0.46, t: 0.018 }], 0.006), S.armor, fin, true);
  b.add('body', wing([{ x: 0.147, y: 0, front: -0.352, back: -0.53, t: 0.018 }, { x: 0.19, y: 0, front: -0.42, back: -0.55, t: 0.01 }], 0.004), PALE, fin, true);
  b.add('body', wing([{ x: 0.012, y: 0, front: -0.41, back: -0.48, t: 0.018 }, { x: 0.14, y: 0, front: -0.468, back: -0.525, t: 0.012 }], 0.003), S.armorDark, fin, true);
  b.add('body', rod([0.0, 0, -0.405], [0.142, 0, -0.464], 0.006, 6), S.steel, fin, true);
  b.add('body', block(0.05, 0.034, 0.24, { bevel: 0.008 }), S.gunmetal, { at: [0.076, 0.115, -0.32], rot: [-0.08, 0.1, 0.4] }, true);

  // Tail boom between the engines, arrestor hook, belly fairing
  b.add('body', hull([{ z: -0.42, w: 0.044, top: 0.075, bot: -0.005 }, { z: -0.56, w: 0.03, top: 0.06, bot: 0.012 }, { z: -0.62, w: 0.012, top: 0.045, bot: 0.025 }], 0.006), S.steel);
  b.add('body', cylinder(0.006, 0.013, 0.02, 6, 0), S.lightRed, { at: [0, 0.208, -0.27] });
  // Brow under the windscreen: carries the landing lamps once the nose is folded away
  b.add('body', hull([{ z: 0.385, w: 0.052, top: 0.062, bot: -0.02, ct: [0.014, 0.014] }, { z: 0.425, w: 0.036, top: 0.046, bot: -0.006, ct: [0.012, 0.012] }], 0.005), MECH);
  b.add('body', block(0.02, 0.014, 0.008, { bevel: 0.002 }), S.lightWarm, { at: [0.018, 0.022, 0.428] }, true);
  // Chest: seen between the arms once the nose is folded away
  b.add('body', block(0.12, 0.07, 0.03, { bevel: 0.008 }), MECH, { at: [0, -0.045, 0.355] });
  b.add('body', block(0.095, 0.05, 0.01, { bevel: 0.003 }), GRILLE, { at: [0, -0.045, 0.372] });
  b.add('body', hull([{ z: 0.3, w: 0.07, top: -0.08, bot: -0.115 }, { z: 0.05, w: 0.095, top: -0.1, bot: -0.15 }, { z: -0.16, w: 0.08, top: -0.08, bot: -0.12 }], 0.01), S.hull);

  // Pelvis: turntable, hip axle and drive housings
  b.add('frame', cylinder(0.1, 0.09, 0.05, 12), S.steel, { at: [0, -0.095, HIP[1]] });
  b.add('frame', hull([{ z: 0.0, w: 0.075, top: -0.1, bot: -0.15 }, { z: -0.1, w: 0.095, top: -0.09, bot: -0.175 }, { z: -0.22, w: 0.07, top: -0.09, bot: -0.14 }], 0.01), S.armorDark);
  b.add('frame', cylinder(0.05, 0.05, 0.34, 10), MECH, { at: [0, HIP[0] - 0.03, HIP[1]], rot: SIDEWAYS });
}

function nose(b: ModelBuilder): void {
  b.add('nose', hull([{ z: 0.62, w: 0.042, top: 0.005, bot: -0.075 }, { z: 0.36, w: 0.07, top: 0.035, bot: -0.085 }], 0.008), S.gunmetal);
  b.add('nose', hull([
    { z: 0.61, w: 0.05, top: 0.016, bot: -0.03, ct: [0.022, 0.02] }, { z: 0.5, w: 0.066, top: 0.036, bot: -0.03, ct: [0.026, 0.028] }, { z: 0.395, w: 0.074, top: 0.052, bot: -0.03, ct: [0.028, 0.03] },
  ], 0.008), S.armor);
  b.add('nose', hull([{ z: 0.6, w: 0.046, top: -0.04, bot: -0.082 }, { z: 0.4, w: 0.066, top: -0.04, bot: -0.1 }], 0.008), S.hull);
  b.add('nose', block(0.018, 0.008, 0.12, { bevel: 0.003 }), S.hazard, { at: [0, 0.041, 0.485], rot: [0.17, 0, 0] });
  b.add('nose', cylinder(0.045, 0.045, 0.13, 10), S.steel, { at: [0, -0.03, 0.365], rot: SIDEWAYS });
  // Canards on a visible pivot
  b.add('nose', wing([{ x: 0.068, y: 0, front: 0.555, back: 0.43, t: 0.02 }, { x: 0.19, y: -0.012, front: 0.46, back: 0.4, t: 0.01 }], 0.005), S.armor, { at: [0, -0.016, 0] }, true);
  b.add('nose', wing([{ x: 0.194, y: -0.012, front: 0.458, back: 0.375, t: 0.011 }, { x: 0.212, y: -0.013, front: 0.43, back: 0.378, t: 0.007 }], 0.003), PALE, { at: [0, -0.016, 0] }, true);
  b.add('nose', cylinder(0.022, 0.022, 0.03, 8), S.steel, { at: [0.068, -0.016, 0.49], rot: SIDEWAYS }, true);

  // Tip: radome, sensor eye and pitot
  b.add('tip', hull([
    { z: 0.71, w: 0.036, top: -0.002, bot: -0.058 }, { z: 0.63, w: 0.049, top: 0.012, bot: -0.072 },
  ], 0.007), S.armorDark);
  b.add('tip', hull([
    { z: 0.845, w: 0.008, top: -0.026, bot: -0.042 }, { z: 0.79, w: 0.026, top: -0.012, bot: -0.052 }, { z: 0.716, w: 0.037, top: 0.0, bot: -0.06 },
  ], 0.006), PALE);
  b.add('tip', horn([[0, -0.034, 0.84], [0, -0.034, 0.92]], 0.006, 0.002, 6, 2), S.steel);
  b.add('tip', cylinder(0.018, 0.02, 0.018, 10), S.gunmetal, { at: [0, -0.074, 0.67] });
  b.add('tip', lathe([[0.014, 0], [0.01, 0.008], [0, 0.011]], 10), S.lightRed, { at: [0, -0.083, 0.67], rot: [Math.PI, 0, 0] });
}

function wings(b: ModelBuilder): void {
  // Root fairing and hinge barrel
  b.add('wingL', cylinder(0.042, 0.042, 0.3, 10), S.steel, { at: [0.185, 0.08, -0.14], rot: AFT }, 'wingR');
  b.add('wingL', merge([-0.12, 0.12].map((z) => [cylinder(0.048, 0.048, 0.03, 10), { at: [0.185, 0.08, -0.14 + z], rot: AFT }] as const)), S.gunmetal, {}, 'wingR');
  // Inner panel: dark torsion box, leading-edge slat, armour skins with a gap between
  b.add('wingL', wing([{ x: 0.19, y: 0.078, front: 0.08, back: -0.36, t: 0.055 }, { x: 0.555, y: 0.07, front: -0.13, back: -0.4, t: 0.042 }], 0.006), S.gunmetal, {}, 'wingR');
  b.add('wingL', wing([{ x: 0.2, y: 0.08, front: 0.012, back: -0.33, t: 0.08 }, { x: 0.33, y: 0.077, front: -0.06, back: -0.345, t: 0.072 }], 0.008), S.armor, {}, 'wingR');
  b.add('wingL', wing([{ x: 0.342, y: 0.077, front: -0.066, back: -0.346, t: 0.072 }, { x: 0.545, y: 0.071, front: -0.178, back: -0.368, t: 0.056 }], 0.008), S.armor, {}, 'wingR');
  b.add('wingL', wing([{ x: 0.2, y: 0.078, front: 0.095, back: 0.002, t: 0.066 }, { x: 0.55, y: 0.07, front: -0.12, back: -0.186, t: 0.048 }], 0.006), S.hull, {}, 'wingR');
  // Flap in two pieces with actuator fairings
  b.add('flapL', wing([{ x: 0.215, y: 0.072, front: -0.345, back: -0.44, t: 0.036 }, { x: 0.375, y: 0.068, front: -0.36, back: -0.45, t: 0.032 }], 0.005), S.armorDark, {}, 'flapR');
  b.add('flapL', wing([{ x: 0.385, y: 0.068, front: -0.36, back: -0.45, t: 0.032 }, { x: 0.54, y: 0.064, front: -0.378, back: -0.455, t: 0.028 }], 0.005), S.armorDark, {}, 'flapR');
  b.add('wingL', merge([0.26, 0.49].map((x) => [block(0.022, 0.024, 0.11, { bevel: 0.007 }), { at: [x, 0.098, -0.345] }] as const)), MECH, {}, 'wingR');

  // Outer panel: fold hinge, armour, warning stripe, pale tip and winglet
  b.add('wingL', merge([-0.08, 0.08].map((z) => [cylinder(0.024, 0.024, 0.07, 8), { at: [0.56, 0.07, -0.262 + z], rot: AFT }] as const)), S.steel, {}, 'wingR');
  b.add('outerL', cylinder(0.026, 0.026, 0.08, 8), MECH, { at: [0.56, 0.07, -0.262], rot: AFT }, 'outerR');
  b.add('outerL', wing([{ x: 0.575, y: 0.07, front: -0.145, back: -0.425, t: 0.046 }, { x: 0.9, y: 0.045, front: -0.39, back: -0.54, t: 0.018 }], 0.006), S.gunmetal, {}, 'outerR');
  b.add('outerL', wing([{ x: 0.585, y: 0.0695, front: -0.17, back: -0.385, t: 0.062 }, { x: 0.655, y: 0.064, front: -0.215, back: -0.41, t: 0.055 }], 0.007), S.armor, {}, 'outerR');
  b.add('outerL', wing([{ x: 0.665, y: 0.0635, front: -0.222, back: -0.413, t: 0.05 }, { x: 0.695, y: 0.061, front: -0.242, back: -0.424, t: 0.047 }], 0.003), S.hazard, {}, 'outerR');
  b.add('outerL', wing([{ x: 0.705, y: 0.06, front: -0.248, back: -0.428, t: 0.05 }, { x: 0.865, y: 0.048, front: -0.362, back: -0.49, t: 0.03 }], 0.007), S.armor, {}, 'outerR');
  b.add('outerL', wing([{ x: 0.59, y: 0.066, front: -0.4, back: -0.465, t: 0.026 }, { x: 0.86, y: 0.046, front: -0.505, back: -0.56, t: 0.016 }], 0.004), S.hull, {}, 'outerR');
  b.add('outerL', wing([{ x: 0.0, y: 0, front: -0.34, back: -0.57, t: 0.03 }, { x: 0.12, y: 0, front: -0.49, back: -0.61, t: 0.012 }], 0.005), PALE, { at: [0.885, 0.035, 0], rot: [0, 0, 1.15] }, 'outerR');
  b.add('outerL', wing([{ x: 0.0, y: 0, front: -0.4, back: -0.56, t: 0.022 }, { x: 0.05, y: 0, front: -0.49, back: -0.57, t: 0.01 }], 0.004), S.armorDark, { at: [0.885, 0.035, 0], rot: [0, 0, -1.2] }, 'outerR');
  b.add('outerL', cylinder(0.014, 0.011, 0.16, 8), S.steel, { at: [0.888, 0.042, -0.36], rot: AFT }, 'outerR');
  b.add('outerL', cylinder(0.004, 0.011, 0.02, 8, 0), S.lightWarm, { at: [0.888, 0.042, -0.271], rot: AFT }, 'outerR');

  // Missile box: cradle, casing with strapped lid, four cells with warheads, blast vent behind
  const box: Vec3 = [0.43, 0.158, -0.15];
  const [x, y, z] = box;
  b.add('wingL', merge([-0.07, 0.05].map((dz) => [block(0.1, 0.04, 0.03, { bevel: 0.006, taper: [0.7, 1] }), { at: [x, 0.105, z + dz] }] as const)), S.steel, {}, 'wingR');
  b.add('wingL', plate([[-0.066, -0.042], [0.066, -0.042], [0.066, 0.02], [0.044, 0.044], [-0.044, 0.044], [-0.066, 0.02]], 0.22, 0.007), S.hull, { at: box }, 'wingR');
  b.add('wingL', block(0.084, 0.012, 0.15, { bevel: 0.004 }), S.armor, { at: [x, y + 0.047, z - 0.015] }, 'wingR');
  b.add('wingL', merge([-0.07, 0.055].map((dz) => [plate([[-0.071, -0.03], [0.071, -0.03], [0.071, 0.023], [0.047, 0.05], [-0.047, 0.05], [-0.071, 0.023]], 0.014, 0.002), { at: [x, y, z + dz] }] as const)), S.gunmetal, {}, 'wingR');
  b.add('wingL', block(0.116, 0.074, 0.014, { bevel: 0.004 }), S.frame, { at: [x, y - 0.001, z + 0.11] }, 'wingR');
  const cells = [-0.028, 0.028].flatMap((dx) => [-0.019, 0.019].map((dy) => [dx, dy] as const));
  b.add('wingL', merge(cells.map(([dx, dy]) => [lathe([[0.0135, 0.008], [0.0175, 0.008], [0.0175, -0.01]], 6, true), { at: [x + dx, y + dy, z + 0.117], rot: AFT }] as const)), S.steel, {}, 'wingR');
  b.add('wingL', merge(cells.map(([dx, dy]) => [cylinder(0.002, 0.0115, 0.02, 6, 0), { at: [x + dx, y + dy, z + 0.124], rot: AFT }] as const)), S.lightRed, {}, 'wingR');
  b.add('wingL', block(0.1, 0.055, 0.01, { bevel: 0.003 }), GRILLE, { at: [x, y - 0.004, z - 0.112] }, 'wingR');
  b.add('lidL', block(0.122, 0.082, 0.012, { bevel: 0.004 }), S.armor, { at: [LID[0], LID[1] - 0.043, LID[2] + 0.022] }, 'lidR');
  b.add('lidL', cylinder(0.008, 0.008, 0.11, 6, 0), S.steel, { at: [LID[0], LID[1], LID[2] + 0.012], rot: SIDEWAYS }, 'lidR');
}

function arms(b: ModelBuilder): void {
  // Shoulder drum on the body, tapered upper arm, elbow yoke
  b.add('body', cylinder(0.05, 0.05, 0.05, 10), S.steel, { at: [0.215, -0.005, 0.05], rot: SIDEWAYS }, true);
  b.add('armL', cylinder(0.038, 0.038, 0.09, 10), S.gunmetal, { at: [0.235, -0.005, 0.05], rot: SIDEWAYS }, 'armR');
  b.add('armL', beam([0.21, -0.004, 0.05], [0.32, -0.05, 0.05], 0.09, 0.06, { bevel: 0.012 }), MECH, {}, 'armR');
  b.add('armL', beam([0.225, 0.034, 0.05], [0.32, -0.006, 0.05], 0.13, 0.022, { bevel: 0.007 }), S.armor, {}, 'armR');
  const [sleeve, ram] = piston([0.23, -0.035, 0.0], [0.325, -0.08, 0.0], 0.011);
  b.add('armL', sleeve, S.gunmetal, {}, 'armR');
  b.add('armL', ram, S.steel, {}, 'armR');
  b.add('gunL', cylinder(0.034, 0.034, 0.1, 10), S.steel, { at: [0.31, -0.05, 0.05], rot: AFT }, 'gunR');

  // Receiver between two armour shells, so the dark breech shows along the top
  const [gx, gy] = GUN;
  b.add('gunL', hull([
    { z: -0.15, w: 0.034, top: 0.03, bot: -0.035 }, { z: -0.08, w: 0.046, top: 0.05, bot: -0.05 }, { z: 0.24, w: 0.046, top: 0.046, bot: -0.05 }, { z: 0.3, w: 0.036, top: 0.036, bot: -0.038 },
  ], 0.008), S.gunmetal, { at: [gx, gy, 0] }, 'gunR');
  for (const s of [-1, 1]) {
    b.add('gunL', hull([
      { z: -0.115, w: 0.014, top: 0.032, bot: -0.036, x: s * 0.042 }, { z: -0.03, w: 0.017, top: 0.056, bot: -0.054, x: s * 0.049 }, { z: 0.1, w: 0.017, top: 0.056, bot: -0.054, x: s * 0.049 },
    ], 0.006), S.armor, { at: [gx, gy, 0] }, 'gunR');
    b.add('gunL', hull([
      { z: 0.112, w: 0.016, top: 0.054, bot: -0.052, x: s * 0.048 }, { z: 0.21, w: 0.015, top: 0.048, bot: -0.048, x: s * 0.046 }, { z: 0.285, w: 0.012, top: 0.03, bot: -0.034, x: s * 0.038 },
    ], 0.006), S.hull, { at: [gx, gy, 0] }, 'gunR');
  }
  b.add('gunL', block(0.05, 0.014, 0.12, { bevel: 0.004 }), GRILLE, { at: [gx, gy + 0.052, 0.04] }, 'gunR');
  b.add('gunL', block(0.03, 0.018, 0.09, { bevel: 0.005 }), S.hull, { at: [gx, gy + 0.052, 0.19] }, 'gunR');
  // Ammunition drum with ribs, chute curling into the breech
  b.add('gunL', lathe([[0, -0.034], [0.058, -0.034], [0.064, -0.027], [0.064, 0.027], [0.058, 0.034], [0.03, 0.034], [0.027, 0.042], [0, 0.042]], 14, true), S.hull, { at: [gx, gy - 0.045, -0.12], rot: [0, 0, -HALF_PI] }, 'gunR');
  b.add('gunL', merge([0, 1, 2, 4].map((i) => [block(0.074, 0.01, 0.014, { bevel: 0.002 }), {
    at: [gx, gy - 0.045 + Math.cos(i * Math.PI * 0.4) * 0.064, -0.12 + Math.sin(i * Math.PI * 0.4) * 0.064], rot: [i * Math.PI * 0.4, 0, 0],
  }] as const)), S.gunmetal, {}, 'gunR');
  b.add('gunL', merge(Array.from({ length: 4 }, (_, i) => {
    const a = i / 3 * 1.6 - 0.2;
    return [block(0.034, 0.013, 0.03, { bevel: 0.003 }), { at: [gx, gy - 0.04 + Math.sin(a) * 0.075, -0.118 - Math.cos(a) * 0.075], rot: [a - HALF_PI, 0, 0] }] as const;
  })), S.brass, {}, 'gunR');
  // Bearing collar
  b.add('gunL', cylinder(0.046, 0.05, 0.035, 10), S.steel, { at: [gx, gy, 0.305], rot: AFT }, 'gunR');

  // Six barrels in two clamps with a common flash ring
  const turn = (i: number): number => (i / 6) * Math.PI * 2;
  b.add('spinL', cylinder(0.016, 0.02, 0.2, 8), S.gunmetal, { at: [gx, gy, 0.4], rot: AFT }, 'spinR');
  b.add('spinL', merge(Array.from({ length: 6 }, (_, i) => [lathe([
    [0, -0.14], [0.0125, -0.14], [0.0105, 0.1], [0.0125, 0.104], [0.0125, 0.138], [0, 0.125],
  ], 6, true), { at: [gx + Math.sin(turn(i)) * 0.031, gy + Math.cos(turn(i)) * 0.031, 0.45], rot: AFT }] as const)), MECH, {}, 'spinR');
  b.add('spinL', merge([0.37, 0.52].map((z, i) => [cylinder(0.047 - i * 0.002, 0.047, 0.02, 10), { at: [gx, gy, z], rot: AFT }] as const)), S.gunmetal, {}, 'spinR');
  b.add('spinL', merge([0, 2, 4].map((i) => [block(0.012, 0.01, 0.024, { bevel: 0.002 }), { at: [gx + Math.sin(turn(i)) * 0.047, gy + Math.cos(turn(i)) * 0.047, 0.37], rot: [0, 0, -turn(i)] }] as const)), S.steel, {}, 'spinR');
}

function legs(b: ModelBuilder): void {
  const x = LEG_X;
  const y = HIP[0];
  // Hip: big bolted bearing
  b.add('frame', cylinder(0.07, 0.07, 0.05, 12), S.steel, { at: [x - 0.065, y, HIP[1]], rot: SIDEWAYS }, true);
  // Thigh: compressor casing with exposed blades at the front, side armour, fuel lines
  b.add('thighL', cylinder(0.066, 0.066, 0.115, 12), S.gunmetal, { at: [x, y, HIP[1]], rot: SIDEWAYS }, 'thighR');
  b.add('thighL', cylinder(0.03, 0.042, 0.014, 8, 0.004), S.steel, { at: [x + 0.062, y, HIP[1]], rot: [0, 0, -HALF_PI] }, 'thighR');
  b.add('thighL', hull([
    { z: -0.1, w: 0.05, top: 0.048, bot: -0.05 }, { z: -0.16, w: 0.058, top: 0.058, bot: -0.06 }, { z: -0.37, w: 0.052, top: 0.05, bot: -0.05 },
  ], 0.009), S.hull, { at: [x, y, 0] }, 'thighR');
  b.add('thighL', merge([-0.205, -0.26].map((z) => [lathe([[0.066, -0.008], [0.07, -0.008], [0.07, 0.008], [0.066, 0.008]], 10, true), { at: [x, y, z], rot: AFT, scale: [0.93, 1, 0.93] }] as const)), S.steel, {}, 'thighR');
  b.add('thighL', plate([[-0.19, -0.04], [-0.06, -0.05], [0.03, -0.03], [0.05, 0.0], [0.03, 0.035], [-0.17, 0.045]], 0.022, 0.006), S.armor, { at: [x + 0.071, y, -0.17], rot: [0, -HALF_PI, 0], scale: [1, 1, 1] }, 'thighR');
  b.add('thighL', block(0.07, 0.016, 0.16, { bevel: 0.006 }), S.armorDark, { at: [x, y + 0.064, -0.25] }, 'thighR');
  b.add('thighL', hull([
    { z: -0.13, w: 0.04, top: -0.04, bot: -0.072 }, { z: -0.19, w: 0.05, top: -0.04, bot: -0.082 }, { z: -0.335, w: 0.042, top: -0.04, bot: -0.07 },
  ], 0.008), MECH, { at: [x, y, 0] }, 'thighR');
  b.add('thighL', horn([[x - 0.05, y - 0.045, -0.12], [x - 0.066, y - 0.05, -0.22], [x - 0.06, y - 0.04, -0.36]], 0.009, 0.009, 7, 8), S.rubber, {}, 'thighR');

  // Knee: drum, cap plate
  b.add('shinL', cylinder(0.056, 0.056, 0.14, 12), S.steel, { at: [x, y, KNEE_Z], rot: SIDEWAYS }, 'shinR');
  b.add('shinL', merge([-1, 1].map((s) => [cylinder(0.034, 0.04, 0.018, 8), { at: [x + s * 0.076, y, KNEE_Z], rot: [0, 0, -s * HALF_PI] }] as const)), S.gunmetal, {}, 'shinR');
  // Shin: burner section. The underside in flight is the front of the leg on the ground
  b.add('shinL', hull([
    { z: -0.41, w: 0.05, top: 0.05, bot: -0.05 }, { z: -0.47, w: 0.066, top: 0.064, bot: -0.066 }, { z: -0.64, w: 0.066, top: 0.064, bot: -0.066 }, { z: -0.69, w: 0.056, top: 0.054, bot: -0.056 },
  ], 0.01), S.gunmetal, { at: [x, y, 0] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.385, w: 0.042, top: 0.082, bot: 0.04, ct: [0.016, 0.014] }, { z: -0.44, w: 0.06, top: 0.1, bot: 0.03, ct: [0.022, 0.024] }, { z: -0.535, w: 0.066, top: 0.094, bot: 0.024, ct: [0.024, 0.026] },
  ], 0.008), S.armor, { at: [x, y, 0] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.547, w: 0.066, top: 0.09, bot: 0.024, ct: [0.024, 0.026] }, { z: -0.65, w: 0.056, top: 0.076, bot: 0.024, ct: [0.022, 0.022] },
  ], 0.007), S.armorDark, { at: [x, y, 0] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.43, w: 0.016, top: 0.028, bot: -0.05, x: 0.064 }, { z: -0.51, w: 0.022, top: 0.034, bot: -0.062, x: 0.074 }, { z: -0.655, w: 0.013, top: 0.022, bot: -0.045, x: 0.066 },
  ], 0.007), S.hull, { at: [x, y, 0] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.43, w: 0.012, top: 0.02, bot: -0.045, x: -0.062 }, { z: -0.51, w: 0.016, top: 0.026, bot: -0.054, x: -0.068 }, { z: -0.655, w: 0.01, top: 0.016, bot: -0.04, x: -0.062 },
  ], 0.006), MECH, { at: [x, y, 0] }, 'shinR');
  b.add('shinL', block(0.012, 0.05, 0.06, { bevel: 0.003 }), GRILLE, { at: [x + 0.09, y - 0.012, -0.56], rot: [0, 0.1, 0] }, 'shinR');
  b.add('shinL', block(0.016, 0.006, 0.05, { bevel: 0.002 }), S.hazard, { at: [x, y + 0.098, -0.49], rot: [0.06, 0, 0] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.35, w: 0.034, top: -0.052, bot: -0.076 }, { z: -0.395, w: 0.05, top: -0.045, bot: -0.092 }, { z: -0.44, w: 0.044, top: -0.045, bot: -0.086 },
  ], 0.008), PALE, { at: [x, y, 0] }, 'shinR');
  b.add('shinL', hull([
    { z: -0.448, w: 0.052, top: -0.045, bot: -0.086 }, { z: -0.52, w: 0.056, top: -0.045, bot: -0.092 }, { z: -0.64, w: 0.036, top: -0.045, bot: -0.074 },
  ], 0.008), S.armor, { at: [x, y, 0] }, 'shinR');
  // Ankle axle, then the burner bell inside the petals
  b.add('shinL', cylinder(0.032, 0.032, 0.19, 10), S.steel, { at: [x, y, ANKLE_Z], rot: SIDEWAYS }, 'shinR');
  b.add('shinL', ring(0.066, 0.009, 14, 4), S.steel, { at: [x, y, -0.675], rot: AFT }, 'shinR');
  engine(b, 'shinL', 'fireL', [x, y, -0.735], 0.064, 0.12, ['shinR', 'fireR']);

  // Nozzle petals that open into feet: two splayed claws ahead, one behind, each with a tread pad
  for (const s of [-1, 1]) {
    const at: Vec3 = [x + s * 0.05, y, ANKLE_Z];
    const rot: Vec3 = [0, s * 0.15, 0];
    b.add('toeL', footPlate(0.27, 0.084), MECH, { at, rot }, 'toeR');
    b.add('toeL', footPad(0.27, 0.066), S.rubber, { at, rot }, 'toeR');
    b.add('toeL', footCap(0.27, 0.076), S.armorDark, { at, rot }, 'toeR');
    b.add('toeL', beam([x + s * 0.1, y, ANKLE_Z], [x + s * 0.07, y - 0.085, ANKLE_Z + 0.03], 0.05, 0.018, { bevel: 0.005 }), MECH, {}, 'toeR');
    b.add('toeL', cylinder(0.036, 0.036, 0.016, 8), S.gunmetal, { at: [x + s * 0.106, y, ANKLE_Z], rot: SIDEWAYS }, 'toeR');
  }
  const back = { at: [x, y, ANKLE_Z] as Vec3, rot: [0, 0, Math.PI] as Vec3 };
  b.add('heelL', footPlate(0.18, 0.1), MECH, back, 'heelR');
  b.add('heelL', footCap(0.18, 0.09), S.steel, back, 'heelR');
  b.add('heelL', footPad(0.18, 0.05), S.steel, back, 'heelR');
}

/** One claw of the foot, reaching along +Z from the ankle at the origin, sole at -SOLE. */
function footPlate(length: number, width: number): ReturnType<typeof hull> {
  const w = width / 2;
  return hull([
    { z: -0.035, w: w * 0.7, top: -0.075, bot: -0.105 }, { z: 0.02, w, top: -0.066, bot: -0.112 }, { z: length * 0.55, w: w * 0.95, top: -0.078, bot: -0.112 },
    { z: length * 0.88, w: w * 0.7, top: -0.092, bot: -0.108 }, { z: length, w: w * 0.4, top: -0.094, bot: -0.103 },
  ], 0.006);
}

function footPad(length: number, width: number): ReturnType<typeof merge> {
  return merge([0.16, 0.6].map((t) => [block(width, 0.02, length * 0.3, { bevel: 0.004 }), { at: [0, -SOLE + 0.01, t * length] }] as const));
}

/** Armoured instep over the claw, stopping short of the bare toe. */
function footCap(length: number, width: number): ReturnType<typeof hull> {
  const w = width / 2;
  return hull([
    { z: 0.03, w: w * 0.8, top: -0.052, bot: -0.085 }, { z: length * 0.3, w, top: -0.05, bot: -0.092 }, { z: length * 0.72, w: w * 0.86, top: -0.074, bot: -0.098 },
  ], 0.006);
}
