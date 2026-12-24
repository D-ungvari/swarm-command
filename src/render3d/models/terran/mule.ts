import {
  block, blow, clamp01, coil, cylinder, footAhead, gem, lerp, ModelBuilder, plate, S, smooth, sphere, tint,
  type AnimState, type Model, type Poses, type Vec3,
} from '../../kit';
import { beam, DARK, fuse, HALF_PI, hide, hull, legSolver, MECH, PALE, piston, rod, turned } from './parts';
import { chance, hold, pulse } from './suitKit';
import { AMBER, CRYSTAL, CRYSTAL_PALE, CHIPS, chips, FLAME, FLAME_CORE, grille, handle, hose, LAMP, rivets, shard, slab, YELLOW } from './workerParts';

const BLACK = tint(S.frame, 0x14161a);
const JET = tint(FLAME, 0xff7418, { glow: 1.5 });
const BEACON = tint(S.lightWarm, 0xff6a14, { glow: 2.8 });
const BLADE = tint(S.steel, 0xb4babf, { metal: 0.85, rough: 0.3 });
const SPARK = tint(S.lightBlue, 0xbfe8ff, { glow: 5 });
const SIDES = [[1, 'L'], [-1, 'R']] as const;

/** Side profile as [z, y] of a fist-heavy forearm; the ends carry team colour. */
const FOREARM: ReadonlyArray<readonly [number, number]> = [
  [-0.12, -0.06], [-0.04, -0.12], [0.34, -0.12], [0.39, -0.08], [0.39, 0.08], [0.34, 0.12], [0.02, 0.105], [-0.12, 0.05],
];

/**
 * Unmanned excavator robot: a torso without legs that hovers, and vaults on its fists to travel, a riveted visor plate for a head, two huge
 * forearms whose clamps meet in front, and a spiked cutting wheel on each elbow.
 */
export function mule(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.5, 0])
    .part('head', [0, 0.78, 0.02], 'body')
    .part('jet', [0, 0.27, -0.04], 'body');
  for (const [side, n] of SIDES) {
    b.part(`arm${n}`, [0.22 * side, 0.66, -0.04], 'body')
      .part(`fore${n}`, [0.43 * side, 0.52, 0.06], `arm${n}`)
      .part(`saw${n}`, [0.54 * side, 0.52, 0.0], `fore${n}`)
      .part(`hand${n}`, [0.33 * side, 0.52, 0.42], `fore${n}`);
  }
  b.part('ore', [0, 0.52, 0.56], 'body').part('spark', [0, 0.52, 0.62], 'body');

  torso(b);
  head(b);
  pack(b);
  for (const [side, n] of SIDES) arm(b, side, n);
  load(b);

  return b.build({
    height: 1.12, radius: 0.55,
    muzzles: [{ part: 'spark', at: [0, 0.52, 0.62] }],
  }, animate);
}

const armL = legSolver('armL', 'foreL', 'handL', [0.66, -0.04], [0.52, 0.06], [0.52, 0.42]);
const armR = legSolver('armR', 'foreR', 'handR', [0.66, -0.04], [0.52, 0.06], [0.52, 0.42]);
const fraction = (v: number): number => v - Math.floor(v);

/** Height of a fist between two slams: torn off the ground, brought down hard. */
const swingUp = (cycle: number): number => {
  const t = fraction(cycle);
  return t < DOWN ? 0 : 1 - (2 * (t - DOWN) / (1 - DOWN) - 1) ** 4;
};

/** Vaults along on both fists: ground covered from slam to slam, and the share of it they stay down. */
const VAULT = 1.8;
const DOWN = 0.25;
/** Wrist height with the knuckles flat on the ground. */
const KNUCKLES = 0.155;

