import { BufferAttribute, BufferGeometry, Color, Matrix3, Matrix4, Vector3 } from 'three';
import { buildLods, type LodRange } from './lod';
import { Detail, type Surface } from './surfaces';
import { placementMatrix, type Placement, type Vec3 } from './geometry';
import type { Sculpt } from './sdf';

/** Local pose of one part, relative to its rest position. Angles in radians, YXZ order. */
export interface PartPose {
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  sx: number; sy: number; sz: number;
}

/** Everything an animation may react to. All blends are already smoothed by the renderer. */
export interface AnimState {
  /** Seconds, continuous. Offset per unit so groups do not move in lockstep. */
  time: number;
  /** Per-entity constant in 0..1 for variation. */
  seed: number;
  /** 0 = standing, 1 = moving at full speed. */
  move: number;
  /** Distance walked in tiles; drive leg cycles with this so feet do not slide. */
  stride: number;
  /** Turn rate in radians per second (positive = turning toward +X/right). */
  turn: number;
  /** Seconds since the last shot or strike; large when not fighting. */
  sinceAttack: number;
  /** Seconds between attacks. */
  attackPeriod: number;
  /** 0..1: engaged with a target right now (weapon raised). */
  combat: number;
  /** Yaw of the target relative to the body, radians; for turrets and heads. */
  aim: number;
  /** Alternate form: siege mode, burrow, hellbat, assault viking, deployed liberator, ... 0..1. */
  alt: number;
  /** Worker only: 0..1 harvesting, building or repairing right now. */
  work: number;
  /** Worker only: 0 none, 1 minerals, 2 gas. */
  cargo: number;
  /** 0 = alive, rises to 1 over the death animation. */
  death: number;
  /** Buildings: 0..1 construction progress. */
  build: number;
  /** Buildings: 0..1 busy producing or researching. */
  busy: number;
  /** Remaining health 0..1. */
  health: number;
}

export type Poses = Record<string, PartPose>;

export interface ModelMeta {
  /** Height of the top of the model in tiles (health bar, hit testing). */
  height: number;
  /** Selection-circle radius in tiles. */
  radius: number;
  /** Air units: hover height of the model origin above the ground. */
  hover?: number;
  /** Points shots leave from: part name plus rest position in model space. */
  muzzles?: ReadonlyArray<{ part: string; at: Vec3 }>;
  /** Engine glow points for exhaust effects. */
  exhausts?: ReadonlyArray<{ part: string; at: Vec3 }>;
}

export type Animator = (p: Poses, s: AnimState) => void;

interface PartRecord {
  name: string;
  parent: number;
  pivot: Vec3;
}

export interface ModelStats { triangles: number; vertices: number; parts: number }

/** Finished model: one merged geometry plus a small rigid skeleton. */
export class Model {
  readonly poses: Poses = {};
  private readonly poseList: PartPose[] = [];
  private readonly globals: Float64Array;
  readonly partIndex = new Map<string, number>();
  /** Index ranges by detail level. */
  readonly lods: readonly LodRange[];

  constructor(
    readonly geometry: BufferGeometry,
    readonly parts: ReadonlyArray<PartRecord>,
    readonly meta: ModelMeta,
    readonly animate: Animator,
  ) {
    parts.forEach((part, i) => {
      const pose: PartPose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
      this.poses[part.name] = pose;
      this.poseList.push(pose);
      this.partIndex.set(part.name, i);
    });
    this.globals = new Float64Array(parts.length * 12);
    this.lods = buildLods(geometry);
  }

  get partCount(): number { return this.parts.length; }

  get stats(): ModelStats {
    return {
      triangles: this.lods[0].count / 3,
      vertices: this.geometry.getAttribute('position').count,
      parts: this.parts.length,
    };
  }

