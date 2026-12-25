import { block, clamp01, coil, cylinder, horn, lerp, ModelBuilder, recoil, S, smooth, tint, type Model, type PartPose, type Poses, type Vec3 } from '../../kit';
import { beam, bolts, box, DARK, fuse, HALF_PI, hull, louvres, MECH, PALE, rod, turned } from './parts';
import { bump, Ride } from './ride';
import { bezel, coilSpring, framework, guard, loft, lug, mudTyre, rim } from './wheels';

/** Missile bodies: the lightest thing on the machine, so that the load shows from far away. */
const ROUND = tint(S.hull, 0xdcd6c6, { metal: 0.08, rough: 0.5, wear: 0.25 });
const WARHEAD = tint(S.hazard, 0xe2401c, { glow: 0.22, rough: 0.4, wear: 0.15 });
const VISOR = tint(S.visor, 0xc4540f, { glow: 0.22, metal: 0.3, rough: 0.08 });
const LOCK = tint(S.lightRed, 0xff2a14, { glow: 1.8 });
const BARE = tint(S.hull, 0x737a81, { metal: 0.45, wear: 0.85 });

const R = 0.185;
const W = 0.17;
const AXLE_X = 0.42;
const FRONT_Z = 0.41;
const BACK_Z = -0.39;
/** Trunnion the launchers tilt about, and the middle of the left launcher. */
const ARM_Y = 0.6;
const POD_X = 0.345;
/** The two rails on top of a launcher; the inner round is the next to go. */
const RAIL_Y = 0.688;
const RAIL_IN = POD_X - 0.05;
const RAIL_OUT = POD_X + 0.05;
const TIP_Z = 0.36;
/** How far the turret is sunk into its ring. */
const SEAT = -0.045;

/**
 * Missile raider: a low wedge on four armoured wheels. The driver sits in a glazed cabin in the middle and turns with two launchers
 * that hang on arms beside it, their big rounds lying in open cradles.
 */
