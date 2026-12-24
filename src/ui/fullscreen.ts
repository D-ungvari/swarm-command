type KeyboardLock = { lock?: (codes?: string[]) => Promise<void> };

/** Full screen with every key for the game. Browsers other than Chrome and Edge keep Ctrl+W and Escape for themselves. */
export async function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) { await document.exitFullscreen(); return; }
  await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  await (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard?.lock?.();
}
