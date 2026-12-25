import {
  blendAll, blow, carve, clamp01, coil, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, tint,
  type Model, type PartPose, type Surface, type Vec3,
} from '../../kit';
import { BONE, burrow, mix, mound, tube } from './anatomy';
import { blob, holdBody, lamella, limbOf, plant, plateOver, step, stepTo, thorn, type Limb } from './acidKit';

const FLESH = tint(S.flesh, 0x5a3430, { team: 0.25 });
const BELLY = tint(S.fleshPale, 0x7c5e46);
const SHELL = tint(S.chitin, 0x46342b);
const SHELL_DARK = tint(S.chitin, 0x2b2119);
const RIM = tint(S.chitin, 0x7a6048, { rough: 0.46 });
/** Torn shell in the light shade of the owner's colour, like the backs of the other small runners. */
const TEAM = tint(S.chitinTeam, 0xd08c78, { team: 0.93, rough: 0.46 });
const TUSK = tint(BONE, 0xd9ccab);
const TUSK_ROOT = tint(BONE, 0x7a6243);
const GUM = tint(S.fleshDark, 0x3a1418, { rough: 0.25 });

/** Skin of the sacs: a murky olive that only the thin places let light through, so that the hot core has something to outshine. */
const SKIN: Surface = { color: 0x4f7414, metal: 0, rough: 0.2, glow: 0.34, detail: Detail.Membrane };
const SKIN_DEEP = tint(SKIN, 0x2a3a10, { glow: 0.12 });
const SKIN_THIN = tint(SKIN, 0x86a622, { glow: 0.62 });
/** What breaks through when it is about to blow. */
const CORE = tint(SKIN, 0xff9c1c, { glow: 3.6 });
const VEIN = tint(S.flesh, 0x2c2c12, { rough: 0.34 });

const PIVOT: Vec3 = [0, 0.2, 0];
const KNEE = [0.135, 0.075] as const;
const FOOT = [0.215, -0.15] as const;
/** Part names, place in the gait, limb. Diagonal pairs, the hind foot a little late. */
const LEGS: ReadonlyArray<readonly [string, string, number, Limb]> = [
  ['legFL', 'footFL', 0.0, limbOf(1, PIVOT, [0.095, 0.15, 0.12], KNEE, FOOT, [0.27, 0, 0.215])],
  ['legFR', 'footFR', 0.5, limbOf(-1, PIVOT, [-0.095, 0.15, 0.12], KNEE, FOOT, [-0.27, 0, 0.215])],
  ['legBL', 'footBL', 0.57, limbOf(1, PIVOT, [0.115, 0.15, -0.11], KNEE, FOOT, [0.295, 0, -0.215])],
  ['legBR', 'footBR', 0.07, limbOf(-1, PIVOT, [-0.115, 0.15, -0.11], KNEE, FOOT, [-0.295, 0, -0.215])],
];
/** Ground covered by one full cycle of the legs, and the share of it a foot stays down. */
const STRIDE = 0.95;
const STANCE = 0.39;

/** The big sac behind and the small one over the shoulders. */
const REAR = { at: [0, 0.27, -0.13] as Vec3, radii: [0.205, 0.182, 0.222] as Vec3 };
const FORE = { at: [0, 0.232, 0.085] as Vec3, radii: [0.142, 0.118, 0.105] as Vec3 };

/** Lumps and sags of a sac by direction from its centre. */
const lumps = (x: number, y: number, z: number): number => noise3(x * 1.7 + 9, y * 1.7, z * 1.7 + 4) * 0.016 + noise3(x * 3.6, y * 3.6 + 2, z * 3.6) * 0.006 - Math.max(0, y) * 0.004;

/** Point on the big sac: `turn` around from the top, `back` from its middle to the rear, raised by `lift`. */
function onRear(turn: number, back: number, lift: number): Vec3 {
  const x = Math.sin(turn) * Math.cos(back);
  const y = Math.cos(turn) * Math.cos(back);
  const z = -Math.sin(back);
  const h = lumps(x, y, z) + lift;
  return [REAR.at[0] + x * (REAR.radii[0] + h), REAR.at[1] + y * (REAR.radii[1] + h), REAR.at[2] + z * (REAR.radii[2] + h)];
}

const setScale = (p: PartPose, x: number, y: number, z: number): void => { p.sx = x; p.sy = y; p.sz = z; };

