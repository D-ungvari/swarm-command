import { Color } from 'three';
import { horn, ModelBuilder, type AnimState, type Model, type PartPose, type Surface, type Vec3 } from '../../kit';
import { addFacets, blendColor, Facets, random, shadeColor } from './propkit';

/** Leaves, blades and twigs. Single-sided: the camera never sees a plant from below. */

export interface Leafage { deep: number; mid: number; tip: number; rough?: number; glow?: number }

/** Two slow sines out of step: enough to feel wind, cheap enough for hundreds. */
export function sway(p: PartPose, s: AnimState, amount: number, rate = 1): void {
  const t = s.time * rate + s.seed * 21;
  p.rz = (Math.sin(t) + Math.sin(t * 2.3 + 1) * 0.4) * amount;
  p.rx = Math.sin(t * 0.83 + 2) * amount * 0.7;
}

const lit = new Color();
/** Darker or brighter in its own hue; `shadeColor` would go to white. */
const dimmed = (color: number, k: number): number => lit.setHex(color).multiplyScalar(k).getHex();

const paint = (color: number, look: Leafage): Surface => ({ color, metal: 0, rough: look.rough ?? 0.92, glow: look.glow });

/** Narrow blade or frond that leaves `at` along yaw and pitch and bends by `droop` radians. Shaded as if it faced the sky. */
export function blade(out: Facets, at: Vec3, yaw: number, pitch: number, length: number, width: number, droop: number, look: Leafage, segments = 2, dim = 1): void {
  const sy = Math.sin(yaw); const cy = Math.cos(yaw);
  let x = at[0]; let y = at[1]; let z = at[2];
  let w = width * 0.35;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments; const t1 = (i + 1) / segments;
    const angle = pitch - droop * ((i + 0.5) / segments);
    const reach = (Math.cos(angle) * length) / segments;
    const nx = x + sy * reach; const ny = y + (Math.sin(angle) * length) / segments; const nz = z + cy * reach;
    const w1 = i === segments - 1 ? 0 : width * (0.5 - 0.2 * Math.abs(t1 - 0.5));
    const up = Math.cos(angle) + 0.7; const back = Math.max(-0.5, Math.min(0.3, -Math.sin(angle) * 0.5));
    const l = Math.hypot(back, up);
    const n: Vec3 = [(sy * back) / l, up / l, (cy * back) / l];
    const c0 = paint(dimmed(t0 < 0.5 ? blendColor(look.deep, look.mid, t0 * 2) : blendColor(look.mid, look.tip, t0 * 2 - 1), dim), look);
    const c1 = paint(dimmed(t1 < 0.5 ? blendColor(look.deep, look.mid, t1 * 2) : blendColor(look.mid, look.tip, t1 * 2 - 1), dim), look);
    const p0: Vec3 = [x + cy * w, y, z - sy * w]; const q0: Vec3 = [x - cy * w, y, z + sy * w];
    const p1: Vec3 = [nx + cy * w1, ny, nz - sy * w1]; const q1: Vec3 = [nx - cy * w1, ny, nz + sy * w1];
    out.tri(p0, q0, p1, c0, c0, c1, n);
    if (w1 > 0) out.tri(q0, q1, p1, c0, c1, c1, n);
    x = nx; y = ny; z = nz; w = w1;
  }
}

/** Fern or palm leaf: a bent spine with leaflets on both sides, getting smaller to the tip. */
export function frond(out: Facets, at: Vec3, yaw: number, pitch: number, length: number, leaflet: number, droop: number, look: Leafage, pairs = 5, dim = 1): void {
  const sy = Math.sin(yaw); const cy = Math.cos(yaw);
  let reach = 0; let y = at[1];
  for (let k = 0; k <= pairs; k++) {
    const t = k / pairs;
    const angle = pitch - droop * t;
    const point: Vec3 = [at[0] + sy * reach, y, at[2] + cy * reach];
    const size = leaflet * (0.55 + Math.sin(Math.min(1, t * 1.25 + 0.15) * Math.PI) * 0.6);
    const tone = dim * (0.8 + t * 0.35);
    if (k === pairs) blade(out, point, yaw, angle, leaflet * 0.7, leaflet * 0.4, 0.2, look, 1, tone);
    else for (const side of [1, -1]) blade(out, point, yaw + side * (1.15 - t * 0.45), angle * 0.5 + 0.12, size, size * 0.42, 0.7, look, 1, tone);
    reach += (Math.cos(angle) * length) / pairs;
    y += (Math.sin(angle) * length) / pairs;
  }
  blade(out, at, yaw, pitch, length * 0.95, leaflet * 0.16, droop, { ...look, mid: look.deep }, 3, dim);
}

