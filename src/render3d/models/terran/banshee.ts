import {
  block, clamp01, cylinder, horn, lathe, ModelBuilder, ring, S, smooth, sphere, TAU, type AnimState, type Model, type Poses, type Surface, type Vec3,
} from '../../kit';
import { AFT, blink, burn, engine, hull, louvres, merge, PALE, row, wing, type Station } from './airkit';
import { arc, boltCircle, spokes } from './arcs';
import { flight, plunge, wander, type Handling } from './flightMotion';
import { MECH } from './parts';
import { chance, pulse } from './suitKit';
import { bump, rock, scan, sinceShot } from './tankMotion';

/** Axis along X instead of Y. */
const SIDE: Vec3 = [0, 0, Math.PI / 2];
/** Fan centre. */
const FX = 0.485;
const FY = 0.08;
const FZ = -0.02;
/** Painted rocket noses, not lights. */
const WARHEAD: Surface = { color: 0xc8492a, metal: 0.2, rough: 0.45 };

/** Dull composite, so that a turning rotor does not flash. */
const BLADE: Surface = { ...S.steel, color: 0x555c64, metal: 0.45, rough: 0.62 };

/** Smoked glass, darker than the shared canopy so the cockpit stands out from blue paint. */
const GLASS: Surface = { color: 0x0d2a3a, metal: 0.5, rough: 0.07, glow: 0.05 };

/** A thin band standing proud of a fuselage section: canopy bows and seams. */
function band(z: number, depth: number, s: Omit<Station, 'z'>, grow = 0.006): ReturnType<typeof hull> {
  const g = { ...s, w: s.w + grow, top: s.top + grow };
  return hull([{ z: z + depth / 2, ...g }, { z: z - depth / 2, ...g }], 0.002);
}

/** Rotors answer first and hard; the fuselage hangs in them like a gondola and swings after. */
const HANDLING: Handling = { lean: 0.42, pitch: 0.15, leanKick: 2.5, pitchKick: 0.72, bank: 0.07, bankFast: 0.15, stiff: 36, damp: 3.8, rotor: 21 };
/** Seconds between the rockets of a salvo; the effects use the same. */
const SHOT_GAP = 0.07;
/** Rack centre, and the tubes that fire: left and right in turn, outer tube first. */
const RACK: Vec3 = [0.24, -0.08, 0.612];
const OUTER = 0.045;
const TUBE_Y = 0.0205;
/** Death: a blade lets go at once, the craft hits the ground at this share of the pose. */
const IMPACT = 0.72;

/**
 * Tactical strike craft: two big armoured lift fans hinged on the shoulders of a stubby two-seat fuselage, rocket
 * racks between cockpit and fans, and a long boom that ends in a shrouded tail rotor.
 */
export function banshee(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, FY, FZ])
    .part('ductL', [FX, FY, FZ], 'body')
    .part('ductR', [-FX, FY, FZ], 'body')
    .part('rotorL', [FX, FY, FZ], 'ductL')
    .part('rotorR', [-FX, FY, FZ], 'ductR')
    .part('chin', [0, -0.15, 0.5], 'body')
    .part('podL', [RACK[0], -0.03, 0.34], 'body')
    .part('podR', [-RACK[0], -0.03, 0.34], 'body');
  // In the order in which they leave
  for (const [i, x] of [RACK[0] + OUTER, -RACK[0] - OUTER, RACK[0] - OUTER, -RACK[0] + OUTER].entries()) {
    b.part(`round${i}`, [x, RACK[1] + TUBE_Y, RACK[2]], x > 0 ? 'podL' : 'podR');
  }
  b.part('fireL', [0.085, 0.075, -0.43], 'body')
    .part('fireR', [-0.085, 0.075, -0.43], 'body')
    .part('tail', [0, 0.06, -0.42], 'body')
    .part('tailRotor', [0, 0.07, -0.93], 'tail')
    .part('strobeL', [FX, FY + 0.1, FZ - 0.31], 'ductL')
    .part('strobeR', [-FX, FY + 0.1, FZ - 0.31], 'ductR');

  fuselage(b);
  tail(b);
  fan(b);
  racks(b);

  const muzzle = (x: number): Vec3 => [x, RACK[1] + TUBE_Y, RACK[2] + 0.03];
  return b.build({
    height: 0.42, radius: 0.68, hover: 2.6,
    muzzles: [
      { part: 'podL', at: muzzle(RACK[0] + OUTER) }, { part: 'podR', at: muzzle(-RACK[0] - OUTER) },
      { part: 'podL', at: muzzle(RACK[0] - OUTER) }, { part: 'podR', at: muzzle(-RACK[0] + OUTER) },
    ],
    exhausts: [{ part: 'body', at: [0.085, 0.075, -0.48] }, { part: 'body', at: [-0.085, 0.075, -0.48] }],
  }, animate);
}

