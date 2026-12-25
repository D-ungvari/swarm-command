import { isBunker, unloadAll } from './CargoSystem';
import { isOverlord, UnitType } from '../constants';
import { type World, hasComponentsIncludingDead, entityExists } from '../ecs/world';
import { disposeEntity, markEntityDead } from '../ecs/EntityLifecycle';
import {
  POSITION, HEALTH, BUILDING, UNIT_TYPE,
  posX, posY, faction, hpCurrent, hpMax,
  unitType,
  addonPending, addonType, buildingType, buildState, builderEid, RESOURCE, resourceRemaining, supplyProvided, supplyCost, vanished, calledOff, expiresAt, mindHome,
  commandMode, workerState, workerTargetEid,
  deathTime, renderWidth, renderHeight,
  cargoCount, loadedInto,
} from '../ecs/components';
import { BUILDING_DEFS } from '../data/buildings';
import { vacateGround } from '../map/Footprint';
import { clearBuildingTiles, worldToTile } from '../map/MapData';
import { isAddon } from '../data/mobileStructures';
import { dropAddon, isGasBuilding } from './Construction';
import { geyserUnder } from './GatherSystem';
import { takesMoves } from './MobileStructures';
import { BuildingType, BuildState, CommandMode, WorkerState, Faction } from '../constants';
import type { PlayerResources } from '../types';
import type { MapData } from '../map/MapData';
import type { SimulationEventSink } from '../simulation/SimulationEvents';

export interface DeathEvent {
  x: number;
  y: number;
  faction: number;
  time: number;
  size: number; // max(renderWidth, renderHeight) for scale-dependent effects
  unitType: number; // UnitType for unit-specific death visuals
}

/** Bounded array of recent death events for rendering effects */
export const MAX_DEATH_EVENTS = 64;
export const deathEvents: DeathEvent[] = [];

export const DEATH_EVENT_LIFETIME = 0.8; // seconds
const DEATH_ANIM_DURATION = 0.3; // seconds — shrink/fade before removal

/** The ground under a structure is free the moment it dies, before the ruin has gone. */
function giveBackGround(world: World, eid: number, map: MapData): void {
  const type = buildingType[eid];
  if (!BUILDING_DEFS[type]) return;
  // One that dies in the air or on foot has given its ground back already,
  // and an add-on that a structure took over goes on standing there as part of it
  if (!takesMoves(eid) && !(vanished[eid] === 1 && isAddon(type))) {
    const tile = worldToTile(posX[eid], posY[eid]);
    vacateGround(map, type, tile.col, tile.row);
  }
  const geyser = isGasBuilding(type) ? geyserUnder(world, posX[eid], posY[eid]) : 0;
  if (geyser > 0) resourceRemaining[geyser] = resourceRemaining[eid];
}

/**
 * Removes entities with HP <= 0 and records death events.
 * Runs every tick after CombatSystem.
 */
