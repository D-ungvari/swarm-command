import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, ORBITAL_ENERGY_START, TILE_SIZE, UnitType, WorkerState } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import {
  buildingType, cloaked, energy, faction, hpCurrent, targetEntity, hpMax, posX, posY, prodUnitType, resetComponents, resourceRemaining, revealed, supplyProvided, unitType, upgradingTo, workerState,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { markBuildingTiles, type MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import { activeScans } from '../../src/systems/OrbitalSystem';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnResource, spawnUnit, spawnWorker } from '../helpers';

const STEP = 1 / 60;
const SIZE = 40;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

describe('Orbital Command', () => {
  let world: World;
  let map: MapData;
  let resources: Record<number, PlayerResources>;
  let simulation: Simulation;
  let time: number;
  let hall: number;

  beforeEach(() => {
    world = createWorld();
    const area = SIZE * SIZE;
    map = {
      tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
      creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
    };
    const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });
    resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
    simulation = new Simulation({ world, map, resources });
    time = 0;
    hall = structure(BuildingType.CommandCenter, 20, 20);
  });

  afterEach(() => {
    simulation.dispose();
    for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
  });

  function structure(type: BuildingType, col: number, row: number): number {
    const def = BUILDING_DEFS[type]!;
    const eid = spawnBuilding(world, { factionId: Faction.Terran, buildingTypeId: type, x: at(col), y: at(row), hp: def.hp, buildStateId: 2 });
    markBuildingTiles(map, col, row, def.tileWidth, def.tileHeight);
    return eid;
  }

  function spawn(type: number, owner: number, x: number, y: number): number {
    return type === UnitType.MULE
      ? spawnWorker(world, { x, y, factionId: owner, unitTypeId: type, hp: 60, speed: 3.94 * TILE_SIZE })
      : spawnUnit(world, { x, y, unitTypeId: type, factionId: owner });
  }

  function step(seconds = STEP, commands: GameCommand[] = []): void {
    for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
      time += STEP;
      simulation.step({
        dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit: spawn, spawnProducedUnit: spawn, clearEntity: () => {},
      });
    }
  }

  const upgrade = (): GameCommand => ({ type: CommandType.BuildingUpgrade, data: BuildingType.OrbitalCommand, units: [hall] });
  const mules = (): number[] => Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => unitType[eid] === UnitType.MULE && hpCurrent[eid] > 0);
  function makeOrbital(charge: number): void { buildingType[hall] = BuildingType.OrbitalCommand; energy[hall] = charge; }

  it('needs a Barracks and an idle Command Center, keeps damage and starts with energy', () => {
    step(STEP, [upgrade()]);
    expect(upgradingTo[hall]).toBe(0);

    structure(BuildingType.Barracks, 30, 20);
    step(STEP, [{ type: CommandType.Produce, data: 0, units: [hall] }]);
    expect(prodUnitType[hall]).toBe(UnitType.SCV);
    step(STEP, [upgrade()]);
    expect(upgradingTo[hall]).toBe(0);

    step(13);
    const before = resources[Faction.Terran].minerals;
    hpCurrent[hall] = 900;
    step(STEP, [upgrade()]);
    expect(before - resources[Faction.Terran].minerals).toBe(150);
    step(STEP, [{ type: CommandType.Produce, data: 0, units: [hall] }]);
    expect(prodUnitType[hall]).toBe(0);
    step(25.1);
    expect(buildingType[hall]).toBe(BuildingType.OrbitalCommand);
    expect(hpCurrent[hall]).toBe(900);
    expect(energy[hall]).toBeGreaterThanOrEqual(ORBITAL_ENERGY_START);
  });

  it('can become a Planetary Fortress that fires on ground units with splash', () => {
    structure(BuildingType.EngineeringBay, 30, 20);
    resources[Faction.Terran].gas = 150;
    step(STEP, [{ type: CommandType.BuildingUpgrade, data: BuildingType.PlanetaryFortress, units: [hall] }]);
    expect(resources[Faction.Terran].gas).toBe(0);
    step(36.1);
    expect(buildingType[hall]).toBe(BuildingType.PlanetaryFortress);
    const zerglings = [0, 1].map((i) => spawnUnit(world, { x: posX[hall] + 6 * TILE_SIZE, y: posY[hall] + i * 12, unitTypeId: UnitType.Zergling, factionId: Faction.Zerg, damage: 0, hp: 500 }));
    step(1);
    for (const eid of zerglings) expect(hpCurrent[eid]).toBeLessThan(500);

    // Focus fire pulls the guns off their own choice
    const far = spawnUnit(world, { x: posX[hall] - 6 * TILE_SIZE, y: posY[hall], unitTypeId: UnitType.Zergling, factionId: Faction.Zerg, damage: 0, hp: 500 });
    step(STEP, [{ type: CommandType.AttackMove, wx: posX[far], wy: posY[far], targetEid: far, units: [hall] }]);
    expect(targetEntity[hall]).toBe(far);
    step(2);
    expect(hpCurrent[far]).toBeLessThan(500);
    expect(posX[hall]).toBe(at(20));
  });

  it('drops a MULE that mines about 225 minerals beside an SCV, then leaves', () => {
    makeOrbital(60);
    const patch = spawnResource(world, { x: at(20), y: at(13), remaining: 1800 });
    const start = resources[Faction.Terran].minerals;
    step(STEP, [{ type: CommandType.CalldownMule, wx: at(20), wy: at(13), units: [hall] }]);
    expect(energy[hall]).toBeCloseTo(10, 0);
    step(2.7);
    expect(mules()).toHaveLength(0);
    step(1);
    expect(mules()).toHaveLength(1);
    expect(workerState[mules()[0]]).not.toBe(WorkerState.Idle);
    step(64);
    expect(mules()).toHaveLength(0);
    const mined = resources[Faction.Terran].minerals - start;
    expect(mined).toBeGreaterThanOrEqual(175);
    expect(mined).toBeLessThanOrEqual(250);
    expect(resourceRemaining[patch]).toBeLessThanOrEqual(1800 - mined);
    expect(resources[Faction.Terran].supplyUsed).toBe(0);
  });

  it('refuses calls without the energy', () => {
    makeOrbital(20);
    step(STEP, [{ type: CommandType.ScannerSweep, wx: 200, wy: 200, units: [hall] }]);
    expect(activeScans(world)).toHaveLength(0);
    expect(energy[hall]).toBeGreaterThan(19);
  });

  it('reveals cloaked enemies inside a scan until it ends', () => {
    makeOrbital(200);
    const hidden = spawnUnit(world, { x: at(35), y: at(35), unitTypeId: UnitType.Lurker, factionId: Faction.Zerg, damage: 0 });
    cloaked[hidden] = 1;
    step();
    expect(revealed[hidden]).toBe(0);
    step(STEP, [{ type: CommandType.ScannerSweep, wx: at(33), wy: at(33), units: [hall] }]);
    expect(revealed[hidden]).toBe(1);
    step(9.2);
    cloaked[hidden] = 1;
    step();
    expect(revealed[hidden]).toBe(0);
  });

  it('adds supplies to a depot once', () => {
    makeOrbital(200);
    const depot = structure(BuildingType.SupplyDepot, 10, 10);
    supplyProvided[depot] = 8;
    const call: GameCommand = { type: CommandType.ExtraSupplies, wx: posX[depot], wy: posY[depot], units: [hall] };
    step(STEP, [call]);
    // The second call finds the first on its way down, the third the depot stocked
    step(2.7, [call]);
    expect(resources[Faction.Terran].supplyProvided).toBe(50);
    step(0.5);
    step(STEP, [call]);
    expect(resources[Faction.Terran].supplyProvided).toBe(58);
    expect(hpMax[depot]).toBe(500);
    expect(energy[hall]).toBeGreaterThan(149);
    expect(energy[hall]).toBeLessThan(155);
    expect(faction[depot]).toBe(Faction.Terran);
  });
});
