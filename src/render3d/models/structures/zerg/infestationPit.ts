import { lerp, ModelBuilder, noise3, smooth, TAU, type AnimState, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { blister, during, frac, grid, HIDE, puff, put, rope, spotOn, thorn, turned } from './organParts';
import { addRoots, along, glowPair, growBody, grown, mix, muscle, polar, scale, squarish, step, tusk } from './shared';

/** Middle of the hole, off the middle of the footprint. */
const HOLE: Vec3 = [0.08, 0, 0.18];
const LEVEL = 0.25;

/** Torn outline of the hole at bearing `a`. */
const mouth = (a: number): number => 0.7 + Math.sin(a * 2 + 0.7) * 0.07 + Math.sin(a * 3 - 0.4) * 0.05 + noise3(Math.sin(a) * 2.3, 4, Math.cos(a) * 2.3) * 0.12;
/** Height of the rim: high and rotten at the back, broken down at the front right. */
const rimHeight = (a: number): number => Math.max(0.35, 0.4 - 0.13 * Math.cos(a - 0.35) + noise3(Math.sin(a) * 3.1, 9, Math.cos(a) * 3.1) * 0.1 + 0.05);

/** Wall of the crater: `v` 0 on the ground outside, 0.6 on the rim, 1 below the slime. */
function wall(u: number, v: number): Vec3 {
  const a = u * TAU;
  const inner = mouth(a);
  const outer = 1.32 * squarish(a, 0.3) + noise3(Math.sin(a) * 2, 1, Math.cos(a) * 2) * 0.12;
  const top = rimHeight(a);
  // Sagging folds outside, dripping tatters inside
  const n = noise3(Math.sin(a) * 2.2, v * 3, Math.cos(a) * 2.2);
  const fold = (muscle(a + v * 0.55 + n * 0.35, 23) - 0.55) * step(0, 0.12, v) * step(1, 0.75, v);
  const r = along([1.05, 1, 0.88, 0.72, 0.52, 0.3, 0.1, 0, -0.02, 0.03, 0.1], v);
  const h = along([-0.05, 0.1, 0.3, 0.52, 0.74, 0.92, 1, 0.94, 0.7, 0.35, -0.1], v);
  const q = inner + (outer - inner) * r + fold * 0.09;
  const lift = Math.max(0, n) * 0.07 * step(0.2, 0.5, v);
  return [HOLE[0] * (1 - r) + Math.sin(a) * q, top * h + fold * 0.05 + lift, HOLE[2] * (1 - r) + Math.cos(a) * q];
}

/** Earthstars that feed on the rot: foot x and z, height, width of the ball and its rays, tilt outward. */
const STOOLS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [-0.8, -0.72, 1.02, 0.46, 0.22], [-0.12, -0.98, 0.76, 0.34, 0.16], [0.52, -0.92, 1.0, 0.3, 0.1], [-1.05, -0.02, 0.62, 0.29, 0.25], [1.03, -0.42, 0.66, 0.3, 0.2], [-0.98, 0.72, 0.4, 0.2, 0.3], [1.1, 0.5, 0.36, 0.17, 0.3],
];
const stoolNames = STOOLS.map((_, i) => `stool${i}`);
/** Tentacles: bearing from the hole, distance, length, thickness, heading of the curl, how far they curl at rest. */
const ARMS: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [-0.62, 0.56, 1.1, 0.115, 2.7, 0.3], [0.85, 0.6, 1.05, 0.105, -2.2, 0.32], [1.95, 0.58, 1.3, 0.125, -1.1, 0.27], [-1.65, 0.6, 1.36, 0.13, 1.5, 0.26], [3.0, 0.5, 1.6, 0.14, 0.5, 0.3],
];
const JOINTS = 5;
const armNames = ARMS.map((_, i) => Array.from({ length: JOINTS }, (_, k) => `arm${i}${k}`));
const BUBBLES: ReadonlyArray<readonly [number, number, number, number]> = [[0.3, 0.42, 0.13, 3.1], [-0.38, 0.3, 0.1, 2.3], [0.02, 0.62, 0.085, 1.9], [0.42, 0.02, 0.09, 2.7], [-0.22, -0.18, 0.11, 3.7]];
const bubbleNames = BUBBLES.map((_, i) => `bubble${i}`);
/** Spores: the stool they come from, and the clouds that leave the hole at work. */
const SPORES: ReadonlyArray<readonly [number, number]> = [[0, 0], [0, 0.5], [1, 0.3], [2, 0.7], [3, 0.15], [4, 0.55]];
const sporeNames = SPORES.map((_, i) => `spore${i}`);
const CLOUDS = ['cloudA', 'cloudB', 'cloudC', 'cloudD'] as const;

