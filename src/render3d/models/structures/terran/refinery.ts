import { block, cylinder, horn, lathe, lerp, ModelBuilder, plate, S, smooth, sphere, TAU, tint, type Model, type Poses, type AnimState, type Vec3 } from '../../../kit';
import { Detail } from '../../../kit/surfaces';
import { chip, digits, hazard, lamp, loft, radial, rod, slab, T } from './parts';
import { arc, band, boltCircle, cutRect, duct, fract, Frame, grab, indexed, inset, louvre, offsetOutline, power, resize, rim, segments, spin } from './worksKit';

const GAS = tint(S.lightGreen, 0x22e25e, { glow: 1.5 });
const GAS_DEEP = tint(S.lightGreen, 0x0f9a3a, { glow: 0.8 });
/** Walls lit by the gas, from right beside it to almost dark. */
const LIT = [
  tint(S.lightGreen, 0x17c04a, { glow: 0.95 }), tint(S.lightGreen, 0x109038, { glow: 0.6 }),
  tint(S.lightGreen, 0x0c5f27, { glow: 0.36 }), tint(S.lightGreen, 0x0c3a1c, { glow: 0.18, rough: 0.6 }),
] as const;
const FLUID = tint(S.acid, 0x25dd5c, { glow: 1.25 });
const WELL = tint(S.acid, 0x10c43e, { glow: 1.05 });
const FLUID_DIM = tint(S.acid, 0x12923c, { glow: 0.55 });
/** Sight glass of the gas lines: nearly dark until a slug runs through. */
const LINE_GLASS = tint(S.acid, 0x0a4a20, { glow: 0.22 });
const FLAME = tint(S.lightGreen, 0x9dff6a, { glow: 2.6 });
const VALVE = tint(S.hazard, 0xb8371f);
const BRASS = tint(S.brass, 0xb0721e, { metal: 0.55, rough: 0.45 });
const BRASS_DARK = tint(S.brass, 0x5e3c14, { metal: 0.6, rough: 0.5 });
const PALE_WORN = tint(S.hull, 0x8b9398, { metal: 0.5, rough: 0.5 });

const STACK_Z = -0.42;
const SIDE_X = 0.65;
const PUMP_Z = 0.6;
const WHEEL_Y = 0.33;
const FLARE: Vec3 = [-0.44, 1.56, -0.85];
/** Gas line from each pump over the gap into the bay: start, bend and end of a quadratic curve. */
const LINE: readonly [Vec3, Vec3, Vec3] = [[0.55, 0.2, 0.44], [0.47, 0.82, 0.42], [0.2, 0.56, 0.42]];
const BUBBLES = 5;

/**
 * Gas works capping a geyser: flared cooling stack full of glowing vapour, a loading bay in front of it,
 * and on each flank a filter tower, a brass-capped canister and a pump.
 */
export function refinery(): Model {
  const b = new ModelBuilder();
  b.part('body').part('light', [0, 0.35, 0.3]).part('boost', [0, 0.3, 0.3])
    .part('stack', [0, 0.86, STACK_Z]).part('swirl', [0, 1.09, STACK_Z], 'stack').part('gas', [0, 1.09, STACK_Z], 'stack').part('ring', [0, 1.36, STACK_Z], 'stack').part('well', [0, 1.07, STACK_Z], 'stack').part('throat', [0, 1.0, STACK_Z], 'stack')
    .part('flame', FLARE).part('valve', [-0.11, 0.6, 0.39]).part('lamps', [0, 0.5, 0]);
  for (let i = 0; i < BUBBLES; i++) b.part(`bubble${i}`, [0, 1.09, STACK_Z], 'stack');
  for (const i of [0, 1]) {
    const x = i ? -1 : 1;
    b.part(`tower${i}`, [0.84 * x, 0.14, -0.44]).part(`sleeve${i}`, [SIDE_X * x, 0.6, 0.13]).part(`tank${i}`, [SIDE_X * x, 0.3, 0.13])
      .part(`wheel${i}`, [SIDE_X * x, WHEEL_Y, PUMP_Z]).part(`piston${i}`, [SIDE_X * x, WHEEL_Y, PUMP_Z]);
    for (const j of [0, 1]) b.part(`slug${i}${j}`, [LINE[0][0] * x, LINE[0][1], LINE[0][2]]);
  }
  const r = new Frame(b, 'body');

  foundation(r);
  stack(r);
  flare(r);
  bay(r);
  for (const i of [0, 1]) flank(i ? r.flip() : r, i);

  return b.build({
    fit: 1.45, height: 1.75, radius: 1.05,
    exhausts: [{ part: 'tower0', at: [0.67, 1.3, -0.64] }, { part: 'tower1', at: [-0.67, 1.3, -0.64] }],
  }, animate);
}

const SLEEVES = ['sleeve0', 'sleeve1'] as const;
const TANKS = ['tank0', 'tank1'] as const;
const WHEELS = ['wheel0', 'wheel1'] as const;
const PISTONS = ['piston0', 'piston1'] as const;
const SLUGS = ['slug00', 'slug01', 'slug10', 'slug11'] as const;
const BUBBLE = ['bubble0', 'bubble1', 'bubble2', 'bubble3', 'bubble4'] as const;

