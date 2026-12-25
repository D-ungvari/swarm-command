import {
  blendAll, clamp01, ellipsoid, Detail, horn, limb, mirrorX, noise3, ring, S, smooth, sphere, tint,
  type Model, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { barb, sleeve, sleeveStations, sweep, tone } from './broodKit';
import {
  bank, castOut, FlyerBuilder, husk, membrane, mixPoint, painted, platePaint, rooted, scute, segment, spell, vein, webPaint,
} from './flyerKit';

/** Same lit skin, shell and horn as the overlord it grows from, on half the width. */
const FILM = tint(S.membrane, 0xa84e30, { rough: 0.26, glow: 0.05 });
const FILM_LIT = tint(FILM, 0xf09a3c, { rough: 0.22, glow: 0.3 });
const FILM_DARK = tint(FILM, 0x3c1618, { rough: 0.32, glow: 0 });
const VESSEL = tint(FILM, 0x5e2024, { rough: 0.3, glow: 0 });
const RIB = tint(S.chitin, 0x4d3326, { rough: 0.42 });
const RIB_DARK = tint(RIB, 0x2a1a16);
const RIB_LIT = tint(RIB, 0xa07a50, { rough: 0.38 });
/** The owner's colour, plain to see from above: the largest upper face. */
const CREST = tint(S.chitinTeam, 0xb07c78, { team: 0.94 });
const CREST_RIM = tint(CREST, 0xe6b8a4, { team: 0.7 });
const HORN_ROOT = tint(S.bone, 0x3a2620);
const HORN_TIP = tint(S.bone, 0x9a8468);
const IVORY = tint(S.bone, 0xe2cda0);
const MEAT = tint(S.flesh, 0x8a4630, { rough: 0.36 });
const MEAT_DARK = tint(MEAT, 0x45201c);

const CENTRE = [0, 0.04] as const;
const JOINTS = [0, 0.27, 0.53, 0.77, 1];
/** Necks between the float bladders, and the middles of the bladders, front to rear. */
const PINCHES = [0.045, -0.275, -0.58] as const;
const FLOATS = [0.24, -0.12, -0.42, -0.78] as const;
const SWELLS = ['swell0', 'swell1', 'swell2', 'swell3'] as const;
const BURSTS = [0.03, 0.22, 0.12, 0.33] as const;
const BALLS = ['ball', 'ballUL', 'ballUR', 'ballDL', 'ballDR'] as const;
/** Radius of the eyes on the stalks. */
const CROWN = 0.09;
const STALKS = [['stalkFL', 'tipFL'], ['stalkFR', 'tipFR'], ['stalkBL', 'tipBL'], ['stalkBR', 'tipBR']] as const;
const TRAILS = [['trailL0', 'trailL1'], ['trailR0', 'trailR1'], ['trailM0', 'trailM1']] as const;

function along(z: number): number {
  if (z >= FLOATS[0]) return 0;
  for (let i = 0; i < 3; i++) {
    if (z >= PINCHES[i]) return i * 2 + (FLOATS[i] - z) / (FLOATS[i] - PINCHES[i]);
    if (z >= FLOATS[i + 1]) return i * 2 + 1 + (PINCHES[i] - z) / (PINCHES[i] - FLOATS[i + 1]);
  }
  return 6;
}

const ribRadius = (thick: number) => (t: number, a: number): number =>
  thick * (1 - t * 0.5) * (0.72 + 0.4 * Math.abs(Math.cos(a))) * sleeve(t, JOINTS, 0.3) * Math.min(1, 0.4 + t * 5, (1.03 - t) * 5);
const ribPaint = (t: number, a: number): Surface =>
  tone(tone(RIB_DARK, RIB, segment(t, 4) * 0.9 + 0.3 * Math.abs(Math.sin(a))), RIB_LIT, segment(t, 4) > 0.8 ? 0.7 : 0);

const IRIS: Surface = { color: 0xffa026, metal: 0, rough: 0.08, glow: 0.8, detail: Detail.None };
const IRIS_RIM = tint(IRIS, 0x7a2c10, { glow: 0.1 });
const WET = tint(IRIS, 0x2c0c10, { glow: 0 });
const PUPIL = tint(IRIS, 0x080304, { rough: 0.05, glow: 0 });
/** Hood of the eyes on the stalks. */
const LID = tint(S.chitin, 0x2a1618, { rough: 0.4 });

/** Eyeball looking down +Z, coloured in rings around its pole; the pupil is a shape of its own, so it stays sharp. */
function lens(r: number, segments: number): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = sphere(r, segments).rotateX(Math.PI / 2);
  const at = geometry.getAttribute('position');
  const surfaces: Surface[] = [];
  for (let i = 0; i < at.count; i++) {
    const d = at.getZ(i) < 0 ? 2 : Math.hypot(at.getX(i), at.getY(i)) / r;
    surfaces.push(d < 0.62 ? tone(IRIS, IRIS_RIM, (d - 0.38) * 3) : tone(IRIS_RIM, WET, (d - 0.62) * 5));
  }
  return { geometry, surfaces, occlusion: new Float32Array(at.count).fill(1) };
}

