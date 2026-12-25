import { PlaneGeometry, type BufferGeometry } from 'three';
import { block, cylinder, horn, lathe, ModelBuilder, ring, S, sphere, tint, type Model, type Placement, type Surface, type Vec3 } from '../../kit';
import {
  AFT, clutter, engine, Face, facet, HOT_GLOW, hull, louvres, merge, petals, pipes, plates, railing, row, slab, wing, type Station,
} from './airkit';
import { Detail, Pattern } from '../../kit/surfaces';
import { sail } from './battlecruiserMotion';
import { bolts, box, piston, rod, turned } from './parts';

/** Bare warship plating: mid grey, its darker neighbour, and the bright metal of tubes and edges. */
const GREY: Surface = tint(S.hull, 0x8b949e, { metal: 0.4, rough: 0.46 });
const SLATE: Surface = tint(S.hull, 0x5b636e, { metal: 0.42, rough: 0.5 });
const BRIGHT: Surface = tint(S.hull, 0xbcc3ca, { metal: 0.5, rough: 0.4 });
const VENT: Surface = tint(S.gunmetal, 0x353b43, { pattern: Pattern.Grille });
const EMBER: Surface = { color: 0xff7a26, metal: 0, rough: 0.4, glow: 2.2, detail: Detail.Light };
/** Focus rings of the laser batteries, the colour of their beams. */
const FOCUS: Surface = { ...EMBER, color: 0xff3412, glow: 1.7 };
const BORE = 0.034;
const CABIN: Surface = { color: 0xffd98a, metal: 0, rough: 0.4, glow: 1.5, detail: Detail.Light };
const WOUND: Surface = { color: 0xff5a14, metal: 0, rough: 0.5, glow: 1.7, detail: Detail.Fluid };

/** The dorsal turret on each wing shoulder, mirrored to port. */
const TURRET: Vec3 = [0.47, 0.17, -0.42];

/** Where the hull gives way, just ahead of the reactor ring. */
const BREAK = 0.2;
/** Spine ribs along the neck. */
const RIBS = [-0.3, -0.12, 0.06, 0.24, 0.42, 0.6];

const STERN: ReadonlyArray<Station> = [
  { z: -0.36, w: 0.27, top: 0.19, bot: -0.22, ct: [0.1, 0.1] },
  { z: -0.56, w: 0.4, top: 0.3, bot: -0.32, ct: [0.12, 0.13] },
  { z: -1.24, w: 0.42, top: 0.3, bot: -0.32, ct: [0.12, 0.13] },
  { z: -1.42, w: 0.36, top: 0.25, bot: -0.26, ct: [0.11, 0.11] },
];
const BRIDGE: ReadonlyArray<Station> = [
  { z: -0.5, w: 0.25, top: 0.4, bot: 0.24, ct: [0.05, 0.05] },
  { z: -0.62, w: 0.31, top: 0.55, bot: 0.24, ct: [0.07, 0.11] },
  { z: -1.16, w: 0.24, top: 0.47, bot: 0.24, ct: [0.06, 0.08] },
  { z: -1.26, w: 0.2, top: 0.38, bot: 0.24, ct: [0.05, 0.06] },
];
const COLLAR: ReadonlyArray<Station> = [
  { z: 0.72, w: 0.24, top: 0.19, bot: -0.22, ct: [0.1, 0.1] },
  { z: 0.82, w: 0.31, top: 0.23, bot: -0.27, ct: [0.12, 0.12] },
  { z: 1.2, w: 0.31, top: 0.21, bot: -0.27, ct: [0.12, 0.12] },
  { z: 1.3, w: 0.25, top: 0.15, bot: -0.22, ct: [0.1, 0.1] },
];

/** Placement of things built flat on the drooping stern wing: local x = 0 at the root. */
const WING: Placement = { at: [0.38, 0.12, 0], rot: [0, 0, -0.3] };
const onWing = (x: number, y: number, z: number): Placement => ({
  at: [0.38 + Math.cos(0.3) * x + Math.sin(0.3) * y, 0.12 - Math.sin(0.3) * x + Math.cos(0.3) * y, z], rot: [0, 0, -0.3],
});
const ARM: Placement = { at: [0.28, 0.06, 0], rot: [0, 0, -0.1] };
const onArm = (x: number, y: number, z: number): Placement => ({
  at: [0.28 + Math.cos(0.1) * x + Math.sin(0.1) * y, 0.06 - Math.sin(0.1) * x + Math.cos(0.1) * y, z], rot: [0, 0, -0.1],
});

/** Clad face of `nu` by `nv` plates in two alternating greys. */
function clad(b: ModelBuilder, part: 'body' | 'fore', stations: ReadonlyArray<Station>, i: number, face: Face, nu: number, nv: number, light: Surface, dark: Surface, share = 3): void {
  const quad = facet(stations, i, face);
  const mirror = face === Face.Top || face === Face.Belly ? undefined : true;
  b.add(part, plates(quad, nu, nv, { stagger: 0.5, keep: (u, v) => (u * 5 + v * 3 + 9) % share !== 0 }), light, {}, mirror);
  b.add(part, plates(quad, nu, nv, { stagger: 0.5, t: 0.007, keep: (u, v) => (u * 5 + v * 3 + 9) % share === 0 }), dark, {}, mirror);
}

/**
 * Capital ship, about 3.5 tiles long: hammer-shaped gun bow, ribbed neck with lit gaps, a tall stern block with the
 * bridge on its roof, and two drooping stern wings that end in pairs of long tubes. Beam cannon between the prow wedges.
 */
