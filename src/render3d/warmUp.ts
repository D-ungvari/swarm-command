import type { Camera, Scene, WebGLRenderer } from 'three';

/** Longest wait for the graphics card. Then the match starts anyway and its first frames are slow, as they would be without a warm-up. */
const PATIENCE = 20000;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Compile what the scene shows now, without holding up the page. The render target must be the one the scene is drawn to, because it
 * decides which programs are made.
 */
export async function compileScene(renderer: WebGLRenderer, scene: Scene, camera: Camera): Promise<void> {
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await Promise.race([renderer.compileAsync(scene, camera), pause(PATIENCE)]);
  else renderer.compile(scene, camera);
  // The first question to a program waits for all work before it, so ask while there is none
  for (const program of renderer.info.programs ?? []) program.getUniforms();
}

/** Resolves when the graphics card has done all it was given so far. Many compile a program only when something is drawn with it. */
export async function graphicsIdle(renderer: WebGLRenderer): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  gl.flush();
  const giveUp = performance.now() + PATIENCE;
  while (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < giveUp) await pause(10);
  gl.deleteSync(fence);
}
