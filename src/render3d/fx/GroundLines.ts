import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, ShaderMaterial, DoubleSide, type IUniform } from 'three';
import type { TerrainField } from '../world/TerrainField';

const MAX_SEGMENTS = 3000;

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
          float dash = vAlong.z > 0.0 ? smoothstep(0.42, 0.5, abs(fract(vAlong.x / vAlong.z - uClock * 1.2) - 0.5) + 0.18) : 1.0;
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
    for (let i = 0; i < steps; i++) {
      const a = i / steps;
      const b = (i + 1) / steps;
      this.segment(x0 + (x1 - x0) * a, z0 + (z1 - z0) * a, x0 + (x1 - x0) * b, z0 + (z1 - z0) * b, nx, nz, nx, nz, a * length, b * length, color, alpha, dash);
    }
  }

  /** `height` lifts the circle off the terrain to a fixed level, for flyers. */
  circle(x: number, z: number, radius: number, color: number, alpha = 0.7, width = 0.07, dash = 0, height?: number): void {
    const steps = Math.min(96, Math.max(24, Math.round(radius * 9)));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const b = ((i + 1) / steps) * Math.PI * 2;
      const w = width * 0.5;
      this.segment(x + Math.cos(a) * radius, z + Math.sin(a) * radius, x + Math.cos(b) * radius, z + Math.sin(b) * radius,
        Math.cos(a) * w, Math.sin(a) * w, Math.cos(b) * w, Math.sin(b) * w, a * radius, b * radius, color, alpha, dash, height);
    }
  }

  private segment(
    x0: number, z0: number, x1: number, z1: number, nx0: number, nz0: number, nx1: number, nz1: number,
    from: number, to: number, color: number, alpha: number, dash: number, height?: number,
  ): void {
    if (this.count >= MAX_SEGMENTS) return;
    const v = this.count++ * 4;
    const y0 = height ?? this.field.heightAt(x0, z0) + 0.05;
    const y1 = height ?? this.field.heightAt(x1, z1) + 0.05;
    this.position.setXYZ(v, x0 - nx0, y0, z0 - nz0);
    this.position.setXYZ(v + 1, x0 + nx0, y0, z0 + nz0);
    this.position.setXYZ(v + 2, x1 - nx1, y1, z1 - nz1);
    this.position.setXYZ(v + 3, x1 + nx1, y1, z1 + nz1);
    let c = this.cache.get(color);
    if (!c) { c = new Color(color); this.cache.set(color, c); }
    for (let k = 0; k < 4; k++) {
      this.color.setXYZW(v + k, c.r, c.g, c.b, alpha);
      this.along.setXYZ(v + k, k < 2 ? from : to, k % 2 === 0 ? -1 : 1, dash);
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
