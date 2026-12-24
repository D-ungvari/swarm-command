import { MAP_COLS, MAP_ROWS, TILE_SIZE, TileType } from '../../constants';
import type { MapData } from '../../map/MapData';
import { valueNoise } from '../../map/layouts';

/** Height of a cliff level, in tiles. */
export const CLIFF_HEIGHT = 1.7;
export const WATER_LEVEL = -0.42;
/** Terrain continues this many tiles past the map edge so the camera never sees a void. */
export const TERRAIN_MARGIN = 24;
/** Height samples per tile. */
export const FIELD_RESOLUTION = 4;

const enum Kind { Ground, Water, Blocked }

const FAR = 1e6;
const DIAGONAL = Math.SQRT2;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous terrain heights derived from the tile map. Walkable tiles stay flat (or slope along a
 * ramp); blocked tiles become cliff faces between two levels, or hills and ridges elsewhere.
 */
export class TerrainField {
  readonly size: number;
  readonly heights: Float32Array;
  /** Distance in tiles to walkable ground; 0 on it. */
  readonly groundDistance: Float32Array;
  /** Distance in tiles to blocked terrain; 0 in it. */
  readonly blockedDistance: Float32Array;
  readonly tileSpan = MAP_COLS + TERRAIN_MARGIN * 2;

