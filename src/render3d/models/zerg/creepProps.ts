import { clamp01, Detail, ModelBuilder, noise3, S, sphere, TAU, tint, type Model, type Sculpt, type Surface, type Vec3 } from '../../kit';
import { caulDrawn, caulTorn, eggOpen, eggWithered } from '../../growth';
import { along, cord, drum, glowPair, loft, mix, polar, sac, scale, sheathed, spikePaint, step, turnAbout, tusk, Z } from '../structures/zerg/shared';
import { patch } from '../structures/zerg/denKit';
import { FlyerBuilder, mixSurface } from './flyerKit';
import { heart } from './hatchlings';

/** The shell is the largest face of a young base, so it takes the owner's colour: red flesh of its own would pass for a red owner. */
const HIDE = tint(Z.hide, 0x7c5050, { team: 0.7 });
const HIDE_DARK = tint(Z.hideDark, 0x2a181c, { team: 0.4 });
/** Skin stretched so thin that the light inside shows through. */
const THIN: Surface = { color: 0xa8746a, metal: 0, rough: 0.34, team: 0.85, glow: 0.05, detail: Detail.Flesh };
/** Inside of the shell. Chitin, since light turns red in flesh, whoever owns it. */
const LINING = tint(S.chitinTeam, 0x80584f, { rough: 0.34, team: 0.85 });
const EMBER = glowPair(0x7a2010, 0xffa040, 1);

const LOBES = 7;
const LOBE_NAMES = Array.from({ length: LOBES }, (_, i) => `lobe${i}`);
/** Bearing of a lobe. None points at the camera, so that the open egg shows what is in it. */
const lobeAt = (i: number): number => ((i + 0.5) / LOBES) * TAU;
const LIP = 1.02;
const LIP_HEIGHT = 0.46;

const ACROSS = 6;
/** Half widths of a lobe from the lip to the crown, and how far it vaults out over its middle line. */
const LOBE_WIDTH = [0.36, 0.45, 0.36, 0.19, 0.015];
const VAULT = 0.3;

/** Fleshy lobe on the bearing `a` that closes the egg from the lip to the crown: hide outside, wet and warm within. */
function lobe(a: number): Sculpt {
  const seamAt = (j: number): number => (j <= ACROSS ? (j / ACROSS) * 2 - 1 : 1 - ((j - ACROSS - 1) / ACROSS) * 2);
  return loft([polar(a, LIP - 0.02, LIP_HEIGHT - 0.06), polar(a, 0.95, 0.74), polar(a, 0.7, 1.02), polar(a, 0.34, 1.18), polar(a, 0.05, 1.22)], {
    segments: (ACROSS + 1) * 2, steps: 9, up: polar(a, 1, 0.6),
    section: (u, j) => {
      const v = seamAt(j);
      const w = along(LOBE_WIDTH, u);
      const crease = 0.02 * Math.sin(u * 19) * (1 - v * v);
      return [(1 - v * v) * w * VAULT + crease - (j > ACROSS ? 0.045 + 0.05 * (1 - v * v) * step(1, 0.5, u) : 0), v * w * (j > ACROSS ? 0.93 : 1)];
    },
    paint: (u, j, x, y, z) => {
      const v = Math.abs(seamAt(j));
      const n = noise3(x * 5, y * 5, z * 5);
      if (j > ACROSS) return mix(mix(LINING, THIN, step(0.75, 0.1, v + n * 0.3) * step(1, 0.6, u)), Z.sinew, step(0.75, 1, v));
      const band = step(0.25, 0.75, Math.sin(u * 19) * 0.5 + 0.5);
      return mix(mix(HIDE_DARK, mix(HIDE, S.chitinTeam, 0.62), band * step(0.95, 0.6, v + n * 0.25)), Z.scuteRim, step(0.88, 1, v) * 0.8 + step(0.8, 1, u) * 0.6);
    },
  });
}

/** Wet skin torn open by what grows under it: pale where it is stretched, dark and thick where it holds on. */
const CAUL: Surface = { color: 0xd0ac98, metal: 0, rough: 0.16, glow: 0.05, detail: Detail.Membrane };
const CAUL_THICK: Surface = { color: 0x80584e, metal: 0, rough: 0.22, detail: Detail.Membrane };
/** Dome of height 1 that the caul follows; `t` 0..1 from the ground to the top. */
const caulAt = (a: number, t: number): Vec3 => polar(a, 1.24 * Math.cos(t * Math.PI * 0.5) ** 0.75, Math.sin(t * Math.PI * 0.5));
/** Bearing of a strand at `t`: none runs straight. */
const strandAt = (i: number, t: number): number => lobeAt(i) + 0.17 * Math.sin(i * 2.4) * Math.sin(t * Math.PI) + 0.06 * Math.sin(t * 7 + i * 2);

