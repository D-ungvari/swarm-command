import {
  ball, blendAll, carve, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint, type Model, type Surface,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, mix, mound, shell, spike } from './anatomy';

const FLESH = tint(S.flesh, 0x96502e);
const BELLY = tint(S.fleshPale, 0xb9824e);
const SHELL = tint(S.chitin, 0x55281d);
const RIM = tint(HORN, 0xa9773f);
const CLAW = tint(S.claw, 0x2c1c18);
const GLAND: Surface = { color: 0x86d824, metal: 0, rough: 0.15, glow: 0.8, detail: Detail.Flesh };

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legFR', 'footFR', -1, 0.5], ['legBL', 'footBL', 1, 0.5], ['legBR', 'footBR', -1, 0.0],
] as const;

/** Low, wide bruiser under a stack of overlapping shell plates, with acid glands along its flanks. */
export function roach(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.22, 0])
    .part('rear', [0, 0.23, -0.12], 'body')
    .part('head', [0, 0.23, 0.27], 'body')
    .part('jaw', [0, 0.18, 0.33], 'head')
    .part('clawL', [0.2, 0.2, 0.26], 'body')
    .part('clawR', [-0.2, 0.2, 0.26], 'body');
  mound(b, 0.4, 0.09);
  for (const [upper, lower, side, front] of [['legFL', 'footFL', 1, 1], ['legFR', 'footFR', -1, 1], ['legBL', 'footBL', 1, 0], ['legBR', 'footBR', -1, 0]] as const) {
    leg(b, upper, lower, 'body', side, front
      ? { hip: [0.2, 0.2, 0.14], knee: [0.38, 0.25, 0.24], foot: [0.46, 0.015, 0.32], radii: [0.075, 0.05, 0.022], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.08 }
      : { hip: [0.18, 0.2, -0.17], knee: [0.36, 0.25, -0.28], foot: [0.43, 0.015, -0.4], radii: [0.075, 0.05, 0.022], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.08 });
  }

  const skin = (x: number, y: number, z: number): Surface => mix(BELLY, FLESH, (y - 0.13 + noise3(x * 11, y * 11, z * 11) * 0.03) * 10);
  const front = blendAll(0.12, ellipsoid(0, 0.22, 0.1, 0.24, 0.13, 0.24), mirrorX(ball(0.18, 0.2, 0.16, 0.09)), mirrorX(ball(0.16, 0.2, -0.12, 0.09)), limb([0, 0.23, 0.2], [0, 0.23, 0.34], 0.12, 0.09));
  b.addSculpt('body', sculpt(displace(front, (x, y, z) => noise3(x * 14, y * 14, z * 14) * 0.012), { min: [-0.32, 0.05, -0.24], max: [0.32, 0.4, 0.46], cell: 0.036, paint: skin }));
  const back = blendAll(0.1, ellipsoid(0, 0.22, -0.2, 0.2, 0.11, 0.18), ellipsoid(0, 0.2, -0.38, 0.1, 0.06, 0.12));
  b.addSculpt('rear', sculpt(displace(back, (x, y, z) => noise3(x * 14, y * 14, z * 14) * 0.012), { min: [-0.26, 0.06, -0.54], max: [0.26, 0.36, 0.0], cell: 0.036, paint: skin }));

  // Acid glands swell out between the flank plates
  for (const [part, x, y, z, r] of [['body', 0.262, 0.318, 0.075, 0.034], ['body', 0.262, 0.318, -0.115, 0.032], ['rear', 0.214, 0.294, -0.262, 0.028], ['rear', 0.15, 0.26, -0.385, 0.022]] as const) {
    b.add(part, sphere(r, 9), GLAND, { at: [x, y, z], scale: [0.85, 0.75, 1.15] }, true);
  }

  // Carapace, rear to front so each plate lies over the one behind it
  const plates: Array<[string, number, number, number, number, number, number]> = [
    // part, z of front edge, rim height, half width, length, arch, pitch
    ['rear', -0.33, 0.2, 0.115, 0.19, 0.09, 0.3],
    ['rear', -0.21, 0.225, 0.2, 0.2, 0.125, 0.2],
    ['rear', -0.08, 0.235, 0.265, 0.21, 0.16, 0.1],
    ['body', 0.07, 0.24, 0.31, 0.22, 0.19, 0.03],
    ['body', 0.25, 0.235, 0.31, 0.25, 0.2, -0.1],
  ];
  for (const [part, z, y, w, length, height, pitch] of plates) {
    b.addSculpt(part, shell({
      width: [w * 0.8, w * 1.02, w * 0.85], length, height, keel: 0.03, point: 0.06, flare: 0.035, wrap: 1.35, thickness: 0.026, serrate: 0.035, grid: [12, 6],
    }, SHELL, RIM, S.chitinTeam), { at: [0, y, z], rot: [pitch, 0, 0] });
  }
  for (const [part, x, y, z, h] of [['body', 0.13, 0.4, 0.1, 0.1], ['body', 0.15, 0.385, -0.08, 0.1], ['rear', 0.12, 0.35, -0.24, 0.085], ['rear', 0.075, 0.27, -0.42, 0.07]] as const) {
    b.addSculpt(part, spike([[x, y - 0.03, z], [x * 1.12, y + h * 0.5, z - 0.03], [x * 1.2, y + h * 0.8, z - 0.11]], 0.028, SHELL, RIM), {}, { mirror: true });
  }
  b.addSculpt('rear', spike([[0, 0.2, -0.47], [0, 0.22, -0.56], [0, 0.3, -0.63]], 0.04, SHELL, CLAW));

  // Head: shovel-shaped, throat lit by the acid it is about to spit
  const skull = carve(0.03,
    blendAll(0.07, ellipsoid(0, 0.24, 0.37, 0.135, 0.085, 0.13), ellipsoid(0, 0.225, 0.47, 0.095, 0.055, 0.08), mirrorX(ball(0.1, 0.23, 0.36, 0.055))),
    ellipsoid(0, 0.185, 0.53, 0.065, 0.045, 0.11));
  b.addSculpt('head', sculpt(skull, {
    min: [-0.2, 0.11, 0.2], max: [0.2, 0.37, 0.6], cell: 0.026,
    paint: (x, y, z) => (z > 0.42 && y < 0.215 && Math.abs(x) < 0.075 ? mix(S.fleshDark, GLAND, (z - 0.4) * 7) : mix(BELLY, FLESH, (y - 0.17) * 12)),
  }));
  b.addSculpt('head', shell({ width: [0.09, 0.16, 0.16], length: 0.25, height: 0.1, keel: 0.03, point: 0.04, flare: 0.05, thickness: 0.022, serrate: 0.02, grid: [10, 6] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.245, 0.53], rot: [-0.12, 0, 0] });
  b.add('head', sphere(0.02, 8), S.eye, { at: [0.112, 0.245, 0.455] }, true);
  b.add('head', sphere(0.012, 7), S.eye, { at: [0.09, 0.247, 0.495] }, true);
  b.addSculpt('head', spike([[0.12, 0.28, 0.35], [0.19, 0.33, 0.27], [0.21, 0.38, 0.14]], 0.032, SHELL, RIM), {}, { mirror: true });
  for (let i = 0; i < 3; i++) b.addSculpt('head', spike([[0.075 - i * 0.02, 0.2, 0.505 + i * 0.022], [0.077 - i * 0.02, 0.155, 0.515 + i * 0.024]], 0.012, RIM, BONE, 5), {}, { mirror: true });
  b.addSculpt('jaw', sculpt(blendAll(0.05, limb([0, 0.165, 0.32], [0, 0.155, 0.47], 0.075, 0.035), mirrorX(limb([0.07, 0.17, 0.34], [0.04, 0.16, 0.5], 0.035, 0.022))), {
    min: [-0.13, 0.07, 0.2], max: [0.13, 0.27, 0.55], cell: 0.027, paint: (_x, y, z) => (y > 0.175 && z > 0.38 ? mix(S.fleshDark, GLAND, (z - 0.36) * 4) : FLESH),
  }));
  b.addSculpt('jaw', spike([[0.065, 0.165, 0.45], [0.105, 0.17, 0.55], [0.055, 0.2, 0.63]], 0.028, SHELL, BONE), {}, { mirror: true });

  // Digging claws carried beside the jaw
  for (const [side, name] of [[1, 'clawL'], [-1, 'clawR']] as const) {
    b.addSculpt(name, spike([[0.19 * side, 0.2, 0.24], [0.3 * side, 0.23, 0.38], [0.24 * side, 0.12, 0.56]], 0.048, SHELL, BONE, 7));
  }

  return b.build({ height: 0.52, radius: 0.5, muzzles: [{ part: 'head', at: [0, 0.2, 0.58] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 1.05 + s.seed;
    const sway = Math.sin(phase * Math.PI * 2);
    const breathe = Math.sin(s.time * 2.1 + s.seed * 6);
    const spit = strike(s.sinceAttack, s.attackPeriod, 0.3, 0.35) * s.combat;
    const coil = s.sinceAttack > 0.35 ? spit : 0;
    const lunge = s.sinceAttack <= 0.35 ? spit : 0;
    p.body.y = Math.abs(sway) * 0.018 * s.move + breathe * 0.005 * awake;
    p.body.rz = sway * 0.05 * s.move - s.turn * 0.03;
    p.body.ry = sway * 0.05 * s.move;
    p.body.rx = -coil * 0.16 + lunge * 0.07;
    p.body.z = lunge * 0.05 - coil * 0.04;
    p.rear.ry = -sway * 0.12 * s.move - s.turn * 0.07 + Math.sin(s.time * 0.9) * 0.04;
    p.rear.rx = breathe * 0.025 + lunge * 0.1;
    p.head.rx = -coil * 0.25 + lunge * 0.1 + breathe * 0.02;
    p.head.z = lunge * 0.04;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.2 * (1 - s.move) * (1 - s.combat) * awake - p.body.ry + Math.max(-0.4, Math.min(0.4, s.aim)) * s.combat;
    p.jaw.rx = 0.1 + Math.max(0, breathe) * 0.08 + coil * 0.28 + lunge * 0.3;
    p.clawL.ry = 0.12 + Math.sin(s.time * 1.7) * 0.06 + lunge * 0.3;
    p.clawR.ry = -p.clawL.ry;
    p.clawL.rx = p.clawR.rx = -coil * 0.3 + Math.cos(phase * Math.PI * 4) * 0.08 * s.move;
    for (const [upper, lower, side, offset] of LEGS) crawl(p[upper], p[lower], side, phase + offset, s.move, 0.42, 0.4);
    burrow(p, p.body, s.alt, s.time, 0.34);
    if (s.death > 0) {
      const t = smooth(s.death * 2);
      p.body.y = -0.1 * t + Math.sin(Math.min(1, s.death * 3) * Math.PI) * 0.05;
      p.body.rz = 0.22 * t;
      p.body.rx = 0.08 * t;
      p.head.rx = 0.25 * t; p.head.ry = 0.5 * t;
      p.jaw.rx = 0.5 * t;
      p.rear.ry = -0.3 * t;
      for (const [upper, lower, side] of LEGS) { p[upper].rz += side * 0.5 * t; p[upper].ry -= side * 0.3 * t; p[lower].rz += side * 0.75 * t; }
    }
  });
}
