import { BufferAttribute, BufferGeometry } from 'three';
import { plate, TAU, type ModelBuilder, type Placement, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';
import { chip, Rig, rod, T } from './parts';

/** Extra solids for the supply depot and the bunker: leaning, faceted armour that boxes cannot give. */

type Point = readonly [number, number];

/** Moves every vertex and recomputes flat normals; the worn-edge marks survive. */
export function warp(geometry: BufferGeometry, move: (x: number, y: number, z: number) => Vec3): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const position = flat.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...move(position.getX(i), position.getY(i), position.getZ(i)));
  flat.computeVertexNormals();
  return flat;
}

/** Closed skin over rings of equal point count, flat shaded. Quads narrower than `worn` count as chamfers. */
export function skin(rings: ReadonlyArray<ReadonlyArray<Vec3>>, worn = 0.05): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const out: number[] = [];
  const edge: number[] = [];
  const triangle = (a: Vec3, b: Vec3, c: Vec3, e: number): void => {
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-7) return;
    out.push(...a, ...b, ...c);
    edge.push(e, e, e);
  };
  const gap = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const n = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]];
      const e = Math.min(Math.max(gap(a, d), gap(b, c)), Math.max(gap(a, b), gap(c, d))) < worn ? 1 : 0;
      triangle(a, b, c, e);
      triangle(a, c, d, e);
    }
  }
  const cap = (ring: ReadonlyArray<Vec3>, flip: boolean): void => {
    const m: [number, number, number] = [0, 0, 0];
    for (const p of ring) for (let axis = 0; axis < 3; axis++) m[axis] += p[axis] / n;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      if (flip) triangle(m, b, a, 0); else triangle(m, a, b, 0);
    }
  };
  cap(rings[0], true);
  cap(rings[rings.length - 1], false);
  // Outward is whichever winding encloses a positive volume
  let volume = 0;
  for (let i = 0; i < out.length; i += 9) {
    volume += out[i] * (out[i + 4] * out[i + 8] - out[i + 5] * out[i + 7])
      - out[i + 1] * (out[i + 3] * out[i + 8] - out[i + 5] * out[i + 6])
      + out[i + 2] * (out[i + 3] * out[i + 7] - out[i + 4] * out[i + 6]);
  }
  if (volume < 0) {
    for (let i = 0; i < out.length; i += 9) {
      for (let k = 3; k < 6; k++) [out[i + k], out[i + k + 3]] = [out[i + k + 3], out[i + k]];
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

/** Plate of any outline lying flat, centred on its height. `outline` is [x, z]. */
export function tile(outline: ReadonlyArray<Point>, h: number, bevel = 0.012): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  return plate(outline.map(([x, z]) => [x, -z] as const), h, Math.min(bevel, h * 0.45)).rotateX(-Math.PI / 2);
}

/** Half outline on the +X side, bottom to top, closed by its mirror image. */
export function mirrored(half: ReadonlyArray<Point>): Point[] {
  return [...half, ...[...half].reverse().map(([x, y]) => [-x, y] as const)];
}

/** Rectangle with cut corners, for `tile` and `plate`. */
export function cut(w: number, h: number, corner: number): Point[] {
  const x = w / 2;
  const y = h / 2;
  return [[x, -y + corner], [x, y - corner], [x - corner, y], [-x + corner, y], [-x, y - corner], [-x, -y + corner], [-x + corner, -y], [x - corner, -y]];
}

const STROKES: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };

/** Work surface on a tilted plate. Places are [across, off the plate, downhill], so details sit exactly on the slope. */
export class Slope {
  private readonly c: number;
  private readonly s: number;

  constructor(readonly rig: Rig, readonly at: Vec3, readonly pitch: number) {
    this.c = Math.cos(pitch);
    this.s = Math.sin(pitch);
  }