/** Caul over what grows out of the egg: skin in rags from the ground up and round the top, held together by a few strands. */
function addCaul(b: ModelBuilder): void {
  for (let i = 0; i < LOBES; i++) {
    const thick = 0.75 + 0.45 * noise3(i * 3.7, 2, 5);
    // One strand has snapped already and hangs from the top
    const from = i === 4 ? 0.52 : 0;
    b.addSculpt('caul', tusk([0, 0.25, 0.5, 0.75, 1].map((q) => { const t = from + (1 - from) * q; return caulAt(strandAt(i, t), t); }),
      [from ? 0.004 : 0.1, 0.05 * thick, 0.024 * thick, 0.036 * thick, 0.06], { segments: 5, steps: 10, paint: (u) => mix(CAUL_THICK, CAUL, 1 - Math.abs(u * 2 - 1)) }));
    // Between two strands the skin has shrunk back into bows, below from the ground and above from the top
    const rag = (low: number, high: number, sag: number, at: number): void => {
      b.addSculpt('caul', patch(7, 3, (u, v) => {
        const bow = Math.sin(u * Math.PI) ** 0.7;
        const t = low + (high - low) * v + (low === 0 ? -v : 1 - v) * sag * bow;
        return caulAt(strandAt(i, t) * (1 - u) + (strandAt((i + 1) % LOBES, t) + (i === LOBES - 1 ? TAU : 0)) * u, t);
      }, (u, v, q) => mix(CAUL_THICK, CAUL, Math.sin(u * Math.PI) * 0.8 + noise3(q[0] * 6, q[1] * 6, q[2] * 6 + at) * 0.5 - (low === 0 ? 1 - v : v) * 0.4), 0.02));
    };
    if (i !== 3 && i !== 4) rag(0, 0.3 + 0.16 * Math.abs(Math.sin(i * 1.9)), 0.2, i);
    // Open to the camera, like a hood
    if (i > 0 && i < LOBES - 1) rag(0.84 - 0.2 * Math.abs(Math.sin(i * 2.7)), 1, 0.1, i + 9);
  }
}

/**
 * Egg that a structure grows in: a swollen cup clasped by banded ribs, closed by seven lobes that part and wither. The caul stays over
 * the young structure until the last second. 3 x 3 tiles; `build` drives it, `alt` is the height of what grows in it.
 */