  constructor(map: MapData) {
    const res = FIELD_RESOLUTION;
    const size = this.tileSpan * res + 1;
    this.size = size;
    this.heights = new Float32Array(size * size);
    const { kinds, tileHeights } = classify(map);
    const kindAt = (c: number, r: number): Kind =>
      c < 0 || r < 0 || c >= MAP_COLS || r >= MAP_ROWS ? Kind.Blocked : kinds[r * MAP_COLS + c];

    const ground = new Uint8Array(size * size);
    const water = new Uint8Array(size * size);
    const low = new Float32Array(size * size).fill(FAR);
    const lowHeight = new Float32Array(size * size);
    const high = new Float32Array(size * size).fill(FAR);
    const highHeight = new Float32Array(size * size);
    const land = new Float32Array(size * size).fill(FAR);
    const groundDistance = new Float32Array(size * size).fill(FAR);
    const blockedDistance = new Float32Array(size * size).fill(FAR);
    const ignored = new Float32Array(size * size);

    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const index = j * size + i;
        const x = i / res - TERRAIN_MARGIN;
        const y = j / res - TERRAIN_MARGIN;
        const c1 = Math.floor(x);
        const r1 = Math.floor(y);
        const c0 = i % res === 0 ? c1 - 1 : c1;
        const r0 = j % res === 0 ? r1 - 1 : r1;
        let isGround = false;
        let isBlocked = false;
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const kind = kindAt(c, r);
            if (kind === Kind.Ground) isGround = true;
            else if (kind === Kind.Blocked) isBlocked = true;
          }
        }
        if (isGround) {
          const h = walkableHeight(x, y, kinds, tileHeights);
          ground[index] = 1;
          this.heights[index] = h;
          groundDistance[index] = 0;
          land[index] = 0;
          if (h < CLIFF_HEIGHT * 0.5) { low[index] = 0; lowHeight[index] = h; } else { high[index] = 0; highHeight[index] = h; }
        } else if (isBlocked) {
          land[index] = 0;
          blockedDistance[index] = 0;
        } else {
          water[index] = 1;
          low[index] = 0;
          lowHeight[index] = WATER_LEVEL - 0.7;
        }
      }
    }
    spread(low, lowHeight, size);
    spread(high, highHeight, size);
    spread(land, ignored, size);
    spread(groundDistance, ignored, size);
    spread(blockedDistance, ignored, size);
    // Height fraction across a cliff band, relaxed so tile corners round off. Walkable samples stay pinned.
    const across = new Float32Array(size * size);
    for (let i = 0; i < across.length; i++) {
      across[i] = low[i] < FAR && high[i] < FAR ? low[i] / Math.max(1e-4, low[i] + high[i]) : low[i] < FAR ? 0 : 1;
    }
    const pinned = (i: number): boolean => ground[i] === 1 || water[i] === 1 || Math.min(low[i], high[i]) > 5;
    relaxField(across, pinned, size, 14);
    const shore = land.slice();
    relaxField(shore, (i) => water[i] !== 1 || land[i] > 5, size, 7);

    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const index = j * size + i;
        const x = i / res - TERRAIN_MARGIN;
        const y = j / res - TERRAIN_MARGIN;
        if (ground[index]) continue;
        if (water[index]) {
          const depth = Math.max(0, shore[index] * 1.05 - 0.12 + valueNoise(x * 0.9, y * 0.9, 5) * 0.22);
          this.heights[index] = -Math.min(1.5, depth * (0.55 + Math.min(0.5, depth * 0.5)) * 1.1);
          continue;
        }
        const dLow = low[index];
        const dHigh = high[index];
        const rough = valueNoise(x * 1.7, y * 1.7, 11) * 0.6 + valueNoise(x * 3.9, y * 3.9, 23) * 0.4;
        const ridge = 1 - Math.abs(valueNoise(x * 0.75, y * 0.75, 31));
        const distance = Math.min(dLow, dHigh);
        const base = dLow <= dHigh ? lowHeight[index] : highHeight[index];
        const outcrop = base + smoothstep(0, 1.1, distance) * (0.55 + ridge * 0.9 + rough * 0.45)
          + smoothstep(1.5, 9, distance) * (1.6 + ridge * 2.6 + rough * 0.7);
        let height = outcrop;
        if (dLow < FAR && dHigh < FAR) {
          const t = across[index] + valueNoise(x * 1.1, y * 1.1, 47) * 0.1;
          const edge = rough * 0.1;
          const rise = smoothstep(0.14 + edge, 0.62 + edge, t);
          // Layered rock: soften a step part-way up the face
          const terrace = rise + Math.sin(rise * Math.PI * 4) * 0.035;
          const cliff = lowHeight[index] + (highHeight[index] - lowHeight[index]) * terrace
            + Math.sin(rise * Math.PI) * rough * 0.18 + smoothstep(0.7, 1, t) * Math.max(0, rough) * 0.12 * Math.min(1, dHigh);
          const open = smoothstep(2.6, 4.2, Math.max(dLow, dHigh));
          height = cliff + (outcrop - cliff) * open;
        }
        this.heights[index] = height;
      }
    }
    this.groundDistance = groundDistance;
    this.blockedDistance = blockedDistance;
  }

  private bilinear(data: Float32Array, tileX: number, tileY: number): number {
    const max = this.size - 1.001;
    const x = Math.max(0, Math.min(max, (tileX + TERRAIN_MARGIN) * FIELD_RESOLUTION));
    const y = Math.max(0, Math.min(max, (tileY + TERRAIN_MARGIN) * FIELD_RESOLUTION));
    const i = x | 0;
    const j = y | 0;
    const fx = x - i;
    const fy = y - j;
    const k = j * this.size + i;
    const a = data[k] + (data[k + 1] - data[k]) * fx;
    const b = data[k + this.size] + (data[k + this.size + 1] - data[k + this.size]) * fx;
    return a + (b - a) * fy;
  }

  /** Terrain height at a position in tiles. */
  heightAt(tileX: number, tileY: number): number { return this.bilinear(this.heights, tileX, tileY); }

  distanceToGround(tileX: number, tileY: number): number { return this.bilinear(this.groundDistance, tileX, tileY); }

  distanceToBlocked(tileX: number, tileY: number): number { return this.bilinear(this.blockedDistance, tileX, tileY); }

  /** Height under a world-pixel position. */
  heightAtPx(px: number, py: number): number { return this.heightAt(px / TILE_SIZE, py / TILE_SIZE); }

  /** First hit of a ray (tile units, y up) with the terrain, or null when it points at the sky. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): { x: number; z: number } | null {
    if (dy >= -1e-4) return null;
    const top = 8;
    const bottom = -2;
    let t = Math.max(0, (oy - top) / -dy);
    const end = (oy - bottom) / -dy;
    const step = 0.35;
    let previous = t;
    while (t < end) {
      if (oy + dy * t <= this.heightAt(ox + dx * t, oz + dz * t)) {
        let a = previous;
        let b = t;
        for (let i = 0; i < 10; i++) {
          const mid = (a + b) / 2;
          if (oy + dy * mid <= this.heightAt(ox + dx * mid, oz + dz * mid)) b = mid; else a = mid;
        }
        return { x: ox + dx * b, z: oz + dz * b };
      }
      previous = t;
      t += step;
    }
    return { x: ox + dx * end, z: oz + dz * end };
  }
}

function classify(map: MapData): { kinds: Uint8Array; tileHeights: Float32Array } {
  const count = MAP_COLS * MAP_ROWS;
  const kinds = new Uint8Array(count);
  const tileHeights = new Float32Array(count);
  const ramps: number[] = [];
  for (let i = 0; i < count; i++) {
    const tile = map.tiles[i];
    kinds[i] = tile === TileType.Water ? Kind.Water : tile === TileType.Unbuildable ? Kind.Blocked : Kind.Ground;
    if (kinds[i] !== Kind.Ground) continue;
    if (map.elevation[i] === 2) { ramps.push(i); tileHeights[i] = CLIFF_HEIGHT / 2; } else tileHeights[i] = map.elevation[i] === 1 ? CLIFF_HEIGHT : 0;
  }
  // Relax ramp tiles between the two plateaus they connect
  for (let pass = 0; pass < 220; pass++) {
    for (const i of ramps) {
      const c = i % MAP_COLS;
      const r = (i / MAP_COLS) | 0;
      let sum = 0;
      let n = 0;
      for (let k = 0; k < 4; k++) {
        const nc = c + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const nr = r + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nc < 0 || nr < 0 || nc >= MAP_COLS || nr >= MAP_ROWS) continue;
        const neighbour = nr * MAP_COLS + nc;
        if (kinds[neighbour] !== Kind.Ground) continue;
        sum += tileHeights[neighbour];
        n++;
      }
      if (n > 0) tileHeights[i] = sum / n;
    }
  }
  return { kinds, tileHeights };
}

/** Interpolate tile-centre heights, ignoring tiles that are not walkable. */
function walkableHeight(x: number, y: number, kinds: Uint8Array, tileHeights: Float32Array): number {
  const c0 = Math.floor(x - 0.5);
  const r0 = Math.floor(y - 0.5);
  const fx = x - 0.5 - c0;
  const fy = y - 0.5 - r0;
  let sum = 0;
  let weight = 0;
  for (let dr = 0; dr < 2; dr++) {
    for (let dc = 0; dc < 2; dc++) {
      const c = c0 + dc;
      const r = r0 + dr;
      if (c < 0 || r < 0 || c >= MAP_COLS || r >= MAP_ROWS) continue;
      const i = r * MAP_COLS + c;
      if (kinds[i] !== Kind.Ground) continue;
      const w = Math.max(1e-4, (dc ? fx : 1 - fx) * (dr ? fy : 1 - fy));
      sum += tileHeights[i] * w;
      weight += w;
    }
  }
  return weight > 0 ? sum / weight : 0;
}

