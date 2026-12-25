import {
  block, clamp01, cylinder, lerp, ModelBuilder, S, smooth, tint, type AnimState, type Model, type PartPose, type Vec3,
} from '../../kit';
import { Leg, tread, turnEdge, type Gait, type Stance } from './footwork';
import {
  along, armSolver, box, cap, fuse, globe, HALF_PI, hose, hull, MECH, onSurface, rivets, rod, shell, solid, spin,
  turned, wrap,
} from './parts';

/** Suit and joints: a middle grey. Any darker, and in a crowd one soldier's joints run into the shadow of the next. */
const UNDERSUIT = tint(S.rubber, 0x4a5059, { rough: 0.7 });
const DARK = tint(S.gunmetal, 0x5c646d, { metal: 0.35, rough: 0.52 });
const GUN = tint(S.gunmetal, 0x31353c, { metal: 0.75, rough: 0.42 });
const STEEL = tint(S.steel, 0x868d94, { metal: 0.8, rough: 0.38 });
/** Unpainted plate, a step darker than the shared one so that the team colour stays the brightest. */
const BARE = tint(S.hull, 0x737a81, { metal: 0.45, wear: 0.8 });
const MARK = tint(S.hull, 0xb8b3a4, { metal: 0.05, rough: 0.72, wear: 1 });
/** Rim of the shoulders and comb of the helmet: what tells one soldier from the next in a crowd. */
const RIM = tint(S.hull, 0xcdd0d0, { metal: 0.08, rough: 0.6, wear: 0.4 });
const VISOR = tint(S.visor, 0xff9420, { glow: 0.95, rough: 0.1 });

/** Right grip of the rifle: the rifle part turns about it. */
const GRIP: Vec3 = [-0.115, 0.565, 0.125];
const MUZZLE_Z = 0.56;
/** Wrist targets relative to the grip, at rest. */
const RIGHT_WRIST: Vec3 = [-0.012, -0.012, -0.05];
const LEFT_WRIST: Vec3 = [0.05, -0.028, 0.165];
/** Set wide apart, so that the boots come out from under the shoulders. */
const KNEE_X = 0.168;
const ANKLE_X = 0.194;
const INTAKE: Vec3 = [0.074, 0.8, -0.182];
const INTAKE_TILT: Vec3 = [-0.62, 0, -0.2];
/** Axis of the intakes: +Y after that tilt. */
const FAN_L: Vec3 = [Math.sin(0.2), Math.cos(0.62) * Math.cos(0.2), -Math.sin(0.62) * Math.cos(0.2)];
const FAN_R: Vec3 = [-FAN_L[0], FAN_L[1], FAN_L[2]];

/** Tiles the helmet is carried higher than it was modelled. */
const NECK = 0.034;
const PELVIS: Vec3 = [0, 0.42, 0];
/** A quick run: 2.4 cycles a second. */
const GAIT: Gait = { length: 1.34, stance: 0.38, front: 0.155, strike: 0.24, push: 0.76, lift: 0.075 };
/** The boots are modelled turned out by this much; tiles from the ankle to the ends of the sole. */
const SPLAY = 0.16;
const HEEL = 0.11;
const TOE = 0.2;
const legL = new Leg('L', PELVIS, [0.11, 0.42, 0], [KNEE_X, 0.265, 0.03], [ANKLE_X, 0.085, -0.01], HEEL, TOE, SPLAY);
const legR = new Leg('R', PELVIS, [-0.11, 0.42, 0], [-KNEE_X, 0.265, 0.03], [-ANKLE_X, 0.085, -0.01], HEEL, TOE, -SPLAY);
/** Size the renderer goes by, also for the steps of a turn. */
const RADIUS = 0.36;
const stance: Stance = { walk: 0, pivot: 0, edge: turnEdge(RADIUS) };
/** Between the three shots of a burst; the effects use the same. */
const SHOT_GAP = 0.055;

/** Rifle at ease in the three stances: turn, pitch (up is negative), and how far it is shifted aside and up. */
const REST: ReadonlyArray<readonly [number, number, number, number]> = [[0.5, 0.62, -0.02, -0.035], [0.3, -0.98, 0.01, 0.02], [1.12, 0.08, 0, -0.02]];

/** 0 -> 1 in `rise` seconds, then back to 0 in `fall`. */
function pulse(t: number, rise: number, fall: number): number {
  if (t <= 0 || t >= rise + fall) return 0;
  return t < rise ? t / rise : (1 - (t - rise) / fall) ** 2;
}

/** How far the armour has sunk into a step, 0..1, by the share `q` of the step that has passed since the foot came down. */
function sink(q: number): number {
  const t = q - Math.floor(q);
  return t < 0.24 ? smooth(t / 0.24) : 1 - smooth((t - 0.24) / 0.76);
}

