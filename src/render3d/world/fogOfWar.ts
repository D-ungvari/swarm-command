import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three';
import { MAP_COLS, MAP_ROWS } from '../../constants';
import { FOG_VISIBLE, fogGrid } from '../../systems/FogSystem';

const SCALE = 2;
const WIDTH = MAP_COLS * SCALE;
const HEIGHT = MAP_ROWS * SCALE;
/** Ground out of sight, scouted or not: ladder maps show their terrain from the start. */
const HIDDEN_LIGHT = 0.4;

/** Soft-edged visibility texture that eases toward the simulation's tile grid. */
export class FogOfWar {
  readonly texture: DataTexture;
  private readonly data = new Uint8Array(WIDTH * HEIGHT);
  private readonly level = new Float32Array(MAP_COLS * MAP_ROWS);
  private readonly blurred = new Float32Array(MAP_COLS * MAP_ROWS);
  private enabled = true;
  private settled = false;

  constructor() {
    this.texture = new DataTexture(this.data, WIDTH, HEIGHT, RedFormat, UnsignedByteType);
    this.texture.minFilter = this.texture.magFilter = LinearFilter;
    this.texture.needsUpdate = true;
  }

  setEnabled(enabled: boolean): void {
    if (enabled !== this.enabled) this.settled = false;
    this.enabled = enabled;
  }

  update(dt: number): void {
    const rate = 1 - Math.exp(-dt * 7);
    let moving = false;
    for (let i = 0; i < this.level.length; i++) {
      const target = !this.enabled || fogGrid[i] === FOG_VISIBLE ? 1 : HIDDEN_LIGHT;
      const delta = target - this.level[i];
      if (Math.abs(delta) < 0.004) { this.level[i] = target; continue; }
      this.level[i] += delta * rate;
      moving = true;
    }
    if (!moving && this.settled) return;
    this.settled = !moving;
    // 3x3 blur, then the bilinear upsample below rounds off the tile grid
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        let sum = 0;
        let weight = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= MAP_ROWS || cc >= MAP_COLS) continue;
            const w = (dr === 0 ? 2 : 1) * (dc === 0 ? 2 : 1);
            sum += this.level[rr * MAP_COLS + cc] * w;
            weight += w;
          }
        }
        this.blurred[r * MAP_COLS + c] = sum / weight;
      }
    }
    for (let y = 0; y < HEIGHT; y++) {
      const v = Math.max(0, Math.min(MAP_ROWS - 1.001, (y + 0.5) / SCALE - 0.5));
      const r = v | 0;
      const fy = v - r;
      for (let x = 0; x < WIDTH; x++) {
        const u = Math.max(0, Math.min(MAP_COLS - 1.001, (x + 0.5) / SCALE - 0.5));
        const c = u | 0;
        const fx = u - c;
        const i = r * MAP_COLS + c;
        const a = this.blurred[i] * (1 - fx) + this.blurred[i + 1] * fx;
        const b = this.blurred[i + MAP_COLS] * (1 - fx) + this.blurred[i + MAP_COLS + 1] * fx;
        this.data[y * WIDTH + x] = (a * (1 - fy) + b * fy) * 255;
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void { this.texture.dispose(); }
}

/** GLSL: brightness of the world at a position in tiles. Needs `uFog` and `uMapSize`. */
export const FOG_GLSL = /* glsl */`
uniform sampler2D uFog;
uniform float uMapSize;
float fogOfWar(vec2 tile) {
  float seen = texture2D(uFog, tile / uMapSize).r;
  vec2 outside = max(max(-tile, tile - uMapSize), 0.0);
  float edge = exp(-max(outside.x, outside.y) * 0.16);
  return mix(0.035, 1.0, seen * seen * (3.0 - 2.0 * seen)) * mix(0.25, 1.0, edge);
}
`;
