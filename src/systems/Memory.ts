import { Faction, MEMORY_END, MAP_COLS, MAP_ROWS, MAX_ENTITIES, MAX_LIVE_ENTITIES } from '../constants';
import {
  addonPending, addonType, armorClass, atkCooldown, atkDamage, atkRange, atkSplash, baseArmor, bodyRadius, bonusDmg, bonusVsTag, BUILDING,
  buildingType, buildProgress, buildState, burrowed, canTargetAir, canTargetGround, depotLowered, detectionRange, faction, HEALTH, hpCurrent, hpMax, isAir, isDetector, mobility,
  mobilityUntil, moveSpeed, POSITION, posX, posY, RENDERABLE, renderHeight, renderWidth, resetComponents, resourceRemaining, SELECTABLE, selected, upgradeProgress, upgradeTimeTotal, upgradingTo,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { getSelectionController } from '../input/SelectionController';
import type { MapData } from '../map/MapData';
import { FOG_VISIBLE, fogEpoch, fogGrid, inSight } from './FogSystem';

/*
 * What a player remembers of ground out of sight, like the snapshots of StarCraft II: every enemy structure as it was when it was last seen, until
 * its place is seen again, and the creep. Units and larvae are not remembered.
 *
 * A remembered structure has an id of its own past those of living entities, with the values of the original copied into the component arrays. So the
 * picture, the minimap, the selection and its card read it like any structure, while no system meets it: they all stop at `world.nextEid`.
 */

const FROZEN = [
  addonPending, addonType, armorClass, atkCooldown, atkDamage, atkRange, atkSplash, baseArmor, bodyRadius, bonusDmg, bonusVsTag,
  buildingType, buildProgress, buildState, burrowed, canTargetAir, canTargetGround, depotLowered, detectionRange, faction, hpCurrent, hpMax, isAir, isDetector, mobility,
  mobilityUntil, moveSpeed, posX, posY, renderHeight, renderWidth, resourceRemaining, upgradeProgress, upgradeTimeTotal, upgradingTo,
] as const;
/** A burrowed tumor that was seen this many ticks before its place went dark is remembered too: a scan ends in both ways at about the same time. */
const FRESH = 30;

/** Ids of all remembered structures, in no order. */
export const memories: number[] = [];
/** Creep as last seen, by tile. */
export const creepSeen = new Uint8Array(MAP_COLS * MAP_ROWS);
/** When it was last seen, and which entity it was, by remembered structure. */
export const seenAt = new Float32Array(MAX_ENTITIES);
export const memoryOf = new Int32Array(MAX_ENTITIES);

/** Generation of a structure the viewer has in sight or has just lost from sight, and for how many ticks more that counts. */
const shown = new Uint32Array(MAX_ENTITIES);
const fresh = new Uint8Array(MAX_ENTITIES);
/** Memory of a structure, or 0. */
export const memoryFor = new Int32Array(MAX_ENTITIES);
const originalGeneration = new Uint32Array(MAX_ENTITIES);
const free: number[] = [];
let epoch = -1;
let known: World | null = null;
let eyes = -1;

export const isMemory = (eid: number): boolean => eid >= MAX_LIVE_ENTITIES && eid < MEMORY_END;

/** Whether the viewer has this structure before its eyes. */
export const structureShown = (world: World, eid: number): boolean => shown[eid] !== 0 && shown[eid] === world.generation[eid] && memoryFor[eid] === 0;

function forgetEverything(world: World): void {
  if (known) for (const id of memories) known.allocated[id] = known.alive[id] = known.mask[id] = 0;
  memories.length = free.length = 0;
  for (let id = MEMORY_END - 1; id >= MAX_LIVE_ENTITIES; id--) { free.push(id); selected[id] = 0; }
  creepSeen.fill(0);
  shown.fill(0);
  fresh.fill(0);
  memoryFor.fill(0);
  known = world;
}

function remember(world: World, eid: number, time: number): void {
  const id = free.pop();
  if (id === undefined) return;
  resetComponents(id);
  for (const values of FROZEN) values[id] = values[eid];
  world.generation[id] = (world.generation[id] + 1) >>> 0 || 1;
  world.allocated[id] = world.alive[id] = 1;
  world.mask[id] = POSITION | HEALTH | SELECTABLE | RENDERABLE | BUILDING;
  seenAt[id] = time;
  memoryOf[id] = eid;
  memoryFor[eid] = id;
  originalGeneration[id] = world.generation[eid];
  memories.push(id);
  if (selected[eid] === 1) getSelectionController(world).exchange(eid, id);
}

function forget(world: World, at: number): void {
  const id = memories[at];
  memories[at] = memories[memories.length - 1];
  memories.pop();
  const eid = memoryOf[id];
  const same = world.generation[eid] === originalGeneration[id];
  if (memoryFor[eid] === id) memoryFor[eid] = 0;
  if (selected[id] === 1) getSelectionController(world).exchange(id, same && hasComponents(world, eid, SELECTABLE) && inSight(eid) ? eid : 0);
  world.allocated[id] = world.alive[id] = world.mask[id] = 0;
  selected[id] = 0;
  free.push(id);
}

/** Bring the memory up to date with what the viewer sees now. Runs each tick, after the fog and everything that moves or dies. */
export function memorySystem(world: World, map: MapData, viewer: number, time: number): void {
  if (epoch !== fogEpoch || known !== world || eyes !== viewer) { forgetEverything(world); epoch = fogEpoch; eyes = viewer; }

  for (let i = memories.length - 1; i >= 0; i--) {
    const id = memories[i];
    const eid = memoryOf[id];
    // Its place is seen again, or the structure itself is, elsewhere
    const same = world.generation[eid] === originalGeneration[id];
    if (inSight(id, true) || (same && hasComponents(world, eid, BUILDING) && inSight(eid))) forget(world, i);
    // The id has gone to somebody else, who may be remembered too
    else if (!same && memoryFor[eid] === id) memoryFor[eid] = 0;
  }

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === viewer || faction[eid] === Faction.None || !hasComponents(world, eid, POSITION)) continue;
    if (!hasComponents(world, eid, BUILDING)) {
      // Whoever leaves the player's sight leaves the selection
      if (selected[eid] === 1 && !inSight(eid)) getSelectionController(world).exchange(eid, 0);
      continue;
    }
    if (inSight(eid)) { shown[eid] = world.generation[eid]; fresh[eid] = FRESH; continue; }
    if (memoryFor[eid] !== 0 || shown[eid] !== world.generation[eid]) continue;
    if (!inSight(eid, true)) { remember(world, eid, time); shown[eid] = 0; }
    else if (fresh[eid] > 0) fresh[eid]--;
    else { shown[eid] = 0; if (selected[eid] === 1) getSelectionController(world).exchange(eid, 0); }
  }

  const all = viewer === Faction.Zerg;
  for (let i = 0; i < creepSeen.length; i++) if (all || fogGrid[i] === FOG_VISIBLE) creepSeen[i] = map.creepMap[i];
}

