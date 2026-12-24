import {
  block, blow, clamp01, coil, cylinder, horn, lerp, ModelBuilder, Pattern, recoil, S, smooth, TAU, tint,
  type AnimState, type Model, type Poses, type Vec3,
} from '../../kit';
import { bendable, hose, loft, shell } from './marauderForms';
import { beam, bolts, fuse, HALF_PI, hull, legSolver, louvres, piston, rod, turned, type LegSolver } from './parts';

/** Unpainted suit body, brighter trim, and dark machinery. */
const SUIT = tint(S.hull, 0x68717a, { metal: 0.6, rough: 0.46 });
/** Dark steel plate between the painted ones. */
const PLATE = tint(S.hull, 0x565f69, { metal: 0.45, rough: 0.42 });
const TRIM = tint(S.hull, 0x9ca4ac, { metal: 0.6, rough: 0.4 });
const MECH = tint(S.steel, 0x747c84, { metal: 0.75, rough: 0.4 });
const DARK = tint(S.gunmetal, 0x30353c, { metal: 0.6 });
const HOSE = tint(S.rubber, 0x3a3e44);
const GRILLE = tint(S.gunmetal, 0x596069, { pattern: Pattern.Grille });
const LAMP = tint(S.lightWarm, 0xff9a3c, { glow: 2.2 });

/** Guiding surface of the left pauldron: u from neck to outer edge, v from back to front. */
function pauldron(u: number, v: number): Vec3 {
  const s = v * 2 - 1;
  const outer = Math.max(0, u) ** 2.8;
  const ends = Math.abs(s) ** 4.5;
  return [
    0.262 + 0.315 * u,
    0.995 - 0.03 * u - 0.17 * outer - (0.085 - 0.02 * u) * ends,
    -0.015 + s * (0.2 - 0.03 * u * u + 0.012 * ends),
  ];
}

/**
 * Walking siege gun of a trooper: the helmet sits low between roof-like pauldrons and a reactor hump, twin
 * exhaust stacks rise behind, and each arm ends in a drum-fed double launcher the size of a marine.
 */
export function marauder(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.5, 0])
    .part('torso', [0, 0.58, -0.01], 'hips')
    .part('head', [0, 0.87, 0.13], 'torso')
    .part('pack', [0, 0.78, -0.1], 'torso')
    .part('caps', [0, 1.119, -0.412], 'pack')
    // Holds no shape: the animator moves it to the launcher whose turn it is
    .part('muzzle', [0, 0.56, 0.5], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`pad${n}`, [0.27 * side, 0.92, -0.01], 'torso')
      .part(`arm${n}`, [0.31 * side, 0.81, -0.01], 'torso')
      .part(`gun${n}`, [0.425 * side, 0.57, -0.03], `arm${n}`)
      .part(`drum${n}`, [0.425 * side, 0.565, 0.1], `gun${n}`)
      .part(`bore${n}`, [0.425 * side, 0.565, 0.2], `gun${n}`)
      .part(`thigh${n}`, [0.145 * side, 0.5, 0], 'hips')
      .part(`shin${n}`, [0.16 * side, 0.31, 0.06], `thigh${n}`)
      .part(`foot${n}`, [0.17 * side, 0.1, -0.03], `shin${n}`);
  }
  hips(b);
  torso(b);
  pack(b);
  head(b);
  shoulders(b);
  launchers(b);
  legs(b);

  return b.build({ height: 1.14, radius: 0.5, muzzles: [{ part: 'muzzle', at: [0, 0.56, 0.5] }] }, animate);
}

/** Tiles covered by one left and one right step, and the share of it each boot stands still. */
const CYCLE = 1.36;
const STANCE = 0.4;
/** From the ankle forward to the edge the boot rolls over. */
const TOE = 0.17;
/** Radius at which the renderer counts the ground covered in a turn. */
const BODY = 0.5625;
const legL = legSolver('thighL', 'shinL', 'footL', [0.5, 0], [0.31, 0.06], [0.1, -0.03]);
const legR = legSolver('thighR', 'shinR', 'footR', [0.5, 0], [0.31, 0.06], [0.1, -0.03]);

const wave = (v: number): number => Math.cos(v * TAU);
const fraction = (v: number): number => v - Math.floor(v);
/** 0..1..0 after each footfall: the drop is quick, getting up again takes its time. */
const thud = (q: number): number => { const t = fraction(q); return t < 0.22 ? smooth(t / 0.22) : 1 - smooth((t - 0.22) / 0.62); };
const during = (f: number, from: number, to: number, ease: number): number => smooth((f - from) / ease) * smooth((to - f) / ease);

/** One boot: flat while planted, rolls over its toes, swings through low and lands level. */
function trudge(p: Poses, solve: LegSolver, side: 1 | -1, cycle: number, walk: number, stand: number, pivot: number): void {
  const { hips } = p;
  const t = fraction(cycle);
  const half = (CYCLE * STANCE) / 2;
  let ahead: number;
  // Turning on the spot, a planted boot stays put while the suit comes round over it
  const yaw = pivot * (t < STANCE ? half - t * CYCLE : -half + smooth((t - STANCE) / (1 - STANCE)) * 2 * half) / BODY;
  const march = Math.max(walk, Math.abs(pivot) * 0.6);
  let up = 0;
  let roll: number;
  if (t < STANCE) {
    ahead = half - t * CYCLE;
    roll = 0.36 * smooth((t / STANCE - 0.55) / 0.45);
  } else {
    const u = (t - STANCE) / (1 - STANCE);
    ahead = -half + smooth(u) * 2 * half;
    up = (1 - (2 * u - 1) ** 6) * 0.08;
    roll = 0.36 * (1 - smooth(u / 0.7)) - 0.16 * Math.sin(clamp01((u - 0.5) * 2) * Math.PI);
  }
  // The toes stay where they are while the heel comes up
  if (roll > 0) {
    ahead += 0.1 * Math.sin(roll) + TOE * (1 - Math.cos(roll));
    up += TOE * Math.sin(roll) - 0.1 * (1 - Math.cos(roll));
  } else up -= 0.15 * Math.sin(roll);
  // Undo what the pelvis does to this hip joint
  const swayed = hips.x / 0.4;
  solve(p, up * march - hips.y - side * 0.145 * Math.sin(hips.rz), ahead * walk + stand - side * 0.17 * Math.sin(yaw) - hips.z + side * 0.145 * Math.sin(hips.ry), roll * march);
  const thigh = side > 0 ? p.thighL : p.thighR;
  const foot = side > 0 ? p.footL : p.footR;
  thigh.ry = yaw - hips.ry;
  thigh.rz = -hips.rz - swayed;
  foot.rz = swayed;
}

