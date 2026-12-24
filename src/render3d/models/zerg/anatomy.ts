import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Euler, Matrix4, Vector3 } from 'three';
import {
  clamp01, Detail, noise3, S, sculpt, sheet, smooth, stepCycle, tint,
  type ModelBuilder, type PartPose, type Placement, type Poses, type Sculpt, type SculptOptions, type Sdf, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';

/**
 * Shared anatomy for the swarm: overlapping shell plates, muscled limbs with painted gradients, jointed
 * insect legs and the burrow motion. Everything returns a `Sculpt`, so colour can change across a shape.
 */

/** Polished bone. The stone micro-detail would score panel lines across a blade, so this has none. */
export const BONE: Surface = tint(S.bone, S.bone.color, { detail: Detail.None });
/** Horn colour for plate rims; keeps the shell texture running to the edge. */
export const HORN: Surface = tint(S.bone, S.bone.color, { detail: Detail.Chitin });

/** Blend two surfaces; `t` = 0 gives `a`. */
export function mix(a: Surface, b: Surface, t: number): Surface {
  const k = clamp01(t);
  if (k <= 0) return a;
  if (k >= 1) return b;
  const channel = (shift: number): number => {
    const from = (a.color >> shift) & 255;
    return Math.round(from + (((b.color >> shift) & 255) - from) * k) << shift;
  };
  const between = (from = 0, to = 0): number => from + (to - from) * k;
  return {
    color: channel(16) | channel(8) | channel(0),
    metal: between(a.metal, b.metal),
    rough: between(a.rough, b.rough),
    glow: between(a.glow, b.glow),
    team: between(a.team, b.team),
    detail: (k < 0.5 ? a : b).detail,
  };
}

function wrap(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

export interface ShellOptions {
  /** Half width at the front, middle and back. */
  width: readonly [number, number, number];
  /** Length from front to back. */
  length: number;
  /** Rise of the arch above its rim. */
  height: number;
  /** How far the arch wraps, in radians from the crown (about 1.5 is a half pipe). */
  wrap?: number;
  /** Height of the keel along the spine. */
  keel?: number;
  /** How far the rear edge comes to a point. */
  point?: number;
  /** Upward flick of the rear edge. */
  flare?: number;
  thickness?: number;
  /** Rows of teeth along the side and rear edges. */
  serrate?: number;
  /** Subdivisions across and along. */
  grid?: readonly [number, number];
  /** Depth of the growth lines that run across the plate; needs about 4 rows of grid per line. */
  growth?: number;
  /** Number of growth lines (default 3). */
  lines?: number;
}

/** Arched armour plate with a rolled rim, centred on x = 0, front edge at z = 0 and running toward -Z. */
export function shell(o: ShellOptions, base: Surface, rim: Surface, spine: Surface = base): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid ?? [10, 6];
  const theta = o.wrap ?? 1.25;
  const thickness = o.thickness ?? 0.018;
  const at = (u: number, v: number): Vector3 => {
    const w0 = o.width[0] * (1 - v) * (1 - v) + 2 * o.width[1] * 1.35 * v * (1 - v) + o.width[2] * v * v;
    const tooth = o.serrate ? o.serrate * Math.abs(Math.sin(v * Math.PI * 3)) * Math.abs(u) ** 6 : 0;
    const half = w0 + tooth;
    const crown = 0.55 + 0.45 * Math.sin(Math.min(1, v * 1.25 + 0.2) * Math.PI * 0.5);
    const a = u * theta;
    // Each growth line steps down toward the rear, like stacked lamellae
    const line = v * (o.lines ?? 3);
    const step = o.growth ? o.growth * ((line - Math.floor(line)) ** 2 - 0.35) * Math.min(1, v * 6) * Math.min(1, (1 - v) * 6) : 0;
    return new Vector3(
      (half * Math.sin(a)) / Math.sin(Math.min(theta, Math.PI / 2)),
      (o.height * crown * (Math.cos(a) - Math.cos(theta))) / (1 - Math.cos(theta))
        + (o.keel ?? 0) * Math.exp(-((u * 5) ** 2)) * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.55) + (o.flare ?? 0) * v * v + step,
      -o.length * v - (o.point ?? 0) * (1 - Math.abs(u) ** 1.4) * v * v,
    );
  };
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const paintAt = (u: number, v: number): Surface => {
    const edge = Math.max(Math.abs(u) ** 1.3, v);
    return mix(mix(spine, base, (Math.abs(u) - 0.18) * 3.6), rim, (edge - 0.72) * 3.2);
  };
  const top: Vector3[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const p = at(u, j / nv);
      top.push(p);
      positions.push(p.x, p.y, p.z);
      surfaces.push(paintAt(u, j / nv));
    }
  }
  const row = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  // Rolled lip along the sides and the rear: drop by the thickness, then tuck under
  const loop: number[] = [];
  for (let j = 0; j <= nv; j++) loop.push(j * row);
  for (let i = 1; i <= nu; i++) loop.push(nv * row + i);
  for (let j = nv - 1; j >= 0; j--) loop.push(j * row + nu);
  const first = positions.length / 3;
  const centre = new Vector3(0, 0, -o.length * 0.45);
  const under = mix(rim, S.claw, 0.55);
  for (const k of loop) {
    const p = top[k];
    const inward = centre.clone().sub(p).setY(0).normalize();
    positions.push(p.x, p.y, p.z);
    positions.push(p.x + inward.x * thickness * 0.4, p.y - thickness, p.z + inward.z * thickness * 0.4);
    positions.push(p.x + inward.x * thickness * 4, p.y - thickness * 0.9, p.z + inward.z * thickness * 4);
    surfaces.push(rim, mix(rim, under, 0.5), under);
  }
  for (let i = 0; i < loop.length - 1; i++) {
    const a = first + i * 3;
    for (let k = 0; k < 2; k++) indices.push(a + k, a + 3 + k, a + 1 + k, a + 3 + k, a + 4 + k, a + 1 + k);
  }
  return wrap(positions, indices, surfaces);
}

