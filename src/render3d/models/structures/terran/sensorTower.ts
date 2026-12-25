import {
  block, clamp01, cylinder, lathe, ModelBuilder, Pattern, S, smooth, TAU, tint,
  type AnimState, type Model, type Poses, type Vec3,
} from '../../../kit';
import { arc, blink, chamfered, chip, hazard, lamp, loft, radial, Rig, rod, T, vent } from './parts';

const SHELL = tint(S.armor, S.armor.color, { pattern: Pattern.Inset });
const PULSE = tint(S.lightBlue, 0x4fc6ff, { glow: 3.2 });
/** Where the mast is hinged to its foot, and where the sail turns on it. */
const HINGE = 0.5;
const HEAD = 1.5;
/** The sail: a slice of a bowl around the mast, `[radius, height]` of its lower and upper lip. */
const LOW = [0.4, 1.4] as const;
const HIGH = [0.7, 2.0] as const;
const SPAN = 2.15;
/** The glowing ring climbs from one collar to the other. */
const RING_FROM = 0.72;
const RING_TO = 1.36;

/** Listening post: one curved sail sweeps round a slim mast on three armoured legs, and a ring of light climbs the mast. */
export function sensorTower(): Model {
  const b = new ModelBuilder();
  b.part('base').part('mast', [0, HINGE, 0]).part('sail', [0, HEAD, 0], 'mast').part('ring', [0, RING_FROM, 0], 'mast').part('lamps', [0, 0.1, 0]).part('beacon', [0, 2.0, 0], 'sail');
  const base = new Rig(b, 'base');
  foot(base);
  mast(base.on('mast'));
  sail(base.on('sail'));
  base.on('ring').add(lathe(chamfered([[0.075, RING_FROM - 0.03], [0.115, RING_FROM - 0.03], [0.115, RING_FROM + 0.03], [0.075, RING_FROM + 0.03]], 0.01), 20, true), PULSE);
  return b.build({ height: 2.05, radius: 0.55 }, animate);
}

/** Seconds for one turn of the sail, and for the ring to climb once. */
const TURN = 7;
const CLIMB = 1.75;

function animate(p: Poses, s: AnimState): void {
  const time = s.time + s.seed * 13;
  const live = s.build < 1 || s.death > 0 ? 0 : 1;
  const hurt = clamp01((0.45 - s.health) * 2.5);

  // The sail turns without a stop, so that it can be told from a turret across the screen; damaged bearings catch and let go
  const turn = time / TURN;
  p.sail.ry = turn % 1 * TAU + hurt * 0.09 * Math.sin(time * 9) * Math.max(0, Math.sin(time * 1.7));
  p.sail.rx = hurt * 0.07 * Math.sin(time * 2.3);

  // The ring starts slowly, speeds up and vanishes into the head
  const climb = (time % CLIMB) / CLIMB;
  p.ring.y = live * (RING_TO - RING_FROM) * climb * climb * (hurt > 0.5 ? 0.6 : 1);
  p.lamps.y = live > 0 && blink(time, 1.75, 0.5) ? 0 : -0.06;
  p.beacon.y = live > 0 && blink(time, 1.75, 0.18) ? 0 : -0.07;

  if (s.death > 0) {
    // One leg gives way at once, the mast goes over its hinge and the sail buckles as it strikes the ground
    const fall = clamp01(s.death * 1.9);
    const over = fall * fall * 0.75 + smooth(fall * 3) * 0.25;
    const rock = s.death > 0.53 ? Math.sin((s.death - 0.53) * 26) * Math.exp(-(s.death - 0.53) * 9) * 0.05 : 0;
    p.mast.rz = -1.42 * over + rock;
    p.mast.rx = 0.22 * over;
    p.mast.y = -0.1 * over;
    p.sail.ry = turn % 1 * TAU * (1 - over) + 1.2 * over;
    p.sail.rx = 0.5 * smooth((s.death - 0.45) * 5);
    p.sail.y = -0.12 * smooth((s.death - 0.45) * 5);
  }
}

