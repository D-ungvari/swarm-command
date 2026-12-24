import { Color, HalfFloatType, Scene, Vector2, WebGLRenderer, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Lod } from './kit/lod';
import { getQualitySetting, type QualityLevel, type QualitySetting } from './quality';
import { Shading } from './UnitMaterial';
import { compileScene, graphicsIdle } from './warmUp';
import type { WorldCamera } from './WorldCamera';

export interface QualityProfile {
  pixelRatio: number;
  shadowSize: number;
  samples: number;
  bloom: boolean;
  textureSize: number;
  /** Scenery density multiplier. */
  scenery: number;
  /** Detail of unit and structure models. */
  lod: Lod;
  shading: Shading;
}

const PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { pixelRatio: 0.75, shadowSize: 1024, samples: 0, bloom: false, textureSize: 512, scenery: 0.5, lod: Lod.Light, shading: Shading.Light },
  medium: { pixelRatio: 1, shadowSize: 2048, samples: 2, bloom: true, textureSize: 1024, scenery: 0.8, lod: Lod.Medium, shading: Shading.Medium },
  high: { pixelRatio: 1.5, shadowSize: 4096, samples: 4, bloom: true, textureSize: 1024, scenery: 1, lod: Lod.Medium, shading: Shading.Full },
  ultra: { pixelRatio: 2, shadowSize: 4096, samples: 4, bloom: true, textureSize: 2048, scenery: 1, lod: Lod.Full, shading: Shading.Full },
};

/** Tone mapping, colour grade and vignette in one pass. */
const GRADE_SHADER = {
  uniforms: { tDiffuse: { value: null }, uResolution: { value: new Vector2(1, 1) }, uDanger: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uResolution; uniform float uDanger;
    varying vec2 vUv;
    void main() {
      vec2 texel = 1.0 / uResolution;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // Mild local sharpening on a compressed signal, so highlights do not ring
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb
             + texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 cc = c / (1.0 + c), nn = (n * 0.25) / (1.0 + n * 0.25);
      cc = clamp(cc + (cc - nn) * 0.32, 0.0, 0.985);
      c = cc / (1.0 - cc);
      c = ACESFilmicToneMapping(c);
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, 1.02);
      c = mix(c * vec3(0.94, 0.99, 1.08), c * vec3(1.04, 1.0, 0.95), smoothstep(0.05, 0.6, luma));
      vec2 q = vUv - 0.5;
      float vignette = 1.0 - smoothstep(0.42, 0.95, length(q * vec2(1.05, 1.0))) * 0.42;
      c *= vignette;
      c += vec3(0.35, 0.0, 0.0) * uDanger * smoothstep(0.35, 0.8, length(q));
      gl_FragColor = vec4(sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb, 1.0);
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    }`,
};

/** Owns the WebGL context, the frame graph and quality scaling. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly profile: QualityProfile;
  readonly level: QualityLevel;
  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private readonly adaptive: boolean;
  private resolutionScale = 1;
  private slowFrames = 0;
  private fastFrames = 0;
  private width = 1;
  private height = 1;

  constructor(private readonly view: WorldCamera, setting: QualitySetting = getQualitySetting()) {
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.adaptive = setting === 'auto';
    this.level = setting === 'auto' ? this.detect() : setting;
    this.profile = PROFILES[this.level];
    this.renderer.info.autoReset = false;
  }

  /** Software rasterisers and weak integrated chips start low; everything else starts high and adapts. */
  private detect(): QualityLevel {
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
    if (/mali|adreno|powervr|intel(?!.*arc)/i.test(name)) return 'medium';
    return 'high';
  }

  get canvas(): HTMLCanvasElement { return this.renderer.domElement; }

  setBackground(hex: number): void { this.scene.background = new Color(hex).multiplyScalar(0.12); }

  private get pixelRatio(): number { return Math.min(devicePixelRatio || 1, this.profile.pixelRatio) * this.resolutionScale; }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.view.resize(this.width, this.height);
    this.applySize();
  }

  private applySize(): void {
    const ratio = this.pixelRatio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    if (!this.composer) this.createComposer();
    this.composer!.setPixelRatio(ratio);
    this.composer!.setSize(this.width, this.height);
    this.grade!.uniforms.uResolution.value.set(this.width * ratio, this.height * ratio);
  }

  private createComposer(): void {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: this.profile.samples });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.view.camera));
    if (this.profile.bloom) {
      const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.42, 0.55, 1.05);
      // One runaway highlight must not wash out half the screen
      bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace('65504.0', '9.0');
      this.composer.addPass(bloom);
    }
    this.grade = new ShaderPass(GRADE_SHADER);
    this.composer.addPass(this.grade);
  }

  /** Red screen edge while the player's base is under fire, 0..1. */
  setDanger(amount: number): void { if (this.grade) this.grade.uniforms.uDanger.value = amount; }

  render(frameMs: number): void {
    this.renderer.info.reset();
    this.composer?.render();
    if (this.adaptive) this.adapt(frameMs);
  }

  /**
   * Draw one tiny picture of what is in the scene now, so that every program is compiled before the match and not in its first frame.
   * Resolves when that is done; the page goes on in the meantime. Set the size afterwards.
   */
  async warmUp(): Promise<void> {
    this.resize(64, 36);
    this.renderer.setRenderTarget(this.composer!.readBuffer);
    await compileScene(this.renderer, this.scene, this.view.camera);
    this.renderer.setRenderTarget(null);
    this.composer!.render();
    await graphicsIdle(this.renderer);
  }

  /** Trade resolution for frame rate when the GPU cannot keep up, and take it back when it can. */
  private adapt(frameMs: number): void {
    if (frameMs > 200) return;
    if (frameMs > 21) { this.slowFrames++; this.fastFrames = 0; } else { this.fastFrames++; this.slowFrames = Math.max(0, this.slowFrames - 1); }
    if (this.slowFrames > 45 && this.resolutionScale > 0.55) {
      this.resolutionScale = Math.max(0.55, this.resolutionScale - 0.12);
      this.slowFrames = 0;
      this.applySize();
    } else if (this.fastFrames > 900 && this.resolutionScale < 1) {
      this.resolutionScale = Math.min(1, this.resolutionScale + 0.08);
      this.fastFrames = 0;
      this.applySize();
    }
  }

  dispose(): void {
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
