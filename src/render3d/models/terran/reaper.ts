import {
  block, clamp01, cylinder, horn, lathe, lerp, ModelBuilder, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Placement, type Surface, type Vec3,
} from '../../kit';
import { Leg, tread, turnEdge, type Gait, type Stance } from './footwork';
import { beam, bolts, fuse, HALF_PI, hide, hull, MECH, PALE, rod, solid, turned, wrap } from './parts';
import {
  bellows, boot, canister, chance, chip, fist, goggle, hold, onLimb, pulse, shell, stud, tube,
} from './suitKit';

/** Suit, straps and machinery in middle greys: the smallest trooper must not be the darkest as well. */
const SUIT = tint(S.rubber, 0x8c96a2, { metal: 0.12, rough: 0.6 });
const SUIT_DARK = tint(S.rubber, 0x606976, { metal: 0.1, rough: 0.7 });
const DARK = tint(S.gunmetal, 0x6c747e, { metal: 0.4, rough: 0.5 });
/** The turbines idle: embers deep in both intakes, seen from above even while he stands. */
const HEAT = tint(S.lightWarm, 0xff8420, { glow: 1.7 });
const EMBER = tint(S.lightRed, 0xff5a1c, { glow: 2.1 });
const RED = tint(S.lightRed, 0xff2a1a, { glow: 1.8 });
const FLAME = tint(S.thruster, 0x3f9cff, { glow: 1.9 });
const LEATHER = tint(S.rubber, 0x866b4d, { rough: 0.8 });

// Rest joints: [x (left side), y, z]
const HIP: Vec3 = [0.066, 0.47, 0];
const KNEE: Vec3 = [0.09, 0.28, 0.052];
const ANKLE: Vec3 = [0.102, 0.092, -0.022];
const SHOULDER: Vec3 = [0.152, 0.715, 0.005];
const ELBOW: Vec3 = [0.212, 0.582, -0.028];
const HAND: Vec3 = [0.196, 0.578, 0.152];
const GUN_Y = 0.614;
/** Mount of a jet pod: the pod is built along +Y around the origin, intake up. */
const POD: Vec3 = [0.152, 0.71, -0.192];
const POD_ROT: Vec3 = [0.3, 0, 0.17];
const NOZZLE = podPoint(-0.255);

/** Model-space point on the axis of the left pod. */
function podPoint(y: number): Vec3 {
  const [rx, , rz] = POD_ROT;
  return [POD[0] - Math.sin(rz) * y, POD[1] + Math.cos(rz) * Math.cos(rx) * y, POD[2] + Math.cos(rz) * Math.sin(rx) * y];
}

const PELVIS: Vec3 = [0, 0.47, 0];
/** How far the boots are modelled turned out. */
const SPLAY = 0.12;
const mirror = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
/** Long leaps: a foot stands for a fifth of the way, and most of a step is flight. */
const GAIT: Gait = { length: 2.5, stance: 0.2, front: 0.25, strike: 0.22, push: 0.72, lift: 0.17 };
const legL = new Leg('L', PELVIS, HIP, KNEE, ANKLE, 0.074, 0.123, SPLAY);
const legR = new Leg('R', PELVIS, mirror(HIP), mirror(KNEE), mirror(ANKLE), 0.074, 0.123, -SPLAY);
/** Size the renderer goes by, also for the steps of a turn. */
const RADIUS = 0.36;
const stance: Stance = { walk: 0, pivot: 0, edge: turnEdge(RADIUS) };
/** Share of one step spent on the ground; the rest is flight. */
const GROUND = GAIT.stance * 2;
/** Four shots, left, right, left, right, this many seconds apart; the effects draw them at the same moments. */
const SHOT_GAP = 0.065;

/** Height of the body through one leap: sinks on landing, thrown up in between. */
function leap(step: number): number {
  const q = step - Math.floor(step);
  if (q < GROUND) return -0.062 * Math.sin((q / GROUND) * Math.PI);
  const u = (q - GROUND) / (1 - GROUND);
  return 0.42 * u * (1 - u);
}

/** Jet thrust through one leap: kicks in as the foot pushes off, a short cushion before the landing. */
function thrust(step: number): number {
  const q = step - Math.floor(step);
  return smooth((q - GROUND * 0.55) / 0.12) * smooth((0.72 - q) / 0.25) + 0.45 * smooth((q - 0.86) / 0.08) * smooth((1 - q) / 0.05);
}

