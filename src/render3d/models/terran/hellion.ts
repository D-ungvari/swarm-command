import {
  block, clamp01, coil, cylinder, footAhead, footLift, horn, lerp, ModelBuilder, recoil, S, smooth, sphere, tint, type Model, type PartPose, type Poses, type Vec3,
} from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hull, legSolver, louvres, MECH, PALE, rod, stage, turned, type LegSolver } from './parts';
import { bump, Ride } from './ride';
import { archRing, coilSpring, framework, guard, loft, lug, mudTyre, rim } from './wheels';

const PILOT = tint(S.bile, 0xff8a30, { glow: 2.4 });
const BURNER = tint(S.thruster, 0xff8a34, { glow: 1.5 });
const CANOPY = tint(S.visor, 0xc46a18, { glow: 0.28, metal: 0.3, rough: 0.07 });
const PANE = tint(S.visor, 0x6b3410, { glow: 0.12, metal: 0.4, rough: 0.07 });
const SCORCHED = tint(S.steel, 0x4a4650, { metal: 0.8, rough: 0.4 });
const HEAT = tint(S.steel, 0x5a6fa8, { metal: 0.9, rough: 0.3 });

const FRONT_R = 0.165;
const REAR_R = 0.205;
const FRONT_X = 0.305;
const FRONT_Z = 0.44;
const REAR_X = 0.385;
const REAR_Z = -0.33;

// The walker's limbs only exist in mech form. They are modelled standing upright, this far above the car,
// and are shrunk to nothing inside the chassis while it drives.
const LEG_UP = 0.8;
const LEG_Z = 0.18;
const ARM_UP = 0.4;
const ARM_Z = 0.2;
const HIP_Y = 0.46;
const SHOULDER: Vec3 = [0.29, 0.92, 0];
const ELBOW: Vec3 = [0.36, 0.68, -0.05];
/** Knee as [y, z], hip above z = 0. */
const KNEE = [0.29, 0.13] as const;
const GUN_Y = 0.545;
const WHEELBASE = FRONT_Z - REAR_Z;
/** Ground covered by two steps of the walker, and the share of it each foot stays down. */
const CYCLE = 1.12;
const STANCE = 0.4;

/**
 * Raider buggy: long nose between leading front wheels, glazed spine canopy, engine and flame turret at the
 * back. As a walker the chassis stands on its nose, so the canopy becomes the face, the rear wheels fold
 * behind the shoulders, the front wheels ride on the calves and two flamer arms unfold.
 */
