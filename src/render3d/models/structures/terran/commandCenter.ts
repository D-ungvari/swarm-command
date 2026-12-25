import { clamp01, cylinder, gem, kick, lathe, ModelBuilder, ring, S, smooth, TAU, tint, type AnimState, type Model, type ModelMeta, type PartPose, type Poses, type Vec3 } from '../../../kit';
import { fortressTurret } from './fortressTurret';
import { BEAM, BEAM_TILT, orbitalUplink } from './orbitalUplink';
import {
  antenna, arc, blink, bolts, boltRow, box, chamfered, chip, clutter, dish, fanBlades, fanWell, floodlight, hazard, ladder, loft, nozzle, radial,
  railing, Rig, rod, roofUnit, runningLight, slab, T, tipToward, vent,
} from './parts';
import { declareNumber, paintNumber, showNumber } from './houseNumber';

/** Round headquarters on four landing legs: split armour dome, bridge over the hangar, control tower, radar and crane. */
export function commandCenter(): Model { return headquarters('plain'); }

/** The same hall with its crown opened for a steerable uplink dish and four beam masts. */
export function orbitalCommand(): Model { return headquarters('orbital'); }

/** The hall dug in behind armour skirts, with a heavy twin-gun turret instead of the dome crown. */
export function planetaryFortress(): Model { return headquarters('fortress'); }

type Kind = 'plain' | 'orbital' | 'fortress';

const QUARTER = Math.PI / 2;
/** Middle of the painted number on the canopy of the hangar. */
const NUMBER: Vec3 = [0, 1.35, 1.55];
const LAMP_OFF = tint(S.lightRed, 0x4a1512, { glow: 0.25 });
const LANE_OFF = tint(S.lightBlue, 0x1c4a70, { glow: 0.4 });
/** Light that falls out of the open hangar onto the ramp. */
const SPILL = [0.75, 0.4, 0.18].map((glow) => tint(S.lightWarm, 0xe8701f, { glow }));
/** Engine flame below its bell, longest while the hall climbs. */
const FLAME = lathe([[0.02, -0.12], [0.12, 0.06], [0.22, 0.24], [0.23, 0.36], [0.19, 0.42], [0, 0.42]], 12);
const CORE = tint(S.lightWarm, 0xff9a3c, { glow: 2.4 });
const FLASH = [3, 1.7, 0.8].map((glow) => tint(S.lightWarm, 0xffb45c, { glow }));
const STROBE = tint(S.lightWarm, 0xffa21c, { glow: 3.5 });
const EMBER = tint(S.lightWarm, 0xff5a18, { glow: 1.7 });

function headquarters(kind: Kind): Model {
  const flies = kind !== 'fortress';
  const b = new ModelBuilder();
  b.part('body')
    .part('lights', [0, 1, 0], 'body')
    .part('flash', [0, 0.1, 1.98], 'body')
    .part('radar', [-1.2, 1.5, -1.16], 'body')
    .part('chase', [0, 1.5, 0], 'body')
    .part('runway', [0, 0.05, 2.22], 'body')
    .part('clampL', [0.55, 0.4, 2.13], 'body')
    .part('clampR', [-0.55, 0.4, 2.13], 'body')
    .part('pistons', [0, 0.9, 0], 'body')
    .part('doorL', [0.25, 0.4, 2.0], 'body')
    .part('doorR', [-0.25, 0.4, 2.0], 'body')
    .part('glow', [0, 0.06, 2.02], 'body')
    .part('strobes', [0, 1.3, 1.66], 'body')
    .part('weld', [0.1, 0.34, 1.97], 'body')
    .part('array', [1.16, 2.5, -1.14], 'body')
    .part('crane', [-1.72, 1.1, 0.34], 'body')
    .part('cable', [-1.72, 1.65, -0.36], 'crane')
    .part('hook', [-1.72, 1.65, -0.36], 'crane');
  declareNumber(b, NUMBER, 'body');
  if (kind === 'fortress') {
    b.part('heat', [0, 2.0, 0], 'body').part('signA', [0, 1.12, 0], 'body').part('signB', [0, 1.12, 0], 'body');
    b.part('mount', [0, 2.0, 0], 'body').part('turret', [0, 2.1, 0], 'mount')
      .part('gunL', [0.42, 2.44, 0.4], 'turret').part('gunR', [-0.42, 2.44, 0.4], 'turret').part('sight', [0, 2.84, -0.2], 'turret');
  } else {
    b.part('ring', [0, 2.0, 0], 'body').part('fanL', [1.5, 1.12, 1.5], 'body').part('fanR', [-1.5, 1.12, 1.5], 'body').part('flames', [0, 0.46, 0], 'body');
    LEGS.forEach(([sin, cos], i) => b.part(`leg${i}`, [2.24 * sin, 0.6, 2.24 * cos], 'body'));
  }
  if (kind === 'orbital') b.part('uplink', [0, 2.2, 0], 'body').part('dish', [0, 2.72, 0], 'uplink').part('pulse', [0, 2.2, 0], 'body')
    .part('beam', BEAM, 'dish').part('rim0', BEAM, 'dish').part('rim1', BEAM, 'dish').part('rim2', BEAM, 'dish').part('wave0', BEAM, 'dish').part('wave1', BEAM, 'dish');
  if (kind === 'plain') b.part('core', [0, 2.0, 0], 'body').part('crown', [0, 2.0, 0], 'body').part('beacon', [0, 2.2, 0], 'crown');
  const r = new Rig(b, 'body');

  hull(r);
  radial(4, Math.PI / 4, (a, i) => pod(r, a, i, kind));
  drum(r);
  dome(r, kind);
  hangar(r);
  controlTower(r);
  radarMast(r);
  sideDecks(r);
  rearDeck(r);

  if (kind === 'orbital') orbitalUplink(r);
  else if (kind === 'fortress') fortressTurret(r);

  const meta: ModelMeta = {
    height: kind === 'plain' ? 2.6 : kind === 'orbital' ? 3.5 : 3.0,
    radius: 2.55,
    muzzles: kind === 'fortress' ? [{ part: 'gunL', at: [0.42, 2.44, 2.3] }, { part: 'gunR', at: [-0.42, 2.44, 2.3] }] : [],
    // The outer two reactor stacks
    exhausts: [{ part: 'body', at: [0.36, 1.42, -1.72] }, { part: 'body', at: [-0.36, 1.42, -1.72] }],
    welds: [{ part: 'weld', at: [0.1, 0.36, 2.02] }],
  };
  return b.build(meta, (p, s) => {
    const busy = clamp01(s.busy);
    animateHall(p, s, busy);
    if (flies) animateFlight(p, s, busy);
    if (s.death > 0) collapse(p, s.death);
    if (kind === 'plain') {
      // Work lifts the crown off its glowing seat
      p.crown.y = busy * (0.12 + 0.02 * Math.sin(s.time * 3.1));
      p.core.y = (busy - 1) * 0.12;
      p.beacon.ry = s.time;
      show(p.beacon, s.death < LIGHTS_OUT);
    } else if (kind === 'orbital') animateUplink(p, s);
    else animateTurret(p, s);
  });
}

