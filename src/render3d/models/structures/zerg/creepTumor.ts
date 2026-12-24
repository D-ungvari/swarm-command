import { blendAll, ellipsoid, ModelBuilder, noise3, S, sculpt, TAU, type Model, type Vec3 } from '../../../kit';
import { addRoots, beat, collapse, glowPair, growBody, limbPaint, mix, muscle, polar, relief, sac, scale, shell, step, tusk, Z } from './shared';

/** Low blister that seeps creep: a pulsing sac held down by hooked ribs, with feeder roots all round. */
export function creepTumor(): Model {
  const b = new ModelBuilder();
  const glow = glowPair(0x4a1470, 0xc65cff, 0.9);
  b.part('root').part('sac', [0, 0.1, 0], 'root');
  const mound = blendAll(0.14, ellipsoid(0, 0.02, 0, 0.42, 0.14, 0.42), ellipsoid(0.12, 0.08, -0.1, 0.24, 0.14, 0.22), ellipsoid(-0.14, 0.06, 0.08, 0.2, 0.14, 0.22));
  b.addSculpt('root', sculpt(relief(mound, 0.1, (x, y, z) => (muscle(Math.atan2(x, z) + y * 2, 9) - 0.5) * 0.05), {
    min: [-0.5, -0.02, -0.5], max: [0.5, 0.32, 0.5], cell: 0.036,
    paint: (x, y, z) => mix(Z.gutDark, mix(S.flesh, S.fleshDark, step(0.1, 0, y)), step(0.1, 0.7, muscle(Math.atan2(x, z) + y * 2, 9) + noise3(x * 12, y * 12, z * 12) * 0.2)),
  }));
  b.addSculpt('sac', sac([0, 0.19, 0], 0.21, glow, 4, 0.85, 14));
  addRoots(b, 'root', 9, 0.32, 0.5, 0.045, 3, 0.1);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    const placed = { rot: [0, a, 0] as Vec3 };
    b.addSculpt('root', tusk([[0, 0.06, 0.4], [0, 0.26, 0.36], [0, 0.4, 0.2], [0, 0.4, 0.06]], [0.06, 0.05, 0.034, 0.003], { segments: 6, steps: 9, paint: limbPaint(0.25, 0.7) }), placed);
    b.addSculpt('root', shell([[0, 0.14, 0.42], [0, 0.31, 0.36], [0, 0.42, 0.22]], [0.05, 0.08, 0.01], { arch: 1.1, steps: 6, across: 5, keel: 0.02, rings: 2, team: 1 }), placed);
    const s = polar(a + 0.6, 0.36, 0.1);
    b.addSculpt('sac', sac(s, 0.07, glow, i + 9, 0.9, 8));
  }
  return b.build({ height: 0.45, radius: 0.5 }, (p, s) => {
    growBody(p.root, s);
    scale(p.sac, 1 + beat(s) * 0.1);
    collapse(p.root, s);
  });
}
