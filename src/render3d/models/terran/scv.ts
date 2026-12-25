import type { BufferGeometry } from 'three';
import {
  block, blow, clamp01, coil, cylinder, gem, horn, lathe, lerp, ModelBuilder, Pattern, S, smooth, tint,
  type AnimState, type Model, type Poses, type Surface, type Vec3,
} from '../../kit';
import {
  along, beam, box, cap, DARK, fuse, globe, HALF_PI, hide, hose, hull, legSolver, MECH, onSurface, PALE, piston, rivets, rod, shell, solid,
  turned, wrap, type Patch,
} from './parts';
import { bootStep, chance, hold, pulse, type Gait } from './suitKit';
import { AMBER, CHIPS, chips, CRYSTAL, CRYSTAL_PALE, drillBit, inward, LAMP, shard, YELLOW } from './workerParts';

const SPARK = tint(S.lightBlue, 0xbfe8ff, { glow: 5 });
const BIT = tint(S.steel, 0xa2a8ad, { metal: 0.85, rough: 0.32 });
const GLASS = tint(S.glass, 0x3f93bd, { glow: 0.7, rough: 0.1 });
const GLINT = tint(S.hull, 0xe8f6ff, { metal: 0, rough: 0.2, glow: 0.45, detail: 0, wear: 0 });
/** The cab is shaded by its own frame, so everything in it glows a little to stay readable from far away. */
const HELMET = tint(YELLOW, 0xf2b01e, { glow: 0.32, wear: 0.25 });
const VEST = tint(S.rubber, 0xe8661c, { rough: 0.8, glow: 0.3 });
const SKIN = tint(S.rubber, 0xc98d68, { rough: 0.6, glow: 0.2 });
const CAB = tint(S.gunmetal, 0x4b545d, { metal: 0.3, rough: 0.6, glow: 0.06 });
const GOGGLES = tint(S.glass, 0x59c8ff, { glow: 1.1 });
const STRIPES = tint(YELLOW, 0xd9981c, { pattern: Pattern.Hazard });
const VENT = tint(S.gunmetal, 0x4a5058, { pattern: Pattern.Grille });
const FLAME = tint(S.thruster, 0x58b4ff, { glow: 2.4 });
const CORE = tint(S.thruster, 0xd8f0ff, { glow: 5 });
/** Toe caps: the palest plates on it, so that every step is seen from above. */
const TOECAP = tint(S.hull, 0xe2e4e0, { metal: 0.08, rough: 0.58, wear: 0.35 });

const SIDES = [[1, 'L'], [-1, 'R']] as const;
/** Drill axis and tip, claw axis. */
const DX = -0.35;
const DY = 0.4;
const TIP = 0.49;
const CX = 0.35;
/** The legs stand this much further apart than they were drawn, so that tub and arms leave the boots in sight. */
const WIDER = 0.055;
const NOZZLE: Vec3 = [0.155, 0.435, -0.31];

/** Skips along on its jets: a short push from one boot, then a float to the other. */
const GAIT: Gait = { cycle: 1.7, stance: 0.15, lift: 0.075, split: 0.03, match: 0.03, push: 0.5, land: -0.18, ankle: 0.075, tip: 0.125, heel: 0.085 };

/** The round tub, the glass bubble on it, and the driver's helmet. */
const TUB = wrap([
  { at: 0.34, w: 0.12, d: 0.12 }, { at: 0.375, w: 0.185, d: 0.18, z: 0.005 }, { at: 0.45, w: 0.24, d: 0.232, z: 0.01 },
  { at: 0.53, w: 0.258, d: 0.25, z: 0.01 }, { at: 0.6, w: 0.24, d: 0.238, z: 0.01 },
]);
const BUBBLE = globe(0.218, 0.262, 0.222, 2.15);
const DOME: Vec3 = [0, 0.605, 0.01];

/**
 * One-person work suit: a driver in a big glass bubble on a round tub, stubby boots, a drill on the right arm
 * and a pincer on the left. Two small jets carry it from step to step.
 */
export function scv(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.345, 0])
    .part('body', [0, 0.37, 0], 'hips')
    .part('driver', [0, 0.64, 0.0], 'body')
    .part('jets', [0, 0.52, -0.24], 'body')
    .part('flame', NOZZLE, 'jets')
    .part('armL', [0.29, 0.555, -0.01], 'body')
    .part('foreL', [CX, 0.415, -0.015], 'armL')
    .part('clawIn', [CX - 0.04, DY, 0.2], 'foreL')
    .part('clawOut', [CX + 0.04, DY, 0.2], 'foreL')
    .part('crystal', [CX, DY, 0.35], 'foreL')
    .part('gas', [CX, DY, 0.35], 'foreL')
    .part('armR', [-0.29, 0.555, -0.01], 'body')
    .part('foreR', [DX, 0.415, -0.015], 'armR')
    .part('drill', [DX, DY, 0.2], 'foreR')
    .part('spark', [DX, DY, TIP], 'foreR');
  for (const [side, n] of SIDES) {
    b.part(`thigh${n}`, [(0.115 + WIDER) * side, 0.335, -0.015], 'hips')
      .part(`shin${n}`, [(0.13 + WIDER) * side, 0.205, 0.045], `thigh${n}`)
      .part(`foot${n}`, [(0.14 + WIDER) * side, 0.075, -0.015], `shin${n}`);
  }
  tub(b);
  cockpit(b);
  engine(b);
  for (const [side, n] of SIDES) {
    arm(b, side, n);
    leg(b, side, n);
  }
  claw(b);
  cargo(b);
  drill(b);
  return b.build({
    height: 0.9, radius: 0.42, strikeReach: 0.8,
    muzzles: [{ part: 'spark', at: [DX, DY, TIP] }],
    exhausts: [{ part: 'jets', at: NOZZLE }, { part: 'jets', at: [-NOZZLE[0], NOZZLE[1], NOZZLE[2]] }],
  }, animate);
}

