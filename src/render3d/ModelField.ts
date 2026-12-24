import {
  DataTexture, DynamicDrawUsage, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  NearestFilter, RGBAFormat, type Material,
} from 'three';
import type { AnimState, Model } from './kit/model';
import { Lod } from './kit/lod';
import { occlusionAtlas } from './OcclusionAtlas';
import type { SharedUniforms } from './UnitMaterial';

const TEXELS_PER_BONE = 3;
const FLOATS_PER_BONE = TEXELS_PER_BONE * 4;
/** Row width in texels; a multiple of 3 so a bone never straddles two rows. */
const TEXTURE_WIDTH = 1536;
const NO_CLIP = 1000;
/** Instances sharing one attribute value: more than any batch will hold. */
const VOLUME_REPEAT = 1 << 20;

export interface InstanceLook {
  /** Linear RGB team colour. */
  team: readonly [number, number, number];
  /** World height above which the model is cut away (construction, burrowing). */
  clipY?: number;
  /** 0 = solid, 1 = gone. */
  fade?: number;
  /** Hit flash 0..1, where it glows in the world, how far it reaches and its Tint. */
  flash?: number;
  flashX?: number;
  flashY?: number;
  flashZ?: number;
  flashReach?: number;
  flashTint?: number;
  /** Blue energy shimmer 0..1 (cloak, stim). 2 turns the model into a green building plan, 3 into a red one; below 0 it is charred and its lights go out. */
  shimmer?: number;
}

interface Batch {
  mesh: Mesh;
  geometry: InstancedBufferGeometry;
  base: InstancedBufferAttribute;
  team: InstancedBufferAttribute;
  fx: InstancedBufferAttribute;
  hit: InstancedBufferAttribute;
  count: number;
  capacity: number;
  /** `Model.version` it was made from. */
  version: number;
}

/**
 * Draws any number of animated models with one draw call per model type. Every part matrix goes
 * into a float texture that the vertex shader reads.
 */
export class ModelField {
  readonly group = new Group();
  private readonly batches = new Map<Model, Batch>();
  private bones: Float32Array;
  private texture: DataTexture;
  private boneCount = 0;

  constructor(
    private readonly uniforms: SharedUniforms,
    private readonly material: Material,
    private readonly depthMaterial: Material,
    initialBones = 4096,
    private readonly lod: Lod = Lod.Full,
  ) {
    const rows = Math.ceil((initialBones * TEXELS_PER_BONE) / TEXTURE_WIDTH);
    this.bones = new Float32Array(TEXTURE_WIDTH * rows * 4);
    this.texture = this.createTexture(rows);
  }

  private createTexture(rows: number): DataTexture {
    const texture = new DataTexture(this.bones, TEXTURE_WIDTH, rows, RGBAFormat, FloatType);
    texture.minFilter = texture.magFilter = NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    this.uniforms.uBones.value = texture;
    return texture;
  }

  begin(): void {
    this.boneCount = 0;
    for (const batch of this.batches.values()) batch.count = 0;
  }

  /** Matrix storage of the instance added last; used to find muzzle positions. */
  get matrices(): Float32Array { return this.bones; }

  /** Returns the offset of the instance's first matrix in `matrices`. */
  add(
    model: Model, state: AnimState, x: number, y: number, z: number, yaw: number,
    look: InstanceLook, scale = 1, pitch = 0, roll = 0,
  ): number {
    this.reserveBones(this.boneCount + model.partCount);
    const base = this.boneCount;
    const offset = base * FLOATS_PER_BONE;
    model.write(this.bones, offset, state, x, y, z, yaw, pitch, roll, scale);
    this.boneCount += model.partCount;

    const batch = this.batchFor(model);
    const i = batch.count++;
    batch.base.array[i] = base;
    const t = batch.team.array as Float32Array;
    t[i * 4] = look.team[0];
    t[i * 4 + 1] = look.team[1];
    t[i * 4 + 2] = look.team[2];
    // Whole number: colour of the flash; the rest: half the contour light. The shader takes them apart.
    t[i * 4 + 3] = (look.flashTint ?? 0) + Math.min(0.99, model.rim * 0.5);
    const f = batch.fx.array as Float32Array;
    f[i * 4] = look.clipY ?? NO_CLIP;
    f[i * 4 + 1] = look.fade ?? 0;
    f[i * 4 + 2] = look.flash ?? 0;
    f[i * 4 + 3] = look.shimmer ?? 0;
    if (look.flash) {
      const h = batch.hit.array as Float32Array;
      h[i * 4] = look.flashX ?? x;
      h[i * 4 + 1] = look.flashY ?? y;
      h[i * 4 + 2] = look.flashZ ?? z;
      h[i * 4 + 3] = look.flashReach ?? NO_CLIP;
    }
    return offset;
  }

