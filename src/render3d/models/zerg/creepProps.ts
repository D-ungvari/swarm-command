import {
  blendAll, clamp01, displace, ellipsoid, horn, ModelBuilder, noise3, S, sculpt, sphere, tint,
  type Model, type Sdf, type Vec3,
} from '../../kit';
import { FlyerBuilder, mixSurface, vessels } from './flyerKit';
import { heart, hotCore, SAC, veins } from './hatchlings';

const polar = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** Pulsing mound that a structure grows out of: ribs clasped over hot flesh, 3 x 3 tiles. */
export function buildCocoon(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('mound', [0, 0, 0], 'base').part('core', [0, 0.2, 0], 'mound').part('ribs', [0, 0, 0], 'base').part('maw', [0, 0.7, 0], 'mound');
  const RIBS = 9;
  const lobes: Sdf[] = [ellipsoid(0, 0.12, 0, 1.0, 0.62, 1.0)];
  for (let i = 0; i < RIBS; i++) {
    const a = ((i + 0.5) / RIBS) * Math.PI * 2;
    const [x, , z] = polar(a, 0.72, 0);
    lobes.push(ellipsoid(x, 0.14, z, 0.4, 0.3 + (i % 3) * 0.05, 0.4));
  }
  const mound = blendAll(0.12, ...lobes);
  b.addSculpt('mound', sculpt(displace(mound, (x, y, z) => veins(x, y, z, 3.2) * 0.035 + noise3(x * 4, y * 4, z * 4) * 0.03 - 0.12 * Math.max(0, 1 - Math.hypot(x, z) * 4)), {
    min: [-1.24, -0.04, -1.24], max: [1.24, 0.88, 1.24], cell: 0.083, occlusion: 0.2,
    paint: (x, y, z) => {
      const r = Math.hypot(x, z);
      const lit = clamp01(0.95 - Math.abs(r - 0.78) * 1.7 + noise3(x * 3, y * 3, z * 3) * 0.6);
      return mixSurface(mixSurface(tint(SAC.skin, 0x86402f), tint(SAC.lit, 0xe0762e, { glow: 0.3 }), lit), SAC.vein, veins(x, y, z, 3.2) + (y < 0.06 ? 0.7 : 0));
    },
  }));
  // Skirt of wet flesh gripping the ground
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.1;
    const reach = 1.26 + 0.12 * noise3(i * 2.3, 4, 1);
    b.add('base', horn([polar(a, 0.98, 0.16), polar(a + 0.04, 1.14, 0.09), polar(a + 0.1, reach, 0.01)], 0.11, 0.008, 6, 5), i % 3 ? S.fleshDark : S.flesh);
  }
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * Math.PI * 2;
    const tall = 0.8 + 0.14 * noise3(i * 5.1, 2, 7);
    const path = [polar(a - 0.08, 1.32, -0.02), polar(a - 0.03, 1.2, 0.32), polar(a + 0.02, 0.86, 0.66), polar(a + 0.1, 0.46, tall), polar(a + 0.22, 0.2, tall + 0.08)];
    b.add('ribs', horn(path, 0.1, 0.004, 8, 16, 0.025), i % 3 === 0 ? tint(S.bone, 0xb8a27c) : S.chitinTeam);
    b.add('ribs', horn(path.slice(0, 3).map(([x, y, z]) => [x * 1.04, y + 0.03, z * 1.04] as Vec3), 0.085, 0.05, 6, 8, 0.02), S.chitin);
    for (const [r, y] of [[1.22, 0.34], [0.95, 0.62], [0.66, 0.76]] as const) {
      b.add('ribs', horn([polar(a, r, y - 0.02), polar(a, r + 0.1, y + 0.12), polar(a - 0.03, r + 0.08, y + 0.26)], 0.045, 0.001, 5, 4), S.claw);
    }
  }
  hotCore(b, mound, 0.06, 3, 0, 0.84, 1.24, 0.115);
  b.add('maw', horn([[0, 0.5, 0], [0, 0.68, 0], [0, 0.78, 0]], 0.26, 0.12, 12, 5), S.fleshDark);
  b.add('maw', sphere(0.11, 10), SAC.core, { at: [0, 0.76, 0], scale: [1, 0.6, 1] });
  return b.build({ height: 0.95, radius: 1.4 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const thump = heart(t * 0.6);
    p.mound.sy = 1 + thump * 0.045 + Math.sin(t * 1.3) * 0.015;
    p.mound.sx = p.mound.sz = 1 + thump * 0.012;
    p.core.sx = p.core.sz = 1.0 + thump * 0.022; p.core.sy = 1.02 + thump * 0.05;
    p.ribs.sx = p.ribs.sz = 1 - thump * 0.012; p.ribs.sy = 1 + thump * 0.02;
    p.maw.sx = p.maw.sz = 1 + thump * 0.22; p.maw.sy = 1 - thump * 0.1;
    if (s.death > 0) { p.mound.sy = 1 - s.death * 0.85; p.ribs.sy = 1 - s.death * 0.75; p.ribs.sx = p.ribs.sz = 1 + s.death * 0.12; }
  });
}

