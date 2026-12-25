import { BufferAttribute, BufferGeometry } from 'three';
import {
  block, clamp01, coil, cylinder, horn, lerp, ModelBuilder, S, smooth, TAU, tint,
  type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3,
} from '../../kit';
import { Detail, Pattern } from '../../kit/surfaces';
import { skeleton, stubShape } from '../../kit/skeleton';
import { Leg, tread, type Gait, type Stance } from './footwork';
import { slab } from './marauderForms';
import { beam, bolts, box, DARK, fuse, HALF_PI, hull, MECH, piston, rod, turned } from './parts';

/** Grey shell over the frame. */
const SHELL = tint(S.hull, 0x7f878e, { metal: 0.35, rough: 0.52 });
/** Pale plate: borders of the painted armour, gun sleeves, toe caps. */
const LIGHT = tint(S.hull, 0xb3b8ba, { metal: 0.2, rough: 0.54, wear: 0.35 });
/** Toe caps: the palest thing on it, so that every step is seen from above. */
const TOECAP = tint(S.hull, 0xe2e4e0, { metal: 0.08, rough: 0.58, wear: 0.35 });
const WARNING = tint(S.hazard, S.hazard.color, { pattern: Pattern.Hazard });
const VENT = tint(S.gunmetal, 0x30353b, { pattern: Pattern.Grille });
/** Barrels: bright enough to be a line on dark ground. */
const GUN = tint(S.steel, 0x858a8e, { metal: 0.62, rough: 0.42 });
/** Glass of the bridge, lit from inside. */
const CANOPY = tint(S.visor, 0xff9a24, { glow: 1.15, rough: 0.1, pattern: Pattern.Plain });
const HOT = tint(S.bile, 0xff5a14, { glow: 0.7 });
const BORE = tint(S.frame, 0x050506, { metal: 0, rough: 1, detail: Detail.None });
const TIP = tint(S.hull, 0xe0402a, { metal: 0.05, rough: 0.5, glow: 0.25 });
const DECK = tint(S.armor, S.armor.color, { pattern: Pattern.Inset });

/** Cross-section of a loft: [z, width, height, corner cut, centre y, width factor at the top, centre x]. */
type Ring = readonly [z: number, w: number, h: number, cut: number, y?: number, top?: number, x?: number];

/** Eight-sided castings along +Z. Two rings at the same z make a step, so collars and breeches cost one call. */
function loft(rings: readonly Ring[], bevel = 0.014): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const shrink = ([z, w, h, cut, y, top, x]: Ring, dz: number): Ring => [z + dz, w - bevel * 2, h - bevel * 2, Math.max(0.002, cut - bevel * 0.5), y, top, x];
  const all = [shrink(rings[0], 0), shrink(rings[0], bevel), ...rings.slice(1, -1), shrink(rings[rings.length - 1], -bevel), shrink(rings[rings.length - 1], 0)] as Ring[];
  const [z0, w0, h0, ...rest0] = all[1];
  all[1] = [z0, w0 + bevel * 2, h0 + bevel * 2, ...rest0] as unknown as Ring;
  const e = all.length - 2;
  const [z1, w1, h1, ...rest1] = all[e];
  all[e] = [z1, w1 + bevel * 2, h1 + bevel * 2, ...rest1] as unknown as Ring;

  const outline = all.map(([z, w, h, cut, y = 0, top = 1, x = 0]): Vec3[] => {
    const a = w / 2;
    const b = h / 2;
    const corners = [[a, cut - b], [a, b - cut], [a - cut, b], [cut - a, b], [-a, b - cut], [-a, cut - b], [cut - a, -b], [a - cut, -b]];
    return corners.map(([px, py]): Vec3 => [x + px * (1 + (top - 1) * ((py + b) / h)), y + py, z]);
  });
  const out: number[] = [];
  const edge: number[] = [];
  const triangle = (a: Vec3, b: Vec3, c: Vec3, worn: number): void => {
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-7) return;
    out.push(...a, ...b, ...c);
    edge.push(worn, worn, worn);
  };
  for (let r = 0; r < outline.length - 1; r++) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const [a, b, c, d] = [outline[r][i], outline[r][j], outline[r + 1][j], outline[r + 1][i]];
      const run = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
      const wide = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const worn = Math.min(run, wide) < 0.026 ? 1 : 0;
      triangle(a, b, c, worn);
      triangle(a, c, d, worn);
    }
  }
  const front = outline[outline.length - 1];
  const back = outline[0];
  for (let i = 1; i < 7; i++) {
    triangle(front[0], front[i], front[i + 1], 0);
    triangle(back[0], back[i + 1], back[i], 0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.computeVertexNormals();
  return geometry;
}

type Put = (geometry: BufferGeometry, surface: Surface, at?: Vec3, rot?: Vec3) => void;

/** Slab-sided muzzle brake with gas ports in its cheeks and a dark bore. */
function muzzle(put: Put, w: number, from: number, to: number, x: number, y: number, z = 0): void {
  const waist = from + (to - from) * 0.24;
  put(loft([[from, w * 0.8, w * 0.8, w * 0.2], [waist, w * 0.8, w * 0.8, w * 0.2], [waist, w, w, w * 0.26], [to, w, w, w * 0.26]], w * 0.05), GUN, [x, y, z]);
  const port = box(w * 1.02, w * 0.34, (to - from) * 0.15);
  put(fuse([0.48, 0.74].map((k) => [port, { at: [0, 0, from + (to - from) * k] as Vec3 }])), S.frame, [x, y, z]);
  put(turned([[w * 0.3, 0], [w * 0.38, 0], [w * 0.38, w * 0.07], [w * 0.3, w * 0.07]], 12), MECH, [x, y, z + to - w * 0.01]);
  put(cylinder(w * 0.31, w * 0.31, 0.004, 12, 0).rotateX(HALF_PI), BORE, [x, y, z + to]);
}

// ── Joints ────────────────────────────────────────────────────────────────────────────────────
const PELVIS: Vec3 = [0, 1.0, 0];
/** The legs stand further apart than they are drawn, the feet more than the hips: they come out from under guns and shoulders. */
const WIDER = { thigh: 0.11, shin: 0.16, foot: 0.2 };
const HIP: Vec3 = [0.46, 0.98, 0];
const KNEE: Vec3 = [0.59, 0.62, 0.2];
const ANKLE: Vec3 = [0.67, 0.2, -0.02];
const SHOULDER: Vec3 = [0.92, 1.74, -0.04];
/** Middle of the slab on the shoulder, and how far it slopes outward. */
const PAD: Vec3 = [1.03, 1.98, -0.05];
const PAD_TILT = -0.17;
/** Elbow, on the axis of the twin cannon. */
const ELBOW: Vec3 = [1.07, 1.2, -0.1];
const MUZZLE_Z = 1.46;
const BARREL_X = 0.112;
/** Trunnion of the gun that lies along the neck, and its muzzle at rest. */
const TRUNNION: Vec3 = [0.5, 2.05, -0.22];
const FLAK_END: Vec3 = [0.5, 2.05, 0.5];
/** Where the missiles leave the open shoulder. */
const CELLS: Vec3 = [1.03, 2.12, 0.02];
/** Points the effects know for the two weapons against flyers, see THOR_FLAK and THOR_MISSILES in fx/weapons.ts. */
const FLAK_PORT: Vec3 = [0.535, 2.5, -0.035];
const MISSILE_PORT: Vec3 = [0.45, 1.48, 0.63];
/** Where the hidden cases wait, in the open so that no baked shadow of the arm sticks to them. */
const CASE: Vec3 = [1.05, 0.5, -0.6];

const mirrored = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];

