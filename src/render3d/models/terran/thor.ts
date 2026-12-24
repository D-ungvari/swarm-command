import { BufferAttribute, BufferGeometry } from 'three';
import {
  block, clamp01, coil, cylinder, footAhead, footLift, horn, lerp, ModelBuilder, S, smooth, stepLeg, tint,
  type AnimState, type Model, type Placement, type PartPose, type Poses, type Surface, type Vec3,
} from '../../kit';
import { Detail, Pattern } from '../../kit/surfaces';
import { skeleton, stubShape } from '../../kit/skeleton';
import { beam, box, DARK, fuse, HALF_PI, hull, MECH, piston, rod, turned } from './parts';

/** Worn grey shell that covers most of the frame. */
const SHELL = tint(S.hull, 0x6d747c, { metal: 0.4, rough: 0.52 });
/** Lighter plate for edges, collars and toe caps. */
const LIGHT = tint(S.hull, 0xa2a9b0, { metal: 0.38, rough: 0.5 });
const WARNING = tint(S.hazard, S.hazard.color, { pattern: Pattern.Hazard });
const VENT = tint(S.gunmetal, 0x30353b, { pattern: Pattern.Grille });
/** Heat-stained gun metal. */
const GUN = tint(S.gunmetal, 0x4a4440, { metal: 0.78, rough: 0.4 });
/** Cab glass: dark overhead, lit from the instruments below. */
const CANOPY = tint(S.glass, 0x3a2710, { metal: 0.3, rough: 0.06, pattern: Pattern.Plain });
const CANOPY_LIT = tint(S.visor, 0xd9801c, { glow: 0.5, rough: 0.08, pattern: Pattern.Plain });
const COIL = tint(S.bile, 0xff7a1c, { glow: 1.5 });
const HOT = tint(S.bile, 0xff5a14, { glow: 0.9 });
const BORE = tint(S.frame, 0x050506, { metal: 0, rough: 1, detail: Detail.None });
const TIP = tint(S.hull, 0xc23a26, { metal: 0.1, rough: 0.5 });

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

/**
 * Walking fortress. Known by its hunched carapace over an amber canopy, launcher tusks beside the cab, broad
 * shoulder yoke, an over-and-under cannon for each forearm, four siege guns raised on its back, and legs that
 * grow heavier toward the split-toed boots.
 */
