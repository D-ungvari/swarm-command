import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType, UpgradeType } from '../../src/constants';
import { atkLastTime, castAbility, energy, hpCurrent, rallyTargetEid } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { SelectionController } from '../../src/input/SelectionController';
import { Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
afterEach(() => bench.dispose());

describe('an ability aimed at the wrong thing', () => {
  it('says so and stays on the cursor for another try', () => {
    bench = new Bench();
    const ghost = bench.unit(UnitType.Ghost, 10, 10);
    energy[ghost] = 200;
    const tank = bench.unit(UnitType.SiegeTank, 14, 10);
    expect(tank).toBeGreaterThan(0);
    bench.unit(UnitType.Overlord, 16, 14, Faction.Zerg);
    bench.structure(BuildingType.SpineCrawler, 16, 6, Faction.Zerg);
    const hands = new Hands(bench, [ghost]);
    hands.key('R');
    hands.click(20, 20);
    hands.click(14, 10);
    hands.click(16, 6);
    expect(hands.refused).toEqual(['Must target unit', "Can't target your own units", "Can't target structures"]);
    expect(hands.armed).toBe('snipe');
    hands.click(16, 14);
    expect(hands.armed).toBeNull();
    expect(hands.refused).toHaveLength(3);
    expect(castAbility[ghost]).toBe(CommandType.Snipe);
  });

  it('is told apart for every spell of the Viper', () => {
    bench = new Bench(Faction.Zerg);
    const viper = bench.unit(UnitType.Viper, 10, 10);
    energy[viper] = 200;
    bench.unit(UnitType.Marine, 16, 10, Faction.Terran);
    const hands = new Hands(bench, [viper]);
    for (const [key, col, row, words] of [
      ['D', 30, 30, 'Must target unit'], ['R', 16, 10, 'Must target air units'], ['R', 30, 30, 'Must target unit'],
    ] as const) {
      hands.key('Escape');
      hands.key(key);
      const before = hands.refused.length;
      hands.click(col, row);
      expect(hands.refused.slice(before), `${key} at ${col},${row}`).toEqual([words]);
    }
  });

  it('is told apart for every other Zerg spell on a target', () => {
    bench = new Bench(Faction.Zerg);
    bench.resources[Faction.Zerg].upgrades[UpgradeType.NeuralParasite] = 1;
    const casters = { infestor: bench.unit(UnitType.Infestor, 10, 10), viper: bench.unit(UnitType.Viper, 10, 14), corruptor: bench.unit(UnitType.Corruptor, 10, 18) };
    for (const eid of Object.values(casters)) energy[eid] = 200;
    bench.unit(UnitType.Roach, 14, 14);
    bench.structure(BuildingType.Bunker, 20, 10, Faction.Terran);
    bench.unit(UnitType.Viking, 20, 18, Faction.Terran);
    for (const [caster, key, col, row, words] of [
      ['infestor', 'E', 30, 30, 'Must target unit'], ['infestor', 'E', 14, 14, "Can't target your own units"], ['infestor', 'E', 20, 10, "Can't target structures"],
      ['viper', 'D', 20, 10, "Can't target structures"], ['viper', 'D', 14, 14, "Can't target your own units"],
      ['corruptor', 'C', 20, 18, 'Must target structures'], ['corruptor', 'C', 30, 30, 'Must target unit'],
    ] as const) {
      const hands = new Hands(bench, [casters[caster]]);
      hands.key(key);
      hands.click(col, row);
      expect(hands.refused, `${caster} at ${col},${row}`).toEqual([words]);
      expect(hands.armed).not.toBeNull();
    }
  });

  it('keeps Transfusion for the wounded and Spawn Larva for hatcheries', () => {
    bench = new Bench(Faction.Zerg);
    const hatchery = bench.structure(BuildingType.Hatchery, 20, 20);
    const queen = bench.unit(UnitType.Queen, 20, 25);
    const roach = bench.unit(UnitType.Roach, 24, 25);
    energy[queen] = 200;
    const hands = new Hands(bench, [queen]);
    hands.key('T');
    hands.click(24, 25);
    hpCurrent[roach] -= 20;
    hands.click(24, 25);
    expect(hands.refused).toEqual(['Target already at full Life']);
    expect(castAbility[queen]).toBe(CommandType.Transfuse);
    bench.run(3);
    hands.key('V');
    hands.click(40, 40);
    expect(hands.refused[1]).toBe('Must target unit');
    hands.click(20, 20);
    expect(hands.refused).toHaveLength(2);
    expect(hands.armed).toBeNull();
    expect(hatchery).toBeGreaterThan(0);
  });
});

describe('an ability that cannot be used yet', () => {
  it('refuses at the key and shows it on the button', () => {
    bench = new Bench();
    const ghost = bench.unit(UnitType.Ghost, 10, 10);
    energy[ghost] = 5;
    const hands = new Hands(bench, [ghost]);
    expect(hands.button('Steady Targeting')?.tired).toBe('insufficient-energy');
    hands.key('R');
    expect(hands.refused).toEqual(['insufficient-energy']);
    expect(hands.armed).toBeNull();
    // One of the group is enough
    energy[bench.unit(UnitType.Ghost, 12, 10)] = 0;
    hands.selection = [ghost, ghost + 1];
    energy[ghost + 1] = 200;
    expect(hands.button('Steady Targeting')?.tired).toBeUndefined();
  });

  it('knows the clock of Tactical Jump, which is not that of the Yamato Cannon', () => {
    bench = new Bench();
    const ship = bench.unit(UnitType.Battlecruiser, 10, 10);
    const hands = new Hands(bench, [ship]);
    const selection = new SelectionController(bench.world);
    selection.replaceSelection([ship]);
    hands.key('T');
    hands.click(30, 30);
    // It stays selected while it is neither here nor there
    for (let i = 0; i < 16; i++) { bench.run(0.5); expect(selection.getSelectedEntityIds()).toEqual([ship]); }
    expect(bench.away(ship, 30, 30)).toBeLessThan(1);
    const jump = hands.button('Tactical Jump')!;
    expect(jump.tired).toBe('on-cooldown');
    expect(jump.cooldown).toBeGreaterThan(0.8);
    expect(jump.cooldown).toBeLessThan(1);
    expect(hands.button('Yamato Cannon')?.tired).toBeUndefined();
    hands.key('T');
    expect(hands.refused).toEqual(['on-cooldown']);
    expect(hands.armed).toBeNull();
  });

  it('knows those of the Afterburners and the Locusts as well', () => {
    bench = new Bench();
    const medivac = bench.unit(UnitType.Medivac, 10, 10);
    const hands = new Hands(bench, [medivac]);
    hands.key('B');
    expect(hands.button('Ignite Afterburners')?.cooldown).toBeGreaterThan(0.9);
    hands.key('B');
    expect(hands.refused).toEqual(['on-cooldown']);
    bench.run(7);
    expect(hands.button('Ignite Afterburners')?.cooldown).toBeCloseTo(0.5, 1);
    bench.run(8);
    expect(hands.button('Ignite Afterburners')?.tired).toBeUndefined();
    const host = bench.unit(UnitType.SwarmHost, 20, 20);
    hands.selection = [host];
    expect(hands.button('Spawn Locusts')?.tired).toBeUndefined();
    atkLastTime[host] = bench.time;
    expect(hands.button('Spawn Locusts')?.tired).toBe('on-cooldown');
  });
});

describe('a rally point set by hand', () => {
  it('takes a unit under the cursor, from the right button as well as from Y', () => {
    bench = new Bench();
    const barracks = bench.structure(BuildingType.Barracks, 10, 10);
    const tank = bench.unit(UnitType.SiegeTank, 24, 20);
    const hands = new Hands(bench, [barracks]);
    hands.click(24, 20, 'right');
    expect(rallyTargetEid[barracks]).toBe(tank);
    hands.click(30, 30, 'right');
    expect(rallyTargetEid[barracks]).toBe(0);
    hands.key('Y');
    hands.click(24, 20);
    expect(rallyTargetEid[barracks]).toBe(tank);
  });
});
