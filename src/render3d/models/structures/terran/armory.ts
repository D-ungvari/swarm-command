import { cylinder, lathe, ModelBuilder, plate, S, smooth, tint, type AnimState, type Model, type Poses, type Vec3 } from '../../../kit';
import { arcSweep, crash, footing, frac, jitter, jointedPipe, L, ramped, roundLamp, slotCap } from './labParts';
import { antenna, blink, bolts, box, chip, fanBlades, fanWell, hazard, loft, radial, Rig, rod, slab, T, tipToward, vent } from './parts';

/** Middle of the anvil, and the bearing of the hammer: the arm reaches from one to the other. */
const ANVIL: Vec3 = [0.36, 0, 0.06];
const BEARING: Vec3 = [-0.84, 1.08, -0.64];
const YAW = Math.atan2(ANVIL[0] - BEARING[0], ANVIL[2] - BEARING[2]);
const REACH = Math.hypot(ANVIL[0] - BEARING[0], ANVIL[2] - BEARING[2]);
/** Top of the anvil and of the plate that lies on it. */
const TABLE = 0.72;
const PLATE = 0.86;
/** The hammer is modelled this far above its place, so that no shadow of it is baked into the anvil. */
const UP = 1;
/** Radians the hammer is raised: waiting, and before a blow. */
const IDLE = 0.33;
const RAISED = 0.5;
/** Seconds between two blows, and the share of that time after which it lands. */
const BEAT = 2.1;
const LANDS = 0.8;

const HOT = tint(S.bile, 0xf0701c, { glow: 0.55 });
/** The same heat where it has begun to cool. */
const COALS = tint(S.bile, 0xb4480e, { glow: 0.4 });
/** Bare forged steel, light enough to keep its shape under the cap. */
const IRON = tint(S.steel, 0x646c75, { metal: 0.6, rough: 0.5 });
const EMBERS = tint(S.lightWarm, 0xffb040, { glow: 3 });

/**
 * Forge: a trip hammer as long as the building beats armour plates on a round anvil. What has been made stands in front of it: plates
 * in a rack on the left, gun barrels in a cradle on the right.
 */
export function armory(): Model {
  const b = new ModelBuilder();
  const head: Vec3 = [ANVIL[0], BEARING[1] + UP, ANVIL[2]];
  b.part('body').part('hammer', [BEARING[0], BEARING[1] + UP, BEARING[2]]).part('head', head, 'hammer').part('plate', [ANVIL[0], TABLE, ANVIL[2]]).part('hot', [ANVIL[0], TABLE, ANVIL[2]], 'plate')
    .part('sparks', [ANVIL[0], PLATE, ANVIL[2]]).part('fan', [0.02, 0.4, -1.1]).part('column', [1.04, 0.1, -0.66]).part('lamps', [0, 0.5, 0]);
  const r = new Rig(b, 'body');

  anvil(r.frame(ANVIL));
  workpiece(r.on('plate').frame(ANVIL, 0.35), r.on('hot').frame(ANVIL, 0.35));
  splinters(r.on('sparks').frame(ANVIL));
  const stand = r.frame([BEARING[0], 0, BEARING[2]], YAW);
  bearing(stand);
  const above = stand.frame([0, UP, 0]);
  hammer(above.on('hammer'), above.on('head'));
  plates(r.frame([-0.72, 0, 0.8], 0.42));
  barrels(r.frame([0.7, 0, 1.17], -0.04));
  backYard(r);

  return b.build({ height: 1.95, radius: 1.6 }, animate);
}

