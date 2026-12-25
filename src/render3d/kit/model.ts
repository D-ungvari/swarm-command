import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Vector3, type TypedArray } from 'three';
import { BoneAttribute, indexArray, modelAttribute } from './attributes';
import { readForm } from './hardSurface';
import { buildLods, type LodRange } from './lod';
import { canSimplify } from './lodCore';
import { skeleton } from './skeleton';
import { bakeVolume, volumeLight, type OcclusionVolume } from './occlusion';
import { Detail, Pattern, type Surface } from './surfaces';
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
  /** Seconds since the last attack began; large when not fighting. */
  sinceAttack: number;
  /** Seconds between attacks. */
  attackPeriod: number;
  /** Seconds from the start of an attack until the blow lands or the shot leaves; see coil, blow and recoil in anim.ts. */
  contactAt: number;
  /** 1 when this attack followed right after another, 0 when it opens the fight: the arm starts from rest then. */
  chained: number;
  /** 0..1: engaged with a target right now (weapon raised). */
  combat: number;
  /** 0..1: how far along the unit is with preparing or holding an ability; 0 when it casts nothing. */
  cast: number;
  /** Yaw of the target relative to the body, radians; for turrets and heads. */
  aim: number;
  /** 0..1: the target flies, so weapons and heads point up. */
  aloft: number;
  /** Cyclone: 0..1, Lock On holds a target; `aim` and `aloft` follow that target, also while driving. */
  lock: number;
  /** Alternate form: siege mode, burrow, hellbat, landed viking, deployed liberator, boosting medivac, ... 0..1. MULE: tired, over its last seconds. Refinery, Extractor: the geyser is empty. Hatchery, Lair: how far its next age has grown. */
  alt: number;
  /** Workers: 0..1 harvesting, building or repairing right now. Medivac: taking in or letting out troops. Queen: laying eggs into a hatchery. Hatchery, Lair, Hive: 0..1 how far an injection has ripened. */
  work: number;
  /** Workers: 0 none, 1 minerals, 2 gas. Hatchery, Lair, Hive: 1 as injected larvae come, easing to 0. */
  cargo: number;
  /** 0 = alive, rises to 1 over the death animation. */
  death: number;
  /** Buildings: 0..1 construction progress. */
  build: number;
  /** Buildings: 0..1 busy producing or researching. Creep Tumor: can plant another one. Bunker: manned. Refinery, Extractor: workers gather from it. SCV: building or repairing, so it welds. MULE: 1 to 0 as it unfolds after its drop. Queen: transfusion. */
  busy: number;
  /** Buildings: 0..1 a finished unit is coming out: rises quickly, holds for a second, closes again. For doors, ramps and lids. */
  open: number;
  /** Buildings: seconds since the last unit was finished, 99 or more when there was none; tells a door that opens from one that closes. */
  sinceOpen: number;
  /** Buildings: 0..1 how far the unit, research or upgrade in work has come; 0 when there is none. */
  progress: number;
  /** Buildings: 0..1 researching, without training. A Tech Lab is `busy` for both and has this for its own research. */
  research: number;
  /** Orbital Command: seconds since its last scan; large otherwise. */
  sinceScan: number;
  /** Remaining health 0..1. */
  health: number;
}

export type Poses = Record<string, PartPose>;

export interface ModelMeta {
  /** Drawn this many times larger than it was built, about its origin; `height` and `radius` stay as built and are scaled along. */
  fit?: number;
  /** Height of the top of the model in tiles (health bar, hit testing). */
  height: number;
  /** Selection-circle radius in tiles. */
  radius: number;
  /** Air units: hover height of the model origin above the ground. */
  hover?: number;
  /** Points shots leave from: part name plus rest position in model space. */
  muzzles?: ReadonlyArray<{ part: string; at: Vec3 }>;
  /** Melee: tiles from the model's origin to the tip of its weapon when `blow` is 1. The renderer lunges by what is missing to the target's body. */
  strikeReach?: number;
  /** Units: engine glow points. Structures: chimneys, which smoke a little at rest and thickly while `busy`. */
  exhausts?: ReadonlyArray<{ part: string; at: Vec3 }>;
  /** Structures: colour of what leaves the chimneys, instead of grey smoke. */
  exhaustColor?: number;
  /** Structures: points where sparks fly while `busy`. */
  welds?: ReadonlyArray<{ part: string; at: Vec3 }>;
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
  readonly meta: ModelMeta;
  readonly poses: Poses = {};
  private readonly poseList: PartPose[] = [];
  private readonly globals: Float64Array;
  private readonly fit: number;
  readonly partIndex = new Map<string, number>();
  /** 0..1: how much light runs along its contour, to stand out from the ground. Units 1, structures and props less. */
  rim = 1;
  private levels: readonly LodRange[] | null = null;
  /** Goes up when the geometry changes. */
  version = 0;
  /** Joints and measurements as text, to compare a skeleton with the shape a worker made for it. */
  get frame(): string { return JSON.stringify([this.parts, this.meta]); }

