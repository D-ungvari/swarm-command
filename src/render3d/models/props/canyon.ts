import { ModelBuilder, type Model, type Vec3 } from '../../kit';
import { sway, tuft, type Leafage, blade } from './foliage';
import { addBoulder, addFacets, boulderPlanes, Facets, random, type Plane } from './propkit';
import { addRock, scatter, shear, weather, type StoneLook } from './stone';

/** Canyon: sandstone the wind has sawn into layers. Hard beds stand out, soft ones are eaten away, dust lies on top. */

const SAND: StoneLook = {
  dark: 0x47281b, light: 0x7d4f37, soil: 0x55341f, cover: 0x6d4730, coverLight: 0x84593c, covered: 0.32, wear: 0.4,
  bands: { colors: [0x663a26, 0x82573d, 0x522f20, 0x895f45, 0x6e4330], per: 8, tilt: 0, strength: 0.6 },
};

const PAINT = weather(SAND, 2);

/**
 * Stack of beds, each a flat slab with its own outline. Hard beds jut out over the soft ones between them.
 * `width` says how far the stack reaches at a height of 0..1.
 */
function beds(f: Facets, cx: number, cz: number, rx: number, rz: number, height: number, count: number, seed: number, width: (t: number) => number): void {
  const rnd = random(seed);
  let y = -0.04;
  const turn = rnd() * 6;
  for (let i = 0; i < count; i++) {
    const soft = i % 2 === 1;
    const h = (height / count) * (soft ? 0.7 : 1.3) * (0.8 + rnd() * 0.4);
    const w = width((y + h * 0.5) / height) * (soft ? 0.86 : 1);
    const planes: Plane[] = [[0, -1, 0, -y + 0.02], [(rnd() - 0.5) * 0.08, 1, (rnd() - 0.5) * 0.08, y + h]];
    const x = cx + (rnd() - 0.5) * 0.05; const z = cz + (rnd() - 0.5) * 0.05;
    const sides = soft ? 6 : 7;
    for (let k = 0; k < sides; k++) {
      const a = turn + ((k + rnd() * 0.5) / sides) * 6.283;
      const n: Vec3 = [Math.sin(a), soft ? -0.15 : 0.12, Math.cos(a)];
      const l = Math.hypot(...n);
      const r = Math.hypot(Math.sin(a) * rx, Math.cos(a) * rz) * w * (0.9 + rnd() * 0.16);
      planes.push([n[0] / l, n[1] / l, n[2] / l, (r + n[0] * x + n[1] * (y + h * 0.5) + n[2] * z) / l]);
    }
    addRock(f, planes, PAINT, seed + i, { chips: soft ? 0 : 0.25, depth: h * 0.35, bevel: 0.014, grain: 0.4 });
    y += h * 0.97;
  }
}

function chips(b: ModelBuilder, n: number, from: number, to: number, seed: number): void {
  const f = new Facets();
  for (const [x, z, k] of scatter(n, from, to, seed)) addBoulder(f, [x, 0, z], 0.07 + k * 0.06, 0.03 + k * 0.025, 0.05 + k * 0.05, seed + k * 90, { base: 0x573422, top: 0x8a6147 }, 3, 0);
  addFacets(b, 'all', f);
}

export function sandstone(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  beds(f, -0.08, -0.08, 0.66, 0.5, 0.86, 6, 5, (t) => 1 - t * t * 0.42);
  beds(f, 0.5, 0.28, 0.34, 0.3, 0.32, 3, 12, (t) => 1 - t * 0.25);
  addRock(f, boulderPlanes([-0.56, 0.03, 0.4], 0.22, 0.13, 0.19, 16, 5), PAINT, 16);
  addFacets(b, 'all', f);
  chips(b, 8, 0.6, 0.95, 4);
  return b.build({ height: 0.88, radius: 0.75 });
}

/** Cap of hard rock on a worn neck. */
export function hoodoo(): Model {
  const b = new ModelBuilder();
  b.part('all');
  const f = new Facets();
  beds(f, 0, 0, 0.46, 0.42, 1.0, 7, 21, (t) => 0.42 + 0.58 * (1 - Math.min(1, t * 1.5)) ** 1.5 + Math.max(0, t - 0.75) * 0.5);
  addRock(f, shear(boulderPlanes([0.03, 1.1, 0], 0.46, 0.17, 0.38, 7, 6), 0, 0, 0.08), PAINT, 7, { depth: 0.05 });
  beds(f, 0.5, 0.26, 0.26, 0.24, 0.42, 3, 33, (t) => 1 - t * 0.55);
  addRock(f, boulderPlanes([0.5, 0.45, 0.26], 0.22, 0.09, 0.19, 14, 5), PAINT, 14, { depth: 0.03 });
  addFacets(b, 'all', f);
  chips(b, 6, 0.5, 0.8, 9);
  return b.build({ height: 1.27, radius: 0.55 });
}

const TWIG: Leafage = { deep: 0x3a2a1f, mid: 0x5c4634, tip: 0x84694c, rough: 0.95 };

/** Dry thorn: a low tangle of bent twigs, more air than bush. */
export function thornBush(): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0, 0], 'root');
  const f = new Facets();
  const rnd = random(8);
  for (let i = 0; i < 20; i++) {
    const yaw = i * 2.39996 + rnd();
    const pitch = 0.45 + rnd() * 0.85;
    const length = 0.24 + rnd() * 0.18;
    blade(f, [Math.sin(yaw) * 0.04, 0, Math.cos(yaw) * 0.04], yaw, pitch, length, 0.022, -0.5 - rnd() * 0.5, TWIG, 2, 0.75 + rnd() * 0.4);
    for (let k = 0; k < 3; k++) {
      const t = 0.4 + k * 0.24;
      const at: Vec3 = [Math.sin(yaw) * (0.04 + Math.cos(pitch) * length * t), Math.sin(pitch) * length * t * 1.08, Math.cos(yaw) * (0.04 + Math.cos(pitch) * length * t)];
      blade(f, at, yaw + (k % 2 ? 1 : -1) * (0.8 + rnd() * 0.5), 0.5 + rnd() * 0.5, 0.1 + rnd() * 0.08, 0.016, -0.4, TWIG, 1, 0.9 + rnd() * 0.4);
    }
  }
  addFacets(b, 'root', f, { part: 'top', from: 0, to: 0.4 });
  return b.build({ height: 0.36, radius: 0.3 }, (p, s) => sway(p.top, s, 0.03, 2.3));
}

export const strawGrass = (): Model => tuft(23, {
  blades: 38, radius: 0.24, height: 0.26, width: 0.032, spread: 0.85, look: { deep: 0x5f4830, mid: 0x7c6240, tip: 0x7d6645, rough: 0.9 }, sway: 0.09,
});
