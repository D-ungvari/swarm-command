import { PerspectiveCamera } from 'three';
import { MAP_COLS, MAP_ROWS, TILE_SIZE } from '../constants';
import type { CameraView, Point } from '../input/CameraView';
import type { TerrainField } from './world/TerrainField';

/** StarCraft II's default framing: 34 units away, pitched 56 degrees, narrow lens. */
const BASE_DISTANCE = 34;
const PITCH = (56 * Math.PI) / 180;
/** Fully zoomed in, the camera also drops lower. */
const CLOSE_PITCH = (44 * Math.PI) / 180;
const FOV = 27.8;
export const CAMERA_MIN_ZOOM = 0.82;
export const CAMERA_MAX_ZOOM = 2.6;
/** The centre of the view stays this many tiles inside the map. */
const EDGE = 5;

export class WorldCamera implements CameraView {
  readonly camera: PerspectiveCamera;
  screenWidth = 1;
  screenHeight = 1;
  zoomSpeed = 0.1;
  pickEntity: CameraView['pickEntity'];
  entityScreenBounds: CameraView['entityScreenBounds'];
  private x = MAP_COLS / 2;
  private z = MAP_ROWS / 2;
  private zoom = 1;
  private zoomTarget = 1;
  private focusHeight = 0;
  private field: TerrainField | null = null;
  private shakeX = 0;
  private shakeY = 0;
  // Basis, refreshed with the pose
  private ox = 0; private oy = 0; private oz = 0;
  private sin = Math.sin(PITCH); private cos = Math.cos(PITCH);
  private distance = BASE_DISTANCE;
  private readonly tan = Math.tan((FOV * Math.PI) / 360);

  constructor() {
    this.camera = new PerspectiveCamera(FOV, 1, 2, 160);
    this.refresh();
  }

  setField(field: TerrainField): void {
    this.field = field;
    this.focusHeight = field.heightAt(this.x, this.z);
    this.refresh();
  }

  resize(width: number, height: number): void {
    this.screenWidth = Math.max(1, width);
    this.screenHeight = Math.max(1, height);
    this.camera.aspect = this.screenWidth / this.screenHeight;
    this.camera.updateProjectionMatrix();
    this.refresh();
  }

  get center(): Point { return { x: this.x * TILE_SIZE, y: this.z * TILE_SIZE }; }

  get scale(): Point {
    const s = this.pixelsPerTile(this.distance) / TILE_SIZE;
    return { x: s, y: s };
  }

  get zoomLevel(): number { return this.zoom; }

  /** World position of the lens, in tiles. */
  get eye(): { x: number; y: number; z: number } { return { x: this.ox, y: this.oy, z: this.oz }; }

  pixelsPerTile(depth: number): number { return this.screenHeight / (2 * this.tan * Math.max(0.1, depth)); }

  moveCenter(worldX: number, worldY: number): void {
    this.x = Math.max(EDGE, Math.min(MAP_COLS - EDGE, worldX / TILE_SIZE));
    this.z = Math.max(EDGE - 1, Math.min(MAP_ROWS - EDGE + 1, worldY / TILE_SIZE));
    this.refresh();
  }

  /** Jump instantly, including the smoothed focus height. */
  snapTo(worldX: number, worldY: number): void {
    this.moveCenter(worldX, worldY);
    if (this.field) this.focusHeight = this.field.heightAt(this.x, this.z);
    this.refresh();
  }

  setZoom(zoom: number, instant = false): void {
    this.zoomTarget = Math.max(CAMERA_MIN_ZOOM, Math.min(CAMERA_MAX_ZOOM, zoom));
    if (instant) this.zoom = this.zoomTarget;
    this.refresh();
  }

  zoomBy(factor: number): void { this.setZoom(this.zoomTarget * factor); }

