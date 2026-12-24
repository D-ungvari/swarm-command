import { blend, ellipsoid, limb, ModelBuilder, noise3, type Model, type Sdf, type Surface, type Vec3 } from '../../kit';
import { frond, leafBall, sway, tuft, wood, type Leafage } from './foliage';
import { addBoulder, addFacets, boulderPlanes, Facets, random } from './propkit';
import { addRock, addStone, scatter, shear, weather, type StoneLook } from './stone';

/** Verdant: a wood that takes everything back. Rounded ice-age stones under moss, broad crowns, ferns on fallen trunks. */

const STONE: StoneLook = { dark: 0x2e2c27, light: 0x77705f, soil: 0x33291f, cover: 0x29321a, coverLight: 0x4b522c, covered: 0.42, wear: 0.6 };
const PEBBLE = { base: 0x37332c, top: 0x5e584b };
const LEAF: Leafage = { deep: 0x141f10, mid: 0x334523, tip: 0x5f6c36 };
const FERN: Leafage = { deep: 0x1c2c12, mid: 0x3f5a26, tip: 0x71863f };
const BARK: Surface = { color: 0x3b2f25, metal: 0, rough: 0.95, detail: 4 };

function pebbles(b: ModelBuilder, n: number, from: number, to: number, seed: number, paint = PEBBLE): void {
  const f = new Facets();
  for (const [x, z, k] of scatter(n, from, to, seed)) addBoulder(f, [x, 0, z], 0.05 + k * 0.05, 0.035 + k * 0.03, 0.05 + k * 0.04, seed + k * 90, paint, 3, 0);
  addFacets(b, 'all', f);
}

const PAINT = weather(STONE, 4);

export function mossBoulder(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  addRock(f, boulderPlanes([-0.08, 0.12, -0.08], 0.56, 0.54, 0.46, 5, 7), PAINT, 5, { depth: 0.09 });
  addRock(f, boulderPlanes([0.46, 0.06, 0.22], 0.29, 0.26, 0.26, 9, 6), PAINT, 9, { depth: 0.06 });
  addRock(f, boulderPlanes([-0.46, 0.03, 0.36], 0.21, 0.17, 0.2, 13, 5), PAINT, 13, { depth: 0.045 });
  addFacets(b, 'all', f);
  pebbles(b, 7, 0.55, 0.85, 3);
  return b.build({ height: 0.66, radius: 0.7 });
}

/** Tilted beds of rock pushed out of the ground, with moss on their backs. */
export function mossLedge(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  addRock(f, shear(boulderPlanes([-0.1, 0.24, -0.2], 0.72, 0.3, 0.36, 21, 5), 0, 0.1, 0.42), PAINT, 21, { depth: 0.07 });
  addRock(f, shear(boulderPlanes([0.0, 0.06, 0.14], 0.66, 0.22, 0.28, 32, 5), 0, 0.1, 0.36), PAINT, 32, { depth: 0.06 });
  addRock(f, shear(boulderPlanes([0.24, -0.04, 0.42], 0.44, 0.17, 0.2, 7, 5), 0, 0, 0.28), PAINT, 7, { depth: 0.05 });
  addRock(f, boulderPlanes([-0.62, 0.02, 0.2], 0.2, 0.17, 0.2, 8, 5), PAINT, 8, { depth: 0.045 });
  addFacets(b, 'all', f);
  pebbles(b, 7, 0.6, 0.9, 7);
  return b.build({ height: 0.85, radius: 0.75 });
}

/** Broad crown in several rounds of leaves over a forked trunk. */
export function broadTree(): Model {
  const b = new ModelBuilder();
  b.part('root').part('crown', [0, 0.7, 0], 'root');
  wood(b, 'root', [[0, -0.06, 0], [0.04, 0.4, 0.02], [-0.02, 0.85, 0], [0.02, 1.3, 0]], 0.12, 0.05, BARK, 6, 5);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.4;
    wood(b, 'root', [[0, 0.16, 0], [Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15], [Math.cos(a) * 0.32, -0.04, Math.sin(a) * 0.32]], 0.06, 0.015, BARK, 4, 2);
  }
  const balls: ReadonlyArray<readonly [Vec3, number]> = [
    [[0.02, 1.5, -0.04], 0.44], [[0.42, 1.2, 0.12], 0.36], [[-0.4, 1.24, 0.14], 0.38], [[0.06, 1.16, 0.44], 0.36], [[0.16, 1.26, -0.42], 0.36], [[-0.3, 1.08, -0.34], 0.3],
  ];
  const f = new Facets();
  balls.forEach(([at, r], i) => leafBall(f, at, [r, r * 0.72, r], 92, 0.112, LEAF, 5 + i));
  addFacets(b, 'crown', f);
  for (const [at] of balls.slice(1)) wood(b, 'root', [[0, 0.75, 0], [at[0] * 0.5, 0.95, at[2] * 0.5], [at[0], at[1], at[2]]], 0.045, 0.02, BARK, 4, 3);
  return b.build({ height: 1.85, radius: 0.7 }, (p, s) => sway(p.crown, s, 0.018, 0.9));
}

