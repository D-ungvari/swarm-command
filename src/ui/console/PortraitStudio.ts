import { Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { propModel, structureModel, unitModel } from '../../render3d/entityModels';
import type { AnimState, Model } from '../../render3d/kit';
import { Lighting, type LightRig } from '../../render3d/Lighting';
import { ModelField } from '../../render3d/ModelField';
import { teamColor } from '../../render3d/TeamColors';
import { createDetailTextures, createUnitDepthMaterial, createUnitMaterial, type SharedUniforms } from '../../render3d/UnitMaterial';

const STUDIO_RIG: LightRig = { sun: 0xfff2e0, sunIntensity: 3.6, sky: 0xa8ccff, ground: 0x51443c, ambient: 1.3, reflection: 0.8 };
const ICON_SIZE = 112;

export type Subject = { kind: 'unit' | 'building' | 'prop'; type: number | string };

const subjectKey = (subject: Subject, owner: number): string => `${subject.kind}:${subject.type}:${owner}`;

function modelOf(subject: Subject): Model | null {
  if (subject.kind === 'unit') return unitModel(subject.type as number);
  return subject.kind === 'building' ? structureModel(subject.type as number) : propModel(subject.type as string);
}

/**
 * Small second renderer for the console: a live portrait of the focused unit, and icons that are
 * photographed from the real models the first time they are needed.
 */
export class PortraitStudio {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.1, 200);
  private readonly lighting: Lighting;
  private readonly field: ModelField;
  private readonly uniforms: SharedUniforms;
  private readonly ground: Mesh;
  private readonly icons = new Map<string, HTMLCanvasElement>();
  private readonly waiting = new Map<string, { subject: Subject; owner: number; targets: HTMLCanvasElement[] }>();
  private readonly state: AnimState = {
    time: 0, seed: 0.3, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, combat: 0, aim: 0, alt: 0, work: 0, cargo: 0, death: 0, build: 1, busy: 0, health: 1,
  };

  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.lighting = new Lighting(this.scene, this.renderer, STUDIO_RIG, 512);
    const textures = createDetailTextures();
    this.uniforms = {
      uBones: { value: null }, uDetail: { value: textures.detail }, uDetailSlope: { value: textures.slope }, uTime: { value: 0 }, uFog: { value: null }, uMapSize: { value: 128 },
    };
    this.field = new ModelField(this.uniforms, createUnitMaterial(this.uniforms), createUnitDepthMaterial(this.uniforms), 512);
    this.ground = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x2c3440, roughness: 0.9 }));
    this.ground.receiveShadow = true;
    this.scene.add(this.field.group, this.ground);
  }

  /** Put the subject's icon on a canvas, now or as soon as it has been photographed. */
  paint(target: HTMLCanvasElement, subject: Subject, owner: number): void {
    const key = subjectKey(subject, owner);
    if (target.dataset.subject === key) return;
    target.dataset.subject = key;
    target.width = target.height = ICON_SIZE;
    const ready = this.icons.get(key);
    if (ready) { target.getContext('2d')!.drawImage(ready, 0, 0); return; }
    const entry = this.waiting.get(key);
    if (entry) entry.targets.push(target); else this.waiting.set(key, { subject, owner, targets: [target] });
  }

  /** Photograph at most one waiting icon per frame. */
  update(): void {
    const next = this.waiting.entries().next();
    if (next.done) return;
    const [key, { subject, owner, targets }] = next.value;
    this.waiting.delete(key);
    const icon = document.createElement('canvas');
    icon.width = icon.height = ICON_SIZE;
    this.icons.set(key, icon);
    const model = modelOf(subject);
    if (!model) return;
    Object.assign(this.state, { time: 1.2, alt: 0, combat: 0, sinceAttack: 99, health: 1, busy: 0 });
    this.shoot(model, owner, ICON_SIZE * 2, 0.7, 0.5, false, 0.94);
    icon.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0, ICON_SIZE, ICON_SIZE);
    for (const target of targets) if (target.dataset.subject === key) target.getContext('2d')!.drawImage(icon, 0, 0);
  }

  /** Draw the moving portrait. */
  portrait(target: HTMLCanvasElement, subject: Subject, owner: number, pose: Partial<AnimState>): void {
    const model = modelOf(subject);
    if (!model) return;
    const time = performance.now() / 1000;
    Object.assign(this.state, { alt: 0, combat: 0, sinceAttack: 99, health: 1, busy: 0 }, pose, { time });
    const close = subject.kind === 'unit' && model.meta.hover === undefined && model.meta.height > model.meta.radius * 1.8;
    this.shoot(model, owner, target.width, 0.6 + Math.sin(time * 0.35) * 0.22, close ? 0.2 : 0.42, true, close ? 0.66 : 0.98);
    const ctx = target.getContext('2d')!;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(this.renderer.domElement, 0, 0);
  }

  private shoot(model: Model, owner: number, size: number, yaw: number, elevation: number, ground: boolean, framing: number): void {
    this.uniforms.uTime.value = this.state.time;
    this.renderer.setSize(size, size, false);
    this.ground.visible = ground;
    this.field.begin();
    const y = model.meta.hover ?? 0;
    this.field.add(model, this.state, 0, y, 0, yaw, { team: teamColor(owner) });
    this.field.end();
    const span = Math.max(model.meta.radius * 2.1, model.meta.height * 1.2) * framing;
    const distance = span / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) * 1.08;
    const lookY = y > 0 ? y : model.meta.height * (framing < 0.8 ? 0.66 : 0.46);
    this.camera.position.set(0, lookY + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
    this.camera.lookAt(0, lookY, 0);
    this.lighting.follow(0, 0, Math.max(3, span * 1.5 + y));
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.field.dispose();
    this.lighting.dispose();
    this.renderer.dispose();
  }
}
