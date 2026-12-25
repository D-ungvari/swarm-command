import {
  blendAll, carve, ellipsoid, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, TAU, tint, type AnimState, type Model, type Poses, type Surface, type Vec3,
} from '../../../kit';
import { blend, brew, brood, bubble, during, frac, froth, tailRing, thrust } from './denLife';
import { above, beside, blister, carapace, collar, cord, D, folds, hornOf, push, scythe, turned, wart, type Spot } from './denParts';
import { addRoots, beat, breath, glowPair, growBody, grown, mix, polar, relief, scale, step, tusk } from './shared';

// The shell of the hydralisk that is grown here
const SHELL = tint(S.chitin, 0x3d271d, { rough: 0.46 });
const RIM = tint(S.chitin, 0x8a6e4a, { rough: 0.48 });
const PLATE = { base: SHELL, rim: RIM, colour: tint(S.chitinTeam, 0xc48678, { team: 0.93, rough: 0.38 }) } as const;
/** Foot of a launch spine, wet with venom: seen only when it is shot out of its socket. */
const WET: Surface = { ...D.hornRoot, color: 0x2fb894, rough: 0.2, glow: 0.9 };
/** Middle of the pit and level of its pool. */
const POOL: Vec3 = [0, 0.1, 0.92];

/**
 * The hydralisk's own anatomy grown into a building: its swept crest hoods the pit, two scythe limbs guard
 * the way in, bone ribs claw up around the back and launch spines bristle from sockets in the hide.
 */
