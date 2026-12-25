import { footAhead, footLift, ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Surface, type Vec3 } from '../../../kit';
import { plateOf } from '../../zerg/carapace';
import { carry, plant, plantedLeg, type PlantedLeg } from '../../zerg/plantedLeg';
import { addFrame, C, CAP_COLUMNS, capPaint, columns, FRAME, overlap, poseFrame, STRIDE, swellUp, tip, turned, uprooted, type Ring } from './crawlerKit';
import { addRoots, along, breath, grown, loft, mix, muscle, polar, pool, step, tusk } from './shared';

/** A section of the launch tube: corded, waisted, with a fat puckered lip. `outline` runs up the outside and down the bore. */
interface Tube { part: string; gut: string; cords: number; bottom: number; top: number; outline: ReadonlyArray<readonly [number, number]>; lipFrom: number; boreFrom: number }
const TUBES: ReadonlyArray<Tube> = [
  {
    part: 'tubeA', gut: 'gutA', cords: 12, bottom: 0.3, top: 0.77, lipFrom: 5, boreFrom: 10,
    outline: [[0.172, 0.3], [0.164, 0.39], [0.156, 0.48], [0.152, 0.56], [0.157, 0.63], [0.185, 0.675], [0.203, 0.712], [0.202, 0.745], [0.18, 0.77], [0.152, 0.765], [0.134, 0.735], [0.126, 0.66], [0.12, 0.58]],
  },
  {
    part: 'tubeB', gut: 'gutB', cords: 10, bottom: 0.6, top: 1.0, lipFrom: 5, boreFrom: 7,
    outline: [[0.115, 0.6], [0.112, 0.7], [0.107, 0.8], [0.105, 0.89], [0.108, 0.96], [0.112, 0.995], [0.1, 1.005], [0.086, 0.985], [0.08, 0.95], [0.01, 0.92]],
  },
];
const ACID = tint(S.acid, 0xa8ea46, { glow: 0.9 });

/** Bearings of the breathing vents, between the flippers. */
const VENTS: ReadonlyArray<number> = [0, TAU / 4, TAU / 2, -TAU / 4];
const VENT_POSES = VENTS.map((a, i) => [`vent${i}`, Math.sin(a), Math.cos(a)] as const);
/** Tilt of the vents out of the upright, and where they sit on the cap. */
const VENT_TILT = 0.8;
const VENT_AT: readonly [number, number] = [0.318, 0.325];

/** Trumpet at the top, up the outside and back down the throat: radius, height, share of the scallops. */
const BELL: ReadonlyArray<readonly [number, number, number]> = [
  [0.1, 0.96, 0], [0.128, 1.02, 0], [0.19, 1.075, 0.3], [0.285, 1.11, 0.7], [0.375, 1.15, 1], [0.402, 1.182, 1], [0.38, 1.195, 1], [0.3, 1.15, 0.7], [0.205, 1.095, 0.3], [0.135, 1.03, 0], [0.09, 0.96, 0],
];
const LOBES = 8;
const LIPS = {
  /** What the sky sees: bright, in the owner's colour, with dark stripes that run down the throat. */
  lit: tint(S.chitinTeam, 0xc48678, { team: 0.92, rough: 0.34 }),
  stripe: tint(S.chitinTeam, 0x5a2c34, { team: 0.7, rough: 0.36 }),
  rim: tint(S.chitin, 0xe6d0a2, { rough: 0.4 }),
  under: tint(S.chitin, 0x2c1c1e, { rough: 0.5 }),
} satisfies Record<string, Surface>;

// ---- Four broad flippers, set crosswise ----
const HIP: readonly [number, number] = [0.24, 0.2];
const KNEE: readonly [number, number] = [0.46, 0.35];
const FOOT: readonly [number, number] = [0.62, 0.012];
/** Where the tips lie when it has settled, and where they stand when it walks. */
const SPREAD = 0.74;
const STEP_OUT = 0.62;
const STANCE = 0.74;
/** Crosswise walk, one flipper in the air at a time. */
const FLIPPERS: ReadonlyArray<readonly [string, string, number, number, number, PlantedLeg]> = ([[1, 0], [-1, 0.5], [3, 0.75], [-3, 0.25]] as const).map(([k, offset], i) => {
  const a = (k * TAU) / 8;
  return [`arm${i}`, `fin${i}`, Math.sin(a), Math.cos(a), offset, plantedLeg(polar(a, HIP[0], HIP[1]), a, [KNEE[0] - HIP[0], KNEE[1]], [FOOT[0] - HIP[0], FOOT[1]])] as const;
});