/**
 * Walking fortress. A lit bridge juts out in front of a broad chest between two slabs of shoulder armour, and each arm is a twin cannon
 * as long as a Siege Tank. The guns against flyers lie flat beside the neck and rise when they are needed; with Explosive Payload the
 * shoulders slide open over two racks of missiles instead.
 */
export function thor(): Model {
  const b = new ModelBuilder();
  b.part('hips', PELVIS)
    .part('torso', [0, 1.2, 0], 'hips')
    .part('bridge', [0, 1.8, 0.28], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    const at = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
    b.part(`pad${n}`, at([0.72, 1.95, -0.05]), 'torso')
      .part(`lid${n}`, at(PAD), `pad${n}`)
      // Hold no shape: the animator keeps them at the mouths of the weapons against flyers
      .part(`rack${n}`, at(MISSILE_PORT), `pad${n}`)
      .part(`flak${n}`, at(TRUNNION), 'torso')
      .part(`tube${n}`, at(FLAK_PORT), `flak${n}`)
      .part(`arm${n}`, at(SHOULDER), 'torso')
      .part(`fore${n}`, at(ELBOW), `arm${n}`)
      .part(`out${n}`, at(ELBOW), `fore${n}`)
      .part(`in${n}`, at(ELBOW), `fore${n}`)
      .part(`thigh${n}`, at(HIP), 'hips')
      .part(`shin${n}`, at(KNEE), `thigh${n}`)
      .part(`foot${n}`, at(ANKLE), `shin${n}`)
      .part(`case${n}`, at(CASE));
  }
  /** Shapes on the centre line. */
  const mid = (part: string): Put => (g, surface, at, rot) => { b.add(part, g, surface, { at, rot }); };
  /** Shapes for the left side, copied to the right. */
  const pair = (part: string, dx = 0): Put => {
    const stem = /L$/.test(part) ? `${part.slice(0, -1)}R` : true;
    return (g, surface, at = [0, 0, 0], rot) => { b.add(part, g, surface, { at: [at[0] + dx, at[1], at[2]], rot }, stem); };
  };
  trunk(mid, pair);
  bridge(mid('bridge'), pair('bridge'));
  shoulders(pair);
  cannons(pair);
  legs(pair);

  const y = ELBOW[1];
  const z = MUZZLE_Z - 0.02;
  return b.build({
    height: 2.3, radius: 1.25,
    muzzles: [
      { part: 'outL', at: [ELBOW[0] + BARREL_X, y, z] }, { part: 'outR', at: [-ELBOW[0] - BARREL_X, y, z] },
      { part: 'inL', at: [ELBOW[0] - BARREL_X, y, z] }, { part: 'inR', at: [BARREL_X - ELBOW[0], y, z] },
    ],
    exhausts: [{ part: 'torso', at: [0.2, 1.62, -0.9] }, { part: 'torso', at: [-0.2, 1.62, -0.9] }],
  }, animate);
}

type Maker = (part: string, dx?: number) => Put;

