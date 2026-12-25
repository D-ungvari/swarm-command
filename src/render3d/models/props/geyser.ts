import { ModelBuilder, noise3, type Model, type Surface, type Vec3 } from '../../kit';
import { addBoulder, addFacets, addLeaf, blendColor, Facets, random, type RockPaint } from './propkit';

/** [x, z, radius of the mouth, height of its rim]: the great throat and two that only hiss. */
const VENTS: ReadonlyArray<readonly [number, number, number, number]> = [[-0.05, -0.02, 0.38, 0.48], [0.62, 0.38, 0.14, 0.24], [-0.6, 0.42, 0.12, 0.2]];
const SLAB: RockPaint = { base: 0x35383a, top: 0x6c7069, edge: 0xa7ab98, rough: 0.9 };

/**
 * Gas vent on a 3x3 footprint: a throat in a crown of slabs heaved up by the pressure, open toward the camera, and old terraces of
 * mineral crust running down from it. Only the throats glow, everything around them is dark stone with sulphur on the rims.
 */
export function geyser(): Model {
  const b = new ModelBuilder();
  b.part('mound').part('gas', [0, 0.1, 0], 'mound').part('breath', [VENTS[0][0], 0.1, VENTS[0][1]], 'mound');
  /** Terraces: the slope comes down in steps whose rims wander. */
  const height = (x: number, z: number): number => {
    let h = 0;
    for (const [vx, vz, vr, vh] of VENTS) {
      const d = Math.hypot(x - vx, z - vz) / vr;
      if (d < 1) { h = Math.max(h, vh - (1 - d ** 3) * vh * 0.95); continue; }
      const fall = (d - 1) / (vr > 0.2 ? 1.75 : 2.2) + noise3(x * 3.1, z * 3.1, 4) * 0.13;
      const t = Math.max(0, 1 - fall) * 4;
      const step = Math.floor(t);
      h = Math.max(h, (vh * (step + Math.min(1, Math.max(0, (t - step - 0.62) / 0.38)))) / 4);
    }
    const edge = Math.max(0, Math.min(1, (0.99 - Math.hypot(x, z)) * 6));
    return Math.max(0, h * edge + noise3(x * 11, z * 11, 7) * 0.012 * edge);
  };
  const paint = (x: number, z: number, y: number, slope: number): Surface => {
    let throat = 0; let rim = 0;
    for (const [vx, vz, vr] of VENTS) {
      const d = Math.hypot(x - vx, z - vz) / vr;
      throat = Math.max(throat, 1 - Math.max(0, d - 0.45) / 0.5);
      rim = Math.max(rim, 1 - Math.abs(d - 1.06) / 0.3);
    }
    const flat = blendColor(0x3a3e3c, 0x5d635b, Math.min(1, y * 1.8 + noise3(x * 4, z * 4, 5) * 0.5));
    // Steps are stained dark, the lips of the terraces pale, and sulphur has settled where the gas comes out
    let color = blendColor(flat, 0x1f2423, Math.min(1, slope * 0.55));
    color = blendColor(color, 0x9aa56a, Math.max(0, rim) * 0.75);
    color = blendColor(color, 0x0d3a22, Math.max(0, throat));
    return { color, metal: 0, rough: 0.88, glow: Math.max(0, throat - 0.5) * 0.3, detail: 4 };
  };
  const mound = new Facets();
  const rings = 13; const around = 26;
  const at = (i: number, j: number): Vec3 => {
    const a = ((j + (i % 2) * 0.5) / around) * Math.PI * 2;
    const r = (i / rings) * (0.9 + noise3(Math.sin(a) * 1.7 + 5, Math.cos(a) * 1.7, 3) * 0.1);
    const x = Math.sin(a) * r - (1 - i / rings) * 0.05; const z = Math.cos(a) * r - (1 - i / rings) * 0.04;
    return [x, height(x, z), z];
  };
  const face = (a: Vec3, c: Vec3, d: Vec3): void => {
    const steep = Math.max(a[1], c[1], d[1]) - Math.min(a[1], c[1], d[1]);
    const one = (p: Vec3): Surface => paint(p[0], p[2], p[1], steep * 14);
    mound.tri(a, c, d, one(a), one(c), one(d));
  };
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = at(i, j); const c = at(i, j + 1); const d = at(i + 1, j); const e = at(i + 1, j + 1);
      if (i % 2 === 0) { face(a, d, c); face(d, e, c); } else { face(a, d, e); face(a, e, c); }
    }
  }
  addFacets(b, 'mound', mound);
  // The crown: slabs that stand up round the throat, highest at the back, none in front
  const slabs = new Facets();
  const rnd = random(21);
  const [gx, gz, gr] = VENTS[0];
  for (let i = 0; i < 8; i++) {
    const a = -0.42 + (i / 7) * (Math.PI + 0.84) + (rnd() - 0.5) * 0.16;
    const back = Math.max(0, Math.sin(a));
    const tall = 0.13 + back * 0.17 + rnd() * 0.07;
    const r = gr * 1.2;
    addBoulder(slabs, [gx + Math.cos(a) * r, 0.34 + tall * 0.35, gz - Math.sin(a) * r], 0.1 + rnd() * 0.04, tall, 0.085 + rnd() * 0.03, i * 5 + 3, SLAB, 3);
  }
  for (const [x, z, s, seed] of [[0.42, 0.62, 0.13, 40], [-0.28, 0.72, 0.1, 44], [0.8, -0.1, 0.12, 47], [-0.82, -0.04, 0.11, 52], [0.55, -0.5, 0.15, 55], [-0.55, -0.55, 0.13, 58]] as const) {
    addBoulder(slabs, [x, 0.03, z], s, s * 0.75, s * 0.85, seed, SLAB, 3);
  }
  addFacets(b, 'mound', slabs);
  // The gas in the throats: brightest in the middle, dark against the wall
  const pools = new Facets();
  const hot: Surface = { color: 0x8cf59a, metal: 0, rough: 0.4, glow: 0.75 };
  const warm: Surface = { color: 0x35d66a, metal: 0, rough: 0.4, glow: 0.6 };
  const cool: Surface = { color: 0x118a42, metal: 0, rough: 0.5, glow: 0.6 };
  for (const [vx, vz, vr, vh] of VENTS) {
    const n = vr > 0.2 ? 12 : 7;
    const p = (k: number, r: number, y: number): Vec3 => { const a = (k / n) * Math.PI * 2; const w = vr * r * (1 + 0.12 * Math.sin(a * 3 + vx * 9)); return [vx + Math.sin(a) * w, vh * y, vz + Math.cos(a) * w]; };
    for (let i = 0; i < n; i++) {
      pools.tri([vx, vh * 0.64, vz], p(i, 0.42, 0.62), p(i + 1, 0.42, 0.62), hot, hot, hot, [0, 1, 0]);
      pools.tri(p(i, 0.42, 0.62), p(i, 0.9, 0.56), p(i + 1, 0.9, 0.56), warm, cool, cool, [0, 1, 0]);
      pools.tri(p(i, 0.42, 0.62), p(i + 1, 0.9, 0.56), p(i + 1, 0.42, 0.62), warm, cool, warm, [0, 1, 0]);
    }
  }
  addFacets(b, 'gas', pools);
  // Flames of burning gas that lick up out of the great throat
  const tongues = new Facets();
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.4;
    addLeaf(tongues, [gx + Math.sin(a) * gr * 0.35, 0.24, gz + Math.cos(a) * gr * 0.3], a + 1.2, 1.25, 0.2 + (i % 2) * 0.08, 0.08, -0.35, { root: 0x35d66a, tip: 0xb4f7a6, glow: 0.8 }, 3, 0.2, 0.3);
  }
  addFacets(b, 'breath', tongues);
  return b.build({ fit: 1.5, height: 0.6, radius: 1 }, (p, s) => {
    p.gas.y = Math.sin(s.time * 1.6 + s.seed * 6) * 0.02;
    // Pressure gathers, and lets go every few seconds
    const push = Math.max(0, Math.sin(s.time * 0.9 + s.seed * 6)) ** 3;
    p.breath.sy = 0.5 + push * 0.65 + Math.sin(s.time * 7.3) * 0.06;
    p.breath.sx = p.breath.sz = 0.85 + push * 0.2;
    p.breath.ry = s.time * 0.8;
  });
}
