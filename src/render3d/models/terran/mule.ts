import type { BufferGeometry } from 'three';
import {
  block, blow, clamp01, coil, cylinder, gem, lerp, ModelBuilder, Pattern, S, smooth, tint,
  type AnimState, type Model, type Poses, type Vec3,
} from '../../kit';
import { armSolver, beam, bolts, box, DARK, fuse, HALF_PI, hide, hose, hull, louvres, MECH, PALE, piston } from './parts';
import { chance, hold, pulse } from './suitKit';
import { AMBER, CHIPS, chips, CRYSTAL, CRYSTAL_PALE, drillBit, grille, handle, shard, slab, YELLOW } from './workerParts';

/** Worn plant yellow, the largest patch of colour on the machine. */
const BODY = tint(YELLOW, 0xe89f16, { rough: 0.6, metal: 0.1, wear: 0.55, glow: 0.08 });
const BLACK = tint(S.frame, 0x14161a);
const LAMP = tint(S.lightWarm, 0xffd890, { glow: 2 });
const FLOOR = tint(S.steel, 0x8c8674, { metal: 0.2, rough: 0.8, wear: 0.8 });
const DEAD_LAMP = tint(S.glass, 0x2a2418);
const TOOTH = tint(S.steel, 0xb9c0c5, { metal: 0.8, rough: 0.32 });
const LINK = tint(S.gunmetal, 0x6d6e70, { metal: 0.45, rough: 0.6 });
const STRIPES = tint(YELLOW, 0xd9981c, { pattern: Pattern.Hazard });
const SPARK = tint(S.lightBlue, 0xbfe8ff, { glow: 5 });

/** Crawler: distance of a track from the middle, its width, distance of a wheel from the axis across, radius of the links, links on a wheel. */
const TRACK_X = 0.3;
const TRACK_W = 0.19;
const WHEEL_Z = 0.27;
const WHEEL_R = 0.14;
const LINKS = 6;
const PITCH = (WHEEL_R * Math.PI * 2) / LINKS;

/** The whole machine is drawn this much larger than it is modelled. */
const SIZE = 1.12;

/** The hull turns on this ring. */
const RING = 0.32;
const SHOULDER: Vec3 = [0.36, 0.56, 0.1];
const ELBOW: Vec3 = [0.475, 0.45, -0.1];
const FIST: Vec3 = [0.44, 0.425, 0.25];
/** From the wrist to the points of the drill and the claw. */
const TOOL = 0.3;

/**
 * Mining machine: a low yellow wedge with one slit of light across its brow, an open hopper behind it, and two long tracks. A drill on
 * the right arm and a claw on the left tear at the crystal by turns. The heavy plant beside the SCV, which is only a work suit.
 */
export function mule(): Model {
  const b = new ModelBuilder();
  b.part('base').part('front', [0, WHEEL_R, WHEEL_Z], 'base').part('back', [0, WHEEL_R, -WHEEL_Z], 'base').part('run', [0, 0, 0], 'base')
    .part('body', [0, RING, 0], 'base').part('lamps', [0, SLIT[1], SLIT[2]], 'body')
    .part('armL', SHOULDER, 'body').part('foreL', ELBOW, 'armL')
    .part('armR', mirror(SHOULDER), 'body').part('foreR', mirror(ELBOW), 'armR').part('drill', mirror(FIST), 'foreR')
    .part('ore', [0, HOPPER_FLOOR, HOPPER_Z], 'body').part('spark', [0, 0.45, 0.8], 'base');
  crawler(b);
  wedge(b);
  hopper(b);
  arm(b, 1, 'L');
  arm(b, -1, 'R');
  tools(b);
  load(b);
  return b.build({ height: 0.88, radius: 0.6, muzzles: [{ part: 'spark', at: [0, 0.45, 0.8] }] }, animate);
}

