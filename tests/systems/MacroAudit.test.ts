import { afterEach, describe, expect, it } from 'vitest';
import { AddonType, BuildState, BuildingType, CommandMode, Faction, TILE_SIZE, UnitType, WorkerState } from '../../src/constants';
import {
  addonType, builderEid, buildingType, buildProgress, buildState, burrowed, commandMode, creepGen, depotLowered, faction, rallyX, unitType, hpCurrent, hpMax, larvaCount, posX, posY, prodUnitType, resourceRemaining, upgradingTo, workerCarrying, workerState, workerTargetEid,
} from '../../src/ecs/components';
import { CommandType, GameCommandQueue, type GameCommand } from '../../src/input/CommandQueue';
import type { CameraView } from '../../src/input/CameraView';
import type { InputManager } from '../../src/input/InputManager';
import { InputProcessor } from '../../src/input/InputProcessor';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { countOf } from '../../src/systems/ProductionQueue';
import { at, Bench } from '../bench';

let bench: Bench;
afterEach(() => bench.dispose());

const queenSlot = BUILDING_DEFS[BuildingType.Hatchery]!.produces.indexOf(UnitType.Queen);

describe('town halls of the Zerg', () => {
  const setUp = (): void => {
    bench = new Bench(Faction.Zerg);
    bench.structure(BuildingType.SpawningPool, 10, 50);
  };

  it('spend the larvae of a Hatchery and a Lair selected together', () => {
    setUp();
    const hatchery = bench.structure(BuildingType.Hatchery, 20, 20);
    const lair = bench.structure(BuildingType.Lair, 44, 20);
    larvaCount[hatchery] = larvaCount[lair] = 3;
    const input = { state: { mouse: { x: 0, y: 0 } }, rawEvents: [], clearPendingEvents() {} } as unknown as InputManager;
    const processor = new InputProcessor(input, new GameCommandQueue(), new GameCommandQueue(), {} as CameraView, bench.world, Faction.Zerg,
      undefined, undefined, undefined, () => [hatchery, lair]);
    const select = processor.card('main').find((button) => button.label.startsWith('Select Larva'))!;
    expect(select.label).toBe('Select Larva (6)');
    processor.press(select);
    const drone = processor.card('larva').find((button) => button.label === 'Drone')!;
    expect(drone.action.kind === 'command' && [...drone.action.actors].sort()).toEqual([hatchery, lair].sort());
  });

  it('give a second Queen to the hall without one, however many eggs it has', () => {
    setUp();
    const first = bench.structure(BuildingType.Hatchery, 20, 20);
    const second = bench.structure(BuildingType.Hatchery, 44, 20);
    larvaCount[second] = 3;
    for (let i = 0; i < 3; i++) bench.run(0.02, { type: CommandType.Produce, units: [second], data: 0 });
    bench.run(0.02, { type: CommandType.Produce, units: [first, second], data: queenSlot });
    bench.run(0.02, { type: CommandType.Produce, units: [first, second], data: queenSlot });
    expect(countOf(first, UnitType.Queen)).toBe(1);
    expect(countOf(second, UnitType.Queen)).toBe(1);
  });

  it('make no Queen while they turn into a Lair, and do not start to with one in the making', () => {
    setUp();
    const hatchery = bench.structure(BuildingType.Hatchery, 20, 20);
    bench.run(0.02, { type: CommandType.Produce, units: [hatchery], data: queenSlot });
    bench.run(0.02, { type: CommandType.BuildingUpgrade, units: [hatchery], data: BuildingType.Lair });
    expect(upgradingTo[hatchery]).toBe(0);
    bench.run(0.02, { type: CommandType.Cancel, units: [hatchery] });
    bench.run(0.02, { type: CommandType.BuildingUpgrade, units: [hatchery], data: BuildingType.Lair });
    expect(upgradingTo[hatchery]).toBe(BuildingType.Lair);
    bench.run(0.02, { type: CommandType.Produce, units: [hatchery], data: queenSlot });
    expect(prodUnitType[hatchery]).toBe(0);
    // Larvae go on hatching
    larvaCount[hatchery] = 1;
    bench.run(0.02, { type: CommandType.Produce, units: [hatchery], data: 0 });
    expect(prodUnitType[hatchery]).toBe(UnitType.Drone);
  });
});