const legL = legSolver('thighL', 'shinL', 'footL', [0.335, -0.015], [0.205, 0.045], [0.075, -0.015]);
const legR = legSolver('thighR', 'shinR', 'footR', [0.335, -0.015], [0.205, 0.045], [0.075, -0.015]);
const fraction = (v: number): number => v - Math.floor(v);
/** Height of the float between two steps: 0 at every landing, long at the top. */
const float = (step: number): number => { const t = fraction(step); return t < 0.14 ? -0.55 * Math.sin((t / 0.14) * Math.PI) : Math.sin(((t - 0.14) / 0.86) * Math.PI); };

function animate(p: Poses, s: AnimState): void {
  const go = smooth(s.move / 0.4);
  const still = 1 - go;
  // Mining, building and repairing. `busy` turns the same work into welding
  const work = s.work * (1 - s.combat) * still;
  const weld = Math.min(1, s.busy) * still * (1 - s.combat);
  const mine = work * (1 - weld);
  const fight = s.combat * still;
  const load = s.cargo > 0 ? 1 - Math.max(mine, s.combat) : 0;
  const relaxed = still * (1 - s.combat) * (1 - Math.max(work, weld));
  const breath = Math.sin(s.time * 1.9 + s.seed * 9);

  // --- Skipping: lands, gives in the knees, jets push it into the next float
  const step = (s.stride / GAIT.cycle + s.seed) * 2;
  const side = Math.cos(step * Math.PI);
  const sideLate = Math.cos((step - 0.22) * Math.PI);
  const air = float(step) * go;
  const airLate = float(step - 0.16) * go;
  // Pitches into a start and out of a stop: strongest half way between standing and full speed
  const surge = 4 * s.move * (1 - Math.min(1, s.move));

  // --- Idle habits, one at a time
  let look = 0;
  let wipe = 0;
  let whirl = 0;
  let turns = 0;
  let tap = 0;
  let scrub = 0;
  if (relaxed > 0.01) {
    const slot = s.time / 3.8 + s.seed * 11;
    const n = Math.floor(slot);
    const u = slot - n;
    const pick = chance(n, s.seed);
    const ease = hold(u, 0.16) * relaxed;
    if (pick < 0.34) look = Math.sin(u * Math.PI * 2) * ease;
    else if (pick < 0.62 && s.cargo === 0) { wipe = ease; scrub = Math.sin(u * 32); }
    else if (pick < 0.86) { whirl = ease; turns = smooth((u - 0.25) / 0.6) * Math.PI * 8; }
    else tap = Math.max(0, Math.sin(u * 38)) * ease;
  }

  // --- Drilling: lean in, bite, shake, back off to clear the hole
  const beat = fraction(s.time * 0.62 + s.seed);
  const push = smooth(beat * 6) * (1 - smooth((beat - 0.8) * 7));
  const bite = mine * push;
  const shake = Math.sin(s.time * 78) * bite;
  // --- Welding: a bead of a few flashes, then a look at the seam
  const seam = fraction(s.time * 0.45 + s.seed);
  const arc = weld * (seam < 0.68 ? 1 : 0);
  const along_ = Math.sin(s.time * 1.9);

  // --- Fighting: haul the drill back, ram it in at contact, grind while it rests there
  const back = coil(s, 0.2) * still;
  const hit = blow(s, 0.3) * still;
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const grind = Math.sin(s.time * 90) * hit;

  const { hips, body, driver, jets, armL, armR, foreL, foreR } = p;
  hips.y = air * 0.062 - 0.03 * go - 0.012 - 0.02 * load * still - 0.03 * Math.max(mine, weld * 0.6) - 0.035 * fight - 0.02 * back + breath * 0.003 * relaxed;
  hips.z = 0.03 * bite - 0.06 * back + 0.075 * hit;
  hips.x = -0.022 * side * go;
  hips.rz = 0.05 * side * go;
  hips.ry = -0.12 * side * go;
  const yaw = Math.max(-0.9, Math.min(0.9, s.aim)) * s.combat;

  const shuffle = still * clamp01(Math.abs(s.turn) / 2.2);
  const lunge = 0.075 * Math.max(fight, mine * 0.9, weld * 0.6);
  p.thighL.ry = p.thighR.ry = -hips.ry;
  p.thighL.rz = 0.05 * still - hips.rz - hips.x * 3;
  p.thighR.rz = -0.05 * still - hips.rz - hips.x * 3;
  bootStep(legL, p, p.thighL, p.shinL, p.footL, GAIT, s.stride, s.seed, go, shuffle, hips.y, lunge - hips.z, 0.1 * still);
  bootStep(legR, p, p.thighR, p.shinR, p.footR, GAIT, s.stride, s.seed + 0.5, go, shuffle, hips.y, -lunge - hips.z, -0.1 * still, 0.14 * tap);

  // The tub leans into the flight, back against a load, and arrives a little after the hips
  body.rx = lerp(0.2 * go + 0.22 * surge, -0.07 * go + 0.1 * surge, load) - 0.09 * load * still - airLate * 0.07
    + bite * 0.12 + mine * 0.06 + weld * 0.13 + back * -0.2 + hit * 0.22 + shake * 0.012 + grind * 0.01 + breath * 0.012 * relaxed;
  body.ry = yaw - hips.ry + 0.13 * sideLate * go + 0.2 * mine + 0.12 * bite + 0.24 * weld - 0.16 * fight - 0.42 * back + 0.62 * hit + 0.3 * look - 0.18 * whirl + 0.12 * wipe;
  body.rz = -hips.rz * 1.5 - s.turn * 0.075 * go + 0.03 * Math.sin(s.time * 0.7 + s.seed * 8) * relaxed + 0.05 * wipe + shake * 0.008;
  body.y = -0.012 * tap;

  // The driver bounces in the seat, looks where it is going and watches the work
  driver.y = -airLate * 0.018 + shake * 0.004;
  driver.rx = -body.rx * 0.55 + 0.16 * mine + 0.22 * weld * (seam < 0.68 ? 1 : 0.2) + airLate * 0.1 - 0.12 * load + 0.1 * hit;
  driver.ry = look * 0.9 + Math.max(-0.7, Math.min(0.7, s.turn * 0.22)) - 0.4 * mine - 0.3 * weld + 0.35 * along_ * weld * (seam < 0.68 ? 0.4 : 1)
    + 0.5 * load * still * Math.sin(s.time * 1.1) + 0.45 * wipe * scrub * 0.6 - 0.75 * whirl - 0.25 * fight;
  driver.rz = -body.rz * 0.8 + 0.12 * Math.sin(s.time * 0.9 + s.seed * 5) * relaxed + 0.1 * wipe;

  // --- Right arm: the drill
  const swing = side * go;
  armR.rx = 0.12 + breath * 0.02 * relaxed + 0.12 * go - swing * 0.16 - airLate * 0.1 - mine * 0.25 - bite * 0.5 - weld * 0.5 + fight * 0.42 + back * 0.62 - hit * 1.5 - whirl * 0.55;
  foreR.rx = lerp(0.42, -0.3, go) + airLate * 0.1 - mine * 0.32 + bite * 0.42 - weld * 0.1 - fight * 0.86 - back * 0.5 + hit * 1.35 - whirl * 0.45 + shake * 0.02 + grind * 0.02;
  armR.rz = -0.06 - 0.05 * airLate - 0.12 * back;
  foreR.ry = 0.08 + 0.16 * mine + 0.12 * weld - 0.12 * hit + 0.25 * whirl + 0.14 * load;
  // The torch sits under the drill: roll the wrist to bring it up
  foreR.rz = -1.1 * weld;
  p.drill.z = shake * 0.006 + grind * 0.006;
  const spin = Math.max(mine > 0.02 ? 1 : 0, s.combat > 0.02 ? 1 : 0);
  p.drill.rz = spin > 0 ? s.time * 21 : turns;

  // --- Left arm: the pincer
  armL.rx = lerp(0.12 - breath * 0.02 * relaxed + 0.12 * go + swing * 0.16, -0.62 + airLate * 0.05, load) - airLate * 0.12 - 0.2 * mine - 0.35 * weld - 0.3 * fight + 0.3 * hit - 1.25 * wipe;
  foreL.rx = lerp(lerp(0.4, -0.28, go), 0.38, load) + 0.1 * mine + 0.12 * weld - 0.5 * fight * (1 - hit) - 1.12 * wipe + 0.05 * tap;
  armL.rz = 0.06 + 0.05 * airLate + 0.1 * bite + 0.1 * wipe;
  armL.ry = -0.22 * load;
  foreL.ry = -0.1 - 0.5 * load - 0.22 * weld - 0.2 * wipe + 0.26 * scrub * wipe - 0.2 * fight;
  foreL.rz = 0.25 * (1 - load) * (1 - wipe) - 0.4 * wipe;
  const snap = relaxed * Math.max(0, Math.sin(s.time * 0.8 + s.seed * 30) - 0.8) * 5;
  const grip = s.cargo > 0 ? 0.2 : 0.2 + 0.24 * snap * Math.abs(Math.sin(s.time * 9)) + 0.25 * bite + 0.25 * back - 0.12 * wipe - 0.14 * weld;
  p.clawIn.ry = -grip;
  p.clawOut.ry = grip;
  hide(p, 'crystal', s.cargo === 1 ? 1 : 0);
  hide(p, 'gas', s.cargo === 2 ? 1 : 0);

  // --- Jets: push at every lift-off, swing back with speed, idle with a pilot flame
  const lift = pulse(fraction(step) - 0.08, 0.1, 0.55) * go;
  jets.rx = 0.5 * go + 0.35 * surge - 0.25 * load * go + 0.3 * lift - 0.12 * look;
  jets.rz = -s.turn * 0.05 * go;
  const flicker = 0.86 + 0.14 * Math.sin(s.time * 51 + s.seed * 40);
  const burn = (0.16 + 0.3 * go + 0.75 * lift + 0.4 * surge + 0.25 * hit) * flicker;
  p.flame.sy = burn;
  p.flame.sz = Math.min(1.1, 0.6 + burn * 0.4);

  // --- Sparks at the tip of whichever tool is cutting
  const flash = 0.65 + 0.6 * Math.abs(Math.sin(s.time * 53) * Math.sin(s.time * 37 + 1));
  const gap = arc > 0 && chance(Math.floor(s.time * 26), s.seed) > 0.28 ? 1 : 0;
  hide(p, 'spark', gap > 0 ? flash * 1.15 : bite > 0.6 ? flash : since > -0.02 && since < 0.14 && hit > 0.5 ? flash : 0);
  if (weld > 0.5) { p.spark.y = -0.095; p.spark.z = -0.075; }
  p.spark.rz = Math.floor(s.time * 24) * 1.7;

  if (s.death > 0) die(p, s);
}

