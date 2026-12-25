import { lerp, smooth, type PartPose, type Poses, type Vec3 } from '../../kit';

/**
 * Legs of the infantry. A foot is placed on the ground and the leg above it is solved exactly, whatever the pelvis does, so a planted
 * sole does not move. It lands on its heel, lies flat, and leaves over its toes: the leg then covers more ground than it could with a
 * flat foot, and the steps get longer.
 */

export interface Gait {
  /** Ground covered in two steps, and the share of it each foot stays down. */
  length: number;
  stance: number;
  /** Tiles the foot lands ahead of its place at rest. */
  front: number;
  /** Pitch of the sole when the heel lands and when the toes leave, radians. */
  strike: number;
  push: number;
  /** Extra height of the swing. */
  lift: number;
}

export interface Step { ahead: number; up: number; pitch: number }

/** Share of the stance in which the sole comes down after the heel, and at which the heel begins to rise. */
const FLAT = 0.16;
const RISE = 0.5;

/** One foot at `cycle` (whole numbers: its heel lands). Planted it moves back exactly as fast as the body moves on. */
export function stepAt(out: Step, cycle: number, g: Gait): void {
  const t = cycle - Math.floor(cycle);
  const down = g.length * g.stance;
  if (t < g.stance) {
    const u = t / g.stance;
    out.ahead = g.front - t * g.length;
    out.up = 0;
    out.pitch = u < FLAT ? -g.strike * (1 - u / FLAT) : g.push * smooth((u - RISE) / (1 - RISE));
    return;
  }
  const u = (t - g.stance) / (1 - g.stance);
  // Leaves and lands with part of the speed of the ground
  const drag = -0.35 * g.length * (1 - g.stance);
  out.ahead = lerp(g.front - down, g.front, smooth(u)) + drag * u * (1 - u) * (1 - 2 * u);
  out.up = g.lift * (1 - (2 * u - 1) ** 4);
  out.pitch = u < 0.2 ? g.push * (1 + 0.15 * smooth(u / 0.2)) : lerp(g.push * 1.15, -g.strike, smooth((u - 0.2) / 0.65));
}

type Turn = Float64Array;
const matrix = (): Turn => new Float64Array(9);

/** Yaw, then pitch, then roll, as the parts of a model turn. */
function turned(out: Turn, rx: number, ry: number, rz: number): Turn {
  const cx = Math.cos(rx); const sx = Math.sin(rx);
  const cy = Math.cos(ry); const sy = Math.sin(ry);
  const cz = Math.cos(rz); const sz = Math.sin(rz);
  out[0] = cy * cz + sy * sx * sz; out[1] = -cy * sz + sy * sx * cz; out[2] = sy * cx;
  out[3] = cx * sz; out[4] = cx * cz; out[5] = -sx;
  out[6] = -sy * cz + cy * sx * sz; out[7] = sy * sz + cy * sx * cz; out[8] = cy * cx;
  return out;
}

function times(out: Turn, a: Turn, b: Turn): Turn {
  for (let r = 0; r < 9; r += 3) {
    for (let c = 0; c < 3; c++) out[r + c] = a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6];
  }
  return out;
}

const pelvis = matrix();
const thighTurn = matrix();
const shinTurn = matrix();
const above = matrix();
const legTurn = matrix();
const heading = matrix();
const level = matrix();
const sole = matrix();
const TAU = Math.PI * 2;
const near = (a: number): number => a - TAU * Math.round(a / TAU);

export class Leg {
  /** Thigh and shin at rest. */
  private readonly a: Vec3;
  private readonly c: Vec3;
  /** Length of thigh and shin seen from the side, and the bend of the knee at rest. */
  private readonly thighLength: number;
  private readonly shinLength: number;
  private readonly bend: number;

  /**
   * Joints in model space at rest; `body` is the part the thigh hangs from and `pivot` its joint. `heel` and `toe` are the tiles from
   * the ankle to the ends of the sole, `splay` is how far the boot is modelled turned out (positive toward +X).
   */
  constructor(
    private readonly side: 'L' | 'R', private readonly pivot: Vec3, private readonly hip: Vec3, knee: Vec3, readonly ankle: Vec3,
    private readonly heel: number, private readonly toe: number, private readonly splay = 0,
  ) {
    this.a = [knee[0] - hip[0], knee[1] - hip[1], knee[2] - hip[2]];
    this.c = [ankle[0] - knee[0], ankle[1] - knee[1], ankle[2] - knee[2]];
    this.thighLength = Math.hypot(this.a[1], this.a[2]);
    this.shinLength = Math.hypot(this.c[1], this.c[2]);
    this.bend = Math.atan2(this.a[2] * this.c[1] - this.a[1] * this.c[2], this.a[1] * this.c[1] + this.a[2] * this.c[2]);
  }