function animate(p: Poses, s: AnimState): void {
  const fight = s.combat;
  const work = s.work * (1 - fight);
  const busy = Math.max(work, fight);
  const go = smooth(s.move / 0.4) * (1 - busy);
  const still = 1 - go;
  const load = s.cargo > 0 ? 1 - busy : 0;
  // `alt` 0..1: worn out at the end of its time; `busy` 1..0: unpacking after the drop
  const tired = clamp01(s.alt) * (1 - busy);
  const idle = still * (1 - busy);
  const surge = 4 * s.move * (1 - Math.min(1, s.move));
  const float = Math.sin(s.time * 2.1 + s.seed * 9);

  // --- Pounding: both fists go up slowly, come down hard, and grind where they landed
  const beat = fraction(s.time * 0.85 + s.seed);
  const up = Math.max(work * smooth(beat / 0.42) * (beat < 0.42 ? 1 : 1 - clamp01((beat - 0.42) / 0.12) ** 2), coil(s, 0.3));
  const slam = Math.max(work * (beat < 0.42 ? 0 : beat < 0.54 ? ((beat - 0.42) / 0.12) ** 2 : 1 - smooth((beat - 0.76) / 0.24)), blow(s, 0.35));
  const jolt = work * pulse(beat - 0.54, 0.02, 0.2) + fight * pulse(s.sinceAttack - s.contactAt, 0.02, 0.2);
  const grind = Math.sin(s.time * 71) * Math.max(0, slam - 0.7) * 3.3;

  // --- Vault: fists land together, the body swings over them, the lift jet throws it at the next spot
  const c = fraction(s.stride / VAULT + s.seed);
  const planted = c < DOWN ? c / DOWN : 0;
  const flight = c < DOWN ? 0 : (c - DOWN) / (1 - DOWN);
  const dip = Math.sin(planted * Math.PI);
  const arc = Math.sin(flight * Math.PI);
  const vault = go * (1 - load);
  const wade = go * load;
  const sway = Math.sin((s.stride / VAULT) * Math.PI * 2 + s.seed * 6);

  const { body, head, jet } = p;
  body.y = 0.02 + float * 0.016 * still - vault * (0.07 + 0.045 * dip - 0.12 * arc) - 0.05 * load + 0.035 * sway * wade
    + 0.05 * up - 0.075 * slam - 0.03 * jolt - 0.12 * tired * idle;
  body.z = -0.05 * up + 0.06 * slam;
  body.rx = vault * (0.3 + 0.2 * (planted > 0 ? planted - 0.5 : 0.5 - smooth(flight * 1.3))) + 0.12 * surge
    + wade * 0.02 - 0.1 * load - 0.16 * up + 0.26 * slam + 0.05 * jolt + float * 0.012 * idle + 0.26 * tired * idle;
  body.rz = -s.turn * (0.05 * go + 0.035 * still) + Math.sin(s.time * 1.3 + s.seed * 4) * 0.015 + 0.05 * Math.sin((s.stride / VAULT) * Math.PI + s.seed * 6) * wade
    + 0.05 * Math.sin(s.stride * 1.7) * arc * vault + 0.07 * tired * idle;
  body.ry = fight * Math.max(-0.8, Math.min(0.8, s.aim)) + 0.05 * Math.sin(Math.floor(s.time * 0.85 + s.seed) * 2.1) * work - s.turn * 0.05 * still;

  // The head scans in short moves with pauses between them, ducks behind the fists, and rattles at a hit
  const scan = s.time * 0.45 + s.seed * 5;
  const at = Math.floor(scan);
  const gaze = lerp(Math.sin(at * 2.4), Math.sin((at + 1) * 2.4), smooth((scan - at) * 4)) * 0.6;
  head.ry = gaze * idle * (1 - 0.7 * tired) + Math.max(-0.6, Math.min(0.6, s.turn * 0.2));
  head.rx = -body.rx * 0.7 + 0.12 * busy + 0.14 * jolt + 0.1 * dip * vault + 0.42 * tired * idle + 0.12 * load;
  head.rz = 0.03 * jolt * Math.sin(s.time * 60) + 0.12 * tired * idle;
  head.y = -0.02 * jolt - 0.02 * up;

  // --- Fists. Targets are where the wrists should be in the world, seen from the side
  const cos = Math.cos(body.rx);
  const sin = Math.sin(body.rx);
  const base = 0.5 + body.y;
  // One knuckle rap on the other fist now and then, the machine's way of killing time
  const slot = s.time / 4.6 + s.seed * 7;
  const rap = chance(Math.floor(slot), s.seed) < 0.4 ? Math.max(0, Math.sin(fraction(slot) * Math.PI * 14)) * hold(fraction(slot), 0.2) * idle * (1 - load) * (1 - tired) : 0;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const offset = s.seed + 0.03 * side * vault;
    const swing = Math.sin(s.time * 1.7 + s.seed * 9 + i * 1.3) * 0.012 * idle;
    // Resting height follows the body, so that hanging arms and a held load move with it
    const hangY = base + 0.02 + swing - 0.03 * load - 0.16 * tired * idle;
    const hangZ = 0.42 - 0.02 * s.move * still - 0.03 * load - 0.03 * tired;
    const reach = footAhead(s.stride, VAULT, offset, DOWN) + 0.015;
    const lifted = swingUp(s.stride / VAULT + offset);
    const height = KNUCKLES + lifted * 0.3;
    let y = lerp(hangY, height, vault);
    let z = lerp(hangZ, reach, vault);
    let pitch = lerp(0.35 * tired * idle, HALF_PI - 0.5 * lifted, vault);
    y = lerp(lerp(y, 0.98, up), 0.4, slam) + grind * 0.004;
    z = lerp(lerp(z, 0.24, up), 0.47, slam);
    pitch = lerp(lerp(pitch, -0.55, up), 0.75, slam);
    const dy = y - base;
    const dz = z - body.z;
    (i === 0 ? armL : armR)(p, 0.5 + dy * cos + dz * sin - 0.52, dz * cos - dy * sin - 0.42, pitch - body.rx);
    const arm = i === 0 ? p.armL : p.armR;
    const fore = i === 0 ? p.foreL : p.foreR;
    const hand = i === 0 ? p.handL : p.handR;
    arm.rz = side * (0.05 * vault + 0.1 * up);
    arm.ry = -side * 0.12 * slam;
    fore.ry = side * 0.05 * idle * (1 - load);
    hand.x = side * lerp(0.03 + 0.05 * vault + 0.05 * up, -0.005, Math.max(load, slam)) + (i === 0 ? -0.05 * rap : 0);
    hand.rx += grind * 0.012;
  }
  // Cutting wheels race while they bite, tick over otherwise, and roll with the fists on the ground
  p.sawL.rx = p.sawR.rx = s.time * (busy > 0.02 ? 15 : 0.6 * (1 - tired)) + s.stride * 3;

  hide(p, 'ore', s.cargo > 0 ? 1 : 0);
  p.ore.y = 0.01 * sway * wade;
  hide(p, 'spark', slam > 0.75 ? (0.7 + 0.5 * Math.abs(Math.sin(s.time * 47))) * (1 + 0.8 * jolt) : 0);
  p.spark.y = -0.02 * slam;
  p.spark.z = -0.08 * slam;
  p.spark.rz = Math.floor(s.time * 24) * 1.7;
  const cough = 1 - 0.5 * tired * (Math.sin(s.time * 9) * Math.sin(s.time * 5.3) > 0.2 ? 1 : 0.3);
  jet.sy = (0.8 + 0.12 * Math.sin(s.time * 37 + s.seed * 20) - vault * 0.45 * dip + 0.75 * vault * pulse(flight - 0.02, 0.08, 0.5) + 0.05 * load + 0.2 * up - 0.3 * slam) * cough;
  jet.rx = 0.25 * go;

  if (s.busy > 0) unfold(p, 1 - clamp01(s.busy));
  if (s.death > 0) die(p, s);
}