export function cyclone(): Model {
  const b = new ModelBuilder();
  b.part('root')
    .part('chassis', [0, 0.26, 0], 'root')
    .part('fan', [0, 0.42, -0.42], 'chassis')
    .part('turret', [0, 0.44, 0], 'chassis')
    .part('podL', [POD_X, ARM_Y, -0.02], 'turret')
    .part('podR', [-POD_X, ARM_Y, -0.02], 'turret')
    .part('roundL', [RAIL_IN, RAIL_Y, -0.3], 'podL')
    .part('roundR', [-RAIL_IN, RAIL_Y, -0.3], 'podR')
    .part('muzzle', [0, RAIL_Y, TIP_Z], 'turret')
    .part('aerial', [-0.1, 0.66, -0.24], 'turret');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    for (const [end, z] of [['F', FRONT_Z], ['B', BACK_Z]] as const) {
      b.part(`arm${end}${n}`, [0.15 * side, 0.27, z * 0.55], 'chassis')
        .part(`leg${end}${n}`, [AXLE_X * side, R, z], 'root')
        .part(`wheel${end}${n}`, [AXLE_X * side, R, z], `leg${end}${n}`);
    }
  }

  chassis(b);
  corners(b);
  cabin(b);
  pods(b);

  const ride = new Ride({ squat: 2.1, lean: 0.15, slip: 0.1, frequency: 1.9, damping: 0.32 });

  return b.build({
    height: 0.88, radius: 0.7,
    muzzles: [{ part: 'muzzle', at: [0, RAIL_Y, TIP_Z] }],
    exhausts: [{ part: 'chassis', at: [0.13, 0.36, -0.64] }, { part: 'chassis', at: [-0.13, 0.36, -0.64] }],
  }, (p, s) => {
    ride.step(s);
    const move = s.move;
    const still = 1 - move;
    const ready = s.combat;
    const aim = s.aim * ready;
    const steer = Math.max(-1, Math.min(1, s.turn * 0.3));
    // Launchers fire in turn
    const side = Math.round((s.time - s.sinceAttack) / s.attackPeriod) % 2 === 0 ? 1 : -1;
    const draw = coil(s, 0.14);
    const push = recoil(s, 0.42);
    const since = s.sinceAttack - s.contactAt;

    // ---- Hull on its springs; rear wheels meet every stone after the front ones
    const d = s.stride + s.seed * 23;
    const fl = bump(d) * move;
    const fr = bump(d + 4.1) * move;
    const bl = bump(d - FRONT_Z + BACK_Z) * move;
    const br = bump(d + 4.1 - FRONT_Z + BACK_Z) * move;
    const cos = Math.cos(aim);
    const sin = Math.sin(aim);
    const pitch = ride.pitch - (fl + fr - bl - br) * 0.4 + Math.sin(s.stride * 3.7) * 0.007 * move - push * 0.11 * cos + draw * 0.035 * cos;
    const roll = ride.roll + (fl + bl - fr - br) * 0.45 + push * 0.115 * sin - draw * 0.035 * sin + push * 0.02 * side;
    const float = (fl + fr + bl + br) * 0.3 - push * 0.012 + Math.sin(s.time * 27) * 0.0011;
    p.root.ry = ride.slip;
    p.chassis.y = float;
    p.chassis.rx = pitch;
    p.chassis.rz = roll;
    p.fan.ry = s.time * 9 + s.stride * 6;

    // Waiting, the crew searches: cabin first, launchers one after the other
    const scan = s.time * 0.42 + s.seed * 15;
    const look = Math.max(-1, Math.min(1, Math.sin(scan) * 1.6));
    const idle = (1 - ready) * still;
    p.turret.ry = aim + look * 0.42 * idle - ride.slip * 0.6 * (1 - ready) - push * 0.12 * side;
    p.turret.y = SEAT - push * 0.006;
    p.turret.x = -push * 0.08 * sin;
    p.turret.z = -push * 0.08 * cos;

    // Carried level and low while driving, raised a little at rest, laid on the target in a fight
    const stow = 0.05 * move * (1 - ready);
    const test = Math.sin(s.time * 0.9 + s.seed * 7);
    pod(p.podL, side > 0 ? 1 : 0, draw, push, stow - idle * (0.1 + 0.09 * Math.max(0, test)) - 0.04 * ready - pitch * 0.5 * move, ride.roll);
    pod(p.podR, side > 0 ? 0 : 1, draw, push, stow - idle * (0.1 + 0.09 * Math.max(0, -test)) - 0.04 * ready - pitch * 0.5 * move, ride.roll);

    // The fired round is gone at once; the next one runs forward on the rail and stops with a jerk
    round(p.roundL, side > 0 ? since : 9, s.attackPeriod);
    round(p.roundR, side > 0 ? 9 : since, s.attackPeriod);
    p.muzzle.x = RAIL_IN * side;
    p.muzzle.y = 0.012 * ready;

    p.aerial.rx = -0.16 * move - ride.pitch * 2 + Math.sin(s.time * 7 + s.seed * 5) * 0.03 * (0.3 + move) + push * 0.22 * Math.cos(s.sinceAttack * 38);
    p.aerial.rz = -ride.roll * 1.4 + Math.sin(s.time * 5.3) * 0.03 * (0.3 + move);

    corner(p.legFL, p.wheelFL, p.armFL, s.stride, steer * 0.42, fl, float, pitch, roll, 1, FRONT_Z);
    corner(p.legFR, p.wheelFR, p.armFR, s.stride, steer * 0.42, fr, float, pitch, roll, -1, FRONT_Z);
    corner(p.legBL, p.wheelBL, p.armBL, s.stride, steer * -0.24, bl, float, pitch, roll, 1, BACK_Z);
    corner(p.legBR, p.wheelBR, p.armBR, s.stride, steer * -0.24, br, float, pitch, roll, -1, BACK_Z);

    if (s.death > 0) wreck(p, s.death, s.seed);
  });
}