/** Light raider: lean dark suit, two jet turbines as big as its torso, orange goggles, a fat pistol in each fist. */
export function reaper(): Model {
  const b = new ModelBuilder();
  b.part('hips', PELVIS)
    .part('torso', [0, 0.52, 0], 'hips')
    .part('head', [0, 0.785, 0.015], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const m = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
    b.part(`jet${n}`, m([0.09, 0.71, -0.16]), 'torso')
      .part(`flame${n}`, m(NOZZLE), `jet${n}`)
      .part(`arm${n}`, m(SHOULDER), 'torso')
      .part(`fore${n}`, m(ELBOW), `arm${n}`)
      .part(`gun${n}`, m(HAND), `fore${n}`)
      .part(`thigh${n}`, m(HIP), 'hips')
      .part(`shin${n}`, m(KNEE), `thigh${n}`)
      .part(`foot${n}`, m(ANKLE), `shin${n}`);
  }
  b.part('charge', [-HAND[0], HAND[1], HAND[2]], 'foreR');
  addBody(b);
  addJets(b);
  addHead(b);
  addArms(b);
  addLegs(b);

  const muzzle: Vec3 = [HAND[0], GUN_Y + 0.014, 0.422];

  return b.build({
    height: 0.98, radius: RADIUS,
    muzzles: [{ part: 'gunL', at: muzzle }, { part: 'gunR', at: [-muzzle[0], muzzle[1], muzzle[2]] }],
    exhausts: [{ part: 'jetL', at: NOZZLE }, { part: 'jetR', at: [-NOZZLE[0], NOZZLE[1], NOZZLE[2]] }],
  }, (p, s) => {
    const run = smooth(s.move / 0.35);
    const still = 1 - run;
    const ready = smooth(s.combat);
    const relaxed = still * (1 - ready);
    const planted = ready * still;
    const cycle = s.stride / GAIT.length + s.seed;
    const step = cycle * 2;
    // Over a cliff: both jets burn, the knees come up and the arms go wide
    const hop = smooth(s.work);
    const wave = step * Math.PI;
    const air = leap(step);
    const lag = leap(step - 0.12);
    const breath = Math.sin(s.time * 2.1 + s.seed * 9) * still;

    // The volley: each arm is thrown up on its own and comes back slower than it went
    const t = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
    const brace = t < 0 ? smooth(1 + t / 0.1) * s.combat : 0;
    const shotL = Math.max(pulse(t, 0.012, 0.07), pulse(t - SHOT_GAP * 2, 0.012, 0.13));
    const shotR = Math.max(pulse(t - SHOT_GAP, 0.012, 0.07), pulse(t - SHOT_GAP * 3, 0.012, 0.13));
    // The left hand is thrown up first and is down again before the right one
    const climbL = pulse(t, 0.08, 0.26);
    const climbR = pulse(t - SHOT_GAP * 2.5, 0.09, 0.36);
    // Now and then a pistol goes once round the finger before the next volley
    let twirlL = 0;
    let twirlR = 0;
    if (t > 0.4 && t < 0.7 && ready > 0.5) {
      const trick = chance(Math.round((s.time - s.sinceAttack) * 3), s.seed);
      const turn = -smooth((t - 0.4) / 0.27) * TAU;
      if (trick < 0.3) twirlL = turn; else if (trick < 0.6) twirlR = turn;
    }

    // Idle habits, one at a time: spin a pistol, look back and test the jets, look around, settle the shoulders
    let show = 0;
    let turns = 0;
    let test = 0;
    let look = 0;
    let shrug = 0;
    if (relaxed > 0.01) {
      const slot = s.time / 4.2 + s.seed * 11;
      const n = Math.floor(slot);
      const u = slot - n;
      const pick = chance(n, s.seed);
      const ease = hold(u, 0.14) * relaxed;
      if (pick < 0.34) { show = ease; turns = -smooth((u - 0.16) / 0.56) * TAU * 3; }
      else if (pick < 0.62) test = ease;
      else if (pick < 0.86) look = Math.sin(u * TAU) * ease;
      else shrug = Math.sin(clamp01((u - 0.25) / 0.45) * TAU) * relaxed;
    }

    // Throwing the charge: `alt` runs once through 0..1; the hand goes to the belt, behind the head, and over
    const grab = s.alt > 0 && s.alt < 1 ? smooth(s.alt / 0.2) * smooth((0.42 - s.alt) / 0.14) : 0;
    const wind = s.alt > 0 && s.alt < 1 ? smooth((s.alt - 0.26) / 0.18) * smooth((0.66 - s.alt) / 0.12) : 0;
    const cast = s.alt > 0 && s.alt < 1 ? smooth((s.alt - 0.54) / 0.1) * smooth((1 - s.alt) / 0.3) : 0;
    const throwing = Math.max(grab, wind, cast);

    // Weight on the left leg while waiting, a low lunge while shooting
    const hipX = 0.022 * relaxed + 0.01 * Math.sin(s.time * 0.5 + s.seed * 30) * relaxed;
    const hipY = lerp(-0.03, -0.062 + air, run) - 0.045 * planted - 0.03 * throwing + breath * 0.002 - (shotL + shotR) * 0.005 + hop * 0.34;
    p.hips.x = hipX;
    p.hips.y = hipY;
    p.hips.z = -(shotL + shotR) * 0.008 - 0.02 * wind + 0.05 * cast;
    p.hips.ry = -Math.cos(wave) * 0.07 * run;
    stance.walk = run;
    stance.pivot = still * Math.max(-1, Math.min(1, s.turn / 1.5));
    const wide = 0.045 * planted + 0.012 * relaxed;
    tread(p, legL, GAIT, cycle, stance, 0.12 * planted - 0.02 * relaxed, wide, 0.1 * still);
    tread(p, legR, GAIT, cycle + 0.5, stance, -0.12 * planted + 0.075 * relaxed, wide, -0.36 * still, 0.35 * cast);
    if (hop > 0) tuck(p, hop);

    // Hangs far forward in the straps; the chest arrives after the hips
    const aim = Math.max(-1.2, Math.min(1.2, s.aim)) * s.combat;
    p.torso.ry = aim + Math.cos(wave) * 0.2 * run + (shotR - shotL) * 0.12 + (climbR - climbL) * 0.12 + look * 0.25 - test * 0.45 + 0.1 * relaxed + wind * -0.75 + cast * 0.55;
    p.torso.rx = lerp(-0.03, 0.74 - lag * 1.1, run) + 0.17 * planted + breath * 0.014 + brace * 0.05 - (climbL + climbR) * 0.035 - shrug * 0.03 - 0.2 * wind + 0.45 * cast - 0.16 * run * hop;
    p.torso.rz = -0.045 * relaxed - Math.sin(wave) * 0.05 * run - s.turn * 0.03 + look * 0.04;
    const glance = Math.sin(s.time * 0.8 + s.seed * 20);
    p.head.rx = -0.05 * still - (0.58 - lag * 0.9) * run - 0.1 * planted + 0.12 * show - brace * 0.03 + 0.2 * wind - 0.35 * cast + breath * 0.01;
    p.head.ry = -p.torso.ry * 0.5 * run + look * 0.75 - test * 0.85 + glance * 0.12 * relaxed + 0.25 * show + 0.6 * wind - 0.4 * cast - (shotR - shotL) * 0.05;
    p.head.rz = 0.08 * relaxed + 0.12 * shrug + 0.1 * test;

    // Arms trail behind on the leap, stretch towards the target to shoot. At rest the right pistol leans on the shoulder
    const swing = Math.cos(wave) * 0.42 * run;
    const dangle = breath * 0.02 - lag * 1.6 * run;
    p.armL.rx = lerp(lerp(0.42 - 0.5 * show, 1.24 + swing, run), -1.28, ready) + dangle + brace * 0.1 + climbL * 0.26 - 0.5 * cast + 0.3 * wind;
    p.armR.rx = lerp(lerp(-0.16 - shrug * 0.08, 1.24 - swing, run), -1.28, ready) + dangle + brace * 0.1 + climbR * 0.26;
    p.foreL.rx = lerp(lerp(0.55 - 0.72 * show, 0.12 - swing * 0.4, run), 1.08, ready) - climbL * 0.7 - brace * 0.06;
    p.foreR.rx = lerp(lerp(-1.62 + 0.1 * Math.sin(s.time * 3.1) * relaxed, 0.12 + swing * 0.4, run), 1.08, ready) - climbR * 0.7 - brace * 0.06;
    p.armL.rz = lerp(lerp(0.16, 0.42, run), 0.06, ready) + 0.1 * show + 0.75 * hop;
    p.armR.rz = -lerp(lerp(0.12, 0.42, run), 0.06, ready) - 0.75 * hop;
    p.armL.ry = -0.2 * ready - 0.25 * show;
    p.armR.ry = 0.2 * ready + 0.12 * relaxed;
    p.gunL.rx = twirlL + turns - shotL * 0.28 + 0.2 * run;
    p.gunR.rx = twirlR - shotR * 0.28 + 0.2 * run - 0.18 * relaxed;
    p.gunL.z = -shotL * 0.045;
    p.gunR.z = -shotR * 0.045;
    if (throwing > 0) {
      p.armR.rx = lerp(p.armR.rx, 0.55 * grab - 2.5 * wind - 0.75 * cast, throwing);
      p.foreR.rx = lerp(p.foreR.rx, 0.35 * grab - 0.95 * wind - 0.1 * cast, throwing);
      p.armR.rz = lerp(p.armR.rz, -0.35 * wind, throwing);
      hide(p, 'gunR', 1 - smooth(throwing * 3));
    }
    hide(p, 'charge', s.alt > 0.16 && s.alt < 0.6 ? 1 : 0);

    // Pods: swing back with every leap, steer in turns, twitch one after the other when tested
    const steer = Math.max(-0.24, Math.min(0.24, s.turn * 0.06));
    const lift = lag * 1.5 * run;
    const blastA = test * smooth(Math.sin(s.time * 3.4) * 3);
    const blastB = test * smooth(-Math.sin(s.time * 3.4) * 3);
    p.jetL.rx = 0.12 * run - lift + steer + breath * 0.012 + blastA * 0.28 + (climbL + climbR) * 0.05 + shrug * 0.06;
    p.jetR.rx = 0.12 * run - lift - steer + breath * 0.012 + blastB * 0.28 + (climbL + climbR) * 0.05 + shrug * 0.06;
    p.jetL.rz = (0.1 + lift * 0.4) * run + 0.12 * blastA - cast * 0.1;
    p.jetR.rz = -(0.1 + lift * 0.4) * run - 0.12 * blastB;
    const flicker = 0.86 + 0.14 * Math.sin(s.time * 47 + s.seed * 40);
    const push = Math.max(thrust(step) * run, hop * 1.15);
    flame(p.flameL, (0.14 * still + 0.16 * run + push + blastA * 0.7) * flicker);
    flame(p.flameR, (0.14 * still + 0.16 * run + push + blastB * 0.7) * flicker);
    if (s.death > 0) die(p, s);
  });
}

