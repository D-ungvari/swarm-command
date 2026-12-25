import {
  ball, blendAll, blow, carve, coil, Detail, displace, ellipsoid, footAhead, limb, mirrorX, ModelBuilder, noise3, recoil, ring, S, sculpt, smooth, sphere, TAU, tint,
  type AnimState, type Model, type Poses, type Surface, type Vec3,
} from '../../kit';
import { BONE, burrow, mix, mound } from './anatomy';
import {
  hoofLeg, loft, plating, round, saw, stand, standOn, streaks, team, thorn, through, type LegRig,
} from './roachKit';

const FLESH = tint(S.flesh, 0x6d3f4c);
const FLESH_DARK = tint(S.fleshDark, 0x33191f);
const SINEW = tint(S.fleshPale, 0xa06a54);
const SHELL = tint(S.chitin, 0x5a3a2c, { rough: 0.56 });
const SHELL_DARK = tint(S.chitin, 0x2f1c1b);
const HIDE = tint(S.chitin, 0x673f30, { rough: 0.58 });
const RIM = tint(S.chitin, 0xb07c4c, { rough: 0.44 });
const EDGE = mix(RIM, SHELL_DARK, 0.45);
/** Broken faces of the crater rim: pale, chalky inside of the shell. */
const BROKEN = tint(S.chitin, 0xb89a78, { rough: 0.6 });
const TEAM = tint(team(0xc88478, 0.94), 0xc88478, { rough: 0.58 });
const TEAM_LIGHT = tint(team(0xdca294, 0.9), 0xdca294, { rough: 0.6 });
/** Lime crust on knees, hooves and horns: the calcified parts that set the mutation apart. */
const LIME = tint(S.claw, 0xe6e2d6, { metal: 0, rough: 0.5 });
const LIME_ROOT = tint(S.claw, 0x7d766f, { metal: 0, rough: 0.45 });
const LINING = tint(S.membrane, 0xb03a72, { rough: 0.3 });
const LINING_DARK = tint(S.membrane, 0x561538, { rough: 0.35 });
const MAW: Surface = { color: 0x3c1220, metal: 0, rough: 0.25, detail: Detail.Flesh };
const BILE = tint(S.bile, 0xf4600c, { rough: 0.16, glow: 0.75 });
const CRUST = tint(S.bile, 0x5a1c10, { rough: 0.4, glow: 0.12 });
const EMBER = tint(S.bile, 0xc83a10, { rough: 0.16, glow: 0.5 });
const EYE = tint(S.eyeRed, 0xff3a1c, { glow: 2.2 });

const BODY: Vec3 = [0, 0.36, 0];
/** Ground covered in one step cycle, in tiles, and the share of it a hoof stands: the load never rests on fewer than four of the six. */
const STEP = 1.46;
const STANCE = 0.66;

// The launcher is a crater in the shell whose axis leans back, so that its mouth faces the sky behind the head
const LEAN = -0.24;
const PIT: Vec3 = [0, 0.44, -0.1];
/** Point at angle `phi` around the crater (0 = back, positive toward +X), `r` out from its axis and `h` along it. */
function around(phi: number, r: number, h: number): [number, number, number] {
  const back = Math.cos(phi) * r;
  return [PIT[0] + Math.sin(phi) * r * 1.13, PIT[1] + h * Math.cos(LEAN) + back * Math.sin(LEAN), PIT[2] + h * Math.sin(LEAN) - back * Math.cos(LEAN)];
}

interface Slab {
  phi: number;
  /** Half the angle it covers. */
  half: number;
  /** Radius at the foot, belly and top. */
  r: readonly [number, number, number];
  from: number;
  height: number;
  /** Height of the broken edge at its left end, two places between and its right end, relative to `height`. */
  broken: readonly [number, number, number, number];
  thickness: number;
  skirt: boolean;
}

