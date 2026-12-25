import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, CommandMode, Faction, Mobility, ResourceType, TILE_SIZE, UnitType } from '../../src/constants';
import { MOBILE_FORMS } from '../../src/data/mobileStructures';
import {
  addonEid, addonPending, addonType, atkLastTime, ATTACK, buildingType, buildState, burrowed, commandMode, energy, faction, hpCurrent, isAir, isDetector, mobility, MOVEMENT, posX, posY, prodUnitType,
  rallyX, rallyY, resetComponents, resourceRemaining, resourceType, targetEntity, upgradingTo, workerBaseX, addResourceComponents,
} from '../../src/ecs/components';
import { addEntity, createWorld, entityExists, hasComponents, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { isBuildable, type MapData } from '../../src/map/MapData';
import { giveOrder } from '../../src/simulation/AiOrders';
import { unitOrders } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import type { SimulationEvent } from '../../src/simulation/SimulationEvents';
import { Spawner } from '../../src/simulation/Spawner';
import { assignDropOff } from '../../src/systems/DropOff';
import type { PlayerResources } from '../../src/types';

const STEP = 1 / 60;
const SIZE = 64;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;
/** Near enough to a point to have got there, in px. */
const ARRIVED = 9;
/** Up or down for a Terran structure. */
const LIFT = 2 / 1.4 + 0.05;

let world: World;
let map: MapData;
let resources: Record<number, PlayerResources>;
let simulation: Simulation;
let spawner: Spawner;
let time: number;
let owner: Faction;
let events: SimulationEvent[];

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  map = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 2000, gas: 2000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  events = [];
  simulation = new Simulation({ world, map, resources, events: { emit: (event) => { events.push(event); } } });
  spawner = new Spawner(world, map, resources);
  time = 0;
  owner = Faction.Terran;
});

afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

function step(seconds = STEP, ...commands: GameCommand[]): void {
  const spawn = (type: number, side: number, x: number, y: number): number => spawner.spawnUnitAt(type, side, x, y);
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: owner, fogEnabled: false,
      spawnUnit: spawn, spawnProducedUnit: spawn, clearEntity: () => {}, spawnBuilding: (type, side, col, row) => spawner.spawnBuilding(type, side, col, row),
    });
  }
}

const terran = (type: BuildingType, col: number, row: number): number => spawner.spawnCompletedBuilding(type, Faction.Terran, col, row);
const unit = (type: UnitType, side: Faction, col: number, row: number): number => spawner.spawnUnitAt(type, side, at(col), at(row));
const lift = (...units: number[]): GameCommand => ({ type: CommandType.LeaveGround, units });
const land = (eid: number, col: number, row: number, shiftHeld = false): GameCommand => ({ type: CommandType.Settle, units: [eid], wx: at(col), wy: at(row), data: buildingType[eid], shiftHeld });
const move = (eid: number, col: number, row: number, shiftHeld = false): GameCommand => ({ type: CommandType.Move, units: [eid], wx: at(col), wy: at(row), shiftHeld });
const open = (col: number, row: number): boolean => map.walkable[row * SIZE + col] === 1;
const lastEffect = (): string | undefined => { const { effect } = simulation.lastCommandResults[0]; return effect?.status === 'rejected' ? effect.reason : effect?.status; };
const count = (type: BuildingType): number => {
  let n = 0;
  for (let eid = 1; eid < world.nextEid; eid++) if (buildingType[eid] === type && hpCurrent[eid] > 0 && entityExists(world, eid)) n++;
  return n;
};
const airborne = (type: BuildingType, col: number, row: number): number => { const eid = terran(type, col, row); step(LIFT, lift(eid)); return eid; };

