import { block, cylinder, lathe, ModelBuilder, plate, S, smooth, sphere, TAU, tint, type AnimState, type Model, type Poses, type Vec3 } from '../../../kit';
import { antenna, chip, digits, hazard, loft, radial, rod, slab, T, vent } from './parts';
import { along, arc, band, blendTurn, boltCircle, cutRect, duct, fract, Frame, grab, indexed, inset, louvre, offsetOutline, power, resize, rim, segments, spin, strut } from './worksKit';

const OCHRE = tint(S.hazard, 0xb8761a, { metal: 0.4, rough: 0.5 });
const OCHRE_DARK = tint(S.hazard, 0x6e4512, { metal: 0.4, rough: 0.55 });
const PALE_WORN = tint(S.hull, 0x8b9398, { metal: 0.5, rough: 0.5 });
const SIGNAL = tint(S.lightGreen, 0x2ee660, { glow: 1.7 });
const SIGNAL_DIM = tint(S.lightGreen, 0x0f7a30, { glow: 0.6 });
const FORGE = tint(S.lightWarm, 0xff7a20, { glow: 1.7 });
const BEACON = tint(S.lightWarm, 0xffa428, { glow: 3 });
/** Cold light of the workbench: research, where the production halls glow like furnaces. */
const BENCH = tint(S.lightBlue, 0x5fd0ff, { glow: 1.5 });
const BENCH_DIM = tint(S.lightBlue, 0x1c6f9c, { glow: 0.7 });
const HUB_BLUE = tint(S.lightBlue, 0x4fc4ff, { glow: 1.3 });

const HEAD_X = -0.36;
/** How far the face of the building, with the cab and the boring tool, stands before the middle of the hull's front slope. */
const FACE = 0.27;
/** Middle and depth of the hull. */
const MID_Z = -0.015;
const DEEP = 1.7;
const POD: readonly [number, number, number] = [0.43, 0.56, 0.5 + FACE];
const DRUM: Vec3 = [0.05, 0.94, -0.62];
const RADAR: Vec3 = [-0.46, 0.92, -0.62];
const DISC: Vec3 = [-0.86, 0.66, -0.46];
/** The saddle's middle line, and the pit under its two roof doors. */
const SADDLE_Z = 0.04;
const STRAP = 0.31;
const PIT = { half: 0.43, deep: 0.52, floor: 0.83, table: 0.965 };
const LAMPS = 9;
/** Middle of the hull's side slope and the way it faces. */
const SLOPE: Vec3 = [0.7, 0.79, SADDLE_Z];
const SLOPE_DIR: Vec3 = [0.32, 0.29, 0];
const FOOT = 1.09;
const FEET = [[FOOT, FOOT], [-FOOT, FOOT], [FOOT, -FOOT], [-FOOT, -FOOT]] as const;
/** Right welding arm at work: shoulder, elbow and tip. The left one mirrors it. */
const SHOULDER: Vec3 = [0.36, 0.93, 0.07];
const ELBOW: Vec3 = [0.29, 1.27, 0.06];
const TIP: Vec3 = [0.085, 1.075, 0.06];

/**
 * Field workshop on four hydraulic legs: a squat armoured hull with a lit cab, an ochre equipment saddle over its
 * back, a machine drum and a radar on the roof and a boring tool beside the cab. While it researches, the saddle's
 * roof doors stand open and two arms weld over a cold-lit bench.
 */
export function engineeringBay(): Model {
  const b = new ModelBuilder();
  b.part('body').part('hubs', [0, 0.2, 0]).part('hull').part('lit', [0, 0.55, 0], 'hull')
    .part('drum', DRUM, 'hull').part('heat', DRUM, 'hull').part('radar', RADAR, 'hull')
    .part('disc', DISC, 'hull').part('tool', POD, 'hull').part('bit', POD, 'tool').part('lens', [POD[0], POD[1], 0.85 + FACE], 'bit')
    .part('runner', [0, 1.06, SADDLE_Z + STRAP], 'hull').part('bench', [0, PIT.table, SADDLE_Z], 'hull').part('job', [0, 1.01, SADDLE_Z], 'bench');
  for (const i of [0, 1]) {
    const x = i ? -1 : 1;
    b.part(`door${i}`, [(PIT.half + 0.01) * x, 1.035, SADDLE_Z], 'hull').part(`beacon${i}`, [0.52 * x, 1.05, SADDLE_Z + STRAP], 'hull')
      .part(`arm${i}`, [SHOULDER[0] * x, SHOULDER[1], SHOULDER[2]], 'hull').part(`fore${i}`, [ELBOW[0] * x, ELBOW[1], ELBOW[2]], `arm${i}`)
      .part(`spark${i}`, [TIP[0] * x, TIP[1], TIP[2]], `fore${i}`);
  }
  FEET.forEach(([x, z], i) => b.part(`leg${i}`, [x, 0.1, z]));
  const ground = new Frame(b, 'body');
  const r = ground.on('hull');

  undercarriage(ground);
  leg(ground.on('leg0').sub([FOOT, 0, FOOT], [0, Math.PI / 4, 0]));
  leg(ground.on('leg1').flip().sub([FOOT, 0, FOOT], [0, Math.PI / 4, 0]));
  leg(ground.on('leg2').sub([FOOT, 0, -FOOT], [0, (Math.PI * 3) / 4, 0]));
  leg(ground.on('leg3').flip().sub([FOOT, 0, -FOOT], [0, (Math.PI * 3) / 4, 0]));
  hull(r);
  cab(r);
  saddle(r);
  for (const i of [0, 1]) workshop(i ? r.flip() : r, i);
  bench(r);
  roof(r);
  pod(r);
  flanks(r);

  return b.build({
    height: 1.4, radius: 1.5,
    exhausts: [{ part: 'hull', at: [0.5, 1.0, -0.86] }, { part: 'hull', at: [0.68, 1.0, -0.86] }],
    welds: [{ part: 'spark0', at: TIP }, { part: 'spark1', at: [-TIP[0], TIP[1], TIP[2]] }],
  }, animate);
}

