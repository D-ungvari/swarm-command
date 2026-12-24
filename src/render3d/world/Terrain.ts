import {
  BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RedFormat, RGBAFormat,
  UnsignedByteType, type WebGLRenderer,
} from 'three';
import { MAP_COLS, MAP_ROWS } from '../../constants';
import type { MapData } from '../../map/MapData';
import { valueNoise } from '../../map/layouts';
import type { SharedUniforms } from '../UnitMaterial';
import { FOG_GLSL } from './fogOfWar';
import { FIELD_RESOLUTION, TERRAIN_MARGIN, TerrainField, WATER_LEVEL } from './TerrainField';
import { bakeTerrainTextures, type TerrainTextureSet } from './TerrainTextures';
import type { ThemeLook } from './themes';

const CHUNK_TILES = 16;
const CONTROL_PER_TILE = 2;

/** Ground, cliffs, liquid and creep. */
export class Terrain {
  readonly group = new Group();
  readonly field: TerrainField;
  private readonly textures: TerrainTextureSet;
  private readonly control: DataTexture;
  private readonly creepTexture: DataTexture;
  private readonly creepLevel = new Float32Array(MAP_COLS * MAP_ROWS);
  private readonly creepData = new Uint8Array(MAP_COLS * MAP_ROWS);
  private readonly material: MeshStandardMaterial;
  private readonly liquidMaterial: MeshStandardMaterial;
  private creepMoving = true;

  constructor(renderer: WebGLRenderer, private readonly map: MapData, theme: ThemeLook, uniforms: SharedUniforms, textureSize: number) {
    this.field = new TerrainField(map);
    this.textures = bakeTerrainTextures(renderer, theme, textureSize);
    this.control = this.createControl(theme);
    this.creepTexture = new DataTexture(this.creepData, MAP_COLS, MAP_ROWS, RedFormat, UnsignedByteType);
    this.creepTexture.minFilter = this.creepTexture.magFilter = LinearFilter;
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
          const a = (k * Math.PI) / 4;
          above += Math.max(0, field.heightAt(x + Math.cos(a) * 0.8, y + Math.sin(a) * 0.8) - h) * 0.7
            + Math.max(0, field.heightAt(x + Math.cos(a) * 1.9, y + Math.sin(a) * 1.9) - h) * 0.3;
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
          vec4 soilC, soilS, coverC, coverS;
          flatLayer(p, 0.0, 0.19, soilC, soilS);
          flatLayer(p, 1.0, ${plated ? '0.125' : '0.22'}, coverC, coverS);
          // Height-aware blend keeps edges crisp instead of a soft airbrush
          float want = control.r;
          float mask = smoothstep(-0.12, 0.12, want + (coverC.a - soilC.a) * 0.35 - 0.5);
          vec4 ground = mix(soilC, coverC, mask);
          vec4 slope = mix(soilS, coverS, mask);
          groundRough = mix(0.93, ${plated ? '0.5' : '0.86'}, mask);
          groundMetal = mask * ${plated ? '0.55' : '0.0'};
          // Tilt from the detail map
          vec3 detailTilt = vec3(slope.x, 0.0, slope.y);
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
          // Creep grows over everything, with a raised lip
          float creepRaw = texture2D(uCreep, (p + 0.0) / uMapSize).r;
          creepAmount = 0.0;
          if (creepRaw > 0.004 && p.x > 0.0 && p.y > 0.0 && p.x < uMapSize && p.y < uMapSize) {
            vec4 cc, cs;
            flatLayer(p, 3.0, 0.24, cc, cs);
            float reach = creepRaw + (cc.a - 0.5) * 0.55 + (texture(uAlbedo, vec3(p * 0.07, 3.0)).a - 0.45) * 0.4;
            creepAmount = smoothstep(0.42, 0.56, reach);
            float lip = smoothstep(0.36, 0.5, reach) * (1.0 - smoothstep(0.5, 0.78, reach));
            float pulse = 0.85 + 0.15 * sin(uTime * 1.3 + (p.x + p.y) * 0.8);
            ground.rgb = mix(ground.rgb * (1.0 - 0.45 * smoothstep(0.24, 0.44, reach)), cc.rgb * (0.95 + lip * 0.5) * pulse, creepAmount);
            detailTilt = mix(detailTilt, vec3(cs.x, 0.0, cs.y) * 1.5, creepAmount);
            groundRough = mix(groundRough, 0.42 + (1.0 - cs.a) * 0.3, creepAmount);
            groundMetal *= 1.0 - creepAmount;
            groundCavity = mix(groundCavity, cs.z, creepAmount);
          }
          groundNormal = normalize(geo - detailTilt * 0.95);
          diffuseColor.rgb = ground.rgb * mix(0.55, 1.0, groundCavity) * control.a;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = groundRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = groundMetal;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(groundNormal, 0.0)).xyz);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= control.a * groundCavity; reflectedLight.indirectSpecular *= control.a * groundCavity * mix(0.35, 1.0, creepAmount * 0.3 + groundMetal);')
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
  updateCreep(dt: number): void {
    const rate = 1 - Math.exp(-dt * 1.4);
    let moving = false;
    for (let i = 0; i < this.creepLevel.length; i++) {
      const target = this.map.creepMap[i] ? 1 : 0;
      const delta = target - this.creepLevel[i];
      if (delta === 0) continue;
      moving = true;
      this.creepLevel[i] = Math.abs(delta) < 0.01 ? target : this.creepLevel[i] + delta * rate;
      this.creepData[i] = this.creepLevel[i] * 255;
    }
    if (moving || this.creepMoving) this.creepTexture.needsUpdate = true;
    this.creepMoving = moving;
  }

  /** Skip the growth animation, for creep that exists when the match starts. */
  settleCreep(): void {
    for (let i = 0; i < this.creepLevel.length; i++) {
      this.creepLevel[i] = this.map.creepMap[i] ? 1 : 0;
      this.creepData[i] = this.creepLevel[i] * 255;
    }
    this.creepTexture.needsUpdate = true;
  }

  dispose(): void {
    this.textures.dispose();
    this.control.dispose();
    this.creepTexture.dispose();
    this.material.dispose();
    this.liquidMaterial.dispose();
    this.group.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
  }
}
