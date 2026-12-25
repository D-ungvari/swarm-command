import { clamp01, coil, footAhead, kick, lerp, recoil, smooth, TAU, type AnimState, type Animator, type PartPose, type Poses, type Vec3 } from '../../kit';
import { carry } from './footwork';

/** Joints and movement of the transforming fighter; the shapes are in viking.ts. */

const HALF_PI = Math.PI / 2;

/** Leg joints in the flight pose as [y, z]; the leg is folded out behind the hip there. */
export const HIP = [-0.05, -0.1] as const;
export const LEG_X = 0.19;
export const KNEE_Z = -0.39;
export const ANKLE_Z = -0.7;
const THIGH = HIP[1] - KNEE_Z;
const SHIN = KNEE_Z - ANKLE_Z;
/** Joints that carry the weapons, the nose of the missile that is fired next, and the mouth of a gatling. */
const WING_JOINT: Vec3 = [0.17, 0.08, -0.12];
const ARM_JOINT: Vec3 = [0.2, 0, 0.05];
/** Middle of a launcher, which turns on the wing. */
export const BOX: Vec3 = [0.44, 0.158, 0.02];
export const GUN_JOINT: Vec3 = [0.31, -0.05, 0.05];
export const MOUTH: Vec3 = [0.49, 0.156, 0.255];
export const MUZZLE: Vec3 = [0.36, -0.075, 0.6];
/** Size of the gatlings under the wings and in the hands of the walker. */
const STOWED = 0.5;
const DRAWN = 1.42;
/** Folded wings: swept back along the body, raised a little, the tips tucked under. */
const SWEEP = 1.22;
const RAISE = 0.1;
const HANG = -2.35;
/** Height of the ankle over the sole, and from the ankle forward to the edge the foot rolls over. */
export const SOLE = 0.128;
const BALL = 0.2;
/** The legs unfold a little larger than they are stowed, to carry the walker. */
const LEG_SCALE = 1.2;
const WIDEN = 0.05;
const FOOT_X = LEG_X + WIDEN;
/** How far the body rises over the origin when it stands on its legs. */
const STAND = (SOLE + (THIGH + SHIN) * 0.9) * LEG_SCALE - HIP[0];

/** Tiles covered by one left and one right step, and the share of it each foot stands still. */
const CYCLE = 1.5;
const STANCE = 0.4;
/** Tiles of ground the game counts for one radian of turning on the spot. */
const BODY = 0.39;
/** Hull height above the ground of a fighter that has crashed. */
const CRASH = -2.36;

const fraction = (v: number): number => v - Math.floor(v);
const wave = (v: number): number => Math.cos(v * TAU);
const limit = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
/** 0..1..0 after each footfall: the drop is quick, getting up again takes its time. */
const thud = (q: number): number => { const t = fraction(q); return t < 0.2 ? smooth(t / 0.2) : 1 - smooth((t - 0.2) / 0.62); };
/** 1 between two marks of a cycle, eased at both ends. */
const during = (f: number, from: number, to: number, ease: number): number => smooth((f - from) / ease) * smooth((to - f) / ease);

/**
 * What a unit was doing a moment ago: it takes that to nose down when speeding up, flare when stopping and let barrels run down.
 * One slot per seed. A gap in time, or a step back as in stills, starts it afresh from the present state.
 */
const FIELDS = 8;
const memory = new Float64Array(128 * FIELDS);
const enum M { Time, Move, Turn, Alt, Spin, Angle, Sink, SinkSpeed }

