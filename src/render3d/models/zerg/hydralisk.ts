import {
  ball, blendAll, blow, carve, chain, coil, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, recoil, S, sculpt, smooth, sphere, tint,
  type Model, type Poses, type Surface, type Vec3,
} from '../../kit';
import { burrow, mix } from './anatomy';
import { bladeSection, brokenGround, horned, loft, plateOf } from './carapace';

/** Sinew between the plates; carries the owner's colour. */
const SINEW = tint(S.flesh, 0x7a3a4c, { team: 0.62, rough: 0.4 });
const SINEW_DARK = tint(S.fleshDark, 0x40202c, { team: 0.35, rough: 0.45 });
const HIDE = tint(S.flesh, 0x6e4a34);
const SHELL = tint(S.chitin, 0x694329);
const SHELL_DARK = tint(S.chitin, 0x3a251c);
const SHELL_LIGHT = tint(S.chitin, 0x8a6240);
/** Crest and back in the owner's colour: a warm, pale base keeps it bright. */
const CREST = tint(S.chitinTeam, 0xd09488, { team: 0.94, rough: 0.44 });
const CREST_DARK = tint(S.chitinTeam, 0x74403c, { team: 0.88, rough: 0.5 });
const BELLY_SKIN = tint(S.chitin, 0xac8660, { rough: 0.6 });
const HORN = tint(S.chitin, 0xcdb184, { rough: 0.4 });
/** Blades and teeth. */
const KNUCKLE = tint(S.bone, 0x6b4730, { rough: 0.38 });
const IVORY = tint(S.bone, 0xe9dcba, { rough: 0.26 });
const EYE = tint(S.eye, 0xffa51e, { glow: 1.7 });
/** Wet bed the needles grow from. */
const BILE = tint(S.fleshDark, 0xa8482c, { glow: 0.22, rough: 0.3 });
const GUM = tint(S.fleshDark, 0x5a2228, { detail: S.bone.detail, rough: 0.25 });

/** Tail on the ground, from under the torso to the tip: x, y, z, radius. The bends swing out far enough to show beside the crest. */
const TAIL: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0.125, 0.08, 0.12], [0.09, 0.13, -0.05, 0.155], [0.24, 0.125, -0.17, 0.152], [0.29, 0.11, -0.35, 0.134], [0.12, 0.095, -0.51, 0.114],
  [-0.14, 0.08, -0.61, 0.094], [-0.29, 0.066, -0.76, 0.071], [-0.2, 0.055, -0.95, 0.046], [0.0, 0.13, -1.06, 0.002],
];
const TAIL_STEPS = 40;
const TAIL_PARTS = ['body', 'tailA', 'tailB', 'tailC'] as const;
const TAIL_CUTS = [0, 10, 20, 30, TAIL_STEPS] as const;

/** The crest is drawn larger than it stands: `crestAt` pulls it in towards the brow, so that skull and tail show at either end. */
const crestAt = (x: number, y: number, z: number): Vec3 => [x * 0.94, 0.77 + (y - 0.765) * 0.74, 0.375 + (z - 0.42) * 0.76];
/** Ridge line of the crest from the brow to the crown: height and depth. */
const CROWN: ReadonlyArray<readonly [number, number]> = ([[0.765, 0.42], [0.835, 0.31], [0.915, 0.18], [0.985, 0.04], [1.04, -0.1], [1.075, -0.23]] as const).map(([y, z]) => {
  const p = crestAt(0, y, z);
  return [p[1], p[2]] as const;
});
/** Half width of the crest between its two side ridges. */
const CROWN_WIDTH = [0.026, 0.078, 0.126, 0.164, 0.184, 0.168];

function along(values: ReadonlyArray<number>, t: number): number {
  const f = Math.max(0, Math.min(0.9999, t)) * (values.length - 1);
  const i = Math.floor(f);
  return values[i] + (values[i + 1] - values[i]) * (f - i);
}
const CROWN_Y = CROWN.map((c) => c[0]);
const CROWN_Z = CROWN.map((c) => c[1]);

/** Joints of the tail as [x, z], base to tip, and the yaw of each stretch between them in the rest pose. */
const JOINTS: ReadonlyArray<readonly [number, number]> = [[0, 0.05], [0.2, -0.135], [0.155, -0.475], [-0.255, -0.71], [0, -1.06]];
const REST_YAW = [0, 1, 2, 3].map((i) => Math.atan2(JOINTS[i][0] - JOINTS[i + 1][0], JOINTS[i][1] - JOINTS[i + 1][1]));
/** Where the joints lie behind the torso once the tail is drawn out along its line. */
const DRAWN = JOINTS.reduce<number[]>((z, joint, i) => (i === 0 ? [joint[1]] : [...z, z[i - 1] - Math.hypot(joint[0] - JOINTS[i - 1][0], joint[1] - JOINTS[i - 1][1]) * 0.93]), []);
/** One full wave of the slither covers this much ground; the body swings this far to each side. */
const WAVE = 1.5;
const SWING = 0.2;
/** Sideways place of a point `z` ahead of the middle after `stride` tiles: a fixed line on the ground, so nothing slips sideways. */
function track(stride: number, z: number): number { return Math.sin(((stride + z) / WAVE) * Math.PI * 2); }

/** Lays the tail along the line the head has drawn, or lets it lie in its resting curve. `brace` presses its bends into the ground. */
function trail(p: Poses, stride: number, gait: number, time: number, seed: number, turn: number, brace: number): void {
  let before = 0;
  for (let i = 0; i < 4; i++) {
    const near = track(stride, DRAWN[i]) * (i === 0 ? 0.05 : SWING);
    const far = track(stride, DRAWN[i + 1]) * SWING;
    // Lying still the coil tightens and loosens slowly, no two alike
    const calm = Math.sin(time * 1.1 - i * 0.9 + seed * 6) * 0.05 * (i + 0.4) + Math.sin(seed * 40 + i * 2.1) * 0.16 * Math.min(1, i) + REST_YAW[i] * brace * 0.22;
    const yaw = (Math.atan2(near - far, DRAWN[i] - DRAWN[i + 1]) - REST_YAW[i]) * gait + calm * (1 - gait) - turn * 0.075 * (i + 1);
    p[TAIL_PARTS[i]].ry = yaw - before;
    before = yaw;
  }
}

