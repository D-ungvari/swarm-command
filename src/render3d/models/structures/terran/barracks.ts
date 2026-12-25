import type { BufferGeometry } from 'three';
import { block, cylinder, horn, lathe, ModelBuilder, Pattern, S, smooth, tint, TAU, lerp, type AnimState, type Model, type Poses, type Surface, type Vec3 } from '../../../kit';
import { declareNumber, paintNumber, showNumber } from './houseNumber';
import { blink, fanBlades, fanWell, Rig, T } from './parts';
import { beam, chip, courses, Face, hose, inset, prism, rod, skin, strut, type P2 } from './plating';

/** Middle of the painted number on the right wing. */
const NUMBER: Vec3 = [0.98, 1.232, 0.62];
const OCHRE = tint(S.hazard, 0xb97e1e);
const SLATE = tint(S.gunmetal, 0x4a515a, { metal: 0.6 });
const DECK = tint(S.hull, 0xa4a9ab);
const GREY = tint(S.hull, 0x71787e);
const PLATE = tint(S.armor, S.armor.color, { pattern: Pattern.Bolted });
const AMBER = tint(S.lightWarm, 0xff8a10, { glow: 1.7 });
const CHASE = tint(S.lightBlue, 0x48b0ff, { glow: 2.4 });
const DIM = tint(S.glass, 0x1d4f86, { glow: 0.25 });
/** Light of the crew decks, pale on purpose: fire is the sign of the Factory. */
const HEAT = tint(S.lightWarm, 0xffe2b4, { glow: 0.95 });
const CLOTH = tint(S.armor, S.armor.color, { rough: 0.8, wear: 0, pattern: Pattern.Plain });
const JET = tint(S.thruster, 0x62b4ff, { glow: 3 });
/** Flames are modelled this short, so they hide in their nozzles, and stretched in flight. */
const FOLD = 0.05;
/** How far the hull climbs when it is airborne. */
const CLIMB = 1.5;

/** Outline of the right-hand troop wing seen from above: [x, z], front left corner first. */
const WING: readonly P2[] = [[0.66, 1.12], [1.02, 1.12], [1.26, 0.84], [1.26, -0.56], [0.52, -0.56], [0.52, 0.96]];
const TOWER: readonly P2[] = [[0.6, -0.5], [1.24, -0.5], [1.32, -0.58], [1.32, -1.24], [1.24, -1.32], [0.62, -1.32], [0.52, -1.22], [0.52, -0.58]];
const PROW: readonly P2[] = [[-0.26, 1.2], [0.26, 1.2], [0.41, 1.02], [0.41, -0.8], [-0.41, -0.8], [-0.41, 1.02]];

/**
 * Troop drop hall on four landing pads: two armoured wings either side of a grey prow with a lit bridge,
 * louvred engine stacks at the back corners, a pair of lamp fins, and a sunken muster bay in the roof.
 */
