import { CanvasTexture, Color, CylinderGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { Faction, UnitType } from '../../constants';
import type { AnimState, ModelFactory } from '../kit';
import { blow } from '../kit/anim';
import { Lod, simplifierReady } from '../kit/lod';
import { modelPool } from '../modelPool';
import { STRUCTURE_RIM } from '../entityModels';
import { Lighting, NEUTRAL_RIG } from '../Lighting';
import { getModel, PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from '../models';
import { ZERG_AIR } from '../models/groups/zergAir';
import { ZERG_GROUND } from '../models/groups/zergGround';
import { ZERG_PROPS } from '../models/groups/zergProps';
import { ZERG_STRUCTURES } from '../models/groups/zergStructures';
import { ModelField } from '../ModelField';
import { teamColor } from '../TeamColors';
import { createSharedUniforms, createUnitDepthMaterial, createUnitMaterial, type Shading } from '../UnitMaterial';
import { THEMES } from '../world/themes';
import { label } from './labels';
import { describeGait, describeReach, measureGait, measureReach } from './measure';
import { type Facts, factsOf, momentsOf, parsePose, stateAt, type Subject } from './poses';

const params = new URLSearchParams(location.search);
const lineup = params.get('lineup');
const request = params.get('model') ?? 'unit:2';
const poses = (params.get('poses') ?? 'idle').split(',').filter((pose) => pose !== '');
const strip = params.get('strip');
const frozen = params.get('t') === null ? (strip ? 0 : null) : Number(params.get('t'));
const zoom = Number(params.get('zoom') ?? 1) || 1;
const lookAt = params.get('at')?.split(',').map(Number);
const theme = params.get('theme');
const rig = theme && theme in THEMES ? THEMES[theme as keyof typeof THEMES].light : NEUTRAL_RIG;

const GAME_PITCH = (56 * Math.PI) / 180;
const GAME_PIXELS_PER_TILE = 64;
/** Yaw of the model and height angle of the camera. */
const VIEWS: Record<string, readonly [number, number]> = {
  front: [0.65, 0.42], back: [0.65 + Math.PI, 0.42], left: [-Math.PI / 2, 0.2], right: [Math.PI / 2, 0.2], top: [0, 1.5], under: [0.65, -0.35],
};
const view = params.get('view') ?? (strip ? 'right' : 'front');
const [closeYaw, closePitch] = VIEWS[view] ?? [((Number(view) || 0) * Math.PI) / 180, 0.42];

function find(kind: string, id: string): Subject {
  const factory: ModelFactory | undefined = kind === 'unit' ? UNIT_MODELS[Number(id)]
    : kind === 'structure' ? STRUCTURE_MODELS[Number(id)] : PROP_MODELS[id];
  if (!factory) throw new Error(`No model for ${kind}:${id}`);
  const zerg = [ZERG_GROUND, ZERG_AIR, ZERG_STRUCTURES, ZERG_PROPS].some((group) => Object.values(group).includes(factory));
  const model = getModel(factory);
  if (kind === 'structure') model.rim = STRUCTURE_RIM;
  return { kind, id, model, zerg };
}

// Pictures need every detail level at once
modelPool.active = false;
await simplifierReady;
const start = performance.now();
const isSheet = lineup !== null || request.startsWith('sheet:');
const subjects = lineup !== null
  ? lineup.split(',').map((name) => { const [kind, id = ''] = name.split(':'); return find(kind, id); })
  : (isSheet ? request.slice(6) : request).split(';').flatMap((group) => {
    const [kind, ids = ''] = group.split(':');
    return ids.split(',').map((id) => find(kind, id));
  });
const buildMs = performance.now() - start;

const factsFor = ({ kind, id, model }: Subject, form = false): Facts => {
  // As EntityRenderer.ts counts it: TURN_STEP and WIDE_STANCE
  const facts = { ...factsOf(kind, id, form), turnStep: kind === 'unit' && Number(id) === UnitType.Lurker ? 0.77 : model.meta.radius * 0.6 };
  return params.has('speed') ? { ...facts, speed: Number(params.get('speed')) } : facts;
};
const alternate = (pose: string): boolean => pose.startsWith('alt');
const first = subjects[0];
const measuring = !isSheet && first.kind === 'unit' && params.get('measure') !== '0';
const firstFacts = factsFor(first, alternate(strip ?? poses[0]));
const gaitPose = strip === 'cargo' ? 'cargo' : alternate(strip ?? '') ? 'altwalk' : 'walk';
const gait = measuring && (strip === null || /walk|cargo/.test(strip)) ? measureGait(first.model, firstFacts, gaitPose) : null;
/** Without feet to go by: about one body length. */
const strideLength = gait && gait.strideLength > 0 ? gait.strideLength : Math.max(0.6, first.model.meta.radius * 2);

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);
const scene = new Scene();
scene.background = new Color(0x2a2f36);
const lighting = new Lighting(scene, renderer, rig, isSheet ? 4096 : 2048);
const GROUND = 400;
const ground = new Mesh(new PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x5b5a50, roughness: 0.95 }));
ground.receiveShadow = true;
if (strip) {
  // Lines every half tile that lie still while the unit walks over them
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#5b5a50'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#4e4d45'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(GROUND, GROUND);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  ground.material.map = texture;
  ground.material.color.set(0xffffff);
}
scene.add(ground);
const dummyRadius = Number(params.get('target') ?? 0.375);
const dummy = new Mesh(new CylinderGeometry(dummyRadius, dummyRadius, 0.6, 32), new MeshStandardMaterial({ color: 0xc8a060, roughness: 0.9, transparent: true, opacity: 0.45 }));
dummy.visible = false;
scene.add(dummy);
const uniforms = createSharedUniforms();
const lod = params.get('lod') === 'light' ? Lod.Light : params.get('lod') === 'medium' ? Lod.Medium : Lod.Full;
const shading = Number(params.get('shading') ?? 2) as Shading;
const field = new ModelField(uniforms, createUnitMaterial(uniforms, { shading }), createUnitDepthMaterial(uniforms), undefined, lod);
scene.add(field.group);

