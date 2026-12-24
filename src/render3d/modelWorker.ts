import { readLodInput } from './kit/lod';
import { computeLods, simplifierReady, type LodInput, type LodResult } from './kit/lodCore';
import { shapeOf, type ModelShape } from './kit/model';
import { ALL_MODELS } from './modelList';

/** `shape` builds a model, `levels` makes the lighter versions of one this worker has built before. */
export interface ModelRequest { task: 'shape' | 'levels'; id: number }
export interface ModelAnswer { id: number; shape?: ModelShape; levels?: LodResult; error?: string }

/** The worker's side, apart from the messages. */
export class ModelWorkshop {
  private readonly inputs = new Map<number, LodInput>();

  async answer({ task, id }: ModelRequest): Promise<ModelAnswer> {
    try {
      if (task === 'shape') {
        const model = ALL_MODELS[id]();
        const shape = shapeOf(model);
        // The shape's arrays move to the page, so keep copies of what the levels need
        const input = readLodInput(model.geometry);
        this.inputs.set(id, {
          index: input.index.slice(), position: input.position.slice(), normal: input.normal.slice(),
          color: input.color.slice(), shape: input.shape.slice(), part: input.part,
        });
        return { id, shape };
      }
      await simplifierReady;
      const input = this.inputs.get(id);
      if (!input) throw new Error(`No model ${id} here`);
      this.inputs.delete(id);
      return { id, levels: computeLods(input) };
    } catch (error) {
      return { id, error: String(error) };
    }
  }
}

/** Buffers that move to the page instead of being copied. */
export function buffersOf({ shape, levels }: ModelAnswer): ArrayBuffer[] {
  const views: ArrayBufferView[] = [];
  if (shape) views.push(shape.index, shape.volume.data, ...shape.attributes.map(({ array }) => array));
  if (levels) views.push(levels.index, levels.source, levels.place, levels.normal);
  return views.map((view) => view.buffer as ArrayBuffer);
}

// The page imports this file for its types, and there nobody posts requests
if (typeof document === 'undefined' && typeof self !== 'undefined') {
  const workshop = new ModelWorkshop();
  self.addEventListener('message', (event: MessageEvent<ModelRequest>) => {
    void workshop.answer(event.data).then((answer) => self.postMessage(answer, { transfer: buffersOf(answer) }));
  });
}
