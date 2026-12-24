import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Euler, Matrix4, SphereGeometry, Vector3 } from 'three';
import {
  clamp01, Detail, horn, ModelBuilder, S, smooth, tint,
  type Animator, type Model, type ModelMeta, type Placement, type Sculpt, type Sdf, type SkinBlend, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubSculpt, stubShape } from '../../kit/skeleton';

/** Helpers for creatures whose skin bends over a whole chain of joints: wings, tails, tentacles. */

/** Mix two surfaces per vertex. */
export function mixSurface(a: Surface, b: Surface, t: number): Surface {
  const k = clamp01(t);
  if (k <= 0) return a;
  if (k >= 1) return b;
  const channel = (shift: number): number => {
    const u = (a.color >> shift) & 255;
    const v = (b.color >> shift) & 255;
    return Math.round(u + (v - u) * k) << shift;
  };
  const mix = (u: number, v: number): number => u + (v - u) * k;
  return {
    color: channel(16) | channel(8) | channel(0),
    metal: mix(a.metal, b.metal), rough: mix(a.rough, b.rough),
    glow: mix(a.glow ?? 0, b.glow ?? 0), team: mix(a.team ?? 0, b.team ?? 0),
    detail: (k < 0.5 ? a.detail : b.detail) ?? Detail.None,
  };
}

/** Wing skin: dark near the bones, warm where light would shine through. */
export const SKIN = {
  webDark: { color: 0x33182a, metal: 0, rough: 0.62, team: 0.2 },
  web: { color: 0x84344e, metal: 0, rough: 0.6, team: 0.5, glow: 0.03 },
  webLit: { color: 0xcc6a4c, metal: 0, rough: 0.56, team: 0.4, glow: 0.1 },
  /** Shell ridge highlight between chitin and bone. */
  shellEdge: tint(S.chitin, 0x8c6a62),
  boneShell: tint(S.chitin, 0xb39a7c),
  shellDark: tint(S.chitin, 0x2c1b24),
  teamEdge: tint(S.chitinTeam, 0xc48aa0),
  sac: { color: 0xc8713c, metal: 0, rough: 0.3, glow: 0.22, detail: Detail.Flesh },
  sacHot: { color: 0xffa040, metal: 0, rough: 0.25, glow: 0.9 },
} satisfies Record<string, Surface>;

/** Position inside a repeating shell segment: 0 just after a step, 1 at the overlapping rim. */
export function segment(v: number, count: number): number {
  const f = v * count + 1e-6;
  return f - Math.floor(f);
}

/** Chain coordinate for `value`, where `joints` are the positions between consecutive bones. */
export function chainCoord(joints: ReadonlyArray<number>, value: number, reach: number): number {
  const last = joints.length - 1;
  if (value <= joints[0]) return Math.max(0, 0.5 - (joints[0] - value) / reach);
  if (value >= joints[last]) return Math.min(last + 1, last + 0.5 + (value - joints[last]) / reach);
  let i = 0;
  while (value > joints[i + 1]) i++;
  return i + 0.5 + (value - joints[i]) / (joints[i + 1] - joints[i]);
}

interface ChainPatch { start: number; bones: ReadonlyArray<string>; coords: Float32Array }

export interface TentacleOptions {
  /** One new joint per name; the first sits at the first point. */
  names: ReadonlyArray<string>;
  parent: string;
  points: ReadonlyArray<Vec3>;
  /** Index into `points` of the joint of each name. */
  joints: ReadonlyArray<number>;
  tube: TubeOptions;
  /** Also bend into the parent at the base. */
  blendParent?: boolean;
}

/** ModelBuilder that can also skin one mesh over a chain of any number of parts. */
export class FlyerBuilder extends ModelBuilder {
  private vertices = 0;
  private readonly patches: ChainPatch[] = [];