  /** Wheel steps ease in; focus height glides over cliffs instead of popping. */
  update(dt: number, shake = 0, time = 0): void {
    this.zoom += (this.zoomTarget - this.zoom) * (1 - Math.exp(-dt * 14));
    if (Math.abs(this.zoomTarget - this.zoom) < 0.0005) this.zoom = this.zoomTarget;
    if (this.field) {
      const wanted = Math.max(0, this.field.heightAt(this.x, this.z));
      this.focusHeight += (Math.min(1.8, wanted) - this.focusHeight) * (1 - Math.exp(-dt * 5));
    }
    this.shakeX = shake > 0.3 ? Math.sin(time * 47) * shake * 0.012 : 0;
    this.shakeY = shake > 0.3 ? Math.cos(time * 41) * shake * 0.009 : 0;
    this.refresh();
  }

  private refresh(): void {
    this.distance = BASE_DISTANCE / this.zoom;
    const near = Math.max(0, Math.min(1, (this.zoom - 1.25) / (CAMERA_MAX_ZOOM - 1.25)));
    const pitch = PITCH + (CLOSE_PITCH - PITCH) * near * near;
    this.sin = Math.sin(pitch);
    this.cos = Math.cos(pitch);
    this.ox = this.x;
    this.oy = this.focusHeight + this.sin * this.distance;
    this.oz = this.z + this.cos * this.distance;
    this.camera.position.set(this.ox + this.shakeX, this.oy + this.shakeY, this.oz);
    this.camera.rotation.set(-pitch, 0, 0);
    this.camera.updateMatrixWorld();
  }

  /** Ray through a screen point: origin is the lens, direction is not normalised. */
  private ray(screenX: number, screenY: number): { x: number; y: number; z: number } {
    const u = ((screenX / this.screenWidth) * 2 - 1) * this.tan * (this.screenWidth / this.screenHeight);
    const v = (1 - (screenY / this.screenHeight) * 2) * this.tan;
    return { x: u, y: -this.sin + v * this.cos, z: -this.cos - v * this.sin };
  }

  toWorld(screenX: number, screenY: number): Point {
    const d = this.ray(screenX, screenY);
    const length = Math.hypot(d.x, d.y, d.z);
    const hit = this.field?.raycast(this.ox, this.oy, this.oz, d.x / length, d.y / length, d.z / length);
    if (hit) return { x: hit.x * TILE_SIZE, y: hit.z * TILE_SIZE };
    return this.toPlane(screenX, screenY, this.focusHeight);
  }

  /** Intersection with a level plane; steady under the cursor, so panning uses it. */
  toPlane(screenX: number, screenY: number, height = this.focusHeight): Point {
    const d = this.ray(screenX, screenY);
    const t = (this.oy - height) / Math.max(0.05, -d.y);
    return { x: (this.ox + d.x * t) * TILE_SIZE, y: (this.oz + d.z * t) * TILE_SIZE };
  }

  /** Project a point given in tiles. `scale` is pixels per tile at that depth. */
  project(tileX: number, height: number, tileZ: number, out: { x: number; y: number; scale: number }): boolean {
    const dx = tileX - this.ox;
    const dy = height - this.oy;
    const dz = tileZ - this.oz;
    const depth = -dy * this.sin - dz * this.cos;
    if (depth < 0.5) return false;
    out.scale = this.pixelsPerTile(depth);
    out.x = this.screenWidth / 2 + dx * out.scale;
    out.y = this.screenHeight / 2 - (dy * this.cos - dz * this.sin) * out.scale;
    return true;
  }

  private readonly projected = { x: 0, y: 0, scale: 1 };

  toScreen(worldX: number, worldY: number): Point {
    const tx = worldX / TILE_SIZE;
    const tz = worldY / TILE_SIZE;
    this.project(tx, this.field?.heightAt(tx, tz) ?? 0, tz, this.projected);
    return { x: this.projected.x, y: this.projected.y };
  }

  /** Corners of the visible ground (top-left, top-right, bottom-right, bottom-left) in world pixels. */
  groundCorners(): [Point, Point, Point, Point] {
    return [
      this.toPlane(0, 0), this.toPlane(this.screenWidth, 0),
      this.toPlane(this.screenWidth, this.screenHeight), this.toPlane(0, this.screenHeight),
    ];
  }

