import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnimState, Model, ModelFactory } from '../../src/render3d/kit';
import { simplifierReady } from '../../src/render3d/kit/lod';
import { runSkeleton } from '../../src/render3d/kit/skeleton';
import { ALL_MODELS, modelPlan } from '../../src/render3d/modelList';
import { modelPool, ModelPool } from '../../src/render3d/modelPool';
import { buffersOf, ModelWorkshop, type ModelRequest } from '../../src/render3d/modelWorker';
import { PROP_MODELS, STRUCTURE_MODELS, UNIT_MODELS } from '../../src/render3d/models';
import { THEMES } from '../../src/render3d/world/themes';
import type { TerrainTheme } from '../../src/map/layouts';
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
  }, 600_000);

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

  it('can be had at once when one is needed before its worker is done', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const factory = UNIT_MODELS[UnitType.Reaper]!;
    const pool = new ModelPool([idOf(factory)]);
    const arrived: Model[] = [];
    pool.onShape = (model) => { arrived.push(model); };
    pool.open(1);
    const model = pool.request(idOf(factory));
    pool.finish(model);
    expect(pool.isHollow(model)).toBe(false);
    expect(pool.missing).toBe(0);
    // The lighter levels still come from the worker, and the shape does not come twice
    await vi.waitFor(() => expect(FakeWorker.ended).toBe(1), { timeout: 20000 });
    expect(arrived.length === 1 && arrived[0] === model).toBe(true);
    expectSame(model, factory());
  }, 30000);

  it('that a match does not start with wait until they are allowed', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 });
    const early = idOf(UNIT_MODELS[UnitType.Zergling]);
    const later = [UnitType.Baneling, UnitType.Hellion].map((type) => idOf(UNIT_MODELS[type]));
    const pool = new ModelPool([early, ...later]);
    pool.plan({ early: [early], all: [early, ...later] });
    pool.limit(0);
    pool.open(1);
    const models = [early, ...later].map((id) => pool.request(id));
    // Its lighter levels are made too, for the first frames
    await vi.waitFor(() => expect(models[0].lods).toHaveLength(3), { timeout: 20000 });
    expect(pool.missing).toBe(2);
    expect(FakeWorker.ended).toBe(0);
    pool.limit(1);
    expect(FakeWorker.ended).toBe(2);
    await vi.waitFor(() => expect(FakeWorker.ended).toBe(3), { timeout: 20000 });
    for (const model of models) expect(model.lods).toHaveLength(3);
  }, 600_000);

  it('come in an order in which a match can start early', () => {
    expect(new Set(ALL_MODELS).size).toBe(ALL_MODELS.length);
    const all = [UNIT_MODELS, STRUCTURE_MODELS, PROP_MODELS].flatMap((set) => Object.values(set)).filter((factory) => factory !== undefined);
    expect(all.filter((factory) => !ALL_MODELS.includes(factory))).toEqual([]);
    const { scenery, early, all: planned } = modelPlan('verdant');
    expect(early.slice(0, scenery.length)).toEqual(scenery);
    expect(planned.slice(0, early.length)).toEqual(early);
    for (const factory of [STRUCTURE_MODELS[BuildingType.CommandCenter], STRUCTURE_MODELS[BuildingType.Hatchery], UNIT_MODELS[UnitType.SCV], UNIT_MODELS[UnitType.Overlord], PROP_MODELS.larva]) {
      expect(early).toContain(idOf(factory));
    }
  });

  it('are only those of the chosen map', () => {
    const themes = Object.keys(THEMES) as TerrainTheme[];
    const plans = themes.map(modelPlan);
    const everywhere = new Set(plans.flatMap(({ all }) => all));
    expect(everywhere.size).toBe(ALL_MODELS.length);
    themes.forEach((theme, i) => {
      const { scenery, all } = plans[i];
      expect(new Set(all).size).toBe(all.length);
      expect(all).not.toContain(-1);
      for (const name of ['minerals', 'geyser', 'rocks', ...THEMES[theme].doodads.map(({ model }) => model)]) expect(scenery).toContain(idOf(PROP_MODELS[name]));
      // What is left out grows on other maps only
      const used = new Set(THEMES[theme].doodads.map(({ model }) => model));
      const elsewhere = new Set(themes.flatMap((other) => THEMES[other].doodads.map(({ model }) => model)).filter((name) => !used.has(name)));
      expect(ALL_MODELS.length - all.length).toBe(elsewhere.size);
      for (const name of elsewhere) expect(all).not.toContain(idOf(PROP_MODELS[name]));
    });
  });

  it('follow when another map is chosen, without building anything twice', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 });
    const chosen = ['geyser', 'crate', 'pipe'].map((name) => idOf(PROP_MODELS[name]));
    const pool = new ModelPool();
    pool.plan({ early: chosen.slice(0, 1), all: chosen.slice(0, 1) });
    pool.open(1);
    const first = pool.request(chosen[0]);
    await vi.waitFor(() => expect(FakeWorker.ended).toBe(1), { timeout: 20000 });
    pool.plan({ early: chosen, all: chosen });
    pool.open(1);
    const others = chosen.slice(1).map((id) => pool.request(id));
    await vi.waitFor(() => expect(FakeWorker.ended).toBe(2), { timeout: 20000 });
    expect(pool.missing).toBe(0);
    expect(first.version).toBe(2);
    for (const model of others) expect(model.lods.length).toBeGreaterThan(0);
  }, 600_000);

  it('do not leave stand-ins where model files keep shapes to use again', () => {
    const factory = STRUCTURE_MODELS[BuildingType.Barracks]!;
    runSkeleton(factory);
    const after = factory();
    expect(after.stats.triangles).toBeGreaterThan(10000);
    runSkeleton(factory);
    expectSame(factory(), after);
  }, 600_000);

  it('are not used where there are none', () => { expect(modelPool.active).toBe(false); });

  // The page animates the skeleton it made itself, so that must not depend on shapes it never saw
  it('have a skeleton that measures and moves like the real model, every one of them', () => {
    const state: AnimState = {
      time: 3.7, seed: 0.3, move: 0.8, stride: 1.3, turn: 0.4, sinceAttack: 0.2, attackPeriod: 0.9, contactAt: 0.15, chained: 1, combat: 0.7, cast: 0.6, aim: 0.5, aloft: 0.4, lock: 0.3,
      alt: 0.6, work: 0.5, cargo: 1, death: 0.2, build: 0.9, busy: 0.8, health: 0.4, open: 0.6, research: 0.5, sinceScan: 0.4, sinceOpen: 0.3, progress: 0.6,
    };
    const wrong: number[] = [];
    ALL_MODELS.forEach((factory, id) => {
      const real = factory();
      const bones = runSkeleton(factory);
      const moves = (model: Model): string => { const out: number[] = []; model.animate(model.poses, state); for (const pose of Object.values(model.poses)) out.push(...Object.values(pose)); return out.join(); };
      if (bones.frame !== real.frame || moves(bones) !== moves(real)) wrong.push(id);
    });
    expect(wrong).toEqual([]);
  }, 600_000);
});
