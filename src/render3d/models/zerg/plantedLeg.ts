import type { PartPose, Vec3 } from '../../kit';

/**
 * Legs that stand out sideways, like a spider's: thigh and shin lie in one upright plane through the hip. The tip is given as a point
 * on the ground and stays there whatever the body does. Hip and shin must be children of the body part, one hanging on the other.
 */
export interface PlantedLeg {
  hip: Vec3;
  /** Resting tip on the ground. */
  foot: Vec3;
  /** Direction of the leg seen from above. */
  yaw: number;
  /** Axis that lifts the leg. */
  ax: number;
  az: number;
  thigh: number;
  shin: number;
  thighAngle: number;
  shinAngle: number;
}

/** `knee` and `foot` are given as [distance from the hip seen from above, height above the ground]. */
export function plantedLeg(hip: Vec3, yaw: number, knee: readonly [number, number], foot: readonly [number, number]): PlantedLeg {
  const ky = knee[1] - hip[1];
  return {
    hip, yaw, foot: [hip[0] + Math.sin(yaw) * foot[0], foot[1], hip[2] + Math.cos(yaw) * foot[0]],
    ax: -Math.cos(yaw), az: Math.sin(yaw),
    thigh: Math.hypot(knee[0], ky), shin: Math.hypot(foot[0] - knee[0], foot[1] - knee[1]),
    thighAngle: Math.atan2(ky, knee[0]), shinAngle: Math.atan2(foot[1] - knee[1], foot[0] - knee[0]),
  };
}

// The body's pose of the leg that is being placed: position of its origin and the sines of its three turns
const body = { x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0, sx: 0, cx: 1, sy: 0, cy: 1, sz: 0, cz: 1 };

/** Call once per frame with the final pose of the body part and its origin, before `plant`. */
export function carry(pose: PartPose, origin: Vec3): void {
  body.ox = origin[0]; body.oy = origin[1]; body.oz = origin[2];
  body.x = origin[0] + pose.x; body.y = origin[1] + pose.y; body.z = origin[2] + pose.z;
  body.sx = Math.sin(pose.rx); body.cx = Math.cos(pose.rx);
  body.sy = Math.sin(pose.ry); body.cy = Math.cos(pose.ry);
  body.sz = Math.sin(pose.rz); body.cz = Math.cos(pose.rz);
}

/** Turn by `angle` about the leg's lifting axis, after a turn by `yaw` about the upright one. */
function turn(pose: PartPose, leg: PlantedLeg, angle: number, yaw: number): void {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const t = 1 - c;
  pose.rx = Math.asin(Math.max(-1, Math.min(1, s * leg.ax)));
  pose.ry = Math.atan2(t * leg.ax * leg.az, t * leg.az * leg.az + c) + yaw;
  pose.rz = Math.atan2(s * leg.az, c);
}

/** Bends the leg so that its tip stands at x, y, z in the model's space. `drop` lowers the hip within the body. */
export function plant(leg: PlantedLeg, upper: PartPose, lower: PartPose, x: number, y: number, z: number, drop = 0): void {
  // Into the body's space
  const dx = x - body.x;
  const dy = y - body.y;
  const dz = z - body.z;
  const x1 = body.cy * dx - body.sy * dz;
  const z1 = body.sy * dx + body.cy * dz;
  const y2 = body.cx * dy + body.sx * z1;
  const z2 = body.cx * z1 - body.sx * dy;
  const vx = body.cz * x1 + body.sz * y2 + body.ox - leg.hip[0];
  const vy = body.cz * y2 - body.sz * x1 + body.oy - leg.hip[1] + drop;
  const vz = z2 + body.oz - leg.hip[2];
  const out = Math.hypot(vx, vz);
  const far = Math.max(Math.abs(leg.thigh - leg.shin) + 1e-4, Math.min(leg.thigh + leg.shin - 1e-4, Math.hypot(out, vy)));
  const scale = far / Math.max(1e-4, Math.hypot(out, vy));
  const cos = (leg.thigh * leg.thigh + far * far - leg.shin * leg.shin) / (2 * leg.thigh * far);
  const up = Math.atan2(vy, out) + Math.acos(Math.max(-1, Math.min(1, cos)));
  const down = Math.atan2(vy * scale - Math.sin(up) * leg.thigh, out * scale - Math.cos(up) * leg.thigh);
  let yaw = Math.atan2(vx, vz) - leg.yaw;
  if (yaw > Math.PI) yaw -= Math.PI * 2; else if (yaw < -Math.PI) yaw += Math.PI * 2;
  upper.y = -drop;
  turn(upper, leg, up - leg.thighAngle, yaw);
  turn(lower, leg, down - leg.shinAngle - (up - leg.thighAngle), 0);
}
