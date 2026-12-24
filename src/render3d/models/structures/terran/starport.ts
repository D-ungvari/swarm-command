import { ExtrudeGeometry, Path, Shape, type BufferGeometry } from 'three';
import {
  block, clamp01, cylinder, lathe, lerp, ModelBuilder, Pattern, plate, S, smooth, TAU, tint,
  type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3,
} from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';
import { antenna, blink, chip, digits, dish, fanBlades, fanWell, hazard, loft, radial, railing, Rig, rod, slab, T, vent } from './parts';

const DECK = 0.8;
/** Centre of the landing circle. */
const PZ = 0.27;
/** Radius of the ship lift in the middle of the circle. */
const PIT = 0.4;
/** The service gantries stand either side of the circle. */
const GX = 1.17;
const GZ = 0.22;
/** Pivot of the fuel boom and its yaw toward the lift. */
const BOOM: Vec3 = [-1.08, 1.2, -0.36];
const BOOM_YAW = Math.atan2(-BOOM[0], PZ - BOOM[2]);
/** The ship under construction is authored this far above the lift, clear of everything, so that neither shades the other. */
const SHIP_Y = 1.75;
/** Flames are modelled this short, so they hide in their nozzles, and stretched in flight. */
const FOLD = 0.05;
/** How far the hull climbs when it is airborne. */
const CLIMB = 1.7;
const FLAT = -Math.PI / 2;

const ASPHALT = tint(S.frame, 0x23272c, { metal: 0.25, rough: 0.8 });
const DIM = tint(S.lightBlue, 0x1c5c96, { glow: 0.5 });
const PLATE = tint(S.hull, 0x79828a, { pattern: Pattern.Plain });
const SLATE = tint(S.hull, 0x6c757d, { pattern: Pattern.Plain });
const TILE = tint(S.armor, S.armor.color, { pattern: Pattern.Inset });
/** Zinc primer on the unfinished ship. */
const PRIMER = tint(S.hull, 0xc2c68a, { metal: 0.05, wear: 0.15 });
const HEAT = tint(S.lightWarm, 0xff6a18, { glow: 1.6 });
const JET = tint(S.thruster, 0x5cb4ff, { glow: 3 });
const CORE = tint(S.thruster, 0x90d0ff, { glow: 3.8 });
const ORANGE = tint(S.hazard, 0xe0601a, { metal: 0, rough: 0.85, wear: 0, pattern: Pattern.Plain });
const CLOTH = tint(S.hull, 0xd9d8d0, { metal: 0, rough: 0.85, wear: 0, pattern: Pattern.Plain });

/** Flat curved tile between two radii, centred on local +Z. Lay it down with a pitch of FLAT. */
function sector(r0: number, r1: number, halfAngle: number, h: number, bevel = 0.01, steps = 4): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const outline: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = lerp(-halfAngle, halfAngle, i / steps);
    outline.push([Math.sin(a) * r1, -Math.cos(a) * r1]);
  }
  if (r0 === 0) outline.push([0, 0]);
  else {
    for (let i = steps; i >= 0; i--) {
      const a = lerp(-halfAngle, halfAngle, i / steps);
      outline.push([Math.sin(a) * r0, -Math.cos(a) * r0]);
    }
  }
  return plate(outline, h, bevel);
}

/** Thin raised ring lying on the deck. */
function band(r0: number, r1: number, y0: number, y1: number, segments = 48): BufferGeometry {
  return lathe([[r1, y0], [r1, y1], [r0, y1], [r0, y0]], segments, true);
}

/** Cut-corner slab with a round hole, lying flat: the walkway round the circle. */
function apronPlate(w: number, corner: number, holeRadius: number, holeZ: number, h: number): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const e = w / 2;
  const c = e - corner;
  const shape = new Shape();
  shape.moveTo(-c, -e);
  for (const [x, y] of [[c, -e], [e, -c], [e, c], [c, e], [-c, e], [-e, c], [-e, -c]] as const) shape.lineTo(x, y);
  const hole = new Path();
  hole.absarc(0, -holeZ, holeRadius, 0, TAU, true);
  shape.holes.push(hole);
  return new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 20 }).rotateX(FLAT);
}

/**
 * Airfield on four legs. A round landing circle with a ship lift in its middle fills the deck; an arched hangar, a control
 * tower with a radar and a turbine house stand behind it, and two claw-shaped gantries reach over it from the sides.
 */
export function starport(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.6, 0]);
  const piece = (name: string, at: Vec3, parent = 'body'): void => { b.part(name, at, parent); };
  LEGS.forEach((name, i) => piece(name, [Math.sin(yawOf(i)) * 1.42, 0.45, Math.cos(yawOf(i)) * 1.42]));
  piece('armL', [GX, 0.94, GZ]); piece('foreL', [1.21, 1.38, GZ], 'armL'); piece('headL', [0.68, 1.76, GZ], 'foreL'); piece('weldL', [0.6, 1.45, GZ], 'headL');
  piece('armR', [-GX, 0.94, GZ]); piece('foreR', [-1.21, 1.38, GZ], 'armR'); piece('headR', [-0.68, 1.76, GZ], 'foreR'); piece('weldR', [-0.6, 1.45, GZ], 'headR');
  piece('dish', [-1.0, 2.1, -1.0]); piece('fan', [1.0, 1.24, -1.02]);
  piece('lampA', [0, DECK, 0]); piece('lampB', [0, DECK, 0]); piece('lampC', [0, DECK, 0]); piece('beacons', [0, 1, 0]);
  LEAVES.forEach((name) => piece(name, [0, DECK, PZ]));
  piece('ship', [0, SHIP_Y, PZ]); piece('cradle', [0, SHIP_Y, PZ]);
  piece('wings', [0, SHIP_Y + 0.13, PZ - 0.05], 'ship'); piece('nose', [0, SHIP_Y + 0.14, PZ + 0.16], 'ship'); piece('skin', [0, SHIP_Y + 0.16, PZ - 0.1], 'ship'); piece('lit', [0, SHIP_Y + 0.16, PZ], 'ship');
  piece('clamps', [0, DECK, PZ]);
  piece('doorL', [0.2, 0.98, -0.62]); piece('doorR', [-0.2, 0.98, -0.62]);
  piece('boom', BOOM); piece('hose', [BOOM[0], BOOM[1] + 0.02, BOOM[2] + 0.84], 'boom');
  piece('sockA', [1.24, 1.42, 0.72]); piece('sockB', [1.24, 1.42, 0.9], 'sockA');
  piece('heat', [0, 0.5, 0]); piece('embers', [0, 1, 0]); piece('ramp', [0, 0.22, 1.3]); piece('flames', [0, 0.27, 0]);
  // Lit windows, which go dark by drawing back into the walls, and the light that runs outward over the deck
  piece('glow', [0, 0.8, 0]); piece('cab', [-1.0, 1.4, -1.0]); piece('glowL', [1.12, 1.72, GZ], 'foreL'); piece('glowR', [-1.12, 1.72, GZ], 'foreR'); piece('wave', [0, DECK, PZ]);
  const r = new Rig(b, 'body');

  legs(r);
  hull(r);
  deck(r);
  lift(r);
  cradle(r.on('cradle').frame([0, SHIP_Y, PZ]));
  ship(r.on('ship').frame([0, SHIP_Y, PZ]));
  hangar(r);
  tower(r);
  machinery(r);
  apron(r);
  fuelBoom(r);
  windsock(r);
  for (const s of [1, -1] as const) gantry(r, s);
  return b.build({
    height: 2.35, radius: 1.62,
    exhausts: [{ part: 'body', at: [0.94, 1.5, -1.29] }, { part: 'body', at: [1.26, 1.5, -1.29] }],
    welds: [{ part: 'weldL', at: [0.6, 1.45, GZ] }, { part: 'weldR', at: [-0.6, 1.45, GZ] }],
  }, animate);
}

const LEGS = ['leg0', 'leg1', 'leg2', 'leg3'] as const;
const LEAVES = ['leaf0', 'leaf1', 'leaf2', 'leaf3'] as const;
/** Compass direction of a leg and of a lift door: the four diagonals. */
const yawOf = (i: number): number => Math.PI / 4 + (i * Math.PI) / 2;
const DIAGONALS = LEGS.map((_, i) => [Math.sin(yawOf(i)), Math.cos(yawOf(i))] as const);

