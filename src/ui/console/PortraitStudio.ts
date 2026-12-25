import { DataTexture, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, RedFormat, Scene, UnsignedByteType } from 'three';
import { modelArrived, propModel, structureModel, unitModel } from '../../render3d/entityModels';
import type { AnimState, Model } from '../../render3d/kit';
import { Lighting, type LightRig } from '../../render3d/Lighting';
import { ModelField } from '../../render3d/ModelField';
import { Snapshots } from '../../render3d/Snapshots';
import type { Stage } from '../../render3d/Stage';
import { teamColor } from '../../render3d/TeamColors';
import { createSharedUniforms, createUnitDepthMaterial, createUnitMaterial, Shading, type SharedUniforms } from '../../render3d/UnitMaterial';
import { compileScene, graphicsIdle } from '../../render3d/warmUp';

const STUDIO_RIG: LightRig = { sun: 0xfff2e0, sunIntensity: 3.6, sky: 0xa8ccff, ground: 0x51443c, ambient: 1.3, reflection: 0.8 };
const ICON_SIZE = 112;
/** Pixels of a portrait. Icons are photographed at this size too and then halved. */
export const PORTRAIT_SIZE = 224;
/** The studio is a map of this many tiles with its stage in the middle. */
const HALL = 128;
const MIDDLE = HALL / 2;

export type Subject = { kind: 'unit' | 'building' | 'prop'; type: number | string };

const subjectKey = (subject: Subject, owner: number): string => `${subject.kind}:${subject.type}:${owner}`;

function modelOf(subject: Subject): Model | null {
  if (subject.kind === 'unit') return unitModel(subject.type as number);
  return subject.kind === 'building' ? structureModel(subject.type as number) : propModel(subject.type as string);
}

/**
 * Photo studio for the console: a live portrait of the focused unit, and icons that are photographed from the real models the first
 * time they are needed. It works with the renderer of the match, so models and programs exist only once.
 */
