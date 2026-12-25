import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, Faction, ResourceType, TILE_SIZE, TileType, UnitType, WorkerState } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import {
  addonEid, addonPending, addonType, buildingType, depotLowered, hpCurrent, hpMax, posX, posY, RESOURCE, resetComponents, resourceRemaining, resourceType,
  workerState, workerTargetEid,
} from '../../src/ecs/components';
import { createWorld, entityExists, hasComponents, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { siteAt, siteCentre } from '../../src/map/Footprint';
import { generateMap, isBuildable, SKIRMISH_MAPS, worldToTile, type MapData, type MapType } from '../../src/map/MapData';
import { findPath } from '../../src/map/Pathfinder';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { canPlace, siteProblem } from '../../src/systems/Construction';
import type { PlayerResources } from '../../src/types';

const STEP = 1 / 60;
/** Until a structure that fell is out of the way. */
const FALL = 0.4;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;

let world: World;
let map: MapData;
let resources: Record<number, PlayerResources>;
let simulation: Simulation | undefined;
let spawner: Spawner;
let time = 0;

function start(on: MapData): void {
  simulation?.dispose();
  world = createWorld();
  map = on;
  const player = (): PlayerResources => ({ minerals: 5000, gas: 5000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  simulation = new Simulation({ world, map, resources });
  spawner = new Spawner(world, map, resources);
  time = 0;
}

function plain(size = 64): MapData {
  const area = size * size;
  return {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: size, rows: size,
  };
}

beforeEach(() => start(plain()));
afterEach(() => {
  simulation?.dispose();
  simulation = undefined;
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

function step(seconds = STEP, ...commands: GameCommand[]): void {
  const spawn = (type: number, side: number, x: number, y: number): number => spawner.spawnUnitAt(type, side, x, y);
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation!.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: spawn, spawnProducedUnit: spawn, clearEntity: () => {}, spawnBuilding: (type, side, col, row) => spawner.spawnBuilding(type, side, col, row),
    });
  }
}

const terran = (type: BuildingType, col: number, row: number): number => spawner.spawnCompletedBuilding(type, Faction.Terran, col, row);
const open = (col: number, row: number): boolean => map.walkable[row * map.cols + col] === 1;
const fits = (type: BuildingType, col: number, row: number, side = Faction.Terran): boolean => canPlace(map, side, type, col, row);
const reason = (): string | undefined => { const { effect } = simulation!.lastCommandResults[0]; return effect?.status === 'rejected' ? effect.reason : effect?.status; };
const find = (test: (eid: number) => boolean): number[] => Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => eid > 0 && entityExists(world, eid) && test(eid));

describe('sites', () => {
  it('put structures of even size on the corner between four tiles', () => {
    expect(siteCentre(BuildingType.SupplyDepot, 20, 20)).toEqual({ x: 20 * TILE_SIZE, y: 20 * TILE_SIZE });
    expect(siteCentre(BuildingType.Barracks, 20, 20)).toEqual({ x: at(20), y: at(20) });
    for (const type of [BuildingType.SupplyDepot, BuildingType.Barracks, BuildingType.CommandCenter]) {
      const eid = terran(type, 20, 20);
      expect(worldToTile(posX[eid], posY[eid])).toEqual({ col: 20, row: 20 });
      expect(siteAt(type, posX[eid], posY[eid])).toEqual({ col: 20, row: 20 });
    }
  });

  it('follow the pointer: the middle of the structure stays within half a tile of it', () => {
    for (const type of [BuildingType.SupplyDepot, BuildingType.Barracks]) {
      for (let x = 10 * TILE_SIZE; x < 12 * TILE_SIZE; x += 5) {
        const site = siteAt(type, x, x);
        expect(Math.abs(siteCentre(type, site.col, site.row).x - x)).toBeLessThanOrEqual(TILE_SIZE / 2);
      }
    }
  });

  it('need creep under every tile of a Zerg structure', () => {
    for (let row = 10; row < 20; row++) for (let col = 10; col < 20; col++) map.creepMap[row * map.cols + col] = 1;
    expect(fits(BuildingType.SpawningPool, 18, 18, Faction.Zerg)).toBe(true);
    expect(fits(BuildingType.SpawningPool, 19, 18, Faction.Zerg)).toBe(false);
    expect(fits(BuildingType.SpineCrawler, 19, 19, Faction.Zerg)).toBe(true);
    expect(fits(BuildingType.SpineCrawler, 20, 19, Faction.Zerg)).toBe(false);
  });
});

describe('creep', () => {
  const creep = (left: number, top: number, right: number, bottom: number, on = 1): void => {
    for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) map.creepMap[row * map.cols + col] = on;
  };
  const problem = (type: BuildingType, col: number, row: number, side = Faction.Terran): string | null => siteProblem(map, side, type, col, row);

  it('keeps out every Terran structure that touches it, except gas works', () => {
    creep(20, 0, 63, 63);
    for (const type of [BuildingType.Barracks, BuildingType.SupplyDepot, BuildingType.CommandCenter, BuildingType.MissileTurret]) {
      const reach = Math.ceil(BUILDING_DEFS[type]!.tileWidth / 2);
      expect([type, problem(type, 20 - reach, 18)]).toEqual([type, null]);
      expect([type, problem(type, 21 - reach, 18)]).toEqual([type, 'on-creep']);
    }
    expect(problem(BuildingType.Hatchery, 21, 18, Faction.Zerg)).toBeNull();
    expect(problem(BuildingType.SpawningPool, 18, 18, Faction.Zerg)).toBe('needs-creep');
    for (let row = 29; row <= 31; row++) for (let col = 29; col <= 31; col++) { map.tiles[row * 64 + col] = TileType.Gas; map.walkable[row * 64 + col] = 0; }
    expect(problem(BuildingType.Refinery, 30, 30)).toBeNull();
    expect(problem(BuildingType.CommandCenter, 36, 45)).toBe('on-creep');
    creep(20, 0, 63, 63, 0);
    expect(problem(BuildingType.CommandCenter, 36, 30)).toBe('near-resources');
  });

  it('is the reason a worker, a landing structure and an add-on are turned away', () => {
    const scv = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(16), at(20));
    const barracks = terran(BuildingType.Barracks, 30, 30);
    const flying = terran(BuildingType.Barracks, 40, 40);
    creep(18, 18, 22, 22);
    step(STEP, { type: CommandType.BuildPlace, units: [scv], data: BuildingType.SupplyDepot, wx: 20 * TILE_SIZE, wy: 20 * TILE_SIZE });
    expect(reason()).toBe('on-creep');
    // Creep that comes under a standing Barracks does it no harm, but its add-on would need the ground clean
    creep(28, 28, 29, 29);
    step(STEP, { type: CommandType.Addon, units: [barracks], data: AddonType.TechLab });
    expect(reason()).toBe('on-creep');
    step(5);
    expect(hpCurrent[barracks]).toBe(hpMax[barracks]);
    creep(28, 28, 29, 29, 0);
    step(STEP, { type: CommandType.Addon, units: [barracks], data: AddonType.TechLab });
    expect(reason()).toBe('applied');
    step(STEP, { type: CommandType.LeaveGround, units: [flying] });
    step(3);
    creep(18, 18, 22, 22);
    step(STEP, { type: CommandType.Settle, units: [flying], data: BuildingType.Barracks, wx: at(20), wy: at(20) });
    expect(reason()).toBe('on-creep');
  });

  it('starves the structures that feed on it once it is gone, but no hatchery and no tumor', () => {
    const zerg = (type: BuildingType, col: number): number => spawner.spawnCompletedBuilding(type, Faction.Zerg, col, 20);
    const hatchery = zerg(BuildingType.Hatchery, 10);
    const near = zerg(BuildingType.SpawningPool, 16);
    const far = zerg(BuildingType.SpawningPool, 50);
    const works = zerg(BuildingType.Extractor, 40);
    step(20);
    expect([hatchery, near, works].map((eid) => hpMax[eid] - hpCurrent[eid])).toEqual([0, 0, 0]);
    // 1 hit point every 0.3332 s of StarCraft II's own time, less what it grows back meanwhile
    expect((hpMax[far] - hpCurrent[far]) / 20).toBeCloseTo(4.2 - 0.38, 0);
  });
});