/** A number of its own in 0..1 for each trait `k`, so that a pack does not look stamped. */
const trait = (seed: number, k: number): number => { const v = seed * (11.9 + k * 6.7) + k * 0.43; return v - Math.floor(v); };

/** Living bomb: two swollen sacs of acid, held together by torn shell, dragged along by a small furious head. */
export function baneling(): Model {
  const b = new ModelBuilder();
  b.part('body', PIVOT)
    .part('head', [0, 0.15, 0.17], 'body')
    .part('jaw', [0, 0.105, 0.2], 'head')
    .part('hood', [0, 0.2, 0.2], 'body')
    .part('foreSac', [0, 0.2, 0.09], 'body')
    .part('bandL', [0.1, 0.17, 0.03], 'body')
    .part('bandR', [-0.1, 0.17, 0.03], 'body')
    .part('sac', [0, 0.2, 0], 'body')
    .part('core', REAR.at, 'sac')
    .part('gripL', [0.15, 0.2, -0.05], 'sac')
    .part('gripR', [-0.15, 0.2, -0.05], 'sac')
    .part('bubbleA', onRear(0.35, 0.5, -0.02), 'sac')
    .part('bubbleB', onRear(-0.55, 0.05, -0.02), 'sac');
  mound(b, 0.3, 0.06);
  legs(b);

  const trunk = blendAll(0.06,
    ellipsoid(0, 0.165, 0.1, 0.1, 0.075, 0.13), ellipsoid(0, 0.17, -0.07, 0.125, 0.085, 0.15),
    mirrorX(ellipsoid(0.1, 0.145, 0.12, 0.05, 0.045, 0.055)), mirrorX(ellipsoid(0.12, 0.145, -0.11, 0.055, 0.05, 0.06)));
  b.addSculpt('body', sculpt(displace(trunk, (x, y, z) => Math.max(0, Math.sin(z * 95)) * 0.008 * clamp01((0.16 - y) * 20) + noise3(x * 24, y * 24, z * 24) * 0.004), {
    min: [-0.21, 0.05, -0.26], max: [0.21, 0.3, 0.27], cell: 0.036, paint: (x, y, z) => mix(BELLY, FLESH, (y - 0.1 + noise3(x * 15, y * 15, z * 15) * 0.02) * 16),
  }));
  sacs(b);
  plates(b);
  head(b);

  return b.build({ height: 0.5, radius: 0.36, strikeReach: 0.48 }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const going = smooth(s.move * 4);
    const beat = (s.stride / STRIDE + s.seed) * Math.PI * 2;
    const wait = (1 - s.move) * (1 - s.combat) * awake;
    const t = s.time + s.seed * 17;
    // About to go off: everything it has presses outward. Wounds do it as well as an enemy in reach
    const squat = coil(s);
    const heave = blow(s, 0.3);
    const strain = Math.max(s.combat * 0.36, (1 - s.health) * 0.5 * awake);
    const press = strain + (1 - strain) * Math.min(1, squat * 0.12 + heave);
    const shiver = Math.sin(s.time * 47) * press * press;
    // How this one likes to stand, and how full it is
    const stood = wait * (s.death > 0 ? 0 : 1);
    const slant = trait(s.seed, 0) - 0.5;
    const low = trait(s.seed, 1) - 0.5;
    const full = (trait(s.seed, 2) - 0.5) * 0.1 * awake;
    // A hiccup now and then
    const gulp = Math.max(0, Math.sin(t * 1.05)) ** 24 * wait;
    const breathe = Math.sin(t * 2.1) * awake;

    // Waddle: the hips fall onto each new pair of feet
    const sway = Math.sin(beat);
    const drop = Math.cos(beat * 2);
    p.body.y = (-0.008 + drop * 0.018) * going + low * 0.03 * stood + breathe * 0.004 + gulp * 0.012 - squat * 0.032 + heave * 0.02;
    // Throws itself at the enemy, belly first
    p.body.z = -squat * 0.045 + heave * 0.06;
    p.body.x = sway * 0.022 * going + Math.sin(t * 0.7) * 0.008 * wait;
    p.body.rz = -sway * 0.12 * going + Math.sin(t * 0.7) * 0.03 * wait;
    p.body.ry = Math.cos(beat) * 0.1 * going + slant * 0.5 * stood;
    p.body.rx = 0.07 * going + Math.sin(beat * 2 + 0.4) * 0.05 * going - s.combat * 0.03 + squat * 0.1 - heave * 0.17;

    // The load comes after: a third of a step late, further back later still
    const late = Math.sin(beat - 1.1);
    const later = Math.cos(beat * 2 - 1.9);
    const swill = Math.sin(t * 1.4) * 0.6 + Math.sin(t * 2.3 + 1) * 0.4;
    p.sac.rz = late * 0.17 * going + swill * 0.035 * awake * (1 - going);
    p.sac.ry = Math.cos(beat - 1.3) * -0.15 * going + Math.max(-0.35, Math.min(0.35, s.turn * 0.09)) + swill * 0.03 * wait - slant * 0.35 * stood;
    p.sac.rx = later * 0.085 * going - 0.03 * going + gulp * 0.06;
    p.sac.z = -0.012 * going;
    const slap = later * 0.075 * going + swill * 0.018 * awake;
    const swell = 1 + full + press * 0.27 + gulp * 0.05 + shiver * 0.012;
    setScale(p.sac, swell - slap * 0.5, swell + slap, swell - slap * 0.4);
    const fore = 1 + full + press * 0.3 - gulp * 0.07 + breathe * 0.02;
    const jolt = Math.cos(beat * 2 - 0.9) * 0.06 * going;
    setScale(p.foreSac, fore - jolt * 0.5, fore + jolt, fore - jolt * 0.5);
    // The hot inside stays hidden until it strains through the skin
    const heat = 0.86 + Math.sqrt(press) * 0.17 + shiver * 0.012;
    setScale(p.core, heat, heat, heat);
    // Bubbles push up through the skin and sink back
    for (let i = 0; i < 2; i++) {
      const q = t * (0.55 + i * 0.17 + press * 1.5) + i * 0.43;
      const u = q - Math.floor(q);
      const size = 0.35 + 0.75 * (u < 0.8 ? smooth(u / 0.8) : 1 - smooth((u - 0.8) / 0.2));
      setScale(i ? p.bubbleB : p.bubbleA, size, size, size);
    }

    // Torn plates ride on the load and part when it swells
    p.hood.rx = -press * 0.28 + Math.cos(beat * 2 - 0.6) * 0.03 * going - breathe * 0.012;
    p.bandL.rz = -press * 0.36 - late * 0.03 * going - gulp * 0.05; p.bandR.rz = press * 0.36 - late * 0.03 * going + gulp * 0.05;
    const flap = Math.cos(beat * 2 - 2.6) * 0.05 * going;
    p.gripL.ry = press * 0.32 + flap; p.gripR.ry = -press * 0.32 - flap;
    p.gripL.rz = -press * 0.12; p.gripR.rz = press * 0.12;

    // The head strains ahead of all this, and looks where it goes
    const snap = Math.max(0, Math.sin(t * 7)) * Math.max(0, Math.sin(t * 0.9)) ** 3;
    p.head.rx = -p.body.rx * 0.8 + 0.05 * going - press * 0.28 - gulp * 0.25;
    p.head.rz = -p.body.rz * 0.7;
    p.head.ry = -p.body.ry * 0.9 + Math.sin(t * 1.3) ** 3 * 0.35 * wait + low * 0.5 * stood - Math.max(-0.4, Math.min(0.4, s.turn * 0.08));
    p.head.z = (0.012 + Math.cos(beat * 2 + 0.5) * 0.012) * going + press * 0.015 - squat * 0.03 + heave * 0.035;
    p.jaw.rx = 0.05 + snap * 0.22 * awake + gulp * 0.5 + press * 0.55;

    holdBody(p.body, PIVOT);
    for (const [upper, lower, offset, limb] of LEGS) {
      stepTo(limb, s, STRIDE, offset, STANCE, going, 0.085);
      step.z += (trait(s.seed, 3 + offset * 9) - 0.5) * 0.08 * stood;
      // Braced wide before the burst
      const wide = 1 + press * 0.04;
      plant(p[upper], p[lower], limb, step.x * wide, step.y, step.z * wide);
    }
    if (s.alt > 0) {
      // Legs fold in, the sacs flatten under the soil
      const down = burrow(p, p.body, s.alt, s.time, 0.37);
      p.sac.sy *= 1 - 0.18 * down;
      for (const [upper, lower, , limb] of LEGS) { p[upper].rz -= limb.side * 0.9 * down; p[lower].rz -= limb.side * 0.9 * down; }
    }
    if (s.death > 0) {
      // Swells, bursts, and the empty skin sinks between the plates
      const burst = smooth(s.death * 9);
      const spent = smooth((s.death - 0.12) * 2.4);
      const size = (1 + burst * 0.35) * (1 - spent) + 0.8 * spent;
      setScale(p.sac, size * 1.05, size * (1 - spent * 0.62), size);
      setScale(p.foreSac, size, size * (1 - spent * 0.5), size);
      const hot = (0.9 + burst * 0.3) * (1 - spent) + 0.05;
      setScale(p.core, hot, hot, hot);
      setScale(p.bubbleA, 1 - spent, 1 - spent, 1 - spent); setScale(p.bubbleB, 1 - spent, 1 - spent, 1 - spent);
      p.hood.rx = -burst * 0.5 + spent * 0.35;
      p.bandL.rz = -burst * 0.5 + spent * 0.75; p.bandR.rz = burst * 0.5 - spent * 0.1;
      p.gripL.ry = burst * 0.6; p.gripR.ry = -burst * 0.6;
      p.gripL.rz = -0.45 * spent; p.gripR.rz = 0.3 * spent;
      p.body.y = -0.07 * spent; p.body.rz = 0.14 * spent;
      p.head.rx = -0.5 * burst + 0.95 * spent; p.jaw.rx = 0.7 * burst;
      for (const [upper, lower, , limb] of LEGS) { p[upper].rz += limb.side * 0.35 * spent; p[lower].rz += limb.side * 0.45 * spent; }
    }
  });
}

