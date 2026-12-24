import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, ShapeUtils, Vector2 } from 'three';
import { block, cylinder, horn, lathe, S, TAU, tint, type BlockOptions, type ModelBuilder, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';

/** Shared construction kit for the Terran base: lofted hulls, fans, doors, vents, decals and pipework. */

export const T = {
  /** Clean light panel, for contrast next to team colour. */
  pale: tint(S.hull, 0xaab0b4, { metal: 0.45 }),
  /** Brightest paint: shell plates of the town hall, reflectors. */
  shell: tint(S.hull, 0xc9cdcf, { metal: 0.15, rough: 0.6, wear: 0.3 }),
  /** Mid-value structural metal. */
  mid: tint(S.steel, 0x4a5058),
  black: tint(S.frame, 0x0b0c0e, { metal: 0.3, rough: 0.85 }),
  window: tint(S.lightWarm, 0xff9c38, { glow: 1.15 }),
  windowBlue: tint(S.lightBlue, 0x2a9cff, { glow: 1.5 }),
  /** Amber signal light: this building is at work. */
  work: tint(S.lightWarm, 0xffa21c, { glow: 3 }),
  furnace: tint(S.lightWarm, 0xff6a1c, { glow: 1.5 }),
  weld: tint(S.lightBlue, 0x9fdcff, { glow: 5 }),
  mark: tint(S.hull, 0xd4d8da, { metal: 0.1, rough: 0.6 }),
  /** Polished rod of a hydraulic ram. */
  chrome: tint(S.steel, 0xb4bcc4, { metal: 0.95, rough: 0.2 }),
  /** Heat-stained engine bells and exhaust stubs. */
  burnt: tint(S.brass, 0x5e4a3c, { metal: 0.9, rough: 0.5 }),
} as const;

/** Local frame on one part: positions and yaw are relative to `origin`/`yaw`. */
export class Rig {
  constructor(readonly b: ModelBuilder, readonly part: string, readonly origin: Vec3 = [0, 0, 0], readonly yaw = 0) {}

  /** Same frame, different part. */
  on(part: string): Rig { return new Rig(this.b, part, this.origin, this.yaw); }

  frame(at: Vec3, yaw = 0): Rig { return new Rig(this.b, this.part, this.place(at), this.yaw + yaw); }

  place(at: Vec3): [number, number, number] {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return [this.origin[0] + at[0] * c + at[2] * s, this.origin[1] + at[1], this.origin[2] - at[0] * s + at[2] * c];
  }

  /** `mirror` adds a copy on the other side of the local X = 0 plane (the shape itself must be symmetric). */
  add(geometry: BufferGeometry, surface: Surface, at: Vec3 = [0, 0, 0], rot: Vec3 = [0, 0, 0], mirror = false, scale?: Vec3 | number): this {
    this.b.add(this.part, geometry, surface, { at: this.place(at), rot: [rot[0], rot[1] + this.yaw, rot[2]], scale });
    if (mirror) this.add(geometry, surface, [-at[0], at[1], at[2]], [rot[0], -rot[1], -rot[2]], false, scale);
    return this;
  }

  pipe(points: ReadonlyArray<Vec3>, r: number, surface: Surface, segments = 8): this {
    this.b.add(this.part, horn(points.map((p) => this.place(p)), r, r, segments, points.length * 3), surface);
    return this;
  }

  /** Straight round bar from `a` to `b`; `r1` is the radius at `b`. */
  strut(a: Vec3, b: Vec3, r: number, surface: Surface, segments = 8, r1 = r): this {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const length = Math.hypot(d[0], d[1], d[2]);
    return this.add(rod(r, length, segments, r1), surface, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [Math.acos(d[1] / length), Math.atan2(d[0], d[2]), 0]);
  }

  /** Hydraulic ram: dark barrel at `a`, collar, bright rod ending at `b`. */
  piston(a: Vec3, b: Vec3, r: number, barrel: Surface = S.gunmetal, share = 0.55): this {
    const at = (t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    this.strut(a, at(share), r, barrel, 8);
    this.strut(at(share - 0.05), at(share + 0.03), r * 1.25, S.steel, 8);
    return this.strut(at(share), b, r * 0.6, T.chrome, 6);
  }
}

export function radial(count: number, offset: number, fn: (angle: number, i: number) => void): void {
  for (let i = 0; i < count; i++) fn(offset + (i / count) * TAU, i);
}

/** [y, width, depth, corner cut, x offset, z offset] */
export type Layer = readonly [number, number, number, number, number?, number?];

/** Stack of cut-corner rectangles joined by flat faces. Short steps count as chamfers and get worn edges. */
export function loft(layers: ReadonlyArray<Layer>): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const rings = layers.map(([y, w, d, c, ox = 0, oz = 0]) => {
    const x = w / 2;
    const z = d / 2;
    return ([[-x + c, z], [x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c]] as const)
      .map(([px, pz]) => [px + ox, y, pz + oz]);
  });
  const out: number[] = [];
  const edge: number[] = [];
  const triangle = (a: number[], b: number[], c: number[], e: number): void => {
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-7) return;
    out.push(...a, ...b, ...c);
    edge.push(e, e, e);
  };
  for (let k = 0; k < rings.length - 1; k++) {
    const low = rings[k];
    const high = rings[k + 1];
    const step = Math.hypot(high[0][1] - low[0][1], high[0][2] - low[0][2]);
    const e = step < 0.075 ? 1 : 0;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      triangle(low[i], low[j], high[j], e);
      triangle(low[i], high[j], high[i], e);
    }
  }
  const top = rings[rings.length - 1];
  const bottom = rings[0];
  for (let i = 1; i < 7; i++) {
    triangle(top[0], top[i], top[i + 1], 0);
    triangle(bottom[0], bottom[i + 1], bottom[i], 0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

/**
 * A structure repeats the same small shapes dozens of times, and preparing a shape costs more than placing it. Shapes from here are
 * shared: never change one, clone it first. Moving one throws, because it would move the same shape in every other model too.
 */
const shapes = new Map<string, BufferGeometry>();
function shared(key: string, make: () => BufferGeometry): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  let shape = shapes.get(key);
  if (!shape) {
    // Enough for one structure; the next one starts afresh
    if (shapes.size > 400) shapes.clear();
    shapes.set(key, shape = make());
    // translate, rotate and scale all end here; a clone has the usual method again
    shape.applyMatrix4 = () => { throw new Error(`Shared shape ${key} was changed in place: clone it first`); };
  }
  return shape;
}

/** The kit's chamfered `block`, shared between repeated uses. */
export function box(w: number, h: number, d: number, options: BlockOptions = {}): BufferGeometry {
  return shared(`b${w},${h},${d},${options.bevel},${options.taper},${options.shear}`, () => block(w, h, d, options));
}

/** Cut-corner slab centred on its own height, with a chamfered top rim. */
export function slab(w: number, h: number, d: number, corner: number, bevel = 0.03, taper = 1): BufferGeometry {
  const t = taper;
  return shared(`s${w},${h},${d},${corner},${bevel},${t}`, () => loft([
    [-h / 2, w, d, corner],
    [h / 2 - bevel, w * t, d * t, corner * t],
    [h / 2, w * t - bevel * 2, d * t - bevel * 2, Math.max(0, corner * t - bevel * 0.6)],
  ]));
}

/** Plain box for tiny parts where a chamfer would never be seen (12 triangles). */
export function chip(w: number, h: number, d: number): BufferGeometry {
  return shared(`c${w},${h},${d}`, () => new BoxGeometry(w, h, d));
}

export function rod(r: number, h: number, segments = 6, rTop = r): BufferGeometry {
  return shared(`r${r},${h},${segments},${rTop}`, () => new CylinderGeometry(rTop, r, h, segments));
}

/** Cuts every corner of a closed [r, y] or [x, y] outline by `size`. */
export function chamfered(points: ReadonlyArray<readonly [number, number]>, size: number): [number, number][] {
  const out: [number, number][] = [];
  points.forEach((p, i) => {
    for (const q of [points[(i + points.length - 1) % points.length], points[(i + 1) % points.length]]) {
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const t = Math.min(size, length * 0.45) / length;
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
}

export interface ArcOptions {
  /** Chamfer at the two ends of the segment. */
  bevel?: number;
  /** Shade neighbouring faces of the outline as one curve where they meet at a shallow angle. */
  smooth?: boolean;
  /** Outline edges shorter than this count as chamfers and get worn paint. */
  chamfer?: number;
}

/**
 * Segment of a ring around Y: a closed [radius, y] outline swept over `span` radians, centred on +Z.
 * The way to build curved armour, dome petals and split rims with real thickness. A span of TAU has no ends.
 */
export function arc(outline: ReadonlyArray<readonly [number, number]>, span: number, segments: number, options: ArcOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const { bevel = 0.02, smooth = false, chamfer = 0.045 } = options;
  const n = outline.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1];
  const ring = area > 0 ? outline : [...outline].reverse();
  const closed = span > TAU - 1e-4;
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const index: number[] = [];
  const facing = ring.map((p, i) => {
    const q = ring[(i + 1) % n];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[1] - p[1]) / length, (p[0] - q[0]) / length, length] as const;
  });
  const blend = (i: number, j: number): readonly [number, number] => {
    const a = facing[i];
    const b = facing[(j + n) % n];
    if (!smooth || a[0] * b[0] + a[1] * b[1] < 0.8) return [a[0], a[1]];
    const x = a[0] + b[0];
    const y = a[1] + b[1];
    const l = Math.hypot(x, y);
    return [x / l, y / l];
  };
  let middle = 0;
  let centreY = 0;
  for (const p of ring) { middle += p[0] / n; centreY += p[1] / n; }
  const inset = closed ? 0 : bevel / Math.max(0.05, middle);
  const from = -span / 2 + inset;
  const step = (span - inset * 2) / segments;
  for (let i = 0; i < n; i++) {
    const low = ring[i];
    const high = ring[(i + 1) % n];
    const nLow = blend(i, i - 1);
    const nHigh = blend(i, i + 1);
    const worn = facing[i][2] < chamfer ? 1 : 0;
    const base = position.length / 3;
    for (let s = 0; s <= segments; s++) {
      const a = from + step * s;
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      position.push(sin * low[0], low[1], cos * low[0], sin * high[0], high[1], cos * high[0]);
      normal.push(sin * nLow[0], nLow[1], cos * nLow[0], sin * nHigh[0], nHigh[1], cos * nHigh[0]);
      edge.push(worn, worn);
      if (s < segments) {
        const k = base + s * 2;
        index.push(k, k + 2, k + 3, k, k + 3, k + 1);
      }
    }
  }
  if (!closed) {
    const shrunk = ring.map(([r, y]) => {
      const length = Math.hypot(r - middle, y - centreY) || 1;
      const t = Math.min(bevel / length, 0.4);
      return [r + (middle - r) * t, y + (centreY - y) * t] as const;
    });
    const caps = ShapeUtils.triangulateShape(shrunk.map(([r, y]) => new Vector2(r, y)), []);
    for (const side of [-1, 1]) {
      const inner = (side * (span - inset * 2)) / 2;
      const outer = (side * span) / 2;
      const flat = (a: readonly number[], b: readonly number[], c: readonly number[], worn: number): void => {
        const [p, q, r] = side > 0 ? [a, b, c] : [a, c, b];
        const ux = q[0] - p[0]; const uy = q[1] - p[1]; const uz = q[2] - p[2];
        const vx = r[0] - p[0]; const vy = r[1] - p[1]; const vz = r[2] - p[2];
        const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) return;
        const base = position.length / 3;
        position.push(...p, ...q, ...r);
        for (let k = 0; k < 3; k++) { normal.push(nx / l, ny / l, nz / l); edge.push(worn); index.push(base + k); }
      };
      const put = (p: readonly [number, number], a: number): number[] => [Math.sin(a) * p[0], p[1], Math.cos(a) * p[0]];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        flat(put(ring[i], inner), put(shrunk[i], outer), put(shrunk[j], outer), 1);
        flat(put(ring[i], inner), put(shrunk[j], outer), put(ring[j], inner), 1);
      }
      for (const [a, b, c] of caps) flat(put(shrunk[a], outer), put(shrunk[c], outer), put(shrunk[b], outer), 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(index);
  return geometry;
}

/** Row of slanted painted stripes lying flat, facing up. Two triangles each. */
export function stripes(w: number, d: number, count: number, slant = 0.7): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const pitch = w / count;
  const lean = d * slant;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + i * pitch;
    const clampX = (v: number): number => Math.min(w / 2, Math.max(-w / 2, v));
    const a = [clampX(x), 0, d / 2];
    const b = [clampX(x + pitch / 2), 0, d / 2];
    const c = [clampX(x + pitch / 2 + lean), 0, -d / 2];
    const e = [clampX(x + lean), 0, -d / 2];
    out.push(...a, ...b, ...c, ...a, ...c, ...e);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Yellow and black warning strip, a thin raised plate. Rotate with `rot` to put it on a wall. */
export function hazard(rig: Rig, at: Vec3, w: number, d: number, rot: Vec3 = [0, 0, 0], mirror = false): void {
  rig.add(chip(w, 0.016, d), S.hazard, at, rot, mirror);
  // Lift the paint along the strip's own normal
  const lift: Vec3 = [
    at[0] + Math.sin(rot[1]) * Math.sin(rot[0]) * 0.013, at[1] + Math.cos(rot[0]) * 0.013, at[2] + Math.cos(rot[1]) * Math.sin(rot[0]) * 0.013,
  ];
  rig.add(stripes(w, d, Math.max(3, Math.round(w / d / 1.1))), T.black, lift, rot, mirror);
}

/** Louvred vent lying flat, facing up. */
export function vent(rig: Rig, at: Vec3, w: number, d: number, slats: number, rot: Vec3 = [0, 0, 0], frame: Surface = S.steel, mirror = false): void {
  const local = (y: number, z: number): Vec3 => {
    const c = Math.cos(rot[0]);
    const s = Math.sin(rot[0]);
    const v = y * s + z * c;
    return [at[0] + v * Math.sin(rot[1]), at[1] + y * c - z * s, at[2] + v * Math.cos(rot[1])];
  };
  rig.add(box(w, 0.05, d, { bevel: 0.015 }), frame, at, rot, mirror);
  rig.add(chip(w * 0.86, 0.012, d * 0.84), T.black, local(0.025, 0), rot, mirror);
  for (let i = 0; i < slats; i++) {
    const z = ((i + 0.5) / slats - 0.5) * d * 0.8;
    rig.add(chip(w * 0.86, 0.012, (d * 0.8) / slats * 0.6), T.mid, local(0.038, z), [rot[0] + 0.45, rot[1], rot[2]], mirror);
  }
}

/** Shroud and dark well of a roof fan. The blades go on their own part with `fanBlades`. */
export function fanWell(rig: Rig, at: Vec3, r: number, surface: Surface = S.steel): void {
  rig.add(lathe([[r * 1.22, -0.04], [r * 1.22, 0.05], [r * 1.12, 0.09], [r * 1.0, 0.09], [r * 0.96, 0.02]], 20, true), surface, at);
  rig.add(rod(r, 0.02, 20), T.black, [at[0], at[1] + 0.005, at[2]]);
  radial(4, 0.4, (a) => rig.add(chip(0.05, 0.03, 0.07), S.gunmetal, [at[0] + Math.sin(a) * r * 1.17, at[1] + 0.08, at[2] + Math.cos(a) * r * 1.17], [0, a, 0]));
}

export function fanBlades(rig: Rig, at: Vec3, r: number, blades = 5, surface: Surface = T.pale): void {
  rig.add(cylinder(r * 0.2, r * 0.26, 0.06, 10), S.gunmetal, [at[0], at[1] + 0.06, at[2]]);
  radial(blades, 0, (a) => rig.add(chip(r * 0.34, 0.012, r * 0.72), surface, [at[0] + Math.sin(a) * r * 0.56, at[1] + 0.05, at[2] + Math.cos(a) * r * 0.56], [0, a, 0.4]));
}

/** Upright bay door facing local +Z at `at` (bottom centre). Dark recess, segmented shutter, frame and lintel lamps. */
export function bayDoor(rig: Rig, at: Vec3, w: number, h: number, options: { frame?: Surface; shutter?: Surface | null; segments?: number; depth?: number } = {}): void {
  const { frame = S.steel, shutter = T.mid, segments = 4, depth = 0.16 } = options;
  const f = rig.frame(at);
  const post = Math.min(0.16, w * 0.12);
  f.add(box(w, h, 0.04, { bevel: 0.005 }), T.black, [0, h / 2, -depth * 0.4]);
  f.add(box(post, h + 0.06, depth + 0.06, { bevel: 0.025, taper: [0.85, 0.8] }), frame, [w / 2 + post * 0.3, h / 2, 0], [0, 0, 0], true);
  f.add(box(w + post * 1.9, 0.14, depth + 0.1, { bevel: 0.03, taper: [0.95, 0.75] }), frame, [0, h + 0.05, 0]);
  f.add(box(w * 0.3, 0.03, 0.03, { bevel: 0.006 }), T.window, [0, h + 0.03, depth * 0.5 + 0.04]);
  if (shutter) {
    for (let i = 0; i < segments; i++) {
      const y = ((i + 0.5) / segments) * h;
      f.add(box(w * 0.94, (h / segments) * 0.88, 0.05, { bevel: 0.016 }), shutter, [0, y, -depth * 0.12]);
    }
  }
}

/** Flat lamp: housing plus lens facing up. */
export function lamp(rig: Rig, at: Vec3, surface: Surface, r = 0.035): void {
  rig.add(rod(r * 1.6, 0.04, 8, r * 1.35), S.gunmetal, at);
  rig.add(rod(r, 0.03, 8, r * 0.8), surface, [at[0], at[1] + 0.03, at[2]]);
}

export function antenna(rig: Rig, at: Vec3, h: number, tip?: Surface): void {
  rig.add(cylinder(0.035, 0.05, 0.08, 8), S.gunmetal, [at[0], at[1] + 0.04, at[2]]);
  rig.add(rod(0.018, h, 5, 0.007), S.steel, [at[0], at[1] + h / 2, at[2]]);
  rig.add(chip(0.1, 0.012, 0.012), S.steel, [at[0], at[1] + h * 0.62, at[2]]);
  rig.add(chip(0.07, 0.012, 0.012), S.steel, [at[0], at[1] + h * 0.76, at[2]]);
  if (tip) rig.add(chip(0.032, 0.05, 0.032), tip, [at[0], at[1] + h, at[2]]);
}

/** Parabolic dish opening toward local +Z, tilted up by `tilt`. */
export function dish(rig: Rig, at: Vec3, r: number, tilt: number, surface: Surface = T.shell, segments = 20): void {
  const face = Math.PI / 2 - tilt;
  const c = Math.cos(face);
  const s = Math.sin(face);
  const along = (d: number): Vec3 => [at[0], at[1] + d * c, at[2] + d * s];
  const bowl: [number, number][] = [];
  for (let i = 0; i <= 6; i++) bowl.push([(r * i) / 6, 0.34 * r * (i / 6) ** 2]);
  // Back shell, rim, then the inside of the bowl
  rig.add(lathe([...bowl.map(([x, y]) => [x, y - 0.03] as const), [r, 0.34 * r], ...bowl.slice(1).reverse().map(([x, y]) => [x * 0.97, y + 0.004] as const), [0, 0]], segments), surface, at, [face, 0, 0]);
  rig.add(lathe([[r * 0.97, 0.3 * r], [r * 1.04, 0.32 * r], [r * 1.04, 0.38 * r], [r * 0.97, 0.37 * r]], segments, true), S.steel, at, [face, 0, 0]);
  // Panel seams: a ring and spokes standing just proud of the bowl
  const up = (radius: number): number => 0.34 * r * (radius / (r * 0.97)) ** 2 + 0.014;
  rig.add(lathe([[r * 0.64, up(r * 0.64)], [r * 0.6, up(r * 0.6)]], segments), S.steel, at, [face, 0, 0]);
  const seam = new BufferGeometry();
  const bar: number[] = [];
  const spokes = Math.max(8, Math.round(segments / 2));
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU;
    const w = Math.max(0.007, r * 0.018);
    for (const [q0, q1] of [[0.26, 0.6], [0.6, 0.97]] as const) {
      const point = (q: number, side: number): number[] => [Math.sin(a) * q * r + Math.cos(a) * w * side, up(q * r), Math.cos(a) * q * r - Math.sin(a) * w * side];
      bar.push(...point(q0, -1), ...point(q1, 1), ...point(q0, 1), ...point(q0, -1), ...point(q1, -1), ...point(q1, 1));
    }
  }
  seam.setAttribute('position', new BufferAttribute(new Float32Array(bar), 3));
  seam.computeVertexNormals();
  rig.add(seam, S.steel, at, [face, 0, 0]);
  rig.add(cylinder(r * 0.16, r * 0.2, 0.05, 12), S.gunmetal, along(0.02), [face, 0, 0]);
  rig.add(rod(0.014, r * 0.75, 5), S.gunmetal, along(r * 0.4), [face, 0, 0]);
  rig.add(cylinder(0.02, 0.045, 0.08, 8), S.gunmetal, along(r * 0.78), [face, 0, 0]);
  rig.add(cylinder(r * 0.2, r * 0.3, 0.1, 10), S.gunmetal, along(-0.06), [face, 0, 0]);
}

/** Bolt heads around a rectangle, facing up. */
export function bolts(rig: Rig, at: Vec3, w: number, d: number, size = 0.032, surface: Surface = S.gunmetal): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) rig.add(rod(size, 0.03, 6, size * 0.8), surface, [at[0] + (x * w) / 2, at[1], at[2] + (z * d) / 2]);
}

