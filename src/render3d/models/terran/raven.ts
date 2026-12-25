import {
  blow, block, clamp01, coil, cylinder, horn, lathe, lerp, ModelBuilder, recoil, ring, S, smooth, sphere, TAU, tint, type AnimState, type Model, type Poses, type Surface,
  type Vec3,
} from '../../kit';
import { AFT, blink, burn, engine, hull, louvres, merge, PALE, row, wing } from './airkit';
import { arc, boltCircle, spokes } from './arcs';
import { flight, plunge, wander, type Handling } from './flightMotion';
import { armSolver, hide, MECH } from './parts';
import { chance, hold, pulse } from './suitKit';
import { bump, rock, scan } from './tankMotion';

const SIDE: Vec3 = [0, 0, Math.PI / 2];
/** Pod centre line. */
const PX = 0.47;
/** Radar pivot and how far the bowl leans forward from straight up. */
const DISH: Vec3 = [0, 0.345, -0.07];
const LEAN = 0.26;
/** The bowl is the sign of the Raven: a white disc wider than its hull, open to the sky, so that the game camera always sees into it. */
const WIDE = 1.75;
const DEEP = 1.75;
/** Middle of the bowl, a step darker, so that it looks hollow from high above. */
const HOLLOW = tint(S.hull, 0x8d979e, { metal: 0.15, rough: 0.6, wear: 0.25 });
const SWEEP = tint(S.lightBlue, 0x35b8ff, { glow: 1.6 });
const REFLECTOR = tint(S.hull, 0xd9dcdb, { metal: 0.05, rough: 0.62, wear: 0.25 });
/** The bowl sits this far in front of its axle. */
const BOWL = 0.036;
/** Smoked optics, near black until the light catches them. */
const GLASS: Surface = { color: 0x0d2a3a, metal: 0.5, rough: 0.07, glow: 0.05 };
/** Softly lit optics behind the main lens. */
const IRIS: Surface = { color: 0x48b4ff, metal: 0, rough: 0.3, glow: 1.5 };

/** From the bowl's own frame (Y along its axis) to model space. */
function onDish(x: number, y: number, z: number): Vec3 {
  y += BOWL;
  return [DISH[0] + x, DISH[1] + y * Math.cos(LEAN) - z * Math.sin(LEAN), DISH[2] + y * Math.sin(LEAN) + z * Math.cos(LEAN)];
}

/** Light and nervous: it answers at once and settles quickly. */
const HANDLING: Handling = { lean: 0.24, pitch: 0.14, leanKick: 1.9, pitchKick: 0.6, bank: 0.06, bankFast: 0.14, stiff: 62, damp: 6.5, rotor: 0 };
const SHOULDER: Vec3 = [0.15, -0.105, 0.2];
const ELBOW: Vec3 = [0.27, -0.125, 0.33];
const WRIST: Vec3 = [0.225, -0.13, 0.54];
/** Middle of the lens, and the packed turret in its cradle. */
const LENS: Vec3 = [0, 0.022, 0.5];
const LENS_ROT: Vec3 = [Math.PI / 2 - 0.22, 0, 0];
const CRATE: Vec3 = [0, -0.255, -0.08];
/** Death: engines cut out at once, for good at the first mark, and it hits the ground at the second. */
const DEAD_STICK = 0.32;
const IMPACT = 0.72;

const other = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];

/**
 * Unmanned detector and support craft: a cluster of lenses for a head, a great white radar bowl turning on its back, two
 * outrigger pods with feathered wings, small tool arms, and a turret fabricator under the belly.
 */
