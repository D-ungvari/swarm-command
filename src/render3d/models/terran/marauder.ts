import {
  block, blow, clamp01, coil, cylinder, lerp, ModelBuilder, Pattern, S, smooth, TAU, tint,
  type AnimState, type Model, type Poses, type Vec3,
} from '../../kit';
import { carry, Leg, tread, TURN_PACE, turnEdge, type Gait, type Stance } from './footwork';
import { bendable, hose, loft, slab } from './marauderForms';
import { beam, bolts, fuse, globe, HALF_PI, hull, louvres, piston, rod, shell, turned } from './parts';

/** Bare warm-white armour: the Marauder's own colour next to the blue Marine. */
const PALE = tint(S.hull, 0xbbb6a8, { metal: 0.08, rough: 0.56, wear: 0.3 });
/** Unpainted suit body, brighter trim, and dark machinery. */
const SUIT = tint(S.hull, 0x596169, { metal: 0.55, rough: 0.48 });
const TRIM = tint(S.hull, 0x9ca4ac, { metal: 0.6, rough: 0.4 });
const MECH = tint(S.steel, 0x747c84, { metal: 0.75, rough: 0.4 });
const DARK = tint(S.gunmetal, 0x30353c, { metal: 0.6 });
/** Toe caps: paler than the armour, so that every step is seen from above. */
const TOECAP = tint(S.hull, 0xe6e3d8, { metal: 0.05, rough: 0.6, wear: 0.3 });
const HOSE = tint(S.rubber, 0x3a3e44);
const GRILLE = tint(S.gunmetal, 0x596069, { pattern: Pattern.Grille });
const LAMP = tint(S.lightWarm, 0xff9a3c, { glow: 2.2 });
/** Glow of a barrel that has just been fired. */
const EMBER = tint(S.lightWarm, 0xff7a24, { glow: 0.7 });
const VISOR = tint(S.visor, 0xff8a1c, { glow: 1.5, rough: 0.12 });

/** Axis of the launchers, and where they begin and end. */
const GUN_X = 0.475;
const GUN_Y = 0.625;
const BORE_END = 0.68;
const ELBOW: Vec3 = [GUN_X - 0.01, GUN_Y + 0.015, -0.05];
const SHOULDER: Vec3 = [0.31, 0.84, -0.01];
const HIP: Vec3 = [0.215, 0.5, 0];
const KNEE: Vec3 = [0.235, 0.31, 0.06];
const ANKLE: Vec3 = [0.255, 0.1, -0.03];
const PELVIS: Vec3 = [0, 0.5, 0];

/**
 * The brute among the infantry: a trooper with a wide lit visor sits low between two slabs of shoulder armour, and each arm is a
 * grenade launcher as long as a Marine is tall. From behind a broad pale back that narrows to the waist.
 */
export function marauder(): Model {
  const b = new ModelBuilder();
  b.part('hips', PELVIS)
    .part('torso', [0, 0.58, -0.01], 'hips')
    .part('head', [0, 0.92, 0.07], 'torso')
    .part('pack', [0, 0.8, -0.12], 'torso')
    // Holds no shape: the animator keeps it at the end of the launcher whose turn it is
    .part('muzzle', [0, GUN_Y, BORE_END], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const at = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
    b.part(`pad${n}`, [0.22 * side, 0.93, -0.01], 'torso')
      .part(`arm${n}`, at(SHOULDER), 'torso')
      .part(`gun${n}`, at(ELBOW), `arm${n}`)
      .part(`drum${n}`, [GUN_X * side, GUN_Y, 0.2], `gun${n}`)
      .part(`bore${n}`, [GUN_X * side, GUN_Y, 0.3], `gun${n}`)
      .part(`thigh${n}`, at(HIP), 'hips')
      .part(`shin${n}`, at(KNEE), `thigh${n}`)
      .part(`foot${n}`, at(ANKLE), `shin${n}`);
  }
  hips(b);
  torso(b);
  back(b);
  head(b);
  shoulders(b);
  launchers(b);
  legs(b);

  return b.build({ height: 1.12, radius: RADIUS, muzzles: [{ part: 'muzzle', at: [0, GUN_Y, BORE_END] }] }, animate);
}

/** A long, heavy stride: 1.6 cycles a second at full speed, against 2.4 of a Marine. */
const GAIT: Gait = { length: 1.96, stance: 0.38, front: 0.26, strike: 0.2, push: 0.68, lift: 0.05 };
/** From the ankle back and forward to the ends of the flat sole. */
const HEEL = 0.117;
const TOE = 0.217;
const mirrored = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
const legL = new Leg('L', PELVIS, HIP, KNEE, ANKLE, HEEL, TOE);
const legR = new Leg('R', PELVIS, mirrored(HIP), mirrored(KNEE), mirrored(ANKLE), HEEL, TOE);

/** Size the renderer goes by, also for the steps of a turn. */
const RADIUS = 0.5;
const stance: Stance = { walk: 0, pivot: 0, edge: turnEdge(RADIUS) };
const tip = new Float64Array(3);
const ELBOWS: Record<'L' | 'R', Vec3> = { L: ELBOW, R: mirrored(ELBOW) };
const SHOULDERS: Record<'L' | 'R', Vec3> = { L: SHOULDER, R: mirrored(SHOULDER) };

