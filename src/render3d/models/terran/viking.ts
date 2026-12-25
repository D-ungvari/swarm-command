import { block, cylinder, horn, lathe, ModelBuilder, Pattern, plate, ring, S, tint, type Model, type Surface, type Vec3 } from '../../kit';
import { AFT, engine, hull, merge, PALE, row, slab, wing } from './airkit';
import { beam, bolts, piston, rod } from './parts';
import { ANKLE_Z, animateViking, BOX, GUN_JOINT, HIP, KNEE_Z, LEG_X, MOUTH, MUZZLE, SOLE } from './vikingMotion';

const HALF_PI = Math.PI / 2;
const SIDEWAYS: Vec3 = [0, 0, HALF_PI];

const GUN: Vec3 = [0.36, -0.075, 0];
const GRILLE = tint(S.frame, 0x24282e, { pattern: Pattern.Grille });
const MECH = tint(S.steel, 0x767e87, { rough: 0.44 });
/** Glazing that stays a bright spot from above. */
const GLASS: Surface = { color: 0x2a93bd, metal: 0.45, rough: 0.08, glow: 0.28 };
const MISSILE = tint(S.hull, 0xe2e4e2, { metal: 0.05, rough: 0.5, wear: 0.1 });
const NOSE = tint(S.hazard, 0xf2b01e, { rough: 0.45, wear: 0.1 });

/** Half the distance between the two tubes of a launcher. */
const TUBE = 0.05;

/**
 * Interceptor with broad wings that reach forward, an open launcher on each of them and two engines for a tail. alt = 1 stands it up as
 * a bird of prey: the engines drop and become legs with claws, the wings fold along the body with the launchers still looking ahead, and
 * a gatling comes out on either side.
 */
