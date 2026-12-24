import { cylinder, horn, lathe, ModelBuilder, plate, S, smooth, tint, type AnimState, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { arcBlock, arcSweep, crash, footing, frac, jitter, jointedPipe, L, lightBar, ramped, roundLamp, slotCap } from './labParts';
import { antenna, blink, bolts, box, chip, hazard, loft, radial, Rig, rod, slab, T, tipToward, vent } from './parts';

/** Yaw of the entrance hall. */
const NOSE = -0.36;
const SLOPE = 0.56;

/** Yaw of the shell vault and the way its drawers come out. */
const VAULT = -0.07;
const VAULT_AT: Vec3 = [-1.09, 0, 0.12];
/** Work arms: yaw of the pedestals, shoulder and elbow as [distance from the axis, height]. */
const ARMS = [1.56, -1.78] as const;
const AXIS = -0.02;
const SHOULDER = [0.79, 0.98] as const;
const ELBOW = [0.76, 1.6] as const;
const TIP = [0.09, 1.44] as const;
/** Axis of the test cannon. */
const BORE = 1.24;

const HOT = tint(S.bile, 0xff6a12, { glow: 1.0 });
/** The same heat where the sun falls on it. */
const COALS = tint(S.bile, 0xff4a06, { glow: 0.55 });
/** Splinters thrown off the weld. */
const EMBERS = tint(S.lightWarm, 0xffb040, { glow: 3 });
const WELD = tint(S.lightBlue, 0xd8ecff, { glow: 7 });

/**
 * Weapons laboratory: a test cannon turning in a round pit, worked on by two arms; a vault whose drawers bring out shells,
 * a hall with a furnace under its ridge, and free-standing test towers of different heights.
 */
export function armory(): Model {
  const b = new ModelBuilder();
  const at = (a: number, [d, y]: readonly [number, number]): Vec3 => [Math.sin(a) * d, y, AXIS + Math.cos(a) * d];
  b.part('body').part('gun', [0, BORE, AXIS]).part('barrel', [0, BORE, AXIS], 'gun').part('pit', [0, 0.95, AXIS]).part('furnace', [0, 0.6, AXIS])
    .part('armA', at(ARMS[0], SHOULDER)).part('foreA', at(ARMS[0], ELBOW), 'armA').part('weldA', at(ARMS[0], TIP), 'foreA')
    .part('armB', at(ARMS[1], SHOULDER)).part('foreB', at(ARMS[1], ELBOW), 'armB').part('weldB', at(ARMS[1], TIP), 'foreB')
    .part('drawerA', VAULT_AT).part('drawerB', VAULT_AT)
    .part('fanBack', [0.2, 0.7, -1.02]).part('ramA', [-0.93, 1, -0.62]).part('ramB', [-0.3, 1, -1.08]).part('ramC', [1.08, 0.7, 0.62])
    .part('slab', [-0.55, 0.45, -0.78]).part('column', [0.93, 0.72, -0.6]).part('lamps', [0, 0.5, 0]);
  const r = new Rig(b, 'body');

  turbine(r.frame([0, 0, AXIS]));
  cannon(r.on('gun').frame([0, 0, AXIS]));
  ARMS.forEach((a, i) => workArm(r.frame([0, 0, AXIS], a), i ? 'B' : 'A'));
  vault(r.frame(VAULT_AT, VAULT));
  entrance(r.frame([0, 0, -0.02], NOSE));
  towerLeft(r.frame([-0.93, 0, -0.62]));
  towerRight(r.frame([0.93, 0, -0.6]));
  backYard(r);

  // Front right: short test column on an arm that comes out of the core
  const c = r.frame([1.08, 0, 0.62]);
  footing(c, 0.28, 0.17, T.pale, 20);
  c.add(lathe([[0.19, 0.16], [0.19, 0.3], [0.165, 0.33], [0.165, 0.6], [0.18, 0.63], [0.18, 0.7]], 16, true), L.casing);
  c.add(lathe([[0.17, 0.4], [0.176, 0.41], [0.176, 0.5], [0.17, 0.51]], 16, true), S.armor);
  c.on('ramC').add(cylinder(0.13, 0.13, 0.3, 14), S.steel, [0, 0.64, 0]);
  slotCap(c.on('ramC'), 0.74, 0.17, 0.16);
  const arm = r.frame([0, 0, -0.02], 1.03);
  arm.add(plate([[0.7, 0.34], [0.98, 0.3], [1.1, 0.36], [1.1, 0.66], [0.98, 0.72], [0.7, 0.6]], 0.2, 0.03), L.casing, [0, 0, 0], [0, -Math.PI / 2, 0]);
  arm.add(plate([[0.78, 0.58], [0.98, 0.7], [1.06, 0.67], [1.06, 0.72], [0.97, 0.76], [0.76, 0.64]], 0.24, 0.014), S.armor, [0, 0, 0], [0, -Math.PI / 2, 0]);
  for (const s of [1, -1]) arm.add(chip(0.012, 0.1, 0.18), T.black, [0.102 * s, 0.48, 0.9]);

  // Coolant plant feeding the hall and the test column
  const g = r.frame([0.55, 0, 0.92], 0.5);
  g.add(box(0.4, 0.1, 0.4, { bevel: 0.02 }), S.gunmetal, [0, 0.05, 0]);
  g.add(slab(0.38, 0.3, 0.38, 0.09, 0.03, 0.94), L.orange, [0, 0.23, 0]);
  g.add(slab(0.28, 0.08, 0.28, 0.06, 0.02, 0.9), S.gunmetal, [0, 0.4, 0]);
  roundLamp(g, [0, 0.455, 0], 0.052);
  for (const s of [1, -1]) {
    g.add(box(0.05, 0.27, 0.12, { bevel: 0.012, taper: [0.7, 0.9] }), L.casing, [0.195 * s, 0.22, 0.05]);
    g.add(chip(0.09, 0.02, 0.05), T.black, [0.13 * s, 0.388, 0.15], [0.2, 0, 0]);
  }
  g.add(box(0.2, 0.17, 0.03, { bevel: 0.01 }), T.pale, [0, 0.23, 0.192], [-0.06, 0, 0]);
  g.add(chip(0.13, 0.02, 0.01), T.black, [0, 0.26, 0.21]).add(chip(0.09, 0.02, 0.01), T.black, [0, 0.22, 0.212]);
  g.add(chip(0.05, 0.025, 0.012), L.green, [0.05, 0.18, 0.214]);

  const hose = { fill: 0.7, depth: 0.13, segments: 10 } as const;
  jointedPipe(r, [[-0.1, 0.17, 1.02], [0.08, 0.17, 1.17], [0.3, 0.17, 1.15], [0.43, 0.18, 1.0]], 0.09, 12, hose);
  jointedPipe(r, [[0.72, 0.18, 0.88], [0.83, 0.18, 0.86], [0.93, 0.16, 0.74]], 0.09, 6, { ...hose, surface: T.pale });
  // Collars where the hoses plug in
  r.add(cylinder(0.12, 0.12, 0.05, 12), S.hazard, [-0.06, 0.17, 1.07], [Math.PI / 2, 0.85, 0]);
  r.add(cylinder(0.12, 0.12, 0.05, 12), S.hazard, [0.4, 0.17, 1.06], [Math.PI / 2, -0.6, 0]);

  return b.build({ height: 1.95, radius: 1.6 }, animate);
}

function animate(p: Poses, s: AnimState): void {
  const t = s.time;
  const w = s.busy;
  const hurt = Math.max(0, 0.5 - s.health) * 2;

  // The cannon keeps turning on its table; at work it is also swung about and test-fired
  p.gun.ry = t * 0.17 + w * 0.45 * Math.sin(t * 0.8);
  p.gun.rx = -0.03 - 0.03 * Math.sin(t * 0.6) + hurt * 0.1;

  // One work cycle of 4.5 s: weld, lift the arms clear, fire one shot, reach in again
  const u = frac(t / 4.5);
  const clear = ramped(u, 0.6, 0.68) - ramped(u, 0.88, 0.98);
  const shot = u > 0.74 ? Math.exp(-(u - 0.74) * 22) * smooth((u - 0.74) / 0.008) : 0;
  p.barrel.z = -0.17 * shot * w;
  p.gun.y = -0.015 * shot * w;
  const reach = w * (1 - clear);
  for (let i = 0; i < 2; i++) {
    const drift = Math.sin(t * 0.45 + i * 2.2);
    const work = Math.sin(t * 2.1 + i * 1.7);
    // At rest both arms stand raised and sway a little
    const up = 0.3 * (1 - reach) + 0.05 * drift * (1 - w) + 0.03 * work * reach;
    const fold = 0.62 * (1 - reach) + 0.12 * drift * (1 - w) - 0.05 * work * reach;
    lean(p[i ? 'armB' : 'armA'], i, up * (1 - hurt * 0.4));
    lean(p[i ? 'foreB' : 'foreA'], i, fold - hurt * 0.5 * (1 - w));
    const lit = reach > 0.9 && jitter(Math.floor(t * 24) + i * 31) > 0.35 && Math.sin(t * 3.1 + i * 2) > -0.55;
    const weld = p[i ? 'weldB' : 'weldA'];
    weld.sx = weld.sy = weld.sz = lit ? 0.7 + 0.6 * jitter(Math.floor(t * 24) + i * 7) : 0.001;
    weld.ry = Math.floor(t * 24) * 1.9;
  }

  // Heat comes up through the ridge of the hall and round the pit
  p.pit.y = -0.05 + w * (0.05 + 0.008 * Math.sin(t * 5));
  p.furnace.y = -0.05 + 0.05 * w;

  // Drawers: one looks out now and then, at work they run in turn
  const calm = frac(t / 14 + s.seed * 0.37);
  const peek = 0.24 * (ramped(calm, 0.1, 0.22) - ramped(calm, 0.4, 0.55));
  slide(p.drawerA, peek * (1 - w) + 0.4 * w * trip(frac(t / 5)));
  slide(p.drawerB, 0.4 * w * trip(frac(t / 5 + 0.5)));

  // Test rams stay down until something is being researched, then pump out of step
  p.ramA.y = ram(t * 0.42) * 0.2 * w;
  p.ramB.y = ram(t * 0.42 + 0.36) * 0.17 * w;
  p.ramC.y = ram(t * 0.42 + 0.7) * 0.15 * w;
  p.ramA.ry = 0.5 * Math.sin(t * 0.7) * (0.3 + w);
  p.fanBack.ry = t * 2.2;
  p.lamps.y = blink(t, 1.8, 0.5, s.seed) ? 0 : -0.05;
  tipToward(p.slab, -0.6, -0.8, hurt * 0.09);

  if (s.build < 1) {
    // Gun and arms are lifted in when the pit is ready for them
    const hung = 0.001 + ramped(s.build, 0.74, 0.8);
    const armed = 0.001 + ramped(s.build, 0.86, 0.92);
    p.gun.sx = p.gun.sy = p.gun.sz = hung;
    p.armA.sx = p.armA.sy = p.armA.sz = armed;
    p.armB.sx = p.armB.sy = p.armB.sz = armed;
    p.drawerA.sx = p.drawerA.sy = p.drawerA.sz = ramped(s.build, 0.5, 0.52) + 0.001;
    p.drawerB.sx = p.drawerB.sy = p.drawerB.sz = p.drawerA.sx;
  }
  if (s.death > 0) {
    const d = s.death;
    // The table breaks: the gun drops nose first into the rim, the arms lose their pressure
    const drop = crash(d, 0.12, 0.45);
    p.gun.rx = 0.36 * drop;
    p.gun.rz = 0.2 * drop;
    p.gun.y = -0.05 * drop;
    p.barrel.z = 0;
    lean(p.armA, 0, 0.3 + 0.55 * crash(d, 0.2, 0.6));
    lean(p.armB, 1, 0.3 + 0.35 * crash(d, 0.3, 0.75));
    lean(p.foreA, 0, 0.62 + 1.1 * crash(d, 0.25, 0.65));
    lean(p.foreB, 1, 0.62 - 1.3 * crash(d, 0.15, 0.5));
    p.weldA.sx = p.weldA.sy = p.weldA.sz = p.weldB.sx = p.weldB.sy = p.weldB.sz = 0.001;
    tipToward(p.slab, -0.6, -0.8, 1.15 * crash(d, 0.3, 0.85));
    tipToward(p.column, 0.9, 0.44, 0.7 * crash(d, 0.45, 1));
    p.ramA.y = 0.12 * (1 - drop);
    p.ramB.rz = 0.16 * drop;
    p.ramC.rx = 0.2 * drop;
    p.pit.y = p.furnace.y = jitter(Math.floor(d * 20)) < 0.5 - d ? 0 : -0.05;
    p.lamps.y = -0.05;
    slide(p.drawerA, 0.3 * drop);
  }
}

/** Raise a joint of arm `i`: positive swings its far end up and away from the cannon. */
function lean(joint: Poses[string], i: number, angle: number): void {
  tipToward(joint, Math.sin(ARMS[i]), Math.cos(ARMS[i]), angle);
}

function slide(drawer: Poses[string], out: number): void {
  drawer.x = Math.sin(VAULT) * out;
  drawer.z = Math.cos(VAULT) * out;
}

/** Drawer trip: out, wait, back, wait. */
const trip = (u: number): number => ramped(u, 0.05, 0.25) - ramped(u, 0.55, 0.8);

/** Slow lift, short hold, fast drop. */
function ram(phase: number): number {
  const u = phase - Math.floor(phase);
  if (u < 0.5) return smooth(u * 2);
  return u < 0.68 ? 1 : u < 0.76 ? 1 - ((u - 0.68) / 0.08) ** 2 : 0;
}

function turbine(r: Rig): void {
  r.add(lathe([[0.74, 0], [0.74, 0.2], [0.7, 0.24]], 28, true), L.casingDark);
  r.add(lathe([[0.71, 0.22], [0.72, 0.24], [0.72, 0.29], [0.7, 0.31], [0.62, 0.31]], 28, true), L.orange);
  r.add(lathe([[0.6, 0.3], [0.6, 0.72]], 28, true), S.frame);
  // Lit windows and struts in the waist
  radial(16, 0.1, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(chip(0.05, 0.4, 0.07), S.steel, [0.09, 0.5, 0.61]);
    if (i % 2 === 0) f.add(chip(0.12, 0.09, 0.015), L.greenSoft, [0, 0.55, 0.602]);
    else f.add(chip(0.12, 0.2, 0.02), L.casing, [0, 0.5, 0.602]);
  });

  // Cowl: fat rounded lip round a wide pit
  r.add(lathe([[0.58, 0.68], [0.65, 0.72], [0.665, 0.78], [0.665, 0.94], [0.63, 1.0]], 32, true), T.pale);
  r.add(lathe([[0.63, 1.0], [0.6, 1.035], [0.56, 1.05]], 32, true), S.hull);
  r.add(lathe([[0.56, 1.05], [0.52, 1.055], [0.495, 1.03], [0.485, 0.97]], 32, true), T.pale);
  r.add(lathe([[0.485, 0.97], [0.48, 0.9], [0.4, 0.9]], 32, true), L.casingDark);
  r.add(lathe([[0.462, 0.915], [0.45, 0.925], [0.438, 0.915]], 32), L.greenSoft);
  r.on('pit').add(lathe([[0.47, 0.925], [0.462, 0.945], [0.43, 0.945], [0.42, 0.925]], 32), HOT);
  radial(16, 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    // Raked cooling ribs down the outside, guide vanes down the throat
    f.add(chip(0.05, 0.2, 0.035), S.steel, [0, 0.855, 0.668], [0, 0, 0.25]);
  });
  // Eight clamps over the lip, team-coloured inlays between them
  radial(8, Math.PI / 8, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.17, 0.05, 0.13, { bevel: 0.014 }), S.gunmetal, [0, 1.045, 0.565], [0.2, 0, 0]);
    for (const x of [-0.035, 0.035]) f.add(chip(0.028, 0.025, 0.09), L.casing, [x, 1.07, 0.57], [0.2, 0, 0]);
    r.add(arcSweep([[0.638, 0.985], [0.645, 1.0], [0.61, 1.05], [0.565, 1.066], [0.565, 1.045]], a + 0.19, a + Math.PI / 4 - 0.19, 3), S.armor);
  });

  // Shoulder armour: four overlapping two-piece shields, gapped where the hall and the bridges join
  for (const [a, half] of [[-1.18, 0.27], [0.36, 0.3], [2.62, 0.3], [-2.62, 0.3]] as const) {
    r.add(arcSweep([[0.86, 0.3], [0.9, 0.33], [0.9, 0.5], [0.73, 0.76], [0.69, 0.76], [0.69, 0.7], [0.83, 0.48], [0.83, 0.3]], a - half, a + half, 4), S.armor);
    r.add(arcSweep([[0.905, 0.36], [0.915, 0.37], [0.915, 0.46], [0.905, 0.47]], a - half * 0.8, a + half * 0.8, 3), S.gunmetal);
    r.add(arcSweep([[0.92, 0.2], [0.94, 0.22], [0.94, 0.3], [0.9, 0.34], [0.8, 0.34], [0.8, 0.2]], a - half * 0.86, a + half * 0.86, 4), T.pale);
    const f = r.frame([0, 0, 0], a);
    f.add(box(0.16, 0.03, 0.17, { bevel: 0.01 }), S.armorDark, [0, 0.645, 0.825], [0.99, 0, 0]);
    for (let k = 0; k < 3; k++) f.add(chip(0.12, 0.014, 0.018), S.gunmetal, [0, 0.685 - k * 0.045, 0.818 + k * 0.03], [0.99, 0, 0]);
    for (const s of [1, -1]) f.add(chip(0.01, 0.014, 0.25), T.black, [0.115 * s, 0.633, 0.822], [0.99, 0.08 * s, 0]);
    f.add(box(0.26, 0.05, 0.03, { bevel: 0.01 }), L.casing, [0, 0.27, 0.945]);
    f.add(chip(0.05, 0.025, 0.02), L.amber, [0.07, 0.272, 0.957]);
  }

  // Bridges to the rear towers
  for (const a of [2.13, -2.13]) {
    const f = r.frame([0, 0, 0], a);
    f.add(loft([[0.1, 0.4, 0.62, 0.05], [0.44, 0.34, 0.6, 0.05]]), a > 0 ? L.orange : T.pale, [0, 0, 0.86]);
    f.add(slab(0.38, 0.12, 0.5, 0.07, 0.03, 0.9), S.armor, [0, 0.5, 0.84]);
    f.add(chip(0.2, 0.02, 0.2), S.gunmetal, [0, 0.561, 0.82]);
    roundLamp(f, [0, 0.58, 0.82], 0.045);
    for (const s of [1, -1]) f.add(chip(0.012, 0.13, 0.3), T.black, [0.193 * s, 0.26, 0.9]);
  }
}

