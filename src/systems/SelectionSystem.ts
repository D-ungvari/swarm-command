import { type World, hasComponents } from '../ecs/world';
import {
  POSITION, SELECTABLE,
  posX, posY, renderWidth, renderHeight,
  selected, faction, RENDERABLE, UNIT_TYPE, BUILDING,
  unitType, hpCurrent, buildingType,
} from '../ecs/components';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { Faction } from '../constants';
import type { CameraView } from '../input/CameraView';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { kindOf } from '../input/Subgroups';
import { getSelectionController, type SelectionController } from '../input/SelectionController';
import { isTileVisible } from './FogSystem';
import { forEachEgg, isEgg } from './Eggs';
import { isMemory } from './Memory';

// Session state lives in the world-owned SelectionController.

export interface ControlGroupSlot {
  count: number;
  types: Record<number, number>; // unitType → alive count
  eids: number[];                // alive entity IDs
}

/** Get detailed info for all 10 control groups (0-9), filtering dead entities. */
export function getControlGroupInfo(world: World, playerFaction = Faction.Terran): Array<ControlGroupSlot> {
  return getSelectionController(world).getControlGroupInfo(playerFaction);
}

/** Get the last recalled control group number, or -1 if none. */
export function getLastActiveGroup(world: World): number { return getSelectionController(world).getLastActiveGroup(); }

/** Get the current subgroup cycling index (for Tab breadcrumb display). */
export function getActiveSubgroupIndex(world: World): number { return getSelectionController(world).getActiveSubgroupIndex(); }

/** Get the active subgroup's unit type, or -1 if no subgroup focus. */
export function getActiveSubgroupType(world: World, playerFaction: Faction): number {
  return getSelectionController(world).getActiveSubgroupType(playerFaction);
}

/** Remove all entities of a specific unitType from a control group. */
export function removeTypeFromControlGroup(world: World, groupIndex: number, ut: number): void {
  getSelectionController(world).removeTypeFromControlGroup(groupIndex, ut);
}

/**
 * Handles click and drag-box unit selection.
 * Selects owned units/buildings, neutral resources, and visible enemies for read-only inspection.
 */
export function selectionSystem(
  world: World,
  commands: GameCommand[],
  viewport: CameraView,
  playerFaction: Faction = Faction.Terran,
  extraTolerance = 0,
  events?: SimulationEventSink,
  controller = getSelectionController(world),
): void {
  controller.bootstrapFromSelectionView();
  for (const cmd of commands) {
    let changed = false;
    switch (cmd.type) {
      case CommandType.ControlGroupAssign:
        if (cmd.data !== undefined) controller.assignControlGroup(cmd.data, playerFaction);
        break;

      case CommandType.ControlGroupRecall:
        if (cmd.data !== undefined) controller.recallControlGroup(cmd.data, playerFaction);
        recalled(world, controller, events);
        break;

      case CommandType.ControlGroupAdd:
        if (cmd.data !== undefined) controller.addSelectionToControlGroup(cmd.data, playerFaction);
        break;

      case CommandType.ControlGroupRecallCenter:
        if (cmd.data !== undefined) controller.recallControlGroup(cmd.data, playerFaction, true);
        break;

      case CommandType.ControlGroupSteal:
        if (cmd.data !== undefined) controller.stealSelectionToControlGroup(cmd.data, playerFaction, cmd.shiftHeld ?? false);
        break;

      case CommandType.Select: {
        const clicked = findEntityAt(world, viewport, cmd.sx!, cmd.sy!, extraTolerance, playerFaction);
        // A click on open ground keeps the selection
        if (clicked === 0) break;
        const own = faction[clicked] === playerFaction;
        // Ctrl+click: everything of that type on screen
        if (cmd.data === 1 && own) {
          selectTypeOnScreen(world, viewport, clicked, playerFaction, cmd.shiftHeld ?? false);
        } else if (cmd.shiftHeld) {
          const others = ownedSelection(world, playerFaction);
          // Own forces never mix with enemies or neutral objects
          if (!own && others > 0) break;
          if (own && others === 0) clearSelection();
          selected[clicked] = selected[clicked] === 1 ? 0 : 1;
        } else {
          clearSelection();
          selected[clicked] = 1;
        }
        changed = true;
        announce(world, clicked, own, events);
        break;
      }

      case CommandType.DoubleClickSelect: {
        const clicked = findEntityAt(world, viewport, cmd.sx!, cmd.sy!, extraTolerance, playerFaction);
        if (clicked === 0 || faction[clicked] !== playerFaction) break;
        selectTypeOnScreen(world, viewport, clicked, playerFaction, cmd.shiftHeld ?? false);
        changed = true;
        announce(world, clicked, true, events);
        break;
      }

      case CommandType.BoxSelect: {
        const boxed = findEntitiesInBox(world, viewport, cmd.sx!, cmd.sy!, cmd.sx2!, cmd.sy2!, playerFaction);
        if (boxed.length === 0) break;
        if (!cmd.shiftHeld || ownedSelection(world, playerFaction) === 0) clearSelection();
        for (const eid of boxed) selected[eid] = 1;
        changed = true;
        announce(world, boxed[0], true, events);
        break;
      }

      case CommandType.CycleSubgroup:
        controller.cycleSubgroup(playerFaction, cmd.data === -1 ? -1 : 1);
        break;
    }

    if (changed) controller.commitSelectionView(true);
  }
}