/** Comes out of its pod rolled up: rises off the ground, throws the fists out, then lifts the head. */
function unfold(p: Poses, t: number): void {
  const rise = smooth(t / 0.45);
  const open = smooth((t - 0.25) / 0.45);
  const wake = smooth((t - 0.6) / 0.35);
  p.body.y = lerp(-0.2, p.body.y, rise) + 0.05 * Math.sin(open * Math.PI);
  p.body.rx = lerp(0.35, p.body.rx, open);
  for (const limb of [p.armL, p.armR]) limb.rx = lerp(0.7, limb.rx, open);
  for (const limb of [p.foreL, p.foreR]) limb.rx = lerp(-2.1, limb.rx, open) - 0.25 * Math.sin(open * Math.PI);
  for (const limb of [p.handL, p.handR]) limb.rx = lerp(0.6, limb.rx, open);
  p.head.rx = lerp(0.75, p.head.rx, wake);
  p.head.y = lerp(-0.12, p.head.y, wake);
  p.jet.sy *= rise + 0.6 * Math.sin(rise * Math.PI);
}

/** The lift jet cuts out: it crashes on its fists, heaves once, then rolls over an arm while the wheels spin down. */
function die(p: Poses, s: AnimState): void {
  const fall = s.death * 3.6;
  const t = clamp01(fall) ** 2;
  const bump = pulse(fall - 1, 0.12, 0.7);
  const roll = smooth((s.death - 0.4) * 2.6);
  const rest = pulse(s.death - 0.78, 0.03, 0.18);
  hide(p, 'spark', 0);
  hide(p, 'jet', s.death < 0.24 ? Math.max(0, Math.sin(s.death * 80)) : 0);
  p.body.x = -0.06 * roll;
  p.body.z = 0;
  p.body.y = -0.25 * t + 0.04 * bump - 0.05 * roll;
  p.body.rx = 0.3 * t - 0.12 * bump + 0.02 * roll;
  p.body.rz = 0.1 * t + 0.42 * roll - 0.04 * rest;
  p.body.ry = 0.2 * roll;
  p.head.rx = 0.2 * bump + 0.35 * roll;
  p.head.ry = 0.35 * roll;
  p.head.rz = 0.2 * roll;
  p.armL.rx = -0.25 * t;
  p.armR.rx = -0.25 * t - 0.12 * roll;
  p.armL.rz = 0.3 * t - 0.5 * roll;
  p.armR.rz = -0.25 * t - 0.85 * roll;
  p.armL.ry = p.armR.ry = 0;
  p.foreL.rx = 0.1 * t + 0.12 * bump;
  p.foreR.rx = 0.08 * t;
  p.foreL.ry = 0.45 * roll;
  p.foreR.ry = -0.3 * roll;
  p.handL.rx = 0.4 * roll;
  p.handR.rx = -0.1 * roll;
  p.sawL.rx = p.sawR.rx = 9 * s.death * (2 - s.death);
}