/**
 * Eye of the crown, looking down +Z with its slit along Y: one smooth skin whose rings follow the slit, the iris and the lid, so that
 * these stay in the reduced models, where loose small pieces are left out.
 */
function crownEye(r: number): Sculpt {
  if (skeleton.on) return stubSculpt();
  const around = 8;
  // Angle from the pole across and along the slit, and the colour of each ring
  const rings: ReadonlyArray<readonly [number, number, Surface]> = [
    [0.3, 0.8, PUPIL], [0.4, 0.92, IRIS], [1.0, 1.08, IRIS], [1.1, 1.18, LID],
  ];
  // Plain rings round the back: the lighter levels can save on these instead of on the slit
  const plain = Array.from({ length: 13 }, (_, i) => [1 + (i + 1) * 0.15, 1.14 + (i + 1) * 0.14, LID] as const);
  const points: number[] = [0, 0, 1];
  const surfaces: Surface[] = [PUPIL];
  const index: number[] = [];
  const all = [...rings, ...plain];
  all.forEach(([across, along_, surface], k) => {
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const angle = 1 / Math.hypot(Math.cos(a) / across, Math.sin(a) / along_);
      points.push(Math.sin(angle) * Math.cos(a), Math.sin(angle) * Math.sin(a), Math.cos(angle));
      surfaces.push(surface);
      const [here, next] = [1 + k * around + i, 1 + k * around + ((i + 1) % around)];
      if (k === 0) index.push(0, here, next);
      else index.push(here - around, here, next, here - around, next, next - around);
    }
  });
  points.push(0, 0, -1);
  surfaces.push(LID);
  const [last, end] = [1 + (all.length - 1) * around, 1 + all.length * around];
  for (let i = 0; i < around; i++) index.push(last + i, end, last + ((i + 1) % around));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points.map((v) => v * r), 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  return { geometry, surfaces, occlusion: new Float32Array(surfaces.length).fill(1) };
}

