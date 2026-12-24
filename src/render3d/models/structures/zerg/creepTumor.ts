import { ModelBuilder, noise3, S, smooth, TAU, tint, type Model, type Vec3 } from '../../../kit';
import { addRoots, beat, breath, collapse, cord, drum, growBody, grown, gulp, mix, polar, sac, scale, sheathed, spikePaint, step, sway, turnAbout, tusk, Z, type Glow } from './shared';

/** Glowing eggs: [x, height, z, radius]. */
const EGGS = [[0.11, 0.2, 0.09, 0.145], [-0.14, 0.18, 0.04, 0.125], [0.0, 0.2, -0.15, 0.13]] as const;
/** Small blisters on the skirt: [bearing, distance, radius]. */
const BLISTERS = [[0.35, 0.33, 0.045], [1.35, 0.36, 0.05], [2.25, 0.35, 0.038], [3.3, 0.38, 0.05], [4.15, 0.33, 0.042], [5.05, 0.37, 0.036], [5.75, 0.35, 0.05]] as const;
const EGG_PARTS = ['egg0', 'egg1', 'egg2'] as const;
const HOOKS = 6;
const HOOK_PARTS = Array.from({ length: HOOKS }, (_, i) => `hook${i}`);
const HOOK_AT = Array.from({ length: HOOKS }, (_, i) => (i / HOOKS) * TAU + 0.42 + noise3(i * 3.1, 1, 1) * 0.2);
/** Violet where the hatchery's sacs are amber: what ripens here is creep. */
const EGG: Glow = { deep: tint(Z.filmVein, 0x3c1050), hot: tint(Z.filmLit, 0xa840cc, { glow: 0.42 }) };

const SKIN = tint(Z.hide, 0x54294a);
const SKIN_DARK = tint(Z.hideDark, 0x1d0d1c);
const SKIN_WET = tint(Z.hideWet, 0xa6649c);