/** Turns at `slow`, and at `fast` when `busy` is 1. The extra angle wraps at `step`, a symmetry of the shape, so the speed can change at any time. */
function spin(time: number, slow: number, fast: number, busy: number, step: number): number {
  return time * slow + busy * ((time * (fast - slow)) % step);
}

/** Repeatable scatter of -1..1 for the n-th job of a machine. */
const spot = (n: number, salt: number): number => Math.sin(n * 2.4 + salt * 5.1);

/** Seconds a gantry works on one seam. */
const SEAM = 2.6;

/** One gantry: parked upright and open, or working from seam to seam: swing over, stop with a small shudder, weld. */
function work(arm: PartPose, fore: PartPose, head: PartPose, weld: PartPose, side: 1 | -1, time: number, w: number, hurt: number): void {
  const at = time / SEAM + (side > 0 ? 0 : 0.5);
  const n = Math.floor(at);
  const t = (at - n) * SEAM;
  const move = smooth(t / 0.7);
  const settle = t > 0.6 && t < 1.2 ? Math.sin((t - 0.6) * 42) * Math.exp(-(t - 0.6) * 9) * 0.02 : 0;
  const u = lerp(spot(n - 1, side), spot(n, side), move);
  const v = lerp(spot(n - 1, side + 3), spot(n, side + 3), move);
  // While it moves the head lifts clear of the ship
  const clear = Math.sin(Math.PI * clamp01(t / 0.7)) * 0.12;
  // Parked, the claw flexes a little under its own hydraulics
  const rest = 0.02 * Math.sin(time * 0.5 + side) + hurt * 0.25;
  arm.rz = side * lerp(-0.07 + rest * 0.5, 0.17, w);
  arm.ry = side * w * u * 0.16;
  fore.rz = side * lerp(-0.12 + rest, 0.42 + 0.05 * v - clear + settle, w);
  head.x = -side * w * (0.2 + 0.07 * v);
  head.rx = w * 0.35 * u + (1 - w) * 0.1 * Math.sin(time * 0.8 + side * 2);
  head.rz = -side * w * 0.35;
  const arc = w > 0.6 && t > 0.8 && t < SEAM - 0.15 && Math.sin(time * 47 + side) + Math.sin(time * 71) > -0.5;
  weld.sx = weld.sy = weld.sz = arc ? 1.4 + 0.6 * Math.sin(time * 59) : 0.001;
}

/** Seconds a finished ship takes to get out of sight. */
const DEPARTURE = 0.5;

/** A piece of the ship is lowered into its place and grows to full size on the way. */
function fit(part: PartPose, share: number): void {
  const u = smooth(share);
  part.y = 0.16 * (1 - u);
  part.sx = part.sy = part.sz = Math.max(0.001, u);
}

/** `alt` is flight: 0 stands on its legs, 1 hovers. `open` lets a finished ship go. */
function animate(p: Poses, s: AnimState): void {
  const t = s.time;
  const w = s.busy;
  const go = s.open;
  // A finished ship leaves in half a second; then the lift goes down for the next one, if there is work
  const since = s.sinceOpen;
  const gone = clamp01(since / DEPARTURE);
  const fetch = since < 3 ? smooth((since - DEPARTURE) / 0.3) * (1 - w * smooth((since - 0.95) / 0.7)) : 0;
  const held = Math.min(1, w + go);
  const grip = w * (1 - smooth(go));
  const live = smooth((s.build - 0.93) / 0.07);
  const hurt = clamp01((0.45 - s.health) * 3);
  const dead = s.death > 0;
  const dark = live < 0.5 || dead || (hurt > 0 && Math.sin(t * 23) + Math.sin(t * 41) > 1.5 - hurt);

  // Flight: the springs sink under the push, the hull climbs, the legs fold into their cowls, and it sways like a loaded raft
  const spring = s.alt < 0.18 ? Math.sin((s.alt / 0.18) * Math.PI) * 0.09 : 0;
  const up = smooth((s.alt - 0.12) / 0.88);
  const fold = smooth((s.alt - 0.35) / 0.45);
  p.body.y = up * (CLIMB + 0.06 * Math.sin(t * 1.15)) - spring;
  p.body.x = up * 0.05 * Math.sin(t * 0.43);
  p.body.rx = up * (0.03 * Math.sin(t * 0.77) + 0.06 * s.move) - Math.sin(up * Math.PI) * 0.04;
  p.body.rz = up * 0.035 * Math.sin(t * 0.57 + 1);
  for (let i = 0; i < 4; i++) {
    const leg = p[LEGS[i]];
    const tilt = 0.32 * fold;
    leg.y = spring + fold * 0.17;
    leg.rx = tilt * DIAGONALS[i][1];
    leg.rz = -tilt * DIAGONALS[i][0];
  }
  p.ramp.rx = -(Math.PI / 2 + 0.55) * smooth(s.alt * 5);
  const thrust = smooth(s.alt * 5);
  p.flames.sy = 0.05 + (thrust * (1.4 - 0.15 * up + 0.12 * Math.sin(t * 43) * Math.sin(t * 13))) / FOLD;

  // Ship lift: four doors slide under the deck, the hull on its platform comes up, the clamps rise and hold it
  const open = smooth(held * 1.8);
  const rise = smooth((held - 0.35) / 0.65) * (1 - fetch);
  for (let i = 0; i < 4; i++) {
    const leaf = p[LEAVES[i]];
    leaf.x = open * 0.35 * DIAGONALS[i][0];
    leaf.z = open * 0.35 * DIAGONALS[i][1];
  }
  p.cradle.y = lerp(0.5, DECK + 0.035 + 0.008 * Math.sin(t * 1.4), rise) - SHIP_Y;
  p.cradle.ry = rise * 0.3 * Math.sin(t * 0.23);
  // Folded away it has to fit the shaft
  p.cradle.sx = p.cradle.sz = lerp(0.85, 1.3, rise);
  p.cradle.sy = lerp(0.85, 1.15, rise);
  const leaving = gone < 1;
  // Nose up and away; the next hull is laid on the cradle while that is down in the shaft
  const there = leaving ? 1 - smooth((gone - 0.55) / 0.45) : since < 0.9 ? 0 : clamp01((w - 0.1) * 10);
  const away = leaving ? gone * gone : 0;
  p.ship.y = p.cradle.y + 2 * away;
  p.ship.z = 0.9 * away;
  p.ship.rx = leaving ? -0.4 * smooth(gone * 2) : 0;
  p.ship.ry = p.cradle.ry;
  p.ship.sx = p.ship.sz = Math.max(0.001, p.cradle.sx * there);
  p.ship.sy = Math.max(0.001, p.cradle.sy * there);
  // It grows with the work: frame, wings, nose, back, lights
  const done = leaving ? 1 : s.progress;
  fit(p.wings, (done - 0.14) / 0.12);
  fit(p.nose, (done - 0.38) / 0.12);
  fit(p.skin, (done - 0.62) / 0.12);
  fit(p.lit, (done - 0.88) / 0.04);
  p.clamps.y = -0.13 + 0.13 * smooth((grip - 0.7) / 0.3);
  work(p.armL, p.foreL, p.headL, p.weldL, 1, t, grip, hurt);
  work(p.armR, p.foreR, p.headR, p.weldR, -1, t, grip, hurt);
  p.armL.rz -= 0.12 * go;
  p.armR.rz += 0.12 * go;

  // In the air the claws fold over the deck, out of the wind
  p.foreL.rz += 0.28 * fold;
  p.foreR.rz -= 0.28 * fold;

  // Fuel boom: parked upright with the hose dangling; swings down to the ship and pumps
  const down = smooth((grip - 0.2) / 0.8);
  p.boom.ry = BOOM_YAW + 0.05 * Math.sin(t * 0.37) - 0.5 * (1 - down);
  p.boom.rx = lerp(-1.12, 0.1 + 0.03 * Math.sin(t * 0.9), down);
  p.hose.rx = -p.boom.rx + 0.13 * Math.sin(t * 1.7) * (1 - 0.7 * down);
  p.hose.rz = 0.1 * Math.sin(t * 1.3 + 1) * (1 - 0.7 * down);
  p.hose.sy = 1 + down * (0.12 + 0.05 * Math.sin(t * 5.2));

  // Hangar doors, heat behind the grilles, embers in the stacks
  p.doorL.x = 0.19 * w;
  p.doorR.x = -0.19 * w;
  p.heat.sx = p.heat.sz = 0.95 + 0.05 * smooth(w * 2);
  p.embers.y = -0.07 + 0.07 * w;

  // The radar turns steadily; a damaged one hangs and jitters
  p.dish.ry = t * 0.6;
  p.dish.rx = hurt * (0.35 + 0.05 * Math.sin(t * 9));
  p.fan.ry = spin(t, 1, 11, Math.max(w, s.alt), TAU / 6);

  // One light in three is lit and runs round the circle toward the hangar
  const step = Math.floor(t * (w > 0.5 ? 4.5 : 1.8)) % 3;
  // While a ship leaves, a ring of light runs from the lift to the rim again and again, and all lamps flash as it arrives
  const beat = (t * 2.4) % 1;
  const signal = !dark && go > 0.1;
  const flash = signal && (beat > 0.72 || beat < 0.2);
  p.lampA.y = flash || (!dark && !signal && step === 0) ? 0 : -0.05;
  p.lampB.y = flash || (!dark && !signal && step === 1) ? 0 : -0.05;
  p.lampC.y = flash || (!dark && !signal && step === 2) ? 0 : -0.05;
  p.wave.sx = p.wave.sz = signal && beat < 0.8 ? lerp(0.47, 0.99, beat / 0.8) : 0.001;
  p.wave.y = signal ? 0 : -0.2;
  p.beacons.y = !dark && blink(t, s.alt > 0.02 ? 0.7 : 1.7, 0.4, s.seed) ? 0 : -0.06;

  // Windows and the ring of the lift
  p.glow.sx = p.glow.sz = dark ? 0.955 : 1;
  p.glow.y = dark ? -0.05 : 0;
  p.cab.sx = p.cab.sz = dark ? 0.94 : 1;
  p.glowL.sx = p.glowL.sy = p.glowL.sz = p.glowR.sx = p.glowR.sy = p.glowR.sz = dark ? 0.001 : 1;

  // Windsock: the wind veers slowly, gusts lift it, the tail follows late. In flight it streams behind.
  const gust = 0.5 + 0.3 * Math.sin(t * 0.7) + 0.2 * Math.sin(t * 1.9 + 1);
  p.sockA.ry = 1.05 + 0.35 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 2.3) + s.alt * s.move * 1.8;
  p.sockA.rx = 0.85 - 0.75 * gust + 0.06 * Math.sin(t * 5.1);
  p.sockB.rx = 0.4 - 0.4 * gust + 0.14 * Math.sin(t * 5.1 - 1.1);
  p.sockB.ry = 0.16 * Math.sin(t * 2.3 - 0.9) + 0.1 * Math.sin(t * 6.3);

  if (s.build < 1) {
    // Overhanging pieces would be printed in mid-air, so they arrive with the finished building
    const grown = Math.max(0.001, live);
    for (let i = 0; i < LATE.length; i++) {
      const part = p[LATE[i]];
      part.sx = part.sy = part.sz = grown;
    }
  }
  if (dead) collapse(p, s.death);
}
const LATE = ['foreL', 'foreR', 'boom', 'sockA', 'dish', 'ship', 'cradle'] as const;