/** Jets cut out: it sits down hard, rocks, tips over on the drill, and the driver slumps into the straps. */
function die(p: Poses, s: AnimState): void {
  const fall = clamp01(s.death * 3.4);
  const t = fall * fall;
  const bump = pulse(s.death * 3.4 - 1, 0.12, 0.6);
  const tip = clamp01((s.death - 0.22) / 0.26) ** 2;
  const rest = pulse(s.death - 0.48, 0.03, 0.2);
  p.hips.x = p.hips.z = 0;
  p.hips.y = -0.21 * t + 0.035 * bump + 0.03 * tip;
  // The cage is dented where it struck
  p.hips.sx = 1 - 0.14 * smooth((s.death - 0.46) / 0.12);
  p.hips.rx = -0.16 * t + 0.22 * bump + 0.18 * tip;
  p.hips.rz = 1.42 * tip - 0.07 * rest;
  p.hips.ry = 0.25 * tip;
  p.body.rx = 0.1 * bump + 0.1 * tip;
  p.body.ry = p.body.rz = 0;
  p.thighL.ry = p.thighR.ry = 0;
  p.thighL.rz = 0.3 * t;
  p.thighR.rz = -0.3 * t;
  p.thighL.rx = -1.25 * t + 0.15 * bump;
  p.thighR.rx = -1.15 * t - 0.1 * bump;
  p.shinL.rx = 0.65 * t;
  p.shinR.rx = 0.5 * t;
  p.footL.rx = 0.2 * t;
  p.footR.rx = 0.3 * t;
  p.footL.rz = p.footR.rz = p.footL.ry = p.footR.ry = 0;
  p.armL.rx = -0.7 * t * (1 - tip) - 1.15 * tip;
  p.armR.rx = -0.6 * t * (1 - tip) + 0.1 * tip;
  p.armL.rz = 0.35 * t * (1 - tip) - 0.5 * tip;
  p.armR.rz = -0.45 * t - 1.3 * tip;
  p.foreL.rx = 0.25 * t + 0.2 * bump;
  p.foreR.rx = 0.3 * t - 0.42 * tip;
  p.foreL.ry = p.foreR.ry = p.armL.ry = 0;
  p.foreL.rz = p.foreR.rz = 0;
  p.clawIn.ry = -0.2 - 0.3 * t;
  p.clawOut.ry = 0.2 + 0.3 * t;
  p.drill.rz = s.time * 21 * (1 - tip);
  p.driver.rx = 0.25 * bump + 0.5 * tip;
  p.driver.rz = -0.35 * tip;
  p.driver.ry = 0.2 * tip;
  p.driver.y = -0.025 * tip;
  p.jets.rx = 0.2 * t;
  hide(p, 'spark', 0);
  const cough = s.death < 0.2 ? Math.max(0, Math.sin(s.death * 70)) : 0;
  p.flame.sy = Math.max(0.0001, 0.8 * cough);
  p.flame.sz = Math.max(0.0001, cough);
}

