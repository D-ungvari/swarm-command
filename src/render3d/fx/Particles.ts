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
  /** Streak that runs from the start to the end point: `flight` seconds on the way, `length` tiles long. */
  Tracer = 8,
  /** Jet of burning gas: rooted at the start point, tapering to the end point. */
  Tongue = 9,
  /** Piece of a solid round rope: `size` wide at its start and `endSize` at its end, `color` running into `endColor` on the way. */
  Cord = 10,
  /** Solid thorn that thrusts up from the start to the end point and sinks back. */
  Thorn = 11,
  /** Uneven star, for muzzle flashes and hard hits. */
  Star = 12,
  /** Crescent swept through the air, level with the ground. `angle` is the heading, `spin` the direction, `span` half the arc. */
  Sweep = 13,
  /** `strokes` parallel cuts, drawn quickly along `angle` on the screen. */
  Cuts = 14,
  /** Light cast on the ground. */
  Pool = 15,
  /** Small brass tube. */
  Case = 16,
  /** Glossy drop, stretched along its flight. */
  Drop = 17,
  /** Hollow ball of light, brightest where one looks along its skin. */
  Shell = 18,
}

const isRibbon = (sprite: Sprite): boolean => sprite === Sprite.Beam || (sprite >= Sprite.Lightning && sprite <= Sprite.Thorn);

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
  /** Ribbons: end point. Uses `size` as width. */
  toX?: number; toY?: number; toZ?: number;
  /** Height at which matter comes to rest. */
  floor?: number;
  /** Fixed rotation; random when left out. */
  angle?: number;
  span?: number;
  strokes?: number;
  flight?: number;
  length?: number;
}

/** Slots kept for what is drawn for one frame only, so that it never pushes out smoke that is still in the air. */
const MOMENTS = 1024;

