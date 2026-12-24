import {
  blendAll, carve, chain, ellipsoid, kick, lerp, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, TAU, type Model, type Vec3,
} from '../../../kit';
import {
  addRoots, addTentacle, beat, breath, collapse, glowPair, growBody, grown, limbPaint, mix, muscle, polar, pool, relief, revolve, sac, scale, shell,
  shellAlong, spikePaint, squarish, step, tusk, Z,
} from './shared';

/** Living laboratory: an exposed, pulsing brain cradled in a coiled shell with steaming vents. */
export function evolutionChamber(): Model {
  const b = new ModelBuilder();
  const mind = glowPair(0x274a9c, 0x4fc4ff, 0.78);
  b.part('root').part('brain', [0.1, 0.45, 0.32], 'root').part('coil', [0, 0.2, -0.3], 'root').part('ventL', [0.95, 0.4, -0.1], 'root')
    .part('ventR', [-0.98, 0.35, 0.15], 'root').part('ventB', [0.62, 0.4, -0.95], 'root').part('sacs', [0, 0.1, 0.9], 'root');
  addTentacle(b, ['feelL', 'feelL2'], [[0.42, 0.3, 1.0], [0.66, 0.52, 1.2], [0.86, 0.3, 1.36], [0.98, 0.1, 1.3]], [0.09, 0.065, 0.04, 0.012],
    { parent: 'root', segments: 7, steps: 12, rings: 10, paint: limbPaint(0.2, 0.75) });
  addTentacle(b, ['feelR', 'feelR2'], [[-0.38, 0.3, 1.02], [-0.55, 0.56, 1.26], [-0.82, 0.36, 1.38], [-1.0, 0.1, 1.28]], [0.09, 0.065, 0.04, 0.012],
    { parent: 'root', segments: 7, steps: 12, rings: 10, paint: limbPaint(0.2, 0.75) });

  const bed = blendAll(0.25, ellipsoid(0, 0.08, 0, 1.26, 0.34, 1.24), ellipsoid(0.08, 0.25, 0.42, 0.86, 0.36, 0.76), ellipsoid(0, 0.35, -0.55, 0.85, 0.45, 0.62),
    limb([0.95, 0.1, -0.1], [1.02, 0.62, -0.12], 0.26, 0.17), limb([-0.98, 0.1, 0.15], [-1.08, 0.52, 0.18], 0.25, 0.16), limb([0.6, 0.1, -0.95], [0.72, 0.66, -1.06], 0.26, 0.17));
  const holes = blendAll(0.02, limb([1.02, 0.5, -0.12], [1.04, 0.9, -0.12], 0.06, 0.12), limb([-1.08, 0.42, 0.18], [-1.11, 0.8, 0.19], 0.06, 0.12), limb([0.71, 0.54, -1.05], [0.76, 0.95, -1.09], 0.06, 0.12));
  b.addSculpt('root', sculpt(relief(carve(0.04, bed, holes), 0.2, (x, y, z) => (muscle(Math.atan2(x, z) + y * 0.8, 17) - 0.5) * 0.06 + noise3(x * 5, y * 5, z * 5) * 0.025), {
    min: [-1.42, -0.04, -1.42], max: [1.42, 0.98, 1.42], cell: 0.062,
    paint: (x, y, z, _nx, ny) => {
      const n = noise3(x * 5, y * 5, z * 5);
      if (holes(x, y, z) < 0.05) return mix(Z.gut, mind.hot, step(0.68, 0.45, y));
      const m = muscle(Math.atan2(x, z) + y * 0.8, 17);
      return mix(mix(Z.gutDark, mix(S.flesh, Z.sinew, step(0.5, 1, ny) * 0.8), step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.2, 0, y));
    },
  }));
  addRoots(b, 'root', 13, 1.05, 1.42, 0.08, 6, 0.36);

  // Two folded lobes, split down the middle
  const lobes = mirrorX(ellipsoid(0.27, 0.62, 0.36, 0.34, 0.36, 0.52));
  const fold = (x: number, y: number, z: number): number => {
    const q = Math.abs(x);
    return Math.abs(Math.sin(q * 13 + noise3(q * 5, y * 5, z * 5) * 3.2 + z * 7 + y * 6));
  };
  b.addSculpt('brain', sculpt(relief(lobes, 0.15, (x, y, z) => Math.sqrt(fold(x, y, z)) * 0.055), {
    min: [-0.72, 0.2, -0.28], max: [0.72, 1.12, 1.0], cell: 0.046,
    paint: (x, y, z, _nx, ny) => mix(mind.deep, mix(mind.hot, S.fleshPale, 0.35 * step(0.2, 1, ny)), step(0.25, 0.85, fold(x, y, z))),
  }));

  // Coiled shell: overlapping segments that spiral in and climb
  const SEGMENTS = 11;
  for (let i = 0; i < SEGMENTS; i++) {
    const u = i / (SEGMENTS - 1);
    const a = 1.0 + u * TAU * 1.12;
    const r = lerp(1.02, 0.2, u ** 0.9);
    const size = lerp(0.4, 0.3, u);
    const y = 0.16 + u * 0.62;
    const at = (da: number, dr: number, dy: number): Vec3 => {
      const p = polar(a + da, r + dr, y + dy);
      return [p[0] * 0.95, p[1], p[2] * 0.62 - 0.62];
    };
    if (at(0, 0, 0)[2] > 0.02) continue;
    b.addSculpt('coil', shell([at(-0.16, 0.03, 0.2), at(0.16, 0.05, 0.28), at(0.5, 0.05, 0.2), at(0.74, 0.03, 0.02)], [size * 0.7, size, size * 0.8, 0.03],
      { arch: 1.35, steps: 8, across: 7, rings: 3, ringDepth: 0.04, keel: 0.06, thickness: 0.07, team: i % 2 ? 0.3 : 1 }));
  }
  b.addSculpt('coil', sculpt(relief(blendAll(0.15, ellipsoid(0, 0.55, -0.62, 0.62, 0.52, 0.5), ellipsoid(0, 0.95, -0.66, 0.3, 0.26, 0.28)), 0.15,
    (x, y, z) => ((y * 6 + Math.atan2(x, z + 0.62) / TAU) % 1) * 0.06), {
    min: [-0.78, 0.0, -1.28], max: [0.78, 1.36, 0.02], cell: 0.06,
    paint: (x, y, z) => mix(S.chitin, S.chitinTeam, step(-0.1, 0.3, noise3(x * 3, y * 3, z * 3) + (y - 0.8))),
  }));
  b.addSculpt('coil', tusk([[0, 1.12, -0.66], [0.06, 1.36, -0.72], [0.02, 1.5, -0.92]], [0.12, 0.07, 0.004], { segments: 7, steps: 8, rings: 5 }));

  // Collars around the vents
  for (const [part, x, y, z, w] of [['ventL', 1.03, 0.66, -0.12, 0.19], ['ventR', -1.09, 0.55, 0.18, 0.18], ['ventB', 0.73, 0.7, -1.06, 0.19]] as const) {
    for (let i = 0; i < 6; i++) {
      const p = polar((i / 6) * TAU, w, 0);
      b.addSculpt(part, tusk([[x + p[0], y - 0.1, z + p[2]], [x + p[0] * 1.2, y + 0.04, z + p[2] * 1.2], [x + p[0] * 0.8, y + 0.2, z + p[2] * 0.8]], [0.05, 0.04, 0.003],
        { segments: 5, steps: 5, paint: spikePaint(S.chitin, Z.boneTip, 0.5) }));
    }
  }
  // Ribs clasp the brain from both sides
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) {
      const z = 0.78 - i * 0.26;
      b.addSculpt('root', tusk([[s * 0.72, 0.2, z], [s * 0.82, 0.62, z + 0.02], [s * 0.6, 0.96, z + 0.03], [s * 0.2, 1.06, z + 0.06]], [0.08, 0.065, 0.045, 0.003],
        { segments: 6, steps: 10, paint: spikePaint(Z.boneDark, Z.boneTip, 0.3) }));
    }
    b.addSculpt('sacs', sac([s * 0.66, 0.2, 1.0], 0.17, mind, s + 4, 0.85, 11));
  }
  b.addSculpt('sacs', sac([0.04, 0.18, 1.18], 0.2, mind, 8, 0.8, 11));
  return b.build({ height: 1.45, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const pulse = beat(s);
    const air = breath(s);
    const g = grown(s.build, 0, 0.75);
    p.brain.sx = g * (1 + pulse * 0.05 + s.busy * 0.03);
    p.brain.sy = g * (1 + pulse * 0.08 + s.busy * 0.05);
    p.brain.sz = g * (1 + air * 0.02 + pulse * 0.03);
    const c = grown(s.build, 0.1, 0.92);
    scale(p.coil, c * (1 + air * 0.012));
    p.coil.rx = -air * 0.012;
    for (const [i, name] of VENTS.entries()) {
      const puff = beat(s, i * 0.31);
      p[name].sx = p[name].sz = (1 + puff * 0.28 + s.busy * 0.08) * c;
      p[name].sy = c * (1 - puff * 0.1);
    }
    scale(p.sacs, grown(s.build, 0.05, 0.5) * (1 + beat(s, 0.5) * 0.08 + s.busy * 0.05));
    const f = grown(s.build, 0.5, 1);
    for (const [side, one, two] of [[1, 'feelL', 'feelL2'], [-1, 'feelR', 'feelR2']] as const) {
      scale(p[one], f);
      p[one].ry = Math.sin(s.time * (0.9 + s.busy) + side) * 0.22;
      p[one].rx = Math.sin(s.time * 1.3 + side * 2) * 0.12;
      p[two].ry = Math.sin(s.time * (1.7 + s.busy) + side * 1.4) * 0.35;
      p[two].rx = -0.1 + Math.sin(s.time * 1.9 + side) * 0.2;
    }
    collapse(p.root, s);
  });
}
const VENTS = ['ventL', 'ventR', 'ventB'] as const;