function tub(b: ModelBuilder): void {
  b.add('hips', cylinder(0.105, 0.09, 0.05, 14, 0.012), DARK, { at: [0, 0.35, -0.01] });
  b.add('hips', rod([-0.2, 0.335, -0.015], [0.2, 0.335, -0.015], 0.036, 10), MECH);
  b.add('hips', hull([[-0.03, -0.045], [0.02, -0.045], [0.04, 0.03], [-0.03, 0.03]], 0.09, { bevel: 0.01, top: 1.3 }), PALE, { at: [0, 0.325, 0.075] });

  // Dark steel bowl under painted cheeks, so the seams between them are real gaps
  b.add('body', solid(TUB, 0.352, 0.6, 20, 6, 0.01), DARK);
  const cheek = { v: [0.4, 0.578] as const, grid: [7, 5] as const, t: 0.026, raise: 0.016, bevel: 0.007, round: 0.22 };
  b.add('body', shell(TUB, { ...cheek, u: [0.075, 0.2] }), S.armor, {}, true);
  b.add('body', shell(TUB, { ...cheek, u: [0.3, 0.415], v: [0.42, 0.578] }), S.armor, {}, true);
  b.add('body', shell(TUB, { u: [-0.06, 0.06], v: [0.47, 0.578], grid: [6, 3], t: 0.022, raise: 0.013, bevel: 0.006, round: 0.15 }), S.armor);
  b.add('body', shell(TUB, { u: [0.09, 0.185], v: [0.532, 0.552], grid: [6, 1], t: 0.004, raise: 0.0185, bevel: 0 }), PALE, {}, true);
  b.add('body', rivets(TUB, [[0.09, 0.425], [0.187, 0.425], [0.312, 0.44], [0.403, 0.44], [0.403, 0.56]], 0.0075, 0.016), PALE, {}, true);
  // Belly plates and a striped bumper that curves like a grin
  b.add('body', shell(TUB, { u: [-0.07, 0.07], v: [0.366, 0.41], grid: [6, 2], t: 0.016, raise: 0.01, bevel: 0.005 }), MECH);
  b.add('body', shell(TUB, { u: [-0.125, 0.125], v: [0.392, 0.442], grid: [12, 1], t: 0.03, raise: 0.034, bevel: 0.009, warp: (x, y) => [x, y + 0.75 * x * x] }), STRIPES);
  b.add('body', fuse([-0.05, -0.025, 0, 0.025, 0.05].map((u) => [box(0.012, 0.012, 0.024), onSurface(TUB, u, 0.459, 0.012)])), MECH);

  // Round headlights with painted lids: the face
  const eye = onSurface(TUB, 0.096, 0.485, 0);
  const at: Vec3 = [eye.at[0], eye.at[1] + 0.012, eye.at[2] + 0.004];
  const rot: Vec3 = [0.06, 0.32, 0];
  b.add('body', turned([[0, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.045], [0.045, 0.052], [0.04, 0.036]], 16), PALE, { at, rot }, true);
  b.add('body', turned([[0.043, 0.036], [0.028, 0.047], [0, 0.051]], 14), LAMP, { at, rot }, true);
  b.add('body', shell(globe(0.058, 0.058, 0.066), { u: [-0.2, 0.2], v: [0.62, 1.35], grid: [7, 2], t: 0.01, raise: 0.005, bevel: 0.003 }), S.armor, { at, rot }, true);

  // Steel collar that holds the glass
  const collar = wrap([{ at: 0.58, w: 0.245, d: 0.242, z: 0.01 }, { at: 0.63, w: 0.225, d: 0.228, z: 0.01 }]);
  b.add('body', shell(collar, { u: [0, 1], v: [0.588, 0.624], grid: [22, 1], t: 0.03, raise: 0.014, bevel: 0.007 }), PALE);
  b.add('body', rivets(collar, [0.05, 0.16, 0.27, 0.38].map((u) => [u, 0.606] as const), 0.007, 0.013), DARK, {}, true);
}