function mirror([x, y, z]: Vec3): Vec3 { return [-x, y, z]; }
const solveL = armSolver('armL', 'foreL', SHOULDER, ELBOW, FIST);
const solveR = armSolver('armR', 'foreR', mirror(SHOULDER), mirror(ELBOW), mirror(FIST));
const fraction = (v: number): number => v - Math.floor(v);
const hand = new Float64Array(3);

/** Seconds for one blow of each tool, and the parts of it: the arm is drawn back, it lands, it lets go. */
const ROUND = 1.3;
const RAISED = 0.4;
const LANDS = 0.5;
const LETS_GO = 0.68;
/** Where a mining tool lands, on the ground in front of the machine: the near side of a crystal. */
const FACE_Y = 0.46;
const HIT_X = 0.2;
const FACE_Z = 0.8;
/** The machine rolls this much closer to work. */
const CLOSER = 0.2;
/** Another unit is hit this much nearer than a crystal. */
const NEARER = 0.12;

function animate(p: Poses, s: AnimState): void {
  const { base, body, spark } = p;
  const go = smooth(s.move / 0.4);
  const still = 1 - go;
  const fight = s.combat * still;
  const work = s.work * (1 - s.combat) * still;
  const busy = Math.max(work, fight);
  // `alt` 0..1: worn out at the end of its time; `busy` 1..0: unpacking after the drop
  const tired = clamp01(s.alt) * (1 - busy);
  const idle = still * (1 - busy);
  const t = s.time;

  // --- Crawler: the links that touch the ground stay where they lie
  base.z = CLOSER * work;
  base.sx = base.sy = base.sz = SIZE;
  const travel = (s.stride + base.z) / SIZE;
  p.front.rx = p.back.rx = travel / WHEEL_R;
  p.run.z = -(travel / PITCH - Math.floor(travel / PITCH)) * PITCH;

  // --- Pounding: one arm drawn back while the other bites
  const punch = (offset: number): number => fraction(t / ROUND + s.seed + offset);
  const uL = punch(0);
  const uR = punch(0.5);
  const raise = (u: number): number => (u < RAISED ? smooth(u / RAISED) : u < LANDS ? 1 - ((u - RAISED) / (LANDS - RAISED)) ** 2 : 0);
  const land = (u: number): number => (u < RAISED ? 0 : u < LANDS ? ((u - RAISED) / (LANDS - RAISED)) ** 2 : 1 - smooth((u - LETS_GO) / (1 - LETS_GO)));
  const upL = work * raise(uL);
  const upR = Math.max(work * raise(uR), coil(s, 0.3));
  const hitL = work * land(uL);
  const hitR = Math.max(work * land(uR), blow(s, 0.35));
  const jolt = work * (pulse((uL - LANDS) * ROUND, 0.02, 0.16) + pulse((uR - LANDS) * ROUND, 0.02, 0.16)) + fight * pulse(s.sinceAttack - s.contactAt, 0.02, 0.16);
  const bite = (u: number): number => (u > LANDS && u < LETS_GO ? work : 0);
  const grind = Math.sin(t * 71) * 0.012;

  // --- Hull: heavy on its springs, leans into a start and swings behind a turn
  const surge = 4 * s.move * (1 - Math.min(1, s.move));
  const breath = Math.sin(t * 1.5 + s.seed * 9);
  const rock = Math.sin((s.stride / 1.25) * Math.PI * 2);
  const jog = Math.abs(Math.sin((s.stride / 1.25) * Math.PI * 2 + 0.6));
  // Now and then the hull slews to a new bearing and stops there
  const scan = t * 0.24 + s.seed * 5;
  const at = Math.floor(scan);
  const gaze = lerp(chance(at, s.seed), chance(at + 1, s.seed), smooth((scan - at) * 3)) - 0.5;
  body.y = 0.004 * breath * idle + 0.012 * (jog - 0.5) * go - 0.018 * jolt - 0.03 * tired;
  body.rx = 0.03 * go + 0.07 * surge + 0.05 * work + 0.05 * Math.max(hitL, hitR) - 0.06 * Math.max(upL, upR) + 0.1 * tired;
  body.ry = gaze * 0.6 * idle * (1 - tired) + 0.24 * (hitR - hitL) + 0.14 * (upL - upR) - s.turn * 0.05 * still + fight * Math.max(-0.8, Math.min(0.8, s.aim));
  body.rz = -s.turn * 0.025 * go + 0.02 * rock * go + 0.06 * tired;
  // The slit goes dark by fits when the power runs out
  hide(p, 'lamps', tired > 0 && Math.sin(t * 9) * Math.sin(t * 5.3) > 0.55 - tired * 0.5 ? 0 : 1);
  // The drill only turns to work
  p.drill.rz = busy > 0.02 ? -(t * 24) % (Math.PI * 2) : 0;

  // --- Wrists, in the rest space of the hull
  const cy = Math.cos(body.ry); const sy = Math.sin(body.ry);
  const cx = Math.cos(body.rx); const sx = Math.sin(body.rx);
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const up = i === 0 ? upL : upR;
    const hit = i === 0 ? hitL : hitR;
    const swing = side * rock * go;
    // Carried low beside the hull, a little differently on every machine, or drawn back for a blow
    let x = FIST[0];
    let y = FIST[1] + 0.008 * breath * idle * side + 0.07 * (s.seed - 0.5) * side * idle + 0.012 * swing + 0.05 * go - 0.14 * tired;
    let z = FIST[2] + 0.02 * swing - 0.03 * go + 0.03 * tired;
    x = lerp(x, 0.46, up); y = lerp(y, 0.66, up); z = lerp(z, 0.12, up);
    if (hit > 0) {
      // The point on the crystal, taken back through the size and the turn and lean of the hull
      const wx = (side * HIT_X) / SIZE;
      const wy = FACE_Y / SIZE + 0.05 * (i - 0.5) + grind * bite(i === 0 ? uL : uR) - RING - body.y;
      const wz = (FACE_Z - NEARER * fight) / SIZE - TOOL + 0.02;
      const ax = wx * cy - wz * sy;
      const az = wx * sy + wz * cy;
      x = lerp(x, ax * side, hit);
      y = lerp(y, wy * cx + az * sx + RING, hit);
      z = lerp(z, az * cx - wy * sx, hit);
    }
    hand[0] = x * side; hand[1] = y; hand[2] = z;
    (i === 0 ? solveL : solveR)(p, hand, side * 0.5, -0.35 + 0.5 * up, -1);
  }

  hide(p, 'ore', s.cargo > 0 ? 1 : 0);
  p.ore.y = 0.005 * rock * go;
  const flash = Math.max(bite(uL), bite(uR), hitR > 0.98 ? fight : 0);
  hide(p, 'spark', flash > 0.5 ? (0.45 + 0.3 * Math.abs(Math.sin(t * 47))) * (1 + 0.8 * jolt) : 0);
  spark.x = (bite(uL) > 0 ? HIT_X : -HIT_X) / SIZE;
  spark.y = FACE_Y / SIZE - 0.45;
  spark.z = (FACE_Z - NEARER * fight) / SIZE - 0.8;
  spark.rz = Math.floor(t * 24) * 1.7;

  if (s.busy > 0) unfold(p, 1 - clamp01(s.busy));
  if (s.death > 0) die(p, s);
}