export function raven(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('dish', DISH, 'body')
    .part('eye', [0, 0.02, 0.32], 'body')
    .part('iris', LENS, 'eye')
    .part('armL', SHOULDER, 'body')
    .part('armR', other(SHOULDER), 'body')
    .part('foreL', ELBOW, 'armL')
    .part('foreR', other(ELBOW), 'armR')
    .part('clawL', WRIST, 'foreL')
    .part('clawR', other(WRIST), 'foreR')
    .part('podL', [PX, 0.03, -0.08], 'body')
    .part('podR', [-PX, 0.03, -0.08], 'body')
    .part('wingL', [PX + 0.07, 0.04, -0.1], 'podL')
    .part('wingR', [-PX - 0.07, 0.04, -0.1], 'podR')
    .part('fireL', [PX, 0.03, -0.42], 'podL')
    .part('fireR', [-PX, 0.03, -0.42], 'podR')
    .part('tail', [0, 0.05, -0.48], 'body')
    .part('bay', [0, -0.16, -0.08], 'body')
    .part('crate', CRATE, 'body')
    .part('strobeL', [PX, 0.124, -0.29], 'podL')
    .part('strobeR', [-PX, 0.124, -0.29], 'podR');

  core(b);
  head(b);
  radar(b);
  pods(b);
  arms(b);
  crate(b);

  const reachL = armSolver('armL', 'foreL', SHOULDER, ELBOW, WRIST);
  const reachR = armSolver('armR', 'foreR', other(SHOULDER), other(ELBOW), other(WRIST));
  const handL = new Float64Array(3);
  const handR = new Float64Array(3);
  /** Move both hands towards a place given for the left one, by `k`. */
  const both = (x: number, y: number, z: number, k: number): void => {
    handL[0] += (x - handL[0]) * k; handL[1] += (y - handL[1]) * k; handL[2] += (z - handL[2]) * k;
    handR[0] += (-x - handR[0]) * k; handR[1] += (y - handR[1]) * k; handR[2] += (z - handR[2]) * k;
  };
  const toward = (hand: Float64Array, x: number, y: number, z: number, k: number): void => {
    hand[0] += (x - hand[0]) * k; hand[1] += (y - hand[1]) * k; hand[2] += (z - hand[2]) * k;
  };

  return b.build({
    height: 0.6, radius: 0.66, hover: 2.7,
    muzzles: [{ part: 'eye', at: [0, 0.03, 0.56] }, { part: 'bay', at: [0, -0.26, -0.08] }],
    exhausts: [{ part: 'podL', at: [PX, 0.03, -0.47] }, { part: 'podR', at: [-PX, 0.03, -0.47] }],
  }, (p, s) => {
    const { body, eye, iris, dish, podL, podR, wingL, wingR } = p;
    const f = flight(s, HANDLING);
    const t = s.time;
    const still = 1 - s.move;
    const ready = smooth(s.combat);
    const dropping = s.alt > 0 && s.alt < 1 ? s.alt : 0;
    const free = 1 - ready;
    const relaxed = still * free * (dropping > 0 ? 0 : 1);

    // Casting: draws itself back behind the lens, throws its whole weight forward as the bolt leaves, and is pushed off
    const drawn = coil(s);
    const thrown = blow(s, 0.35);
    const shove = recoil(s, 0.5);

    // Hover: never drifts, it corrects. Short hops from one spot to the next, each with a puff from the pods
    const hopX = scan(t, 0.75, 0.2);
    const hopZ = scan(t + 40, 0.95, 0.22);
    const hopY = scan(t + 90, 0.6, 0.24);
    body.x = hopX * 0.032 * still;
    body.z = hopZ * 0.035 * still - drawn * 0.07 + thrown * 0.05 - shove * 0.08;
    body.y = hopY * 0.026 * (1 - s.move * 0.5) + wander(t, 1.4, s.seed * 6) * 0.018 + drawn * 0.03;
    body.rx = f.pitch + hopZ * 0.035 * still - drawn * 0.14 + thrown * 0.16 - shove * 0.1;
    body.rz = f.roll - hopX * 0.06 * still;
    body.ry = scan(t + 17, 1.3, 0.3) * 0.07 * relaxed;

    // Head: looks into a turn first; on its own it stares, cocks and refocuses
    let lookY = scan(t + 5, 0.8, 0.16) * 0.55;
    let lookX = scan(t + 63, 1.1, 0.16) * 0.2 - 0.02;
    let cock = scan(t + 29, 1.7, 0.2) * 0.22;
    const focus = scan(t + 11, 0.55, 0.1);
    let sweep = t * 0.9 + s.seed * 6;

    // Hands: held out and fiddling in the hover, folded under the hull in flight
    const tuck = smooth(s.move * 1.4) * free;
    const fuss = 1 - tuck;
    both(0.235, -0.185, 0.46, 1);
    handL[0] += wander(t, 1.3, 1) * 0.03 * fuss; handL[1] += wander(t, 1.7, 2) * 0.03 * fuss; handL[2] += wander(t, 1.1, 3) * 0.035 * fuss;
    handR[0] += wander(t, 1.2, 5) * 0.03 * fuss; handR[1] += wander(t, 1.6, 7) * 0.03 * fuss; handR[2] += wander(t, 1.0, 8) * 0.035 * fuss;
    let twistL = scan(t + 71, 0.7, 0.25) * 1.6;
    let twistR = scan(t + 83, 0.6, 0.25) * 1.6;
    let gripL = 1 + Math.max(0, scan(t + 13, 0.5, 0.12)) * 0.45;
    let gripR = 1 + Math.max(0, scan(t + 51, 0.45, 0.12)) * 0.45;

    let peer = 0;
    // Idle habits, one at a time
    if (relaxed > 0.01) {
      const slot = t / 4.6 + s.seed * 17;
      const n = Math.floor(slot);
      const u = slot - n;
      const pick = chance(n, s.seed);
      const ease = hold(u, 0.16) * relaxed;
      if (pick < 0.46) {
        // One hand holds still and shows its claw, the other tests every finger, then they swap
        const swap = u > 0.5;
        const v = swap ? u * 2 - 1 : u * 2;
        const near = hold(u, 0.12) * relaxed;
        const tap = Math.max(0, Math.sin(v * TAU * 3)) * smooth(v / 0.2) * smooth((1 - v) / 0.15);
        const side = swap ? -1 : 1;
        const shown = swap ? handL : handR;
        const busy = swap ? handR : handL;
        toward(shown, -side * 0.055, -0.13, 0.535, near);
        toward(busy, side * (0.055 - tap * 0.045), -0.095 - tap * 0.015, 0.545, near);
        const turned = Math.floor(v * 3) * 2.094 + smooth((v * 3 - Math.floor(v * 3)) / 0.3) * 2.094;
        if (swap) { twistL = lerp(twistL, turned, near); gripR = lerp(gripR, 1.5 - tap * 0.6, near); } else { twistR = lerp(twistR, turned, near); gripL = lerp(gripL, 1.5 - tap * 0.6, near); }
        peer = near * 0.05; lookX = lerp(lookX, 0.42, near); lookY = lerp(lookY, -side * 0.1, near); cock = lerp(cock, side * 0.2, near);
      } else if (pick < 0.66) {
        // Wipes its own lens
        const rub = Math.sin(u * TAU * 4);
        toward(handL, 0.035 + rub * 0.04, -0.045 + Math.cos(u * TAU * 4) * 0.02, 0.575, ease);
        gripL = lerp(gripL, 0.75, ease);
        lookX = lerp(lookX, 0.12, ease); lookY = lerp(lookY, 0, ease); cock = lerp(cock, 0.12 + rub * 0.05, ease);
      } else if (pick < 0.84) {
        // The radar has found something: it swings back and forth over it, and the head goes along
        const found = Math.sin(u * TAU * 2) * 0.5;
        const back = sweep - TAU * Math.round(sweep / TAU);
        sweep = lerp(back, found, ease);
        lookY = lerp(lookY, found, ease); lookX = lerp(lookX, -0.15, ease);
      }
    }
    both(0.205, -0.185, 0.03, tuck);

    // Dropping a turret: take it out of the cradle, swing it forward, let go and spring back
    let load = 0;
    if (dropping > 0) {
      const u = dropping;
      const grab = smooth(u / 0.18) * (1 - smooth((u - 0.74) / 0.26));
      const swing = smooth((u - 0.24) / 0.22);
      const gone = clamp01((u - 0.5) / 0.32);
      const open = smooth((u - 0.48) / 0.07);
      load = smooth((u - 0.02) / 0.1) * (1 - smooth((gone - 0.75) / 0.25));
      const sink = 1 - smooth(u / 0.16);
      const cy = CRATE[1] + sink * 0.1 - swing * 0.06;
      const cz = CRATE[2] + 0.02 + swing * 0.32;
      p.crate.y = cy - CRATE[1] - gone * gone * 2.1;
      p.crate.z = cz - CRATE[2] + gone * 0.7;
      p.crate.rx = gone * 0.6;
      both(0.14 + open * 0.13, cy + 0.03 + open * 0.07, cz + open * 0.16, grab);
      gripL = gripR = 0.85 + open * 0.8;
      twistL = twistR = 0;
      const heave = bump(u, 0.46, 0.9);
      body.rx += bump(u, 0.04, 0.5) * 0.2 - heave * 0.16;
      body.y += heave * 0.1 - bump(u, 0.05, 0.5) * 0.05;
      p.bay.y = -bump(u, 0.02, 0.4) * 0.05;
      lookX = lerp(lookX, 0.5, grab); lookY *= 1 - grab; cock *= 1 - grab;
    }
    hide(p, 'crate', load * 1.35);

    // Casting pose: radar and lens on the target, hands spread, wings up
    const aim = Math.max(-0.7, Math.min(0.7, s.aim));
    both(0.3 + thrown * 0.03, -0.1 - drawn * 0.05, 0.36 - drawn * 0.1 + thrown * 0.12, ready);
    reachL(p, handL, 1, -0.45, -0.35);
    reachR(p, handR, -1, -0.45, -0.35);
    p.clawL.rz = twistL + ready * t * 5;
    p.clawR.rz = -twistR - ready * t * 5;
    p.clawL.sx = p.clawL.sy = gripL + ready * 0.4;
    p.clawR.sx = p.clawR.sy = gripR + ready * 0.4;

    dish.ry = ready > 0 ? lerp(sweep - TAU * Math.round((sweep - aim) / TAU), aim, ready) : sweep;
    eye.ry = lerp(lookY * (0.35 + still * 0.65) + s.turn * 0.17, aim, ready);
    eye.rx = lookX * free + drawn * 0.12 - body.rx * 0.6;
    eye.rz = cock * free * (0.3 + still * 0.7);
    eye.z = -peer - drawn * 0.045 + thrown * 0.035 - shove * 0.03;
    // The iris hunts for focus, shuts to a point before the bolt and bursts open with it
    iris.sx = iris.sy = lerp(1 + focus * 0.28, 0.45 + thrown * 1.25, ready);

    // Pods point their thrust where it is needed; wings fold with speed and flare to brake
    const puff = hopZ * 0.16;
    podL.rx = -0.22 + f.lean + s.turn * 0.13 + (puff + hopX * 0.09) * still + drawn * 0.18 - thrown * 0.2;
    podR.rx = -0.22 + f.lean - s.turn * 0.13 + (puff - hopX * 0.09) * still + drawn * 0.18 - thrown * 0.2;
    const brake = Math.max(0, s.move * HANDLING.lean - f.lean) * 1.8;
    const flare = Math.min(0.5, brake) + drawn * 0.4 - thrown * 0.15 + 0.1 * ready;
    const ruffle = Math.sin(t * 1.5 + s.seed * 7) * 0.045 * still;
    wingL.ry = s.move * 0.36 - brake * 0.5; wingR.ry = -wingL.ry;
    wingL.rz = ruffle + flare - s.move * 0.06 + hopX * 0.05 * still;
    wingR.rz = -ruffle - flare + s.move * 0.06 + hopX * 0.05 * still;
    p.tail.ry = f.trail * 0.09;
    p.tail.rx = -f.pitchV * 0.05 + hopY * 0.08 * still + brake * 0.5;
    p.tail.rz = f.trail * 0.06;
    p.bay.ry = t * 0.5;

    burn(p.fireL, s, 0);
    burn(p.fireR, s, 3);
    p.fireL.sz *= 1 + Math.abs(f.leanV) * 0.1;
    p.fireR.sz *= 1 + Math.abs(f.leanV) * 0.1;
    if (s.death > 0) sputter(p, s);
    blink(p.strobeL, s.time, 1.5, 0.16);
    blink(p.strobeR, s.time, 1.5, 0.16, 0.2);
  });
}

