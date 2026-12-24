import { clamp01, ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { FlyerBuilder } from '../../zerg/flyerKit';
import {
  addRoots, addTentacle, along, beat, blink, breath, collapse, cord, drum, eyelid, glance, glowPair, growBody, grown, gulp, mix, polar, pool, sac, scale, sheathed,
  spikePaint, squarish, step, sway, turnAbout, tusk, Z, type Glow,
} from './shared';

/**
 * The hive cluster: one organ in three ages. A tent of wet hide hangs between five banded birth canals that
 * run from the crowned maw at the top down to open mouths at the ground. Great tusks stand in sockets
 * between them. The second age raises the crown, seats the tusks on armour and swells a great closed bud behind
 * the crown, red petals around a point of ivory; the last lifts the tusks on pillars, and what the bud held has
 * become one towering spine.
 *
 * One swallow after another runs through the whole body: the maw closes, the hide swells from the crown to the hem and a
 * bulge slides down every canal until its mouth gapes.
 */
interface Age {
  height: number;
  /** Height of the maw's rim. */
  summit: number;
  /** Tiers of armour under each tusk, tusk length and thickness. */
  tiers: number;
  tusk: number;
  girth: number;
  /** Teeth down the outer edge of a tusk. */
  barbs: number;
  /** Length of the crown claws. */
  crown: number;
}

const AGES: ReadonlyArray<Age> = [
  { height: 2.1, summit: 1.42, tiers: 0, tusk: 1.12, girth: 0.23, barbs: 2, crown: 0.56 },
  { height: 3.4, summit: 1.82, tiers: 1, tusk: 1.42, girth: 0.25, barbs: 4, crown: 0.78 },
  { height: 3.9, summit: 1.98, tiers: 3, tusk: 1.8, girth: 0.28, barbs: 4, crown: 0.82 },
];

/** Bearings of the birth canals and of the tusks between them. */
const CANALS = [0, 1.24, -1.24, 2.45, -2.45] as const;
const TUSKS = [0.66, -0.66, 1.84, -1.84] as const;
const CLAWS = [0, 1.05, -1.05, 2.1, -2.1, Math.PI] as const;

const SAC: Glow = { deep: Z.filmVein, hot: tint(Z.filmLit, 0xc0602c, { glow: 0.2 }) };
/** Light that comes up through the skin of a sac while something is on its way. */
const EMBER: Glow = { deep: tint(Z.filmVein, 0x8a2c12, { glow: 0.3 }), hot: tint(Z.filmLit, 0xff8a2a, { glow: 0.9 }) };
const GULLET = glowPair(0x6a0e22, 0xff7a4a, 1.05);

const wrapAngle = (a: number): number => a - Math.round(a / TAU) * TAU;
const gauss = (d: number, w: number): number => Math.exp(-((d / w) ** 2));

/** [bearing, distance, size, hot]: 1 lit sacs, 2 eyes, 0 glands under the hide. */
const GLANDS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.54, 1.22, 0.29, 1], [-0.5, 1.16, 0.26, 1], [1.78, 1.2, 0.27, 1], [-1.78, 1.2, 0.27, 1], [2.95, 1.35, 0.28, 1], [-2.95, 1.6, 0.21, 1],
  [0.6, 0.8, 0.135, 2], [0.86, 0.98, 0.075, 2], [-0.36, 1.68, 0.1, 2], [-1.86, 0.86, 0.11, 2],
  [0.33, 1.62, 0.15, 0], [0.42, 1.95, 0.13, 0], [-0.36, 1.7, 0.16, 0], [-0.33, 2.02, 0.12, 0], [-0.52, 1.88, 0.1, 0], [0.86, 1.3, 0.11, 0],
  [-0.88, 1.36, 0.12, 0], [1.52, 1.75, 0.15, 0], [-1.55, 1.7, 0.14, 0], [2.12, 1.8, 0.15, 0], [-2.1, 1.75, 0.16, 0], [2.8, 1.95, 0.17, 0], [-2.78, 1.9, 0.13, 0], [3.1, 2.1, 0.13, 0],
];

/** Middle line and half widths of the bud, and how far the spine has yet to rise out of it to stand as in the last age. */
const BUD_LINE: ReadonlyArray<Vec3> = [[0, 0.4, -1.24], [0, 1.0, -1.34], [0, 1.7, -1.34], [0, 2.4, -1.2], [0, 2.9, -1.0]];
const BUD_WIDTH = [0.56, 0.76, 0.9, 0.95, 0.88, 0.66, 0.38, 0.23] as const;
const BUD_AT: Vec3 = [0, 0.5, -1.24];
const SUNK = 0.42;

const SACS = GLANDS.filter((g) => g[3] === 1);
/** Strewn about, never in pairs: a building with a face looks like an animal. */
const EYES = GLANDS.filter((g) => g[3] === 2);

const FOOT = 2.24;

function hiveCluster(tier: 0 | 1 | 2): Model {
  const age = AGES[tier];
  const H = age.summit;
  const b = new FlyerBuilder();
  b.part('root').part('skirt', [0, 0.1, 0], 'root').part('waist', [0, 0.1, 0], 'root').part('heave', [0, 0.1, 0], 'root')
    .part('maw', [0, H - 0.15, 0], 'heave').part('gullet', [0, H - 0.4, 0], 'heave').part('canals', [0, 0.2, 0], 'root');
  TUSKS.forEach((a, i) => b.part(TUSK_PARTS[i], polar(a, tuskFoot(a), 0.1), 'root'));

  addHide(b, H, tier);
  addRoots(b, 'root', 16, 2.0, 2.44, 0.085, 3.1, 0.42);
  addMaw(b, H);
  EYES.forEach((eye, i) => addEye(b, H, eye, i));
  CANALS.forEach((a, i) => addCanal(b, a, i, age, tier));
  TUSKS.forEach((a, i) => addTusk(b, a, i, age, tier));
  CLAWS.forEach((a, i) => addClaw(b, a, i, age, tier));
  if (tier < 2) addBud(b, tier);
  if (tier > 0) addSpine(b, tier);
  return b.build({ height: age.height, radius: 2.55 }, (p, s) => live(p, s, tier));
}

/**
 * `work` 0..1 is a Queen's injection ripening: the body swells shut around it and shivers. `cargo` 1..0 is the moment after
 * the larvae burst out. `alt` 0..1 is the change to the next age: a Hatchery swells its bud, the bud of a Lair opens
 * round the rising spine. All stay 0 until the renderer sends them.
 */
