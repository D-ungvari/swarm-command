import {
  DataTexture, FloatType, RedFormat,
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, type IUniform,
} from 'three';
import { FIELD_RESOLUTION, TERRAIN_MARGIN, type TerrainField } from '../world/TerrainField';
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
  /** Filled disc with rotating dashes, for ability areas. `param` 1 takes most of the filling out, for one that lies over units. */
  Area = 5,
  /** Square tile for building placement. */
  Tile = 6,
  /** Dashed ring, hovered unit. */
  Hover = 7,
  /** Pale threads that run outwards over the ground. The whole part of `param` is a seed, the rest how far they have got. */
  Web = 8,
  /** Thick smoke that lies on the ground and rolls. Its rim is where the effect ends, at `CLOUD_RIM` of the radius. */
  Cloud = 9,
}
export const CLOUD_RIM = 0.88;

/** Flat markings laid on the terrain, rebuilt every frame. */
export class GroundDecals {
  readonly mesh: Mesh;
  private readonly place: InstancedBufferAttribute;
  private readonly kind: InstancedBufferAttribute;
  private readonly color: InstancedBufferAttribute;
  private readonly geometry: InstancedBufferGeometry;
  private readonly clock: IUniform<number> = { value: 0 };
  private readonly cache = new Map<number, Color>();
  private count = 0;

