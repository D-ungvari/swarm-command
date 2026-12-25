import { Detail, type Model, ModelBuilder, S, smooth, type Surface, tint, type Vec3 } from '../../kit';
import { mix } from '../structures/zerg/shared';
import { patch } from '../zerg/flyerParts';

const PIT: Surface = { color: 0xd8260e, metal: 0, rough: 0.14, glow: 0.5, detail: Detail.Flesh };
const PIT_DEEP: Surface = { color: 0x2c0406, metal: 0, rough: 0.12, glow: 0.06, detail: Detail.Flesh };
const LIP: Surface = { color: 0xa4504a, metal: 0, rough: 0.24, glow: 0, detail: Detail.Flesh };
const SKIN = tint(S.flesh, 0x48141e, { rough: 0.26 });

/** Half as long as it is, and how wide it gapes when it is open. */
const LONG = 0.31;
const WIDE = 0.12;

/** A wound in a living wall, facing +Z, long from left to right. `alt` 0..1 = how far it gapes; `work` 0..1 = the beat of the blood in it. */
export function gash(): Model {
  const b = new ModelBuilder();
  b.part('wound');
  b.addSculpt('wound', patch({
    grid: [22, 16], thickness: 0.02, out: [0, 0, 1], rim: SKIN, inside: SKIN,
    point: (u, v): Vec3 => {
      const across = v * 2 - 1;
      const out = Math.abs(across);
      const belly = Math.sin(u * Math.PI) ** 0.7;
      // Torn, not cut: the edge runs in and out, and the two lips do not match
      const torn = 1 + Math.sin(u * 23 + (across > 0 ? 1.7 : 0)) * 0.13 + Math.sin(u * 51 + across) * 0.06;
      const lip = Math.exp(-(((out - 0.6) / 0.17) ** 2));
      return [(u - 0.5) * 2 * LONG, across * WIDE * (0.16 + belly * torn), lip * 0.05 * (0.35 + belly * torn * 0.65) - Math.max(0, out - 0.66) * 0.16];
    },
    paint: (u, v) => {
      const out = Math.abs(v * 2 - 1);
      const strand = Math.max(0, Math.sin(u * 37 + v * 5)) ** 4;
      if (out < 0.5) return mix(PIT, PIT_DEEP, (0.42 - out) * 1.6 + strand * 0.5);
      return out < 0.72 ? mix(PIT, LIP, (out - 0.48) * 7) : mix(LIP, SKIN, (out - 0.7) * 6);
    },
  }));
  return b.build({ height: 0.2, radius: LONG }, (p, s) => {
    const open = smooth(s.alt);
    p.wound.sx = 0.5 + open * 0.5;
    p.wound.sy = open * (0.9 + s.work * 0.2);
    p.wound.sz = open * (1 + s.work * 0.25);
  });
}