function animate(p: Poses, s: AnimState): void {
  const t = s.time;
  const w = s.busy;
  const hurt = Math.max(0, 0.5 - s.health) * 2;
  const beat = t / BEAT + s.seed;
  const u = frac(beat);

  // At rest the hammer hangs half raised; at work it climbs, stops, and falls
  const rest = IDLE - 0.12 * hurt + 0.012 * Math.sin(t * 0.8 + s.seed * 9);
  const fall = (u - LANDS + 0.07) / 0.07;
  const since = u >= LANDS ? u - LANDS : u + 1 - LANDS;
  const bounce = since < 0.09 ? 0.05 * Math.sin(since / 0.09 * Math.PI) : 0;
  const swing = u >= LANDS || u < 0.02 ? bounce : fall > 0 ? RAISED * (1 - fall * fall) : RAISED * smooth((u - 0.02) / 0.52);
  let raised = (rest * (1 - w) + swing * w) * ramped(s.build, 0.88, 1);
  p.hammer.y = -UP;
  raise(p.hammer, raised);

  // The plate jumps under the blow and is turned a little further while the hammer is up
  const shock = Math.exp(-since * 26) * w;
  const step = Math.floor(beat - LANDS) + smooth((frac(beat - LANDS) - 0.3) / 0.35);
  p.plate.ry = ((step % 6) - 3) * (Math.PI / 3) * w;
  p.plate.y = -0.014 * shock;
  // Glowing metal lies inside the cold plate until there is work
  const heat = smooth(w);
  p.hot.sx = p.hot.sz = 0.9 + 0.1 * heat;
  p.hot.sy = 0.001 + heat;

  const burst = since * BEAT;
  const flying = w > 0.5 && burst < 0.32 ? 1 : 0;
  p.sparks.sx = p.sparks.sz = flying ? 0.55 + 0.95 * smooth(burst / 0.32) : 0.001;
  p.sparks.sy = flying ? 1.1 - 2.4 * burst : 0.001;
  p.sparks.ry = Math.floor(beat - LANDS) * 1.7;

  p.fan.ry = t * 2.2;
  p.lamps.y = blink(t, 1.8, 0.5, s.seed) ? 0 : -0.05;

  if (s.death > 0) {
    const d = s.death;
    // Pressure gone: the hammer comes down, loses its head and rolls off its bearing
    const drop = crash(d, 0, 0.22);
    raised = raised * (1 - drop) - 0.14 * crash(d, 0.3, 0.6);
    raise(p.hammer, raised);
    const off = crash(d, 0.2, 0.55);
    p.head.x = 0.24 * off;
    p.head.z = 0.42 * off;
    p.head.y = -0.2 * off;
    p.head.rx = 0.75 * off;
    p.head.rz = -0.3 * off;
    p.plate.y = 0.1 * Math.sin(drop * Math.PI) - 0.02 * off;
    p.plate.rx = 0.16 * off;
    p.hot.sy = jitter(Math.floor(d * 20)) < 0.5 - d ? heat : 0.001;
    p.sparks.sx = p.sparks.sy = p.sparks.sz = 0.001;
    tipToward(p.column, 0.6, -0.8, 0.5 * crash(d, 0.4, 1));
    p.lamps.y = -0.05;
  }
}

/** Lift the head of the hammer by `angle` over the anvil. */
function raise(joint: Poses[string], angle: number): void {
  tipToward(joint, Math.sin(YAW), Math.cos(YAW), -angle);
}

/** Round anvil block on a sprung foot, with armour in the colour of the side around it. */
function anvil(r: Rig): void {
  r.add(lathe([[0.7, 0], [0.7, 0.13], [0.66, 0.17]], 28, true), L.casingDark);
  r.add(lathe([[0.67, 0.15], [0.68, 0.17], [0.68, 0.21], [0.66, 0.23], [0.5, 0.23]], 28, true), L.orange);
  r.add(lathe([[0.5, 0.2], [0.44, 0.32], [0.44, 0.46], [0.54, 0.56]], 26, true), S.frame);
  radial(12, 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.07, 0.34, 0.07, { bevel: 0.014 }), S.steel, [0, 0.38, 0.5]);
    f.add(chip(0.1, 0.05, 0.02), T.black, [0.11, 0.08, 0.7]);
  });
  // Block: thick steel lip, dark working face
  r.add(lathe([[0.52, 0.5], [0.58, 0.54], [0.62, 0.58], [0.62, 0.68], [0.59, 0.715]], 32, true), T.pale);
  r.add(lathe([[0.59, 0.715], [0.55, 0.725], [0.53, 0.705], [0, 0.705]], 32, true), S.steel);
  radial(8, Math.PI / 8, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.13, 0.06, 0.1, { bevel: 0.014 }), S.gunmetal, [0, 0.695, 0.585], [0.3, 0, 0]);
    r.add(arcSweep([[0.6, 0.59], [0.635, 0.595], [0.635, 0.67], [0.6, 0.675]], a + 0.17, a + Math.PI / 4 - 0.17, 3), S.gunmetal);
  });
  // Sloped shields: open to the back, where the hammer comes in
  for (const [a, half] of [[-0.62, 0.36], [0.26, 0.36], [1.14, 0.36], [2.05, 0.36]] as const) {
    r.add(arcSweep([[0.8, 0.12], [0.84, 0.15], [0.84, 0.27], [0.69, 0.52], [0.65, 0.52], [0.65, 0.47], [0.77, 0.26], [0.77, 0.12]], a - half, a + half, 5), S.armor);
    r.add(arcSweep([[0.845, 0.17], [0.855, 0.18], [0.855, 0.25], [0.845, 0.26]], a - half * 0.8, a + half * 0.8, 4), T.pale);
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.2, 0.03, 0.15, { bevel: 0.01 }), S.armorDark, [0, 0.41, 0.77], [1.03, 0, 0]);
    for (let k = 0; k < 3; k++) f.add(chip(0.15, 0.014, 0.018), S.gunmetal, [0, 0.45 - k * 0.045, 0.762 + k * 0.027], [1.03, 0, 0]);
    f.add(chip(0.05, 0.025, 0.02), L.amber, [0.17, 0.3, 0.832], [1.03, 0, 0]);
  }
}

