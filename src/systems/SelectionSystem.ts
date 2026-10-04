import { type World, hasComponents } from '../ecs/world';
import {
  POSITION, SELECTABLE,
  posX, posY, renderWidth, renderHeight,
  selected, faction, RENDERABLE, UNIT_TYPE, BUILDING,
  unitType, hpCurrent, buildingType,
} from '../ecs/components';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { Faction } from '../constants';
import type { Viewport } from 'pixi-viewport';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { getSelectionController } from '../input/SelectionController';
import { isTileVisible } from './FogSystem';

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
  viewport: Viewport,
  playerFaction: Faction = Faction.Terran,
  extraTolerance = 0,
  events?: SimulationEventSink,
  controller = getSelectionController(world),
): void {
  controller.bootstrapFromSelectionView();
  for (const cmd of commands) {
    switch (cmd.type) {
      case CommandType.ControlGroupAssign:
        if (cmd.data !== undefined) controller.assignControlGroup(cmd.data, playerFaction);
        break;

      case CommandType.ControlGroupRecall:
        if (cmd.data !== undefined) controller.recallControlGroup(cmd.data, playerFaction);
        break;

      case CommandType.ControlGroupAdd:
        if (cmd.data !== undefined) controller.addSelectionToControlGroup(cmd.data, playerFaction);
        break;

      case CommandType.ControlGroupRecallCenter:
        if (cmd.data !== undefined) controller.recallControlGroup(cmd.data, playerFaction, true);
        break;

      case CommandType.ControlGroupSteal:
        if (cmd.data !== undefined) controller.stealSelectionToControlGroup(cmd.data, playerFaction);
        break;

      case CommandType.Select: {
        // Ctrl+click: buildings → select all of same type; units → filter selection to type
        if (cmd.data === 1) {
          const worldPos = viewport.toWorld(cmd.sx!, cmd.sy!);
          const closest = findUnitAt(world, worldPos.x, worldPos.y, extraTolerance, playerFaction);
          if (closest > 0 && faction[closest] === playerFaction) {
            if (hasComponents(world, closest, BUILDING)) {
              // Building: select ALL of same building type globally
              const bt = buildingType[closest];
              clearSelection(world);
              for (let eid = 1; eid < world.nextEid; eid++) {
                if (!hasComponents(world, eid, BUILDING | SELECTABLE)) continue;
                if (faction[eid] !== playerFaction) continue;
                if (buildingType[eid] !== bt) continue;
                if (hpCurrent[eid] <= 0) continue;
                selected[eid] = 1;
              }
            } else if (hasComponents(world, closest, UNIT_TYPE)) {
              // Unit: filter existing selection to clicked type
              const clickedType = unitType[closest];
              for (let eid = 1; eid < world.nextEid; eid++) {
                if (selected[eid] !== 1) continue;
                if (!hasComponents(world, eid, UNIT_TYPE) || unitType[eid] !== clickedType) {
                  selected[eid] = 0;
                }
              }
            }
          }
          break;
        }
        // Single click — sx/sy are screen coords
        if (!cmd.shiftHeld) clearSelection(world);
        const worldPos = viewport.toWorld(cmd.sx!, cmd.sy!);
        const closest = findUnitAt(world, worldPos.x, worldPos.y, extraTolerance, playerFaction);
        if (closest > 0) {
          const fac = faction[closest];
          if (fac === playerFaction || fac === Faction.None || isTileVisible(posX[closest], posY[closest])) {
            selected[closest] = selected[closest] === 1 && cmd.shiftHeld ? 0 : 1;
          }
        }
        // Play select sound
        let firstType = 0;
        for (let eid2 = 1; eid2 < world.nextEid; eid2++) {
          if (selected[eid2] === 1 && hasComponents(world, eid2, UNIT_TYPE)) {
            firstType = unitType[eid2];
            break;
          }
        }
        if (firstType > 0) {
          events?.emit({ type: 'sound', cue: 'select-unit', unitType: firstType });
          events?.emit({ type: 'sound', cue: 'voice-line', unitType: firstType, action: 'select' });
        } else {
          events?.emit({ type: 'sound', cue: 'select' });
        }
        break;
      }

      case CommandType.DoubleClickSelect: {
        // Double-click: select all on-screen units of same type
        if (!cmd.shiftHeld) clearSelection(world);
        const worldPos = viewport.toWorld(cmd.sx!, cmd.sy!);
        const closest = findUnitAt(world, worldPos.x, worldPos.y, extraTolerance, playerFaction);
        if (closest > 0 && faction[closest] === playerFaction && hasComponents(world, closest, UNIT_TYPE)) {
          selected[closest] = 1;
          const uType = unitType[closest];
          const screenW = viewport.screenWidth;
          const screenH = viewport.screenHeight;
          for (let eid2 = 1; eid2 < world.nextEid; eid2++) {
            if (!hasComponents(world, eid2, POSITION | SELECTABLE | UNIT_TYPE)) continue;
            if (faction[eid2] !== playerFaction) continue;
            if (unitType[eid2] !== uType) continue;
            const screen = viewport.toScreen(posX[eid2], posY[eid2]);
            if (screen.x >= 0 && screen.x <= screenW && screen.y >= 0 && screen.y <= screenH) {
              selected[eid2] = 1;
            }
          }
          events?.emit({ type: 'sound', cue: 'select-unit', unitType: uType });
        }
        break;
      }

      case CommandType.BoxSelect: {
        // Drag box — sx/sy = start screen, sx2/sy2 = end screen
        const startWorld = viewport.toWorld(cmd.sx!, cmd.sy!);
        const endWorld = viewport.toWorld(cmd.sx2!, cmd.sy2!);
        const minX = Math.min(startWorld.x, endWorld.x);
        const maxX = Math.max(startWorld.x, endWorld.x);
        const minY = Math.min(startWorld.y, endWorld.y);
        const maxY = Math.max(startWorld.y, endWorld.y);

        if (!cmd.shiftHeld) clearSelection(world);

        // SC2 box select: if box contains both units and buildings, only select units
        const bits = POSITION | SELECTABLE;
        const unitEids: number[] = [];
        const buildingEids: number[] = [];
        for (let eid = 1; eid < world.nextEid; eid++) {
          if (!hasComponents(world, eid, bits)) continue;
          if (faction[eid] !== playerFaction) continue;
          const x = posX[eid];
          const y = posY[eid];
          if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
            if (hasComponents(world, eid, BUILDING)) {
              buildingEids.push(eid);
            } else {
              unitEids.push(eid);
            }
          }
        }
        const toSelect = unitEids.length > 0 ? unitEids : buildingEids;
        for (const eid of toSelect) selected[eid] = 1;
        events?.emit({ type: 'sound', cue: 'select' });
        break;
      }

      case CommandType.CycleSubgroup:
        controller.cycleSubgroup(playerFaction, cmd.data === -1 ? -1 : 1);
        break;
    }

    if (cmd.type === CommandType.Select || cmd.type === CommandType.DoubleClickSelect || cmd.type === CommandType.BoxSelect) {
      controller.commitSelectionView(true);
    }
  }
}