const ROT = { ...HIDE.plum, color: 0x4a2b33, rough: 0.82 };
const MOULD = { ...HIDE.plum, color: 0x6f6a4c, rough: 0.88 };

/** Rotten crater overgrown with earthstars. Tentacles rise from violet slime and knead what lies in it. */
export function infestationPit(): Model {
  const b = new ModelBuilder();
  const slime = glowPair(0x2a0f4e, 0xa04ae8, 0.85);
  const sick = glowPair(0x6a28b0, 0xd88cff, 1.0);
  b.part('root').part('lake', [HOLE[0], 0, HOLE[2]], 'root').part('lump', [HOLE[0], LEVEL - 0.05, HOLE[2] + 0.02], 'root');
  BUBBLES.forEach(([x, z], i) => b.part(bubbleNames[i], [HOLE[0] + x, LEVEL, HOLE[2] + z], 'root'));
  ARMS.forEach(([a, r, l], i) => armNames[i].forEach((name, k) => b.part(name, [HOLE[0] + Math.sin(a) * r, 0.14 + (l * k) / JOINTS, HOLE[2] + Math.cos(a) * r], k ? armNames[i][k - 1] : 'root')));
  STOOLS.forEach(([x, z], i) => b.part(stoolNames[i], [x, 0.12, z], 'root'));
  STOOLS.forEach(([x, z, h], i) => b.part(`hat${i}`, [x, h, z], stoolNames[i]));
  SPORES.forEach(([k], i) => b.part(sporeNames[i], [STOOLS[k][0], STOOLS[k][2] + 0.06, STOOLS[k][1]], 'root'));
  CLOUDS.forEach((name) => b.part(name, [HOLE[0], LEVEL + 0.1, HOLE[2]], 'root'));

  // ---- Crater: folded, mouldy hide with holes eaten into it ----
  const sores: ReadonlyArray<readonly [number, number, number]> = [[0.02, 0.2, 0.13], [0.13, 0.27, 0.09], [0.93, 0.27, 0.1], [0.86, 0.16, 0.07], [0.22, 0.17, 0.08], [0.74, 0.24, 0.1], [0.3, 0.27, 0.07]];
  const spots = sores.map(([u, v, r]) => ({ spot: spotOn(wall, u, v, 0.004), r }));
  b.addSculpt('root', grid(92, 22, true, wall, (u, v, p) => {
    const a = u * TAU;
    const n = noise3(p[0] * 4, p[1] * 4 + 7, p[2] * 4);
    const cord = muscle(a + v * 0.55 + noise3(Math.sin(a) * 2.2, v * 3, Math.cos(a) * 2.2) * 0.35, 23);
    let tone = mix({ ...HIDE.plumDark, rough: 0.85 }, mix(ROT, MOULD, step(0.1, 0.5, n) * 0.8), 0.15 + cord * 0.85);
    tone = mix(tone, mix(HIDE.gum, HIDE.plumDark, 0.35 + n * 0.5), step(0.5, 0.62, v + n * 0.04) * step(0.86, 0.7, v));
    // Rags of skin in the owner's colour hang from the rim
    const rag = step(-0.02, 0.1, noise3(Math.sin(a) * 2.6, 6, Math.cos(a) * 2.6) + 0.06) * step(0.26, 0.36, v + noise3(Math.sin(a) * 6, 2, Math.cos(a) * 6) * 0.12) * step(0.64, 0.58, v);
    tone = mix(tone, mix({ ...HIDE.team, rough: 0.5 }, HIDE.plumDark, (1 - cord) * 0.5), rag * 0.95);
    tone = mix(tone, { ...ROT, color: 0x5a2a86, glow: 0.5 }, step(0.7, 0.9, v));
    for (const { spot, r } of spots) tone = mix(tone, { ...ROT, color: 0x54306e, glow: 0.12 }, step(2.0, 1.2, Math.hypot(p[0] - spot.at[0], p[1] - spot.at[1], p[2] - spot.at[2]) / r) * 0.7);
    return tone;
  }));
  spots.forEach(({ spot, r }, i) => put(b, 'root', blister(spot, r, slime, i * 1.9, 0.55, ROT, r > 0.09 ? 18 : 13)));
  addRoots(b, 'root', 13, 1.0, 1.42, 0.07, 5.1, 0.3);
  // Splinters of bone left in the rim, leaning every way
  for (let i = 0; i < 15; i++) {
    const n = noise3(i * 2.9, 3, 7);
    const spot = spotOn(wall, (i + 0.5 + n * 0.5) / 15, 0.6);
    const l = 0.13 + Math.abs(noise3(i * 1.7, 8, 2)) * 0.3;
    b.addSculpt('root', thorn({ at: spot.at, normal: [spot.normal[0] * 0.5 + n * 0.5, 1, spot.normal[2] * 0.5 + noise3(i, 5, 5) * 0.6] }, l, 0.03, [0, 0, 0], 7));
  }

  // ---- Slime, brightest where it wells up ----
  b.addSculpt('lake', grid(56, 9, true, (u, v) => {
    const a = u * TAU;
    const q = (1 - v) * (mouth(a) + 0.13);
    const x = Math.sin(a) * q;
    const z = Math.cos(a) * q;
    return [HOLE[0] + x, LEVEL + noise3(x * 4, 2, z * 4) * 0.03, HOLE[2] + z];
  }, (_u, v, p) => {
    const swirl = Math.abs(noise3(p[0] * 3.1 + noise3(p[2] * 3, 1, p[0] * 3) * 0.8, 4, p[2] * 3.1)) * 3.2;
    return mix(slime.deep, slime.hot, step(0.25, 1.1, swirl) * step(0.1, 0.45, v) * 0.9);
  }));

  // What is kneaded: a knotted heap of flesh with violet seams
  b.addSculpt('lump', grid(30, 12, true, (u, v) => {
    const a = u * TAU;
    const e = v * Math.PI * 0.5;
    const x = Math.sin(a) * Math.cos(e);
    const z = Math.cos(a) * Math.cos(e);
    const knot = Math.abs(noise3(x * 2.3 + 3, v * 2, z * 2.3)) * 0.5;
    const r = 0.27 * (0.82 + knot);
    return [HOLE[0] + x * r * 1.2, LEVEL - 0.06 + Math.sin(e) * r * 0.95, HOLE[2] + 0.02 + z * r];
  }, (u, v) => {
    const a = u * TAU;
    const e = v * Math.PI * 0.5;
    const knot = Math.abs(noise3(Math.sin(a) * Math.cos(e) * 2.3 + 3, v * 2, Math.cos(a) * Math.cos(e) * 2.3));
    return mix({ ...HIDE.gum, color: 0x9a48d8, glow: 0.7 }, mix(HIDE.gum, { ...HIDE.gum, color: 0xb06a62 }, step(0.2, 0.45, knot)), step(0.05, 0.16, knot));
  }));

  ARMS.forEach(([a, r, l, w], i) => {
    const at: Vec3 = [HOLE[0] + Math.sin(a) * r, 0.14, HOLE[2] + Math.cos(a) * r];
    // Suckers sit on the inner side, which faces +Z before the arm is turned
    rope(b, armNames[i], at, Array.from({ length: JOINTS + 1 }, (_, k) => (l * k) / JOINTS), {
      segments: 12, perJoint: 6,
      radius: (u, q) => w * (1 - u) ** 0.62 * (1.12 + Math.abs(Math.sin(u * 26)) * 0.1) * (1 - 0.16 * Math.max(0, Math.cos(q)) ** 3) + (u < 0.06 ? 0.03 : 0),
      paint: (u, q, p) => {
        const n = noise3(p[0] * 14, p[1] * 9, p[2] * 14);
        const back = mix(mix(HIDE.plumDark, { ...HIDE.plum, color: 0x6c3357 }, 0.5 + n), HIDE.gum, step(0.55, 1, u) * 0.6);
        const belly = mix({ ...HIDE.gum, color: 0xb07a94 }, { ...HIDE.gum, color: 0xb768f0, glow: 0.6 }, step(0.55, 0.9, Math.abs(Math.sin(u * 26))));
        return mix(back, belly, step(0.62, 0.86, Math.cos(q)));
      },
    });
  });

  STOOLS.forEach((stool, i) => addStool(b, i, stool, slime));

  BUBBLES.forEach(([x, z, r], i) => {
    b.addSculpt(bubbleNames[i], turned({ at: [HOLE[0] + x, LEVEL, HOLE[2] + z], normal: [0, 1, 0] }, {
      segments: 14, rows: [[r * 1.25, 0.0], [r * 1.02, r * 0.12], [r * 0.98, r * 0.45], [r * 0.74, r * 0.8], [r * 0.36, r * 1.0], [r * 0.1, r * 1.05]],
      paint: (k, q) => mix(sick.deep, sick.hot, [0.1, 0.15, 0.3, 0.6, 0.95, 1][k] * (0.8 + 0.2 * Math.sin(q + 1))),
    }));
  });
  SPORES.forEach(([k], i) => {
    const [x, z, h, w] = STOOLS[k];
    for (let m = 0; m < 4; m++) {
      const q = polar(m * 1.7 + i, w * (0.35 + m * 0.18), 0);
      b.addSculpt(sporeNames[i], puff([x + q[0], h + 0.06 + noise3(m, i, 1) * 0.12, z + q[2]], 0.026 - m * 0.003, sick, m + i, 6, 4));
    }
  });
  CLOUDS.forEach((name, i) => {
    for (let m = 0; m < 2; m++) {
      const q = polar(m * 2.6 + i * 0.8, 0.07, 0);
      b.addSculpt(name, puff([HOLE[0] + q[0], LEVEL + 0.1 + m * 0.12, HOLE[2] + q[2]], 0.2 - m * 0.05, glowPair(0x2e1548, 0x8a4cc0, 0.45), i * 4 + m, 20, 13));
    }
  });
  return b.build({ height: 1.3, radius: 1.5 }, animate);
}