const wave = (v: number): number => Math.cos(v * TAU);
const fraction = (v: number): number => v - Math.floor(v);
/** 0..1..0 after each footfall: the drop is quick, getting up again takes its time. */
const thud = (q: number): number => { const t = fraction(q); return t < 0.2 ? smooth(t / 0.2) : 1 - smooth((t - 0.2) / 0.66); };
const during = (f: number, from: number, to: number, ease: number): number => smooth((f - from) / ease) * smooth((to - f) / ease);
/** 0 at the shot, 1 after `rise` seconds, gone `fall` seconds later. */
const jolt = (t: number, rise: number, fall: number): number =>
  t <= 0 || t >= rise + fall ? 0 : t < rise ? 1 - (1 - t / rise) ** 2 : (1 - (t - rise) / fall) ** 2;

function animate(p: Poses, s: AnimState): void {
  if (s.death > 0) { die(p, s); return; }
  const walk = smooth(s.move * 2.4);
  const still = 1 - walk;
  const calm = (1 - s.move) * (1 - s.combat);
  const t = s.time + s.seed * 40;
  const breath = Math.sin(t * 1.5) * still;
  // Three ways to stand, each to either side
  const kind = Math.floor(s.seed * 2.999);
  const hand = fraction(s.seed * 23) < 0.5 ? 1 : -1;

  // --- Walk. 0 = left heel lands, 0.5 = right heel lands; everything above the hips arrives later and later
  const cycle = s.stride / GAIT.length + s.seed;
  const beat = cycle * 2;
  const drop = thud(beat - 0.02);
  const dropChest = thud(beat - 0.1) * walk;
  const dropLate = thud(beat - 0.2) * walk;
  const over = wave(cycle - 0.17) * walk;
  const overLate = wave(cycle - 0.25) * walk;
  const reach = wave(cycle) * walk;
  const reachLate = wave(cycle - 0.06) * walk;
  const bank = Math.max(-1, Math.min(1, s.turn * 0.3));

  // --- Firing. Left and right take turns; which one it is follows from when the attack began
  const early = s.sinceAttack > s.attackPeriod * 0.75 ? 1 : 0;
  const count = Math.round((s.time - s.sinceAttack) / s.attackPeriod) + early + Math.floor(s.seed * 7);
  const left = count % 2 === 0 ? 1 : 0;
  const right = 1 - left;
  const lean = left - right;
  const draw = coil(s, 0.22);
  const aimed = Math.min(1, draw + blow(s, 0.45));
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  // The kick runs up the arm, through the shoulder and down into the knees
  const bolt = jolt(since, 0.01, 0.34);
  const kick = jolt(since, 0.045, 0.5);
  const kickChest = jolt(since - 0.015, 0.07, 0.5);
  const kickHips = jolt(since - 0.035, 0.09, 0.45);
  const rattle = since > 0.1 && since < 0.8 ? Math.sin((since - 0.1) * 15) * (1 - (since - 0.1) / 0.7) ** 2 : 0;

  // --- At ease: rolls one shoulder, later lifts a launcher and counts the drum
  const slot = t / 13;
  const turnOf = Math.floor(slot) % 2 === 0 ? 1 : -1;
  const f = fraction(slot);
  const shrug = during(f, 0.12, 0.34, 0.05) * calm;
  const circle = smooth((f - 0.13) / 0.19) * TAU * 1.5;
  const check = during(f, 0.55, 0.88, 0.07) * calm;
  const clicks = f > 0.63 && f < 0.84 ? (f - 0.63) / 0.07 : 0;
  const click = (Math.floor(clicks) + smooth((fraction(clicks) - 0.55) / 0.3)) * (calm > 0.5 ? 1 : 0);

  const { hips, torso, head, pack } = p;
  const stand = s.combat * still;
  const ease = still * (1 - s.combat);
  const slouch = kind === 1 ? hand * ease : 0;
  const pivot = still * Math.max(-1, Math.min(1, s.turn / 1.5));
  hips.x = 0.03 * over + 0.035 * slouch;
  hips.y = -0.045 * walk - 0.075 * drop * walk - (0.014 + breath * 0.003 + (kind === 2 ? 0.012 : 0)) * still - (0.035 + 0.015 * draw) * stand - 0.055 * kickHips - 0.03 * Math.abs(pivot);
  hips.z = 0.02 * draw - 0.05 * kickHips;
  hips.ry = -0.16 * reach - lean * 0.06 * kickHips;
  hips.rz = 0.075 * over + 0.05 * wave(cycle * TURN_PACE - 0.17) * Math.abs(pivot) + 0.05 * slouch;
  const forward = kind === 0 ? hand : kind === 1 ? -hand : hand * 0.4;
  const apart = forward * (0.085 * stand + 0.035 * ease);
  const toes = 0.12 * stand + 0.072 * ease;
  // On the march the boots go wide of the launchers, which are held higher
  const wide = 0.02 * stand + 0.012 * ease + 0.035 * walk;
  stance.walk = walk;
  stance.pivot = pivot;
  tread(p, legL, GAIT, cycle, stance, apart, wide, toes);
  tread(p, legR, GAIT, cycle + 0.5, stance, -apart, wide, -toes);

  const blade = -0.1 * forward * stand;
  torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat + blade - hips.ry + 0.2 * reachLate + lean * (0.34 * kickChest - 0.1 * aimed + 0.05 * rattle) + turnOf * (0.06 * shrug - 0.1 * check) + (kind === 2 ? 0.26 * hand : 0.05 * hand) * ease;
  torso.rx = 0.1 + 0.12 * walk + 0.08 * dropChest + breath * 0.014 + 0.05 * stand + 0.07 * draw - 0.2 * kickChest + 0.05 * rattle;
  torso.rz = -hips.rz - 0.07 * overLate - bank * 0.05 * walk + lean * 0.08 * kickChest - turnOf * 0.05 * shrug - 0.03 * slouch;
  torso.y = -0.016 * dropChest;

  pack.rx = -0.05 * dropLate + 0.02 * walk + 0.05 * kickChest - 0.04 * rattle - breath * 0.008;
  pack.y = -0.008 * dropLate;
  pack.rz = -0.03 * overLate - lean * 0.03 * rattle;

  const glance = Math.sin(s.time * 0.5 + s.seed * 20);
  head.ry = -blade + (glance * Math.abs(glance) * 0.6 * (1 - check) - (kind === 2 ? -0.2 * hand : 0)) * calm - 0.14 * reachLate + bank * 0.25 - lean * (0.2 * kickChest - 0.08 * aimed) + turnOf * (0.6 * check + 0.3 * shrug);
  head.rx = -0.06 - 0.1 * walk - 0.06 * dropChest + 0.13 * kickChest - 0.05 * rattle + 0.25 * check;
  head.rz = -torso.rz * 0.5;

  // --- Arms: hang and swing at ease, nearly level in a fight, dead level for the shot
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1;
    const n = k === 0 ? 'L' : 'R';
    const mine = k === 0 ? left : right;
    const other = 1 - mine;
    const shrugs = turnOf === side ? shrug : 0;
    const checks = turnOf === side ? check : 0;
    const back = side * reachLate;
    const hang = 1 - s.combat;
    const arm = p[k === 0 ? 'armL' : 'armR'];
    const gun = p[k === 0 ? 'gunL' : 'gunR'];
    const pad = p[k === 0 ? 'padL' : 'padR'];
    arm.rx = hang * (-0.06 + back * 0.2 - 0.25 * checks) + 0.02 * s.combat + 0.05 * draw * mine + (0.34 * mine - 0.07 * other) * kick;
    arm.rz = side * (hang * 0.04 + breath * 0.01 + 0.035 * dropLate - 0.08 * checks + 0.05 * kick * mine);
    arm.y = 0.02 * shrugs * Math.sin(circle) + 0.04 * walk;
    // Both launchers down, one of them up, or both level and spread while the chest is turned aside
    const low = kind === 0 ? 0.56 : kind === 1 ? (side === hand ? 0.5 : -0.5) : 0.16;
    const swing = 0.14 - back * 0.12 + 0.05 * dropLate;
    gun.rx = hang * (lerp(low + breath * 0.025, swing, walk) - 0.6 * checks) + 0.09 * s.combat * (1 - aimed * mine) - torso.rx * 0.8 * Math.max(s.combat, walk) - 0.46 * kick * mine + 0.12 * kick * other + 0.04 * rattle;
    gun.ry = side * (hang * still * (kind === 2 ? 0.2 : 0.07) - 0.3 * checks) + 0.04 * side * s.combat;
    gun.z = (-0.02 * draw - 0.05 * kick) * mine;
    p[k === 0 ? 'boreL' : 'boreR'].z = -0.15 * bolt * mine;
    // The slab of armour rides on the arm and gets there last
    pad.rx = arm.rx * 0.2 + 0.22 * shrugs * Math.cos(circle);
    pad.y = -0.012 * dropLate + 0.045 * shrugs * Math.sin(circle) + 0.02 * kickChest * mine;
    pad.z = -0.02 * shrugs * Math.cos(circle) - 0.03 * kickChest * mine;
    pad.rz = side * (0.03 * walk - 0.12 * dropLate + breath * 0.014 + 0.2 * kickChest * mine + 0.04 * rattle + 0.16 * shrugs * Math.sin(circle));
    // The drum that fired brings up the next of its eight chambers
    const next = (1 - smooth((since - 0.28) / 0.24)) * (Math.PI / 4) * mine;
    p[k === 0 ? 'drumL' : 'drumR'].rz = side * (next + (turnOf === side ? click * (Math.PI / 4) : 0));
    if (mine === 0) continue;
    tip[0] = GUN_X * side; tip[1] = GUN_Y; tip[2] = BORE_END;
    carry(tip, gun, ELBOWS[n]);
    carry(tip, arm, SHOULDERS[n]);
    p.muzzle.x = tip[0]; p.muzzle.y = tip[1] - GUN_Y; p.muzzle.z = tip[2] - BORE_END;
  }
}