/** The front legs give way, the hull slams down and rocks, claws and boom drop onto the deck, the radar tips over. */
function collapse(p: Poses, death: number): void {
  const drop = smooth(death * 1.7);
  const late = smooth((death - 0.25) * 1.8);
  const rock = death > 0.55 ? Math.sin((death - 0.55) * 20) * Math.exp(-(death - 0.55) * 8) * 0.04 : 0;
  p.body.y -= 0.24 * drop - rock;
  p.body.rx += 0.1 * drop + rock * 0.4;
  p.body.rz += 0.07 * drop;
  for (let i = 0; i < 4; i++) {
    const leg = p[LEGS[i]];
    // Feet slide outward from under the weight
    leg.y += (0.17 + 0.09 * DIAGONALS[i][1]) * drop;
    leg.rx -= 0.5 * drop * DIAGONALS[i][1];
    leg.rz += 0.5 * drop * DIAGONALS[i][0];
    leg.x += 0.13 * drop * DIAGONALS[i][0];
    leg.z += 0.13 * drop * DIAGONALS[i][1];
  }
  p.armL.rz += 0.3 * late;
  p.foreL.rz += 0.55 * late;
  p.armR.rz += 0.35 * late;
  p.foreR.rz -= 0.15 * late;
  p.armR.ry -= 0.4 * late;
  p.boom.rx += 1.35 * late;
  p.hose.rx -= 1.1 * late;
  p.dish.rx += 0.9 * late;
  p.dish.ry = 0.8;
  p.sockA.rx = lerp(p.sockA.rx, 1.4, late);
}

/** Four splayed landing legs under armoured cowls that fill the cut corners of the hull. */
function legs(r: Rig): void {
  LEGS.forEach((name, i) => {
    const cowl = r.frame([0, 0, 0], yawOf(i));
    const leg = r.on(name).frame([0, 0, 0], yawOf(i));
    leg.add(slab(0.52, 0.09, 0.42, 0.12, 0.025, 0.92), S.gunmetal, [0, 0.045, 1.55]);
    leg.add(slab(0.36, 0.07, 0.3, 0.08, 0.02, 0.86), S.steel, [0, 0.12, 1.54]);
    for (const x of [-0.19, 0.19]) leg.add(block(0.07, 0.05, 0.3, { bevel: 0.015 }), S.hazard, [x, 0.095, 1.56]);
    leg.add(cylinder(0.09, 0.12, 0.34, 12), S.gunmetal, [0, 0.28, 1.5]);
    leg.add(cylinder(0.06, 0.06, 0.12, 10), T.pale, [0, 0.46, 1.48]);
    leg.add(cylinder(0.045, 0.045, 0.42, 10), T.pale, [0.16, 0.3, 1.4], [-0.45, 0, 0], true);
    leg.add(cylinder(0.062, 0.062, 0.16, 10), S.gunmetal, [0.16, 0.42, 1.345], [-0.45, 0, 0], true);
    cowl.add(block(0.6, 0.3, 0.42, { bevel: 0.05, taper: [0.84, 0.7], shear: [0, -0.07] }), TILE, [0, 0.58, 1.42]);
    cowl.add(block(0.44, 0.12, 0.3, { bevel: 0.03, taper: [0.8, 0.66], shear: [0, -0.04] }), T.pale, [0, 0.77, 1.34]);
    cowl.add(block(0.07, 0.25, 0.36, { bevel: 0.02, taper: [1, 0.72], shear: [0, -0.06] }), S.gunmetal, [0.31, 0.56, 1.42], [0, 0, 0.14], true);
    r.on('glow').frame([0, 0, 0], yawOf(i)).add(chip(0.2, 0.035, 0.03), i === 0 || i === 3 ? T.windowBlue : T.window, [0, 0.55, 1.625], [-0.22, 0, 0]);
    cowl.add(chip(0.32, 0.03, 0.02), S.hazard, [0, 0.47, 1.632], [-0.22, 0, 0]);
    // Lift engine tucked behind the strut; its flame stays folded flat inside on the ground
    cowl.add(lathe([[0.17, 0.27], [0.2, 0.1], [0.235, 0.1], [0.245, 0.15], [0.21, 0.32]], 16, true), S.gunmetal, [0, 0, 1.08]);
    cowl.add(rod(0.16, 0.02, 14), HEAT, [0, 0.26, 1.08]);
    const jet = r.on('flames').frame([0, 0, 0], yawOf(i));
    jet.add(lathe([[0, -1.0], [0.05, -0.68], [0.1, -0.36], [0.118, -0.24]], 12), JET, [0, 0.27, 1.08], [0, 0, 0], false, [1, FOLD, 1]);
    jet.add(lathe([[0, -0.4], [0.105, -0.3], [0.135, -0.16], [0.13, 0]], 12), CORE, [0, 0.27, 1.08], [0, 0, 0], false, [1, FOLD, 1]);
  });
}

