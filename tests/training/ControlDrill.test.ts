import { describe, expect, it } from 'vitest';
import { generateMap, isWalkable, tileToWorld } from '../../src/map/MapData';
import { SCENARIOS } from '../../src/scenarios/scenarios';
import { ControlDrill } from '../../src/training/ControlDrill';

const scenario = SCENARIOS.find(({ objective }) => objective.type === 'hotkeys')!;
const targets = { groups: scenario.setup.controlGroups!, views: scenario.setup.views! };

/** Answer every prompt correctly, `gap` seconds per key. */
function play(drill: ControlDrill, gap: number): void {
  let time = 10;
  drill.start(time);
  while (drill.prompt) {
    const { action, index } = drill.prompt.tasks[drill.progress];
    time += gap;
    if (action === 'centre') expect(drill.press('recall', index, time)).toBe('ignored');
    expect(drill.press(action, index, time)).toBe('right');
  }
}

describe('hotkey drill', () => {
  it('scores a fast, clean run in full and a slow one lower', () => {
    const fast = new ControlDrill(targets);
    play(fast, 0.6);
    expect(fast.finished).toBe(true);
    expect(fast.average).toBeCloseTo(0.6);
    expect(fast.score).toBe(100);
    const slow = new ControlDrill(targets);
    play(slow, 2);
    expect(slow.score).toBeGreaterThan(20);
    expect(slow.score).toBeLessThan(60);
  });

  it('counts wrong keys, but forgives a double tap on the group just asked for', () => {
    const drill = new ControlDrill(targets);
    drill.start(0);
    const wanted = drill.prompt!.tasks[0].index;
    expect(drill.press('recall', wanted % 4 + 1, 0.4)).toBe('wrong');
    expect(drill.press('recall', wanted, 0.8)).toBe('right');
    expect(drill.press('centre', wanted, 0.9)).toBe('ignored');
    expect(drill.misses).toBe(1);
    expect(drill.index).toBe(1);
  });

  it('asks for groups, views, double taps and pairs', () => {
    const { prompts } = new ControlDrill(targets, (() => { let n = 0; return () => (n = (n + 0.37) % 1); })());
    const kinds = new Set(prompts.map(({ tasks }) => tasks.map(({ action }) => action).join('+')));
    expect([...kinds].sort()).toEqual(['centre', 'recall', 'view', 'view+recall']);
  });

  it('stands every squad on open ground', () => {
    const map = generateMap(scenario.setup.mapType);
    for (const { col, row } of scenario.setup.playerUnits) {
      const at = tileToWorld(col, row);
      expect(isWalkable(map, at.x, at.y), `${col},${row}`).toBe(true);
    }
  });
});