function clearSelection(): void {
  selected.fill(0);
}

function ownedSelection(world: World, playerFaction: Faction): number {
  let count = 0;
  for (let eid = 1; eid < world.nextEid; eid++) if (selected[eid] === 1 && faction[eid] === playerFaction) count++;
  return count;
}

/** A unit answers the control group key too, but patiently: the key is pressed far more often than units are clicked. */
function recalled(world: World, controller: SelectionController, events?: SimulationEventSink): void {
  const eid = controller.getSelectedEntityIds()[0] ?? 0;
  if (eid > 0 && hasComponents(world, eid, UNIT_TYPE)) events?.emit({ type: 'sound', cue: 'select-unit', unitType: unitType[eid], recalled: true });
}

function announce(world: World, eid: number, own: boolean, events?: SimulationEventSink): void {
  if (isEgg(eid)) {
    events?.emit({ type: 'sound', cue: 'select' });
  } else if (own && hasComponents(world, eid, UNIT_TYPE) && unitType[eid] > 0) {
    events?.emit({ type: 'sound', cue: 'select-unit', unitType: unitType[eid] });
  } else if (hasComponents(world, eid, BUILDING)) {
    events?.emit({ type: 'sound', cue: 'select', structureType: buildingType[eid], faction: faction[eid] });
  } else {
    events?.emit({ type: 'sound', cue: 'select' });
  }
}

function selectTypeOnScreen(world: World, view: CameraView, like: number, playerFaction: Faction, add: boolean): void {
  const kind = kindOf(world, like);
  // With Shift on one that is selected, its kind leaves the selection
  if (add && selected[like] === 1) {
    for (let eid = 1; eid < world.nextEid; eid++) if (selected[eid] === 1 && faction[eid] === playerFaction && kindOf(world, eid) === kind) selected[eid] = 0;
    return;
  }
  if (!add || ownedSelection(world, playerFaction) === 0) clearSelection();
  selected[like] = 1;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | SELECTABLE) || faction[eid] !== playerFaction || hpCurrent[eid] <= 0) continue;
    if (kindOf(world, eid) !== kind) continue;
    const at = view.entityScreenBounds ? view.entityScreenBounds(eid) : view.toScreen(posX[eid], posY[eid]);
    if (at && at.x >= 0 && at.x <= view.screenWidth && at.y >= 0 && at.y <= view.screenHeight) selected[eid] = 1;
  }
}