function live(p: Poses, s: AnimState, tier: number): void {
  growBody(p.root, s);
  const alive = 1 - smooth(s.death * 2);
  const work = s.busy * alive;
  const ripe = s.work;
  const burst = clamp01(s.cargo);
  const hurt = clamp01((0.6 - s.health) / 0.5);
  const air = breath(s) * alive;
  const pulse = beat(s) * alive;
  const force = (1 + work * 0.9 + burst - hurt * 0.35) * alive;
  const change = tier < 2 ? clamp01(s.alt) * alive : 0;
  const shiver = Math.sin(s.time * 41) * ripe * ripe * (0.4 + 0.6 * smooth(ripe * 6 - 5)) + Math.sin(s.time * 33) * burst * 0.5;

  // The swallow starts at the crown and rolls down to the hem
  const crown = gulp(s, 0.06) * force;
  const waist = gulp(s, 0.2) * force;
  const hem = gulp(s, 0.36) * force;
  p.heave.sy = 1 + air * 0.012 + crown * 0.05 + work * 0.02 + ripe * 0.03 - hurt * 0.09 + change * 0.1;
  p.heave.sx = p.heave.sz = 1 - crown * 0.02 + ripe * 0.03;
  p.heave.rz = shiver * 0.012;
  p.waist.sx = p.waist.sz = 1 + air * 0.005 + waist * 0.04 + work * 0.012 + ripe * 0.045 + shiver * 0.01;
  p.waist.sy = 1 + waist * 0.06 + ripe * 0.09 - hurt * 0.1;
  p.skirt.sx = p.skirt.sz = 1 + hem * 0.022 + ripe * 0.015;
  p.skirt.sy = 1 + hem * 0.22 + ripe * 0.12;

  // The lips of the maw purse as they swallow and gape while something is being born
  p.maw.sx = p.maw.sz = 1 - 0.04 * air - 0.14 * crown / (1 + work) + work * 0.16 - ripe * 0.2 + burst * 0.2;
  p.maw.sy = 1 + 0.1 * air + work * 0.12;
  p.gullet.y = air * 0.02 + work * 0.15 + pulse * 0.05 - crown * 0.05;
  p.gullet.ry = s.time * 0.1;
  scale(p.gullet, (1 + pulse * 0.05 + work * 0.08) * grown(s.build, 0.15, 0.7) * (0.25 + 0.75 * alive));

  for (let i = 0; i < SACS.length; i++) {
    // Sacs fill as the swallow passes them; whatever lies curled inside turns over
    const pod = p[SAC_PARTS[i]];
    const fill = gulp(s, 0.26 + (i % 3) * 0.05);
    const size = (1 + fill * 0.06 * force + pulse * 0.02 + work * 0.16 + ripe * 0.26 - burst * 0.3 - hurt * 0.12 + shiver * 0.03) * grown(s.build, 0.05 + (i % 3) * 0.08, 0.6 + (i % 3) * 0.08);
    pod.sx = pod.sz = size;
    pod.sy = size * (1 + 0.05 * sway(s, 1.1, 2.4, i) - s.death * 0.75);
    // The bright skin lies under the dark one and swells through it
    const lit = clamp01(work + ripe + burst);
    scale(p[EMBER_PARTS[i]], 0.93 + 0.09 * lit + pulse * 0.012 * lit);
    if (i >= BROODS) continue;
    const brood = p[BROOD_PARTS[i]];
    const kick = Math.max(0, sway(s, 0.8, 2.6, i * 2.1) - 0.6) * 2.5 * alive;
    brood.ry = sway(s, 0.5, 1.5, i * 1.7) * 0.3 * alive;
    brood.rx = sway(s, 0.37, 1.2, i * 2.3) * 0.2 * alive + kick * 0.16;
    scale(brood, 1 + 0.03 * lit + kick * 0.06);
  }

  const canals = grown(s.build, 0.1, 0.65);
  p.canals.sy = canals * (1 + pulse * 0.006 - hurt * 0.06);
  p.canals.sx = p.canals.sz = 0.6 + 0.4 * canals;
  for (let i = 0; i < CANALS.length; i++) {
    // A bulge slides down the canal, and its mouth gapes when it arrives
    const late = i * 0.045;
    for (let k = 0; k < RINGS; k++) {
      scale(p[RING_PARTS[i][k]], 1 + gulp(s, 0.24 + late + k * 0.12, 0.3) * (0.12 * force + 0.02 * work) + ripe * 0.06 + shiver * 0.02);
    }
    const gape = gulp(s, 0.6 + late, 0.36) * force;
    const mouth = p[MOUTHS[i]];
    mouth.sx = 1 + gape * 0.1 + work * 0.04 - ripe * 0.24 + burst * 0.4;
    mouth.sy = 1 + gape * 0.13 + work * 0.05 + air * 0.02 - ripe * 0.24 + burst * 0.4;
    mouth.sz = 1 + gape * 0.03;
    if (i >= THROATS) continue;
    scale(p[THROAT_PARTS[i]], Math.max(0.05, (0.35 + work * 0.6 + ripe * 0.3 + gape * 0.12 + pulse * 0.04) * alive) * grown(s.build, 0.6, 1));
    drip(p[DRIP_PARTS[i]], s, i, alive);
  }

  const crownIsUp = 0.03 * air + 0.05 * pulse * work + work * 0.2 - crown * 0.12 - ripe * 0.22 + burst * 0.5;
  for (let i = 0; i < TUSKS.length; i++) {
    const spur = p[TUSK_PARTS[i]];
    const a = TUSKS[i];
    const g = grown(s.build, 0.3 + (i % 3) * 0.06, 0.86 + (i % 3) * 0.06);
    scale(spur, g * (1 + 0.12 * change));
    const flex = sway(s, 0.7, 1.5, i * 1.3) * (0.018 + work * 0.012) * alive - hem * 0.02 - (1 - g) * 0.5 - s.death * (0.4 + (i % 2) * 0.25) - hurt * 0.05 * (i % 2) + ripe * 0.05 + shiver * 0.015;
    // Positive leans in over the body
    turnAbout(spur, Math.cos(a), 0, -Math.sin(a), -flex);
  }
  for (let i = 0; i < CLAWS.length; i++) {
    const claw = p[CLAW_PARTS[i]];
    const a = CLAWS[i];
    const g = grown(s.build, 0.5 + (i % 3) * 0.06, 0.88 + (i % 3) * 0.06);
    scale(claw, g * (1 + 0.2 * change));
    // The crown opens like fingers as the maw works
    const open = crownIsUp + work * 0.09 * sway(s, 0.9, 2.1, i * 0.9) - (1 - g) * 0.6 + s.death * 0.7 + shiver * 0.03;
    turnAbout(claw, Math.cos(a), 0, -Math.sin(a), open);
  }
  watch(p, s, work, Math.max(s.death > 0 ? 1 : 0, step(1, 0.92, s.build), hurt * 0.55, ripe * 0.6));
  if (tier > 0) {
    const g = grown(s.build, 0.7, 1);
    const reach = 0.22 + work * 0.14;
    for (let i = 0; i < FEELERS; i++) {
      const one = p[FEELER_PARTS[i]];
      const two = p[FEELER_TIPS[i]];
      scale(one, g * alive + 0.02);
      one.ry = sway(s, 0.8, 1.6, i * 2) * reach;
      one.rx = sway(s, 0.9, 1.8, i * 1.3) * reach * 0.5;
      two.ry = sway(s, 1.2, 2.4, i * 2 - 0.9) * reach * 1.8;
      two.rx = sway(s, 1.4, 2.7, i - 0.7) * reach;
    }
  }
  if (tier < 2) {
    // The bud draws breath a little after the crown and shudders as the thing inside it stretches
    const stretch = Math.max(0, sway(s, 0.7, 2.2, 2) - 0.4) * alive;
    const g = tier === 0 ? (change > 0 ? grown(change, 0, 1) : 0.001) : grown(s.build, 0.45, 0.95);
    const open = tier === 1 ? smooth(change) : 0;
    const swell = 1 + sway(s, 1.0, 2.0, -0.8) * 0.018 * alive + gulp(s, 0.1) * 0.05 * force + work * 0.04 + ripe * 0.03;
    p.bud.sx = p.bud.sz = g * (swell + open * 0.12 + s.death * 0.25);
    p.bud.sy = g * (1 + stretch * 0.03 - open * 0.3 - hurt * 0.08 - smooth(s.death * 5) * 0.3);
    p.bud.rx = sway(s, 0.6, 1.1) * 0.018 * alive - smooth(s.death * 2.5) * 0.5 + shiver * 0.02;
    p.bud.rz = sway(s, 0.45, 0.9, 1) * 0.02 * alive + smooth(s.death * 2) * 0.35 + shiver * 0.015;
    if (tier === 1) {
      const { spine, bud } = p;
      spine.y = -SUNK * (1 - open) + stretch * (0.05 + work * 0.07) - (1 - g) * 1.4 - s.death * 0.9;
      spine.rx = bud.rx;
      spine.rz = bud.rz;
      scale(spine, Math.max(0.01, g));
    }
  } else {
    scale(p.spine, grown(s.build, 0.35, 0.9));
    p.spine.rx = sway(s, 0.6, 1.1) * 0.014 * alive + crown * 0.012 - s.death * 0.6 + shiver * 0.01;
    p.spine.rz = sway(s, 0.45, 0.9, 1) * 0.016 * alive;
  }
  collapse(p.root, s);
}

