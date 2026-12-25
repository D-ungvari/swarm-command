import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, Faction, SiegeMode, TILE_SIZE, UnitType } from '../../src/constants';
import { bodyRadius, burrowed, commandMode, hpCurrent, isAir, movePathIndex, posX, posY, resetComponents, setPath, siegeMode, targetEntity } from '../../src/ecs/components';
import { spatialHash } from '../../src/ecs/SpatialHash';
import { createWorld, type World } from '../../src/ecs/world';
import { unitRadius } from '../../src/data/bodies';
import type { MapData } from '../../src/map/MapData';
import { closeForBody, reopen } from '../../src/map/TankGround';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS, unitOrders } from '../../src/simulation/Orders';
import { issuePathCommand } from '../../src/systems/CommandSystem';
import { movementSystem } from '../../src/systems/MovementSystem';
import { siegedGroundSystem } from '../../src/systems/SiegedGround';
import { shutsPassage } from '../../src/systems/TankRoom';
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

  it('keeps the ground it closed for one body apart from that for another width, other tanks and tanks that have moved', () => {
    const [marine, thor] = [unit(UnitType.Marine, 5, 5), unit(UnitType.Thor, 5, 8)];
    const dig = (x: number, y: number): number => { const eid = unit(UnitType.SiegeTank, x, y); siegeMode[eid] = SiegeMode.Sieged; return eid; };
    const tanks = [dig(20, 20), dig(22, 20)];
    const closedFor = (eid: number): string => {
      siegedGroundSystem(world, map);
      const before = map.walkable.slice();
      closeForBody(eid, map);
      const now = map.walkable.slice();
      reopen(map);
      expect(map.walkable).toEqual(before);
      return Array.from(now.keys()).filter((tile) => now[tile] !== before[tile]).join(' ');
    };
    const first = [closedFor(marine), closedFor(thor)];
    expect(first[0].length).toBeLessThan(first[1].length);
    expect([closedFor(marine), closedFor(thor)]).toEqual(first);
    // Whoever stands there itself keeps its own tile
    posX[marine] = at(21); posY[marine] = at(18);
    const inside = closedFor(marine).split(' ');
    expect(inside).not.toContain(String(18 * SIZE + 21));
    posX[marine] = at(5); posY[marine] = at(5);
    expect(closedFor(marine)).toBe(first[0]);
    siegeMode[tanks[1]] = SiegeMode.Mobile;
    const alone = closedFor(thor);
    expect(alone.length).toBeLessThan(first[1].length);
    posX[tanks[1]] = at(20); posY[tanks[1]] = at(22);
    siegeMode[tanks[1]] = SiegeMode.Sieged;
    const moved = closedFor(thor);
    expect(moved).not.toBe(first[1]);
    expect(moved).not.toBe(alone);
  });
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

  it('does not walk into the rock out of an inner corner that friends have pushed it into', () => {
    // As Hellion #291 in match 0:21 at 12:13: blocked to the side and ahead, so there is nothing to slide along
    for (let row = 18; row <= 26; row++) for (let col = 20; col <= 30; col++) if (col > 20 || row > 20) map.walkable[row * SIZE + col] = 0;
    const hellion = unit(UnitType.Hellion, 20, 20);
    const [goalX, goalY] = [at(34), at(29)];
    issuePathCommand(world, [hellion], goalX, goalY, map, CommandMode.Move);
    // The way it was on before it was pushed off
    setPath(hellion, [[goalX, goalY]]);
    let inside = 0;
    run(9, () => { if (map.walkable[tileOf(hellion)] !== 1) inside++; });
    expect(inside).toBe(0);
    expect(Math.hypot(posX[hellion] - goalX, posY[hellion] - goalY)).toBeLessThan(TILE_SIZE);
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

  it('keeps its order when friends who once rested at its goal stand shooting on the way there', () => {
    for (let row = 0; row < SIZE; row++) if (row !== 20) for (let col = 10; col <= 12; col++) map.walkable[row * SIZE + col] = 0;
    const friends = [18, 19, 20].map((col) => unit(UnitType.Marauder, col, 20));
    issuePathCommand(world, friends, at(18), at(20), map, CommandMode.Move);
    run(3);
    const enemy = unit(UnitType.Roach, 30, 5, Faction.Zerg);
    issuePathCommand(world, friends, at(35), at(20), map, CommandMode.AttackMove);
    const marine = unit(UnitType.Marine, 8, 20);
    issuePathCommand(world, [marine], at(18), at(20), map, CommandMode.AttackMove);
    run(2.5, () => {
      friends.forEach((eid, i) => { posX[eid] = at(11 + i); posY[eid] = at(20); movePathIndex[eid] = -1; targetEntity[eid] = enemy; });
    });
    expect(posX[marine]).toBeLessThan(at(15));
    expect(unitOrders(world).active(marine)).not.toBeNull();
  });

  it('looks for a new way when something is built beyond the corner it has just turned', () => {
    wall(21, 18, 18);
    wall(22, 18, 18);
    for (const col of [15, 16, 17, 22, 23]) map.walkable[23 * SIZE + col] = 0;
    const site = [[19, 24], [20, 24], [21, 24], [19, 25], [20, 25], [21, 25]].map(([col, row]) => row * SIZE + col);
    // Whether it can still see the corner from the new wall depends on a hair's breadth, so try many starts
    let turns = 0;
    for (let start = 0; start < 60; start++) {
      for (const tile of site) map.walkable[tile] = 1;
      const hellion = unit(UnitType.Hellion, 18, 19 + start * 0.013);
      issuePathCommand(world, [hellion], at(29), at(32), map, CommandMode.Move);
      run(0.2);
      for (const tile of site) map.walkable[tile] = 0;
      let back = 0, last = 0;
      run(8, () => { if (movePathIndex[hellion] < last) back++; last = movePathIndex[hellion]; });
      expect(posY[hellion]).toBeGreaterThan(at(29));
      turns = Math.max(turns, back);
      hpCurrent[hellion] = 0;
      posX[hellion] = posY[hellion] = 0;
    }
    expect(turns).toBe(2); // the new path and its end
  }, 120_000); // Sixty units one after another: seconds alone, half a minute on a busy machine

  it('walks over burrowed units, friend or foe', () => {
    wall(20, 18, 18);
    const lurker = unit(UnitType.Lurker, 18, 20);
    const mine = unit(UnitType.WidowMine, 18, 22, Faction.Zerg);
    burrowed[lurker] = burrowed[mine] = 1;
    const roaches = Array.from({ length: 4 }, (_, i) => unit(UnitType.Roach, 17 + i, 14));
    issuePathCommand(world, roaches, at(18), at(30), map, CommandMode.Move);
    run(9);
    for (const eid of roaches) expect(Math.hypot(posX[eid] - at(18), posY[eid] - at(30))).toBeLessThan(2.5 * TILE_SIZE);
    expect([posX[lurker], posY[lurker]]).toEqual([at(18), at(20)]);
  });

  it('stops idle units that walk to the same spot without an order, instead of letting them circle', () => {
    const banelings = [[19, 20], [21, 20], [20, 22]].map(([col, row]) => unit(UnitType.Baneling, col, row));
    for (const eid of banelings) setPath(eid, [[at(20), at(20.5)]]);
    run(4);
    for (const eid of banelings) {
      expect(movePathIndex[eid]).toBe(-1);
      expect(Math.hypot(posX[eid] - at(20), posY[eid] - at(20.5))).toBeLessThan(1.5 * TILE_SIZE);
    }
  });

  it('knows when the next tank to dig in would shut a passage, and when there is still a way around', () => {
    // The way out of a natural in match 2:63: a mouth five tiles wide into open ground, tanks dug in just outside
    for (let row = 5; row < 18; row++) for (const col of [12, 18]) map.walkable[row * SIZE + col] = 0;
    for (let col = 0; col < SIZE; col++) if (col < 13 || col > 17) map.walkable[17 * SIZE + col] = 0;
    const [first, second, third] = [[17.5, 18.3], [15.7, 19], [13.3, 19]].map(([x, y]) => { const eid = unit(UnitType.SiegeTank, 0, 0); posX[eid] = x * TILE_SIZE; posY[eid] = y * TILE_SIZE; return eid; });
    expect(shutsPassage(map, first, [])).toBe(false);
    expect(shutsPassage(map, second, [first])).toBe(false);
    siegeMode[first] = siegeMode[second] = SiegeMode.Sieged;
    siegedGroundSystem(world, map);
    expect(shutsPassage(map, third, [])).toBe(true);
    // In the open it may
    posY[third] = 28 * TILE_SIZE;
    expect(shutsPassage(map, third, [])).toBe(false);
  });

  it('lets three friends past a corner that all of them want and that no longer shows the way on', () => {
    // As in match 3:24: the way on from the corner was shut after the route was laid
    for (let col = 14; col < 27; col++) map.walkable[16 * SIZE + col] = 0;
    const group = [[19.6, 20.2], [20.5, 20.2], [20, 21]].map(([col, row]) => unit(UnitType.Marine, col, row));
    for (const eid of group) {
      setPath(eid, [[at(20), at(20.5)], [at(20), at(10)]]);
      commandMode[eid] = CommandMode.Move;
    }
    run(12);
    for (const eid of group) expect(posY[eid]).toBeLessThan(at(12));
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
