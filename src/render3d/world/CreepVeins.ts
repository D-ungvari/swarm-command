import {
  Color, CustomBlending, DynamicDrawUsage, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, MaxEquation, Mesh, OneFactor,
  OrthographicCamera, PlaneGeometry, RawShaderMaterial, RGFormat, Scene, UnsignedByteType, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { BuildingType, BuildState, Faction, isHatchType, MAP_COLS, MAP_ROWS, TILE_SIZE } from '../../constants';
import { BUILDING, buildingType, buildState, faction, hpCurrent, posX, posY, POSITION } from '../../ecs/components';
import { hasComponents, type World } from '../../ecs/world';
import { memories, structureShown } from '../../systems/Memory';

/** Tiles along a vein that one step of the second channel stands for. */
export const VEIN_LENGTH = 20;
/** Veins run this far past the creep they feed, so that their ends feel their way over open ground. */
const HATCHERY_REACH = 12.9;
const TUMOR_REACH = 10.8;
const STEP = 0.5;
/** Seconds between two looks at who feeds the creep. */
const CHECK = 0.5;
/** Tumors closer than this share their veins. */
const CROWD = 9;
const CLEAR = new Color();

interface Source { x: number; z: number; tumor: boolean }

/** Repeatable random numbers for one plant. */
function stream(seed: number): () => number {
  let s = (Math.imul(seed, 7919) + 13) & 0x7fffffff || 1;
  const next = (): number => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  next(); next();
  return next;
}

/**
 * The great veins of the creep. They grow out of every hatchery and tumor, fork, and thin out toward the rim. Drawn from above into one
 * texture over the whole map, and only when a source comes or goes: red is the height of the vein, green how far its blood has come.
 */
export class CreepVeins {
  private readonly target: WebGLRenderTarget;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new InstancedBufferGeometry();
  private readonly material: RawShaderMaterial;
  /** Both ends of every segment: x, z, half width, length from the source. */
  private from: Float32Array = new Float32Array(0);
  private to: Float32Array = new Float32Array(0);
  private count = 0;
  private wait = 0;
  private known = -1;

  constructor(private readonly renderer: WebGLRenderer, size: number) {
    this.target = new WebGLRenderTarget(size, size, {
      format: RGFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false,
    });
    const quad = new PlaneGeometry(2, 2);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.attributes.position);
    this.allot(4096);
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, depthTest: false, depthWrite: false, transparent: true,
      blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
      uniforms: { uSpan: { value: [MAP_COLS, MAP_ROWS] }, uFinest: { value: (2 * MAP_COLS) / size } },
      vertexShader: /* glsl */`
        precision highp float;
        in vec3 position; in vec4 aFrom; in vec4 aTo; uniform vec2 uSpan; uniform float uFinest;
        out vec2 vP; flat out vec4 vFrom; flat out vec4 vTo;
        void main() {
          vFrom = aFrom; vTo = aTo;
          float w = max(uFinest, max(aFrom.z, aTo.z)) * 1.6;
          vec2 along = aTo.xy - aFrom.xy; float l = max(1e-4, length(along)); along /= l;
          vec2 across = vec2(-along.y, along.x);
          vP = mix(aFrom.xy, aTo.xy, position.x * 0.5 + 0.5) + along * position.x * w + across * position.y * w;
          gl_Position = vec4(vP / uSpan * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        uniform float uFinest; in vec2 vP; flat in vec4 vFrom; flat in vec4 vTo; out vec4 outColor;
        void main() {
          vec2 d = vTo.xy - vFrom.xy;
          float t = clamp(dot(vP - vFrom.xy, d) / max(1e-5, dot(d, d)), 0.0, 1.0);
          float thick = mix(vFrom.z, vTo.z, t);
          // A vein thinner than two texels would break into beads: draw it wider and lower
          float w = max(thick, uFinest);
          float r = length(vP - vFrom.xy - d * t) / w;
          if (r > 1.6) discard;
          // Round back, soft foot; thin veins lie lower
          float h = r < 1.0 ? (1.0 - r * r) * (1.0 - r * r * 0.35) : 0.0;
          outColor = vec4(h * clamp(thick * 6.5, 0.12, 1.0), mix(vFrom.w, vTo.w, t), 0.0, 1.0);
        }`,
    });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.draw();
  }

  get texture(): Texture { return this.target.texture; }

  private allot(segments: number): void {
    const make = (name: string, old: Float32Array): Float32Array => {
      const array = new Float32Array(segments * 4);
      array.set(old);
      this.geometry.setAttribute(name, new InstancedBufferAttribute(array, 4).setUsage(DynamicDrawUsage));
      return array;
    };
    this.geometry.dispose();
    this.from = make('aFrom', this.from);
    this.to = make('aTo', this.to);
  }

  /** Look for hatcheries and tumors now and then, and grow the veins anew when they have changed. */
  update(world: World, dt: number, viewer: number): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = CHECK;
    let sum = 0;
    forEachSource(world, viewer, (eid) => { sum = (sum + Math.imul((posX[eid] | 0) * 8191 + (posY[eid] | 0), 40503)) | 0; });
    if (sum === this.known) return;
    this.known = sum;
    this.count = 0;
    const sources: Source[] = [];
    forEachSource(world, viewer, (eid) => { sources.push({ x: posX[eid] / TILE_SIZE, z: posY[eid] / TILE_SIZE, tumor: buildingType[eid] === BuildingType.CreepTumor }); });
    sources.forEach((source, n) => {
      const near = source.tumor ? sources.filter((other) => other !== source && Math.hypot(other.x - source.x, other.z - source.z) < CROWD) : [];
      if (near.length < 2) this.grow(source.x, source.z, source.tumor); else this.join(source, near, sources, n);
    });
    this.draw();
  }

  /** Veins all round, for a hatchery or a tumor that stands alone. */
  private grow(x: number, z: number, tumor: boolean): void {
    const random = stream(Math.round(x * 131 + z * 17));
    const reach = tumor ? TUMOR_REACH : HATCHERY_REACH;
    const n = tumor ? 7 : 11;
    const start = tumor ? 0.25 : 1.2;
    const turn = random() * 6.28;
    for (let i = 0; i < n; i++) {
      const angle = turn + ((i + (random() - 0.5) * 0.55) / n) * Math.PI * 2;
      this.vein(x, z, x + Math.cos(angle) * start, z + Math.sin(angle) * start, angle, (tumor ? 0.13 : 0.19) * (0.8 + random() * 0.4), reach * (0.88 + random() * 0.14), 0, 0, random);
    }
  }

  /**
   * A tumor among others. Veins all round each of them would close to a net, so it hangs on one thick trunk that comes from the nearest
   * source older than itself, which makes a tree of them all, and sends a few veins of its own to the side where no other tumor stands.
   */
  private join(at: Source, near: readonly Source[], all: readonly Source[], order: number): void {
    const random = stream(Math.round(at.x * 131 + at.z * 17));
    let from: Source | null = null;
    let least = 16;
    for (let k = 0; k < order; k++) {
      const far = Math.hypot(all[k].x - at.x, all[k].z - at.z);
      if (far < least) { least = far; from = all[k]; }
    }
    if (from) this.trunk(from, at, least, random);
    let ax = 0; let az = 0;
    for (const other of near) {
      const far = Math.max(1, Math.hypot(other.x - at.x, other.z - at.z));
      ax -= (other.x - at.x) / far ** 2; az -= (other.z - at.z) / far ** 2;
    }
    const lonely = Math.min(1, Math.hypot(ax, az) * 4);
    const free = Math.atan2(az, ax);
    const n = lonely > 0.45 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const angle = free + (i - (n - 1) / 2) * 0.85 + (random() - 0.5) * 0.4;
      this.vein(at.x, at.z, at.x + Math.cos(angle) * 0.25, at.z + Math.sin(angle) * 0.25, angle, 0.155 * (0.85 + random() * 0.3), TUMOR_REACH * (0.35 + lonely * 0.55), 0, 1, random);
    }
  }

  /** From one source to the next, in a lazy curve. */
  private trunk(from: Source, to: Source, far: number, random: () => number): void {
    const sway = (random() < 0.5 ? -1 : 1) * far * (0.1 + random() * 0.08);
    const nx = -(to.z - from.z) / far; const nz = (to.x - from.x) / far;
    const steps = Math.max(2, Math.ceil(far / STEP));
    const phase = random() * 6;
    let px = from.x; let pz = from.z; let w = 0.24;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const off = Math.sin(t * Math.PI) * sway + Math.sin(t * far * 0.9 + phase) * 0.18 * Math.sin(t * Math.PI);
      const x = from.x + (to.x - from.x) * t + nx * off; const z = from.z + (to.z - from.z) * t + nz * off;
      const next = 0.24 - t * 0.06;
      this.segment(px, pz, w * (0.92 + random() * 0.16), ((t - 1 / steps) * far) / VEIN_LENGTH, x, z, next, (t * far) / VEIN_LENGTH);
      px = x; pz = z; w = next;
    }
  }

  /** One vein from (px, pz) on; `reach` is measured from the source at (x, z). */
  private vein(x: number, z: number, px: number, pz: number, heading: number, width: number, reach: number, length: number, depth: number, random: () => number): void {
    let bend = 0;
    let w = width;
    while (w > 0.022) {
      const far = Math.hypot(px - x, pz - z);
      if (far > reach) return;
      bend = bend * 0.55 + (random() - 0.5) * 0.8;
      // Wander, but away from the source in the long run
      const outward = Math.atan2(pz - z, px - x);
      let off = outward - heading;
      off -= Math.round(off / (Math.PI * 2)) * Math.PI * 2;
      heading += bend + off * (depth === 0 ? 0.2 : 0.07);
      const nx = px + Math.cos(heading) * STEP;
      const nz = pz + Math.sin(heading) * STEP;
      // Thinner toward the rim, with knots
      const next = Math.min(w, width * (1 - (Math.max(0, far - 1) / reach) ** 1.3 * 0.66)) * (0.985 - depth * 0.05);
      this.segment(px, pz, w * (0.9 + random() * 0.2), length / VEIN_LENGTH, nx, nz, next, (length + STEP) / VEIN_LENGTH);
      length += STEP;
      if (depth < 3 && random() < 0.4 - depth * 0.07) {
        const side = random() < 0.5 ? -1 : 1;
        this.vein(x, z, nx, nz, heading + side * (0.55 + random() * 0.5), next * (0.45 + random() * 0.25), Math.min(reach, far + 1.5 + random() * 5), length, depth + 1, random);
        heading -= side * 0.16;
      }
      px = nx; pz = nz; w = next;
    }
  }

  private segment(ax: number, az: number, aw: number, al: number, bx: number, bz: number, bw: number, bl: number): void {
    if (this.count * 4 === this.from.length) this.allot(this.count * 2);
    const o = this.count++ * 4;
    const { from, to } = this;
    from[o] = ax; from[o + 1] = az; from[o + 2] = aw; from[o + 3] = al;
    to[o] = bx; to[o + 1] = bz; to[o + 2] = bw; to[o + 3] = bl;
  }

  private draw(): void {
    this.geometry.attributes.aFrom.needsUpdate = this.geometry.attributes.aTo.needsUpdate = true;
    this.geometry.instanceCount = this.count;
    const { renderer } = this;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    const color = renderer.getClearColor(CLEAR);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(this.scene, this.camera);
    renderer.setClearColor(color, alpha);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** All that feed the creep, or those a side under fog of war sees or remembers. */
function forEachSource(world: World, viewer: number, visit: (eid: number) => void): void {
  for (let eid = 1; eid < world.nextEid; eid++) if (feeds(world, eid) && (viewer === Faction.None || faction[eid] === viewer || structureShown(world, eid))) visit(eid);
  if (viewer !== Faction.None) for (const eid of memories) if (feeds(world, eid)) visit(eid);
}

/** The same sources that spread the creep in systems/CreepSystem.ts. */
function feeds(world: World, eid: number): boolean {
  return hasComponents(world, eid, POSITION | BUILDING) && faction[eid] === Faction.Zerg && hpCurrent[eid] > 0 && buildState[eid] === BuildState.Complete
    && (isHatchType(buildingType[eid]) || buildingType[eid] === BuildingType.CreepTumor);
}