/** Share of the death pose after which the last lamp is out. */
const LIGHTS_OUT = 0.3;

/** Shows a part or folds it away into its pivot. */
function show(p: PartPose, on: boolean): void { p.sx = p.sy = p.sz = on ? 1 : 0.001; }

/** The front left leg gives way, the hall drops onto it and everything tall falls over. */
function collapse(p: Poses, death: number): void {
  const drop = smooth(death / 0.55);
  const bounce = death > 0.5 ? Math.sin((death - 0.5) * 18) * Math.exp(-(death - 0.5) * 9) * 0.05 : 0;
  p.body.y -= 0.34 * drop - bounce;
  p.body.rx += 0.09 * drop;
  p.body.rz -= 0.11 * drop;
  p.crane.rx = 0.5 * drop;
  p.crane.rz = 0.75 * drop;
  p.radar.rx = 0.7 * drop;
  p.array.rx = 0.5 * drop;
  p.chase.y = p.runway.y = -0.12;
}

/** Directions of the four landing legs (sin, cos), in the order in which `radial` visits them. */
const LEGS = [1, 3, 5, 7].map((k) => [Math.sin((k * Math.PI) / 4), Math.cos((k * Math.PI) / 4)] as const);

/** What every version of the hall does: hangar, lights, crane, radar. */
function animateHall(p: Poses, s: AnimState, busy: number): void {
  showNumber(p, s.seed);
  const time = s.time;
  const site = s.build < 1;
  // Below 40 % health the electrics stutter and the radar hangs
  const hurt = clamp01((0.4 - s.health) * 4);
  const stutter = hurt > 0 && Math.sin(time * 23) + Math.sin(time * 41) > 1.4 - hurt ? 1 : 0;
  // Dark while it is a building site; the mains flicker twice and fail when it is destroyed
  const dying = s.death > 0 && (s.death > LIGHTS_OUT || Math.sin(s.death * 60) < 0);
  show(p.lights, !site && !stutter && !dying);
  p.radar.ry = time * 0.55;
  p.radar.rx = hurt * (0.3 + 0.04 * Math.sin(time * 9));
  p.array.ry = Math.sin(time * 0.4) * 1.3;

  // Landing lights run round the hall and up the ramp; faster while the hangar works
  p.chase.ry = (runningLight(time, busy > 0.5 ? 1.6 : 3.2, 8) * TAU) / 8;
  p.chase.y = site || stutter ? -0.12 : 0;
  const step = runningLight(time, busy > 0.5 ? 0.8 : 1.6, 4);
  p.runway.y = site || stutter || step === 3 ? -0.1 : step * 0.03;
  p.runway.z = -step * 0.085;

  // Door leaves run into the guide towers, half shut again now and then; the clamps ride with them
  const out = clamp01(s.open);
  const open = Math.max(out, busy * (0.72 + 0.28 * smooth(Math.sin(time * 0.9) * 1.6 + 0.8)));
  p.doorL.x = open * 0.24;
  p.doorR.x = -p.doorL.x;
  p.doorL.sx = p.doorR.sx = 1 - open * 0.72;
  const clamp = 0.07 * (0.5 + 0.5 * Math.sin(time * 2.4)) * busy * (1 - out) - 0.05 * out;
  p.clampL.x = -clamp;
  p.clampR.x = clamp;
  p.pistons.y = 0.03 + Math.sin(time * 5) * busy * 0.05;
  p.glow.sz = 0.001 + open;
  p.glow.y = open > 0.02 ? 0 : -0.1;
  // Somebody comes out: the light of the hall bursts down the ramp and shrinks back with the closing doors
  p.flash.sx = 0.001 + out;
  p.flash.sz = 0.001 + out * out;
  p.flash.y = out > 0.02 ? 0 : -0.1;
  // Amber warning lamps pop up beside the bridge roof and flash in turn with the ramp lights
  p.strobes.y = out > 0.1 || (busy > 0.3 && blink(time, 0.8, 0.55)) ? 0 : -0.14;
  // Welding on the new SCV: bursts of flicker with pauses
  const arc = busy > 0.3 && out < 0.05 && Math.sin(time * 1.7) > -0.35 && Math.sin(time * 47) + Math.sin(time * 71) > -0.5;
  p.weld.sx = p.weld.sy = arc ? 0.8 + 0.35 * Math.sin(time * 59) : 0.001;
  p.weld.x = Math.sin(time * 0.8) * 0.2;

  // The jib is parked over the crates and swings loads while there is work to do
  const work = site ? 1 : busy;
  p.crane.ry = 0.25 + (smooth(Math.sin(time * 0.55) + 0.5) * 1.25 + 0.04 * Math.sin(time * 2.2)) * work + Math.sin(time * 0.21) * 0.06;
  p.cable.sy = 1 + (0.75 + 0.55 * Math.cos(time * 1.1)) * work * 0.7;
  p.hook.y = (1 - p.cable.sy) * 0.26;
  p.cable.rx = p.hook.rx = 0.05 * Math.sin(time * 2.2) * (0.3 + work);
  p.cable.rz = p.hook.rz = 0.09 * Math.cos(time * 2.2) * work;
}

const CRUISE = 1.7;

/** `alt` 0..1 takes the hall off the ground: crouch, heavy climb, legs drawn in, slow sway on four engines. */
function animateFlight(p: Poses, s: AnimState, busy: number): void {
  const time = s.time;
  const crouch = s.alt < 0.2 ? Math.sin((s.alt / 0.2) * Math.PI) : 0;
  const air = smooth((s.alt - 0.16) / 0.84);
  p.body.y = air * (CRUISE + 0.07 * Math.sin(time * 1.3)) - crouch * 0.09;
  p.body.rx = air * (0.022 * Math.sin(time * 0.83) + 0.05 * s.move);
  p.body.rz = air * 0.028 * Math.sin(time * 0.61 + 1);
  p.body.x = air * 0.05 * Math.sin(time * 0.47);
  const tuck = smooth((s.alt - 0.35) / 0.5);
  for (let i = 0; i < 4; i++) {
    const [sin, cos] = LEGS[i];
    const leg = LEG_POSES[i];
    // The sole stays where it stands until the springs are out
    p[leg].y = crouch * 0.09 + tuck * 0.34;
    tipToward(p[leg], sin, cos, -0.16 * tuck + 0.05 * Math.sin(time * 1.3 + i) * air * (1 - tuck));
  }
  const thrust = s.alt > 0.02 ? clamp01(s.alt * 5) * (1.1 - 0.35 * air) : 0;
  p.flames.sy = 0.001 + thrust * (2 + 0.25 * Math.sin(time * 31) + 0.16 * Math.sin(time * 53));
  p.flames.y = thrust > 0 ? 0 : 0.12;
  // Whole gears: a speed that slides would whirl the blades around while it changes
  const gear = busy > 0.5 ? 1 : 0;
  const spin = time * (0.8 + (s.alt > 0.05 ? 14 : gear * 7));
  p.fanL.ry = spin;
  p.fanR.ry = -spin - 0.4;
  p.ring.ry = time * (0.14 + gear * 1.5);
}
const LEG_POSES = ['leg0', 'leg1', 'leg2', 'leg3'] as const;

