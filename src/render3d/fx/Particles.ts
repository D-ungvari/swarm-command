import {
  CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry,
  ShaderMaterial, Color, type IUniform,
} from 'three';
import { FOG_GLSL } from '../world/fogOfWar';
import type { SharedUniforms } from '../UnitMaterial';

export const enum Sprite {
  Glow = 0,
  Smoke = 1,
  Spark = 2,
  Ring = 3,
  Chunk = 4,
  Beam = 5,
  Flame = 6,
  Lightning = 7,
}

export interface ParticleOptions {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  life: number;
  /** Start delay in seconds. */
  delay?: number;
  size: number;
  /** Final size; defaults to `size`. */
  endSize?: number;
  color: number;
  endColor?: number;
  /** Colour multiplier; above 1 blooms. */
  gain?: number;
  alpha?: number;
  /** 1 = pure light, 0 = opaque matter. */
  additive?: number;
  gravity?: number;
  drag?: number;
  spin?: number;
  /** Beams: end point. Uses `size` as width. */
  toX?: number; toY?: number; toZ?: number;
}

const FLOATS = { aStart: 4, aMotion: 4, aColorA: 4, aColorB: 4, aShape: 4, aForce: 4 } as const;
type AttributeName = keyof typeof FLOATS;

const colorCache = new Map<number, Color>();
function linear(hex: number): Color {
  let c = colorCache.get(hex);
  if (!c) { c = new Color(hex); colorCache.set(hex, c); }
  return c;
}

/**
 * GPU particles. Motion is evaluated in the vertex shader from spawn state, so a particle costs one
 * upload in its life. Premultiplied blending lets fire and smoke share one draw call.
 */
export class Particles {
  readonly mesh: Mesh;
  private readonly attributes = {} as Record<AttributeName, InstancedBufferAttribute>;
  private readonly deaths: Float32Array;
  private cursor = 0;
  private highWater = 0;
  private dirtyFrom = Infinity;
  private dirtyTo = -1;
  private time = 0;
  private readonly clock: IUniform<number> = { value: 0 };
  private readonly geometry: InstancedBufferGeometry;

