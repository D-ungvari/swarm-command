import {
  ball, blendAll, clamp01, displace, ellipsoid, horn, limb, mirrorX, noise3, ridges, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { along, bank, chainCoord, FlyerBuilder, membrane, mixPoint, mixSurface, painted, segment, SKIN, webPaint } from './flyerKit';

const WING_L = ['wingL0', 'wingL1', 'wingL2'] as const;
const WING_R = ['wingR0', 'wingR1', 'wingR2'] as const;
const TAIL = ['tail0', 'tail1', 'tail2', 'tail3'] as const;

/** Bat-winged serpent. The tail hangs under the body and whips forward to throw its glaive. */
export function mutalisk(): Model {
  const b = new FlyerBuilder();
  const shoulder: Vec3 = [0.11, 0.09, 0.14];
  const elbow: Vec3 = [0.4, 0.27, 0.2];
  const wrist: Vec3 = [0.66, 0.25, 0.42];
  const joints = [shoulder[0], elbow[0], wrist[0]];
  b.part('body', [0, 0, 0])
    .part('neck', [0, 0.07, 0.28], 'body')
    .part('head', [0, 0.13, 0.42], 'neck')
    .part('jaw', [0, 0.1, 0.46], 'head');
  for (const [names, side] of [[WING_L, 1], [WING_R, -1]] as const) {
    b.part(names[0], [shoulder[0] * side, shoulder[1], shoulder[2]], 'body')
      .part(names[1], [elbow[0] * side, elbow[1], elbow[2]], names[0])
      .part(names[2], [wrist[0] * side, wrist[1], wrist[2]], names[1]);
  }

  // Chest: keel, shoulder muscle and overlapping back shell
  const chest = blendAll(0.09,
    ellipsoid(0, 0.03, 0.12, 0.14, 0.14, 0.2),
    ellipsoid(0, 0, -0.1, 0.115, 0.11, 0.2),
    limb([0, 0.05, 0.22], [0, 0.11, 0.4], 0.1, 0.066),
    mirrorX(limb([0.06, 0.05, 0.14], [0.17, 0.12, 0.15], 0.085, 0.05)));
  const chestShape = displace(chest, (x, y, z) => (y > 0.04 ? ridges(2, 12, 0.02)(x, y, z) * clamp01((y - 0.04) * 14) : 0) + noise3(x * 20, y * 20, z * 20) * 0.004);
  b.addChain(['body', 'neck'], sculpt(chestShape, {
    min: [-0.25, -0.16, -0.33], max: [0.25, 0.24, 0.48], cell: 0.029,
    paint: (x, y, z) => {
      const v = y + noise3(x * 14, y * 14, z * 14) * 0.02;
      if (v > 0.075) return mixSurface(Math.abs(x) < 0.07 ? S.chitinTeam : S.chitin, SKIN.shellEdge, (0.3 - ((z * 12) % 1 + 1) % 1) * 1.8);
      return v < -0.05 ? S.fleshPale : S.flesh;
    },
  }), (_x, _y, z) => chainCoord([0.28], z, 0.16));
  for (let i = 0; i < 6; i++) {
    const z = 0.26 - i * 0.09;
    const h = 0.09 + Math.sin((i / 5) * Math.PI) * 0.07;
    b.add('body', horn([[0, 0.12 - i * 0.008, z], [0, 0.15 + h * 0.5, z - 0.04], [0, 0.13 + h, z - 0.13]], 0.02, 0.001, 5, 5), S.claw);
  }
  // Tucked grasping limbs
  b.add('body', horn([[0.08, -0.06, 0.2], [0.15, -0.16, 0.24], [0.1, -0.22, 0.34]], 0.03, 0.014, 6, 7), S.flesh, {}, true);
  b.add('body', horn([[0.1, -0.215, 0.33], [0.07, -0.23, 0.42], [0.04, -0.18, 0.47]], 0.017, 0.001, 5, 6), S.bone, {}, true);
  b.add('body', horn([[0.07, -0.08, 0.04], [0.13, -0.17, 0.04], [0.09, -0.23, 0.11]], 0.022, 0.002, 5, 6), S.fleshDark, {}, true);

  // Head: long hammer-backed skull with swept crests
  const skull = blendAll(0.05,
    ellipsoid(0, 0.15, 0.46, 0.082, 0.062, 0.11),
    ellipsoid(0, 0.13, 0.59, 0.045, 0.034, 0.1),
    mirrorX(limb([0.05, 0.17, 0.45], [0.12, 0.21, 0.35], 0.045, 0.02)),
    mirrorX(ball(0.052, 0.165, 0.53, 0.028)));
  b.addSculpt('head', sculpt(skull, {
    min: [-0.16, 0.05, 0.3], max: [0.16, 0.26, 0.72], cell: 0.0185,
    paint: (x, y, z) => (y > 0.155 + noise3(x * 30, y * 30, z * 30) * 0.012 ? S.chitinTeam : y > 0.14 ? S.chitin : S.flesh),
  }));
  b.add('head', horn([[0.1, 0.2, 0.38], [0.17, 0.25, 0.27], [0.18, 0.31, 0.12]], 0.03, 0.001, 6, 7), S.claw, {}, true);
  b.add('head', horn([[0.05, 0.19, 0.42], [0.075, 0.26, 0.32], [0.07, 0.3, 0.2]], 0.024, 0.001, 5, 6), tint(S.bone, 0xa8946e), {}, true);
  b.add('head', sphere(0.017, 7), S.eye, { at: [0.071, 0.165, 0.555] }, true);
  b.add('head', sphere(0.011, 6), S.eye, { at: [0.056, 0.163, 0.6] }, true);
  for (let i = 0; i < 3; i++) {
    b.add('head', horn([[0.034 - i * 0.008, 0.115, 0.6 + i * 0.035], [0.036 - i * 0.008, 0.075, 0.61 + i * 0.035]], 0.009, 0.001, 4, 2), S.bone, {}, true);
  }
  b.add('jaw', horn([[0, 0.1, 0.44], [0, 0.065, 0.56], [0, 0.07, 0.66]], 0.042, 0.012, 7, 6), S.fleshDark);
  b.add('jaw', horn([[0.035, 0.09, 0.52], [0.08, 0.07, 0.62], [0.03, 0.09, 0.73]], 0.018, 0.001, 5, 7), S.bone, {}, true);

  // Tail: segmented whip, curled forward under the body, ending in a glowing glaive pod
  const tail: Vec3[] = [[0, 0, -0.18], [0, -0.02, -0.4], [0, -0.1, -0.62], [0, -0.24, -0.76], [0, -0.4, -0.74], [0, -0.48, -0.6], [0, -0.44, -0.48]];
  b.tentacle({
    names: TAIL, parent: 'body', points: tail, joints: [0, 1, 2, 4],
    tube: {
      steps: 45, around: 10,
      radius: (t, a) => (0.098 * (1 - t) ** 1.1 + 0.02 + 0.03 * Math.exp(-(((t - 0.93) / 0.07) ** 2))) * (1 + (a < 1.8 ? 0.2 : 0.08) * (1 - segment(t, 15))),
      paint: (t, a) => {
        if (t > 0.86 && a > 1) return S.bile;
        const f = segment(t, 15);
        const dark = Math.floor(t * 15 + 1e-6) % 3 !== 0;
        if (a < 1.4) return mixSurface(a < 0.7 && !dark ? S.chitinTeam : S.chitin, dark ? SKIN.shellEdge : SKIN.teamEdge, 0.7 - f * 2);
        return a > 2.3 ? S.fleshPale : S.flesh;
      },
    },
  });
  for (let i = 0; i < 3; i++) {
    const s = 1 - i * 0.22;
    b.add('tail3', horn([[0, -0.46, -0.6 + i * 0.05], [0.09 * s, -0.5, -0.54 + i * 0.05], [0.12 * s, -0.46, -0.4 + i * 0.05]], 0.02 * s, 0.001, 5, 5), S.bone, {}, true);
  }

  // Wings: one arm, three fingers, scalloped skin between them, all bent by span
  const camber = 0.05;
  const tips: Vec3[] = [[1.12, 0.12, 0.2], [1.02, 0.06, -0.26], [0.68, 0.03, -0.5], [0.09, -0.0, -0.36]];
  const arm: Vec3[] = [[0.06, 0.06, 0.13], [0.22, 0.19, 0.12], elbow, [0.53, 0.28, 0.32], wrist];
  const panel = (from: (v: number) => Vec3, a: Vec3, z: Vec3, scallop: number, sag: number) => (s: number, v: number): Vec3 => {
    const start = from(v);
    const p = mixPoint(start, mixPoint(a, z, v), s * (1 - scallop * Math.sin(Math.PI * v)));
    return [p[0], p[1] + camber * Math.sin(Math.PI * s) - sag * Math.sin(Math.PI * v) * s, p[2]];
  };
  const atWrist = (): Vec3 => wrist;
  const panels = [
    panel(atWrist, tips[0], tips[1], 0.2, 0.03),
    panel(atWrist, tips[1], tips[2], 0.24, 0.05),
    panel((v) => along(arm, 1 - v), tips[2], tips[3], 0.2, 0.07),
  ];
  const span = (x: number): number => chainCoord(joints, x, 0.2);
  const parts = [
    membrane(panels[0], 7, 6, webPaint(3)),
    membrane(panels[1], 8, 9, webPaint(3)),
    membrane(panels[2], 9, 12, webPaint(4)),
    painted(horn(arm, 0.05, 0.032, 8, 14, 0.008), S.flesh),
    painted(horn(arm.map((p) => [p[0], p[1] + 0.028, p[2] + 0.012] as Vec3), 0.036, 0.026, 6, 12), S.chitinTeam),
    painted(horn([0, 0.25, 0.5, 0.75, 1].map((s) => panels[0](s, 0)), 0.03, 0.003, 6, 9), S.chitin),
    painted(horn([0, 0.25, 0.5, 0.75, 1].map((s) => panels[1](s, 0)), 0.024, 0.003, 5, 9), S.fleshDark),
    painted(horn([0, 0.25, 0.5, 0.75, 1].map((s) => panels[2](s, 0)), 0.024, 0.003, 5, 9), S.fleshDark),
    painted(horn([wrist, [0.7, 0.3, 0.54], [0.67, 0.27, 0.68]], 0.028, 0.001, 6, 7), S.bone),
    painted(horn([elbow, [0.42, 0.36, 0.15], [0.44, 0.4, 0.04]], 0.026, 0.001, 5, 5), S.claw),
  ];
  for (const shape of parts) {
    b.addChain(['body', ...WING_L], shape, span);
    b.addChain(['body', ...WING_R], shape, span, true);
  }

  return b.build({ height: 0.45, radius: 0.6, hover: 2.6, muzzles: [{ part: 'tail3', at: [0, -0.44, -0.46] }] }, (p, s) => {
    const dying = smooth(s.death * 1.6);
    const beat = s.time * (5.2 + s.move * 1.6) + s.seed * 40;
    const lash = strike(s.sinceAttack, s.attackPeriod, 0.22, 0.45) * s.combat * (1 - dying);
    const flap = Math.sin(beat);
    const power = (0.75 + 0.25 * s.move) * (1 - dying);
    p.body.y = -Math.cos(beat - 0.5) * 0.06 * power + Math.sin(s.time * 0.8 + s.seed * 7) * 0.03;
    p.body.rx = 0.1 * s.move - lash * 0.35 + Math.cos(beat) * 0.04;
    p.body.rz = bank(s.turn, 0.2) + Math.sin(s.time * 0.7 + s.seed * 9) * 0.05;
    p.neck.rx = -p.body.rx * 0.5 + Math.sin(beat - 1) * 0.06 + 0.1;
    p.head.rx = -p.body.rx * 0.4 + Math.sin(beat - 1.6) * 0.07 + 0.12 + lash * 0.25;
    p.neck.ry = Math.sin(s.time * 0.9 + s.seed * 5) * 0.16 * (1 - s.combat) + s.aim * 0.2 * s.combat;
    p.jaw.rx = 0.1 + lash * 0.55 + Math.max(0, Math.sin(s.time * 1.9)) * 0.12;
    // The beat travels outward: hand trails the shoulder by almost a quarter cycle
    const inner = flap * 0.42 * power + 0.05 + dying * 0.5;
    const mid = Math.sin(beat - 0.85) * 0.34 * power - 0.02 + dying * 0.75;
    const outer = Math.sin(beat - 1.6) * 0.42 * power - 0.06 + dying * 0.6;
    p.wingL0.rz = inner; p.wingR0.rz = -inner;
    p.wingL1.rz = mid; p.wingR1.rz = -mid;
    p.wingL2.rz = outer; p.wingR2.rz = -outer;
    const twist = Math.cos(beat) * 0.14 * power;
    p.wingL0.rx = twist; p.wingR0.rx = twist;
    const sweep = 0.16 * s.move + lash * 0.12;
    p.wingL1.ry = sweep; p.wingR1.ry = -sweep;
    for (let i = 0; i < 4; i++) {
      const joint = p[TAIL[i]];
      joint.rx = Math.sin(beat - 1.2 - i * 0.6) * 0.09 + 0.12 * s.move - lash * (0.42 + i * 0.12) + dying * 0.25;
      joint.ry = Math.sin(s.time * 1.7 - i * 0.7 + s.seed * 6) * 0.12 - s.turn * 0.05;
    }
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.3;
      p.body.rx += s.death * 0.9;
      p.body.rz += s.death * 2.2;
      p.body.ry = s.death * 2.4;
    }
  });
}
