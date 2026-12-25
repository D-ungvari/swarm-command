import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, CommandMode, Faction, ResourceType, TILE_SIZE, UnitType, WorkerState } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { isAddon } from '../../src/data/mobileStructures';
import { ADDON_DEFS } from '../../src/data/techTree';
import {
  addonPending, addonType, buildingType, buildState, commandMode, hpCurrent, posX, posY, prodQueueLen, prodUnitType, resetComponents, rallyTargetEid, resourceRemaining, workerCarrying,
  workerState, workerTargetEid,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { markBuildingTiles, type MapData } from '../../src/map/MapData';
import type { CommandEnvelope } from '../../src/simulation/Commands';
import { forEachPlannedSite, overlapsPlannedSite, waitingBuilds } from '../../src/systems/Construction';
import { recordWorkerCargoKind, setOrderRelationship } from '../../src/simulation/OrderTransitions';
import { Simulation } from '../../src/simulation/Simulation';
import { SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnResource, spawnUnit, spawnWorker } from '../helpers';

const STEP = 1 / 60;
const SIZE = 40;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

function flatMap(): MapData {
  const area = SIZE * SIZE;
  return {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
}

describe('worker jobs and add-ons', () => {
  let world: World;
  let map: MapData;
  let resources: Record<number, PlayerResources>;
  let events: SimulationEventQueue;
  let simulation: Simulation;
  let time: number;
  let structures: number[];
  let failures: string[];

  beforeEach(() => {
    world = createWorld();
    map = flatMap();
    const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(32) });
    resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
    events = new SimulationEventQueue();
    simulation = new Simulation({ world, map, resources, events });
    time = 0;
    structures = [];
    failures = [];
  });

  afterEach(() => {
    simulation.dispose();
    for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
  });

  function step(commands: Array<GameCommand | CommandEnvelope> = []): void {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands, viewport: null as never, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: () => 0,
      spawnProducedUnit: (type, owner, x, y) => spawnUnit(world, { x, y, unitTypeId: type, factionId: owner, damage: 0 }),
      spawnBuilding: (type, owner, col, row) => {
        const eid = spawnBuilding(world, { factionId: owner, buildingTypeId: type, x: at(col), y: at(row), buildTime: isAddon(type) ? BUILDING_DEFS[type]!.buildTime : 1 });
        const def = BUILDING_DEFS[type]!;
        markBuildingTiles(map, col, row, def.tileWidth, def.tileHeight);
        structures.push(eid);
        return eid;
      },
      clearEntity: () => {},
    });
    for (const event of events.drain()) if (event.type === 'build-failed') failures.push(event.reason);
  }

  function runUntil(done: () => boolean, seconds = 20): void {
    for (let i = 0; i < seconds * 60 && !done(); i++) step();
    expect(done()).toBe(true);
  }

  const place = (worker: number, building: BuildingType, col: number, row: number, shiftHeld = false): GameCommand => ({
    type: CommandType.BuildPlace, data: building, wx: at(col), wy: at(row), units: [worker], ...(shiftHeld ? { shiftHeld } : {}),
  });
  const complete = (index: number): boolean => structures.length > index && buildState[structures[index]] === BuildState.Complete;

  it('walks to a distant site, pays on arrival and stays until the structure is done', () => {
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 16, 4)]);
    expect(simulation.lastCommandResults[0].effect).toEqual({ status: 'applied' });
    expect(structures).toHaveLength(0);
    expect(resources[Faction.Terran].minerals).toBe(1000);

    runUntil(() => structures.length === 1);
    expect(resources[Faction.Terran].minerals).toBe(900);
    step();
    expect(commandMode[worker]).toBe(CommandMode.Build);
    runUntil(() => complete(0), 1.5);
    expect(failures).toEqual([]);
  });

  it('starts at the newest site when a second order replaces the walk', () => {
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 16, 4), place(worker, BuildingType.SupplyDepot, 6, 4)]);
    runUntil(() => structures.length === 1, 1);
    expect(posX[structures[0]]).toBe(at(6));
    step();
    expect(commandMode[worker]).toBe(CommandMode.Build);
    expect(workerTargetEid[worker]).toBe(structures[0]);
    runUntil(() => complete(0), 1.5);
    for (let i = 0; i < 60 * 5; i++) step();
    expect(structures).toHaveLength(1);
    expect(failures).toEqual([]);
  });

  it('gives up without paying when another order takes the worker away', () => {
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 16, 4)]);
    for (let i = 0; i < 20; i++) step();
    step([{ type: CommandType.Move, wx: at(4), wy: at(20), units: [worker] }]);
    for (let i = 0; i < 60 * 8; i++) step();
    expect(structures).toHaveLength(0);
    expect(resources[Faction.Terran].minerals).toBe(1000);
    expect(failures).toEqual([]);
  });

  it('says why when the money is gone on arrival', () => {
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 16, 4)]);
    resources[Faction.Terran].minerals = 10;
    runUntil(() => failures.length > 0);
    expect(failures).toEqual(['insufficient-minerals']);
    expect(structures).toHaveLength(0);
    expect(resources[Faction.Terran].minerals).toBe(10);
  });

  it('builds twice and then mines when the jobs were lined up with Shift', () => {
    const worker = spawnWorker(world, { x: at(4), y: at(4), baseX: at(4), baseY: at(4) });
    const patch = spawnResource(world, { x: at(24), y: at(12) });
    step([
      place(worker, BuildingType.SupplyDepot, 10, 4, true),
      place(worker, BuildingType.SupplyDepot, 16, 4, true),
      { type: CommandType.Move, wx: at(24), wy: at(12), units: [worker], shiftHeld: true },
    ]);
    expect(simulation.lastCommandResults.map((result) => result.effect?.status ?? 'applied')).toEqual(['applied', 'applied', 'applied']);

    runUntil(() => complete(0));
    expect(structures).toHaveLength(1);
    runUntil(() => complete(1));
    runUntil(() => commandMode[worker] === CommandMode.Gather, 2);
    expect(workerTargetEid[worker]).toBe(patch);
    expect(structures.map((eid) => buildingType[eid])).toEqual([BuildingType.SupplyDepot, BuildingType.SupplyDepot]);
    expect(resources[Faction.Terran].minerals).toBe(800);
    expect(failures).toEqual([]);
  });

  it('waits at a queued site until there is money, and says so once', () => {
    resources[Faction.Terran].minerals = 100;
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 10, 4, true), place(worker, BuildingType.SupplyDepot, 16, 4, true)]);
    expect(waitingBuilds(world, worker)).toBe(2);
    runUntil(() => failures.length > 0);
    expect(structures).toHaveLength(1);
    expect(waitingBuilds(world, worker)).toBe(1);
    for (let i = 0; i < 120; i++) step();
    expect(failures).toEqual(['insufficient-minerals']);
    resources[Faction.Terran].minerals = 100;
    runUntil(() => complete(1));
    expect(waitingBuilds(world, worker)).toBe(0);
  });

  it('shows the lined up sites in building order and keeps them apart', () => {
    spawnBuilding(world, { buildingTypeId: BuildingType.SupplyDepot, buildStateId: BuildState.Complete, x: at(30), y: at(30) });
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 10, 4, true), place(worker, BuildingType.Barracks, 16, 4, true), place(worker, BuildingType.SupplyDepot, 17, 5, true)]);
    expect(simulation.lastCommandResults[2].effect).toEqual({ status: 'rejected', reason: 'invalid-location' });
    const sites: number[][] = [];
    forEachPlannedSite(world, Faction.Terran, (eid, type, col, row) => sites.push([eid, type, col, row]));
    expect(sites).toEqual([[worker, BuildingType.SupplyDepot, 10, 4], [worker, BuildingType.Barracks, 16, 4]]);
    expect(overlapsPlannedSite(world, Faction.Terran, BuildingType.SupplyDepot, 19, 4)).toBe(false);
  });

  it('drops the queued jobs when a plain order replaces them', () => {
    const worker = spawnWorker(world, { x: at(4), y: at(4) });
    step([place(worker, BuildingType.SupplyDepot, 10, 4, true), place(worker, BuildingType.SupplyDepot, 16, 4, true)]);
    step([{ type: CommandType.Move, wx: at(4), wy: at(8), units: [worker] }]);
    for (let i = 0; i < 60 * 8; i++) step();
    expect(structures).toHaveLength(0);
    expect(Math.hypot(posX[worker] - at(4), posY[worker] - at(8))).toBeLessThan(TILE_SIZE);
  });

  it('takes time and money to add a Tech Lab, and trains nothing meanwhile', () => {
    const barracks = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete, x: at(20), y: at(20) });
    const lab = ADDON_DEFS[AddonType.TechLab];
    step([{ type: CommandType.Addon, data: AddonType.TechLab, units: [barracks] }]);
    expect(resources[Faction.Terran]).toMatchObject({ minerals: 1000 - lab.minerals, gas: 1000 - lab.gas });
    expect(addonType[barracks]).toBe(AddonType.None);
    expect(addonPending[barracks]).toBe(AddonType.TechLab);

    step([{ type: CommandType.Produce, data: 0, units: [barracks] }]);
    expect(simulation.lastCommandResults[0].effect).toEqual({ status: 'rejected', reason: 'invalid-state' });
    for (let i = 0; i < (lab.time - 1) * 60; i++) step();
    expect(addonType[barracks]).toBe(AddonType.None);
    for (let i = 0; i < 70; i++) step();
    expect(addonType[barracks]).toBe(AddonType.TechLab);
    expect(addonPending[barracks]).toBe(AddonType.None);

    step([{ type: CommandType.Produce, data: 0, units: [barracks] }]);
    expect(prodUnitType[barracks]).toBe(UnitType.Marine);
  });

  it('refuses an add-on while training and gives 75% back for a cancelled one', () => {
    const barracks = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, buildStateId: BuildState.Complete, x: at(20), y: at(20) });
    step([{ type: CommandType.Produce, data: 0, units: [barracks] }, { type: CommandType.Addon, data: AddonType.Reactor, units: [barracks] }]);
    expect(simulation.lastCommandResults[1].effect).toEqual({ status: 'rejected', reason: 'invalid-state' });
    step([{ type: CommandType.Cancel, units: [barracks] }]);
    expect(prodUnitType[barracks] + prodQueueLen[barracks]).toBe(0);
    step([{ type: CommandType.Addon, data: AddonType.Reactor, units: [barracks] }]);
    step([{ type: CommandType.Cancel, units: [barracks] }]);
    expect(addonPending[barracks]).toBe(AddonType.None);
    expect(resources[Faction.Terran]).toMatchObject({ minerals: 987, gas: 987 });
  });

  it('lets another SCV finish a structure after its builder dies', () => {
    const first = spawnWorker(world, { x: at(10), y: at(14) });
    const second = spawnWorker(world, { x: at(24), y: at(14) });
    step([{ type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx: at(12), wy: at(14), units: [first] }]);
    for (let i = 0; i < 90 && structures.length === 0; i++) step();
    const depot = structures[0]!;
    hpCurrent[first] = 0;
    for (let i = 0; i < 120; i++) step();
    expect(buildState[depot]).toBe(BuildState.UnderConstruction);

    step([{ type: CommandType.Move, wx: posX[depot], wy: posY[depot], units: [second] }]);
    for (let i = 0; i < 900 && buildState[depot] !== BuildState.Complete; i++) step();
    expect(buildState[depot]).toBe(BuildState.Complete);
  });

  describe('gas', () => {
    let refinery: number;
    let builder: number;
    beforeEach(() => {
      spawnBuilding(world, { buildingTypeId: BuildingType.CommandCenter, buildStateId: BuildState.Complete, x: at(10), y: at(10) });
      markBuildingTiles(map, 10, 10, 3, 3);
      refinery = spawnBuilding(world, { buildingTypeId: BuildingType.Refinery, x: at(18), y: at(10), buildTime: 6 });
      resourceRemaining[refinery] = 2250;
      // The geyser stays where it is, right under the click
      for (const [col, row] of [[17, 9], [18, 9], [17, 10], [18, 10]]) spawnResource(world, { x: at(col), y: at(row), type: ResourceType.Gas, remaining: 2250, width: 32, height: 32 });
      markBuildingTiles(map, 18, 10, 2, 2);
      builder = spawnWorker(world, { x: at(16), y: at(10) });
      setOrderRelationship(world, 'builder', refinery, builder);
      setOrderRelationship(world, 'worker', builder, refinery);
      commandMode[builder] = CommandMode.Build;
      resources[Faction.Terran].gas = 0;
    });
    /** A right-click, which finds out by itself what lies under the cursor. */
    const send = (unit: number): CommandEnvelope => {
      const click = simulation.commandGateway.admit({ type: CommandType.Move, wx: posX[refinery], wy: posY[refinery], units: [unit] }, { playerFaction: Faction.Terran });
      if (click.status !== 'accepted') throw new Error(click.reason);
      return click.envelope;
    };
    const nearestHall = (): number => { for (let eid = 1; eid < world.nextEid; eid++) if (buildingType[eid] === BuildingType.CommandCenter) return eid; return 0; };
    const wait = (seconds: number): void => { for (let i = 0; i < seconds * 60; i++) step(); };

    it('is collected by the SCV that built the Refinery', () => {
      wait(20);
      expect(buildState[refinery]).toBe(BuildState.Complete);
      expect(resources[Faction.Terran].gas).toBeGreaterThan(0);
      expect(workerTargetEid[builder]).toBe(refinery);
    });

    it('is collected by an SCV that was sent before the Refinery was done', () => {
      const early = spawnWorker(world, { x: at(14), y: at(14) });
      step([send(early), send(builder)]);
      wait(4);
      expect(buildState[refinery]).toBe(BuildState.UnderConstruction);
      expect(workerState[early]).toBe(WorkerState.MovingToResource);
      wait(16);
      expect(resources[Faction.Terran].gas).toBeGreaterThan(8);
      expect(workerTargetEid[early]).toBe(refinery);
    });

    it('is collected by an SCV that still had minerals to bring home', () => {
      wait(8);
      spawnResource(world, { x: at(10), y: at(16), remaining: 1500 });
      const loaded = spawnWorker(world, { x: at(14), y: at(14) });
      workerCarrying[loaded] = 5;
      recordWorkerCargoKind(world, loaded, false);
      step([send(loaded)]);
      wait(20);
      expect(resources[Faction.Terran].minerals).toBe(1005);
      expect(workerTargetEid[loaded]).toBe(refinery);
    });

    it('is where new SCVs go when the town hall rallies onto the Refinery', () => {
      wait(8);
      const hall = nearestHall();
      step([send(hall)]);
      expect(rallyTargetEid[hall]).toBe(refinery);
    });

    it('needs a new builder when the first one died', () => {
      hpCurrent[builder] = 0;
      wait(1);
      const second = spawnWorker(world, { x: at(14), y: at(14) });
      step([send(second)]);
      wait(20);
      expect(buildState[refinery]).toBe(BuildState.Complete);
      expect(resources[Faction.Terran].gas).toBeGreaterThan(0);
    });
  });
});
