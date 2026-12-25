import {
  MeshDepthMaterial, MeshStandardMaterial, NoBlending, NormalBlending, RGBADepthPacking,
  type Data3DTexture, type DataTexture, type IUniform, type Vector3, type WebGLProgramParametersWithUniforms,
} from 'three';
import { FACE_RANGE, GLOW_RANGE } from './kit/model';
import { occlusionAtlas } from './OcclusionAtlas';
import { SURFACE_GLSL, SURFACE_LIGHT_GLSL } from './unitShading';
import { unitTextures } from './UnitTextures';
import { FOG_GLSL } from './world/fogOfWar';

/** Uniforms shared by every material that draws models or terrain. */
export interface SharedUniforms {
  uBones: IUniform<DataTexture | null>;
  uHard: IUniform<DataTexture>;
  uSoft: IUniform<DataTexture>;
  /** Occlusion volumes of all models, and the size of one cell in it. */
  uVolume: IUniform<Data3DTexture>;
  uVolumeTexel: IUniform<Vector3>;
  uTime: IUniform<number>;
  uFog: IUniform<DataTexture | null>;
  uMapSize: IUniform<number>;
}

export function createSharedUniforms(fog: DataTexture | null = null, mapSize = 128): SharedUniforms {
  const textures = unitTextures();
  return {
    uBones: { value: null }, uHard: { value: textures.hard }, uSoft: { value: textures.soft },
    uVolume: occlusionAtlas.texture, uVolumeTexel: occlusionAtlas.texel,
    uTime: { value: 0 }, uFog: { value: fog }, uMapSize: { value: mapSize },
  };
}

/** How much work the unit shader does per pixel. */
export const enum Shading {
  /** Baked light per vertex, one layer of texture, no relief. */
  Light = 0,
  /** Volume occlusion and one layer of texture with relief. */
  Medium = 1,
  /** Adds the broad second layer, streaks, seams, bolts and translucency. */
  Full = 2,
}

const VERTEX_HEADER = /* glsl */`
attribute vec4 aColor;
attribute vec4 aMat;
attribute vec4 aBone;
attribute vec4 aShape;
attribute vec4 aFace;
attribute float iBase;
attribute vec4 iTeam;
attribute vec4 iFx;
attribute vec4 iHit;
attribute vec4 iVolume;
uniform highp sampler2D uBones;
uniform vec3 uVolumeTexel;
varying vec4 vPaint;
varying vec4 vMat;
varying vec4 vShape;
varying vec4 vFace;
varying vec4 vRest;
varying vec4 vRestN;
varying vec3 vVolume;
varying vec3 vToViewX;
varying vec3 vToViewY;
flat varying vec4 vTeam;
flat varying vec4 vFx;
flat varying vec3 vStyle;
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
  float second = aBone.z / 255.0;
  if (second > 0.001) m = m * (1.0 - second) + boneMatrix(iBase + aBone.y) * second;
  return m;
}
`;

const VERTEX_VARYINGS = /* glsl */`
vPaint = vec4(mix(aColor.rgb / 12.92, pow((aColor.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, aColor.rgb)), aColor.a);
float kind_ = mod(aMat.w, 16.0);
// Organic kinds blend into each other: membrane -1, flesh 0, chitin 1, bone 2
float organic_ = kind_ > 10.5 ? 2.0 : kind_ > 9.5 ? -1.0 : kind_ > 2.5 && kind_ < 3.5 ? 1.0 : 0.0;
vMat = vec4(aMat.xy / 255.0, aMat.z * aMat.z * ${(GLOW_RANGE / 65025).toExponential()}, organic_);
vShape = aShape;
vFace = vec4(aFace.xy, aFace.zw * abs(aFace.zw) * ${FACE_RANGE.toFixed(1)});
vTeam = iTeam; vFx = iFx;
vRest = vec4(position, iVolume.w);
vRestN = vec4(normal, 0.0);
// The flash of a hit glows around the point where it landed
if (iFx.z > 0.0) { vec3 fromHit_ = (transformed - iHit.xyz) / iHit.w; vRestN.w = iFx.z * exp(-dot(fromHit_, fromHit_) * 1.4); }
vVolume = (position * abs(iVolume.w) + iVolume.xyz) * uVolumeTexel;
vStyle = vec3(kind_, floor(aMat.w / 16.0), aBone.w / 256.0);
`;

/** Clip for construction and burrowing, dither for cloak and death. Shared by colour and depth passes. */
const FRAGMENT_CLIP = /* glsl */`
if (vWorld.y > vFx.x) discard;
float ditherThreshold = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (vFx.y > 0.0 && ditherThreshold < vFx.y) discard;
`;