function animate(p: Poses, s: AnimState): void {
  const walk = smooth(s.move * 2.4);
  const alive = s.death > 0 ? 0 : 1;
  const calm = (1 - s.move) * (1 - s.combat) * alive;
  const t = s.time + s.seed * 40;
  const breath = Math.sin(t * 1.5) * (1 - walk) * alive;

  // --- Trudge. 0 = left boot lands, 0.5 = right boot lands; everything above the hips arrives later and later
  const cycle = s.stride / CYCLE + s.seed;
  const step = cycle * 2;
  const thudHips = thud(step) * walk;
  const thudChest = thud(step - 0.07) * walk;
  const thudLate = thud(step - 0.17) * walk;
  const over = wave(cycle - 0.2) * walk;
  const overLate = wave(cycle - 0.29) * walk;
  const reach = wave(cycle) * walk;
  const reachLate = wave(cycle - 0.07) * walk;
  const bank = Math.max(-1, Math.min(1, s.turn * 0.3));

  // --- Firing. Left and right take turns; which one it is follows from when the attack began
  const early = s.sinceAttack > s.attackPeriod * 0.75 ? 1 : 0;
  const count = Math.round((s.time - s.sinceAttack) / s.attackPeriod) + early + Math.floor(s.seed * 7);
  const left = count % 2 === 0 ? 1 : 0;
  const right = 1 - left;
  const lean = left - right;
  const draw = coil(s, 0.2);
  const level = Math.min(1, draw + blow(s, 0.45));
  const slam = recoil(s, 0.62) * alive;
  const bolt = recoil(s, 0.34) * alive;
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  // What is left of the jolt runs back and forth through the suit
  const rattle = since > 0 && since < 0.7 ? Math.sin(since * 17) * (1 - since / 0.7) ** 2 * alive : 0;

  // --- At ease: rolls one shoulder, later lifts a launcher and counts the drum
  const beat = t / 13;
  const turnOf = Math.floor(beat) % 2 === 0 ? 1 : -1;
  const f = fraction(beat);
  const shrug = during(f, 0.12, 0.34, 0.05) * calm;
  const circle = smooth((f - 0.13) / 0.19) * TAU * 1.5;
  const check = during(f, 0.55, 0.88, 0.07) * calm;
  const clicks = f > 0.63 && f < 0.84 ? (f - 0.63) / 0.07 : 0;
  const click = (Math.floor(clicks) + smooth((fraction(clicks) - 0.55) / 0.3)) * (calm > 0.5 ? 1 : 0);

  const { hips, torso, head, pack } = p;
  hips.x = 0.02 * over;
  hips.y = -0.06 * walk - 0.036 * thudHips - 0.014 - breath * 0.003 - (0.03 + 0.018 * draw) * s.combat * (1 - walk) - 0.03 * slam;
  hips.z = 0.03 * draw - 0.045 * slam;
  hips.ry = -0.15 * reach;
  hips.rz = 0.065 * over;
  const stand = s.combat * (1 - walk);
  const pivot = (1 - walk) * Math.max(-1, Math.min(1, s.turn / 1.5)) * alive;
  hips.rz += 0.05 * wave(cycle - 0.2) * Math.abs(pivot);
  hips.y -= 0.03 * Math.abs(pivot);
  trudge(p, legL, 1, cycle, walk, 0.075 * stand, pivot);
  trudge(p, legR, -1, cycle + 0.5, walk, -0.085 * stand, pivot);

  torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat - hips.ry + 0.17 * reachLate + lean * (0.36 * slam - 0.12 * level + 0.05 * rattle) + turnOf * (0.06 * shrug - 0.1 * check);
  torso.rx = 0.08 + 0.12 * walk + 0.06 * thudChest + breath * 0.014 + 0.07 * draw - 0.2 * slam + 0.055 * rattle;
  torso.rz = -hips.rz - 0.055 * overLate - bank * 0.05 * walk + lean * 0.06 * slam - turnOf * 0.05 * shrug;
  torso.y = -0.014 * thudChest;

  pack.rx = -0.075 * thudLate + 0.03 * walk - 0.03 * draw + 0.07 * slam - 0.05 * rattle - breath * 0.01;
  pack.y = -0.01 * thudLate;
  pack.rz = -0.045 * overLate - lean * 0.04 * rattle;

  const glance = Math.sin(s.time * 0.5 + s.seed * 20);
  head.ry = glance * Math.abs(glance) * 0.55 * calm * (1 - check) - 0.12 * reachLate + bank * 0.25 - lean * (0.2 * slam - 0.08 * level) + turnOf * (0.62 * check + 0.3 * shrug);
  head.rx = -0.05 - 0.09 * walk - 0.05 * thudChest + 0.13 * slam + 0.3 * check;
  head.rz = -torso.rz * 0.5;

  // --- Arms: hang and swing at ease, half raised in a fight, level for the shot
  const hang = 1 - s.combat;
  arm(p, 1, hang, walk, reachLate, thudLate, breath, s.combat, left * level, left * draw, left * slam, left * bolt, turnOf > 0 ? shrug : 0, circle, turnOf > 0 ? check : 0);
  arm(p, -1, hang, walk, -reachLate, thudLate, breath, s.combat, right * level, right * draw, right * slam, right * bolt, turnOf < 0 ? shrug : 0, circle, turnOf < 0 ? check : 0);
  p.muzzle.x = lean * 0.39;

  // The drum that fired brings up the next of its eight chambers
  const turn = (1 - smooth((since - 0.28) / 0.24)) * (Math.PI / 4) * alive;
  p.drumL.rz = left * turn + (turnOf > 0 ? click * (Math.PI / 4) : 0);
  p.drumR.rz = -right * turn - (turnOf < 0 ? click * (Math.PI / 4) : 0);

  // --- Rain caps on the stacks chatter with the engine; a shot blows them open and shows the fire below
  const chatter = Math.max(0, Math.sin(t * 23) * Math.sin(t * 3.1)) * 0.16;
  p.caps.rx = -(chatter + 0.3 * thudHips + 1.25 * recoil(s, 0.9)) * alive;

  if (s.death > 0) die(p, s.death);
}

