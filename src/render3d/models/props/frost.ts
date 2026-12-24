import { Detail, ellipsoid, ModelBuilder, noise3, type Model, type Sdf, type Surface, type Vec3 } from '../../kit';
import { blade, sway, tuft, wood, type Leafage } from './foliage';
import { addCrystal, addFacets, boulderPlanes, Facets, random, shadeColor, type CrystalPaint, type Plane } from './propkit';
import { addRock, addStone, pile, shear, weather, type StoneLook } from './stone';

/** Frost: one wind has blown here for ages. Snow lies on one side of every dark stone and trails off behind it. */

const SLATE: StoneLook = { dark: 0x272d35, light: 0x5b6670, soil: 0x6f7e8d, cover: 0x74869a, coverLight: 0x9babbb, covered: 0.42, wind: [0.55, 0.15], coverRough: 0.7, wear: 0.3 };

/** Drift of snow in the lee: steep at the stone, thin at its tail. */
function drift(length: number, width: number, h: number, seed: number): Sdf {
  return (x, y, z) => {
    const along = (x + width * 0.9) / length;
    const wide = width * (1 - Math.max(0, along) * 0.75);
    const q = (z + noise3(x * 1.7 + seed, 0, 0) * 0.08) / Math.max(0.05, wide);
    const rise = along < 0 ? 0 : Math.min(1, along * 5) * Math.max(0, 1 - along) ** 1.2;
    return (y - h * rise * Math.max(0, 1 - q * q) + (Math.abs(q) > 1 || along < 0 || along > 1 ? 0.05 : 0)) * 0.75;
  };
}

const PAINT = weather(SLATE, 3);
const SNOWFIELD: StoneLook = { ...SLATE, dark: 0x7f90a2, light: 0xa0afbe };

export function driftRock(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  addRock(f, boulderPlanes([-0.22, 0.14, -0.05], 0.48, 0.66, 0.44, 6, 7), PAINT, 6, { depth: 0.08 });
  addRock(f, boulderPlanes([0.24, 0.06, 0.26], 0.28, 0.32, 0.25, 17, 6), PAINT, 17, { depth: 0.05 });
  addFacets(b, 'all', f);
  addStone(b, 'all', drift(1.75, 0.55, 0.3, 2), SNOWFIELD, { min: [-0.7, -0.02, -0.72], max: [1.3, 0.36, 0.72], cell: 0.11, relief: 0.03, seed: 3 });
  return b.build({ height: 0.8, radius: 0.75 });
}

/** Split slate, standing on edge like the pages of a book. */
export function slateFin(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  for (const [x, z, w, h, d, seed] of [[-0.28, 0, 0.13, 0.92, 0.46, 4], [-0.06, 0.06, 0.11, 0.74, 0.4, 9], [0.12, -0.04, 0.1, 0.56, 0.36, 15], [0.29, 0.05, 0.09, 0.32, 0.3, 19]] as const) {
    addRock(f, shear(boxPlanes([x, 0.05, z], w, h, d, seed), 0.24, 0), PAINT, seed, { depth: 0.05, chips: 0.8 });
  }
  addRock(f, boulderPlanes([-0.52, 0.04, 0.28], 0.2, 0.16, 0.18, 22, 5), PAINT, 22, { depth: 0.04 });
  addFacets(b, 'all', f);
  addStone(b, 'all', drift(1.8, 0.5, 0.24, 7), SNOWFIELD, { min: [-0.65, -0.02, -0.65], max: [1.35, 0.3, 0.65], cell: 0.11, relief: 0.03, seed: 8 });
  return b.build({ height: 1.0, radius: 0.7 });
}

/** Upright leaf of rock: two parallel faces and a broken outline. */
function boxPlanes(at: Vec3, w: number, h: number, d: number, seed: number): Plane[] {
  const rnd = random(seed);
  const plane = (x: number, y: number, z: number, k: number): Plane => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, (k + x * at[0] + y * at[1] + z * at[2]) / l]; };
  const j = (): number => (rnd() - 0.5) * 0.12;
  return [plane(1, j(), j(), w / 2), plane(-1, j(), j(), w / 2), plane(j(), 1, (rnd() - 0.5) * 0.9, h * 0.92), plane(0, -1, 0, 0.1), plane(j(), 0.1 + rnd() * 0.2, 1, d * 0.5), plane(j(), 0.1 + rnd() * 0.2, -1, d * 0.5),
    plane(0.1, 0.8, 0.9, h * 0.62 + d * 0.32), plane(0.1, 0.9, -0.8, h * 0.7 + d * 0.28)];
}

const ICE: CrystalPaint = { deep: 0x3a6684, body: 0x6f9db8, rim: 0xa9c9d9, glow: 0.05, rimGlow: 0.08 };

