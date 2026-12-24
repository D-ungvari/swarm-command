import { ModelBuilder, noise3, S, type Model, type Surface, type Vec3 } from '../../kit';
import { addBoulder, addCrystal, addFacets, addSolid, BASALT, blendColor, boulderPlanes, Facets, fracture, random, ROCK, rod, type CrystalPaint, type Plane, type RockPaint } from './propkit';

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
  return b.build({ height: 0.6, radius: 1 }, (p, s) => {
    p.gas.y = Math.sin(s.time * 1.6 + s.seed * 6) * 0.025;
  });
}

/** Destructible pile for one tile. Blocky slabs reach the tile edge so neighbours lock together. */
export function rocks(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const paint: RockPaint = { base: 0x54483c, top: 0x8c7b64, edge: 0xb7a588 };
  addBoulder(f, [-0.19, 0.08, -0.17], 0.37, 0.74, 0.37, 3, paint, 6);
  addBoulder(f, [0.25, 0.06, -0.22], 0.3, 0.62, 0.32, 11, paint, 6);
  addBoulder(f, [0.2, 0.05, 0.24], 0.35, 0.46, 0.3, 18, paint, 6);
  addBoulder(f, [-0.27, 0.05, 0.27], 0.28, 0.36, 0.27, 22, paint, 6);
  addBoulder(f, [0.04, 0.68, -0.12], 0.27, 0.3, 0.23, 27, paint, 6);
  addBoulder(f, [0.32, 0.5, 0.12], 0.14, 0.14, 0.14, 31, paint, 4);
  addBoulder(f, [-0.28, 0.42, 0.2], 0.13, 0.13, 0.13, 36, paint, 4);
  addFacets(b, 'all', f);
  return b.build({ height: 1.0, radius: 0.5 });
}

export function boulderA(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  addBoulder(f, [0, 0.08, 0], 0.52, 0.6, 0.44, 5, ROCK, 14);
  addBoulder(f, [0.42, 0.08, 0.2], 0.25, 0.2, 0.22, 9, ROCK, 8);
  addBoulder(f, [-0.38, 0.05, 0.28], 0.17, 0.14, 0.15, 13, ROCK, 6);
  addBoulder(f, [0.12, 0.03, 0.46], 0.1, 0.08, 0.09, 17, ROCK, 5);
  addFacets(b, 'all', f);
  return b.build({ height: 0.7, radius: 0.6 });
}

/** Upright split outcrop. */
export function boulderB(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const tall = boulderPlanes([0, 0.08, 0], 0.46, 1.02, 0.38, 21, 12);
  const k = Math.hypot(1, 0.35, 0.5);
  for (const piece of fracture(tall, [[1 / k, 0.35 / k, 0.5 / k, 0.13]], 0.05)) addSolid(f, piece, ROCK, 21);
  addBoulder(f, [-0.36, 0.12, 0.2], 0.24, 0.28, 0.22, 25, ROCK, 8);
  addBoulder(f, [0.33, 0.06, 0.26], 0.19, 0.16, 0.17, 29, ROCK, 7);
  addFacets(b, 'all', f);
  return b.build({ height: 1.05, radius: 0.5 });
}

/** Dark crust broken open over a molten heart. */
export function lavaRock(): Model {
  const b = new ModelBuilder();
  b.part('all').part('heart', [0, 0.15, 0], 'all');
  const f = new Facets();
  const shell = boulderPlanes([0, 0.08, 0], 0.5, 0.52, 0.45, 34, 10);
  const cut = (x: number, y: number, z: number, d: number): Plane => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, d]; };
  for (const piece of fracture(shell, [cut(1, 0.2, 0.35, 0.06), cut(-0.3, 0.35, 1, 0.08), cut(0.5, 1.2, -0.6, 0.27)], 0.045)) addSolid(f, piece, BASALT, 3, 0.035);
  addBoulder(f, [0.45, 0.04, 0.26], 0.15, 0.13, 0.14, 7, BASALT, 4);
  addFacets(b, 'all', f);
  const hot = new Facets();
  addBoulder(hot, [0, 0.08, 0], 0.44, 0.45, 0.39, 34, { base: 0xff3a08, top: 0xff6a18, edge: 0xff4a10, glow: 1.3, detail: 0 }, 10, 0);
  addFacets(b, 'heart', hot);
  return b.build({ height: 0.55, radius: 0.5 }, (p, s) => {
    const k = 1 + Math.sin(s.time * 1.1 + s.seed * 6.3) * 0.015;
    p.heart.sx = p.heart.sy = p.heart.sz = k;
  });
}

const VIOLET: CrystalPaint = { deep: 0x3a1470, body: 0x8a3fd8, rim: 0xc78aff, glow: 0.35, rimGlow: 0.5 };
const ICE: CrystalPaint = { deep: 0x3f7fa8, body: 0x8fcbe6, rim: 0xd8f2ff, glow: 0.12, rimGlow: 0.16 };