const camera = new PerspectiveCamera(28, 1, 0.1, 400);
// A sheet uses a very long lens, so that models at its edges keep their size
if (isSheet) camera.fov = 6;
const tan = Math.tan((camera.fov * Math.PI) / 360);

function place({ model, zerg }: Subject, state: AnimState, x: number, z: number, yaw: number, hover = model.meta.hover ?? 0): void {
  const clipY = state.build < 1 ? state.build * model.meta.height * 1.02 : undefined;
  field.add(model, state, x, hover, z, yaw, { team: teamColor(zerg ? Faction.Zerg : Faction.Terran), clipY });
}

/** Render to a rectangle given in pixels from the lower left corner. */
function shoot(x: number, y: number, w: number, h: number, target: readonly [number, number, number], pitch: number, distance: number, extent: number): void {
  camera.aspect = w / h;
  camera.near = Math.max(0.05, distance * 0.05);
  camera.far = distance * 2 + 100;
  camera.position.set(target[0], target[1] + Math.sin(pitch) * distance, target[2] + Math.cos(pitch) * distance);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  lighting.follow(target[0], target[2], Math.max(3, extent));
  ground.visible = pitch > 0;
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  renderer.render(scene, camera);
}

interface Shot {
  state: AnimState;
  /** Tiles walked so far: moves the ground under the model. */
  walked?: number;
  /** Radians turned so far. */
  turned?: number;
  /** Tiles the model lunges. */
  lunge?: number;
  /** Distance of the dummy's centre. */
  dummyAt?: number;
}

/** Attack strips with a dummy are wide, so they take two lines. */
const bankCount = (shots: readonly Shot[]): number => (strip && shots.length > 5 && shots[0].dummyAt !== undefined ? 2 : 1);