/** Bubble, driver and roll bar. Only the far wall of the glass is drawn, from inside: that makes it see-through. The crown stays
 * open, or it would keep the sun off the driver. */
function cockpit(b: ModelBuilder): void {
  b.add('body', cylinder(0.215, 0.215, 0.012, 20, 0), CAB, { at: [0, 0.605, 0.01] });
  b.add('body', inward(BUBBLE, [0, 1], [0.02, 0.72], 24, 4), GLASS, { at: DOME });
  // Reflections on the near side
  const glint = (u: number, w: number, low: number, high: number): BufferGeometry => {
    const at = (y: number): Vec3 => BUBBLE(u, y);
    return horn([0, 0.25, 0.5, 0.75, 1].map((k) => at(lerp(low, high, k))), w, w * 0.3, 4, 5).scale(1.004, 1.004, 1.004);
  };
  b.add('body', glint(0.115, 0.007, 0.5, 1.1), GLINT, { at: DOME });
  b.add('body', glint(0.622, 0.008, 0.5, 1.1), GLINT, { at: DOME });

  // Roll bar behind the driver, frame of the front door, beacon
  const arch = (z: number, half: number): Patch => {
    const patch: Patch = (u, v) => {
      const d = z + u * half;
      const k = Math.sqrt(Math.max(0, 1 - (d / 0.222) ** 2));
      return [Math.cos(v) * 0.22 * k, Math.sin(v) * 0.262 * k, d];
    };
    patch.inward = true;
    return patch;
  };
  b.add('body', shell(arch(-0.085, 0.022), { u: [-1, 1], v: [0, Math.PI], grid: [1, 14], t: 0.026, raise: 0.012, bevel: 0.005 }), S.armor, { at: DOME });
  b.add('body', shell(arch(0.095, 0.01), { u: [-1, 1], v: [0, Math.PI], grid: [1, 14], t: 0.014, raise: 0.006, bevel: 0.003 }), PALE, { at: DOME });
  b.add('body', cylinder(0.026, 0.03, 0.02, 10, 0.004), DARK, { at: [0, 0.858, -0.078] });
  b.add('body', lathe([[0.02, 0], [0.02, 0.018], [0.012, 0.032], [0, 0.036]], 10), AMBER, { at: [0, 0.866, -0.078] });

  // Seat, dash with a lit screen, control levers
  b.add('body', hull([[-0.03, 0], [0.02, 0], [0.012, 0.13], [-0.03, 0.14]], 0.13, { bevel: 0.012, top: 0.8 }), CAB, { at: [0, 0.61, -0.075] });
  b.add('body', hull([[0, 0], [0.06, 0], [0.05, 0.035], [0.015, 0.045]], 0.2, { bevel: 0.007, top: 0.85 }), DARK, { at: [0, 0.61, 0.12] });
  b.add('body', block(0.08, 0.006, 0.026, { bevel: 0.002 }), tint(S.lightGreen, 0x5affa0, { glow: 1.6 }), { at: [0, 0.648, 0.138], rot: [-0.5, 0, 0] });
  b.add('body', rod([0.075, 0.61, 0.1], [0.07, 0.668, 0.092], 0.008, 6), PALE, {}, true);

  // The driver: big helmet with a lamp, orange vest, hands on the levers
  b.add('driver', solid(wrap([{ at: 0.6, w: 0.058, d: 0.045 }, { at: 0.66, w: 0.075, d: 0.052 }, { at: 0.69, w: 0.05, d: 0.04 }]), 0.6, 0.69, 12, 3, 0.008), VEST);
  b.add('driver', horn([[0.066, 0.672, 0.0], [0.098, 0.635, 0.035], [0.074, 0.668, 0.088]], 0.02, 0.016, 6, 5), VEST, {}, true);
  b.add('driver', gem(0.021, 1), DARK, { at: [0.072, 0.67, 0.09] }, true);
  // Head: chin and ears, goggles, hard hat with a brim, a rib and a lamp
  const skull = globe(0.078, 0.082, 0.082, 2.2);
  const head: Vec3 = [0, 0.75, 0.0];
  b.add('driver', shell(skull, { u: [0, 1], v: [-1.35, 0.25], grid: [14, 5], t: 0.004, raise: 0, bevel: 0 }), SKIN, { at: head });
  b.add('driver', shell(skull, { u: [-0.2, 0.2], v: [-0.18, 0.2], grid: [8, 1], t: 0.012, raise: 0.01, bevel: 0.004 }), S.rubber, { at: head });
  for (const [side] of SIDES) {
    b.add('driver', shell(skull, { u: side > 0 ? [0.02, 0.13] : [-0.13, -0.02], v: [-0.13, 0.15], grid: [3, 2], t: 0.012, raise: 0.016, bevel: 0.003, round: 0.4 }), GOGGLES, { at: head });
  }
  b.add('driver', shell(skull, { u: [-0.09, 0.09], v: [-0.52, -0.42], grid: [6, 1], t: 0.004, raise: 0.003, bevel: 0, warp: (x, y) => [x, y + 14 * x * x] }), DARK, { at: head });
  const hat = globe(0.094, 0.09, 0.1, 2.1);
  const crown: Vec3 = [0, 0.768, -0.004];
  const tipped: Vec3 = [-0.1, 0, 0];
  b.add('driver', shell(hat, { u: [0, 1], v: [0.02, HALF_PI - 0.03], grid: [18, 5], t: 0.006, raise: 0.002, bevel: 0 }), HELMET, { at: crown, rot: tipped });
  b.add('driver', lathe([[0.08, -0.004], [0.098, -0.006], [0.112, -0.004], [0.112, 0.004], [0.094, 0.01]], 18), HELMET, { at: [0, crown[1] + 0.004, 0.014], rot: tipped, scale: [0.97, 1, 1.12] });
  b.add('driver', shell(hat, { u: [-0.03, 0.03], v: [0.35, 2.85], grid: [2, 10], t: 0.012, raise: 0.01, bevel: 0.003 }), PALE, { at: crown, rot: tipped });
  b.add('driver', cylinder(0.021, 0.021, 0.024, 10, 0.004).rotateX(HALF_PI), DARK, { at: [0, 0.806, 0.094] });
  b.add('driver', cylinder(0.016, 0.016, 0.006, 10, 0).rotateX(HALF_PI), LAMP, { at: [0, 0.806, 0.108] });
  b.add('driver', cylinder(0.024, 0.024, 0.018, 10, 0.004).rotateZ(HALF_PI), DARK, { at: [0.083, 0.738, -0.004] }, true);
}

