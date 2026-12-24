import {
  blendAll, carve, ellipsoid, limb, ModelBuilder, noise3, S, sculpt, sphere, TAU, type Model, type Surface, type Vec3,
} from '../../../kit';
import {
  addRoots, beat, breath, collapse, glowPair, growBody, grown, limbPaint, mix, polar, muscle, pool, relief, revolve, ribs, sac, scale, shell, shellAlong, spikePaint, squarish,
  step, tusk, Z, type Glow,
} from './shared';

/**
 * The hive cluster: one organ in three ages. Every age keeps the ribbed crater, the birthing chute at the
 * front and a cage of plated claws; each adds height, spires and menace.
 */
interface Age {
  height: number;
  /** Crater rim radius and height. */
  rim: number;
  rimY: number;
  glow: Glow;
  /** Claw heights relative to the first age. */
  reach: number;
}

const AGES: ReadonlyArray<Age> = [
  { height: 2, rim: 1.02, rimY: 0.98, glow: glowPair(0x8a2408, 0xffa02e, 1.15), reach: 0.94 },
  { height: 2.6, rim: 0.98, rimY: 1.22, glow: glowPair(0x8a1c10, 0xff8a24, 1.2), reach: 1 },
  { height: 3.3, rim: 0.92, rimY: 1.4, glow: glowPair(0x7c0c14, 0xff4a1c, 1.3), reach: 1.2 },
];

/** Claw bearings; the front stays open for the chute. */
const CLAWS = [0.72, 1.58, 2.42, Math.PI, -2.42, -1.58, -0.72] as const;