export function hellion(): Model {
  const b = new ModelBuilder();
  b.part('root')
    .part('torso', [0, 0.24, 0.1], 'root')
    .part('body', [0, 0.24, 0.1], 'torso')
    .part('burner', [0, 0.35, -0.55], 'body')
    .part('nose', [0, 0.2, 0.3], 'torso')
    .part('mount', [0, 0.46, -0.27], 'root')
    .part('turret', [0, 0.46, -0.27], 'mount')
    .part('pilot', [0, GUN_Y, 0.255], 'turret')
    .part('muzzle', [0, GUN_Y, 0.33], 'mount')
    .part('pelvis', [0, HIP_Y + LEG_UP, LEG_Z], 'root');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`susp${n}`, [0.09 * side, 0.19, 0.2], 'torso')
      .part(`knuckle${n}`, [FRONT_X * side, FRONT_R, FRONT_Z], 'root')
      .part(`wheelF${n}`, [FRONT_X * side, FRONT_R, FRONT_Z], `knuckle${n}`)
      .part(`rear${n}`, [REAR_X * side, REAR_R, REAR_Z], 'torso')
      .part(`wheelR${n}`, [REAR_X * side, REAR_R, REAR_Z], `rear${n}`)
      .part(`thigh${n}`, [0.14 * side, HIP_Y + LEG_UP, LEG_Z], 'pelvis')
      .part(`shin${n}`, [0.17 * side, 0.29 + LEG_UP, 0.13 + LEG_Z], `thigh${n}`)
      .part(`foot${n}`, [0.18 * side, 0.1 + LEG_UP, LEG_Z], `shin${n}`)
      .part(`arm${n}`, [SHOULDER[0] * side, SHOULDER[1] + ARM_UP, SHOULDER[2] + ARM_Z], 'mount')
      .part(`gun${n}`, [ELBOW[0] * side, ELBOW[1] + ARM_UP, ELBOW[2] + ARM_Z], `arm${n}`);
  }

  chassis(b);
  nose(b);
  runningGear(b);
  turret(b);
  legs(b);
  arms(b);

  const leg = {
    L: legSolver('thighL', 'shinL', 'footL', [HIP_Y, 0], KNEE, [0.1, 0]),
    R: legSolver('thighR', 'shinR', 'footR', [HIP_Y, 0], KNEE, [0.1, 0]),
  };
  const ride = new Ride({ squat: 2.9, lean: 0.17, slip: 0.2, frequency: 2.3, damping: 0.3 });

  return b.build({
    height: 0.95, radius: 0.62,
    muzzles: [{ part: 'muzzle', at: [0, GUN_Y, 0.33] }],
    exhausts: [{ part: 'body', at: [0.19, 0.43, -0.66] }, { part: 'body', at: [-0.19, 0.43, -0.66] }],
  }, (p, s) => {
    ride.step(s);
    const mech = clamp01(s.alt);
    const car = 1 - mech;
    // Change of form: crouch, rear up on the nose, unfold the arms, stamp down
    const tip = stage(mech, 0.14, 0.66);
    const grow = Math.max(0.0001, stage(mech, 0.16, 0.5));
    const unfold = Math.max(0.0001, stage(mech, 0.4, 0.74));
    const reach = stage(mech, 0.56, 0.92);
    const crouch = Math.sin(clamp01(mech / 0.2) * Math.PI) * 0.055;
    const heave = Math.sin(clamp01((mech - 0.14) / 0.66) * Math.PI) * 0.06;
    const stamp = Math.sin(clamp01((mech - 0.8) / 0.2) * Math.PI) * 0.055;

    const drive = s.move * car;
    const still = 1 - s.move;
    const ready = s.combat;
    const lean = Math.max(-1, Math.min(1, s.turn * 0.25));

    // The driver blips the throttle while waiting: hull twists on its springs, burners pop
    const beat = s.time / 5.2 + s.seed * 13;
    const u = beat - Math.floor(beat);
    const rev = u < 0.16 ? Math.sin(u / 0.16 * Math.PI) ** 2 * still : u > 0.2 && u < 0.27 ? Math.sin((u - 0.2) / 0.07 * Math.PI) * 0.7 * still : 0;
    const idle = Math.sin(s.time * (31 + rev * 6)) * (0.0016 + 0.0035 * rev);

    // Flame: the lance draws in, spits and is pushed back while the fuel burns
    const draw = coil(s);
    const since = s.sinceAttack - s.contactAt;
    const burn = since >= 0 && since < 0.42 ? 1 - smooth((since - 0.24) / 0.18) : 0;
    const push = recoil(s, 0.6);
    const shudder = burn * Math.sin(s.time * 83) * 0.006;

    // ---- Car: every wheel follows the ground, the hull floats above on its springs
    const d = s.stride + s.seed * 17;
    const bumpFL = bump(d) * drive;
    const bumpFR = bump(d + 5.3) * drive;
    const bumpRL = bump(d - WHEELBASE) * drive;
    const bumpRR = bump(d + 5.3 - WHEELBASE) * drive;
    const front = (bumpFL + bumpFR) * 0.5;
    const rear = (bumpRL + bumpRR) * 0.5;
    const pitch = (ride.pitch - (front - rear) * 0.7 + Math.sin(s.stride * 5.1) * 0.008 * s.move - push * 0.05 * Math.cos(s.aim)) * car - crouch * 0.4;
    const roll = (ride.roll + ((bumpFL + bumpRL) - (bumpFR + bumpRR)) * 0.5 + push * 0.05 * Math.sin(s.aim) + idle * 2.5 + rev * 0.022) * car;
    const float = ((front + rear) * 0.55 + idle * 0.8 + 0.006 * drive) * car - crouch;

    // ---- Walker: a heavy trot. The armour drops onto each planted foot, then is heaved up again
    const walk = s.move * mech;
    const phase = s.stride / CYCLE + s.seed;
    const wave = phase * Math.PI * 2;
    const sink = drop(phase * 2 - 0.04);
    const side = Math.sin(wave - 0.25) * walk;
    const breathe = Math.sin(s.time * 1.7 + s.seed * 6) * mech * still;
    const hand = Math.round((s.time - s.sinceAttack) / s.attackPeriod) % 2 === 0 ? 1 : -1;
    // Hellbat flame: wind up to one side, then sweep the fire across to the other
    const sweep = mech * hand * ready * (-0.42 * draw + (since >= 0 && since < 0.75
      ? since < 0.36 ? lerp(-0.3, 0.5, smooth(since / 0.36)) : 0.5 * (1 - smooth((since - 0.36) / 0.39)) : draw > 0 && since > -s.contactAt ? -0.3 * (1 - draw) : 0));
    const aim = s.aim * ready;
    const twist = Math.max(-1.5, Math.min(1.5, aim)) + sweep;
    const down = -0.03 * mech - (0.012 + 0.05 * sink) * walk + breathe * 0.005 - stamp - 0.022 * draw * mech + 0.01 * still * mech;
    const look = Math.sin(s.time * 0.5 + s.seed * 15);
    const scan = (Math.abs(look) > 0.35 ? look : look * 2 - Math.sign(look) * 0.35) * 0.32 * (1 - ready) * still;

    p.root.ry = ride.slip * car;
    p.torso.rx = HALF_PI * tip + pitch + (0.09 + (0.07 + 0.05 * sink) * walk - 0.1 * draw + 0.05 * burn - 0.09 * push) * tip;
    p.torso.y = 0.31 * tip + heave + float + down;
    p.torso.z = -0.1 * tip - 0.02 * push * mech;
    p.torso.x = -side * 0.022;
    // Standing on its nose, the chassis turns about its own long axis
    p.torso.rz = roll - (twist * 0.75 + scan * 0.3 + Math.cos(wave) * 0.13 * walk) * tip;
    p.torso.ry = side * 0.075 * tip;
    // Upright, the hull is shorter and broader
    p.body.sz = 1 - 0.2 * tip;
    p.body.sx = 1 + 0.24 * tip;
    p.nose.z = -0.25 * stage(mech, 0.1, 0.55);
    p.nose.y = -0.075 * stage(mech, 0, 0.3);
    p.burner.sz = Math.max(0.05, 0.45 + 0.75 * drive + rev * (1.5 - 1.2 * mech) + Math.sin(s.time * 47) * 0.1 + Math.sin(s.time * 31) * 0.07);

    // The turret rides on the hull and nods a little after it
    p.mount.y = 0.605 * tip + heave + float * 0.95 - pitch * 0.36 + down - 0.012 * sink * walk;
    p.mount.z = 0.18 * tip - 0.05 * walk;
    p.mount.x = -roll * 0.2 - side * 0.03;
    p.mount.ry = lerp(aim, twist * 0.75, tip) + scan * (1 - 0.4 * mech) + Math.cos(wave - 0.5) * -0.07 * walk - ride.slip * 0.5 * car * (1 - ready);
    p.mount.rz = roll + side * 0.05;
    p.mount.rx = pitch * 0.8 * Math.cos(aim) + 0.05 * walk;
    p.turret.rx = -0.05 * ready * car + 0.07 * draw * car - 0.055 * push + (0.05 + 0.05 * Math.sin(s.time * 0.8 + s.seed * 9)) * (1 - ready) * still;
    p.turret.z = 0.035 * draw - push * 0.06 + shudder;
    p.turret.y = -0.02 * tip;
    const flicker = 1 + Math.sin(s.time * 23 + s.seed * 40) * 0.22 + Math.sin(s.time * 37) * 0.14;
    p.pilot.sx = p.pilot.sy = flicker * (0.85 + 0.7 * draw) + burn * 0.8;
    p.pilot.sz = flicker * (0.9 + 1.3 * draw) + burn * 1.3;

    p.pelvis.y = lerp(-0.92, -LEG_UP, grow) + down + heave;
    p.pelvis.z = -LEG_Z;
    p.pelvis.sx = p.pelvis.sy = p.pelvis.sz = grow;

    const spin = mech < 0.3 ? 1 : 0;
    for (const sideOf of SIDES) {
      const left = sideOf > 0;
      const n = left ? 'L' : 'R';
      const offset = s.seed + (left ? 0 : 0.5);
      if (mech > 0.2) {
        step(leg[n], p, p[FOOT[n]], s.stride, offset, walk, down, (left ? 0.05 : -0.07) * ready * mech);
      }

      // Front wheels lead the car, then swing back and ride behind the calves
      const thigh = p[THIGH[n]].rx;
      const calf = thigh + p[SHIN[n]].rx;
      const kneeY = Math.cos(thigh) * (KNEE[0] - HIP_Y) - Math.sin(thigh) * KNEE[1];
      const kneeZ = Math.sin(thigh) * (KNEE[0] - HIP_Y) + Math.cos(thigh) * KNEE[1];
      const bumpF = left ? bumpFL : bumpFR;
      const bumpR = left ? bumpRL : bumpRR;
      const back = stage(mech, 0.36, 0.76);
      const k = p[KNUCKLE[n]];
      k.x = 0.035 * sideOf * back;
      k.y = lerp(bumpF, HIP_Y + down + kneeY + Math.cos(calf) * 0.045 + Math.sin(calf) * 0.24 - FRONT_R, back) + heave * back;
      k.z = lerp(0, kneeZ + Math.sin(calf) * 0.045 - Math.cos(calf) * 0.24 - FRONT_Z, back);
      k.rx = (calf - 0.25) * back;
      k.ry = lean * (0.5 + 0.12 * ride.slip) * car;
      p[WHEEL_F[n]].rx = (s.stride / FRONT_R) * spin;
      const a = p[SUSP[n]];
      a.rx = ((float - pitch * 0.1 + roll * 0.09 * sideOf - bumpF) / 0.24 - pitch) * car;
      a.rz = -roll;
      a.sx = a.sy = a.sz = Math.max(0.0001, 1 - stage(mech, 0.1, 0.4));

      // Rear wheels stay on the ground under the hull, then fold up behind the shoulders, tops leaning out
      const r = p[REAR[n]];
      const inner = lean * sideOf > 0 ? Math.abs(lean) * drive : 0;
      r.rx = -(HALF_PI + 0.1) * tip - pitch;
      r.rz = -0.42 * sideOf * tip - roll;
      r.x = -0.045 * sideOf * tip;
      r.y = -0.245 * tip - (float + pitch * 0.43 + roll * REAR_X * sideOf) + bumpR + inner * 0.006;
      r.z = 0.05 * tip;
      p[WHEEL_R[n]].rx = (s.stride / REAR_R) * spin;

      const arm = p[ARM[n]];
      const gun = p[GUN[n]];
      arm.sx = arm.sy = arm.sz = unfold;
      // Folded, both arms vanish inside the turret
      arm.x = -SHOULDER[0] * sideOf * (1 - reach);
      arm.y = -ARM_UP - lerp(0.42, 0.605, tip);
      arm.z = -ARM_Z - lerp(0.27, 0.18, tip);
      const swing = Math.sin(wave + (left ? Math.PI : 0) - 0.35) * 0.32 * walk * (1 - ready);
      const lead = hand === sideOf ? 1 : 0.55;
      arm.rx = swing + (0.25 - 0.06 * sink * walk) * (1 - ready) * reach + (0.3 * draw + 0.16 * push) * lead - 1.5 * (1 - reach);
      arm.rz = (0.06 + breathe * 0.025 + 0.16 * draw + 0.05 * walk) * sideOf;
      gun.rx = (0.2 + breathe * 0.04) * (1 - ready) - swing * 0.45 - (0.32 * draw + 0.12 * push) * lead + 0.9 * (1 - reach) * tip;
      gun.ry = -0.1 * sideOf * ready;
      gun.z = -0.05 * push * lead - 0.03 * draw + shudder;
    }

    // One flame per shot: from the turret, or from the arms in turn
    p.muzzle.x = 0.34 * hand * tip;
    p.muzzle.y = lerp(0, -0.465, tip);
    p.muzzle.z = lerp(0, 0.09, tip);

    if (s.death > 0) {
      const fall = clamp01(s.death * 2.2);
      const t = fall * fall;
      const up = Math.sin(fall * Math.PI);
      p.pilot.sx = p.pilot.sy = p.pilot.sz = p.burner.sz = Math.max(0.0001, 1 - fall);
      if (mech > 0.5) {
        // Knees give way, then it topples on its back with the turret torn loose
        p.root.rx = -1.32 * t;
        p.root.y = 0.25 * t;
        p.root.z = 0.25 * t;
        p.torso.rz += 0.25 * t;
        leg.L(p, 0.14 * t, 0.1 * t, 0.5 * t);
        leg.R(p, 0.05 * t, -0.12 * t, -0.4 * t);
        p.armL.rz = 0.9 * t;
        p.armR.rz = -0.6 * t;
        p.armR.rx = -0.8 * t;
        p.turret.ry = 0.9 * t;
        p.turret.y -= 0.05 * t;
        p.turret.z += -0.12 * t;
      } else {
        p.torso.rz = 0.24 * t;
        p.torso.rx = -0.07 * t;
        p.torso.y = up * 0.15 - 0.03 * t;
        p.nose.rx = 0.2 * t;
        p.mount.y = up * 0.3 - 0.06 * t;
        p.mount.x = -0.1 * t;
        p.mount.rz = 0.7 * t;
        p.mount.ry = 0.8 * t;
        p.knuckleL.rz = -1.1 * t;
        p.knuckleL.x = 0.13 * t;
        p.knuckleL.y = up * 0.12 - 0.05 * t;
        p.knuckleR.rz = 0.3 * t;
        p.rearR.rz = 0.42 * t;
        p.rearR.y = 0.13 * t;
        p.rearR.x = -0.05 * t;
        p.rearL.y = -0.01 * t;
      }
    }
  });
}