const THORNS = ['thorn0', 'thorn1', 'thorn2'] as const;

export function creepTumor(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('bulb', [0, 0.1, 0], 'base');
  for (let i = 0; i < 3; i++) b.part(THORNS[i], [0, 0.08, 0], 'base');
  const mound = blendAll(0.09, ellipsoid(0, 0.02, 0, 0.3, 0.15, 0.3), ellipsoid(0, 0.1, 0, 0.2, 0.15, 0.2));
  b.addSculpt('base', sculpt(displace(mound, (x, y, z) => 0.03 * Math.cos(Math.atan2(x, z) * 5) + noise3(x * 11, y * 11, z * 11) * 0.02), {
    min: [-0.4, -0.02, -0.4], max: [0.4, 0.31, 0.4], cell: 0.058,
    paint: (_x, y) => (y > 0.17 ? S.chitinTeam : y > 0.09 ? S.chitin : S.fleshDark),
  }));
  const bulb = blendAll(0.06, ellipsoid(0, 0.27, 0, 0.155, 0.13, 0.155), ellipsoid(0.01, 0.37, 0.0, 0.085, 0.12, 0.085));
  vessels(b, 'bulb', bulb, [0, 0, 0], 0.16, 0.46, 5, 0.013, SAC.vein);
  b.addSculpt('bulb', sculpt(displace(bulb, (x, y, z) => veins(x, y, z, 11) * 0.012), {
    min: [-0.18, 0.11, -0.18], max: [0.18, 0.5, 0.18], cell: 0.039, occlusion: 0,
    paint: (x, y, z) => mixSurface(mixSurface(tint(S.biolume, 0xa848d8, { glow: 0.8 }), tint(S.biolume, 0x5a2478, { glow: 0.2 }), noise3(x * 9, y * 9, z * 9) * 0.6 + (y - 0.25) * 2), SAC.vein, veins(x, y, z, 11)),
  }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const tall = 0.42 + 0.13 * noise3(i * 4.3, 1, 3);
    b.add(THORNS[i % 3], horn([polar(a, 0.2, 0.08), polar(a + 0.05, 0.29, 0.24), polar(a + 0.12, 0.25, tall)], 0.045, 0.001, 6, 7), i % 3 === 1 ? tint(S.bone, 0xb39c74) : i % 3 ? S.chitinTeam : S.claw);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const reach = 0.44 + 0.05 * noise3(i * 3.1, 6, 2);
    b.add('base', horn([polar(a, 0.2, 0.09), polar(a + 0.12, 0.34, 0.055), polar(a + 0.02, reach, 0.004)], 0.05, 0.005, 5, 6), i % 2 ? S.flesh : S.fleshDark);
  }
  return b.build({ height: 0.5, radius: 0.45 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const thump = heart(t * 0.55);
    p.bulb.sx = p.bulb.sz = 0.96 + thump * 0.09;
    p.bulb.sy = 0.97 + thump * 0.11 + Math.sin(t * 1.7) * 0.015;
    for (let i = 0; i < 3; i++) {
      const q = p[THORNS[i]];
      q.sx = q.sz = 1 + thump * 0.05 + Math.sin(t * 1.1 + i * 2.1) * 0.035;
      q.ry = Math.sin(t * 0.8 + i * 2.1) * 0.06;
    }
    if (s.death > 0) { p.bulb.sy = p.bulb.sx = p.bulb.sz = 1 - s.death * 0.9; for (const q of THORNS) { p[q].sx = p[q].sz = 1 + s.death * 0.5; p[q].sy = 1 - s.death * 0.6; } }
  });
}

/** Low blister that breathes on open creep. */
export function creepPod(): Model {
  const b = new ModelBuilder();
  b.part('base', [0, 0, 0]).part('blister', [0, 0, 0], 'base');
  const lathed = (r: number, h: number): Sdf => ellipsoid(0, 0, 0, r, h, r);
  b.addSculpt('blister', sculpt(displace(lathed(0.1, 0.13), (x, _y, z) => 0.008 * Math.cos(Math.atan2(x, z) * 5)), {
    min: [-0.13, -0.02, -0.13], max: [0.13, 0.16, 0.13], cell: 0.045, occlusion: 0,
    paint: (_x, y) => mixSurface(tint(S.fleshDark, 0x4e2238), tint(S.biolume, 0x9a4aa8, { glow: 0.35 }), (y - 0.05) * 11),
  }));
  for (const [x, z, r] of [[0.105, 0.04, 0.05], [-0.075, 0.085, 0.045], [-0.03, -0.11, 0.055]] as const) {
    b.add('blister', sphere(r, 6), tint(S.flesh, 0x5c2a44, { rough: 0.32 }), { at: [x, 0.012, z], scale: [1, 1.1, 1] });
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.5;
    b.add('base', horn([polar(a, 0.08, 0.02), polar(a + 0.1, 0.14, 0.1), polar(a + 0.3, 0.11, 0.18)], 0.02, 0.001, 4, 3), i % 2 ? S.claw : S.chitin);
  }
  return b.build({ height: 0.18, radius: 0.18 }, (p, s) => {
    const t = s.time * 1.2 + s.seed * 30;
    p.blister.sy = 1 + Math.sin(t) * 0.09;
    p.blister.sx = p.blister.sz = 1 - Math.sin(t) * 0.03;
  });
}

const SWAY = ['sway0', 'sway1', 'sway2'] as const;

/** Curling feelers that stand out of the creep and stir. */
export function creepTendril(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]);
  [[0.02, 0.03, 0.38, 0.4], [-0.09, -0.04, 0.25, 2.6], [0.08, -0.08, 0.2, 4.6]].forEach(([x, z, h, a], i) => {
    const lean = (r: number, y: number, twist: number): Vec3 => [x + Math.sin(a + twist) * r, y, z + Math.cos(a + twist) * r];
    b.tentacle({
      names: [SWAY[i]], parent: 'base', joints: [0], points: [[x, -0.02, z], lean(0.03, h * 0.45, 0), lean(0.1, h * 0.9, 0.3), lean(0.17, h, 0.6), lean(0.2, h * 0.84, 0.9)],
      tube: {
        steps: 11, around: 5,
        radius: (t) => 0.034 * (h / 0.38) ** 0.5 * (1 - t) ** 0.7 + 0.005 + 0.016 * Math.exp(-(((t - 0.86) / 0.07) ** 2)) - 0.004 * t,
        paint: (t) => (t > 0.9 ? tint(S.biolume, 0xa850c0, { glow: 0.6 }) : mixSurface(tint(S.fleshDark, 0x4a2036), tint(S.flesh, 0x8a4058), t * 1.3)),
      },
    });
  });
  b.add('base', sphere(0.075, 7), tint(S.fleshDark, 0x4e2238), { scale: [1.5, 0.45, 1.4] });
  return b.build({ height: 0.38, radius: 0.18 }, (p, s) => {
    const t = s.time + s.seed * 30;
    for (let i = 0; i < 3; i++) {
      p[SWAY[i]].rx = Math.sin(t * 0.9 + i * 2) * 0.13;
      p[SWAY[i]].rz = Math.cos(t * 0.7 + i * 1.4) * 0.12;
    }
  });
}
