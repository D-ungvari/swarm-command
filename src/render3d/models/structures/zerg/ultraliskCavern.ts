import { ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type Model, type Poses, type Sculpt, type Surface, type Vec3 } from '../../../kit';
import { cuffedHorn, HORN, mantle, patch, strand } from './denKit';
import { addRoots, along, blink, breath, growBody, grown, loft, mix, muscle, polar, scale, shell, step, sway, tusk, Z } from './shared';

// ---- Colours ----

const MOSS = tint(S.flesh, 0x5f6a32, { rough: 0.44 });
const MOSS_PALE = tint(S.flesh, 0x99a058, { rough: 0.42 });
const MOSS_DARK = tint(S.fleshDark, 0x20261a, { rough: 0.5 });
const CARAPACE = tint(S.chitin, 0x3c2c22, { rough: 0.44 });
/** Worn borders keep the owner's colour, so that plates still carry it when only their lips are left in the distance. */
const EDGE: Surface = { ...S.chitinTeam, color: 0xb48494, team: 0.62, rough: 0.42 };
const BRONZE = tint(S.bone, 0x7a5630, { detail: Z.boneTip.detail, rough: 0.4 });
const RIB = tint(S.bone, 0x9c8052, { detail: Z.boneTip.detail, rough: 0.46 });
const RIB_DARK = tint(S.bone, 0x4a3722, { detail: Z.boneTip.detail, rough: 0.55 });
const DARK = tint(S.fleshDark, 0x120a06, { rough: 1 });
/** Trodden ground, dry so that it holds no light. */
const FLOOR = tint(S.concrete, 0x26160c, { rough: 1 });
const BEAST = tint(S.flesh, 0x4a3230, { rough: 0.44 });
const CRUST = tint(S.concrete, 0x3b2f26, { rough: 0.9 });
const CRUST_PALE = tint(S.concrete, 0x6e5a44, { rough: 0.9 });
const EYE: Surface = { ...S.eye, glow: 4.5 };

// ---- Measures ----

/** Cross-sections of the vault from behind over the roof to the lip of the mouth and back down its throat. */
const HULL = {
  /** Z on the ground and at the top; the mouth leans back so that one can look into it from above. */
  low: [-1.36, -1.33, -1.12, -0.72, -0.25, 0.25, 0.68, 0.9, 0.86, 0.6, 0.15, -0.35, -0.6],
  high: [-1.3, -1.2, -1.0, -0.66, -0.26, 0.14, 0.43, 0.55, 0.5, 0.36, 0.05, -0.35, -0.6],
  width: [0.45, 0.82, 1.05, 1.17, 1.21, 1.18, 1.1, 1.0, 0.86, 0.78, 0.68, 0.5, 0.05],
  height: [0.03, 0.36, 0.68, 0.9, 1.0, 1.0, 0.95, 0.85, 0.72, 0.66, 0.58, 0.42, 0.04],
} as const;
/** Where the roof turns into the throat, as a share of the sections. */
const LIP = 7 / 12;

const RIBS = 4;
/** Z of each rib, front to back, and its thickness. */
const RIB_Z = [0.43, -0.03, -0.47, -0.88] as const;
const RIB_R = [0.125, 0.102, 0.1, 0.084] as const;
/** How far the top of each rib leans forward. */
const RIB_LEAN = [0.05, 0.02, -0.03, -0.07] as const;

/** Smooth curve through evenly spaced values. */
function through(values: ReadonlyArray<number>, t: number): number {
  const f = Math.max(0, Math.min(1, t)) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(f));
  const k = f - i;
  const [a, b, c, d] = [values[Math.max(0, i - 1)], values[i], values[i + 1], values[Math.min(values.length - 1, i + 2)]];
  return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)));
}

/** Half width and height of the roof over a given z. */
function roof(z: number): readonly [number, number] {
  let lo = 0;
  let hi = LIP;
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (through(HULL.high, m) < z) lo = m; else hi = m; }
  return [through(HULL.width, lo), through(HULL.height, lo)];
}

const NAMES = Array.from({ length: RIBS }, (_, i) => [`rib${i}L`, `rib${i}R`] as const);
const SLABS: ReadonlyArray<readonly [number, number, number]> = [[-0.31, 1.13, 0.29], [0.34, 1.08, 0.33], [1.2, 0.24, 0.2], [-1.22, -0.2, 0.21]];
const SLAB = SLABS.map((_, i) => `slab${i}`);
const DUST = ['dust0', 'dust1', 'dust2'] as const;
/** How far the beast lies back in the dark; it is modelled with its head in the mouth. */
const LAIR = 0.56;