function animate(p: Poses, s: AnimState): void {
  const { body, ductL, ductR, podL, podR, chin } = p;
  const f = flight(s, HANDLING);
  const t = s.time;
  const calm = 1 - s.move;
  const ready = smooth(s.combat);
  const relaxed = calm * (1 - ready);

  // Hover: the craft wanders in a small patch of air and the rotors keep leaning against it
  const dx = wander(t, 0.62, s.seed * 9) * calm;
  const dz = wander(t, 0.5, s.seed * 5 + 2) * calm;
  body.x = dx * 0.045;
  body.z = dz * 0.05;
  body.y = wander(t, 1.15, s.seed * 7) * (0.04 - s.move * 0.02) - Math.abs(f.lean) * 0.05;
  body.ry = wander(t, 0.41, s.seed * 3) * 0.05 * calm;

  // Idle habits, one at a time: swing each rotor to its stops, slew the sensor round, seat the racks
  let checkL = 0;
  let checkR = 0;
  let glance = scan(t + s.seed * 5, 1.1, 0.35) * 0.7;
  let seat = 0;
  if (relaxed > 0.01) {
    const slot = t / 5 + s.seed * 13;
    const n = Math.floor(slot);
    const u = slot - n;
    const pick = chance(n, s.seed);
    if (pick < 0.42) {
      checkL = Math.sin(clamp01((u - 0.12) / 0.3) * TAU) * 0.34 * relaxed;
      checkR = Math.sin(clamp01((u - 0.5) / 0.3) * TAU) * 0.34 * relaxed;
    } else if (pick < 0.66) {
      const sweep = Math.sin(smooth((u - 0.1) / 0.75) * TAU);
      glance = sweep * 1.5;
      body.ry += sweep * 0.12 * relaxed;
    } else if (pick < 0.84) seat = (bump(u, 0.2, 0.42) - bump(u, 0.46, 0.68)) * relaxed;
  }

  // Salvo: four rockets, left and right in turn; each shoves its own rack and pushes that shoulder back
  const shot = sinceShot(s);
  const brace = (shot < 0 ? smooth(1 + shot / 0.11) : 1 - smooth((shot - 0.3) / 0.3)) * s.combat;
  const kickL = pulse(shot, 0.018, 0.15) + pulse(shot - SHOT_GAP * 2, 0.018, 0.2);
  const kickR = pulse(shot - SHOT_GAP, 0.018, 0.15) + pulse(shot - SHOT_GAP * 3, 0.018, 0.2);
  const heave = pulse(shot, 0.24, 0.45);
  const settle = shot > 0.24 ? rock(shot - 0.24, 9, 4.5) : 0;
  const reload = bump(shot, 0.4, 0.66) * s.combat;

  // Nose down on the target, back up while the salvo pushes it
  const dive = 0.15 * ready + 0.13 * brace;
  body.rx = f.pitch + dive - heave * 0.24 + settle * 0.06 + wander(t, 0.77, s.seed * 4) * 0.02 * calm - dz * 0.03;
  body.rz = f.roll + dx * 0.05 + (kickR - kickL) * 0.06 + checkL * 0.05 - checkR * 0.05;
  body.ry += (kickL - kickR) * 0.045;
  body.z -= heave * 0.13 - brace * 0.05;
  body.y -= brace * 0.02;

  // Rotors hold their own angle in the air, whatever the body does below them
  const level = f.lean - f.pitch * 0.55 - dive * 1.1 + heave * 0.2 - dz * 0.09;
  const twist = Math.max(-0.4, Math.min(0.4, s.turn * 0.11)) + body.ry * 0.5 * calm;
  ductL.rx = level + twist + checkL + wander(t, 2.3, s.seed * 11) * 0.03 * calm;
  ductR.rx = level - twist + checkR + wander(t, 2.1, s.seed * 17 + 2) * 0.03 * calm;
  p.rotorL.ry = f.spinL;
  p.rotorR.ry = f.spinR;

  // The boom swings out behind a turn and dips when the nose jumps
  p.tail.ry = f.trail * 0.05 - (kickL - kickR) * 0.02;
  p.tail.rx = -f.pitchV * 0.03 - heave * 0.03;
  p.tailRotor.rx = f.spinT;

  // Racks drop to the target and snatch back with every shot; empty tubes load again from inside
  podL.y = podR.y = -0.03 * ready;
  podL.rx = 0.17 * ready + 0.05 * brace - kickL * 0.2 - reload * 0.12 + seat * 0.16;
  podR.rx = 0.17 * ready + 0.05 * brace - kickR * 0.2 - reload * 0.12 - seat * 0.16;
  podL.z = -kickL * 0.1;
  podR.z = -kickR * 0.1;
  podL.rz = -kickL * 0.05;
  podR.rz = kickR * 0.05;
  p.round0.z = load(shot, 0);
  p.round1.z = load(shot, 1);
  p.round2.z = load(shot, 2);
  p.round3.z = load(shot, 3);

  const look = Math.max(-1.2, Math.min(1.2, s.aim)) * ready;
  chin.ry = look + (glance + s.turn * 0.2) * (1 - ready);
  chin.rx = 0.3 * ready + (0.12 + wander(t, 0.9, 3) * 0.12) * (1 - ready);

  burn(p.fireL, s, 0);
  burn(p.fireR, s, 3);
  p.fireL.sz *= 1 + Math.min(0.5, Math.abs(f.leanV) * 0.12);
  p.fireR.sz *= 1 + Math.min(0.5, Math.abs(f.leanV) * 0.12);
  if (s.death > 0) crash(p, s);
  blink(p.strobeL, s.time, 1.1, 0.2);
  blink(p.strobeR, s.time, 1.1, 0.2);
}

/** A fired rocket is gone at once; the next one slides up from inside the rack. */
function load(shot: number, i: number): number {
  const t = shot - i * SHOT_GAP;
  return t <= 0 ? 0 : -0.07 * (1 - smooth((t - 0.38) / 0.12));
}

