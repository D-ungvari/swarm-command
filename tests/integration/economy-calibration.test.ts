import { afterEach, describe, expect, it } from 'vitest';
import type { CameraView } from '../../src/input/CameraView';
import { Game } from '../../src/Game';
import { createWorld, type World } from '../../src/ecs/world';
import {
  hpCurrent, hpMax, resetComponents, buildState, resourceRemaining, workerBaseX, workerBaseY, workerState, workerTargetEid,
} from '../../src/ecs/components';
import { BuildingType, BuildState, Faction, MAX_ENTITIES, TileType, UnitType, UpgradeType, WorkerState } from '../../src/constants';
import { generateMap, playerStart, getResourceTiles, tileToWorld, type MapData, type MapType } from '../../src/map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import type { PlayerResources } from '../../src/types';

/**
 * Published LotV figures (Liquipedia "Mining Minerals"/"Resources", "Faster" speed):
 * one worker 55-60/min, 16 workers on 8 patches about 925/min, 24 about 1140/min,
 * three workers on one geyser about 160 gas/min.
 */
const STEP = 1 / 60;
let active: Simulation | null = null;
afterEach(() => { active?.dispose(); active = null; });

interface Harness {
  world: World;
  map: MapData;
  resources: Record<number, PlayerResources>;
  spawnResourceNodes(): void;
  spawnBuilding(type: BuildingType, fac: Faction, col: number, row: number): number;
  spawnUnitAt(type: number, fac: number, x: number, y: number): number;
  sendWorkersToMine(fac: number): void;
}

function pool(): PlayerResources {
  return { minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(UpgradeType.COUNT) };
}

function income(mapType: number, workers: number, gas = false, faction = Faction.Terran): number {
  const game = Object.create(Game.prototype) as Harness;
  for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid); // component arrays outlive a world
  game.world = createWorld();
  game.map = generateMap(mapType as MapType);
  const start = playerStart(game.map);
  game.resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
  game.spawnResourceNodes();
  const base = tileToWorld(start.col, start.row);
  const hall = game.spawnBuilding(BuildingType.CommandCenter, faction, start.col, start.row);
  buildState[hall] = BuildState.Complete;
  hpCurrent[hall] = hpMax[hall];
  const sim = new Simulation({
    world: game.world, map: game.map, resources: game.resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS,
  });
  active = sim;
  const eids: number[] = [];
  for (let i = 0; i < workers; i++) {
    const eid = game.spawnUnitAt(faction === Faction.Zerg ? UnitType.Drone : UnitType.SCV, faction,
      base.x + (i % 4 - 1.5) * 32, base.y - 32 * (2 + Math.floor(i / 4)));
    workerBaseX[eid] = base.x;
    workerBaseY[eid] = base.y;
    eids.push(eid);
  }
  if (gas) {
    const tile = getResourceTiles(game.map).filter((t) => t.type === TileType.Gas)
      .sort((a, b) => Math.hypot(a.col - start.col, a.row - start.row) - Math.hypot(b.col - start.col, b.row - start.row))[0];
    const refinery = game.spawnBuilding(BuildingType.Refinery, faction, tile.col, tile.row);
    buildState[refinery] = BuildState.Complete;
    hpCurrent[refinery] = hpMax[refinery]; // a damaged Terran building burns down
    expect(resourceRemaining[refinery]).toBeGreaterThan(0);
    for (const eid of eids) {
      workerTargetEid[eid] = refinery;
      workerState[eid] = WorkerState.MovingToResource;
    }
  } else {
    game.sendWorkersToMine(faction);
  }
  let time = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      time += STEP;
      sim.step({
        dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: faction, fogEnabled: false,
        spawnUnit: () => 0, spawnProducedUnit: () => 0, clearEntity: () => {},
      });
    }
  };
  const total = () => gas ? game.resources[faction].gas : game.resources[faction].minerals;
  run(30);
  const before = total();
  run(60);
  sim.dispose();
  active = null;
  return total() - before;
}

describe('mining income matches published SC2 rates', () => {
  // All maps share one base template; two are measured to catch a layout that breaks it.
  for (const mapType of [0, 4]) {
    it(`map ${mapType}`, () => {
      const got = { one: income(mapType, 1), sixteen: income(mapType, 16), full: income(mapType, 24), gas: income(mapType, 3, true) };
      if (process.env.ECO_LOG) process.stderr.write(`map ${mapType} ${JSON.stringify(got)}\n`);
      expect(got.one).toBeGreaterThanOrEqual(50);
      expect(got.one).toBeLessThanOrEqual(65);
      expect(got.sixteen).toBeGreaterThanOrEqual(850);
      expect(got.sixteen).toBeLessThanOrEqual(1000);
      expect(got.full).toBeGreaterThanOrEqual(1040);
      expect(got.full).toBeLessThanOrEqual(1240);
      expect(got.gas).toBeGreaterThanOrEqual(145);
      expect(got.gas).toBeLessThanOrEqual(175);
    }, 60_000);
  }
});
