import { BuildState, isTownHall, MAX_ENTITIES, Mobility, ResourceType, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { BUILDING, buildingType, buildState, faction, hpCurrent, mobility, POSITION, posX, posY, RESOURCE, resourceRemaining, resourceType, unitType, WORKER, workerState, workerTargetEid } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { isGasBuilding } from './Construction';

/** The harvester counts StarCraft II writes over town halls and gas buildings: workers on the job, and as many as work it without waiting. */

export interface Crew { eid: number; workers: number; ideal: number }

export const WORKERS_PER_MINERAL = 2;
export const WORKERS_PER_GAS = 3;
/** How far from the middle of a town hall a mineral field still belongs to it. */
const FIELD_REACH = 10 * TILE_SIZE;
const isMule = (eid: number): boolean => unitType[eid] === UnitType.MULE;

/** For every finished town hall and gas building that has something to mine. `owner` null asks for all sides. */
export function crews(world: World, owner: number | null): Crew[] {
  const out: Crew[] = [];
  const halls: number[] = [];
  const place = new Map<number, Crew>();
  const onJob = new Uint16Array(MAX_ENTITIES);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hasComponents(world, eid, WORKER)) {
      // A MULE is on top of the workers a field has room for, and is not counted
      const state = workerState[eid];
      if (hpCurrent[eid] <= 0 || workerTargetEid[eid] <= 0 || state === WorkerState.Idle || state === WorkerState.Repairing || isMule(eid)) continue;
      if (owner === null || faction[eid] === owner) onJob[workerTargetEid[eid]]++;
    } else if (hasComponents(world, eid, BUILDING) && buildState[eid] === BuildState.Complete && hpCurrent[eid] > 0) {
      if (owner !== null && faction[eid] !== owner) continue;
      if (isTownHall(buildingType[eid]) && mobility[eid] === Mobility.Fixed) halls.push(eid);
      else if (isGasBuilding(buildingType[eid]) && resourceRemaining[eid] > 0) out.push({ eid, workers: 0, ideal: WORKERS_PER_GAS });
    }
  }
  for (const gas of out) gas.workers = onJob[gas.eid];
  for (let field = 1; field < world.nextEid && halls.length > 0; field++) {
    if (!hasComponents(world, field, POSITION | RESOURCE) || resourceType[field] !== ResourceType.Mineral || resourceRemaining[field] <= 0) continue;
    // A field between two town halls counts for the nearer one only
    let hall = 0;
    let best = FIELD_REACH * FIELD_REACH;
    for (const eid of halls) {
      const away = (posX[eid] - posX[field]) ** 2 + (posY[eid] - posY[field]) ** 2;
      if (away <= best) { hall = eid; best = away; }
    }
    if (hall === 0) continue;
    let crew = place.get(hall);
    if (!crew) place.set(hall, crew = { eid: hall, workers: 0, ideal: 0 });
    crew.ideal += WORKERS_PER_MINERAL;
    crew.workers += onJob[field];
  }
  return [...out, ...place.values()];
}