/** Hunched serpent: the great crest and two scythe arms come first, the tail trails behind. */
export function hydralisk(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.1, 0.05])
    .part('tailA', [JOINTS[1][0], 0.1, JOINTS[1][1]], 'body')
    .part('tailB', [JOINTS[2][0], 0.08, JOINTS[2][1]], 'tailA')
    .part('tailC', [JOINTS[3][0], 0.05, JOINTS[3][1]], 'tailB')
    .part('waist', [0, 0.18, 0.06], 'body')
    .part('chest', [0, 0.46, 0.05], 'waist')
    .part('head', [0, 0.72, 0.1], 'chest')
    .part('jaw', [0, 0.7, 0.28], 'head')
    .part('crestL', [0.1, 0.88, 0.06], 'head')
    .part('crestR', [-0.1, 0.88, 0.06], 'head')
    .part('podL', [0.15, 0.66, -0.06], 'chest')
    .part('podR', [-0.15, 0.66, -0.06], 'chest')
    .part('ribL', [0.205, 0.58, 0.1], 'chest')
    .part('ribR', [-0.205, 0.58, 0.1], 'chest')
    .part('nest', [0, 0.58, 0.16], 'chest')
    .part('armL', [0.19, 0.62, 0.03], 'chest')
    .part('bladeL', [0.37, 0.53, 0.12], 'armL')
    .part('armR', [-0.19, 0.62, 0.03], 'chest')
    .part('bladeR', [-0.37, 0.53, 0.12], 'armR');
  brokenGround(b, 0.4, 0.09, 9);
  buildTail(b);
  buildTorso(b);
  buildHead(b);
  for (const [side, suffix] of [[1, 'L'], [-1, 'R']] as const) {
    buildPod(b, side, suffix);
    buildRib(b, side, suffix);
    buildArm(b, side, suffix);
  }

  return b.build({ height: 1.18, radius: 0.5, muzzles: [{ part: 'chest', at: [0.13, 0.6, 0.36] }, { part: 'chest', at: [-0.13, 0.6, 0.36] }] }, (p, s) => {
    const gait = smooth(s.move * 2.5);
    const still = 1 - gait;
    const calm = still * (1 - s.combat) * (1 - smooth(s.alt * 3));
    const breathe = Math.sin(s.time * 2 + s.seed * 6);
    const draw = coil(s, 0.22);
    const hit = blow(s, 0.3);
    // The spines tear loose: a crack that runs through crest, shells and tail
    const crack = recoil(s, 0.2);
    // Every few seconds it rears up, flares the crest and hisses to one side
    const beat = s.time / 6.5 + s.seed * 3;
    const turnOf = beat - Math.floor(beat);
    const hiss = smooth(turnOf * 14) * (1 - smooth((turnOf - 0.2) * 12)) * calm;
    const toSide = Math.floor(beat) % 2 === 0 ? 1 : -1;
    const rattle = Math.sin(s.time * 46) * hiss;
    const up = s.aloft * s.combat;

    trail(p, s.stride, gait, s.time, s.seed, s.turn, draw - hit * 0.8);
    p.tailC.rx = Math.max(0, Math.sin(s.time * 1.3 + s.seed * 8)) * 0.14 * still + draw * 0.4 - crack * 0.15;
    // The torso rides on the same line, a little ahead of the tail, and stays level while it weaves
    const base = track(s.stride, 0.05) * 0.05 * gait;
    const weave = track(s.stride, 0.22) * 0.125 * gait + Math.sin(s.time * 0.8 + s.seed * 5) * 0.028 * calm;
    // Each bend of the tail pushes: the body surges and sinks into it, twice a wave
    const push = Math.cos(((s.stride + 0.3) / WAVE) * Math.PI * 4) * gait;
    p.body.x = base;
    p.body.z = push * 0.022 - draw * 0.05 + hit * 0.07;
    p.waist.ry = -p.body.ry;
    p.waist.rz = -(weave - base) / 0.3 - s.turn * 0.05 + (s.seed - 0.5) * 0.12 * calm;
    p.chest.rz = -p.waist.rz * 0.92;
    p.waist.rx = 0.3 * gait + push * 0.05 + breathe * 0.012 + s.combat * 0.06 - draw * 0.56 + hit * 0.42 - hiss * 0.16;
    p.waist.y = -gait * 0.012 - Math.max(0, -push) * 0.018 - draw * 0.02;
    p.chest.rx = -0.14 * gait - push * 0.03 + breathe * 0.02 - draw * 0.36 + hit * 0.24 + crack * 0.07 - hiss * 0.1 - up * 0.3;
    // The path bends towards where the head points
    p.chest.ry = track(s.stride, 0.6) * 0.2 * gait + s.turn * 0.05 + toSide * hiss * 0.18;
    const aim = Math.max(-0.5, Math.min(0.5, s.aim)) * s.combat;
    const look = Math.sin(s.time * 0.7 + s.seed * 9);
    p.head.ry = look * Math.abs(look) * 0.5 * calm * (1 - hiss) + toSide * hiss * 0.42 + aim - p.chest.ry * 0.7 + s.turn * 0.07;
    // Drawn back the chin stays on the target; thrown forward the skull juts out from under the crest
    p.head.rx = -0.18 * gait + draw * 0.62 - hit * 0.44 + crack * 0.1 + breathe * 0.012 - s.combat * 0.04 + hiss * 0.1 - up * 0.25;
    p.head.rz = Math.sin(s.time * 0.43 + s.seed * 4) * 0.07 * calm - p.waist.rz * 0.08;
    p.head.z = hit * 0.1 - draw * 0.035;
    p.head.y = hit * -0.02;
    p.jaw.rx = 0.05 + Math.max(0, breathe) * 0.06 + s.combat * 0.1 + hit * 0.55 + hiss * 0.55 + rattle * 0.03;

    // Crest ridges spread in a threat display
    const flare = s.combat * 0.08 + draw * 0.28 + crack * 0.2 + hiss * 0.24 + rattle * 0.025;
    p.crestL.ry = flare; p.crestR.ry = -flare;
    p.crestL.rz = -flare * 0.5; p.crestR.rz = flare * 0.5;
    // Shoulder shells lift, the chest plates swing apart and bare the needles
    const open = Math.min(1, s.combat * 0.22 + draw * 0.9 + hit * 0.9) + breathe * 0.015;
    const lift = s.combat * 0.1 + draw * 0.4 + crack * 0.3 + hiss * 0.2 + rattle * 0.03 + Math.max(0, breathe) * 0.03;
    p.podL.rx = p.podR.rx = lift * 0.4;
    p.podL.rz = lift * 0.55; p.podR.rz = -lift * 0.55;
    p.ribL.ry = open * 1.35; p.ribR.ry = -open * 1.35;
    p.ribL.rx = p.ribR.rx = -open * 0.2;
    // Thrown needles are gone for a moment and push out again before the next volley
    const since = s.sinceAttack - s.contactAt;
    const grown = since < 0 ? 1 : smooth(since / Math.max(0.2, (s.attackPeriod - s.contactAt) * 0.8));
    p.nest.sz = 0.12 + 0.88 * open * grown;

    // Arms: carried high and clear of the ground, swinging against the wave; drawn up beside the crest, then flung down and back
    const swing = track(s.stride, 0.1) * 0.2 * gait;
    const reach = -0.05 - 0.16 * gait + breathe * 0.03 - draw * 0.62 + hit * 0.42 - hiss * 0.2;
    p.armL.rx = reach + swing + (s.seed - 0.5) * 0.2 * calm;
    p.armR.rx = reach - swing - (s.seed - 0.5) * 0.2 * calm;
    const spread = s.combat * 0.14 + draw * 0.2 + hit * 0.85 + hiss * 0.3 - gait * 0.04;
    p.armL.ry = spread; p.armR.ry = -spread;
    const raise = draw * 0.46 + hit * 0.16 + hiss * 0.18 + gait * 0.06;
    p.armL.rz = raise; p.armR.rz = -raise;
    const twitchL = Math.max(0, Math.sin(s.time * 1.3 + s.seed * 3)) ** 6;
    const twitchR = Math.max(0, Math.sin(s.time * 1.1 + 2 + s.seed * 5)) ** 6;
    const fold = 0.02 * gait - 0.2 * s.combat - draw * 0.5 - hit * 0.1;
    p.bladeL.rx = fold + Math.sin(s.time * 1.3) * 0.04 - twitchL * 0.22 * calm;
    p.bladeR.rx = fold + Math.sin(s.time * 1.3 + 1) * 0.04 - twitchR * 0.22 * calm;
    if (s.alt > 0) {
      // Folds its torso down before it sinks
      const down = smooth(s.alt);
      p.body.z -= down * 0.12;
      p.waist.rx += down * 0.45;
      p.chest.rx -= down * 0.2;
      p.head.rx -= down * 0.45;
      p.armL.rx += down * 0.9; p.armR.rx += down * 0.9;
    }
    burrow(p, p.body, s.alt, s.time, 0.9);
    if (s.death > 0) {
      // The spine lets go at once: it folds over its own coil, falls on its flank and the tail curls up once more
      const fold = smooth(s.death * 5.5);
      const t = smooth((s.death - 0.08) * 2.4);
      const curl = smooth((s.death - 0.3) * 2);
      const thud = Math.max(0, Math.sin((s.death - 0.48) * 14)) * Math.max(0, 1 - (s.death - 0.48) * 5) * (s.death > 0.48 ? 1 : 0);
      p.body.x = p.body.z = 0; p.body.y = -0.015 * t; p.body.rz = 0;
      p.waist.rx = 0.34 * fold * (1 - t * 0.55); p.waist.rz = 1.2 * t; p.waist.ry = -0.2 * t; p.waist.y = -0.03 * t; p.waist.x = -0.02 * t;
      p.chest.rx = 0.3 * fold * (1 - t); p.chest.rz = 0.3 * t + thud * 0.06; p.chest.ry = 0.2 * t; p.chest.y = 0;
      p.head.rx = 0.4 * fold - 0.35 * t; p.head.rz = -1.02 * t + thud * 0.12; p.head.x = -0.07 * t; p.head.ry = -0.3 * t; p.head.y = 0; p.head.z = 0;
      p.jaw.rx = 0.2 * fold + 0.4 * t;
      p.crestL.ry = 0.2 * t; p.crestR.ry = 0; p.crestR.rz = 0.1 * t;
      p.ribL.ry = 0.5 * t; p.ribR.ry = 0; p.nest.sz = 0.12;
      p.podL.rz = 0.1 * t; p.podR.rz = 0.2 * t;
      p.armR.rx = 0; p.armR.ry = 0.25 * t; p.armR.rz = -1.25 * t; p.bladeR.rx = -0.5 * t;
      p.armL.rx = 0.5 * fold * (1 - t); p.armL.ry = -1.15 * t; p.armL.rz = -0.35 * t; p.bladeL.rx = 0.3 * t;
      p.tailA.ry = 0.2 * curl; p.tailB.ry = 0.35 * curl; p.tailC.ry = 0.75 * curl; p.tailC.rx = 0.5 * Math.sin(Math.min(1, s.death * 2) * Math.PI) * (1 - curl);
    }
  });
}

