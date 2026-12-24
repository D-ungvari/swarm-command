import {
  blendAll, clamp01, Detail, displace, ellipsoid, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type Model, type PartPose, type Sculpt, type Sdf, type Surface, type Vec3,
} from '../../kit';
import { finish, plate, sleeve, sleeveStations, sweep, tone } from './broodKit';
import { FlyerBuilder, mixSurface, segment } from './flyerKit';

/** Skin of anything that is growing: dark veins over a lit, wet sac. */
export const SAC = {
  vein: { color: 0x4a1a22, metal: 0, rough: 0.38, detail: Detail.None },
  skin: { color: 0x9c4a34, metal: 0, rough: 0.28, glow: 0.05, detail: Detail.None },
  lit: { color: 0xe88a38, metal: 0, rough: 0.24, glow: 0.4, detail: Detail.None },
  core: { color: 0xff8c2c, metal: 0, rough: 0.26, glow: 0.4, detail: Detail.None },
} satisfies Record<string, Surface>;

export function veins(x: number, y: number, z: number, scale: number): number {
  const a = clamp01(1 - Math.abs(noise3(x * scale + 7, y * scale * 0.8, z * scale)) * 7);
  const b = clamp01(1 - Math.abs(noise3(x * scale * 1.9, y * scale * 1.6 + 3, z * scale * 1.9)) * 7);
  return Math.max(a, b * 0.6);
}

/** Hotter twin of a sac just under its skin; scaling it up lets glowing patches break through. */
export function hotCore(b: ModelBuilder, sac: Sdf, sink: number, scale: number, low: number, high: number, reach: number, cell: number): void {
  b.addSculpt('core', sculpt(displace(sac, (x, y, z) => noise3(x * scale + 9, y * scale, z * scale + 4) * sink * 1.3 - sink), {
    min: [-reach, low - 0.04, -reach], max: [reach, high + 0.04, reach], cell, occlusion: 0,
    paint: (x, y, z) => mixSurface(SAC.lit, SAC.core, 0.4 + noise3(x * scale + 9, y * scale, z * scale + 4) * 1.6),
  }));
}

/** Heartbeat with a double thump, 0..1. */
export function heart(t: number): number {
  const f = t - Math.floor(t);
  return Math.exp(-(((f - 0.15) / 0.07) ** 2)) + 0.6 * Math.exp(-(((f - 0.38) / 0.08) ** 2));
}

const SHELL: Surface = tint(S.chitin, 0x4d3326, { rough: 0.44 });
const SHELL_DARK: Surface = tint(SHELL, 0x2a1a16);
const SHELL_LIT: Surface = tint(SHELL, 0xa07a50, { rough: 0.38 });
/** Ridge of a shell that shows whose brood it is. */
const CREST: Surface = tint(SHELL, 0xa0583c, { team: 0.85, rough: 0.36 });
const IVORY: Surface = tint(SHELL, 0xe2cda0, { rough: 0.3, metal: 0 });
const MEAT: Surface = tint(S.flesh, 0x8a4630, { rough: 0.32 });
const MEAT_DARK: Surface = tint(S.flesh, 0x45201c, { rough: 0.36 });
const MEAT_LIT: Surface = tint(S.flesh, 0xd89058, { rough: 0.28 });
const TONGUE: Surface = tint(S.flesh, 0xa8322c, { rough: 0.22 });
const EYE: Surface = { color: 0xe8781a, metal: 0, rough: 0.08, glow: 0.35, detail: Detail.None };
/** Stretched skin over a lit yolk; thinner and brighter low down, darker where something lies against it. */
const FILM: Surface = tint(S.membrane, 0xa84e30, { rough: 0.24, glow: 0.05 });
const FILM_LIT: Surface = tint(FILM, 0xf09a3c, { rough: 0.2, glow: 0.42 });
const FILM_DARK: Surface = tint(FILM, 0x3c1618, { rough: 0.3, glow: 0 });
const VEIN: Surface = tint(FILM, 0x4a1a20, { rough: 0.34, glow: 0 });
/** Something solid behind the skin. */
const SHADOW: Surface = tint(FILM, 0x5a1e14, { rough: 0.24, glow: 0.02 });
const YOLK: Surface = { color: 0xffb040, metal: 0, rough: 0.2, glow: 0.9, detail: Detail.None };

/** Curved horn, dark at the root and pale at the point. */
function barb(points: ReadonlyArray<Vec3>, radius: number, up: Vec3 = [0, 1, 0], steps = 4, around = 5, root = SHELL_DARK): Sculpt {
  return sweep(points, { steps, around, up, radius: (t) => radius * (1 - t) ** 0.8, paint: (t) => tone(root, IVORY, t * 1.7 - 0.15) });
}

const GRUB = ['seg0', 'seg1', 'seg2', 'seg3'] as const;
const LOBES = 6;
/** Seconds of one push, and how far the ground passes under the grub in it (it drifts at about 0.06 tiles a second). */
const PUSH = 1.5;
const REACH = 0.075;

/** How far segment `i` is ahead of the body and off the ground: a wave of steps that runs from tail to head. */
function crawl(t: number, i: number): { ahead: number; up: number } {
  const f = (((t / PUSH + i * 0.2) % 1) + 1) % 1;
  if (f < 0.6) return { ahead: REACH * 0.6 * (0.5 - f / 0.6), up: 0 };
  const k = (f - 0.6) / 0.4;
  return { ahead: REACH * 0.6 * (smooth(k) - 0.5), up: Math.sin(k * Math.PI) };
}

