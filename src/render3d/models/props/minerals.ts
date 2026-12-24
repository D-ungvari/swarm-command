import { clamp01, Detail, ModelBuilder, smooth, type Model, type ModelFactory, type Vec3 } from '../../kit';
import { addBoulder, addCrystal, addFacets, Facets, random, type CrystalPaint, type RockPaint } from './propkit';

const BLUE: CrystalPaint = { deep: 0x0a3f9a, body: 0x1f86e8, rim: 0x4db8ff, glow: 0.45, rimGlow: 0.55 };
const BED: RockPaint = { base: 0x35363d, top: 0x565a66, edge: 0x7f8799, rough: 0.85 };

/** [base x, base z, lean x, lean z, height, radius], centre crystals first: outer ones are mined out first. */
type Shard = readonly [number, number, number, number, number, number];

function patch(shards: ReadonlyArray<Shard>, seed: number): Model {
  const b = new ModelBuilder();
  b.part('bed');
  const rnd = random(seed);
  const bed = new Facets();
  // Low, broken rock shelf the crystals grow from
  addBoulder(bed, [0, -0.02, 0], 0.62, 0.17, 0.36, seed, BED, 8);
  addBoulder(bed, [-0.52, -0.03, 0.06], 0.3, 0.14, 0.27, seed + 1, BED, 7);
  addBoulder(bed, [0.52, -0.02, -0.05], 0.3, 0.15, 0.28, seed + 2, BED, 7);
  addBoulder(bed, [0.2, -0.02, 0.32], 0.2, 0.11, 0.13, seed + 3, BED, 6);
  addFacets(b, 'bed', bed);
  // Buds that never disappear, half sunk into the rock
  const buds = new Facets();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd();
    const x = Math.cos(a) * (0.45 + rnd() * 0.25);
    const z = Math.sin(a) * (0.2 + rnd() * 0.14);
    addCrystal(buds, [x, 0.02, z], [x * 1.2, 0.16 + rnd() * 0.14, z * 1.25], 0.035 + rnd() * 0.02, seed * 10 + i, BLUE, 4);
  }
  addFacets(b, 'bed', buds);
  shards.forEach(([x, z, lx, lz, h, r], i) => {
    const base: Vec3 = [x, 0.02, z];
    b.part(`c${i}`, base, 'bed');
    const crystal = new Facets();
    addCrystal(crystal, base, [x + lx, h, z + lz], r, seed * 31 + i, BLUE, 6);
    // Companion shard leaning off the main one
    addCrystal(crystal, [x + lx * 0.2 + 0.05, 0.02, z + 0.06], [x + lx * 1.5 + 0.12, h * 0.5, z + lz + 0.16], r * 0.55, seed * 47 + i, BLUE, 5);
    addFacets(b, `c${i}`, crystal);
  });
  const names = shards.map((_, i) => `c${i}`);
  const n = names.length;
  return b.build({ height: 1.1, radius: 0.8 }, (p, s) => {
    // Outer crystals crumble first; a stump of the core stays until the patch is gone
    for (let i = 0; i < n; i++) {
      const left = smooth(clamp01(s.health * n * 1.08 - i * 0.98));
      const k = i === 0 ? 0.45 + left * 0.55 : left;
      const pose = p[names[i]];
      pose.sy = Math.max(0.02, k);
      pose.sx = pose.sz = Math.max(0.02, 0.35 + k * 0.65) * (k < 0.03 ? 0.05 : 1);
    }
  });
}

export const mineralA: ModelFactory = () => patch([
  [0.02, -0.04, 0.04, -0.06, 1.12, 0.15], [-0.26, 0.02, -0.12, 0.02, 0.9, 0.13], [0.3, 0.02, 0.14, 0.03, 0.84, 0.125],
  [0.12, 0.17, 0.08, 0.14, 0.58, 0.1], [-0.52, -0.05, -0.18, -0.05, 0.62, 0.11], [0.56, -0.08, 0.17, -0.08, 0.55, 0.1], [-0.2, 0.22, -0.08, 0.13, 0.42, 0.085],
], 3);

export const mineralB: ModelFactory = () => patch([
  [-0.18, -0.02, -0.1, -0.08, 1.05, 0.155], [0.16, -0.08, 0.12, -0.05, 0.96, 0.135], [0.42, 0.04, 0.2, 0.04, 0.66, 0.12],
  [-0.46, 0.05, -0.2, 0.05, 0.7, 0.115], [-0.02, 0.2, 0.02, 0.17, 0.52, 0.1], [0.62, -0.1, 0.13, -0.08, 0.4, 0.085],
], 8);

export const mineralC: ModelFactory = () => patch([
  [0.14, -0.05, 0.06, -0.09, 1.08, 0.145], [-0.1, 0.04, -0.08, 0.03, 0.88, 0.14], [0.42, -0.02, 0.16, 0.0, 0.78, 0.12], [-0.38, -0.06, -0.17, -0.08, 0.8, 0.12],
  [0.28, 0.2, 0.1, 0.13, 0.48, 0.09], [-0.6, 0.06, -0.15, 0.05, 0.45, 0.09], [-0.28, 0.24, -0.1, 0.1, 0.38, 0.08],
], 14);

/** Carried or spilled handful of the same crystal. */
export function mineralChunk(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const rnd = random(5);
  addCrystal(f, [0, 0, 0], [0.02, 0.24, -0.01], 0.055, 1, BLUE, 6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd() * 0.5;
    addCrystal(f, [Math.cos(a) * 0.04, 0.0, Math.sin(a) * 0.04], [Math.cos(a) * 0.13, 0.09 + rnd() * 0.09, Math.sin(a) * 0.13], 0.032, i + 9, BLUE, 5);
  }
  addBoulder(f, [0, 0, 0], 0.085, 0.045, 0.08, 4, { ...BED, detail: Detail.None }, 5, 0);
  addFacets(b, 'all', f);
  return b.build({ height: 0.25, radius: 0.15 });
}