/** Slews from one point of the sky to the next, settles with a small overshoot, then tracks it slowly. */
function animateUplink(p: Poses, s: AnimState): void {
  const period = 7;
  const n = Math.floor(s.time / period);
  const t = (s.time / period - n) * period;
  const from = bearing(n - 1, s.seed);
  const to = bearing(n, s.seed);
  const settle = t < 2.4 ? smooth(t / 2.1) : 1 + 0.03 * Math.sin((t - 2.1) * 7) * Math.exp(-(t - 2.1) * 2.2);
  p.uplink.ry = from + (to - from) * settle + 0.05 * t;
  p.dish.rx = 0.2 * Math.sin(n * 2.4) * settle + 0.2 * Math.sin((n - 1) * 2.4) * (1 - settle);
  const alive = s.build >= 1 && s.death === 0;
  p.pulse.y = blink(s.time, t < 2.4 ? 0.45 : 1.3, 0.55) && alive ? 0 : -0.16;
  show(p.beam, alive);
  // At work an amber light runs round the rim of the dish
  const lit = runningLight(s.time, 0.9, 3);
  for (let i = 0; i < 3; i++) show(p[RIMS[i]], alive && s.busy > 0.3 && i === lit);
  for (const wave of WAVES) show(p[wave], false);
  if (s.sinceScan < SCAN) animateScan(p, s.sinceScan);
}
const RIMS = ['rim0', 'rim1', 'rim2'] as const;
const WAVES = ['wave0', 'wave1'] as const;
/** Seconds the scan gesture takes. */
const SCAN = 2.1;

/** The dish snaps up to the zenith, rings of light leave it, the masts flare; then it sinks back to its watch. */
function animateScan(p: Poses, t: number): void {
  const up = t < 1.45 ? 1 - Math.exp(-t * 14) * Math.cos(t * 17) : 1 - smooth((t - 1.45) / (SCAN - 1.45));
  p.dish.rx += (-BEAM_TILT - p.dish.rx) * up;
  p.dish.y = 0.05 * up;
  // Light columns on the masts, stuttering first, then dying away
  const flare = t < 1.4 ? (blink(t, 0.13, 0.6) || t > 0.5 ? 1 - t / 1.4 : 0) : 0;
  p.pulse.y = flare > 0 ? flare * 0.42 : -0.16;
  p.pulse.sy = 1 + flare * 6;
  for (let i = 0; i < 2; i++) {
    // Each ring runs twice
    const q = t - 0.14 - i * 0.24;
    const run = q >= 0 && q < 1.2 ? (q % 0.6) / 0.6 : -1;
    if (run < 0) continue;
    const wave = p[WAVES[i]];
    const size = 0.25 + run * 1.5;
    wave.sx = wave.sy = wave.sz = size;
    wave.y = Math.cos(BEAM_TILT) * run * 1.5;
    wave.z = Math.sin(BEAM_TILT) * run * 1.5;
  }
}
const bearing = (n: number, seed: number): number => 0.9 * Math.sin(n * 1.7 + seed * 6);

/** Twin guns: track, fire one after the other, drive the mount down and slide back slowly. */
function animateTurret(p: Poses, s: AnimState): void {
  const calm = 1 - s.combat;
  const shot = s.sinceAttack - Math.min(s.contactAt, s.attackPeriod * 0.7);
  const left = shot < 0 ? 0 : kick(shot, 0.75);
  const right = shot < SECOND_GUN ? 0 : kick(shot - SECOND_GUN, 0.75);
  p.turret.ry = s.aim + (Math.sin(s.time * 0.35 + s.seed * 6) * 0.5 + Math.sin(s.time * 0.13) * 0.3) * calm;
  // Each gun kicks its own side back
  p.turret.ry += (right - left) * 0.035;
  p.turret.rx = -(left + right) * 0.03;
  const jolt = shot >= 0 && shot < 0.6 ? Math.exp(-shot * 9) * Math.cos(shot * 46) : 0;
  p.mount.y = -(left + right) * 0.022 + jolt * 0.012;
  p.gunL.z = -left * 0.42;
  p.gunR.z = -right * 0.42;
  // At rest the barrels hang a little and nod; engaged they come up
  const slump = smooth(s.death / 0.6);
  p.turret.rz = -0.08 * slump;
  p.gunL.rx = 0.3 * slump + 0.07 * calm + 0.03 * calm * Math.sin(s.time * 0.6);
  p.gunR.rx = 0.17 * slump + 0.07 * calm + 0.03 * calm * Math.sin(s.time * 0.6 + 0.7);
  p.sight.ry = Math.sin(s.time * 0.8) * 0.9 * calm;
  // At work the collar under the turret glows and the bastions signal crosswise
  const working = s.busy > 0.3 && s.death === 0;
  show(p.heat, working);
  show(p.signA, working && blink(s.time, 1, 0.5) > 0);
  show(p.signB, working && blink(s.time, 1, 0.5) === 0);
}
/** Seconds between the two shots of a salvo, as in fx/weapons.ts. */
const SECOND_GUN = 0.09;

