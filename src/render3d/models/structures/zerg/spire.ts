import { CatmullRomCurve3, Vector3 } from 'three';
import { Detail, ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3 } from '../../../kit';
import { cuffedHorn, HORN, insideOut, mantle, patch, strand } from './denKit';
import { along, growBody, grown, mix, muscle, polar, scale, shell, squarish, step, turnAbout, tusk, Z } from './shared';

// ---- Colours ----

export const HORNSHELL = tint(S.chitin, 0x7e6044, { rough: 0.44 });
export const HORNEDGE = tint(S.chitin, 0xa07c50, { rough: 0.42 });
export const SKIN = tint(S.flesh, 0x9c527e, { rough: 0.42 });
export const SKIN_DARK = tint(S.fleshDark, 0x6a3260, { rough: 0.45 });
const STRIPE: Surface = { ...S.chitinTeam, color: 0xe0a0a8, team: 0.45, rough: 0.45, detail: Detail.Flesh };
const WEB: Surface = { ...S.membrane, color: 0xa04c88, team: 0.55 };
/** Lips of plates carry the owner's colour, for they are what is left of them in the distance. */
export const LIPS: Surface = { ...S.chitinTeam, color: 0xc08aa0, team: 0.6, rough: 0.42 };
export const LEAF: Surface = { ...S.chitinTeam, color: 0x966084 };
const WEB_DEEP: Surface = { ...S.membrane, color: 0x4a1f48, team: 0.3 };
export const EMBER: Surface = { color: 0xb4249a, metal: 0, rough: 0.3, glow: 1.1, detail: Detail.Flesh };
export const GLOW: Surface = { color: 0xe23cc0, metal: 0, rough: 0.3, glow: 0.85, detail: Detail.Flesh };
export const HOT: Surface = { color: 0xff8ae0, metal: 0, rough: 0.3, glow: 1.25, detail: Detail.Flesh };
/** What sits in the sac glows a little, or the closed space would swallow it. */
const IMP = tint(S.chitin, 0x6e2450, { rough: 0.45, glow: 0.3 });
const IMP_WING: Surface = { ...S.membrane, color: 0x8e2468, glow: 0.42, rough: 0.4 };

// ---- Measures ----

/** Five cords rise from clawed feet, wind round each other and part again to hold the sac. */
const CORDS = 5;
const cordBearing = (i: number): number => ((i + 0.5) / CORDS) * TAU + noise3(i * 4.3, 1.7, 0.5) * 0.12;
/** Height, distance from the middle and turn around it, from foot to tip. */
const COURSE: ReadonlyArray<readonly [number, number, number]> = [
  [0.2, 0.7, 0], [0.42, 0.53, 0.12], [0.75, 0.32, 0.5], [1.1, 0.215, 1.1], [1.5, 0.185, 1.8], [1.85, 0.23, 2.35], [2.12, 0.385, 2.68], [2.4, 0.49, 2.84], [2.68, 0.41, 2.92], [2.9, 0.23, 2.98], [3.02, 0.06, 3.02],
];
const CORD_R = [0.09, 0.075, 0.08, 0.088, 0.09, 0.086, 0.078, 0.068, 0.054, 0.036, 0.002];
/** Heights at which the tower bends; it breaks at the second. */
const JOINTS = [0.4, 1.3, 2.05] as const;
const SAC_Y = 2.42;

/** Bearing, shoulder height and size of each wing; the front ones sit low so that they never hide the sac. */
const WINGS: ReadonlyArray<readonly [number, number, number]> = [[1.12, 1.0, 1.2], [-1.28, 1.18, 1.16], [2.25, 1.3, 1.14], [-2.4, 0.98, 1.1], [3.2, 1.45, 1]];
const NAMES = WINGS.map((_, i) => ({ arm: `wing${i}`, mid: `finger${i}`, low: `spar${i}`, sin: Math.sin(WINGS[i][0]), cos: Math.cos(WINGS[i][0]) }));
/** Angle of each finger above the level, as modelled: half spread. */
const FINGERS = [1.08, 0.5, -0.12] as const;
const SPORES = 3;
const WAVES = 3;

/** Living tower: cords wound round a burning core, wings folded about it, and a caged sac at the top with something winged inside. */
export function spire(): Model {
  const b = new ModelBuilder();
  addSpire(b);
  return b.build({ height: 3.05, radius: 1.08 }, animateSpire);
}

