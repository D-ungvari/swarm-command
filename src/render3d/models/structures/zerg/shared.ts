import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, SphereGeometry, Vector3 } from 'three';
import {
  Detail, ModelBuilder, noise3, S, smooth, tint, type AnimState, type PartPose, type Sculpt, type Sdf, type Surface, type Vec3,
} from '../../../kit';
import { skeleton, stubSculpt } from '../../../kit/skeleton';

/** Shape and growth vocabulary shared by the Zerg structures. */

/** Extra surfaces. All keep Flesh or Chitin detail so per-vertex blends stay within organic detail kinds. */
export const Z = {
  shellDark: tint(S.chitin, 0x33222e),
  shellRim: tint(S.chitin, 0x9c8068, { rough: 0.42 }),
  spike: tint(S.chitin, 0x2c2028, { rough: 0.3 }),
  boneTip: tint(S.bone, 0xe2d2aa, { detail: Detail.Chitin }),
  boneDark: tint(S.bone, 0x8c7352, { detail: Detail.Chitin }),
  gut: tint(S.flesh, 0x6d2f33, { rough: 0.32 }),
  gutDark: tint(S.fleshDark, 0x2c1216, { rough: 0.4 }),
  sinew: tint(S.flesh, 0xa8604c, { rough: 0.42 }),
  /** Rosy mauve skin of the big organs, with its folds and its stretched, wet crests. */
  hide: tint(S.flesh, 0x5e3a4a, { rough: 0.4 }),
  hideDark: tint(S.fleshDark, 0x21111a, { rough: 0.46 }),
  hideWet: tint(S.flesh, 0x9c646a, { rough: 0.26 }),
  /** Olive-black banded shell and its horny yellowed rims. */
  scute: tint(S.chitin, 0x2f2a22, { rough: 0.4 }),
  scuteRim: tint(S.chitin, 0xa08c5e, { rough: 0.46 }),
  /** Old ivory of the great tusks: dark in the grain, pale where worn. */
  ivory: tint(S.bone, 0xd6c294, { rough: 0.38, detail: Detail.Chitin }),
  ivoryDark: tint(S.bone, 0x57432a, { rough: 0.55, detail: Detail.Chitin }),
  /** Brood sacs, in the colours of the larvae's eggs: thin skin with light behind it, vessels, and what lies curled inside. */
  film: tint(S.membrane, 0xa84e30, { rough: 0.24, glow: 0.05 }),
  filmLit: tint(S.membrane, 0xf09a3c, { rough: 0.2, glow: 0.5 }),
  filmVein: tint(S.membrane, 0x4a1a20, { rough: 0.34 }),
  filmShadow: tint(S.membrane, 0x5a1e14, { rough: 0.26, glow: 0.01 }),
} as const;

/** Glowing wet matter: `deep` colour in folds, `hot` colour where it burns through. */
export function glowPair(deep: number, hot: number, strength = 1.1): { deep: Surface; hot: Surface } {
  return {
    deep: { color: deep, metal: 0, rough: 0.34, glow: 0.3, detail: Detail.Flesh },
    hot: { color: hot, metal: 0, rough: 0.3, glow: strength, detail: Detail.Flesh },
  };
}
export type Glow = ReturnType<typeof glowPair>;
/** Smooth liquid version, without skin relief. */
const liquid = (glow: Glow): Glow => ({ deep: { ...glow.deep, detail: Detail.None }, hot: { ...glow.hot, detail: Detail.None } });

const ca = new Color();
const cb = new Color();
/** Blend two surfaces; t is clamped to 0..1. */
export function mix(a: Surface, b: Surface, t: number): Surface {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const l = (p = 0, q = 0): number => p + (q - p) * t;
  return {
    color: ca.set(a.color).lerp(cb.set(b.color), t).getHex(), metal: l(a.metal, b.metal), rough: l(a.rough, b.rough),
    glow: l(a.glow, b.glow), team: l(a.team, b.team), detail: t < 0.5 ? a.detail : b.detail,
  };
}

export const step = (a: number, b: number, v: number): number => smooth((v - a) / (b - a));

/** Linear lookup in a list of evenly spaced values. */
export function along(values: ReadonlyArray<number>, u: number): number {
  const f = Math.max(0, Math.min(1, u)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(f));
  return values.length === 1 ? values[0] : values[i] + (values[i + 1] - values[i]) * (f - i);
}

