import { describe, expect, it } from 'vitest';
import { scaleFor } from '../../src/ui/scale';

describe('interface scale', () => {
  it('is 1 at 1080p and doubles at 4K', () => {
    expect(scaleFor(1920, 1080, 1)).toBe(1);
    expect(scaleFor(3840, 2160, 1)).toBe(2);
  });
  it('stays readable in small windows and gives way in narrow ones', () => {
    expect(scaleFor(1280, 640, 1)).toBeCloseTo(0.78);
    expect(scaleFor(826, 1080, 1.2)).toBeCloseTo(0.7);
  });
  it('follows the player setting', () => expect(scaleFor(1920, 1080, 1.2)).toBeCloseTo(1.2));
});
