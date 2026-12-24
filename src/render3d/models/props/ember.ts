import { Detail, ModelBuilder, noise3, type Model, type Surface, type Vec3 } from '../../kit';
import { tuft, wood } from './foliage';
import { addBoulder, addFacets, addSolid, boulderPlanes, Facets, fracture, random, type Plane } from './propkit';
import { addRock, addStone, pile, scatter, weather, type StoneLook } from './stone';

/** Ember: lava that has only just gone cold. Crusts split over what still glows, black glass, burnt trunks. */

const CRUST: StoneLook = { dark: 0x1d1a1c, light: 0x4a4447, soil: 0x221d1d, cover: 0x423b39, coverLight: 0x625a56, covered: 0.32, rough: 0.82, wear: 0.6 };
const PAINT = weather(CRUST, 5);

const cut = (x: number, y: number, z: number, d: number): Plane => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, d]; };

/** Burst crust. The glow sits deep in the cracks: a hint, never a light. */
export function crustRock(): Model {
  const b = new ModelBuilder();
  b.part('all').part('heart', [0, 0.1, 0], 'all');
  const f = new Facets();
  const shell = boulderPlanes([-0.04, 0.1, -0.05], 0.62, 0.5, 0.52, 34, 7);
  fracture(shell, [cut(1, 0.2, 0.35, 0.02), cut(-0.35, 0.3, 1, 0.1), cut(0.35, 1, -0.4, 0.36)], 0.05).forEach((piece, i) => addRock(f, piece, PAINT, 40 + i, { depth: 0.06 }));
  addRock(f, boulderPlanes([0.56, 0.04, 0.3], 0.25, 0.18, 0.21, 8, 6), PAINT, 8, { depth: 0.05 });
  addRock(f, boulderPlanes([-0.54, 0.02, 0.42], 0.17, 0.12, 0.15, 3, 5), PAINT, 3, { depth: 0.04 });
  addFacets(b, 'all', f);
  const hot = new Facets();
  addBoulder(hot, [-0.04, 0.08, -0.05], 0.5, 0.36, 0.42, 34, { base: 0x8a2006, top: 0xb8380c, glow: 0.5, detail: Detail.None }, 7, 0);
  addFacets(b, 'heart', hot);
  return b.build({ height: 0.6, radius: 0.7 }, (p, s) => { p.heart.sx = p.heart.sz = 1 + Math.sin(s.time * 0.9 + s.seed * 6.3) * 0.012; });
}

/** Frozen flow: rope-like folds of lava, stacked where it ran slower. */
export function ropeLava(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const fold = (cx: number, cz: number, r: number, h: number, seed: number) => (x: number, y: number, z: number): number => {
    const dx = x - cx; const dz = (z - cz) * 1.25;
    const q = Math.hypot(dx, dz) / r + noise3(x * 2 + seed, 0, z * 2) * 0.2;
    const ropes = Math.sin(q * 17 + noise3(x * 3, seed, z * 3) * 1.5) * 0.045;
    return (y - h * Math.sqrt(Math.max(0, 1 - q * q)) - ropes * (q < 1 ? 1 : 0) + (q > 1 ? (q - 1) * 0.6 : 0)) * 0.7;
  };
  const shape = pile(fold(-0.15, -0.1, 0.78, 0.4, 1), fold(0.35, 0.3, 0.52, 0.26, 5), fold(-0.55, 0.34, 0.38, 0.16, 8));
  addStone(b, 'all', shape, { ...CRUST, covered: 0.2, wear: 1.1, rough: 0.6 }, { min: [-1.05, -0.02, -0.9], max: [1.0, 0.56, 0.9], cell: 0.065, relief: 0.02, seed: 9 });
  return b.build({ height: 0.45, radius: 0.8 });
}

