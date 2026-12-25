import { describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { commandMode, posX } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { at, Bench } from '../bench';

/** A unit of `type` sent through a pack of its own side that stands shooting. How far it gets in three seconds, in tiles. */
function through(type: UnitType, hold = false): number {
  const bench = new Bench(Faction.Zerg);
  bench.map.creepMap.fill(0);
  for (let row = 2; row < 62; row += 2) bench.structure(BuildingType.SupplyDepot, 26, row, Faction.Terran);
  const pack: number[] = [];
  for (let col = 20; col < 25; col++) for (let row = 24; row < 40; row++) pack.push(bench.unit(UnitType.Roach, col, row));
  bench.run(0.5, { type: CommandType.AttackMove, units: pack, wx: at(26), wy: at(32) });
  if (hold) for (const eid of pack) commandMode[eid] = CommandMode.HoldPosition;
  const big = bench.unit(type, 15, 32);
  bench.run(3, { type: CommandType.Move, units: [big], wx: at(25), wy: at(32) });
  const gone = (posX[big] - at(15)) / TILE_SIZE;
  bench.simulation.dispose();
  return gone;
}

describe('allied push priority', () => {
  it('takes an Ultralisk through its own fighting line', () => {
    const gone = through(UnitType.Ultralisk);
    expect(gone).toBeGreaterThan(7);
  });

  it('does not move units that hold position', () => {
    const gone = through(UnitType.Ultralisk, true);
    expect(gone).toBeLessThan(7);
  });
});
