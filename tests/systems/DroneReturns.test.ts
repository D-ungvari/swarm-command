import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, ResourceType, TileType, UnitType } from '../../src/constants';
import { buildState, faction, HEALTH, hpCurrent, posX, posY, UNIT_TYPE, unitType } from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { spawnResource } from '../helpers';
import { at, Bench } from '../bench';

let bench: Bench;
beforeEach(() => {
  bench = new Bench(Faction.Zerg);
  bench.map.creepMap.fill(1);
  bench.structure(BuildingType.Hatchery, 45, 45);
});
afterEach(() => bench.dispose());

const drones = (): number[] => Array.from({ length: bench.world.nextEid }, (_, eid) => eid)
  .filter((eid) => hasComponents(bench.world, eid, UNIT_TYPE | HEALTH) && hpCurrent[eid] > 0 && unitType[eid] === UnitType.Drone);
const site = (): number => Array.from({ length: bench.world.nextEid }, (_, eid) => eid).find((eid) => hpCurrent[eid] > 0 && buildState[eid] === BuildState.UnderConstruction && faction[eid] === Faction.Zerg && !hasComponents(bench.world, eid, UNIT_TYPE))!;

describe('A cancelled Zerg structure', () => {
  it('gives the Drone back at once with the health it had, its supply and three quarters of the price', () => {
    const drone = bench.unit(UnitType.Drone, 20, 20);
    hpCurrent[drone] = 17;
    bench.run(3, { type: CommandType.BuildPlace, units: [drone], data: BuildingType.EvolutionChamber, wx: at(20), wy: at(20), sx: 0, sy: 0 });
    const purse = bench.resources[Faction.Zerg];
    expect(drones()).toEqual([]);
    expect(purse.supplyUsed).toBe(0);
    const paid = purse.minerals;
    bench.run(1 / 60, { type: CommandType.Cancel, units: [site()] });
    const [back] = drones();
    expect(back).toBeGreaterThan(0);
    expect(hpCurrent[back]).toBeCloseTo(17, 0);
    expect(purse.supplyUsed).toBe(1);
    expect(purse.minerals - paid).toBe(56); // of 75
    expect(bench.away(back, 20, 20)).toBeLessThan(1);
    // and it takes orders straight away
    bench.run(4, { type: CommandType.Move, units: [back], wx: at(30), wy: at(20), sx: 0, sy: 0 });
    expect(bench.away(back, 30, 20)).toBeLessThan(0.5);
    expect(drones()).toHaveLength(1);
  });

  it('lets it out beside the geyser, which stays closed', () => {
    const drone = bench.unit(UnitType.Drone, 20, 20);
    spawnResource(bench.world, { x: at(20), y: at(24), type: ResourceType.Gas, remaining: 2000 });
    for (let row = 23; row <= 25; row++) for (let col = 19; col <= 21; col++) { bench.map.walkable[row * bench.map.cols + col] = 0; bench.map.tiles[row * bench.map.cols + col] = TileType.Gas; }
    bench.run(4, { type: CommandType.BuildPlace, units: [drone], data: BuildingType.Extractor, wx: at(20), wy: at(24), sx: 0, sy: 0 });
    expect(drones()).toEqual([]);
    bench.run(1 / 60, { type: CommandType.Cancel, units: [site()] });
    const [back] = drones();
    expect(bench.map.walkable[Math.floor(posY[back] / 32) * bench.map.cols + Math.floor(posX[back] / 32)]).toBe(1);
  });

  it('is cancelled once, however often the key is pressed', () => {
    const drone = bench.unit(UnitType.Drone, 20, 20);
    bench.run(3, { type: CommandType.BuildPlace, units: [drone], data: BuildingType.EvolutionChamber, wx: at(20), wy: at(20), sx: 0, sy: 0 });
    const chamber = site();
    const cancel = { type: CommandType.Cancel, units: [chamber] };
    bench.run(1 / 60, cancel, cancel);
    expect(drones()).toHaveLength(1);
    expect(() => bench.run(1 / 60, cancel)).toThrow();
    expect(drones()).toHaveLength(1);
  });

  it('that is shot down takes the Drone with it', () => {
    const drone = bench.unit(UnitType.Drone, 20, 20);
    bench.run(3, { type: CommandType.BuildPlace, units: [drone], data: BuildingType.EvolutionChamber, wx: at(20), wy: at(20), sx: 0, sy: 0 });
    const ruin = site();
    hpCurrent[ruin] = 0;
    bench.run(1);
    expect(drones()).toEqual([]);
  });
});