/** Comes out of its pod drawn in: the hull rises off the crawler, the arms unfold, then the slit lights up. */
function unfold(p: Poses, t: number): void {
  const rise = smooth(t / 0.4);
  const open = smooth((t - 0.2) / 0.45);
  p.body.y = lerp(-0.1, p.body.y, rise) + 0.03 * Math.sin(open * Math.PI);
  p.body.ry *= open;
  for (const limb of [p.armL, p.armR]) { limb.rx = lerp(0.35, limb.rx, open); limb.rz *= open; limb.ry *= open; }
  for (const limb of [p.foreL, p.foreR]) { limb.rx = lerp(-1.6, limb.rx, open); limb.rz *= open; limb.ry *= open; }
  if (t < 0.7 && !(t > 0.6 && Math.sin(t * 160) > 0)) hide(p, 'lamps', 0);
}

/** The ring gives way at once and the hull drops between the tracks; top-heavy as it is, it rolls over onto its roof, crushed, with the tracks in the air. */
function die(p: Poses, s: AnimState): void {
  const { base, body } = p;
  const drop = clamp01(s.death / 0.1) ** 2;
  const bump = pulse(s.death - 0.1, 0.04, 0.2);
  const settle = smooth((s.death - 0.12) / 0.5);
  hide(p, 'spark', 0);
  hide(p, 'lamps', s.death < 0.1 && Math.sin(s.death * 150) > 0 ? 1 : 0);
  base.z = 0;
  const side = s.seed < 0.5 ? 1 : -1;
  const over = clamp01((s.death - 0.05) / 0.33) ** 1.5;
  const jar = pulse(s.death - 0.38, 0.03, 0.16);
  base.x = side * 0.1 * over;
  base.y = -0.03 * drop + 0.56 * smooth(over * 1.2) - 0.04 * settle;
  base.sy = SIZE * (1 - 0.28 * settle);
  base.rz = side * (0.06 * jar - 2.8 * over);
  body.x = 0.05 * settle;
  body.z = 0.12 * settle;
  body.y = -0.1 * drop + 0.03 * bump - 0.02 * settle;
  body.rx = 0.05 * drop + 0.11 * settle;
  body.rz = -0.06 * settle;
  body.ry = 0.2 * settle;
  // The empty box and the hull cave in
  body.sy = 1 - 0.1 * drop - 0.28 * settle;
  for (const side of [1, -1]) {
    const arm = side > 0 ? p.armL : p.armR;
    const fore = side > 0 ? p.foreL : p.foreR;
    arm.rx = 0.12 * drop + 0.2 * settle;
    arm.ry = side * 0.25 * settle;
    arm.rz = side * 0.12 * settle + 0.09 * settle;
    fore.rx = 0.06 * drop - 0.1 * bump + 0.12 * settle;
    fore.ry = side * 0.35 * settle;
    fore.rz = 0;
  }
}

