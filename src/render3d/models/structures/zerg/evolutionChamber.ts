import { Detail, lerp, ModelBuilder, noise3, S, smooth, TAU, type AnimState, type Model, type Poses, type Sculpt, type Surface, type Vec3 } from '../../../kit';
import { blister, clawSleeves, during, frac, grid, HIDE, lake, put, thorn } from './organParts';
import { addRoots, along, glowPair, growBody, grown, mix, muscle, polar, scale, squarish, step, tusk } from './shared';

// ---- The coil: a tube wound like a snail's tower, from the womb at its top down to an open mouth at the front right ----

/** Chambers per turn, and chambers in all. */
const PER_TURN = 7;
const CELLS = 9;
const MOUTH_ANGLE = 1.02;
const CENTRE: Vec3 = [-0.1, 0, -0.18];
/** Height of the mouth, and what the tube climbs in one turn. */
const LOW = 0.42;
const CLIMB = 0.8;

/** Frame of the tube at `t` turns from the mouth. */
interface Section { c: Vec3; out: Vec3; ahead: Vec3; r: number }
function section(t: number): Section {
  const a = MOUTH_ANGLE + t * TAU;
  const wide = 0.95 * Math.exp(-0.74 * t);
  const r = 0.47 * Math.exp(-0.52 * t);
  // Every turn stands on the shoulders of the one below
  const y = LOW + CLIMB * Math.max(0, t) ** 1.12;
  const out = polar(a, 1, 0);
  return { c: [CENTRE[0] + out[0] * wide, y, CENTRE[2] + out[2] * wide], out, ahead: [-out[2], 0, out[0]], r };
}
/** Point at height angle `f` (0 outward, a quarter turn up) and `q` radii from the middle of the tube. */
function shellAt(t: number, f: number, q: number): Vec3 {
  const { c, out, r } = section(t);
  const x = Math.cos(f) * q * r;
  return [c[0] + out[0] * x, c[1] + Math.sin(f) * q * r * 0.94, c[2] + out[2] * x];
}

/** Where a chamber opens: tilted toward the viewer at the front, straight up at the back. */
const windowAngle = (t: number): number => 1.42 - 0.34 * Math.cos(MOUTH_ANGLE + t * TAU);
const HALF = 0.74;
const MID = 0.54;
const LONG = 0.31;
/** Growth of the shell along a chamber: thick lip in front, belly, tucked under the older neighbour. */
const PROFILE = [0.9, 1.13, 1.15, 1.09, 1.07, 1.09, 1.1, 1.1, 1.08, 1.04, 0.98, 0.93, 0.9];

/** 0 in the middle of the opening, 1 on its edge. */
const opening = (f: number, v: number, centre: number): number => (((v - MID) / LONG) ** 4 + ((f - centre) / HALF) ** 4) ** 0.25;

const HEART: Vec3 = [CENTRE[0] - 0.02, 1.38, CENTRE[2] - 0.04];

const cellNames = Array.from({ length: CELLS }, (_, k) => `cell${k}`);
/** How high each chamber stands above the mouth. */
const SHARE = Array.from({ length: CELLS }, (_, k) => CLIMB * ((k + MID) / PER_TURN) ** 1.12);
const lightNames = Array.from({ length: CELLS }, (_, k) => `light${k}`);
const limbNames = Array.from({ length: CELLS }, (_, k) => `limb${k}`);
const ARMS = [0, 1, 2].map((i) => [`arm${i}`, `hand${i}`] as const);
/** Lips of the chambers, in the owner's colour. */
const BAND = { ...S.chitinTeam, color: 0xc48678, rough: 0.36, team: 0.93 };
const FLANK = { ...S.chitinTeam, color: 0x9c5c58, team: 0.9 };
const RIM = mix(HIDE.shell, HIDE.shellRim, 0.55);
const CRADLE: Vec3 = [-0.2, 0.15, 0.93];

/** Wet, cloudy glass. */
function milk(deep: number, hot: number, strength: number): ReturnType<typeof glowPair> {
  const pair = glowPair(deep, hot, strength);
  return { deep: { ...pair.deep, rough: 0.14, glow: strength * 0.4, detail: Detail.Fluid }, hot: { ...pair.hot, rough: 0.14, detail: Detail.Fluid } };
}