export function buildCocoon(): Model {
  const b = new ModelBuilder();
  b.part('base').part('cup', [0, 0, 0], 'base').part('ribs', [0, 0, 0], 'base').part('caul', [0, 0, 0], 'base');
  for (let i = 0; i < LOBES; i++) b.part(LOBE_NAMES[i], polar(lobeAt(i), LIP, LIP_HEIGHT), 'cup');
  addCaul(b);
  let vein = 0;
  let fold = 0;
  // From the bottom of the bowl over the lip and down the outside
  b.addSculpt('cup', drum([[0.02, 0.2], [0.5, 0.2], [0.82, 0.27], [0.94, 0.42], [LIP, 0.5], [1.12, 0.42], [1.2, 0.24], [1.26, 0.06], [1.27, -0.06]], {
    around: 70, rows: 17, hollows: 1.8,
    warp: (a, y) => 1 + step(0.14, 0, y) * (Math.cos(a * 11) * 0.035 + noise3(Math.cos(a) * 4, Math.sin(a) * 4, 3) * 0.07 - 0.03),
    relief: (a, t, r) => {
      fold = Math.sqrt(Math.abs(Math.sin((a * LOBES) / 2)));
      vein = Math.max(cord(Math.cos(a) * 3.6, Math.sin(a) * 3.6, r * 1.4, 4.5), 0.7 * cord(Math.cos(a) * 7 + 3, Math.sin(a) * 7, r * 3, 4.5));
      return step(0.45, 0.62, t) * ((fold - 0.7) * 0.2 + vein * 0.03) + noise3(Math.cos(a) * r * 4, 1, Math.sin(a) * r * 4) * 0.025;
    },
    paint: (a, t, r) => {
      const n = noise3(Math.cos(a) * r * 3 + 5, 2, Math.sin(a) * r * 3);
      if (t < 0.5) return mix(mix(HIDE_DARK, S.fleshDark, 0.5 + n * 0.5), HIDE, vein * 0.6 + step(0.4, 0.5, t) * 0.5);
      const lit = step(0.55, 1, fold + n * 0.25) * step(1.26, 1.1, r) * (0.75 + n * 0.5);
      return mix(mix(mix(HIDE_DARK, HIDE, step(0.25, 0.75, fold)), THIN, lit * (1 - vein * 0.9)), HIDE_DARK, vein * lit * 0.8);
    },
  }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + noise3(i * 3.3, 1, 4) * 0.25;
    b.addSculpt('base', sac(polar(a, 1.2 + (i % 3) * 0.03, 0.1), 0.085 - (i % 3) * 0.018, EMBER, i, 0.9, 8));
  }
  // Skirt of roots gripping the ground
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + 0.1;
    const reach = 1.36 + 0.09 * noise3(i * 2.3, 4, 1);
    b.addSculpt('base', tusk([polar(a, 1.08, 0.12), polar(a + 0.05, 1.22, 0.075), polar(a + 0.14, reach, 0.004)], [0.085, 0.058, 0.006], { segments: 6, steps: 5, paint: (u) => mix(HIDE, HIDE_DARK, u) }));
  }
  for (let i = 0; i < LOBES; i++) {
    const a = lobeAt(i);
    b.addSculpt(LOBE_NAMES[i], lobe(a));
    // A banded rib runs from the ground over the lip and ends in a thorn
    const between = a + Math.PI / LOBES;
    const lean = (r: number, y: number, twist: number): Vec3 => polar(between + twist, r, y);
    b.addSculpt('ribs', sheathed([lean(1.33, -0.04, -0.06), lean(1.3, 0.28, -0.03), lean(1.16, 0.55, 0), lean(1.02, 0.78, 0.05)], [0.125, 0.115, 0.085, 0.004], {
      bands: 5, segments: 9, up: polar(between, 1, 0), flat: 0.95, lip: 0.16, flute: (angle) => 1 + 0.12 * Math.exp(-((angle / 0.3) ** 2)),
      paint: (band, f, angle, x, y, z) => {
        const n = noise3(x * 8, y * 8, z * 8);
        if (band > 2) return mix(Z.ivoryDark, Z.ivory, step(0, 0.8, (band - 3 + f) / 2 + n * 0.3));
        const team = step(1.8, 1.2, Math.abs(angle)) * step(0.95, 0.5, Math.abs(f - 0.5) * 2 + n * 0.3);
        return mix(mix(Z.scute, S.chitinTeam, team), Z.scuteRim, step(0.8, 1, f) * 0.7);
      },
    }));
  }
  return b.build({ height: 1.1, radius: 1.4 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const thump = heart(t * 0.6);
    const open = eggOpen(s.build);
    const withered = eggWithered(s.build);
    const flat = clamp01(s.death);
    // Swells up out of the Drone, throbs, and at last lies as an empty skin round the foot of what grew in it
    const swell = 0.45 + 0.55 * clamp01(s.build / 0.05) ** 0.5;
    p.base.sx = p.base.sz = swell * (1 - 0.08 * withered);
    p.base.sy = swell;
    p.cup.sy = (1 + thump * 0.05 + Math.sin(t * 1.3) * 0.02) * (1 - 0.75 * withered) * (1 - flat * 0.85);
    p.cup.sx = p.cup.sz = 1 + thump * 0.014;
    p.ribs.sx = p.ribs.sz = 1 - thump * 0.014 + flat * 0.12 + withered * 0.03;
    p.ribs.sy = (1 + thump * 0.025) * (1 - 0.72 * withered) * (1 - flat * 0.75);
    // The body draws the caul out of the shell as it rises; at the end it bursts and drops to the ground
    const drawn = caulDrawn(s.build);
    const torn = caulTorn(s.build);
    const show = drawn > 0 && torn < 1 ? 1 : 0.001;
    p.caul.sx = p.caul.sz = show * (0.86 + 0.14 * drawn + thump * 0.012 + torn * 0.16);
    p.caul.sy = show * Math.max(0.05, s.alt * (1 + thump * 0.02) * (1 - 0.92 * torn) * (1 - flat * 0.8));
    p.caul.ry = torn * 0.3;
    for (let i = 0; i < LOBES; i++) {
      const part = p[LOBE_NAMES[i]];
      const a = lobeAt(i);
      // One after the other, pushed from inside; they never hang quite still
      const parted = clamp01(open * 1.5 - ((i * 3) % LOBES) * 0.07);
      const bend = parted * (1.95 + 0.12 * Math.sin(t * 1.1 + i * 1.7) + thump * 0.1) + withered * 0.5 + thump * 0.035 * (1 - open);
      turnAbout(part, Math.cos(a), 0, -Math.sin(a), bend);
      scale(part, (1 - 0.45 * parted) * (1 - 0.3 * withered));
      // They roll outward over the lip
      part.x = Math.sin(a) * 0.05 * parted;
      part.z = Math.cos(a) * 0.05 * parted;
    }
  });
}