describe('town halls and what is mined', () => {
  // The mask of FootprintMineralsRounded and FootprintGeyserRounded, layer NearResources
  it('stay three tiles away from minerals, but for the corners', () => {
    for (const col of [29, 30]) { map.tiles[30 * 64 + col] = TileType.Minerals; map.walkable[30 * 64 + col] = 0; }
    // A hall covers two tiles to each side of its middle
    expect(fits(BuildingType.CommandCenter, 35, 30)).toBe(false);
    expect(fits(BuildingType.CommandCenter, 36, 30)).toBe(true);
    expect(fits(BuildingType.CommandCenter, 35, 34)).toBe(false);
    expect(fits(BuildingType.CommandCenter, 35, 35)).toBe(true);
    expect([fits(BuildingType.CommandCenter, 24, 30), fits(BuildingType.CommandCenter, 23, 30)]).toEqual([false, true]);
    expect([fits(BuildingType.CommandCenter, 29, 35), fits(BuildingType.CommandCenter, 29, 36)]).toEqual([false, true]);
    // Everything else may stand right beside them
    expect(fits(BuildingType.Barracks, 32, 30)).toBe(true);
  });

  it('stand seven tiles from the middle of a geyser', () => {
    for (let row = 29; row <= 31; row++) for (let col = 29; col <= 31; col++) { map.tiles[row * 64 + col] = TileType.Gas; map.walkable[row * 64 + col] = 0; }
    expect(fits(BuildingType.CommandCenter, 36, 30)).toBe(false);
    expect(fits(BuildingType.CommandCenter, 37, 30)).toBe(true);
    expect(fits(BuildingType.Refinery, 30, 30)).toBe(true);
    expect(fits(BuildingType.Refinery, 31, 30)).toBe(false);
  });

  it('free the ground where a mineral field is used up', () => {
    start(generateMap(0));
    spawner.spawnResourceNodes();
    const field = find((eid) => resourceType[eid] === ResourceType.Mineral && hasComponents(world, eid, RESOURCE))[0];
    const { col, row } = worldToTile(posX[field], posY[field]);
    // Two tiles, with the middle of the field on the edge between them
    expect(posX[field]).toBe(col * TILE_SIZE);
    expect([open(col - 1, row), open(col, row)]).toEqual([false, false]);
    resourceRemaining[field] = 0;
    hpCurrent[field] = 0;
    step(FALL);
    expect([open(col - 1, row), open(col, row), isBuildable(map, col, row, 2, 1)]).toEqual([true, true, true]);
  });

  it('are mined by one worker each from places of their own, the nearer ones faster', () => {
    start(generateMap(0));
    spawner.spawnResourceNodes();
    terran(BuildingType.CommandCenter, 18, 17);
    const fields = find((eid) => resourceType[eid] === ResourceType.Mineral && Math.hypot(posX[eid] - at(18), posY[eid] - at(17)) < 10 * TILE_SIZE);
    expect(fields).toHaveLength(8);
    const workers = fields.map((field, i) => {
      const eid = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(15 + i % 6), at(13));
      workerTargetEid[eid] = field;
      workerState[eid] = WorkerState.MovingToResource;
      return eid;
    });
    const places = new Map<number, string>();
    const begun = new Map<number, number[]>();
    for (let i = 0; i < 40 / STEP; i++) {
      const before = workers.map((eid) => workerState[eid]);
      step();
      workers.forEach((eid, k) => {
        if (workerState[eid] !== WorkerState.Mining || before[k] === WorkerState.Mining) return;
        expect(workerTargetEid[eid]).toBe(fields[k]);
        const { col, row } = worldToTile(posX[eid], posY[eid]);
        places.set(eid, `${col},${row}`);
        begun.set(eid, [...begun.get(eid) ?? [], time]);
      });
    }
    expect(new Set(places.values()).size).toBe(8);
    const trip = (col: number, row: number): number => {
      const times = begun.get(workers[fields.findIndex((field) => posX[field] === col * TILE_SIZE && posY[field] === at(row))])!;
      return (times.at(-1)! - times[1]) / (times.length - 2);
    };
    // 2.35 s at the field and twice the way with the start and the braking of an SCV: 2.25 tiles straight above the hall, 3.55 to the back
    expect(trip(20, 11)).toBeCloseTo(5.1, 0);
    expect(trip(16, 10)).toBeCloseTo(5.8, 0);
    expect(trip(16, 10) - trip(20, 11)).toBeGreaterThan(0.5);
  });

  it('leave the geyser and its gas when the gas works fall', () => {
    start(generateMap(0));
    spawner.spawnResourceNodes();
    const geysers = find((eid) => resourceType[eid] === ResourceType.Gas);
    expect(geysers).toHaveLength(find((eid) => resourceType[eid] === ResourceType.Mineral).length / 4);
    const { col, row } = worldToTile(posX[geysers[0]], posY[geysers[0]]);
    const works = terran(BuildingType.Refinery, col, row);
    expect([posX[works], posY[works]]).toEqual([posX[geysers[0]], posY[geysers[0]]]);
    expect(fits(BuildingType.Refinery, col, row)).toBe(false);
    resourceRemaining[works] = 700;
    hpCurrent[works] = 0;
    step(FALL);
    expect([open(col, row), open(col + 1, row + 1)]).toEqual([false, false]);
    expect(fits(BuildingType.Refinery, col, row)).toBe(true);
    expect(resourceRemaining[terran(BuildingType.Refinery, col, row)]).toBe(700);
  });
});

