import { describe, expect, it } from 'vitest';
import {
  addBuildingComponents, addResourceComponents, builderEid, buildProgress, buildState,
  cargoCount, faction, neuralStunEndTime, posX, resourceRemaining, workerBaseX, workerBaseY,
  workerCarrying, workerCountOnResource, workerMineTimer, workerState, workerTargetEid,
} from '../../src/ecs/components';
import { BuildState, CommandMode, WorkerState } from '../../src/constants';
import { addEntity, createWorld } from '../../src/ecs/world';
import { disposeEntity } from '../../src/ecs/EntityLifecycle';
import {
  beginMiningReservation, cancelWorkerActivity, resolveOrderRelationship,
  setOrderRelationship,
} from '../../src/simulation/OrderTransitions';
import { issuePathCommand } from '../../src/systems/CommandSystem';
import { buildSystem } from '../../src/systems/BuildSystem';
import { gatherSystem } from '../../src/systems/GatherSystem';
import { addUnitComponents, addWorkerComponent } from '../../src/ecs/components';
import { BuildingType, cleanupEntities, createPlayerResources, createTestMap, createTestWorld, Faction, spawnBuilding, spawnUnit } from '../helpers';

describe('revival integration: order lifecycle', () => {
  it('releases a mining reservation exactly once when activity is interrupted', () => {
    const world = createWorld();
    const worker = addEntity(world);
    const resource = addEntity(world);
    const workerGeneration = world.generation[worker];
    const resourceGeneration = world.generation[resource];
    addResourceComponents(world, resource);

    expect(beginMiningReservation(world, worker, resource)).toBe(true);
    expect(beginMiningReservation(world, worker, resource)).toBe(false);
    expect(workerCountOnResource[resource]).toBe(1);
    expect(workerState[worker]).toBe(WorkerState.Mining);

    cancelWorkerActivity(world, worker);
    cancelWorkerActivity(world, worker);

    expect(workerCountOnResource[resource]).toBe(0);
    expect(workerTargetEid[worker]).toBe(-1);
    expect(world.generation[worker]).toBe(workerGeneration);
    expect(world.generation[resource]).toBe(resourceGeneration);
  });

  it('clears a miner reference and reservation when its resource leaves play', () => {
    const world = createWorld();
    const worker = addEntity(world);
    const resource = addEntity(world);
    addResourceComponents(world, resource);
    beginMiningReservation(world, worker, resource);

    expect(disposeEntity(world, resource)).toBe(true);

    expect(workerTargetEid[worker]).toBe(-1);
    expect(workerState[worker]).toBe(WorkerState.Idle);
    expect(workerCountOnResource[resource]).toBe(0);
  });

  it('deposits the final carried load after its depleted resource is removed', () => {
    const world = createWorld();
    const worker = addEntity(world);
    addUnitComponents(world, worker);
    addWorkerComponent(world, worker);
    const resource = addEntity(world);
    addResourceComponents(world, resource);
    faction[worker] = Faction.Terran;
    posX[worker] = 100;
    posX[resource] = 100;
    resourceRemaining[resource] = 1;
    workerBaseX[worker] = 100;
    workerBaseY[worker] = 0;
    setOrderRelationship(world, 'worker', worker, resource);
    beginMiningReservation(world, worker, resource);
    workerMineTimer[worker] = 0.01;
    spawnBuilding(world, { x: 100, y: 0, buildingTypeId: BuildingType.CommandCenter, buildStateId: BuildState.Complete });
    const resources = createPlayerResources();
    const mineralsBefore = resources[Faction.Terran].minerals;
    const map = createTestMap();

    gatherSystem(world, 0.1, map, resources);
    expect(workerState[worker]).toBe(WorkerState.ReturningToBase);
    expect(workerCarrying[worker]).toBe(1);
    disposeEntity(world, resource);
    gatherSystem(world, 0.5, map, resources); // it picks the load up
    gatherSystem(world, 0, map, resources);

    expect(resources[Faction.Terran].minerals).toBe(mineralsBefore + 1);
    expect(workerCarrying[worker]).toBe(0);
  });

  it('does not keep construction attached to a builder after a replacement move', () => {
    const world = createTestWorld();
    const map = createTestMap();
    const worker = spawnUnit(world, { x: 100, y: 100, factionId: Faction.Terran, speed: 90 });
    const building = addEntity(world);
    addBuildingComponents(world, building);
    builderEid[building] = worker;
    setOrderRelationship(world, 'builder', building, worker);
    buildState[building] = BuildState.UnderConstruction;
    buildProgress[building] = 0;
    posX[building] = 500;

    expect(issuePathCommand(world, [worker], 300, 100, map, CommandMode.Move)).toBe(true);
    const commandedX = posX[worker];
    buildSystem(world, 0.1, {}, 1, map);

    expect(builderEid[building]).toBe(-1);
    expect(resolveOrderRelationship(world, 'builder', building)).toBeNull();
    expect(posX[worker]).toBe(commandedX);
    expect(buildProgress[building]).toBe(0);
    cleanupEntities([worker, building]);
  });

  it('does not resolve a relationship to a replacement allocation', () => {
    const world = createWorld();
    const owner = addEntity(world);
    const originalTarget = addEntity(world);
    setOrderRelationship(world, 'worker', owner, originalTarget);
    expect(resolveOrderRelationship(world, 'worker', owner)).toBe(originalTarget);

    disposeEntity(world, originalTarget);
    const replacement = addEntity(world);
    expect(replacement).toBe(originalTarget);

    expect(resolveOrderRelationship(world, 'worker', owner)).toBeNull();
    expect(workerTargetEid[owner]).toBe(-1);
  });

  it('releases cargo capacity when cargo dies before its transport', () => {
    const world = createWorld();
    const cargo = addEntity(world);
    const transport = addEntity(world);
    setOrderRelationship(world, 'cargo', cargo, transport);
    cargoCount[transport] = 1;

    disposeEntity(world, cargo);

    expect(cargoCount[transport]).toBe(0);
  });

  it('ends a neural stun immediately when its caster leaves play', () => {
    const world = createWorld();
    const caster = addEntity(world);
    const victim = addEntity(world);
    setOrderRelationship(world, 'neural', caster, victim);
    neuralStunEndTime[victim] = 30;

    disposeEntity(world, caster);

    expect(neuralStunEndTime[victim]).toBe(0);
  });
});