  override add(part: string, geometry: BufferGeometry, surface: Surface, placement: Placement = {}, mirror?: string | true): this {
    this.vertices += geometry.getAttribute('position').count * (mirror ? 2 : 1);
    return super.add(part, geometry, surface, placement, mirror);
  }

  override addSculpt(part: string, sculpt: Sculpt, placement: Placement = {}, options: { mirror?: string | true; skin?: SkinBlend } = {}): this {
    this.vertices += sculpt.geometry.getAttribute('position').count * (options.mirror ? 2 : 1);
    return super.addSculpt(part, sculpt, placement, options);
  }

  /** Skin a shape over `bones`; `coord` returns 0 for the first bone, 1 for the second and so on. */
  addChain(bones: ReadonlyArray<string>, sculpt: Sculpt, coord: (x: number, y: number, z: number, vertex: number) => number, mirrored = false): this {
    const positions = sculpt.geometry.getAttribute('position');
    const coords = new Float32Array(positions.count);
    for (let i = 0; i < coords.length; i++) {
      coords[i] = Math.max(0, Math.min(bones.length - 1, coord(positions.getX(i), positions.getY(i), positions.getZ(i), i)));
    }
    this.patches.push({ start: this.vertices, bones, coords });
    return this.addSculpt(bones[0], sculpt, mirrored ? { scale: [-1, 1, 1] } : {});
  }

  /** Declare joints along a curve and skin a tube over them. */
  tentacle(options: TentacleOptions): this {
    const { names, points, joints } = options;
    names.forEach((name, i) => this.part(name, points[joints[i]], i === 0 ? options.parent : names[i - 1]));
    const shape = tube(points, options.tube);
    const ts = joints.map((j) => shape.parameterOf(points[j]));
    const bones = options.blendParent ? [options.parent, ...names] : names;
    const stops = options.blendParent ? ts : ts.slice(1);
    const reach = 1 / names.length;
    return this.addChain(bones, shape, (_x, _y, _z, i) => (stops.length ? chainCoord(stops, shape.t[i], reach) : 0));
  }

  override build(meta: ModelMeta, animate?: Animator): Model {
    const model = super.build(meta, animate);
    const bone = model.geometry.getAttribute('aBone') as BufferAttribute;
    for (const patch of this.patches) {
      const ids = patch.bones.map((name) => model.partIndex.get(name) ?? 0);
      patch.coords.forEach((c, i) => {
        const k = Math.min(ids.length - 2, Math.floor(c));
        if (k < 0) bone.setXYZ(patch.start + i, ids[0], ids[0], 0);
        else bone.setXYZ(patch.start + i, ids[k], ids[k + 1], smooth(c - k));
      });
    }
    return model;
  }
}

export interface TubeOptions {
  steps: number;
  around: number;
  /** Radius at length t (0..1) and angle a (0 = top, PI/2 = +X side, PI = underneath). */
  radius: (t: number, a: number) => number;
  paint: Surface | ((t: number, a: number) => Surface);
  /** Width multiplier relative to height. */
  wide?: number | ((t: number) => number);
}

export interface Tube extends Sculpt { t: Float32Array; parameterOf: (p: Vec3) => number; at: (t: number) => Vec3 }

