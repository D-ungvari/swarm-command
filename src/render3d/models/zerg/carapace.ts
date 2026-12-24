import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { Detail, noise3, S, smooth, type ModelBuilder, type Sculpt, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { mix } from './anatomy';

/**
 * Two parametric builders for the armoured members of the swarm. Both take relief as a height and paint per
 * grid position, so grooves, ribs and growth rings follow the mesh lines and stay crisp at low triangle counts.
 */

function finish(positions: number[], indices: number[], surfaces: Surface[], occlusion: number[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(occlusion) };
}

export interface PlateOptions {
  /** Grid across (u) and along (v). An even count across puts a mesh line on the keel. */
  grid: readonly [number, number];
  /** Point for u in -1..1 and v in 0..1. The outside is the side of dU x dV. */
  at: (u: number, v: number) => Vec3;
  /** Height above the surface, in tiles. Negative values are grooves and darken. */
  relief?: (u: number, v: number) => number;
  paint: (u: number, v: number) => Surface;
  /** Colour of the cut edge and the inside. */
  rim: Surface;
  thickness?: number;
  /** Skip the inward tuck of the rim: enough for small plates that lie on flesh. */
  flush?: boolean;
  /** Also mesh the inside, for plates that can be looked under. */
  inside?: boolean;
}

/** Curved armour plate with visible thickness. */
export function plateOf(o: PlateOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid;
  const thickness = o.thickness ?? 0.016;
  const row = nu + 1;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  const points: Vector3[] = [];
  const normals: Vector3[] = [];
  const e = 0.01;
  const du = new Vector3();
  const dv = new Vector3();
  const sample = (u: number, v: number): Vector3 => new Vector3(...o.at(u, v));
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const v = j / nv;
      du.subVectors(sample(u + e, v), sample(u - e, v));
      dv.subVectors(sample(u, v + e), sample(u, v - e));
      const n = du.cross(dv).normalize();
      const h = o.relief?.(u, v) ?? 0;
      const p = sample(u, v).addScaledVector(n, h);
      points.push(p);
      normals.push(n.clone());
      positions.push(p.x, p.y, p.z);
      surfaces.push(o.paint(u, v));
      occlusion.push(h < 0 ? Math.max(0.35, 1 + h * 55) : 1);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      // Alternate the diagonal so the plate is symmetric about the keel
      if (i < nu / 2) indices.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
      else indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const loop: number[] = [];
  for (let i = 0; i < nu; i++) loop.push(i);
  for (let j = 0; j < nv; j++) loop.push(j * row + nu);
  for (let i = nu; i > 0; i--) loop.push(nv * row + i);
  for (let j = nv; j > 0; j--) loop.push(j * row);
  const centre = points[Math.floor(nv / 2) * row + Math.floor(nu / 2)];
  const first = positions.length / 3;
  const dark = mix(o.rim, { ...o.rim, color: 0x181014 }, 0.6);
  for (const k of loop) {
    const p = points[k];
    const n = normals[k];
    const inward = centre.clone().sub(p).normalize();
    positions.push(p.x, p.y, p.z);
    positions.push(p.x - n.x * thickness + inward.x * thickness * 0.3, p.y - n.y * thickness + inward.y * thickness * 0.3, p.z - n.z * thickness + inward.z * thickness * 0.3);
    positions.push(p.x - n.x * thickness + inward.x * thickness * 3, p.y - n.y * thickness + inward.y * thickness * 3, p.z - n.z * thickness + inward.z * thickness * 3);
    surfaces.push(o.rim, mix(o.rim, dark, 0.4), dark);
    occlusion.push(1, 0.8, 0.45);
  }
  for (let i = 0; i < loop.length; i++) {
    const a = first + i * 3;
    const b = first + ((i + 1) % loop.length) * 3;
    for (let k = 0; k < (o.flush || o.inside ? 1 : 2); k++) indices.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1);
  }
  if (o.inside) {
    const start = positions.length / 3;
    for (let k = 0; k < points.length; k++) {
      const p = points[k];
      const n = normals[k];
      positions.push(p.x - n.x * thickness, p.y - n.y * thickness, p.z - n.z * thickness);
      surfaces.push(dark);
      occlusion.push(0.6);
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = start + j * row + i;
        indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
  }
  return finish(positions, indices, surfaces, occlusion);
}

export interface LoftOptions {
  segments?: number;
  steps?: number;
  /** Side axis. Angle 0 of the section points along tangent x side, a quarter turn along the side axis. */
  side?: Vec3;
  /** Half extents of the section at angle a, as factors of the radius: [along angle 0, along the side axis]. */
  section?: (t: number, a: number) => readonly [number, number];
  /** Height above the section in tiles; grooves darken. */
  relief?: (t: number, a: number) => number;
  /** Only mesh the steps from..to; normals still come from the whole shape, so neighbours join without a seam. */
  range?: readonly [number, number];
}

/** Horn, blade, limb or tail through `points`, with a radius per point, a free cross-section and relief. */
export function loft(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, paint: (t: number, a: number) => Surface, o: LoftOptions = {}): Sculpt {
  if (skeleton.on) return stubSculpt();
  const segments = o.segments ?? 8;
  const steps = o.steps ?? (points.length - 1) * 4;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const p0 = curve.points[0];
  const side = o.side ? new Vector3(...o.side)
    : curve.points[1].clone().sub(p0).cross(curve.points[curve.points.length - 1].clone().sub(p0));
  if (side.lengthSq() < 1e-7) side.set(1, 0.13, 0.07);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const b = side.clone().addScaledVector(tangent, -tangent.dot(side)).normalize();
    const n = tangent.clone().cross(b);
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const pointed = k === radii.length - 2 && radii[k + 1] < radii[k] * 0.12;
    const r = Math.max(0.0006, radii[k] + (radii[k + 1] - radii[k]) * (pointed ? (f - k) ** 1.4 : smooth(f - k)));
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const h = o.relief?.(t, a) ?? 0;
      const [fn, fb] = o.section?.(t, a) ?? [1, 1];
      const x = Math.cos(a) * (r * fn + h);
      const y = Math.sin(a) * (r * fb + h);
      positions.push(c.x + n.x * x + b.x * y, c.y + n.y * x + b.y * y, c.z + n.z * x + b.z * y);
      surfaces.push(paint(t, a));
      occlusion.push(h < 0 ? Math.max(0.35, 1 + h * 55) : 1);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segments; s++) {
      const s1 = (s + 1) % segments;
      const a = i * segments + s;
      const b = i * segments + s1;
      indices.push(a, a + segments, b, b, a + segments, b + segments);
    }
  }
  const end = curve.points[curve.points.length - 1];
  positions.push(end.x, end.y, end.z);
  surfaces.push(paint(1, 0));
  occlusion.push(1);
  const cap = positions.length / 3 - 1;
  for (let s = 0; s < segments; s++) indices.push(cap, steps * segments + ((s + 1) % segments), steps * segments + s);
  const whole = finish(positions, indices, surfaces, occlusion);
  if (!o.range) return whole;
  const [from, to] = o.range;
  const kept = indices.slice(from * segments * 6, to >= steps ? undefined : to * segments * 6);
  whole.geometry.setIndex(kept);
  return compact(whole);
}

