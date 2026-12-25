import { cylinder, lathe, ModelBuilder, plate, ring, S, TAU, tint, type AnimState, type Model, type Poses, type Vec3 } from '../../../kit';
import { arcBlock, arcSweep, crash, footing, jitter, jointedPipe, L, lightBar, ramped, slotCap } from './labParts';
import { antenna, blink, box, chip, hazard, radial, Rig, rod, slab, T, tipToward, vent } from './parts';

/** Yaw of the first pylon; the others follow at thirds of a turn. */
const FIRST = 0.6;
const THIRD = TAU / 3;
const FLAT: Vec3 = [0, -Math.PI / 2, 0];
const PYLONS = ['pylonA', 'pylonB', 'pylonC'] as const;
const PETALS = ['petalA', 'petalB', 'petalC'] as const;
/** Knee of a pylon and hinge of an iris petal, as [distance from the axis, height]. */
const KNEE = [0.76, 0.84] as const;
const HINGE = [0.31, 0.815] as const;
const CROWN = 2.44;

/** Three greys: the blades stay the darkest shapes of the base, but no longer black, and the ring round their feet is the palest. */
const CASE = tint(S.hull, 0x5b636d, { metal: 0.35, rough: 0.55 });
const SHADE = tint(S.hull, 0x959da6, { metal: 0.35, rough: 0.5 });
const BONE = tint(S.hull, 0xd4d8da, { metal: 0.12, rough: 0.6, wear: 0.3 });
/** Lit windows, seen from the game camera. */
const PANE = tint(S.lightBlue, 0x6fd2ff, { glow: 1 });
/** Light slices of the trainee in the shaft, and the scan beams. */
const HOLO = tint(S.lightBlue, 0x48c0ff, { glow: 1.7 });

/** Three dark pylons lean together over a training shaft and carry a sensor blade that never stops turning. */
export function ghostAcademy(): Model {
  const b = new ModelBuilder();
  const at = (a: number, [d, y]: readonly [number, number]): Vec3 => [Math.sin(a) * d, y, Math.cos(a) * d];
  b.part('body').part('hoopA', [0, 1.5, 0]).part('hoopB', [0, 1.86, 0]).part('crown', [0, CROWN, 0]).part('blade', [0, CROWN, 0], 'crown')
    .part('lamps', [0, CROWN, 0], 'crown').part('ghostA', [0, 0.85, 0]).part('ghostB', [0, 0.85, 0]).part('beams', [0, 1.2, 0]).part('seep', [0, 0.3, 0]).part('slits', [0, 0.785, 0]);
  PYLONS.forEach((name, i) => b.part(name, at(FIRST + i * THIRD, KNEE)));
  PETALS.forEach((name, i) => b.part(name, at(FIRST + (i + 0.5) * THIRD, HINGE)));
  const r = new Rig(b, 'body');

  base(r);
  shaft(r);
  for (let i = 0; i < 3; i++) {
    pylon(r.frame([0, 0, 0], FIRST + i * THIRD), PYLONS[i]);
    ramp(r.frame([0, 0, 0], FIRST + (i + 0.5) * THIRD));
  }
  crown(r.on('crown'));
  trainee(r);

  // Scan hoops: dark casing outside, cold lining inside
  for (const [part, y, k] of [['hoopA', 1.5, 1], ['hoopB', 1.86, 0.92]] as const) {
    const h = r.on(part);
    h.add(lathe([[0.27 * k, y - 0.045], [0.33 * k, y - 0.045], [0.355 * k, y - 0.02], [0.355 * k, y + 0.02], [0.33 * k, y + 0.045], [0.27 * k, y + 0.045]], 24, true), SHADE);
    h.add(lathe([[0.268 * k, y + 0.04], [0.262 * k, y + 0.03], [0.262 * k, y - 0.03], [0.268 * k, y - 0.04]], 24, true), L.cold);
    radial(6, 0.2, (a, i) => {
      const f = h.frame([0, 0, 0], a);
      f.add(box(i % 2 ? 0.1 : 0.15, 0.115, 0.07, { bevel: 0.015 }), i % 2 ? CASE : S.armorDark, [0, y, 0.335 * k]);
    });
  }

  // Data bunker behind the ring, with a rack of whip aerials
  const m = r.frame([1.08, 0, -0.52], 2.05);
  m.add(box(0.44, 0.34, 0.3, { bevel: 0.045, taper: [0.8, 0.62] }), CASE, [0, 0.17, 0]);
  m.add(box(0.2, 0.03, 0.12, { bevel: 0.01 }), S.armorDark, [0, 0.345, 0]);
  lightBar(m, [0, 0.17, 0.125], 0.24, 0.018, L.cold, [-0.33, 0, 0]);
  for (const [x, h] of [[-0.12, 0.5], [0, 0.72], [0.12, 0.4]] as const) m.add(rod(0.012, h, 5, 0.005), S.steel, [x, 0.34 + h / 2, -0.03]);

  // Gas flasks on the front left, aerials on the galleries
  for (const [x, z, h] of [[-1.22, 0.55, 0.52], [-1.07, 0.77, 0.38]] as const) {
    const f = r.frame([x, 0, z]);
    f.add(cylinder(0.11, 0.12, h, 14), CASE, [0, h / 2, 0]);
    f.add(lathe([[0.112, h * 0.5], [0.12, h * 0.52], [0.12, h * 0.68], [0.112, h * 0.7]], 14, true), SHADE);
    slotCap(f, h - 0.01, 0.105, 0.1, L.cold);
    f.add(chip(0.05, h * 0.3, 0.012), S.armorDark, [0, h * 0.26, 0.118]);
  }
  antenna(r, [-0.66, 0.6, -0.92], 0.5, L.cold);
  antenna(r, [1.0, 0.44, 0.34], 0.4);

  return b.build({ height: 2.62, radius: 1.6 }, animate);
}

