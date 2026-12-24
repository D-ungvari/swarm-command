import {
  BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat, RGBAFormat,
  UnsignedByteType, Vector3, type WebGLRenderer,
} from 'three';
import { MAP_COLS, MAP_ROWS } from '../../constants';
import type { World } from '../../ecs/world';
import type { MapData } from '../../map/MapData';
import { valueNoise } from '../../map/layouts';
import type { SharedUniforms } from '../UnitMaterial';
import { CreepVeins } from './CreepVeins';
import { FOG_GLSL } from './fogOfWar';
import { FIELD_RESOLUTION, TERRAIN_MARGIN, TerrainField, WATER_LEVEL } from './TerrainField';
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

  /** R = cover amount, G = worn soil, B = rubble near cliffs, A = large-scale occlusion */
  private createControl(theme: ThemeLook): DataTexture {
    const field = this.field;
    const size = field.tileSpan * CONTROL_PER_TILE;
    const data = new Uint8Array(size * size * 4);
    const bases = (this.map.bases ?? []).flatMap((b) => [b, { col: MAP_COLS - 1 - b.col, row: MAP_ROWS - 1 - b.row }]);
    const cos = Array.from({ length: 8 }, (_, k) => Math.cos((k * Math.PI) / 4));
    const sin = Array.from({ length: 8 }, (_, k) => Math.sin((k * Math.PI) / 4));
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN;
        const y = (j + 0.5) / CONTROL_PER_TILE - TERRAIN_MARGIN;
        const patch = valueNoise(x * 0.11, y * 0.11, 71) * 0.5 + valueNoise(x * 0.27, y * 0.27, 72) * 0.3 + valueNoise(x * 0.8, y * 0.8, 73) * 0.2;
        const nearCliff = Math.max(0, 1 - field.distanceToBlocked(x, y) / 1.6);
        let worn = 0;
        for (const b of bases) worn = Math.max(worn, 1 - Math.hypot(x - b.col - 0.5, y - b.row - 0.5) / 8);
        const cover = Math.max(0, Math.min(1, theme.coverAmount + patch * 1.1 - Math.max(0, worn) * 0.55 - nearCliff * 0.35));
        const h = field.heightAt(x, y);
        let above = 0;
        for (let k = 0; k < 8; k++) {
          above += Math.max(0, field.heightAt(x + cos[k] * 0.8, y + sin[k] * 0.8) - h) * 0.7
            + Math.max(0, field.heightAt(x + cos[k] * 1.9, y + sin[k] * 1.9) - h) * 0.3;
        }
        const o = (j * size + i) * 4;
        data[o] = cover * 255;
        data[o + 1] = Math.max(0, Math.min(1, worn + patch * 0.25)) * 255;
        data[o + 2] = nearCliff * 255;
        data[o + 3] = Math.max(0.25, 1 - (above / 8) * 0.85) * 255;
      }
    }
    const texture = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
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
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, {
        uAlbedo: { value: this.textures.albedo.texture },
        uSlope: { value: this.textures.normal.texture },
        uControl: { value: this.control },
        uCreep: { value: this.creepTexture },
        uVeins: { value: this.veins.texture },
        uCreepTint: { value: creepTint(theme) },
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
          uniform float uTime;
          varying vec3 vTile;
          varying vec3 vGeoNormal;
          ${FOG_GLSL}
          vec3 groundNormal;
          float groundRough;
          float groundMetal;
          float groundCavity;
          float creepAmount;
          vec4 decodeAlbedo(vec4 c) { return vec4(c.rgb * c.rgb, c.a); }
          void flatLayer(vec2 p, float layer, float scale, out vec4 color, out vec4 slope) {
            // Two scales hide the repeat
            vec2 a = p * scale;
            vec2 b = p.yx * scale * 0.37 + 0.41;
            vec4 c2 = texture(uAlbedo, vec3(b, layer));
            color = decodeAlbedo(texture(uAlbedo, vec3(a, layer)));
            vec4 low = decodeAlbedo(c2);
            color.rgb = mix(color.rgb, low.rgb, 0.35) * (0.8 + low.a * 0.4);
            slope = texture(uSlope, vec3(a, layer));
            slope.xy = slope.xy * 2.0 - 1.004;
          }`)
        .replace('#include <color_fragment>', /* glsl */`
          vec2 p = vTile.xz;
          vec3 geo = normalize(vGeoNormal);
          vec4 control = texture2D(uControl, (p + ${TERRAIN_MARGIN.toFixed(1)}) / ${(MAP_COLS + TERRAIN_MARGIN * 2).toFixed(1)});
          // How far creep lies here. Deep inside it nothing of the ground shows, so none of it is read
          float raw = p.x > 0.0 && p.y > 0.0 && p.x < uMapSize && p.y < uMapSize ? texture2D(uCreep, p / uMapSize).r : 0.0;
          vec4 ground = vec4(0.0);
          vec3 detailTilt = vec3(0.0);
          groundRough = 0.9; groundMetal = 0.0; groundCavity = 1.0;
          if (raw < 0.97) {
            vec4 soilC, soilS, coverC, coverS;
            flatLayer(p, 0.0, 0.19, soilC, soilS);
            flatLayer(p, 1.0, ${plated ? '0.125' : '0.22'}, coverC, coverS);
            // Height-aware blend keeps edges crisp instead of a soft airbrush
            float want = control.r;
            float mask = smoothstep(-0.12, 0.12, want + (coverC.a - soilC.a) * 0.35 - 0.5);
            ground = mix(soilC, coverC, mask);
            vec4 slope = mix(soilS, coverS, mask);
            groundRough = mix(0.93, ${plated ? '0.5' : '0.86'}, mask);
            groundMetal = mask * ${plated ? '0.55' : '0.0'};
            // Tilt from the detail map
            detailTilt = vec3(slope.x, 0.0, slope.y);
            groundCavity = slope.z;
            // Cliffs: project the rock from the sides
            float steep = 1.0 - geo.y;
            float rockMask = smoothstep(0.12, 0.3, steep + (ground.a - 0.5) * 0.12 + control.b * 0.05);
            if (rockMask > 0.002) {
              vec3 w = pow(abs(geo), vec3(3.0)); w /= w.x + w.y + w.z;
              vec3 q = vTile * vec3(0.24, 0.3, 0.24);
              vec4 rc = decodeAlbedo(texture(uAlbedo, vec3(q.zy, 2.0))) * w.x + decodeAlbedo(texture(uAlbedo, vec3(q.xz, 2.0))) * w.y + decodeAlbedo(texture(uAlbedo, vec3(q.xy, 2.0))) * w.z;
              vec4 sx = texture(uSlope, vec3(q.zy, 2.0)); vec4 sy = texture(uSlope, vec3(q.xz, 2.0)); vec4 sz = texture(uSlope, vec3(q.xy, 2.0));
              vec3 rockTilt = vec3(0.0, sx.y * 2.0 - 1.004, sx.x * 2.0 - 1.004) * w.x + vec3(sy.x * 2.0 - 1.004, 0.0, sy.y * 2.0 - 1.004) * w.y + vec3(sz.x * 2.0 - 1.004, sz.y * 2.0 - 1.004, 0.0) * w.z;
              float macro = texture(uAlbedo, vec3(vTile.xz * 0.05 + vTile.y * 0.03, 2.0)).a;
              rc.rgb *= 0.65 + macro * 0.75;
              ground = mix(ground, rc, rockMask);
              detailTilt = mix(detailTilt, rockTilt * 1.7, rockMask);
              groundRough = mix(groundRough, 0.88, rockMask);
              groundMetal *= 1.0 - rockMask;
              groundCavity = mix(groundCavity, sx.z * w.x + sy.z * w.y + sz.z * w.z, rockMask);
            }
            // Large-scale variation breaks up open ground
            float far = texture(uAlbedo, vec3(p * 0.021 + 0.3, 0.0)).a;
            float farther = texture(uAlbedo, vec3(p.yx * 0.009 + 0.7, 0.0)).a;
            ground.rgb *= 0.62 + far * 0.5 + farther * 0.42;
            ground.rgb *= mix(vec3(1.07, 1.0, 0.9), vec3(0.93, 1.0, 1.06), smoothstep(0.3, 0.65, farther));
            // Shoreline: wet and dark
            float wet = smoothstep(0.12, -0.35, vTile.y);
            ground.rgb *= 1.0 - wet * 0.55;
            groundRough = mix(groundRough, 0.35, wet * 0.8);
          }
          creepAmount = 0.0;
          float wetness = 0.0;
          vec3 veinGlow = vec3(0.0);
          if (raw > 0.004) {
            // Which way the rim lies
            vec2 at = p / uMapSize; float e = 0.5 / uMapSize;
            vec2 toward = raw < 0.97 ? vec2(texture2D(uCreep, at + vec2(e, 0.0)).r - raw, texture2D(uCreep, at + vec2(0.0, e)).r - raw) * 2.0 : vec2(0.0);
            // The same tissue at two sizes and turned against each other, so that it never repeats
            vec2 pa = mat2(0.83, 0.56, -0.56, 0.83) * p * 0.21;
            vec2 pb = mat2(0.36, -0.93, 0.93, 0.36) * p * 0.073 + 0.37;
            vec4 fine = decodeAlbedo(texture(uAlbedo, vec3(pa, 3.0)));
            vec4 large = decodeAlbedo(texture(uAlbedo, vec3(pb, 3.0)));
            vec4 fineS = texture(uSlope, vec3(pa, 3.0)); vec4 largeS = texture(uSlope, vec3(pb, 3.0));
            // Slopes turn back with the pattern
            vec2 fineT = (fineS.xy * 2.0 - 1.004) * mat2(0.83, 0.56, -0.56, 0.83);
            vec2 largeT = (largeS.xy * 2.0 - 1.004) * mat2(0.36, -0.93, 0.93, 0.36);
            vec2 q = p + (largeT + fineT * 0.4) * 0.22;
            vec4 vein = texture2D(uVeins, q / uMapSize);
            float d = 0.13;
            vec2 veinT = vec2(texture2D(uVeins, (q + vec2(d, 0.0)) / uMapSize).r - vein.r, texture2D(uVeins, (q + vec2(0.0, d)) / uMapSize).r - vein.r) * 1.4;
            // Lobes of the rim follow the large folds; veins push ahead of it as feelers
            float ragged = (large.a - 0.44) * 1.5 + (fine.a - 0.44) * 0.5;
            float reach = raw + ragged * smoothstep(0.0, 0.4, raw) * (1.0 - raw * 0.5);
            float flesh = smoothstep(0.455, 0.5, reach);
            float feeler = smoothstep(0.08, 0.14, vein.r - max(0.0, 0.4 - max(raw, reach)) * 0.42);
            creepAmount = max(flesh, feeler);
            // Thickness: a round, swollen rim that flattens out inward
            float inside = clamp((reach - 0.455) / 0.3, 0.0, 1.0);
            float swell = (1.0 - inside) * (1.0 - inside) * flesh;
            vec2 rimT = (toward + largeT * 0.32 + fineT * 0.1) * swell * 4.6;
            // The heart of the hive beats outward along the veins
            float beat = max(0.0, sin(uTime * 0.8 - vein.g * 13.0));
            beat *= beat;
            float ridge = smoothstep(0.04, 0.5, vein.r);
            float foot = smoothstep(0.0, 0.07, vein.r) * (1.0 - smoothstep(0.07, 0.3, vein.r));
            vec3 tissue = (fine.rgb * (0.5 + large.a) + large.rgb * 0.35) * 0.72;
            float mood = texture(uAlbedo, vec3(pb * 0.31 + 0.2, 3.0)).a;
            tissue *= mix(vec3(0.8, 0.8, 0.92), vec3(1.2, 1.02, 0.94), smoothstep(0.3, 0.6, mood));
            tissue = mix(tissue, vec3(0.046, 0.025, 0.034) * (0.6 + fine.a), ridge * 0.8);
            tissue *= 1.0 - foot * 0.35;
            // Thin at the rim, where light comes through
            tissue = mix(tissue, vec3(0.095, 0.036, 0.044) * (0.5 + fine.a), swell * 0.7);
            tissue *= 1.0 + 0.05 * sin(uTime * 0.7 + large.a * 9.0);
            // Darker, greyer and bluer than anything that lives on it, whatever the colour of the sun
            tissue = mix(vec3(dot(tissue, vec3(0.3, 0.5, 0.2))), tissue, 0.6) * uCreepTint;
            // Slime gathers in the hollows and smooths them over
            float film = smoothstep(0.5, 0.38, large.a * 0.65 + fine.a * 0.35 + (mood - 0.45) * 0.5) * (1.0 - ridge);
            wetness = film;
            vec2 tissueT = (fineT * 1.7 + largeT * 0.9) * (1.0 - film * 0.65) + veinT * 0.9 + rimT;
            // Shade and damp on the ground in front of it
            ground.rgb *= 1.0 - 0.6 * smoothstep(0.2, 0.46, reach) * (1.0 - creepAmount) - 0.35 * feeler * (1.0 - flesh);
            ground.rgb = mix(ground.rgb, tissue, creepAmount);
            detailTilt = mix(detailTilt, vec3(tissueT.x, 0.0, tissueT.y), creepAmount);
            groundRough = mix(mix(groundRough, 0.6, smoothstep(0.2, 0.46, reach) * 0.5), mix(0.64, 0.2, film) - swell * 0.2, creepAmount);
            groundMetal *= 1.0 - creepAmount;
            groundCavity = mix(groundCavity, fineS.z * mix(1.0, largeS.z, 0.6), creepAmount);
            veinGlow = vec3(0.03, 0.008, 0.024) * ridge * beat * creepAmount;
          }
          groundNormal = normalize(geo - detailTilt * 0.95);
          if (creepAmount > 0.0) {
            // Slime catches the sky, wherever the sun stands: a glint for the view from above
            vec3 toEye = normalize(cameraPosition - vTile);
            float glint = pow(max(0.0, dot(groundNormal, normalize(toEye + vec3(-0.35, 0.8, -0.75)))), 70.0);
            veinGlow += vec3(0.13, 0.115, 0.135) * glint * (0.12 + wetness) * creepAmount * control.a;
          }
          diffuseColor.rgb = ground.rgb * mix(0.55, 1.0, groundCavity) * control.a;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = groundMetal;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= control.a * groundCavity; reflectedLight.indirectSpecular *= control.a * groundCavity * mix(0.35, 1.0, creepAmount * 0.7 + groundMetal);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = veinGlow;')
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
            float plates = texture(uAlbedo, vec3(flow, 2.0)).a;
            float fine = texture(uAlbedo, vec3(flow * 2.7 - uTime * 0.01, 2.0)).a;
            crust = smoothstep(0.38, 0.62, plates * 0.7 + fine * 0.4);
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

  /** Ease the creep texture toward the simulation's creep tiles. */
  updateCreep(world: World, dt: number): void {
    this.veins.update(world, dt);
    const rate = 1 - Math.exp(-dt * 1.4);
    let moving = false;
    for (let i = 0; i < this.creepLevel.length; i++) {
      const target = this.map.creepMap[i] ? 1 : 0;
      const delta = target - this.creepLevel[i];
      if (delta === 0) continue;
      moving = true;
      this.creepLevel[i] = Math.abs(delta) < 0.01 ? target : this.creepLevel[i] + delta * rate;
    }
    if (moving || this.creepMoving) this.writeCreep();
    this.creepMoving = moving;
  }

  /** Skip the growth animation, for creep that exists when the match starts. */
  settleCreep(): void {
    for (let i = 0; i < this.creepLevel.length; i++) {
      this.creepLevel[i] = this.map.creepMap[i] ? 1 : 0;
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
