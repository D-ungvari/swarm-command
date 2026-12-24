import { block, clamp01, cylinder, gem, horn, lathe, lerp, ModelBuilder, S, sphere, stepCycle, tint, type Model, type Vec3 } from '../../kit';
import { beam, bolts, DARK, fuse, HALF_PI, hide, hull, legSolver, louvres, MECH, PALE, piston, rod, turned } from './parts';

const CRYSTAL = tint(S.lightBlue, 0x3fa8f0, { glow: 0.75, rough: 0.12, metal: 0.1 });
const SPARK = tint(S.lightBlue, 0x9fe0ff, { glow: 5 });

/** Six-sided crystal along Y with a bevelled point at both ends. */
function shard(r: number, h: number): ReturnType<typeof lathe> {
  return lathe([[0, -h * 0.5], [r * 0.75, -h * 0.34], [r, h * 0.2], [0, h * 0.5]], 6, true);
}

/** One-person work loader: canopy cab over stubby legs, a plasma cutter on the right, a claw on the left. */
export function scv(): Model {
  const b = new ModelBuilder();
  b.part('hips', [0, 0.27, 0])
    .part('body', [0, 0.34, 0], 'hips')
    .part('armL', [0.29, 0.56, -0.01], 'body')
    .part('foreL', [0.35, 0.4, 0.02], 'armL')
    .part('clawIn', [0.31, 0.36, 0.24], 'foreL')
    .part('clawOut', [0.39, 0.36, 0.24], 'foreL')
    .part('crystal', [0.3, 0.37, 0.36], 'foreL')
    .part('gas', [0.3, 0.37, 0.36], 'foreL')
    .part('armR', [-0.29, 0.56, -0.01], 'body')
    .part('foreR', [-0.35, 0.4, 0.02], 'armR')
    .part('cutter', [-0.35, 0.38, 0.2], 'foreR')
    .part('spark', [-0.35, 0.38, 0.47], 'cutter');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`thigh${n}`, [0.11 * side, 0.28, -0.01], 'hips')
      .part(`shin${n}`, [0.14 * side, 0.18, 0.05], `thigh${n}`)
      .part(`foot${n}`, [0.15 * side, 0.065, -0.02], `shin${n}`);
  }

  b.add('hips', block(0.24, 0.09, 0.2, { bevel: 0.025 }), DARK, { at: [0, 0.28, -0.01] });
  b.add('hips', cylinder(0.1, 0.12, 0.06, 14, 0.012), MECH, { at: [0, 0.335, 0] });

  // Cab: tub, roll frame and a big bubble canopy with the pilot inside
  b.add('body', hull([[-0.2, 0.02], [0.14, 0], [0.235, 0.06], [0.24, 0.13], [0.17, 0.17], [-0.2, 0.2]], 0.4, { bevel: 0.03, top: 1.08 }), S.armor, { at: [0, 0.35, 0] });
  b.add('body', hull([[0, 0], [0.03, 0.015], [0.03, 0.065], [0, 0.08]], 0.34, { bevel: 0.01, top: 0.96 }), S.hazard, { at: [0, 0.385, 0.215] });
  b.add('body', fuse([-0.12, -0.04, 0.04, 0.12].map((x) => [block(0.028, 0.064, 0.012, { bevel: 0.003, shear: [0.035, 0] }), { at: [x - 0.015, 0.425, 0.247] }])), S.frame);
  b.add('body', sphere(0.145, 20), tint(S.glass, 0x1d5f86, { rough: 0.06, glow: 0.12 }), { at: [0, 0.555, 0.055], scale: [0.98, 0.92, 1.05] });
  // Canopy ribs
  for (const x of [0.1, -0.1]) {
    b.add('body', horn([[x, 0.49, 0.205], [x * 1.02, 0.61, 0.17], [x * 0.95, 0.685, 0.03], [x * 0.95, 0.66, -0.09]], 0.014, 0.014, 6, 14), PALE);
  }
  b.add('body', horn([[-0.13, 0.52, 0.16], [-0.09, 0.535, 0.2], [0, 0.54, 0.215], [0.09, 0.535, 0.2], [0.13, 0.52, 0.16]], 0.013, 0.013, 6, 12), PALE);
  // Roof armour shades the glass and carries team colour toward the camera
  b.add('body', hull([[-0.24, -0.03], [0.02, 0.01], [0.07, 0.03], [0.05, 0.055], [-0.05, 0.075], [-0.24, 0.05]], 0.29, { bevel: 0.016, top: 0.82 }), S.armor, { at: [0, 0.655, 0] });
  b.add('body', block(0.09, 0.02, 0.12, { bevel: 0.007 }), S.hazard, { at: [0, 0.733, -0.06], rot: [0.08, 0, 0] });
  b.add('body', cylinder(0.026, 0.03, 0.03, 10, 0.006), DARK, { at: [0.09, 0.735, -0.02] });
  b.add('body', sphere(0.021, 10), tint(S.lightWarm, 0xff9a30, { glow: 2 }), { at: [0.09, 0.757, -0.02] });
  for (const x of [0.105, -0.105]) {
    b.add('body', cylinder(0.026, 0.03, 0.04, 10, 0.006).rotateX(HALF_PI), DARK, { at: [x, 0.675, 0.085] });
    b.add('body', cylinder(0.021, 0.021, 0.01, 10, 0).rotateX(HALF_PI), S.lightWarm, { at: [x, 0.675, 0.107] });
  }

  // Engine block with fan, stacks and tanks
  b.add('body', block(0.32, 0.26, 0.15, { bevel: 0.03, taper: [0.86, 0.8] }), S.hull, { at: [0, 0.5, -0.235] });
  b.add('body', louvres(0.2, 0.15, 5, 0.035), DARK, { at: [0, 0.505, -0.305], rot: [-HALF_PI + 0.1, 0, 0] });
  b.add('body', cylinder(0.05, 0.05, 0.25, 12, 0.014), S.hazard, { at: [0.175, 0.5, -0.24] }, true);
  b.add('body', fuse([-0.075, 0.075].map((y) => [cylinder(0.055, 0.055, 0.02, 12, 0.003), { at: [0.175, 0.5 + y, -0.24] }])), DARK, {}, true);
  b.add('body', cylinder(0.024, 0.032, 0.13, 10), DARK, { at: [0.09, 0.69, -0.255], rot: [-0.22, 0, 0] }, true);
  b.add('body', cylinder(0.031, 0.031, 0.022, 10), PALE, { at: [0.09, 0.745, -0.268], rot: [-0.22, 0, 0] }, true);
  b.add('body', bolts([[0.17, 0, 0.12], [0.17, 0, 0.02]], 0.012), MECH, { at: [0, 0.55, 0] }, true);

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    // Shoulder ball under an angular guard, then a hydraulic upper arm
    b.add('body', rod([0.18 * side, 0.55, -0.01], [0.29 * side, 0.56, -0.01], 0.05, 12), DARK);
    b.add(`arm${n}`, sphere(0.07, 12), MECH, { at: [0.29 * side, 0.56, -0.01] });
    b.add(`arm${n}`, hull([[-0.1, -0.04], [0.1, -0.04], [0.11, 0.015], [0.06, 0.07], [-0.06, 0.075], [-0.11, 0.01]], 0.13, { bevel: 0.017, top: 0.7 }), S.armor, { at: [0.315 * side, 0.59, -0.01], rot: [0, 0, -0.22 * side] });
    b.add(`arm${n}`, block(0.03, 0.04, 0.13, { bevel: 0.009 }), S.hazard, { at: [0.383 * side, 0.56, -0.01], rot: [0, 0, -0.1 * side] });
    b.add(`arm${n}`, beam([0.3 * side, 0.55, -0.01], [0.35 * side, 0.4, 0.02], 0.07, 0.08, { bevel: 0.02 }), DARK);
    const [sleeve, shaft] = piston([0.3 * side, 0.53, -0.08], [0.35 * side, 0.38, -0.05], 0.02);
    b.add(`arm${n}`, sleeve, MECH);
    b.add(`arm${n}`, shaft, PALE);
    b.add(`fore${n}`, cylinder(0.058, 0.058, 0.11, 12, 0.012).rotateZ(HALF_PI), MECH, { at: [0.35 * side, 0.39, 0.0] });
  }

  // Left: loader claw
  b.add('foreL', hull([[-0.05, -0.05], [0.16, -0.045], [0.18, 0], [0.16, 0.05], [-0.03, 0.06]], 0.11, { bevel: 0.018 }), S.hull, { at: [0.35, 0.375, 0.04] });
  b.add('foreL', cylinder(0.055, 0.055, 0.05, 12, 0.01).rotateX(HALF_PI), DARK, { at: [0.35, 0.375, 0.23] });
  const jaw = (side: 1 | -1): Array<readonly [number, number]> => [[-0.02 * side, -0.02], [0.035 * side, -0.02], [0.075 * side, 0.07], [0.05 * side, 0.17], [0.0, 0.2], [0.02 * side, 0.14], [0.03 * side, 0.08]];
  for (const [name, x, side] of [['clawIn', 0.32, -1], ['clawOut', 0.38, 1]] as const) {
    const outline = jaw(side);
    // Jaw outlines lie flat, so sweep them in X/Z and give them height along Y
    const wedge = (points: Array<readonly [number, number]>, h: number) => fuse(points.slice(1, -1).map((_, i) => {
      const a = points[i + 1];
      const c = points[(i + 2) % points.length];
      return [beam([a[0], 0, a[1]], [c[0], 0, c[1]], 0.026, h, { bevel: 0.007 })] as const;
    }));
    b.add(name, wedge(outline.slice(0, 5), 0.07), S.hazard, { at: [x, 0.375, 0.255] });
    b.add(name, block(0.014, 0.085, 0.05, { bevel: 0.004 }), MECH, { at: [x + 0.045 * side, 0.375, 0.37] });
  }
  // Minerals: one big shard with a cluster around it
  const lumps: ReadonlyArray<readonly [Vec3, Vec3, number, number]> = [
    [[0.35, 0.42, 0.355], [0.15, 0, 0.1], 0.062, 0.29], [[0.31, 0.39, 0.38], [0.3, 0, 0.6], 0.042, 0.19],
    [[0.395, 0.39, 0.36], [0, 0, -0.55], 0.045, 0.2], [[0.36, 0.38, 0.41], [0.75, 0.2, 0], 0.04, 0.18], [[0.34, 0.37, 0.31], [-0.6, 0, 0.2], 0.036, 0.17],
  ];
  for (const [at, rot, r, h] of lumps) b.add('crystal', shard(r, h), CRYSTAL, { at, rot });
  b.add('crystal', gem(0.055, 0), tint(S.concrete, 0x4b5a66), { at: [0.35, 0.33, 0.355] });
  // Gas: banded pressure canister with a glowing sight tube
  b.add('gas', lathe([[0, -0.13], [0.05, -0.13], [0.075, -0.1], [0.075, 0.1], [0.05, 0.13], [0, 0.13]], 14, true), MECH, { at: [0.35, 0.39, 0.355] });
  b.add('gas', cylinder(0.079, 0.079, 0.11, 14, 0), tint(S.lightGreen, 0x3fdc5a, { glow: 1.3 }), { at: [0.35, 0.39, 0.355] });
  b.add('gas', fuse([0, 1, 2, 3, 4, 5].map((i) => [block(0.018, 0.13, 0.012, { bevel: 0.003 }), { at: [0.35 + Math.sin(i * 1.047) * 0.08, 0.39, 0.355 + Math.cos(i * 1.047) * 0.08], rot: [0, i * 1.047, 0] }])), S.hazard);
  b.add('gas', cylinder(0.025, 0.03, 0.04, 8), DARK, { at: [0.35, 0.535, 0.355] });

  // Right: plasma cutter with a shrouded, two-pronged torch
  b.add('foreR', hull([[-0.06, -0.055], [0.12, -0.055], [0.15, 0], [0.12, 0.06], [-0.04, 0.07]], 0.125, { bevel: 0.02 }), S.armorDark, { at: [-0.35, 0.38, 0.03] });
  b.add('foreR', block(0.05, 0.035, 0.12, { bevel: 0.01 }), S.hazard, { at: [-0.35, 0.455, 0.05] });
  b.add('foreR', horn([[-0.29, 0.42, -0.03], [-0.25, 0.44, -0.12], [-0.2, 0.52, -0.2]], 0.016, 0.016, 7), S.rubber);
  b.add('cutter', turned([[0, 0], [0.06, 0], [0.067, 0.015], [0.067, 0.055], [0.05, 0.07], [0.05, 0.12], [0.06, 0.13], [0.06, 0.16], [0.04, 0.2], [0, 0.2]], 14), MECH, { at: [-0.35, 0.38, 0.14] });
  b.add('cutter', fuse([0, 1, 2].map((i) => [beam([Math.sin(i * 2.094) * 0.045, Math.cos(i * 2.094) * 0.045, 0], [Math.sin(i * 2.094) * 0.022, Math.cos(i * 2.094) * 0.022, 0.13], 0.022, 0.02, { bevel: 0.005 })])), S.hazard, { at: [-0.35, 0.38, 0.32] });
  b.add('cutter', turned([[0, 0], [0.017, 0], [0.012, 0.1], [0, 0.11]], 8), tint(S.lightBlue, 0x58b8ff, { glow: 1.8 }), { at: [-0.35, 0.38, 0.33] });
  // Arc flare, only drawn while working
  b.add('spark', gem(0.036, 1), SPARK, { at: [-0.35, 0.38, 0.47] });
  b.add('spark', fuse([0, 1, 2, 3, 4].map((i) => [horn([[0, 0, 0], [Math.cos(i * 1.26) * 0.05, Math.sin(i * 1.26) * 0.05, 0.045], [Math.cos(i * 1.26) * 0.12, Math.sin(i * 1.26) * 0.12 - 0.02, 0.05]], 0.008, 0.001, 4, 5)])), tint(S.lightWarm, 0xffd890, { glow: 4 }), { at: [-0.35, 0.38, 0.47] });

  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.add(`thigh${n}`, sphere(0.055, 10), S.frame, { at: [0.11 * side, 0.28, -0.01] });
    b.add(`thigh${n}`, beam([0.115 * side, 0.285, -0.015], [0.14 * side, 0.18, 0.05], 0.095, 0.095, { bevel: 0.022 }), PALE);
    b.add(`shin${n}`, cylinder(0.045, 0.045, 0.12, 12).rotateZ(HALF_PI), DARK, { at: [0.14 * side, 0.18, 0.045] });
    b.add(`shin${n}`, hull([[-0.075, -0.08], [0.06, -0.08], [0.085, -0.02], [0.07, 0.05], [-0.03, 0.03], [-0.085, 0]], 0.125, { bevel: 0.017, top: 0.86 }), S.armor, { at: [0.148 * side, 0.145, 0] });
    b.add(`foot${n}`, hull([[-0.12, -0.035], [0.14, -0.035], [0.15, -0.01], [0.09, 0.025], [0.04, 0.05], [-0.08, 0.05], [-0.125, 0]], 0.165, { bevel: 0.014, top: 0.8 }), DARK, { at: [0.155 * side, 0.036, 0] });
    b.add(`foot${n}`, block(0.13, 0.026, 0.05, { bevel: 0.009 }), S.hazard, { at: [0.155 * side, 0.03, 0.125] });
  }

  const legL = legSolver('thighL', 'shinL', 'footL', [0.28, -0.01], [0.18, 0.05], [0.065, -0.02]);
  const legR = legSolver('thighR', 'shinR', 'footR', [0.28, -0.01], [0.18, 0.05], [0.065, -0.02]);

  return b.build({
    height: 0.82, radius: 0.38,
    muzzles: [{ part: 'cutter', at: [-0.35, 0.38, 0.47] }],
    exhausts: [{ part: 'body', at: [0.09, 0.76, -0.27] }, { part: 'body', at: [-0.09, 0.76, -0.27] }],
  }, (p, s) => {
    const phase = s.stride * 1.25 + s.seed;
    const wave = phase * Math.PI * 2;
    const idle = 1 - s.move;
    const breathe = Math.sin(s.time * 1.7 + s.seed * 9);
    // Fighting uses the cutter too: treat it as working
    const busy = Math.max(s.work, s.combat);
    const hipY = (Math.abs(Math.sin(wave)) * 0.03 - 0.015) * s.move - 0.008;
    p.hips.y = hipY;
    p.hips.rz = Math.sin(wave) * 0.06 * s.move;
    const l = stepCycle(phase, 0.5);
    const r = stepCycle(phase + 0.5, 0.5);
    legL(p, l.lift * 0.07 * s.move - hipY, l.swing * 0.15 * s.move, l.lift * 0.3 * s.move);
    legR(p, r.lift * 0.07 * s.move - hipY, r.swing * 0.15 * s.move, r.lift * 0.3 * s.move);

    // Two quick jabs then a long burn, repeating
    const beat = (s.time * 0.9 + s.seed) % 1;
    const jab = beat < 0.36 ? Math.sin((beat / 0.18) * Math.PI) ** 2 : 0.75 + 0.12 * Math.sin(s.time * 31);
    p.body.ry = (s.combat * Math.max(-0.8, Math.min(0.8, s.aim)) + (0.18 + Math.sin(s.time * 1.9) * 0.08) * busy) + Math.cos(wave) * 0.06 * s.move;
    p.body.rx = 0.07 * s.move + 0.1 * busy + breathe * 0.012 * idle;
    const carrying = s.cargo > 0 ? 1 : 0;
    p.armR.rx = lerp(0.18 - Math.cos(wave) * 0.22 * s.move, -0.12 - jab * 0.35, busy);
    p.foreR.rx = lerp(0.22, 0.25 + jab * 0.2, busy);
    p.foreR.ry = 0.22 * busy;
    p.cutter.z = jab * 0.05 * busy;
    p.cutter.rz = busy > 0.01 ? s.time * 9 : 0;
    p.armL.rx = carrying ? -0.3 + Math.sin(wave * 2) * 0.03 * s.move : lerp(0.18 + Math.cos(wave) * 0.22 * s.move, -0.05, busy);
    p.foreL.rx = carrying ? 0.1 : lerp(0.22, 0.1 + Math.sin(s.time * 3) * 0.08, busy);
    p.foreL.ry = -0.32 * carrying - 0.15 * busy;
    const grip = carrying ? 0.12 : 0.28 + Math.sin(s.time * 5) * 0.2 * busy;
    p.clawIn.ry = -grip;
    p.clawOut.ry = grip;
    hide(p, 'crystal', s.cargo === 1 ? 1 : 0);
    hide(p, 'gas', s.cargo === 2 ? 1 : 0);
    const flicker = 0.7 + 0.5 * Math.abs(Math.sin(s.time * 53) * Math.sin(s.time * 37 + 1));
    hide(p, 'spark', busy > 0.3 && jab > 0.45 ? flicker : 0);
    p.spark.rz = Math.floor(s.time * 24) * 1.7;

    if (s.death > 0) {
      const fall = clamp01(s.death * 2);
      const t = fall * fall;
      hide(p, 'spark', 0);
      p.hips.y = -0.13 * t;
      p.hips.rz = 0.3 * t;
      p.hips.rx = 0.35 * t;
      p.thighL.rx = -0.9 * t;
      p.shinL.rx = 1.3 * t;
      p.thighR.rx = 0.4 * t;
      p.shinR.rx = 0.7 * t;
      p.footL.rx = p.footR.rx = -0.6 * t;
      p.armL.rx = 0.5 * t;
      p.armR.rx = 0.7 * t;
      p.armL.rz = 0.4 * t;
      p.armR.rz = -0.5 * t;
    }
  });
}
