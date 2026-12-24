import { blendAll, carve, ellipsoid, limb, ModelBuilder, noise3, S, sculpt, sheet, sphere, TAU, tint, type Model, type Vec3 } from '../../../kit';
import {
  addRoots, along, beat, breath, collapse, glowPair, growBody, grown, limbPaint, mix, muscle, polar, pool, relief, revolve, sac, scale, shell,
  shellAlong, spikePaint, squarish, step, tusk, Z,
} from './shared';

/** Bristling burrow: fans of bone needles over a hooded, slit-eyed doorway. */
export function hydraliskDen(): Model {
  const b = new ModelBuilder();
  const venom = glowPair(0x0c5c58, 0x3cf0d0, 0.95);
  b.part('root').part('hood', [0, 0.45, 0.1], 'root').part('fan0', [0, 0.4, -0.9], 'root').part('fan1', [0, 0.5, -0.5], 'root').part('fan2', [0, 0.6, -0.1], 'root')
    .part('flankL', [0.95, 0.2, 0.2], 'root').part('flankR', [-0.95, 0.2, 0.2], 'root').part('core', [0, 0.2, 0.6], 'root').part('sacs', [0, 0.1, 0], 'root');
  const body = blendAll(0.28, ellipsoid(0, 0.1, -0.05, 1.2, 0.46, 1.2), ellipsoid(0, 0.4, -0.42, 0.72, 0.5, 0.66), ellipsoid(0, 0.56, 0.22, 0.46, 0.42, 0.52),
    limb([0.6, 0.1, 0.2], [0.72, 0.12, 1.16], 0.28, 0.2), limb([-0.6, 0.1, 0.2], [-0.72, 0.12, 1.16], 0.28, 0.2));
  const mouth = blendAll(0.12, ellipsoid(0, 0.24, 0.8, 0.27, 0.42, 0.56), ellipsoid(0, 0.1, 1.15, 0.4, 0.2, 0.42));
  b.addSculpt('root', sculpt(relief(carve(0.1, body, mouth), 0.2, (x, y, z) => (muscle(Math.atan2(x, z) + y * 0.6, 15) - 0.5) * 0.07 + noise3(x * 5, y * 5, z * 5) * 0.03), {
    min: [-1.42, -0.04, -1.42], max: [1.42, 1.08, 1.42], cell: 0.063,
    paint: (x, y, z, _nx, ny) => {
      const n = noise3(x * 5, y * 5, z * 5);
      const d = mouth(x, y, z);
      if (d < 0.09 && z > 0.2) return mix(Z.gut, venom.deep, step(0.1, 0.01, d + n * 0.03));
      const m = muscle(Math.atan2(x, z) + y * 0.6, 15);
      return mix(mix(Z.gutDark, mix(S.flesh, S.chitin, step(0.5, 0.8, y + n * 0.1) * step(0, 0.5, ny)), step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.2, 0, y));
    },
  }));
  addRoots(b, 'root', 13, 1.05, 1.42, 0.08, 15, 0.38, 0.3);
  b.addSculpt('core', pool([0, 0.09, 1.0], 0.3, venom, 5, 16, 0, 8));
  b.addSculpt('core', sac([0, 0.3, 0.52], 0.2, venom, 4, 1.35, 13));

  // Three fans of needles, tallest at the back, all raked backward
  const FANS = [[-0.98, 0.42, 1.0, 9, 1.32], [-0.55, 0.72, 0.86, 7, 1.12], [-0.12, 0.84, 0.6, 5, 0.88]] as const;
  FANS.forEach(([z, y, length, count, spread], f) => {
    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1;
      const a = u * spread;
      const l = length * (1 - Math.abs(u) * 0.28) * (i % 2 ? 0.8 : 1);
      const root: Vec3 = [Math.sin(a) * 0.5, y - 0.12 + Math.cos(a) * 0.12 - Math.abs(u) * 0.24, z];
      const at = (d: number, back: number): Vec3 => [root[0] + Math.sin(a) * d, root[1] + Math.cos(a) * d, z - back];
      b.addSculpt(`fan${f}`, tusk([root, at(l * 0.4, l * 0.1), at(l * 0.8, l * 0.34), at(l, l * 0.55)], [0.075, 0.055, 0.032, 0.002],
        { segments: 6, steps: 9, rings: 4, ringDepth: 0.12, paint: spikePaint(Z.boneDark, Z.boneTip, 0.05) }));
      if (i % 2 === 0) b.addSculpt(`fan${f}`, shellAlong([root, at(l * 0.4, l * 0.1), at(l * 0.8, l * 0.34)], 0, 0.62, [0.05, 0.07, 0.04], [0.1, 0.13, 0.01],
        { arch: 1.2, up: [0, 0, 1], steps: 5, across: 5, rings: 2, keel: 0.03, thickness: 0.03, team: 1 }));
    }
  });
  // Cobra hood over the doorway
  for (const s of [1, -1]) {
    b.addSculpt('hood', shell([[s * 0.06, 1.0, 0.0], [s * 0.4, 1.0, 0.36], [s * 0.6, 0.66, 0.78], [s * 0.5, 0.26, 1.1]], [0.16, 0.36, 0.3, 0.02],
      { arch: 1, up: [s * 0.5, 1, 0], steps: 11, across: 8, rings: 4, keel: 0.06, thickness: 0.06, team: 1 }));
    b.add('hood', sphere(0.06, 8), { ...S.eye, color: 0x5cf0cc, glow: 1.1 }, { at: [s * 0.2, 0.86, 0.66], scale: [1.5, 0.55, 1], rot: [0.3, s * 0.3, s * 0.5] });
    const flank = s > 0 ? 'flankL' : 'flankR';
    for (let i = 0; i < 4; i++) {
      const z = 0.72 - i * 0.44;
      const x = 1.0 + (i % 2) * 0.06;
      b.addSculpt(flank, tusk([[s * (x - 0.15), 0.16, z], [s * (x + 0.12), 0.46, z - 0.02], [s * (x + 0.2), 0.72, z - 0.1], [s * (x + 0.1), 0.98 - i * 0.05, z - 0.2]], [0.085, 0.07, 0.045, 0.003],
        { segments: 6, steps: 9, rings: 5, paint: spikePaint(Z.boneDark, Z.boneTip, 0.15) }));
      b.addSculpt(flank, shell([[s * (x - 0.3), 0.42, z + 0.02], [s * x, 0.42, z + 0.05], [s * (x + 0.3), 0.14, z + 0.06]], [0.12, 0.2, 0.02],
        { arch: 1, steps: 7, across: 6, rings: 2, keel: 0.04, thickness: 0.04, team: i % 2 ? 0.25 : 1 }));
    }
    b.addSculpt('sacs', sac([s * 0.92, 0.16, 1.02], 0.17, venom, s + 6, 0.9, 12));
    b.addSculpt('root', tusk([[s * 0.42, 0.06, 1.12], [s * 0.5, 0.42, 1.32], [s * 0.28, 0.62, 1.34]], [0.1, 0.075, 0.003], { segments: 7, steps: 9, rings: 5, paint: spikePaint(Z.boneDark, Z.boneTip, 0.15) }));
  }
  const crest = shell([[0, 0.66, 0.96], [0, 1.0, 0.62], [0, 1.12, 0.16], [0, 1.0, -0.2]], [0.02, 0.2, 0.24, 0.12], { arch: 1.1, steps: 11, across: 8, rings: 3, keel: 0.1, thickness: 0.06, team: 0.3 });
  b.addSculpt('hood', crest);
  return b.build({ height: 1.6, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    p.hood.rx = air * 0.025 - beat(s) * 0.05 * (0.3 + s.busy);
    scale(p.hood, grown(s.build, 0.25, 0.8) * (1 + air * 0.008));
    for (let i = 0; i < 3; i++) {
      const fan = p[`fan${i}`];
      const g = grown(s.build, 0.15 + i * 0.12, 0.8 + i * 0.08);
      scale(fan, g);
      // Needles bristle in a wave from back to front, with sudden shivers
      const shiver = Math.max(0, Math.sin(s.time * 0.9 - i * 0.5 + s.seed * 6) - 0.75) * 4 + s.busy * 0.5;
      fan.rx = Math.sin(s.time * 1.2 - i * 0.7) * 0.05 + Math.sin(s.time * 31 + i) * 0.012 * shiver - (1 - g) * 0.7;
      fan.sx = g * (1 + shiver * 0.03);
    }
    const f = grown(s.build, 0.2, 0.85);
    scale(p.flankL, f);
    scale(p.flankR, f);
    p.flankL.rz = -0.03 + air * 0.035;
    p.flankR.rz = 0.03 - air * 0.035;
    scale(p.core, grown(s.build, 0.1, 0.6));
    p.core.sy *= 1 + beat(s) * 0.12 + s.busy * 0.1;
    p.sacs.sy = grown(s.build, 0.05, 0.5) * (1 + beat(s, 0.5) * 0.14 + s.busy * 0.08);
    collapse(p.root, s);
  });
}