/** Placement that lays a `shell` at `at` so it runs along `run` with its crown toward `up`. For plates on limbs. */
export function lay(at: Vec3, run: Vec3, up: Vec3): Placement {
  const z = new Vector3(...run).normalize().negate();
  const x = new Vector3(...up).cross(z).normalize();
  const e = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z), 'YXZ');
  return { at, rot: [e.x, e.y, e.z] };
}

export interface TubeOptions {
  segments?: number;
  steps?: number;
  /** Direction the cross-section is squashed along, with the squash factor. Makes blades and fins. */
  flat?: { axis: Vec3; amount: number };
  /** Radius multiplier by length (0..1) and angle around, for muscle bellies, knuckles and ribs. */
  relief?: (t: number, angle: number) => number;
}

/** Limb, horn, blade or tentacle through `points` with a radius per point and paint by length (0..1). */
export function tube(
  points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, paint: Surface | ((t: number, angle: number) => Surface), options: TubeOptions = {},
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const segments = options.segments ?? 7;
  const steps = options.steps ?? Math.max(4, (points.length - 1) * 3);
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const p0 = curve.points[0];
  const axis = options.flat ? new Vector3(...options.flat.axis)
    : curve.points[1].clone().sub(p0).cross(curve.points[curve.points.length - 1].clone().sub(p0));
  if (axis.lengthSq() < 1e-7) axis.set(1, 0.13, 0.07);
  const squash = options.flat?.amount ?? 1;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const surfaceAt = (t: number, angle = 0): Surface => (typeof paint === 'function' ? paint(t, angle) : paint);
  // Micro-detail is an index, so it must not blend across a ring: split the ring where it changes
  const splits: Array<readonly [number, number]> = [];
  const starts: number[] = [];
  const ends: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const b = axis.clone().addScaledVector(tangent, -tangent.dot(axis)).normalize();
    const n = tangent.clone().cross(b);
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    // Points taper steadily; easing the last span would pinch them into needles
    const pointed = k === radii.length - 2 && radii[k + 1] < radii[k] * 0.12;
    const r = Math.max(0.0008, radii[k] + (radii[k + 1] - radii[k]) * (pointed ? (f - k) ** 1.35 : smooth(f - k)));
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const bulge = options.relief ? r * options.relief(t, a) : r;
      const x = Math.cos(a) * bulge;
      const y = Math.sin(a) * bulge * squash;
      positions.push(c.x + n.x * x + b.x * y, c.y + n.y * x + b.y * y, c.z + n.z * x + b.z * y);
      surfaces.push(surfaceAt(t, a));
    }
    const ring = positions.length / 3 - segments;
    ends.push(ring);
    const next = surfaceAt(Math.min(1, (i + 1) / steps)).detail;
    if (i < steps && next !== surfaces[ring].detail) {
      for (let s = 0; s < segments; s++) {
        const k = (ring + s) * 3;
        positions.push(positions[k], positions[k + 1], positions[k + 2]);
        surfaces.push({ ...surfaces[ring + s], detail: next });
        splits.push([ring + s, ring + segments + s]);
      }
      starts.push(ring + segments);
    } else starts.push(ring);
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segments; s++) {
      const s1 = (s + 1) % segments;
      const a = starts[i] + s;
      const b = starts[i] + s1;
      const c = ends[i + 1] + s;
      const d = ends[i + 1] + s1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const end = curve.points[curve.points.length - 1];
  positions.push(end.x, end.y, end.z);
  surfaces.push(surfaceAt(1));
  const cap = positions.length / 3 - 1;
  for (let s = 0; s < segments; s++) indices.push(cap, ends[steps] + ((s + 1) % segments), ends[steps] + s);
  const result = wrap(positions, indices, surfaces);
  const normals = result.geometry.getAttribute('normal');
  for (const [a, b] of splits) {
    const x = normals.getX(a) + normals.getX(b);
    const y = normals.getY(a) + normals.getY(b);
    const z = normals.getZ(a) + normals.getZ(b);
    const length = Math.hypot(x, y, z) || 1;
    normals.setXYZ(a, x / length, y / length, z / length);
    normals.setXYZ(b, x / length, y / length, z / length);
  }
  return result;
}