/** The plane in which the tail is cut at `step`: a point of it and the direction of the tail there, seen from above. */
function tailCut(step: number): { x: number; z: number; dx: number; dz: number } {
  const k = Math.round((step / TAIL_STEPS) * (TAIL.length - 1));
  const near = TAIL[Math.max(0, k - 1)];
  const far = TAIL[Math.min(TAIL.length - 1, k + 1)];
  const run = Math.hypot(far[0] - near[0], far[2] - near[2]);
  return { x: TAIL[k][0], z: TAIL[k][2], dx: (far[0] - near[0]) / run, dz: (far[2] - near[2]) / run };
}

/**
 * How far the skin of stretch `i` follows the next one at a point: from the plane of one cut to the plane of the next,
 * so that both rims of a joint move as one however it bends.
 */
function giveAt(i: number, x: number, z: number): number {
  const start = tailCut(TAIL_CUTS[i]);
  const end = tailCut(TAIL_CUTS[i + 1]);
  const since = Math.max(0, (x - start.x) * start.dx + (z - start.z) * start.dz);
  const left = Math.max(0, (end.x - x) * end.dx + (end.z - z) * end.dz);
  return smooth((since / (since + left + 1e-6) - 0.25) / 0.7);
}

function buildTail(b: ModelBuilder): void {
  const points = TAIL.map(([x, y, z]): Vec3 => [x, y, z]);
  const radii = TAIL.map((c) => c[3]);
  // Angle 0 is up. Flattened belly, muscle bulging at the flanks, a seam per vertebra
  const skin = (t: number, a: number): Surface => {
    const up = Math.cos(a);
    const ring = Math.round(t * TAIL_STEPS) % 2 === 1 ? 0.35 : -0.25;
    // Pale belly scutes wrap up the flanks and edge the body against dark ground
    if (up < 0.3) return mix(BELLY_SKIN, SHELL, ring * 0.9 + (up + 0.2) * 0.4);
    return mix(mix(HIDE, SINEW, 1.15 - Math.abs(up - 0.45) * 1.6 + ring), SHELL_DARK, (up - 0.75) * 3 + t * 0.3 - 0.2);
  };
  for (let i = 0; i < 4; i++) {
    const from = TAIL_CUTS[i];
    const to = TAIL_CUTS[i + 1];
    const next = TAIL_PARTS[i + 1];
    b.addSculpt(TAIL_PARTS[i], loft(points, radii, skin, {
      segments: 14, steps: TAIL_STEPS, side: [-1, 0, 0], range: [from, to],
      section: (_t, a) => [Math.cos(a) < 0 ? 0.84 : 0.98, 1.06 + (Math.abs(Math.cos(a) + 0.05) < 0.2 ? 0.07 : 0)],
      relief: (t, a) => (Math.round(t * TAIL_STEPS) % 2 === 1 ? 0.005 : -0.004) * (1 - t) * (0.6 + 0.4 * Math.abs(Math.sin(a))),
    }), {}, next ? { skin: { part: next, weight: (x, _y, z) => giveAt(i, x, z) } } : {});
  }
  // Back scutes, each with a keel spine, and hooks along the flanks
  for (let i = 0; i < 9; i++) {
    const step = 4 + i * 3.8;
    const f = (step / TAIL_STEPS) * (TAIL.length - 1);
    const k = Math.floor(f);
    const m = f - k;
    const [ax, ay, az, ar] = TAIL[k];
    const [bx, by, bz, br] = TAIL[k + 1];
    const r = ar + (br - ar) * m;
    const at: Vec3 = [ax + (bx - ax) * m, ay + (by - ay) * m, az + (bz - az) * m];
    const yaw = Math.atan2(ax - bx, az - bz);
    const stretch = Math.min(3, Math.floor(step / 10));
    const part = TAIL_PARTS[stretch];
    // The scutes bend with the skin, the horns on it stay stiff
    const ride = giveAt(stretch, at[0], at[2]);
    const skin = stretch < 3 ? { part: TAIL_PARTS[stretch + 1], weight: () => ride } : undefined;
    b.addSculpt(part, plateOf({
      grid: [8, 3], thickness: r * 0.12, rim: HORN, flush: true,
      at: (u, v) => [r * (0.98 - v * 0.1) * Math.sin(u * 1.05), r * (1.02 + v * 0.2) * Math.cos(u * 1.05) - r * 0.02, r * 0.7 - v * r * 1.35 - (1 - Math.abs(u)) * v * r * 0.55],
      relief: (u, v) => (Math.abs(u) < 0.05 ? r * 0.1 * (0.4 + v) : 0),
      paint: (u, v) => mix(mix(mix(CREST_DARK, CREST, v * 1.8), SHELL, Math.abs(u) * 5 - 1.8), HORN, (v - 0.72) * 2.4),
    }), { at, rot: [0, yaw, 0] }, { skin: skin && { part: skin.part, weight: (x, _y, z) => giveAt(stretch, x, z) } });
    b.addSculpt(part, horned([[0, r * 1.02, -r * 0.55], [0, r * 1.45, -r * 0.95], [0, r * 1.7, -r * 1.6]], r * 0.16, SHELL, HORN, { segments: 5, steps: 3 }), { at, rot: [0, yaw, 0] }, { skin });
    if (i < 7) {
      b.addSculpt(part, horned([[r * 0.85, r * 0.1, 0], [r * 1.35, r * 0.12, -r * 0.4], [r * 1.65, r * 0.3, -r * 1.05]], r * 0.19, SHELL_DARK, HORN, { segments: 5, steps: 3 }), { at, rot: [0, yaw, 0] }, { skin });
      b.addSculpt(part, horned([[-r * 0.85, r * 0.1, 0], [-r * 1.35, r * 0.12, -r * 0.4], [-r * 1.65, r * 0.3, -r * 1.05]], r * 0.19, SHELL_DARK, HORN, { segments: 5, steps: 3 }), { at, rot: [0, yaw, 0] }, { skin });
    }
  }
}