function animate(p: Poses, s: AnimState): void {
  const w = s.busy;
  const t = s.time;
  const hurt = Math.max(0, 0.5 - s.health) * 2;

  // The blade turns without a sound; during a lesson it also hunts back and forth
  p.blade.ry = t * 0.42 + w * 0.8 * Math.sin(t * 1.15);
  p.blade.rx = hurt * 0.06 * Math.sin(t * 0.42);
  p.crown.y = -0.02 * hurt;
  p.lamps.y = blink(t, 2.6, 0.4, s.seed) ? 0 : -0.05;

  // Hoops float at rest and sweep the whole trainee at work
  p.hoopA.y = 0.03 * Math.sin(t * 0.9) * (1 - w) + w * (-0.33 + 0.2 * Math.sin(t * 1.9));
  p.hoopB.y = 0.03 * Math.sin(t * 0.9 + 1.2) * (1 - w) + w * (0.02 + 0.2 * Math.sin(t * 1.9 + 2.2));
  p.hoopA.ry = t * 0.3;
  p.hoopB.ry = -t * 0.4;
  p.hoopA.rx = 0.03 * Math.sin(t * 0.7) + hurt * 0.12;
  p.hoopB.rz = 0.03 * Math.sin(t * 0.6 + 2) - hurt * 0.1;

  // Light seeps out of the floor slits, slowly swelling
  p.seep.y = -0.012 + 0.012 * Math.sin(t * 0.8 + s.seed) + 0.012 * w;

  // Iris: shut but for a hairline; opens like a flower
  const open = ramped(w, 0.1, 0.8);
  for (let i = 0; i < 3; i++) petal(p, i, 0.03 + 0.02 * Math.sin(t * 0.8 + i * 2.1) * (1 - w) + 1.35 * open);

  p.slits.sx = p.slits.sz = Math.max(0.001, 1 - open * 1.5);

  // The trainee: rises out of the shaft, turns, and every few seconds the cloak takes hold and lets go again
  const up = ramped(w, 0.35, 1);
  const veil = 0.5 + 0.5 * Math.sin(t * 1.5 - 2.4);
  const flicker = veil > 0.72 ? (jitter(Math.floor(t * 20)) < (veil - 0.72) * 3.4 ? 0.001 : 0.8) : 1;
  const shift = veil > 0.55 ? (veil - 0.55) * 0.16 : 0;
  p.ghostA.y = p.ghostB.y = -0.75 * (1 - up);
  p.ghostA.ry = p.ghostB.ry = 0.5 * Math.sin(t * 0.6);
  p.ghostA.x = shift * Math.sin(t * 17);
  p.ghostB.x = -shift * Math.sin(t * 17 + 1);
  const seen = up < 0.02 ? 0.001 : flicker;
  p.ghostA.sx = p.ghostA.sz = p.ghostA.sy = up < 0.02 ? 0.001 : 1;
  p.ghostB.sx = p.ghostB.sz = p.ghostB.sy = seen;
  if (veil > 0.93) p.ghostA.sx = p.ghostA.sz = p.ghostA.sy = 0.001;
  p.beams.sx = p.beams.sy = p.beams.sz = up > 0.9 && jitter(Math.floor(t * 16) + 5) > 0.12 ? 1 : 0.001;

  if (s.build < 1) {
    // Hoops wait for the pylons, the crown for their tips
    const hung = 0.001 + ramped(s.build, 0.84, 0.9);
    p.hoopA.sx = p.hoopA.sy = p.hoopA.sz = p.hoopB.sx = p.hoopB.sy = p.hoopB.sz = hung;
    p.crown.sx = p.crown.sy = p.crown.sz = 0.001 + ramped(s.build, 0.94, 0.95);
  }
  if (s.death > 0) {
    const d = s.death;
    p.ghostA.sx = p.ghostA.sy = p.ghostA.sz = p.ghostB.sx = p.ghostB.sy = p.ghostB.sz = p.beams.sx = p.beams.sy = p.beams.sz = 0.001;
    // Hoops lose their field first, the crown follows them down, the pylons fall apart like a tripod
    const field = crash(d, 0.05, 0.32);
    p.hoopA.y = -0.6 * field;
    p.hoopB.y = -0.82 * crash(d, 0.1, 0.42);
    p.hoopA.rx = 0.12 * field;
    p.hoopB.rz = 0.2 * field;
    const fall = crash(d, 0.28, 0.66);
    p.slits.sx = p.slits.sz = 0.001;
    p.crown.y = -1.36 * fall;
    p.crown.rx = 0.34 * fall;
    p.crown.rz = 0.24 * fall;
    p.lamps.y = -0.05;
    p.seep.y = jitter(Math.floor(d * 22)) < 0.6 - d ? 0 : -0.06;
    for (let i = 0; i < 3; i++) {
      const a = FIRST + i * THIRD;
      tipToward(p[PYLONS[i]], Math.sin(a + 0.35), Math.cos(a + 0.35), (0.5 + 0.22 * i) * crash(d, 0.26 + i * 0.07, 0.8 + i * 0.1));
      petal(p, i, 0.5 * field);
    }
  }
}