export function viking(): Model {
  const b = new ModelBuilder();
  // 'frame' is the pelvis: it carries the legs, the torso twists on top of it
  b.part('frame')
    .part('body', [0, 0.02, HIP[1]], 'frame')
    .part('nose', [0, -0.03, 0.36], 'body')
    .part('tip', [0, -0.05, 0.58], 'nose');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
    b.part(`wing${n}`, at(0.17, 0.08, -0.12), 'body')
      .part(`outer${n}`, at(0.6, 0.066, 0.06), `wing${n}`)
      .part(`box${n}`, at(...BOX), `wing${n}`)
      .part(`shot${n}`, at(...MOUTH), `box${n}`)
      .part(`arm${n}`, at(0.2, 0, 0.05), 'body')
      .part(`gun${n}`, at(...GUN_JOINT), `arm${n}`)
      .part(`spin${n}`, at(GUN[0], GUN[1], 0.3), `gun${n}`)
      .part(`thigh${n}`, at(LEG_X, HIP[0], HIP[1]), 'frame')
      .part(`shin${n}`, at(LEG_X, HIP[0], KNEE_Z), `thigh${n}`)
      .part(`toe${n}`, at(LEG_X, HIP[0], ANKLE_Z), `shin${n}`)
      .part(`heel${n}`, at(LEG_X, HIP[0], ANKLE_Z), `shin${n}`)
      .part(`fire${n}`, at(LEG_X, HIP[0], ANKLE_Z), `shin${n}`)
      // Holds no shape: the animator keeps it at the mouth of the launcher or of the gatling
      .part(`launch${n}`, at(...MUZZLE), 'body');
  }
  fuselage(b);
  nose(b);
  wings(b);
  launchers(b);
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
    { z: 0.36, w: 0.085, top: 0.06, bot: -0.095 }, { z: 0.12, w: 0.145, top: 0.09, bot: -0.13 },
    { z: -0.28, w: 0.145, top: 0.095, bot: -0.1 }, { z: -0.5, w: 0.08, top: 0.08, bot: -0.02 },
  ], 0.012), S.gunmetal);
  // Collar round the cockpit, broad painted back behind it
  b.add('body', hull([
    { z: 0.38, w: 0.03, top: 0.062, bot: -0.05, x: 0.07 }, { z: 0.2, w: 0.044, top: 0.108, bot: -0.075, x: 0.11 }, { z: -0.03, w: 0.046, top: 0.14, bot: -0.08, x: 0.118 },
  ], 0.008), PALE, {}, true);
  b.add('body', hull([
    { z: 0.35, w: 0.02, top: -0.012, bot: -0.075, x: 0.074 }, { z: 0.2, w: 0.03, top: -0.006, bot: -0.11, x: 0.124 }, { z: 0.02, w: 0.034, top: 0.0, bot: -0.125, x: 0.136 },
  ], 0.007), S.hull, {}, true);
  b.add('body', hull([
    { z: -0.05, w: 0.15, top: 0.17, bot: 0.03, ct: [0.06, 0.05] }, { z: -0.24, w: 0.15, top: 0.175, bot: 0.03, ct: [0.06, 0.05] }, { z: -0.4, w: 0.11, top: 0.145, bot: 0.03, ct: [0.05, 0.045] },
  ], 0.01), S.armor);
  b.add('body', hull([{ z: -0.41, w: 0.104, top: 0.135, bot: 0.02, ct: [0.045, 0.04] }, { z: -0.55, w: 0.05, top: 0.09, bot: 0.02, ct: [0.02, 0.02] }], 0.008), S.armorDark);
  // Ridge with a grille on either side and a beacon behind it
  b.add('body', hull([{ z: -0.07, w: 0.036, top: 0.2, bot: 0.12 }, { z: -0.25, w: 0.034, top: 0.205, bot: 0.12 }, { z: -0.46, w: 0.016, top: 0.145, bot: 0.09 }], 0.007), PALE);
  b.add('body', block(0.045, 0.012, 0.13, { bevel: 0.004 }), GRILLE, { at: [0.078, 0.176, -0.17] }, true);
  b.add('body', lathe([[0.02, 0], [0.016, 0.016], [0, 0.018]], 10, true), S.lightRed, { at: [0, 0.168, -0.36], rot: [-0.25, 0, 0] });
  b.add('body', bolts([[0.12, 0.146, 0.02], [0.112, 0.127, 0.13], [0.125, 0.145, -0.3]], 0.008), S.steel, {}, true);

  // Cockpit: dark tub and a large pane in a frame of ribs
  b.add('body', hull([
    { z: 0.42, w: 0.05, top: 0.066, bot: 0.0, ct: [0.018, 0.02] }, { z: 0.25, w: 0.078, top: 0.116, bot: 0.0, ct: [0.02, 0.03] },
    { z: 0.06, w: 0.086, top: 0.15, bot: 0.0, ct: [0.02, 0.03] }, { z: -0.06, w: 0.07, top: 0.17, bot: 0.0, ct: [0.02, 0.03] },
  ], 0.006), S.frame);
  b.add('body', hull([
    { z: 0.41, w: 0.028, top: 0.074, bot: 0.03, ct: [0.014, 0.02] }, { z: 0.28, w: 0.062, top: 0.15, bot: 0.04, ct: [0.026, 0.045] },
    { z: 0.12, w: 0.074, top: 0.208, bot: 0.05, ct: [0.032, 0.058] }, { z: -0.03, w: 0.062, top: 0.212, bot: 0.05, ct: [0.028, 0.05] },
  ], 0.005), GLASS);
  for (const [z, w, top, tilt] of [[0.275, 0.066, 0.156, 0.42], [0.13, 0.078, 0.212, 0.2], [-0.035, 0.068, 0.218, 0]] as const) {
    b.add('body', plate([
      [-w, 0.09], [-w + 0.008, 0.09], [-w + 0.008, top - 0.056], [-w * 0.42, top - 0.007], [w * 0.42, top - 0.007], [w - 0.008, top - 0.056], [w - 0.008, 0.09],
      [w, 0.09], [w, top - 0.049], [w * 0.48, top + 0.004], [-w * 0.48, top + 0.004], [-w, top - 0.049],
    ], 0.016, 0.002), S.gunmetal, { at: [0, 0.004 + 0.09 * (1 - Math.cos(tilt)), z + 0.09 * Math.sin(tilt)], rot: [-tilt, 0, 0] });
  }

  // Ram intakes under the roots of the wings: lipped mouth, dark throat with vanes
  b.add('body', hull([
    { z: 0.19, w: 0.045, top: 0.05, bot: -0.08, ct: [0.014, 0.014] }, { z: 0.02, w: 0.05, top: 0.065, bot: -0.085, ct: [0.016, 0.016] }, { z: -0.12, w: 0.036, top: 0.06, bot: -0.06, ct: [0.016, 0.016] },
  ], 0.008), S.hull, { at: [0.19, 0, 0] }, true);
  b.add('body', merge([
    [block(0.094, 0.014, 0.03, { bevel: 0.004 }), { at: [0, 0.052, 0.195] }], [block(0.094, 0.014, 0.03, { bevel: 0.004 }), { at: [0, -0.08, 0.18] }],
    [block(0.014, 0.125, 0.03, { bevel: 0.004 }), { at: [0.041, -0.014, 0.187], rot: [-0.12, 0, 0] }], [block(0.014, 0.125, 0.03, { bevel: 0.004 }), { at: [-0.041, -0.014, 0.187], rot: [-0.12, 0, 0] }],
  ]), PALE, { at: [0.19, 0, 0] }, true);
  b.add('body', block(0.07, 0.118, 0.008, { bevel: 0.002 }), S.frame, { at: [0.19, -0.014, 0.19], rot: [-0.12, 0, 0] }, true);
  b.add('body', row(0.06, 0.007, 0.012, 3, 0.03, 1), S.steel, { at: [0.19, -0.014, 0.194] }, true);

  // Tail between the engines
  b.add('body', hull([{ z: -0.5, w: 0.044, top: 0.075, bot: -0.005 }, { z: -0.62, w: 0.03, top: 0.06, bot: 0.012 }, { z: -0.68, w: 0.012, top: 0.045, bot: 0.025 }], 0.006), S.steel);
  // Brow under the windscreen: carries the landing lamps once the nose is folded away
  b.add('body', hull([{ z: 0.385, w: 0.056, top: 0.066, bot: -0.02, ct: [0.014, 0.014] }, { z: 0.44, w: 0.038, top: 0.05, bot: -0.006, ct: [0.012, 0.012] }], 0.005), MECH);
  b.add('body', block(0.022, 0.016, 0.008, { bevel: 0.002 }), S.lightWarm, { at: [0.02, 0.022, 0.442] }, true);
  // Chest: seen between the arms once the nose is folded away
  b.add('body', block(0.14, 0.08, 0.03, { bevel: 0.008 }), MECH, { at: [0, -0.05, 0.355] });
  b.add('body', block(0.11, 0.056, 0.01, { bevel: 0.003 }), GRILLE, { at: [0, -0.05, 0.372] });
  b.add('body', hull([{ z: 0.3, w: 0.075, top: -0.08, bot: -0.12 }, { z: 0.05, w: 0.1, top: -0.1, bot: -0.155 }, { z: -0.16, w: 0.085, top: -0.08, bot: -0.125 }], 0.01), S.hull);

  // Pelvis: turntable, hip axle and drive housings
  b.add('frame', cylinder(0.1, 0.09, 0.05, 12), S.steel, { at: [0, -0.095, HIP[1]] });
  b.add('frame', hull([{ z: 0.0, w: 0.08, top: -0.1, bot: -0.15 }, { z: -0.1, w: 0.1, top: -0.09, bot: -0.18 }, { z: -0.22, w: 0.075, top: -0.09, bot: -0.14 }], 0.01), S.armorDark);
  b.add('frame', cylinder(0.05, 0.05, LEG_X * 2 - 0.04, 10), MECH, { at: [0, HIP[0] - 0.03, HIP[1]], rot: SIDEWAYS });
}

