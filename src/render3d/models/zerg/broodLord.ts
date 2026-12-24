import {
  ball, blendAll, carve, clamp01, displace, ellipsoid, horn, limb, mirrorX, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Sdf, type Vec3,
} from '../../kit';
import { bank, chainCoord, FlyerBuilder, mixSurface, onSurface, painted, segment, SKIN } from './flyerKit';

const WING_L = ['wingL0', 'wingL1', 'wingL2'] as const;
const WING_R = ['wingR0', 'wingR1', 'wingR2'] as const;
const BROOD = ['brood0L', 'brood0R', 'brood1L', 'brood1R', 'brood2L', 'brood2R'] as const;
const TAILS = [['tailL0', 'tailL1', 'tailL2'], ['tailR0', 'tailR1', 'tailR2']] as const;
const ROOT = 0.3;
const ELBOW = 0.66;
const HAND = 1.0;
const SPAN = 1.42;
/** Overlapping shell plates across each wing. */
const PLATES = 5;

/** Duller than small-unit shell: this much gloss sparkles over a wide wing. */
const PLATE = tint(S.chitin, 0x46303c, { rough: 0.52 });
const PLATE_TEAM = tint(S.chitinTeam, 0x7a4a68, { rough: 0.5 });

const centre = (x: number): number => 0.16 - 0.1 * x - 0.34 * x * x;
const halfChord = (x: number): number => 0.6 * Math.max(0, 1 - Math.min(1, x / SPAN) ** 2.4) ** 0.6;
const wingTop = (x: number): number => 0.1 + 0.13 * Math.sin(x * 2.3) - 0.1 * Math.max(0, x - 0.8);

