import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import { unitModel } from '../../src/render3d/entityModels';
import { Lod, simplifierReady } from '../../src/render3d/kit/lod';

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

  it.each([UnitType.Marine, UnitType.Marauder, UnitType.SiegeTank])('reduces the bevelled plates of unit %i without shrinking or misshading it', (type) => {
    const model = unitModel(type)!;
    const [full, medium, light] = model.lods;
    expect(medium.count).toBeLessThan(full.count * 0.7);
    expect(light.count).toBeLessThan(full.count * 0.45);

    const index = model.geometry.index!.array;
    const position = model.geometry.getAttribute('position');
    const normal = model.geometry.getAttribute('normal');
    const box = (range: { start: number; count: number }): number[] => {
      const ends = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = range.start; i < range.start + range.count; i++) for (let k = 0; k < 3; k++) {
        const at = position.getComponent(index[i], k);
        ends[k] = Math.min(ends[k], at);
        ends[k + 3] = Math.max(ends[k + 3], at);
      }
      return ends;
    };
    const whole = box(full);
    for (const lod of [Lod.Medium, Lod.Light]) {
      const range = model.lods[lod];
      box(range).forEach((end, k) => expect(Math.abs(end - whole[k])).toBeLessThan(lod === Lod.Medium ? 0.02 : 0.08));

      // The surface is lit about the way it faces
      let wrong = 0;
      let area = 0;
      for (let i = range.start; i < range.start + range.count; i += 3) {
        const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((v) => new Vector3().fromBufferAttribute(position, v));
        const facing = b.sub(a).cross(c.sub(a));
        const size = facing.length();
        area += size;
        facing.normalize();
        for (let k = 0; k < 3; k++) if (facing.dot(new Vector3().fromBufferAttribute(normal, index[i + k])) < 0.4) wrong += size / 3;
      }
      expect(wrong / area).toBeLessThan(0.05);
    }
  }, 30000);
});
