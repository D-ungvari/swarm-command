import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, type IUniform,
} from 'three';
import type { TerrainField } from '../world/TerrainField';
import { FOG_GLSL } from '../world/fogOfWar';
import type { SharedUniforms } from '../UnitMaterial';

export const enum Decal {
  /** Bright ring with a soft inner glow. */
  Selection = 0,
  /** Dark contact shadow. */
  Contact = 1,
  /** Blackened ground. */
  Scorch = 2,
  /** Glossy puddle. */
  Splat = 3,
  /** Expanding order marker with arrows. */
  Order = 4,
  /** Filled disc with rotating dashes, for ability areas. */
  Area = 5,
  /** Square tile for building placement. */
  Tile = 6,
  /** Dashed ring, hovered unit. */
  Hover = 7,
}

/** Flat markings laid on the terrain, rebuilt every frame. */
export class GroundDecals {
  readonly mesh: Mesh;
  private readonly place: InstancedBufferAttribute;
  private readonly tilt: InstancedBufferAttribute;
  private readonly color: InstancedBufferAttribute;
  private readonly geometry: InstancedBufferGeometry;
  private readonly clock: IUniform<number> = { value: 0 };
  private readonly cache = new Map<number, Color>();
  private count = 0;

  constructor(private readonly field: TerrainField, uniforms: SharedUniforms, private readonly capacity = 3000) {
    const quad = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.geometry = new InstancedBufferGeometry();
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.attributes.position);
    const make = (): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.place = make();
    this.tilt = make();
    this.color = make();
    this.geometry.setAttribute('aPlace', this.place);
    this.geometry.setAttribute('aTilt', this.tilt);
    this.geometry.setAttribute('aColor', this.color);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uClock: this.clock, uFog: uniforms.uFog, uMapSize: uniforms.uMapSize },
      vertexShader: /* glsl */`
        attribute vec4 aPlace; attribute vec4 aTilt; attribute vec4 aColor;
        varying vec2 vQ; varying vec4 vColor; varying float vKind; varying float vRadius; varying float vParam; varying vec2 vTile;
        void main() {
          vQ = position.xz; vColor = aColor; vKind = floor(aTilt.z + 0.5); vParam = aTilt.w; vRadius = aPlace.w;
          vec3 p = aPlace.xyz + vec3(position.x, 0.0, position.z) * aPlace.w;
          p.y += (position.x * aTilt.x + position.z * aTilt.y) * aPlace.w + 0.03;
          vTile = p.xz;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        ${FOG_GLSL}
        uniform float uClock;
        varying vec2 vQ; varying vec4 vColor; varying float vKind; varying float vRadius; varying float vParam; varying vec2 vTile;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float r = length(vQ);
          float px = fwidth(r) + 1e-5;
          // Ragged shapes end before the edge of their square
          float rim = smoothstep(1.0, 0.82, r);
          vec3 c = vColor.rgb; float a = 0.0;
          float light = fogOfWar(vTile);
          if (vKind < 0.5) {
            float width = max(0.035 / vRadius, px * 1.3);
            float d = abs(r - 0.93);
            a = smoothstep(width + px, width - px, d);
            a += smoothstep(0.7, 0.93, r) * step(r, 0.93) * 0.045;
            c *= 1.25;
          } else if (vKind < 1.5) { a = smoothstep(1.0, 0.15, r) * 0.55; c = vec3(0.0); }
          else if (vKind < 2.5) {
            float n = n2(vQ * 3.0 + vParam * 40.0) * 0.6 + n2(vQ * 9.0 + vParam * 70.0) * 0.4;
            a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.7) * 0.8 * rim; c = mix(vec3(0.012), c, 0.15);
          } else if (vKind < 3.5) {
            // A pool with a wandering outline and droplets that ran out of it
            float turn = vParam * 6.2832;
            vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * vQ;
            q += (vec2(n2(q * 3.1 + vParam * 40.0), n2(q * 3.1 + vParam * 71.0 + 9.0)) - 0.5) * 0.36;
            float depth = 0.64 - length(q * vec2(1.0, 1.0 + vParam * 0.35)) + (n2(q * 6.0 + vParam * 70.0) - 0.5) * 0.16;
            for (float i = 0.0; i < 5.0; i++) {
              float at = i * 1.2566 + h2(vec2(i, vParam)) * 1.1;
              float far = 0.5 + h2(vec2(vParam, i + 3.0)) * 0.36;
              float drop_ = 0.06 + h2(vec2(i + 7.0, vParam)) * 0.13 - length(q - vec2(cos(at), sin(at)) * far);
              // Close ones flow into the pool
              float k = clamp(0.5 + (drop_ - depth) * 4.0, 0.0, 1.0);
              depth = mix(depth, drop_, k) + k * (1.0 - k) * 0.125;
            }
            a = smoothstep(-0.03, 0.13, depth) * 0.92 * rim;
            // Thick in the middle, where the light lies on it as a dull sheen
            float sheen = smoothstep(0.55, 0.85, n2(q * 5.0 + vParam * 23.0)) * smoothstep(0.08, 0.3, depth);
            c *= 0.4 - smoothstep(0.0, 0.35, depth) * 0.16 + sheen * 0.22;
          } else if (vKind < 4.5) {
            // Four chevrons collapse onto the point
            float t = vParam;
            float ang = atan(vQ.y, vQ.x);
            float sector = abs(mod(ang + 0.785, 1.5708) - 0.785);
            float ring = mix(0.92, 0.3, t);
            float chevron = smoothstep(0.42, 0.3, sector) * smoothstep(0.15, 0.09, abs(r - ring - sector * 0.35));
            float line = smoothstep(0.05, 0.02, abs(r - mix(0.75, 0.15, t)));
            a = (chevron + line * 0.55 + smoothstep(0.13, 0.05, r) * 0.8) * (1.0 - t * t);
            c *= 1.6;
          } else if (vKind < 5.5) {
            float edge = smoothstep(0.03 + px, 0.03 - px, abs(r - 0.96));
            float dash = step(0.35, fract(atan(vQ.y, vQ.x) * 3.8197 + uClock * 0.35));
            a = step(r, 0.97) * (0.1 + 0.12 * smoothstep(0.4, 0.97, r)) + edge * (0.35 + 0.65 * dash);
          } else if (vKind < 6.5) {
            vec2 e = 1.0 - abs(vQ); float border = min(e.x, e.y);
            a = 0.3 + smoothstep(0.1, 0.04, border) * 0.5;
            a *= smoothstep(0.0, 0.03, border);
          } else {
            float width = max(0.03 / vRadius, px);
            float dash = smoothstep(0.42, 0.5, abs(fract(atan(vQ.y, vQ.x) * 1.9099 + uClock * 0.4) - 0.5) + 0.22);
            a = smoothstep(width + px, width - px, abs(r - 0.93)) * dash;
          }
          a *= vColor.a * (vKind > 0.5 && vKind < 3.5 ? smoothstep(0.05, 0.6, light) : 1.0);
          if (a < 0.004) discard;
          gl_FragColor = vec4(c, a);
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  begin(time: number): void { this.count = 0; this.clock.value = time; }

  /** Position and radius in tiles. */
  add(kind: Decal, x: number, z: number, radius: number, color: number, alpha = 1, param = 0): void {
    if (this.count >= this.capacity) return;
    const i = this.count++ * 4;
    const reach = Math.min(0.5, radius);
    const h = this.field.heightAt(x, z);
    const sx = (this.field.heightAt(x + reach, z) - this.field.heightAt(x - reach, z)) / (2 * reach);
    const sz = (this.field.heightAt(x, z + reach) - this.field.heightAt(x, z - reach)) / (2 * reach);
    const p = this.place.array as Float32Array;
    p[i] = x; p[i + 1] = h; p[i + 2] = z; p[i + 3] = radius;
    const t = this.tilt.array as Float32Array;
    t[i] = Math.max(-1, Math.min(1, sx)); t[i + 1] = Math.max(-1, Math.min(1, sz)); t[i + 2] = kind; t[i + 3] = param;
    let c = this.cache.get(color);
    if (!c) { c = new Color(color); this.cache.set(color, c); }
    const k = this.color.array as Float32Array;
    k[i] = c.r; k[i + 1] = c.g; k[i + 2] = c.b; k[i + 3] = alpha;
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    for (const a of [this.place, this.tilt, this.color]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4);
      a.needsUpdate = true;
    }
  }
}