function recall(s: AnimState): number {
  const o = (Math.round(s.seed * 97) & 127) * FIELDS;
  const dt = s.time - memory[o + M.Time];
  if (dt === 0) return o;
  const firing = s.combat > 0.3 && s.alt > 0.6 && s.death === 0 ? 1 : 0;
  memory[o + M.Time] = s.time;
  if (dt < 0 || dt > 0.25) {
    memory[o + M.Move] = s.move;
    memory[o + M.Turn] = s.turn;
    memory[o + M.Alt] = s.alt;
    memory[o + M.Spin] = firing;
    memory[o + M.Angle] = 0;
    memory[o + M.Sink] = memory[o + M.SinkSpeed] = 0;
    return o;
  }
  memory[o + M.Move] += (s.move - memory[o + M.Move]) * (1 - Math.exp(-dt * 3));
  memory[o + M.Turn] += (s.turn - memory[o + M.Turn]) * (1 - Math.exp(-dt * 6));
  // Touching down compresses the legs like a spring
  if (s.alt > 0.97 && memory[o + M.Alt] <= 0.97) memory[o + M.SinkSpeed] = 2.4;
  memory[o + M.Alt] = s.alt;
  const step = dt / 6;
  for (let i = 0; i < 6; i++) {
    memory[o + M.SinkSpeed] -= (memory[o + M.Sink] * 90 + memory[o + M.SinkSpeed] * 11) * step;
    memory[o + M.Sink] += memory[o + M.SinkSpeed] * step;
  }
  memory[o + M.Spin] += (firing - memory[o + M.Spin]) * (1 - Math.exp(-dt * (firing ? 16 : 1.8)));
  memory[o + M.Angle] = (memory[o + M.Angle] + memory[o + M.Spin] * dt * 26) % TAU;
  return o;
}

export const animateViking: Animator = (p, s) => {
  const o = recall(s);
  const alt = s.alt;
  // Overlapping stages: legs drop, wings fold, guns come out, the nose tucks last. Taking off runs them backwards
  const legs = smooth(alt / 0.6);
  const fold = smooth((alt - 0.2) / 0.5);
  const reach = smooth((alt - 0.4) / 0.45);
  const tuck = smooth((alt - 0.62) / 0.38);
  const landed = alt > 0.5;
  const alive = s.death > 0 ? 0 : 1;
  const calm = (1 - smooth(s.move * 2)) * (1 - s.combat) * alive;

  stow(p, fold, reach, tuck);
  if (alt < 1) flight(p, s, o, 1 - legs, calm);
  if (alt > 0) stand(p, s, o, legs, fold, reach, calm);

  // --- Barrels run up before the first shot and down after the last; at ease they click round by one now and then
  const t = s.time + s.seed * 40;
  const click = calm * Math.floor(t / 6.5) + (calm > 0 ? smooth((fraction(t / 6.5) - 0.93) / 0.05) : 0);
  p.spinL.rz = memory[o + M.Angle] + click * (TAU / 6);
  p.spinR.rz = -p.spinL.rz;

  aimMuzzle(p.launchL, landed ? p.gunL : p.wingL, landed ? p.armL : null, 1);
  aimMuzzle(p.launchR, landed ? p.gunR : p.wingR, landed ? p.armR : null, -1);

  if (s.death > 0) {
    if (landed) collapse(p, s.death);
    else crash(p, s.death, s.seed);
  }
};

const point = new Float64Array(3);
const left3 = (v: Vec3, side: number): Vec3 => [v[0] * side, v[1], v[2]];
const MUZZLES = [left3(MUZZLE, 1), left3(MUZZLE, -1)];
const GUN_JOINTS = [left3(GUN_JOINT, 1), left3(GUN_JOINT, -1)];
const ARM_JOINTS = [left3(ARM_JOINT, 1), left3(ARM_JOINT, -1)];
const WING_JOINTS = [left3(WING_JOINT, 1), left3(WING_JOINT, -1)];

/** Shots leave from the launcher on the wing in the air and from the barrels on the ground: puts the empty launch part there. */
function aimMuzzle(launch: PartPose, holder: PartPose, arm: PartPose | null, side: 1 | -1): void {
  const i = side > 0 ? 0 : 1;
  const rest = MUZZLES[i];
  if (arm) {
    const joint = GUN_JOINTS[i];
    for (let k = 0; k < 3; k++) point[k] = joint[k] + (rest[k] - joint[k]) * holder.sx;
    carry(point, holder, joint);
    carry(point, arm, ARM_JOINTS[i]);
  } else {
    point[0] = MOUTH[0] * side; point[1] = MOUTH[1]; point[2] = MOUTH[2];
    carry(point, holder, WING_JOINTS[i]);
  }
  launch.x = point[0] - rest[0];
  launch.y = point[1] - rest[1];
  launch.z = point[2] - rest[2];
}

