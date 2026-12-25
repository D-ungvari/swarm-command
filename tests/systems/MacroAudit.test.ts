import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, UnitType } from '../../src/constants';
import { larvaCount, prodUnitType, upgradingTo } from '../../src/ecs/components';
import { CommandType, GameCommandQueue } from '../../src/input/CommandQueue';
import type { CameraView } from '../../src/input/CameraView';
import type { InputManager } from '../../src/input/InputManager';
import { InputProcessor } from '../../src/input/InputProcessor';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { countOf } from '../../src/systems/ProductionQueue';
import { Bench } from '../bench';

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