export function battlecruiser(): Model {
  const b = new ModelBuilder();
  // The fore half is a part of its own: the ship breaks at the reactor when it dies
  b.part('body').part('fore', [0, -0.05, BREAK], 'body')
    .part('cannon', [0, -0.04, 1.3], 'fore').part('core', [0, -0.04, 1.5], 'cannon').part('halo', [0, -0.04, 1.6], 'cannon')
    // Parts this small are never simplified, so the lights stay whole at a distance
    .part('muzzle', [0, -0.04, 1.69], 'cannon').part('cabinsF', [0, 0, 0.33], 'fore').part('cabinsA', [0, 0, -0.03], 'body')
    .part('jawL', [0.24, -0.04, 1.2], 'fore').part('jawR', [-0.24, -0.04, 1.2], 'fore')
    .part('armL', [0.62, -0.1, 1.2], 'fore').part('armR', [-0.62, -0.1, 1.2], 'fore')
    .part('tipL', [1.0, -0.1, 1.02], 'fore').part('tipR', [-1.0, -0.1, 1.02], 'fore')
    .part('charge', [0, 0.2, 0.18], 'fore').part('lampL', [0.42, -0.08, 0.34], 'fore').part('lampR', [-0.42, -0.08, 0.34], 'fore')
    .part('radar', [0, 0.6, -0.8], 'body')
    .part('wingL', [0.36, 0.1, -0.8], 'body').part('wingR', [-0.36, 0.1, -0.8], 'body');
  const [x, y, z] = TURRET;
  b.part('turretL', TURRET, 'body').part('turretR', [-x, y, z], 'body')
    .part('gunsL', [x, y + 0.045, z], 'turretL').part('gunsR', [-x, y + 0.045, z], 'turretR');
  b.part('fireA', [0.2, 0.05, -1.62], 'body').part('fireB', [-0.2, 0.05, -1.62], 'body')
    .part('fireC', [0.14, -0.22, -1.5], 'body').part('fireD', [-0.14, -0.22, -1.5], 'body');
  // Running lights from the bow aft, lit one group after the other
  b.part('run0', [0, 0, 1], 'fore').part('run1', [0, 0, 0], 'body').part('runL2', [1.13, 0, -0.42], 'wingL').part('runR2', [-1.13, 0, -0.42], 'wingR')
    .part('runL3', [1.13, 0, -0.8], 'wingL').part('runR3', [-1.13, 0, -0.8], 'wingR').part('blaze', [0, 0.1, BREAK], 'body');

  neck(b);
  bow(b);
  stern(b);
  bridge(b);
  sternWings(b);
  turret(b);
  lights(b);

  return b.build({
    height: 0.95, radius: 1.35, hover: 2.4,
    // Six batteries in the order of the salvo, then the beam cannon
    muzzles: [
      { part: 'tipL', at: [1.02, -0.1, 1.62] }, { part: 'armR', at: [-0.62, -0.1, 1.75] }, { part: 'gunsL', at: [x, y + 0.045, z + 0.24] },
      { part: 'tipR', at: [-1.02, -0.1, 1.62] }, { part: 'armL', at: [0.62, -0.1, 1.75] }, { part: 'gunsR', at: [-x, y + 0.045, z + 0.24] },
      { part: 'cannon', at: [0, -0.04, 1.75] },
    ],
    exhausts: [
      { part: 'body', at: [0.2, 0.05, -1.84] }, { part: 'body', at: [-0.2, 0.05, -1.84] },
      { part: 'body', at: [0.14, -0.22, -1.62] }, { part: 'body', at: [-0.14, -0.22, -1.62] },
    ],
  }, sail);
}

/** Beam gun along +Z from z = 0. The tube is one straight piece and the focus ring sits loose on it, so a distant ship loses rings, not barrels. */
function gun(r: number, l: number, segments = 8): BufferGeometry {
  return merge([
    [turned([[r, 0], [r, l - r * 3.4], [r * 1.4, l - r * 3], [r * 1.4, l - r * 0.4], [r * 1.2, l], [r * 0.7, l], [0, l - r * 1.5]], segments), {}],
    [turned([[0, 0], [r * 1.5, 0], [r * 1.5, l * 0.24], [r * 0.97, l * 0.26]], segments), {}],
  ]);
}

/** Two of the ship's heavy guns, with a glowing focus ring behind each muzzle. */
function battery(b: ModelBuilder, part: string, mirror: string, places: ReadonlyArray<Vec3>, l: number): void {
  const ring = turned([[BORE * 0.97, 0], [BORE * 1.3, BORE * 0.25], [BORE * 1.3, BORE * 1.15], [BORE * 0.97, BORE * 1.4]], 8);
  for (const at of places) {
    b.add(part, gun(BORE, l), S.gunmetal, { at }, mirror);
    b.add(part, ring, FOCUS, { at: [at[0], at[1], at[2] + l * 0.56] }, mirror);
  }
}

/** Ribbed spine between bow and stern; light shows through the gaps. Built in two halves that part at the reactor. */
function neck(b: ModelBuilder): void {
  const rib = (w: number, d: number): BufferGeometry => hull([
    { z: d / 2, w: w - 0.012, top: 0.182, bot: -0.2, ct: [0.095, 0.095] }, { z: d / 2 - 0.018, w, top: 0.2, bot: -0.215, ct: [0.1, 0.1] },
    { z: -d / 2 + 0.018, w, top: 0.2, bot: -0.215, ct: [0.1, 0.1] }, { z: -d / 2, w: w - 0.012, top: 0.182, bot: -0.2, ct: [0.095, 0.095] },
  ], 0.01);
  const wide = rib(0.25, 0.115);
  const narrow = rib(0.262, 0.1);
  // What shows between the ribs: lit cabins, the glowing reactor ring, bare machinery
  const band = hull([{ z: 0.034, w: 0.212, top: 0.165, bot: -0.18, ct: [0.085, 0.085] }, { z: -0.034, w: 0.212, top: 0.165, bot: -0.18, ct: [0.085, 0.085] }], 0.004);
  const pane = new PlaneGeometry(0.066, 0.054).rotateX(-Math.PI / 2);
  const clamp = block(0.075, 0.035, 0.09, { bevel: 0.009, taper: [0.8, 0.9] });
  b.add('body', band, EMBER, { at: [0, 0, 0.15] });
  for (const [part, from, to, ribs, cabin, coil] of [['body', -0.42, 0.19, RIBS.slice(0, 3), -0.03, -0.21], ['fore', 0.21, 0.78, RIBS.slice(3), 0.33, 0.51]] as const) {
    const middle = (from + to) / 2;
    const length = to - from;
    b.add(part, hull([{ z: to, w: 0.17, top: 0.14, bot: -0.17 }, { z: from, w: 0.17, top: 0.14, bot: -0.17 }], 0.01), S.frame);
    // Torn, burning section that only shows once the halves part
    b.add(part, cylinder(0.13, 0.13, 0.012, 9, 0), WOUND, { at: [0, -0.02, part === 'body' ? to + 0.004 : from - 0.004], rot: AFT, scale: [1.15, 1, 1] });
    ribs.forEach((z, i) => {
      const dark = (i + (part === 'fore' ? 1 : 0)) % 2 === 1;
      b.add(part, dark ? narrow : wide, dark ? SLATE : GREY, { at: [0, 0, z] });
      b.add(part, clamp, BRIGHT, { at: [0.068, 0.208, z] }, true);
      b.add(part, clamp, GREY, { at: [0.258, 0.02, z], rot: [0, 0, -Math.PI / 2] }, true);
    });
    b.add(part, bolts(ribs.flatMap((z) => [[0.055, 0.226, z + 0.02], [0.08, 0.226, z - 0.02]] as Vec3[]), 0.008, 0.008), S.gunmetal, {}, true);
    b.add(part, band, S.gunmetal, { at: [0, 0, cabin] });
    b.add(part === 'fore' ? 'cabinsF' : 'cabinsA', merge([
      [pane, { at: [0.045, 0.173, 0] }], [pane, { at: [0.176, 0.13, 0], rot: [0, 0, -Math.PI / 4] }], [pane, { at: [0.22, 0.015, 0], rot: [0, 0, -Math.PI / 2] }],
    ]), CABIN, { at: [0, 0, cabin] }, true);
    b.add(part, ring(0.17, 0.02, 12, 5), S.brass, { at: [0, -0.01, coil], rot: AFT, scale: [1.15, 1, 1] });
    // Longerons and cable runs
    b.add(part, rod([0.262, -0.055, from], [0.262, -0.055, to], 0.018, 7), BRIGHT, {}, true);
    b.add(part, rod([0.24, -0.12, from], [0.24, -0.12, to], 0.024, 7), SLATE, {}, true);
    b.add(part, pipes(length, 3, 0.012, 3), S.gunmetal, { at: [0, 0.195, middle] });
    b.add(part, horn([[0.13, 0.21, from], [0.135, 0.235, from + length * 0.35], [0.13, 0.22, to]], 0.009, 0.009, 5, 6), S.gunmetal, {}, true);
    b.add(part, block(0.2, 0.05, length, { bevel: 0.016 }), S.gunmetal, { at: [0, -0.225, middle] });
    b.add(part, row(0.05, 0.01, 0.06, 3, 0.17), EMBER, { at: [0, -0.252, middle] });
  }
  // Power for the beam cannon creeps along these two channels while it charges
  b.add('body', box(0.026, 0.012, 0.5), S.frame, { at: [0.1, 0.212, -0.1] }, true);
  b.add('fore', box(0.026, 0.012, 0.56), S.frame, { at: [0.1, 0.212, 0.48] }, true);
  b.add('charge', box(0.02, 0.012, 0.56), HOT_GLOW.flame, { at: [0.1, 0.217, 0.46] }, true);
}