/** `busy`: workers are fetching gas. `alt`: the geyser has run dry, everything stops and goes dark. */
function animate(p: Poses, s: AnimState): void {
  const t = s.time + s.seed * 20;
  const flow = 1 - smooth(s.alt);
  const lit = power(t, s.build, s.health, s.death) * flow;
  const live = s.build < 1 || s.death > 0 ? 0 : flow;
  const w = s.busy * live;

  resize(p.light, lit);
  resize(p.throat, lit);
  resize(p.boost, lit * smooth(w));
  // The bowl simmers; while pumped it stands higher and turns faster
  p.gas.y = -0.03 + 0.07 * w + 0.008 * Math.sin(t * 2.3) - 0.3 * (1 - flow);
  p.swirl.y = p.gas.y + 0.018 * w;
  p.swirl.ry = spin(t, 0.35, 1.5, w, 3);
  p.well.y = p.gas.y - 0.05 * (1 - smooth(w));
  p.well.sx = p.well.sz = Math.max(0.001, smooth(w));
  p.ring.y = -0.05 * (1 - smooth(w) * lit);
  p.ring.ry = t * 1.7;
  for (let i = 0; i < BUBBLES; i++) {
    const q = p[BUBBLE[i]];
    const c = t / 1.9 + i / BUBBLES;
    const n = Math.floor(c);
    const u = c - n;
    const a = (n * BUBBLES + i) * 2.39996;
    const reach = 0.08 + 0.13 * fract(a * 1.7);
    q.x = Math.sin(a) * reach;
    q.z = Math.cos(a) * reach;
    q.y = p.gas.y;
    // Swells slowly, bursts at once
    resize(q, live * (0.6 + 0.6 * w) * (u < 0.85 ? smooth(u / 0.85) : 1 - (u - 0.85) / 0.05));
  }
  const flicker = 0.12 * Math.sin(t * 13) + 0.08 * Math.sin(t * 31);
  p.flame.sx = p.flame.sz = Math.max(0.001, live * (0.5 + 0.5 * w + flicker * 0.5));
  p.flame.sy = Math.max(0.001, live * (0.42 + 0.75 * w + flicker));
  p.flame.rz = 0.12 * Math.sin(t * 2.9) + 0.06 * Math.sin(t * 7.3);
  // Somebody trims the valve: a third of a turn, a rest, and back
  const trim = indexed(t, 3.4, 0.3);
  const leg = Math.floor(trim);
  p.valve.ry = (leg % 2 ? 1 - (trim - leg) : trim - leg) * 2.1;

  for (let i = 0; i < 2; i++) {
    const beat = fract(t * 0.62 + i * 0.5);
    // One stroke: slow draw, quick drop. At rest only the pressure trembles
    const stroke = beat < 0.62 ? smooth(beat / 0.62) : 1 - smooth((beat - 0.62) / 0.16);
    p[SLEEVES[i]].y = -0.012 * (1 + Math.sin(t * 1.3 + i * 2)) * live - 0.085 * stroke * w;
    p[TANKS[i]].y = 0.08 * fract(t * 0.55 + i * 0.4);
    p[TANKS[i]].sx = p[TANKS[i]].sz = lit;
    const turn = TAU * (t * 0.62 + i * 0.5);
    p[WHEELS[i]].rx = spin(t, 0.25, TAU * 0.62, w, 4);
    p[PISTONS[i]].y = 0.022 * Math.sin(turn * 2) * w;
    p[PISTONS[i]].rx = 0.05 * Math.sin(turn * 2 + 0.6) * w;
    for (let j = 0; j < 2; j++) {
      const q = p[SLUGS[i * 2 + j]];
      const u = fract(t * 0.62 + i * 0.5 + 0.35 + j * 0.5);
      const v = 1 - u;
      const side = i ? -1 : 1;
      q.x = side * (v * v * LINE[0][0] + 2 * u * v * LINE[1][0] + u * u * LINE[2][0] - LINE[0][0]);
      q.y = v * v * LINE[0][1] + 2 * u * v * LINE[1][1] + u * u * LINE[2][1] - LINE[0][1];
      q.z = v * v * LINE[0][2] + 2 * u * v * LINE[1][2] + u * u * LINE[2][2] - LINE[0][2];
      resize(q, smooth(w) * smooth(Math.min(u, v) * 7));
    }
  }
  const blip = fract(t / 2);
  p.lamps.y = lit > 0.5 && blip < 0.5 ? 0 : -0.05;
  if (s.death > 0) collapse(p, s.death, t);
}

/** A last surge from the well, then the mouth drops into its drum and the towers lean out. */
function collapse(p: Poses, death: number, t: number): void {
  const surge = Math.sin(Math.min(1, death / 0.22) * Math.PI);
  const fall = smooth((death - 0.12) / 0.45) ** 2;
  const shake = 0.012 * Math.sin(t * 60) * (1 - smooth(death * 2));
  p.gas.y = p.swirl.y = 0.22 * surge - 0.35 * smooth(death * 3 - 0.6);
  resize(p.well, 0.001);
  resize(p.flame, 1.7 * surge);
  p.stack.x = shake + 0.07 * fall;
  p.stack.y = -0.3 * fall;
  p.stack.rx = 0.16 * fall;
  p.stack.rz = -0.3 * fall;
  const lean = smooth((death - 0.2) / 0.5) ** 2;
  p.tower0.rz = -0.2 * lean;
  p.tower0.y = -0.05 * lean;
  p.tower1.rz = 0.1 * lean;
  p.tower1.rx = -0.07 * lean;
  p.sleeve0.y = p.sleeve1.y = -0.12 * lean;
  p.piston0.rx = 0.4 * lean;
  p.piston1.rx = -0.3 * lean;
}