/** Test cannon in a fork on its turntable, lying across the whole pit. Local +Z is the muzzle. */
function cannon(r: Rig): void {
  // Table: ring, spokes and a warning edge
  r.add(lathe([[0.405, 0.9], [0.415, 0.93], [0.415, 0.965], [0.39, 0.985], [0.12, 0.985]], 32, true), L.casing);
  r.add(lathe([[0.39, 0.9865], [0.33, 0.9865]], 32), S.hazard);
  radial(12, 0, (a) => r.frame([0, 0, 0], a).add(chip(0.07, 0.006, 0.066), T.black, [0, 0.9865, 0.36], [0, 0.7, 0]));
  radial(6, 0.5, (a) => r.frame([0, 0, 0], a).add(chip(0.09, 0.02, 0.12), S.gunmetal, [0, 0.985, 0.24]));
  for (const s of [1, -1]) {
    r.add(plate([[-0.2, 0.96], [0.2, 0.96], [0.17, 1.08], [0.08, 1.31], [-0.08, 1.31], [-0.17, 1.08]], 0.06, 0.016), S.armor, [0.19 * s, 0, 0], [0, -Math.PI / 2, 0]);
    r.add(plate([[-0.1, 1.0], [0.1, 1.0], [0.05, 1.13], [-0.05, 1.13]], 0.02, 0.004), S.gunmetal, [0.225 * s, 0, 0], [0, -Math.PI / 2, 0]);
    r.add(cylinder(0.07, 0.07, 0.05, 14, 0.012), S.steel, [0.225 * s, BORE, 0], [0, 0, Math.PI / 2]);
    r.add(rod(0.035, 0.07, 8), S.brass, [0.225 * s, BORE, 0], [0, 0, Math.PI / 2]);
  }
  // Receiver: pale shell, breech and counterweight
  r.add(box(0.31, 0.27, 0.46, { bevel: 0.04, taper: [0.8, 0.94] }), T.shell, [0, BORE, -0.03]);
  r.add(box(0.14, 0.04, 0.34, { bevel: 0.012 }), S.gunmetal, [0, BORE + 0.145, -0.04]);
  for (let i = 0; i < 3; i++) r.add(chip(0.11, 0.02, 0.04), T.mid, [0, BORE + 0.167, -0.13 + i * 0.08]);
  r.add(box(0.27, 0.23, 0.19, { bevel: 0.035, taper: [0.85, 0.8] }), S.gunmetal, [0, BORE, -0.35]);
  r.add(cylinder(0.1, 0.115, 0.1, 14, 0.015), S.steel, [0, BORE, -0.47], [Math.PI / 2, 0, 0]);
  r.add(box(0.2, 0.04, 0.06, { bevel: 0.01 }), L.orange, [0, BORE + 0.115, -0.35]);
  for (const s of [1, -1]) {
    r.add(cylinder(0.038, 0.038, 0.3, 10, 0.01), S.steel, [0.1 * s, BORE + 0.09, 0.3], [Math.PI / 2, 0, 0]);
    r.add(chip(0.012, 0.05, 0.2), L.orange, [0.157 * s, BORE - 0.03, -0.08]);
  }
  // Barrel in its jacket; slides back when a shot is tested
  const g = r.on('barrel');
  g.add(lathe([[0.095, 0.1], [0.095, 0.66], [0.062, 0.66], [0.055, 0.5]], 18, true), S.gunmetal, [0, BORE, 0], [Math.PI / 2, 0, 0]);
  g.add(lathe([[0.1, 0.18], [0.13, 0.2], [0.13, 0.43], [0.115, 0.45], [0.1, 0.45]], 18, true), T.shell, [0, BORE, 0], [Math.PI / 2, 0, 0]);
  g.add(lathe([[0.1305, 0.29], [0.136, 0.295], [0.136, 0.345], [0.1305, 0.35]], 18, true), L.orange, [0, BORE, 0], [Math.PI / 2, 0, 0]);
  g.add(box(0.27, 0.21, 0.13, { bevel: 0.03 }), T.shell, [0, BORE, 0.625]);
  for (const z of [0.6, 0.645]) g.add(chip(0.282, 0.1, 0.02), T.black, [0, BORE, z]);
  g.add(cylinder(0.07, 0.07, 0.012, 14), T.black, [0, BORE, 0.692], [Math.PI / 2, 0, 0]);
}

