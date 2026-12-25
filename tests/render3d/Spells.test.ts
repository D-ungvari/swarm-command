import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vector3 } from 'three';
import { Faction, MAX_ENTITIES, TILE_SIZE, UnitType } from '../../src/constants';
import { castAbility, energy, hpCurrent, posX, posY, resetComponents } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import type { CombatEffects } from '../../src/render3d/fx/CombatEffects';
import { Decal, type GroundDecals } from '../../src/render3d/fx/GroundDecals';
import type { GroundLines } from '../../src/render3d/fx/GroundLines';
import { Draft, type Particles } from '../../src/render3d/fx/Particles';
import { Crowd } from '../../src/render3d/fx/Crowd';
import { type Casters, Spells } from '../../src/render3d/fx/Spells';
import type { TerrainField } from '../../src/render3d/world/TerrainField';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { abilitySystem } from '../../src/systems/AbilitySystem';
import { beginCast, breakOff } from '../../src/systems/CastSystem';
import { inFlight } from '../../src/systems/Projectiles';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let time: number;
let spells: Spells;
const sheet = new Draft();
const particles = { spawn: vi.fn(), still: vi.fn(), link: vi.fn(), sheet, draft: () => sheet.reset(), emit: vi.fn(() => 0), move: vi.fn(), show: vi.fn() };
const decals = { add: vi.fn() };
const strike = vi.fn();
const bodies = {
  x: new Float32Array(MAX_ENTITIES), y: new Float32Array(MAX_ENTITIES), z: new Float32Array(MAX_ENTITIES), height: new Float32Array(MAX_ENTITIES).fill(1),
  radius: new Float32Array(MAX_ENTITIES).fill(0.4), drawn: new Uint8Array(MAX_ENTITIES).fill(1), found: new Int32Array(8), near: () => 0, halfWidth: () => 0,
  substance: () => ({ chips: 0 }), casts: vi.fn(), watched: () => true,
  // A muzzle stands one tile beside the caster, so that a flight that began in its middle would show
  muzzleOf: (eid: number, _index: number, out: Vector3) => { out.set(posX[eid] / TILE_SIZE, 1, posY[eid] / TILE_SIZE + 1); return true; },
};

beforeEach(() => {
  world = createWorld();
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  time = 1;
  vi.clearAllMocks();
  const bursts = { density: 1, some: (n: number) => n, groundAt: () => 0, sparks: vi.fn(), explosion: vi.fn(), spray: vi.fn(), strikeMark: vi.fn(), scorch: vi.fn(), dust: vi.fn(), fumes: vi.fn(), chips: vi.fn() };
  spells = new Spells(
    particles as unknown as Particles, decals as unknown as GroundDecals, { circle: vi.fn() } as unknown as GroundLines, { heightAt: () => 0 } as unknown as TerrainField,
    { bursts, crowd: new Crowd(), strike, muzzle: vi.fn(), gather: vi.fn(), warp: vi.fn() } as unknown as CombatEffects, bodies as unknown as Casters,
  );
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

/** One step of the rules and the frame that shows it. */
function frame(): void {
  time += STEP;
  abilitySystem(world, STEP, time);
  for (let eid = 1; eid < world.nextEid; eid++) { bodies.x[eid] = posX[eid] / TILE_SIZE; bodies.z[eid] = posY[eid] / TILE_SIZE; }
  spells.render(world, time, STEP, 1);
}

describe('spells as they are seen', () => {
  it('shows the hit of a Yamato in the very frame of its damage, and never before', () => {
    const ship = spawnUnit(world, { unitTypeId: UnitType.Battlecruiser, factionId: Faction.Terran, x: at(5), y: at(10) });
    const prey = spawnUnit(world, { unitTypeId: UnitType.Ultralisk, factionId: Faction.Zerg, x: at(12), y: at(10) });
    hpCurrent[prey] = 500;
    frame();
    beginCast(world, ship, CommandType.Yamato, prey, posX[prey], posY[prey], time);
    for (let i = 0; i < 400 && hpCurrent[prey] === 500; i++) { expect(strike).not.toHaveBeenCalled(); frame(); }
    expect(hpCurrent[prey]).toBeLessThan(500);
    expect(strike).toHaveBeenCalledTimes(1);
    expect(strike.mock.calls[0][2]).toBe(prey);
  });

  it('lets a flight begin at the muzzle and end where the rules have it', () => {
    const raven = spawnUnit(world, { unitTypeId: UnitType.Raven, factionId: Faction.Terran, x: at(5), y: at(10) });
    frame();
    energy[raven] = 200;
    beginCast(world, raven, CommandType.EMP, 0, at(14), at(10), time);
    while (inFlight(world).length === 0) frame();
    const [first] = particles.still.mock.calls;
    expect(first[3]).toBeGreaterThan(posY[raven] / TILE_SIZE + 0.7);
    while (inFlight(world).length > 0) { particles.still.mockClear(); frame(); if (inFlight(world).length > 0) expect(particles.still.mock.calls[0][1]).toBeCloseTo(inFlight(world)[0].x / TILE_SIZE, 1); }
  });

  it('shows it when a cast is broken off', () => {
    const ship = spawnUnit(world, { unitTypeId: UnitType.Battlecruiser, factionId: Faction.Terran, x: at(5), y: at(10) });
    frame();
    beginCast(world, ship, CommandType.TacticalJump, 0, at(20), at(20), time);
    for (let i = 0; i < 20; i++) frame();
    expect(castAbility[ship]).toBe(CommandType.TacticalJump);
    particles.spawn.mockClear();
    breakOff(world, ship, time);
    frame();
    expect(particles.spawn.mock.calls.length).toBeGreaterThan(5);
  });

  it('keeps a Blinding Cloud on the ground as long as the rules do', () => {
    const viper = spawnUnit(world, { unitTypeId: UnitType.Viper, factionId: Faction.Zerg, x: at(5), y: at(10) });
    frame();
    beginCast(world, viper, CommandType.BlindingCloud, 0, at(12), at(10), time);
    frame();
    const lies = (): boolean => decals.add.mock.calls.some(([kind]) => kind === Decal.Cloud);
    expect(lies()).toBe(true);
    for (let i = 0; i < 60 * 20; i++) frame();
    decals.add.mockClear();
    frame();
    expect(lies()).toBe(false);
  });
});