function petal(p: Poses, i: number, angle: number): void {
  const a = FIRST + (i + 0.5) * THIRD;
  tipToward(p[PETALS[i]], Math.sin(a), Math.cos(a), angle);
}

/** Dark ring that ties the three tips together, with the hub and the long one-sided sensor blade on it. */
function crown(r: Rig): void {
  const y = CROWN;
  radial(6, FIRST, (a, i) => {
    r.add(arcBlock(0.4, i % 2 ? 0.5 : 0.53, y - 0.035, y + (i % 2 ? 0.035 : 0.05), a - 0.5, a + 0.5, 3, 0.016), i % 2 ? SHADE : CASE);
  });
  radial(3, FIRST, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.05, 0.05, 0.36, { bevel: 0.012 }), S.steel, [0, y + 0.005, 0.24]);
    r.on('lamps').frame([0, 0, 0], a + THIRD / 2).add(rod(0.022, 0.05, 8, 0.012), L.cold, [0, y + 0.055, 0.45]);
  });
  r.add(lathe([[0.1, y - 0.09], [0.13, y - 0.05], [0.13, y + 0.04], [0.09, y + 0.07]], 12, true), S.gunmetal);
  r.add(rod(0.07, 0.03, 10, 0.05), L.cold, [0, y - 0.1, 0]);

  const b = r.on('blade');
  const top: Vec3 = [-Math.PI / 2, 0, 0];
  b.add(cylinder(0.11, 0.125, 0.07, 12, 0.014), S.steel, [0, y + 0.085, 0]);
  // Outline seen from above: a scythe toward +X, straight leading edge, notched back, stub on the far side
  b.add(plate([[-0.34, -0.11], [-0.12, -0.15], [0.16, -0.15], [0.5, -0.12], [1.06, 0.035], [1.1, 0.075], [0.62, 0.09], [0.56, 0.13], [0.2, 0.17], [-0.1, 0.16], [-0.34, 0.1]], 0.055, 0.016), T.pale, [0, y + 0.13, 0], top);
  b.add(plate([[0.17, -0.1], [0.48, -0.075], [0.84, 0.02], [0.6, 0.045], [0.5, 0.085], [0.17, 0.115]], 0.024, 0.008), S.armor, [0, y + 0.165, 0], top);
  b.add(plate([[0.14, -0.168], [0.5, -0.138], [1.1, 0.025], [1.09, 0.045], [0.5, -0.112], [0.14, -0.142]], 0.03, 0.004), L.cold, [0, y + 0.13, 0], top);
  b.add(box(0.2, 0.1, 0.24, { bevel: 0.025, taper: [0.8, 0.8] }), S.gunmetal, [-0.25, y + 0.15, 0]);
  b.add(cylinder(0.075, 0.09, 0.05, 12, 0.012), CASE, [0, y + 0.175, 0]);
  b.add(rod(0.032, 0.02, 8), L.cold, [0, y + 0.2, 0]);
  for (let i = 0; i < 4; i++) b.add(chip(0.016, 0.008, 0.1 - i * 0.014), S.gunmetal, [0.26 + i * 0.08, y + 0.18, -0.008 - i * 0.003]);
}