function hiveCluster(tier: 0 | 1 | 2): Model {
  const age = AGES[tier];
  const { rim, rimY, glow } = age;
  const b = new ModelBuilder();
  b.part('root').part('heave', [0, 0, 0], 'root').part('maw', [0, rimY - 0.35, 0], 'heave').part('gullet', [0, rimY - 0.5, 0], 'heave')
    .part('sacsA', [0, 0.3, 0], 'root').part('sacsB', [0, 0.3, 0], 'root').part('plates', [0, 0.2, 0], 'heave');
  CLAWS.forEach((a, i) => b.part(`claw${i}`, polar(a, 2.1 * squarish(a, 0.6), 0.05), 'root'));

  // Mound: ribbed flesh around a crater, with a chute torn open at the front
  const outline: Array<readonly [number, number]> = [
    [0, rimY - 0.55], [rim * 0.62, rimY - 0.5], [rim * 0.8, rimY - 0.12], [rim, rimY], [rim + 0.2, rimY - 0.04],
    [rim + 0.5, rimY * 0.8], [1.78, rimY * 0.55], [2.08, 0.32], [2.24, 0.06], [2.26, -0.12], [0, -0.12],
  ];
  const cone = revolve(outline, (a, y) => squarish(a, 0.42 * (1 - step(0.1, rimY, y))));
  const fold = (x: number, z: number): number => muscle(Math.atan2(x, z) + Math.hypot(x, z) * 0.22, 15);
  const ribbed = relief(cone, 0.35, (x, y, z) => {
    const r = Math.hypot(x, z);
    const f = fold(x, z);
    return (f - 0.5) * 0.2 * step(rim * 0.75, rim + 0.25, r) + noise3(x * 2.3, y * 2.3, z * 2.3) * 0.05;
  });
  const chute = limb([0, rimY + 0.05, 0.5], [0, 0.22, 2.4], 0.3, 0.26);
  const lips = blendAll(0.12, limb([0.36, rimY - 0.02, 0.85], [0.38, 0.08, 2.2], 0.11, 0.09), limb([-0.36, rimY - 0.02, 0.85], [-0.38, 0.08, 2.2], 0.11, 0.09));
  const mound = blendAll(0.14, carve(0.12, ribbed, chute), lips);
  // Later ages swell a second collar around the back of the rim to carry the spires
  const swell = tier === 2 ? 1.12 : 1;
  const flesh = tier === 0 ? mound : blendAll(0.3, mound,
    ellipsoid(0, rimY - 0.05, -rim * 1.18, 0.5 * swell, 0.42 * swell, 0.36), ellipsoid(rim * 0.98, rimY - 0.12, -rim * 0.66, 0.36, 0.4, 0.4),
    ellipsoid(-rim * 0.98, rimY - 0.12, -rim * 0.66, 0.36, 0.4, 0.4));
  const inside = rim * 0.86;
  b.addSculpt('root', sculpt(flesh, {
    min: [-2.6, -0.06, -2.6], max: [2.6, rimY + (tier === 0 ? 0.2 : 0.5), 2.6], cell: tier === 0 ? 0.092 : tier === 1 ? 0.108 : 0.13, occlusion: 0.3,
    paint: (x, y, z, _nx, ny): Surface => {
      const r = Math.hypot(x, z);
      const n = noise3(x * 3, y * 3, z * 3);
      if (r < inside && y < rimY - 0.02) return mix(Z.gut, glow.deep, step(rimY - 0.1, rimY - 0.4, y + n * 0.1));
      const inChute = Math.abs(x) < 0.27 && z > 0.6;
      if (inChute) return mix(Z.gut, mix(glow.deep, glow.hot, step(0.1, 0.5, noise3(x * 7, 3, z * 4)) * 0.8), step(0.24, 0.1, Math.abs(x) + n * 0.1) * step(2.3, 1.2, z));
      if (Math.abs(x) < 0.52 && z > 0.6 && ny > -0.4) return mix(Z.sinew, S.fleshPale, 0.3 + n * 0.5);
      const f = fold(x, z);
      const skin = mix(Z.gutDark, S.flesh, step(0.1, 0.6, f + n * 0.12));
      return mix(mix(skin, Z.sinew, step(0.75, 1.05, f + n * 0.2)), S.fleshDark, step(0.3, 0.02, y));
    },
  }), {}, { skin: { part: 'heave', weight: (x, y, z) => step(0.15, rimY * 0.75, y) * step(2.2, 1.5, Math.hypot(x, z)) } });
  addRoots(b, 'root', tier === 0 ? 18 : 13, 1.95, 2.42, 0.1, tier * 3.1, 0.42);

  // Gullet and two rings of teeth
  b.addSculpt('gullet', pool([0, rimY - 0.42, 0], rim * 0.74, glow, 6, 24, 0.12, 5));
  for (let i = 0; i < 13; i++) {
    const a = ((i + 0.5) / 13) * TAU;
    if (Math.abs(Math.sin(a / 2)) < 0.2) continue;
    const long = i % 2 === 0 ? 1 : 0.7;
    b.addSculpt('maw', tusk([[0, rimY - 0.06, rim * 0.9], [0, rimY + 0.14 * long, rim * 0.74], [0, rimY + 0.06, rim * (0.74 - 0.34 * long)]],
      [0.075, 0.05, 0.004], { segments: 6, steps: 7, paint: spikePaint(Z.boneDark, Z.boneTip, 0.1) }), { rot: [0, a, 0] });
  }

  // Cage of claws
  CLAWS.forEach((a, i) => {
    const part = `claw${i}`;
    const corner = squarish(a, 0.62);
    const side = a === Math.PI ? 0 : Math.sign(a);
    const grand = i === 3 ? 1.12 : i === 0 || i === 6 ? 0.9 : 1;
    const h = 1.78 * age.reach * grand;
    const foot = 2.1 * corner;
    // Every claw leans a little the same way, so the cage seems to twist shut
    const twist = 0.2 - side * 0.12;
    const spine: Vec3[] = tier === 1
      // The second age throws its claws open into a crown
      ? [[0, -0.06, foot], [twist * 0.2, h * 0.32, foot + 0.1], [twist * 0.8, h * 0.68, foot - 0.2], [twist * 1.2, h * 1.02, foot - 0.42], [twist * 1.5, h * 1.34, foot - 0.26]]
      : [[0, -0.06, foot], [twist * 0.3, h * 0.36, foot + 0.1], [twist * 0.9, h * 0.74, foot - 0.28], [twist * 2, h * 0.99, foot * 0.62], [twist * 3.2, h * 0.93, foot * 0.28]];
    const placed = { rot: [0, a, 0] as Vec3 };
    b.addSculpt(part, tusk(spine, [0.21, 0.2, 0.15, 0.09, 0.004], {
      segments: 8, steps: 13, up: [0, 0, 1], flat: 0.85, rings: 7, ringDepth: 0.14, paint: limbPaint(0.12, tier === 1 ? 0.6 : 0.68),
    }), placed);
    // Three overlapping plates down the back of the claw
    for (const [k, from, to, w] of [[0, 0.02, 0.34, 0.31], [1, 0.22, 0.56, 0.28], [2, 0.45, 0.8, 0.21]] as const) {
      b.addSculpt(part, shellAlong(spine, from, to, [0.1, 0.12, 0.13], [w * 0.62, w, w * 0.86, w * 0.4, 0.01], {
        arch: 1.25, up: [0, 0, 1], steps: 7, across: 5, rings: 2, keel: 0.05, thickness: 0.05, team: k === 1 ? 0.35 : 1,
      }), placed);
    }
    for (const [y, z, l] of [[0.55, 0.12, 0.26], [0.86, -0.24, 0.22]] as const) {
      b.addSculpt(part, tusk([[twist * 0.6, h * y, foot + z], [twist * 0.6, h * y + l * 0.4, foot + z + l * 0.6], [twist * 0.6, h * y + l * 1.2, foot + z + l * 0.7]],
        [0.055, 0.035, 0.003], { segments: 5, steps: 5 }), placed);
    }
  });

  // Scutes on the slopes between claws, with sacs swelling out from under them
  const between = [1.15, 2.0, 2.78, -2.78, -2.0, -1.15];
  between.forEach((a, i) => {
    const k = squarish(a, 0.4);
    const placed = { rot: [0, a, 0] as Vec3 };
    b.addSculpt('plates', shell([[0, rimY + 0.03, rim + 0.02], [0.02, rimY * 0.8 + 0.07, rim + 0.42], [0.04, 0.56, (rim + 0.86) * k]],
      [0.16, 0.38, 0.4, 0.22, 0.02], { arch: 0.85, steps: 9, across: 6, rings: 4, keel: 0.07, thickness: 0.06, team: 1 }), placed);
    b.addSculpt(i % 2 ? 'sacsA' : 'sacsB', sac(polar(a + 0.06, 2.0 * k, 0.34), 0.27, glow, i, 0.85, 12), {});
    b.addSculpt(i % 2 ? 'sacsB' : 'sacsA', sac(polar(a - 0.17, 2.1 * k, 0.17), 0.17, glow, i + 9, 0.9, 9), {});
  });

  if (tier > 0) addSpires(b, tier, age);

  return b.build({ height: age.height, radius: 2.55 }, (p, s) => {
    growBody(p.root, s);
    const pulse = beat(s);
    const air = breath(s);
    p.heave.sy = 1 + air * 0.018 + pulse * 0.02;
    p.heave.sx = p.heave.sz = 1 + air * 0.012;
    p.maw.sx = p.maw.sz = 1 - 0.05 * air - 0.12 * pulse * (0.5 + s.busy * 0.5);
    p.maw.sy = 1 + 0.1 * air;
    p.gullet.y = air * 0.04 + s.busy * 0.06 + pulse * 0.05;
    p.gullet.ry = s.time * 0.1;
    scale(p.gullet, (1 + pulse * 0.05) * grown(s.build, 0.15, 0.7));
    p.sacsA.sy = (1 + pulse * 0.16 + s.busy * 0.08) * grown(s.build, 0.05, 0.4);
    p.sacsB.sy = (1 + beat(s, 0.45) * 0.16 + s.busy * 0.08) * grown(s.build, 0.1, 0.5);
    p.sacsA.sx = p.sacsA.sz = 1 + pulse * 0.012;
    const armour = grown(s.build, 0.15, 0.85);
    p.plates.sy = armour;
    p.plates.sx = p.plates.sz = (0.7 + 0.3 * armour) * (1 + air * 0.008);
    for (let i = 0; i < CLAWS.length; i++) {
      const claw = p[`claw${i}`];
      const a = CLAWS[i];
      const g = grown(s.build, 0.08 + (i % 3) * 0.08, 0.84 + (i % 3) * 0.08);
      scale(claw, g);
      // Flex the cage open and shut about each foot
      const flex = Math.sin(s.time * (0.8 + s.busy * 1.4) + i * 0.9) * 0.022 + pulse * 0.02 * s.busy - (1 - g) * 0.35;
      claw.rx = flex * Math.cos(a);
      claw.rz = -flex * Math.sin(a);
    }
    if (tier > 0) {
      for (let i = 0; i < SPIRE_COUNT[tier]; i++) {
        const spire = p[`spire${i}`];
        scale(spire, grown(s.build, 0.4 + i * 0.05, 0.75 + i * 0.05));
        spire.rx = Math.sin(s.time * 0.7 + i * 1.7) * 0.02;
        spire.rz = Math.sin(s.time * 0.9 + i * 2.3) * 0.02 + (s.busy > 0 ? Math.sin(s.time * 9 + i) * 0.006 * s.busy : 0);
      }
    }
    if (tier === 2) {
      const blink = Math.sin(s.time * 0.8 + s.seed * 5) > 0.97 ? 0.15 : 1;
      p.eyes.sy = blink;
      p.jaw.rx = 0.06 + air * 0.05 + pulse * 0.1 * (0.4 + s.busy);
    }
    collapse(p.root, s);
  });
}

