import {
  ball, blendAll, blow, carve, coil, displace, ellipsoid, footAhead, footLift, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { burrow, mix } from './anatomy';
import { brokenGround, horned, loft, plateOf, polished } from './carapace';
import { carry, plant, plantedLeg, type PlantedLeg } from './plantedLeg';

/** Wet muscle under the hood; carries the owner's colour. */
const SINEW = tint(S.flesh, 0x7c3340, { team: 0.55, rough: 0.36 });
const SINEW_DARK = tint(S.fleshDark, 0x3a1a22, { team: 0.3, rough: 0.42 });
// Dark limbs, a red back and one pale fan of horns: three tones that hold on brown ground
const SHELL = tint(S.chitin, 0x3a2a2c);
const SHELL_DARK = tint(S.chitin, 0x221a1e);
const SHELL_LIGHT = tint(S.chitin, 0x66504a);
const GLYPH = tint(S.chitinTeam, 0xd29c90, { team: 0.95 });
const GLYPH_DARK = tint(S.chitinTeam, 0x6c3e40, { team: 0.9 });
/** Rims of plates and roots of horns. */
const HORN = tint(S.chitin, 0x74604f, { rough: 0.42 });
/** The horns of the crown, its sign from above. */
const CROWN = tint(S.chitin, 0xf0dcb4, { rough: 0.4 });
/** Blades and teeth. */
const KNUCKLE = tint(S.bone, 0x4c3322, { rough: 0.4 });
const IVORY = tint(S.bone, 0xdccda8, { rough: 0.28 });
const EYE = tint(S.eyeRed, 0xff4a1a, { glow: 1.5 });
const GUM = tint(S.fleshDark, 0x5a2228, { detail: S.bone.detail, rough: 0.25 });

/** Middle of the body, which carries every leg. */
const BODY: Vec3 = [0, 0.42, 0];
/** Ground covered in one full cycle of the gait, and the share of it each foot stands. */
const STRIDE = 1.1;
const STANCE = 0.56;
/** Upper part, lower part, side, place in the gait, then the leg. Front and rear of one side step with the middle of the other. */
const LEGS: ReadonlyArray<readonly [string, string, 1 | -1, number, PlantedLeg]> = ([
  ['FL', 1, 0], ['ML', 1, 0.5], ['BL', 1, 0.07], ['FR', -1, 0.5], ['MR', -1, 0], ['BR', -1, 0.57],
] as const).map(([name, side, offset]) => {
  const [x, z, yaw, knee, foot] = ({ F: [0.18, 0.2, 0.68, 0.37, 0.69], M: [0.22, 0, 1.6, 0.4, 0.72], B: [0.18, -0.22, 2.5, 0.38, 0.71] } as const)[name[0] as 'F' | 'M' | 'B'];
  return [`leg${name}`, `foot${name}`, side, offset, plantedLeg([x * side, 0.4, z], yaw * side, [knee, 0.71], [foot, 0])] as const;
});

/** Middle line of the hood, front rim to rear rim: y, z, half width, droop of the sides. */
const HOOD: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.4, 0.52, 0.1, 0.02], [0.52, 0.45, 0.22, 0.09], [0.645, 0.32, 0.33, 0.16], [0.735, 0.15, 0.395, 0.21], [0.775, -0.03, 0.4, 0.215], [0.76, -0.19, 0.35, 0.17],
];

function hoodAt(t: number, column: 0 | 1 | 2 | 3): number {
  const f = Math.max(0, Math.min(0.9999, t)) * (HOOD.length - 1);
  const i = Math.floor(f);
  const m = f - i;
  const p0 = HOOD[Math.max(0, i - 1)][column];
  const p1 = HOOD[i][column];
  const p2 = HOOD[i + 1][column];
  const p3 = HOOD[Math.min(HOOD.length - 1, i + 2)][column];
  return p1 + 0.5 * m * (p2 - p0 + m * (2 * p0 - 5 * p1 + 4 * p2 - p3 + m * (3 * (p1 - p2) + p3 - p0)));
}
/** Hood surface. Rows run in chevrons that open toward the back, so the scored pattern follows the mesh. */
function hood(u: number, v: number): Vec3 {
  const a = Math.abs(u);
  const t = v * (1 - 0.13 * a ** 6) + 0.42 * a * (1 - v) * Math.min(1, v * 2 + 0.45);
  const s = Math.sin(u * 1.35) / Math.sin(1.35);
  return [hoodAt(t, 2) * s, hoodAt(t, 0) - hoodAt(t, 3) * (1 - Math.cos(u * 1.35)) / (1 - Math.cos(1.35)), hoodAt(t, 1) - 0.05 * a * a * v];
}
/** Position of `v` within the scored bands of the hood: > 0 on a raised rib, < 0 in a coloured channel. */
function rib(v: number): number { return Math.cos((v - 0.06) * Math.PI * 2 * 4.5) + 0.5; }

