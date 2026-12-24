import type { TilePos } from '../map/layouts';
import {
  enemyStart, findNearestWalkableTile, getResourceTiles, markBuildingTiles, playerStart, spawnRockEntities, tileToWorld, worldToTile, type MapData,
} from '../map/MapData';
import { findPath } from '../map/Pathfinder';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS } from '../data/units';
import { structureCargo } from '../data/cargo';
import { unitRadius } from '../data/bodies';
import { armStructure } from '../systems/BuildSystem';
import type { PlayerResources } from '../types';
import { addEntity, hasComponents, type World } from '../ecs/world';
import {
  ADRENAL_COOLDOWN_MULT, ArmorClass, BuildState, BuildingType, CommandMode, Faction, GAS_COLOR, GAS_PER_GEYSER, LARVA_ON_NEW_HATCHERY,
  MAP_COLS, METABOLIC_BOOST_SPEED, MINERAL_COLOR, MINERAL_PER_PATCH, MINERAL_PER_PATCH_RICH, MUSCULAR_AUGMENTS_SPEED, ResourceType,
  STARTING_LARVA, STARTING_WORKERS, TILE_SIZE, TileType, UnitType, UpgradeType, WorkerState, isHatchType,
} from '../constants';
import {
  POSITION, RESOURCE, WORKER, addBuildingComponents, addResourceComponents, addUnitComponents, addWorkerComponent, armorClass, atkCooldown,
  atkDamage, atkHitCount, atkLastTime, atkRange, atkSplash, baseArmor, bodyRadius, bonusDmg, bonusVsTag, buildProgress, buildState,
  buildTimeTotal, builderEid, buildingType, canTargetAir, canTargetGround, cargoCapacity, cloaked, commandMode, detectionRange, energy,
  faction, hpCurrent, hpMax, isAir, isDetector, killCount, larvaCount, larvaRegenTimer, lastCombatTime, movePathIndex, moveSpeed,
  pendingDamage, posX, posY, prodProgress, prodTimeTotal, prodUnitType, rallyX, rallyY, renderHeight, renderTint, renderWidth,
  resourceRemaining, resourceType, setPath, siegeMode, siegeTransitionEnd, slowEndTime, slowFactor, stimEndTime, supplyCost, supplyProvided,
  targetEntity, unitType, veterancyLevel, workerBaseX, workerBaseY, workerCarrying, workerMineTimer, workerState, workerTargetEid,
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
    const supply = BUILDING_DEFS[type].supplyProvided;
    supplyProvided[eid] = supply;
    this.resources[fac].supplyProvided += supply;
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
      const resTile = worldToTile(posX[bestMineral], posY[bestMineral]);
      const walkable = findNearestWalkableTile(this.map, resTile.col, resTile.row);
      if (walkable) {
        const startTile = worldToTile(posX[eid], posY[eid]);
        const tilePath = findPath(this.map, startTile.col, startTile.row, walkable.col, walkable.row);
        if (tilePath.length > 0) {
          setPath(eid, tilePath.map(([c, r]) => {
            const wp = tileToWorld(c, r);
            return [wp.x, wp.y] as [number, number];
          }));
        }
      }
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
        resourceType[eid] = ResourceType.Mineral;
        // SC2: 4 rich (1800) + 4 normal (1500) per base, repeating
        const amount = (mineralIdx % 8) < 4 ? MINERAL_PER_PATCH_RICH : MINERAL_PER_PATCH;
        mineralIdx++;
        resourceRemaining[eid] = amount;
        hpCurrent[eid] = amount;
        hpMax[eid] = amount;
        renderWidth[eid] = TILE_SIZE - 6;
        renderHeight[eid] = TILE_SIZE - 10;
        renderTint[eid] = MINERAL_COLOR;
      } else {
        resourceType[eid] = ResourceType.Gas;
        resourceRemaining[eid] = GAS_PER_GEYSER;
        hpCurrent[eid] = GAS_PER_GEYSER;
        hpMax[eid] = GAS_PER_GEYSER;
        renderWidth[eid] = TILE_SIZE - 4;
        renderHeight[eid] = TILE_SIZE - 4;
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

    const wp = tileToWorld(col, row);
    posX[eid] = wp.x;
    posY[eid] = wp.y;

    hpCurrent[eid] = def.hp * 0.1; // starts at 10% HP
    hpMax[eid] = def.hp;

    buildingType[eid] = type;
    armorClass[eid] = ArmorClass.Armored;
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
      resourceRemaining[eid] = GAS_PER_GEYSER;
    }

    // Mark tiles as occupied
    // Units walk over a burrowed tumor, but nothing can be built on it
    if (type === BuildingType.CreepTumor) (this.map.tumors ??= new Set()).add(row * this.map.cols + col);
    else markBuildingTiles(this.map, col, row, def.tileWidth, def.tileHeight);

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

    hpCurrent[eid] = def.hp;
    hpMax[eid] = def.hp;
    moveSpeed[eid] = def.speed * TILE_SIZE;
    movePathIndex[eid] = -1;

    atkDamage[eid] = def.damage;
    atkRange[eid] = def.range * TILE_SIZE;
    atkCooldown[eid] = def.attackCooldown;
    atkSplash[eid] = def.splashRadius;
    atkLastTime[eid] = 0;
    // Multi-hit units: Reaper 4×2, Queen 4×2 (ground), Thor 6×4 (Javelin)
    if (type === UnitType.Reaper) atkHitCount[eid] = 2;
    else if (type === UnitType.Queen) atkHitCount[eid] = 2;
    else if (type === UnitType.Thor) atkHitCount[eid] = 4;
    else if (type === UnitType.Banshee || type === UnitType.BroodLord || type === UnitType.Viking || type === UnitType.Liberator) atkHitCount[eid] = 2;
    else atkHitCount[eid] = 1;
    bonusDmg[eid] = def.bonusDamage;
    bonusVsTag[eid] = def.bonusVsTag;
    armorClass[eid] = def.armorClass;
    baseArmor[eid] = def.baseArmor;
    pendingDamage[eid] = 0;
    killCount[eid] = 0;
    targetEntity[eid] = -1;
    commandMode[eid] = 0;
    stimEndTime[eid] = 0;
    slowEndTime[eid] = 0;
    slowFactor[eid] = 0;
    siegeMode[eid] = 0;
    siegeTransitionEnd[eid] = 0;
    lastCombatTime[eid] = 0;
    supplyCost[eid] = def.supply;

    bodyRadius[eid] = unitRadius(type);
    renderWidth[eid] = def.width;
    renderHeight[eid] = def.height;
    renderTint[eid] = def.color;

    faction[eid] = fac;
    unitType[eid] = def.type;
    isAir[eid] = def.isAir;
    canTargetGround[eid] = def.canTargetGround;
    canTargetAir[eid] = def.canTargetAir;
    cloaked[eid] = 0;
    veterancyLevel[eid] = 0;

    // Energy setup for caster units (SC2: casters spawn with 50 energy, Queen with 25)
    if (type === UnitType.Ghost || type === UnitType.Banshee) {
      energy[eid] = 50;
    }
    if (type === UnitType.Raven) {
      energy[eid] = 50;
    }
    if (type === UnitType.Infestor) {
      energy[eid] = 50;
    }
    if (type === UnitType.Viper) {
      energy[eid] = 50;
    }
    if (type === UnitType.Queen) {
      energy[eid] = 25;
    }
    if (type === UnitType.Medivac) {
      cargoCapacity[eid] = 8;
      energy[eid] = 50;
    }
    // Mobile detectors
    if (type === UnitType.Raven || type === UnitType.Overseer) {
      isDetector[eid] = 1;
      detectionRange[eid] = 11 * TILE_SIZE;
    }

    // Overlord provides 8 supply when spawned
    if (type === UnitType.Overlord || type === UnitType.Overseer) {
      const res = this.resources[fac];
      if (res) res.supplyProvided += 8;
    }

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
    const res = this.resources[fac];
    if (res) {
      res.supplyUsed += def.supply;
    }

    // Apply already-researched stat buffs to newly spawned units
    if (res) {
      if (type === UnitType.Marine && res.upgrades[UpgradeType.CombatShield]) {
        hpMax[eid] += 10;
        hpCurrent[eid] += 10;
      }
      if (type === UnitType.Zergling && res.upgrades[UpgradeType.MetabolicBoost]) {
        moveSpeed[eid] += METABOLIC_BOOST_SPEED * TILE_SIZE;
      }
      if (type === UnitType.Zergling && res.upgrades[UpgradeType.AdrenalGlands]) {
        atkCooldown[eid] = Math.round(atkCooldown[eid] * ADRENAL_COOLDOWN_MULT);
      }
      if (type === UnitType.Hydralisk && res.upgrades[UpgradeType.GroovedSpines]) {
        atkRange[eid] += 1 * TILE_SIZE;
      }
      if (type === UnitType.Hydralisk && res.upgrades[UpgradeType.MuscularAugments]) {
        moveSpeed[eid] += MUSCULAR_AUGMENTS_SPEED * TILE_SIZE;
      }
    }

    return eid;
  }
}