/** Tube along a curve with an angular profile that stays upright, so backs can carry shell plates. */
export function tube(points: ReadonlyArray<Vec3>, options: TubeOptions): Tube {
  const { steps, around, radius, paint } = options;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 100;
  const count = (steps + 1) * around + 2;
  const positions = new Float32Array(count * 3);
  const t = new Float32Array(count);
  const surfaces: Surface[] = new Array(count);
  const indices: number[] = [];
  const p = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();
  const up = new Vector3(0, 1, 0);
  // Start upright, then carry the frame along so steep curves do not flip
  curve.getTangentAt(0, tangent);
  if (Math.abs(tangent.y) > 0.92) up.set(0, 0, 1);
  const paintAt = typeof paint === 'function' ? paint : (): Surface => paint;
  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    curve.getPointAt(v, p);
    curve.getTangentAt(v, tangent);
    side.crossVectors(up, tangent).normalize();
    up.crossVectors(tangent, side).normalize();
    const w = typeof options.wide === 'function' ? options.wide(v) : options.wide ?? 1;
    for (let s = 0; s < around; s++) {
      const a = (s / around) * Math.PI * 2;
      const r = Math.max(0.0008, radius(v, a > Math.PI ? Math.PI * 2 - a : a));
      const c = Math.cos(a) * r;
      const d = Math.sin(a) * r * w;
      const k = i * around + s;
      positions[k * 3] = p.x + up.x * c + side.x * d;
      positions[k * 3 + 1] = p.y + up.y * c + side.y * d;
      positions[k * 3 + 2] = p.z + up.z * c + side.z * d;
      t[k] = v;
      surfaces[k] = paintAt(v, a > Math.PI ? Math.PI * 2 - a : a);
    }
  }
  const push = (a: number, b: number, c: number): void => { indices.push(a, b, c); };
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < around; s++) {
      const a = i * around + s;
      const b = i * around + ((s + 1) % around);
      push(a, a + around, b);
      push(b, a + around, b + around);
    }
  }
  const cap = (steps + 1) * around;
  for (const end of [0, 1]) {
    curve.getPointAt(end, p);
    positions.set([p.x, p.y, p.z], (cap + end) * 3);
    t[cap + end] = end;
    surfaces[cap + end] = paintAt(end, 0);
    for (let s = 0; s < around; s++) {
      const base = end * steps * around;
      const n = (s + 1) % around;
      if (end) push(cap + 1, base + n, base + s);
      else push(cap, base + s, base + n);
    }
  }
  const geometry = finish(positions, indices);
  return {
    geometry, surfaces, t, occlusion: new Float32Array(count).fill(1),
    at: (v) => { const q = curve.getPointAt(v); return [q.x, q.y, q.z]; },
    parameterOf: (target) => {
      let best = 0;
      let distance = Infinity;
      for (let i = 0; i <= 200; i++) {
        curve.getPointAt(i / 200, p);
        const d = (p.x - target[0]) ** 2 + (p.y - target[1]) ** 2 + (p.z - target[2]) ** 2;
        if (d < distance) { distance = d; best = i / 200; }
      }
      return best;
    },
  };
}

function finish(positions: Float32Array, indices: number[]): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Two-sided skin from a parametric surface: s runs from the bone to the free edge, v across the panel. */
export function membrane(
  point: (s: number, v: number) => Vec3, along: number, across: number,
  paint: (s: number, v: number) => Surface, thickness = 0.01,
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const row = across + 1;
  const half = (along + 1) * row;
  const top = new Float32Array(half * 3);
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= along; i++) {
    for (let j = 0; j <= across; j++) {
      top.set(point(i / along, j / across), (i * row + j) * 3);
      surfaces.push(paint(i / along, j / across));
    }
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * row + j;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const normals = finish(top, indices).getAttribute('normal');
  // Make the first side face up whatever way the panel was described
  let lean = 0;
  for (let i = 0; i < half; i++) lean += normals.getY(i);
  const sign = lean < 0 ? -1 : 1;
  const positions = new Float32Array(half * 6);
  const all: number[] = [];
  for (let i = 0; i < half; i++) {
    // A rib line can collapse to a point; leave those unshifted
    const nx = normals.getX(i) * thickness * 0.5 * sign;
    const ny = normals.getY(i) * thickness * 0.5 * sign;
    const nz = normals.getZ(i) * thickness * 0.5 * sign;
    positions.set([top[i * 3] + nx, top[i * 3 + 1] + ny, top[i * 3 + 2] + nz], i * 3);
    positions.set([top[i * 3] - nx, top[i * 3 + 1] - ny, top[i * 3 + 2] - nz], (half + i) * 3);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if (sign > 0) all.push(a, b, c, half + a, half + c, half + b);
    else all.push(a, c, b, half + a, half + b, half + c);
  }
  return { geometry: finish(positions, all), surfaces: [...surfaces, ...surfaces], occlusion: new Float32Array(half * 2).fill(1) };
}