export function thor(): Model {
  const b = new ModelBuilder();
  const ELBOW: Vec3 = [1.0, 1.2, -0.1];
  const GIMBAL: Vec3 = [0.52, 1.74, -0.44];
  b.part('hips', [0, 1.0, 0])
    .part('torso', [0, 1.14, 0], 'hips')
    .part('cockpit', [0, 1.5, 0.3], 'torso')
    .part('lamp', [0, 1.88, 0.43], 'cockpit')
    .part('hood', [0, 1.83, -0.52], 'torso');
  for (const [side, n] of [[1, 'L'], [-1, 'R']] as const) {
    b.part(`arm${n}`, [0.8 * side, 1.62, -0.04], 'torso')
      .part(`fore${n}`, [ELBOW[0] * side, ELBOW[1], ELBOW[2]], `arm${n}`)
      .part(`top${n}`, [ELBOW[0] * side, ELBOW[1], ELBOW[2]], `fore${n}`)
      .part(`low${n}`, [ELBOW[0] * side, ELBOW[1], ELBOW[2]], `fore${n}`)
      .part(`rack${n}`, [0.45 * side, 1.7, 0.3], 'torso')
      .part(`lid${n}`, [0.45 * side, 1.66, 0.6], `rack${n}`)
      .part(`back${n}`, [GIMBAL[0] * side, GIMBAL[1], GIMBAL[2]], 'torso')
      .part(`tube${n}`, [GIMBAL[0] * side, GIMBAL[1], GIMBAL[2]], `back${n}`)
      .part(`thigh${n}`, [0.32 * side, 0.98, 0], 'hips')
      .part(`shin${n}`, [0.42 * side, 0.62, 0.2], `thigh${n}`)
      .part(`foot${n}`, [0.47 * side, 0.2, -0.02], `shin${n}`)
      .part(`case${n}`, [CASE[0] * side, CASE[1], CASE[2]]);
  }
  /** Shapes on the centre line. */
  const mid = (part: string): Put => (g, surface, at, rot) => { b.add(part, g, surface, { at, rot }); };
  /** Shapes for the left side, copied to the right; `frame` seats a whole assembly that was laid out straight. */
  const pair = (part: string, frame?: Placement): Put => {
    const stem = /L$/.test(part) ? `${part.slice(0, -1)}R` : true;
    return (g, surface, at, rot) => {
      if (frame) b.add(part, fuse([[g, { at, rot }]]), surface, frame, stem);
      else b.add(part, g, surface, { at, rot }, stem);
    };
  };

  // ── Pelvis ──────────────────────────────────────────────────────────────────────────────────
  const hips = mid('hips');
  const hipPair = pair('hips');
  hips(cylinder(0.13, 0.13, 0.5, 16, 0.02).rotateZ(HALF_PI), DARK, [0, 0.98, 0]);
  hips(loft([[-0.2, 0.26, 0.2, 0.05, 0.98], [-0.1, 0.36, 0.26, 0.06, 0.98], [0.1, 0.36, 0.26, 0.06, 0.98], [0.2, 0.26, 0.2, 0.05, 0.97]]), SHELL);
  hips(hull([[0.16, 0.78], [0.23, 0.77], [0.31, 1.0], [0.27, 1.1], [0.17, 1.1]], 0.2, { bevel: 0.016, top: 1.35 }), S.armor);
  hips(hull([[0.21, 0.79], [0.245, 0.79], [0.3, 0.93], [0.27, 0.94]], 0.09, { bevel: 0.008, top: 1.2 }), LIGHT, [0, 0, 0.012]);
  hips(hull([[-0.27, 0.86], [-0.18, 0.8], [-0.16, 1.08], [-0.26, 1.1]], 0.24, { bevel: 0.016 }), S.armorDark);
  hipPair(hull([[-0.12, 0.84], [0.12, 0.84], [0.16, 1.08], [-0.16, 1.08]], 0.05, { bevel: 0.012 }), SHELL, [0.2, 0, 0]);
  hips(cylinder(0.24, 0.27, 0.09, 20, 0.016), MECH, [0, 1.135, 0]);
  hips(cylinder(0.2, 0.2, 0.12, 16, 0.01), DARK, [0, 1.19, 0]);

  // ── Torso frame and keel ────────────────────────────────────────────────────────────────────
  const torso = mid('torso');
  const flank = pair('torso');
  torso(loft([[-0.6, 0.5, 0.42, 0.08, 1.52], [-0.3, 0.8, 0.6, 0.1, 1.55], [0.1, 0.78, 0.6, 0.1, 1.53], [0.34, 0.46, 0.46, 0.08, 1.5]]), DARK);
  torso(hull([[-0.3, 1.24], [0.26, 1.18], [0.4, 1.3], [0.36, 1.5], [-0.42, 1.5]], 0.42, { bevel: 0.03, top: 1.5 }), SHELL);
  torso(hull([[-0.1, 1.18], [0.24, 1.13], [0.46, 1.25], [0.44, 1.31], [-0.1, 1.26]], 0.2, { bevel: 0.014, front: 0.8 }), S.armorDark);
  flank(fuse([0, 1, 2, 3].map((i) => [box(0.03, 0.03, 0.26), { at: [0.335 + i * 0.028, 1.3 + i * 0.055, -0.04] as Vec3 }])), DARK, [0.005, 0, 0]);
  flank(horn([[0.16, 1.2, -0.12], [0.3, 1.08, -0.16], [0.26, 0.98, -0.12]], 0.026, 0.026, 7), S.rubber);
  flank(horn([[0.28, 1.34, 0.22], [0.36, 1.24, 0.24], [0.26, 1.17, 0.16]], 0.02, 0.02, 7), S.rubber);

  // ── Carapace: team spine, two sloped shells, collar that sweeps round the cab ───────────────
  torso(hull([[0.4, 1.74], [0.45, 1.82], [0.32, 1.93], [0.02, 2.05], [-0.3, 2.06], [-0.56, 1.93], [-0.6, 1.74]], 0.3, { bevel: 0.026, top: 0.8 }), SHELL);
  torso(hull([[0.3, 1.9], [0.37, 1.93], [0.33, 1.985], [0.05, 2.1], [-0.24, 2.115], [-0.26, 2.0], [0.0, 2.0]], 0.17, { bevel: 0.014, front: 0.86 }), S.armor);
  torso(hull([[-0.27, 2.02], [-0.27, 2.085], [-0.42, 2.06], [-0.6, 1.95], [-0.6, 1.88]], 0.14, { bevel: 0.012 }), S.armorDark);
  torso(block(0.05, 0.014, 0.2, { bevel: 0.004 }), LIGHT, [0, 2.095, 0.09], [0.36, 0, 0]);
  torso(block(0.1, 0.03, 0.16, { bevel: 0.006 }), VENT, [0, 2.068, -0.4], [-0.32, 0, 0]);
  const shellSlope: Vec3 = [0.04, 0.06, -0.42];
  flank(hull([[0.36, -0.12], [0.4, 0.0], [0.24, 0.13], [-0.2, 0.17], [-0.42, 0.1], [-0.48, -0.12]], 0.3, { bevel: 0.03, top: 0.82 }), SHELL, [0.3, 1.83, 0], shellSlope);
  flank(hull([[0.24, 0.11], [0.27, 0.15], [0.12, 0.195], [-0.06, 0.205], [-0.08, 0.15]], 0.19, { bevel: 0.012, top: 0.85 }), tint(SHELL, 0x868d95, { pattern: Pattern.Bolted }), [0.3, 1.83, 0], shellSlope);
  flank(fuse([0, 1, 2, 3].map((i) => [box(0.17, 0.02, 0.022), { at: [0, 0.178 - i * 0.012, -0.13 - i * 0.055] as Vec3, rot: [-0.2, 0, 0] as Vec3 }])), DARK, [0.3, 1.83, 0], shellSlope);
  pair('torso', { at: [0.3, 1.83, 0], rot: shellSlope })(block(0.16, 0.02, 0.1, { bevel: 0.006 }), VENT, [0, 0.069, 0.322], [0.68, 0, 0]);
  // Collar: front lip, corner and side rail, with a lit slot behind it
  flank(hull([[-0.06, -0.06], [0.06, -0.075], [0.1, -0.03], [0.07, 0.045], [-0.06, 0.06]], 0.36, { bevel: 0.016 }), S.armor, [0.28, 1.73, 0.42], [0.1, 0.42, -0.1]);
  flank(hull([[-0.3, -0.06], [0.2, -0.07], [0.24, 0.0], [0.16, 0.06], [-0.26, 0.05]], 0.09, { bevel: 0.016 }), S.armor, [0.5, 1.72, 0.14], [0, -0.06, -0.15]);
  flank(block(0.16, 0.025, 0.03, { bevel: 0.006 }), DARK, [0.27, 1.79, 0.39], [0.1, 0.42, -0.1]);
  flank(fuse([-0.05, 0, 0.05].map((x) => [box(0.034, 0.02, 0.016), { at: [x, 0, 0] as Vec3 }])), S.lightGreen, [0.275, 1.795, 0.4], [0.1, 0.42, -0.1]);

  // ── Cab: beak with an amber canopy between team cheeks ─────────────────────────────────────
  const cab = mid('cockpit');
  const cabPair = pair('cockpit');
  cab(hull([[0.26, 1.34], [0.52, 1.23], [0.72, 1.25], [0.8, 1.33], [0.79, 1.42], [0.54, 1.68], [0.36, 1.78], [0.26, 1.76]], 0.3, { bevel: 0.024, front: 0.74 }), SHELL);
  cab(hull([[0.4, 1.7], [0.6, 1.5], [0.725, 1.585], [0.56, 1.73], [0.42, 1.77]], 0.186, { bevel: 0.012, top: 0.84, front: 0.92 }), CANOPY);
  cab(hull([[0.6, 1.5], [0.74, 1.38], [0.79, 1.4], [0.8, 1.47], [0.728, 1.582]], 0.17, { bevel: 0.012, top: 0.92, front: 0.92 }), CANOPY_LIT);
  cab(block(0.19, 0.028, 0.026, { bevel: 0.007 }), DARK, [0, 1.588, 0.732], [0.72, 0, 0]);
  cab(block(0.014, 0.018, 0.21, { bevel: 0.004 }), DARK, [0, 1.518, 0.79], [1.0, 0, 0]);
  cabPair(beam([0.024, 1.72, 0.585], [0.05, 1.6, 0.725], 0.013, 0.016, { bevel: 0.004 }), DARK);
  cabPair(hull([[0.4, 1.6], [0.74, 1.3], [0.83, 1.33], [0.83, 1.44], [0.74, 1.59], [0.58, 1.72], [0.44, 1.77]], 0.05, { bevel: 0.012 }), S.armor, [0.112, 0, 0]);
  cabPair(hull([[0.3, 1.42], [0.6, 1.3], [0.71, 1.34], [0.68, 1.42], [0.44, 1.62], [0.3, 1.66]], 0.05, { bevel: 0.012 }), LIGHT, [0.15, 0, 0]);
  cabPair(fuse([0, 1, 2].map((i) => [box(0.012, 0.075, 0.018), { at: [0, -i * 0.018, i * 0.045] as Vec3, rot: [-0.5, 0, 0] as Vec3 }])), DARK, [0.177, 1.5, 0.45]);
  cab(hull([[0.28, 1.76], [0.5, 1.72], [0.58, 1.755], [0.57, 1.79], [0.42, 1.85], [0.28, 1.86]], 0.26, { bevel: 0.014, top: 0.8, front: 0.85 }), LIGHT);
  // Searchlight on the brow
  const lamp = mid('lamp');
  lamp(cylinder(0.03, 0.036, 0.05, 10, 0.006), DARK, [0, 1.858, 0.43]);
  lamp(turned([[0, -0.05], [0.034, -0.045], [0.05, 0.0], [0.05, 0.035], [0.043, 0.035], [0.036, 0.018], [0, 0.018]], 12), MECH, [0, 1.905, 0.43]);
  lamp(cylinder(0.037, 0.037, 0.008, 12, 0).rotateX(HALF_PI), S.lightWarm, [0, 1.905, 0.452]);
  cab(hull([[0.7, 1.23], [0.84, 1.26], [0.89, 1.33], [0.86, 1.4], [0.74, 1.4]], 0.14, { bevel: 0.014, front: 0.75 }), LIGHT);
  cab(block(0.08, 0.07, 0.02, { bevel: 0.005 }), VENT, [0, 1.335, 0.886], [-0.3, 0, 0]);
  cab(hull([[0.4, 1.23], [0.7, 1.19], [0.76, 1.24], [0.4, 1.3]], 0.15, { bevel: 0.012, front: 0.7 }), DARK);
  cabPair(rod([0.06, 1.215, 0.6], [0.06, 1.2, 0.84], 0.017, 7), GUN);
  cabPair(block(0.04, 0.026, 0.02, { bevel: 0.006 }), S.lightWarm, [0.105, 1.3, 0.8], [0, 0.5, 0]);

  // ── Launcher tusks on either side of the cab ───────────────────────────────────────────────
  const rack = pair('rackL');
  rack(cylinder(0.075, 0.075, 0.26, 12, 0.012).rotateZ(HALF_PI), MECH, [0.4, 1.7, 0.32]);
  rack(hull([[0.24, 1.42], [0.3, 1.14], [0.44, 1.04], [0.55, 1.14], [0.6, 1.36], [0.58, 1.62], [0.5, 1.75], [0.34, 1.78], [0.25, 1.68]], 0.19, { bevel: 0.026, top: 1.08 }), tint(DARK, 0x4a5057), [0.45, 0, 0]);
  rack(hull([[0.3, 1.5], [0.36, 1.26], [0.46, 1.2], [0.46, 1.56], [0.4, 1.68], [0.32, 1.66]], 0.225, { bevel: 0.014 }), SHELL, [0.45, 0, 0]);
  rack(hull([[0.42, 1.03], [0.56, 1.11], [0.61, 1.28], [0.57, 1.29], [0.5, 1.16]], 0.12, { bevel: 0.012 }), LIGHT, [0.45, 0, 0.006]);
  rack(block(0.15, 0.26, 0.03, { bevel: 0.006 }), S.frame, [0.45, 1.48, 0.592], [-0.02, 0, 0]);
  const cells: Vec3[] = [[-0.036, -0.075, 0], [0.036, -0.075, 0], [-0.036, 0, 0], [0.036, 0, 0], [-0.036, 0.075, 0], [0.036, 0.075, 0]];
  const cell = turned([[0.034, 0], [0.034, 0.014], [0.025, 0.014]], 8);
  const warhead = turned([[0.022, 0.008], [0.018, 0.02], [0, 0.034]], 7);
  rack(fuse(cells.map((at) => [cell, { at }] as const)), MECH, [0.45, 1.48, 0.603], [-0.02, 0, 0]);
  rack(fuse(cells.map((at) => [warhead, { at }] as const)), TIP, [0.45, 1.48, 0.603], [-0.02, 0, 0]);
  const lid = pair('lidL');
  lid(hull([[0.6, 1.33], [0.645, 1.34], [0.65, 1.6], [0.6, 1.68], [0.56, 1.7], [0.57, 1.64]], 0.18, { bevel: 0.01 }), SHELL, [0.45, 0, 0.008]);
  lid(hull([[0.638, 1.54], [0.668, 1.55], [0.64, 1.625], [0.612, 1.655]], 0.13, { bevel: 0.006 }), S.armor, [0.45, 0, 0.004]);
  lid(fuse([0, 1, 2].map((i) => [box(0.12, 0.018, 0.016), { at: [0, i * 0.05, i * 0.002] as Vec3 }])), DARK, [0.45, 1.39, 0.655]);
  lid(cylinder(0.018, 0.018, 0.2, 8, 0.003).rotateZ(HALF_PI), MECH, [0.45, 1.675, 0.6]);

  // ── Shoulder yoke ──────────────────────────────────────────────────────────────────────────
  flank(cylinder(0.13, 0.13, 0.42, 16, 0.02).rotateZ(HALF_PI), DARK, [0.64, 1.6, -0.04]);
  flank(cylinder(0.155, 0.155, 0.05, 16, 0.012).rotateZ(HALF_PI), MECH, [0.8, 1.6, -0.04]);
  flank(loft([[-0.27, 0.26, 0.2, 0.04, 1.66], [-0.2, 0.3, 0.3, 0.06, 1.64], [0.13, 0.3, 0.3, 0.06, 1.64], [0.2, 0.26, 0.18, 0.04, 1.65]]), SHELL, [0.63, 0, -0.02]);
  flank(block(0.2, 0.03, 0.2, { bevel: 0.01, taper: [0.88, 0.88] }), tint(SHELL, 0x868d95, { pattern: Pattern.Bolted }), [0.635, 1.8, -0.06]);
  flank(horn([[0.4, 1.8, -0.34], [0.6, 1.86, -0.34], [0.78, 1.74, -0.24]], 0.03, 0.026, 7), S.rubber);

  // ── Shoulder pod: vented hood, team cap and flange ─────────────────────────────────────────
  const arm = pair('armL');
  arm(cylinder(0.17, 0.17, 0.12, 16, 0.02).rotateZ(HALF_PI), DARK, [0.87, 1.6, -0.04]);
  arm(loft([[-0.42, 0.24, 0.24, 0.05, 1.66], [-0.3, 0.32, 0.42, 0.08, 1.66], [0.2, 0.34, 0.44, 0.09, 1.67], [0.34, 0.26, 0.3, 0.07, 1.67], [0.34, 0.2, 0.22, 0.04, 1.67], [0.31, 0.2, 0.22, 0.04, 1.67]], 0.002), SHELL, [1.03, 0, 0]);
  arm(loft([[0.2, 0.36, 0.46, 0.09, 1.67], [0.235, 0.36, 0.46, 0.09, 1.67], [0.255, 0.33, 0.42, 0.09, 1.67]], 0.008), LIGHT, [1.03, 0, 0]);
  arm(fuse([0, 1, 2, 3].map((i) => [box(0.18, 0.014, 0.04), { at: [0, i * 0.05, 0] as Vec3, rot: [0.5, 0, 0] as Vec3 }])), DARK, [1.03, 1.595, 0.33]);
  arm(hull([[-0.3, 0], [0.16, 0], [0.13, 0.05], [-0.26, 0.05]], 0.3, { bevel: 0.014, top: 0.84 }), S.armor, [1.03, 1.888, 0]);
  arm(hull([[-0.2, 0.0], [0.06, 0.0], [0.04, 0.022], [-0.18, 0.022]], 0.12, { bevel: 0.006 }), LIGHT, [1.03, 1.94, 0]);
  arm(block(0.06, 0.014, 0.12, { bevel: 0.004 }), DARK, [1.03, 1.964, -0.07]);
  arm(hull([[-0.34, -0.2], [0.24, -0.24], [0.34, -0.08], [0.24, 0.17], [-0.24, 0.18], [-0.4, 0.0]], 0.055, { bevel: 0.014 }), tint(S.armor, S.armor.color, { pattern: Pattern.Bolted }), [1.235, 1.66, -0.02], [0, 0, 0.12]);
  arm(hull([[-0.2, -0.12], [0.14, -0.14], [0.19, -0.05], [0.13, 0.08], [-0.15, 0.08], [-0.24, 0.0]], 0.03, { bevel: 0.008 }), tint(SHELL, 0x858c94, { pattern: Pattern.Inset }), [1.268, 1.662, -0.02], [0, 0, 0.12]);
  arm(block(0.012, 0.045, 0.2, { bevel: 0.004 }), WARNING, [1.294, 1.612, -0.04], [0, 0, 0.12]);
  arm(block(0.05, 0.03, 0.02, { bevel: 0.006 }), S.lightGreen, [0.9, 1.8, 0.235]);
  arm(block(0.2, 0.2, 0.06, { bevel: 0.014 }), VENT, [1.03, 1.66, -0.425]);
  arm(horn([[0.95, 1.78, -0.36], [0.95, 1.79, -0.44], [1.1, 1.79, -0.44], [1.1, 1.78, -0.36]], 0.01, 0.01, 6), LIGHT);
  arm(cylinder(0.055, 0.055, 0.26, 12, 0.014).rotateZ(HALF_PI), MECH, [1.03, 1.47, -0.33]);
  arm(fuse([-0.07, 0.07].map((x) => [cylinder(0.062, 0.062, 0.025, 12, 0.004).rotateZ(HALF_PI), { at: [x, 0, 0] as Vec3 }])), DARK, [1.03, 1.47, -0.33]);

  // Upper arm and elbow
  arm(beam([1.0, 1.52, -0.04], [ELBOW[0], ELBOW[1], ELBOW[2]], 0.19, 0.2, { bevel: 0.035 }), DARK);
  arm(beam([1.0, 1.44, 0.05], [ELBOW[0], 1.27, 0.01], 0.15, 0.07, { bevel: 0.018 }), SHELL);
  for (const x of [0.93, 1.07]) {
    const [sleeve, shaft] = piston([x, 1.5, -0.24], [x, 1.17, -0.27], 0.032);
    arm(sleeve, MECH);
    arm(shaft, LIGHT);
  }

  // ── Forearm cannon, laid out straight and then canted so both barrels show from above ──────
  const cannon: Placement = { at: ELBOW, rot: [0.17, 0.05, 0.55] };
  pair('foreL')(cylinder(0.12, 0.12, 0.34, 16, 0.02).rotateZ(HALF_PI), MECH, [ELBOW[0], ELBOW[1], ELBOW[2]]);
  pair('foreL')(cylinder(0.07, 0.07, 0.38, 12, 0.012).rotateZ(HALF_PI), DARK, [ELBOW[0], ELBOW[1], ELBOW[2]]);
  const fore = pair('foreL', cannon);
  fore(loft([[-0.34, 0.16, 0.26, 0.04], [-0.24, 0.24, 0.36, 0.05], [0.0, 0.26, 0.4, 0.06], [0.62, 0.22, 0.36, 0.05]]), DARK);
  fore(loft([[-0.24, 0.26, 0.4, 0.06], [-0.16, 0.3, 0.46, 0.08], [0.0, 0.3, 0.46, 0.08], [0.04, 0.27, 0.42, 0.07]]), SHELL);
  fore(loft([[0.07, 0.31, 0.48, 0.09], [0.1, 0.34, 0.53, 0.1], [0.36, 0.34, 0.53, 0.1], [0.39, 0.32, 0.5, 0.09]]), S.armor);
  fore(loft([[0.42, 0.33, 0.52, 0.1], [0.5, 0.33, 0.52, 0.1], [0.52, 0.3, 0.48, 0.09]], 0.012), LIGHT);
  fore(loft([[0.545, 0.28, 0.46, 0.08], [0.6, 0.28, 0.46, 0.08], [0.63, 0.24, 0.42, 0.07]], 0.01), SHELL);
  // Rails, slots and seams on the sleeve
  for (const s of [1, -1]) {
    fore(block(0.05, 0.03, 0.3, { bevel: 0.008 }), LIGHT, [0.06, 0.268 * s, 0.24]);
    fore(block(0.05, 0.03, 0.3, { bevel: 0.008 }), LIGHT, [-0.06, 0.268 * s, 0.24]);
    fore(block(0.055, 0.016, 0.17, { bevel: 0.005 }), VENT, [0, 0.268 * s, 0.22]);
    fore(block(0.02, 0.11, 0.2, { bevel: 0.006 }), tint(S.armorDark, S.armorDark.color, { pattern: Pattern.Grille }), [0.173 * s, 0, 0.23]);
  }
  // Loader outboard, status lights inboard, recoil buffer at the breech
  fore(loft([[-0.2, 0.1, 0.18, 0.03], [-0.16, 0.12, 0.22, 0.04], [0.0, 0.12, 0.22, 0.04], [0.04, 0.08, 0.16, 0.03]]), MECH, [0.19, -0.02, 0]);
  fore(horn([[0.21, 0.08, -0.12], [0.24, 0.2, -0.22], [0.1, 0.26, -0.26]], 0.032, 0.032, 7), GUN);
  fore(fuse([0, 1, 2].map((i) => [box(0.012, 0.026, 0.03), { at: [0, 0, i * 0.045] as Vec3 }])), S.lightGreen, [-0.155, 0.08, -0.15]);
  fore(cylinder(0.05, 0.05, 0.1, 10, 0.01).rotateX(HALF_PI), MECH, [0, 0.08, -0.37]);
  fore(cylinder(0.05, 0.05, 0.1, 10, 0.01).rotateX(HALF_PI), MECH, [0, -0.08, -0.37]);
  const gunBarrel = turned([[0.088, 0.5], [0.092, 0.52], [0.092, 0.65], [0.07, 0.66], [0.07, 0.74], [0.084, 0.74], [0.084, 0.77], [0.07, 0.77], [0.07, 0.81]], 14);
  for (const [name, y] of [['topL', 0.108], ['lowL', -0.108]] as const) {
    const bore = pair(name, cannon);
    bore(gunBarrel, GUN, [0, y, 0]);
    muzzle(bore, 0.186, 0.8, 0.985, 0, y);
  }
  // Spent case; the animator throws it out behind the arm
  pair('caseL')(turned([[0, -0.1], [0.05, -0.1], [0.05, -0.085], [0.042, -0.075], [0.046, 0.03], [0.034, 0.05], [0.034, 0.1], [0.026, 0.1], [0, 0.0]], 8), S.brass, CASE);
  const collarRing = turned([[0.09, 0.6], [0.101, 0.6], [0.101, 0.64], [0.09, 0.64]], 14);
  pair('topL', cannon)(collarRing, S.brass, [0, 0.108, 0]);
  pair('lowL', cannon)(collarRing, S.brass, [0, -0.108, 0]);

  // ── Back battery: two siege guns a side on a tilting cradle ────────────────────────────────
  flank(hull([[-0.6, 1.48], [-0.3, 1.46], [-0.24, 1.74], [-0.36, 1.84], [-0.54, 1.84], [-0.64, 1.7]], 0.12, { bevel: 0.02 }), SHELL, [0.52, 0, 0]);
  const battery: Placement = { at: GIMBAL, rot: [-1.08, 0, 0] };
  pair('backL')(cylinder(0.085, 0.085, 0.5, 14, 0.014).rotateZ(HALF_PI), MECH, [0.54, GIMBAL[1], GIMBAL[2]]);
  const back = pair('backL', battery);
  const tube = pair('tubeL', battery);
  for (const [x, z] of [[-0.13, 0.05], [0.16, -0.03]] as const) {
    back(loft([[-0.26, 0.13, 0.15, 0.03], [-0.2, 0.17, 0.2, 0.04], [-0.02, 0.17, 0.2, 0.04], [0.0, 0.2, 0.24, 0.05], [0.3, 0.2, 0.24, 0.05], [0.34, 0.16, 0.19, 0.04]]), tint(DARK, 0x41474e), [x, 0, z]);
    back(hull([[0.02, 0], [0.28, 0], [0.24, 0.035], [0.05, 0.035]], 0.13, { bevel: 0.01, top: 0.85 }), S.armor, [x, 0.118, z]);
    back(hull([[0.0, 0], [0.31, 0], [0.31, 0.03], [0.0, 0.03]], 0.15, { bevel: 0.008 }), SHELL, [x, -0.145, z]);
    back(fuse([0, 1].map((i) => [block(0.21, 0.25, 0.025, { bevel: 0.006 }), { at: [0, 0, i * 0.19] as Vec3 }])), LIGHT, [x, 0, z + 0.055]);
    back(turned([[0, -0.3], [0.045, -0.3], [0.055, -0.28], [0.055, -0.24], [0, -0.24]], 10), MECH, [x, 0, z]);
    tube(turned([[0.06, 0.28], [0.06, 0.4], [0.05, 0.42], [0.048, 0.69]], 12), GUN, [x, 0, z]);
    muzzle(tube, 0.13, 0.68, 0.83, x, 0, z);
    tube(turned([[0.049, 0.5], [0.06, 0.506], [0.06, 0.54], [0.049, 0.546]], 12), MECH, [x, 0, z]);
  }
  // Charge coils glow between the guns
  back(fuse([0, 1, 2, 3, 4, 5].map((i) => [cylinder(0.034, 0.034, 0.018, 8, 0).rotateX(HALF_PI), { at: [0, 0, i * 0.036] as Vec3 }])), COIL, [0.015, 0.03, 0.06]);
  back(cylinder(0.02, 0.02, 0.3, 8, 0).rotateX(HALF_PI), DARK, [0.015, 0.03, 0.14]);

  // ── Power plant between the guns ───────────────────────────────────────────────────────────
  torso(loft([[-0.78, 0.42, 0.34, 0.06, 1.56], [-0.72, 0.5, 0.44, 0.08, 1.56], [-0.5, 0.56, 0.5, 0.08, 1.58]]), SHELL);
  mid('hood')(hull([[-0.8, 1.7], [-0.75, 1.685], [-0.52, 1.8], [-0.54, 1.86], [-0.68, 1.83]], 0.44, { bevel: 0.014, top: 0.86 }), S.armor);
  torso(block(0.36, 0.02, 0.2, { bevel: 0.005 }), HOT, [0, 1.735, -0.655], [-0.46, 0, 0]);
  torso(fuse([-0.12, -0.04, 0.04, 0.12].map((x) => [box(0.022, 0.03, 0.2), { at: [x, 0, 0] as Vec3 }])), DARK, [0, 1.74, -0.655], [-0.46, 0, 0]);
  const cowl = turned([[0.108, 0], [0.12, 0.012], [0.12, 0.07], [0.108, 0.085], [0.092, 0.085], [0.084, 0.07], [0.084, 0.01]], 16).rotateY(Math.PI);
  flank(cowl, MECH, [0.122, 1.57, -0.775]);
  flank(cylinder(0.086, 0.086, 0.01, 14, 0).rotateX(HALF_PI), HOT, [0.122, 1.57, -0.785]);
  flank(fuse([0, 1, 2, 3, 4, 5, 6].map((i) => [box(0.03, 0.082, 0.008), {
    at: [Math.sin(i * 0.8976) * 0.046, Math.cos(i * 0.8976) * 0.046, 0] as Vec3, rot: [0, 0, -i * 0.8976] as Vec3,
  }])), DARK, [0.122, 1.57, -0.822]);
  flank(cylinder(0.026, 0.034, 0.05, 10, 0.008).rotateX(-HALF_PI), LIGHT, [0.122, 1.57, -0.835]);
  torso(block(0.34, 0.1, 0.05, { bevel: 0.01 }), VENT, [0, 1.44, -0.78], [0.1, 0, 0]);
  flank(horn([[0.2, 1.38, -0.66], [0.285, 1.42, -0.68], [0.285, 1.68, -0.68], [0.2, 1.74, -0.66]], 0.022, 0.022, 7), GUN);
  const stack = turned([[0, 0], [0.05, 0], [0.062, 0.02], [0.062, 0.14], [0.05, 0.17], [0.042, 0.17], [0.042, 0.08], [0, 0.08]], 12).rotateX(-HALF_PI);
  flank(stack, GUN, [0.13, 1.86, -0.6], [-0.35, 0, 0]);
  flank(cylinder(0.041, 0.041, 0.01, 10, 0), HOT, [0.13, 1.945, -0.631], [-0.35, 0, 0]);
  flank(turned([[0.063, 0], [0.07, 0.006], [0.07, 0.03], [0.063, 0.036]], 12).rotateX(-HALF_PI), LIGHT, [0.13, 1.93, -0.626], [-0.35, 0, 0]);
  torso(horn([[-0.2, 1.8, -0.62], [-0.22, 2.2, -0.68], [-0.23, 2.5, -0.78]], 0.011, 0.004, 5), DARK);
  torso(block(0.06, 0.025, 0.02, { bevel: 0.005 }), S.lightRed, [0, 1.7, -0.8]);
  flank(horn([[0.24, 1.42, -0.66], [0.42, 1.42, -0.62], [0.44, 1.56, -0.5]], 0.026, 0.026, 7), S.rubber);

  // ── Legs: slim thigh, knee guard, boot that widens to the ground ───────────────────────────
  const thigh = pair('thighL');
  thigh(cylinder(0.16, 0.16, 0.2, 16, 0.03).rotateZ(HALF_PI), MECH, [0.36, 0.98, 0]);
  thigh(cylinder(0.09, 0.09, 0.23, 12, 0.016).rotateZ(HALF_PI), DARK, [0.37, 0.98, 0]);
  thigh(beam([0.36, 0.98, 0], [0.42, 0.62, 0.2], 0.2, 0.22, { bevel: 0.035 }), DARK);
  thigh(beam([0.365, 0.93, 0.13], [0.415, 0.72, 0.25], 0.2, 0.09, { bevel: 0.024, taper: [0.84, 0.92] }), SHELL);
  thigh(beam([0.485, 0.9, 0.05], [0.525, 0.7, 0.16], 0.045, 0.17, { bevel: 0.014 }), S.armorDark);
  const [thighSleeve, thighShaft] = piston([0.36, 0.92, -0.15], [0.42, 0.55, -0.02], 0.042);
  thigh(thighSleeve, MECH);
  thigh(thighShaft, LIGHT);

  const shin = pair('shinL');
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
  const foot = pair('footL');
  foot(cylinder(0.1, 0.1, 0.36, 14, 0.018).rotateZ(HALF_PI), MECH, [0.47, 0.19, -0.02]);
  foot(hull([[-0.24, 0.02], [0.22, 0.02], [0.2, 0.15], [0.06, 0.2], [-0.16, 0.19], [-0.26, 0.12]], 0.36, { bevel: 0.022, top: 0.84 }), DARK, [0.47, 0, 0]);
  foot(cylinder(0.055, 0.055, 0.4, 12, 0.01).rotateZ(HALF_PI), MECH, [0.47, 0.15, 0.13]);
  for (const s of [1, -1]) {
    const splay: Vec3 = [0, 0.07 * s, 0];
    const x = 0.47 + 0.112 * s;
    foot(hull([[0.03, 0.012], [0.52, 0.012], [0.52, 0.07], [0.3, 0.15], [0.05, 0.16]], 0.15, { bevel: 0.014 }), DARK, [x, 0, 0], splay);
    foot(hull([[0.1, 0.03], [0.33, 0.012], [0.35, 0.05], [0.33, 0.18], [0.24, 0.225], [0.11, 0.22]], 0.19, { bevel: 0.02, top: 0.78, front: 0.95 }), SHELL, [x, 0, 0], splay);
    foot(hull([[0.37, 0.0], [0.58, 0.0], [0.61, 0.045], [0.56, 0.115], [0.44, 0.165], [0.37, 0.17]], 0.195, { bevel: 0.016, top: 0.74, front: 0.86 }), LIGHT, [x, 0, 0], splay);
    foot(block(0.07, 0.014, 0.1, { bevel: 0.004 }), DARK, [x + 0.012 * s, 0.158, 0.475], [0.42, 0.07 * s, 0]);
    foot(block(0.05, 0.1, 0.24, { bevel: 0.014 }), S.armorDark, [0.47 + 0.2 * s, 0.1, -0.06], [0, 0, 0.12 * s]);
  }
  foot(hull([[-0.4, 0.0], [-0.2, 0.0], [-0.18, 0.15], [-0.28, 0.17], [-0.42, 0.06]], 0.2, { bevel: 0.016, top: 0.8 }), SHELL, [0.47, 0, 0]);
  foot(hull([[-0.45, 0.0], [-0.34, 0.0], [-0.34, 0.12], [-0.44, 0.06]], 0.21, { bevel: 0.01, top: 0.85 }), LIGHT, [0.47, 0, 0]);

  return b.build({
    height: 2.4, radius: 1.25,
    muzzles: [
      { part: 'topL', at: [0.99, 1.12, 0.9] }, { part: 'topR', at: [-0.99, 1.12, 0.9] },
      { part: 'lowL', at: [1.1, 0.94, 0.87] }, { part: 'lowR', at: [-1.1, 0.94, 0.87] },
    ],
    exhausts: [{ part: 'torso', at: [0.13, 2.04, -0.66] }, { part: 'torso', at: [-0.13, 2.04, -0.66] }],
  }, animate);
}

