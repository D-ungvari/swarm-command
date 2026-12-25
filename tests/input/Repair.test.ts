import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType, WorkerState } from '../../src/constants';
import { buildState, hpCurrent, hpMax, workerState, workerTargetEid } from '../../src/ecs/components';
import { Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => { bench = new Bench(); });
afterEach(() => bench.dispose());

const hurt = (eid: number): number => { hpCurrent[eid] = hpMax[eid] / 2; return eid; };

describe('Repair', () => {
  it('is on the card of the SCV and the MULE only, on R', () => {
    for (const type of [UnitType.SCV, UnitType.MULE]) expect(new Hands(bench, [bench.unit(type, 10, 10)]).button('Repair')).toMatchObject({ key: 'KeyR', slot: 12 });
    expect(new Hands(bench, [bench.unit(UnitType.Marine, 10, 12)]).button('Repair')).toBeUndefined();
  });

  it('R and a click send every SCV selected to mend a tank or a structure', () => {
    const scvs = [10, 11, 12].map((col) => bench.unit(UnitType.SCV, col, 10));
    const tank = hurt(bench.unit(UnitType.SiegeTank, 15, 10));
    const hands = new Hands(bench, scvs);
    hands.key('R');
    expect(hands.armed).toBe('repair');
    hands.click(15, 10);
    expect(hands.armed).toBeNull();
    for (const eid of scvs) expect([workerState[eid], workerTargetEid[eid]]).toEqual([WorkerState.Repairing, tank]);
    const before = hpCurrent[tank];
    bench.run(3);
    expect(hpCurrent[tank]).toBeGreaterThan(before);

    const depot = hurt(bench.structure(BuildingType.SupplyDepot, 20, 20));
    hands.key('R');
    hands.click(20, 20);
    for (const eid of scvs) expect(workerTargetEid[eid]).toBe(depot);
  });

  it('an SCV does not mend itself, its fellows do', () => {
    const scvs = [10, 11].map((col) => bench.unit(UnitType.SCV, col, 10));
    hurt(scvs[0]);
    const hands = new Hands(bench, scvs);
    hands.key('R');
    hands.click(10, 10);
    expect(workerState[scvs[0]]).toBe(WorkerState.Idle);
    expect(workerTargetEid[scvs[1]]).toBe(scvs[0]);
  });

  it('with Shift one job comes after the other', () => {
    const scv = bench.unit(UnitType.SCV, 10, 10);
    const [first, second] = [13, 17].map((col) => bench.unit(UnitType.Hellion, col, 10));
    for (const eid of [first, second]) hpCurrent[eid] = hpMax[eid] - 20;
    const hands = new Hands(bench, [scv]);
    hands.key('R');
    hands.click(13, 10, 'left', true);
    hands.click(17, 10, 'left', true);
    expect(hands.armed).toBe('repair');
    expect(workerTargetEid[scv]).toBe(first);
    bench.run(12);
    expect(hpCurrent[first]).toBeCloseTo(hpMax[first], 1);
    expect(hpCurrent[second]).toBeCloseTo(hpMax[second], 1);
  });

  it('says what it wants, and the cursor stays', () => {
    const hands = new Hands(bench, [bench.unit(UnitType.SCV, 10, 10)]);
    hurt(bench.unit(UnitType.Marine, 14, 10));
    bench.unit(UnitType.SiegeTank, 18, 10);
    hurt(bench.unit(UnitType.Roach, 22, 10, Faction.Zerg));
    buildState[bench.structure(BuildingType.SupplyDepot, 26, 10)] = 1;
    hands.key('R');
    for (const [col, row] of [[14, 10], [18, 10], [22, 10], [26, 10], [30, 30]]) hands.click(col, row);
    const wanted = 'Must target a damaged mechanical unit';
    expect(hands.refused).toEqual([wanted, wanted, 'Must target your own units', "Can't target units under construction", 'Must target unit']);
    expect(hands.armed).toBe('repair');
  });
});