/** Skid deck with sunk gratings, pipes and cable runs between the machines. */
function foundation(r: Frame): void {
  r.add(loft([[0, 1.78, 1.5, 0.22, 0, -0.14], [0.07, 1.78, 1.5, 0.22, 0, -0.14], [0.1, 1.72, 1.44, 0.2, 0, -0.14]]), S.gunmetal);
  r.add(chip(1.5, 0.02, 1.2), T.mid, [0, 0.1, -0.12]);
  for (const f of [r, r.flip()]) {
    // Grating beside the loading bay
    f.add(chip(0.12, 0.012, 0.5), T.black, [0.4, 0.112, 0.3]);
    for (let i = 0; i < 9; i++) f.add(chip(0.12, 0.014, 0.018), S.steel, [0.4, 0.122, 0.08 + i * 0.055]);
    // Skid beams under the rear corners
    f.add(block(0.2, 0.1, 0.34, { bevel: 0.025 }), S.steel, [0.78, 0.06, -0.72]);
    f.add(rod(0.03, 0.03, 6), T.pale, [0.8, 0.12, -0.8]);
  }
  // Rear manifold, seen over the back edge
  r.add(slab(0.9, 0.24, 0.2, 0.05, 0.025), S.gunmetal, [0, 0.2, -0.82]);
  louvre(r.sub([0, 0.325, -0.82]), [0, 0, 0], 0.5, 0.12, 4);
  for (const x of [-0.34, 0.34]) duct(r, [[x, 0.28, -0.82], [x, 0.44, -0.84], [x * 0.75, 0.5, -0.7]], 0.045, S.steel, { segments: 10, cuffs: [0.15, 0.6] });
}

/** Cooling stack: dark skirt, clamped collars, ribbed neck, and a flared mouth glowing from inside. */
function stack(r: Frame): void {
  const f = r.sub([0, 0, STACK_Z]);
  f.add(cylinder(0.44, 0.47, 0.1, 32, 0.02), S.gunmetal, [0, 0.15, 0]);
  segments(f, band(0.3, 0.445, 0.19, 0.34, 0.03), 8, 0.05, T.mid, [0, 0, 0], Math.PI / 8);
  f.add(cylinder(0.385, 0.385, 0.5, 32, 0.01), PALE_WORN, [0, 0.46, 0]);
  // Riveted wrapper plates on the exposed drum
  segments(f, band(0.38, 0.398, 0.37, 0.545, 0.008), 6, 0.07, T.pale, [0, 0, 0], 0.26, 6);
  radial(6, 0.26, (a) => {
    for (const da of [-0.4, 0.4]) for (const y of [0.4, 0.515]) {
      f.add(rod(0.011, 0.014, 6), S.gunmetal, [Math.sin(a + da) * 0.4, y, Math.cos(a + da) * 0.4], [Math.PI / 2, a + da, 0]);
    }
  });
  // Heavy split collar
  segments(f, band(0.3, 0.455, 0.56, 0.74, 0.035), 4, 0.05, S.gunmetal, [0, 0, 0], Math.PI / 4, 9);
  f.add(cylinder(0.425, 0.425, 0.13, 32, 0.005), T.black, [0, 0.65, 0]);
  radial(4, 0, (a) => {
    f.add(block(0.07, 0.15, 0.05, { bevel: 0.012 }), S.steel, [Math.sin(a) * 0.445, 0.65, Math.cos(a) * 0.445], [0, a, 0]);
  });
  segments(f, band(0.3, 0.462, 0.625, 0.675, 0.012), 4, 0.42, S.armor, [0, 0, 0], Math.PI / 4, 8);
  // Ribbed neck
  f.add(cylinder(0.375, 0.4, 0.14, 32, 0.012), S.frame, [0, 0.8, 0]);
  radial(20, 0, (a) => f.add(block(0.032, 0.12, 0.05, { bevel: 0.008, taper: [1, 0.7] }), S.steel, [Math.sin(a) * 0.385, 0.8, Math.cos(a) * 0.385], [0, a, 0]));
  // Flared mouth: outside, lip, throat
  const m = r.on('stack').sub([0, 0, STACK_Z]);
  m.add(lathe([[0.36, 0.86], [0.385, 0.88], [0.385, 0.93], [0.37, 0.95], [0.385, 1.03], [0.45, 1.2], [0.472, 1.235]], 40, true), PALE_WORN);
  m.add(lathe([[0.472, 1.235], [0.492, 1.25], [0.492, 1.33], [0.465, 1.36], [0.375, 1.36], [0.345, 1.335], [0.345, 1.31]], 40, true), T.pale);
  m.add(lathe([[0.345, 1.31], [0.32, 1.27], [0.32, 1.255]], 40, true), S.gunmetal);
  m.add(lathe([[0.324, 1.258], [0.276, 1.06]], 40, true), S.frame);
  const throat = r.on('throat').sub([0, 0, STACK_Z]);
  for (let i = 0; i < 4; i++) throat.add(lathe([[0.32 - i * 0.012, 1.258 - i * 0.048], [0.308 - i * 0.012, 1.21 - i * 0.048]], 40, true), LIT[3 - i]);
  radial(8, Math.PI / 8, (a) => {
    // Lip segments, stiffener fins and inner guide vanes
    m.add(chip(0.012, 0.008, 0.105), S.frame, [Math.sin(a) * 0.42, 1.36, Math.cos(a) * 0.42], [0, a, 0]);
    m.add(block(0.03, 0.2, 0.05, { bevel: 0.008, shear: [0, 0.055] }), S.steel, [Math.sin(a) * 0.4, 1.11, Math.cos(a) * 0.4], [0, a, 0]);
    m.add(block(0.022, 0.15, 0.035, { bevel: 0.005, shear: [0, 0.035] }), T.mid, [Math.sin(a) * 0.29, 1.205, Math.cos(a) * 0.29], [0, a, 0]);
  });
  segments(m, band(0.4, 0.5, 1.268, 1.312, 0.01), 4, 0.9, S.armor, [0, 0, 0], 0, 8);
  m.add(cylinder(0.33, 0.33, 0.02, 28, 0.004), S.frame, [0, 1.03, 0]);
  // Lamp sockets round the lip, and the lit ones that run over them while gas is pumped
  radial(16, Math.PI / 16, (a) => m.add(rod(0.02, 0.012, 8, 0.016), S.gunmetal, [Math.sin(a) * 0.42, 1.363, Math.cos(a) * 0.42]));
  const ring = r.on('ring').sub([0, 0, STACK_Z]);
  radial(4, 0, (a) => {
    for (let i = 0; i < 3; i++) ring.add(arc(band(0.407, 0.433, 1.36, 1.37, 0.003), a + i * 0.2, a + i * 0.2 + 0.14, 3), i === 2 ? GAS : GAS_DEEP);
  });
  // Simmering gas with three streaks winding into the middle, and bubbles that swell and burst
  const gas = r.on('gas').sub([0, 0, STACK_Z]);
  gas.add(lathe([[0.31, 1.08], [0.2, 1.09], [0.1, 1.085], [0, 1.08]], 28), FLUID_DIM);
  // Bright gas that wells up over the dim surface while the pumps run
  r.on('well').sub([0, 0, STACK_Z]).add(lathe([[0.3, 1.075], [0.2, 1.1], [0.1, 1.108], [0, 1.11]], 28), WELL);
  const swirl = r.on('swirl').sub([0, 0, STACK_Z]);
  radial(3, 0, (a) => {
    const arm: Vec3[] = [];
    for (let i = 0; i < 7; i++) {
      const rr = 0.25 - i * 0.035;
      arm.push([Math.sin(i * 0.5) * rr, 0, Math.cos(i * 0.5) * rr]);
    }
    swirl.add(horn(arm, 0.006, 0.026, 6, 14), FLUID, [0, 1.088, 0], [0, a, 0], false, [1, 0.35, 1]);
  });
  for (let i = 0; i < BUBBLES; i++) r.on(`bubble${i}`).sub([0, 0, STACK_Z]).add(sphere(0.055, 10), i % 2 ? FLUID : GAS, [0, 1.09, 0], [0, 0, 0], false, [1, 0.8, 1]);
  // Service ladder on the right shoulder
  const ladder = f.sub([0, 0, 0], [0, 0.95, 0]);
  for (const x of [-0.035, 0.035]) ladder.add(chip(0.012, 0.4, 0.012), S.hazard, [x, 0.38, 0.475]);
  for (let i = 0; i < 6; i++) ladder.add(chip(0.07, 0.01, 0.01), S.hazard, [0, 0.22 + i * 0.065, 0.475]);
}