/** Plump grub that humps along: soft, lit flanks under small back plates, a blunt dark head and ivory pincers. */
export function larva(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0.055, 0]);
  b.tentacle({
    names: GRUB, parent: 'body', joints: [0, 1, 2, 3],
    points: [[0, 0.062, 0.14], [0, 0.064, 0.055], [0, 0.066, -0.03], [0, 0.058, -0.115], [0, 0.042, -0.195]],
    tube: {
      steps: 42, around: 12, wide: 1.2,
      radius: (t, a) => {
        const f = segment(t, LOBES);
        const plump = 0.034 + 0.034 * Math.sin(Math.min(1, t * 1.05 + 0.12) * Math.PI) ** 0.7;
        const soft = (0.76 + 0.34 * Math.sin(f * Math.PI) ** 0.6) * (a > 2.4 ? 0.8 : 1);
        // Shell on the back: every plate slides under the rim of the one before it
        const hard = 0.88 + 0.3 * f ** 0.8 * (f > 0.93 ? 0.55 : 1);
        return plump * (soft + (hard - soft) * smooth((1.35 - a) * 3));
      },
      paint: (t, a) => {
        const f = segment(t, LOBES);
        const swell = Math.sin(f * Math.PI);
        if (a < 1.2) {
          const streak = noise3(a * 9, t * 4, 2);
          const shell = tone(tone(SHELL_DARK, SHELL, f * 1.1 + streak * 0.5), CREST, (0.92 - a + streak * 0.15) * 4 * smooth(f * 2.4 - 0.1));
          return tone(shell, SHELL_LIT, f > 0.68 && f < 0.93 ? 0.75 : 0);
        }
        const flank = Math.sin(Math.min(Math.PI, a));
        const base = tone(tone(MEAT_DARK, MEAT, swell * 1.8 - 0.1), MEAT_LIT, (swell - 0.45) * (0.4 + flank) * 1.3);
        // Yolk shows through the thin skin low on the flanks
        return a < 2.3 ? { ...tone(base, SAC.lit, swell * 0.75), glow: 0.22 * swell } : base;
      },
    },
  });
  b.part('head', [0, 0.066, 0.135], 'seg0');

  const shellPaint = (seed: number, crest: number) => (u: number, v: number, rim: number): Surface => {
    const streak = noise3(u * 8 + seed * 3, v * 1.5, seed);
    const base = tone(SHELL, SHELL_DARK, 0.45 - v * 0.6 + Math.abs(u) * 0.3 - streak * 0.6);
    return tone(tone(base, CREST, (crest + streak * 0.1 - Math.abs(u)) * 5 * smooth(v * 3 + 0.3)), SHELL_LIT, rim * (0.8 + streak * 0.5));
  };
  // A thorn on the rear edge of every plate
  const THORNS: ReadonlyArray<readonly [part: string, y: number, z: number]> = [
    ['seg3', 0.088, -0.178], ['seg2', 0.112, -0.122], ['seg2', 0.13, -0.066], ['seg1', 0.137, -0.01], ['seg0', 0.137, 0.045], ['seg0', 0.128, 0.1],
  ];
  THORNS.forEach(([part, y, z], i) => {
    const long = 0.03 + 0.007 * noise3(i * 3.3, 4, 1);
    b.addSculpt(part, barb([[0, y - 0.02, z + 0.014], [0, y + long * 0.45, z - 0.004], [0, y + long * 0.8, z - 0.032]], 0.0125, [1, 0, 0], 4));
  });
  // Stub legs under the lobes, soft at the root
  for (let i = 0; i < 4; i++) {
    const z = 0.1 - i * 0.075;
    const w = 0.052 + (i === 1 || i === 2 ? 0.012 : 0);
    b.addSculpt(GRUB[i], barb([[w, 0.046, z], [w + 0.03, 0.048, z + 0.002], [w + 0.042, 0.003, z + 0.014]], 0.014, [0, 0, 1], 5), {}, { mirror: true });
  }
  b.addSculpt('seg3', barb([[0.012, 0.044, -0.18], [0.028, 0.054, -0.222], [0.02, 0.086, -0.248]], 0.0125, [1, 0, 0], 4), {}, { mirror: true });

  // Head: blunt dark hood over a soft muzzle, one bright eye a side
  b.addSculpt('head', plate({
    width: [0.027, 0.046, 0.046], height: [0.024, 0.042, 0.042], length: 0.086, wrap: 1.35, facet: 0.15, keel: 0.004, nose: 0.012, flare: 0.003,
    thickness: 0.004, rings: [2, 0.003], seed: 8, grid: [8, 6],
  }, shellPaint(8, 0.3)), { at: [0, 0.058, 0.212], rot: [0.12, 0, 0] });
  b.addSculpt('head', sweep([[0, 0.062, 0.12], [0, 0.054, 0.17], [0, 0.05, 0.21]], { steps: 5, around: 8, wide: 1.1, radius: (t) => 0.031 * (1 - t * 0.42), paint: (t) => tone(MEAT_DARK, MEAT, t) }));
  b.add('head', sphere(0.0108, 10), EYE, { at: [0.0325, 0.0725, 0.2] }, true);
  b.add('head', sphere(0.0062, 7), { ...EYE, color: 0x120806, glow: 0 }, { at: [0.037, 0.0735, 0.206] }, true);
  for (const [side, name] of [[1, 'jawL'], [-1, 'jawR']] as const) {
    b.part(name, [0.026 * side, 0.05, 0.195], 'head');
    b.addSculpt(name, sweep([[0.02 * side, 0.052, 0.185], [0.04 * side, 0.047, 0.217], [0.036 * side, 0.04, 0.247], [0.008 * side, 0.034, 0.266]], {
      steps: 9, around: 6, radius: (t, a) => 0.0115 * (1 - t ** 2.4) * (0.75 + 0.35 * Math.abs(Math.sin(a))),
      paint: (t) => tone(SHELL_DARK, IVORY, t * 2.2 - 0.1),
    }));
  }
  b.part('feelers', [0, 0.05, 0.2], 'head');
  b.addSculpt('feelers', sweep([[0.007, 0.05, 0.195], [0.013, 0.043, 0.222], [0.009, 0.026, 0.236]], { steps: 4, around: 5, radius: (t) => 0.0062 * (1 - t) ** 0.6, paint: (t) => tone(TONGUE, MEAT_DARK, 0.5 - t) }), {}, { mirror: true });

  return b.build({ height: 0.15, radius: 0.18 }, (p, s) => {
    const t = s.time + s.seed * 30;
    // Now and then it stops, rears up and looks about; otherwise a hump runs from tail to head
    const rest = smooth(Math.sin(t * 0.41) * 4 - 2.4);
    const going = 1 - rest;
    let ahead = 0;
    let up = 0;
    for (let i = 0; i < 4; i++) {
      const step = crawl(t, i);
      const rise = step.up * (i === 0 ? 0.009 : 0.015);
      const q = p[GRUB[i]];
      q.z = (step.ahead - ahead) * going;
      q.y = (rise - up) * going;
      q.ry = Math.sin(t * 0.7 - i * 1.1) * 0.13;
      // The part that is squeezed forward swells, the planted part thins
      q.sx = q.sy = 1 + (step.up * 0.07 - 0.02) * going + Math.sin(t * 2.4 - i) * 0.012;
      ahead = step.ahead;
      up = rise;
    }
    p.body.ry = Math.sin(t * 0.33) * 0.2;
    p.seg0.rx = -0.34 * rest;
    p.seg1.rx = 0.2 * rest;
    p.head.rx = 0.1 * going - 0.16 * rest + Math.sin(t * 2.1) * 0.06;
    p.head.ry = Math.sin(t * 1.3) ** 3 * (0.16 + 0.5 * rest);
    p.head.rz = Math.sin(t * 0.9) * 0.18 * rest;
    const chew = Math.max(0, Math.sin(t * 6.3)) * Math.max(0, Math.sin(t * 0.8 + 1)) * 0.3;
    p.jawL.ry = 0.16 - chew + 0.12 * rest;
    p.jawR.ry = -p.jawL.ry;
    p.feelers.rx = Math.sin(t * 7) * 0.22;
    if (s.death > 0) {
      const k = smooth(s.death * 2);
      p.body.rz = 2.8 * k; p.body.y = 0.03 * k;
      p.seg1.rx = -0.3 * k; p.seg3.rx = 0.4 * k;
      p.jawL.ry = 0.5 * k; p.jawR.ry = -0.5 * k;
    }
  });
}

