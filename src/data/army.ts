import { UnitType } from '../constants';

/** Units that "select army" (F2) passes over: those without the flag ArmySelect in Blizzard's unit data. Overseers have it, Overlords do not. */
const LEFT_OUT: ReadonlySet<number> = new Set([UnitType.SCV, UnitType.Drone, UnitType.MULE, UnitType.Overlord, UnitType.OverlordTransport, UnitType.AutoTurret, UnitType.Queen, UnitType.Broodling]);

export const inArmy = (type: number): boolean => type > 0 && !LEFT_OUT.has(type);
