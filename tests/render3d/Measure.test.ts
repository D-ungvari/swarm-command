import { BoxGeometry } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ModelBuilder, S } from '../../src/render3d/kit';
import { footAhead, footLift } from '../../src/render3d/kit/anim';
import { simplifierReady } from '../../src/render3d/kit/lod';
import { measureGait, measureReach } from '../../src/render3d/viewer/measure';
import { factsOf, momentsOf } from '../../src/render3d/viewer/poses';

const STRIDE = 0.8;

/** A body on two blocks for feet; `drag` 0 plants them, 1 carries them along. */
function walker(drag: number) {
  const b = new ModelBuilder();
  b.part('body', [0, 0.5, 0]);
  b.add('body', new BoxGeometry(0.4, 0.2, 0.4), S.steel, { at: [0, 0.5, 0] });
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'left' : 'right';
    b.part(name, [side * 0.2, 0.05, 0], 'body');
    b.add(name, new BoxGeometry(0.1, 0.1, 0.2), S.steel, { at: [side * 0.2, 0.05, 0] });
  }
  return b.build({ height: 0.6, radius: 0.4 }, (p, s) => {
    p.left.z = footAhead(s.stride, STRIDE, 0) * (1 - drag);
    p.left.y = footLift(s.stride, STRIDE, 0) * 0.1;
    p.right.z = footAhead(s.stride, STRIDE, 0.5) * (1 - drag);
    p.right.y = footLift(s.stride, STRIDE, 0.5) * 0.1;
    p.body.z = Math.abs(s.sinceAttack - s.contactAt) < 1e-6 ? 0.3 : 0;
  });
}

describe('viewer measurements', () => {
  const facts = factsOf('unit', '11');
  beforeAll(() => simplifierReady);

  it('finds planted feet and their stride', () => {
    const { feet, strideLength } = measureGait(walker(0), facts);
    expect(feet.map((f) => f.part).sort()).toEqual(['left', 'right']);
    expect(feet[0].slide).toBeLessThan(0.02);
    expect(strideLength).toBeCloseTo(STRIDE, 1);
  });

  it('notices feet that slide', () => {
    const { feet } = measureGait(walker(1), facts);
    // Dragged along for the 60 % of the cycle that they are down
    expect(feet[0].slide).toBeGreaterThan(0.5);
    expect(measureGait(walker(0.5), facts).feet[0].slide).toBeGreaterThan(0.2);
  });

  it('measures the reach when the blow lands', () => {
    expect(measureReach(walker(0), facts)?.atContact).toBeGreaterThan(0.45);
  });

  it('puts one frame of an attack strip exactly on contact', () => {
    const moments = momentsOf('attack', 10, facts, 1);
    expect(moments).toHaveLength(10);
    const contacts = moments.filter((m) => m.contact);
    expect(contacts).toHaveLength(1);
    expect(contacts[0].t).toBeCloseTo(facts.contactAt, 6);
    for (let i = 1; i < 10; i++) expect(moments[i].t).toBeGreaterThan(moments[i - 1].t);
  });
});
