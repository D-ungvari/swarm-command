import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

const SIZE = 512;

/** Smooth noise in 0..1 that repeats after `period` lattice steps on both axes. */
function lattice(periodX: number, periodY: number, seed: number): (u: number, v: number) => number {
  const values = new Float32Array(periodX * periodY);
  let s = (seed * 7919 + 1) % 2147483647;
  for (let i = 0; i < values.length; i++) { s = (s * 48271) % 2147483647; values[i] = s / 2147483647; }
  return (u, v) => {
    const x = u * periodX;
    const y = v * periodY;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % periodX) + periodX) % periodX;
    const y0 = (((yi % periodY) + periodY) % periodY) * periodX;
    const x1 = x0 + 1 === periodX ? 0 : x0 + 1;
    const y1 = y0 + periodX === values.length ? 0 : y0 + periodX;
    const a = values[y0 + x0] + (values[y0 + x1] - values[y0 + x0]) * fx;
    const b = values[y1 + x0] + (values[y1 + x1] - values[y1 + x0]) * fx;
    return a + (b - a) * fy;
  };
}

/** Distance to the nearest and second nearest of jittered points, tiling. */
function cells(grid: number, seed: number): (u: number, v: number) => readonly [number, number] {
  const px = new Float32Array(grid * grid);
  const py = new Float32Array(grid * grid);
  let s = seed * 104729 + 7;
  const random = (): number => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < px.length; i++) { px[i] = 0.12 + random() * 0.76; py[i] = 0.12 + random() * 0.76; }
  return (u, v) => {
    const x = u * grid;
    const y = v * grid;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let near = 9;
    let next = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const k = ((yi + j + grid) % grid) * grid + ((xi + i + grid) % grid);
        const dx = xi + i + px[k] - x;
        const dy = yi + j + py[k] - y;
        const d = dx * dx + dy * dy;
        if (d < near) { next = near; near = d; } else if (d < next) next = d;
      }
    }
    return [Math.sqrt(near), Math.sqrt(next)];
  };
}

/** Height field and two masks, written as RG = slope, B and A = masks. */
function bake(sample: (u: number, v: number, out: Float32Array) => void, slope: number): DataTexture {
  const height = new Float32Array(SIZE * SIZE);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const out = new Float32Array(3);
  for (let y = 0, i = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++, i++) {
      sample(x / SIZE, y / SIZE, out);
      height[i] = out[0];
      data[i * 4 + 2] = Math.max(0, Math.min(255, out[1] * 255));
      data[i * 4 + 3] = Math.max(0, Math.min(255, out[2] * 255));
    }
  }
  const wrap = SIZE - 1;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const dx = height[y * SIZE + ((x + 1) & wrap)] - height[y * SIZE + ((x - 1) & wrap)];
      const dy = height[((y + 1) & wrap) * SIZE + x] - height[((y - 1) & wrap) * SIZE + x];
      data[i * 4] = Math.max(0, Math.min(255, 128 + dx * slope * 127));
      data[i * 4 + 1] = Math.max(0, Math.min(255, 128 + dy * slope * 127));
    }
  }
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export interface UnitTextures {
  /** Metal, paint, stone. RG slope, B ragged blotches for chips and grime, A fine scratches along U. */
  hard: DataTexture;
  /** Flesh and shell. RG slope, B pores and scales, A branching veins. */
  soft: DataTexture;
}

let shared: UnitTextures | null = null;

/** Tiling micro-detail for the unit shader, made once per page. */
export function unitTextures(): UnitTextures {
  if (shared) return shared;
  const n4 = lattice(4, 4, 1);
  const n9 = lattice(9, 9, 2);
  const n21 = lattice(21, 21, 3);
  const n48 = lattice(48, 48, 4);
  const n110 = lattice(110, 110, 5);
  const hairline = lattice(14, 230, 6);
  const patches = lattice(7, 11, 7);
  const deep = lattice(9, 70, 8);
  const hard = bake((u, v, out) => {
    const broad = n4(u, v) * 0.34 + n9(u, v) * 0.3 + n21(u, v) * 0.2 + n48(u, v) * 0.16;
    const ragged = Math.max(0, Math.min(1, (broad - 0.5) * 2.1 + 0.5 + (n110(u, v) - 0.5) * 0.14));
    const scratch = Math.max(0, hairline(u, v) - 0.5) * 2 * Math.min(1, patches(u, v) * 1.4);
    const gouge = Math.max(0, deep(u, v) - 0.9) * 10 * (patches(v, u) > 0.55 ? 1 : 0);
    out[0] = ragged * 0.5 - gouge * 0.35 + n48(u, v) * 0.22 - scratch * 0.12;
    out[1] = ragged;
    out[2] = Math.min(1, scratch * 0.75 + gouge);
  }, 1.4);

  const pores = cells(26, 3);
  const scales = cells(11, 5);
  const network = cells(5, 9);
  const s6 = lattice(6, 6, 11);
  const s17 = lattice(17, 17, 12);
  const s40 = lattice(40, 40, 13);
  const fibre = lattice(10, 64, 14);
  const soft = bake((u, v, out) => {
    const wu = u + (s6(u, v) - 0.5) * 0.09 + (s17(u, v) - 0.5) * 0.028;
    const wv = v + (s6(v, u) - 0.5) * 0.09 + (s17(v, u) - 0.5) * 0.028;
    const [a, b] = scales(wu, wv);
    const [c, d] = pores(wu, wv);
    const [e, f] = network(wu, wv);
    const plate = Math.min(1, (b - a) * 1.9);
    const pore = Math.min(1, (d - c) * 2.2);
    const vein = Math.max(0, 1 - (f - e) * 7) * (0.45 + s17(u, v) * 0.9);
    out[0] = Math.sqrt(plate) * 0.36 + Math.sqrt(pore) * 0.12 + s6(u, v) * 0.5 + fibre(u, v) * 0.1 + vein * 0.22;
    out[1] = plate * 0.45 + pore * 0.25 + s17(u, v) * 0.2 + s40(u, v) * 0.1;
    out[2] = Math.min(1, vein);
  }, 1.6);
  return shared = { hard, soft };
}
