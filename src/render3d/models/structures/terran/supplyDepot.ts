import { block, clamp01, cylinder, horn, lathe, ModelBuilder, plate, S, smooth, TAU, tint, type Model, type Surface, type Vec3 } from '../../../kit';
import { around, CORNERS, cut, mirrored, SIDES, skin, Slope, tile, warp } from './depotShapes';
import { blink, bolts, chip, fanBlades, hazard, radial, Rig, rod, slab, T, vent } from './parts';
import { declareNumber, paintNumber, showNumber } from './houseNumber';

/** How far the housing sinks when lowered: its roof then lies level with the ground frame. */
const DROP = 0.72;
/** Front and back of the housing lean in by this much per unit of height. */
const LEAN = 0.26;
/** Travel of one shutter leaf; the inner leaf goes twice as far. */
const LEAF = 0.145;
/** The leaves are modelled up in the open, level with the roof, so that the baked shade does not take them for part of the pit. */
const LIFTED = 0.99;

/** Middle of the painted number on the dark deck plate. */
const NUMBER: Vec3 = [-0.18, 0.794, 0.28];

const ORANGE = tint(S.hazard, 0xc8741c, { metal: 0.3, rough: 0.5, wear: 0.28 });
const AMBER = tint(S.lightWarm, 0xffae3a, { glow: 0.75 });
const AMBER_DEEP = tint(S.hazard, 0xe09a30, { glow: 0.28, metal: 0.1 });
const RUBBER = tint(S.rubber, 0x1d1e22, { rough: 0.75 });

const leanFront = (x: number, y: number, z: number): Vec3 => [x, y, z - y * LEAN];
const leanBack = (x: number, y: number, z: number): Vec3 => [x, y, z + y * LEAN];

/** Humped cross-section of the housing, grown outward by `g`. */
const hump = (g = 0): [number, number][] => [[0.6 + g, 0.01], [0.6 + g, 0.42 + g * 0.4], [0.575 + g, 0.54 + g * 0.6], [0.475 + g * 0.7, 0.71 + g], [0.435 + g * 0.4, 0.745 + g]];

/**
 * Squat humped storehouse with a lit loading bay. `alt` = 1 lowers it: the latches let go, the housing drops onto its stops, the
 * leaves slide shut over its shoulders and the latches lock again.
 */
