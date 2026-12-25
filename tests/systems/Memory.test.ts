import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, CommandMode, Faction, Mobility, setActivePlayerFaction, UnitType } from '../../src/constants';
import { addonType, buildingType, commandMode, hpCurrent, larvaCount, mobility, posX, posY, selected, targetEntity } from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { getSelectionController } from '../../src/input/SelectionController';
import { unitOrders } from '../../src/simulation/Orders';
import { wrongAim } from '../../src/systems/Aim';
import { resetFogSystem } from '../../src/systems/FogSystem';
import { creepSeen, isMemory, memories, seenAt, structureShown } from '../../src/systems/Memory';
import { at, Bench } from '../bench';

let bench: Bench;
beforeEach(() => { resetFogSystem(); bench = new Bench(Faction.Terran, 128); bench.fog = true; });
afterEach(() => { bench.dispose(); resetFogSystem(); setActivePlayerFaction(Faction.Terran); });

/** Move somebody at once, as if a while had passed. */
function put(eid: number, col: number, row: number): void { posX[eid] = at(col); posY[eid] = at(row); }

/** A Marine that has looked at an enemy structure and gone away again. */
function scouted(type: BuildingType, side = Faction.Zerg): { marine: number; real: number; id: number } {
  const marine = bench.unit(UnitType.Marine, 30, 30);
  const real = bench.structure(type, 34, 30, side);
  bench.run(0.5);
  put(marine, 100, 100);
  bench.run(0.5);
  return { marine, real, id: memories[0] };
}

describe('scouted structures', () => {
  it('stay as they were last seen while the real ones change, until their place is seen again', () => {
    const { marine, real, id } = scouted(BuildingType.Hatchery);
    expect(memories).toHaveLength(1);
    expect(isMemory(id)).toBe(true);
    const before = hpCurrent[id];
    hpCurrent[real] = 300;
    buildingType[real] = BuildingType.Lair;
    bench.run(0.5);
    expect([buildingType[id], hpCurrent[id], posX[id], larvaCount[id]]).toEqual([BuildingType.Hatchery, before, posX[real], 0]);
    expect(seenAt[id]).toBeGreaterThan(0.3);
    put(marine, 30, 30);
    bench.run(0.5);
    expect(memories).toHaveLength(0);
    expect(structureShown(bench.world, real)).toBe(true);
  });

  it('stay when they fall unseen, even when the id goes to somebody else', () => {
    const { marine, real } = scouted(BuildingType.SpawningPool);
    hpCurrent[real] = 0;
    bench.run(1);
    expect(hasComponents(bench.world, real, 1)).toBe(false);
    const heir = bench.unit(UnitType.Zergling, 60, 100, Faction.Zerg);
    expect(heir).toBe(real);
    bench.run(0.5);
    expect(memories).toHaveLength(1);
    put(marine, 30, 30);
    bench.run(0.5);
    expect(memories).toHaveLength(0);
  });

  it('are not there before they are seen, and units are forgotten', () => {
    const marine = bench.unit(UnitType.Marine, 30, 30);
    const roach = bench.unit(UnitType.Roach, 35, 33, Faction.Zerg);
    const spire = bench.structure(BuildingType.Spire, 80, 80, Faction.Zerg);
    bench.run(0.2);
    getSelectionController(bench.world).replaceSelection([roach]);
    put(marine, 100, 100);
    bench.run(0.5);
    expect(memories).toHaveLength(0);
    expect(structureShown(bench.world, spire)).toBe(false);
    expect(selected[roach]).toBe(0);
  });

  it('keep their add-on, and a Barracks that lifted off is remembered in the air', () => {
    bench.dispose();
    resetFogSystem();
    setActivePlayerFaction(Faction.Zerg);
    bench = new Bench(Faction.Zerg, 128);
    bench.fog = true;
    const drone = bench.unit(UnitType.Drone, 30, 30);
    const barracks = bench.structure(BuildingType.Barracks, 34, 30, Faction.Terran);
    const flying = bench.structure(BuildingType.Factory, 28, 34, Faction.Terran);
    addonType[barracks] = AddonType.Reactor;
    mobility[flying] = Mobility.Loose;
    bench.run(0.3);
    put(drone, 100, 100);
    bench.run(0.5);
    addonType[barracks] = AddonType.None;
    expect(memories.map((id) => [buildingType[id], addonType[id], mobility[id]]).sort()).toEqual([
      [BuildingType.Barracks, AddonType.Reactor, Mobility.Fixed], [BuildingType.Factory, AddonType.None, Mobility.Loose],
    ].sort());
    // The Factory turns up somewhere else: there is only one of it
    put(flying, 100, 104);
    bench.run(0.5);
    expect(memories.map((id) => buildingType[id])).toEqual([BuildingType.Barracks]);
  });
});

describe('the memory of a structure', () => {
  it('takes over the selection and gives it back', () => {
    const marine = bench.unit(UnitType.Marine, 30, 30);
    const real = bench.structure(BuildingType.Hatchery, 34, 30, Faction.Zerg);
    bench.run(0.3);
    const controller = getSelectionController(bench.world);
    controller.replaceSelection([real]);
    put(marine, 100, 100);
    bench.run(0.5);
    expect(controller.getSelectedEntityIds()).toEqual([memories[0]]);
    expect([selected[real], selected[memories[0]]]).toEqual([0, 1]);
    put(marine, 30, 30);
    bench.run(0.5);
    expect(controller.getSelectedEntityIds()).toEqual([real]);
  });

  it('is a place to attack, not a target', () => {
    const { marine, real, id } = scouted(BuildingType.SpawningPool);
    expect(wrongAim(bench.world, CommandType.Yamato, Faction.Terran, id, posX[id], posY[id], () => id)).toBe('Must target visible unit');
    const go = (type: CommandType): void => bench.run(0.1, { type, units: [marine], wx: posX[id], wy: posY[id] });
    go(CommandType.Move);
    // The click tells nothing about whether it still stands
    expect([commandMode[marine], targetEntity[marine]]).toEqual([CommandMode.Move, -1]);
    go(CommandType.AttackMove);
    expect(unitOrders(bench.world).active(marine)?.kind).toBe('AttackMove');
    expect(targetEntity[marine]).toBeLessThan(1);
    put(marine, 42, 30);
    bench.run(4);
    expect(hpCurrent[real]).toBeLessThan(1000);
  });
});

describe('creep', () => {
  it('is known as last seen, and the Zerg know their own', () => {
    const tile = 30 * 128 + 33;
    const marine = bench.unit(UnitType.Marine, 30, 30);
    bench.structure(BuildingType.Hatchery, 38, 30, Faction.Zerg);
    bench.map.creepMap.fill(0);
    for (let col = 33; col < 60; col++) bench.map.creepMap[30 * 128 + col] = 1;
    bench.run(0.2);
    expect([creepSeen[tile], creepSeen[30 * 128 + 55]]).toEqual([1, 0]);
    put(marine, 100, 100);
    bench.run(0.5);
    bench.map.creepMap.fill(0);
    bench.run(0.1);
    expect(creepSeen[tile]).toBe(1);
    put(marine, 30, 30);
    bench.map.creepMap.fill(0);
    bench.run(0.3);
    expect(creepSeen[tile]).toBe(bench.map.creepMap[tile]);
  });
});

it('nothing is remembered from the match before', () => {
  scouted(BuildingType.Hatchery);
  expect(memories).toHaveLength(1);
  bench.dispose();
  resetFogSystem();
  bench = new Bench(Faction.Terran, 128);
  bench.fog = true;
  bench.run(0.1);
  expect(memories).toHaveLength(0);
});