/** How far the walker has dropped onto its foot, by the steps taken: down hard, up slowly. */
function drop(steps: number): number {
  const t = steps - Math.floor(steps);
  return t < 0.2 ? smooth(t / 0.2) : 1 - smooth((t - 0.2) / 0.8);
}

/** One stomping leg: flat foot down, rolls over the toes, knee high in the swing. `at` is where it stands while not walking. */
function step(solve: LegSolver, p: Poses, foot: PartPose, stride: number, offset: number, walk: number, down: number, at: number): void {
  const c = stride / CYCLE + offset;
  const t = c - Math.floor(c);
  let pitch = 0;
  if (t > STANCE * 0.62 && t < STANCE) pitch = 0.5 * smooth((t - STANCE * 0.62) / (STANCE * 0.38));
  else if (t >= STANCE) pitch = lerp(0.5, -0.12, smooth((t - STANCE) / (1 - STANCE) / 0.55)) + 0.12 * smooth(((t - STANCE) / (1 - STANCE) - 0.8) / 0.2);
  pitch *= walk;
  const lift = footLift(stride, CYCLE, offset, STANCE);
  // The ankle circles whatever part of the sole is on the ground
  const back = pitch > 0 ? -0.19 : 0.1;
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch) - 1;
  const up = 0.1 * cos - back * sin + lift * 0.12 * walk;
  const ahead = (footAhead(stride, CYCLE, offset, STANCE) + 0.01) * walk + 0.1 * sin + back * cos + at * (1 - walk);
  solve(p, up - down, ahead, pitch);
  foot.rz = 0;
}

