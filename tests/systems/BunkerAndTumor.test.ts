import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, CommandMode, CREEP_TUMOR_COOLDOWN, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import {
  bodyRadius, buildingType, buildProgress, buildState, buildTimeTotal, burrowed, cargoCapacity, cargoCount, commandMode, energy, hpCurrent, hpMax, loadedInto, posX, posY, resetComponents, stimEndTime, tumorReadyAt, UNIT_TYPE,
} from '../../src/ecs/components';
import { createWorld, entityExists, hasComponents, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { isBuildable, markBuildingTiles, type MapData } from '../../src/map/MapData';
import { giveOrder } from '../../src/simulation/AiOrders';
import { Simulation } from '../../src/simulation/Simulation';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 50;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let map: MapData;
let resources: Record<number, PlayerResources>;
let simulation: Simulation;
let time: number;
let owner: Faction;

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  map = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  simulation = new Simulation({ world, map, resources });
  time = 0;
  owner = Faction.Terran;
});

afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

function structure(type: BuildingType, faction: Faction, col: number, row: number, state = BuildState.Complete): number {
  const def = BUILDING_DEFS[type]!;
  const eid = spawnBuilding(world, { factionId: faction, buildingTypeId: type, x: at(col), y: at(row), hp: def.hp, buildStateId: state, width: def.tileWidth * TILE_SIZE, height: def.tileHeight * TILE_SIZE });
  buildTimeTotal[eid] = def.buildTime;
  bodyRadius[eid] = (def.tileWidth * TILE_SIZE) / 2;
  if (type === BuildingType.CreepTumor) (map.taken ??= new Set()).add(row * SIZE + col);
  else markBuildingTiles(map, col, row, def.tileWidth, def.tileHeight);
  return eid;
}

function step(seconds = STEP, commands: GameCommand[] = []): void {
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: owner, fogEnabled: false,
      spawnUnit: () => 0, spawnProducedUnit: () => 0, clearEntity: () => {},
      spawnBuilding: (type, faction, col, row) => structure(type, faction, col, row, BuildState.UnderConstruction),
    });
  }
}

describe('Bunker', () => {
  const marine = (x: number, y: number): number => spawnUnit(world, { x: at(x), y: at(y), unitTypeId: UnitType.Marine, factionId: Faction.Terran, hp: 45, damage: 6, range: 5 * TILE_SIZE, cooldown: 610 });
  function bunker(): number {
    const eid = structure(BuildingType.Bunker, Faction.Terran, 20, 20);
    cargoCapacity[eid] = 4;
    return eid;
  }
  const load = (into: number, eid: number): GameCommand => ({ type: CommandType.LoadTransport, units: [into], data: eid });

  it('takes four slots of infantry, two for a Marauder, and nothing else', () => {
    const post = bunker();
    const crew = [marine(17, 20), marine(17, 21), marine(17, 19)];
    const marauder = spawnUnit(world, { x: at(23), y: at(20), unitTypeId: UnitType.Marauder, factionId: Faction.Terran });
    const tank = spawnUnit(world, { x: at(20), y: at(23), unitTypeId: UnitType.SiegeTank, factionId: Faction.Terran });
    step(2, [load(post, tank), load(post, marauder), ...crew.map((eid) => load(post, eid))]);
    expect(loadedInto[tank]).toBe(0);
    expect(loadedInto[marauder]).toBe(post);
    expect(crew.filter((eid) => loadedInto[eid] === post)).toHaveLength(2);
    expect(cargoCount[post]).toBe(4);
    step(STEP, [{ type: CommandType.UnloadTransport, units: [post] }]);
    expect(cargoCount[post]).toBe(0);
    expect(map.walkable[Math.floor(posY[marauder] / TILE_SIZE) * SIZE + Math.floor(posX[marauder] / TILE_SIZE)]).toBe(1);
  });

  it('shoots one tile further from inside, and the garrison cannot be hit', () => {
    const post = bunker();
    const shooter = marine(18, 20);
    // 5.7 tiles from the wall: out of a Marine's reach, inside a bunker's, whose 6 count from a quarter of a tile inside the wall
    const roach = spawnUnit(world, { x: at(20) + (1.5 + 5.7) * TILE_SIZE, y: at(20), unitTypeId: UnitType.Roach, factionId: Faction.Zerg, hp: 145, damage: 16, range: 9 * TILE_SIZE, cooldown: 1430 });
    commandMode[roach] = CommandMode.HoldPosition;
    step(3, [load(post, shooter)]);
    expect(loadedInto[shooter]).toBe(post);
    expect(hpCurrent[roach]).toBeLessThan(145);
    expect(hpCurrent[shooter]).toBe(45);
    expect(hpCurrent[post]).toBeLessThan(400);
  });

  it('lets the garrison stim but not walk off, and survive the bunker', () => {
    const post = bunker();
    const crew = marine(18, 20);
    resources[Faction.Terran].upgrades[UpgradeType.StimPack] = 1;
    step(1, [load(post, crew)]);
    step(1, [{ type: CommandType.Stim, units: [crew] }, { type: CommandType.Move, units: [crew], wx: at(40), wy: at(40) }]);
    expect(stimEndTime[crew]).toBeGreaterThan(time);
    expect(posX[crew]).toBe(posX[post]);
    hpCurrent[post] = 0;
    step(0.1);
    expect(loadedInto[crew]).toBe(0);
    expect(hpCurrent[crew]).toBeGreaterThan(0);
    expect(hasComponents(world, crew, UNIT_TYPE)).toBe(true);
  });

  it('gives back 75 minerals when salvaged', () => {
    const post = bunker();
    const crew = marine(18, 20);
    step(1, [load(post, crew)]);
    step(5, [{ type: CommandType.Salvage, units: [post] }]);
    expect(resources[Faction.Terran].minerals).toBe(1075);
    expect(hpCurrent[post]).toBe(0);
    expect(loadedInto[crew]).toBe(0);
  });
});