/** The whole tower, on a part `root` with a `crown` that sways. The Greater Spire grows out of it. */
export function addSpire(b: ModelBuilder): void {
  b.part('root').part('lower', [0, JOINTS[0], 0], 'root').part('upper', [0, JOINTS[1], 0], 'lower').part('crown', [0, JOINTS[2], 0], 'upper')
    .part('sac', [0, SAC_Y, 0], 'crown').part('imp', [0, SAC_Y, 0], 'crown').part('impL', [0.04, SAC_Y + 0.07, -0.02], 'imp').part('impR', [-0.04, SAC_Y + 0.07, -0.02], 'imp')
    .part('bed', [0, 0, 0], 'root');
  for (let i = 0; i < WAVES; i++) b.part(`wave${i}`, [0, 1, 0], 'lower');
  for (let i = 0; i < SPORES; i++) b.part(`spore${i}`, [0, 3.0, 0], 'root');
  addCords(b);
  addCore(b);
  addCrown(b);
  WINGS.forEach((_, i) => addWing(b, i));
  addBed(b);
  for (let i = 0; i < SPORES; i++) {
    b.addSculpt(`spore${i}`, tusk([[0, 2.96, 0], [0, 3.0, 0], [0, 3.05, 0]], [0.004, 0.03, 0.034, 0.004], { segments: 6, steps: 5, up: [0, 0, 1], paint: (u) => mix(HOT, GLOW, u) }));
    for (let k = 0; k < 3; k++) b.addSculpt(`spore${i}`, tusk([[0, 2.98, 0], polar(k * 2.1 + i, 0.05, 2.93), polar(k * 2.1 + i, 0.06, 2.87)], [0.008, 0.005, 0.001], { segments: 4, steps: 3, paint: () => GLOW }));
  }
}

// ---- Tower ----

function addCords(b: ModelBuilder): void {
  // Sections between the joints, as fractions of the cord's length
  const cuts = [0.09, 0.4, 0.62];
  const parts = [['root', 'lower', 0.24, 0.5], ['lower', 'upper', 1.18, 1.44], ['upper', 'crown', 1.75, 2.05], ['crown', 'crown', 9, 10]] as const;
  for (let i = 0; i < CORDS; i++) {
    const a = cordBearing(i);
    const thick = 1 + noise3(i * 2.3, 5, 1) * 0.14;
    const path = COURSE.map(([y, r, turn], k): Vec3 => polar(a + turn, r * (k === 0 ? squarish(a, 0.42) : 1), y));
    const pieces = strand(path, {
      segments: 9, steps: 62, up: [0, 0, 1],
      radius: (u) => {
        const f = u * 30 - Math.floor(u * 30);
        return along(CORD_R, u) * thick * (1 + (u < 0.72 ? Math.sin(f * Math.PI) * 0.13 : (1 - f) * 0.1));
      },
      paint: (u, _a, x, y, z) => {
        const n = noise3(x * 8, y * 5, z * 8);
        if (u > 0.74) return mix(HORNSHELL, HORN.tip, step(0.8, 0.97, u + n * 0.02));
        const band = step(-0.3, 0.4, -Math.cos(u * 30 * TAU) + n * 0.7);
        return mix(mix(SKIN_DARK, mix(STRIPE, SKIN, step(0.35, 0.66, u)), band), HORNSHELL, step(0.66, 0.74, u));
      },
    }, cuts);
    pieces.forEach((piece, k) => {
      const [part, next, from, to] = parts[k];
      b.addSculpt(part, piece, {}, part === next ? {} : { skin: { part: next, weight: (_x, y) => step(from, to, y) } });
    });
    addFoot(b, a, 0.7 * squarish(a, 0.42));
    // Thorns stand on its outer side
    for (let k = 0; k < 4; k++) {
      const at = k * 1.4 + 1.8 + (i % 2) * 0.5;
      const j = Math.floor(at);
      const f = at - j;
      const [y, r, turn] = COURSE[j].map((v, c) => v + (COURSE[j + 1][c] - v) * f);
      const part = y < 0.8 ? 'lower' : y < 1.95 ? 'upper' : 'crown';
      if (part === 'upper' && y < 1.45) continue;
      const q = a + turn;
      b.addSculpt(part, tusk([polar(q, r + 0.05, y), polar(q, r + 0.12, y + 0.02), polar(q, r + 0.17, y + 0.09)], [0.032, 0.022, 0.001], { segments: 5, steps: 4, paint: (u) => mix(HORNSHELL, HORN.tip, step(0.4, 1, u)) }));
    }
  }
}