function drawColumns(subject: Subject, shots: readonly Shot[], width: number, total: number, margin: number): void {
  const { meta } = subject.model;
  const dummyAt = shots[0].dummyAt;
  const reach = dummyAt === undefined ? 0 : dummyAt + dummyRadius;
  // An attack strip leaves room for the dummy and looks at the space between the two
  const span = Math.max(meta.radius * 2.3, meta.height * 1.15, reach > 0 ? meta.radius + reach : 0) * margin;
  const ahead = reach > 0 ? (reach - meta.radius) / 2 : 0;
  const hover = meta.hover ?? 0;
  const middle = hover > 0 ? hover : Math.min(meta.height, span) * 0.45;
  const banks = bankCount(shots);
  const columns = Math.ceil(shots.length / banks);
  const column = width / columns;
  const height = Math.floor(total / banks);
  // A strip has a third row for the true size, the narrow pictures leave no corner for it
  const trueSize = (span * 1.1 + 0.4) * GAME_PIXELS_PER_TILE;
  // Large units are seen well enough at true size
  const large = trueSize > height * 0.3;
  const tiny = strip ? Math.round(Math.min(height * 0.45, trueSize)) : 0;
  const lower = strip && large ? 0 : Math.round((height - tiny) * 0.38);
  const extent = Math.max(3, span * 1.5 + hover);
  // Model and dummy side by side are wider than high
  const tall = reach > 0 ? Math.max(span * 0.5, meta.height * 1.2) : span;
  const frameSpan = (w: number, h: number): number => Math.max(tall, span / (w / h)) / (2 * tan);
  const c = Math.cos(closeYaw);
  const s = Math.sin(closeYaw);
  // `at` is given on the model, so it turns with the view
  const [ax, ay, az] = lookAt ? [lookAt[0], hover + lookAt[1], lookAt[2] ?? 0] : [0, middle, ahead];
  const close: readonly [number, number, number] = [ax * c + az * s, ay, -ax * s + az * c];
  const gameYaw = subject.kind !== 'unit' ? 0 : strip ? 1.1 : 2.6;
  const game: readonly [number, number, number] = [ahead * Math.sin(gameYaw), middle, ahead * Math.cos(gameYaw)];
  const pose = (shot: Shot, yaw: number): void => {
    const heading = yaw + (shot.turned ?? 0);
    const step = (shot.walked ?? 0) % 1;
    ground.rotation.y = yaw;
    ground.position.set(-step * Math.sin(yaw), 0, -step * Math.cos(yaw));
    dummy.visible = shot.dummyAt !== undefined;
    if (shot.dummyAt !== undefined) dummy.position.set(shot.dummyAt * Math.sin(yaw), 0.3, shot.dummyAt * Math.cos(yaw));
    const lunge = shot.lunge ?? 0;
    field.begin();
    place(subject, shot.state, lunge * Math.sin(yaw), lunge * Math.cos(yaw), heading);
    field.end();
  };
  shots.forEach((shot, n) => {
    const i = n % columns;
    const base = (banks - 1 - Math.floor(n / columns)) * height;
    pose(shot, closeYaw);
    const upper = height - lower - tiny;
    shoot(i * column, base + lower + tiny, column, upper, close, closePitch, (frameSpan(column, upper) * 1.12) / zoom, extent);
    pose(shot, gameYaw);
    if (lower > 0) shoot(i * column, base + tiny, column, lower, game, GAME_PITCH, frameSpan(column, lower) * (strip ? 1.15 : 1.35), extent);
    // As large as on a 1080p screen
    if (tiny > 0) {
      shoot(i * column, base, column, tiny, game, GAME_PITCH, tiny / (GAME_PIXELS_PER_TILE * 2 * tan), extent);
      return;
    }
    const size = Math.min(lower, column * 0.45, Math.ceil((span * 1.6 + 0.4) * GAME_PIXELS_PER_TILE));
    shoot((i + 1) * column - size, base, size, size, game, GAME_PITCH, size / (GAME_PIXELS_PER_TILE * 2 * tan), extent);
  });
}

function drawStrip(width: number, page: number): void {
  // The measurements stand above the pictures
  const head = document.getElementById('info')!.offsetHeight + 12;
  const height = page - head;
  const pose = strip!;
  const facts = firstFacts;
  const frames = Number(params.get('frames') ?? 10);
  const attacking = /attack|first/.test(pose);
  const { strikeReach } = first.model.meta;
  // Centre of the target's body when it stands as far away as the weapon allows
  const dummyAt = attacking && facts.melee ? facts.body + facts.range + dummyRadius : undefined;
  const missing = dummyAt !== undefined && strikeReach !== undefined ? Math.max(0, dummyAt - dummyRadius - strikeReach) : 0;
  const moments = momentsOf(pose, frames, facts, strideLength);
  const shots = moments.map(({ t }): Shot => {
    const state = stateAt(pose, t, facts, true);
    return {
      state, dummyAt, lunge: missing * blow(state),
      walked: /walk|cargo/.test(pose) ? t * facts.speed : 0, turned: pose === 'turn' ? t * facts.turnRate : 0,
    };
  });
  drawColumns(first, shots, width, height, pose === 'death' ? 1.3 : 1.12);
  const banks = bankCount(shots);
  const columns = Math.ceil(shots.length / banks);
  moments.forEach(({ t, contact }, i) => label(((i % columns) * width) / columns, head + (Math.floor(i / columns) * height) / banks, width / columns, height / banks, contact ? `${Math.round(t * 1000)} ms CONTACT` : `${Math.round(t * 1000)} ms`, contact));
}