/** Legs in the air over a cliff: the left knee high, the right leg trailing. `w` 0..1. */
function tuck(p: Record<string, PartPose>, w: number): void {
  for (const [thigh, shin, foot, hipBend, kneeBend, toes] of TUCKED) {
    p[thigh].rx = lerp(p[thigh].rx, hipBend, w);
    p[thigh].rz = lerp(p[thigh].rz, thigh === 'thighL' ? 0.12 : -0.12, w);
    p[shin].rx = lerp(p[shin].rx, kneeBend, w);
    p[foot].rx = lerp(p[foot].rx, toes, w);
    p[foot].ry *= 1 - w;
    p[foot].rz *= 1 - w;
  }
}

const TUCKED = [['thighL', 'shinL', 'footL', -1.15, 1.1, 0.35], ['thighR', 'shinR', 'footR', 0.1, 0.75, 0.6]] as const;

/** Length and width of an exhaust flame; 0 hides it. */
function flame(pose: PartPose, burn: number): void {
  pose.sy = Math.max(0.0001, burn * 1.15);
  pose.sx = pose.sz = burn > 0.02 ? Math.min(1.12, 0.62 + burn * 0.45) : 0.0001;
}

/** Shot down in mid-stride, or carried off by a jet that will not stop. */
function die(p: Record<string, PartPose>, s: AnimState): void {
  const { hips, torso, head, thighL, thighR, shinL, shinR, footL, footR, armL, armR, foreL, foreR, jetL, jetR } = p;
  hips.x = 0;
  hips.ry = 0;
  thighL.ry = thighR.ry = 0;
  footL.ry = footR.ry = footL.rz = footR.rz = 0;
  thighL.rz = 0.1;
  thighR.rz = -0.16;
  p.gunL.rx = p.gunR.rx = 0;
  p.gunL.z = p.gunR.z = 0;
  hide(p, 'gunR', 1);
  hide(p, 'charge', 0);
  const wild = (s.seed * 5.77) % 1 < 0.45;
  if (wild) {
    // The left pod runs away: lifted, spun round, dropped on the back
    const up = clamp01(s.death / 0.42);
    const down = clamp01((s.death - 0.42) / 0.22);
    const slam = pulse(s.death - 0.64, 0.02, 0.16);
    const drop = down * down;
    hips.y = 0.3 * Math.sin(up * HALF_PI) * (1 - drop) - 0.34 * drop + slam * 0.03;
    hips.ry = -TAU * 0.8 * (up * 0.75 + down * 0.25);
    hips.rx = -0.3 * up * (1 - drop) - 1.42 * drop;
    hips.rz = 0.45 * up * (1 - drop) + 0.08 * drop;
    torso.rx = 0.25 * up * (1 - drop) + 0.12 * drop;
    torso.ry = 0;
    torso.rz = 0;
    head.rx = 0.3 * up - 0.55 * drop + slam * 0.3;
    head.ry = 0.4 * drop;
    const kick = Math.sin(s.death * 34) * up * (1 - drop);
    thighL.rx = -0.4 * up + kick * 0.4 - 0.1 * drop;
    thighR.rx = -0.2 * up - kick * 0.4 + 0.1 * drop;
    shinL.rx = 0.8 * up - 0.3 * drop;
    shinR.rx = 0.9 * up - 0.7 * drop;
    footL.rx = footR.rx = 0.35;
    armL.rx = -0.8 * up + 1.05 * drop;
    armR.rx = -1.1 * up + 1.45 * drop;
    armL.rz = 0.9 * up;
    armR.rz = -1.1 * up;
    foreL.rx = -0.3 * up + 1.7 * drop;
    foreR.rx = -0.3 * up + 1.5 * drop;
    jetL.rx = 0.35 * up;
    jetL.rz = 0.35 * up;
    jetR.rx = -0.1 * up;
    jetR.rz = -0.2 * drop;
    flame(p.flameL, (1 - down) * (1.1 + 0.3 * Math.sin(s.time * 60)));
    flame(p.flameR, 0.3 * (1 - up));
    return;
  }
  const fall = clamp01(s.death * 2.4);
  const t = fall * fall;
  const slam = pulse(s.death * 2.4 - 1, 0.06, 0.4);
  hips.rx = 1.42 * t;
  hips.y = -0.35 * t + slam * 0.025;
  hips.rz = 0.2 * t;
  torso.ry = 0.15 * t;
  torso.rz = 0;
  torso.rx = 0.25 * fall * (1 - t) - 0.05 * t - slam * 0.06;
  head.rx = -0.4 * t + slam * 0.25;
  head.ry = 0.6 * t;
  thighL.rx = 0.12 * fall;
  thighR.rx = -0.55 * fall;
  shinL.rx = 0.25 * fall;
  shinR.rx = 0.95 * fall;
  footL.rx = footR.rx = 0.55 * fall;
  armL.rx = lerp(0.3, -1.35, fall);
  armR.rx = lerp(0.3, -0.35, fall);
  armL.rz = 0.5 * fall;
  armR.rz = -1.0 * fall;
  foreL.rx = 0.1;
  foreR.rx = -0.3 * fall;
  jetL.rz = 0.32 * t + slam * 0.1;
  jetR.rz = -0.2 * t - slam * 0.06;
  jetL.rx = jetR.rx = 0.1 * t;
  const cough = s.death < 0.8 ? 0.4 * Math.max(0, Math.sin(s.death * 40)) : 0;
  flame(p.flameL, cough);
  flame(p.flameR, 0);
}