export function supplyDepot(): Model {
  const b = new ModelBuilder();
  b.part('collar').part('latches').part('beacons');
  b.part('box').part('roof', [0, 0, 0], 'box').part('gear', [0, 0, 0], 'roof').part('fan', [0.235, 0.8, 0.06], 'gear').part('stack', [-0.23, 0.76, -0.27], 'roof');
  b.part('sign', NUMBER, 'roof');
  declareNumber(b, NUMBER, 'sign');
  b.part('valve', [-0.23, 0.915, -0.27], 'stack').part('jaw', [0, 0.56, 0.6], 'box').part('crate', [0, 0.1, 0.44], 'box').part('status', [0, 0, 0], 'box');
  for (let i = 0; i < 4; i++) b.part(`outer${i}`).part(`inner${i}`, [0, 0, 0], `outer${i}`);
  groundFrame(b);
  housing(b);
  loadingBay(b);
  sides(b);
  roof(b);

  return b.build({ height: 1.02, radius: 1.05 }, (p, s) => {
    const { alt, seed, time } = s;
    // Three ways to fit the same roof: hatch, fan and stack a quarter or half a turn round. The number always stands upright
    const turn = Math.floor(seed * 2.999) * (TAU / 4);
    p.roof.ry = turn;
    p.sign.ry = -turn;
    showNumber(p, seed);
    // Latches, free fall with a bounce on the stops, leaves, latches
    const loose = smooth(alt / 0.12) * (1 - smooth((alt - 0.92) / 0.08));
    const fall = clamp01((alt - 0.1) / 0.5);
    const sink = fall * fall;
    const jolt = clamp01((alt - 0.6) / 0.18);
    const bounce = Math.sin(jolt * Math.PI * 2) * (1 - jolt);
    p.latches.sx = p.latches.sz = 1 + 0.055 * loose;
    p.box.y = -DROP * sink + Math.max(0, bounce) * 0.07;
    p.box.rx = bounce * 0.022;
    p.box.rz = bounce * -0.015;
    p.gear.y = -0.02 * sink;
    p.stack.y = -0.17 * sink;
    const open = LEAF * (1 - smooth((alt - 0.7) / 0.22));
    p.outer0.y = p.outer1.y = p.outer2.y = p.outer3.y = -LIFTED;
    p.outer0.z = p.inner0.z = p.outer1.x = p.inner1.x = open;
    p.outer2.z = p.inner2.z = p.outer3.x = p.inner3.x = -open;

    // No two depots of a row share a rhythm
    p.fan.ry = time * (1.1 + seed * 1.2) + seed * TAU;
    p.valve.rz = 1.4 * smooth(0.95 + 1.1 * Math.sin(time * (0.35 + seed * 0.2) + seed * 40)) * (1 - sink);
    p.beacons.y = blink(time, 2.2 + seed, 0.45, seed * 7) ? 0 : -0.03;
    p.status.x = blink(time, 2.7 + seed, 0.8, seed * 13) ? 0 : -0.02;

    // A crate comes up on the lift, the jaw takes it in, later it goes down into the store
    const u = time / (9 + seed * 5) + seed * 17;
    const load = u - Math.floor(u);
    const taken = smooth((load - 0.2) / 0.12);
    p.crate.y = -0.32 * (1 - smooth(load / 0.12) + smooth((load - 0.78) / 0.12));
    p.crate.z = 0.07 - 0.15 * taken;
    const grip = smooth((load - 0.1) / 0.06) * (1 - smooth((load - 0.34) / 0.08));
    p.jaw.rx = (0.1 + 0.3 * grip * taken - 0.32 * (1 - grip)) * (1 - sink);
    p.jaw.y = -0.03 * grip;
  });
}

