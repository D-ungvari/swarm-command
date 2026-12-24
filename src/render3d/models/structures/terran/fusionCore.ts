import { cylinder, horn, lathe, ModelBuilder, plate, S, sphere, TAU, tint, type AnimState, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { addPainted, arcBlock, arcSweep, crash, frac, jitter, jointedPipe, L, painted, ramped, slantBand } from './labParts';
import { arc, blink, boltRow, box, chip, ladder, loft, radial, Rig, rod, roofUnit, slab, T, tipToward, vent } from './parts';

/** Cooler to hotter; core and columns are mottled with these. */
const FIRE: readonly Surface[] = [
  tint(S.bile, 0xb03004, { glow: 0.7 }), tint(S.bile, 0xe85408, { glow: 0.9 }), tint(S.bile, 0xff7c12, { glow: 1.05 }),
  tint(S.bile, 0xffa826, { glow: 1.25 }), tint(S.bile, 0xffd866, { glow: 1.5 }),
];
const WHITE_HOT = tint(S.bile, 0xffc64a, { glow: 1.9 });
const EMBER = tint(S.lightWarm, 0xff7a1c, { glow: 0.8 });
const ARC = tint(S.lightBlue, 0xb4e4ff, { glow: 6 });
const FLAT: Vec3 = [0, -Math.PI / 2, 0];
const DIAGONAL = Math.SQRT1_2;

/** Middle of the plasma. */
const CORE = 1.04;
const VESSEL = 1.1;
/** Emitters at the ends of the claws: distance from the axis and height. */
const TIP: readonly [number, number] = [0.36, 1.62];
const CLAWS = ['clawA', 'clawB', 'clawC', 'clawD'] as const;

/** Caged reactor: a small sun in three gimbal rings, held by four claws and fed by four plasma vessels. */
export function fusionCore(): Model {
  const b = new ModelBuilder();
  b.part('body').part('ringA', [0, CORE, 0]).part('ringB', [0, CORE, 0], 'ringA').part('ringC', [0, CORE, 0], 'ringB')
    .part('core', [0, CORE, 0]).part('hot', [0, CORE, 0]).part('arcA', [0, CORE, 0]).part('arcB', [0, CORE, 0])
    .part('feed', [0, 0.3, 0]).part('columns', [0, 0.4, 0]).part('pumpA', [0, 0.8, 0]).part('pumpB', [0, 0.8, 0]).part('glow', [0, 0.4, 0]).part('lamps', [0, 0.4, 0]);
  CLAWS.forEach((name, i) => {
    const a = TAU / 8 + (i * TAU) / 4;
    b.part(name, [Math.sin(a) * 1.2, 0.3, Math.cos(a) * 1.2]);
  });
  const r = new Rig(b, 'body');

  deck(r);
  bowl(r);
  CLAWS.forEach((name, i) => claw(r.on(name).frame([0, 0, 0], TAU / 8 + (i * TAU) / 4)));
  radial(4, 0, (a, i) => vessel(r.frame([Math.sin(a) * VESSEL, 0, Math.cos(a) * VESSEL], a), i % 2 ? 'pumpB' : 'pumpA', i));

  // The sun: mottled, slightly lumpy; `hot` is a second skin that comes through while the reactor is driven hard
  const heat = (x: number, y: number, z: number): number => Math.sin(x * 11 + y * 5) + Math.sin(y * 13 - z * 7 + 1) * 0.9 + Math.sin(z * 12 + x * 6 + 2) * 0.8;
  addPainted(r.on('core'), painted(sphere(0.29, 26).translate(0, CORE, 0), (x, y, z) => FIRE[Math.max(0, Math.min(4, Math.round(heat(x, y - CORE, z) * 0.8 + 2.3)))]));
  const skin = sphere(0.29, 22);
  const p = skin.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 0.985 + 0.11 * Math.sin(p.getX(i) * 17 + 1) * Math.sin(p.getY(i) * 15) * Math.sin(p.getZ(i) * 16 + 2);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  skin.computeVertexNormals();
  r.on('hot').add(skin, WHITE_HOT, [0, CORE, 0]);

  gimbal(r.on('ringA'), 0.65, 0.105, T.pale, 8, 'x');
  gimbal(r.on('ringB'), 0.52, 0.085, S.brass, 6, 'z');
  gimbal(r.on('ringC'), 0.41, 0.048, T.pale, 4, 'x');

  // Lightning from two opposite claws to the core; the animator turns it to other claws
  const from: Vec3 = [0, TIP[1] - 0.03, TIP[0] - 0.02];
  radial(2, TAU / 8, (a, i) => {
    const s = i ? -1 : 1;
    r.on('arcA').frame([0, 0, 0], a).add(horn([from, [0.06 * s, 1.52, 0.33], [-0.05 * s, 1.44, 0.24], [0.05 * s, 1.36, 0.2], [0, 1.24, 0.12]], 0.022, 0.012, 4, 9), ARC);
    r.on('arcB').frame([0, 0, 0], a).add(horn([from, [-0.08 * s, 1.55, 0.42], [-0.02 * s, 1.4, 0.44], [-0.1 * s, 1.28, 0.36], [-0.02, 1.16, 0.22]], 0.018, 0.01, 4, 9), ARC);
  });

  return b.build({ height: 1.8, radius: 1.65 }, animate);
}

function animate(p: Poses, s: AnimState): void {
  const w = s.busy;
  const t = s.time;
  const hurt = Math.max(0, 0.5 - s.health) * 2;

  // The core breathes: calm and deep at rest, fast and strained at work
  const breath = 0.045 * Math.sin(t * 1.25) * (1 - w) + w * (0.1 + 0.05 * Math.sin(t * 6.3) + 0.03 * Math.sin(t * 9.7 + 1));
  const stumble = hurt > 0 && jitter(Math.floor(t * 9)) < hurt * 0.35 ? 0.82 : 1;
  const size = (1 + breath) * stumble;
  p.core.sx = p.core.sy = p.core.sz = size;
  p.core.ry = t * 0.35;
  p.core.y = 0.012 * Math.sin(t * 0.8);
  p.hot.sx = p.hot.sy = p.hot.sz = size * (0.88 + 0.13 * w + 0.03 * w * Math.sin(t * 11));
  p.hot.ry = -t * 0.6;
  p.hot.rx = 0.4;
  p.hot.y = p.core.y;

  // Rings keep their pace; under load they are thrown from side to side as well
  p.ringA.ry = t * 0.3;
  p.ringA.rx = 0.42 + 0.1 * Math.sin(t * 0.5) + w * 0.62 * Math.sin(t * 2.3);
  p.ringB.rz = t * 0.42 + w * 1.1 * Math.sin(t * 1.9 + 1);
  p.ringC.rx = -t * 0.6 + w * 1.5 * Math.sin(t * 2.7 + 2);

  // Each stroke of lightning lasts a 14th of a second and starts from another pair of claws
  const step = Math.floor(t * 14);
  const lit = (n: number, share: number): number => (jitter(step + n) < share ? 1 : 0.001);
  p.arcA.ry = Math.floor(jitter(step * 3 + 1) * 4) * (TAU / 4);
  p.arcB.ry = Math.floor(jitter(step * 3 + 2) * 4) * (TAU / 4);
  p.arcA.sx = p.arcA.sy = p.arcA.sz = w > 0.5 ? lit(5, 0.55) : 0.001;
  p.arcB.sx = p.arcB.sy = p.arcB.sz = w > 0.5 ? lit(9, 0.4) : 0.001;

  // Plasma pulses run from the vessels to the bowl; the lids pump in turn
  const flow = frac(t * 0.55);
  p.feed.sx = p.feed.sz = 1 - 0.17 * flow;
  p.feed.sy = 1 + w * 0.12;
  p.pumpA.y = 0.012 * (1 + Math.sin(t * 0.9)) + w * 0.055 * (1 + Math.sin(t * 4.4));
  p.pumpB.y = 0.012 * (1 - Math.sin(t * 0.9)) + w * 0.055 * (1 - Math.sin(t * 4.4));
  p.glow.y = -0.03 + 0.03 * w;
  p.lamps.y = blink(t, 1.9, 0.45, s.seed) ? 0 : -0.05;
  for (let i = 0; i < 4; i++) tipClaw(p, i, -0.03 * w * (0.6 + 0.4 * Math.sin(t * 2.3 + i * 1.57)) + (i === 1 ? hurt * 0.12 : 0));

  if (s.build < 1) {
    // Rings hang in once the claws can hold them, the core is lit last
    const hung = 0.001 + ramped(s.build, 0.82, 0.9);
    p.ringA.sx = p.ringA.sy = p.ringA.sz = hung;
    const spark = 0.001 + ramped(s.build, 0.92, 0.99) * (jitter(step) < 0.7 ? 1 : 0.5);
    p.core.sx = p.core.sy = p.core.sz = spark;
    p.hot.sx = p.hot.sy = p.hot.sz = 0.001;
  }
  if (s.death > 0) {
    // The core gutters and goes out, then nothing holds the rings any more
    const d = s.death;
    const left = d < 0.36 ? (1 - d * 1.4) * (jitter(Math.floor(d * 24)) < 0.35 + d ? 0.45 : 1.1) : Math.max(0.001, 0.4 - (d - 0.36) * 4);
    p.core.sx = p.core.sy = p.core.sz = left;
    p.hot.sx = p.hot.sy = p.hot.sz = d < 0.12 ? 1.2 : 0.001;
    p.arcA.sx = p.arcA.sy = p.arcA.sz = d < 0.4 ? lit(5, 0.6) : 0.001;
    const fall = crash(d, 0.32, 0.62);
    const slack = 1 - fall;
    p.ringA.y = -0.42 * fall;
    p.ringA.x = 0.12 * fall;
    p.ringA.rx = p.ringA.rx * slack + 0.2 * fall;
    p.ringA.rz = 0.13 * fall;
    p.ringB.rz = halfTurn(p.ringB.rz) * slack - 0.22 * fall;
    p.ringC.rx = halfTurn(p.ringC.rx) * slack + 0.3 * fall;
    p.ringC.y = -0.05 * fall;
    p.columns.sy = Math.max(0.001, 1 - ramped(d, 0.1, 0.7));
    p.feed.sx = p.feed.sz = 0.5;
    p.glow.y = -0.05;
    p.lamps.y = -0.05;
    p.pumpA.y = -0.02 * d;
    p.pumpB.y = 0.05 * (1 - d);
    for (let i = 0; i < 4; i++) tipClaw(p, i, crash(d, 0.4 + jitter(i + 3) * 0.25, 1) * (0.16 + 0.2 * jitter(i + 7)));
  }
}

/** The same position of a ring, which looks alike after every half turn, by the smallest angle. */
const halfTurn = (angle: number): number => angle - Math.PI * Math.round(angle / Math.PI);

/** Lean of claw `i` away from the core. */
function tipClaw(p: Poses, i: number, angle: number): void {
  tipToward(p[CLAWS[i]], i < 2 ? DIAGONAL : -DIAGONAL, i === 0 || i === 3 ? DIAGONAL : -DIAGONAL, angle);
}

/** Hoop with a square section, `blocks` weights and a pair of trunnions on the given axis. */
function gimbal(r: Rig, radius: number, h: number, surface: Surface, blocks: number, axis: 'x' | 'z'): void {
  const t = h * 0.42;
  r.add(arc([[radius - t, -h / 2], [radius + t * 0.7, -h / 2], [radius + t, -h * 0.25], [radius + t, h * 0.25], [radius + t * 0.7, h / 2], [radius - t, h / 2]], TAU, 40), surface, [0, CORE, 0]);
  r.add(lathe([[radius - t * 1.02, h * 0.3], [radius - t * 1.02, -h * 0.3]], 40), EMBER, [0, CORE, 0]);
  radial(blocks, TAU / blocks / 2, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(h * 1.7, h * 1.45, t * 2.7, { bevel: h * 0.16 }), S.gunmetal, [0, CORE, radius]);
    f.add(chip(h * 0.9, h * 1.5, t * 1.1), L.orange, [0, CORE, radius]);
  });
  radial(2, axis === 'x' ? TAU / 4 : 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(cylinder(h * 0.75, h * 0.75, t * 3.6, 12, h * 0.12), S.steel, [0, CORE, radius], [Math.PI / 2, 0, 0]);
    f.add(rod(h * 0.42, t * 4.2, 8), S.brass, [0, CORE, radius], [Math.PI / 2, 0, 0]);
  });
}

