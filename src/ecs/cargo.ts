import { HELLBAT_SLOTS, typeSlots } from '../data/cargo';
import { hellbatMode, unitType } from './components';

/** Slots this unit takes up in a transport, in the shape it has now. Nobody changes shape inside, so it is the same on the way out. */
export const slotsOf = (eid: number): number => (hellbatMode[eid] === 1 ? HELLBAT_SLOTS : typeSlots(unitType[eid]));
