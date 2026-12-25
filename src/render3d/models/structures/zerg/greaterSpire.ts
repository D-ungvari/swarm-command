import { CatmullRomCurve3, Vector3 } from 'three';
import { ModelBuilder, noise3, smooth, TAU, type AnimState, type Model, type Poses, type Vec3 } from '../../../kit';
import { cuffedHorn, HORN, patch } from './denKit';
import { along, glowPair, grown, mix, polar, sac, scale, shell, step, tusk } from './shared';
import { addSpire, animateSpire, EMBER, GLOW, HORNEDGE, HORNSHELL, HOT, LEAF, LIPS, SKIN, SKIN_DARK, tip } from './spire';

/** Bearing and size of the claws that have risen round the tower, between its wings. */
const CLAWS: ReadonlyArray<readonly [number, number]> = [[0.42, 1.06], [1.7, 0.96], [2.74, 1.04], [-1.84, 0.98], [-0.62, 1]];
const CLAW = CLAWS.map(([a], i) => ({ name: `claw${i}`, sin: Math.sin(a), cos: Math.cos(a) }));
/** From the ground outward, up, and in again over the tower: height and distance from the middle. */
const CLAW_COURSE: ReadonlyArray<readonly [number, number]> = [[-0.05, 0.8], [0.32, 0.98], [0.85, 1.06], [1.4, 0.98], [1.9, 0.78], [2.28, 0.5]];

/** Broad petals that have burst from the crown. */
const PETALS = 5;
const petalBearing = (i: number): number => ((i + 0.5) / PETALS) * TAU + 0.2;
const PETAL = Array.from({ length: PETALS }, (_, i) => ({ name: `petal${i}`, sin: Math.sin(petalBearing(i)), cos: Math.cos(petalBearing(i)) }));
const HINGE = [2.34, 0.42] as const;
const MIDRIB = new CatmullRomCurve3([[2.3, 0.36], [2.46, 0.62], [2.66, 0.86], [2.96, 1.06], [3.3, 1.16], [3.62, 1.12]].map(([y, z]) => new Vector3(0, y, z)), false, 'centripetal');
/** How much taller and wider the tower itself has grown. */
const TALLER = 1.14;
const WIDER = 1.06;

/**
 * What a Spire turns into: the same tower inside a cage of five huge claws, with a crown of burning petals broader than its foot.
 * `alt` is the share of the change that is still to come: at 1 it is the Spire.
 */
export function greaterSpire(): Model {
  const b = new ModelBuilder();
  addSpire(b);
  CLAWS.forEach((_, i) => addClaw(b, i));
  for (let i = 0; i < PETALS; i++) addPetal(b, i);
  return b.build({ height: 4.1, radius: 1.16 }, animate);
}

function addClaw(b: ModelBuilder, i: number): void {
  const [a, size] = CLAWS[i];
  const { name, sin, cos } = CLAW[i];
  const at = ([y, r]: readonly [number, number]): Vec3 => [0, y * size, r];
  const placed = { rot: [0, a, 0] as Vec3 };
  b.part(name, [sin * 0.86, 0, cos * 0.86], 'root');
  b.addSculpt(name, tusk(CLAW_COURSE.map(at), [0.17, 0.15, 0.13, 0.11, 0.075, 0.002], {
    segments: 9, steps: 20, rings: 9, ringDepth: 0.16, up: [1, 0, 0],
    paint: (u, x, y, z) => {
      const n = noise3(x * 7 + i, y * 6, z * 7);
      return u < 0.55 ? mix(mix(SKIN_DARK, SKIN, step(0.02, 0.2, u)), HORNSHELL, step(0.18, 0.4, u + n * 0.08)) : mix(HORNSHELL, HORN.tip, step(0.6, 0.92, u + n * 0.05));
    },
  }), placed);
  // Two plates in the owner's colour ride on its back, one under the other
  const back = (y: number, r: number): Vec3 => [0, y * size, r + 0.09];
  b.addSculpt(name, shell([back(0.12, 0.92), back(0.5, 1.03), back(0.92, 1.06), back(1.2, 1.09)], [0.1, 0.17, 0.15, 0.012],
    { arch: 1.25, up: [0, 0.2, 1], steps: 10, across: 6, rings: 3, ringDepth: 0.03, keel: 0.045, thickness: 0.035, colour: LEAF, rim: LIPS }), placed);
  b.addSculpt(name, shell([back(0.86, 1.05), back(1.2, 1.02), back(1.52, 0.93), back(1.76, 0.88)], [0.07, 0.13, 0.11, 0.01],
    { arch: 1.25, up: [0, 0.5, 1], steps: 9, across: 6, rings: 2, ringDepth: 0.03, keel: 0.04, thickness: 0.03, colour: LEAF, rim: LIPS }), placed);
  // Barbs along the inside, and a lit blister at the foot
  for (const [y, r, long] of [[0.72, 0.96, 0.16], [1.22, 0.9, 0.14]] as const) cuffedHorn(b, name, [0, y * size, r], [0, 0.05, -long], 0.04, { curl: [0, 0.08, 0], segments: 5, steps: 5 }, placed);
  for (const side of [1, -1]) {
    b.addSculpt(name, sac([side * 0.15, 0.13, 0.86], side > 0 ? 0.13 : 0.1, glowPair(0x6d1064, 0xff8ae0, 0.9), i * 2 + (side > 0 ? 1 : 0), 0.8, 10), placed);
  }
}