const DOORS = ['door0', 'door1'] as const;
const ARMS = ['arm0', 'arm1'] as const;
const FORES = ['fore0', 'fore1'] as const;
const SPARKS = ['spark0', 'spark1'] as const;
const BEACONS = ['beacon0', 'beacon1'] as const;
const LEGS = ['leg0', 'leg1', 'leg2', 'leg3'] as const;

function animate(p: Poses, s: AnimState): void {
  const t = s.time + s.seed * 20;
  const lit = power(t, s.build, s.health, s.death);
  const live = s.build < 1 ? 0 : 1 - smooth(s.death * 6);
  const w = s.busy * live;
  resize(p.lit, lit);
  resize(p.hubs, lit);
  resize(p.lens, lit);

  // The hull rides on its legs and hums while it works
  p.hull.y = (0.008 * Math.sin(t * 1.1) + w * 0.004 * Math.sin(t * 19)) * live;
  // The drum shifts by one tool and parks; at work it runs
  p.drum.ry = blendTurn((indexed(t, 5.2, 0.24) * TAU) / 6, t * 2.6, w, 6);
  p.heat.y = -0.05 * (1 - w);
  p.radar.ry = blendTurn(1.1 * Math.sin(t * 0.5 + 0.5 * Math.sin(t * 0.5)), t * 3.4, w);
  p.disc.rx = spin(t, 0.15, 1.7, w, 8);
  p.tool.z = -0.03 + w * (0.045 + 0.03 * Math.sin(t * 5.3));
  p.bit.rz = blendTurn((indexed(t + 2, 7, 0.2) * TAU) / 3, t * 7, w, 3);

  // One lamp runs along the saddle and waits at each end
  const lap = t / 3.2;
  const sweep = smooth(fract(lap) * 1.25);
  const along01 = Math.floor(lap) % 2 ? 1 - sweep : sweep;
  p.runner.x = (Math.round(along01 * (LAMPS - 1)) / (LAMPS - 1) - 0.5) * 0.76;
  p.runner.y = lit > 0.5 ? 0 : -0.05;

  // Doors first, then the arms come up and unfold
  const open = smooth(w * 1.8);
  const up = smooth(w * 1.8 - 0.8);
  // The light table is a lift: it brings the piece up between the straps
  p.bench.y = -0.13 * (1 - smooth(w * 1.8 - 0.6));
  p.bench.sx = Math.max(0.001, smooth(w * 6));
  p.job.ry = 0.5 * Math.sin(t * 0.35) * up;
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1;
    p[DOORS[i]].rz = -1.95 * side * open;
    const reach = Math.sin(t * 1.15 + i * 2.4);
    const busyHere = smooth(reach * 3 + 1.2);
    const trace = Math.sin(t * 3.1 + i * 1.9);
    p[ARMS[i]].rz = side * (1.36 * (1 - up) - (0.05 * trace + 0.16 * (1 - busyHere)) * up);
    p[ARMS[i]].ry = 0.16 * Math.sin(t * 1.7 + i * 2.2) * up;
    p[FORES[i]].rz = side * (1.0 * (1 - up) + (0.06 * trace - 0.24 * (1 - busyHere)) * up);
    const arcing = Math.sin(t * 43 + i) * Math.sin(t * 7.3 + i * 2) > -0.25 ? 1 : 0.3;
    const spark = p[SPARKS[i]];
    resize(spark, up * busyHere * arcing);
    spark.rz = t * 31;
    const beat = fract(t * 1.1 + i * 0.5);
    resize(p[BEACONS[i]], w * (beat < 0.5 ? smooth(Math.sin(beat * TAU) * 1.6) : 0));
  }
  if (s.death > 0) collapse(p, s.death, t);
}

/** The legs splay, the hull drops on its belly and the drum tears loose. */
function collapse(p: Poses, death: number, t: number): void {
  const drop = smooth((death - 0.1) / 0.4) ** 2;
  const bounce = Math.sin(Math.max(0, Math.min(1, (death - 0.5) / 0.18)) * Math.PI) * 0.02;
  p.hull.y = 0.01 * Math.sin(t * 55) * (1 - smooth(death * 3)) - 0.2 * drop + bounce;
  p.hull.rz = -0.09 * drop;
  p.hull.rx = 0.05 * drop;
  for (let i = 0; i < 4; i++) {
    // Hips follow the hull down, so the pads tip up on their outer edge
    const splay = drop * (FEET[i][0] > 0 ? 0.42 : 0.3);
    p[LEGS[i]].rx = -splay * 0.7 * Math.sign(FEET[i][1]);
    p[LEGS[i]].rz = splay * 0.7 * Math.sign(FEET[i][0]);
  }
  const tear = smooth((death - 0.28) / 0.45);
  p.drum.x = 0.16 * tear;
  p.drum.y = -0.1 * tear * tear;
  p.drum.rz = -0.42 * tear;
  p.drum.rx = -0.18 * tear;
  p.radar.rx = 0.7 * tear;
  p.radar.y = -0.05 * tear;
  p.door0.rz = -0.7 * tear;
  p.tool.rx = 0.22 * tear;
}

