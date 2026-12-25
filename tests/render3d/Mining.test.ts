import { describe, expect, it } from 'vitest';
import { UnitType } from '../../src/constants';
import { patchRim, patchYaw, type Reach, reachFor, TOOLS } from '../../src/render3d/fx/mining';

describe('miners at their patch', () => {
  it('stand so that the tool meets the rim of the crystals, from any side and distance', () => {
    const out: Reach = { x: 0, z: 0 };
    for (const type of [UnitType.SCV, UnitType.MULE, UnitType.Drone] as const) {
      const tool = TOOLS[type]!;
      for (let patch = 0; patch < 7; patch++) for (const away of [1.1, 1.3, 1.5]) for (let a = 0; a < 6.2; a += 0.7) {
        const ux = -Math.sin(a), uz = -Math.cos(a);
        const x = 20 - ux * away, z = 20 - uz * away;
        reachFor(tool, x, z, 20, 20, patchYaw(patch), out);
        // Tip of the tool, `ahead` before the miner and `side` to its left, along the way to the middle of the patch
        const tipX = x + out.x + ux * tool.ahead + uz * tool.side;
        const tipZ = z + out.z + uz * tool.ahead - ux * tool.side;
        const gap = Math.hypot(20 - tipX, 20 - tipZ) - patchRim(patchYaw(patch), ux, uz);
        // Too close already: it only gives way a little
        if (away - patchRim(patchYaw(patch), ux, uz) - tool.ahead > -0.35) expect(Math.abs(gap)).toBeLessThan(0.001);
        expect(Math.hypot(out.x, out.z)).toBeLessThan(1.1);
      }
    }
  });
});