/** Front line of the torso that the belly plates follow: y, z, half width. */
const BELLY: ReadonlyArray<readonly [number, number, number]> = [
  [0.08, 0.215, 0.142], [0.155, 0.212, 0.132], [0.23, 0.192, 0.115], [0.305, 0.172, 0.102], [0.38, 0.168, 0.108], [0.455, 0.188, 0.138], [0.535, 0.215, 0.162], [0.62, 0.235, 0.135],
];

function buildTorso(b: ModelBuilder): void {
  const fibre = (x: number, y: number, z: number): number => Math.sin(y * 55 + Math.atan2(x, z) * 9 + noise3(x * 9, y * 9, z * 9) * 2.4);
  const flesh = (x: number, y: number, z: number): Surface => mix(mix(SINEW_DARK, SINEW, 0.55 + fibre(x, y, z) * 0.45), HIDE, noise3(x * 8, y * 8, z * 8) * 0.8 - 0.1);
  const spine = blendAll(0.07, chain([[0, 0.1, 0.07], [0, 0.24, 0.075], [0, 0.36, 0.05], [0, 0.54, 0.04]], [0.133, 0.106, 0.09, 0.12], 0.05), limb([0, 0.13, -0.1], [0, 0.27, 0.015], 0.115, 0.09));
  b.addSculpt('waist', sculpt(displace(spine, (x, y, z) => fibre(x, y, z) * 0.005), {
    min: [-0.16, 0.0, -0.24], max: [0.16, 0.6, 0.24], cell: 0.044,
    paint: (x, y, z) => mix(mix(SHELL_LIGHT, HIDE, y * 14), flesh(x, y, z), (y - 0.1) * 11),
  }), {}, { skin: { part: 'chest', weight: (_x, y) => (y - 0.34) * 5 } });
  // Hunched back, ribs down the flanks, thick neck reaching forward under the crest
  const thorax = blendAll(0.08,
    ellipsoid(0, 0.59, 0.01, 0.16, 0.14, 0.135), mirrorX(ball(0.13, 0.64, 0.0, 0.075)), ellipsoid(0, 0.68, -0.05, 0.12, 0.1, 0.1),
    limb([0, 0.66, 0.02], [0, 0.73, 0.2], 0.1, 0.075));
  b.addSculpt('chest', sculpt(displace(thorax, (x, y, z) => {
    const rib = Math.sin(y * 62 + z * 26);
    return Math.max(0, rib) * 0.012 * smooth((Math.abs(x) - 0.05) * 14) * smooth((0.66 - y) * 12) + fibre(x, y, z) * 0.003;
  }), {
    min: [-0.24, 0.42, -0.19], max: [0.24, 0.85, 0.3], cell: 0.042,
    paint: (x, y, z) => mix(flesh(x, y, z), SHELL, Math.sin(y * 62 + z * 26) * smooth((Math.abs(x) - 0.05) * 14) * smooth((0.66 - y) * 12) * 0.8),
  }), {}, { skin: { part: 'head', weight: (_x, y, z) => (y - 0.68) * 5 + (z - 0.06) * 4 } });

  // Belly: a stack of keeled plates, each tucked under the one above
  BELLY.forEach(([y, z, w], i) => {
    const h = 0.108;
    const part = y < 0.4 ? 'waist' : 'chest';
    const [y1, z1, w1] = BELLY[Math.min(BELLY.length - 1, i + 1)];
    const rise = y1 > y ? h / (y1 - y) : 0;
    b.addSculpt(part, plateOf({
      grid: [10, 3], thickness: 0.016, rim: SHELL_LIGHT, flush: true,
      at: (u, v) => {
        // Each end sweeps up and narrows to a point on the flank
        const a = u * 1.5;
        const drop = 1 - v;
        const e = Math.abs(u) ** 2.2;
        const r = w + (w1 - w) * v * rise;
        const front = z + (z1 - z) * v * rise;
        return [r * Math.sin(a) * (1.02 + drop * 0.06), y + v * h * (1 - e * 0.75) - (1 - Math.abs(u)) * drop * 0.036 + e * 0.075, front - r + (r + drop * 0.026 - v * 0.012) * Math.cos(a)];
      },
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.01 : 0) + (v > 0.6 ? -0.005 : 0) + (Math.abs(Math.abs(u) - 0.4) < 0.05 && i > 4 ? -0.005 : 0),
      paint: (u, v) => mix(mix(SHELL_LIGHT, SHELL, Math.abs(u) * 1.3 - 0.35 + (v - 0.4) * 0.9), BELLY_SKIN, (0.55 - v) * 2.4 - Math.abs(u) * 0.5),
    }));
    if (i > 0 && i < 7) b.addSculpt(part, horned([[w * 0.92, y + 0.085, z - w * 0.93], [w * 1.16, y + 0.09, z - w * 1.12], [w * 1.3, y + 0.125, z - w * 1.5]], 0.013, SHELL_DARK, HORN, { segments: 4, steps: 3 }), {}, { mirror: true });
  });
  // Back plates with a row of dorsal spines
  for (const [y, z, w, pitch, part] of [[0.155, -0.125, 0.125, 0.95, 'waist'], [0.25, -0.05, 0.12, 0.55, 'waist'], [0.37, -0.02, 0.098, 0.15, 'waist'], [0.5, -0.09, 0.125, -0.15, 'chest'], [0.62, -0.13, 0.14, 0.12, 'chest'], [0.74, -0.12, 0.13, 0.7, 'chest']] as const) {
    b.addSculpt(part, plateOf({
      grid: [8, 4], thickness: 0.014, rim: HORN, flush: true,
      at: (u, v) => [w * Math.sin(u * 1.15), 0.07 - v * 0.15 - (1 - Math.abs(u)) * v * 0.045, 0.06 - (0.07 + v * v * 0.045) * Math.cos(u * 1.15)],
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.012 : 0) - (Math.abs(v - 0.5) < 0.1 ? 0.004 : 0),
      paint: (u, v) => mix(mix(mix(CREST_DARK, CREST, v * 1.6), mix(SHELL_DARK, SHELL, v), Math.abs(u) * 5 - 1.5), HORN, (v - 0.8) * 3),
    }), { at: [0, y, z], rot: [pitch, 0, 0] });
    b.addSculpt(part, horned([[0, y - 0.02, z - 0.01], [0, y - 0.01, z - 0.075], [0, y - 0.05, z - 0.14]], 0.022, SHELL, HORN, { segments: 5, steps: 4 }));
  }
}