function addBody(b: ModelBuilder): void {
  // Wiry body in a dark suit
  const trunk = wrap([
    { at: 0.49, w: 0.082, d: 0.06, n: 2.2 }, { at: 0.555, w: 0.076, d: 0.058, z: 0.003, n: 2.2 }, { at: 0.63, w: 0.106, d: 0.078, z: 0.004, n: 2.4 },
    { at: 0.69, w: 0.12, d: 0.086, z: 0.004, n: 2.5 }, { at: 0.75, w: 0.115, d: 0.07, n: 2.4 }, { at: 0.8, w: 0.062, d: 0.05, z: 0.008, n: 2.1 },
  ]);
  b.add('torso', solid(trunk, 0.49, 0.8, 10, 5, 0.008), SUIT);
  b.add('torso', tube([[-0.01, 0.034, 0.034], [0.05, 0.042, 0.044], [0.1, 0.046, 0.05], [0.13, 0.03, 0.034]], 8), SUIT, onLimb([0.03, 0.775, -0.004], [0.165, 0.72, 0], 0), true);
  const pelvis = wrap([{ at: 0.405, w: 0.05, d: 0.05, n: 2.4 }, { at: 0.44, w: 0.1, d: 0.066, n: 2.6 }, { at: 0.485, w: 0.098, d: 0.068, n: 2.5 }, { at: 0.535, w: 0.08, d: 0.058, n: 2.3 }]);
  b.add('hips', solid(pelvis, 0.405, 0.535, 10, 3, 0.008), SUIT_DARK);

  // Short breastplate in two halves, belly ribs, crossed harness with a buckle
  b.add('torso', shell([[0.628, 0.108, 0.086, 0.46], [0.665, 0.128, 0.104, 0.62], [0.71, 0.13, 0.1, 0.66], [0.742, 0.112, 0.074, 0.5]],
    { turn: 0.72, thickness: 0.02, bevel: 0.0065, across: 6 }), S.armor, {}, true);
  b.add('torso', shell([[0.626, 0.104, 0.086, 0.14], [0.68, 0.122, 0.106, 0.1], [0.745, 0.1, 0.078, 0.16]], { thickness: 0.016, across: 2 }), DARK);
  b.add('torso', bellows(0.08, 0.078, 3, 10, 0.09), S.rubber, { at: [0, 0.574, 0.003], scale: [1, 1, 0.77] });
  b.add('torso', fuse([
    [beam([0.112, 0.752, 0.052], [0.052, 0.66, 0.11], 0.026, 0.01, { bevel: 0.003 })],
    [beam([0.052, 0.66, 0.11], [-0.075, 0.57, 0.072], 0.026, 0.01, { bevel: 0.003 })],
  ]), LEATHER);
  b.add('torso', fuse([[0.09, 0.722, 0.082, 0.55], [0.066, 0.685, 0.108, 0.5], [0.03, 0.645, 0.112, 0.55], [-0.006, 0.62, 0.106, 0.6]].map(([x, y, z, r]) => [
    cylinder(0.0085, 0.0095, 0.046, 6, 0), { at: [x, y, z], rot: [-0.25, 0, -r] as Vec3 }] as const)), S.brass);
  b.add('torso', block(0.036, 0.032, 0.014, { bevel: 0.005 }), PALE, { at: [-0.052, 0.648, 0.1], rot: [0.12, -0.35, 0] });
  b.add('torso', stud(0.009).rotateX(HALF_PI), RED, { at: [-0.054, 0.65, 0.109], rot: [0, -0.35, 0] });

  // Collar
  b.add('torso', shell([[0.748, 0.09, 0.078, 2.4], [0.776, 0.084, 0.074, 2.4], [0.806, 0.092, 0.084, 1.9]], { turn: Math.PI, thickness: 0.013, across: 8, inner: true }), S.hull);
  b.add('torso', tube([[-0.02, 0.054, 0.052], [0.03, 0.048, 0.048]], 9), SUIT_DARK, { at: [0, 0.785, 0.01] });

  // Shoulder caps, as large as the pods leave room for: two shells and a painted edge
  const cap: Placement = { at: [0.162, 0.735, 0.03], rot: [0, 0, -0.22], scale: [1.3, 1.25, 1.35] };
  b.add('torso', shell([[-0.034, 0.056, 0.066, 1.3], [0, 0.06, 0.071, 1.4], [0.03, 0.047, 0.057, 1.45], [0.048, 0.022, 0.03, 1.5], [0.052, 0.004, 0.006, 1.5]],
    { turn: HALF_PI, thickness: 0.014, across: 8 }), S.armor, cap, true);
  b.add('torso', shell([[-0.075, 0.052, 0.053, 0.7], [-0.05, 0.055, 0.062, 0.95], [-0.024, 0.051, 0.06, 1.05]],
    { turn: HALF_PI, thickness: 0.012, bevel: 0, across: 6 }), S.armorDark, { at: [0.153, 0.728, 0.008], rot: [0, 0, -0.14] }, true);
  b.add('torso', shell([[-0.031, 0.06, 0.071, 1.3], [-0.016, 0.0625, 0.074, 1.33]], { turn: HALF_PI, thickness: 0.006, bevel: 0, across: 8 }), PALE, cap, true);
  b.add('torso', bolts([[0, 0, 0.034], [0, 0, -0.034]], 0.008), DARK, { at: [0.222, 0.752, 0.03], rot: [0, 0, -0.95] }, true);

  // Belt: pouches in front, demolition charges behind, open tassets on the hips
  b.add('hips', shell([[0.488, 0.098, 0.074, Math.PI], [0.514, 0.094, 0.071, Math.PI]], { thickness: 0.016, across: 14, bevel: 0 }), LEATHER);
  b.add('hips', block(0.044, 0.036, 0.016, { bevel: 0.006 }), S.brass, { at: [0, 0.502, 0.077] });
  b.add('hips', fuse([0.5, 0.9].map((a) => [block(0.034, 0.044, 0.026, { bevel: 0.006, taper: [0.92, 0.75] }), { at: [Math.sin(a) * 0.1, 0.488, Math.cos(a) * 0.08], rot: [0, a, 0] }])), LEATHER, {}, true);
  b.add('hips', canister(0.024, 0.052, 7), MECH, { at: [0.06, 0.49, -0.086], rot: [0, 0, HALF_PI] }, true);
  b.add('hips', fuse([0.034, 0.086].map((x) => [cylinder(0.0255, 0.0255, 0.007, 7, 0).rotateZ(HALF_PI), { at: [x, 0.49, -0.086] }])), S.hazard, {}, true);
  b.add('hips', stud(0.0095), RED, { at: [0.06, 0.514, -0.092], rot: [-0.25, 0, 0] }, true);
  b.add('hips', shell([[0.4, 0.1, 0.07, 0.36], [0.44, 0.112, 0.08, 0.62], [0.485, 0.106, 0.077, 0.66]], { turn: HALF_PI + 0.1, thickness: 0.014 }), S.armor, {}, true);
  b.add('hips', hull([[-0.022, -0.078], [0.012, -0.078], [0.028, 0.03], [-0.022, 0.03]], 0.05, { bevel: 0.007, top: 1.3 }), S.armor, { at: [0, 0.452, 0.062], rot: [0.1, 0, 0] });

  // Pack between the pods: housing, radiator, fuel bottle, warning light
  b.add('torso', hull([[0.035, -0.1], [-0.02, -0.11], [-0.052, -0.06], [-0.058, 0.05], [-0.03, 0.095], [0.035, 0.095]], 0.15, { bevel: 0.016, top: 1.1 }), S.hull, { at: [0, 0.675, -0.105] });
  b.add('torso', fuse([0, 1, 2, 3, 4].map((i) => [chip(0.074, 0.008, 0.016), { at: [0, 0.622 + i * 0.019, -0.163], rot: [-0.5, 0, 0] }])), DARK);
  b.add('torso', canister(0.024, 0.13, 9), S.hazard, { at: [0, 0.775, -0.125], rot: [0, 0, HALF_PI] });
  b.add('torso', block(0.034, 0.014, 0.014, { bevel: 0.004 }), S.lightWarm, { at: [0, 0.728, -0.163] });
  b.add('torso', cylinder(0.03, 0.034, 0.05, 8, 0).rotateZ(-HALF_PI), DARK, { at: [0.084, 0.71, -0.165] }, true);
}