/** Where the folding parts belong at this stage of the change, before anything moves them. */
function stow(p: Poses, fold: number, reach: number, tuck: number): void {
  p.nose.rx = tuck * 1.5;
  p.nose.y = p.nose.z = tuck * -0.02;
  p.tip.rx = tuck * 1.25;
  p.wingL.ry = SWEEP * fold; p.wingR.ry = -SWEEP * fold;
  p.wingL.rz = RAISE * fold; p.wingR.rz = -RAISE * fold;
  p.boxL.ry = -SWEEP * fold; p.boxR.ry = SWEEP * fold;
  p.outerL.rz = HANG * fold; p.outerR.rz = -HANG * fold;
  p.armL.x = 0.05 * reach; p.armR.x = -0.05 * reach;
  p.armL.rz = -0.2 * reach; p.armR.rz = 0.2 * reach;
  p.gunL.rz = 0.2 * reach; p.gunR.rz = -0.2 * reach;
  p.gunL.ry = -0.05 * reach; p.gunR.ry = 0.05 * reach;
  p.gunL.z = p.gunR.z = lerp(-0.2, 0.09, reach);
  p.gunL.sx = p.gunL.sy = p.gunL.sz = p.gunR.sx = p.gunR.sy = p.gunR.sz = lerp(STOWED, DRAWN, reach);
}

/** The outer missile leaves with the shot; the next one comes up through the tube. */
function reload(shot: PartPose, since: number): void {
  if (since < 0 || since > 1.05) return;
  if (since < 0.45) shot.sx = shot.sy = shot.sz = 0.0001;
  shot.z = -0.2 * (1 - smooth((since - 0.45) / 0.55));
}

