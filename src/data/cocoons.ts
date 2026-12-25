import { UnitType } from '../constants';

/**
 * What a unit is while it morphs, by what comes out of it. From Blizzard's unit data: BanelingCocoon, RavagerCocoon, LurkerMPEgg, OverlordCocoon,
 * TransportOverlordCocoon and BroodLordCocoon (LifeMax, LifeArmor, Speed times 1.4 for the "Faster" clock). `heals` is the effect PostMorphHeal,
 * which every morph but that of the transport ends with; without it the share of health is kept.
 */
export interface Cocoon { readonly name: string; readonly life: number; readonly armor: number; /** Tiles per second; the ones on the ground stay where they are. */ readonly speed: number; readonly massive?: boolean; readonly heals: boolean }

export const COCOONS: Partial<Record<number, Cocoon>> = {
  [UnitType.Baneling]: { name: 'Baneling Cocoon', life: 50, armor: 2, speed: 0, heals: true },
  [UnitType.Ravager]: { name: 'Ravager Cocoon', life: 100, armor: 5, speed: 0, heals: true },
  [UnitType.Lurker]: { name: 'Lurker Cocoon', life: 100, armor: 1, speed: 0, heals: true },
  [UnitType.Overseer]: { name: 'Overseer Cocoon', life: 200, armor: 2, speed: 2.625, heals: true },
  [UnitType.OverlordTransport]: { name: 'Overlord Cocoon', life: 200, armor: 2, speed: 2.625, heals: false },
  [UnitType.BroodLord]: { name: 'Brood Lord Cocoon', life: 200, armor: 2, speed: 1.969, massive: true, heals: true },
};
/** How far any of them sees, in tiles. */
export const COCOON_SIGHT = 5;
/** What a cancelled cocoon gives back of the price of the morph. */
export const MORPH_REFUND = 0.75;