function torso(b: ModelBuilder): void {
  // Segmented grey column between yellow flanks, tapering to the lift jet
  b.add('body', hull([[-0.12, -0.02], [0.12, 0], [0.155, 0.05], [0.16, 0.15], [0.13, 0.19], [-0.12, 0.19]], 0.2, { bevel: 0.018 }), PALE, { at: [0, 0.56, 0] });
  b.add('body', block(0.16, 0.085, 0.24, { bevel: 0.016, taper: [1.12, 1.08] }), MECH, { at: [0, 0.5, 0.015] });
  b.add('body', block(0.14, 0.07, 0.2, { bevel: 0.014, taper: [1.15, 1.15] }), PALE, { at: [0, 0.43, 0.01] });
  b.add('body', block(0.12, 0.06, 0.16, { bevel: 0.012, taper: [1.15, 1.15] }), MECH, { at: [0, 0.37, 0.0] });
  b.add('body', slab(0.06, 0.05, 0.01), BLACK, { at: [0, 0.69, 0.158], rot: [-0.1, 0, 0] });
  b.add('body', rivets([[-0.07, 0, 0], [0.07, 0, 0], [-0.07, 0, 0.09], [0.07, 0, 0.09]], 0.009).rotateX(HALF_PI), DARK, { at: [0, 0.71, 0.158] });
  for (const [side] of SIDES) {
    b.add('body', hull([[-0.15, 0.06], [-0.08, -0.12], [0.06, -0.14], [0.13, 0.0], [0.14, 0.12], [-0.15, 0.14]], 0.07, { bevel: 0.014, top: 1.1 }), YELLOW, { at: [0.13 * side, 0.52, -0.01], rot: [0, 0, -0.16 * side] });
    b.add('body', slab(0.012, 0.05, 0.1), BLACK, { at: [0.171 * side, 0.545, 0.01], rot: [0, 0, -0.16 * side] });
  }
  // Lift jet
  b.add('body', turned([[0, 0], [0.075, 0], [0.085, 0.03], [0.06, 0.055], [0.1, 0.11], [0.092, 0.116], [0.05, 0.07], [0, 0.07]], 16).rotateX(HALF_PI), DARK, { at: [0, 0.37, -0.03] });
  b.add('jet', turned([[0.075, 0], [0.08, 0.02], [0.062, 0.05]], 12).rotateX(HALF_PI), FLAME_CORE, { at: [0, 0.27, -0.03] });
  b.add('jet', turned([[0.062, 0.05], [0.04, 0.1], [0, 0.17]], 12).rotateX(HALF_PI), JET, { at: [0, 0.27, -0.03] });
  // Small trim jets on the sides
  b.add('body', turned([[0, 0], [0.034, 0], [0.034, 0.06], [0.045, 0.09], [0.036, 0.09], [0, 0.06]], 10).rotateX(HALF_PI + 0.35), MECH, { at: [0.13, 0.42, -0.12] }, true);
  b.add('body', sphere(0.028, 8), FLAME, { at: [0.13, 0.352, -0.145], scale: [1, 0.35, 1] }, true);

  // Shoulder yokes: domed yellow housings that flank the visor, team plate on top
  for (const [side] of SIDES) {
    const x = 0.215 * side;
    b.add('body', hull([[-0.15, -0.09], [0.1, -0.1], [0.165, -0.05], [0.175, 0.03], [0.12, 0.1], [-0.02, 0.13], [-0.15, 0.09]], 0.17, { bevel: 0.026, top: 0.78 }), YELLOW, { at: [x, 0.72, -0.01] });
    b.add('body', hull([[-0.13, 0], [0.0, 0], [0.105, -0.026], [0.105, -0.006], [0.0, 0.024], [-0.13, 0.014]], 0.13, { bevel: 0.007 }), S.armor, { at: [x, 0.852, -0.01] });
    b.add('body', hull([[-0.12, 0], [0.0, 0.008], [0.1, -0.02], [0.1, -0.03], [0.0, -0.012], [-0.12, -0.02]], 0.142, { bevel: 0.003 }), BLACK, { at: [x, 0.85, -0.01] });
    b.add('body', slab(0.02, 0.008, 0.1), PALE, { at: [x + 0.03 * side, 0.873, -0.075], rot: [-0.09, 0, 0] });
    b.add('body', block(0.076, 0.05, 0.02, { bevel: 0.007 }), BLACK, { at: [x, 0.735, 0.162], rot: [-0.05, 0, 0] });
    b.add('body', grille(0.06, 0.042, 3), MECH, { at: [x, 0.735, 0.17], rot: [-0.05, 0, 0] });
    b.add('body', slab(0.1, 0.012, 0.012), BLACK, { at: [x, 0.665, 0.145] });
    // Head-sized work lamps
    const lx = 0.158 * side;
    b.add('body', beam([lx, 0.82, 0.03], [lx, 0.885, 0.06], 0.04, 0.05, { bevel: 0.009 }), DARK);
    b.add('body', turned([[0, 0], [0.03, 0], [0.036, 0.03], [0.052, 0.055], [0.056, 0.105], [0.046, 0.108], [0.04, 0.09]], 12), PALE, { at: [lx, 0.895, 0.03], rot: [0.12, 0, 0] });
    b.add('body', turned([[0.045, 0.092], [0.03, 0.103], [0, 0.106]], 12), LAMP, { at: [lx, 0.895, 0.03], rot: [0.12, 0, 0] });
  }
}