describe('workers', () => {
  const scvAndField = (): { scv: number; fields: number[] } => {
    bench = new Bench();
    bench.structure(BuildingType.CommandCenter, 20, 20);
    const fields = [bench.mineral(26, 18), bench.mineral(26, 20), bench.mineral(26, 22)];
    return { scv: bench.unit(UnitType.SCV, 24, 24), fields };
  };
  const building = (type: BuildingType): number => {
    for (let eid = 1; eid < bench.world.nextEid; eid++) if (buildingType[eid] === type && hpCurrent[eid] > 0) return eid;
    return 0;
  };
  const build = (scv: number, type: BuildingType, col: number, row: number, shiftHeld = false): GameCommand =>
    ({ type: CommandType.BuildPlace, units: [scv], data: type, wx: at(col), wy: at(row), shiftHeld });

  it('move on after the structure when told to with Shift, and mend after it too', () => {
    const { scv } = scvAndField();
    const depot = bench.structure(BuildingType.SupplyDepot, 14, 30);
    hpCurrent[depot] -= 100;
    bench.run(3, build(scv, BuildingType.SupplyDepot, 24, 30));
    const site = building(BuildingType.SupplyDepot) === depot ? depot + 1 : building(BuildingType.SupplyDepot);
    bench.run(1,
      { type: CommandType.Move, units: [scv], wx: at(40), wy: at(40), shiftHeld: true },
      { type: CommandType.Repair, units: [scv], targetEid: depot, wx: posX[depot], wy: posY[depot], shiftHeld: true });
    expect(commandMode[scv]).toBe(CommandMode.Build);
    bench.run(30);
    expect(buildState[site]).toBe(BuildState.Complete);
    bench.run(30);
    expect(hpCurrent[depot]).toBe(hpMax[depot]);
    expect(bench.away(scv, 14, 30)).toBeLessThan(3);
  });

  it('put a Shift structure behind a move', () => {
    const { scv } = scvAndField();
    bench.run(0.1, { type: CommandType.Move, units: [scv], wx: at(40), wy: at(40) });
    bench.run(0.1, build(scv, BuildingType.SupplyDepot, 30, 40, true));
    expect(commandMode[scv]).toBe(CommandMode.Move);
    bench.run(15);
    expect(building(BuildingType.SupplyDepot)).toBeGreaterThan(0);
  });

  it('take their load home before a Shift structure', () => {
    const { scv, fields } = scvAndField();
    bench.run(0.02, { type: CommandType.Move, units: [scv], targetEid: fields[0], wx: posX[fields[0]], wy: posY[fields[0]] });
    for (let i = 0; i < 600 && workerCarrying[scv] === 0; i++) bench.run(0.02);
    const before = bench.resources[Faction.Terran].minerals;
    bench.run(0.02, { type: CommandType.ReturnCargo, units: [scv] });
    bench.run(0.02, build(scv, BuildingType.SupplyDepot, 30, 40, true));
    bench.run(20);
    expect(bench.resources[Faction.Terran].minerals).toBe(before + 5 - 100);
    expect(workerCarrying[scv]).toBe(0);
    expect(building(BuildingType.SupplyDepot)).toBeGreaterThan(0);
  });

  it('go on with the list after a queued Return Cargo', () => {
    const { scv, fields } = scvAndField();
    bench.run(0.02, { type: CommandType.Move, units: [scv], targetEid: fields[0], wx: posX[fields[0]], wy: posY[fields[0]] });
    for (let i = 0; i < 600 && workerCarrying[scv] === 0; i++) bench.run(0.02);
    bench.run(0.02, build(scv, BuildingType.SupplyDepot, 24, 30));
    bench.run(0.02, { type: CommandType.ReturnCargo, units: [scv], shiftHeld: true });
    bench.run(0.02, build(scv, BuildingType.EngineeringBay, 32, 30, true));
    bench.run(90);
    expect(workerCarrying[scv]).toBe(0);
    expect(building(BuildingType.EngineeringBay)).toBeGreaterThan(0);
  });

  it('leave one structure for a new one without being stopped first', () => {
    const { scv } = scvAndField();
    bench.run(6, build(scv, BuildingType.SupplyDepot, 24, 30));
    const first = building(BuildingType.SupplyDepot);
    const progress = buildProgress[first];
    bench.run(12, build(scv, BuildingType.EngineeringBay, 32, 30));
    expect(building(BuildingType.EngineeringBay)).toBeGreaterThan(0);
    expect(buildProgress[first]).toBeLessThan(progress + 0.05);
    expect(buildState[first]).toBe(BuildState.UnderConstruction);
  });

  it('go alone to the field that was clicked, taken or not', () => {
    const { scv, fields } = scvAndField();
    const other = bench.unit(UnitType.SCV, 24, 22);
    bench.run(1, { type: CommandType.Move, units: [other], targetEid: fields[1], wx: posX[fields[1]], wy: posY[fields[1]] });
    bench.run(0.02, { type: CommandType.Move, units: [scv], targetEid: fields[1], wx: posX[fields[1]], wy: posY[fields[1]] });
    expect(workerTargetEid[scv]).toBe(fields[1]);
  });

  it('stay idle rather than walk to a far field once theirs are gone', () => {
    const { scv, fields } = scvAndField();
    const far = bench.mineral(56, 56);
    bench.run(1, { type: CommandType.Move, units: [scv], targetEid: fields[0], wx: posX[fields[0]], wy: posY[fields[0]] });
    for (const field of fields) resourceRemaining[field] = hpCurrent[field] = 0;
    bench.run(15);
    expect(workerState[scv]).toBe(WorkerState.Idle);
    expect(workerTargetEid[scv]).not.toBe(far);
  });
});