function buildHead(b: ModelBuilder): void {
  // Small snarling skull that juts out from under the front of the crest
  const skull = carve(0.012, blendAll(0.03,
    ellipsoid(0, 0.738, 0.34, 0.07, 0.056, 0.105), ellipsoid(0, 0.708, 0.455, 0.042, 0.03, 0.062),
    mirrorX(limb([0.064, 0.722, 0.32], [0.032, 0.694, 0.47], 0.024, 0.013)), mirrorX(limb([0.068, 0.778, 0.33], [0.026, 0.744, 0.465], 0.026, 0.014))),
  mirrorX(ellipsoid(0.064, 0.738, 0.408, 0.026, 0.013, 0.032)));
  b.addSculpt('head', sculpt(displace(skull, (x, y, z) => (z > 0.43 ? 0.003 * Math.sin(z * 260) * smooth((y - 0.7) * 40) : 0) + noise3(x * 30, y * 30, z * 30) * 0.002), {
    min: [-0.115, 0.64, 0.22], max: [0.115, 0.82, 0.54], cell: 0.0195,
    paint: (x, y, z, _nx, ny) => mix(mix(SHELL_LIGHT, SHELL, 0.4 + noise3(x * 25, y * 25, z * 25)), SINEW_DARK, Math.max((0.27 - z) * 12, -ny * 1.4 - 0.5, 1.5 - Math.hypot(y - 0.738, (z - 0.408) * 0.5) * 75)),
  }));
  // Cranium behind it, bare sinew under the crest plates
  b.addSculpt('head', loft([[0, 0.76, 0.33], [0, 0.82, 0.2], [0, 0.91, 0.05], [0, 0.97, -0.09]], [0.07, 0.095, 0.1, 0.05], (_t, a) => mix(SINEW, SINEW_DARK, 0.5 + Math.sin(a * 7) * 0.5), {
    segments: 14, steps: 8, side: [1, 0, 0], section: () => [0.85, 1.05], relief: (_t, a) => Math.sin(a * 7) * 0.006,
  }));
  b.add('head', sphere(0.0115, 8), EYE, { at: [0.0505, 0.7365, 0.413], scale: [0.7, 0.55, 1.5], rot: [0.42, -0.35, 0] }, true);
  for (let i = 0; i < 6; i++) {
    const x = 0.058 - i * 0.0066 - (i === 5 ? 0.007 : 0);
    const z = 0.37 + i * 0.0245;
    const long = i === 4 ? 0.06 : 0.034 + (i % 2) * 0.01;
    b.addSculpt('head', horned([[x, 0.692, z], [x * 1.05, 0.68 - long * 0.5, z + 0.006], [x * 0.98, 0.685 - long, z + 0.004]], 0.0095, GUM, IVORY, { segments: 4, steps: 3 }), {}, { mirror: true });
  }
  // Cheek barbs
  for (let i = 0; i < 3; i++) {
    b.addSculpt('head', horned([[0.07, 0.74 - i * 0.012, 0.3 - i * 0.035], [0.13, 0.725 - i * 0.02, 0.29 - i * 0.045], [0.17 - i * 0.01, 0.73 - i * 0.03, 0.24 - i * 0.05]], 0.012, SHELL, HORN, { segments: 5, steps: 4 }), {}, { mirror: true });
  }

  // Crest: overlapping keeled plates climbing between two grooved ridges
  const place = (t: number, x: number, lift: number): Vec3 => {
    const dy = along(CROWN_Y, t + 0.02) - along(CROWN_Y, t - 0.02);
    const dz = along(CROWN_Z, t + 0.02) - along(CROWN_Z, t - 0.02);
    const l = Math.hypot(dy, dz) || 1;
    return [x, along(CROWN_Y, t) - (dz / l) * lift, along(CROWN_Z, t) + (dy / l) * lift];
  };
  const PLATES = 5;
  for (let i = PLATES - 1; i >= 0; i--) {
    const t0 = 0.04 + i * 0.165;
    const span = i === PLATES - 1 ? 0.24 : 0.27;
    b.addSculpt('head', plateOf({
      grid: [10, 5], thickness: 0.018, rim: HORN, inside: i >= 3,
      at: (u, v) => {
        const t = Math.min(0.995, t0 + span * v * (1 - 0.42 * Math.abs(u) * v));
        const w = along(CROWN_WIDTH, t) * 1.02 + 0.012;
        return place(t, u * w * (i === 0 ? 0.72 + v * 0.28 : 1), 0.012 + (0.034 + i * 0.006) * (1 - u * u) + v * v * (0.03 + (1 - Math.abs(u)) * 0.026) - (i === 0 ? 0.04 : 0.02) * (1 - v));
      },
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.01 * (0.4 + v) : 0) - (Math.abs(Math.abs(u) - 0.6) < 0.05 && v > 0.25 ? 0.005 : 0),
      paint: (u, v) => mix(mix(mix(CREST_DARK, CREST, v * 1.9 - 0.25 + (1 - Math.abs(u)) * 0.2), SHELL, (Math.abs(u) - 0.62) * 2.2 - v * 0.3), HORN, (v - 0.86) * 4 + (Math.abs(u) < 0.05 ? 0.35 * v : 0)),
    }));
  }
  for (const [side, name] of [[1, 'crestL'], [-1, 'crestR']] as const) {
    const m = (x: number, y: number, z: number): Vec3 => { const q = crestAt(x, y, z); return [q[0] * side, q[1], q[2]]; };
    // Ridge shell: drawn out to a keen outer edge, scored lengthwise, ending in a free point
    b.addSculpt(name, loft([m(0.028, 0.735, 0.44), m(0.078, 0.805, 0.34), m(0.146, 0.872, 0.2), m(0.212, 0.948, 0.04), m(0.28, 1.02, -0.12), m(0.385, 1.09, -0.29)],
      [0.004, 0.027, 0.039, 0.045, 0.038, 0.001],
      (t, a) => {
        const outer = Math.max(0, Math.sin(a));
        const score = Math.cos(a * 5) < -0.3 && outer < 0.93;
        return mix(mix(score ? SHELL_DARK : SHELL, SHELL_LIGHT, (score ? -0.4 : -0.15) + outer * 0.6 - t * 0.2), HORN, Math.max(t * 3.6 - 2.6, (outer - 0.93) * 6));
      }, {
        segments: 18, steps: 20, side: [0.78 * side, -0.6, -0.1],
        // The keen edge is stepped where the ridge grew in stages
        section: (t, a) => [0.55, Math.sin(a) > 0 ? 1.15 + (0.35 + ((t * 5) % 1) * 1.05) * Math.sin(a) ** 3 : 1],
        relief: (t, a) => Math.min(1, t * 5) * (1 - t) * Math.cos(a * 5) * 0.008,
      }));
    // Tall rear horns: one behind the plates, lesser ones off the ridge
    b.addSculpt(name, horned([m(0.105, 0.98, -0.07), m(0.148, 1.09, -0.18), m(0.155, 1.22, -0.23)], 0.046, SHELL, HORN, { segments: 8, steps: 7, rings: 3 }));
    b.addSculpt(name, horned([m(0.21, 0.9, 0.02), m(0.29, 0.915, -0.07), m(0.33, 0.9, -0.18)], 0.03, SHELL_DARK, HORN, { segments: 6, steps: 6, rings: 3 }));
    b.addSculpt(name, horned([m(0.145, 0.83, 0.15), m(0.21, 0.825, 0.09), m(0.245, 0.805, 0.01)], 0.022, SHELL_DARK, HORN, { segments: 6, steps: 5, rings: 2 }));
  }

  // Lower jaw with teeth and two forward tusks
  b.addSculpt('jaw', sculpt(blendAll(0.02, limb([0, 0.68, 0.3], [0, 0.638, 0.425], 0.04, 0.02), mirrorX(limb([0.06, 0.7, 0.28], [0.026, 0.642, 0.445], 0.023, 0.013))), {
    min: [-0.095, 0.6, 0.23], max: [0.095, 0.74, 0.475], cell: 0.021, paint: (_x, y, z) => mix(SHELL, SINEW_DARK, (y - 0.667) * 40 + (0.31 - z) * 8),
  }));
  for (let i = 0; i < 4; i++) {
    const x = 0.047 - i * 0.008;
    const z = 0.365 + i * 0.024;
    const y = 0.676 - i * 0.009;
    b.addSculpt('jaw', horned([[x, y, z], [x, y + 0.014, z + 0.003], [x * 0.95, y + 0.036, z]], 0.0085, GUM, IVORY, { segments: 4, steps: 3 }), {}, { mirror: true });
  }
  b.addSculpt('jaw', horned([[0.058, 0.67, 0.33], [0.102, 0.622, 0.42], [0.08, 0.64, 0.55]], 0.024, KNUCKLE, IVORY, { segments: 7, steps: 7 }), {}, { mirror: true });
  b.addSculpt('jaw', horned([[0.06, 0.675, 0.28], [0.115, 0.625, 0.31], [0.122, 0.6, 0.4]], 0.016, KNUCKLE, IVORY, { segments: 5, steps: 5 }), {}, { mirror: true });
}

