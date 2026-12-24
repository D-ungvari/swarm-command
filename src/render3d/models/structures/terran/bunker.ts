import { type BufferGeometry } from 'three';
import { block, clamp01, cylinder, Detail, horn, lathe, lerp, ModelBuilder, plate, recoil, S, smooth, sphere, TAU, tint, type Model, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';
import { around, CORNERS, cut, SIDES, skin, Slope, tile } from './depotShapes';
import { blink, bolts, chip, hazard, loft, radial, Rig, rod, T } from './parts';

const RUBBER = tint(S.rubber, 0x1d1e22, { rough: 0.75 });
const GLOW = tint(S.lightWarm, 0xffc648, { glow: 1.25 });
const CANVAS = tint(S.concrete, 0x8d7c58, { rough: 0.95, detail: Detail.Stone });
const ORANGE = tint(S.hazard, 0xc8741c, { metal: 0.3, rough: 0.5, wear: 0.28 });
const DIAGONAL = Math.PI / 4;
/** Corner cut that makes a square of width 1 a regular octagon. */
const OCTAGON = 0.2929;

/** Octagonal prism from [y, width] steps. */
const drum = (steps: ReadonlyArray<readonly [number, number]>) => loft(steps.map(([y, w]) => [y, w, w, w * OCTAGON] as const));

/** Solid with a side profile in (z, y), extruded across local X. */
const profile = (points: ReadonlyArray<readonly [number, number]>, width: number, bevel = 0.02) =>
  plate(points.map(([z, y]) => [-z, y] as const), width, bevel).rotateY(Math.PI / 2);

/** Radius at which rifles rest on the sill, and how far they are drawn in while nobody mans them. */
const SILL = 0.86;
const DRAWN_IN = 0.26;
/** Rifles stand this far left and right of the middle of a side. */
const RIFLE = 0.23;

/** Places the periscope likes to look at, one after the other. */
const lookout = (n: number): number => Math.sin(n * 12.9898) * 2.5;

/**
 * Low armoured strongpoint: sloped square skirt, four corner buttresses and a faceted dome over a firing slit.
 * `busy` = 1 means manned: shutters up, slit lit, rifles out on all sides. While `busy` changes, the door stands open.
 */
export function bunker(): Model {
  const b = new ModelBuilder();
  b.part('body').part('shutter', [0, 0.685, 0]).part('scope', [0.2, 1.05, -0.2]).part('lamps').part('doorL').part('doorR').part('signal');
  for (let i = 0; i < 4; i++) b.part(`rifles${i}`, [Math.sin((i * TAU) / 4) * SILL, 0.62, Math.cos((i * TAU) / 4) * SILL]);
  const r = new Rig(b, 'body');

  // Foundation and the dark sloped hull everything hangs on
  r.add(loft([[0, 2.74, 2.74, 0.46], [0.05, 2.74, 2.74, 0.46], [0.085, 2.66, 2.66, 0.44]]), S.gunmetal);
  r.add(loft([[0.07, 2.36, 2.36, 0.5], [0.46, 1.96, 1.96, 0.5]]), S.frame);
  r.add(drum([[0.42, 2.06], [0.485, 2.06], [0.505, 2.0]]), S.gunmetal);
  crewRoom(r);
  casemate(r);
  dome(r);
  face(r, true);
  around(b, 'body', [1, 2, 3], (f) => face(f, false));
  around(b, 'body', CORNERS, (f) => { corner(f); buttress(f); });
  roofGear(r);

  sandbags(r);

  const muzzles: { part: string; at: Vec3 }[] = [];
  radial(4, 0, (a, i) => {
    for (const x of [-RIFLE, RIFLE]) {
      muzzles.push({ part: `rifles${i}`, at: [Math.cos(a) * x + Math.sin(a) * 1.12, 0.62, -Math.sin(a) * x + Math.cos(a) * 1.12] });
    }
  });
  return b.build({ height: 1.3, radius: 1.45, muzzles }, (p, s) => {
    const { time, seed } = s;
    const manned = Math.max(s.busy, s.combat);
    const open = smooth(manned / 0.55);
    p.shutter.sy = 1 - 0.94 * open;
    p.shutter.sx = p.shutter.sz = 1 - 0.07 * open;
    p.signal.y = -0.03 * (1 - open);
    const out = smooth((manned - 0.4) / 0.6);
    const shot = recoil(s, 0.2);
    for (let i = 0; i < 4; i++) {
      const rifles = p[RIFLES[i]];
      const side = (i * TAU) / 4;
      const off = Math.atan2(Math.sin(s.aim - side), Math.cos(s.aim - side));
      const facing = clamp01(1.5 - Math.abs(off)) * s.combat;
      const back = DRAWN_IN * (1 - out) + 0.1 * shot * facing;
      rifles.x = -Math.sin(side) * back;
      rifles.z = -Math.cos(side) * back;
      // Each side watches its own ground until there is something to shoot at
      rifles.ry = lerp(Math.sin(time * (0.5 + i * 0.07) + seed * 30 + i * 2) * 0.13, Math.max(-0.3, Math.min(0.3, off)), facing) * out;
    }
    // The door only stands open while somebody climbs in or out
    const door = 0.23 * smooth(4 * s.busy * (1 - s.busy));
    p.doorL.x = -door;
    p.doorR.x = door;
    // Look, hold, look elsewhere; onto the enemy once there is one
    const k = time * (0.24 + seed * 0.08) + seed * 50;
    const n = Math.floor(k);
    const look = lerp(lookout(n), lookout(n + 1), smooth((k - n) * 4.5)) + Math.sin(time * 0.9) * 0.05;
    p.scope.ry = lerp(look, s.aim, smooth(s.combat));
    p.scope.y = -0.05 * (1 - open);
    p.lamps.y = blink(time, 1.8 + seed * 0.6, 0.4, seed * 7) ? 0 : -0.04;
  });
}

const RIFLES = ['rifles0', 'rifles1', 'rifles2', 'rifles3'] as const;

/** Filled canvas sack: a pillow with flat sides that sags at the ends. */
function sack(w: number, h: number, d: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const geometry = sphere(1, 9);
  const at = geometry.getAttribute('position');
  const puff = (v: number, power: number): number => Math.sign(v) * Math.abs(v) ** power;
  for (let i = 0; i < at.count; i++) {
    const x = puff(at.getX(i), 0.55);
    const z = puff(at.getZ(i), 0.65);
    at.setXYZ(i, (x * w) / 2, ((puff(at.getY(i), 0.75) * h) / 2) * (1 - 0.25 * x * x), (z * d) / 2);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Sacks along the parapet under the rifles, and a low wall on both sides of the entrance. */
function sandbags(r: Rig): void {
  const jitter = (n: number): number => Math.sin(n * 78.233) * 0.5;
  let n = 0;
  const lay = (f: Rig, x: number, y: number, z: number, w: number): void => {
    n++;
    f.add(sack(w, 0.085 + jitter(n) * 0.012, 0.125), CANVAS, [x + jitter(n + 7) * 0.012, y, z + jitter(n + 3) * 0.014], [jitter(n + 5) * 0.1, jitter(n) * 0.2, jitter(n + 9) * 0.08]);
  };
  around(r.b, 'body', SIDES, (f) => {
    for (const x of [-0.42, -0.25, -0.08, 0.09, 0.26, 0.42]) lay(f, x, 0.553, 1.035, 0.185);
  });
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) lay(r, s * (0.52 + i * 0.185), 0.042, 1.44 - i * i * 0.006, 0.205);
    for (let i = 0; i < 3; i++) lay(r, s * (0.61 + i * 0.185), 0.112, 1.435 - i * i * 0.006, 0.2);
    lay(r, s * 0.79, 0.18, 1.425, 0.2);
  }
}

/** Only seen while the bunker is being built: deck, pillars, ladder to the hatch and ammunition. */
function crewRoom(r: Rig): void {
  r.add(drum([[0.54, 1.7], [0.566, 1.7]]), S.steel);
  const pillar = block(0.07, 0.24, 0.07, { bevel: 0.012 });
  radial(8, Math.PI / 8, (a) => r.frame([0, 0, 0], a).add(pillar, S.gunmetal, [0, 0.68, 0.6]));
  for (const x of [-0.09, 0.09]) r.add(block(0.03, 0.36, 0.03, { bevel: 0.005 }), S.hazard, [x, 0.74, 0]);
  for (let i = 0; i < 3; i++) r.add(chip(0.18, 0.02, 0.02), S.hazard, [0, 0.62 + i * 0.1, 0]);
  const crate = block(0.22, 0.13, 0.16, { bevel: 0.016 });
  for (const [x, z] of [[-0.36, 0.14], [-0.34, -0.16], [0.36, -0.08], [0.14, -0.38]] as const) {
    r.add(crate, S.armorDark, [x, 0.63, z], [0, x * 2, 0]);
    r.add(chip(0.23, 0.02, 0.17), S.hazard, [x, 0.66, z], [0, x * 2, 0]);
  }
}

/** Firing gallery: sill, warm slit all the way round, mullions and rifle barrels on their rests. */
function casemate(r: Rig): void {
  shutters(r.on('shutter'));
  r.add(drum([[0.49, 1.94], [0.535, 1.92], [0.56, 1.86]]), T.pale);
  r.add(drum([[0.55, 1.78], [0.69, 1.58]]), GLOW);
  // Armoured slat that halves the slit
  r.add(drum([[0.613, 1.71], [0.618, 1.725], [0.634, 1.705], [0.638, 1.67]]), S.gunmetal);
  around(r.b, 'body', SIDES, (f) => {
    for (const x of [-RIFLE, RIFLE]) rifleman(f.on('rifles'), x);
    for (const x of [-0.37, 0, 0.37]) f.add(block(0.04, 0.17, 0.05, { bevel: 0.01 }), S.gunmetal, [x, 0.62, 0.84], [-0.62, 0, 0]);
    for (const x of [-0.44, -0.3, -0.1, 0.1, 0.3, 0.44]) f.add(rod(0.013, 0.014, 6), S.gunmetal, [x * 0.8, 0.53, 0.966], [Math.PI / 2, 0, 0]);
  }, (part, turn) => (part === 'rifles' ? RIFLES[turn] : part));
}

/** Roller shutter in front of the slit, with a peephole on every facet. Modelled shut. */
function shutters(r: Rig): void {
  r.add(drum([[0.552, 1.855], [0.56, 1.865], [0.664, 1.735], [0.672, 1.7]]), S.steel);
  radial(8, 0, (a, i) => {
    const slope = new Slope(r.frame([0, 0, 0], a), [0, 0.612, 0.901], Math.PI / 2 - Math.atan2(0.065, 0.104));
    slope.add(chip(0.66, 0.012, 0.014), S.gunmetal, [0, 0.003, 0.034]);
    slope.add(chip(0.6, 0.012, 0.012), S.gunmetal, [0, 0.003, -0.036]);
    if (i % 2) return;
    slope.add(chip(0.3, 0.012, 0.034), S.frame, [0, 0.005, 0]);
    slope.add(chip(0.26, 0.012, 0.012), GLOW, [0, 0.008, 0]);
    slope.add(block(0.07, 0.03, 0.09, { bevel: 0.008 }), S.hazard, [0.25, 0.006, 0], 0, true);
  });
}

/** Helmet, shoulders and rifle of somebody behind the sill, looking along local +Z. */
function rifleman(f: Rig, x: number): void {
  f.add(cylinder(0.024, 0.024, 0.2, 8, 0.004), S.gunmetal, [x, 0.62, 0.98], [Math.PI / 2, 0, 0]);
  f.add(cylinder(0.036, 0.036, 0.075, 8, 0.008), S.steel, [x, 0.62, 1.085], [Math.PI / 2, 0, 0]);
  f.add(block(0.06, 0.07, 0.17, { bevel: 0.012 }), S.gunmetal, [x, 0.622, 0.86]);
  f.add(block(0.026, 0.026, 0.09, { bevel: 0.006 }), S.steel, [x, 0.667, 0.87]);
  f.add(sphere(0.055, 10), S.armor, [x - 0.02, 0.658, 0.79]);
  f.add(chip(0.06, 0.02, 0.02), S.visor, [x - 0.02, 0.652, 0.838]);
}

/** Faceted roof of overlapping steel petals. */
function dome(r: Rig): void {
  r.add(drum([[0.665, 1.62], [0.695, 1.72], [0.745, 1.72], [0.775, 1.64]]), S.gunmetal);
  r.add(drum([[0.76, 1.6], [0.9, 1.18], [0.975, 0.76]]), S.frame);
  const T8 = Math.tan(Math.PI / 8);
  /** Trapezoid plate between two (radius, height) edges, `h` thick. */
  const petal = (f: Rig, z0: number, y0: number, z1: number, y1: number, h: number, surface: Surface, gap = 0.012): void => {
    const length = Math.hypot(z0 - z1, y1 - y0);
    const nz = (y1 - y0) / length;
    const ny = (z0 - z1) / length;
    const ring = (lift: number, shrink: number): Vec3[] => {
      const t = shrink / length;
      const za = z0 + (z1 - z0) * t; const ya = y0 + (y1 - y0) * t;
      const zb = z1 + (z0 - z1) * t; const yb = y1 + (y0 - y1) * t;
      const wa = z0 * T8 - gap - shrink; const wb = z1 * T8 - gap - shrink;
      return [[-wa, ya + ny * lift, za + nz * lift], [wa, ya + ny * lift, za + nz * lift], [wb, yb + ny * lift, zb + nz * lift], [-wb, yb + ny * lift, zb + nz * lift]];
    };
    f.add(skin([ring(0, 0), ring(h - 0.012, 0), ring(h, 0.014)], 0.03), surface);
  };
  radial(8, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    const straight = i % 2 === 0;
    petal(f, 0.84, 0.76, 0.6, 0.905, 0.045, straight ? S.hull : S.steel);
    petal(f, 0.625, 0.9, 0.385, 0.985, 0.045, straight ? S.steel : S.hull);
    const low = new Slope(f, [0, 0.8325, 0.72], Math.atan2(0.145, 0.24));
    const high = new Slope(f, [0, 0.9425, 0.505], Math.atan2(0.085, 0.24));
    const top = 0.045;
    // Rivet rows along the brim, a weld seam between the tiers
    low.rivets([[-0.26, 0.105], [-0.13, 0.115], [0, 0.115], [0.13, 0.115], [0.26, 0.105]], S.gunmetal, top);
    high.add(chip(0.36, 0.008, 0.012), S.gunmetal, [0, top, 0.075]);
    if (!straight) {
      low.add(tile([[-0.27, 0.07], [-0.2, -0.09], [-0.13, -0.09], [-0.17, 0.07]], 0.02, 0.006), S.armorDark, [0, top, 0], 0, true);
      return;
    }
    if (i === 0) {
      low.stencil([-0.13, top + 0.004, 0.0], '04', 0.13);
      low.add(chip(0.22, 0.008, 0.014), T.mark, [-0.13, top + 0.002, 0.084]);
      low.louvre([0.13, top, 0], 0.17, 0.13, 3, S.gunmetal, ORANGE);
    } else if (i === 4) {
      low.louvre([0, top, 0], 0.32, 0.13, 4, S.gunmetal, ORANGE);
    } else {
      low.add(tile(cut(0.34, 0.13, 0.03), 0.024, 0.008), S.armor, [0, top + 0.004, 0]);
      low.add(chip(0.22, 0.01, 0.022), S.gunmetal, [0, top + 0.016, -0.03]);
      low.rivets([[-0.14, 0.04], [0.14, 0.04]], T.pale, top + 0.012, 0.011);
      low.triangle([0, top + 0.017, 0.028], 0.05, ORANGE);
    }
    // Bolted appliqué plate and handhold on the upper tier
    high.add(tile([[-0.12, 0.05], [-0.09, -0.07], [0.09, -0.07], [0.12, 0.05]], 0.022, 0.007), i % 4 === 0 ? S.armor : S.gunmetal, [0, top + 0.004, -0.02]);
    high.rivets([[-0.09, 0.02], [0.09, 0.02], [-0.07, -0.07], [0.07, -0.07]], T.pale, top + 0.012, 0.009);
    high.add(chip(0.1, 0.03, 0.012), S.hazard, [0, top + 0.026, -0.025]);
    high.add(chip(0.076, 0.022, 0.016), S.gunmetal, [0, top + 0.02, -0.025]);
  });
}