function nose(b: ModelBuilder): void {
  b.add('nose', hull([{ z: 0.58, w: 0.052, top: 0.012, bot: -0.08 }, { z: 0.36, w: 0.08, top: 0.045, bot: -0.09 }], 0.008), S.gunmetal);
  b.add('nose', hull([
    { z: 0.575, w: 0.06, top: 0.024, bot: -0.03, ct: [0.026, 0.024] }, { z: 0.44, w: 0.082, top: 0.052, bot: -0.03, ct: [0.032, 0.034] }, { z: 0.395, w: 0.084, top: 0.058, bot: -0.03, ct: [0.032, 0.034] },
  ], 0.008), S.armor);
  b.add('nose', hull([{ z: 0.57, w: 0.054, top: -0.04, bot: -0.088 }, { z: 0.4, w: 0.076, top: -0.04, bot: -0.105 }], 0.008), S.hull);
  b.add('nose', cylinder(0.045, 0.045, 0.14, 10), S.steel, { at: [0, -0.03, 0.365], rot: SIDEWAYS });
  // Blunt tip with a sensor eye under it
  b.add('tip', hull([{ z: 0.71, w: 0.026, top: -0.006, bot: -0.056 }, { z: 0.66, w: 0.044, top: 0.008, bot: -0.07 }, { z: 0.59, w: 0.056, top: 0.02, bot: -0.08 }], 0.008), PALE);
  b.add('tip', cylinder(0.018, 0.02, 0.018, 10), S.gunmetal, { at: [0, -0.082, 0.63] });
  b.add('tip', lathe([[0.014, 0], [0.01, 0.008], [0, 0.011]], 10), S.lightRed, { at: [0, -0.091, 0.63], rot: [Math.PI, 0, 0] });
}

