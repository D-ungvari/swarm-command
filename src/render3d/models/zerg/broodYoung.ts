import { SphereGeometry } from 'three';
import { clamp01, noise3, S, smooth, sphere, tint, type Model, type Sculpt, type Surface, type Vec3 } from '../../kit';
import { skeleton, stubSculpt } from '../../kit/skeleton';
import { FlyerBuilder, mixSurface, segment, tube } from './flyerKit';
import { bump, HIDE, hornPaint, patch, spike } from './flyerParts';

/** The young of a Brood Lord, rolled up: what sits in its nests and what it throws. Horned mantle and blades are the grown Broodling's. */

const MANTLE = tint(S.chitinTeam, 0xe0a898, { team: 0.95, rough: 0.42 });
const MANTLE_DEEP = tint(S.chitinTeam, 0x74484a, { team: 0.9, rough: 0.48 });
const MUSCLE = tint(S.flesh, 0x5e3030, { team: 0.4, rough: 0.4 });

export interface Young { body: Sculpt[]; blade: Sculpt; eye: Surface }

/** About 0.17 tiles in radius around the origin, head towards +Z. `blade` is the left one, folded over the face. */
export function youngShapes(): Young {
  // Back rolled over, the tail tucked in under the belly
  const trunk = tube([[0, -0.045, 0.12], [0, 0.0, 0.08], [0, 0.035, -0.03], [0, -0.005, -0.13], [0, -0.09, -0.12], [0, -0.11, -0.03]], {
    steps: 26, around: 10, wide: (t) => 1.35 - 0.5 * t,
    radius: (t, a) => (0.03 + 0.07 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) ** 0.7 * (1 - t * 0.4)) * (1 + (a < 1.4 ? 0.2 * segment(t, 6) : 0)) * (t > 0.97 ? 0.15 : 1),
    paint: (t, a) => {
      if (t > 0.86) return hornPaint(0.5 + (t - 0.86) * 4, a);
      const f = segment(t, 6);
      return a < 1.4 ? mixSurface(mixSurface(HIDE.shellDeep, HIDE.shell, f * 1.4), HIDE.shellRim, (f - 0.7) * 2.6) : MUSCLE;
    },
  });
  // Mantle: one broad plate over the front half, its corners swept back into horns
  const mantle = patch({
    grid: [14, 6], thickness: 0.018, out: [0, 1, 0.3], rim: mixSurface(MANTLE_DEEP, HIDE.shellRim, 0.75), inside: HIDE.shellDeep,
    point: (u, v) => {
      const x = u * 2 - 1;
      const a = Math.abs(x);
      const z = 0.175 - 0.12 * a ** 1.8 - v * 0.27 * (1 - 0.5 * a ** 1.6);
      return [x * 0.175 * (1 - 0.06 * v), 0.155 - 0.11 * a ** 2.2 - 0.095 * (1 - v) ** 2.2 + 0.014 * bump(x, 0, 0.12) - 0.004 * v, z];
    },
    paint: (u, v) => {
      const a = Math.abs(u * 2 - 1);
      const cord = bump(Math.sin((v + a * 0.4) * 13), 1, 0.7) * 0.4;
      return mixSurface(mixSurface(MANTLE, MANTLE_DEEP, cord + clamp01((v - 0.8) * 2) + noise3(u * 8, v * 4, 2) * 0.3), HIDE.shellRim, (a - 0.86) * 5);
    },
  });
  const horn = (m: number): Sculpt => spike([[0.15 * m, 0.045, 0.02], [0.2 * m, 0.035, -0.03], [0.205 * m, 0.02, -0.12]], 0.03, { around: 6, steps: 6 });
  const legs = [1, -1].flatMap((m) => [-0.01, -0.075].map((z, i): Sculpt => spike([[0.07 * m, -0.02, z], [0.135 * m, -0.05, z + 0.015], [0.1 * m, -0.115, z + 0.03 + i * 0.02]], 0.022, { around: 5, steps: 5 })));
  const blade = tube([[0.11, 0.03, 0.06], [0.185, 0.045, 0.13], [0.15, 0.02, 0.215], [0.02, -0.03, 0.235]], {
    steps: 13, around: 7, wide: 0.62,
    radius: (t) => 0.036 * (t < 0.3 ? 0.75 + t : 1.05 * (1 - (t - 0.3) / 0.7) ** 0.7) + 0.001,
    paint: (t, a) => (t < 0.28 ? mixSurface(HIDE.shellDeep, HIDE.shell, t * 3) : mixSurface(hornPaint(0.5 + t * 0.6, a), HIDE.hornTip, t)),
  });
  return { body: [trunk, mantle, horn(1), horn(-1), ...legs], blade, eye: tint(S.eye, 0xffa52e, { glow: 1.1 }) };
}

/** Taut egg or caul: seams in `deep`, `skin` over the flanks, light coming through the crown. +Y points out of the flesh. */
export function blister(r: Vec3, seed: number, detail: number, deep: Surface, skin: Surface, lit: Surface): Sculpt {
  if (skeleton.on) return stubSculpt();
  const geometry = new SphereGeometry(1, detail, Math.max(6, Math.round(detail * 0.7)));
  const p = geometry.getAttribute('position');
  const surfaces: Surface[] = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const vein = clamp01(1 - Math.abs(noise3(x * 2.4 + seed, y * 2.4, z * 2.4)) * 5);
    const light = y * 0.75 + 0.3 + noise3(x * 2.5 + seed, y * 2.5, z * 2.5 + seed) * 0.25 - vein * 0.35;
    surfaces.push(light < 0.45 ? mixSurface(deep, skin, light / 0.45) : mixSurface(skin, lit, (light - 0.45) * 2));
  }
  geometry.scale(...r);
  geometry.computeVertexNormals();
  return { geometry, surfaces, occlusion: new Float32Array(p.count).fill(1) };
}

/** Where the blades hinge, and the eyes under the mantle. */
export const SHOULDER: Vec3 = [0.11, 0.03, 0.06];
export const EYES: ReadonlyArray<Vec3> = [[0.05, 0.035, 0.16], [0.085, 0.03, 0.135]];

/**
 * A young one in flight, rolled up around the origin so that it can be turned any way. `alt` 0 = rolled up, 1 = legs and blades
 * thrown wide to land. Same shape and size as the ones in the nests, so the eye can follow it from there to its prey.
 */
export function thrownBrood(): Model {
  const b = new FlyerBuilder();
  b.part('body', [0, 0, 0]).part('bladeL', SHOULDER, 'body').part('bladeR', [-SHOULDER[0], SHOULDER[1], SHOULDER[2]], 'body');
  const { body, blade, eye } = youngShapes();
  for (const shape of body) b.addSculpt('body', shape);
  b.addSculpt('bladeL', blade).addSculpt('bladeR', blade, { scale: [-1, 1, 1] });
  for (const at of EYES) b.add('body', sphere(0.014, 6), eye, { at }, true);
  return b.build({ height: 0.3, radius: 0.2 }, (p, s) => {
    const open = smooth(s.alt);
    p.bladeL.ry = open * 1.15 + Math.sin(s.time * 31 + s.seed * 9) * 0.06;
    p.bladeR.ry = -p.bladeL.ry;
    p.bladeL.rx = p.bladeR.rx = -open * 0.7;
    p.body.sz = 1.12 - open * 0.12;
    p.body.sx = p.body.sy = 0.95 + open * 0.05;
  });
}
