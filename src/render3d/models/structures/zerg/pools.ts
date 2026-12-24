import { blendAll, carve, ellipsoid, ModelBuilder, noise3, S, sculpt, sphere, TAU, type Model, type Vec3 } from '../../../kit';
import {
  addRoots, beat, breath, collapse, glowPair, growBody, grown, limbPaint, mix, muscle, polar, pool, relief, revolve, sac, scale, shell, spikePaint,
  squarish, step, tusk, Z,
} from './shared';

/** Open basin of boiling spawn fluid, gripped by tall ribs that lean in over the liquid. */
export function spawningPool(): Model {
  const b = new ModelBuilder();
  const fluid = glowPair(0x1d6a10, 0x9cf534, 0.95);
  b.part('root').part('lip', [0, 0.3, 0], 'root').part('fluid', [0, 0.3, 0], 'root').part('plates', [0, 0.1, 0], 'root');
  for (let i = 0; i < 6; i++) b.part(`bubble${i}`, polar(i * 2.4, 0.14 + i * 0.1, 0.3), 'fluid');
  const RIBS = 8;
  for (let i = 0; i < RIBS; i++) b.part(`rib${i}`, polar(ribAngle(i), 1.12, 0.1), 'root');

  const basin = revolve([[0, 0.14], [0.7, 0.16], [0.86, 0.34], [0.94, 0.52], [1.08, 0.54], [1.2, 0.36], [1.32, 0.1], [1.35, -0.12], [0, -0.12]],
    (a, y) => squarish(a, 0.3 * step(0.6, 0.1, y)) * (1 + Math.sin(a * 3 + 1) * 0.03));
  const spout = ellipsoid(0, 0.56, 1.08, 0.24, 0.2, 0.36);
  b.addSculpt('root', sculpt(relief(carve(0.12, basin, spout), 0.2, (x, y, z) => {
    const r = Math.hypot(x, z);
    return (muscle(Math.atan2(x, z) + r * 0.3, 14) - 0.5) * 0.1 * step(0.85, 1.05, r) + noise3(x * 4, y * 4, z * 4) * 0.025;
  }), {
    min: [-1.52, -0.05, -1.52], max: [1.52, 0.68, 1.52], cell: 0.056,
    paint: (x, y, z, _nx, ny) => {
      const r = Math.hypot(x, z);
      const n = noise3(x * 5, y * 5, z * 5);
      if (r < 0.9 && y < 0.5) return mix(Z.gut, fluid.deep, step(0.5, 0.3, y + n * 0.08));
      const m = muscle(Math.atan2(x, z) + r * 0.3, 14);
      return mix(mix(Z.gutDark, mix(S.flesh, S.fleshPale, step(0.75, 1, ny) * 0.5), step(0.15, 0.7, m + n * 0.15)), S.fleshDark, step(0.22, 0, y));
    },
  }), {}, { skin: { part: 'lip', weight: (x, y, z) => step(0.2, 0.5, y) * step(0.7, 0.95, Math.hypot(x, z)) } });
  addRoots(b, 'root', 13, 1.15, 1.42, 0.07, 4, 0.35);

  b.addSculpt('fluid', pool([0, 0.34, 0], 0.88, fluid, 9, 30, 0.02, 5.5));
  for (let i = 0; i < 6; i++) {
    b.addSculpt(`bubble${i}`, sac(polar(i * 2.4, 0.14 + i * 0.1, 0.36), 0.1 + (i % 3) * 0.035, glowPair(0x54c81c, 0xd8ff7a, 1.2), i, 0.8, 9, 0.4));
  }
  // Slime spilling over the front lip
  b.addSculpt('root', tusk([[0, 0.38, 0.72], [0.02, 0.42, 1.04], [-0.02, 0.26, 1.27], [0.02, 0.02, 1.4]], [0.17, 0.13, 0.1, 0.13], {
    flat: 0.35, segments: 8, steps: 12, paint: (u, x, _y, z) => mix(fluid.hot, fluid.deep, 0.2 + u * 0.5 + noise3(x * 9, 1, z * 9) * 0.4),
  }));

  for (let i = 0; i < RIBS; i++) {
    const a = ribAngle(i);
    const tall = 0.86 + 0.36 * Math.abs(Math.sin(a / 2)) + noise3(i * 7.7, 1, 2) * 0.1;
    const foot = 1.2 * squarish(a, 0.32);
    const placed = { rot: [0, a, 0] as Vec3 };
    const part = `rib${i}`;
    b.addSculpt(part, tusk([[0, 0.02, foot], [0.02, tall * 0.5, foot + 0.09], [0.07, tall * 0.9, foot - 0.14], [0.14, tall * 0.98, foot * 0.55]],
      [0.12, 0.105, 0.075, 0.003], { segments: 8, steps: 13, up: [0, 0, 1], rings: 8, ringDepth: 0.16, paint: limbPaint(0.12, 0.6) }), placed);
    b.addSculpt(part, shell([[0, 0.06, foot + 0.05], [0.01, tall * 0.36, foot + 0.17], [0.04, tall * 0.72, foot + 0.09], [0.08, tall * 1.02, foot - 0.2]],
      [0.14, 0.21, 0.17, 0.008], { arch: 1.2, up: [0, 0, 1], steps: 9, across: 6, rings: 3, keel: 0.04, team: 1 }), placed);
    if (i < RIBS - 1) {
      const between = a + (Math.PI * 2 - 2 * FIRST) / (RIBS - 1) / 2;
      const k = squarish(between, 0.3);
      b.addSculpt('plates', shell([[0, 0.5, 0.98], [0, 0.42, 1.2 * k], [0, 0.12, 1.36 * k]], [0.09, 0.2, 0.17, 0.02],
        { arch: 0.95, steps: 7, across: 6, rings: 3, keel: 0.03, team: i % 2 ? 0.25 : 1 }), { rot: [0, between, 0] });
    }
  }
  return b.build({ height: 1.25, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    const pulse = beat(s);
    p.lip.sx = p.lip.sz = 1 + air * 0.02;
    p.lip.sy = 1 + pulse * 0.08;
    p.fluid.y = air * 0.015 + s.busy * 0.05 - 0.2 * (1 - grown(s.build, 0.1, 0.7));
    p.fluid.ry = s.time * 0.12;
    p.plates.sy = grown(s.build, 0.3, 0.8);
    for (let i = 0; i < 6; i++) {
      // Bubbles swell, then burst
      const t = s.time * (0.45 + s.busy * 0.6) * (1 + i * 0.13) + i * 0.37 + s.seed;
      const f = t - Math.floor(t);
      const size = f < 0.88 ? 0.2 + 0.9 * Math.sqrt(f) : Math.max(0.001, 1.25 - (f - 0.88) * 10.4);
      const bubble = p[`bubble${i}`];
      scale(bubble, Math.max(0.001, size * (1 + s.busy * 0.25)));
      bubble.y = f * 0.05;
    }
    for (let i = 0; i < RIBS; i++) {
      const rib = p[`rib${i}`];
      const a = ribAngle(i);
      const g = grown(s.build, 0.1 + (i % 4) * 0.08, 0.72 + (i % 4) * 0.08);
      scale(rib, g);
      const flex = Math.sin(s.time * (1.1 + s.busy * 1.6) + i * 0.8) * 0.035 - (1 - g) * 0.4;
      rib.rx = flex * Math.cos(a);
      rib.rz = -flex * Math.sin(a);
    }
    collapse(p.root, s);
  });
}
const FIRST = 0.42;
/** Ribs ring the basin but leave the front spill open. */
const ribAngle = (i: number): number => FIRST + (i / 7) * (TAU - FIRST * 2);

