import {
  clamp01, Detail, ModelBuilder, noise3, S, smooth, sphere, TAU, tint,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { burrow, mix, plant, tube, type LegRest } from './anatomy';
import { blob } from './acidKit';
import { brokenGround, loft } from './carapace';
import { emptied, fluted, footing, kneeAt, level, nowAndThen, Patchwork, rearUp, ridgePlate, step, type Ridge } from './hostKit';

/** Shell, rims and muscle match the Locusts it carries. */
const SHELL = tint(S.chitin, 0x6b4f33, { rough: 0.6 });
const SHELL_DARK = tint(S.chitin, 0x2c2019);
const SHELL_EDGE = tint(S.chitin, 0xa88a58, { rough: 0.58 });
const HORN = tint(S.bone, 0x7a603c);
const HORN_DARK = tint(S.bone, 0x33261d);
const SPUR = tint(S.bone, 0xdccfae);
const TEAM = tint(S.chitinTeam, 0x74564e, { team: 0.86, rough: 0.58 });
/** Rim of the nest: the widest line of it from above, so the owner's colour runs all round there. */
const RIM_TEAM = tint(S.chitinTeam, 0xb8786c, { team: 0.92, rough: 0.5 });
const FLESH = tint(S.flesh, 0x6e4468);
const FLESH_DARK = tint(S.fleshDark, 0x2c1828);
const MAW = tint(S.flesh, 0x8a2c44);
const GILL = tint(S.flesh, 0x7c4a6e);
const PIT: Surface = { color: 0x9a1c50, metal: 0, rough: 0.24, glow: 0.2, team: 0.6, detail: Detail.Membrane };
const PIT_HOT: Surface = { color: 0xff5a8c, metal: 0, rough: 0.2, glow: 0.8, team: 0.4, detail: Detail.Membrane };
const PIT_DEEP: Surface = { color: 0x4a1434, metal: 0, rough: 0.3, glow: 0.06, team: 0.3, detail: Detail.Membrane };
const EGG: Surface = { color: 0xf2488a, metal: 0, rough: 0.1, glow: 0.35, team: 0.3, detail: Detail.Fluid };
const EGG_LIT: Surface = { color: 0xff9cc6, metal: 0, rough: 0.08, glow: 0.55, detail: Detail.Fluid };
const LARVA: Surface = { color: 0x5a1038, metal: 0, rough: 0.12, glow: 0.08, detail: Detail.Fluid };
const SPORE: Surface = { color: 0xc8f050, metal: 0, rough: 0.2, glow: 1.2, detail: Detail.Light };
const GRUB: Surface = { color: 0x9c6c94, metal: 0, rough: 0.3, team: 0.7, detail: Detail.Flesh };

const PIVOT: Vec3 = [0, 0.42, 0];
const CAP: Vec3 = [0, 0.89, -0.15];
/** The cap leans back, so its cells face the sky behind the head. */
const CAP_TILT = -0.27;
const CAP_X = 0.56;
const CAP_Z = 0.53;
const DOME = 0.235;

/** Cell centres on the unit disc, the egg radius for those that carry one, and the lid of the cage they belong to. */
const CELLS: ReadonlyArray<readonly [x: number, z: number, egg: number, lid: 'cap' | 'lidL' | 'lidR' | 'lidF']> = [
  [0.17, 0.1, 0.085, 'cap'], [-0.21, -0.05, 0, 'cap'], [0.04, 0.66, 0, 'lidF'], [0.55, 0.44, 0.062, 'lidR'], [0.68, -0.1, 0.066, 'lidR'], [0.44, -0.56, 0, 'cap'],
  [-0.04, -0.52, 0.078, 'cap'], [-0.52, -0.48, 0, 'cap'], [-0.7, 0.06, 0.07, 'lidL'], [-0.46, 0.5, 0.06, 'lidL'],
];
const EGGS = { cap: 'eggsC', lidL: 'eggsL', lidR: 'eggsR', lidF: 'eggsC' } as const;
const RIDGE: Ridge = [[0.86, 0.2, 0.05, 0.045], [0.7, 0.31, 0.115, 0.1], [0.5, 0.44, 0.165, 0.15], [0.29, 0.56, 0.2, 0.19], [0.06, 0.62, 0.2, 0.2]];

const RUMP: Ridge = [[-0.18, 0.55, 0.18, 0.17], [-0.36, 0.49, 0.17, 0.16], [-0.5, 0.38, 0.12, 0.12], [-0.6, 0.29, 0.06, 0.06]];

/** Legs as [upper, lower, foot, side, place in the gait, front]: one foot after the other, never two of a side at once. */
const LEGS = [
  ['legBL', 'shinBL', 'footBL', 1, 0, 0], ['legFL', 'shinFL', 'footFL', 1, 0.25, 1],
  ['legBR', 'shinBR', 'footBR', -1, 0.5, 0], ['legFR', 'shinFR', 'footFR', -1, 0.75, 1],
] as const;
const STANCE = 0.68;
const STRIDE = 1.02;
const TURN_RADIUS = 0.8125;
/** Seconds the eggs take to swell again after a brood has left, a little less than the wait for the next. */
const REGROW = 40;
/** Seconds after the call at which the locusts stand on the ground. */
const HATCH = 0.3;

/** Height of the ankle; the paw below it stays level. */
const ANKLE = 0.07;

const jointsOf = (side: number, front: number): LegRest => {
  const hip: Vec3 = front ? [0.18 * side, 0.4, 0.2] : [0.18 * side, 0.38, -0.2];
  const foot: Vec3 = front ? [0.68 * side, ANKLE, 0.54] : [0.64 * side, ANKLE, -0.58];
  return { hip, knee: kneeAt(hip, foot, front ? 0.8 : 0.7, front ? 0.55 : 0.5), foot };
};
const REST = LEGS.map(([, , , side, , front]) => jointsOf(side, front));

/** Point on the cap in its own frame: `x`, `z` on the unit disc, raised along the dome's normal. */
function onCap(x: number, z: number, lift: number): Vec3 {
  const r2 = x * x + z * z;
  const nx = (x * 2 * DOME) / CAP_X;
  const nz = (z * 2 * DOME) / CAP_Z;
  const n = Math.hypot(nx, 1, nz);
  return [x * CAP_X + (nx / n) * lift, DOME * (1 - r2) + lift / n, z * CAP_Z + (nz / n) * lift];
}

/** Outline of cell `i`: the disc cut down by the line halfway to every neighbour. */
function cellOutline(i: number): Array<[number, number]> {
  const [cx, cz] = CELLS[i];
  let shape: Array<[number, number]> = Array.from({ length: 28 }, (_, k) => [Math.cos((k / 28) * Math.PI * 2) * 0.93, Math.sin((k / 28) * Math.PI * 2) * 0.93]);
  CELLS.forEach(([ox, oz], j) => {
    if (j === i) return;
    const nx = ox - cx;
    const nz = oz - cz;
    const limit = (ox * ox + oz * oz - cx * cx - cz * cz) / 2;
    const cut: Array<[number, number]> = [];
    shape.forEach((p, k) => {
      const q = shape[(k + 1) % shape.length];
      const a = p[0] * nx + p[1] * nz - limit;
      const b = q[0] * nx + q[1] * nz - limit;
      if (a <= 0) cut.push(p);
      if (a * b < 0) cut.push([p[0] + (q[0] - p[0]) * (a / (a - b)), p[1] + (q[1] - p[1]) * (a / (a - b))]);
    });
    shape = cut;
  });
  return shape;
}

/** Brood cells of one lid: raised walls, sloping sides, glowing floors and a dark underside. */
function honeycomb(lid: string): Sculpt {
  if (skeleton.on) return stubSculpt();
  const work = new Patchwork();
  CELLS.forEach((cell, i) => {
    if (cell[3] !== lid) return;
    const shape = cellOutline(i);
    let mx = 0;
    let mz = 0;
    for (const [x, z] of shape) { mx += x / shape.length; mz += z / shape.length; }
    // Even points around the outline
    const lengths = shape.map((p, k) => Math.hypot(p[0] - shape[(k + 1) % shape.length][0], p[1] - shape[(k + 1) % shape.length][1]));
    const total = lengths.reduce((a, b) => a + b, 0);
    const n = 18;
    const rim: Array<[number, number]> = [];
    for (let k = 0, edge = 0, walked = 0; k < n; k++) {
      const at = (k / n) * total;
      while (walked + lengths[edge] < at) walked += lengths[edge++];
      const p = shape[edge];
      const q = shape[(edge + 1) % shape.length];
      const t = (at - walked) / lengths[edge];
      rim.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
    // Keep the corners, or neighbouring cells would leave holes where they meet
    let along = 0;
    shape.forEach((p, k) => {
      if (Math.hypot(p[0], p[1]) < 0.92 || lengths[k] > 0.25) rim[Math.round((along / total) * n) % n] = p;
      along += lengths[k];
    });
    const mean = rim.reduce((sum, [x, z]) => sum + Math.hypot(x - mx, z - mz), 0) / n;
    const ring = (inset: number, round: number, lift: number, paint: (k: number) => Surface): number[] => rim.map(([x, z], k) => {
      const d = Math.hypot(x - mx, z - mz);
      const r = Math.max(0.01, (d + (mean - d) * round) - inset);
      return work.vertex(onCap(mx + ((x - mx) / d) * r, mz + ((z - mz) / d) * r, lift + noise3(x * 5 + i, z * 5, k) * (lift > 0 ? 0.009 : 0.004)), paint(k));
    });
    const worn = (k: number): number => noise3(k * 0.9, i * 3.1, 2) * 0.5;
    const rings = [
      ring(0.004, 0, -0.05, () => SHELL_DARK),
      ring(0, 0, 0.004, (k) => mix(SHELL_DARK, SHELL, 0.55 + worn(k))),
      ring(0.032, 0.06, 0.03, (k) => mix(SHELL, SHELL_EDGE, 0.55 + worn(k))),
      ring(0.066, 0.2, 0.012, (k) => mix(SHELL, SHELL_DARK, 0.3 + worn(k))),
      ring(0.1, 0.35, -0.012, () => SHELL_DARK),
      ring(0.105, 0.4, -0.014, () => PIT_DEEP),
      ring(0.15, 0.5, -0.026, (k) => mix(PIT_DEEP, PIT, 0.55 + worn(k))),
      ring(mean * 0.5, 0.8, -0.036, (k) => mix(PIT, PIT_HOT, 0.08 + worn(k) * 0.4)),
      ring(mean * 0.76, 1, -0.034, () => mix(PIT, PIT_HOT, 0.75)),
    ];
    for (let r = 0; r < rings.length - 1; r++) work.strip(rings[r + 1], rings[r], true);
    const centre = work.vertex(onCap(mx, mz, -0.03), PIT_HOT);
    const inner = rings[rings.length - 1];
    for (let k = 0; k < n; k++) work.triangle(inner[k], centre, inner[(k + 1) % n]);
    const below = work.vertex(onCap(mx, mz, -0.055), SHELL_DARK);
    if (lid !== 'cap') for (let k = 0; k < n; k++) work.triangle(rings[0][(k + 1) % n], below, rings[0][k]);
  });
  return work.build();
}

/** Ragged skirt of the cap, and the gills that gather under it into the stalk. */
function skirt(): Sculpt {
  if (skeleton.on) return stubSculpt();
  const work = new Patchwork();
  const n = 64;
  const row = (radius: (k: number) => number, y: (k: number, r: number) => number, paint: (k: number) => Surface): number[] =>
    Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2;
      const r = radius(k);
      return work.vertex([Math.sin(a) * r * CAP_X, y(k, r), Math.cos(a) * r * CAP_Z], paint(k));
    });
  const dome = (r: number): number => DOME * (1 - r * r);
  // Teeth of uneven length around the edge
  const tooth = (k: number): number => {
    const f = (k / n) * 11 + Math.sin((k / n) * Math.PI * 6) * 0.3;
    return Math.max(0, 1 - Math.abs(f - Math.round(f)) * 2.3) ** 1.2 * (0.8 + noise3((Math.round(f) % 11) * 3.7, 1, 5) * 0.6);
  };
  const worn = (k: number): number => noise3(k * 0.7, 4, 9) * 0.3 + (k % 3 === 0 ? -0.22 : 0.08);
  const top = [
    row(() => 0.9, (_k, r) => dome(r) + 0.004, (k) => mix(SHELL_DARK, SHELL, 0.7 + worn(k))),
    row(() => 0.955, (_k, r) => dome(r) + 0.022, (k) => mix(mix(SHELL, SHELL_EDGE, 0.25 + worn(k)), RIM_TEAM, 0.85 + worn(k))),
    row((k) => 1.01 + tooth(k) * 0.05, (k) => dome(1) - 0.012 - tooth(k) * 0.012, (k) => mix(mix(SHELL_DARK, SHELL, 0.45 + worn(k) * 1.6), RIM_TEAM, 1 + worn(k))),
    row((k) => 1.02 + tooth(k) * 0.22, (k) => dome(1) - 0.058 - tooth(k) * 0.08, (k) => mix(mix(RIM_TEAM, SHELL, 0.25 + worn(k)), SHELL_EDGE, tooth(k) * 1.1 - 0.1 + worn(k))),
  ];
  for (let r = 0; r < top.length - 1; r++) work.strip(top[r + 1], top[r], true);
  const flute = (k: number): number => k % 2;
  const under = (k: number, t: number): Surface => mix(mix(SHELL_DARK, GILL, t), FLESH_DARK, flute(k) * 0.75);
  const low = [
    row((k) => 1.01 + tooth(k) * 0.2, (k) => dome(1) - 0.075 - tooth(k) * 0.083, () => SHELL_DARK),
    row(() => 0.93, () => -0.055, (k) => under(k, 0.4)),
    row((k) => 0.76 + flute(k) * 0.02, (k) => -0.07 + flute(k) * 0.02, (k) => under(k, 0.8)),
    row((k) => 0.58 - flute(k) * 0.03, (k) => -0.13 + flute(k) * 0.03, (k) => under(k, 1)),
    row((k) => 0.44 - flute(k) * 0.04, (k) => -0.21 + flute(k) * 0.02, (k) => under(k, 0.9)),
    row((k) => 0.35 - flute(k) * 0.03, () => -0.31, (k) => under(k, 0.6)),
    row((k) => 0.34 - flute(k) * 0.03, () => -0.46, (k) => under(k, 0.2)),
  ];
  for (let r = 0; r < low.length - 1; r++) work.strip(low[r + 1], low[r], true);
  return work.build();
}