function sacs(b: ModelBuilder): void {
  // Deep where it is squeezed and where it hangs, thin and bright where it bulges
  const skin = (x: number, y: number, z: number, squeezed: number): Surface => {
    const thin = 0.5 + y * 0.35 + lumps(x, y, z) * 22 - squeezed;
    return thin < 0.5 ? mix(SKIN_DEEP, SKIN, thin * 2) : mix(SKIN, SKIN_THIN, thin * 2 - 1);
  };
  b.addSculpt('sac', blob({ at: REAR.at, radii: REAR.radii, grid: [28, 18], axis: 'z', relief: lumps, paint: (x, y, z) => skin(x, y, z, smooth(z * 2.2 - 1.0) + clamp01(-y - 0.35) * 0.8) }));
  b.addSculpt('foreSac', blob({ at: FORE.at, radii: FORE.radii, grid: [16, 9], relief: (x, y, z) => lumps(x + 3, y, z) * 0.7, paint: (x, y, z) => skin(x + 3, y, z, clamp01(Math.abs(z) * 1.6 - 0.7) + clamp01(-y)) }));

  // Vessels climb out from under the band and fork across the skin
  for (let i = 0; i < 6; i++) {
    const turn = (i - 2.5) * 0.66 + noise3(i * 3.3, 1, 1) * 0.22;
    const reach = 1.05 + noise3(i * 2.7, 5, 1) * 0.4;
    const wind = noise3(i * 5.1, 3, 8) * 0.5;
    const run: Vec3[] = [];
    for (let k = 0; k <= 5; k++) run.push(onRear(turn + Math.sin(k * 1.4) * wind * 0.4, -0.45 + (k / 5) * reach * 1.35, 0.001));
    b.addSculpt('sac', tube(run, [0.017, 0.012, 0.008, 0.003], VEIN, { segments: 4, steps: 8 }));
    for (const [k, way] of [[2, 1], [3, -1]] as const) {
      const from = -0.45 + (k / 5) * reach * 1.35;
      const bend = turn + Math.sin(k * 1.4) * wind * 0.4;
      b.addSculpt('sac', tube([run[k], onRear(bend + way * 0.17, from + 0.14, 0.001), onRear(bend + way * 0.24, from + 0.36, 0)], [0.008, 0.006, 0.0015], VEIN, { segments: 3, steps: 3 }));
    }
  }
  // Two large bubbles that rise and sink, and small ones that sit in the skin
  const cap = (part: string, turn: number, back: number, size: number, sunk: number, hot = SKIN_THIN): void => {
    const out: Vec3 = [Math.sin(turn) * Math.cos(back), Math.cos(turn) * Math.cos(back), -Math.sin(back)];
    // Takes the colour of the skin around it, so that it seems to swell out of it
    b.addSculpt(part, blob({ at: onRear(turn, back, -size * sunk), radii: [size, size, size], grid: [10, 7], paint: (x, y, z) => mix(SKIN, hot, (x * out[0] + y * out[1] + z * out[2] - sunk - 0.1) * (hot === CORE ? 5 : 2.6)) }));
  };
  cap('bubbleA', 0.35, 0.5, 0.07, 0.62);
  cap('bubbleB', -0.55, 0.05, 0.06, 0.62);
  // Boils that wait under the skin until it is about to blow
  for (const [turn, back, size] of [[-0.32, 0.5, 0.085], [0.7, 0.95, 0.075], [-0.85, 0.72, 0.075], [1.45, 0.5, 0.07], [0.62, 0.12, 0.06], [2.7, 0.9, 0.075]] as const) cap('core', turn, back, size, 0.72, CORE);
  for (const [turn, back, size] of [[-0.35, 0.82, 0.034], [1.5, 0.95, 0.04], [-1.2, 1.05, 0.03], [-2.2, 0.8, 0.04]] as const) cap('sac', turn, back, size, 0.62);
}

