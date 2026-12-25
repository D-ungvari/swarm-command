import type { AnimState, Model } from '../kit';
import type { InstanceLook, ModelField } from '../ModelField';
import type { Bursts } from './Bursts';
import { Decal, type GroundDecals } from './GroundDecals';
import { type Particles, Sprite } from './Particles';

/** The camera of a match looks down at 56 degrees; wounds are where it can see them. */
const DOWN = Math.sin((56 * Math.PI) / 180);
const AHEAD = Math.cos((56 * Math.PI) / 180);

/** Columns of the picture in which the wounds lie, as shares of the radius, and how high up in what is seen there. The first two open first. */
const COLUMNS = [-0.42, 0.5, 0.06, -0.78] as const;
const HEIGHTS = [0.4, 0.3, 0.34, 0.36] as const;
export const WOUNDS = COLUMNS.length;
/** Health lost at which each of them opens. */
const OPENS_AT = [0.33, 0.33, 0.5, 0.67] as const;

const SAMPLES = 40;
/** Pieces of a trickle. */
const BENDS = 7;
/** Ribbons that all trickles together may use in a frame; what is beyond that has its wounds and pools only. */
const MOST_PIECES = 420;
const PER_WOUND = 3 + (BENDS + 1) * 3;

const BLOOD = 0xc01812;
const BLOOD_THIN = 0x860e10;
const POOL = 0x981018;
const BEATS = 0.95;

/** How many wounds a structure has that has lost this share of its health. */
export function woundsAt(lost: number): number {
  let n = 0;
  while (n < WOUNDS && lost > OPENS_AT[n]) n++;
  return n;
}

/**
 * Where a model can bleed, seen from the camera: for each wound its way out of the body, then the points at which the blood runs down
 * the body, from the wound to the ground. In tiles, for a model that faces the camera. NaN where the model has nothing in that column.
 */
