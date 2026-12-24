import { block, clamp01, cylinder, kick, ModelBuilder, S, type Model } from '../../kit';
import { blink, bolts, chip, hazard, radial, Rig, rod, slab, T } from '../structures/terran/parts';

/** Drop-in sentry gun: four folding feet, a ring mount and a twin-barrelled head. */
export function autoTurret(): Model {
  const b = new ModelBuilder();
  b.part('base').part('head', [0, 0.5, 0], 'base').part('barrels', [0, 0.72, 0.2], 'head').part('lamp', [0, 0.98, -0.12], 'head');
  const base = new Rig(b, 'base');
  base.add(slab(0.9, 0.16, 0.9, 0.26, 0.03), S.gunmetal, [0, 0.14, 0]);
  base.add(slab(0.7, 0.1, 0.7, 0.2, 0.02), S.armor, [0, 0.26, 0]);
  base.add(cylinder(0.26, 0.3, 0.16, 20), S.steel, [0, 0.38, 0]);
  bolts(base, [0, 0.315, 0], 0.56, 0.56, 0.025, T.pale);
  radial(4, Math.PI / 4, (a) => {
    const f = base.frame([0, 0, 0], a);
    f.add(block(0.2, 0.1, 0.5, { bevel: 0.025, taper: [0.7, 0.8] }), S.armorDark, [0, 0.17, 0.62], [0.24, 0, 0]);
    f.add(block(0.3, 0.06, 0.22, { bevel: 0.02 }), S.gunmetal, [0, 0.03, 0.86]);
    f.add(rod(0.03, 0.26, 8), T.pale, [0, 0.24, 0.55], [0.9, 0, 0]);
  });
  hazard(base, [0, 0.225, 0.4], 0.4, 0.06);
  const head = base.on('head');
  head.add(block(0.5, 0.34, 0.6, { bevel: 0.05, taper: [0.8, 0.75], shear: [0, -0.05] }), S.armor, [0, 0.68, -0.05]);
  head.add(block(0.14, 0.26, 0.42, { bevel: 0.03 }), S.gunmetal, [0.31, 0.66, -0.02], [0, 0, 0], true);
  head.add(chip(0.26, 0.05, 0.02), S.lightRed, [0, 0.76, 0.225]);
  head.add(block(0.24, 0.1, 0.24, { bevel: 0.025 }), S.steel, [0, 0.88, -0.12]);
  head.add(block(0.3, 0.22, 0.14, { bevel: 0.03 }), S.gunmetal, [0, 0.66, -0.4]);
  const barrels = base.on('barrels');
  for (const s of [1, -1]) {
    barrels.add(cylinder(0.05, 0.06, 0.62, 12), S.gunmetal, [0.13 * s, 0.62, 0.48], [Math.PI / 2, 0, 0]);
    barrels.add(cylinder(0.075, 0.075, 0.12, 12), T.pale, [0.13 * s, 0.62, 0.76], [Math.PI / 2, 0, 0]);
  }
  base.on('lamp').add(rod(0.035, 0.05, 8), T.windowBlue, [0, 0.96, -0.12]);
  return b.build({ height: 1, radius: 0.8, muzzles: [{ part: 'barrels', at: [0.13, 0.62, 0.84] }, { part: 'barrels', at: [-0.13, 0.62, 0.84] }] }, (p, s) => {
    p.head.ry = s.aim * s.combat + Math.sin(s.time * 0.7 + s.seed * 6) * 1.2 * (1 - s.combat);
    p.barrels.z = -kick(s.sinceAttack, 0.2) * 0.08;
    p.lamp.y = blink(s.time, 0.9, 0.5) ? 0 : -0.05;
    if (s.death > 0) { const t = clamp01(s.death * 2.4); p.head.rx = 0.5 * t; p.head.y = -0.12 * t; p.base.rz = 0.08 * t; }
  });
}