/** Shoulder shell with a battery of launch spines under its rear edge. */
function buildPod(b: ModelBuilder, side: 1 | -1, suffix: 'L' | 'R'): void {
  for (const [scale, y, z, roll] of [[1.22, 0.695, 0.14, -0.55], [0.95, 0.615, 0.11, -1.1]] as const) {
    b.addSculpt(`pod${suffix}`, plateOf({
      grid: [10, 6], thickness: 0.018, rim: HORN, inside: true,
      at: (u, v) => {
        const w = (0.055 + 0.06 * Math.sin(Math.min(1, v * 1.2 + 0.15) * Math.PI * 0.5)) * scale;
        return [w * Math.sin(u * 1.2), (0.075 * Math.cos(u * 1.2) + v * v * 0.045) * scale, -v * 0.24 * scale - (1 - Math.abs(u)) * v * v * 0.07 * scale];
      },
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.012 : 0) - (Math.abs(v - 0.33) < 0.05 || Math.abs(v - 0.67) < 0.05 ? 0.006 : 0),
      paint: (u, v) => mix(mix(mix(SHELL_LIGHT, SHELL, v * 1.5), CREST, (0.5 - Math.abs(u)) * 2.4 * smooth(v * 3)), HORN, (Math.max(Math.abs(u) ** 2, v) - 0.8) * 3),
    }), { at: [0.15 * side, y, z], rot: [0.12, 0.26 * side, roll * side] });
  }
  for (let i = 0; i < 6; i++) {
    const row = i % 2;
    const x = 0.12 + Math.floor(i / 2) * 0.05 + row * 0.02;
    const y = 0.735 - Math.floor(i / 2) * 0.04 - row * 0.036;
    b.addSculpt(`pod${suffix}`, horned([[x * side, y, -0.06], [x * 1.14 * side, y + 0.035, -0.18], [x * 1.42 * side, y + 0.11 - row * 0.03, -0.29 + row * 0.02]], 0.017, KNUCKLE, IVORY, { segments: 5, steps: 4 }));
  }
}