/** Hammer-shaped bow: collar, split prow with the beam cannon, two gun arms. */
function bow(b: ModelBuilder): void {
  b.add('fore', hull(COLLAR, 0.016), S.gunmetal);
  clad(b, 'fore', COLLAR, 1, Face.Flank, 3, 1, GREY, SLATE);
  clad(b, 'fore', COLLAR, 1, Face.Shoulder, 3, 1, SLATE, GREY);
  clad(b, 'fore', COLLAR, 1, Face.Belly, 3, 2, SLATE, GREY);
  // Turtle-back hatch in team colour
  const back: Station[] = [
    { z: 0.8, w: 0.13, top: 0.26, bot: 0.16, ct: [0.05, 0.05] }, { z: 0.88, w: 0.18, top: 0.33, bot: 0.16, ct: [0.08, 0.09] },
    { z: 1.08, w: 0.17, top: 0.32, bot: 0.16, ct: [0.08, 0.09] }, { z: 1.2, w: 0.1, top: 0.22, bot: 0.14, ct: [0.04, 0.04] },
  ];
  b.add('fore', hull(back, 0.012), S.armor);
  b.add('fore', block(0.09, 0.012, 0.16, { bevel: 0.004 }), S.frame, { at: [0, 0.328, 0.98], rot: [0.05, 0, 0] });
  b.add('fore', plates([[-0.035, 0.332, 0.91], [-0.035, 0.327, 1.05], [0.035, 0.327, 1.05], [0.035, 0.332, 0.91]], 2, 1, { t: 0.014 }), S.armorDark);
  b.add('fore', merge([0.925, 1.04].map((z) => [cylinder(0.012, 0.012, 0.012, 8, 0), { at: [0, 0.345, z] }] as const)), EMBER);
  b.add('fore', block(0.012, 0.03, 0.2, { bevel: 0.003 }), S.gunmetal, { at: [0.1, 0.318, 0.98], rot: [0, 0, -0.7] }, true);
  b.add('fore', block(0.12, 0.016, 0.14, { bevel: 0.004 }), VENT, { at: [0.22, 0.222, 0.94], rot: [0, 0, -0.7] }, true);

  // Prow: two heavy wedges either side of the cannon trench
  const wedge: Station[] = [
    { z: 1.16, w: 0.1, top: 0.16, bot: -0.2, ct: [0.05, 0.05] }, { z: 1.3, w: 0.12, top: 0.17, bot: -0.24, ct: [0.06, 0.06] },
    { z: 1.52, w: 0.1, top: 0.08, bot: -0.24, ct: [0.05, 0.06] }, { z: 1.66, w: 0.05, top: -0.05, bot: -0.2, ct: [0.02, 0.04] },
  ];
  const inside: readonly [number, number, number] = [0, -0.05, 1.35];
  b.add('jawL', hull(wedge, 0.014), SLATE, { at: [0.21, 0, 0] }, 'jawR');
  for (const [i, nu] of [[1, 2], [2, 1]] as const) {
    b.add('jawL', plates(facet(wedge, i, Face.Flank), nu, 1, { t: 0.014, from: inside }), GREY, { at: [0.21, 0, 0] }, 'jawR');
    b.add('jawL', plates(facet(wedge, i, Face.Top), nu, 1, { t: 0.012, from: inside }), GREY, { at: [0.21, 0, 0] }, 'jawR');
  }
  b.add('jawL', block(0.05, 0.02, 0.05, { bevel: 0.005 }), EMBER, { at: [0.26, 0.02, 1.565], rot: [0.75, 0.3, 0] }, 'jawR');
  b.add('jawL', block(0.05, 0.03, 0.22, { bevel: 0.008 }), S.hazard, { at: [0.115, 0.06, 1.38], rot: [0.12, 0, 0], scale: [0.4, 1, 1] }, 'jawR');
  // Beam cannon: stepped collar, dark throat, cooling blocks, a ring of light that spins up, the glowing core
  b.add('fore', cylinder(0.17, 0.17, 0.2, 16, 0.02), S.gunmetal, { at: [0, -0.04, 1.24], rot: AFT });
  b.add('cannon', turned([[0, 1.2], [0.15, 1.2], [0.15, 1.38], [0.125, 1.4], [0.125, 1.5], [0.15, 1.52], [0.15, 1.66], [0.135, 1.69], [0.105, 1.69], [0.095, 1.5], [0, 1.44]], 18), S.steel, { at: [0, -0.04, 0] });
  b.add('cannon', merge(Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    return [block(0.05, 0.035, 0.12, { bevel: 0.009 }), { at: [Math.sin(a) * 0.152, Math.cos(a) * 0.152, 0], rot: [0, 0, -a] }] as const;
  })), GREY, { at: [0, -0.04, 1.59] });
  b.add('halo', merge(Array.from({ length: 4 }, (_, i) => {
    const a = (i / 4) * Math.PI * 2;
    return [box(0.09, 0.024, 0.045), { at: [Math.sin(a) * 0.158, Math.cos(a) * 0.158, 0], rot: [0, 0, -a] }] as const;
  })), EMBER, { at: [0, -0.04, 1.46] });
  // Carrier that rides on the barrel and holds the four lights
  b.add('halo', ring(0.146, 0.013, 16, 5), S.brass, { at: [0, -0.04, 1.46], rot: AFT });
  b.add('muzzle', lathe([[0.128, 0], [0.097, 0.004]], 16), EMBER, { at: [0, -0.04, 1.692], rot: [Math.PI / 2, 0, 0] });
  b.add('core', sphere(0.085, 12), HOT_GLOW.core, { at: [0, -0.04, 1.5] });
  b.add('fore', pipes(0.34, 4, 0.014, 2), S.gunmetal, { at: [0, 0.13, 1.28], rot: [0.12, 0, 0] });
  // Focusing rods over the wedges
  b.add('jawL', gun(0.022, 0.46), S.gunmetal, { at: [0.17, 0.1, 1.4] }, 'jawR');
  b.add('jawL', block(0.1, 0.085, 0.16, { bevel: 0.018, taper: [0.8, 0.85] }), GREY, { at: [0.17, 0.13, 1.33] }, 'jawR');

  // Arms: dark core, pale leading edge, ribbed team-coloured pad
  b.add('fore', slab([[0.0, 0.84], [0.56, 0.76], [0.72, 0.84], [0.74, 1.14], [0.6, 1.3], [0.26, 1.27], [0.0, 1.2]], 0.13, 0.024), S.gunmetal, ARM, true);
  b.add('fore', slab([[0.03, 1.17], [0.25, 1.235], [0.58, 1.265], [0.7, 1.13], [0.76, 1.15], [0.62, 1.33], [0.25, 1.3], [0.03, 1.235]], 0.15, 0.018), GREY, ARM, true);
  b.add('fore', slab([[0.1, 0.86], [0.34, 0.825], [0.34, 1.21], [0.1, 1.145]], 0.05, 0.014), SLATE, onArm(0, 0.07, 0), true);
  const pad = [[0.15, 0.78], [0.6, 0.715], [0.71, 0.84], [0.71, 1.08], [0.57, 1.215], [0.15, 1.15]] as const;
  b.add('fore', slab(pad, 0.07, 0.022), S.armorDark, onArm(0, 0.075, 0), true);
  // Three raised fields on the pad with deep seams between
  b.add('fore', slab([[0.17, 0.805], [0.295, 0.788], [0.295, 1.152], [0.17, 1.133]], 0.044, 0.014), S.armor, onArm(0, 0.112, 0), true);
  b.add('fore', slab([[0.315, 0.785], [0.5, 0.758], [0.5, 0.945], [0.315, 0.96]], 0.044, 0.014), S.armor, onArm(0, 0.112, 0), true);
  b.add('fore', slab([[0.315, 0.98], [0.5, 0.965], [0.5, 1.183], [0.315, 1.156]], 0.044, 0.014), S.armor, onArm(0, 0.112, 0), true);
  b.add('fore', slab([[0.52, 0.755], [0.592, 0.743], [0.69, 0.852], [0.69, 1.07], [0.563, 1.192], [0.52, 1.186]], 0.044, 0.014), S.armor, onArm(0, 0.112, 0), true);
  b.add('fore', row(0.008, 0.03, 0.02, 4, 0.12, 0), EMBER, onArm(0.33, 0.02, 1.3), true);
  b.add('fore', bolts([[0.13, 0.12, 0.88], [0.13, 0.12, 1.12], [0.13, 0.12, 1.0]], 0.01, 0.01), BRIGHT, ARM, true);
  // Machinery under the pads, seen in the gap behind the arm
  b.add('fore', block(0.5, 0.1, 0.12, { bevel: 0.02 }), S.steel, { at: [0.55, -0.05, 0.83], rot: [0, 0.1, -0.1] }, true);
  b.add('fore', rod([0.3, -0.09, 0.755], [0.86, -0.13, 0.755], 0.02, 8), BRIGHT, {}, true);
  b.add('fore', merge([0.42, 0.56, 0.7].map((x) => [block(0.06, 0.07, 0.05, { bevel: 0.01 }), { at: [x, -0.02 - x * 0.1, 0.76] }] as const)), GREY, {}, true);
  b.add('fore', row(0.03, 0.014, 0.01, 7, 0.05, 0), CABIN, { at: [0.6, 0.012, 0.768], rot: [0, 0.13, -0.1] }, true);

  // Arm battery: two barrels in a mantlet below the leading edge
  b.add('fore', block(0.42, 0.13, 0.2, { bevel: 0.026 }), SLATE, { at: [0.62, -0.08, 1.12] }, true);
  b.add('armL', cylinder(0.062, 0.062, 0.3, 12), S.gunmetal, { at: [0.62, -0.1, 1.23], rot: [0, 0, Math.PI / 2] }, 'armR');
  for (const x of [0.52, 0.72]) {
    b.add('armL', block(0.125, 0.115, 0.13, { bevel: 0.018 }), GREY, { at: [x, -0.1, 1.28] }, 'armR');
  }
  battery(b, 'armL', 'armR', [[0.52, -0.1, 1.31], [0.72, -0.1, 1.31]], 0.42);

  // Dropped tips: carriage, stacked guns, team-coloured shield outside
  b.add('fore', block(0.09, 0.3, 0.32, { bevel: 0.024 }), S.gunmetal, { at: [0.99, -0.1, 0.96] }, true);
  b.add('fore', plates([[1.036, 0.04, 0.81], [1.036, 0.04, 1.11], [1.036, -0.24, 1.11], [1.036, -0.24, 0.81]], 2, 3, { t: 0.012 }), GREY, {}, true);
  b.add('fore', slab([[-0.17, -0.2], [0.02, -0.2], [0.02, 0.2], [-0.1, 0.2], [-0.17, 0.12]], 0.035, 0.012), S.armor, { at: [1.066, -0.09, 0.93], rot: [0, 0, 1.5] }, true);
  b.add('fore', slab([[-0.17, -0.06], [0.02, -0.06], [0.02, 0.06], [-0.17, 0.06]], 0.035, 0.012), S.armorDark, { at: [1.066, -0.09, 1.21], rot: [0, 0, 1.5] }, true);
  b.add('fore', block(0.14, 0.04, 0.3, { bevel: 0.012 }), GREY, { at: [1.0, 0.055, 0.96] }, true);
  b.add('fore', block(0.12, 0.03, 0.24, { bevel: 0.01 }), S.steel, { at: [1.0, -0.26, 0.96] }, true);
  for (const y of [-0.03, -0.17]) {
    b.add('tipL', turned([[0, 0.8], [0.045, 0.8], [0.055, 0.83], [0.055, 1.12], [0.045, 1.15], [0, 1.15]], 10), S.steel, { at: [1.02, y, 0] }, 'tipR');
  }
  battery(b, 'tipL', 'tipR', [[1.02, -0.03, 1.14], [1.02, -0.17, 1.14]], 0.46);
}