export function mixPoint(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Point on a polyline smoothed as a curve, t in 0..1 by control index. */
export function along(points: ReadonlyArray<Vec3>, t: number): Vec3 {
  const f = clamp01(t) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(f));
  const u = f - i;
  const a = points[Math.max(0, i - 1)];
  const b = points[i];
  const c = points[i + 1];
  const d = points[Math.min(points.length - 1, i + 2)];
  const spline = (k: 0 | 1 | 2): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * u
    + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  return [spline(0), spline(1), spline(2)];
}

/** Web colour: ribs and veins stay dark, the stretched middle glows warm. */
export function webPaint(veins: number, lit = 1): (s: number, v: number) => Surface {
  return (s, v) => {
    const middle = Math.sin(Math.PI * v) * Math.sin(Math.PI * Math.min(1, 0.15 + s * 0.75));
    // Long veins sit exactly on grid columns so they stay crisp
    const line = Math.abs(v * veins - Math.round(v * veins));
    const vein = line < 0.02 && s > 0.1 ? 0.6 * (1 - s * 0.6) : 0;
    const base = mixSurface(SKIN.webDark, SKIN.web, middle * 1.9);
    return mixSurface(mixSurface(base, SKIN.webLit, (middle - 0.45) * 1.3 * lit), SKIN.webDark, Math.max(vein, (s - 0.93) * 9));
  };
}

/** Wrap a plain geometry so it can be skinned with addChain. */
export function painted(geometry: BufferGeometry, surface: Surface): Sculpt {
  const count = geometry.getAttribute('position').count;
  return { geometry, surfaces: new Array<Surface>(count).fill(surface), occlusion: new Float32Array(count).fill(1) };
}

/** Bank into a turn; shared by every flyer. */
export function bank(turn: number, amount: number): number {
  const v = turn * amount;
  return v > 0.55 ? -0.55 : v < -0.55 ? 0.55 : -v;
}

/** Walk outward from inside a distance field to its skin; `lift` moves the result off the surface. */
export function onSurface(sdf: Sdf, from: Vec3, toward: Vec3, lift = 0): Vec3 {
  const length = Math.hypot(toward[0], toward[1], toward[2]) || 1;
  const [dx, dy, dz] = [toward[0] / length, toward[1] / length, toward[2] / length];
  let t = 0;
  while (t < 2 && sdf(from[0] + dx * t, from[1] + dy * t, from[2] + dz * t) < 0) t += 0.01;
  t += lift;
  return [from[0] + dx * t, from[1] + dy * t, from[2] + dz * t];
}

/** Raised blood vessels that crawl up a sac and fork; crisp where painted veins would blur. */
export function vessels(
  b: FlyerBuilder, part: string, sdf: Sdf, middle: Vec3, low: number, high: number, count: number, thick: number, surface: Surface,
): void {
  for (let i = 0; i < count; i++) {
    const start = (i / count) * Math.PI * 2 + Math.sin(i * 5.3) * 0.3;
    const at = (u: number, bend: number): Vec3 => {
      const angle = start + Math.sin(u * 4.2 + i * 1.9) * 0.34 + bend;
      return onSurface(sdf, [middle[0], low + (high - low) * u, middle[2]], [Math.sin(angle), 0, Math.cos(angle)], thick * 0.1);
    };
    const reach = 0.62 + 0.3 * Math.abs(Math.sin(i * 2.7));
    const trunk: Vec3[] = [];
    for (let j = 0; j <= 5; j++) trunk.push(at((j / 5) * reach, 0));
    b.add(part, horn(trunk, thick, thick * 0.3, 4, 10), surface);
    const fork = 0.3 + 0.25 * Math.abs(Math.sin(i * 4.1));
    const way = i % 2 ? 1 : -1;
    b.add(part, horn([at(fork, 0), at(fork + 0.12, way * 0.24), at(fork + 0.26, way * 0.36), at(fork + 0.34, way * 0.62)], thick * 0.7, thick * 0.2, 4, 6), surface);
  }
}

