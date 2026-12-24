import { block, capsule, cylinder, horn, kick, lerp, ModelBuilder, plate, S, sphere, stepCycle, tint, type Model } from '../../kit';

/** Heavy powered armour: huge pauldrons, barrel chest, small helmet, rifle carried across the body. */
export function marine(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.42, 0])
    .part('torso', [0, 0.46, 0], 'hips')
    .part('head', [0, 0.78, 0.03], 'torso')
    .part('armL', [0.2, 0.7, 0], 'torso')
    .part('armR', [-0.2, 0.7, 0], 'torso')
    .part('gun', [-0.08, 0.56, 0.16], 'torso')
    .part('thighL', [0.1, 0.42, 0], 'hips')
    .part('shinL', [0.115, 0.24, 0.01], 'thighL')
    .part('thighR', [-0.1, 0.42, 0], 'hips')
    .part('shinR', [-0.115, 0.24, 0.01], 'thighR');

  // Pelvis
  b.add('hips', block(0.22, 0.12, 0.17, { bevel: 0.03 }), S.gunmetal, { at: [0, 0.42, 0] });
  b.add('hips', block(0.1, 0.12, 0.05, { bevel: 0.015, taper: [1.3, 1] }), S.armor, { at: [0, 0.4, 0.09] });

  // Chest: stacked, bevelled plates with a gorget and backpack
  b.add('torso', block(0.3, 0.2, 0.22, { bevel: 0.045, taper: [1.22, 1.15] }), S.armor, { at: [0, 0.62, 0] });
  b.add('torso', block(0.2, 0.12, 0.17, { bevel: 0.03 }), S.frame, { at: [0, 0.5, 0] });
  b.add('torso', block(0.15, 0.1, 0.06, { bevel: 0.02, taper: [1.1, 0.7] }), S.armorDark, { at: [0.075, 0.655, 0.115], rot: [-0.12, 0.18, 0] }, true);
  b.add('torso', block(0.09, 0.05, 0.03, { bevel: 0.01 }), S.steel, { at: [0, 0.57, 0.115] });
  b.add('torso', block(0.02, 0.02, 0.01, { bevel: 0.003 }), S.lightBlue, { at: [0, 0.575, 0.133] });
  b.add('torso', cylinder(0.1, 0.12, 0.05, 14), S.steel, { at: [0, 0.745, 0.01] });
  b.add('torso', block(0.22, 0.24, 0.12, { bevel: 0.03, taper: [0.85, 0.8] }), S.armorDark, { at: [0, 0.63, -0.15] });
  b.add('torso', cylinder(0.035, 0.035, 0.22, 10), S.steel, { at: [0.075, 0.64, -0.215] }, true);
  b.add('torso', cylinder(0.022, 0.026, 0.05, 8), S.gunmetal, { at: [0.075, 0.775, -0.215] }, true);
  b.add('torso', block(0.05, 0.02, 0.012, { bevel: 0.003 }), S.lightWarm, { at: [0, 0.72, -0.212] });

  // Helmet with a wide glowing visor
  b.add('head', sphere(0.085, 14), S.armor, { at: [0, 0.82, 0.02], scale: [0.95, 1, 1.08] });
  b.add('head', sphere(0.08, 16), S.gunmetal, { at: [0, 0.822, 0.034], scale: [0.98, 0.62, 1.02] });
  b.add('head', sphere(0.08, 16), S.visor, { at: [0, 0.824, 0.042], scale: [0.9, 0.42, 1.02] });
  b.add('head', block(0.09, 0.04, 0.05, { bevel: 0.012 }), S.gunmetal, { at: [0, 0.775, 0.085] });
  b.add('head', cylinder(0.022, 0.022, 0.03, 8), S.steel, { at: [0.085, 0.81, 0.01], rot: [0, 0, Math.PI / 2] }, true);

  // Arms: the pauldrons carry the silhouette
  for (const [side, name] of [[1, 'armL'], [-1, 'armR']] as const) {
    b.add(name, sphere(0.125, 16), S.armor, { at: [0.255 * side, 0.725, 0], scale: [0.95, 0.85, 1.1] });
    b.add(name, block(0.2, 0.05, 0.22, { bevel: 0.018, taper: [0.8, 0.85] }), S.armorDark, { at: [0.268 * side, 0.665, 0], rot: [0, 0, -0.25 * side] });
    b.add(name, block(0.03, 0.05, 0.14, { bevel: 0.01 }), S.hazard, { at: [0.362 * side, 0.725, 0], rot: [0, 0, -0.2 * side] });
    b.add(name, capsule(0.045, 0.06, 10), S.frame, { at: [0.25 * side, 0.6, 0.02] });
  }
  // Right forearm to the grip, left forearm to the foregrip
  b.add('armR', block(0.095, 0.1, 0.18, { bevel: 0.025 }), S.hull, { at: [-0.215, 0.53, 0.1], rot: [0.1, 0.5, 0] });
  b.add('armR', block(0.06, 0.06, 0.07, { bevel: 0.018 }), S.gunmetal, { at: [-0.15, 0.53, 0.2], rot: [0, 0.5, 0] });
  b.add('armL', block(0.095, 0.1, 0.2, { bevel: 0.025 }), S.hull, { at: [0.2, 0.54, 0.12], rot: [0.05, -0.55, 0] });
  b.add('armL', block(0.06, 0.06, 0.07, { bevel: 0.018 }), S.gunmetal, { at: [0.09, 0.535, 0.27], rot: [0, -0.7, 0] });

  // Rifle: long, chunky, readable from the RTS camera
  b.add('gun', block(0.07, 0.12, 0.34, { bevel: 0.018 }), S.gunmetal, { at: [-0.07, 0.56, 0.2] });
  b.add('gun', block(0.055, 0.05, 0.22, { bevel: 0.014 }), S.armorDark, { at: [-0.07, 0.625, 0.22] });
  b.add('gun', cylinder(0.024, 0.03, 0.24, 10), S.steel, { at: [-0.07, 0.575, 0.47], rot: [Math.PI / 2, 0, 0] });
  b.add('gun', cylinder(0.034, 0.034, 0.05, 10), S.gunmetal, { at: [-0.07, 0.575, 0.58], rot: [Math.PI / 2, 0, 0] });
  b.add('gun', block(0.05, 0.13, 0.07, { bevel: 0.012 }), S.steel, { at: [-0.07, 0.475, 0.23], rot: [0.2, 0, 0] });
  b.add('gun', block(0.075, 0.012, 0.03, { bevel: 0.003 }), S.lightBlue, { at: [-0.07, 0.6, 0.33] });
  b.add('gun', horn([[-0.04, 0.5, 0.1], [0.02, 0.42, 0.05], [0.06, 0.48, -0.08]], 0.014, 0.014), S.rubber);

  // Legs: armoured boots much wider than the thighs
  const greave = plate([[-0.075, -0.13], [0.075, -0.13], [0.06, 0.1], [0, 0.135], [-0.06, 0.1]], 0.1, 0.02);
  for (const [side, thigh, shin] of [[1, 'thighL', 'shinL'], [-1, 'thighR', 'shinR']] as const) {
    b.add(thigh, block(0.11, 0.19, 0.13, { bevel: 0.03, taper: [1.1, 1.1] }), S.hull, { at: [0.108 * side, 0.33, 0.01] });
    b.add(thigh, sphere(0.052, 10), S.gunmetal, { at: [0.112 * side, 0.235, 0.02] });
    b.add(shin, block(0.1, 0.16, 0.12, { bevel: 0.025, taper: [0.9, 0.9] }), S.gunmetal, { at: [0.115 * side, 0.15, 0] });
    b.add(shin, greave, S.armor, { at: [0.115 * side, 0.16, 0.06], rot: [-0.08, 0, 0] });
    b.add(shin, block(0.135, 0.065, 0.23, { bevel: 0.022, taper: [0.8, 0.8] }), S.armorDark, { at: [0.115 * side, 0.035, 0.035] });
    b.add(shin, block(0.05, 0.05, 0.03, { bevel: 0.01 }), tint(S.steel, 0x74808c), { at: [0.115 * side, 0.235, 0.085] });
  }

  return b.build({ height: 0.95, radius: 0.34, muzzles: [{ part: 'gun', at: [-0.07, 0.575, 0.62] }] }, (p, s) => {
    const phase = s.stride * 0.62 + s.seed;
    const recoil = kick(s.sinceAttack, 0.12);
    const breathe = Math.sin(s.time * 1.8) * (1 - s.move);
    for (const [side, thigh, shin] of [[0, 'thighL', 'shinL'], [0.5, 'thighR', 'shinR']] as const) {
      const c = stepCycle(phase + side);
      p[thigh].rx = -c.swing * 0.55 * s.move - c.lift * 0.35 * s.move - 0.06;
      p[shin].rx = (c.lift * 1.0 + 0.15) * s.move + 0.08;
      p[thigh].rz = (side === 0 ? 1 : -1) * 0.07 * (1 - s.move * 0.5);
    }
    p.hips.y = Math.abs(Math.sin(phase * Math.PI * 2)) * 0.028 * s.move - 0.012 - recoil * 0.01;
    p.hips.rz = Math.sin(phase * Math.PI * 2) * 0.05 * s.move;
    p.torso.ry = Math.max(-0.9, Math.min(0.9, s.aim)) * s.combat - Math.sin(phase * Math.PI * 2) * 0.1 * s.move;
    p.torso.rx = 0.12 * s.move + breathe * 0.012 - recoil * 0.07;
    p.head.rx = -0.1 * s.move + breathe * 0.02;
    p.head.ry = Math.sin(s.time * 0.55 + s.seed * 20) * 0.35 * (1 - s.combat) * (1 - s.move);
    // Low ready when relaxed, shouldered in combat
    const ready = s.combat;
    p.gun.rx = lerp(0.42, 0, ready);
    p.gun.y = lerp(-0.05, 0.015, ready);
    p.gun.z = -recoil * 0.05;
    p.armL.rx = lerp(0.3, 0, ready) - recoil * 0.05;
    p.armR.rx = lerp(0.25, 0, ready) - recoil * 0.05;
    if (s.death > 0) {
      const fall = Math.min(1, s.death * 2.2);
      p.hips.rx = -1.45 * fall * fall;
      p.hips.y = -0.32 * fall;
      p.thighL.rx = -0.5 * fall;
      p.shinR.rx = 0.9 * fall;
      p.armL.rz = 0.9 * fall;
      p.armR.rz = -0.7 * fall;
    }
  });
}