/** Siege crawler: a horned hood carried on six scythe legs. Dug in, only the hood and its crown show. */
export function lurker(): Model {
  const b = new ModelBuilder();
  b.part('body', BODY)
    .part('rear', [0, 0.46, -0.2], 'body')
    .part('head', [0, 0.38, 0.34], 'body')
    .part('jaw', [0, 0.33, 0.44], 'head')
    .part('crownA', [0, 0.66, -0.12], 'body')
    .part('crownB', [0, 0.66, -0.12], 'body')
    .part('lance', [0, 0.34, -0.2], 'body');
  brokenGround(b, 0.66, 0.13, 11);
  buildBody(b);
  buildHood(b);
  buildHead(b);
  buildLances(b);
  for (const [upper, lower, , , leg] of LEGS) buildLeg(b, upper, lower, leg);

  return b.build({ height: 1.0, radius: 0.75, muzzles: [{ part: 'body', at: [0, 0.6, 0.45] }] }, (p, s) => {
    const gait = smooth(s.move * 2.5) * (1 - smooth(s.alt * 3));
    const thrash = Math.sin(Math.min(1, s.alt) * Math.PI);
    const calm = (1 - gait) * (1 - smooth(s.alt * 2));
    const breathe = Math.sin(s.time * 1.8 + s.seed * 6);
    const cycle = (s.stride / STRIDE) * Math.PI * 2;
    const sway = Math.sin(cycle - 0.4);
    const pulse = Math.cos(cycle * 2 + 0.5);
    // The legs give way at once, then it settles over on one side
    const dead = smooth(s.death * 9);
    const slump = smooth((s.death - 0.06) * 2.8);
    const own = calm * (1 - s.combat) * (s.death > 0 ? 0 : 1);
    const slant = s.seed * 5.3 - Math.floor(s.seed * 5.3) - 0.5;
    const low = s.seed * 11.9 - Math.floor(s.seed * 11.9) - 0.5;

    // The body drops as each set of legs takes the load and rolls towards it
    p.body.y = (pulse * 0.02 + 0.015) * gait + breathe * 0.009 * calm - 0.02 * s.combat * calm + low * 0.06 * own;
    p.body.x = sway * 0.022 * gait;
    p.body.z = Math.sin(cycle * 2 + 0.5) * 0.016 * gait;
    p.body.rz = -sway * 0.06 * gait - s.turn * 0.025;
    p.body.ry = Math.cos(cycle - 0.4) * 0.055 * gait + slant * 0.3 * own;
    p.body.rx = (0.05 + Math.sin(cycle * 2 + 1.2) * 0.035) * gait;
    // The heavy abdomen swings after it
    p.rear.ry = -Math.cos(cycle - 1.5) * 0.15 * gait - s.turn * 0.09 - slant * 0.4 * own + Math.sin(s.time * 0.7 + s.seed * 5) * 0.06 * calm;
    p.rear.rx = breathe * 0.035 - Math.sin(cycle * 2 + 0.2) * 0.06 * gait;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.32 * calm - p.body.ry * 0.9 + s.turn * 0.08;
    p.head.rx = breathe * 0.03 - p.body.rx * 1.2 + Math.max(0, Math.sin(s.time * 0.5 + s.seed * 7)) * 0.1 * calm;
    p.head.rz = -p.body.rz * 0.8;
    p.jaw.rx = 0.05 + Math.max(0, Math.sin(s.time * 2.3)) ** 3 * 0.25 * calm + s.combat * 0.2 + 0.08 * gait;
    // The crown bristles on its own: a slow shiver when calm, a clatter on the run and in a fight
    const shiver = Math.sin(s.time * 21) * 0.018 * s.combat;
    p.crownA.rx = breathe * 0.025 - 0.05 * gait - Math.sin(cycle * 2 - 0.5) * 0.05 * gait + shiver;
    // Each carries its crown a little higher or flatter
    p.crownA.rx += low * 0.24 * own;
    p.crownB.rx = low * 0.3 * own - breathe * 0.025 - 0.05 * gait - Math.sin(cycle * 2 - 1.1) * 0.05 * gait - shiver;

    burrow(p, p.body, s.alt, s.time, 0.46);
    const down = smooth(s.alt);
    // Rears up on its spears first, then plunges
    const rear = Math.sin(Math.min(1, s.alt * 2.6) * Math.PI);
    p.body.y += rear * 0.2;
    p.body.rx -= rear * 0.2;
    // Dug in, every volley is a heave of the whole body: it sinks and folds its crown, then throws itself up behind the spines
    const draw = coil(s, 0.4) * down;
    const hit = blow(s, 0.6) * down;
    const quiver = Math.sin(s.time * 62) * draw * 0.012;
    p.body.rx += -down * 0.1 - draw * 0.09 + hit * 0.17;
    p.body.y += hit * 0.12 - draw * 0.06;
    p.body.x += quiver;
    p.head.rx += down * 0.5; p.head.y -= down * 0.08; p.head.z -= down * 0.1;
    p.crownA.rx += draw * 0.3 - hit * 0.42;
    p.crownB.rx += draw * 0.38 + hit * 0.12;
    p.crownA.sy = p.crownB.sy = 1 + down * 0.1 - draw * 0.14 + hit * 0.3;
    p.rear.rx += draw * 0.12 - hit * 0.22 - down * 0.12;
    p.rear.y = -0.07 * down;
    const out = smooth(hit * 1.15);
    p.lance.sx = p.lance.sz = 0.25 + out * 0.75;
    p.lance.sy = 0.05 + out * 0.95 + draw * 0.08;
    p.lance.rx = hit * 0.12;
    p.mound.sy *= 1 + hit * 0.38 - draw * 0.15;
    p.mound.sx *= 1 + hit * 0.07; p.mound.sz *= 1 + hit * 0.07;

    if (dead > 0) {
      const way = low > 0 ? 1 : -1;
      p.body.x = p.body.z = 0;
      p.body.y = -0.17 * dead - 0.14 * slump;
      p.body.sy = 1 - 0.32 * slump;
      p.body.rz = way * (0.08 * dead + 0.26 * slump);
      p.body.rx = 0.16 * dead - 0.08 * slump; p.body.ry = way * 0.12 * slump;
      p.head.rx = 0.3 * dead; p.head.ry = -0.5 * slump; p.head.rz = 0;
      p.jaw.rx = 0.5 * dead;
      p.rear.rx = -0.12 * dead + 0.3 * slump; p.rear.ry = way * 0.2 * slump;
      // The crown falls flat
      p.crownA.rx = -1.1 * slump; p.crownB.rx = -0.95 * slump;
    }

    carry(p.body, BODY);
    // Restless habit: it lifts one front spear, feels ahead with two taps and drives it back into the ground
    const beat = s.time / 5.5 + s.seed * 2;
    const at = beat - Math.floor(beat);
    const feeling = Math.floor(beat) % 2 === 0 ? 'legFL' : 'legFR';
    const reach = smooth(at * 12) * (1 - smooth((at - 0.3) * 16)) * calm * (1 - s.combat);
    const taps = 0.45 + 0.55 * Math.abs(Math.cos(at * Math.PI * 14));
    const spin = Math.min(1, Math.abs(s.turn) * 1.5) * (1 - gait) * (1 - down);
    const spun = (s.turn < 0 ? -1 : 1) * spin * 1.3;
    const settle = gait * (1 - gait) * 0.2;
    for (let i = 0; i < LEGS.length; i++) {
      const [upper, lower, side, offset, leg] = LEGS[i];
      const [x, , z] = leg.foot;
      const stood = (((s.seed * 7 + i * 0.618) % 1) - 0.5) * 0.16 * own;
      const ahead = footAhead(s.stride, STRIDE, offset, STANCE);
      const lift = footLift(s.stride, STRIDE, offset, STANCE);
      // Walking, the tips move along the body; turning on the spot, around it
      let tx = x + side * lift * 0.05 * gait + z * ahead * spun + side * stood * 0.5;
      let tz = z + ahead * gait - x * ahead * spun + stood;
      let ty = lift * 0.2 * Math.max(gait, spin) + settle * (0.5 + 0.5 * Math.sin(offset * 12));
      if (upper === feeling) { ty += reach * taps * 0.34; tz += reach * 0.26; tx -= side * reach * 0.06; }
      // Dig in: the spears hack at the ground by turns, then follow the body down
      const hack = Math.max(0, Math.sin(s.time * 24 + offset * 12.6)) * thrash;
      const tuck = 1 - down * 0.45;
      ty += hack * 0.32 - down * 0.85 - hit * 0.1;
      tx *= tuck * (1 + hack * 0.12); tz *= tuck * (1 + hack * 0.12);
      if (dead > 0) {
        // The legs slide apart under the body; those on the high side draw up one after another, then fall open and lie flat
        const limp = smooth(s.death * 3.6 - 1.4 - offset * 0.3);
        const curl = smooth(s.death * 4 - 0.35 - offset * 0.7) * (side > 0 ? 1 : 0.15) * (1 - limp);
        const splay = 1 + dead * 0.2 + slump * 0.32 + limp * 0.16 - curl * 0.5;
        tx = x * splay; tz = z * splay;
        ty = curl * 0.3;
      }
      plant(leg, p[upper], p[lower], tx, ty, tz, down * 0.52 + hit * 0.12);
    }
  });
}