/** Eyeball looking down +Z: wet dark white, burning iris, slit pupil. */
export function eyeball(r: number, iris: number, rings = 10, around = 14): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new SphereGeometry(r, around, rings).rotateX(Math.PI / 2);
  const p = geometry.getAttribute('position');
  const outer: Surface = { color: 0x3a0f12, metal: 0, rough: 0.08 };
  const ember: Surface = { color: iris, metal: 0, rough: 0.08, glow: 0.35 };
  const hot: Surface = { color: tintToward(iris), metal: 0, rough: 0.08, glow: 1.5 };
  const pupil: Surface = { color: 0x0a0406, metal: 0, rough: 0.05 };
  const surfaces: Surface[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r;
    const y = p.getY(i) / r;
    const d = p.getZ(i) < 0 ? 2 : Math.hypot(x, y);
    if (Math.hypot(x * 1.8, y) < 0.46) surfaces.push(pupil);
    else if (d < 0.6) surfaces.push(mixSurface(hot, ember, (d - 0.36) * 4));
    else surfaces.push(mixSurface(ember, outer, (d - 0.6) * 6));
  }
  return { geometry, surfaces, occlusion: new Float32Array(p.count).fill(1) };
}

function tintToward(color: number): number {
  const lift = (c: number): number => Math.round(c + (255 - c) * 0.35);
  return (lift((color >> 16) & 255) << 16) | (lift((color >> 8) & 255) << 8) | Math.round((color & 255) * 0.9);
}

/** Like `onSurface`, but exact and quicker: strides through the inside, then interpolates to the skin. */
export function castOut(sdf: Sdf, from: Vec3, toward: Vec3, lift = 0): Vec3 {
  const length = Math.hypot(toward[0], toward[1], toward[2]) || 1;
  const [dx, dy, dz] = [toward[0] / length, toward[1] / length, toward[2] / length];
  const at = (t: number): number => sdf(from[0] + dx * t, from[1] + dy * t, from[2] + dz * t);
  let inner = 0;
  let outer = 0;
  let below = 0;
  let above = 0;
  for (let i = 0; i < 80; i++) {
    above = at(outer);
    if (above >= 0) break;
    inner = outer;
    below = above;
    outer += Math.max(0.015, -above * 0.9);
  }
  const span = above - below;
  const t = (span > 1e-6 ? inner + ((outer - inner) * -below) / span : outer) + lift;
  return [from[0] + dx * t, from[1] + dy * t, from[2] + dz * t];
}

/** Placement for something that grows out of the skin at `at`: its +Y follows the surface, its +Z stays along the body. */
export function rooted(sdf: Sdf, at: Vec3, sink = 0): { at: Vec3; rot: Vec3 } {
  const e = 0.01;
  const nx = sdf(at[0] + e, at[1], at[2]) - sdf(at[0] - e, at[1], at[2]);
  const ny = sdf(at[0], at[1] + e, at[2]) - sdf(at[0], at[1] - e, at[2]);
  const nz = sdf(at[0], at[1], at[2] + e) - sdf(at[0], at[1], at[2] - e);
  const n = new Vector3(nx, ny, nz).normalize();
  const side = new Vector3().crossVectors(n, new Vector3(0, 0, 1)).normalize();
  const turn = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(side, n, new Vector3().crossVectors(side, n)), 'YXZ');
  return { at: [at[0] - n.x * sink, at[1] - n.y * sink, at[2] - n.z * sink], rot: [turn.x, turn.y, turn.z] };
}