/** Engine on its back: painted hood, vents, fuel bottles, and two jets that swivel. */
function engine(b: ModelBuilder): void {
  b.add('body', hull([[-0.075, 0.03], [-0.045, 0], [0.06, 0], [0.06, 0.2], [-0.02, 0.2], [-0.075, 0.13]], 0.25, { bevel: 0.016, top: 0.88 }), DARK, { at: [0, 0.42, -0.255] });
  b.add('body', hull([[-0.085, 0.0], [-0.07, -0.008], [0.055, 0.052], [0.055, 0.07], [-0.03, 0.07], [-0.085, 0.022]], 0.2, { bevel: 0.01, top: 0.9 }), S.armor, { at: [0, 0.568, -0.255] });
  b.add('body', block(0.1, 0.014, 0.075, { bevel: 0.005 }), VENT, { at: [0, 0.622, -0.315], rot: [-0.72, 0, 0] });
  b.add('body', block(0.13, 0.014, 0.09, { bevel: 0.005 }), VENT, { at: [0, 0.505, -0.334], rot: [-HALF_PI, 0, 0] });
  b.add('body', block(0.036, 0.012, 0.018, { bevel: 0.003 }), AMBER, { at: [0.045, 0.562, -0.338], rot: [-HALF_PI, 0, 0] }, true);
  // Fuel bottles
  b.add('body', lathe([[0, -0.085], [0.028, -0.082], [0.038, -0.065], [0.038, 0.055], [0.028, 0.075], [0.012, 0.082], [0.012, 0.096], [0, 0.096]], 12), YELLOW, { at: [0.152, 0.55, -0.24] }, true);
  b.add('body', fuse([-0.035, 0.035].map((y) => [cylinder(0.042, 0.042, 0.014, 12, 0), { at: [0, y, 0] }])), DARK, { at: [0.152, 0.55, -0.24] }, true);
  // Stub exhausts
  b.add('body', rod([0.07, 0.6, -0.23], [0.085, 0.69, -0.265], 0.018, 8, 0.021), MECH, {}, true);
  b.add('body', cylinder(0.015, 0.015, 0.004, 8, 0), S.frame, { at: [0.0853, 0.6925, -0.266], rot: [-0.37, 0, -0.16] }, true);

  // Jets
  b.add('jets', rod([-0.17, 0.52, -0.25], [0.17, 0.52, -0.25], 0.024, 8), MECH);
  const [x, y, z] = NOZZLE;
  const root: Vec3 = [x, 0.55, -0.262];
  const place = along(root, [x, y, z]);
  b.add('jets', turned([[0, 0], [0.03, 0], [0.046, 0.022], [0.046, 0.05], [0.034, 0.06], [0.05, 0.118], [0.043, 0.118], [0.026, 0.066], [0, 0.066]], 12), MECH, place, true);
  b.add('jets', turned([[0.0485, 0.02], [0.0485, 0.044]], 12), YELLOW, place, true);
  b.add('jets', turned([[0.026, 0.07], [0, 0.076]], 10), FLAME, place, true);
  // Flames hang from the nozzle along -Y so that scaling Y sets their length
  const jet = lathe([[0, -0.34], [0.02, -0.2], [0.038, -0.07], [0.034, 0.02]], 9);
  const heart = lathe([[0, -0.17], [0.019, -0.06], [0.021, 0.02]], 7);
  b.add('flame', jet, FLAME, { at: NOZZLE }, true);
  b.add('flame', heart, CORE, { at: [x, y - 0.002, z + 0.012] }, true);
}

function arm(b: ModelBuilder, side: 1 | -1, n: 'L' | 'R'): void {
  const x = 0.31 * side;
  const y = 0.555;
  const ex = 0.35 * side;
  b.add('body', rod([0.21 * side, y, -0.01], [0.28 * side, y, -0.01], 0.05, 12), DARK);
  b.add(`arm${n}`, cylinder(0.062, 0.062, 0.075, 14, 0.012).rotateZ(HALF_PI), MECH, { at: [x, y, -0.01] });
  // Round shoulder cap over a dark lining
  const dome = cap(0.09, 0.098, 0.105, (phi) => 1.42 - 0.12 * Math.cos(2 * phi), 2.3);
  const seat = { at: [x + 0.008 * side, y - 0.004, -0.01] as Vec3, rot: [0, 0, -0.42 * side] as Vec3 };
  b.add(`arm${n}`, shell(dome, { u: [-1, 1], v: [-1, 1], grid: [7, 7], t: 0.018, raise: 0.012, bevel: 0.007 }), S.armor, seat);
  b.add(`arm${n}`, shell(dome, { u: [-0.9, 0.9], v: [-0.2, 0.2], grid: [8, 1], t: 0.012, raise: 0.02, bevel: 0.004 }), PALE, seat);
  b.add(`arm${n}`, cylinder(0.026, 0.026, 0.016, 8, 0.004).rotateZ(HALF_PI), DARK, { at: [0.392 * side, y - 0.04, -0.01] });
  // Upper arm with its ram, elbow drum
  b.add(`arm${n}`, beam([0.32 * side, 0.53, -0.01], [ex, 0.42, -0.015], 0.062, 0.066, { bevel: 0.015 }), DARK);
  const [sleeve, shaft] = piston([0.322 * side, 0.52, 0.055], [ex, 0.425, 0.045], 0.016);
  b.add(`arm${n}`, sleeve, MECH);
  b.add(`arm${n}`, shaft, PALE);
  b.add(`fore${n}`, cylinder(0.05, 0.05, 0.105, 12, 0.01).rotateZ(HALF_PI), MECH, { at: [ex, 0.415, -0.015] });
  b.add(`fore${n}`, cylinder(0.024, 0.024, 0.118, 8, 0.004).rotateZ(HALF_PI), PALE, { at: [ex, 0.415, -0.015] });
}

