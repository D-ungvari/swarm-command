import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnimState, Model, ModelFactory } from '../../src/render3d/kit';
import { block } from '../../src/render3d/kit/geometry';
import { simplifierReady } from '../../src/render3d/kit/lod';
import { skeleton } from '../../src/render3d/kit/skeleton';
import { ALL_MODELS } from '../../src/render3d/modelList';
import { modelPool, ModelPool } from '../../src/render3d/modelPool';
import { buffersOf, ModelWorkshop, type ModelRequest } from '../../src/render3d/modelWorker';
import { STRUCTURE_MODELS, UNIT_MODELS } from '../../src/render3d/models';
import { BuildingType, UnitType } from '../../src/constants';

/** A worker as the page sees one: messages are cloned both ways and answered later. */
class FakeWorker {
  static made = 0;
  static ended = 0;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  protected readonly workshop = new ModelWorkshop();
  constructor() { FakeWorker.made++; }
  postMessage(request: ModelRequest): void {
    void this.workshop.answer(structuredClone(request)).then((answer) => {
      const received = structuredClone(answer, { transfer: buffersOf(answer) });
      setTimeout(() => this.onmessage?.({ data: received }), 0);
    });
  }
  terminate(): void { FakeWorker.ended++; }
}
class BrokenWorker extends FakeWorker {
  override postMessage(): void { setTimeout(() => this.onerror?.({ message: 'blocked' }), 0); }
}

const idOf = (factory: ModelFactory | undefined): number => ALL_MODELS.indexOf(factory!);
const contents = ({ geometry, lods, volume, frame }: Model): unknown => ({
  lods, volume, frame,
  index: Array.from(geometry.index!.array),
  attributes: Object.fromEntries(Object.entries(geometry.attributes).map(([name, { array, itemSize, normalized }]) => [name, { itemSize, normalized, kind: array.constructor.name, values: Array.from(array) }])),
});
/** Same numbers? Written out only by name, for a readable failure. */
const expectSame = (a: Model, b: Model): void => { expect(JSON.stringify(contents(a)) === JSON.stringify(contents(b))).toBe(true); };

describe('models from workers', () => {
  beforeAll(() => simplifierReady);
  beforeEach(() => { vi.unstubAllGlobals(); FakeWorker.made = FakeWorker.ended = 0; });

  it('are the same as those built on the page: Siege Tank, Zergling, Hatchery', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 });
    const factories = [UNIT_MODELS[UnitType.SiegeTank]!, UNIT_MODELS[UnitType.Zergling]!, STRUCTURE_MODELS[BuildingType.Hatchery]!];
    const pool = new ModelPool(factories.map(idOf));
    pool.open(0.3);
    expect(FakeWorker.made).toBe(1);
    pool.open(1);
    // Two skeletons before their shapes, one long after
    const models = factories.slice(0, 2).map((factory) => pool.request(idOf(factory)));
    expect(pool.missing).toBe(2);
    expect(models.every((model) => pool.isHollow(model))).toBe(true);
    await vi.waitFor(() => { for (const model of models) expect(model.lods).toHaveLength(3); }, { timeout: 20000 });
    await vi.waitFor(() => expect(FakeWorker.ended).toBe(3), { timeout: 20000 });
    models.push(pool.request(idOf(factories[2])));
    while (pool.missing > 0) await pool.next();
    // Playable now, with the full level at least; the lighter ones follow
    for (const model of models) expect(model.lods[0].count).toBeGreaterThan(1000);
    await vi.waitFor(() => { for (const model of models) expect(model.lods).toHaveLength(3); }, { timeout: 20000 });
    expect(FakeWorker.made).toBe(3);
    expect(FakeWorker.ended).toBe(3);
    factories.forEach((factory, i) => {
      const direct = factory();
      expect(direct.lods).toHaveLength(3); // makes them
      expect(models[i].version).toBe(2);
      expectSame(models[i], direct);
    });
  }, 60000);

  it('are built on the page when workers fail', async () => {
    vi.stubGlobal('Worker', BrokenWorker);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const factory = UNIT_MODELS[UnitType.Marine]!;
    const pool = new ModelPool([idOf(factory)]);
    pool.open(1);
    const model = pool.request(idOf(factory));
    await pool.next();
    expect(pool.active).toBe(false);
    expect(pool.missing).toBe(1);
    expect(await pool.rescueNext()).toBe(true);
    expect(await pool.rescueNext()).toBe(false);
    expectSame(model, factory());
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  }, 30000);

  it('do not leave stand-ins where model files keep shapes to use again', () => {
    skeleton.on = true;
    try { expect(block(1, 1, 1).getAttribute('position').count).toBeGreaterThan(3); } finally { skeleton.on = false; }
  });

  it('are not used where there are none', () => { expect(modelPool.active).toBe(false); });

  // The page animates the skeleton it made itself, so that must not depend on shapes it never saw
  it('have a skeleton that measures and moves like the real model, every one of them', () => {
    const state: AnimState = {
      time: 3.7, seed: 0.3, move: 0.8, stride: 1.3, turn: 0.4, sinceAttack: 0.2, attackPeriod: 0.9, contactAt: 0.15, chained: 1, combat: 0.7, aim: 0.5, aloft: 0.4, lock: 0.3,
      alt: 0.6, work: 0.5, cargo: 1, death: 0.2, build: 0.9, busy: 0.8, health: 0.4, open: 0.6, research: 0.5, sinceScan: 0.4, sinceOpen: 0.3, progress: 0.6,
    };
    const wrong: number[] = [];
    ALL_MODELS.forEach((factory, id) => {
      const real = factory();
      skeleton.on = true;
      let bones: Model;
      try { bones = factory(); } finally { skeleton.on = false; }
      const moves = (model: Model): string => { const out: number[] = []; model.animate(model.poses, state); for (const pose of Object.values(model.poses)) out.push(...Object.values(pose)); return out.join(); };
      if (bones.frame !== real.frame || moves(bones) !== moves(real)) wrong.push(id);
    });
    expect(wrong).toEqual([]);
  }, 120000);
});