function arm(
  p: Poses, side: 1 | -1, hang: number, walk: number, back: number, thudLate: number, breath: number, combat: number,
  level: number, draw: number, slam: number, bolt: number, shrug: number, circle: number, check: number,
): void {
  const upper = side > 0 ? p.armL : p.armR;
  const gun = side > 0 ? p.gunL : p.gunR;
  const bore = side > 0 ? p.boreL : p.boreR;
  const pad = side > 0 ? p.padL : p.padR;
  upper.rx = hang * (-0.1 + back * 0.22 - 0.3 * check) + combat * (0.06 - 0.12 * level + 0.05 * draw) + 0.3 * slam;
  upper.rz = side * (hang * 0.05 + breath * 0.01 + 0.03 * thudLate - 0.1 * check);
  upper.y = 0.02 * shrug * Math.sin(circle);
  gun.rx = hang * (lerp(0.66 + breath * 0.025, 0.17 - back * 0.06, walk) - 0.62 * check) + combat * 0.24 * (1 - level) + 0.07 * thudLate - 0.42 * slam;
  gun.ry = -side * 0.3 * check;
  gun.z = -0.02 * draw - 0.045 * slam;
  bore.z = -0.115 * bolt;
  // The pauldron rides on the arm and gets there last
  pad.rx = upper.rx * 0.2 + 0.22 * shrug * Math.cos(circle);
  pad.y = -0.008 * thudLate + 0.045 * shrug * Math.sin(circle);
  pad.z = -0.02 * shrug * Math.cos(circle);
  pad.rz = side * (0.03 * walk - 0.1 * thudLate + breath * 0.014 + 0.17 * slam + 0.16 * shrug * Math.sin(circle));
}

/** Knees give way, the launchers prop the suit for a moment, then it crashes onto its chest. */
function die(p: Poses, death: number): void {
  const buckle = smooth(death * 2.6);
  const t = clamp01(death * 1.7 - 0.45);
  const fall = t * t;
  const settle = Math.sin(clamp01((death - 0.88) / 0.12) * Math.PI) * 0.03;
  p.hips.rx = 1.45 * fall - 0.1 * buckle * (1 - fall) - settle;
  p.hips.y = lerp(-0.13 * buckle, -0.225, fall) + Math.sin(fall * Math.PI) * 0.09 + settle;
  p.hips.z = -0.1 * fall;
  p.hips.rz = 0.07 * fall;
  p.torso.rx = 0.28 * buckle * (1 - fall);
  p.head.rx = 0.3 * buckle - 0.6 * fall;
  p.thighL.rx = lerp(-0.92 * buckle, 0.05, fall);
  p.thighR.rx = lerp(-0.72 * buckle, -0.28, fall);
  p.shinL.rx = lerp(1.62 * buckle, 0.12, fall);
  p.shinR.rx = lerp(1.32 * buckle, 0.62, fall);
  p.footL.rx = lerp(-0.6 * buckle, 0.45, fall);
  p.footR.rx = lerp(-0.5 * buckle, 0.4, fall);
  p.armL.rx = lerp(-0.35 * buckle, -1.42, fall);
  p.armR.rx = lerp(-0.2 * buckle, -1.0, fall);
  p.armL.rz = 0.3 * fall;
  p.armR.rz = -0.45 * fall;
  p.gunL.rx = lerp(0.66 - 0.1 * buckle, 0, fall);
  p.gunR.rx = lerp(0.66 - 0.2 * buckle, -0.42, fall);
  p.pack.rx = 0.12 * buckle - 0.12 * smooth((death - 0.85) / 0.12);
}

function hips(b: ModelBuilder): void {
  b.add('hips', loft('y', [{ t: 0.43, w: 0.17, h: 0.15 }, { t: 0.48, w: 0.27, h: 0.22 }, { t: 0.55, w: 0.28, h: 0.23 }], { bevel: 0.012 }), DARK);
  b.add('hips', loft('y', [{ t: 0.525, w: 0.33, h: 0.27, c: 0.07 }, { t: 0.57, w: 0.34, h: 0.28, c: 0.07 }], { bevel: 0.01 }), SUIT);
  // Codpiece with a painted insert, and a rump plate
  b.add('hips', hull([[-0.02, -0.17], [0.015, -0.17], [0.045, -0.02], [0.045, 0.05], [-0.02, 0.06]], 0.105, { bevel: 0.012, top: 1.5 }), TRIM, { at: [0, 0.5, 0.105] });
  b.add('hips', hull([[0, -0.1], [0.012, -0.1], [0.018, 0.02], [0, 0.03]], 0.075, { bevel: 0.005, top: 1.4 }), S.armor, { at: [0, 0.48, 0.137], rot: [-0.12, 0, 0] });
  b.add('hips', bolts([[-0.03, 0, 0], [0, 0, 0], [0.03, 0, 0]], 0.009), DARK, { at: [0, 0.358, 0.124], rot: [HALF_PI - 0.2, 0, 0] });
  b.add('hips', hull([[-0.045, -0.07], [0, -0.08], [0.02, 0.05], [-0.04, 0.05]], 0.15, { bevel: 0.012, top: 1.35 }), SUIT, { at: [0, 0.5, -0.11] });
  // Spare grenades in a belt rack
  const round = turned([[0, 0], [0.021, 0], [0.021, 0.055], [0.015, 0.072], [0.006, 0.078], [0, 0.078]], 8).rotateX(-HALF_PI);
  b.add('hips', fuse([-0.081, -0.027, 0.027, 0.081].map((x) => [round, { at: [x, 0.522, 0.158 - Math.abs(x) * 0.12] }])), S.brass);
  b.add('hips', loft('y', [{ t: 0.512, w: 0.225, h: 0.055, c: 0.02, o: 0.15 }, { t: 0.55, w: 0.225, h: 0.055, c: 0.02, o: 0.15 }], { bevel: 0.006 }), DARK);
}

