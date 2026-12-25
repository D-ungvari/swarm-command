import {
  blendAll, clamp01, ellipsoid, horn, limb, mirrorX, ball, noise3, ring, S, smooth, tint,
  type Model, type Surface, type Vec3,
} from '../../kit';
import { barb, sleeve, sleeveStations, sweep, tone } from './broodKit';
import {
  bank, castOut, eyeball, FlyerBuilder, husk, membrane, mixPoint, platePaint, rooted, scute, segment, spell, tube, vein, webPaint,
} from './flyerKit';

/** Stretched skin over lit gas, the same as on the cocoons it hatches from. */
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
const IVORY = tint(S.bone, 0xe2cda0);
const MEAT = tint(S.flesh, 0x8a4630, { rough: 0.36 });
const MEAT_DARK = tint(MEAT, 0x45201c);

const SPITTLE = tint(FILM_LIT, 0xc8c060, { rough: 0.1, glow: 0.25 });

/** Bony hoops along Z and the bladders that bulge between them, front to rear. */
const HOOPS = [0.6, 0.2, -0.2, -0.58] as const;
const BLADDERS = [0.84, 0.41, 0, -0.39, -0.8] as const;
const SWELLS = ['swell0', 'swell1', 'swell2', 'swell3', 'swell4'] as const;
/** Share of the death at which each bladder bursts. */
const BURSTS = [0.02, 0.2, 0.1, 0.3, 0.4] as const;
const CENTRE = [0, 0.12] as const;
/** Drawn smaller than modelled: at full size a few of them hide a whole base. */
const SIZE = 0.85;

const LEGS: ReadonlyArray<readonly [number, number, number, number]> = [
  // x, z, length, forward lean
  [0.25, 0.36, 0.64, 0.2], [0.34, 0.02, 0.76, 0.04], [0.25, -0.34, 0.62, -0.16],
];
const LEG_NAMES = LEGS.flatMap((_, i) => (['L', 'R'] as const).map((side) => [`leg${i}${side}`, `claw${i}${side}`]));
const FEELERS = [['feelL0', 'feelL1'], ['feelR0', 'feelR1']] as const;
const JOINTS = [0, 0.27, 0.53, 0.77, 1];

/** Place along the chain bladder, hoop, bladder, ...: the skin moves with the bladders and stays put at the hoops. */
function along(z: number): number {
  if (z >= BLADDERS[0]) return 0;
  for (let i = 0; i < 4; i++) {
    if (z >= HOOPS[i]) return i * 2 + (BLADDERS[i] - z) / (BLADDERS[i] - HOOPS[i]);
    if (z >= BLADDERS[i + 1]) return i * 2 + 1 + (HOOPS[i] - z) / (HOOPS[i] - BLADDERS[i + 1]);
  }
  return 8;
}

const ribRadius = (thick: number) => (t: number, a: number): number =>
  thick * (1 - t * 0.5) * (0.72 + 0.4 * Math.abs(Math.cos(a))) * sleeve(t, JOINTS, 0.3) * Math.min(1, 0.4 + t * 5, (1.03 - t) * 5);
const ribPaint = (t: number, a: number): Surface =>
  tone(tone(RIB_DARK, RIB, segment(t, 4) * 0.9 + 0.3 * Math.abs(Math.sin(a))), RIB_LIT, segment(t, 4) > 0.8 ? 0.7 : 0);

/** Ventral sacs under the flanks, a pair below each big bladder: distance from the middle, place along the hull, size. */
const SACS = [[0.7, 0.42, 1.08], [0.8, -0.01, 1.24], [0.7, -0.44, 1.1]] as const;
const SAC_NAMES = SACS.map((_, i) => `sac${i}`);
const SAC_TOP = -0.02;
const SAC_SKIN = tint(FILM, 0xc98a58, { rough: 0.2, glow: 0.12 });
const SAC_LIT = tint(FILM, 0xffd27a, { rough: 0.16, glow: 0.42 });

