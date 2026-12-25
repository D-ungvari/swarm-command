import { BuildingType, BuildState, Faction, MAX_LIVE_ENTITIES, RADAR_RANGE, TILE_SIZE } from '../constants';
import { BUILDING, buildingType, buildState, burrowed, cloaked, faction, hpCurrent, loadedInto, POSITION, posX, posY } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { inSight } from './FogSystem';
import { memoryFor } from './Memory';

/*
 * What Sensor Towers tell the player at the screen: that something of the enemy is there, not what. Nothing in the rules reads it, so it is worked out
 * once per picture. As in StarCraft II (behaviour SensorTowerRadar): only finished towers listen, and neither the cloaked nor the dug in are heard.
 */

/** Finished towers of both sides. Each shows its circle to everybody, fog or not. */
export const radars = new Int32Array(MAX_LIVE_ENTITIES);
/** Enemies heard and neither seen nor remembered. */
export const blips = new Int32Array(MAX_LIVE_ENTITIES);
export const heard = { radars: 0, blips: 0 };

const RANGE = RADAR_RANGE * TILE_SIZE;

/** `viewer`: whose towers listen, or null for somebody who sees the whole map anyway. */
export function radarSystem(world: World, viewer: number | null): void {
  heard.radars = heard.blips = 0;
  let listening = false;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (buildingType[eid] !== BuildingType.SensorTower || buildState[eid] !== BuildState.Complete || hpCurrent[eid] <= 0 || !hasComponents(world, eid, BUILDING | POSITION)) continue;
    radars[heard.radars++] = eid;
    listening ||= faction[eid] === viewer;
  }
  if (!listening) return;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === viewer || faction[eid] === Faction.None || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || cloaked[eid] === 1 || burrowed[eid] === 1) continue;
    if (!hasComponents(world, eid, POSITION) || memoryFor[eid] !== 0 || inSight(eid)) continue;
    for (let i = 0; i < heard.radars; i++) {
      const tower = radars[i];
      if (faction[tower] !== viewer || (posX[eid] - posX[tower]) ** 2 + (posY[eid] - posY[tower]) ** 2 > RANGE * RANGE) continue;
      blips[heard.blips++] = eid;
      break;
    }
  }
}
