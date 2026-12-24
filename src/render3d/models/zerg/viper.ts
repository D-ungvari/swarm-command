import {
  ball, blendAll, carve, clamp01, Detail, ellipsoid, limb, mirrorX, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { blow, coil, recoil } from '../../kit/anim';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { along, bank, chainCoord, FlyerBuilder, mixPoint, mixSurface, onSurface, segment, tube } from './flyerKit';
import { blade, bump, grain, HIDE, hornPaint, patch, pointing, profile, relief, sac, sacPaint, settle, spike, step } from './flyerParts';

const TAIL = ['tail0', 'tail1', 'tail2', 'tail3', 'tail4'] as const;
const ARMS = [['armL0', 'armL1', 'armL2', 'pinL'], ['armR0', 'armR1', 'armR2', 'pinR']] as const;
const WINGS = [['wingL0', 'wingL1', 'wingL2'], ['wingR0', 'wingR1', 'wingR2']] as const;
const HOODS = ['hoodL', 'hoodR'] as const;

/** Root of the tongue, and how far it lashes out, in tiles. */
const TONGUE: Vec3 = [0, -0.21, 0.69];
const REACH = 1.7;

/** Sulphur yellow: the glands on the hood, the throat and the eyes, and nothing else in the swarm. */
const VENOM: Surface = { color: 0xe07800, metal: 0, rough: 0.34, glow: 0.12, detail: S.acid.detail };
const VENOM_LIT: Surface = { color: 0xffa400, metal: 0, rough: 0.3, glow: 0.3, detail: S.acid.detail };
const VENOM_RIM: Surface = { color: 0x3a1c08, metal: 0, rough: 0.4, detail: Detail.Flesh };
/** The owner's colour, brightest on the hood. */
const COWL = tint(S.chitinTeam, 0xb0707a, { rough: 0.4, team: 0.92 });
const COWL_DEEP = tint(S.chitinTeam, 0x46202e, { rough: 0.48, team: 0.6 });
const HORN = { ...HIDE.shellDeep, color: 0x3a2a24, rough: 0.36 };

const venom = (t: number): Surface => (t < 0.35 ? mixSurface(VENOM_RIM, VENOM, t / 0.35) : mixSurface(VENOM, VENOM_LIT, (t - 0.35) / 0.65));

/** Ribs along each side of the hood. */
const RIBS = 4;

/** Cobra hood from the brow (v = 0) to the shoulders (v = 1), u from -1 to 1 across. */
function hoodAt(u: number, v: number): Vec3 {
  const a = Math.abs(u);
  // The rim is drawn out to a tooth at the end of each rib
  const tooth = 1 - 0.13 * Math.abs(Math.sin(v * Math.PI * RIBS)) * a ** 3;
  const half = profile([0.17, 0.31, 0.47, 0.57, 0.56, 0.42, 0.18], v) * tooth;
  const ridge = profile([0.13, 0.18, 0.225, 0.245, 0.24, 0.22, 0.19], v);
  return [u * half, ridge - 0.17 * a ** 2.1 * (half / 0.55), 0.54 - 0.74 * v - 0.08 * a * a];
}

/** Broad sail: the owner's colour, warm where it is stretched, dark at the spars. `f` runs across one panel. */
function sailPaint(s: number, v: number, f: number): Surface {
  const web: Surface = { color: 0x5e343c, metal: 0, rough: 0.72, team: 0.45, glow: 0.02, detail: Detail.Membrane };
  const deep: Surface = { color: 0x2a161c, metal: 0, rough: 0.72, team: 0.2, detail: Detail.Membrane };
  const lit: Surface = { color: 0x8e4c4a, metal: 0, rough: 0.68, team: 0.55, glow: 0.05, detail: Detail.Membrane };
  const middle = Math.sin(Math.PI * f) * Math.sin(Math.PI * clamp01(v * 0.8 + 0.12));
  return mixSurface(mixSurface(deep, web, middle * 2.6), mixSurface(lit, deep, (v - 0.9) * 8 + (0.1 - s) * 8), Math.max(middle * 1.2 - 0.7, (v - 0.9) * 8, (0.1 - s) * 8));
}

/** Heavy-headed raider of the air: a hooked beak under a cobra hood with burning yellow glands, two broad sails, short grasping arms and a sting. */
export function viper(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('neck', [0, 0.03, 0.2], 'body')
    .part('head', [0, 0, 0.36], 'neck')
    .part('jaw', [0, -0.14, 0.48], 'head');
  HOODS.forEach((name, side) => b.part(name, [side ? -0.09 : 0.09, 0.17, 0.2], 'neck'));

  // Thick trunk, deepest at the shoulders, tucked in where the tail begins
  const trunk = blendAll(0.09,
    limb([0, -0.03, 0.46], [0, 0.02, 0.2], 0.12, 0.17),
    ellipsoid(0, 0.0, 0.0, 0.205, 0.19, 0.27),
    limb([0, 0.0, -0.1], [0, 0.03, -0.42], 0.16, 0.095),
    mirrorX(limb([0.1, 0.04, 0.1], [0.19, 0.06, 0.02], 0.1, 0.07)));
  const chest = relief(trunk, (x, y, z) => (y < 0.04 ? Math.sin(z * 40 + y * 20) * 0.008 : 0) + noise3(x * 15, y * 15, z * 15) * 0.008);
  b.addChain(['body', 'neck'], sculpt(chest, {
    min: [-0.3, -0.24, -0.52], max: [0.3, 0.25, 0.6], cell: 0.042, occlusion: 0,
    paint: (x, y, z) => {
      const n = noise3(x * 11, y * 11, z * 11) * 0.5;
      return y < -0.06 ? mixSurface(HIDE.skin, HIDE.skinPale, (-0.06 - y) * 7 + n) : mixSurface(HIDE.skin, HIDE.skinDeep, 0.5 + n + y * 3);
    },
  }), (_x, _y, z) => chainCoord([0.2], z, 0.16));

  // Saddle of shell plates from the hood to the tail
  for (let i = 0; i < 4; i++) {
    const w = [0.17, 0.185, 0.155, 0.115][i];
    const from = 0.08 - i * 0.125;
    b.addSculpt('body', patch({
      grid: [12, 4], thickness: 0.018, out: [0, 1, 0],
      point: (u, v) => {
        const x = u * 2 - 1;
        const ax = Math.abs(x);
        return [x * w * (0.92 + 0.14 * v), profile([0.205, 0.2, 0.17, 0.135, 0.12], (i + v) / 4) + 0.03 * v * v + 0.022 * bump(x, 0, 0.16) - 0.13 * ax ** 2.2, from - v * 0.165 + 0.05 * ax * v - 0.02 * (1 - ax) * v];
      },
      paint: (u, v) => {
        const x = Math.abs(u * 2 - 1);
        return mixSurface(mixSurface(mixSurface(COWL_DEEP, COWL, v * 1.5 - 0.1), HIDE.shellDeep, (x - 0.6) * 5), HIDE.shellRim, step(0.8, 1, v) * 0.8 + bump(x, 0, 0.07) * 0.3);
      },
    }));
    b.addSculpt('body', spike([[0, 0.2 - i * 0.022, from - 0.1], [0, 0.265 - i * 0.02, from - 0.14], [0, 0.3 - i * 0.02, from - 0.23]], 0.034 - i * 0.003, { steps: 5, around: 6 }));
  }

  // Hood: one broad ribbed cowl that opens when it strikes
  const ribAt = (v: number): number => 1 - Math.abs(Math.sin(v * Math.PI * RIBS));
  b.addChain(['hoodR', 'neck', 'hoodL'], patch({
    grid: [26, 20], thickness: 0.026, out: [0, 1, 0], rim: HIDE.shellRim, inside: HIDE.skinDeep,
    point: (s, v) => {
      const u = s * 2 - 1;
      const p = hoodAt(u, v);
      return [p[0], p[1] + 0.024 * ribAt(v) * smooth(Math.abs(u) * 2.4) + 0.03 * bump(u, 0, 0.1), p[2]];
    },
    paint: (s, v) => {
      const a = Math.abs(s * 2 - 1);
      const rib = ribAt(v) * smooth(a * 2.4);
      const skin = mixSurface(COWL_DEEP, COWL, 0.35 + rib * 0.7 + a * 0.5 - (0.12 - v) * 5);
      const ridge = mixSurface(skin, HORN, (0.13 - a) * 14);
      return mixSurface(ridge, HIDE.shellRim, Math.max((a - 0.93) * 9, (v - 0.95) * 9));
    },
  }), (x) => 1 + Math.max(-1, Math.min(1, x / 0.2)));
  HOODS.forEach((name, side) => {
    const place = side ? { scale: [-1, 1, 1] as Vec3 } : {};
    // Glands in two rows that meet at the brow like an arrowhead, smallest in front
    for (const [u, v, r] of [[0.55, 0.72, 0.105], [0.46, 0.49, 0.086], [0.36, 0.28, 0.064]] as const) {
      const at = hoodAt(u, v);
      b.addSculpt(name, venomSac([r * 0.92, r * 0.62, r * 1.18]), { ...place, at: [at[0] * (side ? -1 : 1), at[1] - r * 0.02, at[2]], rot: [0, side ? 0.35 : -0.35, side ? 0.28 : -0.28] });
    }
    // Barbs where the ribs run out
    for (const v of [0.25, 0.5, 0.75]) {
      const p = hoodAt(0.93, v);
      b.addSculpt(name, spike([[p[0] - 0.03, p[1] + 0.012, p[2] + 0.01], [p[0] + 0.05, p[1], p[2] - 0.02], [p[0] + 0.11, p[1] + 0.03, p[2] - 0.11]], 0.032, { steps: 6, around: 6 }), place);
    }
  });

  buildHead(b);
  buildWings(b);
  buildArms(b);
  buildTail(b);

  // Tongue with a barbed grapple, rolled up in the gullet until it is needed
  b.part('tongue', TONGUE, 'head').part('barb', [TONGUE[0], TONGUE[1], TONGUE[2] + 0.1], 'head');
  b.addSculpt('tongue', tube([0, 1, 2, 3, 4, 5, 6].map((i): Vec3 => [Math.sin(i * 1.05) * 0.016, TONGUE[1] + Math.sin(i * 2.1) * 0.008, TONGUE[2] + i / 60]), {
    steps: 12, around: 6, radius: (t) => 0.024 - 0.007 * t + 0.003 * Math.sin(t * 38), paint: (t) => mixSurface(HIDE.skinPale, HIDE.skin, t),
  }));
  for (const [x, y] of [[0, 1], [0.87, -0.5], [-0.87, -0.5]] as const) {
    const z = TONGUE[2] + 0.1;
    b.addSculpt('barb', spike([[0, TONGUE[1], z - 0.02], [x * 0.03, TONGUE[1] + y * 0.03, z + 0.035], [x * 0.045, TONGUE[1] + y * 0.045, z], [x * 0.05, TONGUE[1] + y * 0.05, z - 0.045]], 0.015, { around: 5, steps: 4 }));
  }

  return b.build({ height: 0.6, radius: 0.78, hover: 2.6, muzzles: [{ part: 'head', at: [0, -0.21, 0.93] }] }, (p, s) => {
    const dying = smooth(s.death * 3);
    const fallen = Math.min(1, s.death * 1.15);
    // The air holds the wings up while it falls
    const stream = Math.sin(fallen * Math.PI) * dying;
    const alive = 1 - dying;
    const t = s.time + s.seed * 35;
    const draw = coil(s, 0.35) * alive;
    const lash = blow(s, 0.5) * alive;
    const jolt = recoil(s, 0.35) * s.combat * alive;
    const calm = (1 - s.move) * (1 - s.combat) * alive;
    const drift = settle(s.move, 0, 6);
    // One wave runs from the head through the trunk to the sting, as in a swimming eel
    const swim = t * 1.7 + s.stride * 1.45;
    const wave = (lag: number): number => Math.sin(swim - lag) * alive;
    const sway = 0.3 + 0.7 * s.move;
    // Broad wings row slowly; the trunk rises as they press down
    const beat = t * 5.6;
    p.body.x = wave(0.6) * 0.04 * sway;
    p.body.y = Math.sin(t * 1.2) * 0.03 * alive - Math.sin(beat - 0.5) * 0.035 * alive;
    p.body.z = drift * 0.16 - draw * 0.12 + lash * 0.14 - jolt * 0.06;
    p.body.rx = 0.12 * s.move - 0.1 * (1 - s.move) + Math.sin(beat - 1.2) * 0.025 * alive - drift * 0.42 - draw * 0.16 + lash * 0.18;
    p.body.ry = wave(0.9) * 0.08 * sway + s.turn * 0.04;
    p.body.rz = bank(s.turn, 0.3) + wave(1.3) * 0.1 * sway;
    // The neck leads the wave; the head keeps looking where it is going
    p.neck.ry = wave(0) * 0.13 * sway + s.turn * 0.07 + Math.sin(t * 0.55) * 0.16 * calm + s.aim * 0.25 * s.combat;
    p.neck.rx = Math.sin(t * 1.2 + 0.7) * 0.04 * alive - 0.08 * s.move + 0.06 * (1 - s.move) + drift * 0.2 - draw * 0.32 + lash * 0.24;
    p.head.ry = -(p.neck.ry + p.body.ry) * 0.75 + Math.sin(t * 0.55 - 0.6) * 0.2 * calm + s.aim * 0.6 * s.combat + s.turn * 0.08;
    p.head.rx = -0.06 * s.move + 0.03 + drift * 0.25 + draw * 0.2 - lash * 0.26 + Math.sin(t * 1.2 + 0.2) * 0.04 * alive + dying * 0.4;
    p.head.rz = -p.body.rz * 0.5;
    const yawn = Math.max(0, Math.sin(t * 0.8)) ** 6 * calm;
    p.jaw.rx = 0.05 + draw * 0.18 + lash * 0.6 + yawn * 0.25 + dying * 0.4;
    // The hood breathes at rest, folds along the neck in flight, and flares wide before it strikes
    const flare = draw + lash * 0.8 + yawn * 0.4;
    p.hoodL.rz = Math.sin(t * 1.2 - 0.6) * 0.05 * alive - 0.03 * s.move + flare * 0.34 - dying * 0.5;
    p.hoodR.rz = -p.hoodL.rz;
    p.hoodL.sx = p.hoodR.sx = 1 - 0.06 * s.move + flare * 0.14 - dying * 0.25;
    // The tongue lashes out and reels in again; hidden while it is rolled up
    const out = lash ** 1.5;
    p.tongue.sz = 0.4 + out * REACH * 10;
    p.barb.z = -0.06 + out * REACH;
    p.tongue.sx = p.tongue.sy = p.barb.sx = p.barb.sy = p.barb.sz = 0.4 + 0.6 * smooth(out * 8);
    // Each joint of a wing follows the one before, so the stroke runs out to the tip; braking tilts them back
    const swept = 0.2 * s.move - drift * 0.25 - draw * 0.12;
    const spread = drift * 0.22 + draw * 0.3 - lash * 0.3;
    const row = (0.75 + 0.25 * s.move) * alive;
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const [root, middle, tip] = WINGS[i];
      const late = beat - i * 0.12;
      p[root].rz = m * (0.06 + Math.sin(late) * 0.27 * row + spread + stream * 0.95 - fallen * 0.1);
      p[root].rx = Math.cos(late) * 0.13 * row - drift * 0.4;
      p[root].ry = m * (swept + dying * 0.25);
      p[middle].rz = m * (Math.sin(late - 0.8) * 0.26 * row + spread * 0.6 + stream * 0.5);
      p[middle].ry = m * swept * 0.6;
      p[tip].rz = m * (Math.sin(late - 1.6) * 0.32 * row + spread * 0.5 + stream * 0.4 - fallen * 0.15);
      p[tip].ry = m * swept * 0.8;
    }
    // Arms are tucked under the hood in flight and swing ahead when it stops; at rest the claws pick at the air one after the other
    for (let i = 0; i < 2; i++) {
      const m = i ? -1 : 1;
      const names = ARMS[i];
      const phase = t * 0.9 + i * 2.2;
      const pick = Math.max(0, Math.sin(phase)) ** 3 * calm;
      const late = settle(s.move, 0.1, 6);
      p[names[0]].rx = 0.3 * s.move + wave(1 + i * 0.4) * 0.08 - drift * 0.4 - draw * 0.4 + lash * 0.12 - pick * 0.14 + dying * 0.3;
      p[names[0]].ry = m * (0.05 - 0.16 * s.move + draw * 0.4 - lash * 0.34) + s.turn * 0.05;
      p[names[0]].rz = m * (Math.cos(phase) * 0.05 * alive + draw * 0.12 - dying * 0.5);
      p[names[1]].rx = 0.6 * s.move + wave(1.7 + i * 0.4) * 0.1 - late * 0.6 - draw * 0.4 - lash * 0.3 - pick * 0.24 + dying * 0.5;
      p[names[1]].ry = m * (Math.sin(phase - 0.6) * 0.06 * alive - lash * 0.2);
      p[names[2]].rx = 0.35 * s.move + wave(2.4 + i * 0.4) * 0.12 - settle(s.move, 0.2, 6) * 0.7 - draw * 0.2 - lash * 0.25 + pick * Math.sin(t * 7) * 0.3;
      p[names[3]].ry = -m * (0.1 + pick * (0.35 + Math.sin(t * 14) * 0.25) + draw * 0.8 - lash * 0.05);
    }
    // At rest the tail curls slowly to one side, holds, and swings back to the other
    const loop = Math.max(-1, Math.min(1, Math.sin(t * 0.42) * 1.5)) * calm;
    for (let i = 0; i < 5; i++) {
      const joint = p[TAIL[i]];
      joint.ry = -wave(1.5 + i * 0.75) * (0.12 + i * 0.05) * sway + loop * (0.12 + i * 0.07) - s.turn * (0.05 + i * 0.03);
      joint.rx = Math.sin(t * 1.2 - 1.2 - i * 0.7) * 0.06 * alive + (0.01 - 0.12 * (1 - s.move) * (i < 3 ? 1 : -0.7)) * alive - settle(s.move, i * 0.07, 6) * (0.2 + i * 0.08)
        + draw * 0.16 - lash * 0.1 + stream * 0.3;
    }
    if (s.death > 0) {
      // Drops head first with folded wings, the tail streaming above it, and lies with limp wings
      p.body.y -= fallen * (0.3 + 0.7 * fallen) * 2.42;
      p.body.rx += stream * 0.9;
      p.body.rz += stream * 0.5 + fallen * 0.25;
      p.body.ry = -fallen * 1.6;
    }
  });
}

