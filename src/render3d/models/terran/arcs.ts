import { BufferAttribute, BufferGeometry } from 'three';
import { block, cylinder, type Vec3 } from '../../kit';
import { skeleton, stubShape } from '../../kit/skeleton';
import { merge } from './airkit';

/** Curved and ring-shaped plating shared by the Banshee's fans and the Raven's pods. */

const DEG = Math.PI / 180;

/**
 * Curved armour plate: a closed convex [radius, y] outline (counter-clockwise with radius to the right)
 * swept around Y from `from` to `to` degrees, where 0 is +Z and 90 is +X. Ends are pulled in for a visible chamfer.
 */
export function arc(outline: ReadonlyArray<readonly [number, number]>, from: number, to: number, segments: number, inset = 0.008): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const position: number[] = [];
  const normal: number[] = [];
  const edge: number[] = [];
  const n = outline.length;
  let cr = 0;
  let cy = 0;
  let longest = 0;
  outline.forEach(([r, y], i) => {
    cr += r / n; cy += y / n;
    const [r1, y1] = outline[(i + 1) % n];
    longest = Math.max(longest, Math.hypot(r1 - r, y1 - y));
  });
  const slope = inset / cr;
  const stations: Array<{ a: number; k: number }> = [{ a: from * DEG, k: 0 }];
  for (let i = 0; i <= segments; i++) stations.push({ a: from * DEG + slope + ((to - from) * DEG - slope * 2) * (i / segments), k: 1 });
  stations.push({ a: to * DEG, k: 0 });
  const at = (i: number, s: { a: number; k: number }): Vec3 => {
    const [r0, y0] = outline[i % n];
    const length = Math.hypot(r0 - cr, y0 - cy);
    const f = s.k === 1 ? 1 : 1 - inset / length;
    const r = cr + (r0 - cr) * f;
    return [Math.sin(s.a) * r, cy + (y0 - cy) * f, Math.cos(s.a) * r];
  };
  const face = (points: ReadonlyArray<Vec3>, normals: ReadonlyArray<Vec3>, worn: number): void => {
    for (let i = 1; i < points.length - 1; i++) {
      for (const k of [0, i, i + 1]) { position.push(...points[k]); normal.push(...normals[k]); edge.push(worn); }
    }
  };
  for (let s = 0; s < stations.length - 1; s++) {
    const a = stations[s];
    const b = stations[s + 1];
    const end = a.k !== b.k;
    const lean = end ? (a.k === 0 ? -0.7 : 0.7) : 0;
    for (let i = 0; i < n; i++) {
      const [r0, y0] = outline[i];
      const [r1, y1] = outline[(i + 1) % n];
      const length = Math.hypot(r1 - r0, y1 - y0);
      const nr = (y1 - y0) / length;
      const ny = (r0 - r1) / length;
      const flat = 1 - Math.abs(lean) * 0.3;
      const out = (angle: number): Vec3 => [
        Math.sin(angle) * nr * flat + Math.cos(angle) * lean, ny * flat, Math.cos(angle) * nr * flat - Math.sin(angle) * lean,
      ];
      face([at(i, a), at(i, b), at(i + 1, b), at(i + 1, a)], [out(a.a), out(b.a), out(b.a), out(a.a)], end || length < longest * 0.25 ? 1 : 0);
    }
  }
  for (const [s, side] of [[stations[0], -1], [stations[stations.length - 1], 1]] as const) {
    const points = Array.from({ length: n }, (_, i) => at(i, s));
    if (side < 0) points.reverse();
    const out: Vec3 = [Math.cos(s.a) * side, 0, -Math.sin(s.a) * side];
    face(points, points.map(() => out), 0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

/** Six-sided bolt heads on a circle around Y, on degrees `from`..`to`. */
export function boltCircle(radius: number, count: number, size: number, from = 0, to = 360): BufferGeometry {
  const bolt = cylinder(size, size, size, 6, 0);
  const whole = Math.abs(to - from) >= 360;
  return merge(Array.from({ length: count }, (_, i) => {
    const a = (from + ((to - from) * i) / (whole ? count : Math.max(1, count - 1))) * DEG;
    return [bolt, { at: [Math.sin(a) * radius, 0, Math.cos(a) * radius] as Vec3 }] as const;
  }));
}

/** Boxes set radially around Y: spokes, stator vanes, ring clamps. `inner` is the near end of each box. */
export function spokes(count: number, inner: number, outer: number, w: number, h: number, pitch = 0, offset = 0, bevel = 0.004): BufferGeometry {
  const bar = block(w, h, outer - inner, { bevel });
  const mid = (inner + outer) / 2;
  return merge(Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + offset;
    return [bar, { at: [Math.sin(a) * mid, 0, Math.cos(a) * mid] as Vec3, rot: [0, a, pitch] as Vec3 }] as const;
  }));
}
