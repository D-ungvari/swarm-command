import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/ecs/world';
import { Faction, BuildingType, CommandMode, UnitType, BuildState } from '../../src/constants';
import { spawnBuilding, spawnUnit, spawnWorker } from '../helpers';
import { commandMode, prodQueueLen, prodUnitType } from '../../src/ecs/components';
import { CommandGateway } from '../../src/simulation/CommandGateway';
import { isCommandEnvelope } from '../../src/simulation/Commands';
import { InputProcessor } from '../../src/input/InputProcessor';
import { GameCommandQueue, CommandType } from '../../src/input/CommandQueue';
import type { InputManager } from '../../src/input/InputManager';
import { Game } from '../../src/Game';
import type { CommandAdmission, CommandExecutionResult } from '../../src/simulation/Commands';
import type { GameCommand } from '../../src/input/CommandQueue';
import type { PointerInputEvent } from '../../src/input/InputEvents';
import { commandSystem } from '../../src/systems/CommandSystem';

describe('revival integration: economy entrypoints', () => {
  it('[C04] minimap orders use the shared gateway and capture the issue-time selection', () => {
    const world = createWorld();
    const first = spawnUnit(world, { factionId: Faction.Terran });
    const second = spawnUnit(world, { factionId: Faction.Terran });
    const gateway = new CommandGateway(world);
    const simulationQueue = new GameCommandQueue(gateway);
    let currentSelection = [first];
    const input = {
      state: {
        mouse: { x: 0, y: 0, leftDown: false, rightDown: false, leftJustPressed: false,
          rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false,
          fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false },
        keys: new Set(), keysJustPressed: new Set(), shiftHeld: false, ctrlHeld: false, altHeld: false,
      },
      rawEvents: [], clearPendingEvents() {},
    } as unknown as InputManager;
    const processor = new InputProcessor(
      input, new GameCommandQueue(), simulationQueue,
      { toWorld: (x: number, y: number) => ({ x, y }) } as never,
      world, Faction.Terran, undefined, undefined, undefined,
      () => currentSelection,
    );

    expect(processor.pushMinimapCommand(1200, 800)?.status).toBe('accepted');
    currentSelection = [second];
    processor.interactionMode.setTargeting('attackMove', true);
    expect(processor.pushMinimapCommand(1400, 900, true)?.status).toBe('accepted');
    const commands = simulationQueue.flushForSimulationWithRecord(null, 0, 0);
    expect(commands).toHaveLength(2);
    expect(commands.every(isCommandEnvelope)).toBe(true);
    if (!commands.every(isCommandEnvelope)) return;
    expect(commands.map((command) => command.action)).toEqual([
      { type: CommandType.Move, wx: 1200, wy: 800 },
      { type: CommandType.AttackMove, wx: 1400, wy: 900, shiftHeld: true, pointOnly: true },
    ]);
    expect(commands.map((command) => command.actors.map((actor) => actor.id))).toEqual([[first], [second]]);
    // Shift keeps the order armed for the next click; a plain click puts it away
    expect(processor.interactionMode.isTargeting('attackMove')).toBe(true);
    processor.pushMinimapCommand(1500, 950);
    simulationQueue.flush();
    expect(processor.interactionMode.isTargeting('attackMove')).toBe(false);
    const batch = gateway.execute(commands, 1, Faction.Terran);
    expect(batch.results.map((result) => result.status)).toEqual(['dispatched', 'dispatched']);
  });

  it('[C04] build placement sends the nearest free worker to the clicked world point', () => {
    const world = createWorld();
    const far = spawnWorker(world, { x: 100, y: 100 });
    const near = spawnWorker(world, { x: 1000, y: 2000 });
    const marine = spawnUnit(world, { x: 1020, y: 2040 });
    let selection = [far, near, marine];
    const events: PointerInputEvent[] = [];
    const click = (sequence: number, shift: boolean): void => {
      events.push({ kind: 'pointer', type: 'leftdown', x: 20, y: 40, time: sequence, sequence, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift, ctrl: false, alt: false });
    };
    const input = { state: {}, get rawEvents() { return events; }, clearPendingEvents() { events.length = 0; } } as unknown as InputManager;
    const queue = new GameCommandQueue();
    const processor = new InputProcessor(
      input, new GameCommandQueue(), queue,
      { toWorld: (x: number, y: number) => ({ x: x + 1000, y: y + 2000 }) } as never,
      world, Faction.Terran, undefined, undefined, undefined, () => selection,
    );
    const refused: string[] = [];
    processor.onRefused = (reason) => refused.push(reason);
    const order = { type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx: 1020, wy: 2040 };

    processor.interactionMode.enterBuildPlacement(BuildingType.SupplyDepot);
    click(1, false);
    processor.processFrame();
    expect(queue.flush()).toEqual([{ ...order, units: [near] }]);
    expect(processor.interactionMode.current.kind).toBe('normal');

    // A worker already on a building job is passed over
    commandMode[near] = CommandMode.Build;
    processor.interactionMode.enterBuildPlacement(BuildingType.SupplyDepot);
    click(2, false);
    processor.processFrame();
    expect(queue.flush()).toEqual([{ ...order, units: [far] }]);

    selection = [marine];
    processor.interactionMode.enterBuildPlacement(BuildingType.SupplyDepot);
    click(3, false);
    processor.processFrame();
    expect(queue.flush()).toEqual([]);
    expect(refused).toEqual(['no-worker']);
  });

  it('[C04] production clicks go to the least loaded selected producer', () => {
    const world = createWorld();
    const first = spawnBuilding(world, { factionId: Faction.Terran, buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    const second = spawnBuilding(world, { factionId: Faction.Terran, buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    prodUnitType[first] = UnitType.Marine;
    prodUnitType[second] = UnitType.Marine;
    prodQueueLen[first] = 3;
    prodQueueLen[second] = 2;
    const playerResources = {
      [Faction.Terran]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(16) },
      [Faction.Zerg]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(16) },
    };
    const queue = new GameCommandQueue();
    const processor = new InputProcessor(
      { state: {}, rawEvents: [], clearPendingEvents() {} } as unknown as InputManager, new GameCommandQueue(), queue,
      { toWorld: (x: number, y: number) => ({ x, y }) } as never,
      world, Faction.Terran, undefined, undefined, undefined, () => [first, second],
    );
    const click = (): void => processor.press(processor.card().find((button) => button.label === 'Marine')!);

    // Every click lands before the next tick
    for (let i = 0; i < 4; i++) click();
    const commands = queue.flush();
    expect(commands).toEqual(Array.from({ length: 4 }, () => ({ type: CommandType.Produce, data: 0, units: [first, second] })));
    const effects = commandSystem(world, commands, null as never, null as never, 1, playerResources);
    expect([prodQueueLen[first], prodQueueLen[second]]).toEqual([4, 4]);
    expect(effects).toEqual([{ status: 'applied' }, { status: 'applied' }, { status: 'applied' }, { status: 'rejected', reason: 'queue-full' }]);
    expect(playerResources[Faction.Terran].minerals).toBe(850);
  });

  it('[C04] economy entrypoints stay quiet on success and explain failures', () => {
    const shown: string[] = [];
    const game = Object.create(Game.prototype) as {
      pendingCommands: Map<string, CommandType>;
      gameTime: number;
      alertRenderer: { warn: (message: string, gameTime: number) => void };
      simulation: { lastCommandResults: CommandExecutionResult[] };
      onSimulationAdmission: (admission: CommandAdmission | undefined, command: GameCommand) => void;
      flushCommandFeedback: () => void;
    };
    game.pendingCommands = new Map();
    game.gameTime = 0;
    game.alertRenderer = { warn: (message) => shown.push(message) };
    game.simulation = { lastCommandResults: [] };

    const admission = (sequence: number, type: CommandType): CommandAdmission => ({
      status: 'accepted',
      envelope: {
        sessionId: 'test', sequence, token: `test:${sequence}`, executeTick: 1,
        issuer: 1, source: 'human', actors: [], action: { type },
      },
    });
    game.onSimulationAdmission(admission(1, CommandType.Produce), { type: CommandType.Produce, data: 0, units: [1] });
    game.onSimulationAdmission(admission(2, CommandType.Produce), { type: CommandType.Produce, data: 0, units: [2] });
    expect(shown).toEqual([]);
    expect(game.pendingCommands.size).toBe(2);

    game.simulation.lastCommandResults = [
      { sessionId: 'test', sequence: 1, token: 'test:1', executeTick: 1, status: 'dispatched', actors: [], effect: { status: 'applied' } },
      { sessionId: 'test', sequence: 2, token: 'test:2', executeTick: 1, status: 'dispatched', actors: [], effect: { status: 'rejected', reason: 'insufficient-minerals' } },
    ];
    game.flushCommandFeedback();
    expect(shown).toEqual(['Not enough minerals']);
    expect(game.pendingCommands.size).toBe(0);

    // Abilities answer too, and an order whose unit died on the way stays quiet
    game.onSimulationAdmission(admission(3, CommandType.PlantTumor), { type: CommandType.PlantTumor, units: [1] });
    game.onSimulationAdmission(admission(4, CommandType.Move), { type: CommandType.Move, units: [1] });
    game.simulation.lastCommandResults = [
      { sessionId: 'test', sequence: 3, token: 'test:3', executeTick: 2, status: 'dispatched', actors: [], effect: { status: 'rejected', reason: 'insufficient-energy' } },
      { sessionId: 'test', sequence: 4, token: 'test:4', executeTick: 2, status: 'rejected', reason: 'dead-actor', actors: [] },
    ];
    game.flushCommandFeedback();
    expect(shown).toEqual(['Not enough minerals', 'Not enough energy']);
    expect(game.pendingCommands.size).toBe(0);
  });
});