/**
 * Ball of leaves round a dark heart. Leaves lie like scales, tips down, and are lit as one round mass with sun on its crown;
 * this is what makes a crown read as volume instead of confetti.
 */
export function leafBall(out: Facets, at: Vec3, r: Vec3, leaves: number, size: number, look: Leafage, seed: number, ragged = 0.25): void {
  const rnd = random(seed);
  // Dark below, half lit above: where the leaves leave a gap, the crown must not look hollow
  const heart = paint(shadeColor(look.deep, 0.6), look);
  const waist = paint(shadeColor(look.deep, 0.95), look);
  const cap = paint(blendColor(look.deep, look.mid, 0.85), look);
  const ring = (k: number, h: number, w: number): Vec3 => { const a = (k / 5) * Math.PI * 2 + h; return [at[0] + Math.cos(a) * r[0] * w, at[1] + h * r[1], at[2] + Math.sin(a) * r[2] * w]; };
  for (let k = 0; k < 5; k++) {
    const a = ring(k, -0.35, 0.85); const b = ring(k + 1, -0.35, 0.85); const c = ring(k, 0.4, 0.62); const d = ring(k + 1, 0.4, 0.62);
    const top: Vec3 = [at[0], at[1] + r[1] * 0.7, at[2]];
    // Closed below as well: the heart is what casts the shadow
    const low: Vec3 = [at[0], at[1] - r[1] * 0.6, at[2]];
    out.tri(a, c, b, heart, waist, heart); out.tri(b, c, d, heart, waist, waist); out.tri(c, top, d, waist, cap, waist); out.tri(a, b, low, heart, heart, heart);
  }
  for (let i = 0; i < leaves; i++) {
    // Even cover from the crown down to a little below the middle
    const h = 1 - ((i + 0.5) / leaves) * 1.4;
    const a = i * 2.39996 + rnd() * 0.5;
    const flat = Math.sqrt(Math.max(0, 1 - h * h));
    const dx = Math.cos(a) * flat; const dz = Math.sin(a) * flat;
    const out1 = 0.86 + rnd() * ragged;
    const px = at[0] + dx * r[0] * out1; const py = at[1] + h * r[1] * out1; const pz = at[2] + dz * r[2] * out1;
    // Larger on the crown: seen from above, leaves there do not overlap as they do on the sides
    const l = size * (0.7 + rnd() * 0.6) * (1 + Math.max(0, h) * 0.6);
    // Down the slope of the ball, turned a little to one side
    const turn = a + (rnd() - 0.5) * 1.3;
    const tx = Math.cos(turn) * (0.35 + h * 0.5); const tz = Math.sin(turn) * (0.35 + h * 0.5); const ty = -flat * 0.75;
    const tl = Math.hypot(tx, ty, tz) || 1;
    const ex = (tx / tl) * l; const ey = (ty / tl) * l; const ez = (tz / tl) * l;
    // Across: at right angles to the way it hangs and to the ball's own normal
    let sx = ey * dz - ez * h; let sy = ez * dx - ex * dz; let sz = ex * h - ey * dx;
    const sl = (Math.hypot(sx, sy, sz) || 1) / (l * 0.38);
    sx /= sl; sy /= sl; sz /= sl;
    const nl = Math.hypot(dx, h + 0.35, dz);
    const up: Vec3 = [dx / nl, (h + 0.35) / nl, dz / nl];
    // Uneven light: sprays of leaves catch it or lie in each other's shade
    const sun = Math.max(0, Math.min(1, 0.5 + 0.5 * h + (rnd() - 0.5) * 0.4));
    const base = paint(blendColor(look.deep, look.mid, sun * 0.8), look);
    const wing = paint(blendColor(look.deep, look.mid, 0.35 + sun * 0.65), look);
    const tip = paint(blendColor(look.mid, look.tip, sun * (0.5 + rnd() * 0.6)), look);
    const p: Vec3 = [px - ex * 0.35, py - ey * 0.35 + l * 0.05, pz - ez * 0.35];
    const e: Vec3 = [px + ex * 0.65 + dx * l * 0.3, py + ey * 0.65 + h * l * 0.3, pz + ez * 0.65 + dz * l * 0.3];
    const left: Vec3 = [px + sx, py + sy, pz + sz]; const right: Vec3 = [px - sx, py - sy, pz - sz];
    // Wound to face away from the ball
    const facing = (left[1] - p[1]) * (e[2] - p[2]) - (left[2] - p[2]) * (e[1] - p[1]);
    const fy = (left[2] - p[2]) * (e[0] - p[0]) - (left[0] - p[0]) * (e[2] - p[2]);
    const fz = (left[0] - p[0]) * (e[1] - p[1]) - (left[1] - p[1]) * (e[0] - p[0]);
    if (facing * dx + fy * h + fz * dz > 0) { out.tri(p, left, e, base, wing, tip, up); out.tri(p, e, right, base, tip, wing, up); }
    else { out.tri(p, e, left, base, tip, wing, up); out.tri(p, right, e, base, wing, tip, up); }
  }
}