/** Dark belly pan with a boarding dock, so the hull never seems to hang in the air. */
function undercarriage(ground: Frame): void {
  let r = ground;
  r.add(loft([[0, 1.0, 1.1, 0.16, 0, MID_Z], [0.1, 1.06, 1.16, 0.16, 0, MID_Z], [0.3, 1.4, 1.46, 0.16, 0, MID_Z]]), S.gunmetal);
  // Boarding dock under the cab
  r = ground.sub([0, 0, FACE]);
  r.add(loft([[0, 0.74, 0.44, 0.08, HEAD_X, 0.69], [0.1, 0.74, 0.44, 0.08, HEAD_X, 0.69], [0.125, 0.69, 0.39, 0.07, HEAD_X, 0.69]]), S.gunmetal);
  r.add(chip(0.36, 0.012, 0.13), T.mid, [HEAD_X, 0.13, 0.77]);
  hazard(r, [HEAD_X, 0.132, 0.845], 0.46, 0.04);
  for (const x of [-0.31, 0.31]) r.add(block(0.07, 0.05, 0.34, { bevel: 0.014 }), PALE_WORN, [HEAD_X + x, 0.13, 0.69]);
  // Machinery showing in the gap between belly and dock
  r.add(slab(0.5, 0.16, 0.24, 0.05, 0.025), T.mid, [0.36, 0.14, 0.5]);
  for (let i = 0; i < 4; i++) r.add(chip(0.05, 0.02, 0.18), S.frame, [0.21 + i * 0.1, 0.225, 0.5]);
  duct(r, [[0.1, 0.1, 0.6], [0.02, 0.22, 0.6], [0.0, 0.34, 0.5]], 0.032, S.rubber, { segments: 8, cuffs: [0.1] });
  duct(r, [[0.62, 0.1, 0.56], [0.68, 0.2, 0.52], [0.66, 0.36, 0.44]], 0.028, S.brass, { segments: 8, cuffs: [0.15, 0.6] });
}

/** One splayed leg standing on a round pad. Local +Z points away from the hull. */
function leg(f: Frame): void {
  // Pad: segmented tyre-like ring, hub plate and a lit joint
  f.add(cylinder(0.225, 0.245, 0.09, 28, 0.015), S.frame, [0, 0.065, 0]);
  segments(f, [[0.13, 0.015], [0.24, 0.015], [0.272, 0.05], [0.272, 0.115], [0.235, 0.165], [0.13, 0.17]], 6, 0.07, S.gunmetal, [0, 0, 0], Math.PI / 6, 6);
  segments(f, band(0.245, 0.28, 0.07, 0.095, 0.005), 6, 0.12, S.steel, [0, 0, 0], Math.PI / 6, 6);
  f.add(cylinder(0.125, 0.135, 0.06, 24, 0.01), S.steel, [0, 0.155, 0]);
  boltCircle(f, [0, 0.172, 0], 0.18, 6, 0.014, T.pale);
  f.add(cylinder(0.075, 0.09, 0.06, 18, 0.012), S.gunmetal, [0, 0.19, 0]);
  // Ankle: fork, axle and light
  f.add(cylinder(0.07, 0.07, 0.17, 18, 0.01), S.steel, [0, 0.23, -0.01], [0, 0, Math.PI / 2]);
  for (const g of [f, f.flip()]) {
    g.on('hubs').add(cylinder(0.05, 0.05, 0.02, 14, 0.004), HUB_BLUE, [0.088, 0.23, -0.01], [0, 0, Math.PI / 2]);
    // Pale shin guards, one on each side of the strut
    const shin: [number, number][] = [[0.1, 0.19], [0.13, 0.27], [0.06, 0.36], [-0.3, 0.72], [-0.42, 0.74], [-0.46, 0.62], [-0.38, 0.5], [-0.09, 0.24], [-0.05, 0.17]];
    g.add(plate(shin, 0.045, 0.012), T.pale, [0.128, 0, 0], [0, -Math.PI / 2, 0]);
    // Raised strip and bolts on the outside of the guard
    const skin = g.sub([0.152, 0.45, -0.16], [0, Math.PI / 2, 0]).sub([0, 0, 0], [0, 0, 0.785]).sub([0, 0, 0], [Math.PI / 2, 0, 0]);
    skin.add(slab(0.3, 0.014, 0.075, 0.02, 0.004), PALE_WORN);
    skin.add(chip(0.18, 0.01, 0.02), S.frame, [0.01, 0.008, 0]);
    for (const x of [-0.125, 0.125]) skin.add(rod(0.011, 0.014, 6), S.gunmetal, [x, 0.01, 0]);
  }
  // Strut, hydraulic ram and team-coloured knee plates, all on the leg's slant
  const strut = f.sub([0, 0.47, -0.21], [-0.785, 0, 0]);
  strut.add(block(0.17, 0.62, 0.12, { bevel: 0.025 }), S.gunmetal, [0, 0, -0.02]);
  const knee = strut.sub([0, 0.04, 0.05], [Math.PI / 2, 0, 0]);
  knee.add(slab(0.19, 0.05, 0.31, 0.03, 0.014), S.armor);
  knee.add(slab(0.11, 0.014, 0.2, 0.02, 0.005), S.armorDark, [0, 0.028, -0.02]);
  knee.add(chip(0.1, 0.01, 0.014), S.frame, [0, 0.026, 0.115]);
  for (const x of [-0.075, 0.075]) for (const z of [-0.13, 0.13]) knee.add(rod(0.01, 0.014, 6), T.pale, [x, 0.028, z]);
  for (const x of [-0.05, 0.05]) {
    strut.add(cylinder(0.024, 0.024, 0.16, 10, 0.004), S.steel, [x, -0.2, 0.062]);
    strut.add(rod(0.013, 0.12, 8), T.pale, [x, -0.3, 0.062]);
  }
  strut.add(cylinder(0.075, 0.075, 0.25, 16, 0.012), S.steel, [0, 0.27, 0.0], [0, 0, Math.PI / 2]);
}