/** Guard rail along local X between -w/2 and w/2. */
export function railing(rig: Rig, at: Vec3, w: number, posts: number, yaw = 0, h = 0.14): void {
  const f = rig.frame(at, yaw);
  for (let i = 0; i < posts; i++) f.add(chip(0.018, h, 0.018), S.steel, [(i / (posts - 1) - 0.5) * w, h / 2, 0]);
  f.add(chip(w, 0.018, 0.022), S.hazard, [0, h, 0]);
  f.add(chip(w, 0.012, 0.014), S.steel, [0, h * 0.55, 0]);
}

/** Painted digits for roofs, lying flat and read from +Z. Two triangles per stroke. */
export function digits(rig: Rig, at: Vec3, text: string, size: number, surface: Surface = T.mark, yaw = 0): void {
  const f = rig.frame(at, yaw);
  const SEGMENTS: Record<string, string> = {
    '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
  };
  const w = size * 0.55;
  const t = size * 0.15;
  [...text].forEach((ch, i) => {
    const x = (i - (text.length - 1) / 2) * size * 0.85;
    for (const s of SEGMENTS[ch] ?? '') {
      if (s === 'a' || s === 'g' || s === 'd') f.add(chip(w, 0.01, t), surface, [x, 0, s === 'a' ? -size / 2 + t / 2 : s === 'd' ? size / 2 - t / 2 : 0]);
      else f.add(chip(t, 0.01, size / 2), surface, [x + (s === 'b' || s === 'c' ? 1 : -1) * (w - t) / 2, 0, (s === 'b' || s === 'f' ? -1 : 1) * size / 4]);
    }
  });
}