/** Everything that stays at ground level: frame, ramps, beacons and the sliding leaves. */
function groundFrame(b: ModelBuilder): void {
  const g = new Rig(b, 'collar');
  g.add(chip(1.62, 0.016, 1.62), T.black, [0, 0.008, 0]);
  around(b, 'collar', SIDES, (f) => {
    // Mitred frame beam around the pit
    f.add(tile([[-0.775, 0.775], [0.775, 0.775], [0.9, 0.9], [-0.9, 0.9]], 0.076, 0.012), S.gunmetal, [0, 0.038, 0]);
    f.add(chip(1.5, 0.04, 0.012), S.steel, [0, 0.042, 0.772]);
    // Ramp with tread, falling away from the frame
    f.add(skin([
      [[-0.58, 0, 0.88], [0.58, 0, 0.88], [0.47, 0, 0.99], [-0.47, 0, 0.99]],
      [[-0.58, 0.062, 0.88], [0.58, 0.062, 0.88], [0.47, 0.022, 0.99], [-0.47, 0.022, 0.99]],
      [[-0.555, 0.076, 0.88], [0.555, 0.076, 0.88], [0.45, 0.036, 0.975], [-0.45, 0.036, 0.975]],
    ], 0.03), S.gunmetal);
    f.add(chip(0.66, 0.014, 0.034), T.pale, [0, 0.062, 0.925], [0.4, 0, 0]);
    hazard(f, [0, 0.078, 0.846], 0.76, 0.07);
    f.add(block(0.1, 0.028, 0.12, { bevel: 0.01 }), S.steel, [0.54, 0.084, 0.846], [0, 0, 0], true);
    f.add(rod(0.014, 0.012, 6), S.gunmetal, [0.54, 0.102, 0.846], [0, 0, 0], true);
    // Latches: a sliding bolt in a guide, orange nose over the pit
    f.add(block(0.15, 0.03, 0.09, { bevel: 0.008 }), S.gunmetal, [0.3, 0.085, 0.835], [0, 0, 0], true);
    f.on('latches').add(block(0.09, 0.03, 0.13, { bevel: 0.009 }), S.steel, [0.3, 0.096, 0.79], [0, 0, 0], true);
    f.on('latches').add(chip(0.092, 0.032, 0.022), ORANGE, [0.3, 0.0965, 0.735], [0, 0, 0], true);

    // Two nested leaves, drawn in the shut position
    const leaf = (part: string, r0: number, r1: number, height: number): void => {
      const y = height + LIFTED;
      const l = f.on(part);
      const m = 0.006;
      l.add(tile([[-r0 + m, r0], [r0 - m, r0], [r1 - m, r1], [-r1 + m, r1]], 0.03, 0.008), S.steel, [0, y, 0]);
      // Team-coloured inserts, so a lowered depot still shows its owner
      l.add(tile([[0.12, r0 + 0.028], [r0 - 0.02, r0 + 0.028], [r1 - 0.05, r1 - 0.045], [0.12, r1 - 0.045]], 0.016, 0.005), S.armor, [0, y + 0.018, 0]);
      l.add(tile([[-0.12, r0 + 0.028], [-r0 + 0.02, r0 + 0.028], [-r1 + 0.05, r1 - 0.045], [-0.12, r1 - 0.045]], 0.016, 0.005), S.armor, [0, y + 0.018, 0]);
      if (part === 'outer') l.add(chip(0.14, 0.01, 0.05), S.hazard, [0, y + 0.018, r0 + 0.045]);
    };
    leaf('outer', 0.63, 0.785, 0.026);
    leaf('inner', 0.482, 0.645, 0.044);
  }, (part, turn) => (part === 'outer' || part === 'inner' ? part + turn : part));
  // Corner feet with recessed red beacons
  around(b, 'collar', CORNERS, (f) => {
    f.add(tile([[-0.1, 1.02], [-0.27, 1.02], [-0.32, 1.06], [-0.085, 1.285], [0.085, 1.285], [0.32, 1.06], [0.27, 1.02], [0.1, 1.02]], 0.1, 0.02), S.gunmetal, [0, 0.05, 0]);
    f.add(tile([[-0.09, 1.04], [-0.17, 1.075], [-0.085, 1.175], [0.085, 1.175], [0.17, 1.075], [0.09, 1.04]], 0.02, 0.007), S.steel, [0, 0.106, 0]);
    f.add(lathe([[0.062, 0], [0.062, 0.02], [0.05, 0.03], [0.04, 0.03], [0.036, 0.008]], 14, true), S.frame, [0, 0.11, 1.11]);
    f.on('beacons').add(rod(0.032, 0.03, 10, 0.022), S.lightRed, [0, 0.125, 1.11]);
    f.add(rod(0.016, 0.02, 6), T.pale, [0.24, 0.102, 1.07], [0, 0, 0], true);
  });
}

