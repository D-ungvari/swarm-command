import {
  blendAll, clamp01, Detail, displace, ellipsoid, horn, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type Sdf, type Surface, type Vec3,
} from '../../kit';
import { FlyerBuilder, mixSurface, onSurface, segment, SKIN, tube, vessels } from './flyerKit';

/** Skin of anything that is growing: dark veins over a lit, wet sac. */
export const SAC = {
  vein: { color: 0x4a1a22, metal: 0, rough: 0.38, detail: Detail.None },
  skin: { color: 0x9c4a34, metal: 0, rough: 0.28, glow: 0.05, detail: Detail.None },
  lit: { color: 0xe88a38, metal: 0, rough: 0.24, glow: 0.4, detail: Detail.None },
  core: { color: 0xff8c2c, metal: 0, rough: 0.26, glow: 0.4, detail: Detail.None },
} satisfies Record<string, Surface>;

export function veins(x: number, y: number, z: number, scale: number): number {
  const a = clamp01(1 - Math.abs(noise3(x * scale + 7, y * scale * 0.8, z * scale)) * 7);
  const b = clamp01(1 - Math.abs(noise3(x * scale * 1.9, y * scale * 1.6 + 3, z * scale * 1.9)) * 7);
  return Math.max(a, b * 0.6);
}

export const sacPaint = (scale: number, low: number, high: number) => (x: number, y: number, z: number): Surface => {
  const light = clamp01((high - y) / (high - low)) * 0.75 + noise3(x * scale * 0.7, y * scale * 0.7, z * scale * 0.7) * 0.45 + 0.15;
  return mixSurface(mixSurface(SAC.skin, SAC.lit, light), SAC.vein, veins(x, y, z, scale) * 0.45);
};

/** Hotter twin of a sac just under its skin; scaling it up lets glowing patches break through. */
export function hotCore(b: ModelBuilder, sac: Sdf, sink: number, scale: number, low: number, high: number, reach: number, cell: number): void {
  b.addSculpt('core', sculpt(displace(sac, (x, y, z) => noise3(x * scale + 9, y * scale, z * scale + 4) * sink * 1.3 - sink), {
    min: [-reach, low - 0.04, -reach], max: [reach, high + 0.04, reach], cell, occlusion: 0,
    paint: (x, y, z) => mixSurface(SAC.lit, SAC.core, 0.4 + noise3(x * scale + 9, y * scale, z * scale + 4) * 1.6),
  }));
}

/** Heartbeat with a double thump, 0..1. */
export function heart(t: number): number {
  const f = t - Math.floor(t);
  return Math.exp(-(((f - 0.15) / 0.07) ** 2)) + 0.6 * Math.exp(-(((f - 0.38) / 0.08) ** 2));
}

const GRUB = ['seg0', 'seg1', 'seg2', 'seg3'] as const;