/** One sloped side between two chunky cheeks: ribbed shutter, or the entrance at the front. */
function face(f: Rig, entrance: boolean): void {
  // Cheeks with a team stripe and a lamp slot
  const cheek: [number, number][] = [[1.38, 0.03], [1.4, 0.13], [1.375, 0.27], [1.3, 0.4], [1.1, 0.545], [0.93, 0.545], [0.93, 0.03]];
  f.add(profile(cheek, 0.16, 0.024), T.pale, [0.57, 0, 0], [0, 0, 0], true);
  f.add(profile([[1.412, 0.16], [1.394, 0.28], [1.312, 0.42], [1.27, 0.4], [1.35, 0.27], [1.37, 0.16]], 0.07, 0.01), S.armor, [0.57, 0, 0], [0, 0, 0], true);
  f.add(block(0.08, 0.02, 0.12, { bevel: 0.008 }), S.gunmetal, [0.57, 0.503, 1.19], [0.63, 0, 0], true);
  f.add(rod(0.016, 0.014, 6), S.gunmetal, [0.57, 0.08, 1.4], [Math.PI / 2, 0, 0], true);
  // Header beam under the gallery
  f.add(profile([[1.12, 0.41], [1.13, 0.47], [1.08, 0.52], [0.95, 0.52], [0.95, 0.41]], 0.98, 0.012), S.gunmetal);
  // Slope of the hull behind shutter or door runs from (1.32, 0.1) to (1.1, 0.42)
  if (entrance) {
    f.add(chip(0.94, 0.34, 0.02), T.black, [0, 0.25, 1.13], [-0.35, 0, 0]);
    f.add(chip(0.56, 0.3, 0.02), tint(GLOW, 0xffa540, { glow: 0.6 }), [0, 0.25, 1.145], [-0.35, 0, 0]);
    // Jambs and lintel
    f.add(profile([[1.37, 0.06], [1.34, 0.3], [1.2, 0.47], [1.05, 0.47], [1.05, 0.06]], 0.09, 0.016), S.armor, [0.36, 0, 0], [0, 0, 0], true);
    f.add(block(0.66, 0.09, 0.2, { bevel: 0.022, taper: [0.94, 0.7], shear: [0, -0.03] }), S.armor, [0, 0.46, 1.17], [0.35, 0, 0]);
    f.add(chip(0.26, 0.03, 0.02), T.windowBlue, [0, 0.462, 1.28], [0.35, 0, 0]);
    // Double door leaning with the wall
    for (const s of [1, -1]) {
      const door = f.on(s > 0 ? 'doorR' : 'doorL');
      door.add(block(0.29, 0.34, 0.04, { bevel: 0.012 }), S.steel, [s * 0.15, 0.24, 1.2], [-0.35, 0, 0]);
      door.add(block(0.2, 0.09, 0.03, { bevel: 0.01 }), S.gunmetal, [s * 0.15, 0.31, 1.2], [-0.35, 0, 0]);
      door.add(chip(0.13, 0.022, 0.02), T.window, [s * 0.15, 0.315, 1.215], [-0.35, 0, 0]);
      door.add(block(0.03, 0.12, 0.03, { bevel: 0.008 }), S.hazard, [s * 0.045, 0.19, 1.245], [-0.35, 0, 0]);
      door.add(block(0.24, 0.05, 0.03, { bevel: 0.01 }), S.gunmetal, [s * 0.16, 0.125, 1.262], [-0.35, 0, 0]);
    }
    // Step ramp
    f.add(skin([
      [[-0.44, 0, 1.24], [0.44, 0, 1.24], [0.38, 0, 1.47], [-0.38, 0, 1.47]],
      [[-0.44, 0.085, 1.24], [0.44, 0.085, 1.24], [0.38, 0.02, 1.47], [-0.38, 0.02, 1.47]],
      [[-0.42, 0.1, 1.25], [0.42, 0.1, 1.25], [0.365, 0.034, 1.455], [-0.365, 0.034, 1.455]],
    ], 0.03), S.steel);
    hazard(f, [0, 0.079, 1.33], 0.72, 0.07, [0.29, 0, 0]);
    for (const z of [1.395, 1.43]) f.add(chip(0.6, 0.012, 0.014), S.gunmetal, [0, 0.098 - (z - 1.27) * 0.31, z], [0.29, 0, 0]);
  } else {
    // Overlapping slats
    f.add(chip(0.94, 0.46, 0.03), T.black, [0, 0.26, 1.18], [-0.6, 0, 0]);
    for (let k = 0; k < 4; k++) {
      f.add(block(0.92, 0.105, 0.045, { bevel: 0.014 }), k === 0 ? S.hull : S.steel, [0, 0.378 - k * 0.08, 1.16 + k * 0.05], [-0.3, 0, 0]);
      f.add(chip(0.9, 0.012, 0.012), T.pale, [0, 0.34 - k * 0.08, 1.2 + k * 0.05], [-0.3, 0, 0]);
      f.add(rod(0.012, 0.012, 6), S.gunmetal, [0.42, 0.385 - k * 0.08, 1.182 + k * 0.05], [Math.PI / 2 - 0.3, 0, 0], true);
    }
    // Sill with warning paint, facing up and out
    f.add(skin([
      [[-0.48, 0.03, 1.28], [0.48, 0.03, 1.28], [0.48, 0.03, 1.4], [-0.48, 0.03, 1.4]],
      [[-0.48, 0.14, 1.28], [0.48, 0.14, 1.28], [0.48, 0.055, 1.4], [-0.48, 0.055, 1.4]],
    ]), S.gunmetal);
    hazard(f, [0, 0.106, 1.346], 0.92, 0.12, [0.61, 0, 0]);
  }
}

