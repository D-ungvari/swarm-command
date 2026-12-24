import type { Model } from './kit';
import { applyLods, simplifierReady } from './kit/lod';
import type { LodResult } from './kit/lodCore';
import { shapeOf, type ModelShape } from './kit/model';
import { runSkeleton } from './kit/skeleton';
import { ALL_MODELS, type ModelPlan } from './modelList';
import { getModel } from './models';
import type { ModelAnswer, ModelRequest } from './modelWorker';

const MAX_WORKERS = 4;

interface Hand {
  worker: Worker;
  /** Model it is working on, or -1. */
  busy: number;
  /** Models it has built whose lighter levels are still missing. */
  held: number[];
}

/**
 * Builds the models in workers: the early ones with their lighter levels, then the full level of all others, then their lighter ones. The page only runs their skeletons
 * (joints, measurements, animation), before or after, and fills in the shapes. Without workers, or if one fails, the page builds
 * the rest itself.
 */
export class ModelPool {
  /** False: models are built on this thread, all levels at once. Development pages that take pictures switch it off. */
  active = typeof Worker !== 'undefined';
  private hands: Hand[] = [];
  /** How many workers may work on models a match does not start with. */
  private crew = Infinity;
  /** Models no worker has begun, in the order in which they are wanted. */
  private waiting: number[];
  private readonly begun = new Set<number>();
  /** Models a match starts with. */
  private early: ReadonlySet<number> = new Set();
  /** Finished work whose skeleton is not there yet. */
  private readonly shapes = new Map<number, ModelShape>();
  private readonly levels = new Map<number, LodResult>();
  /** Skeletons without a shape yet. */
  private readonly hollow = new Map<number, Model>();
  /** Models that have the shape a worker made. */
  private readonly joined = new Set<number>();
  /** Milliseconds a worker needed for the skeleton of a finished model that has none here yet. */
  private readonly bones = new Map<number, number>();
  private waiters: Array<() => void> = [];
  /** Told of every model whose shape has arrived. */
  onShape: (model: Model) => void = () => undefined;

  constructor(ids: readonly number[] = []) { this.waiting = [...ids]; }

  /** What to build and in which order. May change until all is built, for example when another map is chosen. */
  plan({ early, all }: Pick<ModelPlan, 'early' | 'all'>): void {
    this.early = new Set(early);
    if (this.active) this.waiting = all.filter((id) => !this.begun.has(id));
  }

  /** Number of skeletons that have no shape yet. */
  get missing(): number { return this.hollow.size; }

  isHollow(model: Model): boolean { return model.geometry.index === null; }

  /** Let `share` (0..1) of the workers begin. Later calls may add more. */
  open(share: number): void {
    const most = Math.min(MAX_WORKERS, (navigator.hardwareConcurrency || 2) - 1);
    const count = Math.max(1, Math.round(most * share));
    while (this.active && this.waiting.length > 0 && this.hands.length < count) this.hire();
  }

  /** Let only this many workers go on once the early models are done. With 0 they wait for the next call. */
  limit(crew: number): void {
    this.crew = crew;
    for (const hand of [...this.hands]) if (hand.busy < 0) this.employ(hand);
  }

  /** Run the skeleton of a model; its shape is filled in as soon as a worker has made it. */
  request(id: number): Model {
    const model = runSkeleton(() => getModel(ALL_MODELS[id]));
    this.bones.delete(id);
    if (!this.isHollow(model)) return model;
    this.hollow.set(id, model);
    this.join(id);
    return model;
  }

  /** Is one of these models without a shape? */
  lacks(ids: readonly number[]): boolean { return this.hollow.size > 0 && ids.some((id) => this.hollow.has(id)); }

  /** A finished model whose skeleton is quick to run, or -1. */
  quickest(limit: number): number {
    let best = -1;
    let least = limit;
    for (const [id, ms] of this.bones) if (ms <= least) { best = id; least = ms; }
    return best;
  }