/** Point at `r`, `y` on the bearing `a` (0 = +Z, positive toward +X). */
export const polar = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** 1 on the crest of a wandering vein or cord, 0 between them. */
export const cord = (x: number, y: number, z: number, sharp = 3): number => Math.max(0, 1 - Math.abs(noise3(x, y, z)) * sharp);

/** Shade the hollows of a mesh made of rows of `width` vertices; `closed` rows wrap around. */
function shadeHollows(shape: Sculpt, rows: number, width: number, closed: boolean, gain: number): Sculpt {
  if (skeleton.on) return stubSculpt();
  const p = shape.geometry.getAttribute('position').array;
  const n = shape.geometry.getAttribute('normal').array;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < width; j++) {
      const at = i * width + j;
      const near = [
        Math.max(0, i - 1) * width + j, Math.min(rows - 1, i + 1) * width + j,
        i * width + (closed ? (j + width - 1) % width : Math.max(0, j - 1)), i * width + (closed ? (j + 1) % width : Math.min(width - 1, j + 1)),
      ];
      let rise = 0;
      let reach = 1e-5;
      for (const k of near) {
        let far = 0;
        for (let c = 0; c < 3; c++) {
          const d = p[k * 3 + c] - p[at * 3 + c];
          rise += d * n[at * 3 + c];
          far += d * d;
        }
        reach += Math.sqrt(far);
      }
      shape.occlusion[at] = Math.max(0.25, Math.min(1, 1 - (rise / reach) * gain));
    }
  }
  return shape;
}

export interface DrumOptions {
  around: number;
  rows: number;
  /** Radius factor by bearing and height, e.g. `squarish`. */
  warp?: (a: number, y: number) => number;
  /** Height added along the profile's normal at bearing `a`, profile fraction `t` and undisplaced radius and height. */
  relief: (a: number, t: number, r: number, y: number) => number;
  paint: (a: number, t: number, r: number, y: number, height: number) => Surface;
  /** Strength of the shade in folds. */
  hollows?: number;
  /** Bias of the rows: above 1 packs them toward the start of the outline. */
  bias?: number;
}

/**
 * Skin around the vertical axis from an [radius, y] outline (centre outward), with relief and colour by bearing.
 * Far cheaper than a sculpt for the same detail: folds, veins and glands come from `relief`.
 */
export function drum(outline: ReadonlyArray<readonly [number, number]>, o: DrumOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const curve = new CatmullRomCurve3(outline.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  curve.arcLengthDivisions = 80;
  const { around, rows } = o;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const p = new Vector3();
  const d = new Vector3();
  for (let i = 0; i <= rows; i++) {
    const t = (i / rows) ** (o.bias ?? 1);
    curve.getPointAt(t, p);
    curve.getTangentAt(t, d);
    const base = Math.max(0, p.x);
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2;
      const h = o.relief(a, t, base, p.y);
      const r = Math.max(0, (base - d.y * h) * (o.warp ? o.warp(a, p.y) : 1));
      positions.push(Math.sin(a) * r, p.y + d.x * h, Math.cos(a) * r);
      surfaces.push(o.paint(a, t, base, p.y, h));
      if (i === rows) continue;
      const next = (j + 1) % around;
      const k = i * around;
      indices.push(k + j, k + around + j, k + next, k + next, k + around + j, k + around + next);
    }
  }
  return shadeHollows(toSculpt(positions, indices, surfaces), rows + 1, around, true, o.hollows ?? 1.6);
}

export interface SheathOptions {
  bands: number;
  segments?: number;
  /** Direction of angle 0 of the cross-section. */
  up?: Vec3;
  /** Half angle that is covered; less than PI leaves the underside open. */
  arc?: number;
  /** Size along `up` relative to the width. */
  flat?: number;
  /** How far each band flares over the next one, relative to its radius. */
  lip?: number;
  /** Extra reach of a lip along the curve, in bands, by angle around the section. */
  toe?: (angle: number, band: number) => number;
  /** Radius factor by angle and position in the band, for flutes and knuckles. */
  flute?: (angle: number, f: number, band: number) => number;
  /** `f` runs 0..1 along each band, 1 at its lip. */
  paint: (band: number, f: number, angle: number, x: number, y: number, z: number) => Surface;
}

const BAND_ROWS = [0, 0.3, 0.66, 0.92, 1] as const;