  constructor(field: TerrainField, uniforms: SharedUniforms, private readonly capacity = 3000) {
    // Fine enough to bend over the ground, whose own grid is a quarter of a tile
    const quad = new PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2);
    const relief = new DataTexture(field.heights, field.size, field.size, RedFormat, FloatType);
    relief.needsUpdate = true;
    this.geometry = new InstancedBufferGeometry();
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.attributes.position);
    const make = (): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.place = make();
    this.kind = make();
    this.color = make();
    this.geometry.setAttribute('aPlace', this.place);
    this.geometry.setAttribute('aKind', this.kind);
    this.geometry.setAttribute('aColor', this.color);
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uClock: this.clock, uFog: uniforms.uFog, uMapSize: uniforms.uMapSize, uRelief: { value: relief } },
      // The numbers of a decal are flat: interpolated they differ in the last digit from line to line, which the random function turns into combs
      vertexShader: /* glsl */`
        attribute vec4 aPlace; attribute vec4 aKind; attribute vec4 aColor;
        varying vec2 vQ; varying vec4 vColor; flat varying float vKind; flat varying float vRadius; flat varying float vParam; varying vec2 vTile;
        uniform highp sampler2D uRelief;
        float ground(vec2 tile) {
          ivec2 last = textureSize(uRelief, 0) - 2;
          vec2 at = max(vec2(0.0), (tile + ${TERRAIN_MARGIN.toFixed(1)}) * ${FIELD_RESOLUTION.toFixed(1)});
          ivec2 i = min(ivec2(at), last); vec2 f = min(at - vec2(i), 1.0);
          return mix(mix(texelFetch(uRelief, i, 0).r, texelFetch(uRelief, i + ivec2(1, 0), 0).r, f.x),
            mix(texelFetch(uRelief, i + ivec2(0, 1), 0).r, texelFetch(uRelief, i + ivec2(1, 1), 0).r, f.x), f.y);
        }
        void main() {
          vQ = position.xz; vColor = aColor; vKind = floor(aKind.x + 0.5); vParam = aKind.y; vRadius = aPlace.w;
          vec3 p = aPlace.xyz + vec3(position.x, 0.0, position.z) * aPlace.w;
          p.y = ground(p.xz) + 0.03;
          vTile = p.xz;
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          // Between its corners the ground may still rise above a large one: tested as if it were a little nearer
          vec4 nearer = projectionMatrix * vec4(view.xy, view.z + max(aKind.z, min(0.12, aPlace.w * 0.05)), 1.0);
          gl_Position.z = nearer.z / nearer.w * gl_Position.w;
        }`,
      fragmentShader: /* glsl */`
        ${FOG_GLSL}
        uniform float uClock;
        varying vec2 vQ; varying vec4 vColor; flat varying float vKind; flat varying float vRadius; flat varying float vParam; varying vec2 vTile;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        // Distance to the nearest border between irregular cells
        float cells(vec2 p) {
          vec2 i = floor(p), f = fract(p); float near = 9.0, next = 9.0;
          for (float y = -1.0; y <= 1.0; y++) for (float x = -1.0; x <= 1.0; x++) {
            vec2 o = vec2(x, y); float d = length(o + vec2(h2(i + o), h2(i + o + 57.0)) - f);
            if (d < near) { next = near; near = d; } else next = min(next, d);
          }
          return next - near;
        }
        void main() {
          float r = length(vQ);
          float px = fwidth(r) + 1e-5;
          // Ragged shapes end before the edge of their square
          float rim = smoothstep(1.0, 0.82, r);
          vec3 c = vColor.rgb; float a = 0.0;
          float light = fogOfWar(vTile);
          if (vKind < 0.5) {
            // Selection: a fine ring of dots, as many as fit round it
            float width = max(0.018 / vRadius, px * 0.9);
            float d = abs(r - 0.93);
            float dots = max(10.0, floor(6.2832 * 0.93 * vRadius / 0.17));
            float along = abs(fract(atan(vQ.y, vQ.x) / 6.2832 * dots) - 0.5);
            a = smoothstep(width + px, width - px, d) * smoothstep(0.34, 0.22, along) * 0.75;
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
            a = step(r, 0.97) * (0.1 + 0.12 * smoothstep(0.4, 0.97, r)) * (1.0 - 0.6 * vParam) + edge * (0.35 + 0.65 * dash);
          } else if (vKind < 6.5) {
            vec2 e = 1.0 - abs(vQ); float border = min(e.x, e.y);
            a = 0.3 + smoothstep(0.1, 0.04, border) * 0.5;
            a *= smoothstep(0.0, 0.03, border);
          } else if (vKind > 8.5) {
            // Two layers of smoke turn against each other; lit from the upper left, so that it has a body
            float t = uClock * 0.32 + vParam * 40.0;
            float spin = uClock * 0.07 + vParam * 6.0;
            vec2 q = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * vQ * vRadius;
            vec2 w = vec2(n2(q * 1.1 + vec2(t, vParam * 9.0)), n2(q * 1.1 + vec2(4.7, -t)));
            vec2 k = q * 1.35 + w * 2.0;
            float n = n2(k + t * 0.4) * 0.62 + n2(k * 2.3 - t * 0.6) * 0.38;
            vec2 sun = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * vec2(-0.16, -0.2);
            float lit = n - (n2(k + sun * 1.35 + t * 0.4) * 0.62 + n2((k + sun * 1.35) * 2.3 - t * 0.6) * 0.38);
            float edge = r / ${CLOUD_RIM.toFixed(2)} + (n - 0.5) * 0.2;
            a = smoothstep(1.06, 0.93, edge) * (0.8 + 0.18 * n);
            // The crest at the rim is lighter: there the danger ends
            c *= 0.3 + 0.9 * smoothstep(0.35, 0.8, n) + lit * 1.7 + 1.5 * smoothstep(0.76, 0.95, edge);
          } else if (vKind > 7.5) {
            float grown = fract(vParam);
            float seed = floor(vParam) * 7.31;
            vec2 q = vQ * vRadius;
            float n = n2(q * 1.7 + seed);
            float front = grown * 1.12 - r - (n - 0.5) * 0.1;
            float reach = smoothstep(0.0, 0.1, front);
            q += (vec2(n2(q * 1.9 + seed), n2(q * 1.9 - seed)) - 0.5) * 0.7;
            q += (vec2(n2(q * 5.3 + seed), n2(q * 5.3 - seed)) - 0.5) * 0.26;
            // Strands between knots, and finer ones between those; thick where it came down
            float strand = 0.085 * (1.25 - r * 0.7);
            float web = smoothstep(strand + px * 2.0, strand * 0.3, cells(q * 1.25 + seed));
            web = max(web, 0.62 * smoothstep(0.1, 0.02, cells(q * 3.3 - seed)) * smoothstep(0.3, 0.55, n));
            // Its outermost thread shows how far it holds
            web = max(web, 0.8 * smoothstep(0.03, 0.012, abs(r - 0.93 + (n - 0.5) * 0.05)));
            float felt = smoothstep(0.85, 0.0, r + n * 0.4);
            a = max(web * 0.92, 0.1 + felt * 0.5) * reach * rim;
            c *= mix(0.5, 1.0, web);
          } else {
            float width = max(0.03 / vRadius, px);
            float dash = smoothstep(0.42, 0.5, abs(fract(atan(vQ.y, vQ.x) * 1.9099 + uClock * 0.4) - 0.5) + 0.22);
            a = smoothstep(width + px, width - px, abs(r - 0.93)) * dash;
          }
          a *= vColor.a * (vKind > 0.5 && vKind < 3.5 || vKind > 7.5 ? smoothstep(0.05, 0.6, light) : 1.0);
          if (a < 0.004) discard;
          gl_FragColor = vec4(c, a);
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  begin(time: number): void { this.count = 0; this.clock.value = time; }

  /** Position and radius in tiles. `over`: shows through whatever stands on it up to this height, for signs that an army must not hide. */
  add(kind: Decal, x: number, z: number, radius: number, color: number, alpha = 1, param = 0, over = 0): void {
    if (this.count >= this.capacity) return;
    const i = this.count++ * 4;
    const p = this.place.array as Float32Array;
    p[i] = x; p[i + 2] = z; p[i + 3] = radius;
    const t = this.kind.array as Float32Array;
    t[i] = kind; t[i + 1] = param; t[i + 2] = over;
    let c = this.cache.get(color);
    if (!c) { c = new Color(color); this.cache.set(color, c); }
    const k = this.color.array as Float32Array;
    k[i] = c.r; k[i + 1] = c.g; k[i + 2] = c.b; k[i + 3] = alpha;
  }

  /** The dark under a body. There is one for every body in every frame: small enough to be inlined, so that its numbers make no garbage. */
  contact(x: number, z: number, radius: number, alpha: number): void {
    if (this.count >= this.capacity) return;
    const i = this.count++ * 4;
    const place = this.place.array;
    place[i] = x; place[i + 2] = z; place[i + 3] = radius;
    this.kind.array[i] = Decal.Contact;
    this.kind.array[i + 2] = 0;
    this.color.array[i + 3] = alpha;
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    for (const a of [this.place, this.kind, this.color]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4);
      a.needsUpdate = true;
    }
  }
}