/** Long spears that lie hidden in the back and surge out of the seam behind the hood when it strikes. */
function buildLances(b: ModelBuilder): void {
  for (const [x, z, height, lean] of [[0, -0.2, 1.3, 0], [0.12, -0.17, 1.12, 0.2], [0.13, -0.33, 0.86, 0.34], [0.24, -0.1, 0.92, 0.52]] as const) {
    for (const side of x === 0 ? [1] : [1, -1]) {
      const p = (t: number): Vec3 => [(x + lean * height * t ** 1.4) * side, 0.36 + height * t, z + 0.3 * height * t * t - 0.05 * Math.sin(t * Math.PI)];
      b.addSculpt('lance', loft([p(0), p(0.35), p(0.7), p(1)], [0.05, 0.06, 0.04, 0.001], (t, a) => mix(mix(polished(GLYPH), KNUCKLE, t * 5 - 1), IVORY, t * 2.4 - 0.6 - Math.max(0, Math.cos(a * 2)) * 0.3), {
        segments: 6, steps: 8, side: [1, 0, 0.01], relief: (t) => (t > 0.15 && t < 0.6 && Math.round(t * 8) % 2 === 1 ? 0.008 : 0),
      }));
    }
  }
}

function buildBody(b: ModelBuilder): void {
  const fibre = (x: number, y: number, z: number): number => Math.sin(z * 48 + Math.atan2(x, y - 0.4) * 7 + noise3(x * 8, y * 8, z * 8) * 2.6);
  const skin = (x: number, y: number, z: number): Surface => mix(mix(SINEW_DARK, SINEW, 0.5 + fibre(x, y, z) * 0.5), SHELL, (0.33 - y) * 9 + noise3(x * 9, y * 9, z * 9) * 0.25);
  const trunk = blendAll(0.1, ellipsoid(0, 0.44, 0.06, 0.23, 0.17, 0.3), mirrorX(ball(0.17, 0.4, 0.21, 0.085)), mirrorX(ball(0.2, 0.4, 0.0, 0.09)), mirrorX(ball(0.17, 0.4, -0.21, 0.085)),
    limb([0, 0.44, 0.2], [0, 0.4, 0.4], 0.13, 0.095));
  b.addSculpt('body', sculpt(displace(trunk, (x, y, z) => fibre(x, y, z) * 0.006), { min: [-0.32, 0.22, -0.34], max: [0.32, 0.66, 0.52], cell: 0.049, paint: skin }));
  // Sinews that carry the hood
  for (const [x0, z0, x1, z1] of [[0.2, 0.24, 0.27, 0.22], [0.24, 0.08, 0.33, 0.08], [0.22, -0.1, 0.31, -0.08]] as const) {
    b.addSculpt('body', loft([[x0 * 0.9, 0.4, z0], [x1 * 0.95, 0.47, (z0 + z1) / 2], [x1 * 0.85, 0.63, z1]], [0.034, 0.022, 0.034], (t) => mix(SINEW, SINEW_DARK, Math.sin(t * 9) * 0.5 + 0.3), { segments: 7, steps: 5 }), {}, { mirror: true });
  }

  const tail = blendAll(0.09, ellipsoid(0, 0.47, -0.26, 0.2, 0.14, 0.18), ellipsoid(0, 0.41, -0.46, 0.13, 0.095, 0.14));
  b.addSculpt('rear', sculpt(displace(tail, (x, y, z) => fibre(x, y, z) * 0.006), { min: [-0.26, 0.26, -0.64], max: [0.26, 0.64, -0.06], cell: 0.05, paint: skin }));
  // Abdomen: overlapping back plates, each with a scored colour channel and a pair of side hooks
  const plates = [[-0.14, 0.52, 0.26, 0.17, 0.2, 0.2], [-0.3, 0.485, 0.225, 0.15, 0.19, -0.02], [-0.43, 0.435, 0.17, 0.12, 0.19, -0.3]] as const;
  plates.forEach(([z, y, w, h, l, pitch]) => {
    b.addSculpt('rear', plateOf({
      grid: [16, 8], thickness: 0.022, rim: HORN,
      at: (u, v) => {
        const wide = w * (0.9 + 0.22 * Math.sin(v * Math.PI));
        return [wide * Math.sin(u * 1.45), h * Math.cos(u * 1.45) + v * v * 0.035, -v * l - (1 - Math.abs(u)) * v * 0.07 + 0.03 * Math.abs(u)];
      },
      relief: (u, v) => (Math.abs(u) < 0.07 ? 0.02 * (0.3 + v) : 0) + (v > 0.35 && v < 0.65 ? -0.008 : 0.006) + (Math.abs(Math.abs(u) - 0.62) < 0.07 ? 0.01 : 0),
      paint: (u, v) => mix(mix(GLYPH, GLYPH_DARK, 0.35 + Math.abs(u) * 0.7 - v * 0.5 + (v > 0.35 && v < 0.65 ? 0.35 : 0)), SHELL_DARK, Math.max((v - 0.84) * 6, (Math.abs(u) - 0.86) * 7)),
    }), { at: [0, y, z], rot: [pitch, 0, 0] });
    b.addSculpt('rear', horned([[w * 0.9, y + h * 0.15, z - l * 0.5], [w * 1.25, y + h * 0.32, z - l * 0.85], [w * 1.42, y + h * 0.8, z - l * 1.45]], 0.03, SHELL_DARK, HORN, { segments: 6, steps: 5, rings: 2 }), {}, { mirror: true });
    b.addSculpt('rear', horned([[0, y + h * 0.9, z - l * 0.7], [0, y + h * 1.25, z - l * 0.95], [0, y + h * 1.55, z - l * 1.5]], 0.034, SHELL_DARK, HORN, { segments: 6, steps: 5, rings: 2 }));
  });
  b.addSculpt('rear', horned([[0, 0.42, -0.56], [0, 0.4, -0.68], [0, 0.46, -0.79]], 0.05, SHELL, HORN, { segments: 7, steps: 7, rings: 3 }));
}

