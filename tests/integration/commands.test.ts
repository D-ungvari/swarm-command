import { describe, expect, it } from 'vitest';
import { resetComponents, armorClass, snipeEnd, snipeTarget, addUnitComponents, energy, faction, hpCurrent, hpMax, prodUnitType, selected, addResourceComponents, posX, posY, targetEntity, unitType, isAir, parasiticBombEndTime, builderEid, workerTargetEid, commandMode, atkDamage, canTargetGround } from '../../src/ecs/components';
import { ArmorClass, Faction, UnitType, BuildingType, BuildState, CommandMode, TILE_SIZE } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { addEntity, createWorld, entityIsAlive } from '../../src/ecs/world';
import { disposeEntity } from '../../src/ecs/EntityLifecycle';
import { GameCommandQueue, CommandType } from '../../src/input/CommandQueue';
import { markBuildingTiles } from '../../src/map/MapData';
import { CommandGateway } from '../../src/simulation/CommandGateway';
import { isCommandEnvelope } from '../../src/simulation/Commands';
import { Simulation } from '../../src/simulation/Simulation';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { castSystem } from '../../src/systems/CastSystem';
import { commandSystem } from '../../src/systems/CommandSystem';
import { spawnBuilding, spawnWorker } from '../helpers';

const map = {
  tiles: new Uint8Array(100), walkable: new Uint8Array(100).fill(1), destructibleHP: new Uint16Array(100),
  creepMap: new Uint8Array(100), elevation: new Uint8Array(100), watchtowerPositions: [], cols: 10, rows: 10,
};
const resources = {
  [Faction.Terran]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(16) },
  [Faction.Zerg]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(16) },
};

function spawnActor(world: ReturnType<typeof createWorld>, factionId = Faction.Terran): number {
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  const eid = addEntity(world);
  resetComponents(eid);
  addUnitComponents(world, eid);
  faction[eid] = factionId;
  hpCurrent[eid] = hpMax[eid] = 45;
  return eid;
}