/** Many-chambered shell that winds up like a snail's tower. Half-formed limbs twitch in its lit chambers, and at its mouth three arms work on a creature in a cradle. */
export function evolutionChamber(): Model {
  const b = new ModelBuilder();
  // Milky glass, bone to straw: no colour of a player and none of another den
  const brood = milk(0x5c4630, 0xb09468, 0.1);
  const bright = milk(0xb45c10, 0xf0a834, 2);
  b.part('root').part('coil', [CENTRE[0], 0, CENTRE[2]], 'root');
  for (let k = 0; k < CELLS; k++) {
    const t = (k + MID) / PER_TURN;
    b.part(cellNames[k], section(t).c, 'coil').part(lightNames[k], shellAt(t, windowAngle(t), 0.7), cellNames[k])
      .part(limbNames[k], shellAt(t, windowAngle(t), 0.62), cellNames[k]);
  }
  b.part('apex', HEART, 'coil').part('heart', HEART, 'apex').part('mantle', section(0).c, 'cell0');
  const mouth = section(0);
  const reach = (out: number, up: number, ahead: number): Vec3 => [mouth.c[0] + mouth.out[0] * out + mouth.ahead[0] * ahead, mouth.c[1] + up, mouth.c[2] + mouth.out[2] * out + mouth.ahead[2] * ahead];
  // Shoulder, elbow, wrist, tip of each arm
  const REACH: ReadonlyArray<ReadonlyArray<Vec3>> = [
    [reach(-0.2, 0.16, 0.04), [0.3, 0.98, 0.48], [-0.08, 0.86, 0.64], [-0.22, 0.4, 0.8]],
    [reach(0.02, 0.24, 0.06), [0.52, 0.98, 0.86], [0.18, 0.92, 1.06], [-0.04, 0.4, 1.02]],
    [reach(0.22, 0.06, 0.06), [0.76, 0.66, 1.06], [0.4, 0.62, 1.26], [0.06, 0.26, 1.14]],
  ];
  REACH.forEach((p, i) => b.part(ARMS[i][0], p[0], 'root').part(ARMS[i][1], p[1], ARMS[i][0]));
  b.part('cradle', CRADLE, 'root').part('body', [CRADLE[0], CRADLE[1] + 0.05, CRADLE[2]], 'cradle')
    .part('limbL', [CRADLE[0] - 0.12, CRADLE[1] + 0.2, CRADLE[2] + 0.04], 'body').part('limbR', [CRADLE[0] + 0.12, CRADLE[1] + 0.2, CRADLE[2] + 0.04], 'body').part('slime', CRADLE, 'cradle').part('spill', [0, 0, 0.05], 'root');

  addFoot(b);
  for (let k = 0; k < CELLS; k++) addCell(b, k, brood, bright);
  addHeart(b, brood);
  addMantle(b, reach);
  REACH.forEach((p, i) => addArm(b, i, p));
  addCradle(b, brood, bright);
  return b.build({ height: 1.9, radius: 1.5 }, animate);
}

/** Broad foot of a snail with a wrinkled hem. */
function addFoot(b: ModelBuilder): void {
  const R = [1.05, 1, 0.92, 0.78, 0.52, 0.4, 0.3, 0.01];
  const H = [-0.03, 0.05, 0.1, 0.13, 0.18, 0.34, 0.44, 0.45];
  // It rises to a neck of muscle under the coil
  b.addSculpt('root', grid(62, 7, true, (u, v) => {
    const a = u * TAU;
    const k = Math.round(v * 7);
    const n = noise3(Math.sin(a) * 2.4, 3, Math.cos(a) * 2.4);
    const r = (1.16 * squarish(a, 0.3) + n * 0.16) * R[k] + (muscle(a * 1 + v * 0.6, 26) - 0.5) * 0.04 * (1 - v);
    const back = step(0.13, 0.3, H[k]);
    return [Math.sin(a) * r + CENTRE[0] * back, H[k] + (muscle(a + v * 0.6, 26) - 0.5) * 0.05 * step(0, 0.2, v), Math.cos(a) * r + CENTRE[2] * 0.6 * back];
  }, (u, v) => mix({ ...HIDE.plumDark, rough: 0.75 }, mix({ ...HIDE.plum, rough: 0.75 }, HIDE.ochre, 0.2 + v * 0.3), muscle(u * TAU + v * 0.6, 26) * 0.85)));
  addRoots(b, 'root', 12, 0.92, 1.3, 0.06, 3.3, 0.3, 0.16);
}