/** Fluted hoof with a rolled cuff and three claws. */
function addFoot(b: ModelBuilder, a: number, r: number): void {
  const turned = { rot: [0, a, 0] as Vec3 };
  b.addSculpt('root', strand([[0, 0.33, r - 0.035], [0, 0.21, r - 0.005], [0, 0.1, r + 0.03], [0, -0.03, r + 0.035]], {
    segments: 18, steps: 9, up: [0, 0, 1],
    radius: (u) => (u < 0.14 ? 0.1 + u * 0.3 : u < 0.3 ? 0.142 - (u - 0.14) * 0.24 : 0.104 + (u - 0.3) * 0.075 + Math.sin((u - 0.3) * 4.2) * 0.035),
    shape: (u, q) => 1 + (u > 0.16 ? Math.abs(Math.sin(q * 4.5)) * 0.2 : 0),
    paint: (u, q, x, y, z) => (u < 0.2 ? mix(SKIN, HORNEDGE, step(0.04, 0.12, u))
      : mix(mix(HORNSHELL, HORNEDGE, Math.abs(Math.sin(q * 4.5)) * 0.6 + noise3(x * 9, y * 9, z * 9) * 0.3), Z.gutDark, step(0.6, 1, u))),
  })[0], turned);
  for (let c = -1; c <= 1; c++) {
    const q = c * 0.78;
    cuffedHorn(b, 'root', [Math.sin(q) * 0.11, 0.1 - Math.abs(c) * 0.015, r + 0.03 + Math.cos(q) * 0.1], [Math.sin(q) * 0.2, 0, Math.cos(q) * 0.2], 0.056 - Math.abs(c) * 0.008,
      { curl: [0, -0.1, 0], segments: 6, steps: 6 }, turned);
  }
  b.addSculpt('root', shell([[0, 0.6, r - 0.09], [0, 0.45, r + 0.02], [0, 0.31, r + 0.1], [0, 0.18, r + 0.16]], [0.03, 0.085, 0.1, 0.012],
    { arch: 1.2, up: [0, 0.4, 1], steps: 8, across: 6, rings: 2, keel: 0.03, thickness: 0.03, ringDepth: 0.02, rim: LIPS }), turned);
}

/** Burning stalk that shows between the cords. */
const coreRadius = (y: number): number => along([0.4, 0.33, 0.235, 0.19, 0.165, 0.16, 0.18, 0.25], (y - 0.25) / 1.85);

function addCore(b: ModelBuilder): void {
  const profile = Array.from({ length: 10 }, (_, k): [number, number] => { const y = 2.12 - (k / 9) * 1.95; return [coreRadius(y), y]; });
  const pieces = mantle({
    profile, segments: 26, rows: 28,
    relief: (a, v) => (muscle(a - v * 5, 10) - 0.6) * 0.03,
    paint: (a, v, x, y, z) => mix(mix(GLOW, EMBER, 0.6), SKIN_DARK, step(0.45, 0.95, muscle(a - v * 5, 10) + noise3(x * 6, y * 6, z * 6) * 0.3)),
  }, [0.42, 0.86]);
  const parts = [['upper', 'crown', 1.75, 2.05], ['lower', 'upper', 1.18, 1.44], ['root', 'lower', 0.24, 0.5]] as const;
  pieces.forEach((piece, k) => {
    const [part, next, from, to] = parts[k];
    b.addSculpt(part, piece, {}, { skin: { part: next, weight: (_x, y) => step(from, to, y) } });
  });
  // Swells of light that climb it
  for (let i = 0; i < WAVES; i++) {
    b.addSculpt(`wave${i}`, mantle({
      profile: [[0.95, 1.2], [1.24, 1.13], [1.4, 1.0], [1.24, 0.88], [0.95, 0.8]], segments: 20, rows: 6,
      stretch: (a) => 1 + Math.sin(a * 5 + i) * 0.035,
      paint: (_a, v) => mix(mix(HOT, GLOW, step(0, 0.4, Math.abs(v - 0.5) * 2)), EMBER, step(0.3, 1, Math.abs(v - 0.5) * 2)),
    })[0]);
  }
}

// ---- Crown ----

const SEPAL = new CatmullRomCurve3([[1.9, 0.2], [2.06, 0.37], [2.22, 0.5], [2.37, 0.6], [2.45, 0.74], [2.42, 0.86]].map(([y, z]) => new Vector3(0, y, z)), false, 'centripetal');
/** Leaf that cups the sac from below; `u` -1..1 across, `v` 0..1 from its root to the curled tip. */
function sepal(u: number, v: number, long: number): Vec3 {
  const q = SEPAL.getPointAt(v);
  const t = SEPAL.getTangentAt(v);
  const w = along([0.1, 0.17, 0.225, 0.235, 0.19, 0.11, 0.004], v) * (1 + 0.07 * Math.sin(v * 22));
  // Its sides fold inward, its midrib stands out behind
  const fold = u * u * w * 0.75 - Math.max(0, 1 - Math.abs(u) * 5) * 0.022;
  return [-u * w, q.y + (long - 1) * v * 0.2 + t.z * fold, q.z * (1 + (long - 1) * v) - t.y * fold];
}