  end(): void {
    const usedRows = Math.ceil((this.boneCount * TEXELS_PER_BONE) / TEXTURE_WIDTH);
    if (usedRows > 0) this.texture.needsUpdate = true;
    for (const batch of this.batches.values()) {
      batch.mesh.visible = batch.count > 0;
      batch.geometry.instanceCount = batch.count;
      if (batch.count === 0) continue;
      for (const attribute of [batch.base, batch.team, batch.fx, batch.hit]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, batch.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    }
  }

  private reserveBones(count: number): void {
    const needed = count * FLOATS_PER_BONE;
    if (needed <= this.bones.length) return;
    const rows = Math.ceil((needed * 1.5) / (TEXTURE_WIDTH * 4));
    const next = new Float32Array(TEXTURE_WIDTH * rows * 4);
    next.set(this.bones);
    this.bones = next;
    this.texture.dispose();
    this.texture = this.createTexture(rows);
  }

  private batchFor(model: Model): Batch {
    let batch = this.batches.get(model);
    if (!batch) {
      batch = this.createBatch(model, 16);
      this.batches.set(model, batch);
    } else if (batch.version !== model.version) {
      // The lighter levels have arrived since: same instances, new geometry
      batch = this.replaceBatch(model, batch, batch.capacity);
    } else if (batch.count >= batch.capacity) {
      batch = this.replaceBatch(model, batch, batch.capacity * 2);
    }
    return batch;
  }

  private replaceBatch(model: Model, old: Batch, capacity: number): Batch {
    const next = this.createBatch(model, capacity);
    next.base.array.set(old.base.array);
    next.team.array.set(old.team.array);
    next.fx.array.set(old.fx.array);
    next.hit.array.set(old.hit.array);
    next.count = old.count;
    this.group.remove(old.mesh);
    old.geometry.dispose();
    this.batches.set(model, next);
    return next;
  }

  private createBatch(model: Model, capacity: number): Batch {
    // First of all, because it may still change the geometry
    const { lods } = model;
    const geometry = new InstancedBufferGeometry();
    geometry.index = model.geometry.index;
    for (const [name, attribute] of Object.entries(model.geometry.attributes)) geometry.setAttribute(name, attribute);
    const make = (size: number): InstancedBufferAttribute => {
      const attribute = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      attribute.setUsage(DynamicDrawUsage);
      return attribute;
    };
    const base = make(1);
    const team = make(4);
    const fx = make(4);
    const hit = make(4);
    // Where the model's occlusion volume lies: the same for every instance; a negative scale marks flyers
    const { origin, scale, grounded } = model.volume;
    const at = occlusionAtlas.place(model);
    const volume = new InstancedBufferAttribute(new Float32Array([origin[0] + at[0], origin[1] + at[1], origin[2] + at[2], grounded ? scale : -scale]), 4, false, VOLUME_REPEAT);
    geometry.setAttribute('iVolume', volume);
    geometry.setAttribute('iBase', base);
    geometry.setAttribute('iTeam', team);
    geometry.setAttribute('iFx', fx);
    geometry.setAttribute('iHit', hit);
    geometry.instanceCount = 0;
    const mesh = new Mesh(geometry, this.material);
    mesh.customDepthMaterial = this.depthMaterial;
    const color = lods[Math.min(this.lod, lods.length - 1)];
    const shadow = lods[lods.length - 1];
    geometry.setDrawRange(color.start, color.count);
    mesh.onBeforeShadow = () => geometry.setDrawRange(shadow.start, shadow.count);
    mesh.onAfterShadow = () => geometry.setDrawRange(color.start, color.count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, geometry, base, team, fx, hit, count: 0, capacity, version: model.version };
  }

  dispose(): void {
    for (const batch of this.batches.values()) batch.geometry.dispose();
    this.batches.clear();
    this.texture.dispose();
  }
}