function addJets(b: ModelBuilder): void {
  const place = { at: POD, rot: POD_ROT };
  const pod = (geometry: ReturnType<typeof block>, surface: Surface): void => { b.add('jetL', geometry, surface, place, 'jetR'); };
  const S_ = 12;
  // Turbine core, seen through the gaps between the cowl panels
  pod(lathe([[0.07, -0.09], [0.084, -0.02], [0.082, 0.15]], 12), DARK);
  // Intake: rolled lip, bore, fan and spinner
  pod(lathe([[0.084, 0.15], [0.095, 0.163], [0.093, 0.182], [0.08, 0.19], [0.07, 0.18], [0.068, 0.14]], S_), PALE);
  pod(cylinder(0.07, 0.07, 0.004, S_, 0).translate(0, 0.142, 0), HEAT);
  pod(fuse(Array.from({ length: 6 }, (_, i) => [chip(0.052, 0.004, 0.026).rotateX(0.55).translate(0.04, 0, 0), { at: [0, 0.153, 0], rot: [0, (i / 6) * Math.PI * 2, 0] }] as const)), MECH);
  pod(lathe([[0.022, 0.146], [0.018, 0.165], [0.008, 0.178], [0, 0.18]], 10), S.hazard);
  // Cowl: three painted panels with gaps, darker lower skirt
  for (const turn of [0.35, 0.35 + (Math.PI * 2) / 3, 0.35 + (Math.PI * 4) / 3]) {
    pod(shell([[0.012, 0.094, 0.094, 0.72], [0.03, 0.101, 0.101, 0.92], [0.1, 0.103, 0.103, 0.94], [0.146, 0.095, 0.095, 0.82]], { turn, thickness: 0.016, bevel: 0.005, across: 6 }), S.armor);
    pod(shell([[-0.082, 0.077, 0.077, 0.7], [-0.045, 0.089, 0.089, 0.9], [-0.004, 0.094, 0.094, 0.94]], { turn: turn + 0.35, thickness: 0.012, bevel: 0.004, across: 4 }), S.hull);
  }
  pod(shell([[0.052, 0.1035, 0.1035, 0.93], [0.072, 0.1045, 0.1045, 0.93]], { turn: 0.35 + (Math.PI * 2) / 3, thickness: 0.003, bevel: 0, across: 6 }), S.hazard);
  pod(shell([[0.052, 0.1035, 0.1035, 0.93], [0.072, 0.1045, 0.1045, 0.93]], { turn: 0.35 + (Math.PI * 4) / 3, thickness: 0.003, bevel: 0, across: 6 }), S.hazard);
  // Gimbal ring, actuators, petal nozzle with a hot throat
  pod(lathe([[0.066, -0.118], [0.076, -0.112], [0.076, -0.094], [0.066, -0.088]], S_, true), PALE);
  pod(lathe([[0.052, -0.165], [0.06, -0.14], [0.056, -0.11]], 14), S.rubber);
  pod(fuse([0, 1, 2, 3].map((i) => { const a = i * HALF_PI + 0.5; return [cylinder(0.0065, 0.0065, 0.08, 6, 0), { at: [Math.sin(a) * 0.071, -0.138, Math.cos(a) * 0.071] }] as const; })), MECH);
  pod(fuse(Array.from({ length: 8 }, (_, i) => [shell([[-0.262, 0.079, 0.079, 0.34], [-0.215, 0.074, 0.074, 0.36], [-0.17, 0.054, 0.054, 0.37]], { turn: (i / 8) * Math.PI * 2, thickness: 0.008, bevel: 0, across: 1 })] as const)), MECH);
  pod(lathe([[0.05, -0.168], [0.064, -0.21], [0.07, -0.25]], 14).scale(-1, 1, 1), tint(S.brass, 0x6b4a3a));
  pod(cylinder(0.05, 0.05, 0.006, 14, 0).translate(0, -0.186, 0), S.thruster);
  // Swept fin with a hinged tab on the outside of each pod
  const fin = { at: POD, rot: [POD_ROT[0], 1.95, POD_ROT[2]] as Vec3 };
  b.add('jetL', hull([[0.09, -0.02], [0.12, -0.02], [0.2, 0.1], [0.2, 0.2], [0.165, 0.2], [0.09, 0.09]], 0.018, { bevel: 0.005 }), S.armor, fin, 'jetR');
  b.add('jetL', hull([[0.115, -0.045], [0.15, -0.045], [0.218, 0.06], [0.206, 0.09]], 0.011, { bevel: 0.003 }), PALE, fin, 'jetR');
  b.add('jetL', block(0.024, 0.012, 0.028, { bevel: 0.003 }), RED, { at: podFin(0.186, 0.203), rot: fin.rot }, 'jetR');
  // Yoke, fuel lines
  b.add('jetL', beam([0.092, 0.71, -0.165], [0.135, 0.708, -0.185], 0.05, 0.06, { bevel: 0.01 }), MECH, {}, 'jetR');
  b.add('jetL', horn([[0.075, 0.75, -0.15], [0.092, 0.79, -0.15], [0.12, 0.8, -0.13], [0.128, 0.775, -0.11]], 0.009, 0.009, 5, 6), S.rubber, {}, 'jetR');
  b.add('jetL', horn([[0.07, 0.6, -0.14], [0.09, 0.565, -0.17], [0.12, 0.575, -0.19], [0.14, 0.61, -0.2]], 0.0095, 0.0095, 5, 6), S.rubber, {}, 'jetR');
  const tip = podPoint(-0.5);
  const mid = podPoint(-0.36);
  b.add('flameL', horn([NOZZLE, mid, tip], 0.05, 0.002, 8, 5, 0.008), FLAME, {}, 'flameR');
}

