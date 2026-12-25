import { describe, expect, it } from 'vitest';
import { BuildingType } from '../../src/constants';
import { structureModel } from '../../src/render3d/entityModels';
import { findWounds, WOUNDS, woundsAt } from '../../src/render3d/fx/Wounds';

const DOWN = Math.sin((56 * Math.PI) / 180);
const AHEAD = Math.cos((56 * Math.PI) / 180);

describe('wounds of Zerg structures', () => {
  it('open one after the other as health is lost, none before a third of it', () => {
    expect([0, 0.3, 0.34, 0.51, 0.68, 0.99].map(woundsAt)).toEqual([0, 0, 2, 3, 4, 4]);
  });

  it.each([BuildingType.Hatchery, BuildingType.SpawningPool, BuildingType.Spire, BuildingType.Extractor])('lie on the side that the camera sees, and run to the ground in front (structure %i)', (type) => {
    const model = structureModel(type)!;
    const at = findWounds(model);
    const each = at.length / WOUNDS;
    for (let w = 0; w < 2; w++) {
      const wound = [...at.subarray(w * each, (w + 1) * each)];
      expect(wound.every(Number.isFinite)).toBe(true);
      const [nx, ny, nz] = wound;
      expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 4);
      expect(ny * DOWN + nz * AHEAD).toBeGreaterThan(0.2);
      const run = Array.from({ length: (each - 3) / 3 }, (_, i) => wound.slice(3 + i * 3, 6 + i * 3));
      expect(run[0][1]).toBeGreaterThan(0.05);
      expect(run[0][1]).toBeLessThan(model.meta.height);
      // Down the picture all the way, to the foot
      const heights = run.map(([, y, z]) => y * AHEAD - z * DOWN);
      for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeLessThanOrEqual(heights[i - 1] + 1e-4);
      expect(run.at(-1)![1]).toBe(0);
    }
  }, 60000);
});