/** Slab of shell with a keel and a broken upper edge; a ring of them makes the crater, a second ring its skirt. */
function slab(b: ModelBuilder, part: string, q: Slab): void {
  b.addSculpt(part, plating({
    at: (u, v) => {
      const x = Math.abs(u);
      const t = 1 - v;
      const f = (u * 0.5 + 0.5) * 3;
      const k = Math.min(2, Math.floor(f));
      const top = q.height * (q.broken[k] + (q.broken[k + 1] - q.broken[k]) * (f - k));
      const r = through(q.r, t) + 0.028 * (1 - x) * (1 - t * 0.5) + (t > 0.45 && t < 0.62 ? 0.008 : 0);
      return around(q.phi + u * q.half * (q.skirt ? 0.78 + 0.3 * t : 1), r, q.from + top * t + (q.skirt ? 0.075 * x ** 1.5 * (1 - t) : 0));
    },
    grid: q.skirt ? [6, 4] : [6, 6], thickness: q.thickness, rim: q.skirt ? EDGE : BROKEN, under: q.skirt ? undefined : LINING_DARK, worn: (u) => (Math.abs(u) < 0.05 ? 0.6 : 0),
    paint: (u, v) => {
      const x = Math.abs(u);
      const brush = streaks(u * 0.5 + q.phi, v * 1.5);
      const face = q.skirt ? mix(mix(TEAM, HIDE, v * 2.6 - 0.9 + brush * 0.5), SHELL, x * 0.8 + brush * 0.3) : mix(TEAM, TEAM_LIGHT, brush * 1.4 + 0.3 - x);
      return mix(mix(face, SHELL_DARK, (v - 0.7) * (q.skirt ? 0 : 2)), RIM, Math.max((x - 0.9) * 5, ((q.skirt ? v : 1 - v) - 0.9 + brush * 0.05) * 7));
    },
    cavity: (_u, v) => 0.5 + 0.5 * smooth((q.skirt ? v : 1 - v) * 3 + 0.2),
  }));
}

/** Place in the gait at which a foreleg comes down. */
const FRONT_LANDS = 0;
/** Bile is lobbed with this clock running, the weapon has a slower one: the lob is thrown with all its might. */
const WEAPON_PERIOD = 1.1;
/** How far the hooves are stamped apart to fight. */
const BRACE = 0.085;
/** How far the front hooves slide apart when the recoil breaks them. */
const SLIDE = 0.3;

/**
 * Six hooves on the ground. Planted ones stay where they are while the body moves over them; one that swings is carried high and
 * comes down hard. `stance` plants them wide for the shot; `slump` lets the forelegs slide out from under the chest.
 */
function march(p: Poses, legs: ReadonlyArray<LegRig>, s: AnimState, going: number, stance: number, slump: number): void {
  const turning = Math.max(-1, Math.min(1, s.turn * 0.8)) * (1 - going);
  const slack = smooth(s.death * 2.6);
  const dug = smooth(s.alt);
  // Hooves are lifted on their way out to the wide stance, never dragged
  const stamp = stance * (1 - stance) * 0.3;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const cycle = s.stride / STEP + leg.phase;
    const t = cycle - Math.floor(cycle);
    const swing = t < STANCE ? 0 : Math.sin(((t - STANCE) / (1 - STANCE)) ** 1.25 * Math.PI);
    // Fore and hind legs work on the side of their hips, or they could not reach
    const ahead = footAhead(s.stride, STEP, leg.phase, STANCE) - Math.sign(leg.foot[2] + 0.02) * 0.07;
    const angle = (footAhead(s.stride, STEP, leg.phase, STANCE) * turning) / 0.6;
    const curl = slack > 0 ? slack * (0.3 + 0.3 * Math.sin(i * 2.4) + Math.sin(s.death * 30 + i) * 0.1 * (1 - s.death)) : 0;
    const wide = stance * BRACE + slack * 0.1;
    const slide = leg.foot[2] > 0.2 ? slump * SLIDE : 0;
    stand(p, leg, (1 - slack) * (1 - dug), leg.sin * wide + Math.sign(leg.foot[0]) * slide + angle * leg.foot[2], swing * 0.15 * Math.max(going, Math.abs(turning)) + stamp,
      ahead * going + leg.cos * wide - slide * 0.35 - angle * leg.foot[0], curl + dug * 0.9);
  }
}