/** Overlapping rings along a curve, each with a crisp lip over the next: gorgets, armoured hoses, layered tusks. */
export function sheathed(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, o: SheathOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const segments = o.segments ?? 12;
  const arc = o.arc ?? Math.PI;
  const flat = o.flat ?? 1;
  const lip = o.lip ?? 0.12;
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 60;
  const SAMPLES = 40;
  const centre: Vector3[] = [];
  const up: Vector3[] = [];
  const side: Vector3[] = [];
  const n = new Vector3(...(o.up ?? [0, 1, 0]));
  for (let i = 0; i <= SAMPLES; i++) {
    const t = curve.getTangentAt(i / SAMPLES);
    n.addScaledVector(t, -n.dot(t)).normalize();
    centre.push(curve.getPointAt(i / SAMPLES));
    up.push(n.clone());
    side.push(new Vector3().crossVectors(t, n));
  }
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const starts: number[] = [];
  const width = segments + 1;
  // A last band that closes to a point has nowhere to reach
  const pointed = radii[radii.length - 1] < 0.02;
  const ring = (band: number, f: number, grow: number, paintAt: number): void => {
    for (let j = 0; j <= segments; j++) {
      const angle = ((j / segments) * 2 - 1) * arc;
      const reach = band + f + (o.toe && !(pointed && band === o.bands - 1) ? o.toe(angle, band) * f * f : 0);
      // Beyond the end of the curve a lip runs straight on
      const u = Math.max(0, reach / o.bands);
      const s = u * SAMPLES;
      const i = Math.min(SAMPLES - 1, Math.floor(s));
      const k = s - i;
      const r = Math.max(0.0015, along(radii, u) * grow * (o.flute ? o.flute(angle, f, band) : 1));
      const h = Math.cos(angle) * r * flat;
      const w = Math.sin(angle) * r;
      const mixed = (axis: 'x' | 'y' | 'z'): number => {
        const from = centre[i][axis] + up[i][axis] * h + side[i][axis] * w;
        return from + (centre[i + 1][axis] + up[i + 1][axis] * h + side[i + 1][axis] * w - from) * k;
      };
      const x = mixed('x');
      const y = mixed('y');
      const z = mixed('z');
      positions.push(x, y, z);
      surfaces.push(o.paint(band, paintAt, angle, x, y, z));
    }
  };
  for (let band = 0; band < o.bands; band++) {
    starts.push(positions.length / 3);
    for (const f of BAND_ROWS) ring(band, f, 1 + lip * f * f, f);
    // Cut edge of the lip, with its own normals so that it stays crisp
    starts.push(positions.length / 3);
    ring(band, 1, 1 + lip, 1);
    ring(band, 0.97, 1 - lip * 0.35, band === o.bands - 1 ? 1 : 0);
  }
  const strip = (from: number, rows: number): void => {
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < segments; j++) {
        const a = from + i * width + j;
        indices.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
      }
    }
  };
  starts.forEach((from, i) => strip(from, i % 2 ? 2 : BAND_ROWS.length));
  const shape = toSculpt(positions, indices, surfaces);
  // Each band dives under the lip above it
  let v = 0;
  for (let band = 0; band < o.bands; band++) {
    for (let row = 0; row < BAND_ROWS.length + 2; row++) {
      const last = band === o.bands - 1;
      const shade = row === 0 && band > 0 ? 0.35 : row === BAND_ROWS.length + 1 && !last ? 0.3 : 1;
      for (let j = 0; j <= segments; j++) shape.occlusion[v++] = shade;
    }
  }
  return shape;
}

interface LoftOptions {
  segments: number;
  steps: number;
  /** Direction the cross-section's "up" starts out facing. */
  up: Vec3;
  /** Offset [along up, along side] of loop vertex `j` at `u`. */
  section: (u: number, j: number) => readonly [number, number];
  paint: (u: number, j: number, x: number, y: number, z: number) => Surface;
  /** Only emit rings between these fractions (skinned chains share one curve). */
  from?: number;
  to?: number;
}

