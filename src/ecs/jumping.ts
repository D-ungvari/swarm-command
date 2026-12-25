import { UnitType } from '../constants';
import { jumpLength, jumpTime, unitType } from './components';

/** Gets over cliffs by itself. */
export const jumpsCliffs = (eid: number): boolean => unitType[eid] === UnitType.Reaper;

/** On a jump over a cliff: nothing stops it before it has landed. */
export const jumping = (eid: number): boolean => jumpLength[eid] > 0;

/** 0..1 over the whole jump; 0 without one. */
export const jumpProgress = (eid: number): number => (jumpLength[eid] > 0 ? Math.min(1, jumpTime[eid] / jumpLength[eid]) : 0);
