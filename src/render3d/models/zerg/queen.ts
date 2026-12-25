import { CatmullRomCurve3, Vector3 } from 'three';
import {
  ball, blendAll, blow, chain, clamp01, coil, ellipsoid, footAhead, footLift, limb, mirrorX, ModelBuilder, noise3, S, sculpt, smooth, sphere, tint,
  type AnimState, type Model, type Poses, type Sdf, type Surface, type Vec3,
} from '../../kit';
import { burrow, mix, segmented, tube } from './anatomy';
import { bladeSection, brokenGround, horned, loft, plateOf, polished } from './carapace';
import { carry, plant, plantedLeg, type PlantedLeg } from './plantedLeg';
import { bubble, web } from './queenParts';

const FLESH = tint(S.flesh, 0x57304a, { rough: 0.46 });
const FLESH_DARK = tint(S.fleshDark, 0x2f1b2e);
const FLESH_LIGHT = tint(S.fleshPale, 0x966076);
const SHELL = tint(S.chitin, 0x684529, { rough: 0.5 });
const SHELL_DARK = tint(S.chitin, 0x3b2619, { rough: 0.5 });
const SHELL_LIGHT = tint(S.chitin, 0xa87c46, { rough: 0.46 });
const HORN = tint(S.chitin, 0xd2b27c, { rough: 0.42 });
const IVORY = tint(S.bone, 0xe8d9b4, { rough: 0.28 });
/** Limbs are darker than the body, so that crown, back and eggs are seen first. */
const LEG = tint(S.chitin, 0x3d2a24, { rough: 0.46 });
const LEG_DARK = tint(S.chitin, 0x21171a, { rough: 0.5 });
const LEG_LIGHT = tint(S.chitin, 0x5e4233, { rough: 0.44 });
const LEG_RIM = tint(S.chitin, 0x856848, { rough: 0.42 });
const KNUCKLE = tint(S.bone, 0x6a4a2e, { rough: 0.38 });
/** The owner's colour: crown, back and the skirt between the legs. */
const ROYAL = tint(S.chitinTeam, 0x8a5274, { team: 0.85, rough: 0.44 });
const ROYAL_DARK = tint(S.chitinTeam, 0x43263a, { team: 0.7, rough: 0.5 });
/** The crown is the largest face of her: stretched thin, so the owner's colour is brightest there. */
const CROWN = tint(S.chitinTeam, 0xb0707a, { team: 0.92, rough: 0.42 });
const WEB = tint(S.membrane, 0x4e2440, { team: 0.3 });
const WEB_DARK = tint(S.membrane, 0x2a1424, { team: 0.15 });
const SAC_RIM = tint(S.acid, 0x17400f, { glow: 0.03 });
const SAC = tint(S.acid, 0x34b41c, { glow: 0.3 });
const SAC_CROWN = tint(S.acid, 0x86f238, { glow: 0.6 });
const EYE = tint(S.eye, 0xb8f424, { glow: 1.6 });