const SIDES = [1, -1] as const;
const KNUCKLE = { L: 'knuckleL', R: 'knuckleR' } as const;
const WHEEL_F = { L: 'wheelFL', R: 'wheelFR' } as const;
const WHEEL_R = { L: 'wheelRL', R: 'wheelRR' } as const;
const SUSP = { L: 'suspL', R: 'suspR' } as const;
const REAR = { L: 'rearL', R: 'rearR' } as const;
const ARM = { L: 'armL', R: 'armR' } as const;
const GUN = { L: 'gunL', R: 'gunR' } as const;
const THIGH = { L: 'thighL', R: 'thighR' } as const;
const SHIN = { L: 'shinL', R: 'shinR' } as const;
const FOOT = { L: 'footL', R: 'footR' } as const;

function chassis(b: ModelBuilder): void {
  // Tub and keel
  b.add('body', hull([[-0.48, 0.18], [-0.41, 0.115], [0.24, 0.11], [0.33, 0.15], [0.32, 0.22], [0.1, 0.29], [-0.3, 0.32], [-0.48, 0.3]], 0.25, { bevel: 0.018, top: 0.86 }), S.hull);
  // Heat shield under the belly; it is the walker's back, so it gets real plates
  b.add('body', hull([[-0.4, 0.075], [-0.1, 0.06], [-0.06, 0.1], [-0.4, 0.125]], 0.2, { bevel: 0.012 }), S.armor);
  b.add('body', hull([[-0.04, 0.06], [0.2, 0.075], [0.22, 0.11], [-0.04, 0.115]], 0.17, { bevel: 0.012, front: 0.7 }), S.armor);
  b.add('body', fuse([-0.31, -0.24, -0.17].map((z) => [block(0.1, 0.014, 0.03, { bevel: 0.004 }), { at: [0, 0.062, z] }])), DARK);
  b.add('body', bolts([[0.08, 0.128, -0.37], [0.08, 0.128, -0.13]], 0.01), DARK, { rot: [0, 0, 0] }, true);

  // Glazed canopy over the driver
  const rings = ([[-0.215, 0.05, 0.325, 0.03], [-0.17, 0.082, 0.32, 0.085], [-0.05, 0.098, 0.31, 0.115], [0.08, 0.092, 0.295, 0.108], [0.18, 0.07, 0.275, 0.08], [0.25, 0.035, 0.26, 0.03]] as const)
    .map(([z, w, y, h]) => archRing(z, w, y, h, 7));
  // Lit crown between darker side panes
  b.add('body', loft(rings.map((r) => r.slice(2, 5))), CANOPY);
  b.add('body', loft(rings.map((r) => r.slice(0, 3))), PANE);
  b.add('body', loft(rings.map((r) => r.slice(4, 7))), PANE);
  b.add('body', framework(rings, [2, 4], [1, 3], 0.0075), DARK);
  b.add('body', framework(rings, [0, 6], [0, 5], 0.014), PALE);
  // Rails frame the canopy from shoulder to nose
  b.add('body', hull([[-0.33, 0.29], [-0.31, 0.38], [-0.22, 0.42], [-0.02, 0.405], [0.16, 0.36], [0.31, 0.27], [0.32, 0.22], [0.14, 0.3], [-0.05, 0.33]], 0.045, { bevel: 0.012 }), S.armor, { at: [0.05, 0.022, 0], rot: [0, 0, -0.18] }, true);
  b.add('body', bolts([[0, 0.435, -0.2], [0, 0.424, -0.06], [0, 0.39, 0.08], [0, 0.345, 0.2]], 0.0085), PALE, { at: [0.05, 0.017, 0], rot: [0, 0, -0.18] }, true);

  // Flank pods: plate, inset, vents, and a fuel cell slung underneath
  b.add('body', hull([[-0.17, 0.2], [0.02, 0.145], [0.2, 0.15], [0.29, 0.205], [0.17, 0.29], [-0.08, 0.325], [-0.17, 0.3]], 0.07, { bevel: 0.016, front: 0.8 }), S.armor, { at: [0.145, -0.03, 0], rot: [0, -0.06, 0.2] }, true);
  b.add('body', hull([[-0.07, 0], [0.09, -0.02], [0.13, 0.015], [0.08, 0.055], [-0.07, 0.075]], 0.02, { bevel: 0.007 }), PALE, { at: [0.196, 0.215, 0.05], rot: [0, -0.06, 0.2] }, true);
  b.add('body', fuse([0, 1, 2].map((i) => [block(0.02, 0.05, 0.016, { bevel: 0.004, shear: [0, 0.015] }), { at: [0, 0, i * -0.03] }])), DARK, { at: [0.192, 0.262, -0.065], rot: [0, 0, 0.2] }, true);
  b.add('body', turned([[0, 0], [0.024, 0.004], [0.032, 0.02], [0.032, 0.2], [0.024, 0.216], [0, 0.22]], 10), MECH, { at: [0.165, 0.128, -0.14] }, true);
  b.add('body', turned([[0.033, 0], [0.036, 0.003], [0.036, 0.018], [0.033, 0.021]], 10), S.hazard, { at: [0.165, 0.128, -0.1] }, true);
  b.add('body', turned([[0.033, 0], [0.036, 0.003], [0.036, 0.018], [0.033, 0.021]], 10), S.hazard, { at: [0.165, 0.128, 0.02] }, true);

  // Engine bay: block, header pipes, radiator, tail plate
  b.add('body', block(0.2, 0.12, 0.17, { bevel: 0.022, taper: [0.8, 0.9] }), MECH, { at: [0, 0.335, -0.4] });
  b.add('body', fuse([-0.05, 0, 0.05].map((z) => [horn([[0.05, 0.375, 0], [0.105, 0.385, -0.005], [0.125, 0.34, -0.01], [0.12, 0.28, -0.01]], 0.013, 0.013, 5, 5), { at: [0, 0, -0.4 + z] }])), S.brass, {}, true);
  b.add('body', louvres(0.12, 0.1, 4, 0.024), DARK, { at: [0, 0.4, -0.43] });
  b.add('body', hull([[-0.53, 0.2], [-0.49, 0.17], [-0.46, 0.18], [-0.46, 0.33], [-0.5, 0.34]], 0.23, { bevel: 0.012 }), S.armorDark);
  b.add('body', fuse([-0.06, -0.02, 0.02, 0.06].map((x) => [block(0.02, 0.085, 0.016, { bevel: 0.004 }), { at: [x, 0.265, -0.533] }])), S.frame);
  b.add('body', block(0.05, 0.018, 0.014, { bevel: 0.004 }), S.lightRed, { at: [0.085, 0.325, -0.512] }, true);
  // Afterburner cans: drilled sleeve with a burning rim. Shoulder stacks on the walker
  const can: Vec3 = [0.135, 0.35, -0.38];
  const canRot: Vec3 = [Math.PI + 0.26, -0.2, 0];
  b.add('body', turned([[0, 0], [0.04, 0], [0.05, 0.03], [0.05, 0.07], [0.043, 0.085], [0.043, 0.1]], 14), MECH, { at: can, rot: canRot }, true);
  b.add('body', turned([[0.04, 0.09], [0.054, 0.095], [0.06, 0.105], [0.06, 0.225], [0.054, 0.235], [0.045, 0.235]], 14), S.armor, { at: can, rot: canRot }, true);
  b.add('body', turned([[0.05, 0.232], [0.054, 0.236], [0.053, 0.252], [0.045, 0.254], [0.036, 0.2]], 14), SCORCHED, { at: can, rot: canRot }, true);
  b.add('body', turned([[0.045, 0.21], [0, 0.205]], 10), S.frame, { at: can, rot: canRot }, true);
  b.add('burner', turned([[0, 0.19], [0.03, 0.195], [0.036, 0.235], [0.022, 0.3], [0, 0.37]], 9), BURNER, { at: can, rot: canRot }, true);
  b.add('body', fuse(Array.from({ length: 12 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + (i > 5 ? 0.52 : 0);
    return [lug(0.018, 0.006, 0.024, 0.8), { at: [Math.sin(a) * 0.057, Math.cos(a) * 0.057, i > 5 ? 0.19 : 0.145], rot: [0, 0, -a] }] as const;
  })), S.frame, { at: can, rot: canRot }, true);

  // Rear swing arms with coil-overs
  b.add('body', beam([0.11, 0.2, -0.22], [0.29, REAR_R, REAR_Z], 0.05, 0.05, { bevel: 0.012 }), MECH, {}, true);
  b.add('body', beam([0.1, 0.2, -0.43], [0.29, REAR_R, REAR_Z - 0.02], 0.04, 0.04, { bevel: 0.01 }), MECH, {}, true);
  b.add('body', rod([0.12, 0.34, -0.3], [0.28, 0.225, REAR_Z], 0.014), S.steel, {}, true);
  b.add('body', coilSpring([0.13, 0.333, -0.302], [0.25, 0.247, -0.323], 0.026, 0.0065), S.hazard, {}, true);
  // Whip aerial
  b.add('body', rod([-0.09, 0.32, -0.49], [-0.115, 0.68, -0.56], 0.006, 5, 0.003), DARK);
  b.add('body', cylinder(0.013, 0.016, 0.04, 8), MECH, { at: [-0.09, 0.335, -0.492] });
}