export interface BladeOptions {
  /** Direction across the flat of the blade. */
  across: Vec3;
  /** Thickness relative to the width. */
  flat?: number;
  /** Side the cutting edge faces; teeth and the pale edge sit there. */
  edge: Vec3;
  teeth?: number;
  toothLength?: number;
  segments?: number;
  steps?: number;
}

/** Natural blade: flattened, dark along the back, pale along the cutting edge, with hooked teeth. */
export function blade(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, back: Surface, edge: Surface, o: BladeOptions): Sculpt[] {
  // Micro-detail must not change around a ring, so the whole blade takes the edge's
  const spine = tint(back, back.color, { detail: edge.detail });
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const across = new Vector3(...o.across).normalize();
  const toward = new Vector3(...o.edge);
  const sideAt = (t: number): Vector3 => {
    const tangent = curve.getTangent(t);
    const flatAxis = across.clone().addScaledVector(tangent, -tangent.dot(across)).normalize();
    const n = tangent.cross(flatAxis);
    return n.dot(toward) < 0 ? n.negate() : n;
  };
  // Angle 0 of the ring points along tangent x across; find which side the edge is on
  const start = curve.getTangent(0.5);
  const axis = across.clone().addScaledVector(start, -start.dot(across)).normalize();
  const sign = start.cross(axis).dot(toward) < 0 ? -1 : 1;
  const out: Sculpt[] = [tube(points, radii, (t, a) => mix(spine, edge, Math.cos(a) * sign * 1.1 + t * 1.5 - 0.35), {
    segments: o.segments ?? 8, steps: o.steps ?? 10, flat: { axis: o.across, amount: o.flat ?? 0.35 },
    // Drawn out to a keen edge on one side, rounded on the other
    relief: (_t, a) => 1 + 0.3 * Math.max(0, Math.cos(a) * sign) ** 3,
  })];
  const teeth = o.teeth ?? 0;
  for (let i = 0; i < teeth; i++) {
    const t = 0.24 + (i / Math.max(1, teeth)) * 0.56;
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
    const p = curve.getPoint(t);
    const side = sideAt(t);
    const along = curve.getTangent(t);
    const length = (o.toothLength ?? 0.03) * (1 - 0.45 * (i / Math.max(1, teeth)));
    const at = (out_: number, forward: number): Vec3 => [
      p.x + side.x * out_ + along.x * forward, p.y + side.y * out_ + along.y * forward, p.z + side.z * out_ + along.z * forward];
    out.push(spike([at(r * 0.55, 0), at(r * 1.05 + length * 0.45, length * 0.12), at(r * 1.05 + length, length * 0.6)], r * 0.46, edge, edge, 4));
  }
  return out;
}