/** Two-pass chamfer distance transform in tiles; `carry` follows the nearest source. */
function spread(distance: Float32Array, carry: Float32Array, size: number): void {
  const straight = 1 / FIELD_RESOLUTION;
  const diagonal = DIAGONAL / FIELD_RESOLUTION;
  const relax = (i: number, from: number, cost: number): void => {
    const d = distance[from] + cost;
    if (d < distance[i]) { distance[i] = d; carry[i] = carry[from]; }
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = j * size + i;
      if (i > 0) relax(k, k - 1, straight);
      if (j > 0) {
        relax(k, k - size, straight);
        if (i > 0) relax(k, k - size - 1, diagonal);
        if (i < size - 1) relax(k, k - size + 1, diagonal);
      }
    }
  }
  for (let j = size - 1; j >= 0; j--) {
    for (let i = size - 1; i >= 0; i--) {
      const k = j * size + i;
      if (i < size - 1) relax(k, k + 1, straight);
      if (j < size - 1) {
        relax(k, k + size, straight);
        if (i < size - 1) relax(k, k + size + 1, diagonal);
        if (i > 0) relax(k, k + size - 1, diagonal);
      }
    }
  }
}

/** Repeatedly average free samples with their neighbours. */
function relaxField(data: Float32Array, pinned: (i: number) => boolean, size: number, passes: number): void {
  const free: number[] = [];
  for (let j = 1; j < size - 1; j++) for (let i = 1; i < size - 1; i++) if (!pinned(j * size + i)) free.push(j * size + i);
  for (let pass = 0; pass < passes; pass++) {
    for (const k of free) data[k] = data[k] * 0.2 + (data[k - 1] + data[k + 1] + data[k - size] + data[k + size]) * 0.2;
  }
}