/** Heavy powered infantry: layered pauldrons as wide as the chest, sunken visored helmet, a rifle two thirds of its height. */
export function marine(): Model {
  const b = new ModelBuilder();
  b.part('hips', PELVIS)
    .part('torso', [0, 0.48, 0], 'hips')
    .part('head', [0, 0.8, 0.02], 'torso')
    .part('rifle', GRIP, 'torso')
    .part('bolt', [GRIP[0], GRIP[1], GRIP[2]], 'rifle')
    .part('pack', [0, 0.72, -0.12], 'torso')
    .part('fanL', INTAKE, 'pack')
    .part('fanR', [-INTAKE[0], INTAKE[1], INTAKE[2]], 'pack');
  const SHOULDER: Vec3 = [0.225, 0.7, 0];
  const ELBOW: Vec3 = [0.3, 0.55, -0.045];
  const WRIST: Vec3 = [0.145, 0.55, 0.11];
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`plate${n}`, [0.16 * side, 0.77, 0], 'torso')
      .part(`arm${n}`, [SHOULDER[0] * side, SHOULDER[1], SHOULDER[2]], 'torso')
      .part(`fore${n}`, [ELBOW[0] * side, ELBOW[1], ELBOW[2]], `arm${n}`)
      .part(`thigh${n}`, [0.11 * side, 0.42, 0], 'hips')
      .part(`shin${n}`, [KNEE_X * side, 0.265, 0.03], `thigh${n}`)
      .part(`foot${n}`, [ANKLE_X * side, 0.085, -0.01], `shin${n}`);
  }
  buildHips(b);
  buildTorso(b);
  buildPack(b);
  buildHelmet(b);
  buildPauldrons(b);
  buildArms(b, SHOULDER, ELBOW, WRIST);
  buildRifle(b);
  buildLegs(b);

  const armL = armSolver('armL', 'foreL', SHOULDER, ELBOW, WRIST);
  const armR = armSolver('armR', 'foreR', [-SHOULDER[0], SHOULDER[1], SHOULDER[2]], [-ELBOW[0], ELBOW[1], ELBOW[2]], [-WRIST[0], WRIST[1], WRIST[2]]);
  const hand = new Float64Array(3);

  return b.build({
    height: 0.97, radius: RADIUS,
    muzzles: [{ part: 'rifle', at: [GRIP[0], GRIP[1] + 0.055, GRIP[2] + MUZZLE_Z] }],
  }, (p, s) => {
    const run = smooth(s.move / 0.35);
    const still = 1 - run;
    const ready = smooth(s.combat);
    const relaxed = still * (1 - ready);
    const planted = ready * still;
    // Three ways to stand and to hold the rifle, no two soldiers quite alike; the shot itself always comes at the same moment
    const kind = Math.floor(s.seed * 2.999);
    const odd = (s.seed * 17) % 1 - 0.5;
    const low = kind === 1 ? 1 : 0;
    const tall = kind === 2 ? 1 : 0;
    // At ease: rifle hanging low, muzzle up, or across the belly while he watches one side
    const rest = REST[kind];
    const watch = tall * (odd < 0 ? -1 : 1) * (0.8 + 0.35 * Math.sin(s.time * 0.37 + s.seed * 40));
    const cycle = s.stride / GAIT.length + s.seed;
    const step = cycle * 2;
    const wave = step * Math.PI;
    const down = sink(step);
    const late = sink(step - 0.13);
    const jolt = (late - 0.45) * run;
    // Stimmed soldiers fire faster than any other Marine
    const stim = s.attackPeriod < 0.5 ? 1 : 0;
    const shiver = stim * Math.sin(s.time * 57 + s.seed * 30) * 0.007;
    const breath = Math.sin(s.time * (1.8 + stim * 3.4) + s.seed * 9) * still * (1 + stim * 0.8);

    // Three separate kicks, and the climb of the muzzle they add up to
    const t = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
    let shot = 0;
    let climb = 0;
    let bolt = 0;
    let brace = 0;
    if (s.sinceAttack < 0.7) {
      for (let k = 0; k < 3; k++) {
        const since = t - k * SHOT_GAP;
        shot += pulse(since, 0.012, 0.085);
        climb += pulse(since, 0.03, 0.26);
        bolt = Math.max(bolt, pulse(since, 0.014, 0.034));
      }
      brace = t < 0 ? smooth(1 + t / 0.07) : pulse(t + 0.001, 0.001, 0.5);
      climb -= pulse(t - 0.26, 0.07, 0.16) * 0.35;
    }

    // One habit at a time while waiting: look about, shift the weight, check the rifle, shrug the plates back into place
    let look = 0;
    let lean = 0;
    let check = 0;
    let shrug = 0;
    if (relaxed > 0.01) {
      const slot = s.time / 4.6 + s.seed * 11;
      const n = Math.floor(slot);
      const u = slot - n;
      const pick = Math.abs(Math.sin(n * 12.9898 + s.seed * 78.233) * 43758.5453) % 1;
      const ease = smooth(u / 0.16) * smooth((1 - u) / 0.16) * relaxed;
      if (pick < 0.34) look = Math.sin(u * Math.PI * 2) * ease;
      else if (pick < 0.6) lean = (pick < 0.47 ? 1 : -1) * ease;
      else if (pick < 0.84) check = ease;
      else shrug = Math.sin(clamp01((u - 0.3) / 0.4) * Math.PI) * relaxed;
    }

    const sway = Math.sin(wave);
    p.hips.y = lerp(-0.026, -0.03 - down * 0.045, run) - (0.03 + 0.05 * low - 0.02 * tall) * planted - shot * 0.006 + shrug * 0.012 + breath * 0.002;
    p.hips.x = sway * 0.016 * run + lean * 0.028 - 0.01 * planted + (0.022 * low - 0.022 * tall) * relaxed;
    p.hips.z = 0.03 * planted - shot * 0.006;
    p.hips.ry = -Math.cos(wave) * 0.09 * run - (0.22 - 0.12 * tall) * planted;
    p.hips.rz = (0.05 * low - 0.05 * tall) * relaxed;
    // Feet stay where they stand while the hips move over them
    const wide = (0.038 + 0.025 * low - 0.014 * tall) * planted + (0.012 + 0.012 * odd) * relaxed;
    const apart = 0.115 + 0.045 * low - 0.055 * tall;
    stance.walk = run;
    stance.pivot = still * Math.max(-1, Math.min(1, s.turn / 1.5));
    tread(p, legL, GAIT, cycle, stance, apart * 0.9 * planted + (0.03 * tall + 0.04 * odd) * relaxed, wide, 0.16 * planted + 0.12 * low * relaxed);
    tread(p, legR, GAIT, cycle + 0.5, stance, -apart * 1.1 * planted + (0.03 * low - 0.04 * odd) * relaxed, wide, -0.3 * planted - 0.12 * tall * relaxed);

    // The body turns side-on behind the gun
    const blade = (0.42 + 0.2 * low - 0.26 * tall + 0.08 * odd) * ready;
    p.torso.ry = Math.max(-1.1, Math.min(1.1, s.aim)) * s.combat - blade - p.hips.ry + Math.cos(wave) * 0.1 * run + look * 0.22 - shot * 0.05 + (odd * 0.6 * (1 - tall) + watch * 0.42) * relaxed;
    p.torso.rx = 0.09 + 0.17 * run + down * 0.05 * run + (0.13 + 0.09 * low - 0.09 * tall) * ready + stim * 0.07 + breath * 0.012 + brace * 0.03 - shot * 0.07 - climb * 0.02 + check * 0.05;
    p.torso.rz = -p.hips.rz - sway * 0.05 * run - s.turn * 0.02 + lean * 0.05 + shiver;
    p.torso.y = -shrug * 0.004;
    p.head.rx = -0.05 - 0.17 * run - down * 0.04 * run - (0.1 + 0.08 * low - 0.08 * tall) * ready + breath * 0.015 + check * 0.28 - shot * 0.02 - shiver;
    p.head.ry = blade * 0.95 - Math.cos(wave) * 0.05 * run + look * 0.75 + (watch * 0.6 - odd * 0.4 * (1 - tall)) * relaxed - check * 0.35 + s.turn * 0.05 + shiver * 1.5;
    p.head.rz = -lean * 0.06 + check * 0.08;
    // Carried a little out of the collar, so that the shoulders do not hide it from the side
    p.head.y = NECK;
    p.head.z = NECK * 0.4;

    // Loose armour arrives after the body: every step and every shot travels through it
    const rattle = shot * 0.5;
    p.plateL.y = p.plateR.y = -jolt * 0.026 + breath * 0.003 + shrug * 0.026;
    p.plateL.rz = -jolt * 0.1 - shrug * 0.12 + breath * 0.012;
    p.plateR.rz = jolt * 0.1 + shrug * 0.12 - breath * 0.012;
    p.plateL.rx = Math.cos(wave) * 0.09 * run - rattle * 0.04;
    p.plateR.rx = -Math.cos(wave) * 0.09 * run - rattle * 0.2;
    p.plateR.z = -rattle * 0.024;
    p.pack.y = -(sink(step - 0.19) - 0.45) * 0.02 * run;
    p.pack.rx = -jolt * 0.07 + shot * 0.025;
    const turnFan = s.time * (stim ? 26 : 6 + 4 * s.combat) + s.seed * 20;
    spin(p.fanL, FAN_L, turnFan);
    spin(p.fanR, FAN_R, -turnFan);

    // Rifle: low across the body when relaxed, braced against the chest on the run, levelled in combat
    const g = p.rifle;
    g.ry = lerp(lerp(rest[0], 0.74, run) - check * 0.12, blade, ready);
    g.rx = lerp(lerp(rest[1], 0.06, run) + breath * 0.015 - jolt * 0.07 - check * (low ? -0.5 : 0.62), -0.2 - 0.07 * low + 0.07 * tall, ready) - climb * 0.07 - shot * 0.03 + brace * 0.035;
    g.rz = lerp(-0.12 + check * 0.55, 0, ready) - shot * 0.025;
    g.x = lerp(-0.012 + rest[2] * still + check * 0.02, -0.045, ready);
    g.y = lerp(-0.025 + rest[3] * still + breath * 0.004 + run * 0.03 - jolt * 0.026 + check * 0.055, 0.045, ready) + climb * 0.004;
    g.z = lerp(0.005 + check * 0.02, 0.035, ready) - shot * 0.05 + brace * 0.01;
    p.bolt.z = -bolt * 0.042 - 0.03 * smooth(check * 3 - 2) * (Math.sin(s.time * 5) > 0.3 ? 1 : 0);

    const dying = s.death > 0;
    const fall = dying ? die(p, s) : 0;

    const cy = Math.cos(g.ry);
    const sy = Math.sin(g.ry);
    const cx = Math.cos(g.rx);
    const sx = Math.sin(g.rx);
    const reach = (o: Vec3): void => {
      const y = o[1] * cx - o[2] * sx;
      const z = o[1] * sx + o[2] * cx;
      hand[0] = GRIP[0] + g.x + o[0] * cy + z * sy;
      hand[1] = GRIP[1] + g.y + y;
      hand[2] = GRIP[2] + g.z - o[0] * sy + z * cy;
    };
    reach(RIGHT_WRIST);
    armR(p, hand, -0.75, -0.55, -0.5);
    if (dying) {
      // The left arm lets go and lands outstretched
      const across = p.hips.rz > 0.5 ? smooth((p.hips.rz - 0.5) * 2) : 0;
      hand[0] = lerp(lerp(0.2, 0.5, fall), 0.02, across);
      hand[1] = lerp(lerp(0.52, 0.68, fall), 0.6, across);
      hand[2] = lerp(lerp(0.25, p.hips.rx > 0.9 ? 0.1 : -0.1, fall), 0.36, across);
      armL(p, hand, 0.3, -0.9, -0.3);
    } else {
      reach(LEFT_WRIST);
      armL(p, hand, 0.8, -0.75, 0.1);
    }
  });
}