/** Earthstar: ribbed stalk, peeled rays in the owner's colour and a leathery ball with a lit pore on top. */
function addStool(b: ModelBuilder, i: number, [x, z, h, w, tilt]: typeof STOOLS[number], slime: ReturnType<typeof glowPair>): void {
  const far = Math.hypot(x, z);
  const lean: Vec3 = [(x / far) * tilt, 1, (z / far) * tilt];
  const big = w > 0.25;
  const stalk = w * 0.36;
  const foot: Vec3 = [x - lean[0] * h * 0.55, 0.08, z - lean[2] * h * 0.55];
  const neck: Vec3 = [x, h, z];
  b.addSculpt(stoolNames[i], tusk([foot, [lerp(foot[0], x, 0.25), h * 0.45, lerp(foot[2], z, 0.25)], neck], [stalk * 1.7, stalk * 0.95, stalk * 0.85, stalk * 1.3], {
    segments: big ? 14 : 9, steps: 14, rings: 6, ringDepth: 0.2, paint: (u, px, py, pz) => mix(mix(ROT, MOULD, 0.2 + u * 0.4), HIDE.plumDark, step(0, 0.5, noise3(px * 11, py * 5, pz * 11)) * 0.8),
  }));
  const spot = { at: neck, normal: lean };
  const rays = [7, 6, 5, 6, 7, 5, 5][i];
  const segments = rays * 6;
  /** 0 between two rays, 1 on the middle of one. */
  const ray = (a: number): number => Math.abs(Math.cos((a * rays) / 2 + i)) ** 1.4;
  const reach = (a: number): number => 0.66 + ray(a) * (0.72 + noise3(Math.sin(a) * 2 + i * 3, i, Math.cos(a) * 2) * 0.5);
  const T = [1, 0.86, 0.68, 0.48, 0.25, 0];
  const droop = (q: number, a: number): number => (0.2 * q - (0.42 + noise3(Math.cos(a) * 1.6, i * 2, Math.sin(a) * 1.6) * 0.35) * q * q * (0.35 + 0.65 * ray(a))) * w;
  const star = (under: boolean): ReturnType<typeof grid> => {
    const up = grid(segments, T.length - 1, true, (u, v) => {
      const a = u * TAU;
      const q = T[Math.round(v * (T.length - 1))];
      const r = 0.42 + (reach(a) - 0.42) * q;
      const thick = under ? -0.07 * w * (1 - q * 0.9) : 0;
      // Edges of the rays roll under, a crease runs down the middle
      return [x + Math.sin(a) * r * w + lean[0] * (droop(r, a) + thick), h + droop(r, a) + thick + (under ? 0 : (ray(a) - 0.5) * 0.09 * w * q * (1.5 - q)), z + Math.cos(a) * r * w + lean[2] * (droop(r, a) + thick)];
    }, (u, v, p) => {
      if (under) return mix(slime.deep, HIDE.plum, 0.6);
      const q = 1 - v;
      const n = noise3(p[0] * 8, p[1] * 8, p[2] * 8);
      return mix(mix(HIDE.team, HIDE.plumDark, step(-0.05, 0.45, n) * 0.6 + step(0.55, 0.1, ray(u * TAU)) * 0.35), { ...HIDE.team, color: 0xb09a74, team: 0.15 }, step(0.86, 1, q) * 0.5);
    });
    if (under) turnOver(up);
    return up;
  };
  b.addSculpt(`hat${i}`, star(false)).addSculpt(`hat${i}`, star(true));
  const BALL: ReadonlyArray<readonly [number, number]> = [[0.42, -0.02], [0.53, 0.14], [0.55, 0.3], [0.46, 0.47], [0.3, 0.58], [0.21, 0.66], [0.17, 0.665], [0.12, 0.6], [0.05, 0.585]];
  b.addSculpt(`hat${i}`, turned(spot, {
    segments: big ? 22 : 14, rows: BALL.map(([r, y]) => [r * w, y * w]),
    warp: (row, a) => 1 + (row < 7 ? noise3(Math.sin(a) * 1.7 + i, row * 0.8, Math.cos(a) * 1.7) * 0.2 + Math.sin(a * 5 + row) * 0.03 : 0),
    paint: (row, a, px, py, pz) => {
      if (row > 6) return { ...HIDE.plum, color: 0xc070ff, glow: 0.9 };
      const n = noise3(px * 10, py * 10 + i, pz * 10);
      return mix(mix(MOULD, ROT, step(-0.2, 0.3, n)), { ...ROT, color: 0x7a3aa8, glow: 0.35 }, step(3.6, 6, row + Math.sin(a * 5) * 0.5));
    },
  }));
}