// ── Motion ─────────────────────────────────────────────────────────────────────────────────────

/** Where the hidden cases wait, in the open so that no baked shadow of the arm sticks to them. */
const CASE: Vec3 = [1.05, 0.55, -0.55];

/** Ground covered by one left and one right step, and the share of it a boot stays down. */
const CYCLE = 2.08;
const STANCE = 0.6;
/** Boot pitch when the heel strikes and when the toes push off. */
const HEEL = 0.22;
const TOE = 0.42;
/** Joints as [y, z] from the hip. */
const KNEE = [-0.36, 0.2] as const;
const ANKLE = [-0.78, -0.02] as const;
const HIP_X = 0.32;

/** Rises over `up` seconds, eases back to 0 over `down`. */
function pulse(t: number, up: number, down: number): number {
  if (t <= 0 || t >= up + down) return 0;
  return t < up ? smooth(t / up) : (1 - (t - up) / down) ** 2;
}

/** How far the body has sunk into a step; the boot lands at whole numbers. */
function sink(step: number): number {
  const t = step - Math.floor(step);
  return t < 0.2 ? smooth(t / 0.2) : 1 - smooth((t - 0.2) / 0.62);
}

/** Servo move: out, hold, across, hold, home. Between -1 and 1. */
function sweep(u: number): number {
  return smooth((u - 0.06) / 0.12) - 2 * smooth((u - 0.4) / 0.18) + smooth((u - 0.82) / 0.12);
}