/** Low vault of ribs and shell over a cave that something enormous lives in; two scythes lie across its door. */
export function ultraliskCavern(): Model {
  const b = new ModelBuilder();
  b.part('root').part('vault', [0, 0, -0.2], 'root').part('brow', [0, 0.9, 0.3], 'vault')
    .part('head', [0, 0.34, 0.5], 'root').part('jaw', [0, 0.24, 0.56], 'head').part('eyes', [0, 0.45, 0.86], 'head')
    .part('tuskL', [0.86, 0.36, 0.56], 'root').part('tuskR', [-0.86, 0.36, 0.56], 'root');
  NAMES.forEach(([l, r], i) => {
    const [w] = roof(RIB_Z[i]);
    b.part(l, [w + 0.06, 0, RIB_Z[i]], 'root').part(r, [-w - 0.06, 0, RIB_Z[i]], 'root');
  });
  SLABS.forEach(([x, z], i) => b.part(SLAB[i], [x, 0, z], 'root'));
  DUST.forEach((name, i) => b.part(name, [-0.34 + i * 0.36, 0.82, 0.64], 'root'));

  addVault(b);
  addRibs(b);
  addMouth(b);
  addBeast(b);
  addTusks(b);
  addGround(b);
  return b.build({ height: 1.5, radius: 1.5 }, animate);
}

// ---- Vault ----

function addVault(b: ModelBuilder): void {
  /** 1 between two ribs, 0 under them. */
  const between = (z: number): number => {
    let d = 9;
    for (const rib of RIB_Z) d = Math.min(d, Math.abs(z - rib));
    return Math.min(1, d / 0.2);
  };
  const fibre = (x: number, y: number, z: number): number => muscle(z * 19 + noise3(x * 2.4, y * 2.4, z * 2.4) * 1.6 + y * 1.2, 2);
  b.addSculpt('vault', patch(52, 40, (u, v) => {
    const q = u * Math.PI;
    const up = Math.sin(q) ** 0.82;
    const w = through(HULL.width, v);
    const h = through(HULL.height, v);
    const low = through(HULL.low, v);
    const z = low + (through(HULL.high, v) - low) * Math.sin(q);
    const x = Math.cos(q) * w;
    const y = up * h;
    const outside = step(LIP + 0.04, LIP - 0.08, v);
    const toes = step(0.35, 0, y) * (0.5 + noise3(x * 4, 3, z * 5)) * 0.1;
    const swell = outside * (0.07 * between(z) - 0.02 + (fibre(x, y, z) - 0.6) * 0.05 + toes) + noise3(x * 4, y * 4, z * 4) * 0.035 - (1 - outside) * 0.02 * Math.abs(Math.sin(v * 60));
    return [x * (1 + swell), y * (1 + swell) - 0.03, z];
  }, (_u, v, [x, y, z]) => {
    const n = noise3(x * 5, y * 5, z * 5);
    const skin = mix(MOSS_DARK, mix(MOSS, MOSS_PALE, step(0.3, 0.9, between(z) + n * 0.5) * step(0.1, 0.5, y)), step(0.15, 0.8, fibre(x, y, z) + n * 0.2));
    const outer = mix(skin, S.fleshDark, step(0.24, 0.02, y + n * 0.06));
    const gum = mix(outer, Z.gutDark, step(LIP - 0.07, LIP, v));
    return mix(gum, DARK, step(LIP - 0.03, LIP + 0.05, v));
  }));

  // Shell between the ribs: each piece hangs from the ridge and overlaps the next
  for (let i = 0; i < RIBS; i++) {
    const z = i < RIBS - 1 ? (RIB_Z[i] + RIB_Z[i + 1]) / 2 : -0.99;
    const [w, h] = roof(z);
    const plate = tier([[0.05, h + 0.05, z], [w * 0.45, h * 0.94 + 0.06, z], [w * 0.83, h * 0.68 + 0.05, z], [w * 1.02, h * 0.42, z - 0.01], [w * 1.08, h * 0.27, z - 0.01]],
      [0.2, 0.26, 0.26, 0.18, 0.03], { height: 0.13, laps: 3, steps: 15, across: 9, up: [0.4, 1, 0], thickness: 0.06 });
    b.addSculpt('vault', plate.sculpt, {}, { mirror: true });
    const { at, normal } = plate.surface(0.66, 0);
    cuffedHorn(b, 'vault', at, [normal[0] * 0.2, normal[1] * 0.2 + 0.03, normal[2] * 0.2], 0.055, { cuff: EDGE, segments: 7, steps: 6, curl: [0, 0.07, -0.02] }, {}, true);
  }
}

