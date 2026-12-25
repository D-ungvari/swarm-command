import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } });
});
afterEach(() => vi.unstubAllGlobals());

const load = (): Promise<typeof import('../../src/input/cameraOptions')> => import('../../src/input/cameraOptions');

describe('Camera options', () => {
  it('leaves the camera as it was until something is changed', async () => {
    expect((await load()).cameraSettings()).toEqual({ panSpeed: 1500, edgeScrollSpeed: 1500, dragSpeed: 1, edgeScroll: true, zoomSpeed: 0.1 });
  });

  it('tells the match at once and is still there the next time', async () => {
    const options = await load();
    const heard = vi.fn();
    const forget = options.onCameraOptions(heard);
    options.setCameraOptions({ keys: 100, edgeScroll: false, zoomStep: 'coarse' });
    expect(heard).toHaveBeenLastCalledWith({ panSpeed: 6000, edgeScrollSpeed: 1500, dragSpeed: 1, edgeScroll: false, zoomSpeed: 0.2 });
    forget();
    options.setCameraOptions({ drag: 0 });
    expect(heard).toHaveBeenCalledTimes(1);
    vi.resetModules();
    expect((await load()).cameraOptions()).toEqual({ keys: 100, edge: 50, drag: 0, edgeScroll: false, zoomStep: 'coarse' });
  });

  it('puts up with what something else has written there', async () => {
    store.set('swarm-camera', '{"keys":"fast","edge":900,"zoomStep":"giant"}');
    expect((await load()).cameraOptions()).toEqual({ keys: 50, edge: 100, drag: 50, edgeScroll: true, zoomStep: 'normal' });
    store.set('swarm-camera', 'not json');
    vi.resetModules();
    expect((await load()).cameraOptions().keys).toBe(50);
  });
});
