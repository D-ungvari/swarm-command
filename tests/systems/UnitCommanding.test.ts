import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  createTestWorld,
  spawnUnit,
  cleanupEntities,
  createTestMap,
  Faction,
  CommandMode,
} from '../helpers';
import { movementSystem } from '../../src/systems/MovementSystem';
import { combatSystem } from '../../src/systems/CombatSystem';
import { issuePathCommand } from '../../src/systems/CommandSystem';
import {
  commandMode,
  movePathIndex,
  nextAutoAcquireTime,
  pathLengths,
  paths,
  resetComponents,
  setPath,
  targetEntity,
} from '../../src/ecs/components';
import type { World } from '../../src/ecs/world';
import type { MapData } from '../../src/map/MapData';

describe('UnitCommanding', () => {
  let world: World;
  let map: MapData;
  const eids: number[] = [];

  beforeEach(() => {
    world = createTestWorld();
    map = createTestMap();
    eids.length = 0;
  });

  afterEach(() => {
    cleanupEntities(eids);
  });

  function track(eid: number): number {
    eids.push(eid);
    return eid;
  }

  it('resets Move to Idle and clears auto-acquire cooldown when a move path completes', () => {
    const unit = track(spawnUnit(world, { x: 100, y: 100, factionId: Faction.Terran }));

    commandMode[unit] = CommandMode.Move;
    nextAutoAcquireTime[unit] = 99;
    setPath(unit, [[100, 100]]);

    movementSystem(world, 1 / 60, map, 1.0);

    expect(movePathIndex[unit]).toBe(-1);
    expect(commandMode[unit]).toBe(CommandMode.Idle);
    expect(nextAutoAcquireTime[unit]).toBe(0);
  });

  it('treats a stale missing waypoint as path completion for Move commands', () => {
    const unit = track(spawnUnit(world, { x: 100, y: 100, factionId: Faction.Terran }));

    commandMode[unit] = CommandMode.Move;
    nextAutoAcquireTime[unit] = 99;
    movePathIndex[unit] = 0;
    pathLengths[unit] = 0;

    movementSystem(world, 1 / 60, map, 1.0);

    expect(movePathIndex[unit]).toBe(-1);
    expect(commandMode[unit]).toBe(CommandMode.Idle);
    expect(nextAutoAcquireTime[unit]).toBe(0);
  });

  it('auto-acquires immediately after arriving near an enemy', () => {
    const attacker = track(spawnUnit(world, {
      x: 100,
      y: 100,
      factionId: Faction.Terran,
      range: 200,
    }));
    const enemy = track(spawnUnit(world, {
      x: 150,
      y: 100,
      factionId: Faction.Zerg,
      hp: 50,
    }));

    commandMode[attacker] = CommandMode.Move;
    nextAutoAcquireTime[attacker] = 99;
    setPath(attacker, [[100, 100]]);

    movementSystem(world, 1 / 60, map, 1.0);
    combatSystem(world, 1 / 60, 1.0, map);

    expect(commandMode[attacker]).toBe(CommandMode.Idle);
    expect(targetEntity[attacker]).toBe(enemy);
  });

  it('resetComponents clears component-owned auto-acquire timing', () => {
    const unit = track(spawnUnit(world, { factionId: Faction.Terran }));

    nextAutoAcquireTime[unit] = 42;
    resetComponents(unit);

    expect(nextAutoAcquireTime[unit]).toBe(0);
  });

  it('gives large groups per-unit paths instead of sharing the lead path', () => {
    const units: number[] = [];
    for (let i = 0; i < 30; i++) {
      units.push(track(spawnUnit(world, {
        x: 64 + (i % 6) * 32,
        y: 64 + Math.floor(i / 6) * 32,
        factionId: Faction.Terran,
      })));
    }

    issuePathCommand(world, units, 448, 448, map, CommandMode.Move);

    const firstWaypoints = units.map((eid) => {
      expect(pathLengths[eid]).toBeGreaterThan(0);
      expect(commandMode[eid]).toBe(CommandMode.Move);
      return `${paths[eid][0]},${paths[eid][1]}`;
    });
    expect(new Set(firstWaypoints).size).toBeGreaterThan(1);
  });

  it('falls back to a direct per-unit waypoint when A* cannot find a path', () => {
    const unit = track(spawnUnit(world, { x: 100, y: 100, factionId: Faction.Terran }));
    map.walkable.fill(0);

    issuePathCommand(world, [unit], 200, 200, map, CommandMode.Move);

    expect(pathLengths[unit]).toBe(1);
    expect(paths[unit][0]).toBe(200);
    expect(paths[unit][1]).toBe(200);
    expect(commandMode[unit]).toBe(CommandMode.Move);
  });
});