/** All subjects in rows on the ground, everything to the same scale. */
function drawSheet(time: number, width: number, height: number): void {
  const room = (o: Subject): number => Math.max(o.model.meta.radius, 0.35) * 2 + 0.45;
  const total = subjects.reduce((sum, o) => sum + room(o), 0);
  const deepest = Math.max(...subjects.map(room));
  // Rows until the block has about the shape of the picture
  let rows = 1;
  if (!lineup) while (rows < subjects.length && (total / rows) / (rows * deepest * Math.sin(GAME_PITCH)) > (width / height) * 1.05) rows++;
  const lines: Subject[][] = [[]];
  let used = 0;
  for (const subject of subjects) {
    if (used + room(subject) * 0.5 > total / rows && lines.length < rows) { lines.push([]); used = 0; }
    lines[lines.length - 1].push(subject);
    used += room(subject);
  }
  const widest = Math.max(...lines.map((line) => line.reduce((sum, o) => sum + room(o), 0)));
  const put = (yaw: number, hang: boolean): void => {
    field.begin();
    lines.forEach((line, j) => {
      let x = -line.reduce((sum, o) => sum + room(o), 0) / 2;
      for (const subject of line) {
        const w = room(subject);
        const facts = factsFor(subject, alternate(poses[0]));
        const { pose, t } = parsePose(poses[0], time, facts, Math.max(0.6, subject.model.meta.radius * 2));
        // Flyers hang above their shadow; bring them down the screen so rows stay apart
        const hover = subject.model.meta.hover ?? 0;
        const drop = hang ? hover / Math.tan(GAME_PITCH) : 0;
        place(subject, stateAt(pose, t, facts), x + w / 2, (j - (lines.length - 1) / 2) * deepest + drop, subject.kind === 'unit' ? yaw : 0, hang ? hover : hover > 0 ? subject.model.meta.height * 0.5 : 0);
        x += w;
      }
    });
    field.end();
  };
  const extent = Math.max(widest, lines.length * deepest) * 0.6 + 2;
  if (lineup) {
    const lower = Math.round(height * 0.5);
    const tallest = Math.max(...subjects.map((o) => o.model.meta.height)) + 0.4;
    put(view === 'front' ? 0.5 : closeYaw, false);
    const upper = height - lower;
    shoot(0, lower, width, upper, [lookAt?.[0] ?? 0, lookAt?.[1] ?? tallest * 0.42, 0], 0.3, Math.max(tallest * 1.3, widest / (width / upper)) / (2 * tan) / zoom, extent);
    put(2.6, true);
    const deep = deepest * Math.sin(GAME_PITCH) + 1;
    shoot(0, 0, width, lower, [0, 0.4, 0], GAME_PITCH, Math.max(deep, widest / (width / lower)) / (2 * tan), extent);
    return;
  }
  put(view === 'back' ? 2.6 : 0.5, true);
  const tall = lines.length * deepest * Math.sin(GAME_PITCH) + 1;
  const distance = Math.max(tall, widest / (width / height)) / (2 * tan) / zoom;
  shoot(0, 0, width, height, [lookAt?.[0] ?? 0, 0.4, lookAt?.[2] ?? 0], GAME_PITCH, distance, extent);
}

function frame(): void {
  const width = innerWidth;
  const height = innerHeight;
  renderer.setSize(width, height);
  renderer.setScissorTest(true);
  const time = frozen ?? performance.now() / 1000;
  uniforms.uTime.value = time;
  if (isSheet) drawSheet(time, width, height);
  else if (strip) drawStrip(width, height);
  else {
    drawColumns(first, poses.map((text) => {
      const facts = factsFor(first, alternate(text));
      const { pose, t } = parsePose(text, time, facts, strideLength);
      return { state: stateAt(pose, t, facts) };
    }), width, height, 1);
  }
  (window as unknown as { viewerReady: boolean }).viewerReady = true;
  if (frozen === null) requestAnimationFrame(frame);
}

function describe({ kind, id, model }: Subject): string {
  const { triangles, vertices, parts } = model.stats;
  return `${kind}:${id}  ${triangles} tris (${model.lods.slice(1).map((l) => l.count / 3).join(' / ')} reduced)  ${vertices} verts  ${parts} parts  built in ${buildMs.toFixed(0)} ms`;
}
const lines = isSheet
  ? [subjects.map(({ kind, id, model }) => `${kind}:${id} ${model.stats.triangles}`).join('  '), `built in ${buildMs.toFixed(0)} ms`]
  : [describe(first), strip ? `strip: ${strip}` : poses.join(' | ')];
if (measuring) {
  const f = firstFacts;
  lines.push(`${f.speed} tiles/s, attack every ${f.attackPeriod} s, contact ${f.contactAt} s after its start, range ${f.range}${f.melee ? ' (melee)' : ''}, body ${f.body}`);
  if (gait) lines.push(describeGait(gait, f));
  if (f.melee && (strip === null || /attack|first/.test(strip))) lines.push(describeReach(measureReach(first.model, f, alternate(strip ?? '') ? 'altattack' : 'attack'), f, first.model.meta.strikeReach));
}
document.getElementById('info')!.textContent = lines.join('\n');
frame();