/** Bone arches, each in two halves that meet at a knuckle on the ridge; half of one is what falls in at the end. */
function addRibs(b: ModelBuilder): void {
  RIB_Z.forEach((z, i) => {
    const [w, h] = roof(z);
    const r = RIB_R[i];
    const [left, right] = NAMES[i];
    const lean = RIB_LEAN[i];
    const path: Vec3[] = [[w + 0.02, -0.06, z + 0.06], [w + 0.12, h * 0.34, z + 0.05], [w * 0.95, h * 0.74 + 0.05, z + lean * 0.5], [w * 0.52, h + 0.05, z + lean], [-0.03, h + 0.09, z + lean]];
    // Long bones end to end: each swells where it meets the next, with a dark seam between them
    const near = (u: number): number => Math.abs(u * 5 - Math.round(u * 5)) / 5;
    const joint = (u: number): number => (u < 0.1 || u > 0.95 ? 0 : Math.exp(-((near(u) / 0.034) ** 2)));
    const half = strand(path, {
      segments: 12, steps: 38, up: [1, 0, 0],
      radius: (u) => r * along([1.55, 1.12, 0.92, 0.88, 0.9, 0.86, 0.8, 0.76, 0.72, 0.8], u) * (1 + 0.3 * joint(u)) * (1 + 0.05 * noise3(u * 9, i, 2)),
      // A raised keel along the back, hollow flanks
      shape: (u, a) => 1 + 0.55 * Math.max(0, Math.cos(a)) ** 3 - 0.3 * Math.sin(a) ** 4 * Math.sin(Math.min(1, u * 1.3) * Math.PI),
      paint: (u, a, x, y, zz) => {
        const n = noise3(x * 6, y * 6, zz * 6);
        const grain = noise3(u * 5, Math.cos(a) * 5 + i * 3, Math.sin(a) * 5);
        const worn = step(0.12, 0.7, u + n * 0.12) * (0.3 + 0.7 * Math.max(0, Math.cos(a)) ** 1.5) * (0.85 + 0.35 * noise3(u * 26, a * 1.5, i));
        const bone = mix(RIB_DARK, mix(RIB, HORN.tip, step(0.6, 1, worn + n * 0.15) * 0.45), 0.2 + worn * 0.8);
        return mix(mix(bone, RIB_DARK, Math.max(u > 0.1 && near(u) < 0.007 ? 0.85 : 0, step(0.25, 0.5, grain) * 0.6, step(-0.2, -0.75, Math.cos(a)) * 0.8)), S.fleshDark, step(0.09, 0.0, u));
      },
    })[0];
    b.addSculpt(left, half, {}, { mirror: right });
    // Spur on the shoulder and a splayed foot of claws
    cuffedHorn(b, left, [w + 0.1 + r * 0.6, h * 0.5, z + 0.04], [0.11, 0.16, 0.0], 0.062, { cuff: RIB_DARK, segments: 7, steps: 6, curl: [0, 0.1, -0.02] }, {}, right);
    for (const [dx, dz] of [[0.13, 0.05], [0.07, 0.15], [0.07, -0.09]] as const) {
      const claw = tusk([[w + 0.06, 0.09, z + 0.05], [w + 0.08 + dx * 0.6, 0.1, z + 0.05 + dz * 0.7], [Math.min(1.46, w + 0.08 + dx * 1.3), -0.03, z + 0.05 + dz * 1.3]], [0.07, 0.055, 0.004],
        { segments: 6, steps: 6, paint: (u) => mix(RIB_DARK, HORN.tip, step(0.35, 1, u)) });
      b.addSculpt(left, claw, {}, { mirror: right });
    }
    // Knuckle on the ridge
    b.addSculpt(left, strand([[0, h + 0.04, z + lean + 0.15], [0, h + 0.11, z + lean + 0.06], [0, h + 0.13, z + lean - 0.06], [0, h + 0.05, z + lean - 0.19]], {
      segments: 10, steps: 8, up: [0, 1, 0], radius: (u) => r * along([0.5, 1.3, 1.5, 1.1, 0.4], u), shape: (_u, a) => 1 + 0.16 * Math.cos(a * 4),
      paint: (u, a) => mix(RIB_DARK, RIB, 0.3 + 0.7 * Math.max(0, Math.cos(a)) * Math.sin(u * Math.PI)),
    })[0]);
    b.addSculpt(left, tusk([[0, h + 0.1, z + lean], [0, h + 0.27, z + lean - 0.06], [0, h + 0.37 - i * 0.02, z + lean - 0.23]], [r * 0.8, r * 0.52, 0.002], { segments: 7, steps: 7, rings: 4, paint: (u) => mix(RIB_DARK, HORN.tip, step(0.3, 1, u)) }));
  });
}

