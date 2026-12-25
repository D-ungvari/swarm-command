import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArmorClass, BuildingType, CommandMode, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import {
  armorClass, atkCooldown, atkDamage, baseArmor, canTargetGround, cargoCapacity, commandMode, faction, hpCurrent, hpMax, isDetector, killCount, morphTarget, moveSpeed, posX, posY, supplyCost,
  targetEntity, traits, unitType,
} from '../../src/ecs/components';
import { entityExists } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { getSelectionController } from '../../src/input/SelectionController';
import { unitOrders } from '../../src/simulation/Orders';
import { at, Bench } from '../bench';

const Z = Faction.Zerg;
const T = Faction.Terran;
let bench: Bench;
beforeEach(() => {
  bench = new Bench(Z);
  for (const [i, type] of [BuildingType.BanelingNest, BuildingType.RoachWarren, BuildingType.LurkerDen, BuildingType.Lair, BuildingType.GreaterSpire].entries()) bench.structure(type, 6 + i * 9, 50);
});
afterEach(() => bench.dispose());

const morph = (units: number[], to: UnitType) => ({ type: CommandType.Morph, units, data: to });
const purse = () => bench.resources[Z];

const WAYS: ReadonlyArray<readonly [UnitType, UnitType, number]> = [
  [UnitType.Zergling, UnitType.Baneling, 14], [UnitType.Roach, UnitType.Ravager, 12], [UnitType.Hydralisk, UnitType.Lurker, 18], [UnitType.Overlord, UnitType.Overseer, 12],
  [UnitType.Overlord, UnitType.OverlordTransport, 15], [UnitType.OverlordTransport, UnitType.Overseer, 12], [UnitType.Corruptor, UnitType.BroodLord, 24],
];

describe('a unit that turns into another', () => {
  it.each(WAYS)('%i to %i stays the same unit, selected and in its control group', (from, to, time) => {
    const eid = bench.unit(from, 20, 20);
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([eid]);
    controller.assignControlGroup(3, Z);
    killCount[eid] = 4;
    const { supplyProvided } = purse();
    bench.run(time - 0.5, morph([eid], to));
    expect(unitType[eid]).toBe(from);
    expect(morphTarget[eid]).toBe(to);
    bench.run(1);
    expect(unitType[eid]).toBe(to);
    expect(controller.getSelectedEntityIds()).toEqual([eid]);
    expect(controller.getControlGroupInfo(Z)[3].eids).toEqual([eid]);
    expect(killCount[eid]).toBe(4);
    // Overlords give their supply once
    expect(purse().supplyProvided).toBe(supplyProvided);
  });

  it.each(WAYS)('%i to %i has the values of a fresh one', (from, to, time) => {
    purse().upgrades[UpgradeType.PneumatizedCarapace] = purse().upgrades[UpgradeType.CentrifugalHooks] = purse().upgrades[UpgradeType.GlialReconstitution] = purse().upgrades[UpgradeType.MetabolicBoost] = 1;
    const eid = bench.unit(from, 20, 20);
    bench.run(time + 0.2, morph([eid], to));
    const fresh = bench.unit(to, 30, 20);
    for (const store of [hpCurrent, hpMax, atkDamage, atkCooldown, baseArmor, armorClass, moveSpeed, traits, cargoCapacity, isDetector, supplyCost, canTargetGround]) expect(store[eid]).toBe(store[fresh]);
  });

  it('comes out with full health, but a transport keeps the damage', () => {
    const [ling, overlord] = [bench.unit(UnitType.Zergling, 20, 20), bench.unit(UnitType.Overlord, 25, 20)];
    hpCurrent[ling] = hpMax[ling] / 2;
    hpCurrent[overlord] = hpMax[overlord] / 2;
    bench.run(1 / 60, morph([ling], UnitType.Baneling), morph([overlord], UnitType.OverlordTransport));
    expect([Math.floor(hpCurrent[ling]), hpMax[ling], baseArmor[ling]]).toEqual([25, 50, 2]);
    bench.run(16);
    expect(hpCurrent[ling]).toBe(hpMax[ling]);
    expect(hpCurrent[overlord]).toBeGreaterThanOrEqual(hpMax[overlord] / 2);
    expect(hpCurrent[overlord]).toBeLessThan(hpMax[overlord] / 2 + 7);
  });

  it('neither walks nor fights in its cocoon', () => {
    const [roach, marine] = [bench.unit(UnitType.Roach, 20, 20), bench.unit(UnitType.Marine, 23, 20, T)];
    bench.run(0.1, morph([roach], UnitType.Ravager));
    bench.run(3, { type: CommandType.AttackMove, units: [roach], wx: at(30), wy: at(20) });
    expect(posX[roach]).toBe(at(20));
    expect(targetEntity[roach]).toBe(-1);
    expect(hpCurrent[marine]).toBe(hpMax[marine]);
    // Research that is done meanwhile does not set it moving
    expect(moveSpeed[roach]).toBe(0);
  });

  it('goes where it was sent while it was in there, one place after another', () => {
    const ling = bench.unit(UnitType.Zergling, 20, 20);
    bench.run(1, morph([ling], UnitType.Baneling));
    bench.run(0.1, { type: CommandType.Move, units: [ling], wx: at(26), wy: at(20) });
    bench.run(12, { type: CommandType.Move, units: [ling], wx: at(26), wy: at(26), shiftHeld: true });
    expect(posX[ling]).toBe(at(20));
    bench.run(8);
    expect(unitType[ling]).toBe(UnitType.Baneling);
    expect(bench.away(ling, 26, 26)).toBeLessThan(0.3);
  });

  it('flies on while an Overlord changes', () => {
    const overlord = bench.unit(UnitType.Overlord, 5, 20);
    bench.run(0.1, morph([overlord], UnitType.Overseer));
    bench.run(2, { type: CommandType.Move, units: [overlord], wx: at(60), wy: at(20) });
    // OverlordCocoon: 1.875 a second, 1.4 times that on "Faster"
    expect(moveSpeed[overlord] / TILE_SIZE).toBeCloseTo(2.625);
    expect(bench.away(overlord, 5, 20)).toBeGreaterThan(3);
    bench.run(12);
    expect(unitType[overlord]).toBe(UnitType.Overseer);
    expect(commandMode[overlord]).toBe(CommandMode.Move);
  });

  it('is still what others follow and shoot at', () => {
    const [ling, friend, marine] = [bench.unit(UnitType.Zergling, 20, 20), bench.unit(UnitType.Drone, 45, 20), bench.unit(UnitType.Marine, 20, 24, T)];
    hpCurrent[ling] = hpMax[ling] = 35;
    bench.run(0.1, { type: CommandType.Move, units: [friend], wx: at(20), wy: at(20), targetEid: ling }, morph([ling], UnitType.Baneling));
    expect(unitOrders(bench.world).active(friend)?.target?.id).toBe(ling);
    bench.run(1);
    expect(targetEntity[marine]).toBe(ling);
  });

  it('is gone with the supply of its new form when it is killed in the cocoon', () => {
    const before = purse().supplyUsed;
    const hydra = bench.unit(UnitType.Hydralisk, 20, 20);
    bench.run(0.1, morph([hydra], UnitType.Lurker));
    expect(purse().supplyUsed).toBe(before + 3);
    hpCurrent[hydra] = 0;
    bench.run(1);
    expect(purse().supplyUsed).toBe(before);
  });
});

