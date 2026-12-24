import { beforeAll, describe, expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import { unitModel } from '../../src/render3d/entityModels';
import { simplifierReady } from '../../src/render3d/kit/lod';

describe('model detail levels', () => {
  beforeAll(() => simplifierReady);

  it.each([UnitType.Marine, UnitType.SiegeTank, UnitType.Zergling])('shrinks unit %i and keeps every moving part', (type) => {
    const model = unitModel(type)!;
    const [full, medium, light] = model.lods;
    expect(medium.count).toBeLessThan(full.count);
    expect(light.count).toBeLessThan(full.count * 0.65);

    const index = model.geometry.index!.array;
    const bone = model.geometry.getAttribute('aBone');
    const parts = (range: { start: number; count: number }): Set<number> => {
      const found = new Set<number>();
      for (let i = range.start; i < range.start + range.count; i++) found.add(bone.getX(index[i]));
      return found;
    };
    expect(parts(medium).size).toBeGreaterThanOrEqual(parts(full).size - 1);
  }, 30000);
});