/** The engines cough: it sags, catches itself twice, then they are dead and it drops with its arms in the air. */
function sputter(p: Poses, s: AnimState): void {
  const d = s.death;
  const { body, podL, podR, dish, eye } = p;
  const fall = plunge(d - DEAD_STICK, IMPACT - DEAD_STICK);
  const down = smooth((d - IMPACT) / 0.07);
  const slam = rock(d - IMPACT, 30, 9);
  const air = smooth((d - DEAD_STICK) / 0.12) * (1 - down);
  const cough = d < 0.12 || (d > 0.17 && d < 0.27) ? 1 : 0;
  const lurch = bump(d, 0, 0.17) - bump(d, 0.13, 0.33) * 0.8;
  body.y = -bump(d, 0, 0.18) * 0.3 - bump(d, 0.17, DEAD_STICK + 0.04) * 0.22 - fall * 2.6 + Math.max(0, slam) * 0.09;
  body.x = Math.sin(d * 30) * 0.03 * (1 - down);
  body.rz = lurch * 0.35 + air * 0.55 + down * 0.5 + slam * 0.1;
  body.rx = lurch * 0.18 + fall * 0.5 * (1 - down) + down * 0.12;
  body.ry = smooth((d - 0.2) / 0.5) * 0.9;
  podL.rx = -0.22 + Math.sin(d * 60) * 0.25 * (1 - down) + down * 0.3;
  podR.rx = -0.22 - Math.sin(d * 52) * 0.25 * (1 - down) - down * 0.2;
  podL.rz = -down * 0.3;
  podR.rz = down * 0.75;
  p.wingL.rz = air * 0.8 - down * 0.25;
  p.wingR.rz = -air * 0.8 + down * 0.5;
  // The radar loses its yoke on the ground, the head hangs, the lens goes out
  dish.ry = 1.2 + d * 3 * (1 - down) + down * 1.5;
  dish.rx = -air * 0.25 - down * 0.75;
  dish.y = -down * 0.1;
  eye.rx = -air * 0.5 + down * 0.45;
  eye.rz = air * 0.3 + down * 0.4;
  p.iris.sx = p.iris.sy = p.iris.sz = cough * 0.9 * (1 - air) * (1 - down) + 0.02;
  for (const arm of ARMS) {
    p[arm].rx = -air * 1.5 + pulse(d - IMPACT, 0.04, 0.2) * 0.4 + down * 0.35;
    p[arm].ry *= 0.3;
  }
  const flame = cough * (0.6 + 0.4 * Math.sin(d * 200));
  p.fireL.sx = p.fireL.sy = p.fireL.sz = Math.max(0.01, flame);
  p.fireR.sx = p.fireR.sy = p.fireR.sz = Math.max(0.01, d < 0.2 ? flame : 0);
}
const ARMS = ['armL', 'armR'] as const;

