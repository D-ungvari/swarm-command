import type { CameraView } from '../src/input/CameraView';
import { TILE_SIZE } from '../src/constants';
import { HEALTH, hpCurrent, loadedInto, POSITION, posX, posY } from '../src/ecs/components';
import { hasComponents } from '../src/ecs/world';
import type { CardButton } from '../src/input/CommandCard';
import { GameCommandQueue } from '../src/input/CommandQueue';
import type { OrderedInputEvent } from '../src/input/InputEvents';
import type { InputManager } from '../src/input/InputManager';
import { InputProcessor } from '../src/input/InputProcessor';
import { selectionSystem } from '../src/systems/SelectionSystem';
import { at, type Bench } from './bench';

/** Keys and clicks of a player on a bench, through the same input processor as in the game. A tile of the map is a tile of the screen. */
export class Hands {
  readonly refused: string[] = [];
  readonly processor: InputProcessor;
  private readonly events: OrderedInputEvent[] = [];
  private readonly orders: GameCommandQueue;
  private readonly selecting = new GameCommandQueue();
  private readonly view: CameraView;
  private sequence = 0;

  constructor(readonly bench: Bench, public selection: number[]) {
    const { world } = bench;
    const { events } = this;
    const input = { state: { mouse: { x: 0, y: 0 } }, get rawEvents() { return events; }, clearPendingEvents() { events.length = 0; } } as unknown as InputManager;
    const view = {
      toWorld: (x: number, y: number) => ({ x, y }), toScreen: (x: number, y: number) => ({ x, y }), screenWidth: 4000, screenHeight: 4000,
      pickEntity: (x: number, y: number, slack: number, accept: (eid: number) => boolean) => {
        let best = 0;
        let near = TILE_SIZE + slack;
        for (let eid = 1; eid < world.nextEid; eid++) {
          if (!hasComponents(world, eid, POSITION | HEALTH) || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || !accept(eid)) continue;
          const away = Math.hypot(posX[eid] - x, posY[eid] - y);
          if (away < near) { near = away; best = eid; }
        }
        return best;
      },
    } as unknown as CameraView;
    this.view = view;
    this.orders = new GameCommandQueue();
    this.processor = new InputProcessor(input, this.selecting, this.orders, view, world, bench.player, undefined, undefined, undefined, () => this.selection);
    this.processor.cardSettings = () => ({ resources: bench.resources[bench.player], gameTime: bench.time });
    this.processor.onRefused = (reason, detail) => this.refused.push(detail ?? reason);
  }

  key(letter: string, shift = false): void {
    this.sequence++;
    this.events.push({
      kind: 'key', code: letter.length === 1 ? `Key${letter}` : letter, time: this.sequence, sequence: this.sequence, source: 'keyboard', repeat: false, shift, ctrl: false, alt: false,
    });
    this.act();
  }

  click(col: number, row: number, button: 'left' | 'right' = 'left', shift = false): void {
    for (const type of button === 'left' ? ['leftdown', 'leftup'] as const : ['rightdown'] as const) {
      this.sequence++;
      this.events.push({ kind: 'pointer', type, x: at(col), y: at(row), time: this.sequence, sequence: this.sequence, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift, ctrl: false, alt: false });
    }
    this.act();
  }

  /** The left button dragged from one place to another, with the box that the game would draw carried out. */
  drag(fromCol: number, fromRow: number, col: number, row: number): void {
    for (const [type, x, y] of [['leftdown', fromCol, fromRow], ['leftup', col, row]] as const) {
      this.sequence++;
      this.events.push({ kind: 'pointer', type, x: at(x), y: at(y), time: this.sequence, sequence: this.sequence, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false });
    }
    this.act();
    selectionSystem(this.bench.world, this.selecting.flush(), this.view, this.bench.player);
  }

  releaseShift(): void {
    this.sequence++;
    this.events.push({ kind: 'key', code: 'ShiftLeft', time: this.sequence, sequence: this.sequence, source: 'keyboard', repeat: false, released: true, shift: false, ctrl: false, alt: false });
    this.act();
  }

  get armed(): string | null { const mode = this.processor.interactionMode.current; return mode.kind === 'command-targeting' ? mode.command : null; }
  button(label: string): CardButton | undefined { return this.processor.card('main').find((button) => button.label === label); }

  /** The right button on a button of the card. */
  rightPress(label: string): void {
    this.processor.toggleAutocast(this.button(label)!);
    this.act();
  }

  /** Deal with what was pressed and let the match run for one step, or longer. */
  private act(): void {
    this.processor.processFrame();
    this.bench.run(1 / 60, ...this.orders.flush());
  }
}
