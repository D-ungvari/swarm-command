import { Faction, FIRST_EGG, isHatchType, MAX_ENTITIES, TILE_SIZE, UnitType } from '../constants';
import {
  buildingType, faction, hatchedFrom, hpCurrent, hpMax, morphTarget, POSITION, posX, posY, prodProgress, prodQueue, prodQueueLen, prodQueueProgress,
  prodQueueSerial, prodQueueTimeTotal, prodSerial, prodTimeTotal, prodUnitType, PROD_QUEUE_MAX, renderHeight, renderWidth, resetComponents, SELECTABLE, selected, unitType,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { getSelectionController } from '../input/SelectionController';

/*
 * The viewer's larvae that are turning into units, as things that can be selected and put in control groups, like the eggs of StarCraft II.
 * In the rules an egg is only an order in its hatchery's queue. Here it has an id past those of living entities, which no system meets: they
 * all stop at `world.nextEid`. What hatches takes its egg's place in the selection and in every control group.
 */

/** Ids of all eggs, in no order. */
export const eggs: number[] = [];
/** Its hatchery and its number in that hatchery's queue, by egg. */
export const eggHome = new Int32Array(MAX_ENTITIES);
export const eggSerial = new Uint32Array(MAX_ENTITIES);

export const isEgg = (eid: number): boolean => eid >= FIRST_EGG;

const bySerial = new Map<number, number>();
const free: number[] = [];
let known: World | null = null;
let eyes = -1;

/** Where the `n`th thing lies in front of a hatchery, in tiles from its middle. Eggs come first, then larvae. */
export function broodSpot(n: number): { x: number; z: number } {
  const row = (n / 5) | 0;
  return { x: ((n % 5) - 2) * 0.85 + (row % 2) * 0.4, z: 3.1 + row * 0.7 };
}

function forgetEverything(world: World): void {
  if (known) for (const id of eggs) known.allocated[id] = known.alive[id] = known.mask[id] = 0;
  eggs.length = free.length = 0;
  bySerial.clear();
  for (let id = MAX_ENTITIES - 1; id >= FIRST_EGG; id--) { free.push(id); selected[id] = 0; }
  known = world;
}

function lay(world: World, home: number, serial: number, type: number): number {
  const id = free.pop();
  if (id === undefined) return 0;
  resetComponents(id);
  world.generation[id] = (world.generation[id] + 1) >>> 0 || 1;
  world.allocated[id] = world.alive[id] = 1;
  world.mask[id] = POSITION | SELECTABLE;
  faction[id] = faction[home];
  unitType[id] = morphTarget[id] = type;
  hpCurrent[id] = hpMax[id] = 200;
  renderWidth[id] = renderHeight[id] = TILE_SIZE * 0.7;
  eggHome[id] = home;
  eggSerial[id] = serial;
  eggs.push(id);
  bySerial.set(serial, id);
  return id;
}

/** Bring the eggs up to date with the queues of the viewer's hatcheries. Runs each tick, after production. Returns the newly laid. */
export function eggsSystem(world: World, viewer: number): number[] {
  if (known !== world || eyes !== viewer) { forgetEverything(world); eyes = viewer; }
  const laid: number[] = [];
  const present = new Set<number>();

  for (let home = 1; home < world.nextEid && viewer !== Faction.None; home++) {
    if (faction[home] !== viewer || hpCurrent[home] <= 0 || !isHatchType(buildingType[home]) || !hasComponents(world, home, POSITION)) continue;
    let slot = 0;
    const see = (type: number, serial: number, left: number, total: number): void => {
      const at = broodSpot(slot++);
      // Queens and research grow in the hatchery itself and have no number
      if (serial === 0 || type === UnitType.Queen) return;
      let id = bySerial.get(serial);
      if (id === undefined) {
        id = lay(world, home, serial, type);
        if (id === 0) return;
        laid.push(id);
      }
      present.add(serial);
      posX[id] = posX[home] + at.x * TILE_SIZE;
      posY[id] = posY[home] + at.z * TILE_SIZE;
      prodProgress[id] = left;
      prodTimeTotal[id] = total;
    };
    // The same order as they are drawn in
    if (prodUnitType[home] > 0) see(prodUnitType[home], prodSerial[home], prodProgress[home], prodTimeTotal[home]);
    for (let i = 0; i < prodQueueLen[home]; i++) {
      const q = home * PROD_QUEUE_MAX + i;
      if (prodQueue[q] > 0 && prodQueueTimeTotal[q] > 0) see(prodQueue[q], prodQueueSerial[q], prodQueueProgress[q], prodQueueTimeTotal[q]);
    }
  }

  for (let i = eggs.length - 1; i >= 0; i--) {
    const id = eggs[i];
    const serial = eggSerial[id];
    if (present.has(serial)) continue;
    const hatched: number[] = [];
    for (let eid = 1; eid < world.nextEid; eid++) if (hatchedFrom[eid] === serial && hpCurrent[eid] > 0) hatched.push(eid);
    getSelectionController(world).hatch(id, hatched);
    world.allocated[id] = world.alive[id] = world.mask[id] = 0;
    selected[id] = 0;
    bySerial.delete(serial);
    free.push(id);
    eggs[i] = eggs[eggs.length - 1];
    eggs.pop();
  }
  return laid;
}