export function larva(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0.055, 0]);
  // Head end first so the front leads the wriggle
  b.tentacle({
    names: GRUB, parent: 'body', joints: [0, 1, 2, 3],
    points: [[0, 0.06, 0.16], [0, 0.062, 0.07], [0, 0.066, -0.02], [0, 0.056, -0.11], [0, 0.035, -0.19]],
    tube: {
      steps: 35, around: 12, wide: 1.18,
      radius: (t, a) => (0.034 + 0.034 * Math.sin(Math.min(1, t * 1.1 + 0.12) * Math.PI) ** 0.7) * (0.82 + 0.3 * Math.sin(segment(t, 7) * Math.PI) ** 0.6) * (a > 2.3 ? 0.8 : 1),
      paint: (t, a) => {
        const f = segment(t, 7);
        if (a < 0.8) return f < 0.2 ? SKIN.shellDark : f > 0.7 ? SKIN.teamEdge : S.chitinTeam;
        return a < 1.3 ? (f < 0.25 ? tint(S.bile, 0xff7a2a, { glow: 0.5 }) : S.flesh) : S.fleshPale;
      },
    },
  });
  b.add('seg0', horn([[0, 0.066, 0.13], [0, 0.066, 0.18], [0, 0.052, 0.215]], 0.045, 0.014, 9, 6), S.chitin);
  b.add('seg0', sphere(0.0085, 6), S.eye, { at: [0.027, 0.075, 0.19] }, true);
  b.add('seg0', horn([[0.018, 0.05, 0.2], [0.042, 0.04, 0.235], [0.01, 0.034, 0.262]], 0.0095, 0.001, 5, 5), S.bone, {}, true);
  for (let i = 0; i < 4; i++) {
    const z = 0.12 - i * 0.075;
    const w = 0.055 + (i === 1 || i === 2 ? 0.014 : 0);
    b.add(GRUB[i], horn([[w, 0.05, z], [w + 0.034, 0.05, z - 0.004], [w + 0.045, 0.004, z + 0.012]], 0.011, 0.001, 5, 5), S.claw, {}, true);
    b.add(GRUB[i], horn([[0, 0.11 - i * 0.004, z - 0.02], [0, 0.138 - i * 0.005, z - 0.035], [0, 0.146 - i * 0.006, z - 0.062]], 0.011, 0.001, 4, 3), S.claw);
  }
  b.add('seg3', horn([[0.012, 0.04, -0.17], [0.03, 0.05, -0.22], [0.02, 0.08, -0.25]], 0.012, 0.001, 5, 4), S.claw, {}, true);
  return b.build({ height: 0.15, radius: 0.18 }, (p, s) => {
    const t = s.time * (2.6 + s.move * 3) + s.seed * 30;
    // Contraction runs back along the grub while the head casts about
    p.body.z = Math.sin(t) * 0.012;
    p.body.ry = Math.sin(t * 0.23) * 0.35;
    for (let i = 0; i < 4; i++) {
      const q = p[GRUB[i]];
      const wave = Math.sin(t - i * 1.25);
      q.ry = Math.sin(t * 0.7 - i * 1.1) * (i === 0 ? 0.32 : 0.2);
      q.sz = 1 + wave * 0.09;
      q.sx = q.sy = 1 - wave * 0.045;
      q.y = Math.max(0, wave) * 0.008;
    }
    p.seg0.rx = -0.1 + Math.sin(t * 0.6) * 0.16;
    if (s.death > 0) { p.body.rz = 2.8 * smooth(s.death * 2); p.body.y = 0.02; }
  });
}

/** Ring of claws rising from the ground and closing on a growing thing. */
function cradle(b: FlyerBuilder, part: string, count: number, foot: number, belly: number, height: number, tip: number, thick: number, phase = 0): void {
  for (let i = 0; i < count; i++) {
    const a = ((i + phase) / count) * Math.PI * 2;
    const size = 0.86 + 0.24 * noise3(i * 3.7, 1.5, count);
    const at = (r: number, y: number, twist: number): Vec3 => [Math.sin(a + twist) * r, y, Math.cos(a + twist) * r];
    b.add(part, horn([at(foot, -0.01, -0.1), at(belly * 1.07, height * 0.3, 0), at(belly * 1.04, height * 0.68 * size, 0.08), at(tip, height * size, 0.16)], thick, 0.002, 6, 9, thick * 0.12), i % 2 ? S.chitinTeam : S.chitin);
    b.add(part, horn([at(foot * 0.8, 0.02, -0.1), at(foot * 1.18, 0.025, -0.12), at(foot * 1.45, 0.0, -0.2)], thick * 0.9, 0.003, 5, 4), S.fleshDark);
    b.add(part, horn([at(belly * 1.09, height * 0.36, 0), at(belly * 1.32, height * 0.46, 0), at(belly * 1.38, height * 0.62, 0)], thick * 0.55, 0.001, 4, 3), S.claw);
  }
}