/** Three ways to go: thrown on the back, down on the knees and then the face, or spun round onto the side. Returns the progress of the fall. */
function die(p: Record<string, PartPose>, s: AnimState): number {
  const way = (s.seed * 7.31) % 1;
  const fall = clamp01(s.death * 2.2);
  const t = fall * fall;
  const thud = pulse(s.death * 2.2 - 1, 0.12, 0.35);
  // The knees go within the first tenth of a second, whichever way he falls
  const give = (1 - (1 - clamp01(s.death / 0.13)) ** 2) * (1 - smooth(fall));
  const g = p.rifle;
  const { hips, torso, head, thighL, thighR, shinL, shinR, footL, footR } = p;
  torso.ry *= 1 - fall;
  hips.x = 0;
  thighL.rz = 0.12 * fall;
  thighR.rz = -0.2 * fall;
  footL.rz = footR.rz = 0;
  footL.ry = footR.ry = 0;
  p.plateL.y = p.plateR.y = thud * 0.03;
  if (way < 0.4) {
    hips.rx = -1.45 * t;
    hips.y = -0.225 * t * t - 0.115 * give + thud * 0.02;
    hips.rz = 0.12 * t;
    thighL.rx = -0.62 * fall - 0.95 * give;
    thighR.rx = -0.14 * fall - 0.85 * give;
    shinL.rx = 1.25 * fall + 1.75 * give;
    shinR.rx = 0.3 * fall + 1.6 * give;
    footL.rx = footR.rx = 0.1 * fall - 0.75 * give;
    torso.rx = -0.12 * fall + 0.2 * give;
    head.rx = -0.25 * fall + thud * 0.2 + 0.25 * give;
    head.ry = 0.4 * fall;
    g.ry = 0.62 + 0.75 * fall;
    g.rx = 0.2 - 0.5 * fall;
    g.y = -0.03 * fall;
    g.z = 0.05 * fall;
    return fall;
  }
  if (way < 0.72) {
    const knees = 1 - (1 - clamp01(s.death / 0.16)) ** 2;
    const over = clamp01((s.death - 0.16) * 3.4) ** 2;
    const slam = pulse((s.death - 0.454) * 2.6, 0.12, 0.35);
    hips.rx = 1.42 * over;
    hips.y = -0.2 * knees - 0.01 * over + slam * 0.02;
    hips.z = 0.12 * over;
    thighL.rx = lerp(-0.45 * knees, -0.2, over);
    thighR.rx = lerp(-0.62 * knees, -0.34, over);
    shinL.rx = lerp(1.85 * knees, 0.35, over);
    shinR.rx = lerp(1.95 * knees, 0.75, over);
    const tuck = smooth(knees * 2 - 1);
    footL.rx = lerp(lerp(-1.4 * knees, 1.15, tuck), 0.95, over);
    footR.rx = lerp(lerp(-1.33 * knees, 1.2, tuck), 0.8, over);
    torso.rx = 0.3 * knees * (1 - over) - 0.05 * over;
    head.rx = 0.45 * knees * (1 - over) - 0.35 * over;
    head.ry = -0.5 * over;
    g.ry = lerp(0.7, 1.25, over);
    g.rx = lerp(0.5, 0, over);
    g.x = -0.12 * over;
    g.y = lerp(-0.04, 0.3, over);
    g.z = -0.02 * over;
    return over;
  }
  hips.ry = 1.3 * smooth(fall);
  hips.rz = 1.4 * t;
  thighL.rz = -0.4 * fall;
  thighR.rz = 0.2 * fall;
  hips.rx = 0.3 * t;
  hips.y = -0.17 * t * t - 0.115 * give + thud * 0.018;
  thighL.rx = -0.75 * fall - 0.85 * give;
  thighR.rx = 0.2 * fall - 0.95 * give;
  shinL.rx = 1.1 * fall + 1.6 * give;
  shinR.rx = 0.45 * fall + 1.75 * give;
  footL.rx = 0.25 * fall - 0.75 * give;
  footR.rx = -0.5 * fall - 0.75 * give;
  torso.rx = 0.2 * fall + 0.25 * give;
  torso.rz = -0.1 * fall;
  head.rz = 0.35 * fall;
  head.rx = 0.1;
  g.ry = lerp(0.62, 0.2, fall);
  g.rx = lerp(0.2, -0.3, fall);
  g.x = 0.03 * fall;
  g.y = 0.02;
  g.z = 0.06 * fall;
  return fall;
}