/** Pilot flare at the back corner: a braced pipe with a burner that never quite goes out. */
function flare(r: Frame): void {
  const f = r.sub([FLARE[0], 0, FLARE[2]]);
  f.add(cylinder(0.06, 0.08, 0.1, 14, 0.012), S.gunmetal, [0, 0.13, 0]);
  f.add(cylinder(0.03, 0.036, 1.32, 12, 0.004), S.steel, [0, 0.82, 0]);
  for (const y of [0.42, 0.78, 1.14]) f.add(cylinder(0.044, 0.044, 0.03, 12, 0.006), S.gunmetal, [0, y, 0]);
  f.add(cylinder(0.042, 0.042, 0.16, 12, 0.004), VALVE, [0, 1.3, 0]);
  f.add(cylinder(0.044, 0.044, 0.05, 12, 0.004), T.pale, [0, 1.3, 0]);
  f.add(lathe([[0.03, 1.46], [0.056, 1.5], [0.062, 1.55], [0.05, 1.56], [0.04, 1.52]], 16, true), S.gunmetal);
  // Clamps to the stack and a gas line up its side
  f.add(block(0.05, 0.05, 0.24, { bevel: 0.01 }), S.steel, [0.09, 0.65, 0.09], [0, 0.785, 0]);
  duct(f, [[0.05, 0.14, 0.02], [0.075, 0.3, 0.0], [0.07, 1.1, 0.0], [0.03, 1.2, 0.0]], 0.013, S.brass, { segments: 6 });
  const flame = r.on('flame').sub(FLARE);
  flame.add(lathe([[0.026, -0.03], [0.044, 0.02], [0.04, 0.08], [0.022, 0.15], [0, 0.23]], 12), FLAME);
}

const HOUSE: [number, number][] = [[-0.29, 0], [0.29, 0], [0.31, 0.16], [0.235, 0.44], [0.17, 0.5], [-0.17, 0.5], [-0.235, 0.44], [-0.31, 0.16]];
const MOUTH: [number, number][] = [[-0.225, 0.07], [0.225, 0.07], [0.222, 0.12], [0.165, 0.37], [0.13, 0.405], [-0.13, 0.405], [-0.165, 0.37], [-0.222, 0.12]];