export class PortraitStudio {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.1, 200);
  private readonly snapshots: Snapshots;
  private readonly lighting: Lighting;
  private readonly field: ModelField;
  private readonly uniforms: SharedUniforms;
  private readonly daylight = new DataTexture(new Uint8Array([255]), 1, 1, RedFormat, UnsignedByteType);
  private readonly ground: Mesh;
  private readonly icons = new Map<string, HTMLCanvasElement>();
  private readonly waiting = new Map<string, { subject: Subject; owner: number; targets: HTMLCanvasElement[] }>();
  /** Icons that are on their way, or can never be. */
  private readonly photographed = new Set<string>();
  /** Full-size copy of a picture that becomes an icon. */
  private readonly print = document.createElement('canvas');
  private readonly state: AnimState = {
    time: 0, seed: 0.3, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, contactAt: 0.119, chained: 1, combat: 0, cast: 0, aim: 0, aloft: 0, lock: 0, alt: 0, work: 0, cargo: 0, death: 0, build: 1, busy: 0, open: 0, sinceOpen: 99, progress: 0, research: 0, sinceScan: 99, health: 1,
  };
  /** Where the live portrait goes; null while nothing is selected. */
  private live: CanvasRenderingContext2D | null = null;
  private readonly showLive = (image: ImageData): void => { this.live?.putImageData(image, 0, 0); };

  constructor(private readonly stage: Stage) {
    const { renderer, profile, level } = stage;
    // Software rendering has to share the light and the programs of the battlefield; a graphics card has the studio's own
    const plain = level === 'low';
    this.snapshots = new Snapshots(renderer, PORTRAIT_SIZE, plain ? profile.samples : 4);
    this.lighting = new Lighting(this.scene, renderer, STUDIO_RIG, 512, plain ? stage.scene.environment : null);
    this.daylight.needsUpdate = true;
    this.uniforms = createSharedUniforms(this.daylight, HALL);
    const material = createUnitMaterial(this.uniforms, { fogOfWar: true, shading: plain ? profile.shading : Shading.Full });
    this.field = new ModelField(this.uniforms, material, createUnitDepthMaterial(this.uniforms), 512);
    this.ground = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x2c3440, roughness: 0.9 }));
    this.ground.position.set(MIDDLE, 0, MIDDLE);
    this.ground.receiveShadow = true;
    this.scene.add(this.field.group, this.ground);
    this.print.width = this.print.height = PORTRAIT_SIZE;
  }

  /** Compile everything before the first portrait; the page goes on in the meantime. */
  async warmUp(): Promise<void> {
    const { renderer } = this.stage;
    const model = propModel('rocks');
    if (!model) return;
    this.place(model, 0, 0.7, 0.5, true, 1);
    renderer.setRenderTarget(this.snapshots.target);
    await compileScene(renderer, this.scene, this.camera);
    renderer.setRenderTarget(null);
    this.snapshots.take(this.scene, this.camera, () => undefined);
    await graphicsIdle(renderer);
    this.snapshots.deliver();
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

  /** Hand out finished pictures and photograph at most one waiting icon per frame. Models still being built take their turn later. */
  update(): void {
    this.snapshots.deliver();
    for (const [key, { subject, owner }] of this.waiting) {
      if (this.photographed.has(key) || !modelArrived(subject.kind, subject.type)) continue;
      const model = modelOf(subject);
      if (!model) { this.photographed.add(key); continue; }
      Object.assign(this.state, { time: 1.2, alt: 0, combat: 0, sinceAttack: 99, health: 1, busy: 0 });
      this.place(model, owner, 0.7, 0.5, false, 0.94);
      if (this.snapshots.take(this.scene, this.camera, (image) => { this.finishIcon(key, image); })) this.photographed.add(key);
      return;
    }
  }

  private finishIcon(key: string, image: ImageData): void {
    const icon = document.createElement('canvas');
    icon.width = icon.height = ICON_SIZE;
    this.print.getContext('2d')!.putImageData(image, 0, 0);
    icon.getContext('2d')!.drawImage(this.print, 0, 0, ICON_SIZE, ICON_SIZE);
    this.icons.set(key, icon);
    for (const target of this.waiting.get(key)?.targets ?? []) if (target.dataset.subject === key) target.getContext('2d')!.drawImage(icon, 0, 0);
    this.waiting.delete(key);
  }

  /** Draw the moving portrait on a canvas of `PORTRAIT_SIZE`. */
  portrait(target: HTMLCanvasElement, subject: Subject, owner: number, pose: Partial<AnimState>): void {
    const model = modelOf(subject);
    if (!model) return;
    this.live = target.getContext('2d')!;
    const time = performance.now() / 1000;
    Object.assign(this.state, { alt: 0, combat: 0, sinceAttack: 99, health: 1, busy: 0 }, pose, { time });
    const close = subject.kind === 'unit' && model.meta.hover === undefined && model.meta.height > model.meta.radius * 1.8;
    this.place(model, owner, 0.6 + Math.sin(time * 0.35) * 0.22, close ? 0.2 : 0.42, true, close ? 0.66 : 0.98);
    this.snapshots.take(this.scene, this.camera, this.showLive);
  }

  /** Nothing is selected: empty the portrait. */
  clearPortrait(target: HTMLCanvasElement): void {
    this.live = null;
    target.getContext('2d')!.clearRect(0, 0, target.width, target.height);
  }

  /** Put the model before the camera. */
  private place(model: Model, owner: number, yaw: number, elevation: number, ground: boolean, framing: number): void {
    this.uniforms.uTime.value = this.state.time;
    this.ground.visible = ground;
    this.field.begin();
    const y = model.meta.hover ?? 0;
    this.field.add(model, this.state, MIDDLE, y, MIDDLE, yaw, { team: teamColor(owner) });
    this.field.end();
    const span = Math.max(model.meta.radius * 2.1, model.meta.height * 1.2) * framing;
    const distance = span / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) * 1.08;
    const lookY = y > 0 ? y : model.meta.height * (framing < 0.8 ? 0.66 : 0.46);
    this.camera.position.set(MIDDLE, lookY + Math.sin(elevation) * distance, MIDDLE + Math.cos(elevation) * distance);
    this.camera.lookAt(MIDDLE, lookY, MIDDLE);
    this.lighting.follow(MIDDLE, MIDDLE, Math.max(3, span * 1.5 + y));
  }

  dispose(): void {
    this.snapshots.dispose();
    this.field.dispose();
    this.lighting.dispose();
    this.daylight.dispose();
  }
}