  /**
   * Pose the skeleton and write one 3x4 row-major matrix per part into `out` at `offset`.
   * The root transform places the model: position, yaw, pitch, roll and uniform scale.
   */
  write(
    out: Float32Array, offset: number, state: AnimState,
    x: number, y: number, z: number, yaw: number, pitch: number, roll: number, scale: number,
  ): void {
    for (const pose of this.poseList) {
      pose.x = pose.y = pose.z = pose.rx = pose.ry = pose.rz = 0;
      pose.sx = pose.sy = pose.sz = 1;
    }
    this.animate(this.poses, state);
    const g = this.globals;
    for (let i = 0; i < this.parts.length; i++) {
      const part = this.parts[i];
      const pose = this.poseList[i];
      // Local rotation R = Ry * Rx * Rz
      const cx = Math.cos(pose.rx); const sx = Math.sin(pose.rx);
      const cy = Math.cos(pose.ry); const sy = Math.sin(pose.ry);
      const cz = Math.cos(pose.rz); const sz = Math.sin(pose.rz);
      const a = (cy * cz + sy * sx * sz) * pose.sx;
      const b = (-cy * sz + sy * sx * cz) * pose.sy;
      const c = sy * cx * pose.sz;
      const d = cx * sz * pose.sx;
      const e = cx * cz * pose.sy;
      const f = -sx * pose.sz;
      const h = (-sy * cz + cy * sx * sz) * pose.sx;
      const k = (sy * sz + cy * sx * cz) * pose.sy;
      const l = cy * cx * pose.sz;
      let tx = part.pivot[0] + pose.x;
      let ty = part.pivot[1] + pose.y;
      let tz = part.pivot[2] + pose.z;
      let p0; let p1; let p2; let p3; let p4; let p5; let p6; let p7; let p8; let px; let py; let pz;
      if (part.parent >= 0) {
        const q = part.parent * 12;
        const pivot = this.parts[part.parent].pivot;
        tx -= pivot[0]; ty -= pivot[1]; tz -= pivot[2];
        p0 = g[q]; p1 = g[q + 1]; p2 = g[q + 2]; px = g[q + 3];
        p3 = g[q + 4]; p4 = g[q + 5]; p5 = g[q + 6]; py = g[q + 7];
        p6 = g[q + 8]; p7 = g[q + 9]; p8 = g[q + 10]; pz = g[q + 11];
      } else {
        const ca = Math.cos(yaw); const sa = Math.sin(yaw);
        const cb = Math.cos(pitch); const sb = Math.sin(pitch);
        const cr = Math.cos(roll); const sr = Math.sin(roll);
        p0 = (ca * cr + sa * sb * sr) * scale; p1 = (-ca * sr + sa * sb * cr) * scale; p2 = sa * cb * scale; px = x;
        p3 = cb * sr * scale; p4 = cb * cr * scale; p5 = -sb * scale; py = y;
        p6 = (-sa * cr + ca * sb * sr) * scale; p7 = (sa * sr + ca * sb * cr) * scale; p8 = ca * cb * scale; pz = z;
      }
      const o = i * 12;
      g[o] = p0 * a + p1 * d + p2 * h; g[o + 1] = p0 * b + p1 * e + p2 * k; g[o + 2] = p0 * c + p1 * f + p2 * l;
      g[o + 3] = p0 * tx + p1 * ty + p2 * tz + px;
      g[o + 4] = p3 * a + p4 * d + p5 * h; g[o + 5] = p3 * b + p4 * e + p5 * k; g[o + 6] = p3 * c + p4 * f + p5 * l;
      g[o + 7] = p3 * tx + p4 * ty + p5 * tz + py;
      g[o + 8] = p6 * a + p7 * d + p8 * h; g[o + 9] = p6 * b + p7 * e + p8 * k; g[o + 10] = p6 * c + p7 * f + p8 * l;
      g[o + 11] = p6 * tx + p7 * ty + p8 * tz + pz;
      // Vertices are stored in model space, so shift them back to the joint first
      const [vx, vy, vz] = part.pivot;
      const w = offset + o;
      for (let row = 0; row < 3; row++) {
        const r = o + row * 4;
        out[w + row * 4] = g[r];
        out[w + row * 4 + 1] = g[r + 1];
        out[w + row * 4 + 2] = g[r + 2];
        out[w + row * 4 + 3] = g[r + 3] - g[r] * vx - g[r + 1] * vy - g[r + 2] * vz;
      }
    }
  }
}

/** Transform a rest-pose point with the matrices last written for that part. */
export function transformPoint(matrices: Float32Array, offset: number, at: Vec3, out: Vector3): Vector3 {
  const m = matrices;
  const o = offset;
  return out.set(
    m[o] * at[0] + m[o + 1] * at[1] + m[o + 2] * at[2] + m[o + 3],
    m[o + 4] * at[0] + m[o + 5] * at[1] + m[o + 6] * at[2] + m[o + 7],
    m[o + 8] * at[0] + m[o + 9] * at[1] + m[o + 10] * at[2] + m[o + 11],
  );
}

