import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Difficulty, Faction, MAX_ENTITIES, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType, isTownHall } from '../../src/constants';
import { AI_LEVELS, type AiLevel } from '../../src/data/aiLevels';
import { BUILDING, UNIT_TYPE, WORKER, atkDamage, buildingType, faction, hpCurrent, posX, posY, resetComponents, unitType, vanished } from '../../src/ecs/components';
import { createWorld, hasComponents, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { generateMap } from '../../src/map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { aiSystem, initAI } from '../../src/systems/AISystem';
import { fullPrice } from '../../src/systems/ArmyWorth';
import type { PlayerResources } from '../../src/types';
import { seedRng } from '../../src/utils/SeededRng';

const STEP = 1 / 60;

describe('levels of the computer player', () => {
  it('get harder one by one in everything that a level is made of', () => {
    const more: Array<keyof AiLevel> = ['commands', 'armySpending', 'mostWorkers', 'mostBases', 'mostProduction', 'scouts', 'armyPace', 'enemyPace', 'repairCrew'];
    const less: Array<keyof AiLevel> = ['thinksEvery', 'wakesUp', 'workerPause', 'baseDelay', 'techDelay', 'attacksFrom', 'attackPause', 'raidPause', 'scoutPause', 'scoutsFrom'];
    const levels = [Difficulty.Easy, Difficulty.Normal, Difficulty.Hard].map((level) => AI_LEVELS[level]);
    for (const [i, level] of levels.slice(1).entries()) {
      for (const key of more) expect(level[key], key).toBeGreaterThan(levels[i][key] as number);
      for (const key of less) expect(level[key], key).toBeLessThan(levels[i][key] as number);
    }
  });

  describe('against somebody who builds a Marine now and then', () => {
    let world: World;
    let simulation: Simulation;
    let resources: Record<number, PlayerResources>;
    let time: number;
    let step: () => void;
    let marine: () => void;
    beforeEach(() => {
      for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
      world = createWorld();
      const map = generateMap(0);
      const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
      resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
      simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
      const spawner = new Spawner(world, map, resources);
      spawner.setUpMatch(Faction.Terran, true);
      seedRng(9);
      time = 0;
      const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
      const hall = all((eid) => faction[eid] === Faction.Terran && hasComponents(world, eid, BUILDING) && isTownHall(buildingType[eid]))[0];
      let count = 0;
      marine = () => { spawnUnit(UnitType.Marine, Faction.Terran, posX[hall] + Math.cos(count * 2.4) * 5 * TILE_SIZE, posY[hall] + Math.sin(count++ * 2.4) * 5 * TILE_SIZE); };
      step = () => {
        time += STEP;
        simulation.step({
          dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
          spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: (type, owner, col, row) => spawner.spawnBuilding(type, owner, col, row),
          clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; }, afterDeath: () => aiSystem(world, STEP, time, map, resources),
        });
      };
      start = (level) => { initAI(level, Faction.Zerg, map); };
    });
    let start: (level: Difficulty) => void;
    afterEach(() => { simulation.dispose(); });
    const all = (wanted: (eid: number) => boolean): number[] => Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => hpCurrent[eid] > 0 && wanted(eid));
    const soldiers = (): number[] => all((eid) => faction[eid] === Faction.Zerg && hasComponents(world, eid, UNIT_TYPE) && !hasComponents(world, eid, BUILDING) && !hasComponents(world, eid, WORKER) && atkDamage[eid] > 0 && unitType[eid] !== UnitType.Queen);

    it('Easy leaves the first minutes alone and has not won after seven', () => {
      start(Difficulty.Easy);
      const halls = (): number[] => all((eid) => faction[eid] === Faction.Terran && hasComponents(world, eid, BUILDING) && isTownHall(buildingType[eid]));
      const { x, y } = { x: posX[halls()[0]], y: posY[halls()[0]] };
      let nearest = Infinity;
      for (let second = 1; second <= 420; second++) {
        for (let i = 0; i < 60; i++) step();
        if (second >= 170 && second % 20 === 0) marine();
        if (second <= 390) for (const eid of soldiers()) nearest = Math.min(nearest, Math.hypot(posX[eid] - x, posY[eid] - y) / TILE_SIZE);
        if (second === 270) expect(soldiers().reduce((sum, eid) => sum + fullPrice(unitType[eid]), 0)).toBeLessThan(500);
      }
      expect(nearest).toBeGreaterThan(40);
      expect(halls()).toHaveLength(1);
      expect(all((eid) => faction[eid] === Faction.Terran && unitType[eid] === UnitType.Marine && !hasComponents(world, eid, BUILDING)).length).toBeGreaterThan(3);
    }, 240_000);
  });
});
