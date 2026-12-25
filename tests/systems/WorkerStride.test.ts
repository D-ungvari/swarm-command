import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { moveSpeed, posX, posY, workerState } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { at, Bench } from '../bench';

describe('a worker on a mining trip', () => {
  let bench: Bench;
  afterEach(() => bench.dispose());

  /** Top speed on the way out, in tiles a second, and the seconds a round trip takes, with the field `tiles` away. */
  const trip = (tiles: number): { top: number; first: number; seconds: number; full: number } => {
    bench = new Bench(Faction.Terran);
    bench.structure(BuildingType.CommandCenter, 22, 20);
    bench.mineral(22 - tiles, 20);
    const scv = bench.unit(UnitType.SCV, 19, 20);
    bench.run(0.05, { type: CommandType.Move, units: [scv], wx: at(22 - tiles), wy: at(20) });
    let state = workerState[scv], x = posX[scv], y = posY[scv], top = 0, first = -1, legs = 0;
    const delivered: number[] = [];
    for (let i = 0; i < 2400; i++) {
      bench.run(1 / 60);
      const speed = Math.hypot(posX[scv] - x, posY[scv] - y) * 60 / TILE_SIZE;
      x = posX[scv]; y = posY[scv];
      if (state === 3 && workerState[scv] === 1) { delivered.push(i / 60); legs++; }
      state = workerState[scv];
      // The second trip out, from the hall to the field
      if (legs === 1 && state === 1) {
        if (first < 0 && speed > 0) first = speed;
        top = Math.max(top, speed);
      }
    }
    const seconds = (delivered.at(-1)! - delivered[0]) / (delivered.length - 1);
    return { top, first, seconds, full: moveSpeed[scv] / TILE_SIZE };
  };

  it('starts slowly, reaches full speed on a long way and takes as long as before', () => {
    const near = trip(9);
    expect(near.first).toBeLessThan(1);
    expect(near.seconds).toBeGreaterThan(6.2);
    expect(near.seconds).toBeLessThan(6.8);
    bench.dispose();
    const far = trip(19);
    expect(far.first).toBeLessThan(1);
    expect(far.top).toBeGreaterThan(far.full * 0.95);
    expect(far.seconds).toBeGreaterThan(11.2);
    expect(far.seconds).toBeLessThan(11.8);
  });
});