/** `loft` without its lids. */
function shell(layers: Parameters<typeof loft>[0]): BufferGeometry {
  if (skeleton.on) return stubShape(true);
  const solid = loft(layers);
  const normals = solid.getAttribute('normal');
  const index = solid.getIndex();
  const kept: number[] = [];
  const count = index ? index.count : normals.count;
  for (let i = 0; i < count; i += 3) {
    const at = (k: number): number => (index ? index.getX(i + k) : i + k);
    if (Math.abs(normals.getY(at(0))) < 0.99) kept.push(at(0), at(1), at(2));
  }
  solid.setIndex(kept);
  return solid;
}

function hull(r: Rig): void {
  r.add(loft([[0.16, 1.9, 1.9, 0.5], [0.4, 2.36, 2.36, 0.66]]), S.frame);
  r.add(shell([[0.34, 2.36, 2.36, 0.7], [0.44, 2.62, 2.62, 0.78], [0.5, 2.66, 2.66, 0.79], [0.7, 2.66, 2.66, 0.79], [0.74, 2.6, 2.6, 0.775]]), T.pale);
  r.add(apronPlate(2.6, 0.775, 1.1, PZ, 0.032), T.pale, [0, 0.738, 0]);
  r.add(shell([[0.6, 2.68, 2.68, 0.796], [0.612, 2.7, 2.7, 0.802], [0.655, 2.7, 2.7, 0.802], [0.667, 2.68, 2.68, 0.796]]), S.gunmetal);

  // Flank armour and ribs, front and sides
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const f = r.frame([0, 0, 0], yaw);
    f.add(block(0.055, 0.36, 0.1, { bevel: 0.015, taper: [1, 0.6] }), S.gunmetal, [0.5, 0.55, 1.33], [0, 0, 0], true);
    f.add(block(0.055, 0.36, 0.1, { bevel: 0.015, taper: [1, 0.6] }), S.gunmetal, [0.24, 0.55, 1.33], [0, 0, 0], true);
  }
  for (const yaw of [0, Math.PI]) {
    const f = r.frame([0, 0, 0], yaw);
    f.add(block(0.2, 0.2, 0.06, { bevel: 0.02 }), S.armor, [0.37, 0.52, 1.345], [0, 0, 0], true);
    f.add(chip(0.1, 0.02, 0.012), T.mark, [0.37, 0.55, 1.378], [0, 0, 0], true);
  }

  // Shoulder tiles on the walkway outside the circle
  for (const s of [1, -1]) {
    r.add(slab(0.17, 0.03, 0.3, 0.03, 0.01), S.armor, [1.17 * s, 0.78, 0.66]);
  }

  // Front service bay: lit doorway, canopy and ramp
  r.add(block(0.4, 0.34, 0.1, { bevel: 0.02 }), S.gunmetal, [0, 0.41, 1.3]);
  r.add(chip(0.3, 0.26, 0.012), T.black, [0, 0.39, 1.348]);
  r.on('heat').add(chip(0.3, 0.26, 0.014), HEAT, [0, 0.39, 1.35]);
  r.on('glow').add(chip(0.18, 0.02, 0.012), T.window, [0, 0.555, 1.355]);
  for (const y of [0.31, 0.39, 0.47]) r.add(chip(0.3, 0.018, 0.016), S.frame, [0, y, 1.356]);
  r.add(block(0.46, 0.05, 0.14, { bevel: 0.014, taper: [0.96, 0.7] }), S.armor, [0, 0.6, 1.36]);
  r.on('ramp').add(plate([[-0.2, -0.2], [0.2, -0.2], [0.16, 0.12], [-0.16, 0.12]], 0.035, 0.01), S.steel, [0, 0.13, 1.33], [FLAT + 0.62, 0, 0]);
  for (let i = 0; i < 4; i++) r.on('ramp').add(chip(0.28, 0.012, 0.016), S.hazard, [0, 0.07 + i * 0.053, 1.45 - i * 0.075], [0.62, 0, 0]);

  // Side walls: vents, slung fuel bottles on the left, add-on collar on the right
  const left = r.frame([0, 0, 0], -Math.PI / 2);
  for (const x of [-0.02, 0.22]) {
    left.add(cylinder(0.085, 0.085, 0.2, 12, 0.03), S.hazard, [x, 0.3, 1.29], [0, 0, Math.PI / 2]);
    left.add(cylinder(0.092, 0.092, 0.05, 12), S.gunmetal, [x, 0.3, 1.29], [0, 0, Math.PI / 2]);
  }
  left.pipe([[-0.14, 0.3, 1.3], [-0.22, 0.32, 1.32], [-0.26, 0.5, 1.37], [-0.26, 0.74, 1.33]], 0.022, S.brass, 6);
  const right = r.frame([0, 0, 0], Math.PI / 2);
  right.add(block(0.54, 0.42, 0.12, { bevel: 0.03 }), S.steel, [-0.5, 0.36, 1.33]);
  right.add(chip(0.42, 0.3, 0.012), T.black, [-0.5, 0.35, 1.395]);
  right.add(chip(0.5, 0.035, 0.02), S.hazard, [-0.5, 0.535, 1.395]);
  for (const x of [-0.26, 0.26]) right.on('glow').add(chip(0.03, 0.12, 0.02), T.windowBlue, [-0.5 + x * 0.9, 0.36, 1.397]);
  vent(r, [0, 0.56, -1.33], 0.4, 0.2, 4, [-Math.PI / 2, 0, 0]);
  // Exhaust slots round the flanks: black at rest, red-hot while the lift works
  for (const [x, yaw] of [[0.37, Math.PI / 2], [0.12, Math.PI / 2], [0.37, -Math.PI / 2], [-0.37, -Math.PI / 2]] as const) {
    const f = r.frame([0, 0, 0], yaw);
    f.add(block(0.2, 0.17, 0.03, { bevel: 0.01 }), S.gunmetal, [x, 0.5, 1.335]);
    f.add(chip(0.16, 0.12, 0.01), T.black, [x, 0.5, 1.352]);
    r.on('heat').frame([0, 0, 0], yaw).add(chip(0.16, 0.12, 0.012), HEAT, [x, 0.5, 1.354]);
    for (const y of [0.47, 0.5, 0.53]) f.add(chip(0.17, 0.012, 0.016), S.frame, [x, y, 1.36]);
  }
}