/** Body shell: worn lower armour, then sloping roof plates in team colour with real seams between them. */
function hull(r: Frame): void {
  const o = MID_Z;
  r.add(loft([[0.26, 1.36, DEEP - 0.25, 0.14, 0, o], [0.36, 1.62, DEEP - 0.05, 0.18, 0, o], [0.6, 1.6, DEEP - 0.07, 0.18, 0, o], [0.63, 1.54, DEEP - 0.13, 0.17, 0, o]]), PALE_WORN);
  r.add(loft([[0.42, 1.65, DEEP - 0.02, 0.18, 0, o], [0.44, 1.67, DEEP, 0.18, 0, o], [0.48, 1.67, DEEP, 0.18, 0, o], [0.5, 1.65, DEEP - 0.02, 0.18, 0, o]]), S.gunmetal);
  r.add(loft([[0.62, 1.5, DEEP - 0.15, 0.23, 0, o], [0.82, 1.18, DEEP - 0.45, 0.17, 0, o]]), S.armorDark);
  // Rim round the workshop pit
  r.add(block(1.0, 0.18, 0.3, { bevel: 0.02, taper: [0.94, 0.34], shear: [0, -0.05] }), S.armor, [0, 0.87, 0.42]);
  r.add(block(1.0, 0.16, 0.38, { bevel: 0.02, taper: [0.94, 0.9] }), S.frame, [0, 0.87, -0.42]);
  for (const x of [-0.49, 0.49]) r.add(block(0.12, 0.17, PIT.deep + 0.1, { bevel: 0.02 }), S.frame, [x, 0.87, SADDLE_Z]);
  // Overlapping roof plates on the slopes, one per facet
  const mid = 0.785;
  const front = r.sub([0, mid, o + DEEP / 2 - 0.195], along([0, 0.24, 0.31]));
  const rear = r.sub([0, mid, o - DEEP / 2 + 0.195], along([0, 0.24, -0.31]));
  for (const [f, spans] of [[front, [[0.065, 0, 0.28, 0.37], [0.43, -0.085, 0.4, 0.2]]], [rear, [[-0.36, 0, 0.42, 0.37], [0.2, 0, 0.62, 0.37]]]] as const) {
    for (const [x, z, w, d] of spans) roofTile(f, x, z, w, d);
  }
  for (const f of [r, r.flip()]) {
    // Corner facets
    for (const z of f === r ? [1, -1] : [-1]) { // the cab stands where the fourth would be
      const c = f.sub([0.56, mid, o + z * (DEEP / 2 - 0.245)], along([0.24, 0.31, z * 0.24]));
      c.add(slab(0.27, 0.035, 0.34, 0.05, 0.012), S.armor, [0, 0.012, 0]);
      c.add(slab(0.15, 0.016, 0.16, 0.025, 0.005), S.armorDark, [0, 0.034, 0.03]);
      for (const x of [-0.1, 0.1]) c.add(rod(0.012, 0.016, 6), T.pale, [x, 0.034, -0.12]);
    }
    // Side facets fore and aft of the saddle
    const s = f.sub([0.62, mid, 0], along([0.31, 0.27, 0]));
    s.add(slab(0.17, 0.035, 0.38, 0.025, 0.012), S.armor, [0.46, 0.012, 0]);
  }
  // Plain collar where the cab runs into the roof
  r.add(slab(0.44, 0.04, 0.1, 0.025, 0.012), S.armorDark, [HEAD_X, 0.9, 0.335 + FACE], [0.5, 0, 0]);
  // Roof deck around the drums
  r.add(slab(0.3, 0.04, 0.34, 0.05, 0.012), S.armor, [-0.36, 0.955, -0.4]);
  r.add(slab(0.24, 0.04, 0.34, 0.05, 0.012), S.armor, [0.4, 0.955, -0.4]);
  // Lower wall panels between the legs
  const wall = r.sub([0.43, 0.5, o + DEEP / 2 - 0.02], [Math.PI / 2, 0, 0]);
  louvre(wall, [0.27, 0, 0.06], 0.14, 0.12, 4);
}