/** Drop vertices no triangle uses. */
function compact(source: Sculpt): Sculpt {
  if (skeleton.on) return stubSculpt();
  const index = source.geometry.getIndex()!;
  const position = source.geometry.getAttribute('position');
  const normal = source.geometry.getAttribute('normal');
  const map = new Map<number, number>();
  const positions: number[] = [];
  const normals: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < index.count; i++) {
    const v = index.getX(i);
    let to = map.get(v);
    if (to === undefined) {
      to = map.size;
      map.set(v, to);
      positions.push(position.getX(v), position.getY(v), position.getZ(v));
      normals.push(normal.getX(v), normal.getY(v), normal.getZ(v));
      surfaces.push(source.surfaces[v]);
      occlusion.push(source.occlusion[v]);
    }
    indices.push(to);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(indices);
  return { geometry, surfaces, occlusion: new Float32Array(occlusion) };
}

/** Section of a scythe: a thick back and a drawn-out cutting edge. The edge lies toward angle PI (or 0 when `front`). */
export function bladeSection(thin: number, reach = 1.35, front = false): (t: number, a: number) => readonly [number, number] {
  return (t, a) => {
    const c = front ? Math.cos(a) : -Math.cos(a);
    const keen = Math.min(1, t * 4);
    const edge = Math.max(0, c);
    return [1 + (reach - 1) * edge * keen, 1 + (thin * (1 - 0.55 * edge) - 1) * keen];
  };
}