/** Figure of light in the shaft: a soldier with a long rifle in thin slices, every other one on its own part. */
function trainee(r: Rig): void {
  const y0 = 0.84;
  const step = 0.038;
  for (let i = 0; i < 22; i++) {
    const f = r.on(i % 2 ? 'ghostB' : 'ghostA');
    const y = y0 + i * step;
    if (i < 10) {
      // Legs: hips are at slice ten
      const k = i / 10;
      for (const s of [1, -1]) f.add(chip(0.06 + 0.02 * k, 0.018, i < 1 ? 0.12 : 0.07), HOLO, [(0.075 - 0.03 * k) * s, y, i < 1 ? 0.02 : 0]);
    } else if (i < 18) {
      const k = (i - 10) / 7;
      f.add(chip(0.15 + 0.12 * Math.sin(k * 1.7), 0.018, 0.09 + 0.03 * k), HOLO, [0, y, 0]);
    } else f.add(chip(i === 21 ? 0.06 : 0.1, 0.018, i === 21 ? 0.07 : 0.1), HOLO, [0, y + 0.012, 0.01]);
  }
  r.on('ghostA').add(chip(0.022, 0.035, 0.56), HOLO, [0.06, y0 + 14 * step, 0.17], [0.32, -0.35, 0]);
  // Beams from the emitter rails
  radial(3, FIRST, (a) => r.on('beams').frame([0, 0, 0], a).add(rod(0.0055, 0.78, 4), HOLO, [0, 1.55, 0.21], [0.57, 0, 0]));
}