/** Auto-turret folded for transport: base, armour cheeks, twin barrels laid back. */
function crate(b: ModelBuilder): void {
  const at = (x: number, y: number, z: number): { at: Vec3 } => ({ at: [CRATE[0] + x, CRATE[1] + y, CRATE[2] + z] });
  b.add('crate', cylinder(0.07, 0.085, 0.04, 8, 0.006), S.steel, at(0, -0.045, 0));
  b.add('crate', block(0.12, 0.08, 0.15, { bevel: 0.014, taper: [0.8, 0.8] }), S.armor, at(0, 0.01, 0));
  b.add('crate', block(0.026, 0.06, 0.12, { bevel: 0.008 }), MECH, at(0.07, 0.0, 0), true);
  for (const x of [0.02, -0.02]) b.add('crate', cylinder(0.011, 0.011, 0.13, 8, 0.002), S.gunmetal, { ...at(x, 0.02, 0.09), rot: AFT });
  b.add('crate', cylinder(0.012, 0.012, 0.01, 8, 0), S.lightGreen, at(0, 0.052, 0.02));
}

function core(b: ModelBuilder): void {
  // Dark deck and keel
  b.add('body', hull([
    { z: 0.33, w: 0.09, top: 0.05, bot: -0.06 },
    { z: 0.18, w: 0.17, top: 0.08, bot: -0.11 },
    { z: -0.2, w: 0.18, top: 0.08, bot: -0.12 },
    { z: -0.42, w: 0.11, top: 0.07, bot: -0.07 },
    { z: -0.52, w: 0.06, top: 0.06, bot: -0.02 },
  ], 0.012), S.gunmetal);
  // Machinery spine between the shell halves
  b.add('body', hull([
    { z: 0.28, w: 0.05, top: 0.1, bot: 0.02, ct: [0.014, 0.014] },
    { z: 0.05, w: 0.05, top: 0.142, bot: 0.02, ct: [0.014, 0.014] },
    { z: -0.3, w: 0.05, top: 0.142, bot: 0.02, ct: [0.014, 0.014] },
    { z: -0.5, w: 0.04, top: 0.09, bot: 0.0, ct: [0.014, 0.014] },
  ], 0.006), S.frame);
  // Shell halves, each in a front and a rear plate
  for (const [front, back] of [
    [{ z: 0.285, w: 0.036, top: 0.07, bot: 0.02 }, { z: 0.0, w: 0.082, top: 0.182, bot: -0.03 }],
    [{ z: -0.025, w: 0.08, top: 0.174, bot: -0.03 }, { z: -0.4, w: 0.048, top: 0.11, bot: 0.0 }],
  ] as const) {
    const mid = {
      z: front.z > 0.1 ? 0.15 : -0.25, w: front.z > 0.1 ? 0.078 : 0.076,
      top: front.z > 0.1 ? 0.156 : 0.16, bot: -0.03,
    };
    b.add('body', hull([
      { ...front, ct: [front.w * 0.7, (front.top - front.bot) * 0.4] }, { ...mid, ct: [0.045, 0.075] }, { ...back, ct: [front.z > 0.1 ? 0.048 : 0.032, front.z > 0.1 ? 0.085 : 0.05] },
    ], 0.01), front.z > 0.1 ? S.armor : MECH, { at: [0.122, 0, 0] }, true);
  }
  b.add('body', block(0.062, 0.05, 0.02, { bevel: 0.006 }), S.frame, { at: [0.122, 0.055, -0.402] }, true);
  b.add('body', row(0.05, 0.007, 0.014, 3, 0.015, 1), S.steel, { at: [0.122, 0.055, -0.41] }, true);
  b.add('body', block(0.05, 0.01, 0.1, { bevel: 0.004, taper: [0.8, 0.85] }), PALE, { at: [0.14, 0.177, 0.075], rot: [0.17, 0, 0] }, true);
  b.add('body', louvres(0.05, 0.1, 5, 0.012), S.steel, { at: [0.125, 0.169, -0.13], rot: [-0.06, 0, 0] }, true);
  b.add('body', block(0.008, 0.008, 0.12, { bevel: 0.002 }), S.hazard, { at: [0.176, 0.152, -0.12], rot: [-0.05, 0, 0.75] }, true);
  b.add('body', row(0.006, 0.02, 0.028, 4, 0.045), S.lightWarm, { at: [0.18, -0.03, -0.1] }, true);
  // Raised skins on the shoulders, flank sensor strip, service hatch
  b.add('body', hull([
    { z: 0.2, w: 0.03, top: 0.128, bot: 0.09, ct: [0.016, 0.02] }, { z: 0.13, w: 0.05, top: 0.165, bot: 0.1, ct: [0.028, 0.045] }, { z: 0.02, w: 0.054, top: 0.187, bot: 0.12, ct: [0.03, 0.05] },
  ], 0.005), S.armor, { at: [0.145, -0.004, 0] }, true);
  b.add('body', block(0.014, 0.045, 0.17, { bevel: 0.005 }), S.frame, { at: [0.2, 0.05, 0.075], rot: [0, -0.05, 0] }, true);
  b.add('body', merge([-0.05, 0, 0.05].map((z, i) => [cylinder(0.013 - i * 0.002, 0.013 - i * 0.002, 0.012, 9, 0.002), { at: [0, 0, z] as Vec3, rot: SIDE }] as const)), S.steel, { at: [0.21, 0.05, 0.075] }, true);
  b.add('body', merge([-0.05, 0, 0.05].map((z, i) => [cylinder(0.008 - i * 0.001, 0.008 - i * 0.001, 0.014, 8, 0), { at: [0, 0, z] as Vec3, rot: SIDE }] as const)), IRIS, { at: [0.2105, 0.05, 0.075] }, true);
  b.add('body', block(0.05, 0.008, 0.06, { bevel: 0.003 }), S.armorDark, { at: [0.12, 0.146, -0.3], rot: [-0.32, 0, 0] }, true);
  // Spine fittings: conduits, clamps, coolant caps
  b.add('body', cylinder(0.01, 0.01, 0.26, 7, 0), S.brass, { at: [0.016, 0.135, 0.14], rot: [Math.PI / 2 + 0.17, 0, 0] });
  b.add('body', cylinder(0.008, 0.008, 0.26, 6, 0), S.steel, { at: [-0.014, 0.135, 0.14], rot: [Math.PI / 2 + 0.17, 0, 0] });
  b.add('body', merge([0.2, 0.12, 0.04].map((z) => [block(0.066, 0.018, 0.016, { bevel: 0.003 }), { at: [0, 0.147 - (z - 0.04) * 0.17, z] as Vec3, rot: [0.17, 0, 0] as Vec3 }] as const)), S.gunmetal);
  b.add('body', cylinder(0.022, 0.026, 0.03, 10), S.steel, { at: [0, 0.128, -0.38], rot: [-0.2, 0, 0] });

  // Belly fabricator: a turret canister in clamps with a working light
  b.add('bay', lathe([[0, -0.255], [0.05, -0.25], [0.075, -0.225], [0.075, -0.185], [0.1, -0.17], [0.13, -0.15], [0.13, -0.11], [0, -0.11]], 18, true), S.steel, { at: [0, 0, -0.08] });
  b.add('bay', ring(0.088, 0.008, 20, 6), S.lightGreen, { at: [0, -0.188, -0.08] });
  b.add('bay', spokes(3, 0.055, 0.115, 0.03, 0.07, 0, 0, 0.006), S.hull, { at: [0, -0.2, -0.08] });
  b.add('bay', cylinder(0.012, 0.012, 0.09, 8, 0), S.gunmetal, { at: [0.022, -0.235, -0.02], rot: AFT });
  b.add('bay', cylinder(0.012, 0.012, 0.09, 8, 0), S.gunmetal, { at: [-0.022, -0.235, -0.02], rot: AFT });

  // Tail: boom, sensor whiskers, spread tail feathers
  b.add('tail', hull([
    { z: -0.48, w: 0.05, top: 0.08, bot: 0.0 }, { z: -0.66, w: 0.026, top: 0.06, bot: 0.015 },
  ], 0.008), S.steel);
  b.add('tail', block(0.075, 0.02, 0.05, { bevel: 0.006 }), S.armorDark, { at: [0, 0.083, -0.52], rot: [-0.11, 0, 0] });
  for (const [x, z, y] of [[-0.018, -0.75, 0.04], [0, -0.8, 0.045], [0.018, -0.75, 0.04]] as const) {
    b.add('tail', horn([[x * 0.7, y, -0.64], [x, y, (z - 0.64) / 2], [x * 1.4, y, z]], 0.007, 0.0025, 5, 3), S.steel);
  }
  b.add('tail', wing([
    { x: 0.02, y: 0, front: -0.5, back: -0.64, t: 0.026 }, { x: 0.13, y: 0, front: -0.61, back: -0.74, t: 0.018 }, { x: 0.18, y: 0, front: -0.69, back: -0.77, t: 0.01 },
  ]), S.armor, { at: [0, 0.05, 0], rot: [0, 0, 0.32] }, true);
  b.add('tail', wing([
    { x: 0.1, y: 0, front: -0.58, back: -0.716, t: 0.026 }, { x: 0.125, y: 0, front: -0.602, back: -0.737, t: 0.024 },
  ]), PALE, { at: [0, 0.05, 0], rot: [0, 0, 0.32] }, true);
}