function torso(b: ModelBuilder): void {
  // Ribbed waist under a barrel chest
  b.add('torso', turned([[0, 0], [0.13, 0], [0.142, 0.012], [0.13, 0.024], [0.142, 0.036], [0.13, 0.048], [0.142, 0.06], [0.13, 0.075], [0, 0.075]], 14).rotateX(-HALF_PI), S.frame, { at: [0, 0.555, 0] });
  b.add('torso', loft('y', [
    { t: 0.605, w: 0.3, h: 0.24, c: 0.08, o: 0.01 }, { t: 0.68, w: 0.43, h: 0.36, c: 0.11, o: 0.015 },
    { t: 0.8, w: 0.5, h: 0.4, c: 0.12, o: 0 }, { t: 0.89, w: 0.47, h: 0.36, c: 0.11, o: -0.02 }, { t: 0.93, w: 0.36, h: 0.28, c: 0.09, o: -0.03 },
  ], { round: 2, bevel: 0.012, crease: 0.5 }), SUIT);
  // Keel plate
  b.add('torso', hull([[0, 0], [0.022, 0], [0.055, 0.07], [0.04, 0.2], [0, 0.22]], 0.09, { bevel: 0.01, top: 1.35 }), TRIM, { at: [0, 0.625, 0.165] });
  b.add('torso', block(0.055, 0.014, 0.075, { bevel: 0.004 }), GRILLE, { at: [0, 0.755, 0.216], rot: [HALF_PI - 0.12, 0, 0] });
  b.add('torso', block(0.05, 0.012, 0.012, { bevel: 0.003 }), LAMP, { at: [0, 0.672, 0.216], rot: [-0.4, 0, 0] });
  b.add('torso', bolts([[-0.03, 0, 0], [0.03, 0, 0]], 0.008), MECH, { at: [0, 0.815, 0.214], rot: [HALF_PI + 0.1, 0, 0] });

  // Two chest pods reach forward from the collar: intakes with sensor lamps, hoses plugged in below
  const pod = { at: [0.14, 0.845, 0.03] as Vec3, rot: [0.42, 0.1, 0] as Vec3 };
  b.add('torso', loft('z', [
    { t: 0, w: 0.12, h: 0.1, c: 0.04 }, { t: 0.09, w: 0.155, h: 0.145, c: 0.055 }, { t: 0.19, w: 0.15, h: 0.14, c: 0.055 },
    { t: 0.255, w: 0.12, h: 0.117, c: 0.046 }, { t: 0.257, w: 0.096, h: 0.093, c: 0.037 }, { t: 0.225, w: 0.09, h: 0.087, c: 0.035 },
  ], { round: 2, bevel: 0, crease: 0.55 }), SUIT, pod, true);
  b.add('torso', loft('z', [
    { t: 0.188, w: 0.168, h: 0.158, c: 0.062 }, { t: 0.212, w: 0.158, h: 0.148, c: 0.058 },
  ], { round: 2, bevel: 0.006 }), TRIM, pod, true);
  b.add('torso', loft('z', [{ t: 0.22, w: 0.088, h: 0.085, c: 0.035 }, { t: 0.236, w: 0.088, h: 0.085, c: 0.035 }], { round: 2, bevel: 0.004 }), S.frame, pod, true);
  const lamp = cylinder(0.0115, 0.0115, 0.016, 8, 0).rotateX(HALF_PI);
  b.add('torso', fuse([[lamp, { at: [0, 0.017, 0] }], [lamp, { at: [-0.019, -0.013, 0] }], [lamp, { at: [0.019, -0.013, 0] }]]),
    LAMP, { at: [0.1617, 0.748, 0.247], rot: pod.rot }, true);
  // Painted strake over each pod
  b.add('torso', loft('z', [{ t: 0.075, w: 0.07, h: 0.02, c: 0.006, o: 0.074 }, { t: 0.18, w: 0.055, h: 0.022, c: 0.006, o: 0.074 }], { bevel: 0.005 }), S.armor, pod, true);
  b.add('torso', hull([[-0.075, 0], [0.07, 0], [0.05, 0.016], [-0.06, 0.016]], 0.1, { bevel: 0.006 }), MECH, { at: [0.2, 0.913, -0.03], rot: [0, 0, -0.32] }, true);
  // Lit vents where the pods leave the collar
  b.add('torso', fuse([0, 1, 2].map((i) => [block(0.062 - i * 0.008, 0.012, 0.014, { bevel: 0.004 }), { at: [0, -i * 0.012, i * 0.029] }])),
    LAMP, { at: [0.152, 0.886, 0.09], rot: [0, 0.1, -0.12] }, true);
  // Flank plates and seams
  b.add('torso', hull([[-0.11, -0.09], [0.1, -0.08], [0.12, 0.02], [0.09, 0.08], [-0.12, 0.08]], 0.028, { bevel: 0.009, top: 1 }), MECH, { at: [0.232, 0.715, 0], rot: [0, 0, -0.3] }, true);
  b.add('torso', block(0.1, 0.016, 0.09, { bevel: 0.005 }), GRILLE, { at: [0.25, 0.715, -0.01], rot: [0, HALF_PI, -HALF_PI - 0.3] }, true);

  // Horseshoe collar around the helmet
  b.add('torso', loft('y', [{ t: 0.865, w: 0.27, h: 0.24, c: 0.09, o: 0.1 }, { t: 0.915, w: 0.25, h: 0.22, c: 0.09, o: 0.095, tilt: -0.12 }], { round: 3, bevel: 0.012 }), DARK);
  b.add('torso', loft('y', [{ t: 0.905, w: 0.225, h: 0.2, c: 0.09, o: 0.09, tilt: -0.12 }, { t: 0.93, w: 0.215, h: 0.19, c: 0.085, o: 0.085, tilt: -0.12 }], { round: 3, bevel: 0.006 }), TRIM);

  // Hoses from the pods to the launchers, bending across shoulder and elbow
  const feed = bendable(hose([[0.165, 0.7, 0.215], [0.205, 0.6, 0.265], [0.275, 0.5, 0.21], [0.335, 0.475, 0.09], [0.375, 0.495, 0.0]], 0.033, 11, 8), HOSE);
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.addSculpt('torso', feed, { scale: [side, 1, 1] }, { skin: { part: `gun${n}`, weight: (x) => smooth((Math.abs(x) - 0.17) / 0.19) } });
  }
  b.add('torso', rod([0.16, 0.735, 0.195], [0.168, 0.685, 0.222], 0.04, 10, 0.036), TRIM, {}, true);
  b.add('gunL', rod([0.36, 0.485, 0.035], [0.385, 0.505, -0.03], 0.038, 10, 0.042), TRIM, {}, 'gunR');
}

