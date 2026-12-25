import { bodyRadius, buildingType, posX, posY } from './components';

/**
 * Gap between two bodies in pixels. Weapon range in SC2 runs edge to edge, so a zergling
 * bites a command center at its wall and not at its core. Structures are square.
 */
export function bodyGap(a: number, b: number): number {
  let dx = Math.abs(posX[a] - posX[b]);
  let dy = Math.abs(posY[a] - posY[b]);
  let round = 0;
  if (buildingType[a] > 0) { dx = Math.max(0, dx - bodyRadius[a]); dy = Math.max(0, dy - bodyRadius[a]); } else round += bodyRadius[a];
  if (buildingType[b] > 0) { dx = Math.max(0, dx - bodyRadius[b]); dy = Math.max(0, dy - bodyRadius[b]); } else round += bodyRadius[b];
  return Math.max(0, Math.sqrt(dx * dx + dy * dy) - round);
}

/** Gap between a body and a point in pixels, 0 when the point is inside. */
export function gapToPoint(eid: number, x: number, y: number): number {
  const dx = Math.abs(posX[eid] - x);
  const dy = Math.abs(posY[eid] - y);
  const r = bodyRadius[eid];
  return buildingType[eid] > 0 ? Math.hypot(Math.max(0, dx - r), Math.max(0, dy - r)) : Math.max(0, Math.hypot(dx, dy) - r);
}