/** Overhanging brow and the teeth around the door. */
function addMouth(b: ModelBuilder): void {
  const [, h] = roof(0.3);
  const brow = tier([[0, h + 0.06, 0.12], [0, h + 0.1, 0.36], [0, h + 0.02, 0.58], [0, h - 0.1, 0.74]], [0.3, 0.46, 0.4, 0.05], { height: 0.2, laps: 3, steps: 14, across: 13 });
  b.addSculpt('brow', brow.sculpt);
  for (const [u, v, l, r] of [[0.52, 0.42, 0.24, 0.08], [0.62, 0.86, 0.17, 0.055]] as const) {
    const { at, normal } = brow.surface(u, v);
    cuffedHorn(b, 'brow', at, [normal[0] * l, normal[1] * l, (normal[2] + 0.7) * l], r, { cuff: EDGE, segments: 8, steps: 7, curl: [0, l * 0.4, 0] }, {}, true);
  }
  const FANGS = 11;
  for (let i = 0; i < FANGS; i++) {
    const n = noise3(i * 4.7, 2, 9);
    const q = (0.14 + ((i + 0.5) / FANGS) * 0.72) * Math.PI;
    const l = (0.17 + n * 0.05) * (i % 2 ? 0.72 : 1.15);
    const x = Math.cos(q) * 0.93;
    const y = Math.sin(q) ** 0.82 * 0.79;
    const z = 0.89 - 0.35 * Math.sin(q);
    b.addSculpt('vault', tusk([[x, y + 0.03, z - 0.04], [x * 0.97, y - l * 0.45, z + 0.05], [x * 0.92, y - l, z + 0.03]], [0.052, 0.04, 0.002], { segments: 6, steps: 5, up: [0, 0, 1], paint: (u) => mix(RIB_DARK, HORN.tip, step(0.1, 0.8, u)) }));
  }
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.6 + i * 0.14);
      const l = 0.27 - i * 0.05;
      b.addSculpt('root', tusk([[x, -0.05, 0.93 - i * 0.02], [x * 1.01, l * 0.55, 0.99 - i * 0.02], [x * 0.95, l, 0.92 - i * 0.02]], [0.07 - i * 0.008, 0.05, 0.002], { segments: 6, steps: 6, up: [0, 0, 1], paint: (u) => mix(RIB_DARK, HORN.tip, step(0.25, 0.9, u)) }));
    }
  }
}

// ---- What lives there ----

/** Tusked head, modelled with its brow in the mouth of the cave. */
function addBeast(b: ModelBuilder): void {
  b.addSculpt('head', strand([[0, 0.36, 0.02], [0, 0.4, 0.4], [0, 0.42, 0.68], [0, 0.35, 0.94], [0, 0.26, 1.08]], {
    segments: 16, steps: 16, up: [0, 1, 0], radius: (u) => along([0.24, 0.26, 0.25, 0.23, 0.16, 0.05], u),
    shape: (u, a) => 1 + 0.18 * Math.abs(Math.sin(a)) + 0.05 * Math.sin(u * 46) * Math.max(0, -Math.cos(a) + 0.4),
    paint: (u, a, x, y, z) => mix(S.fleshDark, BEAST, step(-0.5, 0.6, Math.cos(a) + noise3(x * 9, y * 9, z * 9) * 0.6) * (0.5 + u * 0.5)),
  })[0]);
  // Shield over brow and nape
  const shield = tier([[0, 0.62, 0.22], [0, 0.68, 0.5], [0, 0.63, 0.76], [0, 0.5, 0.96], [0, 0.38, 1.12]], [0.16, 0.3, 0.27, 0.17, 0.02], { height: 0.12, laps: 4, steps: 16, across: 9, thickness: 0.05 });
  b.addSculpt('head', shield.sculpt);
  for (let i = 0; i < 2; i++) b.addSculpt('head', tusk([[0, 0.72 - i * 0.05, 0.62 + i * 0.2], [0, 0.84 - i * 0.08, 0.66 + i * 0.2], [0, 0.9 - i * 0.1, 0.6 + i * 0.2]], [0.045, 0.03, 0.001], { segments: 6, steps: 5, up: [0, 0, 1] }));
  // Two pairs of tusks: long ones that hook in before the snout, short ones under them
  const long = kaiser([[0.2, 0.32, 0.66], [0.38, 0.29, 0.78], [0.47, 0.3, 0.98], [0.4, 0.38, 1.2], [0.2, 0.5, 1.3]], 0.1, 0.17);
  const short = tusk([[0.15, 0.25, 0.8], [0.28, 0.2, 0.94], [0.27, 0.24, 1.1], [0.17, 0.33, 1.17]], [0.055, 0.048, 0.032, 0.002], { segments: 7, steps: 9, rings: 5, paint: (u) => mix(BRONZE, HORN.tip, step(0.2, 0.9, u)) });
  b.addSculpt('head', long, {}, { mirror: true }).addSculpt('head', short, {}, { mirror: true });
  b.addSculpt('jaw', strand([[0, 0.24, 0.5], [0, 0.2, 0.76], [0, 0.17, 0.96], [0, 0.2, 1.05]], {
    segments: 10, steps: 8, up: [0, 1, 0], radius: (u) => along([0.16, 0.15, 0.11, 0.03], u), shape: (_u, a) => 1 - 0.35 * Math.abs(Math.cos(a)), paint: () => S.fleshDark,
  })[0]);
  for (let i = 0; i < 4; i++) {
    b.addSculpt('jaw', tusk([[0.05 + i * 0.03, 0.2, 1.02 - i * 0.08], [0.06 + i * 0.033, 0.28, 1.04 - i * 0.08]], [0.02, 0.002], { segments: 5, steps: 3, up: [0, 0, 1], paint: () => HORN.tip }), {}, { mirror: true });
  }
  // Eyes sit in dark sockets at the sides of the brow and look forward and up
  const eye = strand([[0.15, 0.435, 0.83], [0.165, 0.45, 0.875], [0.17, 0.458, 0.9]], { segments: 9, steps: 5, up: [1, 0, 0], radius: (u) => 0.075 * Math.sqrt(Math.max(0, 1 - u * u)), shape: (_u, a) => 1 - 0.3 * Math.abs(Math.sin(a)), paint: () => EYE })[0];
  b.addSculpt('eyes', eye, {}, { mirror: true });
}