export function barracks(): Model {
  const b = new ModelBuilder();
  b.part('body', [0, 0.6, 0]);
  const piece = (name: string, at: Vec3 = [0, 0, 0], parent = 'body'): void => { b.part(name, at, parent); };
  piece('door', [0, 0.58, 1.2]); piece('squad'); piece('ramp', [0, 0.1, 1.15]);
  piece('heat'); piece('hatchR'); piece('hatchL'); piece('hoist'); piece('load', [0, 0, 0], 'hoist');
  piece('scanR', [0.84, 1.3, 0.86]); piece('scanL', [-0.84, 1.3, 0.86]);
  piece('beaconR', [1.0, 1.4, -0.36]); piece('beaconL', [-1.0, 1.4, -0.36]);
  piece('fan', [0, 1.08, -1.02]); piece('lamps'); piece('gateLamps');
  piece('chaseA'); piece('chaseB'); piece('chaseC');
  piece('stackR', [1.26, 0.38, -0.92]); piece('stackL', [-1.26, 0.38, -0.92]); piece('pumpR', [0, 0, 0], 'stackR'); piece('pumpL', [0, 0, 0], 'stackL');
  piece('flagA', [0.5, 1.98, -1.24]); piece('flagB', [0.69, 1.98, -1.24], 'flagA');
  piece('legFR', [0.9, 0.36, 0.8]); piece('legFL', [-0.9, 0.36, 0.8]); piece('legBR', [1.0, 0.42, -0.98]); piece('legBL', [-1.0, 0.42, -0.98]);
  piece('jets', [0, 0.35, 0]);
  declareNumber(b, NUMBER, 'body');
  const r = new Rig(b, 'body');
  const one = (g: BufferGeometry, s: Surface, part = 'body'): void => { b.add(part, g, s); };
  const both = (g: BufferGeometry, s: Surface, part = 'body', other: string | true = true): void => { b.add(part, g, s, {}, other); };
  const at = (g: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): BufferGeometry => g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);

  wings();
  stacks();
  prow();
  roofBay();
  stern();
  landingPad(1.05, 1.04, 0.3, 'legFR', 'legFL');
  landingPad(1.06, -1.05, 0.5, 'legBR', 'legBL');
  legs();

  return b.build({
    height: 1.95, radius: 1.6,
    exhausts: [{ part: 'pumpR', at: [0.92, 1.97, -1.055] }, { part: 'pumpL', at: [-0.92, 1.97, -1.055] }],
    welds: [{ part: 'load', at: [0.1, 1.31, 0] }],
  }, animate);

  function wings(): void {
    both(prism(WING, [[0.24, 0.17], [0.32, 0.1], [0.4, 0.1]]), S.frame);
    both(prism(WING, [[0.35, [0.06, 0.06, 0.06, 0.1, 0.12, 0.06]], [0.37, [0.03, 0.03, 0.03, 0.1, 0.12, 0.03]], [0.41, [0.03, 0.03, 0.03, 0.1, 0.12, 0.03]], [0.44, [0.07, 0.07, 0.07, 0.1, 0.12, 0.07]]]), OCHRE);
    const chin = courses(WING, [[0.43, 0.07], [0.45, 0.045], [0.58, 0.045], [0.62, 0.085]]);
    both(skin(chin), T.pale);
    // Bridge window wrapped round the nose, under the brow of the armour
    const glass = courses(WING, [[0.6, 0.08], [0.76, 0.05]]);
    both(skin(glass), T.black);
    for (const [side, count] of [[0, 3], [1, 2], [5, 1]] as const) {
      const f = Face.between(glass[0], glass[1], side);
      for (let i = 0; i < count; i++) both(f.plate((i + 0.02) / count, 0.12, (i + 0.98) / count, 0.86, { h: 0.012, margin: 0.012 }), T.window);
    }
    const shell = courses(WING, [[0.72, 0.03], [0.74, 0.02], [1.02, 0.02], [1.18, [0.12, 0.12, 0.12, 0.02, 0.05, 0.08]]]);
    both(skin(shell), S.frame);
    const wall = (side: number): Face => Face.between(shell[1], shell[2], side);
    const slope = (side: number): Face => Face.between(shell[2], shell[3], side);

    // Nose: brow plates left and right of the clamp, and the clamp itself
    const nose = wall(0);
    both(nose.plate(0, 0, 0.24, 1, { h: 0.035 }), S.armor);
    both(nose.plate(0.76, 0, 1, 1, { h: 0.035 }), S.armor);
    both(slope(0).plate(0, 0, 0.24, 1, { h: 0.035 }), S.armor);
    both(slope(0).plate(0.76, 0, 1, 1, { h: 0.035 }), S.armor);
    both(at(block(0.2, 0.36, 0.1, { bevel: 0.025, taper: [0.85, 0.8] }), 0.84, 0.95, 1.13), SLATE);
    both(at(block(0.18, 0.09, 0.3, { bevel: 0.025 }), 0.84, 1.18, 1.02, 0.25), SLATE);
    both(at(chip(0.09, 0.13, 0.02), 0.84, 0.95, 1.175), T.black);
    for (const y of [0.91, 0.95, 0.99]) both(at(chip(0.09, 0.014, 0.03), 0.84, y, 1.178), S.steel);
    both(at(block(0.13, 0.03, 0.03, { bevel: 0.008 }), 0.84, 1.05, 1.17), OCHRE);

    for (const side of [1, 5]) {
      const f = wall(side);
      both(f.plate(0, 0, 1, 1, { h: 0.035 }), S.armor);
      both(slope(side).plate(0, 0, 1, 1, { h: 0.035 }), S.armor);
    }

    // Flank: three plates, a crew door with its slit light, vents low down
    const flank = wall(2);
    for (const [s0, s1] of [[0, 0.3], [0.32, 0.56], [0.72, 1]] as const) {
      both(flank.plate(s0, 0, s1, 1, { h: 0.035, cut: 0.03 }), PLATE);
    }
    both(flank.plate(0.05, 0.3, 0.25, 0.7, { h: 0.048, sink: -0.03 }), S.armorDark);
    both(flank.plate(0.4, 0.12, 0.44, 0.88, { h: 0.045, sink: -0.03, margin: 0.004 }), T.window);
    both(flank.plate(0.58, 0, 0.7, 1, { h: 0.02 }), DECK);
    both(flank.plate(0.6, 0.1, 0.68, 0.66, { h: 0.03 }), SLATE);
    flank.louvre(both, 0.76, 0.22, 0.96, 0.78, 3, { frame: S.armorDark, slat: S.steel, back: T.black, depth: 0.055, bar: 0.02 });
    const eaves = slope(2);
    for (const [s0, s1] of [[0, 0.3], [0.32, 0.56], [0.58, 1]] as const) both(eaves.plate(s0, 0, s1, 1, { h: 0.035 }), S.armor);
    for (const s of [0.1, 0.2, 0.4, 0.48]) both(eaves.stud(cylinder(0.014, 0.018, 0.02, 6, 0), ...eaves.local(s, 0.5), 0.042), S.steel);

    // Docking sockets for the add-on's clamps
    const low = Face.between(chin[1], chin[2], 2);
    for (const z of [0.1, 0.62]) {
      const [x] = low.local((0.84 - z) / 1.4, 0.5);
      both(low.seat(block(0.24, 0.2, 0.05, { bevel: 0.02 }), x, -0.01, 0.02), OCHRE);
      both(low.seat(chip(0.16, 0.12, 0.02), x, -0.01, 0.042), T.black);
    }
    both(low.plate(0.62, 0.1, 0.96, 0.9, { h: 0.025 }), SLATE);
    for (let i = 0; i < 5; i++) both(low.plate(0.65 + i * 0.06, 0.2, 0.685 + i * 0.06, 0.8, { h: 0.04, margin: 0 }), S.steel);
    both(low.plate(0.31, 0.25, 0.44, 0.75, { h: 0.016 }), DECK);

    // Deck: pale walkway inside, team plates outside, a step up toward the stacks
    const deck = Face.floor(0.57, 0.8, -0.5, 0.94, 1.18);
    for (const [t0, t1] of [[0, 0.22], [0.24, 0.56], [0.58, 0.8]] as const) both(deck.plate(0, t0, 1, t1, { h: 0.03 }), DECK);
    const top = Face.floor(0.82, 1.14, -0.5, 0.96, 1.18);
    both(top.panel([top.local(0, 0), top.local(0.5, 0), top.local(0.98, 0.14), top.local(0.98, 0.4), top.local(0, 0.4)], { h: 0.05 }), S.armor);
    both(top.plate(0, 0.42, 1, 0.66, { h: 0.05, cut: 0.03 }), S.armor);
    top.louvre(both, 0.24, 0.47, 0.76, 0.61, 3, { frame: S.armorDark, slat: SLATE, back: T.black, depth: 0.075, bar: 0.02 });
    // Ochre access hatch and lift points on the walkway
    both(deck.plate(0.18, 0.31, 0.82, 0.45, { h: 0.045, cut: 0.03, margin: 0 }), OCHRE);
    both(deck.plate(0.3, 0.34, 0.7, 0.42, { h: 0.055, margin: 0 }), SLATE);
    for (const t of [0.05, 0.17, 0.27, 0.52]) both(deck.stud(cylinder(0.02, 0.026, 0.02, 8, 0), ...deck.local(0.85, t), 0.036), S.steel);

    const step: P2[] = [[0.56, 0.02], [1.13, 0.02], [1.2, -0.05], [1.2, -0.52], [0.56, -0.52]];
    const rise = courses(step, [[1.14, 0], [1.2, 0], [1.31, [0.12, 0.09, 0.07, 0, 0.03]]]);
    both(skin(rise), S.frame);
    both(Face.between(rise[1], rise[2], 0).plate(0, 0, 1, 1, { h: 0.028 }), S.armor);
    for (const i of [1, 2]) both(Face.between(rise[1], rise[2], i).plate(0, 0, 1, 1, { h: 0.028 }), S.armor);
    const upper = Face.floor(0.59, 1.13, -0.5, -0.1, 1.31);
    both(upper.plate(0.52, 0, 1, 1, { h: 0.035, cut: 0.03 }), S.armor);
    both(upper.plate(0, 0, 0.5, 1, { h: 0.025 }), DECK);
    // Recessed coupling block with two cable ends
    both(at(block(0.17, 0.06, 0.2, { bevel: 0.015 }), 0.72, 1.35, -0.28), SLATE);
    for (const x of [0.68, 0.76]) both(at(cylinder(0.026, 0.03, 0.05, 8), x, 1.4, -0.28), S.brass);
    both(horn([[0.68, 1.4, -0.28], [0.67, 1.47, -0.38], [0.68, 1.42, -0.52]], 0.019, 0.019, 6, 6), S.rubber);
    both(horn([[0.76, 1.4, -0.28], [0.77, 1.47, -0.38], [0.78, 1.42, -0.52]], 0.019, 0.019, 6, 6), S.rubber);
    paintNumber(r, NUMBER, 0.2);
    for (const x of [-0.94, -1.03]) one(at(chip(0.045, 0.01, 0.2), x, 1.232, 0.62), T.mark);
    // Flush service hatch and lifting eyes near the nose
    both(top.plate(0.1, 0.08, 0.46, 0.15, { h: 0.058, sink: -0.03, margin: 0 }), S.armorDark);
    for (const [s, t] of [[0.1, 0.36], [0.88, 0.36], [0.88, 0.19]] as const) both(top.stud(cylinder(0.013, 0.017, 0.014, 6, 0), ...top.local(s, t), 0.055), S.steel);

    // Searchlight on the clamp
    for (const [part, s] of [['scanR', 1], ['scanL', -1]] as const) {
      const add = (g: BufferGeometry, surface: Surface): void => { b.add(part, g, surface); };
      add(at(cylinder(0.06, 0.075, 0.04, 12), 0.84 * s, 1.25, 0.86), S.steel);
      for (const x of [0.066, -0.066]) add(at(block(0.02, 0.12, 0.06, { bevel: 0.006 }), 0.84 * s + x, 1.31, 0.86), OCHRE);
      add(at(cylinder(0.058, 0.044, 0.13, 12), 0.84 * s, 1.335, 0.87, Math.PI / 2 + 0.3), S.steel);
      add(at(rod(0.046, 0.016, 12), 0.84 * s, 1.314, 0.937, Math.PI / 2 + 0.3), S.lightWarm);
    }

    // Warning beacons rise out of their sockets while the hall is working
    both(at(cylinder(0.075, 0.085, 0.03, 12), 1.0, 1.352, -0.36), S.gunmetal);
    for (const [part, s] of [['beaconR', 1], ['beaconL', -1]] as const) {
      const add = (g: BufferGeometry, surface: Surface): void => { b.add(part, g.translate(s, 1.4, -0.36), surface); };
      add(rod(0.05, 0.075, 12, 0.044), AMBER);
      add(cylinder(0.054, 0.054, 0.02, 12), S.steel);
      add(cylinder(0.044, 0.05, 0.016, 12).translate(0, 0.044, 0), S.gunmetal);
      for (const a of [-0.9, 0, 0.9]) add(chip(0.05, 0.075, 0.012).translate(0, 0, 0.05).rotateY(a), S.gunmetal);
    }

    // Ribs and a deck inside the shell, seen while the hall is being built
    for (const z of [-0.3, 0.05, 0.4, 0.75]) {
      both(at(chip(0.68, 0.42, 0.03), 0.88, 0.9, z), S.steel);
      both(at(chip(0.05, 0.05, 0.06), 0.88, 1.13, z), OCHRE);
    }
    both(at(chip(0.64, 0.02, 1.6), 0.88, 0.78, 0.2), SLATE);

    // Trench between wing and prow: cross struts and pipework
    for (const z of [0.7, 0.2, -0.3]) both(at(block(0.2, 0.1, 0.12, { bevel: 0.02 }), 0.46, 0.98, z), S.steel);
    both(strut([0.465, 0.86, 0.9], [0.465, 0.86, -0.55], 0.032, 8), S.steel);
    both(strut([0.46, 1.06, 0.55], [0.46, 1.06, -0.55], 0.022, 8), S.steel);
  }

  /** Engine stack at each back corner with a sloping louvred hood. */
  function stacks(): void {
    const tower = (g: BufferGeometry, surface: Surface, right = 'stackR', left = 'stackL'): void => both(g, surface, right, left);
    for (const y of [0.75, 1.05]) tower(at(cylinder(0.24, 0.24, 0.12, 10, 0), 0.92, y, -0.9), y > 1 ? S.brass : S.steel);
    const body = courses(TOWER, [[0.34, 0.12], [0.44, 0.02], [0.46, 0.01], [1.26, 0.03]]);
    tower(skin(body), SLATE);
    tower(prism(TOWER, [[0.56, 0], [0.58, -0.02], [0.66, -0.02], [0.68, 0]]), S.steel);
    tower(prism(TOWER, [[1.24, 0.02], [1.27, -0.012], [1.36, -0.012], [1.4, 0.03]]), S.steel);
    const side = Face.between(body[2], body[3], 2);
    tower(side.plate(0.08, 0.32, 0.92, 0.98, { h: 0.03, cut: 0.05 }), PLATE);
    side.louvre(tower, 0.24, 0.45, 0.76, 0.85, 4, { frame: S.armorDark, slat: S.steel, back: T.black, depth: 0.05, bar: 0.025 });
    const back = Face.between(body[2], body[3], 4);
    tower(back.plate(0.06, 0.3, 0.48, 0.96, { h: 0.03, cut: 0.03 }), DECK);
    tower(back.plate(0.52, 0.3, 0.94, 0.96, { h: 0.03, cut: 0.03 }), DECK);

    const hood: P2[] = [[0.62, -0.58], [1.22, -0.58], [1.26, -0.62], [1.26, -1.2], [1.22, -1.24], [0.62, -1.24], [0.58, -1.2], [0.58, -0.62]];
    const ridge: P2[] = [[0.7, -0.92], [1.14, -0.92], [1.17, -0.95], [1.17, -1.16], [1.14, -1.19], [0.7, -1.19], [0.67, -1.16], [0.67, -0.95]];
    const ring = (outline: ReadonlyArray<P2>, y: number, by = 0): Vec3[] => inset(outline, by).map(([x, z]) => [x, y, z] as const);
    const crown = [ring(hood, 1.38), ring(hood, 1.47), ring(ridge, 1.83), ring(ridge, 1.86, 0.03)];
    tower(skin(crown), SLATE);
    const front = Face.between(crown[1], crown[2], 0);
    front.louvre(tower, 0.07, 0.06, 0.93, 0.95, 4, { frame: S.steel, slat: DECK, back: T.black, depth: 0.05, bar: 0.045 });
    const glow = front.plate(0.17, 0.14, 0.83, 0.86, { h: 0.012, bevel: 0.001, margin: 0 });
    both(glow, HEAT, 'heat');
    for (const i of [2, 6]) {
      const cheek = Face.between(crown[1], crown[2], i);
      tower(cheek.plate(0.1, 0.1, 0.9, 0.9, { h: 0.022, cut: 0.03 }), i === 2 ? S.armor : DECK);
    }
    tower(at(block(0.34, 0.03, 0.14, { bevel: 0.01 }), 0.92, 1.87, -1.055), S.armor);
    for (const x of [0.8, 0.92, 1.04]) {
      tower(at(cylinder(0.05, 0.05, 0.03, 10), x, 1.89, -1.055), S.gunmetal);
      tower(at(rod(0.034, 0.14, 10), x, 1.87, -1.055), S.steel, 'pumpR', 'pumpL');
      tower(at(cylinder(0.044, 0.044, 0.035, 10), x, 1.93, -1.055), OCHRE, 'pumpR', 'pumpL');
      tower(at(rod(0.03, 0.01, 10), x, 1.949, -1.055), T.black, 'pumpR', 'pumpL');
    }
    // Rim fittings: hold-down clamps in front, a coolant line round the outside
    for (const x of [0.78, 0.92, 1.06]) tower(at(block(0.06, 0.1, 0.05, { bevel: 0.012 }), x, 1.33, -0.485), S.gunmetal);
    tower(strut([1.335, 0.7, -0.62], [1.335, 1.24, -0.62], 0.022, 7), S.brass);
    for (const y of [0.8, 1.12]) tower(at(block(0.05, 0.03, 0.07, { bevel: 0.008 }), 1.33, y, -0.62), S.steel);
    for (const x of [0.62, 1.22]) tower(at(cylinder(0.02, 0.026, 0.03, 8), x, 1.41, -0.56), OCHRE);

    // Coolant elbow from the stack down to the undercarriage
    tower(at(cylinder(0.1, 0.12, 0.06, 6), 1.34, 0.56, -0.92, 0, 0, -Math.PI / 2), S.steel);
    tower(hose([[1.33, 0.56, -0.92], [1.39, 0.5, -0.8], [1.38, 0.38, -0.55], [1.28, 0.32, -0.3], [1.12, 0.32, -0.16]], 0.058, 9, 7), S.steel);
  }

  /** Grey centre hull with the bridge window and the troop door in its jaw. */
  function prow(): void {
    const jaw = courses(PROW, [[0.08, 0.1], [0.13, 0.05], [0.6, 0.05], [0.65, 0.1]]);
    one(skin(jaw), SLATE);
    const glass = courses(PROW, [[0.63, 0.1], [0.82, 0.05]]);
    one(skin(glass), T.black);
    for (const [side, count] of [[0, 4], [1, 2], [5, 2]] as const) {
      const f = Face.between(glass[0], glass[1], side);
      for (let i = 0; i < count; i++) one(f.plate((i + 0.02) / count, 0.12, (i + 0.98) / count, 0.82, { h: 0.012, margin: 0.012 }), T.window);
    }
    const hull = courses(PROW, [[0.78, 0.03], [0.8, 0], [0.94, 0.0], [1.2, [0.16, 0.13, 0.03, 0.02, 0.03, 0.13]]]);
    one(skin(hull), GREY);
    // Brow over the bridge
    const brow = Face.between(hull[1], hull[2], 0);
    one(brow.plate(0, 0.1, 1, 0.9, { h: 0.035, margin: 0 }), DECK);
    for (const i of [1, 5]) one(Face.between(hull[1], hull[2], i).plate(0, 0.1, 1, 0.9, { h: 0.035, margin: 0 }), DECK);
    // Side walls seen in the trench
    for (const i of [2, 4]) {
      const f = Face.between(hull[1], hull[3], i);
      for (let k = 0; k < 4; k++) one(f.plate(k / 4 + 0.01, 0.1, (k + 1) / 4 - 0.01, 0.92, { h: 0.02 }), k % 2 ? DECK : T.pale);
      one(Face.between(jaw[1], jaw[2], i).plate(0.05, 0.2, 0.95, 0.8, { h: 0.02 }), S.steel);
      const cheek = Face.between(jaw[1], jaw[2], i === 2 ? 1 : 5);
      one(cheek.plate(0.06, 0.05, 0.94, 0.94, { h: 0.025, cut: 0.03 }), GREY);
      cheek.louvre(one, 0.2, 0.5, 0.8, 0.86, 3, { frame: S.steel, slat: SLATE, back: T.black, depth: 0.05, bar: 0.018 });
      one(cheek.plate(0.2, 0.14, 0.8, 0.4, { h: 0.035, sink: -0.01, margin: 0 }), OCHRE);
    }

    for (const z of [-0.55, -0.2, 0.15, 0.5, 0.85]) one(at(chip(z > 0.8 ? 0.5 : 0.72, 0.26, 0.03), 0, 0.99, z), S.steel);
    one(at(chip(0.72, 0.02, 1.6), 0, 0.9, 0.05), SLATE);
    // Forecastle in front of the roof bay
    const cap: P2[] = [[-0.2, 1.06], [0.2, 1.06], [0.39, 0.88], [0.39, 0.4], [-0.39, 0.4], [-0.39, 0.88]];
    const bow = courses(cap, [[1.16, 0], [1.2, 0], [1.4, [0.17, 0.15, 0.08, 0, 0.08, 0.15]]]);
    one(skin(bow), GREY);
    const slope = new Face(hull[2][0], hull[2][1], bow[2][1], bow[2][0]);
    one(slope.plate(0.06, 0.05, 0.94, 0.99, { h: 0.055, bevel: 0.015, sink: 0.08, cut: 0.05 }), PLATE);
    for (let i = 0; i < 3; i++) {
      for (const s of [1, -1]) one(slope.seat(chip(0.15, 0.042, 0.012).rotateZ(-0.6 * s), 0.052 * s, -0.09 + i * 0.09, 0.058), T.mark);
    }
    for (const i of [1, 5]) {
      const f = new Face(hull[2][i], hull[2][(i + 1) % 6], bow[2][(i + 1) % 6], bow[2][i]);
      one(f.plate(0.08, 0.04, 0.92, 0.97, { h: 0.035, sink: 0.05, cut: 0.04 }), DECK);
      f.louvre(one, 0.27, 0.3, 0.73, 0.72, 3, { frame: SLATE, slat: S.steel, back: T.black, depth: 0.06, bar: 0.018 });
    }
    // Shoulder plates along the flanks, following the roof line back to the engine room
    for (const [i, s] of [[2, 1], [4, -1]] as const) {
      const f = new Face(hull[2][i], hull[2][(i + 1) % 6], [0.335 * s, 1.4, s > 0 ? -0.56 : 0.86], [0.335 * s, 1.4, s > 0 ? 0.86 : -0.56]);
      const run = (a: number, z: number): [number, number] => (s > 0 ? [a, z] : [1 - z, 1 - a]);
      for (const [a, z, surface] of [[0.02, 0.26, DECK], [0.28, 0.5, T.pale], [0.52, 0.74, DECK], [0.76, 0.98, T.pale]] as const) {
        const [s0, s1] = run(a, z);
        one(f.plate(s0, 0.03, s1, 0.96, { h: 0.035, sink: 0.07, cut: 0.025 }), surface);
      }
      for (const a of [0.39, 0.87]) {
        const spot = f.local(s > 0 ? a : 1 - a, 0.5);
        one(f.seat(block(0.13, 0.075, 0.03, { bevel: 0.01 }), ...spot, 0.045), SLATE);
        one(f.seat(chip(0.09, 0.03, 0.01), ...spot, 0.062), T.windowBlue);
      }
    }
    one(Face.floor(-0.27, 0.27, 0.42, 0.7, 1.4).plate(0, 0, 1, 1, { h: 0.03, cut: 0.05 }), T.pale);
    one(at(cylinder(0.085, 0.1, 0.05, 14), 0, 1.44, 0.56), SLATE);
    one(at(cylinder(0.06, 0.065, 0.03, 14), 0, 1.47, 0.56), S.steel);
    one(at(chip(0.09, 0.016, 0.018), 0, 1.49, 0.56), OCHRE);
    for (const s of [1, -1]) one(at(rod(0.016, 0.1, 6), 0.2 * s, 1.45, 0.56, Math.PI / 2), OCHRE);

    // Troop door: heavy frame, roll-up shutter, lit hold behind it, ramp to the ground
    const gate = Face.between(jaw[1], jaw[2], 0);
    const hold = gate.plate(0.07, 0.04, 0.93, 0.92, { h: 0.012, bevel: 0.002, margin: 0 });
    one(hold, HEAT);
    // Two troopers march past in file
    for (const o of [-0.06, 0.06]) {
      one(gate.seat(chip(0.065, 0.13, 0.004), o, 0.0, 0.014), T.black, 'squad');
      one(gate.seat(chip(0.04, 0.05, 0.004), o + 0.004, 0.085, 0.014), T.black, 'squad');
      for (const x of [-0.02, 0.02]) one(gate.seat(chip(0.026, 0.13, 0.004), o + x, -0.12, 0.014), T.black, 'squad');
      one(gate.seat(chip(0.1, 0.02, 0.004).rotateZ(0.3), o + 0.012, 0.015, 0.014), T.black, 'squad');
    }
    one(gate.seat(block(0.08, 0.5, 0.1, { bevel: 0.02 }), -0.245, 0, 0.03), DECK);
    one(gate.seat(block(0.08, 0.5, 0.1, { bevel: 0.02 }), 0.245, 0, 0.03), DECK);
    one(gate.seat(block(0.57, 0.08, 0.13, { bevel: 0.022 }), 0, 0.225, 0.035), OCHRE);
    for (let i = 0; i < 6; i++) one(gate.seat(chip(0.034, 0.07, 0.008).rotateZ(-0.5), -0.22 + i * 0.088, 0.225, 0.101), T.black);
    for (let i = 0; i < 5; i++) one(gate.seat(block(0.41, 0.076, 0.03, { bevel: 0.01 }), 0, 0.155 - i * 0.082, 0.032), i === 4 ? OCHRE : S.steel, 'door');
    for (const x of [-0.24, 0.24]) {
      one(gate.stud(cylinder(0.026, 0.03, 0.03, 8), x, 0.12, 0.08), S.gunmetal);
      one(gate.stud(rod(0.018, 0.03, 8, 0.012), x, 0.12, 0.1), S.lightRed, 'gateLamps');
    }
    one(beam([0, 0.1, 1.14], [0, 0.035, 1.36], 0.46, 0.04, { bevel: 0.012 }, [0, 1, 0.3]), DECK, 'ramp');
    for (let i = 0; i < 4; i++) one(at(chip(0.38, 0.014, 0.018), 0, 0.118 - i * 0.0165, 1.17 + i * 0.05, 0.29), S.gunmetal, 'ramp');
    for (const s of [1, -1]) one(strut([0.24 * s, 0.09, 1.16], [0.24 * s, 0.03, 1.35], 0.016, 6), OCHRE, 'ramp');
  }

  /** Sunken muster bay in the roof with sliding hatch leaves and a hoist running over it. */
  function roofBay(): void {
    const floor = Face.floor(-0.25, 0.25, -0.52, 0.42, 1.2);
    one(floor.plate(0, 0, 1, 1, { h: 0.008, bevel: 0.001, margin: 0 }), T.black);
    for (let i = 0; i < 6; i++) one(floor.plate(0.18, i / 6 + 0.045, 0.82, (i + 1) / 6 - 0.045, { h: 0.03, bevel: 0.004, margin: 0.004 }), i % 2 ? S.gunmetal : S.steel);
    one(floor.plate(0.04, 0.02, 0.96, 0.98, { h: 0.02, bevel: 0.002, margin: 0 }), HEAT, 'heat');
    // Thick coaming with a sloping outer face
    for (const s of [1, -1]) {
      const x = (v: number): number => v * s;
      const outline: P2[] = s > 0 ? [[0.25, 0.42], [0.385, 0.42], [0.385, -0.56], [0.25, -0.56]] : [[x(0.385), 0.42], [x(0.25), 0.42], [x(0.25), -0.56], [x(0.385), -0.56]];
      const out = s > 0 ? [0, 0.05, 0, 0] : [0, 0, 0, 0.05];
      const rail = courses(outline, [[1.18, 0], [1.3, 0], [1.4, out]]);
      one(skin(rail), GREY);
      const lid = Face.floor(Math.min(x(0.255), x(0.33)), Math.max(x(0.255), x(0.33)), -0.54, 0.4, 1.4);
      for (let i = 0; i < 4; i++) one(lid.plate(0, i / 4, 1, (i + 1) / 4, { h: 0.02, margin: 0.008 }), i % 2 ? OCHRE : DECK);
      for (let i = 0; i < 3; i++) one(at(chip(0.008, 0.022, 0.16), x(0.247), 1.255, -0.36 + i * 0.3), T.windowBlue);
    }
    for (const [part, s] of [['hatchR', 1], ['hatchL', -1]] as const) {
      const leaf = Face.floor(Math.min(0.1 * s, 0.27 * s), Math.max(0.1 * s, 0.27 * s), -0.5, 0.4, 1.3);
      one(leaf.plate(0, 0, 1, 1, { h: 0.03, margin: 0, sink: 0.01 }), S.armorDark, part);
      for (let i = 0; i < 4; i++) one(leaf.plate(s > 0 ? 0 : 0.7, i / 4 + 0.03, s > 0 ? 0.3 : 1, i / 4 + 0.15, { h: 0.036, margin: 0, sink: -0.02 }), OCHRE, part);
    }
    // Hoist
    one(at(block(0.56, 0.05, 0.09, { bevel: 0.012 }), 0, 1.445, -0.06), OCHRE, 'hoist');
    for (const x of [-0.27, 0.27]) one(at(block(0.07, 0.07, 0.16, { bevel: 0.015 }), x, 1.445, -0.06), SLATE, 'hoist');
    one(at(block(0.13, 0.09, 0.14, { bevel: 0.02 }), 0, 1.465, -0.06), S.steel, 'hoist');
    // Armour suits on their way to the drill floor
    one(at(rod(0.008, 0.14, 5), 0, 1.375, -0.06), S.brass, 'load');
    one(at(chip(0.3, 0.02, 0.03), 0, 1.345, -0.06), S.steel, 'load');
    for (const x of [-0.1, 0.1]) {
      one(at(block(0.12, 0.085, 0.08, { bevel: 0.02, taper: [1.1, 1] }), x, 1.29, -0.06), S.armor, 'load');
      one(at(block(0.05, 0.05, 0.06, { bevel: 0.015 }), x, 1.34, -0.05), T.pale, 'load');
      one(at(block(0.09, 0.06, 0.06, { bevel: 0.012 }), x, 1.23, -0.06), S.gunmetal, 'load');
    }
  }

  /** Engine room between the stacks: exhaust fan, lamp fins, masts. */
  function stern(): void {
    const block2: P2[] = [[-0.5, -0.72], [0.5, -0.72], [0.56, -0.8], [0.56, -1.2], [0.48, -1.28], [-0.48, -1.28], [-0.56, -1.2], [-0.56, -0.8]];
    one(prism(block2, [[0.26, 0.1], [0.34, 0], [0.98, 0], [1.04, 0.05]]), SLATE);
    const aft: P2[] = [[-0.36, -0.5], [0.36, -0.5], [0.39, -0.54], [0.39, -0.78], [-0.39, -0.78], [-0.39, -0.54]];
    one(prism(aft, [[1.16, 0], [1.36, 0.01], [1.4, [0.03, 0.04, 0.05, 0.1, 0.05, 0.04]]]), GREY);
    one(Face.floor(-0.3, 0.3, -0.7, -0.54, 1.4).plate(0, 0, 1, 1, { h: 0.025, cut: 0.03 }), S.armor);
    const back = new Face([0.48, 0.34, -1.28], [-0.48, 0.34, -1.28], [-0.48, 0.98, -1.28], [0.48, 0.98, -1.28]);
    back.louvre(one, 0.1, 0.45, 0.9, 0.92, 5, { frame: S.steel, slat: DECK, back: T.black });
    one(back.plate(0.1, 0.06, 0.9, 0.38, { h: 0.03, cut: 0.04 }), S.armorDark);
    fanWell(r, [0, 1.08, -1.02], 0.17);
    fanBlades(r.on('fan'), [0, 1.08, -1.02], 0.16, 7);

    const fin = (y: number, x0: number, x1: number, z0: number, z1: number): Vec3[] => {
      const c = 0.025;
      return [[x0 + c, y, z1], [x1 - c, y, z1], [x1, y, z1 - c], [x1, y, z0 + c], [x1 - c, y, z0], [x0 + c, y, z0], [x0, y, z0 + c], [x0, y, z1 - c]];
    };
    const rings = [fin(0.98, 0.26, 0.47, -1.24, -0.7), fin(1.32, 0.27, 0.46, -1.23, -0.78), fin(1.82, 0.315, 0.425, -1.16, -0.94), fin(1.86, 0.34, 0.4, -1.13, -0.98)];
    both(skin(rings), SLATE);
    const edge = Face.between(rings[1], rings[2], 0);
    both(edge.plate(0.1, 0.02, 0.9, 0.98, { h: 0.012, margin: 0 }), S.steel);
    for (const t of [0.2, 0.5, 0.8]) {
      both(edge.stud(cylinder(0.044, 0.05, 0.03, 10), ...edge.local(0.5, t), 0.02), S.gunmetal);
      both(edge.stud(rod(0.032, 0.02, 10), ...edge.local(0.5, t), 0.028), DIM);
      both(edge.stud(cylinder(0.034, 0.036, 0.03, 10), ...edge.local(0.5, t), 0.036), CHASE, t < 0.3 ? 'chaseA' : t < 0.6 ? 'chaseB' : 'chaseC');
    }
    for (const i of [2, 6]) both(Face.between(rings[1], rings[2], i).plate(0.12, 0.04, 0.88, 0.82, { h: 0.016 }), S.armor);
    for (const [x, h] of [[0.5, 0.66], [-0.5, 0.42]] as const) {
      one(at(cylinder(0.03, 0.045, 0.08, 8), x, 1.44, -1.24), S.gunmetal);
      one(at(rod(0.012, h, 5, 0.005), x, 1.46 + h / 2, -1.24), S.steel);
      if (x < 0) one(at(chip(0.09, 0.01, 0.01), x, 1.46 + h * 0.7, -1.24), S.steel);
    }
    // Company colours on the tall mast
    for (const [part, x] of [['flagA', 0.6], ['flagB', 0.785]] as const) {
      one(at(chip(0.19, 0.19, 0.008), x, 1.98, -1.24), CLOTH, part);
      one(at(chip(0.19, 0.045, 0.011), x, 1.98, -1.24), T.mark, part);
    }
    for (const x of [0.36, -0.36]) {
      one(at(cylinder(0.03, 0.036, 0.03, 8), x, 1.41, -0.7), S.gunmetal);
      one(at(rod(0.022, 0.045, 8, 0.014), x, 1.44, -0.7), S.lightRed, 'lamps');
    }
  }

  function landingPad(x: number, z: number, spin: number, part: string, twin: string): void {
    const put = (g: BufferGeometry, s: Surface): void => both(g.translate(x, 0, z), s, part, twin);
    put(lathe([[0.28, 0], [0.29, 0.03], [0.275, 0.065], [0.22, 0.075], [0.21, 0.1], [0.13, 0.125], [0, 0.125]], 18, true), S.gunmetal);
    put(lathe([[0.225, 0.07], [0.23, 0.092], [0.255, 0.092], [0.265, 0.07]], 18, true), S.steel);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      put(block(0.12, 0.09, 0.13, { bevel: 0.02, taper: [0.75, 0.55], shear: [0, -0.02] }).translate(0, 0.045, 0.3).rotateY(a), S.steel);
      put(block(0.05, 0.025, 0.12, { bevel: 0.006 }).translate(0, 0.107, 0.18).rotateY(a + spin), DECK);
    }
    put(cylinder(0.085, 0.11, 0.06, 12).translate(0, 0.15, 0), S.steel);
  }

  function legs(): void {
    for (const [hip, foot, tilt, part, twin] of [[[0.9, 0.36, 0.8], [1.05, 0.16, 1.04], 1, 'legFR', 'legFL'], [[1.0, 0.42, -0.98], [1.06, 0.16, -1.05], -1, 'legBR', 'legBL']] as const) {
      both(beam(hip, foot, 0.15, 0.13, { bevel: 0.025 }), SLATE, part, twin);
      both(at(cylinder(0.075, 0.075, 0.2, 12), foot[0], 0.18, foot[2], 0, 0, Math.PI / 2), S.steel, part, twin);
      both(strut([hip[0] - 0.14, hip[1], hip[2] - 0.1 * tilt], [foot[0] - 0.13, 0.13, foot[2] - 0.05 * tilt], 0.026, 8), S.brass, part, twin);
    }
    both(hose([[0.74, 0.34, 0.86], [0.76, 0.2, 0.98], [0.86, 0.14, 1.06], [0.96, 0.15, 1.05]], 0.034, 6, 6), S.steel);
    both(hose([[1.0, 0.34, -0.3], [1.1, 0.22, -0.56], [1.16, 0.18, -0.8], [1.1, 0.16, -0.95]], 0.05, 7, 6), S.steel);
    // Lift nozzles under stacks and wings; the flames stay folded flat inside them on the ground
    for (const [x, z, y, rad, length] of [[0.94, -0.92, 0.33, 0.24, 1.15], [0.9, 0.3, 0.24, 0.16, 0.85]] as const) {
      both(at(lathe([[rad * 0.8, 0.06], [rad, 0.05], [rad * 1.12, -0.05], [rad * 0.98, -0.05], [rad * 0.7, 0.04]], 14, true), x, y, z), S.gunmetal);
      both(at(lathe([[0, -length], [rad * 0.3, -length * 0.7], [rad * 0.72, -length * 0.25], [rad * 0.78, -0.02], [0, 0]], 12).scale(1, FOLD, 1), x, 0.35, z), JET, 'jets');
    }
    // Keel beams and tanks that fill the shade underneath
    one(at(block(0.6, 0.2, 1.5, { bevel: 0.04 }), 0, 0.2, -0.3), S.frame);
    both(at(block(0.3, 0.12, 1.2, { bevel: 0.03 }), 0.74, 0.26, 0.0), S.frame);
  }
}