function trunk(mid: Maker, pair: Maker): void {
  // Pelvis
  const hips = mid('hips');
  const hipPair = pair('hips');
  hips(cylinder(0.13, 0.13, 0.8, 14, 0.02).rotateZ(HALF_PI), DARK, [0, 0.98, 0]);
  hips(loft([[-0.2, 0.3, 0.2, 0.05, 0.98], [-0.1, 0.42, 0.26, 0.06, 0.98], [0.1, 0.42, 0.26, 0.06, 0.98], [0.2, 0.3, 0.2, 0.05, 0.97]]), SHELL);
  hips(hull([[0.16, 0.74], [0.24, 0.73], [0.33, 1.0], [0.29, 1.1], [0.17, 1.1]], 0.2, { bevel: 0.016, top: 1.4 }), S.armor);
  hips(hull([[-0.29, 0.84], [-0.18, 0.78], [-0.16, 1.08], [-0.28, 1.1]], 0.26, { bevel: 0.016 }), S.armorDark);
  hipPair(hull([[-0.12, 0.84], [0.12, 0.84], [0.16, 1.08], [-0.16, 1.08]], 0.05, { bevel: 0.012 }), SHELL, [0.23, 0, 0]);
  // Waist: a bare turntable, half as wide as the chest on it
  hips(cylinder(0.25, 0.28, 0.08, 18, 0.016), MECH, [0, 1.13, 0]);
  const torso = mid('torso');
  const flank = pair('torso');
  torso(turned([[0, 0], [0.2, 0], [0.2, 0.05], [0.225, 0.06], [0.225, 0.1], [0.2, 0.11], [0.2, 0.2], [0, 0.2]], 16).rotateX(-HALF_PI), DARK, [0, 1.16, 0]);
  flank(horn([[0.17, 1.16, -0.14], [0.33, 1.24, -0.2], [0.3, 1.42, -0.18]], 0.03, 0.03, 7), S.rubber);
  flank(horn([[0.17, 1.15, 0.12], [0.31, 1.22, 0.18], [0.3, 1.4, 0.2]], 0.024, 0.024, 7), S.rubber);

  // Chest: opens upward from the waist to the shoulders
  torso(hull([[-0.32, 1.32], [0.28, 1.32], [0.5, 1.56], [0.5, 1.84], [0.34, 1.98], [-0.46, 1.98], [-0.66, 1.82], [-0.6, 1.5]], 0.52, { bevel: 0.034, top: 2.1 }), SHELL);
  torso(hull([[-0.2, 1.28], [0.24, 1.28], [0.5, 1.5], [0.52, 1.62], [0.4, 1.62], [0.2, 1.4], [-0.2, 1.36]], 0.3, { bevel: 0.016, top: 1.25 }), S.armorDark);
  // Intakes on either side of the bridge
  flank(hull([[0.47, 1.6], [0.56, 1.62], [0.54, 1.86], [0.44, 1.9]], 0.26, { bevel: 0.016 }), LIGHT, [0.42, 0, 0]);
  flank(block(0.19, 0.18, 0.03, { bevel: 0.006 }), VENT, [0.42, 1.745, 0.55], [-0.08, 0, 0]);
  flank(hull([[-0.3, -0.16], [0.26, -0.2], [0.34, 0.0], [0.28, 0.14], [-0.34, 0.14], [-0.4, -0.04]], 0.05, { bevel: 0.014 }), S.armorDark, [0.475, 1.68, -0.08], [0, 0, -0.5]);

  // Deck behind the bridge: the painted plate that is seen from above
  const slope: Vec3 = [-0.07, 0, 0];
  torso(slab([[-0.22, 0.2], [0.22, 0.2], [0.38, 0.02], [0.38, -0.42], [0.25, -0.64], [-0.25, -0.64], [-0.38, -0.42], [-0.38, 0.02]], 0.1, 0.022), LIGHT, [0, 2.02, 0], slope);
  torso(slab([[-0.18, 0.17], [0.18, 0.17], [0.33, 0.0], [0.33, -0.4], [0.22, -0.59], [-0.22, -0.59], [-0.33, -0.4], [-0.33, 0.0]], 0.06, 0.02), DECK, [0, 2.075, 0], slope);
  torso(block(0.14, 0.03, 0.2, { bevel: 0.01 }), LIGHT, [0, 2.09, -0.38], slope);
  torso(block(0.09, 0.012, 0.15, { bevel: 0.004 }), VENT, [0, 2.107, -0.38], slope);
  flank(block(0.026, 0.012, 0.3, { bevel: 0.004 }), S.armorDark, [0.16, 2.107, -0.14], slope);
  flank(block(0.05, 0.02, 0.03, { bevel: 0.006 }), S.lightGreen, [0.25, 2.112, -0.03], slope);
  torso(bolts([[-0.27, 0, 0.09], [0.27, 0, 0.09], [-0.345, 0, -0.2], [0.345, 0, -0.2], [-0.29, 0, -0.52], [0.29, 0, -0.52]], 0.016, 0.014), MECH, [0, 2.073, 0], slope);
  // Rungs up the side of the chest, seams of armour in front, cooling pipes round the back
  flank(fuse([0, 1, 2, 3].map((i) => [box(0.03, 0.022, 0.16), { at: [i * 0.062, i * 0.1, 0] as Vec3 }])), MECH, [0.4, 1.46, -0.42]);
  flank(hull([[-0.12, 1.4], [0.24, 1.4], [0.42, 1.56], [0.42, 1.62], [0.2, 1.62], [-0.12, 1.5]], 0.07, { bevel: 0.012 }), LIGHT, [0.36, 0, 0], [0, 0, 0]);
  flank(horn([[0.3, 1.86, -0.7], [0.46, 1.8, -0.72], [0.56, 1.6, -0.56]], 0.034, 0.034, 8), GUN);
  flank(horn([[0.3, 1.78, -0.74], [0.42, 1.72, -0.74], [0.5, 1.54, -0.58]], 0.024, 0.024, 7), MECH);
  // Trough in which the guns against flyers lie
  flank(block(0.23, 0.05, 0.86, { bevel: 0.012 }), DARK, [0.51, 1.985, -0.08]);

  // Power plant: a flat block with its hot louvres facing straight back
  torso(loft([[-0.86, 0.5, 0.36, 0.06, 1.66], [-0.8, 0.66, 0.46, 0.08, 1.67], [-0.58, 0.74, 0.5, 0.08, 1.68]]), SHELL);
  torso(hull([[-0.85, 1.87], [-0.6, 1.93], [-0.58, 1.97], [-0.82, 1.92]], 0.56, { bevel: 0.01 }), S.armor);
  for (const x of [0.13]) {
    flank(block(0.2, 0.24, 0.02, { bevel: 0.006 }), HOT, [x, 1.66, -0.856]);
    flank(fuse([-0.08, -0.03, 0.02, 0.07].map((dy) => [box(0.2, 0.024, 0.05), { at: [0, dy, 0] as Vec3, rot: [-0.5, 0, 0] as Vec3 }])), DARK, [x, 1.665, -0.868]);
  }
  torso(block(0.06, 0.03, 0.02, { bevel: 0.006 }), S.lightRed, [0, 1.84, -0.865]);
  flank(horn([[0.24, 1.46, -0.74], [0.44, 1.46, -0.66], [0.48, 1.6, -0.5]], 0.028, 0.028, 7), S.rubber);
}

/** The bridge is the head: glass that faces forward and up, a painted brow over it, a gun on either side of the chin. */
function bridge(cab: Put, both: Put): void {
  cab(cylinder(0.17, 0.17, 0.3, 14, 0.02).rotateX(HALF_PI), DARK, [0, 1.8, 0.4]);
  cab(hull([[0.42, 1.64], [0.62, 1.5], [0.92, 1.5], [1.03, 1.6], [1.03, 1.68], [0.66, 2.06], [0.36, 2.08], [0.36, 1.7]], 0.52, { bevel: 0.028, top: 0.86, front: 0.84 }), LIGHT);
  cab(hull([[0.64, 2.05], [1.0, 1.66], [1.045, 1.68], [1.045, 1.72], [0.7, 2.1], [0.64, 2.1]], 0.46, { bevel: 0.012, top: 0.84, front: 0.9 }), DARK);
  cab(hull([[0.68, 2.05], [1.0, 1.7], [1.056, 1.706], [1.054, 1.73], [0.715, 2.112], [0.68, 2.11]], 0.39, { bevel: 0.01, top: 0.84, front: 0.9 }), CANOPY);
  both(beam([0.066, 2.106, 0.71], [0.07, 1.712, 1.058], 0.02, 0.024, { bevel: 0.005 }), DARK);
  cab(beam([-0.18, 1.93, 0.872], [0.18, 1.93, 0.872], 0.022, 0.02, { bevel: 0.005 }), DARK);
  both(bolts([[0.215, 2.02, 0.5], [0.215, 1.7, 0.52]], 0.014), MECH, [0.045, 0, 0]);
  // Brow, cheeks and chin
  cab(hull([[0.32, 2.05], [0.7, 2.06], [0.76, 2.1], [0.72, 2.155], [0.5, 2.2], [0.32, 2.17]], 0.54, { bevel: 0.02, top: 0.8, front: 0.92 }), DECK);
  both(hull([[0.44, 1.66], [0.62, 1.55], [0.94, 1.55], [1.05, 1.64], [1.05, 1.7], [0.72, 2.04], [0.44, 2.04]], 0.05, { bevel: 0.014, top: 0.9 }), S.armor, [0.245, 0, 0], [0, -0.1, 0.05]);
  both(block(0.02, 0.05, 0.14, { bevel: 0.006 }), DARK, [0.274, 1.76, 0.68], [0.5, -0.1, 0]);
  cab(hull([[0.6, 1.46], [0.92, 1.44], [1.08, 1.52], [1.08, 1.61], [0.6, 1.6]], 0.3, { bevel: 0.016, front: 0.8 }), DARK);
  cab(block(0.16, 0.06, 0.02, { bevel: 0.005 }), VENT, [0, 1.565, 1.08]);
  both(rod([0.115, 1.5, 0.8], [0.115, 1.49, 1.2], 0.022, 8), GUN);
  both(block(0.06, 0.036, 0.02, { bevel: 0.008 }), S.lightWarm, [0.17, 1.63, 1.03], [0, 0.2, 0]);
}