/** Leading and trailing edge of the wing at x: it reaches forward from the root to the tip. */
const lead = (x: number): number => 0.13 + (x - 0.17) * 0.33;
const trail = (x: number): number => -0.4 + (x - 0.17) * 0.72;
const lift = (x: number): number => 0.08 - (x - 0.17) * 0.035;

function wings(b: ModelBuilder): void {
  /** Panel between two stations; `front` and `back` leave room to the edges of the wing. */
  const panel = (x0: number, x1: number, t0: number, t1: number, front: number, back: number, bevel = 0.008): ReturnType<typeof wing> => wing([
    { x: x0, y: lift(x0), front: lead(x0) - front, back: trail(x0) + back, t: t0 }, { x: x1, y: lift(x1), front: lead(x1) - front, back: trail(x1) + back, t: t1 },
  ], bevel);
  const slat = (x0: number, x1: number, t0: number, t1: number, depth: number): ReturnType<typeof wing> => wing([
    { x: x0, y: lift(x0), front: lead(x0) + 0.012, back: lead(x0) - depth, t: t0 }, { x: x1, y: lift(x1), front: lead(x1) + 0.012, back: lead(x1) - depth, t: t1 },
  ], 0.006);
  // Root fairing and hinge barrel
  b.add('wingL', cylinder(0.044, 0.044, 0.34, 10), S.steel, { at: [0.185, 0.08, -0.12], rot: AFT }, 'wingR');
  b.add('wingL', merge([-0.14, 0.14].map((z) => [cylinder(0.05, 0.05, 0.03, 10), { at: [0.185, 0.08, -0.12 + z], rot: AFT }] as const)), S.gunmetal, {}, 'wingR');
  // Inner panel: dark box, pale leading edge, one broad painted skin
  b.add('wingL', panel(0.18, 0.59, 0.056, 0.044, 0, 0.02, 0.006), S.gunmetal, {}, 'wingR');
  b.add('wingL', panel(0.19, 0.575, 0.088, 0.066, 0.068, 0.075), S.armor, {}, 'wingR');
  b.add('wingL', slat(0.19, 0.585, 0.074, 0.056, 0.06), PALE, {}, 'wingR');
  // Trailing edge with actuator fairings
  b.add('wingL', wing([{ x: 0.21, y: lift(0.21), front: trail(0.21) + 0.066, back: trail(0.21) - 0.015, t: 0.036 }, { x: 0.575, y: lift(0.575), front: trail(0.575) + 0.066, back: trail(0.575) - 0.01, t: 0.028 }], 0.005), S.armorDark, {}, 'wingR');
  b.add('wingL', merge([0.27, 0.53].map((x) => [block(0.024, 0.024, 0.11, { bevel: 0.007 }), { at: [x, lift(x) + 0.026, trail(x) + 0.08], rot: [0, -0.2, 0] }] as const)), MECH, {}, 'wingR');

  // Outer panel: fold hinge, paint, one warning stripe, pale tip with a lamp
  b.add('wingL', merge([-0.1, 0.1].map((z) => [cylinder(0.024, 0.024, 0.07, 8), { at: [0.6, 0.066, 0.06 + z], rot: AFT }] as const)), S.steel, {}, 'wingR');
  b.add('outerL', cylinder(0.026, 0.026, 0.1, 8), MECH, { at: [0.6, 0.066, 0.06], rot: AFT }, 'outerR');
  b.add('outerL', panel(0.615, 0.94, 0.044, 0.022, 0, 0.0, 0.006), S.gunmetal, {}, 'outerR');
  b.add('outerL', panel(0.625, 0.8, 0.066, 0.052, 0.058, 0.03), S.armor, {}, 'outerR');
  b.add('outerL', panel(0.808, 0.838, 0.05, 0.046, 0.05, 0.026, 0.003), S.hazard, {}, 'outerR');
  b.add('outerL', slat(0.625, 0.84, 0.054, 0.042, 0.05), PALE, {}, 'outerR');
  b.add('outerL', panel(0.848, 0.965, 0.05, 0.024, -0.01, 0.0, 0.006), PALE, {}, 'outerR');
  b.add('outerL', cylinder(0.012, 0.012, 0.03, 8, 0.003), S.lightWarm, { at: [0.955, lift(0.955), lead(0.955) + 0.01], rot: AFT }, 'outerR');
  b.add('outerL', wing([{ x: 0.0, y: 0, front: trail(0.94) + 0.2, back: trail(0.94) - 0.03, t: 0.024 }, { x: 0.11, y: 0, front: trail(0.94) + 0.05, back: trail(0.94) - 0.05, t: 0.012 }], 0.004), S.armor, { at: [0.945, 0.055, 0], rot: [0, 0, 1.2] }, 'outerR');
}