/** Light goes through glass: its shadow is thin. A mere stir in the air has none. */
const GLASS_SHADOW = /* glsl */`
if (vFx.y < 0.0 && (vFx.y < -1.5 || ditherThreshold < -vFx.y * 0.6)) discard;
`;

const FRAGMENT_HEADER = /* glsl */`
${FOG_GLSL}
uniform sampler2D uHard;
uniform sampler2D uSoft;
uniform highp sampler3D uVolume;
uniform vec3 uVolumeTexel;
uniform float uTime;
uniform float uPass;
varying vec4 vPaint;
varying vec4 vMat;
varying vec4 vShape;
varying vec4 vFace;
varying vec4 vRest;
varying vec4 vRestN;
varying vec3 vVolume;
varying vec3 vToViewX;
varying vec3 vToViewY;
flat varying vec4 vTeam;
flat varying vec4 vFx;
flat varying vec3 vStyle;
`;

/** Cloaked bodies: clear in the middle, bright along the contour, and a slow gleam that wanders over them. Undetected ones are a faint swell of light. */
const GLASS_LOOK = /* glsl */`
if (vFx.y < 0.0) {
  float veil = -vFx.y;
  float contour = pow(1.0 - facing, 1.7);
  float wave = 0.5 + 0.5 * sin(dot(vWorld, vec3(2.3, 3.1, 1.7)) - uTime * 1.9);
  float gleam = wave * wave * wave * wave;
  if (veil < 1.5) {
    vec3 glass = outgoingLight * 0.7 + vec3(0.2, 0.5, 0.78) * (0.05 + contour * 0.75 + gleam * 0.11);
    outgoingLight = mix(outgoingLight, glass, veil);
    diffuseColor.a = mix(1.0, min(1.0, 0.4 + contour * 0.55 + gleam * 0.08), veil);
  } else {
    float stir = 0.5 + 0.5 * sin(vWorld.x * 13.0 + sin(vWorld.z * 9.0 + uTime * 4.0) * 1.6 - uTime * 5.0);
    outgoingLight = vec3(0.32, 0.42, 0.5) * (0.35 + stir * 0.65);
    diffuseColor.a = (veil - 2.0) * (0.05 + contour * 0.24) * (0.4 + stir * 0.6);
  }
}
`;

/** `clipY` of a flyer: this and the height over which it catches the full light. */
export const FLYER_LAYER = 2000;
/** Flyers lie over each other in heaps: whatever is lower is a little darker, and every contour turns dark, so that each stands out from the next. */
const FLYER_LOOK = /* glsl */`
if (vFx.x > ${FLYER_LAYER - 500}.0) {
  float layer = clamp((vWorld.y - vFx.x + ${FLYER_LAYER}.0) * 0.6 + 1.0, 0.0, 1.0);
  outgoingLight *= mix(0.74, 1.06, layer) * (1.0 - 0.6 * smoothstep(0.55, 0.12, facing));
}
`;

/** What a material is for: solid bodies, or the two steps in which glass is drawn. */
export const enum Pass { Solid = 0, GlassDepth = 1, Glass = 2 }

