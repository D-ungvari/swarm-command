import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/ecs/world';
import { Faction, BuildingType, UnitType, BuildState } from '../../src/constants';
import { spawnBuilding, spawnUnit } from '../helpers';
import { prodQueueLen, prodUnitType } from '../../src/ecs/components';
import { CommandGateway } from '../../src/simulation/CommandGateway';
import { isCommandEnvelope } from '../../src/simulation/Commands';
import { InputProcessor } from '../../src/input/InputProcessor';
import { GameCommandQueue, CommandType } from '../../src/input/CommandQueue';
import type { InputManager } from '../../src/input/InputManager';
import { Game } from '../../src/Game';
import type { CommandAdmission, CommandExecutionResult } from '../../src/simulation/Commands';
import type { GameCommand } from '../../src/input/CommandQueue';
import { InteractionModeController } from '../../src/input/InteractionMode';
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
      world, Faction.Terran, undefined, undefined, undefined, undefined,
      () => currentSelection,
    );

    expect(processor.pushMinimapCommand(1200, 800)?.status).toBe('accepted');
    currentSelection = [second];
    processor.setAttackMovePending(true);
    expect(processor.pushMinimapCommand(1400, 900, true)?.status).toBe('accepted');
    const commands = simulationQueue.flushForSimulationWithRecord(null, 0, 0);
    expect(commands).toHaveLength(2);
    expect(commands.every(isCommandEnvelope)).toBe(true);
    if (!commands.every(isCommandEnvelope)) return;
    expect(commands.map((command) => command.action)).toEqual([
      { type: CommandType.Move, wx: 1200, wy: 800 },
      { type: CommandType.AttackMove, wx: 1400, wy: 900, shiftHeld: true },
    ]);
    expect(commands.map((command) => command.actors.map((actor) => actor.id))).toEqual([[first], [second]]);
    expect(processor.isAttackMovePending).toBe(false);
    const batch = gateway.execute(commands, 1, Faction.Terran);
    expect(batch.results.map((result) => result.status)).toEqual(['dispatched', 'dispatched']);
  });

  it('[C04] build placement captures the selected worker and submits a world-space command', () => {
    const world = createWorld();
    const worker = spawnUnit(world, { factionId: Faction.Terran, unitTypeId: UnitType.SCV });
    const controller = new InteractionModeController();
    const queued: GameCommand[] = [];
    const consumed: number[] = [];
    const canceled: string[] = [];
    const game = Object.create(Game.prototype) as unknown as {
      playerFaction: Faction;
      input: { state: { keysJustPressed: Set<string>; mouse: { x: number; y: number; leftJustReleased: boolean; isDragging: boolean; leftReleaseSequence: number; leftReleasePointerId: string } }; consumeEvent: (sequence: number) => void };
      inputProcessor: { pushSimulation: (command: GameCommand) => { status: 'accepted' }; cancelPointerGesture: (pointerId: string) => void };
      selectionController: { getCommandableEntityIds: (faction: Faction) => number[] };
      viewport: { toWorld: (x: number, y: number) => { x: number; y: number } };
      getInteractionModeController: () => typeof controller;
      placementMode: boolean;
      placementBuildingType: number;
      handleBuildPlacement: () => void;
    };
    Object.assign(game, {
      playerFaction: Faction.Terran,
      input: {
        state: { keysJustPressed: new Set<string>(), mouse: { x: 20, y: 40, leftJustReleased: true, isDragging: false, leftReleaseSequence: 9, leftReleasePointerId: 'mouse:1' } },
        consumeEvent: (sequence: number) => consumed.push(sequence),
      },
      inputProcessor: {
        pushSimulation: (command: GameCommand) => { queued.push(command); return { status: 'accepted' as const }; },
        cancelPointerGesture: (pointerId: string) => canceled.push(pointerId),
      },
      selectionController: { getCommandableEntityIds: () => [worker] },
      viewport: { toWorld: (x: number, y: number) => ({ x: x + 1000, y: y + 2000 }) },
      getInteractionModeController: () => controller,
    });
    game.placementMode = true;
    game.placementBuildingType = BuildingType.SupplyDepot;

    game.handleBuildPlacement();

    expect(queued).toEqual([{ type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx: 1020, wy: 2040, units: [worker] }]);
    expect(game.placementMode).toBe(false);
    expect(consumed).toEqual([9]);
    expect(canceled).toEqual(['mouse:1']);
  });

  it('[C04] pre-tick production clicks retain ordered fallback producers', () => {
    const world = createWorld();
    const first = spawnBuilding(world, { factionId: Faction.Terran, buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    const second = spawnBuilding(world, { factionId: Faction.Terran, buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete });
    prodUnitType[first] = UnitType.Marine;
    prodUnitType[second] = UnitType.Marine;
    prodQueueLen[first] = 3;
    prodQueueLen[second] = 3;
    const game = Object.create(Game.prototype) as unknown as {
      world: typeof world;
      getProductionCandidates: (buildingEid: number, unit: UnitType, selection: readonly number[]) => number[];
    };
    game.world = world;

    const firstClick = game.getProductionCandidates(first, UnitType.Marine, [first, second]);
    const secondClick = game.getProductionCandidates(second, UnitType.Marine, [first, second]);

    expect(firstClick).toEqual([first, second]);
    expect(secondClick).toEqual([second, first]);
    const playerResources = {
      [Faction.Terran]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(16) },
      [Faction.Zerg]: { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(16) },
    };
    const effects = commandSystem(world, [
      { type: CommandType.Produce, data: 0, units: firstClick },
      { type: CommandType.Produce, data: 0, units: secondClick },
    ], null as never, null as never, 1, playerResources);
    expect(effects).toEqual([{ status: 'applied' }, { status: 'applied' }]);
    expect([prodQueueLen[first], prodQueueLen[second]]).toEqual([4, 4]);
  });

  it('[C04] economy entrypoints show provisional and final tick feedback', () => {
    const shown: string[] = [];
    const game = Object.create(Game.prototype) as {
      pendingEconomyCommands: Map<string, CommandType>;
      gameTime: number;
      alertRenderer: { show: (message: string, duration: number, gameTime: number) => void };
      simulation: { lastCommandResults: CommandExecutionResult[] };
      onSimulationAdmission: (admission: CommandAdmission | undefined, command: GameCommand) => void;
      flushCommandFeedback: () => void;
    };
    game.pendingEconomyCommands = new Map();
    game.gameTime = 0;
    game.alertRenderer = { show: (message) => shown.push(message) };
    game.simulation = { lastCommandResults: [] };

    const admission = (sequence: number, type: CommandType): CommandAdmission => ({
      status: 'accepted',
      envelope: {
        sessionId: 'test', sequence, token: `test:${sequence}`, executeTick: 1,
        issuer: 1, source: 'human', actors: [], action: { type },
      },
    });
    game.onSimulationAdmission(admission(1, CommandType.Produce), { type: CommandType.Produce, data: 0, units: [1] });
    game.onSimulationAdmission(admission(2, CommandType.Research), { type: CommandType.Research, data: 1, units: [2] });
    expect(shown).toEqual(['ORDER QUEUED', 'ORDER QUEUED']);

    game.simulation.lastCommandResults = [
      { sessionId: 'test', sequence: 1, token: 'test:1', executeTick: 1, status: 'dispatched', actors: [], effect: { status: 'applied' } },
      { sessionId: 'test', sequence: 2, token: 'test:2', executeTick: 1, status: 'dispatched', actors: [], effect: { status: 'rejected', reason: 'insufficient-resources' } },
    ];
    game.flushCommandFeedback();
    expect(shown.slice(2)).toEqual(['PRODUCTION ORDERED', 'NOT ENOUGH RESOURCES']);
    expect(game.pendingEconomyCommands.size).toBe(0);
  });

  it.todo('[G03] failed admission is transactional across every production entrypoint');
  it.todo('[Z01] queued Zerg units reserve resources and larva exactly once');
  it.todo('[G04] worker deposit requires a live valid drop-off and cargo provenance');
});
