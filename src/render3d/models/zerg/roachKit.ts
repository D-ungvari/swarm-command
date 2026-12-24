import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import {
  clamp01, Detail, footAhead, footLift, noise3, S, smooth, tint,
  type AnimState, type ModelBuilder, type PartPose, type Poses, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { mix } from './anatomy';

/**
 * Body parts shared by the roach and the ravager that grows out of it: lofted limbs and horns whose cross-section can
 * change along the way, thick shell plates described by a function, hoofed legs and the solver that keeps those hooves planted.
 */

/** Near-black horn with a cold sheen: spines, hooves, knee spikes. */
export const TALON = tint(S.claw, 0x26242c);
export const TALON_EDGE = tint(S.claw, 0x7f8494, { rough: 0.38 });

type PaintAt = Surface | ((a: number, b: number) => Surface);
const paintOf = (paint: PaintAt, a: number, b: number): Surface => (typeof paint === 'function' ? paint(a, b) : paint);

/** Repeating ramp in 0..1 that rises slowly and drops at once: overlapping rings. */
export function saw(v: number): number { return v - Math.floor(v); }

/** Give triangles whose corners disagree on micro-detail their own vertices; the shader reads it as an index. */
function finish(positions: number[], indices: number[], surfaces: Surface[], occlusion: number[], edge?: number[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const raw = new BufferGeometry();
  raw.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  const normals = Array.from(raw.getAttribute('normal').array);
  const twins = new Map<number, number>();
  const kind = (i: number): number => surfaces[i].detail ?? Detail.None;
  for (let t = 0; t < indices.length; t += 3) {
    const top = Math.max(kind(indices[t]), kind(indices[t + 1]), kind(indices[t + 2]));
    for (let k = t; k < t + 3; k++) {
      const i = indices[k];
      if (kind(i) === top) continue;
      const key = i * 8 + top;
      let twin = twins.get(key);
      if (twin === undefined) {
        twin = surfaces.length;
        twins.set(key, twin);
        positions.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
        normals.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]);
        surfaces.push({ ...surfaces[i], detail: top });
        occlusion.push(occlusion[i]);
        edge?.push(edge[i]);
      }
      indices[k] = twin;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  if (edge) geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(indices);
  return { geometry, surfaces, occlusion: new Float32Array(occlusion) };
}

export interface LoftOptions {
  segments: number;
  steps: number;
  /** Which way angle 0 of the cross-section points. */
  up?: Vec3;
  /** Cross-section offset at length `t` and angle `a`, along `up` and to its side. */
  shape: (t: number, a: number) => readonly [number, number];
  paint: PaintAt;
  /** Extra darkening of grooves, 1 = open. */
  cavity?: (t: number, a: number) => number;
  /** Move rings along the path: below 1 crowds them toward the end. */
  ease?: number;
}

/** Sweep a cross-section along a smooth path. */
export function loft(path: ReadonlyArray<Vec3>, o: LoftOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const curve = new CatmullRomCurve3(path.map((p) => new Vector3(...p)), false, 'centripetal');
  const up = new Vector3(...(o.up ?? [0, 1, 0]));
  const { segments, steps } = o;
  const positions: number[] = [];
  const indices: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const c = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) ** (o.ease ?? 1);
    curve.getPoint(t, c);
    const tangent = curve.getTangent(t);
    const n = up.clone().addScaledVector(tangent, -tangent.dot(up)).normalize();
    const b = tangent.clone().cross(n);
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const [x, y] = o.shape(t, a);
      positions.push(c.x + n.x * x + b.x * y, c.y + n.y * x + b.y * y, c.z + n.z * x + b.z * y);
      surfaces.push(paintOf(o.paint, t, a));
      occlusion.push(o.cavity ? o.cavity(t, a) : 1);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segments; s++) {
      const a = i * segments + s;
      const b = i * segments + ((s + 1) % segments);
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  for (const t of [0, 1]) {
    curve.getPoint(t, c);
    const cap = positions.length / 3;
    positions.push(c.x, c.y, c.z);
    surfaces.push(paintOf(o.paint, t, 0));
    occlusion.push(o.cavity ? o.cavity(t, 0) : 1);
    for (let s = 0; s < segments; s++) {
      const next = (s + 1) % segments;
      if (t) indices.push(cap, steps * segments + s, steps * segments + next);
      else indices.push(cap, next, s);
    }
  }
  return finish(positions, indices, surfaces, occlusion);
}

/** Round cross-section with a radius that depends on length and angle. */
export const round = (radius: (t: number, a: number) => number) => (t: number, a: number): readonly [number, number] => {
  const r = Math.max(0.0008, radius(t, a));
  return [Math.cos(a) * r, Math.sin(a) * r];
};

/** Straight blend through values spread evenly over 0..1. */
export function through(values: ReadonlyArray<number>, t: number): number {
  const f = clamp01(t) * (values.length - 1);
  const k = Math.min(values.length - 2, Math.floor(f));
  return values[k] + (values[k + 1] - values[k]) * smooth(f - k);
}

/** Ringed horn that breaks out of the shell through a raised collar. */
export function thorn(path: ReadonlyArray<Vec3>, radius: number, collar: Surface, rings = 4, segments = 7, base = TALON, tip = TALON_EDGE): Sculpt {
  return loft(path, {
    segments, steps: rings + 2, ease: 0.9, up: [0.13, 0.07, 1],
    shape: round((t) => (t < 0.05 ? radius * 1.3 : radius * (1 - t) ** 0.8 * (1.12 - 0.2 * saw(t * rings)))),
    paint: (t, a) => (t < 0.12 ? collar : mix(base, tip, (t - 0.45) * 0.8 + Math.max(0, Math.cos(a * 3)) * 0.35 * t)),
    cavity: (t) => (t > 0.12 && t < 0.3 ? 0.6 : 1),
  });
}

/** Heavy fluted hoof that ends in one point. */
export function hoof(path: ReadonlyArray<Vec3>, radius: number, tip: Surface = TALON_EDGE, base: Surface = TALON): Sculpt {
  return loft(path, {
    segments: 10, steps: 6, up: [0, 0.2, 1],
    shape: round((t, a) => radius * through([0.72, 1, 0.98, 0.72, 0.4, 0.03], t) * (1 - 0.13 * (0.5 - 0.5 * Math.cos(a * 5)) * Math.min(1, t * 4))),
    paint: (t, a) => mix(base, tip, (0.5 + 0.5 * Math.cos(a * 5)) * (0.2 + t * 0.55) + Math.max(0, t - 0.72) * 1.6),
    cavity: (t) => 0.45 + 0.55 * smooth(t * 3.5),
  });
}

export interface PlateOptions {
  /** Top surface; `u` runs -1..1 from right to left (+X), `v` 0..1 from front to back. */
  at: (u: number, v: number) => readonly [number, number, number];
  grid: readonly [number, number];
  thickness: number;
  /** Thins the plate out toward a tip; multiplies the thickness. */
  thin?: (u: number, v: number) => number;
  paint: PaintAt;
  rim: Surface;
  cavity?: (u: number, v: number) => number;
  /** Where the crest of a ridge is worn, 0..1. The border always is. */
  worn?: (u: number, v: number) => number;
  /** Underside in this surface, for plates that are seen from below, over the front `lined` part of the plate. */
  lining?: PaintAt;
  lined?: number;
  /** Colour of the inner face just below the border. */
  under?: Surface;
  /** Extra thickness of the underside, for ribs. */
  ribs?: (u: number, v: number) => number;
}

/** Shell plate with real thickness: a chamfer falls away from a hard upper edge. */
export function plating(o: PlateOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = o.grid;
  const row = nu + 1;
  const positions: number[] = [];
  const indices: number[] = [];
  const surfaces: Surface[] = [];
  const occlusion: number[] = [];
  const edges: number[] = [];
  const top: Vector3[] = [];
  const push = (p: Vector3, surface: Surface, open: number, worn = 0): number => {
    positions.push(p.x, p.y, p.z);
    surfaces.push(surface);
    occlusion.push(open);
    edges.push(worn);
    return surfaces.length - 1;
  };
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const v = j / nv;
      const p = new Vector3(...o.at(u, v));
      top.push(p);
      const border = i === 0 || j === 0 || i === nu || j === nv;
      push(p, paintOf(o.paint, u, v), o.cavity ? o.cavity(u, v) : 1, border ? 0.8 : o.worn ? o.worn(u, v) : 0);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const du = new Vector3();
  const dv = new Vector3();
  const normalAt = (i: number, j: number): Vector3 => {
    du.copy(top[j * row + Math.min(nu, i + 1)]).sub(top[j * row + Math.max(0, i - 1)]);
    dv.copy(top[Math.min(nv, j + 1) * row + i]).sub(top[Math.max(0, j - 1) * row + i]);
    return du.clone().cross(dv).normalize();
  };
  // Edge loop, counter-clockwise seen from above
  const loop: Array<[number, number, number, number]> = [];
  for (let i = 0; i < nu; i++) loop.push([i, 0, i, 1]);
  for (let j = 0; j < nv; j++) loop.push([nu, j, nu - 1, j]);
  for (let i = nu; i > 0; i--) loop.push([i, nv, i, nv - 1]);
  for (let j = nv; j > 0; j--) loop.push([0, j, 1, j]);
  const under = o.under ?? mix(o.rim, TALON, 0.5);
  const rings: number[][] = [[], [], [], [], []];
  for (const [i, j, inI, inJ] of loop) {
    const edge = top[j * row + i];
    const n = normalAt(i, j);
    const out = edge.clone().sub(top[inJ * row + inI]).normalize();
    const thick = o.thickness * (o.thin ? o.thin((i / nu) * 2 - 1, j / nv) : 1);
    // Chamfer and side wall have their own vertices, so the shading breaks at both edges
    const lip = edge.clone().addScaledVector(out, thick * 0.42).addScaledVector(n, -thick * 0.42);
    const foot = edge.clone().addScaledVector(out, o.lining ? 0 : thick * 0.2).addScaledVector(n, -thick);
    const light = mix(o.rim, paintOf(o.paint, (i / nu) * 2 - 1, j / nv), 0.35);
    rings[0].push(push(edge, light, 1, 0.7));
    rings[1].push(push(lip, light, 1, 0.7));
    rings[2].push(push(lip, o.rim, 0.95, 0.4));
    rings[3].push(push(foot, mix(o.rim, under, 0.6), 0.65));
    if (!o.lining) rings[4].push(push(edge.clone().addScaledVector(n, -thick * 0.9).addScaledVector(out, -thick * 1.8), under, 0.3));
  }
  for (const r of o.lining ? [0, 2] : [0, 2, 3]) {
    for (let k = 0; k < loop.length; k++) {
      const next = (k + 1) % loop.length;
      indices.push(rings[r][k], rings[r + 1][k], rings[r][next], rings[r][next], rings[r + 1][k], rings[r + 1][next]);
    }
  }
  if (o.lining) {
    const base = surfaces.length;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const edge = i === 0 || j === 0 || i === nu || j === nv;
        const u = (i / nu) * 2 - 1;
        const v = j / nv;
        push(top[j * row + i].clone().addScaledVector(normalAt(i, j), -o.thickness * (o.thin ? o.thin(u, v) : 1) - (edge || !o.ribs ? 0 : o.ribs(u, v))), paintOf(o.lining, u, v), edge ? 0.8 : 0.6);
      }
    }
    for (let j = 0; j < nv * (o.lined ?? 1); j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * row + i;
        indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
  }
  return finish(positions, indices, surfaces, occlusion, edges);
}

