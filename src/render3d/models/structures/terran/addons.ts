import type { BufferGeometry } from 'three';
import { block, cylinder, lathe, ModelBuilder, Pattern, plate, S, smooth, tint, lerp, TAU, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { blink, radial, Rig, slab, T } from './parts';
import { beam, chip, courses, Face, hose, inset, prism, rod, skin, strut, type P2, type Put } from './plating';
import { resize } from './worksKit';

const SERUM = tint(S.lightGreen, 0x18e050, { glow: 1.1 });
const SCREEN = tint(S.lightGreen, 0x22e060, { glow: 0.8 });
const LIQUID = tint(S.acid, 0x12c446, { glow: 0.75 });
const LENS = tint(S.acid, 0x10d048, { glow: 0.95 });
const GREENHOUSE = tint(S.glass, 0x2c6a48, { rough: 0.15 });
const ARC = tint(S.lightBlue, 0x4dff90, { glow: 2.2 });
const PLASMA = tint(S.bile, 0xff7208, { glow: 1.3 });
const EMBER = tint(S.lightWarm, 0xff7410, { glow: 1.2 });
const SMOKED = tint(S.glass, 0x4a2a12, { rough: 0.15 });
const OCHRE = tint(S.hazard, 0xb97e1e);
const SLATE = tint(S.gunmetal, 0x4a515a, { metal: 0.6 });
const DECK = tint(S.hull, 0xa4a9ab);
const GREY = tint(S.hull, 0x71787e);
const PLATE = tint(S.armor, S.armor.color, { pattern: Pattern.Bolted });

/** Square of half-width `r` with corners cut so that each straight side is `2 w` long. Sides 0, 2, 4, 6 face the axes, front first. */
function octagon(r: number, w: number): P2[] {
  return [[-w, r], [w, r], [r, w], [r, -w], [w, -r], [-w, -r], [-r, -w], [-r, w]];
}

const level = (outline: ReadonlyArray<P2>, y: number): Vec3[] => outline.map(([x, z]) => [x, y, z] as const);

/**
 * Two ribbed umbilicals with wedge-shaped clamps on -X, the side of the parent building.
 * The clamps sit where the Barracks has its sockets: z = -0.40 and 0.12, about half a tile up.
 * The walls of the parents lie between x = -1.23 (Barracks) and -1.02 (Factory), so the lamp sits behind that.
 */
function umbilicals(put: Put, signal: Surface, roots: readonly [readonly Vec3[], readonly Vec3[]]): void {
  [-0.4, 0.12].forEach((z, i) => {
    const y = 0.5;
    const at = (g: BufferGeometry, x: number): BufferGeometry => g.translate(x, y, z);
    const inside = roots[i][0];
    put(hose([...roots[i], [-0.86, y, z], [-0.97, y, z]], 0.075, 8, 9), S.steel);
    put(strut(inside, roots[i][1], 0.095, 10), SLATE);
    put(at(cylinder(0.088, 0.088, 0.05, 12).rotateZ(Math.PI / 2), -0.93), S.hazard);
    put(at(block(0.07, 0.2, 0.22, { bevel: 0.02 }), -0.985), SLATE);
    put(at(block(0.05, 0.25, 0.27, { bevel: 0.022 }), -1.03), OCHRE);
    const jaw = (x: number, h: number, w: number): Vec3[] => [[x, h, w], [x, h, -w], [x, h * 0.4, -w - 0.02], [x, -h, -w], [x, -h, w], [x, h * 0.4, w + 0.02]];
    put(at(skin([jaw(-1.04, 0.1, 0.09), jaw(-1.13, 0.105, 0.095), jaw(-1.25, 0.05, 0.05), jaw(-1.265, 0.035, 0.035)]), 0), DECK);
    for (const s of [1, -1]) put(at(chip(0.09, 0.05, 0.02).translate(0, -0.03, 0.105 * s), -1.09), S.gunmetal);
    put(at(chip(0.05, 0.016, 0.12).translate(0, 0.104, 0), -0.985), signal);
    put(at(chip(0.06, 0.02, 0.05).translate(0, 0.125, 0), -1.03), T.black);
  });
}

/** Ballistic hop: rises to `up` and falls to `down` (negative) while u runs from 0 to 1. */
const hop = (u: number, up: number, down: number): number => 4 * up * u * (1 - u) + down * u * u;
const span = (v: number, from: number, to: number): number => Math.max(0, Math.min(1, (v - from) / (to - from)));

/** Death of the Tech Lab: the tank swells and bursts, its cap flies off, and the head drops from its neck and rolls forward. */
function burst(p: Poses, death: number): void {
  const swell = span(death, 0, 0.16);
  const spent = smooth(span(death, 0.16, 0.36));
  resize(p.swell, (1 + 0.28 * swell) * (1 - spent));
  resize(p.serum, 1 - spent);
  const flight = span(death, 0.14, 0.75);
  p.cap.y = hop(flight, 0.42, -0.86);
  p.cap.x = -0.16 * flight;
  p.cap.z = -0.3 * flight;
  p.cap.rx = -2.3 * flight;
  p.cap.rz = 0.5 * flight;
  const slump = smooth(span(death, 0.2, 0.7));
  p.cage.rx = -0.42 * slump;
  p.cage.y = -0.16 * slump;
  p.mast.rx = -0.85 * smooth(span(death, 0.3, 0.85));
  p.mast.rz = -0.2 * slump;
  const fall = span(death, 0.1, 0.5);
  const roll = smooth(span(death, 0.42, 1));
  const bounce = Math.abs(Math.sin(span(death, 0.5, 0.8) * Math.PI)) * 0.05;
  p.head.y = -0.3 * fall * fall + bounce;
  p.head.z = 0.2 * fall + 0.16 * roll;
  p.head.x = -0.08 * fall - 0.08 * roll;
  p.head.rx = 0.45 * fall * fall + 0.3 * roll;
  p.head.rz = 0.75 * roll;
  p.radar.rz = -0.7 * slump;
  p.radar.y = -0.22 * slump;
  resize(p.arcA, 0); resize(p.arcC, 0);
  resize(p.arcB, death > 0.03 && death < 0.12 ? 1 : 0);
}

/** Death of the Reactor: the armour is blown off the dome, the columns buckle, and the dome falls into the core. */
function cave(p: Poses, death: number): void {
  const fall = span(death, 0.18, 0.62) ** 2;
  const rock = death > 0.62 ? Math.sin((death - 0.62) * 24) * Math.exp(-(death - 0.62) * 9) * 0.05 : 0;
  p.dome.y = 0.05 * smooth(span(death, 0, 0.14)) - 0.6 * fall;
  p.dome.rz = -0.24 * fall + rock;
  p.dome.rx = 0.16 * fall + rock;
  p.pistons.sy = 1 - 0.85 * fall;
  p.core.sy = p.rotor.sy = 1 - 0.8 * fall;
  p.core.y = p.rotor.y = -0.2 * fall;
  p.ringA.y = p.ringB.y = -0.3 * fall;
  for (let i = 0; i < 4; i++) {
    const petal = p[PETALS[i]];
    const u = span(death, 0.04 + i * 0.05, 0.6 + i * 0.05);
    petal.x = (i === 0 || i === 1 ? 0.3 : -0.3) * u;
    petal.z = (i === 0 || i === 3 ? 0.3 : -0.3) * u;
    petal.y = hop(u, 0.28, -0.2);
    petal.rx = (i === 0 || i === 3 ? 0.5 : -0.5) * u;
    petal.rz = (i === 0 || i === 1 ? -0.5 : 0.5) * u;
  }
}

/** Direction the head looks in, for its eyelids. */
const EYE_Y = 0.52;
const EYE_Z = 0.85;

/** Research add-on: a domed scanner head with a green lens, a specimen tank behind it and a swept mast over the top. */
export function techLab(): Model {
  const b = new ModelBuilder();
  const YAW = -0.42;
  const NECK: Vec3 = [0.1, 0.62, 0.02];
  const RADAR: Vec3 = [0.74, 0.86, -0.34];
  b.part('body').part('head', NECK).part('lens', NECK, 'head').part('serum', NECK).part('screens').part('mast', [0.14, 0.78, -0.08]).part('lamps', [0, 0, 0], 'mast')
    .part('swell', NECK).part('radar', RADAR).part('lids', NECK, 'head').part('arcA').part('arcB').part('arcC')
    .part('cage', NECK).part('cap', [-0.02, 1.02, -0.57]);
  const put: Put = (g, s) => { b.add('body', g, s); };
  // Shapes are built around +Y, then leaned toward the front (head) or the back right (tank)
  const lean = (part: string, pitch: number, yaw: number, lift = 0): Put => (g, s) => {
    b.add(part, g.rotateX(pitch).rotateY(yaw).translate(NECK[0], NECK[1] + lift, NECK[2]), s);
  };

  undercarriage();
  umbilicals(put, SCREEN, [[[0.05, 0.36, -0.28], [-0.3, 0.38, -0.36]], [[0.0, 0.34, 0.12], [-0.42, 0.4, 0.14]]]);
  head();
  tank();
  mast();
  radar();
  arcs();

  return b.build({ height: 1.32, radius: 1.05 }, (p, s) => {
    const t = s.time;
    // The parent's production only stirs the instruments; its own research takes over the whole lab
    const busy = s.busy;
    const study = s.research;
    const live = smooth((s.build - 0.93) / 0.07);
    // The head looks about in slow, separate glances; in research it stares and trembles over the sample
    const glance = 0.26 * Math.sin(t * 0.31 + s.seed * 6) + 0.12 * smooth(Math.sin(t * 0.9) * 3 + 0.5);
    p.head.ry = lerp(glance, 0.03 * Math.sin(t * 9), study) * live;
    p.head.rx = lerp(Math.sin(t * 0.8) * 0.035 + 0.07 * s.open, 0.1 + 0.02 * Math.sin(t * 13), study);

    // Eyelids: two shutters that close for a moment now and then
    const blinkAt = (t * 0.19 + s.seed) % 1;
    const shut = live * smooth(1 - Math.abs(blinkAt - 0.5) / 0.03);
    p.lids.sx = p.lids.sy = p.lids.sz = 1;
    p.lids.y = -0.05 * (1 - shut) * EYE_Y;
    p.lids.z = -0.05 * (1 - shut) * EYE_Z;
    const stare = 1 + study * (0.07 + 0.05 * Math.sin(t * 6));
    p.lens.sx = stare;
    p.lens.sy = p.lens.sz = 1;
    // Tank: a lazy bubble column; it bubbles faster during production, and in research the light swells out past the cage
    p.serum.sx = p.serum.sy = p.serum.sz = 0.985 + 0.015 * lerp(Math.sin(t * 1.4), Math.sin(t * 7), busy);
    // Training: the pumps work and the column jumps in its glass
    const pump = busy * (1 - study) * 0.045 * Math.sin(t * 9) * (0.6 + 0.4 * Math.sin(t * 2.3));
    p.serum.y = pump * 0.56;
    p.serum.z = pump * -0.83;
    const swell = 0.8 + study * (0.255 + 0.02 * Math.sin(t * 6.5));
    p.swell.sx = p.swell.sy = p.swell.sz = swell;
    p.radar.ry = -(t * 0.8 + busy * ((t * 2) % TAU));
    p.screens.y = busy > 0.5 && blink(t, 0.45, 0.4, s.seed) ? -0.02 : 0;
    p.lamps.y = blink(t, busy > 0.5 ? 0.5 : 1.3, 0.45, s.seed) ? 0 : -0.05;
    // Discharges jump from the mast to the tank: one of three bolts at a time, with pauses
    const beat = Math.floor(t * 17);
    const flash = study > 0.6 && (t * 0.9) % 1 < 0.55 ? (beat * 7 + ((beat / 3) | 0)) % 4 : 3;
    p.arcA.sx = p.arcA.sy = p.arcA.sz = flash === 0 ? 1 : 0;
    p.arcB.sx = p.arcB.sy = p.arcB.sz = flash === 1 ? 1 : 0;
    p.arcC.sx = p.arcC.sy = p.arcC.sz = flash === 2 ? 1 : 0;
    if (s.death > 0) burst(p, s.death);
  });

  function radar(): void {
    const [x, , z] = RADAR;
    put(cylinder(0.1, 0.13, 0.08, 10).translate(x, 0.3, z), SLATE);
    put(rod(0.04, 0.54, 8, 0.03).translate(x, 0.57, z), S.steel);
    put(cylinder(0.05, 0.05, 0.05, 8).translate(x, 0.56, z), OCHRE);
    const add: Put = (g, s) => { b.add('radar', g.scale(1.25, 1.25, 1.25).translate(x, 0.88, z), s); };
    add(cylinder(0.05, 0.06, 0.06, 10).translate(0, -0.04, 0), OCHRE);
    // Curved trough on a short arm, counterweight behind it
    for (const [i, a] of [[-1, 0.42], [0, 0], [1, -0.42]] as const) {
      add(block(0.15, 0.15, 0.022, { bevel: 0.006 }).rotateX(-0.25).rotateY(a).translate(i * 0.14, 0.05, 0.05 + Math.abs(i) * 0.032), i ? DECK : S.armor);
    }
    add(chip(0.34, 0.025, 0.03).translate(0, 0.05, 0.02), S.steel);
    add(rod(0.012, 0.16, 5).rotateX(Math.PI / 2).translate(0, 0.05, 0.13), S.steel);
    add(block(0.05, 0.05, 0.04, { bevel: 0.01 }).translate(0, 0.05, 0.21), OCHRE);
    add(block(0.09, 0.07, 0.1, { bevel: 0.015 }).translate(0, 0.0, -0.08), SLATE);
  }

  function arcs(): void {
    const from: Vec3 = [0.42, 1.36, -0.48];
    const to: Vec3 = [-0.02, 1.06, -0.62];
    for (const [k, part] of ['arcA', 'arcB', 'arcC'].entries()) {
      const at = (i: number): Vec3 => {
        const u = i / 5;
        const jag = i === 0 || i === 5 ? 0 : 0.07 + 0.03 * k;
        const angle = i * (2.4 + k * 0.7) + k * 2.1;
        return [from[0] + (to[0] - from[0]) * u + Math.cos(angle) * jag, from[1] + (to[1] - from[1]) * u + Math.sin(angle * 1.7) * jag, from[2] + (to[2] - from[2]) * u + Math.sin(angle) * jag];
      };
      for (let i = 0; i < 5; i++) b.add(part, beam(at(i), at(i + 1), 0.036, 0.036, { bevel: 0.002 }), ARC);
    }
  }

  function undercarriage(): void {
    const turn = (g: BufferGeometry): BufferGeometry => g.rotateY(YAW).translate(0.06, 0, 0);
    // Two heavy skids with ochre trim, a team-coloured apron between them
    for (const s of [1, -1]) {
      const x = 0.44 * s;
      const shoe: P2[] = [[x - 0.17, 0.72], [x + 0.17, 0.72], [x + 0.24, 0.62], [x + 0.24, -0.62], [x + 0.17, -0.74], [x - 0.17, -0.74], [x - 0.24, -0.62], [x - 0.24, 0.62]];
      const layers = courses(shoe, [[0, 0.03], [0.02, 0], [0.16, 0], [0.25, 0.07]]);
      put(turn(skin(layers)), SLATE);
      const top = Face.floor(x - 0.15, x + 0.15, -0.6, 0.58, 0.25);
      for (const [t0, t1, surface] of [[0, 0.26, DECK], [0.28, 0.5, GREY], [0.52, 0.74, GREY], [0.76, 1, DECK]] as const) put(turn(top.plate(0, t0, 1, t1, { h: 0.03, cut: 0.03 })), surface);
      for (const t of [0.13, 0.88]) {
        put(turn(top.plate(0.2, t - 0.05, 0.8, t + 0.05, { h: 0.045, margin: 0 })), OCHRE);
        put(turn(top.stud(cylinder(0.03, 0.036, 0.03, 8), 0, top.local(0.5, t)[1], 0.055)), S.gunmetal);
      }
      for (const i of [0, 1, 2, 7]) {
        const f = Face.between(layers[1], layers[2], i);
        put(turn(f.plate(0.08, 0.15, 0.92, 0.85, { h: 0.015 })), i === 2 ? S.armor : GREY);
      }
      const flank = s > 0 ? 2 : 6;
      for (const i of [0, 1, 7]) put(turn(Face.between(layers[2], layers[3], i).plate(0.05, 0.08, 0.95, 0.95, { h: 0.02 })), GREY);
      const bank = Face.between(layers[2], layers[3], flank);
      for (const [s0, s1, surface] of [[0.02, 0.3, GREY], [0.32, 0.68, S.armor], [0.7, 0.98, GREY]] as const) put(turn(bank.plate(s0, 0.06, s1, 0.95, { h: 0.024 })), surface);
      put(turn(Face.between(layers[2], layers[3], 8 - flank).plate(0.02, 0.06, 0.98, 0.95, { h: 0.015 })), S.steel);
      const outer = Face.between(layers[1], layers[2], flank);
      for (const t of [0.18, 0.5, 0.82]) put(turn(outer.seat(block(0.1, 0.16, 0.07, { bevel: 0.015 }), outer.local(t, 0.5)[0], 0, 0.02)), S.steel);
    }
    const apron: P2[] = [[-0.26, 0.6], [0.26, 0.6], [0.26, -0.58], [-0.26, -0.58]];
    const slope = courses(apron, [[0.04, 0], [0.12, 0], [0.32, [0.3, 0, 0.24, 0]]]);
    put(turn(skin(slope)), SLATE);
    const ramp = Face.between(slope[1], slope[2], 0);
    put(turn(ramp.plate(0.04, 0.02, 0.48, 0.98, { h: 0.03 })), S.armor);
    put(turn(ramp.plate(0.52, 0.02, 0.96, 0.98, { h: 0.03 })), S.armor);
    const rear = Face.between(slope[1], slope[2], 2);
    put(turn(rear.plate(0.04, 0.02, 0.96, 0.98, { h: 0.03 })), S.armor);
    put(turn(cylinder(0.3, 0.36, 0.14, 16).translate(0, 0.34, 0.02)), S.steel);
    put(turn(cylinder(0.235, 0.235, 0.05, 16).translate(0, 0.42, 0.02)), SERUM);
    put(turn(cylinder(0.27, 0.22, 0.12, 16).translate(0, 0.49, 0.02)), SLATE);
    for (const s of [1, -1]) {
      put(turn(strut([0.4 * s, 0.26, 0.28], [0.2 * s, 0.56, 0.1], 0.035, 8)), S.steel);
      put(turn(strut([0.4 * s, 0.26, 0.28], [0.3 * s, 0.41, 0.19], 0.05, 8)), OCHRE);
      put(turn(strut([0.4 * s, 0.26, -0.3], [0.2 * s, 0.56, -0.12], 0.035, 8)), S.steel);
    }
  }

  function head(): void {
    const add = lean('head', 1.02, YAW);
    add(prism(octagon(0.29, 0.13), [[-0.12, 0.05], [-0.06, 0], [0.08, 0]]), SLATE);
    add(cylinder(0.33, 0.27, 0.05, 16).translate(0, 0.075, 0), S.steel);
    const rings = [level(octagon(0.43, 0.2), 0.09), level(octagon(0.445, 0.2), 0.12), level(octagon(0.445, 0.2), 0.2), level(octagon(0.35, 0.145), 0.38), level(octagon(0.215, 0.09), 0.48)];
    add(skin(rings), SLATE);
    // Rim bands, then plates: team colour on the diagonals, grey guards on the axes
    for (let i = 0; i < 8; i++) {
      const rim = Face.between(rings[1], rings[2], i);
      add(rim.plate(0.03, 0.05, 0.97, 0.95, { h: 0.018 }), i % 2 ? S.armorDark : DECK);
      const low = Face.between(rings[2], rings[3], i);
      const high = Face.between(rings[3], rings[4], i);
      if (i % 2) {
        add(low.plate(0, 0.03, 1, 1, { h: 0.03, margin: 0.01 }), S.armor);
        add(high.plate(0, 0, 1, 0.96, { h: 0.03, margin: 0.01 }), S.armor);
      } else {
        add(low.plate(0.06, 0.03, 0.94, 1, { h: 0.05, margin: 0.004 }), DECK);
        add(high.plate(0.06, 0, 0.94, 0.7, { h: 0.045, margin: 0.004 }), DECK);
        add(low.plate(0.3, 0.25, 0.7, 0.75, { h: 0.062, sink: -0.04, margin: 0 }), i === 4 ? OCHRE : S.gunmetal);
      }
    }
    add(lathe([[0.215, 0.47], [0.215, 0.525], [0.195, 0.545], [0.155, 0.545], [0.14, 0.5], [0, 0.5]], 20, true), S.gunmetal);
    const eye = lean('lens', 1.02, YAW);
    eye(lathe([[0.135, 0.5], [0.105, 0.52], [0.055, 0.532], [0, 0.536]], 16), LENS);
    const lid = lean('lids', 1.02, YAW);
    for (const s of [1, -1]) lid(lathe([[0.139, 0.525], [0.1, 0.545], [0.012, 0.552], [0, 0.552]], 20).scale(1, 1, 0.5).translate(0, 0, 0.066 * s), GREY);
    eye(lathe([[0.142, 0.5], [0.142, 0.53], [0.118, 0.53], [0.118, 0.5]], 20, true), OCHRE);
    for (let i = 0; i < 3; i++) eye(chip(0.012, 0.01, 0.05).translate(0, 0.53, 0.095).rotateY((i * Math.PI * 2) / 3), T.black);
  }

  function tank(): void {
    const yaw = YAW + 0.62;
    const add = lean('body', -0.98, yaw);
    add(cylinder(0.26, 0.29, 0.14, 14).translate(0, 0.19, 0), SLATE);
    add(cylinder(0.275, 0.275, 0.04, 14).translate(0, 0.285, 0), S.steel);
    const cage = lean('cage', -0.98, yaw);
    cage(rod(0.19, 0.34, 14).translate(0, 0.46, 0), GREENHOUSE);
    const swell = lean('swell', -0.98, yaw);
    swell(rod(0.222, 0.27, 14).translate(0, 0.46, 0), LIQUID);
    const serum = lean('serum', -0.98, yaw);
    // Liquid shows between the cage bars
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) * Math.PI) / 3;
      serum(chip(0.085, 0.27, 0.02).translate(0, 0.46, 0.2).rotateY(a), LIQUID);
      cage(block(0.055, 0.36, 0.05, { bevel: 0.012 }).translate(0, 0.46, 0.215).rotateY(a + Math.PI / 6), DECK);
    }
    for (const y of [0.4, 0.52]) cage(lathe([[0.222, y - 0.012], [0.232, y], [0.222, y + 0.012]], 16, true), S.steel);
    const lid = lean('cap', -0.98, yaw);
    const cap = [level(octagon(0.25, 0.11), 0.62), level(octagon(0.285, 0.12), 0.645), level(octagon(0.285, 0.12), 0.74), level(octagon(0.24, 0.1), 0.79)];
    lid(skin(cap), SLATE);
    for (let i = 0; i < 8; i++) lid(Face.between(cap[1], cap[2], i).plate(0.06, 0.05, 0.94, 0.95, { h: 0.012 }), i % 2 ? T.black : S.hazard);
    lid(prism(octagon(0.21, 0.09), [[0.78, 0], [0.81, 0], [0.83, 0.02]]), S.armor);
    lid(cylinder(0.085, 0.1, 0.04, 12).translate(0, 0.845, 0), S.gunmetal);
    lid(rod(0.055, 0.02, 12).translate(0, 0.865, 0), SERUM);
    // Feed lines back to the neck
    for (const x of [0.2, -0.2]) cage(hose([[x * 0.8, 0.1, 0.18], [x, 0.24, 0.29], [x, 0.5, 0.29], [x * 0.9, 0.68, 0.24]], 0.026, 12, 7), S.rubber);
    // Cradle holding up the far end
    put(beam([0.28, 0.2, -0.34], [0.24, 0.72, -0.5], 0.16, 0.09, { bevel: 0.02, taper: [0.7, 0.8] }), S.steel);
  }

  /** Curved blade in the plane of the head, from bottom to tip: [forward, height, half width, half depth]. */
  function blade(stations: ReadonlyArray<readonly [number, number, number, number]>, side: number, splay: number, surface: Surface, part = 'body'): void {
    const rings = stations.map(([z, y, w, d], i): Vec3[] => {
      const [z0, y0] = stations[Math.max(0, i - 1)];
      const [z1, y1] = stations[Math.min(stations.length - 1, i + 1)];
      const length = Math.hypot(z1 - z0, y1 - y0) || 1;
      const ty = (y1 - y0) / length;
      const tz = (z1 - z0) / length;
      // Front of the section is X x tangent
      const at = (x: number, f: number): Vec3 => [x, y - tz * f, z + ty * f];
      const c = Math.min(w, d) * 0.45;
      return [at(-w + c, d), at(w - c, d), at(w, d - c), at(w, -d + c), at(w - c, -d), at(-w + c, -d), at(-w, -d + c), at(-w, d - c)];
    });
    b.add(part, skin(rings).rotateZ(splay).translate(side, 0, 0).rotateY(YAW - 0.12).translate(NECK[0], NECK[1], NECK[2]), surface);
  }

  function mast(): void {
    // Shoulder block, long grey mast sweeping up and back, a shorter team blade on each side
    const shoulder = (g: BufferGeometry): BufferGeometry => g.rotateY(YAW - 0.12).translate(NECK[0], NECK[1], NECK[2]);
    put(shoulder(block(0.27, 0.2, 0.26, { bevel: 0.035, taper: [0.8, 0.8] }).translate(0, 0.21, -0.08)), SLATE);
    put(shoulder(block(0.12, 0.04, 0.1, { bevel: 0.012 }).translate(0, 0.32, 0.0)), OCHRE);
    blade([[-0.02, 0.24, 0.085, 0.09], [-0.12, 0.42, 0.08, 0.085], [-0.3, 0.57, 0.068, 0.065], [-0.54, 0.67, 0.054, 0.045], [-0.74, 0.7, 0.042, 0.026]], 0, 0, DECK, 'mast');
    blade([[0.045, 0.3, 0.045, 0.03], [-0.055, 0.475, 0.042, 0.03], [-0.255, 0.625, 0.036, 0.022], [-0.48, 0.715, 0.028, 0.02]], 0, 0, T.pale, 'mast');
    for (const s of [1, -1]) {
      blade([[-0.04, 0.2, 0.028, 0.1], [-0.13, 0.36, 0.03, 0.09], [-0.28, 0.5, 0.024, 0.055], [-0.42, 0.57, 0.014, 0.02]], 0.115 * s, -0.12 * s, S.armor, 'mast');
    }
    b.add('lamps', shoulder(rod(0.022, 0.03, 8, 0.014).translate(0, 0.745, -0.68)), S.lightRed);
    b.add('mast', shoulder(cylinder(0.03, 0.034, 0.02, 8).translate(0, 0.727, -0.68)), S.gunmetal);

    // Side panniers: armoured wings with a readout on the upper face
    for (const s of [1, -1]) {
      const a: Vec3 = [0.41 * s, -0.01, -0.04];
      const wing: P2[] = [[-0.13, 0.2], [0.13, 0.2], [0.17, 0.1], [0.1, -0.34], [-0.1, -0.34], [-0.17, 0.1]];
      const rings = courses(wing, [[-0.07, 0.03], [-0.05, 0], [0.03, 0], [0.07, 0.035]]);
      const place = (g: BufferGeometry): BufferGeometry => shoulder(g.rotateX(-0.25).rotateZ(-0.5 * s).translate(a[0] + 0.1 * s, a[1] + 0.06, a[2] - 0.02));
      put(place(skin(rings)), S.armor);
      const face = Face.floor(-0.09, 0.09, -0.16, 0.13, 0.07);
      put(place(face.plate(0, 0, 1, 1, { h: 0.012, cut: 0.03, margin: 0 })), S.gunmetal);
      b.add('screens', place(face.plate(0.14, 0.45, 0.86, 0.88, { h: 0.02, margin: 0 })), SCREEN);
      for (let i = 0; i < 3; i++) put(place(face.plate(0.14, 0.1 + i * 0.1, 0.86 - i * 0.2, 0.16 + i * 0.1, { h: 0.02, margin: 0 })), i ? S.steel : OCHRE);
      put(shoulder(strut([0.16 * s, 0.02, 0], [0.46 * s, 0.03, -0.06], 0.055, 8)), S.steel);
    }
  }
}