/** The same colour grown as horn: shell markings are larger than a small spike and would dent it. */
export function polished(surface: Surface): Surface { return { ...surface, detail: S.bone.detail }; }

/** Conical horn with growth rings at the root, from `root` to `tip` colour. */
export function horned(points: ReadonlyArray<Vec3>, radius: number, root: Surface, tip: Surface, o: { segments?: number; steps?: number; rings?: number } = {}): Sculpt {
  const rings = o.rings ?? 0;
  const steps = o.steps ?? 6;
  const from = polished(root);
  const to = polished(tip);
  return loft(points, [radius, radius * 0.7, radius * 0.03], (t) => mix(from, to, t * 1.7 - 0.35), {
    segments: o.segments ?? 6, steps,
    relief: rings ? (t) => (t < 0.5 && Math.round(t * steps) % 2 === 1 ? -radius * 0.14 : 0) : undefined,
  });
}

const SOIL: Surface = { color: 0x68503f, metal: 0, rough: 0.96, detail: Detail.Stone };
const SOIL_LIGHT: Surface = { ...SOIL, color: 0x86694f };
const SOIL_DARK: Surface = { ...SOIL, color: 0x2e2320 };
/** Like the shared mound: rests under the ground until `burrow` lifts it by this much. */
const GROUND_REST = -0.12;

/** Adds the part `mound` as ground heaved up into tilted slabs with cracks between them, open in the middle. */
export function brokenGround(b: ModelBuilder, radius: number, height: number, slabs = 9): void {
  b.part('mound', [0, GROUND_REST, 0]);
  const around = slabs * 6;
  const reach = [0.02, 0.5, 0.62, 0.74, 0.88, 1.02, 1.15];
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const indices: number[] = [];
  const row = around + 1;
  for (let j = 0; j < reach.length; j++) {
    for (let step = 0; step <= around; step++) {
      const i = step % around;
      const slab = Math.floor(i / 6);
      const within = (i % 6) / 6;
      // The first line of every slab is the bottom of a crack
      const crack = within === 0;
      const odd = (k: number): number => noise3(slab * 3.7 + k, 5.3, k * 2.1);
      const wobble = noise3(i * 0.83, 1.5, 4) * 0.035 + noise3(slab * 1.9, j * 0.9, 2) * 0.1;
      const a = ((step + noise3(i * 0.8, j * 1.3, 7) * 0.45) / around) * Math.PI * 2;
      const chip = j === 4 || j === 5 ? noise3(i * 1.9, 3, j) * 0.09 : 0;
      const r = radius * (reach[j] + (wobble + chip) * (j > 1 ? 1 : 0.4 * j));
      const profile = [0.1, 0.4, 0.95, 1, 0.62, 0.22, 0][j];
      const tilt = 1 + odd(1) * 0.45 + (within - 0.5) * odd(4) * 1.1;
      const top = j === reach.length - 1 ? -0.015 : height * profile * tilt * (crack && j > 0 ? 0.2 : 1) + (j > 0 && !crack ? noise3(i * 1.7, j * 1.7, 3) * height * 0.32 : 0);
      positions.push(Math.sin(a) * r, GROUND_REST + top, Math.cos(a) * r);
      surfaces.push(crack || j === 0 ? SOIL_DARK : mix(SOIL, SOIL_LIGHT, noise3(i * 0.7, j * 0.8, 9) * 0.8 + profile * 0.5 - 0.1));
      occlusion.push(crack || j === 0 ? 0.4 : j === 1 ? 0.5 : 1);
    }
  }
  for (let j = 0; j < reach.length - 1; j++) {
    for (let i = 0; i < around; i++) {
      const p = j * row + i;
      indices.push(p, p + row, p + 1, p + 1, p + row, p + row + 1);
    }
  }
  b.addSculpt('mound', finish(positions, indices, surfaces, occlusion));
}
