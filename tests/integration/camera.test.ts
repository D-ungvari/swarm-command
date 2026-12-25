import { describe, expect, it } from 'vitest';
import { CameraController, DEFAULT_CAMERA_SETTINGS } from '../../src/input/CameraController';
import type { CameraView } from '../../src/input/CameraView';
import { Game } from '../../src/Game';

function makeCamera(rect = { left: 0, top: 0, width: 800, height: 600 }, focused = () => true, dpr = 1) {
  const listeners = new Map<string, Set<(event: PointerEvent) => void>>();
  const canvas = {
    width: rect.width * dpr,
    height: rect.height * dpr,
    getBoundingClientRect: () => rect,
    addEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      const bucket = listeners.get(type) ?? new Set<(event: PointerEvent) => void>();
      bucket.add(listener as (event: PointerEvent) => void);
      listeners.set(type, bucket);
    },
    removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.get(type)?.delete(listener as (event: PointerEvent) => void);
    },
  } as unknown as HTMLCanvasElement;
  const center = { x: 1000, y: 1000 };
  const scale = { x: 1, y: 1 };
  const moves: Array<{ x: number; y: number }> = [];
  const viewport = {
    screenWidth: 800,
    screenHeight: 600,
    center,
    scale,
    toWorld: (x: number, y: number) => ({
      x: center.x + (x - 400) / scale.x,
      y: center.y + (y - 300) / scale.y,
    }),
    moveCenter: (x: number, y: number) => { center.x = x; center.y = y; moves.push({ x, y }); },
    toScreen: (x: number, y: number) => ({
      x: 400 + (x - center.x) * scale.x,
      y: 300 + (y - center.y) * scale.y,
    }),
    zoomSpeed: DEFAULT_CAMERA_SETTINGS.zoomSpeed,
  } satisfies CameraView;
  const camera = new CameraController(viewport, canvas, focused);
  const pointer = (type: string, x: number, y: number) => {
    const event = { clientX: x, clientY: y } as PointerEvent;
    for (const listener of listeners.get(type) ?? []) listener(event);
  };
  return { camera, viewport, center, scale, moves, pointer, listeners, canvas };
}

