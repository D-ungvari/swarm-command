import { BufferAttribute, BufferGeometry, SphereGeometry } from 'three';
import { clamp01, Detail, noise3, S, smooth, tint, type Placement, type Sculpt, type Sdf, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { along, mixSurface } from './flyerKit';

/** Shared body parts of the corruptor family and the viper: hooked blades, horns, shell plates and glowing sacs. */

export const HIDE = {
  /** Weathered brown shell with its shadow and its worn rim. */
  shell: tint(S.chitin, 0x664a36, { rough: 0.44 }),
  shellDeep: tint(S.chitin, 0x2b1c19, { rough: 0.5 }),
  shellRim: tint(S.chitin, 0xb08f64, { rough: 0.42 }),
  shellTeam: tint(S.chitinTeam, 0x8a6478, { rough: 0.42 }),
  /** Horn: near black at the root, bone at the point. */
  hornRoot: { color: 0x4a3326, metal: 0.04, rough: 0.4, detail: Detail.Chitin },
  hornMid: { color: 0x7a5a3e, metal: 0.02, rough: 0.42, detail: Detail.Bone },
  hornTip: { color: 0xcdb78c, metal: 0, rough: 0.4, detail: Detail.Bone },
  /** Wet purple flesh. */
  skin: tint(S.flesh, 0x7c4060, { rough: 0.42 }),
  skinDeep: tint(S.flesh, 0x3e2138, { rough: 0.46 }),
  skinPale: tint(S.flesh, 0xb87880, { rough: 0.42 }),
  /** Dark hide of tentacles. */
  slick: tint(S.flesh, 0x4d2a50, { rough: 0.36 }),
  slickPale: tint(S.flesh, 0xb06c88, { rough: 0.36 }),
  /** Sac skin in the owner's colour: bright where it is stretched thin, deep at the seams. */
  sacBright: tint(S.flesh, 0xe0ccd6, { rough: 0.3, team: 0.94, glow: 0.2 }),
  sac: tint(S.flesh, 0x9a8492, { rough: 0.32, team: 0.96, glow: 0.03 }),
  sacDeep: tint(S.flesh, 0x2c1a26, { rough: 0.42, team: 0.7 }),
} satisfies Record<string, Surface>;

/** Dark root, brown body, pale worn point. */
export function hornPaint(t: number, a = Math.PI / 2): Surface {
  const grain = noise3(a * 5, t * 3, 4.2) * 0.1;
  const v = t + grain - (a < 0.6 ? -0.07 : 0);
  return v < 0.45 ? mixSurface(HIDE.hornRoot, HIDE.hornMid, v * 2.3) : mixSurface(HIDE.hornMid, HIDE.hornTip, (v - 0.45) * 2.4);
}

export interface SpikeOptions {
  around?: number;
  steps?: number;
  /** Growth rings near the root. */
  rings?: number;
  wide?: number;
  paint?: (t: number, a: number) => Surface;
}

/** Curve through a few points, walked at even speed; much lighter than a CatmullRomCurve3 for the hundreds of teeth and horns. */
class Line {
  private readonly table: number[] = [0];
  constructor(private readonly points: ReadonlyArray<Vec3>, private readonly samples = 16) {
    let last = points[0];
    for (let i = 1; i <= samples; i++) {
      const p = along(points, i / samples);
      this.table.push(this.table[i - 1] + Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]));
      last = p;
    }
  }

  at(t: number): Vec3 {
    const { table, samples } = this;
    const wanted = clamp01(t) * table[samples];
    let i = 0;
    while (i < samples - 1 && table[i + 1] < wanted) i++;
    return along(this.points, (i + (wanted - table[i]) / (table[i + 1] - table[i] || 1)) / samples);
  }

  tangent(t: number): Vec3 {
    const a = this.at(Math.max(0, t - 0.03));
    const b = this.at(Math.min(1, t + 0.03));
    return unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
}

function unit(x: number, y: number, z: number): Vec3 {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function cross(a: Vec3, b: Vec3): Vec3 { return unit(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]); }

