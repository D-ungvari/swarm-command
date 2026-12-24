import { Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer, Color } from 'three';
import { Faction } from '../constants';
import type { AnimState } from './kit';
import { Lighting, NEUTRAL_RIG } from './Lighting';
import { getModel, PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS, type ModelFactory } from './models';
import { ModelField } from './ModelField';
import { teamColor } from './TeamColors';
import { createDetailTextures, createUnitDepthMaterial, createUnitMaterial, type SharedUniforms } from './UnitMaterial';

/**
 * Development page that renders a contact sheet of one model. URL parameters:
 *   model  unit:<id> | structure:<id> | prop:<name>
 *   poses  comma list of idle,walk,attack,alt,work,cargo,death,build,busy,game (default idle)
 *   t      seconds, frozen when given
 */
const params = new URLSearchParams(location.search);
const [kind, id] = (params.get('model') ?? 'unit:2').split(':');
const poses = (params.get('poses') ?? 'idle').split(',');
const frozen = params.get('t') === null ? null : Number(params.get('t'));

const factory: ModelFactory | undefined = kind === 'unit' ? UNIT_MODELS[Number(id)]
  : kind === 'structure' ? STRUCTURE_MODELS[Number(id)] : PROP_MODELS[id];
if (!factory) throw new Error(`No model for ${kind}:${id}`);
const start = performance.now();
const model = getModel(factory);
const buildMs = performance.now() - start;

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);
const scene = new Scene();
scene.background = new Color(0x2a2f36);
const lighting = new Lighting(scene, renderer, NEUTRAL_RIG, 2048);
const ground = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x5b5a50, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);
const textures = createDetailTextures();
const uniforms: SharedUniforms = {
  uBones: { value: null }, uDetail: { value: textures.detail }, uDetailSlope: { value: textures.slope }, uTime: { value: 0 }, uFog: { value: null }, uMapSize: { value: 128 },
};
const field = new ModelField(uniforms, createUnitMaterial(uniforms), createUnitDepthMaterial(uniforms));
scene.add(field.group);
const zergIds = new Set([10, 11, 12, 13, 14, 15, 16, 17, 24, 25, 26, 27, 28, 29, 33, 34, 35]);
const isZerg = kind === 'unit' ? zergIds.has(Number(id)) : kind === 'structure' && Number(id) >= 30 && Number(id) !== 44 && Number(id) !== 40;
const team = teamColor(isZerg ? Faction.Zerg : Faction.Terran);

const base = (time: number): AnimState => ({
  time, seed: 0.3, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, combat: 0, aim: 0, alt: 0, work: 0, cargo: 0,
  death: 0, build: 1, busy: 0, health: 1,
});
function stateFor(pose: string, time: number): AnimState {
  const s = base(time);
  switch (pose) {
    case 'walk': s.move = 1; s.stride = time * 2.5; break;
    case 'attack': s.combat = 1; s.sinceAttack = time % 1; break;
    case 'alt': s.alt = 1; break;
    case 'altattack': s.alt = 1; s.combat = 1; s.sinceAttack = time % 1; break;
    case 'work': s.work = 1; break;
    case 'cargo': s.cargo = 1; s.move = 1; s.stride = time * 2.5; break;
    case 'death': s.death = Math.min(1, (time % 1.4) / 1.1); break;
    case 'build': s.build = (time % 4) / 4; break;
    case 'busy': s.busy = 1; break;
  }
  return s;
}

const span = Math.max(model.meta.radius * 2.3, model.meta.height * 1.15);
const camera = new PerspectiveCamera(28, 1, 0.1, 200);
function frame(): void {
  const width = innerWidth;
  const height = innerHeight;
  renderer.setSize(width, height);
  renderer.setScissorTest(true);
  const time = frozen ?? performance.now() / 1000;
  uniforms.uTime.value = time;
  // Each pose is a column: three-quarter close-up above, RTS camera angle below
  const columnWidth = width / poses.length;
  poses.forEach((pose, i) => {
    for (const row of [0, 1]) {
      field.begin();
      const y = model.meta.hover ?? 0;
      const state = stateFor(pose, time);
      const clipY = state.build < 1 ? state.build * model.meta.height * 1.02 : undefined;
      field.add(model, state, 0, y, 0, row === 0 ? 0.65 : kind === 'unit' ? 2.6 : 0, { team, clipY });
      field.end();
      const h = row === 0 ? height * 0.62 : height * 0.38;
      camera.aspect = columnWidth / h;
      const elevation = row === 0 ? 0.42 : 0.98;
      const distance = (span / Math.min(1, camera.aspect)) / (2 * Math.tan((camera.fov * Math.PI) / 360)) * (row === 0 ? 1.12 : 1.35);
      const lookY = y + model.meta.height * 0.45 * (y > 0 ? 0 : 1);
      camera.position.set(0, lookY + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
      camera.lookAt(0, lookY, 0);
      camera.updateProjectionMatrix();
      lighting.follow(0, 0, Math.max(3, span * 1.5 + y));
      renderer.setViewport(i * columnWidth, row === 0 ? height * 0.38 : 0, columnWidth, h);
      renderer.setScissor(i * columnWidth, row === 0 ? height * 0.38 : 0, columnWidth, h);
      renderer.render(scene, camera);
    }
  });
  (window as unknown as { viewerReady: boolean }).viewerReady = true;
  if (frozen === null) requestAnimationFrame(frame);
}
const stats = model.stats;
document.getElementById('info')!.textContent =
  `${kind}:${id}  ${stats.triangles} tris  ${stats.vertices} verts  ${stats.parts} parts  built in ${buildMs.toFixed(0)} ms\n${poses.join(' | ')}`;
frame();
