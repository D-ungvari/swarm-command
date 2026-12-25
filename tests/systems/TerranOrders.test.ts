import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildState, BuildingType, CommandMode, Difficulty, Faction, MAX_ENTITIES, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { atkDamage, buildState, commandMode, faction, hpCurrent, hpMax, moveSpeed, posX, posY, resetComponents, unitType, vanished } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { generateMap, type MapData } from '../../src/map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { aiSystem, getAIState, initAI } from '../../src/systems/AISystem';
import type { PlayerResources } from '../../src/types';
import { seedRng } from '../../src/utils/SeededRng';

const STEP = 1 / 60;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;

/** A Terran computer player against a Zerg one that does nothing. */
describe('orders of the Terran computer player', () => {
  let world: World;
  let map: MapData;
  let resources: Record<number, PlayerResources>;
  let simulation: Simulation;
  let spawner: Spawner;
  let time: number;
  let hall: number;

  beforeEach(() => {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    world = createWorld();
    map = generateMap(0);
    const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
    spawner = new Spawner(world, map, resources);
    spawner.setUpMatch(Faction.Zerg, true);
    seedRng(5);
    initAI(Difficulty.Hard, Faction.Terran, map);
    time = 0;
    hall = Array.from({ length: world.nextEid }, (_, eid) => eid).find((eid) => faction[eid] === Faction.Terran && hpMax[eid] >= 1500)!;
  });
  afterEach(() => { simulation.dispose(); });

  const unit = (type: UnitType, owner: Faction, col: number, row: number): number => spawner.spawnUnitAt(type, owner, at(col), at(row));
  /** Enemies that stand where they are put and can neither die nor hurt. */
  function dummies(type: UnitType, count: number, col: number, row: number): number[] {
    return Array.from({ length: count }, (_, i) => {
      const eid = unit(type, Faction.Zerg, col + (i % 3), row + Math.floor(i / 3));
      hpCurrent[eid] = hpMax[eid] = 1e6;
      moveSpeed[eid] = 0;
      atkDamage[eid] = 1e-3;
      return eid;
    });
  }
  function run(seconds: number, watch?: () => void): void {
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
    for (let i = 0; i < seconds * 60; i++) {
      time += STEP;
      simulation.step({
        dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: (type, owner, col, row) => spawner.spawnBuilding(type, owner, col, row),
        clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
        afterDeath: () => aiSystem(world, STEP, time, map, resources),
      });
      watch?.();
    }
  }

  it('sends no SCV to an unfinished structure while the enemy stands there, and one when it has left', () => {
    const col = Math.floor(posX[hall] / TILE_SIZE), row = Math.floor(posY[hall] / TILE_SIZE);
    const depot = spawner.spawnBuilding(BuildingType.SupplyDepot, Faction.Terran, col + 14, row);
    buildState[depot] = BuildState.Complete;
    const enemies = dummies(UnitType.Zergling, 6, col + 16, row);
    for (const eid of enemies) atkDamage[eid] = 6;
    run(4); // long enough to notice them
    buildState[depot] = BuildState.UnderConstruction;
    let near = 0;
    const visitors = (): number => {
      let count = 0;
      for (let eid = 1; eid < world.nextEid; eid++) if (faction[eid] === Faction.Terran && unitType[eid] === UnitType.SCV && hpCurrent[eid] > 0 && commandMode[eid] === CommandMode.Build && Math.hypot(posX[eid] - posX[depot], posY[eid] - posY[depot]) < 5 * TILE_SIZE) count++;
      return count;
    };
    run(12, () => { hpCurrent[depot] = 40; near = Math.max(near, visitors()); });
    expect(near).toBe(0);
    for (const eid of enemies) { vanished[eid] = 1; hpCurrent[eid] = 0; }
    run(12, () => { near = Math.max(near, visitors()); });
    expect(near).toBeGreaterThan(0);
  }, 60_000);

  it('sends defenders on to where the enemy is now', () => {
    const col = Math.floor(posX[hall] / TILE_SIZE), row = Math.floor(posY[hall] / TILE_SIZE);
    const marines = Array.from({ length: 10 }, (_, i) => unit(UnitType.Marine, Faction.Terran, col - 2 + (i % 5), row + 9 + Math.floor(i / 5)));
    for (const eid of marines) hpCurrent[eid] = hpMax[eid] = 1e6;
    time = 20; // no defence is called up in the first seconds
    run(3);
    const first = dummies(UnitType.Roach, 2, col + 10, row);
    run(4);
    const called = marines.filter((eid) => Math.hypot(posX[eid] - posX[first[0]], posY[eid] - posY[first[0]]) < 8 * TILE_SIZE);
    expect(called.length).toBeGreaterThan(2);
    // They vanish, and others stand on the other side of the base
    for (const eid of first) { vanished[eid] = 1; hpCurrent[eid] = 0; }
    const others = dummies(UnitType.Roach, 2, col - 10, row);
    run(8);
    // Marines shoot and step back, and push the enemy about
    const close = called.filter((eid) => others.some((foe) => Math.hypot(posX[eid] - posX[foe], posY[eid] - posY[foe]) < 9 * TILE_SIZE));
    expect(close.length).toBe(called.length);
  }, 60_000);
});