/** The knees give way at once, the launchers hit the ground, and the suit crashes onto its chest or, now and then, onto its back. */
function die(p: Poses, s: AnimState): void {
  const { death } = s;
  const backward = fraction(s.seed * 5.3) > 0.68 ? 1 : 0;
  const side = fraction(s.seed * 23) < 0.5 ? 1 : -1;
  // 80 % of the way down after a tenth of a second
  const buckle = 1 - (1 - clamp01(death / 0.17)) ** 2;
  const t = clamp01((death - 0.05) / 0.3);
  const fall = t * t;
  const bounce = Math.sin(clamp01((death - 0.35) / 0.2) * Math.PI) * 0.022;
  const { hips, torso, head, pack } = p;
  if (backward) {
    hips.rx = 0.12 * buckle * (1 - fall) - 1.42 * fall + bounce;
    hips.y = lerp(-0.2 * buckle, -0.2, fall) + bounce;
    hips.z = lerp(-0.06 * buckle, 0.16, fall);
  } else {
    hips.rx = -0.16 * buckle * (1 - fall) + 1.42 * fall - bounce;
    hips.y = lerp(-0.2 * buckle, -0.215, fall) + bounce;
    hips.z = lerp(0.04 * buckle, -0.1, fall);
  }
  // The feet drag on the ground while the body tips over them
  hips.y += Math.sin(fall * Math.PI) * 0.1;
  // The heavy suit settles into the ground
  hips.sz = 1 - 0.2 * smooth((death - 0.3) / 0.2);
  hips.rz = side * (0.07 * buckle * (1 - fall) + 0.035 * fall);
  hips.ry = side * 0.16 * fall;
  torso.rx = (backward ? -0.1 : 0.42) * buckle * (1 - fall) + (backward ? 0.1 : -0.04) * fall;
  torso.ry = side * -0.14 * buckle;
  head.rx = lerp(0.4 * buckle, backward ? -0.2 : -0.5, fall);
  head.ry = side * 0.4 * fall;
  pack.rx = 0.05 * buckle;
  for (let k = 0; k < 2; k++) {
    const out = k === 0 ? 1 : -1;
    const lead = out === side ? 1 : 0;
    const thigh = p[k === 0 ? 'thighL' : 'thighR'];
    const shin = p[k === 0 ? 'shinL' : 'shinR'];
    const sole = p[k === 0 ? 'footL' : 'footR'];
    const bent = 1.1 + 0.22 * lead;
    thigh.rx = lerp(-bent * buckle, backward ? -0.5 * lead - 0.12 : -0.05 - 0.25 * lead, fall);
    thigh.rz = out * 0.16 * buckle;
    shin.rx = lerp((bent + 0.62) * buckle, backward ? 0.9 * lead + 0.15 : 0.12 + 0.3 * lead, fall);
    sole.rx = lerp(-0.45 * buckle, backward ? 0.1 : 1.0, fall);
    const arm = p[k === 0 ? 'armL' : 'armR'];
    const gun = p[k === 0 ? 'gunL' : 'gunR'];
    const pad = p[k === 0 ? 'padL' : 'padR'];
    arm.rx = lerp(-0.15 * buckle, backward ? 0.2 : -1.25 + 0.3 * lead, fall);
    arm.rz = out * lerp(0.16 * buckle, 0.42, fall);
    gun.rx = lerp(0.4 - 0.27 * buckle, backward ? 1.15 - 0.12 * lead : 0.06 - 0.36 * lead, fall);
    gun.ry = out * 0.3 * fall;
    pad.rz = out * (0.18 * buckle * (1 - fall) - 0.12 * fall + bounce * 3);
    pad.y = 0.03 * buckle * (1 - fall);
  }
}