/** Owned entities touched by a screen rectangle: units if there are any, otherwise structures. */
export function findEntitiesInBox(
  world: World, view: CameraView, x0: number, y0: number, x1: number, y1: number, playerFaction: Faction,
): number[] {
  const left = Math.min(x0, x1);
  const right = Math.max(x0, x1);
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  const units: number[] = [];
  const structures: number[] = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, POSITION | SELECTABLE) || faction[eid] !== playerFaction || hpCurrent[eid] <= 0) continue;
    let halfWidth = 0;
    let halfHeight = 0;
    let at: { x: number; y: number };
    if (isEgg(eid)) continue;
    if (view.entityScreenBounds) {
      const bounds = view.entityScreenBounds(eid);
      if (!bounds) continue;
      at = bounds;
      // Touching the body is enough, but not just the edge of its outline
      halfWidth = bounds.halfWidth * 0.7;
      halfHeight = bounds.halfHeight * 0.7;
    } else at = view.toScreen(posX[eid], posY[eid]);
    if (at.x + halfWidth < left || at.x - halfWidth > right || at.y + halfHeight < top || at.y - halfHeight > bottom) continue;
    (hasComponents(world, eid, BUILDING) ? structures : units).push(eid);
  }
  // Eggs come with the box only when it holds no unit, and before any structure
  if (units.length === 0) {
    forEachEgg(world, (id) => {
      const at = view.toScreen(posX[id], posY[id]);
      if (faction[id] === playerFaction && at.x >= left && at.x <= right && at.y >= top && at.y <= bottom) units.push(id);
    });
  }
  return units.length > 0 ? units : structures;
}

function eggAt(world: World, view: CameraView, screenX: number, screenY: number, reach: number, playerFaction: Faction): number {
  let best = 0;
  let nearest = reach;
  forEachEgg(world, (id) => {
    if (faction[id] !== playerFaction && !isTileVisible(posX[id], posY[id])) return;
    const at = view.toScreen(posX[id], posY[id]);
    const distance = Math.hypot(at.x - screenX, at.y - screenY);
    if (distance < nearest) { best = id; nearest = distance; }
  });
  return best;
}

/** Selectable, visible entity under a screen point, or 0. */
export function findEntityAt(
  world: World, view: CameraView, screenX: number, screenY: number, extraTolerance = 0, playerFaction = Faction.Terran,
): number {
  const allowed = (eid: number): boolean => hasComponents(world, eid, POSITION | SELECTABLE | RENDERABLE)
    && (faction[eid] === playerFaction || faction[eid] === Faction.None || isMemory(eid) || isTileVisible(posX[eid], posY[eid]));
  if (view.pickEntity) {
    const hit = view.pickEntity(screenX, screenY, 5 + extraTolerance, allowed);
    // An egg lies small beside its hatchery: a press on it beats the structure behind, never a unit
    if (hit > 0 && !hasComponents(world, hit, BUILDING)) return hit;
    return eggAt(world, view, screenX, screenY, 16 + extraTolerance, playerFaction) || hit;
  }
  const egg = eggAt(world, view, screenX, screenY, 16 + extraTolerance, playerFaction);
  if (egg > 0) return egg;
  const at = view.toWorld(screenX, screenY);
  // Without a renderer: nearest footprint on the ground, units before structures
  for (const structures of [false, true]) {
    let best = 0;
    let bestDistance = Infinity;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!allowed(eid) || hasComponents(world, eid, BUILDING) !== structures) continue;
      const dx = Math.abs(posX[eid] - at.x);
      const dy = Math.abs(posY[eid] - at.y);
      if (dx > renderWidth[eid] / 2 + 12 + extraTolerance || dy > renderHeight[eid] / 2 + 12 + extraTolerance) continue;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) { bestDistance = distance; best = eid; }
    }
    if (best > 0) return best;
  }
  return 0;
}
