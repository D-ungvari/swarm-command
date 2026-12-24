import {
  ball, blendAll, clamp01, displace, ellipsoid, horn, limb, mirrorX, ridges, S, sculpt, smooth, sphere, stepCycle, strike, tint,
  type Model, type Vec3,
} from '../../kit';
import { FlyerBuilder, membrane, mixPoint, mixSurface, segment, SKIN } from './flyerKit';

const LEGS = [['legFL', 0, 1], ['legFR', 0.5, -1], ['legBL', 0.5, 1], ['legBR', 0, -1]] as const;

/** Hatchling fighter flung by brood lords: mostly jaws and legs. */
export function broodling(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0.13, 0]).part('head', [0, 0.15, 0.09], 'body').part('jawL', [0.03, 0.13, 0.14], 'head').part('jawR', [-0.03, 0.13, 0.14], 'head')
    .part('tail', [0, 0.14, -0.1], 'body');
  const torso = blendAll(0.05, ellipsoid(0, 0.135, 0.02, 0.075, 0.062, 0.1), ellipsoid(0, 0.15, -0.08, 0.064, 0.055, 0.075));
  b.addSculpt('body', sculpt(displace(torso, (_x, y, z) => ridges(2, 15, 0.018)(0, 0, z) * clamp01((y - 0.14) * 30)), {
    min: [-0.1, 0.05, -0.18], max: [0.1, 0.24, 0.14], cell: 0.0205,
    paint: (x, y, z) => (y > 0.15 ? mixSurface(Math.abs(x) < 0.045 ? S.chitinTeam : S.chitin, SKIN.teamEdge, 0.6 - segment(z + 2, 15) * 2) : S.fleshPale),
  }));
  for (let i = 0; i < 3; i++) b.add('body', horn([[0, 0.18, 0.05 - i * 0.07], [0, 0.23, 0.03 - i * 0.07], [0, 0.265, -0.03 - i * 0.07]], 0.013, 0.001, 4, 3), S.claw);
  const skull = blendAll(0.03, ellipsoid(0, 0.155, 0.13, 0.05, 0.042, 0.06), mirrorX(limb([0.02, 0.18, 0.12], [0.055, 0.2, 0.06], 0.022, 0.01)));
  b.addSculpt('head', sculpt(skull, { min: [-0.08, 0.1, 0.03], max: [0.08, 0.22, 0.21], cell: 0.0165, paint: (_x, y) => (y > 0.165 ? S.chitinTeam : S.flesh) }));
  b.add('head', sphere(0.011, 6), S.eyeRed, { at: [0.036, 0.168, 0.168] }, true);
  for (const [name, m] of [['jawL', 1], ['jawR', -1]] as const) {
    b.add(name, horn([[0.03 * m, 0.13, 0.14], [0.075 * m, 0.12, 0.2], [0.015 * m, 0.11, 0.27]], 0.017, 0.001, 5, 6), S.bone);
  }
  b.add('tail', horn([[0, 0.145, -0.11], [0, 0.16, -0.2], [0, 0.23, -0.26]], 0.035, 0.001, 6, 7), S.chitin);
  for (const [name, , side] of LEGS) {
    const z = name[3] === 'F' ? 0.06 : -0.06;
    const lean = z > 0 ? 0.04 : -0.06;
    b.part(name, [0.05 * side, 0.13, z], 'body');
    b.add(name, horn([[0.045 * side, 0.13, z], [0.13 * side, 0.19, z + lean * 0.6], [0.165 * side, 0.09, z + lean], [0.18 * side, 0.005, z + lean + 0.02]], 0.022, 0.003, 5, 9), S.fleshDark);
    b.add(name, horn([[0.09 * side, 0.18, z + lean * 0.3], [0.135 * side, 0.2, z + lean * 0.6], [0.165 * side, 0.12, z + lean]], 0.014, 0.004, 4, 4), S.chitin);
  }
  return b.build({ height: 0.27, radius: 0.2 }, (p, s) => {
    const phase = s.stride * 1.7 + s.seed;
    const bite = strike(s.sinceAttack, s.attackPeriod, 0.14, 0.25) * s.combat;
    const t = s.time + s.seed * 20;
    p.body.y = Math.abs(Math.sin(phase * Math.PI * 2)) * 0.025 * s.move + Math.sin(t * 5) * 0.004;
    p.body.z = bite * 0.09;
    p.body.rx = -bite * 0.2 + Math.cos(phase * Math.PI * 2) * 0.1 * s.move;
    p.head.rx = bite * 0.2 + Math.sin(t * 3.4) * 0.07;
    p.head.ry = Math.sin(t * 2.1) * 0.28 * (1 - s.move) * (1 - s.combat);
    const gape = 0.12 + Math.sin(t * 6) * 0.08 + bite * 0.6;
    p.jawL.ry = gape; p.jawR.ry = -gape;
    p.tail.ry = Math.sin(t * (4 + s.move * 9)) * 0.4;
    for (const [name, offset, side] of LEGS) {
      const c = stepCycle(phase + offset, 0.5);
      p[name].ry = -c.swing * 0.55 * s.move * side;
      p[name].rz = c.lift * 0.5 * s.move * side;
    }
    if (s.death > 0) {
      const k = smooth(s.death * 2.5);
      p.body.rz = 2.9 * k;
      p.body.y = 0.12 * Math.sin(k * Math.PI) - 0.03 * k;
      for (const [name, , side] of LEGS) p[name].rz = side * 1.0 * k;
    }
  });
}