/** Chest plate that swings aside on the flank, and the nest of needles it keeps covered. */
function buildRib(b: ModelBuilder, side: 1 | -1, suffix: 'L' | 'R'): void {
  b.addSculpt(`rib${suffix}`, plateOf({
    grid: [10, 6], thickness: 0.015, rim: BELLY_SKIN, inside: true,
    at: (u, v) => {
      // u runs up the plate, v from the hinge on the flank to the breastbone; the lower edge hangs in a point
      const a = 1.3 - v * 1.16;
      const up = u * side;
      const y = up > 0 ? up * 0.075 * (1 - v * 0.55) : up * (0.035 + 0.1 * Math.max(0, Math.sin(Math.PI * (0.08 + v * 0.84))) ** 1.5);
      return [0.205 * Math.sin(a) * side, 0.612 + y - v * 0.03, 0.055 + 0.215 * Math.cos(a) + 0.02 * Math.sin(v * Math.PI) - Math.abs(u) * 0.012];
    },
    relief: (u, v) => (Math.abs(u) < 0.05 ? 0.012 : 0) - (Math.abs(Math.abs(u) - 0.6) < 0.05 ? 0.006 : 0) + smooth((v - 0.75) * 5) * 0.004,
    paint: (u, v) => mix(mix(mix(SHELL_LIGHT, CREST, (0.62 - Math.abs(u)) * 4), CREST_DARK, 0.5 - v), BELLY_SKIN, Math.max(Math.abs(u) - 0.72, v - 0.8) * 5 + (Math.abs(u) < 0.05 ? 0.5 : 0)),
  }));
  b.addSculpt('chest', sculpt(displace(ellipsoid(0.1 * side, 0.585, 0.165, 0.068, 0.085, 0.036), (x, y) => Math.sin(y * 95 + Math.abs(x) * 30) * 0.007), {
    min: [side > 0 ? 0.02 : -0.18, 0.485, 0.11], max: [side > 0 ? 0.18 : -0.02, 0.685, 0.22], cell: 0.03,
    paint: (x, y) => mix(GUM, BILE, 0.45 + Math.sin(y * 95 + Math.abs(x) * 30) * 0.6),
  }));
  for (const [x, y] of [[0.066, 0.622], [0.1, 0.632], [0.134, 0.615], [0.082, 0.57], [0.12, 0.565], [0.1, 0.522]] as const) {
    b.addSculpt('nest', horned([[x * side, y, 0.17], [x * 1.12 * side, y + 0.004, 0.27], [x * 1.25 * side, y + 0.01, 0.4]], 0.0135, KNUCKLE, IVORY, { segments: 5, steps: 3 }));
  }
}