describe('lifting off and landing', () => {
  it.each([BuildingType.CommandCenter, BuildingType.OrbitalCommand, BuildingType.Barracks, BuildingType.Factory, BuildingType.Starport])('takes 1.43 seconds each way for structure %i', (type) => {
    const eid = terran(type, 20, 20);
    step(1.35, lift(eid));
    expect([mobility[eid], isAir[eid]]).toEqual([Mobility.Rising, 0]);
    step(0.15);
    expect([mobility[eid], isAir[eid]]).toEqual([Mobility.Loose, 1]);
    step(1.35, land(eid, 20, 20));
    expect([mobility[eid], isAir[eid]]).toEqual([Mobility.Settling, 1]);
    step(0.15);
    expect([mobility[eid], isAir[eid], posX[eid]]).toEqual([Mobility.Fixed, 0, at(20)]);
    expect(hasComponents(world, eid, MOVEMENT)).toBe(false);
  });

  it('is not for a Planetary Fortress, a Bunker or an unfinished Barracks', () => {
    for (const type of [BuildingType.PlanetaryFortress, BuildingType.Bunker]) {
      const eid = terran(type, type === BuildingType.Bunker ? 10 : 20, 20);
      step(STEP, lift(eid));
      expect(simulation.lastCommandResults[0]).toMatchObject({ status: 'rejected', reason: 'incapable-actor' });
      expect(mobility[eid]).toBe(Mobility.Fixed);
    }
    const site = spawner.spawnBuilding(BuildingType.Barracks, Faction.Terran, 40, 40);
    step(STEP, lift(site));
    expect(mobility[site]).toBe(Mobility.Fixed);
  });

  it('frees the ground at once and blocks the new site as soon as it comes down', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    expect(open(20, 20)).toBe(false);
    step(STEP, lift(eid));
    for (let row = 19; row <= 21; row++) for (let col = 19; col <= 21; col++) expect(open(col, row)).toBe(true);
    step(LIFT);
    step(5, land(eid, 25, 20));
    expect(mobility[eid]).toBe(Mobility.Settling);
    for (let row = 19; row <= 21; row++) for (let col = 24; col <= 26; col++) expect(open(col, row)).toBe(false);
    expect(open(20, 20)).toBe(true);
  });

  it('flies 1.31 tiles a second, straight over whatever is below', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    terran(BuildingType.SupplyDepot, 25, 20);
    step(5, move(eid, 40, 20));
    expect((posX[eid] - at(20)) / TILE_SIZE).toBeCloseTo(1.3125 * 5, 0);
    expect(posY[eid]).toBeCloseTo(at(20), 0);
  });

  it('sends units standing on the site away and traps nobody', () => {
    const eid = airborne(BuildingType.CommandCenter, 20, 20);
    const guests = [unit(UnitType.Marine, Faction.Terran, 40, 20), unit(UnitType.Marine, Faction.Terran, 41, 21), unit(UnitType.Zergling, Faction.Zerg, 39, 19)];
    for (const guest of guests) hpCurrent[guest] = 5000;
    step(25, land(eid, 40, 20));
    expect(mobility[eid]).toBe(Mobility.Fixed);
    for (const guest of guests) expect(open(Math.floor(posX[guest] / TILE_SIZE), Math.floor(posY[guest] / TILE_SIZE))).toBe(true);
  });

  it('does not come down on a unit that dug in, and moves one that holds its position', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    const roach = unit(UnitType.Roach, Faction.Terran, 24, 20);
    burrowed[roach] = 1;
    step(5, land(eid, 24, 20));
    expect(mobility[eid]).toBe(Mobility.Loose);
    const marine = unit(UnitType.Marine, Faction.Terran, 24, 26);
    step(12, { type: CommandType.HoldPosition, units: [marine] }, land(eid, 24, 26));
    expect(mobility[eid]).toBe(Mobility.Fixed);
    expect(open(Math.floor(posX[marine] / TILE_SIZE), Math.floor(posY[marine] / TILE_SIZE))).toBe(true);
  });

  it('is refused where nothing can be built, now or on arrival', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    terran(BuildingType.SupplyDepot, 30, 30);
    step(STEP, land(eid, 30, 30));
    expect(lastEffect()).toBe('invalid-location');
    step(STEP, land(eid, 26, 20));
    expect(lastEffect()).toBe('applied');
    terran(BuildingType.SupplyDepot, 26, 20);
    step(6);
    expect(mobility[eid]).toBe(Mobility.Loose);
    expect(events).toContainEqual({ type: 'build-failed', faction: Faction.Terran, reason: 'invalid-location' });
    expect(commandMode[eid]).toBe(CommandMode.Idle);
  });

  it('gives no ground back twice when it is shot down in the air over another structure', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    const depot = terran(BuildingType.SupplyDepot, 24, 20);
    step(3.1, move(eid, 24, 20));
    hpCurrent[eid] = 0;
    step(1);
    expect(entityExists(world, eid)).toBe(false);
    expect(hpCurrent[depot]).toBeGreaterThan(0);
    expect(open(24, 20)).toBe(false);
  });

  it('opens the site again when it dies while landing', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    step(0.5, land(eid, 20, 20));
    expect(open(20, 20)).toBe(false);
    hpCurrent[eid] = 0;
    step(1);
    expect(open(20, 20)).toBe(true);
  });

  it('puts one structure down per click and the next one on the next', () => {
    const [a, b] = [terran(BuildingType.Barracks, 10, 10), terran(BuildingType.Barracks, 16, 10)];
    step(LIFT, lift(a, b));
    const both = (col: number): GameCommand => ({ type: CommandType.Settle, units: [a, b], wx: at(col), wy: at(16), data: BuildingType.Barracks });
    step(STEP, both(10));
    step(STEP, both(16));
    step(10);
    expect([mobility[a], mobility[b]]).toEqual([Mobility.Fixed, Mobility.Fixed]);
    expect([posX[a], posX[b]].sort((x, y) => x - y)).toEqual([at(10), at(16)]);
  });
});