const flat = (y: number): Vec3 => [0, y, 0];
const around = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** Distance from `from` to the skin along a direction, exact enough for a smooth mesh. */
function depth(sdf: Sdf, [x, y, z]: Vec3, dx: number, dy: number, dz: number): number {
  let near = 0;
  let far = 0.05;
  while (far < 2 && sdf(x + dx * far, y + dy * far, z + dz * far) < 0) { near = far; far += 0.05; }
  for (let i = 0; i < 7; i++) {
    const t = (near + far) / 2;
    if (sdf(x + dx * t, y + dy * t, z + dz * t) < 0) near = t; else far = t;
  }
  return (near + far) / 2;
}

interface PodOptions {
  sac: Sdf;
  low: number;
  high: number;
  middle: number;
  /** Size of the thing inside, about the radius of the sac. */
  size: number;
  rings: number;
  around: number;
  /** Where it kicks: angle and height of each lump under the skin. */
  kicks: ReadonlyArray<readonly [part: string, angle: number, y: number]>;
}

/** Outline of the creature in the sac: a heavy head bent to a curled spine, and three folded limbs. Below 0 is inside. */
const CURL: ReadonlyArray<ReadonlyArray<readonly [x: number, y: number, r: number]>> = [
  [[0.3, 0.18, 0.13], [0.2, 0.42, 0.21], [-0.16, 0.48, 0.17], [-0.42, 0.2, 0.18], [-0.42, -0.18, 0.17], [-0.16, -0.46, 0.12], [0.2, -0.5, 0.06], [0.36, -0.36, 0.02]],
  [[-0.36, 0.2, 0.08], [-0.04, 0.12, 0.07], [0.12, -0.06, 0.02]],
  [[-0.36, -0.08, 0.08], [-0.02, -0.1, 0.07], [0.16, -0.26, 0.02]],
];
function curled(x: number, y: number): number {
  let best = 9;
  for (const line of CURL) for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay, ar] = line[i];
    const [bx, by, br] = line[i + 1];
    const t = clamp01(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - ar - (br - ar) * t);
  }
  return best;
}

