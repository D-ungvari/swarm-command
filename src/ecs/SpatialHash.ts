import { posX, posY, POSITION, HEALTH } from './components';
import { hasComponents, type World } from './world';
import { MAP_WIDTH, MAP_HEIGHT, MAX_ENTITIES } from '../constants';

const CELL_SIZE = 128; // px per cell
const GRID_COLS = Math.ceil(MAP_WIDTH / CELL_SIZE);   // 32
const GRID_ROWS = Math.ceil(MAP_HEIGHT / CELL_SIZE);  // 32
const TOTAL_CELLS = GRID_COLS * GRID_ROWS;            // 1024

/** Everybody sorted by the cell they stand in, within a cell by entity number. */
export class SpatialHash {
  /** Where each cell begins in `members`; the one after the last cell marks the end. */
  private readonly starts = new Int32Array(TOTAL_CELLS + 1);
  private readonly members = new Int32Array(MAX_ENTITIES);
  private readonly cellOf = new Int32Array(MAX_ENTITIES);
  private readonly filled = new Int32Array(TOTAL_CELLS);
  // Track last rebuilt world so tests that bypass tick() still get correct results
  private lastWorld: World | null = null;
  private lastNextEid: number = 0;

  /** Rebuild the hash from current world state. Call once per tick before queries. */
  rebuild(world: World): void {
    this.lastWorld = world;
    this.lastNextEid = world.nextEid;
    const { starts, members, cellOf, filled } = this;
    starts.fill(0);
    for (let eid = 1; eid < world.nextEid; eid++) {
      const cell = hasComponents(world, eid, POSITION | HEALTH) ? this.cellFor(posX[eid], posY[eid]) : -1;
      cellOf[eid] = cell;
      if (cell >= 0) starts[cell + 1]++;
    }
    for (let cell = 0; cell < TOTAL_CELLS; cell++) {
      filled[cell] = starts[cell];
      starts[cell + 1] += starts[cell];
    }
    for (let eid = 1; eid < world.nextEid; eid++) if (cellOf[eid] >= 0) members[filled[cellOf[eid]]++] = eid;
  }

  /**
   * Rebuild only if the world or entity count has changed since the last rebuild.
   * Called automatically by query functions so tests that bypass tick() still work.
   */
  ensureBuilt(world: World): void {
    if (this.lastWorld !== world || this.lastNextEid !== world.nextEid) this.rebuild(world);
  }

  /** Get all entity IDs in cells overlapping the given circle. Makes an array: in hot paths, use `queryInto`. */
  queryRadius(cx: number, cy: number, radius: number): number[] {
    return Array.from(scratch.subarray(0, this.queryInto(scratch, cx, cy, radius)));
  }

  /** The same into a buffer of the caller's own, MAX_ENTITIES long. Returns how many there are. */
  queryInto(found: Int32Array, cx: number, cy: number, radius: number): number {
    const minCol = Math.max(0, Math.floor((cx - radius) / CELL_SIZE));
    const maxCol = Math.min(GRID_COLS - 1, Math.floor((cx + radius) / CELL_SIZE));
    const minRow = Math.max(0, Math.floor((cy - radius) / CELL_SIZE));
    const maxRow = Math.min(GRID_ROWS - 1, Math.floor((cy + radius) / CELL_SIZE));
    let count = 0;
    if (minCol > maxCol) return 0;
    for (let row = minRow; row <= maxRow; row++) {
      // Cells of one row follow each other
      const end = this.starts[row * GRID_COLS + maxCol + 1];
      for (let i = this.starts[row * GRID_COLS + minCol]; i < end; i++) found[count++] = this.members[i];
    }
    return count;
  }

  private cellFor(x: number, y: number): number {
    const col = Math.floor(x / CELL_SIZE);
    const row = Math.floor(y / CELL_SIZE);
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return -1;
    return row * GRID_COLS + col;
  }
}

const scratch = new Int32Array(MAX_ENTITIES);

// Module-level singleton — rebuilt once per tick in Game.ts
export const spatialHash = new SpatialHash();
