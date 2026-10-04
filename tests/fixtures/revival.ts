import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { InputProcessor } from '../../src/input/InputProcessor';
import { GameCommandQueue, type GameCommand } from '../../src/input/CommandQueue';
import type { InputManager, InputState } from '../../src/input/InputManager';
import type { World } from '../../src/ecs/world';

export type SyntheticMouseEvent = {
  type: 'leftdown' | 'leftup' | 'rightdown';
  x: number;
  y: number;
  time: number;
  isDouble?: boolean;
  fromTouch?: boolean;
};

/**
 * Drives the real InputProcessor through a deterministic frame boundary. InputManager's
 * browser event listeners are replaced only at the DOM edge; command generation and
 * selection snapshots still use the production adapter.
 */
export function createInputFrameFixture(world: World) {
  const mouseEvents: SyntheticMouseEvent[] = [];
  const state: InputState = {
    mouse: {
      x: 0, y: 0, leftDown: false, rightDown: false,
      leftJustPressed: false, rightJustPressed: false,
      leftJustReleased: false, leftDoubleClick: false,
      fromTouch: false, dragStartX: 0, dragStartY: 0, isDragging: false,
    },
    keys: new Set(), keysJustPressed: new Set(),
    shiftHeld: false, ctrlHeld: false, altHeld: false,
  };
  const input = {
    state,
    get rawMouseEvents() { return mouseEvents; },
    clearPendingEvents() { mouseEvents.length = 0; },
  } as unknown as InputManager;
  const selectionQueue = new GameCommandQueue();
  const simulationQueue = new GameCommandQueue();
  const processor = new InputProcessor(
    input,
    selectionQueue,
    simulationQueue,
    { toWorld: (x: number, y: number) => ({ x, y }) } as never,
    world,
  );

  return {
    mouseEvents,
    selectionQueue,
    simulationQueue,
    pushMouseEvent(event: SyntheticMouseEvent) { mouseEvents.push(event); },
    stepFrame(): { selection: GameCommand[]; simulation: GameCommand[] } {
      processor.processFrame();
      return { selection: selectionQueue.flush(), simulation: simulationQueue.flush() };
    },
  };
}

export interface LedgerCase {
  id: string;
  owner: string;
  defect: string;
  status: 'EXPECTED_FAILURE' | 'PENDING_REPRODUCTION' | 'PASSING_REGRESSION';
  test: string | null;
  observed?: string;
}

/**
 * Fail closed on unexpected passes and unrelated outcomes. An expected failure is
 * a reproduction only; callers must never treat its returned record as certification.
 */
export function classifyKnownFailure<T>(caseInfo: {
  id: string;
  owner: string;
  defect: string;
  observed: T;
  knownBad: T;
  desired: T;
}): LedgerCase {
  const ledger = JSON.parse(readFileSync(resolve('reference/implementation-ledger.json'), 'utf8')) as {
    requirements: Array<{ id: string; owner: string; tests: string; test: string }>;
  };
  const graph = JSON.parse(readFileSync(resolve('.sdlc/plans/swarm-command-revival.graph.json'), 'utf8')) as {
    tasks: Array<{ id: string; status: string }>;
  };
  const registration = ledger.requirements.find((requirement) => requirement.id === caseInfo.id);
  if (!registration || registration.owner !== caseInfo.owner || registration.tests !== 'EXPECTED_FAILURE') {
    throw new Error(`[${caseInfo.id}] is not registered as an expected failure for ${caseInfo.owner}`);
  }
  if (!registration.test.startsWith('tests/')) throw new Error(`[${caseInfo.id}] has no executable test reference`);
  const owner = graph.tasks.find((task) => task.id === caseInfo.owner);
  if (!owner || !['PENDING', 'BLOCKED', 'IN_PROGRESS'].includes(owner.status)) {
    throw new Error(`[${caseInfo.id}] owner ${caseInfo.owner} is missing or complete; convert it to an ordinary assertion`);
  }

  const actual = JSON.stringify(caseInfo.observed);
  const knownBad = JSON.stringify(caseInfo.knownBad);
  const desired = JSON.stringify(caseInfo.desired);
  if (actual === desired) throw new Error(`[${caseInfo.id}] unexpected pass before owner ${caseInfo.owner}: ${caseInfo.defect}`);
  if (actual !== knownBad) throw new Error(`[${caseInfo.id}] unrelated failure; expected ${knownBad}, observed ${actual}`);
  return { ...caseInfo, test: registration.test, status: 'EXPECTED_FAILURE', observed: 'known defect reproduced; no certification credit' };
}