// ---- Tusks at the door ----

function addTusks(b: ModelBuilder): void {
  const side = { mirror: 'tuskR' } as const;
  b.addSculpt('tuskL', kaiser([[0.72, 0.42, 0.44], [1.02, 0.46, 0.68], [1.24, 0.36, 0.96], [1.16, 0.25, 1.24], [0.84, 0.24, 1.36], [0.44, 0.34, 1.36]], 0.19, 0.34), {}, side);
  const from: Vec3 = [0.8, 0.38, 0.3];
  const to: Vec3 = [1.08, 0.46, 0.74];
  const mid: Vec3 = [0.93, 0.47, 0.5];
  b.addSculpt('tuskL', loft([from, mid, to], {
    segments: 16, steps: 10, up: [0, 1, 0],
    section: (u, j) => {
      const q = (j / 16) * TAU;
      const size = 0.21 * (1.05 - u * 0.28 + Math.sin(u * 3) * 0.12) * (u > 0.96 ? 0.8 : 1) * (0.92 + muscle(q + u * 0.8, 10) * 0.14);
      return [Math.cos(q) * size * 1.1, Math.sin(q) * size];
    },
    paint: (u, j, x, y, z) => mix(MOSS_DARK, mix(MOSS, Z.gut, step(0.4, 0.95, u + noise3(x * 6, y * 6, z * 6) * 0.15)), step(0.1, 0.7, muscle((j / 16) * TAU + u * 0.8, 10))),
  }), {}, side);
  b.addSculpt('tuskL', tier([[0.68, 0.58, 0.32], [0.9, 0.7, 0.5], [1.1, 0.61, 0.74], [1.22, 0.5, 0.88]], [0.15, 0.23, 0.18, 0.02], { height: 0.12, laps: 3, steps: 12, across: 9, up: [0.3, 1, 0], thickness: 0.05 }).sculpt, {}, side);
}

// ---- Ground ----

function addGround(b: ModelBuilder): void {
  // Floor of the cave, worn dark where the beast goes in and out
  b.addSculpt('root', mantle({
    profile: [[0.01, 0.015], [0.3, 0.018], [0.55, 0.014], [0.8, 0.005], [0.9, -0.03]], segments: 28, rows: 6, stretch: (a) => 1 + noise3(Math.sin(a) * 3, 5, Math.cos(a) * 3) * 0.12,
    paint: (_a, v, x, _y, z) => mix(FLOOR, CRUST, step(0.3, 0.95, v + noise3(x * 6, 2, z * 6) * 0.3)),
  })[0], { at: [0, 0, 0.55] });
  addRoots(b, 'root', 12, 1.05, 1.42, 0.075, 33, 0.36, 0.55);
  // Plates of crust broken up by what moves below
  SLABS.forEach(([x, z, size], i) => {
    const corner = (a: number): number => 1 + 0.16 * Math.cos(a * 5 + i * 1.7) + noise3(Math.sin(a) * 2 + i * 3, 1, Math.cos(a) * 2) * 0.22;
    b.addSculpt(SLAB[i], mantle({
      profile: [[0.02, 0.085], [size * 0.55, 0.095], [size * 0.9, 0.075], [size, 0.03], [size * 0.94, -0.08]], segments: 20, rows: 7, stretch: corner,
      relief: (_a, v, px, _y, pz) => noise3(px * 9 + i, 2, pz * 9) * 0.028 * step(0.9, 0.5, v),
      paint: (_a, v, px, y, pz) => mix(mix(CRUST, CRUST_PALE, step(0, 0.7, noise3(px * 8 + i, 3, pz * 8) + v * 0.4)), DARK, step(0.8, 1, v)),
    })[0], { at: [x, 0, z] });
    for (let k = 0; k < 2; k++) {
      const a = i * 2 + k * 2.6;
      b.addSculpt(SLAB[i], tusk([[x + Math.sin(a) * size * 0.8, 0.0, z + Math.cos(a) * size * 0.8], [x + Math.sin(a) * size * 0.95, 0.12, z + Math.cos(a) * size * 0.95], [x + Math.sin(a) * size * 0.9, 0.2, z + Math.cos(a) * size * 0.9]], [0.035, 0.026, 0.002], { segments: 5, steps: 5, paint: (u) => mix(RIB_DARK, RIB, u) }));
    }
  });
  DUST.forEach((name, i) => {
    for (let k = 0; k < 6; k++) {
      const p = polar(k * 2.4 + i, 0.035 + (k % 3) * 0.03, 0.82 + (k % 4) * 0.045);
      b.addSculpt(name, tusk([[p[0] - 0.34 + i * 0.36, p[1], p[2] + 0.64], [p[0] - 0.33 + i * 0.36, p[1] + 0.03, p[2] + 0.64]], [0.006, 0.02 - (k % 3) * 0.004, 0.005], { segments: 5, steps: 3, up: [0, 0, 1], paint: () => CRUST_PALE }));
    }
  });
}