function buildHips(b: ModelBuilder): void {
  const pelvis = wrap([
    { at: 0.36, w: 0.07, d: 0.065, n: 3 }, { at: 0.4, w: 0.115, d: 0.09, n: 3 }, { at: 0.45, w: 0.12, d: 0.092, n: 3 }, { at: 0.485, w: 0.105, d: 0.085, n: 3 },
  ]);
  b.add('hips', solid(pelvis, 0.36, 0.485, 8, 2, 0.01), UNDERSUIT);
  // Belt, buckle and pouches
  b.add('hips', shell(pelvis, { u: [-0.5, 0.5], v: [0.445, 0.472], grid: [12, 1], t: 0.014, raise: 0.012, bevel: 0.005 }), DARK);
  b.add('hips', block(0.055, 0.036, 0.024, { bevel: 0.007 }), STEEL, { at: [0, 0.458, 0.103] });
  b.add('hips', block(0.026, 0.013, 0.01, { bevel: 0.003 }), S.lightBlue, { at: [0, 0.458, 0.114] });
  b.add('hips', shell(pelvis, { u: [-0.085, 0.085], v: [0.362, 0.438], grid: [4, 3], t: 0.018, raise: 0.02, warp: (s, t) => [s * (0.72 + 0.28 * t), t] }), S.armor);
  b.add('hips', shell(pelvis, { u: [0.135, 0.31], v: [0.375, 0.448], grid: [4, 2], t: 0.02, raise: 0.034, round: 0.35 }), S.armorDark, {}, true);
  b.add('hips', fuse([0.03, 0.082].map((x) => [block(0.044, 0.055, 0.035, { bevel: 0.009, taper: [0.92, 0.8] }), { at: [x, 0.43, x > 0.05 ? -0.096 : -0.108] as Vec3, rot: [0, x > 0.05 ? -0.35 : 0, 0] as Vec3 }])), MECH, {}, true);
}

function buildTorso(b: ModelBuilder): void {
  const chest = wrap([
    { at: 0.465, w: 0.1, d: 0.085, n: 2.6 }, { at: 0.53, w: 0.115, d: 0.095, z: 0.005, n: 2.6 }, { at: 0.59, w: 0.155, d: 0.125, z: 0.01, n: 2.9 },
    { at: 0.67, w: 0.182, d: 0.148, z: 0.018, n: 3 }, { at: 0.74, w: 0.18, d: 0.136, z: 0.012, n: 3 }, { at: 0.8, w: 0.14, d: 0.1, z: 0, n: 2.8 },
  ]);
  b.add('torso', solid(chest, 0.465, 0.8, 10, 3, 0.012), UNDERSUIT);
  // Articulated belly
  for (let i = 0; i < 3; i++) {
    b.add('torso', shell(chest, { u: [-0.13 - i * 0.008, 0.13 + i * 0.008], v: [0.478 + i * 0.034, 0.508 + i * 0.034], grid: [6, 1], t: 0.02, raise: 0.011 + i * 0.002, bevel: 0.006 }), i === 1 ? STEEL : MECH);
    b.add('torso', shell(chest, { u: [0.165, 0.3], v: [0.48 + i * 0.034, 0.504 + i * 0.034], grid: [3, 1], t: 0.012, raise: 0.006, bevel: 0 }), DARK, {}, true);
  }
  // Breastplates: thick pair with a raised inner panel each
  const slope = (s: number, t: number): readonly [number, number] => [s + (1 - s) * Math.max(0, -t) * 0.12, t - (1 + s) * 0.14 * (t < 0 ? -t : 0)];
  b.add('torso', shell(chest, { u: [0.026, 0.205], v: [0.6, 0.782], grid: [6, 5], t: 0.034, raise: 0.026, bevel: 0.011, round: 0.25, warp: slope }), S.armor, {}, true);
  b.add('torso', shell(chest, { u: [0.05, 0.158], v: [0.632, 0.712], grid: [4, 3], t: 0.016, raise: 0.036, bevel: 0.006, round: 0.2, warp: (s, t) => [s * (0.9 + 0.1 * t), t] }), S.armorDark, {}, true);
  b.add('torso', shell(chest, { u: [0.06, 0.148], v: [0.728, 0.74], grid: [4, 1], t: 0.008, raise: 0.03, bevel: 0 }), MARK, {}, true);
  // Sternum keel with a status light
  b.add('torso', shell(chest, { u: [-0.018, 0.018], v: [0.59, 0.775], grid: [1, 5], t: 0.02, raise: 0.02, bevel: 0.006 }), STEEL);
  b.add('torso', block(0.017, 0.042, 0.012, { bevel: 0.004 }), S.lightBlue, { at: [0, 0.692, 0.188], rot: [-0.05, 0, 0] });
  // Flank plates under the arms
  b.add('torso', shell(chest, { u: [0.225, 0.335], v: [0.585, 0.74], grid: [2, 3], t: 0.02, raise: 0.012, round: 0.25 }), S.armorDark, {}, true);
  b.add('torso', rivets(chest, [[0.2, 0.62], [0.2, 0.755], [0.045, 0.765]], 0.0085, 0.026), STEEL, {}, true);

  // Gorget: open at the front, high behind the head
  const collar = wrap([{ at: 0.77, w: 0.128, d: 0.118, z: 0.012, n: 2.5 }, { at: 0.82, w: 0.117, d: 0.112, z: 0.008, n: 2.5 }, { at: 0.88, w: 0.112, d: 0.108, z: -0.002, n: 2.4 }]);
  const scoop = (s: number, t: number): readonly [number, number] => [s, t > 0 ? t * (1 - 0.95 * Math.abs(s) ** 1.6) : t];
  b.add('torso', shell(collar, { u: [0.1, 0.9], v: [0.765, 0.868], grid: [14, 2], t: 0.022, raise: 0.01, bevel: 0.007, back: true, warp: scoop }), S.armor);
  b.add('torso', shell(collar, { u: [-0.13, 0.13], v: [0.77, 0.812], grid: [6, 1], t: 0.024, raise: 0.02, back: true }), DARK);
  b.add('torso', shell(collar, { u: [-0.05, 0.05], v: [0.782, 0.8], grid: [3, 1], t: 0.01, raise: 0.026 }), STEEL);
  b.add('torso', cylinder(0.075, 0.1, 0.04, 12, 0), S.rubber, { at: [0, 0.78, 0.01] });

  b.add('torso', hose([[0.09, 0.57, -0.17], [0.15, 0.525, -0.12], [0.165, 0.52, -0.02], [0.135, 0.55, 0.07]], 0.017, 6, 5), S.rubber, {}, true);
}