function addSacs(b: FlyerBuilder): void {
  SACS.forEach(([x, z, size], i) => {
    const part = SAC_NAMES[i];
    b.part(part, [0, SAC_TOP, z], 'body');
    const at = (dx: number, dy: number, dz: number): Vec3 => [x + dx * size, SAC_TOP + dy * size, z + dz * size];
    const pouch = blendAll(0.06, ellipsoid(...at(0, -0.17, 0), 0.23 * size, 0.23 * size, 0.2 * size), ellipsoid(...at(0.03, -0.36, 0), 0.15 * size, 0.17 * size, 0.14 * size));
    b.addSculpt(part, husk(pouch, {
      centre: [x + 0.01, SAC_TOP - 0.24 * size], cap: 4, around: 18, rows: [0.12, 0.06, 0, -0.06, -0.12].map((dz) => z + dz * size),
      paint: (px, py, pz) => {
        const low = clamp01((SAC_TOP - 0.12 * size - py) / (0.32 * size));
        const web = Math.max(0, 1 - Math.abs(noise3(px * 7, py * 7, pz * 7 + i * 3)) * 6);
        return tone(tone(SAC_SKIN, SAC_LIT, low * 1.15), VESSEL, web * 0.75);
      },
    }), {}, { mirror: true });
    // A puckered mouth, and bony fingers that hold the pouch to the hull
    b.add(part, ring(0.075 * size, 0.034 * size, 10, 5), MEAT_DARK, { at: at(0.03, -0.525, 0) }, true);
    for (const way of [1, -1]) {
      b.addSculpt(part, sweep([at(-0.14, 0.06, way * 0.16), at(0.13, 0.0, way * 0.14), at(0.215, -0.2, way * 0.08), at(0.15, -0.42, way * 0.03)], {
        steps: 9, around: 6, up: [0, 0, 1], radius: (t) => (0.036 - 0.028 * t) * size, paint: (t) => tone(tone(RIB_DARK, RIB, t * 2), IVORY, t * 2 - 1),
      }), {}, { mirror: true });
    }
  });
}

/** Living airship: gas bladders that breathe one after the other between bony hoops, roofed with shell, limbs hanging below. */
export const overlord = (): Model => airship(false);
/** The same with sacs for passengers, which swell when somebody boards or leaves. */
export const overlordTransport = (): Model => airship(true);

