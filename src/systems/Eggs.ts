import { ArmorClass, isHatchType, TILE_SIZE, UnitType } from '../constants';
import {
  armorClass, baseArmor, bodyRadius, buildingType, eggHome, eggSerial, eggSpot, faction, hatchedFrom, hpCurrent, hpMax, morphTarget, POSITION, posX, posY,
  prodProgress, prodQueue, prodQueueLen, prodQueueProgress, prodQueueSerial, prodQueueTimeTotal, prodSerial, prodTimeTotal, prodUnitType, PROD_QUEUE_MAX,
  renderHeight, renderWidth, RENDERABLE, resetComponents, SELECTABLE, HEALTH, selected, UNIT_TYPE,
} from '../ecs/components';
import { addEntity, hasComponents, type World } from '../ecs/world';
import { disposeEntity } from '../ecs/EntityLifecycle';
import { getSelectionController } from '../input/SelectionController';
import { removeQueued } from './ProductionQueue';

/*
 * A larva that has been told to become something is an egg: it can be selected, put in control groups, attacked and lost.
 * The order itself stays in its hatchery's queue; the egg carries the number of that order. It is no unit (no UNIT_TYPE), and
 * `morphTarget` says what comes out. What hatches takes its egg's place in the selection and in every control group.
 */

/** `Egg` in Blizzard's data: LifeMax 200, LifeArmor 10, Biological. */
export const EGG_LIFE = 200;
export const EGG_ARMOR = 10;
/** Tiles. */
const EGG_RADIUS = 0.375;

export const isEgg = (eid: number): boolean => eggSerial[eid] !== 0;

/** Where the `n`th thing lies in front of a hatchery, in tiles from its middle. Eggs stay put; larvae fill the places left. */
export function broodSpot(n: number): { x: number; z: number } {
  const row = (n / 5) | 0;
  return { x: ((n % 5) - 2) * 0.85 + (row % 2) * 0.4, z: 3.1 + row * 0.7 };
}

/** Every egg that is still whole. */
export function forEachEgg(world: World, visit: (eid: number) => void): void {
  for (let eid = 1; eid < world.nextEid; eid++) if (eggSerial[eid] !== 0 && hasComponents(world, eid, POSITION)) visit(eid);
}

function lay(world: World, home: number, serial: number, type: number, spot: number): number {
  const id = addEntity(world);
  resetComponents(id);
  world.mask[id] |= POSITION | SELECTABLE | RENDERABLE | HEALTH;
  faction[id] = faction[home];
  morphTarget[id] = type;
  hpCurrent[id] = hpMax[id] = EGG_LIFE;
  baseArmor[id] = EGG_ARMOR;
  armorClass[id] = ArmorClass.Biological;
  bodyRadius[id] = EGG_RADIUS * TILE_SIZE;
  renderWidth[id] = renderHeight[id] = TILE_SIZE * 0.7;
  eggHome[id] = home;
  eggSerial[id] = serial;
  eggSpot[id] = spot;
  const at = broodSpot(spot);
  posX[id] = posX[home] + at.x * TILE_SIZE;
  posY[id] = posY[home] + at.z * TILE_SIZE;
  return id;
}

/** An egg was destroyed: what was in it is gone, larva, price and all. */
export function loseEgg(eid: number): void {
  const home = eggHome[eid];
  const serial = eggSerial[eid];
  if (prodUnitType[home] > 0 && prodSerial[home] === serial) {
    prodUnitType[home] = 0;
    prodProgress[home] = prodTimeTotal[home] = 0;
    return;
  }
  for (let i = 0; i < prodQueueLen[home]; i++) if (prodQueueSerial[home * PROD_QUEUE_MAX + i] === serial) { removeQueued(home, i); return; }
}

/** Bring the eggs up to date with the queues of the hatcheries. Runs each tick, after production. Returns the newly laid. */
export function eggsSystem(world: World): number[] {
  const laid: number[] = [];
  const known = new Map<number, number>();
  const taken = new Map<number, Set<number>>();
  forEachEgg(world, (id) => {
    known.set(eggSerial[id], id);
    const spots = taken.get(eggHome[id]) ?? new Set<number>();
    taken.set(eggHome[id], spots.add(eggSpot[id]));
  });
  const present = new Set<number>();

  for (let home = 1; home < world.nextEid; home++) {
    if (!isHatchType(buildingType[home]) || hpCurrent[home] <= 0 || !hasComponents(world, home, POSITION)) continue;
    const see = (type: number, serial: number, left: number, total: number): void => {
      // Queens and research grow in the hatchery itself and have no number
      if (serial === 0 || type === UnitType.Queen) return;
      let id = known.get(serial);
      if (id === undefined) {
        const spots = taken.get(home) ?? new Set<number>();
        let spot = 0;
        while (spots.has(spot)) spot++;
        taken.set(home, spots.add(spot));
        id = lay(world, home, serial, type, spot);
        laid.push(id);
      }
      present.add(serial);
      prodProgress[id] = left;
      prodTimeTotal[id] = total;
    };
    if (prodUnitType[home] > 0) see(prodUnitType[home], prodSerial[home], prodProgress[home], prodTimeTotal[home]);
    for (let i = 0; i < prodQueueLen[home]; i++) {
      const q = home * PROD_QUEUE_MAX + i;
      if (prodQueue[q] > 0 && prodQueueTimeTotal[q] > 0) see(prodQueue[q], prodQueueSerial[q], prodQueueProgress[q], prodQueueTimeTotal[q]);
    }
  }

  // Hatched, cancelled, or gone with its hatchery
  for (const [serial, id] of known) {
    if (present.has(serial)) continue;
    const hatched: number[] = [];
    for (let eid = 1; eid < world.nextEid; eid++) if (hatchedFrom[eid] === serial && hasComponents(world, eid, UNIT_TYPE) && hpCurrent[eid] > 0) hatched.push(eid);
    getSelectionController(world).hatch(id, hatched);
    selected[id] = 0;
    disposeEntity(world, id);
  }
  return laid;
}