describe('a structure in the air', () => {
  it('is hit by what shoots up and by nothing else', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    const roach = unit(UnitType.Roach, Faction.Zerg, 20, 23);
    step(3);
    expect([atkLastTime[roach], hpCurrent[eid]]).toEqual([0, 1000]);
    unit(UnitType.Hydralisk, Faction.Zerg, 20, 24);
    step(3);
    expect(hpCurrent[eid]).toBeLessThan(1000);
    expect(targetEntity[roach]).not.toBe(eid);
  });

  it('is a ground target again once it stands', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    step(LIFT + 0.1, land(eid, 20, 20));
    unit(UnitType.Roach, Faction.Zerg, 20, 24);
    step(3);
    expect(hpCurrent[eid]).toBeLessThan(1000);
  });

  it('makes, researches, adds and upgrades nothing, for the player and the computer alike', () => {
    const barracks = airborne(BuildingType.Barracks, 20, 20);
    const hall = airborne(BuildingType.CommandCenter, 40, 20);
    const orbital = airborne(BuildingType.OrbitalCommand, 40, 40);
    energy[orbital] = 200;
    const orders: GameCommand[] = [
      { type: CommandType.Produce, units: [barracks], data: 0 }, { type: CommandType.Addon, units: [barracks], data: AddonType.TechLab },
      { type: CommandType.BuildingUpgrade, units: [hall], data: BuildingType.OrbitalCommand }, { type: CommandType.ScannerSweep, units: [orbital], wx: at(5), wy: at(5) },
    ];
    step(STEP, ...orders);
    expect(simulation.lastCommandResults.map(({ status }) => status)).toEqual(['rejected', 'rejected', 'rejected', 'rejected']);
    for (const order of orders) giveOrder(world, order);
    step();
    expect([prodUnitType[barracks], addonPending[barracks], upgradingTo[hall]]).toEqual([0, 0, 0]);
    expect(energy[orbital]).toBeGreaterThanOrEqual(150);
    expect(resources[Faction.Terran].minerals).toBe(2000);
  });

  it('cannot leave while it works', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(STEP, { type: CommandType.Produce, units: [eid], data: 0 });
    step(STEP, lift(eid));
    expect(lastEffect()).toBe('invalid-state');
    expect(mobility[eid]).toBe(Mobility.Fixed);
    step(20);
    step(STEP, lift(eid));
    expect(mobility[eid]).toBe(Mobility.Rising);
  });

  it('takes no cargo from workers', () => {
    const hall = terran(BuildingType.CommandCenter, 20, 20);
    const far = terran(BuildingType.CommandCenter, 50, 20);
    const worker = unit(UnitType.SCV, Faction.Terran, 24, 24);
    expect(assignDropOff(world, worker)).toBe(true);
    expect(workerBaseX[worker]).toBe(posX[hall]);
    step(STEP, lift(hall));
    expect(assignDropOff(world, worker)).toBe(true);
    expect(workerBaseX[worker]).toBe(posX[far]);
    step(STEP, lift(far));
    expect(assignDropOff(world, worker)).toBe(false);
  });

  it('keeps its supply and still counts as a structure of its owner', () => {
    const before = resources[Faction.Terran].supplyProvided;
    const eid = terran(BuildingType.CommandCenter, 20, 20);
    step(LIFT, lift(eid));
    expect(resources[Faction.Terran].supplyProvided).toBe(before + 15);
    expect(count(BuildingType.CommandCenter)).toBe(1);
  });

  it('loses its rally point and takes a new one only on the ground', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(STEP, move(eid, 30, 30));
    expect(rallyX[eid]).toBe(at(30));
    step(LIFT, lift(eid));
    step(STEP, move(eid, 22, 20));
    expect([rallyX[eid], rallyY[eid]]).toEqual([-1, -1]);
  });

  it('flies to a mineral field like to any other point', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    const patch = addEntity(world);
    addResourceComponents(world, patch);
    posX[patch] = at(24); posY[patch] = at(20);
    resourceType[patch] = ResourceType.Mineral;
    resourceRemaining[patch] = hpCurrent[patch] = 1500;
    step(4, move(eid, 24, 20));
    expect(Math.abs(posX[eid] - at(24))).toBeLessThan(ARRIVED);
  });
});