/** Model-space point on the fin of the left pod. */
function podFin(z: number, y: number): Vec3 {
  const [rx, , rz] = POD_ROT;
  const ry = 1.95;
  const local: Vec3 = [-Math.sin(rz) * y, Math.cos(rz) * y, z];
  const y1 = local[1] * Math.cos(rx) - local[2] * Math.sin(rx);
  const z1 = local[1] * Math.sin(rx) + local[2] * Math.cos(rx);
  return [POD[0] + local[0] * Math.cos(ry) + z1 * Math.sin(ry), POD[1] + y1, POD[2] - local[0] * Math.sin(ry) + z1 * Math.cos(ry)];
}

function addHead(b: ModelBuilder): void {
  const skull = wrap([
    { at: 0.795, w: 0.042, d: 0.046, z: 0.012, n: 2.2 }, { at: 0.83, w: 0.06, d: 0.066, z: 0.006, n: 2.3 }, { at: 0.868, w: 0.07, d: 0.08, z: 0.002, n: 2.3 },
    { at: 0.905, w: 0.064, d: 0.074, z: 0, n: 2.2 }, { at: 0.931, w: 0.045, d: 0.054, z: -0.002, n: 2.1 }, { at: 0.944, w: 0.014, d: 0.018, z: -0.004, n: 2 },
  ]);
  b.add('head', solid(skull, 0.795, 0.862, 8, 2, 0.004), SUIT_DARK);
  b.add('head', solid(skull, 0.855, 0.944, 14, 4, 0.004), S.armor);
  // Brow plate, crown rib, neck guard
  b.add('head', shell([[0.88, 0.074, 0.093, 1.05], [0.9, 0.075, 0.094, 1.0], [0.92, 0.064, 0.078, 0.8]], { thickness: 0.014, bevel: 0.005, across: 10 }), PALE, { at: [0, 0, 0.004] });
  b.add('head', hull([[-0.086, -0.04], [-0.04, 0.016], [0.028, 0.02], [0.066, -0.014], [0.05, -0.022], [-0.03, 0.002], [-0.076, -0.046]], 0.03, { bevel: 0.005 }), PALE, { at: [0, 0.93, 0.004] });
  b.add('head', shell([[0.822, 0.078, 0.092, 0.8], [0.842, 0.077, 0.09, 1.1], [0.866, 0.074, 0.084, 0.9]], { turn: Math.PI, thickness: 0.013, across: 8 }), S.armor, { at: [0, 0, 0.006] });
  // Goggles on a strap
  const [housing, lens] = goggle(0.0275, 0.042, 10);
  b.add('head', housing, MECH, { at: [0.0325, 0.86, 0.066], rot: [0.02, 0.28, 0] }, true);
  b.add('head', lens, EMBER, { at: [0.0325, 0.86, 0.066], rot: [0.02, 0.28, 0] }, true);
  b.add('head', block(0.026, 0.018, 0.024, { bevel: 0.005 }), DARK, { at: [0, 0.861, 0.086] });
  b.add('head', shell([[0.848, 0.073, 0.084, 0.62], [0.868, 0.074, 0.085, 0.62]], { turn: HALF_PI, thickness: 0.008, across: 5 }), LEATHER, {}, true);
  // Breather: snout, front canister, cheek filters, hoses
  b.add('head', hull([[-0.04, -0.028], [0.028, -0.03], [0.042, -0.008], [0.03, 0.016], [-0.04, 0.016]], 0.056, { bevel: 0.009, top: 0.8 }), S.hull, { at: [0, 0.818, 0.082] });
  b.add('head', turned([[0.018, 0], [0.023, 0.006], [0.023, 0.018], [0.019, 0.024], [0.012, 0.024], [0.01, 0.016], [0, 0.016]], 10), DARK, { at: [0, 0.81, 0.108], rot: [0.25, 0, 0] });
  b.add('head', turned([[0.0185, 0], [0.0215, 0.004], [0.0215, 0.026], [0.018, 0.032], [0, 0.032]], 10), MECH, { at: [0.038, 0.81, 0.082], rot: [0.18, 0.7, 0] }, true);
  b.add('head', cylinder(0.0135, 0.0135, 0.004, 10, 0).rotateX(HALF_PI).translate(0, 0, 0.033), S.rubber, { at: [0.038, 0.81, 0.082], rot: [0.18, 0.7, 0] }, true);
  b.add('head', horn([[0.05, 0.805, 0.082], [0.076, 0.8, 0.05], [0.074, 0.806, 0.0], [0.05, 0.82, -0.07]], 0.0085, 0.0085, 5, 7), S.rubber, {}, true);
  b.add('head', cylinder(0.022, 0.026, 0.016, 9, 0).rotateZ(-HALF_PI), DARK, { at: [0.075, 0.862, -0.004] }, true);
  b.add('head', rod([0.08, 0.865, -0.02], [0.092, 0.965, -0.075], 0.004, 5, 0.002), DARK);
  b.add('head', block(0.034, 0.011, 0.01, { bevel: 0.003 }), RED, { at: [0, 0.88, -0.079] });
}