/** Seconds before the shot at which the swelling starts. */
const FILL = 0.36;

/**
 * A trumpet that listens to the sky, on a smooth round body held down by four broad flippers and the leaves between them: a flower where
 * its cousin with the spear is a star of claws. Sniffs the air with its vents, swells from the bottom up and coughs acid at the sky. */
export function sporeCrawler(): Model {
  const b = new ModelBuilder();
  addFrame(b);
  b.part('body', [0, 0, 0], 'frame').part('roots', [0, 0, 0], 'root').part('turret', [0, 0.2, 0], 'frame').part('collar', [0, 0.3, 0], 'turret')
    .part('tubeA', [0, 0.34, 0], 'collar').part('gutA', [0, 0.52, 0], 'tubeA')
    .part('tubeB', [0, 0.66, 0], 'tubeA').part('gutB', [0, 0.86, 0], 'tubeB').part('lip', [0, 1.02, 0], 'tubeB').part('throat', [0, 0.96, 0], 'tubeB');

  // ---- Body: a smooth bag under a low dome of shell with a vent between every two flippers ----
  const HIDE: ReadonlyArray<readonly [number, number]> = [[0.02, -0.1], [0.17, -0.092], [0.27, -0.055], [0.33, 0], [0.35, 0.06], [0.352, 0.115], [0.335, 0.165]];
  const DOME: ReadonlyArray<readonly [number, number]> = [[0.352, 0.18], [0.372, 0.172], [0.376, 0.196], [0.368, 0.235], [0.346, 0.285], [0.308, 0.335], [0.255, 0.378], [0.2, 0.405]];
  b.addSculpt('body', turned(CAP_COLUMNS, [
    ...HIDE.map(([r0, y], i): Ring => ({
      at: (a) => [r0 * (1 + (muscle(a, 16) - 0.5) * 0.05), y],
      paint: (a, x, h, z) => mix(mix(C.hide, C.hideDeep, step(0.7, 0.2, muscle(a, 16)) + noise3(x * 9, h * 14, z * 9) * 0.4), S.fleshDark, step(2.5, 0.5, i)),
      light: i === HIDE.length - 1 ? 0.4 : 1,
    })),
    ...DOME.map(([r0, y], i): Ring => ({
      at: (a) => [r0 + (i === 0 ? 0 : 0.02 * overlap(a)), y],
      paint: (a) => (i === 0 ? C.shellDeep : mix(capPaint(a, i < 3 ? 0.9 : 0), C.shellDeep, i % 2 && i > 3 ? 0.35 : 0)),
      light: i === 0 ? 0.4 : 1,
    })),
  ]));
  addRoots(b, 'roots', 8, 0.3, 0.5, 0.024, 7.7, 0.2);
  addLeaves(b);
  addFlippers(b);

  const ventColumns = columns(16, [0]);
  const pucker = (a: number): number => 1 + 0.05 * Math.cos(a * 8);
  const VENT: ReadonlyArray<readonly [number, number]> = [[0.098, -0.03], [0.09, 0.006], [0.078, 0.024], [0.063, 0.026], [0.052, 0.008], [0.044, -0.022]];
  const nostril = turned(ventColumns, VENT.map(([r, y], k): Ring => ({
    at: (a) => [r * pucker(a), y], paint: () => (k < 2 ? C.shellDeep : k < 4 ? mix(C.rim, C.hide, 0.55) : C.gullet), light: k > 3 ? 0.6 : 1,
  })));
  const glow = pool([0, -0.016, 0], 0.05, { deep: tint(ACID, 0x35700e, { glow: 0.3 }), hot: ACID }, 2, 10, 0, 16);
  // Lid: hinged at the upper border, a small scute that covers the hole
  const lid = plateOf({
    grid: [10, 5], thickness: 0.016, rim: C.rim, inside: true,
    at: (u, v) => {
      const w = Math.max(0, Math.min(1, v));
      return [-u * 0.08 * Math.sin(0.55 + w * 1.9) ** 0.8, 0.026 + 0.032 * (1 - u * u) * Math.sin(w * 2.6), -0.072 + v * (0.12 + 0.045 * (1 - Math.abs(u)))];
    },
    relief: (u) => Math.max(0, Math.cos(u * Math.PI * 2)) ** 3 * 0.01,
    paint: (u, v) => mix(mix(C.shellDeep, C.shell, v * 2), C.rim, Math.min(1, Math.max(0, v * 2.2 - 0.9, Math.max(0, Math.cos(u * Math.PI * 2)) ** 4 * v * 1.6, Math.abs(u) * 4 - 3))),
  });
  VENTS.forEach((a, i) => {
    const placed = { at: polar(a, VENT_AT[0], VENT_AT[1]), rot: [VENT_TILT, a, 0] as Vec3, scale: [1.1, 1, 0.84] as Vec3 };
    b.part(`vent${i}`, polar(a, VENT_AT[0] - 0.05 * Math.cos(VENT_TILT), VENT_AT[1] + 0.045), 'body');
    b.addSculpt('body', nostril, placed).addSculpt('body', glow, placed).addSculpt(`vent${i}`, lid, placed);
  });

  // ---- Collar: a cup of thick shell that holds the tube ----
  const CUP: ReadonlyArray<readonly [number, number]> = [[0.23, 0.36], [0.252, 0.4], [0.24, 0.432], [0.246, 0.445], [0.262, 0.49], [0.262, 0.51], [0.24, 0.53], [0.21, 0.515], [0.192, 0.45], [0.184, 0.36]];
  b.addSculpt('collar', turned(CAP_COLUMNS, CUP.map(([r, y], k): Ring => ({
    at: (a) => (k < 7 ? [r + 0.02 * overlap(a) * (k === 3 ? 0.4 : 1), y] : [r + (muscle(a, 14) - 0.5) * 0.014, y]),
    paint: (a) => (k === 2 || k === 3 ? C.shellDeep : k < 7 ? capPaint(a, k === 5 || k === 6 ? 0.9 : 0) : mix(C.gullet, mix(C.sinew, C.hideDeep, muscle(a, 14)), step(9.5, 7, k))),
    light: k > 7 ? 0.6 : 1,
  }))));

  // ---- Launch tube ----
  for (const t of TUBES) {
    const angles = columns(t.cords, [0, 0.3, 0.7], 0.5);
    // Cords wind a little as they climb and end under the lip
    const cord = (a: number, y: number): number => Math.cos((a + Math.sin(y * 7) * 0.05) * t.cords) * 0.5 + 0.5;
    const middle = t.bottom + (t.top - t.bottom) * 0.52;
    const swelling = { part: t.gut, weight: (_x: number, y: number) => Math.exp(-(((y - middle) / 0.13) ** 2)) };
    b.addSculpt(t.part, turned(angles, t.outline.map(([r, y], k): Ring => {
      const inside = k >= t.boreFrom;
      const lip = k >= t.lipFrom && !inside;
      return {
        at: (a) => [Math.max(0.004, r + (cord(a, y) - 0.6) * (inside ? 0.008 : lip ? 0.014 : 0.026) + noise3(Math.sin(a) * 4, y * 9, Math.cos(a) * 4) * 0.005), y],
        paint: (a, x, h, z) => {
          if (inside) return mix(C.sinew, C.gullet, (k - t.boreFrom) * 0.6);
          const m = cord(a, y) + noise3(x * 12, h * 12, z * 12) * 0.35;
          const skin = mix(C.hideDeep, C.hide, step(0.15, 0.75, m));
          return mix(k > 7 ? mix(skin, C.sinew, (k - 7) * 0.4) : skin, C.gullet, step(1.6, 0, k) * 0.8);
        },
        light: inside ? 0.6 : 1,
      };
    })), {}, { skin: swelling });
    // Veins that climb the outside
    for (let i = 0; i < 4; i++) {
      const a = i * 1.62 + t.top * 4;
      const points: Vec3[] = [];
      for (let k = 1; k <= 5; k++) points.push(polar(a + Math.sin(k * 1.7 + i) * 0.16, t.outline[k][0] + 0.008, t.outline[k][1]));
      b.addSculpt(t.part, tusk(points, [0.007, 0.012, 0.011, 0.012, 0.004], { segments: 5, steps: 8, paint: () => C.hideDeep }), {}, { skin: swelling });
    }
  }
  // ---- Trumpet: eight pointed lobes with a pale edge, striped and ribbed inside, a hook on every point ----
  const lobe = (a: number): number => {
    const f = (a / TAU) * LOBES;
    return 1 - 2 * Math.abs((f - Math.round(f)) * 2) ** 0.85;
  };
  b.addSculpt('lip', turned(columns(LOBES, [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92]), BELL.map(([r0, y, wave], k): Ring => ({
    at: (a) => [r0 * (1 + 0.12 * wave * lobe(a)), y + 0.028 * wave * lobe(a) + (k > 6 && k < 10 ? 0.014 * Math.max(0, lobe(a)) ** 4 : 0)],
    paint: (a, x, h, z) => {
      const n = noise3(x * 14, h * 14, z * 14) * 0.25;
      if (k < 4) return mix(C.hideDeep, C.hide, step(-0.8, 0.4, lobe(a) + n));
      if (k < 7) return LIPS.rim;
      return mix(mix(LIPS.stripe, LIPS.lit, step(-0.75, -0.1, lobe(a) + n)), C.gullet, step(8.4, 10, k));
    },
    light: k > 8 ? 0.6 : 1,
  }))));
  for (let i = 0; i < LOBES; i++) {
    const a = (i / LOBES) * TAU;
    b.addSculpt('lip', tusk([polar(a, 0.4, 1.19), polar(a, 0.455, 1.212), polar(a, 0.49, 1.262)], [0.026, 0.021, 0.002], { segments: 6, steps: 4, paint: () => LIPS.rim }));
    // Struts that carry the trumpet from below
    b.addSculpt('lip', tusk([polar(a, 0.108, 0.97), polar(a, 0.17, 1.045), polar(a, 0.29, 1.09), polar(a, 0.4, 1.165)], [0.016, 0.02, 0.016, 0.006], { segments: 5, steps: 7, paint: (u) => mix(C.shellDeep, C.shell, u) }));
  }
  b.addSculpt('throat', pool([0, 0.96, 0], 0.074, { deep: tint(ACID, 0x35700e, { glow: 0.35 }), hot: ACID }, 3, 12, 0.02, 16));

  return b.build({ fit: 1.7, height: 1.25, radius: 0.55, muzzles: [{ part: 'throat', at: [0, 1.12, 0] }] }, animate);
}