export function hydraliskDen(): Model {
  const b = new ModelBuilder();
  const venom = glowPair(0x0a4a44, 0x3fe0b4, 0.8);
  const slime = brew(0x05231f, 0x2fc79c, 0.7);
  b.part('root').part('crest', [0, 0.7, 0.5], 'root').part('jaw', [0, 0.3, 1.0], 'root').part('throat', [0, 0.05, 0.7], 'root').part('sacs', [0, 0.1, 0], 'root')
    .part('back', [0, 0.4, -0.5], 'root').part('lung', [0, 0.25, -0.4], 'root').part('froth', POOL, 'root').part('strings', POOL, 'root').part('drop', [0, 0.58, 1.09], 'crest')
    .part('stand', POOL, 'root').part('tail', [0, 0.36, POOL[2]], 'stand');
  /** Way each group of spines slides out of its sockets. */
  const outward: Vec3[] = [];
  for (const [s, side] of SIDES) {
    b.part(`arm${side}`, [s * 0.82, 0.3, 0.52], 'root').part(`blade${side}`, [s * 1.14, 0.98, 0.84], `arm${side}`);
    for (let i = 0; i < RIBS.length; i++) b.part(`rib${side}${i}`, [s * RIBS[i][0], 0.12, RIBS[i][1]], 'root');
  }

  // ---- Body: grooved hide drawn up into a hump, with the pit carved out of the front ----
  const body = blendAll(0.3, ellipsoid(0, -0.02, -0.04, 1.26, 0.36, 1.24), ellipsoid(0, 0.36, -0.42, 0.84, 0.52, 0.76), limb([0, 0.52, -0.2], [0, 0.72, 0.46], 0.5, 0.34),
    mirrorX(limb([0.62, 0.16, 0.3], [0.6, 0.1, 1.14], 0.3, 0.19)), mirrorX(ellipsoid(0.84, 0.24, 0.48, 0.28, 0.3, 0.32)),
    mirrorX(limb([0.5, 0.05, 1.22], [0, 0.02, 1.3], 0.13, 0.1)));
  const pit = blendAll(0.14, ellipsoid(0, 0.26, 0.86, 0.38, 0.44, 0.52), ellipsoid(0, 0.4, 0.36, 0.26, 0.3, 0.46), ellipsoid(0, 0.1, 0.96, 0.42, 0.2, 0.3));
  const hollow = carve(0.1, body, pit);
  const fold = (x: number, y: number, z: number): number => {
    const a = Math.atan2(x, z + 0.3);
    return folds(a * 5.4 + y * 0.9 + noise3(x * 2.2, y * 2.2, z * 2.2) * 0.5, Math.hypot(x, z) * 4.2 + y * 3);
  };
  const skin = relief(hollow, 0.2, (x, y, z) => (fold(x, y, z) - 0.62) * 0.1 * step(0, 0.05, pit(x, y, z)) + noise3(x * 6, y * 6, z * 6) * 0.022);
  b.addSculpt('root', sculpt(skin, {
    min: [-1.4, -0.05, -1.4], max: [1.4, 1.14, 1.42], cell: 0.0725,
    paint: (x, y, z, _nx, ny): Surface => {
      const n = noise3(x * 5, y * 5, z * 5);
      const inside = pit(x, y, z);
      if (inside < 0.1 && z > -0.2) {
        const rings = Math.abs(Math.sin(z * 17 + y * 3));
        const wall = mix(mix(D.gullet, D.lip, rings * 0.5 + 0.1), venom.deep, step(0.42, 0.02, y) * 0.75);
        return inside < 0.045 ? wall : mix(wall, D.lip, step(0.045, 0.1, inside));
      }
      const f = fold(x, y, z);
      const hide = mix(D.groove, mix(D.hide, D.hideWorn, step(0.3, 1, ny + n * 0.4) * step(0.72, 0.95, f)), step(0.4, 0.78, f + n * 0.08));
      return mix(hide, D.foot, step(0.26, 0.02, y + n * 0.06));
    },
  }), {}, { skin: { part: 'lung', weight: (_x, y, z) => step(0.3, 0.75, y) * step(0.45, 0, z) } });
  addRoots(b, 'root', 13, 1.0, 1.42, 0.085, 15, 0.34, 0.24);

  // Pit: a lit pool under ribbed walls, toothed lips and strands of slime
  b.addSculpt('throat', brood([0, POOL[1], 0.89], 0.5, slime, 3));
  b.addSculpt('froth', froth(POOL, 0.36, slime, 2));
  b.addSculpt('drop', bubble([0, 0.58, 1.09], 0.026, slime));
  // Laid flat above the pool here; the animator stands it on edge and lets it run through
  b.addSculpt('tail', tailRing([0, 0.36, POOL[2]], 0.235, 0.085, tint(S.fleshDark, 0x5e4030, { rough: 0.3 }), SHELL, RIM));
  b.addSculpt('throat', blister({ at: [0, 0.42, 0.06], n: [0, 0.2, 0.98] }, 0.17, venom, 2, 12));
  b.addSculpt('crest', tusk([[-0.4, 0.74, 0.74], [-0.41, 0.66, 0.92], [0, 0.82, 0.97], [0.41, 0.66, 0.92], [0.4, 0.74, 0.74]], [0.01, 0.055, 0.08, 0.055, 0.01], { segments: 7, steps: 14, rings: 9, ringDepth: 0.14, paint: (_u, x, y, z) => mix(D.lip, D.groove, 0.35 + noise3(x * 12, y * 12, z * 12) * 0.6) }));
  for (let i = 0; i < 9; i++) {
    const a = ((i / 8) * 2 - 1) * 1.5;
    const root: Vec3 = [Math.sin(a) * 0.43, 0.6 + Math.cos(a) * 0.17 - Math.abs(a) * 0.1, 0.98 - Math.abs(a) * 0.05];
    const l = 0.24 - Math.abs(a) * 0.04 - (i % 2) * 0.07;
    b.addSculpt('crest', hornOf([[root[0] * 1.05, root[1] + 0.05, root[2] - 0.04], [root[0] * 0.98, root[1] - l * 0.5, root[2] + 0.05], [root[0] * 0.78, root[1] - l, root[2] + 0.01]], [0.042, 0.03, 0.002],
      { segments: 6, steps: 7, rings: 3, flutes: 0, shaft: -0.1, tip: 0.2, tipTone: D.tooth }));
  }
  for (const [s] of SIDES) {
    for (let i = 0; i < 4; i++) {
      const z = 1.26 - i * 0.17;
      const x = 0.36 + Math.sin(i * 0.9) * 0.05;
      b.addSculpt('jaw', hornOf([[s * (x + 0.07), 0.16, z], [s * (x + 0.03), 0.3 + (i % 2) * 0.05, z + 0.02], [s * (x - 0.1), 0.42 + (i % 2) * 0.07, z + 0.03]], [0.05, 0.034, 0.002],
        { segments: 6, steps: 7, rings: 3, flutes: 0, shaft: -0.1, tip: 0.25, tipTone: D.tooth }));
    }
  }
  for (const [x, z, y0, drift] of [[-0.2, 0.9, 0.64, 0.1], [0.07, 0.82, 0.68, -0.05], [0.25, 0.94, 0.58, 0.04]] as const) {
    b.addSculpt('strings', tusk([[x, y0, z], [x + drift * 0.4, 0.38, z + 0.03], [x + drift, 0.1, z + 0.02]], [0.03, 0.009, 0.026], { segments: 5, steps: 8, paint: (u) => mix(D.lip, venom.deep, u) }));
  }

  // ---- Crest: overlapping plates sweep from the brow into a tall blade, spurred along both sides ----
  for (const [front, mid, back, w0, w1, w2, teeth] of CREST) {
    b.addSculpt('crest', carapace([[0, front[1], front[0]], [0, mid[1], mid[0]], [0, back[1], back[0]]], [w0, w1, w2, w2 * 0.6, 0.015],
      { arch: 1.12, steps: 12, across: 12, rings: 3, ringDepth: 0.03, keel: 0.11, thickness: 0.09, teeth, toothDepth: 0.26, ribs: 2, ribDepth: 0.035, field: 0.62, ...PLATE }));
  }
  b.addSculpt('crest', hornOf([[0, 0.72, 1.0], [0, 0.86, 1.14], [0, 1.02, 1.16]], [0.09, 0.06, 0.003], { segments: 8, steps: 9, rings: 3, flutes: 0, tip: 0.4 }));
  for (const [s] of SIDES) {
    // Cheek lobes hang beside the brow
    b.addSculpt('crest', carapace([[s * 0.2, 0.74, 0.98], [s * 0.46, 0.8, 0.72], [s * 0.64, 0.74, 0.4], [s * 0.8, 0.72, 0.1]], [0.06, 0.19, 0.21, 0.15, 0.01],
      { arch: 1.1, up: [s * 0.6, 0.8, 0.1], steps: 16, across: 10, rings: 4, keel: 0.06, thickness: 0.07, teeth: 4, toothDepth: 0.22, ribs: 1, team: 0.25, field: 0.6, ...PLATE }));
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      const root: Vec3 = [s * (0.26 + Math.sin(u * 2.7) * 0.18), 0.92 + Math.sin(u * 1.5) * 0.4, 0.66 - u * 1.0];
      const l = 0.3 + u * 0.24;
      b.addSculpt('crest', hornOf([root, [root[0] + s * l * 0.6, root[1] + l * 0.22, root[2] - l * 0.2], [root[0] + s * l * 0.85, root[1] + l * 0.7, root[2] - l * 0.8]], [0.065, 0.048, 0.003],
        { segments: 6, steps: 10, rings: 5, flutes: 0, tip: 0.4 }));
    }
  }
  // Muscle that slings the crest from the hump
  for (const [s] of SIDES) {
    for (let i = 0; i < 3; i++) {
      b.addSculpt('back', tusk([[s * (0.16 + i * 0.13), 1.1 - i * 0.06, 0.1 - i * 0.05], [s * (0.24 + i * 0.16), 0.92 - i * 0.07, -0.5], [s * (0.2 + i * 0.2), 0.62 - i * 0.12, -0.92]], [0.075, 0.095, 0.05],
        { segments: 7, steps: 9, rings: 6, ringDepth: 0.1, paint: (u) => mix(D.lip, D.hide, Math.abs(u - 0.5) * 2) }));
    }
  }
  // Tail plates run down the back into the creep
  for (let i = 3; i >= 0; i--) {
    const z = -0.52 - i * 0.24;
    const y = 0.98 - i * 0.2 - i * i * 0.022;
    const w = 0.36 - i * 0.045;
    b.addSculpt('back', carapace([[0, y - 0.02, z + 0.2], [0, y + 0.07, z], [0, y - 0.04, z - 0.18], [0, y - 0.1, z - 0.28]], [w * 0.7, w, w * 0.7, 0.02],
      { arch: 1.15, steps: 9, across: 10, rings: 3, keel: 0.08, teeth: 2, team: 1, field: 0.62, ...PLATE }));
    b.addSculpt('back', hornOf([[0, y + 0.02, z - 0.02], [0, y + 0.2, z - 0.1], [0, y + 0.3 - i * 0.02, z - 0.27]], [0.06, 0.042, 0.003], { segments: 7, steps: 9, rings: 4, flutes: 0, tip: 0.4 }));
  }

  // ---- Bone ribs claw up out of the flanks ----
  for (const [s, side] of SIDES) {
    RIBS.forEach(([x, z, out, h, lean, t], i) => {
      const part = `rib${side}${i}`;
      const k = s > 0 ? 1 : 1.05 - i * 0.09;
      const spine: Vec3[] = [[s * (x - 0.16), 0.02, z + 0.04], [s * (x + out * 0.75), h * 0.3 * k, z], [s * (x + out), h * 0.62 * k, z - lean * 0.35], [s * (x + out * 0.35), h * 0.9 * k, z - lean * 0.75], [s * (x - 0.26), h * 1.02 * k, z - lean]];
      b.addSculpt(part, hornOf(spine, [t * 1.3, t * 1.15, t * 0.9, t * 0.55, 0.004], { segments: 10, steps: 18, rings: 9, depth: 0.09, up: [0, 0, 1], flat: 1.2, tip: 0.5 }));
      // A boot of flesh where the bone breaks through its scute
      const root: Spot = { at: [s * (x + out * 0.84), h * 0.41 * k, z], n: [s * 0.26, 0.96, -0.08] };
      b.addSculpt(part, collar(root, t * 1.24, t * 1.3, i + s, 12));
      b.addSculpt(part, carapace([[s * (x - 0.22), 0.36 * h, z + 0.02], [s * (x + 0.02), 0.44 * h, z + 0.02], [s * (x + out + 0.06), 0.28 * h, z + 0.02], [s * Math.min(1.42, x + out + 0.2), 0.05, z + 0.03]], [0.1, 0.18, 0.17, 0.02],
        { arch: 1.05, steps: 12, across: 7, rings: 4, keel: 0.06, teeth: 3, team: i === 1 ? 0.3 : 1, field: 0.62, ...PLATE }));
    });

    // ---- Scythe limbs either side of the pit ----
    const arm: Vec3[] = [[s * 0.66, 0.18, 0.46], [s * 0.96, 0.52, 0.56], [s * 1.14, 0.84, 0.74], [s * 1.16, 1.0, 0.9]];
    b.addSculpt(`arm${side}`, tusk(arm, [0.2, 0.17, 0.12, 0.09], { segments: 10, steps: 14, rings: 5, ringDepth: 0.07, paint: (u, x, y, z) => mix(mix(D.groove, D.hide, step(-0.3, 0.3, noise3(x * 11, y * 5, z * 11))), D.lip, step(0.75, 1, u)) }));
    b.addSculpt(`arm${side}`, carapace([[s * 0.8, 0.3, 0.68], [s * 1.02, 0.56, 0.76], [s * 1.2, 0.84, 0.86], [s * 1.2, 1.12, 0.92]], [0.08, 0.18, 0.15, 0.01],
      { arch: 1.25, up: [s * 0.6, 0.1, 0.8], steps: 16, across: 9, rings: 4, keel: 0.05, teeth: 3, team: 1, field: 0.66, ...PLATE }));
    b.addSculpt(`blade${side}`, turned({ at: [s * 1.16, 0.98, 0.88], n: [s, 0, 0] }, [[0.02, -0.12], [0.1, -0.1], [0.125, 0], [0.1, 0.09], [0.001, 0.12]], 10, (i) => mix(D.hide, D.groove, i === 2 ? 0 : 0.5), 0.1, s));
    b.addSculpt(`blade${side}`, scythe([[s * 1.2, 0.98, 0.78], [s * 1.18, 1.05, 0.98], [s * 1.08, 0.86, 1.24], [s * 0.88, 0.48, 1.38], [s * 0.6, 0.05, 1.4]], [0.07, 0.16, 0.17, 0.125, 0.003], 0.42, [0, 0.7, 0.7], 0x32211a, D.tooth, 22));
    b.addSculpt(`blade${side}`, hornOf([[s * 1.17, 1.02, 0.94], [s * 1.24, 1.16, 1.04], [s * 1.25, 1.22, 1.16]], [0.055, 0.035, 0.003], { segments: 6, steps: 7, rings: 3, flutes: 0 }));

    // ---- Launch spines loaded in their sockets, four groups on each side ----
    QUILLS.forEach((sockets, g) => {
      const name = `quills${side}${g}`;
      sockets.forEach(([a, y, n, l], i) => {
        const spot = beside(skin, a * s, y);
        const way: Vec3 = [spot.n[0] * 0.62, spot.n[1] * 0.4 + 0.68, spot.n[2] * 0.62];
        if (i === 0) { b.part(name, spot.at, 'root'); outward.push(way); }
        b.addSculpt('root', collar(spot, 0.095, 0.07, g * 1.7 + i + s, 9));
        for (let q = 0; q < n; q++) {
          const swing = (q - (n - 1) / 2) * 0.42;
          const dir: Vec3 = [way[0] + Math.cos(a) * swing * s, way[1], way[2] - Math.abs(Math.sin(a)) * swing];
          const k = l * (1 - Math.abs(swing) * 0.4);
          b.addSculpt(name, hornOf([push(spot.at, dir, -0.38), push(spot.at, dir, k * 0.5), push(push(spot.at, dir, k), [0, 0.16, -0.5], k * 0.4)], [0.036, 0.034, 0.002], { segments: 6, steps: 8, rings: 4, flutes: 0, shaft: 0.36, tip: 0.6, root: WET }));
        }
      });
    });
    // Venom sacs under the skin of the lips and flanks
    b.addSculpt('sacs', blister(beside(skin, s * 0.72, 0.16), 0.135, venom, s + 5, 12));
    b.addSculpt('sacs', blister(beside(skin, s * 1.98, 0.17), 0.11, venom, s + 9, 10));
  }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996;
    if (Math.cos(a) > 0.8) continue;
    const p = polar(a, 0.75 + ((i * 7) % 11) * 0.05, 0);
    b.addSculpt('root', wart(above(skin, p[0], p[2]), 0.028 + (i % 4) * 0.011, i));
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.35;
    if (Math.cos(a) > 0.72) continue;
    const q = (r: number, d: number): readonly [number, number] => [Math.sin(a + d) * r, Math.cos(a + d) * r - 0.05];
    b.addSculpt('root', cord(skin, [q(0.62, 0), q(0.84, 0.1), q(1.04, -0.05), q(1.22, 0.12)], 0.034, S.flesh, D.foot));
  }

  return b.build({ height: 1.75, radius: 1.5 }, (p, s) => animate(p, s, outward));
}

