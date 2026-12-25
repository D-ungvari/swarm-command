import { TILE_SIZE } from '../constants';
import { CLIFF_JUMP } from '../data/cliffJump';
import {
  getPathWaypoint, jumpFromX, jumpFromY, jumpLength, jumpTime, jumpToX, jumpToY, movePathIndex, posX, posY, velX, velY,
} from '../ecs/components';
import { isCliffFace } from '../map/Cliffs';
import type { MapData } from '../map/MapData';

/** How finely the way is felt for the edge and the landing place. */
const FEEL = TILE_SIZE / 4;
/** It lands this far behind the edge, if there is room. */
const LANDING = TILE_SIZE * 0.4;

const tileOf = (at: number): number => Math.floor(at / TILE_SIZE);
const open = (map: MapData, x: number, y: number): boolean => map.walkable[tileOf(y) * map.cols + tileOf(x)] === 1;

/** Take off when the way to the next waypoint reaches a cliff. Called for whoever `jumpsCliffs`, before its step. */
export function takeOff(eid: number, map: MapData): boolean {
  const next = getPathWaypoint(eid, movePathIndex[eid]);
  if (!next) return false;
  const away = Math.hypot(next[0] - posX[eid], next[1] - posY[eid]);
  const nx = (next[0] - posX[eid]) / away, ny = (next[1] - posY[eid]) / away;
  const range = (map.elevation[tileOf(posY[eid]) * map.cols + tileOf(posX[eid])] === 1 ? CLIFF_JUMP.rangeDown : CLIFF_JUMP.rangeUp) * TILE_SIZE;
  for (let ahead = FEEL; ahead <= range; ahead += FEEL) {
    const reach = Math.min(ahead, away);
    if (isCliffFace(map, tileOf(posX[eid] + nx * reach), tileOf(posY[eid] + ny * reach))) return leap(eid, map);
    if (reach === away) return false;
  }
  return false;
}

/** Follow the way over the cliff to the first ground behind it. */
function leap(eid: number, map: MapData): boolean {
  let x = posX[eid], y = posY[eid];
  let over = false;
  let left = CLIFF_JUMP.furthest * TILE_SIZE;
  for (let index = movePathIndex[eid]; ; index++) {
    const next = getPathWaypoint(eid, index);
    if (!next) return false;
    for (;;) {
      const away = Math.hypot(next[0] - x, next[1] - y);
      if (away < 0.01) break;
      const step = Math.min(FEEL, away);
      const stepX = (next[0] - x) / away, stepY = (next[1] - y) / away;
      x += stepX * step;
      y += stepY * step;
      left -= step;
      if (left < 0) return false;
      if (isCliffFace(map, tileOf(x), tileOf(y))) { over = true; continue; }
      if (!open(map, x, y)) return false;
      if (!over) continue;
      const further = Math.min(LANDING, away - step);
      if (open(map, x + stepX * further, y + stepY * further)) { x += stepX * further; y += stepY * further; }
      launch(eid, map, x, y);
      movePathIndex[eid] = index;
      return true;
    }
  }
}

function launch(eid: number, map: MapData, x: number, y: number): void {
  const fromX = posX[eid], fromY = posY[eid];
  const level = (px: number, py: number): number => (map.elevation[tileOf(py) * map.cols + tileOf(px)] === 1 ? 1 : 0);
  const climb = CLIFF_JUMP.clearance * 2 + (level(fromX, fromY) !== level(x, y) ? CLIFF_JUMP.level : 0);
  jumpFromX[eid] = fromX;
  jumpFromY[eid] = fromY;
  jumpToX[eid] = x;
  jumpToY[eid] = y;
  jumpTime[eid] = 0;
  jumpLength[eid] = CLIFF_JUMP.launch + Math.hypot(Math.hypot(x - fromX, y - fromY) / TILE_SIZE, climb) / CLIFF_JUMP.speed + CLIFF_JUMP.land;
}

/** One tick of a jump. */
export function fly(eid: number, dt: number): void {
  jumpTime[eid] += dt;
  const flight = jumpLength[eid] - CLIFF_JUMP.launch - CLIFF_JUMP.land;
  const done = Math.max(0, Math.min(1, (jumpTime[eid] - CLIFF_JUMP.launch) / flight));
  const dx = jumpToX[eid] - jumpFromX[eid], dy = jumpToY[eid] - jumpFromY[eid];
  posX[eid] = done === 1 ? jumpToX[eid] : jumpFromX[eid] + dx * done;
  posY[eid] = done === 1 ? jumpToY[eid] : jumpFromY[eid] + dy * done;
  velX[eid] = done === 1 ? 0 : dx / flight;
  velY[eid] = done === 1 ? 0 : dy / flight;
  if (jumpTime[eid] >= jumpLength[eid]) jumpLength[eid] = 0;
}