function addArms(b: ModelBuilder): void {
  b.add('armL', tube([[-0.01, 0.027, 0.027], [0.035, 0.034, 0.035], [0.068, 0.038, 0.042, 0.003], [0.1, 0.036, 0.039], [0.135, 0.043, 0.046], [0.17, 0.03, 0.03]], 9), SUIT, onLimb(ELBOW, SHOULDER, 0), 'armR');
  b.add('foreL', tube([[0.03, 0.024, 0.024], [0.09, 0.032, 0.033], [0.14, 0.037, 0.039], [0.185, 0.028, 0.03]], 10), SUIT, onLimb(HAND, ELBOW, 0), 'foreR');
  b.add('armL', shell([[-0.024, 0.041, 0.041, 0.7], [0.0, 0.043, 0.043, 0.95], [0.034, 0.041, 0.042, 0.8]], { turn: HALF_PI, thickness: 0.011, across: 6 }), S.armor, onLimb(ELBOW, SHOULDER, 0.46), 'armR');
  b.add('armL', bellows(0.033, 0.04, 2, 9), SUIT_DARK, onLimb(ELBOW, SHOULDER, 0.1), 'armR');
  b.add('foreL', shell([[-0.03, 0.034, 0.034, 0.9], [0.002, 0.039, 0.041, 1.2], [0.026, 0.034, 0.036, 0.8]], { turn: Math.PI, thickness: 0.012 }), MECH, onLimb(ELBOW, SHOULDER, 0.02), 'foreR');
  b.add('foreL', shell([[-0.06, 0.034, 0.034, 1.4], [-0.042, 0.038, 0.038, 1.7], [0.03, 0.045, 0.045, 1.8], [0.056, 0.041, 0.041, 1.2]], { turn: Math.PI, thickness: 0.013, across: 7 }), S.hull, onLimb(HAND, ELBOW, 0.54), 'foreR');
  b.add('foreL', shell([[-0.036, 0.041, 0.041, 0.4], [0.03, 0.05, 0.05, 0.55]], { turn: Math.PI, thickness: 0.011, across: 4 }), S.armor, onLimb(HAND, ELBOW, 0.54), 'foreR');
  b.add('foreL', bellows(0.032, 0.03, 2, 10), DARK, onLimb(HAND, ELBOW, 0.2), 'foreR');
  b.add('foreL', fist(1.2), SUIT_DARK, { at: HAND, rot: [0.15, 0, 0] }, 'foreR');

  // Demolition charge, in the right hand only while it is thrown
  const charge: Placement = { at: [-HAND[0], HAND[1] + 0.02, HAND[2] + 0.02], rot: [0, 0, HALF_PI] };
  b.add('charge', canister(0.03, 0.062, 7), MECH, charge);
  b.add('charge', cylinder(0.032, 0.032, 0.012, 7, 0), RED, charge);

  // Gauss pistol: tall slab body, vented jacket, twin rails, long magazine through the grip
  const gun = (y: number, z: number): Vec3 => [HAND[0], GUN_Y + y, z];
  const add = (geometry: ReturnType<typeof block>, surface: Parameters<ModelBuilder['add']>[2], at: Vec3, rot: Vec3 = [0, 0, 0]): void => { b.add('gunL', geometry, surface, { at, rot }, 'gunR'); };
  add(hull([[-0.075, -0.004], [0.13, -0.012], [0.15, 0.004], [0.15, 0.034], [0.12, 0.046], [-0.05, 0.046], [-0.082, 0.026]], 0.05, { bevel: 0.009 }), DARK, gun(0, 0.17));
  add(hull([[-0.05, 0], [0.1, 0], [0.115, 0.014], [0.1, 0.026], [-0.04, 0.026], [-0.056, 0.014]], 0.058, { bevel: 0.006 }), S.hull, gun(0.014, 0.17));
  add(hull([[-0.045, 0], [0.09, 0], [0.07, 0.014], [-0.03, 0.014]], 0.03, { bevel: 0.004 }), S.armor, gun(0.045, 0.17));
  add(fuse([0, 1, 2, 3].map((i) => [chip(0.062, 0.017, 0.009), { at: [0, 0, i * 0.021], rot: [0.35, 0, 0] }])), S.rubber, gun(0.027, 0.2));
  add(turned([[0.018, 0], [0.018, 0.05], [0.0135, 0.054], [0.0135, 0.07], [0.0215, 0.074], [0.0215, 0.11], [0.0095, 0.11], [0.009, 0.09], [0, 0.09]], 9), MECH, gun(0.014, 0.31));
  add(block(0.02, 0.012, 0.075, { bevel: 0.003 }), MECH, gun(-0.012, 0.335));
  add(hull([[-0.022, 0.0], [0.02, 0.0], [0.004, -0.09], [-0.034, -0.085]], 0.032, { bevel: 0.005 }), S.rubber, gun(-0.002, 0.152));
  add(hull([[-0.024, 0], [0.02, -0.004], [0.017, -0.024], [-0.027, -0.018]], 0.042, { bevel: 0.005 }), S.hazard, gun(-0.082, 0.144));
  add(fuse([[chip(0.009, 0.006, 0.048), { at: [0, -0.036, 0.2] }], [chip(0.009, 0.032, 0.006), { at: [0, -0.02, 0.224] }]]), MECH, gun(0, 0));
  add(block(0.06, 0.009, 0.03, { bevel: 0.002 }), RED, gun(0.003, 0.255));
  add(fuse([[chip(0.012, 0.012, 0.01), { at: [0, 0, 0] }], [chip(0.024, 0.014, 0.014), { at: [0, 0, -0.17] }]]), DARK, gun(0.056, 0.285));
}