/** Eight-sided platform with four round bastions for the vessels. */
function deck(r: Rig): void {
  r.add(loft([[0, 2.56, 2.56, 0.66], [0.13, 2.6, 2.6, 0.67]]), L.casingDark);
  r.add(loft([[0.13, 2.6, 2.6, 0.67], [0.14, 2.62, 2.62, 0.675], [0.17, 2.62, 2.62, 0.675], [0.18, 2.6, 2.6, 0.67]]), L.orange);
  r.add(loft([[0.18, 2.6, 2.6, 0.67], [0.21, 2.6, 2.6, 0.67], [0.26, 2.5, 2.5, 0.645]]), L.casing);
  r.add(loft([[0.24, 2.5, 2.5, 0.64], [0.27, 2.5, 2.5, 0.64]]), S.gunmetal);
  // Team plates between claws and vessels
  for (let q = 0; q < 4; q++) {
    for (const s of [1, -1]) {
      const f = r.frame([0, 0, 0], (q * TAU) / 4);
      f.add(plate([[0.37 * s, -1.2], [0.37 * s, -0.86], [0.56 * s, -0.72], [0.7 * s, -0.86], [0.7 * s, -1.05], [0.56 * s, -1.2]], 0.05, 0.014), S.armor, [0, 0.285, 0], [-Math.PI / 2, 0, Math.PI]);
      f.add(chip(0.12, 0.02, 0.05), S.gunmetal, [-0.52 * s, 0.312, -1.1]);
      f.add(rod(0.016, 0.02, 6), T.pale, [-0.41 * s, 0.314, -1.16]).add(rod(0.016, 0.02, 6), T.pale, [-0.41 * s, 0.314, -0.9]);
    }
  }
  // Hull wall: ribs, louvres and lights
  for (let q = 0; q < 4; q++) {
    const f = r.frame([0, 0, 0], (q * TAU) / 4);
    for (const x of [-0.56, 0.56]) {
      f.add(box(0.06, 0.13, 0.05, { bevel: 0.014 }), L.casing, [x * 1.05, 0.065, 1.29]);
      f.add(box(0.13, 0.08, 0.03, { bevel: 0.01 }), S.gunmetal, [x * 0.82, 0.07, 1.29]);
    }
    f.add(chip(0.09, 0.035, 0.012), L.green, [0.46, 0.07, 1.31]);
    for (const y of [0.05, 0.075, 0.1]) f.add(chip(0.1, 0.01, 0.016), T.mid, [-0.46, y, 1.306], [0.4, 0, 0]);
  }
  boltRow(r, [-0.55, 0.275, 1.2], [-0.42, 0.275, 1.2], 2);
  // Plant on the free corners of the deck, behind the claws
  roofUnit(r, [-0.78, 0.26, -0.3], 0.2, 0.26, 0.13, L.casing, 0.3);
  roofUnit(r, [0.78, 0.26, -0.3], 0.2, 0.26, 0.13, L.casing, -0.3);
  for (const s of [1, -1]) {
    const f = r.frame([1.12 * s, 0, 0.62], (0.35 * s));
    f.add(box(0.13, 0.17, 0.13, { bevel: 0.022, taper: [0.85, 0.8] }), S.gunmetal, [0, 0.34, 0]);
    r.on('lamps').frame([1.12 * s, 0, 0.62], 0.35 * s).add(rod(0.028, 0.06, 8, 0.02), S.lightRed, [0, 0.45, 0]);
  }
}