function addCrown(b: ModelBuilder): void {
  const top = cordBearing(0) + 2.84;
  const rib = (a: number): number => {
    let best = 9;
    for (let i = 0; i < CORDS; i++) best = Math.min(best, Math.abs(Math.atan2(Math.sin(a - cordBearing(i) - 2.84), Math.cos(a - cordBearing(i) - 2.84))));
    return best;
  };
  // The sac is modelled as its own far wall: seen from anywhere, it looks hollow and lit
  b.addSculpt('sac', insideOut(mantle({
    profile: [[0.02, SAC_Y + 0.42], [0.18, SAC_Y + 0.38], [0.33, SAC_Y + 0.24], [0.405, SAC_Y + 0.02], [0.37, SAC_Y - 0.18], [0.24, SAC_Y - 0.32], [0.02, SAC_Y - 0.36]],
    segments: 40, rows: 15,
    // It bulges out between the ribs that hold it
    stretch: (a, v) => 1 + (step(0.05, 0.5, rib(a)) * 0.17 - 0.07) * Math.sin(v * Math.PI),
    relief: (_a, _v, x, y, z) => noise3(x * 5, y * 5, z * 5) * 0.025,
    paint: (_a, v, x, y, z) => mix(mix(GLOW, HOT, step(0.55, 0.9, v) * 0.7), EMBER, Math.max(step(0.3, 0, v) * 0.7, Math.max(0, 1 - Math.abs(noise3(x * 6, y * 6, z * 6)) * 5) * 0.85)),
  })[0]));
  // Veins and strands of skin still stretched over it
  for (let i = 0; i < CORDS; i++) {
    const from = cordBearing(i) + 2.84;
    const to = from + TAU / CORDS + (i === CORDS - 1 ? 0 : noise3((i + 1) * 4.3, 1.7, 0.5) * 0.12 - noise3(i * 4.3, 1.7, 0.5) * 0.12);
    for (let k = 0; k < 3; k++) {
      const y = SAC_Y + 0.24 - k * 0.17;
      const r = [0.4, 0.47, 0.465][k];
      const dip = noise3(i * 3.3, k * 2.1, 6) * 0.06;
      const path = [0, 0.25, 0.5, 0.75, 1].map((q): Vec3 => polar(from + (to - from) * q, r, y + dip * Math.sin(q * Math.PI) + (q - 0.5) * (i % 2 ? 0.08 : -0.08)));
      b.addSculpt('sac', tusk(path, [0.026, 0.012, 0.009, 0.012, 0.026], { segments: 5, steps: 8, paint: (u) => mix(SKIN_DARK, WEB, Math.sin(u * Math.PI)) }));
    }
  }
  // Calyx: scutes in the owner's colour that cup the sac and curl outward
  for (let i = 0; i < CORDS; i++) {
    const a = top + ((i + 0.5) / CORDS) * TAU;
    const long = 1 + noise3(i * 5.1, 3, 8) * 0.18;
    b.addSculpt('crown', patch(10, 12, (u, v) => sepal(u * 2 - 1, v, long), (u, v, q) => {
      const w = Math.abs(u * 2 - 1);
      const n = noise3(q[0] * 9, q[1] * 9 + i, q[2] * 9);
      const vein = Math.max(0, 1 - Math.abs(Math.sin((w * 3.2 - v * 2.2) * Math.PI)) * 3.2) * step(0.1, 0.3, w) * 0.5;
      const body = mix(mix(SKIN_DARK, LEAF, step(0.12, 0.5, v + n * 0.06)), Z.shellDark, Math.max(vein, 1 - step(0, 0.07, w)));
      return mix(body, LIPS, Math.max(step(0.62, 0.95, w), step(0.86, 1, v)));
    }, 0.035), { rot: [0, a, 0] });
    cuffedHorn(b, 'crown', [0, 2.3, 0.52], [0, 0.03, 0.17], 0.045, { curl: [0, 0.12, 0], segments: 6, steps: 6 }, { rot: [0, cordBearing(i) + 2.8, 0] });
  }
  // Feelers hang from under it and end in lights
  for (let i = 0; i < CORDS; i++) {
    const a = top + ((i + 0.08) / CORDS) * TAU;
    const l = 0.3 + (i % 3) * 0.11;
    b.addSculpt('crown', tusk([[0, 2.12, 0.36], [0, 2.08, 0.5], [0.02, 2.02 - l * 0.6, 0.52], [0.03, 2.03 - l, 0.47]], [0.028, 0.016, 0.012, 0.024, 0.003],
      { segments: 6, steps: 10, paint: (u) => mix(SKIN, HOT, step(0.72, 0.92, u)) }), { rot: [0, a, 0] });
  }
  // What waits inside: a curled body with a hooked head and two folded wings
  const y = SAC_Y;
  b.addSculpt('imp', strand([[0, y - 0.24, 0.06], [0, y - 0.21, -0.09], [0, y - 0.05, -0.1], [0, y + 0.1, -0.02], [0, y + 0.15, 0.09]], {
    segments: 8, steps: 14, radius: (u) => along([0.008, 0.04, 0.08, 0.1, 0.075], u) * (1 + 0.12 * Math.sin(u * 40)), paint: (u) => mix(SKIN_DARK, IMP, u),
  })[0]);
  b.addSculpt('imp', tusk([[0, y + 0.13, 0.05], [0, y + 0.15, 0.17], [0, y + 0.08, 0.26]], [0.08, 0.065, 0.002], { segments: 7, steps: 7, paint: (u) => mix(IMP, HORN.tip, step(0.5, 1, u)) }));
  for (const s of [1, -1]) {
    b.addSculpt('imp', tusk([[s * 0.045, y + 0.18, 0.1], [s * 0.065, y + 0.2, 0.14]], [0.02, 0.022, 0.004], { segments: 5, steps: 3, paint: () => HOT }));
    const wing = s > 0 ? 'impL' : 'impR';
    const lead: Vec3[] = [[s * 0.04, y + 0.07, -0.04], [s * 0.12, y + 0.2, -0.06], [s * 0.21, y + 0.14, -0.02], [s * 0.25, y - 0.02, 0.0]];
    b.addSculpt(wing, tusk(lead, [0.02, 0.018, 0.012, 0.002], { segments: 5, steps: 8, paint: () => IMP }));
    const edge = new CatmullRomCurve3(lead.map((q) => new Vector3(...q)), false, 'centripetal');
    b.addSculpt(wing, patch(6, 4, (u, v) => {
      const q = edge.getPointAt(u);
      const k = v * (1 - 0.35 * Math.abs(Math.sin(u * Math.PI * 2.5)));
      return [q.x + (s * 0.05 - q.x) * k, q.y + (y - 0.12 - q.y) * k, q.z - 0.02 * k];
    }, (u, v) => mix(IMP_WING, IMP, Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * 2.5)) * 3) * (1 - v) * 0.8), 0.006));
  }
}