/**
 * Seats one boot. It lands on the heel, slaps flat, stays there while the body passes over it and rolls off over the toes.
 * `run` blends walking in, `shuffle` lifts the boots on the spot while turning, `ahead` moves the resting place.
 */
function seat(p: Poses, thigh: PartPose, shin: PartPose, foot: PartPose, side: number, s: AnimState, offset: number, run: number, shuffle: number, ahead: number): void {
  const { hips } = p;
  const c = s.stride / CYCLE + offset;
  const t = c - Math.floor(c);
  let roll = 0;
  if (t < STANCE) roll = TOE * smooth((t / STANCE - 0.68) / 0.32) - HEEL * (1 - smooth(t / STANCE / 0.16));
  else roll = lerp(TOE, -HEEL, smooth(((t - STANCE) / (1 - STANCE)) * 1.2 - 0.05));
  roll *= run;
  const lift = footLift(s.stride, CYCLE, offset, STANCE);
  // Rolling over the toes or the heel carries the ankle with it
  const pivot = roll > 0 ? 0.52 : -0.41;
  const rise = 0.2 * (Math.cos(roll) - 1) + pivot * Math.sin(roll);
  const carry = pivot * (1 - Math.cos(roll)) + 0.2 * Math.sin(roll);
  const forward = footAhead(s.stride, CYCLE, offset, STANCE) * run + ahead + carry - hips.z + HIP_X * side * Math.sin(hips.ry);
  const up = lift * (0.22 * run + 0.1 * shuffle) + rise - hips.y - HIP_X * side * Math.sin(hips.rz);
  stepLeg(thigh, shin, KNEE, ANKLE, forward, up);
  foot.rx = roll - thigh.rx - shin.rx;
  thigh.rx -= hips.rx;
  // Undo the sway of the pelvis so that the boot keeps its place on the ground
  const tilt = -hips.x / (0.78 + hips.y);
  const lean = tilt - hips.rz;
  thigh.ry = lean * Math.tan(thigh.rx) - hips.ry;
  thigh.rz = lean / Math.cos(thigh.rx);
  foot.rz = -tilt;
}

