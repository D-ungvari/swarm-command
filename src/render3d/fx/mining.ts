import { UnitType } from '../../constants';
import type { Vec3 } from '../kit';

/** How a miner's tool reaches: tiles ahead of its middle and to its left at the bite, and the point of the model that bites. */
export interface Tool { ahead: number; side: number; part: string; tip: Vec3; steel: boolean }
export const TOOLS: Partial<Record<UnitType, Tool>> = {
  [UnitType.SCV]: { ahead: 0.6, side: -0.08, part: 'spark', tip: [-0.35, 0.4, 0.49], steel: true },
  [UnitType.MULE]: { ahead: 0.86, side: 0, part: 'spark', tip: [0, 0.45, 0.8], steel: true },
  [UnitType.Drone]: { ahead: 0.58, side: 0, part: 'mandL', tip: [0.03, 0.184, 0.478], steel: false },
};

/** Half width and half depth of a mineral patch, where a tool meets it. */
const PATCH_HALF_WIDTH = 0.76;
const PATCH_HALF_DEPTH = 0.3;
/** Nobody is drawn further than this from where the rules have it. */
const MOST_FORWARD = 1;
const MOST_BACK = 0.35;

/** Each patch lies a little askew, within the two tiles it covers. */
export function patchYaw(eid: number): number { return ((eid * 29) % 7) * 0.03 - 0.09; }

/** Tiles from the middle of a patch to its rim in the direction (ux, uz). */
export function patchRim(yaw: number, ux: number, uz: number): number {
  const across = ux * Math.cos(yaw) - uz * Math.sin(yaw);
  const deep = ux * Math.sin(yaw) + uz * Math.cos(yaw);
  return 1 / Math.hypot(across / PATCH_HALF_WIDTH, deep / PATCH_HALF_DEPTH);
}

export interface Reach { x: number; z: number }

/** How far a miner at (x, z) is to be moved so that its tool meets the patch at (px, pz). */
export function reachFor(tool: Tool, x: number, z: number, px: number, pz: number, yaw: number, out: Reach): void {
  const away = Math.max(0.01, Math.hypot(px - x, pz - z));
  const ux = (px - x) / away;
  const uz = (pz - z) / away;
  const rim = patchRim(yaw, ux, uz);
  const length = Math.max(-MOST_BACK, Math.min(MOST_FORWARD, away - rim - tool.ahead));
  out.x = ux * length - uz * tool.side;
  out.z = uz * length + ux * tool.side;
}
