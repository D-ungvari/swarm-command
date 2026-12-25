import { expect, it, vi } from 'vitest';
import { MAX_ENTITIES, UnitType } from '../../src/constants';
import { type AttackShot, type Bodies, CombatEffects } from '../../src/render3d/fx/CombatEffects';
import type { GroundDecals } from '../../src/render3d/fx/GroundDecals';
import { Draft, type Particles } from '../../src/render3d/fx/Particles';
import { weaponLook } from '../../src/render3d/fx/weapons';
import type { TerrainField } from '../../src/render3d/world/TerrainField';

it('lets a glaive go from body to body, each blow at the end of its own flight', () => {
  const sheet = new Draft();
  const particles = { now: 1, spawn: vi.fn(() => 0), respawn: vi.fn(), still: vi.fn(), link: vi.fn(), sheet, draft: () => sheet.reset(), emit: vi.fn(() => 0), move: vi.fn(), show: vi.fn() };
  const struck: Array<[target: number, at: number]> = [];
  const xs = [0, 0, 3, 4.2, 5.4];
  const bodies = {
    x: new Float32Array(MAX_ENTITIES), y: new Float32Array(MAX_ENTITIES), z: new Float32Array(MAX_ENTITIES), height: new Float32Array(MAX_ENTITIES).fill(1),
    radius: new Float32Array(MAX_ENTITIES).fill(0.4), velocityX: new Float32Array(MAX_ENTITIES), velocityZ: new Float32Array(MAX_ENTITIES), found: new Int32Array(8),
    airborne: () => false, substance: () => ({ matter: 0, wet: 0, mist: 0, chips: 0, pool: 0 }), halfWidth: () => 0, expect: vi.fn(),
    struck: (eid: number) => { struck.push([eid, particles.now]); },
    near(x: number) { const i = xs.findIndex((v, k) => k > 0 && Math.abs(v - x) < 0.2); if (i > 0) this.found[0] = i; return i > 0 ? 1 : 0; },
  };
  xs.forEach((x, i) => { bodies.x[i] = x; });
  const effects = new CombatEffects(particles as unknown as Particles, { add: vi.fn() } as unknown as GroundDecals, { heightAt: () => 0 } as unknown as TerrainField);
  effects.attach(bodies as unknown as Bodies);
  effects.update();
  const point = (x: number): { x: number; y: number; z: number } => ({ x, y: 0.8, z: 0 });
  // The rules tell of the bounces before the renderer has thrown the glaive
  effects.bolt(point(3), point(4.2), UnitType.Mutalisk, 19);
  effects.bolt(point(4.2), point(5.4), UnitType.Mutalisk, 19);
  const shot: AttackShot = {
    look: weaponLook(UnitType.Mutalisk, 0, false), attacker: 1, target: 2, muzzles: new Float32Array([0, 2.6, 0]), muzzleCount: 1, count: 0, veiled: false, due: 0, damage: 9, range: 3,
    x: 0, y: 2.6, z: 0, radius: 0.6, slender: 1,
  };
  effects.attack(shot);
  effects.update();
  expect(effects.owed[3]).toBeCloseTo(3);
  expect(effects.owed[4]).toBeCloseTo(1);
  for (let i = 0; i < 60; i++) { particles.now += 1 / 60; effects.update(); }
  expect(struck.map(([eid]) => eid)).toEqual([2, 3, 4]);
  expect(struck[0][1] - 1).toBeLessThan(0.25);
  expect(struck[1][1] - struck[0][1]).toBeGreaterThan(0.1);
  expect(struck[2][1] - 1).toBeLessThan(0.7);
  expect(effects.owed[3] + effects.owed[4]).toBe(0);
});
