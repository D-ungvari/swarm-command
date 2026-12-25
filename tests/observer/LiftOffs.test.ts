import { afterEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, Faction, isTownHall, Mobility, TILE_SIZE, UnitType } from '../../src/constants';
import {
  addonType, buildingType, BUILDING, buildState, faction, hpCurrent, hpMax, lastCombatTime, mobility, posX, posY, resourceRemaining, RESOURCE,
} from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { AiMatch } from '../../src/observer/AiMatch';
import { Spawner } from '../../src/simulation/Spawner';
import { unitOrders } from '../../src/simulation/Orders';

let match: AiMatch;
afterEach(() => match.dispose());

const structures = (owner: Faction, wanted: (type: number) => boolean = () => true): number[] => {
  const found: number[] = [];
  for (let eid = 1; eid < match.world.nextEid; eid++) if (faction[eid] === owner && hpCurrent[eid] > 0 && hasComponents(match.world, eid, BUILDING) && wanted(buildingType[eid])) found.push(eid);
  return found;
};
const spawner = (): Spawner => new Spawner(match.world, match.map, match.resources);

describe('the winner', () => {
  it('is not decided while one structure is still in the air', () => {
    match = new AiMatch({ map: 0, seed: 5 });
    const [hall] = structures(Faction.Terran, isTownHall);
    for (const eid of structures(Faction.Terran)) if (eid !== hall) hpCurrent[eid] = 0;
    mobility[hall] = Mobility.Loose;
    expect(match.winner()).toBeNull();
    hpCurrent[hall] = 0;
    expect(match.winner()).toBe(Faction.Zerg);
  });
});

describe('a computer Terran', () => {
  it('flies a mined-out Command Center to the next base and works on there', { timeout: 240_000 }, () => {
    match = new AiMatch({ map: 0, seed: 5 });
    match.run(20);
    const [hall] = structures(Faction.Terran, isTownHall);
    const from = { x: posX[hall], y: posY[hall] };
    for (let eid = 1; eid < match.world.nextEid; eid++) {
      if (hasComponents(match.world, eid, RESOURCE) && Math.hypot(posX[eid] - from.x, posY[eid] - from.y) < 13 * TILE_SIZE) { resourceRemaining[eid] = 0; hpCurrent[eid] = 0; }
    }
    match.run(60);
    expect(mobility[hall]).toBe(Mobility.Fixed);
    expect(Math.hypot(posX[hall] - from.x, posY[hall] - from.y)).toBeGreaterThan(10 * TILE_SIZE);
    const before = match.resources[Faction.Terran].minerals;
    match.run(15);
    expect(match.resources[Faction.Terran].minerals).not.toBe(before);
    expect(match.watchdog.reports.filter(({ owner }) => owner === Faction.Terran)).toEqual([]);
  });

  it('lifts a Barracks that is about to fall and lands it beside its add-on once it is quiet', { timeout: 240_000 }, () => {
    match = new AiMatch({ map: 0, seed: 5 });
    match.run(2);
    const [hall] = structures(Faction.Terran, isTownHall);
    const tile = (at: number): number => Math.floor(at / TILE_SIZE);
    const barracks = spawner().spawnCompletedBuilding(BuildingType.Barracks, Faction.Terran, tile(posX[hall]) + 1, tile(posY[hall]) + 11);
    const lab = spawner().spawnAddon(barracks, AddonType.TechLab);
    const at = { x: posX[barracks], y: posY[barracks] };
    const foes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => spawner().spawnUnitAt(UnitType.Roach, Faction.Zerg, at.x + (i - 4) * 20, at.y + 3 * TILE_SIZE));
    hpCurrent[barracks] = hpMax[barracks] * 0.3;
    lastCombatTime[barracks] = match.time;
    match.run(4);
    expect(mobility[barracks]).toBe(Mobility.Loose);
    expect(hpCurrent[barracks]).toBeGreaterThan(0);
    for (const foe of foes) hpCurrent[foe] = 0;
    match.run(25);
    expect(mobility[barracks]).toBe(Mobility.Fixed);
    expect([posX[barracks], posY[barracks], addonType[barracks]]).toEqual([at.x, at.y, AddonType.TechLab]);
    expect(unitOrders(match.world).count(barracks)).toBe(0);
    expect(structures(Faction.Terran, (type) => type === BuildingType.TechLab)).toEqual([lab]);
    expect(buildState[barracks]).toBe(BuildState.Complete);
  });
});