/** Three arched sections along Z: pale portal, team-coloured girdle, dark machinery block. */
function housing(b: ModelBuilder): void {
  const box = new Rig(b, 'box');
  // Portal: an arch with a real opening
  const mouth: [number, number][] = [[0.355, 0.01], [0.355, 0.34], [0.27, 0.47]];
  const arch = [...hump(0), ...hump(0).reverse().map(([x, y]) => [-x, y] as [number, number]),
    ...mouth.map(([x, y]) => [-x, y] as [number, number]), ...[...mouth].reverse()];
  box.add(warp(plate(arch, 0.36, 0.028).translate(0, 0, 0.52), leanFront), T.pale);
  // Shoulder guards bolted over the arch
  for (const s of [1, -1]) {
    box.add(skin([
      [[s * 0.4, 0.05, 0.69], [s * 0.57, 0.05, 0.69], [s * 0.57, 0.4, 0.6], [s * 0.4, 0.33, 0.62]],
      [[s * 0.4, 0.05, 0.725], [s * 0.565, 0.05, 0.725], [s * 0.565, 0.4, 0.634], [s * 0.4, 0.33, 0.652]],
      [[s * 0.415, 0.065, 0.735], [s * 0.55, 0.065, 0.735], [s * 0.55, 0.388, 0.65], [s * 0.415, 0.322, 0.667]],
    ]), S.hull);
    box.add(chip(0.07, 0.022, 0.012), S.gunmetal, [s * 0.485, 0.17, 0.712], [-0.255, 0, 0]);
    box.add(chip(0.07, 0.022, 0.012), S.gunmetal, [s * 0.485, 0.215, 0.7], [-0.255, 0, 0]);
    box.add(rod(0.014, 0.02, 6), S.gunmetal, [s * 0.525, 0.1, 0.725], [Math.PI / 2, 0, 0]);
    box.add(rod(0.014, 0.02, 6), S.gunmetal, [s * 0.525, 0.35, 0.665], [Math.PI / 2, 0, 0]);
  }
  // Front face: panel seams, light bar and a painted bay number
  const front = new Slope(box, [0, 0.56, 0.701 - 0.56 * LEAN], Math.PI / 2 - Math.atan(LEAN));
  for (const s of [1, -1]) {
    front.add(chip(0.012, 0.008, 0.2), S.gunmetal, [s * 0.33, 0, -0.03], s * 0.5);
    front.add(tile([[s * 0.36, -0.06], [s * 0.45, -0.06], [s * 0.53, 0.06], [s * 0.53, 0.12], [s * 0.4, 0.12]], 0.02, 0.006), S.armor, [0, 0.002, 0]);
    front.rivets([[s * 0.41, -0.035], [s * 0.505, 0.09], [s * 0.43, 0.09]], T.pale, 0.008, 0.01);
    // Kick plates and seams down the flank of the portal
    box.add(warp(block(0.03, 0.14, 0.27, { bevel: 0.01 }).translate(0, 0.08, 0.52), leanFront), S.gunmetal, [s * 0.602, 0, 0]);
    box.add(chip(0.012, 0.34, 0.014), S.gunmetal, [s * 0.6, 0.31, 0.44], [-LEAN, 0, 0]);
    box.add(chip(0.012, 0.03, 0.12), T.window, [s * 0.602, 0.36, 0.52]);
  }
  // Team girdle in two overlapping ribs, with a dark seam between them
  const rib = (g: number, depth: number, z: number, surface: Surface = S.armor): void => {
    box.add(plate(mirrored(hump(g)), depth, 0.02).translate(0, 0, z), surface);
  };
  rib(-0.02, 0.76, -0.08, S.gunmetal);
  rib(0.022, 0.23, 0.215);
  rib(0.03, 0.2, -0.02);
  rib(0.008, 0.06, 0.09, S.armorDark);
  // Machinery block at the rear
  box.add(warp(plate(mirrored(hump(0.004)), 0.44, 0.03).translate(0, 0, -0.45), leanBack), S.steel);
  rib(0.02, 0.05, -0.17, S.gunmetal);
  for (const s of [1, -1]) {
    // Pale corner posts and louvres on the rear shoulders
    box.add(warp(plate([[s * 0.47, 0.02], [s * 0.625, 0.02], [s * 0.625, 0.43], [s * 0.6, 0.55], [s * 0.5, 0.72], [s * 0.4, 0.72], [s * 0.4, 0.62], [s * 0.47, 0.5]].slice(0) as [number, number][], 0.12, 0.018).translate(0, 0, -0.64), leanBack), T.pale);
    // Raised strakes over each shoulder of the girdle
    for (const z of [0.15, 0.215, 0.28]) {
      box.add(block(0.022, 0.15, 0.026, { bevel: 0.008 }), T.pale, [s * 0.563, 0.645, z], [0, 0, s * 0.53]);
    }
    box.add(block(0.02, 0.12, 0.12, { bevel: 0.008 }), S.armorDark, [s * 0.572, 0.65, -0.02], [0, 0, s * 0.53]);
    box.add(chip(0.016, 0.03, 0.07), T.windowBlue, [s * 0.583, 0.65, -0.02], [0, 0, s * 0.53]);
  }
  // Lift columns at the four corners of the pit; they go down with the housing
  for (const z of [0.655, -0.665]) {
    box.add(cylinder(0.042, 0.042, 0.36, 12, 0.008), S.steel, [0.7, 0.18, z], [0, 0, 0], true);
    box.add(cylinder(0.056, 0.056, 0.1, 12, 0.012), S.gunmetal, [0.7, 0.33, z], [0, 0, 0], true);
    box.add(cylinder(0.05, 0.05, 0.04, 12, 0.01), S.hazard, [0.7, 0.24, z], [0, 0, 0], true);
    box.add(block(0.14, 0.07, 0.09, { bevel: 0.016 }), S.gunmetal, [0.625, 0.33, z - Math.sign(z) * 0.03], [0, 0, 0], true);
  }
  // Rear wall: shutter and two bottles
  const back = new Slope(box.frame([0, 0, 0], Math.PI), [0, 0.38, 0.671 - 0.38 * LEAN], Math.PI / 2 - Math.atan(LEAN));
  back.add(tile(cut(0.56, 0.5, 0.06), 0.03, 0.01), S.gunmetal, [0, 0.004, 0.08]);
  for (let i = 0; i < 5; i++) back.add(block(0.46, 0.045, 0.08, { bevel: 0.012 }), i === 0 ? T.pale : S.steel, [0, 0.022, -0.1 + i * 0.09]);
  back.louvre([0, 0, -0.25], 0.42, 0.13, 3, S.steel, T.mid);
  back.add(tile([[0.27, -0.29], [0.33, -0.29], [0.42, -0.14], [0.42, -0.06], [0.27, -0.06]], 0.022, 0.007), S.armor, [0, 0.004, 0]);
  back.add(tile([[-0.27, -0.29], [-0.33, -0.29], [-0.42, -0.14], [-0.42, -0.06], [-0.27, -0.06]], 0.022, 0.007), S.armor, [0, 0.004, 0]);
  for (const s of [1, -1]) box.add(cylinder(0.05, 0.05, 0.3, 14, 0.02), S.hazard, [s * 0.37, 0.2, -0.655], [0.25, 0, 0]);
}