function crawler(b: ModelBuilder): void {
  // Both tracks share their wheels: a drum with six broad cleats, one for every link
  const cleat = box(TRACK_W, 0.034, PITCH * 0.56);
  const ring = fuse(Array.from({ length: LINKS }, (_, i) => {
    const a = ((i + 0.5) / LINKS) * Math.PI * 2;
    return [cleat, { at: [0, Math.cos(a) * (WHEEL_R - 0.017), Math.sin(a) * (WHEEL_R - 0.017)] as Vec3, rot: [a, 0, 0] as Vec3 }] as const;
  }));
  for (const [part, z] of [['front', WHEEL_Z], ['back', -WHEEL_Z]] as const) {
    b.add(part, ring, LINK, { at: [TRACK_X, WHEEL_R, z] }, true);
    b.add(part, cylinder(WHEEL_R - 0.024, WHEEL_R - 0.024, TRACK_W * 0.9, 12, 0).rotateZ(HALF_PI), BLACK, { at: [TRACK_X, WHEEL_R, z] }, true);
    b.add(part, cylinder(0.05, 0.075, 0.03, 6, 0).rotateZ(-HALF_PI), BODY, { at: [TRACK_X + TRACK_W / 2, WHEEL_R, z] }, true);
  }
  const lying = [-1.5, -0.5, 0.5, 1.5].map((k) => k * PITCH);
  b.add('run', fuse(lying.map((z) => [cleat, { at: [TRACK_X, 0.017, z] as Vec3 }] as const)), LINK, {}, true);

  // Road wheels and their bolts in the side frame
  b.add('base', fuse([-0.12, 0, 0.12].map((z) => [cylinder(0.036, 0.036, 0.02, 8, 0).rotateZ(HALF_PI), { at: [TRACK_X + TRACK_W / 2 + 0.018, 0.12, z] as Vec3 }] as const)), BLACK, {}, true);
  b.add('base', fuse([-0.12, 0, 0.12].map((z) => [cylinder(0.014, 0.014, 0.034, 6, 0).rotateZ(HALF_PI), { at: [TRACK_X + TRACK_W / 2 + 0.018, 0.12, z] as Vec3 }] as const)), PALE, {}, true);
  // Side frame that covers the return run, belly, and flat mudguards in team colour with a black edge
  b.add('base', box(TRACK_W * 0.86, 0.17, WHEEL_Z * 2), BLACK, { at: [TRACK_X, 0.115, 0] }, true);
  b.add('base', hull([[-0.2, 0.08], [0.2, 0.08], [0.27, 0.15], [0.2, 0.21], [-0.2, 0.21], [-0.27, 0.15]], 0.03, { bevel: 0.008 }), BODY, { at: [TRACK_X + TRACK_W / 2, 0, 0] }, true);
  b.add('base', block(0.42, 0.17, 0.62, { bevel: 0.02 }), DARK, { at: [0, 0.19, 0] });
  const guard = hull([[-0.45, 0.19], [-0.36, 0.292], [0.36, 0.292], [0.45, 0.19], [0.47, 0.2], [0.385, 0.325], [-0.385, 0.325], [-0.47, 0.2]], TRACK_W + 0.03, { bevel: 0.008 });
  b.add('base', guard, S.armor, { at: [TRACK_X + 0.008, 0, 0] }, true);
  b.add('base', cylinder(0.21, 0.23, 0.06, 14, 0), MECH, { at: [0, 0.31, 0] });
  // Treads to climb on, bolts, tow hooks
  b.add('base', fuse([-0.3, 0.3].map((z) => [louvres(0.13, 0.1, 3, 0.02), { at: [TRACK_X + 0.02, 0.334, z] as Vec3 }] as const)), BLACK, {}, true);
  b.add('base', bolts([[-0.08, 0.325, -0.36], [0.09, 0.325, -0.36], [-0.08, 0.325, 0.36], [0.09, 0.325, 0.36]], 0.012), PALE, { at: [TRACK_X + 0.008, 0, 0] }, true);
  b.add('base', block(0.05, 0.05, 0.08, { bevel: 0.01 }), MECH, { at: [0.13, 0.19, 0.33] }, true);
}