/** Panelled roof plate: tilted armour slab with an inset lighter panel, seams and corner bolts. */
export function roofPlate(rig: Rig, at: Vec3, w: number, d: number, rot: Vec3 = [0, 0, 0], surface: Surface = S.armor, h = 0.07): void {
  const c = Math.cos(rot[0]);
  const s = Math.sin(rot[0]);
  const f = rig.frame(at, rot[1]);
  const local = (x: number, y: number, z: number): Vec3 => [x, y * c - z * s, y * s + z * c];
  f.add(slab(w, h, d, Math.min(w, d) * 0.14, 0.022), surface, [0, 0, 0], [rot[0], 0, 0]);
  f.add(chip(w * 0.62, 0.02, d * 0.1), S.gunmetal, local(0, h / 2, d * 0.28), [rot[0], 0, 0]);
  f.add(chip(w * 0.16, 0.022, d * 0.3), S.armorDark, local(w * 0.27, h / 2, -d * 0.12), [rot[0], 0, 0], true);
  for (const x of [-1, 1]) for (const z of [-1, 1]) f.add(rod(0.02, 0.025, 6), T.pale, local(x * w * 0.4, h / 2, z * d * 0.4), [rot[0], 0, 0]);
}

type Turnable = { rx: number; ry: number; rz: number };

