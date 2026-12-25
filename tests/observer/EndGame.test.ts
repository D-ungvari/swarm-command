import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, isTownHall, SiegeMode, TILE_SIZE, UnitType } from '../../src/constants';
import { BUILDING, buildingType, commandMode, faction, hellbatMode, hpCurrent, hpMax, posX, posY, siegeMode, WORKER } from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { enemyStart, expansionSites } from '../../src/map/MapData';
import { AiMatch } from '../../src/observer/AiMatch';
import { Spawner } from '../../src/simulation/Spawner';
import { getAIState } from '../../src/systems/AISystem';
import { unitOrders } from '../../src/simulation/Orders';

let match: AiMatch;
afterEach(() => match.dispose());

const mine = (owner: Faction, wanted: (eid: number) => boolean): number[] => {
  const found: number[] = [];
  for (let eid = 1; eid < match.world.nextEid; eid++) if (faction[eid] === owner && hpCurrent[eid] > 0 && wanted(eid)) found.push(eid);
  return found;
};
const structure = (eid: number): boolean => hasComponents(match.world, eid, BUILDING);
const worker = (eid: number): boolean => hasComponents(match.world, eid, WORKER);
const spawner = (): Spawner => new Spawner(match.world, match.map, match.resources);
const hallOf = (owner: Faction): number => mine(owner, (eid) => structure(eid) && isTownHall(buildingType[eid]))[0];
const troops = (type: UnitType, owner: Faction, count: number, x: number, y: number): number[] =>
  Array.from({ length: count }, (_, i) => spawner().spawnUnitAt(type, owner, x + (i % 6) * 20, y + Math.floor(i / 6) * 20));

describe('the end of a match', { timeout: 240_000 }, () => {
  it('comes with "gg" once the Zerg have neither a base nor the money for one', () => {
    match = new AiMatch({ map: 0, seed: 5 });
    match.time = 400;
    match.run(1);
    expect(match.conceded()).toBeNull();
    // An Extractor is left, which used to keep the match going until somebody found it
    const hall = hallOf(Faction.Zerg);
    spawner().spawnCompletedBuilding(BuildingType.Extractor, Faction.Zerg, Math.floor(posX[hall] / TILE_SIZE) - 6, Math.floor(posY[hall] / TILE_SIZE) - 6);
    hpCurrent[hall] = 0;
    match.resources[Faction.Zerg].minerals = 40;
    expect(match.run(5)).toBe(true);
    expect(match.run(15)).toBe(false);
    expect(match.conceded()).toBe(Faction.Zerg);
    expect(match.winner()).toBe(Faction.Terran);
  });

  it('does not come while there is money for another Hatchery, and the Drones build it', () => {
    match = new AiMatch({ map: 0, seed: 5 });
    match.time = 400;
    match.run(1);
    const hall = hallOf(Faction.Zerg);
    spawner().spawnCompletedBuilding(BuildingType.Extractor, Faction.Zerg, Math.floor(posX[hall] / TILE_SIZE) - 6, Math.floor(posY[hall] / TILE_SIZE) - 6);
    hpCurrent[hall] = 0;
    match.resources[Faction.Zerg].minerals = 400;
    match.run(20);
    expect(match.conceded()).toBeNull();
    expect(hallOf(Faction.Zerg)).toBeGreaterThan(0);
    expect(match.watchdog.reports.filter(({ kind }) => kind === 'idle-worker')).toEqual([]);
  });
});

describe('a computer player far ahead', { timeout: 240_000 }, () => {
  it('goes for several bases at once and leaves nothing standing', () => {
    match = new AiMatch({ map: 0, seed: 5, terran: 2 });
    match.time = 170;
    const home = hallOf(Faction.Terran);
    const [first, second] = expansionSites(match.map, 'enemy');
    for (const { col, row } of [first, second]) spawner().spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, col, row);
    const main = enemyStart(match.map);
    // The army is on its way already; one Marine has seen each base
    for (const { col, row } of [first, second, main]) spawner().spawnUnitAt(UnitType.Marine, Faction.Terran, (col - 5) * TILE_SIZE, (row - 5) * TILE_SIZE);
    const army = troops(UnitType.Marauder, Faction.Terran, 48, posX[home] + 250, posY[home] + 250);
    match.run(12);
    expect(getAIState(Faction.Terran).phase).toBe('attacking');
    const goals = new Set(army.map((eid) => unitOrders(match.world).active(eid)).filter((order) => order !== undefined && order !== null).map((order) => `${Math.round(order.x / TILE_SIZE / 14)},${Math.round(order.y / TILE_SIZE / 14)}`));
    expect(goals.size).toBeGreaterThanOrEqual(2);
    match.run(150);
    expect(match.winner()).toBe(Faction.Terran);
  });
});