  constructor(
    readonly geometry: BufferGeometry,
    readonly parts: ReadonlyArray<PartRecord>,
    meta: ModelMeta,
    readonly animate: Animator,
    /** Soft shape volume for per-pixel ambient occlusion. */
    public volume: OcclusionVolume,
  ) {
    this.fit = meta.fit ?? 1;
    this.meta = { ...meta, height: meta.height * this.fit, radius: meta.radius * this.fit };
    parts.forEach((part, i) => {
      const pose: PartPose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 };
      this.poses[part.name] = pose;
      this.poseList.push(pose);
      this.partIndex.set(part.name, i);
    });
    this.globals = new Float64Array(parts.length * 12);
  }

  /** Fill in the shape of a model that so far was only a skeleton. */
  adopt(shape: ModelShape): void {
    for (const name of Object.keys(this.geometry.attributes)) this.geometry.deleteAttribute(name);
    for (const { name, array, itemSize, normalized } of shape.attributes) this.geometry.setAttribute(name, modelAttribute(name, array, itemSize, normalized));
    this.geometry.setIndex(new BufferAttribute(shape.index, 1));
    this.volume = shape.volume;
    this.setLevels([{ start: 0, count: shape.index.length }]);
  }

  /**
   * Index ranges by detail level. The lighter ones are made when they are first asked for, because some factories still change
   * a model after building it; that replaces the index and the vertex arrays, so read this before those.
   */
  get lods(): readonly LodRange[] {
    if (this.levels) return this.levels;
    const { index } = this.geometry;
    if (!index) return [];
    if (!canSimplify()) return [{ start: 0, count: index.count }];
    this.setLevels(buildLods(this.geometry));
    return this.levels!;
  }

  /** The geometry has changed and now has these levels. */
  setLevels(lods: readonly LodRange[]): void {
    this.levels = lods;
    this.version++;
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
    scale *= this.fit;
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
        p0 = (ca * cr + sa * sb * sr) * scale; p1 = (-ca * sr + sa * sb * cr) * scale; p2 = sa * cb * scale; px = +x; // the plus keeps V8 from boxing these for every part
        p3 = cb * sr * scale; p4 = cb * cr * scale; p5 = -sb * scale; py = +y;
        p6 = (-sa * cr + ca * sb * sr) * scale; p7 = (sa * sr + ca * sb * cr) * scale; p8 = ca * cb * scale; pz = +z;
      }
      const o = i * 12;
      g[o] = p0 * a + p1 * d + p2 * h; g[o + 1] = p0 * b + p1 * e + p2 * k; g[o + 2] = p0 * c + p1 * f + p2 * l;
      g[o + 3] = p0 * tx + p1 * ty + p2 * tz + px;
      g[o + 4] = p3 * a + p4 * d + p5 * h; g[o + 5] = p3 * b + p4 * e + p5 * k; g[o + 6] = p3 * c + p4 * f + p5 * l;
      g[o + 7] = p3 * tx + p4 * ty + p5 * tz + py;
      g[o + 8] = p6 * a + p7 * d + p8 * h; g[o + 9] = p6 * b + p7 * e + p8 * k; g[o + 10] = p6 * c + p7 * f + p8 * l;
      g[o + 11] = p6 * tx + p7 * ty + p8 * tz + pz;
      // Vertices are stored in model space, so shift them back to the joint first
      const vx = part.pivot[0]; // read one by one: taking the array apart makes an iterator, for every part in every frame
      const vy = part.pivot[1];
      const vz = part.pivot[2];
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

/** Everything of a model that can travel between threads. */
export interface ModelShape {
  attributes: Array<{ name: string; array: TypedArray; itemSize: number; normalized: boolean }>;
  index: Uint16Array | Uint32Array;
  volume: OcclusionVolume;
  frame: string;
}