function roofTile(f: Frame, x: number, z: number, w: number, d: number): void {
  f.add(slab(w, 0.035, d, 0.05, 0.012), S.armor, [x, 0.012, z]);
  f.add(slab(w * 0.42, 0.014, d * 0.4, 0.02, 0.005), S.armorDark, [x + w * 0.17, 0.034, z - d * 0.1]);
  f.add(chip(w * 0.8, 0.006, 0.01), S.frame, [x, 0.03, z + d * 0.24]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.add(rod(0.011, 0.016, 6), T.pale, [x + sx * w * 0.42, 0.033, z + sz * d * 0.41]);
}

/** Cab at the front: broad pale face with a slanted visor and two green lamps over a shuttered door. */
function cab(r: Frame): void {
  const f = r.sub([HEAD_X, 0, FACE]);
  // Side profile, [z, y]
  const side: [number, number][] = [[0.2, 0.18], [0.74, 0.18], [0.83, 0.26], [0.83, 0.5], [0.8, 0.56], [0.62, 0.79], [0.54, 0.82], [0.2, 0.86]];
  f.add(plate(side, 0.52, 0.02), S.gunmetal, [0, 0, 0], [0, -Math.PI / 2, 0]);
  for (const g of [f, f.flip()]) {
    // Cheek plates stand proud of the door and visor
    g.add(plate(offsetOutline(side, -0.022), 0.12, 0.024), T.pale, [0.25, 0, 0], [0, -Math.PI / 2, 0]);
    const cheek = g.sub([0.312, 0.5, 0.56], [Math.PI / 2, Math.PI / 2, 0]);
    inset(cheek, [0.0, 0, 0.0], 0.3, 0.26, PALE_WORN, S.armorDark, 0.026, 0.024);
    for (const z of [-0.05, 0, 0.05]) cheek.add(chip(0.12, 0.01, 0.018), S.frame, [0, 0.006, z]);
    g.add(block(0.1, 0.07, 0.05, { bevel: 0.014 }), PALE_WORN, [0.25, 0.3, 0.86]);
    g.add(rod(0.012, 0.02, 6), S.gunmetal, [0.25, 0.44, 0.858], [Math.PI / 2, 0, 0]);
    g.on('lit').add(rod(0.017, 0.02, 8, 0.012), S.lightWarm, [0.25, 0.862, 0.44]);
  }
  // Team hood over the cab roof
  f.add(slab(0.38, 0.035, 0.24, 0.04, 0.012), S.armor, [0, 0.84, 0.46], [0.12, 0, 0]);
  digits(f.sub([0, 0.864, 0.465], [0.12, 0, 0]), [0, 0, 0], '07', 0.13);
  // Visor: deep dark box with small lamps and instrument lines
  const visorAt = [0, 0.675, 0.715] as const;
  const visorRot = along([0, 0.18, 0.24]);
  const visor = f.sub(visorAt, visorRot);
  visor.add(rim(cutRect(0.45, 0.27, 0.055), cutRect(0.37, 0.185, 0.04), 0.06, 0.014), T.pale, [0, 0.012, 0.005], [-Math.PI / 2, 0, 0]);
  visor.add(chip(0.39, 0.02, 0.21), T.black);
  for (const x of [-0.08, 0.03]) {
    visor.add(lathe([[0.036, 0], [0.046, 0.004], [0.046, 0.02], [0.038, 0.028], [0.033, 0.014]], 18, true), S.gunmetal, [x, 0.008, 0.01]);
    visor.on('lit').add(lathe([[0.034, 0.014], [0, 0.016]], 16), SIGNAL_DIM, [x, 0.008, 0.01]);
    visor.on('lit').add(lathe([[0.021, 0.016], [0.014, 0.022], [0, 0.024]], 14), SIGNAL, [x, 0.008, 0.01]);
  }
  for (let i = 0; i < 4; i++) visor.on('lit').add(chip(0.06 - (i % 2) * 0.02, 0.008, 0.009), i === 1 ? SIGNAL : SIGNAL_DIM, [0.125 - (i % 2) * 0.01, 0.012, -0.035 + i * 0.026]);
  visor.add(chip(0.34, 0.014, 0.01), S.gunmetal, [0, 0.014, -0.065]);
  visor.add(slab(0.4, 0.045, 0.04, 0.015, 0.012), PALE_WORN, [0, 0.032, -0.14]);
  // Door: lintel light and ribbed shutter
  const door = f.sub([0, 0.36, 0.832], [Math.PI / 2, 0, 0]);
  door.add(slab(0.37, 0.02, 0.33, 0.03, 0.006), S.frame, [0, 0, 0.01]);
  for (let i = 0; i < 4; i++) door.add(block(0.32, 0.02, 0.05, { bevel: 0.007 }), T.mid, [0, 0.014, 0.0 + i * 0.056]);
  for (const x of [-0.035, 0, 0.035]) door.add(chip(0.012, 0.012, 0.12), S.steel, [x, 0.028, 0.08]);
  door.add(slab(0.26, 0.018, 0.05, 0.014, 0.005), S.gunmetal, [0, 0.016, -0.09]);
  door.on('lit').add(chip(0.18, 0.012, 0.018), SIGNAL, [0, 0.026, -0.09]);
  f.add(block(0.42, 0.06, 0.05, { bevel: 0.014 }), PALE_WORN, [0, 0.545, 0.822]);
}

/** Ochre equipment saddle: two thick straps over the hull that carry the workshop's roof doors, skirts and panels. */
function saddle(r: Frame): void {
  const z = SADDLE_Z;
  // Strap outline in [x, y], outside then back along the inside
  const strap: [number, number][] = [
    [0.47, 0.96], [0.79, 0.62], [0.8, 0.5], [0.89, 0.5], [0.89, 0.65], [0.86, 0.7], [0.56, 1.02], [0.5, 1.05], [-0.02, 1.05], [-0.02, 0.96],
  ];
  for (const f of [r, r.flip()]) {
    f.add(plate(strap, 0.1, 0.018), OCHRE, [0, 0, z + STRAP]);
    f.add(plate(strap, 0.1, 0.018), OCHRE, [0, 0, z - STRAP]);
    // Skirt box the straps are anchored in
    f.add(loft([[0.3, 0.2, 0.78, 0.05, 0.86, z], [0.46, 0.24, 0.84, 0.06, 0.88, z], [0.55, 0.22, 0.82, 0.06, 0.87, z], [0.57, 0.18, 0.78, 0.05, 0.86, z]]), S.gunmetal);
    const skirt = f.sub([1.0, 0.45, z], [Math.PI / 2, Math.PI / 2, 0]);
    skirt.add(slab(0.24, 0.02, 0.09, 0.02, 0.006), T.mid);
    grab(skirt, [0, 0.01, 0], 0.13, 0.03, S.steel);
    const s = f.sub(SLOPE, along(SLOPE_DIR));
    for (const x of [-0.28, 0.28]) for (const d of [-0.13, 0.13]) {
      s.add(block(0.05, 0.03, 0.07, { bevel: 0.01 }), S.gunmetal, [x, 0.03, d]);
      s.add(rod(0.012, 0.014, 6), T.pale, [x, 0.05, d]);
    }
    // Warning lights on the shoulders of the front strap
    f.add(cylinder(0.045, 0.052, 0.03, 14, 0.008), S.gunmetal, [0.52, 1.05, z + STRAP]);
    f.add(lathe([[0.032, 1.06], [0.03, 1.085], [0.018, 1.1], [0, 1.104]], 12), S.visor, [0.52, 0, z + STRAP]);
  }
  // Lamp rail along the front strap
  r.add(slab(0.86, 0.02, 0.052, 0.012, 0.005), S.frame, [0, 1.055, z + STRAP]);
  for (let i = 0; i < LAMPS; i++) r.add(chip(0.05, 0.008, 0.022), SIGNAL_DIM, [(i / (LAMPS - 1) - 0.5) * 0.76, 1.066, z + STRAP]);
  r.on('runner').add(slab(0.062, 0.016, 0.034, 0.008, 0.004), SIGNAL, [0, 1.068, z + STRAP]);
  // Right slope: bolted access plate with four handles
  const flap = r.sub(SLOPE, along(SLOPE_DIR));
  flap.add(slab(0.235, 0.035, 0.42, 0.03, 0.01), OCHRE_DARK, [0, 0.016, 0]);
  inset(flap, [0, 0.04, 0.03], 0.19, 0.3, OCHRE_DARK, T.pale, 0.018, 0.018, 0.025);
  // Own mark: warning triangle, read from the front
  flap.add(rim([[-0.05, -0.035], [0.05, -0.035], [0, 0.05]], [[-0.026, -0.021], [0.026, -0.021], [0, 0.023]], 0.008, 0.001), OCHRE, [0, 0.048, 0.06], [-Math.PI / 2, 0, 0]);
  for (const g of [flap, flap.flip()]) for (const d of [-0.1, 0.16]) grab(g, [0.062, 0.045, d], 0.05, 0.024, T.pale, [0, 0.785 * (d < 0 ? 1 : -1), 0]);
  // Left slope: exhaust port and cooling fins
  const port = r.flip().sub(SLOPE, along(SLOPE_DIR));
  port.add(slab(0.24, 0.03, 0.42, 0.03, 0.01), OCHRE_DARK, [0, 0.01, 0]);
  louvre(port, [0, 0.026, 0.085], 0.17, 0.17, 4);
  port.add(lathe([[0.05, 0.02], [0.068, 0.024], [0.068, 0.045], [0.056, 0.055], [0.044, 0.03]], 20, true), S.steel, [0, 0.004, -0.11]);
  port.on('lit').add(lathe([[0.046, 0.034], [0.026, 0.044], [0, 0.047]], 18), FORGE, [0, 0.004, -0.11]);
}

/** One half of the workshop under the saddle: roof door, welding arm and its spark. */
function workshop(f: Frame, i: number): void {
  const z = SADDLE_Z;
  // Door leaf, hinged on its outer edge; the inside is striped
  const d = f.on(`door${i}`).sub([PIT.half + 0.01, 1.035, z]);
  const mid = -PIT.half / 2 - 0.002;
  d.add(block(PIT.half - 0.006, 0.03, PIT.deep - 0.01, { bevel: 0.008 }), i ? S.armor : T.pale, [mid, 0, 0]);
  d.add(cylinder(0.018, 0.018, PIT.deep - 0.03, 10, 0.004), S.gunmetal, [0, 0, 0], [Math.PI / 2, 0, 0]);
  hazard(d, [mid, -0.02, 0], PIT.half * 0.86, PIT.deep * 0.7, [Math.PI, 0, 0]);
  if (i) {
    d.add(slab(0.24, 0.014, 0.18, 0.02, 0.005), S.armorDark, [mid, 0.018, 0]);
    d.add(chip(0.16, 0.01, 0.03), S.frame, [mid, 0.026, 0]);
  } else {
    // Own mark: a spanner
    const tool: [number, number][] = [[-0.018, -0.085], [0.018, -0.085], [0.018, 0.02], [0.046, 0.045], [0.046, 0.09], [0.02, 0.09], [0.02, 0.058], [-0.02, 0.058], [-0.02, 0.09], [-0.046, 0.09], [-0.046, 0.045], [-0.018, 0.02]];
    d.add(plate(tool, 0.01, 0.001), S.gunmetal, [mid, 0.018, 0.01], [-Math.PI / 2, 0, -1.1]);
  }
  for (const x of [-0.05, -PIT.half + 0.04]) for (const e of [-0.22, 0.22]) d.add(rod(0.011, 0.012, 6), S.gunmetal, [x, 0.02, e]);

  // The lit cap of the warning light, with a halo ring
  const lamp = f.on(`beacon${i}`).sub([0.52, 1.05, z + STRAP]);
  lamp.add(lathe([[0.037, 0.008], [0.036, 0.036], [0.022, 0.054], [0, 0.06]], 12), BEACON);
  lamp.add(lathe([[0.05, 0.022], [0.062, 0.026], [0.05, 0.03]], 14, true), BEACON);

  // Arm: boom from the shoulder, forearm down to the tip
  const a = f.on(`arm${i}`);
  a.add(cylinder(0.038, 0.038, 0.07, 14, 0.008), S.gunmetal, SHOULDER, [Math.PI / 2, 0, 0]);
  strut(a, SHOULDER, ELBOW, 0.05, 0.042, S.hazard);
  a.add(cylinder(0.034, 0.034, 0.064, 14, 0.008), S.steel, ELBOW, [Math.PI / 2, 0, 0]);
  const e = f.on(`fore${i}`);
  const wrist: Vec3 = [TIP[0] + (ELBOW[0] - TIP[0]) * 0.42, TIP[1] + (ELBOW[1] - TIP[1]) * 0.42, TIP[2] + 0.008];
  strut(e, ELBOW, wrist, 0.038, 0.034, T.pale);
  strut(e, wrist, TIP, 0.018, 0.018, S.gunmetal, 0.004);
  e.add(sphere(0.026, 8), S.gunmetal, wrist);
  // Weld point with a few flying streaks
  const k = f.on(`spark${i}`).sub(TIP);
  k.add(sphere(0.019, 8), T.weld);
  for (let n = 0; n < 7; n++) {
    const angle = n * 2.4;
    const far = 0.05 + (n % 3) * 0.022;
    k.add(chip(0.005, 0.03 + (n % 3) * 0.018, 0.005), n % 2 ? BEACON : T.weld, [Math.sin(angle) * far, Math.cos(angle) * far, ((n % 3) - 1) * 0.03], [0, 0, -angle]);
  }
}

/** The pit, and in it a light table that lifts the armour plate the arms work on. */
function bench(r: Frame): void {
  const z = SADDLE_Z;
  r.add(chip(PIT.half * 2, 0.014, PIT.deep), S.frame, [0, PIT.floor, z]);
  for (const x of [-0.42, 0.42]) r.add(chip(0.014, 0.19, PIT.deep), T.mid, [x, PIT.floor + 0.09, z]);
  const table = r.on('bench').sub([0, PIT.table, z]);
  table.add(slab(0.62, 0.03, PIT.deep - 0.02, 0.03, 0.008), S.gunmetal, [0, -0.02, 0]);
  table.add(slab(0.6, 0.012, PIT.deep - 0.04, 0.03, 0.004), BENCH_DIM);
  for (const x of [-0.2, 0, 0.2]) table.add(slab(0.175, 0.01, PIT.deep - 0.08, 0.02, 0.003), BENCH, [x, 0.008, 0]);
  const job = r.on('job').sub([0, 1.01, z]);
  job.add(slab(0.21, 0.05, 0.14, 0.035, 0.014), T.pale);
  job.add(slab(0.13, 0.03, 0.09, 0.02, 0.008), S.armor, [0, 0.035, 0]);
  for (const x of [-0.13, 0.13]) job.add(block(0.05, 0.05, 0.06, { bevel: 0.01 }), S.gunmetal, [x, -0.005, 0]);
}

/** The big turning drum, the smaller one behind the cab, and the stern gear. */
function roof(r: Frame): void {
  const d = r.sub(DRUM);
  d.add(cylinder(0.34, 0.36, 0.05, 32, 0.012), S.steel, [0, 0.0, 0]);
  d.add(cylinder(0.3, 0.3, 0.1, 32, 0.005), T.black, [0, 0.05, 0]);
  boltCircle(d, [0, 0.027, 0], 0.335, 12, 0.012);
  r.on('heat').sub(DRUM).add(lathe([[0.303, 0.055], [0.312, 0.06], [0.312, 0.075], [0.303, 0.08]], 32, true), BENCH);
  const t = r.on('drum').sub(DRUM);
  // Tyre-like segmented casing with a stepped crown
  segments(t, [[0.2, 0.085], [0.315, 0.085], [0.335, 0.11], [0.335, 0.215], [0.3, 0.255], [0.2, 0.262]], 6, 0.07, S.gunmetal, [0, 0, 0], 0, 7);
  t.add(cylinder(0.312, 0.312, 0.13, 32, 0.01), S.frame, [0, 0.16, 0]);
  segments(t, band(0.25, 0.343, 0.15, 0.175, 0.006), 6, 0.2, S.steel, [0, 0, 0], 0, 6);
  t.add(lathe([[0.235, 0.255], [0.235, 0.275], [0.222, 0.285], [0.19, 0.285], [0.18, 0.25]], 32, true), S.steel);
  t.add(cylinder(0.185, 0.185, 0.02, 28, 0.003), T.black, [0, 0.245, 0]);
  t.add(slab(0.15, 0.045, 0.32, 0.03, 0.012), T.pale, [0, 0.268, 0]);
  t.add(slab(0.09, 0.016, 0.15, 0.02, 0.005), S.armor, [0, 0.294, 0]);
  for (const x of [-0.12, 0.12]) {
    t.add(block(0.05, 0.035, 0.2, { bevel: 0.01 }), S.gunmetal, [x, 0.262, 0]);
    t.add(chip(0.012, 0.01, 0.14), SIGNAL_DIM, [x, 0.281, 0]);
  }
  for (const z of [-0.115, 0.115]) t.add(rod(0.014, 0.016, 6), S.steel, [0, 0.295, z]);
  radial(6, Math.PI / 6, (a) => t.add(block(0.05, 0.12, 0.03, { bevel: 0.008 }), S.steel, [Math.sin(a) * 0.325, 0.165, Math.cos(a) * 0.325], [0, a, 0]));

  // Pedestal behind the roof edge
  d.add(cylinder(0.27, 0.3, 0.3, 24, 0.012), S.gunmetal, [0, -0.16, 0]);
  // Radar: a curved bar aerial turning on a squat drum
  const s = r.sub(RADAR);
  s.add(cylinder(0.15, 0.17, 0.06, 24, 0.012), S.steel, [0, 0.0, 0]);
  segments(s, band(0.08, 0.158, 0.04, 0.2, 0.026), 4, 0.12, S.gunmetal, [0, 0, 0], 0.4, 7);
  s.add(cylinder(0.142, 0.142, 0.13, 24, 0.006), S.frame, [0, 0.115, 0]);
  s.on('lit').add(lathe([[0.112, 0.196], [0.112, 0.206], [0.1, 0.208]], 24, true), SIGNAL);
  const n = r.on('radar').sub(RADAR);
  n.add(cylinder(0.095, 0.1, 0.03, 20, 0.008), T.pale, [0, 0.215, 0]);
  n.add(cylinder(0.035, 0.045, 0.13, 12, 0.006), S.steel, [0, 0.29, 0]);
  n.add(block(0.09, 0.05, 0.12, { bevel: 0.012 }), S.gunmetal, [0, 0.35, 0]);
  const reflector = arc(band(0.235, 0.25, -0.07, 0.07, 0.004), Math.PI - 0.95, Math.PI + 0.95, 14);
  n.add(reflector, T.pale, [0, 0.41, 0.15]);
  for (const y of [-0.045, 0.045]) n.add(arc(band(0.246, 0.262, y - 0.008, y + 0.008, 0.003), Math.PI - 0.95, Math.PI + 0.95, 14), S.armor, [0, 0.41, 0.15]);
  for (const x of [-0.16, 0, 0.16]) strut(n, [x, 0.345, -0.075 + Math.abs(x) * 0.35], [x, 0.475, -0.075 + Math.abs(x) * 0.35], 0.014, 0.05, S.gunmetal, 0.003);
  strut(n, [0, 0.36, 0.03], [0, 0.4, 0.15], 0.016, 0.016, S.steel, 0.003);
  n.add(block(0.05, 0.05, 0.04, { bevel: 0.01 }), S.gunmetal, [0, 0.41, 0.16]);

  // Stern: paired exhausts, vent and whip aerial
  for (const x of [0.46, 0.64]) {
    const e = r.sub([x + 0.04, 0.8, -0.72], [-0.62, 0, 0]);
    e.add(cylinder(0.06, 0.068, 0.26, 16, 0.01), S.gunmetal, [0, 0.06, 0]);
    e.add(cylinder(0.074, 0.074, 0.04, 16, 0.01), S.steel, [0, 0.0, 0]);
    e.add(lathe([[0.066, 0.19], [0.076, 0.2], [0.076, 0.235], [0.056, 0.24], [0.046, 0.2]], 16, true), S.steel);
    e.add(cylinder(0.05, 0.05, 0.012, 14, 0.002), T.black, [0, 0.205, 0]);
  }
  vent(r, [0.42, 0.985, -0.42], 0.14, 0.16, 4);
  duct(r, [[0.4, 0.9, -0.54], [0.46, 0.98, -0.62], [0.48, 0.86, -0.72]], 0.03, S.brass, { segments: 8, cuffs: [0.2, 0.7] });
  antenna(r, [-0.68, 0.76, -0.62], 0.4);
}

/** Boring tool slung beside the cab, under an arched cowl. */
function pod(r: Frame): void {
  const f = r.sub([POD[0], POD[1], FACE]);
  // Cowl: arched housing in team colour with a pale hoop
  const arch = (w: number, h: number): [number, number][] => [[-w, -0.2], [w, -0.2], [w, h * 0.35], [w * 0.62, h * 0.86], [w * 0.3, h], [-w * 0.3, h], [-w * 0.62, h * 0.86], [-w, h * 0.35]];
  f.add(plate(arch(0.215, 0.25), 0.34, 0.02), S.armor, [0, 0, 0.42]);
  f.add(plate(arch(0.24, 0.275), 0.07, 0.016), T.pale, [0, 0, 0.6]);
  f.add(plate(arch(0.24, 0.275), 0.05, 0.014), PALE_WORN, [0, 0, 0.33]);
  f.add(slab(0.1, 0.02, 0.12, 0.02, 0.006), S.armorDark, [0, 0.256, 0.5]);
  grab(f, [0, 0.262, 0.5], 0.06, 0.025);
  // Fixed collar and side shoulder with the bay number
  f.add(cylinder(0.165, 0.165, 0.05, 24, 0.012), S.gunmetal, [0, 0.0, 0.645], [Math.PI / 2, 0, 0]);
  f.add(slab(0.2, 0.05, 0.11, 0.03, 0.012), OCHRE, [0, 0.135, 0.665]);
  f.add(slab(0.2, 0.05, 0.11, 0.03, 0.012), OCHRE, [0, -0.135, 0.665]);
  for (const x of [-0.15, 0.15]) f.add(block(0.05, 0.16, 0.12, { bevel: 0.014 }), OCHRE_DARK, [x, 0, 0.665]);
  boltCircle(f.sub([0, 0, 0.672], [Math.PI / 2, 0, 0]), [0, 0, 0], 0.15, 8, 0.012);
  // Telescoping barrel
  const t = r.on('tool').sub([POD[0], POD[1], 0.64 + FACE], [Math.PI / 2, 0, 0]);
  t.add(cylinder(0.115, 0.125, 0.16, 24, 0.01), S.steel, [0, 0.05, 0]);
  for (const y of [0.02, 0.055, 0.09]) t.add(cylinder(0.128, 0.128, 0.014, 24, 0.004), S.gunmetal, [0, y, 0]);
  // Turning head: split jaws round a green lens
  const bit = r.on('bit').sub([POD[0], POD[1], 0.64 + FACE], [Math.PI / 2, 0, 0]);
  segments(bit, band(0.07, 0.122, 0.13, 0.235, 0.018), 3, 0.24, S.gunmetal, [0, 0, 0], 0, 7);
  bit.add(cylinder(0.095, 0.095, 0.1, 20, 0.006), S.frame, [0, 0.17, 0]);
  bit.add(lathe([[0.066, 0.215], [0.066, 0.236], [0.05, 0.236], [0.048, 0.222]], 20, true), T.pale);
  bit.add(lathe([[0.05, 0.22], [0.028, 0.226], [0, 0.228]], 18), S.glass);
  bit.on('lens').add(lathe([[0.05, 0.224], [0.028, 0.232], [0, 0.235]], 18), SIGNAL_DIM);
  bit.on('lens').add(chip(0.07, 0.01, 0.016), SIGNAL, [0, 0.236, 0]);
}

/** Left: a big slotted balance wheel. Right: bottles and pipework. */
function flanks(r: Frame): void {
  const w = r.on('disc').sub(DISC, [0, 0, Math.PI / 2]);
  w.add(arc(band(0.13, 0.25, -0.03, 0.05, 0.022), 0, TAU, 32), PALE_WORN);
  w.add(cylinder(0.14, 0.14, 0.05, 24, 0.01), S.gunmetal, [0, 0.01, 0]);
  w.add(cylinder(0.05, 0.065, 0.12, 14, 0.012), S.steel, [0, 0.03, 0]);
  radial(8, 0, (a) => w.add(chip(0.03, 0.012, 0.07), S.frame, [Math.sin(a) * 0.19, 0.051, Math.cos(a) * 0.19], [0, a, 0]));
  for (const [z, h] of [[-0.6, 0.2], [0.52, 0.16]] as const) {
    const c = r.sub([0.82, 0.62, z]);
    c.add(cylinder(0.06, 0.06, h, 16, 0.02), S.gunmetal, [0, h / 2 - 0.05, 0]);
    c.add(cylinder(0.066, 0.066, 0.03, 16, 0.006), OCHRE, [0, 0.03, 0]);
    c.add(cylinder(0.03, 0.04, 0.04, 10, 0.008), S.steel, [0, h - 0.04, 0]);
  }
  duct(r, [[0.82, 0.77, -0.6], [0.76, 0.86, -0.6], [0.62, 0.86, -0.6]], 0.024, S.brass, { segments: 8, cuffs: [0.8] });
}