/** Taut yellow gland, dark where it sinks into the hood. */
function venomSac(r: Vec3): Sculpt {
  if (skeleton.on) return stubSculpt();
  const shape = sac(r, 0, 14);
  const y = shape.geometry.getAttribute('position');
  return { ...shape, surfaces: shape.surfaces.map((_, i) => venom(clamp01(y.getY(i) / r[1] + 0.15))) };
}

/** Heavy skull that runs out into a hooked beak. */
function buildHead(b: FlyerBuilder): void {
  /** Drawn at a handy size, worn at a heavy one. */
  const HEAVY = 1.3;
  const grown = { at: [0, 0, -0.19] as Vec3, scale: HEAVY };
  const gullet = ellipsoid(0, -0.165, 0.76, 0.075, 0.05, 0.16);
  const skull = carve(0.02, blendAll(0.05,
    ellipsoid(0, -0.02, 0.58, 0.165, 0.115, 0.17), limb([0, 0.0, 0.42], [0, -0.03, 0.78], 0.12, 0.1),
    mirrorX(limb([0.1, 0.03, 0.7], [0.15, 0.05, 0.5], 0.04, 0.055)), mirrorX(ball(0.125, -0.08, 0.52, 0.065))), gullet);
  b.addSculpt('head', sculpt(relief(skull, (x, y, z) => noise3(x * 20, y * 20, z * 20) * 0.008), {
    min: [-0.25, -0.2, 0.28], max: [0.25, 0.17, 0.94], cell: 0.036, occlusion: 0,
    paint: (x, y, z) => (gullet(x, y, z) < 0.012 ? tint(HIDE.skinDeep, 0x5a1424, { rough: 0.2 })
      : mixSurface(mixSurface(HIDE.shell, HIDE.skin, (-0.03 - y) * 12), HIDE.shellDeep, 0.35 + noise3(x * 14, y * 14, z * 14) * 0.6)),
  }), grown);
  // The hook: thick, dark at the root, bare bone at the point
  b.addSculpt('head', blade({
    spine: [[0, 0.03, 0.44], [0, 0.06, 0.6], [0, 0.045, 0.77], [0, -0.015, 0.92], [0, -0.13, 0.985], [0, -0.24, 0.95]], edge: [0, -1, -0.8], steps: 18,
    back: (t) => 0.085 * (1 - t) ** 0.6 * step(-0.15, 0.2, t) + 0.001, front: (t) => 0.1 * (1 - t) ** 0.7, thick: (t) => 0.165 * (1 - t) ** 0.75 * step(-0.2, 0.25, t) + 0.001,
    // A dark keel along the ridge, bare bone only toward the point
    paint: (t, k) => mixSurface(mixSurface(mixSurface(HIDE.shellDeep, HIDE.shellRim, t * 3.2), HIDE.hornTip, t * 2.6 - 1), HIDE.shellDeep, k < -0.9 ? 1 - t * 1.3 : k > 0.4 ? 0.5 - t : 0),
  }), grown);
  // Brow ridges run back into two horns that lie along the hood
  b.addSculpt('head', spike([[0.05, -0.01, 0.74], [0.125, 0.045, 0.66], [0.185, 0.09, 0.54], [0.255, 0.135, 0.4], [0.35, 0.23, 0.3]], 0.048, { steps: 12, rings: 3, around: 7 }), grown, { mirror: true });
  const [ex, ey, ez] = onSurface(skull, [0, 0.015, 0.7], [1, 0.42, 0.25], -0.006);
  const eye: Vec3 = [ex * HEAVY, ey * HEAVY, ez * HEAVY - 0.19];
  b.add('head', sphere(0.033, 9), { ...VENOM_LIT, glow: 1.4 }, { at: eye, scale: [0.9, 0.9, 1.95], rot: [0.2, -0.3, 0] }, true);
  const tooth = (t: number): Surface => mixSurface(HIDE.hornMid, HIDE.hornTip, t * 4);
  // A few long fangs on each side, meeting those on the jaw
  for (let i = 0; i < 4; i++) {
    const z = 0.87 - i * 0.075;
    const x = 0.05 + i * 0.022;
    const long = [0.085, 0.11, 0.075, 0.06][i];
    b.addSculpt('head', spike([[x, -0.075, z], [x * 1.15, -0.075 - long * 0.5, z + 0.014], [x * 1.02, -0.075 - long, z + 0.004]], 0.02, { around: 5, steps: 3, paint: tooth }), grown, { mirror: true });
    if (i < 3) b.addSculpt('jaw', spike([[x * 0.95, -0.24, z - 0.04], [x * 1.1, -0.2, z - 0.03], [x, -0.17 + long * 0.25, z - 0.035]], 0.017, { around: 5, steps: 3, paint: tooth }), grown, { mirror: true });
  }
  b.addSculpt('jaw', tube([[0, -0.14, 0.44], [0, -0.215, 0.6], [0, -0.25, 0.74], [0, -0.235, 0.87]], {
    steps: 14, around: 12, wide: (t) => 2 - t * 0.5,
    radius: (t) => 0.066 * (1 - Math.max(0, t - 0.75) * 3) * (1 + 0.08 * Math.sin(t * 36)),
    paint: (t, a) => (a < 1 ? tint(HIDE.skinDeep, 0x5a1424, { rough: 0.25 }) : mixSurface(HIDE.shell, HIDE.shellDeep, (a - 1.6) * 0.9 + grain(a * 3, t * 5) * 0.6)),
  }), grown);
  b.addSculpt('jaw', spike([[0.1, -0.2, 0.54], [0.16, -0.23, 0.54], [0.19, -0.27, 0.45]], 0.034, { steps: 7 }), grown, { mirror: true });
  // Pouch of venom that shows between jaw and chest
  b.addSculpt('jaw', venomSac([0.135, 0.11, 0.17]), pointing([0, -1, 0.25], [0, -0.19, 0.4]));
}

