import { afterEach, describe, expect, it } from 'vitest';
import { GameCommandQueue } from '../../src/input/CommandQueue';
import { Keymap } from '../../src/input/Keymap';
import { parseProfile } from '../../src/input/Sc2Hotkeys';
import { InputProcessor } from '../../src/input/InputProcessor';
import { InteractionModeController, isDoubleClick } from '../../src/input/InteractionMode';
import { InputManager, type InputState } from '../../src/input/InputManager';
import type { OrderedInputEvent } from '../../src/input/InputEvents';
import { createWorld, type World } from '../../src/ecs/world';
import { selected } from '../../src/ecs/components';
import { BuildingType, Faction, UnitType } from '../../src/constants';
import { selectionSystem } from '../../src/systems/SelectionSystem';
import { getSelectionController } from '../../src/input/SelectionController';
import { cleanupEntities, spawnUnit, spawnWorker } from '../helpers';

const viewport = {
  toWorld: (x: number, y: number) => ({ x, y }),
  toScreen: (x: number, y: number) => ({ x, y }),
  screenWidth: 1280,
  screenHeight: 720,
} as never;

const state: InputState = {
  mouse: {
    x: 0, y: 0, leftDown: false, rightDown: false,
    leftJustPressed: false, rightJustPressed: false, leftJustReleased: false,
    leftDoubleClick: false, fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false,
  },
  keys: new Set(), keysJustPressed: new Set(), shiftHeld: false, ctrlHeld: false, altHeld: false,
};

