import { BoxGeometry, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import {
  block, clamp01, cylinder, footAhead, footLift, lathe, lerp, S, smooth, TAU, tint, type PartPose, type Placement, type Poses, type Vec3,
} from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { fuse, HALF_PI, turned, type LegSolver } from './parts';

/** Shapes for the slim suits of the Reaper and the Ghost: curved plates, ribbed joints, hands, lenses. */

/** Ring of a curved plate, from the bottom up: [height, half width, half depth, half angle covered, shift along Z, turn of this ring]. */
export type ShellRing = readonly [y: number, rx: number, rz: number, half: number, dz?: number, twist?: number];

export interface ShellOptions {
  /** Direction the middle of the plate faces, radians from +Z toward +X. */
  turn?: number;
  thickness?: number;
  /** Chamfer width; 0 leaves it out, for small or half-hidden plates. */
  bevel?: number;
  across?: number;
  /** Below 1 the section turns boxy: 0.6 is a rounded rectangle. */
  round?: number;
  /** Also draw the inside; needed where the underside of a plate can be seen. */
  inner?: boolean;
}

/** Curved armour plate wrapped around the Y axis, with a chamfered rim of visible thickness. */
export function shell(rings: readonly ShellRing[], options: ShellOptions = {}): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const { turn = 0, thickness = 0.012, bevel = Math.min(0.005, thickness * 0.45), across = 6, round = 1, inner = false } = options;
  const soften = (v: number): number => (round === 1 ? v : Math.sign(v) * Math.abs(v) ** round);
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const rows = rings.length;
  const p: Vector3[][] = [];
  const n: Vector3[][] = [];
  for (const [y, rx, rz, half, dz = 0, twist = 0] of rings) {
    const row: Vector3[] = [];
    for (let j = 0; j <= across; j++) {
      const a = turn + twist + (-1 + (2 * j) / across) * half;
      row.push(new Vector3(soften(Math.sin(a)) * rx, y, soften(Math.cos(a)) * rz + dz));
    }
    p.push(row);
  }
  for (let i = 0; i < rows; i++) {
    const row: Vector3[] = [];
    for (let j = 0; j <= across; j++) {
      const du = p[Math.min(rows - 1, i + 1)][j].clone().sub(p[Math.max(0, i - 1)][j]);
      const dv = p[i][Math.min(across, j + 1)].clone().sub(p[i][Math.max(0, j - 1)]);
      row.push(dv.cross(du).normalize());
    }
    n.push(row);
  }
  const ab = new Vector3();
  const ac = new Vector3();
  const triangle = (a: Vector3, b: Vector3, c: Vector3, na: Vector3, nb: Vector3, nc: Vector3, rim: number, sign = 1): void => {
    ab.subVectors(b, a).cross(ac.subVectors(c, a));
    if (ab.lengthSq() < 1e-16) return;
    const flip = (ab.dot(na) + ab.dot(nb) + ab.dot(nc)) * sign < 0;
    const points = flip ? [a, c, b] : [a, b, c];
    const normals = flip ? [na, nc, nb] : [na, nb, nc];
    for (let k = 0; k < 3; k++) {
      position.push(points[k].x, points[k].y, points[k].z);
      normal.push(normals[k].x * sign, normals[k].y * sign, normals[k].z * sign);
      edge.push(rim);
    }
  };
  const grid = (at: (i: number, j: number) => Vector3, sign: number): void => {
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < across; j++) {
        triangle(at(i, j), at(i, j + 1), at(i + 1, j + 1), n[i][j], n[i][j + 1], n[i + 1][j + 1], 0, sign);
        triangle(at(i, j), at(i + 1, j + 1), at(i + 1, j), n[i][j], n[i + 1][j + 1], n[i + 1][j], 0, sign);
      }
    }
  };
  grid((i, j) => p[i][j], 1);
  if (inner) grid((i, j) => p[i][j].clone().addScaledVector(n[i][j], -thickness), -1);

  // Rim: a chamfer that catches the light, then the side of the plate
  const border: Array<readonly [number, number]> = [];
  for (let j = 0; j < across; j++) border.push([0, j]);
  for (let i = 0; i < rows - 1; i++) border.push([i, across]);
  for (let j = across; j > 0; j--) border.push([rows - 1, j]);
  for (let i = rows - 1; i > 0; i--) border.push([i, 0]);
  const loops = border.map(([i, j]) => {
    const out = new Vector3();
    if (i === 0) out.add(p[0][j].clone().sub(p[1][j]).normalize());
    if (i === rows - 1) out.add(p[i][j].clone().sub(p[i - 1][j]).normalize());
    if (j === 0) out.add(p[i][0].clone().sub(p[i][1]).normalize());
    if (j === across) out.add(p[i][j].clone().sub(p[i][j - 1]).normalize());
    out.normalize();
    const top = p[i][j];
    const lip = top.clone().addScaledVector(out, bevel).addScaledVector(n[i][j], -bevel);
    const low = top.clone().addScaledVector(out, bevel).addScaledVector(n[i][j], -thickness);
    return { top, lip, low, out, slope: out.clone().add(n[i][j]).normalize() };
  });
  loops.forEach((a, k) => {
    const b = loops[(k + 1) % loops.length];
    if (bevel > 0) {
      triangle(a.top, b.top, b.lip, a.slope, b.slope, b.slope, 1);
      triangle(a.top, b.lip, a.lip, a.slope, b.slope, a.slope, 1);
    }
    triangle(a.lip, b.lip, b.low, a.out, b.out, b.out, 0);
    triangle(a.lip, b.low, a.low, a.out, b.out, a.out, 0);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

/** Ring of a limb: [height, half width, half depth, shift along Z, shift along X]. */
export type TubeRing = readonly [y: number, rx: number, rz: number, dz?: number, dx?: number];

/** Closed smooth loft along Y for suited limbs. `relief` scales the radius by angle (0 = +Z) and row for muscle. */
export function tube(rings: readonly TubeRing[], segments = 12, relief?: (angle: number, row: number) => number): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const rows = rings.length;
  const position = new Float32Array(rows * segments * 3);
  rings.forEach(([y, rx, rz, dz = 0, dx = 0], i) => {
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const k = relief ? relief(a, i) : 1;
      position.set([Math.sin(a) * rx * k + dx, y, Math.cos(a) * rz * k + dz], (i * segments + j) * 3);
    }
  });
  const index: number[] = [];
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * segments + j;
      const b = i * segments + ((j + 1) % segments);
      index.push(a, b, b + segments, a, b + segments, a + segments);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Plain box for details too small to need a chamfer. */
export function chip(w: number, h: number, d: number): BufferGeometry {
  return new BoxGeometry(w, h, d);
}

/** Placement for a shape built along +Y around the origin: the origin sits at `t` between low and high. */
export function onLimb(low: Vec3, high: Vec3, t: number): Placement {
  const d = new Vector3(high[0] - low[0], high[1] - low[1], high[2] - low[2]);
  const at: Vec3 = [low[0] + d.x * t, low[1] + d.y * t, low[2] + d.z * t];
  d.normalize();
  return { at, rot: [Math.atan2(d.z, d.y), 0, -Math.asin(d.x)] };
}

/** Ribbed rubber joint along Y. */
export function bellows(r: number, h: number, ribs: number, segments = 12, r1 = r): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const profile: Array<[number, number]> = [];
  for (let i = 0; i <= ribs * 2; i++) {
    const t = i / (ribs * 2);
    profile.push([(r + (r1 - r) * t) * (i % 2 ? 1 : 0.86), (t - 0.5) * h]);
  }
  return lathe(profile, segments);
}