/** Trunk, branch or root. */
export function wood(b: ModelBuilder, part: string, points: ReadonlyArray<Vec3>, r0: number, r1: number, bark: Surface, sides = 6, steps = points.length * 2): void {
  b.add(part, horn(points, r0, r1, sides, steps), bark);
}

export interface Tuft {
  blades: number; radius: number; height: number; width: number; look: Leafage;
  /** How far the blades lean out, 0..1. */
  spread?: number;
  /** Seed heads or flowers: how many and their colour. */
  heads?: { n: number; color: number; size: number };
  sway?: number;
}

/** Patch of grass, reeds or stubble: many blades from several roots, never a star. */
export function tuft(seed: number, { blades, radius, height, width, look, spread = 0.5, heads, sway: wind = 0.07 }: Tuft): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0, 0], 'root');
  const f = new Facets();
  const rnd = random(seed);
  // The patch leans one way with the wind, and its roots are spread over an uneven oval
  const lean = rnd() * 6.28;
  const squash = 0.6 + rnd() * 0.3;
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996 + rnd() * 0.9;
    const k = Math.sqrt((i + 0.5) / blades);
    const r = k * radius * (0.8 + rnd() * 0.4);
    const x = Math.cos(a) * r; const z = Math.sin(a) * r * squash;
    const tall = height * (1.05 - k * 0.55) * (0.7 + rnd() * 0.5);
    const yaw = Math.atan2(Math.cos(a) * k + Math.sin(lean) * 0.7 + (rnd() - 0.5) * 0.8, Math.sin(a) * k + Math.cos(lean) * 0.7 + (rnd() - 0.5) * 0.8);
    blade(f, [x, -0.01, z], yaw, 1.5 - spread * (0.25 + k * 0.6) * (0.6 + rnd() * 0.8), tall, width, 0.55 + rnd() * 0.5, look, 2, 0.8 + rnd() * 0.35);
  }
  if (heads) {
    for (let i = 0; i < heads.n; i++) {
      const a = i * 2.4 + rnd();
      const r = radius * (0.2 + rnd() * 0.7);
      const y = height * (0.62 + rnd() * 0.3);
      const at: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r * squash];
      const c: Leafage = { deep: shadeColor(heads.color, 0.6), mid: heads.color, tip: heads.color };
      for (let k = 0; k < 3; k++) blade(f, at, a + k * 2.1, 0.5, heads.size, heads.size * 0.8, 0.8, c, 1);
    }
  }
  addFacets(b, 'root', f, { part: 'top', from: 0, to: height });
  return b.build({ height, radius }, (p, s) => sway(p.top, s, wind, 1.7));
}
