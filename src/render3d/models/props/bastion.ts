import { block, Detail, ModelBuilder, S, tint, type Model, type Surface, type Vec3 } from '../../kit';
import { addBoulder, addFacets, addSolid, Facets, random, rod, type Plane } from './propkit';
import { scatter } from './stone';

/** Bastion: nothing grew here, it was built and then broken. Slabs of decking, torn girders, loose plates. */

const SLAB = { base: 0x393d42, top: 0x6b7077, edge: 0x8d939a, rough: 0.92 };

/** Slab with broken borders: a box turned by yaw and tilt, cut by extra planes. */
function slab(at: Vec3, w: number, h: number, d: number, yaw: number, tilt: number, seed: number): Plane[] {
  const rnd = random(seed);
  const cy = Math.cos(yaw); const sy = Math.sin(yaw); const ct = Math.cos(tilt); const st = Math.sin(tilt);
  const planes: Plane[] = [];
  const add = (x: number, y: number, z: number, k: number): void => {
    const l = Math.hypot(x, y, z);
    // Tilt round the slab's own long axis, then turn
    const y1 = y * ct - z * st; const z1 = y * st + z * ct;
    const n: Vec3 = [(x * cy + z1 * sy) / l, y1 / l, (-x * sy + z1 * cy) / l];
    planes.push([n[0], n[1], n[2], k / l + n[0] * at[0] + n[1] * at[1] + n[2] * at[2]]);
  };
  add(1, 0.05, rnd() * 0.3 - 0.15, w / 2); add(-1, 0.05, rnd() * 0.4 - 0.2, w / 2); add(0, 1, 0, h / 2); add(0, -1, 0, h / 2); add(rnd() * 0.3 - 0.15, 0.1, 1, d / 2); add(rnd() * 0.4 - 0.2, 0.1, -1, d / 2);
  add(1, 0, 0.9, (w + d) * 0.27); add(-1, 0.1, 0.7, (w + d) * 0.25); add(0.8, 0, -1, (w + d) * 0.26);
  return planes;
}

/** Collapsed decking: tilted slabs with bent bars sticking out. */
export function slabHeap(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  addSolid(f, slab([-0.12, 0.26, -0.1], 1.05, 0.13, 0.75, 0.4, 0.42, 3), SLAB, 3, 0.05);
  addSolid(f, slab([0.3, 0.14, 0.24], 0.7, 0.13, 0.55, -0.7, -0.2, 5), SLAB, 5, 0.06);
  addSolid(f, slab([-0.46, 0.09, 0.34], 0.44, 0.12, 0.36, 1.2, 0.12, 7), SLAB, 7, 0.07);
  addSolid(f, slab([0.12, 0.44, -0.2], 0.52, 0.11, 0.42, 1.9, -0.3, 9), SLAB, 9, 0.07);
  for (const [x, z, k] of scatter(12, 0.45, 0.85, 8)) addBoulder(f, [x, 0, z * 0.85], 0.05 + k * 0.07, 0.04 + k * 0.04, 0.05 + k * 0.05, k * 80, SLAB, 3, 0);
  addFacets(b, 'all', f);
  const rust = tint(S.steel, 0x5a4334, { rough: 0.8, metal: 0.4 });
  const rnd = random(4);
  for (let i = 0; i < 7; i++) {
    const x = -0.5 + i * 0.13; const y = 0.36 + rnd() * 0.12; const z = -0.42 - rnd() * 0.08;
    const mid: Vec3 = [x + 0.02, y + 0.1, z - 0.1];
    b.add('all', rod([x, y, z + 0.1], mid, 0.011, 4), rust);
    b.add('all', rod(mid, [x + (rnd() - 0.5) * 0.12, y + 0.16 + rnd() * 0.12, z - 0.12 - rnd() * 0.06], 0.01, 4), rust);
  }
  return b.build({ height: 0.62, radius: 0.75 });
}

/** Torn length of lattice girder. */
export function tornGirder(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const steel = tint(S.steel, 0x4b5259, { rough: 0.7, metal: 0.55 });
  const rust = tint(S.steel, 0x5c4638, { rough: 0.85, metal: 0.35 });
  const half = 0.13;
  const at = (t: number): Vec3 => [-1 + t * 1.9, 0.14 + Math.max(0, t - 0.55) ** 1.4 * 0.85, Math.max(0, t - 0.6) * 0.3];
  for (const [dy, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
    const points = [0, 0.3, 0.55, 0.78, 1 - (dy + dz) * 0.04];
    for (let i = 0; i < points.length - 1; i++) {
      const p = at(points[i]); const q = at(points[i + 1]);
      b.add('all', rod([p[0], p[1] + dy * half, p[2] + dz * half], [q[0], q[1] + dy * half, q[2] + dz * half], 0.034, 4), i === 3 ? rust : steel);
    }
  }
  for (let i = 0; i < 6; i++) {
    const p = at(i * 0.15); const q = at((i + 1) * 0.15); const s = i % 2 ? 1 : -1;
    b.add('all', rod([p[0], p[1] - half * s, p[2] + half], [q[0], q[1] + half * s, q[2] + half], 0.017, 4), steel);
    b.add('all', rod([p[0], p[1] + half, p[2] - half * s], [q[0], q[1] + half, q[2] + half * s], 0.017, 4), steel);
  }
  b.add('all', block(0.34, 0.03, 0.26, { bevel: 0.008 }), rust, { at: [-0.55, 0.02, 0.36], rot: [0, 0.5, 0.05] });
  return b.build({ height: 0.65, radius: 0.9 });
}

/** Flat litter of the deck: bent plates and bolts, low enough to walk over. */
export function deckScrap(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const plate: Surface = { color: 0x474e55, metal: 0.35, rough: 0.75, detail: Detail.Paint };
  const rnd = random(6);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4; const r = 0.08 + i * 0.055;
    b.add('all', block(0.1 + rnd() * 0.1, 0.012, 0.07 + rnd() * 0.07, { bevel: 0.004 }), plate, { at: [Math.cos(a) * r, 0.015, Math.sin(a) * r], rot: [(rnd() - 0.5) * 0.24, rnd() * 6, (rnd() - 0.5) * 0.24] });
  }
  const f = new Facets();
  for (const [x, z, k] of scatter(7, 0.1, 0.36, 5)) addBoulder(f, [x, 0, z], 0.025 + k * 0.03, 0.02 + k * 0.015, 0.03, k * 50, SLAB, 3, 0);
  addFacets(b, 'all', f);
  return b.build({ height: 0.06, radius: 0.35 });
}
