import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { footAhead, footLift, noise3, smooth, type AnimState, type PartPose, type Sculpt, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { mix, tube } from './anatomy';

/** Meshes for the small swarm: thick shell plates over any curved grid, swollen sacs and raised lips. */

function finish(positions: number[], indices: number[], surfaces: Surface[], occlusion?: number[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: occlusion ? new Float32Array(occlusion) : new Float32Array(surfaces.length).fill(1) };
}

export interface PlateOptions {
  /** Cells across (u) and along (v). */
  grid: readonly [number, number];
  thickness: number;
  paint: (u: number, v: number) => Surface;
  rim: Surface;
  under: Surface;
  /** Skip the rim on the v = 0 edge, for plates that start under another one. */
  openFront?: boolean;
  /** Plain edge with half the triangles, for small plates. */
  plain?: boolean;
}

/**
 * Shell plate over `point(u, v)`, u in -1..1 and v in 0..1, with a rounded edge of real thickness that
 * tucks under. The outer side is where du x dv points for a grid that runs left to right and front to back.
 */
export function plateOver(point: (u: number, v: number) => Vec3, o: PlateOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid;
  const row = nu + 1;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const top: Vector3[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const v = j / nv;
      const p = new Vector3(...point(u, v));
      top.push(p);
      positions.push(p.x, p.y, p.z);
      surfaces.push(o.paint(u, v));
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const normal = (i: number, j: number): Vector3 => {
    const du = top[j * row + Math.min(nu, i + 1)].clone().sub(top[j * row + Math.max(0, i - 1)]);
    const dv = top[Math.min(nv, j + 1) * row + i].clone().sub(top[Math.max(0, j - 1) * row + i]);
    return du.cross(dv).normalize();
  };
  // Boundary, counter to the winding of the face: left side down, rear edge, right side up, front edge
  const loop: Array<[number, number]> = [];
  for (let j = 0; j <= nv; j++) loop.push([0, j]);
  for (let i = 1; i <= nu; i++) loop.push([i, nv]);
  for (let j = nv - 1; j >= 0; j--) loop.push([nu, j]);
  if (!o.openFront) for (let i = nu - 1; i >= 0; i--) loop.push([i, 0]);
  const first = positions.length / 3;
  const t = o.thickness;
  for (const [i, j] of loop) {
    const p = top[j * row + i];
    const n = normal(i, j);
    const inner = top[Math.max(1, Math.min(nv - 1, j)) * row + Math.max(1, Math.min(nu - 1, i))];
    const deep = top[Math.max(2, Math.min(nv - 2, j)) * row + Math.max(2, Math.min(nu - 2, i))] ?? inner;
    const out = p.clone().sub(inner).addScaledVector(n, -p.clone().sub(inner).dot(n));
    if (out.lengthSq() > 1e-12) out.normalize();
    const push = (q: Vector3, s: Surface): void => { positions.push(q.x, q.y, q.z); surfaces.push(s); };
    push(p, o.rim);
    if (!o.plain) push(p.clone().addScaledVector(n, -t * 0.35).addScaledVector(out, t * 0.42), o.rim);
    push(p.clone().addScaledVector(n, -t).addScaledVector(out, t * 0.1), mix(o.rim, o.under, 0.6));
    if (!o.plain) push(deep.clone().addScaledVector(n, -t * 1.1), o.under);
  }
  const rows = o.plain ? 2 : 4;
  for (let i = 0; i < loop.length - 1; i++) {
    const a = first + i * rows;
    for (let k = 0; k < rows - 1; k++) indices.push(a + k, a + rows + k, a + 1 + k, a + rows + k, a + rows + 1 + k, a + 1 + k);
  }
  return finish(positions, indices, surfaces);
}

export interface BlobOptions {
  at: Vec3;
  radii: Vec3;
  /** Segments around and rings from pole to pole. */
  grid: readonly [number, number];
  /** Axis that joins the poles. */
  axis?: 'y' | 'z';
  /** Relief along the direction (x, y, z) from the centre, in tiles. */
  relief?: (x: number, y: number, z: number) => number;
  /** Colour by direction from the centre. */
  paint: Surface | ((x: number, y: number, z: number) => Surface);
}

/** Swollen sac or eye: an ellipsoid with relief, painted by direction, without a seam. */
export function blob(o: BlobOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [around, rings] = o.grid;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const put = (polar: number, turn: number): void => {
    const s = Math.sin(polar);
    const c = Math.cos(polar);
    const x = s * Math.sin(turn);
    const y = o.axis === 'z' ? -s * Math.cos(turn) : c;
    const z = o.axis === 'z' ? c : s * Math.cos(turn);
    const r = o.relief ? o.relief(x, y, z) : 0;
    positions.push(o.at[0] + x * (o.radii[0] + r), o.at[1] + y * (o.radii[1] + r), o.at[2] + z * (o.radii[2] + r));
    surfaces.push(typeof o.paint === 'function' ? o.paint(x, y, z) : o.paint);
  };
  put(0, 0);
  for (let j = 1; j < rings; j++) for (let i = 0; i < around; i++) put((j / rings) * Math.PI, (i / around) * Math.PI * 2);
  put(Math.PI, 0);
  const last = positions.length / 3 - 1;
  for (let i = 0; i < around; i++) {
    const n = (i + 1) % around;
    indices.push(0, 1 + i, 1 + n);
    for (let j = 0; j < rings - 2; j++) {
      const a = 1 + j * around;
      indices.push(a + i, a + around + i, a + n, a + n, a + around + i, a + around + n);
    }
    const b = 1 + (rings - 2) * around;
    indices.push(last, b + n, b + i);
  }
  return finish(positions, indices, surfaces);
}

/** Raised lip around an opening: a closed cord laid on a surface. `at` maps 0..1 to a point on it. */
export function lip(at: (t: number) => Vec3, steps: number, radius: number, paint: Surface | ((t: number) => Surface), segments = 6): Sculpt {
  if (skeleton.on) return stubSculpt();
  const centre = new Vector3();
  const path: Vector3[] = [];
  for (let i = 0; i < steps; i++) { path.push(new Vector3(...at(i / steps))); centre.add(path[i]); }
  centre.divideScalar(steps);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let i = 0; i < steps; i++) {
    const tangent = path[(i + 1) % steps].clone().sub(path[(i + steps - 1) % steps]).normalize();
    const out = path[i].clone().sub(centre);
    out.addScaledVector(tangent, -out.dot(tangent)).normalize();
    const up = tangent.clone().cross(out);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const p = path[i].clone().addScaledVector(out, Math.cos(a) * radius).addScaledVector(up, Math.sin(a) * radius);
      positions.push(p.x, p.y, p.z);
      surfaces.push(typeof paint === 'function' ? paint(i / steps) : paint);
      const q = ((i + 1) % steps) * segments;
      const n = (s + 1) % segments;
      indices.push(i * segments + s, i * segments + n, q + s, i * segments + n, q + n, q + s);
    }
  }
  return finish(positions, indices, surfaces);
}