/** A petal at the front, `u` -1..1 across and `v` 0..1 from its hinge to its tip. */
function petal(u: number, v: number): Vec3 {
  const q = MIDRIB.getPointAt(v);
  const t = MIDRIB.getTangentAt(v);
  const w = along([0.1, 0.24, 0.37, 0.43, 0.38, 0.24, 0.004], v) * (1 + 0.05 * Math.sin(v * 26));
  // Hollow like a spoon, with a sharp keel behind
  const fold = u * u * w * 0.55 - Math.max(0, 1 - Math.abs(u) * 6) * 0.03;
  return [-u * w, q.y + t.z * fold, q.z - t.y * fold];
}

function addPetal(b: ModelBuilder, i: number): void {
  const a = petalBearing(i);
  const { name, sin, cos } = PETAL[i];
  const placed = { rot: [0, a, 0] as Vec3 };
  b.part(name, [sin * HINGE[1], HINGE[0], cos * HINGE[1]], 'crown');
  b.addSculpt(name, patch(10, 13, (u, v) => petal(u * 2 - 1, v), (u, v, q) => {
    const w = Math.abs(u * 2 - 1);
    const n = noise3(q[0] * 8 + i, q[1] * 8, q[2] * 8);
    // Fire runs from the root along the midrib and out through the veins
    const vein = Math.max(0, 1 - Math.abs(Math.sin((w * 2.6 - v * 3) * Math.PI)) * 2.6) * step(0.9, 0.3, v);
    const heart = step(0.34, 0, w) * step(0.95, 0.35, v);
    const body = mix(mix(EMBER, LEAF, step(0.2, 0.62, v + n * 0.1)), SKIN_DARK, step(0.3, 0.75, w) * 0.35);
    return mix(mix(body, mix(HOT, GLOW, v), Math.max(vein * 0.7, heart)), LIPS, Math.max(step(0.68, 0.95, w), step(0.88, 1, v)));
  }, 0.045), placed);
  // Horn along the back of it that ends in a hook
  const back = [0, 0.25, 0.5, 0.75, 1].map((v): Vec3 => { const q = MIDRIB.getPointAt(v); const t = MIDRIB.getTangentAt(v); return [0, q.y - t.z * 0.06, q.z + t.y * 0.06]; });
  const [, y, z] = back[4];
  b.addSculpt(name, tusk([...back, [0, y + 0.2, z - 0.09]], [0.085, 0.07, 0.056, 0.046, 0.036, 0.001], {
    segments: 7, steps: 16, rings: 6, ringDepth: 0.12, up: [1, 0, 0], paint: (u) => mix(mix(HORNSHELL, HORNEDGE, step(0.3, 0.7, u)), HORN.tip, step(0.8, 0.97, u)),
  }), placed);
}

function animate(p: Poses, s: AnimState): void {
  animateSpire(p, s);
  const clock = s.time + s.seed * 37;
  const alive = 1 - smooth(s.death * 3);
  const work = s.busy * alive;
  // While a Spire is changing, the claws break the ground first and the petals open last
  const done = Math.min(1 - Math.max(0, Math.min(1, s.alt)), s.build);
  const size = smooth(done * 1.6);
  p.root.sx *= 1 + (WIDER - 1) * size;
  p.root.sz *= 1 + (WIDER - 1) * size;
  p.root.sy *= 1 + (TALLER - 1) * size;
  for (let i = 0; i < CLAWS.length; i++) {
    const { name, sin, cos } = CLAW[i];
    const q = p[name];
    const out = grown(done, 0.02 + i * 0.05, 0.5 + i * 0.05);
    scale(q, out);
    // They flex one after the other, wider at work; on the way up they come out of the ground pointing at the sky
    const flex = Math.sin(clock * 0.7 - i * 1.25) * 0.025 + Math.max(0, Math.sin(clock * 1.9 - i * 1.25)) * 0.07 * work;
    const fall = smooth((s.death - 0.2 - i * 0.07) * 3);
    tip(q, sin, cos, flex * alive + (1 - Math.min(1, out)) * 0.35 + fall * 1.25);
  }
  for (let i = 0; i < PETALS; i++) {
    const { name, sin, cos } = PETAL[i];
    const q = p[name];
    const out = grown(done, 0.5 + i * 0.04, 0.84 + i * 0.04);
    scale(q, out);
    const wave = Math.sin(clock * 0.8 - i * 1.3) * 0.05 + work * Math.sin(clock * 2.6 - i * 1.3) * 0.1;
    // Closed over the sac as a bud, open when grown; at the end they hang
    tip(q, sin, cos, (wave + work * 0.1) * alive - (1 - Math.min(1, out)) * 1.1 + smooth(s.death * 2.4 - i * 0.12) * 0.9);
  }
}
