import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType, UpgradeType } from '../../src/constants';
import { resourceRemaining } from '../../src/ecs/components';
import { createWorld } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { LAYOUTS } from '../../src/map/layouts';
import { enemyStart, expansionSites, generateMap, playerStart } from '../../src/map/MapData';
import { Spawner } from '../../src/simulation/Spawner';
import { crews } from '../../src/systems/Saturation';
import { at, Bench } from '../bench';

let bench: Bench;
afterEach(() => bench.dispose());

describe('harvester counts', () => {
  const setup = () => {
    bench = new Bench(Faction.Terran);
    const hall = bench.structure(BuildingType.CommandCenter, 20, 20);
    const fields = [17, 19, 21, 23].map((row) => bench.mineral(13, row));
    const workers = [0, 1, 2, 3, 4].map((i) => bench.unit(UnitType.SCV, 16, 18 + i));
    return { hall, fields, workers };
  };
  const count = (hall: number) => crews(bench.world, Faction.Terran).find((crew) => crew.eid === hall);

  it('asks for two workers a field and counts those on the job, carrying or not', () => {
    const { hall, fields, workers } = setup();
    expect(count(hall)).toEqual({ eid: hall, workers: 0, ideal: 8 });
    bench.run(0.1, { type: CommandType.Move, units: workers, wx: at(13), wy: at(19) });
    expect(count(hall)?.workers).toBe(5);
    for (let i = 0; i < 40; i++) { bench.run(0.25); expect(count(hall)?.workers).toBe(5); }
    bench.run(0.1, { type: CommandType.Stop, units: [workers[0]] });
    expect(count(hall)?.workers).toBe(4);
  });

  it('asks for fewer as fields run out, and shows nothing of another side', () => {
    const { hall, fields } = setup();
    resourceRemaining[fields[0]] = 0;
    expect(count(hall)?.ideal).toBe(6);
    expect(crews(bench.world, Faction.Zerg)).toEqual([]);
    for (const field of fields) resourceRemaining[field] = 0;
    expect(count(hall)).toBeUndefined();
  });
});

describe('harvester counts on the maps', () => {
  it('ask for sixteen at every base', () => {
    bench = new Bench(); // only so there is something to clean up
    for (let n = 0; n < LAYOUTS.length; n++) {
      const map = generateMap(n);
      if (!map.bases || map.bases.length < 2) continue;
      const world = createWorld();
      const purse = () => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
      const spawner = new Spawner(world, map, { [Faction.Terran]: purse(), [Faction.Zerg]: purse() });
      spawner.spawnResourceNodes();
      const sites = [playerStart(map), enemyStart(map), ...expansionSites(map, 'player'), ...expansionSites(map, 'enemy')];
      for (const site of sites) spawner.spawnCompletedBuilding(BuildingType.CommandCenter, Faction.Terran, site.col, site.row);
      expect(crews(world, Faction.Terran).map((crew) => crew.ideal), `map ${n}`).toEqual(sites.map(() => 16));
    }
  });
});