/** Seconds for the tail to slide past once, for a wave of spines, and for a full round of shots. */
const PASS = 9;
const WAVE = 4.6;
const VOLLEY = 1.6;

function animate(p: Poses, s: AnimState, outward: ReadonlyArray<Vec3>): void {
  growBody(p.root, s);
  const clock = s.time + s.seed * 40;
  const work = s.busy;
  const alive = 1 - s.death;
  const air = breath(s) * alive;
  const pulse = beat(s) * alive;
  const hurt = 1 - s.health;

  // --- Hood and body: the hump fills, the hood rises on it; at work it gapes over a pool that boils
  const crest = grown(s.build, 0.35, 0.92);
  scale(p.crest, crest);
  const gape = work * (0.13 + 0.03 * Math.sin(clock * 2.3)) + during(frac(clock / 13), 0.4, 0.62) * 0.08 * (1 - work);
  p.crest.rx = (air * 0.028 - gape) * alive - (1 - crest) * 0.5 + hurt * 0.07 + smooth(s.death * 1.7) * 0.6;
  p.crest.rz = Math.sin(clock * 0.45) * 0.014 * alive + smooth(s.death * 1.5) * 0.2;
  p.crest.y = air * 0.012 + gape * 0.1 - smooth(s.death * 1.7) * 0.4;
  p.lung.sx = 1 + air * 0.03 + pulse * 0.025 * work;
  p.lung.sy = (1 + air * 0.045 + pulse * 0.03 * work) * (1 - 0.35 * s.death);
  p.lung.sz = 1 + air * 0.02;
  p.back.sy = grown(s.build, 0.2, 0.8) * (1 + air * 0.035);
  p.jaw.sy = grown(s.build, 0.3, 0.8) * (1 + air * 0.03);
  p.sacs.sy = grown(s.build, 0.05, 0.5) * (1 + 0.05 * Math.sin(clock * 1.9) + pulse * (0.1 + work * 0.14)) * (1 - 0.6 * s.death);

  // --- Pool: rises with the building, seethes at work, runs out over the lip at the end
  const level = -0.07 * (1 - grown(s.build, 0.1, 0.6)) - 0.03 * hurt;
  const flood = smooth(s.death * 1.6 - 0.2);
  p.throat.y = level + work * 0.03 - 0.05 * s.death;
  p.throat.sx = p.throat.sz = 1 + 0.5 * flood;
  p.froth.y = level + blend(-0.07, 0.035 + 0.012 * Math.sin(clock * 5.1), work) - 0.1 * s.death;
  p.froth.sy = 1 + work * 0.5 * Math.sin(clock * 3.7);
  p.froth.ry = clock * 0.35;
  p.strings.sy = Math.max(0.01, crest * (1 + gape * 0.9) * (1 - smooth(s.death * 3)));
  p.strings.x = Math.sin(clock * 0.9) * 0.01;
  const f = frac(clock / 3.1);
  const fall = Math.max(0, f - 0.8) * 3.1;
  p.drop.y = -Math.min(4.9 * fall * fall, 0.5);
  scale(p.drop, Math.max(0.001, Math.min(1, f * 1.4) * alive * grown(s.build, 0.9, 1)));

  // --- Tail: a coil on edge, turning through the pool; it rides higher and lashes about at work
  const swim = grown(s.build, 0.8, 1) * (1 - smooth(s.death * 2));
  p.stand.y = level - 0.14 + (1 - swim) * -0.2 + work * (0.05 + 0.03 * Math.sin(clock * 2.1)) + 0.02 * Math.sin(clock * 0.8);
  p.stand.rx = Math.PI / 2;
  p.stand.ry = 0.35 + 0.3 * Math.sin(clock * 0.37) + work * 0.25 * Math.sin(clock * 1.9);
  p.stand.z = 0.03 * Math.sin(clock * 0.5);
  p.tail.y = -0.2;
  p.tail.ry = -(clock / PASS) * TAU;
  scale(p.tail, Math.max(0.001, swim));

  for (let k = 0; k < 2; k++) {
    const m = k === 0 ? 1 : -1;
    // --- Ribcage: opens from front to back with every breath, wider at work, falls open at the end
    for (let i = 0; i < RIBS.length; i++) {
      const rib = p[RIB_PARTS[k][i]];
      const g = grown(s.build, 0.12 + i * 0.1, 0.7 + i * 0.09);
      const wave = blend(Math.sin(clock * 1.3 - i * 0.85 - k * 0.25), Math.sin(clock * 2.9 - i * 0.85 - k * 0.25), work);
      const topple = smooth(s.death * 2.2 - i * 0.25 - k * 0.15);
      scale(rib, g);
      rib.rz = -m * ((wave * (0.05 + 0.06 * work) + work * 0.07) * alive - (1 - g) * 0.5 - hurt * 0.05 + topple * (0.95 + i * 0.12));
      rib.rx = Math.sin(clock * 0.7 + i * 1.7 + k) * 0.02 * alive - topple * 0.25 * (i - 1);
      rib.y = -topple * 0.05;
    }

    // --- Guards: they shift their weight, now and then one lifts its scythe and taps the ground
    const g = grown(s.build, 0.4, 0.96);
    const arm = p[ARM_PARTS[k]];
    const blade = p[BLADE_PARTS[k]];
    const idle = during(frac(clock / 7.5 + k * 0.5), 0, 0.16) ** 2;
    const knead = Math.max(0, Math.sin(clock * 2.6 + k * Math.PI)) ** 2;
    const lift = blend(idle, knead, work) * alive;
    const drop = smooth(s.death * 1.8 - k * 0.2);
    scale(arm, g);
    arm.rx = -lift * 0.12 + Math.sin(clock * 0.72 + k) * 0.012 + drop * 0.35;
    arm.rz = m * Math.sin(clock * 0.56 + k * 1.3) * 0.015 - m * drop * 0.5;
    blade.rx = -lift * 0.42 - (1 - g) * 1.2 - drop * 0.5;

    // --- Spines: a wave bristles from back to front; at work they rattle and are shot out in turn
    for (let i = 0; i < QUILLS.length; i++) {
      const quills = p[QUILL_PARTS[k][i]];
      const [x, y, z] = outward[k * QUILLS.length + i];
      const place = QUILLS.length - 1 - i;
      const bristle = during(frac(clock / WAVE - place * 0.09 - k * 0.04), 0, 0.42);
      const shot = thrust(frac(clock / VOLLEY - (place * 2 + k) / (QUILLS.length * 2)), 0.04, 0.12, 0.5);
      const q = grown(s.build, 0.62 + place * 0.07, 0.78 + place * 0.07);
      const out = blend(-0.1 + bristle * 0.16, -0.08 + shot * 0.46 + Math.sin(clock * 43 + i * 2.4 + k) * 0.009, work) - (1 - q) * 0.4 - smooth(s.death * 2) * 0.12;
      quills.x = x * out;
      quills.y = y * out;
      quills.z = z * out;
      // Raised, they also stand up steeper
      const steep = (bristle * 0.12 * (1 - work) + Math.sin(clock * 37 + i * 1.9) * 0.02 * work) * alive - s.death * 0.3;
      quills.rz = m * steep * Math.abs(x);
      quills.rx = -z * steep;
    }
  }

  if (s.death <= 0) return;
  // The hump gives way under its own plates
  const t = smooth(s.death);
  p.root.sy *= 1 - 0.5 * t;
  p.root.sx *= 1 + 0.06 * t;
  p.root.sz *= 1 + 0.06 * t;
  p.root.rz += Math.sin(s.death * 40) * 0.025 * (1 - t);
}