/** The axles break and the wheels fall flat; the launcher is blown over the back and lies on its head behind the hull. */
function wreck(p: Poses, death: number, seed: number): void {
  const side = seed < 0.5 ? 1 : -1;
  const drop = clamp01(death / 0.09) ** 2;
  const t = smooth((death - 0.02) / 0.28);
  const fly = clamp01(death / 0.36);
  const hop = Math.sin(fly * Math.PI);
  const { chassis, turret } = p;
  chassis.y = -0.13 * drop;
  chassis.rz = side * 0.16 * t;
  chassis.rx = -0.03 * t;
  turret.x = side * 0.1 * fly;
  turret.y = SEAT + 0.4 * hop - (SEAT + 0.17) * fly;
  turret.z = -0.5 * fly;
  turret.rx = -2.75 * fly;
  turret.ry *= 1 - fly;
  turret.rz = side * 0.2 * fly;
  p.podL.rx = p.podR.rx = 0;
  p.podL.rz = 0.35 * fly;
  p.podR.rz = -0.12 * fly;
  p.podL.x = 0.05 * fly;
  p.podL.z = 0.12 * fly;
  p.aerial.rx = -1.3 * t;
  for (let i = 0; i < 4; i++) {
    const [name, own] = CORNERS[i];
    const flat = i === 0 || i === 3 ? 1 : 0.45;
    const leg = p[name];
    leg.x += own * 0.13 * flat * t;
    leg.y = -0.09 * flat * t + 0.12 * hop * flat;
    leg.z += (i < 2 ? 0.06 : -0.05) * flat * t;
    leg.rx = 0;
    leg.ry *= 1 - t;
    leg.rz = own * 1.35 * flat * t;
  }
}

const CORNERS = [['legFL', 1], ['legFR', -1], ['legBL', 1], ['legBR', -1]] as const;

/** A launcher leans in before its shot, jumps back on its slide and settles. */
function pod(pose: PartPose, firing: number, draw: number, push: number, tilt: number, roll: number): void {
  pose.rx = tilt + firing * (0.09 * draw - 0.24 * push);
  pose.z = firing * (0.07 * draw - 0.24 * push);
  pose.rz = -roll * 0.25;
}

function round(pose: PartPose, since: number, period: number): void {
  if (since < 0 || since > 2) return;
  const t = since / Math.max(0.2, period);
  if (t < 0.3) { pose.sx = pose.sy = pose.sz = 0.0001; return; }
  const run = smooth((t - 0.3) / 0.34);
  // Comes out of the magazine at the back of the rail
  pose.sz = lerp(0.12, 1, run);
  pose.sx = pose.sy = lerp(0.8, 1, run);
}

function corner(leg: PartPose, wheel: PartPose, arm: PartPose, stride: number, steer: number, bumpHere: number, float: number, pitch: number, roll: number, side: number, z: number): void {
  leg.y = bumpHere;
  leg.ry = steer;
  wheel.rx = stride / R;
  // The arm bridges hull and wheel, whatever the hull does
  const hullRise = float - pitch * z * 0.55 + roll * 0.15 * side;
  arm.rx = ((hullRise - bumpHere) / (0.45 * Math.abs(z))) * Math.sign(z) - pitch;
  arm.rz = -roll;
}