/** The left rotor tears itself off its hub. The other one still pulls, so the craft whirls round it all the way down. */
function crash(p: Poses, s: AnimState): void {
  const d = s.death;
  const { body, ductL, ductR, rotorL } = p;
  const fall = plunge(d, IMPACT);
  const jolt = pulse(d, 0.03, 0.12);
  const whirl = smooth(d / 0.16) * Math.min(d, IMPACT) ** 1.5;
  const slam = rock(d - IMPACT, 34, 9);
  const down = smooth((d - IMPACT) / 0.08);
  body.y = jolt * 0.12 - fall * 2.5 + Math.max(0, slam) * 0.07;
  body.x = Math.sin(whirl * 12) * 0.14 * (1 - down);
  body.ry = whirl * 13.5;
  body.rz = -jolt * 0.35 - smooth(d / 0.4) * 0.5 * (1 - down) - down * 0.36 + slam * 0.08;
  body.rx = smooth(d / 0.5) * 0.4 * (1 - down) + down * 0.09;
  // The broken rotor flies off spinning on edge, its fan folds up and is torn askew
  // It keeps its own way through the air: take out what the whirling body does
  const c = Math.cos(body.ry);
  const n = Math.sin(body.ry);
  const x = FX + d * 1.7 - body.x;
  const z = -d * 0.7;
  rotorL.x = c * x - n * z - FX;
  rotorL.z = n * x + c * z;
  rotorL.y = fall * 2.5 + smooth(d / 0.4) * 0.55 - d * d * 2.2;
  rotorL.rz = d * 9;
  rotorL.ry = d * 17;
  rotorL.sx = rotorL.sy = rotorL.sz = 1 - smooth((d - 0.45) / 0.2);
  ductL.rx = -0.5 * smooth(d / 0.2) * (1 - down * 0.6) + Math.sin(d * 45) * 0.12 * (1 - down);
  ductL.rz = -0.3 * jolt + 0.3 * down;
  ductL.ry = 0.5 * down;
  ductL.y = 0.05 * down;
  ductR.rx = 0.45 * smooth(d / 0.3) * (1 - down) + down * 0.15;
  ductR.rz = 0.75 * down;
  ductR.x = -0.12 * down;
  ductR.y = 0.03 * down;
  // The live rotor winds down once it is on the ground
  p.rotorR.ry = -d * 26 * (1 - 0.25 * d);
  // The boom breaks its back on the ground
  p.tail.rx = -0.12 * (1 - down) * smooth(d / 0.3) - down * 0.2;
  p.tail.ry = down * 0.75;
  p.tailRotor.rx = d * 14;
  p.fireL.sz *= 1 - down;
  p.fireR.sz *= 1 - down;
}