export interface GuardOptions {
  from: Vec3;
  to: Vec3;
  /** Side the plate lies on, roughly square to the run. */
  out: Vec3;
  /** Distance from the bone at both ends. */
  r: readonly [number, number];
  /** Half the angle the plate wraps around the limb. */
  wrap: number;
  /** How far the plate bows away from the limb midway. */
  bow?: number;
  thickness: number;
  grid?: readonly [number, number];
  base: Surface;
  rim: Surface;
}

/** Armour plate along a limb: keeled down the middle, blunt where it starts and pointed where it ends. */
export function guard(o: GuardOptions): Sculpt {
  const from = new Vector3(...o.from);
  const run = new Vector3(...o.to).sub(from);
  const along = run.clone().normalize();
  const n = new Vector3(...o.out).addScaledVector(along, -along.dot(new Vector3(...o.out))).normalize();
  const side = along.clone().cross(n);
  const p = new Vector3();
  return plating({
    at: (u, v) => {
      const x = Math.abs(u);
      const a = u * o.wrap * (0.72 + 0.28 * Math.sin(v * Math.PI));
      const radius = o.r[0] + (o.r[1] - o.r[0]) * v;
      const reach = radius * (1 + 0.16 * (1 - x)) + (o.bow ?? 0) * Math.sin(v * Math.PI);
      p.copy(from).addScaledVector(run, v * (1 - 0.3 * x * x * v) + 0.12 * x * x * (1 - v)).addScaledVector(n, Math.cos(a) * reach).addScaledVector(side, Math.sin(a) * reach);
      return [p.x, p.y, p.z];
    },
    grid: o.grid ?? [4, 4], thickness: o.thickness, rim: o.rim, worn: (u) => (Math.abs(u) < 0.1 ? 0.5 : 0),
    paint: (u, v) => mix(o.base, o.rim, Math.max(v - 0.75, Math.abs(u) - 0.8) * 2.5),
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Legs

export interface HoofLegStyle {
  /** Hip and hoof tip in model space for the +X side. */
  hip: Vec3;
  foot: Vec3;
  /** Height of the knee and how far out it sits between hip (0) and hoof (1). */
  knee: number;
  bend: number;
  /** Thickness of the thigh; everything else follows from it. */
  size: number;
  flesh: Surface;
  shell: Surface;
  rim: Surface;
  /** Length of the knee spike and its girth relative to the thigh. */
  spike: number;
  girth?: number;
  tip?: Surface;
  base?: Surface;
}

export interface LegRig {
  upper: string;
  lower: string;
  hip: Vec3;
  foot: Vec3;
  /** Heading of the leg at rest. */
  sin: number;
  cos: number;
  heading: number;
  thigh: number;
  shin: number;
  /** Rest angles above the horizon of thigh and shin. */
  thighAngle: number;
  shinAngle: number;
  phase: number;
}

/** Stout leg: muscled thigh, armoured shin with a flared cuff, and a hoof growing out of it. */
export function hoofLeg(b: ModelBuilder, upper: string, lower: string, parent: string, side: 1 | -1, phase: number, o: HoofLegStyle): LegRig {
  const hip: Vec3 = [o.hip[0] * side, o.hip[1], o.hip[2]];
  const foot: Vec3 = [o.foot[0] * side, o.foot[1], o.foot[2]];
  const reach = Math.hypot(foot[0] - hip[0], foot[2] - hip[2]);
  const dx = (foot[0] - hip[0]) / reach;
  const dz = (foot[2] - hip[2]) / reach;
  const at = (r: number, y: number): Vec3 => [hip[0] + dx * r, y, hip[2] + dz * r];
  const kr = reach * o.bend;
  const knee = at(kr, o.knee);
  b.part(upper, hip, parent).part(lower, knee, upper);
  const { size } = o;
  const h = o.knee - foot[1];

  // Thigh: bare muscle with folds at the hip, narrowing into the joint; a plate lies on its back
  const mid = at(kr * 0.45, (hip[1] + o.knee) / 2 + size * 0.3);
  b.addSculpt(upper, loft([at(-size * 0.7, hip[1] - size * 0.2), mid, knee], {
    segments: 8, steps: 8,
    shape: round((t, a) => size * through([0.95, 1.12, 1.0, 0.72, 0.6], t) * (1 + (t < 0.45 ? 0.07 * Math.cos(t * 8 * Math.PI) : 0) + 0.06 * Math.cos(a * 3 + t * 5))),
    paint: o.flesh,
    cavity: (t, a) => (1 - 0.3 * Math.max(0, -Math.cos(a))) * (t < 0.45 ? 0.8 + 0.2 * Math.cos(t * 8 * Math.PI) : t > 0.85 ? 0.55 : 1),
  }));
  b.addSculpt(upper, guard({
    from: at(kr * 0.1, hip[1] + (o.knee - hip[1]) * 0.1 + size * 0.1), to: at(kr + size * 0.5, o.knee + size * 0.12), out: [-dx * 0.25, 1, -dz * 0.25],
    r: [size * 1.05, size * 0.9], wrap: 1.25, bow: size * 0.22, thickness: size * 0.2, base: o.shell, rim: o.rim,
  }));
  const tip = o.tip ?? TALON_EDGE;
  const base = o.base ?? TALON;
  if (o.spike > 0) {
    b.addSculpt(upper, thorn([at(kr - size * 0.35, o.knee + size * 0.35), at(kr - size * 0.1, o.knee + size * 0.6 + o.spike * 0.5), at(kr + o.spike * 0.35, o.knee + size * 0.5 + o.spike)],
      size * (o.girth ?? 0.42), o.shell, 3, 7, base, tip));
  }

  // Shin guard, flaring into a cuff whose lip rolls in around the hoof
  const cuffAt = at(kr + (reach - kr) * 0.62, foot[1] + h * 0.42);
  const bow = at(kr + (reach - kr) * 0.42 + size * 0.25, foot[1] + h * 0.76);
  b.addSculpt(lower, loft([at(kr - size * 0.1, o.knee + size * 0.15), bow, cuffAt], {
    segments: 8, steps: 6, up: [dx, 0.25, dz],
    shape: round((t, a) => size * through([0.62, 0.78, 0.66, 0.74, 0.95], t) * (t > 0.95 ? 0.74 : 1) * (1 + 0.05 * Math.cos(a * 4 + t * 4))),
    paint: (t) => mix(o.flesh, o.shell, t * 1.3 - 0.3),
    cavity: (t, a) => (t > 0.95 || t < 0.1 ? 0.45 : 1 - 0.25 * Math.max(0, -Math.cos(a))),
  }));
  const face: Vec3 = [dx, 0.45, dz];
  // Three lames down the shin, each tucked under the one above
  const shinAt = (t: number): Vec3 => at(kr - size * 0.05 + (reach - kr) * 0.7 * t + size * 0.15 * t, o.knee + size * 0.35 - (o.knee + size * 0.35 - foot[1] - h * 0.25) * t);
  for (const [t0, t1, r0, r1, wrap] of [[0.5, 1, 0.92, 1.02, 1.2], [0.24, 0.76, 1.0, 1.1, 1.32], [0, 0.46, 0.9, 1.14, 1.2]] as const) {
    b.addSculpt(lower, guard({
      from: shinAt(t0), to: shinAt(t1), out: face, r: [size * r0, size * r1], wrap, bow: size * 0.1, thickness: size * 0.18, grid: [4, 3],
      base: mix(o.shell, TALON, t0 * 0.5), rim: o.rim,
    }));
  }
  b.addSculpt(lower, hoof([at(kr + (reach - kr) * 0.52, foot[1] + h * 0.52), at(kr + (reach - kr) * 0.9 + size * 0.2, foot[1] + h * 0.25), foot], size * 0.92, tip, base));
  // Dewclaws either side
  for (const s of [-1, 1]) {
    const from: Vec3 = [cuffAt[0] - dz * s * size * 0.8, cuffAt[1], cuffAt[2] + dx * s * size * 0.8];
    b.addSculpt(lower, loft([from, [from[0] + (dx - dz * s) * size * 0.55, from[1] - h * 0.12, from[2] + (dz + dx * s) * size * 0.55], [from[0] + (dx - dz * s * 0.4) * size * 0.9, from[1] - h * 0.34, from[2] + (dz + dx * s * 0.4) * size * 0.9]], {
      segments: 4, steps: 3, up: [dx, 0.3, dz], shape: round((t) => size * 0.3 * (1 - t) ** 0.8), paint: (t) => mix(base, tip, t * 1.3 - 0.4),
    }));
  }
  return {
    upper, lower, hip, foot, sin: dx, cos: dz, heading: Math.atan2(dx, dz), phase,
    thigh: Math.hypot(kr, o.knee - hip[1]), shin: Math.hypot(reach - kr, o.knee - foot[1]),
    thighAngle: Math.atan2(o.knee - hip[1], kr), shinAngle: Math.atan2(foot[1] - o.knee, reach - kr),
  };
}

/** Inverse of the body pose set last by `standOn`; one scratch copy serves every unit because animators run one at a time. */
const frame = { m: new Float64Array(9), x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0 };

/** Remember how the body is posed, so that `stand` can keep the hooves where they are on the ground. */
export function standOn(body: PartPose, pivot: Vec3): void {
  const cx = Math.cos(body.rx); const sx = Math.sin(body.rx);
  const cy = Math.cos(body.ry); const sy = Math.sin(body.ry);
  const cz = Math.cos(body.rz); const sz = Math.sin(body.rz);
  const { m } = frame;
  m[0] = cy * cz + sy * sx * sz; m[1] = -cy * sz + sy * sx * cz; m[2] = sy * cx;
  m[3] = cx * sz; m[4] = cx * cz; m[5] = -sx;
  m[6] = -sy * cz + cy * sx * sz; m[7] = sy * sz + cy * sx * cz; m[8] = cy * cx;
  frame.x = pivot[0] + body.x; frame.y = pivot[1] + body.y; frame.z = pivot[2] + body.z;
  frame.px = pivot[0]; frame.py = pivot[1]; frame.pz = pivot[2];
}

/**
 * Pose one leg so that its hoof lands at rest position + step. `planted` blends from riding along with the body (0) to
 * standing on the ground (1); `tuck` draws the hoof up and in.
 */
export function stand(p: Poses, leg: LegRig, planted: number, dx: number, dy: number, dz: number, tuck = 0): void {
  const wx = leg.foot[0] + dx - (leg.foot[0] - leg.hip[0]) * tuck * 0.55;
  const wy = leg.foot[1] + dy + leg.hip[1] * tuck * 0.75;
  const wz = leg.foot[2] + dz - (leg.foot[2] - leg.hip[2]) * tuck * 0.35;
  const { m } = frame;
  const rx = wx - frame.x;
  const ry = wy - frame.y;
  const rz = wz - frame.z;
  const fx = wx + (m[0] * rx + m[3] * ry + m[6] * rz + frame.px - wx) * planted - leg.hip[0];
  const fy = wy + (m[1] * rx + m[4] * ry + m[7] * rz + frame.py - wy) * planted - leg.hip[1];
  const fz = wz + (m[2] * rx + m[5] * ry + m[8] * rz + frame.pz - wz) * planted - leg.hip[2];
  const flat = Math.hypot(fx, fz);
  const { thigh, shin } = leg;
  const far = Math.min((thigh + shin) * 0.999, Math.max(Math.abs(thigh - shin) * 1.02, Math.hypot(flat, fy)));
  const lift = Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + far * far - shin * shin) / (2 * thigh * far))));
  const a = Math.atan2(fy, flat) + lift;
  const b = Math.atan2(Math.sin(a - lift) * far - Math.sin(a) * thigh, Math.cos(a - lift) * far - Math.cos(a) * thigh);
  const up = a - leg.thighAngle;
  tilt(p[leg.upper], leg, up, Math.atan2(fx, fz) - leg.heading);
  tilt(p[leg.lower], leg, b - leg.shinAngle - up, 0);
}