function addCell(b: ModelBuilder, k: number, brood: ReturnType<typeof glowPair>, bright: ReturnType<typeof glowPair>): void {
  const at = (v: number): number => (k + v * 1.06) / PER_TURN;
  const centre = windowAngle(at(MID));
  const { r } = section(at(MID));
  const rows = PROFILE.length - 1;
  b.addSculpt(cellNames[k], grid(k < 5 ? 40 : 32, rows, true, (u, v) => {
    const f = -u * TAU;
    const near = centre + (((f - centre) % TAU) + TAU * 1.5) % TAU - Math.PI;
    const w = opening(near, v, centre);
    const ridge = 0.05 * Math.exp(-(((w - 1.12) / 0.14) ** 2)) - 0.3 * step(1.02, 0.82, w);
    // Growth lines run with the lip; knobs sit on the shoulder
    const lines = noise3(near * 2.4, k * 3.1 + v * 3, k) * 0.03 + (Math.abs(Math.cos(near * 4.5 + k)) - 0.6) * 0.09 * step(1.25, 1.6, w) * step(0.1, 0.25, v);
    return shellAt(at(v), f, along(PROFILE, v) + lines + ridge);
  }, (u, v, p) => {
    const f = -u * TAU;
    const near = centre + (((f - centre) % TAU) + TAU * 1.5) % TAU - Math.PI;
    const w = opening(near, v, centre);
    if (w < 0.98) return HIDE.shellDark;
    const n = noise3(p[0] * 6, p[1] * 6, p[2] * 6) * 0.3;
    const band = Math.abs(Math.cos(near * 4.5 + k)) * (0.7 + 0.3 * Math.sin(v * 12 + n * 4));
    const flank = step(-0.95, -0.35, Math.cos(near - 0.6) + n * 0.5);
    const hide = mix(HIDE.shellDark, mix(HIDE.shell, FLANK, flank * (0.15 + band * 0.75)), step(1, 0.82, v) * (0.75 + band * 0.25));
    return mix(mix(hide, HIDE.shellRim, step(0.17, 0.06, v) * (0.25 + n)), BAND, step(1.42, 1.2, w) * (0.85 + n * 0.5));
  }));
  // Lit floor of the chamber, and the brighter light that wells up in it
  const floor = (q: number, lift: number) => (u: number, v: number): Vec3 => {
    const a = u * TAU;
    const e = (1 - v) * q;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const round = e / (c ** 4 + s ** 4) ** 0.25;
    return shellAt(at(MID - s * round * LONG), centre + c * round * HALF, 0.76 + lift + 0.12 * (1 - e * e));
  };
  const vein = (p: Vec3): number => Math.abs(noise3(p[0] * 7 + k * 5, p[1] * 7, p[2] * 7)) * 3;
  b.addSculpt(cellNames[k], grid(20, 4, true, floor(1.02, 0), (_u, v, p) => mix(brood.deep, brood.hot, step(0, 0.7, v) * Math.min(1, 0.25 + vein(p)))));
  b.addSculpt(lightNames[k], grid(20, 4, true, floor(0.97, 0.05), (_u, v, p) => mix(bright.deep, bright.hot, step(0, 0.6, v) * Math.min(1, 0.4 + vein(p)))));
  put(b, limbNames[k], limb(k, at(MID), centre, r));
  // Spines of the lip grow with the coil
  const spines: ReadonlyArray<readonly [number, number]> = k === 0 ? [[0.35, 0.34], [-0.25, 0.26], [2.55, 0.24]] : k < 5 ? [[0.3 + (k % 2) * 0.12, 0.62], [-0.3, 0.4]] : [[0.25, 0.42]];
  for (const [f, l] of spines) {
    const from = shellAt(at(0.09), f, 1.1);
    const to = shellAt(at(0.09), f, 1.5);
    const { ahead } = section(at(0.1));
    b.addSculpt(cellNames[k], thorn({ at: from, normal: [to[0] - from[0], to[1] - from[1], to[2] - from[2]] }, l * r * 1.15, r * 0.115, [ahead[0] * l * r * 0.3, l * r * 0.45, ahead[2] * l * r * 0.3], 9));
  }
}

