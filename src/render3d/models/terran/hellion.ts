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
/** Burner metal, a colour no other Terran unit wears, and the fire behind it. */
const COPPER = tint(S.steel, 0xb9683f, { metal: 0.5, rough: 0.42 });
const CORE = tint(S.bile, 0xc24a16, { glow: 0.85 });
const THROAT = tint(S.bile, 0x9c3410, { glow: 0.6 });
const HEAT = tint(S.steel, 0x5a6fa8, { metal: 0.9, rough: 0.3 });

/** Toes of the walker: the palest thing on it, so that every step is seen from above. */
const TOECAP = tint(S.hull, 0xe2e4e0, { metal: 0.08, rough: 0.58, wear: 0.35 });

const FRONT_R = 0.165;
const REAR_R = 0.205;
const FRONT_X = 0.305;
const FRONT_Z = 0.44;
const REAR_X = 0.385;
const REAR_Z = -0.33;
/** Hub of a rear wheel against the pivot of the hull. */
const HUB_Y = REAR_R - 0.24;

// The walker's legs only exist in mech form. They are modelled standing upright, this far above the car,
// and are shrunk to nothing inside the chassis while it drives.
const LEG_UP = 0.8;
const LEG_Z = 0.18;
const HIP_X = 0.17;
const KNEE_X = 0.225;
const FOOT_X = 0.26;
const HIP_Y = 0.385;
/** Knee as [y, z], hip above z = 0. */
const KNEE = [0.25, 0.12] as const;
const GUN_Y = 0.545;
const WHEELBASE = FRONT_Z - REAR_Z;
/** Ground covered by two steps of the walker, and the share of it each foot stays down. */
const CYCLE = 1.12;
const STANCE = 0.4;

/** Afterburners of the car: breech, length to the lip. The walker carries the same two burners as its weapons, this much bigger. */
const BURNER_AT: Vec3 = [0.15, 0.345, -0.36];
const BURNER_LENGTH = 0.31;
const BURNER_GROWTH = 2.05;
/** Where the walker holds the breech, and where a rear wheel lies flat as its shoulder. */
const HOLD: Vec3 = [0.325, 0.53, 0.02];
const SHOULDER: Vec3 = [0.39, 0.83, -0.06];
/** The upper body turns about this place on the ground line, z. */
const WAIST_Z = -0.03;

/**
 * Raider buggy: long nose between leading front wheels, glazed spine canopy, engine and flame turret at the back. As a walker it is
 * as broad as it is tall: the chassis stands on its nose and packs together, the two afterburners swing over the shoulders and become
 * flame cannons, the rear wheels lie down flat as shoulder plates and the front wheels guard the shins.
 */
