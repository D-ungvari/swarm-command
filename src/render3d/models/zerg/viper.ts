import {
  ball, blendAll, clamp01, displace, ellipsoid, horn, limb, mirrorX, noise3, ridges, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { along, bank, chainCoord, FlyerBuilder, membrane, mixPoint, mixSurface, onSurface, painted, segment, SKIN } from './flyerKit';

const WINGS = [['foreL0', 'foreL1'], ['foreR0', 'foreR1'], ['hindL0', 'hindL1'], ['hindR0', 'hindR1']] as const;
const TAIL = ['tail0', 'tail1', 'tail2', 'tail3'] as const;
const TONGUE = ['tongue0', 'tongue1'] as const;

/** Narrow blade wing: s runs root to tip, v from the leading to the trailing edge. */
function bladePaint(s: number, v: number): Surface {
  const middle = Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * clamp01(s * 4);
  const cross = Math.abs(s * 8 + v * 0.8 - Math.round(s * 8 + v * 0.8)) < 0.09 ? 0.55 : 0;
  const lit = mixSurface(SKIN.webDark, mixSurface(SKIN.web, tint(SKIN.webLit, 0xd2604e, { team: 0.5 }), (middle - 0.5) * 1.9), middle * 1.7);
  return mixSurface(lit, SKIN.webDark, Math.max(cross, (s - 0.8) * 3));
}

/** Slender dragon-wasp: four blade wings, frilled skull, barbed tongue it can fling at prey. */
export function viper(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('neck', [0, 0.06, 0.3], 'body')
    .part('head', [0, 0.17, 0.52], 'neck')
    .part('jaw', [0, 0.13, 0.55], 'head')
    .part('armL', [0.09, -0.03, 0.26], 'body')
    .part('armR', [-0.09, -0.03, 0.26], 'body');

  // Thorax and arched neck
  const chest = blendAll(0.07,
    ellipsoid(0, 0.02, 0.1, 0.135, 0.135, 0.22),
    limb([0, 0.05, 0.24], [0, 0.13, 0.42], 0.092, 0.062),
    limb([0, 0.13, 0.42], [0, 0.17, 0.54], 0.062, 0.058),
    mirrorX(ball(0.09, 0.06, 0.18, 0.075)), mirrorX(ball(0.085, 0.05, 0.0, 0.07)));
  const chestSkin = displace(chest, (x, y, z) => ridges(2, 13, 0.024)(x, y, z) * clamp01((y - 0.03 - Math.max(0, z - 0.2) * 0.3) * 16) + noise3(x * 20, y * 20, z * 20) * 0.004);
  b.addChain(['body', 'neck'], sculpt(chestSkin, {
    min: [-0.21, -0.16, -0.18], max: [0.21, 0.27, 0.64], cell: 0.026,
    paint: (x, y, z) => {
      const back = y - Math.max(0, z - 0.2) * 0.35;
      if (back > 0.05) return mixSurface(Math.abs(x) < 0.07 ? S.chitinTeam : S.chitin, SKIN.shellEdge, 0.7 - segment(z + 4, 13) * 2);
      return back < -0.03 ? S.fleshPale : S.flesh;
    },
  }), (_x, _y, z) => chainCoord([0.3], z, 0.14));
  for (let i = 0; i < 5; i++) {
    const z = 0.36 - i * 0.1;
    const [, top] = onSurface(chestSkin, [0, 0.07, z], [0, 1, 0], -0.015);
    b.add(i < 1 ? 'neck' : 'body', horn([[0, top, z], [0, top + 0.09, z - 0.03], [0, top + 0.13 + Math.sin(i) * 0.02, z - 0.13]], 0.02, 0.001, 5, 5), S.claw);
  }

  // Skull with a fan of horns and skin
  const skull = blendAll(0.045,
    ellipsoid(0, 0.19, 0.6, 0.085, 0.066, 0.12),
    ellipsoid(0, 0.165, 0.74, 0.044, 0.034, 0.11),
    mirrorX(limb([0.05, 0.21, 0.6], [0.11, 0.25, 0.5], 0.05, 0.03)),
    mirrorX(ball(0.05, 0.2, 0.68, 0.03)));
  b.addSculpt('head', sculpt(skull, {
    min: [-0.17, 0.08, 0.44], max: [0.17, 0.31, 0.88], cell: 0.0195,
    paint: (x, y, z) => (y > 0.195 + noise3(x * 30, y * 30, z * 30) * 0.012 ? S.chitinTeam : y > 0.17 ? S.chitin : S.flesh),
  }));
  const frillRoot = (v: number): Vec3 => { const a = (v - 0.5) * 2.7; return [Math.sin(a) * 0.09, 0.19 + Math.cos(a) * 0.07, 0.53]; };
  const frillTip = (v: number): Vec3 => { const a = (v - 0.5) * 3.1; return [Math.sin(a) * 0.32, 0.2 + Math.cos(a) * 0.24, 0.3 + Math.cos(a) * 0.02]; };
  const frill = (s: number, v: number): Vec3 => {
    const p = mixPoint(frillRoot(v), frillTip(v), s * (1 - 0.26 * Math.abs(Math.sin(v * Math.PI * 6))));
    return [p[0], p[1] + Math.sin(s * Math.PI) * 0.02, p[2]];
  };
  b.addSculpt('head', membrane(frill, 5, 18, (s, v) => mixSurface(mixSurface(SKIN.webDark, SKIN.web, s * 2), SKIN.webLit, Math.abs(Math.sin(v * Math.PI * 6)) * (s - 0.25) * 1.3), 0.01));
  for (let i = 0; i <= 6; i++) {
    const v = i / 6;
    b.add('head', horn([frill(0, v), frill(0.5, v), frill(i % 2 ? 1.05 : 1.22, v)], 0.022, 0.001, 5, 6), i % 2 ? S.claw : tint(S.bone, 0xb39c74));
  }
  b.add('head', sphere(0.02, 8), S.eye, { at: [0.066, 0.2, 0.71] }, true);
  b.add('head', sphere(0.012, 6), S.eye, { at: [0.052, 0.19, 0.76] }, true);
  for (let i = 0; i < 3; i++) {
    b.add('head', horn([[0.036 - i * 0.008, 0.145, 0.75 + i * 0.04], [0.038 - i * 0.009, 0.1, 0.765 + i * 0.04]], 0.009, 0.001, 4, 2), S.bone, {}, true);
  }
  b.add('jaw', horn([[0, 0.135, 0.56], [0, 0.1, 0.69], [0, 0.1, 0.8]], 0.045, 0.012, 7, 6), S.fleshDark);
  b.add('jaw', horn([[0.036, 0.12, 0.63], [0.085, 0.09, 0.74], [0.03, 0.105, 0.86]], 0.018, 0.001, 5, 7), S.bone, {}, true);
  b.tentacle({
    names: TONGUE, parent: 'head', joints: [0, 1],
    points: [[0, 0.135, 0.68], [0, 0.115, 0.86], [0, 0.07, 1.0], [0, 0.1, 1.12]],
    tube: { steps: 14, around: 6, radius: (t) => 0.021 - 0.01 * t + 0.014 * Math.exp(-(((t - 0.92) / 0.07) ** 2)), paint: (t) => (t > 0.86 ? tint(S.acid, 0xffa03a, { glow: 1.2 }) : tint(S.fleshPale, 0xd0605a, { rough: 0.25 })) },
  });

  // Tucked mantis arms
  for (const [name, m] of [['armL', 1], ['armR', -1]] as const) {
    b.add(name, horn([[0.08 * m, -0.03, 0.26], [0.17 * m, -0.11, 0.24], [0.15 * m, -0.18, 0.36]], 0.036, 0.018, 6, 8), S.flesh);
    b.add(name, horn([[0.12 * m, -0.05, 0.24], [0.19 * m, -0.11, 0.26], [0.17 * m, -0.16, 0.35]], 0.024, 0.008, 5, 5), S.chitin);
    b.add(name, horn([[0.15 * m, -0.165, 0.33], [0.15 * m, -0.22, 0.46], [0.09 * m, -0.24, 0.58], [0.05 * m, -0.3, 0.62]], 0.024, 0.001, 6, 9), S.bone);
  }

  // Wasp abdomen: thin waist, banded bulb, long whip ending in a sting
  b.tentacle({
    names: TAIL, parent: 'body', joints: [0, 1, 2, 3], blendParent: true,
    points: [[0, 0.01, -0.08], [0, 0.03, -0.32], [0, -0.01, -0.62], [0, -0.09, -0.88], [0, -0.1, -1.1], [0, -0.01, -1.26]],
    tube: {
      steps: 54, around: 12,
      radius: (t, a) => {
        const bulb = 0.052 + 0.085 * Math.exp(-(((t - 0.27) / 0.16) ** 2)) - 0.042 * t + 0.02 * Math.exp(-(((t - 0.88) / 0.05) ** 2));
        return Math.max(0.004, bulb * (1 + 0.24 * (1 - segment(t, 18)) * (a < 2 ? 1 : 0.4)) * Math.min(1, (1 - t) * 14 + 0.2));
      },
      paint: (t, a) => {
        const band = Math.floor(t * 18 + 1e-6) % 3;
        if (t > 0.83 && t < 0.93) return S.bile;
        if (a > 1.2 && band === 1 && t < 0.6 && t > 0.1) return tint(S.bile, 0xff8a2a, { glow: 0.5 });
        if (a < 1.35) return mixSurface(band === 0 ? S.chitinTeam : S.chitin, band === 0 ? SKIN.teamEdge : SKIN.shellEdge, 0.75 - segment(t, 18) * 2.2);
        return a > 2.3 ? S.fleshPale : S.flesh;
      },
    },
  });
  b.add('tail3', horn([[0, -0.06, -1.2], [0, 0.02, -1.29], [0, 0.15, -1.31]], 0.024, 0.001, 6, 6), S.claw);
  b.add('tail3', horn([[0.015, -0.09, -1.08], [0.08, -0.08, -1.15], [0.09, -0.03, -1.27]], 0.016, 0.001, 5, 5), S.bone, {}, true);

  // Four blade wings
  const shapes = [
    { root: [0.08, 0.1, 0.17] as Vec3, elbow: [0.42, 0.24, 0.3] as Vec3, lead: [[0.06, 0.1, 0.18], [0.24, 0.19, 0.27], [0.42, 0.24, 0.3], [0.78, 0.23, 0.2], [1.12, 0.14, -0.06]] as Vec3[], trail: [[0.07, 0.08, 0.07], [0.24, 0.14, 0.04], [0.44, 0.17, -0.02], [0.78, 0.16, -0.08], [1.12, 0.14, -0.06]] as Vec3[] },
    { root: [0.08, 0.08, 0.0] as Vec3, elbow: [0.34, 0.16, -0.1] as Vec3, lead: [[0.06, 0.08, 0.02], [0.19, 0.13, -0.04], [0.34, 0.16, -0.1], [0.6, 0.13, -0.32], [0.76, 0.05, -0.66]] as Vec3[], trail: [[0.07, 0.06, -0.08], [0.17, 0.09, -0.2], [0.28, 0.1, -0.34], [0.5, 0.07, -0.54], [0.76, 0.05, -0.66]] as Vec3[] },
  ];
  shapes.forEach((shape, pair) => {
    const wing = (s: number, v: number): Vec3 => {
      const p = mixPoint(along(shape.lead, s), along(shape.trail, s), v * (1 - 0.13 * Math.abs(Math.sin(s * Math.PI * 4)) * (s < 0.98 ? 1 : 0)));
      return [p[0], p[1] - Math.sin(v * Math.PI) * 0.02 + 0.02 * v, p[2]];
    };
    const ribs = [0, 0.25, 0.5, 0.75, 1];
    const parts = [
      membrane(wing, 24, 5, bladePaint, 0.009),
      painted(horn(shape.lead, 0.038, 0.003, 7, 16), S.chitin),
      painted(horn(shape.lead.slice(0, 4).map(([x, y, z]) => [x, y + 0.02, z] as Vec3), 0.034, 0.01, 6, 11), S.chitinTeam),
      painted(horn(ribs.map((s) => wing(s * 0.96, 0.52 - s * 0.1)), 0.016, 0.002, 5, 9), S.fleshDark),
      painted(horn([shape.elbow, [shape.elbow[0] + 0.03, shape.elbow[1] + 0.09, shape.elbow[2] + 0.02], [shape.elbow[0] + 0.12, shape.elbow[1] + 0.12, shape.elbow[2] - 0.05]], 0.026, 0.001, 5, 5), S.claw),
    ];
    for (const side of [0, 1]) {
      const names = WINGS[pair * 2 + side];
      const m = side ? -1 : 1;
      b.part(names[0], [shape.root[0] * m, shape.root[1], shape.root[2]], 'body').part(names[1], [shape.elbow[0] * m, shape.elbow[1], shape.elbow[2]], names[0]);
      for (const part of parts) b.addChain(names, part, (x) => chainCoord([shape.elbow[0]], x, 0.4), side === 1);
    }
  });

  return b.build({ height: 0.5, radius: 0.75, hover: 2.6, muzzles: [{ part: 'tongue1', at: [0, 0.1, 1.12] }] }, (p, s) => {
    const dying = smooth(s.death * 1.6);
    const t = s.time + s.seed * 35;
    const cast = strike(s.sinceAttack, s.attackPeriod, 0.3, 0.55) * s.combat * (1 - dying);
    const beat = t * (7.5 + s.move * 2.5);
    p.body.y = Math.sin(t * 1.4) * 0.045 - Math.cos(beat) * 0.012;
    p.body.rx = -0.12 + 0.2 * s.move - cast * 0.16 + Math.sin(t * 0.9) * 0.04;
    p.body.rz = bank(s.turn, 0.22) + Math.sin(t * 0.8) * 0.06;
    p.neck.rx = Math.sin(t * 1.4 + 1) * 0.07 - 0.1 * s.move + cast * 0.16;
    p.neck.ry = Math.sin(t * 0.7) * 0.22 * (1 - s.combat) + s.aim * 0.25 * s.combat;
    p.head.rx = -p.body.rx * 0.6 + Math.sin(t * 1.4 + 0.2) * 0.06 + cast * 0.1;
    p.head.ry = Math.sin(t * 0.7 - 0.7) * 0.18 * (1 - s.combat);
    p.jaw.rx = 0.12 + cast * 0.5 + Math.max(0, Math.sin(t * 1.3)) * 0.1;
    // Tongue flicks when idle, spears out on a cast
    const flick = Math.max(0, Math.sin(t * 1.3)) ** 3;
    p.tongue0.sz = 0.35 + flick * 0.5 + cast * 2.4;
    p.tongue0.rx = 0.12 + Math.sin(t * 6) * 0.1 * flick - cast * 0.1;
    p.tongue1.ry = Math.sin(t * 5) * 0.25 * (1 - cast);
    for (let i = 0; i < 4; i++) {
      const m = i % 2 ? -1 : 1;
      const phase = beat - (i >> 1) * 1.3;
      const inner = p[WINGS[i][0]];
      const outer = p[WINGS[i][1]];
      inner.rz = m * (Math.sin(phase) * 0.34 * (1 - dying) + 0.06 + dying * 0.7);
      inner.rx = Math.cos(phase) * 0.16 * (1 - dying);
      inner.ry = m * 0.12 * s.move;
      outer.rz = m * (Math.sin(phase - 0.9) * 0.3 * (1 - dying) + dying * 0.7);
    }
    for (let i = 0; i < 4; i++) {
      const joint = p[TAIL[i]];
      joint.rx = Math.sin(t * (1.8 + s.move) - i * 0.8) * 0.1 - 0.05 + 0.03 * s.move + cast * (i * 0.13 - 0.02) + dying * 0.2;
      joint.ry = Math.sin(t * (1.5 + s.move * 1.5) - i * 0.85) * 0.13 - s.turn * 0.07;
    }
    p.armL.rx = Math.sin(t * 1.6) * 0.1 - cast * 0.5; p.armR.rx = Math.sin(t * 1.6 + 1.1) * 0.1 - cast * 0.5;
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.3;
      p.body.rx += s.death * 1.1;
      p.body.rz += s.death * 2.6;
      p.body.ry = -s.death * 2;
    }
  });
}