function addLegs(b: ModelBuilder): void {
  const quads = (a: number, row: number): number => 1 + (row > 0 && row < 5 ? 0.05 * Math.cos(a * 4 + 0.4) : 0);
  b.add('thighL', tube([[-0.01, 0.035, 0.037], [0.03, 0.039, 0.043, 0.004], [0.075, 0.049, 0.053, 0.004], [0.125, 0.057, 0.06, 0.002], [0.165, 0.059, 0.062], [0.195, 0.052, 0.057], [0.215, 0.034, 0.04]], 14, quads), SUIT, onLimb(KNEE, HIP, 0), 'thighR');
  b.add('thighL', shell([[-0.045, 0.049, 0.052, 0.4], [-0.02, 0.056, 0.059, 0.6], [0.04, 0.062, 0.066, 0.5]], { turn: Math.PI - 0.3, thickness: 0.011, bevel: 0, across: 4 }), S.armorDark, onLimb(KNEE, HIP, 0.5), 'thighR');
  b.add('thighL', shell([[-0.058, 0.046, 0.05, 0.5], [-0.04, 0.052, 0.058, 0.85], [0.03, 0.058, 0.064, 0.95], [0.056, 0.055, 0.061, 0.5]], { turn: 0.3, thickness: 0.016, across: 6 }), S.armor, onLimb(KNEE, HIP, 0.5), 'thighR');
  // Holster strapped to the outside of each thigh
  b.add('thighL', shell([[-0.008, 0.055, 0.058, Math.PI], [0.008, 0.056, 0.059, Math.PI]], { thickness: 0.008, across: 12, bevel: 0 }), LEATHER, onLimb(KNEE, HIP, 0.62), 'thighR');
  b.add('thighL', hull([[-0.032, -0.056], [0.004, -0.062], [0.03, 0.022], [0.024, 0.04], [-0.036, 0.036]], 0.03, { bevel: 0.007 }), LEATHER, { at: [0.142, 0.392, 0.012], rot: [-0.15, 0, 0.1] }, 'thighR');

  b.add('shinL', cylinder(0.034, 0.034, 0.076, 9, 0).rotateZ(HALF_PI), DARK, { at: KNEE }, 'shinR');
  b.add('shinL', rod(KNEE, ANKLE, 0.032, 8, 0.028), DARK, {}, 'shinR');
  // Knee pad, armoured jump boot reaching to the knee, calf cylinder
  b.add('shinL', shell([[-0.042, 0.034, 0.04, 0.6], [-0.014, 0.045, 0.054, 1.0], [0.018, 0.045, 0.055, 1.0], [0.044, 0.032, 0.04, 0.55]], { thickness: 0.016, bevel: 0.0055 }), PALE, { at: [KNEE[0], KNEE[1], KNEE[2] - 0.004], scale: [1.18, 1.1, 1.15] }, 'shinR');
  b.add('shinL', shell([[-0.09, 0.042, 0.046, 1.0], [-0.06, 0.049, 0.053, 1.25], [0.02, 0.055, 0.06, 1.35], [0.052, 0.05, 0.057, 0.8]], { thickness: 0.017, bevel: 0.0055, across: 7 }), S.armor, onLimb(ANKLE, KNEE, 0.5), 'shinR');
  b.add('shinL', shell([[-0.06, 0.054, 0.058, 0.26], [0.03, 0.06, 0.066, 0.34], [0.045, 0.057, 0.064, 0.3]], { thickness: 0.012, across: 3 }), PALE, onLimb(ANKLE, KNEE, 0.5), 'shinR');
  b.add('shinL', shell([[-0.075, 0.042, 0.048, 0.9], [-0.03, 0.05, 0.062, 1.2], [0.03, 0.052, 0.064, 1.1], [0.05, 0.048, 0.056, 0.7]], { turn: Math.PI, thickness: 0.014, across: 7 }), S.hull, onLimb(ANKLE, KNEE, 0.52), 'shinR');
  b.add('shinL', rod([0.098, 0.225, -0.044], [0.102, 0.155, -0.072], 0.0135, 6), MECH, {}, 'shinR');
  b.add('shinL', rod([0.102, 0.16, -0.07], [0.103, 0.07, -0.08], 0.0075, 5), PALE, {}, 'shinR');
  const [upper, sole, cap] = boot(0.09, 0.205, ANKLE[1]);
  const at = { at: ANKLE, rot: [0, 0.12, 0] as Vec3 };
  b.add('footL', upper, DARK, at, 'footR');
  b.add('footL', sole, S.rubber, at, 'footR');
  b.add('footL', cap, PALE, at, 'footR');
}