/** Tall stern block, engine housings and bells. */
function stern(b: ModelBuilder): void {
  b.add('body', hull(STERN, 0.018), S.gunmetal);
  clad(b, 'body', STERN, 0, Face.Shoulder, 1, 1, GREY, SLATE, 9);
  clad(b, 'body', STERN, 0, Face.Flank, 1, 2, GREY, SLATE);
  clad(b, 'body', STERN, 1, Face.Shoulder, 6, 1, GREY, SLATE);
  clad(b, 'body', STERN, 1, Face.Flank, 5, 3, GREY, SLATE);
  clad(b, 'body', STERN, 1, Face.Chine, 5, 1, SLATE, GREY);
  clad(b, 'body', STERN, 1, Face.Belly, 5, 3, SLATE, GREY);
  clad(b, 'body', STERN, 2, Face.Flank, 1, 2, GREY, SLATE);
  // Sloping forward deck with hatches, between neck and bridge
  b.add('body', plates(facet(STERN, 0, Face.Top), 2, 4, { t: 0.014 }), SLATE);
  b.add('body', clutter(0.24, 0.16, 7, 0.05, 7), S.steel, { at: [0, 0.27, -0.46], rot: [-0.5, 0, 0] });
  // Window rows along the flanks
  b.add('body', row(0.012, 0.018, 0.026, 9, 0.05), CABIN, { at: [0.428, 0.15, -0.88] }, true);
  b.add('body', row(0.012, 0.014, 0.022, 7, 0.05), CABIN, { at: [0.43, -0.12, -0.82] }, true);
  // Round structural joints where the neck enters the stern
  b.add('body', turned([[0.1, 0], [0.1, 0.03], [0.085, 0.045], [0.06, 0.045], [0.055, 0.025], [0.03, 0.025], [0.025, 0.05], [0, 0.05]], 14).rotateY(Math.PI / 2), GREY, { at: [0.32, 0.0, -0.44], rot: [0, -0.55, 0] }, true);
  b.add('body', row(0.012, 0.012, 0.018, 12, 0.036), CABIN, { at: [0.43, 0.06, -0.84] }, true);
  // Escape pods and hangar gate low on the flank
  b.add('body', merge([0, 1, 2, 3].map((i) => [cylinder(0.03, 0.03, 0.02, 10), { at: [0, 0, i * -0.085], rot: [0, 0, Math.PI / 2] }] as const)), BRIGHT, { at: [0.392, -0.24, -0.64], rot: [0, 0, -0.75] }, true);

  // Engine housings: boxed blocks with pale clamps around each big bell
  const housing: Station[] = [
    { z: -1.18, w: 0.16, top: 0.2, bot: -0.12, ct: [0.06, 0.06] }, { z: -1.26, w: 0.19, top: 0.25, bot: -0.15, ct: [0.07, 0.07] }, { z: -1.5, w: 0.18, top: 0.23, bot: -0.13, ct: [0.07, 0.07] },
  ];
  b.add('body', hull(housing, 0.016), SLATE, { at: [0.21, 0, 0] }, true);
  b.add('body', hull([{ z: 0.04, w: 0.2, top: 0.262, bot: -0.162, ct: [0.075, 0.075] }, { z: -0.04, w: 0.198, top: 0.258, bot: -0.158, ct: [0.075, 0.075] }], 0.01), GREY, { at: [0.21, 0, -1.4] }, true);
  b.add('body', block(0.11, 0.035, 0.2, { bevel: 0.01, taper: [0.8, 0.9] }), BRIGHT, { at: [0.21, 0.262, -1.36], rot: [-0.06, 0, 0] }, true);
  b.add('body', louvres(0.075, 0.13, 5, 0.014), S.gunmetal, { at: [0.21, 0.285, -1.36], rot: [-0.06, 0, 0] }, true);
  b.add('body', rod([0.415, 0.12, -1.16], [0.405, 0.12, -1.5], 0.02, 8), BRIGHT, {}, true);
  b.add('body', merge([-1.24, -1.33, -1.45].map((z) => [block(0.03, 0.06, 0.03, { bevel: 0.006 }), { at: [0, 0, z] }] as const)), S.gunmetal, { at: [0.408, 0.12, 0] }, true);
  engine(b, 'body', 'fireA', [0.2, 0.05, -1.6], 0.145, 0.24, ['body', 'fireB'], GREY, HOT_GLOW);
  b.add('body', petals(0.152, 0.13, 11), S.gunmetal, { at: [0.2, 0.05, -1.6], rot: AFT }, true);
  engine(b, 'body', 'fireC', [0.14, -0.22, -1.46], 0.08, 0.16, ['body', 'fireD'], S.steel, HOT_GLOW);
  b.add('body', petals(0.084, 0.09, 8), S.gunmetal, { at: [0.14, -0.22, -1.46], rot: AFT }, true);
  b.add('body', block(0.05, 0.34, 0.12, { bevel: 0.014 }), S.steel, { at: [0, 0.02, -1.46] });
  // Quarterdeck between the bridge and the engines
  b.add('body', plates([[-0.27, 0.302, -1.27], [0.27, 0.302, -1.27], [0.27, 0.256, -1.42], [-0.27, 0.256, -1.42]], 5, 2, { t: 0.012, stagger: 0.5 }), GREY);
  b.add('body', block(0.13, 0.07, 0.2, { bevel: 0.018, taper: [0.75, 0.8] }), SLATE, { at: [0, 0.3, -1.37], rot: [-0.25, 0, 0] });
  b.add('body', louvres(0.09, 0.13, 5, 0.014), S.steel, { at: [0, 0.337, -1.37], rot: [-0.25, 0, 0] });
  b.add('body', pipes(0.2, 2, 0.013, 2), S.steel, { at: [0.095, 0.295, -1.36], rot: [-0.28, 0, 0] }, true);
  // Keel
  const keel: Station[] = [{ z: -0.42, w: 0.07, top: -0.2, bot: -0.32 }, { z: -0.6, w: 0.12, top: -0.2, bot: -0.42 }, { z: -1.1, w: 0.12, top: -0.2, bot: -0.42 }, { z: -1.3, w: 0.07, top: -0.2, bot: -0.32 }];
  b.add('body', hull(keel, 0.016), SLATE);
}

