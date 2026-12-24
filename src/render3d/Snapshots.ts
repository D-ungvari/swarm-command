import {
  Color, HalfFloatType, NoBlending, ShaderMaterial, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Pictures that may be on their way at once: enough for one per frame when the graphics card is two frames behind. */
const SLOTS = 3;

type Receiver = (image: ImageData) => void;

interface Slot { buffer: WebGLBuffer | null; fence: WebGLSync | null; receive: Receiver | null }

/**
 * Takes small square pictures of other scenes with the renderer of the match and hands them to the page as pixels. Nothing waits:
 * a picture arrives a frame or two after it was taken. A renderer of its own would need every model and program a second time.
 */
export class Snapshots {
  private readonly color: WebGLRenderTarget;
  private readonly output: WebGLRenderTarget;
  private readonly develop: ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly gl: WebGL2RenderingContext;
  private readonly slots: Slot[] = [];
  private readonly image: ImageData;
  private readonly bytes: Uint8Array;
  private readonly clearColor = new Color();

  constructor(private readonly renderer: WebGLRenderer, readonly size: number, samples: number) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.color = new WebGLRenderTarget(size, size, { type: HalfFloatType, samples });
    this.output = new WebGLRenderTarget(size, size, { depthBuffer: false });
    this.image = new ImageData(size, size);
    this.bytes = new Uint8Array(this.image.data.buffer);
    for (let i = 0; i < SLOTS; i++) this.slots.push({ buffer: null, fence: null, receive: null });
    this.develop = new ShaderMaterial({
      uniforms: { tDiffuse: { value: this.color.texture } }, blending: NoBlending, depthTest: false, depthWrite: false,
      // Top row first, as the page wants it
      vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        #include <tonemapping_pars_fragment>
        uniform sampler2D tDiffuse; varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 lit = ACESFilmicToneMapping(c.rgb / max(c.a, 1e-4));
          gl_FragColor = vec4(sRGBTransferOETF(vec4(clamp(lit, 0.0, 1.0), 1.0)).rgb, clamp(c.a, 0.0, 1.0));
        }`,
    });
    this.quad = new FullScreenQuad(this.develop);
  }

  /** What scenes are drawn to; decides which programs they need. */
  get target(): WebGLRenderTarget { return this.color; }

  /** Take a picture. False when too many are on their way: try again in the next frame. */
  take(scene: Scene, camera: Camera, receive: Receiver): boolean {
    const slot = this.slots.find((candidate) => candidate.receive === null);
    if (!slot) return false;
    const { renderer, gl } = this;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColor);
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.color);
    renderer.render(scene, camera);
    renderer.setRenderTarget(this.output);
    this.quad.render(renderer);
    slot.buffer ??= gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, slot.buffer);
    // Every time: Chromium reads slowly from storage that is written twice
    gl.bufferData(gl.PIXEL_PACK_BUFFER, this.bytes.length, gl.STREAM_READ);
    gl.readPixels(0, 0, this.size, this.size, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    slot.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    slot.receive = receive;
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.clearColor, alpha);
    return true;
  }

  /** Hand over the pictures that have arrived. Once per frame. */
  deliver(): void {
    const { gl } = this;
    for (const slot of this.slots) {
      const { receive, fence } = slot;
      if (!receive || (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED)) continue;
      slot.receive = slot.fence = null;
      // Without a fence the context is lost, and there is no picture
      if (!fence) continue;
      gl.deleteSync(fence);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, slot.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      receive(this.image);
    }
  }

  dispose(): void {
    for (const { buffer, fence } of this.slots) { this.gl.deleteBuffer(buffer); this.gl.deleteSync(fence); }
    this.slots.length = 0;
    this.color.dispose();
    this.output.dispose();
    this.develop.dispose();
    this.quad.dispose();
  }
}
