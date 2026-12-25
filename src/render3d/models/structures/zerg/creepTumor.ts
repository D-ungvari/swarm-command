import { Detail, ModelBuilder, noise3, S, smooth, TAU, tint, type Model, type Surface, type Vec3 } from '../../../kit';
import { blister } from '../../zerg/broodYoung';
import { beat, breath, collapse, drum, growBody, grown, gulp, mix, polar, scale, sheathed, step, sway, turnAbout, tusk } from './shared';

/**
 * A star of five curled arms in the owner's colour round a pale mouth. While it grows they stand folded into a bud; once it has dug in
 * they lie on the creep. The mouth stays shut until it can plant another tumor: then it gapes and a pale seed stands in it.
 */

const ARMS = 5;
const BEARING = Array.from({ length: ARMS }, (_, i) => (i / ARMS) * TAU + 0.3);
const ARM_PARTS = BEARING.map((_, i) => `arm${i}`);
const LIP_PARTS = BEARING.map((_, i) => `lip${i}`);

const RED = tint(S.chitinTeam, 0xcc8a7c, { team: 0.94, rough: 0.38 });
const RED_DEEP = tint(S.chitinTeam, 0x4a1e22, { team: 0.7, rough: 0.44 });
const PALE = tint(S.chitin, 0xe2c69a, { rough: 0.42 });
const GUM = tint(S.flesh, 0x8a4c40, { rough: 0.3 });
const GUM_DEEP = tint(S.flesh, 0x3c161a, { rough: 0.34, team: 0.3 });
const SOIL = tint(S.fleshDark, 0x1c1119, { rough: 0.4 });
const SOIL_WET = tint(S.flesh, 0x46283a, { rough: 0.26 });
/** What it is about to plant: pale as a grub, with light in it. */
const SEED_DEEP: Surface = { color: 0x8a3222, metal: 0, rough: 0.3, glow: 0.05, detail: Detail.Flesh };
const SEED: Surface = { color: 0xe8a868, metal: 0, rough: 0.24, glow: 0.25, detail: Detail.Flesh };
const SEED_LIT: Surface = { color: 0xffdca0, metal: 0, rough: 0.2, glow: 0.5, detail: Detail.Flesh };