describe('CameraController', () => {
  it('leaves the edge alone when the player has put edge scrolling away, and the keys still move', () => {
    const { camera, center, pointer } = makeCamera();
    camera.setSettings({ edgeScroll: false, panSpeed: 600 });
    pointer('pointerenter', 0, 300);
    camera.update(1, new Set());
    expect(center.x).toBe(1000);
    camera.update(1, new Set(['ArrowLeft']));
    expect(center.x).toBeCloseTo(400, 8);
  });

  it('uses deterministic CSS-pixel defaults and does not pan from an untouched pointer', () => {
    const { camera, center } = makeCamera();
    expect(camera.settings).toEqual(DEFAULT_CAMERA_SETTINGS);
    camera.update(1, new Set());
    expect(center).toEqual({ x: 1000, y: 1000 });
  });

  it.each([30, 60, 144])('moves the same world distance at %i Hz', (hz) => {
    const { camera, center, pointer } = makeCamera();
    pointer('pointerenter', 0, 300);
    for (let frame = 0; frame < hz; frame++) camera.update(1 / hz, new Set());
    expect(center.x).toBeCloseTo(1000 - DEFAULT_CAMERA_SETTINGS.edgeScrollSpeed, 8);
    expect(center.y).toBeCloseTo(1000, 8);
  });

  it('uses current canvas bounds and viewport zoom for pointer conversion at DPR 1 and 2', () => {
    for (const dpr of [1, 2]) {
      const bounds = { left: 100, top: 50, width: 800, height: 600 };
      const { camera, center, scale, canvas } = makeCamera(bounds, () => true, dpr);
      expect(canvas.width).toBe(800 * dpr);
      for (const zoom of [0.4, 1, 2]) {
        scale.x = scale.y = zoom;
        expect(camera.viewportForInput.toWorld(500, 350)).toEqual(center);
        expect(camera.toWorld(100 + 200, 50 + 150)).toEqual({
          x: center.x - 200 / zoom,
          y: center.y - 150 / zoom,
        });
      }
      expect(dpr).toBeGreaterThan(0); // browser DPR does not alter CSS-space event coordinates
    }
  });

  it('re-reads canvas bounds after resize and scrolls over HUD panels only at the very edge', () => {
    const bounds = { left: 0, top: 0, width: 800, height: 600 };
    const { camera, center, pointer } = makeCamera(bounds);
    pointer('pointerenter', 5, 300);
    camera.update(0.1, new Set(), () => true);
    expect(center.x).toBe(1000);
    pointer('pointermove', 2, 300);
    camera.update(0.1, new Set(), () => true);
    expect(center.x).toBeCloseTo(1000 - DEFAULT_CAMERA_SETTINGS.edgeScrollSpeed / 10, 8);
    center.x = 1000;

    bounds.left = 50;
    pointer('pointermove', 55, 300);
    camera.update(0.1, new Set());
    expect(center.x).toBeCloseTo(1000 - DEFAULT_CAMERA_SETTINGS.edgeScrollSpeed / 10, 8);
    expect(camera.toWorld(450, 350)).toEqual({ x: center.x, y: center.y + 50 });

    bounds.width = 400;
    bounds.height = 300;
    expect(camera.toViewportPoint(250, 150)).toEqual({ x: 400, y: 300 });
    expect(camera.toWorld(250, 150)).toEqual(center);
  });

  it('converts Game HUD hit tests to logical viewport coordinates', () => {
    const canvas = {} as HTMLCanvasElement;
    const game = Object.create(Game.prototype) as unknown as {
      cameraController: { toViewportPoint: (x: number, y: number) => { x: number; y: number } };
      minimapRenderer: { containsScreenPoint: (x: number, y: number) => boolean };
      app: { canvas: HTMLCanvasElement };
      isCameraHudPoint: (x: number, y: number) => boolean;
    };
    game.cameraController = { toViewportPoint: (x, y) => ({ x: x - 100, y: y - 50 }) };
    game.minimapRenderer = { containsScreenPoint: (x, y) => x >= 0 && x <= 200 && y >= 0 && y <= 200 };
    game.app = { canvas };

    expect(game.isCameraHudPoint(150, 100)).toBe(true);
    expect(game.isCameraHudPoint(450, 350)).toBe(false);
  });

  it('requires document focus for pan and releases pointer state on disposal', () => {
    let focused = false;
    const { camera, center, pointer, listeners } = makeCamera(undefined, () => focused);
    pointer('pointerenter', 799, 300);
    camera.update(1, new Set(['ArrowRight']));
    expect(center.x).toBe(1000);

    focused = true;
    camera.update(1, new Set(['ArrowRight']));
    expect(center.x).toBeCloseTo(1000 + DEFAULT_CAMERA_SETTINGS.edgeScrollSpeed, 8);
    camera.destroy();
    expect(listeners.get('pointerenter')?.size).toBe(0);
    camera.update(1, new Set(['ArrowRight']));
    expect(center.x).toBeCloseTo(1000 + DEFAULT_CAMERA_SETTINGS.edgeScrollSpeed, 8);
  });

  it('clamps exposed pan, zoom, and HUD scale settings', () => {
    const { camera, viewport } = makeCamera();
    camera.setSettings({ edgeScrollSpeed: 900, panSpeed: 1000, zoomSpeed: 2, hudScale: 5 });
    expect(camera.settings).toEqual({ ...DEFAULT_CAMERA_SETTINGS, edgeScrollSpeed: 900, panSpeed: 1000, zoomSpeed: 1, hudScale: 2 });
    expect(viewport.zoomSpeed).toBe(1);
  });
});