/** Armour plate on the anvil, painted and cold; at work a glowing one in its place. */
function workpiece(cold: Rig, hot: Rig): void {
  cold.add(loft([[0.7, 0.88, 0.8, 0.2], [0.75, 0.96, 0.88, 0.22], [0.785, 0.93, 0.85, 0.21]]), T.pale);
  cold.add(loft([[0.78, 0.8, 0.72, 0.18], [0.815, 0.78, 0.7, 0.18], [0.835, 0.62, 0.55, 0.15]]), S.hull);
  cold.add(loft([[0.832, 0.5, 0.42, 0.12], [0.85, 0.46, 0.38, 0.11]]), S.armor);
  for (const x of [-0.38, 0.38]) for (const z of [-0.2, 0.2]) cold.add(rod(0.024, 0.03, 6), S.gunmetal, [x * 1.08, 0.79, z]);
  hot.add(loft([[TABLE - 0.02, 0.9, 0.82, 0.2], [0.755, 0.99, 0.91, 0.23], [0.8, 0.95, 0.87, 0.22]]), COALS);
  hot.add(loft([[0.795, 0.84, 0.76, 0.2], [0.83, 0.8, 0.72, 0.19], [0.845, 0.68, 0.6, 0.16]]), COALS);
  hot.add(loft([[0.84, 0.66, 0.58, 0.16], [0.862, 0.6, 0.52, 0.14], [0.87, 0.5, 0.42, 0.12]]), HOT);
  // Scale that breaks off under the blows
  for (let i = 0; i < 9; i++) hot.add(chip(0.04 + jitter(i) * 0.06, 0.008, 0.03 + jitter(i + 9) * 0.04), COALS, [(jitter(i + 3) - 0.5) * 0.6, 0.868, (jitter(i + 5) - 0.5) * 0.5], [0, i, 0]);
}

/** Embers thrown out flat between hammer and plate. */
function splinters(r: Rig): void {
  for (let i = 0; i < 16; i++) {
    const a = i * 0.41 + jitter(i) * 0.2;
    const d = 0.42 + jitter(i + 20) * 0.2;
    const up = 0.02 + jitter(i + 40) * 0.12;
    r.add(rod(0.022, 0.2 + jitter(i + 60) * 0.2, 4, 0.004), EMBERS, [Math.sin(a) * d, PLATE + up, Math.cos(a) * d], [Math.PI / 2 - 0.35, a, 0]);
  }
}