export function creepTumor(): Model {
  const b = new ModelBuilder();
  b.part('root').part('skirt', [0, 0, 0], 'root').part('seed', [0, 0.05, 0], 'root');
  BEARING.forEach((a, i) => b.part(ARM_PARTS[i], polar(a, 0.13, 0.06), 'root').part(LIP_PARTS[i], polar(a + TAU / ARMS / 2, 0.12, 0.09), 'root'));

  // Dark, wet ground that it has raised round itself: the red arms stand out against it
  b.addSculpt('skirt', drum([[0, 0.03], [0.07, 0.035], [0.115, 0.11], [0.2, 0.1], [0.32, 0.055], [0.43, 0.02], [0.48, -0.03]], {
    around: 45, rows: 9, hollows: 1.8,
    warp: (a, y) => 1 + step(0.09, 0, y) * (Math.cos((a - 0.75) * ARMS) * 0.05 + noise3(Math.cos(a) * 4, Math.sin(a) * 4, 5) * 0.08 - 0.05),
    relief: (a, _t, r) => noise3(Math.sin(a) * r * 11, 1, Math.cos(a) * r * 11) * 0.02,
    paint: (a, _t, r) => mix(mix(SOIL, SOIL_WET, 0.4 + noise3(Math.cos(a) * r * 16, 2, Math.sin(a) * r * 16) * 0.8), GUM_DEEP, step(0.14, 0.08, r)),
  }));

  // Arms curl round the mouth, all the same way: banded, with a pale point that digs into the creep
  const arm = sheathed([[-0.01, 0.075, 0.1], [0.0, 0.125, 0.2], [0.055, 0.105, 0.33], [0.145, 0.045, 0.415], [0.235, -0.015, 0.41]], [0.075, 0.09, 0.075, 0.046, 0.004], {
    bands: 5, segments: 10, up: [0, 1, 0], arc: 2.1, flat: 0.82, lip: 0.13, flute: (angle) => 1 + 0.12 * Math.exp(-((angle / 0.3) ** 2)),
    paint: (band, f, angle, x, y, z) => {
      if (band === 4) return mix(RED, PALE, f * 2.2);
      const red = mix(RED, RED_DEEP, step(0.45, 0.05, f) * 0.9 + noise3(x * 20, y * 20, z * 20) * 0.3 + step(1.2, 1.9, Math.abs(angle)));
      return mix(red, PALE, step(0.9, 1, f) * 0.6 * step(1.5, 0.9, Math.abs(angle)));
    },
  });
  const spur = (z: number, x: number, l: number): ReturnType<typeof tusk> => tusk([[x, 0.12, z], [x + 0.05, 0.155, z + 0.012], [x + 0.07, 0.15 + l * 0.5, z - 0.03]], [0.024, 0.016, 0.001], { segments: 5, steps: 4, paint: (u) => mix(RED_DEEP, PALE, u * 1.6) });
  const spurs = [spur(0.2, 0.05, 0.07), spur(0.3, 0.085, 0.05)];
  // Lips: five fat folds that meet over the hole
  const lip = tusk([[0, 0.08, 0.16], [0, 0.155, 0.135], [0, 0.165, 0.07], [0, 0.125, 0.015]], [0.066, 0.074, 0.062, 0.02], {
    segments: 9, steps: 8, up: [0, 0, 1], paint: (u, x) => mix(mix(GUM_DEEP, GUM, u * 2.6), GUM_DEEP, step(0.72, 1, u) + step(0.035, 0.07, Math.abs(x)) * 0.8),
  });
  BEARING.forEach((a, i) => {
    const placed = { rot: [0, a, 0] as Vec3 };
    for (const shape of [arm, ...spurs]) b.addSculpt(ARM_PARTS[i], shape, placed);
    b.addSculpt(LIP_PARTS[i], lip, { rot: [0, a + TAU / ARMS / 2, 0] });
  });
  b.addSculpt('seed', blister([0.105, 0.15, 0.105], 4, 14, SEED_DEEP, SEED, SEED_LIT), { at: [0, 0.12, 0] });

  return b.build({ height: 0.36, radius: 0.5 }, (p, s) => {
    growBody(p.root, s);
    const alive = 1 - smooth(s.death * 2);
    const deep = smooth(s.alt);
    const ready = smooth(s.busy) * alive * (s.build < 1 ? 0 : 1);
    const air = breath(s) * alive;
    // Creep wells up: the arms tighten one after the other round the ring, then the ground swells outward
    const surge = gulp(s, 0.24, 0.5) * alive;
    p.skirt.sx = p.skirt.sz = 1 + surge * 0.04;
    p.skirt.sy = 1 + surge * 0.35 + air * 0.05;
    const bud = s.build < 1 ? 1 - smooth((s.build - 0.55) / 0.45) : 0;
    for (let i = 0; i < ARMS; i++) {
      const a = BEARING[i];
      const pull = gulp(s, i / ARMS * 0.5, 0.34) * alive;
      const arm = p[ARM_PARTS[i]];
      const g = grown(s.build, 0.02 + i * 0.03, 0.6 + i * 0.05);
      scale(arm, g * (1 - pull * 0.05));
      // Folded up in the bud, half raised when it opens, flat on the creep once dug in; a ready one strains up from the ground
      const up = bud * 1.25 + (1 - bud) * (0.55 * (1 - deep) + 0.04 + pull * 0.12 + ready * (0.2 + 0.1 * sway(s, 1.2, 2.6, i * 1.3))) + air * 0.03 - s.death * 0.05;
      turnAbout(arm, Math.cos(a), 0, -Math.sin(a), -up);
      arm.y = -0.02 * deep;
      const lip = p[LIP_PARTS[i]];
      const c = a + TAU / ARMS / 2;
      const twitch = Math.max(0, sway(s, 0.7, 1.9, i * 2.1)) * 0.1 * alive;
      const open = ready * 0.95 + twitch + s.death * 0.6;
      turnAbout(lip, Math.cos(c), 0, -Math.sin(c), open);
      scale(lip, grown(s.build, 0.4, 0.9) * (1 - ready * 0.12));
      lip.y = -0.025 * deep - ready * 0.02;
    }
    const throb = beat(s) * alive;
    p.seed.sx = p.seed.sz = Math.max(0.001, (0.3 + 0.7 * ready) * (1 + throb * 0.12)) * (s.build < 1 ? 0.01 : 1);
    p.seed.sy = Math.max(0.001, (0.25 + 0.75 * ready) * (1 + throb * 0.2 - air * 0.03)) * (1 - s.death * 0.8);
    p.seed.y = -0.05 * (1 - ready) + ready * 0.03;
    collapse(p.root, s);
  });
}
