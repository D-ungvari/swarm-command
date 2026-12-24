import { cylinder, lathe, S, TAU, tint, type Vec3 } from '../../../kit';
import { arc, box, chamfered, chip, radial, rod, slab, T, type Rig } from './parts';

/** Radius of the main reflector. */
const R = 0.98;
/** Elevation of the beam axis above the horizon at rest. */
const TILT = 0.92;

/** Angle between the beam at rest and the zenith. */
export const BEAM_TILT = Math.PI / 2 - TILT;
/** Middle of the reflector, just above its hub. */
export const BEAM: Vec3 = [0, 2.72 + 0.3 * Math.cos(BEAM_TILT), -0.04 + 0.3 * Math.sin(BEAM_TILT)];
const SCAN_LIGHT = tint(S.lightBlue, 0x7fd0ff, { glow: 3.2 });

/** Steerable uplink dish on an open turntable, with four beam masts on the nacelles. */
export function orbitalUplink(r: Rig): void {
  // Turntable where the plain hall has its crown plates
  r.add(lathe([[0.86, 1.92], [0.84, 2.0], [0.74, 2.06], [0.5, 2.08], [0, 2.08]], 32, true), S.gunmetal);
  radial(8, 0, (a) => r.frame([0, 0, 0], a).add(chip(0.05, 0.03, 0.12), a % 0.7 < 0.35 ? S.steel : T.pale, [0, 2.045, 0.72], [0.5, 0, 0]));
  r.on('lights').add(lathe([[0.62, 2.07], [0.64, 2.09], [0.6, 2.11], [0.58, 2.09]], 28, true), T.windowBlue);
  const collar = r.on('ring');
  collar.add(lathe([[0.45, 2.06], [0.54, 2.07], [0.54, 2.14], [0.45, 2.16]], 28, true), S.steel);
  radial(3, 0, (a) => collar.frame([0, 0, 0], a).add(box(0.18, 0.1, 0.12, { bevel: 0.02 }), S.hazard, [0, 2.12, 0.53]));

  const head = r.on('uplink');
  head.add(cylinder(0.34, 0.42, 0.16, 20), S.gunmetal, [0, 2.2, 0]);
  head.add(box(0.62, 0.1, 0.5, { bevel: 0.03 }), S.armor, [0, 2.3, -0.02]);
  for (const s of [1, -1]) {
    head.add(box(0.12, 0.56, 0.34, { bevel: 0.03, taper: [0.9, 0.5] }), S.armor, [0.33 * s, 2.52, -0.06]);
    head.add(cylinder(0.12, 0.12, 0.08, 14), T.pale, [0.41 * s, 2.72, -0.04], [0, 0, Math.PI / 2]);
    head.on('beam').add(rod(0.05, 0.1, 10), T.windowBlue, [0.42 * s, 2.72, -0.04], [0, 0, Math.PI / 2]);
    head.piston([0.18 * s, 2.32, -0.3], [0.16 * s, 2.62, -0.34], 0.035);
  }
  reflector(r.on('dish'));

  radial(4, Math.PI / 4, (a, i) => {
    const mast = r.frame([0, 0, 0], a);
    const z = i === 0 || i === 3 ? 1.62 : 1.9;
    mast.add(slab(0.4, 0.16, 0.36, 0.1, 0.03), S.gunmetal, [0, 1.12, z]);
    // Blade that leans outward, split around a light strip
    for (const s of [1, -1]) mast.add(box(0.09, 0.86, 0.24, { bevel: 0.025, taper: [0.7, 0.45], shear: [0, 0.14] }), S.armor, [0.085 * s, 1.6, z]);
    mast.add(box(0.07, 0.9, 0.12, { bevel: 0.015, taper: [1, 0.6], shear: [0, 0.14] }), S.gunmetal, [0, 1.6, z]);
    mast.on('lights').add(chip(0.04, 0.62, 0.02), T.windowBlue, [0, 1.66, z + 0.13], [0.13, 0, 0]);
    mast.add(box(0.28, 0.08, 0.28, { bevel: 0.02 }), T.pale, [0, 1.42, z + 0.03]);
    mast.add(cylinder(0.075, 0.09, 0.07, 12), S.steel, [0, 2.06, z + 0.14]);
    r.on('pulse').frame([0, 0, 0], a).add(rod(0.05, 0.14, 10, 0.03), S.lightBlue, [0, 2.15, z + 0.14]);
    for (const s of [1, -1]) mast.strut([0.07 * s, 2.06, z + 0.14], [0.05 * s, 2.3, z + 0.17], 0.012, S.steel, 5);
  });
}