/** Young tree: a tall, loose crown, to break up the round ones. */
export function slimTree(): Model {
  const b = new ModelBuilder();
  b.part('root').part('crown', [0, 0.5, 0], 'root');
  wood(b, 'root', [[0, -0.06, 0], [0.03, 0.6, 0.02], [-0.02, 1.2, 0.03], [0.02, 1.7, 0]], 0.075, 0.02, { ...BARK, color: 0x51473a }, 5, 5);
  const f = new Facets();
  const look: Leafage = { deep: 0x18240f, mid: 0x3f5029, tip: 0x757a42 };
  ([[0, 1.72, 0, 0.27], [0.13, 1.42, 0.09, 0.3], [-0.13, 1.18, -0.06, 0.33], [0.1, 0.9, -0.13, 0.27], [-0.03, 0.86, 0.17, 0.27]] as const)
    .forEach(([x, y, z, r], i) => leafBall(f, [x, y, z], [r, r * 0.85, r], 60, 0.108, look, 31 + i, 0.4));
  addFacets(b, 'crown', f);
  return b.build({ height: 1.95, radius: 0.42 }, (p, s) => sway(p.crown, s, 0.03, 1.2));
}

export function fernBed(): Model {
  const b = new ModelBuilder();
  b.part('all').part('top', [0, 0, 0], 'all');
  const f = new Facets();
  const rnd = random(31);
  for (const [cx, cz, n, size] of [[0, 0, 8, 0.5], [0.34, 0.2, 6, 0.36], [-0.26, 0.28, 5, 0.32]] as const) {
    for (let i = 0; i < n; i++) frond(f, [cx, 0, cz], ((i + rnd() * 0.6) / n) * 6.283, 1.05 - rnd() * 0.3, size * (0.8 + rnd() * 0.35), size * 0.3, 1.35, FERN, 5, 0.8 + rnd() * 0.35);
  }
  addFacets(b, 'all', f, { part: 'top', from: 0, to: 0.4 });
  return b.build({ height: 0.36, radius: 0.5 }, (p, s) => sway(p.top, s, 0.05, 1.5));
}

/** Rotting trunk, broken open at one end, under a coat of moss. */
export function fallenLog(): Model {
  const b = new ModelBuilder();
  b.part('all').part('top', [0, 0, 0], 'all');
  const trunk = blend(0.1, limb([-0.85, 0.16, 0.06], [0.7, 0.2, -0.08], 0.17, 0.2), limb([0.1, 0.2, -0.02], [0.34, 0.42, 0.24], 0.07, 0.04));
  const hollow = ellipsoid(0.86, 0.21, -0.1, 0.34, 0.125, 0.125);
  const shape: Sdf = (x, y, z) => Math.max(trunk(x, y, z) - Math.abs(noise3(x * 1.4, Math.atan2(y - 0.18, z) * 4, 3)) * 0.025, -hollow(x, y, z), x - 0.76 - noise3(0, y * 9, z * 9) * 0.08);
  addStone(b, 'all', shape, { dark: 0x261d15, light: 0x54432f, soil: 0x33291f, cover: 0x2a3020, coverLight: 0x474c30, covered: 0.3, wear: 0.3 }, { min: [-1.1, -0.02, -0.42], max: [0.95, 0.55, 0.42], cell: 0.06, relief: 0.02, seed: 6 });
  const f = new Facets();
  for (let i = 0; i < 6; i++) frond(f, [-0.45, 0.05, 0.2], i * 1.05, 0.95, 0.3, 0.1, 1.3, FERN, 4);
  addFacets(b, 'all', f, { part: 'top', from: 0.05, to: 0.4 });
  return b.build({ height: 0.45, radius: 0.7 }, (p, s) => sway(p.top, s, 0.05, 1.5));
}

/** Knee-high grass in uneven drifts, with a few pale flowers. */
export const meadowGrass = (): Model => tuft(52, {
  blades: 46, radius: 0.34, height: 0.24, width: 0.042, spread: 0.7, look: { deep: 0x29331a, mid: 0x38451f, tip: 0x48542a }, heads: { n: 5, color: 0x66654c, size: 0.03 },
});