/** Sweep a closed cross-section along a smooth curve with a twist-free frame. */
export function loft(points: ReadonlyArray<Vec3>, o: LoftOptions): Sculpt {
  if (skeleton.on) return stubSculpt();
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  curve.arcLengthDivisions = 60;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const p = new Vector3();
  const t = new Vector3();
  const n = new Vector3(...o.up);
  const b = new Vector3();
  const first = Math.round((o.from ?? 0) * o.steps);
  const last = Math.round((o.to ?? 1) * o.steps);
  const { segments } = o;
  // The whole curve is always swept so that sections of a chain share normals at their seams
  for (let i = 0; i <= o.steps; i++) {
    const u = i / o.steps;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    n.addScaledVector(t, -n.dot(t)).normalize();
    b.crossVectors(t, n);
    for (let j = 0; j < segments; j++) {
      const [h, w] = o.section(u, j);
      const x = p.x + n.x * h + b.x * w;
      const y = p.y + n.y * h + b.y * w;
      const z = p.z + n.z * h + b.z * w;
      positions.push(x, y, z);
      surfaces.push(o.paint(u, j, x, y, z));
    }
    if (i === o.steps) break;
    for (let j = 0; j < segments; j++) {
      const a = i * segments + j;
      const c = i * segments + ((j + 1) % segments);
      indices.push(a, c, a + segments, c, c + segments, a + segments);
    }
  }
  for (const end of [0, o.steps]) {
    const centre = positions.length / 3;
    let x = 0;
    let y = 0;
    let z = 0;
    for (let j = 0; j < segments; j++) {
      const k = (end * segments + j) * 3;
      x += positions[k] / segments;
      y += positions[k + 1] / segments;
      z += positions[k + 2] / segments;
    }
    positions.push(x, y, z);
    surfaces.push(surfaces[end * segments]);
    for (let j = 0; j < segments; j++) {
      const a = end * segments + j;
      const c = end * segments + ((j + 1) % segments);
      if (end === 0) indices.push(centre, c, a);
      else indices.push(centre, a, c);
    }
  }
  const whole = toSculpt(positions, indices, surfaces);
  return first === 0 && last === o.steps ? whole : section(whole, segments, first, last, o.steps);
}

