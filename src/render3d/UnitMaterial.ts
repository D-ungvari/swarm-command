import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshDepthMaterial, MeshStandardMaterial, RepeatWrapping,
  RGBADepthPacking, RGBAFormat, UnsignedByteType, type IUniform, type WebGLProgramParametersWithUniforms,
} from 'three';
import { noise3 } from './kit/sdf';
import { FOG_GLSL } from './world/fogOfWar';

/** Uniforms shared by every material that draws models or terrain. */
export interface SharedUniforms {
  uBones: IUniform<DataTexture | null>;
  uDetail: IUniform<DataTexture>;
  /** Slopes of the detail heights: RG = metal and stone, BA = flesh and chitin. */
  uDetailSlope: IUniform<DataTexture>;
  uTime: IUniform<number>;
  uFog: IUniform<DataTexture | null>;
  uMapSize: IUniform<number>;
}

const DETAIL_SIZE = 256;

/** Tiling micro-detail: R = broad wear, G = fine scratches, B = cells (pores, scales), A = panel lines. */
export function createDetailTextures(): { detail: DataTexture; slope: DataTexture } {
  const size = DETAIL_SIZE;
  const data = new Uint8Array(size * size * 4);
  const cells: Array<[number, number]> = [];
  const grid = 16;
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      cells.push([(i + 0.5 + noise3(i * 7.1, j * 3.7, 1.5) * 0.42) / grid, (j + 0.5 + noise3(i * 2.9, j * 5.3, 9.5) * 0.42) / grid]);
    }
  }
  // Noise on a torus so the texture tiles without seams
  const torus = (u: number, v: number, f: number, seed: number): number => {
    const a = u * Math.PI * 2;
    const b = v * Math.PI * 2;
    return noise3((2 + Math.cos(a)) * Math.cos(b) * f + seed, (2 + Math.cos(a)) * Math.sin(b) * f, Math.sin(a) * f);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const wear = torus(u, v, 1.4, 3) * 0.55 + torus(u, v, 3.7, 17) * 0.3 + torus(u, v, 9, 31) * 0.15;
      const scratch = Math.abs(noise3(u * 256, v * 10 + noise3(u * 9, v * 9, 4), 2.5));
      let f1 = 9;
      let f2 = 9;
      const gi = Math.floor(u * grid);
      const gj = Math.floor(v * grid);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const c = cells[((gj + dj + grid) % grid) * grid + ((gi + di + grid) % grid)];
          let dx = Math.abs(c[0] - u);
          let dy = Math.abs(c[1] - v);
          dx = Math.min(dx, 1 - dx);
          dy = Math.min(dy, 1 - dy);
          const d = Math.hypot(dx, dy) * grid;
          if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
        }
      }
      const cell = Math.min(1, (f2 - f1) * 1.6);
      // Staggered plating
      const row = Math.floor(v * 4);
      const pu = (u * 3 + (row % 2) * 0.5) % 1;
      const pv = (v * 4) % 1;
      const line = Math.min(pu, 1 - pu) * (size / 3) < 1.2 || Math.min(pv, 1 - pv) * (size / 4) < 1.2 ? 0 : 1;
      const i = (y * size + x) * 4;
      data[i] = Math.max(0, Math.min(255, 128 + wear * 150));
      data[i + 1] = Math.max(0, Math.min(255, scratch * 255));
      data[i + 2] = cell * 255;
      data[i + 3] = line * 255;
    }
  }
  return { detail: tiling(data), slope: tiling(slopes(data)) };
}

function tiling(data: Uint8Array<ArrayBuffer>): DataTexture {
  const texture = new DataTexture(data, DETAIL_SIZE, DETAIL_SIZE, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function slopes(source: Uint8Array): Uint8Array<ArrayBuffer> {
  const size = DETAIL_SIZE;
  const out = new Uint8Array(size * size * 4);
  const at = (x: number, y: number, c: number): number => source[(((y + size) % size) * size + ((x + size) % size)) * 4 + c] / 255;
  const hard = (x: number, y: number): number => at(x, y, 3) * 0.6 + at(x, y, 0) * 0.5;
  const soft = (x: number, y: number): number => Math.sqrt(at(x, y, 2)) * 0.9 + at(x, y, 0) * 1.4;
  const pack = (v: number): number => Math.max(0, Math.min(255, 128 + v * 127));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      out[i] = pack(hard(x + 1, y) - hard(x - 1, y));
      out[i + 1] = pack(hard(x, y + 1) - hard(x, y - 1));
      out[i + 2] = pack((soft(x + 1, y) - soft(x - 1, y)) * 2);
      out[i + 3] = pack((soft(x, y + 1) - soft(x, y - 1)) * 2);
    }
  }
  return out;
}