function fuselage(b: ModelBuilder): void {
  // Dark tub that carries everything, pinched at the fan hinges
  b.add('body', hull([
    { z: 0.68, w: 0.05, top: -0.02, bot: -0.085 },
    { z: 0.54, w: 0.1, top: 0.0, bot: -0.125 },
    { z: 0.28, w: 0.125, top: 0.05, bot: -0.15 },
    { z: 0.1, w: 0.118, top: 0.08, bot: -0.15 },
    { z: -0.22, w: 0.118, top: 0.08, bot: -0.13 },
    { z: -0.4, w: 0.08, top: 0.06, bot: -0.05 },
    { z: -0.48, w: 0.055, top: 0.05, bot: -0.01 },
  ], 0.012), S.gunmetal);

  // Nose: blunt armoured beak in two layers with a pale chevron, pitot probes
  b.add('body', hull([
    { z: 0.745, w: 0.042, top: -0.005, bot: -0.055, ct: [0.02, 0.018] },
    { z: 0.66, w: 0.082, top: 0.03, bot: -0.07, ct: [0.036, 0.035] },
    { z: 0.565, w: 0.112, top: 0.055, bot: -0.065, ct: [0.045, 0.045] },
  ], 0.01), S.armor);
  b.add('body', hull([
    { z: 0.7, w: 0.05, top: -0.06, bot: -0.092, ct: [0.02, 0.012] },
    { z: 0.55, w: 0.095, top: -0.07, bot: -0.137, ct: [0.03, 0.02] },
    { z: 0.38, w: 0.1, top: -0.07, bot: -0.158, ct: [0.03, 0.02] },
  ], 0.01), S.armorDark);
  b.add('body', block(0.075, 0.012, 0.06, { bevel: 0.004, taper: [0.8, 0.8] }), PALE, { at: [0, 0.04, 0.628], rot: [0.26, 0, 0] });
  b.add('body', hull([
    { z: 0.752, w: 0.03, top: -0.014, bot: -0.046, ct: [0.012, 0.01] }, { z: 0.735, w: 0.034, top: -0.01, bot: -0.05, ct: [0.012, 0.01] },
  ], 0.003), S.glass);
  b.add('body', band(0.655, 0.007, { w: 0.083, top: 0.0315, bot: -0.03, ct: [0.036, 0.035] }, 0.0015), S.frame);
  b.add('body', row(0.006, 0.026, 0.008, 4, 0.016), S.frame, { at: [0.098, -0.02, 0.61], rot: [0, -0.3, 0] }, true);
  b.add('body', horn([[0.055, -0.03, 0.68], [0.06, -0.03, 0.76], [0.06, -0.03, 0.83]], 0.007, 0.003, 5, 3), S.steel, {}, true);
  b.add('body', sphere(0.013, 8), S.lightWarm, { at: [0.034, -0.03, 0.738], scale: [1, 1, 0.6] }, true);

  // Tandem canopy: low gunner's glass, raised pilot's glass, bows and sills
  b.add('body', hull([
    { z: 0.6, w: 0.045, top: 0.05, bot: 0.0, ct: [0.02, 0.02] },
    { z: 0.52, w: 0.078, top: 0.105, bot: 0.0, ct: [0.036, 0.05] },
    { z: 0.4, w: 0.09, top: 0.13, bot: 0.0, ct: [0.042, 0.055] },
  ], 0.006), GLASS);
  b.add('body', hull([
    { z: 0.41, w: 0.075, top: 0.12, bot: 0.0, ct: [0.034, 0.05] },
    { z: 0.33, w: 0.092, top: 0.182, bot: 0.0, ct: [0.044, 0.065] },
    { z: 0.2, w: 0.095, top: 0.19, bot: 0.0, ct: [0.045, 0.065] },
  ], 0.006), GLASS);
  b.add('body', band(0.505, 0.014, { w: 0.08, top: 0.109, bot: 0.0, ct: [0.037, 0.05] }), S.steel);
  b.add('body', band(0.405, 0.022, { w: 0.09, top: 0.13, bot: 0.0, ct: [0.042, 0.055] }), S.gunmetal);
  b.add('body', band(0.32, 0.016, { w: 0.093, top: 0.183, bot: 0.0, ct: [0.044, 0.065] }), S.steel);
  b.add('body', block(0.012, 0.012, 0.14, { bevel: 0.003 }), S.steel, { at: [0, 0.119, 0.465], rot: [0.25, 0, 0] });
  b.add('body', block(0.012, 0.012, 0.12, { bevel: 0.003 }), S.steel, { at: [0, 0.188, 0.26], rot: [0.06, 0, 0] });
  b.add('body', hull([
    { z: 0.215, w: 0.098, top: 0.197, bot: 0.0, ct: [0.046, 0.066] },
    { z: 0.17, w: 0.088, top: 0.19, bot: 0.0, ct: [0.042, 0.06] },
    { z: 0.1, w: 0.05, top: 0.17, bot: 0.05, ct: [0.026, 0.04] },
  ], 0.007), S.armorDark);
  b.add('body', block(0.03, 0.01, 0.05, { bevel: 0.003 }), S.hazard, { at: [0, 0.192, 0.165], rot: [-0.16, 0, 0] });
  // Cheek plates beside the cockpit, stepped, with a pale edge and a step cut-out
  b.add('body', hull([
    { z: 0.56, w: 0.014, top: 0.045, bot: -0.055, ct: [0.008, 0.02] },
    { z: 0.42, w: 0.02, top: 0.062, bot: -0.075, ct: [0.01, 0.025] },
    { z: 0.21, w: 0.022, top: 0.08, bot: -0.07, ct: [0.01, 0.03] },
  ], 0.007), MECH, { at: [0.108, 0, 0] }, true);
  b.add('body', block(0.012, 0.03, 0.09, { bevel: 0.004 }), S.frame, { at: [0.128, -0.02, 0.43] }, true);
  b.add('body', block(0.012, 0.012, 0.16, { bevel: 0.003 }), PALE, { at: [0.124, 0.058, 0.33], rot: [-0.09, 0, 0] }, true);

  // Twin engine cowls either side of a sunken spine; intakes face forward beside the rear seat
  b.add('body', hull([
    { z: 0.17, w: 0.052, top: 0.155, bot: 0.03, ct: [0.022, 0.03] },
    { z: 0.08, w: 0.064, top: 0.2, bot: 0.0, ct: [0.028, 0.045] },
    { z: -0.17, w: 0.064, top: 0.195, bot: 0.0, ct: [0.028, 0.045] },
    { z: -0.31, w: 0.05, top: 0.14, bot: 0.02, ct: [0.024, 0.035] },
  ], 0.01), S.armor, { at: [0.082, 0, 0] }, true);
  b.add('body', hull([
    { z: 0.215, w: 0.05, top: 0.135, bot: 0.03, ct: [0.02, 0.03] },
    { z: 0.15, w: 0.056, top: 0.168, bot: 0.02, ct: [0.022, 0.035] },
  ], 0.006), S.steel, { at: [0.088, 0, 0] }, true);
  b.add('body', block(0.07, 0.07, 0.012, { bevel: 0.004 }), S.frame, { at: [0.09, 0.08, 0.214] }, true);
  b.add('body', row(0.066, 0.006, 0.012, 4, 0.017, 1), S.steel, { at: [0.09, 0.08, 0.222] }, true);
  // Seams, access hatches, gills
  b.add('body', band(0.0, 0.008, { w: 0.064, top: 0.1965, bot: 0.03, ct: [0.028, 0.045] }, 0.002), S.frame, { at: [0.082, 0, 0] }, true);
  b.add('body', block(0.05, 0.008, 0.085, { bevel: 0.003 }), S.armorDark, { at: [0.082, 0.199, 0.052] }, true);
  b.add('body', louvres(0.046, 0.095, 5, 0.012), S.steel, { at: [0.082, 0.197, -0.09] }, true);
  b.add('body', block(0.008, 0.008, 0.11, { bevel: 0.002 }), S.hazard, { at: [0.122, 0.182, -0.09], rot: [0, 0, 0.7] }, true);
  // Spine: machinery deck, cloak emitter, mast
  b.add('body', hull([
    { z: 0.2, w: 0.04, top: 0.17, bot: 0.05, ct: [0.012, 0.012] },
    { z: -0.2, w: 0.04, top: 0.165, bot: 0.05, ct: [0.012, 0.012] },
    { z: -0.4, w: 0.034, top: 0.11, bot: 0.03, ct: [0.012, 0.012] },
  ], 0.005), S.frame);
  b.add('body', cylinder(0.009, 0.009, 0.26, 7, 0), S.brass, { at: [0.012, 0.166, -0.05], rot: AFT });
  b.add('body', cylinder(0.008, 0.008, 0.26, 6, 0), S.steel, { at: [-0.013, 0.166, -0.05], rot: AFT });
  b.add('body', row(0.05, 0.022, 0.02, 3, 0.09), S.gunmetal, { at: [0, 0.165, -0.06] });
  b.add('body', cylinder(0.026, 0.032, 0.03, 12), S.steel, { at: [0, 0.165, -0.24] });
  b.add('body', cylinder(0.017, 0.017, 0.012, 10, 0), S.lightBlue, { at: [0, 0.182, -0.24] });
  b.add('body', horn([[0.02, 0.15, -0.31], [0.022, 0.25, -0.35], [0.022, 0.32, -0.38]], 0.006, 0.002, 5, 3), S.steel);

  // Exhausts with heat shields
  engine(b, 'body', 'fireL', [0.085, 0.075, -0.37], 0.056, 0.13);
  engine(b, 'body', 'fireR', [-0.085, 0.075, -0.37], 0.056, 0.13);
  b.add('body', hull([
    { z: -0.27, w: 0.054, top: 0.158, bot: 0.03, ct: [0.026, 0.04] },
    { z: -0.33, w: 0.056, top: 0.146, bot: 0.03, ct: [0.026, 0.04] },
  ], 0.006), S.steel, { at: [0.084, 0, 0] }, true);
  b.add('body', merge([-0.026, 0, 0.026].map((x) => [block(0.018, 0.008, 0.1, { bevel: 0.003, taper: [1, 0.8] }), { at: [x, 0, 0] as Vec3 }] as const)), S.hull, { at: [0.085, 0.142, -0.37], rot: [-0.12, 0, 0] }, true);

  // Hinge yokes: trunnion, clamp and hoses reaching the fans
  b.add('body', block(0.075, 0.16, 0.2, { bevel: 0.016, taper: [0.75, 0.65] }), S.gunmetal, { at: [0.125, 0.035, FZ] }, true);
  b.add('body', cylinder(0.05, 0.05, 0.09, 16), S.steel, { at: [0.155, FY, FZ], rot: SIDE }, true);
  b.add('body', horn([[0.09, 0.1, 0.17], [0.15, 0.13, 0.13], [0.185, 0.09, 0.06]], 0.011, 0.011, 6, 6), S.rubber, {}, true);
  b.add('body', horn([[0.1, 0.02, -0.24], [0.16, 0.06, -0.19], [0.185, 0.07, -0.1]], 0.012, 0.012, 6, 6), S.rubber, {}, true);
  // Belly: keel rails, vents, folded skids
  b.add('body', horn([[0.11, -0.13, 0.26], [0.115, -0.19, 0.2], [0.115, -0.19, -0.18], [0.095, -0.12, -0.25]], 0.011, 0.011, 6, 8), S.steel, {}, true);
  b.add('body', block(0.1, 0.03, 0.3, { bevel: 0.01, taper: [1.2, 1.1] }), S.armorDark, { at: [0, -0.158, 0.03] });
  b.add('body', row(0.006, 0.02, 0.028, 4, 0.045), S.lightWarm, { at: [0.12, -0.055, -0.17] }, true);

  // Sensor turret under the nose: collar, ball, two lenses
  b.add('body', cylinder(0.052, 0.045, 0.03, 14), S.steel, { at: [0, -0.142, 0.5] });
  b.add('chin', lathe([[0, -0.052], [0.026, -0.046], [0.045, -0.026], [0.05, 0], [0.045, 0.02], [0, 0.02]], 14, true), S.gunmetal, { at: [0, -0.165, 0.5] });
  b.add('chin', block(0.075, 0.04, 0.04, { bevel: 0.008 }), S.hull, { at: [0, -0.168, 0.535] });
  b.add('chin', cylinder(0.014, 0.014, 0.014, 10, 0), S.lightRed, { at: [0.018, -0.168, 0.555], rot: AFT });
  b.add('chin', cylinder(0.012, 0.012, 0.012, 10, 0), S.glass, { at: [-0.018, -0.168, 0.556], rot: AFT });
}