/** Middle of the slit of light, on the slope of the wedge. */
const SLOPE = 0.62;
const SLIT: Vec3 = [0, 0.555, 0.365];
const HOPPER_Z = -0.25;
const HOPPER_FLOOR = 0.57;

function wedge(b: ModelBuilder): void {
  const slope = (g: BufferGeometry, down: number, out: number, x = 0): readonly [BufferGeometry, { at: Vec3; rot: Vec3 }] => [g, {
    at: [x, SLIT[1] - Math.sin(SLOPE) * down + Math.cos(SLOPE) * out, SLIT[2] + Math.cos(SLOPE) * down + Math.sin(SLOPE) * out], rot: [SLOPE, 0, 0],
  }];
  // Low wedge: blunt nose, long slope, flat roof
  b.add('body', hull([[-0.1, 0.35], [0.36, 0.35], [0.45, 0.4], [0.45, 0.49], [0.15, 0.705], [-0.1, 0.705]], 0.56, { bevel: 0.022, top: 0.86 }), BODY);
  // Ram across the nose with warning stripes, a black lip under it
  b.add('body', block(0.62, 0.1, 0.07, { bevel: 0.014 }), STRIPES, { at: [0, 0.43, 0.455] });
  b.add('body', block(0.5, 0.05, 0.1, { bevel: 0.012 }), BLACK, { at: [0, 0.365, 0.42] });
  // Slit of light in a black band, under a steel brow
  b.add('body', fuse([slope(box(0.5, 0.03, 0.085), 0.0, 0.006)]), BLACK);
  b.add('body', fuse([slope(box(0.42, 0.012, 0.03), 0.004, 0.018)]), DEAD_LAMP);
  b.add('lamps', fuse([slope(box(0.425, 0.012, 0.034), 0.004, 0.02)]), LAMP);
  b.add('body', fuse([slope(block(0.53, 0.05, 0.045, { bevel: 0.01 }), -0.062, 0.018)]), MECH);
  // Guard bars over the slit
  b.add('body', fuse([-0.14, 0, 0.14].map((x) => slope(box(0.022, 0.035, 0.09), 0.006, 0.02, x))), MECH);
  // Black hazard edges down both sides of the slope, bolts on the armour and the ram
  b.add('body', fuse([slope(box(0.03, 0.018, 0.17), -0.165, 0.004, 0.215), slope(box(0.03, 0.018, 0.17), -0.165, 0.004, -0.215)]), BLACK);
  b.add('body', fuse([-0.12, 0.12].flatMap((x) => [-0.225, -0.105].map((d) => slope(cylinder(0.012, 0.014, 0.012, 6, 0), d, 0.03, x)))), PALE);
  b.add('body', bolts([[0.27, 0, 0], [0.09, 0, 0]], 0.014, 0.012).rotateX(HALF_PI), PALE, { at: [0, 0.43, 0.49] }, true);
  // Team-coloured armour over the slope and the roof
  b.add('body', fuse([slope(block(0.3, 0.03, 0.15, { bevel: 0.01 }), -0.165, 0.01)]), S.armor);
  b.add('body', block(0.3, 0.03, 0.19, { bevel: 0.01 }), S.armor, { at: [0, 0.71, 0.03] });
  // Hatch with a handle, and a coil of hose beside it
  b.add('body', block(0.13, 0.03, 0.11, { bevel: 0.01 }), MECH, { at: [0, 0.725, 0.03] });
  b.add('body', handle(0.08, 0.025, 0.006), BLACK, { at: [0, 0.738, 0.03] });
  b.add('body', louvres(0.07, 0.16, 5, 0.022), BLACK, { at: [0.19, 0.709, 0.02] }, true);
  b.add('body', hose([[0.2, 0.7, -0.07], [0.29, 0.735, -0.03], [0.33, 0.7, 0.03], [0.34, 0.64, 0.06]], 0.02, 6, 6), S.rubber, {}, true);
  // Cheeks: hatch and vents
  b.add('body', block(0.03, 0.1, 0.16, { bevel: 0.01 }), BLACK, { at: [0.268, 0.44, 0.27], rot: [0, 0, 0.1] }, true);
  b.add('body', cylinder(0.12, 0.13, 0.1, 8, 0.012).rotateZ(-HALF_PI), DARK, { at: [0.28, SHOULDER[1], SHOULDER[2]] }, true);
}