/** Two cheeks that carry the hammer, and the cylinder under its tail. Local +Z points at the anvil. */
function bearing(r: Rig): void {
  const flat: Vec3 = [0, -Math.PI / 2, 0];
  r.add(slab(0.86, 0.16, 0.92, 0.14, 0.03, 0.95), L.casingDark, [0, 0.08, 0.02]);
  r.add(slab(0.78, 0.05, 0.84, 0.12, 0.015), L.orange, [0, 0.18, 0.02]);
  for (const s of [1, -1]) {
    r.add(plate([[-0.36, 0.18], [0.4, 0.18], [0.3, 0.5], [0.17, 1.12], [0.08, 1.24], [-0.08, 1.24], [-0.17, 1.12], [-0.24, 0.6]], 0.12, 0.024), T.pale, [0.27 * s, 0, 0], flat);
    r.add(plate([[-0.26, 0.3], [0.29, 0.3], [0.22, 0.52], [0.1, 1.0], [-0.1, 1.0], [-0.16, 0.6]], 0.05, 0.014), S.armor, [0.34 * s, 0, 0], flat);
    r.add(cylinder(0.15, 0.15, 0.08, 18, 0.018), S.gunmetal, [0.35 * s, BEARING[1], 0], [0, 0, Math.PI / 2]);
    r.add(cylinder(0.085, 0.085, 0.05, 12, 0.012), S.hazard, [0.395 * s, BEARING[1], 0], [0, 0, Math.PI / 2]);
    for (const y of [0.36, 0.44]) r.add(chip(0.014, 0.03, 0.22), T.black, [0.368 * s, y, 0]);
  }
  r.add(cylinder(0.07, 0.07, 0.6, 14), T.chrome, [0, BEARING[1], 0], [0, 0, Math.PI / 2]);
  r.add(lathe([[0.15, 0.2], [0.15, 0.56], [0.12, 0.6], [0.09, 0.6]], 16, true), S.gunmetal, [0, 0, -0.33]);
  r.add(lathe([[0.152, 0.34], [0.165, 0.35], [0.165, 0.42], [0.152, 0.43]], 16, true), S.hazard, [0, 0, -0.33]);
}

/** Arm and head, modelled as they lie at the moment of the blow. */
function hammer(arm: Rig, head: Rig): void {
  const y = BEARING[1];
  const flat: Vec3 = [0, -Math.PI / 2, 0];
  // Forged beam, thickest at the bearing, open in the middle
  arm.add(plate([[-0.44, y - 0.08], [-0.2, y - 0.17], [0.2, y - 0.17], [REACH - 0.2, y - 0.06], [REACH - 0.2, y + 0.14], [0.2, y + 0.17], [-0.2, y + 0.17], [-0.44, y + 0.1]], 0.2, 0.03), T.pale, [0, 0, 0], flat);
  arm.add(plate([[0.24, y - 0.09], [REACH - 0.36, y - 0.015], [REACH - 0.36, y + 0.085], [0.24, y + 0.1]], 0.215, 0.008), S.gunmetal, [0, 0, 0], flat);
  for (let i = 0; i < 4; i++) arm.add(box(0.225, 0.17, 0.05, { bevel: 0.01 }), S.steel, [0, y + 0.015, 0.34 + i * 0.17]);
  arm.add(plate([[-0.24, y + 0.16], [0.2, y + 0.165], [REACH - 0.4, y + 0.145], [REACH - 0.42, y + 0.19], [0.18, y + 0.225], [-0.22, y + 0.22]], 0.27, 0.018), S.armor, [0, 0, 0], flat);
  arm.add(chip(0.1, 0.012, 0.5), T.black, [0, y + 0.206, 0.46], [0.055, 0, 0]);
  arm.add(cylinder(0.16, 0.16, 0.27, 18, 0.02), S.steel, [0, y, 0], [0, 0, Math.PI / 2]);
  arm.add(box(0.34, 0.2, 0.2, { bevel: 0.035 }), L.casingDark, [0, y, -0.42]);
  arm.add(cylinder(0.055, 0.055, 0.56, 12), T.chrome, [0, y - 0.33, -0.33]);

  for (const s of [1, -1]) {
    arm.pipe([[0.12 * s, y + 0.02, 0.1], [0.135 * s, y + 0.07, 0.3], [0.135 * s, y + 0.06, 0.8], [0.12 * s, y + 0.09, REACH - 0.3]], 0.016, S.brass, 6);
    for (const z of [0.3, 0.55, 0.8]) arm.add(chip(0.03, 0.05, 0.04), S.gunmetal, [0.128 * s, y + 0.066, z]);
  }
  arm.add(box(0.16, 0.09, 0.2, { bevel: 0.018 }), L.casing, [0, y + 0.24, 0.08]);
  arm.add(chip(0.06, 0.012, 0.03), L.amber, [0, y + 0.29, 0.12]);
  arm.add(box(0.3, 0.05, 0.08, { bevel: 0.012 }), S.hazard, [0, y - 0.0, REACH - 0.3]);

  // Head: a block of dark steel under a painted cap, held by two straps
  const h = head.frame([0, 0, REACH]);
  h.add(loft([[PLATE, 0.44, 0.46, 0.09], [PLATE + 0.03, 0.5, 0.52, 0.1], [PLATE + 0.14, 0.52, 0.54, 0.1], [PLATE + 0.17, 0.6, 0.62, 0.13], [PLATE + 0.42, 0.62, 0.64, 0.13]]), IRON);
  h.add(loft([[PLATE + 0.41, 0.66, 0.68, 0.14], [PLATE + 0.55, 0.66, 0.68, 0.14], [PLATE + 0.63, 0.54, 0.56, 0.12]]), S.armor);
  h.add(loft([[PLATE + 0.62, 0.36, 0.38, 0.09], [PLATE + 0.655, 0.32, 0.34, 0.08]]), T.pale);
  for (const s of [1, -1]) {
    h.add(box(0.09, 0.42, 0.05, { bevel: 0.012 }), T.pale, [0.17 * s, PLATE + 0.32, 0.325]);
    h.add(box(0.05, 0.42, 0.09, { bevel: 0.012 }), T.pale, [0.315 * s, PLATE + 0.32, 0.16]);
    h.add(box(0.05, 0.42, 0.09, { bevel: 0.012 }), T.pale, [0.315 * s, PLATE + 0.32, -0.16]);
  }
  hazard(h, [0, PLATE + 0.28, 0.322], 0.24, 0.12, [Math.PI / 2, 0, 0]);
  bolts(h, [0, PLATE + 0.63, 0], 0.4, 0.42, 0.028);
}

