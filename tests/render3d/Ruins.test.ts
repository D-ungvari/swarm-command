import { describe, expect, it } from 'vitest';
import { BuildingType, Faction } from '../../src/constants';
import type { CombatEffects } from '../../src/render3d/fx/CombatEffects';
import { fallenHeight, Ruins, Stuff } from '../../src/render3d/fx/Ruins';
import { structureModel } from '../../src/render3d/entityModels';
import type { AnimState, Model } from '../../src/render3d/kit';
import type { InstanceLook, ModelField } from '../../src/render3d/ModelField';
import { ended } from '../../src/render3d/production';
import { restState } from '../../src/render3d/viewer/poses';

const model = (type: number): Model => structureModel(type)!;

describe('ruins', () => {
  function play(type: number, stuff: Stuff, seconds: number): { heights: number[]; blasts: number; falls: number } {
    const ruins = new Ruins();
    const seen = { heights: [] as number[], blasts: 0, falls: 0 };
    let base = 0;
    const field = { add: (_m: Model, s: AnimState, _x: number, y: number, _z: number, _yaw: number, look: InstanceLook) => { base = (look.fade ?? 0) >= 1 ? 0 : 1; seen.heights.push(base === 0 ? -9 : y - s.death); } } as unknown as ModelField;
    const effects = { ruinMark() {}, seamBreaks() { seen.blasts++; }, ruinFalls() { seen.falls++; }, smoulder() {} } as unknown as CombatEffects;
    ruins.add(model(type), 5, 0, 5, 0, 0, Faction.Terran, stuff, 1.5, 10, 0.4, 0, 1, false);
    for (let i = 0; i <= seconds * 60; i++) ruins.render(10 + i / 60, 1 / 60, field, effects, () => restState(0), () => ({ team: [1, 1, 1] }));
    return seen;
  }

  it('breaks at the seams, falls once, only ever sinks, and is gone within three seconds', () => {
    const { heights, blasts, falls } = play(BuildingType.Barracks, Stuff.Steel, 7);
    expect(blasts).toBeGreaterThanOrEqual(3);
    expect(falls).toBe(1);
    expect(heights.length).toBeLessThan(3 * 60);
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeLessThanOrEqual(heights[i - 1] + 1e-6);
  }, 60_000);

  it('knows how much of a model its own death pose leaves standing', () => {
    const pool = model(BuildingType.SpawningPool);
    expect(fallenHeight(pool, restState(0)).posed).toBe(true);
    expect(fallenHeight(pool, restState(0)).top).toBeLessThanOrEqual(pool.meta.height * 1.2);
  }, 60_000);
});

describe('a unit comes out', () => {
  it('when its time ran out, not when it was cancelled', () => {
    expect(ended(0.02, 0, 0.12)).toBe(true);
    expect(ended(0.02, 18, 0.12)).toBe(true);
    expect(ended(12, 0, 0.12)).toBe(false);
    expect(ended(0.08, 0.06, 0.12)).toBe(false);
    expect(ended(0, 0, 0.12)).toBe(false);
  });
});