const VERTEX_HEADER = /* glsl */`
attribute vec3 aColor;
attribute vec4 aMat;
attribute vec3 aBone;
attribute vec3 aExtra;
attribute float iBase;
attribute vec4 iTeam;
attribute vec4 iFx;
uniform highp sampler2D uBones;
varying vec3 vPaint;
varying vec4 vMat;
varying vec3 vExtra;
varying vec4 vTeam;
varying vec4 vFx;
varying vec3 vRest;
varying vec3 vRestN;
varying vec3 vWorld;
varying mat3 vToView;
mat4 boneMatrix(float bone) {
  int i = int(bone + 0.5) * 3;
  int w = textureSize(uBones, 0).x;
  ivec2 t = ivec2(i % w, i / w);
  vec4 a = texelFetch(uBones, t, 0);
  vec4 b = texelFetch(uBones, t + ivec2(1, 0), 0);
  vec4 c = texelFetch(uBones, t + ivec2(2, 0), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
}
mat4 skinned() {
  mat4 m = boneMatrix(iBase + aBone.x);
  if (aBone.z > 0.001) m = m * (1.0 - aBone.z) + boneMatrix(iBase + aBone.y) * aBone.z;
  return m;
}
`;

const VERTEX_VARYINGS = /* glsl */`
vPaint = aColor; vMat = aMat; vExtra = aExtra; vTeam = iTeam; vFx = iFx;
vRest = position; vRestN = normal;
`;

/** Clip for construction and burrowing, dither for cloak and death. Shared by colour and depth passes. */
const FRAGMENT_CLIP = /* glsl */`
if (vWorld.y > vFx.x) discard;
float ditherThreshold = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (vFx.y > 0.0 && ditherThreshold < vFx.y) discard;
`;

const FRAGMENT_HEADER = /* glsl */`
${FOG_GLSL}
uniform sampler2D uDetail;
uniform float uTime;
varying vec3 vPaint;
varying vec4 vMat;
varying vec3 vExtra;
varying vec4 vTeam;
varying vec4 vFx;
varying vec3 vRest;
varying vec3 vRestN;
varying vec3 vWorld;
varying mat3 vToView;
uniform sampler2D uDetailSlope;
vec4 detailSample;
vec4 triplanarDetail(float scale) {
  vec3 w = abs(vRestN);
  w = w * w * w;
  w /= (w.x + w.y + w.z + 1e-5);
  vec3 p = vRest * scale;
  return texture2D(uDetail, p.zy) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z;
}
// Surface slope in rest space
vec3 triplanarSlope(float scale, bool soft) {
  vec3 w = abs(vRestN);
  w = w * w * w;
  w /= (w.x + w.y + w.z + 1e-5);
  vec3 p = vRest * scale;
  vec4 sx = texture2D(uDetailSlope, p.zy) * 2.0 - 1.004;
  vec4 sy = texture2D(uDetailSlope, p.xz) * 2.0 - 1.004;
  vec4 sz = texture2D(uDetailSlope, p.xy) * 2.0 - 1.004;
  vec2 a = soft ? sx.zw : sx.xy;
  vec2 b = soft ? sy.zw : sy.xy;
  vec2 c = soft ? sz.zw : sz.xy;
  return vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
}
`;

function patchVertex(shader: WebGLProgramParametersWithUniforms, depthOnly: boolean): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
    .replace('#include <begin_vertex>', `
      mat4 bone_ = skinned();
      vec3 transformed = (bone_ * vec4(position, 1.0)).xyz;
      vWorld = transformed;
      ${VERTEX_VARYINGS}`);
  if (!depthOnly) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'mat3 toWorld_ = mat3(skinned()); vToView = mat3(viewMatrix) * toWorld_; vec3 objectNormal = normalize(toWorld_ * normal);');
  }
}

