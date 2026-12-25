import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, UnitType, UpgradeType } from '../../src/constants';
import {
  cargoCount, castAbility, commandMode, energy, faction, hpCurrent, loadedInto, mindHome, moveSpeed, posX, posY, targetEntity,
} from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { giveOrder } from '../../src/simulation/AiOrders';
import { unitOrders } from '../../src/simulation/Orders';
import { wrongTarget } from '../../src/systems/Aim';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

const Terran = Faction.Terran;
const Zerg = Faction.Zerg;
let bench: Bench;
let infestor: number;

beforeEach(() => {
  bench = new Bench(Zerg);
  bench.resources[Zerg].upgrades[UpgradeType.NeuralParasite] = 1;
  infestor = bench.unit(UnitType.Infestor, 20, 20);
  energy[infestor] = 200;
});
afterEach(() => bench.dispose());

const take = (prey: number, by = infestor): void => {
  bench.run(1, { type: CommandType.NeuralParasite, units: [by], targetEid: prey, wx: posX[prey], wy: at(20) });
  expect([faction[prey], mindHome[prey]]).toEqual([Zerg, Terran]);
};

// What the unit does for the other side, when it goes back and who pays for it is in MindControl.test.ts
describe('a unit under a Neural Parasite', () => {
  it('is let go of with Cancel on the card of the Infestor', () => {
    const tank = bench.unit(UnitType.SiegeTank, 26, 20, Terran);
    const hands = new Hands(bench, [infestor]);
    expect(hands.button('Cancel')).toBeUndefined();
    take(tank);
    hands.key('Escape');
    expect([faction[tank], castAbility[infestor]]).toEqual([Terran, 0]);
  });

  it('goes back after its time with no order, and nobody goes on shooting at a friend', () => {
    const marauder = bench.unit(UnitType.Marauder, 25, 20, Terran);
    const friend = bench.unit(UnitType.Marauder, 28, 20, Terran);
    take(marauder);
    bench.run(1);
    expect([targetEntity[friend], targetEntity[marauder]]).toEqual([marauder, friend]);
    hpCurrent[marauder] = hpCurrent[friend] = 5000;
    bench.run(0.1, { type: CommandType.Move, units: [marauder], wx: at(24), wy: at(24) }, { type: CommandType.Move, units: [marauder], wx: at(24), wy: at(40), shiftHeld: true });
    bench.run(0.1, { type: CommandType.Stop, units: [infestor] });
    expect([faction[marauder], mindHome[marauder], castAbility[infestor]]).toEqual([Terran, 0, 0]);
    expect([commandMode[marauder], unitOrders(bench.world).count(marauder), targetEntity[friend]]).toEqual([CommandMode.Idle, 0, -1]);
  });

  it('is spared by a spell of its own side that was on the way when it came back', () => {
    const scv = bench.unit(UnitType.SCV, 26, 20, Terran);
    const ghost = bench.unit(UnitType.Ghost, 32, 20, Terran);
    energy[ghost] = 200;
    take(scv);
    giveOrder(bench.world, { type: CommandType.Snipe, units: [ghost], targetEid: scv, wx: posX[scv], wy: posY[scv] });
    bench.run(0.5);
    expect(castAbility[ghost]).toBe(CommandType.Snipe);
    bench.run(0.1, { type: CommandType.Stop, units: [infestor] });
    bench.run(3);
    expect([castAbility[ghost], hpCurrent[scv]]).toEqual([0, 45]);
  });

  it('is no faster on creep, and boards nothing', () => {
    const marine = bench.unit(UnitType.Marine, 26, 20, Terran);
    const overlord = bench.unit(UnitType.OverlordTransport, 26, 21);
    bench.map.creepMap.fill(1);
    take(marine);
    const from = posX[marine];
    bench.run(1, { type: CommandType.Move, units: [marine], wx: at(40), wy: at(20) });
    expect(posX[marine] - from).toBeLessThanOrEqual(moveSpeed[marine] * 1.02);
    bench.run(2, { type: CommandType.LoadTransport, units: [overlord], data: marine });
    expect(loadedInto[marine]).toBe(0);
  });
});

describe('the computer', () => {
  it('has no say over a unit that is held', () => {
    const marine = bench.unit(UnitType.Marine, 26, 20, Terran);
    giveOrder(bench.world, { type: CommandType.Move, units: [marine], wx: at(26), wy: at(50), shiftHeld: true });
    take(marine);
    const [x, y] = [posX[marine], posY[marine]];
    bench.run(1);
    expect([posX[marine], posY[marine]]).toEqual([x, y]);
  });
});

describe('what a Neural Parasite cannot take', () => {
  const why = (eid: number) => wrongTarget(bench.world, CommandType.NeuralParasite, Zerg, eid);

  it('says so', () => {
    expect(why(bench.structure(BuildingType.Bunker, 30, 30, Terran))).toBe("Can't target structures");
    const medivac = bench.unit(UnitType.Medivac, 24, 20, Terran);
    const marine = bench.unit(UnitType.Marine, 24, 21, Terran);
    expect(why(medivac)).toBeNull();
    cargoCount[medivac] = 1;
    expect(why(medivac)).toBe("Can't do that while occupied");
    expect(why(bench.unit(UnitType.Ultralisk, 40, 40, Terran))).toBe("Can't target Frenzied units");
    expect(why(marine)).toBeNull();
    take(marine);
    expect(why(marine)).toBe("Can't target your own units");
  });

  it('is what another Infestor is after already', () => {
    const second = bench.unit(UnitType.Infestor, 20, 22);
    energy[second] = 200;
    const tank = bench.unit(UnitType.SiegeTank, 27, 20, Terran);
    bench.run(1 / 60, { type: CommandType.NeuralParasite, units: [infestor], targetEid: tank, wx: at(27), wy: at(20) });
    expect(why(tank)).toBe("Can't be targeted by multiple units");
    bench.run(1 / 60, { type: CommandType.NeuralParasite, units: [second], targetEid: tank, wx: at(27), wy: at(20) });
    expect([castAbility[second], energy[second]]).toEqual([0, expect.closeTo(200, 0)]);
  });
});
