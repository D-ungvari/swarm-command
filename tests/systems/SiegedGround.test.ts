import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, SiegeMode, TILE_SIZE, UnitType } from '../../src/constants';
import { bodyRadius, commandMode, hpCurrent, isAir, movePathIndex, posX, posY, resetComponents, setPath, siegeMode } from '../../src/ecs/components';
import { spatialHash } from '../../src/ecs/SpatialHash';
import { createWorld, type World } from '../../src/ecs/world';
import { unitRadius } from '../../src/data/bodies';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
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

  it('leads a Marauder around two tanks that leave room only for a Marine', () => {
    // 2.4 tiles apart, as in match 2:43: a gap of 0.65 tiles
    const left = unit(UnitType.SiegeTank, 18.8, 20);
    const right = unit(UnitType.SiegeTank, 21.2, 20);
    siegeMode[left] = siegeMode[right] = SiegeMode.Sieged;
    siegedGroundSystem(world, map);
    const marauder = unit(UnitType.Marauder, 20, 12);
    issuePathCommand(world, [marauder], at(20), at(30), map, CommandMode.AttackMove);
    run(9);
    expect(posY[marauder]).toBeGreaterThan(at(29));
    expect(map.walkable.filter((open) => open !== 1).length).toBeLessThan(20);
  });

  it('counts a spot as reached when a tank has dug in right on it', () => {
    const tank = unit(UnitType.SiegeTank, 20, 20);
    siegeMode[tank] = SiegeMode.Sieged;
    siegedGroundSystem(world, map);
    const marine = unit(UnitType.Marine, 20, 12);
    // The spot itself is on open ground, but the tank's body covers it
    issuePathCommand(world, [marine], at(20), at(20) - 0.74 * TILE_SIZE, map, CommandMode.AttackMove);
    run(5);
    expect(movePathIndex[marine]).toBe(-1);
    expect(unitOrders(world).active(marine)).toBeNull();
    expect(posY[marine]).toBeGreaterThan(at(18));
  });

  it('walks back to the corner when friends have pushed it behind the wall again', () => {
    for (let row = 20; row <= 26; row++) for (let col = 0; col <= 20; col++) map.walkable[row * SIZE + col] = 0;
    // The corner is turned; the next one is far to the left along the wall, so sliding along it takes for ever
    const roach = unit(UnitType.Roach, 21, 22);
    setPath(roach, [[at(21), at(19)], [at(3), at(17)]]);
    movePathIndex[roach] = 1;
    commandMode[roach] = CommandMode.Move;
    posX[roach] = 21 * TILE_SIZE + 1;
    run(2.5);
    expect(posX[roach]).toBeLessThan(at(19));
    expect(posY[roach]).toBeLessThan(20 * TILE_SIZE);
  });

  it('shoves an idle friend along the wall it leans on, out of a gap one tile wide', () => {
    // As in match 2:53: the Hellion's back is to one depot, the tank comes past the other
    for (let row = 0; row < SIZE; row++) if (row !== 20) for (const col of [14, 15]) map.walkable[row * SIZE + col] = 0;
    const hellion = unit(UnitType.Hellion, 0, 0);
    posX[hellion] = 15.3 * TILE_SIZE;
    posY[hellion] = 20.01 * TILE_SIZE;
    const tank = unit(UnitType.SiegeTank, 0, 0);
    posX[tank] = 16.02 * TILE_SIZE;
    posY[tank] = 21.29 * TILE_SIZE;
    setPath(tank, [[at(13), at(20)], [at(6), at(20)]]);
    commandMode[tank] = CommandMode.Move;
    run(8);
    expect(posX[tank]).toBeLessThan(at(12));
    expect(map.walkable[tileOf(hellion)]).toBe(1);
  });

  it('never lets a rounding error push anybody into a wall', () => {
    for (let row = 0; row < SIZE; row++) map.walkable[row * SIZE + 20] = 0;
    const edge = 20 * TILE_SIZE;
    const pushed = unit(UnitType.Marine, 10, 10);
    const pushing = unit(UnitType.Marine, 9, 10);
    const reach = bodyRadius[pushed] + bodyRadius[pushing];
    let inside = 0;
    // The last position before the wall that a Float32 can hold, and pushes smaller than the distance to the next
    for (let i = 1; i <= 200; i++) {
      posX[pushed] = edge - 0.00004;
      posX[pushing] = edge - reach + i * 1e-5;
      posY[pushed] = posY[pushing] = at(10);
      run(1 / 60);
      if (map.walkable[tileOf(pushed)] !== 1) inside++;
    }
    expect(inside).toBe(0);
  });

  it('never drops a new order because friends had taken the last spot', () => {
    const friends = [unit(UnitType.Zergling, 20, 20, Faction.Zerg), unit(UnitType.Zergling, 19, 20, Faction.Zerg)];
    issuePathCommand(world, friends, at(20), at(20), map, CommandMode.Move);
    run(3);
    const late = unit(UnitType.Zergling, 25, 20, Faction.Zerg);
    // Whatever the moment, the next order counts
    let dropped = 0;
    for (let ticks = 40; ticks < 130; ticks++) {
      posX[late] = at(25);
      posY[late] = at(20);
      issuePathCommand(world, [late], at(20), at(20), map, CommandMode.Move);
      run(ticks / 60);
      issuePathCommand(world, [late], at(20), at(35), map, CommandMode.Move);
      run(0.1);
      if (!unitOrders(world).active(late)) dropped++;
    }
    expect(dropped).toBe(0);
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