export function deathSystem(
  world: World,
  gameTime: number,
  map?: MapData,
  resources?: Record<number, PlayerResources>,
  dt: number = 0,
  events?: SimulationEventSink,
): void {
  // Terran building burn: completed buildings below 33% HP lose 2 HP/s
  if (dt > 0) {
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponentsIncludingDead(world, eid, BUILDING | HEALTH)) continue;
      if (faction[eid] !== Faction.Terran) continue;
      if (buildState[eid] !== BuildState.Complete) continue;
      if (hpCurrent[eid] <= 0) continue;
      if (hpMax[eid] > 0 && hpCurrent[eid] < hpMax[eid] * 0.33) {
        hpCurrent[eid] -= 2 * dt;
      }
    }
  }

  const bits = POSITION | HEALTH;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponentsIncludingDead(world, eid, bits)) continue;
    if (hpCurrent[eid] > 0) continue;

    // Stop all later systems from treating the entity as live immediately; retain
    // components and position until the death presentation window expires.
    markEntityDead(world, eid);

    // --- Pass 1: Start death animation for newly-dead entities ---
    if (deathTime[eid] === 0) {
      deathTime[eid] = gameTime;
      if (map && hasComponentsIncludingDead(world, eid, BUILDING)) giveBackGround(world, eid, map);

      // A bunker falls apart around its garrison, which walks away
      if (isBunker(eid) && cargoCount[eid] > 0 && map) unloadAll(world, eid, map);
      // Transport death: kill all loaded cargo
      if (cargoCount[eid] > 0) {
        for (let cargo = 1; cargo < world.nextEid; cargo++) {
          if (loadedInto[cargo] === eid) {
            hpCurrent[cargo] = 0;
            // Cargo may have a lower EID and already passed the outer death loop.
            // Invalidate it here so it cannot act until the next lifecycle pass.
            markEntityDead(world, cargo);
            loadedInto[cargo] = 0;
          }
        }
        cargoCount[eid] = 0;
      }

      if (vanished[eid] === 1) continue;

      // Record death event for visual effects
      events?.emit({
        type: 'death',
        x: posX[eid],
        y: posY[eid],
        // A unit under a Neural Parasite dies for the side it came from
        faction: mindHome[eid] || faction[eid],
        time: gameTime,
        size: Math.max(renderWidth[eid] || 12, renderHeight[eid] || 12),
        unitType: hasComponentsIncludingDead(world, eid, UNIT_TYPE) ? unitType[eid] : 0,
        ...(calledOff[eid] === 1 || expiresAt[eid] > 0 ? { noLoss: true as const } : {}),
      });
      events?.emit({ type: 'sound', cue: 'death' });

      // Camera shake on large unit/building deaths
      const unitSize = Math.max(renderWidth[eid] || 12, renderHeight[eid] || 12);
      if (hasComponentsIncludingDead(world, eid, BUILDING)) {
        events?.emit({ type: 'camera-shake', amount: 6 }); // buildings always shake hard
      } else if (unitSize >= 24) {
        events?.emit({ type: 'camera-shake', amount: unitSize * 0.15 }); // large units: Ultralisk, BC, Thor
      }
    }

    // --- Pass 2: Remove entities whose death animation has finished ---
    if (gameTime - deathTime[eid] < DEATH_ANIM_DURATION) continue;

    // Building cleanup: clear tiles, release supply, release builder
    if (hasComponentsIncludingDead(world, eid, BUILDING) && map) {
      const bType = buildingType[eid];
      const bDef = BUILDING_DEFS[bType];
      if (bDef) {
        const tile = worldToTile(posX[eid], posY[eid]);
        // For destructible rocks, zero out the HP entry (tile type is reset by clearBuildingTiles)
        if (bType === BuildingType.Rock) {
          const idx = tile.row * map.cols + tile.col;
          map.destructibleHP[idx] = 0;
        }
        if (addonType[eid] > 0 || addonPending[eid] > 0) dropAddon(eid, map);
      }
      // Zerg building destroyed — mark creep for re-spread
      // Release supply
      if (supplyProvided[eid] > 0 && resources) {
        const fac = faction[eid];
        if (resources[fac]) {
          resources[fac].supplyProvided -= supplyProvided[eid];
        }
      }
      // Release builder SCV
      const builder = builderEid[eid];
      if (builder > 0 && entityExists(world, builder)) {
        commandMode[builder] = CommandMode.Idle;
        workerState[builder] = WorkerState.Idle;
        workerTargetEid[builder] = -1;
      }
    }

    // Where a mineral field is used up the way is free
    if (map && hasComponentsIncludingDead(world, eid, RESOURCE) && !hasComponentsIncludingDead(world, eid, BUILDING)) {
      const tile = worldToTile(posX[eid], posY[eid]);
      clearBuildingTiles(map, tile.col, tile.row, 2, 1);
    }

    if (resources && !hasComponentsIncludingDead(world, eid, BUILDING) && isOverlord(unitType[eid])) {
      const res = resources[faction[eid]];
      if (res) res.supplyProvided -= 8;
    }

    // Release supply used by the unit
    if (resources && supplyCost[eid] > 0) {
      const fac = faction[eid];
      if (resources[fac]) {
        resources[fac].supplyUsed -= supplyCost[eid];
      }
    }

    // Clean up entity
    disposeEntity(world, eid);
  }
}