/** Open box behind the hull, wider at the top, with a striped rim. */
function hopper(b: ModelBuilder): void {
  const z = HOPPER_Z;
  b.add('body', block(0.42, 0.18, 0.34, { bevel: 0.02 }), DARK, { at: [0, 0.42, z] });
  b.add('body', slab(0.3, 0.1, 0.02), BLACK, { at: [0, 0.42, z - 0.175] });
  b.add('body', fuse([[grille(0.28, 0.09, 3), { rot: [0, Math.PI, 0] }]]), PALE, { at: [0, 0.42, z - 0.188] });
  b.add('body', slab(0.47, 0.01, 0.36), FLOOR, { at: [0, HOPPER_FLOOR + 0.015, z] });
  b.add('body', block(0.035, 0.26, 0.4, { bevel: 0.008 }), BODY, { at: [0.268, 0.61, z], rot: [0, 0, -0.16] }, true);
  b.add('body', block(0.56, 0.26, 0.035, { bevel: 0.008 }), BODY, { at: [0, 0.61, z - 0.2], rot: [-0.16, 0, 0] });
  b.add('body', fuse([-0.11, 0.11].map((d) => [block(0.03, 0.22, 0.04, { bevel: 0.006 }), { at: [0.295, 0.6, z + d] as Vec3, rot: [0, 0, -0.16] as Vec3 }] as const)), BLACK, {}, true);
  b.add('body', block(0.06, 0.035, 0.47, { bevel: 0.008 }), BODY, { at: [0.29, 0.745, z - 0.005] }, true);
  b.add('body', block(0.64, 0.035, 0.06, { bevel: 0.008 }), STRIPES, { at: [0, 0.745, z - 0.225] });
  b.add('body', block(0.075, 0.045, 0.075, { bevel: 0.008 }), BLACK, { at: [0.29, 0.745, z - 0.225] }, true);
  b.add('body', block(0.075, 0.045, 0.06, { bevel: 0.008 }), BLACK, { at: [0.29, 0.745, z + 0.2] }, true);
  // Rams that tip the box, and the ribs inside it
  const [sleeve, shaft] = piston([0.25, 0.36, z + 0.1], [0.285, 0.66, z - 0.14], 0.026);
  b.add('body', sleeve, DARK, { at: [0.045, 0, 0] }, true);
  b.add('body', shaft, PALE, { at: [0.045, 0, 0] }, true);
  b.add('body', fuse([-0.09, 0.03].map((d) => [box(0.02, 0.2, 0.03), { at: [0.246, 0.62, z + d] as Vec3, rot: [0, 0, -0.16] as Vec3 }] as const)), MECH, {}, true);
  b.add('body', slab(0.07, 0.03, 0.02), AMBER, { at: [0.2, 0.42, z - 0.18] }, true);
}