function pack(b: ModelBuilder): void {
  // Reactor hump: dark core, painted cheeks, trim ribs over the crest, lit grille above the helmet
  const crest: Array<readonly [number, number]> = [[-0.34, 0.72], [0.02, 0.86], [0.035, 0.97], [0.012, 1.07], [-0.05, 1.12], [-0.19, 1.115], [-0.29, 1.03], [-0.35, 0.88]];
  b.add('pack', hull(crest, 0.128, { bevel: 0.022, top: 0.86 }), DARK);
  b.add('pack', hull([[-0.27, 0.88], [-0.03, 0.9], [-0.015, 0.98], [-0.035, 1.05], [-0.075, 1.085], [-0.175, 1.08], [-0.255, 1.005]], 0.165, { bevel: 0.014, top: 0.88 }), S.armor);
  b.add('pack', block(0.1, 0.02, 0.05, { bevel: 0.007 }), TRIM, { at: [0, 1.117, -0.08] });
  b.add('pack', block(0.1, 0.02, 0.05, { bevel: 0.007 }), TRIM, { at: [0, 1.114, -0.16] });
  b.add('pack', block(0.1, 0.02, 0.05, { bevel: 0.007 }), TRIM, { at: [0, 1.075, -0.243], rot: [-0.72, 0, 0] });
  b.add('pack', hull([[0, 0], [0.016, 0.005], [0.016, 0.092], [0, 0.1]], 0.092, { bevel: 0.006 }), MECH, { at: [0, 0.982, 0.018], rot: [-0.22, 0, 0] });
  b.add('pack', fuse([0, 1, 2, 3].map((i) => [block(0.058, 0.01, 0.01, { bevel: 0.003 }), { at: [0, 1.0 + i * 0.0185, 0.034 - i * 0.0042], rot: [-0.22, 0, 0] }])), LAMP);

  // Turbine cans with painted cowls
  const can = { at: [0.158, 0.86, -0.175] as Vec3, rot: [-0.1, 0, -0.1] as Vec3 };
  const up = -HALF_PI;
  b.add('pack', turned([[0, 0], [0.076, 0], [0.08, 0.035], [0.08, 0.06], [0, 0.06]], 14).rotateX(up), MECH, can, true);
  b.add('pack', turned([[0.066, 0.055], [0.092, 0.055], [0.094, 0.1], [0.078, 0.145], [0.066, 0.15], [0.058, 0.142], [0.058, 0.1]], 16).rotateX(up), S.armor, can, true);
  b.add('pack', turned([[0, 0.108], [0.06, 0.108], [0.06, 0.1], [0, 0.1]], 14).rotateX(up), S.frame, can, true);
  b.add('pack', fuse([
    ...Array.from({ length: 6 }, (_, i) => [block(0.016, 0.006, 0.046, { bevel: 0.002, taper: [0.7, 1] }), { at: [Math.sin(i * 1.0472) * 0.034, 0.12, Math.cos(i * 1.0472) * 0.034] as Vec3, rot: [0, i * 1.0472, 0.55] as Vec3 }] as const),
    [cylinder(0.014, 0.018, 0.024, 8, 0.004), { at: [0, 0.12, 0] }],
  ]), MECH, can, true);

  // Exhaust stacks splayed in a V, each with a hinged rain cap
  const pipe = { at: [0.078, 0.915, -0.3] as Vec3, rot: [-1.1, Math.PI - 0.8, 0] as Vec3 };
  b.add('pack', turned([[0, 0], [0.034, 0], [0.034, 0.1], [0.041, 0.106], [0.041, 0.135], [0.034, 0.141], [0.034, 0.195], [0.041, 0.2], [0.041, 0.236], [0.035, 0.242], [0.029, 0.242]], 12), MECH, pipe, true);
  b.add('pack', turned([[0.029, 0.242], [0.025, 0.205]], 10), S.frame, pipe, true);
  b.add('pack', turned([[0.025, 0.206], [0, 0.206]], 10), LAMP, pipe, true);
  b.add('pack', cylinder(0.05, 0.056, 0.06, 10, 0.01), DARK, { at: [0.085, 0.925, -0.303], rot: [-0.35, 0, -0.32] }, true);
  const lid = { at: [0.158, 1.139, -0.382] as Vec3, rot: [0.471, Math.PI - 0.8, 0] as Vec3 };
  b.add('caps', cylinder(0.036, 0.04, 0.012, 12, 0.004), TRIM, lid, true);
  b.add('caps', block(0.02, 0.018, 0.034, { bevel: 0.004 }), DARK, { at: [0.158, 1.122, -0.415], rot: [-0.4, 0, 0] }, true);


  // Pack body: radiator doors, side tanks, spine, service lamps
  b.add('pack', loft('y', [{ t: 0.61, w: 0.28, h: 0.12, c: 0.03, o: -0.2 }, { t: 0.68, w: 0.38, h: 0.17, c: 0.04, o: -0.215 }, { t: 0.86, w: 0.38, h: 0.2, c: 0.05, o: -0.22 }, { t: 0.915, w: 0.28, h: 0.15, c: 0.05, o: -0.22 }], { bevel: 0.012 }), SUIT);
  b.add('pack', block(0.115, 0.17, 0.02, { bevel: 0.008 }), DARK, { at: [0.105, 0.77, -0.308], rot: [0.04, 0.1, 0] }, true);
  b.add('pack', louvres(0.095, 0.145, 5, 0.03), MECH, { at: [0.105, 0.77, -0.319], rot: [-HALF_PI + 0.04, 0, -0.1] }, true);
  b.add('pack', loft('y', [{ t: 0.63, w: 0.06, h: 0.05, o: -0.29 }, { t: 0.72, w: 0.075, h: 0.06, o: -0.325 }, { t: 0.88, w: 0.07, h: 0.05, o: -0.345 }], { bevel: 0.01 }), TRIM);
  b.add('pack', fuse([0, 1].map((i) => [block(0.026, 0.026, 0.012, { bevel: 0.004 }), { at: [0, 0.75 + i * 0.05, -0.358 - i * 0.002] }])), S.lightRed);
  b.add('pack', turned([[0, 0], [0.024, 0.004], [0.04, 0.02], [0.04, 0.16], [0.024, 0.176], [0, 0.18]], 10).rotateX(up), S.armorDark, { at: [0.21, 0.665, -0.235] }, true);
  b.add('pack', fuse([0.7, 0.8].map((y) => [turned([[0.036, 0], [0.045, 0], [0.045, 0.016], [0.036, 0.016]], 10).rotateX(up), { at: [0.21, y, -0.235] }])), DARK, {}, true);
  b.add('pack', horn([[0.06, 0.64, -0.27], [0.1, 0.59, -0.27], [0.15, 0.58, -0.22], [0.16, 0.62, -0.17]], 0.018, 0.018, 6, 8), S.rubber, {}, true);
}