function tail(b: ModelBuilder): void {
  // Boom: dark core, three overlapping team plates, conduits along the flanks
  b.add('tail', hull([
    { z: -0.38, w: 0.065, top: 0.105, bot: -0.02 },
    { z: -0.6, w: 0.042, top: 0.1, bot: 0.02 },
    { z: -0.86, w: 0.03, top: 0.1, bot: 0.04 },
  ], 0.008), S.gunmetal);
  for (const [z, w, d] of [[-0.49, 0.056, 0.13], [-0.625, 0.046, 0.115], [-0.75, 0.038, 0.11]] as const) {
    b.add('tail', hull([
      { z: z + d / 2, w: w * 0.92, top: 0.112, bot: 0.05, ct: [w * 0.45, 0.024] },
      { z: z - d / 2, w: w, top: 0.121, bot: 0.05, ct: [w * 0.45, 0.026] },
    ], 0.005), z === -0.625 ? S.armor : S.hull);
    b.add('tail', block(w * 0.7, 0.006, 0.014, { bevel: 0.002 }), S.frame, { at: [0, 0.119, z] });
  }
  b.add('tail', horn([[0.07, 0.02, -0.4], [0.052, 0.035, -0.58], [0.036, 0.055, -0.84]], 0.01, 0.007, 6, 6), S.steel, {}, true);
  b.add('tail', merge([-0.5, -0.62, -0.74].map((z, i) => [block(0.13 - i * 0.022, 0.014, 0.018, { bevel: 0.004 }), { at: [0, 0.034 + i * 0.006, z] as Vec3 }] as const)), S.steel);

  // Shrouded tail rotor
  const at: Vec3 = [0, 0.07, -0.93];
  b.add('tail', lathe([
    [0.088, -0.03], [0.1, -0.04], [0.118, -0.034], [0.126, -0.018], [0.126, 0.018], [0.118, 0.034], [0.1, 0.04], [0.088, 0.03], [0.088, -0.03],
  ], 24, true), MECH, { at, rot: SIDE });
  b.add('tail', ring(0.089, 0.007, 24, 5), S.steel, { at: [0.034, at[1], at[2]], rot: SIDE }, true);
  b.add('tail', spokes(3, 0.0, 0.09, 0.012, 0.01, 0, 0.5, 0.002), S.steel, { at: [-0.018, at[1], at[2]], rot: SIDE });
  const paddle = wing([{ x: 0.014, y: 0, front: 0.014, back: -0.01, t: 0.007 }, { x: 0.082, y: 0, front: 0.018, back: -0.016, t: 0.004 }], 0.002);
  b.add('tailRotor', merge(Array.from({ length: 5 }, (_, i) => [paddle, { rot: [0.5, (i / 5) * Math.PI * 2, 0] as Vec3 }] as const)), S.hull, { at: [0.006, at[1], at[2]], rot: SIDE });
  b.add('tailRotor', cylinder(0.02, 0.024, 0.05, 10), S.gunmetal, { at, rot: SIDE });

  // Fin on top, ventral skid, broad stabilisers with drooped end plates
  b.add('tail', wing([
    { x: 0.1, y: 0, front: -0.84, back: -1.0, t: 0.03 },
    { x: 0.22, y: 0, front: -0.93, back: -1.06, t: 0.022 },
    { x: 0.27, y: 0, front: -0.99, back: -1.08, t: 0.012 },
  ]), S.armor, { at: [0, 0.07, 0], rot: [0, 0, Math.PI / 2] });
  b.add('tail', wing([
    { x: 0.175, y: 0, front: -0.89, back: -1.033, t: 0.03 },
    { x: 0.2, y: 0, front: -0.91, back: -1.05, t: 0.028 },
  ]), PALE, { at: [0, 0.07, 0], rot: [0, 0, Math.PI / 2] });
  b.add('tail', wing([
    { x: 0.1, y: 0, front: -0.86, back: -0.98, t: 0.024 },
    { x: 0.17, y: 0, front: -0.93, back: -1.0, t: 0.012 },
  ]), S.armorDark, { at: [0, 0.07, 0], rot: [0, 0, -Math.PI / 2] });
  b.add('tail', wing([
    { x: 0.02, y: 0, front: -0.73, back: -0.87, t: 0.034 },
    { x: 0.24, y: 0.03, front: -0.83, back: -0.95, t: 0.024 },
  ]), S.hull, { at: [0, 0.075, 0] }, true);
  b.add('tail', block(0.17, 0.012, 0.03, { bevel: 0.004 }), S.armorDark, { at: [0.145, 0.096, -0.915], rot: [0, 0.38, 0.13] }, true);
  b.add('tail', wing([
    { x: 0.165, y: 0.02, front: -0.794, back: -0.928, t: 0.034 },
    { x: 0.2, y: 0.0248, front: -0.81, back: -0.938, t: 0.032 },
  ]), S.hazard, { at: [0, 0.075, 0] }, true);
  b.add('tail', hull([
    { z: -0.79, w: 0.006, top: 0.13, bot: 0.08, ct: [0.003, 0.012] },
    { z: -0.9, w: 0.011, top: 0.17, bot: 0.045, ct: [0.005, 0.016] },
    { z: -1.02, w: 0.008, top: 0.165, bot: 0.07, ct: [0.004, 0.012] },
  ], 0.004), S.armor, { at: [0.245, 0, 0] }, true);
  b.add('tail', sphere(0.011, 6), S.lightRed, { at: [0, 0.345, -1.03] });
}

