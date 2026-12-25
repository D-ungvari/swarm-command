import {
  BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat, RGBAFormat,
  UnsignedByteType, Vector3, type WebGLRenderer,
} from 'three';
import { Faction, MAP_COLS, MAP_ROWS, TileType } from '../../constants';
import type { World } from '../../ecs/world';
import { creepSeen } from '../../systems/Memory';
import type { MapData } from '../../map/MapData';
import { valueNoise } from '../../map/layouts';
import { SUN_OFFSET } from '../Lighting';
import type { SharedUniforms } from '../UnitMaterial';
import { CreepVeins } from './CreepVeins';
import { FOG_GLSL } from './fogOfWar';
import { CLIFF_HEIGHT, FIELD_RESOLUTION, TERRAIN_MARGIN, TerrainField, WATER_LEVEL } from './TerrainField';
import { bakeTerrainTextures, type TerrainTextureSet } from './TerrainTextures';
import type { ThemeLook } from './themes';

const CHUNK_TILES = 16;
const CONTROL_PER_TILE = 2;

/** Slate violet, set off against the colour of the light: a red sun must not turn the creep into the red of the Zerg. */
function creepTint(theme: ThemeLook): Vector3 {
  const sun = new Color(theme.light.sun);
  const grey = sun.r * 0.3 + sun.g * 0.5 + sun.b * 0.2;
  // By half: the sky, which fills the shadows, is blue already
  return new Vector3(0.56 * Math.sqrt(grey / sun.r), 0.64 * Math.sqrt(grey / sun.g), 0.88 * Math.sqrt(grey / sun.b));
}

/** What sunlit ground throws back at the walls that stand on it. */
function bounceLight(theme: ThemeLook): Vector3 {
  const sun = new Color(theme.light.sun).lerp(new Color(theme.light.sky), 0.45).multiplyScalar(theme.light.sunIntensity * 0.46);
  return new Vector3(sun.r, sun.g, sun.b);
}

/** Ground, cliffs, liquid and creep. */
export class Terrain {
  readonly group = new Group();
  readonly field: TerrainField;
  private readonly textures: TerrainTextureSet;
  private readonly control: DataTexture;
  private readonly creepTexture: DataTexture;
  /** How far creep covers each tile, 0..1. */
  readonly creepLevel = new Float32Array(MAP_COLS * MAP_ROWS);
  private readonly creepData = new Uint8Array(MAP_COLS * MAP_ROWS);
  private readonly material: MeshStandardMaterial;
  private readonly liquidMaterial: MeshStandardMaterial;
  private readonly veins: CreepVeins;
  private creepMoving = true;

  constructor(renderer: WebGLRenderer, private readonly map: MapData, theme: ThemeLook, uniforms: SharedUniforms, textureSize: number) {
    this.field = new TerrainField(map);
    this.textures = bakeTerrainTextures(renderer, theme, textureSize);
    this.control = this.createControl(theme);
    this.creepTexture = new DataTexture(this.creepData, MAP_COLS, MAP_ROWS, RedFormat, UnsignedByteType);
    this.creepTexture.minFilter = this.creepTexture.magFilter = LinearFilter;
    this.veins = new CreepVeins(renderer, textureSize < 1024 ? 1024 : 2048);
    this.material = this.createGroundMaterial(uniforms, theme);
    this.liquidMaterial = this.createLiquidMaterial(uniforms, theme);
    this.buildChunks();
    const span = this.field.tileSpan;
    const liquid = new Mesh(new PlaneGeometry(span, span).rotateX(-Math.PI / 2), this.liquidMaterial);
    liquid.position.set(MAP_COLS / 2, WATER_LEVEL, MAP_ROWS / 2);
    liquid.receiveShadow = theme.liquid.kind === 'water';
    let hasLiquid = false;
    for (let i = 0; i < map.tiles.length && !hasLiquid; i++) hasLiquid = map.tiles[i] === 5;
    if (hasLiquid) this.group.add(liquid);
  }

