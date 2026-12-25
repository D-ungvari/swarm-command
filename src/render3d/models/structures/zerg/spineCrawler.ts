import { CatmullRomCurve3, Vector3 } from 'three';
import { ModelBuilder, noise3, S, smooth, TAU, tint, type AnimState, type Model, type PartPose, type Vec3 } from '../../../kit';
import { addFrame, addLegs, addVeins, bodyRings, C, CAP_COLUMNS, keeledSpike, poseFrame, poseLegs, STRIDE, swellUp, thorn, thornRing, turned, uprooted, type Ring } from './crawlerKit';
import { addRoots, breath, loft, mix, muscle, shell, step } from './shared';

const JOINTS = ['arm0', 'arm1', 'arm2', 'arm3', 'arm4', 'arm5'] as const;
const COUNT = JOINTS.length;
const SEGMENT = 0.245;
const DEG = Math.PI / 180;

/** Pitch of every segment of the arm and of the spear, in degrees from upright, positive leaning forward. */
type Curl = ReadonlyArray<number>;
const REST: Curl = [-34, -30, -4, 34, 72, 100, 128];
/** Drawn back and wound up, the spear levelled at the prey. */
const COIL: Curl = [-58, -66, -42, 14, 72, 112, 104];
/** Uncoiled: a flat arch that drives the spear in at body height. The thorn of the effects shoots out of its point. */
const LASH: Curl = [-6, 34, 72, 91, 99, 99, 97];
/** Wrenched back out of the wound. */
const WRENCH: Curl = [-60, -46, -8, 30, 44, 62, 84];
/** Folded low over the back for the march. */
const CARRY: Curl = [-60, -44, 2, 56, 94, 112, 114];
/** Under the skin of its cocoon the arm lies folded to and fro, and the spear stands upright through the crown: no other growth has that. */
const FURLED: Curl = [68, -70, 70, -70, 70, -66, 3];
const REAR: Curl = [-20, -8, 12, -6, 18, -14, 20];
const LIMP: Curl = [38, 78, 104, 104, 97, 92, 88];
/** How far each segment stretches in a full lash. */
const STRETCH = 0.035;

/** Plates along the back of the arm, in the owner's colour. */
const SADDLE = tint(S.chitinTeam, 0xcc8a7c, { team: 0.95, rough: 0.38 });
/** Their flanks and seams: the same colour in shadow. Brown there turns the whole arm brown from the height of the game's camera. */
const SEAM = tint(S.chitinTeam, 0x8c4c44, { team: 0.88, rough: 0.42 });
const SEAM_DEEP = tint(S.chitinTeam, 0x4a1e22, { team: 0.7, rough: 0.46 });
/** Taut hide between the plates. */
const HIDE = { ...C.arm, color: 0x8e3c40, team: 0.7 };

const BASE: Vec3 = [0, 0.17, 0];

/** Rest line of the arm and the pivot of each joint; the last one carries the spear. */
function restLine(): Vec3[] {
  const points: Vec3[] = [BASE];
  for (let i = 0; i < COUNT; i++) {
    const [x, y, z] = points[i];
    points.push([x, y + Math.cos(REST[i] * DEG) * SEGMENT, z + Math.sin(REST[i] * DEG) * SEGMENT]);
  }
  return points;
}
/** Rest direction of every segment and of the spear: up, forward. */
const DIRECTIONS = REST.map((d) => [Math.cos(d * DEG), Math.sin(d * DEG)] as const);

/** Seconds. The blow is already on its way when the effects draw the thorn, 0.07 s before contact. */
const COIL_LEAD = 0.55;
/** The spear stays in until the thorn has drawn back to its point. */
const HANG = 0.16;
const TEAR = 0.26;
const SETTLE = 0.7;