  constructor(uniforms: SharedUniforms, private readonly capacity = 6000) {
    this.deaths = new Float32Array(capacity);
    const quad = new PlaneGeometry(1, 1);
    this.geometry = new InstancedBufferGeometry();
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.attributes.position);
    for (const name of Object.keys(FLOATS) as AttributeName[]) {
      const attribute = new InstancedBufferAttribute(new Float32Array(capacity * FLOATS[name]), FLOATS[name]);
      attribute.setUsage(DynamicDrawUsage);
      this.attributes[name] = attribute;
      this.geometry.setAttribute(name, attribute);
    }
    this.geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uClock: this.clock, uFog: uniforms.uFog, uMapSize: uniforms.uMapSize },
      vertexShader: /* glsl */`
        attribute vec4 aStart; attribute vec4 aMotion; attribute vec4 aColorA; attribute vec4 aColorB; attribute vec4 aShape; attribute vec4 aForce;
        uniform float uClock;
        varying vec2 vUv; varying vec4 vColor; varying float vKind; varying float vAge; varying float vAdd; varying vec2 vTile; varying float vSeed;
        void main() {
          float t = uClock - aStart.w;
          float life = aMotion.w;
          float age = t / life;
          vUv = position.xy + 0.5; vKind = aShape.z; vAge = age; vSeed = fract(aStart.w * 13.7 + aStart.x * 3.1);
          vAdd = aForce.w;
          vColor = mix(aColorA, aColorB, clamp(age, 0.0, 1.0));
          if (age < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float size = mix(aShape.x, aShape.y, 1.0 - (1.0 - age) * (1.0 - age));
          vec3 p;
          if (vKind > 4.5 && vKind < 5.5 || vKind > 6.5) {
            // Ribbon from start to end, facing the camera
            vec3 a = (viewMatrix * vec4(aStart.xyz, 1.0)).xyz;
            vec3 b = (viewMatrix * vec4(aMotion.xyz, 1.0)).xyz;
            vec3 along = b - a;
            vec3 side = normalize(cross(along, a)) * size;
            vec3 v = a + along * (position.x + 0.5) + side * position.y;
            vTile = mix(aStart.xz, aMotion.xz, position.x + 0.5);
            gl_Position = projectionMatrix * vec4(v, 1.0);
            return;
          }
          float drag = aForce.y;
          float travel = drag > 0.001 ? (1.0 - exp(-drag * t)) / drag : t;
          p = aStart.xyz + aMotion.xyz * travel - vec3(0.0, 0.5 * aForce.x * t * t, 0.0);
          p.y = max(p.y, 0.02);
          vTile = p.xz;
          vec4 view = viewMatrix * vec4(p, 1.0);
          vec2 q = position.xy * size;
          if (vKind > 1.5 && vKind < 2.5) {
            vec3 v = mat3(viewMatrix) * (aMotion.xyz * exp(-drag * t) - vec3(0.0, aForce.x * t, 0.0));
            float speed = length(v.xy);
            vec2 d = speed > 0.001 ? v.xy / speed : vec2(1.0, 0.0);
            vec2 e = vec2(position.x * size * (1.0 + min(speed * 0.35, 9.0)), position.y * size * 0.5);
            q = vec2(e.x * d.x - e.y * d.y, e.x * d.y + e.y * d.x);
          } else if (vKind > 2.5 && vKind < 3.5) {
            // Shockwave lies on the ground
            view = viewMatrix * vec4(p + vec3(position.x, 0.0, -position.y) * size, 1.0);
            q = vec2(0.0);
          } else {
            float r = aShape.w + aForce.z * t;
            q = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r));
          }
          view.xy += q;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */`
        ${FOG_GLSL}
        varying vec2 vUv; varying vec4 vColor; varying float vKind; varying float vAge; varying float vAdd; varying vec2 vTile; varying float vSeed;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float r = length(q);
          float a = 0.0;
          vec3 c = vColor.rgb;
          float add = vAdd;
          if (vKind < 0.5) { a = pow(max(0.0, 1.0 - r), 2.2); c *= 1.0 + pow(max(0.0, 1.0 - r * 1.8), 2.0) * 2.0; }
          else if (vKind < 1.5) {
            float n = n2(q * 2.3 + vSeed * 30.0) * 0.6 + n2(q * 5.1 + vSeed * 50.0) * 0.4;
            a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
            c *= 0.6 + n * 0.55 + q.y * 0.22;
            a *= smoothstep(0.0, 0.08, vAge);
          }
          else if (vKind < 2.5) { float l = 1.0 - abs(q.x); float w = 1.0 - abs(q.y); a = l * w * w; c *= 1.0 + w * 1.5; }
          else if (vKind < 3.5) { float d = abs(r - 0.82); a = smoothstep(0.17, 0.0, d) * (0.6 + 0.4 * n2(q * 6.0 + vSeed * 9.0)); a += smoothstep(0.82, 0.0, r) * 0.12; }
          else if (vKind < 4.5) { float s = max(abs(q.x) * 0.9 + abs(q.y) * 0.35, abs(q.y)); a = step(s, 0.8); c *= 0.55 + 0.6 * smoothstep(-0.8, 0.8, q.y - q.x); }
          else if (vKind < 5.5) { float w = 1.0 - abs(q.y); a = w * w; c *= 0.7 + pow(w, 6.0) * 3.0; }
          else if (vKind < 6.5) {
            float n = n2(vec2(q.x * 2.4, q.y * 1.8 - vAge * 3.0) + vSeed * 20.0) * 0.65 + n2(q * 5.5 + vSeed * 40.0) * 0.35;
            a = smoothstep(0.95, 0.1, r + (n - 0.45) * 1.1 + vAge * 0.3);
            c *= 0.6 + a * 1.4;
          }
          else {
            float x = vUv.x * 14.0 + vSeed * 40.0;
            float y = (n2(vec2(x, floor(vAge * 14.0) + vSeed * 9.0)) - 0.5) * 1.3 * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
            float w = max(0.0, 1.0 - abs(q.y - y) * 5.0); a = w; c *= 0.8 + pow(w, 3.0) * 3.0;
          }
          a *= vColor.a * smoothstep(1.0, 0.65, vAge);
          float light = fogOfWar(vTile);
          a *= smoothstep(0.1, 0.6, light);
          if (a < 0.003) discard;
          gl_FragColor = vec4(c * a, a * (1.0 - add));
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  get now(): number { return this.time; }

  spawn(sprite: Sprite, o: ParticleOptions): void {
    // Oldest slot wins; effects are short, so stealing is rarely visible
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.highWater = Math.max(this.highWater, i + 1);
    const birth = this.time + (o.delay ?? 0);
    this.deaths[i] = birth + o.life;
    const put = (name: AttributeName, a: number, b: number, c: number, d: number): void => {
      const array = this.attributes[name].array as Float32Array;
      array[i * 4] = a; array[i * 4 + 1] = b; array[i * 4 + 2] = c; array[i * 4 + 3] = d;
    };
    const beam = o.toX !== undefined;
    const gain = o.gain ?? 1;
    const a = linear(o.color);
    const b = linear(o.endColor ?? o.color);
    const alpha = o.alpha ?? 1;
    put('aStart', o.x, o.y, o.z, birth);
    if (beam) put('aMotion', o.toX!, o.toY!, o.toZ!, o.life);
    else put('aMotion', o.vx ?? 0, o.vy ?? 0, o.vz ?? 0, o.life);
    put('aColorA', a.r * gain, a.g * gain, a.b * gain, alpha);
    put('aColorB', b.r * gain, b.g * gain, b.b * gain, alpha);
    put('aShape', o.size, o.endSize ?? o.size, sprite, Math.random() * 6.283);
    put('aForce', o.gravity ?? 0, o.drag ?? 0, o.spin ?? 0, o.additive ?? 1);
    this.dirtyFrom = Math.min(this.dirtyFrom, i);
    this.dirtyTo = Math.max(this.dirtyTo, i);
  }

  update(time: number): void {
    // Keep the clock small: float32 loses sub-frame precision after long matches
    this.time = time;
    this.clock.value = time;
    if (this.dirtyTo >= 0) {
      for (const name of Object.keys(FLOATS) as AttributeName[]) {
        const attribute = this.attributes[name];
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(this.dirtyFrom * 4, (this.dirtyTo - this.dirtyFrom + 1) * 4);
        attribute.needsUpdate = true;
      }
      this.dirtyFrom = Infinity;
      this.dirtyTo = -1;
    }
    while (this.highWater > 0 && this.deaths[this.highWater - 1] <= time) this.highWater--;
    if (this.highWater === 0) this.cursor = 0;
    this.geometry.instanceCount = this.highWater;
    this.mesh.visible = this.highWater > 0;
  }
}