const FLOATS = { aStart: 4, aMotion: 4, aColorA: 4, aColorB: 4, aShape: 4, aForce: 4 } as const;
type AttributeName = keyof typeof FLOATS;
const NAMES = Object.keys(FLOATS) as AttributeName[];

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
  private cursor = MOMENTS;
  private highWater = MOMENTS;
  private dirtyFrom = Infinity;
  private dirtyTo = -1;
  /** One-frame sprites of this frame and of the one before. */
  private moments = 0;
  private lastMoments = 0;
  private time = 0;
  private readonly clock: IUniform<number> = { value: 0 };
  private readonly geometry: InstancedBufferGeometry;

  constructor(uniforms: SharedUniforms, private readonly capacity = 8000 + MOMENTS) {
    this.deaths = new Float32Array(capacity);
    const quad = new PlaneGeometry(1, 1);
    this.geometry = new InstancedBufferGeometry();
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.attributes.position);
    for (const name of NAMES) {
      const attribute = new InstancedBufferAttribute(new Float32Array(capacity * FLOATS[name]), FLOATS[name]);
      attribute.setUsage(DynamicDrawUsage);
      this.attributes[name] = attribute;
      this.geometry.setAttribute(name, attribute);
    }
    this.geometry.instanceCount = 0;
    (this.attributes.aStart.array as Float32Array).fill(-99);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uClock: this.clock, uFog: uniforms.uFog, uMapSize: uniforms.uMapSize },
      vertexShader: /* glsl */`
        attribute vec4 aStart; attribute vec4 aMotion; attribute vec4 aColorA; attribute vec4 aColorB; attribute vec4 aShape; attribute vec4 aForce;
        uniform float uClock;
        varying vec2 vUv; varying vec4 vColor; varying float vKind; varying float vAge; varying float vAdd; varying vec2 vTile; varying float vSeed; flat varying vec2 vForm;
        void main() {
          float t = uClock - aStart.w;
          float life = aMotion.w;
          float age = t / life;
          vUv = position.xy + 0.5; vKind = aShape.z; vAge = age; vSeed = fract(aStart.w * 13.7 + aStart.x * 3.1);
          vAdd = aForce.w; vForm = aForce.xy;
          vColor = vec4(mix(aColorA.rgb, aColorB.rgb, clamp(age, 0.0, 1.0)), aColorA.a);
          if (age < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float size = mix(aShape.x, aShape.y, 1.0 - (1.0 - age) * (1.0 - age));
          vec3 p;
          if (vKind > 4.5 && vKind < 5.5 || vKind > 6.5 && vKind < 11.5) {
            // Ribbon from start to end, facing the camera
            vec3 a = (viewMatrix * vec4(aStart.xyz, 1.0)).xyz;
            vec3 b = (viewMatrix * vec4(aMotion.xyz, 1.0)).xyz;
            vec3 along = b - a;
            float u = position.x + 0.5;
            bool cord = vKind > 9.5 && vKind < 10.5;
            if (cord) { size = mix(aShape.x, aShape.y, u); vColor.rgb = mix(aColorA.rgb, aColorB.rgb, u); }
            vec3 side = normalize(cross(along, a)) * size;
            if (vKind > 7.5 && vKind < 8.5) u = mix(clamp((t - aForce.y) / aForce.x, 0.0, 1.0), min(1.0, t / aForce.x), u);
            else if (vKind > 10.5) u *= min(1.0, age * 6.0) * (1.0 - smoothstep(0.55, 1.0, age));
            vec3 v = a + along * u + side * position.y;
            vTile = mix(aStart.xz, aMotion.xz, u);
            gl_Position = projectionMatrix * vec4(v, 1.0);
            return;
          }
          bool level = vKind > 12.5 && vKind < 15.5 && (vKind < 13.5 || vKind > 14.5) || vKind > 2.5 && vKind < 3.5;
          bool still = vKind > 12.5 && vKind < 14.5;
          float drag = still ? 0.0 : aForce.y;
          float travel = drag > 0.001 ? (1.0 - exp(-drag * t)) / drag : t;
          p = aStart.xyz + aMotion.xyz * travel - vec3(0.0, still ? 0.0 : 0.5 * aForce.x * t * t, 0.0);
          p.y = max(p.y, aColorB.a);
          vTile = p.xz;
          vec4 view = viewMatrix * vec4(p, 1.0);
          vec2 q = position.xy * size;
          if (vKind > 1.5 && vKind < 2.5) {
            vec3 v = mat3(viewMatrix) * (aMotion.xyz * exp(-drag * t) - vec3(0.0, aForce.x * t, 0.0));
            float speed = length(v.xy);
            vec2 d = speed > 0.001 ? v.xy / speed : vec2(1.0, 0.0);
            vec2 e = vec2(position.x * size * (1.0 + min(speed * 0.35, 9.0)), position.y * size * 0.5);
            q = vec2(e.x * d.x - e.y * d.y, e.x * d.y + e.y * d.x);
          } else if (vKind > 16.5 && vKind < 17.5) {
            vec3 v = mat3(viewMatrix) * (aMotion.xyz * exp(-drag * t) - vec3(0.0, aForce.x * t, 0.0));
            float speed = length(v.xy);
            vec2 d = speed > 0.001 ? v.xy / speed : vec2(1.0, 0.0);
            vec2 e = position.xy * size * vec2(1.0 + min(speed * 0.16, 1.8), 1.0);
            q = vec2(e.x * d.x - e.y * d.y, e.x * d.y + e.y * d.x);
          } else if (level) {
            // Lies on the ground, or level above it
            float r = vKind > 12.5 && vKind < 13.5 ? aShape.w : 0.0;
            vec2 e = position.xy * size;
            view = viewMatrix * vec4(p + vec3(e.y * sin(r) - e.x * cos(r), 0.0, e.y * cos(r) + e.x * sin(r)), 1.0);
            q = vec2(0.0);
          } else {
            if (vKind > 15.5 && vKind < 16.5) q.y *= 0.45;
            float r = aShape.w + (still ? 0.0 : aForce.z * t);
            q = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r));
          }
          view.xy += q;
          gl_Position = projectionMatrix * view;
          if (!level) {
            // Tested as if it were nearer by its own size, so that the ground does not cut clouds and glows off along a straight line
            vec4 nearer = projectionMatrix * vec4(view.xy, view.z + min(size * 0.75, 1.4), 1.0);
            gl_Position.z = nearer.z / nearer.w * gl_Position.w;
          }
        }`,
      fragmentShader: /* glsl */`
        ${FOG_GLSL}
        varying vec2 vUv; varying vec4 vColor; varying float vKind; varying float vAge; varying float vAdd; varying vec2 vTile; varying float vSeed; flat varying vec2 vForm;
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
            a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9) * smoothstep(1.0, 0.75, r);
            c *= 0.6 + n * 0.55 + q.y * 0.22;
            a *= smoothstep(0.0, 0.08, vAge);
          }
          else if (vKind < 2.5) { float l = 1.0 - abs(q.x); float w = 1.0 - abs(q.y); a = l * w * w; c *= 1.0 + w * 1.5; }
          else if (vKind < 3.5) { float d = r - 0.9; a = smoothstep(d > 0.0 ? 0.07 : 0.2, 0.0, abs(d)) * (0.35 + 0.65 * n2(q * 7.0 + vSeed * 9.0)); a += smoothstep(0.9, 0.0, r) * 0.05; }
          else if (vKind < 4.5) { float s = max(abs(q.x) * 0.9 + abs(q.y) * 0.35, abs(q.y)); a = step(s, 0.8); c *= 0.55 + 0.6 * smoothstep(-0.8, 0.8, q.y - q.x); }
          else if (vKind < 5.5) { float w = 1.0 - abs(q.y); a = w * w; c *= 0.7 + pow(w, 6.0) * 3.0; }
          else if (vKind < 6.5) {
            float n = n2(vec2(q.x * 2.4, q.y * 1.8 - vAge * 3.0) + vSeed * 20.0) * 0.65 + n2(q * 5.5 + vSeed * 40.0) * 0.35;
            a = smoothstep(0.95, 0.1, r + (n - 0.45) * 1.1 + vAge * 0.3) * smoothstep(1.0, 0.8, r);
            c *= 0.6 + a * 1.4;
          }
          else if (vKind < 7.5) {
            float x = vUv.x * 14.0 + vSeed * 40.0;
            float y = (n2(vec2(x, floor(vAge * 14.0) + vSeed * 9.0)) - 0.5) * 1.3 * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
            float w = max(0.0, 1.0 - abs(q.y - y) * 5.0); a = w; c *= 0.8 + pow(w, 3.0) * 3.0;
          }
          else if (vKind < 8.5) {
            // Hot round head, soft tail that narrows behind it
            float x = vUv.x;
            float w = 1.0 - abs(q.y) / mix(0.35, 1.0, x);
            float nose = smoothstep(1.0, 0.94, x);
            if (vAdd > 0.5) { a = max(0.0, w) * w * pow(x, 1.6) * nose; c = mix(c, vec3(max(c.r, max(c.g, c.b))) * 1.25, smoothstep(0.45, 0.95, w) * smoothstep(0.35, 0.9, x)); }
            else { float s = 1.0 - abs(q.y) / (0.95 * smoothstep(1.0, 0.72, x) * smoothstep(-0.25, 0.5, x)); a = smoothstep(0.0, 0.25, s); c *= 0.45 + 0.75 * smoothstep(-0.7, 0.9, q.y) + 0.8 * smoothstep(0.55, 1.0, x); }
          }
          else if (vKind < 9.5) {
            float x = vUv.x;
            float n = n2(vec2(x * 4.0 - vAge * 5.0, q.y * 1.7) + vSeed * 30.0);
            float edge = smoothstep(0.0, 0.22, x) * pow(1.0 - x, 0.75) * (0.75 + n * 0.55);
            float s = 1.0 - abs(q.y) / max(0.02, edge);
            a = smoothstep(0.0, 0.7, s); c *= 0.6 + 2.0 * smoothstep(0.3, 1.0, s) * (1.0 - x);
          }
          else if (vKind < 10.5) {
            // Wet flesh, lit from above
            float s = abs(q.y);
            a = smoothstep(1.0, 0.82, s);
            float round = sqrt(max(0.0, 1.0 - s * s));
            c *= 0.3 + 0.8 * round * (0.7 + 0.3 * q.y);
            c += (c * 1.6 + 0.05) * pow(max(0.0, 1.0 - abs(q.y - 0.35) * 3.2), 2.0);
          }
          else if (vKind < 11.5) {
            float x = vUv.x;
            float s = 1.0 - abs(q.y) / max(0.02, 1.0 - x);
            a = smoothstep(0.0, 0.14, s); c *= mix(0.3, 1.1, x) * (q.y > 0.0 ? 1.15 : 0.6);
          }
          else if (vKind < 12.5) {
            float g = atan(q.y, q.x);
            float k = floor(fract(vSeed * 7.0) * 3.0) + 2.0;
            float spike = pow(abs(cos(g * k * 0.5 + vSeed * 9.0)), 7.0) * (0.55 + 0.45 * n2(vec2(g * 1.6, vSeed * 40.0))) + 0.2;
            float s = r / spike;
            a = smoothstep(1.0, 0.1, s); a *= a; c = mix(c, vec3(max(c.r, max(c.g, c.b))) * 1.2, smoothstep(0.5, 0.0, s));
          }
          else if (vKind < 13.5) {
            float g = atan(q.x, q.y) * vForm.x;
            float s = (g / vForm.y + 1.0) * 0.5;
            float head = min(1.0, vAge * 2.6);
            float behind = head - s;
            float inside = step(0.0, s) * step(0.0, behind);
            float thick = 0.3 * sin(clamp(s, 0.0, 1.0) * 3.1416) * (0.35 + 0.65 * smoothstep(0.7, 0.0, behind));
            float d = (0.93 - r) / max(0.01, thick);
            float streaks = 0.65 + 0.35 * n2(vec2(r * 34.0, g * 2.0) + vSeed * 20.0);
            a = inside * smoothstep(0.0, 0.12, d) * smoothstep(1.0, 0.1, d) * exp(-behind * 1.7) * streaks;
            c *= 0.7 + 1.6 * smoothstep(0.45, 0.0, d);
          }
          else if (vKind < 14.5) {
            float n = vForm.x;
            for (float i = 0.0; i < 3.5; i += 1.0) {
              if (i >= n) break;
              float lane = n > 1.5 ? (i / (n - 1.0) - 0.5) * 1.15 : 0.0;
              float from = -0.85 + 0.16 * abs(i - 1.0) + i * 0.05;
              float x = (q.x - from) / 1.6;
              float y = q.y - lane * 0.8 - 0.3 * (0.25 - (x - 0.5) * (x - 0.5));
              float w = 0.12 * sqrt(max(0.0, x * (1.0 - x)) * 4.0);
              float s = 1.0 - abs(y) / max(0.001, w);
              float drawn = step(x, vAge * 4.5 - i * 0.18 + 0.15) * step(0.0, x);
              a = max(a, smoothstep(0.0, 0.6, s) * drawn * (0.45 + 0.55 * x));
            }
            c *= 0.7 + a * 1.1;
          }
          else if (vKind < 15.5) { a = pow(max(0.0, 1.0 - r), 1.6); }
          else if (vKind < 16.5) { float s = max(abs(q.x) * 0.95, abs(q.y)); a = step(s, 0.85); c *= 0.5 + 1.1 * smoothstep(0.7, 0.0, abs(q.y - 0.25)); }
          else if (vKind > 17.5) {
            float skin = r * r * r;
            float n = n2(q * 3.0 + vSeed * 30.0) * 0.6 + n2(q * 7.0 - vSeed * 20.0) * 0.4;
            a = smoothstep(1.0, 0.94, r) * (0.1 + 0.9 * skin * skin) * (0.45 + 0.8 * n);
            c *= 0.8 + skin * 0.9;
          }
          else {
            float s = length(vec2(q.x * (q.x < 0.0 ? 1.0 : 1.15), q.y / mix(0.5, 1.0, vUv.x)));
            a = smoothstep(0.95, 0.72, s); c *= 0.55 + 0.5 * smoothstep(-0.6, 0.7, q.y);
            c += vec3(0.5) * smoothstep(0.3, 0.05, length(q - vec2(0.25, 0.3))) * step(vAdd, 0.5);
          }
          a *= vColor.a * (vKind > 7.5 && vKind < 11.5 ? 1.0 : smoothstep(1.0, 0.65, vAge));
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

  /** Returns the slot, which `respawn` takes to move something that is redrawn every frame. */
  spawn(sprite: Sprite, o: ParticleOptions): number {
    // Oldest slot wins; effects are short, so stealing is rarely visible
    const i = this.cursor;
    if (++this.cursor >= this.capacity) this.cursor = MOMENTS;
    this.respawn(i, sprite, o);
    return i;
  }

  /** A sprite for this frame only; call it every frame. Costs no object, unlike `spawn`. Not for Smoke and Flame, which need time to unfold. */
  still(sprite: Sprite, x: number, y: number, z: number, size: number, color: number, gain = 1, alpha = 1, additive = 1, angle = 0): void {
    if (this.moments >= MOMENTS) return;
    const i = this.moments++;
    const c = linear(color);
    this.put('aStart', i, x, y, z, this.time);
    this.put('aMotion', i, 0, 0, 0, 1);
    this.put('aColorA', i, c.r * gain, c.g * gain, c.b * gain, alpha);
    this.put('aColorB', i, c.r * gain, c.g * gain, c.b * gain, -99);
    this.put('aShape', i, size, size, sprite, angle);
    this.put('aForce', i, 0, 0, 0, additive);
  }

  /** The same for a ribbon: Beam, Cord, Lightning or Tongue. Only a Cord has two widths and two colours. */
  link(
    sprite: Sprite, x: number, y: number, z: number, toX: number, toY: number, toZ: number, size: number, color: number, gain = 1, alpha = 1, additive = 1, endSize = size, endColor = color,
  ): void {
    if (this.moments >= MOMENTS) return;
    const i = this.moments++;
    const a = linear(color);
    const b = linear(endColor);
    this.put('aStart', i, x, y, z, this.time);
    this.put('aMotion', i, toX, toY, toZ, 1);
    this.put('aColorA', i, a.r * gain, a.g * gain, a.b * gain, alpha);
    this.put('aColorB', i, b.r * gain, b.g * gain, b.b * gain, 0);
    this.put('aShape', i, size, endSize, sprite, 0);
    this.put('aForce', i, 0, 0, 0, additive);
  }

  respawn(i: number, sprite: Sprite, o: ParticleOptions): void {
    this.highWater = Math.max(this.highWater, i + 1);
    const birth = this.time + (o.delay ?? 0);
    const ribbon = isRibbon(sprite);
    const gain = o.gain ?? 1;
    const a = linear(o.color);
    const b = linear(o.endColor ?? o.color);
    let life = o.life;
    let forceX = o.gravity ?? 0;
    let forceY = o.drag ?? 0;
    if (sprite === Sprite.Tracer) {
      const flight = Math.max(0.001, o.flight ?? life);
      const distance = Math.hypot(o.toX! - o.x, o.toY! - o.y, o.toZ! - o.z);
      forceX = flight;
      forceY = ((o.length ?? 1) / Math.max(0.01, distance)) * flight;
      life = flight + forceY;
    } else if (sprite === Sprite.Sweep) {
      forceX = (o.spin ?? 1) < 0 ? -1 : 1;
      forceY = o.span ?? 1.2;
    } else if (sprite === Sprite.Cuts) forceX = o.strokes ?? 3;
    this.deaths[i] = birth + life;
    this.put('aStart', i, o.x, o.y, o.z, birth);
    if (ribbon) this.put('aMotion', i, o.toX!, o.toY!, o.toZ!, life);
    else this.put('aMotion', i, o.vx ?? 0, o.vy ?? 0, o.vz ?? 0, life);
    this.put('aColorA', i, a.r * gain, a.g * gain, a.b * gain, o.alpha ?? 1);
    this.put('aColorB', i, b.r * gain, b.g * gain, b.b * gain, o.floor ?? 0.02);
    this.put('aShape', i, o.size, o.endSize ?? o.size, sprite, o.angle ?? Math.random() * 6.283);
    this.put('aForce', i, forceX, forceY, o.spin ?? 0, o.additive ?? 1);
    this.dirtyFrom = Math.min(this.dirtyFrom, i);
    this.dirtyTo = Math.max(this.dirtyTo, i);
  }

  private put(name: AttributeName, i: number, a: number, b: number, c: number, d: number): void {
    const array = this.attributes[name].array as Float32Array;
    array[i * 4] = a; array[i * 4 + 1] = b; array[i * 4 + 2] = c; array[i * 4 + 3] = d;
  }

  /** A new frame: sets the clock and forgets what was drawn for the last one. */
  begin(time: number): void {
    // Keep the clock small: float32 loses sub-frame precision after long matches
    this.time = time;
    this.clock.value = time;
    this.lastMoments = this.moments;
    this.moments = 0;
  }

  /** End of the frame: hands everything that is new to the graphics card. */
  end(): void {
    const { time } = this;
    const start = this.attributes.aStart.array as Float32Array;
    for (let i = this.moments; i < this.lastMoments; i++) start[i * 4 + 3] = -99;
    const moments = Math.max(this.moments, this.lastMoments);
    if (this.dirtyTo >= 0 || moments > 0) {
      for (const name of NAMES) {
        const attribute = this.attributes[name];
        attribute.clearUpdateRanges();
        if (moments > 0) attribute.addUpdateRange(0, moments * 4);
        if (this.dirtyTo >= 0) attribute.addUpdateRange(this.dirtyFrom * 4, (this.dirtyTo - this.dirtyFrom + 1) * 4);
        attribute.needsUpdate = true;
      }
      this.dirtyFrom = Infinity;
      this.dirtyTo = -1;
    }
    while (this.highWater > MOMENTS && this.deaths[this.highWater - 1] <= time) this.highWater--;
    if (this.highWater === MOMENTS) this.cursor = MOMENTS;
    this.geometry.instanceCount = this.highWater > MOMENTS ? this.highWater : this.moments;
    this.mesh.visible = this.geometry.instanceCount > 0;
  }
}