function shoulders(pair: Maker): void {
  const cos = Math.cos(PAD_TILT);
  const sin = Math.sin(PAD_TILT);
  const on = (x: number, y: number, z: number): Vec3 => [PAD[0] + x * cos - y * sin, PAD[1] + x * sin + y * cos, PAD[2] + z];
  const rot: Vec3 = [0, 0, PAD_TILT];
  pair('torso')(cylinder(0.14, 0.14, 0.5, 14, 0.02).rotateZ(HALF_PI), DARK, [0.72, 1.74, -0.04]);
  const pad = pair('padL');
  const outline = (by: number): Array<readonly [number, number]> => [
    [-0.33 + by, -0.4 + by * 0.6], [-0.33 + by, 0.38 - by * 0.6], [-0.2 + by * 0.6, 0.5 - by], [0.2 - by * 0.4, 0.5 - by], [0.37 - by, 0.3 - by * 0.4], [0.37 - by, -0.36 + by * 0.4], [0.22 - by * 0.4, -0.52 + by], [-0.2 + by * 0.6, -0.52 + by],
  ];
  pad(slab(outline(0.09), 0.16, 0.03), DARK, on(0, -0.13, 0), rot);
  pad(slab(outline(0), 0.12, 0.028), LIGHT, on(0, 0, 0), rot);
  // Rack under the lid: noses of six missiles in a dark tray
  pad(block(0.46, 0.03, 0.66, { bevel: 0.008 }), S.frame, on(0.01, 0.05, 0.02), rot);
  const cells = [-0.2, 0.0, 0.2].flatMap((z) => [-0.105, 0.105].map((x): Vec3 => [x, 0, z]));
  pad(fuse(cells.map((at) => [cylinder(0.078, 0.084, 0.03, 10, 0.006), { at }] as const)), MECH, on(0.01, 0.062, 0.02), rot);
  pad(fuse(cells.map((at) => [turned([[0.06, 0], [0.05, 0.028], [0.022, 0.044], [0, 0.046]], 10).rotateX(-HALF_PI), { at }] as const)), TIP, on(0.01, 0.072, 0.02), rot);
  pad(bolts([[-0.29, 0, -0.3], [-0.29, 0, 0.3], [-0.12, 0, 0.45], [0.14, 0, 0.45], [0.33, 0, 0.2], [0.33, 0, -0.26], [0.14, 0, -0.47], [-0.12, 0, -0.47]], 0.018, 0.014), MECH, on(0, 0.062, 0), rot);
  pad(fuse([-0.3, 0.3].map((z) => [cylinder(0.05, 0.05, 0.09, 10, 0.01).rotateZ(HALF_PI), { at: [0, 0, z] as Vec3 }])), MECH, on(-0.35, -0.03, 0), rot);
  pad(hull([[-0.2, -0.05], [0.16, -0.08], [0.22, 0.03], [-0.24, 0.03]], 0.03, { bevel: 0.01 }), LIGHT, on(0.392, -0.05, 0), [0, 0, 0.12]);
  // Lid: one painted plate with a raised rib
  const lid = pair('lidL');
  lid(slab(outline(0.045), 0.07, 0.024), DECK, on(0, 0.125, 0), rot);
  lid(slab([[0.1, -0.3], [0.1, 0.3], [0.2, 0.32], [0.25, 0.22], [0.25, -0.24], [0.2, -0.34]], 0.04, 0.012), S.armor, on(0, 0.17, 0), rot);
  lid(fuse([-0.06, 0, 0.06].map((z) => [block(0.16, 0.014, 0.028, { bevel: 0.004 }), { at: [0, 0, z] as Vec3 }])), DARK, on(-0.08, 0.163, -0.3), rot);
  // Skirt over the arm, lamp and warning stripe on its edge
  pad(hull([[-0.36, 0.06], [-0.26, -0.2], [0.2, -0.24], [0.34, 0.06]], 0.06, { bevel: 0.016 }), S.armor, on(0.355, -0.09, 0), [0, 0, 0.12]);
  pad(block(0.014, 0.05, 0.3, { bevel: 0.004 }), WARNING, on(0.395, -0.16, -0.02), [0, 0, 0.12]);
  pad(block(0.24, 0.05, 0.03, { bevel: 0.01 }), VENT, on(0.0, -0.05, 0.49), rot);
  pad(block(0.05, 0.03, 0.02, { bevel: 0.006 }), S.lightGreen, on(0.17, -0.02, 0.49), rot);

  // Gun against flyers: cradle, long breech and one barrel, flat beside the neck
  const flak = pair('flakL');
  const [x, y] = TRUNNION;
  flak(cylinder(0.07, 0.07, 0.24, 12, 0.012).rotateZ(HALF_PI), MECH, TRUNNION);
  flak(loft([[-0.62, 0.12, 0.12, 0.03], [-0.56, 0.18, 0.18, 0.04], [-0.08, 0.18, 0.18, 0.04], [0.0, 0.12, 0.13, 0.03]]), DARK, [x, y, 0]);
  flak(block(0.12, 0.02, 0.32, { bevel: 0.006 }), SHELL, [x, y + 0.095, -0.36]);
  flak(turned([[0.052, -0.02], [0.052, 0.12], [0.044, 0.14], [0.044, 0.34]], 10), GUN, [x, y, 0]);
  muzzle(flak, 0.12, 0.32, 0.5, x, y);
}