/** Growth lines that step down toward the rear edge of a plate. */

function plates(b: ModelBuilder): void {
  const paint = (seed: number, crown: number) => (u: number, v: number): Surface => {
    const grain = noise3(u * 5 + seed, v * 4, seed * 3) * 0.35;
    const base = mix(TEAM, SHELL, (Math.abs(u - crown) - 0.34) * 2.2 + grain + lamella(v, 3) * 0.5);
    return mix(mix(base, SHELL_DARK, 0.75 - v * 3.2), RIM, (v - 0.8) * 4 + (Math.abs(u) - 0.86) * 5);
  };
  /** How far the torn edge falls short, 0..1. */
  const torn = (u: number, seed: number): number => 0.5 + 0.5 * Math.sin(u * 9 + seed * 5) * Math.sin(u * 4.3 + seed) + Math.abs(noise3(u * 8, seed * 7, 1)) * 0.35;

  // Hood over the neck and half of the fore sac, with a raised fold on either side of the crown
  const folds = (u: number, d: number): number => 0.013 * Math.exp(-(((Math.abs(u) - 0.3 - 0.08 * d) * 9) ** 2)) * Math.sin(clamp01(d * 1.1) * Math.PI);
  const hood = (u: number, v: number): Vec3 => {
    const a = u * 1.75;
    const d = v * (1 - 0.3 * torn(u, 1.3));
    const grow = Math.sin(Math.min(1, d) * Math.PI * 0.5);
    const w = 0.066 + 0.094 * grow + lamella(d, 3) * 0.012 + folds(u, d);
    const h = 0.07 + 0.108 * grow + lamella(d, 3) * 0.012 + folds(u, d);
    const crown = Math.exp(-((a * 2.2) ** 2));
    return [w * Math.sin(a), 0.155 + h * Math.cos(a) + crown * (0.014 + 0.02 * d), 0.285 - 0.215 * d - 0.03 * Math.cos(a) * d];
  };
  b.addSculpt('hood', plateOver(hood, { grid: [22, 12], thickness: 0.017, rim: RIM, under: SHELL_DARK, openFront: true, paint: paint(1, 0) }));
  // Band across the waist, torn through at the crown: each half swings on its own
  for (const side of [1, -1]) {
    const seed = side > 0 ? 2.1 : 3.7;
    const band = (u: number, v: number): Vec3 => {
      const k = side > 0 ? (u + 1) / 2 : (1 - u) / 2;
      // Both halves end in splinters beside the tear
      const a = 0.05 + (side > 0 ? 0.04 : 0.16) + Math.abs(Math.sin(v * 7 + seed)) * 0.09 + k * 2.05;
      const d = v * (1 - 0.24 * torn(k * 2, seed));
      const w = 0.153 + 0.064 * Math.sin(d * Math.PI * 0.5) + lamella(d, 2) * 0.012;
      const h = 0.112 + 0.098 * Math.sin(d * Math.PI * 0.5) + lamella(d, 2) * 0.012;
      return [w * Math.sin(a) * side, 0.25 + h * Math.cos(a), 0.082 - 0.158 * d - 0.03 * Math.cos(a)];
    };
    b.addSculpt(side > 0 ? 'bandL' : 'bandR', plateOver(band, { grid: [12, 7], thickness: 0.019, rim: RIM, under: SHELL_DARK, paint: (u, v) => paint(seed, -0.5 * side)(u, v) }));
    for (const [k, l] of [[-0.55, 0.075], [0.05, 0.05], [0.5, 0.036]] as const) {
      const root = band(k * side, 0.72);
      const out: Vec3 = [root[0], root[1] - 0.25, 0];
      const n = Math.hypot(out[0], out[1]);
      b.addSculpt(side > 0 ? 'bandL' : 'bandR', tube([[root[0] - out[0] / n * 0.008, root[1] - out[1] / n * 0.008, root[2]], [root[0] + out[0] / n * l * 0.5, root[1] + out[1] / n * l * 0.5, root[2] - l * 0.2], [root[0] + out[0] / n * l, root[1] + out[1] / n * l, root[2] - l * 0.7]],
        [l * 0.27, l * 0.19, 0.001], (t) => mix(SHELL, TUSK, t * 2.2 - 0.5), { segments: 7, steps: 5 }));
    }
  }
  // Fingers of shell that clutch the great sac from either side
  for (const side of [1, -1]) {
    for (const [mid, half, from, to, bend, seed] of [[1.02, 0.3, -0.38, 0.86, -0.22, 1], [1.72, 0.36, -0.36, 1.0, 0.0, 2], [2.42, 0.3, -0.3, 0.8, 0.12, 3]] as const) {
      const turnBy = side > 0 ? 0 : 0.09 * (seed - 2);
      const finger = (u: number, v: number): Vec3 => {
        const taper = (1 - v ** 1.8) * (1 + 0.16 * Math.sin(v * 19 + seed * 2 + side));
        const back = from + (to + (side > 0 ? 0 : 0.1 * (seed - 2)) - from) * v;
        const turn = mid + turnBy + bend * v * v + half * taper * u * side;
        const p = onRear(turn, back, 0.007 + 0.013 * (1 - u * u) * (1 - v * 0.6) + lamella(v, 3) * 0.011);
        return [p[0] * side, p[1], p[2]];
      };
      b.addSculpt(side > 0 ? 'gripL' : 'gripR', plateOver(finger, { grid: [6, 9], thickness: 0.014, plain: true, rim: RIM, under: SHELL_DARK, paint: (u, v) => paint(seed + side, 0)(u * 0.8, 0.25 + v * 0.7) }));
      const tip = finger(0, 0.97);
      const root = finger(0, 0.86);
      b.addSculpt(side > 0 ? 'gripL' : 'gripR', thorn([root, tip, [tip[0] * 0.86, tip[1] - 0.004, tip[2] - 0.028]], 0.013, RIM, TUSK, 6));
    }
  }
  // Horn on the crown of the hood and thorns along its edge
  const root = hood(0, 0.86);
  b.addSculpt('hood', tube([[0, root[1] - 0.016, root[2] + 0.02], [0, root[1] + 0.026, root[2] - 0.004], [0, root[1] + 0.072, root[2] - 0.034]], [0.024, 0.017, 0.001], (t) => mix(SHELL, TUSK, t * 2 - 0.4), { segments: 8, steps: 6 }));
  for (const [u, v, l] of [[0.3, 0.78, 0.036], [0.62, 0.8, 0.034], [0.45, 0.35, 0.02]] as const) {
    const p = hood(u, v);
    b.addSculpt('hood', thorn([[p[0] * 0.97, p[1] - 0.004, p[2]], [p[0] + l * 0.4 * u, p[1] + l * 0.5, p[2] - l * 0.2], [p[0] + l * 0.7 * u, p[1] + l * 0.8, p[2] - l * 0.7]], l * 0.3, SHELL, TUSK), {}, { mirror: true });
  }
}

