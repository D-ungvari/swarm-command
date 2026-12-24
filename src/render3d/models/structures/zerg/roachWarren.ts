import {
  blendAll, clamp01, Detail, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type AnimState, type Model, type Poses, type Sculpt, type Sdf, type Surface, type Vec3,
} from '../../../kit';
import { BONE, bed, bulge, claw, droplet, during, frac, gum, onSurface, pod, spray, throb, type PodPaint } from './nestParts';
import { addRoots, along, collapse, growBody, grown, loft, mix, muscle, scale, shell, step, tusk, Z } from './shared';

const thin = (color: number, glow = 0, rough = 0.16): Surface => ({ color, metal: 0, rough, glow, detail: Detail.Membrane });

// Rust and ochre shell, purple flesh and amber bile: green belongs to the Spawning Pool and the Baneling Nest
const BILE: PodPaint = { rim: thin(0x2e1406, 0.08), body: thin(0xc46a08, 0.85), core: thin(0xffc02c, 1.6), embryo: thin(0x7a3206, 0.45) };
const HIDE = {
  deep: tint(S.fleshDark, 0x281622, { rough: 0.5 }), low: tint(S.flesh, 0x50304a, { rough: 0.5 }),
  lit: tint(S.flesh, 0x7a4a5e, { rough: 0.42, team: 0.15 }), gullet: tint(S.fleshDark, 0x10060a, { rough: 0.35 }),
};
const SHELL = { base: tint(S.chitin, 0x4c2a24, { rough: 0.5 }), rim: tint(S.chitinTeam, 0xb87a5c, { rough: 0.45, team: 0.55 }) } as const;
/** Mask over the face. */
const MASK = { high: tint(S.chitin, 0xa0663a, { rough: 0.66 }), low: tint(S.chitin, 0x3c201c, { rough: 0.68 }), groove: tint(S.chitin, 0x2c181c, { rough: 0.6 }) };
const HORN = { pale: tint(BONE.pale, 0xa8845a), groove: tint(BONE.groove, 0x54362a), base: tint(BONE.base, 0x2e1a1c), worn: tint(BONE.worn, 0xe0c493) };
const SPIT: Surface = { color: 0xf09a1c, metal: 0, rough: 0.3, glow: 1.3, detail: Detail.Light };
const FLOOD = { deep: tint(S.acid, 0xc67a16, { glow: 0.45 }), murk: tint(S.acid, 0x4e2a0c, { glow: 0.1 }) };
const EYE = tint(S.eyeRed, 0xff5a20, { glow: 2.4 });