function hips(b: ModelBuilder): void {
  b.add('hips', loft('y', [{ t: 0.43, w: 0.19, h: 0.15 }, { t: 0.48, w: 0.3, h: 0.22 }, { t: 0.55, w: 0.31, h: 0.23 }], { bevel: 0.012 }), DARK);
  b.add('hips', loft('y', [{ t: 0.525, w: 0.36, h: 0.27, c: 0.07 }, { t: 0.57, w: 0.37, h: 0.28, c: 0.07 }], { bevel: 0.01 }), SUIT);
  // Codpiece with a painted insert, and a rump plate
  b.add('hips', hull([[-0.02, -0.17], [0.015, -0.17], [0.045, -0.02], [0.045, 0.05], [-0.02, 0.06]], 0.115, { bevel: 0.012, top: 1.5 }), PALE, { at: [0, 0.5, 0.105] });
  b.add('hips', hull([[0, -0.1], [0.012, -0.1], [0.018, 0.02], [0, 0.03]], 0.075, { bevel: 0.005, top: 1.4 }), S.armor, { at: [0, 0.48, 0.137], rot: [-0.12, 0, 0] });
  b.add('hips', hull([[-0.045, -0.07], [0, -0.08], [0.02, 0.05], [-0.04, 0.05]], 0.17, { bevel: 0.012, top: 1.35 }), PALE, { at: [0, 0.5, -0.11] });
  // Spare grenades in a belt rack
  const round = turned([[0, 0], [0.021, 0], [0.021, 0.055], [0.015, 0.072], [0.006, 0.078], [0, 0.078]], 7).rotateX(-HALF_PI);
  b.add('hips', fuse([-0.081, -0.027, 0.027, 0.081].map((x) => [round, { at: [x, 0.522, 0.158 - Math.abs(x) * 0.12] }])), S.brass);
  b.add('hips', loft('y', [{ t: 0.512, w: 0.225, h: 0.055, c: 0.02, o: 0.15 }, { t: 0.55, w: 0.225, h: 0.055, c: 0.02, o: 0.15 }], { bevel: 0.006 }), DARK);
}