function head(b: ModelBuilder): void {
  // A blunt skull tucked under the front hood, split by a grin
  const skull = carve(0.012,
    blendAll(0.03, ellipsoid(0, 0.145, 0.235, 0.066, 0.05, 0.085), ellipsoid(0, 0.135, 0.305, 0.05, 0.034, 0.048), mirrorX(limb([0.045, 0.165, 0.27], [0.06, 0.16, 0.21], 0.018, 0.02))),
    ellipsoid(0, 0.108, 0.33, 0.055, 0.017, 0.07));
  b.addSculpt('head', sculpt(displace(skull, (x, y, z) => Math.max(0, Math.sin(z * 150)) * 0.004 * clamp01((y - 0.14) * 40) + noise3(x * 30, y * 30, z * 30) * 0.002), {
    min: [-0.1, 0.075, 0.13], max: [0.1, 0.21, 0.37], cell: 0.0205,
    paint: (x, y, z) => (y < 0.122 && z > 0.27 ? GUM : mix(FLESH, mix(SHELL, TEAM, 1.2 - Math.abs(x) * 34), (y - 0.135) * 45)),
  }));
  b.addSculpt('head', plateOver((u, v) => [
    Math.sin(u * 1.2) * (0.034 + 0.04 * v), 0.153 + 0.03 * Math.cos(u * 1.2) + 0.012 * Math.exp(-((u * 3) ** 2)) + v * 0.012, 0.345 - v * 0.15 + (1 - Math.abs(u)) * 0.02 * (1 - v),
  ], { grid: [10, 6], thickness: 0.012, rim: RIM, under: SHELL_DARK, paint: (u, v) => mix(TEAM, SHELL, Math.abs(u) * 2.4 - 1 + v * 0.4) }));
  for (const [x, y, z, r] of [[0.047, 0.152, 0.307, 0.0085], [0.058, 0.149, 0.283, 0.0065]] as const) {
    b.addSculpt('head', blob({ at: [x, y, z], radii: [r, r, r], grid: [8, 6], paint: tint(S.eye, 0xffa028, { glow: 1.7 }) }), {}, { mirror: true });
  }
  // Upper and lower teeth close like a comb
  for (let i = 0; i < 4; i++) {
    const a = 0.16 + i * 0.36;
    const x = Math.sin(a) * 0.043;
    const z = 0.282 + Math.cos(a) * 0.053;
    b.addSculpt('head', thorn([[x, 0.121, z], [x * 1.03, 0.108, z + 0.004], [x * 0.98, 0.096, z + 0.001]], 0.0072, TUSK, TUSK, 4, 2), {}, { mirror: true });
    b.addSculpt('jaw', thorn([[x * 0.86, 0.088, z - 0.004], [x * 0.9, 0.1, z], [x * 0.9, 0.112, z - 0.002]], 0.0066, TUSK, TUSK, 4, 2), {}, { mirror: true });
  }
  const jaw = blendAll(0.02, ellipsoid(0, 0.08, 0.27, 0.046, 0.017, 0.062), mirrorX(limb([0.05, 0.105, 0.2], [0.035, 0.078, 0.29], 0.017, 0.013)));
  b.addSculpt('jaw', sculpt(jaw, { min: [-0.08, 0.05, 0.17], max: [0.08, 0.135, 0.35], cell: 0.018, paint: (_x, y, z) => (y > 0.088 && z > 0.225 ? GUM : mix(SHELL, FLESH, (z - 0.27) * 20)) }));
  // Tusks that hook in under the chin
  for (const m of [1, -1]) {
    b.addSculpt('jaw', tube([[0.055 * m, 0.11, 0.2], [0.098 * m, 0.09, 0.245], [0.1 * m, 0.072, 0.305], [0.052 * m, 0.066, 0.372]], [0.022, 0.026, 0.021, 0.001],
      (t) => (t < 0.45 ? mix(FLESH, SHELL, t * 6) : mix(TUSK_ROOT, TUSK, (t - 0.45) * 4)), { segments: 8, steps: 8, flat: { axis: [0, 1, 0], amount: 0.72 } }));
    b.addSculpt('jaw', thorn([[0.112 * m, 0.085, 0.27], [0.132 * m, 0.09, 0.285], [0.142 * m, 0.1, 0.31]], 0.011, SHELL, TUSK));
  }
}