function head(b: ModelBuilder): void {
  b.add('head', loft('y', [
    { t: 0.835, w: 0.11, h: 0.13, o: 0.15 }, { t: 0.87, w: 0.15, h: 0.18, o: 0.155 }, { t: 0.925, w: 0.162, h: 0.19, c: 0.06, o: 0.145 },
    { t: 0.965, w: 0.138, h: 0.165, c: 0.06, o: 0.13 }, { t: 0.988, w: 0.075, h: 0.1, c: 0.036, o: 0.12 },
  ], { round: 3, bevel: 0.006, crease: 0.7 }), TRIM);
  // Painted crest over the skull and heavy brow
  b.add('head', hull([[0.03, 0.93], [0.225, 0.945], [0.21, 0.98], [0.15, 1.0], [0.08, 0.998], [0.035, 0.97]], 0.062, { bevel: 0.009, top: 0.85 }), S.armor);
  b.add('head', hull([[0.17, 0.93], [0.262, 0.916], [0.258, 0.935], [0.2, 0.968], [0.17, 0.965]], 0.135, { bevel: 0.007, top: 0.8, front: 0.82 }), SUIT);
  // Angry slit visor in a dark band
  b.add('head', loft('y', [{ t: 0.885, w: 0.15, h: 0.2, c: 0.05, o: 0.147 }, { t: 0.926, w: 0.155, h: 0.206, c: 0.05, o: 0.147 }], { round: 2, bevel: 0.003 }), S.frame);
  b.add('head', block(0.055, 0.02, 0.02, { bevel: 0.004, taper: [1.1, 1] }), tint(S.visor, 0xff8a2a, { glow: 2 }), { at: [0.036, 0.907, 0.244], rot: [0, 0.22, 0.28] }, true);
  // Breather and cheek filters
  b.add('head', loft('z', [{ t: 0.2, w: 0.09, h: 0.055, o: 0.86 }, { t: 0.252, w: 0.066, h: 0.042, o: 0.862 }], { bevel: 0.007 }), MECH);
  b.add('head', fuse([-0.018, 0, 0.018].map((x) => [block(0.008, 0.03, 0.01, { bevel: 0.002 }), { at: [x, 0.862, 0.252] }])), S.frame);
  b.add('head', cylinder(0.024, 0.028, 0.03, 10, 0.006).rotateZ(-HALF_PI), DARK, { at: [0.08, 0.875, 0.165] }, true);
}

function shoulders(b: ModelBuilder): void {
  b.add('torso', beam([-0.32, 0.81, -0.01], [0.32, 0.81, -0.01], 0.11, 0.11, { bevel: 0.03 }), S.frame);
  // Thick rim plate over a dark liner, then two painted plates with a gap between them
  b.add('padL', shell(pauldron, { thick: 0.05, lift: -0.052, u: [0.05, 0.93], v: [0.06, 0.94], steps: [5, 6] }), S.frame, {}, 'padR');
  b.add('padL', shell(pauldron, { thick: 0.052, lift: -0.006, bevel: 0.013, steps: [6, 8] }), TRIM, {}, 'padR');
  b.add('padL', shell(pauldron, { thick: 0.034, lift: 0.024, bevel: 0.011, u: [0.03, 0.57], v: [0.05, 0.95], steps: [3, 8] }), S.armor, {}, 'padR');
  b.add('padL', shell(pauldron, { thick: 0.03, lift: 0.024, bevel: 0.01, u: [0.62, 0.965], v: [0.07, 0.93], steps: [4, 8] }), PLATE, {}, 'padR');
  b.add('padL', shell(pauldron, { thick: 0.014, lift: 0.04, bevel: 0.005, u: [0.66, 0.93], v: [0.37, 0.63], steps: [3, 1] }), S.armor, {}, 'padR');
  // Raised centre strip and rivets
  b.add('padL', shell(pauldron, { thick: 0.024, lift: 0.046, bevel: 0.007, u: [0.12, 0.5], v: [0.36, 0.64], steps: [3, 2] }), S.armor, {}, 'padR');
  const at = (u: number, v: number, h: number): Vec3 => { const q = pauldron(u, v); return [q[0], q[1] + h, q[2]]; };
  b.add('padL', bolts([at(0.1, 0.17, 0.041), at(0.5, 0.17, 0.041), at(0.1, 0.83, 0.041), at(0.5, 0.83, 0.041)], 0.012, 0.01), MECH, {}, 'padR');
  // Unit stripes on one shoulder only
  for (const v of [0.225, 0.29]) b.add('padR', shell(pauldron, { thick: 0.006, lift: 0.041, bevel: 0.001, u: [0.06, 0.55], v: [v, v + 0.035], steps: [3, 1] }), TRIM, { scale: [-1, 1, 1] });
  // Solid shoulder housing that fills the arch, with a lit hatch in front
  b.add('padL', loft('y', [
    { t: 0.745, w: 0.17, h: 0.24, c: 0.05, x: 0.37, o: -0.012 }, { t: 0.8, w: 0.23, h: 0.31, c: 0.06, x: 0.39, o: -0.012 }, { t: 0.885, w: 0.23, h: 0.335, c: 0.06, x: 0.385, o: -0.012 }, { t: 0.95, w: 0.15, h: 0.29, c: 0.05, x: 0.355, o: -0.012 },
  ], { round: 2, bevel: 0.01 }), SUIT, {}, 'padR');
  b.add('padL', hull([[0, -0.06], [0.014, -0.05], [0.014, 0.035], [0, 0.045]], 0.13, { bevel: 0.006, top: 0.85 }), MECH, { at: [0.39, 0.85, 0.147] }, 'padR');
  // Ventilation slots along the outer edge
  b.add('padL', fuse([0.36, 0.5, 0.64].map((v) => [block(0.05, 0.012, 0.026, { bevel: 0.005 }), { at: at(0.79, v, 0.037), rot: [0, 0, -0.78] }])), S.frame, {}, 'padR');
  b.add('padL', block(0.07, 0.016, 0.012, { bevel: 0.004 }), LAMP, { at: [0.39, 0.862, 0.162] }, 'padR');
  b.add('padL', block(0.12, 0.018, 0.09, { bevel: 0.005 }), GRILLE, { at: [0.39, 0.845, -0.18], rot: [-HALF_PI, 0, 0] }, 'padR');

  // Upper arm: ball, sleeve, biceps plate, ram down to the elbow
  b.add('armL', turned([[0, 0], [0.07, 0], [0.09, 0.02], [0.09, 0.1], [0.07, 0.12], [0, 0.12]], 14).rotateY(HALF_PI), DARK, { at: [0.27, 0.81, -0.01] }, 'armR');
  b.add('armL', rod([0.335, 0.81, -0.01], [0.425, 0.59, -0.03], 0.075, 12, 0.062), DARK, {}, 'armR');
  b.add('armL', fuse([0.42, 0.6].map((t) => [cylinder(0.082, 0.082, 0.022, 12, 0.007), { at: [lerp(0.335, 0.425, t), lerp(0.81, 0.59, t), lerp(-0.01, -0.03, t)], rot: [0.08, 0, 0.39] }])), MECH, {}, 'armR');
  b.add('armL', hull([[-0.07, -0.075], [0.07, -0.075], [0.08, 0.05], [-0.08, 0.06]], 0.03, { bevel: 0.009 }), SUIT, { at: [0.462, 0.735, -0.02], rot: [0, 0, 0.39] }, 'armR');
  const [sleeve, ram] = piston([0.33, 0.77, -0.1], [0.4, 0.6, -0.1], 0.02);
  b.add('armL', sleeve, MECH, {}, 'armR');
  b.add('armL', ram, TRIM, {}, 'armR');
}