/** Command block: slanted window front under a lipped, team-coloured roof, with stacks and masts behind. */
function bridge(b: ModelBuilder): void {
  b.add('body', hull(BRIDGE, 0.014), SLATE);
  b.add('body', plates(facet(BRIDGE, 1, Face.Shoulder), 3, 1, { t: 0.014 }), GREY, {}, true);
  b.add('body', plates(facet(BRIDGE, 1, Face.Flank), 5, 1, { t: 0.012 }), GREY, {}, true);
  // Window band across the slanted front, with mullions
  b.add('body', block(0.44, 0.052, 0.02, { bevel: 0.004 }), S.lightWarm, { at: [0, 0.468, -0.548], rot: [-0.67, 0, 0] });
  b.add('body', row(0.012, 0.062, 0.026, 7, 0.062, 0), S.gunmetal, { at: [0, 0.468, -0.547], rot: [-0.67, 0, 0] });
  b.add('body', block(0.4, 0.035, 0.03, { bevel: 0.008 }), GREY, { at: [0, 0.415, -0.5], rot: [-0.67, 0, 0] });
  b.add('body', row(0.012, 0.016, 0.022, 9, 0.045), CABIN, { at: [0.292, 0.37, -0.87], rot: [0, 0.13, 0] }, true);
  b.add('body', row(0.022, 0.014, 0.012, 9, 0.04, 0), CABIN, { at: [0, 0.352, -0.503], rot: [0, 0, 0] });
  // Cheeks closing the overhang beside the window band
  b.add('body', slab([[-0.09, 0.1], [0.1, -0.03], [0.1, -0.12], [-0.09, -0.12]], 0.05, 0.014), GREY, { at: [0.268, 0.46, -0.6], rot: [0, 0, Math.PI / 2] }, true);
  // Roof plates around a dark centre deck, sloping aft
  const roof = (at: Vec3): Placement => ({ at, rot: [-0.147, 0, 0] });
  b.add('body', slab([[-0.33, 0.3], [0.33, 0.3], [0.36, 0.22], [0.25, -0.3], [-0.25, -0.3], [-0.36, 0.22]], 0.05, 0.014), S.gunmetal, roof([0, 0.525, -0.87]));
  b.add('body', slab([[0.09, 0.285], [0.31, 0.285], [0.335, 0.22], [0.292, 0.0], [0.17, 0.0], [0.09, 0.09]], 0.05, 0.014), S.armor, roof([0, 0.562, -0.87]), true);
  b.add('body', slab([[0.18, -0.02], [0.288, -0.02], [0.235, -0.285], [0.18, -0.285]], 0.05, 0.014), S.armor, roof([0, 0.562, -0.87]), true);
  b.add('body', slab([[-0.075, 0.285], [0.075, 0.285], [0.075, 0.17], [-0.075, 0.17]], 0.046, 0.014), S.armor, roof([0, 0.562, -0.87]));
  // Yellow lip above the windows
  b.add('body', slab([[-0.33, 0.0], [0.33, 0.0], [0.37, -0.07], [0.35, -0.095], [0.31, -0.03], [-0.31, -0.03], [-0.35, -0.095], [-0.37, -0.07]], 0.06, 0.012), S.hazard, { at: [0, 0.578, -0.553], rot: [-0.147, 0, 0] });
  b.add('body', block(0.04, 0.05, 0.5, { bevel: 0.012 }), BRIGHT, { at: [0.318, 0.505, -0.89], rot: [-0.147, 0.15, 0] }, true);
  // Exhaust stacks: ribbed hump between the rear roof plates
  b.add('body', hull([{ z: 0.13, w: 0.1, top: 0.05, bot: -0.03 }, { z: 0.08, w: 0.13, top: 0.1, bot: -0.03 }, { z: -0.12, w: 0.13, top: 0.1, bot: -0.03 }, { z: -0.17, w: 0.1, top: 0.05, bot: -0.03 }], 0.012), S.steel, roof([0, 0.54, -1.02]));
  b.add('body', merge([-0.085, -0.02, 0.045].map((z) => [block(0.28, 0.12, 0.034, { bevel: 0.012, taper: [0.82, 0.8] }), { at: [0, 0.045, z] }] as const)), S.gunmetal, roof([0, 0.545, -1.02]));
  // Sensor head
  b.add('body', cylinder(0.055, 0.07, 0.04, 12), GREY, { at: [0, 0.585, -0.8] });
  b.add('radar', cylinder(0.042, 0.046, 0.04, 10), S.gunmetal, { at: [0, 0.62, -0.8] });
  b.add('radar', block(0.2, 0.055, 0.03, { bevel: 0.01, taper: [0.8, 1] }), BRIGHT, { at: [0, 0.665, -0.785], rot: [-0.3, 0, 0] });
  b.add('radar', block(0.05, 0.03, 0.05, { bevel: 0.008 }), EMBER, { at: [0, 0.655, -0.815], scale: [1, 0.7, 0.6] });
  // After face: door, lights and air intakes
  b.add('body', plates(facet(BRIDGE, 2, Face.Top), 1, 3, { t: 0.012 }), GREY);
  b.add('body', block(0.06, 0.09, 0.012, { bevel: 0.004 }), S.gunmetal, { at: [0, 0.32, -1.262] });
  b.add('body', block(0.012, 0.012, 0.01, { bevel: 0.002 }), S.lightRed, { at: [0, 0.376, -1.266] });
  b.add('body', row(0.022, 0.014, 0.012, 3, 0.036, 0), CABIN, { at: [0.1, 0.345, -1.258] }, true);
  // Masts, railings and crew hatches
  for (const [x, z, h] of [[0.2, -1.14, 0.26], [0.15, -1.19, 0.16]] as const) {
    b.add('body', horn([[x, 0.48, z], [x + 0.005, 0.48 + h * 0.5, z - 0.02], [x + 0.01, 0.48 + h, z - 0.05]], 0.01, 0.003, 5, 3), S.steel, {}, true);
  }
  b.add('body', cylinder(0.012, 0.02, 0.34, 7), S.steel, { at: [0, 0.68, -1.1] });
  b.add('body', block(0.16, 0.012, 0.012, { bevel: 0.003 }), S.steel, { at: [0, 0.78, -1.1] });
  b.add('body', railing(0.42, 0.035, 6), BRIGHT, { at: [0.345, 0.3, -1.22] }, true);
}