/** The eyes rest on something, jump to the next thing and blink; lids sink when it is hurt and shut when it dies. */
function watch(p: Poses, s: AnimState, work: number, shut: number): void {
  const time = s.time + s.seed * 40;
  for (let i = 0; i < EYES.length; i++) {
    const a = EYES[i][0];
    // All look the same way, so that the building seems to see something
    const ball = p[BALL_PARTS[i]];
    ball.ry = glance(time, 1) * 0.42;
    ball.rx = glance(time, 5) * 0.2 * Math.cos(a);
    ball.rz = -glance(time, 5) * 0.2 * Math.sin(a);
    const lids = Math.max(shut, blink(time, i < 2 ? 0 : i));
    const squint = work * 0.12 * (1 - lids);
    turnAbout(p[LID_UP[i]], Math.cos(a), 0, -Math.sin(a), (lids + squint) * 0.6);
    turnAbout(p[LID_LOW[i]], Math.cos(a), 0, -Math.sin(a), -(lids + squint) * 0.62);
  }
}

/** Slime gathers on the upper lip of a mouth, lets go and falls. */
function drip(p: Poses[string], s: AnimState, i: number, alive: number): void {
  const t = s.time / (3.1 + i * 0.7) + i * 0.4 + s.seed;
  const f = t - Math.floor(t);
  const hang = smooth(f / 0.62);
  const fall = Math.max(0, (f - 0.62) / 0.14);
  const size = f < 0.78 && s.build >= 1 ? alive : 0;
  p.sx = p.sz = size * (0.35 + 0.65 * hang) + 0.001;
  p.sy = size * (0.3 + 1.1 * hang - 0.5 * Math.min(1, fall)) + 0.001;
  p.y = -0.06 * hang - Math.min(1, fall * fall) * 0.42;
}

const FEELERS = 3;
const names = (stem: string, count: number, tail = ''): string[] => Array.from({ length: count }, (_, i) => `${stem}${i}${tail}`);
const MOUTHS = names('mouth', CANALS.length);
/** Joints along each canal that a bulge passes. */
const RINGS = 3;
const RING_AT = [0.92, 1.36, 1.8] as const;
const RING_PARTS = CANALS.map((_, i) => names(`ring${i}_`, RINGS));
/** Mouths that can be seen into. */
const THROATS = 3;
const THROAT_PARTS = names('throat', THROATS);
const DRIP_PARTS = names('drip', THROATS);
const SAC_PARTS = names('sac', SACS.length);
const EMBER_PARTS = names('ember', SACS.length);
/** Sacs whose brood stirs by itself; the last two lie behind the crown. */
const BROODS = 4;
const BROOD_PARTS = names('brood', SACS.length);
const BALL_PARTS = names('eye', EYES.length);
const LID_UP = names('lidUp', EYES.length);
const LID_LOW = names('lidLow', EYES.length);
const TUSK_PARTS = names('tusk', TUSKS.length);
const CLAW_PARTS = names('claw', CLAWS.length);
const FEELER_PARTS = names('feeler', FEELERS);
const FEELER_TIPS = names('feeler', FEELERS, 'b');

/** Share of pale horn on the lip of a plate. The light model keeps little but the lips, so they carry colour as well. */
const RIM = 0.32;
const tuskFoot = (a: number): number => 1.86 * squarish(a, 0.55);
const canalEnd = (a: number): number => FOOT * squarish(a, 0.36);