/** Cluster of acid-filled spheres bulging out of a split shell. */
export function banelingNest(): Model {
  const b = new ModelBuilder();
  const acid = glowPair(0x4c8a08, 0xccff2a, 0.95);
  b.part('root').part('shell', [0, 0.2, 0], 'root').part('heave', [0, 0, 0], 'root');
  // Large central sac plus a ring that crowds against it
  const SACS: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0.66, -0.08, 0.5], [0.66, 0.42, 0.34, 0.33], [-0.62, 0.46, 0.42, 0.37], [0.04, 0.34, 0.86, 0.32], [0.82, 0.4, -0.36, 0.3],
    [-0.84, 0.38, -0.3, 0.29], [0.4, 0.24, 1.02, 0.17], [-0.36, 0.22, 1.04, 0.15], [0.34, 0.95, 0.24, 0.17], [-0.4, 0.86, 0.14, 0.2],
  ];
  SACS.forEach(([x, y, z], i) => b.part(`sac${i}`, [x, y * 0.5, z], 'root'));
  const bed = blendAll(0.22,
    ellipsoid(0, 0.08, 0, 1.22, 0.24, 1.2), ellipsoid(0, 0.3, -0.72, 0.95, 0.42, 0.46), ellipsoid(0.92, 0.18, 0.12, 0.34, 0.3, 0.7),
    ellipsoid(-0.92, 0.18, 0.12, 0.34, 0.3, 0.7), ...SACS.slice(0, 6).map(([x, y, z, r]) => ellipsoid(x, y - r * 0.62, z, r * 1.02, r * 0.62, r * 1.02)));
  b.addSculpt('root', sculpt(relief(bed, 0.2, (x, y, z) => (muscle(Math.atan2(x, z) + y * 0.6, 17) - 0.5) * 0.07 * step(0.35, 0.8, Math.hypot(x, z))
    + noise3(x * 5, y * 5, z * 5) * 0.025), {
    min: [-1.42, -0.04, -1.42], max: [1.42, 0.86, 1.42], cell: 0.06,
    paint: (x, y, z, _nx, ny) => {
      const n = noise3(x * 5, y * 5, z * 5);
      const m = muscle(Math.atan2(x, z) + y * 0.6, 17);
      return mix(mix(Z.gutDark, mix(S.flesh, Z.sinew, step(0.4, 1, ny)), step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.2, 0, y));
    },
  }), {}, { skin: { part: 'heave', weight: (_x, y) => step(0.1, 0.5, y) } });
  addRoots(b, 'root', 12, 1.0, 1.4, 0.08, 9, 0.35);
  SACS.forEach(([x, y, z, r], i) => {
    b.addSculpt(`sac${i}`, sac([x, y, z], r, acid, i * 1.9, 0.98, i === 0 ? 24 : r > 0.25 ? 18 : 11));
    // Sinew straps hold each big sac down
    if (r < 0.25) return;
    for (let k = 0; k < 3; k++) {
      const a = k * (TAU / 3) + i * 0.8;
      const c = Math.cos(a);
      const d = Math.sin(a);
      b.addSculpt(`sac${i}`, tusk([[x + c * r * 1.08, y - r * 0.5, z + d * r * 1.08], [x + c * r * 0.94, y + r * 0.42, z + d * r * 0.94], [x + c * r * 0.42, y + r * 0.96, z + d * r * 0.42]],
        [r * 0.26, r * 0.13, 0.01], { segments: 6, steps: 8, flat: 0.6, rings: 5, paint: (u) => mix(Z.sinew, S.flesh, u) }));
    }
  });
  // Split carapace curls up from behind and both sides
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i - 3) * 0.66;
    const back = 1 - Math.abs(i - 3) / 3;
    const k = squarish(a, 0.35);
    const h = 0.72 + back * 0.52;
    const placed = { rot: [0, a, 0] as Vec3 };
    b.addSculpt('shell', shell([[0, 0.02, 1.24 * k], [0, h * 0.5, 1.32 * k], [0, h * 0.9, 1.08 * k], [0, h * 1.06, 0.72 * k]], [0.3, 0.42, 0.34, 0.012],
      { arch: 0.95, up: [0, 0, 1], steps: 11, across: 8, rings: 4, ringDepth: 0.035, keel: 0.07, thickness: 0.06, team: i % 2 ? 0.2 : 1 }), placed);
    b.addSculpt('shell', tusk([[0, h * 0.6, 1.3 * k], [0, h * 0.92, 1.42 * k], [0, h * 1.32, 1.3 * k]], [0.075, 0.05, 0.003],
      { segments: 6, steps: 7, up: [0, 0, 1], paint: spikePaint() }), placed);
  }
  return b.build({ height: 1.6, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    p.heave.sy = 1 + air * 0.03;
    const open = grown(s.build, 0.25, 0.9);
    p.shell.sy = open;
    p.shell.sx = p.shell.sz = (0.75 + 0.25 * open) * (1 + air * 0.012);
    for (let i = 0; i < SACS.length; i++) {
      const g = grown(s.build, 0.05 + (i % 5) * 0.07, 0.5 + (i % 5) * 0.1);
      const pulse = beat(s, i * 0.23);
      const k = p[`sac${i}`];
      k.sx = k.sz = g * (1 + pulse * 0.05 + s.busy * 0.04);
      k.sy = g * (1 + pulse * 0.09 + breath(s, i) * 0.025 + s.busy * 0.05);
      k.rz = Math.sin(s.time * (1.2 + s.busy * 4) + i * 2) * 0.03;
    }
    collapse(p.root, s);
  });
}

