import { horn, ModelBuilder, type AnimState, type Model, type PartPose, type Surface, type Vec3 } from '../../kit';
import { addFacets, addLeaf, Facets, random, type LeafPaint } from './propkit';

const BARK: Surface = { color: 0x43352b, metal: 0, rough: 0.92, detail: 4 };
const DEADWOOD: Surface = { color: 0x6b5d4e, metal: 0, rough: 0.92, detail: 4 };

/** Two slow sines out of step: enough to feel wind, cheap enough for hundreds. */
function sway(p: PartPose, s: AnimState, amount: number, rate = 1): void {
  const t = s.time * rate + s.seed * 21;
  p.rz = (Math.sin(t) + Math.sin(t * 2.3 + 1) * 0.4) * amount;
  p.rx = Math.sin(t * 0.83 + 2) * amount * 0.7;
}

/** Alien pine: whorls of drooping blade fronds, blue-green with pale new growth. */
export function treeA(): Model {
  const b = new ModelBuilder();
  b.part('root').part('crown', [0, 0.35, 0], 'root');
  b.add('root', horn([[0, -0.05, 0], [0.02, 0.6, 0.01], [-0.01, 1.3, 0], [0, 1.9, 0]], 0.095, 0.015, 6, 4), BARK);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.28 + 0.4;
    b.add('root', horn([[0, 0.16, 0], [Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, -0.03, Math.sin(a) * 0.24]], 0.045, 0.012, 4, 2), BARK);
  }
  const f = new Facets();
  const rnd = random(6);
  const tiers = 9;
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    const y = 0.4 + t * 1.36;
    const n = 8 - Math.round(t * 3);
    const length = 0.64 * (1 - t * 0.66);
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5 + (rnd() - 0.5) * 0.3) / n) * Math.PI * 2;
      const paint: LeafPaint = { root: 0x12302a, tip: rnd() > 0.35 ? 0x3f8264 : 0x5da07a };
      addLeaf(f, [0, y + rnd() * 0.05, 0], a, 0.32 + t * 0.5, length * (0.85 + rnd() * 0.3), 0.31 * (1 - t * 0.4), 1.15, paint, 2, -0.3, 0.5);
    }
  }
  for (let i = 0; i < 3; i++) addLeaf(f, [0, 1.75, 0], i * 2.1, 1.25, 0.32, 0.09, 0.3, { root: 0x2c6650, tip: 0x8cc49a }, 1, -0.2, 0.4);
  addFacets(b, 'root', f, { part: 'crown', from: 0.35, to: 1.9 });
  return b.build({ height: 2.0, radius: 0.5 }, (p, s) => sway(p.crown, s, 0.022, 1.1));
}

/** Broad jungle plant: braided stems under a parasol of big ribbed leaves, with hanging light pods. */
export function treeB(): Model {
  const b = new ModelBuilder();
  b.part('root').part('crown', [0, 0.6, 0], 'root');
  const bark: Surface = { ...BARK, color: 0x5a4a3c };
  b.add('root', horn([[0.05, -0.05, 0], [0.09, 0.45, 0.03], [-0.03, 0.95, 0], [0.02, 1.35, 0]], 0.11, 0.05, 6, 5), bark);
  b.add('root', horn([[-0.09, -0.05, 0.05], [-0.1, 0.4, -0.05], [0.05, 0.85, 0.04], [0, 1.3, 0]], 0.07, 0.035, 5, 5), bark);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.2;
    b.add('root', horn([[0, 0.26, 0], [Math.cos(a) * 0.17, 0.08, Math.sin(a) * 0.17], [Math.cos(a) * 0.36, -0.03, Math.sin(a) * 0.36]], 0.055, 0.014, 4, 2), bark);
  }
  const f = new Facets();
  const rnd = random(23);
  for (const [y, n, length, width, pitch] of [[1.24, 9, 0.88, 0.42, 0.42], [1.34, 6, 0.66, 0.34, 0.85], [0.92, 4, 0.5, 0.24, 0.5]] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + (rnd() - 0.5) * 0.4 + y) / n) * Math.PI * 2;
      addLeaf(f, [0, y, 0], a, pitch, length * (0.85 + rnd() * 0.3), width, 1.25, { root: 0x1d4420, tip: rnd() > 0.4 ? 0x5f9a3c : 0x86ac48, rough: 0.55 }, 4, 0.22, 0.55);
    }
  }
  addFacets(b, 'root', f, { part: 'crown', from: 0.6, to: 1.5 });
  const pods = new Facets();
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.7;
    const at: Vec3 = [Math.sin(a) * 0.2, 1.24, Math.cos(a) * 0.2];
    addLeaf(pods, at, a, -0.3, 0.3, 0.07, 1.0, { root: 0x6a2a50, tip: 0xff9a5a, glow: 0.7 }, 2, 0.3, 0.8);
  }
  addFacets(b, 'crown', pods);
  return b.build({ height: 1.65, radius: 0.55 }, (p, s) => sway(p.crown, s, 0.028, 0.9));
}