/** Dish-shaped floor under the rings, with coil heads round the rim. */
function bowl(r: Rig): void {
  r.add(arc([[0.86, 0.22], [0.86, 0.42], [0.82, 0.49], [0.74, 0.52], [0.7, 0.49], [0.6, 0.41], [0.55, 0.3]], TAU, 32), L.casingDark);
  r.add(lathe([[0.6, 0.41], [0.42, 0.355], [0.4, 0.33], [0.14, 0.31], [0, 0.31]], 32, true), S.gunmetal);
  r.add(lathe([[0.865, 0.3], [0.875, 0.31], [0.875, 0.36], [0.865, 0.37]], 32, true), L.orange);
  r.add(lathe([[0.4, 0.362], [0.36, 0.366], [0.34, 0.35]], 28), EMBER);
  r.on('glow').add(lathe([[0.585, 0.425], [0.56, 0.424], [0.42, 0.378], [0.41, 0.36]], 32), FIRE[2]);
  radial(16, TAU / 32, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(i % 2 ? 0.1 : 0.15, 0.06, 0.17, { bevel: 0.015 }), i % 2 ? L.casing : S.armor, [0, 0.505, 0.77], [0.08, 0, 0]);
    f.add(box(0.045, 0.05, 0.24, { bevel: 0.012 }), S.steel, [0, 0.415, 0.51], [-0.32, 0, 0]);
  });
}