/** Tips a part by `angle` toward the compass direction `yaw` (sin, cos), whatever way the part was authored. */
export function tipToward(p: Turnable, sin: number, cos: number, angle: number): void {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  p.rx = Math.asin(s * cos);
  p.ry = Math.atan2(cos * sin * (c - 1), sin * sin + cos * cos * c);
  p.rz = Math.atan2(-s * sin, c);
}

/** Position of a running light: jumps to the next of `count` places every `period / count` seconds. */
export function runningLight(time: number, period: number, count: number): number {
  const t = time / period;
  return Math.floor((t - Math.floor(t)) * count);
}

/** On/off flash for warning lamps: 1 while lit. */
export function blink(time: number, period: number, duty = 0.35, phase = 0): number {
  const t = time / period + phase;
  return t - Math.floor(t) < duty ? 1 : 0;
}

/** Repeatable 0..1 sequence, so scattered detail is the same on every machine. */
export function sequence(seed: number): () => number {
  let state = (seed * 7919 + 17) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Bolt heads along a line, facing up. */
export function boltRow(rig: Rig, from: Vec3, to: Vec3, count: number, size = 0.018, surface: Surface = T.pale): void {
  const head = rod(size, 0.022, 6, size * 0.8);
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    rig.add(head, surface, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]);
  }
}