function head(b: ModelBuilder): void {
  b.add('head', cylinder(0.06, 0.07, 0.08, 12, 0.01), DARK, { at: [0, 0.78, 0.01] });
  // Tall riveted face plate under a boxy helmet
  b.add('head', hull([[-0.03, 0], [0.105, 0.0], [0.135, 0.035], [0.125, 0.18], [0.09, 0.235], [-0.03, 0.235]], 0.17, { bevel: 0.018, top: 0.9 }), PALE, { at: [0, 0.79, 0.02] });
  b.add('head', beam([0, 0.815, 0.158], [0, 0.965, 0.146], 0.11, 0.014, { bevel: 0.005 }), MECH);
  const holes: Vec3[] = [];
  for (let row = 0; row < 4; row++) for (let i = -1; i <= 1; i++) holes.push([i * 0.03, 0, row * 0.033]);
  b.add('head', fuse(holes.map((at) => [cylinder(0.0085, 0.0085, 0.004, 6, 0), { at }])).rotateX(HALF_PI - 0.08), BLACK, { at: [0, 0.94, 0.1565] });
  b.add('head', block(0.145, 0.018, 0.03, { bevel: 0.006 }), PALE, { at: [0, 0.975, 0.14] });
  b.add('head', slab(0.11, 0.014, 0.012), BEACON, { at: [0, 0.99, 0.144] });
  b.add('head', hull([[-0.15, -0.09], [-0.02, -0.09], [0.0, -0.01], [0.115, 0.0], [0.125, 0.025], [0.06, 0.085], [-0.09, 0.085], [-0.15, 0.03]], 0.19, { bevel: 0.018, top: 0.76 }), YELLOW, { at: [0, 1.0, 0.02] });
  b.add('head', hull([[-0.085, 0], [0.055, 0], [0.045, 0.012], [-0.075, 0.012]], 0.085, { bevel: 0.004 }), S.armor, { at: [0, 1.083, 0.01] });
  b.add('head', fuse([-1, 1].flatMap((k) => [0, 1].map((i) => [slab(0.007, 0.006, 0.03), { at: [k * 0.05 + i * 0.013 * k, 1.079, 0.065], rot: [0.55, 0, 0] }] as const))), BLACK);
  b.add('head', block(0.1, 0.07, 0.016, { bevel: 0.006 }), MECH, { at: [0, 0.965, -0.128] });
  b.add('head', grille(0.08, 0.055, 3, 0.012), BLACK, { at: [0, 0.965, -0.138], rot: [0, Math.PI, 0] });
  b.add('head', hull([[-0.12, 0], [-0.03, 0], [-0.02, 0.035], [-0.1, 0.035]], 0.196, { bevel: 0.004 }), S.armor, { at: [0, 0.965, 0.02] });
  b.add('head', cylinder(0.026, 0.03, 0.016, 10, 0), DARK, { at: [0, 1.1, 0.02] });
  b.add('head', cylinder(0.017, 0.024, 0.032, 10, 0.006), BEACON, { at: [0, 1.122, 0.02] });
  b.add('head', cylinder(0.011, 0.013, 0.03, 8, 0), DARK, { at: [0.058, 1.09, -0.06] });
  b.add('head', cylinder(0.004, 0.007, 0.13, 6, 0), PALE, { at: [0.058, 1.165, -0.06] });
}

