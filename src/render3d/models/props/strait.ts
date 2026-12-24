import { ellipsoid, horn, ModelBuilder, type Model, type Surface, type Vec3 } from '../../kit';
import { frond, sway, tuft, type Leafage } from './foliage';
import { addBoulder, addFacets, addSolid, Facets, random, type Plane } from './propkit';
import { addStone, pile, scatter } from './stone';

/** Strait: a coast of black basalt. Six-sided columns, stones ground round by the surf, palms and reeds in the wind. */

function column(x: number, z: number, r: number, top: number, turn: number, slope: readonly [number, number]): Plane[] {
  const planes: Plane[] = [[0, -1, 0, 0.05]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + turn;
    planes.push([Math.sin(a), 0, Math.cos(a), r + Math.sin(a) * x + Math.cos(a) * z]);
  }
  const l = Math.hypot(slope[0], 1, slope[1]);
  planes.push([slope[0] / l, 1 / l, slope[1] / l, (slope[0] * x + top + slope[1] * z) / l]);
  return planes;
}

/** Organ pipes of basalt, broken off at different heights. */
export function basaltColumns(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const rnd = random(19);
  const r = 0.145;
  for (let j = -3; j <= 3; j++) {
    for (let i = -3; i <= 3; i++) {
      const x = (i + (j & 1) * 0.5) * r * 2.02; const z = j * r * 1.75;
      const d = Math.hypot(x / 0.8, (z + 0.08) / 0.6);
      if (d > 1 + rnd() * 0.1) continue;
      const top = Math.max(0.1, (1 - d ** 1.6) * 0.95 + (rnd() - 0.4) * 0.34 - z * 0.18);
      const shade = 0.8 + rnd() * 0.35;
      const mix = (c: number): number => { const k = (v: number): number => Math.min(255, Math.round(v * shade)); return (k(c >> 16) << 16) | (k((c >> 8) & 255) << 8) | k(c & 255); };
      addSolid(f, column(x, z, r * 0.97, top, (rnd() - 0.5) * 0.12, [(rnd() - 0.5) * 0.3, (rnd() - 0.6) * 0.3]), { base: mix(0x23282b), top: mix(0x474f4e), edge: mix(0x656f6c), rough: 0.72 }, i * 7 + j, 0.09);
    }
  }
  for (const [x, z, k] of scatter(8, 0.75, 1.0, 4)) addBoulder(f, [x, 0, z * 0.8], 0.08 + k * 0.08, 0.06 + k * 0.05, 0.08 + k * 0.05, k * 70, { base: 0x23282b, top: 0x565f5d, rough: 0.7 }, 4, 0.06);
  addFacets(b, 'all', f);
  return b.build({ height: 1.05, radius: 0.75 });
}

/** Surf-worn stones, wet at the foot. */
export function shoreStones(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const rnd = random(3);
  const stones = [[-0.2, 0.1, -0.12, 0.44, 0.32], [0.36, 0.06, 0.02, 0.32, 0.23], [0.02, 0.04, 0.38, 0.27, 0.19], [-0.54, 0.03, 0.26, 0.21, 0.15], [0.6, 0.02, 0.34, 0.17, 0.12], [-0.02, 0.36, -0.02, 0.2, 0.13]] as const;
  const shape = pile(...stones.map(([x, y, z, r, h]) => ellipsoid(x, y, z, r, h, r * (0.7 + rnd() * 0.25))));
  addStone(b, 'all', shape, { dark: 0x272c2d, light: 0x545d5b, soil: 0x453c2e, cover: 0x3f4b3b, coverLight: 0x5c6550, covered: 0.32, rough: 0.6, wear: 0.15 }, { min: [-0.95, -0.02, -0.75], max: [0.95, 0.56, 0.8], cell: 0.065, relief: 0.02, seed: 3 });
  return b.build({ height: 0.5, radius: 0.7 });
}

