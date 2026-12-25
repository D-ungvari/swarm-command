import { describe, expect, it } from 'vitest';
import { Faction } from '../../src/constants';
import { BUILD_ORDERS } from '../../src/training/buildOrders';
import { ON_TIME_MARGIN } from '../../src/training/MacroTracker';
import { BuildPlayer } from '../buildPlayer';

describe('build orders of the coach', () => {
  it('are at least three for each race, with names of their own', () => {
    for (const side of [Faction.Terran, Faction.Zerg]) expect(BUILD_ORDERS.filter((order) => order.faction === side).length).toBeGreaterThanOrEqual(3);
    expect(new Set(BUILD_ORDERS.map((order) => order.id)).size).toBe(BUILD_ORDERS.length);
    expect(new Set(BUILD_ORDERS.map((order) => order.name)).size).toBe(BUILD_ORDERS.length);
  });

  // A few seconds more for the later steps, where small things add up
  for (const order of BUILD_ORDERS) {
    it(`"${order.name}" can be played on time by our rules`, () => {
      const player = new BuildPlayer(order, 0, order.id === 'gas-pool-lings' ? { gasStopsAt: 100 } : {});
      player.play(order.steps[order.steps.length - 1].time + 30);
      const late = order.steps.map(({ label, time }, i) => ({ label, late: Math.round((player.tracker.done[i] ?? Infinity) - time), limit: time < 150 ? ON_TIME_MARGIN : ON_TIME_MARGIN * 2 }));
      player.dispose();
      expect(late.filter((step) => step.late > step.limit)).toEqual([]);
    }, 120_000);
  }
});
