import type { TilePos } from '../map/layouts';
import {
  enemyStart, getResourceTiles, playerStart, spawnRockEntities, tileToWorld, type MapData,
} from '../map/MapData';
import { occupyGround, siteCentre } from '../map/Footprint';
import { geyserUnder } from '../systems/GatherSystem';
import { sendTo } from '../map/Routes';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS } from '../data/units';
import { structureCargo } from '../data/cargo';
import { ADDON_BUILDING } from '../data/mobileStructures';
import { tieAddon } from '../ecs/addons';
import { addonSite } from '../systems/Construction';
import { armStructure } from '../systems/BuildSystem';
import { dressUnit } from '../systems/UnitForm';
import { upgradeStructure } from '../systems/UnitTraits';
import type { PlayerResources } from '../types';
import { addEntity, hasComponents, type World } from '../ecs/world';
import {
  type AddonType, ArmorClass, BuildState, BuildingType, CommandMode, Faction, GAS_COLOR, GAS_PER_GEYSER, LARVA_ON_NEW_HATCHERY,
  MAP_COLS, MINERAL_COLOR, MINERAL_PER_PATCH, MINERAL_PER_PATCH_RICH, ResourceType,
  STARTING_LARVA, STARTING_WORKERS, TILE_SIZE, TileType, UnitType, WorkerState, isHatchType, isOverlord,
} from '../constants';
import {
  POSITION, RESOURCE, WORKER, addBuildingComponents, addResourceComponents, addUnitComponents, addWorkerComponent, armorClass,
  atkLastTime, baseArmor, bodyRadius, buildProgress, buildState,
  buildTimeTotal, builderEid, buildingType, cargoCapacity, cloaked, commandMode,
  faction, hpCurrent, hpMax, killCount, larvaCount, larvaRegenTimer, lastCombatTime, movePathIndex,
  pendingDamage, posX, posY, prodProgress, prodTimeTotal, prodUnitType, rallyX, rallyY, renderHeight, renderTint, renderWidth,
  resourceRemaining, resourceType, siegeMode, siegeTransitionEnd, slowEndTime, slowFactor, stimEndTime, supplyCost, supplyProvided,
  targetEntity, veterancyLevel, workerBaseX, workerBaseY, workerCarrying, workerMineTimer, workerState, workerTargetEid,
} from '../ecs/components';

/** Puts units, structures and whole starting positions into a world. Needs no renderer, so matches can run headless. */
export class Spawner {
  constructor(readonly world: World, readonly map: MapData, readonly resources: Record<number, PlayerResources>) {}

  /** Resources, rocks and both starting bases. Workers of the other side go straight to mining; a player sends their own. */
  setUpMatch(home: Faction, bothMine = false): void {
    this.spawnResourceNodes();
    const away = home === Faction.Zerg ? Faction.Terran : Faction.Zerg;
    for (const [owner, hall] of [[home, playerStart(this.map)], [away, enemyStart(this.map)]] as const) {
      if (owner === Faction.Zerg) this.spawnZergBase(hall); else this.spawnTerranBase(hall);
    }
    if (bothMine) this.sendWorkersToMine(home);
    this.sendWorkersToMine(away);
    spawnRockEntities(this.world, this.map);
  }

  /** Place a finished, full-health building, as at match start. */
  spawnCompletedBuilding(type: BuildingType, fac: Faction, col: number, row: number): number {
    const eid = this.spawnBuilding(type, fac, col, row);
    buildState[eid] = BuildState.Complete;
    buildProgress[eid] = 1;
    hpCurrent[eid] = hpMax[eid];
    cargoCapacity[eid] = structureCargo(type);
    armStructure(this.world, eid, BUILDING_DEFS[type]);
    upgradeStructure(eid, this.resources[fac]?.upgrades);
    const supply = BUILDING_DEFS[type].supplyProvided;
    supplyProvided[eid] = supply;
    this.resources[fac].supplyProvided += supply;
    return eid;
  }

  /** Put a finished add-on beside a standing Barracks, Factory or Starport. */
  spawnAddon(host: number, addon: AddonType.TechLab | AddonType.Reactor): number {
    const { col, row } = addonSite(host);
    const eid = this.spawnCompletedBuilding(ADDON_BUILDING[addon], faction[host] as Faction, col, row);
    tieAddon(host, eid);
    return eid;
  }

