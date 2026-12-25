import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { typeSlots, unitCargo } from '../../src/data/cargo';
import { UNIT_DEFS } from '../../src/data/units';
import {
  bodyRadius, BUILDING, buildingType, buildState, burrowed, cargoCapacity, cargoCount, faction, HEALTH, hpCurrent, hpMax, loadedInto, moveSpeed, POSITION, posX, posY, resetComponents, unitType,
} from '../../src/ecs/components';
import { addEntity, createWorld, entityExists, type World } from '../../src/ecs/world';
import { commandCard } from '../../src/input/CommandCard';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { subgroupsOf } from '../../src/input/Subgroups';
import type { MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import { upgradeNewUnit } from '../../src/systems/UnitTraits';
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
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  bank = { minerals: 100, gas: 100, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(UpgradeType.COUNT) };
  simulation = new Simulation({ world, map, resources: { [Faction.Zerg]: bank } });
  time = 10;
});
afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

function unit(type: UnitType, side: number, x: number, y: number): number {
  const def = UNIT_DEFS[type]!;
  const eid = spawnUnit(world, { x, y, unitTypeId: type, factionId: side, hp: def.hp, speed: def.speed * TILE_SIZE, isAirUnit: def.isAir === 1 });
  cargoCapacity[eid] = unitCargo(type);
  bodyRadius[eid] = TILE_SIZE / 2;
  upgradeNewUnit(eid, bank.upgrades);
  return eid;
}
function lair(): void {
  const eid = addEntity(world);
  world.mask[eid] = POSITION | HEALTH | BUILDING;
  posX[eid] = posY[eid] = at(5);
  buildingType[eid] = BuildingType.Lair;
  buildState[eid] = BuildState.Complete;
  faction[eid] = Faction.Zerg;
  hpCurrent[eid] = hpMax[eid] = 1000;
}
function step(seconds: number, commands: GameCommand[] = []): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: Faction.Zerg, fogEnabled: false,
      spawnUnit: unit, spawnProducedUnit: unit, clearEntity: (eid) => { hpCurrent[eid] = 0; },
    });
  }
}
const living = (type: UnitType): number[] => Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => eid > 0 && entityExists(world, eid) && hpCurrent[eid] > 0 && unitType[eid] === type);
const morph = (eid: number, data: UnitType): GameCommand => ({ type: CommandType.Morph, units: [eid], data });
const board = (carrier: number, data: number): GameCommand => ({ type: CommandType.LoadTransport, units: [carrier], data });

describe('Overlord transport', () => {
  it('grows from one Overlord at a time, for 25 and 25, once there is a Lair', () => {
    const overlord = unit(UnitType.Overlord, Faction.Zerg, at(20), at(20));
    step(16, [morph(overlord, UnitType.OverlordTransport)]);
    expect(living(UnitType.OverlordTransport)).toHaveLength(0);
    lair();
    step(14.5, [morph(overlord, UnitType.OverlordTransport)]);
    expect([bank.minerals, bank.gas, living(UnitType.OverlordTransport).length]).toEqual([75, 75, 0]);
    step(1);
    expect(living(UnitType.OverlordTransport)).toHaveLength(1);
    expect(living(UnitType.Overlord)).toHaveLength(0);
  });

  it('takes up eight slots of ground units and sets them down again', () => {
    const carrier = unit(UnitType.OverlordTransport, Faction.Zerg, at(20), at(20));
    const crowd = [UnitType.Zergling, UnitType.Hydralisk, UnitType.Lurker, UnitType.Drone].map((type, i) => unit(type, Faction.Zerg, at(20), at(19 + i)));
    const late = unit(UnitType.Roach, Faction.Zerg, at(21), at(20));
    for (const eid of [...crowd, late]) step(1, [board(carrier, eid)]);
    expect(crowd.map((eid) => loadedInto[eid] === carrier)).toEqual([true, true, true, true]);
    expect([cargoCount[carrier], loadedInto[late]]).toEqual([8, 0]);
    step(6, [{ type: CommandType.Move, wx: at(26), wy: at(20), units: [carrier] }]);
    step(10, [{ type: CommandType.UnloadTransport, units: [carrier] }]);
    expect(cargoCount[carrier]).toBe(0);
    for (const eid of crowd) { expect(loadedInto[eid]).toBe(0); expect(Math.abs(posX[eid] - posX[carrier])).toBeLessThan(3 * TILE_SIZE); }
  });

  it('leaves burrowed units and plain Overlords out of it, and does not change with somebody inside', () => {
    lair();
    const [plain, carrier] = [UnitType.Overlord, UnitType.OverlordTransport].map((type) => unit(type, Faction.Zerg, at(20), at(20)));
    const [free, hidden] = [21, 22].map((col) => unit(UnitType.Zergling, Faction.Zerg, at(col), at(20)));
    burrowed[hidden] = 1;
    step(1, [board(plain, free)]);
    step(1, [board(carrier, hidden)]);
    expect([cargoCount[plain], cargoCount[carrier]]).toEqual([0, 0]);
    step(1, [board(carrier, free)]);
    step(13, [morph(carrier, UnitType.Overseer)]);
    expect([loadedInto[free], living(UnitType.Overseer).length]).toEqual([carrier, 0]);
    step(10, [{ type: CommandType.UnloadTransport, units: [carrier] }]);
    step(13, [morph(carrier, UnitType.Overseer)]);
    expect(living(UnitType.Overseer)).toHaveLength(1);
  });

  it('is faster than an Overlord with and without Pneumatized Carapace', () => {
    const speeds = (): number[] => [UnitType.Overlord, UnitType.OverlordTransport].map((type) => moveSpeed[unit(type, Faction.Zerg, at(30), at(30))] / TILE_SIZE);
    expect(speeds()).toEqual([0.902, 1.28].map((speed) => expect.closeTo(speed, 3)));
    bank.upgrades[UpgradeType.PneumatizedCarapace] = 1;
    expect(speeds()).toEqual([2.63, 3].map((speed) => expect.closeTo(speed, 3)));
  });

  it('has both forms on the card of an Overlord, and loading on that of a transport', () => {
    const card = (type: UnitType): Array<readonly [number, string | undefined, string]> =>
      commandCard({ world, owner: Faction.Zerg, page: 'main', groups: subgroupsOf(world, [unit(type, Faction.Zerg, at(30), at(30))]), resources: bank }).filter(({ slot }) => slot >= 10).map(({ slot, locked, label }) => [slot, locked, label] as const);
    expect(card(UnitType.Overlord)).toEqual([[11, 'Requires Lair', 'Generate Creep'], [10, 'Requires Lair', 'Morph to Overseer'], [12, 'Requires Lair', 'Morph to Overlord Transport']]);
    expect(card(UnitType.OverlordTransport).map(([, , label]) => label)).toEqual(['Generate Creep', 'Load', 'Unload All', 'Morph to Overseer']);
  });

  it('counts cargo as StarCraft II does', () => {
    expect([UnitType.Zergling, UnitType.Baneling, UnitType.Queen, UnitType.Ravager, UnitType.SwarmHost, UnitType.Ultralisk, UnitType.Ghost].map(typeSlots)).toEqual([1, 2, 2, 4, 4, 8, 2]);
  });
});