/** Wet hide stretched over the canals: cords, glands, sockets for the sacs, and puckered lips at the top. */
function addHide(b: FlyerBuilder, H: number, tier: number): void {
  const nearCanal = (a: number, r: number): number => {
    let best = 9;
    for (const c of CANALS) best = Math.min(best, Math.abs(wrapAngle(a - c)));
    return gauss(best * Math.max(0.5, r), 0.3 + r * 0.06);
  };
  // Cords run down the slope, wandering a little; the domain is a cylinder so that it closes
  const cords = (a: number, r: number): number => {
    const bend = a + noise3(Math.cos(a) * 2, Math.sin(a) * 2, r * 1.6) * 0.16;
    return Math.max(cord(Math.cos(bend) * 5.2, Math.sin(bend) * 5.2, r * 0.55, 3.2), 0.75 * cord(Math.cos(bend) * 9 + 4, Math.sin(bend) * 9, r * 1.5, 3.4));
  };
  const gland = (a: number, r: number): { lump: number; rim: number } => {
    let lump = 0;
    let rim = 0;
    for (const [ga, gr, size, hot] of GLANDS) {
      const d = Math.hypot(wrapAngle(a - ga) * r, (r - gr) * 1.15) / size;
      if (d > 2.4) continue;
      if (hot > 0) rim = Math.max(rim, gauss(d - 1.12, 0.3));
      else lump = Math.max(lump, Math.sqrt(Math.max(0, 1 - d * d * 0.8)));
    }
    return { lump, rim };
  };
  // Relief and colour share these; the drum asks for both vertex by vertex
  let ropes = 0;
  let bump = { lump: 0, rim: 0 };
  let folds = 0;
  b.addChain(['root', 'skirt', 'waist', 'heave'], drum([
    [0.12, H - 0.46], [0.36, H - 0.38], [0.43, H - 0.12], [0.55, H], [0.69, H - 0.06], [0.86, H * 0.76], [1.15, H * 0.5], [1.5, H * 0.3], [1.85, 0.27], [2.15, 0.16], [2.33, 0.03], [2.36, -0.08],
  ], {
    around: [106, 94, 96][tier], rows: [36, 32, 32][tier], hollows: 2.2,
    // The hem reaches out in toes between shallow bays
    warp: (a, y) => squarish(a, 0.42 * step(H * 0.8, 0.15, y)) * (1 + step(0.32, 0.02, y) * (noise3(Math.cos(a) * 5, Math.sin(a) * 5, 2) * 0.045 - 0.025)),
    relief: (a, _t, r) => {
      ropes = cords(a, r);
      bump = gland(a, r);
      folds = Math.sin(a * 11 + noise3(a, r * 3, 1));
      const slope = step(0.6, 0.95, r) * step(2.36, 2.2, r);
      return slope * (ropes * (0.11 + 0.08 * step(1.4, 2.1, r)) + nearCanal(a, r) * 0.12 - 0.08 + noise3(Math.cos(a) * 3, Math.sin(a) * 3, r * 2) * 0.06)
        + bump.lump * 0.11 + bump.rim * 0.13 + step(0.78, 0.55, r) * folds * 0.035;
    },
    paint: (a, _t, r, y) => {
      const n = noise3(Math.cos(a) * r * 4, y * 4, Math.sin(a) * r * 4);
      if (r < 0.4) return mix(Z.gut, GULLET.deep, step(H - 0.15, H - 0.35, y));
      const skin = mix(Z.hideDark, Z.hide, step(0.05, 0.65, ropes + n * 0.3));
      const wet = Math.max(step(0.72, 1.1, ropes + n * 0.2) * 0.8, bump.lump * 0.75, bump.rim * 0.6, step(0.72, 0.5, r) * (0.45 + 0.45 * folds));
      return mix(mix(skin, Z.hideWet, wet), S.fleshDark, step(0.2, 0.02, y));
    },
  }), (x, _y, z) => along([3, 3, 2, 1, 0], (Math.hypot(x, z) - 0.55) / 1.75));

  SACS.forEach(([a, r, size], i) => addBrood(b, H, a, r, size, i));
  // Stray thorns push through the hide
  for (const [a, r, l] of [[0.3, 1.02, 0.26], [-0.28, 1.4, 0.24], [0.92, 1.05, 0.22], [-0.95, 1.02, 0.24], [2.0, 1.1, 0.26], [-2.02, 1.2, 0.24], [2.85, 1.0, 0.26], [-2.75, 1.05, 0.24]] as const) {
    const y = hideHeight(H, r);
    b.addSculpt('heave', tusk([[0, y - 0.05, r], [0, y + l * 0.55, r + 0.1], [0, y + l, r + 0.06]], [0.07, 0.05, 0.003], { segments: 6, steps: 5, paint: spikePaint(Z.ivoryDark, Z.ivory, 0.2) }), { rot: [0, a, 0] });
  }
}

/** Lit sac under strands of hide, with the shadow of something curled up behind its skin. */
function addBrood(b: FlyerBuilder, H: number, a: number, r: number, size: number, i: number): void {
  const y = hideHeight(H, r) - size * 0.22;
  const placed = { rot: [0, a, 0] as Vec3 };
  const over = (d: number, turn: number, lift: number): Vec3 => [Math.sin(turn) * size * d, y + size * lift, r + Math.cos(turn) * size * d];
  b.part(SAC_PARTS[i], polar(a, r, y - size * 0.3), 'waist');
  const brood = i < BROODS ? BROOD_PARTS[i] : SAC_PARTS[i];
  if (i < BROODS) b.part(brood, polar(a, r, y), SAC_PARTS[i]);
  b.part(EMBER_PARTS[i], polar(a, r, y), SAC_PARTS[i]);
  b.addSculpt(SAC_PARTS[i], sac([0, y, r], size, SAC, i * 1.7, 1.12, i < 4 ? 13 : 10, 0.95), placed);
  b.addSculpt(EMBER_PARTS[i], sac([0, y, r], size, EMBER, i * 1.7, 1.12, i < 4 ? 13 : 10, 0.95), placed);
  for (let k = 0; k < 3; k++) {
    const turn = 0.5 + k * 1.9 + i;
    b.addSculpt(SAC_PARTS[i], tusk([over(1.3, turn, 0.1), over(0.97, turn + 0.1, 0.5), over(0.55, turn + 0.3, 0.93), over(0.12, turn + 1, 1.08)], [size * 0.24, size * 0.13, size * 0.07, size * 0.02],
      { segments: 4, steps: 5, paint: (u) => mix(Z.hide, Z.hideWet, u) }), placed);
  }
  // Head and curled tail lie just proud of the skin, on the side that faces up and out
  const curl: Vec3[] = [];
  for (let k = 0; k <= 5; k++) {
    const turn = -2.3 + k * 0.95;
    const spread = 0.44 - k * 0.012;
    const [u, v] = [Math.sin(turn) * spread, Math.cos(turn) * spread];
    const out = Math.sqrt(1 - u * u - v * v);
    // The patch looks up and outward at 45 degrees
    curl.push([u * size * 1.02, y + (out * 0.72 + v * 0.69) * size * 1.13, r + (out * 0.69 - v * 0.72) * size * 1.02]);
  }
  b.addSculpt(brood, tusk(curl, [0.24, 0.27, 0.2, 0.14, 0.08, 0.012].map((w) => w * size), {
    segments: 5, steps: 10, up: [0, 0.72, 0.69], flat: 0.36, rings: 6, ringDepth: 0.16, paint: (u) => mix(Z.filmShadow, Z.film, step(0.35, 1, u) * 0.8),
  }), placed);
}

const EYEBALL: Surface = { color: 0x768a1c, metal: 0, rough: 0.14, glow: 0.3 };
const EYE_RIM: Surface = tint(EYEBALL, 0x4a3208, { glow: 0.05 });
const PUPIL: Surface = { color: 0x080405, metal: 0, rough: 0.1 };