function deck(r: Rig): void {
  const pad = r.frame([0, 0, PZ]);
  // Coaming, gutter and floor
  pad.add(lathe([[1.12, 0.72], [1.12, DECK], [1.085, DECK + 0.045], [1.02, DECK + 0.045], [1.0, DECK - 0.005]], 48, true), T.pale);
  pad.add(band(PIT + 0.005, 1.02, DECK - 0.06, DECK - 0.006), ASPHALT);

  // Outer ring: dark tiles with a pale one at every quarter
  const outer = sector(0.83, 0.985, Math.PI / 16 - 0.014, 0.03, 0.008, 3);
  radial(16, 0, (a, i) => { if (i > 0) pad.add(outer, i % 4 ? SLATE : T.pale, [0, DECK + 0.012, 0], [FLAT, a, 0]); });
  // Eight wedges, every other one painted, with a guide mark that points at the lift
  const wedge = sector(0.475, 0.765, Math.PI / 8 - 0.022, 0.04, 0.012, 4);
  const mark = plate([[-0.05, -0.55], [0, -0.63], [0.05, -0.55], [0.05, -0.59], [0, -0.69], [-0.05, -0.59]].map(([x, y]) => [x, -1.24 - y] as const).reverse(), 0.012, 0);
  radial(8, 0, (a, i) => {
    const f = pad.frame([0, 0, 0], a);
    f.add(wedge, i % 2 ? SLATE : TILE, [0, DECK + 0.018, 0], [FLAT, 0, 0]);
    if (i % 2 === 0) f.add(mark, T.mark, [0, DECK + 0.04, 0], [FLAT, 0, 0]);
  });
  pad.add(band(0.775, 0.818, DECK - 0.01, DECK + 0.032), T.mark);

  // Landing lights on the coaming: three groups take turns, plain lenses between them stay dim
  radial(24, 0, (a, i) => {
    if (Math.cos(a) < -0.72 || Math.abs(Math.sin(a)) > 0.98) return;
    const f = pad.frame([0, 0, 0], a);
    f.add(block(0.13, 0.04, 0.075, { bevel: 0.012 }), S.gunmetal, [0, DECK + 0.052, 1.052]);
    f.add(chip(0.092, 0.012, 0.036), DIM, [0, DECK + 0.072, 1.052]);
    r.on((['lampA', 'lampB', 'lampC'] as const)[i % 3]).frame([0, 0, PZ], a).add(block(0.1, 0.03, 0.044, { bevel: 0.01 }), i % 6 === 0 ? S.lightWarm : S.lightBlue, [0, DECK + 0.078, 1.052]);
  });
  // Painted threshold where the ships taxi in from the front
  hazard(pad, [0, DECK + 0.02, 0.905], 0.32, 0.13);

  // Approach lights on the front legs, rails beside the gantries
  for (const s of [1, -1]) {
    const f = r.frame([0.95 * s, 0, 0.98], (Math.PI / 5) * s);
    f.add(block(0.34, 0.07, 0.16, { bevel: 0.02, taper: [0.9, 0.75] }), S.gunmetal, [0, 0.855, 0]);
    f.add(block(0.3, 0.085, 0.09, { bevel: 0.02, taper: [0.94, 0.7] }), S.steel, [0, 0.915, 0], [-0.4, 0, 0]);
    f.add(chip(0.24, 0.036, 0.014), T.black, [0, 0.93, 0.042], [-0.4, 0, 0]);
    f.on('glow').add(chip(0.24, 0.036, 0.02), S.lightWarm, [0, 0.93, 0.045], [-0.4, 0, 0]);
    for (const x of [-0.04, 0.04]) f.add(chip(0.012, 0.05, 0.03), S.gunmetal, [x, 0.93, 0.046], [-0.4, 0, 0]);
    for (const x of [-0.13, 0.13]) f.add(chip(0.03, 0.1, 0.13), S.hazard, [x, 0.9, 0]);
    railing(r, [1.27 * s, 0.77, 0.62], 0.34, 3, Math.PI / 2, 0.1);
  }
}

/** Round shaft in the middle of the circle: collar, four sliding doors, glowing well and the clamps that hold a ship. */
function lift(r: Rig): void {
  const pad = r.frame([0, 0, PZ]);
  pad.add(band(PIT, 0.462, DECK - 0.03, DECK + 0.03, 40), S.gunmetal);
  r.on('glow').frame([0, 0, PZ]).add(band(0.424, 0.446, DECK + 0.02, DECK + 0.042, 40), T.windowBlue);
  r.on('wave').frame([0, 0, PZ]).add(band(0.93, 1, DECK + 0.046, DECK + 0.052, 40), S.lightBlue);
  pad.add(lathe([[PIT + 0.004, DECK - 0.03], [PIT + 0.004, 0.43], [0, 0.43]], 28, true), S.gunmetal);
  pad.add(rod(0.36, 0.01, 24), HEAT, [0, 0.44, 0]);
  radial(8, Math.PI / 8, (a) => pad.frame([0, 0, 0], a).add(chip(0.07, 0.2, 0.012), HEAT, [0, 0.62, PIT - 0.004]));

  // Girders between shaft and hull: they show while the deck is still missing
  radial(8, Math.PI / 8, (a) => pad.frame([0, 0, 0], a).add(chip(0.07, 0.24, 0.62), SLATE, [0, 0.56, 0.71]));

  const leaf = sector(0, PIT - 0.004, Math.PI / 4 - 0.008, 0.024, 0.005, 5);
  const tick = sector(0.315, 0.375, 0.13, 0.008, 0, 2);
  const line = sector(0.225, 0.25, Math.PI / 4 - 0.02, 0.008, 0, 4);
  LEAVES.forEach((name, i) => {
    const f = r.on(name).frame([0, 0, PZ], yawOf(i));
    f.add(leaf, PLATE, [0, DECK - 0.03, 0], [FLAT, 0, 0]);
    for (const a of [-0.52, 0, 0.52]) f.add(tick, S.hazard, [0, DECK - 0.016, 0], [FLAT, a, 0]);
    f.add(line, T.mark, [0, DECK - 0.016, 0], [FLAT, 0, 0]);
    f.add(chip(0.05, 0.01, 0.15), T.mark, [0, DECK - 0.016, 0.115]);
  });

  radial(4, Math.PI / 4, (a) => {
    const f = r.on('clamps').frame([0, 0, PZ], a);
    f.add(block(0.09, 0.12, 0.055, { bevel: 0.014, taper: [0.8, 0.8] }), S.hazard, [0, DECK + 0.075, 0.432]);
    f.add(block(0.07, 0.035, 0.12, { bevel: 0.01 }), S.steel, [0, DECK + 0.125, 0.385]);
    f.add(chip(0.04, 0.016, 0.03), T.window, [0, DECK + 0.142, 0.42]);
  });
}

/** Round platform of the lift with the chocks a ship rests on. Origin at its underside. */
function cradle(r: Rig): void {
  r.add(cylinder(0.2, 0.2, 0.035, 20, 0.008), PLATE, [0, 0.012, 0]);
  radial(3, Math.PI / 6, (a) => r.frame([0, 0, 0], a).add(chip(0.06, 0.02, 0.15), S.steel, [0, 0.008, 0.21]));
  for (const z of [-0.13, 0.13]) r.add(block(0.2, 0.05, 0.04, { bevel: 0.01, taper: [0.7, 1] }), S.hazard, [0, 0.052, z]);
}

/** Ship in the making, same origin as its cradle: a bare frame, then wings with engines, nose, back plates and lights, each a part of its own. */
function ship(r: Rig): void {
  r.add(block(0.1, 0.05, 0.56, { bevel: 0.012 }), S.gunmetal, [0, 0.095, -0.02]);
  for (const z of [-0.2, -0.13, -0.06, 0.01, 0.09, 0.17]) {
    const k = z > 0.05 ? 0.78 : 1;
    r.add(block(0.17 * k, 0.018, 0.022, { bevel: 0.004 }), S.hull, [0, 0.205 - (1 - k) * 0.15, z]);
    r.add(block(0.02, 0.1 * k, 0.022, { bevel: 0.004 }), S.hull, [0.08 * k, 0.155 - (1 - k) * 0.08, z], [0, 0, -0.12], true);
  }
  r.add(chip(0.022, 0.018, 0.26), S.hull, [0, 0.214, -0.09]);

  const nose = r.on('nose');
  nose.add(block(0.18, 0.12, 0.15, { bevel: 0.025, taper: [0.8, 0.8] }), S.armor, [0, 0.155, 0.1]);
  nose.add(block(0.15, 0.19, 0.11, { bevel: 0.022, taper: [0.42, 0.45], shear: [0, 0.014] }), PRIMER, [0, 0.145, 0.265], [Math.PI / 2, 0, 0]);
  nose.add(block(0.09, 0.06, 0.13, { bevel: 0.02, taper: [0.7, 0.6], shear: [0, -0.02] }), S.glass, [0, 0.225, 0.12]);

  const skin = r.on('skin');
  for (const [z, paint] of [[-0.165, PRIMER], [-0.025, S.armor]] as const) skin.add(block(0.195, 0.11, 0.13, { bevel: 0.02, taper: [0.72, 0.94] }), paint, [0, 0.17, z]);

  const wings = r.on('wings');
  const lit = r.on('lit');
  for (const s of [1, -1]) {
    const wing: [number, number][] = [[0.09 * s, -0.09], [0.3 * s, 0.04], [0.3 * s, 0.14], [0.09 * s, 0.17]];
    wings.add(plate(wing, 0.024, 0.007), PRIMER, [0, 0.13, 0], [FLAT, 0, 0]);
    wings.add(chip(0.07, 0.014, 0.16), S.armor, [0.2 * s, 0.142, -0.06], [0, 0.5 * s, 0]);
    wings.add(cylinder(0.05, 0.042, 0.2, 12), S.gunmetal, [0.115 * s, 0.15, -0.2], [Math.PI / 2, 0, 0]);
    wings.add(cylinder(0.036, 0.052, 0.05, 12), S.brass, [0.115 * s, 0.15, -0.32], [Math.PI / 2, 0, 0]);
    wings.add(plate([[-0.02, 0], [0.1, 0], [0.0, 0.11], [-0.05, 0.11]], 0.014, 0.004), PRIMER, [0.115 * s, 0.19, -0.2], [0, Math.PI / 2, 0]);
    lit.add(rod(0.03, 0.05, 10), CORE, [0.115 * s, 0.15, -0.335], [Math.PI / 2, 0, 0]);
    lit.add(chip(0.03, 0.02, 0.09), S.lightBlue, [0.292 * s, 0.146, -0.085]);
  }
  lit.add(chip(0.07, 0.016, 0.02), S.lightWarm, [0, 0.262, 0.1]);
}