/** Curved horn: swollen root with growth rings, a faint keel along the back and a needle point. The root stays open. */
export function spike(points: ReadonlyArray<Vec3>, r: number, o: SpikeOptions = {}): Sculpt {
  if (skeleton.on) return stubSculpt();
  const { rings = 0, steps = 9, around = 7, wide = 1, paint = hornPaint } = o;
  const line = new Line(points, 10);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  let up: Vec3 = Math.abs(line.tangent(0)[1]) > 0.92 ? [0, 0, 1] : [0, 1, 0];
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const p = line.at(t);
    const way = line.tangent(t);
    const side = cross(up, way);
    up = cross(way, side);
    const body = r * (1 - t) ** 0.82 * (1 + 0.22 * Math.exp(-((t / 0.1) ** 2)) + (rings && t < 0.5 ? 0.1 * (1 - ((t * 2 * rings) % 1)) * (1 - t * 2) : 0));
    for (let s = 0; s < around; s++) {
      const a = (s / around) * Math.PI * 2;
      const c = Math.cos(a) * body * (a < 0.5 || a > Math.PI * 2 - 0.5 ? 1.12 : 1);
      const d = Math.sin(a) * body * wide;
      positions.push(p[0] + up[0] * c + side[0] * d, p[1] + up[1] * c + side[1] * d, p[2] + up[2] * c + side[2] * d);
      surfaces.push(paint(t, a > Math.PI ? Math.PI * 2 - a : a));
      const k = i * around + s;
      const n = i * around + ((s + 1) % around);
      if (i < steps - 1) indices.push(k, k + around, n, n, k + around, n + around);
      else indices.push(k, steps * around, n);
    }
  }
  positions.push(...points[points.length - 1]);
  surfaces.push(paint(1, 0));
  return finish(positions, indices, surfaces);
}

export interface BladeOptions {
  /** Line along the middle of the blade, root to point. */
  spine: ReadonlyArray<Vec3>;
  /** Direction of the cutting edge. */
  edge: Vec3;
  /** Reach of the blunt back and of the cutting edge from the spine, and half the thickness. */
  back: (t: number) => number;
  front: (t: number) => number;
  thick: (t: number) => number;
  steps?: number;
  /** `k` runs from -1 at the back to 1 at the cutting edge. */
  paint?: (t: number, k: number) => Surface;
}

const SECTION: ReadonlyArray<readonly [number, number]> = [[-1, 0], [-0.72, 0.72], [-0.1, 1], [0.45, 0.52], [1, 0]];

/** Scythe or beak with a crisp edge: two bulging sides that meet at the back and at the cutting edge. */
export function blade(o: BladeOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const steps = o.steps ?? 14;
  const line = new Line(o.spine);
  const paint = o.paint ?? ((t: number, k: number): Surface => mixSurface(hornPaint(t * 0.9), HIDE.hornTip, Math.max((k - 0.5) * 1.5, (-0.8 - k) * 3)));
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const row = SECTION.length;
  for (const side of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = line.at(t);
      const way = line.tangent(t);
      const slant = way[0] * o.edge[0] + way[1] * o.edge[1] + way[2] * o.edge[2];
      const e = unit(o.edge[0] - way[0] * slant, o.edge[1] - way[1] * slant, o.edge[2] - way[2] * slant);
      const n = cross(way, e);
      for (const [k, w] of SECTION) {
        const reach = k < 0 ? k * o.back(t) : k * o.front(t);
        const half = w * o.thick(t) * side;
        positions.push(p[0] + e[0] * reach + n[0] * half, p[1] + e[1] * reach + n[1] * half, p[2] + e[2] * reach + n[2] * half);
        surfaces.push(paint(t, k));
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let j = 0; j < row - 1; j++) {
        const a = base + i * row + j;
        if (side > 0) indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
        else indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    }
  }
  return finish(positions, indices, surfaces);
}

export interface PatchOptions {
  point: (u: number, v: number) => Vec3;
  /** Steps along u and v. */
  grid: readonly [number, number];
  paint: (u: number, v: number) => Surface;
  thickness: number;
  /** Rough direction the outer face looks. */
  out: Vec3;
  /** Colour of the cut edge. */
  rim?: Surface;
  /** Also mesh the inner face; leave it out when the patch lies on a body. */
  inside?: Surface;
}