/** Power pack with two open intakes that show from above. */
function buildPack(b: ModelBuilder): void {
  const pack = wrap([
    { at: 0.545, w: 0.095, d: 0.05, z: -0.155, n: 3.4 }, { at: 0.6, w: 0.135, d: 0.07, z: -0.165, n: 3.6 }, { at: 0.74, w: 0.138, d: 0.074, z: -0.17, n: 3.6 },
    { at: 0.815, w: 0.11, d: 0.05, z: -0.155, n: 3.2 },
  ]);
  b.add('pack', solid(pack, 0.545, 0.815, 10, 3, 0.012), DARK);
  b.add('pack', shell(pack, { u: [0.31, 0.445], v: [0.585, 0.715], grid: [4, 3], t: 0.02, raise: 0.014, round: 0.2 }), BARE, {}, true);
  b.add('pack', shell(pack, { u: [0.2, 0.295], v: [0.6, 0.76], grid: [2, 4], t: 0.016, raise: 0.008, round: 0.2 }), S.armorDark, {}, true);
  b.add('pack', shell(pack, { u: [0.33, 0.43], v: [0.6, 0.614], grid: [3, 1], t: 0.006, raise: 0.018, bevel: 0 }), S.hazard, {}, true);
  b.add('pack', fuse([0, 1, 2, 3, 4].map((i) => [box(0.064, 0.007, 0.03), { at: [0, 0.595 + i * 0.026, -0.243] as Vec3, rot: [-0.6, 0, 0] as Vec3 }])), MECH);
  b.add('pack', block(0.045, 0.012, 0.012, { bevel: 0.003 }), S.lightWarm, { at: [0, 0.725, -0.246] });
  // Turbine intakes on the shoulders of the pack, open to the sky
  b.add('pack', turned([[0.05, 0], [0.058, 0.02], [0.058, 0.059], [0.053, 0.064], [0.045, 0.064], [0.042, 0.03], [0, 0.03]], 12).rotateX(-HALF_PI), DARK, { at: INTAKE, rot: INTAKE_TILT }, true);
  b.add('pack', turned([[0.058, 0.03], [0.063, 0.034], [0.063, 0.05], [0.058, 0.054]], 11).rotateX(-HALF_PI), BARE, { at: INTAKE, rot: INTAKE_TILT }, true);
  const fan = fuse([
    ...[0, 1, 2, 3, 4].map((i) => [box(0.017, 0.004, 0.036), { at: [Math.sin(i * 1.257) * 0.023, 0.044, Math.cos(i * 1.257) * 0.023], rot: [0, i * 1.257, 0.5] }] as const),
    [cylinder(0.009, 0.013, 0.02, 6, 0), { at: [0, 0.044, 0] }],
  ]);
  b.add('fanL', fan, MECH, { at: INTAKE, rot: INTAKE_TILT }, 'fanR');
  // Exhausts below
  b.add('pack', turned([[0.024, 0], [0.03, 0.012], [0.03, 0.045], [0.02, 0.045], [0.018, 0.02]], 9), GUN, { at: [0.07, 0.565, -0.195], rot: [0.55, Math.PI, 0] }, true);
  b.add('pack', cylinder(0.018, 0.018, 0.004, 8, 0).rotateX(HALF_PI), S.lightWarm, { at: [0.07, 0.552, -0.216], rot: [0.55, Math.PI, 0] }, true);
}

function buildHelmet(b: ModelBuilder): void {
  const at: Vec3 = [0, 0.848, 0.046];
  const skull = cap(0.077, 0.084, 0.092, (phi) => 1.5 - 0.61 * Math.cos(phi) + 0.02 * Math.cos(2 * phi), 2.3);
  b.add('head', shell(skull, { u: [-1, 1], v: [-1, 1], grid: [7, 7], t: 0.016, bevel: 0.005 }), S.armor, { at });
  const face = globe(0.073, 0.08, 0.088, 2.3);
  b.add('head', shell(globe(0.067, 0.07, 0.08, 2.3), { u: [-0.5, 0.5], v: [-1.2, 0.75], grid: [10, 3], t: 0.01, bevel: 0 }), UNDERSUIT, { at });
  // Visor in a deep frame under a jutting brow
  b.add('head', shell(face, { u: [-0.215, 0.215], v: [-0.14, 0.7], grid: [10, 4], t: 0.016, bevel: 0.003, round: 0.15, warp: (s, t) => [s, t + (t < 0 ? 0.4 * s * s : 0)] }), VISOR, { at });
  b.add('head', shell(face, { u: [-0.225, 0.225], v: [0.68, 0.79], grid: [8, 1], t: 0.018, raise: 0.011, bevel: 0.005 }), S.armorDark, { at });
  b.add('head', shell(face, { u: [0.2, 0.25], v: [-0.2, 0.66], grid: [1, 3], t: 0.016, raise: 0.008, bevel: 0.004 }), DARK, { at }, true);
  // Jaw guard with a breather
  b.add('head', shell(face, { u: [-0.21, 0.21], v: [-0.74, -0.18], grid: [8, 3], t: 0.022, raise: 0.01, bevel: 0.006, round: 0.2 }), STEEL, { at });
  b.add('head', hull([[-0.02, -0.022], [0.016, -0.018], [0.024, 0.002], [0.012, 0.02], [-0.02, 0.022]], 0.05, { bevel: 0.006, top: 0.8 }), DARK, { at: [0, 0.818, 0.134] });
  b.add('head', fuse([-1, 0, 1].map((i) => [box(0.034, 0.005, 0.006), { at: [0, 0.818 + i * 0.01, 0.157 - Math.abs(i) * 0.003] }])), MECH);
  b.add('head', cylinder(0.014, 0.016, 0.02, 8, 0).rotateX(HALF_PI), GUN, { at: [0.044, 0.809, 0.119], rot: [0.25, 0.6, 0] }, true);
  // Crest and ear pods
  b.add('head', shell(skull, { u: [-0.36, 0.36], v: [-0.9, 0.9], grid: [2, 6], t: 0.018, raise: 0.015, bevel: 0.006, warp: (s, t) => [s * (0.8 + 0.2 * t), t] }), RIM, { at });
  b.add('head', turned([[0.026, 0], [0.028, 0.006], [0.026, 0.016], [0.015, 0.018], [0.013, 0.024], [0, 0.024]], 10), MECH, { at: [0.068, 0.844, 0.034], rot: [0, HALF_PI, 0] }, true);
  b.add('head', rod([0.085, 0.851, 0.016], [0.089, 0.925, -0.03], 0.0035, 4), DARK);
}