/** Yellow lattice boom beside the tower with the filling hose at its tip. Authored level along +Z; the animator parks it upright. */
function fuelBoom(r: Rig): void {
  const [x, y, z] = BOOM;
  r.add(cylinder(0.07, 0.09, 0.26, 12), S.gunmetal, [x, 1.04, z]);
  r.add(block(0.17, 0.09, 0.15, { bevel: 0.02 }), S.hazard, [x, 1.17, z]);
  const b = r.on('boom').frame([x, y, z]);
  b.add(cylinder(0.05, 0.05, 0.2, 12), S.gunmetal, [0, 0.02, 0], [0, 0, Math.PI / 2]);
  b.add(block(0.1, 0.1, 0.14, { bevel: 0.02 }), S.gunmetal, [0, 0.02, -0.1]);
  for (const s of [-1, 1]) {
    b.add(block(0.022, 0.03, 0.82, { bevel: 0.006 }), S.hazard, [0.04 * s, 0.0, 0.42], [0, -0.028 * s, 0]);
    for (let i = 0; i < 4; i++) b.add(chip(0.012, 0.012, 0.19), S.hazard, [0.032 * s, 0.035, 0.14 + i * 0.18], [i % 2 ? 0.4 : -0.4, 0, 0]);
  }
  b.add(block(0.024, 0.03, 0.76, { bevel: 0.006 }), S.hazard, [0, 0.075, 0.4], [0.05, 0, 0]);
  b.pipe([[0, 0.02, -0.12], [0.06, 0.12, 0.05], [0.055, 0.1, 0.4], [0.03, 0.08, 0.72], [0, 0.03, 0.84]], 0.017, S.rubber, 6);
  b.add(cylinder(0.035, 0.035, 0.09, 10), S.steel, [0, 0.02, 0.84], [0, 0, Math.PI / 2]);
  const h = r.on('hose').frame([x, y + 0.02, z + 0.84]);
  h.pipe([[0, 0, 0], [0.012, -0.08, 0.01], [-0.006, -0.16, 0], [0, -0.21, 0]], 0.017, S.rubber, 6);
  h.add(cylinder(0.03, 0.022, 0.07, 10), S.brass, [0, -0.24, 0]);
  h.add(rod(0.012, 0.04, 6), S.steel, [0, -0.29, 0]);
}

/** Striped windsock on a mast at the right-hand front of the deck. */
function windsock(r: Rig): void {
  const m = r.frame([1.24, 0, 0.72]);
  m.add(cylinder(0.035, 0.055, 0.07, 10), S.gunmetal, [0, 0.8, 0]);
  m.add(rod(0.014, 0.68, 6, 0.01), T.mark, [0, 1.12, 0]);
  m.add(rod(0.018, 0.03, 6), S.lightRed, [0, 1.47, 0]);
  const cone = (r0: number, r1: number, l: number): BufferGeometry => lathe([[r0 - 0.008, 0], [r0, 0], [r1, l], [r1 - 0.008, l], [r0 - 0.012, 0.004]], 10);
  const a = r.on('sockA').frame([1.24, 1.42, 0.72]);
  a.add(lathe([[0.055, -0.006], [0.064, -0.006], [0.064, 0.008], [0.055, 0.008]], 12, true), S.steel, [0, 0, 0.03], [Math.PI / 2, 0, 0]);
  a.add(chip(0.012, 0.012, 0.04), S.steel, [0, 0.05, 0.015]);
  a.add(cone(0.06, 0.053, 0.08), ORANGE, [0, 0, 0.03], [Math.PI / 2, 0, 0]);
  a.add(cone(0.053, 0.046, 0.08), CLOTH, [0, 0, 0.107], [Math.PI / 2, 0, 0]);
  const c = r.on('sockB').frame([1.24, 1.42, 0.9]);
  c.add(cone(0.046, 0.039, 0.08), ORANGE, [0, 0, 0], [Math.PI / 2, 0, 0]);
  c.add(cone(0.039, 0.032, 0.08), CLOTH, [0, 0, 0.077], [Math.PI / 2, 0, 0]);
  c.add(cone(0.032, 0.026, 0.07), ORANGE, [0, 0, 0.154], [Math.PI / 2, 0, 0]);
}

/** Barrel-vaulted hangar at the back of the circle; its doors slide apart while a ship is being built. */
function hangar(r: Rig): void {
  const h = r.frame([0, 0, -0.98]);
  const spring = 0.94;
  const R = 0.5;
  const N = 10;
  const arch = (radius: number, base: number): [number, number][] => {
    const outline: [number, number][] = [[radius, base]];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI;
      outline.push([Math.cos(a) * radius, spring + Math.sin(a) * radius * 0.94]);
    }
    outline.push([-radius, base]);
    return outline;
  };
  h.add(plate(arch(R - 0.03, 0.7), 0.62, 0.01), S.gunmetal, [0, 0, -0.01]);
  // Roof shells between heavy ribs
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * Math.PI;
    const at: Vec3 = [Math.cos(a) * (R - 0.005), spring + Math.sin(a) * (R - 0.005) * 0.94, 0];
    const roll = a - Math.PI / 2;
    const paint: Surface = i === 2 ? T.pale : S.armor;
    for (const z of [-0.18, 0.1]) h.add(block(0.285, 0.045, 0.23, { bevel: 0.013 }), paint, [at[0], at[1], z], [0, 0, roll]);
    if (i === 1 || i === 3) h.add(chip(0.12, 0.012, 0.1), S.armorDark, [Math.cos(a) * (R + 0.02), spring + Math.sin(a) * (R + 0.02) * 0.94, 0.1], [0, 0, roll]);
  }
  const rib = (z: number, d: number, out: number, surface: Surface): void => {
    const o = arch(R + out, 0.72);
    const inner = arch(R - 0.1, 0.72).reverse();
    h.add(plate([...o, ...inner], d, 0.012), surface, [0, 0, z]);
  };
  rib(-0.04, 0.05, 0.035, S.gunmetal);
  rib(-0.32, 0.05, 0.035, S.gunmetal);
  rib(0.29, 0.13, 0.06, T.pale);
  // Lit mouth with two sliding leaves
  h.add(plate(arch(R - 0.1, 0.78), 0.02, 0), HEAT, [0, 0, 0.31]);
  for (const x of [-0.2, 0, 0.2]) h.add(chip(0.022, 0.5, 0.02), S.frame, [x, 1.0, 0.322]);
  h.add(chip(0.78, 0.022, 0.02), S.frame, [0, 1.06, 0.322]);
  for (const s of [1, -1] as const) {
    const leaf = r.on(s > 0 ? 'doorL' : 'doorR').frame([0, 0, -0.98]);
    const o: [number, number][] = [[0.004 * s, 0.79], [0.39 * s, 0.79]];
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      o.push([Math.max(0.004, Math.cos(a) * 0.39) * s, spring + Math.sin(a) * 0.365]);
    }
    leaf.add(plate(o, 0.03, 0.006), T.mid, [0, 0, 0.338]);
    for (const y of [0.86, 0.98, 1.1]) leaf.add(chip(0.28, 0.03, 0.014), S.steel, [0.19 * s, y, 0.357]);
    leaf.add(chip(0.035, 0.44, 0.016), S.hazard, [0.03 * s, 1.02, 0.358]);
  }
  // Keystone lamp housing and ridge spine
  h.add(block(0.2, 0.1, 0.16, { bevel: 0.025, taper: [0.8, 0.8] }), S.hazard, [0, 1.48, 0.29]);
  h.on('cab').add(chip(0.1, 0.035, 0.014), T.window, [0, 1.475, 0.374]);
  digits(h, [0, spring + (R + 0.02) * 0.94 + 0.012, 0.1], '05', 0.15, S.gunmetal);
  h.add(block(0.12, 0.06, 0.2, { bevel: 0.018 }), S.gunmetal, [0, 1.43, -0.2]);
}