/** Wet slit-pupilled eye in the hide between two canals, with a thick lid above and below. */
function addEye(b: FlyerBuilder, H: number, [a, r, size]: readonly [number, number, number, number], i: number): void {
  const at = polar(a, r, hideHeight(H, r) + size * 0.42);
  const seat = r < 1 ? 'heave' : 'skirt';
  // It looks out and down at whoever walks up
  const placed = { at, rot: [-0.62, a, 0] as Vec3 };
  b.part(BALL_PARTS[i], at, seat).part(LID_UP[i], at, seat).part(LID_LOW[i], at, seat);
  // Sculpts are turned about +Y; the pole of the ball looks along it
  const toFront = { at, rot: [Math.PI / 2 - 0.62, a, 0] as Vec3 };
  b.addSculpt(BALL_PARTS[i], drum([[0.001, size], [size * 0.36, size * 0.93], [size * 0.68, size * 0.73], [size * 0.93, size * 0.37], [size, 0], [size * 0.9, -size * 0.44]], {
    around: 12, rows: 6, hollows: 0, relief: () => 0,
    paint: (q, _t, d) => mix(mix(tint(EYEBALL, 0xb4ac3c), EYEBALL, step(0.25, 0.5, d / size)), EYE_RIM, step(0.62, 0.8, d / size + Math.sin(q * 7) * 0.05)),
  }), toFront);
  b.addSculpt(BALL_PARTS[i], tusk([[0, size * 0.62, size * 0.78], [0, 0, size * 0.985], [0, -size * 0.62, size * 0.78]], [0.002, size * 0.17, 0.002], { segments: 6, steps: 8, flat: 0.3, up: [0, 0, 1], paint: () => PUPIL }), placed);
  const skin = (rim: number, side: number): Surface => mix(mix(Z.hideDark, Z.hide, 0.4 + 0.6 * Math.abs(side)), Z.hideWet, rim * 0.9);
  b.addSculpt(LID_UP[i], eyelid(size * 1.05, size * 0.26, 0.5, 2.2, skin), placed);
  b.addSculpt(LID_LOW[i], eyelid(size * 1.03, size * 0.22, -0.62, -2.1, skin), placed);
}

/** Height of the bare slope at distance `r`. */
const hideHeight = (H: number, r: number): number => along([H, H * 0.93, H * 0.76, H * 0.56, H * 0.41, H * 0.29, 0.29, 0.2, 0.1], (r - 0.5) / 1.8);

function addMaw(b: ModelBuilder, H: number): void {
  b.addSculpt('gullet', pool([0, H - 0.33, 0], 0.42, GULLET, 5, 18, 0.12, 8));
  // Inner lips fold over the throat, with teeth behind them
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * TAU;
    b.addSculpt('maw', tusk([[0, H - 0.1, 0.5], [0, H + 0.03, 0.43], [0, H - 0.06, 0.31], [0, H - 0.17, 0.27]], [0.13, 0.12, 0.085, 0.03],
      { segments: 6, steps: 6, flat: 0.6, paint: (u) => mix(Z.hideWet, Z.gut, step(0.35, 0.95, u)) }), { rot: [0, a, 0] });
  }
  for (let i = 0; i < 8; i++) {
    b.addSculpt('maw', tusk([[0, H - 0.16, 0.38], [0, H - 0.08, 0.28], [0, H - 0.15, 0.16]], [0.03, 0.022, 0.002],
      { segments: 5, steps: 4, paint: spikePaint(Z.boneDark, Z.boneTip, 0.1) }), { rot: [0, (i / 8) * TAU, 0] });
  }
}

/** Armoured birth canal: overlapping bands from the crown to a gaping mouth. */
function addCanal(b: FlyerBuilder, a: number, index: number, age: Age, tier: number): void {
  const H = age.summit;
  const end = canalEnd(a);
  const placed = { rot: [0, a, 0] as Vec3 };
  const line: Vec3[] = [[0, H - 0.2, 0.42], [0, H * 0.74, 0.86], [0, H * 0.46 + 0.06, 1.34], [0, 0.42, end * 0.82], [0, 0.35, end - 0.08]];
  // Later ages hide the upper bands under a mantle
  const skip = tier === 0 ? 0 : 4;
  const bands = 10 - skip;
  const shown = tier === 0 ? line : [pointOn(line, 0.4), pointOn(line, 0.55), line[3], line[4]];
  RING_AT.forEach((z, k) => b.part(RING_PARTS[index][k], polar(a, z, heightOn(line, z)), 'canals'));
  const mouth = `mouth${index}`;
  b.part(mouth, polar(a, end - 0.05, 0.35), 'canals');
  const bones = ['canals', ...RING_PARTS[index], mouth];
  const joint = (x: number, _y: number, z: number): number => jointAt(Math.hypot(x, z), end - 0.1);
  const turned = (points: ReadonlyArray<Vec3>): Vec3[] => points.map(([, y, z]) => polar(a, z, y));
  b.addChain(bones, sheathed(turned(shown), tier === 0 ? [0.17, 0.23, 0.29, 0.345, 0.37, 0.385] : [0.28, 0.33, 0.36, 0.375, 0.385], {
    bands, segments: tier === 1 ? 12 : 13, arc: 2.15, flat: 0.95, lip: 0.13, up: [0, 1, 0],
    flute: (angle) => 1 + Math.abs(Math.sin(angle * 7)) * 0.03 + gauss(angle, 0.22) * 0.07,
    paint: (band, f, angle, x, y, z) => {
      const n = noise3(x * 9, y * 3, z * 9);
      const grain = 0.5 + 0.5 * Math.sin(angle * 28 + n * 3);
      // Colour sits on the lower bands and thins out toward the crown
      const team = step(1.25, 0.6, Math.abs(f - 0.6) * 1.8 + n * 0.25) * step(0.3, 0.55, (band + skip + 0.5) / 10 + n * 0.05) * step(2.1, 1.5, Math.abs(angle));
      const body = mix(mix(Z.scute, tint(Z.scute, 0x544a38), grain * 0.6), S.chitinTeam, team * (0.7 + grain * 0.3));
      return mix(body, Z.scuteRim, step(0.8, 1, f + n * 0.06) * RIM * (0.8 + grain * 0.4));
    },
  }), joint);
  // Knuckle on the crest of every other band
  for (let k = tier === 0 ? 1 : 7; k < 9; k += 2) {
    const u = (k + 0.75) / 10;
    const r = along([0.17, 0.23, 0.29, 0.345, 0.37, 0.385], u);
    const at = pointOn(line, u);
    b.addSculpt(bones[Math.round(jointAt(at[2], end - 0.1))], tusk([[0, at[1] + r * 0.95, at[2]], [0, at[1] + r * 1.18, at[2] + 0.05], [0, at[1] + r * 1.36, at[2] + 0.16]], [0.055, 0.042, 0.004], { segments: 5, steps: 4, paint: spikePaint(Z.scuteRim, Z.ivory, 0.2) }), placed);
  }
  // Mouth: a thick wet lip round a dark throat
  const lean = 1.36;
  b.addSculpt(mouth, drum([[0.02, -0.42], [0.16, -0.36], [0.235, -0.12], [0.29, 0.03], [0.36, 0.05], [0.405, -0.03], [0.4, -0.16]], {
    around: Math.abs(a) > 2 ? 13 : 19, rows: Math.abs(a) > 2 ? 6 : 9,
    relief: (q, t) => Math.sin(q * 9) * 0.014 * step(0.3, 0.6, t) + noise3(Math.cos(q) * 3, Math.sin(q) * 3, t * 4) * 0.02,
    paint: (q, t) => (t < 0.42 ? mix(Z.gutDark, Z.hideDark, step(0.02, 0.3, t)) : mix(mix(Z.gut, Z.hideWet, step(0.5, 0.68, t) * 0.8), Z.hide, step(0.75, 0.95, t) + Math.sin(q * 9) * 0.25)),
  }), { at: polar(a, end - 0.08, 0.35), rot: [lean, a, 0], scale: [1, 1, 0.95] });
  // Slime strands hang from the upper lip
  if (Math.abs(a) < 2) for (const [x, l] of [[-0.13, 0.2], [0.05, 0.27], [0.17, 0.15]] as const) {
    b.addSculpt(mouth, tusk([[x, 0.63, end - 0.02], [x * 1.05, 0.63 - l * 0.5, end + 0.02], [x * 1.05, 0.63 - l, end + 0.03]], [0.026, 0.011, 0.018], { segments: 5, steps: 5, paint: () => Z.hideWet }), placed);
  }
  if (index < THROATS) {
    // Light far down the throat, which floods up to the lips while a brood is on its way
    b.part(THROAT_PARTS[index], polar(a, end - 0.36, 0.3), mouth);
    b.addSculpt(THROAT_PARTS[index], sac([0, 0.32, end - 0.24], 0.19, SAC, index * 2.1 + 5, 1, 10, 0.5), placed);
    b.part(DRIP_PARTS[index], polar(a, end + 0.06, 0.6), mouth);
    b.addSculpt(DRIP_PARTS[index], tusk([[-0.05, 0.62, end + 0.06], [-0.05, 0.56, end + 0.065], [-0.05, 0.51, end + 0.065], [-0.05, 0.49, end + 0.065]], [0.008, 0.016, 0.026, 0.004], { segments: 6, steps: 6, paint: () => Z.filmLit }), placed);
  }
  if (tier > 0) addMantle(b, tier, line, turned, bones, joint);
  if (tier > 0 && index < FEELERS) {
    // Something inside gropes out of the canal
    const tip = (d: number, y: number, x: number): Vec3 => {
      const [px, , pz] = polar(a, end + d, 0);
      return [px + Math.cos(a) * x, y, pz - Math.sin(a) * x];
    };
    const bend = index === 1 ? -1 : 1;
    addTentacle(b, [`feeler${index}`, `feeler${index}b`], [tip(-0.32, 0.3, 0), tip(-0.02, 0.36, 0), tip(0.1, 0.2, 0.08 * bend), tip(0.13, 0.06, 0.24 * bend), tip(0.08, 0.1, 0.42 * bend)], [0.13, 0.105, 0.07, 0.04, 0.006], {
      parent: mouth, segments: 7, steps: 12, rings: 7, ringDepth: 0.14, paint: (u) => mix(Z.hideWet, mix(Z.hide, Z.ivory, step(0.7, 1, u)), step(0.1, 0.6, u)),
    });
  }
}