/** The fighter hangs on its swivelling nozzles, lies on them to go fast, and opens the petals around them to brake. */
function flight(p: Poses, s: AnimState, o: number, air: number, calm: number): void {
  const t = s.time + s.seed * 40;
  const speed = memory[o + M.Move];
  const surge = s.move - speed;
  const push = Math.max(0, surge);
  const brake = Math.max(0, -surge);
  const settling = s.alt > 0 ? Math.sin(s.alt * Math.PI) : 0;
  const hover = 1 - smooth(s.move * 1.2);
  const bank = limit(memory[o + M.Turn], 4);

  // --- Missiles: the launchers kick the frame back and it rings for a moment
  const draw = coil(s, 0.2);
  const slam = recoil(s, 0.55);
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  if (s.contactAt > 0) {
    reload(p.shotL, since);
    reload(p.shotR, since - 0.1);
  }
  const ring = since > 0 && since < 0.7 ? Math.sin(since * 26) * (1 - since / 0.7) ** 2 : 0;

  // --- Never quite still: drifts, and one nozzle after the other pushes it back
  const drift = Math.sin(t * 1.1) + 0.5 * Math.sin(t * 2.3 + 1);
  const catching = Math.cos(t * 1.1) + 0.5 * Math.cos(t * 2.3 + 1);
  const beat = t / 9;
  const f = fraction(beat);
  const look = during(f, 0.5, 0.82, 0.08) * calm * (Math.floor(beat) % 2 === 0 ? 1 : -1);

  const { frame, body } = p;
  frame.x = 0.022 * drift * hover * air;
  frame.y += (Math.sin(t * 1.5) * 0.032 * hover + 0.05 * brake - 0.02 * push) * air;
  frame.z = (0.05 * draw - 0.17 * slam) * air;
  frame.rz = (limit(-bank * 0.21, 0.62) - 0.05 * drift * hover - 0.05 * look) * air;
  frame.rx = (0.1 * s.move + 0.34 * push - 0.46 * brake + 0.02 * Math.sin(t * 1.2) * hover + 0.07 * draw - 0.2 * slam + 0.045 * ring) * air - 0.2 * settling;
  frame.ry = (0.2 * look + 0.02 * catching * hover) * air;
  body.rx = -0.03 * ring * air;
  p.nose.ry = (0.07 * look - bank * 0.012) * air;

  for (let side = 0; side < 2; side++) {
    const left = side === 0;
    const sign = left ? 1 : -1;
    const flex = 0.016 * Math.sin(t * 1.5 - 0.7) - 0.05 * s.move * push + 0.09 * brake + 0.07 * ring + 0.05 * slam + sign * bank * 0.012;
    (left ? p.wingL : p.wingR).rz += sign * flex * 0.5 * air;
    (left ? p.outerL : p.outerR).rz += sign * flex * air;

    // Nozzles swing down to carry the ship and further forward to stop it
    const trim = sign * 0.09 * drift * hover;
    const nozzle = 0.5 * (1 - smooth(speed * 1.1)) + 0.45 * brake - 0.1 * push;
    (left ? p.thighL : p.thighR).rx = -(0.5 * nozzle + 0.4 * trim) * air;
    (left ? p.shinL : p.shinR).rx = -(0.62 * nozzle + trim) * air;
    const petals = 0.14 * hover * (1 + sign * catching * 0.4) + 0.95 * brake + 0.12 * slam + Math.max(0, sign * bank) * 0.09;
    (left ? p.toeL : p.toeR).rx = petals * air;
    (left ? p.heelL : p.heelR).rx = -petals * 0.8 * air;

    const gun = left ? p.gunL : p.gunR;
    gun.rx = (0.04 * ring - 0.07 * during(f, 0.42, 0.49, 0.03) * calm) * air;

    // Flames answer every correction
    const flame = left ? p.fireL : p.fireR;
    const flicker = 1 + Math.sin(s.time * 47 + side * 3) * 0.09 + Math.sin(s.time * 31 + side * 6) * 0.07;
    const shut = 1 - smooth((s.alt - 0.62) / 0.33);
    const thrust = 0.68 + 0.42 * s.move + 0.8 * push + 0.35 * brake + 0.16 * sign * drift * hover + 0.4 * slam + 0.7 * settling;
    flame.sz = Math.max(0.02, thrust * flicker) * shut;
    flame.sx = flame.sy = (0.72 + 0.28 * Math.min(1.4, thrust)) * shut;
  }
}