/** Gloved fist closed around a grip that runs along Y, knuckles toward +Z. Made for the left hand (+X). */
export function fist(size = 1): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const s = size;
  const finger = chip(0.04 * s, 0.0118 * s, 0.024 * s);
  return fuse([
    [block(0.03 * s, 0.054 * s, 0.056 * s, { bevel: 0.008 * s }), { at: [0.019 * s, 0, -0.01 * s] }],
    ...[-1.5, -0.5, 0.5, 1.5].map((i) => [finger, { at: [0.002 * s, i * 0.0138 * s, (0.026 - Math.abs(i + 0.3) * 0.0015) * s], rot: [0, -0.12, 0] }] as const),
    [chip(0.014 * s, 0.014 * s, 0.042 * s), { at: [-0.015 * s, 0.018 * s, -0.004 * s], rot: [0.2, 0.25, 0] }],
  ]);
}

/** Goggle housing and lens facing +Z, mounted at z = 0. Returns [housing, lens]. */
export function goggle(r: number, depth: number, segments = 14): [BufferGeometry, BufferGeometry] {
  return [
    turned([[r * 0.92, 0], [r * 1.12, depth * 0.35], [r * 1.12, depth * 0.55], [r * 1.28, depth * 0.62], [r * 1.28, depth * 0.92], [r * 1.16, depth], [r * 0.98, depth], [r * 0.94, depth * 0.72]], segments),
    lathe([[r * 0.96, depth * 0.74], [r * 0.72, depth * 0.92], [r * 0.38, depth * 1.03], [0, depth * 1.07]], segments).rotateX(HALF_PI),
  ];
}