/** Drooping wings with armoured fields; pylons at their ends carry two long tubes each. */
function sternWings(b: ModelBuilder): void {
  b.add('wingL', slab([[-0.06, -0.42], [0.16, -0.36], [0.5, -0.22], [0.66, -0.3], [0.68, -0.98], [0.5, -1.2], [0.14, -1.28], [-0.06, -1.2]], 0.13, 0.026), S.gunmetal, WING, 'wingR');
  // Root armour, bright framing, then the angled team-coloured field in two parts
  b.add('wingL', slab([[0.0, -0.46], [0.13, -0.42], [0.13, -0.98], [0.2, -1.1], [0.2, -1.2], [0.0, -1.16]], 0.06, 0.018), SLATE, onWing(0, 0.075, 0), 'wingR');
  b.add('wingL', slab([[0.17, -0.38], [0.5, -0.24], [0.64, -0.31], [0.64, -0.4], [0.5, -0.335], [0.19, -0.465]], 0.06, 0.016), GREY, onWing(0, 0.075, 0), 'wingR');
  b.add('wingL', slab([[0.62, -0.42], [0.66, -0.42], [0.66, -0.96], [0.5, -1.15], [0.24, -1.21], [0.23, -1.14], [0.46, -1.08], [0.6, -0.92]], 0.07, 0.018), GREY, onWing(0, 0.075, 0), 'wingR');
  b.add('wingL', slab([[0.17, -0.49], [0.48, -0.36], [0.59, -0.42], [0.59, -0.6], [0.38, -0.6], [0.17, -0.6]], 0.075, 0.018), S.armor, onWing(0, 0.075, 0), 'wingR');
  b.add('wingL', slab([[0.17, -0.64], [0.34, -0.64], [0.34, -0.8], [0.58, -0.8], [0.58, -0.9], [0.44, -1.05], [0.24, -1.09], [0.17, -0.98]], 0.075, 0.018), S.armor, onWing(0, 0.075, 0), 'wingR');
  b.add('wingL', slab([[0.38, -0.63], [0.59, -0.63], [0.59, -0.77], [0.38, -0.77]], 0.03, 0.008), S.steel, onWing(0, 0.07, 0), 'wingR');
  b.add('wingL', block(0.18, 0.012, 0.11, { bevel: 0.003 }), VENT, onWing(0.485, 0.09, -0.7), 'wingR');
  b.add('wingL', block(0.08, 0.014, 0.2, { bevel: 0.003 }), VENT, onWing(0.065, 0.108, -0.62), 'wingR');
  b.add('wingL', clutter(0.1, 0.24, 6, 0.035, 41), S.steel, onWing(0.065, 0.1, -0.88), 'wingR');
  b.add('wingL', bolts([[0.03, 0.105, -1.12], [0.14, 0.105, -1.15], [0.3, 0.11, -1.17], [0.62, 0.11, -0.86], [0.62, 0.105, -0.36], [0.25, 0.105, -0.39]], 0.01, 0.01), BRIGHT, WING, 'wingR');
  b.add('wingL', row(0.05, 0.012, 0.014, 5, 0.035), S.hazard, onWing(0.63, 0.112, -0.63), 'wingR');
  // Struts bracing the wing from below
  for (const z of [-0.5, -0.95]) {
    const [sleeve, shaft] = piston([0.35, -0.17, z], [1.03, -0.27, z], 0.036, 0.5);
    b.add('wingL', sleeve, S.steel, {}, 'wingR');
    b.add('wingL', shaft, BRIGHT, {}, 'wingR');
  }

  // Pylon: two uprights with bare structure between them
  b.add('wingL', block(0.09, 0.5, 0.5, { bevel: 0.02, taper: [0.8, 0.8] }), S.frame, { at: [1.04, -0.15, -0.6] }, 'wingR');
  for (const z of [-0.34, -0.86]) {
    b.add('wingL', block(0.13, 0.52, 0.13, { bevel: 0.024, taper: [0.75, 0.8] }), GREY, { at: [1.05, -0.15, z] }, 'wingR');
    b.add('wingL', block(0.02, 0.2, 0.05, { bevel: 0.006 }), S.gunmetal, { at: [1.115, -0.13, z] }, 'wingR');
  }
  b.add('wingL', merge([-0.12, -0.04, 0.04, 0.12].map((z) => [cylinder(0.016, 0.016, 0.36, 7, 0), { at: [0, 0, z] }] as const)), GREY, { at: [1.095, -0.14, -0.6] }, 'wingR');
  b.add('wingL', block(0.14, 0.05, 0.62, { bevel: 0.014 }), SLATE, { at: [1.05, 0.03, -0.6] }, 'wingR');

  // Tubes: faceted battery at the stern end, clamped barrel, bright cone at the bow end
  const battery = hull([
    { z: -1.16, w: 0.05, top: 0.05, bot: -0.05 }, { z: -1.2, w: 0.095, top: 0.095, bot: -0.095, ct: [0.04, 0.04] },
    { z: -1.46, w: 0.095, top: 0.095, bot: -0.095, ct: [0.04, 0.04] }, { z: -1.52, w: 0.065, top: 0.065, bot: -0.065, ct: [0.03, 0.03] },
  ], 0.012);
  const tube = turned([[0, -1.2], [0.05, -1.2], [0.05, -1.08], [0.066, -1.07], [0.066, -1.03], [0.05, -1.02], [0.044, -1.0], [0.044, -0.1], [0.06, -0.09], [0.06, 0.0], [0, 0.0]], 12);
  const cone = turned([[0, -0.03], [0.05, -0.03], [0.088, 0.02], [0.094, 0.08], [0.05, 0.36], [0.036, 0.37], [0.03, 0.33], [0, 0.33]], 8);
  const clamps = merge([-0.94, -0.6, -0.26, -0.05].map((z) => [turned([[0.04, -0.03], [0.06, -0.026], [0.06, 0.026], [0.04, 0.03]], 12), { at: [0, 0, z] }] as const));
  for (const [x, y, dz] of [[1.05, 0.14, 0], [1.08, -0.42, 0.06]] as const) {
    const at: Vec3 = [x, y, dz];
    b.add('wingL', battery, GREY, { at }, 'wingR');
    b.add('wingL', block(0.09, 0.02, 0.19, { bevel: 0.007 }), BRIGHT, { at: [x, y + 0.097, dz - 1.33] }, 'wingR');
    b.add('wingL', block(0.02, 0.09, 0.19, { bevel: 0.007 }), BRIGHT, { at: [x + 0.097, y, dz - 1.33] }, 'wingR');
    b.add('wingL', cylinder(0.046, 0.046, 0.02, 8, 0.004), S.gunmetal, { at: [x, y, dz - 1.526], rot: AFT }, 'wingR');
    b.add('wingL', row(0.05, 0.008, 0.01, 3, 0.02, 1), EMBER, { at: [x, y, dz - 1.535] }, 'wingR');
    b.add('wingL', tube, BRIGHT, { at }, 'wingR');
    b.add('wingL', clamps, S.gunmetal, { at }, 'wingR');
    b.add('wingL', cone, BRIGHT, { at, rot: [0, 0, Math.PI / 8] }, 'wingR');
    b.add('wingL', wing([{ x: 0.08, y: 0, front: 0.12, back: -0.02, t: 0.02 }, { x: 0.13, y: 0, front: 0.04, back: -0.04, t: 0.01 }]), S.steel, { at, rot: [0, 0, 0.785] }, 'wingR');
  }
  // Shield blocks outside the lower tube
  for (const [z, l] of [[-0.98, 0.24], [-0.62, 0.38], [-0.26, 0.24]] as const) {
    b.add('wingL', block(0.06, 0.19, l, { bevel: 0.022, taper: [0.7, 0.92], shear: [-0.02, 0] }), S.armor, { at: [1.18, -0.4, z] }, 'wingR');
    b.add('wingL', block(0.1, 0.05, l * 0.5, { bevel: 0.01 }), S.gunmetal, { at: [1.12, -0.42, z] }, 'wingR');
  }
  // Fairing under the upper tube
  b.add('wingL', slab([[-0.05, -0.2], [0.05, -0.2], [0.05, 0.2], [-0.05, 0.2]], 0.04, 0.012), S.armor, { at: [1.13, 0.1, -0.2], rot: [0, 0, 1.2] }, 'wingR');
  b.add('wingL', slab([[-0.05, -0.1], [0.05, -0.1], [0.05, 0.1], [-0.05, 0.1]], 0.04, 0.012), S.armor, { at: [1.13, 0.1, -0.98], rot: [0, 0, 1.2] }, 'wingR');
}