/** Muscular pump clamped over a geyser, drawing gas up into two bladders. */
export function extractor(): Model {
  const b = new ModelBuilder();
  const gas = glowPair(0x0d6a4a, 0x46ffae, 1);
  b.part('root').part('throat', [0, 0.3, 0], 'root').part('crown', [0, 0.85, 0], 'throat').part('vapour', [0, 0.8, 0], 'throat')
    .part('bagL', [0.55, 0.3, 0.2], 'root').part('bagR', [-0.55, 0.3, 0.2], 'root');
  for (let i = 0; i < 6; i++) b.part(`grip${i}`, polar(gripAngle(i), 0.62, 0.25), 'root');
  const trunk = revolve([[0, 0.72], [0.16, 0.74], [0.24, 0.98], [0.36, 1.06], [0.44, 0.96], [0.38, 0.72], [0.42, 0.46], [0.62, 0.24], [0.82, 0.02], [0.84, -0.12], [0, -0.12]],
    (a, y) => squarish(a, 0.25 * step(0.4, 0, y)));
  b.addSculpt('root', sculpt(relief(trunk, 0.2, (x, y, z) => (muscle(Math.atan2(x, z) + y * 1.1, 13) - 0.5) * 0.08 * step(0.2, 0.36, Math.hypot(x, z)) + noise3(x * 6, y * 6, z * 6) * 0.02), {
    min: [-0.98, -0.03, -0.98], max: [0.98, 1.16, 0.98], cell: 0.046,
    paint: (x, y, z, _nx, ny) => {
      const r = Math.hypot(x, z);
      const n = noise3(x * 6, y * 6, z * 6);
      if (r < 0.31 && y < 1.04) return mix(Z.gut, gas.hot, step(1.02, 0.78, y + n * 0.05));
      const m = muscle(Math.atan2(x, z) + y * 1.1, 13);
      const skin = mix(Z.gutDark, mix(S.flesh, Z.sinew, step(0.2, 1, ny) * 0.7), step(0.1, 0.7, m + n * 0.2));
      return mix(skin, S.fleshDark, step(0.18, 0, y));
    },
  }), {}, { skin: { part: 'throat', weight: (_x, y) => step(0.22, 0.62, y) } });
  addRoots(b, 'root', 11, 0.7, 0.96, 0.06, 7, 0.3);
  b.addSculpt('vapour', pool([0, 0.86, 0], 0.24, gas, 4, 14, 0.05, 9));
  for (let i = 0; i < 9; i++) {
    b.addSculpt('crown', tusk([[0, 0.94, 0.38], [0, 1.12, 0.42], [0, 1.24, 0.28]], [0.055, 0.042, 0.003], { segments: 6, steps: 6, up: [0, 0, 1], paint: spikePaint(S.chitin, Z.boneTip, 0.35) }),
      { rot: [0, (i / 9) * TAU, 0] });
  }
  // Bladders swell in turn, fed by hoses out of the trunk
  for (const [s, part] of [[1, 'bagL'], [-1, 'bagR']] as const) {
    b.addSculpt(part, sac([s * 0.62, 0.3, 0.42], 0.26, gas, s * 3 + 5, 1.05, 15));
    b.addSculpt(part, shell([[s * 0.44, 0.52, 0.3], [s * 0.64, 0.61, 0.42], [s * 0.84, 0.46, 0.54], [s * 0.92, 0.2, 0.6]], [0.08, 0.2, 0.17, 0.01],
      { arch: 1.1, steps: 8, across: 6, keel: 0.04, rings: 3, team: 1 }));
    b.addSculpt('root', tusk([[s * 0.3, 0.6, 0.2], [s * 0.5, 0.74, 0.34], [s * 0.66, 0.5, 0.42]], [0.085, 0.075, 0.09], { segments: 7, steps: 10, rings: 7, ringDepth: 0.2, paint: () => Z.sinew }));
  }
  // Six clamping limbs hold the vent
  for (let i = 0; i < 6; i++) {
    const a = gripAngle(i);
    const k = squarish(a, 0.55);
    const placed = { rot: [0, a, 0] as Vec3 };
    const spine: Vec3[] = [[0, 0.36, 0.42], [0, 0.66, 0.66], [0, 0.44, 0.9 * k], [0, 0.0, 0.93 * k]];
    b.addSculpt(`grip${i}`, tusk(spine, [0.12, 0.11, 0.075, 0.006], { segments: 7, steps: 12, rings: 7, paint: limbPaint(0.2, 0.72) }), placed);
    b.addSculpt(`grip${i}`, shellAlong(spine, 0.1, 0.56, [0.05, 0.09, 0.08], [0.1, 0.17, 0.15, 0.09, 0.01], { arch: 1.15, steps: 8, across: 6, rings: 3, keel: 0.04, team: 1 }), placed);
    b.addSculpt(`grip${i}`, tusk([[0, 0.66, 0.68], [0, 0.82, 0.76], [0, 0.96, 0.72]], [0.045, 0.03, 0.003], { segments: 5, steps: 5 }), placed);
  }
  return b.build({ height: 1.3, radius: 1.08 }, (p, s) => {
    growBody(p.root, s);
    // One long pumping stroke: squeeze down, then heave the gas up
    const t = s.time * (1.6 + s.busy * 2.2) + s.seed * 6;
    const pump = Math.sin(t);
    const heave = Math.max(0, pump);
    p.throat.sy = 1 + pump * 0.1;
    p.throat.sx = p.throat.sz = 1 - pump * 0.055;
    const open = grown(s.build, 0.3, 0.85);
    p.crown.sx = p.crown.sz = open * (1 + heave * 0.2);
    p.crown.sy = open;
    p.vapour.y = heave * 0.16;
    scale(p.vapour, open * (0.85 + heave * 0.3));
    const bag = grown(s.build, 0.15, 0.7);
    scale(p.bagL, bag * (1.02 + Math.sin(t - 1.2) * 0.1 + s.busy * 0.05));
    scale(p.bagR, bag * (1.02 - Math.sin(t - 1.2) * 0.1 + s.busy * 0.05));
    for (let i = 0; i < 6; i++) {
      const a = gripAngle(i);
      const g = grown(s.build, 0.1 + i * 0.04, 0.75 + i * 0.04);
      const flex = -heave * 0.05 + (1 - g) * 0.4;
      scale(p[`grip${i}`], g);
      p[`grip${i}`].rx = flex * Math.cos(a);
      p[`grip${i}`].rz = -flex * Math.sin(a);
    }
    collapse(p.root, s);
  });
}
const gripAngle = (i: number): number => (i + 0.5) * (TAU / 6) + (i % 3 === 1 ? 0 : (i % 3 === 0 ? 0.22 : -0.22));