function cannons(pair: Maker): void {
  const [x, y] = ELBOW;
  // Upper arm: ball, beam, rams
  const arm = pair('armL');
  arm(cylinder(0.17, 0.17, 0.2, 14, 0.02).rotateZ(HALF_PI), DARK, [0.99, 1.72, -0.04]);
  arm(beam([1.02, 1.74, -0.04], [x, y, ELBOW[2]], 0.24, 0.24, { bevel: 0.04 }), DARK);
  arm(beam([1.03, 1.62, 0.09], [x, 1.36, 0.05], 0.2, 0.06, { bevel: 0.016 }), SHELL);
  for (const dx of [-0.09, 0.09]) {
    const [sleeve, shaft] = piston([x + dx - 0.03, 1.62, -0.24], [x + dx, 1.22, -0.3], 0.036);
    arm(sleeve, MECH);
    arm(shaft, LIGHT);
  }

  // Housing of the twin cannon
  const fore = pair('foreL');
  fore(cylinder(0.12, 0.12, 0.5, 14, 0.02).rotateZ(HALF_PI), MECH, ELBOW);
  fore(loft([[-0.56, 0.24, 0.2, 0.05], [-0.48, 0.36, 0.3, 0.07], [-0.3, 0.38, 0.32, 0.07], [0.5, 0.38, 0.3, 0.07]]), DARK, [x, y, 0]);
  fore(loft([[-0.3, 0.42, 0.36, 0.09], [-0.24, 0.47, 0.4, 0.1], [0.34, 0.47, 0.4, 0.1], [0.42, 0.42, 0.35, 0.09]]), LIGHT, [x, y, 0]);
  fore(hull([[-0.24, 0.19], [0.34, 0.19], [0.3, 0.245], [-0.2, 0.245]], 0.36, { bevel: 0.016, top: 0.86 }), S.armor, [x, y, 0]);
  fore(block(0.05, 0.014, 0.3, { bevel: 0.004 }), DARK, [x, y + 0.25, 0.04]);
  fore(hull([[-0.2, -0.1], [0.26, -0.1], [0.32, 0.0], [0.26, 0.1], [-0.2, 0.1], [-0.25, 0.0]], 0.03, { bevel: 0.01 }), S.armorDark, [x + 0.24, y, 0]);
  fore(fuse([0, 1, 2].map((i) => [box(0.012, 0.11, 0.024), { at: [0, 0, i * 0.055] as Vec3, rot: [0.4, 0, 0] as Vec3 }])), DARK, [x + 0.257, y, 0.06]);
  fore(loft([[0.42, 0.44, 0.31, 0.09], [0.5, 0.44, 0.31, 0.09]], 0.01), WARNING, [x, y, 0]);
  fore(loft([[0.5, 0.4, 0.27, 0.08], [0.58, 0.36, 0.24, 0.07]], 0.01), SHELL, [x, y, 0]);
  fore(fuse([-1, 1].map((s) => [cylinder(0.07, 0.07, 0.1, 10, 0.012).rotateX(HALF_PI), { at: [s * BARREL_X, 0, 0] as Vec3 }])), MECH, [x, y, -0.58]);
  fore(bolts([[-0.15, 0, 0.3], [0.15, 0, 0.3], [-0.15, 0, -0.2], [0.15, 0, -0.2]], 0.016, 0.014), MECH, [x, y + 0.246, 0]);
  fore(fuse([-1, 1].map((s) => [block(0.03, 0.05, 0.42, { bevel: 0.01 }), { at: [s * 0.13, -0.205, 0.06] as Vec3 }])), MECH, [x, y, 0]);
  fore(fuse([0, 1, 2].map((i) => [box(0.02, 0.03, 0.036), { at: [0, 0, i * 0.055] as Vec3 }])), S.lightGreen, [x - 0.232, y + 0.04, -0.16]);
  // Belt from the shoulder down into the breech
  const links = [[0.1, -0.47], [0.17, -0.52], [0.25, -0.53], [0.33, -0.5], [0.39, -0.44]] as const;
  fore(fuse(links.map(([dy, z], i) => [block(0.13, 0.05, 0.07, { bevel: 0.012 }), { at: [0, dy, z] as Vec3, rot: [1.0 - i * 0.42, 0, 0] as Vec3 }])), S.brass, [x - 0.02, y, 0]);

  const barrel = turned([[0.07, 0.5], [0.086, 0.52], [0.086, 0.72], [0.068, 0.74], [0.068, 0.96], [0.08, 0.965], [0.08, 1.0], [0.068, 1.005], [0.068, 1.22]], 12);
  const band = turned([[0.0865, 0.66], [0.094, 0.665], [0.094, 0.705], [0.0865, 0.71]], 12);
  for (const [name, s] of [['outL', 1], ['inL', -1]] as const) {
    const bore = pair(name);
    bore(barrel, GUN, [x + s * BARREL_X, y, 0]);
    bore(band, S.brass, [x + s * BARREL_X, y, 0]);
    muzzle(bore, 0.19, 1.2, MUZZLE_Z, x + s * BARREL_X, y);
  }
  // Spent case; the animator throws it out behind the arm
  pair('caseL')(turned([[0, -0.1], [0.05, -0.1], [0.05, -0.085], [0.042, -0.075], [0.046, 0.03], [0.034, 0.05], [0.034, 0.1], [0.026, 0.1], [0, 0.0]], 8), S.brass, CASE);
}