/** Twin-barrelled turret on the wing shoulder. */
function turret(b: ModelBuilder): void {
  const [x, y, z] = TURRET;
  b.add('body', cylinder(0.085, 0.1, 0.04, 12), S.gunmetal, { at: [x, y - 0.01, z] }, true);
  b.add('turretL', cylinder(0.062, 0.07, 0.03, 10, 0.006), S.steel, { at: [x, y + 0.012, z] }, 'turretR');
  b.add('turretL', hull([
    { z: 0.07, w: 0.035, top: 0.075, bot: 0.024, ct: [0.012, 0.014] }, { z: 0.026, w: 0.062, top: 0.1, bot: 0.02, ct: [0.024, 0.026] }, { z: -0.08, w: 0.055, top: 0.095, bot: 0.022, ct: [0.022, 0.024] },
  ], 0.008), GREY, { at: [x, y, z] }, 'turretR');
  b.add('turretL', block(0.07, 0.014, 0.075, { bevel: 0.004 }), S.armor, { at: [x, y + 0.102, z - 0.03] }, 'turretR');
  b.add('gunsL', merge([-0.026, 0.026].flatMap((o) => [
    [cylinder(0.017, 0.02, 0.2, 7, 0), { at: [x + o, y + 0.045, z + 0.12], rot: AFT }] as const,
    [cylinder(0.025, 0.025, 0.045, 7, 0.004), { at: [x + o, y + 0.045, z + 0.2], rot: AFT }] as const,
  ])), S.gunmetal, {}, 'gunsR');
}