/** The living sac: a lit membrane with something dark curled up behind it, veins outside, lips on top and lumps that kick from within. */
function pod(b: FlyerBuilder, o: PodOptions): void {
  const skin = (x: number, y: number, z: number): Surface => {
    const up = (y - o.low) / (o.high - o.low);
    const cloud = noise3(x * 1.4 / o.size, y * 1.4 / o.size, z * 1.4 / o.size);
    const light = tone(FILM, FILM_LIT, 1.2 - up * 0.85 + cloud * 0.6);
    return tone(light, FILM_DARK, Math.max(0, up - 0.86) * 3);
  };
  const lumps = (x: number, y: number, z: number): number => o.size * 0.055 * noise3(x * 2.3 / o.size + 3, y * 2.3 / o.size, z * 2.3 / o.size);
  const out = (angle: number, tilt: number): Vec3 => {
    const [dx, dy, dz] = [Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt)];
    const t = depth(o.sac, flat(o.middle), dx, dy, dz);
    const f = t + lumps(dx * t, o.middle + dy * t, dz * t);
    return [dx * f, o.middle + dy * f, dz * f];
  };
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  const push = (v: Vec3): void => { positions.push(...v); surfaces.push(skin(...v)); };
  push(out(0, -Math.PI / 2));
  for (let i = 1; i < o.rings; i++) for (let j = 0; j < o.around; j++) push(out(((j + (i % 2) * 0.5) / o.around) * Math.PI * 2, -Math.PI / 2 + (i / o.rings) * Math.PI));
  push(out(0, Math.PI / 2));
  const last = positions.length / 3 - 1;
  const at = (i: number, j: number): number => 1 + (i - 1) * o.around + ((j + o.around) % o.around);
  for (let j = 0; j < o.around; j++) {
    indices.push(0, at(1, j + 1), at(1, j), last, at(o.rings - 1, j), at(o.rings - 1, j + 1));
    for (let i = 1; i < o.rings - 1; i++) {
      const s = i % 2;
      // Staggered rows make even triangles instead of a grid
      if (s) indices.push(at(i, j), at(i + 1, j + 1), at(i + 1, j), at(i, j), at(i, j + 1), at(i + 1, j + 1));
      else indices.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    }
  }
  b.addSculpt('sac', finish(positions, indices, surfaces));

  // Its shadow falls on a finer patch of skin on either side; the patch dives under at its rim, so only the shadow is seen to move
  b.part('brood', flat(o.middle), 'sac');
  const GRID = 14;
  for (const [facing, way] of [[-0.6, 1], [2.5, -1]] as const) {
    const at: number[] = [];
    const tones: Surface[] = [];
    const faces: number[] = [];
    for (let i = 0; i <= GRID; i++) for (let j = 0; j <= GRID; j++) {
      const u = (i / GRID) * 2 - 1;
      const v = (j / GRID) * 2 - 1;
      const spot = out(facing + way * u * 0.85, v * 0.8 + 0.22);
      const rim = Math.max(Math.abs(u), Math.abs(v));
      const lift = 1.012 - 0.04 * smooth((rim - 0.68) / 0.32);
      const raised: Vec3 = [spot[0] * lift, o.middle + (spot[1] - o.middle) * lift, spot[2] * lift];
      at.push(...raised);
      tones.push(tone(skin(...spot), SHADOW, smooth(0.5 - curled(u, v) / 0.16) * 0.92));
      if (i === 0 || j === 0) continue;
      const k = i * (GRID + 1) + j;
      const [p, q, r] = [k - GRID - 2, k - GRID - 1, k - 1];
      if (way > 0) faces.push(p, r, q, q, r, k); else faces.push(p, q, r, q, k, r);
    }
    b.addSculpt('brood', finish(at, faces, tones));
  }

  for (const [part, angle, y] of o.kicks) kick(b, part, out(angle, Math.atan2(y - o.middle, o.size)), flat(o.middle), o.size * 0.3, skin);
  // Vessels climb out of the foot and fork once, sunk half into the skin
  for (let i = 0; i < 5; i++) {
    const start = i * 1.2566 + 0.5 + Math.sin(i * 5.3) * 0.2;
    const way = i % 2 ? 1 : -1;
    const top = 0.5 + 0.3 * Math.abs(Math.sin(i * 2.7));
    const trunk = (u: number): Vec3 => out(start + way * (u * 0.35 + 0.09 * Math.sin(u * 7 + i)), -1.15 + (top + 1.15) * u);
    const fork = (u: number): Vec3 => out(start + way * (0.45 * 0.35 + 0.09 * Math.sin(3.15 + i) - u * (0.75 - 0.25 * u)), -1.15 + (top + 1.15) * (0.45 + u * 0.3));
    for (const [line, thick] of [[trunk, 0.075], [fork, 0.045]] as const) {
      b.addSculpt('sac', sweep([0, 0.2, 0.4, 0.6, 0.8, 1].map(line), {
        steps: 8, around: 5, up: around(start, 1, 0.3), radius: (t) => o.size * thick * (1 - t * 0.85), paint: (t) => tone(VEIN, FILM, t * 0.8 - 0.1),
      }));
    }
  }
  // Puckered lips that part over the glow when it is about to hatch
  const top = out(0, Math.PI / 2)[1];
  const lip = o.size * 0.26;
  b.add('sac', sphere(lip * 0.6, 8), YOLK, { at: [0, top - lip * 0.3, 0], scale: [1, 0.6, 1] });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.0472 + 0.3;
    b.addSculpt('lips', sweep([out(a, 1.24), out(a, 1.38), around(a + 0.08, lip * 0.55, top + lip * 0.16), around(a + 0.2, lip * 0.2, top + lip * (0.5 + 0.12 * Math.sin(i * 2.4)))], {
      steps: 5, around: 6, up: around(a, 1, 1), wide: 1.4, radius: (t) => lip * 0.3 * Math.sin(Math.min(1, t * 0.8 + 0.06) * Math.PI) ** 0.8, paint: (t, ang) => tone(tone(MEAT_DARK, MEAT, 0.5 + 0.5 * Math.cos(ang) + t * 0.2), MEAT_LIT, (t - 0.6) * 1.8),
    }));
  }
}