// ---- Wings ----

/** A wing as modelled at the front (+Z outward), half open: arm, three fingers from the wrist and skin between them. */
function addWing(b: ModelBuilder, i: number): void {
  const [a, y, size] = WINGS[i];
  const { arm, mid, low, sin, cos } = NAMES[i];
  const placed = { rot: [0, a, 0] as Vec3 };
  const r = coreRadius(y) + 0.02;
  const wrist: readonly [number, number] = [y + 0.2 * size, r + 0.24 * size];
  const at = (w: readonly [number, number]): Vec3 => [sin * w[1], w[0], cos * w[1]];
  b.part(arm, at([y, r]), y > JOINTS[1] - 0.15 ? 'upper' : 'lower').part(mid, at(wrist), arm).part(low, at(wrist), arm);
  const parts = [arm, mid, low] as const;
  const LONG = [0.74, 0.7, 0.52];
  /** Point `d` along finger `k`, which bows a little. */
  const along2 = (angle: number, d: number, long: number): Vec3 => {
    const l = d * long * size;
    const bend = angle - (d - 0.3) * 0.35;
    return [Math.sin(d * 2.4) * 0.03, wrist[0] + Math.sin(bend) * l, wrist[1] + Math.cos(bend) * l];
  };
  // Upper arm with a knotted shoulder and a plate over it
  const upper: Vec3[] = [[0, y - 0.05, r - 0.09], [0, y + 0.05, r + 0.05], [0, wrist[0], wrist[1]]];
  b.addSculpt(arm, tusk(upper, [0.085, 0.066, 0.045, 0.04], { segments: 8, steps: 9, rings: 4, ringDepth: 0.14, up: [0, 1, 0], paint: (u) => mix(SKIN, HORNSHELL, step(0.4, 0.9, u)) }), placed);
  FINGERS.forEach((angle, k) => {
    const bone = [0, 0.35, 0.7, 1.04].map((d) => along2(angle, d, LONG[k]));
    b.addSculpt(parts[k], tusk(bone, k ? [0.03, 0.021, 0.014, 0.001] : [0.046, 0.034, 0.02, 0.001],
      { segments: 6, steps: 9, up: [0, 0, 1], paint: (u) => mix(HORNSHELL, HORN.tip, step(0.6, 1, u)) }), placed);
  });
  b.addSculpt(arm, shell([[0, y + 0.02, r - 0.03], [0, y + 0.17 * size, r + 0.12 * size], [0, wrist[0] + 0.07, wrist[1] + 0.02], along2(FINGERS[0], 0.4, LONG[0])], [0.05, 0.1, 0.08, 0.01],
    { arch: 1.25, up: [0, 1, -0.6], steps: 9, across: 6, rings: 3, ringDepth: 0.02, keel: 0.03, thickness: 0.025, rim: LIPS }), placed);
  // Thumb claw at the wrist
  b.addSculpt(arm, tusk([[0, wrist[0] + 0.01, wrist[1]], [0, wrist[0] + 0.1, wrist[1] + 0.01], [0, wrist[0] + 0.16, wrist[1] + 0.07]], [0.034, 0.022, 0.001], { segments: 6, steps: 5, up: [0, 0, 1] }), placed);
  const skin = (from: number, to: number, l0: number, l1: number, folds: number): ReturnType<typeof patch> => patch(5, 7, (u, v) => {
    const angle = from + (to - from) * u;
    const long = (l0 + (l1 - l0) * u) * (1 - 0.2 * Math.sin(u * Math.PI));
    const [x, py, pz] = along2(angle, 0.04 + v * 0.93, long);
    return [x + Math.sin(u * Math.PI) * 0.05 * v, py, pz];
  }, (u, v, p) => {
    const vein = Math.max(0, 1 - Math.abs(Math.sin(u * Math.PI * folds + v * 1.5)) * 4);
    return mix(mix(WEB_DEEP, WEB, step(0.05, 0.5, v + noise3(p[0] * 7, p[1] * 7, p[2] * 7) * 0.2)), WEB_DEEP, Math.max(vein * 0.6, step(0.9, 1, v) * 0.8));
  }, 0.008);
  /** 0..1 across the skin between two fingers, by the angle about the wrist. */
  const between = (from: number, to: number) => (x: number, py: number, z: number): number => {
    const out = x * sin + z * cos - wrist[1];
    const d = Math.hypot(out, py - wrist[0]);
    return Math.max(0, Math.min(1, (Math.atan2(py - wrist[0], out) + (d / (0.7 * size) - 0.3) * 0.35 - from) / (to - from)));
  };
  b.addSculpt(arm, skin(FINGERS[0], FINGERS[1], LONG[0], LONG[1], 2), placed, { skin: { part: mid, weight: between(FINGERS[0], FINGERS[1]) } });
  b.addSculpt(mid, skin(FINGERS[1], FINGERS[2], LONG[1], LONG[2], 2), placed, { skin: { part: low, weight: between(FINGERS[1], FINGERS[2]) } });
  // The last panel runs from the lowest finger back to the tower
  const foot: Vec3 = [0, y - 0.3 * size, r - 0.02];
  b.addSculpt(low, patch(5, 5, (u, v) => {
    const f = along2(FINGERS[2], 0.04 + v * 0.93, LONG[2]);
    const g: Vec3 = [0, wrist[0] + (foot[1] - wrist[0]) * v, wrist[1] + (foot[2] - wrist[1]) * v];
    const sag = Math.sin(u * Math.PI) * v;
    return [f[0] + (g[0] - f[0]) * u + sag * 0.05, f[1] + (g[1] - f[1]) * u + sag * 0.09, f[2] + (g[2] - f[2]) * u];
  }, (u, v) => mix(mix(WEB_DEEP, WEB, step(0.05, 0.6, v) * step(1.05, 0.4, u)), WEB_DEEP, Math.max(0, 1 - Math.abs(Math.sin(u * 7)) * 4) * 0.5), 0.008), placed,
  { skin: { part: arm, weight: (x, py, z) => { const out = x * sin + z * cos - wrist[1]; return Math.max(0, Math.min(1, (-0.12 - Math.atan2(py - wrist[0], out)) / 1.7)); } } });
}