/** A limb of some future creature, grown from the floor of chamber `k`. */
function limb(k: number, t: number, f: number, r: number): Sculpt[] {
  const o = shellAt(t, f, 0.7);
  const { ahead, out } = section(t);
  const n: Vec3 = [out[0] * Math.cos(f), Math.sin(f), out[2] * Math.cos(f)];
  const d: Vec3 = [-out[0] * Math.sin(f), Math.cos(f), -out[2] * Math.sin(f)];
  /** Along the coil, across the opening, out of it. */
  const at = (x: number, y: number, z: number): Vec3 => [0, 1, 2].map((i) => o[i] + r * (ahead[i] * x + d[i] * y + n[i] * z)) as unknown as Vec3;
  const raw = (u: number): Surface => mix(HIDE.plumDark, HIDE.gum, 0.35 + u * 0.75);
  const bone = (u: number): Surface => mix(mix(HIDE.root, HIDE.horn, u * 2), HIDE.tip, step(0.3, 0.9, u));
  const meat = (points: Vec3[], radii: number[]): Sculpt => tusk(points, radii.map((q) => q * r), { segments: 7, steps: 7, rings: 5, ringDepth: 0.18, paint: raw });
  const claw = (points: Vec3[], w: number, flat = 1): Sculpt => tusk(points, [w * r, w * r * 0.8, 0.001], { segments: 6, steps: 7, flat, paint: bone });
  switch (k % 4) {
    case 0: // Scythe
      return [meat([at(-0.42, -0.36, 0), at(-0.3, -0.12, 0.3), at(-0.08, 0.1, 0.46)], [0.13, 0.1, 0.085]), claw([at(-0.1, 0.08, 0.47), at(0.2, 0.2, 0.5), at(0.5, -0.12, 0.2)], 0.1, 0.55),
        claw([at(-0.32, -0.16, 0.34), at(-0.42, 0.0, 0.46), at(-0.36, 0.14, 0.52)], 0.04)];
    case 1: // Foot with three talons
      return [meat([at(0.36, 0.36, 0), at(0.2, 0.2, 0.26), at(0.0, 0.0, 0.32)], [0.14, 0.1, 0.13]), ...[-0.75, 0, 0.75].map((s) => {
        const a = Math.PI * 1.25 + s;
        return claw([at(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.32), at(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.42), at(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.16)], 0.07);
      })];
    case 2: { // Wing bud: three fingers and a skin between them
      const finger = (i: number, u: number): Vec3 => at(-0.4 + u * (0.32 + i * 0.27), -0.32 + u * (0.72 - i * 0.2), 0.05 + Math.sin(u * 2.2) * 0.4);
      const web = (lift: number): Sculpt => grid(8, 6, false, (u, v) => {
        const i = lift > 0 ? 2 - u * 2 : u * 2;
        const e = finger(i, 0.12 + v * (0.86 - 0.2 * Math.abs(Math.sin(i * Math.PI))));
        return [e[0], e[1] + lift * r, e[2]];
      }, (_u, v) => mix({ ...S.membrane, color: 0x8a3a48 }, { ...S.membrane, color: 0x381420 }, v));
      return [web(0.008), web(-0.008), ...[0, 1, 2].map((i) => tusk([finger(i, 0), finger(i, 0.5), finger(i, 1.08)], [0.07 * r, 0.05 * r, 0.001], { segments: 6, steps: 7, paint: bone }))];
    }
    default: // Curled tail with a barb
      return [meat([at(0.34, -0.34, 0), at(0.32, 0.12, 0.28), at(-0.06, 0.3, 0.4), at(-0.3, 0.02, 0.4), at(-0.1, -0.14, 0.42)], [0.13, 0.11, 0.09, 0.07, 0.05]),
        claw([at(-0.12, -0.14, 0.42), at(0.06, -0.16, 0.46), at(0.2, -0.02, 0.44)], 0.075)];
  }
}

/** Heart of the coil: a womb under thin skin with something curled up in it, held by hooked ribs. */
function addHeart(b: ModelBuilder, brood: ReturnType<typeof glowPair>): void {
  const [x, y, z] = HEART;
  const [w, h] = [0.41, 0.42];
  b.addSculpt('heart', grid(48, 16, true, (u, v) => {
    const a = u * TAU;
    const e = v * Math.PI * 0.5;
    const n = noise3(Math.sin(a) * 1.6, v * 1.6, Math.cos(a) * 1.6);
    const r = w * Math.cos(e) * (1 + n * 0.12) + (v === 1 ? 0.004 : 0);
    const up = Math.sin(e) * h * (1 + n * 0.1);
    return [x + Math.sin(a) * r, y + up, z + Math.cos(a) * r];
  }, (_u, v, p) => {
    const vein = Math.abs(noise3(p[0] * 5 + 2, p[1] * 5, p[2] * 5)) * 3.4;
    return mix(brood.deep, brood.hot, step(0, 0.6, v) * Math.min(1, 0.35 + vein));
  }));
  // What sleeps in it lies curled up against the skin: big head, ridged back, tail and claws tucked in. `across` and `up` as the player sees them
  const lying = (across: number, up2: number, out: number): Vec3 => {
    const deep = Math.sqrt(1 - across ** 2 - up2 ** 2);
    return [x + across * w * out, y + (up2 * 0.56 + deep * 0.83) * h * out, z + (deep * 0.56 - up2 * 0.83) * w * out];
  };
  const dark: Surface = { ...S.flesh, color: 0x3c1420, rough: 0.2 };
  const pale: Surface = { ...S.flesh, color: 0x8a3c34, rough: 0.2 };
  const wet = (u: number, px: number, py: number, pz: number): Surface => mix(dark, pale, 0.5 + 0.5 * Math.sin(u * 60) * step(0.2, 0.35, u) + noise3(px * 12, py * 12, pz * 12) * 0.5);
  b.addSculpt('heart', tusk([lying(-0.02, 0.2, 0.96), lying(-0.3, 0.42, 0.97), lying(-0.5, 0.2, 0.95), lying(-0.56, -0.14, 0.97), lying(-0.3, -0.48, 0.98), lying(0.12, -0.52, 0.98), lying(0.42, -0.3, 0.98), lying(0.42, 0, 0.99), lying(0.2, 0.06, 0.99)],
    [0.045, 0.105, 0.07, 0.092, 0.094, 0.078, 0.058, 0.036, 0.004], { segments: 10, steps: 30, rings: 13, ringDepth: 0.16, paint: wet }));
  for (const [a, c, e] of [[[-0.44, -0.02], [-0.18, 0.04], [-0.1, -0.16]], [[-0.34, -0.3], [-0.06, -0.16], [0.06, -0.3]]] as const) {
    b.addSculpt('heart', tusk([lying(a[0], a[1], 1), lying(c[0], c[1], 1.04), lying(e[0], e[1], 1)], [0.036, 0.026, 0.002], { segments: 6, steps: 7, paint: wet }));
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    const l = 0.72 + noise3(i * 2.7, 4, 9) * 0.35;
    const at = (q: number, up: number, turn = 0): Vec3 => [x + Math.sin(a + turn) * q, y + up, z + Math.cos(a + turn) * q];
    b.addSculpt('apex', tusk([at(0.5, -0.1), at(0.5, 0.18), at(0.42, 0.38, 0.08), at(0.42 - 0.3 * l, 0.5 + (i % 3) * 0.03, 0.3)], [0.075, 0.06, 0.042, 0.002], {
      segments: 9, steps: 12, flat: 0.8, paint: (u, px, py, pz) => mix(mix(HIDE.root, HIDE.horn, u * 1.8), HIDE.tip, step(0.55, 1, u + noise3(px * 9, py * 9, pz * 9) * 0.2)),
    }));
  }
  // Column of muscle inside the coil, which the womb swells out of
  b.addSculpt('apex', grid(40, 4, true, (u, v) => {
    const a = u * TAU;
    const k = Math.round(v * 4);
    const f = muscle(a, 21);
    const r = [0.52, 0.42, 0.44, 0.4, 0.36][k] + f * 0.03;
    return [x + Math.sin(a) * r, y + [-1.12, -0.3, 0.06, 0.09, -0.02][k] + f * 0.02, z + Math.cos(a) * r];
  }, (u, v) => mix(HIDE.plumDark, mix(HIDE.plum, HIDE.gum, v), muscle(u * TAU, 21))));
}