/** An open launcher on either wing: two white missiles look out of it, the outer one is fired and replaced. */
function launchers(b: ModelBuilder): void {
  const [x, y, z] = BOX;
  b.add('boxL', merge([-0.1, 0.1].map((dz) => [block(0.15, 0.05, 0.04, { bevel: 0.008, taper: [0.8, 1] }), { at: [x, 0.105, z + dz] }] as const)), S.steel, {}, 'boxR');
  b.add('boxL', plate([[-0.108, -0.05], [0.108, -0.05], [0.108, 0.024], [0.078, 0.054], [-0.078, 0.054], [-0.108, 0.024]], 0.34, 0.009), S.gunmetal, { at: [x, y, z - 0.01] }, 'boxR');
  // Pale hood with a painted lid, cut back over the noses
  b.add('boxL', slab([[-0.084, -0.17], [0.084, -0.17], [0.084, 0.1], [0.05, 0.15], [-0.05, 0.15], [-0.084, 0.1]], 0.03, 0.008), PALE, { at: [x, y + 0.06, z - 0.01] }, 'boxR');
  b.add('boxL', slab([[-0.058, -0.14], [0.058, -0.14], [0.058, 0.02], [-0.058, 0.02]], 0.022, 0.006), S.armor, { at: [x, y + 0.077, z - 0.01] }, 'boxR');
  b.add('boxL', block(0.226, 0.075, 0.03, { bevel: 0.007 }), S.hazard, { at: [x, y - 0.012, z + 0.115] }, 'boxR');
  b.add('boxL', block(0.19, 0.082, 0.012, { bevel: 0.004 }), S.frame, { at: [x, y - 0.002, z + 0.162] }, 'boxR');
  b.add('boxL', merge([-TUBE, TUBE].map((dx) => [lathe([[0.041, -0.02], [0.047, -0.02], [0.047, 0.014], [0.041, 0.014]], 10, true), { at: [x + dx, y - 0.002, z + 0.17], rot: AFT }] as const)), MECH, {}, 'boxR');
  b.add('boxL', block(0.16, 0.06, 0.012, { bevel: 0.003 }), GRILLE, { at: [x, y - 0.004, z - 0.184] }, 'boxR');
  // Missile along +Z, laid out with the end of its nose at the mouth
  const shell = lathe([[0, -0.2], [0.034, -0.2], [0.036, -0.19], [0.036, -0.075]], 10, true);
  const cone = lathe([[0.0365, -0.075], [0.034, -0.045], [0.02, -0.012], [0.006, 0], [0, 0.001]], 10, true);
  for (const [part, dx] of [['shotL', TUBE], ['boxL', -TUBE]] as const) {
    const at: Vec3 = [x + dx, y - 0.002, MOUTH[2]];
    b.add(part, shell, MISSILE, { at, rot: AFT }, part.replace('L', 'R'));
    b.add(part, cone, NOSE, { at, rot: AFT }, part.replace('L', 'R'));
  }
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

  // Receiver between two armour shells under a painted cover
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
    ], 0.006), PALE, { at: [gx, gy, 0] }, 'gunR');
  }
  b.add('gunL', block(0.096, 0.024, 0.23, { bevel: 0.007 }), S.armor, { at: [gx, gy + 0.06, -0.005] }, 'gunR');
  b.add('gunL', block(0.03, 0.018, 0.09, { bevel: 0.005 }), S.hazard, { at: [gx, gy + 0.052, 0.19] }, 'gunR');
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