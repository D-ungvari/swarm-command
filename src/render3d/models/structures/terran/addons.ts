import type { BufferGeometry } from 'three';
import { block, cylinder, horn, lathe, ModelBuilder, Pattern, plate, S, smooth, tint, lerp, TAU, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { blink, radial, Rig, slab, T } from './parts';
import { beam, chip, courses, Face, hose, inset, prism, rod, skin, strut, type P2, type Put } from './plating';
import { resize } from './worksKit';

const SERUM = tint(S.lightGreen, 0x18e050, { glow: 1.1 });
const SCREEN = tint(S.lightGreen, 0x22e060, { glow: 0.8 });
const LIQUID = tint(S.acid, 0x12c446, { glow: 0.75 });
/** Serum behind thick glass, the beads of the helix in it, and what is left of both on the deck. */
const VAT = tint(S.acid, 0x18a04e, { glow: 0.3, rough: 0.12 });
const GENE = tint(S.lightGreen, 0xb4ffc4, { glow: 1.1 });
const SPILT = tint(S.acid, 0x1a7a3a, { glow: 0.2 });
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
function umbilicals(put: Put, signal: Surface, roots: readonly [readonly Vec3[], readonly Vec3[]], ribs = 8): void {
  [-0.4, 0.12].forEach((z, i) => {
    const y = 0.5;
    const at = (g: BufferGeometry, x: number): BufferGeometry => g.translate(x, y, z);
    const inside = roots[i][0];
    put(hose([...roots[i], [-0.86, y, z], [-0.97, y, z]], 0.075, ribs, 9), S.steel);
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

/** The tank of the Tech Lab lies across the building, parallel to its front: centre, radius and half length of the glass. */
const TANK = { x: 0.1, y: 0.44, z: -0.2, r: 0.4, half: 0.47 };
const DECK_Y = 0.3;

/** Death of the Tech Lab: the tank swells and bursts, its end caps are blown off, the carriage falls into the cradle, the serum runs out. */
function burst(p: Poses, death: number): void {
  const swell = span(death, 0, 0.1);
  const spent = smooth(span(death, 0.1, 0.18));
  p.vat.sx = p.vat.sy = p.vat.sz = 1 - spent;
  p.vat.y = -0.12 * spent;
  resize(p.swell, (0.94 + 0.2 * swell) * (1 - spent));
  resize(p.helix, 1 - spent);
  const flight = span(death, 0.1, 0.55);
  for (const [cap, way] of [[p.capL, -1], [p.capR, 1]] as const) {
    cap.x = (way > 0 ? 0.06 : 0.3) * flight;
    cap.z = (way > 0 ? 0.42 : 0.3) * flight;
    cap.y = hop(flight, 0.34, way > 0 ? -0.1 : -0.06);
    cap.rz = way * 1.5 * flight;
    cap.ry = 0.3 * flight;
  }
  const drop = span(death, 0.1, 0.6);
  p.gantry.x = 0.1 * drop;
  p.gantry.y = hop(drop, 0.3, -0.07);
  p.gantry.rz = -1.5 * smooth(drop);
  p.gantry.ry = 0.3 * drop;
  const flood = smooth(span(death, 0.12, 0.6));
  p.pool.y = 0;
  p.pool.sx = p.pool.sz = Math.max(0.0001, flood);
  p.pool.sy = 1;
  resize(p.gauge, 0);
  resize(p.screens, death < 0.12 ? 1 : 0);
  p.lamps.y = -0.05;
  resize(p.arcA, 0);
  resize(p.arcB, death > 0.02 && death < 0.1 ? 1 : 0);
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

/** Research add-on: a low laboratory under one long tank of glowing serum, with a double helix turning in it and a scanner riding over it. */
export function techLab(): Model {
  const b = new ModelBuilder();
  const AXIS: Vec3 = [TANK.x, TANK.y, TANK.z];
  const GAUGE = { x: -0.5, y: DECK_Y + 0.055, z: 0.63, length: 0.72 };
  b.part('body').part('vat', AXIS).part('swell', AXIS).part('helix', AXIS).part('gantry', AXIS)
    .part('capL', [TANK.x - TANK.half, TANK.y, TANK.z]).part('capR', [TANK.x + TANK.half, TANK.y, TANK.z])
    .part('screens').part('lamps').part('gauge', [GAUGE.x, GAUGE.y, GAUGE.z]).part('door', [0.5, 0.2, 0.72])
    .part('arcA', AXIS).part('arcB', AXIS).part('arms').part('pool', [TANK.x, DECK_Y + 0.02, TANK.z + 0.2]);
  const put: Put = (g, s) => { b.add('body', g, s); };
  const on = (part: string): Put => (g, s) => { b.add(part, g, s); };
  /** Shapes turned around +Y, laid along the axis of the tank with +Y toward +X. */
  const lie = (part: string): Put => (g, s) => { b.add(part, g.rotateZ(-Math.PI / 2).translate(...AXIS), s); };

  hall();
  umbilicals(on('arms'), SCREEN, [[[-0.66, 0.5, -0.4], [-0.78, 0.5, -0.4]], [[-0.66, 0.5, 0.12], [-0.78, 0.5, 0.12]]], 4);
  tank();
  scanner();
  bench();
  arcs();

  return b.build({ height: 0.98, radius: 1.05 }, (p, s) => {
    const t = s.time;
    // The parent's production sets the scanner going; its own research lights up the whole tank
    const { busy, research: study } = s;
    const live = smooth((s.build - 0.93) / 0.07);
    // Scanner: creeps from end to end at rest, shuttles during production, sweeps slowly over the sample in research
    const travel = lerp(Math.sin(t * 0.33 + s.seed * 6), lerp(Math.sin(t * 2.1), Math.sin(t * 0.9), study), busy);
    p.gantry.x = travel * (TANK.half - 0.1) * live;
    // The helix has two equal strands, so half a turn looks the same
    p.helix.rx = t * 0.35 + busy * ((t * 1.3) % Math.PI);
    // Training: the pumps work and the tank jumps in its cradle
    const pump = busy * (1 - study) * Math.max(0, Math.sin(t * 9));
    p.vat.sy = p.vat.sz = 1 + 0.018 * pump;
    p.helix.sy = p.helix.sz = p.vat.sy + 0.055 * study;
    // Research: the light swells out through the glass
    resize(p.swell, study > 0.02 ? 0.93 + study * (0.1 + 0.012 * Math.sin(t * 6.5)) : 0);
    p.lamps.y = blink(t, s.open > 0.2 ? 0.25 : busy > 0.5 ? 0.5 : 1.3, 0.45, s.seed) ? 0 : -0.05;
    p.door.sy = 1 - 0.85 * s.open;
    // Under construction the hall comes first, then the tank; then the arms slide out to the parent, and the lights go on at the end
    const reach = smooth(span(s.build, 0.7, 0.93));
    p.arms.x = 0.45 * (1 - reach);
    resize(p.arms, reach > 0 ? 1 : 0);
    resize(p.screens, live > 0.5 ? 1 : 0);
    if (live < 1) resize(p.helix, live);
    p.gauge.sx = Math.max(0.0001, s.progress * live);
    resize(p.pool, 0);
    // Discharges run over the glass from cap to cap: one of three bolts at a time, with pauses
    const beat = Math.floor(t * 17);
    const flash = study > 0.6 && (t * 0.9) % 1 < 0.55 ? (beat * 7 + ((beat / 3) | 0)) % 4 : 3;
    resize(p.arcA, flash === 0 || flash === 2 ? 1 : 0);
    p.arcA.rx = flash === 2 ? 1.5 : 0;
    resize(p.arcB, flash === 1 ? 1 : 0);
    if (s.death > 0) burst(p, s.death);
  });

  /** Low cut-cornered hall: grey plinth, sloping team-coloured walls, flat deck. */
  function hall(): void {
    const plan: P2[] = [[-0.6, 0.84], [0.72, 0.84], [0.9, 0.66], [0.9, -0.66], [0.72, -0.84], [-0.6, -0.84], [-0.78, -0.66], [-0.78, 0.66]];
    const rings = courses(plan, [[0, 0.03], [0.02, 0], [0.09, 0], [0.11, 0.03], [DECK_Y, 0.1]]);
    put(skin(rings), SLATE);
    for (let i = 0; i < 8; i++) {
      const wall = Face.between(rings[3], rings[4], i);
      if (i % 2) put(wall.plate(0.04, 0.04, 0.96, 0.96, { h: 0.028 }), DECK);
      else if (i === 0) {
        put(wall.plate(0.0, 0.05, 0.6, 0.95, { h: 0.02 }), S.armor);
        // Strip window of the laboratory
        put(wall.plate(0.05, 0.3, 0.5, 0.74, { h: 0.026, margin: 0, sink: 0 }), T.black);
        for (let k = 0; k < 5; k++) b.add('screens', wall.plate(0.065 + k * 0.087, 0.36, 0.135 + k * 0.087, 0.68, { h: 0.032, margin: 0, sink: 0, bevel: 0.002 }), SCREEN);
      } else for (const [s0, s1] of [[0.01, 0.33], [0.34, 0.66], [0.67, 0.99]] as const) put(wall.plate(s0, 0.05, s1, 0.95, { h: 0.024 }), s0 > 0.3 && s0 < 0.4 ? S.armorDark : S.armor);
    }
    // Corner shoes
    for (const x of [-0.6, 0.72]) for (const z of [0.66, -0.66]) put(block(0.3, 0.1, 0.3, { bevel: 0.03, taper: [0.82, 0.82] }).translate(x, 0.05, z), GREY);
    // Deck: team plates in front and behind, a dark trough under the tank
    const floor = Face.floor(-0.62, 0.74, 0.27, 0.74, DECK_Y);
    put(floor.plate(0, 0.05, 1, 1, { h: 0.02, cut: 0.05 }), T.shell);
    const back = Face.floor(-0.56, 0.68, -0.74, -0.6, DECK_Y);
    put(back.plate(0, 0, 0.49, 1, { h: 0.03 }), S.armor);
    put(back.plate(0.51, 0, 1, 1, { h: 0.03 }), S.armor);
    for (const s of [1, -1]) put(Face.floor(TANK.x + (s > 0 ? 0.6 : -0.74), TANK.x + (s > 0 ? 0.7 : -0.6), -0.58, 0.2, DECK_Y).plate(0, 0, 1, 1, { h: 0.02 }), GREY);
    // Door of the lab, with a lit frame and a step
    put(block(0.32, 0.22, 0.12, { bevel: 0.02, taper: [0.92, 0.8] }).translate(0.5, 0.2, 0.75), DECK);
    put(chip(0.2, 0.15, 0.02).translate(0.5, 0.19, 0.8), SERUM);
    b.add('door', chip(0.2, 0.15, 0.02).translate(0.5, 0.19, 0.812), SLATE);
    b.add('door', chip(0.16, 0.02, 0.012).translate(0.5, 0.2, 0.823), OCHRE);
    put(block(0.26, 0.04, 0.12, { bevel: 0.01 }).translate(0.5, 0.02, 0.86), OCHRE);
  }

  /** Long glass vat in a cradle, armoured round caps on its ends, the arms plugged into the left one. */
  function tank(): void {
    const { r, half } = TANK;
    const glass = lie('vat');
    glass(lathe([[r - 0.02, -half - 0.03], [r, -half], [r, -half / 3], [r, half / 3], [r, half], [r - 0.02, half + 0.03]], 28), VAT);
    lie('swell')(lathe([[r - 0.03, -half], [r, -half * 0.7], [r, half * 0.7], [r - 0.03, half]], 24), LIQUID);
    const cap = [[0.02, 0], [r + 0.035, 0], [r + 0.045, 0.02], [r + 0.045, 0.1], [r + 0.02, 0.125], [r - 0.06, 0.2], [r - 0.2, 0.24], [0, 0.245]] as const;
    for (const [name, way] of [['capL', -1], ['capR', 1]] as const) {
      const add: Put = (g, s) => { b.add(name, g.rotateZ(-Math.PI / 2 * way).translate(TANK.x + way * half, TANK.y, TANK.z), s); };
      add(lathe(cap.slice(0, 5), 24, true), S.armor);
      add(lathe(cap.slice(4), 24, true), S.armorDark);
      add(lathe([[r + 0.05, 0.045], [r + 0.052, 0.05], [r + 0.052, 0.072], [r + 0.05, 0.077]], 24, true), OCHRE);
      // Electrode on the crown of the rim
      b.add(name, block(0.09, 0.05, 0.1, { bevel: 0.012 }).translate(TANK.x + way * (half + 0.055), TANK.y + r + 0.05, TANK.z), S.gunmetal);
      add(cylinder(0.12, 0.14, 0.03, 12).translate(0, 0.25, 0), S.gunmetal);
      add(cylinder(0.075, 0.075, 0.02, 10, 0).translate(0, 0.268, 0), OCHRE);
    }
    // Double helix: two strands that shine through just under the glass, with a bead for every rung
    const bead = lathe([[0, -0.012], [0.034, 0], [0, 0.012]], 6);
    const N = 13;
    const length = 2 * (half - 0.04);
    const at = (u: number, turn: number, d: number): Vec3 => { const a = u * Math.PI * 2.5 + turn; return [TANK.x + (u - 0.5) * length, TANK.y + Math.cos(a) * d, TANK.z + Math.sin(a) * d]; };
    for (const turn of [0, Math.PI]) {
      b.add('helix', horn(Array.from({ length: 21 }, (_, i) => at(i / 20, turn, r - 0.002)), 0.017, 0.017, 4, 40), GENE);
      for (let i = 0; i < N; i++) b.add('helix', bead.clone().rotateX((i / (N - 1)) * Math.PI * 2.5 + turn), GENE, { at: at(i / (N - 1), turn, r) });
    }
    // Cradle: a dark trough and two saddles
    put(prism([[TANK.x - half, TANK.z + r + 0.05], [TANK.x + half, TANK.z + r + 0.05], [TANK.x + half, TANK.z - r - 0.05], [TANK.x - half, TANK.z - r - 0.05]], [[DECK_Y - 0.01, 0], [DECK_Y + 0.05, 0], [DECK_Y + 0.07, 0.02]]), SLATE);
    for (const way of [-1, 1]) {
      put(block(0.12, 0.2, 0.98, { bevel: 0.03, taper: [1, 0.86] }).translate(TANK.x + way * (half + 0.055), DECK_Y + 0.09, TANK.z), S.steel);
      for (const z of [-0.42, 0.42]) put(block(0.15, 0.12, 0.09, { bevel: 0.018 }).translate(TANK.x + way * (half + 0.055), DECK_Y + 0.08, TANK.z + z), OCHRE);
    }
    // Manifold the coupling arms run into
    put(block(0.14, 0.32, 0.74, { bevel: 0.035, taper: [0.8, 0.94] }).translate(-0.66, 0.44, -0.14), GREY);
  }

  /** Arch that rides over the tank on two rails, with a light bar toward the glass. */
  function scanner(): void {
    const { r } = TANK;
    const add = on('gantry');
    const N = 9;
    const from = -1.95;
    const at = (i: number, d: number): Vec3 => { const a = from + (i / N) * -2 * from; return [TANK.x, TANK.y + Math.cos(a) * d, TANK.z + Math.sin(a) * d]; };
    for (let i = 0; i < N; i++) {
      add(beam(at(i, r + 0.052), at(i + 1, r + 0.052), 0.1, 0.045, { bevel: 0.01 }, [0, 1, 0.01]), i > 2 && i < 6 ? T.pale : SLATE);
    }
    for (const way of [-1, 1]) for (let i = 2; i < N - 2; i++) {
      const g = beam(at(i, r + 0.03), at(i + 1, r + 0.03), 0.02, 0.03, { bevel: 0.002 }, [0, 1, 0.01]);
      add(g.translate(way * 0.058, 0, 0), SERUM);
    }
    add(block(0.17, 0.07, 0.17, { bevel: 0.02 }).translate(TANK.x, TANK.y + r + 0.085, TANK.z), S.armor);
    for (const z of [-1, 1]) {
      add(block(0.17, 0.09, 0.07, { bevel: 0.015 }).translate(TANK.x, DECK_Y + 0.1, TANK.z + z * (r + 0.06)), OCHRE);
      put(chip(TANK.half * 2, 0.02, 0.03).translate(TANK.x, DECK_Y + 0.075, TANK.z + z * (r + 0.06)), S.steel);
    }
  }

  /** Front deck: a rack of sample flasks, a gauge that fills with the work in hand, and two tilted screens. */
  function bench(): void {
    put(block(0.62, 0.05, 0.17, { bevel: 0.014 }).translate(-0.2, DECK_Y + 0.04, 0.44), SLATE);
    for (let i = 0; i < 5; i++) {
      const x = -0.44 + i * 0.12;
      put(cylinder(0.05, 0.05, 0.02, 10, 0.004).translate(x, DECK_Y + 0.07, 0.44), T.pale);
      b.add('screens', lathe([[0.036, 0], [0.036, 0.03], [0.02, 0.05], [0, 0.055]], 8).translate(x, DECK_Y + 0.075, 0.44), i === 3 ? EMBER : SERUM);
    }
    const { x, y, z, length } = GAUGE;
    put(block(length + 0.06, 0.04, 0.09, { bevel: 0.012 }).translate(x + length / 2, y - 0.02, z), S.gunmetal);
    b.add('gauge', chip(length, 0.02, 0.045).translate(x + length / 2, y + 0.004, z), SERUM);
    // Console
    const desk = (g: BufferGeometry): BufferGeometry => g.rotateX(0.5).translate(0.5, DECK_Y + 0.09, 0.48);
    put(block(0.36, 0.12, 0.2, { bevel: 0.02 }).translate(0.5, DECK_Y + 0.05, 0.46), GREY);
    put(desk(block(0.34, 0.03, 0.2, { bevel: 0.01 })), S.gunmetal);
    for (const s of [1, -1]) b.add('screens', desk(chip(0.13, 0.012, 0.12).translate(0.078 * s, 0.02, 0)), SCREEN);
    for (const [px, pz] of [[-0.52, -0.66], [0.64, 0.66]] as const) {
      put(cylinder(0.03, 0.036, 0.03, 8).translate(px, DECK_Y + 0.035, pz), S.gunmetal);
      b.add('lamps', rod(0.022, 0.035, 8, 0.014).translate(px, DECK_Y + 0.065, pz), S.lightRed);
    }
    // Spilt serum, only seen when the tank has burst
    b.add('pool', cylinder(0.5, 0.52, 0.02, 14, 0).scale(1.25, 1, 0.95).translate(TANK.x, DECK_Y + 0.03, TANK.z + 0.2), SPILT);
  }

  function arcs(): void {
    const reach = TANK.half + 0.02;
    for (const [k, part] of ['arcA', 'arcB'].entries()) {
      const at = (i: number): Vec3 => {
        const u = i / 6;
        const inner = i > 0 && i < 6 ? 1 : 0;
        const a = inner * (0.75 * (k - 1) + 0.28 * Math.sin(i * 2.4 + k * 2.1));
        const d = TANK.r + 0.05 + inner * (0.03 + 0.03 * Math.sin(i * 4.1 + k));
        return [TANK.x + (u * 2 - 1) * reach, TANK.y + Math.cos(a) * d, TANK.z + Math.sin(a) * d];
      };
      for (let i = 0; i < 6; i++) b.add(part, beam(at(i), at(i + 1), 0.034, 0.034, { bevel: 0.002 }), ARC);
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