  /** Visible ground bounds in tiles. */
  visibleTiles(margin = 0): { left: number; right: number; top: number; bottom: number } {
    const [a, b, , d] = this.groundCorners();
    return {
      left: Math.min(a.x, d.x) / TILE_SIZE - margin, right: b.x / TILE_SIZE + margin,
      top: a.y / TILE_SIZE - margin, bottom: d.y / TILE_SIZE + margin,
    };
  }
}

/** Mouse wheel, middle-button drag and touch gestures. */
export class CameraGestures {
  enabled = true;
  /** How far the ground goes along with a dragging pointer; at 1 it sticks to it. Fingers always hold it fast. */
  dragSpeed = 1;
  private dragging: number | null = null;
  private grabbed: Point = { x: 0, y: 0 };
  private readonly last: Point = { x: 0, y: 0 };
  private pinch = 0;
  private readonly cleanup: Array<() => void> = [];

  constructor(private readonly view: WorldCamera, canvas: HTMLElement) {
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (e: HTMLElementEventMap[K]) => void, passive = true): void => {
      canvas.addEventListener(type, handler, { passive });
      this.cleanup.push(() => canvas.removeEventListener(type, handler));
    };
    on('wheel', (e) => {
      e.preventDefault();
      if (!this.enabled || e.deltaY === 0) return;
      const pixels = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
      const notches = Math.max(-3, Math.min(3, pixels / 100));
      this.view.zoomBy(Math.pow(1 + this.view.zoomSpeed, -notches));
    }, false);
    on('pointerdown', (e) => {
      if (!this.enabled || e.button !== 1) return;
      e.preventDefault();
      this.dragging = e.pointerId;
      this.grab(canvas, e.clientX, e.clientY);
    }, false);
    on('pointermove', (e) => { if (this.dragging === e.pointerId) this.pull(canvas, e.clientX, e.clientY, this.dragSpeed); });
    const release = (e: PointerEvent): void => { if (this.dragging === e.pointerId) this.dragging = null; };
    on('pointerup', release);
    on('pointercancel', release);
    on('touchstart', (e) => {
      if (e.touches.length === 1) this.grab(canvas, e.touches[0].clientX, e.touches[0].clientY);
      else if (e.touches.length === 2) this.pinch = spread(e.touches);
    });
    on('touchmove', (e) => {
      if (!this.enabled) return;
      if (e.touches.length === 1 && this.pinch === 0) this.pull(canvas, e.touches[0].clientX, e.touches[0].clientY);
      else if (e.touches.length === 2 && this.pinch > 0) {
        const next = spread(e.touches);
        this.view.zoomBy(next / this.pinch);
        this.pinch = next;
      }
    });
    on('touchend', (e) => { if (e.touches.length === 0) this.pinch = 0; });
  }

  get isDragging(): boolean { return this.dragging !== null; }

  private grab(canvas: HTMLElement, x: number, y: number): void {
    const rect = canvas.getBoundingClientRect();
    this.grabbed = this.view.toPlane(x - rect.left, y - rect.top);
    this.last.x = x;
    this.last.y = y;
  }

  private pull(canvas: HTMLElement, x: number, y: number, speed = 1): void {
    const rect = canvas.getBoundingClientRect();
    const now = this.view.toPlane(x - rect.left, y - rect.top);
    const c = this.view.center;
    if (speed !== 1) {
      const before = this.view.toPlane(this.last.x - rect.left, this.last.y - rect.top);
      this.last.x = x;
      this.last.y = y;
      this.view.moveCenter(c.x + (before.x - now.x) * speed, c.y + (before.y - now.y) * speed);
      return;
    }
    this.view.moveCenter(c.x + this.grabbed.x - now.x, c.y + this.grabbed.y - now.y);
  }

  destroy(): void { for (const undo of this.cleanup) undo(); }
}

function spread(touches: TouchList): number {
  return Math.max(1, Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY));
}