/** Frilled flesh that fills the mouth of the shell, dark and lit deep inside. */
function addMantle(b: ModelBuilder, reach: (out: number, up: number, ahead: number) => Vec3): void {
  const R = [0.4, 0.47, 0.5, 0.46, 0.39, 0.33, 0.27, 0.2, 0.01];
  const A = [-0.06, 0.05, 0.13, 0.16, 0.11, 0.02, -0.1, -0.24, -0.26];
  b.addSculpt('mantle', grid(44, 8, true, (u, v) => {
    const a = u * TAU;
    const k = Math.round(v * 8);
    const frill = Math.sin(a * 11 + Math.sin(a * 2) * 1.5) * (k > 0 && k < 6 ? 0.05 : 0) * (k === 2 || k === 3 ? 1 : 0.5);
    const r = R[k] * (1 + frill);
    return reach(Math.cos(a) * r, Math.sin(a) * r * 0.95, A[k] + frill * 0.7);
  }, (u, v) => {
    const k = Math.round(v * 8);
    if (k > 6) return { ...S.flesh, color: 0x8f7c5e, glow: 0.25 };
    return mix(mix(HIDE.plumDark, HIDE.gum, k < 5 ? 0.45 + 0.55 * Math.sin(u * TAU * 11 + Math.sin(u * TAU * 2) * 1.5) : 0.2), HIDE.plumDark, k === 6 ? 0.8 : 0);
  }));
  // Feelers under the lip
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + ((i + 0.5) / 9) * Math.PI;
    const l = 0.24 + noise3(i * 1.9, 5, 2) * 0.09;
    b.addSculpt('mantle', tusk([reach(-Math.cos(a) * 0.4, Math.sin(a) * 0.36, 0.06), reach(-Math.cos(a) * 0.46, Math.sin(a) * 0.4 - 0.0, 0.06 + l * 0.6), reach(-Math.cos(a) * 0.44, Math.sin(a) * 0.3 + 0.02, 0.06 + l)], [0.045, 0.03, 0.006], {
      segments: 6, steps: 8, paint: (u) => mix(HIDE.gum, HIDE.plumDark, u),
    }));
  }
}

/** Two-jointed arm: upper arm in hard sleeves, slim forearm ending in a needle. */
function addArm(b: ModelBuilder, i: number, [a, e, w, t]: ReadonlyArray<Vec3>): void {
  const mid: Vec3 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2 + 0.02, (a[2] + e[2]) / 2];
  const upper = clawSleeves([a, mid, e, [e[0] * 1.06 - w[0] * 0.06, e[1] + 0.07, e[2] * 1.06 - w[2] * 0.06]], [0.085, 0.07, 0.06, 0.05], [0.36, 0.7, 0.93], { segments: 11, seed: i, edge: RIM });
  put(b, ARMS[i][0], upper);
  put(b, ARMS[i][1], clawSleeves([e, w, [(w[0] + t[0]) / 2 - 0.02, (w[1] + t[1]) / 2 + 0.04, (w[2] + t[2]) / 2], t], [0.066, 0.056, 0.045, 0.02], [0.28, 0.52], { segments: 10, seed: i + 4, edge: RIM }));
}

