import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { WORKER, atkDamage, atkRange, bodyRadius, commandMode, hpCurrent, isAir, movePathIndex, posX, posY, resetComponents, targetEntity } from '../../src/ecs/components';
import { bodyGap } from '../../src/ecs/bodies';
import { spatialHash } from '../../src/ecs/SpatialHash';
import { createWorld, type World } from '../../src/ecs/world';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { unitRadius } from '../../src/data/bodies';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { markBuildingTiles, type MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { combatSystem } from '../../src/systems/CombatSystem';
import { commandSystem } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

describe('unit bodies', () => {
  let world: World;
  let time: number;
  let map: MapData;
  const player = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(32) });
  const resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };

  beforeEach(() => {
    world = createWorld();
    configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
    time = 1;
    map = {
      tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
      creepMap: new Uint8Array(SIZE * SIZE), elevation: new Uint8Array(SIZE * SIZE), watchtowerPositions: [], cols: SIZE, rows: SIZE,
    };
  });
  afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

  const unit = (type: UnitType, factionId: Faction, x: number, y: number): number => {
    const eid = spawnUnit(world, { x: at(x), y: at(y), unitTypeId: type, factionId });
    bodyRadius[eid] = unitRadius(type);
    return eid;
  };
  function run(seconds: number, commands: GameCommand[] = [], fight = false, owner = Faction.Terran): void {
    for (let i = 0; i < seconds * 60; i++) {
      time += STEP;
      spatialHash.rebuild(world);
      commandSystem(world, i === 0 ? commands : [], null as never, map, time, resources, owner);
      movementSystem(world, STEP, map, time);
      if (fight) combatSystem(world, STEP, time, map, resources);
    }
  }

  it('packs a crowd around one point without overlap, and everyone comes to rest', () => {
    const marines = Array.from({ length: 20 }, (_, i) => unit(UnitType.Marine, Faction.Terran, 5 + (i % 5) * 3, 5 + Math.floor(i / 5) * 3));
    // One order each, as a rally point gives them
    run(18, marines.map((eid) => ({ type: CommandType.Move, wx: at(35), wy: at(35), units: [eid] })));
    for (const eid of marines) {
      expect(movePathIndex[eid]).toBe(-1);
      expect(commandMode[eid]).toBe(CommandMode.Idle);
      expect(Math.hypot(posX[eid] - at(35), posY[eid] - at(35))).toBeLessThan(5 * TILE_SIZE);
      for (const other of marines) if (other !== eid) expect(Math.hypot(posX[eid] - posX[other], posY[eid] - posY[other])).toBeGreaterThan(0.6 * TILE_SIZE);
    }
  });

  it('lets a zergling reach a command center at its wall', () => {
    const base = spawnBuilding(world, { x: at(30), y: at(30), buildingTypeId: BuildingType.CommandCenter, factionId: Faction.Terran });
    const def = BUILDING_DEFS[BuildingType.CommandCenter]!;
    bodyRadius[base] = (def.tileWidth * TILE_SIZE) / 2;
    markBuildingTiles(map, 30, 30, def.tileWidth, def.tileHeight);
    hpCurrent[base] = 1500;
    const zergling = unit(UnitType.Zergling, Faction.Zerg, 30, 20);
    atkRange[zergling] = 0.5 * TILE_SIZE;
    atkDamage[zergling] = 5;
    run(6, [{ type: CommandType.AttackMove, wx: at(30), wy: at(30), units: [zergling] }], true, Faction.Zerg);
    expect(hpCurrent[base]).toBeLessThan(1500);
    expect(bodyGap(zergling, base)).toBeLessThanOrEqual(0.5 * TILE_SIZE);
  });

  it('brings idle neighbours along when one is shot from outside their scan', () => {
    const tank = unit(UnitType.SiegeTank, Faction.Terran, 30, 30);
    atkRange[tank] = 13 * TILE_SIZE; atkDamage[tank] = 15;
    const [victim, friend, stranger] = [unit(UnitType.Roach, Faction.Zerg, 30, 19), unit(UnitType.Roach, Faction.Zerg, 32, 19), unit(UnitType.Roach, Faction.Zerg, 55, 5)];
    for (const eid of [victim, friend, stranger]) { atkDamage[eid] = 16; atkRange[eid] = 4 * TILE_SIZE; hpCurrent[eid] = 145; }
    // Nobody goes for a tank that nobody sees
    const eye = unit(UnitType.Overlord, Faction.Zerg, 38, 26);
    isAir[eye] = 1;
    atkDamage[eye] = 0;
    targetEntity[tank] = victim;
    run(0.2, [], true);
    expect(targetEntity[friend]).toBe(tank);
    expect(targetEntity[stranger]).toBeLessThan(1);
    expect(isAir[friend]).toBe(0);
  });

  it('does not call on those who can only strike from under the ground', () => {
    const victim = unit(UnitType.Roach, Faction.Zerg, 30, 30);
    hpCurrent[victim] = 1e6;
    atkDamage[victim] = 1e-3;
    const lurker = unit(UnitType.Lurker, Faction.Zerg, 32, 31);
    atkDamage[lurker] = 20;
    const marine = unit(UnitType.Marine, Faction.Terran, 26, 30);
    atkDamage[marine] = 6;
    atkRange[marine] = 5 * TILE_SIZE;
    run(3, [], true);
    expect(hpCurrent[victim]).toBeLessThan(1e6);
    expect(targetEntity[lurker]).toBeLessThan(1);
  });

  it('keeps idle workers out of fights', () => {
    const scv = unit(UnitType.SCV, Faction.Terran, 10, 10);
    atkDamage[scv] = 5;
    world.mask[scv] |= WORKER;
    unit(UnitType.Zergling, Faction.Zerg, 12, 10);
    run(0.5, [], true);
    expect(targetEntity[scv]).toBeLessThan(1);
  });
});