export function shapeOf(model: Model): ModelShape {
  return {
    attributes: Object.entries(model.geometry.attributes).map(([name, { array, itemSize, normalized }]) => ({ name, array, itemSize, normalized })),
    index: model.geometry.index!.array as Uint16Array | Uint32Array,
    volume: model.volume,
    frame: model.frame,
  };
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

/** Working arrays of a builder: three or four values per vertex, and the index. */
interface Room {
  position: Float64Array;
  normal: Float64Array;
  /** sRGB bytes plus the share of team colour. */
  color: Uint8Array;
  material: Uint8Array;
  bone: Float64Array;
  /** Light, crease, edge, wear; the light is filled in by `build`. */
  shape: Uint8Array;
  face: Float64Array;
  index: Uint32Array;
}

/** Of a model that has no shape yet. */
const NO_VOLUME: OcclusionVolume = { data: new Uint8Array(0), size: [0, 0, 0], origin: [0, 0, 0], scale: 1, grounded: true };

/** Vertices a new room holds. Rooms grow as needed and go from builder to builder, so that they are made only once. */
const FIRST_ROOM = 16384;
const spareRooms: Room[] = [];

/** Give the working arrays back once all models are built. */
export function dropSpareRooms(): void { spareRooms.length = 0; }

/**
 * Collects shapes into parts. Author everything in model space at rest pose: +Y up, +Z forward,
 * ground at y = 0 (air units: body around y = 0), 1 unit = 1 tile.
 */
export class ModelBuilder {
  private readonly parts: PartRecord[] = [];
  /** Vertices and index entries so far; the arrays below are longer. */
  private count = 0;
  private corners = 0;
  private room: Room = spareRooms.pop() ?? {
    position: new Float64Array(3 * FIRST_ROOM), normal: new Float64Array(3 * FIRST_ROOM),
    color: new Uint8Array(4 * FIRST_ROOM), material: new Uint8Array(4 * FIRST_ROOM), bone: new Float64Array(4 * FIRST_ROOM),
    shape: new Uint8Array(4 * FIRST_ROOM), face: new Float64Array(4 * FIRST_ROOM), index: new Uint32Array(6 * FIRST_ROOM),
  };
  private shapes = 0;
  /** Subclasses may address vertices by number, so theirs are never merged. */
  private readonly mergeVertices = this.constructor === ModelBuilder;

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
    if (skeleton.on) return;
    const positions = geometry.getAttribute('position');
    const form = readForm(geometry);
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const determinant = matrix.determinant();
    const flip = determinant < 0;
    const size = Math.cbrt(Math.abs(determinant));
    const base = this.count;
    const count = positions.count;
    const source = geometry.getIndex();
    const corners = source ? source.count : count;
    this.reserve(base + count, this.corners + corners);
    const { position, normal, color, material, bone, shape, face, index } = this.room;
    const from = positions.array;
    const { normals, crease, edge, face: plate } = form;
    const m = matrix.elements;
    const k = normalMatrix.elements;
    const skinPart = skin ? this.find(skin.part) : part;
    const seed = (this.shapes++ * 97 + part * 41) % 256;
    // Neighbours mostly share their surface, so it is packed only when it changes
    let last: Surface | null = null;
    let red = 0; let green = 0; let blue = 0; let team = 0; let metal = 0; let rough = 0; let glow = 0; let detail = 0; let style = 0; let wear = 0;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      const o3 = (base + i) * 3;
      const o4 = (base + i) * 4;
      const x = from[i3]; const y = from[i3 + 1]; const z = from[i3 + 2];
      const w = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
      const px = position[o3] = (m[0] * x + m[4] * y + m[8] * z + m[12]) * w;
      const py = position[o3 + 1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) * w;
      const pz = position[o3 + 2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) * w;
      const a = normals[i3]; const b = normals[i3 + 1]; const c = normals[i3 + 2];
      const nx = k[0] * a + k[3] * b + k[6] * c;
      const ny = k[1] * a + k[4] * b + k[7] * c;
      const nz = k[2] * a + k[5] * b + k[8] * c;
      const shrink = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      normal[o3] = nx * shrink; normal[o3 + 1] = ny * shrink; normal[o3 + 2] = nz * shrink;
      const surface = surfaceAt(i);
      if (surface !== last) {
        last = surface;
        red = (surface.color >> 16) & 255; green = (surface.color >> 8) & 255; blue = surface.color & 255; team = clampByte((surface.team ?? 0) * 255);
        metal = clampByte(surface.metal * 255); rough = clampByte(surface.rough * 255);
        glow = clampByte(Math.sqrt((surface.glow ?? 0) / GLOW_RANGE) * 255); detail = surface.detail ?? Detail.None;
        style = seed + 256 * (surface.pattern ?? Pattern.Auto);
        wear = clampByte((surface.wear ?? 0.5) * 255);
      }
      color[o4] = red; color[o4 + 1] = green; color[o4 + 2] = blue; color[o4 + 3] = team;
      material[o4] = metal; material[o4 + 1] = rough; material[o4 + 2] = glow; material[o4 + 3] = detail;
      bone[o4] = part; bone[o4 + 1] = skinPart; bone[o4 + 2] = skin ? Math.max(0, Math.min(1, skin.weight(px, py, pz))) : 0; bone[o4 + 3] = style;
      shape[o4] = 255; shape[o4 + 1] = clampByte((1 - (occlusion ? occlusion[i] : 1) * (1 - crease[i] * 0.6)) * 255);
      shape[o4 + 2] = clampByte(edge[i] * 255); shape[o4 + 3] = wear;
      face[o4] = plate[i4]; face[o4 + 1] = plate[i4 + 1]; face[o4 + 2] = packLength(plate[i4 + 2] * size); face[o4 + 3] = packLength(plate[i4 + 3] * size);
    }
    let at = this.corners;
    const order = source?.array;
    for (let i = 0; i < corners; i += 3) {
      const a = base + (order ? order[i] : i);
      const b = base + (order ? order[i + 1] : i + 1);
      const c = base + (order ? order[i + 2] : i + 2);
      index[at++] = a;
      index[at++] = flip ? c : b;
      index[at++] = flip ? b : c;
    }
    this.count += count;
    this.corners = at;
  }

  private reserve(count: number, corners: number): void {
    const { room } = this;
    const size = room.position.length / 3;
    if (count > size) {
      const next = Math.max(count, size * 2);
      room.position = grow(room.position, next * 3);
      room.normal = grow(room.normal, next * 3);
      room.color = grow(room.color, next * 4);
      room.material = grow(room.material, next * 4);
      room.bone = grow(room.bone, next * 4);
      room.shape = grow(room.shape, next * 4);
      room.face = grow(room.face, next * 4);
    }
    if (corners > room.index.length) room.index = grow(room.index, Math.max(corners, room.index.length * 2));
  }

  build(meta: ModelMeta, animate: Animator = () => {}): Model {
    if (skeleton.on) {
      spareRooms.push(this.room);
      const hollow = new BufferGeometry();
      hollow.setAttribute('aBone', new BufferAttribute(new Float32Array(4), 4));
      return new Model(hollow, this.parts, meta, animate, NO_VOLUME);
    }
    const { count, room } = this;
    const { normal: n } = room;
    const p = room.position.subarray(0, count * 3);
    const index = room.index.subarray(0, this.corners);
    const volume = bakeVolume(p, index, meta.hover === undefined);
    for (let i = 0; i < count; i++) {
      room.shape[i * 4] = clampByte(volumeLight(volume, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) * 255);
    }
    const keep = this.mergeVertices ? this.merge() : null;
    const total = keep ? keep.length : count;
    const pick = <T extends { [i: number]: number }>(source: ArrayLike<number>, size: number, out: T, scale = 1): T => {
      for (let i = 0; i < total; i++) {
        const from = (keep ? keep[i] : i) * size;
        for (let k = 0; k < size; k++) out[i * size + k] = scale === 1 ? source[from + k] : Math.round(source[from + k] * scale);
      }
      return out;
    };
    const normals = new Int8Array(total * 4);
    for (let i = 0; i < total; i++) {
      const from = (keep ? keep[i] : i) * 3;
      for (let k = 0; k < 3; k++) normals[i * 4 + k] = Math.round(n[from + k] * 127);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(pick(p, 3, new Float32Array(total * 3)), 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 4, true));
    geometry.setAttribute('aColor', new BufferAttribute(pick(room.color, 4, new Uint8Array(total * 4)), 4, true));
    const material = pick(room.material, 4, new Uint8Array(total * 4));
    const bone = new Uint8Array(total * 4);
    for (let i = 0; i < total; i++) {
      const from = (keep ? keep[i] : i) * 4;
      const style = room.bone[from + 3];
      bone[i * 4] = room.bone[from];
      bone[i * 4 + 1] = room.bone[from + 1];
      bone[i * 4 + 2] = Math.round(room.bone[from + 2] * 255);
      bone[i * 4 + 3] = style % 256;
      // The pattern shares a byte with the kind of material
      material[i * 4 + 3] += Math.floor(style / 256) * 16;
    }
    geometry.setAttribute('aMat', new BufferAttribute(material, 4));
    geometry.setAttribute('aBone', new BoneAttribute(bone));
    geometry.setAttribute('aShape', new BufferAttribute(pick(room.shape, 4, new Uint8Array(total * 4)), 4, true));
    geometry.setAttribute('aFace', new BufferAttribute(pick(room.face, 4, new Int16Array(total * 4), 32767), 4, true));
    geometry.setIndex(new BufferAttribute(indexArray(total, index), 1));
    // The next builder takes over the arrays; this one is finished
    spareRooms.push(room);
    return new Model(geometry, this.parts, meta, animate, volume);
  }

  /** Fuse identical vertices; `index` is rewritten and the kept vertices are returned. */
  private merge(): Uint32Array {
    const { count } = this;
    const words = new Int32Array(9);
    const heads = new Int32Array(1 << Math.max(8, Math.ceil(Math.log2(count + 1)))).fill(-1);
    const chain = new Int32Array(count);
    const all = new Int32Array(count * 9);
    const remap = new Uint32Array(count);
    const keep = new Uint32Array(count);
    let kept = 0;
    const { position: p, normal: n, color: c, material: m, bone: b, shape: s, face: f, index } = this.room;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const i4 = i * 4;
      words[0] = Math.round(p[i3] * 16384); words[1] = Math.round(p[i3 + 1] * 16384); words[2] = Math.round(p[i3 + 2] * 16384);
      words[3] = (Math.round(n[i3] * 500) + 512) * 1048576 + (Math.round(n[i3 + 1] * 500) + 512) * 1024 + Math.round(n[i3 + 2] * 500) + 512;
      words[4] = c[i4] | (c[i4 + 1] << 8) | (c[i4 + 2] << 16) | (c[i4 + 3] << 24);
      words[5] = m[i4] | (m[i4 + 1] << 8) | (m[i4 + 2] << 16) | (m[i4 + 3] << 24);
      words[6] = b[i4] | (b[i4 + 1] << 6) | (Math.round(b[i4 + 2] * 255) << 12) | (b[i4 + 3] << 20);
      words[7] = s[i4 + 1] | (s[i4 + 2] << 8) | (s[i4 + 3] << 16);
      words[8] = (Math.round(f[i4] * 100) + 128) | ((Math.round(f[i4 + 1] * 100) + 128) << 8) | ((Math.round(f[i4 + 2] * 100) + 128) << 16) | (Math.round(f[i4 + 3] * 100) << 24);
      let hash = 17;
      for (let k = 0; k < 9; k++) hash = Math.imul(hash ^ words[k], 0x01000193) ^ (hash >>> 15);
      const slot = (hash >>> 0) & (heads.length - 1);
      let at = heads[slot];
      search: for (; at >= 0; at = chain[at]) {
        for (let k = 0; k < 9; k++) if (all[at * 9 + k] !== words[k]) continue search;
        break;
      }
      if (at >= 0) { remap[i] = remap[at]; continue; }
      all.set(words, i * 9);
      chain[i] = heads[slot];
      heads[slot] = i;
      remap[i] = kept;
      keep[kept++] = i;
    }
    for (let i = 0; i < this.corners; i++) index[i] = remap[index[i]];
    return keep.subarray(0, kept);
  }
}

/** Largest emissive strength a vertex can store; the square root keeps faint glows precise. */
export const GLOW_RANGE = 8;
/** Longest half side of a plate a vertex can store, in tiles. */
export const FACE_RANGE = 4;


function grow<T extends Float64Array | Uint8Array | Uint32Array>(array: T, length: number): T {
  const next = new (array.constructor as new (length: number) => T)(length);
  next.set(array);
  return next;
}

function clampByte(v: number): number { return Math.max(0, Math.min(255, Math.round(v))); }
/** Signed square root, so that tiny plates keep their precision. */
function packLength(v: number): number { return Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v) / FACE_RANGE)); }