/** Work arm on a pedestal at the shoulder of the drum. Built reaching over the cannon; local +Z points outward. */
function workArm(r: Rig, side: 'A' | 'B'): void {
  const [sd, sy] = SHOULDER;
  const [ed, ey] = ELBOW;
  const [td, ty] = TIP;
  const across: Vec3 = [0, 0, Math.PI / 2];
  r.add(plate([[0.6, 0.3], [0.94, 0.3], [0.94, 0.52], [0.87, 0.9], [0.71, 0.9], [0.6, 0.7]], 0.24, 0.03), L.casingDark, [0, 0, 0], [0, -Math.PI / 2, 0]);
  r.add(box(0.27, 0.05, 0.2, { bevel: 0.014 }), L.orange, [0, 0.88, 0.79]);
  for (const s of [1, -1]) r.add(box(0.04, 0.17, 0.15, { bevel: 0.014 }), S.steel, [0.095 * s, 0.95, sd]);
  r.add(cylinder(0.05, 0.05, 0.27, 12, 0.012), S.brass, [0, sy, sd], across);

  const upper = r.on(side === 'A' ? 'armA' : 'armB');
  upper.add(plate([[sd - 0.05, sy - 0.05], [sd + 0.06, sy - 0.04], [sd + 0.085, sy + 0.24], [ed + 0.055, ey + 0.03], [ed - 0.05, ey + 0.04], [ed - 0.03, sy + 0.24]], 0.12, 0.022), T.pale, [0, 0, 0], [0, -Math.PI / 2, 0]);
  upper.add(plate([[sd + 0.02, sy + 0.1], [sd + 0.1, sy + 0.12], [sd + 0.105, sy + 0.38], [sd + 0.03, sy + 0.42]], 0.15, 0.018), S.armor, [0, 0, 0], [0, -Math.PI / 2, 0]);
  upper.piston([0.085, sy + 0.08, sd - 0.06], [0.085, ey - 0.06, ed - 0.09], 0.024);
  upper.add(cylinder(0.075, 0.075, 0.17, 14, 0.014), S.steel, [0, ey, ed], across);
  upper.add(rod(0.038, 0.19, 8), S.brass, [0, ey, ed], across);

  const fore = r.on(side === 'A' ? 'foreA' : 'foreB');
  const slope = Math.atan2(ey - ty, ed - td);
  const along = (k: number, up = 0): Vec3 => [0, ey + (ty - ey) * k + up * Math.cos(slope), ed + (td - ed) * k - up * Math.sin(slope)];
  fore.add(box(0.1, 0.1, 0.42, { bevel: 0.022, taper: [0.9, 0.9] }), T.pale, along(0.4), [-slope, 0, 0]);
  fore.add(box(0.13, 0.05, 0.26, { bevel: 0.014 }), S.armor, along(0.34, 0.05), [-slope, 0, 0]);
  fore.add(box(0.085, 0.13, 0.12, { bevel: 0.02 }), S.gunmetal, along(0.76), [-slope, 0, 0]);
  fore.add(chip(0.09, 0.02, 0.05), L.amber, along(0.76, 0.068), [-slope, 0, 0]);
  fore.add(horn([along(0.82), along(0.93, 0.02), [0, ty + 0.03, td + 0.02], [0, ty - 0.03, td]], 0.03, 0.014, 6, 6), S.steel);
  fore.pipe([[0.06, ey + 0.05, ed - 0.03], [0.075, ey + 0.03, ed - 0.25], [0.05, ty + 0.13, td + 0.2]], 0.014, S.rubber, 5);

  // Spark: a burning point, its glow on the metal and a few flying splinters
  const spark = r.on(side === 'A' ? 'weldA' : 'weldB');
  spark.add(rod(0.05, 0.07, 6, 0.012), WELD, [0, ty - 0.03, td]);
  spark.add(rod(0.1, 0.012, 9, 0.07), EMBERS, [0, ty - 0.055, td]);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3;
    const d = 0.1 + (i % 3) * 0.05;
    spark.add(rod(0.011, 0.13, 4, 0.003), i % 2 ? WELD : EMBERS, [Math.sin(a) * d, ty + 0.05 + (i % 2) * 0.06, td + Math.cos(a) * d], [Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8]);
  }
}