function torso(b: ModelBuilder): void {
  // Ribbed waist under a chest that widens to the shoulders
  b.add('torso', turned([[0, 0], [0.13, 0], [0.142, 0.012], [0.13, 0.024], [0.142, 0.036], [0.13, 0.048], [0.142, 0.06], [0.13, 0.075], [0, 0.075]], 12).rotateX(-HALF_PI), S.frame, { at: [0, 0.555, 0] });
  b.add('torso', loft('y', [
    { t: 0.605, w: 0.3, h: 0.24, c: 0.08, o: 0.01 }, { t: 0.7, w: 0.46, h: 0.34, c: 0.1, o: 0.01 },
    { t: 0.83, w: 0.54, h: 0.37, c: 0.11, o: 0 }, { t: 0.905, w: 0.48, h: 0.33, c: 0.1, o: -0.01 },
  ], { round: 2, bevel: 0.012, crease: 0.5 }), SUIT);
  // Breastplate in two halves with a dark seam and a lit slot between them
  b.add('torso', hull([[0, -0.13], [0.05, -0.13], [0.1, -0.02], [0.1, 0.06], [0.05, 0.12], [-0.03, 0.12]], 0.2, { bevel: 0.016, top: 1.12, front: 0.86 }), PALE, { at: [0.122, 0.775, 0.112], rot: [0, 0.16, 0] }, true);
  b.add('torso', hull([[0, -0.03], [0.018, -0.03], [0.018, 0.035], [0, 0.035]], 0.12, { bevel: 0.006 }), S.armor, { at: [0.135, 0.79, 0.204], rot: [0, 0.16, 0] }, true);
  b.add('torso', hull([[0, -0.15], [0.05, -0.15], [0.09, 0], [0.06, 0.12], [0, 0.12]], 0.05, { bevel: 0.008 }), DARK, { at: [0, 0.77, 0.11] });
  b.add('torso', block(0.02, 0.09, 0.012, { bevel: 0.004 }), LAMP, { at: [0, 0.77, 0.203] });
  // Lower ribs and flanks
  b.add('torso', fuse([0, 1].map((i) => [block(0.2 - i * 0.04, 0.034, 0.05, { bevel: 0.009 }), { at: [0, 0.66 - i * 0.042, 0.165 - i * 0.02] }])), MECH);
  b.add('torso', hull([[-0.11, -0.09], [0.1, -0.08], [0.12, 0.02], [0.09, 0.08], [-0.12, 0.08]], 0.028, { bevel: 0.009, top: 1 }), MECH, { at: [0.244, 0.735, -0.02], rot: [0, 0, -0.3] }, true);
  b.add('torso', block(0.1, 0.016, 0.09, { bevel: 0.005 }), GRILLE, { at: [0.262, 0.735, -0.03], rot: [0, HALF_PI, -HALF_PI - 0.3] }, true);

  // Deep pale collar the helmet sits in: high behind the head, low in front
  b.add('torso', loft('y', [{ t: 0.88, w: 0.36, h: 0.33, c: 0.12, o: 0.03 }, { t: 0.955, w: 0.335, h: 0.3, c: 0.12, o: 0.02, tilt: -0.22 }], { round: 3, bevel: 0.016 }), PALE);
  b.add('torso', loft('y', [{ t: 0.94, w: 0.28, h: 0.245, c: 0.11, o: 0.03, tilt: -0.22 }, { t: 0.966, w: 0.27, h: 0.235, c: 0.11, o: 0.03, tilt: -0.22 }], { round: 3, bevel: 0.004 }), S.frame);

  // Hoses from the chest to the launchers, bending across shoulder and elbow
  const feed = bendable(hose([[0.19, 0.68, 0.17], [0.24, 0.6, 0.22], [0.31, 0.51, 0.19], [0.38, 0.485, 0.08], [0.43, 0.5, 0.0]], 0.032, 9, 7), HOSE);
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.addSculpt('torso', feed, { scale: [side, 1, 1] }, { skin: { part: `gun${n}`, weight: (x) => smooth((Math.abs(x) - 0.2) / 0.2) } });
  }
}

/** Slope of the back between the shoulders, and the frame of the plates that lie on it: x across, +Z up the slope, +Y outward. */
const SLOPE = 0.5;
const BACK: Vec3 = [0, 0.7, -0.315];
const onBack = (x: number, s: number, h: number): Vec3 => [x, BACK[1] + s * Math.cos(SLOPE) + h * Math.sin(SLOPE), BACK[2] + s * Math.sin(SLOPE) - h * Math.cos(SLOPE)];

/** A wedge as broad as the shoulders that narrows to the waist, with a painted chevron. Nothing sticks out of it. */
function back(b: ModelBuilder): void {
  const rot: Vec3 = [SLOPE - HALF_PI, 0, 0];
  b.add('pack', loft('y', [
    { t: 0.575, w: 0.2, h: 0.12, c: 0.03, o: -0.17 }, { t: 0.69, w: 0.36, h: 0.2, c: 0.05, o: -0.21 },
    { t: 0.86, w: 0.5, h: 0.16, c: 0.05, o: -0.15 }, { t: 0.985, w: 0.4, h: 0.1, c: 0.04, o: -0.105 },
  ], { round: 1, bevel: 0.014 }), DARK);
  // Two pale wings that leave a dark channel down the spine
  b.add('pack', slab([[0.035, -0.02], [0.13, 0.03], [0.25, 0.17], [0.25, 0.26], [0.19, 0.325], [0.035, 0.325]], 0.05, 0.014), PALE, { at: onBack(0, 0, 0.012), rot }, true);
  // Chevron: wide enough to be seen from the game camera
  b.add('pack', slab([[0.0, 0.075], [0.215, 0.215], [0.215, 0.285], [0.0, 0.165]], 0.03, 0.008), S.armor, { at: onBack(0, 0, 0.044), rot }, true);
  // Channel: radiator slats, two lamps
  b.add('pack', block(0.056, 0.03, 0.11, { bevel: 0.006 }), GRILLE, { at: onBack(0, 0.235, 0.022), rot });
  b.add('pack', fuse([0.01, 0.045].map((s) => [block(0.034, 0.02, 0.018, { bevel: 0.004 }), { at: onBack(0, s, 0.028), rot }])), S.lightRed);
  // Heat leaves through slots flush with the wings
  b.add('pack', louvres(0.075, 0.085, 4, 0.024), MECH, { at: onBack(0.115, 0.29, 0.04), rot }, true);
  // Kidney tanks tucked under the wings
  b.add('pack', turned([[0, 0], [0.03, 0.004], [0.044, 0.02], [0.044, 0.13], [0.03, 0.146], [0, 0.15]], 9).rotateY(HALF_PI), S.armorDark, { at: [0.04, 0.655, -0.29] }, true);
  b.add('pack', turned([[0.04, 0], [0.05, 0], [0.05, 0.016], [0.04, 0.016]], 9).rotateY(HALF_PI), TRIM, { at: [0.1, 0.655, -0.29] }, true);
}