  /** LotV start: 12 workers lined up between the town hall and its minerals. */
  spawnStartingWorkers(fac: Faction, hall: TilePos): void {
    const centre = tileToWorld(hall.col, hall.row);
    const toMinerals = hall.col < MAP_COLS / 2 ? -1 : 1;
    for (let i = 0; i < STARTING_WORKERS; i++) {
      const along = (i % 6 - 2.5) * TILE_SIZE;
      const out = toMinerals * TILE_SIZE * (4 + Math.floor(i / 6));
      const eid = this.spawnUnitAt(fac === Faction.Zerg ? UnitType.Drone : UnitType.SCV, fac, centre.x + along, centre.y + out);
      workerBaseX[eid] = centre.x;
      workerBaseY[eid] = centre.y;
    }
  }

  spawnTerranBase(hall: TilePos): void {
    this.spawnCompletedBuilding(BuildingType.CommandCenter, Faction.Terran, hall.col, hall.row);
    this.spawnStartingWorkers(Faction.Terran, hall);
  }

  spawnZergBase(hall: TilePos): void {
    const hatchery = this.spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, hall.col, hall.row);
    larvaCount[hatchery] = STARTING_LARVA;
    this.spawnStartingWorkers(Faction.Zerg, hall);
    const centre = tileToWorld(hall.col, hall.row);
    const inward = hall.col < MAP_COLS / 2 ? 1 : -1;
    this.spawnUnitAt(UnitType.Overlord, Faction.Zerg, centre.x + inward * 5 * TILE_SIZE, centre.y + inward * 4 * TILE_SIZE);
  }

  /** Send all idle workers of a given faction to mine the nearest mineral patch. */
  sendWorkersToMine(fac: number): void {
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, WORKER | POSITION)) continue;
      if (faction[eid] !== fac) continue;
      if (workerState[eid] !== WorkerState.Idle) continue;

      // Find nearest mineral patch
      let bestDist = Infinity;
      let bestMineral = -1;
      for (let rid = 1; rid < this.world.nextEid; rid++) {
        if (!hasComponents(this.world, rid, RESOURCE | POSITION)) continue;
        if (resourceType[rid] !== ResourceType.Mineral) continue;
        const dx = posX[rid] - posX[eid];
        const dy = posY[rid] - posY[eid];
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          bestMineral = rid;
        }
      }
      if (bestMineral < 0) continue;

      // Set worker to gather from this mineral
      workerState[eid] = WorkerState.MovingToResource;
      workerTargetEid[eid] = bestMineral;
      commandMode[eid] = CommandMode.Gather;

      // Path the worker to the mineral patch
      sendTo(eid, posX[bestMineral], posY[bestMineral], this.map);
    }
  }

  spawnResourceNodes(): void {
    const tiles = getResourceTiles(this.map);
    let mineralIdx = 0;
    for (const t of tiles) {
      const eid = addEntity(this.world);
      addResourceComponents(this.world, eid);

      const wp = tileToWorld(t.col, t.row);
      posX[eid] = wp.x;
      posY[eid] = wp.y;

      if (t.type === TileType.Minerals) {
        posX[eid] = t.col * TILE_SIZE;
        resourceType[eid] = ResourceType.Mineral;
        // SC2: 4 rich (1800) + 4 normal (1500) per base, repeating
        const amount = (mineralIdx % 8) < 4 ? MINERAL_PER_PATCH_RICH : MINERAL_PER_PATCH;
        mineralIdx++;
        resourceRemaining[eid] = amount;
        hpCurrent[eid] = amount;
        hpMax[eid] = amount;
        renderWidth[eid] = TILE_SIZE * 2 - 6;
        renderHeight[eid] = TILE_SIZE - 6;
        renderTint[eid] = MINERAL_COLOR;
      } else {
        resourceType[eid] = ResourceType.Gas;
        resourceRemaining[eid] = GAS_PER_GEYSER;
        hpCurrent[eid] = GAS_PER_GEYSER;
        hpMax[eid] = GAS_PER_GEYSER;
        renderWidth[eid] = BUILDING_DEFS[BuildingType.Refinery]!.tileWidth * TILE_SIZE;
        renderHeight[eid] = BUILDING_DEFS[BuildingType.Refinery]!.tileHeight * TILE_SIZE;
        renderTint[eid] = GAS_COLOR;
      }

      faction[eid] = Faction.None;
    }
  }

  spawnBuilding(type: BuildingType, fac: Faction, col: number, row: number): number {
    const def = BUILDING_DEFS[type];
    if (!def) throw new Error(`Unknown building type: ${type}`);

    const eid = addEntity(this.world);
    addBuildingComponents(this.world, eid);

    const wp = siteCentre(type, col, row);
    posX[eid] = wp.x;
    posY[eid] = wp.y;

    hpCurrent[eid] = def.hp * 0.1; // starts at 10% HP
    hpMax[eid] = def.hp;

    buildingType[eid] = type;
    armorClass[eid] = ArmorClass.Armored | (def.faction === Faction.Zerg ? ArmorClass.Biological : ArmorClass.Mechanical);
    baseArmor[eid] = type === BuildingType.CreepTumor ? 0 : type === BuildingType.SpineCrawler ? 2 : 1;
    buildState[eid] = BuildState.UnderConstruction;
    buildProgress[eid] = 0;
    buildTimeTotal[eid] = def.buildTime;
    builderEid[eid] = -1;
    rallyX[eid] = -1;
    rallyY[eid] = -1;
    prodUnitType[eid] = 0;
    prodProgress[eid] = 0;
    prodTimeTotal[eid] = 0;
    supplyProvided[eid] = 0;
    supplyCost[eid] = 0;

    bodyRadius[eid] = (Math.min(def.tileWidth, def.tileHeight) * TILE_SIZE) / 2;
    renderWidth[eid] = def.tileWidth * TILE_SIZE;
    renderHeight[eid] = def.tileHeight * TILE_SIZE;
    renderTint[eid] = def.color;

    faction[eid] = fac;

    // Zerg Hatchery/Lair/Hive start with full larva
    if (isHatchType(type)) {
      larvaCount[eid] = LARVA_ON_NEW_HATCHERY;
      larvaRegenTimer[eid] = 0;
    }

    // Gas buildings: store resource data on the building entity
    if (type === BuildingType.Refinery || type === BuildingType.Extractor) {
      resourceType[eid] = ResourceType.Gas;
      const geyser = geyserUnder(this.world, wp.x, wp.y);
      resourceRemaining[eid] = geyser > 0 ? resourceRemaining[geyser] : GAS_PER_GEYSER;
    }

    occupyGround(this.map, type, col, row);

    return eid;
  }

  /** Spawn a unit at world coordinates — used by both demo setup and ProductionSystem */
  spawnUnitAt(type: number, fac: number, x: number, y: number): number {
    const def = UNIT_DEFS[type];
    if (!def) throw new Error(`Unknown unit type: ${type}`);

    const eid = addEntity(this.world);
    addUnitComponents(this.world, eid);

    posX[eid] = x;
    posY[eid] = y;

    faction[eid] = fac;
    const res = this.resources[fac];
    dressUnit(eid, type, res?.upgrades);

    movePathIndex[eid] = -1;
    atkLastTime[eid] = 0;
    pendingDamage[eid] = 0;
    killCount[eid] = 0;
    veterancyLevel[eid] = 0;
    targetEntity[eid] = -1;
    commandMode[eid] = 0;
    stimEndTime[eid] = 0;
    slowEndTime[eid] = 0;
    slowFactor[eid] = 0;
    siegeMode[eid] = 0;
    siegeTransitionEnd[eid] = 0;
    lastCombatTime[eid] = 0;
    cloaked[eid] = 0;

    // Overlord provides 8 supply when spawned
    if (res && isOverlord(type)) res.supplyProvided += 8;

    // Worker setup
    if (type === UnitType.SCV || type === UnitType.Drone || type === UnitType.MULE) {
      addWorkerComponent(this.world, eid);
      workerBaseX[eid] = x;
      workerBaseY[eid] = y;
      workerTargetEid[eid] = -1;
      workerState[eid] = 0;
      workerCarrying[eid] = 0;
      workerMineTimer[eid] = 0;
    }

    // Track supply
    if (res) res.supplyUsed += def.supply;

    return eid;
  }
}