export interface ScuteOptions {
  /** Point [x, y] inside the body that the plate wraps around. */
  centre: readonly [number, number];
  /** Front and rear edge along Z. */
  z: readonly [number, number];
  /** Angles of the two side edges, 0 = straight up, positive toward +X. */
  angle: readonly [number, number];
  /** Height of the outer face above the skin at the front and at the rear edge. */
  lift: readonly [number, number];
  thickness: number;
  /** How far the middle of the rear edge reaches back. */
  point?: number;
  /** Height of the ridge along the middle; a lower one runs down each flank. */
  keel?: number;
  /** Depth of the notches in the rear edge. */
  notch?: number;
  /** How much narrower the front edge is, 0..1. */
  taper?: number;
  grid?: readonly [number, number];
  /** `u` runs -1..1 across, `v` 0..1 front to rear. Keep one `detail` kind for the whole plate. */
  paint: (u: number, v: number) => Surface;
  /** Colour of the cut edge and the underside. */
  under: Surface;
}

/** Shell plate that follows a distance field and stands off it, so rows of them overlap like roof tiles. */
export function scute(sdf: Sdf, o: ScuteOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid ?? [12, 5];
  const middle = (o.angle[0] + o.angle[1]) / 2;
  const half = (o.angle[1] - o.angle[0]) / 2;
  const place = (u: number, v: number): Vec3 => {
    const a = middle + u * half * (1 - (o.taper ?? 0) * (1 - v) ** 2);
    const reach = (o.point ?? 0) * (1 - Math.abs(u) ** 1.6) - (o.notch ?? 0) * Math.abs(Math.sin(u * Math.PI * 2.5));
    const z = o.z[0] + (o.z[1] - o.z[0]) * v - reach * v * v;
    const ridge = (o.keel ?? 0) * (Math.exp(-((u * 4) ** 2)) + 0.45 * Math.exp(-(((Math.abs(u) - 0.57) * 6) ** 2))) * (0.4 + 0.6 * v);
    const lift = o.lift[0] + (o.lift[1] - o.lift[0]) * v ** 1.5 + ridge - 0.35 * o.lift[1] * Math.abs(u) ** 5;
    return castOut(sdf, [o.centre[0], o.centre[1], z], [Math.sin(a), Math.cos(a), 0], lift);
  };
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      positions.push(...place(u, j / nv));
      surfaces.push(o.paint(u, j / nv));
    }
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  // Cut edge and a strip of underside, all the way round
  const loop: Array<readonly [number, number]> = [];
  for (let i = nu; i > 0; i--) loop.push([i, 0]);
  for (let j = 0; j < nv; j++) loop.push([0, j]);
  for (let i = 0; i < nu; i++) loop.push([i, nv]);
  for (let j = nv; j > 0; j--) loop.push([nu, j]);
  const first = positions.length / 3;
  for (const [i, j] of loop) {
    const u = (i / nu) * 2 - 1;
    const v = j / nv;
    const k = (j * row + i) * 3;
    const p: Vec3 = [positions[k], positions[k + 1], positions[k + 2]];
    // Straight down from the rim, then tucked in under the plate
    const deep = o.thickness / (Math.hypot(p[0] - o.centre[0], p[1] - o.centre[1]) || 1);
    const low: Vec3 = [p[0] + (o.centre[0] - p[0]) * deep, p[1] + (o.centre[1] - p[1]) * deep, p[2]];
    const n = ((j === 0 ? 1 : j === nv ? nv - 1 : j) * row + (i === 0 ? 1 : i === nu ? nu - 1 : i)) * 3;
    const tuck = (axis: 0 | 1): number => positions[n + axis] + (o.centre[axis] - positions[n + axis]) * deep * 1.4;
    positions.push(...p, ...low, tuck(0), tuck(1), positions[n + 2]);
    surfaces.push(mixSurface(o.paint(u, v), o.under, 0.25), o.under, o.under);
  }
  for (let i = 0; i < loop.length; i++) {
    const a = first + i * 3;
    const c = first + ((i + 1) % loop.length) * 3;
    for (let k = 0; k < 2; k++) indices.push(a + k, a + k + 1, c + k, c + k, a + k + 1, c + k + 1);
  }
  const geometry = finish(new Float32Array(positions), indices);
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/** Raised vein that hugs the skin through [angle, z] stops around the axis `centre`; angles as in `scute`. */
export function vein(sdf: Sdf, centre: readonly [number, number], stops: ReadonlyArray<readonly [number, number]>, r0: number, r1: number, steps = 10): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const points = stops.map(([a, z]) => castOut(sdf, [centre[0], centre[1], z], [Math.sin(a), Math.cos(a), 0], r0 * 0.15));
  return horn(points, r0, r1, 4, steps);
}

