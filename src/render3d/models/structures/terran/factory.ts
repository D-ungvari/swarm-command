import { BufferAttribute, BufferGeometry } from 'three';
import { block, clamp01, cylinder, lathe, ModelBuilder, Pattern, plate, S, smooth, tint, type AnimState, type Model, type PartPose, type Poses, type Surface, type Vec3 } from '../../../kit';
import { skeleton, stubShape } from '../../../kit/skeleton';
import { blink, chip, digits, dish, loft, radial, Rig, rod, slab, stripes, T, vent } from './parts';

const ORANGE = tint(S.hazard, 0xdd7d1c, { metal: 0.15, rough: 0.5 });
const LED = tint(S.lightGreen, 0x2cff6a, { glow: 1.1 });
const BEAM = tint(S.lightWarm, 0xfff0d0, { glow: 1.6 });
/** Tunnel lining that seems lit by the furnace behind it. */
const LINING = tint(S.steel, 0xc06a24, { glow: 0.55 });
const MOLTEN = tint(S.bile, 0xff5a10, { glow: 1.15 });
/** Firelight on steel, not a lamp: keeps the shape of what it falls on. */
const FIRELIT = tint(S.hull, 0xff9440, { metal: 0.2, glow: 0.55 });
const SCORCHED = tint(S.steel, 0x6b5a50, { metal: 0.8, rough: 0.5 });
const LEG = tint(S.steel, 0x6c747c, { metal: 0.55 });
const DECK = tint(S.steel, 0x565c63);
/** Tread nearest the opening, warmed by the light inside. */
/** Bare primer: the tank gets its colours after it has left the line. */
const PRIMER = tint(S.hull, 0xc4b496, { metal: 0.15, glow: 0.12 });
const TREAD_LIT = tint(S.hull, 0xa88a68, { metal: 0.4, pattern: Pattern.Bolted });
const TREAD = tint(S.hull, 0x9c9182, { metal: 0.5, pattern: Pattern.Bolted });
const KICK = tint(S.steel, S.steel.color, { pattern: Pattern.Bolted });
const LOUVRE = tint(S.gunmetal, 0x454b53, { pattern: Pattern.Grille });
const VENT = tint(S.armorDark, S.armorDark.color, { pattern: Pattern.Grille });

/** Corner towers stand at +-TOWER, the roof deck lies at ROOF. */
const TOWER = 0.93;
const ROOF = 1.2;
const PIT_Z = 0.5;
/** Mouths of the two chimneys. */
const STACK_A: Vec3 = [0.99, 2.26, -0.35];
const STACK_B: Vec3 = [1.225, 2.04, -0.35];
/** Where the half-built tank stands while it is being worked on. */
const TANK_Z = 0.76;
const RAMP_TILT = Math.atan2(0.32, 0.72);
/** The south ramp is held up this much while a tank is being welded on it. */
const JACKED = 0.15;

/** Cut-corner picture frame lying flat, with a chamfered top rim. Bottom at y = 0. */
function rim(w: number, d: number, corner: number, thick: number, h: number, bevel = 0.025): BufferGeometry {
  if (skeleton.on) return stubShape(false);
  const ring = (inset: number, y: number): number[][] => {
    const x = w / 2 - inset;
    const z = d / 2 - inset;
    const c = corner - inset * 0.586;
    return [[-x + c, y, z], [x - c, y, z], [x, y, z - c], [x, y, -z + c], [x - c, y, -z], [-x + c, y, -z], [-x, y, -z + c], [-x, y, z - c]];
  };
  const rings = [ring(0, 0), ring(0, h - bevel), ring(bevel, h), ring(thick - bevel, h), ring(thick, h - bevel), ring(thick, 0)];
  const out: number[] = [];
  const edge: number[] = [];
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      out.push(...rings[k][i], ...rings[k][j], ...rings[k + 1][j], ...rings[k][i], ...rings[k + 1][j], ...rings[k + 1][i]);
      const e = k === 1 || k === 3 ? 1 : 0;
      edge.push(e, e, e, e, e, e);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1));
  return geometry;
}

/** Bolt head on a wall that faces local +Z. */
function stud(f: Rig, at: Vec3, size = 0.02, surface: Surface = T.pale, lean = 0): void {
  f.add(rod(size, 0.024, 5, size * 0.8), surface, at, [Math.PI / 2 - lean, 0, 0]);
}