describe('add-on ground', () => {
  const build = (eid: number): GameCommand => ({ type: CommandType.Addon, units: [eid], data: AddonType.TechLab });
  const ground = (): boolean[] => [open(22, 20), open(23, 20), open(22, 21), open(23, 21)];

  it('has to be free: 2x2 at the lower right', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    const depot = terran(BuildingType.SupplyDepot, 24, 22);
    step(STEP, build(eid));
    expect(reason()).toBe('invalid-location');
    expect([addonPending[eid], resources[Faction.Terran].minerals]).toEqual([0, 5000]);
    hpCurrent[depot] = 0;
    step(FALL);
    step(STEP, build(eid));
    expect(reason()).toBe('applied');
  });

  it('is closed from the first moment, and units standing there step aside', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, at(22), at(20));
    step(1, build(eid));
    expect(ground()).toEqual([false, false, false, false]);
    const tile = worldToTile(posX[marine], posY[marine]);
    expect(open(tile.col, tile.row)).toBe(true);
  });

  it('is given back when the work is called off or the add-on falls', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(STEP, build(eid));
    step(FALL, { type: CommandType.Cancel, units: [eid] });
    expect(ground()).toEqual([true, true, true, true]);
    step(26, build(eid));
    expect(addonType[eid]).toBe(AddonType.TechLab);
    expect(ground()).toEqual([false, false, false, false]);
    // A finished add-on outlives its structure
    const lab = addonEid[eid];
    hpCurrent[eid] = 0;
    step(FALL);
    expect(ground()).toEqual([false, false, false, false]);
    hpCurrent[lab] = 0;
    step(FALL);
    expect(ground()).toEqual([true, true, true, true]);
    expect(fits(BuildingType.SupplyDepot, 23, 21)).toBe(true);
  });
});