function foot(r: Rig): void {
  r.add(loft([[0, 0.9, 0.9, 0.26], [0.05, 0.9, 0.9, 0.26], [0.09, 0.82, 0.82, 0.23]]), S.gunmetal);
  r.add(loft([[0.08, 0.5, 0.5, 0.15], [0.14, 0.5, 0.5, 0.15], [0.17, 0.42, 0.42, 0.13]]), T.mid);
  // Three legs, one of them straight ahead
  radial(3, 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.2, 0.08, 0.17, { bevel: 0.018, taper: [0.86, 0.8] }), S.steel, [0, 0.085, 0.33]);
    f.add(block(0.19, 0.44, 0.15, { bevel: 0.03, taper: [0.52, 0.75], shear: [0, -0.2] }), SHELL, [0, 0.33, 0.315]);
    f.add(block(0.05, 0.4, 0.15, { bevel: 0.012, taper: [1, 0.8], shear: [0, -0.19] }), S.gunmetal, [0.085, 0.3, 0.29], [0, 0, 0.1], true);
    f.add(block(0.15, 0.05, 0.05, { bevel: 0.012 }), T.shell, [0, 0.17, 0.39]);
    f.add(chip(0.1, 0.022, 0.02), T.pale, [0, 0.33, 0.345], [-0.42, 0, 0]);
    r.on('lamps').frame([0, 0, 0], a + Math.PI / 3).add(rod(0.022, 0.045, 8, 0.015), S.lightRed, [0, 0.115, 0.36]);
    const between = r.frame([0, 0, 0], a + Math.PI / 3);
    hazard(between, [0, 0.092, 0.31], 0.2, 0.05);
  });
  // Generator behind, with a cable into the hub
  r.add(block(0.2, 0.17, 0.13, { bevel: 0.02 }), S.armorDark, [0, 0.21, -0.27]);
  vent(r, [0, 0.3, -0.27], 0.14, 0.08, 3);
  r.pipe([[0.07, 0.25, -0.24], [0.13, 0.36, -0.18], [0.06, 0.47, -0.08]], 0.015, S.brass, 6);
  // Hub in which the legs meet
  r.add(lathe([[0.13, 0.16], [0.13, 0.4], [0.17, 0.44], [0.17, 0.52], [0.13, 0.56]], 18, true), S.steel);
}

function mast(r: Rig): void {
  r.add(lathe([[0.12, 0.5], [0.15, 0.55], [0.15, 0.64], [0.11, 0.7], [0.078, 0.71]], 18, true), T.pale);
  r.add(cylinder(0.056, 0.07, 0.74, 14), T.mid, [0, 1.02, 0]);
  for (const y of [0.88, 1.06, 1.24]) r.add(cylinder(0.072, 0.072, 0.03, 14, 0.006), T.pale, [0, y, 0]);
  // Three rails carry the ring; collars at both ends hide it
  radial(3, Math.PI / 3, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.strut([0, 0.62, 0.142], [0, 1.4, 0.124], 0.013, T.pale, 6);
    f.add(block(0.05, 0.08, 0.06, { bevel: 0.012 }), S.steel, [0, 0.66, 0.135]);
  });
  r.add(lathe([[0.1, 1.33], [0.16, 1.35], [0.175, 1.4], [0.175, 1.44], [0.14, 1.47], [0, 1.47]], 20, true), S.gunmetal);
}