function launchers(b: ModelBuilder): void {
  const X = 0.425;
  const Y = 0.565;
  const add = (part: string, ...rest: Parameters<ModelBuilder['add']> extends [string, ...infer R] ? R : never): void => {
    b.add(`${part}L`, rest[0], rest[1], rest[2] ?? {}, `${part}R`);
  };
  // Elbow
  add('gun', cylinder(0.075, 0.075, 0.2, 14, 0.012).rotateZ(HALF_PI), DARK, { at: [X, Y + 0.005, -0.03] });
  add('gun', cylinder(0.05, 0.05, 0.225, 6, 0.008).rotateZ(HALF_PI), MECH, { at: [X, Y + 0.005, -0.03] });
  // Rear housing with a painted cowl
  add('gun', loft('z', [
    { t: -0.15, w: 0.14, h: 0.14, x: X, o: Y - 0.005 }, { t: -0.11, w: 0.21, h: 0.21, c: 0.065, x: X, o: Y }, { t: 0.05, w: 0.24, h: 0.24, c: 0.075, x: X, o: Y },
  ], { bevel: 0.012 }), SUIT);
  add('gun', hull([[-0.13, 0.08], [0.04, 0.09], [0.045, 0.13], [-0.02, 0.142], [-0.11, 0.135], [-0.145, 0.1]], 0.17, { bevel: 0.012, top: 0.75 }), S.armor, { at: [X, Y, 0] });
  add('gun', block(0.095, 0.018, 0.09, { bevel: 0.005 }), GRILLE, { at: [X, Y - 0.005, -0.15], rot: [-HALF_PI, 0, 0] });
  // Rotary magazine between two bearing rings
  const ring = turned([[0.06, 0], [0.12, 0], [0.13, 0.008], [0.13, 0.018], [0.12, 0.026], [0.06, 0.026]], 18);
  add('gun', fuse([[ring, { at: [X, Y, 0.048] }], [ring, { at: [X, Y, 0.158] }]]), MECH);
  add('drum', turned([[0, 0], [0.093, 0], [0.093, 0.09], [0, 0.09]], 16), S.frame, { at: [X, Y, 0.071] });
  add('drum', fuse(Array.from({ length: 8 }, (_, i) => [cylinder(0.023, 0.023, 0.08, 7, 0).rotateX(HALF_PI), { at: [X + Math.cos(i * 0.7854) * 0.093, Y + Math.sin(i * 0.7854) * 0.093, 0.116] }])), S.brass);
  // Tie bars bridge the drum
  add('gun', fuse([[block(0.055, 0.03, 0.17, { bevel: 0.008 }), { at: [X, Y + 0.13, 0.115] }], [block(0.07, 0.03, 0.17, { bevel: 0.008 }), { at: [X, Y - 0.125, 0.115] }]]), TRIM);
  // Front collar: oval casting that carries both barrels
  add('gun', loft('z', [
    { t: 0.18, w: 0.24, h: 0.21, c: 0.07, x: X + 0.012, o: Y }, { t: 0.235, w: 0.262, h: 0.2, c: 0.08, x: X + 0.014, o: Y }, { t: 0.27, w: 0.225, h: 0.165, c: 0.07, x: X + 0.012, o: Y },
  ], { round: 2, bevel: 0.01 }), SUIT);
  add('gun', loft('z', [{ t: 0.215, w: 0.278, h: 0.215, c: 0.085, x: X + 0.014, o: Y }, { t: 0.24, w: 0.278, h: 0.215, c: 0.085, x: X + 0.014, o: Y }], { round: 2, bevel: 0.007 }), TRIM);
  add('gun', bolts([[-0.07, 0, 0.065], [0.09, 0, 0.055], [-0.07, 0, -0.065], [0.09, 0, -0.055]], 0.01), DARK, { at: [X, Y, 0.268], rot: [HALF_PI, 0, 0] });
  // Grenade launcher and the slimmer second tube
  add('bore', turned([[0, 0], [0.062, 0], [0.062, 0.1], [0.075, 0.106], [0.075, 0.14], [0.065, 0.146], [0.065, 0.17], [0.081, 0.178], [0.081, 0.226], [0.073, 0.237], [0.056, 0.237]], 18), MECH, { at: [X - 0.035, Y - 0.005, 0.24] });
  add('bore', turned([[0.056, 0.237], [0.048, 0.215], [0.046, 0.1], [0, 0.1]], 14), S.frame, { at: [X - 0.035, Y - 0.005, 0.24] });
  add('bore', turned([[0.0815, 0], [0.0845, 0.004], [0.0845, 0.02], [0.0815, 0.024]], 18), S.hazard, { at: [X - 0.035, Y - 0.005, 0.43] });
  add('bore', turned([[0, 0], [0.036, 0], [0.036, 0.07], [0.045, 0.075], [0.045, 0.15], [0.039, 0.158], [0.028, 0.158], [0.026, 0.07], [0, 0.07]], 12), DARK, { at: [X + 0.075, Y, 0.25] });

  // Blast shield on the outside: dark carrier, painted face, vent holes, lamp strip
  const guard = { at: [0.583, Y + 0.02, 0.03] as Vec3, rot: [0, 0, 0.2] as Vec3 };
  const face = { at: [0.605, Y + 0.0245, 0.03] as Vec3, rot: guard.rot };
  add('gun', hull([[-0.19, -0.08], [-0.13, -0.13], [0.13, -0.13], [0.2, -0.07], [0.2, 0.08], [0.15, 0.13], [-0.12, 0.13], [-0.19, 0.08]], 0.036, { bevel: 0.01 }), TRIM, guard);
  add('gun', hull([[-0.165, -0.06], [-0.115, -0.105], [0.085, -0.105], [0.125, -0.065], [0.125, 0.07], [0.095, 0.105], [-0.105, 0.105], [-0.165, 0.06]], 0.024, { bevel: 0.007 }), S.armor, face);
  add('gun', hull([[-0.15, -0.012], [-0.105, -0.092], [-0.03, -0.092], [-0.075, 0.092], [-0.1, 0.092], [-0.15, 0.05]], 0.018, { bevel: 0.006 }), S.armorDark, { at: [0.616, Y + 0.0268, 0.03], rot: guard.rot });
  add('gun', bolts([[-0.108, 0, 0.14], [0.108, 0, 0.14], [0.108, 0, -0.125], [-0.108, 0, -0.125]], 0.011, 0.01).rotateZ(-HALF_PI), DARK, { at: [0.6, Y + 0.0236, 0.03], rot: guard.rot });
  add('gun', block(0.02, 0.13, 0.018, { bevel: 0.005 }), LAMP, { at: [0.606, Y + 0.0245, 0.185], rot: guard.rot });
  add('gun', fuse([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [cylinder(0.012, 0.012, 0.01, 6, 0).rotateZ(HALF_PI), { at: [0.013, (i % 4) * 0.036 - 0.054, 0.055 - (i > 3 ? 0.036 : 0)] }])), S.frame, face);
  add('gun', fuse([[block(0.1, 0.04, 0.05, { bevel: 0.01 }), { at: [0.54, Y + 0.05, -0.07] }], [block(0.1, 0.04, 0.05, { bevel: 0.01 }), { at: [0.54, Y - 0.05, -0.07] }], [block(0.07, 0.05, 0.04, { bevel: 0.01 }), { at: [0.55, Y, 0.21] }]]), DARK);
}