/** Loading bay where the SCVs collect canisters: gabled team-coloured shed with a lit mouth. */
function bay(r: Frame): void {
  const f = r.sub([0, 0.08, 0]);
  const light = f.on('light');
  const boost = f.on('boost');
  const grown = (by: number): [number, number][] => offsetOutline(HOUSE, -by);
  f.add(plate(HOUSE, 0.6, 0.015), S.armor, [0, 0, 0.26]);
  // Hoops
  f.add(plate(grown(0.028), 0.09, 0.014), PALE_WORN, [0, 0, 0.02]);
  f.add(plate(grown(0.018), 0.05, 0.012), S.gunmetal, [0, 0, 0.485]);
  // Tunnel lined in steps from bright to dark, lit back wall and portal frame
  f.add(rim(grown(0.012), offsetOutline(MOUTH, -0.03), 0.24, 0.012), S.armor, [0, 0, 0.62]);
  f.add(rim(offsetOutline(MOUTH, -0.028), offsetOutline(MOUTH, -0.012), 0.2, 0.002), S.frame, [0, 0, 0.67]);
  for (let i = 0; i < 4; i++) light.add(rim(offsetOutline(MOUTH, -0.028), offsetOutline(MOUTH, -0.004 + i * 0.002), 0.05, 0.002), LIT[i], [0, 0, 0.592 + i * 0.048]);
  f.add(plate(MOUTH, 0.02, 0), S.frame, [0, 0, 0.56]);
  light.add(plate(MOUTH, 0.02, 0), GAS_DEEP, [0, 0, 0.566]);
  boost.add(plate(offsetOutline(MOUTH, 0.02), 0.02, 0), GAS, [0, 0, 0.573]);
  boost.add(chip(0.3, 0.014, 0.18), GAS_DEEP, [0, 0.092, 0.68]);
  light.add(slab(0.24, 0.014, 0.23, 0.05, 0.004), GAS, [0, 0.225, 0.577], [Math.PI / 2, 0, 0]);
  for (const x of [-0.05, 0.05]) f.add(chip(0.014, 0.32, 0.02), S.gunmetal, [x, 0.23, 0.592]);
  f.add(chip(0.36, 0.014, 0.02), S.gunmetal, [0, 0.27, 0.592]);
  f.add(rim(grown(0.034), MOUTH, 0.09, 0.02, 0.18), T.pale, [0, 0, 0.8]);
  // Roller floor running out onto the sill, with a light line on either side
  f.add(chip(0.42, 0.02, 0.24), S.frame, [0, 0.066, 0.69]);
  for (let i = 0; i < 6; i++) f.add(rod(0.014, 0.32, 6), S.steel, [0, 0.082, 0.595 + i * 0.04], [0, 0, Math.PI / 2]);
  // Canister waiting in the mouth
  f.add(cylinder(0.05, 0.05, 0.15, 12, 0.012), T.pale, [0, 0.165, 0.68]);
  light.add(cylinder(0.054, 0.054, 0.05, 12, 0.008), GAS, [0, 0.165, 0.68]);
  // Sill: sloped ramp, stripes and two guide jaws
  f.add(plate([[-0.08, -0.08], [0.06, -0.08], [0.05, -0.02], [-0.08, 0.075]], 0.4, 0.01), S.gunmetal, [0, 0, 0.89], [0, -Math.PI / 2, 0]);
  hazard(f, [0, 0.036, 0.9], 0.36, 0.085, [0.62, 0, 0]);
  for (const g of [f, f.flip()]) {
    g.add(block(0.075, 0.16, 0.17, { bevel: 0.018, taper: [0.8, 0.55], shear: [0, -0.03] }), T.pale, [0.235, 0.0, 0.87]);
    g.add(chip(0.03, 0.012, 0.05), S.armor, [0.235, 0.082, 0.84]);
    g.on('light').add(chip(0.016, 0.012, 0.2), GAS, [0.185, 0.08, 0.69]);
    // Front roof plates
    g.add(slab(0.13, 0.02, 0.17, 0.025, 0.006), S.armor, [0.085, 0.518, 0.605]);
    const eave = g.sub([0.216, 0.483, 0.62], [0, 0, -0.74]);
    eave.add(slab(0.07, 0.02, 0.15, 0.012, 0.006), S.armor, [0, 0.004, 0]);
    eave.add(chip(0.02, 0.01, 0.09), S.frame, [0, 0.016, 0]);
    g.on('lamps').add(rod(0.016, 0.02, 8, 0.012), S.lightWarm, [0.235, 0.088, 0.79]);
    // Side windows, framed in brass, on the sloping wall
    const wall = g.sub([0.276, 0.3, 0.24], [0, Math.PI / 2, 0]).sub([0, 0, 0], [-0.26, 0, 0]);
    const pane: [number, number][] = [[-0.13, -0.1], [0.13, -0.1], [0.145, -0.07], [0.115, 0.095], [0.09, 0.115], [-0.09, 0.115], [-0.115, 0.095], [-0.145, -0.07]];
    wall.add(rim(offsetOutline(pane, -0.03), pane, 0.06, 0.01), BRASS, [0, 0, 0.012]);
    wall.add(plate(pane, 0.012, 0), S.frame, [0, 0, -0.002]);
    wall.on('light').add(plate(pane, 0.012, 0), GAS_DEEP, [0, 0, 0.004]);
    wall.on('light').add(chip(0.19, 0.06, 0.008), GAS, [0, -0.055, 0.012]);
    wall.on('boost').add(plate(offsetOutline(pane, 0.012), 0.012, 0), GAS, [0, 0, 0.012]);
    for (const x of [-0.055, 0.055]) wall.add(chip(0.012, 0.21, 0.014), S.gunmetal, [x, 0.005, 0.02]);
    // Roof plates, seams and handles
    const slope = g.sub([0.205, 0.472, 0.25], [0, 0, -0.74]);
    slope.add(slab(0.075, 0.02, 0.3, 0.012, 0.006), S.armorDark, [0, 0.002, 0.02]);
    for (const z of [-0.09, 0.13]) slope.add(rod(0.011, 0.02, 6), T.pale, [0, 0.016, z]);
    g.add(block(0.05, 0.13, 0.12, { bevel: 0.012, taper: [0.7, 0.85] }), S.gunmetal, [0.318, 0.1, 0.62]);
    grab(g, [0.262, 0.4, 0.66], 0.08, 0.03, T.pale, [0, Math.PI / 2, -1.2]);
  }
  // Roof furniture: number, marker lamp, hatch
  digits(f, [0.115, 0.506, 0.39], '12', 0.075);
  // Hand valve on the gas main
  f.add(cylinder(0.05, 0.06, 0.03, 16, 0.008), S.gunmetal, [-0.11, 0.51, 0.39]);
  f.add(cylinder(0.02, 0.024, 0.07, 10, 0.003), S.brass, [-0.11, 0.55, 0.39]);
  const wheel = f.on('valve').sub([-0.11, 0.59, 0.39]);
  wheel.add(lathe([[0.055, -0.01], [0.074, -0.01], [0.079, 0], [0.074, 0.012], [0.055, 0.012], [0.055, -0.01]], 20, true), VALVE);
  radial(3, 0, (a) => wheel.add(chip(0.018, 0.012, 0.06), VALVE, [Math.sin(a) * 0.03, 0, Math.cos(a) * 0.03], [0, a, 0]));
  wheel.add(cylinder(0.02, 0.02, 0.03, 8, 0.004), T.pale);
  f.add(slab(0.12, 0.025, 0.07, 0.02, 0.006), T.pale, [0, 0.52, 0.715]);
  lamp(f, [0, 0.54, 0.715], T.window, 0.02);

  // Spine casing carrying the gas main back up into the stack
  const spine = f.sub([0, 0.5, 0.13]);
  spine.add(loft([[-0.04, 0.27, 0.42, 0.04], [0.08, 0.23, 0.3, 0.04, 0, -0.03], [0.1, 0.2, 0.26, 0.035, 0, -0.03]]), S.gunmetal);
  const face = spine.sub([0, 0.02, 0.168], [1.1, 0, 0]);
  face.add(slab(0.17, 0.014, 0.1, 0.02, 0.005), S.frame, [0, 0.008, 0]);
  // Own mark: a gas drop
  face.on('light').add(plate([[0, 0.036], [-0.014, 0.01], [-0.021, -0.008], [-0.016, -0.024], [0, -0.031], [0.016, -0.024], [0.021, -0.008], [0.014, 0.01]], 0.008, 0.001), GAS, [0, 0.018, 0], [-Math.PI / 2, 0, 0]);
  duct(r, [[0, 0.62, 0.1], [0, 0.72, 0.1], [0, 0.79, 0.04], [0, 0.79, -0.04]], 0.098, S.steel, { segments: 20, steps: 20, cuffs: [0.12, 0.42, 0.68], cuffWidth: 0.03 });
  const socket = r.sub([0, 0.79, 0.0], [Math.PI / 2, 0, 0]);
  socket.add(cylinder(0.14, 0.14, 0.06, 20, 0.014), S.gunmetal, [0, -0.045, 0]);
  boltCircle(socket, [0, -0.012, 0], 0.122, 8, 0.012);
}