/** Swift watcher: a slim gas hull under a crown of stalked eyes, behind a cluster of eyes that all look for themselves. */
export function overseer(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0]);
  SWELLS.forEach((name, i) => b.part(name, [0, 0.04, FLOATS[i]], 'body'));
  b.part('eyes', [0, -0.02, 0.48], 'body')
    .part('lid', [0, 0.03, 0.66], 'eyes')
    .part('finL', [0.22, 0.06, -0.2], 'body')
    .part('finR', [-0.22, 0.06, -0.2], 'body')
    .part('clawL', [0.2, -0.22, 0.24], 'body')
    .part('clawR', [-0.2, -0.22, 0.24], 'body');

  // Lean hull: a waisted gas body with a keel and two rows of small float bladders
  const hull = blendAll(0.08,
    ellipsoid(0, 0.12, 0.04, 0.25, 0.3, 0.52),
    ellipsoid(0, 0.08, -0.5, 0.14, 0.17, 0.46),
    mirrorX(ellipsoid(0.17, 0.02, 0.2, 0.16, 0.2, 0.2)),
    mirrorX(ellipsoid(0.16, 0.01, -0.12, 0.15, 0.18, 0.19)),
    mirrorX(ellipsoid(0.11, 0.0, -0.42, 0.12, 0.14, 0.18)),
    ellipsoid(0, -0.12, 0.12, 0.16, 0.17, 0.42));
  b.addChain(['swell0', 'body', 'swell1', 'body', 'swell2', 'body', 'swell3'], husk(hull, {
    centre: CENTRE, cap: 4, around: 26,
    rows: [0.4, 0.3, 0.2, 0.11, 0.045, -0.02, -0.12, -0.22, -0.275, -0.33, -0.42, -0.52, -0.58, -0.66, -0.76],
    paint: (x, y, z, ny) => {
      const lit = clamp01(0.55 - ny * 0.6 + noise3(x * 5, y * 5, z * 5) * 0.4);
      const pinch = Math.min(...PINCHES.map((q) => Math.abs(z - q)));
      return tone(tone(FILM, FILM_LIT, lit), FILM_DARK, Math.exp(-((pinch / 0.055) ** 2)) * 0.8 + clamp01((y - 0.24) * 5) * 0.5);
    },
  }), (_x, _y, z) => along(z));
  const roof = platePaint(CREST, CREST_RIM, tint(CREST, 0x5a2a30, { team: 0.8 }));
  [0.42, 0.2, -0.02, -0.24, -0.45, -0.65].forEach((z, i) => {
    const wide = [0.98, 0.94, 0.9, 0.9, 0.95, 1.0][i];
    b.addSculpt('body', scute(hull, {
      centre: CENTRE, z: [z, z - 0.24], angle: [-wide, wide], lift: [0.014, 0.068 - i * 0.004], thickness: 0.038,
      point: 0.08, keel: 0.045, notch: 0.014, taper: 0.14, grid: [12, 4], paint: roof, under: RIB_DARK,
    }));
    const top = castOut(hull, [0, 0.04, z - 0.16], [0, 1, 0], 0.05)[1];
    const h = 0.12 + 0.05 * Math.sin((i / 5) * Math.PI);
    b.addSculpt('body', barb([[0, top - 0.01, z - 0.13], [0, top + h * 0.6, z - 0.2], [0, top + h, z - 0.35]], 0.042, HORN_ROOT, HORN_TIP, [0, 0, 1], 4, 6));
  });
  // Ribs in the necks, a blood vessel and a gill slit on each bladder
  const stations = sleeveStations(JOINTS, 2);
  PINCHES.forEach((z, i) => {
    const end = [2.35, 2.2, 2.0][i];
    const path = Array.from({ length: 8 }, (_, k): Vec3 => {
      const a = 0.7 + (k / 7) * (end - 0.7);
      return castOut(hull, [0, 0.04, z], [Math.sin(a), Math.cos(a), 0], 0.01);
    });
    b.addSculpt('body', sweep(path, { stations, around: 6, up: [0, 0, 1], radius: ribRadius(0.042), paint: ribPaint }), {}, { mirror: true });
    const q = FLOATS[i];
    b.add(SWELLS[i], vein(hull, CENTRE, [[2.4, q - 0.02], [2.0, q + 0.04], [1.65, q], [1.2, q + 0.06]], 0.013, 0.004, 7), VESSEL, {}, true);
    const slit = rooted(hull, castOut(hull, [0, 0.04, q], [Math.sin(1.35), Math.cos(1.35), 0]), 0.004);
    b.add(SWELLS[i], ring(1, 0.55, 9, 4), tone(FILM, FILM_DARK, 0.35), { ...slit, scale: [0.012, 0.018, 0.055] }, true);
  });

  // Eye cluster held in a shell cowl
  const cowl = blendAll(0.06,
    ellipsoid(0, 0.02, 0.52, 0.29, 0.25, 0.17),
    mirrorX(limb([0.2, 0.18, 0.5], [0.32, 0.23, 0.38], 0.08, 0.05)),
    limb([0, 0.22, 0.52], [0, 0.3, 0.38], 0.08, 0.05));
  b.addSculpt('eyes', husk(cowl, {
    centre: [0, 0.02], cap: 5, around: 24, rows: [0.52, 0.47, 0.42],
    paint: (x, y, z) => tone(tone(RIB, RIB_LIT, noise3(x * 16, y * 16, z * 16) * 0.5), RIB_DARK, (z - 0.54) * 9),
  }));
  const eye = (part: string, x: number, y: number, z: number, r: number, mirrored: boolean): void => {
    // Aim each lens outward from the middle of the cluster
    const placed = { at: [x, y, z] as Vec3, rot: [-Math.atan2(y - 0.02, 0.4), Math.atan2(x, 0.34), 0] as Vec3 };
    b.addSculpt(part, lens(r, r > 0.1 ? 18 : r > 0.055 ? 12 : 9), placed, { mirror: mirrored || undefined });
    const slit = sphere(1, r > 0.1 ? 10 : 6).scale(r * 0.13, r * 0.44, r * 0.13).translate(0, 0, r * 0.9);
    b.addSculpt(part, painted(slit, PUPIL), placed, { mirror: mirrored || undefined });
    b.add('eyes', ring(r * 0.98, r * 0.26, r > 0.1 ? 16 : 10, r > 0.055 ? 5 : 4).rotateX(Math.PI / 2), RIB_DARK, placed, mirrored || undefined);
  };
  // The five big ones turn in their sockets, each on its own part
  const sockets: ReadonlyArray<readonly [number, number, number, number]> = [
    [0, 0.03, 0.66, 0.125], [0.165, 0.09, 0.615, 0.072], [-0.165, 0.09, 0.615, 0.072], [0.16, -0.065, 0.615, 0.062], [-0.16, -0.065, 0.615, 0.062],
  ];
  sockets.forEach(([x, y, z, r], i) => {
    b.part(BALLS[i], [x, y, z], 'eyes');
    eye(BALLS[i], x, y, z, r, false);
  });
  eye('eyes', 0.075, 0.185, 0.61, 0.05, true);
  eye('eyes', 0.06, -0.14, 0.62, 0.042, true);
  eye('eyes', 0.25, 0.01, 0.545, 0.044, true);
  // Brow: two shell hoods stepped back from the lenses, and a heavy lid that can close over the great eye
  for (const [front, rear, wide, lift] of [[0.63, 0.44, 1.35, 0.03], [0.5, 0.28, 1.2, 0.055]] as const) {
    b.addSculpt('eyes', scute(cowl, {
      centre: [0, 0], z: [front, rear], angle: [-wide, wide], lift: [0.012, lift], thickness: 0.026,
      point: 0.06, keel: 0.03, notch: 0.014, taper: 0.12, grid: [14, 3], paint: roof, under: RIB_DARK,
    }));
  }
  b.addSculpt('lid', sweep([[-0.145, 0.04, 0.67], [-0.1, 0.125, 0.725], [0, 0.16, 0.745], [0.1, 0.125, 0.725], [0.145, 0.04, 0.67]], {
    stations: sleeveStations([0, 0.3, 0.7, 1], 3), around: 6, up: [0, 1, 0.6], wide: 2.2,
    radius: (t) => (0.007 + 0.009 * Math.sin(t * Math.PI)) * sleeve(t, [0, 0.3, 0.7, 1], 0.15),
    paint: (t) => tone(RIB_DARK, RIB_LIT, Math.sin(t * Math.PI) * 0.6),
  }));
  for (const a of [2.0, 2.5, 3.0]) {
    const [x, y] = [Math.sin(a) * 0.14, 0.03 + Math.cos(a) * 0.14];
    b.add('eyes', horn([[x, y, 0.66], [x * 1.25, y - 0.02, 0.73], [x * 1.1, y - 0.02, 0.79]], 0.017, 0.001, 4, 3), IVORY, {}, true);
  }
  // Cowl horns and mandibles
  b.addSculpt('eyes', barb([[0.17, 0.1, 0.46], [0.36, 0.28, 0.38], [0.48, 0.42, 0.24], [0.5, 0.48, 0.02]], 0.076, HORN_ROOT, HORN_TIP, [0, 0, 1], 7, 7), {}, { mirror: true });
  b.addSculpt('eyes', sweep([[0.16, -0.15, 0.46], [0.25, -0.27, 0.51], [0.22, -0.38, 0.62], [0.1, -0.43, 0.73]], {
    stations: [...sleeveStations([0, 0.24, 0.45], 2), 0.6, 0.75, 0.88, 1], around: 7, up: [1, 0, 0],
    radius: (t) => (t < 0.453 ? 0.054 * sleeve(t, [0, 0.24, 0.45, 1], 0.2) : 0.042 * ((1 - t) / 0.55) ** 0.8 + 0.001),
    paint: (t) => tone(HORN_ROOT, IVORY, t * 2.4 - 1),
  }), {}, { mirror: true });

  // A crown of eyes, the sign to know it by from above: four stalks fanned round the brow, each with an eye that looks up and out
  const roots: ReadonlyArray<readonly [Vec3, Vec3, Vec3, Vec3]> = [
    [[0.13, 0.3, 0.32], [0.18, 0.44, 0.46], [0.22, 0.49, 0.64], [0.26, 0.5, 0.86]],
    [[0.2, 0.24, 0.16], [0.36, 0.36, 0.2], [0.5, 0.42, 0.3], [0.63, 0.44, 0.44]],
  ];
  STALKS.forEach((names, i) => {
    const m = i % 2 ? -1 : 1;
    const points = roots[i >> 1].map(([x, y, z]) => [x * m, y, z] as Vec3);
    b.tentacle({
      names, parent: 'body', joints: [0, 1], points,
      tube: {
        steps: 12, around: 6, radius: (t) => (0.036 * (1 - t) + 0.03) * (0.86 + 0.28 * (1 - segment(t, 8))),
        paint: (t) => tone(MEAT, MEAT_DARK, segment(t, 8) * 1.3 - 0.1),
      },
    });
    const tip = points[3];
    const yaw = Math.atan2(tip[0], tip[2] - 0.1);
    const placed = { at: tip, rot: [-1.15, yaw, 0] as Vec3 };
    b.addSculpt(names[1], crownEye(CROWN), placed);
  });

  // Narrow gliding fins, swept far back along the tail
  const fin = (s: number, v: number): Vec3 => {
    const p = mixPoint(mixPoint([0.22, 0.08, -0.12], [0.12, 0.04, -0.68], v), mixPoint([0.54, 0.16, -0.68], [0.28, 0.06, -1.24], v ** 0.8), s * (1 - 0.2 * Math.abs(Math.sin(v * Math.PI * 3))));
    return [p[0], p[1] + Math.sin(s * 2.4) * 0.07 - 0.03 * s * Math.abs(Math.sin(v * Math.PI * 3)), p[2]];
  };
  const web = membrane(fin, 5, 12, webPaint(6, 0.8), 0.014);
  b.addSculpt('finL', web).addSculpt('finR', web, { scale: [-1, 1, 1] });
  for (const v of [0, 1 / 3, 2 / 3, 1]) {
    const ray = horn([fin(0, v), fin(0.5, v), fin(1.05, v)], v ? 0.026 : 0.042, 0.002, 5, 5);
    b.add('finL', ray, v ? MEAT_DARK : CREST).add('finR', ray, v ? MEAT_DARK : CREST, { scale: [-1, 1, 1] });
  }

  // Folded claws and trailing cords
  for (const [name, m] of [['clawL', 1], ['clawR', -1]] as const) {
    b.addSculpt(name, sweep([[0.16 * m, -0.16, 0.22], [0.3 * m, -0.3, 0.18], [0.28 * m, -0.44, 0.28]], {
      steps: 6, around: 7, up: [0, 0, 1], radius: (t) => 0.058 - 0.03 * t + 0.012 * Math.sin(t * Math.PI), paint: (t) => tone(MEAT, MEAT_DARK, t),
    }));
    b.addSculpt(name, sweep([[0.21 * m, -0.17, 0.18], [0.34 * m, -0.3, 0.15], [0.3 * m, -0.45, 0.26]], {
      stations: sleeveStations([0, 0.5, 1], 2), around: 6, up: [0, 0, 1], radius: (t) => 0.044 * (1 - 0.25 * t) * sleeve(t, [0, 0.5, 1], 0.3) * Math.min(1, 0.4 + t * 4),
      paint: (t) => tone(tone(RIB_DARK, RIB, t), RIB_LIT, segment(t, 2) > 0.8 ? 0.7 : 0),
    }));
    b.addSculpt(name, barb([[0.285 * m, -0.41, 0.26], [0.23 * m, -0.53, 0.42], [0.09 * m, -0.5, 0.54]], 0.038, RIB_DARK, HORN_TIP, [1, 0, 0], 6, 6));
    b.addSculpt(name, barb([[0.29 * m, -0.43, 0.29], [0.31 * m, -0.51, 0.4], [0.24 * m, -0.53, 0.5]], 0.025, HORN_ROOT, IVORY, [1, 0, 0], 4, 5));
  }
  TRAILS.forEach((names, i) => {
    const m = i === 0 ? 1 : i === 1 ? -1 : 0;
    b.tentacle({
      names, parent: 'body', joints: [0, 1],
      points: [[0.12 * m, -0.04 - (m ? 0.04 : 0), -0.7], [0.17 * m, -0.1, -0.94], [0.2 * m, -0.2, -1.18], [0.13 * m, -0.3, -1.4 + Math.abs(m) * 0.16]],
      tube: {
        steps: 14, around: 6, radius: (t) => (0.075 * (1 - t) ** 1.1 + 0.008) * (1 + 0.24 * (1 - segment(t, 7))),
        paint: (t) => tone(tone(MEAT, MEAT_DARK, 1 - segment(t, 7) * 1.4), MEAT_DARK, t * 1.4 - 0.6),
      },
    });
  });

  return b.build({ height: 0.75, radius: 0.85, hover: 3.05 }, (p, s) => {
    const t = s.time + s.seed * 40;
    const still = (1 - s.move) * (s.death > 0 ? 0 : 1);
    // Quicker breath than the overlord's; stride keeps it from jumping when speed changes
    const wave = t * 2.1 + s.stride * 1.5;
    const lead = Math.max(-1, Math.min(1, s.turn * 0.4));
    // Now and then something catches its attention: it rears, every eye snaps to one place, the stalks stand up
    const cycle = t / 9;
    const f = cycle - Math.floor(cycle);
    const alarm = spell(f, 0.55, 0.78, 0.025) * still;
    const where = Math.sin(Math.floor(cycle) * 2.4) * 0.45;

    // It swims in thrusts: fins and stalks beat down, the body shoots up and on, then glides
    const thrust = Math.sin(wave * 1.3 + Math.sin(wave * 1.3) * 0.6);
    p.body.y = Math.sin(t * 1.1) * 0.05 + Math.sin(t * 2.3) * 0.015 + alarm * 0.07 - Math.cos(wave * 1.3 - 0.3) * 0.055 * s.move;
    p.body.z = Math.sin(wave * 1.3 - 0.9) * 0.05 * s.move - alarm * 0.05;
    p.body.rx = (0.16 + thrust * 0.07) * s.move + Math.sin(t * 0.7) * 0.04 - alarm * 0.16;
    p.body.rz = bank(s.turn, 0.18) + Math.sin(t * 0.6) * 0.05;
    p.body.ry = -lead * 0.26 + alarm * where * 0.5;
    for (let i = 0; i < 4; i++) {
      const puff = Math.sin(wave - i * 0.9) * (0.04 + 0.05 * s.move);
      const q = p[SWELLS[i]];
      q.sx = 1 + puff; q.sy = 1 + puff * 0.7;
    }

    // The cluster turns in quick darts, then holds; each ball darts on its own clock
    const beat = t * 0.55;
    const hold = Math.floor(beat);
    const dart = smooth((beat - hold) * 7);
    const from = Math.sin(hold * 2.4) * 0.32;
    const to = Math.sin((hold + 1) * 2.4) * 0.32;
    const calm = 1 - alarm;
    p.eyes.ry = (from + (to - from) * dart) * (1 - s.move * 0.6) * calm + lead * 0.4 + alarm * where * 0.8;
    p.eyes.rx = (Math.sin(hold * 1.7) * (1 - dart) + Math.sin((hold + 1) * 1.7) * dart) * 0.1 * calm - 0.12 * s.move;
    for (let i = 0; i < 5; i++) {
      const clock = t * (0.9 + i * 0.23) + i * 3.7;
      const n = Math.floor(clock);
      const k = smooth((clock - n) * 9);
      const yaw = Math.sin(n * 2.9 + i) * (1 - k) + Math.sin((n + 1) * 2.9 + i) * k;
      const pitch = Math.sin(n * 1.9 + i * 2) * (1 - k) + Math.sin((n + 1) * 1.9 + i * 2) * k;
      p[BALLS[i]].ry = yaw * 0.42 * calm + alarm * where * 0.6;
      p[BALLS[i]].rx = pitch * 0.28 * calm + alarm * 0.12;
    }
    const wink = t * 0.23 - Math.floor(t * 0.23);
    const shut = Math.max(spell(wink, 0.1, 0.16, 0.02), spell(wink, 0.6, 0.65, 0.02)) * calm;
    p.lid.rx = shut * 0.85 - alarm * 0.2 + Math.sin(t * 0.5) * 0.04;

    for (let i = 0; i < 4; i++) {
      const m = i % 2 ? -1 : 1;
      const back = i >> 1;
      const [root, tip] = STALKS[i];
      const sway = wave * 0.7 + i * 1.9;
      // Swept back by the wind of its own speed, tips fluttering a moment behind the roots
      p[root].rx = Math.sin(sway) * 0.1 - (0.3 + back * 0.12 - thrust * 0.13) * s.move - alarm * 0.28;
      p[root].rz = m * (Math.sin(sway * 0.8) * 0.08 - 0.12 * s.move);
      p[root].ry = Math.sin(t * 0.8 + i) * 0.12 - lead * 0.25;
      p[tip].rx = Math.sin(sway - 1.1) * 0.16 - 0.25 * s.move + alarm * 0.3;
      p[tip].rz = m * Math.sin(sway - 0.9) * 0.1;
      p[tip].ry = Math.sin(t * 0.8 + i - 1) * 0.16 - lead * 0.35;
    }
    const paddle = thrust * (0.14 + 0.38 * s.move);
    p.finL.rz = paddle; p.finR.rz = -paddle;
    p.finL.rx = Math.cos(wave * 1.3) * 0.1 - lead * 0.2; p.finR.rx = Math.cos(wave * 1.3) * 0.1 + lead * 0.2;
    p.clawL.rx = Math.sin(t * 1.2) * 0.12 + 0.55 * s.move; p.clawR.rx = Math.sin(t * 1.2 + 1) * 0.12 + 0.5 * s.move;
    p.clawL.rz = -alarm * 0.2; p.clawR.rz = alarm * 0.2;
    for (let i = 0; i < 3; i++) {
      const [root, tip] = TRAILS[i];
      p[root].rx = Math.sin(wave - 2.2 + i * 1.3) * 0.15 + 0.12 * s.move;
      p[root].ry = Math.cos(wave * 0.8 + i * 2) * 0.13 - lead * 0.3;
      p[tip].rx = Math.sin(wave - 3.3 + i * 1.3) * 0.26 + 0.18 * s.move;
      p[tip].ry = Math.cos(wave * 0.8 - 1.1 + i * 2) * 0.22 - lead * 0.45;
    }

    if (s.death > 0) {
      const d = s.death;
      let jolt = 0;
      for (let i = 0; i < 4; i++) {
        // Each bladder strains, then goes, and the hull kicks away from it
        const since = d - BURSTS[i];
        const gone = smooth(since / 0.06);
        const size = 1 + 0.15 * smooth(1 + since / 0.12) * (1 - gone) - gone * 0.42;
        const q = p[SWELLS[i]];
        q.sx = size; q.sy = size * (1 - gone * 0.1);
        if (since > 0) jolt += Math.exp(-since * 14) * (i & 1 ? 1 : -1);
      }
      const drop = clamp01((d - 0.03) / 0.69);
      const flat = smooth((d - 0.7) / 0.12);
      p.body.y = -2.33 * drop * drop * (0.7 + 0.3 * drop) - 0.08 * flat;
      p.body.sy = 1 - 0.3 * flat;
      p.body.rx = 0.5 * smooth(d * 2.5) * (1 - 0.85 * flat);
      p.body.rz = jolt * 0.3 + 0.7 * drop + 0.35 * flat;
      p.body.ry = 0.9 * d;
      p.lid.rx = 0.85 * smooth(d * 2 - 0.8);
      for (let i = 0; i < 5; i++) { p[BALLS[i]].rx = -0.5 * smooth(d * 3); p[BALLS[i]].ry = Math.sin(i * 2.3) * 0.5; }
      // The stalks whip once, then fall limp; the hull lies on its right side, so the left ones have further to drop
      const limp = smooth(d * 1.9 - 0.55);
      for (let i = 0; i < 4; i++) {
        const [root, tip] = STALKS[i];
        const left = i % 2 === 0;
        const back = i >> 1;
        p[root].rx = jolt * 0.3 + (back ? 0.25 : 0.75) * limp; p[tip].rx = -jolt * 0.4 + 0.55 * limp;
        p[root].ry = 0; p[tip].ry = 0;
        p[root].rz = (left ? -1.25 : 0.05) * limp; p[tip].rz = (left ? -0.7 : 0.1) * limp;
      }
      p.finL.rz = 0.9 * drop + jolt * 0.2; p.finR.rz = -0.9 * drop + jolt * 0.2;
    }
  });
}
