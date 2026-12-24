import { blendAll, carve, ellipsoid, limb, ModelBuilder, noise3, S, sculpt, sheet, sphere, TAU, tint, type Model, type Vec3 } from '../../../kit';
import {
  addRoots, along, beat, breath, collapse, glowPair, growBody, grown, limbPaint, mix, muscle, polar, pool, relief, revolve, sac, scale, shell,
  shellAlong, spikePaint, squarish, step, tusk, Z,
} from './shared';

export { hydraliskDen } from './hydraliskDen';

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

export { lurkerDen } from './lurkerDen';
