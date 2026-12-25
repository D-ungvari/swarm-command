import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType } from '../../src/constants';
import { hpCurrent, larvaCount, selected, unitType } from '../../src/ecs/components';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { getSelectionController } from '../../src/input/SelectionController';
import { eggs, eggsSystem } from '../../src/systems/Eggs';
import { Bench } from '../bench';
import { Hands } from '../hands';

describe('eggs', () => {
  let bench: Bench;
  let hatchery: number;
  beforeEach(() => {
    bench = new Bench(Faction.Zerg);
    bench.structure(BuildingType.SpawningPool, 50, 50);
    hatchery = bench.structure(BuildingType.Hatchery, 40, 40);
    larvaCount[hatchery] = 3;
    eggsSystem(bench.world, Faction.None);
  });

  afterEach(() => bench.dispose());

  const run = (seconds: number): void => {
    for (let i = 0; i < seconds * 10; i++) { bench.run(0.1); eggsSystem(bench.world, Faction.Zerg); }
  };

  it('are selected as they are laid, and what hatches takes their place in the group and the selection', () => {
    const hands = new Hands(bench, [hatchery]);
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([hatchery]);
    hands.key('KeyS');
    hands.key('KeyZ');
    bench.run(0.1);
    hands.processor.eggsLaid(eggsSystem(bench.world, Faction.Zerg));
    expect(eggs).toHaveLength(1);
    expect(controller.getSelectedEntityIds()).toEqual([...eggs]);
    controller.assignControlGroup(1, Faction.Zerg);
    run(30);
    expect(eggs).toHaveLength(0);
    const group = controller.getControlGroupInfo(Faction.Zerg)[1].eids;
    // Two Zerglings from the one egg
    expect(group.map((eid) => unitType[eid])).toEqual([UnitType.Zergling, UnitType.Zergling]);
    expect(group.every((eid) => hpCurrent[eid] > 0 && selected[eid] === 1)).toBe(true);
  });

  it('can be cancelled one by one for the larva and the price', () => {
    const produce = { type: CommandType.Produce, units: [hatchery], data: 0 };
    bench.run(0.1, produce);
    bench.run(0.1, produce);
    eggsSystem(bench.world, Faction.Zerg);
    expect(eggs).toHaveLength(2);
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([eggs[0]]);
    const hands = new Hands(bench, [eggs[0]]);
    const { minerals } = bench.resources[Faction.Zerg];
    const larvae = larvaCount[hatchery];
    const sent: GameCommand[] = [];
    hands.processor.onSimulationAdmission = (_admission, command) => sent.push(command);
    hands.processor.pushSimulation({ type: CommandType.Cancel, units: [eggs[0]] });
    // The rules hear of the hatchery and the egg's number, never of the egg
    expect(sent.map((command) => command.units)).toEqual([[hatchery]]);
    bench.run(0.1, ...sent);
    eggsSystem(bench.world, Faction.Zerg);
    expect(eggs).toHaveLength(1);
    expect(larvaCount[hatchery]).toBe(larvae + 1);
    expect(bench.resources[Faction.Zerg].minerals).toBeGreaterThan(minerals);
  });
});