/** One claw of the cage, reaching from the corner of the deck up and over the rings. */
function claw(r: Rig): void {
  const side = (outline: ReadonlyArray<readonly [number, number]>, w: number, bevel = 0.02): ReturnType<typeof plate> => plate(outline, w, bevel);
  r.add(box(0.44, 0.2, 0.42, { bevel: 0.04, taper: [0.82, 0.82] }), L.casingDark, [0, 0.32, 1.13]);
  // Dark bone
  r.add(side([[0.98, 0.3], [1.3, 0.3], [1.3, 0.46], [1.2, 0.86], [1.0, 1.3], [0.7, 1.66], [0.48, 1.76], [0.38, 1.7], [0.42, 1.62], [0.66, 1.5], [0.86, 1.18], [0.97, 0.8]], 0.15, 0.022), S.gunmetal, [0, 0, 0], FLAT);
  // Three armour shells on its back, gapped at the knuckles
  r.add(side([[1.12, 0.42], [1.355, 0.42], [1.35, 0.5], [1.265, 0.82], [1.2, 0.84], [1.07, 0.78]], 0.27, 0.03), L.casing, [0, 0, 0], FLAT);
  r.add(side([[1.03, 0.92], [1.2, 0.95], [1.225, 0.98], [1.09, 1.27], [1.03, 1.29], [0.9, 1.2]], 0.24, 0.03), T.pale, [0, 0, 0], FLAT);
  r.add(side([[0.84, 1.32], [1.0, 1.4], [0.99, 1.46], [0.75, 1.72], [0.66, 1.75], [0.62, 1.6]], 0.21, 0.026), S.armor, [0, 0, 0], FLAT);
  for (const [y, z, k] of [[0.88, 1.14, 0.075], [1.32, 0.94, 0.066]] as const) {
    r.add(cylinder(k, k, 0.27, 12, 0.014), S.steel, [0, y, z], [0, 0, Math.PI / 2]);
    r.add(rod(k * 0.5, 0.29, 8), S.brass, [0, y, z], [0, 0, Math.PI / 2]);
  }
  for (const s of [1, -1]) {
    r.add(side([[1.1, 0.5], [1.2, 0.5], [1.15, 0.74], [1.1, 0.74]], 0.012, 0.003), S.gunmetal, [0.139 * s, 0, 0], FLAT);
    r.piston([0.17 * s, 0.4, 1.02], [0.11 * s, 1.0, 1.0], 0.03);
  }
  // Louvred spine and status light where the game camera sees them
  r.add(box(0.11, 0.24, 0.03, { bevel: 0.01 }), S.gunmetal, [0, 0.62, 1.325], [-0.25, 0, 0]);
  for (let i = 0; i < 4; i++) r.add(chip(0.09, 0.014, 0.02), T.mid, [0, 0.54 + i * 0.05, 1.36 - i * 0.0125], [0.3, 0, 0]);
  r.add(chip(0.07, 0.03, 0.05), L.amber, [0, 1.6, 0.885], [0.8, 0, 0]);
  // Emitter: coil windings, collar and a glowing point aimed at the core
  const aim = Math.atan2(TIP[0], CORE - TIP[1]);
  const on = (d: number): Vec3 => [0, TIP[1] - d * Math.cos(aim), TIP[0] - d * Math.sin(aim)];
  for (let i = 0; i < 3; i++) r.add(cylinder(0.085 - i * 0.01, 0.085 - i * 0.01, 0.028, 14, 0.006), i % 2 ? T.pale : S.brass, on(-0.12 + i * 0.038), [aim, 0, 0]);
  r.add(cylinder(0.02, 0.06, 0.09, 10, 0.005), S.steel, on(0.0), [aim, 0, 0]);
  r.add(sphere(0.026, 8), ARC, on(0.05));
  r.pipe([[0.11, 0.42, 0.98], [0.13, 0.4, 0.86], [0.1, 0.44, 0.78]], 0.028, S.rubber, 6);
}

