import { clamp01, Detail, ModelBuilder, smooth, type Model, type Surface, type Vec3 } from '../../kit';
import { addBoulder, addCrystal, addFacets, blendColor, Facets, random, solid, type CrystalPaint, type Plane, type RockPaint } from './propkit';

const BLUE: CrystalPaint = { deep: 0x0a3f9a, body: 0x1f86e8, rim: 0x4db8ff, glow: 0.45, rimGlow: 0.55 };
const BED: RockPaint = { base: 0x2c2f38, top: 0x4a5060, edge: 0x76829a, rough: 0.85 };

/** From the root, where the light does not come out again, to the tip. */
const DEPTHS: ReadonlyArray<readonly [number, number]> = [[0, 0x061460], [0.3, 0x0a37a6], [0.65, 0x1468dc], [1, 0x38a0fa]];
function depth(t: number): number {
  for (let i = 1; i < DEPTHS.length; i++) {
    if (t <= DEPTHS[i][0] || i === DEPTHS.length - 1) return blendColor(DEPTHS[i - 1][1], DEPTHS[i][1], (t - DEPTHS[i - 1][0]) / (DEPTHS[i][0] - DEPTHS[i - 1][0]));
  }
  return DEPTHS[0][1];
}

/**
 * A grown crystal: six unequal sides that widen a little upward and a point of broad and narrow slants, one of them much larger than
 * the others. Without `edges` it is a small one, of a third of the triangles. Every side is dark at the root and light at the tip, some hold more light than their neighbours, and the edges shine.
 */
function addGem(out: Facets, base: Vec3, height: number, r: number, lean: readonly [number, number], seed: number, edges: boolean): void {
  const rnd = random(seed);
  const planes: Plane[] = [];
  const turn = rnd() * 6.28;
  for (let i = 0; i < 6; i++) {
    const a = turn + ((i + (rnd() - 0.5) * 0.45) / 6) * Math.PI * 2;
    const flare = -0.1 - rnd() * 0.05;
    const l = Math.hypot(1, flare);
    planes.push([Math.cos(a) / l, flare / l, Math.sin(a) / l, (r * (0.74 + rnd() * 0.36)) / l]);
  }
  // The great slant looks toward the camera or beside it
  const front = 0.5 + rnd() * 2.1;
  for (let i = 0; i < 4; i++) {
    const a = front + i * 1.57 + (rnd() - 0.5) * 0.5;
    const steep = i === 0 ? 1.0 : 0.42 + rnd() * 0.3;
    const l = Math.hypot(1, steep);
    planes.push([Math.cos(a) / l, steep / l, Math.sin(a) / l, (height * (i === 0 ? 0.9 : 1) * steep) / l]);
  }
  planes.push([0, -1, 0, 0.05]);
  const place = (x: number, y: number, z: number): Vec3 => [base[0] + x + lean[0] * y, base[1] + y, base[2] + z + lean[1] * y];
  const glass = (color: number, glow: number): Surface => ({ color, metal: 0.18, rough: 0.14, glow });
  solid(planes, (polygon, n) => {
    if (n[1] < -0.9) return;
    let cx = 0; let cy = 0; let cz = 0;
    for (const p of polygon) { cx += p[0]; cy += p[1]; cz += p[2]; }
    cx /= polygon.length; cy /= polygon.length; cz /= polygon.length;
    const light = 0.7 + rnd() * 0.6 + Math.max(0, n[1]) * 0.35;
    const tone = (y: number, k: number): number => blendColor(0x02081e, depth(clamp01(y / height)), Math.min(1, light * k * 0.86));
    // A cloud of light somewhere inside the pane, not in its middle
    const at: Vec3 = [cx, cy + (rnd() - 0.35) * height * 0.22, cz];
    const slide = (at[0] - cx) * n[0] + (at[1] - cy) * n[1] + (at[2] - cz) * n[2];
    const heart = place(at[0] - n[0] * slide, at[1] - n[1] * slide, at[2] - n[2] * slide);
    const cloud = glass(tone(at[1] + height * 0.1, 0.72), 0.16 * light);
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i]; const q = polygon[(i + 1) % polygon.length];
      const inner = (v: readonly number[]): Vec3 => [v[0] + (cx - v[0]) * 0.13, v[1] + (cy - v[1]) * 0.07, v[2] + (cz - v[2]) * 0.13];
      const pi = inner(p); const qi = inner(q);
      const shine = (y: number): Surface => glass(blendColor(depth(clamp01(y / height + 0.12)), 0x9adcff, clamp01(y / height) * 0.55), 0.1 + clamp01(y / height) * 0.38);
      if (!edges) { out.tri(place(p[0], p[1], p[2]), place(q[0], q[1], q[2]), heart, shine(p[1]), shine(q[1]), cloud); continue; }
      const a = place(pi[0], pi[1], pi[2]); const b = place(qi[0], qi[1], qi[2]);
      out.tri(a, b, heart, glass(tone(p[1], 1), 0.1 + 0.2 * light * clamp01(p[1] / height)), glass(tone(q[1], 1), 0.1 + 0.2 * light * clamp01(q[1] / height)), cloud);
      out.tri(place(p[0], p[1], p[2]), place(q[0], q[1], q[2]), b, shine(p[1]), shine(q[1]), shine(q[1]));
      out.tri(place(p[0], p[1], p[2]), b, a, shine(p[1]), shine(q[1]), shine(p[1]));
    }
  });
}