function head(b: ModelBuilder): void {
  const at: Vec3 = [0, 0.968, 0.09];
  const form = globe(0.122, 0.1, 0.13, 2.9);
  const glass = globe(0.115, 0.094, 0.124, 2.9);
  // Broad visor that also faces up, so that it is seen from the game camera
  b.add('head', shell(glass, { u: [-0.225, 0.225], v: [-0.3, 0.88], grid: [10, 5], t: 0.014, bevel: 0.003, round: 0.1 }), VISOR, { at });
  b.add('head', shell(form, { u: [0.215, 0.785], v: [-0.75, 1.42], grid: [10, 6], t: 0.018, bevel: 0.006 }), PALE, { at });
  // Heavy brow and jaw, dark cheek guards that narrow the glass, a post in its middle
  b.add('head', shell(form, { u: [-0.24, 0.24], v: [0.8, 1.42], grid: [8, 2], t: 0.036, raise: 0.014, bevel: 0.01 }), PALE, { at });
  b.add('head', shell(form, { u: [-0.24, 0.24], v: [-0.95, -0.24], grid: [8, 2], t: 0.03, raise: 0.012, bevel: 0.008 }), MECH, { at });
  b.add('head', shell(form, { u: [0.155, 0.24], v: [-0.34, 0.8], grid: [2, 3], t: 0.022, raise: 0.012, bevel: 0.006, warp: (s, t) => [s - (s < 0 ? 0.35 * t : 0), t] }), DARK, { at }, true);
  b.add('head', shell(form, { u: [-0.012, 0.012], v: [-0.3, 0.84], grid: [1, 4], t: 0.012, raise: 0.006, bevel: 0 }), DARK, { at });
  // Painted keel over the skull, breather, ear discs
  b.add('head', hull([[-0.136, -0.02], [-0.115, 0.075], [-0.02, 0.125], [0.07, 0.122], [0.085, 0.1], [-0.05, 0.06]], 0.074, { bevel: 0.01, top: 0.8 }), S.armor, { at });
  b.add('head', loft('z', [{ t: 0.17, w: 0.1, h: 0.05, o: 0.9 }, { t: 0.235, w: 0.07, h: 0.036, o: 0.902 }], { bevel: 0.007 }), DARK);
  b.add('head', cylinder(0.034, 0.038, 0.026, 10, 0.006).rotateZ(-HALF_PI), DARK, { at: [0.128, 0.965, 0.055] }, true);
}

/** Outline of a shoulder slab from above: x from the neck outward, z forward. Broadest at the outer end. */
const ANVIL: ReadonlyArray<readonly [number, number]> = [
  [-0.125, -0.125], [-0.125, 0.11], [-0.03, 0.165], [0.115, 0.18], [0.172, 0.115], [0.172, -0.145], [0.115, -0.205], [-0.03, -0.185],
];
const inset = (by: number): Array<readonly [number, number]> =>
  ANVIL.map(([x, z]) => [0.028 + (x - 0.028) * (1 - by / 0.167), z * (1 - by / 0.2)] as const);

