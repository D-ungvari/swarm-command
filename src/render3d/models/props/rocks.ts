import { ModelBuilder, noise3, type Model, type Surface, type Vec3 } from '../../kit';
import { addBoulder, addFacets, blendColor, boulderPlanes, Facets, random } from './propkit';
import { addRock, weather } from './stone';

/** Vent mound on a 2x2 footprint: cracked cone with three glowing throats ringed by slabs. */
export function geyser(): Model {
  const b = new ModelBuilder();
  b.part('mound').part('gas', [0, 0.1, 0], 'mound');
  const vents: ReadonlyArray<readonly [number, number, number, number]> = [[-0.06, 0.05, 0.27, 0.5], [0.5, -0.3, 0.15, 0.3], [-0.5, -0.38, 0.13, 0.27]];
  const height = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    let h = 0.34 * Math.max(0, 1 - (r / 0.98) ** 1.7);
    for (const [vx, vz, vr, vh] of vents) {
      const d = Math.hypot(x - vx, z - vz) / vr;
      const cone = vh * Math.max(0, 1 - Math.max(0, d - 1) / 1.5);
      h = Math.max(h, d < 1 ? vh - (1 - d * d) * 0.3 : cone);
    }
    const rough = noise3(x * 5, z * 5, 2) * 0.05 + noise3(x * 12, z * 12, 7) * 0.025;
    return Math.max(0, h + rough * Math.min(1, (1 - r) * 5));
  };
  const paint = (x: number, z: number, y: number): Surface => {
    let glow = 0;
    for (const [vx, vz, vr] of vents) {
      const d = Math.hypot(x - vx, z - vz) / vr;
      glow = Math.max(glow, 1 - (d - 0.35) / 0.5);
    }
    // Glowing cracks run down from the throats
    const crack = Math.max(0, 1 - Math.abs(noise3(x * 2.6 + 9, z * 2.6, 4)) * 13) * Math.max(0, 1 - Math.hypot(x, z) / 0.85);
    const g = Math.max(0, Math.min(1, Math.max(glow, crack * 0.8)));
    const rock = blendColor(0x3a3833, 0x8a8268, Math.min(1, y * 1.7 + noise3(x * 4, z * 4, 5) * 0.3));
    return { color: blendColor(rock, 0x4dff7a, g), metal: 0, rough: 0.85 - g * 0.5, glow: g * g * 1.5, detail: 4 };
  };
  const mound = new Facets();
  const rings = 12; const around = 26;
  const at = (i: number, j: number): Vec3 => {
    const a = ((j + (i % 2) * 0.5) / around) * Math.PI * 2;
    const r = (i / rings) * (0.88 + noise3(Math.sin(a) * 1.7 + 5, Math.cos(a) * 1.7, 3) * 0.12);
    const x = Math.sin(a) * r; const z = Math.cos(a) * r;
    return [x, height(x, z), z];
  };
  const face = (a: Vec3, c: Vec3, d: Vec3): void => mound.tri(a, c, d, paint(a[0], a[2], a[1]), paint(c[0], c[2], c[1]), paint(d[0], d[2], d[1]));
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const k = i % 2;
      const a = at(i, j); const c = at(i, j + 1); const d = at(i + 1, j); const e = at(i + 1, j + 1);
      if (k === 0) { face(a, d, c); face(d, e, c); } else { face(a, d, e); face(a, e, c); }
    }
  }
  addFacets(b, 'mound', mound);
  // Slabs heaved up around the throats
  const slabs = new Facets();
  const rnd = random(12);
  for (const [vx, vz, vr, vh] of vents) {
    const n = vr > 0.2 ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.4) / n) * Math.PI * 2;
      const r = vr * (1.12 + rnd() * 0.12);
      const s = vr * (0.4 + rnd() * 0.18);
      // Tallest at the back so the throat stays visible from the camera
      const tall = 0.75 - Math.sin(a) * 0.55 + rnd() * 0.2;
      addBoulder(slabs, [vx + Math.cos(a) * r, vh * 0.72, vz + Math.sin(a) * r], s, s * tall + 0.06, s * 0.75, i * 3 + vr * 100, { base: 0x4c4a40, top: 0x8f876c, edge: 0xb8b08e }, 3);
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28 + 0.5;
    addBoulder(slabs, [Math.cos(a) * 0.76, 0.03, Math.sin(a) * 0.76], 0.13 + rnd() * 0.05, 0.1 + rnd() * 0.07, 0.12, i + 60, { base: 0x4c4a40, top: 0x8f876c, edge: 0xb8b08e }, 4);
  }
  addFacets(b, 'mound', slabs);
  // Hot gas pools, breathing slowly
  const pools = new Facets();
  const hot: Surface = { color: 0x7dff9c, metal: 0, rough: 0.4, glow: 1.7 };
  const cool: Surface = { color: 0x2fe06a, metal: 0, rough: 0.4, glow: 1.0 };
  for (const [vx, vz, vr, vh] of vents) {
    for (let i = 0; i < 10; i++) {
      const p = (k: number): Vec3 => { const a = (k / 10) * Math.PI * 2; return [vx + Math.sin(a) * vr * 0.72, vh - 0.13, vz + Math.cos(a) * vr * 0.72]; };
      pools.tri([vx, vh - 0.1, vz], p(i), p(i + 1), hot, cool, cool, [0, 1, 0]);
    }
  }
  addFacets(b, 'gas', pools);
  return b.build({ fit: 1.5, height: 0.6, radius: 1 }, (p, s) => {
    p.gas.y = Math.sin(s.time * 1.6 + s.seed * 6) * 0.025;
  });
}

/** Destructible pile for one tile. Blocky slabs reach the tile edge so neighbours lock together. */
export function rocks(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const paint = weather({ dark: 0x3f362d, light: 0x85755f, soil: 0x3a3027, cover: 0x71624e, coverLight: 0x958468, covered: 0.3, wear: 0.8 }, 6);
  for (const [at, rx, ry, rz, seed] of [
    [[-0.2, 0.1, -0.18], 0.38, 0.76, 0.38, 3], [[0.25, 0.08, -0.22], 0.31, 0.64, 0.34, 11], [[0.2, 0.05, 0.24], 0.37, 0.48, 0.31, 18],
    [[-0.27, 0.05, 0.27], 0.29, 0.38, 0.29, 22], [[0.04, 0.68, -0.12], 0.27, 0.27, 0.23, 27], [[0.32, 0.5, 0.12], 0.15, 0.14, 0.15, 31],
  ] as const) addRock(f, boulderPlanes(at, rx, ry, rz, seed, 5), paint, seed, { depth: 0.05, grain: 0.22 });
  addFacets(b, 'all', f);
  return b.build({ height: 1.0, radius: 0.5 });
}
