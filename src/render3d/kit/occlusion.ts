/**
 * Soft shape volume of a model: 1 inside, 0 in open air, blurred. The shader looks it up a step away from
 * the surface to shade crevices, contact lines and undersides per pixel, whatever the mesh or detail level.
 */
export interface OcclusionVolume {
  data: Uint8Array;
  size: readonly [number, number, number];
  /** Volume position in cells = model position * scale + origin. */
  origin: readonly [number, number, number];
  scale: number;
  grounded: boolean;
}

/** Empty cells around the shape; also keeps neighbours in the atlas from bleeding in. */
const PAD = 2;

export function bakeVolume(p: ArrayLike<number>, index: ArrayLike<number>, grounded: boolean): OcclusionVolume {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    // Parts waiting underground (burrow mounds) would only stretch the volume
    if (grounded && p[i + 1] < -0.05) continue;
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
  }
  if (!Number.isFinite(min[0])) { min.fill(0); max.fill(0.1); }
  if (grounded) min[1] = Math.min(0, min[1]);
  const span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const cells = span > 1.7 ? 44 : 32;
  const cell = Math.max(span / cells, 0.008);
  const scale = 1 / cell;
  const nx = Math.ceil((max[0] - min[0]) * scale) + PAD * 2;
  const ny = Math.ceil((max[1] - min[1]) * scale) + PAD * 2;
  const nz = Math.ceil((max[2] - min[2]) * scale) + PAD * 2;
  const ox = PAD - min[0] * scale;
  const oy = PAD - min[1] * scale;
  const oz = PAD - min[2] * scale;
  const row = nx;
  const slice = nx * ny;
  const solid = new Uint8Array(slice * nz);

  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const ax = p[a] * scale + ox; const ay = p[a + 1] * scale + oy; const az = p[a + 2] * scale + oz;
    const ux = p[b] * scale + ox - ax; const uy = p[b + 1] * scale + oy - ay; const uz = p[b + 2] * scale + oz - az;
    const vx = p[c] * scale + ox - ax; const vy = p[c + 1] * scale + oy - ay; const vz = p[c + 2] * scale + oz - az;
    // Small triangles mostly lie in a single cell
    const x0 = ax | 0; const y0 = ay | 0; const z0 = az | 0;
    if (((ax + ux) | 0) === x0 && ((ax + vx) | 0) === x0 && ((ay + uy) | 0) === y0 && ((ay + vy) | 0) === y0 && ((az + uz) | 0) === z0 && ((az + vz) | 0) === z0) {
      if (x0 >= 0 && y0 >= 0 && z0 >= 0 && x0 < nx && y0 < ny && z0 < nz) solid[z0 * slice + y0 * row + x0] = 1;
      continue;
    }
    const nu = Math.min(80, Math.ceil(Math.hypot(ux, uy, uz) * 1.3) + 1);
    const nv = Math.min(80, Math.ceil(Math.hypot(vx, vy, vz) * 1.3) + 1);
    const steps = Math.max(nu, nv);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      for (let j = 0; j <= steps - i; j++) {
        const v = j / steps;
        const x = (ax + ux * u + vx * v) | 0;
        const y = (ay + uy * u + vy * v) | 0;
        const z = (az + uz * u + vz * v) | 0;
        if (x >= 0 && y >= 0 && z >= 0 && x < nx && y < ny && z < nz) solid[z * slice + y * row + x] = 1;
      }
    }
  }
  if (grounded) {
    const floor = Math.min(ny, Math.round(oy));
    for (let z = 0; z < nz; z++) for (let y = 0; y < floor; y++) solid.fill(1, z * slice + y * row, z * slice + y * row + nx);
  }

  // Whatever the outside air cannot reach is solid
  const stack = new Int32Array(solid.length);
  let top = 0;
  const push = (i: number): void => { if (solid[i] === 0) { solid[i] = 2; stack[top++] = i; } };
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { push(y * row + x); push((nz - 1) * slice + y * row + x); }
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) { push(z * slice + x); push(z * slice + (ny - 1) * row + x); }
    for (let y = 0; y < ny; y++) { push(z * slice + y * row); push(z * slice + y * row + nx - 1); }
  }
  while (top > 0) {
    const i = stack[--top];
    const x = i % nx;
    const y = ((i / row) | 0) % ny;
    if (x > 0) push(i - 1);
    if (x < nx - 1) push(i + 1);
    if (y > 0) push(i - row);
    if (y < ny - 1) push(i + row);
    if (i >= slice) push(i - slice);
    if (i < solid.length - slice) push(i + slice);
  }
  let data = new Uint8Array(solid.length);
  for (let i = 0; i < data.length; i++) data[i] = solid[i] === 2 ? 0 : 255;
  for (const stride of [1, row, slice]) data = blur(data, stride);
  return { data, size: [nx, ny, nz], origin: [ox, oy, oz], scale, grounded };
}

function blur(source: Uint8Array<ArrayBuffer>, stride: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(source.length);
  const last = source.length - 1;
  const inner = source.length - stride;
  for (let i = 0; i < stride && i < source.length; i++) out[i] = (source[0] + source[i] * 2 + source[Math.min(last, i + stride)] + 2) >> 2;
  for (let i = stride; i < inner; i++) out[i] = (source[i - stride] + source[i] * 2 + source[i + stride] + 2) >> 2;
  for (let i = Math.max(stride, inner); i < source.length; i++) out[i] = (source[i - stride] + source[i] * 2 + source[last] + 2) >> 2;
  return out;
}

function sample(v: OcclusionVolume, x: number, y: number, z: number): number {
  const nx = v.size[0]; const ny = v.size[1]; const nz = v.size[2];
  const cx = Math.max(0, Math.min(nx - 1.001, x - 0.5));
  const cy = Math.max(0, Math.min(ny - 1.001, y - 0.5));
  const cz = Math.max(0, Math.min(nz - 1.001, z - 0.5));
  const ix = cx | 0; const iy = cy | 0; const iz = cz | 0;
  const fx = cx - ix; const fy = cy - iy; const fz = cz - iz;
  const i = iz * nx * ny + iy * nx + ix;
  const d = v.data;
  const j = i + nx * ny;
  const a = d[i] + (d[i + 1] - d[i]) * fx;
  const b = a + (d[i + nx] + (d[i + nx + 1] - d[i + nx]) * fx - a) * fy;
  const c = d[j] + (d[j + 1] - d[j]) * fx;
  const e = c + (d[j + nx] + (d[j + nx + 1] - d[j + nx]) * fx - c) * fy;
  return (b + (e - b) * fz) / 255;
}

/** Light reaching a surface point, 0..1. Must match `volumeLight` in the unit shader. */
export function volumeLight(v: OcclusionVolume, px: number, py: number, pz: number, nx: number, ny: number, nz: number): number {
  const x = px * v.scale + v.origin[0];
  const y = py * v.scale + v.origin[1];
  const z = pz * v.scale + v.origin[2];
  const near = sample(v, x + nx * 1.4, y + ny * 1.4, z + nz * 1.4);
  const far = sample(v, x + nx * 3.4, y + ny * 3.4, z + nz * 3.4);
  return Math.max(0, 1 - Math.max(0, near - 0.3) * 1.15) * (1 - far * 0.55);
}
