import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { UNIT_DEFS } from '../../src/data/units';
import { BUILDING, buildingType, buildState, faction, HEALTH, hpCurrent, hpMax, morphTarget, POSITION, posX, posY, prodUnitType, resetComponents, upgradingTo } from '../../src/ecs/components';
import { hasCompletedBuilding } from '../../src/ecs/queries';
import { addEntity, createWorld, type World } from '../../src/ecs/world';
import { commandCard, type CardButton } from '../../src/input/CommandCard';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { subgroupsOf } from '../../src/input/Subgroups';
import type { MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import { canStartResearch } from '../../src/systems/UpgradeSystem';
import type { PlayerResources } from '../../src/types';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let simulation: Simulation;
let bank: PlayerResources;
let time: number;

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  const map: MapData = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area).fill(1), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  bank = { minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(UpgradeType.COUNT) };
  simulation = new Simulation({ world, map, resources: { [Faction.Zerg]: bank } });
  time = 10;
});
afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

function structure(type: BuildingType, tile: number): number {
  const eid = addEntity(world);
  world.mask[eid] = POSITION | HEALTH | BUILDING;
  posX[eid] = posY[eid] = at(tile);
  buildingType[eid] = type;
  buildState[eid] = BuildState.Complete;
  faction[eid] = Faction.Zerg;
  hpCurrent[eid] = hpMax[eid] = BUILDING_DEFS[type]!.hp;
  return eid;
}
function step(seconds: number, commands: GameCommand[] = []): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: Faction.Zerg, fogEnabled: false,
      spawnUnit: () => 0, spawnProducedUnit: () => 0, clearEntity: (eid) => { hpCurrent[eid] = 0; },
    });
  }
}
const grow = (spire: number): GameCommand => ({ type: CommandType.BuildingUpgrade, units: [spire], data: BuildingType.GreaterSpire });
function button(eid: number, label: string): CardButton | undefined {
  return commandCard({ world, owner: Faction.Zerg, page: 'main', groups: subgroupsOf(world, [eid]), resources: bank }).find((one) => one.label.includes(label));
}

describe('Greater Spire', () => {
  it('grows from a finished Spire with a Hive, for 100/150 in 71 seconds', () => {
    const spire = structure(BuildingType.Spire, 10);
    const hall = structure(BuildingType.Lair, 5);
    step(STEP, [grow(spire)]);
    expect(upgradingTo[spire]).toBe(0);
    expect(button(spire, 'Greater Spire')!.locked).toBeTruthy();
    buildingType[hall] = BuildingType.Hive;
    expect(button(spire, 'Greater Spire')).toMatchObject({ minerals: 100, gas: 150, time: 71, slot: 10 });
    expect(button(spire, 'Greater Spire')!.locked).toBeUndefined();
    hpCurrent[spire] = BUILDING_DEFS[BuildingType.Spire]!.hp - 100;
    step(STEP, [grow(spire)]);
    expect([bank.minerals, bank.gas]).toEqual([900, 850]);
    step(70);
    expect(buildingType[spire]).toBe(BuildingType.Spire);
    step(1.5);
    expect(buildingType[spire]).toBe(BuildingType.GreaterSpire);
    expect(hpMax[spire]).toBe(1000);
    // The 100 that the Spire lacked, less what it grew back while it mutated
    expect(hpCurrent[spire]).toBeCloseTo(927, 0);
    expect(button(spire, 'Mutate')).toBeUndefined();
  });

  it('is still a Spire for what needs one, and does the same research', () => {
    const spire = structure(BuildingType.GreaterSpire, 20);
    expect(hasCompletedBuilding(world, Faction.Zerg, BuildingType.Spire)).toBe(true);
    expect(canStartResearch(spire, UpgradeType.FlyerAttacks)).toBe(true);
    expect(button(spire, 'Flyer Attacks')).toBeDefined();
    buildingType[spire] = BuildingType.Spire;
    expect(hasCompletedBuilding(world, Faction.Zerg, BuildingType.GreaterSpire)).toBe(false);
  });

  it('starves without creep, as the Spire does', () => {
    const both = [structure(BuildingType.Spire, 20), structure(BuildingType.GreaterSpire, 30)];
    const before = both.map((eid) => hpCurrent[eid]);
    step(60);
    for (const [i, eid] of both.entries()) expect(hpCurrent[eid]).toBeLessThan(before[i] - 50);
  });

  it('does not grow during research, nor research while it grows', () => {
    structure(BuildingType.Hive, 5);
    const busy = structure(BuildingType.Spire, 20);
    prodUnitType[busy] = UpgradeType.FlyerAttacks;
    step(STEP, [grow(busy)]);
    expect(upgradingTo[busy]).toBe(0);
    const spire = structure(BuildingType.Spire, 30);
    step(STEP, [grow(spire)]);
    expect(upgradingTo[spire]).toBe(BuildingType.GreaterSpire);
    expect(canStartResearch(spire, UpgradeType.FlyerAttacks)).toBe(false);
  });

  it('is what a Corruptor needs to become a Brood Lord', () => {
    const spire = structure(BuildingType.Spire, 20);
    structure(BuildingType.Hive, 5);
    const def = UNIT_DEFS[UnitType.Corruptor]!;
    const corruptor = spawnUnit(world, { x: at(30), y: at(30), unitTypeId: UnitType.Corruptor, factionId: Faction.Zerg, hp: def.hp, isAirUnit: true });
    const morph: GameCommand = { type: CommandType.Morph, units: [corruptor], data: UnitType.BroodLord };
    step(STEP, [morph]);
    expect(morphTarget[corruptor]).toBe(0);
    buildingType[spire] = BuildingType.GreaterSpire;
    step(STEP, [morph]);
    expect(morphTarget[corruptor]).toBe(UnitType.BroodLord);
  });
});