  /** R = cover amount, G = above a half: a ramp, rising to its middle line; below: worn ground, B = upper edge of a cliff, A = large-scale occlusion */
  private createControl(theme: ThemeLook): DataTexture {
    const field = this.field;
    const size = field.tileSpan * CONTROL_PER_TILE;
    const data = new Uint8Array(size * size * 4);
    const bases = (this.map.bases ?? []).flatMap((b) => [b, { col: MAP_COLS - 1 - b.col, row: MAP_ROWS - 1 - b.row }]);
    const trodden = this.tread(size, bases);
    const cos = Array.from({ length: 8 }, (_, k) => Math.cos((k * Math.PI) / 4));
    const sin = Array.from({ length: 8 }, (_, k) => Math.sin((k * Math.PI) / 4));
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN;
        const y = (j + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN;
        const patch = valueNoise(x * 0.11, y * 0.11, 71) * 0.5 + valueNoise(x * 0.27, y * 0.27, 72) * 0.3 + valueNoise(x * 0.8, y * 0.8, 73) * 0.2;
        const nearCliff = Math.max(0, 1 - field.distanceToBlocked(x, y) / 1.6);
        const worn = trodden[j * size + i];
        const cover = Math.max(0, Math.min(1, theme.coverAmount + patch * 1.1 - worn * 0.75 - nearCliff * 0.35));
        const h = field.heightAt(x, y);
        let above = 0;
        for (let k = 0; k < 8; k++) {
          above += Math.max(0, field.heightAt(x + cos[k] * 0.8, y + sin[k] * 0.8) - h) * 0.7
            + Math.max(0, field.heightAt(x + cos[k] * 1.9, y + sin[k] * 1.9) - h) * 0.3;
        }
        let below = 0;
        let plateau = false;
        if (h > 0.8 && h < CLIFF_HEIGHT + 0.5 && field.distanceToGround(x, y) < 1.2) {
          for (let k = 0; k < 8; k++) {
            below = Math.max(below, h - field.heightAt(x + cos[k] * 1.1, y + sin[k] * 1.1));
            const cx = x + cos[k] * 0.7; const cy = y + sin[k] * 0.7;
            plateau ||= field.distanceToGround(cx, cy) < 0.05 && field.heightAt(cx, cy) > 0.8;
          }
        }
        const inside = x >= 0 && y >= 0 && x < MAP_COLS && y < MAP_ROWS;
        const ramp = inside && this.map.elevation[(y | 0) * MAP_COLS + (x | 0)] === 2;
        const o = (j * size + i) * 4;
        data[o] = cover * 255;
        data[o + 1] = ramp ? 128 + Math.max(0.15, Math.min(1, field.distanceToBlocked(x, y) / 2.6)) * 127 : 127 - worn * 127;
        data[o + 2] = plateau ? Math.max(0, Math.min(1, (below - 0.35) / 0.45)) * 255 : 0;
        data[o + 3] = Math.max(0.25, 1 - (above / 8) * 0.85) * 255;
      }
    }
    const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  /** Where feet and wheels go every day: round the town halls, to their minerals, and through the ramp nearby. 0..1 per texel. */
  private tread(size: number, bases: ReadonlyArray<{ col: number; row: number }>): Float32Array {
    const { map, field } = this;
    const out = new Float32Array(size * size);
    const lane = (ax: number, ay: number, bx: number, by: number, width: number, strength: number): void => {
      const dx = bx - ax; const dy = by - ay;
      const square = dx * dx + dy * dy;
      const texel = (v: number): number => Math.max(0, Math.min(size - 1, Math.round((v + TERRAIN_MARGIN) * CONTROL_PER_TILE - 0.5)));
      const reach = width * 1.4;
      const i1 = texel(Math.max(ax, bx) + reach); const j1 = texel(Math.max(ay, by) + reach);
      for (let j = texel(Math.min(ay, by) - reach); j <= j1; j++) {
        for (let i = texel(Math.min(ax, bx) - reach); i <= i1; i++) {
          const x = (i + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN; const y = (j + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN;
          const t = square > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / square)) : 0;
          const near = 1 - Math.hypot(x - ax - dx * t, y - ay - dy * t) / (width * (1 + 0.4 * valueNoise(x * 0.45, y * 0.45, 77)));
          if (near > 0) out[j * size + i] = Math.max(out[j * size + i], Math.min(1, near * 1.7) * strength);
        }
      }
    };
    const ramps: Array<[number, number]> = [];
    for (let r = 0; r < MAP_ROWS; r++) for (let c = 0; c < MAP_COLS; c++) if (map.elevation[r * MAP_COLS + c] === 2 && field.distanceToBlocked(c + 0.5, r + 0.5) > 1.6) ramps.push([c + 0.5, r + 0.5]);
    for (const { col, row } of bases) {
      const x = col + 0.5; const y = row + 0.5;
      lane(x, y, x, y, 5.2, 0.85);
      for (let r = Math.max(0, row - 9); r <= Math.min(MAP_ROWS - 1, row + 9); r++) {
        for (let c = Math.max(0, col - 9); c <= Math.min(MAP_COLS - 1, col + 9); c++) if (map.tiles[r * MAP_COLS + c] === TileType.Minerals) lane(x, y, c + 0.5, r + 0.5, 1.5, 0.8);
      }
      // The way out leads over the nearest ramp, unless something stands between
      let best: [number, number] | null = null; let least = 24;
      for (const at of ramps) { const d = Math.hypot(at[0] - x, at[1] - y); if (d < least) { least = d; best = at; } }
      if (!best) continue;
      let open = true;
      for (let k = 1; k < 24 && open; k++) open = field.distanceToGround(x + ((best[0] - x) * k) / 24, y + ((best[1] - y) * k) / 24) < 0.1;
      if (open) lane(x, y, best[0], best[1], 1.7, 0.6);
    }
    return out;
  }