function shoulders(b: ModelBuilder): void {
  b.add('torso', beam([-0.32, 0.84, -0.01], [0.32, 0.84, -0.01], 0.12, 0.12, { bevel: 0.03 }), S.frame);
  // Pale slab with a painted plate let into it, tilted so that its face shows from every side
  const TILT = -0.24;
  const on = (x: number, y: number, z: number): Vec3 => [0.34 + x * Math.cos(TILT) - y * Math.sin(TILT), 0.98 + x * Math.sin(TILT) + y * Math.cos(TILT), z];
  const rot: Vec3 = [0, 0, TILT];
  b.add('padL', loft('y', [{ t: 0.82, w: 0.2, h: 0.24, c: 0.05, x: 0.365 }, { t: 0.93, w: 0.27, h: 0.31, c: 0.06, x: 0.35 }], { bevel: 0.01 }), DARK, {}, 'padR');
  b.add('padL', slab(ANVIL, 0.085, 0.02), PALE, { at: on(0, 0, 0), rot }, 'padR');
  b.add('padL', slab(inset(0.026), 0.04, 0.012), S.armor, { at: on(0, 0.052, 0), rot }, 'padR');
  // Raised ridge along the outer edge, bolts, and a skirt that hangs over the arm
  b.add('padL', slab([[0.055, -0.13], [0.055, 0.125], [0.125, 0.15], [0.15, 0.1], [0.15, -0.11], [0.125, -0.155]], 0.03, 0.01), S.armor, { at: on(0, 0.08, 0), rot }, 'padR');
  b.add('padL', bolts([[-0.075, 0, -0.105], [-0.075, 0, 0.1], [0.01, 0, 0.13], [0.01, 0, -0.14]], 0.013, 0.012), DARK, { at: on(0, 0.077, 0), rot }, 'padR');
  b.add('padL', hull([[-0.15, 0.05], [-0.11, -0.06], [0.1, -0.06], [0.14, 0.05]], 0.032, { bevel: 0.01 }), PALE, { at: on(0.168, -0.055, 0), rot: [0, 0, 0.1] }, 'padR');
  b.add('padL', block(0.09, 0.022, 0.014, { bevel: 0.005 }), LAMP, { at: on(0.045, -0.012, 0.177), rot: [0, -0.12, TILT] }, 'padR');

  // Upper arm: ball, sleeve, rings, ram down to the elbow
  b.add('armL', turned([[0, 0], [0.07, 0], [0.09, 0.02], [0.09, 0.1], [0.07, 0.12], [0, 0.12]], 12).rotateY(HALF_PI), DARK, { at: [0.27, 0.84, -0.01] }, 'armR');
  b.add('armL', rod([0.33, 0.84, -0.01], ELBOW, 0.078, 10, 0.066), DARK, {}, 'armR');
  b.add('armL', fuse([0.45, 0.66].map((t) => [cylinder(0.086, 0.086, 0.022, 10, 0.007), { at: [lerp(0.33, ELBOW[0], t), lerp(0.84, ELBOW[1], t), lerp(-0.01, ELBOW[2], t)], rot: [0.12, 0, 0.54] }])), MECH, {}, 'armR');
  const [sleeve, ram] = piston([0.33, 0.8, -0.12], [0.43, 0.62, -0.13], 0.02);
  b.add('armL', sleeve, MECH, {}, 'armR');
  b.add('armL', ram, TRIM, {}, 'armR');
}

function launchers(b: ModelBuilder): void {
  const X = GUN_X;
  const Y = GUN_Y;
  const add = (part: string, ...rest: Parameters<ModelBuilder['add']> extends [string, ...infer R] ? R : never): void => {
    b.add(`${part}L`, rest[0], rest[1], rest[2] ?? {}, `${part}R`);
  };
  // Elbow axle
  add('gun', cylinder(0.05, 0.05, 0.25, 8, 0.008).rotateZ(HALF_PI), MECH, { at: [X, Y + 0.01, -0.05] });
  // Long pale housing, painted on top, with a dark breech behind that glows inside
  add('gun', loft('z', [
    { t: -0.25, w: 0.17, h: 0.17, c: 0.05, x: X, o: Y }, { t: -0.2, w: 0.225, h: 0.225, c: 0.06, x: X, o: Y }, { t: 0.13, w: 0.225, h: 0.225, c: 0.06, x: X, o: Y }, { t: 0.17, w: 0.19, h: 0.19, c: 0.05, x: X, o: Y },
  ], { bevel: 0.012 }), PALE);
  add('gun', hull([[-0.19, 0.095], [0.12, 0.095], [0.12, 0.128], [-0.16, 0.135], [-0.2, 0.115]], 0.15, { bevel: 0.01, top: 0.8 }), PALE, { at: [X, Y, 0] });
  add('gun', block(0.05, 0.014, 0.2, { bevel: 0.004 }), S.armorDark, { at: [X, Y + 0.134, -0.03] });
  add('gun', turned([[0, -0.33], [0.05, -0.33], [0.056, -0.345], [0.076, -0.345], [0.084, -0.335], [0.084, -0.29], [0.072, -0.28], [0.072, -0.24]], 12), DARK, { at: [X, Y, 0] });
  add('gun', turned([[0.034, -0.333], [0.046, -0.333], [0.046, -0.329], [0.034, -0.329]], 10), EMBER, { at: [X, Y, 0] });
  // Rotary magazine between two bearing rings, bridged by tie bars
  const ring = turned([[0.06, 0], [0.112, 0], [0.122, 0.008], [0.122, 0.018], [0.112, 0.026], [0.06, 0.026]], 16);
  add('gun', fuse([[ring, { at: [X, Y, 0.165] }], [ring, { at: [X, Y, 0.275] }]]), MECH);
  add('drum', turned([[0, 0], [0.086, 0], [0.086, 0.09], [0, 0.09]], 14), S.frame, { at: [X, Y, 0.188] });
  add('drum', fuse(Array.from({ length: 8 }, (_, i) => [cylinder(0.022, 0.022, 0.08, 7, 0).rotateX(HALF_PI), { at: [X + Math.cos(i * 0.7854) * 0.087, Y + Math.sin(i * 0.7854) * 0.087, 0.233] }])), S.brass);
  add('gun', fuse([[block(0.06, 0.03, 0.17, { bevel: 0.008 }), { at: [X, Y + 0.12, 0.233] }], [block(0.07, 0.03, 0.17, { bevel: 0.008 }), { at: [X, Y - 0.118, 0.233] }]]), TRIM);
  // Front collar
  add('gun', loft('z', [
    { t: 0.295, w: 0.215, h: 0.205, c: 0.065, x: X, o: Y }, { t: 0.36, w: 0.215, h: 0.205, c: 0.065, x: X, o: Y }, { t: 0.4, w: 0.18, h: 0.17, c: 0.06, x: X, o: Y },
  ], { round: 2, bevel: 0.01 }), PALE);
  add('gun', loft('z', [{ t: 0.315, w: 0.228, h: 0.218, c: 0.07, x: X, o: Y }, { t: 0.345, w: 0.228, h: 0.218, c: 0.07, x: X, o: Y }], { round: 2, bevel: 0.007 }), S.armor);
  // One fat barrel with a ringed muzzle
  add('bore', turned([
    [0, 0.33], [0.066, 0.33], [0.066, 0.46], [0.076, 0.466], [0.076, 0.49], [0.066, 0.496], [0.066, 0.55], [0.09, 0.565], [0.09, BORE_END - 0.012], [0.08, BORE_END], [0.058, BORE_END],
  ], 16), MECH, { at: [X, Y, 0] });
  add('bore', turned([[0.058, BORE_END], [0.05, BORE_END - 0.03], [0.048, 0.5], [0, 0.5]], 12), S.frame, { at: [X, Y, 0] });
  add('bore', turned([[0.0905, 0.59], [0.0945, 0.594], [0.0945, 0.622], [0.0905, 0.626]], 16), S.hazard, { at: [X, Y, 0] });

  // Outer cheek: dark recess with a painted flash, lamp strip
  add('gun', hull([[-0.17, -0.05], [-0.13, -0.075], [0.09, -0.075], [0.12, -0.04], [0.12, 0.05], [0.08, 0.075], [-0.14, 0.075], [-0.17, 0.05]], 0.03, { bevel: 0.009 }), PALE, { at: [X + 0.12, Y, 0] });
  add('gun', hull([[-0.14, -0.045], [-0.04, -0.045], [0.0, 0.045], [-0.14, 0.045]], 0.016, { bevel: 0.005 }), S.armorDark, { at: [X + 0.133, Y, 0] });
  add('gun', fuse([0, 1, 2].map((i) => [block(0.012, 0.07, 0.014, { bevel: 0.003 }), { at: [X + 0.135, Y, 0.03 + i * 0.028], rot: [0.42, 0, 0] }])), S.frame);
  add('gun', bolts([[-0.05, 0, -0.215], [0.05, 0, -0.215]], 0.01), DARK, { at: [X, Y + 0.106, 0] });
}