/** Saucer body: keel, split rim plates and sloping deck plates with real gaps between them. */
function hull(r: Rig): void {
  r.add(lathe([[0, 0.24], [1.25, 0.24], [1.72, 0.36], [1.94, 0.52], [1.98, 0.6]], 32, true), S.frame);
  r.add(lathe([[1.98, 0.6], [1.98, 0.9], [1.9, 0.96], [1.2, 0.97]], 32, true), S.gunmetal);
  const lower = arc(chamfered([[1.8, 0.42], [1.94, 0.42], [2.07, 0.55], [2.07, 0.64], [1.95, 0.64]], 0.02), 0.44, 4);
  const upper = arc(chamfered([[1.9, 0.69], [2.11, 0.69], [2.11, 0.84], [2.0, 0.96], [1.9, 0.96]], 0.022), 0.3, 3);
  const deck = arc(chamfered([[1.54, 0.95], [1.98, 0.92], [1.97, 0.99], [1.54, 1.06]], 0.018), 0.36, 3);
  const inlay = arc([[1.6, 1.03], [1.72, 1.02], [1.72, 1.046], [1.6, 1.06]], 0.2, 2, { bevel: 0.006 });
  // The hangar fills the front quarter
  for (let q = 1; q < 4; q++) {
    const side = r.frame([0, 0, 0], q * QUARTER);
    for (const s of [-1, 1]) side.add(lower, T.pale, [0, 0, 0], [0, s * 0.23, 0]);
    for (const s of [-1, 0, 1]) {
      side.add(upper, s === 0 ? S.hull : T.pale, [0, 0, 0], [0, s * 0.325, 0]);
      side.on('lights').add(chip(0.05, 0.05, 0.03), s === 0 ? S.gunmetal : T.window, [Math.sin(s * 0.325) * 2.11, 0.77, Math.cos(s * 0.325) * 2.11], [0, s * 0.325, 0]);
      side.add(deck, S.armor, [0, 0, 0], [0, s * 0.385, 0]);
      side.add(inlay, S.armorDark, [0, 0, 0], [0, s * 0.385, 0]);
      for (const e of [-0.14, 0.14]) side.add(rod(0.02, 0.02, 5), T.pale, [Math.sin(s * 0.385 + e) * 1.88, 1.014, Math.cos(s * 0.385 + e) * 1.88]);
    }
  }
}

/** Sole with three toes, a sprung ankle, two rams, and the bell of the lift engine beside it. */
function landingLeg(body: Rig, i: number): void {
  const f = body.on(LEG_POSES[i]);
  f.add(slab(0.62, 0.1, 0.56, 0.16, 0.025, 0.9), S.gunmetal, [0, 0.05, 2.42]);
  for (const t of [-0.75, 0, 0.75]) {
    const toe = f.frame([0, 0, 2.42], t);
    toe.add(slab(0.24, 0.12, 0.34, 0.05, 0.03, 0.8), S.steel, [0, 0.07, 0.3]);
    toe.add(chip(0.12, 0.02, 0.05), S.hazard, [0, 0.13, 0.32], [0.3, 0, 0]);
  }
  f.add(cylinder(0.15, 0.2, 0.14, 12), T.pale, [0, 0.16, 2.4]);
  f.strut([0, 0.2, 2.4], [0, 0.62, 2.28], 0.095, T.chrome, 9);
  f.strut([0, 0.38, 2.35], [0, 0.66, 2.27], 0.145, S.gunmetal, 10);
  for (const s of [1, -1]) f.piston([0.3 * s, 0.6, 2.16], [0.2 * s, 0.13, 2.5], 0.05);
  nozzle(body, [0, 0.52, 1.88], 0.24, T.furnace, 12);
  body.on('flames').add(FLAME, S.thruster, [0, 0, 1.88]);
}

/** Nacelle housing: dark core, sloped plate outside, louvred cheeks. */
function cowling(f: Rig): void {
  f.add(loft([[0.48, 0.66, 0.6, 0.16, 0, 2.14], [0.6, 0.98, 0.9, 0.24, 0, 2.14], [0.66, 1.0, 0.92, 0.25, 0, 2.14], [0.92, 1.0, 0.92, 0.25, 0, 2.14], [1.02, 0.88, 0.8, 0.22, 0, 2.12]]), S.gunmetal);
  f.add(box(0.84, 0.44, 0.2, { bevel: 0.05, taper: [0.82, 0.8] }), S.armor, [0, 0.78, 2.56], [-0.24, 0, 0]);
  f.add(box(0.4, 0.06, 0.1, { bevel: 0.02 }), S.gunmetal, [0, 0.95, 2.6], [-0.24, 0, 0]);
  f.on('lights').add(chip(0.3, 0.05, 0.03), T.windowBlue, [0, 0.72, 2.68], [-0.24, 0, 0]);
  for (const s of [1, -1]) {
    f.add(chip(0.02, 0.36, 0.03), S.frame, [0.24 * s, 0.76, 2.655], [-0.24, 0, 0]);
    f.add(rod(0.02, 0.02, 6), T.pale, [0.32 * s, 0.63, 2.698], [QUARTER - 0.24, 0, 0]);
    f.add(rod(0.02, 0.02, 6), T.pale, [0.3 * s, 0.9, 2.632], [QUARTER - 0.24, 0, 0]);
  }
  f.add(box(0.22, 0.4, 0.62, { bevel: 0.04, taper: [0.7, 0.8] }), T.pale, [0.5, 0.79, 2.16], [0, 0, 0.12], true);
  f.add(chip(0.02, 0.05, 0.4), S.hazard, [0.605, 0.72, 2.16], [0, 0, 0.12], true);
  for (const z of [2.0, 2.14, 2.28]) f.add(chip(0.03, 0.12, 0.05), S.gunmetal, [0.58, 0.86, z], [0, 0, 0.16], true);
}

/** Corner nacelle on its landing leg. The front pair shows its lift fans, the rear pair its exhausts. */
function pod(r: Rig, a: number, i: number, kind: Kind): void {
  const f = r.frame([0, 0, 0], a);
  const front = i === 0 || i === 3;
  if (kind !== 'fortress') {
    landingLeg(f, i);
    cowling(f);
  }
  // Neck that ties the nacelle into the deck
  f.add(box(0.62, 0.16, 0.5, { bevel: 0.03 }), S.steel, [0, 1.0, 1.66]);
  for (const s of [1, -1]) f.pipe([[0.2 * s, 1.02, 1.36], [0.24 * s, 1.16, 1.5], [0.24 * s, 0.98, 1.86]], 0.035, S.brass, 5);
  if (kind === 'fortress') return;
  if (front) {
    fanWell(f, [0, 1.07, 2.12], 0.3, S.armor);
    f.add(lathe([[0.31, 1.13], [0.33, 1.16], [0.36, 1.16], [0.37, 1.13]], 20, true), T.pale, [0, 0, 2.12]);
    fanBlades(r.on(i === 0 ? 'fanL' : 'fanR'), [i === 0 ? 1.5 : -1.5, 1.07, 1.5], 0.29, 7);
  } else {
    f.add(slab(0.68, 0.06, 0.6, 0.16, 0.02), S.armor, [0, 1.05, 2.14]);
    for (const s of [1, -1]) {
      f.add(lathe([[0.14, 1.04], [0.15, 1.2], [0.13, 1.22], [0.1, 1.22], [0.09, 1.1]], 14, true), T.burnt, [0.17 * s, 0, 2.14]);
      f.on('lights').add(rod(0.1, 0.02, 12), EMBER, [0.17 * s, 1.13, 2.14]);
    }
  }
}

