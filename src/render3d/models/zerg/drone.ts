import {
  ball, blendAll, chain, displace, ellipsoid, gem, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, membrane, mix, mound, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0xa8683c);
const BELLY = tint(S.fleshPale, 0xd09a5c);
const SHELL = tint(S.chitin, 0x4d3326);
const RIM = tint(HORN, 0xb08a58);
const CLAW = tint(S.claw, 0x33241c);

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legFR', 'footFR', -1, 0.5], ['legBL', 'footBL', 1, 0.5], ['legBR', 'footBR', -1, 0.0],
] as const;

/** Swarm worker: skims along on stub legs and blurred wings, digging with a pair of hooked mandibles. */
export function drone(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.25, 0])
    .part('abdomen', [0, 0.27, -0.09], 'body')
    .part('sting', [0, 0.31, -0.27], 'abdomen')
    .part('head', [0, 0.25, 0.15], 'body')
    .part('mandL', [0.065, 0.22, 0.23], 'head')
    .part('mandR', [-0.065, 0.22, 0.23], 'head')
    .part('wingL', [0.08, 0.35, 0.02], 'body')
    .part('wingR', [-0.08, 0.35, 0.02], 'body')
    .part('ore', [0, 0.18, 0.37], 'head')
    .part('gas', [0, 0.18, 0.36], 'head');
  mound(b, 0.29, 0.07);
  for (const [upper, lower, side, z] of [['legFL', 'footFL', 1, 0.08], ['legFR', 'footFR', -1, 0.08], ['legBL', 'footBL', 1, -0.07], ['legBR', 'footBR', -1, -0.07]] as const) {
    leg(b, upper, lower, 'body', side, {
      hip: [0.09, 0.22, z], knee: [0.21, 0.235, z * 1.7], foot: [0.265, 0.012, z * 2.3], radii: [0.036, 0.022, 0.009],
      flesh: FLESH, shell: SHELL, claw: CLAW, toes: 2, spur: 0.045,
    });
  }

  const thorax = blendAll(0.08,
    ellipsoid(0, 0.26, 0.03, 0.125, 0.1, 0.14),
    ellipsoid(0, 0.31, 0.05, 0.1, 0.06, 0.11),
    mirrorX(ball(0.085, 0.24, 0.08, 0.055)), mirrorX(ball(0.08, 0.24, -0.06, 0.05)));
  b.addSculpt('body', sculpt(displace(thorax, (x, y, z) => noise3(x * 20, y * 20, z * 20) * 0.006), {
    min: [-0.19, 0.12, -0.16], max: [0.19, 0.42, 0.22], cell: 0.022,
    paint: (x, y, z) => mix(BELLY, FLESH, (y - 0.17 + noise3(x * 15, y * 15, z * 15) * 0.02) * 14),
  }));
  // Shell saddle over the thorax
  b.addSculpt('body', shell({ width: [0.09, 0.15, 0.1], length: 0.17, height: 0.085, keel: 0.02, point: 0.05, flare: 0.015, wrap: 1.3 }, SHELL, RIM, S.chitinTeam), { at: [0, 0.305, 0.15], rot: [-0.05, 0, 0] });
  b.addSculpt('body', shell({ width: [0.1, 0.13, 0.07], length: 0.13, height: 0.07, keel: 0.015, point: 0.05, flare: 0.02, wrap: 1.3 }, SHELL, RIM, S.chitinTeam), { at: [0, 0.312, 0.03], rot: [0.06, 0, 0] });

  // Curled, segmented abdomen
  const tail = chain([[0, 0.27, -0.08], [0, 0.265, -0.19], [0, 0.31, -0.28]], [0.09, 0.078, 0.04], 0.05);
  b.addSculpt('abdomen', sculpt(displace(tail, (_x, y, z) => Math.abs(Math.sin((z - y * 0.6) * 48)) * 0.007), {
    min: [-0.13, 0.14, -0.35], max: [0.13, 0.4, 0.0], cell: 0.026, paint: (_x, y, z) => mix(BELLY, FLESH, (y + z * 0.35 - 0.17) * 14),
  }));
  const segments: Array<[number, number, number, number]> = [[0.325, -0.09, 0.09, 0.1], [0.33, -0.17, 0.075, 0.25], [0.345, -0.24, 0.05, 0.6]];
  for (const [y, z, w, pitch] of segments) {
    b.addSculpt('abdomen', shell({ width: [w, w * 1.15, w * 0.7], length: 0.1, height: w * 0.62, keel: 0.012, point: 0.035, flare: 0.012, grid: [8, 4], wrap: 1.35 }, SHELL, RIM, S.chitinTeam), { at: [0, y - w * 0.3, z], rot: [pitch, 0, 0] });
  }
  b.addSculpt('sting', spike([[0, 0.31, -0.29], [0, 0.35, -0.37], [0, 0.44, -0.39]], 0.03, SHELL, CLAW));

  // Head: blunt digger's skull under a brow plate
  const skull = blendAll(0.05,
    ellipsoid(0, 0.25, 0.2, 0.085, 0.065, 0.09), ellipsoid(0, 0.23, 0.27, 0.055, 0.045, 0.055), mirrorX(ball(0.062, 0.225, 0.235, 0.036)),
    limb([0, 0.25, 0.08], [0, 0.25, 0.18], 0.07, 0.07));
  b.addSculpt('head', sculpt(skull, {
    min: [-0.13, 0.15, 0.04], max: [0.13, 0.34, 0.35], cell: 0.019, paint: (_x, y, z) => (z > 0.295 && y < 0.24 ? S.fleshDark : mix(BELLY, FLESH, (y - 0.19) * 16)),
  }));
  b.addSculpt('head', shell({ width: [0.05, 0.095, 0.085], length: 0.15, height: 0.06, keel: 0.018, point: 0.02, flare: 0.03, grid: [8, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.265, 0.3], rot: [-0.2, 0, 0] });
  b.add('head', sphere(0.016, 8), S.eye, { at: [0.063, 0.262, 0.27] }, true);
  b.add('head', sphere(0.009, 6), S.eye, { at: [0.045, 0.262, 0.296] }, true);
  b.addSculpt('head', spike([[0.075, 0.3, 0.17], [0.115, 0.34, 0.12], [0.13, 0.38, 0.05]], 0.02, SHELL, RIM), {}, { mirror: true });

  // Mandibles: broad hooked blades that meet in front
  for (const [side, name] of [[1, 'mandL'], [-1, 'mandR']] as const) {
    const x = (v: number, y: number, z: number): Vec3 => [v * side, y, z];
    b.addSculpt(name, tube([x(0.055, 0.225, 0.21), x(0.125, 0.225, 0.28), x(0.125, 0.205, 0.39), x(0.035, 0.18, 0.475)], [0.036, 0.05, 0.038, 0.001],
      (t) => mix(SHELL, RIM, t * 1.8 - 0.55), { segments: 8, steps: 9, flat: { axis: [0, 1, 0.1], amount: 0.6 } }));
    for (const [px, pz] of [[0.108, 0.33], [0.092, 0.385]] as const) {
      b.addSculpt(name, spike([x(px, 0.21, pz), x(px - 0.05, 0.2, pz + 0.018)], 0.013, RIM, BONE, 5));
    }
  }

  // Wings
  const veil = tint(S.membrane, 0xd89a58, { rough: 0.25 });
  for (const [side, name] of [[1, 'wingL'], [-1, 'wingR']] as const) {
    const x = (v: number, y: number, z: number): Vec3 => [v * side, y, z];
    for (const part of membrane([x(0.075, 0.355, 0.06), x(0.2, 0.44, 0.06), x(0.36, 0.47, -0.05)], [x(0.075, 0.35, 0.0), x(0.17, 0.4, -0.1), x(0.33, 0.45, -0.13)], SHELL, veil, 3, 0.2)) {
      b.addSculpt(name, part);
    }
  }

  // Cargo is hidden by scaling to zero
  const ice: Surface = { color: 0x4aa8ff, metal: 0.1, rough: 0.12, glow: 0.55 };
  b.add('ore', gem(0.07), ice, { at: [0, 0.19, 0.37], scale: [0.85, 1.5, 0.85], rot: [0.3, 0.4, 0.25] });
  b.add('ore', gem(0.045), ice, { at: [0.05, 0.18, 0.36], scale: [0.8, 1.6, 0.8], rot: [0.1, 0.2, -0.7] });
  b.add('ore', gem(0.045), ice, { at: [-0.05, 0.17, 0.38], scale: [0.8, 1.5, 0.8], rot: [0.5, 0.9, 0.6] });
  const vapour: Surface = { color: 0x4ee06a, metal: 0, rough: 0.12, glow: 0.5 };
  b.addSculpt('gas', sculpt(blendAll(0.05, ball(0, 0.19, 0.36, 0.065), ball(0.035, 0.215, 0.385, 0.04), ball(-0.04, 0.17, 0.375, 0.042)), {
    min: [-0.12, 0.08, 0.25], max: [0.12, 0.3, 0.47], cell: 0.02, paint: (x, y, z) => mix(vapour, S.acid, noise3(x * 25, y * 25, z * 25)),
  }));

  return b.build({ height: 0.5, radius: 0.38, muzzles: [{ part: 'head', at: [0, 0.2, 0.45] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 1.7 + s.seed;
    const bob = Math.sin(s.time * 3.1 + s.seed * 6);
    const digging = s.work * awake;
    const dig = s.time * 11 + s.seed * 6;
    const bite = s.sinceAttack < 0.3 ? 1 - smooth(s.sinceAttack / 0.3) : 0;
    p.body.y = (0.05 + bob * 0.012) * s.move + bob * 0.006 * awake;
    p.body.rx = 0.13 * s.move + digging * (0.16 + Math.sin(dig) * 0.05) - bite * 0.15;
    p.body.z = digging * Math.sin(dig) * 0.018 + bite * 0.08;
    p.body.rz = -s.turn * 0.04 * s.move;
    p.head.rx = -0.08 * s.move + digging * (0.12 + Math.sin(dig + 0.8) * 0.16) + bob * 0.03;
    p.head.ry = Math.sin(s.time * 1.1 + s.seed * 9) * 0.22 * (1 - s.move) * (1 - digging) * awake + digging * Math.sin(dig * 0.37) * 0.18;
    const carrying = s.cargo > 0 ? 1 : 0;
    const gape = 0.1 + Math.max(0, Math.sin(s.time * 1.7 + s.seed * 5)) * 0.12;
    const open = carrying ? 0.12 : gape * (1 - digging) + digging * (0.25 + Math.sin(dig * 1.5) * 0.3) + bite * 0.3;
    p.mandL.ry = open;
    p.mandR.ry = -open;
    p.mandL.rx = digging * Math.sin(dig) * 0.3;
    p.mandR.rx = -digging * Math.sin(dig) * 0.3;
    p.ore.sx = p.ore.sy = p.ore.sz = s.cargo === 1 ? 1 : 0;
    const wobble = s.cargo === 2 ? 1 + Math.sin(s.time * 7) * 0.06 : 0;
    p.gas.sx = p.gas.sz = wobble;
    p.gas.sy = s.cargo === 2 ? 2 - wobble : 0;
    p.abdomen.rx = -0.08 * bob - 0.12 * s.move + digging * 0.14;
    p.abdomen.ry = Math.sin(s.time * 1.9 + s.seed * 4) * 0.12 - s.turn * 0.08;
    p.sting.rx = p.abdomen.rx * 1.5;
    p.head.rx -= 0.4 * s.alt;
    p.abdomen.rx -= 0.25 * s.alt;
    // Folded back at rest, a blur when moving
    const flutter = Math.sin(s.time * 41) * (0.45 * s.move + 0.06 * digging);
    const fold = 0.95 * (1 - s.move);
    p.wingL.ry = fold; p.wingR.ry = -fold;
    p.wingL.rz = flutter - 0.22 * (1 - s.move) - 0.5 * s.alt;
    p.wingR.rz = -flutter + 0.22 * (1 - s.move) + 0.5 * s.alt;
    for (const [upper, lower, side, offset] of LEGS) {
      crawl(p[upper], p[lower], side, phase + offset, s.move, 0.45, 0.5);
      p[lower].rz += digging * Math.sin(dig + offset * 6) * 0.06;
    }
    burrow(p, p.body, s.alt, s.time, 0.3);
    if (s.death > 0) {
      const t = smooth(s.death * 2);
      p.body.rz = 2.8 * t;
      p.body.y = 0.2 * Math.sin(t * Math.PI) - 0.12 * t;
      for (const [upper, lower, side] of LEGS) { p[upper].rz += side * 0.9 * t; p[lower].rz -= side * 1.2 * t; }
      p.abdomen.rx = -0.5 * t;
      p.mandL.ry += 0.4 * t; p.mandR.ry -= 0.4 * t;
      p.wingL.rz = -0.6 * t; p.wingR.rz = 0.6 * t;
    }
  });
}