/** Sunken den under a dome of overlapping scales, amber acid burning in the seams and the doorway. */
export function roachWarren(): Model {
  const b = new ModelBuilder();
  const acid = glowPair(0x8a5200, 0xffb61e, 0.95);
  b.part('root').part('dome', [0, 0, -0.1], 'root').part('lidL', [0.42, 0.62, 0.3], 'dome').part('lidR', [-0.42, 0.62, 0.3], 'dome')
    .part('core', [0, 0.25, 0.35], 'root').part('sacs', [0, 0.1, 0], 'root');
  const body = blendAll(0.25, ellipsoid(0, 0.12, -0.12, 1.24, 0.6, 1.16), ellipsoid(0, 0.4, -0.3, 0.8, 0.42, 0.76),
    ellipsoid(0.85, 0.08, 0.7, 0.42, 0.3, 0.5), ellipsoid(-0.85, 0.08, 0.7, 0.42, 0.3, 0.5));
  const door = blendAll(0.15, ellipsoid(0, 0.16, 1.0, 0.5, 0.36, 0.62), ellipsoid(0, 0.3, 0.5, 0.36, 0.26, 0.4));
  b.addSculpt('root', sculpt(relief(carve(0.12, body, door), 0.2, (x, y, z) => (muscle(Math.atan2(x, z + 0.1) + y * 0.5, 15) - 0.5) * 0.07 + noise3(x * 5, y * 5, z * 5) * 0.03), {
    min: [-1.42, -0.04, -1.42], max: [1.42, 0.92, 1.42], cell: 0.062,
    paint: (x, y, z) => {
      const n = noise3(x * 5, y * 5, z * 5);
      if (Math.abs(x) < 0.52 && z > 0.2 && y < 0.52 && door(x, y, z) < 0.09) return mix(Z.gut, acid.deep, step(0.1, 0.02, door(x, y, z) + n * 0.03));
      const m = muscle(Math.atan2(x, z + 0.1) + y * 0.5, 15);
      return mix(mix(Z.gutDark, S.flesh, step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.22, 0, y));
    },
  }), {}, { skin: { part: 'dome', weight: (_x, y) => step(0.1, 0.55, y) } });
  addRoots(b, 'root', 13, 1.05, 1.42, 0.08, 2, 0.38, 0.35);
  b.addSculpt('core', pool([0, 0.12, 0.78], 0.44, acid, 6, 18, 0, 7));
  b.addSculpt('core', sac([0, 0.3, 0.42], 0.27, acid, 3, 0.8, 14));

  // Scales in staggered rows, each row overlapping the next like roof tiles
  const ROWS: ReadonlyArray<readonly [number, number, number, number]> = [[8, 1.02, 0.1, 0.34], [7, 0.74, 0.42, 0.33], [5, 0.42, 0.68, 0.3]];
  ROWS.forEach(([count, r, y, w], row) => {
    for (let i = 0; i < count; i++) {
      const spread = row === 0 ? 2.35 : row === 1 ? 2.3 : 2.5;
      const a = Math.PI + ((i / (count - 1)) * 2 - 1) * spread;
      const k = squarish(a, 0.3 - row * 0.08);
      const lid = row > 0 && Math.abs(Math.sin(a / 2)) < 0.62;
      const part = lid ? (Math.sin(a) > 0 ? 'lidL' : 'lidR') : 'dome';
      b.addSculpt(part, shell([[0, y + 0.3, (r - 0.24) * k], [0, y + 0.24, (r + 0.06) * k], [0, y + 0.02, (r + 0.3) * k], [0, y - 0.1, (r + 0.38) * k]],
        [w * 0.62, w, w * 0.86, w * 0.3], { arch: 0.85, steps: 8, across: 6, rings: 3, keel: 0.06, thickness: 0.06, team: (i + row) % 2 ? 0.3 : 1 }), { at: [0, 0, -0.12], rot: [0, a, 0] });
    }
  });
  // Dorsal ridge caps the seam
  b.addSculpt('dome', shell([[0, 0.92, 0.42], [0, 1.04, 0.0], [0, 0.98, -0.5], [0, 0.62, -1.0], [0, 0.22, -1.34]], [0.05, 0.24, 0.27, 0.2, 0.02],
    { arch: 1, steps: 14, across: 8, rings: 6, ringDepth: 0.05, keel: 0.1, thickness: 0.07, team: 1 }));
  // Mandibles frame the doorway
  for (const s of [1, -1]) {
    b.addSculpt('root', tusk([[s * 0.72, 0.12, 0.82], [s * 0.74, 0.5, 1.1], [s * 0.46, 0.52, 1.36], [s * 0.12, 0.3, 1.4]], [0.17, 0.14, 0.08, 0.004],
      { segments: 8, steps: 13, rings: 7, ringDepth: 0.16, paint: limbPaint(0.15, 0.5) }));
    for (let i = 0; i < 3; i++) {
      const at: Vec3 = [s * (1.12 + i * 0.05), 0.14 + i * 0.02, 0.55 - i * 0.52];
      b.addSculpt('sacs', sac(at, 0.19 - i * 0.02, acid, i + (s > 0 ? 5 : 0), 0.9, 11));
    }
    for (let i = 0; i < 3; i++) {
      const z = 0.05 - i * 0.42;
      b.addSculpt('dome', tusk([[s * 0.5, 0.72 - i * 0.05, z], [s * 0.66, 0.92 - i * 0.06, z - 0.08], [s * 0.7, 1.12 - i * 0.08, z - 0.26]], [0.07, 0.045, 0.003], { segments: 6, steps: 6 }));
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = -0.28 + i * 0.14;
    b.addSculpt('dome', tusk([[x, 0.6, 0.6], [x * 1.1, 0.42 - (i % 2) * 0.05, 0.76]], [0.04, 0.003], { segments: 5, steps: 4, paint: spikePaint(Z.boneDark, Z.boneTip, 0) }));
  }
  b.add('dome', sphere(0.05, 8), S.eye, { at: [0.26, 0.76, 0.58], scale: [1.2, 0.7, 1] }, true);
  return b.build({ height: 1.25, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    const pulse = beat(s);
    const g = grown(s.build, 0.1, 0.9);
    p.dome.sy = (0.5 + 0.5 * g) * (1 + air * 0.025);
    p.dome.sx = p.dome.sz = 1 + air * 0.01;
    p.lidL.rz = -(0.05 + air * 0.03 + pulse * 0.05 * (0.4 + s.busy)) * 0.8;
    p.lidR.rz = -p.lidL.rz;
    p.core.sx = p.core.sz = g;
    p.core.sy = g * (1 + pulse * 0.2 + s.busy * 0.15);
    p.sacs.sy = grown(s.build, 0.05, 0.6) * (1 + beat(s, 0.4) * 0.15 + s.busy * 0.1);
    collapse(p.root, s);
  });
}