/** Team-coloured armour prow wrapped round a corner. Local +Z points out along the diagonal. */
function corner(f: Rig): void {
  const ring = (y: number, tip: number, side: number, half: number, wide: number, back: number): Vec3[] => [
    [half, y, tip], [wide, y, side], [wide - 0.02, y, back], [0, y, back - 0.06], [-wide + 0.02, y, back], [-wide, y, side], [-half, y, tip],
  ];
  // Dark footing, armour shell, then a raised plate on top
  f.add(skin([ring(0.05, 1.71, 1.44, 0.2, 0.47, 1.1), ring(0.13, 1.71, 1.44, 0.2, 0.47, 1.1), ring(0.155, 1.68, 1.42, 0.19, 0.45, 1.1)]), S.steel);
  f.add(skin([ring(0.15, 1.66, 1.4, 0.19, 0.45, 1.1), ring(0.18, 1.69, 1.42, 0.2, 0.47, 1.1), ring(0.36, 1.65, 1.38, 0.19, 0.46, 1.08), ring(0.385, 1.62, 1.36, 0.185, 0.445, 1.07), ring(0.52, 1.36, 1.17, 0.14, 0.36, 1.0), ring(0.54, 1.32, 1.14, 0.13, 0.34, 0.98)]), S.armor);
  const inset: Surface = S.armorDark;
  for (const s of [1, -1]) {
    // Side facets: recessed louvre and a bolted plate, on the vertical band of each flank
    const flank = f.frame([s * 0.335, 0, 1.535], s * DIAGONAL);
    flank.add(tile(cut(0.25, 0.13, 0.03), 0.02, 0.006), inset, [0, 0.27, 0.005], [Math.PI / 2 - 0.12, 0, 0]);
    for (let k = 0; k < 3; k++) flank.add(chip(0.18, 0.014, 0.014), T.black, [0, 0.24 + k * 0.032, 0.02 - k * 0.004], [0.4, 0, 0]);
    // Hoses that dive under the skirt beside the cheeks
    for (const k of [0, 1]) {
      f.add(horn([[s * (0.44 - k * 0.05), 0.13, 1.33 - k * 0.06], [s * (0.53 - k * 0.04), 0.17, 1.3 - k * 0.07], [s * (0.53 - k * 0.04), 0.33, 1.22 - k * 0.07], [s * 0.42, 0.44, 1.12 - k * 0.05]], 0.026, 0.026, 7, 10), RUBBER);
    }
    // Sloped top facet, seen as part of the neighbouring side: raised plate, seam, number tag
    const top = new Slope(f.frame([0, 0, 0], s * DIAGONAL), [-s * 0.8, 0.4525, 1.17], 0.583);
    top.add(tile([[-s * 0.13, 0.1], [s * 0.16, 0.1], [s * 0.12, -0.08], [-s * 0.045, -0.08]], 0.03, 0.01), S.armor, [0, 0.006, 0]);
    top.add(chip(0.012, 0.01, 0.17), T.black, [s * 0.075, 0.018, 0.005]);
    top.add(tile(cut(0.1, 0.05, 0.014), 0.016, 0.005), S.armorDark, [0, 0.022, 0.05]);
    top.add(chip(0.06, 0.006, 0.012), T.mark, [0, 0.031, 0.05]);
    top.rivets([[-s * 0.105, 0.075], [s * 0.13, 0.075], [s * 0.1, -0.055], [-s * 0.035, -0.055]], T.pale, 0.02, 0.012);
  }
  // Socket the buttress stands in
  f.add(skin([
    [[-0.17, 0.36, 1.62], [0.17, 0.36, 1.62], [0.17, 0.36, 1.2], [-0.17, 0.36, 1.2]],
    [[-0.17, 0.42, 1.6], [0.17, 0.42, 1.6], [0.17, 0.56, 1.2], [-0.17, 0.56, 1.2]],
    [[-0.155, 0.44, 1.58], [0.155, 0.44, 1.58], [0.155, 0.575, 1.2], [-0.155, 0.575, 1.2]],
  ], 0.03), T.pale);
  // Tip: tow ring and marker lamp
  f.add(block(0.16, 0.1, 0.04, { bevel: 0.014 }), S.gunmetal, [0, 0.27, 1.675], [-0.2, 0, 0]);
  f.on('lamps').add(chip(0.08, 0.026, 0.02), S.lightRed, [0, 0.29, 1.695], [-0.2, 0, 0]);
}