const HEAD: Vec3 = [0, 0.5, -0.34];
/** Direction from the middle of the head: `turn` from the front toward +X, `rise` above the horizon, in degrees. */
function look(turn: number, rise: number): Vec3 {
  const a = (turn * Math.PI) / 180;
  const e = (rise * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

/** Lamps on the +X side: turn, rise, radius. */
const LAMPS: ReadonlyArray<readonly [number, number, number]> = [[56, 14, 0.19], [50, 49, 0.165], [92, 56, 0.17]];
/** Heavy fang or spike in the den's own horn. */
const horn = (points: ReadonlyArray<Vec3>, r: number, o: Parameters<typeof claw>[2] = {}): Sculpt => claw(points, r, { ...o, tones: HORN });

/** Where the breath comes out, and the fang that drools. */
const MOUTH: Vec3 = [0, 0.5, 0.55];
const DROOL: Vec3 = [0.18, 0.47, 0.5];
/** Eyes in the dark: middle of the pair, half the distance between them, size. */
const EYES: ReadonlyArray<readonly [Vec3, number, number]> = [[[0.0, 0.42, 0.34], 0.08, 0.04], [[-0.13, 0.36, 0.45], 0.05, 0.029], [[0.14, 0.52, 0.4], 0.055, 0.031]];
const EYE_NAMES = ['eyesA', 'eyesB', 'eyesC'] as const;

/** Horned den: a bone mask over a gaping maw, crowned with claws, with a ribbed tongue for a ramp. */
export function roachWarren(): Model {
  const b = new ModelBuilder();
  b.part('root').part('head', [0, 0.1, -0.35], 'root').part('crown', [0, 0.95, -0.55], 'head').part('tongue', [0, 0.25, 0.3], 'root')
    .part('flapL', [0.92, 0.12, -0.05], 'root').part('flapR', [-0.92, 0.12, -0.05], 'root')
    .part('jawL', [0.8, 0.12, 0.5], 'root').part('jawR', [-0.8, 0.12, 0.5], 'root')
    .part('capL', [0.1, 1.42, -0.4], 'head').part('capR', [-0.1, 1.42, -0.4], 'head').part('guest', [0, 0.36, 0], 'root')
    .part('breathA', MOUTH, 'root').part('breathB', MOUTH, 'root').part('drool', DROOL, 'head').part('flood', [0, 0, 0], 'root');

  // ---- Head and skirt ----
  const mass = blendAll(0.3,
    ellipsoid(0, 0.0, 0, 1.3, 0.24, 1.3), ellipsoid(0, 0.48, -0.34, 0.9, 0.8, 0.8), ellipsoid(0, 0.98, -0.56, 0.62, 0.46, 0.44),
    mirrorX(ellipsoid(0.74, 0.1, 0.66, 0.34, 0.27, 0.54)), ellipsoid(0, -0.04, 1.08, 0.66, 0.13, 0.34));
  const maw = blendAll(0.1, ellipsoid(0, 0.4, 0.46, 0.3, 0.36, 0.42), ellipsoid(0, 0.42, 0.05, 0.24, 0.26, 0.4), ellipsoid(0, 0.4, 1.05, 0.38, 0.28, 0.62), ellipsoid(0, 0.26, 1.42, 0.4, 0.2, 0.3));
  const vent = blendAll(0.06, limb([0, 1.42, 0.2], [0, 1.0, -0.2], 0.16, 0.12), limb([0, 1.5, 0], [0, 1.1, -0.28], 0.13, 0.1));
  // The mask follows the skull alone, so that its jaw struts sink into the lobes beside the ramp
  const skull = blendAll(0.3, ellipsoid(0, 0.48, -0.34, 0.9, 0.8, 0.8), ellipsoid(0, 0.98, -0.56, 0.62, 0.46, 0.44), ellipsoid(0, 0.1, 0, 1.05, 0.3, 1.05));
  const on = (turn: number, rise: number, out = 0): Vec3 => {
    const { at, normal } = onSurface(skull, HEAD, look(turn, rise));
    return [at[0] + normal[0] * out, at[1] + normal[1] * out, at[2] + normal[2] * out];
  };
  const strand = (points: ReadonlyArray<readonly [number, number, number]>): Sdf[] => {
    const at = points.map(([turn, rise]) => on(turn, rise, -0.03));
    return at.slice(1).map((p, i) => limb(at[i], p, points[i][2] * 1.22, points[i + 1][2] * 1.22));
  };
  const bones = mirrorX(blendAll(0.075,
    ...strand([[0, 88, 0.06], [50, 79, 0.095], [35, 58, 0.075], [13, 46, 0.06], [14, 34, 0.1], [31, 20, 0.085], [37, 5, 0.09], [42, -9, 0.075], [47, -18, 0.03]]),
    ...strand([[15, 34, 0.08], [44, 31, 0.06], [78, 29, 0.045]]),
    ...strand([[36, 5, 0.07], [56, -4, 0.05], [80, 7, 0.035]]),
    ...strand([[45, 76, 0.07], [74, 62, 0.055], [92, 66, 0.035]]),
    ...strand([[78, 29, 0.045], [76, 46, 0.04], [74, 62, 0.05]])));
  const lamps = LAMPS.map(([turn, rise, r]) => ({ ...onSurface(mass, HEAD, look(turn, rise)), r }));
  const hollow = (d: number, x: number, y: number, z: number): number => {
    const e = -Math.min(maw(x, y, z), vent(x, y, z));
    const f = Math.max(0.09 - Math.abs(d - e), 0) / 0.09;
    return Math.max(d, e) + f * f * 0.0225;
  };
  const body: Sdf = (x, y, z) => {
    let d = mass(x, y, z);
    if (d > 0.14) return d;
    const q = Math.abs(x);
    if (q < 0.5) d = hollow(d, x, y, z);
    if (d > 0.14 || d < -0.16) return d;
    const a = Math.atan2(x, z);
    const low = step(0.5, 0.15, y);
    let h = (muscle(a + y * 0.7, 22) - 0.5) * 0.065 * low + noise3(x * 6, y * 6, z * 6) * 0.018;
    for (const { at, r } of lamps) {
      const e = Math.hypot(q - at[0], y - at[1], z - at[2]) / r;
      // Eyelid folds around each lamp
      if (e < 2.1) h += 0.04 * Math.exp(-(((e - 1.2) / 0.2) ** 2)) - 0.09 * step(1.05, 0.6, e) + Math.cos((e - 1.2) * 14) * 0.012 * step(2.1, 1.3, e) * step(1, 1.2, e);
    }
    d -= h;
    if (z < -0.62 || y < 0.14) return d;
    // Fibrous bone
    const k = bones(x, y, z) + (Math.abs(Math.sin((x * 1.3 + y - z * 0.6) * 21 + noise3(x * 6, y * 6, z * 6) * 2.5)) - 0.6) * 0.012;
    // Skin draws back a little along the edge of the bone
    d += Math.exp(-(((k - 0.03) / 0.022) ** 2)) * 0.022;
    const f = Math.max(0.03 - Math.abs(d - k), 0) / 0.03;
    return Math.min(d, k) - f * f * 0.0075;
  };
  b.addSculpt('root', sculpt(body, {
    min: [-1.42, -0.04, -1.42], max: [1.42, 1.56, 1.46], cell: 0.058, occlusion: 0.16,
    paint: (x, y, z, _nx, ny) => {
      const n = noise3(x * 6, y * 6, z * 6);
      const inside = Math.min(maw(x, y, z), vent(x, y, z));
      const k = z < -0.62 || y < 0.14 ? 1 : bones(x, y, z);
      if (k < 0.022) {
        const grain = Math.abs(Math.sin((x * 1.3 + y - z * 0.6) * 21 + n * 2.5));
        return mix(mix(MASK.low, MASK.high, step(0.03, -0.008, k) * (0.85 + n * 0.3)), MASK.groove, step(0.35, 0.05, grain) * 0.45);
      }
      if (inside < 0.05) return mix(HIDE.low, HIDE.gullet, step(0.05, -0.01, inside + n * 0.02));
      const m = muscle(Math.atan2(x, z) + y * 0.7, 22);
      const fold = mix(HIDE.deep, HIDE.low, step(0.05, 0.75, m + n * 0.3));
      let near = 9;
      for (const { at, r } of lamps) near = Math.min(near, Math.hypot(Math.abs(x) - at[0], y - at[1], z - at[2]) / r);
      const upper = mix(HIDE.low, HIDE.lit, step(0.1, 0.9, ny * 0.5 + 0.4 + n * 0.4));
      const flesh = mix(fold, upper, step(0.2, 0.55, y));
      return mix(mix(flesh, BILE.rim, step(1.25, 1.0, near)), HIDE.deep, step(0.12, 0, y));
    },
  }), {}, { skin: { part: 'head', weight: (_x, y) => step(0.12, 0.6, y) } });
  addRoots(b, 'root', 15, 1.12, 1.42, 0.07, 2, 0.36, 0.25);

  const cheekNormal = onSurface(mass, HEAD, look(86, 30)).normal;
  const seats: ReadonlyArray<Vec3> = [cheekNormal, [-cheekNormal[0], cheekNormal[1], cheekNormal[2]]];
  lamps.forEach(({ at, normal, r }, i) => {
    for (const s of [1, -1]) {
      const seat: Vec3 = [s * (at[0] - normal[0] * 0.05), at[1] - normal[1] * 0.05, at[2] - normal[2] * 0.05];
      const part = LAMP_PARTS[s > 0 ? 0 : 1][i];
      b.part(part, seat, 'head').addSculpt(part, pod(seat, [normal[0] * s, normal[1], normal[2]], r * 0.94, BILE, { seed: i * 2 + s, dome: 0.8, segments: 18, rings: 8 }));
    }
  });

  // Two shells lie over the crown of the head; bile shows from under them when they lift
  for (const s of [1, -1]) {
    const over = (turn: number, rise: number, out: number): Vec3 => {
      const { at, normal } = onSurface(mass, HEAD, look(turn, rise));
      return [s * (at[0] + normal[0] * out), at[1] + normal[1] * out, at[2] + normal[2] * out];
    };
    b.addSculpt(s > 0 ? 'capL' : 'capR', shell([over(10, 100, 0.0), over(50, 90, 0.06), over(72, 72, 0.07), over(84, 52, 0.1), over(90, 36, 0.14)], [0.12, 0.26, 0.31, 0.25, 0.02], {
      ...SHELL, arch: 0.85, steps: 14, across: 10, rings: 4, ringDepth: 0.035, keel: 0.06, thickness: 0.07, up: [0, 1, 0], team: 1,
    }));
    b.addSculpt(s > 0 ? 'capL' : 'capR', horn([over(62, 82, 0.1), over(64, 80, 0.24), over(60, 84, 0.34)], 0.055, { segments: 8, steps: 7 }));
    // Hide over the cheek, where something presses from inside
    const cheek = onSurface(mass, HEAD, look(86, 30));
    const n: Vec3 = [s * cheek.normal[0], cheek.normal[1], cheek.normal[2]];
    const part = PUSH_PARTS[s > 0 ? 0 : 1];
    b.part(part, [s * cheek.at[0], cheek.at[1], cheek.at[2]], 'head');
    b.addSculpt(part, bulge([s * cheek.at[0], cheek.at[1], cheek.at[2]], n, 0.25, [[-0.3, 0.15, 0.85, 0.24], [0.25, 0.32, 0.65, 0.2], [0.2, -0.3, 0.7, 0.22]], HIDE.low, tint(HIDE.lit, 0xa87a62, { team: 0 })));
  }
  // Gorge under the seam between the two shells: lit when they are forced apart
  for (const [rise, r] of [[85, 0.17], [95, 0.17]] as const) {
    const { at, normal } = onSurface(mass, HEAD, look(0, rise));
    b.addSculpt('head', pod([at[0] - normal[0] * 0.05, at[1] - normal[1] * 0.05, at[2] - normal[2] * 0.05], normal, r, BILE, { seed: rise, dome: 0.6, segments: 14, rings: 5, stretch: 1.2 }));
  }
  // Gums and beads around the upper vent
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.28;
    const at: Vec3 = [Math.sin(a) * 0.115, 1.2 + Math.cos(a) * 0.05, -0.04 - Math.cos(a) * 0.15];
    b.addSculpt('head', pod(at, [-Math.sin(a) * 0.5, 0.9, Math.cos(a) * 0.4 + 0.3], 0.04, { rim: Z.gutDark, body: Z.sinew, core: BONE.pale }, { segments: 8, rings: 4, dome: 1.1 }));
  }
  // Stitches between the two halves of the mask
  for (let i = 0; i < 4; i++) {
    const c = on(0, 40 + i * 4.5, 0.02);
    const w = 0.085 + i * 0.006;
    b.addSculpt('head', tusk([[-w, c[1], c[2] - 0.02], [0, c[1] - 0.012, c[2] + 0.022], [w, c[1] + 0.01, c[2] - 0.02]], [0.02, 0.013, 0.02], { segments: 6, steps: 5, paint: () => MASK.low }));
  }

  // ---- Crown of claws ----
  const CROWN: ReadonlyArray<readonly [number, number, number]> = [[23, 0.215, 0.98], [63, 0.185, 0.8]];
  for (const s of [1, -1]) {
    for (const [lean, r, length] of CROWN) {
      const a = (lean * Math.PI) / 180;
      const dir: Vec3 = [Math.sin(a) * s, Math.cos(a) * 0.93, -Math.cos(a) * 0.34 - 0.06];
      const root = onSurface(mass, [0, 0.72, -0.48], dir);
      const p = (out: number, inward: number, fwd: number): Vec3 => [
        root.at[0] + dir[0] * out - s * inward, root.at[1] + dir[1] * out + inward * 0.25, root.at[2] + dir[2] * out + fwd];
      b.addSculpt('crown', horn([p(-0.06, 0, 0), p(length * 0.4, -0.03, 0.0), p(length * 0.78, 0.02, 0.09), p(length, 0.12, 0.23)], r, { steps: 15, segments: 12, up: [0, 0, 1], seed: lean }));
      b.addSculpt('crown', gum(p(0.02, 0, 0), dir, r, { outer: SHELL.base, inner: HIDE.low, length: r * 1.7, segments: 20 }));
    }
    // Lesser spikes between them
    for (const [lean, back, k] of [[0.01, -0.02, 0.75], [43, 0.05, 1], [84, 0.02, 0.95], [100, 0.12, 0.7]] as const) {
      if (lean < 1 && s < 0) continue;
      const a = (lean * Math.PI) / 180;
      const dir: Vec3 = [Math.sin(a) * s, Math.cos(a) * 0.95, -0.1 + back * 4];
      const { at } = onSurface(mass, [0, 0.72, -0.46], dir);
      b.addSculpt('crown', horn([[at[0] - dir[0] * 0.04, at[1] - dir[1] * 0.04, at[2]], [at[0] + dir[0] * 0.13 * k, at[1] + dir[1] * 0.13 * k + 0.02, at[2]], [at[0] + dir[0] * 0.2 * k, at[1] + dir[1] * 0.2 * k + 0.1 * k, at[2] + 0.05]], 0.06 * k, { segments: 8, steps: 7 }));
    }
  }

  // Scutes shingled down the back, largest in the middle
  for (const [turn, rise, w, length] of [[180, 46, 0.3, 0.42], [180, 20, 0.34, 0.46], [142, 34, 0.24, 0.38], [-142, 34, 0.24, 0.38], [146, 10, 0.24, 0.36], [-146, 10, 0.24, 0.36]] as const) {
    const top = onSurface(mass, HEAD, look(turn, rise + 14));
    const low = onSurface(mass, HEAD, look(turn, rise - 12));
    const raise = (p: { at: Vec3; normal: Vec3 }, by: number): Vec3 => [p.at[0] + p.normal[0] * by, p.at[1] + p.normal[1] * by, p.at[2] + p.normal[2] * by];
    const tip = raise(low, 0.13);
    b.addSculpt('head', shell([raise(top, -0.05), raise(onSurface(mass, HEAD, look(turn, rise + 2)), 0.02), [tip[0], tip[1] + (0.42 - length), tip[2]]], [w * 0.7, w, 0.02], {
      ...SHELL, arch: 0.8, steps: 7, across: 6, rings: 2, keel: 0.05, thickness: 0.05, up: top.normal, team: rise > 30 ? 0.8 : 0.3,
    }));
  }

  // ---- Side valves: thick shells with a row of lights inside ----
  const VALVE: ReadonlyArray<Vec3> = [[0.78, 0.2, 0.92], [1.05, 0.31, 0.6], [1.2, 0.4, 0.08], [1.14, 0.42, -0.46], [0.84, 0.36, -0.92]];
  for (const s of [1, -1]) {
    const part = s > 0 ? 'flapL' : 'flapR';
    const flip = (p: Vec3, out = 0, up = 0): Vec3 => [s * (p[0] + out), p[1] + up, p[2]];
    b.addSculpt(part, shell(VALVE.map((p) => flip(p)), [0.05, 0.26, 0.34, 0.33, 0.06], {
      ...SHELL, arch: 0.95, steps: 18, across: 10, rings: 6, ringDepth: 0.03, keel: 0.05, thickness: 0.085, up: [s * 0.86, -0.36, 0.3], team: 1,
    }));
    b.addSculpt(part, tusk(VALVE.map((p) => flip(p, -0.03, 0.02)), [0.03, 0.2, 0.27, 0.26, 0.04], {
      segments: 12, steps: 16, flat: 0.34, up: [s * 0.86, -0.36, 0.3], rings: 9, ringDepth: 0.06, paint: (_u, x, y, z) => mix(HIDE.low, HIDE.deep, 0.4 + noise3(x * 8, y * 8, z * 8) * 0.8),
    }));
    for (let i = 0; i < 6; i++) {
      const u = 0.15 + i * 0.135;
      const f = u * 4;
      const k = Math.min(3, Math.floor(f));
      const m = VALVE[k].map((c, e) => c + (VALVE[k + 1][e] - c) * (f - k)) as [number, number, number];
      const r = 0.058 + 0.03 * Math.sin(u * Math.PI);
      b.addSculpt(part, pod(flip(m, -0.075, 0.075), [-s * 0.9, 0.5, 0.05], r, BILE, { segments: 12, rings: 5, dome: 0.85, seed: i, stretch: 1.15 }));
      if (i < 4) {
        const w = VALVE[Math.min(4, k + 1)];
        b.addSculpt('root', horn([[s * (w[0] - 0.34), 0.2, m[2] - 0.05], [s * (w[0] - 0.3), 0.38, m[2] - 0.03], [s * (w[0] - 0.33), 0.5, m[2]]], 0.055, { segments: 8, steps: 7, seed: i }));
      }
    }
  }

  // ---- Tongue ----
  b.addSculpt('tongue', loft([[0, 0.26, 0.0], [0, 0.27, 0.5], [0, 0.25, 0.86], [0, 0.17, 1.18], [0, 0.0, 1.43]], {
    segments: 18, steps: 46, up: [0, 1, 0],
    section: (u, j) => {
      const a = (j / 18) * Math.PI * 2;
      const w = along([0.17, 0.22, 0.28, 0.39, 0.47, 0.42, 0.2], u);
      const c = Math.cos(a);
      const x = Math.sin(a);
      const ridge = tongueRib(u, x);
      // Trough down the middle, ribs across
      return [c > 0 ? 0.03 + c * 0.02 + ridge * 0.045 * (1 - x ** 6) + x * x * 0.07 * (1 - u * 0.6) - Math.exp(-x * x * 60) * 0.03 : c * 0.05, x * w * (1 + ridge * 0.06)];
    },
    paint: (u, j) => {
      const x = Math.sin((j / 18) * Math.PI * 2);
      const lit = step(0.25, 0.85, tongueRib(u, x)) * step(0.02, 0.35, u) * (1 - 0.6 * Math.exp(-x * x * 60));
      return mix(TONGUE.fold, mix(TONGUE.rib, TONGUE.edge, step(0.55, 0.95, Math.abs(x))), lit);
    },
  }));

  // ---- Fangs around the ramp ----
  for (const s of [1, -1]) {
    const FANGS: ReadonlyArray<readonly [number, ReadonlyArray<Vec3>]> = [
      [0.135, [[0.68, 0.16, 0.9], [0.86, 0.44, 1.06], [0.76, 0.72, 1.16], [0.5, 0.86, 1.14]]],
      [0.085, [[0.56, 0.08, 1.14], [0.72, 0.28, 1.28], [0.66, 0.46, 1.36], [0.48, 0.55, 1.34]]],
      [0.08, [[0.47, 0.24, 0.68], [0.55, 0.48, 0.84], [0.48, 0.64, 0.92], [0.36, 0.7, 0.9]]],
    ];
    FANGS.forEach(([r, points], i) => {
      const line = points.map(([x, y, z]): Vec3 => [s * x, y, z]);
      b.addSculpt(s > 0 ? 'jawL' : 'jawR', horn(line, r, { steps: i === 0 ? 14 : 10, segments: i === 0 ? 12 : 9, up: [s, 0, 0.4], seed: i * 3 + s }));
      b.addSculpt(s > 0 ? 'jawL' : 'jawR', gum([line[0][0], line[0][1] + 0.05, line[0][2] + 0.02], [line[1][0] - line[0][0], line[1][1] - line[0][1], line[1][2] - line[0][2]], r, { outer: HIDE.deep, inner: HIDE.lit }));
    });
    for (const [x, y, z, k] of [[0.86, 0.22, 1.12, 1], [0.46, 0.12, 1.36, 0.8], [0.98, 0.18, 0.98, 0.8], [0.42, 0.26, 0.92, 0.7], [0.72, 0.36, 0.72, 0.9]] as const) {
      b.addSculpt('root', horn([[s * x, y - 0.05, z], [s * (x + 0.05), y + 0.1 * k, z + 0.03], [s * (x + 0.02), y + 0.2 * k, z + 0.05]], 0.05 * k, { segments: 8, steps: 6 }));
    }
    // Jaw plate: a serrated shell that grinds along the ramp
    b.addSculpt(s > 0 ? 'jawL' : 'jawR', shell([[s * 0.6, 0.34, 0.34], [s * 0.66, 0.42, 0.56], [s * 0.76, 0.41, 0.84], [s * 0.82, 0.25, 1.14]], [0.1, 0.19, 0.2, 0.02], {
      ...SHELL, arch: 0.9, steps: 11, across: 8, rings: 3, ringDepth: 0.035, keel: 0.05, thickness: 0.06, up: [s * 0.25, 0.95, 0.1], team: 0.35,
    }));
    for (let i = 0; i < 4; i++) {
      const z = 0.5 + i * 0.13;
      const x = 0.5 + i * 0.028;
      b.addSculpt(s > 0 ? 'jawL' : 'jawR', horn([[s * (x + 0.05), 0.36, z], [s * (x - 0.03), 0.37, z + 0.02], [s * (x - 0.1), 0.34, z + 0.05]], 0.036, { segments: 6, steps: 5, up: [0, 1, 0] }));
    }
    // Fangs hanging from the arch of the maw
    for (const [x, y, z, k] of [[0.07, 0.8, 0.44, 1], [0.19, 0.74, 0.46, 1.25]] as const) {
      b.addSculpt('head', horn([[s * x, y, z], [s * x * 0.98, y - 0.1 * k, z + 0.05], [s * x * 0.9, y - 0.2 * k, z + 0.04]], 0.036 * k, { segments: 8, steps: 6, up: [0, 0, 1] }));
    }
  }

  // ---- Something waits in the dark ----
  b.addSculpt('guest', shell([[0, 0.5, -0.12], [0, 0.52, 0.06], [0, 0.45, 0.2], [0, 0.35, 0.27]], [0.12, 0.19, 0.15, 0.03], { ...SHELL, arch: 1.1, steps: 8, across: 8, rings: 3, keel: 0.03, thickness: 0.05, team: 0.6 }));
  for (const s of [1, -1]) b.addSculpt('guest', horn([[s * 0.1, 0.33, 0.12], [s * 0.17, 0.31, 0.27], [s * 0.06, 0.3, 0.39]], 0.036, { segments: 7, steps: 7 }));
  EYES.forEach(([at, half, r], i) => {
    b.part(EYE_NAMES[i], at, i === 0 ? 'guest' : 'root');
    for (const s of [1, -1]) b.add(EYE_NAMES[i], sphere(r, 8), EYE, { at: [at[0] + s * half, at[1], at[2]], scale: [1.35, 0.8, 0.8], rot: [0, 0, s * 0.45] });
  });
  for (const name of BREATHS) {
    const left = name === 'breathA';
    for (const drop of spray(MOUTH, [left ? 0.1 : -0.1, 0.05, 0.55], 0.2, 13, 0.03, left ? 0 : 2, SPIT)) b.addSculpt(name, drop);
  }
  b.addSculpt('drool', droplet(DROOL, 0.024, BILE.core));
  // Bile that runs out over the ground at the end
  b.addSculpt('flood', bed((x, z) => 0.03 + noise3(x * 4, 2, z * 4) * 0.015, (a) => 1.02 + 0.22 * noise3(Math.sin(a) * 2, 7, Math.cos(a) * 2), 5, 28, (x, _y, z) => mix(FLOOD.deep, FLOOD.murk, step(0.35, 0.95, Math.hypot(x, z) + noise3(x * 3, 4, z * 3) * 0.35))));

  return b.build({ height: 2.05, radius: 1.5 }, (p, s) => {
    const clock = s.time + s.seed * 40;
    pose(p, s, clock);
    shove(p, s, clock, seats);
    mouth(p, s, clock);
    collapse(p.root, s);
  });
}

/** Slow breath through the whole den: head, then crown, then the side shells. */
function pose(p: Poses, s: AnimState, clock: number): void {
  growBody(p.root, s);
  const air = Math.sin(clock * 1.1);
  const lag = Math.sin(clock * 1.1 - 0.9);
  const late = Math.sin(clock * 1.1 - 1.7);
  const pulse = throb(clock, 0.6) * (1 - s.busy) * 0.6 + throb(clock, 1.4) * s.busy;
  const g = grown(s.build, 0.1, 0.8);
  const dead = smooth(s.death * 1.5);
  const hurt = 1 - s.health;
  const { head, crown, flapL, flapR, tongue } = p;
  head.sy = (0.45 + 0.55 * g) * (1 + air * 0.032) * (1 - hurt * 0.05);
  head.sx = head.sz = 1 + air * 0.012 + pulse * 0.01;
  head.rx = air * 0.01 + dead * 0.25;
  head.rz = Math.sin(clock * 0.43) * 0.012;
  // The crown sprouts last and falls open in death
  const horns = grown(s.build, 0.45, 0.98);
  crown.sx = crown.sz = 0.6 + 0.4 * horns + dead * 0.25;
  crown.sy = Math.max(0.05, horns);
  crown.rx = lag * 0.045 + s.busy * 0.05 * Math.sin(clock * 3.3) - dead * 0.5;
  const open = 0.09 + late * 0.095 + s.busy * (0.24 + 0.09 * Math.sin(clock * 3.3)) - (1 - g) * 0.7 + dead * 0.35;
  flapL.rz = -open;
  flapR.rz = open;
  flapL.sy = flapR.sy = grown(s.build, 0.2, 0.75);
  const lick = Math.sin(clock * 0.9);
  tongue.sz = (0.3 + 0.7 * grown(s.build, 0.3, 0.9)) * (1 + lick * 0.01);
  tongue.sy = 1 + lick * 0.08 + s.busy * 0.22 * Math.sin(clock * 4.2);
  // Light runs up the lamps from the lowest to the hidden one
  for (let i = 0; i < 3; i++) {
    const swell = grown(s.build, 0.45 + i * 0.1, 0.75 + i * 0.1) * (1 + 0.05 * Math.sin(clock * 1.1 - i * 0.8) + pulse * 0.1 + s.busy * 0.13) * (1 - 0.75 * smooth(s.death * 5 - i * 0.7));
    scale(p[LAMP_PARTS[0][i]], swell);
    scale(p[LAMP_PARTS[1][i]], swell);
  }
}

/** Something inside throws itself against the shell: rarely and softly at rest, left and right in turn while the den is at work. */
function shove(p: Poses, s: AnimState, clock: number, seats: ReadonlyArray<Vec3>): void {
  const alive = 1 - clamp01(s.death * 6);
  const ready = grown(s.build, 0.85, 1) * alive;
  const dead = smooth(s.death * 1.7);
  let roll = 0;
  let lift = 0;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const f = frac(clock / 1.9 + i * 0.5);
    // Quick thrust, held trembling, slow release
    const thrust = f < 0.07 ? f / 0.07 : f < 0.3 ? 1 + Math.sin(clock * 38) * 0.08 : f < 0.52 ? 1 - smooth((f - 0.3) / 0.22) : 0;
    const force = Math.max(thrust * s.busy, during(frac(clock / 12 + i * 0.5), 0, 0.09) * 0.45) * ready;
    const push = p[PUSH_PARTS[i]];
    const n = seats[i];
    const out = force * 0.2 - 0.14;
    push.x = n[0] * out;
    push.y = n[1] * out;
    push.z = n[2] * out;
    const cap = p[i === 0 ? 'capL' : 'capR'];
    cap.rz = -side * (force * 0.2 + s.busy * 0.05 + 0.02 * Math.sin(clock * 1.1 - 1.2)) - side * dead * 0.35;
    cap.x = side * (force * 0.14 + s.busy * 0.05);
    cap.y = force * 0.07 - dead * 0.05;
    cap.rx = -force * 0.2 - s.busy * 0.04;
    scale(cap, grown(s.build, 0.3, 0.8));
    roll += side * force;
    lift += force;
  }
  p.head.rz -= roll * 0.035;
  p.head.x = roll * 0.02;
  p.crown.rz = -roll * 0.05;
  p.head.y = lift * 0.012;
}