function legs(pair: Maker): void {
  // ── Legs: slim thigh, knee guard, boot that widens to the ground ───────────────────────────
  const thigh = pair('thighL', WIDER.thigh);
  thigh(cylinder(0.16, 0.16, 0.2, 16, 0.03).rotateZ(HALF_PI), MECH, [0.36, 0.98, 0]);
  thigh(cylinder(0.09, 0.09, 0.23, 12, 0.016).rotateZ(HALF_PI), DARK, [0.37, 0.98, 0]);
  thigh(beam([0.36, 0.98, 0], [0.42, 0.62, 0.2], 0.2, 0.22, { bevel: 0.035 }), DARK);
  thigh(beam([0.365, 0.93, 0.13], [0.415, 0.72, 0.25], 0.2, 0.09, { bevel: 0.024, taper: [0.84, 0.92] }), SHELL);
  thigh(beam([0.485, 0.9, 0.05], [0.525, 0.7, 0.16], 0.045, 0.17, { bevel: 0.014 }), S.armorDark);
  const [thighSleeve, thighShaft] = piston([0.36, 0.92, -0.15], [0.42, 0.55, -0.02], 0.042);
  thigh(thighSleeve, MECH);
  thigh(thighShaft, LIGHT);

  const shin = pair('shinL', WIDER.shin);
  shin(cylinder(0.115, 0.115, 0.36, 16, 0.02).rotateZ(HALF_PI), DARK, [0.43, 0.62, 0.2]);
  shin(cylinder(0.07, 0.07, 0.39, 10, 0.012).rotateZ(HALF_PI), MECH, [0.43, 0.62, 0.2]);
  shin(beam([0.43, 0.6, 0.18], [0.47, 0.2, -0.02], 0.2, 0.22, { bevel: 0.035 }), DARK);
  // Boot: front greave and two calf fairings round a dark core, over a flared lip
  shin(hull([[0.05, 0.21], [0.24, 0.17], [0.32, 0.27], [0.33, 0.43], [0.27, 0.55], [0.12, 0.57], [0.05, 0.48]], 0.38, { bevel: 0.03, top: 0.76 }), SHELL, [0.465, 0, 0]);
  shin(hull([[0.16, 0.16], [0.31, 0.17], [0.385, 0.28], [0.372, 0.39], [0.31, 0.4], [0.22, 0.3], [0.15, 0.24]], 0.35, { bevel: 0.018, top: 0.8 }), LIGHT, [0.465, 0, 0]);
  shin(block(0.2, 0.022, 0.02, { bevel: 0.005 }), DARK, [0.465, 0.31, 0.374], [0.12, 0, 0]);
  shin(hull([[0.24, 0.46], [0.34, 0.45], [0.4, 0.56], [0.385, 0.74], [0.31, 0.82], [0.25, 0.8], [0.28, 0.62]], 0.24, { bevel: 0.022, top: 0.84 }), S.armor, [0.445, 0, 0]);
  shin(fuse([-0.04, 0.04].map((x) => [box(0.022, 0.09, 0.016), { at: [x, 0, 0] as Vec3 }])), LIGHT, [0.445, 0.63, 0.402], [0.05, 0, 0]);
  shin(block(0.26, 0.05, 0.04, { bevel: 0.012 }), DARK, [0.45, 0.43, 0.32], [0.3, 0, 0]);
  shin(block(0.24, 0.26, 0.3, { bevel: 0.03 }), DARK, [0.465, 0.34, -0.03]);
  for (const s of [1, -1]) {
    shin(hull([[-0.3, 0.2], [-0.08, 0.17], [0.03, 0.21], [0.03, 0.46], [-0.06, 0.55], [-0.2, 0.5], [-0.31, 0.36]], 0.145, { bevel: 0.022, top: 0.8 }), SHELL, [0.465 + 0.118 * s, 0, 0]);
    shin(hull([[-0.34, 0.19], [-0.2, 0.165], [-0.18, 0.24], [-0.33, 0.29]], 0.155, { bevel: 0.012 }), LIGHT, [0.465 + 0.12 * s, 0, 0]);
    shin(hull([[-0.17, -0.1], [0.17, -0.13], [0.21, -0.02], [0.1, 0.1], [-0.08, 0.11], [-0.2, 0.03]], 0.035, { bevel: 0.011 }), s > 0 ? S.armor : S.armorDark, [0.465 + 0.203 * s, 0.35, 0], [0, 0, 0.13 * s]);
    shin(fuse([-0.05, 0, 0.05].map((z) => [box(0.014, 0.08, 0.02), { at: [0, 0, z] as Vec3 }])), DARK, [0.465 + 0.222 * s, 0.35, -0.02], [0, 0, 0.13 * s]);
  }
  const [calfSleeve, calfShaft] = piston([0.455, 0.6, 0.02], [0.465, 0.22, -0.22], 0.036);
  shin(calfSleeve, MECH);
  shin(calfShaft, LIGHT);
  shin(block(0.07, 0.13, 0.03, { bevel: 0.006 }), VENT, [0.465, 0.4, -0.185]);

  // Foot: ankle drum, two long toes, heel spur
  const foot = pair('footL', WIDER.foot);
  foot(cylinder(0.1, 0.1, 0.36, 14, 0.018).rotateZ(HALF_PI), MECH, [0.47, 0.19, -0.02]);
  foot(hull([[-0.24, 0.02], [0.22, 0.02], [0.2, 0.15], [0.06, 0.2], [-0.16, 0.19], [-0.26, 0.12]], 0.36, { bevel: 0.022, top: 0.84 }), DARK, [0.47, 0, 0]);
  foot(cylinder(0.055, 0.055, 0.4, 12, 0.01).rotateZ(HALF_PI), MECH, [0.47, 0.15, 0.13]);
  for (const s of [1, -1]) {
    const splay: Vec3 = [0, 0.07 * s, 0];
    const x = 0.47 + 0.112 * s;
    foot(hull([[0.03, 0.012], [0.52, 0.012], [0.52, 0.07], [0.3, 0.15], [0.05, 0.16]], 0.15, { bevel: 0.014 }), DARK, [x, 0, 0], splay);
    foot(hull([[0.1, 0.03], [0.33, 0.012], [0.35, 0.05], [0.33, 0.18], [0.24, 0.225], [0.11, 0.22]], 0.19, { bevel: 0.02, top: 0.78, front: 0.95 }), SHELL, [x, 0, 0], splay);
    foot(hull([[0.37, 0.0], [0.58, 0.0], [0.61, 0.045], [0.56, 0.115], [0.44, 0.165], [0.37, 0.17]], 0.195, { bevel: 0.016, top: 0.74, front: 0.86 }), TOECAP, [x, 0, 0], splay);
    foot(block(0.07, 0.014, 0.1, { bevel: 0.004 }), DARK, [x + 0.012 * s, 0.158, 0.475], [0.42, 0.07 * s, 0]);
    foot(block(0.05, 0.1, 0.3, { bevel: 0.014 }), TOECAP, [0.47 + 0.2 * s, 0.1, -0.06], [0, 0, 0.12 * s]);
  }
  foot(hull([[-0.4, 0.0], [-0.2, 0.0], [-0.18, 0.15], [-0.28, 0.17], [-0.42, 0.06]], 0.2, { bevel: 0.016, top: 0.8 }), SHELL, [0.47, 0, 0]);
  foot(hull([[-0.45, 0.0], [-0.34, 0.0], [-0.34, 0.12], [-0.44, 0.06]], 0.21, { bevel: 0.01, top: 0.85 }), TOECAP, [0.47, 0, 0]);
}

// ── Motion ─────────────────────────────────────────────────────────────────────────────────────

/** Two steps cover exactly the ground after which the renderer stamps a cloud of dust for either boot (EntityRenderer, HEAVY). */
const GAIT: Gait = { length: 2.375, stance: 0.57, front: 0.54, strike: 0.2, push: 0.5, lift: 0.1 };
const legL = new Leg('L', PELVIS, HIP, KNEE, ANKLE, 0.43, 0.6);
const legR = new Leg('R', PELVIS, mirrored(HIP), mirrored(KNEE), mirrored(ANKLE), 0.43, 0.6);
/** Ground the renderer counts for each radian of a turn on the spot. */
const stance: Stance = { walk: 0, pivot: 0, edge: 0.75 };

const wave = (v: number): number => Math.cos(v * TAU);
const fraction = (v: number): number => v - Math.floor(v);
/** 0..1..0 after each footfall: the drop is quick, getting up again takes its time. */
const thud = (q: number): number => { const t = fraction(q); return t < 0.16 ? smooth(t / 0.16) : 1 - smooth((t - 0.16) / 0.7); };
const during = (f: number, from: number, to: number, ease: number): number => smooth((f - from) / ease) * smooth((to - f) / ease);

/** Rises over `up` seconds, eases back to 0 over `down`. */
function pulse(t: number, up: number, down: number): number {
  if (t <= 0 || t >= up + down) return 0;
  return t < up ? smooth(t / up) : (1 - (t - up) / down) ** 2;
}

/** A spent case leaves the breech, drops behind the boot and rolls out. */
function eject(part: PartPose, side: number, t: number): void {
  if (t <= 0 || t > 0.68) {
    part.sx = part.sy = part.sz = 0.0001;
    return;
  }
  const down = Math.min(t, 0.56);
  part.x = side * (0.15 + 0.5 * down + 0.2 * (t - down));
  part.y = 0.75 + 1.15 * down - 5.9 * down * down * 0.98 + (t > down ? Math.sin(((t - down) / 0.12) * Math.PI) * 0.03 : 0);
  part.z = 0.05 - 0.55 * down;
  part.rx = -down * 13;
  part.ry = side * (0.4 + t * 3);
  part.sx = part.sy = part.sz = 1 - smooth((t - 0.6) / 0.08);
}