/** Finished armour in a rack: curved plates standing one behind the other, leaning back. */
function plates(r: Rig): void {
  r.add(slab(0.84, 0.1, 0.72, 0.1, 0.02, 0.96), L.casingDark, [0, 0.05, 0]);
  for (const s of [1, -1]) r.add(box(0.06, 0.09, 0.66, { bevel: 0.014 }), L.orange, [0.33 * s, 0.13, 0]);
  const outline = [[-0.25, 0], [0.25, 0], [0.36, 0.12], [0.36, 0.3], [0.2, 0.42], [-0.2, 0.42], [-0.36, 0.3], [-0.36, 0.12]] as const;
  const inner = outline.map(([x, y]) => [x * 0.74, 0.06 + y * 0.72] as const);
  const sheetOf = plate(outline, 0.045, 0.014);
  const faceOf = plate(inner, 0.03, 0.01);
  for (let i = 0; i < 4; i++) {
    const f = r.frame([0, 0.13 + i * 0.012, 0.24 - i * 0.17]);
    const lean = -0.42;
    f.add(sheetOf, i === 2 ? S.steel : T.pale, [0, 0, 0], [lean, 0, 0]);
    f.add(faceOf, i === 2 ? T.mid : S.armor, [0, 0.012, 0.028], [lean, 0, 0]);
    f.add(chip(0.12, 0.02, 0.012), i === 2 ? T.black : L.amber, [0, 0.12, 0.012], [lean, 0, 0]);
  }
}

/** Finished gun barrels lying in a cradle. */
function barrels(r: Rig): void {
  r.add(slab(1.2, 0.07, 0.4, 0.07, 0.015, 0.97), L.casingDark, [0, 0.035, 0]);
  for (const x of [-0.36, 0.3]) {
    r.add(box(0.09, 0.12, 0.38, { bevel: 0.016 }), L.orange, [x, 0.11, 0]);
    for (const s of [1, -1]) r.add(box(0.07, 0.24, 0.045, { bevel: 0.012 }), L.casing, [x, 0.17, 0.185 * s], [0.12 * s, 0, 0]);
  }
  const across: Vec3 = [0, 0, -Math.PI / 2];
  const tube = lathe([[0, 0], [0.078, 0], [0.084, 0.02], [0.084, 0.3], [0.066, 0.34], [0.058, 0.8], [0.082, 0.83], [0.082, 0.97], [0.07, 1.0], [0.045, 1.0], [0.04, 0.9], [0, 0.9]], 14, true);
  const sleeve = lathe([[0.083, 0.06], [0.092, 0.07], [0.092, 0.2], [0.083, 0.21]], 14, true);
  const band = lathe([[0.063, 0.5], [0.071, 0.51], [0.071, 0.57], [0.062, 0.58]], 14, true);
  for (const [y, z, x] of [[0.25, 0.09, -0.5], [0.25, -0.09, -0.46], [0.4, 0, -0.53]] as const) {
    r.add(tube, S.steel, [x, y, z], across);
    r.add(sleeve, y > 0.3 ? S.armor : T.pale, [x, y, z], across);
    r.add(band, L.orange, [x, y, z], across);
  }
}