/** Low blister that breathes on open creep. */
export function creepPod(): Model {
  const b = new ModelBuilder();
  b.part('base').part('blister', [0, 0, 0], 'base');
  const glow = glowPair(0x4a1656, 0xb45cc8, 0.5);
  b.addSculpt('base', drum([[0, 0.05], [0.07, 0.055], [0.11, 0.03], [0.155, 0.004], [0.16, -0.015]], {
    around: 18, rows: 5, warp: (a) => 1 + Math.cos(a * 5) * 0.08, relief: (a) => Math.cos(a * 5) * 0.012,
    paint: (a, _t, r) => mix(tint(Z.hide, 0x5c2a44), tint(Z.hideDark, 0x2a1020), step(0.08, 0.15, r) - Math.cos(a * 5) * 0.3),
  }));
  b.addSculpt('blister', sac([0.012, 0.075, 0], 0.075, glow, 3, 1.05, 11));
  b.addSculpt('blister', sac([-0.075, 0.04, 0.05], 0.036, glow, 5, 1, 7));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.5;
    b.addSculpt('base', tusk([polar(a, 0.1, 0.01), polar(a + 0.1, 0.13, 0.09), polar(a + 0.25, 0.085, 0.16)], [0.02, 0.014, 0.001], { segments: 5, steps: 4, paint: spikePaint(Z.ivoryDark, Z.ivory, 0.2) }));
  }
  return b.build({ height: 0.18, radius: 0.18 }, (p, s) => {
    const t = s.time * 1.2 + s.seed * 30;
    p.blister.sy = 1 + Math.sin(t) * 0.09;
    p.blister.sx = p.blister.sz = 1 - Math.sin(t) * 0.03;
  });
}

const SWAY = ['sway0', 'sway1', 'sway2'] as const;

/** Curling feelers that stand out of the creep and stir. */
export function creepTendril(): Model {
  const b = new FlyerBuilder();
  b.part('base', [0, 0, 0]);
  [[0.02, 0.03, 0.38, 0.4], [-0.09, -0.04, 0.25, 2.6], [0.08, -0.08, 0.2, 4.6]].forEach(([x, z, h, a], i) => {
    const lean = (r: number, y: number, twist: number): Vec3 => [x + Math.sin(a + twist) * r, y, z + Math.cos(a + twist) * r];
    b.tentacle({
      names: [SWAY[i]], parent: 'base', joints: [0], points: [[x, -0.02, z], lean(0.03, h * 0.45, 0), lean(0.1, h * 0.9, 0.3), lean(0.17, h, 0.6), lean(0.2, h * 0.84, 0.9)],
      tube: {
        steps: 13, around: 6,
        radius: (t) => 0.034 * (h / 0.38) ** 0.5 * (1 - t) ** 0.7 + 0.005 + 0.016 * Math.exp(-(((t - 0.86) / 0.07) ** 2)) - 0.004 * t,
        paint: (t) => (t > 0.9 ? tint(S.biolume, 0xa850c0, { glow: 0.6 }) : mixSurface(tint(S.fleshDark, 0x4a2036), tint(S.flesh, 0x8a4058), t * 1.3)),
      },
    });
  });
  b.add('base', sphere(0.075, 7), tint(S.fleshDark, 0x4e2238), { scale: [1.5, 0.45, 1.4] });
  return b.build({ height: 0.38, radius: 0.18 }, (p, s) => {
    const t = s.time + s.seed * 30;
    for (let i = 0; i < 3; i++) {
      p[SWAY[i]].rx = Math.sin(t * 0.9 + i * 2) * 0.13;
      p[SWAY[i]].rz = Math.cos(t * 0.7 + i * 1.4) * 0.12;
    }
  });
}