export function findWounds(model: Model): Float32Array {
  const out = new Float32Array(WOUNDS * PER_WOUND).fill(NaN);
  const at = model.geometry.attributes.position.array;
  const index = model.geometry.index!.array;
  const { start, count } = model.lods[0];
  const fit = model.meta.fit ?? 1;
  const { radius } = model.meta;
  // Heights in the picture, from the front edge on the ground to the top
  const low = -radius * 1.3 * DOWN;
  const step = (radius * 1.3 * DOWN + model.meta.height * AHEAD + radius * DOWN) / SAMPLES;
  const near = new Float32Array(WOUNDS * SAMPLES).fill(-Infinity);
  const face = new Int32Array(WOUNDS * SAMPLES);
  for (let i = start; i < start + count; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ax = at[a] * fit; const bx = at[b] * fit; const cx = at[c] * fit;
    const left = Math.min(ax, bx, cx);
    const right = Math.max(ax, bx, cx);
    for (let w = 0; w < WOUNDS; w++) {
      const x = COLUMNS[w] * radius;
      if (x < left || x > right) continue;
      const av = (at[a + 1] * AHEAD - at[a + 2] * DOWN) * fit;
      const bv = (at[b + 1] * AHEAD - at[b + 2] * DOWN) * fit;
      const cv = (at[c + 1] * AHEAD - at[c + 2] * DOWN) * fit;
      const area = (bx - ax) * (cv - av) - (cx - ax) * (bv - av);
      if (Math.abs(area) < 1e-9) continue;
      const from = Math.max(0, Math.ceil((Math.min(av, bv, cv) - low) / step));
      const to = Math.min(SAMPLES - 1, Math.floor((Math.max(av, bv, cv) - low) / step));
      for (let k = from; k <= to; k++) {
        const v = low + k * step;
        const p = ((x - ax) * (cv - av) - (cx - ax) * (v - av)) / area;
        const q = ((bx - ax) * (v - av) - (x - ax) * (bv - av)) / area;
        if (p < 0 || q < 0 || p + q > 1) continue;
        const deep = ((at[a + 1] * DOWN + at[a + 2] * AHEAD) * (1 - p - q) + (at[b + 1] * DOWN + at[b + 2] * AHEAD) * p + (at[c + 1] * DOWN + at[c + 2] * AHEAD) * q) * fit;
        if (deep > near[w * SAMPLES + k]) { near[w * SAMPLES + k] = deep; face[w * SAMPLES + k] = i; }
      }
    }
  }
  for (let w = 0; w < WOUNDS; w++) {
    let first = -1;
    let last = -1;
    for (let k = 0; k < SAMPLES; k++) if (near[w * SAMPLES + k] > -Infinity) { if (first < 0) first = k; last = k; }
    if (last - first < 3) continue;
    let top = Math.round(first + (last - first) * HEIGHTS[w]);
    while (top > first && near[w * SAMPLES + top] === -Infinity) top--;
    const o = w * PER_WOUND;
    const i = face[w * SAMPLES + top];
    const a = index[i] * 3; const b = index[i + 1] * 3; const c = index[i + 2] * 3;
    const ux = at[b] - at[a]; const uy = at[b + 1] - at[a + 1]; const uz = at[b + 2] - at[a + 2];
    const vx = at[c] - at[a]; const vy = at[c + 1] - at[a + 1]; const vz = at[c + 2] - at[a + 2];
    let nx = uy * vz - uz * vy; let ny = uz * vx - ux * vz; let nz = ux * vy - uy * vx;
    const long = Math.hypot(nx, ny, nz) * (ny * DOWN + nz * AHEAD < 0 ? -1 : 1) || 1;
    // Turned a little to the camera, or a wound in a steep wall would be a line
    nx = nx / long; ny = ny / long + DOWN * 0.45; nz = nz / long + AHEAD * 0.45;
    const l = Math.hypot(nx, ny, nz) || 1;
    out[o] = nx / l; out[o + 1] = ny / l; out[o + 2] = nz / l;
    const x = COLUMNS[w] * radius;
    let deep = near[w * SAMPLES + top];
    for (let n = 0; n < BENDS; n++) {
      const k = Math.round(top + ((first - top) * n) / (BENDS - 1));
      const v = low + k * step;
      if (near[w * SAMPLES + k] > -Infinity) deep = near[w * SAMPLES + k];
      const q = o + 3 + n * 3;
      out[q] = x + (Math.sin(n * 1.1 + w * 1.7) - Math.sin(w * 1.7)) * 0.03;
      out[q + 1] = v * AHEAD + deep * DOWN;
      out[q + 2] = deep * AHEAD - v * DOWN;
    }
    // From the foot of the body a little way out over the ground
    const foot = o + 3 + BENDS * 3;
    out[foot] = x + Math.sin(w * 5) * 0.04;
    out[foot + 1] = 0;
    out[foot + 2] = -(low + first * step) / DOWN + 0.12;
  }
  return out;
}

/** Hurt structures of the swarm: torn walls that pump blood in the beat of a heart, trickles down the body, and a pool that grows at its foot. */
export class Wounds {
  private readonly places = new WeakMap<Model, { version: number; at: Float32Array }>();
  private pieces = 0;

  constructor(private readonly particles: Particles, private readonly bursts: Bursts, private readonly decals: GroundDecals, private readonly models: ModelField) {}

  begin(): void { this.pieces = 0; }

  private of(model: Model): Float32Array {
    let known = this.places.get(model);
    if (!known || known.version !== model.version) {
      known = { version: model.version, at: findWounds(model) };
      this.places.set(model, known);
    }
    return known.at;
  }