function buildHood(b: ModelBuilder): void {
  b.addSculpt('body', plateOf({
    grid: [26, 27], thickness: 0.034, rim: HORN, inside: true, at: hood,
    relief: (u, v) => {
      const a = Math.abs(u);
      const fade = smooth((1 - a) * 5) * smooth(v * 6);
      const keel = Math.exp(-((u * 7) ** 2)) * 0.022;
      const seam = Math.abs(a - 0.5) < 0.04 ? -0.012 : 0;
      return (rib(v) * 0.012 + seam) * fade + keel + smooth((a - 0.86) * 9) * 0.014 + noise3(u * 7, v * 9, 3) * 0.006 * fade;
    },
    paint: (u, v) => {
      const a = Math.abs(u);
      const r = rib(v);
      // One red shield, scored with dark chevrons that deepen toward the flanks
      const scored = v > 0.1 && v < 0.94;
      const base = mix(GLYPH, r < -0.1 && scored ? SHELL_DARK : GLYPH_DARK, r < -0.1 && scored ? 0.8 : (a - 0.55) * 1.7 + (0.2 - r) * 0.12);
      return mix({ ...base, rough: 0.62 }, SHELL_DARK, Math.max((a - 0.88) * 7, (0.05 - v) * 14, (v - 0.95) * 14));
    },
  }));
  // Studs on the hood: one boss in the middle of the brow, lesser ones on the ribs
  const stud = (u: number, v: number, radius: number, length: number): void => {
    const p = hood(u, v);
    const q = hood(u, v + 0.02);
    const w = hood(u + 0.02, v);
    const n: Vec3 = [(w[1] - p[1]) * (q[2] - p[2]) - (w[2] - p[2]) * (q[1] - p[1]), (w[2] - p[2]) * (q[0] - p[0]) - (w[0] - p[0]) * (q[2] - p[2]), (w[0] - p[0]) * (q[1] - p[1]) - (w[1] - p[1]) * (q[0] - p[0])];
    const l = Math.hypot(...n) || 1;
    const at = (d: number, back: number): Vec3 => [p[0] + (n[0] / l) * d, p[1] + (n[1] / l) * d, p[2] + (n[2] / l) * d - back];
    b.addSculpt('body', loft([at(-0.02, 0), at(length * 0.25, 0), at(length, length * 0.35)], [radius * 1.35, radius, 0.001], (t) => (t < 0.3 ? polished(SHELL_DARK) : mix(polished(SHELL_LIGHT), polished(HORN), t * 2.4 - 0.6)),
      { segments: 7, steps: 5, side: [1, 0, 0.01] }), {}, u === 0 ? {} : { mirror: true });
  };
  stud(0, 0.24, 0.042, 0.1);
  stud(0.46, 0.17, 0.026, 0.07);
  stud(0.58, 0.4, 0.03, 0.09);
  stud(0.62, 0.62, 0.03, 0.09);

  // Crown along the rear rim: thick horns in swollen sockets
  const crown: ReadonlyArray<readonly [number, number, number, number]> = [
    // u, v, length, radius
    [0, 0.97, 0.4, 0.064], [0.3, 0.965, 0.38, 0.06], [0.58, 0.95, 0.36, 0.056], [0.84, 0.9, 0.31, 0.05], [0.95, 0.68, 0.2, 0.04], [0.96, 0.45, 0.15, 0.032],
  ];
  crown.forEach(([u, v, length, radius], i) => {
    for (const side of u === 0 ? [1] : [1, -1]) {
      const [x, y, z] = hood(u * side, v);
      // Fans out from upright in the middle to nearly level at the flanks
      const lean = u * 1.15;
      const back = 0.95 * (1 - u * 0.6);
      const deep = i > 3 ? 0.4 : 1;
      const dx = Math.sin(lean) * side;
      const dy = Math.cos(lean) * 0.95;
      const from: Vec3 = [x - dx * 0.05 * deep, y - 0.05 * deep, z + 0.03 * deep];
      const middle: Vec3 = [x + dx * length * 0.45, y + dy * length * 0.45, z - back * length * 0.35];
      const tip: Vec3 = [x + dx * length * 0.9, y + dy * length + u * 0.05, z - back * length * 1.05];
      const part = i > 3 ? 'body' : i % 2 === 0 ? 'crownA' : 'crownB';
      // The root swells out of the shell; a wet coloured collar sits above its first ring
      b.addSculpt(part, loft([[x - dx * 0.07 * deep, y - 0.08 * deep, z + 0.05 * deep], from, middle, tip], [radius * 1.75, radius * 1.22, radius * 0.74, 0.001],
        (t) => (t < 0.42 ? polished(SHELL_DARK) : t < 0.52 ? polished(GLYPH) : t < 0.56 ? polished(SHELL_DARK) : mix(polished(HORN), polished(CROWN), t * 4 - 2.1)), {
          segments: 8, steps: 12, side: [1, 0, 0.01],
          relief: (t, a) => (t > 0.4 && t < 0.52 ? -radius * 0.05 : t >= 0.52 && t < 0.8 && Math.round(t * 12) % 2 === 1 ? -radius * 0.09 : 0) + (t < 0.4 ? Math.cos(a * 3) * radius * 0.08 : 0),
        }));
    }
  });
}