/** Ridged cell pattern in 0..1: 0 inside a cell, 1 on the thin web between cells. */
export function web(x: number, y: number, z: number, scale: number): number {
  const a = Math.abs(noise3(x * scale + 4.1, y * scale, z * scale));
  const b = Math.abs(noise3(x * scale, y * scale + 7.7, z * scale + 2.3));
  return Math.max(0, 1 - Math.min(a, b) * 5);
}

/** Tooth, thorn or claw with very few triangles, for the many tiny points. */
export function thorn(points: ReadonlyArray<Vec3>, radius: number, base: Surface, tip: Surface, segments = 5, steps = 3): Sculpt {
  return tube(points, [radius, radius * 0.7, 0.0006], (t) => mix(base, tip, t * 2 - 0.4), { segments, steps });
}

/** Rotation of a body part, row by row, plus where its joint is now. One is reused by all models: fill, use, forget. */
const frame = new Float64Array(12);

/** Remember how `pose` moves the body around `pivot`, so that `plant` can keep feet on the ground whatever the body does. */
export function holdBody(pose: PartPose, pivot: Vec3): void {
  const cx = Math.cos(pose.rx); const sx = Math.sin(pose.rx);
  const cy = Math.cos(pose.ry); const sy = Math.sin(pose.ry);
  const cz = Math.cos(pose.rz); const sz = Math.sin(pose.rz);
  frame[0] = cy * cz + sy * sx * sz; frame[1] = -cy * sz + sy * sx * cz; frame[2] = sy * cx;
  frame[3] = cx * sz; frame[4] = cx * cz; frame[5] = -sx;
  frame[6] = -sy * cz + cy * sx * sz; frame[7] = sy * sz + cy * sx * cz; frame[8] = cy * cx;
  frame[9] = pivot[0] + pose.x; frame[10] = pivot[1] + pose.y; frame[11] = pivot[2] + pose.z;
}