function leg(b: ModelBuilder, side: 1 | -1, n: 'L' | 'R'): void {
  const add = (part: string, geometry: BufferGeometry, surface: Surface, { at = [0, 0, 0] }: { at?: Vec3 } = {}): void => {
    b.add(part, geometry, surface, { at: [at[0] + WIDER * side, at[1], at[2]] });
  };
  const x = 0.135 * side;
  add(`thigh${n}`, cylinder(0.058, 0.058, 0.07, 12, 0.01).rotateZ(HALF_PI), DARK, { at: [0.12 * side, 0.335, -0.015] });
  add(`thigh${n}`, beam([0.118 * side, 0.32, -0.01], [0.13 * side, 0.21, 0.042], 0.078, 0.08, { bevel: 0.018 }), MECH);
  add(`thigh${n}`, cylinder(0.024, 0.024, 0.02, 8, 0.004).rotateZ(HALF_PI), PALE, { at: [0.162 * side, 0.335, -0.015] });
  // Knee cap, fat shin, ram behind
  add(`shin${n}`, cylinder(0.042, 0.042, 0.096, 12, 0.008).rotateZ(HALF_PI), DARK, { at: [0.13 * side, 0.205, 0.045] });
  const calf = wrap([{ at: 0.085, w: 0.058, d: 0.06, x, z: -0.012 }, { at: 0.13, w: 0.066, d: 0.066, x, z: 0.0 }, { at: 0.19, w: 0.05, d: 0.05, x: 0.132 * side, z: 0.022 }]);
  add(`shin${n}`, solid(calf, 0.085, 0.19, 12, 3, 0.008), DARK);
  add(`shin${n}`, shell(calf, { u: [-0.27, 0.27], v: [0.095, 0.205], grid: [8, 4], t: 0.024, raise: 0.02, bevel: 0.007, round: 0.2, relief: (_, t) => 0.012 * Math.max(0, t) ** 2 }), S.armor);
  add(`shin${n}`, shell(calf, { u: [-0.08, 0.08], v: [0.112, 0.15], grid: [3, 1], t: 0.012, raise: 0.029, bevel: 0.004 }), PALE);
  const [sleeve, shaft] = piston([x, 0.095, -0.085], [0.13 * side, 0.2, -0.01], 0.014);
  add(`shin${n}`, sleeve, MECH);
  add(`shin${n}`, shaft, PALE);
  // Big round boot: rubber sole, dark upper, steel toe cap, jet-scorched heel
  const fx = 0.143 * side;
  const boot = wrap([{ at: -0.095, w: 0.055, d: 0.035, x: fx, z: 0.038, n: 3.2 }, { at: -0.03, w: 0.07, d: 0.045, x: fx, z: 0.05, n: 3 }, { at: 0.05, w: 0.077, d: 0.038, x: fx, z: 0.042, n: 3 }, { at: 0.12, w: 0.062, d: 0.024, x: fx, z: 0.03, n: 3 }], 'z');
  add(`foot${n}`, solid(boot, -0.095, 0.115, 12, 6, 0.012), MECH);
  add(`foot${n}`, shell(boot, { u: [-0.27, 0.27], v: [0.03, 0.125], grid: [8, 3], t: 0.016, raise: 0.01, bevel: 0.005 }), TOECAP);
  add(`foot${n}`, shell(boot, { u: [-0.2, 0.2], v: [-0.07, 0.015], grid: [6, 2], t: 0.014, raise: 0.01, bevel: 0.005, round: 0.25 }), S.armor);
  add(`foot${n}`, block(0.148, 0.02, 0.215, { bevel: 0.006 }), S.rubber, { at: [fx, 0.0105, 0.012] });
}

/** Pincer: two fat curved jaws on a wrist drum. */
function claw(b: ModelBuilder): void {
  b.add('foreL', hull([[-0.03, -0.045], [0.14, -0.05], [0.155, -0.03], [0.155, 0.04], [0.12, 0.052], [0.0, 0.045]], 0.1, { bevel: 0.016, top: 0.86 }), S.armor, { at: [CX, DY, 0.0] });
  b.add('foreL', block(0.045, 0.012, 0.07, { bevel: 0.004 }), PALE, { at: [CX, DY + 0.054, 0.07] });
  b.add('foreL', turned([[0, 0.14], [0.052, 0.14], [0.058, 0.15], [0.058, 0.18], [0.05, 0.19], [0, 0.19]], 14), MECH, { at: [CX, DY, 0] });
  b.add('foreL', block(0.13, 0.046, 0.04, { bevel: 0.012 }), DARK, { at: [CX, DY, 0.2] });
  b.add('foreL', hose([[CX + 0.03, 0.5, -0.05], [CX + 0.065, 0.47, -0.03], [CX + 0.062, 0.44, 0.05], [CX + 0.04, 0.42, 0.14]], 0.012, 8, 6), S.rubber);
  // Crescent in plan, [x, z]
  const crescent: ReadonlyArray<readonly [number, number]> = [
    [-0.018, -0.012], [0.026, -0.018], [0.064, 0.02], [0.078, 0.075], [0.066, 0.13], [0.022, 0.182], [0.004, 0.182], [0.03, 0.125], [0.038, 0.075], [0.026, 0.035], [-0.01, 0.018],
  ];
  for (const [name, side] of [['clawOut', 1], ['clawIn', -1]] as const) {
    const at: Vec3 = [CX + 0.04 * side, DY, 0.2];
    const flip = side < 0 ? Math.PI : 0;
    const jaw = plateFlat(crescent, 0.064, 0.009);
    b.add(name, jaw, YELLOW, { at, rot: [0, 0, flip] });
    // Dark backing plate, steel teeth, hinge pin
    b.add(name, plateFlat([[0.03, -0.004], [0.066, 0.03], [0.083, 0.075], [0.072, 0.122], [0.052, 0.12], [0.056, 0.075], [0.045, 0.038]], 0.036, 0.005), DARK, { at, rot: [0, 0, flip] });
    b.add(name, plateFlat([[0.044, 0.142], [0.07, 0.12], [0.03, 0.19], [-0.004, 0.198], [-0.006, 0.18]], 0.074, 0.007), PALE, { at, rot: [0, 0, flip] });
    b.add(name, cylinder(0.023, 0.023, 0.086, 10, 0.006), PALE, { at });
  }
}