export function egg(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('sac', [0, 0.05, 0], 'base').part('core', [0, 0.26, 0], 'sac').part('claws', [0, 0, 0], 'base');
  const shape = blendAll(0.05, ellipsoid(0, 0.25, 0, 0.195, 0.24, 0.195), ellipsoid(0, 0.4, 0, 0.12, 0.13, 0.12));
  b.addSculpt('sac', sculpt(displace(shape, (x, y, z) => veins(x, y, z, 9) * 0.011 + noise3(x * 8, y * 8, z * 8) * 0.006), {
    min: [-0.24, -0.02, -0.24], max: [0.24, 0.57, 0.24], cell: 0.037, occlusion: 0, paint: sacPaint(9, 0.05, 0.5),
  }));
  hotCore(b, shape, 0.022, 9, 0, 0.53, 0.23, 0.042);
  vessels(b, 'sac', shape, [0, 0, 0], 0.05, 0.5, 6, 0.0125, SAC.vein);
  b.add('sac', horn([[0, 0.5, 0], [0.01, 0.545, 0.01], [0.0, 0.565, 0.03]], 0.055, 0.02, 7, 4), S.flesh);
  const pad = displace(ellipsoid(0, 0.0, 0, 0.27, 0.075, 0.27), (x, _y, z) => 0.02 * Math.cos(Math.atan2(x, z) * 6) + noise3(x * 12, 0, z * 12) * 0.015);
  b.addSculpt('base', sculpt(pad, { min: [-0.33, -0.02, -0.33], max: [0.33, 0.11, 0.33], cell: 0.036, paint: (_x, y) => (y > 0.045 ? S.flesh : S.fleshDark) }));
  cradle(b, 'claws', 6, 0.24, 0.215, 0.47, 0.13, 0.036);
  return b.build({ height: 0.58, radius: 0.32 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const ripe = smooth((s.busy - 0.75) * 4);
    const thump = heart(t * (0.75 + s.busy * 0.5));
    const shake = ripe * Math.sin(t * 31) * (0.4 + 0.6 * Math.max(0, Math.sin(t * 4.3)));
    const size = 0.88 + s.busy * 0.14 + thump * (0.018 + ripe * 0.03);
    p.sac.sx = p.sac.sz = size;
    p.sac.sy = size + thump * 0.02 + Math.sin(t * 1.1) * 0.01;
    p.sac.rz = shake * 0.05;
    p.sac.rx = Math.cos(t * 27) * 0.03 * ripe;
    p.core.sx = p.core.sy = p.core.sz = 0.98 + s.busy * 0.11 + thump * 0.03;
    p.claws.sx = p.claws.sz = 0.97 + s.busy * 0.05 + thump * 0.012 + ripe * 0.03;
    if (s.death > 0) {
      const k = smooth(s.death * 2);
      p.sac.sy = 1 - 0.85 * k; p.sac.sx = p.sac.sz = 1 + 0.35 * k;
      p.claws.sx = p.claws.sz = 1 + 0.35 * k; p.claws.sy = 1 - 0.4 * k;
      p.core.sx = p.core.sy = p.core.sz = 0.5 * (1 - k);
    }
  });
}