describe('orders in line', () => {
  it('wait until the structure is up', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(STEP, lift(eid));
    step(1, move(eid, 25, 20));
    expect(posX[eid]).toBe(at(20));
    step(6);
    expect(Math.abs(posX[eid] - at(25))).toBeLessThan(ARRIVED);
  });

  it('run one after the other: up, there, back and down', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(STEP, lift(eid), move(eid, 25, 20, true), move(eid, 25, 25, true), land(eid, 20, 25, true));
    expect(unitOrders(world).count(eid)).toBe(3);
    step(5.5);
    expect(posX[eid]).toBeGreaterThan(at(24));
    step(12);
    expect([mobility[eid], posX[eid], posY[eid]]).toEqual([Mobility.Fixed, at(20), at(25)]);
    expect(unitOrders(world).count(eid)).toBe(0);
  });

  it('can end with taking off again', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    step(STEP, land(eid, 20, 20), { ...lift(eid), shiftHeld: true }, move(eid, 23, 20, true));
    step(LIFT);
    expect(mobility[eid]).toBe(Mobility.Rising);
    step(LIFT + 3);
    expect([mobility[eid], Math.round(posX[eid] / 16)]).toEqual([Mobility.Loose, Math.round(at(23) / 16)]);
  });

  it('are dropped by Stop, and a patrol goes on until then', () => {
    const eid = airborne(BuildingType.Barracks, 20, 20);
    step(6, { type: CommandType.Patrol, units: [eid], wx: at(23), wy: at(20) });
    expect(commandMode[eid]).toBe(CommandMode.Patrol);
    step(STEP, { type: CommandType.Stop, units: [eid] });
    const x = posX[eid];
    step(1);
    expect(posX[eid]).toBeCloseTo(x, 1);
    step(STEP, { type: CommandType.HoldPosition, units: [eid] });
    expect(commandMode[eid]).toBe(CommandMode.HoldPosition);
  });

  it('never stick to a structure that stands', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(1, move(eid, 30, 30), { type: CommandType.HoldPosition, units: [eid] }, { type: CommandType.Patrol, units: [eid], wx: at(5), wy: at(5) });
    expect(unitOrders(world).count(eid)).toBe(0);
    step(LIFT + 1, lift(eid));
    expect(posX[eid]).toBe(at(20));
  });
});