/** Lit hold behind the portal with grab clamps and a crate riding in and out. */
function loadingBay(b: ModelBuilder): void {
  const box = new Rig(b, 'box');
  box.add(chip(0.7, 0.47, 0.012), AMBER, [0, 0.25, 0.336]);
  box.add(chip(0.7, 0.02, 0.4), AMBER_DEEP, [0, 0.045, 0.52]);
  for (const s of [1, -1]) {
    box.add(chip(0.012, 0.36, 0.3), AMBER, [s * 0.35, 0.2, 0.48]);
    for (const z of [0.4, 0.5, 0.6]) box.add(block(0.03, 0.36, 0.028, { bevel: 0.006 }), ORANGE, [s * 0.337, 0.2, z]);
    // Roller track
    box.add(chip(0.03, 0.03, 0.4), S.gunmetal, [s * 0.17, 0.065, 0.53]);
    // Fixed lower hooks: knuckle, arm and toe
    const x = s * 0.2;
    box.add(plate([[-0.1, 0], [-0.03, 0], [-0.03, 0.09], [0.0, 0.125], [0.045, 0.125], [0.07, 0.1], [0.07, 0], [0.135, 0], [0.135, 0.13], [0.08, 0.19], [-0.035, 0.19], [-0.1, 0.12]], 0.1, 0.014).rotateY(-Math.PI / 2), ORANGE, [x, 0.03, 0.64]);
    box.add(chip(0.104, 0.024, 0.06), S.gunmetal, [x, 0.216, 0.655]);
    box.add(cylinder(0.026, 0.026, 0.13, 10), S.steel, [x, 0.16, 0.6], [0, 0, Math.PI / 2]);
  }
  for (let i = 0; i < 4; i++) box.add(cylinder(0.02, 0.02, 0.32, 8), S.steel, [0, 0.072, 0.4 + i * 0.09], [0, 0, Math.PI / 2]);
  // Sill
  box.add(block(0.7, 0.05, 0.06, { bevel: 0.012 }), S.gunmetal, [0, 0.035, 0.715]);

  const crate = box.on('crate');
  crate.add(block(0.25, 0.19, 0.2, { bevel: 0.022 }), S.armor, [0, 0.185, 0.47]);
  crate.add(chip(0.256, 0.022, 0.206), S.gunmetal, [0, 0.185, 0.47]);
  crate.add(block(0.05, 0.2, 0.212, { bevel: 0.01 }), T.pale, [0, 0.185, 0.47]);

  crate.add(block(0.31, 0.02, 0.25, { bevel: 0.006 }), S.steel, [0, 0.082, 0.47]);

  // Upper yoke, hinged on the lintel
  box.add(block(0.4, 0.1, 0.07, { bevel: 0.02 }), S.steel, [0, 0.605, 0.555], [-0.25, 0, 0]);
  for (const x of [-0.13, 0, 0.13]) box.add(rod(0.018, 0.02, 8), T.pale, [x, 0.612, 0.598], [1.32, 0, 0]);
  const jaw = box.on('jaw');
  for (const s of [1, -1]) {
    jaw.add(block(0.085, 0.09, 0.13, { bevel: 0.018 }), ORANGE, [s * 0.225, 0.535, 0.645], [0.2, 0, 0]);
    jaw.add(block(0.08, 0.17, 0.075, { bevel: 0.018, taper: [1, 1.15] }), ORANGE, [s * 0.225, 0.44, 0.69], [-0.05, 0, 0]);
    jaw.add(block(0.05, 0.05, 0.07, { bevel: 0.012 }), S.gunmetal, [s * 0.225, 0.345, 0.685]);
    jaw.add(cylinder(0.035, 0.035, 0.11, 10), S.steel, [s * 0.225, 0.56, 0.6], [0, 0, Math.PI / 2]);
  }
  jaw.add(block(0.46, 0.075, 0.075, { bevel: 0.018 }), ORANGE, [0, 0.525, 0.69]);
  jaw.add(chip(0.2, 0.012, 0.05), T.black, [0, 0.564, 0.69]);
}