/** The walker: a heavy march over planted feet; everything above the hips arrives later and later. */
function stand(p: Poses, s: AnimState, o: number, legs: number, fold: number, reach: number, calm: number): void {
  if (s.alt >= 1) hideFlames(p);
  const t = s.time + s.seed * 40;
  const alive = s.death > 0 ? 0 : 1;
  const walk = smooth(s.move * 2.2) * alive;
  const breath = Math.sin(t * 1.4) * (1 - walk) * alive;
  const cycle = s.stride / CYCLE + s.seed;
  const step = cycle * 2;
  const thudHips = thud(step) * walk;
  const thudBody = thud(step - 0.08) * walk;
  const thudLate = thud(step - 0.2) * walk;
  const sway = wave(cycle - 0.2) * walk;
  const swayLate = wave(cycle - 0.3) * walk;
  const swing = wave(cycle) * walk;
  const swingLate = wave(cycle - 0.09) * walk;
  const pivot = (1 - walk) * limit(s.turn / 1.5, 1) * alive;
  const bank = limit(s.turn * 0.3, 1);

  // --- Firing: each shot slams the left gun, then the right, and the arms shake until it is spent
  const spin = memory[o + M.Spin] * alive;
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const slamL = recoil(s, 0.3) * alive;
  const slamR = since > 0.1 ? kick(since - 0.1, 0.3) * alive : 0;
  const both = (slamL + slamR) * 0.5;
  const shake = Math.sin(t * 83) * (0.25 * spin + slamL + slamR) * 0.5;
  const draw = coil(s, 0.16);
  const brace = s.combat * (1 - walk);

  // --- At ease: shifts its weight, looks from side to side, lifts one gun to check it, shakes out its wings
  const beat = t / 12;
  const turnOf = Math.floor(beat) % 2 === 0 ? 1 : -1;
  const f = fraction(beat);
  const look = (during(f, 0.06, 0.2, 0.04) - during(f, 0.2, 0.36, 0.05)) * calm;
  const check = during(f, 0.46, 0.66, 0.05) * calm;
  const shrug = during(f, 0.76, 0.9, 0.05) * calm;
  const flutter = shrug * Math.sin(f * 12 * 17);
  const lean = Math.sin(t * 0.52) * calm;

  const { frame, body } = p;
  const drop = 0.012 + breath * 0.004 + walk * 0.035 + 0.05 * thudHips + 0.035 * brace + 0.016 * both + 0.03 * Math.abs(pivot) + memory[o + M.Sink];
  frame.x += (0.028 * sway + 0.03 * lean) * legs;
  frame.y += (STAND - drop) * legs;
  frame.z += (0.015 * draw - 0.035 * both) * legs;
  frame.ry += -0.12 * swing * legs;

  // No two of a group stand alike
  const stance = (s.seed - 0.5) * 0.16 * (1 - walk) * (1 - Math.abs(pivot));
  const stagger = 0.07 * brace + stance;
  leg(p, 1, s, cycle, walk, stagger, pivot, legs);
  leg(p, -1, s, cycle + 0.5, walk, -stagger, pivot, legs);

  body.ry = (limit(s.aim, 1) * s.combat - frame.ry + 0.13 * swingLate + 0.34 * look + turnOf * 0.12 * check + 0.13 * (slamL - slamR)) * legs;
  body.rx = (-0.07 + 0.15 * walk + 0.055 * thudBody + 0.015 * breath + 0.05 * brace + 0.03 * draw - 0.07 * both + 0.004 * shake + 0.9 * memory[o + M.Sink]) * legs;
  body.rz = (0.06 * swayLate + 0.05 * (slamL - slamR) - 0.05 * lean - bank * 0.05 * walk) * legs;
  body.y = -0.012 * thudBody * legs;
  p.nose.rx += (0.05 * thudLate + 0.02 * breath) * reach;

  for (let side = 0; side < 2; side++) {
    const left = side === 0;
    const sign = left ? 1 : -1;
    const slam = left ? slamL : slamR;
    const mine = turnOf === sign ? check : 0;
    const buzz = shake * (left ? 1 : -1);
    const arm = left ? p.armL : p.armR;
    const gun = left ? p.gunL : p.gunR;
    const swung = sign * swingLate * (1 - s.combat);
    arm.rx = (0.2 * swung + 0.05 * thudLate - 0.03 * slam) * reach;
    arm.rz += sign * (-0.05 * thudLate + 0.06 * slam + 0.1 * mine) * reach;
    arm.y = (-0.012 * thudLate + 0.012 * breath) * reach;
    arm.z = (0.02 * draw - 0.05 * slam) * reach;
    gun.z += (-0.11 * slam - 0.012 * Math.abs(buzz)) * reach;
    gun.rx = lerp(gun.rx, -body.rx - arm.rx + (1 - s.combat) * (0.2 + 0.025 * breath + 0.06 * thudLate) - 0.62 * mine - 0.14 * slam + 0.025 * buzz, reach);
    gun.ry += (sign * -0.22 * mine + 0.014 * buzz) * reach;

    // Folded wings and the boxes on them ride along and lag behind
    const wing = left ? p.wingL : p.wingR;
    const outer = left ? p.outerL : p.outerR;
    wing.rz += sign * (-0.05 * thudLate + 0.015 * breath + 0.02 * both + 0.16 * shrug + 0.05 * flutter) * fold;
    outer.rz += sign * (0.12 * thudLate + 0.5 * shrug + 0.1 * flutter + 0.02 * shake) * fold;
  }
}