function airship(carrier: boolean): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0]).part('bag', [0, 0.16, 0], 'body');
  SWELLS.forEach((name, i) => b.part(name, [0, 0.14, BLADDERS[i]], 'bag'));
  b.part('neck', [0, -0.12, 0.6], 'body')
    .part('head', [0, -0.26, 0.76], 'neck')
    .part('eyes', [0, -0.246, 0.95], 'head')
    .part('jaw', [0, -0.31, 0.8], 'head')
    .part('drool', [0, -0.36, 1.06], 'jaw')
    .part('finL', [0.5, 0.02, -0.42], 'body')
    .part('finR', [-0.5, 0.02, -0.42], 'body');

  // Paired bladders along a central tube, pinched where the hoops sit
  const bag = blendAll(0.07,
    ellipsoid(0, 0.2, 0, 0.47, 0.46, 0.84),
    mirrorX(ellipsoid(0.33, 0.12, 0.41, 0.34, 0.35, 0.27)),
    mirrorX(ellipsoid(0.42, 0.1, 0.0, 0.4, 0.41, 0.27)),
    mirrorX(ellipsoid(0.35, 0.1, -0.39, 0.34, 0.36, 0.26)),
    ellipsoid(0, 0.11, -0.74, 0.35, 0.3, 0.29),
    ellipsoid(0, 0.1, 0.7, 0.34, 0.32, 0.27));
  const hoopAt = (z: number): number => Math.min(...HOOPS.map((h) => Math.abs(z - h)));
  const skin = husk(bag, {
    centre: CENTRE, cap: 5, around: 32,
    rows: [0.68, 0.6, 0.54, 0.41, 0.28, 0.2, 0.13, 0, -0.13, -0.2, -0.27, -0.39, -0.51, -0.58, -0.65],
    paint: (x, y, z, ny) => {
      const lit = clamp01(0.62 - ny * 0.6 + noise3(x * 4, y * 4, z * 4) * 0.35);
      const seam = Math.exp(-((hoopAt(z) / 0.075) ** 2)) * 0.8;
      return tone(tone(FILM, FILM_LIT, lit), FILM_DARK, seam + clamp01((y - 0.36) * 4) * 0.5);
    },
  });
  b.addChain(['swell0', 'bag', 'swell1', 'bag', 'swell2', 'bag', 'swell3', 'bag', 'swell4'], skin, (_x, _y, z) => along(z));

  // Roof of overlapping plates, each sliding under the one in front
  const roof = platePaint(CREST, CREST_RIM, tint(CREST, 0x5a2a30, { team: 0.8 }));
  const plates = [0.84, 0.6, 0.34, 0.07, -0.2, -0.46, -0.7];
  plates.forEach((z, i) => {
    const wide = [0.86, 0.78, 0.8, 0.82, 0.8, 0.76, 0.8][i];
    b.addSculpt('bag', scute(bag, {
      centre: CENTRE, z: [z, z - (i ? 0.29 : 0.24)], angle: [-wide, wide], lift: [i ? 0.014 : 0.045, i ? 0.085 : 0.09], thickness: 0.05,
      point: 0.08, keel: 0.06, notch: 0.02, taper: i ? 0.16 : 0.3, grid: [12, 4], paint: roof, under: RIB_DARK,
    }));
    const h = 0.12 + Math.sin(((i + 0.6) / 7) * Math.PI) * 0.14;
    const top = castOut(bag, [0, 0.12, z - 0.2], [0, 1, 0], 0.06)[1];
    b.addSculpt('bag', barb([[0, top - 0.01, z - 0.16], [0, top + h * 0.65, z - 0.24], [0, top + h, z - 0.42]], 0.052, HORN_ROOT, tint(S.bone, 0x9a8468), [0, 0, 1], 5, 6));
    if (i === 0) return;
    const [x, y] = castOut(bag, [0, 0.12, z - 0.22], [Math.sin(0.56), Math.cos(0.56), 0], 0.035);
    b.addSculpt('bag', barb([[x, y, z - 0.2], [x + 0.07, y + 0.09, z - 0.25], [x + 0.1, y + 0.12, z - 0.36]], 0.036, HORN_ROOT, IVORY, [0, 0, 1], 4, 5), {}, { mirror: true });
  });

  // Hoops: jointed ribs that come out from under the roof, a thorn on the shoulder of each
  const stations = sleeveStations(JOINTS, 2);
  HOOPS.forEach((z, i) => {
    const end = i === 0 || i === 3 ? 2.25 : 2.5;
    const at = (k: number, lift: number): Vec3 => {
      const a = 0.6 + k * (end - 0.6);
      return castOut(bag, [0, 0.12, z + Math.sin(k * 3.6) * (z > 0 ? 0.03 : -0.03)], [Math.sin(a), Math.cos(a), 0], lift);
    };
    b.addSculpt('bag', sweep(Array.from({ length: 9 }, (_, k) => at(k / 8, 0.014)), {
      stations, around: 7, up: [0, 0, 1], radius: ribRadius(0.056), paint: ribPaint,
    }), {}, { mirror: true });
    for (const k of [0.27, 0.53]) {
      const [x, y, zz] = at(k, 0.02);
      const [ox, oy] = at(k - 0.03, 0.13);
      b.addSculpt('bag', barb([[x, y, zz], [(x + ox) / 2 + 0.015, (y + oy) / 2, zz - 0.02], [ox, oy + 0.02, zz - 0.07]], 0.034, HORN_ROOT, IVORY, [0, 0, 1], 3, 5), {}, { mirror: true });
    }
  });
  // Bony fingers cradle the bladders at both ends
  for (const [way, yaw, low] of [[1, 0, -0.6], [1, 0.62, -0.8], [-1, 0.36, -0.5], [-1, 0.98, -0.6]] as const) {
    const path = Array.from({ length: 7 }, (_, k): Vec3 => {
      const rise = 1.15 + (k / 6) * (low - 1.15);
      const turn = yaw + k * 0.035;
      return castOut(bag, [0, 0.1, way > 0 ? 0.66 : -0.7], [Math.sin(turn) * Math.cos(rise), Math.sin(rise), way * Math.cos(turn) * Math.cos(rise)], 0.012);
    });
    b.addSculpt('bag', sweep(path, {
      stations, around: 6, up: [Math.cos(yaw), 0, -way * Math.sin(yaw)], radius: ribRadius(0.046), paint: ribPaint,
    }), {}, { mirror: yaw ? true : undefined });
  }

  // On each big bladder: one forked blood vessel and a breathing slit
  ([[1, 1.12, 0.062], [2, 1.08, 0.072], [3, 1.14, 0.06]] as const).forEach(([i, a, r], k) => {
    const part = SWELLS[i];
    const z = BLADDERS[i];
    const way = k % 2 ? 1 : -1;
    b.add(part, vein(bag, CENTRE, [[2.35, z - way * 0.03], [1.95, z + way * 0.05], [1.6, z + way * 0.02], [1.3, z + way * 0.1]], 0.017, 0.005, 9), VESSEL, {}, true);
    b.add(part, vein(bag, CENTRE, [[1.98, z + way * 0.05], [1.75, z - way * 0.03], [1.5, z - way * 0.09]], 0.012, 0.004, 6), VESSEL, {}, true);
    const placed = rooted(bag, castOut(bag, [0, 0.12, z], [Math.sin(a), Math.cos(a), 0]), 0.006);
    b.add(part, ring(1, 0.55, 10, 5), tone(FILM, FILM_DARK, 0.35), { ...placed, scale: [r * 0.26, r * 0.4, r * 1.25] }, true);
    b.add(part, ring(1, 0.9, 8, 3), FILM_DARK, { ...placed, scale: [r * 0.09, r * 0.24, r * 0.7] }, true);
  });

  // Belly keel the limbs hang from, with soft nodules
  const keel = blendAll(0.1,
    ellipsoid(0, -0.22, 0.02, 0.29, 0.14, 0.54),
    limb([0, -0.14, 0.44], [0, -0.2, 0.68], 0.17, 0.11),
    mirrorX(ball(0.24, -0.23, 0.36, 0.11)), mirrorX(ball(0.32, -0.2, 0.02, 0.115)), mirrorX(ball(0.24, -0.23, -0.34, 0.1)));
  b.addSculpt('body', husk(keel, {
    centre: [0, -0.2], cap: 3, around: 16, rows: [0.6, 0.46, 0.36, 0.24, 0.12, 0.02, -0.1, -0.22, -0.34, -0.44],
    paint: (x, y, z) => tone(tone(MEAT, tint(MEAT, 0xc08058), clamp01((-0.28 - y) * 12)), MEAT_DARK, noise3(x * 8, y * 8, z * 8) * 0.8 + (Math.abs(x) - 0.12) * 2),
  }));
  for (const [x, z, l] of [[0.07, 0.2, 0.2], [0.09, -0.12, 0.26]] as const) {
    b.addSculpt('body', sweep([[x, -0.33, z], [x + 0.02, -0.33 - l * 0.6, z - 0.03], [x, -0.33 - l, z - 0.09]], {
      steps: 7, around: 6, up: [0, 0, 1], radius: (t) => 0.026 * (1 - t * 0.75) + 0.022 * Math.exp(-(((t - 0.84) / 0.13) ** 2)),
      paint: (t) => tone(FILM_DARK, FILM_LIT, t * 2.4 - 1.2),
    }), {}, { mirror: true });
  }

  // Neck of gristle rings, head a shell wedge with sunken eyes
  b.addSculpt('neck', tube([[0, -0.12, 0.54], [0, -0.22, 0.68], [0, -0.26, 0.82]], {
    steps: 12, around: 9, radius: (t) => (0.125 - 0.035 * t) * (0.9 + 0.18 * (1 - segment(t, 4))),
    paint: (t, a) => tone(MEAT, MEAT_DARK, segment(t, 4) * 1.1 + (a < 0.9 ? 0.4 : -0.2)),
  }));
  const skull = blendAll(0.045,
    ellipsoid(0, -0.25, 0.86, 0.125, 0.095, 0.16),
    ellipsoid(0, -0.29, 1.0, 0.068, 0.05, 0.11),
    mirrorX(limb([0.07, -0.19, 0.96], [0.15, -0.17, 0.8], 0.032, 0.045)));
  b.addSculpt('head', husk(skull, {
    centre: [0, -0.265], cap: 4, around: 18, rows: [1.02, 0.98, 0.94, 0.89, 0.84, 0.78],
    paint: (x, y, z) => tone(MEAT_DARK, MEAT, (y + 0.34) * 9 + noise3(x * 18, y * 18, z * 18) * 0.4),
  }));
  for (const [front, rear, wide] of [[1.03, 0.86, 0.85], [0.92, 0.72, 1.05]] as const) {
    b.addSculpt('head', scute(skull, {
      centre: [0, -0.27], z: [front, rear], angle: [-wide, wide], lift: [0.004, 0.028], thickness: 0.016,
      point: 0.05, keel: 0.02, taper: 0.4, grid: [8, 4], paint: roof, under: RIB_DARK,
    }));
  }
  b.addSculpt('head', barb([[0.12, -0.18, 0.78], [0.25, -0.09, 0.64], [0.27, 0.0, 0.48]], 0.046, HORN_ROOT, tint(S.bone, 0x9a8468), [0, 0, 1], 6, 6), {}, { mirror: true });
  b.addSculpt('head', barb([[0.13, -0.2, 0.76], [0.27, -0.17, 0.63], [0.31, -0.14, 0.52]], 0.032, HORN_ROOT, IVORY, [0, 0, 1], 4, 5), {}, { mirror: true });
  // The balls sit on their own part: squashed flat they are shut, and the dark socket shows
  for (const [x, y, z, r, yaw] of [[0.092, -0.24, 0.962, 0.031, 0.9], [0.064, -0.262, 1.04, 0.021, 0.7], [0.128, -0.24, 0.875, 0.022, 1.25]] as const) {
    b.addSculpt('eyes', eyeball(r, 0xf07a1c, 6, 9), { at: [x, y, z], rot: [-0.1, yaw, 0] }, { mirror: true });
    b.add('head', ring(r * 1.02, r * 0.34, 9, 4).rotateX(Math.PI / 2), RIB_DARK, { at: [x, y, z], rot: [-0.1, yaw, 0] }, true);
  }
  for (let i = 0; i < 3; i++) {
    b.add('head', horn([[0.052 - i * 0.012, -0.315, 0.99 + i * 0.04], [0.055 - i * 0.012, -0.36, 1.0 + i * 0.04]], 0.011, 0.001, 3, 1), IVORY, {}, true);
  }
  b.addSculpt('jaw', barb([[0.06, -0.3, 0.82], [0.15, -0.37, 0.98], [0.09, -0.39, 1.11], [0.02, -0.36, 1.17]], 0.046, HORN_ROOT, IVORY, [0, 1, 0], 8, 6), {}, { mirror: true });
  b.add('jaw', horn([[0, -0.32, 0.84], [0, -0.37, 0.94], [0, -0.35, 1.07]], 0.052, 0.014, 6, 4), MEAT_DARK);
  b.addSculpt('drool', sweep([[0, -0.355, 1.06], [0, -0.45, 1.06], [0, -0.6, 1.06]], {
    steps: 6, around: 5, up: [0, 0, 1], radius: (t) => 0.007 + 0.016 * Math.exp(-(((t - 0.86) / 0.1) ** 2)), paint: () => SPITTLE,
  }));

  // Hanging limbs: thigh, shell sleeve, knee spur, plated shin and pincer
  LEGS.forEach(([x, z, length, lean], i) => {
    const shinStops = [0, 0.3, 0.6, 1];
    for (const side of [0, 1]) {
      const m = side ? -1 : 1;
      const [upper, lower] = LEG_NAMES[i * 2 + side];
      const hip: Vec3 = [x * m, -0.22, z];
      const knee: Vec3 = [(x + 0.19) * m, -0.24 - length * 0.42, z + lean * 0.7];
      const toe: Vec3 = [(x - 0.03) * m, -0.24 - length, z + lean * 1.5 + 0.06];
      b.part(upper, hip, 'body').part(lower, knee, upper);
      b.addSculpt(upper, sweep([hip, [(x + 0.13) * m, -0.24 - length * 0.12, z + lean * 0.3], knee], {
        steps: 5, around: 7, up: [0, 0, 1], radius: (t) => 0.086 - 0.046 * t + 0.016 * Math.sin(t * Math.PI), paint: (t) => tone(MEAT, MEAT_DARK, t * 1.3 - 0.3),
      }));
      b.addSculpt(upper, sweep([[(x + 0.06) * m, -0.17, z + lean * 0.1], [(x + 0.18) * m, -0.22 - length * 0.18, z + lean * 0.4], [knee[0] + 0.02 * m, knee[1] - 0.02, knee[2]]], {
        stations: sleeveStations([0, 0.5, 1], 2), around: 6, up: [0, 0, 1], radius: (t) => 0.058 * (1 - 0.3 * t) * sleeve(t, [0, 0.5, 1], 0.3) * Math.min(1, 0.4 + t * 4),
        paint: (t) => tone(tone(RIB_DARK, RIB, t), RIB_LIT, segment(t, 2) > 0.8 ? 0.7 : 0),
      }));
      b.addSculpt(upper, barb([[knee[0], knee[1], knee[2]], [knee[0] + 0.06 * m, knee[1] + 0.05, knee[2] - 0.03], [knee[0] + 0.08 * m, knee[1] + 0.13, knee[2] - 0.07]], 0.038, HORN_ROOT, IVORY, [0, 0, 1], 3, 5));
      b.addSculpt(lower, sweep([[knee[0], knee[1] + 0.02, knee[2]], [(x + 0.14) * m, -0.24 - length * 0.74, z + lean * 1.2], toe], {
        stations: [...sleeveStations(shinStops.slice(0, 3), 2), 0.72, 0.86, 1], around: 6, up: [0, 0, 1],
        radius: (t) => (t < 0.603 ? 0.047 * (1 - t * 0.5) * sleeve(t, shinStops, 0.3) : 0.031 * ((1 - t) / 0.4) ** 0.8 + 0.001),
        paint: (t) => (t < 0.603 ? tone(tone(RIB_DARK, RIB, t * 2), RIB_LIT, (t > 0.24 && t < 0.301) || t > 0.55 ? 0.7 : 0) : tone(RIB_DARK, tint(RIB, 0x120b0c), t)),
      }));
      b.addSculpt(lower, barb([[(x + 0.14) * m, -0.24 - length * 0.66, z + lean * 1.1], [(x + 0.05) * m, -0.24 - length * 0.74, z + lean * 1.15 + 0.1], [(x - 0.02) * m, -0.24 - length * 0.88, z + lean * 1.3 + 0.12]], 0.03, HORN_ROOT, IVORY, [1, 0, 0], 4, 5));
    }
  });

  if (carrier) addSacs(b);

  // Trailing feelers and steering fins at the stern
  FEELERS.forEach((names, side) => {
    const m = side ? -1 : 1;
    b.tentacle({
      names, parent: 'body', joints: [0, 1],
      points: [[0.13 * m, -0.12, -0.64], [0.2 * m, -0.24, -0.9], [0.27 * m, -0.42, -1.06], [0.24 * m, -0.64, -1.04]],
      tube: { steps: 14, around: 6, radius: (t) => (0.07 * (1 - t) + 0.008) * (1 + 0.24 * (1 - segment(t, 7))), paint: (t) => tone(tone(MEAT, MEAT_DARK, 1 - segment(t, 7) * 1.4), MEAT_DARK, t * 1.4 - 0.6) },
    });
  });
  const fin = (s: number, v: number): Vec3 => {
    const p = mixPoint(mixPoint([0.46, 0.08, -0.3], [0.32, 0.06, -0.78], v), mixPoint([1.02, 0.18, -0.6], [0.62, 0.06, -1.18], v), s * (1 - 0.2 * Math.abs(Math.sin(v * Math.PI * 3))));
    return [p[0], p[1] + Math.sin(s * 2.6) * 0.06 - 0.03 * s * Math.abs(Math.sin(v * Math.PI * 3)), p[2]];
  };
  const web = membrane(fin, 4, 12, webPaint(6, 0.8), 0.014);
  b.addSculpt('finL', web).addSculpt('finR', web, { scale: [-1, 1, 1] });
  for (const v of [0, 1 / 3, 2 / 3, 1]) {
    const ray = horn([fin(0, v), fin(0.5, v), fin(1.08, v)], v ? 0.028 : 0.046, 0.002, 5, 5);
    b.add('finL', ray, v ? MEAT_DARK : CREST).add('finR', ray, v ? MEAT_DARK : CREST, { scale: [-1, 1, 1] });
  }

  return b.build({ height: 0.95 * SIZE, radius: 0.95 * SIZE, hover: 2.4 }, (p, s) => {
    const t = s.time + s.seed * 40;
    const still = (1 - s.move) * (s.death > 0 ? 0 : 1);
    // Breath runs from nose to stern; under way the same wave pushes it along. Stride keeps it from jumping when speed changes
    const wave = t * 1.3 + s.stride * 2.2;
    const lead = Math.max(-1, Math.min(1, s.turn * 0.4));

    // Habits, one after the other: peer down, scratch the belly, yawn
    const cycle = t / 13;
    const f = cycle - Math.floor(cycle);
    const peer = spell(f, 0.06, 0.34, 0.06) * still;
    const scratch = spell(f, 0.45, 0.62, 0.035) * still;
    const yawn = spell(f, 0.76, 0.9, 0.04) * still;
    const scratcher = 2 + (Math.floor(cycle) & 1);

    const full = Math.sin(wave - 1.6);
    p.body.sx = p.body.sy = p.body.sz = SIZE;
    p.body.y = Math.sin(t * 0.8) * 0.05 + full * (0.035 + 0.03 * s.move);
    p.body.z = Math.sin(wave) * 0.035 * s.move;
    p.body.rx = (0.07 + Math.sin(wave - 0.4) * 0.05) * s.move + Math.sin(t * 0.55) * 0.03 + peer * 0.07 - yawn * 0.05;
    p.body.rz = bank(s.turn, 0.1) + Math.sin(t * 0.47) * 0.035 + scratch * (scratcher & 1 ? 0.06 : -0.06) * (1 + Math.sin(t * 15) * 0.12);
    // The head turns first, the hull swings after it
    p.body.ry = -lead * 0.34;
    p.bag.sx = 1 + full * 0.012; p.bag.sy = 1 + Math.sin(wave - 0.9) * 0.016;
    for (let i = 0; i < 5; i++) {
      const puff = Math.sin(wave - i * 0.85) * (0.06 + 0.05 * s.move) + yawn * 0.03;
      const q = p[SWELLS[i]];
      q.sx = 1 + puff; q.sy = 1 + puff * 0.7; q.sz = 1;
    }

    if (carrier) for (let i = 0; i < SACS.length; i++) {
      // They hang from the hull and swing after it; at work they swallow, one after the other
      const q = p[SAC_NAMES[i]];
      const gulp = s.work * Math.sin(t * 9 - i * 1.3);
      q.sx = 1 + Math.sin(wave - 2.2 - i * 0.85) * 0.03 + gulp * 0.05;
      q.sz = 1 + Math.sin(wave - 2.2 - i * 0.85) * 0.03 + gulp * 0.08;
      q.sy = 1 - Math.sin(wave - 2.2 - i * 0.85) * 0.025 + s.work * 0.14 - gulp * 0.08;
      q.rx = 0.16 * s.move + Math.sin(wave - 2 - i * 0.6) * 0.05 - p.body.rx * 0.5;
      q.rz = -p.body.rz * 0.5;
    }

    const glance = Math.sin(t * 0.43) * 0.3 * (1 - s.move * 0.7);
    p.neck.ry = lead * 0.35 + glance * 0.4;
    p.neck.rx = Math.sin(t * 0.6) * 0.07 - 0.05 * s.move + peer * 0.28 - yawn * 0.12;
    p.head.ry = lead * 0.35 + glance + peer * Math.sin(t * 1.1) * 0.25;
    p.head.rx = Math.sin(t * 0.7 + 1) * 0.07 + peer * 0.3 - yawn * 0.2;
    p.head.rz = scratch * (scratcher & 1 ? 0.22 : -0.22);
    p.jaw.rx = 0.05 + Math.max(0, Math.sin(t * 0.9)) * 0.12 + yawn * 0.5;
    const wink = t * 0.29 - Math.floor(t * 0.29);
    p.eyes.sy = 1 - 0.94 * Math.max(spell(wink, 0.1, 0.17, 0.025), spell(wink, 0.2, 0.26, 0.025), yawn * 0.8);
    // Spittle gathers, stretches and drops
    const spit = t / 6.5 - Math.floor(t / 6.5);
    const fall = Math.max(0, spit - 0.6) * 6.5;
    p.drool.sy = fall > 0 ? 0.5 : 0.04 + 0.96 * smooth(spit * 1.7);
    p.drool.y = -fall * fall * 2.4;
    p.drool.sx = p.drool.sz = fall > 0.95 ? 0.001 : 1 - 0.3 * smooth(spit * 1.7);

    for (let i = 0; i < 6; i++) {
      const m = i % 2 ? -1 : 1;
      const upper = p[LEG_NAMES[i][0]];
      const lower = p[LEG_NAMES[i][1]];
      // Hangs from the hull, so it answers late, the claws later still
      const phase = wave - 1.4 - (i >> 1) * 0.7 + (i % 2) * 0.5;
      upper.rx = Math.sin(phase) * (0.1 + 0.12 * s.move) + (0.32 + (i >> 1) * 0.06) * s.move - p.body.rx * 0.5;
      upper.rz = m * Math.sin(phase * 0.8) * 0.06 - p.body.rz * 0.7;
      upper.ry = -lead * 0.18;
      lower.rx = Math.sin(phase - 1.1) * 0.16 + 0.3 * s.move;
      lower.rz = -m * (0.08 + Math.max(0, Math.sin(phase * 0.6)) * 0.16);
      if (i === scratcher) {
        const rasp = Math.sin(t * 15);
        upper.rz += m * scratch * 0.75;
        lower.rz -= m * scratch * (1.0 + rasp * 0.2);
        lower.rx += scratch * (0.1 + rasp * 0.18);
      }
    }
    for (let k = 0; k < 2; k++) {
      const [root, tip] = FEELERS[k];
      p[root].rx = Math.sin(wave - 2.6 + k) * 0.16 + 0.35 * s.move;
      p[root].ry = Math.cos(t + k * 2) * 0.12 - lead * 0.3;
      p[tip].rx = Math.sin(wave - 3.7 + k) * 0.28 + 0.3 * s.move;
      p[tip].ry = Math.cos(t - 1 + k * 2) * 0.18 - lead * 0.45;
    }
    // Under way they row: a hard stroke down, then slowly up again, turned out of the wind
    const paddle = Math.sin(wave * 1.1 + Math.sin(wave * 1.1) * 0.6) * (0.16 + 0.34 * s.move);
    p.finL.rz = paddle; p.finR.rz = -paddle;
    const feather = Math.cos(wave * 1.1) * (0.12 + 0.16 * s.move);
    p.finL.rx = feather - lead * 0.2; p.finR.rx = feather + lead * 0.2;

    if (s.death > 0) {
      const d = s.death;
      let jolt = 0;
      let lost = 0;
      for (let i = 0; i < 5; i++) {
        // Each bladder strains, then goes, and the hull kicks away from it
        const since = d - BURSTS[i];
        const gone = smooth(since / 0.06);
        lost += gone * 0.2;
        const q = p[SWELLS[i]];
        const size = 1 + 0.16 * smooth(1 + since / 0.12) * (1 - gone) - gone * 0.5;
        q.sx = size; q.sy = size * (1 - gone * 0.12);
        if (since > 0) jolt += Math.exp(-since * 14) * (i & 1 ? 1 : -1);
      }
      // Nothing holds it up any more: it drops like a sack, rolls over and lies there half empty
      const drop = clamp01((d - 0.03) / 0.69);
      const flat = smooth((d - 0.7) / 0.12);
      const way = s.seed < 0.5 ? 1 : -1;
      p.body.y = -2.28 * drop * drop * (0.7 + 0.3 * drop) - 0.12 * flat;
      p.body.rx = 0.4 * smooth(d * 3) * (1 - 0.8 * flat);
      p.body.rz = jolt * 0.22 + way * (0.5 * drop + 0.55 * flat);
      p.body.ry = 0.5 * d;
      p.bag.sy = 1 - lost * 0.22 - 0.3 * flat; p.bag.sx = 1 + 0.08 * flat;
      p.jaw.rx = 0.55 * smooth(d * 5);
      p.head.rx = -0.35 * smooth(d * 4) + 0.7 * drop;
      p.drool.sx = p.drool.sz = 0.001;
      for (let i = 0; i < 6; i++) {
        const m = i % 2 ? -1 : 1;
        p[LEG_NAMES[i][0]].rz += m * (0.7 * drop - jolt * 0.12);
        p[LEG_NAMES[i][1]].rz -= m * 0.9 * drop;
      }
      if (carrier) for (let i = 0; i < SACS.length; i++) {
        const burst = smooth((d - 0.2 - i * 0.12) / 0.08);
        const q = p[SAC_NAMES[i]];
        q.sy = 1 + 0.15 * smooth(d * 5) - burst * 0.6; q.sx = q.sz = 1 - burst * 0.18;
      }
      p.finL.rz = 0.9 * drop + jolt * 0.2; p.finR.rz = -0.9 * drop + jolt * 0.2;
    }
  });
}
