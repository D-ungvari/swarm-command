import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType } from '../../src/constants';
import { morphTarget, unitType } from '../../src/ecs/components';
import { getSelectionController } from '../../src/input/SelectionController';
import { Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => {
  bench = new Bench(Faction.Zerg);
  bench.structure(BuildingType.BanelingNest, 6, 50);
  bench.structure(BuildingType.Lair, 20, 50);
});
afterEach(() => bench.dispose());

const labels = (hands: Hands) => hands.processor.card('main').map((button) => button.label);

describe('a selected cocoon', () => {
  it('has a card of its own: Cancel, and nothing of the unit that went in', () => {
    const ling = bench.unit(UnitType.Zergling, 20, 20);
    const hands = new Hands(bench, [ling]);
    hands.key('E');
    expect(morphTarget[ling]).toBe(UnitType.Baneling);
    expect(labels(hands)).toEqual(['Cancel']);
    const { minerals } = bench.resources[Faction.Zerg];
    hands.key('Escape');
    expect([morphTarget[ling], unitType[ling]]).toEqual([0, UnitType.Zergling]);
    expect(bench.resources[Faction.Zerg].minerals).toBe(minerals + 18);
    expect(labels(hands)).toContain('Morph to Baneling');
  });

  it('can be sent about in the air', () => {
    const overlord = bench.unit(UnitType.Overlord, 20, 20);
    const hands = new Hands(bench, [overlord]);
    hands.key('V');
    expect(labels(hands)).toEqual(['Move', 'Stop', 'Hold Position', 'Patrol', 'Attack', 'Cancel']);
    hands.click(30, 20, 'right');
    bench.run(2);
    expect(bench.away(overlord, 20, 20)).toBeGreaterThan(3);
  });

  it('is a subgroup apart from those that have not begun', () => {
    const lings = [bench.unit(UnitType.Zergling, 20, 20), bench.unit(UnitType.Zergling, 22, 20)];
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([lings[0]]);
    new Hands(bench, [lings[0]]).key('E');
    controller.replaceSelection(lings);
    expect(controller.getSubgroups(Faction.Zerg).map(({ ids, cocoon }) => [ids, cocoon])).toEqual([[[lings[1]], undefined], [[lings[0]], UnitType.Baneling]]);
    // The first on the card still morphs the others
    expect(new Hands(bench, lings).button('Morph to Baneling')?.action).toMatchObject({ actors: [lings[1]] });
  });
});