function fan(b: ModelBuilder): void {
  const at: Vec3 = [FX, FY, FZ];
  const place = (y = 0): { at: Vec3 } => ({ at: [FX, FY + y, FZ] });
  const astern = (y: number): { at: Vec3 } => ({ at: [FX, FY + y, FZ - 0.31] });
  // Structural ring: dark duct wall, steel bell-mouth
  b.add('ductL', lathe([
    [0.266, -0.075], [0.276, -0.092], [0.3, -0.092], [0.314, -0.07], [0.314, 0.06], [0.3, 0.07], [0.266, 0.06], [0.266, -0.075],
  ], 32, true), S.gunmetal, place(), 'ductR');
  b.add('ductL', lathe([[0.262, 0.05], [0.31, 0.066], [0.312, 0.08], [0.296, 0.088], [0.278, 0.082], [0.262, 0.05]], 32, true), S.steel, place(), 'ductR');
  b.add('ductL', ring(0.268, 0.007, 28, 4), S.lightBlue, place(-0.068), 'ductR');

  // Team armour in separate curved plates: a tall outer guard, its neighbours, and shorter inner pieces
  const guard = [[0.306, -0.066], [0.332, -0.086], [0.362, -0.06], [0.376, 0.0], [0.368, 0.05], [0.342, 0.094], [0.314, 0.106], [0.294, 0.092]] as const;
  const side = [[0.306, -0.05], [0.324, -0.066], [0.34, -0.05], [0.348, 0.015], [0.34, 0.056], [0.322, 0.086], [0.306, 0.092], [0.292, 0.08]] as const;
  b.add('ductL', arc(guard, 52, 128, 12), S.armor, place(), 'ductR');
  b.add('ductL', arc(side, 6, 48, 6), S.armor, place(), 'ductR');
  b.add('ductL', arc(side, 132, 174, 6), MECH, place(), 'ductR');
  b.add('ductL', arc(side, -46, 1, 6), MECH, place(), 'ductR');
  b.add('ductL', arc(side, 179, 226, 6), MECH, place(), 'ductR');
  // Pale strips, hazard block, recessed vents, bolts, clamps over the gaps
  const lip = [[0.318, 0.087], [0.336, 0.064], [0.342, 0.068], [0.324, 0.093]] as const;
  b.add('ductL', arc(lip, 12, 42, 4, 0.002), PALE, place(), 'ductR');
  b.add('ductL', arc(lip, 138, 168, 4, 0.002), PALE, place(), 'ductR');
  b.add('ductL', arc([[0.35, 0.074], [0.369, 0.042], [0.375, 0.046], [0.356, 0.08]], 81, 99, 3, 0.002), S.hazard, place(), 'ductR');
  for (const a of [57, 105]) {
    for (const y of [-0.034, -0.006, 0.022]) b.add('ductL', arc([[0.35, y - 0.008], [0.3745, y - 0.008], [0.3765, y + 0.008], [0.35, y + 0.008]], a, a + 18, 2, 0.002), S.frame, place(), 'ductR');
  }
  b.add('ductL', arc([[0.34, -0.03], [0.349, -0.03], [0.354, 0.012], [0.34, 0.012]], 16, 38, 2, 0.003), S.armorDark, place(), 'ductR');
  b.add('ductL', arc([[0.34, -0.03], [0.349, -0.03], [0.354, 0.012], [0.34, 0.012]], 142, 164, 2, 0.003), S.armorDark, place(), 'ductR');
  for (const a of [50, 130]) b.add('ductL', arc([[0.3, -0.07], [0.33, -0.075], [0.352, -0.02], [0.35, 0.05], [0.325, 0.09], [0.296, 0.086]], a - 2.5, a + 2.5, 1, 0.003), S.steel, place(), 'ductR');
  b.add('ductL', boltCircle(0.283, 8, 0.007), S.hull, place(0.086), 'ductR');

  b.add('ductL', cylinder(0.012, 0.018, 0.02, 8, 0.002), S.gunmetal, astern(0.092), 'ductR');
  b.add('strobeL', sphere(0.012, 8), S.lightRed, astern(0.103), 'strobeR');

  // Hinge block on the inner side, bridging to the trunnion
  b.add('ductL', block(0.06, 0.15, 0.24, { bevel: 0.016, taper: [0.8, 0.7] }), S.gunmetal, { at: [FX - 0.297, FY, FZ] }, 'ductR');
  b.add('ductL', cylinder(0.062, 0.062, 0.02, 16, 0.004), S.hull, { at: [FX - 0.334, FY, FZ], rot: SIDE }, 'ductR');
  b.add('ductL', block(0.03, 0.012, 0.12, { bevel: 0.003 }), S.hazard, { at: [FX - 0.297, FY + 0.077, FZ] }, 'ductR');

  // Stators and steering vanes under the rotor, motor pod in the middle
  b.add('ductL', spokes(5, 0.05, 0.272, 0.016, 0.05, 0.25, 0.3), S.steel, place(-0.045), 'ductR');
  b.add('ductL', cylinder(0.06, 0.035, 0.07, 14), S.gunmetal, place(-0.05), 'ductR');
  b.add('ductL', merge([-0.15, -0.075, 0.075, 0.15].map((z) => [block(Math.sqrt(0.27 * 0.27 - z * z) * 2, 0.045, 0.008, { bevel: 0.002 }), { at: [0, 0, z] as Vec3, rot: [0.3, 0, 0] as Vec3 }] as const)), S.frame, place(-0.082), 'ductR');

  // Rotor: broad twisted paddles with pale tips
  const inner = wing([
    { x: 0.045, y: 0, front: 0.026, back: -0.022, t: 0.016 }, { x: 0.14, y: 0.004, front: 0.052, back: -0.036, t: 0.011 }, { x: 0.234, y: 0.0065, front: 0.047, back: -0.048, t: 0.007 },
  ], 0.003);
  const tip = block(0.024, 0.008, 0.095, { bevel: 0.002 });
  const around = (g: typeof inner, out = 0): typeof inner => merge(Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return [g, { at: [Math.cos(a) * out, 0.006 * Math.sign(out), -Math.sin(a) * out] as Vec3, rot: [-0.3, a, 0] as Vec3 }] as const;
  }));
  b.add('rotorL', around(inner), BLADE, place(0.02), 'rotorR');
  b.add('rotorL', around(tip, 0.245), S.hazard, place(0.02), 'rotorR');
  b.add('rotorL', lathe([[0.056, -0.02], [0.058, 0.028], [0.046, 0.05], [0.036, 0.05], [0.032, 0.066], [0.016, 0.072], [0, 0.072]], 12, true), S.gunmetal, { at }, 'rotorR');
  b.add('rotorL', cylinder(0.02, 0.022, 0.012, 8, 0), S.hazard, place(0.074), 'rotorR');
  b.add('rotorL', cylinder(0.062, 0.062, 0.014, 12, 0.002), MECH, place(0.022), 'rotorR');
}