/** Blend weight toward a second part, for flesh that must bend across a joint. */
export interface SkinBlend {
  part: string;
  weight: (x: number, y: number, z: number) => number;
}

/**
 * Collects shapes into parts. Author everything in model space at rest pose: +Y up, +Z forward,
 * ground at y = 0 (air units: body around y = 0), 1 unit = 1 tile.
 */
export class ModelBuilder {
  private readonly parts: PartRecord[] = [];
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly material: number[] = [];
  private readonly bone: number[] = [];
  private readonly extra: number[] = [];
  private readonly index: number[] = [];

  /** Declare a joint. Parents must be declared first. */
  part(name: string, pivot: Vec3 = [0, 0, 0], parent?: string): this {
    if (this.parts.some((p) => p.name === name)) throw new Error(`Duplicate part ${name}`);
    const parentIndex = parent === undefined ? -1 : this.find(parent);
    this.parts.push({ name, parent: parentIndex, pivot });
    return this;
  }

  private find(name: string): number {
    const i = this.parts.findIndex((p) => p.name === name);
    if (i < 0) throw new Error(`Unknown part ${name}`);
    return i;
  }

  /** Add a shape to a part. `mirror` also adds a copy reflected across X to `mirror` (or the same part when true). */
  add(part: string, geometry: BufferGeometry, surface: Surface, placement: Placement = {}, mirror?: string | true): this {
    const matrix = placementMatrix(placement);
    this.append(this.find(part), geometry, matrix, () => surface);
    if (mirror) {
      const reflected = new Matrix4().makeScale(-1, 1, 1).multiply(matrix);
      this.append(this.find(mirror === true ? part : mirror), geometry, reflected, () => surface);
    }
    return this;
  }

  /** Add an SDF sculpt, optionally bending toward a second part. */
  addSculpt(part: string, sculpt: Sculpt, placement: Placement = {}, options: { mirror?: string | true; skin?: SkinBlend } = {}): this {
    const matrix = placementMatrix(placement);
    this.append(this.find(part), sculpt.geometry, matrix, (i) => sculpt.surfaces[i], sculpt.occlusion, options.skin);
    if (options.mirror) {
      const reflected = new Matrix4().makeScale(-1, 1, 1).multiply(matrix);
      this.append(this.find(options.mirror === true ? part : options.mirror), sculpt.geometry, reflected,
        (i) => sculpt.surfaces[i], sculpt.occlusion, options.skin);
    }
    return this;
  }

  private append(
    part: number, geometry: BufferGeometry, matrix: Matrix4,
    surfaceAt: (vertex: number) => Surface, occlusion?: Float32Array, skin?: SkinBlend,
  ): void {
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const base = this.position.length / 3;
    const p = new Vector3();
    const n = new Vector3();
    const color = new Color();
    const edges = geometry.getAttribute('edge');
    const skinPart = skin ? this.find(skin.part) : part;
    for (let i = 0; i < positions.count; i++) {
      p.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize();
      const surface = surfaceAt(i);
      color.set(surface.color);
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      this.color.push(color.r, color.g, color.b);
      this.material.push(surface.metal, surface.rough, surface.glow ?? 0, surface.team ?? 0);
      this.bone.push(part, skinPart, skin ? Math.max(0, Math.min(1, skin.weight(p.x, p.y, p.z))) : 0);
      this.extra.push(surface.detail ?? Detail.None, occlusion ? occlusion[i] : 1, edges ? edges.getX(i) : 0);
    }
    const source = geometry.getIndex();
    const count = source ? source.count : positions.count;
    for (let i = 0; i < count; i += 3) {
      const a = base + (source ? source.getX(i) : i);
      const b = base + (source ? source.getX(i + 1) : i + 1);
      const c = base + (source ? source.getX(i + 2) : i + 2);
      if (flip) this.index.push(a, c, b);
      else this.index.push(a, b, c);
    }
  }