/** Two broad sails, each on a strong leading spar with two fingers. */
function buildWings(b: FlyerBuilder): void {
  const lead: Vec3[] = [[0.13, 0.0, -0.04], [0.38, 0.05, 0.04], [0.64, 0.12, 0.02], [0.9, 0.1, -0.18], [1.03, 0.04, -0.52]];
  const trail: Vec3[] = [[0.09, 0.04, -0.4], [0.3, 0.05, -0.56], [0.56, 0.06, -0.64], [0.83, 0.05, -0.67], [1.01, 0.02, -0.57]];
  // Panels between the trunk, the two fingers and the tip
  const cuts = [0, 0.4, 0.72, 1];
  const panel = (u: number): number => { const i = u < cuts[1] ? 0 : u < cuts[2] ? 1 : 2; return (u - cuts[i]) / (cuts[i + 1] - cuts[i]); };
  const sail = patch({
    grid: [24, 7], thickness: 0.01, out: [0, 1, 0], rim: tint(HIDE.sacDeep, 0x40242f),
    point: (u, v) => {
      const hollow = Math.sin(Math.PI * panel(u));
      const a = along(lead, u);
      const p = mixPoint(a, along(trail, u), v * (1 - 0.2 * hollow * v));
      return [p[0], p[1] + (0.05 * hollow + 0.03) * Math.sin(Math.PI * v), p[2]];
    },
    paint: (u, v) => sailPaint(u, v, panel(u)),
    inside: tint(HIDE.sac, 0x5a3440, { rough: 0.6, team: 0.4, detail: Detail.Membrane }),
  });
  const bone = (t: number, a: number): Surface => mixSurface(mixSurface(HIDE.shell, HIDE.shellDeep, a - 1.2), HIDE.shellRim, t * 0.6 + (1 - segment(t, 7)) * 0.4 - 0.25);
  const spar = tube(lead, { steps: 26, around: 7, radius: (t, a) => 0.052 * (1.1 - 0.95 * t ** 1.2) * (1 + 0.22 * (1 - segment(t, 7)) ** 3 + (a < 0.6 ? 0.15 : 0)) + 0.001, paint: bone });
  const fingers = [cuts[1], cuts[2]].map((u) => {
    const from = along(lead, u);
    const to = along(trail, u);
    return tube([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.05, (from[2] + to[2]) / 2], [to[0] * 1.01, to[1] + 0.005, to[2] - 0.05]], { steps: 9, around: 5, radius: (t) => 0.026 * (1 - t) + 0.002, paint: bone });
  });
  const thumb = spike([[0.62, 0.12, 0.03], [0.7, 0.15, 0.13], [0.82, 0.12, 0.17]], 0.036, { steps: 7, rings: 2 });
  const bend = (x: number): number => chainCoord([0.44, 0.8], x, 0.24);
  WINGS.forEach((names, side) => {
    const m = side ? -1 : 1;
    b.part(names[0], [0.13 * m, 0.05, -0.12], 'body').part(names[1], [0.44 * m, 0.1, -0.12], names[0]).part(names[2], [0.8 * m, 0.11, -0.22], names[1]);
    for (const shape of [sail, spar, ...fingers]) b.addChain(names, shape, bend, side === 1);
    b.addSculpt(names[1], thumb, side ? { scale: [-1, 1, 1] } : {});
  });
}