/** Leathery pod: shell bands wound round a hot sac. Shared by the ground and hanging cocoons. */
function pod(b: FlyerBuilder, sac: Sdf, axis: Vec3, low: number, high: number, reach: number): void {
  b.addSculpt('sac', sculpt(displace(sac, (x, y, z) => veins(x, y, z, 6) * 0.018 + noise3(x * 6, y * 6, z * 6) * 0.012), {
    min: [-reach, low - 0.04, -reach], max: [reach, high + 0.04, reach], cell: 0.056, occlusion: 0, paint: sacPaint(6, low, high),
  }));
  vessels(b, 'sac', sac, axis, low + (high - low) * 0.1, high * 0.9, 7, reach * 0.045, SAC.vein);
  // Bands wind up the pod, always touching it
  for (let i = 0; i < 5; i++) {
    const path: Vec3[] = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const angle = i * 1.257 + u * 2.1;
      const y = low + (high - low) * (0.06 + u * 0.88);
      path.push(onSurface(sac, [axis[0], y, axis[2]], [Math.sin(angle), 0, Math.cos(angle)], 0.004));
    }
    b.add('bands', horn(path, 0.04, 0.02, 6, 20, 0.022), i % 2 ? S.chitinTeam : S.chitin);
    for (const k of [2, 4, 6]) {
      const [x, y, z] = path[k];
      const l = Math.hypot(x, z) || 1;
      b.add('bands', horn([[x, y, z], [x + (x / l) * 0.09, y + 0.05, z + (z / l) * 0.09], [x + (x / l) * 0.11, y + 0.14, z + (z / l) * 0.11]], 0.028, 0.001, 5, 4), k === 4 ? tint(S.bone, 0xb39c74) : S.claw);
    }
  }
}

