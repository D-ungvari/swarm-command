import { MeshoptSimplifier } from 'meshoptimizer';

/** Stretch of the index buffer that draws one detail level. */
export interface LodRange { start: number; count: number }

/**
 * As shares of the model's size: how far a soft surface may move (`error`), how far a plate may (`sink`; more would swallow the
 * plates lying on it) and which share of its thickness it may lose at most (keeps rods and thin plates whole), and the largest
 * separate piece that may be left out (`drop`). A corner takes an existing vertex if its normal is off by no more than `fit` (cosine);
 * otherwise it gets a new one, and those cost memory.
 */
const LEVELS = [
  { keep: 0.45, error: 0.02, sink: 0.006, share: 0.25, drop: 0.035, fit: 0.88 },
  { keep: 0.16, error: 0.06, sink: 0.009, share: 0.3, drop: 0.1, fit: 0.7 },
] as const;
/** Normal, colour, and the share of team colour: without the last one, plates lose the colour of their owner to their rims. */
const TRAIT_WEIGHTS = [0.35, 0.35, 0.35, 0.25, 0.25, 0.25, 0.4];
const TRAITS = TRAIT_WEIGHTS.length;

let ready = false;
/** `computeLods` works once this has resolved. */
export const simplifierReady: Promise<void> = MeshoptSimplifier.ready.then(() => { ready = MeshoptSimplifier.supported; });
export function canSimplify(): boolean { return ready; }

/** What the reduction needs to know of a model: plain arrays, so that it can travel to a worker. */
export interface LodInput {
  index: Uint16Array | Uint32Array;
  position: Float32Array;
  /** Four signed bytes per vertex, the last one unused. */
  normal: Int8Array;
  color: Uint8Array;
  shape: Uint8Array;
  /** Number of the moving part, per vertex. */
  part: Uint8Array;
}

export interface LodResult {
  /** Triangles of all levels, one after the other. */
  index: Uint16Array | Uint32Array;
  ranges: LodRange[];
  /** Vertices to append: the one that gives colour and wear, the one that gives the place, and the normal as in LodInput. */
  source: Uint32Array;
  place: Uint32Array;
  normal: Int8Array;
}

/**
 * Lighter versions of a model, behind the full one in one index buffer. All levels share the vertices, so switching
 * is only a different draw range. Each moving part is reduced alone and never fuses with its neighbour.
 */
export function computeLods(input: LodInput): LodResult {
  const { index: full, position, color, shape, part } = input;
  const vertices = position.length / 3;
  const extra: ExtraVertices = { source: [], place: [], normal: [], known: new Map(), first: vertices };
  const normal = new Float32Array(vertices * 3);
  const traits = new Float32Array(vertices * TRAITS);
  const chamfer = new Uint8Array(vertices);
  for (let v = 0; v < vertices; v++) {
    chamfer[v] = shape[v * 4 + 2] > 127 ? 1 : 0;
    for (let k = 0; k < 3; k++) {
      traits[v * TRAITS + k] = normal[v * 3 + k] = input.normal[v * 4 + k] / 127;
      traits[v * TRAITS + 3 + k] = color[v * 4 + k] / 255;
    }
    traits[v * TRAITS + 6] = color[v * 4 + 3] / 255;
  }

  const welded = MeshoptSimplifier.generatePositionRemap(position, 3);
  const scale = MeshoptSimplifier.getScale(position, 3);
  const byPart = new Map<number, number[]>();
  for (let i = 0; i < full.length; i += 3) {
    const owner = part[full[i]];
    let list = byPart.get(owner);
    if (!list) byPart.set(owner, list = []);
    list.push(full[i], full[i + 1], full[i + 2]);
  }

  const pieces = [...byPart.values()].map((list) => ({ indices: new Uint32Array(list), own: ownVertices(list, position, traits, scale) }));

  const ranges: LodRange[] = [{ start: 0, count: full.length }];
  const chunks: Array<Uint16Array | Uint32Array> = [full];
  let length = full.length;
  for (const level of LEVELS) {
    const start = length;
    for (const { indices, own } of pieces) {
      const target = Math.max(36, Math.floor((indices.length * level.keep) / 3) * 3);
      let reduced: Uint32Array = indices;
      if (indices.length > target) {
        [reduced] = MeshoptSimplifier.simplifyWithAttributes(own.indices, own.position, 3, own.traits, TRAITS, own.weights, null, target, level.error * own.ratio);
        for (let i = 0; i < reduced.length; i++) reduced[i] = own.vertices[reduced[i]];
        // Bevelled plates have a separate vertex per face and barely shrink that way
        if (reduced.length > target * 1.3) reduced = simplifyHardSurface(indices, position, normal, chamfer, welded, target, Math.min(MAX_SINK, level.sink * scale), level.share, level.drop * scale, level.fit, extra);
      }
      chunks.push(reduced);
      length += reduced.length;
    }
    ranges.push({ start, count: length - start });
  }

  const added = extra.source.length;
  const merged = new (vertices + added <= 65535 ? Uint16Array : Uint32Array)(length);
  let offset = 0;
  for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.length; }
  const normals = new Int8Array(added * 4);
  for (let i = 0; i < added; i++) for (let k = 0; k < 3; k++) normals[i * 4 + k] = Math.round(extra.normal[i * 3 + k] * 127);
  return { index: merged, ranges, source: Uint32Array.from(extra.source), place: Uint32Array.from(extra.place), normal: normals };
}

