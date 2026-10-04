import { describe, expect, it, vi } from 'vitest';
import { createWorld } from '../../src/ecs/world';
import { Faction } from '../../src/constants';
import { InputProcessor } from '../../src/input/InputProcessor';
import { GameCommandQueue, CommandType } from '../../src/input/CommandQueue';
import { InputManager, type InputState } from '../../src/input/InputManager';
import { MAX_CATCHUP_TICKS, SIM_DT, SimulationClock } from '../../src/simulation/SimulationClock';
import { TouchCommandBar } from '../../src/rendering/TouchCommandBar';
import { Game } from '../../src/Game';

class FakeElement {
  style = { cssText: '', display: '' };
  children: FakeElement[] = [];
  listeners = new Map<string, (event: Event) => void>();
  title = '';
  innerHTML = '';

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    this.listeners.set(type, listener as (event: Event) => void);
  }

  click(): void {
    this.listeners.get('click')?.({} as Event);
  }
}

describe('fixed simulation clock', () => {
  it.each([
    [0.5, 5],
    [1, 10],
    [1.5, 15],
    [2, 20],
  ])('maps ten wall seconds to %s speed times %s simulated seconds', (speed, expectedSeconds) => {
    const clock = new SimulationClock();
    let ticks = 0;
    for (let frame = 0; frame < 600; frame++) ticks += clock.advance(1 / 60, speed).ticks;

    expect(ticks * SIM_DT).toBeCloseTo(expectedSeconds, 8);
    expect(clock.droppedTicks).toBe(0);
  });

  it('caps catch-up work at six fixed ticks and diagnoses discarded whole ticks', () => {
    const clock = new SimulationClock();
    const result = clock.advance(1, 1);

    expect(result.ticks).toBe(MAX_CATCHUP_TICKS);
    expect(result.droppedTicks).toBe(54);
    expect(result.droppedSeconds).toBeCloseTo(54 / 60, 8);
    expect(clock.droppedTicks).toBe(54);
  });

  it('clears elapsed time through a long pause and resumes without a burst', () => {
    const clock = new SimulationClock();
    clock.advance(0.01, 1);
    expect(clock.advance(30, 1, true).ticks).toBe(0);
    expect(clock.advance(1 / 60, 1).ticks).toBe(1);
    expect(clock.droppedTicks).toBe(0);
  });

  it('advances every step by the same immutable simulation dt', () => {
    const clock = new SimulationClock();
    const advances = [clock.advance(0.05, 1), clock.advance(0.05, 1)];

    expect(advances.map((advance) => advance.ticks)).toEqual([3, 3]);
    expect(SIM_DT).toBe(1 / 60);
  });

  it('rejects new world orders while paused but preserves admitted orders and inspection input', () => {
    const selectionQueue = new GameCommandQueue();
    const simulationQueue = new GameCommandQueue();
    simulationQueue.push({ type: CommandType.Stop, units: [7] });
    const input = {
      state: {
        mouse: {
          x: 0, y: 0, leftDown: false, rightDown: false, leftJustPressed: false,
          rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false,
          fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false,
        },
        keys: new Set<string>(),
        keysJustPressed: new Set(['Delete', 'Digit1']),
        shiftHeld: false, ctrlHeld: false, altHeld: false,
      },
      rawMouseEvents: [],
      clearPendingEvents() {},
    } as unknown as InputManager;
    const viewport = { toWorld: (x: number, y: number) => ({ x, y }) } as never;
    const processor = new InputProcessor(input, selectionQueue, simulationQueue, viewport, createWorld(), Faction.Terran);
    processor.setSimulationCommandsEnabled(false);
    processor.processFrame();

    expect(simulationQueue.flush()).toEqual([{ type: CommandType.Stop, units: [7] }]);
    expect(selectionQueue.length).toBe(1);
  });

  it('clears stale mouse and double-click gestures on pause/background reset', () => {
    const input = Object.create(InputManager.prototype) as InputManager;
    input.state = {
      mouse: {
        x: 0, y: 0, leftDown: false, rightDown: false, leftJustPressed: false,
        rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false,
        fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false,
      },
      keys: new Set(), keysJustPressed: new Set(),
      shiftHeld: false, ctrlHeld: false, altHeld: false,
    } satisfies InputState;
    const internals = input as unknown as {
      pendingMouseEvents: unknown[]; lastClickTime: number; rawKeysDown: Set<string>;
      rawKeysJustPressed: Set<string>; rawLeftDown: boolean; rawRightDown: boolean;
      prevLeftDown: boolean; prevRightDown: boolean; touchStarted2Fingers: boolean;
    };
    internals.pendingMouseEvents = [{ type: 'leftdown', isDouble: true }];
    internals.lastClickTime = 1234;
    internals.rawKeysDown = new Set(['Escape']);
    internals.rawKeysJustPressed = new Set(['Escape']);
    internals.rawLeftDown = true;
    internals.rawRightDown = true;
    internals.prevLeftDown = true;
    internals.prevRightDown = true;
    internals.touchStarted2Fingers = true;

    input.clearTransientState();

    expect(internals.pendingMouseEvents).toEqual([]);
    expect(internals.lastClickTime).toBe(Number.NEGATIVE_INFINITY);
  });

  it('clears a pending double-click and control-group double-tap when input resets', () => {
    const input = {
      state: {
        mouse: {
          x: 0, y: 0, leftDown: false, rightDown: false, leftJustPressed: false,
          rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false,
          fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false,
        },
        keys: new Set<string>(), keysJustPressed: new Set<string>(),
        shiftHeld: false, ctrlHeld: false, altHeld: false,
      },
      rawMouseEvents: [], clearPendingEvents() {},
    } as unknown as InputManager;
    const processor = new InputProcessor(input, new GameCommandQueue(), new GameCommandQueue(),
      { toWorld: (x: number, y: number) => ({ x, y }) } as never, createWorld(), Faction.Terran);
    const internals = processor as unknown as {
      pendingDoubleClick: boolean; lastRecalledGroup: number; lastRecalledTime: number;
    };
    internals.pendingDoubleClick = true;
    internals.lastRecalledGroup = 4;
    internals.lastRecalledTime = 1234;

    processor.resetTransientInput();

    expect(internals.pendingDoubleClick).toBe(false);
    expect(internals.lastRecalledGroup).toBe(-1);
    expect(internals.lastRecalledTime).toBe(0);
  });

  it('rejects touch commands during a countdown and does not replay them after resume', () => {
    const selectionQueue = new GameCommandQueue();
    const simulationQueue = new GameCommandQueue();
    const input = {
      state: {
        mouse: {
          x: 0, y: 0, leftDown: false, rightDown: false, leftJustPressed: false,
          rightJustPressed: false, leftJustReleased: false, leftDoubleClick: false,
          fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false,
        },
        keys: new Set<string>(), keysJustPressed: new Set<string>(),
        shiftHeld: false, ctrlHeld: false, altHeld: false,
      },
      rawMouseEvents: [], clearPendingEvents() {},
    } as unknown as InputManager;
    const processor = new InputProcessor(input, selectionQueue, simulationQueue, { toWorld: () => ({ x: 0, y: 0 }) } as never,
      createWorld(), Faction.Terran);
    const container = new FakeElement();
    vi.stubGlobal('document', { createElement: () => new FakeElement() });
    try {
      const touchBar = new TouchCommandBar(container as unknown as HTMLElement, processor, () => [7]);
      // Exercise the production transition that starts a scenario countdown after bar construction.
      const game = Object.create(Game.prototype) as Game;
      const gameInternals = game as unknown as {
        paused: boolean;
        scenarioCountdown: number;
        backgroundSuspended: boolean;
        inputProcessor: InputProcessor;
        touchCommandBar: TouchCommandBar;
        beginScenarioCountdown(durationSeconds: number): void;
        setSimulationCommandsEnabled(enabled: boolean): void;
      };
      Object.assign(gameInternals, {
        paused: false,
        scenarioCountdown: 0,
        backgroundSuspended: false,
        inputProcessor: processor,
        touchCommandBar: touchBar,
      });
      gameInternals.beginScenarioCountdown(5);

      const row = container.children[0].children[0];
      row.children[1].click(); // Countdown-time Stop must not enter the simulation queue.
      row.children[0].click(); // Countdown-time Attack must not arm a delayed world order.

      expect(simulationQueue.length).toBe(0);
      expect(processor.isAttackMovePending).toBe(false);

      gameInternals.paused = false;
      gameInternals.scenarioCountdown = 0;
      gameInternals.setSimulationCommandsEnabled(true);
      expect(simulationQueue.length).toBe(0);
      expect(processor.isAttackMovePending).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