describe('C03 interaction modes and targeting', () => {
  const worlds: World[] = [];

  afterEach(() => {
    for (const world of worlds.splice(0)) cleanupEntities(
      Array.from({ length: world.nextEid - 1 }, (_, index) => index + 1),
    );
  });

  function makeProcessor(
    events: OrderedInputEvent[],
    options: {
      mode?: InteractionModeController;
      handleKey?: (code: string) => void;
    } = {},
  ) {
    const world = createWorld();
    worlds.push(world);
    const controller = getSelectionController(world);
    const selectionQueue = new GameCommandQueue();
    const simulationQueue = new GameCommandQueue();
    const input = {
      state: { ...state, mouse: { ...state.mouse }, keys: new Set<string>(), keysJustPressed: new Set<string>() },
      get rawEvents() { return events; },
      clearPendingEvents() { events.length = 0; },
    } as unknown as InputManager;
    const mode = options.mode ?? new InteractionModeController();
    const processor = new InputProcessor(
      input,
      selectionQueue,
      simulationQueue,
      viewport,
      world,
      Faction.Terran,
      () => selectionSystem(world, selectionQueue.flush(), viewport, Faction.Terran, 0, undefined, controller),
      (event) => options.handleKey?.(event.code),
      undefined,
      () => controller.getCommandableEntityIds(Faction.Terran),
      mode,
    );
    return { world, controller, processor, selectionQueue, simulationQueue, mode };
  }

  it('places an order with a key bound to the left button, once per press or repeat', () => {
    const events: OrderedInputEvent[] = [];
    const { world, controller, processor, simulationQueue, mode } = makeProcessor(events);
    processor.keymap = new Keymap('imported', parseProfile('Mine', '[Hotkeys]\nTargetChoose=LeftMouseButton,T\nControlGroupAssign1=Alt+Q\nControlGroupRecall1=Q\n[Commands]\nAttack=T\nMove=Shift+W'));
    const marine = spawnUnit(world, { unitTypeId: UnitType.Marine, factionId: Faction.Terran, x: 100, y: 100 });
    controller.replaceSelection([marine]);
    let sequence = 0;
    const key = (code: string, mods: { shift?: boolean; alt?: boolean; repeat?: boolean } = {}): void => {
      sequence++;
      events.push({ kind: 'key', code, time: sequence, sequence, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false, ...mods });
      processor.processFrame();
    };
    key('KeyT');
    expect(mode.current).toEqual({ kind: 'command-targeting', command: 'attackMove' });
    expect(simulationQueue.flush()).toEqual([]);
    key('KeyT', { repeat: true });
    expect(simulationQueue.flush()).toHaveLength(1);
    expect(mode.current.kind).toBe('normal');
    // Held on, the key arms and fires again
    key('KeyT', { repeat: true });
    key('KeyT', { repeat: true });
    expect(simulationQueue.flush()).toHaveLength(1);
    // Shift is part of this hotkey
    key('KeyW', { shift: true });
    expect(mode.current).toEqual({ kind: 'command-targeting', command: 'move' });
    key('Escape');
    key('KeyQ', { alt: true });
    controller.clearSelection();
    key('KeyQ');
    expect(controller.getSelectedEntityIds()).toEqual([marine]);
  });

  it('routes a right-click during command targeting to cancellation only', () => {
    const mode = new InteractionModeController();
    mode.setTargeting('attackMove', true);
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'rightdown', x: 400, y: 300, time: 1, sequence: 1, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = makeProcessor(events, { mode });

    processor.processFrame();

    expect(mode.current).toEqual({ kind: 'normal' });
    expect(simulationQueue.flush()).toEqual([]);
  });

  it('discards a held world press when a key enters command targeting', () => {
    const mode = new InteractionModeController();
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 400, y: 300, time: 1, sequence: 1, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'key', code: 'KeyA', time: 2, sequence: 2, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 400, y: 300, time: 3, sequence: 3, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = makeProcessor(events, {
      mode,
      handleKey: () => mode.setTargeting('attackMove', true),
    });

    processor.processFrame();

    expect(mode.current).toEqual({ kind: 'command-targeting', command: 'attackMove' });
    expect(simulationQueue.flush()).toEqual([]);
  });

  it('does not use a press begun outside build placement to place after a mode transition', () => {
    const mode = new InteractionModeController();
    const pointer = (type: 'leftdown' | 'leftup', sequence: number): OrderedInputEvent => ({
      kind: 'pointer', type, x: 300, y: 220, time: sequence, sequence,
      source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false,
    });
    const events: OrderedInputEvent[] = [
      pointer('leftdown', 1),
      { kind: 'key', code: 'KeyB', time: 2, sequence: 2, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'key', code: 'KeyS', time: 3, sequence: 3, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
      pointer('leftup', 4),
    ];
    const { world, controller, processor, simulationQueue } = makeProcessor(events, { mode });
    controller.replaceSelection([spawnWorker(world, { x: 100, y: 100 })]);

    processor.processFrame();

    expect(mode.current).toEqual({ kind: 'build-placement', buildingType: BuildingType.SupplyDepot });
    expect(simulationQueue.flush()).toEqual([]);
  });

  it('does not leak pointer commands through an active modal mode', () => {
    const mode = new InteractionModeController();
    mode.enterModal('settings');
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'rightdown', x: 400, y: 300, time: 1, sequence: 1, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { processor, simulationQueue } = makeProcessor(events, { mode });

    processor.processFrame();

    expect(simulationQueue.flush()).toEqual([]);
    expect(mode.current).toEqual({ kind: 'modal', modal: 'settings' });
  });

  it('does not turn a nearby click on another actor into a double-click selection', () => {
    const events: OrderedInputEvent[] = [
      { kind: 'pointer', type: 'leftdown', x: 100, y: 100, time: 1, sequence: 1, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 100, y: 100, time: 2, sequence: 2, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftdown', x: 106, y: 100, time: 3, sequence: 3, source: 'mouse', pointerId: 'mouse:1', isDouble: true, repeat: false, shift: false, ctrl: false, alt: false },
      { kind: 'pointer', type: 'leftup', x: 106, y: 100, time: 4, sequence: 4, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { world, processor } = makeProcessor(events);
    const marine = spawnUnit(world, { x: 100, y: 100, unitTypeId: UnitType.Marine, factionId: Faction.Terran });
    const marauderNear = spawnUnit(world, { x: 106, y: 100, unitTypeId: UnitType.Marauder, factionId: Faction.Terran });
    const marauderFar = spawnUnit(world, { x: 300, y: 100, unitTypeId: UnitType.Marauder, factionId: Faction.Terran });

    processor.processFrame();

    expect(selected[marine]).toBe(0);
    expect(selected[marauderNear]).toBe(1);
    expect(selected[marauderFar]).toBe(0);
  });

  it('recognizes double-click timing and six-pixel distance only for the same input source', () => {
    const first = { x: 20, y: 30, time: 100, source: 'mouse' as const };
    expect(isDoubleClick(first, { x: 26, y: 30, time: 399, source: 'mouse' })).toBe(true);
    expect(isDoubleClick(first, { x: 26, y: 30, time: 400, source: 'mouse' })).toBe(false);
    expect(isDoubleClick(first, { x: 27, y: 30, time: 200, source: 'mouse' })).toBe(false);
    expect(isDoubleClick(first, { x: 20, y: 30, time: 200, source: 'touch' })).toBe(false);
  });

  it('recalls a control group from the build menu and closes the menu', () => {
    const mode = new InteractionModeController();
    const events: OrderedInputEvent[] = [
      { kind: 'key', code: 'Digit1', time: 1, sequence: 1, source: 'keyboard', repeat: false, shift: false, ctrl: false, alt: false },
    ];
    const { world, controller, processor } = makeProcessor(events, { mode });
    const marine = spawnUnit(world, { unitTypeId: UnitType.Marine, factionId: Faction.Terran });
    const scv = spawnWorker(world);
    controller.replaceSelection([marine]);
    controller.assignControlGroup(1, Faction.Terran);
    controller.replaceSelection([scv]);
    mode.enterBuildMenu();

    processor.processFrame();

    expect(controller.getCommandableEntityIds(Faction.Terran)).toEqual([marine]);
    expect(mode.current).toEqual({ kind: 'normal' });
  });
});