/** Outline [x, z] lying flat, thick along Y. */
function plateFlat(outline: ReadonlyArray<readonly [number, number]>, h: number, bevel: number): ReturnType<typeof hull> {
  return hull(outline.map(([x, z]) => [z, x] as const), h, { bevel }).rotateZ(-HALF_PI);
}

function cargo(b: ModelBuilder): void {
  const c: Vec3 = [CX, DY, 0.35];
  // Minerals: one fat crystal with smaller ones grown into it, as wide as the machine can hug
  const lumps: ReadonlyArray<readonly [Vec3, Vec3, number, number]> = [
    [[0, 0.03, 0.01], [0.15, 0.2, 0.12], 0.095, 0.42], [[0.075, 0.03, 0.02], [0.1, 0.5, -0.5], 0.058, 0.3],
    [[-0.075, 0.02, 0.03], [0.1, 0.2, 0.55], 0.06, 0.3], [[0.0, 0.01, 0.085], [0.65, 0, 0.1], 0.052, 0.27], [[0.02, 0.0, -0.05], [-0.5, 0, -0.2], 0.05, 0.25],
  ];
  lumps.forEach(([at, rot, r, h], i) => {
    b.add('crystal', shard(r, h), i % 2 ? CRYSTAL_PALE : CRYSTAL, { at: [c[0] + at[0], c[1] + at[1], c[2] + at[2]], rot });
  });
  // Gas: caged pressure bottle with a glowing sight glass
  const can = { at: [c[0], c[1] + 0.03, c[2] + 0.01] as Vec3 };
  b.add('gas', lathe([[0, -0.15], [0.06, -0.15], [0.09, -0.12], [0.09, -0.07]], 14, true), MECH, can);
  b.add('gas', lathe([[0.09, 0.07], [0.09, 0.12], [0.06, 0.15], [0.02, 0.155], [0.02, 0.18], [0, 0.18]], 14, true), MECH, can);
  b.add('gas', cylinder(0.082, 0.082, 0.15, 14, 0), tint(S.lightGreen, 0x3fdc5a, { glow: 1.3 }), can);
  b.add('gas', fuse([0, 1, 2, 3, 4].map((i) => [box(0.018, 0.16, 0.012), { at: [Math.sin(i * 1.257) * 0.088, 0, Math.cos(i * 1.257) * 0.088], rot: [0, i * 1.257, 0] }])), YELLOW, can);
}

/** Drill in a chunky chuck, with a welding torch slung underneath. */
function drill(b: ModelBuilder): void {
  b.add('foreR', hull([[-0.03, -0.045], [0.1, -0.055], [0.1, 0.055], [0.0, 0.045]], 0.1, { bevel: 0.016, top: 0.86 }), S.armor, { at: [DX, DY, 0.0] });
  b.add('foreR', turned([[0, 0.075], [0.07, 0.075], [0.09, 0.1], [0.09, 0.165], [0.075, 0.185], [0.06, 0.185], [0.056, 0.17], [0, 0.17]], 14), PALE, { at: [DX, DY, 0] });
  b.add('foreR', turned([[0.0925, 0.115], [0.0925, 0.15]], 14), STRIPES, { at: [DX, DY, 0] });
  b.add('foreR', fuse([0, 1, 2].map((i) => [block(0.034, 0.018, 0.07, { bevel: 0.005 }), { at: [Math.sin(i * 2.094 + 0.5) * 0.09, Math.cos(i * 2.094 + 0.5) * 0.09, 0.135], rot: [0, 0, -i * 2.094 - 0.5] }])), DARK, { at: [DX, DY, 0] });
  // Cable from the shoulder, loose enough to bend
  b.add('foreR', hose([[DX - 0.03, 0.5, -0.05], [DX - 0.07, 0.475, -0.04], [DX - 0.068, 0.44, 0.03], [DX - 0.045, 0.425, 0.09]], 0.014, 8, 6), S.rubber);
  // Torch
  b.add('foreR', rod([DX, DY - 0.095, 0.08], [DX, DY - 0.095, 0.29], 0.021, 8), DARK);
  b.add('foreR', turned([[0.022, 0.29], [0.026, 0.31], [0.012, 0.375], [0, 0.375]], 8), S.brass, { at: [DX, DY - 0.095, 0] });
  b.add('drill', cylinder(0.062, 0.062, 0.03, 14, 0.006).rotateX(HALF_PI), DARK, { at: [DX, DY, 0.19] });
  b.add('drill', drillBit(0.078, TIP - 0.2, 4, 14), BIT, { at: [DX, DY, 0.2] });
  // Chips and glare, only drawn while cutting
  b.add('spark', gem(0.032, 0), SPARK, { at: [DX, DY, TIP] });
  b.add('spark', chips(0.05, 0.07), CHIPS, { at: [DX, DY, TIP] });
}