/** Glass column of plasma in a round bastion; its lid is the pump. Local +Z points outward. */
function vessel(rig: Rig, pump: string, index: number): void {
  const r = 0.185;
  const y0 = 0.4;
  const y1 = 0.7;
  rig.add(lathe([[0.31, 0], [0.31, 0.1], [0.295, 0.12], [0.285, 0.3]], 24, true), L.casingDark);
  rig.add(lathe([[0.287, 0.24], [0.305, 0.25], [0.305, 0.31], [0.28, 0.35], [0.24, 0.36]], 24, true), L.orange);
  for (const a of [-1.25, 0, 1.25]) rig.add(arcBlock(0.28, 0.312, 0.115, 0.235, a - 0.42, a + 0.42, 4, 0.012), a ? S.armor : T.pale);
  // Collar
  rig.add(lathe([[0.265, 0.34], [0.268, 0.37], [0.25, 0.4], [r * 1.1, 0.405], [r * 1.1, 0.42], [r, 0.42], [r, 0.4]], 24, true), T.pale);
  radial(12, 0, (a) => rig.frame([0, 0, 0], a).add(chip(0.045, 0.014, 0.034), T.black, [0, 0.404, 0.236]));

  // Plasma round a dark electrode, stays
  rig.add(rod(0.07, y1 - y0 + 0.1, 8), S.gunmetal, [0, (y0 + y1) / 2 + 0.05, 0]);
  const h = 0.4;
  const seed = index * 1.7;
  addPainted(rig.on('columns'), painted(lathe([0, 1, 2, 3, 4, 5, 6].map((i) => [r * 0.96, y0 + (h * i) / 6] as const), 20), (x, y, z) => {
    const a = Math.atan2(x, z);
    const v = ((y - y0) / h) * 4;
    const heat = Math.sin(3 * a + 1.9 * v + seed) + Math.sin(5 * a - 2.6 * v + seed * 2.1) * 0.9 + Math.sin(2 * a + 3.7 * v - seed) * 0.8;
    return FIRE[Math.max(0, Math.min(4, Math.round(heat * 0.75 + 1.8)))];
  }));
  radial(4, 0.4, (a) => rig.frame([0, 0, 0], a).add(chip(0.022, y1 - y0 + 0.12, 0.018), S.gunmetal, [0, (y0 + y1) / 2 + 0.05, r]));

  // Lid
  const lid = rig.on(pump);
  const R = 0.25;
  lid.add(lathe([[r * 0.98, y1 - 0.02], [R * 0.97, y1 - 0.01], [R * 0.97, y1 + 0.055]], 24, true), S.hazard);
  lid.add(slantBand(R * 0.982, y1 - 0.005, y1 + 0.052, 16, 1.1), T.black);
  lid.add(lathe([[R * 0.97, y1 + 0.05], [R * 1.02, y1 + 0.06], [R * 1.02, y1 + 0.09], [R * 0.95, y1 + 0.135], [R * 0.8, y1 + 0.155], [R * 0.62, y1 + 0.15], [R * 0.58, y1 + 0.125], [0, y1 + 0.125]], 24, true), L.casing);
  for (let i = 0; i < 3; i++) {
    const a = TAU / 6 + (i / 3) * TAU;
    lid.add(arcSweep([[R * 1.03, y1 + 0.075], [R * 1.03, y1 + 0.095], [R * 0.955, y1 + 0.145], [R * 0.79, y1 + 0.167], [R * 0.68, y1 + 0.165], [R * 0.68, y1 + 0.13], [R * 0.95, y1 + 0.075]], a - 0.72, a + 0.72, 6), S.armor);
    lid.frame([0, 0, 0], a + TAU / 6).add(box(0.05, 0.05, 0.12, { bevel: 0.012 }), S.gunmetal, [0, y1 + 0.13, R * 0.86], [0.35, 0, 0]);
  }
  lid.add(cylinder(R * 0.5, R * 0.52, 0.04, 16, 0.01), T.pale, [0, y1 + 0.14, 0]);
  lid.add(chip(R * 0.9, 0.012, R * 0.2), S.gunmetal, [0, y1 + 0.163, 0], [0, 0.6 + index, 0]);

  // Feed into the bowl: pipe with collars, and the light that runs along it
  jointedPipe(rig, [[0, 0.33, -0.05], [0, 0.35, -0.16], [0, 0.38, -0.28]], 0.095, 2, { fill: 0.4, depth: 0.14, surface: T.pale, seam: L.casing, segments: 12 });
  for (const s of [1, -1]) rig.add(chip(0.03, 0.03, 0.2), S.gunmetal, [0.1 * s, 0.33, -0.18]);
  rig.on('feed').add(arc([[0.86, 0.33], [0.86, 0.468], [0.9, 0.474], [0.93, 0.474], [0.93, 0.33]], 0.19, 3, { bevel: 0.004 }), FIRE[3], [0, 0, -VESSEL]);

  // Crew side: door, ladder and a pipe down to the ground
  if (index === 0 || index === 1) {
    rig.add(box(0.13, 0.2, 0.05, { bevel: 0.014 }), S.gunmetal, [0, 0.11, 0.31]);
    rig.add(box(0.09, 0.15, 0.03, { bevel: 0.008 }), T.mid, [0, 0.09, 0.328]);
    rig.add(chip(0.06, 0.016, 0.012), L.amber, [0, 0.192, 0.334]);
  }
  ladder(rig.frame([0, 0, 0], index % 2 ? 0.75 : -0.75), [0, 0.02, 0.305], 0.36, 0, 0.08);
}
