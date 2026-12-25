import { ModelBuilder, type Model } from '../../kit';
import { addFacets, boulderPlanes, Facets } from './propkit';
import { addRock, weather } from './stone';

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