  /** Resolves when a worker has finished something or failed. */
  next(): Promise<void> { return new Promise((resolve) => { this.waiters.push(resolve); }); }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const resolve of waiters) resolve();
  }

  /** This model is about to be drawn: do not wait for its shape any longer. */
  finish(model: Model): void {
    for (const [id, hollow] of this.hollow) if (hollow === model) { this.buildHere(id, this.active); return; }
  }

  /** Build a shape here and now. The lighter levels still come from a worker if `awaited`. */
  private buildHere(id: number, awaited: boolean): void {
    const hollow = this.hollow.get(id)!;
    this.hollow.delete(id);
    const model = ALL_MODELS[id]();
    if (awaited) {
      hollow.adopt(shapeOf(model));
      this.joined.add(id);
    } else {
      const { lods } = model;
      hollow.adopt(shapeOf(model));
      hollow.setLevels(lods);
    }
    this.onShape(hollow);
    this.wake();
  }

  private hire(): void {
    try {
      const hand: Hand = { worker: new Worker(new URL('./modelWorker.ts', import.meta.url), { type: 'module' }), busy: -1, held: [] };
      hand.worker.onmessage = (event: MessageEvent<ModelAnswer>) => this.receive(hand, event.data);
      hand.worker.onerror = (event) => { event.preventDefault?.(); this.fail(event.message); };
      this.hands.push(hand);
      this.employ(hand);
    } catch (error) {
      this.fail(String(error));
    }
  }

  private employ(hand: Hand): void {
    const request = this.choose(hand);
    if (request) { hand.busy = request.id; this.begun.add(request.id); hand.worker.postMessage(request); } else if (this.crew > 0) this.retire(hand);
  }

  private choose(hand: Hand): ModelRequest | null {
    const { waiting, crew } = this;
    const { held } = hand;
    const early = held.findIndex((id) => this.early.has(id));
    if (waiting.length > 0 && this.early.has(waiting[0])) return { task: 'shape', id: waiting.shift()! };
    if (early >= 0) return { task: 'levels', id: held.splice(early, 1)[0] };
    if (crew === 0) return null;
    if (waiting.length > 0 && this.hands.indexOf(hand) < crew) return { task: 'shape', id: waiting.shift()! };
    return held.length > 0 ? { task: 'levels', id: held.shift()! } : null;
  }

  private receive(hand: Hand, { id, bones, shape, levels, error }: ModelAnswer): void {
    if (!this.hands.includes(hand)) return;
    hand.busy = -1;
    if (error !== undefined) { this.fail(error); return; }
    if (shape) {
      hand.held.push(id);
      // Unless the page could not wait
      if (!this.joined.has(id)) this.shapes.set(id, shape);
      if (!this.hollow.has(id) && !this.joined.has(id)) this.bones.set(id, bones ?? Infinity);
    }
    if (levels) this.levels.set(id, levels);
    this.employ(hand);
    this.join(id);
    this.wake();
  }

  /** Bring skeleton, shape and levels of a model together, as far as they are there. */
  private join(id: number): void {
    const hollow = this.hollow.get(id);
    const shape = this.shapes.get(id);
    if (hollow && shape) {
      this.shapes.delete(id);
      if (shape.frame !== hollow.frame) {
        console.warn(`Model ${id} does not match its skeleton and is built on the page`);
        this.buildHere(id, false);
        return;
      }
      this.hollow.delete(id);
      hollow.adopt(shape);
      this.joined.add(id);
      this.onShape(hollow);
    }
    const levels = this.levels.get(id);
    if (!levels || !this.joined.has(id)) return;
    this.levels.delete(id);
    const model = getModel(ALL_MODELS[id]);
    model.setLevels(applyLods(model.geometry, levels));
  }

  /** Each worker holds several megabytes, so it ends when there is nothing left for it. */
  private retire(hand: Hand): void {
    hand.worker.terminate();
    this.hands.splice(this.hands.indexOf(hand), 1);
  }

  private stop(): void {
    for (const { worker } of this.hands) worker.terminate();
    this.hands = [];
  }

  private fail(reason: string): void {
    if (!this.active) return;
    console.warn(`Models are built without workers: ${reason}`);
    this.active = false;
    this.waiting.length = 0;
    this.shapes.clear();
    this.bones.clear();
    this.levels.clear();
    this.stop();
    this.wake();
  }

  /** After a failure: build what has no shape yet, one model per call. False when there is nothing left. */
  async rescueNext(): Promise<boolean> {
    await simplifierReady;
    const next = this.hollow.keys().next();
    if (next.done) return false;
    this.buildHere(next.value, false);
    return true;
  }
}

export const modelPool = new ModelPool();
