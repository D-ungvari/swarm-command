import {
  ball, blendAll, chain, displace, ellipsoid, horn, kick, limb, lerp, mirrorX, ModelBuilder, noise3, ridges, S, sculpt, smooth, sphere,
  stepCycle, strike, tint, type Model, type Surface,
} from '../../kit';
import { BONE, burrow, membrane, mound } from './anatomy';

/** Low, sprinting predator: hunched shell back, scythe forelimbs held high, whipping tail. */
export function zergling(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.24, 0])
    .part('head', [0, 0.27, 0.2], 'body')
    .part('jaw', [0, 0.23, 0.27], 'head')
    .part('tail', [0, 0.26, -0.22], 'body')
    .part('tailTip', [0, 0.3, -0.42], 'tail')
    .part('scytheL', [0.1, 0.33, 0.12], 'body')
    .part('bladeL', [0.2, 0.46, 0.18], 'scytheL')
    .part('scytheR', [-0.1, 0.33, 0.12], 'body')
    .part('bladeR', [-0.2, 0.46, 0.18], 'scytheR')
    .part('wingL', [0.05, 0.37, -0.02], 'body')
    .part('wingR', [-0.05, 0.37, -0.02], 'body');
  mound(b, 0.25, 0.06);
  for (const [name, x, z] of [['FL', 0.1, 0.12], ['FR', -0.1, 0.12], ['BL', 0.1, -0.14], ['BR', -0.1, -0.14]] as const) {
    b.part(`leg${name}`, [x, 0.22, z], 'body').part(`foot${name}`, [x * 1.9, 0.17, z * 1.1], `leg${name}`);
  }

  const torso = blendAll(0.09,
    ellipsoid(0, 0.25, 0.08, 0.125, 0.115, 0.16),
    ellipsoid(0, 0.24, -0.12, 0.105, 0.1, 0.16),
    ellipsoid(0, 0.31, 0.02, 0.095, 0.07, 0.17),
    mirrorX(ball(0.09, 0.27, 0.11, 0.06)),
    mirrorX(ball(0.09, 0.24, -0.13, 0.06)));
  const shell = displace(torso, (x, y, z) => (y > 0.25 ? ridges(2, 11, 0.02)(x, y, z) * Math.min(1, (y - 0.25) * 14) : 0)
    + noise3(x * 22, y * 22, z * 22) * 0.004);
  const skin = (x: number, y: number, z: number, _nx: number, ny: number): Surface => {
    const v = y + noise3(x * 16, y * 16, z * 16) * 0.02;
    if (v > 0.285 && ny > -0.1) return Math.abs(x) < 0.055 ? S.chitinTeam : S.chitin;
    return v < 0.2 ? S.fleshPale : S.flesh;
  };
  b.addSculpt('body', sculpt(shell, { min: [-0.2, 0.1, -0.32], max: [0.2, 0.42, 0.28], cell: 0.0232, paint: skin }));
  for (let i = 0; i < 6; i++) {
    const z = 0.14 - i * 0.075;
    const h = 0.1 + Math.sin((i / 5) * Math.PI) * 0.06;
    b.add('body', horn([[0, 0.35, z], [0, 0.35 + h * 0.6, z - 0.03], [0, 0.35 + h, z - 0.09]], 0.018, 0.001, 6, 5), S.claw);
  }

  // Head: wedge skull with swept crest and glowing eyes
  const skull = blendAll(0.05,
    ellipsoid(0, 0.29, 0.25, 0.062, 0.055, 0.1),
    ellipsoid(0, 0.27, 0.34, 0.036, 0.03, 0.07),
    mirrorX(ellipsoid(0.04, 0.3, 0.27, 0.028, 0.025, 0.05)));
  b.addSculpt('head', sculpt(skull, {
    min: [-0.1, 0.2, 0.12], max: [0.1, 0.37, 0.44], cell: 0.0165,
    paint: (x, y, z) => (y > 0.292 + noise3(x * 30, y * 30, z * 30) * 0.01 ? S.chitinTeam : S.flesh),
  }));
  b.add('head', horn([[0.03, 0.33, 0.22], [0.06, 0.38, 0.14], [0.07, 0.4, 0.03]], 0.02, 0.002, 6, 5), S.claw, {}, true);
  b.add('head', sphere(0.0125, 7), S.eyeRed, { at: [0.047, 0.303, 0.312] }, true);
  for (let i = 0; i < 4; i++) {
    b.add('head', horn([[0.026 - i * 0.004, 0.255, 0.34 + i * 0.018], [0.028 - i * 0.004, 0.225, 0.345 + i * 0.018]], 0.006, 0.0008, 5, 2), BONE, {}, true);
  }
  b.addSculpt('jaw', sculpt(blendAll(0.03, limb([0, 0.235, 0.24], [0, 0.222, 0.36], 0.032, 0.016), mirrorX(limb([0.03, 0.24, 0.25], [0.012, 0.225, 0.36], 0.015, 0.01))), {
    min: [-0.07, 0.17, 0.18], max: [0.07, 0.29, 0.4], cell: 0.0165, paint: S.fleshDark,
  }));
  b.add('jaw', horn([[0.03, 0.235, 0.33], [0.05, 0.24, 0.39], [0.022, 0.255, 0.43]], 0.011, 0.001, 6, 5), BONE, {}, true);

  // Tail
  b.addSculpt('tail', sculpt(displace(chain([[0, 0.255, -0.2], [0, 0.275, -0.32], [0, 0.31, -0.44]], [0.062, 0.04, 0.028], 0.03), ridges(2, 18, 0.008)), {
    min: [-0.09, 0.17, -0.5], max: [0.09, 0.37, -0.12], cell: 0.022, paint: (_x, y) => (y > 0.29 ? S.chitin : S.flesh),
  }));
  b.add('tailTip', horn([[0, 0.305, -0.42], [0, 0.35, -0.52], [0, 0.44, -0.58]], 0.027, 0.002, 7, 6), S.claw);

  // Scythe arms arch over the head
  for (const [side, arm, blade] of [[1, 'scytheL', 'bladeL'], [-1, 'scytheR', 'bladeR']] as const) {
    const x = (v: number): number => v * side;
    b.add(arm, horn([[x(0.09), 0.32, 0.12], [x(0.16), 0.39, 0.12], [x(0.2), 0.47, 0.18]], 0.034, 0.022, 8, 5, 0.008), S.flesh);
    b.add(arm, horn([[x(0.12), 0.37, 0.1], [x(0.18), 0.45, 0.13], [x(0.215), 0.5, 0.17]], 0.024, 0.012, 6, 4), S.chitin);
    b.add(blade, horn([[x(0.2), 0.47, 0.17], [x(0.2), 0.5, 0.3], [x(0.17), 0.42, 0.44], [x(0.13), 0.29, 0.5]], 0.026, 0.001, 6, 8), tint(BONE, 0xc9b68c));
    b.add(blade, horn([[x(0.2), 0.48, 0.15], [x(0.205), 0.525, 0.24], [x(0.2), 0.515, 0.325]], 0.02, 0.002, 6, 5), S.claw);
  }
  // Vestigial wings twitch when it sprints
  for (const [side, name] of [[1, 'wingL'], [-1, 'wingR']] as const) {
    // Rooted under the shoulder shell and swept back along the flank
    for (const part of membrane(
      [[0.045 * side, 0.335, 0.05], [0.13 * side, 0.415, 0.01], [0.205 * side, 0.45, -0.12], [0.215 * side, 0.45, -0.27]],
      [[0.045 * side, 0.325, -0.05], [0.09 * side, 0.36, -0.12], [0.125 * side, 0.385, -0.2], [0.17 * side, 0.415, -0.29]], S.chitin, tint(S.membrane, 0x94506a), 3, 0.22)) {
      b.addSculpt(name, part);
    }
  }
  // Legs
  for (const [name, x, z] of [['FL', 0.1, 0.12], ['FR', -0.1, 0.12], ['BL', 0.1, -0.14], ['BR', -0.1, -0.14]] as const) {
    const k = x * 1.9;
    const kz = z * 1.1;
    b.add(`leg${name}`, horn([[x * 0.8, 0.23, z], [x * 1.5, 0.25, z * 1.05], [k, 0.17, kz]], 0.044, 0.022, 8, 5, 0.008), S.flesh);
    b.add(`leg${name}`, horn([[x * 1.3, 0.27, z], [k * 1.03, 0.21, kz]], 0.022, 0.006, 6, 3), S.chitin);
    b.add(`foot${name}`, horn([[k, 0.185, kz], [k * 1.08, 0.09, kz - 0.03], [k * 1.05, 0.012, kz + 0.02]], 0.024, 0.009, 7, 5), S.fleshDark);
    for (const t of [-1, 0, 1]) {
      b.add(`foot${name}`, horn([[k * 1.05, 0.02, kz + 0.01], [k * 1.05 + t * 0.022, 0.018, kz + 0.05], [k * 1.05 + t * 0.03, 0.002, kz + 0.08]], 0.009, 0.001, 5, 3), S.claw);
    }
  }

  return b.build({ height: 0.55, radius: 0.32 }, (p, s) => {
    const phase = s.stride * 0.75 + s.seed;
    const gallop = Math.sin(phase * Math.PI * 2);
    const slash = strike(s.sinceAttack, s.attackPeriod, 0.12, 0.28) * s.combat;
    const other = kick(s.sinceAttack, 0.35) * s.combat;
    const idle = Math.sin(s.time * 2.4) * (1 - s.move);
    p.body.y = (0.03 + gallop * 0.035) * s.move + idle * 0.006 - 0.012 * s.combat;
    p.body.rx = Math.cos(phase * Math.PI * 2) * 0.13 * s.move - slash * 0.12;
    p.body.z = slash * 0.09;
    p.body.ry = Math.sin(s.time * 0.9) * 0.06 * (1 - s.move) * (1 - s.combat);
    p.head.rx = -p.body.rx * 0.8 + idle * 0.05 + other * 0.2;
    p.head.ry = Math.sin(s.time * 1.3 + s.seed * 9) * 0.3 * (1 - s.move) * (1 - s.combat);
    p.jaw.rx = 0.12 + slash * 0.5 + Math.max(0, Math.sin(s.time * 3.1)) * 0.12;
    p.tail.ry = Math.sin(s.time * (2 + s.move * 7)) * 0.25;
    p.tail.rx = -0.1 - 0.15 * s.move;
    p.tailTip.ry = Math.sin(s.time * (2 + s.move * 7) - 0.9) * 0.4;
    p.scytheL.rx = lerp(-0.25, -0.05, s.move) + slash * 0.75;
    p.scytheR.rx = lerp(-0.25, -0.05, s.move) + other * 0.7;
    p.bladeL.rx = -0.5 * (1 - s.combat) + slash * 0.8;
    p.bladeR.rx = -0.5 * (1 - s.combat) + other * 0.8;
    const flutter = Math.sin(s.time * 34) * 0.35 * s.move;
    p.wingL.rz = 0.15 + flutter;
    p.wingR.rz = -0.15 - flutter;
    for (const [leg, foot, offset, side] of [['legFL', 'footFL', 0, 1], ['legFR', 'footFR', 0.12, -1], ['legBL', 'footBL', 0.5, 1], ['legBR', 'footBR', 0.62, -1]] as const) {
      const c = stepCycle(phase + offset, 0.45);
      p[leg].ry = -c.swing * 0.75 * s.move * side;
      p[leg].rz = c.lift * 0.45 * s.move * side;
      p[foot].rx = -c.swing * 0.35 * s.move;
    }
    if (s.alt > 0) {
      // Folds everything flat so only the back ridge and the elbows show
      const down = smooth(s.alt);
      p.scytheL.rx += 0.95 * down; p.scytheR.rx += 0.95 * down;
      p.wingL.rz -= 0.5 * down; p.wingR.rz += 0.5 * down;
      p.tail.rx -= 0.5 * down; p.head.rx -= 0.25 * down;
      p.body.z -= 0.06 * down;
    }
    burrow(p, p.body, s.alt, s.time, 0.37);
    if (s.death > 0) {
      const t = Math.min(1, s.death * 2.4);
      p.body.rz = 2.6 * t;
      p.body.y = 0.14 * Math.sin(t * Math.PI) - 0.07 * t;
      for (const leg of ['legFL', 'legFR', 'legBL', 'legBR']) p[leg].rz = (leg.endsWith('L') ? 1 : -1) * 0.9 * t;
      p.tail.rx = 0.7 * t;
    }
  });
}
