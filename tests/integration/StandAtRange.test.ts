import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { bodyGap } from '../../src/ecs/bodies';
import {
  atkLastTime, atkRange, commandMode, hpCurrent, hpMax, movePathIndex, moveSpeed, moveTargetX, moveTargetY, patrolOriginX, patrolOriginY, posX, posY, resetComponents, targetEntity,
} from '../../src/ecs/components';
import { markEntityDead } from '../../src/ecs/EntityLifecycle';
import { createWorld, type World } from '../../src/ecs/world';
import { generateMap, type MapData, type MapType } from '../../src/map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { issuePathCommand } from '../../src/systems/CommandSystem';
import type { PlayerResources } from '../../src/types';
import { seedRng } from '../../src/utils/SeededRng';

const STEP = 1 / 60;
const X = 64 * TILE_SIZE;
const Y = 64 * TILE_SIZE;
let world: World;
let map: MapData;
let simulation: Simulation;
let spawner: Spawner;
let time: number;

const clear = (): void => { for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid); };
beforeEach(() => {
  clear();
  world = createWorld();
  map = generateMap(6 as MapType); // A flat field
  const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(UpgradeType.COUNT) });
  const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
  simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS });
  spawner = new Spawner(world, map, resources);
  seedRng(7);
  setActivePlayerFaction(Faction.None);
  time = 100; // Every weapon is loaded
});
afterEach(() => { simulation.dispose(); clear(); });

function run(seconds: number, each?: () => void): void {
  for (let i = Math.round(seconds / STEP); i > 0; i--) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: [], viewport: {} as never, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit: () => -1, spawnProducedUnit: () => -1, clearEntity: (eid) => { hpCurrent[eid] = 0; },
    });
    each?.();
  }
}
/** A victim that takes everything and does not run. */
function dummy(tiles: number, aside = 0): number {
  const eid = spawner.spawnUnitAt(UnitType.Overlord, Faction.Terran, X + tiles * TILE_SIZE, Y + aside * TILE_SIZE);
  hpCurrent[eid] = hpMax[eid] = 50_000;
  moveSpeed[eid] = 0; // An Overlord flies away from who hurts it, also from a glaive that bounced
  return eid;
}

describe('Units stand at their range', () => {
  it.each([['Mutalisk', UnitType.Mutalisk], ['Hydralisk', UnitType.Hydralisk], ['Queen', UnitType.Queen]])('a %s whose target slipped out of range while it reloads goes no nearer than it must', (_, type) => {
    const shooter = spawner.spawnUnitAt(type, Faction.Zerg, X, Y);
    const victim = dummy(11);
    issuePathCommand(world, [shooter], X + 20 * TILE_SIZE, Y, map, CommandMode.AttackMove, false);
    const armed = atkLastTime[shooter];
    let shots = 0;
    for (let i = 0; i < 600 && shots === 0; i++) run(STEP, () => { if (atkLastTime[shooter] !== armed) shots++; });
    expect(shots).toBe(1);
    run(0.15); // The blow has landed, the weapon reloads
    posX[victim] += 1.5 * TILE_SIZE;
    expect(bodyGap(shooter, victim)).toBeGreaterThan(atkRange[shooter] + TILE_SIZE);
    let nearest = Infinity;
    run(2.5, () => { nearest = Math.min(nearest, bodyGap(shooter, victim)); });
    expect(targetEntity[shooter]).toBe(victim);
    expect(nearest).toBeGreaterThan(atkRange[shooter] - 0.75 * TILE_SIZE);
  });

  it('whoever loses the target to death turns to the next one in range without another step', () => {
    const shooter = spawner.spawnUnitAt(UnitType.Mutalisk, Faction.Zerg, X, Y);
    const first = dummy(3.2, -1.2);
    const second = dummy(3.2, 1.2);
    issuePathCommand(world, [shooter], X + 12 * TILE_SIZE, Y, map, CommandMode.AttackMove, false);
    run(2);
    const aimed = targetEntity[shooter];
    expect([first, second]).toContain(aimed);
    const stood = posX[shooter];
    hpCurrent[aimed] = 0;
    markEntityDead(world, aimed);
    run(0.2);
    expect(targetEntity[shooter]).toBe(aimed === first ? second : first);
    expect(Math.abs(posX[shooter] - stood)).toBeLessThan(0.15 * TILE_SIZE);
  });
});

describe('Structures behind a wall', () => {
  /** A ledge above the Barracks, which touches its corner, and a way round to its other side. */
  it('are attacked from the side that can be reached', () => {
    const at = (dc: number, dr: number): number => (64 + dr) * map.cols + 64 + dc;
    const barracks = spawner.spawnBuilding(BuildingType.Barracks, Faction.Terran, 64, 64);
    // Closed in behind, to the right and below; a cliff in the way of the Zergling
    for (let i = -14; i <= 14; i++) map.walkable[at(i, -2)] = map.walkable[at(i, 6)] = 0;
    for (let i = -2; i <= 6; i++) map.walkable[at(14, i)] = 0;
    for (let i = -12; i <= -2; i++) map.walkable[at(-3, i)] = i > -12 ? 0 : 1;
    const ling = spawner.spawnUnitAt(UnitType.Zergling, Faction.Zerg, X + 2.5 * TILE_SIZE, Y - 4 * TILE_SIZE);
    targetEntity[ling] = barracks;
    commandMode[ling] = CommandMode.AttackTarget;
    const whole = hpCurrent[barracks];
    run(20);
    expect(hpCurrent[barracks]).toBeLessThan(whole);
  });
});

describe('A march without an order in the list', () => {
  it.each([['attack-moving', CommandMode.AttackMove], ['patrolling', CommandMode.Patrol]])('a unit %s takes its way up again after a halt, and the step runs to its end', (_, mode) => {
    const units = Array.from({ length: 4 }, (__, i) => spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, X, Y + i * TILE_SIZE));
    for (const eid of units) {
      commandMode[eid] = mode;
      moveTargetX[eid] = patrolOriginX[eid] = X + 8 * TILE_SIZE;
      moveTargetY[eid] = patrolOriginY[eid] = posY[eid];
      movePathIndex[eid] = -1; // As combat leaves it
    }
    run(1.5);
    for (const eid of units) expect(posX[eid]).toBeGreaterThan(X + 3 * TILE_SIZE);
  });
  it('a fresh unit has no goal', () => {
    expect(moveTargetX[spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, X, Y)]).toBe(-1);
  });
});