describe('add-ons', () => {
  function equipped(type: BuildingType, addon: AddonType.TechLab | AddonType.Reactor, col: number, row: number): number {
    const eid = terran(type, col, row);
    spawner.spawnAddon(eid, addon);
    return eid;
  }

  it('stay behind with 400 life and keep others from building there', () => {
    const eid = equipped(BuildingType.Barracks, AddonType.TechLab, 20, 20);
    step(LIFT, lift(eid));
    expect(addonType[eid]).toBe(AddonType.None);
    expect(count(BuildingType.TechLab)).toBe(1);
    const lab = Array.from({ length: world.nextEid }, (_, i) => i).find((i) => buildingType[i] === BuildingType.TechLab)!;
    expect([hpCurrent[lab], faction[lab], buildState[lab]]).toEqual([400, Faction.Terran, BuildState.Complete]);
    // 2x2 beside the lower right of the building
    expect(isBuildable(map, 22, 20, 1, 1)).toBe(false);
    expect(isBuildable(map, 23, 21, 1, 1)).toBe(false);
    expect(isBuildable(map, 24, 20, 1, 1)).toBe(true);
    expect([open(22, 20), open(23, 21), open(24, 21)]).toEqual([false, false, true]);
  });

  it('go to whichever of the three lands beside them', () => {
    const barracks = equipped(BuildingType.Barracks, AddonType.Reactor, 20, 20);
    const starport = terran(BuildingType.Starport, 26, 27);
    step(LIFT, lift(barracks, starport));
    step(8, move(barracks, 10, 20), land(starport, 20, 20));
    step(4);
    expect(mobility[starport]).toBe(Mobility.Fixed);
    expect(addonType[starport]).toBe(AddonType.Reactor);
    expect(count(BuildingType.Reactor)).toBe(1);
    expect([isBuildable(map, 23, 20, 1, 1), open(23, 20)]).toEqual([false, false]);
    step(STEP, { type: CommandType.Produce, units: [starport], data: 0 }, { type: CommandType.Produce, units: [starport], data: 0 });
    expect(prodUnitType[starport]).toBeGreaterThan(0);
  });

  it('stay alone when a structure lands a tile off or already has one', () => {
    const barracks = equipped(BuildingType.Barracks, AddonType.TechLab, 20, 20);
    step(LIFT, lift(barracks));
    step(LIFT + 2, land(barracks, 19, 20));
    expect([mobility[barracks], addonType[barracks]]).toEqual([Mobility.Fixed, AddonType.None]);
    expect(count(BuildingType.TechLab)).toBe(1);
  });

  it('can be shot, and free the ground when they are gone', () => {
    const eid = equipped(BuildingType.Barracks, AddonType.TechLab, 20, 20);
    step(LIFT, lift(eid));
    unit(UnitType.Roach, Faction.Zerg, 23, 23);
    step(60);
    expect(count(BuildingType.TechLab)).toBe(0);
    expect(isBuildable(map, 22, 20, 2, 2)).toBe(true);
  });

  it('hold their building down while they go up', () => {
    const eid = terran(BuildingType.Barracks, 20, 20);
    step(STEP, { type: CommandType.Addon, units: [eid], data: AddonType.TechLab });
    expect([addonPending[eid], buildState[addonEid[eid]]]).toEqual([AddonType.TechLab, BuildState.UnderConstruction]);
    step(STEP, lift(eid));
    expect(mobility[eid]).toBe(Mobility.Fixed);
  });

  it('are never placed by a worker', () => {
    const worker = unit(UnitType.SCV, Faction.Terran, 20, 20);
    step(1, { type: CommandType.BuildPlace, units: [worker], data: BuildingType.TechLab, wx: at(20), wy: at(20) });
    expect(count(BuildingType.TechLab)).toBe(0);
  });
});