const SPIRE_COUNT = [0, 5, 6] as const;

function addSpires(b: ModelBuilder, tier: number, age: Age): void {
  const { rim, rimY, glow } = age;
  const big = tier === 2;
  if (big) {
    const neck = blendAll(0.2, ellipsoid(0, rimY + 0.15, -rim * 1.1, 0.5, 0.6, 0.42), ellipsoid(0, rimY + 0.72, -rim * 0.92, 0.44, 0.42, 0.46),
      limb([0, rimY + 0.75, -rim * 0.8], [0, rimY + 0.66, -0.12], 0.3, 0.16));
    b.addSculpt('heave', sculpt(relief(neck, 0.2, (x, y, z) => ribs(Math.atan2(x, z + rim), 15) ** 2 * 0.05 + noise3(x * 4, y * 4, z * 4) * 0.02), {
      min: [-0.75, rimY - 0.2, -1.6], max: [0.75, rimY + 1.3, 0.2], cell: 0.078,
      paint: (x, y, z, _nx, ny) => {
        const n = noise3(x * 4, y * 4, z * 4) * 0.12;
        if (y > rimY + 0.68 && ny > 0.05) return mix(S.chitin, S.chitinTeam, step(0.34, 0.18, Math.abs(x) + n));
        return mix(Z.gut, S.flesh, step(-0.4, 0.5, ny + n));
      },
    }));
  }
  const spires: ReadonlyArray<readonly [number, number, number, number, number]> = big
    // bearing, root radius, root height, length, thickness
    ? [[2.72, 1.12, 1.6, 1.62, 0.17], [-2.72, 1.12, 1.6, 1.62, 0.17], [2.0, 1.08, 1.32, 1.22, 0.15], [-2.0, 1.08, 1.32, 1.22, 0.15], [1.35, 1.1, 1.2, 0.8, 0.11], [-1.35, 1.1, 1.2, 0.8, 0.11]]
    : [[Math.PI, 1.14, 1.3, 1.32, 0.2], [2.28, 1.12, 1.2, 1.2, 0.18], [-2.28, 1.12, 1.2, 1.2, 0.18], [1.5, 1.12, 1.12, 0.95, 0.16], [-1.5, 1.12, 1.12, 0.95, 0.16]];
  spires.forEach(([a, r, y, l, w], i) => {
    const part = `spire${i}`;
    b.part(part, polar(a, r, y), 'heave');
    const placed = { rot: [0, a, 0] as Vec3 };
    const lean = big ? 0.4 : 0.62;
    b.addSculpt(part, tusk([[0, y - 0.15, r - 0.05], [0, y + l * 0.35, r + lean * l * 0.55], [0, y + l * 0.75, r + lean * l * 0.5], [0, y + l, r + lean * l * (big ? 0.05 : 0.3)]],
      [w * 1.15, w, w * 0.6, 0.004], { segments: 7, steps: 11, rings: 8, ringDepth: 0.16, up: [0, 0, 1], paint: limbPaint(0.12, 0.62) }), placed);
    b.addSculpt(part, shell([[0, y - 0.02, r + 0.1], [0, y + l * 0.3, r + lean * l * 0.62 + 0.05], [0, y + l * 0.66, r + lean * l * 0.66]],
      [w * 1.1, w * 1.7, w * 1.2, 0.01], { arch: 1.25, up: [0, 0, 1], steps: 8, across: 6, keel: 0.05, rings: 3, team: 1 }), placed);
    b.addSculpt(part, sac([0, y + 0.02, r + w * 1.25], w * 0.62, glow, i + 20, 1.2, 9), placed);
  });
  if (!big) return;
  // The final form grows a brooding head over the crater
  b.part('jaw', [0, rimY + 0.55, -0.55], 'heave').part('eyes', [0, rimY + 0.86, -0.4], 'heave');
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      b.add('eyes', sphere(0.062 - i * 0.012, 8), S.eyeRed, { at: [s * (0.13 + i * 0.1), rimY + 0.86 + i * 0.05, -0.17 - i * 0.16], scale: [1, 0.62, 1.2] });
    }
    // Crown horns sweep forward around the head
    b.addSculpt('heave', tusk([[s * 0.32, rimY + 0.9, -0.9], [s * 0.85, rimY + 1.35, -0.75], [s * 0.95, rimY + 1.55, -0.1], [s * 0.5, rimY + 1.42, 0.4]],
      [0.15, 0.13, 0.085, 0.004], { segments: 8, steps: 14, rings: 9, ringDepth: 0.15, paint: spikePaint(Z.boneDark, Z.boneTip, 0.2) }));
    b.addSculpt('jaw', tusk([[s * 0.24, rimY + 0.5, -0.45], [s * 0.36, rimY + 0.36, -0.05], [s * 0.1, rimY + 0.34, 0.24]], [0.09, 0.07, 0.004],
      { segments: 7, steps: 9, paint: limbPaint(0.1, 0.45) }));
    for (let i = 0; i < 3; i++) {
      b.addSculpt('heave', tusk([[s * (0.07 + i * 0.07), rimY + 0.6, -0.1 - i * 0.12], [s * (0.08 + i * 0.08), rimY + 0.36 + i * 0.04, -0.02 - i * 0.12]], [0.03, 0.003],
        { segments: 5, steps: 3, paint: spikePaint(Z.boneTip, Z.boneTip) }));
    }
  }
  b.addSculpt('heave', shell([[0, rimY + 0.78, 0.02], [0, rimY + 1.08, -0.35], [0, rimY + 1.3, -0.95], [0, rimY + 1.36, -1.5]], [0.12, 0.3, 0.4, 0.26, 0.01],
    { arch: 1.1, steps: 12, keel: 0.1, rings: 5, ringDepth: 0.05, thickness: 0.06, team: 1 }));
}

export const hatchery = (): Model => hiveCluster(0);
export const lair = (): Model => hiveCluster(1);
export const hive = (): Model => hiveCluster(2);
