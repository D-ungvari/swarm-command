import { describe, expect, it } from 'vitest';
import { addEntity, createWorld } from '../../src/ecs/world';
import { addUnitComponents, selected, faction, hpCurrent, posX, posY, unitType } from '../../src/ecs/components';
import { GameCommandQueue, CommandType } from '../../src/input/CommandQueue';
import { InputProcessor } from '../../src/input/InputProcessor';
import { InputManager, type InputState } from '../../src/input/InputManager';
import type { KeyInputEvent, OrderedInputEvent, PointerInputEvent } from '../../src/input/InputEvents';
import { selectionSystem } from '../../src/systems/SelectionSystem';
import { Game } from '../../src/Game';
import { Faction, UnitType } from '../../src/constants';
import { SIM_DT, SimulationClock } from '../../src/simulation/SimulationClock';

function createOrderedInputHarness(
  world: ReturnType<typeof createWorld>,
  events: OrderedInputEvent[],
  handleKey: (event: KeyInputEvent) => void = () => {},
  handlePointer: (event: PointerInputEvent) => boolean = () => false,
  isKeyClaimed: (event: KeyInputEvent) => boolean = () => false,
) {
  const state: InputState = {
    mouse: { x: 0, y: 0, leftDown: false, rightDown: false, leftJustPressed: false, rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false, fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false },
    keys: new Set(), keysJustPressed: new Set(), shiftHeld: false, ctrlHeld: false, altHeld: false,
  };
  const input = {
    state,
    get rawEvents() { return events; },
    clearPendingEvents() { events.length = 0; },
    consumeEvent(sequence: number | undefined) {
      const index = events.findIndex((event) => event.sequence === sequence);
      if (index >= 0) events.splice(index, 1);
    },
  } as unknown as InputManager;
  const selectionQueue = new GameCommandQueue();
  const simulationQueue = new GameCommandQueue();
  const viewport = { toWorld: (x: number, y: number) => ({ x, y }), toScreen: (x: number, y: number) => ({ x, y }), screenWidth: 1280, screenHeight: 720 } as never;
  const processor = new InputProcessor(input, selectionQueue, simulationQueue, viewport, world, Faction.Terran, () => {
    selectionSystem(world, selectionQueue.flush(), viewport, Faction.Terran);
  }, handleKey, handlePointer, isKeyClaimed);
  return { processor, selectionQueue, simulationQueue, input };
}