/** Glassy egg with a curled larva showing through its wall. */
function egg(radius: number, seed: number): Sculpt {
  if (skeleton.on) return stubSculpt();
  const work = new Patchwork();
  const around = 14;
  const rows = 9;
  let previous: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const up = 1.3 - (j / rows) * 1.8;
    const ring: number[] = [];
    for (let k = 0; k < around; k++) {
      const a = (k / around) * Math.PI * 2;
      const x = Math.cos(up) * Math.sin(a);
      const y = Math.sin(up);
      const z = Math.cos(up) * Math.cos(a);
      const lean = seed * 2.1;
      // A hooked shadow around the side: thick head, thin tail
      const turn = ((a - lean + Math.PI * 4) % (Math.PI * 2)) / (Math.PI * 2);
      const curl = turn < 0.62 ? 0.95 - Math.abs(y - 0.42 - turn * 0.35) * (2.6 + turn * 5) : 0;
      const paint = mix(mix(EGG, EGG_LIT, (y - 0.5) * 1.6), LARVA, Math.max(curl, (0.05 - y) * 2.2));
      ring.push(work.vertex([x * radius, y * radius * 1.12, z * radius], paint));
    }
    if (j > 0) work.strip(ring, previous, true);
    else {
      const crown = work.vertex([0, radius * 1.12, 0], EGG_LIT);
      for (let k = 0; k < around; k++) work.triangle(crown, ring[k], ring[(k + 1) % around]);
    }
    previous = ring;
  }
  return work.build();
}