/** Sunken wound in the ground: black water, violet pustules and grasping tentacles. */
export function infestationPit(): Model {
  const b = new ModelBuilder();
  const rot = glowPair(0x4a1580, 0xc668ff, 1);
  const murk = { deep: { ...rot.deep, color: 0x0e0716, glow: 0.05 }, hot: { ...rot.deep, color: 0x57209a, glow: 0.6 } };
  b.part('root').part('lip', [0, 0.2, 0], 'root').part('murk', [0, 0.1, 0], 'root').part('pusA', [0, 0.25, 0], 'root').part('pusB', [0, 0.25, 0], 'root');
  const pit = revolve([[0, 0.02], [0.62, 0.04], [0.78, 0.26], [0.86, 0.46], [1.0, 0.5], [1.16, 0.34], [1.32, 0.08], [1.34, -0.12], [0, -0.12]],
    (a, y) => squarish(a, 0.32 * step(0.5, 0, y)) * (1 + (Math.sin(a * 2 + 0.6) * 0.07 + Math.sin(a * 5) * 0.03) * step(0.6, 0.2, y)));
  const swell = blendAll(0.3, pit, ellipsoid(-0.86, 0.36, -0.78, 0.46, 0.44, 0.42), ellipsoid(0.95, 0.3, -0.5, 0.36, 0.36, 0.5), ellipsoid(0.7, 0.2, 0.92, 0.4, 0.28, 0.32));
  const hollow = ellipsoid(0, 0.55, 0.05, 0.78, 0.56, 0.74);
  b.addSculpt('root', sculpt(relief(carve(0.1, swell, hollow), 0.2, (x, y, z) => {
    const r = Math.hypot(x, z);
    return (muscle(Math.atan2(x, z) - r * 0.6, 13) - 0.5) * 0.09 * step(0.6, 0.95, r) + noise3(x * 4, y * 4, z * 4) * 0.05;
  }), {
    min: [-1.46, -0.04, -1.46], max: [1.46, 0.94, 1.46], cell: 0.058,
    paint: (x, y, z, _nx, ny) => {
      const r = Math.hypot(x, z);
      const n = noise3(x * 5, y * 5, z * 5);
      if (r < 0.8 && y < 0.42) return mix(Z.gutDark, murk.deep, step(0.36, 0.16, y + n * 0.06));
      const m = muscle(Math.atan2(x, z) - r * 0.6, 13);
      return mix(mix(Z.gutDark, mix(S.fleshDark, S.membrane, step(0.2, 1, ny + n * 0.4)), step(0.1, 0.75, m + n * 0.2)), S.fleshDark, step(0.2, 0, y));
    },
  }), {}, { skin: { part: 'lip', weight: (x, y, z) => step(0.15, 0.45, y) * step(0.6, 0.9, Math.hypot(x, z)) } });
  addRoots(b, 'root', 14, 1.1, 1.46, 0.11, 12, 0.4);
  b.addSculpt('murk', pool([0, 0.16, 0.03], 0.74, murk, 7, 26, 0.02, 4));

  const PUSTULES: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.9, 0.74, -0.74, 0.27], [-0.58, 0.68, -1.02, 0.16], [-1.18, 0.5, -0.5, 0.15], [0.98, 0.56, -0.6, 0.22], [1.12, 0.46, -0.24, 0.14], [0.78, 0.4, 0.9, 0.2],
    [0.46, 0.4, 1.08, 0.12], [-0.98, 0.4, 0.56, 0.17], [-0.76, 0.46, 0.76, 0.1], [0.72, 0.52, -0.94, 0.12],
  ];
  PUSTULES.forEach(([x, y, z, r], i) => {
    b.addSculpt(i % 2 ? 'pusB' : 'pusA', sac([x, y, z], r, rot, i * 2.3, 0.95, r > 0.18 ? 15 : 11));
  });
  // Broken plates ring the wound
  for (const [i, a] of [0.05, 0.98, 1.68, 2.62, 3.55, 4.62, 5.3].entries()) {
    const k = squarish(a, 0.32);
    b.addSculpt('lip', shell([[0, 0.54, 0.84], [0, 0.6, 1.02], [0, 0.42, 1.24 * k], [0, 0.1, 1.38 * k]], [0.12, 0.27, 0.27, 0.02],
      { arch: 0.95, steps: 9, across: 7, rings: 3, keel: 0.06, thickness: 0.055, team: i % 3 === 1 ? 0.3 : 1 }), { rot: [0, a, 0] });
    if (i % 2 === 0) b.addSculpt('lip', tusk([[0.2, 0.44, 0.96], [0.22, 0.72, 1.02], [0.2, 0.86, 0.82]], [0.07, 0.05, 0.003], { segments: 6, steps: 7, up: [0, 0, 1], rings: 4 }), { rot: [0, a, 0] });
  }
  for (let i = 0; i < ARMS.length; i++) {
    const [a, r, h, w] = ARMS[i];
    const lean = i % 2 ? 0.35 : -0.35;
    addTentacle(b, [`arm${i}`, `arm${i}b`, `arm${i}c`], [polar(a, r, 0.08), polar(a, r + 0.1, h * 0.45), polar(a + lean * 0.6, r + 0.28, h * 0.85), polar(a + lean * 1.4, r + 0.1, h * 1.02), polar(a + lean * 2.2, r - 0.08, h * 0.84)],
      [w, w * 0.8, w * 0.55, w * 0.34, w * 0.08], { parent: 'root', segments: 7, steps: 18, rings: 15, ringDepth: 0.2, paint: (u, x, y, z) => mix(mix(S.fleshDark, S.membrane, step(0, 0.4, u)), rot.hot, step(0.82, 1, u + noise3(x * 8, y * 8, z * 8) * 0.05)) });
  }
  return b.build({ height: 1.3, radius: 1.5 }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    p.lip.sx = p.lip.sz = 1 + air * 0.025;
    p.lip.sy = 1 + beat(s) * 0.07;
    p.murk.ry = -s.time * 0.18;
    p.murk.y = air * 0.02 + s.busy * 0.04;
    const g = grown(s.build, 0.05, 0.6);
    const one = g * (1 + beat(s) * 0.09 + s.busy * 0.07);
    const two = g * (1 + beat(s, 0.5) * 0.09 + s.busy * 0.07);
    p.pusA.sy = 1 + (one - 1) * 1.5; p.pusA.sx = p.pusA.sz = 1 + (one - 1) * 0.3;
    p.pusB.sy = 1 + (two - 1) * 1.5; p.pusB.sx = p.pusB.sz = 1 + (two - 1) * 0.3;
    if (g < 0.4) { p.pusA.sy = p.pusB.sy = g; }
    const pace = 1 + s.busy * 1.2;
    for (let i = 0; i < ARMS.length; i++) {
      const k = i * 1.7 + s.seed * 5;
      scale(p[`arm${i}`], grown(s.build, 0.35 + i * 0.08, 0.7 + i * 0.08));
      p[`arm${i}`].rx = Math.sin(s.time * 0.8 * pace + k) * 0.16;
      p[`arm${i}`].rz = Math.cos(s.time * 0.7 * pace + k) * 0.16;
      p[`arm${i}b`].rx = Math.sin(s.time * 1.1 * pace + k - 0.8) * 0.26;
      p[`arm${i}b`].rz = Math.cos(s.time * 1.0 * pace + k - 0.8) * 0.26;
      p[`arm${i}c`].rx = Math.sin(s.time * 1.4 * pace + k - 1.6) * 0.42;
      p[`arm${i}c`].rz = Math.cos(s.time * 1.3 * pace + k - 1.6) * 0.42;
    }
    collapse(p.root, s);
  });
}
/** Bearing, root radius, height, thickness. */
const ARMS: ReadonlyArray<readonly [number, number, number, number]> = [[2.75, 0.5, 1.28, 0.13], [-1.15, 0.52, 1.02, 0.11], [1.3, 0.5, 1.1, 0.115], [-0.25, 0.48, 0.72, 0.09]];