/** Short, stout grasping arms that hang beside the head. */
function buildArms(b: FlyerBuilder): void {
  /** Points are drawn along a long arm and pulled in to about half its length. */
  const near = ([x, y, z]: Vec3): Vec3 => [0.2 + (x - 0.13) * 0.52, -0.05 + (y - 0.02) * 0.52, 0.2 + (z - 0.19) * 0.58];
  const arm = ([[0.13, 0.02, 0.19], [0.27, 0.13, 0.21], [0.42, 0.24, 0.33], [0.545, 0.17, 0.51], [0.575, 0.02, 0.68], [0.52, -0.13, 0.82], [0.44, -0.235, 0.9]] as Vec3[]).map(near);
  const limbShape = tube(arm, {
    steps: 24, around: 8, wide: 0.9,
    radius: (t, a) => {
      const f = segment(t, 6);
      return profile([0.07, 0.05, 0.042, 0.052, 0.054, 0.054, 0.044, 0.05, 0.036], t) * (0.9 + 0.2 * f - 0.1 * step(0.92, 1, f)) * (a < 0.35 ? 1.18 : a > 2.4 ? 0.88 : 1);
    },
    paint: (t, a) => {
      const f = segment(t, 6);
      if (a > 2.3) return mixSurface(HIDE.skinDeep, HIDE.skin, f);
      return mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, 0.3 + f + grain(a * 5, t * 12, 2) * 0.6), HIDE.shellRim, (f - 0.6) * 1.6 + (a < 0.35 ? 0.3 : 0));
    },
  });
  const middle = near([0.36, -0.02, 0.5]);
  const hooks = [0.36, 0.52, 0.68].map((t): readonly [number, Sculpt] => {
    const p = limbShape.at(t);
    const q = limbShape.at(t + 0.08);
    const l = Math.hypot(p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]);
    const on = (k: 0 | 1 | 2, reach: number, sweep: number): number => p[k] + ((p[k] - middle[k]) / l) * reach + (q[k] - p[k]) * sweep;
    const from = (reach: number, sweep: number): Vec3 => [on(0, reach, sweep), on(1, reach, sweep), on(2, reach, sweep)];
    return [t, spike([from(0.02, 0), from(0.07, 0.2), from(0.11, 0.9)], 0.026, { around: 5, steps: 5 })];
  });
  const elbow = spike([near([0.42, 0.26, 0.32]), near([0.45, 0.36, 0.27]), near([0.47, 0.46, 0.14])], 0.034, { steps: 8 });
  const pincer = (way: number): Sculpt => blade({
    spine: ([[0.45, -0.21, 0.885], [0.42 + way * 0.1, -0.29, 1.0], [0.38 + way * 0.11, -0.4, 1.08], [0.36 + way * 0.02, -0.52, 1.08]] as Vec3[]).map(near), edge: [-way, 0, 0], steps: 10,
    back: (t) => 0.024 * (1 - t) ** 0.7, front: (t) => 0.026 * (1 - t) ** 0.6, thick: (t) => 0.024 * (1 - t) ** 0.6 + 0.001,
    paint: (t, k) => mixSurface(hornPaint(0.2 + t * 0.6), HIDE.hornTip, t * 1.6 - 0.5 + (k > 0.8 ? 0.3 : 0)),
  });
  const pincers = [pincer(1), pincer(-1)];
  const reach = [arm[2], arm[5]].map((p) => limbShape.parameterOf(p));
  ARMS.forEach((names, side) => {
    const m = side ? -1 : 1;
    const place = side ? { scale: [-1, 1, 1] as Vec3 } : {};
    const joint = (p: Vec3): Vec3 => [p[0] * m, p[1], p[2]];
    b.part(names[0], joint(arm[0]), 'body').part(names[1], joint(arm[2]), names[0]).part(names[2], joint(arm[5]), names[1]).part(names[3], joint(near([0.44, -0.21, 0.88])), names[2]);
    b.addChain([names[0], names[1], names[2]], limbShape, (_x, _y, _z, i) => chainCoord(reach, limbShape.t[i], 0.2), side === 1);
    for (const [t, hook] of hooks) b.addSculpt(t > reach[1] ? names[2] : names[1], hook, place);
    b.addSculpt(names[1], elbow, place).addSculpt(names[2], pincers[0], place).addSculpt(names[3], pincers[1], place);
  });
}