/** Armoured corner tower: dark leg, pale collar, team-coloured cap with three clamp louvres on the inner edge. */
function tower(r: Rig, sx: 1 | -1, sz: 1 | -1, claws: string): void {
  const t = r.frame([TOWER * sx, 0, TOWER * sz]);
  const leg = t.on('legs');
  leg.add(loft([[0, 0.86, 0.86, 0.1], [0.05, 0.86, 0.86, 0.1], [0.1, 0.78, 0.78, 0.08]]), S.steel);
  leg.add(loft([[0.06, 0.72, 0.72, 0.06], [0.66, 0.74, 0.74, 0.06]]), LEG);
  // Hidden in the leg until the building flies
  t.on('flames').add(lathe([[0.008, 0.02], [0.06, 0.16], [0.13, 0.32], [0.17, 0.44], [0.17, 0.5]], 9), S.thruster);
  t.add(loft([[0.6, 0.78, 0.78, 0.06], [0.665, 0.89, 0.89, 0.08], [0.715, 0.89, 0.89, 0.08], [1.03, 0.85, 0.85, 0.08]]), S.hull);
  t.add(loft([[0.985, 0.865, 0.865, 0.08], [1.02, 0.865, 0.865, 0.08]]), T.black);
  t.add(loft([
    [1.01, 0.9, 0.9, 0.09], [1.035, 0.93, 0.93, 0.1], [1.12, 0.92, 0.92, 0.1],
    [1.335, 0.735, 0.735, 0.08, -0.07 * sx, -0.07 * sz], [1.375, 0.67, 0.67, 0.07, -0.07 * sx, -0.07 * sz],
  ]), S.armor);

  // Side toward the front or the back: team plate with an inset panel, control box and work light below
  const f = t.frame([0, 0, 0], sz > 0 ? 0 : Math.PI);
  const inner = -sx * sz; // local X direction of the building's middle
  f.add(plate([[-0.31, 0], [0.31, 0], [0.35, 0.08], [0.31, 0.36], [-0.31, 0.36], [-0.35, 0.08]], 0.06, 0.016), S.armor, [0, 0.68, 0.44], [-0.06, 0, 0]);
  f.add(plate([[-0.22, 0], [0.22, 0], [0.25, 0.07], [0.21, 0.25], [-0.21, 0.25], [-0.25, 0.07]], 0.03, 0.004), T.black, [0, 0.73, 0.461], [-0.06, 0, 0]);
  f.add(plate([[-0.2, 0], [0.2, 0], [0.23, 0.065], [0.195, 0.22], [-0.195, 0.22], [-0.23, 0.065]], 0.04, 0.012), S.armor, [0, 0.745, 0.466], [-0.06, 0, 0]);
  const low = f.on('legs');
  low.add(plate([[-0.18, 0], [0.18, 0], [0.18, 0.3], [0.1, 0.38], [-0.18, 0.38]], 0.04, 0.012), LOUVRE, [-0.04 * inner, 0.15, 0.37]);
  low.add(chip(0.16, 0.05, 0.012), T.black, [-0.04 * inner, 0.44, 0.392]).add(chip(0.18, 0.014, 0.03), S.steel, [-0.04 * inner, 0.45, 0.405]);
  low.add(block(0.055, 0.42, 0.04, { bevel: 0.01 }), ORANGE, [0.24 * inner, 0.36, 0.365]);
  low.add(block(0.06, 0.2, 0.04, { bevel: 0.01 }), T.black, [0.17 * inner, 0.3, 0.375]);
  f.on('glowLow').add(chip(0.026, 0.14, 0.02), LED, [0.17 * inner, 0.3, 0.4]);
  // Leg structure on both outer sides: corner post, kick plate, hydraulic strut
  for (const [h, side] of [[low, -inner], [leg.frame([0, 0, 0], (Math.PI / 2) * sx), sx * sz]] as const) {
    h.add(block(0.09, 0.5, 0.05, { bevel: 0.014 }), S.steel, [0.325 * side, 0.36, 0.365]);
    h.add(block(0.62, 0.075, 0.05, { bevel: 0.016 }), KICK, [0, 0.135, 0.375]);
    h.add(rod(0.024, 0.26, 7), T.pale, [0.18 * side, 0.42, 0.405]).add(rod(0.034, 0.16, 8), S.gunmetal, [0.18 * side, 0.3, 0.405]);
    h.add(chip(0.09, 0.05, 0.07), S.gunmetal, [0.18 * side, 0.56, 0.4]);
  }
  // Outer flank: armoured window over a light bar
  const g = t.frame([0, 0, 0], (Math.PI / 2) * sx);
  g.add(block(0.62, 0.05, 0.05, { bevel: 0.012 }), S.steel, [0, 0.98, 0.425]);
  g.add(plate([[-0.17, 0], [0.17, 0], [0.14, 0.24], [-0.14, 0.24]], 0.05, 0.014), S.steel, [0, 0.725, 0.435], [-0.06, 0, 0]);
  g.add(plate([[-0.125, 0], [0.125, 0], [0.105, 0.17], [-0.105, 0.17]], 0.02, 0.003), S.glass, [0, 0.76, 0.458], [-0.06, 0, 0]);
  for (const s of [1, -1]) g.add(block(0.09, 0.24, 0.03, { bevel: 0.01 }), T.pale, [0.29 * s, 0.85, 0.435], [-0.06, 0, 0]);
  g.add(chip(0.36, 0.034, 0.02), T.black, [0, 0.69, 0.442]);
  g.on('glow').add(chip(0.32, 0.022, 0.02), BEAM, [0, 0.69, 0.447]);
  g.on('legs').add(plate([[-0.24, 0], [0.24, 0], [0.24, 0.4], [-0.24, 0.4]], 0.04, 0.012), T.mid, [0, 0.13, 0.365]);
  g.on('legs').add(block(0.055, 0.42, 0.04, { bevel: 0.01 }), ORANGE, [0.29, 0.36, 0.36]).add(chip(0.4, 0.014, 0.02), S.gunmetal, [0, 0.33, 0.388]);

  // Chamfered shoulders: raised panels with corner bolts
  for (const [s, turn] of [[f, inner], [g, -sx * sz]] as const) {
    s.add(chip(0.555, 0.02, 0.175), T.black, [0, 1.216, 0.378], [0.88, 0, 0]);
    s.add(slab(0.38, 0.05, 0.165, 0.022, 0.014), S.armor, [-0.08 * turn, 1.224, 0.385], [0.88, 0, 0]);
    s.add(slab(0.135, 0.05, 0.165, 0.022, 0.014), VENT, [0.2 * turn, 1.224, 0.385], [0.88, 0, 0]);
    s.add(chip(0.1, 0.012, 0.03), S.gunmetal, [-0.08 * turn, 1.21, 0.438], [0.88, 0, 0]).add(chip(0.07, 0.012, 0.03), T.mark, [-0.2 * turn, 1.283, 0.383], [0.88, 0, 0]);
    for (const x of [-0.33, 0.33]) s.add(rod(0.028, 0.03, 6, 0.02), T.pale, [x, 1.165, 0.425], [0.88, 0, 0]);
    for (const x of [-0.2, 0, 0.2]) s.add(chip(0.07, 0.045, 0.03), S.gunmetal, [x, 1.08, 0.465]);
  }
  // Top: machine bed under the louvres and a service hatch on the outer half
  const top = t.frame([-0.07 * sx, 1.375, -0.07 * sz]);
  top.add(slab(0.36, 0.025, 0.56, 0.05, 0.01), S.gunmetal, [-0.11 * sx, 0.006, 0]);
  top.add(chip(0.1, 0.012, 0.5), T.black, [-0.2 * sx, 0.02, 0]);
  r.on('molten').add(chip(0.06, 0.012, 0.44), T.furnace, [(TOWER - 0.07 - 0.2) * sx, 1.4, (TOWER - 0.07) * sz]);
  if (sz < 0) {
    // Service hatch
    top.add(slab(0.2, 0.035, 0.28, 0.04, 0.012), S.armorDark, [0.19 * sx, 0.012, 0.1 * sz]);
    top.add(chip(0.02, 0.02, 0.12), T.pale, [0.16 * sx, 0.036, 0.1 * sz]).add(cylinder(0.02, 0.02, 0.2, 6), S.gunmetal, [0.29 * sx, 0.02, 0.1 * sz], [Math.PI / 2, 0, 0]);
  } else {
    // Extractor fan
    top.add(lathe([[0.122, 0], [0.122, 0.035], [0.108, 0.05], [0.096, 0.05], [0.092, 0.01]], 18, true), S.steel, [0.195 * sx, 0, 0.1 * sz]);
    top.add(rod(0.095, 0.012, 16), T.black, [0.195 * sx, 0.006, 0.1 * sz]);
    const fan = r.on(sx < 0 ? 'fanW' : 'fanE').frame([(TOWER - 0.07 + 0.195) * sx, 1.375, (TOWER - 0.07 + 0.1) * sz]);
    fan.add(rod(0.024, 0.03, 8), S.gunmetal, [0, 0.03, 0]);
    radial(4, 0, (a) => fan.add(chip(0.04, 0.008, 0.075), T.pale, [Math.sin(a) * 0.052, 0.028, Math.cos(a) * 0.052], [0, a, 0.45]));
  }
  // Lifting eyes at the outer corners
  for (const z of [-0.29, 0.29]) top.add(chip(0.05, 0.05, 0.03), S.steel, [0.285 * sx, 0.015, z]);
  top.add(chip(0.15, 0.012, 0.035), T.mark, [0.19 * sx, 0.004, -0.14 * sz]).add(chip(0.15, 0.012, 0.035), T.mark, [0.19 * sx, 0.004, -0.2 * sz]);
  top.add(rod(0.038, 0.54, 8), S.steel, [-0.09 * sx, 0.03, 0], [Math.PI / 2, 0, 0]);
  top.add(chip(0.3, 0.008, 0.012), T.black, [0.17 * sx, 0.001, -0.06 * sz]).add(chip(0.012, 0.008, 0.6), T.black, [0.075 * sx, 0.001, 0]);
  const finger = plate([[-0.03, -0.02], [0.045, -0.02], [0.085, 0.05], [0.17, 0.06], [0.22, 0.03], [0.245, -0.08], [0.3, -0.08], [0.295, 0.055], [0.225, 0.125], [0.08, 0.135], [-0.02, 0.07]], 0.085, 0.016);
  const c = r.on(claws).frame([(TOWER - 0.16) * sx, 1.405, (TOWER - 0.07) * sz], sx > 0 ? Math.PI : 0);
  for (const z of [-0.17, 0, 0.17]) {
    c.add(finger, T.pale, [0, 0, z]);
    c.add(chip(0.07, 0.012, 0.04), S.gunmetal, [0.14, 0.132, z], [0, 0, -0.07]);
    c.add(chip(0.06, 0.05, 0.12), S.gunmetal, [0.005, 0.0, z]);
  }
}