/** Team-coloured power pack with cabling: the biggest surface under the game camera. */
function pack(b: ModelBuilder): void {
  b.add('body', block(0.34, 0.3, 0.13, { bevel: 0.03, taper: [0.88, 0.8] }), DARK, { at: [0, 0.68, -0.2] });
  b.add('body', hull([[-0.06, -0.15], [0.02, -0.17], [0.05, -0.12], [0.06, 0.13], [0.03, 0.165], [-0.04, 0.12], [-0.075, 0.03]], 0.1, { bevel: 0.016 }), S.armor, { at: [0.125, 0.69, -0.25], rot: [0, 0.18, 0] }, true);
  b.add('body', block(0.05, 0.012, 0.09, { bevel: 0.004 }), PALE, { at: [0.12, 0.835, -0.25], rot: [-0.55, 0.18, 0] }, true);
  b.add('body', rivets([[0, 0, 0], [0, 0, 0.06]], 0.009).rotateX(-HALF_PI), PALE, { at: [0.142, 0.65, -0.322] }, true);
  b.add('body', block(0.12, 0.13, 0.03, { bevel: 0.008 }), MECH, { at: [0, 0.65, -0.268] });
  b.add('body', slab(0.095, 0.1, 0.01), BLACK, { at: [0, 0.65, -0.285] });
  b.add('body', grille(0.09, 0.1, 5, 0.016), PALE, { at: [0, 0.65, -0.288], rot: [0, Math.PI, 0] });
  // Ribbed power cell lying in the notch between the plates
  b.add('body', cylinder(0.045, 0.045, 0.14, 14, 0.01).rotateX(HALF_PI - 0.5), YELLOW, { at: [0, 0.82, -0.215] });
  b.add('body', fuse([-0.045, 0, 0.045].map((y) => [cylinder(0.05, 0.05, 0.016, 14, 0), { at: [0, y, 0] }])).rotateX(HALF_PI - 0.5), DARK, { at: [0, 0.82, -0.215] });
  b.add('body', handle(0.1, 0.03), PALE, { at: [0, 0.745, -0.285], rot: [-1.35, 0, 0] });
  // Mast
  b.add('body', cylinder(0.026, 0.03, 0.09, 10, 0.006), DARK, { at: [-0.2, 0.86, -0.2] });
  b.add('body', cylinder(0.018, 0.024, 0.14, 10, 0.006), PALE, { at: [-0.2, 0.96, -0.2] });
  b.add('body', cylinder(0.013, 0.017, 0.2, 10, 0.004), MECH, { at: [-0.2, 1.12, -0.2] });
  b.add('body', cylinder(0.018, 0.018, 0.014, 10, 0), YELLOW, { at: [-0.2, 1.035, -0.2] });
  b.add('body', sphere(0.011, 6), S.lightRed, { at: [-0.2, 1.225, -0.2] });
  // Cables from pack to shoulders
  const [tube, clips] = hose([[0.1, 0.79, -0.27], [0.15, 0.86, -0.27], [0.215, 0.87, -0.2], [0.24, 0.82, -0.13]], 0.018, 4, 6);
  b.add('body', tube, S.rubber, {}, true);
  b.add('body', clips, MECH, {}, true);
}

