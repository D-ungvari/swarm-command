import type { PartPose } from '../../kit';

/**
 * Turn a limb that stands out from the middle of a machine in direction `out` (yaw in radians): `pitch` tips it outward and down in
 * its own plane, `yaw` swings it round the vertical. Joints further out on the same limb take a pitch only.
 */
export function swing(pose: PartPose, out: number, pitch: number, yaw = 0): void {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  const cosOut = Math.cos(out);
  const sinOut = Math.sin(out);
  const cosTo = Math.cos(out + yaw);
  const sinTo = Math.sin(out + yaw);
  pose.rx = Math.asin(s * cosOut);
  pose.rz = Math.atan2(-s * sinOut, c);
  pose.ry = Math.atan2(sinTo * c * cosOut - cosTo * sinOut, cosTo * c * cosOut + sinTo * sinOut);
}