/** Armour of the dome by quarter: front right, back right, back left, front left. */
const PETALS = ['petalA', 'petalB', 'petalC', 'petalD'] as const;

/** Power add-on: a heavy domed cell on a ring of buttresses, its core glowing between four coolant columns. */
export function reactor(): Model {
  const b = new ModelBuilder();
  const X = 0.08;
  const DOME = 0.93;
  const LIFT = 0.13;
  b.part('body').part('dome', [X, 1.13, 0]).part('iris', [X, 1.48, 0], 'dome').part('core', [X, 0.7, 0]).part('rotor', [X, 0.7, 0]).part('lamps', [X, 1.3, 0], 'dome');
  for (const name of PETALS) b.part(name, [X, 1.3, 0], 'dome');
  b.part('ringA', [X, 0.7, 0]).part('ringB', [X, 0.7, 0]).part('charge', [X, 1.3, 0], 'dome').part('pistons', [X, 0.64, 0]);
  const on = (part: string): Put => (g, s) => { b.add(part, g.translate(X, 0, 0), s); };
  const put = on('body');
  base();
  umbilicals((g, s) => { b.add('body', g, s); }, EMBER, [[[-0.3, 0.3, -0.36], [-0.56, 0.38, -0.39]], [[-0.3, 0.3, 0.12], [-0.6, 0.38, 0.12]]]);
  core();
  dome();

  return b.build({ height: 1.55, radius: 1.05 }, (p, s) => {
    const time = s.time;
    const busy = s.busy;
    const live = smooth((s.build - 0.93) / 0.07);
    // Heartbeat: two soft beats and a rest when idle, a hard fast throb at work
    const rest = (time * 0.42 + s.seed) % 1;
    const calm = smooth(1 - Math.abs(rest - 0.2) / 0.13) + 0.6 * smooth(1 - Math.abs(rest - 0.5) / 0.13);
    const race = (time * 1.9) % 1;
    const throb = smooth(race / 0.12) * (1 - smooth((race - 0.12) / 0.7));
    const beat = lerp(calm * 0.35, 0.45 + 0.55 * throb, busy) * live;
    // The armour of the dome opens a crack with every beat and shows the fire beneath
    const open = (lerp(0.01 * calm, 0.032 + 0.028 * throb, busy) + 0.02 * s.open) * live;
    for (let i = 0; i < 4; i++) {
      const petal = p[PETALS[i]];
      petal.x = open * (i === 0 || i === 1 ? 0.62 : -0.62);
      petal.z = open * (i === 0 || i === 3 ? 0.62 : -0.62);
      petal.y = open * 0.75;
    }
    p.dome.y = busy * (0.03 + 0.012 * throb);
    p.iris.ry = time * 0.3 + busy * ((time * 2.7) % (Math.PI / 2));
    p.iris.y = -0.02 + 0.03 * beat;
    p.charge.y = -0.03 + 0.03 * Math.min(1, beat * 2.2);
    p.core.sx = p.core.sz = 1 + 0.03 * beat;
    // Rings travel up and down the core against each other
    p.ringA.y = Math.sin(time * 0.9) * 0.12 + busy * 0.1 * Math.sin(time * 7);
    p.ringB.y = -p.ringA.y;
    p.rotor.ry = -(time * 0.5 + busy * ((time * 6.5) % (Math.PI / 3)));
    p.lamps.y = blink(time, s.open > 0.2 ? 0.25 : 1.5, 0.45, s.seed) ? 0 : -0.05;
    if (s.death > 0) cave(p, s.death);
  });

  function base(): void {
    put(prism(octagon(0.62, 0.3), [[0, 0], [0.12, 0], [0.2, 0.08]]), S.frame);
    // Four faceted buttresses on the diagonals
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const boot: P2[] = [[-0.26, 0.86], [0.26, 0.86], [0.37, 0.7], [0.25, 0.4], [-0.25, 0.4], [-0.37, 0.7]];
      const rings = courses(boot, [[0, 0.02], [0.03, 0], [0.2, 0], [0.4, [0.17, 0.13, 0.05, 0, 0.05, 0.13]], [0.43, [0.2, 0.16, 0.08, 0.02, 0.08, 0.16]]]);
      const add: Put = (g, s) => put(g.rotateY(a), s);
      add(skin(rings), GREY);
      for (const k of [0, 1, 5]) {
        const f = Face.between(rings[2], rings[3], k);
        add(f.plate(0.03, 0.05, 0.97, 0.96, { h: 0.025 }), k ? DECK : T.pale);
        add(Face.between(rings[1], rings[2], k).plate(0.06, 0.15, 0.94, 0.85, { h: 0.015 }), k ? SLATE : DECK);
      }
      // Access hatch with a painted warning bar on the outer slope
      const slope = Face.between(rings[2], rings[3], 0);
      add(slope.plate(0.3, 0.22, 0.7, 0.66, { h: 0.036, sink: -0.015, margin: 0, cut: 0.025 }), SLATE);
      add(slope.plate(0.36, 0.38, 0.64, 0.5, { h: 0.045, sink: -0.025, margin: 0 }), S.steel);
      for (let k = 0; k < 4; k++) add(slope.plate(0.2 + k * 0.16, 0.76, 0.28 + k * 0.16, 0.86, { h: 0.029, bevel: 0.002, sink: -0.015, margin: 0 }), OCHRE);
      const top = Face.floor(-0.16, 0.16, 0.44, 0.62, 0.43);
      add(top.plate(0, 0, 1, 1, { h: 0.025, cut: 0.03 }), SLATE);
      for (const x of [-0.09, 0, 0.09]) add(chip(0.045, 0.012, 0.1).translate(x, 0.458, 0.53), S.steel);
    }
    // Team-coloured pods between them, each with a charge readout
    for (let i = 0; i < 4; i++) {
      const add: Put = (g, s) => put(g.rotateY((i * Math.PI) / 2), s);
      const pod: P2[] = [[-0.09, 0.84], [0.09, 0.84], [0.14, 0.74], [0.14, 0.44], [-0.14, 0.44], [-0.14, 0.74]];
      const rings = courses(pod, [[0, 0.01], [0.02, 0], [0.24, 0], [0.42, [0.14, 0.09, 0.02, 0, 0.02, 0.09]], [0.45, [0.17, 0.11, 0.04, 0.02, 0.04, 0.11]]]);
      add(skin(rings), S.armor);
      const f = Face.between(rings[1], rings[2], 0);
      add(f.plate(0.12, 0.08, 0.88, 0.92, { h: 0.012, margin: 0 }), S.gunmetal);
      add(f.plate(0.25, 0.5, 0.75, 0.84, { h: 0.02, margin: 0 }), PLASMA);
      for (let k = 0; k < 3; k++) add(f.plate(0.25, 0.14 + k * 0.1, 0.75, 0.2 + k * 0.1, { h: 0.02, margin: 0 }), S.steel);
      const brow = Face.between(rings[2], rings[3], 0);
      add(brow.plate(0.2, 0.2, 0.8, 0.85, { h: 0.012, margin: 0 }), S.armorDark);
    }
  }

  function core(): void {
    put(cylinder(0.36, 0.4, 0.26, 20).translate(0, 0.32, 0), SLATE);
    put(lathe([[0.37, 0.44], [0.41, 0.46], [0.41, 0.5], [0.36, 0.52]], 20, true), S.steel);
    const glow = on('core');
    glow(rod(0.27, 0.55, 20).translate(0, 0.785, 0), SMOKED);
    for (const y of [0.57, 0.79, 1.01]) glow(lathe([[0.275, y - 0.03], [0.3, y - 0.02], [0.3, y + 0.02], [0.275, y + 0.03]], 20, true), PLASMA);
    for (const [part, y] of [['ringA', 0.72], ['ringB', 0.86]] as const) on(part)(lathe([[0.275, y - 0.035], [0.315, y - 0.025], [0.315, y + 0.025], [0.275, y + 0.035]], 20, true), S.brass);
    const spin = on('rotor');
    for (let i = 0; i < 6; i++) spin(block(0.05, 0.53, 0.045, { bevel: 0.01 }).translate(0, 0.785, 0.325).rotateY((i * Math.PI) / 3), S.gunmetal);
    on('pistons')(lathe([[0.3, 1.05], [0.4, 1.08], [0.4, 1.12], [0.3, 1.13]], 20, true), S.steel);
    // Coolant columns under the dome's four clamps, each with a hazard-framed service box
    for (let i = 0; i < 4; i++) {
      const add: Put = (g, s) => put(g.rotateY((i * Math.PI) / 2), s);
      add(cylinder(0.085, 0.095, 0.36, 10).translate(0, 0.6, 0.47), SLATE);
      add(lathe([[0.09, 0.5], [0.105, 0.51], [0.105, 0.54], [0.09, 0.55]], 10, true), S.steel);
      on('pistons')(rod(0.058, 0.4, 10).translate(0, 0.94, 0.47).rotateY((i * Math.PI) / 2), S.steel);
      add(cylinder(0.08, 0.075, 0.06, 10).translate(0, 0.8, 0.47), S.brass);
      if (i === 0 || i === 1) {
        add(block(0.24, 0.24, 0.12, { bevel: 0.025 }).translate(0, 0.58, 0.585), OCHRE);
        add(block(0.17, 0.17, 0.02, { bevel: 0.006 }).translate(0, 0.58, 0.648), DECK);
        for (const s of [1, -1]) add(chip(0.03, 0.1, 0.012).translate(0.045 * s, 0.58, 0.662), T.black);
        add(chip(0.05, 0.025, 0.012).translate(0, 0.632, 0.662), PLASMA);
      }
      on('pistons')(strut([0.17, 0.44, 0.42], [0.13, 1.1, 0.4], 0.024, 7).rotateY((i * Math.PI) / 2), S.brass);
    }
  }

  function dome(): void {
    const seat = on('dome');
    const add: Put = (g, s) => seat(g.scale(DOME, 1, DOME).translate(0, LIFT, 0), s);
    const rings = [level(octagon(0.42, 0.2), 0.95), level(octagon(0.61, 0.26), 1.0), level(octagon(0.64, 0.27), 1.05), level(octagon(0.62, 0.26), 1.13), level(octagon(0.48, 0.2), 1.28), level(octagon(0.27, 0.115), 1.37)];
    add(skin(rings), SLATE);
    for (let i = 0; i < 8; i++) {
      const wall = Face.between(rings[2], rings[3], i);
      const low = Face.between(rings[3], rings[4], i);
      const high = Face.between(rings[4], rings[5], i);
      if (i % 2) {
        // Fire under the armour, visible in the cracks
        add(low.plate(0, 0, 1, 1, { h: 0.012, bevel: 0.002, margin: 0 }), PLASMA);
        add(high.plate(0, 0, 1, 0.8, { h: 0.012, bevel: 0.002, margin: 0 }), PLASMA);
        const petal: Put = (g, s) => on(PETALS[(i - 1) / 2])(g.scale(DOME, 1, DOME).translate(0, LIFT, 0), s);
        // Broad team plates on the diagonals
        add(wall.plate(0.02, 0, 0.98, 1, { h: 0.035, margin: 0.008 }), S.armor);
        petal(low.plate(0.0, 0, 1, 1, { h: 0.05, margin: 0.004, sink: 0.01, back: true }), PLATE);
        for (const x of [0.25, 0.75]) petal(low.stud(rod(0.022, 0.16, 7), ...low.local(x, 0.5), -0.06), S.steel);
        petal(high.plate(0, 0, 1, 0.8, { h: 0.05, margin: 0.004, sink: 0.01, back: true }), S.armor);
        petal(high.stud(rod(0.022, 0.16, 7), ...high.local(0.5, 0.4), -0.06), S.steel);
        petal(low.plate(0.32, 0.3, 0.68, 0.72, { h: 0.055, sink: -0.035, margin: 0 }), S.armorDark);
        add(Face.between(rings[1], rings[2], i).plate(0.05, 0.1, 0.95, 0.9, { h: 0.014 }), GREY);
      } else {
        // Grey spokes with a clamp gripping the coolant column
        add(low.plate(0.08, 0, 0.92, 1, { h: 0.05, margin: 0.004 }), DECK);
        add(low.plate(0.24, 0.16, 0.76, 0.8, { h: 0.062, sink: -0.04, margin: 0, cut: 0.03 }), GREY);
        for (const t of [0.34, 0.48, 0.62]) add(low.plate(0.34, t - 0.035, 0.66, t + 0.035, { h: 0.07, sink: -0.05, margin: 0 }), S.gunmetal);
        add(high.plate(0.08, 0, 0.92, 0.8, { h: 0.045, margin: 0.004 }), DECK);
        on('charge')(high.plate(0.28, 0.16, 0.72, 0.6, { h: 0.058, sink: -0.02, margin: 0 }).scale(DOME, 1, DOME).translate(0, LIFT, 0), EMBER);
        const claw: Put = (g, s) => add(g.rotateY((i / 2) * (Math.PI / 2)), s);
        for (const s of [1, -1]) claw(block(0.075, 0.27, 0.16, { bevel: 0.02, taper: [1, 1.15] }).translate(0.145 * s, 0.99, 0.61), S.armor);
        claw(block(0.36, 0.09, 0.2, { bevel: 0.025, taper: [0.94, 0.7], shear: [0, -0.03] }).translate(0, 1.155, 0.6), S.armor);
        claw(block(0.19, 0.26, 0.15, { bevel: 0.025 }).translate(0, 0.985, 0.59), S.gunmetal);
        for (let k = 0; k < 3; k++) claw(chip(0.13, 0.018, 0.016).translate(0, 0.94 + k * 0.045, 0.667), S.steel);
        claw(cylinder(0.05, 0.06, 0.05, 10).translate(0, 0.84, 0.56), OCHRE);
      }
    }
    for (const s of [1, -1]) {
      add(cylinder(0.026, 0.032, 0.025, 8).translate(0.55 * s, 1.262, 0), S.gunmetal);
      on('lamps')(rod(0.019, 0.035, 8, 0.012).translate(0.55 * s, 1.282, 0), S.lightRed);
    }
    // Lens well
    add(lathe([[0.27, 1.35], [0.265, 1.4], [0.235, 1.42], [0.19, 1.42], [0.175, 1.37], [0, 1.37]], 24, true), GREY);
    const turn = on('iris');
    const iris: Put = (g, s) => turn(g.scale(DOME, 1, DOME).translate(0, LIFT, 0), s);
    iris(lathe([[0.172, 1.37], [0.172, 1.4], [0.14, 1.4], [0.14, 1.37]], 24, true), OCHRE);
    iris(lathe([[0.125, 1.372], [0.1, 1.39], [0.05, 1.402], [0, 1.405]], 18), PLASMA);
    for (let i = 0; i < 4; i++) iris(chip(0.03, 0.012, 0.07).translate(0, 1.402, 0.1).rotateY((i * Math.PI) / 2), S.gunmetal);
    for (let i = 0; i < 8; i++) add(cylinder(0.012, 0.015, 0.014, 6, 0).translate(0, 1.425, 0.213).rotateY((i * Math.PI) / 4 + 0.39), S.steel);
  }
}