/** Right side: feed pipe with an orange coupling. Left side: strapped-on supply canisters and a control box. */
function sides(b: ModelBuilder): void {
  const box = new Rig(b, 'box');
  const status = box.on('status');
  // Fat pipe from the portal back into the machinery block
  const collarAt = (x: number, y: number, z: number, r: number, rot: Vec3): void => {
    box.add(cylinder(r, r, 0.05, 16, 0.012), S.steel, [x, y, z], rot);
  };
  box.add(horn([[0.5, 0.25, 0.47], [0.6, 0.25, 0.45], [0.65, 0.24, 0.38], [0.655, 0.235, 0.24], [0.655, 0.235, 0.15]], 0.105, 0.095, 14, 14), T.pale);
  collarAt(0.655, 0.235, 0.2, 0.118, [Math.PI / 2, 0, 0]);
  box.add(horn([[0.655, 0.235, -0.12], [0.655, 0.24, -0.24], [0.65, 0.3, -0.35], [0.62, 0.42, -0.4], [0.5, 0.5, -0.4]], 0.088, 0.088, 14, 18), RUBBER);
  for (const [x, y, z, rx, rz] of [[0.655, 0.236, -0.18, 1.57, 0], [0.655, 0.252, -0.27, 1.25, 0], [0.645, 0.318, -0.355, 0.65, 0], [0.617, 0.415, -0.395, 0.1, 0.55]] as const) {
    box.add(cylinder(0.1, 0.1, 0.028, 14, 0.008), S.gunmetal, [x, y, z], [rx, 0, rz]);
  }
  // Coupling
  box.add(plate([[-0.12, -0.15], [0.085, -0.15], [0.12, -0.1], [0.12, 0.08], [0.07, 0.15], [-0.12, 0.15]], 0.27, 0.02), S.gunmetal, [0.65, 0.235, 0.015]);
  box.add(plate([[-0.12, -0.06], [0.1, -0.06], [0.133, -0.03], [0.133, 0.088], [0.08, 0.166], [-0.12, 0.166]], 0.17, 0.018), ORANGE, [0.65, 0.235, 0.015]);
  box.add(chip(0.012, 0.03, 0.15), S.frame, [0.772, 0.145, 0.015]);
  status.add(chip(0.014, 0.02, 0.13), S.lightGreen, [0.776, 0.145, 0.015]);
  box.add(chip(0.09, 0.012, 0.1), T.black, [0.655, 0.405, 0.015]);
  for (const z of [-0.09, 0.12]) box.add(block(0.12, 0.05, 0.035, { bevel: 0.01 }), S.steel, [0.63, 0.4, z]);

  // Left: two canisters in a cradle
  for (const y of [0.17, 0.37]) {
    box.add(cylinder(0.088, 0.088, 0.52, 16, 0.02), T.pale, [-0.665, y, 0.02], [Math.PI / 2, 0, 0]);
    box.add(cylinder(0.05, 0.05, 0.57, 12, 0.012), S.gunmetal, [-0.665, y, 0.02], [Math.PI / 2, 0, 0]);
    box.add(cylinder(0.092, 0.092, 0.07, 16, 0.01), S.armor, [-0.665, y, 0.11], [Math.PI / 2, 0, 0]);
  }
  for (const z of [-0.14, 0.2]) box.add(block(0.2, 0.44, 0.045, { bevel: 0.014, taper: [0.9, 1] }), ORANGE, [-0.665, 0.26, z]);
  // Control box on top of the cradle, screen facing up and out
  box.add(skin([
    [[-0.52, 0.46, -0.13], [-0.52, 0.46, 0.19], [-0.76, 0.46, 0.19], [-0.76, 0.46, -0.13]],
    [[-0.52, 0.56, -0.13], [-0.52, 0.56, 0.19], [-0.755, 0.5, 0.19], [-0.755, 0.5, -0.13]],
    [[-0.52, 0.585, -0.11], [-0.52, 0.585, 0.17], [-0.735, 0.528, 0.17], [-0.735, 0.528, -0.11]],
  ]), ORANGE);
  box.add(chip(0.1, 0.012, 0.18), T.black, [-0.665, 0.55, 0.04], [0, 0, 0.26]);
  status.add(rod(0.02, 0.02, 10), S.lightGreen, [-0.655, 0.558, 0.09], [0, 0, 0.26]);
  box.add(chip(0.05, 0.012, 0.06), T.window, [-0.655, 0.557, 0.0], [0, 0, 0.26]);
  // Twin conduits up the rear of the left side
  for (const z of [-0.3, -0.37]) box.pipe([[-0.63, 0.04, z], [-0.665, 0.12, z], [-0.665, 0.42, z], [-0.6, 0.6, z], [-0.46, 0.76, z], [-0.38, 0.77, z]], 0.026, z < -0.33 ? RUBBER : S.brass, 8);
}