/** Loading ramp running down toward local +Z, with treads, arrows and warning-striped flaps. */
function ramp(f: Rig): void {
  const at = (x: number, u: number, h: number): Vec3 => [x, 0.355 - 0.32 * u + h * Math.cos(RAMP_TILT), 0.74 + 0.72 * u + h * Math.sin(RAMP_TILT)];
  const tilt: Vec3 = [RAMP_TILT, 0, 0];
  f.add(block(0.88, 0.05, 0.78, { bevel: 0.012 }), S.gunmetal, at(0, 0.5, 0), tilt);
  const arrow = plate([[-0.085, 0.045], [0, -0.06], [0.085, 0.045]], 0.014, 0.003);
  for (const u of [0.11, 0.37, 0.63]) {
    f.add(block(0.56, 0.035, 0.185, { bevel: 0.01 }), u < 0.2 ? TREAD_LIT : TREAD, at(0, u, 0.035), tilt);
    f.add(arrow, S.armor, at(0, u, 0.057), [RAMP_TILT - Math.PI / 2, 0, 0]);
  }
  f.add(block(0.62, 0.045, 0.17, { bevel: 0.014, taper: [0.92, 0.8] }), S.hull, at(0, 0.885, 0.035), tilt);
  for (const x of [-0.2, 0, 0.2]) f.add(rod(0.024, 0.016, 8, 0.018), S.gunmetal, at(x, 0.885, 0.062), tilt);
  const flap = stripes(0.74, 0.12, 6).rotateY(Math.PI / 2);
  for (const s of [1, -1]) {
    f.add(block(0.13, 0.03, 0.76, { bevel: 0.008 }), ORANGE, at(0.365 * s, 0.5, 0.04), tilt);
    f.add(flap, T.black, at(0.365 * s, 0.5, 0.0565), tilt);
    f.add(block(0.03, 0.05, 0.78, { bevel: 0.008 }), S.steel, at(0.43 * s, 0.5, 0.045), tilt);
    f.add(rod(0.035, 0.1, 8), S.gunmetal, at(0.36 * s, 0, 0.03), [0, 0, Math.PI / 2]);
    // Stabiliser leg beside the ramp
    f.add(block(0.075, 0.5, 0.11, { bevel: 0.018, taper: [1, 1.25] }), T.pale, [0.5 * s, 0.36, 1.12], [-0.62, 0, 0]);
    f.add(cylinder(0.05, 0.05, 0.1, 10), S.gunmetal, [0.5 * s, 0.17, 1.27], [0, 0, Math.PI / 2]);
    f.add(block(0.11, 0.07, 0.2, { bevel: 0.02, taper: [0.8, 0.6] }), S.steel, [0.5 * s, 0.05, 1.3]);
  }
}