/** Pelvis, which carries every leg. */
const BODY: Vec3 = [0, 0.54, 0.05];
/** Pouch under the jaw. */
const GLAND: Vec3 = [0, 0.86, 0.74];
/** Middle of the brow, from which the crown fans out. */
const BROW: Vec3 = [0, 1.03, 0.62];
/** Points of the crown, the angle between two of them, and how far the shield runs round the head. */
const POINTS = 7;
const GAP = 0.6;
const SPREAD = 2.0;
/** Ground covered in one full cycle of the gait, and the share of it each foot stands. */
const STRIDE = 1.0;
const STANCE = 0.62;
type Place = 'F' | 'M' | 'B';
/** Hip x and z, heading, knee and foot as [distance from the hip, height], thickness. */
const PLACES: Readonly<Record<Place, readonly [number, number, number, readonly [number, number], number, number]>> = {
  F: [0.13, 0.26, 0.56, [0.38, 0.7], 0.75, 1.12],
  M: [0.17, 0.08, 1.45, [0.4, 0.66], 0.74, 1],
  B: [0.16, -0.1, 2.2, [0.42, 0.62], 0.77, 0.92],
};
interface Leg { upper: string; lower: string; place: Place; side: 1 | -1; offset: number; thick: number; knee: Vec3; leg: PlantedLeg }
/** Three feet always stand; within a side the step runs from back to front. */
const LEGS: ReadonlyArray<Leg> = ([
  ['F', 1, 0], ['M', 1, 0.5], ['B', 1, 0.1], ['F', -1, 0.5], ['M', -1, 0], ['B', -1, 0.6],
] as const).map(([place, side, offset]) => {
  const [x, z, yaw, knee, foot, thick] = PLACES[place];
  const hip: Vec3 = [x * side, 0.5, z];
  const tag = place + (side > 0 ? 'L' : 'R');
  return {
    upper: `leg${tag}`, lower: `foot${tag}`, place, side, offset, thick,
    knee: [hip[0] + Math.sin(yaw) * knee[0] * side, knee[1], z + Math.cos(yaw) * knee[0]],
    leg: plantedLeg(hip, yaw * side, knee, [foot, 0]),
  };
});
const legOf = (side: 1 | -1, place: Place): Leg => LEGS.find((l) => l.side === side && l.place === place)!;

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lift = (v: Vec3, y: number): Vec3 => [v[0], v[1] + y, v[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Relief only near the skin, where it matters. */
const nearSkin = (sdf: Sdf, f: Sdf): Sdf => (x, y, z) => {
  const d = sdf(x, y, z);
  return Math.abs(d) > 0.08 ? d : d - f(x, y, z);
};

/** Two pointed, keeled greaves over a limb, the near one lying on the far one. The sinew shows between and below them. */
function armour(b: ModelBuilder, part: string, points: ReadonlyArray<Vec3>, radius: number, up: Vec3): void {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const upward = new Vector3(...up);
  for (const [from, to, size] of [[0.4, 0.98, 0.88], [0, 0.52, 1.06]] as const) {
    b.addSculpt(part, plateOf({
      grid: [6, 3], thickness: 0.018, rim: LEG_RIM, flush: true,
      at: (u, v) => {
        const a = Math.abs(u);
        // The middle runs out into a point, the flanks hang back
        const f = Math.max(0, Math.min(1, from + (to - from) * (v * (0.8 + 0.34 * (1 - a)))));
        const c = curve.getPoint(f);
        const t = curve.getTangent(f);
        const n = upward.clone().addScaledVector(t, -t.dot(upward)).normalize();
        const side = t.clone().cross(n);
        const r = radius * size * (0.6 + 0.47 * Math.sin(Math.max(0, v) * 2.2) + 0.08 * v * v);
        const x = Math.sin(u * 1.75) * r * 0.92;
        const y = (Math.cos(u * 1.75) + (a < 0.05 ? 0.24 : 0)) * r;
        return [c.x + n.x * y + side.x * x, c.y + n.y * y + side.y * x, c.z + n.z * y + side.z * x];
      },
      paint: (u, v) => {
        const a = Math.abs(u);
        const flank = mix(LEG_DARK, LEG, v * 1.7 + 0.05 - Math.max(0, a - 0.4) * 0.5);
        return v > 0.9 ? mix(LEG_LIGHT, LEG_RIM, 1 - a) : mix(flank, LEG_LIGHT, a < 0.05 ? 0.35 + v * 0.65 : 0);
      },
    }));
  }
}

/** Curved claw with a keen inner edge, dark at the root. */
function talon(b: ModelBuilder, part: string, points: ReadonlyArray<Vec3>, radius: number, up: Vec3, steps = 9): void {
  const end = points[points.length - 1];
  const run: Vec3 = [end[0] - points[0][0], end[1] - points[0][1], end[2] - points[0][2]];
  b.addSculpt(part, loft(points, [radius * 0.6, radius, radius * 0.78, radius * 0.45, 0.0015],
    (t, a) => mix(mix(polished(SHELL_DARK), KNUCKLE, t * 4), IVORY, t * 1.9 - 0.55 - Math.cos(a) * 0.25), {
      segments: 8, steps, side: cross(up, run), section: bladeSection(0.72, 1.3),
    }));
}

/** Face, tending arms and spine limbs are drawn about points of their own and set where they belong here. */
const faceAt = ([x, y, z]: Vec3): Vec3 => [x * 1.25, 0.925 + (y - 1.13) * 1.25, 0.97 + (z - 0.6) * 1.25];
const armAt = (side: number, x: number, y: number, z: number): Vec3 => [x * side, y - 0.15, z + 0.12];
const wingAt = (side: number, x: number, y: number, z: number): Vec3 => [(0.1 + (x - 0.09) * WING) * side, 0.82 + (y - 0.98) * WING, 0.12 + (z - 0.17) * WING];
const WING = 0.86;

/** Brood mother: one line from a great crowned head over a narrow waist to an abdomen heavy with eggs, on six dark legs, with two arching spine limbs. */
export function queen(): Model {
  const b = new ModelBuilder();
  b.part('body', BODY)
    .part('abdomen', [0, 0.62, -0.14], 'body')
    .part('abdomenEnd', [0, 0.7, -0.52], 'abdomen')
    .part('sacsA', [0, 0.64, -0.3], 'abdomen')
    .part('sacsB', [0, 0.68, -0.7], 'abdomenEnd')
    .part('torso', [0, 0.6, 0.2], 'body')
    .part('head', [0, 1.0, 0.44], 'torso')
    .part('jaw', faceAt([0, 1.13, 0.42]), 'head')
    .part('cords', [0, 1.2, 0.12], 'head')
    .part('gland', GLAND, 'head');
  for (const side of [1, -1] as const) {
    const tag = side > 0 ? 'L' : 'R';
    b.part(`arm${tag}`, armAt(side, 0.11, 0.97, 0.3), 'torso')
      .part(`clasp${tag}`, [0.12 * side, 0.56, 0.28], 'body')
      .part(`wing${tag}`, wingAt(side, 0.09, 0.98, 0.17), 'torso')
      .part(`wingMid${tag}`, wingAt(side, 0.46, 1.52, -0.22), `wing${tag}`)
      .part(`wingEnd${tag}`, wingAt(side, 0.92, 1.64, 0.02), `wingMid${tag}`);
  }
  brokenGround(b, 0.62, 0.13, 8);
  for (const leg of LEGS) buildLeg(b, leg);
  buildSkirt(b);
  buildAbdomen(b);
  buildTorso(b);
  buildHead(b);
  for (const side of [1, -1] as const) buildLimbs(b, side);

  return b.build({
    height: 1.6, radius: 0.85,
    // Where the claw tips are when the throw ends, whatever moment of the swing the spines are launched at
    muzzles: [{ part: 'body', at: [0.32, 0.95, 1.17] }, { part: 'body', at: [-0.32, 0.95, 1.17] }],
  }, animate);
}

function buildLeg(b: ModelBuilder, { upper, lower, knee, thick: k, leg }: Leg): void {
  const { hip, foot } = leg;
  const out: Vec3 = [Math.sin(leg.yaw), 0, Math.cos(leg.yaw)];
  const along = (from: Vec3, to: Vec3, t: number, push = 0, rise = 0): Vec3 => {
    const p = lerp3(from, to, t);
    return [p[0] + out[0] * push, p[1] + rise, p[2] + out[2] * push];
  };
  b.part(upper, hip, 'body').part(lower, knee, upper);
  // Sinew runs through the whole limb and shows at the joints
  b.addSculpt(upper, tube([hip, along(hip, knee, 0.5, 0, 0.02), knee], [0.085 * k, 0.068 * k, 0.046 * k], FLESH, { segments: 6, steps: 4 }));
  armour(b, upper, [along(hip, knee, 0.08), along(hip, knee, 0.5, 0, 0.045), along(hip, knee, 0.94, 0, 0.012)], 0.1 * k, [0, 1, 0]);
  b.addSculpt(upper, horned([along(hip, knee, 0.82, 0, 0.05), along(hip, knee, 1, 0.01, 0.12), along(hip, knee, 1, 0.07, 0.22 * k)], 0.042 * k, LEG, HORN, { segments: 6, steps: 5 }));
  const shin = along(knee, foot, 0.34, 0.09, 0.02);
  const ankle = along(knee, foot, 0.68, 0.075, 0.015);
  b.addSculpt(lower, tube([along(knee, foot, 0, 0, 0.01), shin, ankle, along(knee, foot, 0.78, 0.05)], [0.05 * k, 0.062 * k, 0.04 * k, 0.028 * k], FLESH, { segments: 6, steps: 5 }));
  const face: Vec3 = [out[0], 0.6, out[2]];
  armour(b, lower, [along(knee, foot, 0.04, 0.014), shin, along(knee, foot, 0.63, 0.078, 0.012)], 0.098 * k, face);
  talon(b, lower, [along(knee, foot, 0.68, 0.07, 0.01), along(knee, foot, 0.85, 0.056), foot], 0.056 * k, face, 7);
}

/** Webs of skin between neighbouring thighs, and from the last pair to the abdomen. */
function buildSkirt(b: ModelBuilder): void {
  const paint = (u: number, v: number): Surface => {
    const vein = Math.abs(Math.sin(u * Math.PI * 4 + 0.4)) > 0.96 ? 0.6 : 0;
    return mix(WEB, WEB_DARK, Math.max(0.7 - v * 2.2, vein, (v - 0.88) * 7));
  };
  for (const side of [1, -1] as const) {
    const line = (place: Place): Vec3[] => {
      const { leg, knee } = legOf(side, place);
      return [lift(leg.hip, -0.02), lift(lerp3(leg.hip, knee, 0.5), -0.02), lift(knee, -0.03), [knee[0] + Math.sin(leg.yaw) * 0.05, knee[1] - 0.09, knee[2] + Math.cos(leg.yaw) * 0.05]];
    };
    for (const [from, to] of [['F', 'M'], ['M', 'B']] as const) {
      const yawA = Math.abs(legOf(side, from).leg.yaw);
      const yawB = Math.abs(legOf(side, to).leg.yaw);
      b.addSculpt(legOf(side, from).upper, web(line(from), line(to), 0.06, 0.2, paint), {}, {
        skin: { part: legOf(side, to).upper, weight: (x, _y, z) => smooth((Math.atan2(Math.abs(x), z - 0.05) - yawA) / (yawB - yawA)) },
      });
    }
    b.addSculpt(legOf(side, 'B').upper, web(line('B'), [[side * 0.13, 0.5, -0.2], [side * 0.18, 0.54, -0.4], [side * 0.18, 0.58, -0.62], [side * 0.15, 0.6, -0.76]], 0.05, 0.24, paint), {}, {
      skin: { part: 'abdomen', weight: (x, _y, z) => smooth(1.25 - (Math.abs(x) - 0.12) / 0.3 - (z + 0.3) * 0.3) },
    });
  }
}

/** Egg sacs of one side: angle above the flank, z, radius. */
const SACS = [[0.5, -0.2, 0.078], [0.5, -0.4, 0.118], [0.48, -0.645, 0.13], [0.55, -0.855, 0.088]] as const;

function buildAbdomen(b: ModelBuilder): void {
  const centreAt = (z: number): number => 0.6 + 0.12 * smooth((-z - 0.04) / 0.8);
  const body = blendAll(0.1,
    ellipsoid(0, 0.54, 0.1, 0.19, 0.13, 0.25),
    chain([[0, 0.58, -0.04], [0, 0.65, -0.26], [0, 0.69, -0.52], [0, 0.71, -0.76], [0, 0.73, -0.93]], [0.12, 0.19, 0.215, 0.18, 0.11], 0.1),
    mirrorX(ball(0.13, 0.5, 0.24, 0.08)), mirrorX(ball(0.16, 0.49, 0.08, 0.08)), mirrorX(ball(0.15, 0.49, -0.1, 0.08)));
  /** Distance from the axis to the skin at `angle` above the flank. */
  const girth = (angle: number, z: number): number => {
    let d = 0.08;
    for (let i = 0; i < 12; i++) d -= body(Math.cos(angle) * d, centreAt(z) + Math.sin(angle) * d, z);
    return d;
  };
  const sacs = SACS.map(([angle, z, r]) => {
    const ring = girth(angle, z);
    return { at: [Math.cos(angle) * ring, centreAt(z) + Math.sin(angle) * ring, z] as Vec3, r, out: [Math.cos(angle), Math.sin(angle), 0] as Vec3 };
  });
  const toSac = (x: number, y: number, z: number): number => {
    let nearest = 9;
    for (const s of sacs) nearest = Math.min(nearest, Math.hypot(Math.abs(x) - s.at[0], y - s.at[1], z - s.at[2]) / s.r);
    return nearest;
  };
  // Swollen lips around the sacs, slack folds on the belly
  const relief = (x: number, y: number, z: number): number => {
    const d = toSac(x, y, z);
    return 0.022 * Math.exp(-(((d - 1.14) / 0.2) ** 2)) - 0.014 * smooth((1 - d) * 4) + (y < 0.62 && z < -0.1 ? Math.abs(Math.sin(z * 19)) * 0.012 : 0) + noise3(x * 9, y * 9, z * 9) * 0.006;
  };
  segmented(b, ['body', 'abdomen', 'abdomenEnd'], [-0.14, -0.52], nearSkin(body, relief), {
    min: [-0.31, 0.32, -1.08], max: [0.31, 1.0, 0.42], cell: 0.044,
    paint: (x, y, z) => {
      const base = mix(mix(FLESH, FLESH_DARK, (y - 0.74) * 5 + noise3(x * 6, y * 6, z * 6) * 0.3), FLESH_LIGHT, (0.58 - y) * 5);
      const d = toSac(x, y, z);
      return d < 0.95 ? mix(base, FLESH_DARK, 0.8) : mix(base, FLESH_LIGHT, 0.85 - Math.abs(d - 1.15) * 2.4);
    },
  });
  sacs.forEach((s, i) => {
    b.addSculpt(i < 2 ? 'sacsA' : 'sacsB', bubble([s.at[0] - s.out[0] * 0.006, s.at[1] - s.out[1] * 0.006, s.at[2]], s.out, [0, 0, 1], [s.r * 1.04, s.r * 0.98, s.r * 0.66],
      (t) => (t < 0.4 ? mix(SAC_RIM, SAC, t * 2.5) : mix(SAC, SAC_CROWN, (t - 0.4) * 1.7)), 12, 5), {}, { mirror: true });
  });
  // Three broad plates down the back, a horn on each
  for (const [part, z, w, length, pitch] of [['abdomenEnd', -0.69, 0.145, 0.27, -0.08], ['abdomen', -0.43, 0.165, 0.29, -0.02], ['abdomen', -0.17, 0.15, 0.27, -0.24]] as const) {
    const y = centreAt(z) + girth(Math.PI / 2, z) + 0.012;
    b.addSculpt(part, plateOf({
      grid: [12, 6], thickness: 0.022, rim: HORN,
      at: (u, v) => {
        const half = w * (0.82 + 0.3 * Math.sin(v * Math.PI * 0.75));
        return [half * Math.sin(u * 1.2) / 0.93, w * 0.62 * (Math.cos(u * 1.2) - 0.7) + v * v * 0.05, -v * length * (1 + 0.22 * (1 - Math.abs(u)))];
      },
      relief: (u, v) => 0.014 * Math.exp(-((u * 6) ** 2)) * (0.4 + v) + (Math.abs(Math.abs(u) - 0.67) < 0.1 ? -0.01 : 0),
      paint: royal(0.6),
    }), { at: [0, y, z], rot: [pitch, 0, 0] });
    b.addSculpt(part, horned([[0, y + w * 0.16, z - length * 0.7], [0, y + w * 0.3 + 0.08, z - length * 0.9], [0, y + w * 0.3 + 0.13, z - length * 1.3]], 0.03, SHELL, IVORY, { segments: 6, steps: 5 }));
  }
  // Brood spouts at the rear
  b.addSculpt('abdomenEnd', loft([[0.075, 0.76, -0.94], [0.12, 0.8, -1.04], [0.165, 0.86, -1.12]], [0.062, 0.042, 0.04, 0.058, 0.05],
    (t, a) => (t > 0.97 ? FLESH_DARK : mix(mix(SHELL_DARK, SHELL, t * 3), HORN, (t - 0.72) * 4 + Math.cos(a) * 0.1)), { segments: 8, steps: 8 }), {}, { mirror: true });
}

/** Paint of a crown or back plate: one calm field of the owner's colour, a dark groove, a bare shell border. */
const royal = (field: number) => (u: number, v: number): Surface => {
  const a = Math.abs(u);
  if (a < field) return v > 0.93 ? HORN : mix(ROYAL_DARK, CROWN, v * 2.4 + 0.15);
  if (a < field + 0.13) return SHELL_DARK;
  return mix(mix(SHELL_DARK, SHELL, v * 2 + 0.2), HORN, Math.max((a - 0.8) * 3.5, (v - 0.85) * 7));
};

function buildTorso(b: ModelBuilder): void {
  const trunk = blendAll(0.08,
    chain([[0, 0.56, 0.2], [0, 0.72, 0.33], [0, 0.86, 0.4], [0, 1.0, 0.44]], [0.15, 0.098, 0.115, 0.09], 0.07),
    mirrorX(ball(0.1, 0.84, 0.38, 0.07)), limb([0, 0.7, -0.06], [0, 0.94, 0.32], 0.09, 0.085));
  b.addSculpt('torso', sculpt(nearSkin(trunk, (x, y) => Math.abs(Math.sin(y * 30 + Math.abs(x) * 9)) * 0.007), {
    min: [-0.25, 0.4, -0.18], max: [0.25, 1.14, 0.58], cell: 0.058,
    paint: (x, y, z, nx) => mix(mix(FLESH, FLESH_DARK, noise3(x * 6, y * 6, z * 6) * 0.4 + 0.3), FLESH_LIGHT, Math.abs(nx) * 0.4 - 0.15),
  }));
  // Breastplate of four broad bands, each tucked under the one above
  for (const [y, z, w, tilt] of [[0.69, 0.415, 0.115, 0.5], [0.775, 0.475, 0.122, 0.36], [0.87, 0.51, 0.13, 0.16], [0.95, 0.525, 0.115, 0.1]] as const) {
    b.addSculpt('torso', plateOf({
      grid: [10, 4], thickness: 0.016, rim: SHELL_LIGHT, flush: true,
      // Lies on its back: the crown faces forward, the plate runs down
      at: (u, v) => [-w * (0.86 + 0.16 * v) * Math.sin(u * 1.4), -v * 0.125 - (1 - Math.abs(u)) * v * 0.025, 0.09 * Math.cos(u * 1.4) + v * v * 0.03 - 0.055],
      relief: (u, v) => 0.012 * Math.exp(-((u * 5) ** 2)) * v,
      paint: (u, v) => mix(mix(SHELL_DARK, SHELL, v * 2.2 - Math.abs(u) * 0.3), SHELL_LIGHT, (v - 0.7) * 2 + 0.2 - Math.abs(u) * 0.5),
    }), { at: [0, y, z], rot: [tilt, 0, 0] });
  }
  // Slim plates over the waist lead the eye from the crown to the brood
  for (const [y, z, w] of [[0.855, 0.02, 0.095], [0.985, 0.18, 0.1]] as const) {
    b.addSculpt('torso', plateOf({
      grid: [8, 5], thickness: 0.018, rim: HORN,
      at: (u, v) => [w * (0.8 + 0.3 * Math.sin(v * 2.4)) * Math.sin(u * 1.3), 0.08 * (Math.cos(u * 1.3) - 0.27) + v * v * 0.05, -v * 0.21 * (1 + 0.25 * (1 - Math.abs(u)))],
      relief: (u) => 0.014 * Math.exp(-((u * 6) ** 2)), paint: royal(0.62),
    }), { at: [0, y, z], rot: [-0.42, 0, 0] });
  }
}

/** How far the crown reaches at `angle` from straight back; its edge is drawn out to a tooth at each point. */
function crownReach(angle: number, tooth = 0.17): number {
  const back = Math.max(0, Math.cos(angle));
  const rib = 1 - Math.abs(Math.sin((Math.PI * angle) / GAP));
  return (0.47 + 0.19 * back * back) * (1 - tooth + tooth * rib);
}

/** Point of the domed crown at `r` from the brow. */
function crownAt(angle: number, r: number): Vec3 {
  const x = Math.sin(angle) * r;
  const back = Math.cos(angle) * r;
  const rise = back > 0 ? 0.2 * Math.sin(Math.min(1, back / 0.6) * Math.PI * 0.5) : back * 0.5;
  return [x, BROW[1] + rise - x * x * 0.55, BROW[2] - back];
}

function buildCrown(b: ModelBuilder): void {
  /** Angle to the nearest rib, 0 on it, 1 halfway to the next. */
  const offRib = (angle: number): number => Math.abs(angle / GAP - Math.round(angle / GAP)) * 2;
  // A great shield, and a smaller one that lies on it
  for (const [size, spread, up, grid] of [[1, SPREAD, 0, [36, 6]], [0.55, GAP * 2.5, 0.05, [20, 4]]] as const) {
    b.addSculpt('head', plateOf({
      grid, thickness: 0.028, rim: HORN, inside: size === 1,
      at: (u, v) => {
        const angle = u * spread;
        const p = crownAt(angle, crownReach(angle, size === 1 ? 0.17 : 0.34) * size * (0.12 + 0.88 * v));
        // The rim curls up
        return [p[0], p[1] + up + 0.05 * Math.max(0, v) ** 5, p[2]];
      },
      relief: (u, v) => {
        const off = offRib(u * spread);
        return 0.026 * Math.exp(-((off / 0.34) ** 2)) * Math.sin(Math.min(1, v * 1.2) * Math.PI * 0.55) - (off > 0.8 ? 0.01 * v : 0);
      },
      paint: (u, v) => {
        const off = offRib(u * spread);
        if (v > 0.95) return HORN;
        if (v > 0.86) return mix(SHELL_DARK, SHELL, off * 0.7);
        return mix(ROYAL_DARK, CROWN, (size === 1 ? v * 2 - 0.25 : 0.55 + v * 0.8) - Math.max(0, off - 0.6) * 0.9);
      },
    }));
  }
  // Ivory points, longest in the middle and at the temples, all swept back
  for (let k = 0; k < POINTS; k++) {
    const angle = (k - (POINTS - 1) / 2) * GAP;
    const wide = Math.abs(k - (POINTS - 1) / 2);
    const long = [0.3, 0.25, 0.27, 0.36][wide];
    const r = crownReach(angle);
    const root = crownAt(angle, r * 0.8);
    const edge = crownAt(angle, r);
    const out = Math.sin(angle);
    const back = Math.cos(angle);
    const at = (f: number, up: number, sweep: number): Vec3 => [edge[0] + out * long * f, edge[1] + 0.045 + up, edge[2] - back * long * f - sweep * long];
    b.addSculpt('head', horned([root, at(0, 0, 0), at(0.55, 0.05, 0.1 + wide * 0.08), at(0.78, 0.17, 0.3 + wide * 0.16)], 0.062, SHELL, IVORY, { segments: 7, steps: 7, rings: 2 }));
  }
}

function buildHead(b: ModelBuilder): void {
  const face = (...points: Vec3[]): Vec3[] => points.map(faceAt);
  // Long-jawed face carried in front of the crown
  const skull = blendAll(0.05,
    ellipsoid(0, 0.98, 0.68, 0.12, 0.1, 0.15), limb([0, 0.985, 0.77], [0, 0.93, 0.97], 0.084, 0.042),
    mirrorX(limb(faceAt([0.07, 1.165, 0.38]), faceAt([0.042, 1.14, 0.54]), 0.045, 0.02)),
    chain([[0, 0.98, 0.6], [0, 1.0, 0.42], [0, 1.04, 0.2]], [0.1, 0.12, 0.07], 0.08));
  const fold = (z: number): number => Math.abs(Math.sin(z * 34));
  b.addSculpt('head', sculpt(nearSkin(skull, (x, _y, z) => (z < 0.56 && Math.abs(x) > 0.05 ? fold(z) * 0.014 : 0)), {
    min: [-0.22, 0.82, 0.08], max: [0.22, 1.18, 1.05], cell: 0.044,
    // Folded nerve bed under the crown, pale snout
    paint: (_x, y, z) => (z < 0.56 ? mix(FLESH_DARK, FLESH_LIGHT, fold(z) * 0.8 - 0.3) : mix(FLESH, FLESH_LIGHT, (z - 0.8) * 6 + (0.98 - y) * 5)),
  }));
  buildCrown(b);
  // A mask of bare bone from the crown down to the nose
  b.addSculpt('head', plateOf({
    grid: [10, 8], thickness: 0.022, rim: HORN,
    at: (u, v) => {
      const half = 0.075 + 0.05 * Math.sin(Math.max(0, 1 - v) * Math.PI * 0.8) ** 2;
      const z = 1.0 - 0.44 * v;
      return [half * Math.sin(u * 1.35), 0.985 + 0.16 * smooth(v * 1.05) - (1 - Math.cos(u * 1.35)) * 0.075, z - 0.04 * Math.abs(u) * (1 - v)];
    },
    relief: (u, v) => 0.018 * Math.exp(-((u * 5) ** 2)) * (0.4 + v) + (Math.abs(Math.abs(u) - 0.6) < 0.12 && v > 0.2 ? -0.008 : 0),
    paint: (u, v) => mix(mix(HORN, IVORY, 1 - Math.abs(u) * 1.4 + (1 - v) * 0.4), SHELL_DARK, Math.max((v - 0.72) * 3, (Math.abs(u) - 0.75) * 2)),
  }));
  // Cheek horns that sweep back under the crown
  b.addSculpt('head', horned(face([0.07, 1.18, 0.43], [0.17, 1.17, 0.36], [0.27, 1.19, 0.2]), 0.055, SHELL, IVORY, { segments: 7, steps: 7 }), {}, { mirror: true });
  b.add('head', sphere(0.03, 9), EYE, { at: faceAt([0.074, 1.2, 0.47]), scale: [0.8, 0.75, 1.6], rot: [0.25, 0.3, 0] }, true);
  b.addSculpt('head', horned(face([0.024, 1.21, 0.565], [0.07, 1.235, 0.49], [0.115, 1.25, 0.41]), 0.036, LEG_DARK, LEG_LIGHT, { segments: 6, steps: 5 }), {}, { mirror: true });
  // Nerve cords, thick and few, over the waist
  for (const [x, y, sway, length] of [[0.13, 1.13, 0.06, 0.34]] as const) {
    b.addSculpt('cords', loft([[x, y, 0.14], [x + sway * 0.6, y - 0.03, -0.0], [x + sway, y - length * 0.55, -0.12], [x + sway * 1.1, y - length, -0.13]], [0.042, 0.04, 0.03, 0.01],
      (t) => mix(FLESH, FLESH_DARK, Math.abs(Math.sin(t * 14)) * 0.5 + t * 0.4), { segments: 6, steps: 8, relief: (t) => Math.sin(t * 28) * 0.003 }), {}, { mirror: true });
  }
  // Pouch under the jaw; it fills with glowing humours when she heals or feeds a hatchery
  b.addSculpt('gland', loft([[0, GLAND[1] - 0.095, GLAND[2] - 0.01], [0, GLAND[1], GLAND[2]], [0, GLAND[1] + 0.095, GLAND[2] - 0.01]], [0.012, 0.075, 0.098, 0.07, 0.01], (t) => mix(SAC_CROWN, SAC, t), { segments: 10, steps: 8, side: [1, 0, 0.01] }));
  // Tusks, a few long fangs, the jaw
  b.addSculpt('head', horned(face([0.055, 1.13, 0.46], [0.135, 1.1, 0.58], [0.085, 1.1, 0.75]), 0.042, KNUCKLE, IVORY, { segments: 6, steps: 7 }), {}, { mirror: true });
  for (let i = 0; i < 2; i++) b.addSculpt('head', horned(face([0.034 - i * 0.012, 1.125, 0.53 + i * 0.045], [0.034 - i * 0.012, 1.06, 0.54 + i * 0.045]), 0.015, KNUCKLE, IVORY, { segments: 5, steps: 3 }), {}, { mirror: true });
  b.addSculpt('jaw', sculpt(blendAll(0.03, limb([0, 0.92, 0.7], [0, 0.85, 0.91], 0.055, 0.025), mirrorX(limb([0.052, 0.925, 0.71], [0.025, 0.856, 0.91], 0.03, 0.017))), {
    min: [-0.12, 0.79, 0.61], max: [0.12, 1.0, 0.98], cell: 0.036, paint: (_x, y) => mix(FLESH_LIGHT, FLESH_DARK, (y - 0.84) * 18),
  }));
}

function buildLimbs(b: ModelBuilder, side: 1 | -1): void {
  const tag = side > 0 ? 'L' : 'R';
  const way = (x: number, y: number, z: number): Vec3 => [x * side, y, z];
  // Spine limbs: up off the back, out over the flanks, hanging claws that throw the spines
  const wing = `wing${tag}`;
  const wingMid = `wingMid${tag}`;
  const wingEnd = `wingEnd${tag}`;
  b.addSculpt(wing, tube([wingAt(side, 0.07, 0.96, 0.18), wingAt(side, 0.2, 0.92, 0.02), wingAt(side, 0.34, 0.98, -0.13), wingAt(side, 0.42, 1.25, -0.22), wingAt(side, 0.46, 1.52, -0.22)], [0.075, 0.05, 0.042, 0.05, 0.036], FLESH, { segments: 6, steps: 9 }));
  armour(b, wing, [wingAt(side, 0.12, 0.95, 0.1), wingAt(side, 0.23, 0.915, -0.02), wingAt(side, 0.32, 0.94, -0.11)], 0.076, way(0.3, 1, -0.4));
  armour(b, wing, [wingAt(side, 0.36, 1.0, -0.155), wingAt(side, 0.425, 1.25, -0.225), wingAt(side, 0.46, 1.48, -0.22)], 0.076, way(0.4, 0, -1));
  b.addSculpt(wing, horned([wingAt(side, 0.45, 1.46, -0.23), wingAt(side, 0.45, 1.6, -0.27), wingAt(side, 0.38, 1.76, -0.23)], 0.05, LEG, IVORY, { segments: 7, steps: 6 }));
  b.addSculpt(wingMid, tube([wingAt(side, 0.45, 1.51, -0.22), wingAt(side, 0.68, 1.68, -0.13), wingAt(side, 0.92, 1.64, 0.02)], [0.042, 0.05, 0.034], FLESH, { segments: 6, steps: 5 }));
  armour(b, wingMid, [wingAt(side, 0.495, 1.555, -0.205), wingAt(side, 0.69, 1.69, -0.12), wingAt(side, 0.885, 1.655, -0.005)], 0.074, [0, 1, -0.2]);
  b.addSculpt(wingMid, horned([wingAt(side, 0.86, 1.66, -0.01), wingAt(side, 0.94, 1.74, 0), wingAt(side, 0.98, 1.84, 0.05)], 0.034, LEG, IVORY, { segments: 6, steps: 5 }));
  b.addSculpt(wingEnd, tube([wingAt(side, 0.91, 1.64, 0.015), wingAt(side, 1.03, 1.52, 0.1), wingAt(side, 1.07, 1.37, 0.17)], [0.036, 0.034, 0.034], FLESH, { segments: 6, steps: 4 }));
  armour(b, wingEnd, [wingAt(side, 0.94, 1.625, 0.035), wingAt(side, 1.025, 1.53, 0.1), wingAt(side, 1.065, 1.4, 0.155)], 0.072, way(0.8, 0.6, 0.1));
  talon(b, wingEnd, [wingAt(side, 1.065, 1.385, 0.16), wingAt(side, 1.12, 1.2, 0.25), wingAt(side, 1.02, 0.94, 0.38)], 0.068, way(0.9, 0.2, 0.3), 10);

  // Raptorial claws under the breast
  const clasp = `clasp${tag}`;
  b.addSculpt(clasp, tube([way(0.1, 0.55, 0.26), way(0.2, 0.62, 0.4), way(0.24, 0.72, 0.5)], [0.07, 0.05, 0.036], FLESH, { segments: 6, steps: 4 }));
  armour(b, clasp, [way(0.15, 0.59, 0.34), way(0.205, 0.65, 0.43), way(0.24, 0.73, 0.5)], 0.068, way(0.6, 0.7, -0.3));
  talon(b, clasp, [way(0.235, 0.7, 0.49), way(0.24, 0.81, 0.63), way(0.2, 0.7, 0.81), way(0.15, 0.48, 0.89)], 0.062, way(0.2, 1, 0.4), 11);

  // Slender tending arms
  const arm = `arm${tag}`;
  b.addSculpt(arm, tube([armAt(side, 0.1, 0.98, 0.28), armAt(side, 0.2, 0.92, 0.33), armAt(side, 0.27, 0.82, 0.4), armAt(side, 0.26, 0.86, 0.54), armAt(side, 0.24, 0.92, 0.66)], [0.05, 0.036, 0.028, 0.03, 0.02], (t) => mix(FLESH_LIGHT, FLESH, Math.abs(Math.sin(t * 6))), { segments: 7, steps: 11 }));
  armour(b, arm, [armAt(side, 0.08, 1.04, 0.29), armAt(side, 0.155, 1.0, 0.315), armAt(side, 0.22, 0.9, 0.34)], 0.056, way(0.7, 0.8, 0.2));
  for (const [dx, dy, dz] of [[0.045, 0.035, 0.15], [-0.005, 0.05, 0.17], [-0.05, 0.01, 0.14]] as const) {
    b.addSculpt(arm, horned([armAt(side, 0.24, 0.915, 0.65), armAt(side, 0.24 + dx, 0.92 + dy, 0.66 + dz * 0.5), armAt(side, 0.235 + dx * 1.2, 0.9 + dy * 0.4, 0.66 + dz)], 0.015, FLESH_LIGHT, IVORY, { segments: 5, steps: 4 }));
  }
}

function animate(p: Poses, s: AnimState): void {
  const gait = smooth(s.move * 2.5) * (1 - smooth(s.alt * 3));
  const feed = smooth(s.work);
  const heal = smooth(s.busy) * (1 - feed);
  const calm = (1 - gait) * (1 - s.combat) * (1 - smooth(s.alt * 2)) * (1 - feed) * (1 - heal);
  const breath = s.time * 1.4 + s.seed * 6;
  const breathe = Math.sin(breath);
  const cycle = (s.stride / STRIDE) * Math.PI * 2;
  const sway = Math.sin(cycle - 0.4);
  const draw = coil(s, 0.24);
  const hit = blow(s, 0.34);
  // She surveys her realm: holds a direction, then turns to the next
  const gaze = s.time / 3.4 + s.seed * 7;
  const step = Math.floor(gaze);
  const from = Math.sin(step * 2.4);
  const look = from + (Math.sin((step + 1) * 2.4) - from) * smooth((gaze - step - 0.72) * 3.6);
  // Now and then one hand strokes the tusks, first left, then right
  const grooming = s.time / 9 + s.seed * 3;
  const at = grooming - Math.floor(grooming);
  const groom = smooth(at * 14) * (1 - smooth((at - 0.34) * 14)) * calm;
  const left = Math.floor(grooming) % 2 === 0;
  const stroke = Math.sin(s.time * 5) * groom;
  const heave = Math.sin(s.time * 3.2);

  // A level, unhurried carriage: the weight rolls a little, the head does not
  p.body.y = Math.cos(cycle * 2 + 0.5) * 0.014 * gait + breathe * 0.01 * calm - draw * 0.015 - hit * 0.035 - feed * 0.05;
  p.body.x = sway * 0.02 * gait;
  p.body.rz = -sway * 0.035 * gait - s.turn * 0.02;
  p.body.ry = Math.cos(cycle - 0.4) * 0.04 * gait;
  p.body.rx = Math.sin(cycle * 2 + 1.2) * 0.012 * gait - draw * 0.1 + hit * 0.07 + feed * 0.1;
  // The brood follows late and swings wide
  p.abdomen.ry = -Math.cos(cycle - 1.3) * 0.13 * gait - s.turn * 0.1 + Math.sin(s.time * 0.6 + s.seed * 5) * 0.05 * calm;
  p.abdomen.rx = breathe * 0.02 - 0.03 * gait + Math.sin(cycle * 2) * 0.025 * gait + draw * 0.12 - hit * 0.1 - feed * 0.12;
  p.abdomen.rz = Math.sin(cycle - 1.3) * 0.07 * gait;
  p.abdomenEnd.ry = -Math.cos(cycle - 2.3) * 0.2 * gait - s.turn * 0.14 + Math.sin(s.time * 0.6 + s.seed * 5 - 0.8) * 0.06 * calm;
  p.abdomenEnd.rx = Math.sin(breath - 0.9) * 0.04 + Math.sin(cycle * 2 - 1) * 0.03 * gait + draw * 0.16 - hit * 0.14;
  // Eggs swell in a wave from the rear to the front; when she feeds a hatchery it runs on into the pouch and out of the jaws
  const clot = s.time * 0.9 - Math.floor(s.time * 0.9);
  const wave = (0.03 + heal * 0.04) * (1 - feed);
  const surge = feed * 0.15;
  p.sacsB.sx = p.sacsB.sy = 1 + breathe * wave + Math.cos((clot - 0.5) * Math.PI * 2) * surge;
  p.sacsA.sx = p.sacsA.sy = 1 + Math.sin(breath - 1.1) * wave + Math.cos((clot - 0.75) * Math.PI * 2) * surge;
  p.abdomenEnd.sx = p.abdomenEnd.sy = 1 + (p.sacsB.sx - 1) * 0.5;

  const aim = Math.max(-0.5, Math.min(0.5, s.aim)) * s.combat;
  p.torso.rx = 0.05 * gait + breathe * 0.015 - s.combat * 0.03 - draw * 0.24 + hit * 0.26 + feed * (0.46 + heave * 0.05) - heal * (0.1 + heave * 0.02) - groom * 0.04;
  p.torso.ry = look * 0.12 * calm - Math.cos(cycle - 0.4) * 0.05 * gait + aim * 0.5;
  p.torso.rz = sway * 0.03 * gait;
  // The chin is held high
  p.head.rx = -(p.torso.rx + p.body.rx) * 0.85 - 0.1 * (1 - feed) - 0.03 * calm - draw * 0.04 + hit * 0.06 + feed * 0.24 - heal * 0.12 + groom * 0.1;
  p.head.ry = look * 0.42 * calm * (1 - groom * 0.7) - (p.body.ry + p.torso.ry) * 0.8 + aim + s.turn * 0.06 + (left ? 0.12 : -0.12) * groom;
  p.head.rz = -(p.body.rz + p.torso.rz) * 0.9 + (left ? 0.1 : -0.1) * groom;
  p.head.y = -p.body.y * 0.7 * gait;
  p.jaw.rx = 0.05 + Math.max(0, breathe) * 0.05 + draw * 0.15 + hit * 0.45 + feed * (0.45 + heave * 0.1) + heal * 0.35;
  p.cords.rx = Math.sin(breath - 1.1) * 0.05 + 0.1 * gait + Math.cos(cycle * 2 - 1) * 0.05 * gait - draw * 0.12 + hit * 0.3 - feed * 0.35;
  p.cords.rz = Math.sin(s.time * 0.9) * 0.04 * calm + Math.sin(cycle - 1.4) * 0.09 * gait - look * 0.05 * calm;
  p.cords.ry = -p.head.ry * 0.3;

  // The pouch glows and swells; when she feeds a hatchery, the load slides forward and drops
  const slide = feed * smooth(clot * 2.2 - 0.35);
  const drop = feed * Math.max(0, clot * 2.2 - 1.25);
  const swell = heal * (0.95 + 0.25 * heave) + feed * smooth(clot * 5) * 1.3 * (1 - slide * 0.25) * (clot > 0.93 ? 0 : 1);
  p.gland.sx = p.gland.sz = 0.02 + swell;
  p.gland.sy = 0.02 + swell * (1 + Math.min(1, drop * 2) * 0.35);
  p.gland.y = slide * 0.01 - drop * drop * 0.62;
  p.gland.z = slide * 0.24 + drop * 0.1;
  const drift = Math.sin(s.time * 0.8 + s.seed * 5) * 0.045 * (1 - s.combat);
  const lag = Math.sin(cycle - 1.1) * 0.05 * gait;
  spineLimb(p, 1, 'wingL', 'wingMidL', 'wingEndL', drift + lag, Math.cos(cycle * 2 - 1.2) * 0.05 * gait, draw, hit, s.combat, feed);
  spineLimb(p, -1, 'wingR', 'wingMidR', 'wingEndR', -Math.sin(s.time * 0.8 + s.seed * 5 + 0.7) * 0.045 * (1 - s.combat) - lag, Math.cos(cycle * 2 - 1.2) * 0.05 * gait, draw, hit, s.combat, feed);

  // Hands: folded while she walks, thrown wide with the spines
  const idle = Math.sin(s.time * 1.3 + s.seed * 4) * 0.05;
  p.armL.rx = idle * calm + sway * 0.1 * gait - draw * 0.35 + hit * 0.3 - feed * 0.35 - heal * 0.5 + (left ? groom * -0.55 + stroke * 0.09 : 0);
  p.armR.rx = -idle * calm - sway * 0.1 * gait - draw * 0.35 + hit * 0.3 - feed * 0.35 - heal * 0.5 + (left ? 0 : groom * -0.55 + stroke * 0.09);
  const spread = 0.1 * s.combat + draw * 0.75 - hit * 0.15 + heal * 0.25;
  p.armL.ry = spread - (left ? groom * 0.38 : 0); p.armR.ry = -spread + (left ? 0 : groom * 0.38);
  p.claspL.rx = idle - draw * 0.3 + hit * 0.25 - feed * 0.2; p.claspR.rx = -idle - draw * 0.3 + hit * 0.25 - feed * 0.2;
  p.claspL.ry = draw * 0.25 + s.combat * 0.08; p.claspR.ry = -p.claspL.ry;

  const down = smooth(s.alt);
  if (down > 0) {
    p.torso.rx += down * 0.9;
    p.head.rx -= down * 0.72;
    // Only the crown stays above, in the middle of the broken ground, and stirs with her breath
    const held = down * down * (1 + Math.sin(s.time * 1.2 + s.seed * 5) * 0.015);
    p.head.y += held * 0.34; p.head.z -= held * 0.9;
    p.wingL.rz -= down * 0.5; p.wingR.rz += down * 0.5;
    p.wingMidL.rz -= down * 0.7; p.wingMidR.rz += down * 0.7;
    p.wingL.rx += down * 0.9; p.wingR.rx += down * 0.9;
    p.body.z -= down * 0.3;
  }
  burrow(p, p.body, s.alt, s.time, 1.62);
  if (s.death > 0) collapse(p, s.death);
  carry(p.body, BODY);
  standOn(p, s, gait, down, draw);
}

/** `windup` lifts the arch wide open behind the head, the hit whips the claw forward and down. */
function spineLimb(p: Poses, side: number, root: string, mid: string, end: string, swing: number, bounce: number, draw: number, hit: number, combat: number, feed: number): void {
  p[root].rx = -draw * 0.3 + hit * 0.42 - feed * 0.45 + bounce * 0.4;
  p[root].rz = side * (combat * 0.05 - draw * 0.16) + swing * 0.5;
  p[root].ry = -side * hit * 0.18;
  p[mid].rx = -draw * 0.35 + hit * 0.62 + bounce;
  p[mid].rz = side * (combat * 0.1 + draw * 0.5 - hit * 0.12) + swing;
  p[mid].ry = -side * hit * 0.5;
  p[end].rx = -combat * 0.12 - draw * 0.3 - hit * 1.95 + bounce * 1.3;
  p[end].rz = side * (combat * 0.12 + draw * 0.55) + swing * 1.2;
}

/** Feet stay where they stand, whatever the body above them does. */
function standOn(p: Poses, s: AnimState, gait: number, down: number, draw: number): void {
  const spin = Math.min(1, Math.abs(s.turn) * 1.5) * (1 - gait) * (1 - down);
  const spun = (s.turn < 0 ? -1 : 1) * spin * 1.2;
  const settle = gait * (1 - gait) * 0.16;
  const fall = smooth(s.death * 2.6);
  const thrash = Math.sin(Math.min(1, s.alt) * Math.PI);
  for (let i = 0; i < LEGS.length; i++) {
    const { upper, lower, place, side, offset, leg } = LEGS[i];
    const [x, , z] = leg.foot;
    const ahead = footAhead(s.stride, STRIDE, offset, STANCE);
    const up = footLift(s.stride, STRIDE, offset, STANCE);
    let tx = x + z * ahead * spun + side * up * 0.03 * gait;
    let tz = z + ahead * gait - x * ahead * spun;
    let ty = up * 0.16 * Math.max(gait, spin) + settle * (0.5 + 0.5 * Math.sin(offset * 12));
    // Rearing takes the weight off the front pair
    if (place === 'F') ty += draw * 0.09 * (1 - gait);
    if (down > 0) {
      ty += Math.max(0, Math.sin(s.time * 24 + offset * 12.6)) * thrash * 0.3 - down * 1.1;
      tx *= 1 - down * 0.35; tz *= 1 - down * 0.35;
    }
    if (fall > 0) {
      // The legs buckle outward, then curl in one after another
      const curl = smooth(s.death * 2.2 - 0.45 - offset * 0.5);
      const pull = 1 + 0.14 * fall - (0.2 + offset * 0.35) * curl;
      tx = x * pull; tz = z * pull; ty = (0.04 + offset * 0.3) * curl;
    }
    plant(leg, p[upper], p[lower], tx, ty, tz);
  }
}

/** The legs give way at once; the head is flung up, strikes the ground and lies with the crown to one side. */
function collapse(p: Poses, death: number): void {
  const reel = Math.sin(clamp01(death * 3.2) * Math.PI);
  const fall = smooth(death * 2.6);
  const curl = smooth(death * 2.4 - 0.35);
  p.torso.rx = -0.3 * reel + 0.95 * fall;
  p.torso.rz = 0.25 * fall;
  p.body.y = -0.4 * fall;
  p.body.rz = 0.2 * fall;
  p.body.rx = -0.08 * reel;
  p.head.rx = -0.95 * fall - 0.3 * reel; p.head.rz = 0.3 * fall; p.head.ry = 0.25 * fall;
  p.cords.rx = -0.4 * reel + 0.2 * fall;
  p.jaw.rx = 0.5 * reel + 0.4 * fall;
  p.abdomen.rx = 0.1 * fall;
  // The eggs run dry
  p.sacsA.sx = p.sacsA.sy = p.sacsA.sz = p.sacsB.sx = p.sacsB.sy = p.sacsB.sz = 1 - 0.55 * curl;
  p.body.sy = 1 - 0.15 * curl;
  // The spine limbs fly up and drop to both sides
  p.wingL.rx = p.wingR.rx = -0.4 * reel - 0.35 * fall;
  p.wingL.rz = -1.05 * curl; p.wingR.rz = 0.95 * curl;
  p.wingMidL.rz = 0.5 * reel - 0.3 * curl; p.wingMidR.rz = -0.5 * reel + 0.4 * curl;
  p.wingEndL.rz = 0.5 * curl; p.wingEndR.rz = -0.3 * curl;
  p.armL.rx = -0.5 * reel - 0.8 * fall; p.armR.rx = -0.5 * reel - 1.1 * fall;
}
