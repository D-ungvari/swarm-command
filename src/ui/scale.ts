/** Interface size. Panels are drawn for a 1080 px high window and grow or shrink with it. */
export type UiSize = 'small' | 'normal' | 'large';

const STORAGE_KEY = 'swarm-ui-size';
const FACTOR: Record<UiSize, number> = { small: 0.85, normal: 1, large: 1.2 };
let current = 1;

export function getUiSize(): UiSize {
  const value = localStorage.getItem(STORAGE_KEY);
  return value === 'small' || value === 'large' ? value : 'normal';
}

/** Below 0.78 the labels stop being readable; narrow windows give way before panels overlap. */
export function scaleFor(width: number, height: number, factor: number): number {
  return Math.max(0.6, Math.min(Math.max(0.78, Math.min(2.4, height / 1080)) * factor, width / 1180));
}

export function applyUiScale(): void {
  current = scaleFor(window.innerWidth, window.innerHeight, FACTOR[getUiSize()]);
  document.documentElement.style.setProperty('--ui', String(current));
}

export function setUiSize(size: UiSize): void {
  localStorage.setItem(STORAGE_KEY, size);
  applyUiScale();
  window.dispatchEvent(new Event('resize'));
}

export const uiScale = (): number => current;