/** Low spreading growth that seeps creep: lit eggs under a wet web, held by hooked claws. */
export function creepTumor(): Model {
  const b = new ModelBuilder();
  b.part('root').part('skirt', [0, 0, 0], 'root').part('web', [0, 0.05, 0], 'root').part('blisters', [0, 0.04, 0], 'skirt');
  HOOK_AT.forEach((a, i) => b.part(HOOK_PARTS[i], polar(a, 0.3, 0.05), 'root'));
  EGGS.forEach(([x, y, z], i) => b.part(EGG_PARTS[i], [x, y - 0.06, z], 'web'));

  let rim = 0;
  let ropes = 0;
  b.addSculpt('web', drum([[0, 0.2], [0.12, 0.2], [0.22, 0.16], [0.31, 0.085], [0.4, 0.04], [0.475, 0.005], [0.48, -0.03]], {
    around: 48, rows: 14, hollows: 2,
    warp: (a, y) => 1 + step(0.12, 0, y) * (Math.cos(a * 4 + 0.6) * 0.05 + noise3(Math.cos(a) * 4, Math.sin(a) * 4, 5) * 0.1 - 0.05),
    relief: (a, _t, r) => {
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      rim = 0;
      for (const [ex, , ez, er] of EGGS) {
        const d = Math.hypot(x - ex, z - ez) / er;
        rim = Math.max(rim, Math.exp(-(((d - 1.05) / 0.28) ** 2)));
      }
      for (const [ba, br, size] of BLISTERS) rim = Math.max(rim, 0.7 * Math.exp(-(((Math.hypot(x - Math.sin(ba) * br, z - Math.cos(ba) * br) / size - 1.1) / 0.45) ** 2)));
      ropes = cord(Math.cos(a) * 3.4, Math.sin(a) * 3.4, r * 3, 2.8);
      return rim * 0.05 + ropes * 0.03 * step(0.1, 0.3, r) + noise3(x * 9, 1, z * 9) * 0.016;
    },
    paint: (a, _t, r) => {
      const n = noise3(Math.cos(a) * r * 16, 2, Math.sin(a) * r * 16) * 0.25;
      const skin = mix(SKIN_DARK, SKIN, step(0, 0.7, ropes + n + 0.1));
      return mix(mix(skin, SKIN_WET, Math.max(rim * 0.9 + n, step(0.75, 1.1, ropes) * 0.6)), S.fleshDark, step(0.41, 0.48, r));
    },
  }), {}, { skin: { part: 'skirt', weight: (x, _y, z) => step(0.16, 0.36, Math.hypot(x, z)) } });
  addRoots(b, 'skirt', 10, 0.34, 0.5, 0.032, 3, 0.08);

  EGGS.forEach(([x, y, z, r], i) => {
    b.addSculpt(EGG_PARTS[i], sac([x, y, z], r, EGG, i * 2.3 + 1, 1.05, 13, 0.9));
    // Web strands cross each egg and tie it down
    const out = Math.atan2(x, z);
    for (const turn of [-0.75, 0.75]) {
      const at = (d: number, lift: number): Vec3 => [x + Math.sin(out + turn) * r * d, y + r * lift, z + Math.cos(out + turn) * r * d];
      b.addSculpt(EGG_PARTS[i], tusk([at(1.22, -0.55), at(1.03, 0.32), at(0.55, 0.94), at(-0.2, 1.1)], [0.032, 0.02, 0.014, 0.004], { segments: 5, steps: 7, paint: (u) => mix(SKIN, SKIN_WET, u * 1.4) }));
    }
  });
  BLISTERS.forEach(([a, r, size], i) => b.addSculpt('blisters', sac(polar(a, r, 0.055), size, EGG, i + 9, 0.9, 7, 0.5)));

  // Claws lean in over the eggs
  for (let i = 0; i < HOOKS; i++) {
    const a = HOOK_AT[i];
    const hook = HOOK_PARTS[i];
    const l = 0.3 + (i % 2) * 0.09;
    const placed = { rot: [0, a, 0] as Vec3 };
    b.addSculpt(hook, sheathed([[0, 0.06, 0.29], [0, 0.06 + l * 0.5, 0.345], [0, 0.06 + l * 0.9, 0.29], [0, 0.06 + l, 0.18]], [0.048, 0.044, 0.032, 0.002], {
      bands: 3, segments: 7, up: [0, 0, 1], flat: 1.25, lip: 0.12,
      paint: (band, f, _angle, x, y, z) => mix(Z.ivoryDark, Z.ivory, step(-0.2, 0.8, (band + f) / 3 + noise3(x * 30, y * 8, z * 30) * 0.3)),
    }), placed);
    b.addSculpt(hook, tusk([[0, 0.02, 0.33], [0, 0.1, 0.32], [0, 0.15, 0.325]], [0.075, 0.068, 0.045], {
      segments: 7, steps: 4, rings: 2, ringDepth: 0.2, paint: (u) => mix(S.chitinTeam, SKIN_WET, step(0.7, 1, u)),
    }), placed);
    if (i % 2) b.addSculpt(hook, tusk([[0.09, 0.05, 0.36], [0.1, 0.13, 0.4], [0.1, 0.18, 0.38]], [0.024, 0.017, 0.002], { segments: 5, steps: 3, paint: spikePaint(Z.ivoryDark, Z.ivory, 0.1) }), placed);
  }

  return b.build({ height: 0.45, radius: 0.5 }, (p, s) => {
    growBody(p.root, s);
    // `busy` while it pushes out a new tumor, `alt` once it has dug itself in
    const alive = 1 - smooth(s.death * 2);
    const deep = smooth(s.alt);
    const force = (1 + s.busy * 0.9) * alive * (1 - deep * 0.5);
    const air = breath(s) * alive;
    // Claws clench, the eggs are wrung out, then the skirt surges outward
    const clench = gulp(s, 0, 0.4) * force;
    const surge = gulp(s, 0.24, 0.5) * force;
    p.web.sy = (1 + air * 0.025 - clench * 0.09 + surge * 0.04) * (1 - deep * 0.42);
    p.web.sx = p.web.sz = 1 - clench * 0.05 + surge * 0.03;
    p.skirt.sx = p.skirt.sz = 1 + surge * 0.07 - clench * 0.02 + deep * 0.05;
    p.skirt.sy = (1 + surge * 0.35) * (1 - deep * 0.4);
    for (let i = 0; i < EGGS.length; i++) {
      // They swallow one after another
      const egg = p[EGG_PARTS[i]];
      scale(egg, (1 + gulp(s, 0.2 + i * 0.16, 0.34) * 0.13 * force + beat(s) * 0.03 * alive + s.busy * 0.06 - clench * 0.05) * (1 - deep * 0.3) * grown(s.build, 0.1 + i * 0.1, 0.7 + i * 0.1));
      egg.sy *= 1 - s.death * 0.7;
      egg.y = -deep * 0.05;
    }
    p.blisters.sy = (1 + surge * 0.5) * (1 - deep * 0.5) * (1 - s.death * 0.6);
    for (let i = 0; i < HOOKS; i++) {
      const hook = p[HOOK_PARTS[i]];
      const a = HOOK_AT[i];
      const g = grown(s.build, 0.35 + (i % 3) * 0.07, 0.86 + (i % 3) * 0.07);
      scale(hook, g * (1 - deep * 0.25));
      const lean = clench * 0.24 + sway(s, 0.8, 2, i * 1.9) * 0.05 * alive - surge * 0.06 + deep * 0.62 - (1 - g) * 0.5 - s.death * 0.7;
      turnAbout(hook, Math.cos(a), 0, -Math.sin(a), -lean);
    }
    collapse(p.root, s);
  });
}