function nose(b: ModelBuilder): void {
  b.add('nose', hull([[0.2, 0.12], [0.5, 0.095], [0.6, 0.115], [0.6, 0.17], [0.46, 0.225], [0.2, 0.275]], 0.15, { bevel: 0.014, front: 0.86, top: 0.9 }), S.armorDark);
  // Hood: raised centre plate, two bolted steps of bare chisel plate at the tip
  b.add('nose', hull([[0.25, 0.25], [0.29, 0.285], [0.44, 0.245], [0.46, 0.2]], 0.105, { bevel: 0.01, front: 0.85, top: 0.8 }), S.armor);
  b.add('nose', block(0.028, 0.014, 0.12, { bevel: 0.004 }), PALE, { at: [0, 0.27, 0.355], rot: [0.26, 0, 0] });
  b.add('nose', hull([[0.42, 0.2], [0.57, 0.165], [0.6, 0.18], [0.55, 0.222], [0.44, 0.25]], 0.15, { bevel: 0.01, front: 0.8, top: 0.85 }), PALE);
  b.add('nose', hull([[0.5, 0.085], [0.64, 0.08], [0.7, 0.115], [0.67, 0.15], [0.52, 0.185]], 0.165, { bevel: 0.012, front: 0.72, top: 0.88 }), PALE);
  b.add('nose', bolts([[0.05, 0, 0]], 0.009), DARK, { at: [0, 0.234, 0.5], rot: [0.32, 0, 0] }, true);
  b.add('nose', bolts([[0.055, 0, 0]], 0.009), DARK, { at: [0, 0.171, 0.595], rot: [0.28, 0, 0] }, true);
  b.add('nose', fuse([0, 1].map((i) => [block(0.05, 0.02, 0.012, { bevel: 0.004 }), { at: [0, 0.116 - i * 0.026, 0.69 - i * 0.012] }])), S.frame);
  // Lamps in dark cans on both cheeks
  b.add('nose', turned([[0.014, 0], [0.024, 0.006], [0.026, 0.045], [0.021, 0.05], [0.018, 0.034], [0, 0.034]], 10), DARK, { at: [0.068, 0.235, 0.42], rot: [0.1, 0.1, 0] }, true);
  b.add('nose', cylinder(0.018, 0.018, 0.01, 10, 0.003).rotateX(HALF_PI), S.lightWarm, { at: [0.072, 0.2315, 0.46], rot: [0.1, 0.1, 0] }, true);
  // Tow bar
  b.add('nose', horn([[0.06, 0.1, 0.62], [0.05, 0.07, 0.68], [0, 0.065, 0.7], [-0.05, 0.07, 0.68], [-0.06, 0.1, 0.62]], 0.009, 0.009, 6, 10), DARK);
}