/** Filter tower, canister and pump of one side. */
function flank(f: Frame, i: number): void {
  // Raised side deck in team colour, with an octagonal apron for the pump
  f.add(loft([[0.02, 0.5, 1.0, 0.07, 0.66, -0.36], [0.13, 0.5, 1.0, 0.07, 0.66, -0.36], [0.155, 0.46, 0.96, 0.06, 0.66, -0.36]]), S.armor);
  f.add(loft([[0, 0.54, 0.58, 0.17, SIDE_X, PUMP_Z], [0.1, 0.54, 0.58, 0.17, SIDE_X, PUMP_Z], [0.125, 0.5, 0.54, 0.16, SIDE_X, PUMP_Z]]), S.gunmetal);
  f.add(loft([[0.12, 0.44, 0.48, 0.14, SIDE_X, PUMP_Z], [0.145, 0.44, 0.48, 0.14, SIDE_X, PUMP_Z], [0.155, 0.42, 0.46, 0.13, SIDE_X, PUMP_Z]]), S.armor);
  buttresses(f);
  tower(f, i);
  canister(f, i);
  pump(f, i);
}

/** Pale armoured feet around the pump apron. */
function buttresses(f: Frame): void {
  for (const [yaw, w, d] of [[0.55, 0.22, 0.31], [Math.PI / 2 + 0.05, 0.2, 0.28], [-0.62, 0.15, 0.3]] as const) {
    const g = f.sub([SIDE_X, 0, PUMP_Z], [0, yaw, 0]).sub([0, 0, d]);
    g.add(plate([[0.06, 0], [0.06, 0.05], [-0.035, 0.2], [-0.085, 0.2], [-0.085, 0]], w, 0.014), PALE_WORN, [0, 0, 0], [0, -Math.PI / 2, 0]);
    const front = g.sub([0, 0.125, 0.012], [0.98, 0, 0]);
    front.add(slab(w * 0.7, 0.022, 0.15, 0.03, 0.008), T.pale, [0, 0.006, 0]);
    front.add(chip(w * 0.4, 0.01, 0.022), S.frame, [0, 0.017, -0.02]);
    front.add(chip(w * 0.4, 0.01, 0.034), S.armor, [0, 0.017, 0.035]);
    g.add(slab(w * 0.8, 0.03, 0.045, 0.01, 0.01), S.gunmetal, [0, 0.205, -0.06]);
  }
}