function sail(r: Rig): void {
  // Drum on the bearing under a roof in the owner's colour
  r.add(cylinder(0.14, 0.15, 0.12, 20), S.steel, [0, 1.53, 0]);
  r.add(lathe([[0.185, 1.57], [0.185, 1.61], [0.1, 1.68], [0, 1.69]], 20, true), SHELL);
  // The bowl: reflector inside, ribs behind, lips above and below
  const t = 0.035;
  r.add(arc([[LOW[0], LOW[1]], [HIGH[0], HIGH[1]], [HIGH[0] + t, HIGH[1] - t * 0.4], [LOW[0] + t, LOW[1] - t * 0.4]], SPAN, 14, { bevel: 0.03 }), SHELL);
  r.add(arc(chamfered([[HIGH[0] - 0.03, HIGH[1] - 0.02], [HIGH[0] - 0.02, HIGH[1] + 0.035], [HIGH[0] + 0.05, HIGH[1] + 0.02], [HIGH[0] + 0.045, HIGH[1] - 0.04]], 0.012), SPAN + 0.06, 14), T.shell);
  r.add(arc(chamfered([[LOW[0] - 0.02, LOW[1] - 0.03], [LOW[0] - 0.02, LOW[1] + 0.03], [LOW[0] + 0.05, LOW[1] + 0.02], [LOW[0] + 0.05, LOW[1] - 0.04]], 0.012), SPAN + 0.02, 12), S.gunmetal);
  const lean = Math.atan2(HIGH[0] - LOW[0], HIGH[1] - LOW[1]);
  const length = Math.hypot(HIGH[0] - LOW[0], HIGH[1] - LOW[1]);
  const mid: Vec3 = [0, (LOW[1] + HIGH[1]) / 2, (LOW[0] + HIGH[0]) / 2];
  for (let i = -2; i <= 2; i++) {
    const f = r.frame([0, 0, 0], (i / 2) * (SPAN / 2 - 0.05));
    f.add(chip(0.022, length * 0.94, 0.03), T.pale, [mid[0], mid[1], mid[2] - 0.012], [lean, 0, 0]);
    f.add(block(0.04, length * 0.9, 0.05, { bevel: 0.01 }), S.gunmetal, [mid[0], mid[1] - 0.02, mid[2] + 0.05], [lean, 0, 0]);
  }
  // Two slats across make it a grid of cells instead of a scoop
  for (const at of [0.3, 0.64]) {
    const x = LOW[0] + (HIGH[0] - LOW[0]) * at - 0.016;
    const y = LOW[1] + (HIGH[1] - LOW[1]) * at;
    r.add(arc([[x, y - 0.014], [x + 0.016, y + 0.02], [x + 0.034, y + 0.012], [x + 0.018, y - 0.022]], SPAN - 0.06, 12, { bevel: 0.004 }), T.pale);
  }
  for (const side of [-1, 1]) {
    const f = r.frame([0, 0, 0], side * 0.5);
    f.strut([0, 1.52, 0.1], [0, 1.49, 0.46], 0.03, S.steel, 8);
  }
  // Feed: a stalk from the drum with an eye that looks into the bowl
  r.strut([0, 1.62, 0], [0, 1.88, 0.03], 0.03, S.gunmetal, 8, 0.024);
  r.add(block(0.11, 0.1, 0.13, { bevel: 0.022 }), T.pale, [0, 1.9, 0.05], [0.25, 0, 0]);
  r.add(cylinder(0.036, 0.052, 0.05, 10), S.gunmetal, [0, 1.885, 0.13], [Math.PI / 2 + 0.25, 0, 0]);
  r.add(rod(0.034, 0.024, 10), PULSE, [0, 1.878, 0.16], [Math.PI / 2 + 0.25, 0, 0]);
  lamp(r.on('beacon'), [0, 1.95, 0.04], S.lightRed, 0.022);
  // Counterweight opposite
  r.strut([0, 1.52, -0.1], [0, 1.5, -0.3], 0.035, S.steel, 8);
  r.add(block(0.26, 0.15, 0.13, { bevel: 0.03, taper: [0.85, 0.8] }), S.armorDark, [0, 1.5, -0.35]);
  r.add(chip(0.2, 0.02, 0.1), T.pale, [0, 1.578, -0.35]);
}