/** Four armoured corner towers round a low machine hall, open below, with loading ramps in front and on the west side. */
export function factory(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('clawNW', [-0.77, 1.405, -0.86], 'body').part('clawNE', [0.77, 1.405, -0.86], 'body')
    .part('clawSW', [-0.77, 1.405, 0.86], 'body').part('clawSE', [0.77, 1.405, 0.86], 'body')
    .part('legs', [0, 0, 0], 'body').part('flames', [0, 0.5, 0], 'legs')
    .part('rampS', [0, 0.355, 0.74], 'body').part('rampW', [-0.74, 0.355, 0], 'body')
    .part('molten', [0, ROOF, PIT_Z], 'body').part('pitW', [-0.16, ROOF, PIT_Z], 'body').part('pitE', [0.16, ROOF, PIT_Z], 'body')
    .part('hamA', [-0.31, 1.4, -0.86], 'body').part('hamB', [0, 1.4, -0.86], 'body').part('hamC', [0.31, 1.4, -0.86], 'body')
    .part('crane', [0, ROOF + 0.1, PIT_Z], 'body').part('trolley', [0, ROOF + 0.5, PIT_Z], 'crane')
    .part('hook', [0, ROOF + 0.46, PIT_Z], 'trolley').part('billet', [0, ROOF + 0.17, PIT_Z], 'hook')
    .part('stacks', [1.107, 1.3, -0.35], 'body').part('flapA', [STACK_A[0], STACK_A[1], STACK_A[2] - 0.105], 'stacks').part('flapB', [STACK_B[0], STACK_B[1], STACK_B[2] - 0.105], 'stacks')
    .part('dish', [0.46, 1.86, 0.08], 'body').part('fanW', [-1.055, 1.4, 0.96], 'body').part('fanE', [1.055, 1.4, 0.96], 'body')
    .part('hull', [0, 0.36, TANK_Z], 'body').part('casing', [0, 0.47, TANK_Z], 'hull').part('turret', [0, 0.57, TANK_Z - 0.06], 'hull').part('lit', [0, 0.51, TANK_Z + 0.26], 'hull').part('arms', [0, 0.72, 0.93], 'body').part('weld', [0, 0.56, 0.96], 'body')
    .part('spill', [0, 0.355, 0.74], 'body').part('tread', [0, 0.355, 0.74], 'rampS').part('lamps', [0, 0, 0], 'body')
    .part('glow', [0, 0.5, 0], 'body').part('glowLow', [0, 0.5, 0], 'legs').part('bridge', [0.65, 1.5, -0.06], 'body');
  const r = new Rig(b, 'body');

  tower(r, -1, -1, 'clawNW');
  tower(r, 1, -1, 'clawNE');
  tower(r, -1, 1, 'clawSW');
  tower(r, 1, 1, 'clawSE');

  // Tunnel under the hall: floor, warm lining and lamps, open to the south and west
  r.add(chip(1.12, 0.14, 1.5), S.frame, [0, 0.28, 0]).add(chip(0.6, 0.14, 1.12), S.frame, [-0.45, 0.28, 0]);
  r.add(chip(1.16, 0.02, 0.5), TREAD_LIT, [0, 0.355, 0.5]).add(chip(0.5, 0.02, 1.16), TREAD_LIT, [-0.5, 0.355, 0]);
  r.add(chip(1.2, 0.36, 0.04), LINING, [0, 0.52, 0.02]).add(chip(0.04, 0.36, 1.2), LINING, [-0.14, 0.52, 0]);
  for (const x of [-0.36, -0.12, 0.12, 0.36]) r.add(chip(0.05, 0.36, 0.03), S.frame, [x, 0.52, 0.05]).add(chip(0.03, 0.36, 0.05), S.frame, [-0.17, 0.52, x]);
  r.on('glow').add(chip(0.7, 0.03, 0.05), T.window, [0, 0.655, 0.6]).add(chip(0.05, 0.03, 0.7), T.window, [-0.6, 0.655, 0]);
  ramp(r.on('rampS'));
  ramp(r.on('rampW').frame([0, 0, 0], -Math.PI / 2));

  // Hall: rounded shoulders between the towers
  r.add(loft([
    [0.63, 1.9, 1.88, 0.3, 0.06, -0.05], [0.68, 2.0, 1.98, 0.3, 0.06, -0.05], [0.73, 2.04, 2.02, 0.3, 0.06, -0.05], [0.94, 2.04, 2.02, 0.3, 0.06, -0.05],
    [1.05, 1.96, 1.97, 0.3, 0.06, -0.035], [1.13, 1.82, 1.87, 0.3, 0.06, -0.015], [1.18, 1.62, 1.74, 0.3, 0.06, 0],
  ]), S.hull);
  r.add(slab(1.56, 0.04, 1.66, 0.28, 0.015), DECK, [0.06, ROOF - 0.01, 0]);

  // South shoulder: lintel with warning strip, lamps and a service panel each side of the hatch
  r.add(block(0.92, 0.11, 0.06, { bevel: 0.02 }), S.gunmetal, [0, 0.7, 0.95]);
  r.add(chip(0.8, 0.05, 0.012), ORANGE, [0, 0.7, 0.984]).add(stripes(0.8, 0.05, 9), T.black, [0, 0.7, 0.992], [Math.PI / 2, 0, 0]);
  for (const s of [1, -1]) {
    r.add(block(0.22, 0.12, 0.03, { bevel: 0.01 }), S.armor, [0.31 * s, 0.86, 0.965]);
    r.on('glow').add(chip(0.1, 0.02, 0.012), T.windowBlue, [0.31 * s, 0.86, 0.985]);
  }
  r.add(block(0.3, 0.14, 0.03, { bevel: 0.01 }), T.mid, [0, 0.86, 0.965]);
  for (const y of [0.82, 0.86, 0.9]) r.add(chip(0.24, 0.014, 0.02), S.gunmetal, [0, y, 0.98]);
  for (const x of [-0.32, 0.32]) {
    r.add(slab(0.3, 0.05, 0.24, 0.03, 0.014), T.pale, [x, 1.07, 0.93], [1.0, 0, 0]);
    r.add(chip(0.1, 0.012, 0.03), S.armor, [x, 1.1, 0.95], [1.0, 0, 0]);
  }
  r.add(slab(0.28, 0.05, 0.24, 0.03, 0.014), S.hull, [0, 1.07, 0.93], [1.0, 0, 0]);
  for (const x of [-0.06, 0, 0.06]) r.add(chip(0.02, 0.012, 0.12), T.black, [x, 1.086, 0.952], [1.0, 0, 0]);
  for (const x of [-0.3, 0.3]) r.add(block(0.1, 0.05, 0.06, { bevel: 0.012 }), S.gunmetal, [x, 0.63, 0.95]).on('glow').add(chip(0.07, 0.02, 0.05), T.window, [x, 0.6, 0.955]);
  // West shoulder: barrel plates, louvres and the same lintel
  const west = r.frame([0, 0, 0], -Math.PI / 2);
  west.add(block(0.92, 0.11, 0.06, { bevel: 0.02 }), S.gunmetal, [0, 0.7, 0.95]);
  west.add(chip(0.8, 0.05, 0.012), ORANGE, [0, 0.7, 0.984]).add(stripes(0.8, 0.05, 9), T.black, [0, 0.7, 0.992], [Math.PI / 2, 0, 0]);
  for (const x of [-0.24, 0.24]) {
    west.add(slab(0.42, 0.045, 0.22, 0.03, 0.014), T.pale, [x, 1.08, 0.885], [0.78, 0, 0]);
    west.add(block(0.42, 0.17, 0.04, { bevel: 0.012 }), T.pale, [x, 0.86, 0.965]);
    for (const i of [-1, 0, 1]) west.add(chip(0.035, 0.09, 0.014), T.black, [x + i * 0.065, 0.86, 0.985]);
    west.add(chip(0.12, 0.012, 0.03), T.mark, [x, 1.115, 0.905], [0.78, 0, 0]);
  }

  // Roof plate with bay number, vent strip and conduits
  r.add(slab(1.0, 0.09, 0.62, 0.12, 0.025), T.pale, [-0.24, ROOF + 0.045, -0.24]);
  r.add(slab(0.5, 0.02, 0.38, 0.08, 0.008), LEG, [-0.14, ROOF + 0.095, -0.24]);
  digits(r, [-0.14, ROOF + 0.11, -0.24], '04', 0.24);
  for (const x of [-0.64, 0.16]) for (const z of [-0.49, 0.01]) r.add(rod(0.02, 0.02, 6), S.gunmetal, [x, ROOF + 0.1, z]);
  r.add(rim(0.2, 0.42, 0.04, 0.035, 0.05, 0.012), ORANGE, [-0.54, ROOF + 0.08, -0.24]);
  r.add(chip(0.14, 0.01, 0.36), T.black, [-0.54, ROOF + 0.094, -0.24]);
  for (let i = 0; i < 6; i++) r.add(chip(0.13, 0.012, 0.035), T.mid, [-0.54, ROOF + 0.11, -0.38 + i * 0.056], [0.5, 0, 0]);
  r.pipe([[-0.74, ROOF + 0.05, 0.12], [-0.74, ROOF + 0.05, -0.5], [-0.66, ROOF + 0.05, -0.58], [0.2, ROOF + 0.05, -0.58], [0.3, ROOF + 0.05, -0.5]], 0.03, S.steel);
  r.pipe([[-0.66, ROOF + 0.05, 0.12], [-0.66, ROOF + 0.06, 0.2], [-0.56, ROOF + 0.04, 0.24]], 0.022, S.brass);
  for (const [x, z] of [[-0.74, -0.2], [-0.3, -0.58]] as const) r.add(block(0.08, 0.05, 0.08, { bevel: 0.012 }), S.gunmetal, [x, ROOF + 0.04, z]);

  // Loose gear on the open deck: relay box and junctions west, spare drums in front of the bridge
  r.add(slab(0.17, 0.11, 0.2, 0.03, 0.015), T.pale, [-0.64, ROOF + 0.06, 0.4]).add(chip(0.1, 0.012, 0.05), S.armor, [-0.64, ROOF + 0.12, 0.44]).add(chip(0.1, 0.012, 0.02), T.windowBlue, [-0.64, ROOF + 0.12, 0.35]);
  r.pipe([[-0.64, ROOF + 0.06, 0.5], [-0.64, ROOF + 0.06, 0.6], [-0.56, ROOF + 0.05, 0.64]], 0.02, S.rubber, 6);
  r.add(slab(0.24, 0.05, 0.2, 0.03, 0.012), S.steel, [0.66, ROOF + 0.03, 0.4]);
  for (const x of [0.61, 0.71]) r.add(cylinder(0.045, 0.045, 0.13, 10), x < 0.65 ? ORANGE : T.pale, [x, ROOF + 0.11, 0.4]);

  // Casting pit over the front opening: two sliding doors over the melt
  r.add(rim(0.98, 0.78, 0.1, 0.12, 0.13, 0.02), T.pale, [0, ROOF - 0.05, PIT_Z]);
  r.add(rim(0.8, 0.6, 0.14, 0.09, 0.2), ORANGE, [0, ROOF - 0.05, PIT_Z]);
  for (const s of [1, -1]) {
    r.add(chip(0.14, 0.012, 0.045), S.armor, [0.2 * s, ROOF + 0.152, PIT_Z + 0.255]).add(chip(0.14, 0.012, 0.045), S.armor, [0.2 * s, ROOF + 0.152, PIT_Z - 0.255]);
    r.add(chip(0.035, 0.03, 0.78), S.steel, [0.435 * s, ROOF + 0.095, PIT_Z]);
    for (const z of [-0.38, 0.38]) r.add(chip(0.07, 0.07, 0.03), S.hazard, [0.435 * s, ROOF + 0.11, PIT_Z + z]);
    const door = r.on(s > 0 ? 'pitE' : 'pitW').frame([0.16 * s, ROOF + 0.05, PIT_Z]);
    door.add(block(0.325, 0.03, 0.44, { bevel: 0.008 }), S.gunmetal);
    door.add(chip(0.035, 0.012, 0.42), ORANGE, [-0.14 * s, 0.018, 0]);
    for (const z of [-0.13, 0, 0.13]) door.add(chip(0.24, 0.014, 0.03), S.steel, [0.02 * s, 0.018, z]);
  }
  r.add(chip(0.64, 0.02, 0.44), T.black, [0, ROOF + 0.005, PIT_Z]);
  r.on('molten').add(chip(0.62, 0.012, 0.42), MOLTEN, [0, ROOF + 0.02, PIT_Z]);
  r.on('molten').add(rim(0.63, 0.43, 0.04, 0.035, 0.012, 0.004), SCORCHED, [0, ROOF + 0.02, PIT_Z]);

  // Gantry crane that rides over the pit
  const crane = r.on('crane').frame([0, ROOF, PIT_Z]);
  for (const s of [1, -1]) {
    crane.add(block(0.085, 0.06, 0.28, { bevel: 0.014 }), S.gunmetal, [0.435 * s, 0.155, 0]);
    for (const z of [-0.09, 0.09]) crane.add(rod(0.032, 0.095, 8), S.steel, [0.435 * s, 0.125, z], [0, 0, Math.PI / 2]);
    for (const z of [1, -1]) crane.add(block(0.045, 0.32, 0.05, { bevel: 0.01 }), ORANGE, [0.435 * s, 0.31, 0.085 * z], [-0.12 * z, 0, 0]);
    crane.add(chip(0.03, 0.03, 0.17), S.gunmetal, [0.435 * s, 0.3, 0]);
    crane.add(block(0.97, 0.075, 0.05, { bevel: 0.012 }), ORANGE, [0, 0.475, 0.075 * s]);
    crane.add(stripes(0.84, 0.055, 9), T.black, [0, 0.475, 0.1015 * s], [(Math.PI / 2) * s, 0, 0]);
    crane.add(block(0.05, 0.1, 0.22, { bevel: 0.012 }), S.gunmetal, [0.48 * s, 0.475, 0]);
  }
  const trolley = r.on('trolley').frame([0, ROOF, PIT_Z]);
  trolley.add(block(0.2, 0.07, 0.24, { bevel: 0.018 }), S.armor, [0, 0.55, 0]).add(chip(0.15, 0.05, 0.1), S.gunmetal, [0, 0.5, 0]);
  trolley.add(cylinder(0.052, 0.052, 0.15, 12), S.steel, [0, 0.62, 0], [0, 0, Math.PI / 2]).add(block(0.06, 0.08, 0.1, { bevel: 0.012 }), S.gunmetal, [0.1, 0.61, 0]);
  const hook = r.on('hook').frame([0, ROOF, PIT_Z]);
  for (const x of [-0.045, 0.045]) hook.add(rod(0.009, 0.28, 5), S.steel, [x, 0.37, 0]);
  hook.add(cylinder(0.05, 0.075, 0.05, 12), S.gunmetal, [0, 0.215, 0]).add(chip(0.12, 0.03, 0.04), ORANGE, [0, 0.245, 0]);
  r.on('billet').add(block(0.2, 0.055, 0.1, { bevel: 0.014 }), MOLTEN, [0, ROOF + 0.165, PIT_Z]);

  // Three drop hammers along the back edge
  for (const [x, head] of [[-0.31, 'hamA'], [0, 'hamB'], [0.31, 'hamC']] as const) {
    const f = r.frame([x, 0, -0.86]);
    f.add(loft([[1.02, 0.27, 0.32, 0.04], [1.32, 0.27, 0.32, 0.04]]), S.hull);
    f.add(slab(0.285, 0.055, 0.335, 0.05, 0.015), ORANGE, [0, 1.345, 0]);
    f.add(slab(0.2, 0.02, 0.25, 0.04, 0.005), T.black, [0, 1.375, 0]).add(chip(0.14, 0.012, 0.16), T.furnace, [0, 1.387, 0]);
    f.add(chip(0.18, 0.04, 0.02), S.gunmetal, [0, 1.25, 0.165]);
    for (const s of [1, -1]) f.add(rod(0.016, 0.34, 6), S.steel, [0.112 * s, 1.54, 0]);
    f.add(block(0.275, 0.05, 0.075, { bevel: 0.012 }), S.steel, [0, 1.71, 0]);
    const h = r.on(head).frame([x, 0, -0.86]);
    h.add(loft([[1.394, 0.15, 0.18, 0.02], [1.41, 0.18, 0.21, 0.03], [1.475, 0.18, 0.21, 0.03], [1.505, 0.13, 0.14, 0.02]]), T.pale);
    h.add(chip(0.26, 0.035, 0.05), S.gunmetal, [0, 1.445, 0]).add(rod(0.03, 0.26, 8), S.steel, [0, 1.62, 0]);
  }

  // Bridge on the east side: split control block, orange collar between the halves
  const deep = 0.64;
  const bz = -0.06;
  const oz = 0.04;
  r.add(plate([[0.34, 1.16], [0.76, 1.16], [0.76, 1.87], [0.52, 1.87], [0.34, 1.68]], deep, 0.03), T.pale, [0, 0, bz]);
  r.add(plate([[0.7, 1.1], [0.95, 1.1], [0.95, 1.7], [0.7, 1.76]], deep - 0.1, 0.01), S.frame, [0, 0, bz]);
  r.add(plate([[0.83, 0.96], [0.92, 0.96], [0.92, 1.74], [0.83, 1.74]], deep + 0.04, 0.02), ORANGE, [0, 0, bz]);
  r.add(plate([[0.92, 0.72], [1.2, 0.72], [1.28, 0.8], [1.28, 1.48], [1.12, 1.68], [0.92, 1.68]], 0.42, 0.03), S.hull, [0, 0, oz]);
  r.add(block(0.2, 0.03, 0.3, { bevel: 0.01 }), S.armor, [1.02, 1.685, oz]);
  r.add(slab(0.26, 0.04, 0.3, 0.04, 0.012), S.armor, [1.205, 1.585, oz], [0, 0, -0.896]);
  const cab = r.frame([0, 0, bz + deep / 2]);
  cab.add(plate([[0.4, 1.28], [0.7, 1.28], [0.7, 1.8], [0.55, 1.8], [0.4, 1.64]], 0.03, 0.01), S.hull, [0, 0, 0.005]);
  cab.add(chip(0.22, 0.05, 0.02), T.black, [0.57, 1.6, 0.022]).on('bridge').add(chip(0.19, 0.028, 0.02), T.window, [0.57, 1.6, 0.027]);
  for (const y of [1.36, 1.41, 1.46]) cab.add(chip(0.2, 0.018, 0.02), S.gunmetal, [0.56, y, 0.02]);
  cab.on('bridge').add(chip(0.025, 0.07, 0.02), LED, [0.795, 1.5, -0.045]);
  cab.add(block(0.2, 0.34, 0.03, { bevel: 0.01 }), T.pale, [1.09, 1.34, -0.015]);
  for (const y of [1.26, 1.32, 1.38, 1.44]) cab.add(chip(0.14, 0.02, 0.016), S.gunmetal, [1.09, y, 0.014]);
  r.add(chip(0.02, 0.05, 0.44), T.black, [0.33, 1.56, bz]).on('bridge').add(chip(0.02, 0.03, 0.4), T.window, [0.326, 1.56, bz]);
  r.add(chip(0.014, 0.2, 0.02), S.gunmetal, [0.334, 1.38, bz]);
  r.add(slab(0.16, 0.03, 0.2, 0.03, 0.01), S.armor, [0.62, 1.88, 0.1]);

  const side = r.frame([1.28, 0, oz], Math.PI / 2);
  side.add(block(0.3, 0.34, 0.03, { bevel: 0.01 }), T.pale, [0, 1.24, 0]).add(chip(0.24, 0.05, 0.012), T.black, [0, 1.34, 0.016]).on('bridge').add(chip(0.2, 0.026, 0.012), T.window, [0, 1.34, 0.02]);
  for (const y of [1.13, 1.18, 1.23]) side.add(chip(0.22, 0.02, 0.016), S.gunmetal, [0, y, 0.014]);
  side.add(block(0.36, 0.05, 0.05, { bevel: 0.012 }), ORANGE, [0, 0.98, 0]).add(block(0.2, 0.1, 0.05, { bevel: 0.014 }), S.steel, [0, 0.88, 0]);
  // Ladder up to the cabin, roof units and twin exhaust pipes behind
  const ladder = r.frame([0.32, 0, bz], -Math.PI / 2);
  for (const x of [0.13, 0.25]) ladder.add(chip(0.016, 0.42, 0.016), S.hazard, [x, 1.46, 0.012]);
  for (let i = 0; i < 6; i++) ladder.add(chip(0.12, 0.012, 0.012), S.hazard, [0.19, 1.28 + i * 0.07, 0.012]);
  r.add(cylinder(0.05, 0.05, 0.05, 10), S.steel, [1.02, 1.72, oz + 0.08]).add(rod(0.036, 0.012, 10), T.black, [1.02, 1.745, oz + 0.08]);

  // Two chimneys in the corner behind the bridge, each with a rain cap that the draught lifts
  r.add(loft([[0.9, 0.52, 0.32, 0.05], [1.32, 0.5, 0.28, 0.05], [1.36, 0.46, 0.25, 0.04]]), S.steel, [1.107, 0, -0.35]);
  const stacks = r.on('stacks');
  for (const [[x, top, z], flap] of [[STACK_A, 'flapA'], [STACK_B, 'flapB']] as const) {
    stacks.add(lathe([[0.122, 1.34], [0.122, 1.4], [0.106, 1.43], [0.1, top - 0.17]], 16, true), T.pale, [x, 0, z]);
    stacks.add(lathe([[0.1, top - 0.17], [0.098, top - 0.06], [0.12, top - 0.04], [0.12, top], [0.092, top], [0.086, top - 0.08]], 16, true), SCORCHED, [x, 0, z]);
    stacks.add(lathe([[0.1, -0.05], [0.111, -0.04], [0.111, 0.04], [0.1, 0.05]], 16, true), S.armor, [x, top - 0.3, z]);
    for (const y of [1.55, top - 0.185]) stacks.add(lathe([[0.1, -0.018], [0.117, -0.014], [0.117, 0.014], [0.1, 0.018]], 16, true), S.gunmetal, [x, y, z]);
    stacks.add(rod(0.089, 0.012, 12), T.furnace, [x, top - 0.05, z]);
    stacks.add(chip(0.06, 0.03, 0.03), S.gunmetal, [x, top + 0.002, z - 0.11]);
    r.on(flap).add(cylinder(0.112, 0.112, 0.018, 14, 0.005), S.gunmetal, [x, top + 0.014, z]).add(chip(0.035, 0.02, 0.12), S.steel, [x, top + 0.026, z - 0.05]);
  }
  stacks.add(chip(0.12, 0.03, 0.03), S.gunmetal, [1.107, 1.55, -0.35]).add(chip(0.12, 0.03, 0.03), S.gunmetal, [1.107, 1.75, -0.35]);
  // Hoses from the towers into the hall
  for (const s of [1, -1]) r.pipe([[0.5 * s, 1.08, 0.86], [0.44 * s, 1.2, 0.86], [0.4 * s, 1.16, 0.86]], 0.024, S.rubber, 6);
  for (const s of [1, -1]) r.pipe([[-0.88, 1.1, 0.5 * s], [-0.88, 1.2, 0.43 * s], [-0.84, 1.12, 0.34 * s]], 0.026, S.brass, 6);

  // Dish and whip antenna on top of it
  r.add(cylinder(0.05, 0.075, 0.1, 10), S.gunmetal, [0.46, 1.83, 0.08], [0, 0, 0.35]);
  const d = r.on('dish').frame([0.46, 0, 0.08]);
  d.add(cylinder(0.035, 0.045, 0.14, 8), S.steel, [0, 1.94, 0]);
  d.add(block(0.09, 0.07, 0.1, { bevel: 0.018 }), S.gunmetal, [0, 2.02, -0.02]);
  dish(d, [0, 2.06, 0.06], 0.21, 0.62, T.pale, 16);
  r.add(cylinder(0.05, 0.065, 0.08, 10), S.gunmetal, [0.64, 1.9, -0.2]);
  r.add(rod(0.028, 0.2, 6, 0.022), S.gunmetal, [0.64, 2.02, -0.2]).add(rod(0.016, 0.26, 6, 0.012), S.steel, [0.64, 2.24, -0.2]);
  r.add(cylinder(0.026, 0.026, 0.04, 8), T.pale, [0.64, 2.13, -0.2]);
  // Warning lights sink into their sockets to go out
  for (const [x, y, z] of [[0.64, 2.38, -0.2], [0.72, 1.89, 0.2], [-1.2, 1.41, 0.58], [1.2, 1.41, 0.58], [-1.2, 1.41, -0.58]] as const) {
    r.add(rod(0.026, 0.045, 8), S.gunmetal, [x, y, z]);
    r.on('lamps').add(rod(0.019, 0.04, 8, 0.014), S.lightRed, [x, y + 0.035, z]);
  }

  // East side: dock that meets the add-on's coupler, wall vents and plumbing
  r.add(block(0.4, 0.58, 0.74, { bevel: 0.04 }), S.gunmetal, [1.2, 0.33, 0.5]);
  r.add(block(0.08, 0.54, 0.78, { bevel: 0.025 }), S.steel, [1.42, 0.33, 0.5]).add(chip(0.02, 0.34, 0.56), S.hazard, [1.46, 0.33, 0.5]).add(chip(0.02, 0.27, 0.48), T.black, [1.465, 0.33, 0.5]);
  r.add(block(0.5, 0.6, 0.9, { bevel: 0.04 }), S.gunmetal, [0.86, 0.36, -0.12]);
  vent(r, [1.12, 0.42, -0.24], 0.4, 0.3, 5, [Math.PI / 2, Math.PI / 2, 0]);
  r.pipe([[1.12, 0.2, -0.46], [1.24, 0.3, -0.46], [1.24, 0.7, -0.42], [1.16, 0.86, -0.36]], 0.04, S.brass);
  // North side: closed wall with louvres, tank and pipes
  r.add(block(1.1, 0.62, 0.4, { bevel: 0.04 }), S.gunmetal, [0, 0.36, -0.86]);
  vent(r, [-0.18, 0.42, -1.07], 0.5, 0.34, 6, [Math.PI / 2, Math.PI, 0]);
  r.add(cylinder(0.13, 0.13, 0.5, 14, 0.04), S.hull, [0.32, 0.36, -1.14]).add(cylinder(0.14, 0.14, 0.05, 14), ORANGE, [0.32, 0.46, -1.14]).add(cylinder(0.14, 0.14, 0.04, 14), S.steel, [0.32, 0.22, -1.14]);
  r.pipe([[0.32, 0.6, -1.14], [0.32, 0.74, -1.14], [0.32, 0.82, -1.04]], 0.04, S.brass);
  r.add(block(0.5, 0.18, 0.05, { bevel: 0.015 }), S.armor, [-0.18, 0.86, -1.06]);

  // Heat exchanger on the south-west leg
  const hx = r.on('legs').frame([-1.235, 0.34, 0.93], -Math.PI / 2);
  hx.add(block(0.42, 0.36, 0.26, { bevel: 0.035, taper: [0.94, 0.85] }), S.steel, [0, 0, 0.02]);
  hx.add(lathe([[0.115, -0.01], [0.15, -0.01], [0.15, 0.025], [0.115, 0.025]], 18, true), S.gunmetal, [0, 0, 0.145], [Math.PI / 2, 0, 0]);
  hx.add(rod(0.12, 0.01, 16), T.black, [0, 0, 0.145], [Math.PI / 2, 0, 0]);
  for (const x of [-0.17, 0.17]) for (const y of [-0.13, 0.13]) stud(hx, [x, y, 0.15], 0.016);
  radial(5, 0, (a) => hx.add(chip(0.045, 0.1, 0.008), T.pale, [Math.sin(a) * 0.06, Math.cos(a) * 0.06, 0.157], [0, 0.4, -a]));

  // Half-built tank. It rests out on the ramp, where its baked shading fits, and is drawn back inside while idle
  const car = r.on('hull').frame([0, 0, TANK_Z]);
  // Ladder frame, seen until the casing is on
  for (const x of [-0.1, 0.1]) car.add(block(0.035, 0.04, 0.54, { bevel: 0.008 }), S.gunmetal, [x, 0.47, 0]);
  for (const z of [-0.22, -0.08, 0.06, 0.2]) car.add(block(0.3, 0.03, 0.035, { bevel: 0.006 }), ORANGE, [0, 0.475, z]);
  car.on('casing').add(block(0.34, 0.11, 0.56, { bevel: 0.03, taper: [0.85, 0.78] }), PRIMER, [0, 0.51, 0]);
  car.add(block(0.115, 0.13, 0.64, { bevel: 0.04 }), S.gunmetal, [0.2, 0.435, 0], [0, 0, 0], true);
  car.on('casing').add(block(0.12, 0.03, 0.5, { bevel: 0.01 }), PRIMER, [0.2, 0.51, 0], [0, 0, 0], true);
  for (const z of [-0.2, 0, 0.2]) car.add(rod(0.045, 0.125, 8), S.steel, [0.2, 0.43, z], [0, 0, Math.PI / 2], true);
  car.on('turret').add(block(0.2, 0.075, 0.22, { bevel: 0.025, taper: [0.8, 0.8] }), S.armor, [0, 0.595, -0.06]);
  car.on('turret').add(rod(0.022, 0.32, 8), T.pale, [0, 0.6, 0.18], [Math.PI / 2, 0, 0]).add(rod(0.03, 0.06, 8), S.steel, [0, 0.6, 0.33], [Math.PI / 2, 0, 0]);
  for (const x of [-0.1, 0.1]) car.on('lit').add(chip(0.06, 0.026, 0.014), BEAM, [x, 0.51, 0.268]);
  car.on('lit').add(chip(0.05, 0.014, 0.05), S.lightRed, [-0.05, 0.64, -0.1]);
  // Firelight in the front opening, spread by `spill` as the line starts up
  const spill = r.on('spill');
  spill.add(chip(1.0, 0.27, 0.01), MOLTEN, [0, 0.5, 0.07]);
  for (const [u, k] of [[0.11, 0.55], [0.37, 0.52]] as const) {
    const h = 0.0545;
    r.on('tread').add(chip(k, 0.006, 0.17), u < 0.2 ? FIRELIT : tint(FIRELIT, 0xe08a48, { glow: 0.25 }), [0, 0.355 - 0.32 * u + h * Math.cos(RAMP_TILT), 0.74 + 0.72 * u + h * Math.sin(RAMP_TILT)], [RAMP_TILT, 0, 0]);
  }
  // Welding arms folded under the lintel
  const arms = r.on('arms');
  for (const s of [1, -1]) {
    arms.add(block(0.09, 0.08, 0.09, { bevel: 0.02 }), S.gunmetal, [0.33 * s, 0.68, 0.95]);
    arms.add(block(0.045, 0.2, 0.055, { bevel: 0.012 }), ORANGE, [0.29 * s, 0.61, 0.97], [0, 0, -0.45 * s]);
    arms.add(rod(0.014, 0.11, 6), S.steel, [0.21 * s, 0.53, 0.97], [0, 0, -0.9 * s]);
    r.on('weld').add(lathe([[0, 0.47], [0.018, 0.5], [0.036, 0.512], [0.018, 0.524], [0, 0.565]], 5), T.weld, [0.16 * s, 0, 0.98]);
  }

  return b.build({
    height: 2.3, radius: 1.62,
    exhausts: [{ part: 'stacks', at: [STACK_A[0], STACK_A[1] + 0.05, STACK_A[2]] }, { part: 'stacks', at: [STACK_B[0], STACK_B[1] + 0.05, STACK_B[2]] }],
    welds: [{ part: 'weld', at: [0, 0.56, 0.96] }],
  }, animate);
}