function tower(f: Frame, i: number): void {
  const t = f.on(`tower${i}`).sub([0.67, 0, -0.44]);
  // Dark plinth with side vents
  t.add(loft([[0.13, 0.42, 0.7, 0.05], [0.44, 0.4, 0.66, 0.05], [0.48, 0.35, 0.58, 0.045]]), S.gunmetal);
  inset(t.sub([0.208, 0.3, 0], [Math.PI / 2, Math.PI / 2, 0]), [0, 0, 0], 0.42, 0.22, S.steel, T.black, 0.022, 0.026);
  louvre(t.sub([0.205, 0.3, 0], [Math.PI / 2, Math.PI / 2, 0]), [0, 0, 0], 0.34, 0.15, 5);
  for (const x of [-0.13, 0.13]) t.add(block(0.05, 0.3, 0.05, { bevel: 0.01 }), S.steel, [x, 0.3, 0.345]);
  // Pale housing, slightly narrower toward the top
  t.add(loft([[0.47, 0.36, 0.56, 0.055], [0.96, 0.335, 0.52, 0.05]]), T.pale);
  for (const z of [-0.14, 0.14]) t.add(chip(0.012, 0.36, 0.01), S.frame, [0.178, 0.7, z]);
  const outer = t.sub([0.176, 0.72, 0], [Math.PI / 2, Math.PI / 2, 0]).sub([0, 0, 0], [0.026, 0, 0]);
  outer.add(slab(0.2, 0.024, 0.3, 0.04, 0.008), PALE_WORN);
  outer.add(chip(0.035, 0.012, 0.2), S.frame, [0, 0.012, 0]);
  boltCircle(outer, [0, 0.014, 0], 0.115, 4, 0.01, S.gunmetal, Math.PI / 4);
  // Sight slots on the face toward the camera
  const face = t.sub([0, 0.62, 0.278], [Math.PI / 2 - 0.04, 0, 0]);
  for (const x of [-0.115, 0.115]) {
    face.add(slab(0.05, 0.02, 0.2, 0.012, 0.006), PALE_WORN, [x, 0, 0]);
    face.add(chip(0.02, 0.008, 0.14), S.frame, [x, 0.008, 0]);
    face.on('light').add(chip(0.014, 0.01, 0.12), GAS_DEEP, [x, 0.009, 0]);
  }
  // Hazard belt under the cap
  t.add(loft([[0.95, 0.355, 0.54, 0.05], [0.96, 0.355, 0.54, 0.05], [1.005, 0.355, 0.54, 0.05], [1.015, 0.345, 0.53, 0.05]]), S.gunmetal);
  hazard(t, [0, 0.983, 0.268], 0.25, 0.042, [Math.PI / 2, 0, 0]);
  hazard(t, [0.178, 0.983, 0], 0.42, 0.042, [Math.PI / 2, Math.PI / 2, 0]);
  // Steam pipes behind the cap
  for (const x of [-0.06, 0.06]) {
    t.add(cylinder(0.035, 0.04, 0.12, 12, 0.006), S.gunmetal, [x, 1.22, -0.2]);
    t.add(cylinder(0.026, 0.026, 0.01, 10, 0.002), T.black, [x, 1.279, -0.2]);
  }
  // Cap: chunky lid whose top falls away toward the front
  const profile: [number, number][] = [[-0.29, 0], [0.285, 0], [0.31, 0.03], [0.31, 0.075], [0.24, 0.135], [-0.24, 0.205], [-0.29, 0.17]];
  t.add(plate(profile, 0.38, 0.03), T.pale, [0, 1.01, 0], [0, -Math.PI / 2, 0]);
  const lid = t.sub([0, 1.183, 0], [0.145, 0, 0]);
  lid.add(rim(cutRect(0.27, 0.4, 0.06), cutRect(0.2, 0.33, 0.045), 0.03, 0.008), S.gunmetal, [0, 0.002, 0], [-Math.PI / 2, 0, 0]);
  lid.add(slab(0.205, 0.02, 0.335, 0.045, 0.006), S.armor, [0, -0.002, 0]);
  lid.add(block(0.09, 0.035, 0.24, { bevel: 0.012, taper: [0.7, 0.9] }), T.pale, [0, 0.016, -0.02]);
  for (const x of [-0.07, 0.07]) lid.add(chip(0.012, 0.012, 0.2), S.frame, [x, 0.01, 0]);
  boltCircle(lid, [0, 0.018, 0], 0.17, 4, 0.012, T.pale, 0.62);
  lid.add(slab(0.2, 0.012, 0.03, 0.008, 0.004), S.frame, [0, 0.004, 0.235]);
}

function canister(f: Frame, i: number): void {
  const c = f.sub([SIDE_X, 0, 0.13]);
  c.add(slab(0.32, 0.06, 0.3, 0.09, 0.018), S.steel, [0, 0.18, 0]);
  c.add(cylinder(0.15, 0.155, 0.05, 24, 0.01), S.gunmetal, [0, 0.225, 0]);
  // Glass tank below, painted barrel above
  c.add(cylinder(0.115, 0.115, 0.2, 24, 0.008), T.pale, [0, 0.62, 0]);
  c.add(cylinder(0.092, 0.092, 0.28, 16, 0.002), S.glass, [0, 0.4, 0]);
  c.on('light').add(cylinder(0.1, 0.1, 0.28, 20, 0.002), FLUID_DIM, [0, 0.4, 0]);
  for (const y of [0.275, 0.515]) c.add(cylinder(0.12, 0.12, 0.03, 24, 0.006), S.gunmetal, [0, y, 0]);
  radial(4, Math.PI / 4, (a) => c.add(block(0.022, 0.24, 0.022, { bevel: 0.005 }), S.steel, [Math.sin(a) * 0.108, 0.4, Math.cos(a) * 0.108], [0, a, 0]));
  const tank = f.on(`tank${i}`).sub([SIDE_X, 0, 0.13]);
  for (let n = 0; n < 9; n++) tank.add(sphere(0.011 + (n % 3) * 0.004, 6), GAS, [Math.sin(n * 2.1) * 0.098, 0.3 + (n % 3) * 0.08 + (n % 2) * 0.03, Math.cos(n * 2.1) * 0.098]);
  boltCircle(c, [0, 0.252, 0], 0.135, 8, 0.011);
  // Brass sleeve that rides up and down the barrel, with a striped skirt
  const s = f.on(`sleeve${i}`).sub([SIDE_X, 0, 0.13]);
  s.add(cylinder(0.128, 0.128, 0.07, 24, 0.006), S.hazard, [0, 0.545, 0]);
  radial(10, 0, (a) => s.add(chip(0.032, 0.075, 0.008), T.black, [Math.sin(a) * 0.126, 0.545, Math.cos(a) * 0.126], [0, a, 0.5]));
  segments(s, band(0.12, 0.165, 0.58, 0.7, 0.02), 6, 0.16, BRASS, [0, 0, 0], 0, 3);
  s.add(cylinder(0.146, 0.146, 0.1, 24, 0.008), BRASS_DARK, [0, 0.645, 0]);
  s.add(cylinder(0.15, 0.17, 0.05, 24, 0.012), BRASS, [0, 0.72, 0]);
  radial(6, Math.PI / 6, (a) => s.add(block(0.04, 0.1, 0.045, { bevel: 0.01, taper: [0.8, 0.5] }), BRASS_DARK, [Math.sin(a) * 0.158, 0.635, Math.cos(a) * 0.158], [0, a, 0]));
  boltCircle(s, [0, 0.747, 0], 0.13, 6, 0.012, T.pale);
  // Fixed rod and angular elbow into the tower
  c.add(cylinder(0.075, 0.075, 0.2, 18, 0.008), S.steel, [0, 0.77, 0]);
  const elbow: [number, number][] = [[0.085, 0], [0.085, 0.07], [0.02, 0.14], [-0.2, 0.14], [-0.2, 0.015], [-0.085, 0.015], [-0.085, 0]];
  c.add(plate(elbow, 0.16, 0.018), S.gunmetal, [0, 0.82, 0], [0, -Math.PI / 2, 0]);
  c.add(block(0.18, 0.15, 0.04, { bevel: 0.012 }), S.steel, [0, 0.895, -0.14]);
  c.add(slab(0.09, 0.014, 0.1, 0.018, 0.004), T.pale, [0, 0.965, -0.05]);
  c.add(slab(0.09, 0.014, 0.06, 0.012, 0.004), S.armorDark, [0, 0.932, 0.058], [0.82, 0, 0]);
}

