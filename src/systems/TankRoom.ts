import { TILE_SIZE } from '../constants';
import { bodyRadius, posX, posY } from '../ecs/components';
import { type MapData, worldToTile } from '../map/MapData';
import { closedByTank, tankGround } from '../map/TankGround';

/** Tiles looked at on each side of the tank; a way around that is longer than this is none. */
const AROUND = 10;
const SPAN = 2 * AROUND + 1;
/** The widest that has to get past: another tank. */
const WIDE = 0.875 * TILE_SIZE;
/** Fewer tiles than this are a nook, not a side of a passage. */
const NOOK = 12;

const before = new Uint8Array(SPAN * SPAN);
const after = new Uint8Array(SPAN * SPAN);
const part = new Int16Array(SPAN * SPAN);
const queue = new Int16Array(SPAN * SPAN);

/** Collect all tiles joined to this one, taking them off `open`. Returns how many there are in `queue`. */
function gather(open: Uint8Array, start: number): number {
  let length = 0;
  queue[length++] = start;
  open[start] = 0;
  for (let i = 0; i < length; i++) {
    const at = queue[i], col = at % SPAN;
    if (col > 0 && open[at - 1]) { open[at - 1] = 0; queue[length++] = at - 1; }
    if (col < SPAN - 1 && open[at + 1]) { open[at + 1] = 0; queue[length++] = at + 1; }
    if (at >= SPAN && open[at - SPAN]) { open[at - SPAN] = 0; queue[length++] = at - SPAN; }
    if (at < SPAN * (SPAN - 1) && open[at + SPAN]) { open[at + SPAN] = 0; queue[length++] = at + SPAN; }
  }
  return length;
}

/**
 * Whether a tank that digs in where it stands shuts a passage for the wide units of its own army, together with
 * the tanks that have dug in already and those that are about to (`others`).
 */
export function shutsPassage(map: MapData, tank: number, others: readonly number[]): boolean {
  const { col, row } = worldToTile(posX[tank], posY[tank]);
  const blocks = (eid: number, x: number, y: number): boolean => Math.hypot(posX[eid] - x, posY[eid] - y) < bodyRadius[eid] + WIDE - TILE_SIZE / 8;
  const dugIn = tankGround(map).tanks;
  for (let i = 0; i < before.length; i++) {
    const c = col - AROUND + (i % SPAN), r = row - AROUND + Math.floor(i / SPAN);
    const tile = r * map.cols + c;
    const x = (c + 0.5) * TILE_SIZE, y = (r + 0.5) * TILE_SIZE;
    const open = c >= 0 && r >= 0 && c < map.cols && r < map.rows && (map.walkable[tile] === 1 || closedByTank(map, tile))
      && !dugIn.some((eid) => eid !== tank && blocks(eid, x, y)) && !others.some((eid) => eid !== tank && blocks(eid, x, y));
    before[i] = open ? 1 : 0;
    after[i] = open && !blocks(tank, x, y) ? 1 : 0;
  }
  part.fill(0);
  let parts = 0;
  for (let i = 0; i < after.length; i++) {
    if (!after[i]) continue;
    const size = gather(after, i);
    if (size < NOOK) continue;
    parts++;
    for (let k = 0; k < size; k++) part[queue[k]] = parts;
  }
  if (parts < 2) return false;
  // Two sides that were one before
  for (let i = 0; i < before.length; i++) {
    if (!before[i]) continue;
    const size = gather(before, i);
    let first = 0;
    for (let k = 0; k < size; k++) {
      const side = part[queue[k]];
      if (side === 0 || side === first) continue;
      if (first > 0) return true;
      first = side;
    }
  }
  return false;
}
