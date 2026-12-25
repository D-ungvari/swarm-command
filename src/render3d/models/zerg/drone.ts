import {
  ball, blendAll, blow, carve, chain, clamp01, coil, Detail, displace, ellipsoid, footAhead, footLift, gem, limb, mirrorX, ModelBuilder,
  noise3, S, sculpt, smooth, stepLeg, tint, type AnimState, type Model, type PartPose, type Sculpt, type Surface, type Vec3,
} from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { SphereGeometry } from 'three';
import { BONE, burrow, lay, mound } from './anatomy';
import { barb, finish, painted, plate, sweep, tone } from './broodKit';

// Dark below the back, so that the red of the owner stands out and a dead one does not shine
const FLESH = tint(S.flesh, 0x5e382c);
const MUSCLE = tint(S.flesh, 0x522a22);
const BELLY = tint(S.fleshPale, 0x70503c);
const MOUTH = tint(S.fleshDark, 0x5a1f1c, { rough: 0.24 });
const SHELL = tint(S.chitin, 0x3a2824, { rough: 0.48 });
const SHELL_DARK = tint(S.chitin, 0x2a1a16, { rough: 0.46 });
const RIM = tint(S.chitin, 0x7c5a3c, { rough: 0.42 });
/** The back: a deep shade of the owner's colour, so that the light wings stand out from it. */
const CREST = tint(S.chitinTeam, 0x7c4a40, { team: 0.9, rough: 0.42 });
const BROW = tint(S.chitinTeam, 0xd08c78, { team: 0.95, rough: 0.46 });
const HORN_DARK = tint(BONE, 0x3a261d, { detail: Detail.Bone });
const EDGE = tint(BONE, 0xe2cda0, { detail: Detail.Bone });
const TOE = tint(BONE, 0xa88a62);
const EYE: Surface = { color: 0xe8781a, metal: 0, rough: 0.08, glow: 0.32, detail: Detail.None };
const EYE_RIM: Surface = { ...EYE, color: 0x7a2c10, glow: 0.05 };
const PUPIL: Surface = { ...EYE, color: 0x0d0605, glow: 0 };
/** Wings are the largest thing seen from above: the light shade of the owner's colour, dark at the roots and veins. */
const WING = tint(S.membrane, 0xecac9a, { rough: 0.5, team: 0.95 });
const WING_EDGE = tint(S.membrane, 0x6a3a38, { rough: 0.45, team: 0.8 });
const VEIN = tint(S.chitin, 0x2f1e1c);
/** Quarrying hooks: amber horn, unlike the ivory of the fighters. */
const HOOK = tint(BONE, 0x6a4326, { detail: Detail.Bone });
const HOOK_EDGE = tint(BONE, 0xe6b877, { detail: Detail.Bone });

interface Limb { upper: 'legFL' | 'legFR' | 'legBL' | 'legBR'; lower: 'footFL' | 'footFR' | 'footBL' | 'footBR'; paw: 'pawFL' | 'pawFR' | 'pawBL' | 'pawBR'; side: 1 | -1; front: boolean; offset: number }
/** Diagonal pairs, the hind foot a touch after the front one. The wings carry it over the gap between two pairs. */
const LEGS: ReadonlyArray<Limb> = [
  { upper: 'legFL', lower: 'footFL', paw: 'pawFL', side: 1, front: true, offset: 0 }, { upper: 'legFR', lower: 'footFR', paw: 'pawFR', side: -1, front: true, offset: 0.5 },
  { upper: 'legBL', lower: 'footBL', paw: 'pawBL', side: 1, front: false, offset: 0.58 }, { upper: 'legBR', lower: 'footBR', paw: 'pawBR', side: -1, front: false, offset: 0.08 },
];
const FRONT = { hip: [0.085, 0.235, 0.075], knee: [0.2, 0.29, 0.15], foot: [0.262, 0.014, 0.165] } as const satisfies Record<string, Vec3>;
const REAR = { hip: [0.08, 0.24, -0.07], knee: [0.19, 0.3, -0.15], foot: [0.255, 0.014, -0.185] } as const satisfies Record<string, Vec3>;
/** Knee and foot as [y, z] from the hip, for stepLeg. */
const joints = (l: { hip: Vec3; knee: Vec3; foot: Vec3 }) => ({
  z: l.hip[2], knee: [l.knee[1] - l.hip[1], l.knee[2] - l.hip[2]] as const, foot: [l.foot[1] - l.hip[1], l.foot[2] - l.hip[2]] as const,
});
const FRONT_JOINTS = joints(FRONT);
const REAR_JOINTS = joints(REAR);
const STEP = 1.1;
const STANCE = 0.34;
/** Where in the cycle the body is lowest: midway through the stand of the first pair. */
const LOWEST = STANCE / 2 + 0.04;
/** Bites a second at the crystal, and the share of a bite until the hooks meet it. */
const BITES = 1.35;
const BITE_AT = 0.15;
/** Steps a second when it turns on the spot. */
const PIVOT = 4.5;

/** A number of its own in 0..1 for each trait `k`, so that no two in a row of workers stand alike. */
const trait = (seed: number, k: number): number => { const v = seed * (17.3 + k * 5.9) + k * 0.41; return v - Math.floor(v); };

/**
 * Tiles a foot is ahead of its place, and how high it is (0..1) in `lifted`. Unlike `footAhead` it leaves and meets the ground already
 * moving with it, so that nothing skims in at this speed.
 */
let lifted = 0;
function skip(cycle: number): number {
  const t = cycle - Math.floor(cycle);
  const half = (STEP * STANCE) / 2;
  if (t < STANCE) { lifted = 0; return half - t * STEP; }
  const u = (t - STANCE) / (1 - STANCE);
  lifted = Math.sin(u * Math.PI) ** 0.7;
  return half * (6 * u * u - 4 * u * u * u - 1) - 0.8 * STEP * (1 - STANCE) * u * (1 - u) * (1 - 2 * u);
}