function hideFlames(p: Poses): void {
  p.fireL.sx = p.fireL.sy = p.fireL.sz = p.fireR.sx = p.fireR.sy = p.fireR.sz = 0.0001;
}

/** One leg: flat while planted, rolls over its claws, swings through low and lands level. */
function leg(p: Poses, side: 1 | -1, s: AnimState, cycle: number, walk: number, stagger: number, pivot: number, legs: number): void {
  const { frame } = p;
  const u = fraction(cycle);
  const march = Math.max(walk, Math.abs(pivot) * 0.55);
  const travel = footAhead(cycle * CYCLE, CYCLE, 0, STANCE);
  // Turning on the spot, a planted foot stays put while the machine comes round over it
  const yaw = (pivot * travel) / BODY;
  let ahead = travel * walk + stagger - side * FOOT_X * Math.sin(yaw);
  let up = 0;
  let roll: number;
  if (u < STANCE) roll = 0.42 * smooth((u / STANCE - 0.5) / 0.5);
  else {
    const v = (u - STANCE) / (1 - STANCE);
    up = (1 - (2 * v - 1) ** 6) * 0.1 * march;
    roll = 0.42 * (1 - smooth(v / 0.65)) - 0.2 * Math.sin(clamp01((v - 0.5) * 2) * Math.PI);
  }
  roll *= march;
  // The claws stay where they are while the heel comes up
  const h = SOLE * LEG_SCALE;
  if (roll > 0) {
    const ball = BALL * LEG_SCALE;
    ahead += h * Math.sin(roll) + ball * (1 - Math.cos(roll));
    up += ball * Math.sin(roll) - h * (1 - Math.cos(roll));
  } else up -= 0.2 * Math.sin(roll);

  // Two bones from the hip to the ankle, knee ahead of the line between them. Angles count from straight down
  const size = lerp(1, LEG_SCALE, legs);
  const hipZ = frame.z + side * -FOOT_X * Math.sin(frame.ry) - (1 - Math.cos(frame.ry)) * HIP[1];
  const dy = (frame.y + HIP[0] - h - up) / size;
  const dz = (ahead - hipZ) / size;
  const d = Math.max(Math.abs(THIGH - SHIN) + 0.02, Math.min(Math.hypot(dy, dz), (THIGH + SHIN) * 0.998));
  const line = Math.atan2(dz, Math.max(0.01, dy));
  const hip = line + Math.acos(limit((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), 1));
  const knee = Math.PI - Math.acos(limit((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), 1));

  const left = side > 0;
  const thigh = left ? p.thighL : p.thighR;
  const shin = left ? p.shinL : p.shinR;
  const toe = left ? p.toeL : p.toeR;
  const heel = left ? p.heelL : p.heelR;
  thigh.rx = lerp(thigh.rx, -(HALF_PI + hip), legs);
  thigh.ry = (yaw - frame.ry) * legs;
  thigh.x = (side * WIDEN - frame.x) * legs;
  thigh.sx = thigh.sy = thigh.sz = size;
  shin.rx = lerp(shin.rx, knee, legs);
  const flat = HALF_PI + hip - knee;
  toe.rx = lerp(toe.rx, flat + roll, legs);
  // The rear claw swings right round from the top of the nacelle and trails a little when the foot is up
  heel.rx = lerp(heel.rx, flat + roll * 0.8 - Math.PI, legs);
}