function buildHead(b: ModelBuilder): void {
  // Low, broad skull with a fixed grin, slung under the front of the hood
  const skull = carve(0.014, blendAll(0.04, ellipsoid(0, 0.375, 0.48, 0.105, 0.075, 0.13), ellipsoid(0, 0.35, 0.6, 0.07, 0.045, 0.075), mirrorX(limb([0.09, 0.355, 0.48], [0.045, 0.335, 0.635], 0.034, 0.02)),
    mirrorX(limb([0.09, 0.42, 0.5], [0.025, 0.385, 0.64], 0.028, 0.017))), mirrorX(ellipsoid(0.082, 0.382, 0.585, 0.03, 0.016, 0.038)));
  b.addSculpt('head', sculpt(displace(skull, (x, y, z) => noise3(x * 24, y * 24, z * 24) * 0.004), {
    min: [-0.17, 0.26, 0.32], max: [0.17, 0.49, 0.71], cell: 0.027,
    paint: (x, y, z, _nx, ny) => mix(mix(SHELL_LIGHT, SHELL, 0.45 + noise3(x * 18, y * 18, z * 18)), SINEW_DARK, Math.max((0.42 - z) * 10, -ny * 1.4 - 0.5, 1.6 - Math.hypot(y - 0.382, (z - 0.585) * 0.5) * 60)),
  }));
  b.add('head', sphere(0.015, 8), EYE, { at: [0.068, 0.381, 0.588], scale: [0.7, 0.6, 1.4], rot: [0.35, -0.4, 0] }, true);
  // Brow horn
  b.addSculpt('head', horned([[0, 0.405, 0.58], [0, 0.45, 0.72], [0, 0.435, 0.93]], 0.038, SHELL_DARK, IVORY_HORN, { segments: 8, steps: 9, rings: 4 }));
  for (let i = 0; i < 6; i++) {
    const x = 0.08 - i * 0.0085 - (i === 5 ? 0.014 : 0);
    const z = 0.51 + i * 0.029;
    const long = 0.036 + (i % 2) * 0.012;
    b.addSculpt('head', horned([[x, 0.327, z], [x * 1.04, 0.315 - long * 0.5, z + 0.007], [x, 0.32 - long, z + 0.005]], 0.012, GUM, IVORY, { segments: 4, steps: 3 }), {}, { mirror: true });
  }
  b.addSculpt('jaw', sculpt(blendAll(0.025, limb([0, 0.3, 0.46], [0, 0.265, 0.6], 0.05, 0.028), mirrorX(limb([0.085, 0.325, 0.44], [0.036, 0.268, 0.62], 0.028, 0.018))), {
    min: [-0.13, 0.21, 0.39], max: [0.13, 0.37, 0.66], cell: 0.028, paint: (_x, y, z) => mix(SHELL, SINEW_DARK, (y - 0.295) * 30 + (0.47 - z) * 7),
  }));
  for (let i = 0; i < 4; i++) {
    const x = 0.066 - i * 0.011;
    const z = 0.54 + i * 0.028;
    b.addSculpt('jaw', horned([[x, 0.302 - i * 0.006, z], [x, 0.32 - i * 0.006, z + 0.004], [x * 0.95, 0.346 - i * 0.006, z]], 0.0105, GUM, IVORY, { segments: 4, steps: 3 }), {}, { mirror: true });
  }
  b.addSculpt('jaw', horned([[0.085, 0.3, 0.5], [0.15, 0.26, 0.6], [0.1, 0.25, 0.73]], 0.026, KNUCKLE, IVORY, { segments: 7, steps: 7 }), {}, { mirror: true });
}
const IVORY_HORN = tint(HORN, 0xd8c49c);