/** Heavy strut from the corner prow up onto the dome. */
function buttress(f: Rig): void {
  f.add(profile([[1.5, 0.36], [1.52, 0.52], [1.44, 0.65], [1.2, 0.79], [1.02, 0.79], [0.9, 0.7], [0.9, 0.42], [1.2, 0.36]], 0.27, 0.026), S.gunmetal);
  f.add(profile([[1.26, 0.6], [1.24, 0.79], [1.0, 0.93], [0.62, 1.065], [0.5, 1.065], [0.47, 1.0], [0.62, 0.9], [0.92, 0.76], [1.0, 0.6]], 0.2, 0.022), S.steel);
  // Side plates over the elbow
  f.add(profile([[1.36, 0.52], [1.34, 0.64], [1.18, 0.75], [1.06, 0.75], [1.0, 0.68], [1.06, 0.52]], 0.03, 0.01), T.pale, [0.13, 0, 0], [0, 0, 0], true);
  f.add(cylinder(0.042, 0.042, 0.32, 12, 0.01), S.gunmetal, [0, 0.64, 1.17], [0, 0, Math.PI / 2]);
  f.add(cylinder(0.022, 0.022, 0.34, 8, 0.006), S.steel, [0, 0.64, 1.17], [0, 0, Math.PI / 2]);
  // Team chevron on the knee and grille on the arm
  f.add(block(0.17, 0.035, 0.2, { bevel: 0.012 }), S.armor, [0, 0.735, 1.335], [0.55, 0, 0]);
  f.add(block(0.1, 0.03, 0.18, { bevel: 0.01 }), S.armor, [0, 0.45, 1.53], [1.4, 0, 0]);
  const slope = Math.atan2(0.135, 0.38);
  f.add(chip(0.115, 0.012, 0.25), T.black, [0, 1.004, 0.81], [slope, 0, 0]);
  for (let k = 0; k < 5; k++) f.add(chip(0.11, 0.02, 0.02), T.mid, [0, 0.972 + k * 0.0165, 0.905 - k * 0.0465], [slope + 0.5, 0, 0]);
  // Rams either side of the arm, seam across the knee
  f.add(cylinder(0.016, 0.016, 0.26, 8, 0.004), S.steel, [0.115, 0.79, 0.955], [-1.1, 0, 0], true);
  f.add(cylinder(0.03, 0.03, 0.16, 8, 0.006), S.gunmetal, [0.115, 0.762, 1.01], [-1.1, 0, 0], true);
  f.add(block(0.05, 0.06, 0.06, { bevel: 0.012 }), S.gunmetal, [0.108, 0.85, 0.842], [0.35, 0, 0], true);
  // Bolted plate on the bend of the arm
  const bend = new Slope(f, [0, 0.86, 1.12], 0.528);
  bend.add(tile(cut(0.15, 0.17, 0.025), 0.024, 0.008), T.pale, [0, 0.006, 0]);
  bend.add(chip(0.07, 0.008, 0.014), S.hazard, [0.022, 0.019, 0.03], 0.6).add(chip(0.07, 0.008, 0.014), S.hazard, [-0.022, 0.019, 0.03], -0.6);
  bend.rivets([[0.052, -0.06], [0.052, 0.065]], S.gunmetal, 0.018, 0.009, true);
  f.add(chip(0.275, 0.02, 0.014), T.black, [0, 0.665, 1.43], [0.8, 0, 0]);
  f.add(block(0.15, 0.03, 0.09, { bevel: 0.01 }), T.pale, [0, 1.07, 0.57]);
  f.add(rod(0.014, 0.014, 6), S.gunmetal, [0.05, 1.09, 0.57], [0, 0, 0], true);
}

