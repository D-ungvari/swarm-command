import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SiegeMode, UnitType, UpgradeType } from '../../src/constants';
import { siegeMode, stimEndTime } from '../../src/ecs/components';
import { getSelectionController } from '../../src/input/SelectionController';
import { Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => { bench = new Bench(); bench.resources[bench.player].upgrades[UpgradeType.StimPack] = 1; });
afterEach(() => bench.dispose());

describe('ability keys of a mixed selection', () => {
  it('reach the focused subgroup only, until Tab changes it', () => {
    const [marine, tank] = [bench.unit(UnitType.Marine, 10, 10), bench.unit(UnitType.SiegeTank, 14, 10)];
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([marine, tank]);
    const hands = new Hands(bench, [marine, tank]);
    hands.key('E');
    expect(siegeMode[tank]).toBe(SiegeMode.Mobile);
    hands.key('T');
    expect(stimEndTime[marine]).toBeGreaterThan(0);
    controller.cycleSubgroup(bench.player, 1);
    expect(hands.button('Use Stimpack')).toBeUndefined();
    hands.key('E');
    expect(siegeMode[tank]).not.toBe(SiegeMode.Mobile);
  });
});