describe('structures', () => {
  it('take a rally point while they are going up, and keep it', () => {
    bench = new Bench();
    bench.structure(BuildingType.SupplyDepot, 10, 10);
    const scv = bench.unit(UnitType.SCV, 20, 24);
    bench.run(2, { type: CommandType.BuildPlace, units: [scv], data: BuildingType.Barracks, wx: at(20), wy: at(20) });
    let barracks = 0;
    for (let eid = 1; eid < bench.world.nextEid; eid++) if (buildingType[eid] === BuildingType.Barracks) barracks = eid;
    bench.run(0.02, { type: CommandType.Move, units: [barracks], wx: at(30), wy: at(20) });
    expect(rallyX[barracks]).toBe(at(30));
    bench.run(60);
    expect(buildState[barracks]).toBe(BuildState.Complete);
    bench.run(0.02, { type: CommandType.Produce, units: [barracks], data: 0 });
    bench.run(25);
    const marine = bench.world.nextEid - 1;
    expect(bench.away(marine, 30, 20)).toBeLessThan(1.5);
  });

  it('let their units out on the side of the rally point', () => {
    for (const [col, row, side] of [[40, 20, 'right'], [4, 20, 'left'], [20, 4, 'above'], [0, 0, 'below']] as const) {
      bench = new Bench();
      const barracks = bench.structure(BuildingType.Barracks, 20, 20);
      const commands: GameCommand[] = side === 'below' ? [] : [{ type: CommandType.Move, units: [barracks], wx: at(col), wy: at(row) }];
      bench.run(0.02, ...commands);
      bench.run(0.02, { type: CommandType.Produce, units: [barracks], data: 0 });
      let marine = 0;
      for (let i = 0; i < 2000 && !marine; i++) {
        bench.run(0.02);
        for (let eid = 1; eid < bench.world.nextEid; eid++) if (unitType[eid] === UnitType.Marine && buildingType[eid] === 0 && hpCurrent[eid] > 0 && faction[eid]) marine = eid;
      }
      const dx = posX[marine] - posX[barracks], dy = posY[marine] - posY[barracks];
      const out = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'below' : 'above';
      expect(out).toBe(side);
      if (side !== 'below') bench.dispose();
    }
  });

  it('cannot go up on enemy units, and a refused order leaves the SCV at its work', () => {
    bench = new Bench();
    const scv = bench.unit(UnitType.SCV, 22, 24);
    const near = bench.unit(UnitType.Zergling, 30, 30, Faction.Zerg);
    bench.run(0.02, { type: CommandType.BuildPlace, units: [scv], data: BuildingType.SupplyDepot, wx: at(30), wy: at(30) });
    expect(bench.refusal()).toBe('invalid-location');
    hpCurrent[near] = 0;
    bench.run(4, { type: CommandType.BuildPlace, units: [scv], data: BuildingType.SupplyDepot, wx: at(22), wy: at(26) });
    let depot = 0;
    for (let eid = 1; eid < bench.world.nextEid; eid++) if (buildingType[eid] === BuildingType.SupplyDepot) depot = eid;
    const hidden = bench.unit(UnitType.Zergling, 24, 24, Faction.Zerg);
    burrowed[hidden] = 1;
    bench.run(0.02, { type: CommandType.BuildPlace, units: [scv], data: BuildingType.SupplyDepot, wx: at(24), wy: at(24) });
    expect(bench.refusal()).toBe('invalid-location');
    expect(builderEid[depot]).toBe(scv);
    expect(bench.resources[Faction.Terran].minerals).toBe(4900);
  });

  it('put no add-on on an enemy unit', () => {
    bench = new Bench();
    const barracks = bench.structure(BuildingType.Barracks, 20, 20);
    bench.unit(UnitType.Zergling, 23, 21, Faction.Zerg);
    bench.run(0.02, { type: CommandType.Addon, units: [barracks], data: AddonType.TechLab });
    expect(bench.refusal()).toBe('invalid-location');
    expect(addonType[barracks]).toBe(AddonType.None);
    expect(bench.resources[Faction.Terran].minerals).toBe(5000);
  });
});