/** Machinery trench and the windowed drum that carries the dome. */
function drum(r: Rig): void {
  r.add(lathe([[1.28, 0.95], [1.28, 1.34], [1.2, 1.38]], 32, true), S.gunmetal);
  r.add(ring(1.4, 0.026, 32, 5), S.brass, [0, 1.09, 0]);
  r.add(ring(1.44, 0.02, 32, 4), S.steel, [0, 1.03, 0]);
  for (let q = 1; q < 4; q++) for (const s of [-1, 1]) clutter(r.frame([0, 0, 0], q * QUARTER + s * 0.3), [0, 0.97, 1.39], 0.7, 0.16, 5, q * 5 + s, 0.13);
  const cornice = arc(chamfered([[1.18, 1.36], [1.355, 1.36], [1.355, 1.42], [1.31, 1.48], [1.18, 1.48]], 0.018), TAU / 8 - 0.03, 4);
  radial(8, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(cornice, i % 2 ? T.pale : T.shell);
    f.add(chip(0.16, 0.025, 0.07), S.armorDark, [0.24, 1.485, 1.27], [0, 0.19, 0], true);
    for (const w of [-0.17, 0, 0.17]) {
      const at = r.frame([0, 0, 0], a + w * 0.78);
      at.on('lights').add(chip(0.11, 0.1, 0.03), i === 2 && w > 0 ? S.glass : T.window, [0, 1.23, 1.285]);
      at.add(chip(0.13, 0.02, 0.05), S.steel, [0, 1.295, 1.29]);
    }
  });
  radial(8, Math.PI / 8, (a) => r.frame([0, 0, 0], a).add(box(0.13, 0.42, 0.18, { bevel: 0.025, taper: [0.9, 0.55], shear: [0, -0.03] }), T.pale, [0, 1.15, 1.33]));
}

/** Dome of thick shell plates with lit joints, held by arched ribs. Upgrades replace the crown. */
function dome(r: Rig, kind: Kind): void {
  r.add(lathe([[1.24, 1.46], [1.14, 1.6], [1.0, 1.76], [0.84, 1.88], [0.6, 1.98], [0.4, 2.02], [0, 2.02]], 32), S.frame);
  const lower = arc([[1.1, 1.47], [1.25, 1.47], [1.27, 1.5], [1.235, 1.6], [1.17, 1.71], [1.08, 1.81], [0.96, 1.9], [0.93, 1.89], [0.92, 1.84], [1.05, 1.7]], TAU / 8 - 0.05, 5, { smooth: true, chamfer: 0.05 });
  const panel = arc([[1.18, 1.52], [1.282, 1.52], [1.27, 1.55], [1.252, 1.61], [1.187, 1.72], [1.097, 1.82], [1.03, 1.865], [1.0, 1.84], [1.1, 1.7]], 0.5, 3, { bevel: 0.014, smooth: true });
  radial(8, 0, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    f.add(lower, kind === 'fortress' ? S.steel : T.shell);
    f.add(panel, kind !== 'fortress' ? S.armor : i % 2 ? T.pale : S.armorDark);
    f.add(chip(0.3, 0.02, 0.1), S.gunmetal, [0, 1.665, 1.222], [1.0, 0, 0]);
    f.on('lights').add(chip(0.24, 0.024, 0.045), T.windowBlue, [0, 1.67, 1.224], [1.0, 0, 0]);
    f.add(chip(0.14, 0.018, 0.05), S.armorDark, [0.08, 1.815, 1.107], [0.8, 0, 0]);
  });
  const rib = arc(chamfered([[1.2, 1.46], [1.34, 1.46], [1.32, 1.58], [1.22, 1.76], [1.09, 1.88], [0.92, 1.97], [0.88, 1.9]], 0.02), 0.095, 1, { bevel: 0.016 });
  radial(8, Math.PI / 8, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(rib, T.pale);
    f.add(box(0.2, 0.12, 0.14, { bevel: 0.03 }), S.gunmetal, [0, 1.5, 1.3]);
    f.add(rod(0.05, 0.06, 8, 0.04), LAMP_OFF, [0, 1.575, 1.32]);
  });
  // Two lit lamps opposite each other hop from foot to foot
  for (const a of [Math.PI / 8, Math.PI / 8 + Math.PI]) r.on('chase').frame([0, 0, 0], a).add(rod(0.062, 0.07, 8, 0.045), S.lightRed, [0, 1.585, 1.32]);
  r.add(lathe([[0.94, 1.87], [0.94, 1.93], [0.89, 1.96], [0.83, 1.95]], 32, true), S.steel);
  radial(8, 0, (a) => r.frame([0, 0, 0], a).on('lights').add(chip(0.12, 0.02, 0.05), T.window, [0, 1.955, 0.89], [0.3, 0, 0]));
  if (kind !== 'plain') return;

  // Glowing seat, seen when the crown lifts
  r.on('core').add(lathe([[0.86, 1.93], [0.8, 1.95], [0.5, 2.02], [0.4, 2.03]], 28, true), CORE);
  const top = r.on('crown');
  const crown = arc([[0.4, 1.99], [0.8, 1.92], [0.82, 1.945], [0.7, 2.01], [0.56, 2.06], [0.42, 2.09], [0.4, 2.07]], TAU / 8 - 0.05, 5, { smooth: true });
  const inset = arc([[0.5, 2.0], [0.74, 1.95], [0.745, 1.997], [0.7, 2.022], [0.56, 2.072], [0.5, 2.082]], 0.44, 3, { bevel: 0.014, smooth: true });
  radial(8, Math.PI / 8, (a, i) => {
    const f = top.frame([0, 0, 0], a);
    f.add(crown, i % 2 ? T.pale : T.shell);
    if (i % 2) f.add(inset, S.armor);
    else for (const z of [0.57, 0.63, 0.69]) f.add(chip(z * 0.34, 0.014, 0.026), S.gunmetal, [0, 2.045 + (0.63 - z) * 0.34, z], [0.33, 0, 0]);
    for (const s of [1, -1]) f.add(rod(0.014, 0.018, 5), S.gunmetal, [0.2 * s, 2.0, 0.68], [0.36, 0, 0]);
  });
  top.add(lathe([[0.42, 2.04], [0.42, 2.12], [0.38, 2.15], [0.28, 2.15], [0.26, 2.11], [0, 2.11]], 24, true), S.gunmetal);
  // Turns with the aerial, unseen, and goes out with it
  r.on('beacon').add(rod(0.2, 0.03, 18), T.windowBlue, [0, 2.12, 0]);
  radial(6, 0, (a) => top.frame([0, 0, 0], a).add(chip(0.035, 0.03, 0.2), S.steel, [0, 2.145, 0.17]));
  const collar = r.on('ring');
  collar.add(lathe([[0.45, 2.08], [0.53, 2.09], [0.53, 2.15], [0.45, 2.17]], 28, true), S.steel);
  radial(3, 0, (a) => {
    const f = collar.frame([0, 0, 0], a);
    f.add(box(0.2, 0.13, 0.14, { bevel: 0.025, taper: [0.85, 0.8] }), S.hazard, [0, 2.15, 0.54]);
    f.add(chip(0.12, 0.04, 0.03), T.windowBlue, [0, 2.15, 0.615]);
    f.frame([0, 0, 0], TAU / 6).add(chip(0.12, 0.05, 0.06), S.gunmetal, [0, 2.14, 0.53]);
  });
  top.add(cylinder(0.06, 0.09, 0.1, 10), S.steel, [0, 2.17, 0]);
  const beacon = r.on('beacon');
  beacon.add(rod(0.018, 0.34, 6, 0.01), S.steel, [0, 2.36, 0]);
  beacon.add(chip(0.2, 0.014, 0.014), S.steel, [0, 2.4, 0]).add(chip(0.014, 0.014, 0.14), S.steel, [0, 2.45, 0]);
  beacon.add(rod(0.03, 0.05, 8, 0.018), S.lightRed, [0, 2.55, 0]);
}