/** Tapering spike that fades from `root` to `tip`. */
export function spike(points: ReadonlyArray<Vec3>, radius: number, root: Surface, tip: Surface, segments = 6): Sculpt {
  return tube(points, [radius, radius * 0.72, radius * 0.04], (t) => mix(root, tip, t * 1.3 - 0.1), { segments, steps: points.length > 2 ? 5 : 2 });
}

/**
 * Membrane between a leading and a trailing edge, both running root to tip, scalloped between `fingers`
 * and braced by veins. Smooth outlines keep it from looking like a cut-out.
 */
export function membrane(lead: ReadonlyArray<Vec3>, trail: ReadonlyArray<Vec3>, root: Surface, tip: Surface, fingers = 3, scallop = 0.25): Sculpt[] {
  const sample = (points: ReadonlyArray<Vec3>, n: number): Vector3[] =>
    new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal').getPoints(n - 1);
  const n = fingers * 4 + 1;
  const across = 3;
  const a = sample(lead, n);
  const c = sample(trail, n).map((p, i) => p.lerp(a[i], scallop * Math.abs(Math.sin((i / (n - 1)) * fingers * Math.PI))));
  const list = (v: Vector3[]): Vec3[] => v.map((p) => [p.x, p.y, p.z]);
  const geometry = sheet(list(a), list(c), 0.008, across);
  const surfaces: Surface[] = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < n; i++) for (let j = 0; j <= across; j++) surfaces.push(mix(root, tip, (i / (n - 1)) * 0.7 + (j / across) * 0.5));
  }
  const thick = a[0].distanceTo(a[n - 1]) * 0.045;
  const out: Sculpt[] = [{ geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) }];
  out.push(tube(lead, [thick, thick * 0.75, thick * 0.1], root, { segments: 5, steps: 6 }));
  for (let f = 1; f < fingers; f++) {
    const i = f * 4;
    const from = a[Math.max(0, i - 3)];
    out.push(tube([[from.x, from.y, from.z], [c[i].x, c[i].y, c[i].z]], [thick * 0.55, thick * 0.12], root, { segments: 4, steps: 2 }));
  }
  return out;
}

export interface LegStyle {
  /** Hip, knee and foot in model space for the +X side. */
  hip: Vec3;
  knee: Vec3;
  foot: Vec3;
  /** Radius at the hip, knee and ankle. */
  radii: readonly [number, number, number];
  flesh: Surface;
  shell: Surface;
  claw: Surface;
  /** Extra height of the spur above the knee. */
  spur?: number;
  toes?: number;
}

export interface SegmentedOptions {
  min: Vec3;
  max: Vec3;
  cell: number;
  paint: SculptOptions['paint'];
}

/**
 * Mesh one long body along Z as a run of parts, front to back, that bend into each other without seams.
 * `cuts` are the Z positions between neighbouring parts, descending.
 */
export function segmented(b: ModelBuilder, parts: ReadonlyArray<string>, cuts: ReadonlyArray<number>, sdf: Sdf, o: SegmentedOptions): void {
  const { cell } = o;
  const snap = (z: number): number => o.min[2] + Math.round((z - o.min[2]) / cell) * cell;
  const edges = [snap(o.max[2] + cell), ...cuts.map(snap), o.min[2]];
  parts.forEach((part, i) => {
    const from = edges[i + 1];
    const to = edges[i];
    const piece = sculpt(sdf, { min: [o.min[0], o.min[1], from], max: [o.max[0], o.max[1], to - 1e-5], cell, paint: o.paint });
    const next = parts[i + 1];
    b.addSculpt(part, piece, {}, next ? { skin: { part: next, weight: (_x, _y, z) => smooth(1 - (z - from - cell) / ((to - from) * 0.75)) } } : {});
  });
}