describe('a lowered Supply Depot', () => {
  it('can be walked over but not built on, and pushes units off when it comes up', () => {
    const depot = terran(BuildingType.SupplyDepot, 20, 20);
    const lower: GameCommand = { type: CommandType.DepotLower, units: [depot] };
    step(STEP, lower);
    expect([depotLowered[depot], open(19, 19), open(20, 20)]).toEqual([1, true, true]);
    expect(fits(BuildingType.SupplyDepot, 21, 21)).toBe(false);
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, posX[depot], posY[depot]);
    step(1, lower);
    expect([open(19, 19), open(20, 20)]).toEqual([false, false]);
    const tile = worldToTile(posX[marine], posY[marine]);
    expect(open(tile.col, tile.row)).toBe(true);
    step(STEP, lower);
    hpCurrent[depot] = 0;
    step(FALL);
    expect(fits(BuildingType.SupplyDepot, 20, 20)).toBe(true);
  });
});

describe('repair', () => {
  it.each([[-1, -1], [1, 1], [0, 1], [-1, 0]])('reaches a town hall from side %i,%i', (dx, dy) => {
    const hall = terran(BuildingType.CommandCenter, 30, 30);
    hpCurrent[hall] = 1000;
    const worker = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(30 + dx * 8), at(30 + dy * 8));
    step(6, { type: CommandType.Move, units: [worker], wx: posX[hall], wy: posY[hall] });
    expect(hpCurrent[hall]).toBeGreaterThan(1000);
  });

  it('goes on until a tank is whole, however far the SCV had to walk', () => {
    const tank = spawner.spawnUnitAt(UnitType.SiegeTank, Faction.Terran, at(30), at(30));
    hpCurrent[tank] = 100;
    const worker = spawner.spawnUnitAt(UnitType.SCV, Faction.Terran, at(20), at(23));
    step(12, { type: CommandType.Move, units: [worker], wx: posX[tank], wy: posY[tank], targetEid: tank });
    expect(hpCurrent[tank]).toBe(hpMax[tank]);
  });
});

