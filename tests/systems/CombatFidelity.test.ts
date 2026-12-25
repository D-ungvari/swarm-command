import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import * as C from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { unitOrders } from '../../src/simulation/Orders';
import { at, Bench } from '../bench';

let bench: Bench;
beforeEach(() => { bench = new Bench(); bench.resources[Faction.Terran].upgrades.fill(1); bench.resources[Faction.Zerg].upgrades.fill(1); });
afterEach(() => bench.dispose());

const col = (eid: number): number => C.posX[eid] / TILE_SIZE - 0.5;
/** Somebody who neither runs nor shoots. */
function dummy(type: UnitType, x: number, y: number, side: Faction, hp = 1000): number {
  const eid = bench.unit(type, x, y, side);
  C.atkDamage[eid] = C.moveSpeed[eid] = 0;
  C.hpCurrent[eid] = C.hpMax[eid] = hp;
  return eid;
}

describe('Siege Mode as an order', () => {
  it('takes the place of a move: the tank opens fire, and does not drive on after Tank Mode', () => {
    const tank = bench.unit(UnitType.SiegeTank, 10, 30);
    bench.run(1, { type: CommandType.Move, units: [tank], wx: at(50), wy: at(30) });
    bench.run(4, { type: CommandType.SiegeToggle, units: [tank], data: 1 });
    expect(C.commandMode[tank]).toBe(CommandMode.Idle);
    const roach = dummy(UnitType.Roach, Math.round(col(tank)) + 8, 30, Faction.Zerg);
    bench.run(5);
    expect(C.hpCurrent[roach]).toBeLessThan(1000);
    C.hpCurrent[roach] = 0;
    const stood = col(tank);
    bench.run(6, { type: CommandType.SiegeToggle, units: [tank], data: 2 });
    expect(col(tank)).toBeCloseTo(stood, 0);
    expect(unitOrders(bench.world).count(tank)).toBe(0);
  });
});
