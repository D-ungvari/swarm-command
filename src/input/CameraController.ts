import type { CameraView } from './CameraView';

/** Over a HUD panel only the outermost pixels scroll, so the console never blocks the screen edge. */
const HUD_EDGE = 3;

export interface CameraSettings {
  /** Whether the pointer moves the camera at the edge of the screen. */
  edgeScroll: boolean;
  edgeScrollZone: number;
  edgeScrollSpeed: number;
  panSpeed: number;
  /** How far the ground goes along with the pointer when it is dragged; at 1 it sticks to it. */
  dragSpeed: number;
  zoomSpeed: number;
  hudScale: number;
}

export const DEFAULT_CAMERA_SETTINGS: Readonly<CameraSettings> = Object.freeze({
  edgeScroll: true,
  edgeScrollZone: 12,
  edgeScrollSpeed: 1500,
  panSpeed: 1500,
  dragSpeed: 1,
  zoomSpeed: 0.1,
  hudScale: 1,
});

type FocusCheck = () => boolean;

/** Converts browser pointer coordinates and advances camera input in CSS-pixel units. */
export class CameraController {
  readonly settings: CameraSettings = { ...DEFAULT_CAMERA_SETTINGS };
  private pointer: { x: number; y: number } | null = null;
  private hovered = false;
  private destroyed = false;
  private readonly viewportAdapter: CameraView;
  private readonly onPointerEnter = (event: PointerEvent): void => {
    this.hovered = true;
    this.pointer = { x: event.clientX, y: event.clientY };
  };
  private readonly onPointerMove = (event: PointerEvent): void => {
    this.pointer = { x: event.clientX, y: event.clientY };
  };
  private readonly onPointerLeave = (): void => {
    this.hovered = false;
    this.pointer = null;
  };

  constructor(
    private readonly viewport: CameraView,
    private readonly canvas: HTMLCanvasElement,
    private readonly hasFocus: FocusCheck = () => typeof document === 'undefined' || document.hasFocus(),
  ) {
    this.viewportAdapter = new Proxy(viewport, {
      get: (target, property) => {
        if (property === 'toWorld') return (x: number, y: number) => this.toWorld(x, y);
        if (property === 'pickEntity' && target.pickEntity) {
          return (x: number, y: number, tolerance?: number, accept?: (eid: number) => boolean) => {
            const at = this.toViewportPoint(x, y);
            return target.pickEntity!(at.x, at.y, tolerance, accept);
          };
        }
        const value = Reflect.get(target, property, target) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    canvas.addEventListener('pointerenter', this.onPointerEnter);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    if (typeof document !== 'undefined') {
      // Panels sit above the canvas; follow the pointer across them too
      document.addEventListener('pointermove', this.onPointerEnter);
      document.documentElement.addEventListener('pointerleave', this.onPointerLeave);
    }
  }

  get viewportForInput(): CameraView {
    return this.viewportAdapter;
  }

  setSettings(next: Partial<CameraSettings>): void {
    if (next.edgeScroll !== undefined) this.settings.edgeScroll = next.edgeScroll;
    if (Number.isFinite(next.dragSpeed)) this.settings.dragSpeed = Math.max(0.1, next.dragSpeed!);
    if (Number.isFinite(next.edgeScrollZone)) this.settings.edgeScrollZone = Math.max(0, next.edgeScrollZone!);
    if (Number.isFinite(next.edgeScrollSpeed)) this.settings.edgeScrollSpeed = Math.max(0, next.edgeScrollSpeed!);
    if (Number.isFinite(next.panSpeed)) this.settings.panSpeed = Math.max(0, next.panSpeed!);
    if (Number.isFinite(next.zoomSpeed)) this.settings.zoomSpeed = Math.max(0.01, Math.min(1, next.zoomSpeed!));
    if (Number.isFinite(next.hudScale)) this.settings.hudScale = Math.max(0.5, Math.min(2, next.hudScale!));
    this.viewport.zoomSpeed = this.settings.zoomSpeed;
  }

  toWorld(clientX: number, clientY: number): { x: number; y: number } {
    const screen = this.toViewportPoint(clientX, clientY);
    return this.viewport.toWorld(screen.x, screen.y);
  }

  toViewportPoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const width = rect.width || this.viewport.screenWidth;
    const height = rect.height || this.viewport.screenHeight;
    return {
      x: (clientX - rect.left) * (this.viewport.screenWidth / width),
      y: (clientY - rect.top) * (this.viewport.screenHeight / height),
    };
  }

  update(
    elapsedSeconds: number,
    keys: ReadonlySet<string>,
    hudContains: (clientX: number, clientY: number) => boolean = () => false,
    suspendPointerPan = false,
  ): void {
    if (this.destroyed) return;
    if (!this.hasFocus()) return;
    const dt = Math.max(0, elapsedSeconds);
    let dx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    let dy = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
    let edgeX = 0;
    let edgeY = 0;

    if (this.settings.edgeScroll && this.hovered && this.pointer && !suspendPointerPan) {
      const rect = this.canvas.getBoundingClientRect();
      const localX = this.pointer.x - rect.left;
      const localY = this.pointer.y - rect.top;
      const overHud = hudContains(this.pointer.x, this.pointer.y);
      const edge = Math.min(this.settings.edgeScrollZone, overHud ? HUD_EDGE : Infinity);
      if (localX <= edge) edgeX -= 1;
      if (localX >= (rect.width || this.viewport.screenWidth) - edge) edgeX += 1;
      if (localY <= edge) edgeY -= 1;
      if (localY >= (rect.height || this.viewport.screenHeight) - edge) edgeY += 1;
    }

    dx += edgeX;
    dy += edgeY;
    if (dx === 0 && dy === 0) return;
    const magnitude = Math.hypot(dx, dy);
    const screenSpeed = edgeX !== 0 || edgeY !== 0 ? this.settings.edgeScrollSpeed : this.settings.panSpeed;
    const rect = this.canvas.getBoundingClientRect();
    const speedX = screenSpeed * (this.viewport.screenWidth / (rect.width || this.viewport.screenWidth)) /
      Math.max(this.viewport.scale.x, 0.0001);
    const speedY = screenSpeed * (this.viewport.screenHeight / (rect.height || this.viewport.screenHeight)) /
      Math.max(this.viewport.scale.y, 0.0001);
    this.viewport.moveCenter(
      this.viewport.center.x + (dx / magnitude) * speedX * dt,
      this.viewport.center.y + (dy / magnitude) * speedY * dt,
    );
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.canvas.removeEventListener('pointerenter', this.onPointerEnter);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointermove', this.onPointerEnter);
      document.documentElement.removeEventListener('pointerleave', this.onPointerLeave);
    }
    this.pointer = null;
    this.hovered = false;
  }
}