/** Patch of the skin with a lump under it. It rests just inside the sac and is pushed out by moving the part. */
function kick(b: FlyerBuilder, part: string, spot: Vec3, middle: Vec3, r: number, skin: (x: number, y: number, z: number) => Surface): void {
  const d: Vec3 = [spot[0] - middle[0], spot[1] - middle[1], spot[2] - middle[2]];
  const l = Math.hypot(...d);
  const n: Vec3 = [d[0] / l, d[1] / l, d[2] / l];
  const k = Math.hypot(n[0], n[2]) || 1;
  const s: Vec3 = [n[2] / k, 0, -n[0] / k];
  const t: Vec3 = [n[1] * s[2], n[2] * s[0] - n[0] * s[2], -n[1] * s[0]];
  b.part(part, spot, 'sac');
  const RINGS = 4;
  const AROUND = 9;
  const positions: number[] = [];
  const surfaces: Surface[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < (i ? AROUND : 1); j++) {
    const a = (j / AROUND) * Math.PI * 2;
    const f = i / RINGS;
    const c = Math.cos(a) * f * r;
    const e = Math.sin(a) * f * r * 1.35;
    const h = r * 0.55 * (Math.cos(f * Math.PI) - 1) * 0.5;
    const v: Vec3 = [spot[0] + s[0] * c + t[0] * e + n[0] * h, spot[1] + s[1] * c + t[1] * e + n[1] * h, spot[2] + s[2] * c + t[2] * e + n[2] * h];
    positions.push(...v);
    surfaces.push(tone(skin(...v), FILM_DARK, (1 - f) * 0.5));
  }
  const at = (i: number, j: number): number => (i ? 1 + (i - 1) * AROUND + (j % AROUND) : 0);
  for (let j = 0; j < AROUND; j++) {
    indices.push(0, at(1, j), at(1, j + 1));
    for (let i = 1; i < RINGS; i++) indices.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1));
  }
  b.addSculpt(part, finish(positions, indices, surfaces));
}

/** Push a lump out along its direction: a quick jab and a slow sink. `to` is the unit direction from the middle. */
function jab(part: PartPose, to: Vec3, t: number, size: number, vigour: number): void {
  const f = t - Math.floor(t);
  const out = f < 0.05 ? f / 0.05 : Math.max(0, 1 - (f - 0.05) / 0.3);
  const push = (-0.16 + 0.3 * smooth(out) * vigour) * size;
  part.x = to[0] * push; part.y = to[1] * push; part.z = to[2] * push;
}

/** The creature turns over in its sleep, and struggles when its time has come. */
function stir(part: PartPose, t: number, busy: number, strain: number): void {
  part.ry = Math.sin(t * 0.5) * 0.12 + Math.sin(t * 1.7) ** 5 * 0.1 * (0.5 + busy) + Math.sin(t * 13) * 0.05 * strain;
}

/** Direction in which the lump at this angle and height moves. */
function aim(angle: number, y: number, middle: number, size: number): Vec3 {
  const tilt = Math.atan2(y - middle, size);
  return [Math.sin(angle) * Math.cos(tilt), Math.sin(tilt), Math.cos(angle) * Math.cos(tilt)];
}

interface RibOptions {
  part: string;
  angle: number;
  /** Radius and height from the root to the tip. */
  path: ReadonlyArray<readonly [r: number, y: number]>;
  thick: number;
  /** Lengths (0..1) at which a pair of barbs or a single barb sits. */
  barbs: ReadonlyArray<number>;
  barb: number;
  twist?: number;
  /** How much of its back is in the owner's colour, 0..1. */
  crest?: number;
  steps?: number;
}
const RIB_JOINTS = [0, 0.24, 0.48, 0.74, 1];

/** Segmented claw that hugs the sac, a team-coloured crest down its back and barbs pointing outward. */
function rib(b: FlyerBuilder, o: RibOptions): void {
  const n = o.path.length - 1;
  const twist = o.twist ?? 0;
  const points = o.path.map(([r, y], i) => around(o.angle + (twist * i) / n, r, y));
  const across: Vec3 = [Math.cos(o.angle), 0, -Math.sin(o.angle)];
  b.addSculpt(o.part, sweep(points, {
    stations: sleeveStations(RIB_JOINTS, o.steps ?? 3), around: 8, up: across, wide: 0.92,
    radius: (t, a) => o.thick * (t < 0.74 ? 1 - t * 0.35 : 0.74 * (1 - (t - 0.74) / 0.26) ** 0.7) * sleeve(t, RIB_JOINTS, 0.22) * (1 + 0.22 * Math.max(0, Math.sin(a)) ** 3),
    paint: (t, a) => {
      const f = t < 0.24 ? t / 0.24 : t < 0.48 ? (t - 0.24) / 0.24 : t < 0.74 ? (t - 0.48) / 0.26 : (t - 0.74) / 0.26;
      const back = Math.max(0, Math.sin(a));
      const base = tone(tone(SHELL_DARK, SHELL, f * 1.2 + back * 0.3), CREST, (back - 0.75 + (o.crest ?? 0.4) * 0.6) * 2.6 * Math.min(1, f * 2));
      return t > 0.742 ? tone(base, IVORY, f * 1.6 - 0.3) : tone(base, SHELL_LIT, (f - 0.72) * 2);
    },
  }));
  for (const t of o.barbs) {
    const f = t * n;
    const i = Math.min(n - 1, Math.floor(f));
    const [r0, y0] = o.path[i];
    const [r1, y1] = o.path[i + 1];
    const r = r0 + (r1 - r0) * (f - i);
    const y = y0 + (y1 - y0) * (f - i);
    const a = o.angle + twist * t;
    b.addSculpt(o.part, barb([around(a, r + o.thick * 0.3, y), around(a, r + o.thick * 0.8 + o.barb * 0.45, y + o.barb * 0.08), around(a, r + o.thick * 0.6 + o.barb, y - o.barb * 0.42)], o.thick * 0.62, across, 4));
  }
}

/** Fleshy foot that grips the ground with folds between its toes. */
function foot(b: FlyerBuilder, radius: number, height: number, toes: number, cell: number): void {
  const pad = displace(ellipsoid(0, 0, 0, radius, height, radius), (x, _y, z) => {
    const a = Math.atan2(x, z);
    return height * (0.42 * Math.cos(a * toes) + 0.22 * Math.sin(Math.hypot(x, z) / radius * 16)) * Math.min(1, Math.hypot(x, z) / radius * 1.4);
  });
  b.addSculpt('base', sculpt(pad, {
    min: [-radius * 1.3, -height * 0.25, -radius * 1.3], max: [radius * 1.3, height * 1.6, radius * 1.3], cell, occlusion: 0,
    paint: (x, y, z) => tone(tone(MEAT_DARK, MEAT, y / height * 1.5 - 0.5 + noise3(x * 2.5 / radius, 1, z * 2.5 / radius) * 0.6), MEAT_LIT, y / height * 1.2 - 0.95),
  }));
}