/** Height of a canal's centre line at distance `z` from the middle. */
function heightOn(line: ReadonlyArray<Vec3>, z: number): number {
  let i = 0;
  while (i < line.length - 2 && z > line[i + 1][2]) i++;
  return line[i][1] + ((line[i + 1][1] - line[i][1]) * (z - line[i][2])) / (line[i + 1][2] - line[i][2]);
}

/** Position `z` along a canal as a place in its chain of joints. */
function jointAt(z: number, mouth: number): number {
  const at = [0.45, ...RING_AT, mouth];
  let i = 0;
  while (i < at.length - 2 && z > at[i + 1]) i++;
  return clamp01((z - at[i]) / (at[i + 1] - at[i])) + i;
}

/** Point at fraction `u` of a polyline by length; close enough to the smooth curve to seat details on it. */
function pointOn(line: ReadonlyArray<Vec3>, u: number): Vec3 {
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1], p[2] - line[i][2]));
  let left = u * lengths.reduce((sum, l) => sum + l, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const t = left / lengths[i];
      return [0, 1, 2].map((k) => line[i][k] + (line[i + 1][k] - line[i][k]) * t) as unknown as Vec3;
    }
    left -= lengths[i];
  }
  return line[line.length - 1];
}

/** Second age: scalloped scutes hang down the shoulders of each canal, each to a point on the crest and one on either flank. */
function addMantle(b: FlyerBuilder, tier: number, line: ReadonlyArray<Vec3>, turned: (points: ReadonlyArray<Vec3>) => Vec3[], bones: ReadonlyArray<string>, joint: (x: number, y: number, z: number) => number): void {
  const bands = 4;
  const segments = tier === 1 ? 14 : 16;
  const spread = [0.2, 0.29, 0.37, 0.43, 0.45];
  const path = [pointOn(line, 0), pointOn(line, 0.2), pointOn(line, 0.38), pointOn(line, 0.6)];
  b.addChain(bones, sheathed(turned(path), spread, {
    bands, segments, arc: 1.75, flat: 0.98, lip: 0.2, up: [0, 1, 0],
    toe: (angle, band) => 0.75 * gauss(angle, 0.32) + 0.4 * gauss(Math.abs(angle) - 1.1, 0.24) - (band === bands - 2 ? 0.1 : 0.2),
    flute: (angle, f) => 1 + 0.13 * gauss(angle, 0.2) + 0.05 * gauss(Math.abs(angle) - 1.1, 0.2) - 0.05 * Math.sin(f * Math.PI) * gauss(Math.abs(angle) - 0.6, 0.25),
    paint: (band, f, angle, x, y, z) => {
      const n = noise3(x * 6, y * 6, z * 6);
      // Colour follows the points as nested chevrons
      const crest = Math.max(gauss(angle, 0.3), 0.7 * gauss(Math.abs(angle) - 1.1, 0.2));
      const team = step(0.25, 0.7, crest + n * 0.2) * step(0.1, 0.35, f);
      return mix(mix(mix(Z.scute, tint(Z.scute, 0x5a4d3a), 0.4 + n * 0.5), S.chitinTeam, team * (band > 0 ? 1 : 0.5)), Z.scuteRim, step(0.82, 1, f + n * 0.06) * RIM);
    },
  }), joint);
}