function cluster(paint: CrystalPaint, bed: RockPaint, spikes: ReadonlyArray<readonly [number, number, number, number, number, number]>, seed: number, height: number): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  spikes.forEach(([x, z, tx, tz, h, r], i) => addCrystal(f, [x, -0.03, z], [tx, h, tz], r, seed + i * 7, paint, i < 2 ? 6 : 5));
  addBoulder(f, [0, -0.02, 0], 0.4, 0.14, 0.36, seed, bed, 8);
  addBoulder(f, [0.3, 0, 0.2], 0.17, 0.12, 0.15, seed + 1, bed, 6);
  addBoulder(f, [-0.3, 0, 0.16], 0.15, 0.13, 0.16, seed + 2, bed, 6);
  addFacets(b, 'all', f);
  return b.build({ height, radius: 0.45 });
}

export const crystalSpire = (): Model => cluster(VIOLET, { base: 0x2c2835, top: 0x4d465c, edge: 0x7a6f92 }, [
  [0, -0.03, 0.08, -0.12, 1.65, 0.17], [-0.17, 0.05, -0.4, 0.02, 1.05, 0.12], [0.18, 0.04, 0.42, 0.12, 0.88, 0.11],
  [0.02, 0.18, 0.05, 0.42, 0.55, 0.085], [-0.2, -0.16, -0.36, -0.36, 0.62, 0.08], [0.25, -0.14, 0.42, -0.28, 0.45, 0.07], [-0.26, 0.2, -0.42, 0.36, 0.32, 0.055],
], 40, 1.65);

export const iceShard = (): Model => cluster(ICE, { base: 0x7d93a3, top: 0xdfeaf0, edge: 0xffffff, rough: 0.55 }, [
  [0, 0, 0.2, -0.06, 0.95, 0.15], [-0.15, 0.06, -0.24, 0.1, 0.68, 0.12], [0.2, 0.08, 0.46, 0.2, 0.5, 0.09],
  [-0.05, 0.2, -0.12, 0.4, 0.38, 0.08], [-0.25, -0.12, -0.46, -0.2, 0.42, 0.075],
], 71, 0.95);

/** Fallen colony: snapped fluted column with a torn metal collar. */
export function ruinPillar(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  const stone: RockPaint = { base: 0x6d675d, top: 0x9c9484, edge: 0xbcb4a2, rough: 0.9 };
  const column = (r: number, y0: number, y1: number, cx: number, cz: number, slant: readonly [number, number, number]): Plane[] => {
    const planes: Plane[] = [[0, -1, 0, -y0]];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const x = Math.sin(a); const z = Math.cos(a); planes.push([x, 0, z, r + x * cx + z * cz]); }
    const l = Math.hypot(...slant);
    const [x, y, z] = [slant[0] / l, slant[1] / l, slant[2] / l];
    planes.push([x, y, z, x * cx + y * y1 + z * cz]);
    planes.push([-z * 0.8 - x * 0.3, Math.sqrt(Math.max(0, 1 - (z * 0.8 + x * 0.3) ** 2 - (x * 0.8) ** 2)), x * 0.8, y1 * 0.96 + r * 0.3]);
    return planes;
  };
  // Square plinth, stepped
  addSolid(f, [[1, 0, 0, 0.4], [-1, 0, 0, 0.4], [0, 0, 1, 0.4], [0, 0, -1, 0.4], [0, 1, 0, 0.14], [0, -1, 0, 0], [0.7, 0.2, 0.68, 0.48]], stone, 2, 0.05);
  addSolid(f, column(0.31, 0.12, 0.24, 0, 0, [0, 1, 0]), stone, 3, 0.05);
  addSolid(f, column(0.235, 0.22, 1.25, 0, 0, [0.5, 1, 0.3]), stone, 4, 0.04);
  addBoulder(f, [0.5, 0.1, 0.3], 0.2, 0.2, 0.17, 8, stone, 6);
  addBoulder(f, [-0.42, 0.04, 0.44], 0.11, 0.09, 0.12, 9, stone, 5);
  addBoulder(f, [0.22, 0.04, 0.56], 0.08, 0.07, 0.09, 10, stone, 4);
  addFacets(b, 'all', f);
  // Collar, reinforcement and one dead cable
  const metal = new Facets();
  const rust: RockPaint = { base: 0x4a3a30, top: 0x7a5a42, edge: 0xa08060, metal: 0.6, rough: 0.55, detail: 1 };
  addSolid(metal, column(0.262, 0.62, 0.74, 0, 0, [0.06, 1, 0.0]), rust, 6, 0.05);
  addFacets(b, 'all', metal);
  for (const [x, z, h, lean] of [[0.08, -0.08, 1.42, 0.08], [-0.09, -0.04, 1.52, -0.06], [-0.03, 0.09, 1.36, 0.03]] as const) {
    b.add('all', rod([x, 1.0, z], [x + lean, h, z + lean * 0.5], 0.014), S.steel);
  }
  return b.build({ height: 1.4, radius: 0.5 });
}
