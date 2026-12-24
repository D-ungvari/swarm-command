import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import type { AnimState, Model } from '../../src/render3d/kit';
import { simplifierReady } from '../../src/render3d/kit/lod';
import { transformPoint } from '../../src/render3d/kit/model';
import { ghost } from '../../src/render3d/models/terran/ghost';
import { marauder } from '../../src/render3d/models/terran/marauder';
import { marine } from '../../src/render3d/models/terran/marine';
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
