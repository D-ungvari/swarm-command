import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, SiegeMode, TILE_SIZE, UnitType } from '../../src/constants';
import { bodyRadius, commandMode, hpCurrent, isAir, movePathIndex, posX, posY, resetComponents, siegeMode } from '../../src/ecs/components';
import { spatialHash } from '../../src/ecs/SpatialHash';
import { createWorld, type World } from '../../src/ecs/world';
import { unitRadius } from '../../src/data/bodies';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { issuePathCommand } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import { siegedGroundSystem } from '../../src/systems/SiegedGround';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 40;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

describe('ways past things that do not move', () => {
  let world: World;
  let time: number;
  let map: MapData;
  const tileOf = (eid: number): number => Math.floor(posY[eid] / TILE_SIZE) * SIZE + Math.floor(posX[eid] / TILE_SIZE);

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

  const unit = (type: UnitType, x: number, y: number, factionId: Faction = Faction.Terran): number => {
    const eid = spawnUnit(world, { x: at(x), y: at(y), unitTypeId: type, factionId });
    bodyRadius[eid] = unitRadius(type);
    return eid;
  };
  function run(seconds: number, watch?: () => void): void {
    for (let i = 0; i < seconds * 60; i++) {
      time += STEP;
      spatialHash.rebuild(world);
      movementSystem(world, STEP, map, time);
      siegedGroundSystem(world, map);
      watch?.();
    }
  }
  /** A wall across the map with an opening. */
  function wall(row: number, from: number, to: number): void {
    for (let col = 0; col < SIZE; col++) if (col < from || col > to) map.walkable[row * SIZE + col] = 0;
  }

  it('leads an army around a tank that digs in on its way', () => {
    wall(20, 17, 22);
    const tank = unit(UnitType.SiegeTank, 19, 20);
    const marines = Array.from({ length: 12 }, (_, i) => unit(UnitType.Marine, 15 + (i % 6), 8 + Math.floor(i / 6)));
    issuePathCommand(world, marines, at(19), at(32), map, CommandMode.Move);
    run(0.5);
    siegeMode[tank] = SiegeMode.Sieged;
    run(14);
    for (const eid of marines) expect(posY[eid]).toBeGreaterThan(at(26));
    expect(Math.hypot(posX[tank] - at(19), posY[tank] - at(20))).toBeLessThan(1);
  });

  it('opens the ground again when the tanks leave or die', () => {
    const first = unit(UnitType.SiegeTank, 10, 10);
    const second = unit(UnitType.SiegeTank, 20, 10);
    siegeMode[first] = siegeMode[second] = SiegeMode.Sieged;
    siegedGroundSystem(world, map);
    expect(map.walkable[tileOf(first)]).toBe(0);
    expect(map.walkable[tileOf(second)]).toBe(0);
    siegeMode[first] = SiegeMode.Mobile;
    hpCurrent[second] = 0;
    siegedGroundSystem(world, map);
    expect(map.walkable.every((open) => open === 1)).toBe(true);
  });

  it('gets a group around a corner without circling, and never into the wall', () => {
    for (let row = 0; row <= 25; row++) map.walkable[row * SIZE + 20] = 0;
    const marines = Array.from({ length: 10 }, (_, i) => unit(UnitType.Marine, 8 + (i % 5) * 2, 8 + Math.floor(i / 5) * 2));
    issuePathCommand(world, marines, at(30), at(10), map, CommandMode.AttackMove);
    let inWall = 0;
    run(16, () => { for (const eid of marines) if (map.walkable[tileOf(eid)] !== 1) inWall++; });
    expect(inWall).toBe(0);
    for (const eid of marines) expect(posX[eid]).toBeGreaterThan(at(24));
  });

  it('lets a flyer pass over one that hovers in its way, and flies straight', () => {
    wall(20, 0, 1);
    const medivac = unit(UnitType.Medivac, 20, 10);
    const overlord = unit(UnitType.Overlord, 20, 18, Faction.Zerg);
    isAir[medivac] = isAir[overlord] = 1;
    issuePathCommand(world, [medivac], at(20), at(30), map, CommandMode.Move);
    let aside = 0;
    run(10, () => { aside = Math.max(aside, Math.abs(posX[medivac] - at(20))); });
    expect(movePathIndex[medivac]).toBe(-1);
    expect(commandMode[medivac]).toBe(CommandMode.Idle);
    expect(posY[medivac]).toBeGreaterThan(at(29));
    expect(aside).toBeLessThan(TILE_SIZE / 2);
  });
});