/** Shell plate over any parametric surface, with a visible cut edge all the way round. */
export function patch(o: PatchOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid;
  const row = nv + 1;
  const outer: number[] = [];
  const surfaces: Surface[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      outer.push(...o.point(i / nu, j / nv));
      surfaces.push(o.paint(i / nu, j / nv));
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * row + j;
      faces.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const probe = finish(outer, faces, surfaces).geometry.getAttribute('normal');
  let lean = 0;
  for (let i = 0; i < probe.count; i++) lean += probe.getX(i) * o.out[0] + probe.getY(i) * o.out[1] + probe.getZ(i) * o.out[2];
  const sign = lean < 0 ? -1 : 1;
  const positions = [...outer];
  const indices: number[] = [];
  const face = (a: number, b: number, c: number, way: number): void => { if (way > 0) indices.push(a, b, c); else indices.push(a, c, b); };
  for (let i = 0; i < faces.length; i += 3) face(faces[i], faces[i + 1], faces[i + 2], sign);
  const inner = (k: number): [number, number, number] => [
    outer[k * 3] - probe.getX(k) * o.thickness * sign, outer[k * 3 + 1] - probe.getY(k) * o.thickness * sign, outer[k * 3 + 2] - probe.getZ(k) * o.thickness * sign,
  ];
  const loop: number[] = [];
  for (let j = 0; j < nv; j++) loop.push(j);
  for (let i = 0; i < nu; i++) loop.push(i * row + nv);
  for (let j = nv; j > 0; j--) loop.push(nu * row + j);
  for (let i = nu; i >= 0; i--) loop.push(i * row);
  const rim = o.rim ?? HIDE.shellRim;
  const first = positions.length / 3;
  for (const k of loop) {
    positions.push(outer[k * 3], outer[k * 3 + 1], outer[k * 3 + 2], ...inner(k));
    surfaces.push(rim, mixSurface(rim, HIDE.shellDeep, 0.55));
  }
  for (let i = 0; i < loop.length - 1; i++) {
    const a = first + i * 2;
    face(a, a + 1, a + 2, sign);
    face(a + 2, a + 1, a + 3, sign);
  }
  if (o.inside) {
    const base = positions.length / 3;
    for (let k = 0; k < (nu + 1) * row; k++) { positions.push(...inner(k)); surfaces.push(o.inside); }
    for (let i = 0; i < faces.length; i += 3) face(base + faces[i], base + faces[i + 1], base + faces[i + 2], -sign);
  }
  return finish(positions, indices, surfaces);
}

/** Taut glowing sac: bright on the crown, dark where it sinks into the flesh. `place` puts +Y outward. */
export function sac(r: Vec3, seed = 0, detail = 12): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new SphereGeometry(1, detail, Math.max(6, Math.round(detail * 0.7)));
  const p = geometry.getAttribute('position');
  const surfaces: Surface[] = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const streak = noise3(x * 2.5 + seed, y * 2.5, z * 2.5 + seed) * 0.22;
    surfaces.push(sacPaint(y * 0.8 + 0.32 + streak));
  }
  geometry.scale(...r);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(p.count).fill(1) };
}

/** 0 = seam, 1 = brightest. */
export function sacPaint(light: number): Surface {
  return light < 0.5 ? mixSurface(HIDE.sacDeep, HIDE.sac, light * 2) : mixSurface(HIDE.sac, HIDE.sacBright, (light - 0.5) * 2);
}

/** Rotation that turns +Y to `way` (Euler YXZ as in Placement). */
export function pointing(way: Vec3, at: Vec3, scale: Vec3 | number = 1): Placement {
  const [x, y, z] = way;
  return { at, rot: [Math.atan2(Math.hypot(x, z), y), Math.atan2(x, z), 0], scale };
}

/** Displacement worked out only close to the skin; empty space and the inside skip the costly noise. */
export function relief(sdf: Sdf, f: Sdf, band = 0.05): Sdf {
  return (x, y, z) => {
    const d = sdf(x, y, z);
    return d > band || d < -band ? d : d - f(x, y, z);
  };
}

/** Fine grain that runs along a shell plate: `across` counts the strands. */
export function grain(across: number, along: number, seed = 0): number {
  return noise3(across, along * 1.3, seed) * 0.6 + noise3(across * 2.3, along * 2.1, seed + 9) * 0.4;
}

/** Hermite step from `a` to `b`. */
export function step(a: number, b: number, v: number): number {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Bell curve around `at`. */
export function bump(v: number, at: number, width: number): number { return Math.exp(-(((v - at) / width) ** 2)); }

function finish(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/** Smooth curve through evenly spaced values, t in 0..1. */
export function profile(values: ReadonlyArray<number>, t: number): number {
  const f = clamp01(t) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(f));
  const u = f - i;
  const a = values[Math.max(0, i - 1)];
  const b = values[i];
  const c = values[i + 1];
  const d = values[Math.min(values.length - 1, i + 2)];
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
}

/** EntityRenderer lets `move` fade like e^(-14 t), so its value tells how long ago a flyer stopped. */
const FADE = 14;

/** Swing of a heavy body that has just stopped: 0 while it flies and once it hangs still, first ahead (+), then back. */
export function settle(move: number, delay = 0, rate = 5.5): number {
  if (move <= 1e-30 || move >= 0.98) return 0;
  const t = -Math.log(move) / FADE - delay;
  return t <= 0 ? 0 : smooth(t / 0.3) * Math.exp(-1.9 * t) * Math.sin(t * rate);
}

/** Squid stroke, phase in turns: squeezes shut in the first quarter, then opens slowly. */
export function pulse(phase: number): number {
  const c = phase - Math.floor(phase);
  return c < 0.24 ? smooth(c / 0.24) : 1 - smooth((c - 0.24) / 0.76);
}