/** Smooth hump of width 1 around `u` = 0. */
function hump(u: number): number { return u > -1 && u < 1 ? (1 - u * u) ** 2 : 0; }

function animate(p: Record<string, PartPose>, s: AnimState): void {
  swellUp(p.root, s);
  const up = uprooted(s);
  poseFrame(p, s, up);
  const air = breath(s);
  const contact = Math.max(0.04, Math.min(s.contactAt, s.attackPeriod * 0.7));
  const since = s.sinceAttack - contact;
  // Time to the next shot; an attack that opens the fight has only its own windup
  const left = since < 0 ? -since : s.attackPeriod - since;
  const opening = since < 0 ? Math.max(s.chained, Math.min(1, s.sinceAttack / contact * 1.4)) : 1;
  const fill = left > 0 && left < FILL ? (1 - left / FILL) * s.combat * opening : 0;
  // Three swellings follow one another up the barrel and reach the lip as the shot leaves
  const low = fill > 0 ? hump((fill - 0.3) / 0.36) : 0;
  const middle = fill > 0 ? hump((fill - 0.58) / 0.34) : 0;
  const high = fill > 0 ? hump((fill - 0.84) / 0.3) : 0;
  const squat = smooth(fill * 1.5) * (1 - smooth((fill - 0.8) / 0.2));
  const cough = since >= 0 && since < 0.42 ? (1 - since / 0.42) ** 2 : 0;
  const shake = cough * Math.sin(since * 42);
  const calm = (1 - s.combat) * (1 - s.death);
  const walk = s.move * up;
  const w = s.time + s.seed * 6;
  const dying = smooth((s.death + 0.03) / 0.55) * smooth(s.death * 20);
  const buckle = smooth(s.death * 9);
  const gag = s.death > 0 && s.death < 0.45 ? Math.sin(s.death * 50) * (1 - s.death / 0.45) : 0;
  const cycle = (s.stride / STRIDE) * TAU;

  const aim = s.aim * s.combat;
  p.turret.ry = aim + (Math.sin(w * 0.4) * 0.6 + Math.sin(w * 1.1) * 0.12) * calm * (1 - walk);
  // Pressed down by the shot, the bags bulge
  p.body.sx = p.body.sz = 1 + air * 0.014 + low * 0.09 + squat * 0.03 + cough * 0.035 + dying * 0.08;
  p.body.sy = (1 - air * 0.01 + low * 0.03 - cough * 0.07) * (1 - 0.1 * buckle - 0.47 * dying);
  p.frame.y += -0.015 * squat - 0.035 * cough - 0.08 * buckle - 0.03 * dying;
  p.frame.rx -= cough * 0.05 * Math.cos(aim);
  p.frame.rz += cough * 0.05 * Math.sin(aim);

  // The sections slide into one another while it fills, shoot out with the cough and drop back
  const sunk = squat * 0.8 - (since >= 0 ? hump((since - 0.03) / 0.12) * 0.45 : 0) + cough * 0.35 + air * 0.07;
  p.collar.y = -0.02 * squat - 0.03 * buckle - 0.12 * dying;
  p.collar.sx = p.collar.sz = 1 + low * 0.17 + air * 0.01;
  p.tubeA.y = -0.1 * sunk - 0.05 * buckle - 0.03 * dying;
  p.tubeB.y = -0.14 * sunk - 0.07 * buckle - 0.02 * dying;
  p.gutA.sx = p.gutA.sz = 1 + middle * 0.62 + low * 0.14 + air * 0.02;
  p.gutB.sx = p.gutB.sz = 1 + high * 0.72 + middle * 0.12 - cough * 0.1 + air * 0.025;
  // The trumpet folds up while it draws breath, is thrown wide by the shot and wilts when it dies
  p.lip.sx = p.lip.sz = (1 - squat * 0.3 + high * 0.12 + cough * 0.22 + air * 0.025) * (1 - 0.35 * dying);
  p.lip.sy = 1 + squat * 0.7 - cough * 0.35 + dying * 0.5;

  // The mouth searches the sky in slow circles with short sniffs; in a fight it leans at the target and is flung back
  const sniff = hump(((w * 0.31) % 1) * 5 - 1) + hump(((w * 0.31) % 1) * 5 - 2.6) * 0.7;
  const lean = s.combat * 0.16 - cough * 0.26 + squat * 0.05;
  p.tubeA.rx = Math.sin(w * 0.9) * 0.06 * calm + lean * 0.8 + dying * 0.85 + gag * 0.07 + Math.sin(cycle - 0.8) * 0.05 * walk;
  p.tubeA.rz = Math.cos(w * 0.7) * 0.05 * calm + dying * 0.3 + Math.sin(cycle * 0.5 - 0.9) * 0.07 * walk + shake * 0.03;
  p.tubeB.rx = (Math.sin(w * 0.9 - 0.9) * 0.09 + sniff * 0.07) * calm + lean + dying * 1.05 + gag * 0.12 + Math.sin(cycle - 1.7) * 0.07 * walk;
  p.tubeB.rz = Math.cos(w * 0.7 - 0.9) * 0.07 * calm + dying * 0.25 + Math.sin(cycle * 0.5 - 1.7) * 0.09 * walk - shake * 0.05;
  p.tubeB.y += sniff * 0.022 * calm;
  p.throat.y = 0.13 * high + 0.05 * middle + air * 0.012 - cough * 0.03 - 0.05 * dying;

  // Vents: each takes a sniff in its turn; all gape while it draws breath, snap shut on the cough and ease open again
  for (let i = 0; i < VENT_POSES.length; i++) {
    const [name, sin, cos] = VENT_POSES[i];
    const f = w * 0.23 + i * 0.4;
    const u = (f - Math.floor(f)) * 6;
    const smell = (hump(u - 1) + hump((u - 2.3) * 1.4) * 0.75) * calm;
    const open = Math.max(0.07 + air * 0.05, smell * 0.55, smooth(fill * 1.8) * (1 - smooth((fill - 0.86) / 0.14)) * 0.95) * (1 - dying) + dying * 0.4;
    tip(p[name], sin, cos, -open * 0.95);
  }

  if (s.build < 1) {
    const g = grown(s.build, 0, 0.32);
    p.collar.sx = p.collar.sy = p.collar.sz = g;
    const rise = 1 - smooth((s.build - 0.45) / 0.5);
    p.tubeA.y -= 0.3 * rise;
    p.tubeB.y -= 0.34 * rise;
    const bloom = smooth((s.build - 0.6) / 0.4);
    p.lip.sx = p.lip.sz = 0.4 + 0.6 * bloom;
    p.lip.sy = 1.8 - 0.8 * bloom;
    // The neck stays under the skin of the cocoon until that opens
    const neck = grown(s.build, 0.42, 0.95);
    p.turret.sx = p.turret.sy = p.turret.sz = 0.3 + 0.7 * neck;
  }
  poseFlippers(p, s, up, squat * 0.5 + cough * 0.8);
}