/** Lead and gap of the four barrels: left, right, left, right. */
const VOLLEY = [0, 0.055, 0.12, 0.175] as const;

function animate(p: Poses, s: AnimState): void {
  anchors(p);
  if (s.death > 0) { die(p, s); return; }
  const walk = smooth(s.move * 2.4);
  const still = 1 - walk;
  const calm = (1 - s.move) * (1 - s.combat);
  const t = s.time + s.seed * 40;
  const breath = Math.sin(t * 1.1) * still;
  // Three ways to stand, each to either side
  const kind = Math.floor(s.seed * 2.999);
  const hand = fraction(s.seed * 23) < 0.5 ? 1 : -1;

  // --- Walk. 0 = left heel lands, 0.5 = right heel lands. The jolt climbs through the frame: hips, chest, shoulders, guns
  const cycle = s.stride / GAIT.length;
  const beat = cycle * 2;
  const drop = thud(beat - 0.02) * walk;
  const dropChest = thud(beat - 0.1) * walk;
  const dropArm = thud(beat - 0.2) * walk;
  const dropGun = thud(beat - 0.29) * walk;
  const over = wave(cycle - 0.2) * walk;
  const overLate = wave(cycle - 0.28) * walk;
  const reach = wave(cycle) * walk;
  const reachLate = wave(cycle - 0.07) * walk;
  const pivot = still * Math.max(-1, Math.min(1, s.turn / 1.5));

  // --- Fire: four barrels in turn at the ground; at flyers the guns beside the neck, or the missiles
  const since = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const air = smooth(s.aloft) * s.combat;
  const low = 1 - air;
  const flakUp = air * (1 - s.alt);
  const wind = coil(s, 0.14);
  const outL = pulse(since - VOLLEY[0], 0.02, 0.4);
  const outR = pulse(since - VOLLEY[1], 0.02, 0.4);
  const inL = pulse(since - VOLLEY[2], 0.02, 0.38);
  const inR = pulse(since - VOLLEY[3], 0.02, 0.38);
  const push = pulse(since, 0.07, 0.5) + pulse(since - 0.12, 0.07, 0.44) * 0.55;
  const left = outL * 0.65 + inL * 0.45;
  const right = outR * 0.65 + inR * 0.45;

  // --- At ease: one thing at a time, with pauses: looks about, tries an arm, or lifts the guns beside its neck
  const slot = t / 8;
  const n = Math.floor(slot);
  const f = slot - n;
  const pick = Math.abs(Math.sin(n * 12.9898 + s.seed * 78.233) * 43758.5453) % 1;
  const scan = pick < 0.4 ? (during(f, 0.08, 0.34, 0.07) - during(f, 0.36, 0.66, 0.08)) * calm : 0;
  const test = pick >= 0.4 && pick < 0.75 ? during(f, 0.12, 0.6, 0.08) * calm : 0;
  const lift = pick >= 0.75 ? during(f, 0.12, 0.62, 0.09) * calm : 0;
  const tried = fraction(pick * 37) < 0.5 ? 1 : -1;

  const { hips, torso, bridge: head } = p;
  const stand = s.combat * still;
  const ease = still * (1 - s.combat);
  const slouch = kind === 1 ? hand * ease : 0;
  hips.x = 0.05 * over + 0.03 * slouch;
  hips.y = -0.05 * walk - 0.1 * drop - 0.012 * still + breath * 0.004 - 0.07 * stand - 0.02 * wind - 0.035 * push - 0.05 * Math.abs(pivot) * thud(beat - 0.02);
  hips.z = 0.03 * wind - 0.08 * push;
  hips.ry = -0.09 * reach;
  hips.rz = 0.035 * over + 0.02 * slouch;
  const forward = kind === 2 ? hand * 0.5 : hand;
  const apart = forward * (0.17 * stand + 0.07 * ease);
  // On the march it straddles, guns held high, so that the boots are seen from every side
  const wide = 0.05 * stand + 0.015 * ease + 0.08 * walk;
  stance.walk = walk;
  stance.pivot = pivot;
  tread(p, legL, GAIT, cycle, stance, apart, wide, (wide - 0.08 * walk) * 2);
  tread(p, legR, GAIT, cycle + 0.5, stance, -apart, wide, (wide - 0.08 * walk) * -2);

  // --- The chest rides its own ring: it swings to the target and into a turn before the legs do
  const aim = Math.max(-1.3, Math.min(1.3, s.aim)) * s.combat;
  torso.ry = aim - hips.ry + 0.1 * reachLate + 0.1 * scan + s.turn * 0.06 + low * (left - right) * 0.1 + (kind === 2 ? 0.1 * hand : 0) * ease;
  torso.rx = 0.03 + 0.07 * walk + 0.08 * dropChest + breath * 0.008 + 0.05 * stand + 0.05 * wind - push * (0.13 * low + 0.09 * air) - 0.08 * air;
  torso.rz = -hips.rz - 0.04 * overLate - s.turn * 0.018;
  torso.y = -0.03 * dropChest;

  const glance = Math.sin(s.time * 0.45 + s.seed * 20);
  head.ry = 0.42 * scan + glance * Math.abs(glance) * 0.2 * calm + s.turn * 0.08 - 0.08 * reachLate + 0.25 * tried * test;
  head.rx = 0.04 * dropChest - 0.05 * walk - 0.22 * air + 0.05 * push - breath * 0.01;

  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1;
    const kick = (k === 0 ? left : right) * low;
    const tests = tried === side ? test : 0;
    const swing = side * reachLate;
    const arm = k === 0 ? p.armL : p.armR;
    const fore = k === 0 ? p.foreL : p.foreR;
    const pad = k === 0 ? p.padL : p.padR;
    const lid = k === 0 ? p.lidL : p.lidR;
    const flak = k === 0 ? p.flakL : p.flakR;
    arm.rx = 0.09 * swing + breath * 0.01 - 0.12 * tests - 0.04 * wind * low - 0.05 * kick + 0.05 * dropArm;
    arm.y = 0.1 * walk - 0.045 * dropArm;
    arm.z = 0.03 * wind * low - 0.1 * kick;
    arm.rz = side * (0.03 * dropArm + 0.03 * stand + 0.02 * ease);
    // Level in a fight, a little lower at ease; the barrels nod after each step
    const hang = kind === 0 ? 0.13 : kind === 1 ? (side === hand ? 0.17 : 0.1) : 0.1;
    fore.rx = -torso.rx * 0.85 - arm.rx + ease * (hang + breath * 0.012) + walk * (0.06 - 0.05 * swing) + 0.08 * dropGun - 0.3 * tests - 0.09 * kick + 0.1 * air;
    fore.ry = side * (-0.05 * stand + 0.02 * ease - 0.12 * tests + 0.05 * air);
    (k === 0 ? p.outL : p.outR).z = -0.2 * (k === 0 ? outL : outR) * low;
    (k === 0 ? p.inL : p.inR).z = -0.2 * (k === 0 ? inL : inR) * low - 0.12 * tests * during(f, 0.3, 0.44, 0.04);

    // Shoulder armour hangs loose on the frame and gets there last. Explosive Payload: the lids slide back over the engine
    const launch = push * air * s.alt;
    pad.rz = side * (-0.07 * dropArm + breath * 0.008 + 0.05 * kick);
    pad.y = -0.03 * dropArm + 0.02 * kick;
    pad.z = -0.03 * kick;
    pad.rx = -0.16 * air * s.alt + 0.07 * launch;
    const open = smooth(s.alt * 1.15);
    lid.z = -0.62 * open;
    lid.y = 0.03 * Math.sin(open * Math.PI) - 0.02 * open;
    lid.rx = -0.05 * open;

    // Guns beside the neck: flat at rest, up at flyers, folded away under the open lids
    const mine = k === 0 ? pulse(since, 0.02, 0.4) + 0.6 * pulse(since - 0.12, 0.02, 0.36) : pulse(since - 0.06, 0.02, 0.4) + 0.6 * pulse(since - 0.18, 0.02, 0.36);
    const tilt = -0.78 * flakUp - 0.3 * lift * (side === tried ? 1 : during(f, 0.24, 0.62, 0.09));
    const back = 0.16 * mine * flakUp;
    flak.rx = tilt + 0.03 * dropArm - 0.06 * mine * flakUp;
    flak.y = 0.1 * flakUp - 0.05 * s.alt - Math.sin(-tilt) * back;
    flak.z = 0.12 * flakUp - 0.12 * s.alt - Math.cos(tilt) * back;
  }
  eject(p.caseL, 1, s.combat > 0 ? (since - 0.09) * (low > 0.5 ? 1 : 0) : 0);
  eject(p.caseR, -1, s.combat > 0 ? (since - 0.15) * (low > 0.5 ? 1 : 0) : 0);
}