function clearSelection(world: World): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    selected[eid] = 0;
  }
}

/**
 * Cycle selection through subgroups of the current selection, grouped by unit type.
 * Each Tab press selects only the entities of the next unit type in the current selection.
 */
function findUnitAt(world: World, wx: number, wy: number, extraTolerance = 0, playerFaction = Faction.Terran): number {
  const bits = POSITION | SELECTABLE | RENDERABLE;
  const TOLERANCE = 12;

  // Pass 1: prefer units over buildings
  let closestEid = 0;
  let closestDist = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (faction[eid] !== playerFaction && faction[eid] !== Faction.None && !isTileVisible(posX[eid], posY[eid])) continue;
    if (hasComponents(world, eid, BUILDING)) continue; // skip buildings in pass 1
    const dx = posX[eid] - wx;
    const dy = posY[eid] - wy;
    const halfW = renderWidth[eid] / 2 + TOLERANCE + extraTolerance;
    const halfH = renderHeight[eid] / 2 + TOLERANCE + extraTolerance;
    if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) {
      const dist = dx * dx + dy * dy;
      if (dist < closestDist) { closestDist = dist; closestEid = eid; }
    }
  }
  if (closestEid > 0) return closestEid;

  // Pass 2: fall back to buildings
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (faction[eid] !== playerFaction && faction[eid] !== Faction.None && !isTileVisible(posX[eid], posY[eid])) continue;
    if (!hasComponents(world, eid, BUILDING)) continue; // only buildings in pass 2
    const dx = posX[eid] - wx;
    const dy = posY[eid] - wy;
    const halfW = renderWidth[eid] / 2 + TOLERANCE + extraTolerance;
    const halfH = renderHeight[eid] / 2 + TOLERANCE + extraTolerance;
    if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) {
      const dist = dx * dx + dy * dy;
      if (dist < closestDist) { closestDist = dist; closestEid = eid; }
    }
  }
  return closestEid;
}
