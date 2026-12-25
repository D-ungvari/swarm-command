import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import type { AnimState, Model } from '../../src/render3d/kit';
import { simplifierReady } from '../../src/render3d/kit/lod';
import { transformPoint } from '../../src/render3d/kit/model';
import { ghost } from '../../src/render3d/models/terran/ghost';
import { marauder } from '../../src/render3d/models/terran/marauder';
import { marine } from '../../src/render3d/models/terran/marine';
import { reaper } from '../../src/render3d/models/terran/reaper';
import { measureGait } from '../../src/render3d/viewer/measure';
import { factsOf, stateAt } from '../../src/render3d/viewer/poses';

const SEEDS = [0.05, 0.4, 0.8];

function pose(model: Model, state: AnimState): Float32Array {
  const out = new Float32Array(model.partCount * 12);
  model.write(out, 0, state, 0, 0, 0, 0, 0, 0, 1);
  return out;
}

function place(model: Model, state: AnimState, part: string, at: readonly [number, number, number]): Vector3 {
  return transformPoint(pose(model, state), model.partIndex.get(part)! * 12, [...at], new Vector3());
}

describe('Terran infantry', { timeout: 60_000 }, () => {
  beforeAll(() => simplifierReady);

  it.each([[UnitType.Marine, marine, 0.2], [UnitType.Marauder, marauder, 0.2], [UnitType.Ghost, ghost, 0.2]] as const)('unit %i plants its boots', (type, make, stance) => {
    const { feet } = measureGait(make(), factsOf('unit', String(type)));
    expect(feet.map((foot) => foot.part).sort()).toEqual(['footL', 'footR']);
    for (const foot of feet) {
      expect(foot.slide).toBeLessThan(0.04);
      expect(foot.stance).toBeGreaterThan(stance);
      expect(foot.floor).toBeGreaterThan(-0.01);
    }
  });

  it.each([[UnitType.Marine, marine], [UnitType.Marauder, marauder], [UnitType.Ghost, ghost], [UnitType.Reaper, reaper]] as const)('unit %i keeps its planted boot still when it turns on the spot', (type, make) => {
    const model = make();
    const facts = factsOf('unit', String(type));
    const rate = 3;
    const dt = 1 / 120;
    for (const side of [1, -1]) {
      for (const part of ['footL', 'footR']) {
        const { pivot } = model.parts[model.partIndex.get(part)!];
        // The middle of the sole and a point beside it: together they show a boot that is dragged and one that is twisted
        const spots = [[pivot[0], 0, pivot[2] + 0.05], [pivot[0], 0, pivot[2] + 0.15]] as const;
        let slid = 0;
        let turned = 0;
        let before: Vector3[] | null = null;
        for (let t = 0; t < 4; t += dt) {
          const state = stateAt('idle', 3, facts);
          state.turn = rate * side;
          state.stride = t * rate * model.meta.radius * 0.6;
          const out = new Float32Array(model.partCount * 12);
          model.write(out, 0, state, 0, 0, 0, t * rate * side, 0, 0, 1);
          const now = spots.map((at) => transformPoint(out, model.partIndex.get(part)! * 12, [...at], new Vector3()));
          if (before && [...now, ...before].every((p) => Math.abs(p.y) < 0.012)) {
            for (const [i, p] of now.entries()) {
              slid += Math.hypot(p.x - before[i].x, p.z - before[i].z);
              turned += Math.hypot(p.x, p.z) * rate * dt;
            }
          }
          before = now;
        }
        expect(turned).toBeGreaterThan(0.1);
        expect(slid / turned).toBeLessThan(0.05);
      }
    }
  });

  it('the Marauder walks more slowly than the Marine', () => {
    const stride = (make: () => Model, type: number): number => measureGait(make(), factsOf('unit', String(type))).strideLength;
    expect(stride(marauder, UnitType.Marauder)).toBeGreaterThan(stride(marine, UnitType.Marine) * 1.3);
  });

  it('a Marauder fires from the end of the launcher whose turn it is, and the next shot comes from the other one', () => {
    const model = marauder();
    const facts = factsOf('unit', String(UnitType.Marauder));
    const [{ part, at }] = model.meta.muzzles!;
    for (const seed of SEEDS) {
      const sides = [0, 1].map((shot) => {
        const state = stateAt('attack', facts.contactAt, facts);
        state.seed = seed;
        state.time = 20 + shot * facts.attackPeriod;
        const muzzle = place(model, state, part, at);
        const barrel = place(model, state, muzzle.x > 0 ? 'boreL' : 'boreR', [muzzle.x > 0 ? 0.49 : -0.49, at[1], at[2]]);
        expect(muzzle.distanceTo(barrel)).toBeLessThan(0.02);
        // Level: the grenade leaves along the barrel
        const back = place(model, state, muzzle.x > 0 ? 'boreL' : 'boreR', [muzzle.x > 0 ? 0.49 : -0.49, at[1], at[2] - 0.3]);
        expect(Math.abs(barrel.y - back.y)).toBeLessThan(0.06);
        return Math.sign(muzzle.x);
      });
      expect(sides[0]).toBe(-sides[1]);
    }
  });

  it.each([[UnitType.Marine, marine], [UnitType.Marauder, marauder], [UnitType.Ghost, ghost]] as const)('unit %i sinks within 100 ms of its death, whichever way it falls', (type, make) => {
    const model = make();
    const facts = factsOf('unit', String(type));
    for (const seed of [0.02, 0.08, 0.3, 0.5, 0.94]) {
      const hips = (t: number): number => {
        const state = stateAt('death', t, facts);
        state.seed = seed;
        return place(model, state, 'hips', model.parts[0].pivot).y;
      };
      expect(hips(0) - hips(0.1)).toBeGreaterThan(0.05);
    }
  });
});