const EGG = { middle: 0.27, size: 0.2, kicks: [['kickA', 0.35, 0.33], ['kickB', 2.4, 0.4]] } as const;
const EGG_AIM = EGG.kicks.map(([, a, y]) => aim(a, y, EGG.middle, EGG.size));
const CLAWS = ['claw0', 'claw1', 'claw2', 'claw3', 'claw4', 'claw5'] as const;
const clawAngle = (i: number): number => (i / 6) * Math.PI * 2 + 0.2;

/** Tilt a claw that is rooted at angle `a` outward (positive) or inward. */
function lean(part: PartPose, a: number, by: number): void {
  part.rx = by * Math.cos(a);
  part.rz = -by * Math.sin(a);
}

/** Larva turned into an egg: a lit sac with something curled up in it, held by six jointed claws that let go when it hatches. */
export function egg(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('sac', [0, 0.05, 0], 'base').part('lips', [0, 0.5, 0], 'sac');
  const sac = blendAll(0.07, ellipsoid(0, 0.25, 0, 0.198, 0.235, 0.198), ellipsoid(0, 0.4, 0, 0.13, 0.13, 0.13));
  pod(b, { sac, low: 0.02, high: 0.53, rings: 15, around: 22, ...EGG });
  foot(b, 0.235, 0.07, 6, 0.042);
  CLAWS.forEach((part, i) => {
    const a = clawAngle(i);
    const k = 0.92 + 0.14 * noise3(i * 3.7, 1.5, 5);
    b.part(part, around(a, 0.25, 0.01), 'base');
    rib(b, {
      part, angle: a, twist: 0.12, thick: 0.038, barb: 0.07, barbs: i % 2 ? [0.42] : [0.3, 0.62], crest: i % 2 ? 1.3 : 0.45, steps: 2,
      path: [[0.275, -0.015], [0.238, 0.13], [0.232, 0.27], [0.196, 0.4 * k], [0.13, 0.5 * k]],
    });
    b.addSculpt('base', barb([around(a - 0.12, 0.21, 0.035), around(a - 0.15, 0.3, 0.036), around(a - 0.22, 0.365, 0)], 0.032, around(a + 1.57, 1, 0), 4, 6, MEAT_DARK));
  });
  return b.build({ height: 0.58, radius: 0.32 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const ripe = smooth((s.busy - 0.75) * 4);
    const thump = heart(t * (0.75 + s.busy * 0.6));
    const strain = ripe * (0.45 + 0.55 * Math.max(0, Math.sin(t * 4.3)));
    const shake = strain * Math.sin(t * 31);
    const size = 0.88 + s.busy * 0.12 + thump * (0.018 + ripe * 0.03);
    p.sac.sx = p.sac.sz = size - strain * 0.03;
    p.sac.sy = size + thump * 0.02 + Math.sin(t * 1.1) * 0.01 + strain * 0.06;
    p.sac.rz = shake * 0.05 + Math.sin(t * 0.8) * 0.02;
    p.sac.rx = Math.cos(t * 27) * 0.035 * strain;
    const kicking = 0.45 + s.busy * 0.55;
    const pace = 0.28 + s.busy * 0.5 + ripe * 0.6;
    jab(p.kickA, EGG_AIM[0], t * pace, EGG.size, kicking);
    jab(p.kickB, EGG_AIM[1], t * pace * 0.73 + 0.45, EGG.size, kicking);
    stir(p.brood, t, s.busy, strain);
    p.lips.sx = p.lips.sz = 1 + thump * 0.05 + ripe * 0.15 + strain * 0.2;
    p.lips.y = -ripe * 0.012;
    p.lips.sy = 1 - ripe * 0.25;
    for (let i = 0; i < 6; i++) {
      const grip = Math.sin(t * 1.3 + i * 1.9) * 0.02;
      lean(p[CLAWS[i]], clawAngle(i), -0.06 + s.busy * 0.07 + thump * 0.02 + grip + ripe * 0.1 + strain * 0.08 + shake * 0.03);
    }
    if (s.death > 0) {
      const k = smooth(s.death * 2);
      p.sac.sy = 1 - 0.85 * k; p.sac.sx = p.sac.sz = 1 + 0.35 * k;
      for (let i = 0; i < 6; i++) lean(p[CLAWS[i]], clawAngle(i), 0.7 * k + 0.1 * Math.sin(i * 2.3) * k);
      p.lips.sx = p.lips.sz = 1 + 1.2 * k;
    }
  });
}

interface BandOptions { sac: Sdf; middle: number; low: number; high: number; count: number; width: number; barb: number }

