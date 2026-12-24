import type { Model } from './kit';
import { applyLods, simplifierReady } from './kit/lod';
import type { LodResult } from './kit/lodCore';
import { shapeOf, type ModelShape } from './kit/model';
import { skeleton } from './kit/skeleton';
import { ALL_MODELS } from './modelList';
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
 * Builds the models in workers: first the full level of every model, then the lighter ones. The page only runs their skeletons
 * (joints, measurements, animation), before or after, and fills in the shapes. Without workers, or if one fails, the page builds
 * the rest itself.
 */
export class ModelPool {
  /** False: models are built on this thread, all levels at once. Development pages that take pictures switch it off. */
  active = typeof Worker !== 'undefined';
  private hands: Hand[] = [];
  /** Models no worker has begun. */
  private readonly waiting: number[];
  /** Finished work whose skeleton is not there yet. */
  private readonly shapes = new Map<number, ModelShape>();
  private readonly levels = new Map<number, LodResult>();
  /** Skeletons without a shape yet. */
  private readonly hollow = new Map<number, Model>();
  /** Models that have the shape a worker made. */
  private readonly joined = new Set<number>();
  /** Called whenever a shape has arrived or the workers have failed. */
  private wake: () => void = () => undefined;

  constructor(ids: readonly number[] = ALL_MODELS.map((_, id) => id)) { this.waiting = [...ids]; }

  /** Number of skeletons that have no shape yet. */
  get missing(): number { return this.hollow.size; }

  isHollow(model: Model): boolean { return model.geometry.index === null; }

  /** Let `share` (0..1) of the workers begin. Later calls may add more. */
  open(share: number): void {
    const most = Math.min(MAX_WORKERS, (navigator.hardwareConcurrency || 2) - 1);
    const count = Math.max(1, Math.round(most * share));
    while (this.active && this.waiting.length > 0 && this.hands.length < count) this.hire();
  }

  /** Run the skeleton of a model; its shape is filled in as soon as a worker has made it. */
  request(id: number): Model {
    skeleton.on = true;
    let model: Model;
    try {
      model = getModel(ALL_MODELS[id]);
    } finally {
      skeleton.on = false;
    }
    if (!this.isHollow(model)) return model;
    this.hollow.set(id, model);
    this.join(id);
    return model;
  }

  /** Resolves when the next shape is there. */
  next(): Promise<void> { return new Promise((resolve) => { this.wake = resolve; }); }

  /** Build a model here and now, with all levels if possible. */
  buildHere(id: number): void {
    const hollow = this.hollow.get(id);
    if (!hollow) return;
    this.hollow.delete(id);
    const model = ALL_MODELS[id]();
    const { lods } = model;
    hollow.adopt(shapeOf(model));
    hollow.setLevels(lods);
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
    let task: ModelRequest['task'] = 'shape';
    let id = this.waiting.shift();
    if (id === undefined) { task = 'levels'; id = hand.held.shift(); }
    if (id === undefined) { this.retire(); return; }
    hand.busy = id;
    hand.worker.postMessage({ task, id } satisfies ModelRequest);
  }

  private receive(hand: Hand, { id, shape, levels, error }: ModelAnswer): void {
    if (!this.hands.includes(hand)) return;
    hand.busy = -1;
    if (error !== undefined) { this.fail(error); return; }
    if (shape) { this.shapes.set(id, shape); hand.held.push(id); }
    if (levels) this.levels.set(id, levels);
    this.employ(hand);
    this.join(id);
  }

  /** Bring skeleton, shape and levels of a model together, as far as they are there. */
  private join(id: number): void {
    const hollow = this.hollow.get(id);
    const shape = this.shapes.get(id);
    if (hollow && shape) {
      this.shapes.delete(id);
      if (shape.frame !== hollow.frame) {
        console.warn(`Model ${id} does not match its skeleton and is built on the page`);
        this.buildHere(id);
        return;
      }
      this.hollow.delete(id);
      hollow.adopt(shape);
      this.joined.add(id);
      this.wake();
    }
    const levels = this.levels.get(id);
    if (!levels || !this.joined.has(id)) return;
    this.levels.delete(id);
    const model = getModel(ALL_MODELS[id]);
    model.setLevels(applyLods(model.geometry, levels));
  }

  /** Each worker holds several megabytes, so they end when all models are done. */
  private retire(): void {
    if (this.waiting.length > 0 || this.hands.some(({ busy, held }) => busy >= 0 || held.length > 0)) return;
    this.stop();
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
    this.levels.clear();
    this.stop();
    this.wake();
  }

  /** After a failure: build what has no shape yet, one model per call. False when there is nothing left. */
  async rescueNext(): Promise<boolean> {
    await simplifierReady;
    const next = this.hollow.keys().next();
    if (next.done) return false;
    this.buildHere(next.value);
    return true;
  }
}

export const modelPool = new ModelPool();