  /**
   * One frame of a hurt structure. `open` counts the wounds, the last one in part; `spilt` 0..1 is how large the pools are.
   * `state` and `look` belong to the caller and are written to.
   */
  bleed(gash: Model, model: Model, state: AnimState, look: InstanceLook, x: number, y: number, z: number, yaw: number, open: number, spilt: number, seed: number, dt: number): void {
    const { particles: p, bursts, decals } = this;
    const at = this.of(model);
    const { radius } = model.meta;
    const size = 0.55 + radius * 0.3;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const { time } = state;
    for (let w = 0; w < WOUNDS && w < open; w++) {
      const o = w * PER_WOUND;
      if (Number.isNaN(at[o])) continue;
      const gape = Math.min(1, open - w);
      const beat = time * BEATS + w * 0.31;
      const pulse = Math.max(0, 1 - (beat % 1) * 2.4);
      const nx = at[o] * cos + at[o + 2] * sin;
      const ny = at[o + 1];
      const nz = at[o + 2] * cos - at[o] * sin;
      let px = x + at[o + 3] * cos + at[o + 5] * sin;
      let py = y + at[o + 4];
      let pz = z + at[o + 5] * cos - at[o + 3] * sin;
      state.alt = gape;
      state.work = pulse;
      this.models.add(gash, state, px + nx * 0.01, py + ny * 0.01, pz + nz * 0.01, Math.atan2(nx, nz), look, size, -Math.asin(ny), (w % 2 === 0 ? 0.5 : -0.4) + w * 0.12);
      if (dt > 0 && Math.floor(beat) !== Math.floor(beat - dt * BEATS)) bursts.spray(BLOOD, px, py, pz, -nx, -ny * 0.5, -nz, 4 + open, 0.07 * size, y, 0);
      if (open > 3 && Math.random() < dt * 1.2 * gape) this.steam(px, py, pz, size);

      const foot = o + 3 + BENDS * 3;
      const fx = x + at[foot] * cos + at[foot + 2] * sin;
      const fz = z + at[foot + 2] * cos - at[foot] * sin;
      const pool = size * (0.3 + spilt * 0.75) * (w < 2 ? 1 : 0.75) * gape;
      decals.add(Decal.Splat, fx, fz, pool, POOL, 0.95, (seed * 7 + w * 0.29) % 1);
      if (this.pieces + BENDS > MOST_PIECES) continue;
      this.pieces += BENDS;
      // The blood comes in waves that run down the trickle
      const thick = 0.062 * size * (0.55 + gape * 0.45);
      const down = gape * BENDS;
      for (let n = 1; n <= BENDS && n - 1 < down; n++) {
        const q = o + 3 + n * 3;
        const part = Math.min(1, down - n + 1);
        const tx = px + (x + at[q] * cos + at[q + 2] * sin - px) * part;
        const ty = py + (y + at[q + 1] + 0.03 - py) * part;
        const tz = pz + (z + at[q + 2] * cos - at[q] * sin - pz) * part;
        const swell = 1 + 0.7 * Math.max(0, Math.sin((beat * 1 - n / BENDS) * Math.PI * 2)) ** 3;
        const lift = 0.05;
        p.link(Sprite.Cord, px, py + lift * DOWN, pz + lift * AHEAD, tx, ty + lift * DOWN, tz + lift * AHEAD, thick * swell, n % 2 === 0 ? BLOOD : BLOOD_THIN, 1.1, 0.95, 0, thick * swell * 1.05, n % 2 === 0 ? BLOOD_THIN : BLOOD);
        px = tx; py = ty; pz = tz;
      }
    }
  }

  private steam(x: number, y: number, z: number, size: number): void {
    const o = this.particles.draft();
    o.x = x; o.y = y + 0.1; o.z = z; o.vx = 0.25; o.vy = 0.95; o.life = 1.5; o.size = 0.22 * size; o.endSize = 1.1 * size;
    o.color = 0xd8b0a4; o.alpha = 0.27; o.additive = 0; o.drag = 0.4; o.spin = (Math.random() - 0.5) * 1.2;
    this.particles.emit(Sprite.Smoke);
  }
}
