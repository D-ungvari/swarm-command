import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Vector3 } from 'three';
import { block, cylinder, lathe, ModelBuilder, placementMatrix, plate, S, type AnimState, type PartPose, type Placement, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';

/** Hull-building helpers shared by the Terran aircraft. */

type Pt = readonly [number, number, number];

/**
 * Hard-edged skin over rings of points (equal counts, convex rings). Every long edge gets a narrow
 * chamfer strip that the shader treats as worn metal, so big hulls keep crisp highlights.
 */
export function skin(rings: ReadonlyArray<ReadonlyArray<Pt>>, bevel = 0.012): BufferGeometry {
  if (skeleton.on) return stubShape(false);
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

/** Octagon of a station, starting at the inner top corner on the +X side and going down. */
function section({ z, w, top, bot, ct = [w * 0.4, (top - bot) * 0.3], cb = ct, x = 0 }: Station): Pt[] {
  return [
    [x + w - ct[0], top, z], [x + w, top - ct[1], z], [x + w, bot + cb[1], z], [x + w - cb[0], bot, z],
    [x - w + cb[0], bot, z], [x - w, bot + cb[1], z], [x - w, top - ct[1], z], [x - w + ct[0], top, z],
  ];
}

/** Fuselage: chamfered octagonal sections along Z. */
export function hull(stations: ReadonlyArray<Station>, bevel?: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  return skin(stations.map(section), bevel);
}

/** Four corners a, b, c, d of a flat face: `u` runs a to b, `v` runs a to d. */
export type Quad = readonly [Pt, Pt, Pt, Pt];
/** Faces of a hull on its +X side; 0 is the whole top and 4 the whole belly. */
export const enum Face { Top = 0, Shoulder = 1, Flank = 2, Chine = 3, Belly = 4 }

/** One face of a hull between station `i` and `i + 1`; u runs along the hull, v across the face. */
export function facet(stations: ReadonlyArray<Station>, i: number, face: Face): Quad {
  const a = section(stations[i]);
  const b = section(stations[i + 1]);
  const k = (face + 7) % 8;
  const n = (k + 1) % 8;
  return [a[k], b[k], b[n], a[n]];
}

export interface PlateOptions {
  /** Height above the face, gap between neighbours, chamfer width. */
  t?: number; gap?: number; bevel?: number;
  /** Shift of every second row, as a share of one plate; the ends are cut off. */
  stagger?: number;
  /** Which plates to make; default all. */
  keep?: (iu: number, iv: number) => boolean;
  /** Point the face looks away from; default the Z axis beside its centre. */
  from?: Pt;
}

/**
 * Raised armour plates laid over a face in a grid of `nu` by `nv`, 18 triangles each. This is the way to
 * break up a big hull surface: give neighbouring plates different surfaces, or leave some out.
 */
export function plates(quad: Quad, nu: number, nv: number, options: PlateOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { t = 0.012, gap = 0.008, bevel = t * 0.6, stagger = 0, keep, from } = options;
  const [a, b, c, d] = quad;
  const at = (u: number, v: number): Pt => [0, 1, 2].map((k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v) as unknown as Pt;
  const o = at(0.5, 0.5);
  const e = [b[0] + c[0] - a[0] - d[0], b[1] + c[1] - a[1] - d[1], b[2] + c[2] - a[2] - d[2]];
  const f = [d[0] + c[0] - a[0] - b[0], d[1] + c[1] - a[1] - b[1], d[2] + c[2] - a[2] - b[2]];
  const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
  const away = from ?? [0, 0, o[2]];
  const length = Math.hypot(n[0], n[1], n[2]) * (n[0] * (o[0] - away[0]) + n[1] * (o[1] - away[1]) + n[2] * (o[2] - away[2]) < 0 ? -1 : 1);
  const lu = Math.hypot(e[0], e[1], e[2]) / 2;
  const lv = Math.hypot(f[0], f[1], f[2]) / 2;
  const out: number[] = [];
  const edge: number[] = [];
  const face = (p: Pt[], isEdge: number): void => {
    const order = length < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const i of order) { out.push(...p[i]); edge.push(isEdge); }
  };
  for (let j = 0; j < nv; j++) {
    const shift = j % 2 ? stagger : 0;
    for (let i = shift > 0 ? -1 : 0; i < nu; i++) {
      if (keep && !keep(i, j)) continue;
      const u0 = Math.max(0, (i + shift) / nu);
      const u1 = Math.min(1, (i + 1 + shift) / nu);
      if (u1 - u0 < 0.02) continue;
      const ring = (inset: number, lift: number): Pt[] => {
        const mu = (gap / 2 + inset) / lu;
        const mv = (gap / 2 + inset) / lv;
        return ([[u0 + mu, j / nv + mv], [u1 - mu, j / nv + mv], [u1 - mu, (j + 1) / nv - mv], [u0 + mu, (j + 1) / nv - mv]] as const).map(([u, v]) => {
          const p = at(u, v);
          return [p[0] + (n[0] / length) * lift, p[1] + (n[1] / length) * lift, p[2] + (n[2] / length) * lift] as Pt;
        });
      };
      const low = ring(0, -0.002);
      const mid = ring(0, t - bevel);
      const top = ring(bevel, t);
      face(top, 0);
      for (let k = 0; k < 4; k++) {
        const m = (k + 1) % 4;
        face([low[k], low[m], mid[m], mid[k]], 0);
        face([mid[k], mid[m], top[m], top[k]], 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Flat plate drawn in plan: outline of [x, z] points, thickness along Y, centred. Wings, decks, roof armour. */
export function slab(outline: ReadonlyArray<readonly [number, number]>, t: number, bevel = t * 0.3): BufferGeometry {
  return plate(outline, t, bevel).rotateX(Math.PI / 2);
}

/** Guard rail along +Z from the origin: thin posts and two bars. */
export function railing(length: number, h: number, posts: number, r = 0.004): BufferGeometry {
  const post = block(r * 1.6, h, r * 1.6, { bevel: r * 0.3 });
  const bar = block(r * 1.4, r * 1.4, length, { bevel: r * 0.3 });
  return merge([
    ...Array.from({ length: posts }, (_, i) => [post, { at: [0, h / 2, (i / (posts - 1)) * length] as Vec3 }] as const),
    [bar, { at: [0, h, length / 2] }], [bar, { at: [0, h * 0.55, length / 2] }],
  ]);
}

/** Bundle of parallel pipes along Z with clamps, lying on y = 0. */
export function pipes(length: number, count: number, r: number, clamps = 3): BufferGeometry {
  const pipe = cylinder(r, r, length, 6, 0);
  const pitch = r * 2.3;
  return merge([
    ...Array.from({ length: count }, (_, i) => [pipe, { at: [(i - (count - 1) / 2) * pitch, r, 0] as Vec3, rot: AFT }] as const),
    ...Array.from({ length: clamps }, (_, i) => [
      block(count * pitch + r, r * 2.6, r * 1.6, { bevel: r * 0.4 }), { at: [0, r * 1.1, ((i + 0.5) / clamps - 0.5) * length] as Vec3 },
    ] as const),
  ]);
}

export interface Rib {
  x: number; y: number;
  /** Leading and trailing edge, thickness. */
  front: number; back: number; t: number;
}

/** Wing or fin panel: faceted aerofoil sections along X. */
export function wing(ribs: ReadonlyArray<Rib>, bevel = 0.008): BufferGeometry {
  if (skeleton.on) return stubShape(false);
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
  if (skeleton.on) return stubShape(false);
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
  const bit = new BoxGeometry(w, h, d);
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

/** Overlapping petals round the rim of a bell of radius `r`, open end facing -Y like `bell`. */
export function petals(r: number, h: number, count = 12): BufferGeometry {
  const petal = block(((Math.PI * 2 * r) / count) * 0.8, h, r * 0.09, { bevel: r * 0.025, taper: [0.82, 1] });
  return merge(Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return [petal, { at: [Math.sin(a) * r, 0, Math.cos(a) * r] as Vec3, rot: [-0.12, a, 0] as Vec3 }] as const;
  }));
}

/** Burning yellow exhaust of the heavy ships, for `engine`. */
export const HOT_GLOW: EngineGlow = {
  core: { color: 0xffd48a, metal: 0, rough: 0.5, glow: 3 },
  flame: { color: 0xff9a30, metal: 0, rough: 1, glow: 2 },
  mantle: { color: 0xff560c, metal: 0, rough: 1, glow: 1.3 },
};
/** With a `mantle` the plume cools from `core` at the nozzle over `flame` to `mantle` at its blunt end. */
export interface EngineGlow { core: Surface; flame: Surface; mantle?: Surface }

/** Outline of a flame, [radius, distance] as shares of its size. */
const PLUME = [[0.86, 0], [1, 0.1], [0.97, 0.22], [0.88, 0.36], [0.74, 0.52], [0.57, 0.68], [0.38, 0.83], [0.18, 0.95], [0, 1]] as const;

/** Flame of radius `r` and length `l` along -Y, in bands that cool towards the end. */
function plume(r: number, l: number, { core, flame, mantle = flame }: EngineGlow): Array<readonly [BufferGeometry, Surface]> {
  const band = (from: number, to: number): BufferGeometry => lathe(PLUME.slice(from, to + 1).map(([w, d]): [number, number] => [w * r, -d * l]).reverse(), 12);
  const between = (a: Surface, b: Surface): Surface => ({
    ...a, color: new Color(a.color).lerp(new Color(b.color), 0.5).getHex(), glow: ((a.glow ?? 0) + (b.glow ?? 0)) / 2,
  });
  return [[band(0, 1), core], [band(1, 3), between(core, flame)], [band(3, 4), flame], [band(4, 6), between(flame, mantle)], [band(6, 8), mantle]];
}

/**
 * Engine facing -Z: bell, inner ring, hot core, plus a flame in its own part so it can grow with speed.
 */
export function engine(
  b: ModelBuilder, part: string, flame: string, at: Vec3, r: number, h: number, mirror?: readonly [string, string],
  shell: Surface = S.steel, glow: EngineGlow = { core: S.thruster, flame: FLAME },
): void {
  const m = mirror?.[0];
  const [x, y, z] = at;
  b.add(part, bell(r, h), shell, { at, rot: AFT }, m);
  b.add(part, cylinder(r * 0.66, r * 0.66, h * 0.06, 14, 0), glow.core, { at: [x, y, z - h * 0.17], rot: AFT }, m);
  b.add(part, lathe([[r * 0.95, -0.05 * h], [r * 1.06, -0.05 * h], [r * 1.06, 0.05 * h], [r * 0.95, 0.05 * h]], 18, true), S.gunmetal, { at: [x, y, z + h * 0.12], rot: AFT }, m);
  const plumes: Array<readonly [BufferGeometry, Surface]> = glow.mantle
    ? plume(r * 0.6, r * 1.9, glow)
    : [[lathe([[0, -r * 1.5], [r * 0.14, -r * 1.38], [r * 0.32, -r * 1.0], [r * 0.5, -r * 0.5], [r * 0.56, -r * 0.15], [r * 0.4, 0]], 12), glow.flame]];
  for (const [geometry, surface] of plumes) b.add(flame, geometry, surface, { at: [x, y, z - h * 0.2], rot: AFT }, mirror?.[1]);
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
  if (skeleton.on) return stubShape(false);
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