describe('Generate Creep', () => {
  it('is locked without a Lair, spreads under a standing Overlord and dies back once it has left', () => {
    bench = new Bench(Faction.Zerg);
    bench.structure(BuildingType.Hatchery, 8, 8);
    const overlord = bench.unit(UnitType.Overlord, 30, 30);
    const on: GameCommand = { type: CommandType.GenerateCreep, units: [overlord], data: 1 };
    const creep = (col: number, row: number): number => bench.map.creepMap[row * bench.map.cols + col];
    bench.run(0.02, on);
    expect(creepGen[overlord]).toBe(0);
    bench.structure(BuildingType.Lair, 50, 8);
    bench.run(0.02, on);
    expect(creepGen[overlord]).toBe(1);
    bench.run(1);
    expect(creep(30, 30)).toBe(0);
    bench.run(8);
    expect(creep(30, 30)).toBe(1);
    expect(creep(34, 30)).toBe(1);
    expect(creep(37, 30)).toBe(0);
    bench.run(3, { type: CommandType.Move, units: [overlord], wx: at(30), wy: at(52) });
    expect(creep(30, 44)).toBe(0);
    bench.run(60);
    expect(creep(30, 30)).toBe(0);
    expect(creep(30, 52)).toBe(1);
    bench.run(15, { type: CommandType.GenerateCreep, units: [overlord], data: 2 });
    expect(creep(30, 52)).toBe(0);
  });

  it('has one button on the Overlord, which turns into its own stop', () => {
    bench = new Bench(Faction.Zerg);
    const overlord = bench.unit(UnitType.Overlord, 30, 30);
    const input = { state: { mouse: { x: 0, y: 0 } }, rawEvents: [], clearPendingEvents() {} } as unknown as InputManager;
    const processor = new InputProcessor(input, new GameCommandQueue(), new GameCommandQueue(), {} as CameraView, bench.world, Faction.Zerg,
      undefined, undefined, undefined, () => [overlord]);
    const buttons = (): Array<[string, string | undefined]> => processor.card('main').filter((button) => button.label.includes('Creep')).map((button) => [button.label, button.locked]);
    expect(buttons()).toEqual([['Generate Creep', 'Requires Lair']]);
    bench.structure(BuildingType.Hive, 50, 8);
    expect(buttons()).toEqual([['Generate Creep', undefined]]);
    creepGen[overlord] = 1;
    expect(buttons()).toEqual([['Stop Generate Creep', undefined]]);
  });

  it('lies on no ground that cannot be walked on', () => {
    bench = new Bench(Faction.Zerg);
    bench.structure(BuildingType.Lair, 8, 8);
    const overlord = bench.unit(UnitType.Overlord, 30, 30);
    bench.map.walkable[30 * bench.map.cols + 30] = 0;
    bench.run(10, { type: CommandType.GenerateCreep, units: [overlord], data: 1 });
    expect(bench.map.creepMap[30 * bench.map.cols + 32]).toBe(0);
  });
});

describe('a Supply Depot that comes up', () => {
  it('pushes an enemy standing on it out, onto open ground', () => {
    bench = new Bench();
    const depot = bench.structure(BuildingType.SupplyDepot, 20, 20);
    bench.run(3, { type: CommandType.DepotLower, units: [depot] });
    const ling = bench.unit(UnitType.Zergling, 20, 20, Faction.Zerg);
    bench.run(3, { type: CommandType.DepotLower, units: [depot] });
    const col = Math.floor(posX[ling] / TILE_SIZE), row = Math.floor(posY[ling] / TILE_SIZE);
    expect(depotLowered[depot]).toBe(0);
    expect(bench.map.walkable[row * bench.map.cols + col]).toBe(1);
  });
});