/** Hangar mouth with a lit ramp between two guide towers, and the glazed bridge above it. */
function hangar(r: Rig): void {
  r.add(loft([[0.02, 1.5, 0.66, 0.1, 0, 1.6], [0.7, 1.5, 0.66, 0.1, 0, 1.6], [0.92, 1.44, 0.62, 0.1, 0, 1.62]]), S.gunmetal);
  // Interior, door leaves, ramp
  r.add(chip(1.0, 0.56, 0.02), T.furnace, [0, 0.4, 2.0 - 0.045]);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) r.add(chip(0.035, 0.56, 0.03), S.frame, [x, 0.4, 1.965]);
  r.add(box(1.16, 0.12, 0.3, { bevel: 0.03 }), S.steel, [0, 0.73, 1.98]);
  // Brightest at the threshold, fading and spreading down the ramp
  SPILL.forEach((surface, i) => r.on('glow').add(chip(0.7 + i * 0.09, 0.01, 0.062), surface, [0, 0.14 - i * 0.024, 2.055 + i * 0.066], [0.36, 0, 0]));
  for (const s of [1, -1]) r.on('strobes').add(rod(0.075, 0.1, 10, 0.055), STROBE, [0.62 * s, 1.36, 1.5]);
  // Burst of light for a finished unit: a bright carpet and two beams along the towers
  const flash = r.on('flash');
  FLASH.forEach((surface, i) => flash.add(chip(0.6 + i * 0.13, 0.012, 0.09), surface, [0, 0.146 - i * 0.034, 2.06 + i * 0.094], [0.36, 0, 0]));
  for (const s of [1, -1]) flash.add(chip(0.03, 0.5, 0.02), FLASH[0], [0.44 * s, 0.42, 2.05]);
  r.on('weld').add(gem(0.055), T.weld, [0.1, 0.34, 1.98]).add(chip(0.24, 0.02, 0.012), T.weld, [0.1, 0.34, 1.98]).add(chip(0.02, 0.24, 0.012), T.weld, [0.1, 0.34, 1.98]);
  for (const [part, s] of [['doorL', 1], ['doorR', -1]] as const) {
    const leaf = r.on(part);
    leaf.add(box(0.5, 0.56, 0.05, { bevel: 0.016 }), T.pale, [0.25 * s, 0.4, 2.0]);
    for (const y of [0.24, 0.4, 0.56]) leaf.add(box(0.32, 0.11, 0.03, { bevel: 0.01 }), y === 0.4 ? S.armor : T.mid, [0.27 * s, y, 2.03]);
    leaf.add(chip(0.05, 0.54, 0.02), S.hazard, [0.04 * s, 0.4, 2.03]);
  }
  r.add(loft([[0, 1.24, 0.42, 0.04, 0, 2.09], [0.03, 1.24, 0.42, 0.04, 0, 2.09], [0.13, 1.14, 0.12, 0.03, 0, 1.96]]), S.steel);
  for (let i = 0; i < 4; i++) r.add(chip(1.0, 0.012, 0.022), S.gunmetal, [0, 0.055 + i * 0.024, 2.23 - i * 0.065], [0.36, 0, 0]);
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) r.add(chip(0.07, 0.016, 0.055), LANE_OFF, [0.5 * s, 0.055 + i * 0.03, 2.22 - i * 0.085], [0.36, 0, 0]);
    r.on('runway').add(chip(0.08, 0.02, 0.065), S.lightBlue, [0.5 * s, 0.06, 2.22], [0.36, 0, 0]);
    // Guide towers
    const t = r.frame([0.76 * s, 0, 2.02]);
    t.add(loft([[0, 0.34, 0.54, 0.07], [0.1, 0.34, 0.54, 0.07], [0.14, 0.3, 0.48, 0.06], [0.62, 0.28, 0.44, 0.06, 0, -0.02], [0.8, 0.24, 0.3, 0.05, 0, -0.06]]), T.pale);
    t.add(box(0.2, 0.4, 0.06, { bevel: 0.02 }), S.armor, [0, 0.4, 0.225], [-0.05, 0, 0]);
    t.on('lights').add(chip(0.1, 0.03, 0.02), T.window, [0, 0.66, 0.2], [-0.4, 0, 0]);
    t.add(chip(0.24, 0.025, 0.24), S.hazard, [0, 0.805, -0.06]);
    floodlight(t, [0, 0.8, 0.02], 0, 0.1, 0.7);
    const c = r.on(s > 0 ? 'clampL' : 'clampR');
    c.add(box(0.07, 0.3, 0.13, { bevel: 0.02, taper: [1, 0.7] }), S.hazard, [0.55 * s, 0.4, 2.13]);
    for (const y of [0.32, 0.48]) c.add(rod(0.025, 0.2, 7), T.chrome, [0.64 * s, y, 2.13], [0, 0, QUARTER]);
  }
  hazard(r, [0, 0.77, 2.135], 1.0, 0.07, [QUARTER - 0.12, 0, 0]);

  // Bridge: raked glazing under an armoured brow
  r.add(loft([[0.9, 1.56, 0.68, 0.16, 0, 1.72], [1.0, 1.56, 0.68, 0.16, 0, 1.72], [1.03, 1.5, 0.62, 0.14, 0, 1.72]]), T.pale);
  r.add(loft([[1.02, 1.44, 0.58, 0.15, 0, 1.71], [1.2, 1.3, 0.36, 0.1, 0, 1.62]]), S.glass);
  r.on('lights').add(loft([[1.075, 1.41, 0.55, 0.145, 0, 1.7], [1.13, 1.37, 0.47, 0.13, 0, 1.672]]), T.window);
  for (const x of [-0.44, -0.22, 0, 0.22, 0.44]) r.add(chip(0.035, 0.24, 0.03), S.gunmetal, [x, 1.11, 1.905], [-0.72, 0, 0]);
  r.add(box(0.05, 0.25, 0.06, { bevel: 0.01 }), S.gunmetal, [0.61, 1.11, 1.83], [-0.6, 0.7, 0], true);
  r.add(loft([[1.18, 1.38, 0.42, 0.12, 0, 1.6], [1.21, 1.46, 0.5, 0.14, 0, 1.6], [1.27, 1.46, 0.5, 0.14, 0, 1.6], [1.34, 1.24, 0.32, 0.1, 0, 1.55]]), S.armor);
  for (const s of [1, -1]) {
    r.add(chip(0.24, 0.016, 0.16), S.armorDark, [0.44 * s, 1.342, 1.55]);
    r.add(chip(0.05, 0.05, 0.05), S.gunmetal, [0.66 * s, 1.28, 1.74]);
    antenna(r, [0.58 * s, 1.32, 1.46], 0.24);
  }
  paintNumber(r, NUMBER, 0.22);
}

