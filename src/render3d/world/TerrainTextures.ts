import {
  Color, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RepeatWrapping,
  RGBAFormat, Scene, UnsignedByteType, Vector3, WebGLArrayRenderTarget, type WebGLRenderer,
} from 'three';
import type { ThemeLook } from './themes';

/** Layer indices in the terrain texture arrays. */
export const LAYER_COUNT = 4; // soil, cover, rock, creep

const VERTEX = /* glsl */`
in vec3 position; in vec2 uv; out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Tiling noise toolbox: every function wraps with period `p`, so layers repeat without seams. */
const NOISE = /* glsl */`
precision highp float;
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float hash1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 23758.5453); }
float vnoise(vec2 x, float p) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(mod(i, p)), hash1(mod(i + vec2(1, 0), p)), f.x),
             mix(hash1(mod(i + vec2(0, 1), p)), hash1(mod(i + vec2(1, 1), p)), f.x), f.y);
}
float fbm(vec2 uv, float f, int octaves) {
  float a = 0.5, s = 0.0, n = 0.0;
  for (int i = 0; i < octaves; i++) { s += a * vnoise(uv * f + float(i) * 7.0, f); n += a; a *= 0.5; f *= 2.0; }
  return s / n;
}
// x = distance to nearest, y = distance to cell border, z = cell id
vec3 cells(vec2 uv, float f) {
  vec2 x = uv * f, n = floor(x), g = fract(x), mr = vec2(0.0), mg = vec2(0.0);
  float md = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = vec2(i, j); vec2 o = hash2(mod(n + c, f)); vec2 r = c + o - g; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = c; id = hash1(mod(n + c, f) + 3.0); }
  }
  float border = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 c = mg + vec2(i, j); vec2 r = c + hash2(mod(n + c, f)) - g;
    if (dot(mr - r, mr - r) > 1e-5) border = min(border, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(sqrt(md), border, id);
}`;

const LAYERS = /* glsl */`
${NOISE}
uniform int uLayer; uniform int uCoverStyle; uniform int uRockStyle; uniform vec3 uDark; uniform vec3 uLight;
in vec2 vUv; out vec4 outColor;
// rgb = albedo, a = height
vec4 soil(vec2 uv) {
  float broad = fbm(uv, 4.0, 5);
  float grit = fbm(uv + 0.31, 48.0, 3);
  vec3 stones = cells(uv + (vnoise(uv * 24.0, 24.0) - 0.5) * 0.012, 22.0);
  float isStone = step(0.72, stones.z) * smoothstep(0.03, 0.16, stones.y);
  vec3 pebble = cells(uv + 0.17, 64.0);
  float isPebble = step(0.62, pebble.z) * smoothstep(0.05, 0.22, pebble.y);
  float h = broad * 0.45 + grit * 0.16 + isStone * 0.34 * (0.7 + stones.z * 0.3) + isPebble * 0.12;
  vec3 c = mix(uDark, uLight, clamp(broad * 0.9 + grit * 0.45 - 0.2, 0.0, 1.0));
  c = mix(c, mix(uLight, vec3(dot(uLight, vec3(0.33))), 0.55) * (0.75 + stones.z * 0.5), isStone * 0.8);
  c = mix(c, uLight * 0.95, isPebble * 0.35);
  return vec4(c * (0.72 + h * 0.6), h);
}
vec4 cover(vec2 uv) {
  float broad = fbm(uv, 5.0, 4);
  if (uCoverStyle == 0) {
    // Tufts of short blades, each cell leaning its own way, so no direction dominates
    float blades = 0.0;
    float hue = 0.0;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float f = 20.0 + mod(fi, 3.0) * 6.0;
      vec2 x = uv * f + hash2(vec2(fi, 3.0)) * f;
      vec2 n = floor(x), g = fract(x);
      for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
        vec2 c = vec2(a, b); vec2 id = mod(n + c, f) + fi * 31.0;
        vec2 o = hash2(id); float ang = hash1(id + 5.0) * 6.28318;
        vec2 d = g - c - o; vec2 dir = vec2(cos(ang), sin(ang));
        float along = dot(d, dir) / 0.95; float side = dot(d, vec2(-dir.y, dir.x)) + along * along * 0.22;
        float w = 0.11 * (1.0 - along);
        float blade = smoothstep(0.0, 0.12, along) * step(along, 1.0) * smoothstep(w, w * 0.25, abs(side)) * (0.35 + 0.65 * along) * (0.55 + 0.45 * o.x);
        if (blade > blades) { blades = blade; hue = hash1(id + 9.0); }
      }
    }
    float h = blades * 0.55 + broad * 0.45;
    vec3 c = mix(uDark, uLight, clamp(blades * 0.9 + broad * 0.6 - 0.22, 0.0, 1.0));
    c = mix(c, uLight * vec3(1.45, 1.15, 0.75), smoothstep(0.72, 1.0, hue) * blades * 0.7);
    return vec4(c * (0.55 + h * 0.75), h);
  }
  if (uCoverStyle == 1) {
    float warp = fbm(uv, 3.0, 3);
    float ripple = sin((uv.y * 18.0 + warp * 4.0) * 6.28318) * 0.5 + 0.5;
    float grit = fbm(uv, 64.0, 2);
    float h = ripple * 0.17 * smoothstep(0.45, 0.68, fbm(uv + 0.4, 4.0, 3)) + broad * 0.38 + grit * 0.15;
    return vec4(mix(uDark, uLight, clamp(h * 1.15 + grit * 0.2, 0.0, 1.0)), h);
  }
  if (uCoverStyle == 2) {
    // A crust that broke twice: few wide cracks, and between them fine ones that die out in smooth ash
    vec2 w = uv + (vec2(vnoise(uv * 12.0, 12.0), vnoise(uv * 12.0 + 4.0, 12.0)) - 0.5) * 0.05;
    vec3 k = cells(w, 5.0);
    vec3 m = cells(w + 0.37, 13.0);
    float ash = smoothstep(0.42, 0.62, fbm(uv + 0.2, 4.0, 4));
    float wide = smoothstep(0.0, 0.05 + 0.03 * k.z, k.y);
    float fine = mix(smoothstep(0.0, 0.07, m.y), 1.0, 0.45 + 0.55 * ash);
    float grit = fbm(uv, 40.0, 3);
    float h = wide * (0.34 + k.z * 0.16) + fine * 0.2 + grit * 0.18 + broad * 0.12;
    return vec4(mix(uDark, uLight, clamp(0.1 + k.z * 0.3 + m.z * 0.12 + grit * 0.5 + ash * 0.18, 0.0, 1.0)) * (0.4 + wide * 0.42 + fine * 0.24), h);
  }
  if (uCoverStyle == 3) {
    // Deck plating: large staggered panels with seams, bolts and wear
    vec2 p = uv * vec2(4.0, 4.0); p.x += step(1.0, mod(p.y, 2.0)) * 0.5;
    vec2 cell = floor(p), f = fract(p);
    float id = hash1(mod(cell, 4.0) + 9.0);
    if (id > 0.55) { f.y = fract(f.y * 2.0); id = fract(id * 7.0 + floor(fract(p.y) * 2.0) * 0.37); }
    vec2 e = min(f, 1.0 - f);
    float seam = smoothstep(0.012, 0.034, min(e.x, e.y));
    float inset = smoothstep(0.06, 0.075, min(e.x, e.y));
    vec2 q = abs(f - 0.5) - 0.43;
    float bolt = 1.0 - smoothstep(0.008, 0.016, length(q));
    float grip = id > 0.35 && id < 0.6 ? step(0.62, sin((f.x + f.y) * 75.0) * sin((f.x - f.y) * 75.0) + 0.5) * inset : 0.0;
    float wear = fbm(uv, 12.0, 5);
    float scratch = vnoise(vec2(uv.x * 160.0, uv.y * 8.0), 160.0);
    float h = seam * 0.5 + inset * 0.06 + bolt * 0.18 + grip * 0.12 + wear * 0.06;
    vec3 c = mix(uDark, uLight, clamp(0.25 + id * 0.35 + (wear - 0.5) * 0.9 + (scratch - 0.5) * 0.12 + grip * 0.1, 0.0, 1.0));
    c = mix(c, vec3(0.16, 0.1, 0.06), smoothstep(0.6, 0.85, wear) * 0.5);
    return vec4(c * (0.3 + seam * 0.7), h);
  }
  float drift = fbm(uv + 0.2, 6.0, 5);
  float sparkle = step(0.985, hash1(floor(uv * 512.0)));
  float h = drift * 0.6 + broad * 0.2;
  return vec4(mix(uDark, uLight, clamp(0.25 + drift * 1.0, 0.0, 1.0)) + sparkle * 0.2, h);
}
// Cells of another width than height, for blocks, columns and plates
vec3 blocks(vec2 uv, vec2 f, float loose) {
  vec2 x = uv * f, n = floor(x), g = fract(x), mr = vec2(0.0), mg = vec2(0.0);
  float md = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = vec2(i, j); vec2 o = 0.5 + (hash2(mod(n + c, f) + 17.0) - 0.5) * loose; vec2 r = c + o - g; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = c; id = hash1(mod(n + c, f) + 23.0); }
  }
  float border = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 c = mg + vec2(i, j); vec2 r = c + 0.5 + (hash2(mod(n + c, f) + 17.0) - 0.5) * loose - g;
    if (dot(mr - r, mr - r) > 1e-5) border = min(border, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(sqrt(md), border, id);
}
// The face of a cliff: x runs along it, y up
vec4 rock(vec2 uv) {
  float grit = fbm(uv, 56.0, 3);
  float broad = fbm(uv, 4.0, 4);
  float tone, h, dark = 1.0; vec3 tint = vec3(1.0);
  if (uRockStyle == 0) {
    // Old granite: big rounded blocks in uneven courses, split by smaller joints
    vec2 w = uv + (vec2(vnoise(uv * 9.0, 9.0), vnoise(uv * 9.0 + 3.0, 9.0)) - 0.5) * 0.05;
    vec3 k = blocks(w, vec2(4.0, 6.0), 0.75);
    vec3 s = blocks(w + 0.21, vec2(13.0, 17.0), 0.8);
    float joint = smoothstep(0.0, 0.13, k.y); float split = smoothstep(0.0, 0.1, s.y);
    h = joint * (0.36 + k.z * 0.26) + sqrt(min(1.0, k.y * 2.2)) * 0.2 - (1.0 - split) * 0.07 * step(0.45, k.z) + grit * 0.1;
    tone = 0.2 + k.z * 0.4 + broad * 0.35 + grit * 0.25; dark = 0.42 + joint * 0.58;
    // Moss in the joints and on the shoulders
    tint = mix(vec3(1.0), vec3(0.62, 0.82, 0.4), smoothstep(0.5, 0.7, broad + (1.0 - joint) * 0.25) * 0.75);
  } else if (uRockStyle == 1) {
    // Sandstone: beds that lie level, hard ones jutting out over soft ones
    float y = uv.y * 11.0 + (fbm(uv, 3.0, 3) - 0.5) * 1.1;
    float bed = floor(y), f = fract(y);
    float hard = hash1(vec2(mod(bed, 11.0), 5.0)); float hue = hash1(vec2(mod(bed, 11.0), 9.0));
    float jut = smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.84, 1.0, f));
    vec3 k = blocks(vec2(uv.x + hard * 0.37, uv.y), vec2(5.0, 11.0), 0.6);
    float joint = mix(1.0, smoothstep(0.0, 0.06, abs(k.y)), step(0.55, hard));
    float thin = fbm(vec2(uv.x, uv.y * 8.0), 8.0, 3);
    h = jut * (0.25 + hard * 0.42) * (0.75 + 0.25 * joint) + thin * 0.16 + grit * 0.08;
    tone = 0.12 + hue * 0.62 + thin * 0.3 + grit * 0.18; dark = (0.42 + jut * 0.58) * (0.6 + joint * 0.4);
    tint = mix(vec3(1.12, 0.92, 0.8), vec3(0.98, 1.04, 1.06), hue);
  } else if (uRockStyle == 2) {
    // Basalt: standing columns broken off at different heights
    float x = uv.x * 15.0 + (vnoise(uv * 5.0, 5.0) - 0.5) * 0.35;
    float col = floor(x), f = fract(x);
    float id = hash1(vec2(mod(col, 15.0), 3.0));
    float round = 1.0 - pow(abs(f * 2.0 - 1.0), 3.0);
    float y = uv.y * 3.0 + id * 3.0; float piece = hash1(vec2(mod(col, 15.0), mod(floor(y), 3.0) + 11.0));
    float cut = smoothstep(0.0, 0.05, fract(y)) * smoothstep(1.0, 0.95, fract(y));
    h = round * 0.42 + piece * 0.3 + id * 0.1 + cut * 0.08 + grit * 0.07;
    tone = 0.12 + piece * 0.5 + round * 0.25 + broad * 0.25; dark = (0.28 + 0.72 * smoothstep(0.0, 0.45, round)) * (0.55 + cut * 0.45);
  } else if (uRockStyle == 3) {
    // Lava that ran over the edge and froze: long hanging tongues, wrinkled across
    vec2 w = uv + vec2((fbm(uv, 4.0, 3) - 0.5) * 0.16, 0.0);
    vec3 k = blocks(w, vec2(8.0, 2.0), 0.85);
    float tongue = sqrt(min(1.0, k.y * 3.0));
    float wrinkle = sin((uv.y * 22.0 + (1.0 - tongue) * 1.6 + k.z * 7.0) * 6.28318) * 0.5 + 0.5;
    h = tongue * (0.42 + k.z * 0.2) + wrinkle * 0.12 * tongue + grit * 0.12;
    tone = 0.15 + k.z * 0.35 + wrinkle * 0.15 + grit * 0.4; dark = 0.4 + tongue * 0.6;
  } else if (uRockStyle == 4) {
    // The hull of the station: ribs, plates between them, a band of vents low down
    float x = uv.x * 6.0; float f = fract(x); float rib = smoothstep(0.1, 0.13, f) * smoothstep(0.9, 0.87, f);
    float y = uv.y * 4.0 + 0.0; float row = floor(y); float g = fract(y);
    float id = hash1(vec2(mod(floor(x), 6.0), mod(row, 4.0) + 7.0));
    float seam = smoothstep(0.0, 0.05, g) * smoothstep(1.0, 0.95, g);
    float vent = step(0.62, id) * smoothstep(0.2, 0.24, f) * smoothstep(0.8, 0.76, f) * smoothstep(0.14, 0.2, g) * smoothstep(0.86, 0.8, g);
    float slat = vent * smoothstep(-0.2, 0.3, sin(g * 44.0));
    float wear = fbm(uv, 12.0, 5);
    h = mix(0.8, 0.4 + seam * 0.12, rib) - vent * 0.24 + slat * 0.2 + wear * 0.05;
    tone = mix(0.85, 0.3 + id * 0.3, rib) + (wear - 0.5) * 0.9 - vent * 0.3 + slat * 0.25; dark = mix(1.0, 0.5 + seam * 0.5, rib) * (1.0 - vent * 0.4);
    tint = mix(vec3(1.0), vec3(1.3, 0.85, 0.55), smoothstep(0.6, 0.85, wear) * 0.6);
  } else {
    // Slate: thin leaves standing aslant, ice in the gaps
    vec2 w = vec2(uv.x * 2.0 + uv.y * 1.0, uv.y);
    vec3 k = blocks(vec2(w.x, w.y) + (broad - 0.5) * 0.04, vec2(7.0, 2.0), 0.9);
    float leaf = fract(w.x * 14.0 + k.z * 3.0);
    float edge = smoothstep(0.0, 0.09, k.y);
    h = edge * (0.3 + k.z * 0.36) + leaf * 0.16 + grit * 0.08;
    tone = 0.1 + k.z * 0.5 + leaf * 0.22 + broad * 0.3; dark = 0.4 + edge * 0.6;
    tint = mix(vec3(1.0), vec3(1.25, 1.6, 1.85), (1.0 - edge) * 0.6 + smoothstep(0.62, 0.8, broad) * 0.5);
  }
  vec3 c = mix(uDark, uLight, clamp(tone, 0.0, 1.15)) * tint;
  return vec4(c * dark, clamp(h, 0.0, 1.0));
}
// Puffy swellings with creases between them
float billow(vec2 uv, float f, int octaves) {
  float a = 0.5, s = 0.0, n = 0.0;
  for (int i = 0; i < octaves; i++) { s += a * abs(vnoise(uv * f + float(i) * 7.0, f) * 2.0 - 1.0); n += a; a *= 0.45; f *= 2.0; }
  return min(1.0, s / n * 1.7);
}
vec4 creep(vec2 uv) {
  // Living tissue: swellings of three sizes that flow round each other, sinews across them, a few warts. No net of cells
  vec2 bend = vec2(fbm(uv, 3.0, 3), fbm(uv + 0.43, 3.0, 3)) - 0.5;
  vec2 twist = vec2(fbm(uv + 0.21, 8.0, 2), fbm(uv + 0.77, 8.0, 2)) - 0.5;
  vec2 w = uv + bend * 0.13;
  float broad = fbm(uv + bend * 0.1, 3.0, 4);
  float lobes = pow(billow(w, 5.0, 2), 0.7);
  float folds = pow(billow(w + twist * 0.045 + 0.3, 12.0, 2), 0.75);
  float skin = billow(uv + twist * 0.02 + 0.6, 40.0, 2);
  float sinew = 1.0 - smoothstep(0.0, 0.16, abs(fbm(w + twist * 0.06 + 0.15, 7.0, 3) * 2.0 - 1.0));
  sinew *= smoothstep(0.4, 0.6, fbm(uv + 0.6, 5.0, 2));
  vec3 wart = cells(uv + twist * 0.06 + 0.13, 9.0);
  float size = mix(0.12, 0.3, fract(wart.z * 17.0)) * step(0.84, wart.z);
  float dome = size > 0.0 ? smoothstep(size, 0.0, wart.x) : 0.0;
  vec3 pore = cells(uv + 0.37, 44.0);
  float pit = step(0.62, pore.z) * smoothstep(0.34, 0.06, pore.x) * smoothstep(0.45, 0.62, fbm(uv + 0.9, 6.0, 2));
  float h = broad * 0.16 + lobes * 0.32 + folds * (0.22 + 0.12 * broad) + skin * 0.045 + sinew * 0.13 + dome * 0.16 - pit * 0.035;
  vec3 c = mix(vec3(0.017, 0.0085, 0.0125), vec3(0.047, 0.0235, 0.031), clamp(broad * 0.55 + lobes * 0.35 + folds * 0.3 - 0.22, 0.0, 1.0));
  // Creases hold old blood, swellings are paler, sinews raw
  c *= mix(0.5, 1.0, smoothstep(0.0, 0.3, lobes)) * mix(0.68, 1.0, smoothstep(0.0, 0.35, folds));
  c = mix(c, vec3(0.062, 0.029, 0.034), sinew * 0.5);
  c = mix(c, vec3(0.062, 0.036, 0.04), dome * 0.5) * (1.0 - pit * 0.35);
  return vec4(c * (0.6 + h * 0.75), h);
}
void main() {
  vec4 v = uLayer == 0 ? soil(vUv) : uLayer == 1 ? cover(vUv) : uLayer == 2 ? rock(vUv) : creep(vUv);
  outColor = vec4(sqrt(clamp(v.rgb, 0.0, 1.0)), clamp(v.a, 0.0, 1.0));
}`;

const NORMALS = /* glsl */`
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uSource; uniform float uLayerIndex; uniform float uTexel; uniform float uStrength;
in vec2 vUv; out vec4 outColor;
float h(vec2 o) { return textureLod(uSource, vec3(fract(vUv + o * uTexel), uLayerIndex), 0.0).a; }
void main() {
  float x = (h(vec2(1, 0)) - h(vec2(-1, 0))) + 0.5 * (h(vec2(2, 0)) - h(vec2(-2, 0)));
  float y = (h(vec2(0, 1)) - h(vec2(0, -1))) + 0.5 * (h(vec2(0, 2)) - h(vec2(0, -2)));
  float centre = h(vec2(0.0));
  float around = (h(vec2(4, 0)) + h(vec2(-4, 0)) + h(vec2(0, 4)) + h(vec2(0, -4))) * 0.25;
  float ao = clamp(1.0 - (around - centre) * 2.2, 0.0, 1.0);
  outColor = vec4(clamp(vec2(x, y) * uStrength * 0.5 + 0.5, 0.0, 1.0), ao, centre);
}`;

export interface TerrainTextureSet {
  /** rgb = sqrt(albedo), a = height */
  albedo: WebGLArrayRenderTarget;
  /** rg = slope, b = cavity, a = height */
  normal: WebGLArrayRenderTarget;
  dispose(): void;
}

/** Paint the ground materials on the GPU at load time. */
export function bakeTerrainTextures(renderer: WebGLRenderer, theme: ThemeLook, size: number): TerrainTextureSet {
  const target = (): WebGLArrayRenderTarget => {
    const rt = new WebGLArrayRenderTarget(size, size, LAYER_COUNT, {
      format: RGBAFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
      generateMipmaps: true, depthBuffer: false,
    });
    rt.texture.wrapS = rt.texture.wrapT = RepeatWrapping;
    rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return rt;
  };
  const albedo = target();
  const normal = target();
  const quad = new PlaneGeometry(2, 2);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const linear = (hex: number): Vector3 => { const c = new Color(hex); return new Vector3(c.r, c.g, c.b); };
  const palettes = [theme.soil, theme.cover, theme.rock, theme.rock];
  const paint = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: LAYERS, depthTest: false, depthWrite: false,
    uniforms: { uLayer: { value: 0 }, uCoverStyle: { value: theme.coverStyle }, uRockStyle: { value: theme.rockStyle }, uDark: { value: new Vector3() }, uLight: { value: new Vector3() } },
  });
  const slopes = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: NORMALS, depthTest: false, depthWrite: false,
    uniforms: { uSource: { value: albedo.texture }, uLayerIndex: { value: 0 }, uTexel: { value: 1 / size }, uStrength: { value: 1.5 * (size / 512) } },
  });
  const scene = new Scene();
  const mesh = new Mesh(quad, paint);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const previous = renderer.getRenderTarget();
  for (let layer = 0; layer < LAYER_COUNT; layer++) {
    paint.uniforms.uLayer.value = layer;
    paint.uniforms.uDark.value = linear(palettes[layer][0]);
    paint.uniforms.uLight.value = linear(palettes[layer][1]);
    renderer.setRenderTarget(albedo, layer);
    renderer.render(scene, camera);
  }
  mesh.material = slopes;
  for (let layer = 0; layer < LAYER_COUNT; layer++) {
    slopes.uniforms.uLayerIndex.value = layer;
    renderer.setRenderTarget(normal, layer);
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(previous);
  paint.dispose();
  slopes.dispose();
  quad.dispose();
  return { albedo, normal, dispose: () => { albedo.dispose(); normal.dispose(); } };
}