/** Crew hatch, stencil, whip aerial and a slowly turning periscope head. */
function roofGear(r: Rig): void {
  r.add(drum([[0.97, 0.82], [1.015, 0.82], [1.03, 0.78]]), S.hull);
  r.add(drum([[1.025, 0.62], [1.035, 0.6]]), S.gunmetal);
  bolts(r, [0, 1.035, 0], 0.48, 0.48, 0.014, T.pale);
  // Rim plates, grab rail and a ribbed duct round the hatch
  radial(4, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(tile([[-0.14, 0.375], [0.14, 0.375], [0.115, 0.315], [-0.115, 0.315]], 0.016, 0.005), i % 2 ? S.steel : S.armorDark, [0, 1.032, 0]);
    // Lit from inside while the bunker is manned
    f.on('signal').add(chip(0.21, 0.02, 0.022), GLOW, [0, 1.036, 0.345]);
    f.on('signal').add(chip(0.72, 0.012, 0.03), GLOW, [0, 0.562, 0.938]);
    if (i % 2 === 0) return;
    f.add(block(0.016, 0.03, 0.016, { bevel: 0.003 }), S.hazard, [0.07, 1.05, 0.255], [0, 0, 0], true);
    f.add(chip(0.156, 0.012, 0.016), S.hazard, [0, 1.068, 0.255]);
  });
  // Hatch: ring, split lid and wheel
  r.add(lathe([[0.17, 1.02], [0.17, 1.05], [0.155, 1.065], [0.14, 1.065], [0.135, 1.045]], 24, true), S.steel);
  for (const s of [1, -1]) r.add(plate(Array.from({ length: 9 }, (_, i) => [s * (0.006 + Math.sin((i / 8) * Math.PI) * 0.124), -Math.cos((i / 8) * Math.PI) * 0.128] as const), 0.03, 0.008).rotateX(-Math.PI / 2), S.armor, [0, 1.052, 0]);
  r.add(lathe([[0.045, 0], [0.045, 0.012], [0.058, 0.012], [0.058, 0]], 14, true), S.hazard, [0, 1.068, 0]);
  r.add(chip(0.1, 0.01, 0.014), S.hazard, [0, 1.074, 0]);
  // Periscope
  const scope = r.on('scope');
  r.add(cylinder(0.075, 0.085, 0.05, 14, 0.012), S.steel, [0.2, 1.05, -0.2]);
  scope.add(cylinder(0.035, 0.04, 0.13, 10, 0.006), S.gunmetal, [0.2, 1.13, -0.2]);
  scope.add(block(0.13, 0.085, 0.15, { bevel: 0.02 }), T.pale, [0.2, 1.225, -0.19]);
  scope.add(chip(0.09, 0.04, 0.012), T.windowBlue, [0.2, 1.23, -0.113]);
  scope.add(block(0.15, 0.02, 0.1, { bevel: 0.006 }), S.armor, [0.2, 1.275, -0.17]);
  // Aerial
  r.add(cylinder(0.03, 0.04, 0.06, 8), S.gunmetal, [-0.22, 1.055, -0.22]);
  r.add(rod(0.009, 0.3, 5, 0.004), S.steel, [-0.22, 1.2, -0.22]);
}