export function hellion(): Model {
  const b = new ModelBuilder();
  b.part('root')
    .part('torso', [0, 0.24, 0.1], 'root')
    .part('body', [0, 0.24, 0.1], 'torso')
    .part('nose', [0, 0.2, 0.3], 'torso')
    .part('susp', [0, 0.19, 0.2], 'torso')
    .part('mount', [0, 0.46, -0.27], 'root')
    .part('turret', [0, 0.46, -0.27], 'mount')
    .part('lance', [0, GUN_Y, -0.2], 'turret')
    .part('pilot', [0, GUN_Y, 0.255], 'lance')
    .part('muzzle', [0, GUN_Y, 0.33], 'mount')
    .part('pelvis', [0, HIP_Y + LEG_UP, LEG_Z], 'root');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`knuckle${n}`, [FRONT_X * side, FRONT_R, FRONT_Z], 'root')
      .part(`wheelF${n}`, [FRONT_X * side, FRONT_R, FRONT_Z], `knuckle${n}`)
      .part(`rear${n}`, [REAR_X * side, REAR_R, REAR_Z], 'root')
      .part(`wheelR${n}`, [REAR_X * side, REAR_R, REAR_Z], `rear${n}`)
      .part(`thigh${n}`, [HIP_X * side, HIP_Y + LEG_UP, LEG_Z], 'pelvis')
      .part(`shin${n}`, [KNEE_X * side, KNEE[0] + LEG_UP, KNEE[1] + LEG_Z], `thigh${n}`)
      .part(`foot${n}`, [FOOT_X * side, 0.1 + LEG_UP, LEG_Z], `shin${n}`)
      .part(`gun${n}`, [BURNER_AT[0] * side, BURNER_AT[1], BURNER_AT[2]], 'root')
      .part(`flame${n}`, [BURNER_AT[0] * side, BURNER_AT[1], BURNER_AT[2] - 0.24], `gun${n}`);
  }

  chassis(b);
  nose(b);
  runningGear(b);
  turret(b);
  legs(b);
  burners(b);

  const leg = {
    L: legSolver('thighL', 'shinL', 'footL', [HIP_Y, 0], KNEE, [0.1, 0]),
    R: legSolver('thighR', 'shinR', 'footR', [HIP_Y, 0], KNEE, [0.1, 0]),
  };
  const ride = new Ride({ squat: 2.9, lean: 0.17, slip: 0.2, frequency: 2.3, damping: 0.3 });

  return b.build({
    height: 0.95, radius: 0.62,
    muzzles: [{ part: 'muzzle', at: [0, GUN_Y, 0.33] }],
    exhausts: [1, -1].map((side) => ({ part: side > 0 ? 'gunL' : 'gunR', at: [BURNER_AT[0] * side, BURNER_AT[1], BURNER_AT[2] - BURNER_LENGTH] as Vec3 })),
  }, (p, s) => {
    ride.step(s);
    const mech = clamp01(s.alt);
    const car = 1 - mech;
    // Change of form: crouch, rear up on the nose with the burners standing over the shoulders, slam them forward while the rear wheels
    // that came up with the tail lie down on top, stamp
    const tip = stage(mech, 0.12, 0.56);
    const grow = Math.max(0.0001, stage(mech, 0.16, 0.5));
    const spread = stage(mech, 0.14, 0.46);
    const swing = stage(mech, 0.46, 0.84);
    const swell = lerp(1, BURNER_GROWTH, stage(mech, 0.34, 0.8));
    const lifted = stage(mech, 0.1, 0.3);
    const fold = stage(mech, 0.46, 0.9);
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
      ? since < 0.36 ? lerp(-0.3, 0.42, smooth(since / 0.36)) : 0.42 * (1 - smooth((since - 0.36) / 0.39)) : draw > 0 && since > -s.contactAt ? -0.3 * (1 - draw) : 0));
    const aim = s.aim * ready;
    const down = -0.02 * mech - (0.012 + 0.045 * sink) * walk + breathe * 0.006 - stamp - 0.025 * draw * mech;
    const look = Math.sin(s.time * 0.5 + s.seed * 15);
    const scan = (Math.abs(look) > 0.35 ? look : look * 2 - Math.sign(look) * 0.35) * 0.32 * (1 - ready) * still;
    // Shoulders, burners and hood turn together; how far the upper body leans over its feet
    const twist = (Math.max(-1.5, Math.min(1.5, aim)) + sweep + scan * 0.35 + Math.cos(wave) * 0.12 * walk) * tip;
    const bow = (0.07 + (0.08 + 0.05 * sink) * walk - 0.09 * draw + 0.05 * burn - 0.07 * push) * tip;
    const sway = -side * 0.026;

    p.root.ry = ride.slip * car;
    const upright = HALF_PI * tip + pitch;
    p.torso.rx = upright + bow;
    p.torso.y = 0.3 * tip + heave + float + down;
    p.torso.z = (WAIST_Z - 0.07) * tip - 0.02 * push * mech;
    p.torso.x = sway;
    // Standing on its nose, the chassis turns about its own long axis
    p.torso.rz = roll - twist;
    p.torso.ry = side * 0.06 * tip;
    // Upright, the hull is packed short and broad
    p.body.sz = 1 - 0.36 * tip;
    p.body.sx = 1 + 0.36 * tip;
    p.nose.z = -0.36 * stage(mech, 0.1, 0.55);
    p.nose.y = -0.06 * stage(mech, 0, 0.3);
    p.nose.sz = 1 - 0.3 * tip;

    // The turret rides on the hull and nods a little after it. On the walker it is the hood over the canopy, its lance drawn in
    p.mount.y = 0.415 * tip + heave + float * 0.95 - pitch * 0.36 + down - 0.012 * sink * walk;
    p.mount.z = 0.24 * tip + bow * 0.42;
    p.mount.x = -roll * 0.2 + sway * 1.2;
    p.mount.ry = lerp(aim, twist, tip) + scan * (1 - 0.6 * mech) - ride.slip * 0.5 * car * (1 - ready);
    p.mount.rz = roll + side * 0.05;
    p.mount.rx = pitch * 0.8 * Math.cos(aim) + (0.08 + 0.05 * walk) * tip;
    p.turret.rx = -0.05 * ready * car + 0.07 * draw * car - 0.055 * push * car + (0.05 + 0.05 * Math.sin(s.time * 0.8 + s.seed * 9)) * (1 - ready) * still;
    p.turret.z = (0.035 * draw - push * 0.06) * car + shudder;
    const drawnIn = stage(mech, 0.02, 0.24);
    p.lance.sx = p.lance.sy = 1 - 0.25 * drawnIn;
    p.lance.sz = 1 - 0.86 * drawnIn;
    const flicker = 1 + Math.sin(s.time * 23 + s.seed * 40) * 0.22 + Math.sin(s.time * 37) * 0.14;
    p.pilot.sx = p.pilot.sy = Math.max(0.0001, (flicker * (0.85 + 0.7 * draw) + burn * 0.8) * (1 - drawnIn));
    p.pilot.sz = flicker * (0.9 + 1.3 * draw) + burn * 1.3;

    p.pelvis.y = lerp(-0.92, -LEG_UP, grow) + down + heave;
    p.pelvis.z = -LEG_Z;
    p.pelvis.x = sway;
    p.pelvis.sx = p.pelvis.sy = p.pelvis.sz = grow;

    // Front axle: one part for both sides, folded away before the hull rears up
    const a = p.susp;
    a.rx = ((float - pitch * 0.1 - front) / 0.24 - pitch) * car;
    a.rz = -roll;
    a.sx = a.sy = a.sz = Math.max(0.0001, 1 - stage(mech, 0.06, 0.34));

    const spin = mech < 0.3 ? 1 : 0;
    const cosU = Math.cos(upright + bow);
    const sinU = Math.sin(upright + bow);
    for (const sideOf of SIDES) {
      const left = sideOf > 0;
      const n = left ? 'L' : 'R';
      const offset = s.seed + (left ? 0 : 0.5);
      if (mech > 0.2) {
        step(leg[n], p, p[FOOT[n]], s.stride, offset, walk, down, (left ? 0.06 : -0.08) * mech * (0.6 + 0.4 * ready));
        p[THIGH[n]].x = -sway;
      }

      // Front wheels lead the car, then swing back and shield the shins
      const thigh = p[THIGH[n]].rx;
      const calf = thigh + p[SHIN[n]].rx;
      const kneeY = Math.cos(thigh) * (KNEE[0] - HIP_Y) - Math.sin(thigh) * KNEE[1];
      const kneeZ = Math.sin(thigh) * (KNEE[0] - HIP_Y) + Math.cos(thigh) * KNEE[1];
      const bumpF = left ? bumpFL : bumpFR;
      const bumpR = left ? bumpRL : bumpRR;
      const back = stage(mech, 0.16, 0.64);
      const k = p[KNUCKLE[n]];
      k.x = (0.145 + 0.03 * Math.sin(back * Math.PI)) * sideOf * back;
      // Between the foot and the burner there is little room: they follow the knee only part of the way
      k.y = lerp(bumpF, 0.25 + down * 0.6 + (HIP_Y + kneeY - KNEE[0]) * 0.25 - FRONT_R, back) + heave * back;
      k.z = lerp(0, kneeZ + Math.sin(calf) * 0.04 - Math.cos(calf) * 0.03 - FRONT_Z, back);
      k.rx = (calf + 0.95) * back;
      k.ry = lean * (0.5 + 0.12 * ride.slip) * car;
      k.rz = 0.1 * sideOf * back;
      k.sx = k.sy = k.sz = 1 - 0.2 * back;
      p[WHEEL_F[n]].rx = (s.stride / FRONT_R) * spin;

      // Rear wheels hang on the tail of the hull: it lifts them off the ground as it rears up, then they lie down flat over the burners
      const r = p[REAR[n]];
      const inner = lean * sideOf > 0 ? Math.abs(lean) * drive : 0;
      const hubZ = (REAR_Z - 0.1) * p.body.sz;
      const tailY = p.torso.y + 0.24 + HUB_Y * cosU - hubZ * sinU;
      const tailZ = 0.1 + p.torso.z + HUB_Y * sinU + hubZ * cosU;
      const clear = Math.sin(clamp01((mech - 0.3) / 0.56) * Math.PI);
      const out = REAR_X + (SHOULDER[0] - REAR_X) * fold + 0.1 * clear;
      const behind = lerp(lerp(REAR_Z, tailZ, lifted), SHOULDER[2] + bow * 0.3 - 0.03 * push, fold) - 0.08 * clear;
      orbit(r, sideOf * out + sway * lifted, behind, twist * lifted);
      r.x -= REAR_X * sideOf;
      r.y = lerp(lerp(bumpR + inner * 0.006, tailY - REAR_R, lifted), SHOULDER[1] - REAR_R + down * 1.15 + heave + (breathe * 0.004 - side * sideOf * 0.02), fold);
      r.z -= REAR_Z;
      r.rx = upright * lifted * (1 - fold);
      r.rz = (1.18 + 0.05 * breathe - 0.1 * draw - side * sideOf * 0.05) * sideOf * fold;
      p[WHEEL_R[n]].rx = (s.stride / REAR_R) * spin;

      // Burner: rides on the tail of the hull until that stands upright, then swings over the shoulder and points forward
      const gun = p[GUN[n]];
      const bodyY = BURNER_AT[1] - 0.24;
      const bodyZ = (BURNER_AT[2] - 0.1) * p.body.sz;
      const lead = hand === sideOf ? 1 : 0.45;
      const x = lerp(BURNER_AT[0], HOLD[0], spread);
      const held = HOLD[2] + bow * 0.1 - (0.075 * push + 0.045 * draw) * lead + shudder * 1.5;
      orbit(gun, sideOf * x - roll * bodyY * car + sway, lerp(0.1 + p.torso.z + bodyY * sinU + bodyZ * cosU, held, swing), twist);
      gun.x -= BURNER_AT[0] * sideOf;
      gun.y = lerp(p.torso.y + 0.24 + bodyY * cosU - bodyZ * sinU + roll * x * sideOf, HOLD[1] + down + heave - side * sideOf * 0.015, swing) - BURNER_AT[1];
      gun.z -= BURNER_AT[2];
      // At ease the burners hang; ready they come up level; the one that fires kicks up
      // At ease both burners hang, one of them points up, or both are level
      const kind = Math.floor(s.seed * 2.999);
      const rest = 0.3 - (kind === 1 && !left ? 0.85 : kind === 2 ? 0.22 : 0);
      const sag = lerp(lerp(rest, 0.2, walk) + 0.04 * breathe * sideOf + (0.05 * sink + side * sideOf * 0.06 - 0.09) * walk, 0.05 + 0.1 * draw * lead - 0.12 * push * lead, ready);
      gun.rx = lerp(pitch - 0.2 * car, upright, tip) + (HALF_PI - pitch + sag) * swing;
      gun.ry = lerp(0.2 * sideOf * car, twist - 0.05 * sideOf * ready, tip);
      gun.sx = gun.sy = swell;
      gun.sz = swell;
      const flame = p[FLAME[n]];
      const roar = 0.45 + 0.75 * drive + rev * 1.5 + Math.sin(s.time * 47) * 0.1 + Math.sin(s.time * 31) * 0.07;
      const ember = flicker * (0.2 + 0.7 * draw * lead) + burn * 0.55 * lead;
      flame.sz = Math.max(0.05, lerp(roar, ember, mech));
      flame.sx = flame.sy = lerp(1, 0.62 + 0.5 * draw + 0.75 * burn, mech);
    }

    // One flame per shot: from the turret, or from the burners in turn
    p.muzzle.x = HOLD[0] * hand * tip;
    p.muzzle.y = lerp(0, HOLD[1] - p.mount.y + down - GUN_Y - 0.03, tip);
    p.muzzle.z = lerp(0, HOLD[2] - p.mount.z + BURNER_LENGTH * BURNER_GROWTH - 0.33, tip);

    if (s.death > 0) {
      const give = smooth(clamp01(s.death * 7));
      const fall = clamp01(s.death * 2.2);
      const t = fall * fall;
      const up = Math.sin(fall * Math.PI);
      p.pilot.sx = p.pilot.sy = p.pilot.sz = p.flameL.sz = p.flameR.sz = Math.max(0.0001, 1 - fall * 2);
      if (mech > 0.5) {
        // Knees give way and the burners drop, then it goes over on its back between its own wheels
        p.root.rx = -1.42 * t;
        p.root.y = 0.17 * t;
        p.root.z = 0.2 * t;
        const slump = -0.11 * give;
        for (const n of ENDS) {
          const sideOf = n === 'L' ? 1 : -1;
          leg[n](p, 0.02 * t - slump, 0.05 * give * sideOf + 0.06 * t, (sideOf > 0 ? 0.5 : -0.4) * t);
          p[KNUCKLE[n]].y += slump * 0.3;
          p[KNUCKLE[n]].z += 0.06 * give;
          p[GUN[n]].y += slump;
          p[GUN[n]].rx += 0.25 * give + (sideOf > 0 ? 0.95 : 0.7) * t;
          p[GUN[n]].ry += 0.3 * sideOf * t;
          p[REAR[n]].y += slump;
        }
        p.torso.y += slump;
        p.mount.y += slump;
        p.pelvis.y += slump;
        p.torso.rx += 0.14 * give;
        p.rearL.rz -= 0.75 * t;
        p.rearL.x += 0.12 * t;
        p.rearR.rz += 0.3 * t;
        p.turret.ry = 0.7 * t;
        p.turret.y -= 0.04 * t;
      } else {
        // Thrown over its side onto the roof, wheels in the air, the flame turret torn off beside it
        const over = s.seed < 0.5 ? 1 : -1;
        const roll = clamp01(s.death / 0.34);
        const air = Math.sin(roll * Math.PI);
        const rest = smooth((s.death - 0.3) / 0.14);
        p.root.rz = -over * 2.86 * roll;
        p.root.y = 0.4 * smooth(roll * 1.3) + 0.12 * air;
        p.root.x = -over * 0.1 * roll;
        p.root.ry = over * 0.35 * roll;
        p.torso.sy = 1 - 0.2 * rest;
        p.nose.rx = 0.16 * rest;
        p.mount.x = over * 0.62 * roll;
        p.mount.y = -0.14 * roll;
        p.mount.rz = over * 0.9 * roll;
        p.mount.ry = 0.8 * roll;
        // Two wheels hang bent, one lies beside it
        p.knuckleL.rz = -0.5 * rest;
        p.knuckleR.rz = 0.22 * rest;
        p.rearL.rz = 0.12 * rest;
        p.rearR.rz = 0.75 * rest;
        p.rearR.x = -0.05 * rest;
        p.gunR.rx -= 0.3 * rest;
        p.gunR.ry += 0.5 * rest;
      }
    }
  });
}