/** Control tower, rear right. */
function controlTower(r: Rig): void {
  const t = r.frame([1.16, 0, -1.14]);
  t.add(loft([[0.9, 0.92, 0.92, 0.24], [1.08, 0.92, 0.92, 0.24], [1.14, 0.8, 0.8, 0.2]]), S.gunmetal);
  t.add(loft([[1.1, 0.76, 0.76, 0.18], [1.9, 0.6, 0.6, 0.15]]), T.pale);
  t.add(loft([[1.48, 0.74, 0.74, 0.18], [1.5, 0.77, 0.77, 0.19], [1.58, 0.75, 0.75, 0.185], [1.6, 0.71, 0.71, 0.18]]), S.armorDark);
  for (let q = 0; q < 4; q++) {
    const f = t.frame([0, 0, 0], q * QUARTER);
    f.add(box(0.2, 0.5, 0.06, { bevel: 0.018 }), q % 2 ? S.gunmetal : S.armor, [0, 1.3, 0.37], [-0.1, 0, 0]);
    for (const x of [-0.15, 0, 0.15]) f.on('lights').add(chip(0.08, 0.06, 0.02), x === 0 && q === 0 ? S.glass : T.window, [x, 1.72, 0.335], [-0.1, 0, 0]);
    // Brackets under the cab
    f.add(box(0.07, 0.2, 0.16, { bevel: 0.015, taper: [1, 1.8] }), S.steel, [0.2, 1.88, 0.36], [0.3, 0, 0], true);
  }
  t.add(loft([[1.86, 0.6, 0.6, 0.15], [2.02, 1.0, 0.96, 0.26], [2.08, 1.02, 0.98, 0.265], [2.12, 0.96, 0.92, 0.25]]), S.gunmetal);
  t.add(loft([[2.1, 0.84, 0.8, 0.21], [2.32, 0.94, 0.9, 0.24]]), S.glass);
  t.on('lights').add(loft([[2.15, 0.868, 0.828, 0.217], [2.2, 0.892, 0.852, 0.223]]), T.window);
  radial(8, Math.PI / 8, (a) => t.frame([0, 0, 0], a).add(chip(0.04, 0.24, 0.035), T.pale, [0, 2.21, 0.462], [0.12, 0, 0]));
  t.add(loft([[2.3, 0.98, 0.94, 0.25], [2.33, 1.08, 1.04, 0.28], [2.38, 1.08, 1.04, 0.28], [2.45, 0.82, 0.78, 0.21]]), S.armor);
  t.add(slab(0.6, 0.05, 0.56, 0.16, 0.015), T.pale, [0, 2.46, 0]);
  t.add(slab(0.34, 0.05, 0.34, 0.1, 0.015), S.gunmetal, [0, 2.5, 0]);
  bolts(t, [0, 2.49, 0], 0.46, 0.42, 0.02);
  railing(t, [0, 2.1, 0.48], 0.5, 4, 0, 0.09);
  ladder(t, [0.39, 1.12, 0.12], 0.76, QUARTER);
  t.pipe([[-0.36, 1.05, 0.26], [-0.4, 1.4, 0.28], [-0.36, 1.86, 0.24]], 0.032, S.brass, 6);
  antenna(t, [0.34, 2.42, -0.32], 0.46);
  antenna(t, [-0.36, 2.42, -0.3], 0.34);
  const top = t.on('array');
  top.add(cylinder(0.05, 0.07, 0.12, 8), S.steel, [0, 2.55, 0]);
  top.add(box(0.56, 0.12, 0.05, { bevel: 0.015 }), T.pale, [0, 2.63, 0.02], [-0.15, 0, 0]);
  top.add(chip(0.48, 0.03, 0.02), S.lightBlue, [0, 2.63, 0.05], [-0.15, 0, 0]);
  top.add(box(0.14, 0.09, 0.12, { bevel: 0.02 }), S.gunmetal, [0, 2.62, -0.06]);
}

/** Radar on a stepped base, rear left. */
function radarMast(r: Rig): void {
  const m = r.frame([-1.2, 0, -1.16]);
  m.add(loft([[0.9, 0.9, 0.9, 0.24], [1.1, 0.88, 0.88, 0.24], [1.16, 0.74, 0.74, 0.2], [1.42, 0.62, 0.62, 0.17]]), T.pale);
  for (let q = 0; q < 4; q++) {
    const f = m.frame([0, 0, 0], q * QUARTER);
    f.add(box(0.3, 0.18, 0.05, { bevel: 0.015 }), S.armor, [0, 1.29, 0.345], [-0.23, 0, 0]);
    f.add(chip(0.08, 0.03, 0.02), T.windowBlue, [0, 1.12, 0.41], [-0.6, 0, 0]);
  }
  m.add(slab(0.76, 0.08, 0.76, 0.22, 0.02), S.gunmetal, [0, 1.45, 0]);
  m.add(lathe([[0.28, 1.48], [0.3, 1.52], [0.26, 1.55]], 20, true), S.hazard);
  const head = r.on('radar').frame([-1.2, 0, -1.16]);
  head.add(cylinder(0.17, 0.24, 0.12, 16), S.gunmetal, [0, 1.56, 0]);
  head.add(box(0.07, 0.36, 0.16, { bevel: 0.02, taper: [1, 0.6] }), T.pale, [0.17, 1.76, -0.03], [0, 0, 0], true);
  head.add(cylinder(0.05, 0.05, 0.42, 10), S.steel, [0, 1.88, -0.04], [0, 0, QUARTER]);
  head.add(box(0.2, 0.18, 0.18, { bevel: 0.03 }), S.armor, [0, 1.86, -0.15]);
  dish(head, [0, 1.95, 0.04], 0.44, 0.62);
  head.strut([0.24, 1.86, 0.22], [0, 2.09, 0.33], 0.01, S.steel, 4).strut([-0.24, 1.86, 0.22], [0, 2.09, 0.33], 0.01, S.steel, 4);
}

