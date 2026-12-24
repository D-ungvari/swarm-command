/** Seconds from the start of an attack until its damage, StarCraft II's "damage point". 0.167 at normal speed unless a weapon says otherwise. */
const USUAL = 0.119;

export function damagePointOf(_unitType: number, _structureType: number, _form: boolean): number { return USUAL; }
