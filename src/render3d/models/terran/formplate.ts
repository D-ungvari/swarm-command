import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Placement, Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';

/**
 * Armour cut to fit a rounded hull. A `Form` is the hull's surface, addressed by an angle around the
 * section (0 = top, PI / 2 = +X side, PI = belly) and a position along Z. Plates are outlines in those
 * two coordinates, raised off the surface with a chamfered rim, so they follow the hull with even gaps.
 */
export interface Form {
  /** Point `lift` above the surface. */
  at(a: number, z: number, lift: number): Vector3;
  normal(a: number, z: number): Vector3;
}

export interface Section { z: number; w: number; top: number; mid: number; bot: number }

/** Smooth body through cross-sections; `power` 2 is an ellipse, 3 and up gets boxy. */
export function form(sections: readonly Section[], power = 2.6): Form {
  const slope = (key: 'w' | 'top' | 'mid' | 'bot', i: number): number => {
    const a = sections[Math.max(0, i - 1)];
    const b = sections[Math.min(sections.length - 1, i + 1)];
    return (b[key] - a[key]) / (b.z - a.z);
  };
  const sample = (key: 'w' | 'top' | 'mid' | 'bot', z: number): number => {
    let i = 0;
    while (i < sections.length - 2 && z > sections[i + 1].z) i++;
    const a = sections[i];
    const b = sections[i + 1];
    const h = b.z - a.z;
    const t = Math.max(-0.2, Math.min(1.2, (z - a.z) / h));
    const u = 1 - t;
    return a[key] * (1 + 2 * t) * u * u + slope(key, i) * h * t * u * u + b[key] * t * t * (3 - 2 * t) - slope(key, i + 1) * h * t * t * u;
  };
  const surface = (a: number, z: number): Vector3 => {
    const s = Math.sin(a);
    const c = Math.cos(a);
    const r = (Math.abs(s) ** power + Math.abs(c) ** power) ** (-1 / power);
    const mid = sample('mid', z);
    return new Vector3(s * r * sample('w', z), mid + c * r * (c > 0 ? sample('top', z) - mid : mid - sample('bot', z)), z);
  };
  const normal = (a: number, z: number): Vector3 => {
    const da = surface(a + 0.03, z).sub(surface(a - 0.03, z));
    const dz = surface(a, z + 0.01).sub(surface(a, z - 0.01));
    return dz.cross(da).normalize();
  };
  return { normal, at: (a, z, lift) => surface(a, z).addScaledVector(normal(a, z), lift) };
}

class Soup {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly e: number[] = [];

  triangle(a: Vector3, b: Vector3, c: Vector3, normals: readonly Vector3[] | null, outward: Vector3, edge = 0): void {
    const flat = b.clone().sub(a).cross(c.clone().sub(a));
    if (flat.lengthSq() < 1e-14) return;
    flat.normalize();
    const flip = flat.dot(outward) < 0;
    if (flip) flat.negate();
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
      const v = [a, b, c][i];
      const m = normals ? normals[i] : flat;
      this.p.push(v.x, v.y, v.z);
      this.n.push(m.x, m.y, m.z);
      this.e.push(edge);
    }
  }

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, outward: Vector3, edge = 0): void {
    this.triangle(a, b, c, null, outward, edge);
    this.triangle(a, c, d, null, outward, edge);
  }

  finish(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(this.e), 1));
    return geometry;
  }
}

export interface FormPlateOptions {
  /** Height of the top face and of the foot of the rim above the surface. */
  lift?: number;
  foot?: number;
  bevel?: number;
  /** How finely faces and edges are divided to follow the curve. */
  steps?: number;
  /** Tiles per radian, used to keep the rim even. */
  radius?: number;
}

