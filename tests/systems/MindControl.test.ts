import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, SiegeMode, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { UNIT_DEFS } from '../../src/data/units';
import {
  cargoCount, commandMode, energy, faction, HEALTH, hpCurrent, loadedInto, mindHome, moveSpeed, posX, selected, siegeMode, supplyCost, targetEntity, traits, UNIT_TYPE,
} from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { commandCard } from '../../src/input/CommandCard';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { getSelectionController } from '../../src/input/SelectionController';
import { subgroupsOf } from '../../src/input/Subgroups';
import { upgradeEveryone } from '../../src/systems/UnitTraits';
import { Bench, at } from '../bench';

let bench: Bench;
beforeEach(() => {
  bench = new Bench(Faction.Zerg);
  bench.resources[Faction.Zerg].upgrades[UpgradeType.NeuralParasite] = 1;
});
afterEach(() => bench.dispose());

const harmless = (eid: number): number => { hpCurrent[eid] = 1e6; return eid; };
const neural = (infestor: number, prey: number): GameCommand => ({ type: CommandType.NeuralParasite, units: [infestor], wx: posX[prey], wy: at(20), targetEid: prey, sx: 0, sy: 0 } as GameCommand);
const go = (eid: number, col: number, row = 20): GameCommand => ({ type: CommandType.Move, units: [eid], wx: at(col), wy: at(row), targetEid: 0 } as GameCommand);
/** An Infestor holding a Terran unit seven tiles away. */
function take(type: UnitType): { infestor: number; prey: number } {
  const infestor = bench.unit(UnitType.Infestor, 20, 20);
  energy[infestor] = 200;
  const prey = harmless(bench.unit(type, 27, 20, Faction.Terran));
  bench.run(1.5, neural(infestor, prey));
  expect([faction[prey], mindHome[prey]]).toEqual([Faction.Zerg, Faction.Terran]);
  return { infestor, prey };
}
/** What each side's units add up to; the purse has to say the same. */
function counted(side: Faction): number {
  let sum = 0;
  for (let eid = 1; eid < bench.world.nextEid; eid++) if (hasComponents(bench.world, eid, UNIT_TYPE | HEALTH) && faction[eid] === side) sum += supplyCost[eid];
  return sum;
}
const purses = (): number[] => [bench.resources[Faction.Terran].supplyUsed, bench.resources[Faction.Zerg].supplyUsed];
function balanced(): void { expect(purses()).toEqual([counted(Faction.Terran), counted(Faction.Zerg)]); }