/** Control tower, rear left: ribbed shaft, glazed cab, radar on the roof. */
function tower(r: Rig): void {
  const t = r.frame([-1.0, 0, -1.0]);
  t.add(loft([[0.62, 0.72, 0.72, 0.17], [0.84, 0.72, 0.72, 0.17], [0.88, 0.62, 0.62, 0.15], [1.5, 0.48, 0.48, 0.12]]), T.pale);
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const f = t.frame([0, 0, 0], yaw);
    f.add(block(0.17, 0.56, 0.06, { bevel: 0.018 }), S.armor, [0, 1.2, 0.275], [-0.11, 0, 0]);
    for (let i = 0; i < 4; i++) {
      f.add(chip(0.075, 0.028, 0.012), T.black, [0, 1.04 + i * 0.1, 0.32 - i * 0.011], [-0.11, 0, 0]);
      f.on('cab').add(chip(0.075, 0.028, 0.014), T.window, [0, 1.04 + i * 0.1, 0.323 - i * 0.011], [-0.11, 0, 0]);
    }
    f.add(chip(0.03, 0.56, 0.03), S.gunmetal, [0.125, 1.2, 0.27], [-0.11, 0, 0], true);
  }
  radial(4, Math.PI / 4, (a) => {
    const f = t.frame([0, 0, 0], a);
    f.add(block(0.1, 0.17, 0.04, { bevel: 0.012 }), S.steel, [0, 1.36, 0.292], [-0.1, 0, 0]);
    f.add(block(0.1, 0.24, 0.04, { bevel: 0.012 }), PLATE, [0, 1.08, 0.325], [-0.1, 0, 0]);
    f.add(block(0.14, 0.12, 0.07, { bevel: 0.02 }), S.gunmetal, [0, 0.72, 0.4]);
  });
  // Cab: flared floor, glass with mullions, two-step roof
  t.add(loft([[1.44, 0.5, 0.5, 0.13], [1.58, 0.78, 0.78, 0.2], [1.63, 0.8, 0.8, 0.205], [1.645, 0.77, 0.77, 0.2]]), S.gunmetal);
  t.add(loft([[1.63, 0.66, 0.66, 0.17], [1.85, 0.74, 0.74, 0.19]]), S.glass);
  t.on('cab').add(loft([[1.665, 0.685, 0.685, 0.176], [1.7, 0.698, 0.698, 0.179]]), T.window);
  radial(4, 0, (a) => {
    const f = t.frame([0, 0, 0], a);
    for (const x of [-0.185, 0, 0.185]) f.add(chip(0.02, 0.22, 0.022), S.gunmetal, [x, 1.74, 0.355], [0.18, 0, 0]);
    f.frame([0, 0, 0], Math.PI / 4).add(chip(0.03, 0.22, 0.022), S.gunmetal, [0, 1.74, 0.362], [0.16, 0, 0]);
  });
  t.add(loft([[1.83, 0.78, 0.78, 0.2], [1.86, 0.86, 0.86, 0.22], [1.93, 0.86, 0.86, 0.22], [1.965, 0.76, 0.76, 0.195]]), S.armor);
  t.add(loft([[1.95, 0.5, 0.5, 0.13], [2.0, 0.46, 0.46, 0.12]]), T.pale);
  radial(4, Math.PI / 4, (a) => t.frame([0, 0, 0], a).add(chip(0.1, 0.03, 0.1), S.gunmetal, [0, 1.975, 0.36]));
  t.add(cylinder(0.12, 0.15, 0.07, 12), S.gunmetal, [0, 2.02, 0]);
  const head = r.on('dish').frame([-1.0, 0, -1.0]);
  head.add(cylinder(0.045, 0.055, 0.12, 8), S.steel, [0, 2.09, 0]);
  head.add(block(0.09, 0.09, 0.14, { bevel: 0.02 }), S.hazard, [0, 2.15, -0.09]);
  dish(head, [0, 2.18, 0.02], 0.25, 0.55);
  // Feed horn on three stays
  const lean = Math.PI / 2 - 0.55;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 0.235;
    const u = Math.sin(a) * 0.235;
    const at = (side: number, up: number, out: number): Vec3 => [side, 2.18 + up * Math.sin(lean) + out * Math.cos(lean), 0.02 - up * Math.cos(lean) + out * Math.sin(lean)];
    head.pipe([at(x, u, 0.08), at(x * 0.5, u * 0.5, 0.15), at(0, 0, 0.21)], 0.007, S.steel, 4);
  }
  antenna(t, [-0.3, 1.93, -0.26], 0.4, S.lightRed);
  antenna(t, [0.3, 1.93, -0.28], 0.24);
  t.pipe([[0.3, 0.86, 0.24], [0.33, 1.06, 0.27], [0.28, 1.4, 0.23], [0.3, 1.56, 0.25]], 0.02, S.brass, 6);
}

/** Turbine house, rear right: big intake fan, exhaust stacks, ducts into the hangar. */
function machinery(r: Rig): void {
  const m = r.frame([1.0, 0, -1.02]);
  m.add(loft([[0.62, 0.74, 0.62, 0.15], [0.84, 0.74, 0.62, 0.15], [0.88, 0.68, 0.56, 0.14], [1.12, 0.64, 0.54, 0.14], [1.18, 0.56, 0.46, 0.12]]), T.pale);
  m.add(block(0.4, 0.2, 0.05, { bevel: 0.016 }), S.armor, [0.02, 0.98, 0.285], [-0.05, 0, 0]);
  vent(m, [0.02, 0.985, 0.315], 0.28, 0.13, 3, [Math.PI / 2 - 0.05, 0, 0]);
  m.add(block(0.05, 0.22, 0.38, { bevel: 0.016 }), S.armor, [0.34, 0.98, 0]);
  m.add(loft([[1.13, 0.66, 0.56, 0.15], [1.165, 0.68, 0.58, 0.15], [1.2, 0.62, 0.52, 0.14]]), S.armor);
  fanWell(m, [0, 1.22, 0], 0.2);
  r.on('embers').frame([1.0, 0, -1.02]).add(rod(0.19, 0.012, 16), HEAT, [0, 1.237, 0]);
  fanBlades(r.on('fan'), [1.0, 1.22, -1.02], 0.19, 6);
  // Stacks behind, duct to the vault
  for (const x of [-0.16, 0.16]) {
    m.add(cylinder(0.055, 0.07, 0.44, 12), S.steel, [x + 0.1, 1.2, -0.27]);
    m.add(lathe([[0.05, 1.4], [0.07, 1.4], [0.07, 1.48], [0.05, 1.48]], 12, true), S.hazard, [x + 0.1, 0, -0.27]);
    m.add(rod(0.05, 0.01, 10), T.black, [x + 0.1, 1.425, -0.27]);
    r.on('embers').frame([1.0, 0, -1.02]).add(rod(0.046, 0.012, 10), HEAT, [x + 0.1, 1.45, -0.27]);
  }
  m.pipe([[-0.3, 1.02, 0.06], [-0.42, 1.06, 0.06], [-0.56, 1.02, 0.06]], 0.07, S.steel, 10);
  m.pipe([[-0.3, 0.92, 0.2], [-0.4, 0.94, 0.24], [-0.5, 0.86, 0.26]], 0.028, S.brass, 6);
}