function head(b: ModelBuilder): void {
  // Neck: ribbed bellows
  b.add('body', lathe([[0.075, -0.05], [0.082, -0.04], [0.07, -0.025], [0.08, -0.01], [0.068, 0.005], [0.078, 0.02], [0.06, 0.04], [0, 0.04]], 16, true), S.rubber, { at: [0, 0.01, 0.34], rot: AFT });
  // Skull: dark block, armoured crown that stops short of the lens, cheeks
  b.add('eye', hull([
    { z: 0.36, w: 0.065, top: 0.07, bot: -0.045 }, { z: 0.42, w: 0.1, top: 0.095, bot: -0.075 }, { z: 0.485, w: 0.092, top: 0.075, bot: -0.075 },
  ], 0.01), S.gunmetal);
  b.add('eye', hull([
    { z: 0.335, w: 0.05, top: 0.09, bot: 0.04, ct: [0.03, 0.022] },
    { z: 0.41, w: 0.108, top: 0.125, bot: 0.035, ct: [0.05, 0.05] },
    { z: 0.485, w: 0.104, top: 0.118, bot: 0.045, ct: [0.05, 0.045] },
  ], 0.008), S.armor);
  b.add('eye', block(0.045, 0.01, 0.075, { bevel: 0.003, taper: [0.8, 0.9] }), PALE, { at: [0, 0.125, 0.43], rot: [0.05, 0, 0] });
  b.add('eye', hull([
    { z: 0.36, w: 0.01, top: 0.025, bot: -0.045, ct: [0.004, 0.015] }, { z: 0.43, w: 0.016, top: 0.03, bot: -0.07, ct: [0.006, 0.02] }, { z: 0.505, w: 0.012, top: 0.02, bot: -0.055, ct: [0.005, 0.02] },
  ], 0.004), S.armorDark, { at: [0.107, 0, 0] }, true);
  // Main lens, looking slightly up: stepped barrel, dark glass bowl, lit iris, protective dome bars
  const lens = { at: LENS, rot: LENS_ROT };
  b.add('eye', lathe([[0.066, 0.02], [0.066, -0.03], [0.09, -0.035], [0.094, 0.0], [0.087, 0.012], [0.084, 0.034], [0.074, 0.042], [0.066, 0.02]], 24, true), S.steel, lens);
  b.add('eye', lathe([[0.068, 0.012], [0.055, 0.03], [0.034, 0.041], [0, 0.045]], 20), GLASS, lens);
  b.add('iris', lathe([[0.035, 0.0405], [0.036, 0.047], [0.027, 0.05], [0.026, 0.043]], 18, true), IRIS, lens);
  b.add('iris', lathe([[0.013, 0.043], [0.011, 0.052], [0, 0.054]], 10), S.lightBlue, lens);
  b.add('eye', spokes(4, 0.078, 0.1, 0.016, 0.03, 0, Math.PI / 4), S.gunmetal, lens);
  // Secondary optics: thermal and laser, unequal on purpose
  b.add('eye', cylinder(0.026, 0.026, 0.04, 12), S.steel, { at: [0.078, -0.058, 0.5], rot: AFT });
  b.add('eye', cylinder(0.017, 0.017, 0.012, 10, 0), S.lightRed, { at: [0.078, -0.058, 0.517], rot: AFT });
  b.add('eye', cylinder(0.021, 0.021, 0.05, 12), S.steel, { at: [-0.07, -0.062, 0.5], rot: AFT });
  b.add('eye', cylinder(0.013, 0.013, 0.012, 10, 0), S.lightGreen, { at: [-0.07, -0.062, 0.522], rot: AFT });
  // Ears
  b.add('eye', cylinder(0.02, 0.024, 0.02, 10), S.steel, { at: [0.12, 0.035, 0.42], rot: SIDE }, true);
  b.add('eye', horn([[0.124, 0.04, 0.42], [0.145, 0.09, 0.39], [0.152, 0.13, 0.36]], 0.006, 0.002, 5, 4), S.steel, {}, true);
}