describe('crawlers', () => {
  let hatchery: number;
  beforeEach(() => {
    owner = Faction.Zerg;
    hatchery = spawner.spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, 20, 20);
    for (let row = 12; row <= 28; row++) for (let col = 12; col <= 28; col++) map.creepMap[row * SIZE + col] = 1;
  });
  const crawler = (type: BuildingType, col: number, row: number): number => { const eid = spawner.spawnCompletedBuilding(type, Faction.Zerg, col, row); return eid; };

  it('come loose in 0.71 seconds; the Spine Crawler takes 8.57 to root and the Spore Crawler 2.86', () => {
    const spine = crawler(BuildingType.SpineCrawler, 25, 20);
    const spore = crawler(BuildingType.SporeCrawler, 25, 24);
    step(0.65, lift(spine, spore));
    expect(mobility[spine]).toBe(Mobility.Rising);
    step(0.1);
    expect([mobility[spine], mobility[spore], isAir[spine]]).toEqual([Mobility.Loose, Mobility.Loose, 0]);
    step(2.8, land(spine, 25, 20), land(spore, 25, 24));
    expect(mobility[spore]).toBe(Mobility.Settling);
    step(0.12);
    expect([mobility[spine], mobility[spore]]).toEqual([Mobility.Settling, Mobility.Fixed]);
    step(5.55);
    expect(mobility[spine]).toBe(Mobility.Settling);
    step(0.15);
    expect(mobility[spine]).toBe(Mobility.Fixed);
  });

  it('walk 1.4 tiles a second and 2.5 times that on creep', () => {
    expect(MOBILE_FORMS[BuildingType.SpineCrawler]).toMatchObject({ speed: 1.4, onCreep: 2.5 });
    const spine = crawler(BuildingType.SpineCrawler, 14, 26);
    const start = posX[spine];
    step(0.75, lift(spine));
    step(2, move(spine, 28, 26));
    expect((posX[spine] - start) / TILE_SIZE).toBeCloseTo(7, 0);
    posX[spine] = at(40);
    step(2, move(spine, 60, 26));
    expect((posX[spine] - at(40)) / TILE_SIZE).toBeCloseTo(2.8, 0);
  });

  it('do not shoot or detect on their roots, and do both again afterwards', () => {
    const spine = crawler(BuildingType.SpineCrawler, 25, 20);
    const spore = crawler(BuildingType.SporeCrawler, 25, 24);
    step(0.8, lift(spine, spore));
    const marine = unit(UnitType.Marine, Faction.Terran, 28, 20);
    hpCurrent[marine] = 5000;
    step(2);
    expect(hpCurrent[marine]).toBe(5000);
    expect([hasComponents(world, spine, ATTACK), isDetector[spore]]).toEqual([false, 0]);
    hpCurrent[spine] = 5000;
    step(9, land(spine, 25, 20), land(spore, 25, 24));
    step(3);
    expect(hpCurrent[marine]).toBeLessThan(5000);
    expect(isDetector[spore]).toBe(1);
  });

  it('need creep to root', () => {
    const spine = crawler(BuildingType.SpineCrawler, 25, 20);
    step(0.8, lift(spine));
    step(STEP, land(spine, 45, 45));
    expect(lastEffect()).toBe('needs-creep');
    step(4, land(spine, 27, 20));
    expect(mobility[spine]).toBe(Mobility.Settling);
    expect(open(27, 20)).toBe(false);
    expect(open(25, 20)).toBe(true);
  });

  it('can be told to stop rooting, but a landing goes on', () => {
    const spine = crawler(BuildingType.SpineCrawler, 25, 20);
    step(0.8, lift(spine));
    step(1, land(spine, 25, 20));
    expect(mobility[spine]).toBe(Mobility.Settling);
    step(STEP, { type: CommandType.Cancel, units: [spine] });
    expect(mobility[spine]).toBe(Mobility.Loose);
    expect(open(25, 20)).toBe(true);
    step(2, move(spine, 27, 22));
    expect(Math.abs(posX[spine] - at(27))).toBeLessThan(ARRIVED);
  });

  it('walk along with an attack without fighting, and around the hatchery', () => {
    const spine = crawler(BuildingType.SpineCrawler, 16, 20);
    step(0.8, lift(spine));
    step(8, { type: CommandType.AttackMove, units: [spine], wx: at(24), wy: at(20) });
    expect(Math.abs(posX[spine] - at(24))).toBeLessThan(ARRIVED);
    expect(hpCurrent[hatchery]).toBeGreaterThan(0);
  });

  it('give up on a spot that another one took first', () => {
    const [a, b] = [crawler(BuildingType.SporeCrawler, 25, 18), crawler(BuildingType.SporeCrawler, 25, 26)];
    step(0.8, lift(a, b));
    step(STEP, land(a, 25, 21), land(b, 25, 21));
    step(12);
    expect([mobility[a], mobility[b]].sort()).toEqual([Mobility.Fixed, Mobility.Loose]);
    expect(events.some((event) => event.type === 'build-failed')).toBe(true);
  });
});