const frac = (v: number): number => v - Math.floor(v);
/** 0 before `from`, 1 after `to`, eased between. */
const ramped = (v: number, from: number, to: number): number => smooth((v - from) / (to - from));

/** Lift of a drop hammer `u` turns into its beat: hoisted slowly, held, let fall, one small bounce. */
function hammer(u: number): number {
  if (u < 0.62) return ramped(u, 0.12, 0.55);
  if (u < 0.7) return 1 - ((u - 0.62) / 0.08) ** 2;
  return u < 0.8 ? 0.12 * Math.sin(((u - 0.7) / 0.1) * Math.PI) : 0;
}

/** Louvres clap open one corner after the other. */
function louvre(time: number, phase: number): number {
  const u = frac(time * 0.42 + phase);
  return 0.1 + 0.5 * smooth(u * 9) * (1 - smooth((u - 0.3) * 4));
}

/** The tank moves this far down the ramp while it is being built. */
const CREEP = 0.3;
/** Seconds a finished tank takes to roll out of sight. */
const DEPARTURE = 0.5;

/** A piece of the tank is lowered into its place and grows to full size on the way. */
function fit(part: PartPose, share: number): void {
  const u = smooth(share);
  part.y = 0.14 * (1 - u);
  part.sx = part.sy = part.sz = Math.max(0.001, u);
}

