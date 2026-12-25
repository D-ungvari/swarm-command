import { type Model, ModelBuilder, S, type Sculpt, smooth, TAU, tint, type Surface, type Vec3, Detail, noise3 } from '../../kit';
import { mix, tusk } from '../structures/zerg/shared';
import { blister } from '../zerg/broodYoung';
import { patch } from '../zerg/flyerParts';

/** What the swarm throws or lays and what comes out of it: the seed of a Creep Tumor, and the pod in which a Locust lands. */

// The colours of the seed in the mouth of a tumor that is ready
const SEED_DEEP: Surface = { color: 0x8a3222, metal: 0, rough: 0.3, glow: 0.05, detail: Detail.Flesh };
const SEED: Surface = { color: 0xe8a868, metal: 0, rough: 0.24, glow: 0.25, detail: Detail.Flesh };
const SEED_LIT: Surface = { color: 0xffdca0, metal: 0, rough: 0.2, glow: 0.5, detail: Detail.Flesh };
const FEELER = tint(S.chitinTeam, 0xa85a50, { team: 0.8, rough: 0.34 });
const FEELER_TIP = tint(S.flesh, 0x4a1e22, { rough: 0.3 });

const FEELERS = Array.from({ length: 5 }, (_, i) => `feeler${i}`);

/** A creep seed in flight, head towards +Z: a pale, lit grub that trails five feelers. `alt` 1 = they are thrown wide to take hold of the ground. */
export function creepSeed(): Model {
  const b = new ModelBuilder();
  b.part('body');
  // The crown of a blister, where the light comes through, points out of the flesh: here ahead
  b.addSculpt('body', blister([0.13, 0.19, 0.13], 4, 14, SEED_DEEP, SEED, SEED_LIT), { rot: [Math.PI / 2, 0, 0] });
  const feeler = tusk([[0, 0, 0], [0, 0.075, -0.1], [0, 0.07, -0.24], [0, 0.1, -0.38]], [0.045, 0.038, 0.024, 0.002], { segments: 6, steps: 7, paint: (u) => mix(FEELER, FEELER_TIP, u * 1.5) });
  FEELERS.forEach((name, i) => {
    const a = (i / FEELERS.length) * TAU;
    b.part(name, [-Math.sin(a) * 0.075, Math.cos(a) * 0.075, -0.07], 'body');
    b.addSculpt(name, feeler, { at: [-Math.sin(a) * 0.075, Math.cos(a) * 0.075, -0.07], rot: [0, 0, a] });
  });
  return b.build({ height: 0.3, radius: 0.25 }, (p, s) => {
    const t = s.time + s.seed * 9;
    const grip = smooth(s.alt);
    const throb = Math.sin(t * 23) * 0.06;
    p.body.sx = p.body.sy = 1 + throb; p.body.sz = 1 - throb;
    FEELERS.forEach((name, i) => {
      const a = (i / FEELERS.length) * TAU;
      const wave = Math.sin(t * 17 - i * 1.3) * 0.16 * (1 - grip) + grip * 1.7;
      p[name].rx = Math.cos(a) * wave;
      p[name].ry = Math.sin(a) * wave;
    });
  });
}

const HUSK = tint(S.chitinTeam, 0xb06a6a, { team: 0.75, rough: 0.34 });
const HUSK_DARK = tint(S.flesh, 0x3c1a22, { rough: 0.3 });
const HUSK_RIM: Surface = { color: 0xe8c878, metal: 0, rough: 0.3, glow: 0.3, detail: Detail.Flesh };
const LINING: Surface = { color: 0xb8862c, metal: 0, rough: 0.22, glow: 0.35, detail: Detail.Flesh };

/** Half of an egg on its side, split along the top: `side` 1 = that at +X. */
function half(side: number): Sculpt {
  return patch({
    grid: [18, 12], thickness: 0.022, out: [side, 0.2, 0], rim: HUSK_RIM, inside: LINING,
    point: (u, v): Vec3 => {
      const along = Math.cos(u * Math.PI);
      const round = Math.sin(u * Math.PI) ** 0.75;
      const a = v * Math.PI * 0.97;
      // The seam on the crown is ragged, so that the halves are seen to be torn apart
      const tear = v > 0.9 ? Math.sin(u * 41) * 0.012 : 0;
      const ring = 1 + 0.045 * Math.abs(Math.sin(u * 15));
      return [side * (Math.sin(a) * 0.21 * round * ring + 0.004), 0.17 - Math.cos(a) * 0.185 * round * ring + tear, along * 0.31];
    },
    paint: (u, v) => {
      const vein = Math.max(0, 1 - Math.abs(noise3(u * 7 + side, v * 4, 3)) * 5);
      return mix(mix(HUSK_DARK, HUSK, Math.abs(Math.sin(u * 15)) * 1.3 - 0.1 - vein * 0.5), HUSK_RIM, (v - 0.86) * 5);
    },
  });
}

/** The pod of a Locust. `alt` 0 = shut, 1 = its halves lie open; `work` 0..1 = the empty husk dries up and sinks into the ground. */
export function locustPod(): Model {
  const b = new ModelBuilder();
  b.part('root').part('left', [0.03, 0.02, 0], 'root').part('right', [-0.03, 0.02, 0], 'root');
  b.addSculpt('left', half(1)).addSculpt('right', half(-1));
  return b.build({ height: 0.37, radius: 0.32 }, (p, s) => {
    const open = s.alt;
    const dry = smooth(s.work);
    // It kicks from inside until it bursts
    const kick = Math.max(0, Math.sin(s.time * 19 + s.seed * 40)) ** 3 * (open > 0 ? 0 : 1);
    p.root.rz = Math.sin(s.time * 31 + s.seed * 9) * 0.09 * kick;
    p.root.sx = 1 + kick * 0.07; p.root.sy = (1 - kick * 0.05) * (1 - dry * 0.8); p.root.y = -dry * 0.1;
    p.root.sz = 1 - dry * 0.25;
    // Lying open they rest on their round backs
    p.left.rz = -open * 1.12; p.right.rz = open * 1.0;
    p.left.y = p.right.y = open * 0.11;
    p.left.x = open * 0.05; p.right.x = -open * 0.05;
  });
}