/** Rings `first`..`last` of a swept shape, with the matching end cap. */
function section(whole: Sculpt, segments: number, first: number, last: number, steps: number): Sculpt {
  if (skeleton.on) return stubSculpt();
  const keep: number[] = [];
  for (let i = first * segments; i < (last + 1) * segments; i++) keep.push(i);
  if (first === 0) keep.push((steps + 1) * segments);
  if (last === steps) keep.push((steps + 1) * segments + 1);
  const remap = new Map(keep.map((old, i) => [old, i]));
  const source = whole.geometry.getIndex();
  const indices: number[] = [];
  for (let i = 0; source && i < source.count; i += 3) {
    const a = remap.get(source.getX(i));
    const c = remap.get(source.getX(i + 1));
    const d = remap.get(source.getX(i + 2));
    if (a !== undefined && c !== undefined && d !== undefined) indices.push(a, c, d);
  }
  const pick = (name: string): BufferAttribute => {
    const attribute = whole.geometry.getAttribute(name);
    return new BufferAttribute(new Float32Array(keep.flatMap((i) => [attribute.getX(i), attribute.getY(i), attribute.getZ(i)])), 3);
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', pick('position'));
  geometry.setAttribute('normal', pick('normal'));
  geometry.setIndex(indices);
  return { geometry, surfaces: keep.map((i) => whole.surfaces[i]), occlusion: new Float32Array(keep.length).fill(1) };
}

function toSculpt(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

export interface TuskOptions {
  segments?: number;
  steps?: number;
  up?: Vec3;
  /** Thickness along `up` relative to the width; below 1 gives a blade. */
  flat?: number;
  /** Number and depth of growth rings. */
  rings?: number;
  ringDepth?: number;
  paint?: (u: number, x: number, y: number, z: number) => Surface;
  from?: number;
  to?: number;
}

/** Curved tapering limb, horn or tentacle; `radii` are spread evenly along it. */
export function tusk(points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>, o: TuskOptions = {}): Sculpt {
  const segments = o.segments ?? 8;
  const rings = o.rings ?? 0;
  const depth = o.ringDepth ?? 0.12;
  const flat = o.flat ?? 1;
  const paint = o.paint ?? spikePaint();
  return loft(points, {
    segments, steps: o.steps ?? Math.max(8, points.length * 4), up: o.up ?? [0, 1, 0], from: o.from, to: o.to,
    section: (u, j) => {
      const f = u * rings - Math.floor(u * rings);
      const r = Math.max(0.0015, along(radii, u) * (1 + (rings > 0 ? (1 - f) * depth : 0)));
      const a = (j / segments) * Math.PI * 2;
      return [Math.cos(a) * r * flat, Math.sin(a) * r];
    },
    paint: (u, _j, x, y, z) => paint(u, x, y, z),
  });
}

/** Dark horn with a pale worn tip. */
export function spikePaint(base: Surface = Z.spike, tip: Surface = Z.boneTip, from = 0.45): (u: number, x: number, y: number, z: number) => Surface {
  return (u, x, y, z) => mix(base, tip, step(from, 1, u + noise3(x * 9, y * 9, z * 9) * 0.06));
}

/** Fleshy root, plated limb, bone tip. */
export function limbPaint(plateFrom = 0.3, tipFrom = 0.75, tip: Surface = Z.boneTip): (u: number, x: number, y: number, z: number) => Surface {
  return (u, x, y, z) => {
    const v = u + noise3(x * 6, y * 6, z * 6) * 0.07;
    return v < tipFrom ? mix(S.flesh, S.chitin, step(plateFrom - 0.08, plateFrom + 0.08, v)) : mix(S.chitin, tip, step(tipFrom, tipFrom + 0.15, v));
  };
}

export interface ShellOptions {
  /** Half angle of the cross-section in radians; larger wraps further around. */
  arch?: number;
  thickness?: number;
  steps?: number;
  /** Raised centre line height. */
  keel?: number;
  /** Overlapping growth steps along the plate. */
  rings?: number;
  ringDepth?: number;
  up?: Vec3;
  /** 0..1 share of the plate that carries the team colour. */
  team?: number;
  /** What the owner's colour is painted on. */
  colour?: Surface;
  base?: Surface;
  rim?: Surface;
  across?: number;
}

/** Overlapping armour plate: an arched, keeled, pointed scute that follows a curve. Always has thickness. */
export function shell(points: ReadonlyArray<Vec3>, widths: ReadonlyArray<number>, o: ShellOptions = {}): Sculpt {
  const across = o.across ?? 8;
  const segments = (across + 1) * 2;
  const arch = o.arch ?? 1;
  const thickness = o.thickness ?? 0.04;
  const keel = o.keel ?? 0.03;
  const rings = o.rings ?? 3;
  const ringDepth = o.ringDepth ?? 0.03;
  const team = o.team ?? 1;
  const base = o.base ?? Z.shellDark;
  const rim = o.rim ?? Z.shellRim;
  const middle = mix(base, o.colour ?? S.chitinTeam, team);
  const drop = Math.cos(arch);
  const lateral = (j: number): { v: number; inner: boolean } => (j <= across
    ? { v: (j / across) * 2 - 1, inner: false } : { v: 1 - ((j - across - 1) / across) * 2, inner: true });
  return loft(points, {
    segments, steps: o.steps ?? 10, up: o.up ?? [0, 1, 0],
    section: (u, j) => {
      const { v, inner } = lateral(j);
      const w = Math.max(0.004, along(widths, u));
      const a = v * arch;
      const f = u * rings - Math.floor(u * rings);
      const edge = 1 - v * v;
      const radius = w / Math.sin(Math.min(arch, Math.PI / 2));
      let h = (Math.cos(a) - drop) * radius + keel * Math.exp(-v * v * 22) * Math.min(1, w * 8) + (rings > 0 ? f * ringDepth : 0);
      if (inner) h -= thickness * (0.35 + 0.65 * edge);
      return [h, Math.sin(a) * radius * (inner ? 0.94 : 1)];
    },
    paint: (u, j, x, y, z) => {
      const { v, inner } = lateral(j);
      if (inner) return S.fleshDark;
      const n = noise3(x * 5, y * 5, z * 5) * 0.12;
      const edge = Math.max(Math.abs(v) + n, step(0.72, 1, u) * 0.95 + n);
      const f = rings > 0 ? u * rings - Math.floor(u * rings) : 0;
      const body = mix(middle, base, step(0.55, 0.82, edge) + (f < 0.12 ? 0.45 : 0));
      return edge > 0.86 ? mix(body, rim, step(0.86, 1, edge)) : body;
    },
  });
}

/** Plate laid along part of a limb, `offset` outside its centre line on the `up` side. */
export function shellAlong(
  points: ReadonlyArray<Vec3>, from: number, to: number, offset: ReadonlyArray<number>, widths: ReadonlyArray<number>, o: ShellOptions = {},
): Sculpt {
  if (skeleton.on) return stubSculpt();
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const n = new Vector3(...(o.up ?? [0, 1, 0]));
  const t = new Vector3();
  const p = new Vector3();
  const path: Vec3[] = [];
  const SAMPLES = 12;
  let up: Vec3 = [0, 1, 0];
  for (let i = 0; i <= SAMPLES; i++) {
    const u = (i / SAMPLES) * to;
    curve.getTangentAt(u, t);
    n.addScaledVector(t, -n.dot(t)).normalize();
    if (u < from) continue;
    if (path.length === 0) up = [n.x, n.y, n.z];
    curve.getPointAt(u, p).addScaledVector(n, along(offset, (u - from) / (to - from)));
    path.push([p.x, p.y, p.z]);
  }
  return shell(path, widths, { ...o, up });
}

/** Lumpy glowing sac with dark veins. Local space: pass through `addSculpt` with a placement or give `at`. */
export function sac(at: Vec3, r: number, glow: Glow, seed = 0, squash = 1, segments = 14, veins = 1): Sculpt {
  if (skeleton.on) return stubSculpt();
  const source = new SphereGeometry(1, segments, Math.round(segments * 0.75));
  const position = source.getAttribute('position');
  const hot = { ...glow.hot, rough: 0.5 };
  const deep = { ...glow.deep, rough: 0.5 };
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const lump = 1 + noise3(x * 1.7 + seed, y * 1.7, z * 1.7 + seed) * 0.12;
    positions.push(at[0] + x * r * lump, at[1] + y * r * lump * squash, at[2] + z * r * lump);
    const vein = Math.max(
      1 - Math.min(1, Math.abs(noise3(x * 2.4 + seed * 3, y * 2.4, z * 2.4)) * 3.4),
      0.8 - Math.min(0.8, Math.abs(noise3(x * 4.6, y * 4.6 + seed, z * 4.6)) * 3));
    const under = step(0.35, -0.5, y);
    surfaces.push(mix(hot, deep, Math.max(vein * veins, under, 0.35 - y * 0.35)));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(source.getIndex());
  geometry.setAttribute('normal', source.getAttribute('normal').clone());
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/**
 * Skin over a ball that looks along +Z, from `rim` to `back` radians away from its gaze (positive above, negative below).
 * The rim is a thick roll. Turn it about X by `rim` to shut it. `paint` gets 1 at the rim and -1..1 across.
 */
export function eyelid(r: number, thick: number, rim: number, back: number, paint: (rim: number, across: number) => Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const ACROSS = 10;
  const way = Math.sign(back - rim);
  // [angle, distance, how much it belongs to the rim]
  const lines = [[rim + way * 0.06, r, 1], [rim - way * 0.06, r + thick * 0.45, 1], [rim + way * 0.12, r + thick, 0.8], [rim + way * 0.42, r + thick * 0.8, 0.2], [(rim + back) / 2, r + thick * 0.6, 0], [back, r * 0.96, 0]] as const;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  lines.forEach(([angle, far, edge], i) => {
    for (let j = 0; j <= ACROSS; j++) {
      const v = (j / ACROSS) * 2 - 1;
      // Lids meet in the corners of the eye
      const a = angle * (1 - 0.45 * v * v * (1 - i / 5));
      const reach = r + (far - r) * (1 - 0.5 * v * v);
      const ring = Math.cos(v * 1.35) * reach;
      positions.push(Math.sin(v * 1.35) * reach, Math.sin(a) * ring, Math.cos(a) * ring);
      surfaces.push(paint(edge, v));
      if (i === 0 || j === 0) continue;
      const k = i * (ACROSS + 1) + j;
      const [p, q, s] = [k - ACROSS - 2, k - ACROSS - 1, k - 1];
      if (way > 0) indices.push(p, q, s, q, k, s); else indices.push(p, s, q, q, s, k);
    }
  });
  return toSculpt(positions, indices, surfaces);
}

/** Rippling disc of liquid (or a lit gullet floor) with bright cells. */
export function pool(at: Vec3, r: number, glow: Glow, rings = 7, segments = 26, dish = 0, scale = 4): Sculpt {
  if (skeleton.on) return stubSculpt();
  const positions: number[] = [at[0], at[1] - dish, at[2]];
  const { hot, deep } = liquid(glow);
  const surfaces: Surface[] = [hot];
  const indices: number[] = [];
  for (let i = 1; i <= rings; i++) {
    const q = i / rings;
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const x = Math.sin(a) * r * q;
      const z = Math.cos(a) * r * q;
      const n = noise3(x * scale + 7, 1.5, z * scale);
      positions.push(at[0] + x, at[1] - dish * (1 - q * q) + n * 0.03 * r, at[2] + z);
      const cell = Math.min(1, Math.abs(n) * 3.2);
      surfaces.push(mix(deep, hot, cell * (1 - q ** 4 * 0.8)));
      const next = (j + 1) % segments;
      const b = 1 + (i - 1) * segments;
      if (i === 1) indices.push(0, b + j, b + next);
      else indices.push(b - segments + j, b + j, b + next, b - segments + j, b + next, b - segments + next);
    }
  }
  return toSculpt(positions, indices, surfaces);
}

/** Solid of revolution as a distance field. `outline` is a closed [radius, y] polygon; `warp` scales the radius. */
export function revolve(outline: ReadonlyArray<readonly [number, number]>, warp?: (angle: number, y: number) => number): Sdf {
  const n = outline.length;
  return (x, y, z) => {
    let r = Math.hypot(x, z);
    if (warp) r /= warp(Math.atan2(x, z), y);
    let best = Infinity;
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = outline[i];
      const [bx, by] = outline[j];
      const ex = bx - ax;
      const ey = by - ay;
      const wx = r - ax;
      const wy = y - ay;
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      // The axis is not a surface
      if (ax > 1e-4 || bx > 1e-4) best = Math.min(best, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      if ((ay > y) !== (by > y) && r < (ex * (y - ay)) / ey + ax) inside = !inside;
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  };
}

/** Like `displace`, but skips the relief away from the surface, which keeps large sculpts quick to build. */
export function relief(sdf: Sdf, band: number, f: Sdf): Sdf {
  return (x, y, z) => {
    const d = sdf(x, y, z);
    return d > band || d < -band ? d : d - f(x, y, z);
  };
}

/** Radius factor that pushes a circle toward the corners of its square footprint. */
export function squarish(angle: number, amount: number): number {
  return 1 + amount * (1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) - 1);
}

/** Sharp-crested ribs around the vertical axis, 0..1. */
export function ribs(angle: number, count: number, offset = 0): number {
  return 1 - Math.abs(Math.sin((angle * count) / 2 + offset));
}

/** Rounded muscle bundles with sharp valleys, 0..1. */
export function muscle(angle: number, count: number): number {
  const v = Math.sin((angle * count) / 2);
  return Math.sqrt(Math.sqrt(v * v + 0.02) * 1.1 - 0.12);
}

/** Creeping roots around the base that tie the organ into the ground. */
export function addRoots(b: ModelBuilder, part: string, count: number, r0: number, r1: number, thick: number, seed = 0, square = 0.35, frontGap = 0): void {
  for (let i = 0; i < count; i++) {
    const n = noise3(i * 3.7 + seed, 2.3, seed);
    const a = ((i + n * 0.35) / count) * Math.PI * 2;
    if (Math.cos(a) > 1 - frontGap) continue;
    const bend = noise3(i * 5.1, seed, 8.2) * 0.35;
    const reach = (r1 + n * r1 * 0.04) * squarish(a + bend, square);
    const w = thick * (1 + n * 0.35);
    b.addSculpt(part, tusk(
      [polar(a, r0, w * 1.8), polar(a + bend * 0.3, r0 + (reach - r0) * 0.45, w * 0.55), polar(a + bend, reach, 0.004)],
      [w * 1.25, w * 0.8, w * 0.12], { segments: 6, steps: 7, paint: (u) => mix(S.flesh, S.fleshDark, u * 1.2) }));
  }
}

/** Joint names of a skinned chain made by `addTentacle`. */
export function addTentacle(
  b: ModelBuilder, names: ReadonlyArray<string>, points: ReadonlyArray<Vec3>, radii: ReadonlyArray<number>,
  o: TuskOptions & { parent?: string } = {},
): void {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const perJoint = Math.max(3, Math.round((o.steps ?? names.length * 5) / names.length));
  const steps = perJoint * names.length;
  names.forEach((name, i) => {
    const q = curve.getPointAt(i / names.length);
    b.part(name, [q.x, q.y, q.z], i === 0 ? o.parent : names[i - 1]);
  });
  names.forEach((name, i) => {
    const from = i / names.length;
    const to = (i + 1) / names.length;
    const a = curve.getPointAt(from);
    const c = curve.getPointAt(to);
    const d = c.clone().sub(a);
    const length = d.length();
    d.normalize();
    b.addSculpt(name, tusk(points, radii, { ...o, steps, from, to }), {}, i + 1 < names.length ? {
      skin: { part: names[i + 1], weight: (x, y, z) => step(0.35, 1, ((x - a.x) * d.x + (y - a.y) * d.y + (z - a.z) * d.z) / length) },
    } : {});
  });
}

// ---- Motion ----

/** Eased growth of one organ between two points of construction, with a small overshoot. */
export function grown(build: number, from: number, to: number): number {
  if (build >= 1) return 1;
  const t = Math.max(0, Math.min(1, (build - from) / (to - from)));
  return Math.max(0.001, smooth(t) + Math.sin(t * Math.PI) * 0.12 * t);
}

export function scale(p: PartPose, s: number): void { p.sx = p.sy = p.sz = s; }

const MARGIN = 0.95;

/** Whole-body growth: a low wide blister that swells upward and throbs until complete. */
export function growBody(p: PartPose, s: AnimState): void {
  // Rest models reach the very edge of the footprint; leave a walkable margin
  p.sx = p.sz = MARGIN;
  if (s.build >= 1) return;
  const g = smooth(s.build);
  const throb = Math.sin(s.time * 5) * 0.025 * (1 - s.build);
  p.sx = p.sz = MARGIN * (0.42 + 0.58 * Math.sqrt(g) + throb);
  p.sy = Math.max(0.1, 0.2 + 0.8 * s.build ** 0.75 - throb * 2);
}

/**
 * Work quickens the clock of an organ. Two steady clocks are blended: one whose rate changes would race through
 * hundreds of beats while `busy` eases in.
 */
function quickened(s: AnimState, slow: number, fast: number, wave: (t: number, width: number) => number, phase: number, width = 0): number {
  if (s.busy <= 0) return wave(s.time * slow + phase, width);
  const quick = wave(s.time * fast + phase, width);
  if (s.busy >= 1) return quick;
  const calm = wave(s.time * slow + phase, width);
  return calm + (quick - calm) * s.busy;
}

function thump(t: number): number {
  const f = t - Math.floor(t);
  return Math.exp(-f * 7) * Math.min(1, f * 18) + Math.exp(-Math.max(0, f - 0.24) * 8) * (f > 0.24 ? Math.min(1, (f - 0.24) * 18) : 0) * 0.6;
}

function swallow(t: number, width: number): number {
  const at = (t - Math.floor(t)) / width;
  return at < 1 ? Math.sin(at * Math.PI) ** 2 : 0;
}

/** Heartbeat in 0..1: quick double beat, faster when busy. */
export const beat = (s: AnimState, phase = 0): number => quickened(s, 0.55, 1.3, thump, phase + s.seed);

/** Slow breathing in -1..1. */
export const breath = (s: AnimState, phase = 0): number => quickened(s, 1.3, 2.9, Math.sin, phase + s.seed * 6);

/** Sway in -1..1 that quickens from `slow` to `fast` radians per second with work. */
export const sway = (s: AnimState, slow: number, fast: number, phase = 0): number => quickened(s, slow, fast, Math.sin, phase + s.seed * 6);

/** One swallow travelling through a body, 0..1: `delay` is the share of the cycle until it reaches this organ. */
export const gulp = (s: AnimState, delay: number, width = 0.42): number => quickened(s, 0.27, 0.62, swallow, s.seed - delay, width);

const dart = (n: number, k: number): number => {
  const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

/** Where an eye looks, -1..1: it rests on something, then jumps to the next. `k` tells eyes and axes apart. */
export function glance(time: number, k: number, every = 1.7): number {
  const t = time / every + k * 0.37;
  const n = Math.floor(t);
  const from = dart(n - 1, k);
  return from + (dart(n, k) - from) * smooth((t - n) * 9);
}

/** 1 while an eye is shut for a blink. */
export function blink(time: number, k: number, every = 4.3): number {
  const t = time / every + k * 0.31;
  // Now and then twice in a row
  const f = (t - Math.floor(t)) * every;
  const shut = (from: number): number => Math.max(0, 1 - Math.abs(f - from - 0.11) / 0.11);
  return smooth(Math.min(1, 1.5 * Math.max(shut(0), Math.floor(t) % 3 === 0 ? shut(0.32) : 0)));
}

/** Turn a part by `angle` about any unit axis. Overwrites its rotation. */
export function turnAbout(p: PartPose, ux: number, uy: number, uz: number, angle: number): void {
  const c = Math.cos(angle);
  const q = Math.sin(angle);
  const k = 1 - c;
  p.rx = -Math.asin(Math.max(-1, Math.min(1, uy * uz * k - ux * q)));
  p.ry = Math.atan2(ux * uz * k + uy * q, c + uz * uz * k);
  p.rz = Math.atan2(ux * uy * k + uz * q, c + uy * uy * k);
}

/** Death: sag, spread and burst flat. Call last on the root part. */
export function collapse(p: PartPose, s: AnimState): void {
  if (s.death <= 0) return;
  const t = smooth(s.death);
  p.sy *= 1 - 0.8 * t;
  p.sx *= 1 + 0.1 * t;
  p.sz *= 1 + 0.1 * t;
  p.rz += Math.sin(s.death * 40) * 0.03 * (1 - t);
}
