import {
  ball, blendAll, carve, Detail, displace, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, strike, tint,
  type Model, type Surface,
} from '../../kit';
import { BONE, HORN, burrow, crawl, leg, mix, mound, shell, spike, tube } from './anatomy';

const FLESH = tint(S.flesh, 0x5f6250);
const BELLY = tint(S.fleshPale, 0xa39a78);
const SHELL = tint(S.chitin, 0x2f3632);
const RIM = tint(HORN, 0x9aa084);
const CLAW = tint(S.claw, 0x20241f);
const SPORE: Surface = { color: 0xe08c2c, metal: 0, rough: 0.14, glow: 0.38, detail: Detail.Flesh };
const SPORE_DEEP: Surface = { color: 0x9a3f1c, metal: 0, rough: 0.2, glow: 0.25, detail: Detail.Flesh };

const LEGS = [
  ['legFL', 'footFL', 1, 0.0], ['legFR', 'footFR', -1, 0.5], ['legBL', 'footBL', 1, 0.7], ['legBR', 'footBR', -1, 0.2],
] as const;
/** Spore sacs as [x, z, radius]; the mirrored one beats with the opposite group. */
const SACS: ReadonlyArray<readonly [number, number, number]> = [[0.14, 0.13, 0.125], [0.155, -0.09, 0.14], [0.13, -0.32, 0.115]];

