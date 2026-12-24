import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { block, cylinder, lathe, ModelBuilder, placementMatrix, S, type AnimState, type PartPose, type Placement, type Surface, type Vec3 } from '../../kit';

/** Hull-building helpers shared by the Terran aircraft. */

type Pt = readonly [number, number, number];

/**
 * Hard-edged skin over rings of points (equal counts, convex rings). Every long edge gets a narrow
 * chamfer strip that the shader treats as worn metal, so big hulls keep crisp highlights.
 */
export function skin(rings: ReadonlyArray<ReadonlyArray<Pt>>, bevel = 0.012): BufferGeometry {
  const out: number[] = [];
  const edge: number[] = [];
  const cut = rings.map((ring) => {
    const n = ring.length;
    const points: Pt[] = [];
    const toward = (a: Pt, b: Pt): Pt => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const t = length < 1e-6 ? 0 : Math.min(0.4, bevel / length);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    };
    for (let i = 0; i < n; i++) {
      points.push(toward(ring[i], ring[(i + n - 1) % n]), toward(ring[i], ring[(i + 1) % n]));
    }
    return points;
  });
  const centre = (ring: ReadonlyArray<Pt>): Pt => {
    const c: [number, number, number] = [0, 0, 0];
    for (const p of ring) { c[0] += p[0] / ring.length; c[1] += p[1] / ring.length; c[2] += p[2] / ring.length; }
    return c;
  };
  const centres = cut.map(centre);
  const tri = (a: Pt, b: Pt, c: Pt, o: Pt, e: number): void => {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    const outward = nx * (a[0] - o[0]) + ny * (a[1] - o[1]) + nz * (a[2] - o[2]) >= 0;
    out.push(...a, ...(outward ? b : c), ...(outward ? c : b));
    edge.push(e, e, e);
  };
  for (let r = 0; r < cut.length - 1; r++) {
    const a = cut[r];
    const b = cut[r + 1];
    const o: Pt = [(centres[r][0] + centres[r + 1][0]) / 2, (centres[r][1] + centres[r + 1][1]) / 2, (centres[r][2] + centres[r + 1][2]) / 2];
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      const e = i % 2 === 0 ? 1 : 0;
      tri(a[i], a[j], b[j], o, e);
      tri(a[i], b[j], b[i], o, e);
    }
  }
  const inside = centre(centres);
  for (const r of [0, cut.length - 1]) {
    const ring = cut[r];
    for (let i = 0; i < ring.length; i++) tri(centres[r], ring[i], ring[(i + 1) % ring.length], inside, 0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.computeVertexNormals();
  return geometry;
}

export interface Station {
  z: number;
  /** Half width, top and bottom heights. */
  w: number; top: number; bot: number;
  /** Corner cuts [across, down] at the top and bottom. */
  ct?: readonly [number, number];
  cb?: readonly [number, number];
  x?: number;
}

/** Fuselage: chamfered octagonal sections along Z. */
export function hull(stations: ReadonlyArray<Station>, bevel?: number): BufferGeometry {
  return skin(stations.map(({ z, w, top, bot, ct = [w * 0.4, (top - bot) * 0.3], cb = ct, x = 0 }) => [
    [x + w - ct[0], top, z], [x + w, top - ct[1], z], [x + w, bot + cb[1], z], [x + w - cb[0], bot, z],
    [x - w + cb[0], bot, z], [x - w, bot + cb[1], z], [x - w, top - ct[1], z], [x - w + ct[0], top, z],
  ] as Pt[]), bevel);
}

export interface Rib {
  x: number; y: number;
  /** Leading and trailing edge, thickness. */
  front: number; back: number; t: number;
}

/** Wing or fin panel: faceted aerofoil sections along X. */
export function wing(ribs: ReadonlyArray<Rib>, bevel = 0.008): BufferGeometry {
  return skin(ribs.map(({ x, y, front, back, t }) => {
    const c = front - back;
    return [
      [x, y + t * 0.12, front], [x, y + t * 0.5, front - c * 0.24], [x, y + t * 0.42, back + c * 0.3], [x, y + t * 0.1, back],
      [x, y - t * 0.1, back], [x, y - t * 0.42, back + c * 0.3], [x, y - t * 0.5, front - c * 0.24], [x, y - t * 0.12, front],
    ] as Pt[];
  }), bevel);
}

/** Several placed copies of flat-shaded shapes as one shape. */
export function merge(items: ReadonlyArray<readonly [BufferGeometry, Placement]>): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const edges: number[] = [];
  const v = new Vector3();
  for (const [source, placement] of items) {
    const matrix = placementMatrix(placement);
    const geometry = (source.getIndex() ? source.toNonIndexed() : source.clone()).applyMatrix4(matrix);
    const p = geometry.getAttribute('position');
    const n = geometry.getAttribute('normal');
    const e = geometry.getAttribute('edge');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i); normal.push(v.x, v.y, v.z);
      edges.push(e ? e.getX(i) : 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edges), 1));
  return geometry;
}

/** Louvres lying in the XZ plane, `count` bars across the depth. */
export function louvres(w: number, d: number, count: number, h = 0.02): BufferGeometry {
  const bar = block(w, h, (d / count) * 0.55, { bevel: h * 0.25 });
  return merge(Array.from({ length: count }, (_, i) => [bar, { at: [0, 0, ((i + 0.5) / count - 0.5) * d], rot: [0.35, 0, 0] }] as const));
}