function legs(b: ModelBuilder): void {
  const add = (part: string, ...rest: Parameters<ModelBuilder['add']> extends [string, ...infer R] ? R : never): void => {
    b.add(`${part}L`, rest[0], rest[1], rest[2] ?? {}, `${part}R`);
  };
  // Thigh: sleeve, front plate, flared outer plate, rams
  add('thigh', turned([[0, 0], [0.06, 0], [0.078, 0.016], [0.078, 0.1], [0.06, 0.116], [0, 0.116]], 12).rotateY(HALF_PI), S.frame, { at: [0.09, 0.495, 0] });
  add('thigh', loft('y', [{ t: 0.33, w: 0.14, h: 0.15, x: 0.16, o: 0.052 }, { t: 0.39, w: 0.19, h: 0.21, x: 0.16, o: 0.035 }, { t: 0.48, w: 0.18, h: 0.21, x: 0.153, o: 0.012 }], { round: 2, bevel: 0.012 }), SUIT);
  add('thigh', hull([[-0.01, -0.07], [0.015, -0.07], [0.022, 0.06], [-0.01, 0.075]], 0.11, { bevel: 0.009, top: 1.15 }), TRIM, { at: [0.16, 0.425, 0.134], rot: [-0.2, 0, 0] });
  add('thigh', bolts([[-0.035, 0, 0], [0.035, 0, 0]], 0.009), DARK, { at: [0.16, 0.467, 0.146], rot: [HALF_PI - 0.2, 0, 0] });
  add('thigh', hull([[-0.045, -0.095], [0.045, -0.095], [0.09, -0.03], [0.09, 0.03], [0.05, 0.075], [-0.06, 0.075], [-0.095, 0.03], [-0.09, -0.03]], 0.04, { bevel: 0.012 }), S.armorDark, { at: [0.25, 0.43, 0.026], rot: [-0.2, 0, 0.06] });
  const [sleeve, ram] = piston([0.115, 0.44, -0.085], [0.13, 0.31, -0.02], 0.02);
  add('thigh', sleeve, MECH);
  add('thigh', ram, TRIM);
  // Knee: axle, bolted hub, painted cap
  add('shin', cylinder(0.064, 0.064, 0.185, 14, 0.012).rotateZ(HALF_PI), DARK, { at: [0.16, 0.31, 0.06] });
  add('shin', cylinder(0.036, 0.036, 0.205, 6, 0.007).rotateZ(HALF_PI), MECH, { at: [0.16, 0.31, 0.06] });
  add('shin', loft('z', [{ t: 0.095, w: 0.14, h: 0.15, c: 0.05, x: 0.16, o: 0.31 }, { t: 0.135, w: 0.135, h: 0.145, c: 0.05, x: 0.16, o: 0.312 }, { t: 0.155, w: 0.08, h: 0.085, c: 0.03, x: 0.16, o: 0.316 }], { round: 2, bevel: 0.008 }), S.armor);
  // Shin flares down over the boot
  add('shin', loft('y', [
    { t: 0.115, w: 0.215, h: 0.235, c: 0.07, x: 0.172, o: -0.012 }, { t: 0.16, w: 0.205, h: 0.225, c: 0.065, x: 0.17, o: -0.008 },
    { t: 0.23, w: 0.16, h: 0.18, c: 0.05, x: 0.164, o: 0.015 }, { t: 0.285, w: 0.14, h: 0.14, c: 0.04, x: 0.16, o: 0.045 },
  ], { round: 2, bevel: 0.012 }), SUIT);
  add('shin', hull([[0, 0], [0.024, 0.006], [0.02, 0.09], [0, 0.115]], 0.1, { bevel: 0.008, top: 0.85 }), TRIM, { at: [0.169, 0.14, 0.096], rot: [-0.1, 0, 0] });
  add('shin', block(0.09, 0.02, 0.085, { bevel: 0.005 }), GRILLE, { at: [0.168, 0.19, -0.105], rot: [-HALF_PI + 0.35, 0, 0] });
  add('shin', hull([[-0.075, -0.045], [0.06, -0.05], [0.055, 0.03], [-0.045, 0.05]], 0.022, { bevel: 0.007 }), S.armorDark, { at: [0.268, 0.185, -0.005], rot: [0, 0, 0.3] });
  // Boot: lugged sole, trim band, ankle cuff, toe cap in two steps
  add('foot', loft('y', [{ t: 0.0, w: 0.215, h: 0.35, c: 0.085, x: 0.175, o: 0.02 }, { t: 0.035, w: 0.23, h: 0.37, c: 0.095, x: 0.175, o: 0.02 }], { round: 3, bevel: 0.008 }), S.rubber);
  add('foot', loft('y', [{ t: 0.03, w: 0.238, h: 0.382, c: 0.1, x: 0.175, o: 0.02 }, { t: 0.056, w: 0.226, h: 0.37, c: 0.095, x: 0.175, o: 0.02 }], { round: 3, bevel: 0.006 }), TRIM);
  add('foot', loft('y', [{ t: 0.045, w: 0.205, h: 0.3, c: 0.07, x: 0.175, o: -0.005 }, { t: 0.13, w: 0.17, h: 0.19, c: 0.06, x: 0.172, o: -0.025 }], { round: 2, bevel: 0.01 }), DARK);
  add('foot', loft('y', [{ t: 0.05, w: 0.198, h: 0.17, c: 0.08, x: 0.175, o: 0.11 }, { t: 0.09, w: 0.19, h: 0.15, c: 0.07, x: 0.175, o: 0.1, tilt: -0.2 }, { t: 0.118, w: 0.15, h: 0.1, c: 0.048, x: 0.175, o: 0.085, tilt: -0.3 }], { round: 3, bevel: 0.007, crease: 0.6 }), S.armor);
  add('foot', block(0.07, 0.02, 0.1, { bevel: 0.006 }), TRIM, { at: [0.175, 0.114, 0.112], rot: [0.38, 0, 0] });
  add('foot', block(0.11, 0.05, 0.05, { bevel: 0.012, taper: [0.8, 0.8] }), MECH, { at: [0.175, 0.08, -0.155] });
}
