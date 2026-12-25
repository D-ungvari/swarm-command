import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { BuildingType, Faction, UnitType } from '../../src/constants';
import { hpCurrent, larvaCount, posX, posY, selected, unitType } from '../../src/ecs/components';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { getSelectionController } from '../../src/input/SelectionController';
import { forEachEgg, EGG_LIFE } from '../../src/systems/Eggs';
import { enqueueProduction, supplyInProduction } from '../../src/systems/ProductionQueue';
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
  });

  afterEach(() => bench.dispose());

  const slot = (type: UnitType): number => BUILDING_DEFS[BuildingType.Hatchery].produces.indexOf(type);
  const eggs = (): number[] => { const found: number[] = []; forEachEgg(bench.world, (id) => found.push(id)); return found; };

  const run = (seconds: number): void => {
    bench.run(seconds);
  };

  it('are selected as they are laid, and what hatches takes their place in the group and the selection', () => {
    const hands = new Hands(bench, [hatchery]);
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([hatchery]);
    hands.key('KeyS');
    hands.key('KeyZ');
    bench.run(0.1);
    hands.processor.eggsLaid(eggs());
    expect(eggs()).toHaveLength(1);
    expect(controller.getSelectedEntityIds()).toEqual(eggs());
    controller.assignControlGroup(1, Faction.Zerg);
    run(30);
    expect(eggs()).toHaveLength(0);
    const group = controller.getControlGroupInfo(Faction.Zerg)[1].eids;
    // Two Zerglings from the one egg
    expect(group.map((eid) => unitType[eid])).toEqual([UnitType.Zergling, UnitType.Zergling]);
    expect(group.every((eid) => hpCurrent[eid] > 0 && selected[eid] === 1)).toBe(true);
  });

  it('can be cancelled one by one for the larva and the price', () => {
    const produce = { type: CommandType.Produce, units: [hatchery], data: 0 };
    bench.run(0.1, produce);
    bench.run(0.1, produce);
    expect(eggs()).toHaveLength(2);
    const controller = getSelectionController(bench.world);
    const first = eggs()[0];
    controller.replaceSelection([first]);
    const hands = new Hands(bench, [first]);
    const { minerals } = bench.resources[Faction.Zerg];
    const larvae = larvaCount[hatchery];
    const sent: GameCommand[] = [];
    hands.processor.onSimulationAdmission = (_admission, command) => sent.push(command);
    hands.processor.pushSimulation({ type: CommandType.Cancel, units: [first] });
    // The rules hear of the hatchery and the egg's number, never of the egg
    expect(sent.map((command) => command.units)).toEqual([[hatchery]]);
    bench.run(0.1, ...sent);
    expect(eggs()).toHaveLength(1);
    expect(larvaCount[hatchery]).toBe(larvae + 1);
    expect(bench.resources[Faction.Zerg].minerals).toBeGreaterThan(minerals);
  });

  it('stay where they were laid when an older one hatches', () => {
    bench.run(0.1, { type: CommandType.Produce, units: [hatchery], data: slot(UnitType.Drone) }); // the quicker of the two
    bench.run(0.1, { type: CommandType.Produce, units: [hatchery], data: slot(UnitType.Overlord) });
    const last = eggs()[1];
    const at = [posX[last], posY[last]];
    bench.run(13);
    expect(eggs()).toEqual([last]);
    expect([posX[last], posY[last]]).toEqual(at);
  });

  it('can be attacked, and what was in a destroyed one is lost', () => {
    bench.dispose();
    bench = new Bench(Faction.Terran);
    bench.structure(BuildingType.SpawningPool, 50, 50, Faction.Zerg);
    hatchery = bench.structure(BuildingType.Hatchery, 40, 40, Faction.Zerg);
    larvaCount[hatchery] = 2;
    bench.resources[Faction.Zerg].minerals = 100;
    bench.resources[Faction.Zerg].supplyProvided = 20;
    // The Zerg player's own order, as the computer player gives it
    enqueueProduction(hatchery, UnitType.Zergling);
    const marines = [0, 1, 2, 3].map((n) => bench.unit(UnitType.Marine, 39 + n, 46, Faction.Terran));
    bench.run(0.1);
    const egg = eggs()[0];
    const taken = supplyInProduction(bench.world, Faction.Zerg);
    bench.run(0.1, { type: CommandType.AttackMove, units: marines, wx: posX[egg], wy: posY[egg], targetEid: egg });
    bench.run(3);
    // Ten armor: a Marine takes almost nothing off it with each shot
    expect(hpCurrent[egg]).toBeLessThan(EGG_LIFE);
    expect(hpCurrent[egg]).toBeGreaterThan(EGG_LIFE - 25);
    hpCurrent[egg] = 0.1;
    bench.run(2);
    expect(eggs()).toHaveLength(0);
    expect(supplyInProduction(bench.world, Faction.Zerg)).toBeLessThan(taken);
    expect(larvaCount[hatchery]).toBe(1);
  });
});