function chassis(b: ModelBuilder): void {
  const C = 'chassis';
  // Keel and tub
  b.add(C, hull([[-0.6, 0.24], [-0.52, 0.15], [0.42, 0.13], [0.56, 0.17], [0.5, 0.27], [0.1, 0.36], [-0.56, 0.36]], 0.34, { bevel: 0.02, top: 0.94, front: 0.86 }), DARK);
  // Glacis: one long blade from the cabin down to the chin, cut into three plates
  b.add(C, hull([[0.42, 0.25], [0.66, 0.165], [0.69, 0.18], [0.66, 0.215], [0.44, 0.305]], 0.4, { bevel: 0.012, front: 0.62 }), S.armor);
  b.add(C, hull([[0.22, 0.3], [0.41, 0.25], [0.43, 0.3], [0.38, 0.33], [0.22, 0.375]], 0.4, { bevel: 0.012, front: 0.94 }), S.armor);
  b.add(C, hull([[0.3, 0.33], [0.6, 0.215], [0.63, 0.22], [0.58, 0.26], [0.32, 0.37]], 0.1, { bevel: 0.01, front: 0.75 }), BARE);
  b.add(C, box(0.05, 0.006, 0.12), DARK, { at: [0, 0.336, 0.44], rot: [0.37, 0, 0] });
  // Chin ram with tow eyes
  b.add(C, hull([[0.5, 0.1], [0.64, 0.105], [0.72, 0.135], [0.7, 0.17], [0.52, 0.18]], 0.3, { bevel: 0.014, front: 0.72 }), PALE);
  b.add(C, fuse([-0.07, 0, 0.07].map((x) => [box(0.035, 0.03, 0.02), { at: [x, 0.138, 0.707] }])), S.frame);
  // Narrow slanted lamps under a brow
  b.add(C, block(0.1, 0.03, 0.05, { bevel: 0.008 }), DARK, { at: [0.135, 0.234, 0.596], rot: [0.35, 0.28, -0.28] }, true);
  b.add(C, block(0.08, 0.016, 0.03, { bevel: 0.004 }), S.lightWarm, { at: [0.137, 0.235, 0.61], rot: [0.35, 0.28, -0.28] }, true);

  // Sponsons fill the flanks between the wheels: step, vents, fuel filler
  b.add(C, hull([[-0.2, 0.2], [-0.13, 0.14], [0.14, 0.14], [0.21, 0.2], [0.15, 0.36], [-0.15, 0.37]], 0.2, { bevel: 0.016, top: 0.72 }), S.armorDark, { at: [0.27, 0, 0.005] }, true);
  b.add(C, hull([[-0.13, 0.21], [0.13, 0.21], [0.095, 0.31], [-0.1, 0.315]], 0.018, { bevel: 0.006 }), BARE, { at: [0.359, 0, 0.005], rot: [0, 0, 0] }, true);
  b.add(C, fuse([-1, 0, 1].map((i) => [box(0.012, 0.055, 0.02), { at: [0.37, 0.262, 0.045 + i * 0.036], rot: [0.35, 0, 0] }])), S.frame, {}, true);
  b.add(C, block(0.05, 0.016, 0.24, { bevel: 0.005 }), S.hazard, { at: [0.365, 0.15, 0] }, true);
  b.add(C, cylinder(0.032, 0.036, 0.02, 10, 0.004), MECH, { at: [0.3, 0.375, -0.09] }, true);

  // Engine deck: cooling fan under a guard, silencers, tail plate
  b.add(C, hull([[-0.62, 0.22], [-0.56, 0.17], [-0.24, 0.3], [-0.22, 0.37], [-0.3, 0.41], [-0.56, 0.39], [-0.63, 0.33]], 0.36, { bevel: 0.018, top: 0.86 }), tint(S.hull, 0x4b525c, { metal: 0.4, wear: 0.8 }));
  b.add(C, turned([[0.112, 0], [0.128, 0.004], [0.128, 0.026], [0.118, 0.034], [0.104, 0.03], [0.1, 0.006], [0, 0.006]], 18).rotateX(-HALF_PI), DARK, { at: [0, 0.395, -0.42] });
  b.add('fan', fuse([
    ...[0, 1, 2, 3, 4, 5].map((i) => [box(0.04, 0.005, 0.066), { at: [Math.sin(i * 1.047) * 0.058, 0.415, Math.cos(i * 1.047) * 0.058], rot: [0, i * 1.047, 0.45] }] as const),
    [cylinder(0.022, 0.026, 0.024, 8, 0.004), { at: [0, 0.416, -0.0] }],
  ]), MECH, { at: [0, 0, -0.42] });
  b.add(C, fuse([[box(0.24, 0.006, 0.01), { at: [0, 0.431, -0.42] }], [box(0.01, 0.006, 0.24), { at: [0, 0.431, -0.42] }]]), BARE);
  b.add(C, hull([[-0.56, 0.36], [-0.3, 0.375], [-0.29, 0.415], [-0.36, 0.425], [-0.55, 0.405]], 0.05, { bevel: 0.01 }), S.armor, { at: [0.135, 0.004, 0] }, true);
  b.add(C, turned([[0.02, 0], [0.036, 0.004], [0.038, 0.13], [0.032, 0.138], [0.028, 0.05], [0, 0.05]], 12), MECH, { at: [0.13, 0.345, -0.52], rot: [Math.PI - 0.06, 0, 0] }, true);
  b.add(C, fuse([0, 1, 2].map((i) => [box(0.13, 0.012, 0.014), { at: [0, 0.27 + i * 0.03, -0.633 + Math.abs(i - 1) * 0.006] }])), S.frame);
  b.add(C, block(0.05, 0.018, 0.012, { bevel: 0.004 }), S.lightRed, { at: [0.115, 0.262, -0.624] }, true);

  // Slewing ring
  b.add(C, cylinder(0.185, 0.2, 0.05, 22, 0.01), DARK, { at: [0, 0.39, 0] });
  b.add(C, bolts(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return [Math.sin(a) * 0.176, 0.417, Math.cos(a) * 0.176] as const;
  }), 0.009), MECH);
}