/** Two parts (`upper`, `lower`) that make a muscled, armoured walking limb on the given side. */
export function leg(b: ModelBuilder, upper: string, lower: string, parent: string, side: 1 | -1, o: LegStyle): void {
  const flip = (v: Vec3): Vec3 => [v[0] * side, v[1], v[2]];
  const hip = flip(o.hip);
  const knee = flip(o.knee);
  const foot = flip(o.foot);
  const [r0, r1, r2] = o.radii;
  b.part(upper, hip, parent).part(lower, knee, upper);
  const mid: Vec3 = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2 + r0 * 0.5, (hip[2] + knee[2]) / 2];
  b.addSculpt(upper, tube([hip, mid, knee], [r0, r0 * 1.12, r1], (t) => mix(o.flesh, o.shell, t * 1.6 - 0.8), { segments: 8, steps: 5 }));
  // Armour ridge over the thigh that ends in a spur past the knee
  const spur = o.spur ?? r1 * 2;
  const out = Math.hypot(knee[0] - hip[0], knee[2] - hip[2]) || 1;
  const dx = (knee[0] - hip[0]) / out;
  const dz = (knee[2] - hip[2]) / out;
  b.addSculpt(upper, tube(
    [[mid[0] - dx * r0, mid[1] + r0 * 0.5, mid[2] - dz * r0], [knee[0], knee[1] + r1 * 0.75, knee[2]], [knee[0] + dx * spur * 0.55, knee[1] + spur, knee[2] + dz * spur * 0.55]],
    [r0 * 0.75, r1 * 0.95, 0.001], (t) => mix(o.shell, o.claw, t * 2 - 1), { segments: 7, steps: 5 }));
  const shin: Vec3 = [knee[0] * 0.45 + foot[0] * 0.55 + dx * r1 * 0.9, (knee[1] + foot[1]) / 2, knee[2] * 0.45 + foot[2] * 0.55 + dz * r1 * 0.9];
  b.addSculpt(lower, tube([knee, shin, foot], [r1 * 0.95, r1 * 0.9, r2], (t) => mix(o.shell, o.claw, t * 1.5 - 0.3), { segments: 7, steps: 5 }));
  const toes = o.toes ?? 3;
  const heading = Math.atan2(foot[0] * 0.55, foot[2] + 0.12);
  for (let i = 0; i < toes; i++) {
    const a = heading + (toes > 1 ? (i / (toes - 1) - 0.5) * 1.7 : 0);
    const reach = r2 * 5.5;
    b.addSculpt(lower, spike([[foot[0], foot[1] + r2 * 0.6, foot[2]], [foot[0] + Math.sin(a) * reach * 0.55, foot[1] + r2 * 0.9, foot[2] + Math.cos(a) * reach * 0.55],
      [foot[0] + Math.sin(a) * reach, 0.003, foot[2] + Math.cos(a) * reach]], r2 * 0.85, o.claw, o.claw, 5));
  }
}

/** Crawling step for a `leg` pair of parts. `reach` is the yaw amplitude, `raise` the roll at mid-swing. */
export function crawl(upper: PartPose, lower: PartPose, side: number, phase: number, amount: number, reach: number, raise: number, stance = 0.55): void {
  const t = phase - Math.floor(phase);
  const swinging = t >= stance;
  const u = swinging ? (t - stance) / (1 - stance) : t / stance;
  const swing = swinging ? -1 + smooth(u) * 2 : 1 - u * 2;
  const lift = swinging ? Math.sin(u * Math.PI) : 0;
  upper.ry -= swing * reach * side * amount;
  upper.rz += lift * raise * side * amount;
  lower.rz -= lift * raise * 0.55 * side * amount;
}

/** Rest pose of a two-part leg in model space, for its own side (mirror X for the left and right leg). */
export interface LegRest { hip: Vec3; knee: Vec3; foot: Vec3 }

const goal = { x: 0, y: 0, z: 0 };

/** Bring `goal` from the space around a moved part into the part's own rest space. */
function intoPart(pose: PartPose, pivot: Vec3): void {
  const x = goal.x - pivot[0] - pose.x;
  const y = goal.y - pivot[1] - pose.y;
  const z = goal.z - pivot[2] - pose.z;
  // Undo yaw, pitch, roll in turn
  const cy = Math.cos(pose.ry); const sy = Math.sin(pose.ry);
  const x1 = cy * x - sy * z;
  const z1 = sy * x + cy * z;
  const cx = Math.cos(pose.rx); const sx = Math.sin(pose.rx);
  const y2 = cx * y + sx * z1;
  const z2 = -sx * y + cx * z1;
  const cz = Math.cos(pose.rz); const sz = Math.sin(pose.rz);
  goal.x = cz * x1 + sz * y2 + pivot[0];
  goal.y = -sz * x1 + cz * y2 + pivot[1];
  goal.z = z2 + pivot[2];
}