function buildPauldrons(b: ModelBuilder): void {
  // The rim hangs low outside and rides up at the neck
  const form = cap(0.145, 0.146, 0.172, (phi) => 1.62 + 0.3 * Math.sin(phi) + 0.05 * Math.cos(2 * phi), 2.6);
  // Pale shell that shows as a rim all round, the painted crown in two steps on it, and a flared outer band
  const layers: ReadonlyArray<readonly [ReturnType<typeof shell>, Parameters<ModelBuilder['add']>[2]]> = [
    [shell(form, { u: [-0.97, 1], v: [-0.98, 0.98], grid: [6, 6], t: 0.01, raise: -0.015, front: false, back: true }), UNDERSUIT],
    [shell(form, { u: [-0.96, 0.55], v: [-0.93, 0.93], grid: [6, 7], t: 0.026, raise: 0.002, bevel: 0.008, round: 0.12 }), RIM],
    [shell(form, { u: [-0.74, -0.12], v: [-0.66, 0.66], grid: [3, 6], t: 0.024, raise: 0.017, bevel: 0.007, round: 0.2 }), S.armorDark],
    [shell(form, { u: [-0.08, 0.5], v: [-0.68, 0.68], grid: [4, 6], t: 0.034, raise: 0.026, bevel: 0.01, round: 0.2 }), S.armor],
    [shell(form, { u: [0.57, 1], v: [-0.99, 0.99], grid: [3, 8], t: 0.036, raise: 0.022, bevel: 0.01, round: 0.1 }), RIM],
    [shell(form, { u: [0.68, 0.92], v: [-0.62, 0.62], grid: [2, 5], t: 0.012, raise: 0.03, bevel: 0.005 }), BARE],
    [rivets(form, [[0.8, -0.8], [0.8, 0.8], [-0.8, 0.76], [-0.8, -0.76], [0.2, 0.8], [0.2, -0.8]], 0.0105, 0.003), STEEL],
    [rivets(form, [[0.8, -0.8], [0.8, 0.8]], 0.012, 0.024), DARK],
  ];
  for (const side of [1, -1] as const) {
    const placed = { at: [0.26 * side, 0.716, -0.01] as Vec3, rot: [0, 0, -0.24 * side] as Vec3, scale: [side * 0.88, 1, 0.94] as Vec3 };
    const part = side > 0 ? 'plateL' : 'plateR';
    for (const [geometry, surface] of layers) b.add(part, geometry, surface, placed);
    if (side > 0) {
      for (const v of [0.05, 0.27]) b.add(part, shell(form, { u: [0.02, 0.44], v: [v, v + 0.11], grid: [4, 1], t: 0.01, raise: 0.0305, bevel: 0 }), RIM, placed);
    } else {
      b.add(part, shell(form, { u: [0.17, 0.26], v: [-0.6, 0.2], grid: [1, 4], t: 0.01, raise: 0.0305, bevel: 0 }), MARK, placed);
    }
    // Lamp in the front of the shell
    const lamp = onSurface(form, 0.02, 0.86, 0.008);
    b.add(part, fuse([[block(0.06, 0.016, 0.03, { bevel: 0.005 }), lamp]]), DARK, placed);
    b.add(part, fuse([[block(0.042, 0.02, 0.015, { bevel: 0.004 }), lamp]]), S.lightWarm, placed);
    b.add('torso', rod([0.13 * side, 0.7, -0.005], [0.25 * side, 0.705, 0], 0.06, 8), UNDERSUIT);
  }
}

function buildArms(b: ModelBuilder, shoulder: Vec3, elbow: Vec3, wrist: Vec3): void {
  const long = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]);
  const gauntlet = wrap([
    { at: -0.035, w: 0.045, d: 0.046, n: 2.8 }, { at: 0.03, w: 0.064, d: 0.064, n: 3 }, { at: 0.1, w: 0.069, d: 0.068, n: 3.2 },
    { at: 0.17, w: 0.06, d: 0.058, n: 3 }, { at: long, w: 0.048, d: 0.046, n: 2.8 },
  ], 'z');
  const plate = (u: readonly [number, number], v: readonly [number, number], raise: number, t: number, grid: readonly [number, number]) =>
    shell(gauntlet, { u, v, raise, t, grid, round: 0.2, bevel: t * 0.4 });
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const at = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
    const f = along(at(elbow), at(wrist));
    b.add(`arm${n}`, turned([
      [0, 0], [0.05, 0.01], [0.05, 0.065], [0.057, 0.07], [0.057, 0.085], [0.048, 0.09], [0.048, 0.1], [0.057, 0.105], [0.057, 0.12], [0.046, 0.125], [0.044, 0.17], [0, 0.17],
    ], 10), MECH, along(at(shoulder), at(elbow)));
    // Elbow joint: a disc on each side of the hinge
    b.add(`fore${n}`, fuse([[cylinder(0.05, 0.05, 0.115, 10, 0.008)], [cylinder(0.03, 0.03, 0.13, 8, 0)]]), DARK, { at: at(elbow) });
    b.add(`fore${n}`, solid(gauntlet, -0.035, long, 10, 3, 0.01), DARK, f);
    b.add(`fore${n}`, plate([-0.17, 0.17], [-0.01, 0.125], 0.014, 0.022, [6, 3]), S.armor, f);
    b.add(`fore${n}`, plate([-0.1, 0.1], [0.02, 0.085], 0.021, 0.012, [3, 2]), S.armorDark, f);
    b.add(`fore${n}`, plate(side > 0 ? [0.2, 0.36] : [0.64, 0.8], [0.0, 0.12], 0.01, 0.018, [3, 3]), BARE, f);
    b.add(`fore${n}`, plate([0.4, 0.6], [0.01, 0.115], 0.01, 0.016, [2, 1]), MECH, f);
    b.add(`fore${n}`, shell(gauntlet, { u: [-0.5, 0.5], v: [0.14, 0.185], grid: [10, 1], t: 0.02, raise: 0.012, bevel: 0.006 }), BARE, f);
    b.add(`fore${n}`, rivets(gauntlet, [[0.13, 0.108], [-0.13, 0.108]], 0.007, 0.013), DARK, f);
  }
  // Left hand, cupped under the fore-end: turned by the angle between rifle and forearm in the usual poses.
  // The right hand belongs to the rifle
  const palm: Vec3 = [0.128, 0.562, 0.168];
  b.add('foreL', rod(wrist, palm, 0.03, 8), UNDERSUIT);
  b.add('foreL', fuse([
    [block(0.074, 0.03, 0.074, { bevel: 0.009 }), { at: [0, -0.01, 0] }],
    ...[-0.027, -0.009, 0.009, 0.027].map((z) => [box(0.018, 0.044, 0.0155), { at: [-0.036, 0.014, z], rot: [0, 0, -0.12] }] as const),
    [block(0.02, 0.04, 0.026, { bevel: 0.005 }), { at: [0.038, 0.016, -0.012], rot: [0, 0, 0.12] }],
  ]), DARK, { at: palm, rot: [0.45, 0.38, -0.65] });
}