// ---- Ground ----

function addBed(b: ModelBuilder): void {
  const pits: ReadonlyArray<readonly [number, number, number]> = [[0.02, 0.62, 0.12], [1.28, 0.6, 0.09], [2.5, 0.6, 0.1], [3.8, 0.62, 0.085], [5.05, 0.6, 0.11]];
  const pit = (x: number, z: number): { rim: number; hole: number } => {
    let rim = 0;
    let hole = 0;
    for (const [a, r, size] of pits) {
      const d = Math.hypot(x - Math.sin(a) * r, z - Math.cos(a) * r) / size;
      if (d > 2) continue;
      rim = Math.max(rim, Math.exp(-((d - 1) ** 2) * 9));
      hole = Math.max(hole, step(0.95, 0.4, d));
    }
    return { rim, hole };
  };
  const folds = (a: number, x: number, z: number): number => muscle(a + noise3(x * 3, 1, z * 3) * 0.2, 30);
  b.addSculpt('bed', mantle({
    profile: [[0.26, 0.4], [0.37, 0.33], [0.5, 0.24], [0.64, 0.17], [0.78, 0.07], [0.87, -0.04]],
    segments: 80, rows: 18, stretch: (a, v) => 1 + (squarish(a, 0.35) - 1) * v,
    relief: (a, v, x, y, z) => {
      const p = pit(x, z);
      return (folds(a, x, z) - 0.5) * 0.07 * step(1, 0.6, v) + p.rim * 0.06 - p.hole * 0.08 + noise3(x * 5, y * 5, z * 5) * 0.03;
    },
    paint: (a, v, x, y, z) => {
      const p = pit(x, z);
      const n = noise3(x * 7, y * 7, z * 7);
      const skin = mix(mix(Z.hide, Z.hideWet, step(0.6, 1, folds(a, x, z) + n * 0.25) * 0.45), Z.hideDark, step(0.7, 1, v + n * 0.08) + step(0.6, 0.2, folds(a, x, z)) * 0.8);
      return mix(mix(skin, Z.hideWet, p.rim * 0.8), mix(EMBER, SKIN_DARK, 0.3), p.hole);
    },
  })[0]);
}