const PEEK = [[8.3, 0, 0.42], [6.7, 0.45, 0.72], [10.1, 0.7, 0.9]] as const;

/** Jaws that grind, eyes that open and vanish, sour breath, and a head that looks out while the den is busy. */
function mouth(p: Poses, s: AnimState, clock: number): void {
  const alive = s.death > 0 ? 0 : 1;
  const ready = s.build < 0.95 ? 0 : alive;
  const g = grown(s.build, 0.25, 0.85);
  const dead = smooth(s.death * 1.4);
  // Three catching strokes, then a pause; at work the jaws gape and snap
  const f = frac(clock / 6.5);
  const stroke = f < 0.36 ? Math.sin((f / 0.12) * Math.PI * 2) * during(f, 0, 0.36) + Math.sin(clock * 41) * 0.12 : 0;
  const snap = 0.5 + 0.5 * Math.sin(clock * 3.7);
  const gape = 0.03 * Math.sin(clock * 1.1) + s.busy * (0.32 * snap * snap - 0.05) + dead * 0.4 - (1 - g) * 0.3;
  p.jawL.z = stroke * 0.055 * alive * (1 - s.busy);
  p.jawR.z = -p.jawL.z;
  p.jawL.ry = gape;
  p.jawR.ry = -gape;
  p.jawL.rx = stroke * 0.03 * (1 - s.busy);
  p.jawR.rx = -p.jawL.rx;
  scale(p.jawL, g);
  scale(p.jawR, g);

  const look = during(frac(clock / 5.3), 0.1, 0.8);
  p.guest.z = -0.3 + 0.1 * during(frac(clock / 8.3), 0, 0.42) + s.busy * (0.16 + 0.55 * look);
  p.guest.y = s.busy * look * 0.04 + Math.sin(clock * 2.1) * 0.008;
  p.guest.ry = Math.sin(clock * 0.9) * 0.2;
  scale(p.guest, Math.max(0.001, ready * (0.9 + 0.1 * s.busy)));
  for (let i = 0; i < EYE_NAMES.length; i++) {
    const [period, from, to] = PEEK[i];
    const c = frac(clock / period);
    const open = Math.min(1, during(c, from, to) * 5);
    const blink = frac(clock / 2.3 + i * 0.37) < 0.05 ? 0.12 : 1;
    const eyes = p[EYE_NAMES[i]];
    eyes.sy = Math.max(0.001, ready * Math.max(open, i === 0 ? s.busy : 0) * blink);
    eyes.sx = eyes.sz = eyes.sy > 0.02 ? 1 : 0.001;
    if (i > 0) eyes.x = Math.sin(clock * 0.8 + i * 2) * 0.025;
  }
  exhale(p, s, 'breathA', frac(clock / 4.4), 1, ready);
  exhale(p, s, 'breathB', frac(clock / 4.4 + 0.5), s.busy, ready);
  const d = frac(clock / 3.9);
  const t = Math.max(0, d - 0.8) * 3.9;
  const fall = 4.4 * t * t;
  p.drool.y = -fall;
  scale(p.drool, ready && fall < 0.2 ? Math.max(0.001, Math.min(1, d * 1.5)) : 0.001);

  const flood = smooth(s.death * 1.5 - 0.3);
  p.flood.sx = p.flood.sz = Math.max(0.001, flood);
  p.flood.sy = Math.max(0.001, flood * 3);
  p.flood.y = flood * 0.24;
  p.flood.z = 0.45;
}