/** Rooted trunk that ends in one long bone claw; coils back, then lashes out along the aim. */
export function spineCrawler(): Model {
  const b = new ModelBuilder();
  b.part('root').part('turret', [0, 0.2, 0], 'root');
  const spine: Vec3[] = [[0, 0.08, 0], [0, 0.42, -0.2], [0, 0.86, -0.22], [0, 1.16, 0.02]];
  addTentacle(b, ['stalk1', 'stalk2', 'stalk3'], spine, [0.2, 0.17, 0.14, 0.12], { parent: 'turret', segments: 10, steps: 18, up: [0, 0, -1], rings: 12, ringDepth: 0.14,
    paint: (u, x, y, z) => mix(S.fleshDark, mix(S.flesh, Z.sinew, noise3(x * 12, y * 12, z * 12) * 0.5 + 0.3), step(0, 0.25, u)) });
  b.part('claw', [0, 1.14, 0.0], 'stalk3').part('hook', [0, 1.2, 0.2], 'claw');
  // Armour down the back of the stalk
  for (const [part, from, to, w] of [['stalk1', 0.04, 0.42, 0.21], ['stalk2', 0.32, 0.72, 0.19], ['stalk3', 0.62, 0.99, 0.17]] as const) {
    b.addSculpt(part, shellAlong(spine, from, to, [0.08, 0.1, 0.08], [w * 0.7, w, w * 0.8, 0.01], { arch: 1.3, up: [0, 0, -1], steps: 9, across: 8, rings: 3, keel: 0.045, thickness: 0.04, team: 1 }));
  }
  for (const [part, y, z, l] of [['stalk1', 0.42, -0.34, 0.17], ['stalk2', 0.74, -0.36, 0.2], ['stalk3', 1.02, -0.24, 0.17]] as const) {
    b.addSculpt(part, tusk([[0, y, z], [0, y + l * 0.45, z - l * 0.6], [0, y + l * 1.1, z - l * 0.7]], [0.04, 0.026, 0.002], { segments: 6, steps: 6 }));
  }
  // Knuckle and striking claw
  const knuckle = blendAll(0.08, ellipsoid(0, 1.17, 0.05, 0.15, 0.13, 0.17), mirrorX(ellipsoid(0.1, 1.15, 0.1, 0.07, 0.075, 0.11)));
  b.addSculpt('claw', sculpt(knuckle, { min: [-0.24, 0.98, -0.2], max: [0.24, 1.36, 0.3], cell: 0.028, paint: (x, y, z) => mix(S.flesh, S.chitinTeam, step(1.17, 1.21, y + noise3(x * 14, y * 14, z * 14) * 0.02)) }));
  b.addSculpt('hook', tusk([[0, 1.18, 0.1], [0, 1.3, 0.34], [0, 1.14, 0.62], [0, 0.72, 0.74]], [0.11, 0.1, 0.07, 0.003], { segments: 8, steps: 16, flat: 1.25, rings: 5, ringDepth: 0.1, paint: spikePaint(Z.boneDark, Z.boneTip, 0.15) }));
  b.addSculpt('hook', shell([[0, 1.25, 0.06], [0, 1.4, 0.3], [0, 1.3, 0.54]], [0.09, 0.12, 0.01], { arch: 1.2, steps: 8, across: 7, keel: 0.05, rings: 2, team: 0.6 }));
  for (const s of [1, -1]) {
    b.addSculpt('hook', tusk([[s * 0.1, 1.12, 0.14], [s * 0.2, 1.08, 0.32], [s * 0.1, 0.92, 0.46]], [0.045, 0.036, 0.002], { segments: 6, steps: 8, paint: spikePaint(Z.boneDark, Z.boneTip, 0.2) }));
    b.add('claw', sphere(0.032, 8), S.eyeRed, { at: [s * 0.125, 1.215, 0.17], scale: [0.8, 0.7, 1.2] });
  }
  // Grounded bulb gripping the soil with hooked roots
  const bulb = blendAll(0.12, ellipsoid(0, 0.06, 0, 0.38, 0.22, 0.38), ellipsoid(0, 0.2, 0, 0.25, 0.17, 0.25));
  b.addSculpt('root', sculpt(relief(bulb, 0.1, (x, y, z) => (muscle(Math.atan2(x, z) + y * 1.5, 11) - 0.5) * 0.045), {
    min: [-0.48, -0.02, -0.48], max: [0.48, 0.42, 0.48], cell: 0.034,
    paint: (x, y, z) => mix(Z.gutDark, mix(S.flesh, S.fleshDark, step(0.12, 0, y)), step(0.1, 0.7, muscle(Math.atan2(x, z) + y * 1.5, 11))),
  }));
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * (TAU / 6);
    const k = squarish(a, 0.3);
    const placed = { rot: [0, a, 0] as Vec3 };
    b.addSculpt('root', tusk([[0, 0.14, 0.24], [0, 0.22, 0.36], [0, 0.08, 0.46 * k], [0, -0.02, 0.5 * k]], [0.075, 0.062, 0.04, 0.01], { segments: 6, steps: 8, paint: limbPaint(0.1, 0.6) }), placed);
    b.addSculpt('root', shell([[0, 0.24, 0.2], [0, 0.27, 0.34], [0, 0.13, 0.46 * k]], [0.05, 0.095, 0.01], { arch: 1.1, steps: 6, across: 5, keel: 0.025, rings: 2, thickness: 0.025, ringDepth: 0.015, team: i % 2 ? 1 : 0.3 }), placed);
  }
  return b.build({ height: 1.4, radius: 0.55, muzzles: [{ part: 'hook', at: [0, 0.75, 0.74] }] }, (p, s) => {
    growBody(p.root, s);
    // Coil back, whip forward in the last instants before the hit, then ease up again
    const until = s.attackPeriod - s.sinceAttack;
    const lash = s.combat * (s.sinceAttack < 0.55 ? 1 - smooth(s.sinceAttack / 0.55) : until > 0 && until < 0.09 ? 1 - until / 0.09 : 0);
    const wind = s.combat * (until > 0 && until < 0.5 ? Math.sin((1 - until / 0.5) ** 1.8 * Math.PI) : 0);
    const calm = 1 - s.combat;
    const w = s.time * (1.1 + s.busy);
    p.turret.ry = s.aim * s.combat + Math.sin(w * 0.5 + s.seed * 6) * 0.5 * calm;
    p.turret.sy = 1 + breath(s) * 0.02;
    p.stalk1.rx = -0.12 * s.combat - wind * 0.25 + lash * 0.75 + Math.sin(w) * 0.06 * calm;
    p.stalk2.rx = -0.18 * s.combat - wind * 0.35 + lash * 0.55 + Math.sin(w - 0.7) * 0.08 * calm;
    p.stalk3.rx = -0.05 * s.combat - wind * 0.3 + lash * 0.35 + Math.sin(w - 1.4) * 0.09 * calm;
    p.stalk1.rz = Math.sin(w * 0.8) * 0.05 * calm;
    p.stalk2.rz = Math.sin(w * 0.8 - 0.8) * 0.07;
    p.claw.rx = 0.15 * calm + 0.25 * s.combat - lash * 0.75;
    p.hook.rx = Math.sin(w * 1.6) * 0.06 * calm - 0.35 * s.combat - wind * 0.3 - lash * 0.55;
    const g = grown(s.build, -0.15, 0.95);
    if (s.build < 1) {
      scale(p.turret, g);
      p.stalk2.rx += (1 - g) * 1.2;
      p.stalk3.rx += (1 - g) * 1.3;
    }
    if (s.death > 0) {
      const t = Math.min(1, s.death * 1.8);
      p.stalk1.rx += t * 0.7;
      p.stalk2.rx += t * 0.4;
      p.stalk3.rx += t * 0.15;
      p.claw.rx -= t * 0.35;
      p.hook.rx -= t * 0.7;
      p.stalk1.rz += t * 0.5;
    }
  });
}

