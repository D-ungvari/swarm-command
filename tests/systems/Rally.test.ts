import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, TILE_SIZE, UnitType, WorkerState } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { buildingType, commandMode, hpCurrent, movePathIndex, posX, posY, unitType, workerState, workerTargetEid } from '../../src/ecs/components';
import { entityIsAlive } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { unitOrders } from '../../src/simulation/Orders';
import { forEachRallyLeg, RALLY_WORKERS, sendToRally } from '../../src/systems/Rally';
import { at, Bench } from '../bench';

let bench: Bench;
afterEach(() => bench.dispose());

const rally = (from: number, col: number, row: number, more: Partial<GameCommand> = {}): GameCommand => ({ type: CommandType.Move, wx: at(col), wy: at(row), units: [from], ...more });

/** Train one unit and give it back as soon as it is out. */
function train(from: number, type: UnitType): number {
  const known = bench.world.nextEid;
  bench.run(0.02, { type: CommandType.Produce, data: BUILDING_DEFS[buildingType[from]].produces.indexOf(type), units: [from] });
  for (let i = 0; i < 60; i++) {
    for (let eid = known; eid < bench.world.nextEid; eid++) if (entityIsAlive(bench.world, eid) && unitType[eid] === type) return eid;
    bench.run(0.5);
  }
  throw new Error(`nothing was trained: ${bench.refusal()}`);
}
const places = (from: number, workers = false): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  forEachRallyLeg(bench.world, from, workers, (x, y) => out.push([Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)]));
  return out;
};