/** Rally beacon: tripod projector with a floating marker and turning pennants. */
export function rallyFlag(): Model {
  const b = new ModelBuilder();
  b.part('base').part('marker', [0, 0.62, 0]).part('halo', [0, 0.2, 0]);
  const r = new Rig(b, 'base');
  r.add(cylinder(0.11, 0.15, 0.06, 12), S.gunmetal, [0, 0.05, 0]);
  radial(3, 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.06, 0.04, 0.16, { bevel: 0.012 }), S.armor, [0, 0.035, 0.18]);
    f.add(block(0.05, 0.025, 0.05, { bevel: 0.008 }), S.hazard, [0, 0.06, 0.24]);
  });
  r.add(cylinder(0.06, 0.09, 0.05, 12), T.pale, [0, 0.1, 0]);
  r.add(rod(0.04, 0.02, 10), T.windowBlue, [0, 0.13, 0]);
  r.add(rod(0.01, 0.4, 5), T.windowBlue, [0, 0.33, 0]);
  const m = r.on('marker');
  m.add(rod(0.014, 0.3, 6), S.steel, [0, 0.64, 0]);
  m.add(lathe([[0, 0.44], [0.055, 0.52], [0, 0.6]], 4, true), T.windowBlue);
  const pennant = plate([[0, 0.08], [0.24, 0.0], [0.17, -0.02], [0.24, -0.05], [0, -0.09]], 0.018, 0.005);
  radial(2, 0, (a) => m.frame([0, 0, 0], a).add(pennant, S.armor, [0.014, 0.71, 0]).add(chip(0.012, 0.17, 0.026), T.mark, [0.02, 0.705, 0]));
  m.add(rod(0.022, 0.04, 6, 0.004), T.windowBlue, [0, 0.81, 0]);
  r.on('halo').add(lathe([[0.15, 0.195], [0.17, 0.195], [0.17, 0.205], [0.15, 0.205]], 20, true), T.windowBlue);
  return b.build({ height: 0.84, radius: 0.28 }, (p, s) => {
    p.marker.ry = s.time * 1.6;
    p.marker.y = Math.sin(s.time * 2.2) * 0.02;
    const t = (s.time * 0.7) % 1;
    p.halo.y = t * 0.28;
    p.halo.sx = p.halo.sz = 1 - t * 0.75;
  });
}