/** One engine quits: it rolls over the dead side, spirals down and ploughs in on its nose. */
function crash(p: Poses, death: number, seed: number): void {
  const side = seed > 0.5 ? 1 : -1;
  const down = Math.min(1, death / 0.74);
  const hit = smooth((death - 0.74) / 0.12);
  const settle = Math.sin(clamp01((death - 0.74) / 0.26) * Math.PI) * 0.05;
  const { frame } = p;
  frame.x = side * 0.25 * down;
  frame.y = CRASH * down * down * (0.55 + 0.45 * down) + settle;
  frame.z = 0.35 * down;
  frame.rx = lerp(-0.12 + 0.95 * down * down, 0.2, hit);
  frame.rz = side * lerp(1.5 * smooth(down * 1.15), 0.42, hit);
  frame.ry = -side * (1.1 * down * down + 0.12 * hit);
  const dead = side > 0 ? p.fireL : p.fireR;
  const live = side > 0 ? p.fireR : p.fireL;
  dead.sx = dead.sy = dead.sz = 0.0001;
  live.sx = live.sy = 1 - hit;
  live.sz = (1.5 + Math.sin(death * 90) * 0.4) * (1 - hit) + 0.0001;
  // The dead side's petals hang loose, its wing folds up on impact
  const loose = Math.min(1, death * 5);
  (side > 0 ? p.toeL : p.toeR).rx = 0.7 * loose;
  (side > 0 ? p.heelL : p.heelR).rx = -0.5 * loose;
  p.outerL.rz = 0.25 * down + (side > 0 ? 0.3 : 0.15) * hit; p.outerR.rz = -0.25 * down - (side > 0 ? 0.15 : 0.9) * hit;
  p.thighL.rx = p.thighR.rx = -0.1 * down;
  p.nose.rx = -0.32 * hit;
  p.nose.ry = side * 0.55 * hit;
  // The wing it lands on is torn off at the root
  const torn = side > 0 ? p.wingR : p.wingL;
  torn.x = -side * 0.2 * hit;
  torn.ry = -side * 0.7 * hit;
  torn.rz = -side * 0.35 * hit;
  frame.sy = 1 - 0.15 * hit;
  p.gunL.rx = 0.12 * hit; p.gunR.rx = -0.2 * hit;
}

/** The knees give way at once, the hull drops between its own legs and slides onto its chest, the wings come down last. */
function collapse(p: Poses, death: number): void {
  const buckle = smooth(death / 0.1);
  const t = clamp01((death - 0.05) / 0.42);
  const fall = t * t;
  const jolt = Math.sin(clamp01((death - 0.47) / 0.2) * Math.PI) * 0.03;
  const spread = smooth((death - 0.3) / 0.4);
  const { frame, body } = p;
  frame.x = 0.08 * fall;
  frame.y = lerp(STAND - 0.13 * buckle, 0.13, fall) + jolt;
  frame.z = 0.06 * fall;
  frame.ry = 0.12 * fall;
  frame.rz = 0.1 * fall;
  leg(p, 1, DEAD, 0.2, 0, 0.1 * buckle + 0.42 * fall, 0, 1);
  leg(p, -1, DEAD, 0.2, 0, -0.1 * buckle - 0.42 * fall, 0, 1);
  body.rx = -0.07 + 0.22 * buckle * (1 - fall) + 0.14 * fall;
  body.rz = 0.1 * fall;
  body.ry = 0.2 * fall;
  p.nose.rx = 1.5 * (1 - 0.9 * fall);
  p.tip.rx = 1.25 * (1 - 0.9 * fall);
  p.armL.rz = -0.2 + 0.1 * fall; p.armR.rz = 0.2 - 0.25 * fall;
  p.gunL.rx = 0.25 * buckle * (1 - fall) - 0.1 * fall; p.gunR.rx = 0.25 * buckle * (1 - fall) + 0.05 * fall;
  p.gunL.ry = -0.05 + 0.35 * fall; p.gunR.ry = 0.05 - 0.6 * fall;
  p.wingL.ry = SWEEP - 0.35 * spread; p.wingR.ry = -SWEEP + 0.1 * spread;
  p.wingL.rz = RAISE - 0.3 * spread + jolt; p.wingR.rz = -RAISE + 0.12 * spread - jolt;
  p.outerL.rz = HANG * (1 - 0.9 * spread); p.outerR.rz = -HANG * (1 - 0.6 * spread);
}
const DEAD = { death: 1 } as AnimState;