/** Blades of volcanic glass. */
export function obsidian(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const rnd = random(27);
  for (const [x, z, h, r, lean] of [[0, -0.05, 0.85, 0.17, 0.1], [-0.22, 0.08, 0.6, 0.14, -0.3], [0.24, 0.05, 0.52, 0.13, 0.42], [0.05, 0.22, 0.34, 0.11, 0.1], [-0.36, -0.12, 0.34, 0.1, -0.5], [0.4, 0.24, 0.24, 0.09, 0.6]] as const) {
    const planes: Plane[] = [[0, -1, 0, 0.05]];
    const turn = rnd() * 6;
    for (let i = 0; i < 5; i++) {
      const a = turn + ((i + rnd() * 0.6) / 5) * 6.283;
      const n: Vec3 = [Math.sin(a), 0.22 - lean * Math.sin(a), Math.cos(a)];
      const l = Math.hypot(...n);
      planes.push([n[0] / l, n[1] / l, n[2] / l, (n[0] * x + n[2] * z + r * (0.8 + rnd() * 0.4)) / l]);
    }
    const a = rnd() * 6;
    planes.push(cut(Math.sin(a) * 0.8, 1, Math.cos(a) * 0.8, 0));
    const last = planes[planes.length - 1];
    planes[planes.length - 1] = [last[0], last[1], last[2], last[0] * (x + lean * h) + last[1] * h + last[2] * z];
    addSolid(f, planes, { base: 0x20202a, top: 0x3d3d4b, edge: 0x7b7a8c, rough: 0.2, metal: 0.1, detail: Detail.None }, h * 40, 0.035);
  }
  for (const [x, z, k] of scatter(7, 0.4, 0.62, 6)) addBoulder(f, [x, 0, z], 0.05 + k * 0.05, 0.04, 0.05, k * 60, { base: 0x141217, top: 0x2f2c33, rough: 0.35, detail: Detail.None }, 3, 0);
  addFacets(b, 'all', f);
  return b.build({ height: 0.8, radius: 0.5 });
}

/** Burnt trunk, split by the heat, with a last glow in the break. */
export function charredTree(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const coal: Surface = { color: 0x2a2422, metal: 0, rough: 0.9, detail: Detail.Stone };
  wood(b, 'all', [[0, -0.05, 0], [0.04, 0.4, 0.03], [-0.03, 0.8, 0], [0.05, 1.15, 0.04]], 0.13, 0.055, coal, 7, 7);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.5;
    wood(b, 'all', [[0, 0.18, 0], [Math.cos(a) * 0.17, 0.05, Math.sin(a) * 0.17], [Math.cos(a + 0.3) * 0.38, -0.04, Math.sin(a + 0.3) * 0.38]], 0.06, 0.012, coal, 5, 3);
  }
  for (const [y, a, l, r] of [[0.62, 0.5, 0.42, 0.045], [0.86, 3.4, 0.36, 0.036], [1.02, 1.9, 0.26, 0.026]] as const) {
    wood(b, 'all', [[0, y, 0], [Math.cos(a) * l * 0.6, y + l * 0.2, Math.sin(a) * l * 0.6], [Math.cos(a) * l * 0.85, y + l * 0.75, Math.sin(a) * l * 0.85]], r, 0.008, coal, 5, 4);
  }
  // Splintered top
  const f = new Facets();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    const p: Vec3 = [0.05 + Math.cos(a) * 0.05, 1.1, 0.04 + Math.sin(a) * 0.05]; const q: Vec3 = [0.05 + Math.cos(a + 1) * 0.05, 1.1, 0.04 + Math.sin(a + 1) * 0.05];
    const top: Vec3 = [0.05 + Math.cos(a + 0.5) * 0.045, 1.2 + (i % 3) * 0.09, 0.04 + Math.sin(a + 0.5) * 0.045];
    f.tri(p, top, q, coal, coal, coal);
  }
  addBoulder(f, [0.05, 1.08, 0.04], 0.04, 0.06, 0.04, 3, { base: 0x8a2408, top: 0xa83a10, glow: 0.5, detail: Detail.None }, 4, 0);
  addFacets(b, 'all', f);
  return b.build({ height: 1.35, radius: 0.4 });
}

/** Burnt stubble, ash grey at the tips. */
export const ashStubble = (): Model => tuft(13, {
  blades: 30, radius: 0.26, height: 0.15, width: 0.026, spread: 0.7, look: { deep: 0x0f0d0d, mid: 0x262122, tip: 0x5d5452, rough: 0.95 }, sway: 0.02,
});