describe('revival integration: ordered player input', () => {
  it('[C01] applies selection before a later same-frame order snapshots its actors', () => {
    const world = createWorld();
    const previouslySelected = addEntity(world);
    const marine = addEntity(world);
    addUnitComponents(world, previouslySelected);
    addUnitComponents(world, marine);
    faction[previouslySelected] = Faction.Terran;
    faction[marine] = Faction.Terran;
    selected[previouslySelected] = 1;
    selected[marine] = 0;
    posX[previouslySelected] = 10;
    posY[previouslySelected] = 10;
    posX[marine] = 40;
    posY[marine] = 50;

    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 40, y: 50, time: 1, sequence: 1, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 40, y: 50, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'rightdown', x: 220, y: 180, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: true, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = createOrderedInputHarness(world, events);

    processor.processFrame();
    expect(selected[previouslySelected]).toBe(0);
    expect(selected[marine]).toBe(1);
    expect(simulationQueue.flush()).toEqual([
      expect.objectContaining({ type: CommandType.Move, units: [marine], wx: 220, wy: 180, shiftHeld: true }),
    ]);
  });

  it('[C01] applies a same-frame world selection before a minimap command', () => {
    const world = createWorld();
    const previouslySelected = addEntity(world);
    const marine = addEntity(world);
    addUnitComponents(world, previouslySelected);
    addUnitComponents(world, marine);
    faction[previouslySelected] = Faction.Terran;
    faction[marine] = Faction.Terran;
    selected[previouslySelected] = 1;
    selected[marine] = 0;
    posX[previouslySelected] = 20;
    posY[previouslySelected] = 20;
    posX[marine] = 400;
    posY[marine] = 300;

    const issued: Array<{ selected: number[]; x: number; y: number }> = [];
    const game = Object.create(Game.prototype) as Game;
    const gameState = game as unknown as {
      minimapRenderer: { container: { x: number; y: number }; handleClick: () => boolean; handleRightClick: () => { x: number; y: number } };
      minimapPointerGestures: Map<string, { x: number; y: number }>;
      world: ReturnType<typeof createWorld>; playerFaction: Faction;
      moveSelectedUnitsTo(x: number, y: number): void;
      handleOrderedPointerEvent(event: PointerInputEvent): boolean;
    };
    gameState.minimapRenderer = {
      container: { x: 0, y: 0 }, handleClick: () => true,
      handleRightClick: () => ({ x: 900, y: 700 }),
    };
    gameState.minimapPointerGestures = new Map();
    gameState.world = world;
    gameState.playerFaction = Faction.Terran;
    gameState.moveSelectedUnitsTo = (x, y) => {
      const actors = [];
      for (let eid = 1; eid < world.nextEid; eid++) if (selected[eid] === 1) actors.push(eid);
      issued.push({ selected: actors, x, y });
    };

    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 400, y: 300, time: 1, sequence: 1, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 400, y: 300, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'rightdown', x: 80, y: 90, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = createOrderedInputHarness(world, events, undefined, (event) => gameState.handleOrderedPointerEvent.call(game, event));

    processor.processFrame();

    expect(issued).toEqual([{ selected: [marine], x: 900, y: 700 }]);
    expect(simulationQueue.flush()).toEqual([]);
  });

  it('[C01] clears a placement-owned double-click before a later ordinary click', () => {
    const world = createWorld();
    const first = addEntity(world);
    const second = addEntity(world);
    addUnitComponents(world, first);
    addUnitComponents(world, second);
    faction[first] = faction[second] = Faction.Terran;
    selected[first] = selected[second] = 0;
    unitType[first] = unitType[second] = UnitType.Marine;
    posX[first] = 400;
    posY[first] = 300;
    posX[second] = 420;
    posY[second] = 300;

    const game = Object.create(Game.prototype) as Game;
    const gameState = game as unknown as {
      input: InputManager;
      inputProcessor: InputProcessor;
      minimapRenderer: { container: { x: number; y: number }; handleClick: () => boolean; handleRightClick: () => null };
      minimapPointerGestures: Map<string, { x: number; y: number }>;
      buildPlacementPointerStarts: Map<string, { x: number; y: number; source: 'mouse' | 'touch' }>;
      paused: boolean; scenarioCountdown: number; placementMode: boolean;
      handleBuildPlacement(): void;
      handleOrderedPointerEvent(event: PointerInputEvent): boolean;
    };
    gameState.minimapRenderer = { container: { x: 2000, y: 2000 }, handleClick: () => true, handleRightClick: () => null };
    gameState.minimapPointerGestures = new Map();
    gameState.buildPlacementPointerStarts = new Map();
    gameState.paused = false;
    gameState.scenarioCountdown = 0;
    gameState.placementMode = true;
    gameState.handleBuildPlacement = () => {
      if (!gameState.placementMode || !gameState.input.state.mouse.leftJustReleased) return;
      gameState.input.consumeEvent(gameState.input.state.mouse.leftReleaseSequence);
      gameState.inputProcessor.cancelPointerGesture(gameState.input.state.mouse.leftReleasePointerId);
      gameState.placementMode = false;
    };

    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 400, y: 300, time: 1, sequence: 1, pointerId: 'mouse:1', source: 'mouse', isDouble: true, repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 400, y: 300, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftdown', x: 400, y: 300, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 400, y: 300, time: 4, sequence: 4, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const harness = createOrderedInputHarness(world, events, undefined, (event) => gameState.handleOrderedPointerEvent.call(game, event));
    gameState.input = harness.input;
    gameState.inputProcessor = harness.processor;

    harness.processor.processFrame();

    expect(selected[first]).toBe(1);
    expect(selected[second]).toBe(0);
  });

  it('[C01] does not let a placement hotkey consume a later release from the same frame', () => {
    const world = createWorld();
    const game = Object.create(Game.prototype) as Game;
    const observations: Array<{ keys: string[]; released: boolean }> = [];
    const gameState = game as unknown as {
      input: InputManager; inputProcessor: InputProcessor;
      minimapRenderer: { container: { x: number; y: number }; handleClick: () => boolean; handleRightClick: () => null };
      minimapPointerGestures: Map<string, { x: number; y: number }>;
      buildPlacementPointerStarts: Map<string, { x: number; y: number; source: 'mouse' | 'touch' }>;
      paused: boolean; scenarioCountdown: number; placementMode: boolean;
      handleBuildPlacement(): void;
      handleOrderedKeyEvent(event: KeyInputEvent): void;
      handleOrderedPointerEvent(event: PointerInputEvent): boolean;
    };
    gameState.minimapRenderer = { container: { x: 2000, y: 2000 }, handleClick: () => true, handleRightClick: () => null };
    gameState.minimapPointerGestures = new Map();
    gameState.buildPlacementPointerStarts = new Map();
    gameState.paused = false;
    gameState.scenarioCountdown = 0;
    gameState.placementMode = true;
    gameState.handleBuildPlacement = () => observations.push({
      keys: [...gameState.input.state.keysJustPressed],
      released: gameState.input.state.mouse.leftJustReleased,
    });
    const events: OrderedInputEvent[] = [
      { kind: 'key', code: 'Digit1', time: 1, sequence: 1, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftdown', x: 400, y: 300, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 400, y: 300, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const harness = createOrderedInputHarness(world, events,
      (event) => gameState.handleOrderedKeyEvent.call(game, event),
      (event) => gameState.handleOrderedPointerEvent.call(game, event));
    gameState.input = harness.input;
    gameState.inputProcessor = harness.processor;
    harness.input.state.mouse.leftJustReleased = true;
    harness.input.state.mouse.leftReleaseSequence = 3;
    harness.input.state.mouse.leftReleasePointerId = 'mouse:1';

    harness.processor.processFrame();

    expect(observations).toEqual([
      { keys: ['Digit1'], released: false },
      { keys: [], released: true },
    ]);
  });

  it('[C01] gives a placement number key ownership before control-group recall', () => {
    const world = createWorld();
    const controlGroupUnit = addEntity(world);
    const builder = addEntity(world);
    addUnitComponents(world, controlGroupUnit);
    addUnitComponents(world, builder);
    faction[controlGroupUnit] = Faction.Terran;
    faction[builder] = Faction.Terran;
    selected[controlGroupUnit] = 1;
    selectionSystem(world, [{ type: CommandType.ControlGroupAssign, data: 1 }], { toWorld: (x: number, y: number) => ({ x, y }) } as never);
    selected[controlGroupUnit] = 0;
    selected[builder] = 1;

    const game = Object.create(Game.prototype) as Game;
    const gameState = game as unknown as {
      input: InputManager; inputProcessor: InputProcessor;
      minimapRenderer: { container: { x: number; y: number }; handleClick: () => boolean; handleRightClick: () => null };
      minimapPointerGestures: Map<string, { x: number; y: number }>;
      buildPlacementPointerStarts: Map<string, { x: number; y: number; source: 'mouse' | 'touch' }>;
      paused: boolean; scenarioCountdown: number; placementMode: boolean;
      handleBuildPlacement(): void;
      handleOrderedKeyEvent(event: KeyInputEvent): void;
      isBuildPlacementKeyClaimed(event: KeyInputEvent): boolean;
    };
    gameState.minimapRenderer = { container: { x: 2000, y: 2000 }, handleClick: () => true, handleRightClick: () => null };
    gameState.minimapPointerGestures = new Map();
    gameState.buildPlacementPointerStarts = new Map();
    gameState.paused = false;
    gameState.scenarioCountdown = 0;
    gameState.placementMode = true;
    gameState.handleBuildPlacement = () => {};
    const events: OrderedInputEvent[] = [
      { kind: 'key', code: 'Digit1', time: 1, sequence: 1, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const harness = createOrderedInputHarness(world, events,
      (event) => gameState.handleOrderedKeyEvent.call(game, event),
      undefined,
      (event) => gameState.isBuildPlacementKeyClaimed.call(game, event));
    gameState.input = harness.input;
    gameState.inputProcessor = harness.processor;

    harness.processor.processFrame();

    expect(selected[controlGroupUnit]).toBe(0);
    expect(selected[builder]).toBe(1);
  });

  it('[C01] only the pointer that began a gesture may complete it', () => {
    const world = createWorld();
    const marine = addEntity(world);
    addUnitComponents(world, marine);
    hpCurrent[marine] = 100;
    faction[marine] = Faction.Terran;
    selected[marine] = 0;
    posX[marine] = 40;
    posY[marine] = 50;
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 40, y: 50, time: 1, sequence: 1, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 40, y: 50, time: 2, sequence: 2, pointerId: 'mouse:2', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'cancel', x: 40, y: 50, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 40, y: 50, time: 4, sequence: 4, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'rightdown', x: 220, y: 180, time: 5, sequence: 5, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = createOrderedInputHarness(world, events);

    processor.processFrame();

    expect(selected[marine]).toBe(0);
    expect(simulationQueue.flush()).toEqual([
      expect.objectContaining({ type: CommandType.Move, units: [], wx: 220, wy: 180 }),
    ]);
  });

  it('[C01] applies control-group recall before a later Stop snapshots actors', () => {
    const world = createWorld();
    const marine = addEntity(world);
    addUnitComponents(world, marine);
    hpCurrent[marine] = 100;
    faction[marine] = Faction.Terran;
    selected[marine] = 1;
    const key = (code: string, sequence: number, ctrl = false): OrderedInputEvent => ({
      kind: 'key', code, time: sequence, sequence, source: 'keyboard', repeat: false,
      shift: false, ctrl, alt: false,
    });
    const { processor, simulationQueue } = createOrderedInputHarness(world, [
      key('Digit1', 1, true),
      { kind: 'pointer', type: 'leftdown', x: 300, y: 300, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 300, y: 300, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      key('Digit1', 4),
      key('KeyS', 5),
    ]);

    processor.processFrame();

    expect(selected[marine]).toBe(1);
    expect(simulationQueue.flush()).toEqual([
      { type: CommandType.Stop, units: [marine] },
    ]);
  });

  it('[C01] applies a newly selected actor before a later ability key and target click', () => {
    const world = createWorld();
    const battlecruiser = addEntity(world);
    addUnitComponents(world, battlecruiser);
    faction[battlecruiser] = Faction.Terran;
    selected[battlecruiser] = 0;
    unitType[battlecruiser] = UnitType.Battlecruiser;
    posX[battlecruiser] = 40;
    posY[battlecruiser] = 50;
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 40, y: 50, time: 1, sequence: 1, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 40, y: 50, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'key', code: 'KeyY', time: 3, sequence: 3, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftdown', x: 200, y: 200, time: 4, sequence: 4, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 200, y: 200, time: 5, sequence: 5, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = createOrderedInputHarness(world, events);

    processor.processFrame();

    expect(simulationQueue.flush()).toEqual([
      expect.objectContaining({ type: CommandType.Yamato, units: [battlecruiser], wx: 200, wy: 200 }),
    ]);
  });

  it('[C01] completes the original drag gesture at its captured outside-canvas release point', () => {
    const world = createWorld();
    const marine = addEntity(world);
    addUnitComponents(world, marine);
    faction[marine] = Faction.Terran;
    selected[marine] = 0;
    posX[marine] = 40;
    posY[marine] = 50;
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 10, y: 10, time: 1, sequence: 1, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 80, y: 90, time: 2, sequence: 2, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'rightdown', x: 120, y: 120, time: 3, sequence: 3, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = createOrderedInputHarness(world, events);

    processor.processFrame();

    expect(selected[marine]).toBe(1);
    expect(simulationQueue.flush()).toEqual([
      expect.objectContaining({ type: CommandType.Move, units: [marine] }),
    ]);
  });

  it('[C01] processes non-repeat keys in browser event order', () => {
    const events: OrderedInputEvent[] = [
      { kind: 'key', code: 'KeyS', time: 1, sequence: 1, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'key', code: 'KeyS', time: 2, sequence: 2, source: 'keyboard', repeat: true, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = createOrderedInputHarness(createWorld(), events);

    processor.processFrame();

    expect(simulationQueue.flush()).toEqual([
      { type: CommandType.Stop, units: [] },
    ]);
  });

  it('[C01] consumes a UI-owned event by sequence without stealing another same-type event', () => {
    const input = Object.create(InputManager.prototype) as InputManager;
    const internals = input as unknown as { pendingMouseEvents: OrderedInputEvent[] };
    internals.pendingMouseEvents = [
      { kind: 'pointer', type: 'leftup', x: 1, y: 1, time: 1, sequence: 10, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 2, y: 2, time: 2, sequence: 11, pointerId: 'mouse:2', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false },
    ];

    input.consumeEvent(10);

    expect(input.rawEvents.map((event) => event.sequence)).toEqual([11]);
  });

  it('[C01] clears held keys and cancels active pointers when focus is lost', () => {
    const input = Object.create(InputManager.prototype) as InputManager;
    const state: InputState = {
      mouse: { x: 0, y: 0, leftDown: true, rightDown: false, leftJustPressed: false, rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false, fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: true },
      keys: new Set(['ShiftLeft']), keysJustPressed: new Set(['ShiftLeft']), shiftHeld: true, ctrlHeld: false, altHeld: false,
    };
    const internals = input as unknown as {
      state: InputState; pendingMouseEvents: OrderedInputEvent[]; activePointers: Map<string, 'mouse' | 'touch'>;
      rawX: number; rawY: number; nextInputSequence: number;
      lastClickTime: number; rawKeysDown: Set<string>; rawKeysJustPressed: Set<string>; rawLeftDown: boolean; rawRightDown: boolean;
      prevLeftDown: boolean; prevRightDown: boolean; touchStarted2Fingers: boolean;
    };
    internals.state = state;
    internals.pendingMouseEvents = [];
    internals.activePointers = new Map([['mouse:4', 'mouse'], ['touch:9', 'touch']]);
    internals.rawX = 0;
    internals.rawY = 0;
    internals.nextInputSequence = 1;
    internals.lastClickTime = 10;
    internals.rawKeysDown = new Set(['ShiftLeft']);
    internals.rawKeysJustPressed = new Set(['ShiftLeft']);
    internals.rawLeftDown = true;
    internals.rawRightDown = false;
    internals.prevLeftDown = true;
    internals.prevRightDown = false;
    internals.touchStarted2Fingers = false;

    input.clearTransientState();

    expect(state.keys.size).toBe(0);
    expect(state.shiftHeld).toBe(false);
    expect(input.rawEvents.filter((event) => event.kind === 'pointer').map((event) => event.pointerId)).toEqual(['mouse:4', 'touch:9']);
    expect(input.rawEvents.every((event) => event.kind === 'pointer' && event.type === 'cancel')).toBe(true);
  });

  it('[C01] preserves all 100 interleaved key and pointer inputs exactly once', () => {
    const world = createWorld();
    const marine = addEntity(world);
    addUnitComponents(world, marine);
    faction[marine] = Faction.Terran;
    selected[marine] = 1;
    const events: OrderedInputEvent[] = [];
    for (let i = 0; i < 50; i++) {
      const sequence = i * 2 + 1;
      events.push({ kind: 'key', code: 'KeyS', time: sequence, sequence, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false });
      events.push({ kind: 'pointer', type: 'rightdown', x: i, y: 20, time: sequence + 1, sequence: sequence + 1, pointerId: 'mouse:1', source: 'mouse', repeat: false, shift: false, ctrl: false, alt: false });
    }
    const { processor, simulationQueue } = createOrderedInputHarness(world, events);

    processor.processFrame();

    const commands = simulationQueue.flush();
    expect(commands).toHaveLength(100);
    expect(commands.filter((command) => command.type === CommandType.Stop)).toHaveLength(50);
    expect(commands.filter((command) => command.type === CommandType.Move)).toHaveLength(50);
    expect(commands.filter((command) => command.type === CommandType.Move).every((command) => command.units?.[0] === marine)).toBe(true);
  });

  it('[E02] pause and hidden-tab gaps do not accumulate simulated elapsed time', () => {
    const clock = new SimulationClock();
    let simulatedSteps = 0;
    clock.advance(0.01, 1);

    const suspended = clock.advance(30, 2, true);
    for (let i = 0; i < suspended.ticks; i++) simulatedSteps++;
    expect(suspended.ticks).toBe(0);
    expect(simulatedSteps).toBe(0);

    const resumed = clock.advance(1 / 60, 1);
    for (let i = 0; i < resumed.ticks; i++) simulatedSteps++;
    expect(resumed.ticks).toBe(1);
    expect(simulatedSteps * SIM_DT).toBeCloseTo(SIM_DT, 8);
    expect(clock.droppedTicks).toBe(0);
  });

  it('[E02] speed changes wall-clock scheduling without changing simulated dt', () => {
    const slowClock = new SimulationClock();
    const fastClock = new SimulationClock();
    const slowSteps = Array.from({ length: 60 }, () => slowClock.advance(1 / 60, 0.5).ticks).reduce((a, b) => a + b, 0);
    const fastSteps = Array.from({ length: 60 }, () => fastClock.advance(1 / 60, 2).ticks).reduce((a, b) => a + b, 0);

    expect(slowSteps).toBe(30);
    expect(fastSteps).toBe(120);
    expect(slowSteps * SIM_DT).toBeCloseTo(0.5, 8);
    expect(fastSteps * SIM_DT).toBeCloseTo(2, 8);
    expect(SIM_DT).toBe(1 / 60);
  });
  it.todo('[E05/N02] attack-move resumes its semantic order after target loss');
  it.todo('[G03] rejected production leaves minerals, gas, and supply unchanged');
  it.todo('[Z01] queued Zerg production consumes one larva and creates one egg per item');
  it.todo('[E06] replacement order interrupts a moving builder without stale completion');
});