/** Rooted trunk with one long armoured arm that ends in a barbed spear. Sways like a snake, coils back, then uncoils into its prey. */
export function spineCrawler(): Model {
  const b = new ModelBuilder();
  addFrame(b);
  b.part('body', [0, 0, 0], 'frame').part('roots', [0, 0, 0], 'root').part('turret', BASE, 'frame');

  // ---- Body: glossy bags under a thorny ring of shell around the socket of the arm ----
  const wall = (a: number, y: number): number => (muscle(a + y * 3, 14) - 0.5) * 0.02;
  const SOCKET: ReadonlyArray<readonly [number, number]> = [[0.21, 0.345], [0.198, 0.3], [0.182, 0.308], [0.162, 0.314], [0.146, 0.296], [0.138, 0.22], [0.01, 0.17]];
  const socket: Ring[] = SOCKET.map(([r, y], i) => ({
    at: (a) => [Math.max(0.005, r + (i < 6 ? wall(a, y) : 0)), y],
    paint: (a) => (i === 0 ? mix(C.shellDeep, C.rim, 0.5) : i === 1 ? C.gullet : mix(C.gullet, mix(C.hideDeep, C.hide, 0.6), muscle(a + y * 3, 14) * step(0.2, 0.31, y))),
    light: i === 1 || i > 4 ? 0.5 : 1,
  }));
  b.addSculpt('body', turned(CAP_COLUMNS, [...bodyRings([0.235, 0.365]), ...socket]));
  thornRing(b, 'body', 10, 0.272, 0.36, 0.95, 0.12, 0.028, TAU / 20);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const n = noise3(i * 3.1, 1, 6);
    b.addSculpt('body', thorn([Math.sin(a) * 0.4, 0.272 + n * 0.012, Math.cos(a) * 0.4], [Math.sin(a), 0.35, Math.cos(a)], 0.085 + n * 0.02, 0.026, [0, 0.45, 0], 6, 0.5));
  }
  addVeins(b, 'body');
  addRoots(b, 'roots', 8, 0.3, 0.47, 0.024, 3.1, 0.2);
  addLegs(b);

  // ---- Arm ----
  const line = restLine();
  JOINTS.forEach((name, i) => b.part(name, line[i], i === 0 ? 'turret' : JOINTS[i - 1]));
  b.part('spear', line[COUNT], JOINTS[COUNT - 1]);
  const thickness = (u: number): number => 0.128 - 0.05 * u + 0.012 * Math.sin(u * 3.1);
  const curve = new CatmullRomCurve3(line.map((p) => new Vector3(...p)), false, 'centripetal');
  const SIDES = 12;
  const PER_SEGMENT = 8;
  /** Rings of the underside, two mesh steps to a ring. */
  const FOLDS = (COUNT * PER_SEGMENT) / 2;
  for (let i = 0; i < COUNT; i++) {
    const p = curve.getPointAt(i / COUNT);
    const q = curve.getPointAt((i + 1) / COUNT);
    const d = curve.getTangentAt(i / COUNT);
    const e = curve.getTangentAt((i + 1) / COUNT);
    b.addSculpt(JOINTS[i], loft(line, {
      segments: SIDES, steps: COUNT * PER_SEGMENT, up: [0, 0, -1], from: i / COUNT, to: (i + 1) / COUNT,
      section: (u, j) => {
        const a = (j / SIDES) * TAU;
        const c = Math.cos(a);
        const fold = Math.cos(u * FOLDS * TAU);
        // Round back, two cords along the flanks, ringed belly
        const r = thickness(u) * (1 + 0.14 * Math.sin(a) ** 6 + (c < 0.2 ? 0.055 * fold : 0));
        return [c * r, Math.sin(a) * r];
      },
      paint: (u, j, x, y, z) => {
        const a = (j / SIDES) * TAU;
        const c = Math.cos(a);
        const fold = Math.cos(u * FOLDS * TAU);
        const n = noise3(x * 18, y * 18, z * 18) * 0.3;
        return mix(mix(C.armDeep, mix(C.armDeep, C.sinew, 0.55 + fold * 0.5 + n), step(0.5, 0.1, c)), HIDE, Math.abs(Math.sin(a)) ** 4 * 0.9 + n * 0.5);
      },
    }), {}, { skin: { part: i + 1 < COUNT ? JOINTS[i + 1] : 'spear', weight: (_x, y, z) => {
      // Share of the way between the two end rings, so that neighbouring segments agree on their common ring
      const since = Math.max(0, (y - p.y) * d.y + (z - p.z) * d.z);
      const left = Math.max(0, (q.y - y) * e.y + (q.z - z) * e.z);
      return since / Math.max(1e-6, since + left);
    } } });
  }
  // One saddle of shell per joint, each tucked under the one below
  const tangent = new Vector3();
  const at = new Vector3();
  const back = (u: number, out: number): Vec3 => {
    curve.getPointAt(Math.max(0, Math.min(1, u)), at);
    curve.getTangentAt(Math.max(0, Math.min(1, u)), tangent);
    return [at.x, at.y + tangent.z * out, at.z - tangent.y * out];
  };
  for (let i = 0; i < COUNT; i++) {
    const last = i === COUNT - 1;
    const u0 = (i + 0.02) / COUNT;
    const u1 = (i + (last ? 0.84 : 1.12)) / COUNT;
    const w = thickness((u0 + u1) / 2);
    const up = back(u0, 1);
    const c = curve.getPointAt(u0);
    b.addSculpt(JOINTS[i], shell([back(u0, w * 0.02), back(u0 + (u1 - u0) * 0.35, w * 0.16), back(u0 + (u1 - u0) * 0.7, w * 0.38), back(u1, w * 1.12)],
      [w * 1.02, w * 1.2, w * 1.1, w * 0.12], {
        up: [up[0] - c.x, up[1] - c.y, up[2] - c.z], arch: 1.5, steps: 7, across: 8, keel: 0.035, rings: last ? 0 : 2, ringDepth: 0.014, thickness: 0.035, team: 0.97, colour: SADDLE, base: SEAM, rim: C.rim,
      }));
    if (i > 0 && !last) {
      const root = back(u1 - 0.035, w * 1.2);
      const out = back(u1 - 0.035, w * 1.2 + 1);
      b.addSculpt(JOINTS[i], thorn(root, [0, out[1] - root[1] + tangent.y * 0.5, out[2] - root[2] + tangent.z * 0.5], 0.13 - i * 0.012, 0.027, [0, tangent.y * 0.3, tangent.z * 0.3]));
    }
  }

  // ---- Spear: two flared sleeves of shell and a long bone point ----
  const s0 = line[COUNT];
  const pitch = REST[COUNT] * DEG;
  /** Point `f` along the spear and `o` toward its outer edge. */
  const S3 = (f: number, o: number, x = 0): Vec3 => [s0[0] + x, s0[1] + Math.cos(pitch) * f + Math.sin(pitch) * o, s0[2] + Math.sin(pitch) * f - Math.cos(pitch) * o];
  const outer: Vec3 = [0, Math.sin(pitch), -Math.cos(pitch)];
  const sleeve = (from: number, to: number, r0: number, r1: number): void => {
    b.addSculpt('spear', keeledSpike([S3(from, 0), S3((from + to) / 2, 0.012), S3(to, 0.012)],
      (u) => (u < 0.18 ? r0 * (0.7 + (u / 0.18) * 0.3) : r0 + (r1 - r0) * ((u - 0.18) / 0.82)) * (1 + 0.055 * (1 - (u * 4 - Math.floor(u * 4)))), {
        segments: 12, steps: 7, up: outer, flat: 1.22, sharp: 1.45,
        paint: (u, a) => mix(mix(SADDLE, SEAM_DEEP, step(0, 0.5, noise3(a * 5, u * 1.5, from * 9)) * 0.5 + step(0.75, 1, u) * 0.6), C.rim,
          Math.max(step(0.24, 0.05, u), Math.max(0, Math.cos(a)) ** 8 * 0.7, Math.abs(Math.sin(a)) ** 12 * 0.5)),
      }));
  };
  sleeve(-0.05, 0.17, 0.118, 0.07);
  sleeve(0.12, 0.31, 0.1, 0.06);
  b.addSculpt('spear', keeledSpike([S3(0.26, 0.012), S3(0.42, 0.014), S3(0.56, -0.004), S3(0.72, -0.05)], (u) => 0.068 * (1 - u) ** 0.75 * (0.82 + 0.5 * u), {
    segments: 10, steps: 10, up: outer, flat: 1.35, sharp: 1.15,
    paint: (u, a) => mix(mix(C.thornBase, { ...C.thornTip, color: 0xa87c50 }, step(0, 0.25, u)), C.thornTip, step(0.12, 0.6, u + Math.abs(Math.cos(a)) * 0.15)),
  }));
  // Hooks that keep the wound open
  for (const [f, l] of [[0.34, 0.07], [0.43, 0.055]] as const) {
    const r = S3(f, -0.03);
    const e = S3(f - 0.4, -0.5);
    b.addSculpt('spear', thorn(r, [0, e[1] - r[1], e[2] - r[2]], l, 0.02, [0, 0, 0], 5));
  }
  for (const [f, side, l] of [[0.03, 0.085, 0.13], [0.17, 0.07, 0.115]] as const) {
    for (const s of [1, -1]) {
      const r = S3(f + 0.02, -0.03, s * side);
      const e = S3(f + 0.6, -0.55, s * (side + 0.62));
      b.addSculpt('spear', thorn(r, [e[0] - r[0], e[1] - r[1], e[2] - r[2]], l, 0.028, [0, -0.1, 0]));
    }
    const r = S3(f + 0.03, -side * 1.15);
    const e = S3(f + 0.55, -side * 1.15 - 0.8);
    b.addSculpt('spear', thorn(r, [0, e[1] - r[1], e[2] - r[2]], l * 1.15, 0.03, [0, -0.05, -0.12]));
    const q = S3(f + 0.02, side * 1.25);
    const g = S3(f - 0.55, side * 1.25 + 0.8);
    b.addSculpt('spear', thorn(q, [0, g[1] - q[1], g[2] - q[2]], l * 0.75, 0.026, [0, 0, 0], 5));
  }

  return b.build({ fit: 1.65, height: 1.45, radius: 0.55, muzzles: [{ part: 'spear', at: S3(0.7, -0.045) }] }, animate);
}