/** Plate from an outline of [angle, z] corners, in either winding. */
export function formPlate(f: Form, outline: ReadonlyArray<readonly [number, number]>, options: FormPlateOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { lift = 0.022, foot = -0.012, bevel = 0.009, steps = 3, radius = 0.32 } = options;
  let points = outline.map(([a, z]) => new Vector2(a * radius, z));
  if (ShapeUtils.area(points) < 0) points = points.reverse();
  const count = points.length;
  const inset = points.map((p, i) => {
    const d0 = p.clone().sub(points[(i + count - 1) % count]).normalize();
    const d1 = points[(i + 1) % count].clone().sub(p).normalize();
    const mitre = new Vector2(-d0.y - d1.y, d0.x + d1.x).normalize();
    return p.clone().addScaledVector(mitre, bevel / Math.max(0.4, mitre.dot(new Vector2(-d0.y, d0.x))));
  });
  const place = (p: Vector2, height: number): Vector3 => f.at(p.x / radius, p.y, height);
  const facing = (p: Vector2): Vector3 => f.normal(p.x / radius, p.y);
  const soup = new Soup();
  for (const [i, j, k] of ShapeUtils.triangulateShape(inset, [])) {
    const [a, b, c] = [inset[i], inset[j], inset[k]];
    const mix = (u: number, v: number): Vector2 => new Vector2(
      a.x + (b.x - a.x) * u / steps + (c.x - a.x) * v / steps, a.y + (b.y - a.y) * u / steps + (c.y - a.y) * v / steps);
    const face = (p: Vector2, q: Vector2, r: Vector2): void => {
      const normals = [facing(p), facing(q), facing(r)];
      soup.triangle(place(p, lift), place(q, lift), place(r, lift), normals, normals[0]);
    };
    for (let u = 0; u < steps; u++) {
      for (let v = 0; v < steps - u; v++) {
        face(mix(u, v), mix(u + 1, v), mix(u, v + 1));
        if (u + v < steps - 1) face(mix(u + 1, v), mix(u + 1, v + 1), mix(u, v + 1));
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    for (let s = 0; s < steps; s++) {
      const o0 = points[i].clone().lerp(points[j], s / steps);
      const o1 = points[i].clone().lerp(points[j], (s + 1) / steps);
      const i0 = inset[i].clone().lerp(inset[j], s / steps);
      const i1 = inset[i].clone().lerp(inset[j], (s + 1) / steps);
      const rim0 = place(o0, lift - bevel);
      const rim1 = place(o1, lift - bevel);
      const outward = rim0.clone().sub(place(i0, lift - bevel)).normalize();
      soup.quad(rim0, rim1, place(i1, lift), place(i0, lift), outward.clone().add(facing(o0)), 1);
      soup.quad(place(o0, foot), place(o1, foot), rim1, rim0, outward);
    }
  }
  return soup.finish();
}

/** The bare hull between two angles and two sections, closed at both ends (and along the cut when not a full turn). */
export function formSkin(f: Form, a0: number, a1: number, z0: number, z1: number, lift: number, across = 20, along = 8): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const soup = new Soup();
  const grid: Vector3[][] = [];
  const normals: Vector3[][] = [];
  for (let i = 0; i <= along; i++) {
    const z = z0 + ((z1 - z0) * i) / along;
    grid.push(Array.from({ length: across + 1 }, (_, j) => f.at(a0 + ((a1 - a0) * j) / across, z, lift)));
    normals.push(Array.from({ length: across + 1 }, (_, j) => f.normal(a0 + ((a1 - a0) * j) / across, z)));
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const n = normals[i][j];
      soup.triangle(grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], [n, normals[i][j + 1], normals[i + 1][j + 1]], n);
      soup.triangle(grid[i][j], grid[i + 1][j + 1], grid[i + 1][j], [n, normals[i + 1][j + 1], normals[i + 1][j]], n);
    }
  }
  for (const [ring, dir] of [[grid[0], -1], [grid[along], 1]] as const) {
    const centre = ring.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(ring.length);
    for (let j = 0; j < across; j++) soup.triangle(centre, ring[j], ring[j + 1], null, new Vector3(0, 0, dir));
  }
  if (a1 - a0 < Math.PI * 1.99) {
    const inward = new Vector3(-Math.sin((a0 + a1) / 2), -Math.cos((a0 + a1) / 2), 0);
    for (let i = 0; i < along; i++) soup.quad(grid[i][0], grid[i + 1][0], grid[i + 1][across], grid[i][across], inward);
  }
  return soup.finish();
}

/** Placement that stands a +Y shape on the hull, its Z axis running along the hull; `turn` spins it on the spot. */
export function seat(f: Form, a: number, z: number, lift = 0, turn = 0): Placement {
  const up = f.normal(a, z);
  const along = f.at(a, z + 0.01, 0).sub(f.at(a, z - 0.01, 0));
  const right = up.clone().cross(along).normalize();
  const basis = new Matrix4().makeBasis(right, up, right.clone().cross(up));
  const q = new Quaternion().setFromRotationMatrix(basis).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn));
  const e = new Euler().setFromQuaternion(q, 'YXZ');
  const p = f.at(a, z, lift);
  return { at: [p.x, p.y, p.z] as Vec3, rot: [e.x, e.y, e.z] as Vec3 };
}