/** Rotate a part upward by `angle` within the leg's own vertical plane, after turning that plane by `yaw`. */
function tilt(pose: PartPose, leg: LegRig, angle: number, yaw: number): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  pose.rx += Math.asin(Math.max(-1, Math.min(1, -s * leg.cos)));
  pose.ry += Math.atan2(-leg.sin, c * leg.cos) + leg.heading + yaw;
  pose.rz += Math.atan2(s * leg.sin, c);
}

/**
 * Walk with all legs. `length` is the ground covered in one cycle; a planted hoof moves back exactly as fast as the body moves on,
 * at any speed. While the body turns on the spot the hooves step around it instead. `spread` moves the front pair apart to brace.
 */
export function walk(
  p: Poses, legs: ReadonlyArray<LegRig>, s: AnimState, length: number, height: number, planted: number, stance = 0.6, spread = 0, raise = 0,
): void {
  const going = Math.min(1, s.move * 2.5);
  const turning = Math.max(-1, Math.min(1, s.turn * 0.8)) * (1 - going);
  const slack = smooth(s.death * 2.3);
  const dug = smooth(s.alt);
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const ahead = footAhead(s.stride, length, leg.phase, stance);
    const lift = footLift(s.stride, length, leg.phase, stance) * height * Math.max(going, Math.abs(turning));
    const angle = (ahead * turning) / 0.5;
    const front = leg.cos > 0.5 ? 1 : 0;
    const curl = slack > 0 ? slack * (0.58 + 0.3 * Math.sin(i * 2.4) + Math.sin(s.death * 30 + i) * 0.1 * (1 - s.death)) : 0;
    stand(p, leg, planted * (1 - slack) * (1 - dug), angle * leg.foot[2] + Math.sign(leg.foot[0]) * spread * front, lift + raise * front,
      ahead * going - angle * leg.foot[0] + spread * 0.5 * front, curl + dug * 0.9);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Paint

/** Uneven, brush-like streaks in -1..1; stretched along Z. */
export function streaks(x: number, z: number, scale = 1): number {
  return noise3(x * 26 * scale, 3.7, z * 7 * scale) * 0.65 + noise3(x * 60 * scale, 8.1, z * 14 * scale) * 0.35;
}

export const team = (color: number, amount = 0.75): Surface => tint(S.chitinTeam, color, { team: amount });