function arm(b: ModelBuilder, side: 1 | -1, n: 'L' | 'R'): void {
  const at = ([x, y, z]: Vec3): Vec3 => [x * side, y, z];
  const upper = `arm${n}`;
  const fore = `fore${n}`;
  // Shoulder: a square yellow housing with a team-coloured lid
  b.add(upper, block(0.13, 0.2, 0.23, { bevel: 0.025 }), BODY, { at: at([SHOULDER[0] + 0.045, SHOULDER[1] + 0.02, SHOULDER[2]]) });
  b.add(upper, block(0.145, 0.035, 0.2, { bevel: 0.01 }), S.armor, { at: at([SHOULDER[0] + 0.05, SHOULDER[1] + 0.13, SHOULDER[2]]) });
  b.add(upper, cylinder(0.06, 0.06, 0.02, 8, 0).rotateZ(HALF_PI), BLACK, { at: at([SHOULDER[0] + 0.115, SHOULDER[1] + 0.02, SHOULDER[2]]) });
  b.add(upper, beam(at([SHOULDER[0] + 0.05, SHOULDER[1] - 0.02, 0.06]), at(ELBOW), 0.1, 0.11, { bevel: 0.014 }), MECH);

  // Forearm: a square boom with a ram along its top
  const from = at(ELBOW);
  const to = at(FIST);
  b.add(fore, cylinder(0.075, 0.075, 0.15, 10, 0).rotateZ(HALF_PI), DARK, { at: from });
  b.add(fore, beam([from[0], from[1], from[2] + 0.04], [to[0], to[1], to[2] - 0.05], 0.14, 0.14, { bevel: 0.02 }), BODY);
  b.add(fore, beam([from[0], from[1] + 0.07, from[2] + 0.1], [to[0], to[1] + 0.075, to[2] - 0.07], 0.146, 0.03, { bevel: 0.006 }), BLACK);
  const [sleeve, shaft] = piston([from[0], from[1] + 0.105, from[2] + 0.02], [to[0], to[1] + 0.09, to[2] - 0.02], 0.026);
  b.add(fore, sleeve, MECH);
  b.add(fore, shaft, PALE);
  b.add(fore, hose([[from[0] - 0.05 * side, from[1] + 0.07, from[2]], [(from[0] + to[0]) / 2 - 0.07 * side, from[1] + 0.13, 0.08], [to[0] - 0.06 * side, to[1] + 0.06, to[2] - 0.05]], 0.016, 7, 6), S.rubber);
  b.add(fore, block(0.02, 0.07, 0.15, { bevel: 0.005 }), S.armorDark, { at: [(ELBOW[0] + 0.06) * side, ELBOW[1] - 0.01, 0.08], rot: [0.05, -0.1 * side, 0] });
  b.add(fore, bolts([[0, 0, 0]], 0.03, 0.016).rotateZ(-HALF_PI * side), PALE, { at: [from[0] + 0.076 * side, from[1], from[2]] });
}