function buildRifle(b: ModelBuilder): void {
  const at = (x: number, y: number, z: number): Vec3 => [GRIP[0] + x, GRIP[1] + y, GRIP[2] + z];
  const origin = { at: GRIP };
  // The receiver swells toward the breech, the shroud runs forward over the barrel
  const receiver = wrap([
    { at: -0.115, w: 0.028, d: 0.036, z: 0.042, n: 4 }, { at: -0.05, w: 0.038, d: 0.05, z: 0.05, n: 4.5 }, { at: 0.05, w: 0.043, d: 0.061, z: 0.05, n: 4.5 },
    { at: 0.13, w: 0.042, d: 0.055, z: 0.052, n: 4.5 }, { at: 0.17, w: 0.035, d: 0.044, z: 0.055, n: 4 },
  ], 'z');
  b.add('rifle', solid(receiver, -0.115, 0.17, 12, 4, 0.006), GUN, origin);
  for (const [u, lean] of [[0.17, 0.12], [0.69, -0.12]] as const) {
    b.add('rifle', shell(receiver, { u: [u, u + 0.14], v: [-0.035, 0.105], grid: [2, 2], t: 0.014, raise: 0.008, bevel: 0.005, warp: (s, t) => [s, t + lean * s] }), S.armor, origin);
  }
  b.add('rifle', shell(receiver, { u: [-0.13, 0.13], v: [-0.095, 0.02], grid: [2, 3], t: 0.014, raise: 0.007, bevel: 0.005 }), STEEL, origin);
  b.add('rifle', hull([[-0.03, -0.055], [0.02, -0.045], [0.03, 0.035], [-0.03, 0.04]], 0.05, { bevel: 0.009 }), S.rubber, { at: at(0, 0.04, -0.135) });
  const shroud = wrap([{ at: 0.15, w: 0.041, d: 0.042, z: 0.056, n: 3.6 }, { at: 0.3, w: 0.038, d: 0.038, z: 0.056, n: 3.6 }, { at: 0.39, w: 0.03, d: 0.03, z: 0.056, n: 3.2 }], 'z');
  b.add('rifle', solid(shroud, 0.15, 0.39, 12, 2, 0.006), DARK, origin);
  b.add('rifle', shell(shroud, { u: [-0.2, 0.2], v: [0.165, 0.335], grid: [6, 3], t: 0.014, raise: 0.008, bevel: 0.005 }), BARE, origin);
  b.add('rifle', fuse([0, 1, 2, 3].map((i) => [box(0.09, 0.02, 0.016), { at: [0, 0.05, 0.19 + i * 0.036] }])), GUN, origin);
  b.add('rifle', shell(shroud, { u: [-0.5, 0.5], v: [0.345, 0.372], grid: [12, 1], t: 0.014, raise: 0.006, bevel: 0.004 }), STEEL, origin);
  // Barrel and finned brake
  b.add('rifle', turned([
    [0.022, 0.38], [0.021, 0.47], [0.034, 0.478], [0.037, 0.488], [0.037, 0.5], [0.026, 0.504], [0.026, 0.512], [0.037, 0.516], [0.037, 0.53], [0.026, 0.534],
    [0.035, 0.544], [0.033, MUZZLE_Z], [0.018, MUZZLE_Z], [0.016, 0.52], [0, 0.52],
  ], 9), MECH, { at: at(0, 0.055, 0) });
  b.add('rifle', turned([[0.014, 0.3], [0.014, 0.42], [0.01, 0.43], [0, 0.43]], 7), DARK, { at: at(0, 0.01, 0) });
  // Grips and magazine
  b.add('rifle', hull([[-0.024, 0.02], [0.03, 0.02], [0.052, -0.07], [0.042, -0.092], [-0.002, -0.095], [-0.01, -0.075]], 0.048, { bevel: 0.007 }), MECH, { at: at(0, -0.014, 0.075) });
  b.add('rifle', hull([[-0.008, 0], [0.044, 0], [0.042, -0.016], [-0.008, -0.016]], 0.053, { bevel: 0.004 }), S.hazard, { at: at(0, -0.093, 0.075) });
  b.add('rifle', hull([[-0.03, 0.01], [0.03, 0.01], [0.022, -0.026], [-0.02, -0.026]], 0.048, { bevel: 0.007 }), DARK, { at: at(0, 0.018, 0.215) });
  // Sight rail, scope and round counter
  b.add('rifle', hull([[-0.05, -0.016], [0.05, -0.016], [0.056, 0.018], [0.03, 0.034], [-0.036, 0.034], [-0.052, 0.018]], 0.034, { bevel: 0.006 }), MECH, { at: at(0, 0.12, 0.045) });
  b.add('rifle', cylinder(0.012, 0.012, 0.006, 8, 0).rotateX(HALF_PI), S.lightBlue, { at: at(0, 0.137, 0.102) });
  b.add('rifle', block(0.024, 0.014, 0.006, { bevel: 0.002 }), S.lightBlue, { at: at(0, 0.134, -0.009) });
  // Ejection port on the right with the bolt running behind it, and its handle outside
  b.add('rifle', box(0.01, 0.024, 0.062), UNDERSUIT, { at: at(-0.041, 0.079, 0.03) });
  b.add('bolt', box(0.012, 0.016, 0.036), S.brass, { at: at(-0.0415, 0.079, 0.04) });
  b.add('bolt', rod([GRIP[0] - 0.036, GRIP[1] + 0.09, GRIP[2] + 0.052], [GRIP[0] - 0.066, GRIP[1] + 0.097, GRIP[2] + 0.052], 0.0065, 5), STEEL);
  // Right fist wrapped round the grip
  b.add('rifle', fuse([
    [block(0.034, 0.066, 0.062, { bevel: 0.01 }), { at: [-0.03, -0.018, -0.014] }],
    ...[0, 1, 2, 3].map((i) => [box(0.062, 0.0145, 0.02), { at: [-0.008, 0.008 - i * 0.0165, 0.022] }] as const),
    [block(0.07, 0.04, 0.034, { bevel: 0.009 }), { at: [-0.012, -0.012, -0.038] }],
  ]), DARK, origin);
}