/** Turns a shape built along +Y and facing +Z into one that runs along +Z and faces up. */
export function lay(geometry: BufferGeometry): BufferGeometry {
  return geometry.rotateX(HALF_PI).rotateZ(Math.PI);
}

/** Heavy boot along +Z with its ankle at the origin: [upper, sole, toe cap]. `h` is the distance down to the ground. */
export function boot(w: number, l: number, h: number): [BufferGeometry, BufferGeometry, BufferGeometry] {
  const base: Placement = { at: [0, -h * 0.84, 0] };
  const upper = fuse([
    [lay(shell([
      [-l * 0.36, w * 0.36, h * 0.6, 1.55], [-l * 0.31, w * 0.44, h * 0.86, 1.55], [-l * 0.14, w * 0.46, h * 1.02, 1.55], [l * 0.08, w * 0.45, h * 0.9, 1.55],
      [l * 0.24, w * 0.47, h * 0.56, 1.55], [l * 0.46, w * 0.49, h * 0.38, 1.55], [l * 0.59, w * 0.42, h * 0.28, 1.55],
    ], { across: 6, thickness: h * 0.1, bevel: 0, round: 0.72 })), base],
    [tube([[-h * 0.2, w * 0.45, l * 0.23], [h * 0.18, w * 0.47, l * 0.2], [h * 0.4, w * 0.5, l * 0.215], [h * 0.42, w * 0.4, l * 0.17]], 10), { at: [0, 0, -l * 0.08] }],
  ]);
  const sole = fuse([
    [block(w * 1.12, h * 0.24, l * 0.52, { bevel: h * 0.07, taper: [0.94, 0.95] }), { at: [0, -h * 0.88, l * 0.35] }],
    [block(w * 1.0, h * 0.28, l * 0.32, { bevel: h * 0.07, taper: [0.94, 0.95] }), { at: [0, -h * 0.86, -l * 0.21] }],
    [chip(w * 0.7, h * 0.16, l * 0.2), { at: [0, -h * 0.78, l * 0.02] }],
  ]);
  const cap = fuse([[lay(shell([
    [l * 0.36, w * 0.52, h * 0.52, 1.3], [l * 0.52, w * 0.52, h * 0.41, 1.4], [l * 0.6, w * 0.46, h * 0.3, 1.4], [l * 0.635, w * 0.42, h * 0.08, 1.4],
  ], { across: 6, thickness: h * 0.08, bevel: h * 0.035, round: 0.6 })), base],
  [lay(shell([[l * 0.1, w * 0.52, h * 0.92, 0.9], [l * 0.2, w * 0.53, h * 0.72, 0.95]], { across: 5, thickness: h * 0.08, bevel: h * 0.03, round: 0.75 })), base]]);
  return [upper, sole, cap];
}

/** Capped cylinder with raised bands along Y: charges, gas bottles, canisters. */
export function canister(r: number, h: number, segments = 10): BufferGeometry {
  return lathe([
    [0, -h / 2], [r, -h * 0.44], [r, -h * 0.28], [r * 0.86, -h * 0.25], [r * 0.86, h * 0.22], [r, h * 0.26], [r, h * 0.38], [r * 0.45, h / 2], [0, h / 2],
  ], segments, true);
}

/** Round button light facing +Y. */
export function stud(r: number, h = r * 0.6, segments = 8): BufferGeometry {
  return cylinder(r * 0.8, r, h, segments, 0);
}

/** Dark undersuit of the light infantry: matte fabric, not metal. */
export const SUIT = tint(S.rubber, 0x4b535f, { metal: 0.15, rough: 0.58 });
export const SUIT_DARK = tint(S.rubber, 0x272b33, { metal: 0.1, rough: 0.7 });

// ---- Motion ----------------------------------------------------------------------------------------

