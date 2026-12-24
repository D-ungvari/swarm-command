import { Data3DTexture, LinearFilter, RedFormat, UnsignedByteType, Vector3 } from 'three';
import type { Model } from './kit/model';

const WIDTH = 256;
const HEIGHT = 256;

/**
 * Packs the soft shape volumes of all models into one 3D texture, so a single material can shade every
 * instanced batch. Shared by all renderers of the page; models are added once and stay.
 */
class OcclusionAtlas {
  readonly texture: { value: Data3DTexture };
  /** Size of one cell in texture coordinates. */
  readonly texel = { value: new Vector3() };
  // Room for all models of today, so that it does not have to grow during a match
  private depth = 128;
  private data = new Uint8Array(WIDTH * HEIGHT * this.depth);
  /** Holds models the graphics card has not seen. */
  private stale = false;
  private readonly places = new Map<Model, readonly [number, number, number]>();
  private x = 0;
  private y = 0;
  private z = 0;
  private row = 0;
  private layer = 0;

  constructor() { this.texture = { value: this.create() }; }

  private create(): Data3DTexture {
    const texture = new Data3DTexture(this.data, WIDTH, HEIGHT, this.depth);
    texture.format = RedFormat;
    texture.type = UnsignedByteType;
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    this.texel.value.set(1 / WIDTH, 1 / HEIGHT, 1 / this.depth);
    return texture;
  }

  /** Cell offset of the model's volume, which is about to be drawn; adds it on first use. */
  place(model: Model): readonly [number, number, number] {
    const at = this.store(model);
    if (this.stale) this.texture.value.needsUpdate = true;
    this.stale = false;
    return at;
  }

  /** Add the model's volume without sending it to the graphics card yet: the whole texture goes at once. */
  store(model: Model): readonly [number, number, number] {
    const known = this.places.get(model);
    if (known) return known;
    const { data, size: [nx, ny, nz] } = model.volume;
    if (this.x + nx > WIDTH) { this.x = 0; this.y += this.row; this.row = 0; }
    if (this.y + ny > HEIGHT) { this.x = this.y = this.row = 0; this.z += this.layer; this.layer = 0; }
    if (this.z + nz > this.depth) {
      this.depth = Math.ceil((this.z + nz) / 32) * 32;
      const grown = new Uint8Array(WIDTH * HEIGHT * this.depth);
      grown.set(this.data);
      this.data = grown;
      this.texture.value.dispose();
      this.texture.value = this.create();
    }
    const at = [this.x, this.y, this.z] as const;
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        const from = (k * ny + j) * nx;
        this.data.set(data.subarray(from, from + nx), ((this.z + k) * HEIGHT + this.y + j) * WIDTH + this.x);
      }
    }
    this.stale = true;
    this.x += nx;
    this.row = Math.max(this.row, ny);
    this.layer = Math.max(this.layer, nz);
    this.places.set(model, at);
    return at;
  }
}

export const occlusionAtlas = new OcclusionAtlas();