function arm(b: ModelBuilder, side: 1 | -1, n: 'L' | 'R'): void {
  // Upper arm: dark ram with banded yellow sleeves
  b.add(`arm${n}`, cylinder(0.075, 0.075, 0.07, 14, 0.012).rotateZ(HALF_PI), DARK, { at: [0.31 * side, 0.67, -0.04] });
  b.add(`arm${n}`, beam([0.3 * side, 0.67, -0.04], [0.42 * side, 0.54, 0.02], 0.1, 0.11, { bevel: 0.02 }), DARK);
  b.add(`arm${n}`, beam([0.325 * side, 0.655, -0.03], [0.355 * side, 0.622, -0.012], 0.125, 0.135, { bevel: 0.015 }), YELLOW);
  b.add(`arm${n}`, beam([0.375 * side, 0.6, -0.002], [0.392 * side, 0.58, 0.007], 0.118, 0.128, { bevel: 0.012 }), YELLOW);
  const [sleeve, shaft] = piston([0.3 * side, 0.62, 0.06], [0.39 * side, 0.54, 0.12], 0.022);
  b.add(`arm${n}`, sleeve, MECH);
  b.add(`arm${n}`, shaft, PALE);

  // Forearm: yellow box beam, framed vents, team caps wrapped over the wrist
  const x = 0.44 * side;
  const y = 0.52;
  b.add(`fore${n}`, hull(FOREARM, 0.14, { bevel: 0.022 }), YELLOW, { at: [x, y, 0.06] });
  b.add(`fore${n}`, block(0.016, 0.11, 0.17, { bevel: 0.006 }), MECH, { at: [x + 0.068 * side, y - 0.005, 0.27] });
  b.add(`fore${n}`, slab(0.012, 0.085, 0.14), BLACK, { at: [x + 0.073 * side, y - 0.005, 0.27] });
  b.add(`fore${n}`, fuse([0, 1, 2, 3].map((i) => [slab(0.012, 0.075, 0.014), { at: [0, 0, i * 0.033 - 0.05], rot: [0, 0.5, 0] }])), MECH, { at: [x + 0.077 * side, y - 0.005, 0.27] });
  b.add(`fore${n}`, block(0.115, 0.03, 0.085, { bevel: 0.01 }), MECH, { at: [x, y + 0.113, 0.13] });
  b.add(`fore${n}`, slab(0.075, 0.012, 0.05), BLACK, { at: [x, y + 0.126, 0.13] });
  const cap: ReadonlyArray<readonly [number, number]> = [[-0.12, 0], [0.105, -0.004], [0.112, 0.018], [0.06, 0.06], [-0.09, 0.052]];
  b.add(`fore${n}`, hull(cap, 0.155, { bevel: 0.012, top: 0.8 }), S.armor, { at: [x, y + 0.112, 0.34] });
  b.add(`fore${n}`, hull(cap, 0.155, { bevel: 0.012, top: 0.8 }), S.armor, { at: [x, y - 0.112, 0.34], rot: [0, 0, Math.PI] });
  b.add(`fore${n}`, slab(0.05, 0.012, 0.11), S.armorDark, { at: [x, y + 0.169, 0.32], rot: [-0.05, 0, 0] });
  b.add(`fore${n}`, rivets([[0.04, 0, -0.06], [-0.04, 0, -0.06], [0.04, 0, 0.05], [-0.04, 0, 0.05]], 0.008), PALE, { at: [x, y + 0.168, 0.32], rot: [-0.05, 0, 0] });
  b.add(`fore${n}`, hull([[-0.115, -0.03], [-0.035, -0.115], [0.03, -0.12], [0.03, 0.11], [-0.115, 0.055]], 0.152, { bevel: 0.012 }), S.armor, { at: [x, y, 0.058] });
  b.add(`fore${n}`, slab(0.147, 0.247, 0.012), BLACK, { at: [x, y - 0.004, 0.193] });
  b.add(`fore${n}`, fuse([-0.045, 0, 0.045].map((dx) => [slab(0.018, 0.006, 0.05), { at: [dx, 0, 0], rot: [0, 0.6, 0] }])), BLACK, { at: [x, y + 0.119, 0.212 + 0.012] });
  // Amber marker pair on the knuckle
  b.add(`fore${n}`, block(0.055, 0.15, 0.024, { bevel: 0.009 }), BLACK, { at: [x + 0.02 * side, y, 0.448] });
  b.add(`fore${n}`, fuse([-0.045, 0.045].map((dy) => [cylinder(0.021, 0.021, 0.014, 10, 0.004).rotateX(HALF_PI), { at: [0, dy, 0] }])), AMBER, { at: [x + 0.02 * side, y, 0.462] });
  b.add(`fore${n}`, slab(0.03, 0.028, 0.01), PALE, { at: [x + 0.02 * side, y, 0.459] });
  // Elbow and cable
  b.add(`fore${n}`, cylinder(0.066, 0.066, 0.17, 14, 0.012).rotateZ(HALF_PI), DARK, { at: [x, y, 0.0] });
  const [tube, clips] = hose([[x, y + 0.09, 0.04], [x - 0.05 * side, y + 0.15, 0.1], [x - 0.075 * side, y + 0.13, 0.19], [x - 0.07 * side, y + 0.06, 0.25]], 0.014, 3, 6);
  b.add(`fore${n}`, tube, S.rubber);
  b.add(`fore${n}`, clips, MECH);

  // Cutting wheel on the elbow
  const wx = 0.545 * side;
  b.add(`fore${n}`, rod([0.5 * side, y, 0], [0.57 * side, y, 0], 0.03, 10), MECH);
  b.add(`saw${n}`, cylinder(0.118, 0.13, 0.042, 18, 0.01).rotateZ(-HALF_PI * side), YELLOW, { at: [wx, y, 0] });
  b.add(`saw${n}`, cylinder(0.078, 0.084, 0.014, 12, 0.005).rotateZ(-HALF_PI * side), MECH, { at: [wx + 0.025 * side, y, 0] });
  b.add(`saw${n}`, fuse([0, 1].map((i) => [slab(0.012, 0.13, 0.016), { at: [0, 0, 0], rot: [i * HALF_PI + 0.78, 0, 0] }])), DARK, { at: [wx + 0.03 * side, y, 0] });
  b.add(`saw${n}`, cylinder(0.02, 0.02, 0.05, 8, 0.004).rotateZ(HALF_PI), PALE, { at: [wx + 0.016 * side, y, 0] });
  const tooth = plate([[-0.034, 0], [0.034, 0], [0.026, 0.05], [-0.018, 0.092]], 0.03, 0.007).rotateY(HALF_PI);
  b.add(`saw${n}`, fuse([0, 1, 2, 3, 4, 5, 6].map((i) => {
    const a = (i / 7) * Math.PI * 2;
    return [tooth, { at: [0, Math.cos(a) * 0.112, Math.sin(a) * 0.112], rot: [a, 0, 0] }] as const;
  })), BLADE, { at: [wx, y, 0] });

  // Hand: tall plate on a turntable, two fingers reaching across to the other hand
  const hx = 0.27 * side;
  const z = 0.46;
  b.add(`fore${n}`, cylinder(0.078, 0.078, 0.05, 16, 0.008).rotateZ(HALF_PI), DARK, { at: [0.36 * side, y, 0.4] });
  b.add(`hand${n}`, cylinder(0.05, 0.05, 0.07, 12, 0.008).rotateZ(HALF_PI), MECH, { at: [0.325 * side, y, 0.41] });
  b.add(`hand${n}`, hull([[-0.08, -0.13], [-0.035, -0.19], [0.05, -0.19], [0.085, -0.155], [0.085, -0.075], [0.05, -0.05], [0.05, 0.05], [0.085, 0.075], [0.085, 0.155], [0.05, 0.19], [-0.035, 0.19], [-0.08, 0.13]], 0.055, { bevel: 0.012 }), PALE, { at: [hx, y, z] });
  b.add(`hand${n}`, block(0.02, 0.2, 0.06, { bevel: 0.006 }), BLACK, { at: [hx - 0.024 * side, y, z] });
  b.add(`hand${n}`, fuse([0, 1, 2, 3, 4].map((i) => [slab(0.014, 0.014, 0.05), { at: [0, (i - 2) * 0.034, 0] }])), MECH, { at: [hx - 0.031 * side, y, z] });
  b.add(`hand${n}`, block(0.022, 0.24, 0.05, { bevel: 0.007 }), MECH, { at: [hx + 0.03 * side, y, z] });
  for (const k of [1, -1] as const) {
    // Finger outline in plan [x, z], reaching toward the centre line
    b.add(`hand${n}`, block(0.05, 0.062, 0.1, { bevel: 0.012 }), MECH, { at: [hx - 0.035 * side, y + 0.13 * k, z + 0.015] });
    b.add(`hand${n}`, beam([hx - 0.03 * side, y + 0.13 * k, z + 0.02], [hx - 0.19 * side, y + 0.13 * k, z + 0.075], 0.075, 0.042, { bevel: 0.009 }), PALE);
    b.add(`hand${n}`, beam([hx - 0.17 * side, y + 0.13 * k, z + 0.07], [hx - 0.245 * side, y + 0.13 * k, z + 0.09], 0.05, 0.03, { bevel: 0.008 }), MECH);
    b.add(`hand${n}`, beam([hx - 0.06 * side, y + 0.13 * k, z + 0.033], [hx - 0.155 * side, y + 0.13 * k, z + 0.064], 0.048, 0.05, { bevel: 0.004 }), BLACK);
    b.add(`hand${n}`, beam([hx - 0.09 * side, y + 0.13 * k, z + 0.043], [hx - 0.125 * side, y + 0.13 * k, z + 0.054], 0.082, 0.048, { bevel: 0.006 }), YELLOW);
  }
}

function load(b: ModelBuilder): void {
  const c: Vec3 = [0, 0.52, 0.52];
  const lumps: ReadonlyArray<readonly [Vec3, Vec3, number, number]> = [
    [[0, 0.02, 0], [0.12, 0, 0.12], 0.1, 0.5], [[0.095, 0.0, 0.02], [0.1, 0.5, -0.35], 0.07, 0.38], [[-0.095, 0.01, 0.0], [0.0, 0.2, 0.4], 0.075, 0.4],
    [[0.03, -0.01, 0.075], [0.45, 0.3, -0.1], 0.06, 0.32], [[-0.04, 0.0, -0.06], [-0.35, 0, 0.1], 0.06, 0.34],
  ];
  lumps.forEach(([at, rot, r, h], i) => {
    b.add('ore', shard(r, h), i % 2 ? CRYSTAL_PALE : CRYSTAL, { at: [c[0] + at[0], c[1] + at[1], c[2] + at[2]], rot });
  });
  b.add('spark', gem(0.04, 0), SPARK, { at: [0, 0.52, 0.62] });
  b.add('spark', chips(0.075, 0.1), CHIPS, { at: [0, 0.52, 0.62] });
}