/** Shell vault: a low armoured bunker with two drawers that come out toward local +Z over a marked apron. */
function vault(r: Rig): void {
  r.add(slab(0.62, 0.08, 1.0, 0.07, 0.02, 0.98), L.casingDark, [0, 0.04, 0.27]);
  r.add(chip(0.5, 0.008, 0.36), S.gunmetal, [0, 0.082, 0.54]);
  for (const x of [-0.235, -0.025, 0.025, 0.235]) r.add(chip(0.016, 0.018, 0.36), S.steel, [x, 0.09, 0.54]);
  hazard(r, [0, 0.082, 0.745], 0.5, 0.05);
  const roof: Vec3 = [0, -Math.PI / 2, 0];
  for (const x of [-0.28, 0, 0.28]) r.add(plate([[-0.22, 0.05], [0.36, 0.05], [0.36, 0.26], [0.28, 0.36], [-0.22, 0.42]], x ? 0.05 : 0.04, 0.014), x ? L.casing : S.gunmetal, [x, 0, 0], roof);
  r.add(plate([[-0.24, 0.05], [-0.2, 0.05], [-0.2, 0.42], [-0.24, 0.4]], 0.6, 0.01), L.casingDark, [0, 0, 0], roof);
  r.add(plate([[-0.25, 0.36], [0.04, 0.33], [0.04, 0.4], [-0.25, 0.43]], 0.6, 0.014), L.casing, [0, 0, 0], roof);
  r.add(plate([[0.055, 0.33], [0.27, 0.31], [0.37, 0.24], [0.4, 0.26], [0.29, 0.385], [0.055, 0.41]], 0.6, 0.018), S.armor, [0, 0, 0], roof);
  r.add(chip(0.36, 0.012, 0.03), S.gunmetal, [0, 0.4, 0.17], [0.1, 0, 0]);
  r.add(box(0.24, 0.05, 0.22, { bevel: 0.014 }), T.pale, [-0.12, 0.41, -0.05], [0.1, 0, 0]);
  for (let i = 0; i < 4; i++) r.add(chip(0.19, 0.016, 0.02), S.gunmetal, [-0.12, 0.44 - i * 0.004, -0.12 + i * 0.045], [0.5, 0, 0]);
  roundLamp(r, [0.15, 0.41, -0.06], 0.04, L.amber);
  for (const x of [-0.15, 0.15]) r.add(chip(0.07, 0.022, 0.03), L.green, [x, 0.288, 0.372], [0.85, 0, 0]);
  jointedPipe(r, [[0.3, 0.2, -0.05], [0.4, 0.2, -0.03], [0.5, 0.24, 0.02]], 0.07, 5, { fill: 0.7, depth: 0.13 });
  for (const side of [-1, 1]) {
    const f = r.on(side < 0 ? 'drawerA' : 'drawerB');
    const x = side * 0.13;
    f.add(box(0.21, 0.035, 0.5, { bevel: 0.008 }), S.gunmetal, [x, 0.115, 0.09]);
    f.add(box(0.215, 0.19, 0.03, { bevel: 0.01 }), T.pale, [x, 0.185, 0.345]);
    f.add(chip(0.1, 0.022, 0.02), L.orange, [x, 0.22, 0.362]).add(chip(0.12, 0.02, 0.024), S.gunmetal, [x, 0.15, 0.362]);
    for (const z of [-0.09, 0.2]) f.add(box(0.2, 0.06, 0.03, { bevel: 0.008 }), S.steel, [x, 0.145, z]);
    for (const dx of [-0.052, 0.052]) {
      f.add(cylinder(0.044, 0.044, 0.31, 10, 0.006), S.brass, [x + dx, 0.185, 0.0], [Math.PI / 2, 0, 0]);
      f.add(cylinder(0.008, 0.044, 0.13, 10, 0.003), T.pale, [x + dx, 0.185, 0.22], [Math.PI / 2, 0, 0]);
      f.add(rod(0.047, 0.03, 10), L.orange, [x + dx, 0.185, 0.12], [Math.PI / 2, 0, 0]);
    }
  }
}