/** Behind the anvil: pressure bottles for the hammer and a low pump house. */
function backYard(r: Rig): void {
  const bottles = r.on('column');
  for (const [x, z, h, a] of [[1.04, -0.66, 0.86, 0.17], [0.7, -0.98, 0.74, 0.16], [1.12, -1.08, 0.62, 0.15]] as const) {
    footing(r.frame([x, 0, z]), a + 0.08, 0.13, L.orange, 18);
    const f = (x > 1.03 && z > -0.7 ? bottles : r).frame([x, 0, z]);
    f.add(lathe([[a * 0.9, 0.12], [a, 0.17], [a, h - 0.05], [a * 0.92, h]], 18, true), T.pale);
    f.add(lathe([[a, h * 0.42], [a + 0.012, h * 0.44], [a + 0.012, h * 0.78], [a, h * 0.8]], 18, true), S.armor);
    slotCap(f, h - 0.02, a * 0.95, a * 0.75, L.amber);
  }
  jointedPipe(r, [[0.88, 0.2, -0.82], [0.84, 0.26, -0.88], [0.8, 0.2, -0.94]], 0.05, 3, { surface: S.steel });
  // Pump house between bottles and bearing, with a duct to the cylinder
  r.add(slab(0.72, 0.3, 0.5, 0.1, 0.04, 0.9), L.casingDark, [0.02, 0.15, -1.1]);
  r.add(slab(0.5, 0.06, 0.36, 0.08, 0.02, 0.92), S.armor, [0.02, 0.32, -1.1]);
  fanWell(r, [0.02, 0.36, -1.1], 0.13);
  fanBlades(r.on('fan'), [0.02, 0.36, -1.1], 0.12);
  jointedPipe(r, [[0.36, 0.16, -1.06], [0.46, 0.16, -1.05], [0.54, 0.16, -1.02]], 0.07, 4, { surface: S.steel });
  jointedPipe(r, [[-0.3, 0.16, -1.12], [-0.48, 0.17, -1.16], [-0.66, 0.2, -1.1], [-0.84, 0.3, -0.98]], 0.075, 9, { fill: 0.7, depth: 0.13 });
  vent(r, [-0.24, 0.3, -1.1], 0.14, 0.26, 4, [0, 0, 0], S.gunmetal);
  antenna(r, [1.26, 0.1, -0.34], 0.5, L.amber);

  // Floor that ties the parts together, tool chest and a warning lamp
  r.add(slab(2.62, 0.05, 2.62, 0.34, 0.015), T.mid, [0, 0.02, 0]);
  for (const x of [-0.65, 0, 0.65]) r.add(chip(0.012, 0.004, 2.5), T.black, [x, 0.047, 0]).add(chip(2.5, 0.004, 0.012), T.black, [0, 0.047, x]);
  hazard(r, [0, 0.05, 1.26], 0.36, 0.08);
  hazard(r, [-1.22, 0.05, -0.02], 0.07, 0.36);
  r.add(box(0.2, 0.16, 0.28, { bevel: 0.022 }), S.armorDark, [-1.12, 0.12, 0.3], [0, 0.3, 0]);
  r.add(box(0.21, 0.03, 0.29, { bevel: 0.01 }), L.orange, [-1.12, 0.21, 0.3], [0, 0.3, 0]);
  r.on('lamps').add(rod(0.03, 0.06, 8, 0.02), S.lightRed, [-1.12, 0.25, 0.3]);
  for (const [x, z] of [[1.2, 0.62], [-1.2, 0.72], [-0.1, 0.96]] as const) roundLamp(r, [x, 0.06, z], 0.04, L.amber);
}