/** A spent case leaves the breech, drops behind the boot and rolls out. */
function eject(part: PartPose, side: number, t: number): void {
  if (t <= 0 || t > 0.68) {
    part.sx = part.sy = part.sz = 0.0001;
    return;
  }
  const down = Math.min(t, 0.56);
  part.x = side * (0.15 + 0.5 * down + 0.2 * (t - down));
  part.y = 0.7 + 1.15 * down - 5.9 * down * down * 0.98 + (t > down ? Math.sin(((t - down) / 0.12) * Math.PI) * 0.03 : 0);
  part.z = 0.17 - 0.55 * down;
  part.rx = -down * 13;
  part.ry = side * (0.4 + t * 3);
  part.sx = part.sy = part.sz = 1 - smooth((t - 0.6) / 0.08);
}

function animate(p: Poses, s: AnimState): void {
  const run = smooth(s.move / 0.35);
  const still = 1 - run;
  const ready = smooth(s.combat);
  const relaxed = still * (1 - ready);
  const planted = still * ready;
  const cycle = s.stride / CYCLE + s.seed;
  const wave = cycle * Math.PI * 2;
  const step = cycle * 2;
  const down = sink(step);
  // The jolt of each landing climbs through the frame: torso, then arms, then the guns on the back
  const torsoJolt = (sink(step - 0.13) - 0.45) * run;
  const armJolt = (sink(step - 0.24) - 0.45) * run;
  const gunJolt = (sink(step - 0.34) - 0.45) * run;
  const breath = Math.sin(s.time * 1.1 + s.seed * 9) * still;

  // Four barrels in turn, and the push they give the frame
  const t = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const wind = coil(s, 0.12);
  let topL = 0; let topR = 0; let lowL = 0; let lowR = 0; let push = 0; let heat = 0;
  if (s.sinceAttack < 1.4) {
    topL = pulse(t, 0.025, 0.42);
    topR = pulse(t - 0.055, 0.025, 0.42);
    lowL = pulse(t - 0.12, 0.025, 0.4);
    lowR = pulse(t - 0.175, 0.025, 0.4);
    push = pulse(t, 0.09, 0.5) + pulse(t - 0.12, 0.08, 0.44) * 0.55;
    heat = pulse(t - 0.14, 0.14, 0.62);
  }
  const kickL = topL * 0.65 + lowL * 0.45;
  const kickR = topR * 0.65 + lowR * 0.45;

  // One check at a time while it waits: look about, exercise an arm, run the guns through their arc, settle on its hydraulics
  let scan = 0; let scanLate = 0; let testL = 0; let testR = 0; let cycleBolt = 0; let gunL = 0; let gunR = 0; let settle = 0; let lean = 0;
  if (relaxed > 0.01) {
    const slot = s.time / 5.4 + s.seed * 11;
    const n = Math.floor(slot);
    const u = slot - n;
    const pick = Math.abs(Math.sin(n * 12.9898 + s.seed * 78.233) * 43758.5453) % 1;
    if (pick < 0.3) {
      scan = sweep(u) * relaxed;
      scanLate = sweep(u - 0.05) * relaxed;
    } else if (pick < 0.58) {
      const held = smooth((u - 0.08) / 0.14) * smooth((0.86 - u) / 0.16) * relaxed;
      if (pick < 0.44) testL = held; else testR = held;
      cycleBolt = smooth((u - 0.42) / 0.05) * smooth((0.6 - u) / 0.07) * relaxed;
    } else if (pick < 0.8) {
      gunL = smooth((u - 0.08) / 0.16) * smooth((0.66 - u) / 0.14) * relaxed;
      gunR = smooth((u - 0.26) / 0.16) * smooth((0.86 - u) / 0.14) * relaxed;
    } else {
      settle = smooth((u - 0.1) / 0.12) * smooth((0.8 - u) / 0.24) * relaxed;
      lean = (pick < 0.9 ? 1 : -1) * settle;
    }
  }

  const { hips, torso } = p;
  const sway = Math.sin(wave);
  hips.y = (-0.066 - down * 0.115) * run - 0.012 * still - 0.075 * planted - wind * 0.03 - push * 0.035 - settle * 0.075 + breath * 0.005;
  hips.x = sway * 0.055 * run + lean * 0.05;
  hips.z = 0.03 * planted + wind * 0.035 - push * 0.09;
  hips.ry = -Math.cos(wave) * 0.07 * run;
  hips.rz = -sway * 0.03 * run - lean * 0.02;
  const shuffle = still * clamp01(Math.abs(s.turn) / 2);
  if (s.death > 0) collapse(p, s);
  else {
    seat(p, p.thighL, p.shinL, p.footL, 1, s, s.seed, run, shuffle, 0.17 * planted);
    seat(p, p.thighR, p.shinR, p.footR, -1, s, s.seed + 0.5, run, shuffle, -0.2 * planted);
  }

  // The torso rides its own ring: it swings to the target and into a turn before the legs do
  const aim = Math.max(-1.3, Math.min(1.3, s.aim)) * s.combat;
  torso.ry = aim - hips.ry + Math.cos(wave - 0.5) * 0.1 * run + scan * 0.3 + s.turn * 0.07 + (kickL - kickR) * 0.13;
  torso.rx = 0.07 * run + torsoJolt * 0.06 + 0.05 * planted + wind * 0.07 - push * 0.16 + breath * 0.008 + settle * 0.05;
  torso.rz = -hips.rz + Math.sin(wave - 0.6) * 0.05 * run - s.turn * 0.018 - lean * 0.03;
  torso.y = -torsoJolt * 0.035;
  p.cockpit.ry = (scanLate - scan) * 0.5 + scanLate * 0.14 - torso.ry * 0.12 * run;
  p.cockpit.rx = torsoJolt * 0.03 - push * 0.02;
  p.lamp.ry = Math.sin(s.time * 0.9 + s.seed * 20) * 0.7 * relaxed - scan * 0.3;
  p.lamp.rx = 0.28 * (1 - ready) + Math.sin(s.time * 0.61 + s.seed * 8) * 0.12 * relaxed;

  // Arms trail the body: they counter the legs, dip after each landing, and drive back when the guns speak
  const swing = Math.cos(wave - 0.55) * 0.15 * run;
  p.armL.rx = swing + 0.05 * relaxed + breath * 0.014 - testL * 0.18 - wind * 0.05 - kickL * 0.05;
  p.armR.rx = -swing + 0.05 * relaxed + breath * 0.014 - testR * 0.18 - wind * 0.05 - kickR * 0.05;
  p.armL.y = p.armR.y = -armJolt * 0.045 + settle * 0.02;
  p.armL.z = wind * 0.03 - kickL * 0.09;
  p.armR.z = wind * 0.03 - kickR * 0.09;
  p.armL.rz = armJolt * 0.035 + 0.02 * planted;
  p.armR.rz = -p.armL.rz;
  const level = 0.1 * (1 - ready) - 0.21 * ready + armJolt * 0.09;
  p.foreL.rx = level - swing * 0.6 - testL * 0.34 - kickL * 0.13 + Math.sin(s.time * 0.8 + s.seed * 5) * 0.03 * relaxed;
  p.foreR.rx = level + swing * 0.6 - testR * 0.34 - kickR * 0.13 + Math.sin(s.time * 0.7 + s.seed * 13) * 0.03 * relaxed;
  p.foreL.ry = 0.06 * (1 - ready) - 0.08 * ready - testL * 0.12;
  p.foreR.ry = -0.06 * (1 - ready) + 0.08 * ready + testR * 0.12;
  slide(p.topL, topL * 0.24 + cycleBolt * testL * 0.16 - wind * 0.03);
  slide(p.topR, topR * 0.24 + cycleBolt * testR * 0.16 - wind * 0.03);
  slide(p.lowL, lowL * 0.24 - wind * 0.03);
  slide(p.lowR, lowR * 0.24 - wind * 0.03);
  eject(p.caseL, 1, s.combat > 0 ? t - 0.09 : 0);
  eject(p.caseR, -1, s.combat > 0 ? t - 0.15 : 0);

  // `alt` is Explosive Payload: the launchers beside the cab tip up and open, the siege guns fold back out of their way
  const guns = 0.1 * planted * (1 - s.alt) - 0.3 * s.alt + gunJolt * 0.08 + breath * 0.012 - push * 0.1;
  p.backL.rx = guns + gunL * 0.62;
  p.backR.rx = guns + gunR * 0.62;
  slide(p.tubeL, 0, gunL);
  slide(p.tubeR, 0, gunR);
  const launch = push * s.alt;
  p.rackL.rx = p.rackR.rx = -0.55 * s.alt + torsoJolt * 0.03 + launch * 0.16;
  p.rackL.y = p.rackR.y = -armJolt * 0.02;
  p.lidL.rx = p.lidR.rx = -2.1 * smooth(s.alt * 1.6);
  p.hood.rx = 0.62 * Math.max(heat, settle) + Math.max(0, gunJolt) * 0.1;

  if (s.death > 0) {
    const fall = clamp01((s.death - 0.3) * 2.3) ** 2;
    const slam = pulse(s.death - 0.73, 0.05, 0.22);
    const reel = pulse(s.death, 0.12, 0.3);
    // Take over from whatever it was doing
    const taken = smooth(s.death * 5);
    torso.ry *= 1 - fall;
    torso.rx = -0.16 * reel + 0.42 * fall - slam * 0.09;
    torso.rz = 0.1 * fall;
    p.cockpit.rx = 0.16 * fall;
    p.armL.rx = lerp(p.armL.rx, lerp(0.1, -0.5, fall) + slam * 0.1, taken);
    p.armR.rx = lerp(p.armR.rx, lerp(0.25, -0.05, fall), taken);
    p.armL.rz = 0.24 * fall;
    p.armR.rz = -0.14 * fall;
    p.foreL.rx = lerp(p.foreL.rx, -0.3 * fall, taken);
    p.foreR.rx = lerp(p.foreR.rx, -0.25 * fall, taken);
    p.backL.rx = lerp(p.backL.rx, 0.5 * fall + slam * 0.35, taken);
    p.backR.rx = lerp(p.backR.rx, -0.35 * fall + slam * 0.25, taken);
    p.hood.rx = 0.7 * fall + slam * 0.3;
    p.lamp.rx = 0.5 * fall;
  }
}

