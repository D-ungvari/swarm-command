import { block, cylinder, horn, lathe, lerp, ModelBuilder, plate, ring, S, sphere, type Model } from '../../kit';
import { AFT, blink, burn, CANOPY, engine, fly, hull, louvres, merge, PALE, row, wing } from './airkit';

/** Science and support craft: rounded core under a slow-turning sensor dish, two tool arms reaching forward. */
export function raven(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('mast', [0, 0.27, -0.16], 'body')
    .part('dish', [0, 0.27, -0.12], 'mast')
    .part('eye', [0, 0.02, 0.4], 'body')
    .part('armL', [0.27, -0.04, 0.16], 'body')
    .part('armR', [-0.27, -0.04, 0.16], 'body')
    .part('foreL', [0.4, -0.06, 0.36], 'armL')
    .part('foreR', [-0.4, -0.06, 0.36], 'armR')
    .part('clawL', [0.34, -0.07, 0.62], 'foreL')
    .part('clawR', [-0.34, -0.07, 0.62], 'foreR')
    .part('podL', [0.4, 0.02, -0.34], 'body')
    .part('podR', [-0.4, 0.02, -0.34], 'body')
    .part('fireL', [0.4, 0.02, -0.52], 'podL')
    .part('fireR', [-0.4, 0.02, -0.52], 'podR')
    .part('bay', [0, -0.16, -0.05], 'body')
    .part('strobe', [0, 0, 0], 'body');

  // Core: faceted turtle-back shell over a dark machinery deck
  b.add('body', hull([
    { z: 0.4, w: 0.12, top: 0.04, bot: -0.08 }, { z: 0.24, w: 0.24, top: 0.05, bot: -0.13 }, { z: -0.26, w: 0.27, top: 0.05, bot: -0.14 }, { z: -0.48, w: 0.18, top: 0.05, bot: -0.08 },
  ], 0.014), S.gunmetal);
  b.add('body', hull([
    { z: 0.42, w: 0.11, top: 0.08, bot: 0.0, ct: [0.06, 0.05] },
    { z: 0.26, w: 0.23, top: 0.15, bot: -0.02, ct: [0.12, 0.09] },
    { z: 0.0, w: 0.29, top: 0.18, bot: -0.03, ct: [0.14, 0.11] },
    { z: -0.28, w: 0.27, top: 0.17, bot: -0.03, ct: [0.13, 0.1] },
    { z: -0.48, w: 0.17, top: 0.11, bot: 0.0, ct: [0.08, 0.06] },
  ], 0.018), S.armor);
  b.add('body', block(0.09, 0.03, 0.2, { bevel: 0.009 }), PALE, { at: [0.17, 0.158, 0.05], rot: [0, 0, -0.5] }, true);
  b.add('body', louvres(0.1, 0.13, 5, 0.014), S.steel, { at: [0.17, 0.152, -0.24], rot: [-0.06, 0, -0.5] }, true);
  b.add('body', block(0.04, 0.012, 0.012, { bevel: 0.003 }), S.lightGreen, { at: [0.17, 0.175, 0.1], rot: [0, 0, -0.5] }, true);

  // Sensor eye in a collar, replacing a cockpit
  b.add('body', lathe([[0.085, -0.05], [0.115, -0.04], [0.12, 0.02], [0.1, 0.05], [0.08, 0.05]], 20, true), S.steel, { at: [0, 0.02, 0.4], rot: AFT });
  b.add('eye', sphere(0.083, 16), CANOPY, { at: [0, 0.02, 0.42] });
  b.add('eye', ring(0.045, 0.01, 16, 6), S.steel, { at: [0, 0.02, 0.488], rot: AFT });
  b.add('eye', sphere(0.03, 10), S.lightBlue, { at: [0, 0.02, 0.485] });
  b.add('body', block(0.2, 0.025, 0.1, { bevel: 0.008, taper: [0.8, 1] }), S.armorDark, { at: [0, 0.125, 0.42], rot: [0.25, 0, 0] });

  // Dish: shallow bowl, spars, feed horn; tilts so the camera sees into it
  b.add('body', lathe([[0.12, -0.05], [0.1, 0.0], [0.06, 0.03], [0.05, 0.08], [0, 0.08]], 16, true), S.gunmetal, { at: [0, 0.2, -0.12] });
  b.add('dish', lathe([[0.03, 0.0], [0.18, 0.022], [0.29, 0.075], [0.325, 0.12], [0.335, 0.125], [0.335, 0.105], [0.3, 0.05], [0.19, -0.005], [0.03, -0.03]], 26, true), S.hull, { at: [0, 0.29, -0.12] });
  b.add('dish', ring(0.33, 0.013, 28, 6), S.armor, { at: [0, 0.412, -0.12] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add('dish', block(0.018, 0.012, 0.2, { bevel: 0.003 }), i % 3 === 0 ? S.hazard : S.steel, { at: [Math.sin(a) * 0.19, 0.327, -0.12 + Math.cos(a) * 0.19], rot: [-0.2, a, 0] });
  }
  b.add('dish', cylinder(0.055, 0.075, 0.05, 14), S.gunmetal, { at: [0, 0.31, -0.12] });
  b.add('dish', horn([[0, 0.32, -0.12], [0, 0.42, -0.12], [0, 0.47, -0.12]], 0.02, 0.012, 7, 3), S.steel);
  b.add('dish', sphere(0.03, 10), S.lightBlue, { at: [0, 0.485, -0.12] });
  b.add('dish', horn([[0.28, 0.36, -0.12], [0.14, 0.45, -0.12], [0, 0.47, -0.12]], 0.008, 0.007, 5, 4), S.steel);
  b.add('dish', horn([[-0.14, 0.36, -0.36], [-0.07, 0.45, -0.24], [0, 0.47, -0.12]], 0.008, 0.007, 5, 4), S.steel);
  b.add('dish', horn([[-0.14, 0.36, 0.12], [-0.07, 0.45, 0.0], [0, 0.47, -0.12]], 0.008, 0.007, 5, 4), S.steel);

  // Tool arms: shoulder ball, upper arm, forearm with instruments, three-finger grip
  b.add('armL', sphere(0.06, 12), S.steel, { at: [0.27, -0.04, 0.16] }, 'armR');
  b.add('armL', block(0.07, 0.07, 0.24, { bevel: 0.016, taper: [0.85, 0.9] }), S.armor, { at: [0.335, -0.045, 0.26], rot: [0, 0.57, 0] }, 'armR');
  b.add('foreL', cylinder(0.05, 0.05, 0.085, 12), S.gunmetal, { at: [0.4, -0.055, 0.36] }, 'foreR');
  b.add('foreL', block(0.06, 0.06, 0.24, { bevel: 0.014 }), S.hull, { at: [0.37, -0.065, 0.49], rot: [0, -0.23, 0] }, 'foreR');
  b.add('foreL', cylinder(0.018, 0.018, 0.2, 8), S.brass, { at: [0.41, -0.05, 0.47], rot: [Math.PI / 2, -0.23, 0] }, 'foreR');
  b.add('foreL', block(0.035, 0.012, 0.06, { bevel: 0.003 }), S.hazard, { at: [0.37, -0.033, 0.52], rot: [0, -0.23, 0] }, 'foreR');
  b.add('clawL', cylinder(0.035, 0.035, 0.04, 10), S.gunmetal, { at: [0.342, -0.067, 0.625], rot: AFT }, 'clawR');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const c = Math.cos(a);
    const d = Math.sin(a);
    b.add('clawL', horn([[0.342 + d * 0.025, -0.067 + c * 0.025, 0.64], [0.342 + d * 0.055, -0.067 + c * 0.055, 0.69], [0.342 + d * 0.02, -0.067 + c * 0.02, 0.75]], 0.012, 0.004, 5, 5), S.steel, {}, 'clawR');
  }
  b.add('clawL', sphere(0.014, 6), S.lightWarm, { at: [0.342, -0.067, 0.655] }, 'clawR');

  // Outrigger engines
  b.add('body', wing([{ x: 0.2, y: 0.03, front: -0.1, back: -0.42, t: 0.08 }, { x: 0.38, y: 0.03, front: -0.2, back: -0.4, t: 0.06 }]), S.armorDark, {}, true);
  b.add('podL', hull([
    { z: -0.08, w: 0.035, top: 0.06, bot: -0.02 }, { z: -0.18, w: 0.075, top: 0.1, bot: -0.055 }, { z: -0.42, w: 0.075, top: 0.095, bot: -0.055 },
  ], 0.012), S.armor, { at: [0.42, 0, 0] }, 'podR');
  engine(b, 'podL', 'fireL', [0.42, 0.02, -0.46], 0.07, 0.14, ['podR', 'fireR']);
  b.add('podL', wing([{ x: 0, y: 0, front: -0.24, back: -0.42, t: 0.03 }, { x: 0.2, y: 0, front: -0.4, back: -0.52, t: 0.012 }]), S.armor, { at: [0.46, 0.06, 0], rot: [0, 0, 0.75] }, 'podR');
  b.add('podL', block(0.04, 0.012, 0.12, { bevel: 0.004 }), S.gunmetal, { at: [0.42, 0.102, -0.3] }, 'podR');

  // Belly fabricator bay with drone clamps
  b.add('bay', cylinder(0.14, 0.11, 0.07, 18), S.steel, { at: [0, -0.17, -0.05] });
  b.add('bay', ring(0.1, 0.012, 20, 6), S.lightGreen, { at: [0, -0.205, -0.05] });
  b.add('body', plate([[-0.03, -0.05], [0.03, -0.05], [0.045, 0.05], [-0.045, 0.05]], 0.16, 0.008), S.hull, { at: [0.2, -0.15, -0.05] }, true);
  // Tail sensors
  b.add('body', merge([-0.05, 0, 0.05].map((x) => [cylinder(0.008, 0.012, 0.2, 6, 0), { at: [x, 0, -0.02 * Math.abs(x) * 20], rot: AFT }] as const)), S.steel, { at: [0, 0.03, -0.56] });
  b.add('body', block(0.16, 0.05, 0.08, { bevel: 0.014 }), S.gunmetal, { at: [0, 0.03, -0.48] });
  b.add('body', row(0.006, 0.018, 0.025, 4, 0.045), S.lightWarm, { at: [0.268, -0.07, -0.1] }, true);
  b.add('strobe', sphere(0.013, 6), S.lightRed, { at: [0.605, 0.2, -0.46] }, true);

  return b.build({
    height: 0.55, radius: 0.6, hover: 2.7, muzzles: [{ part: 'eye', at: [0, 0.02, 0.52] }, { part: 'bay', at: [0, -0.22, -0.05] }],
    exhausts: [{ part: 'podL', at: [0.42, 0.02, -0.55] }, { part: 'podR', at: [-0.42, 0.02, -0.55] }],
  }, (p, s) => {
    fly(p.body, s, 0.15, 0.12, 0.04);
    const t = s.time + s.seed * 9;
    p.mast.rx = -0.22 + Math.sin(t * 0.5) * 0.06;
    p.mast.z = -0.06;
    p.dish.ry = t * 0.9;
    p.dish.sx = p.dish.sy = p.dish.sz = 0.8;
    p.eye.ry = s.combat > 0.01 ? Math.max(-0.6, Math.min(0.6, s.aim)) * s.combat : Math.sin(t * 0.7) * 0.4;
    p.eye.rx = Math.sin(t * 0.43) * 0.15 + 0.12;
    // Arms work the air slowly, tuck in flight, reach out when casting
    const reach = s.combat;
    const tuck = s.move * (1 - reach);
    const w = Math.sin(t * 1.1) * 0.12 * (1 - tuck);
    const v = Math.sin(t * 0.83 + 2) * 0.12 * (1 - tuck);
    p.armL.ry = w - reach * 0.25 - tuck * 0.25;
    p.armR.ry = -v + reach * 0.25 + tuck * 0.25;
    p.armL.rx = lerp(0.1 + v, 0.45, tuck) - reach * 0.15;
    p.armR.rx = lerp(0.1 + w, 0.45, tuck) - reach * 0.15;
    p.foreL.ry = v - reach * 0.1 - tuck * 0.35;
    p.foreR.ry = -w + reach * 0.1 + tuck * 0.35;
    p.foreL.rx = p.foreR.rx = 0.12 - reach * 0.2 + tuck * 0.5;
    p.clawL.rz = t * (0.4 + reach * 6);
    p.clawR.rz = -t * (0.4 + reach * 6);
    p.podL.rx = -0.35 * (1 - s.move) + s.turn * 0.12;
    p.podR.rx = -0.35 * (1 - s.move) - s.turn * 0.12;
    p.bay.ry = t * 0.5;
    burn(p.fireL, s, 0);
    burn(p.fireR, s, 3);
    blink(p.strobe, s.time, 1.5, 0.16);
  });
}