/** Pose = yaw by `turn` after a rotation by `angle` in the upright plane that faces azimuth (`sin`, `cos`). */
function tilt(pose: PartPose, angle: number, sin: number, cos: number, turn: number): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  // Rotation about (-cos, 0, sin), as the Euler angles of PartPose
  pose.rx = -Math.asin(Math.max(-1, Math.min(1, cos * s)));
  pose.rz = Math.atan2(sin * s, c);
  pose.ry = Math.atan2(-cos * sin * k, c + sin * sin * k) + turn;
}

/**
 * Planted version of `crawl` and `pace` for any two-part leg, splayed or upright. Puts the foot `ahead` (+Z), `up` and `out` (+X) tiles
 * from its resting place on the ground, whatever the body does: pass the parts the hip hangs from, outermost first, with their pivots,
 * after posing them. Feed `ahead` and `up` from `footAhead` and `footLift`. Overwrites the leg's rotation; add extra motion afterwards.
 */
export function plant(
  upper: PartPose, lower: PartPose, rest: LegRest, ahead: number, up: number, out = 0,
  body?: PartPose, bodyPivot?: Vec3, inner?: PartPose, innerPivot?: Vec3,
): void {
  const { hip, knee, foot } = rest;
  goal.x = foot[0] + out;
  goal.y = foot[1] + up;
  goal.z = foot[2] + ahead;
  if (body && bodyPivot) intoPart(body, bodyPivot);
  if (inner && innerPivot) intoPart(inner, innerPivot);
  // Work in the upright plane through hip and foot; what the knee sticks out of it never changes
  const fx = foot[0] - hip[0];
  const fz = foot[2] - hip[2];
  const fu = Math.hypot(fx, fz) || 1e-6;
  const sin = fx / fu;
  const cos = fz / fu;
  const fv = foot[1] - hip[1];
  const ku = (knee[0] - hip[0]) * sin + (knee[2] - hip[2]) * cos;
  const kv = knee[1] - hip[1];
  const gx = goal.x - hip[0];
  const gz = goal.z - hip[2];
  // Signed distance along the plane, so a foot that passes under the hip does not spin the leg round
  let turn = Math.atan2(gx, gz) - Math.atan2(fx, fz);
  turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
  let gu = Math.hypot(gx, gz);
  if (Math.abs(turn) > Math.PI / 2) { turn -= Math.sign(turn) * Math.PI; gu = -gu; }
  const gv = goal.y - hip[1];
  const thigh = Math.hypot(ku, kv);
  const shin = Math.hypot(fu - ku, fv - kv);
  const reach = Math.max(Math.abs(thigh - shin) + 1e-4, Math.min(thigh + shin - 1e-4, Math.hypot(gu, gv)));
  const bend = Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach))));
  const side = ku * fv - kv * fu > 0 ? -1 : 1;
  const toFoot = Math.atan2(gv, gu);
  const upperAngle = toFoot + side * bend;
  const lowerAngle = Math.atan2(Math.sin(toFoot) * reach - Math.sin(upperAngle) * thigh, Math.cos(toFoot) * reach - Math.cos(upperAngle) * thigh);
  const first = upperAngle - Math.atan2(kv, ku);
  tilt(upper, first, sin, cos, turn);
  tilt(lower, lowerAngle - Math.atan2(fv - kv, fu - ku) - first, sin, cos, 0);
}

/**
 * Same as `plant`, for upright runners: the leg swings fore and aft and leans aside, but never turns about its own length, so the toes
 * keep pointing ahead and do not twist on the ground when the foot passes under the hip.
 */