/** Great living carrier: a manta of layered shell with its young clinging beneath the wing plates. */
export function broodLord(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0])
    .part('head', [0, -0.04, 0.66], 'body')
    .part('mandL', [0.13, -0.1, 0.86], 'head')
    .part('mandR', [-0.13, -0.1, 0.86], 'head');
  for (const [names, m] of [[WING_L, 1], [WING_R, -1]] as const) {
    b.part(names[0], [ROOT * m, 0.1, 0.05], 'body').part(names[1], [ELBOW * m, 0.18, 0], names[0]).part(names[2], [HAND * m, 0.16, -0.12], names[1]);
  }

  // Central hull: humped back, sagging belly, glowing birth vents along the flanks
  const vents = mirrorX((x, y, z) => Math.min(
    Math.hypot((x - 0.31) * 0.8, (y - 0.02) * 1.6, z - 0.3), Math.hypot((x - 0.33) * 0.8, (y - 0.02) * 1.6, z - 0.02), Math.hypot((x - 0.29) * 0.8, (y - 0.02) * 1.6, z + 0.26)) - 0.075);
  const hull = carve(0.04, blendAll(0.14,
    ellipsoid(0, 0.06, 0.12, 0.31, 0.27, 0.6),
    ellipsoid(0, 0.02, -0.46, 0.22, 0.2, 0.46),
    ellipsoid(0, -0.1, 0.02, 0.24, 0.2, 0.52),
    mirrorX(ball(0.2, 0.1, 0.34, 0.16)),
    mirrorX(limb([0.1, 0.06, 0.1], [0.42, 0.1, 0.06], 0.17, 0.09))), vents);
  const isBack = (x: number, y: number, z: number): number => clamp01((0.23 + 0.04 * Math.cos(z * 3) - Math.abs(x)) * 18) * clamp01((y - 0.1) * 12);
  const hullSkin = displace(hull, (x, y, z) => {
    const back = isBack(x, y, z);
    return back * (0.02 + 0.075 * (1 - segment(z + 5, 4.6)) ** 1.5) + (1 - back) * noise3(x * 9, y * 9, z * 9) * 0.016;
  });
  b.addSculpt('body', sculpt(hullSkin, {
    min: [-0.56, -0.36, -0.98], max: [0.56, 0.48, 0.8], cell: 0.05, occlusion: 0.16,
    paint: (x, y, z) => {
      if (vents(x, y, z) < 0.012) return tint(S.bile, 0xff7a24, { glow: 0.9 });
      if (isBack(x, y, z) > 0.4) {
        const f = segment(z + 5, 4.6);
        if (f > 0.86) return SKIN.shellDark;
        return mixSurface(Math.abs(x) < 0.1 ? PLATE_TEAM : PLATE, SKIN.boneShell, 0.9 - f * 3.4);
      }
      return mixSurface(mixSurface(S.fleshDark, S.flesh, clamp01(0.7 - y * 5)), S.fleshPale, clamp01((-0.12 - y) * 7 + noise3(x * 7, y * 7, z * 7) * 0.6));
    },
  }));
  for (let i = 0; i < 7; i++) {
    const z = 0.52 - i * 0.215;
    const [, top] = onSurface(hullSkin, [0, 0.04, z], [0, 1, 0], -0.02);
    const h = 0.14 + Math.sin(((i + 0.7) / 7) * Math.PI) * 0.17;
    b.add('body', horn([[0, top, z], [0, top + h * 0.75, z - 0.05], [0, top + h, z - 0.24]], 0.05, 0.001, 7, 7), S.claw);
    if (i < 6) {
      const [ex, ey] = onSurface(hullSkin, [0, 0.04, z - 0.08], [0.75, 1, 0], -0.02);
      b.add('body', horn([[ex, ey, z - 0.08], [ex + 0.06, ey + 0.1, z - 0.13], [ex + 0.08, ey + 0.12, z - 0.26]], 0.032, 0.001, 5, 5), tint(S.bone, 0xb39c74), {}, true);
    }
  }

  // Wings: thick lobes under overlapping plates, scalloped at the trailing edge
  const lobe: Sdf = (x, y, z) => {
    const u = Math.max(0, x);
    const h = Math.max(0.02, halfChord(u)) * (z < centre(u) ? 1 + 0.09 * Math.cos(((u / SPAN) * PLATES - 0.5) * Math.PI * 2) : 1);
    const thick = 0.055 + 0.1 * Math.max(0, 1 - u / 1.2);
    const dz = (z - centre(u)) / h;
    const dy = (y - wingTop(u) + 0.06) / thick;
    const lens = (Math.sqrt(dz * dz + dy * dy) - 1) * thick;
    return Math.max(lens, 0.16 - x, x - SPAN + 0.02);
  };
  const plateLine = (x: number, z: number): number => segment(x / SPAN + 0.05 * Math.abs(z - centre(Math.max(0, x))) ** 1.4, PLATES);
  const wingSkin = displace(lobe, (x, y, z) => {
    const up = clamp01((y - wingTop(Math.max(0, x)) + 0.06) * 24);
    return up * 0.058 * (plateLine(x, z)) ** 1.6 + noise3(x * 9, y * 9, z * 9) * 0.008;
  });
  const wing = sculpt(wingSkin, {
    min: [0.1, -0.2, -1.1], max: [SPAN + 0.04, 0.44, 0.84], cell: 0.048, occlusion: 0.14,
    paint: (x, y, z, _nx, ny) => {
      const lead = (z - centre(x)) / Math.max(0.05, halfChord(x));
      if (ny < -0.15) return mixSurface(S.fleshDark, S.fleshPale, clamp01(0.45 + noise3(x * 6, y * 6, z * 6) * 0.9 - Math.abs(lead) * 0.4));
      const f = plateLine(x, z);
      // Hot flesh shows in the seams near the body; each plate runs from shadow to a pale rim
      if (f < 0.09) return Math.abs(lead) < 0.5 && x < 1.1 ? tint(S.bile, 0xe8501c, { glow: 0.45 }) : SKIN.shellDark;
      if (f > 0.9) return SKIN.boneShell;
      const plate = mixSurface(PLATE, PLATE_TEAM, (f - 0.18) * 3);
      return mixSurface(plate, PLATE, (Math.abs(lead + 0.05) - 0.62) * 5);
    },
  });
  const span = (x: number): number => chainCoord([ROOT, ELBOW, HAND], x, 0.3);
  const spikes = [];
  for (let i = 0; i < PLATES; i++) {
    // Heavy forward horns at each plate, hooked barbs behind
    const x = 0.34 + i * 0.245;
    const z = centre(x) + halfChord(x) - 0.03;
    const y = wingTop(x) - 0.05;
    const size = 1 - i * 0.12;
    spikes.push(painted(horn([[x, y, z - 0.03], [x + 0.07 * size, y + 0.03, z + 0.12 * size], [x + 0.2 * size, y + 0.02, z + 0.17 * size]], 0.056 * size, 0.001, 7, 7), i % 2 ? S.claw : tint(S.bone, 0xb39c74)));
    const zb = centre(x) - halfChord(x) * 0.9;
    spikes.push(painted(horn([[x, y + 0.01, zb], [x + 0.05, y + 0.02, zb - 0.1 * size], [x + 0.02, y - 0.03, zb - 0.22 * size]], 0.036 * size, 0.001, 6, 6), S.claw));
    const zt = centre(x) + halfChord(x) * 0.2;
    spikes.push(painted(horn([[x + 0.03, y + 0.09, zt], [x + 0.08, y + 0.17 * size + 0.04, zt - 0.03], [x + 0.19, y + 0.19 * size + 0.04, zt - 0.1]], 0.034 * size, 0.001, 5, 5), S.claw));
  }
  spikes.push(painted(horn([[1.3, 0.09, -0.48], [1.46, 0.07, -0.64], [1.5, 0.02, -0.92]], 0.06, 0.001, 7, 9), S.claw));
  for (const [names, mirrored] of [[WING_L, false], [WING_R, true]] as const) {
    const bones = ['body', ...names];
    b.addChain(bones, wing, span, mirrored);
    for (const spike of spikes) b.addChain(bones, spike, span, mirrored);
  }

  // The brood: six young gripping the underside, heads out past the trailing edge
  const sites: ReadonlyArray<readonly [number, number, number, string]> = [[0.43, 0.0, -0.6, 'wing_0'], [0.78, 0.05, -0.66, 'wing_1'], [1.09, 0.03, -0.76, 'wing_2']];
  const young = sculpt(displace(blendAll(0.05,
    ellipsoid(0, 0, 0, 0.1, 0.085, 0.13), ellipsoid(0, -0.01, -0.15, 0.062, 0.052, 0.08), mirrorX(limb([0.03, 0.03, -0.12], [0.075, 0.06, -0.03], 0.035, 0.015))),
  (_x, y, z) => (y > 0.01 ? 0.018 * (1 - segment(z + 1, 16)) : 0)), {
    min: [-0.15, -0.13, -0.27], max: [0.15, 0.14, 0.17], cell: 0.036,
    paint: (x, y) => (y > 0.015 ? (Math.abs(x) < 0.045 ? tint(S.bone, 0xc9a878) : tint(S.flesh, 0xa86a4a)) : S.fleshPale),
  });
  sites.forEach(([x, y, z, host], i) => {
    for (const side of [0, 1]) {
      const m = side ? -1 : 1;
      const name = BROOD[i * 2 + side];
      b.part(name, [x * m, y + 0.06, z + 0.14], host.replace('_', side ? 'R' : 'L'));
      const at: Vec3 = [x * m, y, z];
      const yaw = -0.22 * m * (i + 0.4);
      const size = 1.35 - i * 0.12;
      const place = { at, rot: [0.15, yaw, 0] as Vec3, scale: size };
      b.addSculpt(name, young, place);
      for (const e of [-1, 1]) {
        b.add(name, sphere(0.015, 6).translate(e * 0.036, 0.022, -0.205), S.eyeRed, place);
        for (const k of [0, 1, 2]) {
          const kz = 0.07 - k * 0.075;
          b.add(name, horn([[e * 0.07, 0, kz], [e * 0.17, 0.07, kz - 0.02], [e * 0.15, 0.13, kz - 0.03]], 0.02, 0.003, 4, 4), S.fleshDark, place);
        }
        b.add(name, horn([[e * 0.03, -0.02, -0.19], [e * 0.055, -0.03, -0.26], [e * 0.01, -0.02, -0.31]], 0.012, 0.001, 4, 4), S.bone, place);
      }
    }
  });

  // Head: ram-browed and low, with heavy tusks and a glowing throat
  const mouth = ellipsoid(0, -0.13, 1.08, 0.08, 0.05, 0.14);
  const skull = carve(0.03, blendAll(0.07,
    limb([0, 0.0, 0.58], [0, -0.03, 0.78], 0.2, 0.16),
    ellipsoid(0, -0.06, 0.9, 0.17, 0.125, 0.2),
    mirrorX(limb([0.08, 0.05, 0.92], [0.24, 0.09, 0.68], 0.07, 0.06)),
    limb([0, 0.05, 0.98], [0, 0.12, 0.7], 0.06, 0.07)), mouth);
  b.addSculpt('head', sculpt(displace(skull, (x, y, z) => noise3(x * 14, y * 14, z * 14) * 0.012 + (y > 0 ? 0.03 * (1 - segment(z, 8)) : 0)), {
    min: [-0.36, -0.26, 0.36], max: [0.36, 0.26, 1.16], cell: 0.042,
    paint: (x, y, z) => (mouth(x, y, z) < 0.015 ? tint(S.bile, 0xff7a24, { glow: 0.8 })
      : y > 0.02 ? (Math.abs(x) < 0.05 ? S.chitin : S.chitinTeam) : y > -0.04 ? S.chitin : S.flesh),
  }));
  b.add('head', horn([[0.2, 0.09, 0.72], [0.34, 0.17, 0.66], [0.4, 0.23, 0.46]], 0.062, 0.001, 7, 8), S.claw, {}, true);
  b.add('head', horn([[0.09, 0.1, 0.82], [0.15, 0.22, 0.74], [0.16, 0.29, 0.56]], 0.044, 0.001, 6, 7), tint(S.bone, 0xb39c74), {}, true);
  b.add('head', horn([[0, 0.08, 0.92], [0, 0.18, 0.98], [0, 0.28, 0.92]], 0.05, 0.001, 6, 7), S.claw);
  for (const [x, y, z, r] of [[0.135, 0.0, 1.01, 0.03], [0.175, -0.035, 0.96, 0.022], [0.09, 0.0, 1.06, 0.02], [0.185, 0.02, 0.93, 0.016]] as const) {
    b.add('head', sphere(r, 8), S.eye, { at: [x, y, z] }, true);
  }
  for (const [name, m] of [['mandL', 1], ['mandR', -1]] as const) {
    b.add(name, horn([[0.12 * m, -0.1, 0.84], [0.26 * m, -0.17, 1.0], [0.24 * m, -0.21, 1.2], [0.07 * m, -0.18, 1.34]], 0.062, 0.001, 8, 12), S.bone);
    b.add(name, horn([[0.12 * m, -0.07, 0.84], [0.25 * m, -0.12, 0.94], [0.275 * m, -0.16, 1.08]], 0.066, 0.03, 7, 7), S.chitin);
    b.add(name, horn([[0.07 * m, -0.16, 0.88], [0.12 * m, -0.26, 1.0], [0.05 * m, -0.29, 1.12]], 0.036, 0.001, 6, 7), S.claw);
  }

  // Twin banded tails
  TAILS.forEach((names, side) => {
    const m = side ? -1 : 1;
    b.tentacle({
      names, parent: 'body', joints: [0, 1, 2], blendParent: true,
      points: [[0.09 * m, 0.02, -0.76], [0.15 * m, 0.0, -1.0], [0.2 * m, -0.04, -1.26], [0.12 * m, 0.0, -1.5]],
      tube: {
        steps: 30, around: 9,
        radius: (t, a) => (0.115 * (1 - t) ** 0.9 + 0.004) * (1 + (a < 2 ? 0.26 : 0.08) * (1 - segment(t, 10))),
        paint: (t, a) => (t > 0.86 ? S.claw : a < 1.3 ? mixSurface(Math.floor(t * 10 + 1e-6) % 2 ? S.chitin : S.chitinTeam, SKIN.shellEdge, 0.7 - segment(t, 10) * 2) : S.flesh),
      },
    });
  });

  return b.build({ height: 0.6, radius: 1.1, hover: 2.7, muzzles: [{ part: 'brood0L', at: [0.42, -0.1, -0.5] }, { part: 'brood0R', at: [-0.42, -0.1, -0.5] }] }, (p, s) => {
    const dying = smooth(s.death * 1.4);
    const t = s.time + s.seed * 50;
    const launch = strike(s.sinceAttack, s.attackPeriod, 0.35, 0.7) * s.combat * (1 - dying);
    const beat = t * (1.55 + s.move * 0.9);
    p.body.y = -Math.cos(beat - 0.4) * 0.07 + launch * 0.06;
    p.body.rx = 0.06 * s.move + Math.cos(beat) * 0.03 - launch * 0.12;
    p.body.rz = bank(s.turn, 0.16) + Math.sin(t * 0.5) * 0.04;
    p.head.rx = -p.body.rx * 0.5 + Math.sin(beat - 0.8) * 0.06;
    p.head.ry = Math.sin(t * 0.45) * 0.14 * (1 - s.combat) + s.aim * 0.12 * s.combat;
    const gape = Math.sin(t * 1.1) * 0.06 + launch * 0.3;
    p.mandL.ry = gape; p.mandR.ry = -gape;
    // Slow manta wave rolling out to the tips
    const amount = 1 - dying;
    const w0 = Math.sin(beat) * 0.15 * amount + launch * 0.12 + dying * 0.35;
    const w1 = Math.sin(beat - 0.8) * 0.2 * amount + launch * 0.1 + dying * 0.45;
    const w2 = Math.sin(beat - 1.6) * 0.27 * amount - 0.03 + dying * 0.5;
    p.wingL0.rz = w0; p.wingR0.rz = -w0;
    p.wingL1.rz = w1; p.wingR1.rz = -w1;
    p.wingL2.rz = w2; p.wingR2.rz = -w2;
    const twist = Math.cos(beat) * 0.07 * amount;
    p.wingL0.rx = twist; p.wingR0.rx = twist;
    // Young squirm; the one just thrown grows back
    const grown = s.combat > 0.5 ? smooth(Math.min(1, s.sinceAttack / Math.max(0.3, s.attackPeriod * 0.8))) : 1;
    for (let i = 0; i < 6; i++) {
      const q = p[BROOD[i]];
      q.ry = Math.sin(t * 3.1 + i * 2.1) * 0.12;
      q.rx = Math.sin(t * 2.3 + i * 1.3) * 0.1 - launch * 0.25;
      q.y = -launch * 0.05;
      if (i < 2) q.sx = q.sy = q.sz = 0.15 + 0.85 * grown;
    }
    for (let k = 0; k < 2; k++) {
      for (let j = 0; j < 3; j++) {
        const joint = p[TAILS[k][j]];
        joint.rx = Math.sin(beat - 1.2 - j * 0.7) * 0.13;
        joint.ry = Math.sin(t * 1.1 - j * 0.8 + k * 0.7) * 0.13 - s.turn * 0.07;
      }
    }
    if (s.death > 0) {
      p.body.y -= s.death * s.death * 2.2;
      p.body.rx += s.death * 0.45;
      p.body.rz += s.death * 0.9;
      p.body.ry = s.death * 0.7;
    }
  });
}