describe('E04 canonical command envelopes', () => {
  it('captures immutable actor/world intent with a session sequence and next-tick admission', () => {
    const world = createWorld();
    const actor = spawnActor(world);
    const gateway = new CommandGateway(world);
    const queue = new GameCommandQueue(gateway);
    const units = [actor];
    const command = { type: CommandType.Move, wx: 12, wy: 34, units };

    expect(queue.push(command)?.status).toBe('accepted');
    units[0] = actor + 10;
    command.wx = 99;
    const [envelope] = queue.flushForSimulationWithRecord(null, 0, 0);

    expect(isCommandEnvelope(envelope)).toBe(true);
    if (!isCommandEnvelope(envelope)) return;
    expect(envelope).toMatchObject({ sessionId: gateway.sessionId, sequence: 1, executeTick: 1, issuer: 1, source: 'human' });
    expect(envelope.token).toBe(`${gateway.sessionId}:1`);
    expect(envelope.actors.map((ref) => ref.id)).toEqual([actor]);
    expect(envelope.action).toEqual({ type: CommandType.Move, wx: 12, wy: 34 });
    expect(Object.isFrozen(envelope)).toBe(true);
    expect(Object.isFrozen(envelope.actors)).toBe(true);
    expect(Object.isFrozen(envelope.action)).toBe(true);
  });

  it('rejects malformed and unallocated actor IDs at admission', () => {
    const gateway = new CommandGateway(createWorld());
    expect(gateway.admit({ type: CommandType.Stop, units: [Number.NaN] })).toEqual({ status: 'rejected', reason: 'invalid-actor' });
    expect(gateway.admit({ type: 999 as CommandType, units: [] })).toEqual({ status: 'rejected', reason: 'malformed-command' });
  });

  it('rejects actions owned by selection or other non-simulation routes', () => {
    const gateway = new CommandGateway(createWorld());
    for (const type of [CommandType.Gather, CommandType.SetRally, CommandType.AttackTarget, CommandType.Select]) {
      expect(gateway.admit({ type, units: [] })).toEqual({ status: 'rejected', reason: 'unsupported-command' });
    }
  });

  it('captures build, research, addon, and building-upgrade actors as simulation commands', () => {
    const world = createWorld();
    const worker = spawnWorker(world, { factionId: Faction.Terran });
    const barracks = spawnBuilding(world, {
      factionId: Faction.Terran, buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete,
    });
    const hatchery = spawnBuilding(world, {
      factionId: Faction.Terran, buildingTypeId: BuildingType.Hatchery, buildStateId: BuildState.Complete,
    });
    const lair = spawnBuilding(world, {
      factionId: Faction.Terran, buildingTypeId: BuildingType.Lair, buildStateId: BuildState.Complete,
    });
    const gateway = new CommandGateway(world);
    const commands = [
      { type: CommandType.BuildPlace, wx: 320, wy: 240, data: BuildingType.SupplyDepot, units: [worker] },
      { type: CommandType.Research, data: 0, units: [barracks] },
      { type: CommandType.Addon, data: 1, units: [barracks] },
      { type: CommandType.BuildingUpgrade, data: BuildingType.Lair, units: [hatchery] },
      { type: CommandType.BuildingUpgrade, data: BuildingType.Hive, units: [lair] },
    ];
    const envelopes = commands.map((command) => {
      const admission = gateway.admit(command, { playerFaction: Faction.Terran });
      expect(admission.status).toBe('accepted');
      return admission.status === 'accepted' ? admission.envelope : null;
    }).filter((envelope) => envelope !== null);

    expect(envelopes.map((envelope) => envelope.actors[0].id)).toEqual([worker, barracks, barracks, hatchery, lair]);
    const batch = gateway.execute(envelopes, 1, Faction.Terran, resources);
    expect(batch.commands.map((command) => command.type)).toEqual(commands.map((command) => command.type));
    expect(batch.results.map((result) => result.status)).toEqual(['dispatched', 'dispatched', 'dispatched', 'dispatched', 'dispatched']);

    const invalidUpgrade = gateway.admit({ type: CommandType.BuildingUpgrade, data: BuildingType.Hive, units: [hatchery] });
    expect(invalidUpgrade.status).toBe('accepted');
    if (invalidUpgrade.status !== 'accepted') return;
    const invalidBatch = gateway.execute([invalidUpgrade.envelope], 2, Faction.Terran, resources);
    expect(invalidBatch.results[0]).toMatchObject({ status: 'rejected', reason: 'incapable-actor' });
  });

  it('rejects malformed construction and economy action payloads before capture', () => {
    const world = createWorld();
    const worker = spawnWorker(world, { factionId: Faction.Terran });
    const gateway = new CommandGateway(world);

    expect(gateway.admit({ type: CommandType.BuildPlace, data: BuildingType.Barracks, units: [worker] }))
      .toEqual({ status: 'rejected', reason: 'malformed-command' });
    expect(gateway.admit({ type: CommandType.Research, units: [worker] }))
      .toEqual({ status: 'rejected', reason: 'malformed-command' });
    expect(gateway.admit({ type: CommandType.Addon, data: 99, units: [worker] }))
      .toEqual({ status: 'rejected', reason: 'malformed-command' });
    expect(gateway.admit({ type: CommandType.BuildingUpgrade, data: 99, units: [worker] }))
      .toEqual({ status: 'rejected', reason: 'malformed-command' });
  });

  it('dispatches the captured actors after selection changes', () => {
    const world = createWorld();
    const first = spawnActor(world);
    const second = spawnActor(world);
    const gateway = new CommandGateway(world);
    const admission = gateway.admit({ type: CommandType.Move, wx: 20, wy: 30, units: [first] });
    selected[first] = 0;
    selected[second] = 1;

    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;
    const batch = gateway.execute([admission.envelope], 1, Faction.Terran);
    expect(batch.commands).toEqual([{ type: CommandType.Move, wx: 20, wy: 30, units: [first] }]);
    expect(batch.results[0].status).toBe('dispatched');
  });

  it('keeps the clicked target identity when its position changes before execution', () => {
    const world = createWorld();
    const actor = spawnActor(world);
    const target = spawnActor(world, Faction.Zerg);
    // Armed, or it would only follow what it was told to attack
    atkDamage[actor] = 5;
    canTargetGround[actor] = 1;
    posX[actor] = -100;
    posY[actor] = -100;
    posX[target] = 20;
    posY[target] = 20;
    const gateway = new CommandGateway(world);
    const admission = gateway.admit(
      { type: CommandType.Move, wx: 20, wy: 20, units: [actor] },
      { playerFaction: Faction.Terran },
    );
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;
    expect(admission.envelope.target?.id).toBe(target);

    posX[target] = 200;
    posY[target] = 200;
    const batch = gateway.execute([admission.envelope], 1, Faction.Terran);
    commandSystem(world, batch.commands, null as never, map as never, 1, resources, Faction.Terran);
    expect(targetEntity[actor]).toBe(target);
  });

  it('keeps a direct ability target when another enemy appears at the old click point', () => {
    const world = createWorld();
    const caster = spawnActor(world);
    unitType[caster] = UnitType.Ghost;
    energy[caster] = 200;
    const target = spawnActor(world, Faction.Zerg);
    unitType[target] = UnitType.Zergling;
    armorClass[target] = ArmorClass.Light | ArmorClass.Biological;
    posX[target] = 20;
    posY[target] = 20;
    const gateway = new CommandGateway(world);
    const admission = gateway.admit(
      { type: CommandType.Snipe, wx: 20, wy: 20, units: [caster] },
      { playerFaction: Faction.Terran },
    );
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;

    posX[target] = 100;
    const decoy = spawnActor(world, Faction.Zerg);
    unitType[decoy] = UnitType.Zergling;
    posX[decoy] = 20;
    posY[decoy] = 20;
    const batch = gateway.execute([admission.envelope], 1, Faction.Terran, resources);
    commandSystem(world, batch.commands, null as never, map as never, 1, resources, Faction.Terran);

    expect(snipeEnd[caster]).toBeGreaterThan(1);
    expect(snipeTarget[caster]).toBe(target);
  });

  it('keeps a captured air target for Parasitic Bomb', () => {
    const world = createWorld();
    const caster = spawnActor(world);
    unitType[caster] = UnitType.Viper;
    energy[caster] = 200;
    const target = spawnActor(world, Faction.Zerg);
    unitType[target] = UnitType.Medivac;
    isAir[target] = 1;
    posX[target] = 20;
    posY[target] = 20;
    const gateway = new CommandGateway(world);
    const admission = gateway.admit(
      { type: CommandType.ParasiticBomb, wx: 20, wy: 20, units: [caster] },
      { playerFaction: Faction.Terran },
    );
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;

    posX[target] = 100;
    const decoy = spawnActor(world, Faction.Zerg);
    unitType[decoy] = UnitType.Medivac;
    isAir[decoy] = 1;
    posX[decoy] = 20;
    posY[decoy] = 20;
    const batch = gateway.execute([admission.envelope], 1, Faction.Terran, resources);
    commandSystem(world, batch.commands, null as never, map as never, 1, resources, Faction.Terran);

    for (let time = 1; time < 5; time += 1 / 60) castSystem(world, 1 / 60, time);
    expect(parasiticBombEndTime[target]).toBeGreaterThan(0);
    expect(parasiticBombEndTime[decoy]).toBe(0);
  });

  it('rejects stale session, wrong tick, foreign, dead, and incapable actors deterministically', () => {
    const world = createWorld();
    const local = spawnActor(world);
    const foreign = spawnActor(world, Faction.Zerg);
    const incapable = addEntity(world);
    addResourceComponents(world, incapable);
    faction[incapable] = Faction.Terran;
    const wrongUnitType = spawnActor(world);
    unitType[wrongUnitType] = UnitType.Zergling;
    const gateway = new CommandGateway(world);
    expect(gateway.admit({ type: CommandType.Stop, units: [local] }, { executeTick: 3 })).toEqual({
      status: 'rejected', reason: 'wrong-tick',
    });
    const admissions = [
      gateway.admit({ type: CommandType.Move, wx: 1, wy: 1, units: [local] }),
      gateway.admit({ type: CommandType.Move, wx: 1, wy: 1, units: [foreign] }),
      gateway.admit({ type: CommandType.Move, wx: 1, wy: 1, units: [incapable] }),
      gateway.admit({ type: CommandType.Move, wx: 1, wy: 1, units: [local] }),
      gateway.admit({ type: CommandType.Stim, units: [wrongUnitType] }),
    ];
    const envelopes = admissions.map((admission) => {
      if (admission.status !== 'accepted') throw new Error(admission.reason);
      return admission.envelope;
    });
    disposeEntity(world, local);

    const batch = gateway.execute([
      { ...envelopes[0], sessionId: 'old-session' },
      { ...envelopes[0], executeTick: 3 },
      ...envelopes.slice(1),
    ], 1, Faction.Terran);
    expect(batch.results.map((result) => result.reason)).toEqual([
      'stale-session', 'wrong-tick', 'foreign-issuer', 'incapable-actor', 'dead-actor', 'incapable-actor',
    ]);
    expect(entityIsAlive(world, local)).toBe(false);
  });

  it('applies issuer ownership checks to legacy raw Simulation commands', () => {
    const world = createWorld();
    const foreign = spawnActor(world, Faction.Zerg);
    const gateway = new CommandGateway(world);
    const batch = gateway.execute([
      { type: CommandType.Stop, units: [foreign] },
    ], 1, Faction.Terran);

    expect(batch.commands).toHaveLength(0);
    expect(batch.results[0].reason).toBe('foreign-issuer');
  });

  it('does not report a locked ability as dispatched when its upgrade is missing', () => {
    const world = createWorld();
    const marine = spawnActor(world);
    unitType[marine] = UnitType.Marine;
    const gateway = new CommandGateway(world);
    const admission = gateway.admit({ type: CommandType.Stim, units: [marine] });
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;

    const batch = gateway.execute([admission.envelope], 1, Faction.Terran, resources);
    expect(batch.commands).toHaveLength(0);
    expect(batch.results[0].actors[0]).toMatchObject({ status: 'rejected', reason: 'incapable-actor' });
  });

  it('executes a repeated sequence only once', () => {
    const world = createWorld();
    const actor = spawnActor(world);
    const gateway = new CommandGateway(world);
    const admission = gateway.admit({ type: CommandType.Stop, units: [actor] });
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;

    const batch = gateway.execute([admission.envelope, admission.envelope], 1, Faction.Terran);
    expect(batch.commands).toHaveLength(1);
    expect(batch.results.map((result) => result.status)).toEqual(['dispatched', 'rejected']);
    expect(batch.results[1].reason).toBe('duplicate-sequence');
  });

  it('rejects a target whose entity slot was reused after issue', () => {
    const world = createWorld();
    const actor = spawnActor(world);
    const target = spawnActor(world, Faction.Zerg);
    const gateway = new CommandGateway(world);
    const admission = gateway.admit({ type: CommandType.Move, wx: 20, wy: 20, units: [actor], targetEid: target });
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;
    disposeEntity(world, target);
    const replacement = addEntity(world);
    addUnitComponents(world, replacement);
    faction[replacement] = Faction.Zerg;

    const batch = gateway.execute([admission.envelope], 1, Faction.Terran);
    expect(batch.commands).toHaveLength(0);
    expect(batch.results[0].reason).toBe('invalid-target');
  });

  it('generation-stamps the data-encoded LoadTransport target', () => {
    const world = createWorld();
    const transport = spawnActor(world);
    unitType[transport] = UnitType.Medivac;
    const passenger = spawnActor(world);
    const gateway = new CommandGateway(world);
    expect(gateway.admit({ type: CommandType.LoadTransport, units: [transport] })).toEqual({
      status: 'rejected', reason: 'invalid-target',
    });
    expect(gateway.admit({ type: CommandType.LoadTransport, units: [transport], data: 0 })).toEqual({
      status: 'rejected', reason: 'invalid-target',
    });
    expect(gateway.admit({ type: CommandType.LoadTransport, units: [transport], data: -1 })).toEqual({
      status: 'rejected', reason: 'invalid-target',
    });
    const admission = gateway.admit({ type: CommandType.LoadTransport, units: [transport], data: passenger });
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;
    expect(admission.envelope.target?.id).toBe(passenger);
    expect(admission.envelope.action).not.toHaveProperty('data');

    disposeEntity(world, passenger);
    const replacement = addEntity(world);
    addUnitComponents(world, replacement);
    faction[replacement] = Faction.Terran;
    const batch = gateway.execute([admission.envelope], 1, Faction.Terran);
    expect(batch.commands).toHaveLength(0);
    expect(batch.results[0].reason).toBe('invalid-target');
  });

  it('rejects incapable producers and dispatches the eligible producer deterministically', () => {
    const world = createWorld();
    const depot = spawnBuilding(world, { buildingTypeId: BuildingType.SupplyDepot, buildStateId: BuildState.Complete });
    const barracks = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    const gateway = new CommandGateway(world);
    const admission = gateway.admit({ type: CommandType.Produce, data: 0, units: [depot, barracks] });
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;

    const batch = gateway.execute([admission.envelope], 1, Faction.Terran, resources);
    expect(batch.results[0].actors.map((result) => result.status)).toEqual(['rejected', 'dispatched']);
    expect(batch.commands[0].units).toEqual([barracks]);
    commandSystem(world, batch.commands, null as never, map as never, 1, resources);
    expect(prodUnitType[barracks]).not.toBe(0);
  });

  it('rejects building orders when the structure cannot perform them', () => {
    const world = createWorld();
    const barracks = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    const gateway = new CommandGateway(world);
    const lower = gateway.admit({ type: CommandType.DepotLower, units: [barracks] });
    const cancel = gateway.admit({ type: CommandType.Cancel, units: [barracks] });
    if (lower.status !== 'accepted' || cancel.status !== 'accepted') throw new Error('building order admission failed');
    const batch = gateway.execute([lower.envelope, cancel.envelope], 1, Faction.Terran);

    expect(batch.results.map((result) => result.actors[0])).toEqual([
      expect.objectContaining({ status: 'rejected', reason: 'incapable-actor' }),
      // Any structure may be told to cancel; an idle one has nothing to give up
      expect.objectContaining({ status: 'dispatched' }),
    ]);
    expect(commandSystem(world, batch.commands, null as never, map as never, 1, resources)).toEqual([
      { status: 'rejected', reason: 'invalid-state' },
    ]);
  });

  it('does not retarget producer or cancellation commands to the current selection', () => {
    const world = createWorld();
    const first = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    const second = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    selected[first] = 0;
    selected[second] = 1;
    commandSystem(world, [{ type: CommandType.Produce, data: 0, units: [first, second] }], null as never, map as never, 1, resources);

    expect(prodUnitType[first]).not.toBe(0);
    expect(prodUnitType[second]).toBe(0);

    const underConstruction = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, progress: 0.5 });
    const newlySelected = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, progress: 0.5 });
    selected[underConstruction] = 0;
    selected[newlySelected] = 1;
    commandSystem(world, [{ type: CommandType.Cancel, units: [underConstruction] }], null as never, map as never, 2, resources);
    expect(hpCurrent[underConstruction]).toBe(0);
    expect(hpCurrent[newlySelected]).toBeGreaterThan(0);
  });

  it('does not refund an under-construction building twice', () => {
    const world = createWorld();
    const building = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, progress: 0.5 });
    selected[building] = 1;
    const economy = {
      [Faction.Terran]: { ...resources[Faction.Terran] },
      [Faction.Zerg]: { ...resources[Faction.Zerg] },
    };
    const before = economy[Faction.Terran].minerals;
    commandSystem(world, [
      { type: CommandType.Cancel, units: [building] },
      { type: CommandType.Cancel, units: [building] },
    ], null as never, map as never, 1, economy);

    expect(economy[Faction.Terran].minerals - before).toBe(112);
  });

  it('binds a cancellation token to one dispatch and refunds once', () => {
    const world = createWorld();
    const building = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, progress: 0.5 });
    const economy = {
      [Faction.Terran]: { ...resources[Faction.Terran] },
      [Faction.Zerg]: { ...resources[Faction.Zerg] },
    };
    const before = economy[Faction.Terran].minerals;
    const gateway = new CommandGateway(world);
    const admission = gateway.admit({ type: CommandType.Cancel, units: [building] });
    expect(admission.status).toBe('accepted');
    if (admission.status !== 'accepted') return;
    const batch = gateway.execute([admission.envelope, admission.envelope], 1, Faction.Terran, economy);

    expect(batch.results.map((result) => result.status)).toEqual(['dispatched', 'rejected']);
    expect(batch.results.every((result) => result.token === admission.envelope.token)).toBe(true);
    expect(batch.results[1].reason).toBe('duplicate-sequence');
    commandSystem(world, batch.commands, null as never, map as never, 1, economy);
    expect(economy[Faction.Terran].minerals - before).toBe(112);
  });

  it('routes the Game simulation queue through the same gateway the Simulation executes', () => {
    const world = createWorld();
    const actor = spawnActor(world);
    const simulation = new Simulation({ world, map: map as never, resources });
    const queue = new GameCommandQueue(simulation.commandGateway);
    queue.push({ type: CommandType.Stop, units: [actor] });
    const commands = queue.flushForSimulationWithRecord(null, 0, 0);
    simulation.step({
      dt: 1 / 60,
      gameTime: 1 / 60,
      commands,
      viewport: null as never,
      playerFaction: Faction.Terran,
      fogEnabled: false,
      spawnUnit: () => { throw new Error('stop must not morph'); },
      spawnProducedUnit: () => { throw new Error('stop must not produce'); },
      clearEntity: () => {},
    });

    expect(simulation.lastCommandResults[0].status).toBe('dispatched');
    expect(simulation.lastCommandResults[0].actors[0].actor.id).toBe(actor);
    simulation.dispose();
  });

  it('leaves the first of two same-tick building placements waiting when the second takes the SCV away', () => {
    const world = createWorld();
    const worker = spawnWorker(world, { x: 48, y: 48, factionId: Faction.Terran });
    const gameMap = {
      ...map,
      tiles: map.tiles.slice(), walkable: map.walkable.slice(), destructibleHP: map.destructibleHP.slice(),
      creepMap: map.creepMap.slice(), elevation: map.elevation.slice(),
    };
    const economy = {
      [Faction.Terran]: { ...resources[Faction.Terran], upgrades: new Uint8Array(16) },
      [Faction.Zerg]: { ...resources[Faction.Zerg], upgrades: new Uint8Array(16) },
    };
    const simulation = new Simulation({ world, map: gameMap as never, resources: economy });
    const first = simulation.commandGateway.admit({
      type: CommandType.BuildPlace, wx: 3 * TILE_SIZE + TILE_SIZE / 2, wy: 3 * TILE_SIZE + TILE_SIZE / 2,
      data: BuildingType.SupplyDepot, units: [worker],
    }, { playerFaction: Faction.Terran });
    const second = simulation.commandGateway.admit({
      type: CommandType.BuildPlace, wx: 7 * TILE_SIZE + TILE_SIZE / 2, wy: 7 * TILE_SIZE + TILE_SIZE / 2,
      data: BuildingType.SupplyDepot, units: [worker],
    }, { playerFaction: Faction.Terran });
    expect(first.status).toBe('accepted');
    expect(second.status).toBe('accepted');
    if (first.status !== 'accepted' || second.status !== 'accepted') return;

    const buildings: number[] = [];
    simulation.step({
      dt: 1 / 60, gameTime: 1 / 60, commands: [first.envelope, second.envelope], viewport: null as never,
      playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: () => 0, spawnProducedUnit: () => 0, clearEntity: () => {},
      spawnBuilding: (type, fac, col, row) => {
        const building = spawnBuilding(world, {
          factionId: fac, buildingTypeId: type, buildStateId: BuildState.UnderConstruction,
          x: col * TILE_SIZE + TILE_SIZE / 2, y: row * TILE_SIZE + TILE_SIZE / 2, builder: -1,
        });
        const def = BUILDING_DEFS[type];
        markBuildingTiles(gameMap, col, row, def.tileWidth, def.tileHeight);
        buildings.push(building);
        return building;
      },
    });

    expect(buildings).toHaveLength(1);
    expect(builderEid[buildings[0]]).toBe(-1);
    expect(commandMode[worker]).toBe(CommandMode.Build);
    expect(economy[Faction.Terran].minerals).toBe(resources[Faction.Terran].minerals - 100);
    expect(simulation.lastCommandResults.map((result) => result.effect)).toEqual([
      { status: 'applied' }, { status: 'applied' },
    ]);
    simulation.dispose();
  });
});