/** Newborn locust, still folded up: ringed grub with a horned hood and spores that already glow. */
function grub(side: number): Sculpt[] {
  const spine: Vec3[] = [[0.24 * side, 0.93, 0.03], [0.245 * side, 0.99, 0.08], [0.25 * side, 1.0, 0.16], [0.25 * side, 0.94, 0.23]];
  return [
    loft(spine, [0.03, 0.075, 0.08, 0.02], (t, a) => mix(mix(GRUB, EGG_LIT, 0.25 - Math.cos(a) * 0.5), Math.abs(Math.sin(t * 20)) > 0.6 ? SHELL_EDGE : SHELL_DARK, Math.cos(a) * 2 - 0.5), {
      segments: 10, steps: 12, side: [1, 0, 0], relief: (t) => Math.abs(Math.sin(t * 20)) * 0.02 - 0.008,
    }),
    fluted([[0.25 * side, 1.05, 0.15], [0.25 * side, 1.09, 0.1], [0.25 * side, 1.1, 0.02]], [0.03, 0.022, 0.001], () => SHELL_EDGE, { flutes: 3, steps: 3 }),
  ];
}

/** Walking brood nest: a low, scaled brawler that carries a mushroom cap of glowing cells full of locust eggs. */
export function swarmhost(): Model {
  const b = new ModelBuilder();
  const ct = Math.cos(CAP_TILT);
  const st = Math.sin(CAP_TILT);
  const hinge = (x: number, z: number): Vec3 => {
    const [px, py, pz] = onCap(x, z, 0);
    return [px, CAP[1] + py * ct - pz * st, CAP[2] + py * st + pz * ct];
  };
  b.part('body', PIVOT)
    .part('rump', [0, 0.42, -0.2], 'body')
    .part('cap', [0, 0.52, -0.1], 'body')
    .part('lidL', hinge(-0.93, 0.2), 'cap').part('lidR', hinge(0.93, 0.15), 'cap').part('lidF', hinge(0.05, 0.93), 'cap')
    .part('eggsC', [0, 0.98, -0.18], 'cap').part('eggsL', [-0.34, 0.92, -0.02], 'lidL').part('eggsR', [0.35, 0.92, -0.04], 'lidR')
    .part('broodL', [0.24, 0.96, 0.1], 'cap').part('broodR', [-0.24, 0.96, 0.1], 'cap')
    .part('head', [0, 0.42, 0.34], 'body')
    .part('jaw', [0, 0.25, 0.56], 'head');
  brokenGround(b, 0.68, 0.13);
  const horn = (t: number, groove: number): Surface => mix(mix(HORN_DARK, HORN, t * 3 + 0.2 - groove * 0.5), SPUR, t * 2 - 0.7 - groove * 0.25);
  const place = { at: CAP, rot: [CAP_TILT, 0, 0] as Vec3 };
  for (const lid of ['cap', 'lidL', 'lidR', 'lidF']) b.addSculpt(lid, honeycomb(lid), place);
  b.addSculpt('cap', skirt(), place);
  // The brood chamber: only seen while the cage is open
  b.addSculpt('cap', blob({ at: [0, 0.01, 0], radii: [0.455, 0.14, 0.43], grid: [18, 8], paint: (x, y, z) => mix(PIT_HOT, PIT_DEEP, Math.abs(Math.sin(Math.atan2(x, z) * 4.5)) * 0.9 - y * 0.2) }), place);
  for (const side of [1, -1]) {
    const part = side > 0 ? 'broodL' : 'broodR';
    for (const piece of grub(side)) b.addSculpt(part, piece);
    b.add(part, sphere(0.018, 6), SPORE, { at: [0.25 * side + 0.045, 0.985, 0.215] });
    b.add(part, sphere(0.018, 6), SPORE, { at: [0.25 * side - 0.045, 0.985, 0.215] });
  }
  CELLS.forEach(([x, z, r, lid], i) => {
    if (r === 0) return;
    const [px, py, pz] = onCap(x * 0.98, z * 0.98, -r * 0.34);
    b.addSculpt(EGGS[lid], egg(r, i), { at: [px, CAP[1] + py * ct - pz * st, CAP[2] + py * st + pz * ct], rot: [CAP_TILT + z * 0.5, 0, -x * 0.5] });
  });

  // Knuckles where the walls of the fixed cells meet
  const knots: Array<readonly [number, number]> = [];
  CELLS.forEach((cell, i) => {
    if (cell[3] !== 'cap') return;
    for (const [x, z] of cellOutline(i)) {
      if (Math.hypot(x, z) < 0.88 && !knots.some(([u, v]) => Math.hypot(u - x, v - z) < 0.12)) knots.push([x, z]);
    }
  });
  knots.forEach(([x, z], i) => {
    const [px, py, pz] = onCap(x, z, 0.012);
    b.addSculpt('cap', fluted([[px, py, pz], [px * 1.02, py + 0.03, pz], [px * 1.05, py + 0.045 + (i % 3) * 0.012, pz - 0.012]], [0.04, 0.026, 0.001], horn, { flutes: 4, steps: 3 }), place);
  });

  // Thorns around the rim
  for (const [a, l] of [[0.35, 0.12], [1.05, 0.15], [1.9, 0.12], [2.65, 0.16], [3.5, 0.13], [4.3, 0.16], [5.1, 0.12], [5.85, 0.15]] as const) {
    const s = Math.sin(a);
    const c = Math.cos(a);
    const [x, y, z] = onCap(s * 0.955, c * 0.955, 0.005);
    b.addSculpt('cap', fluted([[x, y, z], [x + s * l * 0.32, y + l * 0.5, z + c * l * 0.32], [x + s * l * 0.35, y + l, z + c * l * 0.3]], [0.034, 0.022, 0.001], horn, { flutes: 3, steps: 4 }), place);
  }

  // Trunk: rolls of muscle slung between the shoulders
  const roll = (t: number, a: number): number => Math.sqrt(Math.abs(Math.sin(t * 24 + Math.cos(a) * 0.8)));
  const trunkPaint = (t: number, a: number): Surface => mix(FLESH, FLESH_DARK, 0.95 - roll(t, a) + noise3(t * 12, Math.sin(a) * 3, Math.cos(a) * 3) * 0.5);
  b.addSculpt('body', loft([[0, 0.27, -0.56], [0, 0.35, -0.36], [0, 0.41, -0.1], [0, 0.43, 0.14], [0, 0.39, 0.34], [0, 0.33, 0.5]], [0.04, 0.13, 0.19, 0.195, 0.16, 0.11], trunkPaint, {
    segments: 16, steps: 26, side: [1, 0, 0], section: () => [0.9, 1.08], relief: (t, a) => (roll(t, a) - 0.7) * 0.02,
  }), {}, { skin: { part: 'rump', weight: (_x, _y, z) => smooth((-0.12 - z) / 0.25) } });
  for (const [y, z, r] of [[0.41, 0.19, 0.115], [0.385, -0.19, 0.1]] as const) {
    b.addSculpt('body', blob({ at: [0.165, y, z], radii: [r, r, r], grid: [12, 8], paint: (_x, up, dz) => mix(FLESH, FLESH_DARK, 0.4 - up * 0.6 + noise3(up * 4, dz * 4, z) * 0.6) }), {}, { mirror: true });
  }

  // Rows of scales from the shoulders to the snout, team colour down the middle
  for (const [part, from, to, tip, trail] of [['body', 0.66, 1, 0.1, 0.07], ['body', 0.48, 0.76, 0.09, 0.07], ['head', 0.32, 0.58, 0.075, 0.06], ['head', 0.17, 0.41, 0.055, 0.05], ['head', 0.0, 0.25, 0.03, 0.03]] as const) {
    b.addSculpt(part, ridgePlate(RIDGE, {
      from, to, tip, trail, ribs: 7, ribDepth: 0.014, steps: 6, thickness: 0.032, wrap: 1.35, edge: SHELL, under: SHELL_DARK,
      paint: (u, v, groove) => {
        const wear = noise3(u * 6 + from * 30, v * 5, 2) * 0.45 + noise3(u * 13, v * 9 + from * 20, 6) * 0.25;
        const stripe = smooth((0.3 - Math.abs(u)) * 12);
        return mix(mix(SHELL_DARK, mix(SHELL, TEAM, stripe), v * 2.2 - groove * 0.45 + wear), SHELL_EDGE, (v - 0.82) * 5 - groove * 0.6 + wear);
      },
    }));
  }
  for (const [from, to, tip] of [[0, 0.5, 0.05], [0.36, 0.8, 0.05], [0.66, 1, 0.04]] as const) {
    b.addSculpt('rump', ridgePlate(RUMP, {
      from, to, tip, ribs: 6, steps: 5, thickness: 0.03, edge: SHELL, under: SHELL_DARK,
      paint: (u, v, groove) => mix(mix(SHELL_DARK, mix(SHELL, TEAM, smooth((0.3 - Math.abs(u)) * 12)), v * 2.2 - groove * 0.45), SHELL_EDGE, (v - 0.8) * 4 - groove * 0.5),
    }));
  }
  b.addSculpt('rump', fluted([[0, 0.27, -0.5], [0, 0.24, -0.64], [0, 0.32, -0.76]], [0.045, 0.04, 0.001], horn, { flutes: 4, steps: 6 }));
  for (const [part, x, y, z, length] of [['rump', 0.17, 0.37, -0.38, 0.13], ['body', 0.2, 0.45, 0.24, 0.17], ['head', 0.17, 0.38, 0.42, 0.15], ['head', 0.13, 0.3, 0.57, 0.12]] as const) {
    b.addSculpt(part, fluted([[x - 0.03, y, z + 0.02], [x + length * 0.4, y + 0.01, z - length * 0.15], [x + length * 0.75, y + 0.05, z - length * 0.7]], [0.045, 0.036, 0.001], horn, { flutes: 4, steps: 5, flat: { axis: [0, 1, 0], amount: 0.6 } }), {}, { mirror: true });
  }

  // Head: a wedge of a snout with a gaping, toothed mouth and tusks
  b.addSculpt('head', loft([[0, 0.38, 0.4], [0, 0.32, 0.55], [0, 0.255, 0.68], [0, 0.215, 0.78], [0, 0.205, 0.8]], [0.12, 0.125, 0.09, 0.055, 0.015],
    (t, a) => (Math.cos(a) < -0.5 && t > 0.45 ? MAW : mix(FLESH, FLESH_DARK, 0.4 + noise3(t * 10, Math.sin(a) * 3, Math.cos(a) * 3) * 0.6)), {
      segments: 14, steps: 10, side: [1, 0, 0], section: (t, a) => [Math.cos(a) < 0 ? 0.95 - t * 0.55 : 0.9, 1.1],
      relief: (t, a) => { const socket = Math.hypot((t - 0.62) * 5, (Math.abs(a - Math.PI) - 1.75) * 1.7); return socket < 1 ? -0.022 * (1 - socket * socket) : 0; },
    }));
  b.add('head', sphere(0.02, 8), PIT_HOT, { at: [0.112, 0.262, 0.67] }, true);
  b.add('head', sphere(0.013, 7), PIT_HOT, { at: [0.125, 0.25, 0.625] }, true);
  b.addSculpt('jaw', loft([[0, 0.21, 0.5], [0, 0.155, 0.63], [0, 0.115, 0.75], [0, 0.11, 0.775]], [0.08, 0.08, 0.05, 0.01], (_t, a) => mix(SHELL_DARK, MAW, Math.cos(a) * 3 - 0.6), {
    segments: 12, steps: 7, side: [1, 0, 0], section: (_t, a) => [Math.cos(a) > 0 ? 0.18 : 0.6, 1.15],
  }));
  for (const [x, z, up] of [[0.045, 0.74, 0], [0.055, 0.69, 0], [0.065, 0.64, 0], [0.04, 0.71, 1], [0.052, 0.65, 1]] as const) {
    const y = up ? 0.125 + (0.76 - z) * 0.45 : 0.19 + (0.76 - z) * 0.25;
    b.addSculpt(up ? 'jaw' : 'head', tube([[x, y, z], [x * 0.95, y + (up ? 0.05 : -0.055), z + 0.012]], [0.011, 0.001], SPUR, { segments: 5, steps: 2 }), {}, { mirror: true });
  }
  b.addSculpt('jaw', fluted([[0.075, 0.2, 0.6], [0.14, 0.14, 0.68], [0.13, 0.12, 0.8], [0.06, 0.17, 0.87]], [0.032, 0.03, 0.02, 0.001], horn, { flutes: 4, steps: 7 }), {}, { mirror: true });

  LEGS.forEach(([upper, lower, paw, side, , front]) => {
    const { hip, knee, foot } = jointsOf(side, front);
    b.part(upper, hip, 'body').part(lower, knee, upper).part(paw, foot, lower);
    // Leg frame: `out` along the ground from hip to foot, `up`, and `turn` across it
    const reach = Math.hypot(foot[0] - hip[0], foot[2] - hip[2]);
    const dx = (foot[0] - hip[0]) / reach;
    const dz = (foot[2] - hip[2]) / reach;
    const shin = (foot[0] - knee[0]) * dx + (foot[2] - knee[2]) * dz;
    const at = (offset: number, up: number, turn = 0): Vec3 => {
      const out = offset + shin * Math.max(0, 1 - up / knee[1]);
      return [knee[0] + dx * out - dz * turn, up, knee[2] + dz * out + dx * turn];
    };
    const size = front ? 1 : 0.68;
    // Lean upper arm with knuckles at both ends
    const mid: Vec3 = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2 + 0.05, (hip[2] + knee[2]) / 2];
    b.addSculpt(upper, tube([hip, mid, knee], [0.085 * size, 0.045 * size + 0.008, 0.06 * size], (t) => mix(FLESH, FLESH_DARK, Math.abs(Math.sin(t * 14)) * 0.8), { segments: 9, steps: 12 }));
    b.addSculpt(upper, fluted([[hip[0] + dx * 0.02, hip[1] + 0.075 * size + 0.02, hip[2] + dz * 0.02], [mid[0], mid[1] + 0.045, mid[2]], at(-0.03, knee[1] + 0.07 * size)], [0.05 * size, 0.05 * size, 0.014], (t, g) => mix(SHELL_DARK, SHELL, 0.5 + t - g * 0.6), { flutes: 4, steps: 6 }));

    // Forearm: three stacked cuffs, thick as a club in front
    const h = knee[1];
    const cuff = (y0: number, y1: number, r0: number, r1: number, bulge: number, out: number): void => {
      b.addSculpt(lower, fluted([at(out - 0.01, y0), at(out + bulge, (y0 + y1) / 2), at(out + 0.01, y1)], [r0 * size, (r0 + r1) * 0.54 * size, r1 * size],
        (t, g) => mix(mix(SHELL_DARK, SHELL, 1.15 - t * 0.9 - g * 0.55 + noise3(t * 6 + y0 * 20, g * 2, side) * 0.4), SHELL_EDGE, 0.75 - t * 4.5 - g * 0.4), { flutes: 6, steps: 5, depth: 0.12 }));
    };
    cuff(h + 0.075, h * 0.55, 0.075, 0.125, 0.03, 0.01);
    cuff(h * 0.68, h * 0.28, 0.135, 0.115, 0.03, 0.025);
    cuff(h * 0.4, h * 0.05, 0.128, 0.075, 0.02, 0.03);
    // Spur that rises from the elbow
    b.addSculpt(lower, fluted([at(0, h + 0.02), at(0.035 * size, h + 0.14 * size), at(0.02 * size, h + 0.25 * size), at(-0.05 * size, h + 0.38 * size)], [0.066 * size, 0.058 * size, 0.034 * size, 0.001], horn, { flutes: 5, steps: 8, depth: 0.13 }));
    // Glowing chevron on the outside of the club
    if (front) {
      const outward = 0.158;
      for (const s of [1, -1]) {
        b.addSculpt(lower, tube([at(outward - 0.004, h * 0.8, 0), at(outward - 0.018, h * 0.6, 0.06 * s), at(outward, h * 0.42, 0.012 * s)], [0.008, 0.018, 0.006], PIT_HOT, { segments: 5, steps: 6 }));
      }
      b.addSculpt(lower, fluted([at(outward - 0.05, h * 0.5), at(outward + 0.03, h * 0.45), at(outward + 0.04, h * 0.33)], [0.034, 0.024, 0.001], horn, { flutes: 4, steps: 4 }));
    }
    // Saw teeth down the inner edge, then the toes
    for (const [y, l] of [[0.52, 0.09], [0.36, 0.085], [0.2, 0.07]] as const) {
      b.addSculpt(lower, fluted([at(-0.06 * size, h * y + 0.03), at(-0.06 * size - l * size, h * y - 0.02), at(-0.07 * size - l * size * 1.35, h * y - 0.075)], [0.034 * size, 0.022 * size, 0.001], horn, { flutes: 3, steps: 3 }));
    }
    const toe = 0.045;
    b.addSculpt(paw, blob({ at: [foot[0], ANKLE - 0.012, foot[2]], radii: [0.078 * size, 0.055, 0.078 * size], grid: [10, 6], paint: (_x, y) => mix(SHELL_DARK, SHELL, y + 0.4) }));
    for (const [turn, l] of [[0.0, 0.17], [0.85, 0.12], [-0.85, 0.12]] as const) {
      const c = Math.cos(turn) * l * size;
      const s = Math.sin(turn) * l * size;
      b.addSculpt(paw, fluted([at(c * 0.1, toe + 0.02, s * 0.1), at(0.015 + c * 0.6, toe + 0.012, s * 0.6), at(c * 1.15, 0.003, s * 1.15)], [0.05 * size, 0.036 * size, 0.001], horn, { flutes: 4, steps: 4 }));
    }
  });

  return b.build({ height: 1.12, radius: 0.8, muzzles: [{ part: 'cap', at: [0, 1.12, -0.18] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const still = (1 - s.move) * awake;
    const t = s.time + s.seed * 30;
    const a = (s.stride / STRIDE + s.seed) * TAU;
    const breathe = Math.sin(t * 1.2);
    const open = rearUp(s, 0.24, 0.85);
    const gone = emptied(s, REGROW);
    const call = s.sinceAttack;
    // Bears down first, then heaves the brood out and drops back onto its feet
    const press = smooth(call / 0.09) * (1 - smooth((call - 0.09) / 0.12));
    const heave = smooth((call - 0.09) / 0.14) * (1 - smooth((call - 0.32) / 0.5));
    const land = call > 0.5 && call < 1.5 ? Math.sin((call - 0.5) * 11) * Math.exp(-(call - 0.5) * 5) : 0;
    const settle = nowAndThen(t, 9, 0.2) * still;
    const itch = t / 13;
    const turnOf = Math.floor(itch) % 2;
    const scratch = smooth(((itch - Math.floor(itch)) - 0.1) * 40) * smooth((0.27 - (itch - Math.floor(itch))) * 40) * still * (1 - open);

    // It leans over the side that stands while the other side steps, and sinks into every landing
    const lean = Math.cos(a - 4.52);
    const sink = Math.cos(a * 2 - 3.6);
    const lopsided = scratch * (turnOf ? 1 : -1);
    p.body.x = -lean * 0.045 * s.move + lopsided * 0.035;
    p.body.y = -sink * 0.022 * s.move + breathe * 0.008 * awake - press * 0.09 + heave * 0.06 - land * 0.045 - settle * 0.045;
    p.body.rz = lean * 0.055 * s.move - lopsided * 0.05 + Math.sin(t * 5) * 0.03 * settle;
    p.body.ry = Math.cos(a - 0.4) * 0.05 * s.move + Math.sin(t * 5 + 1) * 0.04 * settle;
    p.body.rx = sink * 0.028 * s.move + press * 0.12 - heave * 0.16 + land * 0.05;
    p.rump.ry = -Math.cos(a - 1.3) * 0.12 * s.move - s.turn * 0.07 + Math.sin(t * 5) * 0.09 * settle;
    p.rump.rx = Math.cos(a * 2 - 4.8) * 0.06 * s.move + breathe * 0.02 - press * 0.14 + heave * 0.22;
    // The nest is heavy: it lags behind every step and rocks on after it
    p.cap.rz = -Math.cos(a - 5.5) * 0.075 * s.move - s.turn * 0.035 + Math.sin(t * 0.8) * 0.012 * awake - Math.sin(t * 5 - 1) * 0.04 * settle;
    p.cap.rx = Math.cos(a * 2 - 4.7) * 0.032 * s.move - 0.03 * s.move + breathe * 0.012 - press * 0.1 + heave * 0.3 - land * 0.07;
    p.cap.sy = 1 + breathe * 0.012 - press * 0.1 + heave * 0.12;
    p.cap.sx = p.cap.sz = 1 + press * 0.05 - heave * 0.04;
    p.head.rx = Math.cos(a * 2 - 4.4) * 0.055 * s.move + breathe * 0.03 - 0.15 * s.move + press * 0.2 - heave * 0.3 + settle * 0.08;
    p.head.ry = Math.sin(t * 0.6) * 0.2 * still * (1 - scratch) - p.body.ry * 1.4 - lopsided * 0.35;
    p.head.rz = -p.body.rz * 0.7 + lopsided * 0.2;
    p.jaw.rx = 0.05 + Math.max(0, breathe) * 0.12 + heave * 0.5 + Math.max(0, Math.cos(a * 2 - 5)) * 0.06 * s.move;

    // The cage: lids hinge at the rim and gape while the brood pushes through; at rest they breathe a crack
    const gape = open * 0.85 + land * 0.05 + Math.max(0, breathe) * 0.012;
    p.lidL.rz = gape; p.lidR.rz = -gape; p.lidF.rx = gape * 1.05;
    // Eggs glow in slow beats, wriggle one group after the other, and sink into their cells once empty
    const beat = Math.sin(t * (1.9 + s.alt)) * 0.03;
    for (let i = 0; i < 3; i++) {
      const egg = i === 0 ? p.eggsC : i === 1 ? p.eggsL : p.eggsR;
      const kicks = Math.max(nowAndThen(t + i * 1.7, 4.3, 0.13), nowAndThen(t + i * 2.9, 7.1, 0.08), press);
      const spent = i === 0 ? gone * 0.35 : gone;
      egg.rx = Math.sin(t * 31 + i) * 0.045 * kicks + Math.cos(a * 2 - 5.2) * 0.025 * s.move;
      egg.rz = Math.sin(t * 27 + i * 2) * 0.05 * kicks - Math.cos(a - 5.9) * 0.03 * s.move;
      egg.sy = 1 + (i & 1 ? beat : -beat) + kicks * 0.05;
      egg.y = -spent * 0.085 + press * 0.015 + (i & 1 ? beat : -beat) * 0.1;
    }
    // Two grubs swell out of the chamber and are off the moment the locusts stand on the ground
    const born = clamp01((call - 0.07) / (HATCH - 0.07));
    const out = call < HATCH + 0.03 ? 1.25 * smooth(born * 1.6) * (1 - smooth((call - HATCH + 0.02) / 0.05)) : 0;
    for (let i = 0; i < 2; i++) {
      const brood = i ? p.broodR : p.broodL;
      const side = i ? -1 : 1;
      brood.sx = brood.sy = Math.max(0.001, out); brood.sz = Math.max(0.001, out * (1 + born * 0.35));
      brood.y = -0.12 + born * 0.36; brood.z = born * born * 0.42; brood.x = side * born * born * 0.2;
      brood.rx = -0.5 + born * 0.9; brood.ry = side * 0.5 * born;
    }

    for (let i = 0; i < LEGS.length; i++) {
      const [upper, lower, paw, side, offset, front] = LEGS[i];
      footing(REST[i].foot, s, STRIDE, offset, STANCE, front ? 0.17 : 0.13, TURN_RADIUS);
      // Rubs its jaw with one club at a time; now and then it shuffles a foot
      const rub = front && (side > 0) === (turnOf === 0) ? scratch : 0;
      const shuffle = nowAndThen(t + i * 2.2, 9, 0.05) * still * (1 - scratch);
      plant(p[upper], p[lower], REST[i], step.ahead + rub * (0.2 + Math.sin(t * 15) * 0.05), step.up + shuffle * 0.05 + rub * (0.3 + Math.cos(t * 15) * 0.04),
        step.out - side * (rub * 0.36 + s.alt * 0.12), p.body, PIVOT);
      level(p[paw], p.body, p[upper], p[lower]);
      p[paw].rx += step.up * 1.6 * s.move;
    }
    burrow(p, p.body, s.alt, s.time, 0.94);
    if (s.death > 0) {
      // The nest is torn open, and its weight pulls the body over on its side; the brood in it is dead and dark
      const d = smooth(s.death * 2.4);
      const over = smooth((s.death - 0.06) / 0.34);
      const swell = Math.sin(Math.min(1, s.death * 4) * Math.PI);
      const way = s.seed < 0.5 ? 1 : -1;
      p.body.x = 0; p.body.y = 0.05 * swell - 0.12 * d; p.body.rz = way * 1.25 * over; p.body.rx = 0.08 * d - 0.1 * swell; p.body.ry = 0;
      p.body.sy = 1 - 0.2 * d; p.body.sx = 1 - 0.24 * over;
      p.rump.rx = 0; p.rump.ry = way * 0.3 * d;
      p.cap.rz = way * 0.22 * d; p.cap.rx = 0.18 * d; p.cap.y = -0.06 * d; p.cap.sy = 1 + swell * 0.12 - 0.3 * d; p.cap.sx = p.cap.sz = 1;
      p.lidL.rz = swell * 0.7 + 0.35 * d; p.lidR.rz = -swell * 0.6 - 0.35 * d; p.lidF.rx = swell * 0.7 + 0.2 * d;
      for (let i = 0; i < 3; i++) {
        const egg = i === 0 ? p.eggsC : i === 1 ? p.eggsL : p.eggsR;
        egg.y = swell * 0.045 - 0.16 * d; egg.sy = 1 - 0.7 * d; egg.sx = egg.sz = 1 - 0.35 * d;
      }
      p.broodL.sx = p.broodL.sy = p.broodL.sz = p.broodR.sx = p.broodR.sy = p.broodR.sz = 0.001;
      p.head.rx = 0.2 * d; p.head.ry = -way * 0.4 * d; p.head.rz = 0;
      p.jaw.rx = 0.45 * d;
      for (let i = 0; i < LEGS.length; i++) {
        const [upper, lower, paw, side, offset, front] = LEGS[i];
        const curl = smooth((s.death - 0.12 - offset * 0.1) / 0.3);
        // Those on top draw up, those below are pinned under the body
        const high = side === way ? 1 : 0;
        p[upper].rx = (front ? -0.35 : 0.35) * d; p[upper].ry = 0; p[upper].rz = side * (0.25 - 1.5 * high * curl);
        p[lower].rx = 0; p[lower].ry = 0; p[lower].rz = -side * 0.7 * curl;
        p[paw].rx = 0.5 * d; p[paw].ry = 0; p[paw].rz = 0;
      }
    }
  });
}