/** Row of small boxes along Z: windows, bolts, rivets. */
export function row(w: number, h: number, d: number, count: number, step: number, axis: 0 | 1 | 2 = 2): BufferGeometry {
  // Two-sided slivers: a cheap 12-triangle box each
  const bit = block(w, h, d, { bevel: 0.001 });
  return merge(Array.from({ length: count }, (_, i) => {
    const o = (i - (count - 1) / 2) * step;
    return [bit, { at: [axis === 0 ? o : 0, axis === 1 ? o : 0, axis === 2 ? o : 0] as Vec3 }] as const;
  }));
}

/** Hollow engine bell along Y; the open, glowing end faces -Y. */
export function bell(r: number, h: number, segments = 18, flare = 1.12): BufferGeometry {
  return lathe([
    [0, -h * 0.1], [r * 0.72, -h * 0.12], [r * flare * 0.88, -h / 2], [r * flare, -h / 2],
    [r * flare, -h * 0.38], [r * 0.96, -h * 0.3], [r, -h * 0.1], [r, h * 0.3], [r * 0.82, h / 2], [0, h / 2],
  ], segments, true);
}

/** Rotates +Y shapes to face +Z, so a bell's open end faces -Z. */
export const AFT: Vec3 = [Math.PI / 2, 0, 0];

/**
 * Engine facing -Z: bell, inner ring, hot core, plus a flame in its own part so it can grow with speed.
 */
export function engine(b: ModelBuilder, part: string, flame: string, at: Vec3, r: number, h: number, mirror?: readonly [string, string], shell: Surface = S.steel): void {
  const m = mirror?.[0];
  const [x, y, z] = at;
  b.add(part, bell(r, h), shell, { at, rot: AFT }, m);
  b.add(part, cylinder(r * 0.66, r * 0.66, h * 0.06, 14, 0), S.thruster, { at: [x, y, z - h * 0.17], rot: AFT }, m);
  b.add(part, lathe([[r * 0.95, -0.05 * h], [r * 1.06, -0.05 * h], [r * 1.06, 0.05 * h], [r * 0.95, 0.05 * h]], 18, true), S.gunmetal, { at: [x, y, z + h * 0.12], rot: AFT }, m);
  b.add(flame, lathe([[0, -r * 1.5], [r * 0.14, -r * 1.38], [r * 0.32, -r * 1.0], [r * 0.5, -r * 0.5], [r * 0.56, -r * 0.15], [r * 0.4, 0]], 12), FLAME, { at: [x, y, z - h * 0.2], rot: AFT }, mirror?.[1]);
}

export const FLAME: Surface = { color: 0x2f86ff, metal: 0, rough: 1, glow: 1.9 };
/** Cockpit glazing with a hint of instrument light behind it. */
export const CANOPY: Surface = { color: 0x1c5a80, metal: 0.55, rough: 0.08, glow: 0.12 };
/** Light, slightly warm hull paint for markings and noses. */
export const PALE: Surface = { ...S.hull, color: 0xc3c8cc, metal: 0.35, rough: 0.5 };

/** Flame part along Z: short pilot light at rest, long when moving. */
export function burn(p: PartPose, s: AnimState, phase = 0): void {
  const flicker = 1 + Math.sin(s.time * 47 + phase) * 0.09 + Math.sin(s.time * 31 + phase * 2) * 0.07;
  p.sz = (0.65 + s.move * 0.65) * flicker * (1 - s.death);
  p.sx = p.sy = (0.8 + s.move * 0.25) * (1 - s.death * 0.9);
}

/** Shared flight motion: bob at rest, lean into turns, nose down with speed, tumble on death. */
export function fly(p: PartPose, s: AnimState, bank: number, pitch: number, bob = 0.03): void {
  const calm = 1 - s.move * 0.6;
  const phase = s.time * 1.5 + s.seed * 6.3;
  p.y = Math.sin(phase) * bob * calm;
  p.rz = Math.max(-0.5, Math.min(0.5, -s.turn * bank)) + Math.sin(phase * 0.63 + 1) * 0.025 * calm;
  p.rx = pitch * s.move + Math.sin(phase * 0.8) * 0.018 * calm;
  if (s.death > 0) {
    const d = s.death;
    p.y -= d * d * 1.5;
    p.rx += d * 0.6;
    p.rz += d * d * 1.3;
    p.ry = d * 1.6;
  }
}

/** Blink 0/1 for a light part: scale it away between flashes. */
export function blink(p: PartPose, time: number, period: number, on: number, offset = 0): void {
  const t = (time + offset) / period;
  const v = t - Math.floor(t) < on ? 1 : 0.01;
  p.sx = p.sy = p.sz = v;
}

/** Deck clutter: low boxes of varied size scattered over a w x d rectangle, sitting on y = 0. */
export function clutter(w: number, d: number, count: number, h: number, seed: number): BufferGeometry {
  let state = seed;
  const next = (): number => { state = (state * 16807 + 11) % 2147483647; return state / 2147483647; };
  for (let i = 0; i < 5; i++) next();
  return merge(Array.from({ length: count }, () => {
    const bw = w * (0.08 + next() * 0.2);
    const bd = d * (0.06 + next() * 0.16);
    const bh = h * (0.35 + next() * 0.65);
    return [block(bw, bh, bd, { bevel: Math.min(bw, bh, bd) * 0.18 }), { at: [(next() - 0.5) * (w - bw), bh / 2 - h * 0.1, (next() - 0.5) * (d - bd)] as Vec3 }] as const;
  }));
}
