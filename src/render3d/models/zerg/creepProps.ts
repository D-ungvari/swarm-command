import { clamp01, Detail, ModelBuilder, noise3, S, sphere, TAU, tint, type Model, type Surface, type Vec3 } from '../../kit';
import { cord, drum, mix, polar, sac, sheathed, spikePaint, step, tusk, Z, glowPair } from '../structures/zerg/shared';
import { FlyerBuilder, mixSurface } from './flyerKit';
import { heart } from './hatchlings';

const HIDE = tint(Z.hide, 0x6a3040);
const HIDE_DARK = tint(Z.hideDark, 0x250c16);
/** Skin stretched so thin that the heat inside shows through. */
const THIN: Surface = { color: 0xd8683a, metal: 0, rough: 0.26, glow: 0.42, detail: Detail.Flesh };
const EMBER = glowPair(0x7a2010, 0xffa040, 1);

/** Birth sac that a structure grows in: swollen lobes wound toward a puckered crown, clasped by banded ribs. 3 x 3 tiles. */
export function buildCocoon(): Model {
  const b = new ModelBuilder();
  b.part('base').part('mound', [0, 0, 0], 'base').part('ribs', [0, 0, 0], 'base').part('maw', [0, 0.74, 0], 'mound').part('blisters', [0, 0.1, 0], 'base');
  const LOBES = 7;
  let vein = 0;
  let lobe = 0;
  b.addSculpt('mound', drum([[0.02, 0.7], [0.1, 0.78], [0.19, 0.83], [0.32, 0.79], [0.62, 0.7], [0.9, 0.5], [1.06, 0.27], [1.17, 0.1], [1.28, 0.02], [1.3, -0.06]], {
    around: 84, rows: 25, hollows: 1.8,
    warp: (a, y) => 1 + step(0.14, 0, y) * (Math.cos(a * 11) * 0.035 + noise3(Math.cos(a) * 4, Math.sin(a) * 4, 3) * 0.07 - 0.03),
    relief: (a, _t, r) => {
      const wound = a + r * 0.7;
      lobe = Math.sqrt(Math.abs(Math.sin((wound * LOBES) / 2)));
      vein = Math.max(cord(Math.cos(wound) * 3.6, Math.sin(wound) * 3.6, r * 1.4, 4.5), 0.7 * cord(Math.cos(wound) * 7 + 3, Math.sin(wound) * 7, r * 3, 4.5));
      return step(0.12, 0.45, r) * step(1.3, 1.1, r) * ((lobe - 0.7) * 0.2 + vein * 0.03) + noise3(Math.cos(a) * r * 4, 1, Math.sin(a) * r * 4) * 0.025;
    },
    paint: (a, _t, r) => {
      const n = noise3(Math.cos(a) * r * 3 + 5, 2, Math.sin(a) * r * 3);
      const lit = step(0.55, 1, lobe + n * 0.25) * step(0.2, 0.5, r) * step(1.12, 0.85, r) * (0.75 + n * 0.5);
      const skin = mix(HIDE_DARK, HIDE, step(0.25, 0.75, lobe));
      return mix(mix(mix(skin, THIN, lit * (1 - vein * 0.9)), HIDE_DARK, vein * lit * 0.8), S.fleshDark, step(1.12, 1.28, r));
    },
  }));
  // Lips of the crown fold over an ember
  for (let i = 0; i < 7; i++) {
    b.addSculpt('maw', tusk([[0, 0.76, 0.24], [0, 0.88, 0.17], [0, 0.85, 0.07], [0, 0.74, 0.05]], [0.075, 0.07, 0.05, 0.02], { segments: 6, steps: 6, paint: (u) => mix(HIDE, Z.gut, step(0.3, 1, u)) }), { rot: [0.0, (i / 7) * TAU, 0] });
  }
  b.addSculpt('maw', sac([0, 0.79, 0], 0.085, EMBER, 2, 0.8, 9));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + noise3(i * 3.3, 1, 4) * 0.25;
    b.addSculpt('blisters', sac(polar(a, 1.14 + (i % 3) * 0.03, 0.1), 0.085 - (i % 3) * 0.018, EMBER, i, 0.9, 9));
  }
  // Skirt of roots gripping the ground
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + 0.1;
    const reach = 1.36 + 0.09 * noise3(i * 2.3, 4, 1);
    b.addSculpt('base', tusk([polar(a, 1.08, 0.12), polar(a + 0.05, 1.22, 0.075), polar(a + 0.14, reach, 0.004)], [0.085, 0.058, 0.006], { segments: 6, steps: 5, paint: (u) => mix(HIDE, HIDE_DARK, u) }));
  }
  const RIBS = 7;
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * TAU + 0.22;
    const tall = 0.98 + 0.12 * noise3(i * 5.1, 2, 7);
    const lean = (r: number, y: number, twist: number): Vec3 => polar(a + twist, r, y);
    const path = [lean(1.3, -0.04, -0.06), lean(1.24, 0.34, -0.02), lean(0.98, 0.72, 0.05), lean(0.6, tall, 0.15), lean(0.3, tall + 0.04, 0.3)];
    b.addSculpt('ribs', sheathed(path, [0.125, 0.115, 0.1, 0.08, 0.055, 0.003], {
      bands: 8, segments: 9, up: polar(a, 1, 0), flat: 0.95, lip: 0.16, flute: (angle) => 1 + 0.12 * Math.exp(-((angle / 0.3) ** 2)),
      paint: (band, f, angle, x, y, z) => {
        const n = noise3(x * 8, y * 8, z * 8);
        if (band > 5) return mix(Z.ivoryDark, Z.ivory, step(0, 0.8, (band - 6 + f) / 2 + n * 0.3));
        const team = step(1.8, 1.2, Math.abs(angle)) * step(0.95, 0.5, Math.abs(f - 0.5) * 2 + n * 0.3);
        return mix(mix(Z.scute, S.chitinTeam, team), Z.scuteRim, step(0.8, 1, f) * 0.7);
      },
    }));
    for (const [r, y, l] of [[1.33, 0.3, 0.2], [1.06, 0.7, 0.2]] as const) {
      b.addSculpt('ribs', tusk([lean(r - 0.04, y, 0), lean(r + 0.06, y + l * 0.5, 0), lean(r + 0.05, y + l * 1.1, -0.02)], [0.045, 0.032, 0.003], { segments: 5, steps: 4, paint: spikePaint(Z.ivoryDark, Z.ivory, 0.15) }));
    }
  }
  return b.build({ height: 1.1, radius: 1.4 }, (p, s) => {
    const t = s.time + s.seed * 10;
    const thump = heart(t * 0.6);
    p.mound.sy = 1 + thump * 0.05 + Math.sin(t * 1.3) * 0.02;
    p.mound.sx = p.mound.sz = 1 + thump * 0.014;
    // Something turns over inside
    p.mound.rx = Math.sin(t * 2.3) * 0.012;
    p.mound.rz = Math.cos(t * 1.9) * 0.012;
    p.ribs.sx = p.ribs.sz = 1 - thump * 0.014;
    p.ribs.sy = 1 + thump * 0.025;
    p.blisters.sy = 1 + heart(t * 0.6 - 0.35) * 0.18;
    p.maw.sx = p.maw.sz = 1 + thump * 0.22;
    p.maw.sy = 1 - thump * 0.1;
    if (s.death > 0) {
      const flat = clamp01(s.death);
      p.mound.sy = 1 - flat * 0.85;
      p.ribs.sy = 1 - flat * 0.75;
      p.ribs.sx = p.ribs.sz = 1 + flat * 0.12;
      p.blisters.sy = 1 - flat * 0.9;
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