/** A field covers 2x1 tiles: how much wider it stands than the crystals are laid out here. */
const SPREAD = 1.22;
/** [base x, base z, height, radius], the heart of the patch first: the outer ones are mined out first. */
const GEMS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.0, -0.06, 1.0, 0.13], [-0.27, 0.0, 0.86, 0.118], [0.29, -0.02, 0.82, 0.115], [0.1, 0.17, 0.56, 0.095],
  [-0.52, -0.05, 0.64, 0.1], [0.55, 0.02, 0.6, 0.095], [-0.2, 0.22, 0.44, 0.082], [0.36, 0.22, 0.38, 0.075],
].map(([x, z, h, r]) => [x * SPREAD, z, h, r]);

/** A number from 0 to 1 that belongs to one patch and one question about it. */
const pick = (seed: number, question: number): number => { const v = Math.sin(seed * 97 * 12.9898 + question * 78.233) * 43758.5453; return v - Math.floor(v); };

/**
 * A mineral patch. No two look alike: `seed` moves, turns, leans and stretches every crystal by itself, so that a whole mineral line is
 * drawn as one model. `alt`: a big patch, with taller crystals. As `health` falls they are broken off one after another down to stumps.
 */
export function minerals(): Model {
  const b = new ModelBuilder();
  b.part('bed');
  const bed = new Facets();
  // Low, broken rock shelf the crystals grow from
  addBoulder(bed, [0, -0.02, 0], 0.62 * SPREAD, 0.15, 0.36, 3, BED, 7);
  addFacets(b, 'bed', bed);
  const lumps: ReadonlyArray<readonly [number, number, number, number, number]> = [[-0.52, 0.06, 0.3, 0.13, 0.27], [0.52, -0.05, 0.3, 0.14, 0.28], [0.16, 0.3, 0.22, 0.1, 0.14]];
  lumps.forEach(([along, z, rx, ry, rz], i) => {
    const x = along * SPREAD;
    b.part(`lump${i}`, [x, 0, z], 'bed');
    const lump = new Facets();
    addBoulder(lump, [x, -0.02, z], rx, ry, rz, 4 + i, BED, 5);
    // Buds that never disappear, half sunk into the rock
    const rnd = random(i + 2);
    for (let k = 0; k < 2; k++) {
      const a = rnd() * 6.28;
      const px = x + Math.cos(a) * rx * 0.65; const pz = z + Math.sin(a) * rz * 0.65;
      addCrystal(lump, [px, 0.02, pz], [px + Math.cos(a) * 0.1, 0.15 + rnd() * 0.12, pz + Math.sin(a) * 0.1], 0.04 + rnd() * 0.02, i * 10 + k, BLUE, 4);
    }
    addFacets(b, `lump${i}`, lump);
  });
  GEMS.forEach(([x, z, h, r], i) => {
    b.part(`c${i}`, [x, 0.02, z], 'bed');
    const gem = new Facets();
    addGem(gem, [x, 0.02, z], h, r, [x * 0.34, z * 0.34 - 0.03], i * 13 + 5, i < 3);
    // A twin leaning off the larger ones
    if (i < 4) {
      const side = x > 0.05 ? 1 : -1;
      addCrystal(gem, [x + side * r * 0.5, 0.02, z + r * 0.4], [x + side * (r + 0.12) + x * 0.3, h * (0.38 + (i % 3) * 0.08), z + r + 0.1], r * 0.5, i * 7 + 47, BLUE, 5);
    }
    addFacets(b, `c${i}`, gem);
  });
  const names = GEMS.map((_, i) => `c${i}`);
  const n = names.length;
  return b.build({ height: 1.1, radius: 1 }, (p, s) => {
    const { seed } = s;
    // The tallest stands left, right or in the middle, and some patches are broad where others are steep
    const summit = (pick(seed, 1) - 0.5) * 0.9;
    const steep = 0.35 + pick(seed, 2) * 0.55;
    const size = 0.82 + s.alt * 0.2;
    for (let i = 0; i < 3; i++) {
      const lump = p[`lump${i}`];
      lump.ry = pick(seed, 90 + i) * 6.28;
      lump.sy = 0.75 + pick(seed, 95 + i) * 0.7;
      lump.x = (pick(seed, 98 + i) - 0.5) * 0.12;
    }
    for (let i = 0; i < n; i++) {
      const pose = p[names[i]];
      const q = 10 + i * 7;
      const [gx, gz, gh] = GEMS[i];
      const x = gx + (pick(seed, q) - 0.5) * 0.2;
      const z = gz + (pick(seed, q + 1) - 0.5) * 0.14;
      // What the outline of this patch asks of a crystal in this place
      const wanted = (1.2 - Math.abs(x / SPREAD - summit) * steep * 1.25) * (z > 0.1 ? 0.55 : 1) * (0.82 + pick(seed, q + 2) * 0.36);
      const tall = Math.max(0.55, Math.min(1.3, wanted / gh)) * size;
      const wide = (0.82 + pick(seed, q + 3) * 0.36) * (0.9 + s.alt * 0.1);
      // Broken off one after another, the heart of the patch last
      const left = smooth(clamp01(s.health * n * 1.06 - i * 0.98));
      const stands = i === 0 ? 0.45 + left * 0.55 : 0.1 + left * 0.9;
      pose.x = x - gx; pose.z = z - gz;
      pose.ry = (pick(seed, q + 4) - 0.5) * 1.1;
      pose.rz = -(x - gx) * 0.9 + (pick(seed, q + 5) - 0.5) * 0.24;
      pose.rx = (pick(seed, q + 6) - 0.4) * 0.22;
      pose.sy = tall * stands;
      pose.sx = pose.sz = wide * (0.72 + left * 0.28);
    }
  });
}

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