/** Segmented ring main standing on three pads, over a grated floor. */
function base(r: Rig): void {
  r.add(rod(0.98, 0.05, 28), S.frame, [0, 0.025, 0]);
  radial(18, 0, (a) => r.frame([0, 0, 0], a).add(chip(0.03, 0.03, 0.44), SHADE, [0, 0.06, 0.7]));
  r.on('seep').add(lathe([[0.86, 0.066], [0.8, 0.066]], 36), L.cold);
  r.add(lathe([[1.12, 0.2], [1.12, 0.42], [1.05, 0.47], [0.95, 0.47], [0.89, 0.42], [0.89, 0.2]], 48, true), S.frame);
  // Eighteen sleeves; every third one is a raised coupling
  const pitch = TAU / 18;
  radial(18, FIRST, (a, i) => {
    const wide = i % 3 === 0;
    const half = pitch * (wide ? 0.28 : 0.44);
    const o = wide ? 0.03 : 0;
    r.add(arcSweep([[1.1 + o, 0.15 - o], [1.16 + o, 0.22], [1.16 + o, 0.38], [1.08 + o * 0.6, 0.49 + o], [0.94 - o * 0.6, 0.49 + o], [0.87 - o, 0.4], [0.87 - o, 0.2], [0.92, 0.15 - o]], a - half, a + half, wide ? 2 : 3), wide ? S.armor : BONE);
    if (!wide) {
      const f = r.frame([0, 0, 0], a);
      f.add(chip(0.2, 0.018, 0.055), S.gunmetal, [0, 0.492, 1.01]);
      f.add(chip(0.24, 0.085, 0.012), PANE, [0, 0.31, 1.158]);
    }
  });
  // Slits in the outer wall that light seeps out of
  for (const a of [-0.02, 0.98, -1.08, 2.0]) {
    r.add(arcBlock(1.13, 1.19, 0.24, 0.35, a - 0.15, a + 0.15, 3, 0.012), S.gunmetal);
    r.add(arcBlock(1.17, 1.2, 0.282, 0.306, a - 0.12, a + 0.12, 3, 0.004), L.cold);
  }
  for (let i = 0; i < 3; i++) {
    const a = FIRST + (i + 0.5) * THIRD;
    footing(r.frame([Math.sin(a) * 1.06, 0, Math.cos(a) * 1.06]), 0.26, 0.16, SHADE, 18);
  }
}

/** Training shaft in the middle: thick collar, lit walls and an iris of three petals. */
function shaft(r: Rig): void {
  r.add(lathe([[0.52, 0], [0.52, 0.12], [0.46, 0.18], [0.44, 0.18], [0.44, 0.5]], 24, true), CASE);
  r.add(lathe([[0.46, 0.48], [0.5, 0.52], [0.5, 0.66], [0.47, 0.7]], 24, true), SHADE);
  r.add(lathe([[0.47, 0.7], [0.47, 0.76], [0.44, 0.8], [0.36, 0.82], [0.32, 0.8], [0.3, 0.7], [0.3, 0.4]], 24, true), CASE);
  r.add(lathe([[0.298, 0.56], [0.294, 0.57], [0.294, 0.72], [0.298, 0.73]].reverse() as [number, number][], 24, true), L.coldSoft);
  r.add(rod(0.3, 0.02, 20), S.gunmetal, [0, 0.62, 0]);
  for (const [a, b] of [[0.27, 0.24], [0.17, 0.155]] as const) r.add(lathe([[a, 0.634], [b, 0.634]], 24), L.cold);
  // Light under the closed iris; it withdraws when the petals open
  r.on('slits').add(rod(0.295, 0.01, 20), L.cold, [0, 0.785, 0]);
  radial(12, 0.13, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.1, 0.05, 0.13, { bevel: 0.014 }), i % 2 ? SHADE : S.gunmetal, [0, 0.805, 0.4], [0.1, 0, 0]);
    f.add(chip(0.05, 0.24, 0.02), T.black, [0, 0.34, 0.442]);
    if (i % 2) f.add(chip(0.012, 0.2, 0.014), L.cold, [0, 0.34, 0.45]);
  });
  PETALS.forEach((name, i) => {
    // Sector with its point at the axis; local +Z is the hinge side
    const f = r.on(name).frame([0, 0, 0], FIRST + (i + 0.5) * THIRD);
    const e = Math.PI / 3 - 0.05;
    const rim = (a: number, d: number): [number, number] => [Math.sin(a) * d, -Math.cos(a) * d];
    f.add(plate([[0, -0.022], rim(e, 0.3), rim(e * 0.5, 0.3), rim(0, 0.3), rim(-e * 0.5, 0.3), rim(-e, 0.3)].reverse() as [number, number][], 0.035, 0.01), SHADE, [0, 0.815, 0], [-Math.PI / 2, 0, 0]);
    f.add(plate([[0, -0.09], rim(e * 0.72, 0.25), rim(-e * 0.72, 0.25)].reverse() as [number, number][], 0.02, 0.006), S.armor, [0, 0.838, 0], [-Math.PI / 2, 0, 0]);
    f.add(chip(0.07, 0.02, 0.03), S.gunmetal, [0, 0.852, 0.2]);
    f.add(rod(0.022, 0.2, 8), S.steel, [0, HINGE[1], HINGE[0]], [0, 0, Math.PI / 2]);
  });
}