interface OwnVertices { indices: Uint32Array; vertices: Uint32Array; position: Float32Array; traits: Float32Array; weights: number[]; ratio: number }

/**
 * A part with only its own vertices: the simplifier reads all it is given, so its time would grow with parts times vertices.
 * It measures errors against the size of what it gets; `ratio` turns limits and weights meant for the whole model into the part's.
 */
function ownVertices(list: number[], position: Float32Array, traits: Float32Array, scale: number): OwnVertices {
  const local = new Map<number, number>();
  const indices = new Uint32Array(list.length);
  for (let i = 0; i < list.length; i++) {
    let own = local.get(list[i]);
    if (own === undefined) local.set(list[i], own = local.size);
    indices[i] = own;
  }
  const vertices = Uint32Array.from(local.keys());
  const place = new Float32Array(vertices.length * 3);
  const trait = new Float32Array(vertices.length * TRAITS);
  for (let i = 0; i < vertices.length; i++) {
    for (let k = 0; k < 3; k++) place[i * 3 + k] = position[vertices[i] * 3 + k];
    for (let k = 0; k < TRAITS; k++) trait[i * TRAITS + k] = traits[vertices[i] * TRAITS + k];
  }
  const ratio = scale / (MeshoptSimplifier.getScale(place, 3) || scale);
  return { indices, vertices, position: place, traits: trait, weights: TRAIT_WEIGHTS.map((weight) => weight * ratio), ratio };
}

/** Corners the full model has no vertex for: a bevel is gone and its flat neighbours now meet where only slanted normals were. */
interface ExtraVertices {
  /** Vertex that gives colour and wear, vertex that gives the place, and the normal, for each new one. */
  source: number[]; place: number[]; normal: number[];
  known: Map<string, number>;
  first: number;
}

/** One closed or open piece of a part, with a vertex list of its own. */
interface Shell { shape: number[]; corners: number[]; size: number; thickness: number }

/** Split triangles into pieces that share no corner. */
function shellsOf(indices: Uint32Array, position: Float32Array, welded: Uint32Array): Shell[] {
  const root = new Map<number, number>();
  const find = (at: number): number => {
    let top = at;
    while (root.get(top) !== top) top = root.get(top)!;
    root.set(at, top);
    return top;
  };
  for (const v of indices) root.set(welded[v], welded[v]);
  for (let i = 0; i < indices.length; i += 3) {
    const a = find(welded[indices[i]]);
    root.set(find(welded[indices[i + 1]]), a);
    root.set(find(welded[indices[i + 2]]), a);
  }
  const shells = new Map<number, Shell>();
  const local = new Map<number, number>();
  for (const v of indices) {
    const at = welded[v];
    const key = find(at);
    let shell = shells.get(key);
    if (!shell) shells.set(key, shell = { shape: [], corners: [], size: 0, thickness: 0 });
    let own = local.get(at);
    if (own === undefined) { local.set(at, own = shell.corners.length); shell.corners.push(at); }
    shell.shape.push(own);
  }
  for (const shell of shells.values()) {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const at of shell.corners) for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], position[at * 3 + k]);
      high[k] = Math.max(high[k], position[at * 3 + k]);
    }
    const spans = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
    shell.size = Math.hypot(spans[0], spans[1], spans[2]);
    shell.thickness = Math.min(spans[0], spans[1], spans[2], thicknessOf(shell, position));
  }
  return [...shells.values()];
}

/** Thickness by volume and surface, so that it holds for slanted pieces too: three halves of a plate's thickness, three quarters of a rod's diameter. */
function thicknessOf(shell: Shell, position: Float32Array): number {
  const { shape, corners } = shell;
  const o = corners[0] * 3;
  let volume = 0;
  let area = 0;
  for (let i = 0; i < shape.length; i += 3) {
    const a = corners[shape[i]] * 3;
    const b = corners[shape[i + 1]] * 3;
    const c = corners[shape[i + 2]] * 3;
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    area += Math.hypot(nx, ny, nz) / 2;
    volume += ((position[a] - position[o]) * nx + (position[a + 1] - position[o + 1]) * ny + (position[a + 2] - position[o + 2]) * nz) / 6;
  }
  return area > 0 ? (3 * Math.abs(volume)) / area : 0;
}