describe('supply for a morph', () => {
  it('is counted for each unit, and the rest is told why not', () => {
    const hydras = [bench.unit(UnitType.Hydralisk, 20, 20), bench.unit(UnitType.Hydralisk, 22, 20)];
    purse().supplyProvided = purse().supplyUsed + 1;
    bench.run(1 / 60, morph(hydras, UnitType.Lurker));
    expect(hydras.map((eid) => morphTarget[eid])).toEqual([UnitType.Lurker, 0]);
    expect(bench.refusal()).toBe('insufficient-supply');
    bench.run(20);
    expect(purse().supplyUsed).toBeLessThanOrEqual(purse().supplyProvided);
  });

  it('is not needed where the new unit takes no more', () => {
    const ling = bench.unit(UnitType.Zergling, 20, 20);
    purse().supplyProvided = 0;
    bench.run(1 / 60, morph([ling], UnitType.Baneling));
    expect(morphTarget[ling]).toBe(UnitType.Baneling);
  });

  it('and money as well', () => {
    const lings = [bench.unit(UnitType.Zergling, 20, 20), bench.unit(UnitType.Zergling, 22, 20)];
    purse().minerals = 40;
    bench.run(1 / 60, morph(lings, UnitType.Baneling));
    expect(lings.map((eid) => morphTarget[eid])).toEqual([UnitType.Baneling, 0]);
    expect(bench.refusal()).toBe('insufficient-minerals');
  });
});

describe('Cancel on a cocoon', () => {
  it('gives the old unit back under its number, with 75 % of the price and its share of health', () => {
    const corruptor = bench.unit(UnitType.Corruptor, 20, 20);
    const fresh = [hpMax[corruptor], atkDamage[corruptor], moveSpeed[corruptor], supplyCost[corruptor], armorClass[corruptor]];
    const { supplyUsed } = purse();
    purse().minerals = purse().gas = 150;
    bench.run(5, morph([corruptor], UnitType.BroodLord));
    expect(armorClass[corruptor] & ArmorClass.Massive).toBeTruthy();
    hpCurrent[corruptor] = hpMax[corruptor] / 4;
    bench.run(1 / 60, { type: CommandType.Cancel, units: [corruptor] });
    expect(entityExists(bench.world, corruptor)).toBe(true);
    expect([unitType[corruptor], morphTarget[corruptor], faction[corruptor]]).toEqual([UnitType.Corruptor, 0, Z]);
    expect([hpMax[corruptor], atkDamage[corruptor], moveSpeed[corruptor], supplyCost[corruptor], armorClass[corruptor]]).toEqual(fresh);
    expect(hpCurrent[corruptor]).toBeCloseTo(hpMax[corruptor] / 4, 1);
    expect([purse().minerals, purse().gas, purse().supplyUsed]).toEqual([112, 112, supplyUsed]);
    // Once is enough
    bench.run(1 / 60);
    expect(() => bench.run(1 / 60, { type: CommandType.Cancel, units: [corruptor] })).not.toThrow();
    expect(purse().minerals).toBe(112);
  });
});

describe('a cocoon in the way', () => {
  it('is pushed aside by friends, also where a cliff leaves no other way', () => {
    // The spot from a match: a cocoon right behind the corner of a cliff that a Hydralisk comes around
    for (let row = 20; row < 32; row++) bench.map.walkable[row * bench.map.cols + 28] = 0;
    const cocoon = bench.unit(UnitType.Zergling, 27, 20);
    [posX[cocoon], posY[cocoon]] = [27.77 * TILE_SIZE, 20.05 * TILE_SIZE];
    bench.run(1 / 60, morph([cocoon], UnitType.Baneling));
    const hydralisk = bench.unit(UnitType.Hydralisk, 32, 19);
    bench.run(8, { type: CommandType.Move, units: [hydralisk], wx: at(23), wy: at(23) });
    expect(morphTarget[cocoon]).toBe(UnitType.Baneling);
    expect(bench.away(hydralisk, 23, 23)).toBeLessThan(1);
  });
});