/** Flat area covered with separate plates: dark gaps, slightly uneven heights, now and then a hatch or a darker plate. */
export function plating(rig: Rig, at: Vec3, w: number, d: number, columns: number, rows: number, surfaces: readonly Surface[], seed = 1, h = 0.04, gap = 0.022): void {
  const next = sequence(seed);
  const cw = w / columns;
  const cd = d / rows;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const rise = h * (0.75 + next() * 0.5);
      const surface = surfaces[Math.floor(next() * surfaces.length)];
      const x = at[0] + (i + 0.5) * cw - w / 2;
      const z = at[2] + (j + 0.5) * cd - d / 2;
      rig.add(slab(cw - gap, rise, cd - gap, Math.min(cw, cd) * 0.1, 0.012), surface, [x, at[1] + rise / 2, z]);
      if (next() < 0.35) rig.add(chip(cw * 0.3, 0.014, cd * 0.24), S.gunmetal, [x + (next() - 0.5) * cw * 0.3, at[1] + rise, z + (next() - 0.5) * cd * 0.3]);
    }
  }
}

/** Machinery scattered over a w x d strip lying flat: boxes, ducts, bottles and pipe runs. For trenches and roof corners. */
export function clutter(rig: Rig, at: Vec3, w: number, d: number, count: number, seed: number, h = 0.12): void {
  const next = sequence(seed);
  const f = rig.frame(at);
  const metals = [S.gunmetal, S.steel, T.mid, T.pale, S.brass] as const;
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * w;
    const z = (next() - 0.5) * d * 0.4;
    const tall = h * (0.5 + next() * 0.7);
    const metal = metals[Math.floor(next() * metals.length)];
    const pitch = w / count;
    const kind = next();
    if (kind < 0.45) f.add(box(pitch * 0.75, tall, d * (0.4 + next() * 0.4), { bevel: 0.012, taper: [0.9, 0.85] }), metal, [x, tall / 2, z]);
    else if (kind < 0.7) f.add(cylinder(pitch * 0.32, pitch * 0.32, d * 0.75, 10), metal, [x, pitch * 0.32, 0], [Math.PI / 2, 0, 0]);
    else if (kind < 0.88) f.add(cylinder(pitch * 0.26, pitch * 0.32, tall * 1.2, 10), metal, [x, tall * 0.6, z]);
    else f.add(box(pitch * 0.6, tall * 0.6, d * 0.7, { bevel: 0.01 }), S.hazard, [x, tall * 0.3, 0]);
  }
}