/** A sprawled two-part leg, modelled pointing straight out to its side. Lengths and angles are worked out once. */
export interface Limb {
  side: number;
  /** Hip in body space, relative to the pivot of the body. */
  hip: Vec3;
  /** Where the foot rests in model space. */
  rest: Vec3;
  thigh: number; shin: number; thighAngle: number; shinAngle: number;
}

/** `knee` and `foot` are [out, up] from the hip as modelled. */
export function limbOf(side: number, pivot: Vec3, hip: Vec3, knee: readonly [number, number], foot: readonly [number, number], rest: Vec3): Limb {
  return {
    side, rest, hip: [hip[0] - pivot[0], hip[1] - pivot[1], hip[2] - pivot[2]],
    thigh: Math.hypot(knee[0], knee[1]), shin: Math.hypot(foot[0] - knee[0], foot[1] - knee[1]),
    thighAngle: Math.atan2(knee[1], knee[0]), shinAngle: Math.atan2(foot[1] - knee[1], foot[0] - knee[0]),
  };
}

/** Put the foot at (x, y, z) in model space, knee up. Call `holdBody` first. */
export function plant(upper: PartPose, lower: PartPose, limb: Limb, x: number, y: number, z: number): void {
  const px = x - frame[9]; const py = y - frame[10]; const pz = z - frame[11];
  // Back into the space of the body, then from the hip
  const tx = (frame[0] * px + frame[3] * py + frame[6] * pz - limb.hip[0]) * limb.side;
  const ty = frame[1] * px + frame[4] * py + frame[7] * pz - limb.hip[1];
  const tz = frame[2] * px + frame[5] * py + frame[8] * pz - limb.hip[2];
  const out = Math.hypot(tx, tz);
  const { thigh, shin } = limb;
  const reach = Math.max(Math.abs(thigh - shin) + 1e-4, Math.min(thigh + shin - 1e-4, Math.hypot(out, ty)));
  const lift = Math.atan2(ty, out);
  const a = lift + Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach))));
  const b = Math.atan2(Math.sin(lift) * reach - Math.sin(a) * thigh, Math.cos(lift) * reach - Math.cos(a) * thigh);
  upper.ry = -limb.side * Math.atan2(tz, tx);
  upper.rx = 0;
  upper.rz = limb.side * (a - limb.thighAngle);
  lower.rx = lower.ry = 0;
  lower.rz = limb.side * (b - limb.shinAngle - (a - limb.thighAngle));
}

/** Growth lines across a plate: `count` steps along v, each rising toward its rear edge, 0..1. */
export const lamella = (v: number, count: number): number => { const f = v * count; return (f - Math.floor(f)) ** 2; };

/** Height of a foot in its swing like `footLift`, but it leaves and meets the ground smartly instead of brushing along it. */
export function footClear(stride: number, length: number, offset: number, stance: number): number {
  return Math.sqrt(footLift(stride, length, offset, stance));
}

/** Where the foot of a limb stands right now, in model space; filled by `stepTo`. */
export const step = { x: 0, y: 0, z: 0 };
/** Tiles the body covers per radian when it turns on the spot. */
const TURN_RADIUS = 0.375;

/** One foot of a walking cycle `length` tiles long: planted while the body passes over it, and stepping round the body when it turns on the spot. */
export function stepTo(limb: Limb, s: AnimState, length: number, offset: number, stance: number, going: number, height: number): void {
  const ahead = footAhead(s.stride, length, offset + s.seed, stance);
  const lift = footClear(s.stride, length, offset + s.seed, stance);
  const spin = (1 - going) * Math.max(-1, Math.min(1, s.turn * 0.5));
  const angle = (ahead / TURN_RADIUS) * spin;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  step.x = limb.rest[0] * cos + limb.rest[2] * sin;
  step.z = limb.rest[2] * cos - limb.rest[0] * sin + ahead * going;
  step.y = lift * height * Math.max(going, smooth(Math.abs(spin)));
}