export function plantStraight(
  upper: PartPose, lower: PartPose, rest: LegRest, ahead: number, up: number, out: number,
  body: PartPose, bodyPivot: Vec3, inner?: PartPose, innerPivot?: Vec3,
): void {
  const { hip, knee, foot } = rest;
  goal.x = foot[0] + out;
  goal.y = foot[1] + up;
  goal.z = foot[2] + ahead;
  intoPart(body, bodyPivot);
  if (inner && innerPivot) intoPart(inner, innerPivot);
  const x = goal.x - hip[0];
  const y = goal.y - hip[1];
  const z = goal.z - hip[2];
  const aside = foot[0] - hip[0];
  const thigh = Math.hypot(knee[1] - hip[1], knee[2] - hip[2]);
  const shin = Math.hypot(foot[1] - knee[1], foot[2] - knee[2]);
  const thighAt = Math.atan2(knee[2] - hip[2], knee[1] - hip[1]);
  const shinAt = Math.atan2(foot[2] - knee[2], foot[1] - knee[1]);
  const whole = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  // Bend of the knee from the distance hip to foot, seen from the side
  const fold = whole(shinAt - thighAt);
  const far = Math.max((thigh - shin) ** 2 + 1e-6, Math.min((thigh + shin) ** 2 * 0.998, x * x + y * y + z * z - aside * aside));
  lower.rx = Math.sign(fold) * Math.acos((far - thigh * thigh - shin * shin) / (2 * thigh * shin)) - fold;
  lower.ry = lower.rz = 0;
  const down = thigh * Math.cos(thighAt) + shin * Math.cos(shinAt + lower.rx);
  const front = thigh * Math.sin(thighAt) + shin * Math.sin(shinAt + lower.rx);
  // Then lean aside, and last swing to the place
  upper.rz = whole(-Math.acos(Math.max(-1, Math.min(1, x / Math.hypot(aside, down)))) - Math.atan2(down, aside));
  upper.rx = whole(Math.atan2(z, y) - Math.atan2(front, aside * Math.sin(upper.rz) + down * Math.cos(upper.rz)));
  upper.ry = 0;
}

/** Fore-and-aft step for upright legs that swing under the body. */
export function pace(upper: PartPose, lower: PartPose, phase: number, amount: number, reach: number, bend: number, stance = 0.6): number {
  const c = stepCycle(phase, stance);
  upper.rx -= c.swing * reach * amount;
  lower.rx += (c.lift * bend + Math.max(0, -c.swing) * bend * 0.15) * amount;
  return c.lift;
}

const SOIL: Surface = { color: 0x8a6c58, metal: 0, rough: 0.95, detail: Detail.None };
const SOIL_DARK: Surface = tint(SOIL, 0x57443f);

/**
 * Adds the part `mound`: broken earth pushed up around a burrowed body. It rests under the ground so it
 * never shades the live pose; `burrow` lifts it.
 */
export function mound(b: ModelBuilder, radius: number, height: number): void {
  b.part('mound', [0, MOUND_REST, 0]);
  // A crater rim: the shell of the hidden body shows in the middle
  const heap: Sdf = (x, y, z) => {
    const r = Math.hypot(x, z) / radius;
    const clods = noise3((x * 4.5) / radius + 5, 3, (z * 4.5) / radius) * 0.5 + noise3((x * 9) / radius, 9, (z * 9) / radius) * 0.22;
    const ring = Math.exp(-(((r - 0.74) / 0.27) ** 2)) + (r < 0.74 ? 0.16 : 0);
    const top = height * (ring * (0.8 + clods) - Math.max(0, r - 0.9) * 2.4);
    return (y - top) * 0.7;
  };
  b.addSculpt('mound', sculpt((x, y, z) => Math.max(heap(x, y, z), -y - height * 0.15), {
    min: [-radius * 1.3, -height * 0.3, -radius * 1.3], max: [radius * 1.3, height * 1.8, radius * 1.3], cell: radius / 7.5,
    paint: (x, y, z) => mix(SOIL_DARK, SOIL, (y / height) * 0.9 + noise3((x * 8) / radius, 2, (z * 8) / radius) * 0.7), occlusion: 0,
  }), { at: [0, MOUND_REST, 0] });
}
const MOUND_REST = -0.12;

/** Sink the root part by `depth`, thrashing on the way down, and raise the mound. */
export function burrow(p: Poses, root: PartPose, alt: number, time: number, depth: number): number {
  const down = smooth(alt);
  const thrash = Math.sin(Math.min(1, alt) * Math.PI);
  root.y -= depth * down;
  root.rz += Math.sin(time * 26) * 0.12 * thrash;
  root.ry += Math.sin(time * 19) * 0.16 * thrash;
  const rise = smooth(alt * 1.6);
  p.mound.y = -MOUND_REST;
  p.mound.sx = p.mound.sz = rise;
  p.mound.sy = rise * (1 + thrash * 0.6);
  return down;
}