/** Each leg is modelled pointing straight out from its hip; `plant` puts the foot where it belongs. */
function legs(b: ModelBuilder): void {
  for (const [upper, lower, , limb] of LEGS) {
    const { side } = limb;
    const hip: Vec3 = [limb.hip[0] + PIVOT[0], limb.hip[1] + PIVOT[1], limb.hip[2] + PIVOT[2]];
    const front = hip[2] > 0;
    const at = (out: number, up: number, z = 0): Vec3 => [hip[0] + out * side, hip[1] + up, hip[2] + z];
    b.part(upper, hip, 'body').part(lower, at(KNEE[0], KNEE[1]), upper);
    // Haunch: thick muscle that narrows to the knee, ribbed where the skin folds
    b.addSculpt(upper, tube([at(-0.03, -0.012), at(0.05, 0.03), at(0.105, 0.062), at(KNEE[0], KNEE[1])], [0.045, 0.054, 0.04, 0.027],
      (t, a) => mix(mix(BELLY, FLESH, Math.cos(a) * -0.8 + 0.8), SHELL_DARK, t * 3 - 2.2), { segments: 8, steps: 7, relief: (t, a) => 1 + 0.07 * Math.sin(t * 34) + 0.1 * Math.cos(a * 2) }));
    // Two guards on top, the outer one under the inner
    for (const [from, to, w, lift] of [[0.055, 0.15, 0.04, 0.02], [-0.02, 0.095, 0.055, 0.028]] as const) {
      const guard = (u: number, v: number): Vec3 => {
        const out = from + (to - from) * (side > 0 ? 1 : 1) * v + 0.02 * (1 - u * u) * v;
        const rise = 0.028 + out * 0.42 + lift + 0.012 * v;
        const wide = w * (0.75 + 0.35 * Math.sin(v * 2.4));
        return at(out, rise + 0.034 * (Math.cos(u * 1.3) - 1) + lamella(v, 3) * 0.004, Math.sin(u * 1.3) * wide * side);
      };
      b.addSculpt(upper, plateOver(guard, { grid: [6, 4], thickness: 0.012, plain: true, rim: RIM, under: SHELL_DARK, paint: (u, v) => mix(mix(TEAM, SHELL, Math.abs(u) * 1.6 + 0.15 + noise3(u * 4, v * 4, from * 90) * 0.4), RIM, (v - 0.75) * 3) }));
    }
    // Knee cap with a hooked spur
    b.addSculpt(lower, blob({ at: at(KNEE[0], KNEE[1]), radii: [0.032, 0.031, 0.033], grid: [9, 6], relief: (x, y, z) => noise3(x * 2.5, y * 2.5, z * 2.5) * 0.007, paint: (_x, y) => mix(SHELL_DARK, SHELL, y + 0.3) }));
    b.addSculpt(lower, tube([at(KNEE[0] - 0.006, KNEE[1] + 0.02), at(KNEE[0] + 0.018, KNEE[1] + 0.052), at(KNEE[0] + 0.012, KNEE[1] + 0.09)], [0.021, 0.013, 0.001], (t) => mix(SHELL, TUSK, t * 2 - 0.5), { segments: 6, steps: 4 }));
    // Shin: a shell greave over sinew, then the blunt tusk it stands on
    const big = front ? 1.1 : 1;
    b.addSculpt(lower, tube([at(KNEE[0], KNEE[1] - 0.01), at(0.178, 0.0), at(0.2, -0.07)], [0.022 * big, 0.024 * big, 0.016 * big], (t) => mix(FLESH, SHELL_DARK, t * 1.6 - 0.2), { segments: 7, steps: 4 }));
    b.addSculpt(lower, tube([at(0.18, 0.0), at(0.211, -0.075), at(FOOT[0], FOOT[1])], [0.023 * big, 0.026 * big, 0.0015], (t) => mix(TUSK_ROOT, TUSK, t * 2.4 - 0.4), { segments: 7, steps: 7, flat: { axis: [0, 0, 1], amount: 0.8 } }));
    for (const [y0, y1, w] of [[0.004, -0.048, 0.029], [0.056, -0.022, 0.038]] as const) {
      const greave = (u: number, v: number): Vec3 => {
        const keel = Math.exp(-((u * 3.4) ** 2));
        const y = y0 + (y1 - y0) * v * (1 - 0.35 * Math.abs(u)) - 0.022 * keel * v;
        // Follows the bow of the shin
        const spine = 0.135 + 0.075 * Math.sin(clamp01((0.075 - y) / 0.17) * Math.PI * 0.5);
        const r = w * big * (1.08 - 0.34 * v + 0.16 * v ** 4) * (0.92 + 0.34 * keel);
        return at(spine + Math.cos(u * 1.6) * r * 0.95, y + Math.cos(u * 1.6) * 0.008, Math.sin(u * 1.6) * r * side);
      };
      b.addSculpt(lower, plateOver(greave, { grid: [8, 3], thickness: 0.01, plain: true, rim: RIM, under: SHELL_DARK, paint: (u, v) => mix(mix(SHELL_DARK, SHELL, 0.2 + v + (1 - Math.abs(u) * 2.4) * 0.5), RIM, Math.max((v - 0.72) * 3, 0.55 - Math.abs(u) * 3)) }));
    }
    // Side claws that dig in
    for (const z of [1, -1]) b.addSculpt(lower, thorn([at(0.205, -0.085, z * 0.018), at(0.212, -0.118, z * 0.042), at(0.219, FOOT[1] + 0.02, z * 0.054)], 0.0115 * big, TUSK_ROOT, TUSK, 5));
  }
}