/** Tall helical tower of flesh hung with wing-like fins and a glowing flight sac at the top. */
export function spire(): Model {
  const b = new ModelBuilder();
  const lift = glowPair(0x8a1450, 0xff4fa8, 0.85);
  b.part('root').part('lower', [0, 0.25, 0], 'root').part('upper', [0, 1.15, 0], 'lower').part('tip', [0, 1.95, 0], 'upper').part('heart', [0, 2.02, 0.02], 'tip')
    .part('sacs', [0, 0.2, 0], 'root');
  // Twisted bundle of three cords
  const core = (y: number): number => along([0.6, 0.4, 0.3, 0.27, 0.25, 0.24, 0.3, 0.24], y / 2.1);
  const wrap = (y: number): number => y * 2.5;
  const trunk = (x: number, y: number, z: number): number => {
    const r = Math.hypot(x, z);
    const a = Math.atan2(x, z);
    const lobes = Math.sqrt(Math.abs(Math.cos(1.5 * (a - wrap(y)))) + 0.05);
    const radius = core(y) * (0.68 + 0.42 * lobes);
    const side = (r - radius) * 0.72;
    return Math.max(side, y - 2.1);
  };
  const base = blendAll(0.18, trunk, revolve([[0, 0.2], [0.5, 0.34], [0.72, 0.2], [0.84, 0.02], [0.84, -0.12], [0, -0.12]], (a, y) => squarish(a, 0.3) * (1 + (muscle(a + y * 1.2, 11) - 0.5) * 0.2)));
  const paint = (x: number, y: number, z: number): ReturnType<typeof mix> => {
    const a = Math.atan2(x, z);
    const low = step(0.5, 0.3, y);
    const lobe = Math.abs(Math.cos(1.5 * (a - wrap(y)))) * (1 - low) + muscle(a + y * 1.2, 11) * low;
    const n = noise3(x * 7, y * 7, z * 7);
    const skin = mix(Z.gutDark, mix(S.flesh, Z.sinew, 0.4 + n * 0.5), step(0.12, 0.6, lobe + n * 0.1));
    // One cord wears team-coloured shell, another glows in its seam
    const cord = Math.floor((((a - wrap(y)) / TAU + 100.5) * 1.5 * 2) / 1) % 3;
    const plated = cord === 0 && lobe > 0.35 && y > 0.4 ? mix(skin, S.chitinTeam, step(0.35, 0.6, lobe)) : skin;
    return mix(plated, S.fleshDark, step(0.2, 0, y));
  };
  const grain = (x: number, y: number, z: number): number => ((y * 7 + Math.atan2(x, z) / TAU + 10) % 1) * 0.02 + noise3(x * 6, y * 6, z * 6) * 0.02;
  b.addSculpt('root', sculpt(relief(base, 0.12, grain), { min: [-0.98, -0.03, -0.98], max: [0.98, 0.62, 0.98], cell: 0.05, paint }),
    {}, { skin: { part: 'lower', weight: (_x, y) => step(0.15, 0.55, y) } });
  b.addSculpt('lower', sculpt(relief(trunk, 0.12, grain), { min: [-0.6, 0.55, -0.6], max: [0.6, 1.42, 0.6], cell: 0.044, paint }),
    {}, { skin: { part: 'upper', weight: (_x, y) => step(0.75, 1.35, y) } });
  b.addSculpt('upper', sculpt(relief(trunk, 0.12, grain), { min: [-0.5, 1.33, -0.5], max: [0.5, 2.2, 0.5], cell: 0.042, paint }),
    {}, { skin: { part: 'tip', weight: (_x, y) => step(1.5, 1.95, y) } });
  addRoots(b, 'root', 11, 0.62, 0.97, 0.075, 21, 0.32);

  for (let i = 0; i < 6; i++) {
    const a = Math.floor(i / 2) * 2.1 + (i % 2) * 0.62 + 1.28;
    const k = squarish(a, 0.3);
    b.addSculpt('root', shell([[0, 0.52, 0.36], [0, 0.4, 0.58], [0, 0.24, 0.8 * k], [0, 0.03, 0.9 * k]], [0.08, 0.2, 0.19, 0.02],
      { arch: 1, steps: 8, across: 6, rings: 3, keel: 0.05, thickness: 0.045, team: i % 2 ? 0.3 : 1 }), { rot: [0, a, 0] });
  }

  // Fins climb the tower in a spiral, each a membrane stretched on two spars
  for (let i = 0; i < FINS; i++) {
    const u = i / (FINS - 1);
    const y = 0.5 + u * 1.25;
    const a = i * 2.2 + 0.6;
    const name = `fin${i}`;
    const r = core(y) * 0.8;
    const size = (0.92 - u * 0.24);
    b.part(name, polar(a, r, y), i < 3 ? 'lower' : 'upper');
    const placed = { rot: [0, a, 0] as Vec3 };
    const reach = Math.min(0.68, 1.02 - r);
    const upper: Vec3[] = [[0, y + 0.02, r - 0.05], [0, y + size * 0.36, r + reach * 0.62], [0, y + size * 0.7, r + reach], [0, y + size * 1.02, r + reach * 0.82]];
    const lower: Vec3[] = [[0, y - 0.28, r - 0.06], [0.03, y - 0.16, r + reach * 0.4], [0.05, y + 0.06, r + reach * 0.82], [0.03, y + 0.34, r + reach * 1.02]];
    b.addSculpt(name, tusk(upper, [0.085, 0.065, 0.045, 0.003], { segments: 7, steps: 12, rings: 7, up: [0, 0, 1], paint: limbPaint(0.08, 0.62) }), placed);
    b.addSculpt(name, tusk(lower, [0.06, 0.045, 0.03, 0.003], { segments: 6, steps: 9, paint: limbPaint(0.08, 0.7) }), placed);
    b.addSculpt(name, shellAlong(upper, 0.02, 0.62, [0.04, 0.06, 0.05], [0.11, 0.19, 0.15, 0.01], { arch: 1.2, up: [0, 1, -1], steps: 8, across: 6, rings: 3, keel: 0.035, thickness: 0.03, team: 1 }), placed);
    b.add(name, sheet(upper.map((q) => q), lower.map((q) => q), 0.014, 4), tint(S.membrane, 0xc0608c, { team: 0.45 }), placed);
    b.addSculpt(name, sac([0, y - 0.12, r + 0.05], 0.085, lift, i + 2, 1.2, 9), placed);
  }
  // Crown: claws cupping the flight sac
  b.addSculpt('heart', sac([0, 2.14, 0.02], 0.27, lift, 7, 1.12, 18));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const tall = i % 2 ? 0.44 : 0.6;
    const placed = { rot: [0, a, 0] as Vec3 };
    const spine: Vec3[] = [[0, 1.8, 0.2], [0, 2.02, 0.39], [0, 2.1 + tall * 0.42, 0.36], [0, 2.1 + tall, 0.1]];
    b.addSculpt('tip', tusk(spine, [0.085, 0.075, 0.05, 0.003], { segments: 7, steps: 11, rings: 6, up: [0, 0, 1], paint: limbPaint(0.05, 0.55) }), placed);
    if (i % 2 === 0) b.addSculpt('tip', shellAlong(spine, 0.05, 0.66, [0.04, 0.06, 0.05], [0.08, 0.13, 0.11, 0.01], { arch: 1.2, up: [0, 0, 1], steps: 8, across: 6, rings: 3, keel: 0.035, thickness: 0.03, team: 1 }), placed);
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.floor(i / 3) * 2.1 + (i % 3) * 0.3 + 0.35;
    b.addSculpt('sacs', sac(polar(a, 0.72 - (i % 3) * 0.05, 0.16 + (i % 3) * 0.05), 0.15 - (i % 3) * 0.035, lift, i + 30, 0.9, 10));
  }
  return b.build({ height: 2.7, radius: 1.08 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    const sway = s.time * (0.7 + s.busy * 0.5) + s.seed * 6;
    p.lower.rx = Math.sin(sway) * 0.025;
    p.lower.rz = Math.cos(sway * 0.8) * 0.025;
    p.upper.rx = Math.sin(sway - 0.7) * 0.04;
    p.upper.rz = Math.cos(sway * 0.8 - 0.7) * 0.04;
    p.upper.ry = Math.sin(sway * 0.6) * 0.07;
    p.tip.rx = Math.sin(sway - 1.4) * 0.05;
    p.lower.sx = p.lower.sz = 1 + air * 0.02;
    const pulse = beat(s);
    const top = grown(s.build, 0.45, 0.95);
    scale(p.tip, 0.35 + 0.65 * top);
    scale(p.heart, top * (1 + pulse * 0.14 + s.busy * 0.1));
    p.sacs.sy = grown(s.build, 0.05, 0.5) * (1 + beat(s, 0.4) * 0.12);
    for (let i = 0; i < FINS; i++) {
      const fin = p[`fin${i}`];
      scale(fin, grown(s.build, 0.2 + i * 0.07, 0.65 + i * 0.07));
      // Slow wingbeats run up the tower
      const flap = Math.sin(s.time * (1.4 + s.busy * 3) - i * 0.9);
      fin.ry = flap * 0.14;
      fin.y = flap * 0.012;
    }
    collapse(p.root, s);
  });
}
const FINS = 6;