// ---- Motion ----

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const frac = (v: number): number => v - Math.floor(v);

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 41;
  const alive = 1 - smooth(s.death * 5);
  const work = s.busy * alive;
  // One slow breath runs through the vault from front to back
  const air = sway(s, 0.62, 1.05) * alive;
  p.vault.sy = 1 + air * (0.022 + work * 0.012);
  p.vault.sx = 1 + air * 0.012;
  p.brow.rx = -sway(s, 0.62, 1.05, 0.6) * 0.03 * alive - work * Math.max(0, Math.sin(clock * 1.9 - 0.6)) * 0.17;
  for (let i = 0; i < RIBS; i++) {
    const lift = sway(s, 0.62, 1.05, -0.5 - i * 0.55) * (0.02 + work * 0.012) * alive;
    p[NAMES[i][0]].rz = -lift;
    p[NAMES[i][1]].rz = lift;
    p[NAMES[i][0]].sy = p[NAMES[i][1]].sy = 1 + lift * 0.8;
  }
  beast(p, clock, work, alive);
  // Scythes shift their weight at rest; at work they grate against each other
  const grind = Math.sin(clock * 1.9);
  const rasp = Math.sin(clock * 31) * 0.012 * work * Math.max(0, grind);
  p.tuskL.ry = Math.sin(clock * 0.37) * 0.035 - work * (0.02 + 0.2 * grind) + rasp;
  p.tuskR.ry = Math.sin(clock * 0.33 + 1) * 0.035 + work * (0.02 + 0.2 * Math.sin(clock * 1.9 - 0.5)) + rasp;
  p.tuskL.rz = air * 0.012 + work * 0.05 * Math.sin(clock * 1.9 + 1.2);
  p.tuskR.rz = -air * 0.012 - work * 0.05 * Math.sin(clock * 1.9 + 0.7);
  // The ground gives a little over every breath and is thrown about at work
  for (let i = 0; i < SLABS.length; i++) {
    const slab = p[SLAB[i]];
    const heave = Math.max(0, Math.sin(clock * 1.9 - i * 1.3));
    slab.y = Math.sin(clock * 0.62 - i) * 0.004 + work * heave * (0.13 - i * 0.014);
    slab.rx = work * Math.sin(clock * 1.9 - i * 1.3 + 0.6) * 0.2 * (i % 2 ? -1 : 1);
    slab.rz = work * Math.sin(clock * 1.9 - i * 1.3) * 0.16;
  }
  // Dust trickles from the brow
  for (let i = 0; i < DUST.length; i++) {
    const dust = p[DUST[i]];
    const f = frac(clock * 0.23 + i * 0.37) / 0.3;
    const g = frac(clock * 0.61 + i * 0.37) / 0.8;
    const t = work > 0.5 ? g : f;
    const on = t < 1 ? Math.min(1, t * 12) * Math.min(1, (1 - t) * 6) : 0;
    dust.y = -0.8 * Math.min(1, t) ** 1.7;
    dust.sx = dust.sz = Math.max(0.001, on * (0.8 + t * 0.9));
    dust.sy = Math.max(0.001, on * (1 + t));
  }
  if (s.build < 1) erupt(p, s.build);
  if (s.death > 0) caveIn(p, s.death);
}

/** It shifts in its sleep and opens its eyes now and then; at work it shoves its head into the door, again and again. */
function beast(p: Poses, clock: number, work: number, alive: number): void {
  const f = frac(clock / 9.5);
  const awake = Math.max(step(0.1, 0.13, f) * step(0.5, 0.46, f), work);
  const stir = step(0.04, 0.16, f) * step(0.6, 0.46, f) * (1 - work);
  const push = Math.sin(clock * 1.9 - 0.6);
  const shove = work * (0.88 + 0.46 * push);
  p.head.z = -LAIR * (1 - shove) + stir * 0.3;
  // It comes near enough to be seen from above, and lifts its brow
  p.head.x = Math.sin(clock * 0.27) * 0.09 * (1 - work * 0.7);
  p.head.y = Math.sin(clock * 0.62) * 0.012 + work * push * 0.02;
  p.head.ry = Math.sin(clock * 0.27 + 0.8) * 0.16 * (1 - work) + work * Math.sin(clock * 0.95) * 0.2;
  p.head.rz = work * Math.sin(clock * 0.95 + 0.7) * 0.09;
  p.head.rx = -work * push * 0.1 - stir * 0.16;
  p.jaw.rx = 0.03 + work * Math.max(0, push) * 0.38;
  p.eyes.sy = Math.max(0.02, awake * (1 - blink(clock, 3) * 0.95) * alive);
}