const PALM: Leafage = { deep: 0x1c3020, mid: 0x3f5c39, tip: 0x687842 };

export function palm(): Model {
  const b = new ModelBuilder();
  b.part('root').part('crown', [0.22, 1.45, 0.05], 'root');
  const bark: Surface = { color: 0x5b5142, metal: 0, rough: 0.95, detail: 4 };
  const trunk: Vec3[] = [[-0.12, -0.05, 0], [-0.08, 0.4, 0.02], [0.05, 0.95, 0.03], [0.22, 1.45, 0.05]];
  b.add('root', horn(trunk, 0.085, 0.05, 6, 9), bark);
  const f = new Facets();
  const rnd = random(5);
  for (let i = 0; i < 11; i++) {
    const low = i % 3 === 2;
    frond(f, [0.22, 1.46, 0.05], i * 0.571 + rnd() * 0.25, low ? 0.15 : 0.62 + rnd() * 0.35, 0.86 + rnd() * 0.2, 0.3, low ? 1.3 : 1.75, PALM, 7, low ? 0.7 : 0.9 + rnd() * 0.25);
  }
  for (let i = 0; i < 4; i++) addBoulder(f, [0.22 + Math.cos(i * 1.7) * 0.08, 1.37, 0.05 + Math.sin(i * 1.7) * 0.08], 0.05, 0.055, 0.05, i, { base: 0x4a3a24, top: 0x6b5533 }, 3, 0);
  addFacets(b, 'crown', f);
  return b.build({ height: 1.75, radius: 0.6 }, (p, s) => sway(p.crown, s, 0.035, 1));
}

/** Two leaning trunks from one root. */
export function palmPair(): Model {
  const b = new ModelBuilder();
  b.part('root').part('crown', [0.42, 1.2, 0.1], 'root').part('low', [-0.4, 0.95, 0.12], 'root');
  const bark: Surface = { color: 0x544a3c, metal: 0, rough: 0.95, detail: 4 };
  b.add('root', horn([[0.02, -0.05, 0], [0.08, 0.4, 0.02], [0.22, 0.85, 0.05], [0.42, 1.2, 0.1]], 0.08, 0.048, 6, 8), bark);
  b.add('root', horn([[-0.04, -0.05, 0.02], [-0.1, 0.32, 0.03], [-0.22, 0.68, 0.08], [-0.4, 0.95, 0.12]], 0.07, 0.042, 6, 7), bark);
  const f = new Facets(); const g = new Facets();
  const rnd = random(12);
  for (let i = 0; i < 9; i++) frond(f, [0.42, 1.21, 0.1], i * 0.7 + rnd() * 0.25, 0.25 + rnd() * 0.6, 0.74 + rnd() * 0.18, 0.28, 1.6, PALM, 6, 0.8 + rnd() * 0.3);
  for (let i = 0; i < 8; i++) frond(g, [-0.4, 0.96, 0.12], i * 0.79 + rnd() * 0.25, 0.25 + rnd() * 0.6, 0.6 + rnd() * 0.16, 0.24, 1.6, PALM, 6, 0.75 + rnd() * 0.3);
  addFacets(b, 'crown', f); addFacets(b, 'low', g);
  return b.build({ height: 1.45, radius: 0.75 }, (p, s) => { sway(p.crown, s, 0.035, 1); sway(p.low, s, 0.04, 1.2); });
}

export const reeds = (): Model => tuft(71, {
  blades: 40, radius: 0.24, height: 0.6, width: 0.036, spread: 0.32, look: { deep: 0x25301e, mid: 0x4e5a35, tip: 0x8f8a58 }, heads: { n: 7, color: 0x5a4027, size: 0.06 }, sway: 0.09,
});

export const duneGrass = (): Model => tuft(37, {
  blades: 40, radius: 0.28, height: 0.22, width: 0.028, spread: 0.8, look: { deep: 0x2c3626, mid: 0x48563d, tip: 0x5b6748 }, sway: 0.09,
});

