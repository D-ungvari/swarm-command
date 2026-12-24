import { BufferAttribute, type TypedArray } from 'three';

/** Moving part, second part, weight of the second (0..1 here, a byte in memory) and a random number. */
export class BoneAttribute extends BufferAttribute {
  constructor(array: Uint8Array) { super(array, 4); }

  override getZ(i: number): number { return this.array[i * 4 + 2] / 255; }

  override setXYZ(i: number, part: number, second: number, weight: number): this {
    this.array[i * 4] = part;
    this.array[i * 4 + 1] = second;
    this.array[i * 4 + 2] = Math.round(weight * 255);
    return this;
  }
}

/** The attribute that belongs to a model's array of this name. */
export function modelAttribute(name: string, array: TypedArray, itemSize: number, normalized: boolean): BufferAttribute {
  return name === 'aBone' ? new BoneAttribute(array as Uint8Array) : new BufferAttribute(array, itemSize, normalized);
}

/** Two bytes per corner while they can address every vertex. */
export function indexArray(vertices: number, source: ArrayLike<number>): Uint16Array | Uint32Array {
  return vertices <= 65535 ? Uint16Array.from(source) : Uint32Array.from(source);
}