function buildLegs(b: ModelBuilder): void {
  const thigh = wrap([
    { at: 0.26, w: 0.052, d: 0.054, x: 0.165, z: 0.026, n: 2.6 }, { at: 0.31, w: 0.068, d: 0.072, x: 0.15, z: 0.02, n: 2.7 },
    { at: 0.37, w: 0.072, d: 0.078, x: 0.13, z: 0.008, n: 2.7 }, { at: 0.43, w: 0.056, d: 0.062, x: 0.112, z: 0, n: 2.4 },
  ]);
  // Shin and boot are modelled straight, then turned out a little
  const shin = wrap([
    { at: 0.08, w: 0.058, d: 0.062, z: -0.006, n: 2.6 }, { at: 0.115, w: 0.078, d: 0.084, z: -0.01, n: 2.9 }, { at: 0.17, w: 0.087, d: 0.098, z: -0.014, n: 3 },
    { at: 0.22, w: 0.077, d: 0.083, z: -0.002, n: 2.9 }, { at: 0.26, w: 0.057, d: 0.058, z: 0.014, n: 2.6 },
  ]);
  const boot = wrap([
    { at: -0.115, w: 0.056, d: 0.036, z: 0.05, n: 3.2 }, { at: -0.07, w: 0.076, d: 0.05, z: 0.062, n: 3.2 }, { at: 0.0, w: 0.082, d: 0.06, z: 0.07, n: 3 },
    { at: 0.07, w: 0.088, d: 0.048, z: 0.06, n: 3 }, { at: 0.13, w: 0.088, d: 0.036, z: 0.048, n: 3 }, { at: 0.185, w: 0.07, d: 0.024, z: 0.036, n: 3 },
  ], 'z');
  const sole = wrap([
    { at: -0.125, w: 0.062, d: 0.013, z: 0.014, n: 4 }, { at: -0.05, w: 0.086, d: 0.013, z: 0.014, n: 4 },
    { at: 0.11, w: 0.094, d: 0.013, z: 0.014, n: 4 }, { at: 0.195, w: 0.074, d: 0.013, z: 0.014, n: 4 },
  ], 'z');
  const knee = globe(0.058, 0.06, 0.058, 2.6);
  const lug = box(0.03, 0.018, 0.026);
  const pieces: ReadonlyArray<readonly ['thigh' | 'shin' | 'foot', ReturnType<typeof shell>, Parameters<ModelBuilder['add']>[2]]> = [
    ['thigh', solid(thigh, 0.26, 0.43, 8, 2, 0.01), UNDERSUIT],
    ['thigh', shell(thigh, { u: [-0.15, 0.17], v: [0.292, 0.402], grid: [6, 3], t: 0.02, raise: 0.013, round: 0.25 }), BARE],
    ['thigh', shell(thigh, { u: [0.19, 0.36], v: [0.3, 0.4], grid: [3, 3], t: 0.02, raise: 0.013, round: 0.2 }), S.armorDark],
    ['thigh', shell(thigh, { u: [-0.07, 0.1], v: [0.345, 0.375], grid: [2, 1], t: 0.01, raise: 0.018, bevel: 0 }), MECH],
    ['shin', solid(shin, 0.08, 0.26, 10, 3, 0.01), DARK],
    ['shin', shell(shin, { u: [-0.165, 0.165], v: [0.092, 0.236], grid: [5, 5], t: 0.026, raise: 0.017, bevel: 0.009, round: 0.15, warp: (s, t) => [s * (0.88 + 0.12 * t), t] }), S.armor],
    ['shin', shell(shin, { u: [-0.035, 0.035], v: [0.105, 0.2], grid: [1, 3], t: 0.014, raise: 0.025, bevel: 0.005 }), BARE],
    ['shin', shell(shin, { u: [0.195, 0.345], v: [0.105, 0.222], grid: [3, 3], t: 0.02, raise: 0.013, round: 0.2 }), S.armorDark],
    ['shin', shell(shin, { u: [-0.345, -0.195], v: [0.105, 0.222], grid: [2, 3], t: 0.018, raise: 0.01, round: 0.2 }), MECH],
    ['shin', shell(shin, { u: [0.385, 0.615], v: [0.11, 0.215], grid: [4, 2], t: 0.02, raise: 0.012, round: 0.2 }), BARE],
    ['shin', fuse([...[0, 1, 2].map((i) => [box(0.05, 0.007, 0.02), { at: [0, 0.143 + i * 0.022, -0.1215] as Vec3, rot: [-0.5, 0, 0] as Vec3 }] as const)]), DARK],
    ['shin', rivets(shin, [[0.13, 0.115], [-0.13, 0.115], [0.27, 0.205]], 0.0075, 0.017), STEEL],
    ['foot', solid(boot, -0.115, 0.185, 8, 3, 0.008), UNDERSUIT],
    ['foot', fuse([
      [solid(sole, -0.125, 0.195, 10, 3, 0.005)],
      ...[-0.075, 0.0, 0.095].flatMap((z) => [-1, 1].map((x) => [lug, { at: [0.077 * x, 0.012, z] as Vec3 }] as const)),
    ]), S.rubber],
    ['foot', shell(boot, { u: [-0.27, 0.27], v: [0.104, 0.186], grid: [8, 2], t: 0.02, raise: 0.013, bevel: 0.007 }), RIM],
    ['foot', shell(boot, { u: [-0.255, 0.255], v: [0.05, 0.096], grid: [6, 1], t: 0.02, raise: 0.013, bevel: 0.006 }), MECH],
    ['foot', shell(boot, { u: [-0.24, 0.24], v: [0.014, 0.046], grid: [6, 1], t: 0.018, raise: 0.008, bevel: 0 }), DARK],
    ['foot', shell(boot, { u: [0.13, 0.3], v: [-0.1, 0.02], grid: [2, 2], t: 0.018, raise: 0.012, bevel: 0.006 }), BARE],
    ['foot', shell(boot, { u: [-0.3, -0.13], v: [-0.1, 0.02], grid: [2, 2], t: 0.018, raise: 0.01, bevel: 0.006 }), MECH],
    ['foot', fuse([[block(0.09, 0.05, 0.03, { bevel: 0.009, taper: [0.85, 0.9] }), { at: [0, 0.052, -0.118] }]]), MECH],
  ];
  const kneecap = shell(knee, { u: [-0.21, 0.21], v: [-0.75, 0.85], grid: [5, 4], t: 0.02, raise: 0.012, bevel: 0.007, round: 0.3 });
  const kneeRidge = shell(knee, { u: [-0.08, 0.08], v: [-0.45, 0.6], grid: [2, 4], t: 0.012, raise: 0.019, bevel: 0.005, round: 0.2 });
  const hinge = fuse([[cylinder(0.044, 0.044, 0.135, 10, 0.007)], [cylinder(0.026, 0.026, 0.15, 8, 0)]]);
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const scale: Vec3 = [side, 1, 1];
    for (const [part, geometry, surface] of pieces) {
      b.add(`${part}${n}`, geometry, surface, part === 'thigh' ? { scale } : { at: [ANKLE_X * side, 0, 0], rot: [0, 0.16 * side, 0], scale });
    }
    b.add(`shin${n}`, hinge, DARK, { at: [KNEE_X * side, 0.262, 0.018], rot: [0, 0, HALF_PI] });
    b.add(`shin${n}`, kneecap, BARE, { at: [KNEE_X * side, 0.268, 0.034] });
    b.add(`shin${n}`, kneeRidge, DARK, { at: [KNEE_X * side, 0.268, 0.034] });
  }
}