export function cocoon(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('sac', [0, 0.06, 0], 'base').part('bands', [0, 0.06, 0], 'base').part('core', [0, 0.36, 0], 'sac');
  const sac = blendAll(0.08, ellipsoid(0, 0.33, 0, 0.31, 0.31, 0.34), ellipsoid(0.02, 0.58, -0.03, 0.18, 0.21, 0.19), ellipsoid(0, 0.24, 0.12, 0.25, 0.2, 0.24));
  pod(b, sac, [0, 0, 0], 0.03, 0.78, 0.42);
  hotCore(b, sac, 0.034, 6, 0.0, 0.8, 0.42, 0.062);
  const pad = displace(ellipsoid(0, 0, 0, 0.42, 0.1, 0.42), (x, _y, z) => 0.035 * Math.cos(Math.atan2(x, z) * 7) + noise3(x * 9, 0, z * 9) * 0.02);
  b.addSculpt('base', sculpt(pad, { min: [-0.52, -0.02, -0.52], max: [0.52, 0.15, 0.52], cell: 0.054, paint: (_x, y) => (y > 0.05 ? S.flesh : S.fleshDark) }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const at = (r: number, y: number, twist: number): Vec3 => [Math.sin(a + twist) * r, y, Math.cos(a + twist) * r];
    b.add('base', horn([at(0.27, 0.16, 0), at(0.4, 0.09, 0.05), at(0.52, 0.03, 0.18), at(0.62, -0.005, 0.12)], 0.05, 0.004, 6, 8), i % 2 ? S.flesh : S.chitin);
  }
  b.add('sac', horn([[0.02, 0.74, -0.03], [0.03, 0.83, -0.04], [0.0, 0.88, 0.0]], 0.08, 0.012, 7, 5), S.fleshDark);
  return b.build({ height: 0.88, radius: 0.5 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const ripe = smooth((s.busy - 0.75) * 4);
    const thump = heart(t * (0.7 + ripe * 0.6));
    const size = 0.98 + thump * (0.03 + ripe * 0.03) + s.busy * 0.03;
    p.sac.sx = p.sac.sz = size; p.sac.sy = 0.99 + thump * 0.02;
    p.sac.rz = Math.sin(t * 29) * 0.03 * ripe + Math.sin(t * 0.9) * 0.012;
    p.bands.sx = p.bands.sz = 1 + thump * 0.018 + s.busy * 0.03;
    p.bands.rz = p.sac.rz;
    p.core.sx = p.core.sy = p.core.sz = 1.0 + thump * 0.04 + s.busy * 0.075;
    if (s.death > 0) {
      const k = smooth(s.death * 2);
      p.sac.sy = 1 - 0.8 * k; p.bands.sy = 1 - 0.7 * k; p.bands.sx = p.bands.sz = 1 + 0.25 * k;
    }
  });
}

const CORDS = [['cord0a', 'cord0b'], ['cord1a', 'cord1b'], ['cord2a', 'cord2b'], ['cord3a', 'cord3b']] as const;

export function airCocoon(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('sac', [0, 0, 0], 'base').part('bands', [0, 0, 0], 'base').part('core', [0, 0, 0], 'sac');
  const sac = blendAll(0.1, ellipsoid(0, 0.04, 0, 0.46, 0.4, 0.5), ellipsoid(0, -0.34, 0, 0.23, 0.26, 0.24), ellipsoid(0, 0.36, -0.02, 0.24, 0.2, 0.26));
  pod(b, sac, [0, 0, 0], -0.58, 0.54, 0.58);
  hotCore(b, sac, 0.045, 5, -0.62, 0.58, 0.58, 0.08);
  // Four gas bladders keep it aloft; cords trail beneath
  for (const [x, z] of [[0.36, 0.3], [-0.36, 0.3], [0.36, -0.32], [-0.36, -0.32]] as const) {
    b.addSculpt('sac', tube([[x * 0.6, 0.22, z * 0.6], [x * 0.95, 0.34, z * 0.95], [x * 1.05, 0.54, z * 1.05]], {
      steps: 14, around: 12,
      radius: (t, a) => (0.06 + 0.085 * Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.8 - t * 0.03) * (1 + 0.05 * Math.cos(a * 4)),
      paint: (t, a) => mixSurface(SAC.vein, mixSurface(SAC.skin, SAC.lit, Math.sin(t * Math.PI) - 0.45), Math.sin(t * Math.PI) * 1.5 - 0.25 * (1 + Math.cos(a * 4))),
    }));
    b.add('sac', horn([[x * 1.03, 0.52, z * 1.03], [x * 1.08, 0.62, z * 1.08], [x * 0.95, 0.72, z * 1.0]], 0.04, 0.001, 5, 5), S.claw);
  }
  CORDS.forEach((names, i) => {
    const a = i * 1.571 + 0.6;
    const at = (r: number, y: number, twist: number): Vec3 => [Math.sin(a + twist) * r, y, Math.cos(a + twist) * r];
    b.tentacle({
      names, parent: 'base', joints: [0, 1], points: [at(0.12, -0.5, 0), at(0.17, -0.7, 0.2), at(0.12, -0.88, 0.6), at(0.17, -1.04 + (i % 2) * 0.12, 0.9)],
      tube: { steps: 14, around: 6, radius: (t) => (0.055 * (1 - t) + 0.007) * (1 + 0.2 * (1 - segment(t, 7))), paint: (t) => mixSurface(S.flesh, S.chitin, t * 1.5) },
    });
  });
  return b.build({ height: 0.72, radius: 0.6, hover: 2.6 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const ripe = smooth((s.busy - 0.75) * 4);
    const thump = heart(t * (0.65 + ripe * 0.6));
    p.base.y = Math.sin(t * 0.9) * 0.06;
    p.base.rz = Math.sin(t * 0.7) * 0.05 + Math.sin(t * 27) * 0.025 * ripe;
    p.base.rx = Math.cos(t * 0.6) * 0.04;
    p.sac.sx = p.sac.sz = 0.98 + thump * 0.04 + s.busy * 0.03; p.sac.sy = 0.99 + thump * 0.02;
    p.bands.sx = p.bands.sz = 1 + thump * 0.022 + s.busy * 0.03;
    p.core.sx = p.core.sy = p.core.sz = 0.985 + thump * 0.022 + s.busy * 0.015;
    for (let i = 0; i < 4; i++) {
      const [a, c] = CORDS[i];
      p[a].rx = Math.sin(t * 1.2 + i * 1.7) * 0.15; p[a].rz = Math.cos(t * 1.0 + i * 2.1) * 0.14;
      p[c].rx = Math.sin(t * 1.2 + i * 1.7 - 0.9) * 0.28;
    }
    if (s.death > 0) {
      p.base.y -= s.death * s.death * 2; p.base.rz += s.death * 0.8;
      p.sac.sx = p.sac.sz = 1 - 0.4 * smooth(s.death);
    }
  });
}

