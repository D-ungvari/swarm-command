import { describe, expect, it } from 'vitest';
import { Faction, MAX_LIVE_ENTITIES } from '../../src/constants';
import {
  addResourceComponents, addUnitComponents, cargoCount, deathTime, faction, hpCurrent,
  loadedInto, POSITION, HEALTH, posX, posY, rallyTargetEid, selected, targetEntity,
  workerCountOnResource, workerTargetEid,
} from '../../src/ecs/components';
import { disposeEntity, markEntityDead, registerEntityLifecycleCleanup } from '../../src/ecs/EntityLifecycle';
import { addEntity, createWorld, entityAllocated, entityExists, entityIsAlive, entityRef, hasComponents, hasComponentsIncludingDead, queryEntities, removeEntity, resolveEntityRef } from '../../src/ecs/world';
import { deathSystem } from '../../src/systems/DeathSystem';
import { SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import { CommandType } from '../../src/input/CommandQueue';
import { selectionSystem } from '../../src/systems/SelectionSystem';
import { getSelectionController } from '../../src/input/SelectionController';

describe('E03 entity identity and lifecycle', () => {
  it('does not resolve a stale EntityRef after a slot is reused', () => {
    const world = createWorld();
    const first = addEntity(world);
    addUnitComponents(world, first);
    deathTime[first] = 0;
    const ref = entityRef(world, first);

    expect(ref).not.toBeNull();
    expect(Object.isFrozen(ref)).toBe(true);
    expect(resolveEntityRef(world, ref)).toBe(first);
    expect(resolveEntityRef(world, { id: first + 0.5, generation: ref!.generation })).toBeNull();
    expect(disposeEntity(world, first)).toBe(true);
    expect(disposeEntity(world, first)).toBe(false);

    const second = addEntity(world);
    expect(second).toBe(first);
    addUnitComponents(world, second);
    expect(resolveEntityRef(world, ref)).toBeNull();
    expect(world.generation[second]).toBe(ref!.generation + 1);
    expect(world.entityCount).toBe(1);
    expect(world.freeList).toEqual([]);
  });

  it('invalidates logical life immediately but retains death presentation until disposal', () => {
    const world = createWorld();
    const eid = addEntity(world);
    addUnitComponents(world, eid);
    deathTime[eid] = 0;
    hpCurrent[eid] = 0;
    const events = new SimulationEventQueue();

    deathSystem(world, 2, undefined, undefined, 0, events);
    expect(entityExists(world, eid)).toBe(true);
    expect(entityIsAlive(world, eid)).toBe(false);
    expect(hasComponents(world, eid, POSITION | HEALTH)).toBe(false);
    expect(hasComponentsIncludingDead(world, eid, POSITION | HEALTH)).toBe(true);
    expect([...queryEntities(world, POSITION | HEALTH)]).not.toContain(eid);
    expect(deathTime[eid]).toBe(2);
    expect(events.snapshot().some((event) => event.type === 'death')).toBe(true);
    expect(markEntityDead(world, eid)).toBe(false);

    deathSystem(world, 2.31);
    expect(entityExists(world, eid)).toBe(false);
    expect(world.entityCount).toBe(0);
    expect(world.freeList).toEqual([eid]);
  });

  it('clears selected and combat references to an entity at logical death', () => {
    const world = createWorld();
    const attacker = addEntity(world);
    addUnitComponents(world, attacker);
    const target = addEntity(world);
    addUnitComponents(world, target);
    selected[target] = 1;
    targetEntity[attacker] = target;
    const cleanupCalls: number[] = [];
    const unregister = registerEntityLifecycleCleanup((_world, eid) => cleanupCalls.push(eid));

    try {
      expect(markEntityDead(world, target)).toBe(true);
      expect(markEntityDead(world, target)).toBe(false);
      expect(cleanupCalls).toEqual([target]);
      expect(selected[target]).toBe(0);
      expect(targetEntity[attacker]).toBe(-1);
    } finally {
      unregister();
    }
  });

  it('removes dead IDs from control groups before their slots can be reused', () => {
    const world = createWorld();
    const viewport = {} as never;
    const controller = getSelectionController(world);
    const oldEid = addEntity(world);
    addUnitComponents(world, oldEid);
    hpCurrent[oldEid] = 100;
    faction[oldEid] = Faction.Terran;
    controller.replaceSelection([]);
    selectionSystem(world, [{ type: CommandType.ControlGroupAssign, data: 9 }], viewport);

    controller.replaceSelection([oldEid]);
    selectionSystem(world, [{ type: CommandType.ControlGroupAssign, data: 9 }], viewport);
    expect(controller.getControlGroupInfo(Faction.Terran)[9].eids).toEqual([oldEid]);

    expect(markEntityDead(world, oldEid)).toBe(true);
    expect(disposeEntity(world, oldEid)).toBe(true);
    const replacement = addEntity(world);
    expect(replacement).toBe(oldEid);
    addUnitComponents(world, replacement);
    faction[replacement] = Faction.Terran;
    controller.replaceSelection([]);
    selectionSystem(world, [{ type: CommandType.ControlGroupRecall, data: 9 }], viewport);

    expect(controller.getSelectedEntityIds()).toEqual([]);
    expect(controller.getControlGroupInfo(Faction.Terran)[9].eids).toEqual([]);
  });

  it('releases gathering references and reservations when a resource dies', () => {
    const world = createWorld();
    const worker = addEntity(world);
    addUnitComponents(world, worker);
    const resource = addEntity(world);
    addResourceComponents(world, resource);
    workerTargetEid[worker] = resource;
    workerCountOnResource[resource] = 1;

    expect(markEntityDead(world, resource)).toBe(true);
    expect(workerTargetEid[worker]).toBe(-1);
    expect(workerCountOnResource[resource]).toBe(0);
  });

  it('logically kills carrier cargo regardless of entity allocation order', () => {
    for (const cargoFirst of [false, true]) {
      const world = createWorld();
      let transport: number;
      let cargo: number;
      if (cargoFirst) {
        cargo = addEntity(world);
        transport = addEntity(world);
      } else {
        transport = addEntity(world);
        cargo = addEntity(world);
      }
      addUnitComponents(world, cargo);
      addUnitComponents(world, transport);
      cargoCount[transport] = 1;
      loadedInto[cargo] = transport;
      hpCurrent[transport] = 0;

      deathSystem(world, 3, undefined, undefined, 0, new SimulationEventQueue());

      expect(entityIsAlive(world, transport)).toBe(false);
      expect(entityIsAlive(world, cargo)).toBe(false);
      expect(loadedInto[cargo]).toBe(0);
      expect(cargoCount[transport]).toBe(0);
    }
  });

  it('removes empty allocations idempotently and leaves allocator counts consistent', () => {
    const world = createWorld();
    const eid = addEntity(world);
    expect(entityAllocated(world, eid)).toBe(true);
    for (const invalidId of [Number.NaN, 0.5, MAX_LIVE_ENTITIES]) removeEntity(world, invalidId);
    removeEntity(world, eid);
    removeEntity(world, eid);
    expect(world.entityCount).toBe(0);
    expect(world.freeList).toEqual([eid]);
  });

  it('leaves allocator state unchanged after capacity exhaustion', () => {
    const world = createWorld();
    for (let i = 1; i < MAX_LIVE_ENTITIES; i++) addEntity(world);
    const before = { nextEid: world.nextEid, entityCount: world.entityCount, freeCount: world.freeList.length };

    expect(() => addEntity(world)).toThrow(`Entity limit reached (${MAX_LIVE_ENTITIES})`);
    expect(world.nextEid).toBe(before.nextEid);
    expect(world.entityCount).toBe(before.entityCount);
    expect(world.freeList).toHaveLength(before.freeCount);
  });
});

describe('C02 session-owned selection', () => {
  it('keeps control groups and active group state isolated by world session', () => {
    const firstWorld = createWorld();
    const secondWorld = createWorld();
    const firstUnit = addEntity(firstWorld);
    const firstOther = addEntity(firstWorld);
    const secondUnit = addEntity(secondWorld);
    const secondOther = addEntity(secondWorld);
    addUnitComponents(firstWorld, firstUnit);
    addUnitComponents(firstWorld, firstOther);
    addUnitComponents(secondWorld, secondUnit);
    addUnitComponents(secondWorld, secondOther);
    for (const eid of [firstUnit, firstOther, secondUnit, secondOther]) hpCurrent[eid] = 100;
    for (const eid of [firstUnit, firstOther, secondUnit, secondOther]) faction[eid] = Faction.Terran;

    const firstController = getSelectionController(firstWorld);
    const secondController = getSelectionController(secondWorld);
    firstController.replaceSelection([firstUnit]);
    selectionSystem(firstWorld, [{ type: CommandType.ControlGroupAssign, data: 1 }], {} as never);
    secondController.replaceSelection([secondOther]);
    selectionSystem(secondWorld, [{ type: CommandType.ControlGroupAssign, data: 1 }], {} as never);

    expect(firstController.getControlGroupInfo(Faction.Terran)[1].eids).toEqual([firstUnit]);
    expect(secondController.getControlGroupInfo(Faction.Terran)[1].eids).toEqual([secondOther]);
    firstController.recallControlGroup(1, Faction.Terran);
    expect(firstController.getLastActiveGroup()).toBe(1);
    expect(secondController.getLastActiveGroup()).toBe(-1);
  });

  it('never mixes neutral inspection into the player selection', () => {
    const world = createWorld();
    const owned = addEntity(world);
    const neutral = addEntity(world);
    addUnitComponents(world, owned);
    addUnitComponents(world, neutral);
    hpCurrent[owned] = 100;
    hpCurrent[neutral] = 100;
    faction[owned] = Faction.Terran;
    faction[neutral] = Faction.None;
    posX[owned] = 20;
    posY[owned] = 20;
    posX[neutral] = 100;
    posY[neutral] = 100;
    const controller = getSelectionController(world);
    const viewport = { toWorld: (x: number, y: number) => ({ x, y }) } as never;

    // Bootstrap was empty before the click; use the standard selection path for both actors.
    selectionSystem(world, [
      { type: CommandType.Select, sx: 20, sy: 20 },
      { type: CommandType.Select, sx: 100, sy: 100, shiftHeld: true },
    ], viewport, Faction.Terran);

    expect(controller.getSelectedEntityIds()).toEqual([owned]);

    selectionSystem(world, [{ type: CommandType.Select, sx: 100, sy: 100 }], viewport, Faction.Terran);
    expect(controller.getSelectedEntityIds()).toEqual([neutral]);
    expect(controller.getCommandableEntityIds(Faction.Terran)).toEqual([]);

    // Shift-clicking an own unit while inspecting starts a fresh own selection
    selectionSystem(world, [{ type: CommandType.Select, sx: 20, sy: 20, shiftHeld: true }], viewport, Faction.Terran);
    expect(controller.getSelectedEntityIds()).toEqual([owned]);
  });
});