// ---- Motion. Work changes how far things move, never the clock they run on ----

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const frac = (v: number): number => v - Math.floor(v);
const WAVE = Array.from({ length: WAVES }, (_, i) => `wave${i}`);
const SPORE = Array.from({ length: SPORES }, (_, i) => `spore${i}`);
/** Direction in which it breaks. */
const FALL = 1;

export function animateSpire(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 37;
  const alive = 1 - smooth(s.death * 3);
  const work = s.busy * alive;
  // It sways from the root up, each length later than the one below
  const wide = (1 + 0.5 * work) * alive;
  p.lower.rx = Math.sin(clock * 0.62) * 0.02 * wide;
  p.lower.rz = Math.sin(clock * 0.47 + 1) * 0.022 * wide;
  p.upper.rx = Math.sin(clock * 0.62 - 0.8) * 0.034 * wide;
  p.upper.rz = Math.sin(clock * 0.47 + 0.3) * 0.036 * wide;
  p.upper.ry = Math.sin(clock * 0.38) * 0.06 * wide;
  p.crown.rx = Math.sin(clock * 0.62 - 1.7) * 0.05 * wide;
  p.crown.rz = Math.sin(clock * 0.47 - 0.6) * 0.05 * wide;
  wings(p, s, clock, work, alive);
  light(p, s, clock, work, alive);
  // The caged thing drifts and turns; now and then, or at work, it beats against the skin
  const rouse = Math.max(work, step(0.9, 0.97, Math.sin(clock * 0.53 + 2)) * 0.8) * alive;
  const flap = Math.sin(clock * 13);
  p.imp.ry = Math.sin(clock * 0.31) * 0.9 + rouse * Math.sin(clock * 2.1) * 0.35;
  p.imp.y = Math.sin(clock * 0.8) * 0.02 + rouse * Math.abs(Math.sin(clock * 6.5)) * 0.045;
  p.imp.rx = Math.sin(clock * 0.6) * 0.12 - rouse * 0.15;
  p.impL.rz = Math.sin(clock * 0.9) * 0.08 - 0.25 + rouse * (0.3 + flap * 0.55);
  p.impR.rz = -p.impL.rz;
  p.impL.ry = -0.35 * (1 - rouse);
  p.impR.ry = -p.impL.ry;
  const throb = Math.sin(clock * 1.7) * 0.02 + Math.sin(clock * 5.2) * 0.022 * work;
  p.sac.sx = p.sac.sz = 1 + throb;
  p.sac.sy = 1 - throb * 0.6;
  if (s.build < 1) sprout(p, s.build);
  if (s.death > 0) topple(p, s.death);
}

/** Wings lie wrapped about the tower and breathe; at work they spread and beat one after the other. */
function wings(p: Poses, s: AnimState, clock: number, work: number, alive: number): void {
  for (let i = 0; i < NAMES.length; i++) {
    const { arm, mid, low, sin, cos } = NAMES[i];
    const late = i * 1.15;
    const air = Math.sin(clock * 0.95 - late);
    // One wing at a time shakes itself out
    const turn = frac(clock * 0.115 + i * 0.2) * 9;
    const shake = turn < 1 ? Math.sin(turn * Math.PI) * (1 - work) * alive : 0;
    let open = lerp(0.1 + air * 0.07 + shake * 0.35, 0.92, work);
    if (s.build < 1) open *= smooth((s.build - 0.8) * 5);
    const closed = 1 - open;
    const beat = Math.sin(clock * 3.3 - late);
    const after = Math.sin(clock * 3.3 - late - 0.75);
    const flutter = shake * Math.sin(clock * 24) * 0.14;
    const side = i % 2 ? -1 : 1;
    tip(p[arm], sin, cos, -0.62 * closed + work * beat * 0.36 + flutter);
    p[arm].ry += side * (0.95 * closed + air * 0.05) + work * after * 0.12;
    tip(p[mid], sin, cos, -0.38 * closed + work * after * 0.2 + flutter * 0.7);
    tip(p[low], sin, cos, -0.82 * closed + work * after * 0.32 + flutter);
  }
}