/** Left deck with the jib crane and crates, right deck with cooling units; a cargo door below each. */
function sideDecks(r: Rig): void {
  for (const s of [1, -1]) {
    const side = r.frame([0, 0, 0], QUARTER * s);
    side.add(loft([[0.02, 1.2, 0.5, 0.1, 0, 1.86], [0.56, 1.16, 0.46, 0.1, 0, 1.86], [0.7, 1.0, 0.3, 0.08, 0, 1.84]]), S.hull);
    side.add(chip(0.72, 0.42, 0.02), T.black, [0, 0.27, 2.11]);
    for (let i = 0; i < 4; i++) side.add(box(0.68, 0.09, 0.035, { bevel: 0.012 }), T.mid, [0, 0.1 + i * 0.105, 2.115]);
    side.add(box(0.1, 0.5, 0.14, { bevel: 0.025, taper: [0.9, 0.7] }), S.armorDark, [0.42, 0.28, 2.12], [0, 0, 0], true);
    side.add(box(0.94, 0.1, 0.16, { bevel: 0.025 }), S.armor, [0, 0.55, 2.11]);
    side.on('lights').add(chip(0.24, 0.03, 0.02), T.window, [0, 0.55, 2.2]);
    railing(side, [0, 0.98, 2.02], 1.1, 6, 0, 0.12);
    ladder(side, [0.52, 0.6, 2.09], 0.36);
  }
  roofUnit(r, [1.72, 1.02, -0.36], 0.3, 0.36, 0.16, T.pale, 0.2);
  roofUnit(r, [1.76, 1.02, 0.12], 0.3, 0.36, 0.13, S.steel, -0.08);
  r.add(cylinder(0.08, 0.08, 0.3, 10), S.brass, [1.7, 1.12, 0.5], [QUARTER, 0, 0.2]);
  // Crates waiting on the crane deck
  r.add(box(0.26, 0.18, 0.3, { bevel: 0.02 }), S.hazard, [-1.76, 1.11, -0.14], [0, 0.1, 0]);
  r.add(chip(0.27, 0.03, 0.31), S.gunmetal, [-1.76, 1.11, -0.14], [0, 0.1, 0]);
  r.add(box(0.2, 0.15, 0.24, { bevel: 0.02 }), T.pale, [-1.74, 1.1, -0.46], [0, -0.2, 0]);
  r.add(cylinder(0.13, 0.17, 0.1, 14), S.gunmetal, [-1.72, 1.07, 0.34]);
  const jib = r.on('crane').frame([-1.72, 0, 0.34]);
  jib.add(cylinder(0.09, 0.12, 0.1, 12), S.steel, [0, 1.16, 0]);
  jib.add(box(0.13, 0.36, 0.13, { bevel: 0.025, taper: [0.8, 0.8] }), S.hazard, [0, 1.36, 0]);
  jib.add(box(0.18, 0.14, 0.16, { bevel: 0.025 }), S.gunmetal, [0, 1.42, 0.13]);
  for (const s of [1, -1]) {
    jib.strut([0.045 * s, 1.52, 0.06], [0.03 * s, 1.62, -0.72], 0.016, S.hazard, 5);
    for (let i = 0; i < 4; i++) jib.strut([0.045 * s, 1.52 + i * 0.022, -i * 0.18], [-0.04 * s, 1.55 + i * 0.022, -0.12 - i * 0.18], 0.009, S.steel, 4);
  }
  jib.strut([0, 1.66, 0.02], [0, 1.68, -0.7], 0.014, S.hazard, 5).strut([0, 1.5, 0.04], [0, 1.68, 0.02], 0.02, S.hazard, 5);
  jib.add(cylinder(0.035, 0.035, 0.07, 8), S.gunmetal, [0, 1.62, -0.7], [0, 0, QUARTER]);
  const hook = r.on('hook').frame([-1.72, 0, 0.34]);
  r.on('cable').frame([-1.72, 0, 0.34]).add(rod(0.008, 0.26, 4), S.frame, [0, 1.52, -0.7]);
  hook.add(box(0.08, 0.07, 0.06, { bevel: 0.015 }), S.hazard, [0, 1.35, -0.7]);
  const pistons = r.on('pistons');
  radial(4, Math.PI / 4, (a) => pistons.frame([0, 0, 0], a).add(cylinder(0.06, 0.06, 0.18, 10), T.chrome, [0, 1.1, 1.5]));
}

/** Reactor exhausts and coolant lines behind the dome, and the plant on the back wall. */
function rearDeck(r: Rig): void {
  const back = r.frame([0, 0, 0], Math.PI);
  back.add(loft([[0.04, 1.66, 0.5, 0.12, 0, 1.92], [0.66, 1.5, 0.4, 0.1, 0, 1.9]]), S.gunmetal);
  back.add(slab(1.16, 0.08, 0.42, 0.1, 0.02), S.steel, [0, 1.07, 1.72]);
  for (const x of [-0.36, 0, 0.36]) {
    back.add(lathe([[0.17, 1.08], [0.15, 1.16], [0.15, 1.3], [0.18, 1.33], [0.18, 1.37], [0.12, 1.37], [0.11, 1.2]], 16, true), T.burnt, [x, 0, 1.72]);
    back.on('lights').add(rod(0.12, 0.02, 14), EMBER, [x, 1.25, 1.72]);
    back.add(chip(0.24, 0.02, 0.025), S.gunmetal, [x, 1.365, 1.72]).add(chip(0.025, 0.02, 0.24), S.gunmetal, [x, 1.365, 1.72]);
    back.pipe([[x, 0.5, 2.12], [x, 0.9, 2.12], [x, 1.02, 1.98], [x, 1.1, 1.84]], 0.045, x === 0 ? S.brass : S.steel, 7);
  }
  back.add(cylinder(0.2, 0.24, 0.2, 14), S.steel, [0.36, 0.34, 2.12], [QUARTER, 0, 0], true);
  back.on('lights').add(rod(0.14, 0.02, 14), T.furnace, [0.36, 0.34, 2.225], [QUARTER, 0, 0], true);
  vent(back, [0, 0.36, 2.14], 0.3, 0.3, 4, [QUARTER, 0, 0]);
  boltRow(back, [-0.52, 1.115, 1.56], [0.52, 1.115, 1.56], 7);
}