/** Keeps the points the shots at flyers leave from at the mouths of their weapons. */
function anchors(p: Poses): void {
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1;
    const tube = k === 0 ? p.tubeL : p.tubeR;
    const rack = k === 0 ? p.rackL : p.rackR;
    tube.x = side * (FLAK_END[0] - FLAK_PORT[0]); tube.y = FLAK_END[1] - FLAK_PORT[1]; tube.z = FLAK_END[2] - FLAK_PORT[2];
    tube.sx = tube.sy = tube.sz = 0.0001;
    rack.x = side * (CELLS[0] - MISSILE_PORT[0]); rack.y = CELLS[1] - MISSILE_PORT[1]; rack.z = CELLS[2] - MISSILE_PORT[2];
  }
}

/** The knees give way at once, the waist breaks, and the hull drops flat between its own guns; the head goes down last. */
function die(p: Poses, s: AnimState): void {
  const { death } = s;
  const { hips, torso, bridge: head } = p;
  const side = fraction(s.seed * 23) < 0.5 ? 1 : -1;
  const buckle = 1 - (1 - clamp01(death / 0.12)) ** 2;
  // Hangs on its broken knees for a moment, then goes over on its face like a tower
  const f = clamp01((death - 0.06) / 0.36);
  const fall = f * f * (0.6 + 0.4 * f);
  const bounce = Math.sin(clamp01((death - 0.42) / 0.18) * Math.PI);
  const settle = smooth((death - 0.4) / 0.2);
  hips.x = side * 0.08 * fall;
  hips.y = -0.24 * buckle * (1 - fall) - 0.62 * fall + 0.05 * bounce;
  hips.z = -0.05 * buckle - 0.3 * fall;
  hips.rx = -0.08 * buckle * (1 - f) + 1.42 * fall - 0.05 * bounce;
  hips.rz = side * (0.07 * buckle * (1 - fall) + 0.02 * fall);
  hips.ry = side * 0.16 * fall;
  legL.place(p, hips, ANKLE[0] + 0.08 * buckle, ANKLE[2] + 0.1 * buckle, 0, 0.12 * buckle, 0.2 * buckle);
  legR.place(p, hips, -ANKLE[0] - 0.08 * buckle, ANKLE[2] - 0.14 * buckle, 0, -0.12 * buckle, 0.3 * buckle);
  torso.y = -0.05 * buckle;
  torso.z = 0;
  torso.rx = -0.06 * buckle * (1 - f) + 0.1 * fall;
  torso.ry = side * (0.1 * buckle * (1 - fall) - 0.1 * fall);
  torso.rz = side * 0.05 * fall;
  // The armour caves in under its own weight
  hips.sz = 1 - 0.26 * settle;
  head.rx = -0.12 * buckle * (1 - f) - 0.25 * fall;
  head.rz = side * 0.2 * settle;
  // As it goes over, the legs come off the ground and trail behind it, one of them bent
  const loose = smooth((f - 0.25) / 0.6);
  for (let k = 0; k < 2; k++) {
    const own = k === 0 ? 1 : -1;
    const under = own === side ? 1 : 0;
    limp(p[k === 0 ? 'thighL' : 'thighR'], 0.12 - 0.3 * under, own * 0.12, loose);
    limp(p[k === 0 ? 'shinL' : 'shinR'], 0.1 + 0.5 * under, 0, loose);
    limp(p[k === 0 ? 'footL' : 'footR'], 0.85, 0, loose);
    const arm = k === 0 ? p.armL : p.armR;
    const fore = k === 0 ? p.foreL : p.foreR;
    const pad = k === 0 ? p.padL : p.padR;
    const lid = k === 0 ? p.lidL : p.lidR;
    const flak = k === 0 ? p.flakL : p.flakR;
    arm.rx = 0.2 * buckle * (1 - f) - (under ? 0.9 : 1.5) * fall;
    arm.rz = own * (0.06 * buckle + 0.22 * fall);
    arm.y = 0;
    fore.rx = 0.24 * buckle * (1 - f) + 0.1 * fall;
    fore.ry = own * (0.12 + 0.3 * under) * fall;
    pad.rz = own * (0.05 * bounce - 0.3 * settle * under);
    pad.y = -0.08 * fall;
    lid.z = -0.62 * s.alt - 0.1 * settle * under;
    flak.y = -0.12 * fall;
    flak.rx = -0.1 * buckle * (1 - fall) + (under ? 0.35 : -0.12) * fall + 0.05 * bounce;
    const cartridge = k === 0 ? p.caseL : p.caseR;
    cartridge.sx = cartridge.sy = cartridge.sz = 0.0001;
  }
}

/** Lets a joint go from wherever it was into a slack position. */
function limp(joint: PartPose, rx: number, rz: number, loose: number): void {
  joint.rx = lerp(joint.rx, rx, loose);
  joint.ry = lerp(joint.ry, 0, loose);
  joint.rz = lerp(joint.rz, rz, loose);
}