/** Stores beside the hangar: a cradle of missiles on the right, a fuel bowser on the left. */
function apron(r: Rig): void {
  const rack = r.frame([1.12, 0.77, -0.42]);
  rack.add(slab(0.32, 0.05, 0.4, 0.05, 0.015), S.gunmetal, [0, 0.025, 0]);
  for (const z of [-0.12, 0.12]) rack.add(block(0.28, 0.09, 0.05, { bevel: 0.012, taper: [0.8, 0.8] }), S.hazard, [0, 0.09, z]);
  for (const [x, y] of [[-0.075, 0.16], [0.075, 0.16], [0, 0.26]] as const) {
    rack.add(cylinder(0.047, 0.047, 0.3, 10, 0.01), T.mark, [x, y, -0.02], [Math.PI / 2, 0, 0]);
    rack.add(cylinder(0.006, 0.045, 0.1, 10, 0), S.armor, [x, y, 0.18], [Math.PI / 2, 0, 0]);
    for (const roll of [Math.PI / 4, -Math.PI / 4]) rack.add(chip(0.15, 0.01, 0.07), S.gunmetal, [x, y, -0.14], [0, 0, roll]);
  }
  const fuel = r.frame([-1.14, 0.77, -0.42]);
  fuel.add(slab(0.3, 0.05, 0.44, 0.05, 0.015), S.gunmetal, [0, 0.025, 0]);
  fuel.add(cylinder(0.115, 0.115, 0.38, 16, 0.04), T.pale, [0, 0.17, 0], [Math.PI / 2, 0, 0]);
  for (const z of [-0.1, 0.1]) fuel.add(cylinder(0.123, 0.123, 0.04, 16, 0.006), S.hazard, [0, 0.17, z], [Math.PI / 2, 0, 0]);
  fuel.add(cylinder(0.035, 0.045, 0.06, 8), S.gunmetal, [0, 0.295, 0]);
  fuel.pipe([[0, 0.31, 0], [0.1, 0.36, 0.04], [0.19, 0.2, 0.1], [0.18, 0.05, 0.16]], 0.018, S.rubber, 6);
}

/** Claw-shaped service gantry: twin ribs with armour on the outer edge and a welding head hanging over the pad. */
function gantry(r: Rig, s: 1 | -1): void {
  const flip = (o: ReadonlyArray<readonly [number, number]>): [number, number][] => o.map(([x, y]) => [x * s, y]);
  const g = r.frame([0, 0, GZ]);
  // Fixed mount on the hull rim
  g.add(slab(0.34, 0.16, 0.52, 0.07, 0.025, 0.88), S.gunmetal, [1.18 * s, 0.82, 0]);
  g.add(block(0.09, 0.2, 0.08, { bevel: 0.02 }), S.steel, [GX * s, 0.93, 0.19]);
  g.add(block(0.09, 0.2, 0.08, { bevel: 0.02 }), S.steel, [GX * s, 0.93, -0.19]);
  g.add(cylinder(0.055, 0.055, 0.5, 12), S.hazard, [GX * s, 0.94, 0], [Math.PI / 2, 0, 0]);

  const arm = r.on(s > 0 ? 'armL' : 'armR').frame([0, 0, GZ]);
  const lower = plate(flip([[1.08, 0.88], [1.27, 0.88], [1.33, 1.12], [1.3, 1.42], [1.14, 1.42], [1.13, 1.16]]), 0.055, 0.014);
  for (const z of [-0.115, 0.115]) arm.add(lower, T.pale, [0, 0, z]);
  arm.add(block(0.05, 0.42, 0.26, { bevel: 0.018 }), S.armor, [1.325 * s, 1.17, 0], [0, 0, -0.04 * s]);
  arm.add(chip(0.012, 0.03, 0.18), S.hazard, [1.354 * s, 1.02, 0], [0, 0, -0.04 * s]);
  arm.add(cylinder(0.034, 0.034, 0.34, 8), S.steel, [1.17 * s, 1.16, 0], [0, 0, 0.06 * s]);
  arm.add(cylinder(0.05, 0.05, 0.18, 10), S.gunmetal, [1.18 * s, 1.03, 0], [0, 0, 0.06 * s]);
  arm.add(cylinder(0.085, 0.085, 0.32, 14), S.gunmetal, [1.21 * s, 1.38, 0], [Math.PI / 2, 0, 0]);
  arm.add(cylinder(0.045, 0.045, 0.35, 10), S.hazard, [1.21 * s, 1.38, 0], [Math.PI / 2, 0, 0]);

  const fore = r.on(s > 0 ? 'foreL' : 'foreR').frame([0, 0, GZ]);
  const upper = plate(flip([[1.13, 1.36], [1.29, 1.36], [1.27, 1.56], [1.13, 1.74], [0.92, 1.85], [0.64, 1.86], [0.62, 1.78], [0.86, 1.73], [1.03, 1.62], [1.12, 1.5]]), 0.045, 0.012);
  for (const z of [-0.075, 0.075]) fore.add(upper, T.pale, [0, 0, z]);
  // Outer armour follows the curve in three overlapping plates
  for (const [x, y, len, roll] of [[1.3, 1.47, 0.24, -0.06], [1.22, 1.67, 0.26, 0.66], [1.03, 1.82, 0.26, 1.09]] as const) {
    fore.add(block(0.045, len, 0.24, { bevel: 0.016 }), S.armor, [x * s, y, 0], [0, 0, roll * s]);
  }
  fore.add(block(0.32, 0.05, 0.2, { bevel: 0.016 }), T.pale, [0.8 * s, 1.88, 0], [0, 0, -0.05 * s]);
  fore.add(chip(0.16, 0.014, 0.05), T.mark, [1.035 * s, 1.852, 0], [0, 0, (1.09 - Math.PI / 2) * s]);
  fore.add(chip(0.1, 0.02, 0.12), S.hazard, [0.79 * s, 1.908, 0], [0, 0, -0.05 * s]);
  fore.on(s > 0 ? 'glowL' : 'glowR').add(chip(0.2, 0.02, 0.03), T.windowBlue, [0.9 * s, 1.72, 0.09], [0, 0, -0.35 * s]);
  fore.pipe([[1.12 * s, 1.44, 0], [1.06 * s, 1.6, 0], [0.88 * s, 1.72, 0], [0.72 * s, 1.74, 0]], 0.028, S.rubber, 6);

  const head = r.on(s > 0 ? 'headL' : 'headR').frame([0, 0, GZ]);
  head.add(block(0.36, 0.06, 0.08, { bevel: 0.015 }), S.steel, [0.85 * s, 1.785, 0], [0, 0, -0.04 * s]);
  head.add(cylinder(0.055, 0.055, 0.22, 12), S.gunmetal, [0.68 * s, 1.76, 0], [Math.PI / 2, 0, 0]);
  head.add(block(0.12, 0.16, 0.13, { bevel: 0.025, taper: [0.9, 0.9] }), S.hazard, [0.66 * s, 1.68, 0], [0, 0, -0.25 * s]);
  head.add(cylinder(0.045, 0.028, 0.1, 10), S.gunmetal, [0.63 * s, 1.56, 0], [0, 0, -0.25 * s]);
  head.add(rod(0.012, 0.08, 6), S.brass, [0.61 * s, 1.49, 0], [0, 0, -0.25 * s]);
  r.on(s > 0 ? 'weldL' : 'weldR').frame([0, 0, GZ]).add(lathe([[0, 1.42], [0.035, 1.45], [0.045, 1.48], [0, 1.51]], 6), T.weld, [0.6 * s, 0, 0]);

  // Warning lamps on the fixed mounts
  r.add(rod(0.032, 0.05, 8, 0.028), S.gunmetal, [1.27 * s, 0.925, GZ - 0.15]);
  r.on('beacons').add(rod(0.024, 0.05, 8, 0.016), S.lightRed, [1.27 * s, 0.965, GZ - 0.15]);
}
