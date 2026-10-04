import { describe, expect, it } from 'vitest';
import { addEntity, createWorld } from '../../src/ecs/world';
import { addUnitComponents, selected, faction } from '../../src/ecs/components';
import { classifyKnownFailure, createInputFrameFixture } from '../fixtures/revival';
import { CommandType } from '../../src/input/CommandQueue';
import { Faction } from '../../src/constants';
import { SIM_DT, SimulationClock } from '../../src/simulation/SimulationClock';

describe('revival integration: ordered player input', () => {
  it('[C01] reproduces same-frame select/order snapshot loss (EXPECTED_FAILURE)', () => {
    const world = createWorld();
    const marine = addEntity(world);
    addUnitComponents(world, marine);
    faction[marine] = Faction.Terran;
    selected[marine] = 0;

    const frame = createInputFrameFixture(world);
    frame.pushMouseEvent({ type: 'leftdown', x: 40, y: 50, time: 1 });
    frame.pushMouseEvent({ type: 'leftup', x: 40, y: 50, time: 2 });
    frame.pushMouseEvent({ type: 'rightdown', x: 220, y: 180, time: 3 });

    const commands = frame.stepFrame();
    expect(commands.selection).toEqual([
      expect.objectContaining({ type: CommandType.Select, sx: 40, sy: 50 }),
    ]);
    // Known defect: selection is only applied later by Game, after the order captured actors.
    const order = commands.simulation[0];
    const reproduction = classifyKnownFailure({
      id: 'control.same-frame-select-order', owner: 'C01',
      defect: 'selection is applied after the order snapshots its actor list',
      observed: { type: order.type, units: order.units, wx: order.wx, wy: order.wy },
      knownBad: { type: CommandType.Move, units: [], wx: 220, wy: 180 },
      desired: { type: CommandType.Move, units: [marine], wx: 220, wy: 180 },
    });
    expect(reproduction.status).toBe('EXPECTED_FAILURE');
  });

  it.todo('[C01] same-frame select then order snapshots the newly selected friendly actors');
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

describe('revival expected-failure gate', () => {
  const testCase = {
    id: 'control.same-frame-select-order', owner: 'C01', defect: 'selection is delayed until after order admission',
    knownBad: { selected: [] }, desired: { selected: [7] },
  };

  it('records a precise known failure without awarding certification credit', () => {
    expect(classifyKnownFailure({ ...testCase, observed: { selected: [] } })).toMatchObject({
      status: 'EXPECTED_FAILURE', observed: 'known defect reproduced; no certification credit',
    });
  });

  it('rejects an unexpected pass and an unrelated failure', () => {
    expect(() => classifyKnownFailure({ ...testCase, observed: { selected: [7] } })).toThrow('unexpected pass');
    expect(() => classifyKnownFailure({ ...testCase, observed: { selected: [8] } })).toThrow('unrelated failure');
  });

});