/** Walking mortar: a crown of plates around a glowing cup, carried on lime-crusted legs. */
export function ravager(): Model {
  const b = new ModelBuilder();
  b.part('body', BODY)
    .part('rear', [0, 0.34, -0.2], 'body')
    .part('head', [0, 0.36, 0.25], 'body')
    .part('jaw', [0, 0.27, 0.42 + SNOUT[2]], 'head')
    .part('mortar', PIT, 'body')
    .part('bile', around(0, 0, 0.12), 'mortar');
  mound(b, 0.56, 0.12);

  const legs: LegRig[] = [];
  // Steps run from the hind leg forward along either flank, the two flanks half a cycle apart
  for (const [name, hip, foot, knee, bend, size, spike, girth, phase] of [
    ['F', [0.24, 0.35, 0.17], [0.575, 0.004, 0.4], 0.475, 0.58, 0.096, 0.16, 0.62, 0],
    ['M', [0.25, 0.33, -0.02], [0.7, 0.004, -0.02], 0.43, 0.58, 0.078, 0.13, 0.58, 0.33],
    ['B', [0.17, 0.32, -0.22], [0.535, 0.004, -0.44], 0.42, 0.56, 0.066, 0.1, 0.55, 0.66],
  ] as const) {
    for (const side of [1, -1] as const) {
      const s = side > 0 ? 'L' : 'R';
      legs.push(hoofLeg(b, `leg${name}${s}`, `foot${name}${s}`, 'body', side, phase + (side > 0 ? 0 : 0.5), {
        hip, foot, knee, bend, size, spike, girth, flesh: FLESH, shell: HIDE, rim: RIM, tip: LIME, base: LIME_ROOT,
      }));
    }
  }

  // Trunk: deep chest, wrinkled flank
  const trunk = carve(0.03, blendAll(0.13, ellipsoid(0, 0.37, 0.0, 0.265, 0.18, 0.28), mirrorX(ball(0.21, 0.37, 0.18, 0.12)), mirrorX(ball(0.17, 0.33, -0.18, 0.1)), limb([0, 0.38, 0.2], [0, 0.38, 0.33], 0.16, 0.13)), ellipsoid(0, 0.55, -0.12, 0.3, 0.2, 0.27));
  b.addSculpt('body', sculpt(displace(trunk, (x, y, z) => 0.009 * Math.sin((z + Math.abs(x) * 0.5 - y * 0.6) * 46) + noise3(x * 11, y * 11, z * 11) * 0.01), {
    min: [-0.37, 0.14, -0.32], max: [0.37, 0.6, 0.58], cell: 0.046,
    paint: (x, y, z) => mix(SINEW, mix(FLESH, HIDE, (y - 0.42) * 8), (y - 0.21 + noise3(x * 9, y * 9, z * 9) * 0.05) * 8),
  }));
  // Short hind body in overlapping rings
  const RINGS = 5;
  b.addSculpt('rear', loft([[0, 0.27, -0.2], [0, 0.285, -0.35], [0, 0.29, -0.5], [0, 0.26, -0.59]], {
    segments: 12, steps: RINGS * 4,
    shape: (t, a) => {
      const r = 0.2 * Math.max(0.05, Math.sin(Math.min(1, 0.32 + t * 0.78) * Math.PI)) ** 0.7 * (0.92 + 0.15 * saw(t * RINGS)) * (1 + 0.03 * Math.sin(a * 7 + t * 5));
      return [Math.cos(a) * r * 0.95, Math.sin(a) * r];
    },
    paint: (t, a) => mix(mix(SINEW, mix(HIDE, SHELL, 0.4 + Math.sin(a * 11 + t * 4) * 0.3), (Math.cos(a) + 0.45) * 2), RIM, (saw(t * RINGS) - 0.4) * 1.1),
    cavity: (t) => 0.4 + 0.6 * smooth(saw(t * RINGS) * 3.5),
  }));
  b.addSculpt('rear', thorn([[0, 0.285, -0.55], [0, 0.32, -0.64], [0, 0.41, -0.7]], 0.042, HIDE, 4, 7, LIME_ROOT, LIME));
  for (const [x, y, z] of [[0.13, 0.45, -0.4], [0.09, 0.38, -0.51]] as const) {
    b.addSculpt('rear', thorn([[x, y, z], [x * 1.2, y + 0.05, z - 0.05], [x * 1.3, y + 0.08, z - 0.12]], 0.026, HIDE, 3, 6, LIME_ROOT, LIME), {}, { mirror: true });
  }

  // Bile sacs along the flank, each in its own fleshy socket
  for (const [x, y, z, r] of [[0.272, 0.395, 0.085, 0.056], [0.29, 0.39, -0.045, 0.066], [0.255, 0.39, -0.175, 0.056]] as const) {
    b.add('body', sphere(r, 10), EMBER, { at: [x, y, z], rot: [0, 0, 0.1], scale: [0.8, 1.05, 0.85] }, true);
    b.add('body', ring(r * 0.98, r * 0.26, 12, 5), SINEW, { at: [x - 0.004, y, z], rot: [0, 0, -Math.PI / 2 + 0.12], scale: [1.05, 1, 0.86] }, true);
  }

  // Gorget between the head and the cup
  b.addSculpt('body', plating({
    at: (u, v) => {
      const x = Math.abs(u);
      return [u * (0.16 + 0.08 * v), 0.515 + 0.07 * smooth(v * 1.3) * (1 - x * x) - 0.05 * x * x + 0.016 * Math.exp(-((u * 4) ** 2)), 0.36 - 0.09 * x * x - v * (0.2 + 0.05 * Math.cos(u * Math.PI * 2))];
    },
    grid: [14, 6], thickness: 0.026, rim: RIM, cavity: (u, v) => (0.5 + 0.5 * smooth(v * 3)) * (1 - 0.35 * Math.exp(-(((Math.abs(u) - 0.45) * 8) ** 2))),
    paint: (u, v) => mix(mix(TEAM, SHELL, (Math.abs(u) - 0.5 + streaks(u, v) * 0.2) * 5), RIM, Math.max(v - 0.84, Math.abs(u) - 0.88) * 7),
  }));

  // Skirt: shell that runs from the crater down over the shoulders and hips
  for (const [phi, half, height, broken] of [
    [0, 0.42, 0.2, [1, 1.06, 1.06, 1]], [0.8, 0.46, 0.22, [1, 1.05, 1, 1]], [-0.8, 0.46, 0.22, [1, 1, 1.05, 1]],
    [1.62, 0.46, 0.22, [1, 1, 1, 1]], [-1.62, 0.46, 0.22, [1, 1, 1, 1]], [2.38, 0.42, 0.2, [1, 1, 1, 1]], [-2.38, 0.42, 0.2, [1, 1, 1, 1]],
  ] as const) slab(b, 'body', { phi, half, r: [0.465, 0.42, 0.335], from: -0.15, height, broken, thickness: 0.036, skirt: true });

  const CONE = [0.375, 0.312, 0.268] as const;
  // Crater: eight thick slabs of uneven height, lowest in front where the bile goes out
  const RIM_SLABS: ReadonlyArray<readonly [number, number, number, number, readonly [number, number, number, number]]> = [
    // phi, half angle, height, set out, broken edge
    [0.36, 0.44, 0.31, 0, [0.86, 1.06, 0.8, 0.96]], [-0.44, 0.45, 0.29, 0.024, [1.1, 0.88, 1.04, 0.74]],
    [1.16, 0.44, 0.33, 0.024, [0.72, 1, 1.1, 0.8]], [-1.22, 0.42, 0.34, 0, [0.76, 1.08, 0.9, 1.02]],
    [1.95, 0.42, 0.29, 0, [1.04, 1, 0.74, 0.62]], [-2, 0.44, 0.3, 0.024, [0.56, 0.86, 1.04, 0.9]],
    [2.72, 0.44, 0.17, 0.024, [1.1, 0.94, 0.86, 1]], [-2.76, 0.42, 0.17, 0, [1, 0.8, 0.96, 1.15]],
  ];
  for (const [phi, half, height, set, broken] of RIM_SLABS) {
    slab(b, 'mortar', { phi, half, r: [CONE[0] + set, CONE[1] + set, CONE[2] + set], from: -0.05, height, broken, thickness: 0.05, skirt: false });
  }
  // Stumps of horn where the shell burst
  for (const [phi, h, size, r0] of [[0.02, 0.15, 0.044, 0.32], [0.86, 0.12, 0.038, 0.335], [-0.94, 0.13, 0.04, 0.335], [1.62, 0.1, 0.034, 0.33], [-1.68, 0.11, 0.034, 0.33]] as const) {
    b.addSculpt('mortar', thorn([around(phi, r0 + 0.005, 0.1), around(phi, r0 + h * 0.45, 0.13), around(phi * 0.94, r0 + h * 0.8, 0.13 + h * 0.75)], size, SHELL_DARK, 3, 7, LIME_ROOT, LIME));
  }
  // Wet inner wall
  b.addSculpt('mortar', plating({
    at: (u, v) => {
      const phi = u * Math.PI;
      return around(phi, through([0.17, 0.225, 0.25], 1 - v) + 0.006 * Math.cos(phi * 13), 0.02 + (0.19 - 0.105 * smooth(Math.abs(u) * 3.4 - 1.85)) * (1 - v));
    },
    grid: [26, 3], thickness: 0.02, rim: LINING, paint: SHELL_DARK, ribs: (u) => 0.014 * Math.max(0, Math.cos(u * Math.PI * 13)),
    lining: (u, v) => mix(mix(LINING_DARK, LINING, 0.5 + 0.5 * Math.cos(u * Math.PI * 13)), EMBER, (v - 0.35) * 2),
  }));
  // The pool, almost up to the rim, with froth along its edge
  b.addSculpt('bile', loft([around(0, 0, 0), around(0, 0, 0.06), around(0, 0, 0.105), around(0, 0, 0.135)], {
    segments: 20, steps: 9, up: [0, 0, 1], ease: 0.7,
    shape: (t, a) => { const r = 0.235 * Math.sqrt(Math.max(0.001, 1 - t ** 6)) * (1 + 0.02 * Math.sin(a * 5 + t * 6)); return [Math.cos(a) * r, Math.sin(a) * r * 1.13]; },
    paint: (t, a) => { const swirl = Math.sin(a * 3 + t * 9) * 0.5 + Math.sin(a * 7 - t * 5) * 0.3; const q = Math.sqrt(1 - t ** 6); return mix(mix(BILE, EMBER, (q - 0.35) * 1.4 + swirl * 1.1), CRUST, (q - 0.8) * 4 + swirl * 1.1); },
  }));
  for (const [phi, r, size] of [[0.7, 0.15, 0.032], [2.3, 0.17, 0.026], [3.4, 0.14, 0.036], [4.4, 0.175, 0.024], [5.5, 0.12, 0.042], [1.5, 0.06, 0.03]] as const) {
    b.add('bile', sphere(size, 7), r > 0.14 ? EMBER : BILE, { at: around(phi, r, 0.127 - r * r * 0.7) });
  }
  // Bile that has run out through the gaps and cools in thin tongues down the slope
  for (const [phi, top, down, size] of [[3.12, 0.1, 0.17, 0.042], [-2.4, 0.13, 0.17, 0.034], [0.78, 0.2, 0.2, 0.036]] as const) {
    const on = (h: number): Vec3 => around(phi, through([0.43, 0.368, 0.31], (h + 0.05) / 0.3), h);
    b.addSculpt('mortar', loft([around(phi, 0.262, top - 0.02), around(phi, 0.285, top - 0.002), on(top - 0.035), on(top - down * 0.6), on(top - down)], {
      segments: 6, steps: 9, up: [Math.sin(phi), 0.6, -Math.cos(phi)],
      shape: (t, a) => { const w = size * (t > 0.82 ? 1.25 * Math.sqrt(Math.max(0.01, 1 - ((t - 0.82) / 0.18) ** 2)) : 0.7 + 0.35 * t + 0.2 * Math.sin(t * 17 + phi)); return [Math.cos(a) * size * 0.32, Math.sin(a) * w]; },
      paint: (t) => mix(mix(BILE, EMBER, t * 2.6 - 0.4), CRUST, t * 1.6 - 0.7),
    }));
  }

  buildHead(b);

  return b.build({ height: 0.78, radius: 0.62, muzzles: [{ part: 'mortar', at: around(0, 0, 0.3) }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const going = Math.min(1, s.move * 2) * awake;
    const c = (s.stride / STEP) * TAU;
    // The load rolls onto the flank whose foreleg has just landed, and sinks at every such landing
    const roll = Math.sin(c + 0.5);
    const landing = (s.stride / STEP + FRONT_LANDS) * 2;
    const beat = landing - Math.floor(landing);
    const sag = smooth(beat / 0.22) * (1 - smooth((beat - 0.22) / 0.7));
    const late = Math.sin(c - 0.6);
    const breathe = Math.sin(s.time * 1.9 + s.seed * 6);
    // Shot: it sits back on its haunches with the crater drawn wide and deep into the shell. That springs shut round the shot, and the
    // blow goes down through the front: the forelegs slide apart, the chest strikes the ground, and it gets up one side after the other
    const heavy = s.attackPeriod < WEAPON_PERIOD ? 1 : 0.7;
    const gather = coil(s, 0.4) * heavy;
    const hurl = blow(s, 0.36) * heavy;
    const after = recoil(s, 0.95) * heavy;
    const jolt = after * Math.sin((s.sinceAttack - s.contactAt) * 17);
    const since = s.sinceAttack - s.contactAt;
    const slump = after > 0 ? smooth(since / 0.09) * smooth((after / heavy) * 1.8) * (0.5 + 0.5 * heavy) : 0;
    const getUp = slump * (1 - slump) * 4 * smooth(since * 3 - 0.3);
    const stance = s.combat * (1 - going) * awake;
    const idle = (1 - going) * (1 - s.combat) * awake;
    // Habit: the full crater gulps, swells and burps up its bile, and the head flinches
    const turnTaken = s.time * 0.17 + s.seed * 5;
    const gulp = turnTaken - Math.floor(turnTaken);
    const swell = idle * smooth(gulp * 9) * smooth((0.2 - gulp) * 16);
    const burp = idle * smooth((gulp - 0.17) * 34) * smooth((0.34 - gulp) * 8);

    p.body.y = 0.012 * going - sag * 0.042 * going + breathe * 0.007 * awake - stance * 0.045 - gather * 0.1 + hurl * 0.04 - slump * 0.13 - swell * 0.02 + (s.seed - 0.5) * 0.02 * idle;
    p.body.x = roll * 0.03 * going + Math.sin(s.time * 0.5 + s.seed * 7) * 0.012 * idle;
    p.body.z = gather * -0.07 - after * 0.3;
    p.body.rx = gather * -0.13 - hurl * 0.05 + slump * 0.32 + jolt * 0.1 + (sag - 0.4) * 0.05 * going;
    p.body.ry = late * 0.045 * going + (s.seed - 0.5) * 0.14 * idle;
    p.body.rz = -roll * 0.055 * going - s.turn * 0.03 + getUp * (s.seed < 0.5 ? 0.11 : -0.11) + Math.sin(s.time * 0.6 + s.seed * 3) * 0.014 * idle;

    p.rear.ry = -Math.sin(c - 1) * 0.13 * going - s.turn * 0.07 + Math.sin(s.time * 0.9) * 0.03 * awake;
    p.rear.rx = breathe * 0.025 - gather * 0.2 + after * 0.3 + sag * 0.07 * going;
    p.rear.y = -gather * 0.05;
    p.head.rx = -gather * 0.24 - hurl * 0.08 - slump * 0.44 + breathe * 0.02 + (sag - 0.4) * 0.09 * going + burp * 0.2;
    p.head.y = -gather * 0.02 + slump * 0.05;
    p.head.z = -gather * 0.05 + hurl * 0.02;
    p.head.rz = roll * 0.04 * going;
    p.head.ry = Math.sin(s.time * 0.8 + s.seed * 9) * 0.2 * idle * (1 - burp) - p.body.ry * 1.3;
    p.jaw.rx = 0.06 + Math.max(0, breathe) * 0.07 + gather * 0.1 + Math.max(hurl, after * 0.7) * 0.5 + burp * 0.25;

    p.mortar.y = -gather * 0.085 + hurl * 0.045 - after * 0.03 - swell * 0.015;
    p.mortar.rx = breathe * 0.012 - late * 0.02 * going - gather * 0.2 + hurl * 0.5 - after * 0.1;
    p.mortar.rz = -late * 0.05 * going;
    p.mortar.ry = Math.max(-0.45, Math.min(0.45, s.aim)) * s.combat;
    // Squat and wide while it fills, then squeezed empty; it never grows into a pipe
    const girth = 1 + breathe * 0.012 + gather * 0.27 + swell * 0.06 - hurl * 0.36 + after * 0.12 - burp * 0.03;
    p.mortar.sx = p.mortar.sz = girth;
    p.mortar.sy = 1 - gather * 0.22 + hurl * 0.14 - after * 0.08 - swell * 0.05 + burp * 0.06;

    // The pool lags behind every movement of the crater
    p.bile.rz = Math.sin(c - 1.3) * 0.17 * going + Math.sin(s.time * 1.7 + s.seed * 8) * 0.045 * awake + s.turn * 0.05;
    p.bile.rx = (sag - 0.4) * 0.24 * going + Math.sin(s.time * 1.3 + s.seed * 5) * 0.045 * awake + gather * 0.08 - hurl * 0.3 + jolt * 0.3;
    // Half of it is gone with the shot and wells up again
    p.bile.y = gather * 0.012 + hurl * 0.05 + burp * 0.03 - after * 0.05 - s.alt * 0.02;
    p.bile.sy = 1 + hurl * 0.5 + swell * 0.25 + burp * 0.6;

    burrow(p, p.body, s.alt, s.time, 0.44);
    if (s.death > 0) {
      // The legs give way under the load, the crater bursts open along its seams and the bile runs out
      const t = smooth(s.death * 4);
      const way = s.seed < 0.5 ? 1 : -1;
      const cave = smooth((s.death - 0.08) * 3);
      const gush = Math.sin(Math.min(1, s.death * 3) * Math.PI);
      p.body.x = p.body.z = p.body.ry = 0;
      p.body.y = -0.2 * t + Math.max(0, Math.sin(s.death * 9 - 3)) * 0.02 * (1 - s.death);
      p.body.rz = way * (0.2 * t + 0.28 * cave); p.body.rx = 0.12 * gush - 0.02 * cave;
      p.body.sy = 1 - 0.36 * cave; p.body.sx = 1 + 0.08 * cave;
      p.head.rx = 0.2 * t; p.head.ry = way * 0.55 * t; p.head.y = 0; p.head.z = 0;
      p.jaw.rx = 0.4 * t;
      p.mortar.y = 0; p.mortar.rx = -0.05 * t; p.mortar.rz = 0.1 * cave;
      p.mortar.sx = p.mortar.sz = 1 + 0.1 * gush + 0.16 * cave;
      p.mortar.sy = 1 + 0.08 * gush - 0.52 * cave;
      p.bile.y = 0.05 * gush - 0.15 * cave; p.bile.sy = 1 + 0.6 * gush - 0.92 * cave;
      p.bile.sx = p.bile.sz = 1 - 0.75 * cave;
      p.rear.y = -0.04 * t; p.rear.rx = 0.1 * t;
    }
    standOn(p.body, BODY);
    march(p, legs, s, going, stance, slump);
    // Folded knees must not come up through the crater
    const sunk = Math.max(smooth(s.alt) * 0.22, smooth(s.death * 2) * 0.1);
    if (sunk > 0) for (const leg of legs) p[leg.upper].y -= sunk;
  });
}

/** The head is drawn a little ahead of where it sits. */
const SNOUT: Vec3 = [0, 0.01, -0.09];

/** Low-slung ram with two lime horns over a crowded mouth. */
function buildHead(b: ModelBuilder): void {
  const skull = carve(0.02,
    blendAll(0.06, ellipsoid(0, 0.37, 0.48, 0.165, 0.11, 0.16), ellipsoid(0, 0.35, 0.62, 0.105, 0.065, 0.09), mirrorX(limb([0.14, 0.38, 0.48], [0.065, 0.37, 0.665], 0.042, 0.024)), mirrorX(ball(0.135, 0.31, 0.5, 0.052))),
    ellipsoid(0, 0.275, 0.665, 0.09, 0.052, 0.16));
  const sockets = carve(0.015, skull, mirrorX(ellipsoid(0.105, 0.35, 0.64, 0.032, 0.028, 0.035)));
  b.addSculpt('head', sculpt(sockets, {
    min: [-0.22, 0.2, 0.28], max: [0.22, 0.5, 0.74], cell: 0.03,
    paint: (x, y, z) => {
      if (z > 0.5 && y < 0.305 && Math.abs(x) < 0.1) return mix(MAW, EMBER, 0.45 - (z - 0.5) * 3);
      if (Math.hypot(Math.abs(x) - 0.105, y - 0.348, (z - 0.63) * 0.8) < 0.036) return FLESH_DARK;
      return mix(mix(SINEW, FLESH, (y - 0.28) * 14), HIDE, (y - 0.37 + noise3(x * 16, y * 16, z * 16) * 0.03) * 16);
    },
  }), { at: SNOUT });
  b.addSculpt('head', plating({
    at: (u, v) => {
      const x = Math.abs(u);
      const z = 0.735 - 0.14 * x ** 1.3 - v * (0.34 + 0.08 * x ** 2) - 0.03 * v * v * saw(x * 2.5);
      const w = 0.135 + 0.08 * smooth(v * 1.3) + 0.03 * v * x ** 4;
      return [u * w, 0.44 + 0.085 * smooth(v * 1.4) * (1 - x * x * 0.9) - 0.035 * x ** 2 + 0.018 * Math.exp(-((u * 4.5) ** 2)) - 0.014 * Math.exp(-(((x - 0.4) * 8) ** 2)) + 0.035 * v ** 3, z];
    },
    grid: [18, 10], thickness: 0.026, rim: RIM, cavity: (u) => 1 - 0.45 * Math.exp(-(((Math.abs(u) - 0.4) * 8) ** 2)),
    paint: (u, v) => mix(mix(TEAM, HIDE, (Math.abs(u) - 0.42 + streaks(u, v) * 0.2) * 4), RIM, Math.max(0.8 - v * 5, Math.abs(u) * 5 - 4.1, v * 4.5 - 3.5)),
  }), { at: SNOUT });
  b.addSculpt('head', thorn([[0, 0.435, 0.665], [0, 0.505, 0.705], [0, 0.6, 0.72]], 0.044, HIDE, 3, 9, LIME_ROOT, LIME), { at: SNOUT });
  b.addSculpt('head', thorn([[0, 0.51, 0.52], [0, 0.6, 0.54], [0, 0.71, 0.52]], 0.052, HIDE, 3, 9, LIME_ROOT, LIME), { at: SNOUT });
  b.addSculpt('head', thorn([[0.15, 0.4, 0.52], [0.235, 0.43, 0.55], [0.27, 0.45, 0.64]], 0.034, HIDE, 3, 7, LIME_ROOT, LIME), { at: SNOUT }, { mirror: true });
  for (const [x, y, z, r] of [[0.092, 0.352, 0.645, 0.022], [0.122, 0.352, 0.608, 0.018], [0.112, 0.325, 0.628, 0.013]] as const) b.add('head', sphere(r, 7), EYE, { at: [x, y + SNOUT[1], z + SNOUT[2]], rot: [0, 0.7, 0.3], scale: [1.1, 0.62, 0.7] }, true);
  for (let i = 0; i < 5; i++) {
    const x = 0.012 + i * 0.021;
    const z = 0.7 - i * i * 0.0065;
    b.addSculpt('head', fang([x, 0.318, z], [x * 1.08, 0.318 - [0.045, 0.07, 0.05, 0.065, 0.045][i], z + 0.012], 0.0115), { at: SNOUT }, { mirror: true });
  }
  b.addSculpt('jaw', sculpt(carve(0.02, blendAll(0.05, limb([0, 0.25, 0.42], [0, 0.235, 0.62], 0.095, 0.06), mirrorX(limb([0.1, 0.27, 0.44], [0.06, 0.25, 0.67], 0.036, 0.025))), ellipsoid(0, 0.285, 0.61, 0.065, 0.04, 0.12)), {
    min: [-0.17, 0.12, 0.3], max: [0.17, 0.34, 0.73], cell: 0.031, paint: (x, y, z) => (y > 0.24 && z > 0.48 && Math.abs(x) < 0.068 ? mix(EMBER, MAW, (z - 0.5) * 7) : mix(SINEW, FLESH, (y - 0.18) * 12)),
  }), { at: SNOUT });
  for (let i = 0; i < 4; i++) {
    const x = 0.02 + i * 0.022;
    b.addSculpt('jaw', fang([x, 0.255, 0.675 - i * i * 0.008], [x * 1.12, 0.305 + (i % 2) * 0.018, 0.69 - i * i * 0.008], 0.0105), { at: SNOUT }, { mirror: true });
  }
  b.addSculpt('jaw', loft([[0.11, 0.25, 0.54], [0.17, 0.225, 0.64], [0.145, 0.24, 0.74], [0.09, 0.27, 0.785]], {
    segments: 7, steps: 7, shape: round((t) => 0.034 * (1 - t) ** 0.7), paint: (t) => mix(mix(HIDE, LIME_ROOT, t * 4), LIME, (t - 0.45) * 2.2),
  }), { at: SNOUT }, { mirror: true });
}

function fang(from: Vec3, to: Vec3, radius: number) {
  return loft([from, to], { segments: 5, steps: 3, up: [0.2, 0, 1], shape: round((t) => radius * (1 - t) ** 0.7), paint: BONE });
}