/** Moves a barrel back along its bore, which points a little below level at rest; `raised` is for the guns on the back. */
function slide(barrel: PartPose, back: number, raised = 0): void {
  if (raised > 0) {
    barrel.y = 0.05 * raised * 0.88;
    barrel.z = 0.05 * raised * 0.47;
    return;
  }
  barrel.z = -back * 0.984;
  barrel.y = back * 0.169;
}

/** Knees give way, the hull drops onto them and then pitches forward onto its guns. */
function collapse(p: Poses, s: AnimState): void {
  const { hips } = p;
  const d = s.death;
  const knees = smooth(d / 0.42);
  const fall = clamp01((d - 0.3) * 2.3) ** 2;
  const slam = pulse(d - 0.73, 0.05, 0.22);
  hips.x = 0.04 * knees;
  hips.y = -0.37 * knees - 0.05 * fall + slam * 0.03;
  hips.z = -0.06 * knees + 0.12 * fall;
  hips.ry = 0.12 * fall;
  hips.rx = 0.42 * fall;
  hips.rz = 0.05 * fall;
  stepLeg(p.thighL, p.shinL, KNEE, ANKLE, -0.12 * knees - hips.z, 0.07 * knees - hips.y);
  stepLeg(p.thighR, p.shinR, KNEE, ANKLE, -0.24 * knees - hips.z, 0.27 * knees - hips.y);
  p.footL.rx = 0.12 * knees - p.thighL.rx - p.shinL.rx;
  p.footR.rx = 0.45 * knees - p.thighR.rx - p.shinR.rx;
  p.thighL.rx -= hips.rx;
  p.thighR.rx -= hips.rx;
  p.thighL.rz = 0.14 * knees;
  p.thighR.rz = -0.1 * knees;
  p.footL.rz = -0.14 * knees;
  p.footR.rz = 0.1 * knees;
}