function buildArm(b: ModelBuilder, side: 1 | -1, suffix: 'L' | 'R'): void {
  const at = (x: number, y: number, z: number): Vec3 => [(x + 0.03) * side, y, z];
  const arm = `arm${suffix}`;
  const blade = `blade${suffix}`;
  // Upper arm: bare sinew under two overlapping shells, the outer one spurred over the elbow
  const bone = (f: number, up: number, cross = 0): Vec3 =>
    at(0.13 + f * 0.215 + cross * 0.3, 0.625 - f * f * 0.1 + up, 0.015 + f * 0.09 + cross);
  b.addSculpt(arm, loft([bone(-0.05, 0), bone(0.35, 0), bone(0.72, 0), bone(1, 0)], [0.062, 0.057, 0.038, 0.042],
    (t, a) => mix(Math.cos(a * 4) > 0 ? SINEW : SINEW_DARK, SHELL_DARK, t * 3 - 2), {
      segments: 9, steps: 7, relief: (t, a) => Math.cos(a * 4) * 0.007 * Math.sin(t * Math.PI),
    }));
  for (const [f0, f1, w, spur] of [[0.08, 0.6, 0.07, 0.012], [0.48, 0.98, 0.056, 0.04]] as const) {
    b.addSculpt(arm, plateOf({
      grid: [8, 4], thickness: 0.013, rim: HORN, flush: true,
      at: (u, v) => {
        const a = u * 1.4;
        const r = w * (0.8 + 0.25 * Math.sin(v * Math.PI));
        return bone(f0 + (f1 - f0) * (v + (1 - Math.abs(u)) * v * 0.2), r * Math.cos(a) * 0.95 + v ** 3 * spur, r * Math.sin(a) * side);
      },
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.011 : 0) - (Math.abs(v - 0.5) < 0.05 ? 0.005 : 0),
      paint: (u, v) => mix(mix(SHELL_DARK, mix(SHELL, SHELL_LIGHT, (1 - Math.abs(u)) * 0.6), 0.3 + v), HORN, (Math.max(u * u, v) - 0.8) * 3),
    }));
  }
  // Forearm: heavy knuckled club that carries the scythe and two lesser claws
  const club = blendAll(0.026, chain([at(0.335, 0.53, 0.075), at(0.352, 0.54, 0.15), at(0.366, 0.516, 0.25)], [0.034, 0.047, 0.036], 0.02),
    ball(0.422 * side, 0.515, 0.175, 0.026), ball(0.382 * side, 0.508, 0.14, 0.024));
  b.addSculpt(blade, sculpt(displace(club, (x, y, z) => Math.sin(z * 95 + y * 30) * 0.003), {
    min: side > 0 ? [0.3, 0.45, 0.02] : [-0.47, 0.45, 0.02], max: side > 0 ? [0.47, 0.61, 0.31] : [-0.3, 0.61, 0.31], cell: 0.0265,
    paint: (x, y, z, _nx, ny) => mix(SHELL_DARK, mix(SHELL, SINEW, noise3(x * 22, y * 22, z * 22) - 0.1), ny * 1.1 + 0.7),
  }));
  b.addSculpt(blade, plateOf({
    grid: [8, 7], thickness: 0.014, rim: HORN, flush: true,
    at: (u, v) => {
      const a = u * 1.45;
      const w = 0.064 * (0.62 + 0.45 * Math.sin(Math.min(1, v * 1.15 + 0.12) * Math.PI));
      return at(0.336 + v * 0.036 - w * Math.sin(a) * side, 0.538 + 0.012 * Math.sin(v * Math.PI) - v * v * 0.02 + w * 0.95 * Math.cos(a), 0.045 + v * 0.215 + (1 - Math.abs(u)) * v * 0.035);
    },
    relief: (u, v) => (Math.abs(u) < 0.05 ? 0.01 : 0) + (Math.round(v * 7) % 2 === 1 ? -0.006 : 0.002),
    paint: (u, v) => mix(mix(SHELL, SHELL_LIGHT, (1 - Math.abs(u)) * 0.8 - (Math.round(v * 7) % 2) * 0.4), HORN, (Math.max(u * u, v) - 0.82) * 3),
  }));
  b.addSculpt(blade, loft([at(0.365, 0.505, 0.235), at(0.405, 0.462, 0.35), at(0.4, 0.35, 0.49), at(0.315, 0.17, 0.57)], [0.036, 0.054, 0.043, 0.0008],
    (t, a) => mix(KNUCKLE, IVORY, t * 4 - 0.35 - Math.max(0, Math.cos(a)) * 0.25), {
      segments: 10, steps: 12, side: [1, 0.05, 0.1], section: bladeSection(0.52),
      relief: (t, a) => (t < 0.2 && Math.round(t * 12) % 2 === 1 ? -0.004 : 0) - (Math.abs(Math.sin(a)) > 0.9 && t > 0.15 && t < 0.8 ? 0.004 : 0),
    }));
  b.addSculpt(blade, loft([at(0.392, 0.505, 0.18), at(0.4, 0.42, 0.265), at(0.385, 0.32, 0.3)], [0.021, 0.02, 0.0006], (t) => mix(KNUCKLE, IVORY, t * 2.6 - 0.4), {
    segments: 7, steps: 6, side: [1, 0.05, 0.1], section: bladeSection(0.6),
  }));
  b.addSculpt(blade, loft([at(0.352, 0.495, 0.14), at(0.355, 0.41, 0.195), at(0.34, 0.335, 0.205)], [0.018, 0.017, 0.0006], (t) => mix(KNUCKLE, IVORY, t * 2.6 - 0.4), {
    segments: 7, steps: 6, side: [1, 0.05, 0.1], section: bladeSection(0.6),
  }));
  for (const [x, y, z, l] of [[0.364, 0.603, 0.2, 0.06], [0.352, 0.603, 0.125, 0.075]] as const) {
    b.addSculpt(blade, horned([at(x, y - 0.015, z), at(x * 1.06, y + l * 0.5, z - l * 0.35), at(x * 1.09, y + l * 0.85, z - l)], 0.015, SHELL, HORN, { segments: 5, steps: 4 }));
  }
}