/** Great layered tusk in its socket; later ages stand it on tiers of studded armour. */
function addTusk(b: ModelBuilder, a: number, index: number, age: Age, tier: number): void {
  const part = `tusk${index}`;
  const placed = { rot: [0, a, 0] as Vec3 };
  const foot = tuskFoot(a);
  const back = Math.abs(a) > 1.5;
  const { girth } = age;
  const step1 = tier === 2 ? 0.34 : 0.3;
  const seat = 0.24 + age.tiers * step1;
  // Coiled socket of dark hide
  const socket: Vec3[] = [[0, -0.05, foot - 0.02], [0, seat * 0.5, foot + 0.03], [0, seat + 0.16, foot + 0.02]];
  if (tier === 0) {
    b.addSculpt(part, sheathed(socket, [girth * 2.1, girth * 2, girth * 1.5], {
      bands: 4, segments: 15, up: [0, 0, 1], lip: -0.18, flat: 1.1,
      flute: (angle, f) => 1 + Math.sin(angle * 9) * 0.025 * f + Math.sin(f * Math.PI) * 0.13,
      paint: (band, f, angle) => {
        const coil = mix(Z.scute, tint(Z.hide, 0x5e4048), Math.sin(f * Math.PI) * (0.6 + 0.3 * Math.sin(angle * 11)));
        return mix(coil, S.chitinTeam, (band === 1 || band === 3 ? 1 : 0) * step(0.2, 0.7, Math.sin(f * Math.PI)) * step(1.9, 1.3, Math.abs(angle)));
      },
    }), placed);
  } else {
    // Stacked armour rings, each with a row of studs under its lip
    const wide = girth * (tier === 2 ? 1.62 : 1.72);
    // Each ring is a pair of plates that meet in a keel on the outside and sag between
    const sag = (angle: number): number => 0.26 * Math.cos(angle * 3) - 0.16;
    b.addSculpt(part, sheathed(socket, [wide * 1.12, wide * 1.16, wide * 1.02, wide * 0.84], {
      bands: age.tiers + 1, segments: 15, up: [0, 0, 1], flat: 1.1, lip: 0.17, toe: sag,
      flute: (angle, f, band) => 1 + Math.sin(f * Math.PI) * 0.09 + 0.09 * gauss(angle, 0.28) + 0.035 * Math.cos(angle * 6 + band * 2) - 0.08 * gauss(Math.abs(angle) - 1.05, 0.2),
      paint: (band, f, angle, x, y, z) => {
        const n = noise3(x * 5, y * 5, z * 5);
        const grain = 0.5 + 0.5 * Math.cos(angle * 9);
        const side = Math.abs(angle);
        const colour = step(1.05, 0.85, side + n * 0.1) * step(1.1, 0.6, Math.abs(f - 0.66) * 1.8 + n * 0.35) * step(0.0, 0.2, side) * ((band + index) % 2 ? 1 : 0.35);
        const plate = mix(mix(Z.scute, tint(Z.scute, 0x5a4d3a), grain * 0.5 + n * 0.3), S.chitinTeam, colour);
        return mix(plate, Z.scuteRim, step(0.78, 1, f + n * 0.12) * RIM * (0.8 + 0.4 * grain));
      },
    }), placed);
    const studs = tier === 2 ? 4 : 3;
    // Dark flesh inside, where the plates gape
    b.addSculpt(part, tusk(socket, [wide * 0.98, wide * 1.02, wide * 0.9, wide * 0.8], { segments: 9, steps: 3, up: [0, 0, 1], flat: 1.1, paint: () => Z.hideDark }), placed);
    for (let band = 0; band <= age.tiers; band++) {
      for (let k = 0; k < studs; k++) {
        const q = (k / (studs - 1) - 0.5) * 2.9;
        const y = -0.05 + Math.min(1, (band + 0.84 + sag(q) * 0.7) / (age.tiers + 1)) * (seat + 0.21);
        const r = wide * (1.22 - band * 0.04);
        const x = Math.sin(q) * r;
        const z = foot + Math.cos(q) * r * 1.12;
        b.addSculpt(part, tusk([[x * 0.95, y, z - 0.01], [x * 1.12, y + 0.02, z + Math.cos(q) * 0.05], [x * 1.18, y + 0.09, z + Math.cos(q) * 0.07]], [0.034, 0.024, 0.003], { segments: 4, steps: 2, paint: spikePaint(Z.scuteRim, Z.ivory, 0.1) }), placed);
      }
    }
    b.addSculpt(part, sheathed([[0, seat - 0.02, foot], [0, seat + 0.14, foot], [0, seat + 0.26, foot]], [girth * 1.35, girth * 1.3, girth], {
      bands: 2, segments: 12, up: [0, 0, 1], lip: -0.14, paint: (_band, f) => mix(Z.hide, Z.hideDark, f),
    }), placed);
  }
  // Blade: rises, bows outward and hooks back over the hide
  const l = age.tusk * (back ? 1.06 : 1);
  const hook = tier === 2 ? 1.2 : tier === 1 ? 0.5 : 0.42;
  const sideways = -Math.sign(a) * (back ? 0.05 : -0.05);
  const blade: Vec3[] = [
    [0, seat - 0.12, foot], [sideways * 0.6, seat + l * 0.34, foot + 0.13], [sideways * 1.4, seat + l * 0.7, foot + 0.06 - hook * 0.12], [sideways * 2.4, seat + l * 0.93, foot - hook * 0.42], [sideways * 3.4, seat + l * (tier === 2 ? 0.99 : 1.06), foot - hook * 0.92],
  ];
  const radii = [girth * 1.02, girth, girth * 0.92, girth * 0.76, girth * 0.5, 0.004];
  b.addSculpt(part, sheathed(blade, radii, {
    bands: 5, segments: 11, up: [0, 0, 1], flat: 1.12, lip: 0.08,
    // Layers run to a point along the outer edge
    toe: (angle) => 0.55 * gauss(angle, 0.5),
    flute: (angle) => 1 + Math.abs(Math.sin(angle * 5)) * 0.05 - 0.14 * gauss(Math.abs(angle) - 1.6, 0.5),
    paint: ivoryPaint(5),
  }), placed);
  for (let i = 0; i < age.barbs; i++) {
    const u = (tier === 0 ? 0.2 : 0.14) + i * (tier === 0 ? 0.2 : 0.15);
    const at = pointOn(blade, u);
    const size = girth * (1.55 - i * 0.16);
    const r = girth * (1.02 - i * 0.05);
    b.addSculpt(part, tusk([[at[0], at[1] - size * 0.55, at[2] + r * 0.5], [at[0], at[1] - size * 0.12, at[2] + r * 1.02], [at[0], at[1] + size * 0.32, at[2] + r * 1.12 + size * 0.42], [at[0], at[1] + size * 0.95, at[2] + r * 1.12 + size * 0.62]], [size * 0.44, size * 0.34, size * 0.17, 0.003],
      { segments: 6, steps: 5, flat: 1.7, up: [0, 1, 0.4], paint: spikePaint(Z.ivoryDark, Z.ivory, 0.05) }), placed);
  }
}

const ivoryPaint = (bands: number) => (band: number, f: number, angle: number, x: number, y: number, z: number): Surface => {
  // Growth lines run lengthwise, one per side of the section
  const grain = noise3(Math.sin(angle) * 5 + 3, Math.cos(angle) * 5, (x + y + z) * 0.8) * 0.4 + Math.cos(angle * 6) * 0.13;
  const worn = (band + f) / bands;
  return mix(Z.ivoryDark, Z.ivory, step(-0.45, 0.6, worn * 0.8 + (f - 0.5) * 0.3 + grain));
};