/** Never move a surface further than this, in tiles: plates are about as thin on large models as on small ones. */
const MAX_SINK = 0.012;

/**
 * Reduce plates and machine parts piece by piece. The bare shape needs a vertex list of its own: the simplifier holds every corner
 * that has more than two vertices in its place, used or not, and at a bevelled corner there are always three.
 * If that is not enough, the smallest pieces are left out. The target is a wish: outlines come first.
 */
function simplifyHardSurface(
  indices: Uint32Array, position: Float32Array, normal: Float32Array, chamfer: Uint8Array, welded: Uint32Array,
  target: number, sink: number, share: number, drop: number, fit: number, extra: ExtraVertices,
): Uint32Array {
  const twins = new Map<number, number[]>();
  for (const v of indices) {
    const list = twins.get(welded[v]);
    if (!list) twins.set(welded[v], [v]); else if (!list.includes(v)) list.push(v);
  }

  const kept: Array<{ shell: Shell; shape: Uint32Array }> = [];
  let total = 0;
  for (const shell of shellsOf(indices, position, welded)) {
    const points = new Float32Array(shell.corners.length * 3);
    shell.corners.forEach((at, i) => { for (let k = 0; k < 3; k++) points[i * 3 + k] = position[at * 3 + k]; });
    const goal = Math.max(12, Math.floor((shell.shape.length * target) / indices.length / 3) * 3);
    const bound = Math.min(sink, shell.thickness * share);
    let shape = new Uint32Array(shell.shape);
    if (shape.length > goal) [shape] = MeshoptSimplifier.simplify(shape, points, 3, goal, bound, ['ErrorAbsolute']) as [Uint32Array<ArrayBuffer>, number];
    kept.push({ shell, shape });
    total += shape.length;
  }
  kept.sort((a, b) => a.shell.size - b.shell.size);
  let first = 0;
  while (total > target && first < kept.length - 1 && kept[first].shell.size < drop) {
    // Pieces of one size belong together, such as bolts or track links: all of them go or none
    const { size } = kept[first].shell;
    while (first < kept.length - 1 && kept[first].shell.size < size * 1.03) total -= kept[first++].shape.length;
  }

  const result = new Uint32Array(total);
  let at = 0;
  for (let i = first; i < kept.length; i++) {
    const { shell, shape } = kept[i];
    for (let t = 0; t < shape.length; t += 3) at = addFace(shell, shape[t], shape[t + 1], shape[t + 2], at);
  }
  return result;

  /** Give each corner of a new face the original vertex whose normal suits it; if one has none, the face gets vertices of its own. */
  function addFace(shell: Shell, i0: number, i1: number, i2: number, out: number): number {
    const places = [shell.corners[i0], shell.corners[i1], shell.corners[i2]];
    const [a, b, c] = places.map((place) => place * 3);
    const ux = position[b] - position[a];
    const uy = position[b + 1] - position[a + 1];
    const uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a];
    const vy = position[c + 1] - position[a + 1];
    const vz = position[c + 2] - position[a + 2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length; ny /= length; nz /= length;
    const fitOf = (v: number): number => normal[v * 3] * nx + normal[v * 3 + 1] * ny + normal[v * 3 + 2] * nz;
    let fits = true;
    for (let k = 0; k < 3; k++) {
      let bestScore = -Infinity;
      for (const twin of twins.get(places[k])!) {
        // A flat face must not pick up the worn look of the chamfer next to it
        const score = fitOf(twin) - chamfer[twin] * 0.05;
        if (score > bestScore) { bestScore = score; result[out + k] = twin; }
      }
      fits &&= fitOf(result[out + k]) >= fit;
    }
    if (!fits) {
      const sample = likeness(shell, fitOf);
      for (let k = 0; k < 3; k++) result[out + k] = extraVertex(sample, places[k], nx, ny, nz);
    }
    return out + 3;
  }

  /** The vertex of a piece that lay on the surface a new face replaces. */
  function likeness(shell: Shell, fitOf: (v: number) => number): number {
    let best = shell.corners[0];
    let bestScore = -Infinity;
    for (const corner of shell.corners) for (const twin of twins.get(corner)!) {
      const score = fitOf(twin) - chamfer[twin] * 0.2;
      if (score > bestScore) { bestScore = score; best = twin; }
    }
    return best;
  }

  function extraVertex(source: number, place: number, nx: number, ny: number, nz: number): number {
    const key = `${source} ${place} ${Math.round(nx * 50)} ${Math.round(ny * 50)} ${Math.round(nz * 50)}`;
    let index = extra.known.get(key);
    if (index === undefined) {
      extra.known.set(key, index = extra.first + extra.source.length);
      extra.source.push(source);
      extra.place.push(place);
      extra.normal.push(nx, ny, nz);
    }
    return index;
  }
}
