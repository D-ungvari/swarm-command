import { UnitType } from '../constants';
import { BUILDING, buildingType, unitType } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { adrift } from '../systems/MobileStructures';

/** Higher values come first in a mixed selection, so spellcasters answer hotkeys before the rank and file. */
const PRIORITY: Partial<Record<number, number>> = {
  [UnitType.Queen]: 101, [UnitType.Viper]: 96, [UnitType.Infestor]: 94, [UnitType.Ravager]: 92, [UnitType.Lurker]: 90, [UnitType.Ultralisk]: 88,
  [UnitType.SwarmHost]: 86, [UnitType.Corruptor]: 84, [UnitType.Baneling]: 82, [UnitType.Roach]: 80, [UnitType.BroodLord]: 78, [UnitType.Mutalisk]: 76,
  [UnitType.Overseer]: 74, [UnitType.OverlordTransport]: 73, [UnitType.Overlord]: 72, [UnitType.Hydralisk]: 70, [UnitType.Zergling]: 68, [UnitType.Drone]: 60,
  [UnitType.Raven]: 84, [UnitType.Ghost]: 82, [UnitType.Battlecruiser]: 80, [UnitType.Marine]: 78, [UnitType.Marauder]: 76, [UnitType.SiegeTank]: 74,
  [UnitType.Liberator]: 72, [UnitType.Cyclone]: 71, [UnitType.Reaper]: 70, [UnitType.Viking]: 68, [UnitType.Hellion]: 66, [UnitType.Banshee]: 64,
  [UnitType.Medivac]: 60, [UnitType.SCV]: 58, [UnitType.WidowMine]: 54, [UnitType.Thor]: 52,
};

export interface Subgroup {
  building: boolean;
  /** A structure in the air or on its roots: it has a card of its own. */
  adrift?: boolean;
  type: number;
  ids: number[];
}

/** Split a selection into Tab-able groups of one type: units by priority, then structures. */
export function subgroupsOf(world: World, ids: readonly number[]): Subgroup[] {
  const groups = new Map<number, Subgroup>();
  for (const eid of ids) {
    const building = hasComponents(world, eid, BUILDING);
    const type = building ? buildingType[eid] : unitType[eid];
    if (type <= 0) continue;
    const loose = building && adrift(eid);
    const key = building ? (loose ? 2000 : 1000) + type : type;
    const group = groups.get(key);
    if (group) group.ids.push(eid); else groups.set(key, { building, ...(loose ? { adrift: true } : {}), type, ids: [eid] });
  }
  return [...groups.values()].sort((a, b) =>
    Number(a.building) - Number(b.building) || (a.building ? 0 : (PRIORITY[b.type] ?? 0) - (PRIORITY[a.type] ?? 0)) || a.type - b.type || Number(a.adrift ?? false) - Number(b.adrift ?? false));
}