function radar(b: ModelBuilder): void {
  // Pedestal and yoke
  b.add('body', lathe([[0.1, 0.1], [0.1, 0.15], [0.082, 0.165], [0.07, 0.185], [0.05, 0.2], [0.045, 0.24], [0, 0.24]], 18, true), S.gunmetal, { at: [0, 0, DISH[2]] });
  b.add('body', boltCircle(0.09, 8, 0.007), S.hull, { at: [0, 0.16, DISH[2]] });
  b.add('dish', cylinder(0.055, 0.055, 0.03, 16), S.steel, { at: [0, 0.252, DISH[2]] });
  b.add('dish', block(0.022, 0.12, 0.05, { bevel: 0.006, taper: [1, 0.7] }), S.hull, { at: [0.05, 0.31, DISH[2]] }, true);
  b.add('dish', cylinder(0.02, 0.02, 0.15, 12), S.steel, { at: [0, DISH[1], DISH[2]], rot: SIDE });
  b.add('dish', block(0.075, 0.07, 0.07, { bevel: 0.012 }), S.gunmetal, { at: onDish(0, -0.045, 0), rot: [LEAN, 0, 0] });
  b.add('dish', block(0.09, 0.05, 0.05, { bevel: 0.01 }), S.armorDark, { at: onDish(0, -0.075, 0), rot: [LEAN, 0, 0] });

  // Bowl: pale reflector with ribs, dark back, team-coloured rim in two arcs with a gap for the hinge side
  const place = { at: onDish(0, 0, 0), rot: [LEAN, 0, 0] as Vec3 };
  const bowl = (profile: ReadonlyArray<readonly [number, number]>): Array<[number, number]> => profile.map(([r, y]) => [r * WIDE, y * DEEP]);
  b.add('dish', lathe(bowl([[0.215, 0.092], [0.2, 0.07], [0.15, 0.038], [0.105, 0.0245]]), 28), REFLECTOR, place);
  b.add('dish', lathe(bowl([[0.105, 0.0245], [0.08, 0.018], [0, 0.012]]), 28), HOLLOW, place);
  b.add('dish', lathe(bowl([[0, 0.0], [0.08, 0.004], [0.15, 0.022], [0.205, 0.056], [0.224, 0.09], [0.215, 0.092]]), 28, true), S.steel, place);
  b.add('dish', lathe([[0.1, 0.0], [0.114, 0.0], [0.114, 0.016], [0.1, 0.016]], 24, true), S.gunmetal, place);
  const rim = bowl([[0.205, 0.082], [0.224, 0.074], [0.238, 0.084], [0.238, 0.1], [0.224, 0.11], [0.205, 0.103]]);
  for (const a of [4, 94, 184, 274]) b.add('dish', arc(rim, a, a + 82, 7, 0.006), S.armor, place);
  // Stiffening ribs: raised on the back, thin seams inside. One of them is lit, so that the turning can be seen from afar
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const along = (r: number, y: number): Vec3 => onDish(Math.sin(a) * r * WIDE, y * DEEP, Math.cos(a) * r * WIDE);
    b.add('dish', horn([along(0.05, 0.0), along(0.14, 0.014), along(0.214, 0.07)], 0.011, 0.007, 5, 4), S.gunmetal);
    b.add('dish', horn([along(0.04, 0.012), along(0.13, 0.031), along(0.2, 0.069)], i === 0 ? 0.02 : 0.0045, i === 0 ? 0.03 : 0.0045, 4, 3), i === 0 ? SWEEP : S.steel);
  }
  // Feed horn on a tripod that stands on the rim
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    b.add('dish', horn([onDish(Math.sin(a) * 0.206 * WIDE, 0.085 * DEEP, Math.cos(a) * 0.206 * WIDE), onDish(0, 0.262, 0)], 0.0075, 0.0075, 5, 2), S.gunmetal);
  }
  b.add('dish', cylinder(0.03, 0.05, 0.045, 10), S.gunmetal, { at: onDish(0, 0.255, 0), rot: [LEAN, 0, 0] });
  b.add('dish', cylinder(0.034, 0.034, 0.01, 10, 0), S.lightBlue, { at: onDish(0, 0.281, 0), rot: [LEAN, 0, 0] });
}