function roof(b: ModelBuilder): void {
  const box = new Rig(b, 'roof');
  // Front: dark deck plate with stencil, perforated corner and lifting eyes
  box.add(tile([[-0.38, 0.1], [-0.33, 0.05], [-0.02, 0.05], [0.02, 0.1], [0.02, 0.42], [-0.05, 0.49], [-0.31, 0.49], [-0.38, 0.42]], 0.05, 0.014), S.gunmetal, [0, 0.765, 0]);
  paintNumber(box, NUMBER, 0.25);
  // Underline: turns with the number, or it would stand beside it like one more stroke
  box.on('sign').add(chip(0.24, 0.008, 0.018), T.mark, [-0.18, 0.792, 0.445]);
  for (let i = 0; i < 8; i++) box.add(rod(0.014, 0.008, 6), T.black, [-0.3 + (i % 4) * 0.045, 0.792, 0.105 + (i > 3 ? 0.042 : 0)]);
  for (const [x, z] of [[-0.345, 0.12], [-0.345, 0.4], [-0.015, 0.4], [-0.015, 0.12]] as const) box.add(rod(0.014, 0.014, 6), T.pale, [x, 0.794, z]);
  // Louvres between deck and portal lip on the right
  vent(box, [0.235, 0.76, 0.385], 0.32, 0.17, 4, [0, 0, 0], S.steel);

  // Portal roof lip: seams and studs behind the front edge
  for (const x of [-0.41, 0.41]) box.add(rod(0.013, 0.014, 6), S.gunmetal, [x, 0.75, 0.42]);
  box.add(chip(0.86, 0.008, 0.01), S.gunmetal, [0, 0.747, 0.335]);

  // Fan in a fat pale ring
  const gear = box.on('gear');
  const fan: Vec3 = [0.235, 0.775, 0.06];
  gear.add(lathe([[0.215, -0.02], [0.222, 0.03], [0.205, 0.062], [0.172, 0.062], [0.155, 0.03], [0.155, 0]], 28, true), T.pale, fan);
  box.add(rod(0.16, 0.01, 24), T.black, [fan[0], 0.776, fan[2]]);
  radial(4, Math.PI / 4, (a) => gear.add(block(0.045, 0.03, 0.05, { bevel: 0.01 }), S.gunmetal, [fan[0] + Math.sin(a) * 0.215, 0.812, fan[2] + Math.cos(a) * 0.215], [0, a, 0]));
  fanBlades(box.on('fan'), [fan[0], 0.76, fan[2]], 0.155, 4, S.steel);
  box.on('fan').add(rod(0.035, 0.03, 10, 0.026), ORANGE, [fan[0], 0.838, fan[2]]);

  // Heat stack: pale drum, rubber lip, amber glow. Slides down flush when the depot is lowered
  const stack = box.on('stack');
  const sx = -0.23;
  const sz = -0.27;
  stack.add(lathe([[0.15, 0.6], [0.165, 0.79], [0.165, 0.86], [0.15, 0.885]], 24, true), T.pale, [sx, 0, sz]);
  stack.add(lathe([[0.15, 0.88], [0.168, 0.895], [0.168, 0.945], [0.15, 0.965], [0.115, 0.965], [0.098, 0.945], [0.092, 0.9], [0.092, 0.85]], 24, true), RUBBER, [sx, 0, sz]);
  stack.add(rod(0.1, 0.01, 20), AMBER, [sx, 0.862, sz]);
  // Damper plate that opens and closes over the glow
  const valve = box.on('valve');
  valve.add(cylinder(0.086, 0.086, 0.014, 20, 0.004), S.steel, [sx, 0.915, sz]);
  valve.add(cylinder(0.01, 0.01, 0.18, 6, 0), S.gunmetal, [sx, 0.918, sz], [Math.PI / 2, 0, 0]);
  valve.add(chip(0.13, 0.01, 0.014), ORANGE, [sx, 0.924, sz]);
  radial(6, 0, (a) => stack.add(block(0.03, 0.06, 0.02, { bevel: 0.006 }), S.gunmetal, [sx + Math.sin(a) * 0.166, 0.825, sz + Math.cos(a) * 0.166], [0, a, 0]));
  box.add(lathe([[0.2, 0.735], [0.2, 0.765], [0.185, 0.78], [0.17, 0.78], [0.17, 0.74]], 24, true), S.gunmetal, [sx, 0, sz]);

  // Rear right: pump block and hose to the stack
  box.add(slab(0.3, 0.05, 0.26, 0.05, 0.014), S.gunmetal, [0.225, 0.765, -0.33]);
  gear.add(block(0.13, 0.05, 0.2, { bevel: 0.016 }), T.pale, [0.29, 0.8, -0.33]);
  gear.add(chip(0.07, 0.01, 0.12), T.black, [0.29, 0.826, -0.33]);
  for (let i = 0; i < 3; i++) gear.add(chip(0.08, 0.014, 0.018), S.steel, [0.29, 0.83, -0.37 + i * 0.04]);
  gear.add(cylinder(0.04, 0.04, 0.05, 12), S.brass, [0.15, 0.815, -0.27]);
  gear.pipe([[0.15, 0.82, -0.27], [0.15, 0.845, -0.3], [0.1, 0.84, -0.38], [0.0, 0.8, -0.4], [-0.1, 0.78, -0.36]], 0.018, RUBBER, 6);
  // Spine seam and lifting eyes
  box.add(block(0.06, 0.03, 0.4, { bevel: 0.01 }), S.gunmetal, [-0.035, 0.782, -0.13]);
  for (const x of [-0.4, 0.4]) for (const z of [0.0, -0.46]) {
    box.add(plate(cut(0.07, 0.05, 0.015), 0.018, 0.004), S.hazard, [x, 0.785, z], [0, Math.PI / 2, 0]);
  }
  bolts(box, [0, 0.772, -0.005], 0.7, 0.16, 0.012, T.pale);
}