function tools(b: ModelBuilder): void {
  // Right: screw drill in a thick collar
  const [x, y, z] = mirror(FIST);
  b.add('foreR', cylinder(0.105, 0.09, 0.09, 10, 0.012).rotateX(HALF_PI), DARK, { at: [x, y, z - 0.03] });
  b.add('drill', drillBit(0.1, TOOL - 0.01, 4, 10), TOOTH, { at: [x, y, z + 0.01] });
  // Left: two hooked jaws that close from the sides
  const [cx, cy, cz] = FIST;
  b.add('foreL', block(0.2, 0.13, 0.09, { bevel: 0.016 }), DARK, { at: [cx, cy, cz - 0.01] });
  for (const side of [1, -1]) {
    const jaw = hull([[0, 0.02], [0.1, 0.055], [0.19, 0.05], [TOOL, 0.0], [0.24, 0.085], [0.14, 0.13], [0.02, 0.115]], 0.1, { bevel: 0.01 });
    b.add('foreL', jaw.rotateZ(-HALF_PI * side), TOOTH, { at: [cx, cy, cz] });
  }
  b.add('foreL', cylinder(0.03, 0.03, 0.14, 8, 0), BLACK, { at: [cx + 0.07, cy, cz + 0.045] });
  b.add('foreL', cylinder(0.03, 0.03, 0.14, 8, 0), BLACK, { at: [cx - 0.07, cy, cz + 0.045] });
}

/** The load: the hopper heaped with crystal. */
function load(b: ModelBuilder): void {
  const lumps: ReadonlyArray<readonly [Vec3, Vec3, number, number]> = [
    [[0.02, 0.2, 0.0], [0.15, 0, 0.12], 0.12, 0.46], [[0.15, 0.15, 0.05], [0.3, 0.5, -0.5], 0.09, 0.36], [[-0.14, 0.15, 0.05], [0.3, 0.2, 0.5], 0.095, 0.38],
    [[0.12, 0.13, -0.09], [-0.5, 0.3, -0.35], 0.085, 0.34], [[-0.1, 0.14, -0.09], [-0.5, 0, 0.35], 0.09, 0.34],
  ];
  lumps.forEach(([at, rot, r, h], i) => {
    b.add('ore', shard(r, h), i % 2 ? CRYSTAL_PALE : CRYSTAL, { at: [at[0], HOPPER_FLOOR + at[1], HOPPER_Z + at[2]], rot });
  });
  b.add('spark', gem(0.04, 0), SPARK, { at: [0, 0.45, 0.8] });
  b.add('spark', chips(0.075, 0.1), CHIPS, { at: [0, 0.45, 0.8] });
}