/** Entrance hall: pale side walls, a team-coloured roof running down to the door, an equipment spine on the ridge. */
function entrance(r: Rig): void {
  const profile = (outline: ReadonlyArray<readonly [number, number]>, w: number): ReturnType<typeof plate> => plate(outline, w, 0.022);
  const flat: Vec3 = [0, -Math.PI / 2, 0];
  r.add(profile([[0.5, 0], [1.33, 0], [1.38, 0.12], [1.34, 0.27], [0.66, 0.7], [0.5, 0.7]], 0.46), T.pale, [0, 0, 0], flat);
  r.add(profile([[0.52, 0.58], [1.3, 0.2], [1.37, 0.24], [1.335, 0.37], [1.27, 0.4], [0.68, 0.8], [0.52, 0.82]], 0.36), S.armor, [0, 0, 0], flat);
  for (const s of [1, -1]) {
    // Side skirts: dark plinth, stepped wall panels and buttress fins
    r.add(profile([[0.6, 0], [1.3, 0], [1.34, 0.08], [1.3, 0.14], [0.6, 0.18]], 0.05), L.casingDark, [0.25 * s, 0, 0], flat);
    r.add(profile([[0.82, 0.2], [1.24, 0.17], [1.25, 0.25], [0.84, 0.5]], 0.035), S.hull, [0.24 * s, 0, 0], flat);
    r.add(profile([[0.9, 0.24], [1.14, 0.215], [1.14, 0.26], [0.9, 0.41]], 0.05), T.black, [0.236 * s, 0, 0], flat);
    for (const z of [0.95, 1.02, 1.09]) r.add(chip(0.02, 0.17, 0.02), S.steel, [0.258 * s, 0.3 - (z - 0.95) * 0.4, z], [0.3, 0, 0]);
    // Raised lip along each edge of the roof
    r.add(profile([[0.62, 0.8], [1.24, 0.385], [1.3, 0.385], [1.3, 0.43], [0.66, 0.875]], 0.06), S.armor, [0.2 * s, 0, 0], flat);
    r.add(profile([[0.72, 0.765], [1.18, 0.455], [1.18, 0.47], [0.74, 0.78]], 0.018), S.gunmetal, [0.135 * s, 0.012, 0], flat);
  }
  // Ridge: glass roof of the furnace between dark kerbs, lit from below while there is work
  const on = (d: number, up: number): Vec3 => [0, 0.606 + d * -Math.sin(SLOPE) + up * Math.cos(SLOPE), 0.97 + d * Math.cos(SLOPE) + up * Math.sin(SLOPE)];
  r.add(box(0.21, 0.07, 0.62, { bevel: 0.022, taper: [0.86, 0.94] }), L.casing, on(-0.03, 0.025), [SLOPE, 0, 0]);
  r.add(chip(0.135, 0.012, 0.5), S.glass, on(-0.04, 0.062), [SLOPE, 0, 0]);
  r.on('furnace').add(chip(0.125, 0.02, 0.48), COALS, on(-0.04, 0.066), [SLOPE, 0, 0]);
  for (let i = 0; i < 6; i++) r.add(chip(0.17, 0.028, 0.02), S.gunmetal, on(-0.29 + i * 0.1, 0.072), [SLOPE, 0, 0]);
  r.add(chip(0.1, 0.016, 0.03), L.green, on(0.255, 0.064), [SLOPE, 0, 0]);
  // Hood over the door: seam, grab bar and bolts
  r.add(chip(0.3, 0.012, 0.012), T.black, on(0.33, 0.062), [SLOPE, 0, 0]);
  r.add(chip(0.14, 0.014, 0.05), S.gunmetal, [0, 0.33, 1.35], [1.2, 0, 0]);
  for (const s of [1, -1]) r.add(rod(0.014, 0.02, 6), T.pale, [0.13 * s, 0.33, 1.352], [1.2, 0, 0]);

  // Blast door on the nose
  r.add(box(0.32, 0.24, 0.06, { bevel: 0.02 }), S.gunmetal, [0, 0.13, 1.36], [-0.16, 0, 0]);
  r.add(box(0.24, 0.17, 0.04, { bevel: 0.012 }), L.casing, [0, 0.105, 1.385], [-0.16, 0, 0]);
  for (const y of [0.07, 0.13]) r.add(chip(0.22, 0.012, 0.01), T.black, [0, y, 1.405 - y * 0.08], [-0.16, 0, 0]);
  r.add(chip(0.12, 0.024, 0.02), L.amber, [0, 0.222, 1.385]);
  hazard(r, [0, 0.012, 1.42], 0.3, 0.07);
}