/** Dish of twelve separate petals on a ring frame; authored along its axis, then tipped to the rest elevation. */
function reflector(d: Rig): void {
  const face = Math.PI / 2 - TILT;
  const c = Math.cos(face);
  const s = Math.sin(face);
  // The bowl rides ahead of its trunnion so that the yoke arms stay behind it
  const origin: Vec3 = [0, 2.72 + 0.2 * c, -0.04 + 0.2 * s];
  // Point given in the dish's own frame: x right, y along the axis, z down the face
  const at = (x: number, y: number, z: number): Vec3 => [origin[0] + x, origin[1] + y * c - z * s, origin[2] + y * s + z * c];
  const spun = (radius: number, y: number, a: number): Vec3 => at(Math.sin(a) * radius, y, Math.cos(a) * radius);
  const depth = (radius: number): number => 0.36 * R * (radius / R) ** 2;
  const curve = (r0: number, r1: number, lift: number, thick: number): [number, number][] => {
    const top: [number, number][] = [];
    const under: [number, number][] = [];
    for (let i = 0; i <= 3; i++) {
      const q = r0 + ((r1 - r0) * i) / 3;
      top.unshift([q, depth(q) + lift]);
      under.push([q, depth(q) + lift - thick]);
    }
    return [...under, ...top];
  };
  const inner = arc(curve(0.2, 0.62, 0.02, 0.035), TAU / 12 - 0.022, 3, { smooth: true, bevel: 0.006, chamfer: 0.04 });
  const outer = arc(curve(0.645, R, 0.02, 0.035), TAU / 12 - 0.018, 3, { smooth: true, bevel: 0.006, chamfer: 0.04 });
  const petal = (geometry: ReturnType<typeof arc>, i: number) => geometry.clone().rotateY((i / 12) * TAU);
  for (let i = 0; i < 12; i++) {
    d.add(petal(inner, i), T.shell, origin, [face, 0, 0]);
    d.add(petal(outer, i), i % 3 === 1 ? S.armor : T.shell, origin, [face, 0, 0]);
  }
  // Frame behind the gaps, rim, hub
  const frame = [[0.18, -0.03], [0.4, depth(0.4) - 0.03], [0.62, depth(0.62) - 0.03], [0.8, depth(0.8) - 0.03], [0.97, depth(0.97) - 0.03]] as const;
  d.add(lathe(frame, 18), S.frame, origin, [face, 0, 0]).add(lathe([...frame].reverse(), 18), S.frame, origin, [face, 0, 0]);
  d.add(arc(chamfered([[R - 0.02, depth(R) - 0.03], [R + 0.05, depth(R) - 0.02], [R + 0.05, depth(R) + 0.05], [R - 0.01, depth(R) + 0.06]], 0.014), TAU, 30), S.gunmetal, origin, [face, 0, 0]);
  const beam = d.on('beam');
  beam.add(lathe([[0.65, depth(0.65) + 0.014], [0.615, depth(0.615) + 0.014]], 32), T.windowBlue, origin, [face, 0, 0]);
  d.add(cylinder(0.17, 0.2, 0.08, 18), S.gunmetal, at(0, 0.04, 0), [face, 0, 0]);
  beam.add(rod(0.13, 0.03, 16), T.windowBlue, at(0, 0.08, 0), [face, 0, 0]);
  // Feed horn on three legs
  for (let i = 0; i < 3; i++) d.strut(spun(0.6, depth(0.6) + 0.02, (i / 3) * TAU + 0.5), spun(0.05, 0.62, (i / 3) * TAU + 0.5), 0.016, S.steel, 6);
  d.add(cylinder(0.075, 0.1, 0.12, 12), S.gunmetal, at(0, 0.62, 0), [face, 0, 0]);
  d.add(rod(0.06, 0.05, 10, 0.05), S.lightBlue, at(0, 0.54, 0), [face, 0, 0]);
  d.add(cylinder(0.04, 0.055, 0.1, 10), S.hazard, at(0, 0.71, 0), [face, 0, 0]);
  // Back structure: counterweight, radial stiffeners, trunnion
  d.add(cylinder(0.3, 0.2, 0.16, 16), S.gunmetal, at(0, -0.1, 0), [face, 0, 0]);
  d.add(box(0.34, 0.24, 0.3, { bevel: 0.04 }), S.armor, at(0, -0.26, 0), [face, 0, 0]);
  d.add(cylinder(0.06, 0.06, 0.78, 12), S.steel, [0, 2.72, -0.04], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 6; i++) d.strut(spun(0.26, -0.08, (i / 6) * TAU), spun(0.84, depth(0.84) - 0.05, (i / 6) * TAU), 0.022, S.steel, 5);
  // Amber lights that run round the rim at work, in three groups
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    d.on(`rim${i % 3}`).add(chip(0.3, 0.05, 0.07).clone().rotateY(a), T.work, spun(R + 0.01, depth(R) + 0.075, a), [face, 0, 0]);
  }
  // Rings of light that a scan sends out, authored at radius 1 and hidden in the hub
  for (const part of ['wave0', 'wave1']) d.on(part).add(lathe([[0.965, 0], [1, 0.008], [0.965, 0.016], [0.965, 0]], 28), SCAN_LIGHT, at(0, 0.1, 0), [face, 0, 0]);
  // Warning lamps on the rim
  for (let i = 0; i < 4; i++) beam.add(rod(0.025, 0.04, 6), S.lightRed, spun(R + 0.03, depth(R) + 0.07, (i / 4) * TAU + 0.4), [face, 0, 0]);
}