/** Engine bell pointing down local -Y with its throat at `at`. `core` glows inside. */
export function nozzle(rig: Rig, at: Vec3, r: number, core: Surface = T.furnace, segments = 18): void {
  rig.add(lathe([[r * 0.6, 0], [r * 0.95, -r * 0.9], [r, -r * 0.95], [r, -r * 1.05], [r * 0.9, -r * 1.05], [r * 0.5, -r * 0.1]].map(([x, y]) => [x, -y] as const), segments, true), T.burnt, at, [Math.PI, 0, 0]);
  rig.add(lathe([[r * 0.74, 0], [r * 0.8, -r * 0.03], [r * 0.8, -r * 0.2], [r * 0.7, -r * 0.24]].map(([x, y]) => [x, -y] as const), segments, true), S.steel, at, [Math.PI, 0, 0]);
  rig.add(rod(r * 0.6, 0.02, 14), core, [at[0], at[1] - r * 0.35, at[2]]);
}

/** Floodlight on a short bracket, shining along local +Z of `yaw` and down. */
export function floodlight(rig: Rig, at: Vec3, yaw = 0, size = 0.12, tilt = 0.5): void {
  const f = rig.frame(at, yaw);
  f.add(chip(size * 0.3, size * 0.9, size * 0.3), S.gunmetal, [0, size * 0.35, -size * 0.15]);
  f.add(box(size * 1.35, size * 0.75, size * 0.6, { bevel: size * 0.12, taper: [0.9, 0.7] }), S.steel, [0, size, 0], [tilt, 0, 0]);
  f.add(chip(size * 1.1, size * 0.5, 0.012), S.lightWarm, [0, size - Math.sin(tilt) * size * 0.32, Math.cos(tilt) * size * 0.32], [tilt, 0, 0]);
}

