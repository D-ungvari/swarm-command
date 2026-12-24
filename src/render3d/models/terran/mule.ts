import { block, clamp01, cylinder, gem, lathe, lerp, ModelBuilder, S, sphere, stepCycle, tint, type Model } from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hide, hull, louvres, MECH, PALE, rod, turned } from './parts';

const ORE = tint(S.lightBlue, 0x3fa8f0, { glow: 0.75, rough: 0.12, metal: 0.1 });
const EYE = tint(S.lightWarm, 0xffb040, { glow: 2.4 });
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]] as const;

/** Unmanned four-legged excavator: open ore hopper on its back, toothed drum on a boom in front. */
export function mule(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.42, 0])
    .part('head', [0, 0.62, 0.3], 'body')
    .part('boom', [0, 0.5, 0.3], 'body')
    .part('stick', [0, 0.66, 0.66], 'boom')
    .part('drum', [0, 0.38, 0.82], 'stick')
    .part('spark', [0, 0.2, 0.92], 'stick')
    .part('ore', [0, 0.7, -0.14], 'body');
  for (const [n, sx, sz] of LEGS) {
    b.part(`hip${n}`, [0.26 * sx, 0.44, 0.2 * sz], 'body').part(`foot${n}`, [0.46 * sx, 0.36, 0.34 * sz], `hip${n}`);
  }

  // Chassis with a hopper
  b.add('body', hull([[-0.34, -0.06], [0.3, -0.06], [0.36, 0.02], [0.3, 0.1], [-0.36, 0.1]], 0.4, { bevel: 0.03, top: 1.05 }), S.armor, { at: [0, 0.42, 0] });
  b.add('body', block(0.3, 0.08, 0.5, { bevel: 0.02 }), DARK, { at: [0, 0.36, 0] });
  b.add('body', block(0.05, 0.22, 0.44, { bevel: 0.014, shear: [0.06, 0] }), S.armor, { at: [0.21, 0.63, -0.14] }, true);
  b.add('body', block(0.44, 0.22, 0.05, { bevel: 0.014 }), PALE, { at: [0, 0.63, -0.37], rot: [-0.18, 0, 0] });
  b.add('body', block(0.42, 0.17, 0.05, { bevel: 0.014 }), PALE, { at: [0, 0.6, 0.09] });
  b.add('body', block(0.52, 0.03, 0.05, { bevel: 0.008 }), S.hazard, { at: [0, 0.75, -0.39] });
  b.add('body', block(0.045, 0.03, 0.46, { bevel: 0.008 }), S.hazard, { at: [0.235, 0.75, -0.14] }, true);
  b.add('body', block(0.36, 0.02, 0.4, { bevel: 0 }), DARK, { at: [0, 0.54, -0.14] });
  b.add('body', louvres(0.24, 0.1, 4, 0.03), DARK, { at: [0, 0.46, -0.37], rot: [-HALF_PI, 0, 0] });
  b.add('body', cylinder(0.045, 0.045, 0.3, 12, 0.01), MECH, { at: [0.25, 0.46, -0.02], rot: [HALF_PI, 0, 0] }, true);
  b.add('body', bolts([[0.16, 0, 0.2], [0.16, 0, 0.27]], 0.013), MECH, { at: [0, 0.53, 0] }, true);
  b.add('body', rod([0.17, 0.72, 0.08], [0.17, 1.02, 0.04], 0.01, 6), DARK);
  b.add('body', sphere(0.018, 8), tint(S.lightWarm, 0xff5030, { glow: 2.5 }), { at: [0.17, 1.03, 0.04] });

  // Sensor head
  b.add('head', cylinder(0.05, 0.06, 0.08, 12, 0.01), DARK, { at: [0.12, 0.58, 0.24] });
  b.add('head', hull([[-0.07, -0.05], [0.08, -0.05], [0.1, 0.01], [0.06, 0.06], [-0.07, 0.05]], 0.15, { bevel: 0.015, top: 0.85 }), S.armor, { at: [0.12, 0.67, 0.26] });
  b.add('head', cylinder(0.032, 0.032, 0.02, 12, 0).rotateX(HALF_PI), EYE, { at: [0.12, 0.665, 0.355] });

  // Boom, stick and cutting drum
  b.add('boom', beam([0, 0.5, 0.28], [0, 0.68, 0.64], 0.11, 0.1, { bevel: 0.02 }), S.hazard);
  b.add('boom', cylinder(0.065, 0.065, 0.18, 12, 0.01).rotateZ(HALF_PI), DARK, { at: [0, 0.5, 0.3] });
  b.add('boom', rod([0.07, 0.44, 0.32], [0.05, 0.62, 0.56], 0.02, 8), MECH, {}, true);
  b.add('stick', cylinder(0.055, 0.055, 0.17, 12, 0.01).rotateZ(HALF_PI), DARK, { at: [0, 0.67, 0.65] });
  b.add('stick', beam([0.1, 0.66, 0.66], [0.16, 0.38, 0.82], 0.045, 0.07, { bevel: 0.012 }), S.armor, {}, true);
  b.add('stick', block(0.34, 0.05, 0.16, { bevel: 0.015 }), PALE, { at: [0, 0.54, 0.78], rot: [0.5, 0, 0] });
  b.add('drum', cylinder(0.12, 0.12, 0.27, 18, 0.015).rotateZ(HALF_PI), MECH, { at: [0, 0.38, 0.82] });
  b.add('drum', cylinder(0.05, 0.05, 0.35, 12, 0.01).rotateZ(HALF_PI), DARK, { at: [0, 0.38, 0.82] });
  const teeth = [];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + row * 0.35;
      teeth.push([block(0.035, 0.075, 0.03, { bevel: 0.006, taper: [0.5, 0.4] }), { at: [-0.1 + row * 0.066, 0.38 + Math.cos(a) * 0.14, 0.82 + Math.sin(a) * 0.14], rot: [a, 0, 0] }] as const);
    }
  }
  b.add('drum', fuse(teeth.map(([geometry, place]) => [geometry, { at: [place.at[0], place.at[1], place.at[2]], rot: [place.rot[0], 0, 0] }])), PALE);
  b.add('spark', gem(0.05, 1), tint(S.lightBlue, 0x9fe0ff, { glow: 4 }), { at: [0, 0.2, 0.92] });

  // Load in the hopper
  for (const [x, z, h, r, lean] of [[0, -0.14, 0.34, 0.09, 0.1], [0.11, -0.05, 0.24, 0.07, -0.4], [-0.1, -0.08, 0.26, 0.07, 0.45], [0.09, -0.26, 0.24, 0.065, -0.25], [-0.09, -0.25, 0.22, 0.065, 0.3]] as const) {
    b.add('ore', lathe([[0, -h * 0.5], [r * 0.8, -h * 0.34], [r, h * 0.2], [0, h * 0.5]], 6, true), ORE, { at: [x, 0.7, z], rot: [0.12, x * 9, lean] });
  }

  // Splayed legs with broad pads
  for (const [n, sx, sz] of LEGS) {
    b.add(`hip${n}`, sphere(0.075, 12), MECH, { at: [0.26 * sx, 0.44, 0.2 * sz] });
    b.add(`hip${n}`, beam([0.26 * sx, 0.46, 0.2 * sz], [0.46 * sx, 0.38, 0.34 * sz], 0.1, 0.11, { bevel: 0.022 }), S.armor);
    b.add(`foot${n}`, sphere(0.062, 10), DARK, { at: [0.46 * sx, 0.36, 0.34 * sz] });
    b.add(`foot${n}`, beam([0.46 * sx, 0.38, 0.34 * sz], [0.51 * sx, 0.06, 0.38 * sz], 0.08, 0.09, { bevel: 0.018 }), PALE);
    b.add(`foot${n}`, turned([[0, 0], [0.11, 0], [0.12, 0.02], [0.08, 0.06], [0, 0.07]], 14).rotateX(-HALF_PI), DARK, { at: [0.51 * sx, 0, 0.38 * sz] });
  }

  return b.build({ height: 0.95, radius: 0.55, muzzles: [{ part: 'drum', at: [0, 0.38, 0.95] }] }, (p, s) => {
    const phase = s.stride * 1.1 + s.seed;
    const busy = Math.max(s.work, s.combat);
    LEGS.forEach(([n, sx, sz]) => {
      const step = stepCycle(phase + (sx * sz > 0 ? 0 : 0.5), 0.5);
      p[`hip${n}`].ry = -step.swing * 0.3 * sx * s.move;
      p[`hip${n}`].rz = step.lift * 0.28 * sx * s.move;
      p[`foot${n}`].rz = -step.lift * 0.2 * sx * s.move;
    });
    p.body.y = Math.abs(Math.sin(phase * Math.PI * 2)) * 0.025 * s.move + Math.sin(s.time * 1.5 + s.seed * 7) * 0.006;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 5) * 0.5 * (1 - busy);
    p.boom.rx = lerp(-0.25, 0.12 + Math.sin(s.time * 2.6) * 0.1, busy);
    p.stick.rx = lerp(0.35, -0.15 + Math.sin(s.time * 2.6 + 1) * 0.12, busy);
    p.drum.rx = busy > 0.02 ? s.time * 11 : 0;
    p.body.rx = 0.05 * busy + Math.sin(s.time * 41) * 0.006 * busy;
    hide(p, 'ore', s.cargo > 0 ? 1 : 0);
    hide(p, 'spark', busy > 0.3 ? 0.6 + 0.6 * Math.abs(Math.sin(s.time * 47)) : 0);
    if (s.death > 0) {
      const t = clamp01(s.death * 2) ** 2;
      hide(p, 'spark', 0);
      p.body.y = -0.24 * t;
      p.body.rz = 0.2 * t;
      p.boom.rx = 0.5 * t;
      for (const [n, sx] of LEGS) p[`hip${n}`].rz = 0.5 * sx * t;
    }
  });
}
