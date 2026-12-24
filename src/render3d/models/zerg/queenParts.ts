import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three';
import type { Sculpt, Surface, Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';

/** Shapes that only the queen needs. */

function finish(positions: number[], indices: number[], surfaces: Surface[]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/** Swollen half bubble that faces `out`; `paint` receives 0 at the rim to 1 at the crown. */
export function bubble(at: Vec3, out: Vec3, along: Vec3, radius: readonly [number, number, number], paint: (t: number) => Surface, segments = 12, rings = 5): Sculpt {
  if (skeleton.on) return stubSculpt();
  const n = new Vector3(...out).normalize();
  const u = new Vector3(...along).addScaledVector(n, -n.dot(new Vector3(...along))).normalize();
  const v = new Vector3().crossVectors(n, u);
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const tilt = (i / rings) * Math.PI * 0.5;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const pu = Math.cos(a) * Math.cos(tilt) * radius[0];
      const pv = Math.sin(a) * Math.cos(tilt) * radius[1];
      const pn = Math.sin(tilt) * radius[2];
      positions.push(at[0] + u.x * pu + v.x * pv + n.x * pn, at[1] + u.y * pu + v.y * pv + n.y * pn, at[2] + u.z * pu + v.z * pv + n.z * pn);
      surfaces.push(paint(i / rings));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let s = 0; s < segments; s++) {
      const s1 = (s + 1) % segments;
      const p = i * segments;
      const q = p + segments;
      indices.push(p + s, p + s1, q + s, p + s1, q + s1, q + s);
    }
  }
  return finish(positions, indices, surfaces);
}

/**
 * Web of skin between the lines `a` and `b`, both running from the body outward. It sags between them and its
 * free edge is drawn in. `paint` receives the position across (0 at `a`) and outward.
 */
export function web(a: ReadonlyArray<Vec3>, b: ReadonlyArray<Vec3>, sag: number, scallop: number, paint: (u: number, v: number) => Surface, grid: readonly [number, number] = [12, 6]): Sculpt {
  if (skeleton.on) return stubSculpt();
  const [nu, nv] = grid;
  const curveA = new CatmullRomCurve3(a.map((p) => new Vector3(...p)), false, 'centripetal');
  const curveB = new CatmullRomCurve3(b.map((p) => new Vector3(...p)), false, 'centripetal');
  const at = (u: number, v: number): Vector3 => {
    const hollow = Math.sin(u * Math.PI);
    const w = v * (1 - scallop * hollow);
    const p = curveA.getPoint(w).lerp(curveB.getPoint(w), u);
    // Folds run outward from the body, deeper toward the free edge
    p.y -= hollow * sag * (0.35 + 0.65 * v) + Math.sin(u * Math.PI * 6) * 0.008 * v;
    return p;
  };
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const normal = new Vector3();
  const du = new Vector3();
  const dv = new Vector3();
  for (const side of [1, -1]) {
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const p = at(u, v);
        du.copy(at(Math.min(1, u + 0.02), v)).sub(at(Math.max(0, u - 0.02), v));
        dv.copy(at(u, Math.min(1, v + 0.02))).sub(at(u, Math.max(0, v - 0.02)));
        normal.crossVectors(du, dv).normalize();
        if (normal.y < 0) normal.negate();
        const h = side * (0.004 + 0.006 * (1 - v));
        positions.push(p.x + normal.x * h, p.y + normal.y * h, p.z + normal.z * h);
        surfaces.push(paint(u, v));
      }
    }
  }
  // Decide the winding from the first cell so that the upper sheet faces up
  const row = nu + 1;
  const e1 = new Vector3(positions[3] - positions[0], positions[4] - positions[1], positions[5] - positions[2]);
  const mid = row * 3 * (nv >> 1);
  const e2 = new Vector3(positions[mid] - positions[0], positions[mid + 1] - positions[1], positions[mid + 2] - positions[2]);
  const upward = e1.cross(e2).y > 0;
  for (let side = 0; side < 2; side++) {
    const base = side * row * (nv + 1);
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const p = base + j * row + i;
        if (upward === (side === 0)) indices.push(p, p + 1, p + row, p + 1, p + row + 1, p + row);
        else indices.push(p, p + row, p + 1, p + 1, p + row, p + row + 1);
      }
    }
  }
  return finish(positions, indices, surfaces);
}
