import { expect, it, vi } from 'vitest';
import { MAX_ENTITIES, UnitType } from '../../src/constants';
import { type AttackShot, type Bodies, CombatEffects } from '../../src/render3d/fx/CombatEffects';
import type { GroundDecals } from '../../src/render3d/fx/GroundDecals';
import { Draft, type Particles } from '../../src/render3d/fx/Particles';
import { weaponLook } from '../../src/render3d/fx/weapons';
import type { TerrainField } from '../../src/render3d/world/TerrainField';

interface Spawned { x: number; life: number }
interface Stage { effects: CombatEffects; particles: { now: number }; spawned: Spawned[]; struck: Array<[target: number, at: number]> }

function stage(): Stage {
  const sheet = new Draft();
  const spawned: Spawned[] = [];
  const particles = { now: 1, spawn: (_sprite: number, made: Spawned) => spawned.push(made), respawn: vi.fn(), still: vi.fn(), link: vi.fn(), sheet, draft: () => sheet.reset(), emit: vi.fn(() => 0), move: vi.fn(), show: vi.fn() };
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
  return { effects, particles, spawned, struck };
}

it('lets a glaive go from body to body, each blow at the end of its own flight', () => {
  const { effects, particles, struck } = stage();
  const shot: AttackShot = {
    look: weaponLook(UnitType.Mutalisk, 0, false), attacker: 1, target: 2, muzzles: new Float32Array([0, 2.6, 0]), muzzleCount: 1, count: 0, veiled: false, airborne: false, due: 0, damage: 9, range: 3,
    x: 0, y: 2.6, z: 0, radius: 0.6, slender: 1,
  };
  // As the rules have it: each leg is a shot of its own, and the next one is there in the tick in which the last one has gone
  const legs = [[2, 0, 3], [3, 3, 4.2], [4, 4.2, 5.4]];
  const arrived: number[] = [];
  const thrown: number[] = [];
  legs.forEach(([target, from, to], hop) => {
    shot.target = target;
    shot.muzzles[0] = from;
    effects.fire(hop + 1, shot, hop, particles.now, 0.2, to, 0);
    for (let i = 1; i <= 12; i++) {
      particles.now += 1 / 60;
      effects.guide(hop + 1, target, to, 0, i / 13, 1, false);
      effects.settle();
      effects.update();
      effects.forEachThrown('glaive', (x, _y, _z, _heading, _progress, _seed, _thrower, leg) => { thrown.push(x); expect(leg).toBe(hop); });
    }
    arrived.push(particles.now);
  });
  effects.settle();
  expect(struck.map(([eid]) => eid)).toEqual([2, 3, 4]);
  // Not before the rules let go of the leg, and in the very next frame
  struck.forEach(([, at], i) => expect(at - arrived[i]).toBeCloseTo(i < 2 ? 1 / 60 : 0));
  // It never jumps back or ahead
  for (let i = 1; i < thrown.length; i++) { expect(thrown[i]).toBeGreaterThan(thrown[i - 1] - 0.7); expect(thrown[i]).toBeLessThan(thrown[i - 1] + 0.7); }
});

it('does not land a shot that arrives in the fog, and flies on to the spot when its target is gone', () => {
  const { effects, particles, struck } = stage();
  const shot: AttackShot = {
    look: weaponLook(UnitType.Marauder, 0, false), attacker: 1, target: 2, muzzles: new Float32Array([0, 1, 0]), muzzleCount: 1, count: 0, veiled: false, airborne: false, due: 0, damage: 10, range: 6,
    x: 0, y: 1, z: 0, radius: 0.4, slender: 1,
  };
  effects.fire(1, shot, 0, particles.now, 0.3, 3, 0);
  effects.guide(1, 2, 3, 0, 0.5, 1, true);
  effects.settle();
  effects.settle();
  expect(struck).toEqual([]);
  effects.fire(2, shot, 0, particles.now, 0.3, 3, 0);
  effects.guide(2, 0, 3, 0, 0.5, 1, false);
  effects.settle();
  effects.settle();
  expect(struck).toEqual([]);
  expect(effects.knows(2)).toBe(false);
});

it('shows a streak out of the fog from where it comes into sight', () => {
  const { effects, particles, spawned } = stage();
  const shot: AttackShot = {
    look: weaponLook(UnitType.Hydralisk, 0, false), attacker: 1, target: 2, muzzles: new Float32Array([0, 1, 0]), muzzleCount: 1, count: 0, veiled: true, airborne: false, due: 0, damage: 12, range: 5,
    x: 0, y: 1, z: 0, radius: 0.4, slender: 1,
  };
  effects.fire(1, shot, 0, particles.now, 0.3, 3, 0);
  effects.guide(1, 2, 3, 0, 0.2, 1, true);
  expect(spawned).toEqual([]);
  effects.guide(1, 2, 3, 0, 0.5, 1, false);
  const drawn = spawned.length;
  expect(drawn).toBeGreaterThan(0);
  expect(spawned[0].x).toBeGreaterThan(0.5);
  expect(spawned[0].life).toBeCloseTo(0.15);
  // Once only
  effects.guide(1, 2, 3, 0, 0.7, 1, false);
  expect(spawned.length).toBe(drawn);
});