/** One pylon: a boot on the ground, a slanted shank and a tall blade whose inner edge carries the field emitter. */
function pylon(foot: Rig, part: string): void {
  let r = foot;
  const side = (outline: ReadonlyArray<readonly [number, number]>, w: number, bevel = 0.02): ReturnType<typeof plate> => plate(outline, w, bevel);
  // Boot and shank
  r.add(side([[0.98, 0], [1.34, 0], [1.37, 0.05], [1.36, 0.26], [1.29, 0.4], [0.9, 0.92], [0.72, 0.98], [0.62, 0.92], [0.62, 0.7], [0.88, 0.42]], 0.27, 0.028), SHADE, [0, 0, 0], FLAT);
  r.add(side([[1.1, 0], [1.375, 0], [1.38, 0.13], [1.3, 0.17], [1.1, 0.17]], 0.35, 0.025), CASE, [0, 0, 0], FLAT);
  // Team plate down the front of the shank, framed by a dark lip
  const shank: Vec3 = [Math.atan2(0.52, 0.39), 0, 0];
  r.add(slab(0.21, 0.05, 0.56, 0.04, 0.018), S.armor, [0, 0.672, 1.112], shank);
  r.add(chip(0.08, 0.02, 0.3), S.gunmetal, [0, 0.665, 1.144], shank);
  for (const y of [-0.08, 0, 0.08]) r.add(chip(0.075, 0.016, 0.02), T.pale, [0, 0.66 - y, 1.15 + y * 0.75], shank);
  for (const s of [1, -1]) {
    r.add(side([[0.8, 0.62], [1.1, 0.28], [1.16, 0.32], [0.88, 0.7]], 0.02, 0.004), S.hazard, [0.137 * s, 0, 0], FLAT);
    for (let i = 0; i < 4; i++) r.add(chip(0.008, 0.075, 0.03), T.black, [0.149 * s, 0.61 - i * 0.082, 0.88 + i * 0.075], [-0.1, 0, 0]);
    r.add(cylinder(0.055, 0.055, 0.03, 10, 0.008), S.steel, [0.145 * s, 0.83, 0.76], [0, 0, Math.PI / 2]);
    
    r.add(chip(0.02, 0.11, 0.05), T.pale, [0.18 * s, 0.085, 1.2]);
  }
  lightBar(r, [0, 0.1, 1.383], 0.14, 0.018, L.cold);

  r = foot.on(part);
  // Blade: black skin over a dark emitter rail that runs on up past it to a thin hooked tip
  r.add(side([[0.6, 0.84], [0.94, 0.84], [0.95, 0.93], [0.672, 2.02], [0.6, 2.1], [0.5, 2.1], [0.47, 2.04], [0.47, 1.04]], 0.24, 0.03), CASE, [0, 0, 0], FLAT);
  r.add(side([[0.52, 0.96], [0.52, 2.2], [0.41, 2.2], [0.4, 1.1]], 0.15, 0.015), S.gunmetal, [0, 0, 0], FLAT);
  r.add(side([[0.375, 2.04], [0.46, 2.0], [0.655, 1.98], [0.68, 2.03], [0.625, 2.26], [0.55, 2.4], [0.44, 2.46], [0.385, 2.42]], 0.17, 0.028), SHADE, [0, 0, 0], FLAT);
  r.add(side([[0.45, 2.1], [0.61, 2.08], [0.575, 2.24], [0.5, 2.34], [0.45, 2.34]], 0.2, 0.012), S.armor, [0, 0, 0], FLAT);
  r.add(side([[0.46, 1.99], [0.69, 1.96], [0.672, 2.04], [0.46, 2.07]], 0.27, 0.018), CASE, [0, 0, 0], FLAT);
  r.add(box(0.08, 0.62, 0.02, { bevel: 0.008 }), S.gunmetal, [0, 1.76, 0.405]);
  r.add(chip(0.03, 0.54, 0.016), L.cold, [0, 1.76, 0.396]);
  for (const y of [1.52, 1.64, 1.88, 2.0]) r.add(chip(0.1, 0.014, 0.03), S.steel, [0, y, 0.398]);
  // Team-coloured cheek armour with an equipment pod on each side
  r.add(side([[0.54, 0.98], [0.88, 0.98], [0.9, 1.03], [0.79, 1.44], [0.72, 1.5], [0.56, 1.52]], 0.31, 0.02), S.armor, [0, 0, 0], FLAT);
  for (const s of [1, -1]) {
    r.add(side([[0.62, 1.08], [0.76, 1.06], [0.73, 1.36], [0.64, 1.38]], 0.05, 0.015), SHADE, [0.165 * s, 0, 0], FLAT);
    r.add(chip(0.012, 0.16, 0.03), T.black, [0.19 * s, 1.2, 0.69], [-0.1, 0, 0]);
    r.add(side([[0.55, 1.62], [0.69, 1.62], [0.62, 1.92], [0.55, 1.94]], 0.018, 0.004), SHADE, [0.124 * s, 0, 0], FLAT);
    r.add(chip(0.012, 0.016, 0.16), L.cold, [0.122 * s, 1.565, 0.61]);
  }
  // Outer spine: seams, a recessed ladder slot and a sight aperture under the crown
  const lean = -0.252;
  const spine = (y: number, out = 0): Vec3 => [0, y, 0.95 - (y - 0.93) * 0.2568 + out];
  r.add(box(0.09, 0.42, 0.03, { bevel: 0.01 }), S.gunmetal, spine(1.27, 0.002), [lean, 0, 0]);
  for (let i = 0; i < 6; i++) r.add(chip(0.075, 0.014, 0.02), S.steel, spine(1.12 + i * 0.06, 0.02), [lean, 0, 0]);
  r.add(box(0.15, 0.3, 0.02, { bevel: 0.008 }), S.armor, spine(1.7, 0), [lean, 0, 0]);
  r.add(chip(0.07, 0.24, 0.014), PANE, spine(1.7, 0.012), [lean, 0, 0]);
  r.add(cylinder(0.045, 0.045, 0.03, 10, 0.008), S.gunmetal, spine(1.96, -0.01), [Math.PI / 2 + lean, 0, 0]);
  r.add(rod(0.026, 0.02, 8), L.cold, spine(1.96, 0.008), [Math.PI / 2 + lean, 0, 0]);
  r = foot;
  // Struts that tilt the blade: a ram from the silo wall to the knee, cables beside it
  r.add(cylinder(0.05, 0.05, 0.28, 10), S.steel, [0, 0.5, 0.56], [0.55, 0, 0]);
  r.add(cylinder(0.032, 0.032, 0.32, 10), T.chrome, [0, 0.72, 0.68], [0.55, 0, 0]);
  for (const s of [1, -1]) jointedPipe(r, [[0.1 * s, 0.16, 0.96], [0.12 * s, 0.32, 0.72], [0.09 * s, 0.3, 0.48]], 0.03, 7, { segments: 7 });
}