/** Swarm worker: a stout, big-eyed digger that scuttles under humming wings and quarries with hooked mandibles. */
export function drone(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.25, 0])
    .part('abdomen', [0, 0.27, -0.09], 'body')
    .part('sting', [0, 0.31, -0.27], 'abdomen')
    .part('head', [0, 0.25, 0.15], 'body')
    .part('mandL', [0.062, 0.222, 0.225], 'head')
    .part('mandR', [-0.062, 0.222, 0.225], 'head')
    .part('lids', [0, 0.256, 0.266], 'head')
    .part('palps', [0, 0.2, 0.285], 'head')
    .part('wingL', [0.075, 0.355, 0.02], 'body')
    .part('wingR', [-0.075, 0.355, 0.02], 'body')
    .part('ore', [0, 0.2, 0.39], 'head')
    .part('gas', [0, 0.2, 0.38], 'head')
    .part('chip', [0, 0.16, 0.6]);
  mound(b, 0.29, 0.07);
  trunk(b);
  head(b);
  for (const side of [1, -1] as const) {
    mandible(b, side);
    wing(b, side);
  }
  for (const l of LEGS) diggerLeg(b, l);
  cargo(b);
  return b.build({ height: 0.5, radius: 0.38, strikeReach: 0.56, muzzles: [{ part: 'head', at: [0, 0.2, 0.45] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const calm = (1 - s.move) * (1 - s.combat) * (1 - s.work) * (1 - Math.min(1, Math.abs(s.turn))) * awake;
    const own = s.seed * 6;
    const breathe = Math.sin(s.time * 3.1 + own);
    const carrying = s.cargo > 0 ? 1 : 0;

    // Quarrying: rears up with spread wings, chops both hooks into the crystal, wrenches a piece loose and pulls free
    const cycle = s.time * BITES + s.seed * 7;
    const f = cycle - Math.floor(cycle);
    const dig = s.work * awake;
    const jab = dig * (f < BITE_AT ? (f / BITE_AT) ** 2 : 1 - smooth((f - 0.36) / 0.26));
    const wrench = dig * (f > BITE_AT && f < 0.44 ? Math.sin(((f - BITE_AT) / 0.29) * Math.PI * 3) * (1 - (f - BITE_AT) / 0.29) : 0);
    const draw = dig * (f < BITE_AT ? 1 - (f / BITE_AT) ** 2 : smooth((f - 0.5) / 0.34));

    const back = coil(s) * awake;
    const hit = blow(s, 0.3) * awake;

    // How this one likes to stand
    const stood = calm * (s.death > 0 ? 0 : 1);
    const slant = trait(s.seed, 0) - 0.5;
    const low = trait(s.seed, 1) - 0.5;
    const loose = trait(s.seed, 2);

    // Skips from one pair of feet to the other, two bounces a cycle, borne up by the wings. A load makes it ride low and lean back
    const at = s.stride / STEP + s.seed;
    const beat = at * Math.PI * 2;
    const bounce = -Math.cos((at - LOWEST) * Math.PI * 4);
    const sway = Math.sin(beat + 0.3);
    p.body.y = ((0.012 + bounce * 0.02 - carrying * 0.014) * s.move + breathe * 0.005 * (1 - s.move) - jab * 0.03 + draw * 0.03 - back * 0.03 + hit * 0.015 + low * 0.03 * stood) * awake;
    p.body.z = jab * 0.17 - draw * 0.09 - back * 0.045 + hit * 0.075;
    p.body.rx = (0.1 + Math.sin((at - LOWEST) * Math.PI * 4) * 0.05) * s.move - carrying * 0.12 + jab * 0.2 - draw * 0.34 - back * 0.14 + hit * 0.05 + low * 0.12 * stood;
    p.body.ry = wrench * 0.12 + Math.sin(s.time * 0.7 + own) * 0.06 * calm + slant * 0.6 * stood;

    // Idle habits: looks about, cleans a mandible with a front claw, shakes out its wings
    const mood = (s.time * 0.13 + s.seed * 3.7) % 1;
    const clean = calm * smooth(mood * 9) * smooth((0.42 - mood) * 9);
    const rub = Math.sin(s.time * 11 + own);
    const shake = calm * smooth((mood - 0.62) * 14) * smooth((0.8 - mood) * 14);
    const tidy = Math.floor(s.time * 0.13 + s.seed * 3.7) % 2 === 0 ? 1 : -1;
    const glance = Math.sin(s.time * 0.9 + s.seed * 9);
    p.body.rz = (sway * 0.045 - s.turn * 0.035) * s.move + wrench * 0.05 + clean * tidy * 0.07;
    p.head.rx = -p.body.rx * 0.7 + breathe * 0.02 + 0.03 * bounce * s.move + jab * 0.2 - draw * 0.1 - back * 0.22 + hit * 0.1 + clean * (0.2 + rub * 0.03) - carrying * 0.1;
    p.head.ry = glance ** 3 * 0.45 * calm * (1 - clean) + clean * tidy * 0.28 - sway * 0.05 * s.move + s.turn * 0.06 * s.move + wrench * 0.22;
    p.head.rz = Math.sin(s.time * 0.6 + own) * 0.14 * calm + clean * tidy * 0.18 + wrench * 0.16;
    p.head.z = hit * 0.025 + jab * 0.03;

    // Mandibles: open on the draw, meet at the bite
    const nibble = Math.max(0, Math.sin(s.time * 1.7 + s.seed * 5)) * 0.1 + Math.max(0, Math.sin(s.time * 9)) * 0.06 * Math.max(0, glance);
    const open = carrying ? 0.2 + Math.sin(beat * 2) * 0.015 * s.move
      : 0.04 + loose * 0.22 * stood + nibble * (1 - dig) * (1 - s.combat) + dig * 0.12 + draw * 0.55 - jab * 0.28 + back * 0.62 - hit * 0.24;
    p.mandL.ry = open + clean * (tidy > 0 ? 0.25 + rub * 0.05 : 0) + wrench * 0.06;
    p.mandR.ry = -open - clean * (tidy < 0 ? 0.25 + rub * 0.05 : 0) + wrench * 0.06;
    p.mandL.rx = p.mandR.rx = -back * 0.12 + jab * 0.1;
    // A blink now and then, wide open in a fight, half shut while it cleans itself
    const wink = Math.max(0, Math.sin(s.time * 0.83 + own) * Math.sin(s.time * 0.31 + own * 2) - 0.9) * 10;
    p.lids.rx = Math.min(0.7, -0.62 + wink * 2 + clean * 0.45 + jab * 0.6) - 0.2 * s.combat;
    p.palps.rx = Math.sin(s.time * 8 + own) * 0.22 * (0.3 + dig + clean + 0.4 * calm);
    p.palps.ry = Math.sin(s.time * 6.1 + own) * 0.16;

    // Abdomen: heavy, so it follows late, and pumps while it works
    p.abdomen.rx = -0.05 * breathe - 0.1 * s.move + Math.sin(beat * 2 - 0.9) * 0.05 * s.move - jab * 0.16 + draw * 0.1 + back * 0.2 - hit * 0.2;
    p.abdomen.ry = Math.sin(s.time * 1.9 + s.seed * 4) * 0.1 * calm - Math.sin(beat - 0.9) * 0.1 * s.move - s.turn * 0.07 - wrench * 0.18 + shake * Math.sin(s.time * 21) * 0.14;
    const pump = 1 + 0.02 * breathe + 0.035 * jab;
    p.abdomen.sx = p.abdomen.sy = pump;
    p.sting.rx = p.abdomen.rx * 1.6 + breathe * 0.05 + back * 0.3 - hit * 0.3;
    p.sting.ry = p.abdomen.ry * 1.3 + slant * 0.5 * stood;
    p.abdomen.ry += low * 0.3 * stood;
    p.abdomen.rx += carrying * 0.1;

    // Wings: folded over the back at rest, half open and humming on the move
    const hum = Math.min(1, s.move * 1.2) * awake;
    const flick = Math.max(shake, draw, hit * 0.7, back * 0.5);
    const whirr = Math.sin(s.time * 74) * (0.2 * hum + 0.16 * shake + 0.05 * dig);
    const fold = 0.92 - 0.62 * hum - 0.5 * flick + 0.42 * s.alt;
    // At rest each carries its wings its own way, one a little wider than the other
    p.wingL.ry = fold - (loose - 0.3) * 0.4 * stood + slant * 0.4 * stood; p.wingR.ry = -fold + (loose - 0.3) * 0.4 * stood + slant * 0.4 * stood;
    p.wingL.rz = whirr + 0.12 * hum + 0.2 * flick - 0.2 * (1 - hum) - 0.3 * s.alt;
    p.wingR.rz = -p.wingL.rz;
    p.wingL.rx = p.wingR.rx = -0.12 * hum + Math.cos(s.time * 74) * 0.08 * hum;

    const walking = Math.min(1, s.move * 1.6);
    // On the spot it skitters round: feet are set down ahead of the turn and left behind by it
    const pivot = Math.min(1, Math.abs(s.turn)) * (1 - walking) * awake;
    const twirl = s.time * PIVOT;
    const swivel = s.turn * (0.75 / PIVOT) * pivot;
    const sin = Math.sin(p.body.rx);
    for (const leg of LEGS) {
      const j = leg.front ? FRONT_JOINTS : REAR_JOINTS;
      const reach = skip(at + leg.offset);
      const swing = lifted;
      // Set a little apart by each in its own way; the hind feet land further under the body
      const placed = (trait(s.seed, leg.offset * 10 + 3) - 0.5) * 0.09 * stood + (leg.front ? 0.01 : 0.045) * walking;
      const ahead = reach * walking + placed - p.body.z;
      const lift = swing * 0.085 * walking + footLift(twirl, 1, leg.offset, 0.5) ** 0.55 * 0.045 * pivot;
      const [upper, lower, paw] = [p[leg.upper], p[leg.lower], p[leg.paw]];
      stepLeg(upper, lower, j.knee, j.foot, ahead, lift - p.body.y + j.z * sin - leg.side * 0.083 * p.body.rz);
      // The body may roll and sway over planted feet; the claws lie flat and droop while the leg swings
      upper.rx -= p.body.rx; upper.ry = -p.body.ry + footAhead(twirl, 1, leg.offset, 0.5) * 2 * swivel; upper.rz = -p.body.rz;
      paw.rx = -p.body.rx - upper.rx - lower.rx + swing * swing * 0.15 * walking;
      if (!leg.front) continue;
      // Front claws: rake the rock in turn, wipe the mandible, brace for the bite
      // They reach up with the body, then grip the rock beside the hooks and push it away
      const rake = draw * 1.1 - jab * (0.7 - leg.side * wrench * 0.4);
      const wipe = tidy === leg.side ? clean : 0;
      raise(upper, lower, leg.side, dig * 0.92, -1.0 - rake * 0.42, 0.12 + rake * 0.52, 0.42);
      raise(upper, lower, leg.side, wipe, -0.92 + rub * 0.1, -0.04 + rub * 0.26, 0.42);
      raise(upper, lower, leg.side, Math.max(back, hit) * 0.75, -0.9 * back - 0.55 * hit, 0.7 * back - 0.25 * hit, 0.12);
      paw.rx *= 1 - Math.max(dig, wipe, back, hit);
    }

    showCargo(p.ore, s.cargo === 1 ? 1 : 0);
    const slosh = Math.sin(s.time * 7 + own) * 0.05 + bounce * 0.05 * s.move;
    showCargo(p.gas, s.cargo === 2 ? 1 : 0);
    if (s.cargo === 2) { p.gas.sx = p.gas.sz = 1.25 * (1 + slosh); p.gas.sy = 1.25 * (1 - slosh); p.gas.y = 0.035; p.gas.z = 0.03; p.gas.rz = sway * 0.12 * s.move; }
    splinter(p.chip, s, f, dig);

    burrow(p, p.body, s.alt, s.time, 0.31);
    if (s.alt > 0) {
      // Only the back and a pair of watchful eyes stay above the soil
      p.head.rx -= 0.34 * s.alt;
      p.abdomen.rx -= 0.28 * s.alt; p.sting.rx -= 0.5 * s.alt;
      p.mandL.rx += 0.95 * s.alt; p.mandR.rx += 0.95 * s.alt;
      p.wingL.rx = p.wingR.rx = 0.12 * s.alt;
      for (const leg of LEGS) p[leg.upper].rz = -leg.side * 0.65 * s.alt;
    }
    if (s.death > 0) die(p, s);
  });
}

function showCargo(part: PartPose, size: number): void { part.sx = part.sy = part.sz = size; }

/** Blend a front leg from its step into a raised pose. */
function raise(upper: PartPose, lower: PartPose, side: number, amount: number, hip: number, knee: number, inward: number): void {
  if (amount <= 0) return;
  upper.rx += (hip - upper.rx) * amount;
  lower.rx += (knee - lower.rx) * amount;
  upper.ry += (-side * inward - upper.ry) * amount;
}

/** A shard that jumps off the crystal each time the mandibles wrench. */
function splinter(chip: PartPose, s: AnimState, f: number, dig: number): void {
  const t = (f - BITE_AT) / 0.5;
  const size = dig > 0.5 && t > 0 && t < 1 ? 1 - t * 0.35 : 0;
  chip.sx = chip.sy = chip.sz = size;
  if (size === 0) return;
  const way = Math.sin(Math.floor(s.time * BITES + s.seed * 7) * 2.7);
  chip.x = way * 0.3 * t;
  chip.y = 0.09 + 0.85 * t - 1.1 * t * t;
  chip.z = -0.12 * t;
  chip.rx = t * 9; chip.rz = way * t * 7;
}

/** The legs give way at once, it pitches onto its face and rolls over on its back; legs curl up, then drop flat; the wings give one last buzz. */
function die(p: Record<string, PartPose>, s: AnimState): void {
  const drop = smooth(s.death / 0.09);
  const roll = smooth((s.death - 0.07) / 0.36);
  const curl = smooth((s.death - 0.2) / 0.2);
  const flop = smooth((s.death - 0.46) / 0.34);
  const twitch = Math.sin(s.death * 44) * (1 - curl) * roll;
  const way = trait(s.seed, 0) > 0.5 ? 1 : -1;
  p.body.rz = way * (2.75 + 0.3 * trait(s.seed, 1)) * roll;
  p.body.rx = 0.26 * drop - 0.36 * roll;
  p.body.ry = way * (0.25 + 0.5 * trait(s.seed, 2)) * roll;
  p.body.z = 0;
  p.body.y = -0.09 * drop + 0.2 * Math.sin(roll * Math.PI) + 0.045 * roll;
  p.head.rx = 0.25 * drop - 0.5 * curl; p.head.ry = 0.3 * roll * way; p.head.rz = 0;
  p.abdomen.rx = 0.2 * drop - 0.55 * curl + 0.3 * flop; p.abdomen.ry = way * 0.3 * roll; p.sting.rx = -0.6 * curl;
  for (const leg of LEGS) {
    const fore = leg.front ? 1 : -1;
    const [upper, lower, paw] = [p[leg.upper], p[leg.lower], p[leg.paw]];
    upper.rx = upper.rx * (1 - drop) + fore * (0.35 * twitch - 0.35 * curl); upper.ry = 0;
    upper.rz = leg.side * (0.55 * drop - 0.3 * roll + 0.35 * curl + 0.95 * flop);
    lower.rx = lower.rx * (1 - drop) + fore * 0.4 * curl; paw.rx = fore * 0.6 * curl;
    lower.rz = -leg.side * (0.3 * roll + 0.95 * curl + twitch * 0.2 - 0.75 * flop);
  }
  p.mandL.ry = 0.5 * drop - 0.2 * curl; p.mandR.ry = -p.mandL.ry;
  p.lids.rx = 0.95 * curl;
  p.wingL.ry = 0.25; p.wingR.ry = -0.4;
  p.wingL.rz = -0.35 * roll + twitch * 0.25; p.wingR.rz = 0.3 * roll + twitch * 0.25;
  showCargo(p.ore, 0); showCargo(p.gas, 0); showCargo(p.chip, 0);
}

/** Brown shell with a team-coloured saddle and a worn, pale edge. */
const shellPaint = (seed: number, crest = 0.6, coat = CREST) => (u: number, v: number, rim: number): Surface => {
  const fibre = noise3(u * 9 + seed * 5, v * 1.3, seed) * 0.6 + noise3(u * 22, v * 2.6, seed + 4) * 0.4;
  const base = tone(SHELL, SHELL_DARK, 0.45 - v * 0.7 - fibre * 0.6 + Math.abs(u) * 0.2);
  const saddle = tone(base, coat, (crest + fibre * 0.12 - Math.abs(u)) * 7 * smooth(v * 3 + 0.35));
  return tone(saddle, RIM, rim * 0.95 + fibre * 0.35 * rim);
};

/** Thorax and curled abdomen: soft bands beneath, stacked plates above. */
function trunk(b: ModelBuilder): void {
  const thorax = blendAll(0.06,
    ellipsoid(0, 0.26, 0.03, 0.115, 0.092, 0.135), ellipsoid(0, 0.31, 0.05, 0.095, 0.06, 0.11),
    mirrorX(ball(0.082, 0.24, 0.075, 0.05)), mirrorX(ball(0.078, 0.245, -0.065, 0.048)), limb([0, 0.265, 0.08], [0, 0.26, 0.17], 0.08, 0.062));
  const paint = (x: number, y: number, z: number): Surface => {
    const n = noise3(x * 18, y * 18, z * 18) * 0.02;
    const groove = Math.max(0, -Math.sin((z - y * 0.4) * 88)) * 0.35;
    return tone(tone(BELLY, FLESH, (y - 0.19 + n) * 14 + groove), MUSCLE, (y - 0.27 + n) * 12 + (Math.abs(x) - 0.08) * 6);
  };
  const bands = (x: number, y: number, z: number): number => (y < 0.27 ? Math.sin((z - y * 0.4) * 88) * 0.005 : 0) + noise3(x * 26, y * 26, z * 26) * 0.004;
  b.addSculpt('body', sculpt(displace(thorax, bands), { min: [-0.17, 0.12, -0.16], max: [0.17, 0.4, 0.22], cell: 0.0345, paint }));
  const sac = chain([[0, 0.268, -0.08], [0, 0.272, -0.185], [0, 0.32, -0.285]], [0.084, 0.098, 0.05], 0.05);
  b.addSculpt('abdomen', sculpt(displace(sac, (x, y, z) => (Math.abs(Math.sin((z - y * 0.7) * 34)) - 0.5) * 0.011 + noise3(x * 26, y * 26, z * 26) * 0.003), {
    min: [-0.13, 0.13, -0.37], max: [0.13, 0.41, 0.01], cell: 0.0325,
    paint: (x, y, z) => {
      const crease = 1 - Math.abs(Math.sin((z - y * 0.7) * 34));
      return tone(tone(BELLY, FLESH, (y + z * 0.35 - 0.17) * 13 + noise3(x * 22, y * 22, z * 22) * 0.3), MUSCLE, crease ** 4 * 0.9);
    },
  }));

  const PLATES: ReadonlyArray<readonly [part: string, y: number, z: number, pitch: number, half: number, rise: number, length: number, crest: number]> = [
    ['sting', 0.318, -0.262, 0.16, 0.056, 0.052, 0.09, 0.8],
    ['abdomen', 0.298, -0.185, 0.26, 0.086, 0.076, 0.12, 0.8],
    ['abdomen', 0.288, -0.105, 0.12, 0.1, 0.09, 0.125, 0.8],
    ['body', 0.298, -0.01, 0.04, 0.102, 0.09, 0.13, 0.8],
    ['body', 0.298, 0.155, -0.04, 0.122, 0.112, 0.19, 0.8],
  ];
  PLATES.forEach(([part, y, z, pitch, half, rise, length, crest], i) => {
    const big = i === 4;
    b.addSculpt(part, plate({
      width: [half * 0.84, half * 1.12, half * 0.92], height: [rise * 0.72, rise, rise * 1.02], length, wrap: 1.38, keel: rise * 0.13,
      point: length * 0.24, nose: big ? 0.02 : 0, flare: big ? 0.014 : 0.008, thickness: big ? 0.014 : 0.011, ragged: big ? 0.01 : 0.005, relief: 0.0015,
      rings: [big ? 3 : 2, big ? 0.007 : 0.005], seed: i + 1, grid: big ? [12, 9] : [8, 6],
    }, shellPaint(i + 1, crest)), { at: [0, y, z], rot: [pitch, 0, 0] });
  });
  // Short quills where the plates step down
  for (const [part, x, y, z, h] of [['body', 0.052, 0.402, -0.005, 0.05], ['body', 0.05, 0.385, -0.11, 0.042], ['abdomen', 0.044, 0.38, -0.215, 0.036]] as const) {
    b.addSculpt(part, barb([[x, y - 0.012, z], [x * 1.25, y + h * 0.5, z - h * 0.55], [x * 1.3, y + h * 0.85, z - h * 1.3]], 0.0115, HORN_DARK, EDGE, [0, 1, 1]), {}, { mirror: true });
  }
  // Shoulder guards over the leg roots
  for (const [part, at, run, half, length] of [['body', [0.082, 0.292, 0.13], [0.05, -0.03, -0.12], 0.04, 0.1], ['body', [0.09, 0.292, 0.0], [0.03, -0.03, -0.12], 0.036, 0.1]] as const) {
    for (const side of [1, -1]) {
      b.addSculpt(part, plate({ width: [half * 0.7, half, half * 0.6], height: [0.018, 0.026, 0.022], length, wrap: 1.25, keel: 0.006, point: 0.025, flare: 0.012, thickness: 0.009, rings: [2, 0.003], seed: 12, grid: [4, 4] },
        shellPaint(12, 0)), lay([at[0] * side, at[1], at[2]], [run[0] * side, run[1], run[2]], [side, 0.75, 0]));
    }
  }
  b.addSculpt('sting', barb([[0, 0.325, -0.28], [0, 0.335, -0.35], [0, 0.385, -0.405], [0, 0.465, -0.41]], 0.036, SHELL_DARK, RIM, [1, 0, 0], 9, 7));
}

/** Blunt digger's skull with big eyes under a brow plate. */
function head(b: ModelBuilder): void {
  const EYES: ReadonlyArray<readonly [number, number, number, number]> = [[0.073, 0.256, 0.266, 0.025], [0.034, 0.262, 0.303, 0.009], [0.09, 0.256, 0.222, 0.0095]];
  const skull = blendAll(0.026,
    ellipsoid(0, 0.25, 0.2, 0.084, 0.062, 0.085), ellipsoid(0, 0.228, 0.265, 0.05, 0.036, 0.052),
    mirrorX(ball(0.062, 0.222, 0.228, 0.036)), mirrorX(ball(0.066, 0.256, 0.253, 0.026)), mirrorX(limb([0.014, 0.274, 0.288], [0.08, 0.28, 0.225], 0.009, 0.01)),
    mirrorX(limb([0.03, 0.234, 0.297], [0.08, 0.226, 0.258], 0.009, 0.01)), limb([0, 0.25, 0.08], [0, 0.25, 0.16], 0.066, 0.066));
  const face = carve(0.01, displace(skull, (x, y, z) => noise3(x * 44, y * 44, z * 44) * 0.0025), ellipsoid(0, 0.21, 0.315, 0.034, 0.015, 0.034));
  b.addSculpt('head', sculpt(face, {
    min: [-0.12, 0.155, 0.05], max: [0.12, 0.335, 0.345], cell: 0.023,
    paint: (x, y, z) => {
      let near = 1;
      for (const [ex, ey, ez, r] of EYES) near = Math.min(near, Math.hypot(Math.abs(x) - ex, y - ey, z - ez) - r);
      const mouth = clamp01(1.6 - Math.hypot(x / 0.036, (y - 0.21) / 0.017));
      const skin = tone(tone(BELLY, FLESH, (y - 0.2) * 14 + noise3(x * 30, y * 30, z * 30) * 0.4), MUSCLE, (y - 0.275) * 30);
      return tone(skin, MOUTH, Math.max((0.013 - near) * 80, z > 0.27 ? mouth * 1.7 : 0));
    },
  }));
  for (const [x, y, z, r] of EYES) {
    b.addSculpt('head', eye(r), { at: [x, y, z], rot: [-0.25, Math.atan2(x, 0.05 + z - 0.2), 0] }, { mirror: true });
  }
  // Lids over the big pair, on one hinge so that it can blink
  b.addSculpt('lids', painted(new SphereGeometry(0.0285, 9, 3, 0, Math.PI * 2, 0, 1.15), tone(MUSCLE, SHELL, 0.6)), { at: [0.073, 0.256, 0.266], rot: [0.12, 0.25, -0.3] }, { mirror: true });
  // Brow plate with a horned rear edge, cheek guards, teeth
  b.addSculpt('head', plate({
    width: [0.036, 0.083, 0.1], height: [0.016, 0.05, 0.06], length: 0.17, wrap: 1.12, keel: 0.016, nose: 0.022, point: 0.018, flare: 0.022, thickness: 0.012,
    ragged: 0.008, relief: 0.0015, facet: 0.12, rings: [4, 0.008], seed: 7, grid: [12, 8],
  }, shellPaint(7, 0.8, BROW)), { at: [0, 0.287, 0.312], rot: [-0.02, 0, 0] });
  for (const [x, y, z, h] of [[0.045, 0.322, 0.27, 0.02], [0.06, 0.334, 0.228, 0.026], [0.07, 0.342, 0.185, 0.03]] as const) {
    b.addSculpt('head', barb([[x - 0.004, y - 0.012, z], [x + 0.006, y + h * 0.45, z - 0.008], [x + 0.01, y + h * 0.7, z - 0.03]], 0.0125, SHELL_DARK, RIM, [1, 0, 0], 3), {}, { mirror: true });
  }
  b.addSculpt('head', barb([[0.07, 0.31, 0.16], [0.112, 0.345, 0.115], [0.126, 0.385, 0.045]], 0.0195, HORN_DARK, EDGE, [0, 1, 0.4], 6, 7), {}, { mirror: true });
  for (const [x, y, z, dy] of [[0.008, 0.224, 0.315, -0.017], [0.022, 0.222, 0.306, -0.014], [0.015, 0.196, 0.304, 0.014]] as const) {
    b.addSculpt('head', barb([[x, y, z], [x * 0.9, y + dy, z + 0.007]], 0.0058, EDGE, EDGE, [1, 0, 0], 2, 4), {}, { mirror: true });
  }
  // Mouth feelers that pass food and rubble along
  b.addSculpt('palps', sweep([[0.022, 0.198, 0.282], [0.032, 0.182, 0.312], [0.022, 0.158, 0.336]], {
    steps: 6, around: 6, radius: (t) => 0.0088 * (1 - t * 0.55) * (1 + 0.25 * Math.sin(t * 19)), paint: (t) => tone(MOUTH, BELLY, t),
  }), {}, { mirror: true });
}

/** Glossy eye looking down +Z, with a round pupil that makes it look awake. */
function eye(r: number): Sculpt {
  if (skeleton.on) return stubSculpt();
  const rings = r > 0.015 ? 10 : 7;
  const geometry = new SphereGeometry(r, rings + 4, rings).rotateX(Math.PI / 2);
  const at = geometry.getAttribute('position');
  const surfaces: Surface[] = [];
  for (let i = 0; i < at.count; i++) {
    const d = at.getZ(i) < 0 ? 2 : Math.hypot(at.getX(i), at.getY(i)) / r;
    surfaces.push(d < 0.45 ? PUPIL : tone(EYE, EYE_RIM, (d - 0.72) * 4));
  }
  return { geometry, surfaces, occlusion: new Float32Array(at.count).fill(1) };
}

/** Broad quarrying hook on a knuckle of muscle: dark back, worn pale edge, two breaking teeth. */
function mandible(b: ModelBuilder, side: 1 | -1): void {
  const name = side > 0 ? 'mandL' : 'mandR';
  const at = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
  b.addSculpt(name, sweep([at(0.044, 0.224, 0.2), at(0.08, 0.226, 0.226), at(0.112, 0.225, 0.268)], {
    steps: 4, around: 8, radius: (t, a) => (0.032 + 0.008 * Math.sin(t * Math.PI)) * (1 + 0.08 * Math.cos(a * 4)), paint: (t, a) => tone(MUSCLE, FLESH, 0.5 + 0.5 * Math.cos(a * 4) - t * 0.4),
  }));
  // Angle 0 is up; the inside of the hook is at PI/2 on one side and 3 PI/2 on the other
  b.addSculpt(name, sweep([at(0.092, 0.226, 0.238), at(0.143, 0.224, 0.305), at(0.128, 0.208, 0.4), at(0.03, 0.184, 0.478)], {
    steps: 12, around: 9, up: [0, 1, 0.08],
    radius: (t, a) => {
      const inner = -Math.sin(a) * side;
      const swell = t < 0.3 ? 0.036 + 0.02 * smooth(t / 0.3) : 0.056 * (1 - ((t - 0.3) / 0.7) ** 1.7);
      const notch = inner > 0.75 && t > 0.3 && t < 0.92 ? Math.sin(t * 42) * 0.0035 : 0;
      return swell * (0.52 + 0.4 * Math.abs(Math.sin(a)) ** 1.5 + 0.16 * Math.max(0, inner) ** 3) + notch;
    },
    paint: (t, a) => {
      const inner = -Math.sin(a) * side;
      return tone(HOOK, HOOK_EDGE, t * 1.25 - 0.3 + inner * 0.42 + Math.max(0, Math.cos(a)) * 0.16 + noise3(t * 9, a * 2, 3) * 0.2);
    },
  }));
  b.addSculpt(name, plate({ width: [0.026, 0.04, 0.026], height: [0.012, 0.02, 0.016], length: 0.085, wrap: 1.4, keel: 0.006, point: 0.02, flare: 0, thickness: 0.009, rings: [2, 0.003], seed: 5, grid: [4, 4] }, shellPaint(5, 0.45)),
    lay(at(0.08, 0.238, 0.222), [0.06 * side, 0.004, 0.075], [0.15 * side, 1, 0]));
  for (const [x, y, z, r] of [[0.112, 0.215, 0.345, 0.0165], [0.094, 0.203, 0.395, 0.0125]] as const) {
    b.addSculpt(name, barb([at(x, y, z), at(x - 0.028, y - 0.003, z + 0.006), at(x - 0.052, y - 0.007, z + 0.018)], r, HOOK, HOOK_EDGE, [0, 1, 0], 4, 6));
  }
}

/** Chord of a wing pane: narrow at the hinge, broad past the middle, rounded off at the tip. */
function span(chord: number, t: number): number { return chord * Math.sin((0.06 + 0.925 * t ** 1.35) * Math.PI) ** 0.62; }

/** Two veined wings on one hinge, like a bee's: a long front one and a short one tucked behind it. */
function wing(b: ModelBuilder, side: 1 | -1): void {
  const name = side > 0 ? 'wingL' : 'wingR';
  const flip = side < 0 ? { scale: [-1, 1, 1] as const } : {};
  const pane = (root: Vec3, tip: Vec3, chord: number, lift: number, seed: number): void => {
    const ALONG = 7;
    const VEINS = [0, 0.26, 0.31, 0.36, 0.62, 0.67, 0.72, 1];
    const [dx, dy, dz] = [tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]];
    const flat = Math.hypot(dx, dz);
    const [ax, az] = [dz / flat, -dx / flat];
    const positions: number[] = [];
    const surfaces: Surface[] = [];
    const indices: number[] = [];
    for (const face of [1, -1]) {
      const base = positions.length / 3;
      for (let i = 0; i <= ALONG; i++) {
        const t = i / ALONG;
        const width = span(chord, t);
        VEINS.forEach((v, k) => {
          const vein = k === 2 || k === 5;
          const hem = v > 0.8 ? 1 - 0.09 * Math.max(0, noise3(t * 8, seed, 3)) : 1;
          const c = (v * hem - 0.22) * width;
          const bow = Math.sin(t * Math.PI) * lift - v * v * 0.02 * t + (vein ? 0.004 : 0) + noise3(t * 6, v * 5, seed) * 0.003;
          positions.push(root[0] + dx * t + ax * c, root[1] + dy * t + bow + face * 0.0028, root[2] + dz * t + az * c);
          const pale = tone(WING, WING_EDGE, 0.5 - t * 1.3 + Math.max(0, v - 0.75) * 2.2 + noise3(t * 5, v * 4, seed + 2) * 0.35);
          surfaces.push(vein || k === 0 ? tone(pale, WING_EDGE, 0.8 - t * 0.3) : pale);
        });
      }
      const row = VEINS.length;
      for (let i = 0; i < ALONG; i++) for (let k = 0; k < row - 1; k++) {
        const a = base + i * row + k;
        if (face > 0) indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
        else indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    }
    b.addSculpt(name, finish(positions, indices, surfaces), flip);
    // Leading edge: a horny spar with a knuckle
    const edge = (t: number, up: number): Vec3 => {
      const width = span(chord, t);
      return [root[0] + dx * t - ax * 0.22 * width, root[1] + dy * t + Math.sin(t * Math.PI) * lift + up, root[2] + dz * t - az * 0.22 * width];
    };
    b.addSculpt(name, sweep([edge(0, 0), edge(0.25, 0.004), edge(0.5, 0.003), edge(0.78, 0.001), edge(1, 0)], {
      steps: 8, around: 5, up: [0, 1, 0], radius: (t) => (0.0125 - 0.0095 * t) * (1 + 0.45 * Math.exp(-(((t - 0.42) / 0.05) ** 2))), paint: (t) => tone(VEIN, RIM, t * 0.5),
    }), flip);
  };
  pane([0.07, 0.352, 0.045], [0.37, 0.455, -0.005], 0.17, 0.02, 1);
  pane([0.07, 0.346, -0.01], [0.275, 0.4, -0.11], 0.125, 0.014, 6);
  b.addSculpt(name, sculpt(blendAll(0.02, ellipsoid(0.074, 0.348, 0.018, 0.03, 0.022, 0.044)), { min: [0.03, 0.31, -0.04], max: [0.12, 0.385, 0.075], cell: 0.018, paint: MUSCLE }), flip);
}

/** Stout leg: muscled thigh under a guard, horned knee, plated shin and claws. The front pair ends in digging hooks. */
function diggerLeg(b: ModelBuilder, l: Limb): void {
  const shape = l.front ? FRONT : REAR;
  const { side } = l;
  const at = ([x, y, z]: Vec3, dx = 0, dy = 0, dz = 0): Vec3 => [(x + dx) * side, y + dy, z + dz];
  const { hip, knee, foot } = shape;
  const way = l.front ? 1 : -1;
  b.part(l.upper, at(hip), 'body').part(l.lower, at(knee), l.upper).part(l.paw, at(foot), l.lower);
  const mid: Vec3 = [(hip[0] + knee[0]) / 2, (hip[1] + knee[1]) / 2 + 0.012, (hip[2] + knee[2]) / 2];
  b.addSculpt(l.upper, sweep([at(hip, -0.015), at(mid), at(knee), at(knee, 0.012, -0.018, 0)], {
    steps: 6, around: 7, up: [0, 1, 0.1],
    radius: (t, a) => (0.041 - 0.014 * t + 0.008 * Math.sin(Math.min(1, t * 1.3) * Math.PI)) * (t > 0.86 ? 1 - ((t - 0.86) / 0.14) ** 2 * 0.7 : 1) * (1 + 0.07 * Math.cos(a * 4)),
    paint: (t, a) => tone(tone(FLESH, MUSCLE, 0.45 + 0.55 * Math.cos(a * 4)), SHELL_DARK, t * 2.4 - 1.5),
  }));
  b.addSculpt(l.upper, plate({ width: [0.017, 0.04, 0.026], height: [0.008, 0.03, 0.026], length: 0.115, wrap: 1.35, keel: 0.007, nose: 0.02, point: 0.028, flare: 0.006, thickness: 0.01, rings: [2, 0.004], seed: l.offset * 10 + 20, grid: [8, 4] },
    shellPaint(l.offset * 10 + 20, 0.5)), lay(at(hip, 0.016, 0.014, 0.012 * way), [(knee[0] - hip[0]) * side, knee[1] - hip[1], knee[2] - hip[2]], [side * -0.2, 1, 0]));
  b.addSculpt(l.upper, barb([at(knee, -0.008, 0.012, -0.004 * way), at(knee, 0.02, 0.044, 0.008 * way), at(knee, 0.03, 0.084, -0.012 * way)], 0.02, HORN_DARK, EDGE, [side, 0, 0.3], 5, 6));
  // Shin: swells under the knee, waists, then flares over the foot
  const shin: Vec3 = [knee[0] + (foot[0] - knee[0]) * 0.5 + 0.022, (knee[1] + foot[1]) / 2 + 0.01, (knee[2] + foot[2]) / 2 + 0.02 * way];
  b.addSculpt(l.lower, sweep([at(knee, -0.004, 0.02), at(knee, 0.01, -0.03, 0.004 * way), at(shin), at(foot, 0, 0.05), at(foot)], {
    steps: 9, around: 7, up: [0, 0, way],
    radius: (t, a) => (t < 0.08 ? 0.016 + t * 0.15 : 0.029 * (1 - t * 0.5)) * (1 + 0.16 * Math.exp(-(((t - 0.22) / 0.1) ** 2)) + 0.3 * Math.exp(-(((t - 0.8) / 0.06) ** 2))) * (1 + 0.14 * Math.max(0, Math.cos(a)) ** 2),
    paint: (t, a) => tone(tone(SHELL, SHELL_DARK, 0.2 + t * 0.6 - Math.cos(a) * 0.3), RIM, Math.exp(-(((t - 0.8) / 0.05) ** 2)) * 0.8 + (Math.cos(a) - 0.6) * 0.5),
  }));
  b.addSculpt(l.lower, plate({ width: [0.018, 0.029, 0.015], height: [0.012, 0.018, 0.012], length: 0.115, wrap: 1.4, keel: 0.006, point: 0.02, flare: 0.003, thickness: 0.008, rings: [2, 0.003], seed: l.offset * 10 + 30, grid: [4, 4] }, shellPaint(l.offset * 10 + 30, 0)),
    lay(at(knee, 0.012, -0.012, 0.006 * way), [(shin[0] - knee[0] + 0.012) * side, -0.13, shin[2] - knee[2]], [side * 0.8, 0.25, way * 0.7]));
  b.addSculpt(l.lower, barb([at(shin, 0, 0, -0.012 * way), at(shin, 0.006, 0.006, -0.036 * way), at(shin, 0.008, 0.028, -0.054 * way)], 0.011, HORN_DARK, EDGE, [side, 0, 0]));
  // Claws: hooks that dig in front, splayed toes behind
  const toes: ReadonlyArray<readonly [turn: number, reach: number, thick: number]> = l.front ? [[-0.35, 0.078, 0.0135], [0.28, 0.088, 0.0145], [0.95, 0.06, 0.0115]] : [[0.4, 0.062, 0.012], [1.35, 0.064, 0.012], [2.5, 0.052, 0.0105]];
  for (const [turn, reach, thick] of toes) {
    const dx = Math.sin(turn) * reach;
    const dz = Math.cos(turn) * reach;
    b.addSculpt(l.paw, barb([at(foot, 0, 0.012), at(foot, dx * 0.45, 0.024, dz * 0.45), at(foot, dx * 0.85, 0.008, dz * 0.85), at(foot, dx, -0.012, dz)], thick, HORN_DARK, TOE, [side * dz, 0, -dx], 4, 4));
  }
}

/** What it brings home: a broken-off crystal or a sac of gas, held up between the mandibles. */
function cargo(b: ModelBuilder): void {
  const ice: Surface = { color: 0x4aa8ff, metal: 0.05, rough: 0.12, glow: 0.45, detail: Detail.Glass };
  const deep: Surface = { ...ice, color: 0x2a6fd8, glow: 0.35 };
  const shards: ReadonlyArray<readonly [Vec3, number, Vec3, Vec3, Surface]> = [
    [[0, 0.255, 0.42], 0.094, [0.8, 1.7, 0.8], [0.35, 0.4, 0.2], ice], [[0.068, 0.23, 0.405], 0.064, [0.75, 1.65, 0.75], [0.1, 0.2, -0.75], deep],
    [[-0.068, 0.225, 0.43], 0.062, [0.75, 1.6, 0.75], [0.5, 0.9, 0.65], ice], [[0.012, 0.225, 0.49], 0.047, [0.7, 1.7, 0.7], [1.1, 0.3, 0.1], deep],
  ];
  for (const [at, r, scale, rot, s] of shards) b.add('ore', gem(r), s, { at, scale, rot });
  b.add('chip', gem(0.03), ice, { at: [0, 0.16, 0.6], scale: [0.7, 1.5, 0.7] });
  // Gas: a stretched caul with light in it, laced with sinew that follows every bulge
  const caul: Surface = { color: 0x1c7038, metal: 0, rough: 0.2, glow: 0.12, detail: Detail.Fluid };
  const lit: Surface = { ...caul, color: 0x7fd048, glow: 0.35 };
  const sac = blendAll(0.045, ball(0, 0.205, 0.385, 0.066), ball(0.045, 0.235, 0.405, 0.036), ball(-0.042, 0.182, 0.4, 0.04), ball(-0.02, 0.258, 0.375, 0.03));
  const skin = (dx: number, dy: number, dz: number): number => {
    let r = 0.03;
    while (r < 0.16 && sac(dx * r, 0.207 + dy * r, 0.387 + dz * r) < 0) r += 0.002;
    return r;
  };
  b.addSculpt('gas', sculpt(sac, { min: [-0.12, 0.1, 0.27], max: [0.12, 0.32, 0.5], cell: 0.031, paint: (x, y, z) => tone(caul, lit, 0.55 + noise3(x * 20, y * 20, z * 20) * 0.9 - (y - 0.2) * 4) }));
  for (const turn of [0.3, 1.35, 2.4]) {
    const ring = Array.from({ length: 11 }, (_, i): Vec3 => {
      const a = (i / 10) * Math.PI * 2;
      const [dx, dy, dz] = [Math.cos(turn) * Math.cos(a), Math.sin(a), Math.sin(turn) * Math.cos(a)];
      const r = skin(dx, dy, dz) + 0.002;
      return [dx * r, 0.207 + dy * r, 0.387 + dz * r];
    });
    b.addSculpt('gas', sweep(ring, { steps: 10, around: 3, up: [Math.sin(turn), 0, -Math.cos(turn)], radius: () => 0.0055, paint: () => MOUTH }));
  }
}
