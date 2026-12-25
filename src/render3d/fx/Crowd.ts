import { MAP_COLS, MAP_ROWS } from '../../constants';

/** Side of a cell in tiles. An effect looks at its own cell and the eight around it. */
const CELL = 1.5;
const COLS = Math.ceil(MAP_COLS / CELL) + 2;
const ROWS = Math.ceil(MAP_ROWS / CELL) + 2;
/** Square tiles of flash, fire and smoke that may hang over nine cells at full size. */
const BUDGET = 1.5;
/** Seconds after which a third of an effect still counts. */
const LINGER = 0.55;
/** However dense it gets, a hit stays a hit. */
const LEAST = 0.36;

/**
 * How much smoke and light hangs over each place, so that a hundred hits do not cover the units that take them: the more there is in one
 * place, the smaller, shorter and fewer whatever is added. It goes by place, not by the number of shots on the map, so a lone tank elsewhere fires
 * as it always does. Signs that a player has to react to ask for no room; they take it, with `claim`.
 */
export class Crowd {
  private readonly load = new Float32Array(COLS * ROWS);
  private busy = false;

  fade(dt: number): void {
    if (!this.busy) return;
    const { load } = this;
    const keep = Math.exp(-dt / LINGER);
    let most = 0;
    for (let i = 0; i < load.length; i++) {
      load[i] *= keep;
      if (load[i] > most) most = load[i];
    }
    if (most < 0.001) { load.fill(0); this.busy = false; }
  }

  private cell(x: number, z: number): number {
    const c = Math.max(1, Math.min(COLS - 2, Math.floor(x / CELL) + 1));
    const r = Math.max(1, Math.min(ROWS - 2, Math.floor(z / CELL) + 1));
    return r * COLS + c;
  }

  /** The share of its full size that something new may have here: 1 in the open, down to `LEAST`. */
  room(x: number, z: number): number {
    if (!this.busy) return 1;
    const { load } = this;
    const i = this.cell(x, z);
    const around = load[i - COLS - 1] + load[i - COLS] + load[i - COLS + 1] + load[i - 1] + load[i] + load[i + 1] + load[i + COLS - 1] + load[i + COLS] + load[i + COLS + 1];
    return around <= BUDGET ? 1 : Math.max(LEAST, Math.sqrt(BUDGET / around));
  }

  /** Something that covers `area` square tiles at full size appears here; returns the room it gets. */
  enter(x: number, z: number, area: number): number {
    const room = this.room(x, z);
    this.load[this.cell(x, z)] += area * room * room;
    this.busy = true;
    return room;
  }

  /** A sign to react to: as long as this is called, everything else in this place keeps small. */
  claim(x: number, z: number): void {
    const i = this.cell(x, z);
    if (this.load[i] < BUDGET * 3) this.load[i] = BUDGET * 3;
    this.busy = true;
  }
}