/** Brass pump: a squat crankcase with a turning flywheel and two alternating heads. */
function pump(f: Frame, i: number): void {
  const p = f.sub([SIDE_X, 0, PUMP_Z]);
  p.add(cylinder(0.17, 0.19, 0.05, 24, 0.012), S.gunmetal, [0, 0.175, 0]);
  boltCircle(p, [0, 0.2, 0], 0.155, 8, 0.011);
  p.add(slab(0.2, 0.14, 0.23, 0.05, 0.02, 0.9), BRASS_DARK, [0, 0.26, 0]);
  p.add(cylinder(0.12, 0.12, 0.19, 24, 0.016), BRASS, [0.0, WHEEL_Y, 0], [0, 0, Math.PI / 2]);
  segments(p.sub([0, WHEEL_Y, 0], [0, 0, Math.PI / 2]), band(0.1, 0.134, -0.028, 0.028, 0.008), 5, 0.2, BRASS_DARK, [0, 0, 0], 0, 3);
  // Flywheel outside, drive gear inside
  const w = f.on(`wheel${i}`).sub([SIDE_X, WHEEL_Y, PUMP_Z], [0, 0, Math.PI / 2]);
  w.add(cylinder(0.032, 0.032, 0.36, 10, 0.006), T.pale);
  for (const [y, rr] of [[-0.135, 0.13], [0.13, 0.095]] as const) {
    w.add(lathe([[rr * 0.74, y - 0.022], [rr - 0.006, y - 0.022], [rr, y - 0.016], [rr, y + 0.016], [rr - 0.006, y + 0.022], [rr * 0.74, y + 0.022], [rr * 0.74, y - 0.022]], 24, true), S.gunmetal);
    w.add(cylinder(0.045, 0.045, 0.05, 12, 0.006), BRASS, [0, y, 0]);
    radial(4, 0, (a) => w.add(chip(0.024, 0.02, rr * 0.8), BRASS, [Math.sin(a) * rr * 0.4, y, Math.cos(a) * rr * 0.4], [0, a, 0]));
    radial(12, 0, (a) => w.add(chip(0.022, 0.034, 0.018), S.steel, [Math.sin(a) * (rr + 0.006), y, Math.cos(a) * (rr + 0.006)], [0, a, 0]));
  }
  // Heads: opposed cylinders leaning forward and back
  const heads = f.on(`piston${i}`).sub([SIDE_X, WHEEL_Y, PUMP_Z]);
  for (const s of [1, -1]) {
    const head = p.sub([0, WHEEL_Y, 0], [s * 0.8, 0, 0]);
    head.add(cylinder(0.06, 0.068, 0.14, 16, 0.008), S.gunmetal, [0, 0.13, 0]);
    for (const y of [0.135, 0.16]) head.add(cylinder(0.074, 0.074, 0.013, 16, 0.003), BRASS_DARK, [0, y, 0]);
    const cap = heads.sub([0, 0, 0], [s * 0.8, 0, 0]);
    cap.add(block(0.17, 0.05, 0.12, { bevel: 0.016, taper: [0.85, 0.8] }), BRASS, [0, 0.21, 0]);
    cap.add(chip(0.08, 0.012, 0.03), S.frame, [0, 0.235, 0]);
    for (const x of [-0.06, 0.06]) cap.add(rod(0.012, 0.02, 6), T.pale, [x, 0.238, 0]);
  }
  // Feed hose to the canister, and suction line into the deck
  duct(p, [[0.06, 0.2, -0.12], [0.07, 0.2, -0.2], [0.05, 0.22, -0.3]], 0.03, S.rubber, { segments: 8, cuffs: [0.1, 0.75] });
  // Gas line over the gap into the bay roof; slugs of gas swell through it
  const at = (u: number): [number, number, number] => [0, 1, 2].map((k) => (1 - u) ** 2 * LINE[0][k] + 2 * u * (1 - u) * LINE[1][k] + u * u * LINE[2][k]) as [number, number, number];
  duct(f, [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85, 1].map(at), 0.027, LINE_GLASS, { segments: 10, steps: 20, cuffs: [0.06, 0.36, 0.64, 0.93], cuff: S.brass, cuffWidth: 0.026 });
  for (const j of [0, 1]) f.on(`slug${i}${j}`).add(sphere(0.037, 10), GAS, LINE[0]);
  f.on('lamps').add(rod(0.02, 0.025, 8, 0.015), S.lightWarm, [SIDE_X + 0.2, 0.165, PUMP_Z - 0.13]);
}