/** Cup of nutrient slime with a creature that is never finished. */
function addCradle(b: ModelBuilder, brood: ReturnType<typeof glowPair>, bright: ReturnType<typeof glowPair>): void {
  const [x, y, z] = CRADLE;
  const R = [0.46, 0.42, 0.385, 0.34, 0.3, 0.27];
  const H = [-0.12, 0.0, 0.09, 0.12, 0.08, 0.0];
  b.addSculpt('cradle', grid(36, 5, true, (u, v) => {
    const a = u * TAU;
    const k = Math.round(v * 5);
    const lobes = Math.abs(Math.sin(a * 3.5 + noise3(Math.sin(a), 2, Math.cos(a)) * 1.5)) * 0.11 + noise3(Math.sin(a) * 1.4, 8, Math.cos(a) * 1.4) * 0.12;
    const r = R[k] * (1 + (k < 4 ? lobes : lobes * 0.4));
    return [x + Math.sin(a) * r, y + H[k] + (k === 2 || k === 3 ? lobes * 0.6 : 0), z + Math.cos(a) * r];
  }, (u, v) => mix(HIDE.plumDark, mix(HIDE.plum, BAND, step(0.2, 0.5, v)), step(1, 0.6, v) * (0.75 + noise3(Math.sin(u * TAU) * 4, v * 3, Math.cos(u * TAU) * 4) * 0.5))));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + TAU / 18 + Math.PI / 9;
    b.addSculpt('cradle', thorn({ at: [x + Math.sin(a) * 0.37, y + 0.09, z + Math.cos(a) * 0.37], normal: [Math.sin(a) * 0.7, 1, Math.cos(a) * 0.7] }, 0.17 + (i % 3) * 0.03, 0.028, [-Math.sin(a) * 0.13, 0, -Math.cos(a) * 0.13], 7));
  }
  const fluid = (q: number, lift: number, glow: typeof brood, seed: number): Sculpt => grid(26, 5, true, (u, v) => {
    const a = u * TAU;
    const r = q * (1 - v);
    return [x + Math.sin(a) * r, y + lift + noise3(Math.sin(a) * r * 9, seed, Math.cos(a) * r * 9) * 0.012, z + Math.cos(a) * r];
  }, (_u, v, p) => mix(glow.deep, glow.hot, Math.min(1, Math.abs(noise3(p[0] * 7, seed, p[2] * 7)) * 3.4) * (0.35 + v * 0.65)));
  b.addSculpt('cradle', fluid(0.3, 0.06, brood, 2));
  b.addSculpt('slime', fluid(0.26, 0.075, bright, 6));

  // The creature: a hunched, plated grub with two folded scythes
  const spine = (u: number): Vec3 => [x + Math.sin(u * 3) * 0.02, y + 0.06 + Math.sin(0.35 + u * 2.3) * 0.2, z - 0.2 + u * 0.42];
  b.addSculpt('body', grid(18, 16, true, (u, v) => {
    const a = u * TAU;
    const c = spine(v);
    const plate = frac(v * 5);
    const r = 0.145 * Math.max(0.03, Math.sin(v * Math.PI)) ** 0.6 * (1 + (1 - plate) * 0.14);
    const top = Math.max(0, Math.sin(a));
    return [c[0] + Math.cos(a) * r * 1.12, c[1] + Math.sin(a) * r + top ** 6 * 0.025 * (1 - plate), c[2]];
  }, (u, v) => mix(mix({ ...S.flesh, color: 0xb8705a, rough: 0.24 }, HIDE.gum, frac(v * 5)), HIDE.plumDark, step(0.2, 1, Math.sin(u * TAU)) * 0.7)));
  for (const [part, s] of [['limbL', -1], ['limbR', 1]] as const) {
    const p = (a: number, h: number, d: number): Vec3 => [x + s * a, y + h, z + d];
    b.addSculpt(part, tusk([p(0.08, 0.18, 0.04), p(0.22, 0.3, 0.05), p(0.26, 0.42, 0.12)], [0.045, 0.036, 0.034], { segments: 7, steps: 7, rings: 4, ringDepth: 0.2, paint: (u) => mix(HIDE.gum, HIDE.plumDark, u) }));
    b.addSculpt(part, tusk([p(0.26, 0.42, 0.11), p(0.22, 0.4, 0.27), p(0.14, 0.16, 0.36)], [0.04, 0.032, 0.001], { segments: 6, steps: 8, flat: 0.55, paint: (u) => mix(mix(HIDE.root, HIDE.horn, u * 3), HIDE.tip, step(0.2, 0.8, u)) }));
  }
  // Cords feed the cradle from the coil
  const cords: ReadonlyArray<readonly [Vec3[], number]> = [
    [[[-0.62, 0.72, 0.12], [-0.98, 0.46, 0.5], [-0.82, 0.12, 0.92], [-0.5, 0.2, 1.0]], 0.05], [[[-0.4, 0.78, 0.22], [-0.6, 0.46, 0.52], [-0.52, 0.17, 0.72], [-0.38, 0.24, 0.78]], 0.04],
    [[[0.3, 0.3, 0.2], [0.24, 0.24, 0.5], [0.06, 0.18, 0.62], [-0.06, 0.24, 0.7]], 0.045],
  ];
  for (const [points, w] of cords) b.addSculpt('root', tusk(points, [w * 1.4, w, w * 0.95, w * 1.3], { segments: 8, steps: 18, rings: 14, ringDepth: 0.24, paint: (u, px, py, pz) => mix(mix(HIDE.gum, HIDE.plum, 0.5 + 0.5 * Math.sin(u * 5)), HIDE.plumDark, step(0, 0.5, noise3(px * 9, py * 9, pz * 9)) * 0.7) }));
  for (const [x2, z2, r, k] of [[-0.62, 1.08, 0.075, 7], [-0.98, 0.32, 0.08, 9], [0.32, 1.2, 0.085, 11]] as const) put(b, 'root', blister({ at: [x2, 0.12, z2], normal: [x2 * 0.5, 1, z2 * 0.4] }, r, brood, k, 0.5, HIDE.plum, 12));
  // The womb runs out at the end and lies round the foot
  b.addSculpt('spill', lake([0, 0.012, 0.05], 1.55, glowPair(0x4a3f2c, 0x9a8c6a, 0.05), 3));
  put(b, 'root', blister({ at: [0.72, 0.15, 0.98], normal: [0.3, 1, 0.5] }, 0.1, brood, 2, 0.45, HIDE.plum));
  put(b, 'root', blister({ at: [-0.88, 0.15, 0.66], normal: [-0.5, 1, 0.5] }, 0.12, brood, 5, 0.45, HIDE.plum));
}