/** Squat pod with a puckered launch tube; braces, swells and coughs spores skyward. */
export function sporeCrawler(): Model {
  const b = new ModelBuilder();
  const spore = glowPair(0x3c7a10, 0xc8ff5a, 1);
  b.part('root').part('pod', [0, 0.18, 0], 'root').part('neck', [0, 0.5, 0.0], 'pod').part('mouth', [0, 0.82, 0.12], 'neck').part('spores', [0, 0.78, 0.1], 'neck')
    .part('sacL', [0.24, 0.32, 0.05], 'pod').part('sacR', [-0.24, 0.32, 0.05], 'pod').part('sacB', [0, 0.36, -0.24], 'pod');
  const body = blendAll(0.13, ellipsoid(0, 0.3, 0, 0.3, 0.27, 0.32), chain([[0, 0.46, 0.0], [0, 0.66, 0.03], [0, 0.84, 0.12]], [0.21, 0.165, 0.2], 0.08), ellipsoid(0, 0.08, 0, 0.36, 0.14, 0.36));
  const bore = limb([0, 0.7, 0.05], [0, 1.0, 0.2], 0.08, 0.17);
  b.addSculpt('pod', sculpt(relief(carve(0.05, body, bore), 0.1, (x, y, z) => (muscle(Math.atan2(x, z) + y * 0.8, 11) - 0.5) * 0.05), {
    min: [-0.48, -0.02, -0.48], max: [0.48, 1.04, 0.5], cell: 0.034,
    paint: (x, y, z) => {
      const n = noise3(x * 12, y * 12, z * 12);
      if (bore(x, y, z) < 0.03) return mix(Z.gut, spore.hot, step(0.92, 0.72, y + n * 0.03));
      const m = muscle(Math.atan2(x, z) + y * 0.8, 11);
      return mix(mix(Z.gutDark, mix(S.flesh, Z.sinew, step(0.5, 0.9, y)), step(0.1, 0.7, m + n * 0.2)), S.fleshDark, step(0.12, 0, y));
    },
  }), {}, { skin: { part: 'neck', weight: (_x, y) => step(0.4, 0.7, y) } });
  // Petal lips
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.addSculpt('mouth', shell([[0, 0, 0.17], [0, 0.13, 0.235], [0, 0.25, 0.15]], [0.08, 0.105, 0.006], { up: [0, 0, 1], arch: 1, steps: 7, across: 6, keel: 0.03, rings: 2, ringDepth: 0.015, thickness: 0.03, team: i % 2 ? 0.25 : 1 }),
      { at: [Math.sin(a) * 0.0, 0.79, 0.11], rot: [0, a, 0] });
  }
  for (let i = 0; i < 5; i++) {
    const q = polar(i * 2.4, 0.03 + i * 0.018, 0.8 + (i % 2) * 0.04);
    b.addSculpt('spores', sac([q[0], q[1], q[2] + 0.1], 0.052, spore, i, 1, 8, 0.4));
  }
  b.addSculpt('sacL', sac([0.27, 0.34, 0.12], 0.15, spore, 1, 1.1, 16));
  b.addSculpt('sacR', sac([-0.27, 0.34, 0.12], 0.15, spore, 2, 1.1, 16));
  b.addSculpt('sacB', sac([0, 0.38, -0.27], 0.16, spore, 5, 1.1, 16));
  // Shoulder plates between the sacs, over splayed root legs
  for (const a of [0, 2.2, -2.2]) {
    b.addSculpt('pod', shell([[0, 0.66, 0.16], [0, 0.56, 0.31], [0, 0.32, 0.42], [0, 0.12, 0.45]], [0.1, 0.2, 0.18, 0.02], { arch: 1.1, steps: 9, across: 7, keel: 0.05, rings: 3, thickness: 0.04, team: 1 }), { rot: [0, a, 0] });
    b.addSculpt('pod', tusk([[0, 0.56, 0.32], [0, 0.72, 0.42], [0, 0.88, 0.4]], [0.042, 0.03, 0.002], { segments: 6, steps: 6 }), { rot: [0, a, 0] });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (TAU / 8);
    b.addSculpt('root', tusk([[0, 0.1, 0.26], [0, 0.2, 0.37], [0, 0.07, 0.46], [0, -0.02, 0.5 * squarish(a, 0.25)]], [0.065, 0.055, 0.035, 0.008], { segments: 6, steps: 8, paint: limbPaint(0.1, 0.55) }), { rot: [0, a, 0] });
  }
  return b.build({ height: 1.1, radius: 0.55, muzzles: [{ part: 'mouth', at: [0, 1.0, 0.16] }] }, (p, s) => {
    growBody(p.root, s);
    const air = breath(s);
    const puff = kick(s.sinceAttack, 0.45) * s.combat;
    const until = s.attackPeriod - s.sinceAttack;
    const fill = s.combat * (until > 0 && until < 0.4 ? 1 - until / 0.4 : 0);
    p.pod.ry = s.aim * s.combat + Math.sin(s.time * 0.5 + s.seed * 6) * 0.25 * (1 - s.combat);
    p.pod.sy = 1 + air * 0.025 - puff * 0.16 + fill * 0.05;
    p.pod.sx = p.pod.sz = 1 + puff * 0.09;
    p.neck.sy = 1 + fill * 0.12 - puff * 0.12;
    p.neck.sx = p.neck.sz = 1 + fill * 0.1;
    p.neck.rx = 0.15 * s.combat - puff * 0.3 + Math.sin(s.time * 1.1) * 0.05;
    const open = grown(s.build, 0.4, 0.95);
    p.mouth.sx = p.mouth.sz = open * (0.95 + air * 0.05 + 0.12 * s.combat + puff * 0.45 - fill * 0.15);
    p.mouth.sy = open * (1 - puff * 0.25);
    scale(p.spores, open * Math.max(0.05, 1 + air * 0.08 + fill * 0.35 - puff * 0.95));
    p.spores.y = fill * 0.05 + puff * 0.2;
    const g = grown(s.build, 0.1, 0.7);
    for (const [i, name] of SPORE_SACS.entries()) {
      scale(p[name], g * (1 + beat(s, i * 0.33) * 0.09 + fill * 0.16 - puff * 0.22 + s.busy * 0.05));
    }
    collapse(p.root, s);
  });
}
const SPORE_SACS = ['sacL', 'sacR', 'sacB'] as const;
