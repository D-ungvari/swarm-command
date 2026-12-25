import type { CameraSettings } from './CameraController';

/** What the player set for the camera. Speeds run from 0 to 100. */
export interface CameraOptions { keys: number; edge: number; drag: number; edgeScroll: boolean; zoomStep: 'fine' | 'normal' | 'coarse' }

const STORAGE_KEY = 'swarm-camera';
const DEFAULTS: Readonly<CameraOptions> = { keys: 50, edge: 50, drag: 50, edgeScroll: true, zoomStep: 'normal' };
const ZOOM: Record<CameraOptions['zoomStep'], number> = { fine: 0.05, normal: 0.1, coarse: 0.2 };
/** Pixels a second at the middle of the sliders. */
const SPEED = 1500;
const listeners = new Set<(settings: Partial<CameraSettings>) => void>();
let current: CameraOptions | null = null;

const speed = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : fallback);

export function cameraOptions(): CameraOptions {
  if (current) return current;
  let saved: Partial<CameraOptions> = {};
  try { saved = (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {}) as Partial<CameraOptions>; } catch { /* written by something else */ }
  current = {
    keys: speed(saved.keys, DEFAULTS.keys), edge: speed(saved.edge, DEFAULTS.edge), drag: speed(saved.drag, DEFAULTS.drag),
    edgeScroll: saved.edgeScroll !== false, zoomStep: saved.zoomStep && saved.zoomStep in ZOOM ? saved.zoomStep : DEFAULTS.zoomStep,
  };
  return current;
}

/** Four times as fast at the right end of a slider, a quarter as fast at the left. */
const factor = (value: number): number => 4 ** ((value - 50) / 50);

export function cameraSettings(): Partial<CameraSettings> {
  const { keys, edge, drag, edgeScroll, zoomStep } = cameraOptions();
  return { panSpeed: SPEED * factor(keys), edgeScrollSpeed: SPEED * factor(edge), dragSpeed: factor(drag), edgeScroll, zoomSpeed: ZOOM[zoomStep] };
}

export function setCameraOptions(change: Partial<CameraOptions>): void {
  current = { ...cameraOptions(), ...change };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  for (const listener of listeners) listener(cameraSettings());
}

/** Hear of every change until the returned function is called. */
export function onCameraOptions(listener: (settings: Partial<CameraSettings>) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