/** Turn a place (x, z) about the upright axis of the walker and face the same way. */
function orbit(pose: PartPose, x: number, z: number, yaw: number): void {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const from = z - WAIST_Z;
  pose.x = x * cos + from * sin;
  pose.z = WAIST_Z - x * sin + from * cos;
  pose.ry = yaw;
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
const REAR = { L: 'rearL', R: 'rearR' } as const;
const ENDS = ['L', 'R'] as const;
const FLAME = { L: 'flameL', R: 'flameR' } as const;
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
  // Rear swing arms with coil-overs
  b.add('body', beam([0.11, 0.2, -0.22], [0.29, REAR_R, REAR_Z], 0.05, 0.05, { bevel: 0.012 }), MECH, {}, true);
  b.add('body', beam([0.1, 0.2, -0.43], [0.29, REAR_R, REAR_Z - 0.02], 0.04, 0.04, { bevel: 0.01 }), MECH, {}, true);
  b.add('body', rod([0.12, 0.34, -0.3], [0.28, 0.225, REAR_Z], 0.014), S.steel, {}, true);
  b.add('body', coilSpring([0.13, 0.333, -0.302], [0.25, 0.247, -0.323], 0.026, 0.0065), S.hazard, {}, true);
  // Whip aerial
  b.add('turret', rod([-0.12, 0.6, -0.42], [-0.15, 0.86, -0.5], 0.006, 5, 0.003), DARK);
  b.add('turret', cylinder(0.011, 0.014, 0.03, 8), MECH, { at: [-0.12, 0.6, -0.42] });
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
  b.add('susp', beam([0.09, 0.15, 0.2], [0.225, 0.13, 0.43], 0.034, 0.028, { bevel: 0.007 }), MECH, {}, true);
  b.add('susp', beam([0.08, 0.13, 0.46], [0.225, 0.13, 0.45], 0.03, 0.026, { bevel: 0.007 }), MECH, {}, true);
  b.add('susp', beam([0.085, 0.215, 0.27], [0.225, 0.2, 0.43], 0.026, 0.024, { bevel: 0.006 }), DARK, {}, true);
  b.add('susp', rod([0.085, 0.29, 0.25], [0.215, 0.17, 0.41], 0.012), S.steel, {}, true);
  b.add('susp', coilSpring([0.098, 0.278, 0.266], [0.192, 0.191, 0.382], 0.023, 0.006), S.hazard, {}, true);
  b.add('susp', cylinder(0.026, 0.026, 0.05, 10, 0.006).rotateZ(HALF_PI), DARK, { at: [0.09, 0.15, 0.2] }, true);

  for (const [part, wheel, x, r, z, w] of [['knuckle', 'wheelF', FRONT_X, FRONT_R, FRONT_Z, 0.15], ['rear', 'wheelR', REAR_X, REAR_R, REAR_Z, 0.18]] as const) {
    const [spokes, well] = rim(r * 0.62, w * 0.98, 5);
    const at: Vec3 = [x, r, z];
    b.add(`${wheel}L`, mudTyre(r, w, part === 'rear' ? 11 : 10), S.rubber, { at }, `${wheel}R`);
    // Rear wheels have a dished cap: laid flat, it is the walker's shoulder
    if (part === 'knuckle') b.add(`${wheel}L`, spokes, PALE, { at }, `${wheel}R`);
    else b.add(`${wheel}L`, turned([[0.062, 0.078], [0.108, 0.088], [0.112, 0.094], [0.105, 0.1], [0.05, 0.112], [0.03, 0.118], [0, 0.118]], 18).rotateY(HALF_PI), S.armor, { at }, `${wheel}R`);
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
  b.add('susp', horn([[x - 0.09, FRONT_R, FRONT_Z], [x - 0.092, 0.13, FRONT_Z + 0.12], [x - 0.08, 0.115, FRONT_Z + 0.2]], 0.012, 0.011, 7, 8), PALE, {}, true);
  b.add('susp', horn([[x + 0.096, FRONT_R + 0.02, FRONT_Z - 0.01], [x + 0.1, 0.135, FRONT_Z + 0.12], [x + 0.08, 0.115, FRONT_Z + 0.2]], 0.012, 0.011, 7, 8), PALE, {}, true);
  b.add('susp', cylinder(0.021, 0.021, 0.15, 10, 0.004).rotateZ(HALF_PI), S.hazard, { at: [x, 0.115, FRONT_Z + 0.205] }, true);
  b.add('susp', fuse([-0.08, 0.08].map((dx) => [cylinder(0.0245, 0.0245, 0.018, 10, 0.004).rotateZ(HALF_PI), { at: [x + dx, 0.115, FRONT_Z + 0.205] }])), DARK, {}, true);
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
  b.add('lance', turned([[0.046, 0], [0.042, 0.03], [0.03, 0.04], [0.03, 0.09], [0.036, 0.095], [0.036, 0.115], [0.021, 0.125], [0.019, 0.42]], 14), MECH, { at: [0, y, -0.27] });
  b.add('lance', fuse([0, 1, 2, 3].map((i) => [cylinder(0.029, 0.029, 0.012, 10, 0.003).rotateX(HALF_PI), { at: [0, y, -0.105 + i * 0.026] }])), DARK);
  b.add('lance', turned([[0.019, 0], [0.028, 0.012], [0.028, 0.03], [0.024, 0.04], [0.032, 0.075], [0.046, 0.12], [0.043, 0.128], [0.034, 0.118], [0.02, 0.07], [0, 0.065]], 14), HEAT, { at: [0, y, 0.195] });
  b.add('pilot', turned([[0, 0], [0.012, 0.002], [0.014, 0.016], [0.007, 0.045], [0, 0.07]], 7), PILOT, { at: [0, y, 0.255] });
  // Gas line and igniter under the lance
  b.add('lance', rod([0, y - 0.036, -0.16], [0, y - 0.034, 0.24], 0.0075, 6), S.brass);
  b.add('lance', fuse([0.02, 0.15].map((z) => [block(0.022, 0.048, 0.018, { bevel: 0.004 }), { at: [0, y - 0.02, z] }])), DARK);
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
  b.add('pelvis', block(0.24, 0.1, 0.16, { bevel: 0.02, taper: [0.85, 0.9] }), DARK, { at: up(0, HIP_Y, -0.02) });
  b.add('pelvis', cylinder(0.055, 0.055, 0.38, 14, 0.01).rotateZ(HALF_PI), MECH, { at: up(0, HIP_Y, 0) });
  b.add('pelvis', block(0.13, 0.12, 0.03, { bevel: 0.01, taper: [1.3, 1] }), S.armor, { at: up(0, HIP_Y - 0.045, -0.115), rot: [0.12, 0, 0] });

  // Short, thick legs set wide apart
  b.add('thighL', beam(up(HIP_X, HIP_Y, 0), up(KNEE_X, KNEE[0], KNEE[1]), 0.1, 0.11, { bevel: 0.02 }), MECH, {}, 'thighR');
  b.add('thighL', hull([[-0.06, -0.02], [0.03, -0.045], [0.1, 0.06], [0.09, 0.13], [-0.01, 0.15], [-0.08, 0.1]], 0.14, { bevel: 0.018 }), S.armor, { at: up(KNEE_X, 0.3, 0.045), rot: [0.25, 0, 0] }, 'thighR');
  b.add('thighL', rod(up(0.14, 0.36, 0.05), up(0.17, 0.26, 0.11), 0.014), S.steel, {}, 'thighR');

  b.add('shinL', cylinder(0.052, 0.052, 0.17, 12, 0.01).rotateZ(HALF_PI), DARK, { at: up(KNEE_X + 0.005, KNEE[0], KNEE[1]) }, 'shinR');
  b.add('shinL', beam(up(KNEE_X + 0.005, KNEE[0], KNEE[1]), up(FOOT_X, 0.1, 0), 0.1, 0.1, { bevel: 0.018 }), MECH, {}, 'shinR');
  b.add('shinL', hull([[0.12, 0.31], [0.19, 0.285], [0.19, 0.2], [0.12, 0.09], [0.06, 0.09], [0.09, 0.2]], 0.15, { bevel: 0.014, top: 0.92 }), S.armor, { at: up(KNEE_X + 0.02, 0, 0) }, 'shinR');
  b.add('shinL', hull([[0.17, 0.295], [0.207, 0.28], [0.207, 0.225], [0.17, 0.225]], 0.08, { bevel: 0.007 }), PALE, { at: up(KNEE_X + 0.02, 0, 0) }, 'shinR');
  // Axle that carries the front wheel
  b.add('shinL', cylinder(0.03, 0.03, 0.1, 10, 0.006).rotateZ(HALF_PI), DARK, { at: up(0.32, 0.2, 0.07) }, 'shinR');

  b.add('footL', cylinder(0.042, 0.042, 0.15, 10, 0.008).rotateZ(HALF_PI), DARK, { at: up(FOOT_X, 0.1, 0) }, 'footR');
  b.add('footL', hull([[-0.12, 0], [0.09, 0], [0.09, 0.05], [0.03, 0.105], [-0.06, 0.1], [-0.13, 0.05]], 0.17, { bevel: 0.016, top: 0.82 }), S.hull, { at: up(FOOT_X, 0, 0) }, 'footR');
  b.add('footL', fuse([-0.045, 0.045].map((x) => [hull([[0.07, 0], [0.19, 0], [0.2, 0.03], [0.15, 0.068], [0.07, 0.074]], 0.078, { bevel: 0.01, front: 0.85 }), { at: up(FOOT_X + x, 0, 0) }])), TOECAP, {}, 'footR');
}

/** The two burners, modelled as the afterburners of the car: they point backwards and lie against the engine. */
function burners(b: ModelBuilder): void {
  const G = 'gunL';
  const at = BURNER_AT;
  const back: Vec3 = [Math.PI, 0, 0];
  const add = (shape: ReturnType<typeof turned>, surface: typeof DARK): void => { b.add(G, shape, surface, { at, rot: back }, 'gunR'); };
  // Trunnion into the hull, pressure breech in the colour of the side, valve collar
  b.add(G, cylinder(0.026, 0.026, 0.1, 12, 0.005).rotateZ(HALF_PI), DARK, { at: [at[0] - 0.045, at[1], at[2]] }, 'gunR');
  add(turned([[0, -0.045], [0.022, -0.044], [0.04, -0.03], [0.05, -0.008], [0.052, 0.01], [0.052, 0.075], [0.046, 0.084]], 18), S.armor);
  add(turned([[0.052, 0.012], [0.0555, 0.015], [0.0555, 0.027], [0.052, 0.03]], 18), PALE);
  add(turned([[0.044, 0.082], [0.058, 0.084], [0.06, 0.088], [0.06, 0.1], [0.056, 0.104], [0.044, 0.104]], 18), S.hazard);
  // Heat jacket: a glowing core behind copper staves
  add(turned([[0.043, 0.1], [0.045, 0.21]], 14), CORE);
  add(turned([[0.044, 0.102], [0.055, 0.104], [0.056, 0.12], [0.045, 0.122]], 18), COPPER);
  const stave = hull([[0.116, -0.0045], [0.216, -0.0045], [0.216, 0.0045], [0.116, 0.0045]], 0.031, { bevel: 0.003, top: 0.9 });
  add(fuse(Array.from({ length: 6 }, (_, i) => {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    return [stave, { at: [Math.sin(a) * 0.0505, Math.cos(a) * 0.0505, 0], rot: [0, 0, -a] }] as const;
  })), COPPER);
  add(turned([[0.045, 0.158], [0.0565, 0.16], [0.0565, 0.172], [0.045, 0.174]], 18), SCORCHED);
  // Bell: wide, sooty at the lip, hot in the throat
  add(turned([[0.045, 0.206], [0.054, 0.208], [0.056, 0.222], [0.061, 0.245], [0.074, 0.284], [0.079, 0.292]], 18), COPPER);
  add(turned([[0.076, 0.286], [0.083, 0.29], [0.084, 0.304], [0.079, BURNER_LENGTH], [0.071, 0.306], [0.062, 0.268]], 18), SCORCHED);
  add(turned([[0.066, 0.276], [0.05, 0.235], [0, 0.222]], 14), THROAT);
  b.add(G, fuse([0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2;
    return [block(0.012, 0.012, 0.05, { bevel: 0.003 }), { at: [at[0] + Math.sin(a) * 0.072, at[1] + Math.cos(a) * 0.072, at[2] - 0.262], rot: [Math.cos(a) * 0.3, -Math.sin(a) * 0.3, 0] }] as const;
  })), DARK, {}, 'gunR');
  b.add('flameL', turned([[0, 0], [0.038, 0.01], [0.044, 0.05], [0.027, 0.115], [0, 0.18]], 9), BURNER, { at: [at[0], at[1], at[2] - 0.24], rot: back }, 'flameR');
}