function runningGear(b: ModelBuilder): void {
  // Leading arms of the front axle
  b.add('suspL', beam([0.09, 0.15, 0.2], [0.225, 0.13, 0.43], 0.034, 0.028, { bevel: 0.007 }), MECH, {}, 'suspR');
  b.add('suspL', beam([0.08, 0.13, 0.46], [0.225, 0.13, 0.45], 0.03, 0.026, { bevel: 0.007 }), MECH, {}, 'suspR');
  b.add('suspL', beam([0.085, 0.215, 0.27], [0.225, 0.2, 0.43], 0.026, 0.024, { bevel: 0.006 }), DARK, {}, 'suspR');
  b.add('suspL', rod([0.085, 0.29, 0.25], [0.215, 0.17, 0.41], 0.012), S.steel, {}, 'suspR');
  b.add('suspL', coilSpring([0.098, 0.278, 0.266], [0.192, 0.191, 0.382], 0.023, 0.006), S.hazard, {}, 'suspR');
  b.add('suspL', cylinder(0.026, 0.026, 0.05, 10, 0.006).rotateZ(HALF_PI), DARK, { at: [0.09, 0.15, 0.2] }, 'suspR');

  for (const [part, wheel, x, r, z, w] of [['knuckle', 'wheelF', FRONT_X, FRONT_R, FRONT_Z, 0.15], ['rear', 'wheelR', REAR_X, REAR_R, REAR_Z, 0.18]] as const) {
    const [spokes, well] = rim(r * 0.62, w * 0.98, 5);
    const at: Vec3 = [x, r, z];
    b.add(`${wheel}L`, mudTyre(r, w, part === 'rear' ? 11 : 10), S.rubber, { at }, `${wheel}R`);
    b.add(`${wheel}L`, spokes, PALE, { at }, `${wheel}R`);
    b.add(`${wheel}L`, well, DARK, { at }, `${wheel}R`);

    // Upright, axle and an armoured shell that leaves the tread bare
    const L = `${part}L`;
    const R = `${part}R`;
    const k = r / FRONT_R;
    const outer = x + w / 2 + 0.02;
    b.add(L, cylinder(0.05 * k, 0.05 * k, 0.03, 12, 0.006).rotateZ(HALF_PI), DARK, { at: [x - w / 2 + 0.005, r, z] }, R);
    b.add(L, guard(r + 0.014, r + 0.038, -1.45, 0.3, w * 0.62, 5), S.armor, { at: [x + w * 0.16, r, z] }, R);
    b.add(L, guard(r + 0.036, r + 0.047, -0.95, -0.1, w * 0.26, 3), PALE, { at: [x + w * 0.16, r, z] }, R);
    b.add(L, beam([x - w / 2 - 0.004, r, z - 0.01], [x - w * 0.2, r * 2.09, z - 0.05], 0.018, 0.04, { bevel: 0.004 }), MECH, {}, R);
    const q = (points: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> => points.map(([a, c]) => [z + a * k, r + c * k]);
    b.add(L, hull(q([[-0.175, 0.02], [-0.19, 0.07], [-0.12, 0.17], [0.03, 0.198], [0.1, 0.17], [0.075, 0.11], [-0.03, 0.06], [-0.1, -0.02], [-0.15, -0.03]]), 0.036, { bevel: 0.009 }), S.armor, { at: [outer, 0, 0] }, R);
    b.add(L, hull(q([[-0.13, 0.065], [-0.1, 0.125], [-0.02, 0.155], [0.02, 0.125], [-0.055, 0.075], [-0.1, 0.035]]), 0.016, { bevel: 0.005 }), PALE, { at: [outer + 0.018, 0, 0] }, R);
    b.add(L, fuse([0, 1].map((i) => [block(0.012, 0.034 * k, 0.012, { bevel: 0.003 }), { at: [outer + 0.026, r + (0.095 + i * 0.018) * k, z + (-0.078 + i * 0.03) * k], rot: [-0.7, 0, 0] }])), DARK, {}, R);
  }

  // Yellow roller bars on bent pipes ahead of the front wheels
  const x = FRONT_X;
  b.add('knuckleL', horn([[x - 0.09, FRONT_R, FRONT_Z], [x - 0.092, 0.13, FRONT_Z + 0.12], [x - 0.08, 0.115, FRONT_Z + 0.2]], 0.012, 0.011, 7, 8), PALE, {}, 'knuckleR');
  b.add('knuckleL', horn([[x + 0.096, FRONT_R + 0.02, FRONT_Z - 0.01], [x + 0.1, 0.135, FRONT_Z + 0.12], [x + 0.08, 0.115, FRONT_Z + 0.2]], 0.012, 0.011, 7, 8), PALE, {}, 'knuckleR');
  b.add('knuckleL', cylinder(0.021, 0.021, 0.15, 10, 0.004).rotateZ(HALF_PI), S.hazard, { at: [x, 0.115, FRONT_Z + 0.205] }, 'knuckleR');
  b.add('knuckleL', fuse([-0.08, 0.08].map((dx) => [cylinder(0.0245, 0.0245, 0.018, 10, 0.004).rotateZ(HALF_PI), { at: [x + dx, 0.115, FRONT_Z + 0.205] }])), DARK, {}, 'knuckleR');
}

function turret(b: ModelBuilder): void {
  const y = GUN_Y;
  const T = 'turret';
  // Slewing ring, pedestal and yoke
  b.add(T, cylinder(0.075, 0.085, 0.035, 16, 0.008), DARK, { at: [0, 0.415, -0.27] });
  b.add(T, cylinder(0.05, 0.062, 0.06, 12, 0.008), MECH, { at: [0, 0.455, -0.27] });
  b.add(T, hull([[-0.34, 0.46], [-0.2, 0.46], [-0.17, 0.5], [-0.2, 0.57], [-0.32, 0.57], [-0.36, 0.5]], 0.022, { bevel: 0.006 }), S.hull, { at: [0.062, 0, 0] }, true);
  b.add(T, cylinder(0.026, 0.026, 0.025, 10, 0.005).rotateZ(HALF_PI), DARK, { at: [0.076, y, -0.26] }, true);
  // Flame projector: pressure drum, collars, long lance, heat-blued bell
  b.add(T, turned([[0, -0.2], [0.032, -0.2], [0.05, -0.18], [0.056, -0.16], [0.056, -0.02], [0.046, 0]], 16), S.armor, { at: [0, y, -0.27] });
  b.add(T, turned([[0, -0.255], [0.02, -0.25], [0.036, -0.235], [0.038, -0.205], [0.03, -0.195]], 14), DARK, { at: [0, y, -0.27] });
  b.add(T, fuse([-0.13, -0.05].map((z) => [turned([[0.056, 0], [0.062, 0.004], [0.062, 0.018], [0.056, 0.022]], 16), { at: [0, y, -0.27 + z] }])), PALE);
  b.add(T, turned([[0.046, 0], [0.042, 0.03], [0.03, 0.04], [0.03, 0.09], [0.036, 0.095], [0.036, 0.115], [0.021, 0.125], [0.019, 0.42]], 14), MECH, { at: [0, y, -0.27] });
  b.add(T, fuse([0, 1, 2, 3].map((i) => [cylinder(0.029, 0.029, 0.012, 10, 0.003).rotateX(HALF_PI), { at: [0, y, -0.105 + i * 0.026] }])), DARK);
  b.add(T, turned([[0.019, 0], [0.028, 0.012], [0.028, 0.03], [0.024, 0.04], [0.032, 0.075], [0.046, 0.12], [0.043, 0.128], [0.034, 0.118], [0.02, 0.07], [0, 0.065]], 14), HEAT, { at: [0, y, 0.195] });
  b.add('pilot', turned([[0, 0], [0.012, 0.002], [0.014, 0.016], [0.007, 0.045], [0, 0.07]], 7), PILOT, { at: [0, y, 0.255] });
  // Gas line and igniter under the lance
  b.add(T, rod([0, y - 0.036, -0.16], [0, y - 0.034, 0.24], 0.0075, 6), S.brass);
  b.add(T, fuse([0.02, 0.15].map((z) => [block(0.022, 0.048, 0.018, { bevel: 0.004 }), { at: [0, y - 0.02, z] }])), DARK);
  // Fuel cells either side in armoured jackets
  b.add(T, hull([[-0.44, 0.5], [-0.17, 0.495], [-0.14, 0.525], [-0.15, 0.585], [-0.4, 0.6], [-0.45, 0.57]], 0.07, { bevel: 0.016 }), S.armor, { at: [0.02, 0.012, 0], rot: [0, 0, -0.14] }, true);
  b.add(T, turned([[0.022, 0], [0.03, 0.004], [0.03, 0.03], [0.024, 0.036], [0.02, 0.016], [0, 0.016]], 12), DARK, { at: [0.095, 0.55, -0.15] }, true);
  b.add(T, hull([[-0.36, 0.585], [-0.24, 0.58], [-0.24, 0.602], [-0.36, 0.608]], 0.036, { bevel: 0.005 }), PALE, { at: [0.02, 0.012, 0], rot: [0, 0, -0.14] }, true);
  b.add(T, block(0.014, 0.036, 0.13, { bevel: 0.005 }), S.hazard, { at: [0.133, 0.54, -0.29], rot: [0, 0, -0.14] }, true);
  b.add(T, horn([[0.095, 0.55, -0.44], [0.085, 0.52, -0.5], [0.04, 0.5, -0.5], [0.01, 0.54, -0.49]], 0.012, 0.012, 6, 9), S.rubber, {}, true);
  // Sight
  b.add(T, block(0.034, 0.03, 0.07, { bevel: 0.008 }), DARK, { at: [0, 0.615, -0.31] });
  b.add(T, block(0.02, 0.014, 0.008, { bevel: 0.003 }), S.lightRed, { at: [0, 0.617, -0.274] });
}

function legs(b: ModelBuilder): void {
  const up = (x: number, y: number, z: number): Vec3 => [x, y + LEG_UP, z + LEG_Z];
  b.add('pelvis', block(0.22, 0.1, 0.15, { bevel: 0.02, taper: [0.85, 0.9] }), DARK, { at: up(0, 0.46, -0.03) });
  b.add('pelvis', cylinder(0.055, 0.055, 0.3, 14, 0.01).rotateZ(HALF_PI), MECH, { at: up(0, 0.46, 0) });
  b.add('pelvis', block(0.1, 0.13, 0.03, { bevel: 0.01, taper: [1.3, 1] }), S.armor, { at: up(0, 0.41, -0.115), rot: [0.12, 0, 0] });

  const thigh = hull([[-0.05, -0.02], [0.03, -0.04], [0.09, 0.09], [0.08, 0.19], [-0.01, 0.22], [-0.07, 0.15]], 0.12, { bevel: 0.018 });
  b.add('thighL', beam(up(0.145, 0.46, 0), up(0.17, 0.29, 0.13), 0.095, 0.1, { bevel: 0.02 }), MECH, {}, 'thighR');
  b.add('thighL', thigh, S.armor, { at: up(0.185, 0.3, 0.045), rot: [0.25, 0, 0], scale: [0.95, 0.95, 0.95] }, 'thighR');
  b.add('thighL', block(0.07, 0.07, 0.02, { bevel: 0.007 }), PALE, { at: up(0.185, 0.415, 0.135), rot: [-0.15, 0, 0] }, 'thighR');
  b.add('thighL', rod(up(0.12, 0.42, 0.04), up(0.13, 0.3, 0.12), 0.014), S.steel, {}, 'thighR');

  b.add('shinL', cylinder(0.05, 0.05, 0.15, 12, 0.01).rotateZ(HALF_PI), DARK, { at: up(0.175, 0.29, 0.125) }, 'shinR');
  b.add('shinL', beam(up(0.175, 0.29, 0.12), up(0.18, 0.1, 0), 0.085, 0.09, { bevel: 0.018 }), MECH, {}, 'shinR');
  b.add('shinL', hull([[0.12, 0.35], [0.19, 0.31], [0.17, 0.22], [0.09, 0.11], [0.05, 0.12], [0.09, 0.23]], 0.135, { bevel: 0.014, top: 1.08 }), S.armor, { at: up(0.18, 0, 0) }, 'shinR');
  b.add('shinL', hull([[0.17, 0.33], [0.205, 0.305], [0.195, 0.27], [0.165, 0.275]], 0.07, { bevel: 0.007 }), PALE, { at: up(0.18, 0, 0) }, 'shinR');
  b.add('shinL', rod(up(0.18, 0.27, 0.05), up(0.18, 0.12, -0.05), 0.018), S.hazard, {}, 'shinR');
  // Axle that carries the front wheel on the calf
  b.add('shinL', cylinder(0.03, 0.03, 0.09, 10, 0.006).rotateZ(HALF_PI), DARK, { at: up(0.245, 0.24, 0.02) }, 'shinR');

  b.add('footL', cylinder(0.04, 0.04, 0.13, 10, 0.008).rotateZ(HALF_PI), DARK, { at: up(0.18, 0.1, 0) }, 'footR');
  b.add('footL', hull([[-0.1, 0], [0.09, 0], [0.09, 0.05], [0.03, 0.105], [-0.06, 0.1], [-0.11, 0.05]], 0.145, { bevel: 0.016, top: 0.82 }), S.hull, { at: up(0.18, 0, 0) }, 'footR');
  b.add('footL', fuse([-0.04, 0.04].map((x) => [hull([[0.07, 0], [0.19, 0], [0.2, 0.025], [0.15, 0.06], [0.07, 0.068]], 0.068, { bevel: 0.01, front: 0.8 }), { at: up(0.18 + x, 0, 0) }])), MECH, {}, 'footR');
  b.add('footL', hull([[0.0, 0.1], [0.05, 0.095], [0.115, 0.055], [0.11, 0.075], [0.04, 0.12]], 0.09, { bevel: 0.006 }), S.armor, { at: up(0.18, 0, 0) }, 'footR');
}

function arms(b: ModelBuilder): void {
  const up = (x: number, y: number, z: number): Vec3 => [x, y + ARM_UP, z + ARM_Z];
  // Shoulder, pauldron and upper arm
  b.add('armL', cylinder(0.055, 0.055, 0.12, 14, 0.012).rotateZ(HALF_PI), DARK, { at: up(0.26, 0.92, 0) }, 'armR');
  b.add('armL', hull([[-0.1, 0.9], [-0.095, 0.985], [-0.04, 1.03], [0.06, 1.025], [0.115, 0.97], [0.12, 0.88], [0.08, 0.9], [0, 0.93]], 0.15, { bevel: 0.02, top: 0.82 }), S.armor, { at: up(0.335, 0, 0), rot: [0, 0, -0.16] }, 'armR');
  b.add('armL', hull([[-0.05, 1.02], [0.05, 1.018], [0.05, 1.045], [-0.04, 1.045]], 0.07, { bevel: 0.008 }), PALE, { at: up(0.335, 0, 0), rot: [0, 0, -0.16] }, 'armR');
  b.add('armL', beam(up(0.32, 0.92, 0), up(ELBOW[0], ELBOW[1], ELBOW[2]), 0.07, 0.08, { bevel: 0.016 }), MECH, {}, 'armR');
  b.add('armL', rod(up(0.32, 0.86, 0.05), up(0.36, 0.7, 0.02), 0.015), S.hazard, {}, 'armR');

  // Forearm flamer
  const x = ELBOW[0];
  const y = ELBOW[1];
  const G = 'gunL';
  b.add(G, cylinder(0.045, 0.045, 0.12, 12, 0.01).rotateZ(HALF_PI), DARK, { at: up(x, y, ELBOW[2]) }, 'gunR');
  b.add(G, hull([[-0.13, y - 0.05], [0.13, y - 0.055], [0.17, y - 0.02], [0.14, y + 0.04], [-0.02, y + 0.06], [-0.14, y + 0.03]], 0.1, { bevel: 0.018 }), S.hull, { at: up(x, 0, 0) }, 'gunR');
  b.add(G, hull([[-0.1, y + 0.03], [0.1, y + 0.015], [0.13, y + 0.03], [0.06, y + 0.075], [-0.08, y + 0.08]], 0.12, { bevel: 0.014, top: 0.75 }), S.armor, { at: up(x, 0, 0) }, 'gunR');
  b.add(G, turned([[0, 0], [0.035, 0], [0.035, 0.03], [0.027, 0.04], [0.025, 0.14], [0.034, 0.15], [0.034, 0.17], [0.03, 0.18], [0.043, 0.235], [0.039, 0.24], [0.024, 0.19], [0, 0.185]], 12), SCORCHED, { at: up(x, y - 0.005, 0.14) }, 'gunR');
  b.add(G, fuse([0, 1, 2].map((i) => [cylinder(0.033, 0.033, 0.013, 10, 0.003).rotateX(HALF_PI), { at: up(x, y - 0.005, 0.2 + i * 0.027) }])), DARK, {}, 'gunR');
  b.add(G, sphere(0.016, 8), PILOT, { at: up(x, y - 0.005, 0.33) }, 'gunR');
  b.add(G, turned([[0, 0], [0.024, 0.004], [0.03, 0.018], [0.03, 0.15], [0.024, 0.165], [0, 0.17]], 10), S.hazard, { at: up(x + 0.075, y, -0.09) }, 'gunR');
  b.add(G, horn([up(x + 0.07, y, 0.07), up(x + 0.06, y - 0.01, 0.13), up(x + 0.02, y - 0.01, 0.17)], 0.01, 0.01, 6), S.rubber, {}, 'gunR');
}