function racks(b: ModelBuilder): void {
  // Pylon from the cheek to the rack
  b.add('body', hull([
    { z: 0.46, w: 0.07, top: -0.01, bot: -0.05, ct: [0.02, 0.012] },
    { z: 0.28, w: 0.08, top: 0.01, bot: -0.06, ct: [0.02, 0.015] },
  ], 0.008), S.gunmetal, { at: [0.15, 0, 0] }, true);
  b.add('body', cylinder(0.01, 0.01, 0.16, 7, 0), S.brass, { at: [0.165, -0.085, 0.3], rot: [Math.PI / 2 - 0.12, 0.25, 0] }, true);

  // Box launcher: armoured shell, dark face with six tubes, warheads showing
  const [x, y] = [0.24, -0.08];
  b.add('podL', hull([
    { z: 0.6, w: 0.078, top: 0.052, bot: -0.058, ct: [0.016, 0.016] },
    { z: 0.55, w: 0.086, top: 0.06, bot: -0.062, ct: [0.02, 0.02] },
    { z: 0.33, w: 0.086, top: 0.06, bot: -0.062, ct: [0.02, 0.02] },
    { z: 0.27, w: 0.066, top: 0.045, bot: -0.045, ct: [0.018, 0.018] },
  ], 0.008), S.hull, { at: [x, y, 0] }, 'podR');
  b.add('podL', hull([
    { z: 0.565, w: 0.074, top: 0.074, bot: 0.05, ct: [0.02, 0.008] },
    { z: 0.36, w: 0.074, top: 0.078, bot: 0.05, ct: [0.02, 0.008] },
    { z: 0.31, w: 0.06, top: 0.066, bot: 0.045, ct: [0.018, 0.006] },
  ], 0.005), S.armor, { at: [x, y, 0] }, 'podR');
  b.add('podL', block(0.13, 0.006, 0.022, { bevel: 0.002 }), S.hazard, { at: [x, y + 0.077, 0.53] }, 'podR');
  b.add('podL', row(0.09, 0.006, 0.01, 3, 0.024), S.frame, { at: [x, y + 0.079, 0.42] }, 'podR');
  b.add('podL', block(0.012, 0.05, 0.13, { bevel: 0.004 }), S.armorDark, { at: [x + 0.086, y, 0.44] }, 'podR');
  b.add('podL', block(0.136, 0.092, 0.012, { bevel: 0.004 }), S.frame, { at: [x, y - 0.003, 0.602] }, 'podR');
  const grid = [-0.045, 0, 0.045].flatMap((gx) => [-0.0235, 0.0235].map((gy): Vec3 => [gx, gy, 0]));
  const tube = lathe([[0.0165, -0.014], [0.021, -0.014], [0.021, 0.014], [0.0165, 0.014], [0.0165, -0.014]], 8, true);
  const nose = lathe([[0.0135, -0.02], [0.0135, 0.0], [0.008, 0.018], [0, 0.027]], 8, true);
  b.add('podL', merge(grid.map((g) => [tube, { at: g, rot: AFT }] as const)), S.steel, { at: [x, y - 0.003, 0.612] }, 'podR');
  b.add('podL', merge(grid.filter(([gx, gy]) => gy < 0 || gx === 0).map((g) => [nose, { at: g, rot: AFT }] as const)), WARHEAD, { at: [x, y - 0.003, 0.612] }, 'podR');
  for (const [i, gx] of [OUTER, -OUTER].entries()) {
    b.add(`round${i * 2}`, nose, WARHEAD, { at: [x + gx, y + TUBE_Y, RACK[2]], rot: AFT }, `round${i * 2 + 1}`);
  }
  // Blast vents at the back
  b.add('podL', merge(grid.map((g) => [cylinder(0.014, 0.012, 0.03, 7, 0), { at: [g[0] * 0.8, g[1] * 0.8, 0] as Vec3, rot: AFT }] as const)), S.gunmetal, { at: [x, y, 0.262] }, 'podR');

}
