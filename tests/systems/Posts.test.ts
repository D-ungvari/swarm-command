import { afterEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { commandMode, energy, hpCurrent, hpMax, moveSpeed, movePathIndex, posX, posY, targetEntity } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { at, Bench } from '../bench';

let bench: Bench;
const start = (player = Faction.Zerg): Bench => (bench = new Bench(player));
afterEach(() => bench.dispose());
const awayFrom = (eid: number, col: number, row: number): number => bench.away(eid, col, row);
/** Takes everything, stands still and does nothing. */
function dummy(x: number, y: number, side = Faction.Zerg): number {
  const eid = bench.unit(UnitType.Infestor, x, y, side);
  hpCurrent[eid] = hpMax[eid] = 5000;
  moveSpeed[eid] = 0;
  return eid;
}

describe('idle units and their posts', () => {
  it('a unit that went after somebody comes back when that one is dead', () => {
    start();
    const ling = bench.unit(UnitType.Zergling, 40, 40, Faction.Zerg);
    const prey = dummy(44.5, 40, Faction.Terran);
    bench.run(1.5);
    expect(awayFrom(ling, 40, 40)).toBeGreaterThan(2.5);
    hpCurrent[prey] = 0;
    bench.run(3);
    expect(awayFrom(ling, 40, 40)).toBeLessThan(1.1);
    expect([commandMode[ling], movePathIndex[ling]]).toEqual([CommandMode.Idle, -1]);
  });

  it('looks out for others on the way back', () => {
    start();
    const ling = bench.unit(UnitType.Zergling, 40, 40, Faction.Zerg);
    const prey = dummy(44.5, 40, Faction.Terran);
    bench.run(1.5);
    hpCurrent[prey] = 0;
    const next = dummy(42, 43, Faction.Terran);
    bench.run(0.3);
    expect(targetEntity[ling]).toBe(next);
    hpCurrent[next] = 0;
    bench.run(3);
    expect(awayFrom(ling, 40, 40)).toBeLessThan(1.1);
  });

  it('gives up 21 tiles from its post, and minds nobody until it is nearly back', () => {
    start();
    const ling = bench.unit(UnitType.Zergling, 30, 40, Faction.Zerg);
    const prey = dummy(34, 40, Faction.Terran);
    bench.run(0.3);
    expect(targetEntity[ling]).toBe(prey);
    // The prey runs, just ahead
    let furthest = 0;
    for (let i = 0; i < 60 * 12 && targetEntity[ling] === prey; i++) { posX[prey] = posX[ling] + 3 * TILE_SIZE; bench.run(1 / 60); furthest = Math.max(furthest, awayFrom(ling, 30, 40)); }
    expect(furthest).toBeGreaterThan(20.9);
    expect(furthest).toBeLessThan(21.3);
    posX[prey] = at(51);
    bench.run(1);
    expect(targetEntity[ling]).toBe(-1);
    posX[prey] = at(33);
    for (let i = 0; i < 60 * 8 && targetEntity[ling] < 1; i++) bench.run(1 / 60);
    expect(targetEntity[ling]).toBe(prey);
    expect(awayFrom(ling, 30, 40)).toBeLessThan(5.1);
  });

  it('Stop, or any order, makes a new place its post', () => {
    for (const type of [CommandType.Stop, CommandType.Move]) {
      start();
      const ling = bench.unit(UnitType.Zergling, 40, 40, Faction.Zerg);
      const prey = dummy(44.5, 40, Faction.Terran);
      bench.run(1.5);
      hpCurrent[prey] = 0;
      bench.run(4, type === CommandType.Move ? { type, units: [ling], wx: at(48), wy: at(40) } : { type, units: [ling] });
      expect(awayFrom(ling, 40, 40)).toBeGreaterThan(2.5);
      bench.dispose();
    }
  });

  it('an ordered attack leads to no way back', () => {
    start();
    const ling = bench.unit(UnitType.Zergling, 40, 40, Faction.Zerg);
    const prey = dummy(50, 40, Faction.Terran);
    bench.run(3, { type: CommandType.AttackMove, units: [ling], wx: posX[prey], wy: posY[prey] });
    hpCurrent[prey] = 0;
    bench.run(3);
    expect(awayFrom(ling, 40, 40)).toBeGreaterThan(7);
  });
});

describe('spells set off the same as shots', () => {
  it.each([
    ['Corrosive Bile', UnitType.Ravager, CommandType.CorrosiveBile],
    ['Fungal Growth', UnitType.Infestor, CommandType.FungalGrowth],
  ] as const)('%s: the victim and those around it turn on the caster', (_name, type, ability) => {
    start();
    const caster = bench.unit(type, 49, 40, Faction.Zerg);
    energy[caster] = 200;
    const marines = [bench.unit(UnitType.Marauder, 40, 40, Faction.Terran), bench.unit(UnitType.Marine, 40, 43, Faction.Terran)];
    bench.run(4, { type: ability, units: [caster], wx: at(40), wy: at(40) });
    expect(marines.map((eid) => targetEntity[eid])).toEqual([caster, caster]);
  });

  it('EMP sends an Overlord running', () => {
    start(Faction.Terran);
    const ghost = bench.unit(UnitType.Ghost, 40, 40, Faction.Terran);
    energy[ghost] = 200;
    const lord = bench.unit(UnitType.Overlord, 48, 40, Faction.Zerg);
    commandMode[ghost] = CommandMode.HoldPosition;
    bench.run(3, { type: CommandType.EMP, units: [ghost], wx: at(48), wy: at(40) });
    expect(posX[lord]).toBeGreaterThan(at(49));
  });

  it('hitting its own side sets off nothing', () => {
    start();
    const caster = bench.unit(UnitType.Ravager, 46, 40, Faction.Zerg);
    const ling = bench.unit(UnitType.Zergling, 40, 40, Faction.Zerg);
    hpCurrent[ling] = hpMax[ling] = 500;
    bench.run(4, { type: CommandType.CorrosiveBile, units: [caster], wx: at(40), wy: at(40) });
    expect([hpCurrent[ling] < 500, targetEntity[ling]]).toEqual([true, -1]);
  });
});