  /** Something heavy lies here: less light reaches the ground around it, and gravel has gathered. */
  rest(x: number, z: number, radius: number): void {
    const { data, width } = this.control.image as { data: Uint8Array; width: number };
    const reach = radius * 1.35 + 0.35;
    const at = (v: number): number => (v + TERRAIN_MARGIN) * CONTROL_PER_TILE - 0.5;
    for (let j = Math.max(0, Math.ceil(at(z - reach))); j <= Math.min(width - 1, at(z + reach)); j++) {
      for (let i = Math.max(0, Math.ceil(at(x - reach))); i <= Math.min(width - 1, at(x + reach)); i++) {
        const near = 1 - Math.hypot((i + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN - x, (j + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN - z) / reach;
        if (near <= 0) continue;
        const o = (j * width + i) * 4;
        data[o] *= 1 - near * 0.5;
        data[o + 3] *= 1 - Math.min(0.55, near * 0.8);
      }
    }
    this.control.needsUpdate = true;
  }

  private buildChunks(): void {
    const { field } = this;
    const n = CHUNK_TILES * FIELD_RESOLUTION;
    const chunks = field.tileSpan / CHUNK_TILES;
    const index: number[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        const b = a + 1;
        const c = a + n + 1;
        const d = c + 1;
        if ((i + j) % 2 === 0) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b);
      }
    }
    const sharedIndex = new BufferAttribute(new Uint16Array(index), 1);
    const at = (i: number, j: number): number =>
      field.heights[Math.max(0, Math.min(field.size - 1, j)) * field.size + Math.max(0, Math.min(field.size - 1, i))];
    for (let cj = 0; cj < chunks; cj++) {
      for (let ci = 0; ci < chunks; ci++) {
        const position = new Float32Array((n + 1) * (n + 1) * 3);
        const normal = new Float32Array((n + 1) * (n + 1) * 3);
        for (let j = 0; j <= n; j++) {
          for (let i = 0; i <= n; i++) {
            const gi = ci * n + i;
            const gj = cj * n + j;
            const k = (j * (n + 1) + i) * 3;
            position[k] = gi / FIELD_RESOLUTION - TERRAIN_MARGIN;
            position[k + 1] = at(gi, gj);
            position[k + 2] = gj / FIELD_RESOLUTION - TERRAIN_MARGIN;
            const nx = (at(gi - 1, gj) - at(gi + 1, gj)) * FIELD_RESOLUTION * 0.5;
            const nz = (at(gi, gj - 1) - at(gi, gj + 1)) * FIELD_RESOLUTION * 0.5;
            const length = Math.hypot(nx, 1, nz);
            normal[k] = nx / length;
            normal[k + 1] = 1 / length;
            normal[k + 2] = nz / length;
          }
        }
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(position, 3));
        geometry.setAttribute('normal', new BufferAttribute(normal, 3));
        geometry.setIndex(sharedIndex);
        geometry.computeBoundingSphere();
        const mesh = new Mesh(geometry, this.material);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.group.add(mesh);
      }
    }
  }

  private createGroundMaterial(uniforms: SharedUniforms, theme: ThemeLook): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    const plated = theme.coverStyle === 3 ? 1 : 0;
    const rock = theme.rockStyle;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, {
        uAlbedo: { value: this.textures.albedo.texture },
        uSlope: { value: this.textures.normal.texture },
        uControl: { value: this.control },
        uCreep: { value: this.creepTexture },
        uVeins: { value: this.veins.texture },
        uCreepTint: { value: creepTint(theme) },
        uBounce: { value: bounceLight(theme) },
        uBrink: { value: new Color(theme.brink) },
        uDust: { value: new Color(theme.soil[1]).lerp(new Color(theme.brink), plated ? 0 : 0.12) },
        uSun: { value: new Vector3(SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z).normalize() },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTile;\nvarying vec3 vGeoNormal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = position; vGeoNormal = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */`#include <common>
          precision highp sampler2DArray;
          uniform sampler2DArray uAlbedo;
          uniform sampler2DArray uSlope;
          uniform sampler2D uControl;
          uniform sampler2D uCreep;
          uniform sampler2D uVeins;
          uniform vec3 uCreepTint;
          uniform vec3 uBounce;
          uniform vec3 uBrink;
          uniform vec3 uDust;
          uniform vec3 uSun;
          uniform float uTime;
          varying vec3 vTile;
          varying vec3 vGeoNormal;
          ${FOG_GLSL}
          vec3 groundNormal;
          float groundRough;
          float groundMetal;
          float groundCavity;
          float creepAmount;
          float skyOpen;
          vec3 rockGlow;
          vec3 bounced;
          vec4 decodeAlbedo(vec4 c) { return vec4(c.rgb * c.rgb, c.a); }
          vec2 drift(float i) { return fract(sin(vec2(i * 3.17 + 1.3, i * 7.31 + 4.1)) * vec2(437.58, 653.21)); }
          void piece(vec2 a, vec4 grad, float layer, float i, out vec4 color, out vec4 slope) {
            vec3 at = vec3(a + drift(i), layer);
            color = decodeAlbedo(textureGrad(uAlbedo, at, grad.xy, grad.zw));
            slope = textureGrad(uSlope, at, grad.xy, grad.zw);
          }
          // The ground is made of pieces of the layer cut from different places, so that no stone comes back in rows. Where two pieces meet
          // the higher one wins. The field runs through them; the two layers are half a step apart, so only one of them can be at a seam
          void flatLayer(vec2 p, vec4 grad, float layer, float scale, float field, out vec4 color, out vec4 slope) {
            float i = floor(field); float f = fract(field);
            vec2 a = p * scale; grad *= scale;
            piece(a, grad, layer, f > 0.8 ? i + 1.0 : i, color, slope);
            if (f > 0.6 && f < 0.99) {
              vec4 otherC, otherS;
              piece(a, grad, layer, f > 0.8 ? i : i + 1.0, otherC, otherS);
              float k = f > 0.8 ? (1.0 - f) / 0.2 : (f - 0.6) / 0.2;
              k = smoothstep(0.35, 0.65, k * 0.5 + (otherC.a - color.a) * 0.6 * k);
              color = mix(color, otherC, k); slope = mix(slope, otherS, k);
            }
            slope.xy = slope.xy * 2.0 - 1.004;
          }
          // Deck plates are laid in a grid: each is taken from another place of the sheet, without any seam
          void plates(vec2 p, vec4 grad, float layer, float scale, out vec4 color, out vec4 slope) {
            vec2 a = p * scale; vec2 cell = a * 4.0;
            cell.x += step(1.0, mod(cell.y, 2.0)) * 0.5;
            vec2 q = floor(drift(dot(floor(cell), vec2(1.0, 57.0))) * vec2(4.0, 2.0)) * vec2(0.25, 0.5);
            vec3 at = vec3(a + q, layer); grad *= scale;
            color = decodeAlbedo(textureGrad(uAlbedo, at, grad.xy, grad.zw));
            slope = textureGrad(uSlope, at, grad.xy, grad.zw);
            slope.xy = slope.xy * 2.0 - 1.004;
          }`)
        .replace('#include <color_fragment>', /* glsl */`
          vec2 p = vTile.xz;
          vec3 geo = normalize(vGeoNormal);
          vec4 control = texture2D(uControl, (p + ${TERRAIN_MARGIN.toFixed(1)}) / ${(MAP_COLS + TERRAIN_MARGIN * 2).toFixed(1)});
          // Taken here, because they are undefined inside branches
          vec3 tileX = dFdx(vTile); vec3 tileY = dFdy(vTile);
          vec4 grad = vec4(tileX.xz, tileY.xz);
          // How far creep lies here
          float raw = p.x > 0.0 && p.y > 0.0 && p.x < uMapSize && p.y < uMapSize ? texture2D(uCreep, p / uMapSize).r : 0.0;
          vec4 ground = vec4(0.0);
          vec3 detailTilt = vec3(0.0);
          rockGlow = vec3(0.0); groundRough = 0.9; groundMetal = 0.0; groundCavity = 1.0;
          creepAmount = 0.0;
          float wetness = 0.0; float shade = 0.0; float reach = 0.0; float flesh = 0.0;
          vec3 veinGlow = vec3(0.0);
          vec2 toward = vec2(0.0); vec2 fineT = vec2(0.0); vec2 largeT = vec2(0.0); vec2 q = p; vec2 pa = p;
          vec4 fineS = vec4(0.0); vec4 largeS = vec4(0.0); vec4 vein = vec4(0.0);
          vec4 veinGrad = grad / uMapSize;
          const mat2 turnA = mat2(0.83, 0.56, -0.56, 0.83); const mat2 turnB = mat2(0.36, -0.93, 0.93, 0.36);
          // Which way the rim lies
          vec2 rawGrad = vec2(dFdx(raw), dFdy(raw));
          if (raw > 0.004) {
            float det = grad.x * grad.w - grad.y * grad.z;
            if (raw < 0.97 && abs(det) > 1e-9) toward = clamp(vec2(rawGrad.x * grad.w - rawGrad.y * grad.y, rawGrad.y * grad.x - rawGrad.x * grad.z) / det, -1.0, 1.0);
            // The same tissue at two sizes and turned against each other, so that it never repeats
            pa = turnA * p * 0.21;
            vec2 pb = turnB * p * 0.073 + 0.37;
            fineS = textureGrad(uSlope, vec3(pa, 3.0), turnA * grad.xy * 0.21, turnA * grad.zw * 0.21);
            largeS = textureGrad(uSlope, vec3(pb, 3.0), turnB * grad.xy * 0.073, turnB * grad.zw * 0.073);
            // Slopes turn back with the pattern
            fineT = (fineS.xy * 2.0 - 1.004) * turnA;
            largeT = (largeS.xy * 2.0 - 1.004) * turnB;
            q = p + (largeT + fineT * 0.4) * 0.22;
            vein = textureGrad(uVeins, q / uMapSize, veinGrad.xy, veinGrad.zw);
            // Lobes of the rim follow the large folds; veins push ahead of it as feelers
            float ragged = (largeS.a - 0.44) * 1.5 + (fineS.a - 0.44) * 0.5;
            reach = raw + ragged * smoothstep(0.0, 0.4, raw) * (1.0 - raw * 0.5);
            flesh = smoothstep(0.455, 0.5, reach);
            float feeler = smoothstep(0.08, 0.14, vein.r - max(0.0, 0.4 - max(raw, reach)) * 0.42);
            creepAmount = max(flesh, feeler);
            // Shade and damp on the ground in front of it
            shade = 0.6 * smoothstep(0.2, 0.46, reach) + 0.35 * feeler * (1.0 - flesh);
          }
          // Nothing of the ground shows under creep, so none of it is read there
          if (creepAmount < 1.0) {
            vec4 soilC, soilS, coverC, coverS;
            float field = 9.0 + 1.3 * (sin(p.x * 0.23 + 1.7 * sin(p.y * 0.13)) + sin(p.y * 0.19 + 1.9 * sin(p.x * 0.11 + 2.0)));
            // Most of the ground is all soil or all cover: then the other one is not read
            float want = control.r;
            bool bare = want < 0.17; bool full = want > 0.83;
            if (!full) flatLayer(p, grad, 0.0, 0.19, field, soilC, soilS);
            if (!bare) ${plated ? 'plates(p, grad, 1.0, 0.125, coverC, coverS);' : 'flatLayer(p, grad, 1.0, 0.22, field + 0.5, coverC, coverS);'}
            if (full) { soilC = coverC; soilS = coverS; }
            if (bare) { coverC = soilC; coverS = soilS; }
            // Height-aware blend keeps edges crisp instead of a soft airbrush
            float mask = bare ? 0.0 : full ? 1.0 : smoothstep(-0.12, 0.12, want + (coverC.a - soilC.a) * 0.35 - 0.5);
            ground = mix(soilC, coverC, mask);
            vec4 slope = mix(soilS, coverS, mask);
            groundRough = mix(0.93, ${plated ? '0.5' : '0.86'}, mask);
            groundMetal = mask * ${plated ? '0.55' : '0.0'};
            // Tilt from the detail map
            detailTilt = vec3(slope.x, 0.0, slope.y);
            groundCavity = slope.z;
            // Cliffs: project the rock from the sides
            float steep = 1.0 - geo.y;
            float rockMask = smoothstep(0.1, 0.24, steep + (ground.a - 0.5) * 0.1);
            if (rockMask > 0.002) {
              // Two views from the side; what lies flat keeps the ground, so that ledges and hilltops are overgrown
              vec2 w = pow(abs(geo.xz), vec2(4.0)); w /= w.x + w.y + 1e-5;
              vec3 q = vTile * vec3(0.24, 0.3, 0.24);
              vec3 qx = tileX * vec3(0.24, 0.3, 0.24); vec3 qy = tileY * vec3(0.24, 0.3, 0.24);
              vec4 rc = decodeAlbedo(textureGrad(uAlbedo, vec3(q.zy, 2.0), qx.zy, qy.zy)) * w.x + decodeAlbedo(textureGrad(uAlbedo, vec3(q.xy, 2.0), qx.xy, qy.xy)) * w.y;
              vec4 sx = textureGrad(uSlope, vec3(q.zy, 2.0), qx.zy, qy.zy); vec4 sz = textureGrad(uSlope, vec3(q.xy, 2.0), qx.xy, qy.xy);
              vec3 rockTilt = vec3(0.0, sx.y * 2.0 - 1.004, sx.x * 2.0 - 1.004) * w.x + vec3(sz.x * 2.0 - 1.004, sz.y * 2.0 - 1.004, 0.0) * w.y;
              float rockCavity = sx.z * w.x + sz.z * w.y;
              ground = mix(ground, rc, rockMask);
              detailTilt = mix(detailTilt, rockTilt * 1.7, rockMask);
              groundRough = mix(groundRough, ${rock === 4 ? '0.48' : rock === 5 ? '0.6' : '0.88'}, rockMask);
              groundMetal = mix(groundMetal, ${rock === 4 ? '0.5' : '0.0'}, rockMask);
              groundCavity = mix(groundCavity, rockCavity, rockMask);
              ${rock === 3 ? `// Still hot inside, low down
              rockGlow = vec3(1.0, 0.2, 0.03) * smoothstep(0.2, 0.06, rc.a) * smoothstep(1.3, 0.1, vTile.y) * rockMask * (0.55 + 0.2 * sin(uTime * 0.8 + p.x + p.y));` : ''}
            }
            // Large-scale variation breaks up open ground
            float far = creepAmount > 0.0 ? 0.45 : textureGrad(uAlbedo, vec3(p * 0.021 + 0.3, 0.0), grad.xy * 0.021, grad.zw * 0.021).a;
            float farther = 0.45 + 0.14 * sin(field * 1.9 + p.x * 0.05);
            ground.rgb *= 0.62 + far * 0.5 + farther * 0.42;
            ground.rgb *= mix(vec3(1.07, 1.0, 0.9), vec3(0.93, 1.0, 1.06), smoothstep(0.3, 0.65, farther));
            // Trodden: stones pressed in, dust over everything
            float worn = max(0.0, 1.0 - control.g * 2.0 - 0.01);
            if (worn > 0.01) {
              float dust = smoothstep(0.1, 0.75, worn + (0.42 - ground.a) * 0.55);
              ground.rgb = mix(ground.rgb, uDust * (0.55 + far * 0.55 + ground.a * 0.35), dust * ${plated ? '0.35' : '0.72'});
              detailTilt *= 1.0 - dust * 0.6;
              groundCavity = mix(groundCavity, 1.0, dust * 0.6);
            }
            // The broken edge above a drop: a pale line that says: no further
            float brink = control.b * smoothstep(0.012, 0.07, steep) * smoothstep(0.5, 0.26, steep);
            if (brink > 0.01) {
              ${rock === 4
                ? `float stripe = smoothstep(0.42, 0.5, abs(fract((p.x + p.y) * 0.9) - 0.5) * 2.0);
              ground.rgb = mix(ground.rgb, mix(vec3(0.03), uBrink * 0.62, stripe) * (0.5 + ground.a * 0.7), smoothstep(0.3, 0.45, brink) * 0.9);`
                : `float chip = smoothstep(0.3, 0.62, brink + (ground.a - 0.42) * 0.7);
              ground.rgb = mix(ground.rgb, uBrink * (0.3 + ground.a * 0.85), chip * 0.72);`}
            }
            // A ramp: treads across the way up, bowed where most feet go, brighter with every one of them
            float middle = max(0.0, control.g * 2.0 - 1.0);
            float ramp = smoothstep(0.02, 0.16, middle) * smoothstep(0.03, 0.09, length(geo.xz)) * (1.0 - rockMask);
            if (ramp > 0.01) {
              vec2 down = normalize(geo.xz);
              ${rock === 4 ? /* glsl */`
              float tread = fract(vTile.y * 9.0);
              float arrow = fract(vTile.y * 2.4 - middle * 0.85);
              float painted = smoothstep(0.0, 0.05, arrow) * smoothstep(0.36, 0.31, arrow) * smoothstep(0.2, 0.3, middle);
              ground.rgb = mix(ground.rgb, vec3(0.105, 0.115, 0.13) * (0.75 + vTile.y * 0.35), ramp * 0.85);
              ground.rgb = mix(ground.rgb, uBrink * (0.45 + ground.a * 0.5), painted * ramp * 0.75);
              float nose = smoothstep(0.7, 0.8, tread) * smoothstep(1.0, 0.94, tread);` : /* glsl */`
              float tread = fract(vTile.y * 5.0 - middle * 0.6 + (ground.a - 0.45) * 0.7);
              ground.rgb = mix(ground.rgb, (uBrink * ${rock === 5 ? '0.36' : '0.5'} + ground.rgb * 0.45) * (0.45 + ground.a * 0.75) * (0.8 + vTile.y * 0.28), ramp * smoothstep(0.1, 0.45, middle + (ground.a - 0.45) * 0.6) * 0.85);
              float nose = smoothstep(0.55, 0.8, tread) * smoothstep(1.0, 0.95, tread);`}
              float riser = smoothstep(0.0, 0.05, tread) * smoothstep(0.24, 0.12, tread);
              float cut = ramp * smoothstep(0.08, 0.25, vTile.y)${rock === 4 ? '' : ' * (0.35 + 0.65 * smoothstep(0.15, 0.6, middle))'};
              ground.rgb *= 1.0 + (nose * 0.3 - riser * 0.42) * cut;
              detailTilt.xz -= down * riser * 0.8 * cut;
            }
            // Shoreline: wet and dark
            float wet = smoothstep(0.12, -0.35, vTile.y);
            ground.rgb *= 1.0 - wet * 0.55;
            groundRough = mix(mix(groundRough, 0.35, wet * 0.8), 0.6, shade * 0.7);
            ground.rgb *= 1.0 - shade * (1.0 - flesh);
          }
          if (creepAmount > 0.0) {
            // Living tissue from here on. What it needs beyond the height of its folds is read only where it shows
            vec4 fine = decodeAlbedo(textureGrad(uAlbedo, vec3(pa, 3.0), turnA * grad.xy * 0.21, turnA * grad.zw * 0.21));
            vec2 veinT = vec2(0.0);
            if (vein.r > 0.004) {
              float d = 0.13;
              veinT = vec2(textureGrad(uVeins, (q + vec2(d, 0.0)) / uMapSize, veinGrad.xy, veinGrad.zw).r, textureGrad(uVeins, (q + vec2(0.0, d)) / uMapSize, veinGrad.xy, veinGrad.zw).r) * 1.4 - vein.r * 1.4;
            }
            // Thickness: a round, swollen rim that flattens out inward
            float inside = clamp((reach - 0.455) / 0.3, 0.0, 1.0);
            float swell = (1.0 - inside) * (1.0 - inside) * flesh;
            vec2 rimT = (toward + largeT * 0.32 + fineT * 0.1) * swell * 4.6;
            // The heart of the hive beats outward along the veins
            float beat = max(0.0, sin(uTime * 0.8 - vein.g * 13.0));
            beat *= beat;
            float ridge = smoothstep(0.04, 0.5, vein.r);
            float foot = smoothstep(0.0, 0.07, vein.r) * (1.0 - smoothstep(0.07, 0.3, vein.r));
            vec3 tissue = (fine.rgb * (0.5 + largeS.a) + mix(vec3(0.004, 0.002, 0.003), vec3(0.022, 0.011, 0.0145), largeS.a)) * 0.72;
            float mood = 0.45 + 0.1 * sin(p.x * 0.21 + 2.1 * sin(p.y * 0.13)) * sin(p.y * 0.17 + 1.7 * sin(p.x * 0.11));
            tissue *= mix(vec3(0.8, 0.8, 0.92), vec3(1.2, 1.02, 0.94), smoothstep(0.3, 0.6, mood));
            tissue = mix(tissue, vec3(0.046, 0.025, 0.034) * (0.6 + fine.a), ridge * 0.8);
            tissue *= 1.0 - foot * 0.35;
            // Thin at the rim, where light comes through
            tissue = mix(tissue, vec3(0.095, 0.036, 0.044) * (0.5 + fine.a), swell * 0.7);
            tissue *= 1.0 + 0.05 * sin(uTime * 0.7 + largeS.a * 9.0);
            // Darker, greyer and bluer than anything that lives on it, whatever the colour of the sun
            tissue = mix(vec3(dot(tissue, vec3(0.3, 0.5, 0.2))), tissue, 0.6) * uCreepTint;
            // Slime gathers in the hollows and smooths them over
            float film = smoothstep(0.44, 0.34, largeS.a * 0.5 + fine.a * 0.5) * (1.0 - ridge);
            wetness = film;
            vec2 tissueT = (fineT * 1.7 + largeT * 0.9) * (1.0 - film * 0.65) + veinT * 0.9 + rimT;
            ground.rgb = mix(ground.rgb, tissue, creepAmount);
            detailTilt = mix(detailTilt, vec3(tissueT.x, 0.0, tissueT.y), creepAmount);
            groundRough = mix(groundRough, mix(0.64, 0.2, film) - swell * 0.2, creepAmount);
            groundMetal *= 1.0 - creepAmount;
            groundCavity = mix(groundCavity, fineS.z * mix(1.0, largeS.z, 0.6), creepAmount);
            veinGlow = vec3(0.03, 0.008, 0.024) * ridge * beat * creepAmount;
          }
          groundNormal = normalize(geo - detailTilt * 0.95);
          if (creepAmount > 0.0) {
            // Slime catches the sky, wherever the sun stands: a glint for the view from above
            vec3 toEye = normalize(cameraPosition - vTile);
            float glint = pow(max(0.0, dot(groundNormal, normalize(toEye + vec3(-0.35, 0.8, -0.75)))), 70.0);
            veinGlow += vec3(0.1, 0.09, 0.108) * glint * (0.12 + wetness) * creepAmount * control.a;
          }
          // Half of the occlusion darkens the surface and half the light of the sky: all of it in both left cliffs in shadow black
          skyOpen = sqrt(control.a);
          skyOpen = mix(skyOpen, max(skyOpen, 0.85), smoothstep(0.1, 0.5, 1.0 - geo.y));
          // A wall out of the sun is lit by the bright ground in front of it
          bounced = uBounce * smoothstep(0.1, 0.55, 1.0 - geo.y) * (1.0 - 0.8 * smoothstep(0.0, 0.5, dot(groundNormal, uSun))) * (0.6 + 0.4 * dot(groundNormal.xz, vec2(0.6, -0.8)));
          // Creep is too dark to throw much of it back, so a wall under it shines a little by itself
          veinGlow += bounced * vec3(0.014, 0.0115, 0.018) * creepAmount * (0.4 + groundCavity * 0.6);
          diffuseColor.rgb = ground.rgb * mix(0.55, 1.0, groundCavity) * skyOpen;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = groundMetal;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse = (reflectedLight.indirectDiffuse + bounced * diffuseColor.rgb * RECIPROCAL_PI) * skyOpen * groundCavity; reflectedLight.indirectSpecular *= control.a * groundCavity * mix(0.35, 1.0, creepAmount * 0.7 + groundMetal);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = veinGlow + rockGlow * (1.0 - creepAmount);')
        .replace('#include <opaque_fragment>', 'outgoingLight *= fogOfWar(vTile.xz);\n#include <opaque_fragment>');
    };
    return material;
  }

  private createLiquidMaterial(uniforms: SharedUniforms, theme: ThemeLook): MeshStandardMaterial {
    const { liquid } = theme;
    const material = new MeshStandardMaterial({
      color: 0xffffff, roughness: liquid.kind === 'water' ? 0.08 : 0.8, metalness: 0, transparent: true,
    });
    // Water depth comes from the height field, one texel per half tile
    const size = this.field.tileSpan * 2;
    const depth = new Uint8Array(size * size);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const h = this.field.heightAt((i + 0.5) / 2 - TERRAIN_MARGIN, (j + 0.5) / 2 - TERRAIN_MARGIN);
        depth[j * size + i] = Math.max(0, Math.min(1, (WATER_LEVEL - h) / 1.1)) * 255;
      }
    }
    const depthTexture = new DataTexture(depth, size, size, RedFormat, UnsignedByteType);
    depthTexture.minFilter = depthTexture.magFilter = LinearFilter;
    depthTexture.needsUpdate = true;
    const kind = liquid.kind === 'water' ? 0 : liquid.kind === 'lava' ? 1 : 2;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, {
        uDepth: { value: depthTexture }, uShallow: { value: new Color(liquid.shallow) }, uDeep: { value: new Color(liquid.deep) },
        uGlow: { value: liquid.glow }, uSlope: { value: this.textures.normal.texture }, uAlbedo: { value: this.textures.albedo.texture },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTile;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */`#include <common>
          precision highp sampler2DArray;
          uniform sampler2D uDepth; uniform vec3 uShallow; uniform vec3 uDeep; uniform float uGlow; uniform float uTime;
          uniform sampler2DArray uSlope; uniform sampler2DArray uAlbedo;
          varying vec3 vTile;
          ${FOG_GLSL}
          vec2 waveTilt; float depthHere; float crust;
          vec2 wave(vec2 p) {
            vec2 s = vec2(0.0);
            for (int i = 0; i < 6; i++) {
              float fi = float(i);
              float a = fi * 1.9 + 0.6;
              vec2 d = vec2(cos(a), sin(a));
              float f = 1.1 + fi * 0.95;
              s += d * cos(dot(d, p) * f + uTime * (0.7 + fi * 0.23) + sin(dot(d.yx, p) * f * 0.6 + fi)) * (0.16 / (1.0 + fi * 0.35));
            }
            return s;
          }`)
        .replace('#include <color_fragment>', /* glsl */`
          depthHere = texture2D(uDepth, (vTile.xz + ${TERRAIN_MARGIN.toFixed(1)}) / ${(MAP_COLS + TERRAIN_MARGIN * 2).toFixed(1)}).r;
          waveTilt = wave(vTile.xz * 1.3) + wave(vTile.zx * 3.1 + 4.0) * 0.5;
          crust = 0.0;
          #if ${kind} == 0
            float foamNoise = texture(uAlbedo, vec3(vTile.xz * 0.32 + waveTilt * 0.05 + uTime * 0.012, 0.0)).a;
            float foam = smoothstep(0.1, 0.0, depthHere + (foamNoise - 0.5) * 0.32 + sin(uTime * 1.1 + vTile.x * 1.7 + vTile.z * 1.3) * 0.025);
            diffuseColor.rgb = mix(uShallow, uDeep, smoothstep(0.05, 0.85, depthHere));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.52, 0.53), foam * 0.6);
            diffuseColor.a = mix(0.25, 0.94, smoothstep(0.0, 0.45, depthHere)) + foam * 0.3;
          #elif ${kind} == 1
            vec2 flow = vTile.xz * 0.16 + vec2(uTime * 0.012, uTime * 0.007) + waveTilt * 0.03;
            // The cracked crust of the ground here, afloat
            float plates = texture(uAlbedo, vec3(flow, 1.0)).a;
            float fine = texture(uAlbedo, vec3(flow * 2.7 - uTime * 0.01, 1.0)).a;
            crust = smoothstep(0.42, 0.68, plates * 0.7 + fine * 0.4);
            diffuseColor.rgb = mix(uShallow, vec3(0.03, 0.015, 0.012), crust);
          #else
            float mist = texture(uAlbedo, vec3(vTile.xz * 0.05 + uTime * 0.004, 0.0)).a;
            diffuseColor.rgb = mix(uShallow, uDeep, smoothstep(0.0, 0.7, depthHere + mist * 0.2));
            diffuseColor.a = smoothstep(0.0, 0.5, depthHere) * 0.97;
          #endif`)
        .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix * vec4(normalize(vec3(-waveTilt.x * ${kind === 0 ? '0.55' : '0.15'}, 1.0, -waveTilt.y * ${kind === 0 ? '0.55' : '0.15'})), 0.0)).xyz);`)
        .replace('#include <emissivemap_fragment>', /* glsl */`
          #if ${kind} == 1
            totalEmissiveRadiance = mix(uDeep, uShallow, 1.0 - crust) * (1.0 - crust) * uGlow * (0.8 + 0.2 * sin(uTime * 0.9 + vTile.x * 0.4));
          #endif`)
        .replace('#include <opaque_fragment>', 'outgoingLight *= fogOfWar(vTile.xz);\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => `liquid-${kind}`;
    return material;
  }

  /** Ease the creep texture toward the simulation's creep tiles, or under fog of war toward those `viewer` has seen. */
  updateCreep(world: World, dt: number, viewer: number = Faction.None): void {
    this.veins.update(world, dt, viewer);
    const creep = viewer === Faction.None ? this.map.creepMap : creepSeen;
    const rate = 1 - Math.exp(-dt * 1.4);
    let moving = false;
    for (let i = 0; i < this.creepLevel.length; i++) {
      const target = creep[i] ? 1 : 0;
      const delta = target - this.creepLevel[i];
      if (delta === 0) continue;
      moving = true;
      this.creepLevel[i] = Math.abs(delta) < 0.01 ? target : this.creepLevel[i] + delta * rate;
    }
    if (moving || this.creepMoving) this.writeCreep();
    this.creepMoving = moving;
  }

  /** Skip the growth animation, for creep that exists when the match starts. */
  settleCreep(viewer: number = Faction.None): void {
    const creep = viewer === Faction.None ? this.map.creepMap : creepSeen;
    for (let i = 0; i < this.creepLevel.length; i++) {
      this.creepLevel[i] = creep[i] ? 1 : 0;
    }
    this.writeCreep();
  }

  /** Round off the corners of the tiles here, once, instead of at every pixel. */
  private writeCreep(): void {
    const level = this.creepLevel;
    for (let r = 0; r < MAP_ROWS; r++) {
      const here = r * MAP_COLS;
      const up = r > 0 ? here - MAP_COLS : here;
      const down = r < MAP_ROWS - 1 ? here + MAP_COLS : here;
      let mid = level[up] + level[here] * 2 + level[down];
      let left = mid;
      for (let c = 0; c < MAP_COLS; c++) {
        const n = c < MAP_COLS - 1 ? c + 1 : c;
        const right = level[up + n] + level[here + n] * 2 + level[down + n];
        this.creepData[here + c] = ((left + mid * 2 + right) / 16) * 255;
        left = mid;
        mid = right;
      }
    }
    this.creepTexture.needsUpdate = true;
  }

  dispose(): void {
    this.textures.dispose();
    this.control.dispose();
    this.creepTexture.dispose();
    this.veins.dispose();
    this.material.dispose();
    this.liquidMaterial.dispose();
    this.group.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
  }
}