/** Turns a surface inside out, for undersides. */
function turnOver(s: ReturnType<typeof grid>): void {
  const face = s.geometry.getIndex()!;
  const flipped: number[] = [];
  for (let k = 0; k < face.count; k += 3) flipped.push(face.getX(k), face.getX(k + 2), face.getX(k + 1));
  s.geometry.setIndex(flipped);
  s.geometry.computeVertexNormals();
}

// ---- Motion. The clocks never change speed; work blends in a second rhythm ----

const KNEAD = 2.6;
const RISE = 4.4;

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const busy = s.busy;
  const alive = 1 - s.death;
  const limp = smooth(s.death * 1.5);
  const ready = s.build < 1 ? 0 : 1;

  let pressed = 0;
  for (let i = 0; i < ARMS.length; i++) {
    const [a, , , , heading, curl] = ARMS[i];
    const g = grown(s.build, 0.4 + i * 0.06, 0.72 + i * 0.06);
    const names = armNames[i];
    // At the end some drop into the slime, the others hang over the rim
    const inward = i === 1 || i === 4;
    // Two and three take turns: high and stretched, then down into the lump
    const turn = frac(clock / KNEAD + (i % 2) * 0.5 + i * 0.03);
    const press = during(turn, 0.1, 0.72);
    pressed = Math.max(pressed, press);
    const slow = clock * (0.55 + (i % 3) * 0.07) + i * 1.9;
    const base = p[names[0]];
    base.sx = base.sz = Math.max(0.001, g) * (1 - s.death * 0.15);
    base.sy = Math.max(0.001, g * (1 + busy * (press - 0.4) * 0.12));
    base.ry = heading + Math.sin(slow * 0.6) * 0.3 * (1 - busy) * alive + Math.sin(clock * 1.2 + i) * 0.12 * busy * alive;
    // Leans away from the hole, then hooks back over it
    base.rx = lerp(-0.42 + Math.sin(slow) * 0.1, -0.5 + press * 0.62, busy) * alive - limp * (inward ? -0.55 : 0.3);
    for (let k = 1; k < JOINTS; k++) {
      const wave = Math.sin(slow * 1.25 - k * 0.85) * (0.1 + k * 0.05);
      const work = 0.24 + press * 0.3 + Math.sin(clock * 2.4 - k * 0.9 + i) * 0.07;
      const joint = p[names[k]];
      joint.rx = lerp(curl * (0.35 + k * 0.45) + wave, work, busy) * alive + limp * (inward ? 0.42 : k < 4 ? -0.52 : 0.15);
      joint.rz = Math.sin(slow * 0.8 - k * 0.7 + a) * 0.1 * alive + limp * noise3(i * 2.3, k * 1.7, 5) * 0.35;
    }
  }

  // The slime heaves, and drains away at the end
  p.lake.y = Math.sin(clock * 1.1) * 0.008 + busy * Math.sin(clock * 2.4) * 0.012 - smooth(s.death) * 0.12;
  p.lake.ry = Math.sin(clock * 0.22) * 0.05;

  const lump = p.lump;
  const dent = pressed * busy * alive;
  scale(lump, grown(s.build, 0.5, 0.95));
  lump.sy *= (1 + Math.sin(clock * 1.3) * 0.05 - dent * 0.42) * (1 - s.death * 0.6);
  lump.sx *= 1 + dent * 0.2 + Math.sin(clock * 1.3 + 1.6) * 0.025;
  lump.sz *= 1 + dent * 0.16;
  lump.ry = Math.sin(clock * 0.24) * 0.3 + busy * Math.sin(clock * 1.2) * 0.12;

  for (let i = 0; i < BUBBLES.length; i++) {
    const f = frac(clock / BUBBLES[i][3] + i * 0.29);
    const swell = f < 0.86 ? smooth(f / 0.86) : 1 - smooth((f - 0.86) / 0.04);
    const q = p[bubbleNames[i]];
    scale(q, Math.max(0.001, swell * (0.8 + busy * 0.45) * alive * grown(s.build, 0.6, 1)));
    q.y = -0.03 + f * 0.03;
    q.sy *= 0.75 + 0.3 * f;
  }

  const hurt = (1 - s.health) * 0.06;
  for (let i = 0; i < STOOLS.length; i++) {
    const [x, z, , w] = STOOLS[i];
    const g = grown(s.build, 0.2 + (i % 4) * 0.12, 0.6 + (i % 4) * 0.12);
    const stool = p[stoolNames[i]];
    scale(stool, Math.max(0.001, g));
    const sway = Math.sin(clock * 0.7 + i * 1.7) * 0.03 * alive;
    const fall = smooth(s.death * 1.9 - 0.15 - (i % 3) * 0.2);
    const d = Math.hypot(x, z);
    stool.rx = sway + (z / d) * fall * (0.5 + (i % 2) * 0.25);
    stool.rz = sway * 0.7 - (x / d) * fall * (0.5 + (i % 2) * 0.25);
    stool.sy *= 1 - fall * 0.3 - hurt;
    // Hats draw breath and puff their spores out
    const hat = p[`hat${i}`];
    const f = frac(clock / RISE + i * 0.17);
    const puffing = during(f, 0, 0.22) * (0.6 + busy * 0.8) * alive;
    hat.sx = hat.sz = 1 + Math.sin(clock * 0.9 + i * 1.3) * 0.02 - puffing * 0.08 - fall * 0.08;
    hat.sy = 1 + puffing * 0.24 - fall * 0.4 + (w > 0.4 ? 0 : 0.02);
  }

  for (let i = 0; i < SPORES.length; i++) {
    const [k, late] = SPORES[i];
    const f = frac(clock / RISE + k * 0.17 - 0.06);
    const g = frac(f + late * 0.5);
    const q = p[sporeNames[i]];
    scale(q, Math.max(0.001, Math.sin(Math.min(1, g * 1.15) * Math.PI) * (0.75 + busy * 0.6) * alive * ready));
    q.y = 0.05 + g * 0.5;
    q.x = Math.sin(clock * 0.5 + i * 2) * 0.1 * g;
    q.z = Math.cos(clock * 0.43 + i) * 0.1 * g;
    q.ry = clock * 0.25 + i;
  }

  for (let i = 0; i < CLOUDS.length; i++) {
    const f = frac(clock / 3.2 + i / CLOUDS.length);
    const q = p[CLOUDS[i]];
    scale(q, Math.max(0.001, Math.min(1, f * 4) * (1 - f ** 4) * (0.55 + f * 0.85) * busy * alive * ready));
    q.y = f * 0.85;
    q.x = (i % 2 ? 0.28 : -0.25) + Math.sin(f * 3 + i) * 0.12;
    q.z = (i > 1 ? 0.22 : -0.24) - f * 0.12;
    q.ry = f * 1.6 + i;
  }
  if (s.death > 0) p.root.sy *= 1 - smooth(s.death) * 0.3;
}