/** Ice pushed up by its own weight, in a collar of snow. */
export function iceBlades(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  ([[-0.1, 0, 0.12, -0.05, 0.92, 0.17], [0.16, 0.08, 0.34, 0.1, 0.62, 0.13], [-0.3, 0.1, -0.02, 0.16, 0.58, 0.12], [0.34, -0.1, 0.62, -0.12, 0.4, 0.1], [0.02, 0.26, 0.14, 0.44, 0.36, 0.1], [-0.42, -0.12, -0.3, -0.2, 0.3, 0.09]] as const)
    .forEach(([x, z, tx, tz, h, r], i) => addCrystal(f, [x, -0.04, z], [tx, h, tz], r, 71 + i * 7, ICE, 5));
  addFacets(b, 'all', f);
  addStone(b, 'all', pile(drift(1.4, 0.58, 0.16, 4), ellipsoid(-0.12, 0, 0.05, 0.52, 0.12, 0.4)), SNOWFIELD, { min: [-0.8, -0.02, -0.7], max: [0.98, 0.26, 0.7], cell: 0.11, relief: 0.03, seed: 5 });
  return b.build({ height: 0.85, radius: 0.6 });
}

const NEEDLES: Leafage = { deep: 0x101c1c, mid: 0x27403c, tip: 0x4d6a62 };
const SNOW: Surface = { color: 0x9fb0c0, metal: 0, rough: 0.75, detail: Detail.Stone };

/** Spruce: branches in drooping tiers, bent by the snow they carry. */
function spruce(seed: number, height: number, width: number, tiers: number, loaded: number): Model {
  const b = new ModelBuilder();
  const bark: Surface = { color: 0x33291f, metal: 0, rough: 0.95, detail: 4 };
  b.part('root').part('crown', [0, height * 0.2, 0], 'root');
  wood(b, 'root', [[0, -0.05, 0], [0.02, height * 0.5, 0], [0, height * 0.97, 0]], height * 0.05, 0.01, bark, 5, 3);
  const f = new Facets();
  const rnd = random(seed);
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers;
    const y = height * (0.2 + t * 0.76);
    const reach = width * (1 - t) ** 0.85 + 0.05;
    const n = Math.round(9 - t * 4);
    for (let i = 0; i < n; i++) {
      const yaw = ((i + (k % 2) * 0.5 + (rnd() - 0.5) * 0.35) / n) * 6.283;
      const l = reach * (0.85 + rnd() * 0.3);
      const pitch = -0.12 + t * 0.35 - rnd() * 0.12;
      const sy = Math.sin(yaw); const cy = Math.cos(yaw);
      const dim = 0.7 + t * 0.35 + rnd() * 0.15;
      blade(f, [0, y, 0], yaw, pitch, l, l * 0.5, 0.35, NEEDLES, 2, dim);
      for (const side of [1, -1]) {
        for (const [at, size] of [[0.35, 0.5], [0.62, 0.36]] as const) {
          blade(f, [sy * l * at, y + Math.sin(pitch - 0.1) * l * at, cy * l * at], yaw + side * 0.75, pitch - 0.1, l * size, l * 0.2, 0.3, NEEDLES, 1, dim);
        }
      }
      // Snow lies on the upper face, thickest half way out
      if (rnd() < loaded) {
        const y0 = y + 0.035; const w = l * 0.17;
        const p = (d: number, side: number, up: number): Vec3 => [sy * l * d + cy * w * side, y0 + Math.sin(pitch - 0.08) * l * d + up, cy * l * d - sy * w * side];
        const a = p(0.18, 0, 0); const left = p(0.55, 1, -0.02); const right = p(0.55, -1, -0.02); const top = p(0.5, 0, 0.05); const tip = p(0.95, 0, -0.05);
        const shaded: Surface = { ...SNOW, color: shadeColor(SNOW.color, 0.82) };
        f.tri(a, top, left, SNOW, SNOW, shaded); f.tri(a, right, top, SNOW, shaded, SNOW); f.tri(top, tip, left, SNOW, SNOW, shaded); f.tri(top, right, tip, SNOW, shaded, SNOW);
      }
    }
  }
  addFacets(b, 'root', f, { part: 'crown', from: height * 0.2, to: height * 1.4 });
  return b.build({ height, radius: width }, (p, s) => sway(p.crown, s, 0.025, 1));
}

export const snowSpruce = (): Model => spruce(6, 1.95, 0.62, 9, 0.75);
export const youngSpruce = (): Model => spruce(15, 1.2, 0.46, 6, 0.55);

/** Stiff winter stalks coming through the snow. */
export const frostStalks = (): Model => tuft(44, {
  blades: 24, radius: 0.24, height: 0.24, width: 0.02, spread: 0.6, look: { deep: 0x5b5a56, mid: 0x77736a, tip: 0x92928e, rough: 0.85 }, sway: 0.05,
});