type Point = readonly [z: number, y: number];
/** Front, middle and trailing point, half widths there, teeth along each side. Laid back to front, each over the next. */
const CREST: ReadonlyArray<readonly [Point, Point, Point, number, number, number, number]> = [
  [[-0.14, 1.26], [-0.56, 1.52], [-1.06, 1.78], 0.32, 0.44, 0.2, 3], [[0.2, 1.2], [-0.14, 1.44], [-0.54, 1.62], 0.36, 0.56, 0.46, 3],
  [[0.56, 1.04], [0.26, 1.28], [-0.12, 1.5], 0.3, 0.47, 0.42, 3], [[1.14, 0.62], [0.8, 0.98], [0.26, 1.32], 0.12, 0.3, 0.32, 4],
];
const SIDES = [[1, 'L'], [-1, 'R']] as const;
/** Foot x and z, bulge outward, height, backward lean, thickness. */
const RIBS: ReadonlyArray<readonly [number, number, number, number, number, number]> = [[1.06, 0.08, 0.26, 1.22, 0.2, 0.12], [1.02, -0.42, 0.28, 1.5, 0.3, 0.13], [0.78, -0.92, 0.3, 1.3, 0.34, 0.115]];
/** Groups of sockets from the shoulder to the rump: bearing from the front, height, spines in the socket, their length. */
const QUILLS: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
  [[1.32, 0.52, 3, 0.46]], [[1.82, 0.55, 3, 0.54], [1.62, 0.32, 2, 0.34]], [[2.34, 0.58, 3, 0.56], [2.1, 0.32, 2, 0.38]], [[2.8, 0.52, 3, 0.5], [2.6, 0.3, 2, 0.36]],
];
const RIB_PARTS = [RIBS.map((_, i) => `ribL${i}`), RIBS.map((_, i) => `ribR${i}`)];
const ARM_PARTS = ['armL', 'armR'];
const BLADE_PARTS = ['bladeL', 'bladeR'];
const QUILL_PARTS = [QUILLS.map((_, i) => `quillsL${i}`), QUILLS.map((_, i) => `quillsR${i}`)];