/** Search lamps on booms, running lights, the lit hangar gate, and the fires of a dying ship. */
function lights(b: ModelBuilder): void {
  b.add('fore', block(0.2, 0.045, 0.06, { bevel: 0.012 }), S.steel, { at: [0.33, -0.12, 0.34], rot: [0, 0, 0.1] }, true);
  b.add('lampL', cylinder(0.034, 0.04, 0.05, 8, 0.006), S.gunmetal, { at: [0.42, -0.1, 0.34] }, 'lampR');
  b.add('lampL', hull([{ z: 0.07, w: 0.04, top: -0.03, bot: -0.11 }, { z: 0.05, w: 0.052, top: -0.02, bot: -0.12 }, { z: -0.05, w: 0.036, top: -0.035, bot: -0.105 }], 0.007), S.armor, { at: [0.42, 0, 0.36] }, 'lampR');
  b.add('lampL', cylinder(0.03, 0.03, 0.008, 10, 0), S.lightWarm, { at: [0.42, -0.07, 0.434], rot: AFT }, 'lampR');
  // Aft boom: cable drum and antenna
  b.add('body', block(0.17, 0.045, 0.06, { bevel: 0.012 }), S.steel, { at: [0.32, -0.12, -0.04], rot: [0, 0, 0.1] }, true);
  b.add('body', cylinder(0.05, 0.05, 0.075, 10), SLATE, { at: [0.42, -0.1, -0.04], rot: AFT }, true);
  b.add('body', horn([[0.43, -0.08, -0.02], [0.5, 0.0, 0.0], [0.55, 0.1, 0.0]], 0.007, 0.002, 4, 3), S.steel, {}, true);

  const bead = box(0.026, 0.018, 0.034);
  b.add('run0', bead, S.lightWarm, { at: [1.0, 0.08, 1.06] }, true);
  b.add('run0', bead, S.lightWarm, { at: [0.33, 0.13, 1.17] }, true);
  b.add('run1', bead, S.lightWarm, { at: [0.268, 0.045, 0.06] }, true);
  b.add('run1', bead, S.lightWarm, { at: [0, 0.79, -1.1] });
  b.add('runL2', bead, S.lightRed, { at: [1.128, 0.0, -0.34] }, 'runR2');
  b.add('runL3', bead, S.lightRed, { at: [1.128, 0.0, -0.86] }, 'runR3');
  // Hangar gate under the stern
  b.add('body', block(0.22, 0.02, 0.3, { bevel: 0.006 }), CABIN, { at: [0, -0.418, -0.85] });

  const tongue = lathe([[0, 0], [0.36, 0.06], [0.5, 0.24], [0.42, 0.48], [0.2, 0.76], [0, 1]], 7);
  const FIRES = [
    [0.08, 0.12, -0.02, 0.17, 0.22, 0.25], [-0.09, 0.13, 0.02, 0.14, 0.27, -0.2], [0.18, 0.05, 0.0, 0.12, 0.2, -0.5], [-0.19, 0.03, -0.03, 0.12, 0.18, 0.5],
    [0.3, 0.27, -0.7, 0.13, 0.2, -0.2], [0.24, 0.29, -0.82, 0.1, 0.26, 0.1], [-0.12, 0.27, -1.3, 0.12, 0.2, 0.2],
  ] as const;
  for (const [x, y, z, r, h, tilt] of FIRES) {
    b.add('blaze', tongue, WOUND, { at: [x, y, z], scale: [r, h, r], rot: [-0.3, 0, tilt] });
    b.add('blaze', tongue, HOT_GLOW.flame, { at: [x, y + 0.02, z + 0.02], scale: [r * 0.5, h * 1.05, r * 0.5], rot: [-0.3, 0, tilt] });
  }
}
