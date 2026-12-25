import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import { S, smooth, type Animator, type AnimState, type ModelBuilder, type PartPose, type Sculpt, type Sdf, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { mix } from './anatomy';

/** Armour, blades and leg motion of the Ultralisk. */

const v3 = (p: Vec3): Vector3 => new Vector3(p[0], p[1], p[2]);

const times = (p: Vec3, k: number): Vec3 => [p[0] * k, p[1] * k, p[2] * k];

/** Everything that `b` is given from now on is made `k` times as large: joints, shapes and where they sit. */
export function sized(b: ModelBuilder, k: number): ModelBuilder {
  const { part, add, addSculpt } = b;
  const placed = (at: Parameters<ModelBuilder['add']>[3] = {}): Parameters<ModelBuilder['add']>[3] => ({
    ...at, at: times(at.at ?? [0, 0, 0], k), scale: typeof at.scale === 'object' ? times(at.scale, k) : (at.scale ?? 1) * k,
  });
  b.part = (name, pivot = [0, 0, 0], parent) => part.call(b, name, times(pivot, k), parent) as ModelBuilder;
  b.add = (name, geometry, surface, at, mirror) => add.call(b, name, geometry, surface, placed(at), mirror) as ModelBuilder;
  b.addSculpt = (name, sculpt, at, options) => addSculpt.call(b, name, sculpt, placed(at), options) as ModelBuilder;
  return b;
}

const drawn = {} as AnimState;
/** Motion that was written for the size as drawn, for a model made with `sized`. */
export function atSize(k: number, animate: Animator): Animator {
  return (p, s) => {
    Object.assign(drawn, s);
    drawn.stride = s.stride / k;
    animate(p, drawn);
    for (const name in p) { const pose = p[name]; pose.x *= k; pose.y *= k; pose.z *= k; }
  };
}

function finish(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/** Smooth interpolation through [position, value] rows sorted by rising position. */
export function profile(rows: ReadonlyArray<readonly [number, number]>): (x: number) => number {
  return (x) => {
    if (x <= rows[0][0]) return rows[0][1];
    for (let i = 1; i < rows.length; i++) {
      if (x > rows[i][0]) continue;
      const [x0, y0] = rows[i - 1];
      const [x1, y1] = rows[i];
      const h = x1 - x0;
      const slope = (a: number, b: number): number => (rows[b][1] - rows[a][1]) / (rows[b][0] - rows[a][0]);
      const m0 = slope(Math.max(0, i - 2), i) * h;
      const m1 = slope(i - 1, Math.min(rows.length - 1, i + 1)) * h;
      const t = (x - x0) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      return y0 * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
    }
    return rows[rows.length - 1][1];
  };
}

/** Surface relief that is only worked out close to the surface, which keeps meshing quick. */
export function relief(sdf: Sdf, height: Sdf, band = 0.16): Sdf {
  return (x, y, z) => {
    const d = sdf(x, y, z);
    return d > band || d < -band ? d : d - height(x, y, z);
  };
}

export interface SlabOptions {
  /** Point on the outer face; u runs -1..1 across, v 0..1 from root to free edge. */
  at: (u: number, v: number) => Vec3;
  paint: (u: number, v: number) => Surface;
  /** A point behind the plate; tells outside from inside. */
  core: Vec3;
  grid: readonly [number, number];
  thickness: number;
  rim: Surface;
  /** How far the underside runs back in, in tiles. */
  tuck?: number;
  /** Also close the root edge with a lip, for plates whose front is in view. */
  closed?: boolean;
}

/** Curved armour plate of real thickness: outer face, rounded rim and the underside near the rim. */
export function slab(o: SlabOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid;
  const row = nu + 1;
  const top: Vector3[] = [];
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const p = v3(o.at(u, j / nv));
      top.push(p);
      positions.push(p.x, p.y, p.z);
      surfaces.push(o.paint(u, j / nv));
    }
  }
  const core = v3(o.core);
  const across = new Vector3();
  const along = new Vector3();
  const normalAt = (i: number, j: number): Vector3 => {
    across.copy(top[j * row + Math.min(nu, i + 1)]).sub(top[j * row + Math.max(0, i - 1)]);
    along.copy(top[Math.min(nv, j + 1) * row + i]).sub(top[Math.max(0, j - 1) * row + i]);
    return new Vector3().crossVectors(across, along).normalize();
  };
  const mi = nu >> 1;
  const mj = nv >> 1;
  const flip = normalAt(mi, mj).dot(top[mj * row + mi].clone().sub(core)) < 0;
  const face = (a: number, b: number, c: number): void => { if (flip) indices.push(a, c, b); else indices.push(a, b, c); };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      face(a, a + 1, a + row);
      face(a + 1, a + row + 1, a + row);
    }
  }
  const under = mix(o.rim, S.claw, 0.7);
  const tuck = o.tuck ?? o.thickness * 3;
  // The rounded lip shares the outer face's edge vertices, so light rolls over it
  const loop: Array<readonly [number, number]> = [];
  for (let j = 0; j <= nv; j++) loop.push([0, j]);
  for (let i = 1; i <= nu; i++) loop.push([i, nv]);
  for (let j = nv - 1; j >= 0; j--) loop.push([nu, j]);
  if (o.closed) for (let i = nu - 1; i >= 0; i--) loop.push([i, 0]);
  const inner = new Vector3();
  const first = positions.length / 3;
  for (const [i, j] of loop) {
    const k = j * row + i;
    const p = top[k];
    const n = normalAt(i, j).multiplyScalar(flip ? -1 : 1);
    const stepIn = Math.max(1, Math.round(nu * 0.12));
    const from = top[(j === nv ? j - 1 : j === 0 && o.closed ? 1 : j) * row + (i === 0 ? stepIn : i === nu ? nu - stepIn : i)];
    inner.copy(from).sub(p).normalize();
    const t = o.thickness;
    positions.push(p.x - n.x * t * 0.55 - inner.x * t * 0.35, p.y - n.y * t * 0.55 - inner.y * t * 0.35, p.z - n.z * t * 0.55 - inner.z * t * 0.35);
    positions.push(p.x - n.x * t * 1.1 + inner.x * t * 0.25, p.y - n.y * t * 1.1 + inner.y * t * 0.25, p.z - n.z * t * 1.1 + inner.z * t * 0.25);
    positions.push(p.x - n.x * t * 1.2 + inner.x * tuck, p.y - n.y * t * 1.2 + inner.y * tuck, p.z - n.z * t * 1.2 + inner.z * tuck);
    surfaces.push(o.rim, mix(o.rim, under, 0.6), under);
  }
  const side = (a: number, b: number, c: number, d: number): void => {
    if (flip) indices.push(a, c, b, b, c, d); else indices.push(a, b, c, b, d, c);
  };
  for (let i = 0; i < loop.length - 1; i++) {
    const a = loop[i][1] * row + loop[i][0];
    const b = loop[i + 1][1] * row + loop[i + 1][0];
    const k = first + i * 3;
    side(a, b, k, k + 3);
    side(k, k + 3, k + 1, k + 4);
    side(k + 1, k + 4, k + 2, k + 5);
  }
  return finish(positions, indices, surfaces);
}