/** Section of a flat limb with a keel along its back and a thin edge. */
function blade(j: number, count: number, wide: number, thick: number): readonly [number, number] {
  const a = (j / count) * TAU;
  const c = Math.cos(a);
  return [(c > 0 ? c ** 1.4 : c * 0.55) * thick, Math.sin(a) * wide];
}
const EDGES = 16;
/** Growth bands along a limb, each stepping up onto the next. */
const BANDS = 4;
const grownStep = (u: number): number => { const f = u * BANDS; return 1 + 0.16 * (f - Math.floor(f)); };
/** Owner's colour along the back, pale along the edge, dark below. */
function finPaint(j: number, u: number, x: number, z: number, from: number): Surface {
  const a = (j / EDGES) * TAU;
  if (Math.cos(a) < -0.1) return LIPS.under;
  const side = Math.abs(Math.sin(a));
  // Growth bands: dark where one dives under the next
  const f = u * BANDS - Math.floor(u * BANDS);
  const red = mix(LIPS.lit, LIPS.stripe, step(from + 0.25, from, u) + step(0.35, 0.05, f) * 0.85 + step(0.5, 0.85, side) * 0.55 + noise3(x * 11, 3, z * 11) * 0.3);
  return mix(red, LIPS.rim, step(0.92, 0.99, side) + step(0.92, 1, Math.cos(a)) * 0.35);
}

