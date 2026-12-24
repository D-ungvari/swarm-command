import { block, clamp01, cylinder, horn, kick, lerp, ModelBuilder, S, sphere, stepCycle, tint, type Model, type Vec3 } from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hub, hull, louvres, MECH, PALE, rod, stage, turned, tyre } from './parts';

const PILOT = tint(S.bile, 0xff8a30, { glow: 2.2 });
const FRONT_R = 0.17;
const REAR_R = 0.205;

/**
 * Raider buggy that stands up into a flamer mech. The body tips nose-down: the front suspension becomes the
 * legs, the rear wheels the shoulders, the hood slides back as a breastplate and the twin guns drop to arms.
 */
export function hellion(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.24, 0])
    .part('nose', [0, 0.26, 0.12], 'body')
    .part('turret', [0, 0.43, -0.14])
    .part('gunL', [0.075, 0.5, -0.1], 'turret')
    .part('gunR', [-0.075, 0.5, -0.1], 'turret');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`front${n}`, [0.15 * side, 0.22, 0.12], 'body')
      .part(`wheelF${n}`, [0.36 * side, FRONT_R, 0.4], `front${n}`)
      .part(`rear${n}`, [0.17 * side, 0.24, -0.3], 'body')
      .part(`wheelR${n}`, [0.37 * side, REAR_R, -0.36], `rear${n}`);
  }

  // Tub, open cockpit, roll cage
  b.add('body', hull([[-0.46, 0.17], [-0.4, 0.12], [0.22, 0.12], [0.3, 0.17], [0.28, 0.25], [0.1, 0.3], [-0.46, 0.33]], 0.32, { bevel: 0.022, top: 0.9 }), S.armor, { at: [0, 0, 0] });
  b.add('body', block(0.24, 0.06, 0.62, { bevel: 0.016 }), DARK, { at: [0, 0.115, -0.08] });
  b.add('body', fuse([-0.28, -0.12, 0.04].map((z) => [block(0.3, 0.03, 0.05, { bevel: 0.008 }), { at: [0, 0.1, z] }])), MECH);
  // Skid plate: the mech's back, so it gets real armour
  b.add('body', hull([[-0.42, 0.075], [-0.34, 0.055], [-0.1, 0.055], [-0.06, 0.09], [-0.42, 0.11]], 0.2, { bevel: 0.012 }), S.armor);
  b.add('body', block(0.05, 0.02, 0.2, { bevel: 0.006 }), PALE, { at: [0, 0.052, -0.22] });
  b.add('body', hull([[-0.1, 0], [0.1, -0.02], [0.09, 0.07], [-0.1, 0.11]], 0.045, { bevel: 0.012 }), S.armorDark, { at: [0.14, 0.27, 0.0] }, true);
  b.add('body', block(0.2, 0.05, 0.2, { bevel: 0.01 }), S.frame, { at: [0, 0.3, 0.0] });
  // Driver
  b.add('body', block(0.13, 0.1, 0.08, { bevel: 0.025 }), S.armorDark, { at: [0, 0.35, -0.01] });
  b.add('body', sphere(0.05, 12), PALE, { at: [0, 0.425, 0.0] });
  b.add('body', sphere(0.044, 12), S.visor, { at: [0, 0.427, 0.014], scale: [0.92, 0.5, 1] });
  b.add('body', hull([[0, 0], [0.012, 0], [-0.045, 0.085], [-0.06, 0.085]], 0.22, { bevel: 0.004, top: 0.75 }), tint(S.glass, 0x1d5f86, { glow: 0.12 }), { at: [0, 0.315, 0.145] });

  // Rear: engine, twin tanks, exhausts
  b.add('body', block(0.24, 0.13, 0.15, { bevel: 0.025 }), MECH, { at: [0, 0.27, -0.45] });
  b.add('body', louvres(0.17, 0.1, 4, 0.03), DARK, { at: [0, 0.34, -0.45] });
  b.add('body', turned([[0, 0], [0.045, 0.01], [0.062, 0.04], [0.062, 0.2], [0.045, 0.23], [0, 0.24]], 14), S.hazard, { at: [0.1, 0.4, -0.52] }, true);
  b.add('body', turned([[0.063, 0], [0.068, 0.004], [0.068, 0.02], [0.063, 0.024]], 14), DARK, { at: [0.1, 0.4, -0.46] }, true);
  b.add('body', turned([[0.063, 0], [0.068, 0.004], [0.068, 0.02], [0.063, 0.024]], 14), DARK, { at: [0.1, 0.4, -0.36] }, true);
  b.add('body', horn([[0.09, 0.22, -0.48], [0.13, 0.2, -0.56], [0.13, 0.25, -0.62]], 0.024, 0.028, 8), S.steel, {}, true);
  b.add('body', block(0.07, 0.022, 0.012, { bevel: 0.003 }), S.lightRed, { at: [0, 0.27, -0.528] });

  // Hood: long wedge with team flash, intake and lamps. Slides up the chest in mech form
  b.add('nose', hull([[0.1, 0.19], [0.5, 0.13], [0.62, 0.15], [0.61, 0.2], [0.4, 0.29], [0.1, 0.345]], 0.34, { bevel: 0.02, front: 0.62, top: 0.86 }), S.armor);
  b.add('nose', hull([[0.14, 0.33], [0.4, 0.275], [0.56, 0.205], [0.56, 0.225], [0.4, 0.3], [0.14, 0.355]], 0.09, { bevel: 0.006, front: 0.7 }), PALE);
  b.add('nose', louvres(0.07, 0.1, 3, 0.025), DARK, { at: [0.095, 0.322, 0.24], rot: [0.2, 0, 0] }, true);
  b.add('nose', block(0.05, 0.03, 0.03, { bevel: 0.008 }), S.lightWarm, { at: [0.075, 0.2, 0.575], rot: [0.35, 0.3, 0] }, true);
  b.add('nose', horn([[0.13, 0.14, 0.44], [0.11, 0.15, 0.62], [0, 0.16, 0.66], [-0.11, 0.15, 0.62], [-0.13, 0.14, 0.44]], 0.016, 0.016, 7, 14), MECH);
  b.add('nose', bolts([[0.12, 0.345, 0.14], [0.115, 0.3, 0.36]], 0.01), DARK, {}, true);

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    // Front: long leading arm, armoured knuckle, and a bumper shoe that turns into the foot
    const f = `front${n}`;
    b.add(f, sphere(0.055, 10), DARK, { at: [0.16 * side, 0.22, 0.12] });
    b.add(f, beam([0.17 * side, 0.22, 0.12], [0.23 * side, 0.18, 0.4], 0.075, 0.06, { bevel: 0.016 }), MECH);
    b.add(f, rod([0.12 * side, 0.27, 0.18], [0.22 * side, 0.2, 0.37], 0.022), S.hazard);
    b.add(f, cylinder(0.045, 0.045, 0.12, 12, 0.008).rotateZ(HALF_PI), DARK, { at: [0.27 * side, FRONT_R, 0.4] });
    b.add(f, hull([[-0.13, 0.19], [0.05, 0.215], [0.17, 0.14], [0.21, 0.02], [0.225, 0.03], [0.19, 0.17], [0.06, 0.245], [-0.13, 0.215]], 0.18, { bevel: 0.008 }), S.armor, { at: [0.365 * side, FRONT_R, 0.4] });
    b.add(f, block(0.2, 0.17, 0.045, { bevel: 0.014, taper: [0.8, 1] }), DARK, { at: [0.355 * side, 0.17, 0.605] });
    b.add(f, block(0.15, 0.04, 0.055, { bevel: 0.01 }), S.hazard, { at: [0.355 * side, 0.235, 0.605] });
    b.add(f, beam([0.25 * side, 0.18, 0.4], [0.27 * side, 0.17, 0.6], 0.04, 0.05, { bevel: 0.01 }), MECH);
    b.add(`wheelF${n}`, tyre(FRONT_R, 0.13, 7), S.rubber, { at: [0.37 * side, FRONT_R, 0.4] });
    b.add(`wheelF${n}`, hub(FRONT_R * 0.62, 0.12), PALE, { at: [0.372 * side, FRONT_R, 0.4], rot: [0, side > 0 ? 0 : Math.PI, 0] });

    // Rear: swing arm, high fender, and a flank strut that becomes the upper arm
    const r = `rear${n}`;
    b.add(r, beam([0.15 * side, 0.24, -0.26], [0.28 * side, REAR_R, -0.36], 0.09, 0.08, { bevel: 0.018 }), MECH);
    b.add(r, hull([[-0.22, 0.12], [-0.12, 0.235], [0.06, 0.25], [0.2, 0.14], [0.21, 0.17], [0.07, 0.285], [-0.13, 0.27], [-0.24, 0.14]], 0.2, { bevel: 0.009 }), S.armor, { at: [0.375 * side, REAR_R, -0.36] });
    b.add(r, block(0.07, 0.016, 0.17, { bevel: 0.005 }), PALE, { at: [0.375 * side, 0.483, -0.385], rot: [-0.06, 0, 0] });
    b.add('body', beam([0.27 * side, 0.29, -0.28], [0.32 * side, 0.3, -0.01], 0.07, 0.07, { bevel: 0.018 }), S.hull);
    b.add('body', sphere(0.05, 10), DARK, { at: [0.32 * side, 0.3, 0.0] });
    b.add(`wheelR${n}`, tyre(REAR_R, 0.17, 8), S.rubber, { at: [0.385 * side, REAR_R, -0.36] });
    b.add(`wheelR${n}`, hub(REAR_R * 0.62, 0.155), PALE, { at: [0.39 * side, REAR_R, -0.36], rot: [0, side > 0 ? 0 : Math.PI, 0] });
  }

  // Turret: ring, armoured mount with a lit slit (the mech's face), two flamers
  b.add('turret', cylinder(0.09, 0.11, 0.05, 14, 0.01), DARK, { at: [0, 0.435, -0.14] });
  b.add('turret', hull([[-0.13, 0], [0.08, 0], [0.12, 0.045], [0.08, 0.1], [-0.06, 0.125], [-0.15, 0.09]], 0.15, { bevel: 0.016, top: 0.8 }), S.armor, { at: [0, 0.455, -0.14] });
  b.add('turret', block(0.1, 0.022, 0.03, { bevel: 0.006 }), S.visor, { at: [0, 0.523, -0.04], rot: [-0.3, 0, 0] });
  b.add('turret', block(0.05, 0.02, 0.12, { bevel: 0.006 }), PALE, { at: [0, 0.582, -0.17], rot: [-0.12, 0, 0] });
  b.add('turret', horn([[0.05, 0.5, -0.27], [0.09, 0.47, -0.33], [0.08, 0.42, -0.38]], 0.016, 0.016, 7), S.rubber, {}, true);
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const g = `gun${n}`;
    const x = 0.105 * side;
    b.add(g, hull([[-0.12, -0.04], [0.1, -0.045], [0.13, 0], [0.1, 0.045], [-0.1, 0.05]], 0.08, { bevel: 0.013 }), S.hull, { at: [x, 0.505, -0.06] });
    b.add(g, turned([[0, 0], [0.03, 0], [0.03, 0.05], [0.022, 0.06], [0.022, 0.2], [0.036, 0.22], [0.046, 0.31], [0.04, 0.315], [0.028, 0.24], [0, 0.23]], 12), MECH, { at: [x, 0.51, 0.05] });
    b.add(g, fuse([0, 1, 2].map((i) => [cylinder(0.031, 0.031, 0.014, 12, 0.003).rotateX(HALF_PI), { at: [x, 0.51, 0.13 + i * 0.035] }])), DARK);
    b.add(g, rod([x, 0.465, 0.03], [x, 0.478, 0.33], 0.011), S.hazard);
    b.add(g, sphere(0.018, 8), PILOT, { at: [x, 0.5, 0.345] });
    b.add(g, cylinder(0.034, 0.034, 0.11, 12, 0.01), S.hazard, { at: [x + 0.048 * side, 0.51, -0.1] });
  }

  const armAt: Vec3 = [0.25, -0.44, 0.05];
  return b.build({
    height: 0.75, radius: 0.6,
    muzzles: [{ part: 'gunL', at: [0.105, 0.51, 0.37] }, { part: 'gunR', at: [-0.105, 0.51, 0.37] }],
    exhausts: [{ part: 'body', at: [0.13, 0.26, -0.63] }, { part: 'body', at: [-0.13, 0.26, -0.63] }],
  }, (p, s) => {
    const mech = s.alt;
    const car = 1 - mech;
    const tip = stage(mech, 0.1, 0.75);
    const rise = Math.sin(clamp01(mech) * Math.PI) * 0.1;
    const spray = kick(s.sinceAttack, 0.5);
    const shake = spray * Math.sin(s.time * 70) * 0.006;
    const rumble = (Math.sin(s.stride * 7.3 + s.seed * 6) + Math.sin(s.stride * 11.9)) * 0.009 * s.move * car + Math.sin(s.time * 26) * 0.0012 * car;

    // Mech gait: straight telescoping legs, so the body bobs and rolls over each foot
    const phase = s.stride * 0.95 + s.seed;
    const wave = phase * Math.PI * 2;
    const walk = s.move * mech;
    const bob = Math.abs(Math.sin(wave)) * 0.035 * walk;
    const aim = Math.max(-1, Math.min(1, s.aim)) * s.combat;

    const lean = Math.max(-1, Math.min(1, s.turn * 0.25));
    p.body.rx = HALF_PI * tip + Math.sin(s.stride * 5.1) * 0.012 * s.move * car;
    // The upright torso is shorter and broader; the wheels cancel the squash
    const squash = 1 - 0.27 * tip;
    p.body.sz = squash;
    p.body.sx = 1 + 0.18 * tip;
    p.body.y = 0.365 * tip + rise + rumble + bob;
    p.body.ry = aim * 0.8 * tip;
    p.body.rz = lean * 0.13 * car + Math.sin(wave) * 0.05 * walk;
    p.nose.z = -0.3 * stage(mech, 0.2, 0.8);
    p.nose.y = 0.085 * stage(mech, 0.1, 0.5);

    const spin = mech < 0.3 ? 1 : 0;
    for (const [offset, side, f, wf, r, wr] of [[0, 1, 'frontL', 'wheelFL', 'rearL', 'wheelRL'], [0.5, -1, 'frontR', 'wheelFR', 'rearR', 'wheelRR']] as const) {
      const c = stepCycle(phase + offset, 0.55);
      p[f].rx = -c.swing * 0.42 * walk;
      p[f].z = -c.lift * 0.1 * walk - 0.012 * tip;
      p[f].x = -0.055 * side * tip;
      p[f].y = -rumble;
      p[r].y = -rumble + 0.03 * tip;
      // Rolled a quarter turn, the wheel's Y lies along the body's squashed Z
      p[r].rx = -HALF_PI * tip;
      p[r].sy = p[f].sz = 1 / squash;
      p[r].sx = p[f].sx = 1 / (1 + 0.18 * tip);
      p[wf].rx = (s.stride / FRONT_R) * spin;
      p[wf].ry = lean * 0.45 * car;
      p[wr].rx = (s.stride / REAR_R) * spin;
    }

    // Guns ride the turret as a buggy and hang from the shoulder struts as a mech
    const drop = stage(mech, 0.3, 0.95);
    p.turret.y = 0.55 * drop + rise + rumble * 0.8 + bob;
    p.turret.z = 0.13 * drop;
    p.turret.ry = lerp(aim, aim * 0.8, drop) + lean * -0.05;
    p.turret.rz = lean * 0.1 * car;
    p.turret.rx = 0.05 * walk;
    p.gunL.x = armAt[0] * drop;
    p.gunR.x = -armAt[0] * drop;
    p.gunL.y = p.gunR.y = armAt[1] * drop + shake;
    p.gunL.z = p.gunR.z = armAt[2] * drop - spray * 0.02;
    const relaxed = (1 - s.combat) * drop;
    p.gunL.rx = 0.3 * relaxed + Math.cos(wave) * 0.12 * walk;
    p.gunR.rx = 0.3 * relaxed - Math.cos(wave) * 0.12 * walk;
    p.gunL.ry = -0.06 * drop;
    p.gunR.ry = 0.06 * drop;

    if (s.death > 0) {
      const fall = clamp01(s.death * 2.2);
      const t = fall * fall;
      if (mech > 0.5) {
        p.body.rx = HALF_PI + 1.1 * t;
        p.body.y -= 0.32 * t;
        p.turret.y -= 0.72 * t;
        p.turret.z += 0.45 * t;
        p.turret.rx = 1.1 * t;
      } else {
        p.body.rz = 0.22 * t;
        p.body.rx = -0.08 * t;
        p.body.y = Math.sin(fall * Math.PI) * 0.12 - 0.05 * t;
        p.turret.y = Math.sin(fall * Math.PI) * 0.2 - 0.03 * t;
        p.turret.rz = 0.4 * t;
        p.turret.x = -0.06 * t;
        p.wheelFL.rz = 0.6 * t;
        p.wheelFL.x = 0.06 * t;
        p.wheelRR.rz = 0.5 * t;
      }
    }
  });
}