/** Plated coils wound up a sac, every other one in the owner's colour, with thorns along the ridge. */
function coils(b: FlyerBuilder, o: BandOptions): void {
  const STOPS = [0, 0.2, 0.4, 0.6, 0.8, 1];
  for (let i = 0; i < o.count; i++) {
    const own = i % 2 === 1;
    const at = (u: number, lift: number): Vec3 => {
      const angle = (i / o.count) * Math.PI * 2 + u * 2.1 + Math.sin(u * 5 + i) * 0.05;
      const y = o.low + (o.high - o.low) * (0.05 + u * 0.87);
      const r = depth(o.sac, flat(y), Math.sin(angle), 0, Math.cos(angle)) + lift;
      return around(angle, r, y);
    };
    b.addSculpt('bands', sweep(Array.from({ length: 9 }, (_, k) => at(k / 8, o.width * 0.12)), {
      stations: sleeveStations(STOPS, 3), around: 8,
      radius: (t, a) => {
        const out = Math.max(0, -Math.sin(a));
        return o.width * (0.62 + 0.38 * Math.abs(Math.cos(a)) + 0.22 * out ** 4) * Math.min(1, 0.45 + t * 5, (1.02 - t) * 4.5) * sleeve(t, STOPS, 0.26);
      },
      paint: (t, a) => {
        const f = (t * 5) % 1;
        const ridge = Math.max(0, -Math.sin(a));
        const base = tone(SHELL_DARK, SHELL, f * 0.9 + ridge * 0.4);
        return tone(own ? tone(base, CREST, ridge * 3 - 0.4) : tone(base, CREST, (ridge - 0.86) * 4), SHELL_LIT, t % 0.2 > 0.17 ? 0.75 : 0);
      },
    }));
    [0.2, 0.42, 0.63, 0.82].forEach((u, k) => {
      const big = o.barb * (k === 1 || k === 2 ? 1 : 0.7);
      const raised = ([x, y, z]: Vec3, by: number): Vec3 => [x, y + by, z];
      const path = [at(u, o.width * 0.4), raised(at(u, o.width * 0.6 + big * 0.55), big * 0.25), raised(at(u - 0.03, o.width * 0.5 + big), big * 0.85)];
      b.addSculpt('bands', barb(path, o.width * 0.62, [0, 1, 0.3], 4, 5));
    });
  }
}

const COCOON = { middle: 0.4, size: 0.33, kicks: [['kickA', 0.55, 0.5], ['kickB', -1.2, 0.42], ['kickC', 2.9, 0.52]] } as const;
const COCOON_AIM = COCOON.kicks.map(([, a, y]) => aim(a, y, COCOON.middle, COCOON.size));

/** Unit changing form on the ground: a heavy sac bound by plated coils and rooted in the creep. */
export function cocoon(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('sac', [0, 0.06, 0], 'base').part('bands', [0, 0.06, 0], 'base').part('lips', [0, 0.74, 0], 'sac');
  const sac = blendAll(0.1, ellipsoid(0, 0.34, 0, 0.32, 0.33, 0.33), ellipsoid(0.02, 0.58, -0.02, 0.2, 0.2, 0.2), ellipsoid(0, 0.24, 0.1, 0.26, 0.22, 0.25));
  pod(b, { sac, low: 0.03, high: 0.78, rings: 18, around: 26, ...COCOON });
  coils(b, { sac, middle: 0.4, low: 0.05, high: 0.78, count: 5, width: 0.05, barb: 0.12 });
  foot(b, 0.38, 0.1, 7, 0.064);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    b.addSculpt('base', sweep([around(a, 0.24, 0.16), around(a + 0.05, 0.4, 0.1), around(a + 0.18, 0.52, 0.03), around(a + 0.12, 0.64, -0.005)], {
      steps: 9, around: 7, up: [0, 1, 0], radius: (t, ang) => (0.056 * (1 - t) ** 0.8 + 0.004) * (1 + 0.16 * Math.abs(Math.sin(t * 16))) * (1 + 0.14 * Math.max(0, Math.cos(ang)) ** 2),
      paint: (t, ang) => tone(i % 2 ? tone(MEAT_DARK, MEAT, 0.6 + 0.4 * Math.cos(ang)) : tone(MEAT_DARK, MEAT_LIT, 0.35 * Math.cos(ang)), MEAT_DARK, t * 1.4 - 0.5),
    }));
  }
  return b.build({ height: 0.88, radius: 0.5 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const ripe = smooth((s.busy - 0.75) * 4);
    const thump = heart(t * (0.7 + ripe * 0.6));
    const strain = ripe * (0.4 + 0.6 * Math.max(0, Math.sin(t * 3.7)));
    const size = 0.97 + thump * (0.03 + ripe * 0.03) + s.busy * 0.03;
    p.sac.sx = p.sac.sz = size; p.sac.sy = 0.99 + thump * 0.02 + strain * 0.04;
    p.sac.rz = Math.sin(t * 29) * 0.035 * strain + Math.sin(t * 0.9) * 0.014;
    p.bands.sx = p.bands.sz = 1 + thump * 0.022 + s.busy * 0.03 + strain * 0.03;
    p.bands.ry = -strain * 0.08 + Math.sin(t * 0.6) * 0.015;
    p.bands.rz = p.sac.rz;
    const vigour = 0.6 + s.busy * 0.4;
    const pace = 0.3 + s.busy * 0.3 + ripe * 0.5;
    jab(p.kickA, COCOON_AIM[0], t * pace, COCOON.size, vigour);
    jab(p.kickB, COCOON_AIM[1], t * pace * 0.8 + 0.4, COCOON.size, vigour);
    jab(p.kickC, COCOON_AIM[2], t * pace * 0.67 + 0.7, COCOON.size, vigour);
    stir(p.brood, t, s.busy, strain);
    p.lips.sx = p.lips.sz = 1 + thump * 0.06 + strain * 0.3;
    p.lips.y = -strain * 0.015;
    p.lips.sy = 1 + Math.sin(t * 1.4) * 0.06 - strain * 0.25;
    if (s.death > 0) {
      const k = smooth(s.death * 2);
      p.sac.sy = 1 - 0.8 * k; p.bands.sy = 1 - 0.7 * k; p.bands.sx = p.bands.sz = 1 + 0.25 * k;
    }
  });
}

const CORDS = [['cord0a', 'cord0b'], ['cord1a', 'cord1b'], ['cord2a', 'cord2b'], ['cord3a', 'cord3b']] as const;