/** Colour of a shell plate: dark where it slides under its neighbour, growth bands, pale worn rim. */
export function platePaint(main: Surface, rim: Surface, dark: Surface): (u: number, v: number) => Surface {
  return (u, v) => {
    const edge = Math.max(Math.abs(u) ** 2.2, v ** 1.3);
    const band = 0.5 + 0.5 * Math.sin(v * 19 + Math.abs(u) * 3);
    return mixSurface(mixSurface(mixSurface(main, dark, 0.75 - v * 2.4), dark, band * 0.22), rim, (edge - 0.8) * 4.5);
  };
}

export interface HuskOptions {
  /** Point [x, y] of the axis; every slice must be visible from it. */
  centre: readonly [number, number];
  /** Slices from front to rear. Beyond the first and last the skin closes in a dome. */
  rows: ReadonlyArray<number>;
  /** Rings of each dome. */
  cap: number;
  around: number;
  /** Receives position and the upward part of the normal. Keep one `detail` kind. */
  paint: (x: number, y: number, z: number, ny: number) => Surface;
}

/** Skin of a distance field laid out in rings along Z. A fraction of the triangles and time of `sculpt`, for bodies seen from their axis. */
export function husk(sdf: Sdf, o: HuskOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const { rows, cap, around } = o;
  const [cx, cy] = o.centre;
  const positions: number[] = [];
  const ring = (z: number, slope: number): void => {
    for (let s = 0; s < around; s++) {
      const a = (s / around) * Math.PI * 2;
      const flat = Math.cos(slope);
      positions.push(...castOut(sdf, [cx, cy, z], [Math.sin(a) * flat, Math.cos(a) * flat, Math.sin(slope)]));
    }
  };
  const quarter = Math.PI / 2;
  positions.push(...castOut(sdf, [cx, cy, rows[0]], [0, 0, 1]));
  for (let k = cap - 1; k > 0; k--) ring(rows[0], (k / cap) * quarter);
  for (const z of rows) ring(z, 0);
  for (let k = 1; k < cap; k++) ring(rows[rows.length - 1], (-k / cap) * quarter);
  positions.push(...castOut(sdf, [cx, cy, rows[rows.length - 1]], [0, 0, -1]));
  const last = positions.length / 3 - 1;
  const rings = (last - 1) / around;
  const indices: number[] = [];
  for (let s = 0; s < around; s++) {
    const n = (s + 1) % around;
    indices.push(0, 1 + n, 1 + s);
    for (let r = 0; r < rings - 1; r++) {
      const a = 1 + r * around;
      indices.push(a + s, a + n, a + around + s, a + n, a + around + n, a + around + s);
    }
    indices.push(last, last - around + s, last - around + n);
  }
  const geometry = finish(new Float32Array(positions), indices);
  const normal = geometry.getAttribute('normal');
  const surfaces: Surface[] = [];
  for (let i = 0; i <= last; i++) surfaces.push(o.paint(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2], normal.getY(i)));
  return { geometry, surfaces, occlusion: new Float32Array(last + 1).fill(1) };
}

/** 0..1..0 over the window `from`..`to` of a cycle `f`, easing in and out within `edge`. Idle habits. */
export function spell(f: number, from: number, to: number, edge: number): number {
  return smooth((f - from) / edge) * smooth((to - f) / edge);
}