/** Growth: a blister of flesh, then the ribs break through one by one and close over it; the scythes come last. */
function erupt(p: Poses, build: number): void {
  p.vault.sy *= 0.55 + 0.45 * smooth(build * 1.3);
  for (let i = 0; i < RIBS; i++) {
    const g = grown(build, 0.14 + i * 0.13, 0.42 + i * 0.13);
    const open = 1 - Math.min(1, g);
    for (let k = 0; k < 2; k++) {
      const rib = p[NAMES[i][k]];
      scale(rib, 0.3 + 0.7 * g);
      rib.rz += (k ? 1 : -1) * open * 0.7;
      rib.y = -open * 0.3;
    }
  }
  scale(p.brow, grown(build, 0.55, 0.9));
  const t = grown(build, 0.66, 1);
  scale(p.tuskL, t);
  scale(p.tuskR, t);
  if (build < 0.9) p.eyes.sy = 0.02;
}

/** How each half of a rib comes to lie: over, forward, turned. No two alike. */
const FALLEN: ReadonlyArray<readonly [number, number, number]> = [[0.72, 0.3, -0.2], [0.5, 0.42, 0.34], [0.58, -0.2, 0.36], [0.74, -0.34, 0.1], [0.62, 0.5, -0.28], [0.8, 0.1, 0.4], [0.86, -0.3, -0.2], [0.7, 0.2, -0.45]];

/** Death: from the door inward each pair of ribs gives way and falls in, the vault sinks after them and buries the beast. */
function caveIn(p: Poses, death: number): void {
  for (let i = 0; i < RIBS; i++) {
    for (let k = 0; k < 2; k++) {
      const t = Math.max(0, Math.min(1, (death - 0.06 - i * 0.15 - k * 0.05) / 0.2));
      const drop = t * t;
      const settle = t >= 1 ? 0 : Math.sin(t * Math.PI * 3) * 0.02;
      const rib = p[NAMES[i][k]];
      const side = k ? -1 : 1;
      const [over, pitch, twist] = FALLEN[i * 2 + k];
      rib.rz += side * (drop * over + settle);
      rib.rx = drop * pitch;
      rib.ry = drop * twist;
      rib.y = -drop * 0.05;
    }
  }
  const sink = smooth((death - 0.12) * 1.45);
  p.vault.sy = lerp(p.vault.sy, 0.34, sink);
  p.vault.rx = 0.09 * Math.sin(sink * 2.2);
  p.vault.rz = -0.075 * sink;
  p.vault.sx = lerp(p.vault.sx, 1.06, sink);
  const fall = Math.max(0, Math.min(1, (death - 0.08) / 0.2));
  p.brow.y = -fall * fall * 0.16;
  p.brow.rx = fall * fall * 0.22;
  // It rears once into the door before the roof comes down on it
  const lunge = Math.sin(Math.min(1, death * 3.2) * Math.PI * 0.5);
  p.head.z = lerp(p.head.z, -0.04, lunge);
  const down = smooth((death - 0.24) * 5);
  p.head.rx = lerp(-0.25 * lunge, -0.1, down);
  p.head.y = -0.2 * down;
  p.head.rz = 0.3 * down;
  p.jaw.rx = 0.4 * lunge;
  p.eyes.sy = Math.max(0.02, 1 - smooth((death - 0.45) * 5));
  const limp = smooth((death - 0.3) * 2);
  p.tuskL.rz = -0.22 * limp;
  p.tuskR.rz = 0.22 * limp;
  p.tuskL.ry = 0.3 * limp;
  p.tuskR.ry = -0.24 * limp;
}

// ---- Shapes ----

/** Scythe with a thick ribbed back on the outside of its curve and a thin notched edge on the inside; modelled on the +X side. */
function kaiser(points: ReadonlyArray<Vec3>, thick: number, deep: number): Sculpt {
  const SEGMENTS = 14;
  const NOTCHES = 15;
  const depth = [0.6, 0.7, 0.95, 1.05, 0.95, 0.66, 0.02];
  const width = [1, 0.95, 0.8, 0.66, 0.52, 0.34, 0.02];
  // Around the section: 0 is the cutting edge, half way is the back
  const across = (j: number): number => Math.abs(j / SEGMENTS - 0.5) * 2;
  return loft(points, {
    segments: SEGMENTS, steps: 44, up: [0, 1, 0],
    section: (u, j) => {
      const q = (j / SEGMENTS) * -TAU;
      const edge = across(j);
      const notch = u * NOTCHES - Math.floor(u * NOTCHES);
      const bite = step(0.25, 0.4, u) * step(1, 0.93, u);
      const w = along(width, u) * thick * 0.5 * Math.sin(q) * (1 - step(0.5, 0.95, edge) * 0.55);
      const rib = (1 - notch) * 0.016 * step(0.75, 0.3, edge) * step(1, 0.7, u);
      const d = Math.cos(q) * deep * 0.5 * along(depth, u) + (edge > 0.99 ? (notch * 0.05 - 0.01) * bite : 0) - rib * (edge < 0.4 ? 1 : 0);
      return [w * (1 + rib * 6), d];
    },
    paint: (u, j, x, y, z) => {
      const edge = across(j);
      const n = noise3(x * 9, y * 9, z * 9);
      const horn = mix(HORN.root, mix(BRONZE, HORN.tip, step(0.35, 1, u + n * 0.12)), step(0.02, 0.3, u));
      return mix(mix(horn, HORN.root, step(0.3, 0.0, edge) * 0.55 * (1 - u)), HORN.tip, step(0.72, 1, edge) * step(0.15, 0.4, u) * 0.85);
    },
  });
}