/** Tall tower: a flask-shaped casing with a ram on top, and the big signal slab leaning away from the core. */
function towerLeft(r: Rig): void {
  footing(r, 0.44, 0.24);
  r.add(lathe([[0.31, 0.22], [0.31, 0.32], [0.27, 0.36], [0.27, 0.42]], 20, true), T.pale);
  r.add(lathe([[0.27, 0.4], [0.36, 0.47], [0.375, 0.5], [0.375, 0.74], [0.35, 0.79], [0.28, 0.81]], 20, true), L.casingDark);
  radial(10, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(box(i % 2 ? 0.16 : 0.05, 0.25, i % 2 ? 0.05 : 0.03, { bevel: 0.014 }), i % 2 ? S.armor : L.casing, [0, 0.62, 0.372]);
    f.add(box(i % 2 ? 0.13 : 0.05, 0.03, 0.1, { bevel: 0.008 }), i % 2 ? S.armor : L.casing, [0, 0.805, 0.31], [0.25, 0, 0]);
    if (i % 2) f.add(chip(0.1, 0.016, 0.012), S.gunmetal, [0, 0.69, 0.397]).add(chip(0.04, 0.05, 0.012), S.gunmetal, [0, 0.58, 0.397]);
  });
  r.add(lathe([[0.26, 0.8], [0.26, 1.0], [0.25, 1.02], [0.2, 1.02]], 20, true), T.pale);
  r.add(lathe([[0.262, 0.9], [0.27, 0.91], [0.27, 0.94], [0.262, 0.95]], 20, true), L.orange);
  const ram = r.on('ramA');
  ram.add(cylinder(0.17, 0.17, 0.34, 16), S.steel, [0, 0.95, 0]);
  ram.add(lathe([[0.2, 1.06], [0.215, 1.08], [0.215, 1.15], [0.18, 1.19], [0.15, 1.2]], 18, true), L.casing);
  ram.add(rod(0.155, 0.02, 18), T.pale, [0, 1.196, 0]);
  ram.add(box(0.3, 0.03, 0.09, { bevel: 0.008 }), S.gunmetal, [0, 1.205, 0], [0, 0.8, 0]);

  // Signal slab: kinked blade with a lit side, standing on its own shoe between the tower and the core
  const shoe = r.frame([0.4, 0, -0.02], 0.35);
  shoe.add(box(0.3, 0.34, 0.34, { bevel: 0.04, taper: [0.8, 0.75] }), L.casingDark, [0, 0.38, 0]);
  const s = shoe.on('slab');
  s.add(plate([[-0.14, 0.4], [0.13, 0.4], [0.13, 0.74], [0.03, 0.98], [-0.04, 1.9], [-0.33, 2.12], [-0.31, 1.36], [-0.24, 1.26], [-0.19, 0.96], [-0.14, 0.86]], 0.1, 0.018), L.casingDark);
  s.add(plate([[-0.055, 1.0], [-0.075, 1.55], [-0.275, 1.62], [-0.27, 1.38], [-0.195, 1.27], [-0.15, 1.0]], 0.15, 0.014), S.armor);
  s.add(plate([[-0.08, 1.6], [-0.095, 1.86], [-0.285, 2.0], [-0.28, 1.67]], 0.14, 0.014), T.pale);
  s.add(box(0.05, 0.62, 0.13, { bevel: 0.015 }), L.casing, [-0.32, 1.72, 0], [0, 0, 0.02]);
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) s.add(chip(0.1, 0.028, 0.012), T.mark, [-0.17 + i * 0.004, 1.5 - i * 0.055, 0.077 * side], [0, 0, 0.32]);
    s.add(chip(0.1, 0.06, 0.012), T.black, [-0.185, 1.78, 0.071 * side], [0, 0, -0.6]);
    s.add(chip(0.08, 0.2, 0.03), S.armor, [0.03, 0.6, 0.05 * side]);
    s.add(cylinder(0.04, 0.04, 0.03, 10, 0.008), S.steel, [0.02, 0.86, 0.055 * side], [Math.PI / 2, 0, 0]);
  }
  s.add(chip(0.014, 0.6, 0.045), L.green, [-0.012, 1.42, 0], [0, 0, 0.075]);
  s.add(rod(0.009, 0.3, 5, 0.004), S.steel, [-0.3, 2.2, 0]);
  s.add(rod(0.026, 0.62, 6), S.steel, [0.12, 0.86, 0], [0, 0, 0.28]);
}