describe('A unit under Neural Parasite', () => {
  it('walks, fights and uses its abilities for the one who holds it', () => {
    const { prey } = take(UnitType.SiegeTank);
    const marine = harmless(bench.unit(UnitType.Marine, 27, 27, Faction.Terran));
    expect(faction[prey]).toBe(Faction.Zerg);
    bench.run(2, go(prey, 27, 22));
    expect(bench.away(prey, 27, 22)).toBeLessThan(0.5);
    const before = hpCurrent[marine];
    bench.run(3, { type: CommandType.AttackMove, units: [prey], wx: at(27), wy: at(27), targetEid: marine } as GameCommand);
    expect(hpCurrent[marine]).toBeLessThan(before);
    bench.run(3.5, { type: CommandType.SiegeToggle, units: [prey] });
    expect(siegeMode[prey]).toBe(SiegeMode.Sieged);
  });

  it('is selected in the place of its Infestor by the game, has its own card, and leaves the groups of its owner', () => {
    const selection = getSelectionController(bench.world);
    const prey = harmless(bench.unit(UnitType.SiegeTank, 27, 20, Faction.Terran));
    selection.replaceSelection([prey]);
    selection.assignControlGroup(1, Faction.Terran);
    const infestor = bench.unit(UnitType.Infestor, 20, 20);
    energy[infestor] = 200;
    // The game selects by this event
    const seen: unknown[] = [];
    const { emit } = bench.simulation.events;
    bench.simulation.events.emit = (event) => { if (event.type === 'new-owner') seen.push(event); emit.call(bench.simulation.events, event); };
    bench.run(1.5, neural(infestor, prey));
    expect(seen).toEqual([{ type: 'new-owner', eid: prey, faction: Faction.Zerg, caster: infestor }]);
    expect(selected[prey]).toBe(0);
    expect(selection.getControlGroupInfo(Faction.Terran)[1].count).toBe(0);
    const card = commandCard({ world: bench.world, owner: Faction.Zerg, page: 'main', groups: subgroupsOf(bench.world, [prey]), resources: bench.resources[Faction.Zerg] });
    expect(card.map((button) => button.label)).toEqual(expect.arrayContaining(['Move', 'Attack', 'Siege Mode']));
  });

  it.each([
    ['the time is up', () => bench.run(10)],
    ['the Infestor is told to stop', (infestor: number) => bench.run(0.1, { type: CommandType.Stop, units: [infestor] })],
    ['the Infestor dies', (infestor: number) => { hpCurrent[infestor] = 0; bench.run(0.1); }],
    ['the unit gets too far away', (_: number, prey: number) => bench.run(6, go(prey, 40))],
  ] as const)('goes back when %s, and forgets what it was told', (_, end) => {
    const { infestor, prey } = take(UnitType.Hellion);
    balanced();
    expect(purses()).toEqual([0, UNIT_DEFS[UnitType.Infestor]!.supply + UNIT_DEFS[UnitType.Hellion]!.supply]);
    end(infestor, prey);
    expect([faction[prey], mindHome[prey], commandMode[prey]]).toEqual([Faction.Terran, 0, CommandMode.Idle]);
    const x = posX[prey];
    bench.run(1);
    expect(Math.abs(posX[prey] - x)).toBeLessThan(TILE_SIZE);
    balanced();
  });

  it('that dies gives its supply back once, and frees the Infestor', () => {
    const { infestor, prey } = take(UnitType.Thor);
    hpCurrent[prey] = 0;
    bench.run(1);
    expect(purses()).toEqual([0, UNIT_DEFS[UnitType.Infestor]!.supply]);
    bench.run(1, go(infestor, 15));
    expect(bench.away(infestor, 20, 20)).toBeGreaterThan(1);
  });

  it('is shot at by its old friends and no longer by its new ones', () => {
    const roach = harmless(bench.unit(UnitType.Roach, 27, 23));
    const marine = harmless(bench.unit(UnitType.Marine, 30, 20, Faction.Terran));
    const { prey } = take(UnitType.SiegeTank);
    expect(targetEntity[roach]).not.toBe(prey);
    const before = hpCurrent[prey];
    hpCurrent[roach] = 0; // Leaves the tank as the only one to shoot at
    bench.run(3);
    expect(targetEntity[marine]).toBe(prey);
    expect(hpCurrent[prey]).toBeLessThan(before);
  });

  it('keeps its passengers in, and lets them out for its own side afterwards', () => {
    const medivac = harmless(bench.unit(UnitType.Medivac, 27, 20, Faction.Terran));
    const marine = bench.unit(UnitType.Marine, 27, 20, Faction.Terran);
    loadedInto[marine] = medivac;
    cargoCount[medivac] = 1;
    const infestor = bench.unit(UnitType.Infestor, 20, 20);
    energy[infestor] = 200;
    bench.run(1.5, neural(infestor, medivac));
    expect(faction[medivac]).toBe(Faction.Zerg);
    bench.run(1.5, { type: CommandType.UnloadTransport, units: [medivac] });
    expect(loadedInto[marine]).toBe(medivac);
    expect(faction[marine]).toBe(Faction.Terran);
    const card = commandCard({ world: bench.world, owner: Faction.Zerg, page: 'main', groups: subgroupsOf(bench.world, [medivac]), resources: bench.resources[Faction.Zerg] });
    expect(card.find((button) => button.label === 'Unload All')!.locked).toBeTruthy();
    bench.run(0.1, { type: CommandType.Stop, units: [infestor] });
    expect(faction[medivac]).toBe(Faction.Terran);
    expect(loadedInto[marine]).toBe(medivac);
  });

  it('has what its own side researched meanwhile', () => {
    const { infestor, prey } = take(UnitType.Banshee);
    const before = [moveSpeed[prey], traits[prey]];
    bench.simulation.context.resources[Faction.Terran].upgrades[UpgradeType.HyperflightRotors] = 1;
    upgradeEveryone(bench.world, Faction.Terran, UpgradeType.HyperflightRotors);
    expect([moveSpeed[prey], traits[prey]]).not.toEqual(before);
    bench.run(0.1, { type: CommandType.Stop, units: [infestor] });
    expect(faction[prey]).toBe(Faction.Terran);
  });

  it('that is an SCV offers no structures of the other race', () => {
    const { prey } = take(UnitType.SCV);
    const card = commandCard({ world: bench.world, owner: Faction.Zerg, page: 'main', groups: subgroupsOf(bench.world, [prey]), resources: bench.resources[Faction.Zerg] });
    expect(card.some((button) => button.label.startsWith('Build'))).toBe(false);
  });
});
