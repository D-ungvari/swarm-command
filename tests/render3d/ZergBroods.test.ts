import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import type { AnimState, Model } from '../../src/render3d/kit';
import { simplifierReady } from '../../src/render3d/kit/lod';
import { transformPoint } from '../../src/render3d/kit/model';
import { locust } from '../../src/render3d/models/zerg/broods';
import { infestor } from '../../src/render3d/models/zerg/infestor';
import { mutalisk } from '../../src/render3d/models/zerg/mutalisk';
import { measureGait } from '../../src/render3d/viewer/measure';
import { factsOf, stateAt } from '../../src/render3d/viewer/poses';

const SEEDS = [0.05, 0.4, 0.8];

function place(model: Model, state: AnimState, part: string, at: readonly [number, number, number]): Vector3 {
  const out = new Float32Array(model.partCount * 12);
  model.write(out, 0, state, 0, 0, 0, 0, 0, 0, 1);
  return transformPoint(out, model.partIndex.get(part)! * 12, [...at], new Vector3());
}

describe('Mutalisk, Infestor and Locust', () => {
  beforeAll(() => simplifierReady);

  it('the tail of a Mutalisk has whipped forward by the time the glaive leaves it', () => {
    const model = mutalisk();
    const facts = factsOf('unit', String(UnitType.Mutalisk));
    const [{ part, at }] = model.meta.muzzles!;
    const rest = place(model, stateAt('idle', 0, facts), part, at);
    for (const seed of SEEDS) {
      const state = stateAt('attack', 0, facts);
      state.seed = seed;
      const thrown = place(model, state, part, at);
      expect(thrown.z).toBeGreaterThan(0.25);
      expect(thrown.z).toBeGreaterThan(rest.z + 0.25);
    }
  });

  it('the claws of an Infestor stand still on the ground, at no more than four steps a second', () => {
    const facts = factsOf('unit', String(UnitType.Infestor));
    const { feet, strideLength } = measureGait(infestor(), facts);
    const claws = feet.filter((foot) => /^(leg|claw)/.test(foot.part));
    expect(claws).toHaveLength(8);
    for (const claw of claws) expect(claw.slide).toBeLessThan(0.04);
    expect(facts.speed / strideLength).toBeLessThan(4);
  });

  it('a dying Mutalisk drops from the first moment, and no wing swings up above it', () => {
    const model = mutalisk();
    const facts = factsOf('unit', String(UnitType.Mutalisk));
    const heights = (seconds: number, seed: number): number[] => {
      const state = stateAt('death', seconds, facts);
      state.seed = seed;
      return [place(model, state, 'body', [0, 0, 0]).y, ...['fingerL0', 'fingerR0'].map((part) => place(model, state, part, [1.24 * (part === 'fingerL0' ? 1 : -1), 0.12, -0.02]).y)];
    };
    for (const seed of SEEDS) {
      let last = heights(0.001, seed)[0];
      for (const ms of [50, 100, 150, 200, 300, 500]) {
        const [body, ...tips] = heights(ms / 1000, seed);
        expect(body).toBeLessThan(last - 0.02);
        expect(Math.max(...tips)).toBeLessThan(0.65);
        last = body;
      }
    }
  });

  it('the sac of an Infestor empties over 0.4 s after a spell, without a jump', () => {
    const model = infestor();
    const facts = factsOf('unit', String(UnitType.Infestor));
    const crown = (t: number): number => place(model, stateAt('attack', facts.contactAt + t, facts), 'sac', [0, 0.81, -0.4]).distanceTo(place(model, stateAt('attack', facts.contactAt + t, facts), 'sac', [0, 0.36, -0.36]));
    expect(crown(0.1)).toBeGreaterThan(crown(0.4) * 1.12);
    for (let t = -0.05; t < 0.5; t += 0.02) expect(Math.abs(crown(t + 0.02) - crown(t))).toBeLessThan(0.02);
  });

  it('nothing of a burrowed Infestor stands outside its mound', () => {
    const model = infestor();
    const facts = factsOf('unit', String(UnitType.Infestor));
    for (const seed of SEEDS) {
      for (let k = 0; k < 6; k++) {
        const state = stateAt('walk', k * 0.06, facts);
        state.seed = seed;
        state.alt = 1;
        // Tips of the ribs and of the tail hooks
        for (const z of [-0.25, -0.47, -0.67]) expect(place(model, state, 'rear', [0.3, 0.74, z]).y).toBeLessThan(0);
        expect(place(model, state, 'tail', [0, 0.57, -0.84]).y).toBeLessThan(0);
      }
    }
  });

  it('a burrowed Infestor keeps its glowing sac below the ground', () => {
    const state = stateAt('idle', 1, factsOf('unit', String(UnitType.Infestor)));
    state.alt = 1;
    expect(place(infestor(), state, 'sac', [0, 0.81, -0.4]).y).toBeLessThan(0.02);
  });

  it('a Locust carries its cell above everything else', () => {
    const state = stateAt('idle', 1, factsOf('unit', String(UnitType.Locust)));
    expect(place(locust(), state, 'egg', [0, 0.38, -0.1]).y).toBeGreaterThan(0.355);
  });
});