/** Sideways bends of the dead arm: a slack curve over the ground. */
const FALLEN: ReadonlyArray<number> = [0.1, 0.34, 0.3, -0.12, -0.42, -0.5];

/** Bends a segment sideways about the axis square to its own rest line. */
function bend(pose: PartPose, i: number, angle: number): void {
  pose.ry = -DIRECTIONS[i][1] * angle;
  pose.rz = DIRECTIONS[i][0] * angle;
}

/** Where a watching snake looks next: a new bearing every few seconds, reached with a jerk. */
function gaze(k: number, seed: number): number { return Math.sin(k * 2.4 + seed * 19) * 0.75; }

function animate(p: Record<string, PartPose>, s: AnimState): void {
  swellUp(p.root, s);
  const up = uprooted(s);
  poseFrame(p, s, up);
  const contact = Math.max(0.04, Math.min(s.contactAt, s.attackPeriod * 0.7));
  const t = s.sinceAttack;
  const until = s.attackPeriod - t;

  // Out and into the target at contact, a moment in the wound, then torn back beyond the resting place
  const lash = t < contact ? 1 - (1 - t / contact) ** 2.4 : t < contact + HANG ? 1 : 1 - smooth((t - contact - HANG) / TEAR);
  const after = (t - contact - HANG - TEAR * 0.4) / SETTLE;
  const wrench = after > 0 && after < 1 ? Math.sin(Math.sqrt(after) * Math.PI) * (1 - after * 0.5) : 0;
  let coil = 0;
  if (t < contact) coil = s.chained;
  else if (until < COIL_LEAD) coil = until > 0 ? smooth((COIL_LEAD - until) / (COIL_LEAD * 0.8)) : 1 - smooth(-until / 0.3);
  coil *= s.combat;

  const alive = 1 - smooth(s.death / 0.1);
  const calm = (1 - s.combat) * alive;
  const walk = s.move * up;
  const w = s.time * 1.05 + s.seed * 6;
  const furl = s.build < 1 ? 1 - smooth((s.build - 0.58) / 0.38) : 0;
  const rear = s.death > 0 ? smooth(s.death / 0.18) * (1 - smooth((s.death - 0.22) / 0.33)) : 0;
  const limp = smooth((s.death - 0.22) / 0.38);

  // Snake: the arm weaves from side to side while the spear stays on the prey; now and then it jerks round to something else
  const beat = s.time / 3.3 + s.seed * 5;
  const k = Math.floor(beat);
  const look = gaze(k - 1, s.seed) + (gaze(k, s.seed) - gaze(k - 1, s.seed)) * smooth((beat - k) * 7);
  // After a jerk it freezes, then takes up the weaving again
  const weave = (0.25 + 0.75 * smooth((beat - k - 0.12) * 3)) * calm * (1 - furl);
  const aimed = Math.max(s.combat, lash * Math.min(1, t * 40));
  p.turret.ry = s.aim * aimed * alive + look * calm * (1 - walk * 0.8) * (1 - furl) + limp * 0.5;
  p.turret.y = -0.1 * limp;
  p.arm0.sx = 1 - 0.1 * lash + 0.05 * coil;

  let before = 0;
  let bent = 0;
  const cycle = (s.stride / STRIDE) * TAU;
  for (let i = 0; i <= COUNT; i++) {
    const pose = i < COUNT ? p[JOINTS[i]] : p.spear;
    // The motion runs from the root to the point: the uncoiling, the wrench back and the shiver that ends it
    const lag = i / COUNT;
    const out = Math.max(0, Math.min(1, lash * (1 + 0.35 * lag * (t < contact ? 1 - lash : 0)) ));
    let angle = REST[i];
    angle += (CARRY[i] - angle) * up * (1 - s.combat);
    angle += (COIL[i] - angle) * Math.min(1, coil + s.combat * 0.3);
    angle += (WRENCH[i] - angle) * wrench * 0.9;
    angle += (LASH[i] - angle) * out;
    angle += (FURLED[i] - angle) * furl;
    angle += (REAR[i] - angle) * rear;
    angle += (LIMP[i] - angle) * limp;
    angle += Math.sin(w * 0.9 - lag * 3.4) * (2.5 + 7 * lag) * weave;
    angle += Math.sin(cycle - lag * 2.6) * 7 * walk;
    angle += Math.sin(after * 26 - lag * 4) * 9 * lag * wrench;
    angle += Math.sin(s.time * 47 + i) * 1.1 * coil * (1 - lash);
    angle += Math.sin(s.death * 46 - i) * 10 * rear;
    if (i === COUNT) angle += (Math.max(0, Math.sin(w * 0.7) - 0.8) * 60 - Math.sin(w * 0.9 - 3.4) * 6) * weave;
    const offset = (angle - REST[i]) * DEG;
    pose.rx = offset - before;
    before = offset;
    if (i < COUNT) {
      const side = Math.sin(w * 1.25 - lag * 3.6) * 0.17 * weave + Math.sin(cycle - lag * 2.4) * 0.09 * walk + limp * FALLEN[i];
      bend(pose, i, side);
      bent += side;
    } else {
      // The spear keeps its line whatever the arm does
      bend(pose, i, -bent * 0.75 * (1 - limp));
    }
    if (i > 0) {
      pose.y = DIRECTIONS[i - 1][0] * (STRETCH * out - 0.015 * coil * (1 - lash));
      pose.z = DIRECTIONS[i - 1][1] * (STRETCH * out - 0.015 * coil * (1 - lash));
    }
  }
  if (s.build < 1) {
    // The spear breaks through at once and keeps its size, whatever the body below it still measures
    const g = 0.2 + 0.8 * smooth(s.build / 0.07) + Math.sin(s.time * 5) * 0.02;
    p.turret.sx = p.turret.sz = g / p.root.sx;
    p.turret.sy = g / p.root.sy;
  }

  // The whole beast answers: it squats under the coil, is dragged forward by the blow and thrown back when the spear comes free
  const sin = Math.sin(s.aim) * alive;
  const cos = Math.cos(s.aim) * alive;
  const pull = lash * 0.05 - wrench * 0.05 - coil * (1 - lash) * 0.025;
  p.frame.x += sin * pull;
  p.frame.z += cos * pull;
  const pitch = lash * 0.09 - wrench * 0.12 - coil * (1 - lash) * 0.06;
  p.frame.rx += pitch * cos;
  p.frame.rz -= pitch * sin;
  p.frame.y += -0.02 * coil * (1 - lash) + 0.012 * wrench - 0.05 * limp;
  const swell = 1 + breath(s) * 0.018 + coil * 0.03 * (1 - lash) - wrench * 0.02;
  p.body.sx = p.body.sz = swell + limp * 0.06;
  p.body.sy = (2 - swell) * (1 - 0.4 * limp);
  poseLegs(p, s, up, Math.max(lash, coil * 0.5));
}