  /**
   * Put the foot down with its ankle over (x, z) when flat, `up` above the ground, turned by `yaw`. Pitched soles roll over the heel or
   * the toes, which stay where they are. Write the pose of the body first.
   */
  place(p: Poses, body: PartPose, x: number, z: number, up: number, yaw: number, pitch: number): void {
    const { a, c, pivot, hip, ankle, side, splay } = this;
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const end = pitch > 0 ? -this.toe : this.heel;
    const on = ankle[1] * sp + end * (cp - 1);
    const ax = x + on * Math.sin(yaw + splay);
    const ay = ankle[1] * cp - end * sp + up;
    const az = z + on * Math.cos(yaw + splay);

    // Ankle seen from the hip joint, in the frame of the pelvis
    turned(pelvis, body.rx, body.ry, body.rz);
    const hx = hip[0] - pivot[0]; const hy = hip[1] - pivot[1]; const hz = hip[2] - pivot[2];
    const wx = ax - pivot[0] - body.x - (pelvis[0] * hx + pelvis[1] * hy + pelvis[2] * hz);
    const wy = ay - pivot[1] - body.y - (pelvis[3] * hx + pelvis[4] * hy + pelvis[5] * hz);
    const wz = az - pivot[2] - body.z - (pelvis[6] * hx + pelvis[7] * hy + pelvis[8] * hz);
    const dx = pelvis[0] * wx + pelvis[3] * wy + pelvis[6] * wz;
    const dy = pelvis[1] * wx + pelvis[4] * wy + pelvis[7] * wz;
    const dz = pelvis[2] * wx + pelvis[5] * wy + pelvis[8] * wz;

    // Knee from the distance, then swing the bent leg onto the ankle
    const lx = a[0] + c[0];
    const { thighLength: l1, shinLength: l2, bend } = this;
    const cos = (dx * dx + dy * dy + dz * dz - lx * lx - l1 * l1 - l2 * l2) / (2 * l1 * l2);
    const fold = Math.acos(Math.max(-1, Math.min(0.9995, cos)));
    const knee = near(bend + (bend > 0 ? -fold : fold));
    const ck = Math.cos(knee);
    const sk = Math.sin(knee);
    const ly = a[1] + c[1] * ck - c[2] * sk;
    const lz = a[2] + c[1] * sk + c[2] * ck;
    const sideways = Math.max(-0.95, Math.min(0.95, dx / Math.hypot(lx, ly))) * Math.hypot(lx, ly);
    const hang = -Math.sqrt(lx * lx + ly * ly - sideways * sideways);
    const thigh = p[side === 'L' ? 'thighL' : 'thighR'];
    const shin = p[side === 'L' ? 'shinL' : 'shinR'];
    const foot = p[side === 'L' ? 'footL' : 'footR'];
    thigh.rz = near(Math.atan2(hang, sideways) - Math.atan2(ly, lx));
    thigh.rx = near(Math.atan2(dz, dy) - Math.atan2(lz, hang));
    thigh.ry = 0;
    shin.rx = knee;

    // What is left turns the boot
    times(above, pelvis, turned(thighTurn, thigh.rx, 0, thigh.rz));
    times(legTurn, above, turned(shinTurn, knee, 0, 0));
    times(sole, turned(heading, pitch, yaw + splay, 0), turned(level, 0, -splay, 0));
    const f = (row: number, column: number): number => legTurn[row] * sole[column] + legTurn[row + 3] * sole[column + 3] + legTurn[row + 6] * sole[column + 6];
    foot.rx = Math.asin(Math.max(-1, Math.min(1, -f(1, 2))));
    foot.ry = Math.atan2(f(0, 2), f(2, 2));
    foot.rz = Math.atan2(f(1, 0), f(1, 1));
  }
}

/** Where a foot stands beyond the plain walk. */
export interface Stance {
  /** 0..1: how much of the walk is seen, and -1..1 how fast the body turns on the spot. */
  walk: number;
  pivot: number;
  /** Tiles the renderer counts for every radian of a turn, see `turnEdge`. */
  edge: number;
}

/** The renderer counts the ground covered in a turn at this share of `meta.radius` (`TURN_STEP` in EntityRenderer.ts). */
export const turnEdge = (radius: number): number => radius * 0.6;
/**
 * Steps in a turn for each one the same ground takes in a walk: that close to the middle of the body a full step would twist the legs by
 * more than 60 degrees. Has to be odd, so that the feet still take turns.
 */
export const TURN_PACE = 3;

const step: Step = { ahead: 0, up: 0, pitch: 0 };
const round: Step = { ahead: 0, up: 0, pitch: 0 };

/**
 * One foot of a walking, standing or turning trooper, `forward` and `wide` tiles from its place at rest and turned by `out`. Turning on
 * the spot, a planted foot stays put while the body comes round over it. `heel` raises the heel for a kneeling leg, radians.
 */
export function tread(p: Poses, leg: Leg, gait: Gait, cycle: number, { walk, pivot, edge }: Stance, forward: number, wide: number, out: number, heel = 0): void {
  stepAt(step, cycle, gait);
  stepAt(round, cycle * TURN_PACE, gait);
  const spin = Math.abs(pivot) * 0.7;
  const yaw = (pivot * (round.ahead - gait.front + (gait.length * gait.stance) / 2)) / (edge * TURN_PACE);
  const x = leg.ankle[0] + (leg.ankle[0] > 0 ? wide : -wide);
  const z = leg.ankle[2] + forward + step.ahead * walk;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  leg.place(p, p.hips, x * cos + z * sin, z * cos - x * sin, step.up * walk + round.up * spin, yaw + out, step.pitch * walk + round.pitch * spin + heel);
}

const joint = matrix();

/** Move a point of a part along with that part. */
export function carry(point: Float64Array, pose: PartPose, pivot: Vec3): void {
  turned(joint, pose.rx, pose.ry, pose.rz);
  const x = point[0] - pivot[0];
  const y = point[1] - pivot[1];
  const z = point[2] - pivot[2];
  point[0] = joint[0] * x + joint[1] * y + joint[2] * z + pivot[0] + pose.x;
  point[1] = joint[3] * x + joint[4] * y + joint[5] * z + pivot[1] + pose.y;
  point[2] = joint[6] * x + joint[7] * y + joint[8] * z + pivot[2] + pose.z;
}