/** Colossal ribcage grown into a cave; tusks and a furnace throat face the front. */
export function ultraliskCavern(): Model {
  const b = new ModelBuilder();
  const furnace = glowPair(0x7a0d08, 0xff5a1e, 1.05);
  b.part('root').part('roof', [0, 0.3, -0.3], 'root').part('throat', [0, 0.3, 0.1], 'root').part('tuskL', [0.82, 0.2, 0.7], 'root').part('tuskR', [-0.82, 0.2, 0.7], 'root')
    .part('sacs', [0, 0.1, 0], 'root').part('heave', [0, 0.3, -0.3], 'root');
  for (let i = 0; i < ARCHES.length; i++) b.part(`arch${i}`, [0, 0.05, ARCHES[i][0]], 'root');
  const body = blendAll(0.3, ellipsoid(0, 0.12, -0.12, 1.22, 0.42, 1.16), ellipsoid(0, 0.45, -0.52, 0.86, 0.72, 0.78), ellipsoid(0, 0.55, 0.1, 0.76, 0.6, 0.5),
    limb([0.78, 0.12, 0.3], [0.88, 0.1, 1.1], 0.32, 0.22), limb([-0.78, 0.12, 0.3], [-0.88, 0.1, 1.1], 0.32, 0.22));
  const cave = blendAll(0.15, ellipsoid(0, 0.38, 0.62, 0.52, 0.56, 0.78), ellipsoid(0, 0.12, 1.1, 0.6, 0.26, 0.5));
  b.addSculpt('root', sculpt(relief(carve(0.1, body, cave), 0.2, (x, y, z) => (muscle(z * 2.4 + Math.abs(x) * 0.6, 9) - 0.5) * 0.09 * step(-0.1, 0.3, y) + noise3(x * 4, y * 4, z * 4) * 0.04), {
    min: [-1.42, -0.04, -1.42], max: [1.42, 1.34, 1.42], cell: 0.066,
    paint: (x, y, z, _nx, ny) => {
      const n = noise3(x * 5, y * 5, z * 5);
      const d = cave(x, y, z);
      if (d < 0.1 && z > -0.2) return mix(Z.gut, mix(Z.gut, furnace.hot, step(0.55, 0.05, y) * 0.8), step(0.1, 0.0, d + n * 0.03) * step(1.3, 0.5, z));
      const m = muscle(z * 2.4 + Math.abs(x) * 0.6, 9);
      return mix(mix(Z.gutDark, mix(S.fleshDark, S.flesh, step(0, 0.7, ny + n * 0.3)), step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.2, 0, y));
    },
  }), {}, { skin: { part: 'heave', weight: (_x, y) => step(0.4, 1, y) } });
  addRoots(b, 'root', 12, 1.05, 1.42, 0.09, 33, 0.4, 0.4);
  b.addSculpt('throat', pool([0, 0.1, 0.55], 0.46, furnace, 6, 20, 0, 6));
  b.addSculpt('throat', sac([0, 0.42, 0.02], 0.27, furnace, 3, 1.1, 14));

  // Bone arches straddle the cave from the ground up
  ARCHES.forEach(([z, w, h, t], i) => {
    for (const s of [1, -1]) {
      const spine: Vec3[] = [[s * w, -0.04, z + 0.08], [s * (w + 0.1), h * 0.42, z + 0.04], [s * w * 0.78, h * 0.86, z - 0.04], [s * w * 0.2, h + 0.02, z - 0.06], [s * -0.06, h - 0.02, z - 0.04]];
      b.addSculpt(`arch${i}`, tusk(spine, [t * 1.35, t * 1.05, t * 0.95, t, t * 0.5], { segments: 8, steps: 15, rings: 6, ringDepth: 0.1, up: [s, 0, 0], paint: (u, x, y, zz) => mix(Z.boneDark, Z.boneTip, 0.15 + step(0.05, 0.7, u + noise3(x * 6, y * 6, zz * 6) * 0.12) * 0.65) }));
      b.addSculpt(`arch${i}`, tusk([[s * (w + 0.08), h * 0.5, z], [s * Math.min(1.42, w + 0.26), h * 0.66, z - 0.03], [s * Math.min(1.44, w + 0.27), h * 0.9, z - 0.12]], [t * 0.85, t * 0.55, 0.003], { segments: 6, steps: 7, paint: spikePaint(Z.boneDark, Z.boneTip, 0.2) }));
    }
  });
  // Armour hung between the arches
  const ROOF = [[0.36, 0.98, 1.12], [-0.12, 0.98, 1.2], [-0.6, 0.86, 1.08], [-1.02, 0.7, 0.72]] as const;
  ROOF.forEach(([z, w, h], i) => {
    for (const s of [1, -1]) {
      b.addSculpt('roof', shell([[s * 0.03, h + 0.12, z], [s * w * 0.52, h * 0.98, z - 0.03], [s * w * 0.96, h * 0.62, z - 0.05], [s * (w + 0.14), h * 0.26, z - 0.05]], [0.2, 0.27, 0.27, 0.03],
        { arch: 0.9, steps: 11, across: 7, rings: 4, keel: 0.07, ringDepth: 0.035, thickness: 0.06, team: i % 2 ? 0.35 : 1 }));
    }
    b.addSculpt('roof', tusk([[0, h + 0.05, z], [0, h + 0.34, z - 0.1], [0, h + 0.5, z - 0.34]], [0.12, 0.075, 0.003], { segments: 7, steps: 8, rings: 5 }));
  });
  // Brow and great tusks
  b.addSculpt('roof', shell([[0, 0.98, 0.98], [0, 1.24, 0.74], [0, 1.3, 0.3], [0, 1.2, 0.0]], [0.06, 0.42, 0.4, 0.2], { arch: 1.1, steps: 11, across: 9, rings: 4, keel: 0.13, thickness: 0.08, team: 1 }));
  for (const [s, part] of [[1, 'tuskL'], [-1, 'tuskR']] as const) {
    b.addSculpt(part, tusk([[s * 0.8, 0.16, 0.72], [s * 1.12, 0.5, 1.0], [s * 1.0, 0.7, 1.36], [s * 0.5, 0.86, 1.44], [s * 0.24, 1.08, 1.38]], [0.2, 0.18, 0.135, 0.085, 0.003],
      { segments: 9, steps: 18, rings: 9, ringDepth: 0.12, paint: (u) => (u < 0.18 ? mix(S.flesh, Z.boneDark, u / 0.18) : mix(Z.boneDark, Z.boneTip, step(0.2, 0.75, u))) }));
    b.addSculpt(part, tusk([[s * 0.72, 0.1, 0.86], [s * 0.86, 0.26, 1.18], [s * 0.62, 0.34, 1.4], [s * 0.34, 0.5, 1.42]], [0.13, 0.11, 0.07, 0.003], { segments: 7, steps: 12, rings: 7, paint: spikePaint(Z.boneDark, Z.boneTip, 0.2) }));
    b.addSculpt(part, shell([[s * 0.72, 0.5, 0.62], [s * 1.0, 0.68, 0.84], [s * 1.2, 0.6, 1.1]], [0.14, 0.22, 0.02], { arch: 1.15, up: [s * 0.5, 1, 0], steps: 8, across: 7, rings: 2, keel: 0.05, team: 1 }));
    for (let i = 0; i < 3; i++) b.addSculpt('sacs', sac([s * (1.2 - i * 0.04), 0.14, 0.38 - i * 0.5], 0.16, furnace, i + s * 4, 0.9, 11));
    for (let i = 0; i < 3; i++) {
      b.addSculpt('roof', tusk([[s * (0.07 + i * 0.12), 1.12 - i * 0.02, 0.84 - i * 0.09], [s * (0.08 + i * 0.13), 0.76 + i * 0.03, 0.94 - i * 0.08]], [0.055, 0.003], { segments: 6, steps: 4, paint: spikePaint(Z.boneDark, Z.boneTip, 0) }));
    }
  }
  return b.build({ height: 1.75, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    const pulse = beat(s);
    const roof = grown(s.build, 0.3, 0.92);
    scale(p.roof, roof);
    p.roof.sy = roof * (1 + air * 0.025);
    p.heave.sy = 1 + air * 0.025;
    for (let i = 0; i < ARCHES.length; i++) {
      const g = grown(s.build, 0.3 - i * 0.1, 0.95 - i * 0.1);
      p[`arch${i}`].sx = (0.6 + 0.4 * g) * (1 + Math.sin(s.time * (1.3 + s.busy * 1.6) + s.seed * 6 - i * 0.5) * 0.012);
      p[`arch${i}`].sy = g * (1 + Math.sin(s.time * (1.3 + s.busy * 1.6) + s.seed * 6 - i * 0.5) * 0.02);
      p[`arch${i}`].sz = Math.max(0.3, g);
    }
    const t = grown(s.build, 0.3, 0.95);
    scale(p.tuskL, t);
    scale(p.tuskR, t);
    p.tuskL.ry = Math.sin(s.time * 0.9) * 0.05 + pulse * 0.05 * s.busy;
    p.tuskR.ry = -p.tuskL.ry;
    p.throat.sx = p.throat.sz = grown(s.build, 0.1, 0.6) * (1 + pulse * 0.05);
    p.throat.sy = p.throat.sx * (1 + pulse * 0.2 + s.busy * 0.15);
    p.sacs.sy = grown(s.build, 0.05, 0.5) * (1 + beat(s, 0.5) * 0.14 + s.busy * 0.08);
    collapse(p.root, s);
  });
}
/** Position along Z, half width, height, thickness. */
const ARCHES: ReadonlyArray<readonly [number, number, number, number]> = [[0.62, 1.12, 1.24, 0.12], [0.12, 1.2, 1.36, 0.125], [-0.38, 1.18, 1.32, 0.12], [-0.86, 1.02, 1.04, 0.1]];