export function fern(): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0, 0], 'root');
  const f = new Facets();
  const rnd = random(31);
  for (let i = 0; i < 8; i++) {
    const a = ((i + rnd() * 0.5) / 8) * Math.PI * 2;
    const length = 0.4 + rnd() * 0.16;
    const pitch = 1.05 - rnd() * 0.2;
    // Frond: leaflet pairs along an arching stem
    let reach = 0; let y = 0;
    for (let k = 0; k < 5; k++) {
      const angle = pitch - k * 0.36;
      reach += Math.cos(angle) * length * 0.2; y += Math.sin(angle) * length * 0.2;
      const at: Vec3 = [Math.sin(a) * reach, y, Math.cos(a) * reach];
      const size = 0.19 * (1 - k * 0.13);
      const paint: LeafPaint = { root: 0x244a24, tip: 0x7fae4a };
      addLeaf(f, at, a + 0.95, angle * 0.4 + 0.1, size, 0.075, 0.8, paint, 1, 0.1, 0.0);
      addLeaf(f, at, a - 0.95, angle * 0.4 + 0.1, size, 0.075, 0.8, paint, 1, 0.1, 0.0);
    }
    addLeaf(f, [0, 0, 0], a, pitch, length * 1.08, 0.05, 1.8, { root: 0x3a4a24, tip: 0x9ac45a }, 3, 0.1, 0.3);
  }
  addFacets(b, 'root', f, { part: 'top', from: 0, to: 0.4 });
  return b.build({ height: 0.45, radius: 0.35 }, (p, s) => sway(p.top, s, 0.06, 1.6));
}

export function shrub(): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0, 0], 'root');
  const f = new Facets();
  const rnd = random(44);
  for (let i = 0; i < 52; i++) {
    const t = i / 52;
    const a = i * 2.4;
    const r = 0.01 + Math.sqrt(1 - t) * 0.13;
    const at: Vec3 = [Math.sin(a) * r, 0.05 + t * 0.25, Math.cos(a) * r];
    addLeaf(f, at, a + (rnd() - 0.5) * 0.6, 0.35 + t * 0.85, 0.17 + rnd() * 0.07, 0.11, 1.0, { root: 0x27401f, tip: rnd() > 0.25 ? 0x6b8c3e : 0xa4a24c }, 2, 0.25, 0.5);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + 0.4;
    b.add('root', horn([[0, -0.02, 0], [Math.cos(a) * 0.1, 0.12, Math.sin(a) * 0.1], [Math.cos(a) * 0.17, 0.27, Math.sin(a) * 0.17]], 0.018, 0.006, 4, 2), BARK);
  }
  addFacets(b, 'root', f, { part: 'top', from: 0, to: 0.4 });
  return b.build({ height: 0.42, radius: 0.35 }, (p, s) => sway(p.top, s, 0.045, 1.4));
}

/** Blasted trunk with clawing bare limbs. */
export function deadTree(): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0.4, 0], 'root');
  b.add('root', horn([[0, -0.05, 0], [0.05, 0.42, 0.02], [-0.04, 0.85, 0.04], [0.06, 1.25, -0.02], [0.02, 1.62, 0.05]], 0.12, 0.018, 7, 8), DEADWOOD);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.6;
    b.add('root', horn([[0, 0.2, 0], [Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15], [Math.cos(a + 0.3) * 0.33, -0.03, Math.sin(a + 0.3) * 0.33]], 0.055, 0.01, 5, 3), DEADWOOD);
  }
  const limbs: ReadonlyArray<readonly [Vec3, number, number, number]> = [
    [[0.02, 0.6, 0.03], 0.4, 0.55, 0.045], [[-0.03, 0.82, 0.04], 2.7, 0.6, 0.042], [[0.02, 1.02, 0.02], 4.6, 0.46, 0.034], [[0.05, 1.2, 0], 1.4, 0.36, 0.026], [[0.04, 1.36, 0], 3.5, 0.26, 0.02],
  ];
  for (const [at, a, length, r] of limbs) {
    const x = Math.sin(a); const z = Math.cos(a);
    const elbow: Vec3 = [at[0] + x * length * 0.55, at[1] + length * 0.18, at[2] + z * length * 0.55];
    b.add('top', horn([at, elbow, [at[0] + x * length * 0.75, at[1] + length * 0.62, at[2] + z * length * 0.8]], r, 0.006, 5, 5), DEADWOOD);
    b.add('top', horn([elbow, [elbow[0] + x * length * 0.3 + z * 0.08, elbow[1] + 0.03, elbow[2] + z * length * 0.3 - x * 0.08], [elbow[0] + x * length * 0.5 + z * 0.13, elbow[1] + length * 0.22, elbow[2] + z * length * 0.45 - x * 0.13]], r * 0.55, 0.004, 4, 3), DEADWOOD);
  }
  return b.build({ height: 1.6, radius: 0.4 }, (p, s) => sway(p.top, s, 0.008, 1.3));
}

/** Under 120 triangles: placed by the hundred. */
export function grassTuft(): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0, 0], 'root');
  const f = new Facets();
  const rnd = random(52);
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4;
    const r = 0.01 + (i / 28) * 0.08;
    addLeaf(f, [Math.sin(a) * r, 0, Math.cos(a) * r], a + rnd(), 1.45 - (i / 28) * 0.6, 0.14 + rnd() * 0.13, 0.034, 0.7, { root: 0x33421f, tip: rnd() > 0.3 ? 0x8a9a4a : 0xb8ae62 }, 1, 0.3, 0);
  }
  addFacets(b, 'root', f, { part: 'top', from: 0, to: 0.25 });
  return b.build({ height: 0.25, radius: 0.16 }, (p, s) => sway(p.top, s, 0.1, 2));
}
