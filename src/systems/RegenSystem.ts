/** Zerg life grows back. */
import { BuildState, Faction, MUTALISK_REGEN, UnitType, ZERG_REGEN } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS } from '../data/units';
import { BUILDING, buildingType, buildState, hpCurrent, hpMax, UNIT_TYPE, unitType } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { isEgg } from './Eggs';

/** Whatever is Zerg by nature heals, whoever holds its mind. The Roach has a rate of its own, and Broodlings have none. */
export function regenSystem(world: World, dt: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (hpCurrent[eid] <= 0 || hpCurrent[eid] >= hpMax[eid]) continue;
    let rate = 0;
    if (hasComponents(world, eid, BUILDING)) {
      if (buildState[eid] === BuildState.Complete && BUILDING_DEFS[buildingType[eid]]?.faction === Faction.Zerg) rate = ZERG_REGEN;
    } else if (isEgg(eid)) {
      rate = ZERG_REGEN;
    } else if (hasComponents(world, eid, UNIT_TYPE)) {
      const type = unitType[eid];
      if (UNIT_DEFS[type]?.faction !== Faction.Zerg || type === UnitType.Roach || type === UnitType.Broodling) continue;
      rate = type === UnitType.Mutalisk ? MUTALISK_REGEN : ZERG_REGEN;
    }
    if (rate > 0) hpCurrent[eid] = Math.min(hpMax[eid], hpCurrent[eid] + rate * dt);
  }
}