describe('rally points', () => {
  it('send a new Marine there with a plain move, and it is idle when it has arrived', () => {
    bench = new Bench();
    const barracks = bench.structure(BuildingType.Barracks, 10, 10);
    bench.run(0.02, rally(barracks, 24, 20));
    const marine = train(barracks, UnitType.Marine);
    expect(commandMode[marine]).toBe(CommandMode.Move);
    bench.run(12);
    expect(bench.away(marine, 24, 20)).toBeLessThan(1);
    expect(commandMode[marine]).toBe(CommandMode.Idle);
    expect(unitOrders(bench.world).active(marine)).toBeNull();
  });

  it('are reached past an enemy, which the unit walks by', () => {
    bench = new Bench();
    const barracks = bench.structure(BuildingType.Barracks, 10, 10);
    bench.run(0.02, rally(barracks, 40, 20));
    const marine = train(barracks, UnitType.Marine);
    const drone = bench.unit(UnitType.Overlord, 25, 16, Faction.Zerg);
    const life = hpCurrent[drone];
    bench.run(7);
    expect(hpCurrent[drone]).toBe(life);
    bench.run(8);
    expect(bench.away(marine, 40, 20)).toBeLessThan(1);
    expect(commandMode[marine]).toBe(CommandMode.Idle);
  });

  it('follow one after another with Shift, and a plain click starts afresh', () => {
    bench = new Bench();
    const barracks = bench.structure(BuildingType.Barracks, 10, 10);
    bench.run(0.02, rally(barracks, 24, 10));
    bench.run(0.02, rally(barracks, 24, 24, { shiftHeld: true }));
    bench.run(0.02, rally(barracks, 10, 24, { shiftHeld: true }));
    expect(places(barracks)).toEqual([[24, 10], [24, 24], [10, 24]]);
    const marine = bench.unit(UnitType.Marine, 12, 10);
    sendToRally(bench.world, barracks, marine, bench.map);
    let corner = Infinity;
    for (let i = 0; i < 240; i++) { bench.run(0.05); corner = Math.min(corner, bench.away(marine, 24, 24)); }
    bench.run(6);
    expect(corner).toBeLessThan(1);
    expect(bench.away(marine, 10, 24)).toBeLessThan(1);
    bench.run(0.02, rally(barracks, 30, 30));
    expect(places(barracks)).toEqual([[30, 30]]);
  });

  it('on a unit make the new ones follow it until it dies', () => {
    bench = new Bench();
    const barracks = bench.structure(BuildingType.Barracks, 10, 10);
    const tank = bench.unit(UnitType.SiegeTank, 24, 20);
    bench.run(0.02, rally(barracks, 24, 20, { targetEid: tank }));
    const marine = bench.unit(UnitType.Marine, 12, 14);
    sendToRally(bench.world, barracks, marine, bench.map);
    bench.run(8);
    expect(bench.away(marine, 24, 20)).toBeLessThan(2.5);
    bench.run(10, { type: CommandType.Move, wx: at(45), wy: at(40), units: [tank] });
    expect(Math.hypot(posX[marine] - posX[tank], posY[marine] - posY[tank]) / TILE_SIZE).toBeLessThan(2.5);
    // The flag goes with it
    expect(places(barracks)[0][0]).toBeGreaterThan(30);
    hpCurrent[tank] = 0;
    bench.run(3);
    expect(commandMode[marine]).toBe(CommandMode.Idle);
    expect(movePathIndex[marine]).toBeLessThan(0);
  });

  it('on minerals set new SCVs to work, also at the end of a chain', () => {
    bench = new Bench();
    const hall = bench.structure(BuildingType.CommandCenter, 10, 10);
    const near = bench.mineral(17, 10);
    const far = bench.mineral(30, 10);
    bench.run(0.02, rally(hall, 30, 10));
    const first = train(hall, UnitType.SCV);
    expect(workerTargetEid[first]).toBe(far);
    expect(workerState[first]).not.toBe(WorkerState.Idle);
    bench.run(0.02, rally(hall, 14, 20));
    bench.run(0.02, rally(hall, 17, 10, { shiftHeld: true }));
    const second = train(hall, UnitType.SCV);
    expect(commandMode[second]).toBe(CommandMode.Move);
    bench.run(8);
    expect(workerTargetEid[second]).toBe(near);
    expect(commandMode[second]).toBe(CommandMode.Gather);
  });

  it('of a Hatchery are two: resources take Drones only, ground takes none', () => {
    bench = new Bench(Faction.Zerg);
    const hatchery = bench.structure(BuildingType.Hatchery, 10, 10);
    const patch = bench.mineral(20, 10);
    bench.run(0.02, rally(hatchery, 20, 10));
    bench.run(0.02, rally(hatchery, 20, 25));
    expect(places(hatchery)).toEqual([[20, 25]]);
    expect(places(hatchery, true)).toEqual([[20, 10]]);
    const drone = bench.unit(UnitType.Drone, 12, 14);
    const ling = bench.unit(UnitType.Zergling, 12, 14);
    const queen = bench.unit(UnitType.Queen, 12, 14);
    expect(sendToRally(bench.world, hatchery, drone, bench.map)).toBe(true);
    expect(sendToRally(bench.world, hatchery, ling, bench.map)).toBe(true);
    expect(sendToRally(bench.world, hatchery, queen, bench.map)).toBe(false);
    expect(workerTargetEid[drone]).toBe(patch);
    expect(commandMode[ling]).toBe(CommandMode.Move);
    // The button for workers takes any place
    bench.run(0.02, rally(hatchery, 40, 40, { data: RALLY_WORKERS }));
    expect(places(hatchery, true)).toEqual([[40, 40]]);
    expect(places(hatchery)).toEqual([[20, 25]]);
  });
});

describe('Shift and a right click on minerals', () => {
  it('sends a walking SCV mining after its walk', () => {
    bench = new Bench();
    bench.structure(BuildingType.CommandCenter, 10, 10);
    const patch = bench.mineral(17, 10);
    const scv = bench.unit(UnitType.SCV, 20, 14);
    bench.run(0.1, { type: CommandType.Move, wx: at(30), wy: at(14), units: [scv] });
    bench.run(0.1, { type: CommandType.Move, wx: at(17), wy: at(10), units: [scv], shiftHeld: true });
    expect(commandMode[scv]).toBe(CommandMode.Move);
    bench.run(3);
    expect(posX[scv]).toBeGreaterThan(at(26));
    bench.run(8);
    expect(workerTargetEid[scv]).toBe(patch);
  });
});
