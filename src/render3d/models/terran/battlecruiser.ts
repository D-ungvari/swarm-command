import { block, cylinder, horn, kick, lathe, ModelBuilder, plate, ring, S, sphere, type Model, type Vec3 } from '../../kit';
import { AFT, blink, burn, clutter, engine, fly, hull, louvres, merge, PALE, row, wing } from './airkit';

/** Deck gun positions: x, deck height, z. Mirrored to port. */
const TURRETS: ReadonlyArray<Vec3> = [[0.33, 0.235, 0.42], [0.62, 0.115, 0.08], [0.4, 0.235, -0.52]];

/**
 * Capital ship, about 3.4 tiles long: hammerhead prow around a spinal beam cannon, ribbed neck, three
 * stepped decks with a bridge tower, weapon decks on outriggers and four main engines.
 */
export function battlecruiser(): Model {
  const b = new ModelBuilder();
  b.part('body').part('core', [0, -0.02, 1.62], 'body').part('radar', [0, 0.82, -0.72], 'body');
  TURRETS.forEach(([x, y, z], i) => {
    b.part(`tL${i}`, [x, y, z], 'body').part(`tR${i}`, [-x, y, z], 'body');
    b.part(`gL${i}`, [x, y + 0.05, z], `tL${i}`).part(`gR${i}`, [-x, y + 0.05, z], `tR${i}`);
  });
  b.part('fireA', [0.21, 0.13, -1.5], 'body').part('fireB', [-0.21, 0.13, -1.5], 'body')
    .part('fireC', [0.55, -0.05, -1.42], 'body').part('fireD', [-0.55, -0.05, -1.42], 'body')
    .part('strobeA', [0, 0, 0], 'body').part('strobeB', [0, 0, 0], 'body');

  // ---- Main hull: dark keel, armour belt, two raised decks
  b.add('body', hull([
    { z: 1.15, w: 0.2, top: 0.1, bot: -0.16 },
    { z: 0.72, w: 0.25, top: 0.12, bot: -0.22 },
    { z: 0.45, w: 0.4, top: 0.12, bot: -0.28 },
    { z: -0.9, w: 0.5, top: 0.12, bot: -0.3 },
    { z: -1.42, w: 0.42, top: 0.16, bot: -0.2 },
  ], 0.02), S.gunmetal);
  b.add('body', hull([
    { z: 0.7, w: 0.24, top: 0.16, bot: 0.0, ct: [0.08, 0.06] },
    { z: 0.52, w: 0.44, top: 0.23, bot: -0.06, ct: [0.12, 0.1] },
    { z: -0.6, w: 0.54, top: 0.23, bot: -0.08, ct: [0.12, 0.11] },
    { z: -1.12, w: 0.52, top: 0.23, bot: -0.06, ct: [0.12, 0.11] },
    { z: -1.3, w: 0.4, top: 0.18, bot: -0.02, ct: [0.1, 0.08] },
  ], 0.02), S.armor);
  b.add('body', hull([
    { z: 0.34, w: 0.13, top: 0.27, bot: 0.18, ct: [0.04, 0.04] },
    { z: 0.2, w: 0.23, top: 0.36, bot: 0.18, ct: [0.06, 0.06] },
    { z: -1.0, w: 0.26, top: 0.38, bot: 0.18, ct: [0.07, 0.07] },
    { z: -1.18, w: 0.2, top: 0.3, bot: 0.18, ct: [0.06, 0.06] },
  ], 0.016), S.hull);
  b.add('body', hull([
    { z: 0.06, w: 0.1, top: 0.42, bot: 0.34, ct: [0.03, 0.03] },
    { z: -0.08, w: 0.17, top: 0.47, bot: 0.34, ct: [0.05, 0.05] },
    { z: -0.9, w: 0.19, top: 0.48, bot: 0.34, ct: [0.05, 0.05] },
  ], 0.014), S.armor);

  // ---- Bridge tower
  b.add('body', hull([
    { z: -0.34, w: 0.09, top: 0.56, bot: 0.44, ct: [0.03, 0.04] }, { z: -0.46, w: 0.13, top: 0.66, bot: 0.44, ct: [0.04, 0.05] }, { z: -0.84, w: 0.13, top: 0.66, bot: 0.44, ct: [0.04, 0.05] },
  ], 0.012), S.armorDark);
  b.add('body', hull([
    { z: -0.4, w: 0.13, top: 0.7, bot: 0.62, ct: [0.03, 0.03] }, { z: -0.5, w: 0.19, top: 0.75, bot: 0.61, ct: [0.05, 0.04] }, { z: -0.74, w: 0.17, top: 0.75, bot: 0.61, ct: [0.05, 0.04] },
  ], 0.01), S.armor);
  b.add('body', block(0.24, 0.03, 0.02, { bevel: 0.004 }), S.lightWarm, { at: [0, 0.665, -0.397] });
  b.add('body', block(0.012, 0.028, 0.16, { bevel: 0.003 }), S.lightWarm, { at: [0.183, 0.675, -0.61], rot: [0, 0.05, 0] }, true);
  b.add('body', cylinder(0.05, 0.07, 0.08, 12), S.gunmetal, { at: [0, 0.78, -0.72] });
  b.add('radar', plate([[-0.17, -0.03], [0.17, -0.03], [0.14, 0.04], [-0.14, 0.04]], 0.022, 0.006), S.hull, { at: [0, 0.87, -0.7], rot: [-0.25, 0, 0] });
  b.add('radar', block(0.03, 0.08, 0.05, { bevel: 0.008 }), S.steel, { at: [0, 0.84, -0.72] });
  for (const [x, z, h] of [[0.09, -0.82, 0.32], [0.13, -0.78, 0.2]] as const) {
    b.add('body', horn([[x, 0.7, z], [x, 0.7 + h * 0.5, z - 0.03], [x, 0.7 + h, z - 0.05]], 0.012, 0.003, 5, 3), S.steel, {}, true);
  }

  // ---- Deck fittings
  b.add('body', clutter(0.26, 0.5, 12, 0.05, 7), S.steel, { at: [0, 0.475, -0.6 + 0.02] });
  b.add('body', clutter(0.15, 0.24, 7, 0.045, 21), S.armorDark, { at: [0, 0.47, -0.2] });
  b.add('body', clutter(0.3, 0.4, 9, 0.04, 33), S.steel, { at: [0.0, 0.225, 0.47], scale: [0.9, 1, 0.55] });
  b.add('body', clutter(0.13, 0.62, 12, 0.05, 55), S.gunmetal, { at: [0.35, 0.225, -0.05] }, true);
  b.add('body', clutter(0.14, 0.32, 8, 0.045, 77), S.steel, { at: [0.36, 0.225, -0.92] }, true);
  b.add('body', block(0.3, 0.014, 0.2, { bevel: 0.004 }), S.frame, { at: [0, 0.378, -1.0], rot: [-0.06, 0, 0], scale: [1, 1, 0.8] });
  b.add('body', louvres(0.28, 0.16, 6, 0.024), S.steel, { at: [0, 0.388, -1.0] });
  // Row of missile hatches along the first deck
  const hatch = merge(Array.from({ length: 5 }, (_, i) => [block(0.075, 0.022, 0.085, { bevel: 0.008 }), { at: [0, 0, i * -0.115] as Vec3 }] as const));
  b.add('body', hatch, S.armorDark, { at: [0.19, 0.376, 0.08], rot: [0, 0.02, 0], scale: [0.7, 1, 1] }, true);
  b.add('body', merge(Array.from({ length: 5 }, (_, i) => [block(0.03, 0.006, 0.012, { bevel: 0.001 }), { at: [0, 0, i * -0.115] as Vec3 }] as const)), S.hazard, { at: [0.19, 0.39, 0.108], rot: [0, 0.02, 0] }, true);

  // Dark and pale paint breaks across the belt armour
  b.add('body', block(0.2, 0.012, 0.16, { bevel: 0.004 }), S.armorDark, { at: [0.34, 0.229, 0.2] }, true);
  b.add('body', block(0.13, 0.014, 0.05, { bevel: 0.004 }), PALE, { at: [0.36, 0.232, -0.3] }, true);
  b.add('body', block(0.13, 0.014, 0.05, { bevel: 0.004 }), PALE, { at: [0.36, 0.232, -0.73] }, true);
  b.add('body', block(0.02, 0.014, 0.3, { bevel: 0.003 }), S.lightBlue, { at: [0.15, 0.475, -0.36], scale: [0.6, 1, 1] }, true);
  b.add('body', row(0.022, 0.012, 0.022, 7, 0.2), S.lightWarm, { at: [0.435, 0.226, -0.3], rot: [0, 0.05, 0] }, true);

  // ---- Window rows and hangar light along the flanks
  b.add('body', row(0.01, 0.02, 0.032, 14, 0.062), S.lightWarm, { at: [0.245, 0.27, -0.42], rot: [0, 0.02, 0] }, true);
  b.add('body', row(0.01, 0.018, 0.03, 9, 0.07), S.lightWarm, { at: [0.505, -0.13, -0.6] }, true);
  b.add('body', row(0.01, 0.018, 0.03, 7, 0.07), S.lightWarm, { at: [0.485, -0.19, -0.65] }, true);
  b.add('body', block(0.05, 0.12, 0.34, { bevel: 0.014 }), S.steel, { at: [0.5, -0.05, -0.82] }, true);

  // ---- Neck: ribs and conduits running to the prow
  for (let i = 0; i < 4; i++) {
    b.add('body', hull([{ z: 0.05, w: 0.27, top: 0.17, bot: -0.2, ct: [0.08, 0.08] }, { z: 0.0, w: 0.27, top: 0.17, bot: -0.2, ct: [0.08, 0.08] }], 0.014), i % 2 ? S.armorDark : S.hull, { at: [0, -0.01, 0.76 + i * 0.1], scale: 1 - i * 0.03 });
  }
  b.add('body', horn([[0.1, 0.2, 0.55], [0.1, 0.2, 0.75], [0.12, 0.19, 1.0], [0.14, 0.2, 1.2]], 0.024, 0.024, 8, 6), S.brass, {}, true);
  b.add('body', horn([[0.26, 0.02, 0.6], [0.29, 0.03, 0.8], [0.25, 0.03, 1.12]], 0.026, 0.026, 8, 6), S.steel, {}, true);
  b.add('body', block(0.08, 0.05, 0.5, { bevel: 0.014 }), S.armor, { at: [0, 0.18, 0.9] });

  // ---- Hammerhead prow
  b.add('body', hull([
    { z: 1.06, w: 0.3, top: 0.16, bot: -0.18, ct: [0.1, 0.08] },
    { z: 1.2, w: 0.46, top: 0.22, bot: -0.24, ct: [0.12, 0.1] },
    { z: 1.52, w: 0.44, top: 0.2, bot: -0.23, ct: [0.12, 0.1] },
    { z: 1.64, w: 0.34, top: 0.13, bot: -0.17, ct: [0.1, 0.08] },
  ], 0.02), S.armor);
  // Hammer cheeks: thick slabs drooping past the head
  b.add('body', hull([
    { z: 1.06, w: 0.07, top: 0.12, bot: -0.14, ct: [0.03, 0.05] }, { z: 1.18, w: 0.12, top: 0.19, bot: -0.3, ct: [0.05, 0.07] }, { z: 1.6, w: 0.12, top: 0.16, bot: -0.32, ct: [0.05, 0.07] }, { z: 1.78, w: 0.08, top: 0.06, bot: -0.24, ct: [0.04, 0.05] },
  ], 0.018), S.armor, { at: [0.53, 0, 0], rot: [0, 0, 0.12] }, true);
  b.add('body', block(0.05, 0.16, 0.34, { bevel: 0.014 }), PALE, { at: [0.655, -0.01, 1.38], rot: [0, 0, 0.12] }, true);
  b.add('body', row(0.012, 0.05, 0.03, 4, 0.07), S.hazard, { at: [0.683, 0.0, 1.38], rot: [0, 0, 0.12] }, true);
  b.add('body', block(0.16, 0.03, 0.24, { bevel: 0.01 }), S.armorDark, { at: [0.52, 0.2, 1.36], rot: [0.05, 0, 0.12] }, true);
  b.add('body', louvres(0.12, 0.16, 5, 0.018), S.steel, { at: [0.518, 0.218, 1.36], rot: [0.05, 0, 0.12] }, true);
  b.add('body', block(0.42, 0.03, 0.2, { bevel: 0.01 }), S.armorDark, { at: [0, 0.215, 1.36], rot: [0.06, 0, 0] });
  b.add('body', clutter(0.38, 0.16, 8, 0.04, 91), S.steel, { at: [0, 0.225, 1.36], rot: [0.06, 0, 0] });
  // Beam cannon: stepped collar, dark throat, glowing core
  b.add('body', lathe([
    [0.12, -0.2], [0.13, 0.1], [0.2, 0.12], [0.215, 0.08], [0.215, -0.04], [0.25, -0.08], [0.25, -0.2],
  ].reverse().map(([r, y]) => [r, y] as const), 24, true), S.steel, { at: [0, -0.02, 1.66], rot: AFT });
  b.add('body', lathe([[0, 0], [0.125, 0], [0.125, 0.12]], 20, true), S.frame, { at: [0, -0.02, 1.56], rot: AFT });
  b.add('body', merge(Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [block(0.05, 0.05, 0.1, { bevel: 0.01 }), { at: [Math.sin(a) * 0.215, Math.cos(a) * 0.215, 0], rot: [0, 0, -a] }] as const;
  })), S.gunmetal, { at: [0, -0.02, 1.68] });
  b.add('body', ring(0.165, 0.012, 24, 6), S.lightBlue, { at: [0, -0.02, 1.782], rot: AFT });
  b.add('core', sphere(0.11, 14), S.thruster, { at: [0, -0.02, 1.62] });
  // Pale recognition band over the brow and cheeks
  b.add('body', hull([{ z: 1.25, w: 0.462, top: 0.225, bot: 0.0, ct: [0.12, 0.1] }, { z: 1.19, w: 0.462, top: 0.224, bot: 0.0, ct: [0.12, 0.1] }], 0.004), PALE);
  b.add('body', hull([{ z: 1.62, w: 0.123, top: 0.156, bot: -0.31, ct: [0.05, 0.07] }, { z: 1.55, w: 0.125, top: 0.167, bot: -0.32, ct: [0.05, 0.07] }], 0.004), PALE, { at: [0.53, 0, 0], rot: [0, 0, 0.12] }, true);
  // Tusks under the prow
  b.add('body', hull([{ z: 1.2, w: 0.04, top: -0.18, bot: -0.3 }, { z: 1.9, w: 0.02, top: -0.24, bot: -0.29 }], 0.01), S.armorDark, { at: [0.3, 0, 0] }, true);

  // ---- Outrigger weapon decks
  b.add('body', wing([
    { x: 0.36, y: 0.03, front: 0.5, back: -0.6, t: 0.2 }, { x: 0.72, y: 0.02, front: 0.3, back: -0.4, t: 0.17 },
  ], 0.016), S.armor, {}, true);
  b.add('body', hull([
    { z: 0.42, w: 0.03, top: 0.05, bot: -0.04 }, { z: 0.24, w: 0.07, top: 0.1, bot: -0.1 }, { z: -0.36, w: 0.07, top: 0.1, bot: -0.1 }, { z: -0.52, w: 0.035, top: 0.06, bot: -0.05 },
  ], 0.014), S.hull, { at: [0.74, 0.02, 0] }, true);
  b.add('body', row(0.01, 0.016, 0.05, 6, 0.085), S.lightBlue, { at: [0.814, 0.03, -0.06] }, true);
  b.add('body', block(0.11, 0.012, 0.09, { bevel: 0.004 }), S.hazard, { at: [0.6, 0.112, -0.2] }, true);

  // ---- Stern: engine blocks, fins, four bells
  b.add('body', hull([
    { z: -0.86, w: 0.12, top: 0.1, bot: -0.12 }, { z: -1.0, w: 0.19, top: 0.17, bot: -0.24 }, { z: -1.36, w: 0.18, top: 0.15, bot: -0.23 },
  ], 0.018), S.armor, { at: [0.56, -0.01, 0] }, true);
  b.add('body', block(0.12, 0.05, 0.26, { bevel: 0.016, taper: [0.8, 0.85] }), S.armorDark, { at: [0.56, 0.17, -1.17] }, true);
  b.add('body', hull([{ z: -1.1, w: 0.36, top: 0.3, bot: -0.02 }, { z: -1.42, w: 0.38, top: 0.31, bot: -0.05 }], 0.018), S.armorDark);
  b.add('body', row(0.62, 0.012, 0.035, 4, 0.065), S.gunmetal, { at: [0, 0.31, -1.27], rot: [0.03, 0, 0] });
  engine(b, 'body', 'fireA', [0.21, 0.13, -1.5], 0.16, 0.3, ['body', 'fireB']);
  engine(b, 'body', 'fireC', [0.56, -0.04, -1.45], 0.17, 0.32, ['body', 'fireD']);
  b.add('body', wing([
    { x: 0, y: 0, front: -0.96, back: -1.44, t: 0.06 }, { x: 0.26, y: 0, front: -1.24, back: -1.6, t: 0.035 }, { x: 0.32, y: 0, front: -1.36, back: -1.62, t: 0.02 },
  ], 0.01), S.armor, { at: [0.68, 0.08, 0], rot: [0, 0, 0.62] }, true);
  b.add('body', wing([
    { x: 0.2, y: 0, front: -1.17, back: -1.558, t: 0.052 }, { x: 0.235, y: 0, front: -1.21, back: -1.582, t: 0.048 },
  ], 0.004), S.hazard, { at: [0.68, 0.08, 0], rot: [0, 0, 0.62] }, true);
  // Belly keel and sensor boom
  b.add('body', hull([{ z: 0.3, w: 0.1, top: -0.2, bot: -0.34 }, { z: -0.7, w: 0.13, top: -0.2, bot: -0.4 }, { z: -1.0, w: 0.08, top: -0.2, bot: -0.32 }], 0.016), S.armorDark);
  b.add('body', row(0.05, 0.01, 0.1, 5, 0.18), S.lightBlue, { at: [0, -0.4, -0.35], rot: [-0.06, 0, 0] });

  // ---- Batteries
  TURRETS.forEach(([x, y, z], i) => {
    const m = `tR${i}`;
    b.add('body', cylinder(0.075, 0.09, 0.03, 14), S.gunmetal, { at: [x, y, z] }, true);
    b.add(`tL${i}`, block(0.115, 0.06, 0.13, { bevel: 0.018, taper: [0.75, 0.75], shear: [0, -0.012] }), S.hull, { at: [x, y + 0.045, z] }, m);
    b.add(`tL${i}`, block(0.05, 0.012, 0.05, { bevel: 0.004 }), S.lightBlue, { at: [x, y + 0.078, z - 0.02], scale: [0.6, 1, 0.5] }, m);
    b.add(`gL${i}`, merge([-0.026, 0.026].map((o) => [cylinder(0.012, 0.015, 0.17, 7), { at: [x + o, y + 0.048, z + 0.13], rot: AFT }] as const)), S.steel, {}, `gR${i}`);
    b.add(`gL${i}`, merge([-0.026, 0.026].map((o) => [cylinder(0.018, 0.018, 0.03, 7), { at: [x + o, y + 0.048, z + 0.215], rot: AFT }] as const)), S.gunmetal, {}, `gR${i}`);
  });

  // ---- Navigation lights
  b.add('strobeA', sphere(0.02, 6), S.lightRed, { at: [0.952, 0.27, -1.5] }, true);
  b.add('strobeA', sphere(0.018, 6), S.lightRed, { at: [0.11, 1.02, -0.87] });
  b.add('strobeB', sphere(0.02, 6), S.lightGreen, { at: [0.6, 0.2, 1.62] }, true);
  b.add('strobeB', sphere(0.018, 6), S.lightWarm, { at: [0, 0.225, 1.1] });

  const muzzles = TURRETS.flatMap(([x, y, z], i) => [
    { part: `gL${i}`, at: [x, y + 0.05, z + 0.24] as Vec3 }, { part: `gR${i}`, at: [-x, y + 0.05, z + 0.24] as Vec3 },
  ]);
  return b.build({
    height: 1.0, radius: 1.35, hover: 3,
    muzzles: [...muzzles, { part: 'core', at: [0, -0.02, 1.82] }],
    exhausts: [{ part: 'body', at: [0.21, 0.13, -1.68] }, { part: 'body', at: [-0.21, 0.13, -1.68] }, { part: 'body', at: [0.56, -0.04, -1.64] }, { part: 'body', at: [-0.56, -0.04, -1.64] }],
  }, (p, s) => {
    // Massive: slow, shallow attitude changes
    fly(p.body, s, 0.07, 0.03, 0.03);
    p.radar.ry = s.time * 0.8;
    const aim = Math.max(-2.2, Math.min(2.2, s.aim)) * s.combat;
    for (let i = 0; i < 3; i++) {
      const wander = Math.sin(s.time * 0.4 + i * 2.1 + s.seed * 6) * 0.35 * (1 - s.combat);
      const L = p[TL[i]];
      const R = p[TR[i]];
      L.ry = aim + wander;
      R.ry = aim - wander;
      // Ripple fire down the ship
      const back = kick(s.sinceAttack - i * 0.045 < 0 ? 9 : s.sinceAttack - i * 0.045, 0.14) * 0.05;
      p[GL[i]].z = -back;
      p[GR[i]].z = -back;
      p[GL[i]].rx = p[GR[i]].rx = 0.12 * s.combat;
    }
    // alt = beam cannon charging
    const throb = 0.75 + Math.sin(s.time * 2.2) * 0.08 + s.combat * 0.15 + s.alt * (0.45 + Math.sin(s.time * 30) * 0.08);
    p.core.sx = p.core.sy = p.core.sz = throb;
    p.core.z = s.alt * 0.1;
    burn(p.fireA, s, 0);
    burn(p.fireB, s, 1.7);
    burn(p.fireC, s, 3.1);
    burn(p.fireD, s, 4.6);
    blink(p.strobeA, s.time, 1.6, 0.14);
    blink(p.strobeB, s.time, 1.6, 0.14, 0.8);
  });
}
const TL = ['tL0', 'tL1', 'tL2'] as const;
const TR = ['tR0', 'tR1', 'tR2'] as const;
const GL = ['gL0', 'gL1', 'gL2'] as const;
const GR = ['gR0', 'gR1', 'gR2'] as const;