function pods(b: ModelBuilder): void {
  // Outrigger booms: armoured spar over a truss
  b.add('body', wing([
    { x: 0.16, y: 0.045, front: 0.09, back: -0.24, t: 0.075 }, { x: 0.3, y: 0.075, front: 0.04, back: -0.2, t: 0.06 }, { x: 0.42, y: 0.05, front: 0.02, back: -0.18, t: 0.055 },
  ], 0.008), S.gunmetal, {}, true);
  b.add('body', block(0.14, 0.016, 0.1, { bevel: 0.005, taper: [0.9, 0.7] }), S.armor, { at: [0.285, 0.112, -0.075], rot: [0, 0.06, 0] }, true);
  b.add('body', horn([[0.17, -0.04, 0.02], [0.3, -0.03, -0.03], [0.41, 0.01, -0.06]], 0.015, 0.012, 7, 5), S.steel, {}, true);
  b.add('body', horn([[0.17, 0.07, -0.25], [0.27, 0.1, -0.25], [0.38, 0.05, -0.2]], 0.011, 0.011, 6, 6), S.rubber, {}, true);
  b.add('body', cylinder(0.055, 0.055, 0.05, 16), S.steel, { at: [0.405, 0.035, -0.08], rot: SIDE }, true);

  // Pod: dark cradle, armour in front and rear shells, exposed collar between them
  const both = 'podR';
  const at: Vec3 = [PX, 0.03, 0];
  b.add('podL', hull([
    { z: 0.24, w: 0.052, top: 0.045, bot: -0.05 }, { z: 0.12, w: 0.066, top: 0.055, bot: -0.075 }, { z: -0.26, w: 0.066, top: 0.055, bot: -0.075 }, { z: -0.36, w: 0.055, top: 0.05, bot: -0.05 },
  ], 0.01), S.gunmetal, { at }, both);
  b.add('podL', hull([
    { z: 0.27, w: 0.046, top: 0.05, bot: -0.01, ct: [0.022, 0.03] },
    { z: 0.17, w: 0.072, top: 0.088, bot: -0.03, ct: [0.032, 0.05] },
    { z: -0.02, w: 0.078, top: 0.1, bot: -0.035, ct: [0.034, 0.055] },
  ], 0.009), S.armorDark, { at }, both);
  b.add('podL', hull([
    { z: -0.07, w: 0.078, top: 0.1, bot: -0.035, ct: [0.034, 0.055] },
    { z: -0.24, w: 0.074, top: 0.094, bot: -0.03, ct: [0.034, 0.052] },
    { z: -0.35, w: 0.058, top: 0.066, bot: -0.015, ct: [0.028, 0.035] },
  ], 0.009), MECH, { at }, both);
  b.add('podL', block(0.11, 0.02, 0.05, { bevel: 0.004 }), S.steel, { at: [PX, 0.108, -0.045] }, both);
  b.add('podL', block(0.045, 0.008, 0.1, { bevel: 0.003 }), PALE, { at: [PX, 0.127, 0.08], rot: [0.06, 0, 0] }, both);
  b.add('podL', louvres(0.05, 0.08, 4, 0.012), S.steel, { at: [PX, 0.128, -0.16], rot: [-0.03, 0, 0] }, both);
  b.add('podL', block(0.075, 0.006, 0.014, { bevel: 0.002 }), S.hazard, { at: [PX, 0.123, 0.002] }, both);
  b.add('podL', block(0.014, 0.05, 0.09, { bevel: 0.005 }), S.frame, { at: [PX + 0.074, 0.03, 0.1], rot: [0, -0.06, 0] }, both);
  b.add('podL', row(0.012, 0.044, 0.007, 4, 0.02), S.steel, { at: [PX + 0.079, 0.03, 0.1], rot: [0, 0.35, 0] }, both);
  b.add('podL', boltCircle(0.047, 8, 0.006), S.hull, { at: [PX, 0.025, 0.288], rot: AFT }, both);
  // Sensor nose: collar, dark dome, lit slot, long probe
  b.add('podL', lathe([[0.044, -0.02], [0.052, -0.015], [0.052, 0.012], [0.044, 0.02], [0, 0.02]], 16, true), S.steel, { at: [PX, 0.025, 0.268], rot: AFT }, both);
  b.add('podL', lathe([[0.04, 0], [0.036, 0.022], [0.024, 0.038], [0, 0.046]], 14), GLASS, { at: [PX, 0.025, 0.283], rot: AFT }, both);
  b.add('podL', horn([[PX + 0.045, -0.02, 0.22], [PX + 0.052, -0.02, 0.34], [PX + 0.052, -0.02, 0.44]], 0.008, 0.003, 6, 3), S.steel, {}, both);
  b.add('podL', block(0.006, 0.016, 0.1, { bevel: 0.002 }), S.lightBlue, { at: [PX - 0.073, 0.03, 0.1], rot: [0, 0.06, 0] }, both);
  // Main thruster and a lift nozzle underneath
  engine(b, 'podL', 'fireL', [PX, 0.03, -0.39], 0.058, 0.12, ['podR', 'fireR']);
  b.add('podL', lathe([[0.034, -0.05], [0.046, -0.05], [0.054, -0.02], [0.054, 0.02], [0, 0.02]], 14, true), S.steel, { at: [PX, -0.055, -0.08] }, both);
  b.add('podL', cylinder(0.034, 0.034, 0.01, 12, 0), S.thruster, { at: [PX, -0.095, -0.08] }, both);

  // Feathered wing: root fairing and three overlapping swept blades
  b.add('podL', block(0.04, 0.05, 0.27, { bevel: 0.01, taper: [0.7, 0.85] }), S.armorDark, { at: [PX + 0.085, 0.04, -0.1] }, both);
  for (const [i, front, chord, reach, sweep] of [[0, 0.03, 0.115, 0.38, 0.19], [1, -0.065, 0.1, 0.33, 0.2], [2, -0.15, 0.09, 0.26, 0.18]] as const) {
    const y = 0.052 - i * 0.012;
    const x = PX + 0.09;
    const blade = (u: number, c: number, t: number): { x: number; y: number; front: number; back: number; t: number } => ({
      x: x + reach * u, y: y - 0.045 * u * u, front: front - sweep * u ** 1.3, back: front - sweep * u ** 1.3 - chord * c, t,
    });
    b.add('wingL', wing([blade(0, 1, 0.026), blade(0.5, 0.95, 0.022), blade(0.78, 0.82, 0.016)], 0.005), i === 0 ? S.armor : MECH, {}, 'wingR');
    b.add('wingL', wing([blade(0.765, 0.84, 0.019), blade(0.9, 0.62, 0.012), blade(1, 0.2, 0.006)], 0.004), i === 0 ? S.hazard : MECH, {}, 'wingR');
  }
  b.add('podL', cylinder(0.011, 0.015, 0.016, 8, 0.002), S.gunmetal, { at: [PX, 0.114, -0.29] }, both);
  b.add('strobeL', sphere(0.011, 8), S.lightRed, { at: [PX, 0.124, -0.29] }, 'strobeR');
}