/** How a pair of boots covers the ground. Lengths in tiles. */
export interface Gait {
  /** Ground covered while both feet take one step. */
  cycle: number;
  /** Share of the cycle a foot stands. */
  stance: number;
  lift: number;
  /** Extra tiles the legs split apart in the air. */
  split: number;
  /** Share of the cycle before landing and after lift-off in which the foot already keeps pace with the ground. */
  match: number;
  /** Pitch of the boot when the toes leave the ground and when the heel lands, radians. */
  push: number;
  land: number;
  /** Ankle height, and how far the tip and the heel of the sole lie from it. */
  ankle: number;
  tip: number;
  heel: number;
}

/** 0 -> 1 in `rise` seconds, then back to 0 in `fall`. */
export function pulse(t: number, rise: number, fall: number): number {
  if (t <= 0 || t >= rise + fall) return 0;
  return t < rise ? t / rise : (1 - (t - rise) / fall) ** 2;
}

/** Eased 0 -> 1 -> 0 over a stretch `u` = 0..1, holding in between. */
export function hold(u: number, edge = 0.18): number {
  return smooth(u / edge) * smooth((1 - u) / edge);
}

/** Steady pseudo-random number 0..1 for the n-th habit of a unit. */
export function chance(n: number, seed: number): number {
  const v = Math.abs(Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453);
  return v - Math.floor(v);
}

const column = new Float64Array(3);

/** A direction of the ground seen from the end of a leg with these angles. */
function underLeg(x: number, y: number, z: number, thigh: PartPose, shin: PartPose): void {
  let c = Math.cos(thigh.rx);
  let s = Math.sin(thigh.rx);
  const y1 = y * c + z * s;
  const z1 = z * c - y * s;
  c = Math.cos(thigh.rz);
  s = Math.sin(thigh.rz);
  const y2 = y1 * c - x * s;
  column[0] = x * c + y1 * s;
  c = Math.cos(shin.rx);
  s = Math.sin(shin.rx);
  column[1] = y2 * c + z1 * s;
  column[2] = z1 * c - y2 * s;
}

/** Put a boot on the ground with this turn and pitch, however the leg above it is spread. */
function level(foot: PartPose, thigh: PartPose, shin: PartPose, turn: number, pitch: number): void {
  const sy = Math.sin(turn);
  const cy = Math.cos(turn);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  underLeg(sy * cp, -sp, cy * cp, thigh, shin);
  foot.ry = Math.atan2(column[0], column[2]);
  foot.rx = Math.asin(Math.max(-1, Math.min(1, -column[1])));
  underLeg(cy, 0, -sy, thigh, shin);
  const side = column[1];
  underLeg(sy * sp, cp, cy * sp, thigh, shin);
  foot.rz = Math.atan2(side, column[1]);
}

/**
 * One leg: runs with `run` = 1, stands at `ahead` with `run` = 0, and picks its feet up while turning on the spot (`shuffle`).
 * The heel lands, the sole lies flat, then the boot rolls over its tip, which stays where it stands. Set thigh.rz before the call.
 */
export function bootStep(
  solve: LegSolver, p: Poses, thigh: PartPose, shin: PartPose, foot: PartPose, gait: Gait,
  stride: number, offset: number, run: number, shuffle: number, hipY: number, ahead: number, toeOut: number, heelUp = 0,
): void {
  const { cycle, stance, push, land, ankle } = gait;
  const c = stride / cycle + offset;
  const t = c - Math.floor(c);
  let pitch: number;
  if (t < stance * 0.22) pitch = land * (1 - t / (stance * 0.22));
  else if (t < stance) pitch = push * smooth((t - stance * 0.45) / (stance * 0.55));
  else {
    const u = (t - stance) / (1 - stance);
    pitch = u < 0.25 ? push * (1 + 0.35 * smooth(u / 0.25)) : lerp(push * 1.35, land, smooth((u - 0.25) / 0.65));
  }
  pitch = pitch * run + heelUp;
  const pivot = pitch > 0 ? gait.tip : -gait.heel;
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);
  const { match } = gait;
  const reach = stance + 2 * match;
  const u = clamp01((t - stance - match) / (1 - reach));
  const split = Math.sin(u * TAU) ** 2 * (u < 0.5 ? u - 1 : u);
  const lift = footLift(stride, cycle, offset, stance);
  const up = ankle * (cos - 1) + pivot * sin + lift * (gait.lift * run + 0.045 * shuffle);
  const forward = (footAhead(stride, cycle, offset + match, reach) + split * gait.split) * run + ankle * sin + pivot * (1 - cos) + ahead;
  solve(p, up - hipY, forward, pitch);
  level(foot, thigh, shin, toeOut, pitch);
}