// ---- Motion. The clocks never change speed; work blends a second rhythm in ----

const CALM = 9;
const CHASE = 1.7;
/** Seconds one creature takes from slime to scythes and back. */
const REBUILD = 5.2;

function animate(p: Poses, s: AnimState): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const busy = s.busy;
  const alive = 1 - s.death;
  const hurt = (1 - s.health) * 0.05;

  // The tower screws itself up out of the foot
  const rise = 1 - grown(s.build, 0.08, 0.8);
  // At work it winds and unwinds like something swallowing
  p.coil.ry = -rise * 2.4 + Math.sin(clock * 1.9) * 0.09 * busy * alive;
  for (let k = 0; k < CELLS; k++) {
    const g = grown(s.build, 0.72 - k * 0.08, 0.95 - k * 0.07);
    const wave = Math.sin(clock * 1.1 - k * 0.75);
    const calm = during(frac(clock / CALM - k / CELLS), 0, 0.3);
    const chase = during(frac(clock / CHASE - k / 4.5), 0, 0.62);
    // At rest only a glimmer goes round; work fills two chambers at a time
    // In the egg all of them glow, for there the gold is its sign
    const lit = Math.max(calm * 0.3 * (1 - busy), chase * busy, s.build < 1 ? 0.72 + 0.2 * wave : 0) * alive * step(0.75, 1, g);
    const cell = p[cellNames[k]];
    // The coil grows from its middle: the outer chambers come last
    scale(cell, Math.max(0.001, g * (1 + wave * 0.012 + lit * (0.035 + busy * 0.1) - hurt)));
    const crack = smooth(s.death * 2.2 - k * 0.05);
    cell.y = -crack * (0.1 + SHARE[k] * 0.8) - rise * SHARE[k];
    cell.sy *= 1 - crack * 0.42;
    cell.rx = crack * noise3(k * 2.7, 1, 4) * 0.3;
    cell.rz = crack * noise3(k * 1.9, 6, 2) * 0.4;
    scale(p[lightNames[k]], Math.max(0.001, Math.sqrt(lit)));
    // Limbs jerk by themselves now and then, and whenever the light reaches them
    const twitch = during(frac(clock * 0.21 + k * 0.37), 0, 0.09) * alive;
    const q = p[limbNames[k]];
    const kick = twitch * Math.sin(clock * 19) * 0.16 + lit * Math.sin(clock * 9 + k) * 0.22 * busy;
    q.rx = (Math.sin(clock * 0.9 + k * 1.7) * 0.07 + kick) * alive;
    q.rz = (Math.cos(clock * 0.75 + k * 2.3) * 0.08 + kick * 0.7) * alive;
    scale(q, (0.86 + lit * (0.24 + busy * 0.3) + Math.sin(clock * 0.6 + k) * 0.03) * (1 - s.death * 0.5));
  }
  const a = p.apex;
  // The ribs over the womb gape with every hard stroke
  const gape = during(frac(clock / 0.95 - 0.08), 0, 0.5) * busy * alive;
  scale(a, grown(s.build, 0, 0.3) * (1 + Math.sin(clock * 1.1 - 6) * 0.015));
  a.sx *= 1 + gape * 0.09;
  a.sz = a.sx;
  a.sy *= 1 - smooth(s.death * 1.6) * 0.35;
  a.y = -smooth(s.death * 1.6) * 0.78 - rise * 0.9;
  a.rz = -smooth(s.death * 1.5) * 0.24;
  a.rx = smooth(s.death * 1.5) * 0.2;
  // Slow heart at rest, hard strokes at work; what sleeps in it turns over
  const slow = during(frac(clock / 2.9), 0, 0.4) + 0.6 * during(frac(clock / 2.9 - 0.16), 0, 0.3);
  const hard = during(frac(clock / 0.95), 0, 0.5);
  const stroke = lerp(slow * 0.05, hard * 0.26, busy) * alive;
  const h = p.heart;
  h.sx = h.sz = 1 + stroke * 0.5 - s.death * 0.12;
  h.sy = (0.94 + stroke) * (1 - smooth(s.death * 2) * 0.62);
  h.ry = Math.sin(clock * 0.31) * 0.35 + busy * Math.sin(clock * 1.9) * 0.25;

  p.spill.sx = p.spill.sz = s.death > 0.15 ? 0.6 + 0.4 * smooth((s.death - 0.15) * 1.5) : 0.001;
  if (s.death > 0) p.root.sy *= 1 - 0.4 * smooth(s.death);

  const gulp = Math.sin(clock * 1.3);
  const m = p.mantle;
  scale(m, grown(s.build, 0.78, 1) * (1 + gulp * 0.03 + busy * Math.sin(clock * 3.7) * 0.03) * (1 - s.death * 0.35));

  // Arms: test the air at rest; at work each stabs in turn while the others hold
  for (let i = 0; i < ARMS.length; i++) {
    const arm = p[ARMS[i][0]];
    const hand = p[ARMS[i][1]];
    const g = grown(s.build, 0.8, 1);
    scale(arm, Math.max(0.001, g));
    const beat = frac(clock / 1.3 + i / 3);
    const lift = busy * (0.35 - during(beat, 0, 0.5) * 0.55) * alive;
    const idle = (1 - busy) * alive;
    arm.ry = (Math.sin(clock * 0.5 + i * 2.1) * 0.12 * idle + Math.sin(clock * 2.1 + i * 2.1) * 0.07 * busy) * alive;
    arm.rx = (Math.sin(clock * 0.63 + i * 1.4) * 0.05 - 0.05) * idle - lift * 0.28 + smooth(s.death * 1.8 - i * 0.15) * 0.75;
    arm.rz = -s.death * 0.2;
    hand.rx = (Math.sin(clock * 0.8 + i * 1.9) * 0.1 - 0.12) * idle - lift * 0.55 + s.death * 0.45;
    hand.rz = Math.sin(clock * 5.3 + i) * 0.05 * busy * alive;
  }

  // What lies in the cradle: a sleeping stump at rest; at work it is built, limb by limb, and melted down again
  const f = frac(clock / REBUILD);
  const melt = step(0.8, 0.97, f);
  const cradle = grown(s.build, 0.55, 0.85);
  scale(p.cradle, Math.max(0.001, cradle * (1 + Math.sin(clock * 1.7) * 0.012)));
  const born = step(0.9, 1, s.build) * (1 - smooth(s.death * 2));
  const calmBody = 0.72 + Math.sin(clock * 1.2) * 0.03;
  const body = p.body;
  scale(body, Math.max(0.001, born * lerp(calmBody, (0.25 + 0.85 * step(0.02, 0.36, f)) * (1 - melt * 0.8), busy)));
  body.sy *= 1 + Math.sin(clock * 2.4) * 0.03;
  body.ry = Math.sin(clock * 0.45) * 0.12 + busy * Math.sin(clock * 6) * 0.05;
  const left = lerp(0.45, step(0.3, 0.5, f), busy);
  const right = lerp(0.001, step(0.48, 0.68, f), busy);
  scale(p.limbL, Math.max(0.001, left));
  scale(p.limbR, Math.max(0.001, right));
  const flex = busy * during(f, 0.62, 0.84);
  p.limbL.rz = -flex * 0.45 + Math.sin(clock * 1.6) * 0.08;
  p.limbR.rz = flex * 0.45;
  p.limbL.rx = p.limbR.rx = -flex * 0.5;
  scale(p.slime, Math.max(0.001, born * lerp(0.35 + Math.sin(clock * 1.2) * 0.1, 0.55 + melt * 0.45 + during(f, 0, 0.3) * 0.4, busy)));
}