/** Rungs and rails against a wall that faces local +Z, bottom centre at `at`. */
export function ladder(rig: Rig, at: Vec3, h: number, yaw = 0, w = 0.12): void {
  const f = rig.frame(at, yaw);
  f.add(chip(0.016, h, 0.02), S.hazard, [w / 2, h / 2, 0.02], [0, 0, 0], true);
  const rungs = Math.max(3, Math.round(h / 0.08));
  for (let i = 0; i < rungs; i++) f.add(chip(w, 0.012, 0.014), S.steel, [0, ((i + 0.5) / rungs) * h, 0.02]);
}

/** Boxed air conditioner or generator for roofs: louvres on top, feet, a duct stub at the back. */
export function roofUnit(rig: Rig, at: Vec3, w: number, d: number, h = 0.16, surface: Surface = T.pale, yaw = 0): void {
  const f = rig.frame(at, yaw);
  f.add(box(w, h, d, { bevel: 0.022, taper: [0.95, 0.92] }), surface, [0, h / 2 + 0.015, 0]);
  f.add(chip(w * 1.06, 0.03, d * 1.06), S.gunmetal, [0, 0.015, 0]);
  vent(f, [-w * 0.12, h + 0.02, 0], w * 0.56, d * 0.68, 4);
  f.add(rod(Math.min(w, d) * 0.12, 0.05, 8), S.steel, [w * 0.33, h + 0.03, d * 0.18]);
  f.add(chip(w * 0.1, 0.03, d * 0.3), S.hazard, [w * 0.33, h + 0.02, -d * 0.18]);
}