/** Armoured thigh, hinged knee, plated shin that runs out into a long spear. */
function buildLeg(b: ModelBuilder, upper: string, lower: string, leg: PlantedLeg): void {
  const { hip, foot } = leg;
  const ox = Math.sin(leg.yaw);
  const oz = Math.cos(leg.yaw);
  /** Point in the plane of the leg: distance from the hip, height, and a sideways step. */
  const at = (out: number, y: number, cross = 0): Vec3 => [hip[0] + ox * out - oz * cross, y, hip[2] + oz * out + ox * cross];
  const kneeOut = Math.cos(leg.thighAngle) * leg.thigh;
  const kneeY = hip[1] + Math.sin(leg.thighAngle) * leg.thigh;
  const footOut = Math.hypot(foot[0] - hip[0], foot[2] - hip[2]);
  b.part(upper, hip, 'body').part(lower, at(kneeOut, kneeY), upper);
  const across: Vec3 = [-oz, 0, ox];

  // Thigh: corded muscle that shows below two overlapping shells
  const thigh = (f: number, up: number, cross = 0): Vec3 => at(kneeOut * f - up * 0.6, hip[1] + (kneeY - hip[1]) * f + Math.sin(f * Math.PI) * 0.03 + up * 0.8, cross);
  b.addSculpt(upper, loft([thigh(-0.1, 0), thigh(0.35, 0), thigh(0.72, 0), thigh(1, 0)], [0.082, 0.078, 0.052, 0.046], (t, a) => mix(Math.cos(a * 4) > 0 ? SINEW : SINEW_DARK, SHELL_DARK, t * 3 - 2.1), {
    segments: 8, steps: 6, side: across, relief: (t, a) => Math.cos(a * 4) * 0.009 * Math.sin(t * Math.PI),
  }));
  for (const [f0, f1, w, spur] of [[0.0, 0.6, 0.1, 0.02], [0.48, 1.0, 0.082, 0.05]] as const) {
    b.addSculpt(upper, plateOf({
      grid: [8, 5], thickness: 0.018, rim: HORN, flush: true,
      at: (u, v) => {
        const a = u * 1.45;
        const r = w * (0.82 + 0.22 * Math.sin(Math.max(0, v) * Math.PI)) * (1 - 0.18 * v);
        return thigh(f0 + (f1 - f0) * (v + (1 - Math.abs(u)) * v * 0.18), r * Math.cos(a) * 0.95 + Math.max(0, v) ** 3 * spur, r * Math.sin(a));
      },
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.014 : 0) - (Math.abs(Math.abs(u) - 0.5) < 0.05 && v > 0.1 ? 0.008 : 0),
      paint: (u, v) => mix(mix(SHELL, SHELL_LIGHT, Math.abs(u) < 0.05 ? 0.5 : v * 0.3), HORN, (Math.max(u * u, v) - 0.76) * 3.4),
    }));
  }

  // Knee: a dark hinge pin across the leg, clasped by the thigh and capped by the barbed head of the shin
  b.addSculpt(lower, loft([at(kneeOut, kneeY, -0.07), at(kneeOut, kneeY, -0.055), at(kneeOut, kneeY, 0.055), at(kneeOut, kneeY, 0.07)], [0.038, 0.05, 0.05, 0.036], (t) => polished(Math.abs(t - 0.5) > 0.42 ? SHELL : SHELL_DARK), {
    segments: 8, steps: 6, side: [0, 1, 0],
  }));
  for (const cross of [1, -1]) {
    b.addSculpt(upper, plateOf({
      grid: [6, 3], thickness: 0.02, rim: HORN, flush: true,
      at: (u, v) => at(kneeOut - 0.1 + v * 0.125, kneeY - 0.045 + v * 0.045 + u * cross * -(0.05 - 0.018 * v), cross * (0.056 + 0.016 * Math.cos(u * 1.4) * Math.sin((0.2 + v * 0.7) * Math.PI))),
      paint: (u, v) => mix(SHELL_DARK, SHELL_LIGHT, v * 0.8 + 0.3 - Math.abs(u) * 0.3),
    }));
  }
  b.addSculpt(lower, horned([at(kneeOut + 0.02, kneeY + 0.03), at(kneeOut + 0.045, kneeY + 0.11), at(kneeOut + 0.02, kneeY + 0.2)], 0.034, SHELL_DARK, HORN, { segments: 6, steps: 6, rings: 2 }));

  // Spear: bows out from the knee, then runs straight into the ground. Ridged front and back, hollow at the sides
  const line = (f: number): readonly [number, number] => {
    const bow = Math.sin(Math.min(1, f * 1.15) * Math.PI) * 0.085;
    return [kneeOut + (footOut - kneeOut) * f + bow, kneeY * (1 - f) - 0.012 * f + bow * 0.35];
  };
  const shin = (f: number, up = 0, cross = 0): Vec3 => { const [o, y] = line(f); return at(o + up, y + up * 0.35, cross); };
  b.addSculpt(lower, loft([shin(0.01), shin(0.2), shin(0.45), shin(0.72), shin(1)], [0.048, 0.06, 0.05, 0.034, 0.0012],
    (t, a) => mix(mix(SHELL_DARK, KNUCKLE, t * 4 - 0.6), IVORY, t * 2.4 - 0.95 + Math.abs(Math.cos(a)) * 0.35 - 0.1), {
      segments: 8, steps: 12, side: across,
      section: (t, a) => [1 + 0.32 * Math.cos(a) ** 4, 0.8 - 0.22 * Math.min(1, t * 2) + 0.05 * Math.abs(Math.sin(a))],
      relief: (t, a) => (Math.abs(Math.sin(a)) > 0.9 && t > 0.35 && t < 0.85 ? -0.007 : 0) + (t > 0.42 && t < 0.9 && Math.cos(a) > 0.9 ? 0.012 * ((t * 12) % 2 < 1 ? 1 : -0.4) : 0),
    }));
  // Two greaves clasp the upper shin, the lower one tucked under the first
  for (const [f0, f1, w, spur] of [[0.2, 0.42, 0.056, 0.03], [0.02, 0.26, 0.076, 0.045]] as const) {
    b.addSculpt(lower, plateOf({
      grid: [8, 5], thickness: 0.016, rim: HORN, flush: true,
      at: (u, v) => {
        const a = u * 1.6;
        const r = w * (0.85 + 0.2 * Math.sin(Math.max(0, v) * Math.PI));
        return shin(f0 + (f1 - f0) * (v + (1 - Math.abs(u)) * v * 0.3), r * Math.cos(a) * 1.05 + Math.max(0, v) ** 2 * spur, r * Math.sin(a) * 0.76);
      },
      relief: (u, v) => (Math.abs(u) < 0.05 ? 0.013 : 0) - (Math.abs(Math.abs(u) - 0.5) < 0.05 && v > 0.1 ? 0.007 : 0),
      paint: (u, v) => mix(mix(mix(SHELL_DARK, SHELL, v * 1.4), SHELL_LIGHT, (1 - Math.abs(u)) * 0.5 - 0.1), HORN, (Math.max(u * u, v) - 0.8) * 3.4),
    }));
  }
  // Barbs that grip when it pulls: a pair beside the knee and two down the inside
  for (const cross of [0.055, -0.055]) b.addSculpt(lower, horned([shin(0.12, 0, cross), shin(0.16, 0.03, cross * 2.1), shin(0.27, 0.05, cross * 2.7)], 0.022, SHELL, HORN, { segments: 5, steps: 4 }));
  b.addSculpt(lower, horned([shin(0.3, -0.03), shin(0.36, -0.11), shin(0.52, -0.13)], 0.026, KNUCKLE, IVORY, { segments: 5, steps: 5 }));
  b.addSculpt(lower, horned([shin(0.52, -0.025), shin(0.57, -0.07), shin(0.68, -0.075)], 0.018, KNUCKLE, IVORY, { segments: 5, steps: 4 }));
}