/** Exhaust column held by a leaning strut. */
function towerRight(base: Rig): void {
  footing(base, 0.45, 0.24);
  let r = base;
  r.add(lathe([[0.35, 0.22], [0.36, 0.26], [0.33, 0.58], [0.3, 0.62]], 20, true), L.casingDark);
  r.add(lathe([[0.325, 0.56], [0.34, 0.58], [0.33, 0.65], [0.25, 0.73], [0.19, 0.74]], 20, true), T.pale);
  radial(12, 0.13, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(chip(0.05, 0.3, 0.03), S.steel, [0, 0.41, 0.35], [-0.09, 0, 0]);
    f.add(box(i % 3 ? 0.07 : 0.12, 0.03, 0.09, { bevel: 0.01 }), i % 3 ? L.casing : S.armor, [0, 0.7, 0.285], [0.66, 0, 0]);
    if (i % 3 === 0) f.add(chip(0.05, 0.02, 0.02), L.green, [0, 0.5, 0.357], [-0.09, 0, 0]);
  });
  r = base.on('column');
  ladder(r.frame([0, 0, 0], 0.35), 0.8, 1.4, 0.2);
  r.add(lathe([[0.18, 0.7], [0.18, 1.02], [0.195, 1.03], [0.195, 1.09], [0.175, 1.1], [0.175, 1.3], [0.19, 1.31], [0.19, 1.42], [0.17, 1.44]], 18, true), L.casing);
  r.add(lathe([[0.178, 1.13], [0.186, 1.14], [0.186, 1.26], [0.178, 1.27]], 18, true), S.armor);
  r.add(lathe([[0.183, 0.8], [0.19, 0.81], [0.19, 0.84], [0.183, 0.85]], 18, true), L.orange);
  slotCap(r, 1.44, 0.2, 0.17);
  radial(4, 0.4, (a) => r.frame([0, 0, 0], a).add(chip(0.035, 0.28, 0.02), T.black, [0, 0.92, 0.181]));

  // Strut: shoe on the bridge side, blade leaning in to clasp the column under its cap
  const s = base.frame([0, 0, 0], -Math.PI / 2 + 0.55);
  s.add(plate([[0.28, 0.28], [0.52, 0.28], [0.54, 0.66], [0.4, 0.9], [0.24, 1.36], [0.14, 1.42], [0.14, 1.24], [0.26, 0.82], [0.28, 0.7]], 0.17, 0.025), L.casing, [0, 0, 0], [0, -Math.PI / 2, 0]);
  s.add(plate([[0.435, 0.9], [0.285, 1.32], [0.245, 1.34], [0.4, 0.88]], 0.13, 0.01), S.armor, [0, 0, 0.012], [0, -Math.PI / 2, 0]);
  s.add(chip(0.05, 0.2, 0.012), L.green, [0, 0.5, 0.546], [-0.05, 0, 0]);
  s.add(cylinder(0.05, 0.05, 0.2, 10), S.steel, [0, 0.72, 0.4], [0, 0, Math.PI / 2]);
  s.add(rod(0.022, 0.5, 6), S.steel, [0, 0.55, 0.28], [0.35, 0, 0]);
}