  /**
   * Darken crevices and undersides. The rest pose is voxelised, then each vertex looks outward over
   * its hemisphere. This is what makes stacked plates read as separate pieces from far away.
   */
  private bakeOcclusion(grounded: boolean): void {
    const p = this.position;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i++) {
      min[i % 3] = Math.min(min[i % 3], p[i]);
      max[i % 3] = Math.max(max[i % 3], p[i]);
    }
    const span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const cell = Math.max(span / 56, 0.012);
    const nx = Math.ceil((max[0] - min[0]) / cell) + 2;
    const ny = Math.ceil((max[1] - min[1]) / cell) + 2;
    const nz = Math.ceil((max[2] - min[2]) / cell) + 2;
    const solid = new Uint8Array(nx * ny * nz);
    const mark = (x: number, y: number, z: number): void => {
      solid[(((z - min[2]) / cell + 1) | 0) * nx * ny + (((y - min[1]) / cell + 1) | 0) * nx + (((x - min[0]) / cell + 1) | 0)] = 1;
    };
    for (let t = 0; t < this.index.length; t += 3) {
      const a = this.index[t] * 3;
      const b = this.index[t + 1] * 3;
      const c = this.index[t + 2] * 3;
      const longest = Math.max(
        Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]),
        Math.hypot(p[b] - p[c], p[b + 1] - p[c + 1], p[b + 2] - p[c + 2]),
        Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]));
      const steps = Math.min(64, Math.max(1, Math.ceil(longest / (cell * 0.8))));
      for (let i = 0; i <= steps; i++) {
        for (let j = 0; j <= steps - i; j++) {
          const u = i / steps;
          const v = j / steps;
          const w = 1 - u - v;
          mark(p[a] * w + p[b] * u + p[c] * v, p[a + 1] * w + p[b + 1] * u + p[c + 1] * v, p[a + 2] * w + p[b + 2] * u + p[c + 2] * v);
        }
      }
    }
    const DIRECTIONS = 14;
    const reach = Math.max(4, Math.min(9, Math.round(0.22 * span / cell)));
    for (let i = 0; i < p.length / 3; i++) {
      const vx = p[i * 3];
      const vy = p[i * 3 + 1];
      const vz = p[i * 3 + 2];
      const mx = this.normal[i * 3];
      const my = this.normal[i * 3 + 1];
      const mz = this.normal[i * 3 + 2];
      let open = 0;
      let total = 0;
      for (let k = 0; k < DIRECTIONS; k++) {
        // Even spread over the sphere, folded onto the hemisphere around the normal
        const h = 1 - (2 * (k + 0.5)) / DIRECTIONS;
        const r = Math.sqrt(1 - h * h);
        let dx = Math.cos(k * 2.39996) * r;
        let dy = h;
        let dz = Math.sin(k * 2.39996) * r;
        const facing = dx * mx + dy * my + dz * mz;
        if (facing < 0) { dx = -dx; dy = -dy; dz = -dz; }
        const weight = Math.abs(facing);
        if (weight < 0.2) continue;
        total += weight;
        let light = 1;
        for (let s = 2; s <= reach; s++) {
          const x = vx + (dx * s + mx * 0.9) * cell;
          const y = vy + (dy * s + my * 0.9) * cell;
          const z = vz + (dz * s + mz * 0.9) * cell;
          if (grounded && y < -cell) { light = Math.min(1, 0.35 + s / reach * 0.5); break; }
          const gx = ((x - min[0]) / cell + 1) | 0;
          const gy = ((y - min[1]) / cell + 1) | 0;
          const gz = ((z - min[2]) / cell + 1) | 0;
          if (gx < 0 || gy < 0 || gz < 0 || gx >= nx || gy >= ny || gz >= nz) break;
          if (solid[gz * nx * ny + gy * nx + gx]) { light = ((s - 2) / reach) * 0.6; break; }
        }
        open += light * weight;
      }
      this.extra[i * 3 + 1] *= Math.min(1, 0.12 + (total > 0 ? open / total : 1) * 1.05);
    }
  }

  build(meta: ModelMeta, animate: Animator = () => {}): Model {
    const geometry = new BufferGeometry();
    const attribute = (name: string, data: number[], size: number): void => {
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    };
    attribute('position', this.position, 3);
    attribute('normal', this.normal, 3);
    attribute('aColor', this.color, 3);
    attribute('aMat', this.material, 4);
    attribute('aBone', this.bone, 3);
    this.bakeOcclusion(meta.hover === undefined);
    attribute('aExtra', this.extra, 3);
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.index), 1));
    return new Model(geometry, this.parts, meta, animate);
  }
}
