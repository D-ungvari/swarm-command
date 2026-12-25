import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, TileType, UnitType } from '../../src/constants';
import { commandMode, energy, hpCurrent, hpMax, posX, posY, selected } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { getSelectionController } from '../../src/input/SelectionController';
import { spawnRockEntities } from '../../src/map/MapData';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
afterEach(() => bench.dispose());
const key = (hands: Hands, label: string, shift = false): void => hands.key(hands.button(label)!.key.replace('Key', ''), shift);

describe('controls as in StarCraft II', () => {
  it('drops an order armed for Shift when Shift is let go', () => {
    bench = new Bench();
    const marine = bench.unit(UnitType.Marine, 20, 20);
    const hands = new Hands(bench, [marine]);
    key(hands, 'Attack', true);
    hands.click(30, 20, 'left', true);
    expect(hands.armed).toBe('attackMove');
    hands.releaseShift();
    expect(hands.armed).toBeNull();
  });

  it('drops an armed spell when its caster is gone', () => {
    bench = new Bench(Faction.Zerg);
    const queen = bench.unit(UnitType.Queen, 20, 20);
    energy[queen] = 100;
    const hands = new Hands(bench, [queen]);
    key(hands, 'Transfusion');
    hands.selection = [];
    hands.key('F5');
    expect(hands.armed).toBeNull();
  });

  it('queues Hold Position behind a move', () => {
    bench = new Bench();
    const marine = bench.unit(UnitType.Marine, 20, 20);
    bench.run(0.1, { type: CommandType.Move, units: [marine], wx: at(26), wy: at(20) });
    bench.run(0.1, { type: CommandType.HoldPosition, units: [marine], shiftHeld: true });
    expect(commandMode[marine]).toBe(CommandMode.Move);
    bench.run(5);
    expect(bench.away(marine, 26, 20)).toBeLessThan(1);
    expect(commandMode[marine]).toBe(CommandMode.HoldPosition);
  });

  it('goes round every point of a patrol of several', () => {
    bench = new Bench();
    const marine = bench.unit(UnitType.Marine, 20, 20);
    bench.run(0.05, { type: CommandType.Patrol, units: [marine], wx: at(28), wy: at(20) });
    bench.run(0.05, { type: CommandType.Patrol, units: [marine], wx: at(28), wy: at(28), shiftHeld: true });
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) {
      bench.run(0.25);
      for (const [name, col, row] of [['start', 20, 20], ['first', 28, 20], ['second', 28, 28]] as const) if (bench.away(marine, col, row) < 1) seen.add(`${name}${i > 40 ? ' again' : ''}`);
    }
    expect([...seen].filter((name) => name.endsWith('again')).sort()).toEqual(['first again', 'second again', 'start again']);
  });

  it('attacks rocks, and one of its own, when ordered to', () => {
    bench = new Bench();
    bench.map.tiles[24 * bench.map.cols + 24] = TileType.Destructible;
    bench.map.destructibleHP[24 * bench.map.cols + 24] = 500;
    spawnRockEntities(bench.world, bench.map);
    const rock = bench.world.nextEid - 1;
    const marine = bench.unit(UnitType.Marine, 22, 24);
    const scv = bench.unit(UnitType.SCV, 18, 18);
    const hands = new Hands(bench, [marine]);
    key(hands, 'Attack');
    hands.click(24, 24);
    bench.run(4);
    expect(hpCurrent[rock]).toBeLessThan(500);
    key(hands, 'Attack');
    hands.click(18, 18);
    bench.run(3);
    expect(hpCurrent[scv]).toBeLessThan(hpMax[scv]);
  });

  it('keeps Tab on its kind when another dies', () => {
    bench = new Bench(Faction.Zerg);
    const ids = [UnitType.Queen, UnitType.Roach, UnitType.Zergling].map((type, i) => bench.unit(type, 20 + i * 2, 20));
    const controller = getSelectionController(bench.world);
    controller.replaceSelection(ids);
    controller.cycleSubgroup(Faction.Zerg, 1);
    expect(controller.getActiveSubgroupType(Faction.Zerg)).toBe(UnitType.Roach);
    hpCurrent[ids[0]] = 0;
    selected[ids[0]] = 0;
    controller.replaceSelection(ids.slice(1), false);
    expect(controller.getActiveSubgroupType(Faction.Zerg)).toBe(UnitType.Roach);
  });

  it('queues boarding with Shift behind a move', () => {
    bench = new Bench();
    const marine = bench.unit(UnitType.Marine, 20, 20);
    const bunker = bench.structure(BuildingType.Bunker, 30, 30);
    const hands = new Hands(bench, [marine]);
    hands.click(26, 20, 'right');
    hands.click(30, 30, 'right', true);
    bench.run(1.5);
    expect(commandMode[marine]).toBe(CommandMode.Move);
    expect(posY[marine]).toBeLessThan(at(21));
    expect(posX[bunker]).toBeGreaterThan(0);
  });
});
