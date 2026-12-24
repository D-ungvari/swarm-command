import {
  ball, blendAll, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, mix, mound, shell, spike } from './anatomy';

const FLESH = tint(S.flesh, 0x6b5468);
const BELLY = tint(S.fleshPale, 0x94798a);
const SHELL = tint(S.chitin, 0x353757);
const RIM = tint(HORN, 0x8a86a0);
const CLAW = tint(S.claw, 0x1f1f2c);
const QUILL = tint(BONE, 0xd9cfc0);
const SEAM: Surface = { color: 0xff4a5e, metal: 0, rough: 0.25, glow: 1.3 };

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legML', 'footML', 1, 0.5], ['legBL', 'footBL', 1, 0.05],
  ['legFR', 'footFR', -1, 0.5], ['legMR', 'footMR', -1, 0.0], ['legBR', 'footBR', -1, 0.55],
] as const;
const RING = 8;

/** Siege crawler: six stilted legs under a quilled dome. Dug in, only its ring of spines shows. */
export function lurker(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.42, 0])
    .part('rear', [0, 0.42, -0.18], 'body')
    .part('head', [0, 0.4, 0.3], 'body')
    .part('jawL', [0.06, 0.34, 0.42], 'head')
    .part('jawR', [-0.06, 0.34, 0.42], 'head')
    .part('quills', [0, 0.55, -0.05], 'body')
    .part('ringA', [0, -0.3, 0])
    .part('ringB', [0, -0.3, 0]);
  mound(b, 0.56, 0.12);
  const place: Record<string, [Vec3, Vec3, Vec3]> = {
    F: [[0.17, 0.38, 0.2], [0.42, 0.6, 0.42], [0.58, 0.02, 0.6]],
    M: [[0.2, 0.38, 0.02], [0.52, 0.62, 0.04], [0.76, 0.02, 0.06]],
    B: [[0.17, 0.38, -0.2], [0.42, 0.6, -0.42], [0.56, 0.02, -0.62]],
  };
  for (const [upper, lower, side] of LEGS) {
    const [hip, knee, foot] = place[upper[3]];
    leg(b, upper, lower, 'body', side, { hip, knee, foot, radii: [0.085, 0.052, 0.02], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.13, toes: 2 });
  }

  const skin = (x: number, y: number, z: number): Surface => mix(BELLY, FLESH, (y - 0.32 + noise3(x * 9, y * 9, z * 9) * 0.03) * 9);
  const trunk = blendAll(0.12, ellipsoid(0, 0.41, 0.06, 0.22, 0.14, 0.26), mirrorX(ball(0.17, 0.38, 0.19, 0.1)), mirrorX(ball(0.18, 0.38, 0.01, 0.1)), mirrorX(ball(0.16, 0.38, -0.18, 0.1)), limb([0, 0.41, 0.2], [0, 0.4, 0.36], 0.13, 0.1));
  b.addSculpt('body', sculpt(displace(trunk, (x, y, z) => noise3(x * 12, y * 12, z * 12) * 0.014), { min: [-0.32, 0.22, -0.32], max: [0.32, 0.6, 0.5], cell: 0.042, paint: skin }));
  const tail = blendAll(0.1, ellipsoid(0, 0.42, -0.26, 0.19, 0.13, 0.2), ellipsoid(0, 0.4, -0.46, 0.1, 0.08, 0.13));
  b.addSculpt('rear', sculpt(displace(tail, (x, y, z) => noise3(x * 12, y * 12, z * 12) * 0.014), { min: [-0.26, 0.24, -0.64], max: [0.26, 0.6, -0.02], cell: 0.042, paint: skin }));

  // Split shell: two halves of a ridge with a glowing seam between them
  const plates: Array<[string, number, number, number, number, number, number]> = [
    ['rear', -0.41, 0.4, 0.11, 0.2, 0.11, 0.32], ['rear', -0.26, 0.42, 0.18, 0.23, 0.15, 0.18], ['rear', -0.09, 0.425, 0.235, 0.24, 0.19, 0.08],
    ['body', 0.09, 0.425, 0.265, 0.25, 0.21, -0.02], ['body', 0.29, 0.41, 0.25, 0.27, 0.2, -0.16],
  ];
  for (const [part, z, y, w, length, height, pitch] of plates) {
    b.addSculpt(part, shell({ width: [w * 0.75, w * 1.02, w * 0.8], length, height, keel: 0.035, point: 0.09, flare: 0.05, wrap: 1.3, thickness: 0.026, serrate: 0.05, grid: [12, 6] }, SHELL, RIM, S.chitinTeam), { at: [0, y, z], rot: [pitch, 0, 0] });
  }
  for (const [part, z, y] of [['body', 0.12, 0.61], ['body', -0.04, 0.63], ['rear', -0.22, 0.6], ['rear', -0.38, 0.54]] as const) {
    b.add(part, sphere(0.026, 8), SEAM, { at: [0.115, y - 0.045, z], scale: [0.7, 0.6, 1.9], rot: [0, 0, -0.5] }, true);
  }
  // Back quills, swept behind; they shiver before it digs in
  for (let i = 0; i < 5; i++) {
    const z = 0.13 - i * 0.115;
    const h = 0.24 + Math.sin(((i + 0.6) / 5) * Math.PI) * 0.17;
    b.addSculpt('quills', spike([[0.055, 0.58, z], [0.1, 0.62 + h * 0.5, z - 0.05], [0.15, 0.6 + h, z - 0.2]], 0.032, SHELL, QUILL), {}, { mirror: true });
    if (i < 4) b.addSculpt('quills', spike([[0.16, 0.54, z - 0.04], [0.25, 0.58 + h * 0.3, z - 0.1], [0.33, 0.56 + h * 0.55, z - 0.24]], 0.025, SHELL, QUILL), {}, { mirror: true });
  }
  b.addSculpt('rear', spike([[0, 0.41, -0.54], [0, 0.44, -0.66], [0, 0.56, -0.74]], 0.05, SHELL, CLAW));

  // Head: narrow, hooded, with a hammer-ended brow
  const skull = blendAll(0.07, ellipsoid(0, 0.4, 0.42, 0.12, 0.085, 0.13), ellipsoid(0, 0.37, 0.54, 0.07, 0.05, 0.08), mirrorX(ball(0.09, 0.39, 0.45, 0.05)));
  b.addSculpt('head', sculpt(skull, { min: [-0.18, 0.28, 0.26], max: [0.18, 0.52, 0.66], cell: 0.03, paint: (_x, y) => mix(BELLY, FLESH, (y - 0.35) * 16) }));
  b.addSculpt('head', shell({ width: [0.05, 0.15, 0.19], length: 0.32, height: 0.12, keel: 0.045, point: 0.06, flare: 0.07, thickness: 0.022, serrate: 0.035, grid: [10, 6] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.4, 0.6], rot: [0, 0, 0] });
  b.add('head', sphere(0.02, 8), S.eyeRed, { at: [0.098, 0.405, 0.525], scale: [0.8, 0.8, 1.3] }, true);
  b.add('head', sphere(0.013, 7), S.eyeRed, { at: [0.076, 0.392, 0.57] }, true);
  b.addSculpt('head', spike([[0.13, 0.44, 0.42], [0.24, 0.48, 0.36], [0.31, 0.54, 0.22]], 0.035, SHELL, QUILL), {}, { mirror: true });
  for (const [side, name] of [[1, 'jawL'], [-1, 'jawR']] as const) {
    b.addSculpt(name, spike([[0.055 * side, 0.35, 0.44], [0.15 * side, 0.32, 0.56], [0.04 * side, 0.25, 0.7]], 0.038, SHELL, QUILL, 7));
    b.addSculpt(name, spike([[0.03 * side, 0.34, 0.5], [0.06 * side, 0.3, 0.57], [0.015 * side, 0.26, 0.61]], 0.02, SHELL, QUILL, 5));
  }

  // Burrowed form: two alternating rings of spines waiting under the ground
  for (let i = 0; i < RING * 2; i++) {
    const a = (i / (RING * 2)) * Math.PI * 2 + 0.2;
    const inner = i % 2 === 0;
    const r = inner ? 0.36 : 0.5;
    const h = inner ? 0.58 : 0.4;
    const x = Math.sin(a);
    const z = Math.cos(a);
    b.addSculpt(inner ? 'ringA' : 'ringB', spike([[x * r, -0.72, z * r], [x * (r + 0.09), -0.72 + h * 0.6, z * (r + 0.09)], [x * (r - 0.02), -0.72 + h, z * (r - 0.02)]], inner ? 0.055 : 0.045, SHELL, QUILL));
  }

  return b.build({ height: 0.95, radius: 0.75 }, (p, s) => {
    const down = smooth(s.alt);
    const phase = s.stride * 0.62 + s.seed;
    const sway = Math.sin(phase * Math.PI * 2);
    const breathe = Math.sin(s.time * 1.8 + s.seed * 6);
    const thrust = strike(s.sinceAttack, s.attackPeriod, 0.25, 0.45) * s.combat;
    p.body.y = Math.abs(sway) * 0.025 * s.move + breathe * 0.008 * (1 - down);
    p.body.rz = sway * 0.035 * s.move - s.turn * 0.03;
    p.body.rx = Math.cos(phase * Math.PI * 4) * 0.025 * s.move;
    p.rear.ry = -sway * 0.09 * s.move - s.turn * 0.06;
    p.rear.rx = breathe * 0.03;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.25 * (1 - s.move) * (1 - down) + sway * 0.05 * s.move;
    p.head.rx = breathe * 0.03 - p.body.rx;
    const chew = 0.1 + Math.max(0, Math.sin(s.time * 2.3)) * 0.18 + s.combat * 0.15;
    p.jawL.ry = chew; p.jawR.ry = -chew;
    p.quills.rx = breathe * 0.025 - 0.06 * s.move;
    p.quills.rz = Math.sin(s.time * 21) * 0.02 * s.combat;
    for (const [upper, lower, side, offset] of LEGS) {
      crawl(p[upper], p[lower], side, phase + offset, s.move, 0.36, 0.32);
      p[upper].rz -= side * down * 0.55;
    }
    const sunk = burrow(p, p.body, s.alt, s.time, 0.62);
    // Spines rise as the body goes under, then stab in turn
    const rise = smooth((s.alt - 0.35) * 1.6);
    p.ringA.y = rise * (0.62 + thrust * 0.26 + breathe * 0.02);
    p.ringB.y = rise * (0.62 + strike(Math.max(0, s.sinceAttack - 0.08), s.attackPeriod, 0.2, 0.5) * s.combat * 0.26 - breathe * 0.02);
    p.ringA.ry = Math.sin(s.time * 0.6) * 0.04 * sunk;
    p.ringA.sx = p.ringA.sz = 1 + thrust * 0.12;
    p.ringB.sx = p.ringB.sz = 1 - thrust * 0.1;
    p.quills.sy = 1 - down * 0.3 + thrust * down * 0.5;
    if (s.death > 0) {
      const t = smooth(s.death * 1.8);
      p.body.y = -0.24 * t;
      p.body.rz = 0.3 * t;
      p.body.rx = 0.1 * t;
      p.head.rx = 0.3 * t; p.head.ry = -0.5 * t;
      p.rear.rx = 0.2 * t;
      for (const [upper, lower, side, offset] of LEGS) {
        p[upper].rz += side * (0.3 + offset * 0.5) * t;
        p[upper].ry += side * (offset - 0.25) * 0.8 * t;
        p[lower].rz -= side * (0.9 - offset) * t;
      }
    }
  });
}