function corners(b: ModelBuilder): void {
  const [spokes, well] = rim(R * 0.6, W * 0.96, 6);
  const tyre = mudTyre(R, W, 11);
  for (const [end, z, f] of [['F', FRONT_Z, 1], ['B', BACK_Z, -1]] as const) {
    const x = AXLE_X;
    const at: Vec3 = [x, R, z];
    const w = `wheel${end}L`;
    const wr = `wheel${end}R`;
    b.add(w, tyre, S.rubber, { at }, wr);
    b.add(w, spokes, BARE, { at }, wr);
    b.add(w, well, DARK, { at }, wr);

    // Swing arm with a round knuckle and a coil-over
    const a = `arm${end}L`;
    const ar = `arm${end}R`;
    const root: Vec3 = [0.15, 0.27, z * 0.55];
    const inner = x - W / 2;
    const elbow: Vec3 = [inner - 0.012, R + 0.01, z - 0.02 * f];
    b.add(a, cylinder(0.048, 0.048, 0.07, 12, 0.008).rotateZ(HALF_PI), MECH, { at: root }, ar);
    b.add(a, beam(root, elbow, 0.05, 0.06, { bevel: 0.012 }), BARE, {}, ar);
    b.add(a, rod([0.17, 0.315, z * 0.58], [elbow[0], elbow[1] + 0.03, elbow[2]], 0.012, 6), S.steel, {}, ar);
    b.add(a, coilSpring([0.2, 0.31, z * 0.66], [elbow[0] - 0.012, elbow[1] + 0.055, elbow[2]], 0.025, 0.007), S.hazard, {}, ar);

    // Mudguard cut low over the trailing half, with a cheek plate that leaves tread and rim in view
    const l = `leg${end}L`;
    const lr = `leg${end}R`;
    const outer = x + W / 2 + 0.018;
    const q = (points: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> => points.map(([dz, dy]) => [z + dz * f, R + dy]);
    b.add(l, cylinder(0.055, 0.055, 0.035, 12, 0.007).rotateZ(HALF_PI), DARK, { at: [inner + 0.008, R, z] }, lr);
    b.add(l, guard(R + 0.014, R + 0.034, f > 0 ? -1.5 : -0.3, f > 0 ? 0.3 : 1.5, W * 0.86, 6), DARK, { at: [x + 0.012, R, z] }, lr);
    b.add(l, guard(R + 0.032, R + 0.05, f > 0 ? -1.3 : -0.16, f > 0 ? 0.16 : 1.3, W * 0.6, 5), S.armor, { at: [x + 0.026, R, z] }, lr);
    b.add(l, hull(q([[-0.215, 0.0], [-0.205, 0.1], [-0.12, 0.2], [0.02, 0.218], [0.07, 0.185], [0.03, 0.14], [-0.07, 0.115], [-0.13, 0.04], [-0.15, -0.02], [-0.19, -0.03]]), 0.03, { bevel: 0.009 }), S.armor, { at: [outer, 0, 0] }, lr);
    b.add(l, fuse([0, 1, 2].map((i) => [box(0.01, 0.036, 0.012), { at: [outer + 0.013, R + 0.155 - i * 0.018, z + (-0.075 - i * 0.024) * f], rot: [0.75 * f, 0, 0] }])), S.frame, {}, lr);
    b.add(l, beam([inner, R, z], [inner + 0.01, R + 0.205, z - 0.04 * f], 0.022, 0.045, { bevel: 0.005 }), MECH, {}, lr);
  }
}

function cabin(b: ModelBuilder): void {
  const T = 'turret';
  b.add(T, cylinder(0.15, 0.17, 0.045, 20, 0.01), MECH, { at: [0, 0.437, 0] });
  // Cabin: a glass wedge from chin to crown between two armoured cheeks
  b.add(T, hull([[-0.26, 0.45], [0.27, 0.45], [0.29, 0.48], [0.2, 0.575], [0.09, 0.665], [-0.03, 0.71], [-0.2, 0.68], [-0.27, 0.56]], 0.235, { bevel: 0.022, top: 0.8 }), S.hull);
  const glass = ([[-0.05, 0.708, 0.1], [0.03, 0.69, 0.1], [0.11, 0.645, 0.098], [0.19, 0.578, 0.09], [0.25, 0.51, 0.076], [0.282, 0.455, 0.06]] as const)
    .map(([z, y, w]) => [1, 0.62, 0.22, -0.22, -0.62, -1].map((u) => [u * w, y + 0.034 * (1 - u * u), z] as const));
  b.add(T, loft(glass), VISOR);
  b.add(T, framework(glass, [], [1, 3], 0.009), DARK);
  const cheek: ReadonlyArray<readonly [number, number]> = [[-0.13, 0.715], [-0.03, 0.75], [0.09, 0.705], [0.21, 0.61], [0.31, 0.5], [0.3, 0.45], [0.2, 0.45], [0.15, 0.545], [0.04, 0.63], [-0.13, 0.65]];
  b.add(T, hull(cheek, 0.034, { bevel: 0.009 }), S.armor, { at: [0.107, 0, 0] }, true);
  b.add(T, bolts([[0, 0, 0]], 0.01), DARK, { at: [0.107, 0.672, 0.135], rot: [0.62, 0, 0] }, true);
  // Side window, brow with the lock-on eye, chin
  b.add(T, hull([[-0.03, 0.55], [0.13, 0.52], [0.1, 0.6], [0.0, 0.635]], 0.012, { bevel: 0.004 }), tint(S.glass, 0x16405c), { at: [0.131, 0, 0], rot: [0, -0.06, 0.03] }, true);
  b.add(T, hull([[0.22, 0.45], [0.31, 0.45], [0.33, 0.475], [0.3, 0.505], [0.22, 0.51]], 0.15, { bevel: 0.01, front: 0.8 }), DARK);
  b.add(T, block(0.07, 0.014, 0.01, { bevel: 0.003 }), LOCK, { at: [0, 0.479, 0.328] });
  // Armoured spine behind the glass: hatch, vents
  b.add(T, hull([[-0.27, 0.5], [-0.23, 0.63], [-0.13, 0.72], [-0.05, 0.728], [-0.06, 0.755], [-0.16, 0.75], [-0.27, 0.66], [-0.31, 0.52]], 0.15, { bevel: 0.012, top: 0.85 }), S.armor);
  b.add(T, louvres(0.1, 0.1, 4, 0.02), S.frame, { at: [0, 0.708, -0.222], rot: [-0.68, 0, 0] });

  // Shoulder arms: cross-shaft, cast bracket and hydraulic ram out to each launcher
  b.add(T, cylinder(0.05, 0.05, 0.5, 14, 0.008).rotateZ(HALF_PI), DARK, { at: [0, ARM_Y, -0.02] });
  b.add(T, hull([[-0.13, 0.5], [0.07, 0.5], [0.075, 0.6], [0.02, 0.672], [-0.08, 0.672], [-0.14, 0.6]], 0.06, { bevel: 0.013 }), BARE, { at: [0.17, 0, 0] }, true);
  b.add(T, turned([[0.07, 0], [0.078, 0.006], [0.078, 0.024], [0.06, 0.032], [0.05, 0.022], [0, 0.022]], 16).rotateY(HALF_PI), MECH, { at: [0.2, ARM_Y, -0.02] }, true);
  b.add(T, rod([0.15, 0.48, -0.14], [0.25, 0.52, -0.2], 0.017, 7), S.hazard, {}, true);
  b.add(T, horn([[0.1, 0.52, -0.23], [0.15, 0.49, -0.29], [0.22, 0.51, -0.27], [0.25, 0.54, -0.22]], 0.014, 0.014, 6, 8), S.rubber, {}, true);
  // Aerial
  b.add(T, cylinder(0.018, 0.022, 0.04, 8, 0.004), DARK, { at: [-0.1, 0.655, -0.24] });
  b.add('aerial', rod([-0.1, 0.66, -0.24], [-0.1, 0.99, -0.27], 0.0065, 5, 0.004), DARK);
  b.add('aerial', cylinder(0.011, 0.011, 0.07, 7, 0.002), S.armor, { at: [-0.1, 0.95, -0.2655], rot: [-0.09, 0, 0] });
}

/** Big missile on its rail: pale body, dark band, red nose, four fins. Nose forward, tail at `tail`. */
function missile(): ReadonlyArray<readonly [ReturnType<typeof turned>, typeof ROUND]> {
  const r = 0.041;
  const tail = -0.3;
  return [
    [turned([[0, tail + 0.02], [r, tail + 0.02], [r, 0.16], [r * 0.97, 0.2]], 12), ROUND],
    [turned([[r * 0.97, 0.2], [r * 0.86, 0.265], [r * 0.55, 0.325], [0.006, TIP_Z], [0, TIP_Z]], 12), WARHEAD],
    [fuse([[turned([[r, 0.135], [r * 1.09, 0.14], [r * 1.09, 0.16], [r, 0.165]], 12)], [turned([[r, -0.12], [r * 1.05, -0.118], [r * 1.05, -0.09], [r, -0.088]], 12)],
      [turned([[r * 0.7, tail], [r * 0.78, tail + 0.02]], 10)]]), DARK],
    [fuse([0.785, 2.356, 3.927, 5.498].map((a) => [hull([[tail - 0.005, 0], [tail + 0.09, 0], [tail + 0.04, 0.034], [tail - 0.005, 0.034]], 0.009, { bevel: 0.002 }), { at: [Math.sin(a) * r * 0.95, Math.cos(a) * r * 0.95, 0], rot: [0, 0, -a] }])), WARHEAD],
  ];
}

function pods(b: ModelBuilder): void {
  const P = 'podL';
  const Q = 'podR';
  const x = POD_X;
  // Magazine under the rails, trunnion on the inside
  b.add(P, hull([[-0.31, 0.5], [-0.25, 0.465], [0.2, 0.465], [0.25, 0.49], [0.23, 0.615], [-0.31, 0.62]], 0.2, { bevel: 0.016 }), DARK, { at: [x, 0, 0] }, Q);
  b.add(P, cylinder(0.062, 0.062, 0.04, 16, 0.008).rotateZ(HALF_PI), BARE, { at: [0.238, ARM_Y, -0.02] }, Q);
  // Three short tubes in the face of the magazine
  const tubes = [-0.058, 0, 0.058];
  const face: ReadonlyArray<readonly [number, number]> = [[-0.1, -0.05], [-0.078, -0.07], [0.078, -0.07], [0.1, -0.05], [0.1, 0.05], [0.078, 0.07], [-0.078, 0.07], [-0.1, 0.05]];
  b.add(P, bezel(face.map(([px, py]) => [px * 1.09, py * 1.12] as const), face.map(([px, py]) => [px * 0.9, py * 0.82] as const), 0.07, 0.008), BARE, { at: [x, 0.54, 0.25], rot: [-0.1, 0, 0] }, Q);
  b.add(P, fuse(tubes.map((dx) => [turned([[0.02, -0.02], [0.026, -0.02], [0.026, 0.02], [0.021, 0.02]], 9), { at: [x + dx, 0.54, 0.26] }])), MECH, {}, Q);
  b.add(P, fuse(tubes.map((dx) => [turned([[0.018, 0], [0.014, 0.018], [0, 0.034]], 8), { at: [x + dx, 0.54, 0.248] }])), WARHEAD, {}, Q);

  // Open cradle: floor, keel between the rounds, three hoops
  b.add(P, block(0.2, 0.02, 0.5, { bevel: 0.005 }), BARE, { at: [x, 0.633, -0.03] }, Q);
  b.add(P, block(0.014, 0.05, 0.46, { bevel: 0.004 }), DARK, { at: [x, 0.66, -0.04] }, Q);
  b.add(P, fuse([-0.18, 0.09].flatMap((z) => [RAIL_IN, RAIL_OUT].map((rx) => [guard(0.043, 0.052, -1.35, 1.35, 0.026, 5).rotateY(HALF_PI), { at: [rx, RAIL_Y, z] }] as const))), MECH, {}, Q);
  // Armoured cheeks: high outside, low inside, so the load shows from above
  b.add(P, hull([[-0.34, 0.53], [-0.27, 0.455], [0.17, 0.45], [0.27, 0.485], [0.285, 0.54], [0.2, 0.675], [0.12, 0.715], [-0.2, 0.72], [-0.33, 0.67]], 0.034, { bevel: 0.011 }), S.armor, { at: [x + 0.12, 0, 0] }, Q);
  b.add(P, hull([[-0.3, 0.5], [-0.12, 0.5], [-0.12, 0.665], [-0.29, 0.655]], 0.024, { bevel: 0.008 }), S.armor, { at: [x - 0.112, 0, 0] }, Q);
  b.add(P, hull([[0.09, 0.49], [0.22, 0.5], [0.22, 0.56], [0.13, 0.655], [0.09, 0.66]], 0.024, { bevel: 0.008 }), S.armor, { at: [x - 0.112, 0, 0] }, Q);
  b.add(P, hull([[-0.2, 0.535], [0.12, 0.525], [0.17, 0.565], [0.09, 0.64], [-0.17, 0.645], [-0.22, 0.6]], 0.016, { bevel: 0.006 }), BARE, { at: [x + 0.139, 0, 0] }, Q);
  b.add(P, fuse([0, 1, 2].map((i) => [box(0.01, 0.055, 0.016), { at: [x + 0.148, 0.588, -0.05 - i * 0.034], rot: [0.4, 0, 0] }])), S.frame, {}, Q);
  b.add(P, box(0.01, 0.03, 0.07), S.hazard, { at: [x + 0.147, 0.578, 0.075] }, Q);
  b.add(P, fuse([[lug(0.02, 0.01, 0.02), { at: [x + 0.137, 0.69, 0.08], rot: [0, 0, -HALF_PI] }], [lug(0.02, 0.01, 0.02), { at: [x + 0.137, 0.69, -0.27], rot: [0, 0, -HALF_PI] }]]), DARK, {}, Q);

  // Tail: blast shield and the hood the next rounds come out of
  b.add(P, hull([[-0.4, 0.55], [-0.35, 0.5], [-0.29, 0.5], [-0.27, 0.68], [-0.3, 0.745], [-0.37, 0.735], [-0.41, 0.68]], 0.21, { bevel: 0.014, top: 0.88 }), S.hull, { at: [x, 0, 0] }, Q);
  b.add(P, fuse([0, 1, 2].map((i) => [box(0.14, 0.02, 0.014), { at: [x, 0.575 + i * 0.04, -0.412 + i * 0.001], rot: [0.5, 0, 0] }])), S.frame, {}, Q);
  b.add(P, block(0.1, 0.012, 0.03, { bevel: 0.004 }), S.hazard, { at: [x, 0.747, -0.325], rot: [-0.1, 0, 0] }, Q);
  b.add(P, block(0.03, 0.014, 0.014, { bevel: 0.004 }), LOCK, { at: [x + 0.07, 0.727, -0.392], rot: [0.3, 0, 0] }, Q);

  for (const [geometry, surface] of missile()) {
    b.add(P, geometry, surface, { at: [RAIL_OUT, RAIL_Y, 0] }, Q);
    b.add('roundL', geometry, surface, { at: [RAIL_IN, RAIL_Y, 0] }, 'roundR');
  }
}