/** One material draws every unit, building and prop; per-vertex attributes carry the surface. */
export function createUnitMaterial(uniforms: SharedUniforms, options: { fogOfWar?: boolean; shading?: Shading; pass?: Pass } = {}): MeshStandardMaterial {
  const shading = options.shading ?? Shading.Full;
  const pass = options.pass ?? Pass.Solid;
  const material = new MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1 });
  // A solid that does not blend, instead of the default, makes three.js use one and the same program for all passes: nothing to compile
  // when the first Ghost vanishes
  material.blending = pass === Pass.Glass ? NormalBlending : NoBlending;
  material.transparent = pass !== Pass.Solid;
  material.colorWrite = pass !== Pass.GlassDepth;
  material.depthWrite = pass !== Pass.Glass;
  material.defines = { ...material.defines, SHADING: shading };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uPass: { value: pass } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        mat4 bone_ = skinned();
        mat3 toWorld_ = mat3(bone_);
        mat3 toView_ = mat3(viewMatrix) * toWorld_;
        vToViewX = toView_[0]; vToViewY = toView_[1];
        vec3 objectNormal = normalize(toWorld_ * normal);`)
      .replace('#include <begin_vertex>', `vec3 transformed = (bone_ * vec4(position, 1.0)).xyz;\n${VERTEX_VARYINGS}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}\n${SURFACE_GLSL}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${SURFACE_LIGHT_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */`
        // World position without a varying of its own
        vec3 vWorld = cameraPosition - vViewPosition * mat3(viewMatrix);
        ${FRAGMENT_CLIP}
        // A stir in the air hides nothing behind it
        if (uPass == 1.0 && vFx.y < -1.5) discard;
        readSurface();
        // The dead lose their colours with their light, so that no body passes for one of the living; an EMP only puts the lights out
        float dead = vFx.w > -1.0 ? 0.0 : min(1.0, -1.0 - vFx.w);
        float dim = vFx.w > -1.0 ? min(vFx.w, 0.0) : -0.74 * dead;
        vec3 paint = mix(surface.paint, vec3(1.0, 0.92, 0.84) * dot(surface.paint, vec3(0.3, 0.59, 0.11)), dead * 0.82);
        diffuseColor.rgb = vFx.w > 1.5 ? vec3(0.0) : paint * (1.0 + dim);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(surface.rough, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(surface.metal, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        #if SHADING > 0
          vec3 toViewZ = cross(normalize(vToViewX), normalize(vToViewY)) * length(vToViewX);
          normal = normalize(normal - (vToViewX * surface.slope.x + vToViewY * surface.slope.y + toViewZ * surface.slope.z) / max(1e-4, length(vToViewX)));
        #endif`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\naddModelLight(geometryNormal, geometryViewDir, material, reflectedLight);')
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.directDiffuse *= mix(0.62, 1.0, surface.light);
        reflectedLight.directSpecular *= mix(0.25, 1.0, surface.light);
        reflectedLight.indirectDiffuse *= surface.light;
        reflectedLight.indirectSpecular *= surface.light * surface.light;`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float rim = pow(1.0 - facing, 3.0);
        totalEmissiveRadiance = surfaceGlow(facing) * max(0.0, 1.0 + dim * 1.35);
        totalEmissiveRadiance += vTeam.rgb * rim * 0.1 * surface.light * (1.0 - dead);
        // Hit flash, coloured by the weapon: plain, hot, acid, cold
        if (vRestN.w > 0.003) {
          vec3 hitColor = vTeam.w < 1.0 ? vec3(1.0, 0.8, 0.62) : vTeam.w < 2.0 ? vec3(1.0, 0.45, 0.14) : vTeam.w < 3.0 ? vec3(0.5, 1.0, 0.16) : vec3(0.42, 0.72, 1.0);
          // Lights up in its own paint; only the edge and the very place of the hit take the colour of the weapon
          float hit = vRestN.w;
          totalEmissiveRadiance += (surface.paint * hitColor * 1.5 + hitColor * (rim * 0.75 + hit * hit * 0.3)) * hit * (0.35 + surface.light * 0.65);
        }
        // Stim and cloak shimmer
        totalEmissiveRadiance += vec3(0.25, 0.7, 1.0) * (vFx.w > 1.5 ? 0.0 : max(vFx.w, 0.0)) * (rim * 2.2 + 0.12 + 0.1 * sin(vWorld.y * 18.0 + uTime * 6.0));
        // A structure that is only planned: one colour, bright along its contours
        if (vFx.w > 1.5) {
          float luma = dot(surface.paint, vec3(0.3, 0.59, 0.11));
          vec3 planColor = vFx.w > 2.5 ? vec3(1.0, 0.1, 0.05) : vec3(0.08, 1.0, 0.2);
          totalEmissiveRadiance = planColor * (0.16 + luma * 0.35 + pow(1.0 - facing, 2.0) * 1.3 + 0.05 * sin(vWorld.y * 14.0 - uTime * 3.0));
        }
        // Hot edge where construction is being printed
        float edge = vFx.x - vWorld.y;
        if (vFx.x < 90.0) {
          // Flat tops lie in the edge as a whole; only walls may show it at full strength
          float level = abs(normalize(cross(dFdx(vWorld), dFdy(vWorld))).y);
          totalEmissiveRadiance += vTeam.rgb * smoothstep(0.12, 0.0, edge) * mix(2.2, 0.12, smoothstep(0.35, 0.85, level));
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', `${FLYER_LOOK}\n${GLASS_LOOK}\n${options.fogOfWar ? 'outgoingLight *= fogOfWar(vWorld.xz);' : ''}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `swarm-unit-${shading}${options.fogOfWar ? '-fog' : ''}`;
  return material;
}

export function createUnitDepthMaterial(uniforms: SharedUniforms): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${VERTEX_HEADER.replace(/^(flat )?varying .*$/gm, '').replace(/^uniform vec3 .*$/gm, '')}
        flat varying vec4 vFx;
        varying vec3 vWorld;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = (skinned() * vec4(position, 1.0)).xyz;\nvWorld = transformed; vFx = iFx;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nflat varying vec4 vFx;\nvarying vec3 vWorld;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (vFx.w > 1.5) discard; // plans cast no shadow\n${FRAGMENT_CLIP}\n${GLASS_SHADOW}`);
  };
  material.customProgramCacheKey = () => 'swarm-unit-depth';
  return material;
}