  /** `spin` turns the shape about the plate normal; `mirror` repeats it at the opposite `across`. */
  add(geometry: BufferGeometry, surface: Surface, [x, up, down]: Vec3, spin = 0, mirror = false): this {
    const y = this.at[1] + up * this.c - down * this.s;
    const z = this.at[2] + up * this.s + down * this.c;
    if (mirror) this.rig.add(spin ? geometry.clone().rotateY(-spin) : geometry, surface, [this.at[0] - x, y, z], [this.pitch, 0, 0]);
    this.rig.add(spin ? geometry.clone().rotateY(spin) : geometry, surface, [this.at[0] + x, y, z], [this.pitch, 0, 0]);
    return this;
  }

  /** Recessed louvre: frame, dark well and tilted slats across the slope. */
  louvre(at: Vec3, w: number, d: number, slats: number, frame: Surface, slat: Surface): this {
    const [x, up, down] = at;
    this.add(tile(cut(w, d, Math.min(w, d) * 0.16), 0.024, 0.008), frame, [x, up + 0.006, down]);
    this.add(chip(w * 0.82, 0.008, d * 0.76), T.black, [x, up + 0.017, down]);
    for (let i = 0; i < slats; i++) this.add(chip(w * 0.8, 0.014, (d * 0.7) / slats * 0.5), slat, [x, up + 0.022, down + ((i + 0.5) / slats - 0.5) * d * 0.72]);
    return this;
  }

  rivets(points: ReadonlyArray<Point>, surface: Surface, up = 0, r = 0.013, mirror = false): this {
    for (const [x, down] of points) this.add(rod(r, 0.016, 6, r * 0.8), surface, [x, up + 0.006, down], 0, mirror);
    return this;
  }

  stencil(at: Vec3, text: string, size: number, surface: Surface = T.mark): this {
    const [x0, up, down] = at;
    const w = size * 0.55;
    const t = size * 0.15;
    [...text].forEach((ch, i) => {
      const x = x0 + (i - (text.length - 1) / 2) * size * 0.85;
      for (const k of STROKES[ch] ?? '') {
        if (k === 'a' || k === 'g' || k === 'd') this.add(chip(w, 0.008, t), surface, [x, up, down + (k === 'a' ? -1 : k === 'd' ? 1 : 0) * (size - t) / 2]);
        else this.add(chip(t, 0.0076, size / 2), surface, [x + (k === 'b' || k === 'c' ? 1 : -1) * (w - t) / 2, up, down + (k === 'b' || k === 'f' ? -1 : 1) * size / 4]);
      }
    });
    return this;
  }

  /** Thin painted warning triangle pointing uphill. */
  triangle(at: Vec3, size: number, surface: Surface): this {
    const h = size * 0.87;
    return this.add(tile([[-size / 2, h / 2], [size / 2, h / 2], [0, -h / 2]], 0.008, 0.002), surface, at)
      .add(tile([[-size * 0.26, h * 0.32], [size * 0.26, h * 0.32], [0, -h * 0.14]], 0.01, 0.002), T.black, at);
  }
}

/**
 * Models one side in a frame that looks along +Z and repeats it round the centre. The shapes are made and measured only once, which
 * is most of the cost. `partOf` may send the copies to parts of their own.
 */
export function around(b: ModelBuilder, part: string, turns: ReadonlyArray<number>, make: (f: Rig) => void, partOf?: (part: string, turn: number) => string): void {
  const takes: [string, BufferGeometry, Surface, Placement][] = [];
  const recorder = { add(name: string, geometry: BufferGeometry, surface: Surface, at: Placement = {}) { takes.push([name, geometry, surface, at]); } };
  make(new Rig(recorder as unknown as ModelBuilder, part));
  for (const turn of turns) {
    const angle = (turn / 4) * TAU;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (const [name, geometry, surface, { at: [x, y, z] = [0, 0, 0], rot: [rx, ry, rz] = [0, 0, 0], scale }] of takes) {
      b.add(partOf ? partOf(name, turn) : name, geometry, surface, { at: [x * c + z * s, y, z * c - x * s], rot: [rx, ry + angle, rz], scale });
    }
  }
}
export const SIDES = [0, 1, 2, 3] as const;
export const CORNERS = [0.5, 1.5, 2.5, 3.5] as const;
