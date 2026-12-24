import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry } from 'three';
import { block, cylinder, horn, lathe, S, TAU, tint, type ModelBuilder, type Surface, type Vec3 } from '../../../kit';

/** Shared construction kit for the Terran base: lofted hulls, fans, doors, vents, decals and pipework. */

export const T = {
  /** Clean light panel, for contrast next to team colour. */
  pale: tint(S.hull, 0xaab0b4, { metal: 0.45 }),
  /** Mid-value structural metal. */
  mid: tint(S.steel, 0x4a5058),
  black: tint(S.frame, 0x0b0c0e, { metal: 0.3, rough: 0.85 }),
  window: tint(S.lightWarm, 0xff9c38, { glow: 1.15 }),
  windowBlue: tint(S.lightBlue, 0x2a9cff, { glow: 1.5 }),
  furnace: tint(S.lightWarm, 0xff6a1c, { glow: 1.5 }),
  weld: tint(S.lightBlue, 0x9fdcff, { glow: 5 }),
  mark: tint(S.hull, 0xd4d8da, { metal: 0.1, rough: 0.6 }),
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
}

export function radial(count: number, offset: number, fn: (angle: number, i: number) => void): void {
  for (let i = 0; i < count; i++) fn(offset + (i / count) * TAU, i);
}

/** [y, width, depth, corner cut, x offset, z offset] */
export type Layer = readonly [number, number, number, number, number?, number?];

/** Stack of cut-corner rectangles joined by flat faces. Short steps count as chamfers and get worn edges. */
export function loft(layers: ReadonlyArray<Layer>): BufferGeometry {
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

/** Cut-corner slab centred on its own height, with a chamfered top rim. */
export function slab(w: number, h: number, d: number, corner: number, bevel = 0.03, taper = 1): BufferGeometry {
  const t = taper;
  return loft([
    [-h / 2, w, d, corner],
    [h / 2 - bevel, w * t, d * t, corner * t],
    [h / 2, w * t - bevel * 2, d * t - bevel * 2, Math.max(0, corner * t - bevel * 0.6)],
  ]);
}

/** Plain box for tiny parts where a chamfer would never be seen (12 triangles). */
export function chip(w: number, h: number, d: number): BufferGeometry {
  return new BoxGeometry(w, h, d);
}

export function rod(r: number, h: number, segments = 6, rTop = r): BufferGeometry {
  return new CylinderGeometry(rTop, r, h, segments);
}

/** Row of slanted painted stripes lying flat, facing up. Two triangles each. */
export function stripes(w: number, d: number, count: number, slant = 0.7): BufferGeometry {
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
  rig.add(block(w, 0.05, d, { bevel: 0.015 }), frame, at, rot, mirror);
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
  f.add(block(w, h, 0.04, { bevel: 0.005 }), T.black, [0, h / 2, -depth * 0.4]);
  f.add(block(post, h + 0.06, depth + 0.06, { bevel: 0.025, taper: [0.85, 0.8] }), frame, [w / 2 + post * 0.3, h / 2, 0], [0, 0, 0], true);
  f.add(block(w + post * 1.9, 0.14, depth + 0.1, { bevel: 0.03, taper: [0.95, 0.75] }), frame, [0, h + 0.05, 0]);
  f.add(block(w * 0.3, 0.03, 0.03, { bevel: 0.006 }), T.window, [0, h + 0.03, depth * 0.5 + 0.04]);
  if (shutter) {
    for (let i = 0; i < segments; i++) {
      const y = ((i + 0.5) / segments) * h;
      f.add(block(w * 0.94, (h / segments) * 0.88, 0.05, { bevel: 0.016 }), shutter, [0, y, -depth * 0.12]);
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
export function dish(rig: Rig, at: Vec3, r: number, tilt: number, surface: Surface = T.pale, segments = 20): void {
  const face = Math.PI / 2 - tilt;
  const c = Math.cos(face);
  const s = Math.sin(face);
  const along = (d: number): Vec3 => [at[0], at[1] + d * c, at[2] + d * s];
  const bowl: [number, number][] = [];
  for (let i = 0; i <= 6; i++) bowl.push([(r * i) / 6, 0.34 * r * (i / 6) ** 2]);
  // Back shell, rim, then the inside of the bowl
  rig.add(lathe([...bowl.map(([x, y]) => [x, y - 0.03] as const), [r, 0.34 * r], ...bowl.slice(1).reverse().map(([x, y]) => [x * 0.97, y + 0.004] as const), [0, 0]], segments), surface, at, [face, 0, 0]);
  rig.add(lathe([[r * 0.97, 0.3 * r], [r * 1.04, 0.32 * r], [r * 1.04, 0.38 * r], [r * 0.97, 0.37 * r]], segments, true), S.steel, at, [face, 0, 0]);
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

/** On/off flash for warning lamps: 1 while lit. */
export function blink(time: number, period: number, duty = 0.35, phase = 0): number {
  const t = time / period + phase;
  return t - Math.floor(t) < duty ? 1 : 0;
}