/** Light tubular scaffold round a 3x3 site: corner masts, two ledger levels, planks and work lights. */
export function bunkerScaffold(): Model {
  const b = new ModelBuilder();
  b.part('frame');
  const r = new Rig(b, 'frame');
  const e = 1.36;
  const steel = tint(S.steel, 0x7a828a);
  radial(4, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    // Corner mast (right-hand corner of each side)
    f.add(slab(0.24, 0.06, 0.24, 0.05, 0.015), S.gunmetal, [e, 0.03, e]);
    f.add(rod(0.04, 1.4, 6), S.hazard, [e, 0.72, e]);
    f.add(block(0.13, 0.1, 0.13, { bevel: 0.02 }), S.armor, [e, 1.38, e]);
    // Mid posts, ledgers and cross braces
    f.add(rod(0.026, 1.3, 5), steel, [0, 0.65, e]);
    for (const y of [0.66, 1.3]) {
      f.add(rod(0.026, e * 2, 5), y > 1 ? S.hazard : steel, [0, y, e], [0, 0, Math.PI / 2]);
      f.add(chip(0.07, 0.07, 0.07), S.gunmetal, [0, y, e]);
    }
    const len = Math.hypot(e, 0.64);
    const lean = Math.atan2(0.64, e);
    f.add(rod(0.016, len, 4), steel, [e / 2, 0.98, e], [0, 0, Math.PI / 2 - lean]);
    f.add(rod(0.016, len, 4), steel, [-e / 2, 0.98, e], [0, 0, Math.PI / 2 + lean]);
    f.add(rod(0.016, len, 4), steel, [e / 2, 0.34, e], [0, 0, Math.PI / 2 + lean]);
    f.add(rod(0.016, len, 4), steel, [-e / 2, 0.34, e], [0, 0, Math.PI / 2 - lean]);
    // Plank decks on alternating halves
    const side = i % 2 ? 1 : -1;
    f.add(chip(1.2, 0.03, 0.17), T.mid, [0.66 * side, 0.69, e - 0.1]);
    f.add(chip(1.2, 0.012, 0.03), S.hazard, [0.66 * side, 0.71, e - 0.03]);
    for (const x of [0.3, 0.66, 1.02]) f.add(chip(0.03, 0.02, 0.18), S.gunmetal, [x * side, 0.675, e - 0.1]);
    // Work light aimed at the site
    f.add(block(0.14, 0.1, 0.07, { bevel: 0.018 }), S.gunmetal, [e - 0.02, 1.47, e - 0.02], [0.5, Math.PI * 1.25, 0]);
    f.add(chip(0.1, 0.06, 0.02), S.lightWarm, [e - 0.05, 1.455, e - 0.05], [0.5, Math.PI * 1.25, 0]);
  });
  return b.build({ height: 1.5, radius: 1.7 });
}