function addFlippers(b: ModelBuilder): void {
  const [hr, hy] = HIP;
  const [kr, ky] = KNEE;
  const arm = loft([[0, hy - 0.03, hr - 0.08], [0, hy + 0.06, hr + 0.04], [0, ky - 0.02, kr - 0.08], [0, ky, kr + 0.01]], {
    segments: EDGES, steps: 12, up: [0, 1, -0.4],
    section: (u, j) => blade(j, EDGES, along([0.09, 0.095, 0.11, 0.125, 0.115], u) * grownStep(u), 0.045 * grownStep(u) ** 2),
    paint: (u, j, x, _y, z) => finPaint(j, u, x, z, 0.1),
  });
  // Broad leaf that hangs from the knee and ends in three blunt toes
  const fin = loft([[0, ky + 0.012, kr - 0.05], [0, ky - 0.03, kr + 0.05], [0, 0.2, 0.582], [0, 0.08, 0.612], [0, FOOT[1], FOOT[0]]], {
    segments: EDGES, steps: 20, up: [0, 0.6, 1],
    section: (u, j) => blade(j, EDGES, along([0.09, 0.14, 0.172, 0.185, 0.186, 0.165, 0.11], u) * grownStep(u), along([0.05, 0.055, 0.05, 0.042, 0.03, 0.012], u) * grownStep(u) ** 2),
    paint: (u, j, x, _y, z) => mix(finPaint(j, u, x, z, -0.2), LIPS.rim, step(0.86, 0.96, u)),
  });
  const toe = (x: number): ReturnType<typeof tusk> => tusk([[x, 0.11, 0.585], [x * 1.15, 0.07, 0.645], [x * 1.25, 0.004, 0.675]], [0.036, 0.034, 0.004], { segments: 6, steps: 4, paint: () => LIPS.rim });
  const toes = [toe(0), toe(0.1), toe(-0.1)];
  FLIPPERS.forEach(([upper, lower, sin, cos]) => {
    const placed = { rot: [0, Math.atan2(sin, cos), 0] as Vec3 };
    b.part(upper, [sin * hr, hy, cos * hr], 'frame').part(lower, [sin * kr, ky, cos * kr], upper);
    b.addSculpt(upper, arm, placed);
    for (const shape of [fin, ...toes]) b.addSculpt(lower, shape, placed);
  });
}