/** Swells of light run up the core and spores leave the tip: a lone faint one at rest, one on the heels of the other at work. */
function light(p: Poses, s: AnimState, clock: number, work: number, alive: number): void {
  const ready = s.build < 1 ? smooth((s.build - 0.85) * 7) : 1;
  for (let i = 0; i < WAVES; i++) {
    const wave = p[WAVE[i]];
    const f = frac(clock * 0.42 + i / WAVES);
    const y = 0.42 + f * 1.6;
    const strength = (i === 0 ? lerp(0.45, 1, work) : work) * ready * alive * Math.min(1, Math.sin(f * Math.PI) * 3);
    const r = coreRadius(y) * lerp(0.7, 1, strength);
    wave.y = y - 1;
    wave.sx = wave.sz = strength > 0.01 ? r : 0.001;
    wave.sy = Math.max(0.001, strength);
  }
  for (let i = 0; i < SPORES; i++) {
    const spore = p[SPORE[i]];
    const f = frac(clock * 0.16 + i / SPORES);
    const a = i * 2.3 + clock * 0.25;
    const out = f * f * 0.55;
    spore.x = Math.sin(a + f * 2) * out + p.crown.rz * -0.9;
    spore.z = Math.cos(a + f * 2) * out + p.crown.rx * 0.9;
    spore.y = f * 0.55 + Math.sin(f * 9 + i) * 0.03;
    spore.ry = f * 4;
    scale(spore, Math.max(0.001, Math.sin(f * Math.PI) * lerp(i % 2 ? 0.6 : 0.85, 1.35, work) * ready * alive));
  }
}

/** Turn a part about the level axis across a bearing; positive tips it outward and down. */
export const tip = (p: PartPose, sin: number, cos: number, angle: number): void => turnAbout(p, cos, 0, -sin, angle);

/** Growth: a bud of cords unwinds upward, the wings follow from below, the sac fills last. */
function sprout(p: Poses, build: number): void {
  const wound = 1 - smooth(build * 1.15);
  p.upper.ry -= wound * 1.5;
  p.crown.ry -= wound * 1.1;
  scale(p.crown, 0.5 + 0.5 * grown(build, 0.35, 0.9));
  scale(p.sac, grown(build, 0.5, 0.98));
  scale(p.imp, grown(build, 0.62, 1));
  for (let i = 0; i < NAMES.length; i++) scale(p[NAMES[i].arm], grown(build, 0.25 + i * 0.07, 0.65 + i * 0.07));
}

/** Death: it strains, cracks half way up, and the top folds over and strikes the ground while the light runs out of it. */
function topple(p: Poses, death: number): void {
  const strain = smooth(death * 5);
  const fall = Math.max(0, Math.min(1, (death - 0.14) / 0.4));
  const swing = fall < 1 ? fall * fall : 1 - Math.max(0, Math.sin((death - 0.54) * 22)) * 0.05 * Math.max(0, 1 - (death - 0.54) * 6);
  const s = Math.sin(FALL);
  const c = Math.cos(FALL);
  tip(p.upper, s, c, -strain * 0.08 * (1 - fall) + swing * 2.2);
  p.upper.y = Math.sin(fall * Math.PI) * 0.05;
  tip(p.crown, s, c, -swing * 0.55 - Math.sin(fall * Math.PI) * 0.25);
  tip(p.lower, s, c, -strain * 0.05 + smooth(death * 1.6 - 0.6) * 0.16);
  p.lower.sy = 1 - 0.16 * smooth(death * 1.7 - 0.7);
  // The wound glows and dies away
  const wound = strain * (1 - smooth(death * 1.4 - 0.35));
  p.wave0.y = JOINTS[1] - 0.06 - 1;
  p.wave0.sx = p.wave0.sz = Math.max(0.001, wound * 0.2);
  p.wave0.sy = Math.max(0.001, wound * 0.6);
  const burst = smooth((death - 0.5) * 7);
  scale(p.sac, Math.max(0.001, 1 - burst));
  p.imp.y -= burst * 0.12;
  p.impL.rz = lerp(p.impL.rz, -1.2, burst);
  p.impR.rz = -p.impL.rz;
  // Wings go limp
  for (let i = 0; i < NAMES.length; i++) {
    const { arm, mid, low, sin, cos } = NAMES[i];
    const limp = smooth(death * 3 - i * 0.25);
    tip(p[arm], sin, cos, lerp(-0.56, 0.75, limp));
    tip(p[mid], sin, cos, -0.3 * limp - 0.38 * (1 - limp));
    tip(p[low], sin, cos, -0.75);
  }
  p.root.sy *= 1 - 0.12 * smooth(death * 2 - 1);
}