/** One material draws every unit, building and prop; per-vertex attributes carry the surface. */
export function createUnitMaterial(uniforms: SharedUniforms, options: { fogOfWar?: boolean } = {}): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    patchVertex(shader, false);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
      .replace('#include <color_fragment>', /* glsl */`
        ${FRAGMENT_CLIP}
        int detailKind = int(vExtra.x + 0.5);
        vec3 paint = vPaint;
        float teamLuma = dot(paint, vec3(0.3, 0.59, 0.11));
        paint = mix(paint, vTeam.rgb * (0.3 + teamLuma * 1.25) + paint * 0.12, vMat.w);
        float roughAdd = 0.0;
        float detailScale = detailKind == 1 ? 1.7 : detailKind == 2 ? 1.5 : detailKind == 3 ? 1.0 : 0.8;
        float metalMul = 1.0;
        detailSample = vec4(0.5, 0.5, 0.5, 1.0);
        if (detailKind == 1) {
          detailSample = triplanarDetail(detailScale);
          float wear = smoothstep(0.62, 0.78, detailSample.r);
          paint *= mix(0.62, 1.0, detailSample.a) * (0.82 + detailSample.r * 0.36);
          paint = mix(paint, vec3(0.34, 0.33, 0.32), wear * 0.35);
          roughAdd = (detailSample.g - 0.35) * 0.22 + wear * 0.12;
          // Paint worn to bare metal along chamfered edges
          float chip = vExtra.z * smoothstep(0.38, 0.6, detailSample.r + detailSample.g * 0.12);
          paint = mix(paint * (1.0 + vExtra.z * 0.45), vec3(0.62, 0.63, 0.65), chip * 0.6);
        } else if (detailKind == 2) {
          detailSample = triplanarDetail(detailScale);
          paint *= 0.7 + detailSample.b * 0.35 + (detailSample.r - 0.5) * 0.5;
          paint.r *= 1.0 + (1.0 - detailSample.b) * 0.18;
          roughAdd = (0.5 - detailSample.b) * 0.25;
        } else if (detailKind == 3) {
          detailSample = triplanarDetail(detailScale);
          paint *= 0.72 + detailSample.r * 0.5;
          paint *= mix(0.7, 1.05, detailSample.b);
          roughAdd = (detailSample.g - 0.4) * 0.2;
        } else if (detailKind == 4) {
          detailSample = triplanarDetail(detailScale);
          paint *= 0.65 + detailSample.r * 0.55 + (detailSample.g - 0.4) * 0.12;
        }
        float occlusion = vExtra.y;
        paint *= mix(0.12, 1.0, occlusion);
        diffuseColor.rgb = vFx.w > 1.5 ? vec3(0.0) : paint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.y + roughAdd, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(vMat.x * metalMul, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        if (detailKind > 0) {
          float strength = detailKind == 1 ? 0.75 : detailKind == 2 ? 0.8 : detailKind == 3 ? 0.7 : 1.0;
          vec3 slope = triplanarSlope(detailScale, detailKind != 1);
          normal = normalize(normal - vToView * slope * strength);
        }`)
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.indirectDiffuse *= vExtra.y;
        reflectedLight.indirectSpecular *= vExtra.y * vExtra.y;`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        totalEmissiveRadiance = vPaint * vMat.z;
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float rim = pow(1.0 - facing, 3.0);
        totalEmissiveRadiance += vTeam.rgb * rim * 0.16;
        // Hit flash and stim / cloak shimmer
        totalEmissiveRadiance += vec3(1.0, 0.7, 0.45) * vFx.z * (0.08 + rim * 0.5);
        totalEmissiveRadiance += vec3(0.25, 0.7, 1.0) * (vFx.w > 1.5 ? 0.0 : vFx.w) * (rim * 2.2 + 0.12 + 0.1 * sin(vWorld.y * 18.0 + uTime * 6.0));
        // A structure that is only planned: one colour, bright along its contours
        if (vFx.w > 1.5) {
          vec3 planColor = vFx.w > 2.5 ? vec3(1.0, 0.1, 0.05) : vec3(0.08, 1.0, 0.2);
          totalEmissiveRadiance = planColor * (0.16 + teamLuma * 0.35 + pow(1.0 - facing, 2.0) * 1.3 + 0.05 * sin(vWorld.y * 14.0 - uTime * 3.0));
        }
        // Hot edge where construction is being printed
        float edge = vFx.x - vWorld.y;
        if (vFx.x < 90.0) totalEmissiveRadiance += vTeam.rgb * smoothstep(0.12, 0.0, edge) * 2.5;`);
    if (options.fogOfWar) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <opaque_fragment>', 'outgoingLight *= fogOfWar(vWorld.xz);\n#include <opaque_fragment>');
    }
  };
  material.customProgramCacheKey = () => (options.fogOfWar ? 'swarm-unit-fog' : 'swarm-unit');
  return material;
}

export function createUnitDepthMaterial(uniforms: SharedUniforms): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    patchVertex(shader, true);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFx;\nvarying vec3 vWorld;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (vFx.w > 1.5) discard; // plans cast no shadow\n${FRAGMENT_CLIP}`);
  };
  material.customProgramCacheKey = () => 'swarm-unit-depth';
  return material;
}