/** The legs stand further apart than they were drawn, the boots most of all: they come out from under the launchers. */
const WIDER: Readonly<Record<string, number>> = { thigh: 0.065, shin: 0.075, foot: 0.085 };

function legs(b: ModelBuilder): void {
  const add = (part: string, ...rest: Parameters<ModelBuilder['add']> extends [string, ...infer R] ? R : never): void => {
    const { at = [0, 0, 0], rot } = rest[2] ?? {};
    b.add(`${part}L`, rest[0], rest[1], { at: [at[0] + WIDER[part], at[1], at[2]], rot }, `${part}R`);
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
  ], { round: 2, bevel: 0.012 }), PALE);
  add('shin', hull([[0, 0], [0.024, 0.006], [0.02, 0.09], [0, 0.115]], 0.1, { bevel: 0.008, top: 0.85 }), S.armor, { at: [0.169, 0.14, 0.096], rot: [-0.1, 0, 0] });
  add('shin', block(0.09, 0.02, 0.085, { bevel: 0.005 }), GRILLE, { at: [0.168, 0.19, -0.105], rot: [-HALF_PI + 0.35, 0, 0] });
  add('shin', hull([[-0.075, -0.045], [0.06, -0.05], [0.055, 0.03], [-0.045, 0.05]], 0.022, { bevel: 0.007 }), S.armorDark, { at: [0.268, 0.185, -0.005], rot: [0, 0, 0.3] });
  // Boot: lugged sole, trim band, ankle cuff, toe cap in two steps
  add('foot', loft('y', [{ t: 0.0, w: 0.215, h: 0.35, c: 0.085, x: 0.175, o: 0.02 }, { t: 0.035, w: 0.23, h: 0.37, c: 0.095, x: 0.175, o: 0.02 }], { round: 3, bevel: 0.008 }), S.rubber);
  add('foot', loft('y', [{ t: 0.03, w: 0.238, h: 0.382, c: 0.1, x: 0.175, o: 0.02 }, { t: 0.056, w: 0.226, h: 0.37, c: 0.095, x: 0.175, o: 0.02 }], { round: 3, bevel: 0.006 }), TRIM);
  add('foot', loft('y', [{ t: 0.045, w: 0.205, h: 0.3, c: 0.07, x: 0.175, o: -0.005 }, { t: 0.13, w: 0.17, h: 0.19, c: 0.06, x: 0.172, o: -0.025 }], { round: 2, bevel: 0.01 }), DARK);
  add('foot', loft('y', [{ t: 0.05, w: 0.198, h: 0.17, c: 0.08, x: 0.175, o: 0.11 }, { t: 0.09, w: 0.19, h: 0.15, c: 0.07, x: 0.175, o: 0.1, tilt: -0.2 }, { t: 0.118, w: 0.15, h: 0.1, c: 0.048, x: 0.175, o: 0.085, tilt: -0.3 }], { round: 3, bevel: 0.007, crease: 0.6 }), TOECAP);
  add('foot', block(0.07, 0.02, 0.1, { bevel: 0.006 }), TRIM, { at: [0.175, 0.114, 0.112], rot: [0.38, 0, 0] });
  add('foot', block(0.11, 0.05, 0.05, { bevel: 0.012, taper: [0.8, 0.8] }), MECH, { at: [0.175, 0.08, -0.155] });
}