/** Walking nursery: a broad, plodding carrier with a caged basin of spore sacs on its back. */
export function swarmhost(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.42, 0])
    .part('head', [0, 0.38, 0.42], 'body')
    .part('jaw', [0, 0.3, 0.5], 'head')
    .part('sacsA', [0, 0.52, -0.08], 'body')
    .part('sacsB', [0, 0.52, -0.08], 'body')
    .part('cageL', [0.27, 0.5, -0.08], 'body')
    .part('cageR', [-0.27, 0.5, -0.08], 'body')
    .part('tail', [0, 0.38, -0.5], 'body');
  mound(b, 0.6, 0.13);
  for (const [upper, lower, side] of LEGS) {
    leg(b, upper, lower, 'body', side, upper[3] === 'F'
      ? { hip: [0.27, 0.4, 0.22], knee: [0.52, 0.5, 0.36], foot: [0.6, 0.025, 0.48], radii: [0.135, 0.095, 0.045], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.14 }
      : { hip: [0.26, 0.38, -0.3], knee: [0.52, 0.48, -0.42], foot: [0.6, 0.025, -0.52], radii: [0.135, 0.095, 0.045], flesh: FLESH, shell: SHELL, claw: CLAW, spur: 0.14 });
  }

  const hull = blendAll(0.16, ellipsoid(0, 0.4, -0.06, 0.33, 0.2, 0.48), mirrorX(ball(0.26, 0.42, 0.2, 0.15)), mirrorX(ball(0.25, 0.4, -0.3, 0.15)), limb([0, 0.42, 0.3], [0, 0.38, 0.5], 0.19, 0.14));
  const basin = carve(0.08, hull, ellipsoid(0, 0.66, -0.09, 0.22, 0.16, 0.36));
  b.addSculpt('body', sculpt(displace(basin, (x, y, z) => noise3(x * 8, y * 8, z * 8) * 0.022), {
    min: [-0.48, 0.16, -0.62], max: [0.48, 0.68, 0.7], cell: 0.055,
    paint: (x, y, z) => {
      const nest = 1 - (x * x) / 0.05 - ((z + 0.09) * (z + 0.09)) / 0.15;
      return mix(mix(BELLY, mix(FLESH, SHELL, noise3(x * 7, y * 7, z * 7) * 0.9), (y - 0.26 + noise3(x * 9, y * 9, z * 9) * 0.04) * 8), SPORE_DEEP, y > 0.42 ? nest * 2 : 0);
    },
  }));

  for (const [part, flip] of [['sacsA', 1], ['sacsB', -1]] as const) {
    const sacs = SACS.map(([x, z, r], i) => [x * (i % 2 === 0 ? flip : -flip), 0.545 - i * 0.012, z, r] as const);
    for (const [x, y, z, r] of sacs) {
      const pod = displace(ellipsoid(x, y, z, r * 0.95, r * 1.18, r * 0.95), (px, py, pz) => noise3(px * 13, py * 13, pz * 13) * 0.016);
      b.addSculpt(part, sculpt(pod, {
        min: [x - r * 1.2, y - r * 0.7, z - r * 1.2], max: [x + r * 1.2, y + r * 1.45, z + r * 1.2], cell: r / 4, occlusion: 0,
        paint: (px, py, pz) => {
          const up = (py - y) / r;
          // Puckered mouth at the crown
          const crown = Math.hypot(px - x, pz - z) / r;
          if (up > 0.6 && crown < 0.32) return mix(S.fleshDark, SPORE_DEEP, crown * 2.4);
          return mix(mix(FLESH, SPORE_DEEP, up * 1.4 + 0.9), SPORE, up * 1.1 + noise3(px * 10, py * 10, pz * 10) * 0.9 + 0.12);
        },
      }));
    }
  }
  b.addSculpt('sacsB', sculpt(displace(ellipsoid(0, 0.6, 0.015, 0.09, 0.115, 0.09), (x, y, z) => noise3(x * 15, y * 15, z * 15) * 0.012), {
    min: [-0.12, 0.46, -0.1], max: [0.12, 0.75, 0.13], cell: 0.028, occlusion: 0, paint: (x, y, z) => mix(SPORE_DEEP, SPORE, (y - 0.56) * 9 + noise3(x * 10, y * 10, z * 10) * 0.8),
  }));

  // Ribs close over the basin like fingers
  for (const [side, name] of [[1, 'cageL'], [-1, 'cageR']] as const) {
    for (let i = 0; i < 4; i++) {
      const z = 0.2 - i * 0.175;
      const reach = 0.3 - Math.abs(i - 1.3) * 0.045;
      b.addSculpt(name, tube([[0.27 * side, 0.47, z], [0.39 * side, 0.56 + reach * 0.4, z - 0.01], [0.33 * side, 0.58 + reach * 0.95, z - 0.05], [0.18 * side, 0.6 + reach * 1.22, z - 0.09]],
        [0.055, 0.047, 0.033, 0.001], (t) => mix(SHELL, RIM, t * 1.7 - 0.45), { segments: 7, steps: 8 }));
    }
    for (let i = 0; i < 3; i++) {
      const z = 0.23 - i * 0.2;
      b.addSculpt(name, shell({ width: [0.09, 0.135, 0.09], length: 0.25, height: 0.08, keel: 0.03, point: 0.08, flare: 0.06, serrate: 0.04, thickness: 0.026, grid: [9, 5] }, SHELL, RIM, S.chitinTeam), { at: [0.3 * side, 0.45, z], rot: [0.08, 0.05 * side, -0.95 * side] });
    }
  }
  b.addSculpt('body', shell({ width: [0.17, 0.29, 0.22], length: 0.28, height: 0.17, keel: 0.045, point: 0.05, flare: 0.07, serrate: 0.03, thickness: 0.03, grid: [12, 6] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.45, 0.46], rot: [-0.2, 0, 0] });

  // Stubby tail fan
  b.addSculpt('tail', sculpt(displace(limb([0, 0.38, -0.44], [0, 0.27, -0.72], 0.14, 0.05), (_x, _y, z) => Math.abs(Math.sin(z * 26)) * 0.014), { min: [-0.19, 0.16, -0.82], max: [0.19, 0.56, -0.26], cell: 0.05, paint: (_x, y) => mix(BELLY, FLESH, (y - 0.24) * 9) }));
  b.addSculpt('tail', shell({ width: [0.17, 0.17, 0.08], length: 0.2, height: 0.09, keel: 0.03, point: 0.08, flare: 0.04, serrate: 0.03, thickness: 0.024, grid: [9, 5] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.42, -0.46], rot: [0.35, 0, 0] });
  b.addSculpt('tail', shell({ width: [0.11, 0.11, 0.04], length: 0.17, height: 0.07, keel: 0.03, point: 0.1, flare: 0.05, serrate: 0.03, thickness: 0.022, grid: [8, 4] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.34, -0.6], rot: [0.4, 0, 0] });

  // Head: anvil brow, tiny eyes, drooping feelers
  const skull = blendAll(0.09, ellipsoid(0, 0.36, 0.56, 0.16, 0.11, 0.14), ellipsoid(0, 0.32, 0.67, 0.1, 0.07, 0.09), mirrorX(ball(0.12, 0.35, 0.57, 0.06)));
  b.addSculpt('head', sculpt(skull, { min: [-0.23, 0.2, 0.38], max: [0.23, 0.52, 0.8], cell: 0.038, paint: (_x, y) => mix(BELLY, FLESH, (y - 0.28) * 12) }));
  b.addSculpt('head', shell({ width: [0.09, 0.2, 0.21], length: 0.28, height: 0.12, keel: 0.04, point: 0.04, flare: 0.06, serrate: 0.04, thickness: 0.026, grid: [12, 6] }, SHELL, RIM, S.chitinTeam), { at: [0, 0.37, 0.75], rot: [-0.08, 0, 0] });
  b.addSculpt('head', spike([[0.15, 0.4, 0.62], [0.28, 0.42, 0.66], [0.32, 0.4, 0.82]], 0.045, SHELL, RIM, 7), {}, { mirror: true });
  for (const [x, z, r] of [[0.135, 0.66, 0.019], [0.112, 0.71, 0.015]] as const) b.add('head', sphere(r, 7), S.eye, { at: [x, 0.36, z] }, true);
  b.addSculpt('jaw', sculpt(blendAll(0.05, limb([0, 0.27, 0.5], [0, 0.25, 0.68], 0.08, 0.04), mirrorX(limb([0.08, 0.28, 0.5], [0.04, 0.26, 0.7], 0.035, 0.022))), { min: [-0.15, 0.15, 0.38], max: [0.15, 0.38, 0.77], cell: 0.038, paint: S.fleshDark }));
  b.addSculpt('jaw', spike([[0.07, 0.265, 0.62], [0.12, 0.26, 0.74], [0.05, 0.29, 0.83]], 0.03, SHELL, BONE), {}, { mirror: true });

  return b.build({ height: 0.95, radius: 0.75, muzzles: [{ part: 'sacsB', at: [0, 0.72, 0] }] }, (p, s) => {
    const awake = 1 - smooth(s.alt);
    const phase = s.stride * 0.78 + s.seed;
    const sway = Math.sin(phase * Math.PI * 2);
    const breathe = Math.sin(s.time * 1.3 + s.seed * 6);
    const birth = strike(s.sinceAttack, s.attackPeriod, 0.45, 0.6) * s.combat;
    p.body.y = Math.abs(Math.cos(phase * Math.PI * 2)) * 0.03 * s.move + breathe * 0.008 * awake - birth * 0.04;
    p.body.rz = sway * 0.07 * s.move - s.turn * 0.02;
    p.body.ry = Math.cos(phase * Math.PI * 2) * 0.04 * s.move;
    p.head.rx = Math.cos(phase * Math.PI * 4) * 0.05 * s.move + breathe * 0.03 + birth * 0.15;
    p.head.ry = Math.sin(s.time * 0.6 + s.seed * 9) * 0.2 * (1 - s.move) * awake - p.body.ry;
    p.jaw.rx = 0.08 + Math.max(0, breathe) * 0.12 + birth * 0.3;
    p.tail.ry = -sway * 0.12 * s.move - s.turn * 0.08 + Math.sin(s.time * 0.8) * 0.08;
    p.tail.rx = breathe * 0.04;
    // Alternate sacs fill and empty like lungs; while burrowed they work faster
    const rate = 1.9 + s.alt * 1.2 + s.combat * 2;
    const a = Math.sin(s.time * rate + s.seed * 6);
    p.sacsA.sy = 1 + a * 0.1 + birth * 0.22;
    p.sacsA.sx = p.sacsA.sz = 1 + a * 0.035;
    p.sacsB.sy = 1 - a * 0.1 + birth * 0.22;
    p.sacsB.sx = p.sacsB.sz = 1 - a * 0.035;
    const open = birth * 0.45 + breathe * 0.025 + s.alt * 0.22;
    p.cageL.rz = -open; p.cageR.rz = open;
    for (const [upper, lower, side, offset] of LEGS) {
      crawl(p[upper], p[lower], side, phase + offset, s.move, 0.36, 0.3, 0.65);
      p[upper].rz -= side * 0.45 * s.alt;
    }
    burrow(p, p.body, s.alt, s.time, 0.56);
    if (s.death > 0) {
      const t = smooth(s.death * 1.8);
      p.body.y = -0.2 * t;
      p.body.rz = 0.2 * t; p.body.rx = 0.05 * t;
      p.head.rx = 0.25 * t; p.head.ry = -0.4 * t;
      p.jaw.rx = 0.4 * t;
      p.cageL.rz = -0.6 * t; p.cageR.rz = 0.45 * t;
      const swell = Math.sin(Math.min(1, s.death * 3.5) * Math.PI) * 0.3;
      p.sacsA.sy = 1 + swell - 0.55 * t; p.sacsB.sy = 1 + swell * 0.8 - 0.6 * t;
      for (const [upper, lower, side] of LEGS) { p[upper].rz += side * 0.32 * t; p[upper].ry -= side * 0.25 * t; p[lower].rz += side * 0.55 * t; }
    }
  });
}