describe('a computer Terran at home', { timeout: 240_000 }, () => {
  it('digs its tanks in while it waits, and mends them and its structures', () => {
    match = new AiMatch({ map: 0, seed: 5, terran: 2 });
    match.time = 200;
    const hall = hallOf(Faction.Terran);
    const [tank] = troops(UnitType.SiegeTank, Faction.Terran, 1, posX[hall] + 150, posY[hall] + 150);
    const depot = spawner().spawnCompletedBuilding(BuildingType.SupplyDepot, Faction.Terran, Math.floor(posX[hall] / TILE_SIZE) - 6, Math.floor(posY[hall] / TILE_SIZE) + 6);
    hpCurrent[depot] = hpMax[depot] * 0.3;
    hpCurrent[tank] = hpMax[tank] * 0.4;
    match.run(40);
    expect(siegeMode[tank]).toBe(SiegeMode.Sieged);
    expect(hpCurrent[tank]).toBeGreaterThan(hpMax[tank] * 0.85);
    expect(hpCurrent[depot]).toBeGreaterThan(hpMax[depot] * 0.85);
  });

  it('turns its Hellions into Hellbats once an Armory stands', () => {
    match = new AiMatch({ map: 0, seed: 5, terran: 2 });
    match.time = 200;
    const hall = hallOf(Faction.Terran);
    const riders = troops(UnitType.Hellion, Faction.Terran, 2, posX[hall] + 150, posY[hall] + 150);
    match.run(5);
    expect(riders.map((eid) => hellbatMode[eid])).toEqual([0, 0]);
    spawner().spawnCompletedBuilding(BuildingType.Armory, Faction.Terran, Math.floor(posX[hall] / TILE_SIZE) - 6, Math.floor(posY[hall] / TILE_SIZE) + 6);
    match.run(5);
    expect(riders.map((eid) => hellbatMode[eid])).toEqual([1, 1]);
  });

  it('takes its SCVs away from a base it cannot hold', () => {
    match = new AiMatch({ map: 0, seed: 5, terran: 2 });
    match.time = 200;
    match.run(3);
    const hall = hallOf(Faction.Terran);
    const [next] = expansionSites(match.map, 'player');
    spawner().spawnCompletedBuilding(BuildingType.CommandCenter, Faction.Terran, next.col, next.row);
    const foes = troops(UnitType.Roach, Faction.Zerg, 12, posX[hall] - 60, posY[hall] + 6 * TILE_SIZE);
    // They only stand there and look dangerous
    for (const eid of foes) hpCurrent[eid] = hpMax[eid] = 1e6;
    match.run(12);
    const working = mine(Faction.Terran, (eid) => worker(eid) && commandMode[eid] !== CommandMode.Build && Math.hypot(posX[eid] - posX[hall], posY[eid] - posY[hall]) < 9 * TILE_SIZE);
    expect(working.length).toBeLessThan(5);
  });
});

describe('a guard at a watchtower', { timeout: 240_000 }, () => {
  it('goes back to it when a fight has drawn it away', () => {
    match = new AiMatch({ map: 0, seed: 5 });
    match.time = 200;
    const hall = hallOf(Faction.Zerg);
    const pack = troops(UnitType.Zergling, Faction.Zerg, 12, posX[hall] - 150, posY[hall] - 150);
    match.run(60);
    const [tower] = match.map.watchtowerPositions;
    const x = (tower.col + 0.5) * TILE_SIZE, y = (tower.row + 0.5) * TILE_SIZE;
    const guard = pack.find((eid) => Math.hypot(posX[eid] - x, posY[eid] - y) < 2 * TILE_SIZE)!;
    expect(guard).toBeDefined();
    posX[guard] += 7 * TILE_SIZE;
    match.run(30);
    expect(Math.hypot(posX[guard] - x, posY[guard] - y)).toBeLessThan(2 * TILE_SIZE);
  });
});