/** Ringed whip with stubs and spines that ends in a studded sting. */
function buildTail(b: FlyerBuilder): void {
  const tail: Vec3[] = [[0, 0.03, -0.3], [0, 0.04, -0.48], [0, 0.06, -0.65], [0, 0.1, -0.82], [0, 0.16, -0.98], [0, 0.215, -1.12]];
  const RINGS = 9;
  const girth = (t: number): number => profile([0.115, 0.098, 0.082, 0.072, 0.062, 0.052], t);
  b.tentacle({
    names: TAIL, parent: 'body', points: tail, joints: [0, 1, 2, 3, 4], blendParent: true,
    tube: {
      steps: 45, around: 10, wide: 1.05,
      radius: (t, a) => {
        const f = segment(t, RINGS);
        return girth(t) * (a < 1.7 ? 0.82 + 0.34 * step(0, 0.7, f) - 0.1 * step(0.9, 1, f) : 0.86 + 0.18 * Math.sin(Math.PI * f));
      },
      paint: (t, a) => {
        const f = segment(t, RINGS);
        if (a > 1.7) return mixSurface(HIDE.skinPale, HIDE.skin, 0.3 + t);
        const shell = mixSurface(HIDE.shellDeep, HIDE.shell, 0.1 + f * 0.9 + grain(a * 5, t * 9, 4) * 0.6);
        return mixSurface(shell, HIDE.shellRim, (f - 0.68) * 1.8 - (f > 0.92 ? 1.6 : 0));
      },
    },
  });
  const boneOf = (z: number): string => (z > -0.48 ? 'tail0' : z > -0.65 ? 'tail1' : z > -0.82 ? 'tail2' : z > -0.98 ? 'tail3' : 'tail4');
  for (const [t, h] of [[0.16, 0.1], [0.34, 0.12], [0.52, 0.13], [0.7, 0.14], [0.85, 0.12]] as const) {
    const p = along(tail, t);
    const y = p[1] + girth(t) * 0.8;
    b.addSculpt(boneOf(p[2]), spike([[0, y - 0.02, p[2] + 0.02], [0, y + h * 0.55, p[2] - 0.01], [0, y + h, p[2] - 0.1]], 0.032, { steps: 7, around: 6, rings: 2 }));
  }
  const bulb: Vec3 = [0, 0.235, -1.17];
  b.addSculpt('tail4', sac([0.08, 0.078, 0.1], 3, 14), pointing([0, 1, 0.1], bulb));
  for (let i = 0; i < 8; i++) {
    // Crystals fan out over the upper half of the bulb
    const h = 0.96 - (i / 8) * 0.9;
    const a = i * 2.4;
    const c = Math.sqrt(1 - h * h);
    const way: Vec3 = [Math.sin(a) * c, h, Math.cos(a) * c * 0.9 - 0.12];
    const l = 0.09 + 0.05 * Math.abs(Math.sin(i * 1.7)) + h * 0.03;
    const at = (d: number): Vec3 => [bulb[0] + way[0] * (0.055 + d), bulb[1] + way[1] * (0.055 + d), bulb[2] + way[2] * (0.075 + d)];
    b.addSculpt('tail4', spike([at(0), at(l * 0.5), at(l)], 0.021, { around: 5, steps: 3, paint: (t) => sacPaint(0.45 + t * 0.6) }));
  }
  // Shell bands clasp the bulb and hook into the sting
  b.addSculpt('tail4', spike([[0, 0.29, -1.08], [0, 0.275, -1.26], [0, 0.22, -1.36], [0, 0.11, -1.38]], 0.038, { steps: 12, around: 8, rings: 3 }));
  b.addSculpt('tail4', spike([[0.05, 0.23, -1.06], [0.1, 0.215, -1.18], [0.07, 0.19, -1.31], [0.03, 0.11, -1.35]], 0.026, { steps: 11 }), {}, { mirror: true });
}