interface Tier {
  sculpt: Sculpt;
  /** Point and normal on the outer face; `u` along the plate, `v` -1..1 across it. */
  surface: (u: number, v: number) => { at: Vec3; normal: Vec3 };
}

/** Gabled carapace plate grown in overlapping laps with stepped, jagged edges; streaks of the owner's colour run down its slopes. */
function tier(points: ReadonlyArray<Vec3>, widths: ReadonlyArray<number>, o: { height: number; laps: number; steps: number; across: number; up?: Vec3; thickness?: number }): Tier {
  const { height, laps, across } = o;
  const segments = (across + 1) * 2;
  const thickness = o.thickness ?? 0.085;
  const up = o.up ?? [0, 1, 0];
  const widest = Math.max(...widths);
  const lap = (u: number): number => u * laps - Math.floor(u * laps);
  // Ridge, broken shoulder, steep hem
  const gable = (v: number): number => along([1, 0.84, 0.74, 0.5, 0.2, 0], Math.abs(v));
  const offset = (u: number, v: number): readonly [number, number] => {
    const w = along(widths, u);
    const f = lap(u);
    const span = w * (0.9 + f * 0.16 * step(1, 0.85, u));
    const fold = Math.sin(v * 13 + Math.sin(u * 9) * 1.5) * 0.012;
    return [gable(v) * height * (w / widest) ** 0.7 + f * 0.05 * step(0, 0.1, u) + fold * step(0.02, 0.2, w), v * span];
  };
  const sculpt = loft(points, {
    segments, steps: o.steps, up,
    section: (u, j) => {
      const inner = j > across;
      const v = inner ? 1 - ((j - across - 1) / across) * 2 : (j / across) * 2 - 1;
      const [h, w] = offset(u, v);
      return inner ? [h - thickness * (0.3 + 0.7 * (1 - v * v)), w * 0.94] : [h, w];
    },
    paint: (u, j, x, y, z) => {
      if (j > across) return S.fleshDark;
      const v = Math.abs((j / across) * 2 - 1);
      const n = noise3(x * 5, y * 5, z * 5);
      const streak = noise3(v * 9, u * 2.2 + widest * 7, 3.3) * 0.5 + n * 0.25;
      const f = lap(u);
      const bark = mix(CARAPACE, Z.shellDark, step(0, 0.6, n));
      const coloured = mix(bark, S.chitinTeam, step(0.16, 0.42, 0.5 - Math.abs(v - 0.36) * 1.1 + streak * 0.55) * step(0, 0.16, f + 0.02));
      const worn = Math.max(step(0.8, 1, v + n * 0.08), step(0.82, 1, f + n * 0.05) * 0.8, step(0.1, 0.0, v) * 0.55);
      return mix(mix(coloured, Z.shellDark, step(0.12, 0.0, f) * 0.7), EDGE, worn);
    },
  });
  const frame = loft(points, { segments: 3, steps: o.steps, up, section: (_u, j) => [j === 1 ? 1 : 0, j === 2 ? 1 : 0], paint: () => S.bone }).geometry.getAttribute('position');
  const surface = (u: number, v: number): { at: Vec3; normal: Vec3 } => {
    const i = Math.round(u * o.steps) * 3;
    const p = (k: number): Vec3 => [frame.getX(i + k), frame.getY(i + k), frame.getZ(i + k)];
    const [c, n, s] = [p(0), p(1), p(2)];
    const q = Math.round(u * o.steps) / o.steps;
    const place = (e: number): readonly [number, number] => offset(q, e);
    const [h, w] = place(v);
    const [h1, w1] = place(v + 0.15);
    const [h0, w0] = place(v - 0.15);
    const l = Math.hypot(h1 - h0, w1 - w0);
    const [nh, nw] = [(w1 - w0) / l, -(h1 - h0) / l];
    const on = (k: 0 | 1 | 2, a: number, d: number): number => (n[k] - c[k]) * a + (s[k] - c[k]) * d;
    return { at: [c[0] + on(0, h, w), c[1] + on(1, h, w), c[2] + on(2, h, w)], normal: [on(0, nh, nw), on(1, nh, nw), on(2, nh, nw)] };
  };
  return { sculpt, surface };
}