const HOPPERS = [['legFL', 0, 1], ['legFR', 0.5, -1], ['legBL', 0.5, 1], ['legBR', 0, -1]] as const;

/** Swarm-host spawn: a spitting hopper that skims along on short wings. */
export function locust(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0.2, 0]).part('head', [0, 0.24, 0.14], 'body').part('sac', [0, 0.22, -0.16], 'body')
    .part('wingL', [0.05, 0.3, 0.02], 'body').part('wingR', [-0.05, 0.3, 0.02], 'body');
  const torso = blendAll(0.05, ellipsoid(0, 0.22, 0.04, 0.08, 0.075, 0.13), ellipsoid(0, 0.21, -0.08, 0.06, 0.055, 0.09), limb([0, 0.23, 0.1], [0, 0.26, 0.2], 0.05, 0.038));
  b.addSculpt('body', sculpt(displace(torso, (_x, y, z) => ridges(2, 12, 0.022)(0, 0, z) * clamp01((y - 0.225) * 25)), {
    min: [-0.12, 0.11, -0.2], max: [0.12, 0.34, 0.26], cell: 0.026,
    paint: (x, y, z) => (y > 0.24 ? mixSurface(Math.abs(x) < 0.05 ? S.chitinTeam : S.chitin, SKIN.teamEdge, 0.6 - segment(z + 2, 12) * 2) : S.fleshPale),
  }));
  const skull = blendAll(0.03, ellipsoid(0, 0.27, 0.22, 0.05, 0.045, 0.07), ellipsoid(0, 0.25, 0.3, 0.026, 0.024, 0.05), mirrorX(ball(0.036, 0.285, 0.245, 0.022)));
  b.addSculpt('head', sculpt(skull, { min: [-0.08, 0.2, 0.12], max: [0.08, 0.34, 0.38], cell: 0.02, paint: (_x, y) => (y > 0.275 ? S.chitinTeam : S.flesh) }));
  b.add('head', sphere(0.013, 6), S.eye, { at: [0.05, 0.292, 0.262] }, true);
  b.add('head', horn([[0.03, 0.3, 0.2], [0.06, 0.38, 0.13], [0.07, 0.42, 0.02]], 0.017, 0.001, 5, 5), S.claw, {}, true);
  b.add('head', horn([[0.02, 0.24, 0.28], [0.05, 0.215, 0.33], [0.01, 0.21, 0.37]], 0.011, 0.001, 4, 4), S.bone, {}, true);
  // Glowing spit bladder carried high behind
  b.add('sac', horn([[0, 0.21, -0.13], [0, 0.24, -0.23], [0, 0.25, -0.34], [0, 0.19, -0.41]], 0.045, 0.004, 9, 10, 0.036), tint(S.acid, 0x86b82a, { glow: 0.22 }));
  for (let i = 0; i < 3; i++) {
    b.add('sac', horn([[0, 0.3 - i * 0.004, -0.17 - i * 0.07], [0.055, 0.265, -0.18 - i * 0.07], [0.06, 0.2, -0.17 - i * 0.07]], 0.014, 0.005, 4, 4), S.chitin, {}, true);
  }
  const blade = (s: number, v: number): Vec3 => mixPoint(
    [0.05 + s * 0.36, 0.3 + s * 0.13 - s * s * 0.02, 0.05 + s * 0.07 - s * s * 0.2],
    [0.05 + s * 0.32, 0.29 + s * 0.09, -0.02 - s * 0.24], v * (0.35 + Math.sin(s * Math.PI * 0.8) * 0.65) * (1 - s ** 5));
  const web = membrane(blade, 8, 3, (s, v) => mixSurface(SKIN.webDark, tint(SKIN.webLit, 0xd2604e, { team: 0.5 }), Math.sin(Math.PI * (0.15 + v * 0.7)) * 1.4 * (1 - s * 0.5) - 0.3), 0.008);
  const lead = horn([blade(0, 0), blade(0.5, 0), blade(1, 0)], 0.017, 0.002, 5, 7);
  b.addSculpt('wingL', web).addSculpt('wingR', web, { scale: [-1, 1, 1] }).add('wingL', lead, S.chitin).add('wingR', lead, S.chitin, { scale: [-1, 1, 1] });
  for (const [name, , side] of HOPPERS) {
    const front = name[3] === 'F';
    const z = front ? 0.08 : -0.06;
    b.part(name, [0.06 * side, 0.2, z], 'body');
    const knee: Vec3 = front ? [0.15 * side, 0.22, z + 0.05] : [0.17 * side, 0.33, z - 0.12];
    const foot: Vec3 = front ? [0.17 * side, 0.005, z + 0.1] : [0.2 * side, 0.005, z - 0.08];
    b.add(name, horn([[0.05 * side, 0.2, z], knee], front ? 0.024 : 0.036, 0.014, 5, 5), S.flesh);
    b.add(name, horn([knee, [(knee[0] + foot[0]) / 2 + 0.015 * side, 0.12, (knee[2] + foot[2]) / 2 - 0.02], foot], 0.017, 0.002, 5, 6), S.claw);
  }
  return b.build({ height: 0.43, radius: 0.3, muzzles: [{ part: 'head', at: [0, 0.25, 0.36] }] }, (p, s) => {
    const phase = s.stride * 1.2 + s.seed;
    const t = s.time + s.seed * 20;
    const spit = strike(s.sinceAttack, s.attackPeriod, 0.16, 0.3) * s.combat;
    const hop = Math.abs(Math.sin(phase * Math.PI * 2));
    p.body.y = hop * 0.07 * s.move + Math.sin(t * 3) * 0.006;
    p.body.rx = Math.cos(phase * Math.PI * 4) * 0.08 * s.move - spit * 0.18;
    p.body.z = -spit * 0.03;
    p.head.rx = spit * 0.3 + Math.sin(t * 2.6) * 0.08;
    p.head.ry = Math.sin(t * 1.7) * 0.25 * (1 - s.move) * (1 - s.combat);
    const swell = 1 + Math.sin(t * 4) * 0.05 + spit * 0.3;
    p.sac.sx = swell; p.sac.sy = swell; p.sac.rx = -0.12 - spit * 0.2;
    const buzz = Math.sin(t * 44) * (0.06 + 0.42 * s.move);
    p.wingL.rz = 0.12 + 0.15 * s.move + buzz; p.wingR.rz = -p.wingL.rz;
    p.wingL.ry = 0.35 * (1 - s.move); p.wingR.ry = -p.wingL.ry;
    for (const [name, offset, side] of HOPPERS) {
      const c = stepCycle(phase + offset, 0.5);
      p[name].ry = -c.swing * 0.5 * s.move * side;
      p[name].rz = c.lift * 0.4 * s.move * side;
    }
    if (s.death > 0) {
      const k = smooth(s.death * 2.4);
      p.body.rz = 2.7 * k;
      p.body.y = 0.14 * Math.sin(k * Math.PI) - 0.02 * k;
      p.wingL.rz = 1.1 * k; p.wingR.rz = -1.1 * k;
      for (const [name, , side] of HOPPERS) p[name].rz = side * 0.8 * k;
    }
  });
}