function arms(b: ModelBuilder): void {
  b.add('body', cylinder(0.05, 0.055, 0.03, 14), S.gunmetal, { at: [0.145, -0.075, 0.19] }, true);
  b.add('armL', lathe([[0, -0.04], [0.03, -0.034], [0.042, -0.012], [0.042, 0.02], [0, 0.03]], 12, true), S.steel, { at: [0.15, -0.105, 0.2] }, 'armR');
  b.add('armL', block(0.042, 0.042, 0.17, { bevel: 0.01, taper: [0.8, 0.9] }), S.steel, { at: [0.21, -0.115, 0.265], rot: [0, 0.745, 0] }, 'armR');
  b.add('foreL', cylinder(0.034, 0.034, 0.06, 12), S.gunmetal, { at: [0.27, -0.125, 0.33] }, 'foreR');
  b.add('foreL', cylinder(0.014, 0.014, 0.066, 8, 0), S.hull, { at: [0.27, -0.125, 0.33] }, 'foreR');
  b.add('foreL', block(0.036, 0.038, 0.17, { bevel: 0.008, taper: [0.8, 0.95] }), S.hull, { at: [0.25, -0.13, 0.43], rot: [0, -0.21, 0] }, 'foreR');
  b.add('foreL', cylinder(0.009, 0.009, 0.15, 7, 0), S.brass, { at: [0.276, -0.122, 0.425], rot: [Math.PI / 2, -0.21, 0] }, 'foreR');
  b.add('foreL', block(0.026, 0.008, 0.035, { bevel: 0.002 }), S.hazard, { at: [0.247, -0.109, 0.45], rot: [0, -0.21, 0] }, 'foreR');
  b.add('clawL', cylinder(0.024, 0.026, 0.03, 10), S.gunmetal, { at: [0.226, -0.13, 0.53], rot: AFT }, 'clawR');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const c = Math.cos(a);
    const d = Math.sin(a);
    b.add('clawL', horn([[0.225 + d * 0.017, -0.13 + c * 0.017, 0.54], [0.225 + d * 0.036, -0.13 + c * 0.036, 0.575], [0.225 + d * 0.014, -0.13 + c * 0.014, 0.62]], 0.009, 0.003, 5, 4), S.steel, {}, 'clawR');
  }
  b.add('clawL', sphere(0.011, 6), S.lightWarm, { at: [0.225, -0.13, 0.548] }, 'clawR');
}