/** Armoured gallery from the ring up to the silo head, with a door block at its foot. */
function ramp(r: Rig): void {
  const tilt = 0.52;
  const on = (d: number, up: number): Vec3 => [0, 0.61 - d * Math.sin(tilt) + up * Math.cos(tilt), 0.74 + d * Math.cos(tilt) + up * Math.sin(tilt)];
  r.add(plate([[-0.25, -0.27], [0.25, -0.27], [0.18, 0.3], [-0.18, 0.3]], 0.16, 0.02), CASE, on(0, -0.07), [-Math.PI / 2 + tilt, 0, 0]);
  r.add(plate([[-0.235, -0.24], [0.235, -0.24], [0.235, -0.16], [0.155, 0.27], [-0.155, 0.27], [-0.235, -0.16]], 0.06, 0.018), S.armor, on(0, 0.03), [-Math.PI / 2 + tilt, 0, 0]);
  for (const s of [1, -1]) {
    r.add(box(0.055, 0.1, 0.52, { bevel: 0.016 }), SHADE, [0.232 * s, on(0, 0.0)[1], on(0, 0.0)[2]], [tilt, -0.13 * s, 0]);
    r.add(rod(0.014, 0.02, 6), T.pale, [0.18 * s, on(-0.16, 0.065)[1] - 0.17, on(0.17, 0.065)[2]], [tilt, 0, 0]);
  }
  // Target marking: ring and four ticks
  r.add(ring(0.085, 0.009, 18, 4), T.mark, on(0.02, 0.062), [tilt, 0, 0], false, [1, 0.6, 1]);
  for (const s of [1, -1]) {
    r.add(chip(0.05, 0.01, 0.014), T.mark, [0.085 * s, ...on(0.02, 0.064).slice(1)] as unknown as Vec3, [tilt, 0, 0]);
    r.add(chip(0.014, 0.01, 0.05), T.mark, on(0.02 + 0.085 * s, 0.064), [tilt, 0, 0]);
  }
  r.add(box(0.4, 0.05, 0.1, { bevel: 0.015 }), SHADE, on(-0.27, 0.05), [tilt, 0, 0]);

  // Door block over the ring
  r.add(box(0.46, 0.5, 0.36, { bevel: 0.05, taper: [0.84, 0.7], shear: [0, -0.04] }), CASE, [0, 0.35, 1.12]);
  r.add(box(0.3, 0.05, 0.18, { bevel: 0.015 }), CASE, [0, 0.605, 1.08]);
  r.add(chip(0.24, 0.016, 0.02), L.cold, on(0.27, 0.08), [tilt, 0, 0]);
  r.add(box(0.26, 0.3, 0.05, { bevel: 0.016 }), S.gunmetal, [0, 0.27, 1.3], [-0.12, 0, 0]);
  r.add(box(0.2, 0.22, 0.03, { bevel: 0.01 }), T.mid, [0, 0.25, 1.325], [-0.12, 0, 0]);
  r.add(chip(0.012, 0.2, 0.01), T.black, [0, 0.25, 1.342], [-0.12, 0, 0]);
  r.add(chip(0.2, 0.05, 0.02), PANE, [0, 0.445, 1.298], [-0.12, 0, 0]);
  hazard(r, [0, 0.115, 1.33], 0.26, 0.06);
  for (const s of [1, -1]) vent(r, [0.13 * s, 0.632, 1.08], 0.08, 0.12, 3, [0, 0, 0], S.gunmetal);
  // Side buttresses with a status light
  for (const s of [1, -1]) {
    r.add(box(0.05, 0.36, 0.12, { bevel: 0.016, taper: [0.8, 0.7] }), CASE, [0.225 * s, 0.3, 1.17]);
    r.add(chip(0.012, 0.09, 0.016), L.cold, [0.245 * s, 0.4, 1.17]);
  }
}