/** Seconds in which the crane takes one billet from the melt to the front and comes back. */
const HAUL = 6;

function animate(p: Poses, s: AnimState): void {
  const w = s.busy;
  const time = s.time;
  const built = s.build;
  // Damage shows below half health, more and more
  const hurt = clamp01((0.5 - s.health) / 0.45);

  p.clawNW.rz = w * louvre(time, 0) + hurt * 0.35;
  p.clawSW.rz = w * louvre(time, 0.25);
  p.clawSE.rz = -w * louvre(time, 0.5);
  p.clawNE.rz = -w * louvre(time, 0.75);
  // The extra turns wrap at a quarter, the symmetry of the fans, so that the speed can change at any time
  p.fanW.ry = time * 1.1 + w * ((time * 13) % (Math.PI / 2));
  p.fanE.ry = -time * 0.7 - w * (1 - hurt * 0.8) * ((time * 13) % (Math.PI / 2));

  // Pit doors part over the melt
  p.pitE.x = 0.31 * w;
  p.pitW.x = -0.31 * w;
  p.molten.y = -0.03 + 0.03 * w;

  // Crane. Idle: parked at the back, now and then it moves over. Busy: billet after billet.
  const rest = frac(time / 11 + s.seed);
  const stroll = ramped(rest, 0.1, 0.24) - ramped(rest, 0.6, 0.74);
  const u = frac(time / HAUL + s.seed);
  const run = ramped(u, 0.32, 0.5) - ramped(u, 0.72, 0.92);
  const lowered = ramped(u, 0, 0.1) - ramped(u, 0.18, 0.3) + ramped(u, 0.5, 0.58) - ramped(u, 0.64, 0.72);
  const still = 1 - w;
  p.crane.z = still * (-0.24 + 0.28 * stroll) + w * (0.4 * run - 0.13);
  p.trolley.x = still * (-0.24 + 0.44 * stroll) + w * 0.14 * Math.sin(run * 3.1);
  // The load swings after the crane has stopped
  p.hook.rx = w * 0.16 * Math.sin((u - 0.5) * 38) * clamp01(1 - Math.abs(u - 0.56) * 7) + 0.02 * Math.sin(time * 1.3);
  p.hook.y = still * 0.15 + w * (0.15 - 0.2 * lowered);
  const loaded = w * (u > 0.12 && u < 0.6 ? 1 : 0.001) + 0.0005;
  p.billet.sx = p.billet.sy = p.billet.sz = loaded;

  // Hammers: two light blows and a heavy one
  const beat = time * 0.8;
  p.hamA.y = w * 0.13 * hammer(frac(beat));
  p.hamB.y = w * 0.13 * hammer(frac(beat - 0.18));
  p.hamC.y = w * 0.2 * hammer(frac(beat - 0.42));

  // The draught lifts the rain caps of the chimneys
  p.flapA.rx = -0.16 - 0.07 * Math.sin(time * 2.1) - w * (0.75 + 0.16 * Math.sin(time * 17) * Math.sin(time * 5.3));
  p.flapB.rx = -0.1 - 0.06 * Math.sin(time * 1.7 + 2) - w * (0.8 + 0.16 * Math.sin(time * 19 + 1) * Math.sin(time * 4.7));
  p.stacks.rz = -0.1 * hurt;
  p.dish.ry = -0.35 + Math.sin(time * 0.37 + s.seed * 6) * 0.8 * (1 - hurt);
  p.dish.rx = hurt * 0.5;
  p.lamps.y = blink(time, 2.2, 0.4, s.seed) ? 0 : -0.045;

  // The tank creeps down the ramp under the welders. When it is done the ramp drops and it rolls off; the next one comes out of the hall
  const jacked = JACKED * w * (1 - smooth(s.open * 2));
  const since = s.sinceOpen;
  const leaving = since < DEPARTURE;
  const off = smooth(s.open);
  const out = leaving ? 1 : w;
  const way = clamp01((since - 0.06) / (DEPARTURE - 0.06));
  // Distance down the ramp: the further the work has come, the further out it stands
  const roll = leaving ? CREEP + (1.25 - CREEP) * way * (0.35 + 0.65 * way) : CREEP * w * smooth(s.progress);
  const slope = clamp01((0.72 - roll) / 0.3);
  p.hull.z = (out - 1) * 0.5 + roll + out * 0.03 * Math.sin(time * 0.7) - (leaving ? 0 : 0.62 * (1 - smooth((since - 0.7) / 0.9)));
  p.hull.y = out * (-0.02 + 0.003 * Math.sin(time * 31)) - Math.min(0.32, roll * Math.tan(RAMP_TILT - jacked)) + jacked * 0.35;
  p.hull.rx = (out * 0.3 + (RAMP_TILT - 0.3) * clamp01(roll * 4)) * slope - jacked * (0.6 + 0.4 * clamp01(roll * 4));
  // Past the ramp it is the real tank's turn
  p.hull.sx = p.hull.sy = p.hull.sz = Math.max(0.001, leaving ? 1 - smooth((way - 0.7) / 0.3) : since < 0.7 ? 0 : 1);
  // It grows with the work: frame on tracks, casing, turret, lamps
  const done = leaving ? 1 : s.progress;
  fit(p.casing, (done - 0.2) / 0.12);
  fit(p.turret, (done - 0.55) / 0.12);
  fit(p.lit, (done - 0.88) / 0.04);
  const reach = w * (1 - off);
  p.arms.y = 0.06 - reach * (0.06 + 0.015 * Math.sin(time * 2.9));
  p.arms.z = 0.05 * w * Math.sin(time * 1.1);
  p.weld.z = p.arms.z;
  p.weld.sx = p.weld.sy = p.weld.sz = 0.001 + reach * (Math.sin(time * 47) * Math.sin(time * 6.1) > 0 ? 1.1 : 0.15);
  p.spill.sx = 0.001 + w;
  p.spill.sy = p.spill.sz = w > 0.01 ? 1 : 0.001;
  p.tread.sx = p.spill.sx;
  p.tread.sy = p.tread.sz = p.spill.sy;
  // Windows go dark by drawing back into the walls
  const dark = s.death > 0 || (built < 1 && built < 0.95);
  p.glow.sx = p.glow.sz = p.glowLow.sx = p.glowLow.sz = dark ? 0.95 : 1;
  p.bridge.sx = p.bridge.sz = dark ? 0.93 : 1;

  // Flight. Springs give under the weight as the legs touch down or push off; no other building rolls this much.
  const air = s.alt;
  const squat = air < 0.16 ? -0.075 * Math.sin((air / 0.16) * Math.PI) : 0;
  const up = ramped(air, 0.14, 1);
  p.body.y = 1.7 * up + squat + up * 0.05 * Math.sin(time * 0.9);
  p.body.rz = up * 0.045 * Math.sin(time * 0.8);
  p.body.rx = up * (0.035 * Math.sin(time * 0.63 + 1) + s.move * 0.09);
  p.legs.y = 0.46 * ramped(air, 0.4, 0.85) - squat;
  const burn = ramped(air, 0.02, 0.14);
  p.flames.y = -0.5 * burn;
  p.flames.sy = 1 + burn * (1.1 + 0.2 * Math.sin(time * 41) * Math.sin(time * 13));
  // Ramps swing up to take off, and hang closed while the building is young
  const shut = Math.max(ramped(air, 0.02, 0.3), 1 - ramped(built, 0.5, 0.64)) * (Math.PI / 2 + RAMP_TILT);
  p.rampS.rx = -Math.max(shut, jacked);
  p.rampW.rz = -shut;

  if (built < 1) {
    // Overhanging pieces wait until what carries them is there
    p.crane.sx = p.crane.sy = p.crane.sz = 0.001 + ramped(built, 0.72, 0.8);
    p.dish.sx = p.dish.sy = p.dish.sz = 0.001 + ramped(built, 0.9, 0.96);
  }
  if (s.death > 0) {
    const q = s.death * s.death;
    p.body.y -= 0.42 * q;
    p.legs.y += 0.36 * q;
    p.body.rz += 0.09 * q;
    p.body.rx -= 0.05 * q;
    p.stacks.rz = -1.25 * q;
    p.crane.rz = 0.35 * q;
    p.crane.y = -0.12 * q;
    p.dish.rx = 1.3 * q;
  }
}
