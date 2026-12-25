import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { cargoCount, hpCurrent, loadedInto, posX, posY } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { UNLOAD_PERIOD } from '../../src/data/cargo';
import { board, dropPoint, passengersOf } from '../../src/systems/CargoSystem';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench | undefined;
afterEach(() => { bench?.dispose(); bench = undefined; });

function loaded(type: UnitType, passenger: UnitType, count: number, side = Faction.Terran): { bench: Bench; carrier: number; men: number[] } {
  const field = bench = new Bench(side);
  const carrier = field.unit(type, 20, 20);
  const men = Array.from({ length: count }, (_, i) => field.unit(passenger, 18 + i, 24));
  for (const eid of men) expect(board(field.world, carrier, eid)).toBe(true);
  return { bench: field, carrier, men };
}
const out = (men: readonly number[]): number => men.filter((eid) => loadedInto[eid] === 0).length;

describe('unloading', () => {
  it('takes UnloadPeriod from Blizzard: one per normal second', () => { expect(UNLOAD_PERIOD).toBeCloseTo(1 / 1.4, 5); });

  it.each([[UnitType.Medivac, UnitType.Marine, Faction.Terran], [UnitType.OverlordTransport, UnitType.Zergling, Faction.Zerg]] as const)(
    'D and a click on the ground: transport %i flies there and lets them out one after another', (type, passenger, side) => {
      const { bench: field, carrier, men } = loaded(type, passenger, 4, side);
      const hands = new Hands(field, [carrier]);
      hands.key('D');
      expect(hands.armed).toBe('unload');
      hands.click(30, 20);
      expect(hands.armed).toBeNull();
      field.run(1);
      expect(out(men)).toBe(0);
      for (let i = 0; i < 60 && out(men) === 0; i++) field.run(0.25);
      expect(field.away(carrier, 30, 20)).toBeLessThan(0.5);
      expect(out(men)).toBe(1);
      field.run(UNLOAD_PERIOD);
      expect(out(men)).toBe(2);
      field.run(UNLOAD_PERIOD * 2 + 0.1);
      expect(out(men)).toBe(4);
      expect(cargoCount[carrier]).toBe(0);
      for (const eid of men) expect(Math.hypot(posX[eid] - at(30), posY[eid] - at(20))).toBeLessThan(2 * TILE_SIZE);
    });

  it('clicked on itself it lets them out on the way, and Stop keeps the rest in', () => {
    const { bench: field, carrier, men } = loaded(UnitType.Medivac, UnitType.Marine, 5);
    const hands = new Hands(field, [carrier]);
    hands.click(50, 20, 'right');
    field.run(0.5);
    hands.key('D');
    hands.click(posX[carrier] / TILE_SIZE - 0.5, 20);
    const from = posX[carrier];
    field.run(UNLOAD_PERIOD * 2 + 0.05);
    expect(out(men)).toBe(3);
    expect(posX[carrier]).toBeGreaterThan(from + 2 * TILE_SIZE);
    const landed = men.filter((eid) => loadedInto[eid] === 0).map((eid) => posX[eid]);
    expect(Math.max(...landed) - Math.min(...landed)).toBeGreaterThan(TILE_SIZE);
    // A new way does not end it, Stop does
    hands.click(20, 30, 'right');
    field.run(UNLOAD_PERIOD);
    expect(out(men)).toBe(4);
    hands.key('S');
    field.run(2);
    expect(out(men)).toBe(4);
  });

  it('a new order on the way to the drop calls it off; with Shift it comes after it', () => {
    const { bench: field, carrier, men } = loaded(UnitType.Medivac, UnitType.Marine, 2);
    const hands = new Hands(field, [carrier]);
    hands.key('D');
    hands.click(30, 20);
    hands.click(20, 26, 'right');
    field.run(6);
    expect(out(men)).toBe(0);
    hands.key('D');
    hands.click(26, 26);
    hands.click(26, 34, 'right', true);
    field.run(12);
    expect(out(men)).toBe(2);
    expect(field.away(carrier, 26, 34)).toBeLessThan(0.6);
    for (const eid of men) expect(field.away(eid, 26, 26)).toBeLessThan(2);
  });

  it('a passenger clicked in the panel gets out alone', () => {
    const { bench: field, carrier, men } = loaded(UnitType.Medivac, UnitType.Marine, 3);
    expect(passengersOf(field.world, carrier)).toEqual(men);
    field.run(0.1, { type: CommandType.UnloadTransport, units: [carrier], data: men[1] });
    field.run(3);
    expect(men.map((eid) => loadedInto[eid])).toEqual([carrier, 0, carrier]);
    expect(cargoCount[carrier]).toBe(2);
  });

  it('nobody jumps where there is no ground; they get out where it begins', () => {
    const { bench: field, carrier, men } = loaded(UnitType.Medivac, UnitType.Marine, 1);
    for (let row = 0; row < 64; row++) for (let col = 12; col < 36; col++) field.map.walkable[row * 64 + col] = 0;
    expect(dropPoint(field.map, at(24), at(20))).toBeNull();
    field.run(0.1, { type: CommandType.UnloadTransport, units: [carrier] }, { type: CommandType.Move, units: [carrier], wx: at(44), wy: at(20) });
    field.run(1);
    expect(out(men)).toBe(0);
    field.run(8);
    expect(out(men)).toBe(1);
    expect(posX[men[0]]).toBeGreaterThan(at(35));
  });

  it('an empty transport says so', () => {
    const { bench: field, carrier } = loaded(UnitType.Medivac, UnitType.Marine, 0);
    const hands = new Hands(field, [carrier]);
    expect(hands.button('Unload All')?.tired).toBe('no-cargo');
    hands.key('D');
    expect(hands.armed).toBeNull();
    expect(hands.refused).toEqual(['no-cargo']);
  });

  it('a Bunker opens at once, and lets a single one out', () => {
    const field = bench = new Bench();
    const bunker = field.structure(BuildingType.Bunker, 20, 20);
    const men = [0, 1, 2, 3].map((i) => field.unit(UnitType.Marine, 18 + i, 24));
    for (const eid of men) expect(board(field.world, bunker, eid)).toBe(true);
    field.run(1 / 60, { type: CommandType.UnloadTransport, units: [bunker], data: men[2] });
    expect(men.map((eid) => loadedInto[eid])).toEqual([bunker, bunker, 0, bunker]);
    new Hands(field, [bunker]).key('D');
    expect(out(men)).toBe(4);
    expect(men.every((eid) => hpCurrent[eid] > 0)).toBe(true);
  });
});
