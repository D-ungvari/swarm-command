import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, ShaderMaterial, DoubleSide, type IUniform } from 'three';
import type { TerrainField } from '../world/TerrainField';

const MAX_SEGMENTS = 5000;

/** Ribbons that follow the terrain: rally lines, queued orders, weapon ranges. Rebuilt every frame. */
export class GroundLines {
  readonly mesh: Mesh;
  private readonly position = new BufferAttribute(new Float32Array(MAX_SEGMENTS * 4 * 3), 3);
  private readonly color = new BufferAttribute(new Float32Array(MAX_SEGMENTS * 4 * 4), 4);
  private readonly along = new BufferAttribute(new Float32Array(MAX_SEGMENTS * 4 * 3), 3);
  private readonly geometry = new BufferGeometry();
  private readonly clock: IUniform<number> = { value: 0 };
  private readonly cache = new Map<number, Color>();
  private count = 0;
  /** Of the segment in work: x and z of both ends, half the width there as a vector, and how far along the line they are. */
  private readonly ends = new Float64Array(10);

  constructor(private readonly field: TerrainField) {
    const index = new Uint16Array(MAX_SEGMENTS * 6);
    for (let i = 0; i < MAX_SEGMENTS; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    this.geometry.setIndex(new BufferAttribute(index, 1));
    for (const [name, a] of [['position', this.position], ['aColor', this.color], ['aAlong', this.along]] as const) {
      a.setUsage(DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
    }
    this.mesh = new Mesh(this.geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      uniforms: { uClock: this.clock },
      vertexShader: `attribute vec4 aColor; attribute vec3 aAlong; varying vec4 vColor; varying vec3 vAlong;
        void main() { vColor = aColor; vAlong = aAlong; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uClock; varying vec4 vColor; varying vec3 vAlong;
        void main() {
          float edge = 1.0 - abs(vAlong.y);
          // A negative length is a row of dashes that stands still
          float dash = vAlong.z == 0.0 ? 1.0 : smoothstep(0.42, 0.5, abs(fract(vAlong.x / abs(vAlong.z) - (vAlong.z > 0.0 ? uClock * 1.2 : 0.0)) - 0.5) + 0.18);
          float a = vColor.a * smoothstep(0.0, 0.6, edge) * dash;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor.rgb * 1.3, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  begin(time: number): void { this.count = 0; this.clock.value = time; }

  /** Straight line in tiles; `dash` is the dash length, 0 for solid. */
  line(x0: number, z0: number, x1: number, z1: number, color: number, alpha = 0.8, width = 0.07, dash = 0): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 0.02) return;
    const steps = Math.max(1, Math.ceil(length / 0.8));
    const nx = (-(z1 - z0) / length) * width * 0.5;
    const nz = ((x1 - x0) / length) * width * 0.5;
    const e = this.ends;
    for (let i = 0; i < steps; i++) {
      const a = i / steps;
      const b = (i + 1) / steps;
      e[0] = x0 + (x1 - x0) * a; e[1] = z0 + (z1 - z0) * a; e[2] = x0 + (x1 - x0) * b; e[3] = z0 + (z1 - z0) * b;
      e[4] = e[6] = nx; e[5] = e[7] = nz; e[8] = a * length; e[9] = b * length;
      this.segment(color, alpha, dash);
    }
  }

  /** `height` lifts the circle off the terrain to a fixed level, for flyers. */
  circle(x: number, z: number, radius: number, color: number, alpha = 0.7, width = 0.07, dash = 0, height?: number): void {
    const steps = Math.min(96, Math.max(48, Math.round(radius * 12)));
    const w = width * 0.5;
    const e = this.ends;
    e[0] = x + radius; e[1] = z; e[4] = w; e[5] = 0; e[8] = 0;
    for (let i = 1; i <= steps; i++) {
      const b = (i / steps) * Math.PI * 2;
      const c = Math.cos(b);
      const s = Math.sin(b);
      e[2] = x + c * radius; e[3] = z + s * radius; e[6] = c * w; e[7] = s * w; e[9] = b * radius;
      this.segment(color, alpha, dash, height);
      e[0] = e[2]; e[1] = e[3]; e[4] = e[6]; e[5] = e[7]; e[8] = e[9];
    }
  }

  /** From and to, as they stand in `ends`: handing over so many numbers one by one would make garbage. */
  private segment(color: number, alpha: number, dash: number, height?: number): void {
    if (this.count >= MAX_SEGMENTS) return;
    const { ends } = this;
    let c = this.cache.get(color);
    if (!c) { c = new Color(color); this.cache.set(color, c); }
    const position = this.position.array as Float32Array;
    const colors = this.color.array as Float32Array;
    const along = this.along.array as Float32Array;
    let v = this.count++ * 4;
    for (let end = 0; end < 2; end++) {
      const x = ends[end * 2];
      const z = ends[end * 2 + 1];
      const nx = ends[4 + end * 2];
      const nz = ends[5 + end * 2];
      const y = height ?? this.field.heightAt(x, z) + 0.05;
      for (let side = -1; side <= 1; side += 2, v++) {
        position[v * 3] = x + nx * side; position[v * 3 + 1] = y; position[v * 3 + 2] = z + nz * side;
        colors[v * 4] = c.r; colors[v * 4 + 1] = c.g; colors[v * 4 + 2] = c.b; colors[v * 4 + 3] = alpha;
        along[v * 3] = ends[8 + end]; along[v * 3 + 1] = side; along[v * 3 + 2] = dash;
      }
    }
  }

  end(): void {
    this.geometry.setDrawRange(0, this.count * 6);
    this.mesh.visible = this.count > 0;
    for (const a of [this.position, this.color, this.along]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4 * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