describe('Creep tumor', () => {
  const plant = (source: number, col: number, row: number): GameCommand => ({ type: CommandType.PlantTumor, units: [source], wx: at(col), wy: at(row) });
  const tumors = (): number[] => Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => eid > 0 && buildingType[eid] === BuildingType.CreepTumor && hpCurrent[eid] > 0 && entityExists(world, eid));

  beforeEach(() => { owner = Faction.Zerg; structure(BuildingType.Hatchery, Faction.Zerg, 12, 25); });

  function queen(charge: number): number {
    const eid = spawnUnit(world, { x: at(18), y: at(25), unitTypeId: UnitType.Queen, factionId: Faction.Zerg, hp: 175 });
    energy[eid] = charge;
    return eid;
  }

  it('is laid on creep by a Queen for 25 energy', () => {
    const mother = queen(50);
    step();
    step(4, [plant(mother, 40, 25)]);
    expect(tumors()).toHaveLength(0);
    posX[mother] = at(18);
    step(6, [plant(mother, 22, 25)]);
    expect(tumors()).toHaveLength(1);
    expect(energy[mother]).toBeGreaterThanOrEqual(25);
    expect(energy[mother]).toBeLessThan(40);
    expect(map.walkable[25 * SIZE + 22]).toBe(1);
    expect(isBuildable(map, 22, 25, 1, 1)).toBe(false);
  });

  it('takes the Queen 1.43 seconds, and nothing if she is called away', () => {
    const mother = queen(50);
    step();
    step(1.3, [plant(mother, 18, 26)]);
    expect(tumors()).toHaveLength(0);
    step(0.2);
    expect(tumors()).toHaveLength(1);
    step(1, [plant(mother, 18, 24)]);
    step(3, [{ type: CommandType.Move, units: [mother], wx: at(20), wy: at(25) }]);
    expect(tumors()).toHaveLength(1);
    expect(energy[mother]).toBeGreaterThan(25);
    // The computer waits for itself
    posX[mother] = at(18);
    step(1, [plant(mother, 18, 24)]);
    giveOrder(world, { type: CommandType.Move, units: [mother], wx: at(20), wy: at(25) });
    step(1);
    expect(tumors()).toHaveLength(2);
  });

  it('burrows, carries creep further and spreads exactly once', () => {
    step();
    const first = structure(BuildingType.CreepTumor, Faction.Zerg, 23, 25, BuildState.UnderConstruction);
    hpMax[first] = 50;
    step(11.2);
    expect(burrowed[first]).toBe(1);
    step(STEP, [plant(first, 24, 25)]);
    expect(tumors()).toHaveLength(1);
    step(CREEP_TUMOR_COOLDOWN);
    expect(map.creepMap[25 * SIZE + 32]).toBe(1);
    step(STEP, [plant(first, 34, 25)]);
    expect(tumors()).toHaveLength(1);
    step(STEP, [plant(first, 32, 25)]);
    expect(tumors()).toHaveLength(2);
    expect(tumorReadyAt[first]).toBe(0);
    // Nine tiles at 5.6 a second: out of reach until it lands, and hardly growing
    const second = tumors().find((eid) => eid !== first)!;
    step(1.5);
    expect(loadedInto[second]).toBe(second);
    expect(buildProgress[second]).toBeLessThan(0.02);
    step(0.2);
    expect(loadedInto[second]).toBe(0);
    step(10.3);
    expect(buildState[second]).toBe(BuildState.UnderConstruction);
    step(0.4);
    expect(buildState[second]).toBe(BuildState.Complete);
    step(STEP, [plant(first, 26, 25)]);
    expect(tumors()).toHaveLength(2);
  });
});
