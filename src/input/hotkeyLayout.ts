export type HotkeyLayout = 'standard' | 'grid';

const STORAGE_KEY = 'swarm-hotkeys';
const GRID = 'QWERTASDFGZXCVB';

/** Grid layout: the key sits where the button sits. */
export const gridKey = (slot: number): string => `Key${GRID[slot]}`;

export function getHotkeyLayout(): HotkeyLayout {
  return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === 'grid' ? 'grid' : 'standard';
}

export function setHotkeyLayout(layout: HotkeyLayout): void { localStorage.setItem(STORAGE_KEY, layout); }