const BLADDERS = ['gas0', 'gas1', 'gas2', 'gas3'] as const;
const AIR = { middle: -0.02, size: 0.46, kicks: [['kickA', 0.1, 0.12], ['kickB', 1.75, 0.05], ['kickC', -2.3, 0.15]] } as const;
const AIR_AIM = AIR.kicks.map(([, a, y]) => aim(a, y, AIR.middle, AIR.size));

/** Flyer changing form: the same bound sac slung under four gas bladders that puff in turn, trailing cords. */
export function airCocoon(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]).part('sac', [0, 0, 0], 'base').part('bands', [0, 0, 0], 'base').part('lips', [0, 0.52, 0], 'sac');
  const sac = blendAll(0.12, ellipsoid(0, 0.03, 0, 0.45, 0.4, 0.48), ellipsoid(0, -0.35, 0, 0.23, 0.26, 0.24), ellipsoid(0, 0.34, -0.02, 0.26, 0.21, 0.28));
  pod(b, { sac, low: -0.62, high: 0.56, rings: 19, around: 28, ...AIR });
  coils(b, { sac, middle: 0, low: -0.56, high: 0.52, count: 5, width: 0.06, barb: 0.15 });
  ([[0.36, 0.3], [-0.36, 0.3], [0.36, -0.32], [-0.36, -0.32]] as const).forEach(([x, z], i) => {
    const part = BLADDERS[i];
    b.part(part, [x * 0.7, 0.22, z * 0.7], 'sac');
    b.addSculpt(part, sweep([[x * 0.6, 0.2, z * 0.6], [x * 0.98, 0.31, z * 0.98], [x * 1.1, 0.54, z * 1.1]], {
      steps: 10, around: 10, up: [z, 0, -x],
      radius: (t, a) => (0.055 + 0.09 * Math.sin(Math.min(1, t * 1.03) * Math.PI) ** 0.8 - t * 0.035) * (1 + 0.07 * Math.cos(a * 5)),
      paint: (t, a) => tone(tone(FILM_DARK, FILM, Math.sin(t * Math.PI) * 1.7 - 0.15 * (1 - Math.cos(a * 5))), FILM_LIT, Math.sin(t * Math.PI) * 1.7 - 1 + 0.2 * Math.cos(a * 5)),
    }));
    b.addSculpt(part, barb([[x * 1.08, 0.5, z * 1.08], [x * 1.15, 0.62, z * 1.15], [x * 1.0, 0.74, z * 1.04]], 0.05, [z, 0.1, -x], 5, 6));
  });
  CORDS.forEach((names, i) => {
    const a = i * 1.571 + 0.6;
    b.tentacle({
      names, parent: 'base', joints: [0, 1],
      points: [around(a, 0.12, -0.5), around(a + 0.2, 0.17, -0.7), around(a + 0.6, 0.12, -0.88), around(a + 0.9, 0.17, -1.04 + (i % 2) * 0.12)],
      tube: { steps: 14, around: 6, radius: (t) => (0.055 * (1 - t) + 0.007) * (1 + 0.22 * (1 - segment(t, 7))), paint: (t) => tone(tone(MEAT, MEAT_DARK, 1 - segment(t, 7) * 1.4), MEAT_DARK, t * 1.4 - 0.6) },
    });
  });
  return b.build({ height: 0.72, radius: 0.6, hover: 2.6 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const ripe = smooth((s.busy - 0.75) * 4);
    const thump = heart(t * (0.65 + ripe * 0.6));
    const strain = ripe * (0.4 + 0.6 * Math.max(0, Math.sin(t * 3.7)));
    p.base.y = Math.sin(t * 0.9) * 0.06;
    p.base.rz = Math.sin(t * 0.7) * 0.05 + Math.sin(t * 27) * 0.025 * strain;
    p.base.rx = Math.cos(t * 0.6) * 0.04;
    p.sac.sx = p.sac.sz = 0.97 + thump * 0.035 + s.busy * 0.03; p.sac.sy = 0.99 + thump * 0.02;
    p.bands.sx = p.bands.sz = 1 + thump * 0.022 + s.busy * 0.03;
    p.bands.ry = -strain * 0.08 + Math.sin(t * 0.6) * 0.015;
    const pace = 0.26 + s.busy * 0.3 + ripe * 0.5;
    jab(p.kickA, AIR_AIM[0], t * pace, AIR.size, 0.6 + s.busy * 0.4);
    jab(p.kickB, AIR_AIM[1], t * pace * 0.8 + 0.4, AIR.size, 0.6 + s.busy * 0.4);
    jab(p.kickC, AIR_AIM[2], t * pace * 0.67 + 0.7, AIR.size, 0.6 + s.busy * 0.4);
    stir(p.brood, t, s.busy, strain);
    p.lips.sx = p.lips.sz = 1 + thump * 0.06 + strain * 0.3;
    p.lips.y = -strain * 0.02;
    for (let i = 0; i < 4; i++) {
      // Each bladder fills and lets go in turn, which is what rocks it
      const puff = Math.sin(t * 1.7 + i * 1.571);
      const q = p[BLADDERS[i]];
      q.sx = q.sz = 1 + puff * 0.07; q.sy = 1 + puff * 0.04;
      const [a, c] = CORDS[i];
      p[a].rx = Math.sin(t * 1.2 + i * 1.7) * 0.15; p[a].rz = Math.cos(t * 1.0 + i * 2.1) * 0.14;
      p[c].rx = Math.sin(t * 1.2 + i * 1.7 - 0.9) * 0.28;
    }
    if (s.death > 0) {
      p.base.y -= s.death * s.death * 2; p.base.rz += s.death * 0.8;
      p.sac.sx = p.sac.sz = 1 - 0.4 * smooth(s.death);
      for (let i = 0; i < 4; i++) p[BLADDERS[i]].sx = p[BLADDERS[i]].sz = 1 - 0.6 * smooth(s.death * 2);
    }
  });
}