/*
 * Walls as in StarCraft II: a Barracks between two Supply Depots closes the top of the main ramp, which is five tiles wide.
 * Sites are for the upper left; the other side is its mirror image. Iron Bastion has one wide ramp for main and natural and needs four structures.
 */
const RAMP_WALL: Wall = { foot: [31, 41], inside: [31, 24], parts: [[BuildingType.SupplyDepot, 28, 31], [BuildingType.Barracks, 30, 30], [BuildingType.SupplyDepot, 33, 31]] };
interface Wall { foot: [number, number]; inside: [number, number]; parts: [type: BuildingType, col: number, row: number][] }
const WALLS: Record<number, Wall> = {
  // Cliff right beside the ramp: one Depot is enough
  1: { ...RAMP_WALL, parts: RAMP_WALL.parts.slice(1) },
  // The cliff leaves four tiles here, enough for two Depots
  3: { ...RAMP_WALL, parts: [[BuildingType.SupplyDepot, 31, 31], [BuildingType.SupplyDepot, 33, 31]] },
  4: { foot: [48, 50], inside: [28, 50], parts: [[BuildingType.Barracks, 34, 47], [BuildingType.EngineeringBay, 34, 50], [BuildingType.SupplyDepot, 35, 53], [BuildingType.Barracks, 35, 55]] },
};

describe.each(SKIRMISH_MAPS.map((entry) => [entry.name, entry.type] as const))('wall on %s', (_name, type) => {
  it.each([['upper left', false], ['lower right', true]] as const)('closes the way into the main, %s', (_side, mirrored) => {
    start(generateMap(type as MapType));
    const { foot, inside, parts } = WALLS[type] ?? RAMP_WALL;
    const place = ([col, row]: [number, number]): [number, number] => mirrored ? [map.cols - 1 - col, map.rows - 1 - row] : [col, row];
    /** Whether somebody on foot gets from below to the inside, sides and corners as in the pathfinder. */
    const through = (): boolean => {
      const path = findPath(map, ...place(foot), ...place(inside));
      return path.length > 0 && path[path.length - 1].join() === place(inside).join();
    };
    expect(through()).toBe(true);
    const wall = parts.map(([kind, col, row]) => {
      // A site of even size is named by the tile below and to the right of its middle, which is another one after mirroring
      const odd = BUILDING_DEFS[kind]!.tileWidth % 2 === 1;
      const [c, r] = place([col, row]);
      const site = { col: c + (mirrored && !odd ? 1 : 0), row: r + (mirrored && !odd ? 1 : 0) };
      expect(fits(kind, site.col, site.row), `${kind} at ${site.col},${site.row}`).toBe(true);
      return terran(kind, site.col, site.row);
    });
    expect(through()).toBe(false);
    const depot = wall.reverse().find((eid) => buildingType[eid] === BuildingType.SupplyDepot);
    step(STEP, { type: CommandType.DepotLower, units: [depot!] });
    expect(through()).toBe(true);
  });
});