/** Turns at `slow`, and at `fast` when `busy` is 1. The extra angle wraps at `step`, a symmetry of the shape, so the speed can change at any time. */
function spin(time: number, slow: number, fast: number, busy: number, step: number): number {
  return time * slow + busy * ((time * (fast - slow)) % step);
}

/** `alt` is flight: 0 stands on its pads, 1 hovers. */
function animate(p: Poses, s: AnimState): void {
  const t = s.time;
  const busy = s.busy;
  const live = smooth((s.build - 0.93) / 0.07);
  showNumber(p, s.seed);

  // Flight: sink into the springs, climb, fold the legs, sway heavily under the stacks
  const spring = s.alt < 0.16 ? Math.sin((s.alt / 0.16) * Math.PI) * 0.075 : 0;
  const up = smooth((s.alt - 0.1) / 0.9);
  const folded = smooth((s.alt - 0.35) / 0.45);
  p.body.y = up * (CLIMB + 0.05 * Math.sin(t * 1.3)) - spring;
  p.body.rx = up * 0.035 * Math.sin(t * 0.83) - Math.sin(up * Math.PI) * 0.05;
  p.body.rz = up * 0.045 * Math.sin(t * 0.61 + 1);
  for (let i = 0; i < 4; i++) {
    const leg = p[LEGS[i]];
    leg.y = spring + folded * 0.24;
    leg.rx = (i < 2 ? 0.5 : -0.5) * folded;
  }
  p.ramp.rx = -1.75 * smooth(s.alt * 5) - 0.3 * busy * (1 - s.open) * (1 - s.alt);
  p.jets.sy = 0.05 + (smooth(s.alt * 4) * (0.9 + 0.1 * Math.sin(t * 41))) / FOLD;

  // Troop door: works half open while a squad drills inside, and flies up when somebody comes out
  const cycle = (t * 0.22 + s.seed) % 1;
  const working = 0.5 * busy * (1 - 0.7 * smooth((cycle - 0.82) / 0.05) * (1 - smooth((cycle - 0.94) / 0.05)));
  const open = s.open * (1 + 0.05 * Math.sin(Math.min(1, s.open) * Math.PI));
  p.door.sy = 1 - lerp(working, 0.92, open);
  p.squad.x = 0.13 * Math.sin(t * 1.1);
  p.squad.y = Math.abs(Math.sin(t * 6)) * 0.01 - 0.4 * s.open;
  p.gateLamps.z = s.open > 0.2 ? (blink(t, 0.24, 0.6) ? 0 : -0.03) : busy > 0.5 && blink(t, 0.7, 0.5) ? 0 : -0.03;
  // Glow plates sit just under their grilles and rise into view while the hall is working
  p.heat.y = -0.03 + 0.03 * busy;

  // Roof bay: the hatch slides open and the hoist shuttles suits of armour
  p.hatchR.x = 0.1 * busy;
  p.hatchL.x = -p.hatchR.x;
  p.hoist.z = lerp(-0.3 + 0.03 * Math.sin(t * 0.3), 0.02 + 0.3 * Math.sin(t * 0.9), busy);
  p.load.y = busy * -0.05 * (0.5 + 0.5 * Math.sin(t * 1.8));
  p.load.rx = busy * 0.16 * Math.cos(t * 0.9 - 0.5);

  p.scanR.ry = lerp(Math.sin(t * 0.7) * 0.8 + 0.2, -0.5 + 0.12 * Math.sin(t * 1.4), busy) * live;
  p.scanL.ry = lerp(Math.sin(t * 0.6 + 2) * 0.8 - 0.2, 0.5 + 0.12 * Math.sin(t * 1.4 + 2), busy) * live;
  p.beaconR.y = p.beaconL.y = -0.1 + 0.1 * busy;
  p.beaconR.ry = (t * 5.5) % TAU;
  p.beaconL.ry = Math.PI - p.beaconR.ry;
  p.fan.ry = spin(t, 1.2, 13, busy, TAU / 7) * live;

  // Exhaust valves: a slow idle breath, hard alternating strokes at work
  p.pumpR.y = lerp(0.012 * Math.sin(t * 1.1), 0.07 * Math.max(0, Math.sin(t * 7.5)), busy) - 0.02;
  p.pumpL.y = lerp(-0.012 * Math.sin(t * 1.1), 0.07 * Math.max(0, -Math.sin(t * 7.5)), busy) - 0.02;

  // Lamp fins: one light climbs, faster at work
  const lit = Math.floor((busy > 0.5 ? t * 5 : t * 1.6) + s.seed * 3) % 3;
  for (let i = 0; i < 3; i++) {
    const lamp = p[CHASERS[i]];
    const dark = live < 0.5 || lit !== i ? 1 : 0;
    lamp.y = -0.012 * dark;
    lamp.z = -0.04 * dark;
  }
  p.lamps.y = live > 0.5 && blink(t, 1.8, 0.4, s.seed) ? 0 : -0.045;

  p.flagA.ry = -0.25 + 0.3 * Math.sin(t * 2.4);
  p.flagB.ry = 0.6 * Math.sin(t * 2.4 - 1.3);

  if (s.death > 0) collapse(p, s.death);
}