/** Rungs between two rails on a wall facing local +Z at distance `z`. */
function ladder(r: Rig, y0: number, y1: number, z: number): void {
  for (const s of [1, -1]) r.add(chip(0.012, y1 - y0, 0.014), S.steel, [0.04 * s, (y0 + y1) / 2, z + 0.02]);
  for (let y = y0 + 0.03; y < y1; y += 0.055) r.add(chip(0.08, 0.01, 0.012), S.steel, [0, y, z + 0.02]);
}

/** Second, smaller turbine and the relay mast at the back. */
function backYard(r: Rig): void {
  const d = r.frame([0.2, 0, -1.02]);
  footing(d, 0.36, 0.14, L.casing);
  d.add(lathe([[0.31, 0.12], [0.31, 0.5], [0.29, 0.52]], 20, true), L.casingDark);
  radial(10, 0, (a) => d.frame([0, 0, 0], a).add(chip(0.06, 0.32, 0.03), L.casing, [0, 0.32, 0.312]));
  d.add(lathe([[0.29, 0.5], [0.34, 0.54], [0.345, 0.62], [0.31, 0.71], [0.24, 0.74], [0.21, 0.72], [0.2, 0.62], [0.2, 0.5]], 20, true), T.pale);
  d.add(lathe([[0.345, 0.56], [0.353, 0.57], [0.353, 0.6], [0.345, 0.61]], 20, true), S.armor);
  d.add(rod(0.2, 0.01, 20), T.black, [0, 0.55, 0]);
  const f = d.on('fanBack');
  f.add(cylinder(0.05, 0.06, 0.08, 10), S.steel, [0, 0.66, 0]);
  radial(5, 0, (a) => f.frame([0, 0, 0], a).add(chip(0.09, 0.01, 0.14), S.steel, [0, 0.65, 0.115], [0, 0, 0.5]));

  const m = r.frame([-0.3, 0, -1.08]);
  footing(m, 0.2, 0.14, L.casing, 16);
  m.add(lathe([[0.12, 0.12], [0.12, 0.4], [0.09, 0.46], [0.09, 0.98]], 14, true), T.pale);
  m.add(lathe([[0.095, 0.62], [0.105, 0.63], [0.105, 0.68], [0.095, 0.69]], 14, true), L.orange);
  const ram = m.on('ramB');
  ram.add(lathe([[0.1, 0.9], [0.165, 0.94], [0.165, 1.17], [0.15, 1.2]], 16, true), L.casingDark);
  ram.add(lathe([[0.168, 1.0], [0.174, 1.01], [0.174, 1.1], [0.168, 1.11]], 16, true), S.armor);
  slotCap(ram, 1.18, 0.17, 0.15);

  // Feed lines between the back towers, small plant on the ground
  jointedPipe(r, [[0.52, 0.2, -1.04], [0.66, 0.2, -1.0], [0.76, 0.24, -0.84]], 0.08, 5);
  jointedPipe(r, [[-0.14, 0.22, -1.05], [-0.06, 0.3, -1.0], [-0.04, 0.42, -0.74]], 0.06, 5, { surface: S.steel });
  r.add(box(0.3, 0.12, 0.3, { bevel: 0.03 }), L.casing, [0.62, 0.1, -1.12]);
  vent(r, [0.62, 0.17, -1.12], 0.24, 0.22, 4, [0, 0, 0], S.gunmetal);
  antenna(r, [0.98, 0.28, -0.98], 0.6, L.green);
  bolts(r, [0.62, 0.165, -1.12], 0.25, 0.25, 0.016);
  // Crates in the yard between the column and the right tower, with a warning lamp on top
  r.add(box(0.2, 0.14, 0.26, { bevel: 0.02 }), S.armorDark, [1.12, 0.07, 0.16], [0, 0.2, 0]);
  r.add(box(0.16, 0.12, 0.14, { bevel: 0.02 }), T.pale, [1.1, 0.2, 0.18], [0, -0.15, 0]);
  lightBar(r, [1.1, 0.21, 0.256], 0.07, 0.03, L.green, [0, -0.15, 0]);
  r.on('lamps').add(rod(0.03, 0.06, 8, 0.02), S.lightRed, [1.1, 0.28, 0.18]);
}
