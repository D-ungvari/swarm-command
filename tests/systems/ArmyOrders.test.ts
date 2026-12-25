import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BuildingType, CommandMode, Difficulty, Faction, MAX_ENTITIES, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType, WorkerState } from '../../src/constants';
import { atkDamage, buildingType, burrowed, cloaked, commandMode, faction, hpCurrent, hpMax, moveSpeed, posX, posY, resetComponents, resourceRemaining, stoppedAt, traits, unitType, vanished, workerState, workerTargetEid } from '../../src/ecs/components';
import { Trait } from '../../src/data/upgrades';
import { createWorld, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { generateMap, type MapData } from '../../src/map/MapData';
import { Watchdog } from '../../src/observer/Watchdog';
import { DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { aiSystem, getAIState, initAI } from '../../src/systems/AISystem';
import type { PlayerResources } from '../../src/types';
import { seedRng } from '../../src/utils/SeededRng';

const STEP = 1 / 60;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;

vi.setConfig({ testTimeout: 240_000 });

/** A Zerg computer player on the second starting position against a Terran one that does nothing. */
describe('orders of the Zerg computer player', () => {
  let world: World;
  let map: MapData;
  let resources: Record<number, PlayerResources>;
  let simulation: Simulation;
  let spawner: Spawner;
  let dog: Watchdog;
  let time: number;

  beforeEach(() => {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    world = createWorld();
    map = generateMap(0);
    const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
    spawner = new Spawner(world, map, resources);
    spawner.setUpMatch(Faction.Terran, true);
    seedRng(5);
    initAI(Difficulty.Hard, Faction.Zerg, map);
    dog = new Watchdog(world, map);
    time = 0;
  });
  afterEach(() => { simulation.dispose(); });

  const unit = (type: UnitType, owner: Faction, col: number, row: number): number => spawner.spawnUnitAt(type, owner, at(col), at(row));
  function run(seconds: number, watch?: () => void): void {
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
    for (let i = 0; i < seconds * 60; i++) {
      time += STEP;
      simulation.step({
        dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: (type, owner, col, row) => spawner.spawnBuilding(type, owner, col, row),
        clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
        afterDeath: () => aiSystem(world, STEP, time, map, resources),
      });
      dog.update(time);
      watch?.();
    }
  }
  const torn = (): string[] => dog.reports.filter(({ kind, owner }) => kind === 'torn' && owner === Faction.Zerg).map(({ name, detail }) => `${name}: ${detail}`);
  const hallOf = (owner: Faction): number => { for (let eid = 1; eid < world.nextEid; eid++) if (faction[eid] === owner && (buildingType[eid] === BuildingType.Hatchery || buildingType[eid] === BuildingType.CommandCenter)) return eid; return 0; };

  it('does not call Roaches back to flyers they cannot hit', () => {
    const roaches = Array.from({ length: 30 }, (_, i) => unit(UnitType.Roach, Faction.Zerg, 60 + (i % 6), 60 + Math.floor(i / 6)));
    // They hover and do no harm; what counts is that they are enemy soldiers
    const flyers = Array.from({ length: 4 }, (_, i) => unit(UnitType.Liberator, Faction.Terran, 57 + i, 56));
    for (const eid of flyers) { hpCurrent[eid] = hpMax[eid] = 1e6; moveSpeed[eid] = 0; atkDamage[eid] = 1e-3; }
    const goalX = posX[hallOf(Faction.Terran)];
    const goalY = posY[hallOf(Faction.Terran)];
    // Once the base has fallen they go on to the next place
    const reached = new Set<number>();
    for (let i = 0; i < 45; i++) { run(1); for (const eid of roaches) if (Math.hypot(posX[eid] - goalX, posY[eid] - goalY) < 25 * TILE_SIZE) reached.add(eid); }
    expect(getAIState().waveCount).toBeGreaterThan(0);
    expect(torn()).toEqual([]);
    expect(reached.size).toBeGreaterThan(20);
  });

  /** Enemies that stand there, look dangerous and neither die nor hurt anybody. */
  function dummies(type: UnitType, count: number, col: number, row: number): number[] {
    return Array.from({ length: count }, (_, i) => {
      const eid = unit(type, Faction.Terran, col + (i % 4) * 1.5, row + Math.floor(i / 4) * 1.5);
      hpCurrent[eid] = hpMax[eid] = 1e6;
      moveSpeed[eid] = 0;
      atkDamage[eid] = 1e-3;
      return eid;
    });
  }

  it('marches on in two halves past a few enemies that stand between them', () => {
    time = 230; // late enough to think of the enemy as somebody with an army
    for (let i = 0; i < 15; i++) unit(UnitType.Roach, Faction.Zerg, 46 + (i % 5), 62 + Math.floor(i / 5));
    for (let i = 0; i < 15; i++) unit(UnitType.Roach, Faction.Zerg, 88 + (i % 5), 82 + Math.floor(i / 5));
    dummies(UnitType.Marauder, 17, 66, 72);
    let turnedBack = false;
    run(25, () => { turnedBack ||= getAIState().phase === 'retreating'; });
    expect(getAIState().waveCount).toBeGreaterThan(0);
    expect(turnedBack).toBe(false);
  });

  it('remembers a structure until somebody has seen that it is gone', () => {
    const depot = spawner.spawnBuilding(BuildingType.SupplyDepot, Faction.Terran, 64, 40);
    const eye = (): number => { const eid = unit(UnitType.Roach, Faction.Zerg, 64, 46); moveSpeed[eid] = 0; atkDamage[eid] = 0; return eid; };
    const first = eye();
    run(10);
    expect(getAIState().structuresKnown).toBe(1);
    hpCurrent[first] = 0;
    run(2);
    hpCurrent[depot] = 0;
    run(2);
    expect(getAIState().structuresKnown).toBe(1);
    eye();
    run(2);
    expect(getAIState().structuresKnown).toBe(0);
  });

  it('makes the fast ones wait once, not again and again', () => {
    const pack = [
      ...Array.from({ length: 48 }, (_, i) => unit(UnitType.Zergling, Faction.Zerg, 72 + (i % 8), 72 + Math.floor(i / 8))),
      ...Array.from({ length: 14 }, (_, i) => unit(UnitType.Roach, Faction.Zerg, 88 + (i % 5), 88 + Math.floor(i / 5))),
    ];
    dummies(UnitType.Marauder, 6, 60, 60);
    const stops = new Map<number, number>();
    const last = new Map<number, number>();
    run(40, () => {
      for (const eid of pack) {
        if (stoppedAt[eid] > 0 && stoppedAt[eid] !== last.get(eid)) stops.set(eid, (stops.get(eid) ?? 0) + 1);
        last.set(eid, stoppedAt[eid]);
      }
    });
    expect(getAIState().waveCount).toBeGreaterThan(0);
    expect(Math.max(0, ...stops.values())).toBeLessThanOrEqual(2);
    expect(torn()).toEqual([]);
  });

  it('pulls a wounded Roach out once, not every other second', () => {
    const roaches = Array.from({ length: 20 }, (_, i) => unit(UnitType.Roach, Faction.Zerg, 66 + (i % 5), 66 + Math.floor(i / 5)));
    dummies(UnitType.Marauder, 6, 60, 60);
    const wounded = roaches.slice(0, 5);
    const retreats = new Map<number, number>();
    const before = new Map<number, unknown>();
    run(20, () => {
      for (const eid of wounded) {
        hpCurrent[eid] = 20;
        const order = unitOrders(world).active(eid);
        if (order !== before.get(eid) && order?.kind === 'Move') retreats.set(eid, (retreats.get(eid) ?? 0) + 1);
        before.set(eid, order);
      }
    });
    expect(retreats.size).toBeGreaterThan(0);
    expect(Math.max(...retreats.values())).toBeLessThanOrEqual(2);
  });

  it('does not send Queens to a mine nobody can see, and home again', () => {
    const hall = hallOf(Faction.Zerg);
    const col = Math.floor(posX[hall] / TILE_SIZE);
    const row = Math.floor(posY[hall] / TILE_SIZE);
    const queens = [0, 1, 2].map((i) => unit(UnitType.Queen, Faction.Zerg, col - 6 + i, row - 6));
    for (let i = 0; i < 12; i++) unit(UnitType.Zergling, Faction.Zerg, col - 6 + i % 4, row - 8 + Math.floor(i / 4));
    for (const eid of dummies(UnitType.WidowMine, 3, col - 9, row - 9)) {
      burrowed[eid] = cloaked[eid] = 1;
      // Otherwise a mine lies open while it reloads
      traits[eid] = Trait.DrillingClaws;
    }
    run(25);
    expect(dog.reports.filter(({ kind, name }) => name === 'Queen' && (kind === 'torn' || kind === 'jitter')).map(({ kind, detail }) => `${kind}: ${detail}`)).toEqual([]);
    expect(getAIState().phase).not.toBe('defending');
    for (const eid of queens) expect(Math.hypot(posX[eid] - posX[hall], posY[eid] - posY[hall])).toBeLessThan(9 * TILE_SIZE);
  });

  it('does not call Drones to arms and stand them down in turn', () => {
    const hall = hallOf(Faction.Zerg);
    const col = Math.floor(posX[hall] / TILE_SIZE);
    const row = Math.floor(posY[hall] / TILE_SIZE);
    for (let i = 0; i < 12; i++) unit(UnitType.Drone, Faction.Zerg, col - 3 + (i % 6), row - 4 - Math.floor(i / 6));
    run(5);
    // Four Marines and a fifth that keeps crossing the line up to which they count: the odds go up and down
    const marines = dummies(UnitType.Marine, 5, col - 9, row - 7);
    for (const eid of marines) atkDamage[eid] = 6;
    let calls = 0;
    const armed = new Set<number>();
    run(20, () => {
      posX[marines[4]] = posX[hall] - (Math.floor(time) % 2 ? 10 : 18) * TILE_SIZE;
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (faction[eid] !== Faction.Zerg || unitType[eid] !== UnitType.Drone || hpCurrent[eid] <= 0) continue;
        hpCurrent[eid] = hpMax[eid];
        const fights = commandMode[eid] === CommandMode.AttackMove;
        if (fights && !armed.has(eid)) calls++;
        if (fights) armed.add(eid); else armed.delete(eid);
      }
    });
    const drones = Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => faction[eid] === Faction.Zerg && unitType[eid] === UnitType.Drone).length;
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(drones);
    expect(torn()).toEqual([]);
  });

  it('sends a tower guard back to its tower after a chase', () => {
    const pack = Array.from({ length: 24 }, (_, i) => unit(UnitType.Zergling, Faction.Zerg, 24 + (i % 6), 40 + Math.floor(i / 6)));
    const distance = (eid: number): number => Math.min(...map.watchtowerPositions.map(({ col, row }) => Math.hypot(posX[eid] - at(col), posY[eid] - at(row)))) / TILE_SIZE;
    run(30);
    const guards = pack.filter((eid) => distance(eid) < 3);
    expect(guards.length).toBeGreaterThan(0);
    for (const eid of guards) { posX[eid] += 7 * TILE_SIZE; }
    run(6);
    for (const eid of guards) expect(distance(eid)).toBeLessThan(3);
  });

  /** How often the busiest Drone gets another patch to go to before it has reached the last one. */
  function redirected(seconds: number): number {
    const sent = new Map<number, number>();
    const before = new Map<number, number>();
    run(seconds, () => {
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (faction[eid] !== Faction.Zerg || workerState[eid] !== WorkerState.MovingToResource) continue;
        if (before.has(eid) && before.get(eid) !== workerTargetEid[eid]) sent.set(eid, (sent.get(eid) ?? 0) + 1);
        before.set(eid, workerTargetEid[eid]);
      }
    });
    return Math.max(0, ...sent.values());
  }

  it('does not move Drones for ever between two Hatcheries at the same minerals', () => {
    const hall = hallOf(Faction.Zerg);
    const col = Math.floor(posX[hall] / TILE_SIZE), row = Math.floor(posY[hall] / TILE_SIZE);
    // A second Hatchery on the far side of the first one: its minerals are all nearer to the other
    spawner.spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, col - 6, row);
    for (let i = 0; i < 10; i++) unit(UnitType.Drone, Faction.Zerg, col - 3 + (i % 5), row - 4 - Math.floor(i / 5));
    expect(redirected(24)).toBeLessThan(4);
  });

  it('leaves Drones where they are when the way to an emptier base is watched', () => {
    const hall = hallOf(Faction.Zerg);
    const col = Math.floor(posX[hall] / TILE_SIZE), row = Math.floor(posY[hall] / TILE_SIZE);
    let patch = 0, near = Infinity;
    for (let eid = 1; eid < world.nextEid; eid++) {
      const away = Math.hypot(posX[eid] - posX[hall], posY[eid] - posY[hall]) / TILE_SIZE;
      if (resourceRemaining[eid] > 0 && away > 25 && away < near) { patch = eid; near = away; }
    }
    // Six tiles this side of those minerals stands the other base, and three Marines on the way to it
    const dx = (posX[hall] - posX[patch]) / TILE_SIZE / near, dy = (posY[hall] - posY[patch]) / TILE_SIZE / near;
    const spot = (tiles: number): [number, number] => [Math.floor(posX[patch] / TILE_SIZE + dx * tiles), Math.floor(posY[patch] / TILE_SIZE + dy * tiles)];
    spawner.spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, ...spot(6));
    dummies(UnitType.Marine, 3, ...spot(14));
    for (let i = 0; i < 14; i++) unit(UnitType.Drone, Faction.Zerg, col - 3 + (i % 5), row - 4 - Math.floor(i / 5));
    expect(redirected(20)).toBeLessThan(4);
  });

  it('sends nobody to the gas of a base it has just cleared', () => {
    const hall = hallOf(Faction.Zerg);
    const well = spawner.spawnCompletedBuilding(BuildingType.Extractor, Faction.Zerg, Math.floor(posX[hall] / TILE_SIZE) - 6, Math.floor(posY[hall] / TILE_SIZE) - 6);
    resourceRemaining[well] = 2000;
    run(8);
    expect(well).toBeGreaterThan(0);
    const soldiers = Array.from({ length: 12 }, (_, i) => unit(UnitType.Marauder, Faction.Terran, Math.floor(posX[hall] / TILE_SIZE) - 9, Math.floor(posY[hall] / TILE_SIZE) - 3 + (i % 6)));
    for (const eid of soldiers) { moveSpeed[eid] = 0; atkDamage[eid] = 1e-3; hpCurrent[eid] = hpMax[eid] = 1e6; }
    run(3);
    let sent = 0;
    const before = new Map<number, number>();
    run(12, () => {
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (faction[eid] !== Faction.Zerg || workerState[eid] !== WorkerState.MovingToResource) continue;
        if (workerTargetEid[eid] === well && before.get(eid) !== well) sent++;
        before.set(eid, workerTargetEid[eid]);
      }
    });
    expect(sent).toBe(0);
    expect(torn()).toEqual([]);
  });
});