export interface GreaveOptions {
  /** Limb axis that the plate wraps, from its root to its free edge. */
  from: Vec3;
  to: Vec3;
  radii: readonly [number, number, number];
  /** Direction the plate faces. */
  facing: Vec3;
  /** Half angle it wraps. */
  wrap: number;
  /** How far the free edge comes to a point. */
  point: number;
  /** Outward flick of the free edge. */
  flare: number;
  keel?: number;
  thickness?: number;
  /** How far the underside runs back in; keep it short on low, flat plates. */
  tuck?: number;
  grid?: readonly [number, number];
}

/** Plate wrapped round a limb, with a keel, a pointed free edge and small teeth. */
export function greave(o: GreaveOptions, base: Surface, rim: Surface, crest: Surface = base): Sculpt {
  const from = v3(o.from);
  const axis = v3(o.to).sub(from);
  const length = axis.length();
  axis.normalize();
  const front = v3(o.facing);
  front.addScaledVector(axis, -front.dot(axis)).normalize();
  const side = new Vector3().crossVectors(axis, front);
  const [r0, r1, r2] = o.radii;
  const keel = o.keel ?? 0.03;
  const p = new Vector3();
  return slab({
    at: (u, v) => {
      const a = u * o.wrap * (0.82 + 0.18 * Math.sin(v * 2.4));
      const edge = Math.abs(u);
      const r = r0 * (1 - v) * (1 - v) + 2 * r1 * v * (1 - v) + r2 * v * v + o.flare * v ** 3
        + keel * Math.exp(-((u * 4.5) ** 2)) * (0.4 + v * 0.6) - 0.016 * Math.exp(-(((edge - 0.4) * 9) ** 2));
      const teeth = 0.13 * (0.5 - Math.abs(((edge * 2.5 + 0.5) % 1) - 0.5)) * o.point * 2;
      const down = v * (length + o.point * (1 - edge ** 1.3) - teeth) - (1 - v) * edge * edge * 0.12 * length;
      p.copy(from).addScaledVector(axis, down).addScaledVector(front, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
      return [p.x, p.y, p.z];
    },
    paint: (u, v) => mix(mix(crest, base, (Math.abs(u) - 0.35) * 4), rim, (Math.max(Math.abs(u) ** 2, v ** 1.5) - 0.74) * 3.4),
    core: [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2, (o.from[2] + o.to[2]) / 2],
    grid: o.grid ?? [12, 6], thickness: o.thickness ?? 0.032, rim, tuck: o.tuck ?? r0 * 0.6,
  });
}

export interface ScytheOptions {
  points: ReadonlyArray<Vec3>;
  /** Blade width and thickness at even steps along its length. */
  width: ReadonlyArray<number>;
  thickness: ReadonlyArray<number>;
  /** Normal of the blade's flat. */
  up: Vec3;
  /** +1 when the cutting edge lies to the right of travel seen against `up`, -1 when left. */
  edge: 1 | -1;
  steps?: number;
  /** Growth rings that ripple the back near the root. */
  rings?: number;
}

// Half section from the back to the cutting edge: [across, height]. A groove runs behind the bevel.
const SECTION = [[-0.5, 0], [-0.46, 0.34], [-0.3, 0.5], [-0.12, 0.4], [-0.02, 0.27], [0.1, 0.36], [0.24, 0.24], [0.5, 0]] as const;

/** Curved reaping blade: blunt back, blood groove, ground bevel and a keen, nicked edge. */
export function scythe(o: ScytheOptions, paint: (t: number, across: number) => Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const steps = o.steps ?? 28;
  const curve = new CatmullRomCurve3(o.points.map(v3), false, 'centripetal');
  const up = v3(o.up).normalize();
  const sample = (list: ReadonlyArray<number>, t: number): number => {
    const f = t * (list.length - 1);
    const k = Math.min(list.length - 2, Math.floor(f));
    return list[k] + (list[k + 1] - list[k]) * (k === list.length - 2 ? f - k : smooth(f - k));
  };
  const count = SECTION.length;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (const face of [1, -1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const c = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const n = up.clone().addScaledVector(tangent, -tangent.dot(up)).normalize();
      const e = tangent.clone().cross(n).multiplyScalar(o.edge);
      const w = Math.max(0.002, sample(o.width, t));
      const h = Math.max(0.001, sample(o.thickness, t));
      const ring = (o.rings ?? 0) * (0.5 - Math.abs(((i / 3) % 1) - 0.34)) * Math.max(0, 1 - t * 1.5);
      for (const [x, y] of SECTION) {
        const across = x * w - (x < -0.4 ? ring * w : 0);
        const height = y * h * face * (1 + (x < 0 ? ring * 1.5 : 0));
        positions.push(c.x + e.x * across + n.x * height, c.y + e.y * across + n.y * height, c.z + e.z * across + n.z * height);
        surfaces.push(paint(t, x));
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let s = 0; s < count - 1; s++) {
        const a = base + i * count + s;
        const b = a + 1;
        const c = a + count;
        const d = c + 1;
        if (face * o.edge > 0) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    }
  }
  return finish(positions, indices, surfaces);
}

export interface LegRig {
  hip: Vec3;
  ankle: Vec3;
  /** Lengths of thigh and shank in the plane the knee bends in. */
  upper: number; lower: number;
  /** Angle between them at rest, and the thigh's own angle from straight down. */
  bend: number; thigh: number;
  side: number;
}

export function legRig(hip: Vec3, knee: Vec3, ankle: Vec3, side: number): LegRig {
  const thigh = Math.atan2(knee[2] - hip[2], hip[1] - knee[1]);
  const shank = Math.atan2(ankle[2] - knee[2], knee[1] - ankle[1]);
  return {
    hip: [hip[0] * side, hip[1], hip[2]], ankle: [ankle[0] * side, ankle[1], ankle[2]], side, thigh, bend: thigh - shank,
    upper: Math.hypot(knee[1] - hip[1], knee[2] - hip[2]), lower: Math.hypot(ankle[1] - knee[1], ankle[2] - knee[2]),
  };
}

const point = { x: 0, y: 0, z: 0 };
/** Take `point` from the space around a joint into the space of the part that hangs on it. */
function enter(pose: PartPose, pivot: Vec3): void {
  let x = point.x - pivot[0] - pose.x;
  let y = point.y - pivot[1] - pose.y;
  let z = point.z - pivot[2] - pose.z;
  let c = Math.cos(pose.ry);
  let s = Math.sin(pose.ry);
  [x, z] = [x * c - z * s, x * s + z * c];
  c = Math.cos(pose.rx);
  s = Math.sin(pose.rx);
  [y, z] = [y * c + z * s, z * c - y * s];
  c = Math.cos(pose.rz);
  s = Math.sin(pose.rz);
  [x, y] = [x * c + y * s, y * c - x * s];
  point.x = x + pivot[0];
  point.y = y + pivot[1];
  point.z = z + pivot[2];
}

/**
 * Stand the ankle at its rest place plus (`dx`, `dy`, `dz`) in the model's own space, whatever the trunk above does: a planted
 * foot stays on its spot while the body sinks, rolls and twists over it. `toe` tips the foot forward onto its claws.
 */
export function plant(
  rig: LegRig, thigh: PartPose, shank: PartPose, foot: PartPose, dx: number, dy: number, dz: number, toe: number,
  body: PartPose, bodyPivot: Vec3, hips: PartPose | null, hipsPivot: Vec3,
): void {
  point.x = rig.ankle[0] + dx;
  point.y = rig.ankle[1] + dy;
  point.z = rig.ankle[2] + dz;
  enter(body, bodyPivot);
  if (hips) enter(hips, hipsPivot);
  const x = point.x - rig.hip[0];
  const y = point.y - rig.hip[1];
  const z = point.z - rig.hip[2];
  const out = rig.ankle[0] - rig.hip[0];
  // How far the knee must fold to span the distance
  const span = Math.sqrt(Math.max(0.01, x * x + y * y + z * z - out * out));
  const reach = Math.max(Math.abs(rig.upper - rig.lower) + 0.03, Math.min((rig.upper + rig.lower) * 0.999, span));
  const fold = Math.PI - Math.acos(Math.max(-1, Math.min(1, (rig.upper * rig.upper + rig.lower * rig.lower - reach * reach) / (2 * rig.upper * rig.lower))));
  shank.rx = fold - rig.bend;
  const lower = rig.thigh - fold;
  const y0 = -Math.cos(rig.thigh) * rig.upper - Math.cos(lower) * rig.lower;
  const z0 = Math.sin(rig.thigh) * rig.upper + Math.sin(lower) * rig.lower;
  // Swing out sideways, then fore and aft
  const arm = Math.hypot(out, y0);
  thigh.rz = -Math.acos(Math.max(-1, Math.min(1, x / arm))) - Math.atan2(y0, out);
  const y1 = out * Math.sin(thigh.rz) + y0 * Math.cos(thigh.rz);
  let swing = Math.atan2(z, y) - Math.atan2(z0, y1);
  if (swing > Math.PI) swing -= 2 * Math.PI; else if (swing < -Math.PI) swing += 2 * Math.PI;
  thigh.rx = swing;
  foot.rx = toe - body.rx - (hips ? hips.rx : 0) - thigh.rx - shank.rx;
  foot.ry = -body.ry - (hips ? hips.ry : 0);
  foot.rz = -body.rz - (hips ? hips.rz : 0) - thigh.rz;
}