/** Buried spine: one long armoured ridge of blades erupting through split ground. */
export function lurkerDen(): Model {
  const b = new ModelBuilder();
  const ember = glowPair(0x1c2c9c, 0x6a8cff, 1.1);
  b.part('root').part('seam', [0, 0.2, 0], 'root').part('legs', [0, 0.25, 0], 'root');
  for (let i = 0; i < BLADES; i++) b.part(`blade${i}`, bladeRoot(i), 'root');
  // The ridge runs corner to corner so it reads as a diagonal slash from above
  const back = blendAll(0.25, ellipsoid(0, 0.06, 0, 1.18, 0.3, 1.18), limb([-0.9, 0.12, -0.92], [-0.1, 0.42, -0.05], 0.3, 0.46), limb([-0.1, 0.42, -0.05], [0.88, 0.16, 0.9], 0.46, 0.3));
  const across = (x: number, z: number): number => (x - z) * Math.SQRT1_2;
  const down = (x: number, z: number): number => (x + z) * Math.SQRT1_2;
  const split = (x: number, z: number): number => Math.abs(Math.abs(across(x, z) + Math.sin(down(x, z) * 7) * 0.045) - 0.3);
  b.addSculpt('root', sculpt(relief(back, 0.2, (x, y, z) => {
    const open = step(0.09, 0.0, split(x, z)) * step(1.15, 0.8, Math.abs(down(x, z))) * step(0.1, 0.25, y);
    return (muscle(down(x, z) * 2.6 + Math.abs(across(x, z)) * 1.1, 8) - 0.5) * 0.08 + noise3(x * 5, y * 5, z * 5) * 0.03 - open * 0.13;
  }), {
    min: [-1.42, -0.04, -1.42], max: [1.42, 1.02, 1.42], cell: 0.058,
    paint: (x, y, z, _nx, ny) => {
      const n = noise3(x * 5, y * 5, z * 5);
      const open = step(0.075, 0.02, split(x, z) + n * 0.015) * step(1.15, 0.85, Math.abs(down(x, z)));
      const m = muscle(down(x, z) * 2.6 + Math.abs(across(x, z)) * 1.1, 8);
      const skin = mix(mix(Z.gutDark, mix(S.fleshDark, S.flesh, step(-0.1, 0.8, ny + n * 0.3)), step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.18, 0, y));
      return mix(skin, mix(ember.deep, ember.hot, 0.75 + n * 0.5), open);
    },
  }), {}, { skin: { part: 'seam', weight: (_x, y) => step(0.15, 0.5, y) } });
  addRoots(b, 'root', 12, 1.05, 1.42, 0.09, 41, 0.38);
  const turn = { rot: [0, Math.PI / 4, 0] as Vec3 };
  // Blades: tallest mid-ridge, each with armoured cheeks
  for (let i = 0; i < BLADES; i++) {
    const [z, y, h] = bladeShape(i);
    const part = `blade${i}`;
    const spine: Vec3[] = [[0, y - 0.12, z], [0, y + h * 0.4, z + 0.09], [0, y + h * 0.78, z + 0.02], [0, y + h, z - 0.2]];
    b.addSculpt(part, tusk(spine, [0.17, 0.135, 0.085, 0.003], { segments: 8, steps: 13, flat: 1.5, rings: 6, ringDepth: 0.13, up: [0, 0, 1], paint: limbPaint(0.05, 0.5) }), turn);
    b.addSculpt(part, shellAlong(spine, 0.02, 0.6, [0.13, 0.17, 0.1], [0.17, 0.21, 0.14, 0.01], { arch: 1.25, up: [0, 0, 1], steps: 9, across: 7, rings: 3, keel: 0.06, thickness: 0.045, team: 1 }), turn);
    for (const s of [1, -1]) {
      b.addSculpt(part, shell([[s * 0.08, y + 0.1, z - 0.02], [s * 0.25, y + 0.06, z - 0.02], [s * 0.42, y - 0.12, z - 0.02]], [0.13, 0.2, 0.02], { arch: 1, steps: 7, across: 6, rings: 2, keel: 0.05, thickness: 0.05, team: i % 2 ? 1 : 0.3 }), turn);
    }
  }
  // Arched legs brace the ridge on both flanks
  for (let i = 0; i < 4; i++) {
    for (const s of [1, -1]) {
      const z = 0.72 - i * 0.48;
      const reach = 1.42 - Math.abs(z) * 0.28;
      const spine: Vec3[] = [[s * 0.42, 0.3, z], [s * 0.74, 0.74 - (i % 2) * 0.1, z + 0.04], [s * (reach - 0.12), 0.46, z + 0.06], [s * reach, -0.03, z + 0.05]];
      b.addSculpt('legs', tusk(spine, [0.12, 0.1, 0.07, 0.006], { segments: 7, steps: 12, rings: 7, paint: limbPaint(0.12, 0.66) }), turn);
      b.addSculpt('legs', shellAlong(spine, 0.14, 0.66, [0.05, 0.08, 0.06], [0.08, 0.15, 0.12, 0.01], { arch: 1.15, steps: 8, across: 6, rings: 3, keel: 0.04, thickness: 0.035, team: i % 2 ? 0.3 : 1 }), turn);
    }
  }
  for (const [i, [x, z, r]] of ([[0.98, -0.72, 0.2], [0.72, -1.0, 0.15], [-0.98, 0.76, 0.21], [-0.7, 1.04, 0.15], [1.12, -0.42, 0.12], [-1.14, 0.46, 0.12]] as const).entries()) {
    b.addSculpt('seam', sac([x, 0.2, z], r, ember, i + 11, 0.9, 13));
  }
  return b.build({ height: 1.65, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    const pulse = beat(s);
    p.seam.sy = 1 + air * 0.03 + pulse * 0.06;
    p.seam.sx = p.seam.sz = 1 + air * 0.01;
    p.legs.sy = grown(s.build, 0.2, 0.8) * (1 + air * 0.03);
    for (let i = 0; i < BLADES; i++) {
      const blade = p[`blade${i}`];
      const g = grown(s.build, 0.05 + i * 0.07, 0.6 + i * 0.07);
      scale(blade, g);
      // A stab ripples along the ridge, as if something below were testing the surface
      const t = s.time * (0.35 + s.busy * 0.7) + s.seed - i * 0.075;
      const f = t - Math.floor(t);
      const stab = f < 0.12 ? Math.sin((f / 0.12) * Math.PI) : 0;
      blade.y = stab * (0.09 + s.busy * 0.07) - 0.02;
      blade.sy = g * (1 + stab * 0.12);
      const lean = Math.sin(s.time * 1.1 - i * 0.6) * 0.035;
      blade.rx = lean * Math.SQRT1_2;
      blade.rz = -lean * Math.SQRT1_2;
    }
    collapse(p.root, s);
  });
}
const BLADES = 7;
/** [distance along the ridge, base height, blade height] before the 45 degree turn. */
const bladeShape = (i: number): readonly [number, number, number] => {
  const u = i / (BLADES - 1);
  const swell = Math.sin(u * Math.PI);
  return [1.18 - u * 2.34, 0.28 + swell * 0.5, 0.42 + swell * 0.42];
};
const bladeRoot = (i: number): Vec3 => {
  const [z, y] = bladeShape(i);
  return [z * Math.SQRT1_2, y - 0.1, z * Math.SQRT1_2];
};