/** One breath: a burst of spittle that flies out over the tongue, spreads, falls and is gone. */
function exhale(p: Poses, s: AnimState, name: string, f: number, amount: number, ready: number): void {
  const puff = p[name];
  const life = f / 0.22;
  const on = life < 1 ? ready * amount * Math.min(1, life * 7) * Math.min(1, (1 - life) * 4) : 0;
  puff.sx = Math.max(0.001, on * (0.4 + life * 1.1));
  puff.sz = Math.max(0.001, on * (0.3 + life * (0.7 + 0.25 * s.busy)));
  puff.sy = Math.max(0.001, on * (0.7 + 0.4 * life));
  puff.z = Math.min(1, life) * 0.3 - 0.1;
  puff.y = life < 1 ? Math.sin(life * Math.PI * 0.9) * 0.2 - life * life * 0.22 : 0;
}

const TONGUE = {
  fold: tint(S.flesh, 0x2e0c18, { rough: 0.28 }), rib: tint(S.flesh, 0x94485a, { rough: 0.3, team: 0.15 }), edge: tint(S.flesh, 0x6a2a40, { rough: 0.3 }),
};
/** Ribs bow toward the tip and wander a little, 0..1. */
function tongueRib(u: number, x: number): number {
  const t = u * 12 + x * x * 0.55 + noise3(u * 9, x * 1.5, 3) * 0.35;
  return Math.sin(Math.min(1, (t - Math.floor(t)) * 1.25) * Math.PI) ** 0.7;
}
const BREATHS = ['breathA', 'breathB'] as const;
const PUSH_PARTS = ['pushL', 'pushR'] as const;
const LAMP_PARTS = [['lampL0', 'lampL1', 'lampL2'], ['lampR0', 'lampR1', 'lampR2']] as const;
