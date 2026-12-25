import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, CommandMode, Faction, TILE_SIZE, UnitType, WorkerState } from '../../src/constants';
import {
  aim, atkDamage, atkRange, bodyRadius, buildState, burrowed, canTargetAir, canTargetGround, cargoCount, cloaked, commandMode, hpCurrent, isAir,
  moveSpeed, movePathIndex, posX, resetComponents, revealed, targetEntity, workerState, workerTargetEid,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { UNIT_DEFS } from '../../src/data/units';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { combatSystem } from '../../src/systems/CombatSystem';
import { findBestTarget } from '../../src/systems/Targeting';
import { spatialHash } from '../../src/ecs/SpatialHash';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnUnit, spawnWorker } from '../helpers';

const STEP = 1 / 60;
const SIZE = 64;
const at = (tile: number): number => tile * TILE_SIZE;
let world: World;
let time: number;
let map: MapData;
let resources: Record<number, PlayerResources>;

beforeEach(() => {
  world = createWorld();
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  time = 50;
  const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  map = {
    tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
    creepMap: new Uint8Array(SIZE * SIZE), elevation: new Uint8Array(SIZE * SIZE), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

const FLYERS = new Set([UnitType.Overlord, UnitType.Medivac, UnitType.Viking, UnitType.Mutalisk, UnitType.Raven, UnitType.Viper]);
const HITS_AIR = new Set([UnitType.Marine, UnitType.Viking, UnitType.Hydralisk, UnitType.Queen, UnitType.Mutalisk]);
/** A unit with its own weapon; `x` is how far its edge is from tile 20 where the choosing unit stands with no body at all. */
function unit(type: UnitType, side: Faction, x: number, y = 20): number {
  const def = UNIT_DEFS[type];
  const eid = spawnUnit(world, { x: at(x), y: at(y), unitTypeId: type, factionId: side, hp: 5000, damage: def.damage, range: def.range * TILE_SIZE, cooldown: 60_000 });
  isAir[eid] = FLYERS.has(type) ? 1 : 0;
  canTargetAir[eid] = HITS_AIR.has(type) ? 1 : 0;
  canTargetGround[eid] = def.damage > 0 && type !== UnitType.Viking ? 1 : 0;
  bodyRadius[eid] = 0;
  moveSpeed[eid] = 60;
  return eid;
}
function wall(type: BuildingType, x: number, side: Faction = Faction.Zerg): number {
  const eid = spawnBuilding(world, { x: at(x), y: at(20), factionId: side, buildingTypeId: type, buildStateId: BuildState.Complete, hp: 5000 });
  bodyRadius[eid] = 0;
  return eid;
}
const pick = (eid: number): number => { spatialHash.rebuild(world); return findBestTarget(world, eid, at(10)); };
function run(seconds: number): void {
  for (let i = Math.round(seconds * 60); i > 0; i--) { time += STEP; spatialHash.rebuild(world); combatSystem(world, STEP, time, map, resources); }
}

describe('Whom a unit picks', () => {
  it('threats, then other units, then workers, then turrets that cannot reach it, then the rest, whatever the distance', () => {
    const marine = unit(UnitType.Marine, Faction.Terran, 20);
    const depot = wall(BuildingType.Hatchery, 21);
    expect(pick(marine)).toBe(depot);
    const spore = wall(BuildingType.SporeCrawler, 22);
    expect(pick(marine)).toBe(spore);
    const drone = spawnWorker(world, { x: at(23), y: at(20), factionId: Faction.Zerg, unitTypeId: UnitType.Drone });
    expect(pick(marine)).toBe(drone);
    const overlord = unit(UnitType.Overlord, Faction.Zerg, 24);
    expect(pick(marine)).toBe(overlord);
    const roach = unit(UnitType.Roach, Faction.Zerg, 25);
    expect(pick(marine)).toBe(roach);
    const near = unit(UnitType.Queen, Faction.Zerg, 24.5);
    expect(pick(marine)).toBe(near);
  });

  it('counts a unit as a threat only to those it can hit, except for casters', () => {
    const marine = unit(UnitType.Marine, Faction.Zerg, 20);
    const viking = unit(UnitType.Viking, Faction.Terran, 21);
    const marauder = unit(UnitType.Marauder, Faction.Terran, 23);
    expect(pick(marine)).toBe(marauder);
    const raven = unit(UnitType.Raven, Faction.Terran, 22);
    expect(pick(marine)).toBe(raven);
    // To a flyer the Viking is dangerous and the Marauder is not
    const muta = unit(UnitType.Mutalisk, Faction.Zerg, 20);
    hpCurrent[raven] = 0;
    expect(pick(muta)).toBe(viking);
  });

  it('no longer spares a Medivac for last, nor shoots it first', () => {
    const hydra = unit(UnitType.Hydralisk, Faction.Zerg, 20);
    const medivac = unit(UnitType.Medivac, Faction.Terran, 21);
    const marine = unit(UnitType.Marine, Faction.Terran, 24);
    const scv = spawnWorker(world, { x: at(20.5), y: at(20), factionId: Faction.Terran, unitTypeId: UnitType.SCV });
    expect(pick(hydra)).toBe(marine);
    hpCurrent[marine] = 0;
    expect(pick(hydra)).toBe(medivac);
    hpCurrent[medivac] = 0;
    expect(pick(hydra)).toBe(scv);
  });

  it('a worker that attacks is a soldier, and one that repairs counts as much as what it repairs', () => {
    const roach = unit(UnitType.Roach, Faction.Zerg, 20);
    const marine = unit(UnitType.Marine, Faction.Terran, 23);
    const scv = spawnWorker(world, { x: at(21), y: at(20), factionId: Faction.Terran, unitTypeId: UnitType.SCV });
    atkDamage[scv] = 5;
    canTargetGround[scv] = 1;
    expect(pick(roach)).toBe(marine);
    targetEntity[scv] = roach;
    expect(pick(roach)).toBe(scv);
    targetEntity[scv] = -1;
    const fortress = wall(BuildingType.PlanetaryFortress, 25, Faction.Terran);
    atkDamage[fortress] = 40;
    canTargetGround[fortress] = 1;
    workerState[scv] = WorkerState.Repairing;
    workerTargetEid[scv] = fortress;
    movePathIndex[scv] = -1;
    expect(pick(roach)).toBe(scv);
    // At a depot it is worth no more than the depot
    workerTargetEid[scv] = wall(BuildingType.SupplyDepot, 26, Faction.Terran);
    expect(pick(roach)).toBe(marine);
  });

  it('a garrison makes a Bunker a threat, but one that comes after soldiers', () => {
    const roach = unit(UnitType.Roach, Faction.Zerg, 20);
    const bunker = wall(BuildingType.Bunker, 21, Faction.Terran);
    const medivac = spawnWorker(world, { x: at(23), y: at(20), factionId: Faction.Terran, unitTypeId: UnitType.SCV });
    expect(pick(roach)).toBe(medivac);
    cargoCount[bunker] = 2;
    expect(pick(roach)).toBe(bunker);
    const marine = unit(UnitType.Marine, Faction.Terran, 25);
    expect(pick(roach)).toBe(marine);
    buildState[bunker] = BuildState.UnderConstruction;
    hpCurrent[marine] = 0;
    expect(pick(roach)).toBe(medivac);
  });

  it('a Widow Mine in the ground comes before one above it', () => {
    const marine = unit(UnitType.Marine, Faction.Zerg, 20);
    unit(UnitType.WidowMine, Faction.Terran, 21);
    const dug = unit(UnitType.WidowMine, Faction.Terran, 24);
    burrowed[dug] = revealed[dug] = 1;
    expect(pick(marine)).toBe(dug);
  });

  it('Thors take the one that needs the least turning, Marines the nearest', () => {
    for (const [type, straight] of [[UnitType.Thor, true], [UnitType.Marine, false]] as const) {
      const shooter = unit(type, Faction.Terran, 20);
      aim[shooter] = 0;
      const ahead = unit(UnitType.Roach, Faction.Zerg, 24);
      const beside = unit(UnitType.Roach, Faction.Zerg, 20, 22);
      expect(pick(shooter)).toBe(straight ? ahead : beside);
      hpCurrent[ahead] = hpCurrent[beside] = hpCurrent[shooter] = 0;
    }
  });
});

describe('How far a unit looks', () => {
  it('a Marine half a tile past its range, a Marauder as well, a Zergling five tiles', () => {
    for (const [type, tiles] of [[UnitType.Marine, 5.5], [UnitType.Marauder, 6.5], [UnitType.Zergling, 5]] as const) {
      const eid = unit(type, Faction.Terran, 20);
      const enemy = unit(UnitType.Overlord, Faction.Zerg, 20 + tiles + 0.1);
      isAir[enemy] = 0;
      run(1);
      expect([type, targetEntity[eid]]).toEqual([type, -1]);
      posX[enemy] = at(20 + tiles - 0.1);
      run(1);
      expect([type, targetEntity[eid]]).toEqual([type, enemy]);
      hpCurrent[enemy] = hpCurrent[eid] = 0;
    }
  });
});

describe('When a unit changes its mind', () => {
  it('drops a structure for a threat, but no threat for a nearer one', () => {
    const marine = unit(UnitType.Marine, Faction.Terran, 20);
    commandMode[marine] = CommandMode.AttackMove;
    const hatchery = wall(BuildingType.Hatchery, 22);
    run(0.5);
    expect(targetEntity[marine]).toBe(hatchery);
    const roach = unit(UnitType.Roach, Faction.Zerg, 24);
    run(0.5);
    expect(targetEntity[marine]).toBe(roach);
    unit(UnitType.Roach, Faction.Zerg, 21);
    run(0.5);
    expect(targetEntity[marine]).toBe(roach);
  });

  it('gives up a target that vanishes', () => {
    const marine = unit(UnitType.Marine, Faction.Terran, 20);
    const ghost = unit(UnitType.Roach, Faction.Zerg, 22);
    targetEntity[marine] = ghost;
    commandMode[marine] = CommandMode.AttackTarget;
    run(0.1);
    expect(targetEntity[marine]).toBe(ghost);
    cloaked[ghost] = 1;
    run(0.1);
    expect(targetEntity[marine]).toBe(-1);
    expect(commandMode[marine]).toBe(CommandMode.Idle);
  });
});

describe('Shot at from out of range', () => {
  /** A tank with a range of thirteen tiles shoots `victim`; everybody else only watches. */
  function shoot(victim: number): number {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, 32);
    atkRange[tank] = at(13);
    // Thirteen tiles is further than a tank sees: somebody has to look for it
    unit(UnitType.Medivac, Faction.Terran, 24, 26);
    targetEntity[tank] = victim;
    commandMode[tank] = CommandMode.HoldPosition;
    run(1);
    expect(hpCurrent[victim]).toBeLessThan(5000);
    return tank;
  }

  /** An eye close to the tank, which nobody shoots at. */
  const spotter = (): void => { const eye = unit(UnitType.Overlord, Faction.Zerg, 26, 28); commandMode[eye] = CommandMode.HoldPosition; };

  it.each([
    ['idle', CommandMode.Idle, true], ['attack-moving', CommandMode.AttackMove, false], ['patrolling', CommandMode.Patrol, false],
    ['holding', CommandMode.HoldPosition, false], ['moving', CommandMode.Move, false],
  ] as const)('%s', (_name, mode, answers) => {
    spotter();
    const roach = unit(UnitType.Roach, Faction.Zerg, 20);
    commandMode[roach] = mode;
    const tank = shoot(roach);
    expect(targetEntity[roach]).toBe(answers ? tank : -1);
  });

  it('calls friends within four tiles who have nothing to do', () => {
    spotter();
    const victim = unit(UnitType.Roach, Faction.Zerg, 20);
    const near = unit(UnitType.Roach, Faction.Zerg, 20, 23.5);
    const far = unit(UnitType.Roach, Faction.Zerg, 20, 24.5);
    const busy = unit(UnitType.Roach, Faction.Zerg, 20, 22);
    commandMode[busy] = CommandMode.HoldPosition;
    const tank = shoot(victim);
    expect([near, far, busy].map((eid) => targetEntity[eid])).toEqual([tank, -1, -1]);
  });

  it('nobody turns on an attacker that it cannot see', () => {
    const lonely = unit(UnitType.Roach, Faction.Zerg, 19);
    shoot(lonely);
    expect(targetEntity[lonely]).toBe(-1);
    hpCurrent[lonely] = 0;
    const roach = unit(UnitType.Roach, Faction.Zerg, 20);
    const tank = unit(UnitType.SiegeTank, Faction.Terran, 22);
    cloaked[tank] = 1;
    targetEntity[tank] = roach;
    run(1);
    expect(hpCurrent[roach]).toBeLessThan(5000);
    expect(targetEntity[roach]).toBe(-1);
  });

  it('an idle worker and an idle Overlord run; a worker at work does not', () => {
    for (const type of [UnitType.Drone, UnitType.Overlord]) {
      const eid = unit(type, Faction.Zerg, 20);
      isAir[eid] = 0;
      const tank = shoot(eid);
      expect([type, commandMode[eid]]).toEqual([type, CommandMode.Move]);
      expect(movePathIndex[eid]).toBeGreaterThanOrEqual(0);
      hpCurrent[tank] = hpCurrent[eid] = 0;
    }
    const drone = unit(UnitType.Drone, Faction.Zerg, 20);
    commandMode[drone] = CommandMode.Gather;
    shoot(drone);
    expect(commandMode[drone]).toBe(CommandMode.Gather);
  });
});