/** When each of LEGS gives way: front right, back left, front left, back right. */
const GIVES = [0, 0.2, 0.3, 0.1] as const;

/** Death: one leg after the other gives way and the hall lurches from corner to corner, then the stacks topple outwards. */
function collapse(p: Poses, death: number): void {
  let sum = 0;
  let front = 0;
  let right = 0;
  for (let i = 0; i < 4; i++) {
    const u = Math.max(0, Math.min(1, (death - GIVES[i]) / 0.2));
    const gone = u * u;
    sum += gone;
    front += i < 2 ? gone : -gone;
    right += i % 2 === 0 ? gone : -gone;
    const leg = p[LEGS[i]];
    leg.rx = (i < 2 ? 0.35 : -0.35) * gone;
    leg.rz = (i % 2 === 0 ? 0.75 : -0.75) * gone;
    leg.y = 0.08 * gone;
  }
  const settle = death > 0.5 ? Math.sin((death - 0.5) * 22) * Math.exp(-(death - 0.5) * 9) * 0.03 : 0;
  p.body.y -= 0.07 * sum + settle;
  p.body.rx += 0.075 * front + 0.05 * smooth((death - 0.5) * 2);
  p.body.rz += -0.075 * right;
  const topple = (from: number): number => { const u = Math.max(0, Math.min(1, (death - from) / 0.5)); return u * u; };
  const a = topple(0.24);
  const b = topple(0.42);
  p.stackR.rz = -0.95 * a;
  p.stackR.rx = -0.3 * a;
  p.stackR.y = -0.2 * a;
  p.stackL.rz = 0.8 * b;
  p.stackL.rx = 0.35 * b;
  p.stackL.y = -0.2 * b;
  // Loose fittings
  const loose = smooth(death * 2);
  p.heat.sx = p.heat.sy = p.heat.sz = Math.max(0.001, 1 - loose);
  p.scanR.rx = 0.9 * loose;
  p.scanL.rx = 0.7 * loose;
  p.hoist.z += 0.25 * loose;
  p.hoist.rz = 0.14 * loose;
  p.hatchR.x = 0.12 * loose;
  p.hatchL.x = -0.05 * loose;
  p.ramp.rx = 0.12 * loose;
  p.door.rz = 0.12 * loose;
  p.flagA.rz = -1.1 * smooth((death - 0.3) * 2);
}

const LEGS = ['legFR', 'legFL', 'legBR', 'legBL'] as const;
const CHASERS = ['chaseA', 'chaseB', 'chaseC'] as const;