/** Four leaves that lie flat between the flippers while it is rooted. */
function addLeaves(b: ModelBuilder): void {
  const leaf = loft([[0, 0.09, 0.26], [0, 0.075, 0.4], [0, 0.03, 0.52], [0, 0.004, 0.6]], {
    segments: EDGES, steps: 7, up: [0, 1, 0],
    section: (u, j) => blade(j, EDGES, along([0.08, 0.16, 0.18, 0.13, 0.01], u), along([0.03, 0.035, 0.028, 0.008], u)),
    paint: (u, j, x, _y, z) => mix(finPaint(j, u, x, z, 0.1), LIPS.stripe, 0.45),
  });
  VENTS.forEach((a) => b.addSculpt('roots', leaf, { rot: [0, a, 0] }));
}

/** Plants the flippers: spread flat on the ground, or walking. Call last, when the frame has its final pose. */
function poseFlippers(p: Record<string, PartPose>, s: AnimState, up: number, brace: number): void {
  carry(p.frame, FRAME);
  const down = 1 - up;
  const gait = s.move * up;
  const spin = Math.min(1, Math.abs(s.turn) * 1.5) * up * (1 - gait);
  const spun = (s.turn < 0 ? -1 : 1) * spin * 1.6;
  const calm = (1 - s.combat) * (1 - gait) * (1 - s.death);
  for (let i = 0; i < FLIPPERS.length; i++) {
    const [upper, lower, sin, cos, offset, leg] = FLIPPERS[i];
    // Settling: each flipper is raised in its turn and slapped down flat, far out
    const slap = Math.max(0, Math.min(1, (down - 0.4 - offset * 0.4) / 0.28));
    const flat = smooth(slap);
    let out = STEP_OUT + (SPREAD - STEP_OUT) * flat;
    let ty = FOOT[1] - 0.03 * flat + Math.sin(slap * Math.PI) * 0.26;
    // At rest one tip after another curls up a little and pats the ground
    const f = s.time * 0.11 + s.seed + i * 0.31;
    const u = (f - Math.floor(f)) * 9;
    if (u < 1) {
      const curl = Math.sin(u * Math.PI) ** 2 * calm * flat;
      ty += curl * 0.12;
      out -= curl * 0.05;
    }
    out += brace * 0.012 * flat;
    if (s.build < 1) {
      // Hatching: the flippers are folded up over the bud and open like petals
      const free = smooth((s.build - 0.4 - offset * 0.25) / 0.3);
      out += (0.34 - out) * (1 - free);
      ty += (0.56 - ty) * (1 - free);
      p[upper].sx = p[upper].sy = p[upper].sz = 0.35 + 0.65 * smooth((s.build - 0.1) / 0.6);
    }
    if (s.death > 0) {
      // One shudder, then they lie limp
      const limp = smooth(s.death * 1.8 - offset * 0.4);
      ty += Math.sin(Math.min(1, s.death * 3) * Math.PI) * 0.12 * (0.4 + offset) + (0.01 - ty) * limp;
      out += (0.74 - out) * limp;
    }
    const ahead = footAhead(s.stride, STRIDE, offset, STANCE);
    const swing = footLift(s.stride, STRIDE, offset, STANCE) * Math.max(gait, spin);
    const round = ahead * spun;
    const reach = out + swing * 0.04;
    const x = (sin * Math.cos(round) + cos * Math.sin(round)) * reach;
    const z = (cos * Math.cos(round) - sin * Math.sin(round)) * reach;
    plant(leg, p[upper], p[lower], x, ty + swing * 0.15, z + ahead * gait);
  }
}