/** Claw of the crown, bent in over the maw out of a ringed collar. */
function addClaw(b: ModelBuilder, a: number, index: number, age: Age, tier: number): void {
  const H = age.summit;
  const part = `claw${index}`;
  const r = tier === 0 ? 0.5 : 0.58;
  const placed = { rot: [0, a, 0] as Vec3 };
  // The front claw is short so that the maw stays in view
  const l = age.crown * (index === 0 ? 0.62 : index === 5 ? 0.8 : 1);
  const w = (tier === 0 ? 0.118 : 0.15) * (index === 0 ? 0.8 : 1);
  b.part(part, polar(a, r, H - 0.08), 'heave');
  b.addSculpt(part, sheathed([[0, H - 0.22, r + 0.05], [0, H - 0.02, r + 0.05], [0, H + (tier === 0 ? 0.08 : 0.16), r + 0.07]], [w * 2, w * 1.8, w * 1.35], {
    bands: tier === 0 ? 2 : 3, segments: 11, up: [0, 0, 1], lip: -0.2, flute: (_angle, f) => 1 + Math.sin(f * Math.PI) * 0.12,
    paint: (_band, f) => mix(Z.hideDark, Z.hide, 0.25 + Math.sin(f * Math.PI)),
  }), placed);
  const curve: Vec3[] = [[0, H - 0.05, r + 0.06], [0, H + l * 0.42, r + 0.17], [0, H + l * 0.82, r + 0.09], [0, H + l * 1.02, r - 0.2]];
  b.addSculpt(part, sheathed(curve, [w * 1.12, w * 1.15, w * 0.95, w * 0.62, 0.003], {
    bands: 3, segments: 9, up: [0, 0, 1], flat: 1.25, lip: 0.1, toe: (angle) => 0.5 * gauss(angle, 0.5), paint: ivoryPaint(3),
  }), placed);
}

const PETALS = 5;
/** Bright enough to stand out from the hide, with a dark seam where one petal dives under the next. */
const PETAL = { red: tint(S.chitinTeam, 0xc08a7c, { team: 0.92, rough: 0.36 }), root: tint(S.chitinTeam, 0x6a3a40, { team: 0.8 }), rim: tint(Z.ivory, 0xe2cfa0) } as const;

/** Second age: whorls of pointed petals shut around a growing spine. The first age hides a plainer one until it begins to change. */
function addBud(b: ModelBuilder, tier: number): void {
  b.part('bud', BUD_AT, 'root');
  // 1 on the keel of a petal, 0 in the seam between two; every whorl is turned by half a petal
  const keel = (angle: number, band: number): number => {
    const f = (angle / TAU) * PETALS + (band + 1 + (tier === 0 ? 1 : 0)) * 0.5 + 0.5;
    return 1 - Math.abs((f - Math.floor(f)) * 2 - 1);
  };
  b.addSculpt('bud', sheathed(BUD_LINE, BUD_WIDTH, {
    bands: tier === 0 ? 3 : 4, segments: tier === 0 ? 20 : 30, up: [0, 0, 1], lip: 0.15,
    toe: (angle, band) => (band === (tier === 0 ? 2 : 3) ? 0.45 : 0.95) * keel(angle, band) ** 0.85 - 0.12,
    flute: (angle, f, band) => 1 + 0.1 * Math.sqrt(keel(angle, band)) - 0.05 + Math.sin(f * Math.PI) * 0.05,
    paint: (band, f, angle, x, y, z) => {
      const k = keel(angle, band);
      const n = noise3(x * 6, y * 6, z * 6) * 0.12;
      const red = mix(PETAL.root, PETAL.red, step(0, 0.25, f + n) * step(0.02, 0.22, k + n));
      return mix(red, PETAL.rim, Math.max(step(0.86, 0.97, f), step(0.94, 1, k) * 0.35));
    },
  }));
  if (tier === 0) b.addSculpt('bud', tusk([[0, 2.5, -1.09], [0, 2.85, -0.97], [0, 3.1, -0.84]], [0.2, 0.15, 0.004], { segments: 8, steps: 5, paint: () => Z.ivory }));
}

/** Last age: a single spine towers behind the crown. The age before holds it in the bud, up to its point. */
function addSpine(b: ModelBuilder, tier: number): void {
  const age = AGES[2];
  const H = age.summit;
  b.part('spine', tier === 2 ? [0, H * 0.55, -1.05] : BUD_AT, tier === 2 ? 'heave' : 'root');
  const line: Vec3[] = [[0, H * 0.3, -1.2], [0, H * 0.75, -1.2], [0, H + 0.55, -1.12], [0, H + 1.3, -0.98], [0, age.height, -0.78]];
  if (tier === 2) b.addSculpt('spine', sheathed([[0, H * 0.2, -1.2], [0, H * 0.6, -1.2], [0, H + 0.22, -1.16]], [0.56, 0.5, 0.36], {
    bands: 4, segments: 18, up: [0, 0, -1], lip: 0.12, flute: (angle, f) => 1 + Math.sin(f * Math.PI) * 0.06 + Math.cos(angle * 6) * 0.03,
    paint: (band, f, angle, x, y, z) => mix(mix(Z.scute, S.chitinTeam, step(0.85, 0.4, Math.abs(f - 0.45) * 2 + noise3(x * 6, y * 6, z * 6) * 0.3) * (band % 2 ? 1 : 0.3)), Z.scuteRim, step(0.8, 1, f) * 0.75 + 0.08 * Math.sin(angle * 18)),
  }));
  b.addSculpt('spine', sheathed(line, [0.36, 0.34, 0.29, 0.22, 0.15, 0.004], {
    bands: 6, segments: tier === 2 ? 12 : 9, up: [0, 0, -1], flat: 1.15, lip: 0.09, toe: (angle) => 0.6 * gauss(Math.abs(angle) - 0.9, 0.5),
    flute: (angle) => 1 + Math.abs(Math.sin(angle * 5)) * 0.05, paint: ivoryPaint(6),
  }));
  // The lowest pair would stick out of the bud
  for (let i = tier === 2 ? 0 : 1; i < 4; i++) {
    const y = H + 0.28 + i * 0.32;
    const size = 0.3 - i * 0.045;
    for (const s of [1, -1]) {
      b.addSculpt('spine', tusk([[s * (0.12 - i * 0.02), y - size * 0.6, -1.12 + i * 0.05], [s * (0.3 - i * 0.03), y - 0.04, -1.14 + i * 0.05], [s * (0.44 - i * 0.045), y + size * 0.4, -1.14 + i * 0.05], [s * (0.5 - i * 0.055), y + size * 1.15, -1.12 + i * 0.05]], [size * 0.42, size * 0.33, size * 0.17, 0.003],
        { segments: 6, steps: 5, flat: 1.5, paint: spikePaint(Z.ivoryDark, Z.ivory, 0.05) }));
    }
  }
}

export const hatchery = (): Model => hiveCluster(0);
export const lair = (): Model => hiveCluster(1);
export const hive = (): Model => hiveCluster(2);
