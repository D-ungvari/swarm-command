import { deployZone, dropAutoTurret, jam, leaveZone, setBurrow, shredArmor, spawnLocusts, rooted } from './SpecialistSystem';
import { plantTumor, type TumorRefusal } from './CreepTumorSystem';
import { board, salvage, unloadAll } from './CargoSystem';
import { isTileVisible } from './FogSystem';
import { calldownMule, callExtraSupplies, canTakeExtraSupplies, isMule, mineralNear, scannerSweep } from './OrbitalSystem';
import { type World, entityRef, hasComponents, resolveEntityRef } from '../ecs/world';
import { resolveCastRange } from './CastOrders';
import {
  ATTACK, WORKER, workerCarrying, POSITION, SELECTABLE, RENDERABLE, UNIT_TYPE, BUILDING, HEALTH, RESOURCE,
  posX, posY, selected, moveTargetX, moveTargetY, hpMax,
  setPath, pathLengths, faction, movePathIndex, unitType, velX, velY,
  targetEntity, commandMode,
  stimEndTime, hpCurrent, moveSpeed, atkCooldown,
  siegeMode, siegeTransitionEnd,
  workerState, resourceType, resourceRemaining,
  rallyX, rallyY, buildState, buildingType, prodUnitType, prodProgress, prodTimeTotal,
  addonPending, addonType, plannedBuilding, plannedCol, plannedRow, upgradingTo, upgradeProgress, upgradeTimeTotal,
  cloaked, burrowed,
  energy, injectQueue, injectTimer, larvaCount,
  isAir, canTargetGround, canTargetAir, atkRange, atkHitCount, atkDamage, bonusDmg, bonusVsTag,
  atkLastTime,
  bileLandTime, bileLandX, bileLandY,
  fungalLandTime, fungalLandX, fungalLandY,
  kd8LandTime, kd8LandX, kd8LandY,
  depotLowered,
  
  lockOnTarget, lockOnEndTime,
  thorMode,
  hellbatMode,
  renderWidth, renderHeight, atkSplash,
  blindingCloudEndTime,
  parasiticBombEndTime, parasiticBombCasterFaction,
  neuralTarget, neuralEndTime, neuralStunEndTime,
  morphTarget, morphProgress, morphTimeTotal,
  cargoCount,
  jumpChannelEnd, jumpCooldownEnd, jumpTargetX, jumpTargetY,
} from '../ecs/components';
import { ADDON_DEFS, productionOrder, UNIT_TECH } from '../data/techTree';
import { canPlace, inBuildRange, queueWorkerTask, startAddon, assignBuilder, startConstruction, workerTasks, type CreateBuilding } from './Construction';
import { cancelLastProduction, enqueueProduction, hasLarvaFor, hasQueueRoom, hasSupplyFor, queuedCount } from './ProductionQueue';
import { UNIT_DEFS } from '../data/units';
import { BUILDING_DEFS } from '../data/buildings';
import { findEnemyAt, findResourceAt, findBuildingAt, findFriendlyAt, findFriendlyBuildingAt, hasCompletedBuilding, findNearbyMinerals } from '../ecs/queries';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import type { MapData } from '../map/MapData';
import { worldToTile, tileToWorld, findNearestWalkableTile, markBuildingTiles, clearBuildingTiles, snapToGeyser } from '../map/MapData';
import { findPath } from '../map/Pathfinder';
import {
  Faction, CommandMode, UnitType, SiegeMode, ResourceType, WorkerState, BuildState, BuildingType, AddonType, ArmorClass, TILE_SIZE, isHatchType, isTownHall, UpgradeType, MORPH_DEFS, TACTICAL_JUMP_CHANNEL, TACTICAL_JUMP_COOLDOWN,
  STIM_DURATION, STIM_HP_COST, STIM_HP_COST_MARAUDER, STIM_SPEED_MULT, STIM_COOLDOWN_MULT, TECHLAB_UNITS,
  SIEGE_PACK_TIME,
  INJECT_LARVA_COST, INJECT_LARVA_TIME, 
  SNIPE_DAMAGE, SNIPE_ENERGY_COST, SNIPE_RANGE,
  EMP_RANGE, EMP_RADIUS, EMP_ENERGY_DRAIN, EMP_ENERGY_COST,
  TRANSFUSE_HEAL, TRANSFUSE_ENERGY_COST, TRANSFUSE_RANGE,
  CAUSTIC_SPRAY_RANGE,
  LOCKON_RANGE, LOCKON_DURATION, LOCKON_COOLDOWN,
  BLINDING_CLOUD_RANGE, BLINDING_CLOUD_RADIUS, BLINDING_CLOUD_DURATION, BLINDING_CLOUD_COST,
  PARASITIC_BOMB_RANGE, PARASITIC_BOMB_DURATION, PARASITIC_BOMB_COST,
  VIPER_CONSUME_RANGE, VIPER_CONSUME_HP_COST, VIPER_CONSUME_ENERGY,
  KD8_COOLDOWN, KD8_DELAY, KD8_RANGE,
  NEURAL_PARASITE_RANGE, NEURAL_PARASITE_DURATION, NEURAL_PARASITE_COST, activePlayerFaction, MAP_COLS, MAP_ROWS, ORBITAL_CALL_COST,
} from '../constants';
import type { PlayerResources } from '../types';
import type { CameraView } from '../input/CameraView';
import { activateMedivacBoost } from './AbilitySystem';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { getUpgradeCost, startResearch } from './UpgradeSystem';
import { weaponRange } from './weapons';
import { assignDropOff } from './DropOff';
import { returnCargo } from './GatherSystem';
import { bodyGap } from '../ecs/bodies';
import type { CommandEffectRejectionReason, CommandEffectResult } from '../simulation/Commands';
import { activateUnitOrder, canAppendOrder, issueSemanticOrder, unitOrders } from '../simulation/Orders';
import { cancelChannels, cancelWorkerActivity, releaseBuilderAssignment, resolveOrderRelationship, setOrderRelationship } from '../simulation/OrderTransitions';

/**
 * Translates queued game commands into move/attack/attack-move commands for selected units.
 * Also handles ability commands (Stim, Siege), rally points, and production.
 */
export function commandSystem(
  world: World,
  commands: GameCommand[],
  viewport: CameraView,
  map: MapData,
  gameTime: number,
  resources?: Record<number, PlayerResources>,
  playerFaction: Faction = Faction.Terran,
  events?: SimulationEventSink,
  createBuilding?: (type: BuildingType, factionId: Faction, col: number, row: number) => number,
): Array<CommandEffectResult | undefined> {
  const effects: Array<CommandEffectResult | undefined> = [];
  runWorkerTasks(world, map);
  const ready = resolveCastRange(world, commands, gameTime, (eid, x, y) => issuePathCommand(world, [eid], x, y, map, CommandMode.Move));
  for (const cmd of ready) {
    let effect: CommandEffectResult | undefined;
    switch (cmd.type) {
      case CommandType.Stop:
        if (cmd.units) {
          for (const eid of cmd.units) if (hasComponents(world, eid, BUILDING)) targetEntity[eid] = -1;
          for (const eid of cmd.units) unitOrders(world).clear(eid);
          stopUnits(world, cmd.units.filter((eid) => !hasComponents(world, eid, BUILDING)));
        }
        break;

      case CommandType.HoldPosition:
        if (cmd.units) {
          for (const eid of cmd.units) {
            const queued = issueSemanticOrder(world, eid, 'HoldPosition', posX[eid], posY[eid], false);
            if (queued.activated) holdUnits(world, [eid]);
          }
        }
        break;

      case CommandType.ReturnCargo:
        if (!bringHome(world, cmd.units ?? [], map).some(({ sent }) => sent)) effect = effectRejected('invalid-state');
        break;

      case CommandType.Patrol: {
        const units = cmd.units ?? [];
        if (units.length === 0) break;
        if (!issuePathCommand(world, units, cmd.wx!, cmd.wy!, map, CommandMode.Patrol, cmd.shiftHeld ?? false)) {
          effect = effectRejected('queue-full');
        }
        emitCommandPing(events, cmd.wx!, cmd.wy!, 0xffaa00, gameTime);
        break;
      }

      case CommandType.Stim:
        if (cmd.units && resources && resources[playerFaction]?.upgrades[UpgradeType.StimPack]) {
          applyStim(world, cmd.units, gameTime);
          events?.emit({ type: 'sound', cue: 'stim-activation' });
        }
        break;

      case CommandType.SiegeToggle:
        if (cmd.units) {
          // data: 1 = into the special form, 2 = back out of it, absent = switch each unit
          const wanted = (inForm: boolean): boolean => cmd.data === undefined || (cmd.data === 1) !== inForm;
          toggleSiegeMode(world, cmd.units.filter((eid) => wanted(siegeMode[eid] !== SiegeMode.Mobile)), gameTime);
          vikingTransform(world, cmd.units.filter((eid) => wanted(isAir[eid] === 1)));
          hellionTransform(cmd.units.filter((eid) => wanted(hellbatMode[eid] === 1)));
          thorModeSwitch(cmd.units.filter((eid) => wanted(thorMode[eid] === 1)));
          events?.emit({ type: 'sound', cue: 'siege-mode' });
        }
        break;

      case CommandType.Cloak:
        if (cmd.units) {
          for (const eid of cmd.units) {
            if (unitType[eid] !== UnitType.Ghost && unitType[eid] !== UnitType.Banshee) continue;
            cloaked[eid] = cmd.data === undefined ? 1 - cloaked[eid] : cmd.data === 1 ? 1 : 0;
          }
          events?.emit({ type: 'sound', cue: 'cloak-toggle' });
        }
        break;

      case CommandType.BanelingBurrow:
        if (cmd.units) {
          for (const eid of cmd.units) {
            if (unitType[eid] !== UnitType.Baneling) continue;
            if (hpCurrent[eid] <= 0) continue;
            if (cmd.data !== undefined && burrowed[eid] === (cmd.data === 1 ? 1 : 0)) continue;
            if (burrowed[eid] === 0) {
              // Burrow: become invisible, stop movement
              burrowed[eid] = 1;
              cloaked[eid] = 1;
              velX[eid] = 0;
              velY[eid] = 0;
              movePathIndex[eid] = -1;
              pathLengths[eid] = 0;
              commandMode[eid] = CommandMode.Idle;
              targetEntity[eid] = -1;
            } else {
              // Unburrow: become visible
              burrowed[eid] = 0;
              cloaked[eid] = 0;
            }
          }
        }
        break;

      case CommandType.RoachBurrow:
        if (cmd.units) {
          for (const eid of cmd.units) {
            if (unitType[eid] !== UnitType.Roach) continue;
            if (hpCurrent[eid] <= 0) continue;
            if (cmd.data !== undefined && burrowed[eid] === (cmd.data === 1 ? 1 : 0)) continue;
            if (burrowed[eid] === 0) {
              // Burrow: become invisible, stop movement
              burrowed[eid] = 1;
              cloaked[eid] = 1;
              velX[eid] = 0;
              velY[eid] = 0;
              movePathIndex[eid] = -1;
              pathLengths[eid] = 0;
              commandMode[eid] = CommandMode.Idle;
              targetEntity[eid] = -1;
            } else {
              // Unburrow: become visible
              burrowed[eid] = 0;
              cloaked[eid] = 0;
            }
          }
        }
        break;

      case CommandType.InjectLarva: {
        if (!cmd.units) break;
        for (const qEid of cmd.units) {
          if (unitType[qEid] !== UnitType.Queen) continue;
          if (hpCurrent[qEid] <= 0) continue;
          if (energy[qEid] < INJECT_LARVA_COST) continue;
          // The hatchery clicked on, or else the nearest one
          let best = 0, bestDist = Infinity;
          const myFac = faction[qEid];
          const refX = cmd.wx ?? posX[qEid];
          const refY = cmd.wy ?? posY[qEid];
          for (let eid = 1; eid < world.nextEid; eid++) {
            if (!hasComponents(world, eid, BUILDING)) continue;
            if (faction[eid] !== myFac) continue;
            if (!isHatchType(buildingType[eid])) continue;
            if (buildState[eid] !== BuildState.Complete) continue;
            const d = (posX[eid] - refX) ** 2 + (posY[eid] - refY) ** 2;
            if (d < bestDist) { bestDist = d; best = eid; }
          }
          if (best === 0) continue;
          energy[qEid] -= INJECT_LARVA_COST;
          if (injectTimer[best] > 0) { injectQueue[best]++; continue; }
          injectTimer[best] = gameTime + INJECT_LARVA_TIME;
        }
        break;
      }

      case CommandType.Yamato: {
        if (!cmd.units) break;
        const YAMATO_RANGE = 10 * TILE_SIZE;
        const YAMATO_COOLDOWN = 71; // seconds
        const YAMATO_DAMAGE = 240;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Battlecruiser) continue;
          if (hpCurrent[eid] <= 0) continue;
          // Use atkLastTime for cooldown tracking (reuse existing field)
          if (atkLastTime[eid] + YAMATO_COOLDOWN > gameTime) continue;
          // Find enemy nearest to click position (or nearest to caster if no click)
          const myFac = faction[eid];
          const yamatoRefX = cmd.wx ?? posX[eid];
          const yamatoRefY = cmd.wy ?? posY[eid];
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | UNIT_TYPE | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 &&
                !(isAir[other] === 1 && !canTargetAir[eid]) && !(isAir[other] === 0 && !canTargetGround[eid]) &&
                dx * dx + dy * dy <= YAMATO_RANGE * YAMATO_RANGE;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | UNIT_TYPE)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            if (isAir[other] === 1 && !canTargetAir[eid]) continue;
            if (isAir[other] === 0 && !canTargetGround[eid]) continue;
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > YAMATO_RANGE * YAMATO_RANGE) continue;
            const dx = posX[other] - yamatoRefX;
            const dy = posY[other] - yamatoRefY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          atkLastTime[eid] = gameTime;
          hpCurrent[bestTgt] = Math.max(0, hpCurrent[bestTgt] - YAMATO_DAMAGE);
          // Emit a large orange-red projectile visual
          events?.emit({ type: 'projectile',
            fromX: posX[eid], fromY: posY[eid],
            toX: posX[bestTgt], toY: posY[bestTgt],
            unitType: UnitType.Battlecruiser,
            speed: 200,
            time: gameTime,
          });
          // Push a distinctive damage event so it's visible
          events?.emit({ type: 'damage-indicator', damage: {
            x: posX[bestTgt],
            y: posY[bestTgt],
            amount: YAMATO_DAMAGE,
            time: gameTime,
            color: 0xff6600,
          } });
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0xff6600, gameTime);
          events?.emit({ type: 'camera-shake', amount: 8 }); // Yamato is the biggest gun — heavy shake
          events?.emit({ type: 'sound', cue: 'yamato' });
        }
        break;
      }

      case CommandType.CorrosiveBile: {
        if (!cmd.units) break;
        const BILE_COOLDOWN = 5; // seconds per-unit
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Ravager) continue;
          if (hpCurrent[eid] <= 0) continue;
          // Use atkLastTime for cooldown tracking
          if (atkLastTime[eid] + BILE_COOLDOWN > gameTime) continue;
          atkLastTime[eid] = gameTime;
          bileLandTime[eid] = gameTime + 2; // 2s travel time
          bileLandX[eid] = cmd.wx!;
          bileLandY[eid] = cmd.wy!;
        }
        emitCommandPing(events, cmd.wx!, cmd.wy!, 0x88ff00, gameTime);
        break;
      }

      case CommandType.KD8Charge: {
        if (!cmd.units) break;
        const KD8_RANGE_PX = KD8_RANGE * TILE_SIZE;
        const KD8_RANGE_SQ = KD8_RANGE_PX * KD8_RANGE_PX;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Reaper) continue;
          if (hpCurrent[eid] <= 0) continue;
          // Cooldown check
          if (atkLastTime[eid] + KD8_COOLDOWN > gameTime) continue;
          // Range check from caster to target location
          const dx = cmd.wx! - posX[eid];
          const dy = cmd.wy! - posY[eid];
          if (dx * dx + dy * dy > KD8_RANGE_SQ) continue;
          atkLastTime[eid] = gameTime;
          kd8LandTime[eid] = gameTime + KD8_DELAY;
          kd8LandX[eid] = cmd.wx!;
          kd8LandY[eid] = cmd.wy!;
        }
        emitCommandPing(events, cmd.wx!, cmd.wy!, 0xff6622, gameTime);
        break;
      }

      case CommandType.FungalGrowth: {
        if (!cmd.units) break;
        const FUNGAL_ENERGY_COST = 100;
        const FUNGAL_COOLDOWN = 10; // seconds per-unit
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Infestor) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < FUNGAL_ENERGY_COST) continue;
          if (atkLastTime[eid] + FUNGAL_COOLDOWN > gameTime) continue;
          energy[eid] -= FUNGAL_ENERGY_COST;
          atkLastTime[eid] = gameTime;
          fungalLandTime[eid] = gameTime + 1; // 1s travel time
          fungalLandX[eid] = cmd.wx!;
          fungalLandY[eid] = cmd.wy!;
        }
        emitCommandPing(events, cmd.wx!, cmd.wy!, 0x00ff44, gameTime);
        break;
      }

      case CommandType.Abduct: {
        if (!cmd.units) break;
        const ABDUCT_RANGE = 9 * TILE_SIZE;
        const ABDUCT_ENERGY_COST = 75;
        const abductClickX = cmd.wx;
        const abductClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Viper) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < ABDUCT_ENERGY_COST) continue;
          // Find enemy nearest to click position within range
          const myFac = faction[eid];
          let tgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 &&
                dx * dx + dy * dy <= ABDUCT_RANGE * ABDUCT_RANGE;
            })
            : 0;
          if (cmd.targetEid === undefined && abductClickX !== undefined && abductClickY !== undefined) {
            let bestDist = Infinity;
            for (let other = 1; other < world.nextEid; other++) {
              if (!hasComponents(world, other, POSITION | HEALTH)) continue;
              if (faction[other] === myFac || faction[other] === 0) continue;
              if (hpCurrent[other] <= 0) continue;
              const dxR = posX[other] - posX[eid];
              const dyR = posY[other] - posY[eid];
              if (dxR * dxR + dyR * dyR > ABDUCT_RANGE * ABDUCT_RANGE) continue;
              const dx = posX[other] - abductClickX;
              const dy = posY[other] - abductClickY;
              const distSq = dx * dx + dy * dy;
              if (distSq < bestDist) { bestDist = distSq; tgt = other; }
            }
          } else if (cmd.targetEid === undefined) {
            tgt = targetEntity[eid]; // fallback: use existing target
          }
          if (tgt < 1) continue;
          if (hpCurrent[tgt] <= 0) continue;
          const adx = posX[tgt] - posX[eid];
          const ady = posY[tgt] - posY[eid];
          if (adx * adx + ady * ady > ABDUCT_RANGE * ABDUCT_RANGE) continue;
          energy[eid] -= ABDUCT_ENERGY_COST;
          // Teleport target next to the Viper
          posX[tgt] = posX[eid] + 2 * TILE_SIZE;
          posY[tgt] = posY[eid];
          movePathIndex[tgt] = -1; // stop movement
          emitCommandPing(events, posX[eid], posY[eid], 0xcc44ff, gameTime);
        }
        break;
      }

      case CommandType.EMP: {
        if (!cmd.units) break;
        const EMP_RANGE_PX = EMP_RANGE * TILE_SIZE;
        const EMP_RADIUS_PX = EMP_RADIUS * TILE_SIZE;
        const EMP_RADIUS_SQ = EMP_RADIUS_PX * EMP_RADIUS_PX;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Ghost) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < EMP_ENERGY_COST) continue;
          // Range check: cast location must be within cast range of the Ghost
          const dxR = cmd.wx! - posX[eid];
          const dyR = cmd.wy! - posY[eid];
          if (dxR * dxR + dyR * dyR > EMP_RANGE_PX * EMP_RANGE_PX) continue;
          energy[eid] -= EMP_ENERGY_COST;
          const myFac = faction[eid];
          // Drain energy from all enemy units in radius
          for (let other = 1; other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | HEALTH)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            const dx = posX[other] - cmd.wx!;
            const dy = posY[other] - cmd.wy!;
            if (dx * dx + dy * dy <= EMP_RADIUS_SQ) {
              energy[other] = Math.max(0, energy[other] - EMP_ENERGY_DRAIN);
            }
          }
          emitCommandPing(events, cmd.wx!, cmd.wy!, 0x00ccff, gameTime);
          break; // only one Ghost casts per command
        }
        break;
      }

      case CommandType.BlindingCloud: {
        if (!cmd.units) break;
        const BC_RANGE_PX = BLINDING_CLOUD_RANGE * TILE_SIZE;
        const BC_RADIUS_PX = BLINDING_CLOUD_RADIUS * TILE_SIZE;
        const BC_RADIUS_SQ = BC_RADIUS_PX * BC_RADIUS_PX;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Viper) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < BLINDING_CLOUD_COST) continue;
          // Range check: cast location must be within cast range of the Viper
          const dxR = cmd.wx! - posX[eid];
          const dyR = cmd.wy! - posY[eid];
          if (dxR * dxR + dyR * dyR > BC_RANGE_PX * BC_RANGE_PX) continue;
          energy[eid] -= BLINDING_CLOUD_COST;
          const myFac = faction[eid];
          // Apply blinding cloud debuff to all enemy GROUND units in radius
          for (let other = 1; other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | HEALTH)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            if (isAir[other] === 1) continue; // ground only
            if (hasComponents(world, other, BUILDING)) continue; // not buildings
            const dx = posX[other] - cmd.wx!;
            const dy = posY[other] - cmd.wy!;
            if (dx * dx + dy * dy <= BC_RADIUS_SQ) {
              blindingCloudEndTime[other] = gameTime + BLINDING_CLOUD_DURATION;
            }
          }
          emitCommandPing(events, cmd.wx!, cmd.wy!, 0x8844ff, gameTime);
          break; // only one Viper casts per command
        }
        break;
      }

      case CommandType.ParasiticBomb: {
        if (!cmd.units) break;
        const PB_RANGE_PX = PARASITIC_BOMB_RANGE * TILE_SIZE;
        const pbClickX = cmd.wx;
        const pbClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Viper) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < PARASITIC_BOMB_COST) continue;
          const myFac = faction[eid];
          // Find enemy AIR unit nearest to click position within cast range
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 && isAir[other] === 1 &&
                dx * dx + dy * dy <= PB_RANGE_PX * PB_RANGE_PX;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | HEALTH)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            if (isAir[other] !== 1) continue; // air only
            // Must be within cast range of the Viper
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > PB_RANGE_PX * PB_RANGE_PX) continue;
            // Pick closest to click position
            const refX = pbClickX ?? posX[eid];
            const refY = pbClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          energy[eid] -= PARASITIC_BOMB_COST;
          parasiticBombEndTime[bestTgt] = gameTime + PARASITIC_BOMB_DURATION;
          parasiticBombCasterFaction[bestTgt] = myFac;
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0xff4488, gameTime);
          break; // only one Viper casts per command
        }
        break;
      }

      case CommandType.ViperConsume: {
        if (!cmd.units) break;
        const CONSUME_RANGE_PX = VIPER_CONSUME_RANGE * TILE_SIZE;
        const consumeClickX = cmd.wx;
        const consumeClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Viper) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] >= 200) continue; // already full energy
          const myFac = faction[eid];
          // Find friendly building nearest to click within range
          let bestTgt = 0;
          let bestDist = Infinity;
          for (let other = 1; other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | HEALTH | BUILDING)) continue;
            if (faction[other] !== myFac) continue;
            if (hpCurrent[other] <= 0) continue;
            if (hpCurrent[other] <= VIPER_CONSUME_HP_COST) continue; // building must survive
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > CONSUME_RANGE_PX * CONSUME_RANGE_PX) continue;
            const refX = consumeClickX ?? posX[eid];
            const refY = consumeClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) { bestDist = distSq; bestTgt = other; }
          }
          if (bestTgt === 0) continue;
          // Drain HP from building, restore energy to Viper
          hpCurrent[bestTgt] -= VIPER_CONSUME_HP_COST;
          energy[eid] = Math.min(200, energy[eid] + VIPER_CONSUME_ENERGY);
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0x66ff44, gameTime);
          break; // one Viper per command
        }
        break;
      }

      case CommandType.Snipe: {
        if (!cmd.units) break;
        const SNIPE_RANGE_PX = SNIPE_RANGE * TILE_SIZE;
        // If click position provided, find enemy nearest to click; else auto-target nearest to caster
        const snipeClickX = cmd.wx;
        const snipeClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Ghost) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < SNIPE_ENERGY_COST) continue;
          const myFac = faction[eid];
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | UNIT_TYPE | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 &&
                dx * dx + dy * dy <= SNIPE_RANGE_PX * SNIPE_RANGE_PX;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | UNIT_TYPE)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            // SC2 LotV Steady Targeting hits all unit types (biological + mechanical)
            // Must be in range of the Ghost
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > SNIPE_RANGE_PX * SNIPE_RANGE_PX) continue;
            // Pick closest to click position (or closest to caster if no click)
            const refX = snipeClickX ?? posX[eid];
            const refY = snipeClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          energy[eid] -= SNIPE_ENERGY_COST;
          hpCurrent[bestTgt] = Math.max(0, hpCurrent[bestTgt] - SNIPE_DAMAGE);
          events?.emit({ type: 'projectile',
            fromX: posX[eid], fromY: posY[eid],
            toX: posX[bestTgt], toY: posY[bestTgt],
            unitType: UnitType.Ghost,
            speed: 400,
            time: gameTime,
          });
          events?.emit({ type: 'damage-indicator', damage: {
            x: posX[bestTgt],
            y: posY[bestTgt],
            amount: SNIPE_DAMAGE,
            time: gameTime,
            color: 0x00ccff,
          } });
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0x00ccff, gameTime);
          events?.emit({ type: 'sound', cue: 'snipe' });
        }
        break;
      }

      case CommandType.Transfuse: {
        if (!cmd.units) break;
        const TRANSFUSE_RANGE_PX = TRANSFUSE_RANGE * TILE_SIZE;
        const transClickX = cmd.wx;
        const transClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Queen) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < TRANSFUSE_ENERGY_COST) continue;
          const myFac = faction[eid];
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return other !== eid && faction[other] === myFac && hpCurrent[other] < hpMax[other] &&
                dx * dx + dy * dy <= TRANSFUSE_RANGE_PX * TRANSFUSE_RANGE_PX;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (other === eid) continue;
            if (!hasComponents(world, other, POSITION | HEALTH)) continue;
            if (faction[other] !== myFac) continue;
            if (hpCurrent[other] <= 0) continue;
            if (hpCurrent[other] >= hpMax[other]) continue;
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > TRANSFUSE_RANGE_PX * TRANSFUSE_RANGE_PX) continue;
            const refX = transClickX ?? posX[eid];
            const refY = transClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          energy[eid] -= TRANSFUSE_ENERGY_COST;
          hpCurrent[bestTgt] = Math.min(hpMax[bestTgt], hpCurrent[bestTgt] + TRANSFUSE_HEAL);
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0x44ff44, gameTime);
          events?.emit({ type: 'sound', cue: 'transfuse' });
        }
        break;
      }

      case CommandType.CausticSpray: {
        if (!cmd.units) break;
        const CAUSTIC_RANGE_PX = CAUSTIC_SPRAY_RANGE * TILE_SIZE;
        const sprayClickX = cmd.wx;
        const sprayClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Corruptor) continue;
          if (hpCurrent[eid] <= 0) continue;
          // Find enemy building nearest to click position within range
          const myFac = faction[eid];
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | HEALTH | BUILDING, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 &&
                dx * dx + dy * dy <= CAUSTIC_RANGE_PX * CAUSTIC_RANGE_PX;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | HEALTH | BUILDING)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            // Must be in range of the Corruptor
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > CAUSTIC_RANGE_PX * CAUSTIC_RANGE_PX) continue;
            // Pick closest to click position
            const refX = sprayClickX ?? posX[eid];
            const refY = sprayClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          // Start channeling: set target, stop movement
          setOrderRelationship(world, 'caustic', eid, bestTgt);
          targetEntity[eid] = -1;
          commandMode[eid] = CommandMode.Idle;
          movePathIndex[eid] = -1;
          velX[eid] = 0;
          velY[eid] = 0;
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0x88ff22, gameTime);
        }
        break;
      }

      case CommandType.LockOn: {
        if (!cmd.units) break;
        const LOCKON_RANGE_PX = LOCKON_RANGE * TILE_SIZE;
        const lockOnClickX = cmd.wx;
        const lockOnClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Cyclone) continue;
          if (hpCurrent[eid] <= 0) continue;
          // Cooldown check (reuse atkLastTime)
          if (atkLastTime[eid] + LOCKON_COOLDOWN > gameTime) continue;
          // Already locked on? Skip
          if (lockOnTarget[eid] >= 0) continue;
          const myFac = faction[eid];
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | UNIT_TYPE | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 &&
                dx * dx + dy * dy <= LOCKON_RANGE_PX * LOCKON_RANGE_PX;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | UNIT_TYPE)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            // Must be in activation range of the Cyclone
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > LOCKON_RANGE_PX * LOCKON_RANGE_PX) continue;
            // Pick closest to click position
            const refX = lockOnClickX ?? posX[eid];
            const refY = lockOnClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          setOrderRelationship(world, 'lock-on', eid, bestTgt);
          lockOnEndTime[eid] = gameTime + LOCKON_DURATION;
          atkLastTime[eid] = gameTime; // set cooldown start
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0xff4444, gameTime);
          events?.emit({ type: 'sound', cue: 'attack-at', x: posX[eid], y: posY[eid] });
        }
        break;
      }

      case CommandType.NeuralParasite: {
        if (!cmd.units) break;
        const NP_RANGE_PX = NEURAL_PARASITE_RANGE * TILE_SIZE;
        const npClickX = cmd.wx;
        const npClickY = cmd.wy;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Infestor) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (energy[eid] < NEURAL_PARASITE_COST) continue;
          // Already channeling? Skip
          if (neuralTarget[eid] >= 0) continue;
          const myFac = faction[eid];
          // Find enemy nearest to click position within cast range
          let bestTgt = cmd.targetEid !== undefined
            ? capturedTarget(world, cmd, POSITION | HEALTH, (other) => {
              const dx = posX[other] - posX[eid];
              const dy = posY[other] - posY[eid];
              return faction[other] !== myFac && faction[other] !== 0 &&
                dx * dx + dy * dy <= NP_RANGE_PX * NP_RANGE_PX;
            })
            : 0;
          let bestDist = Infinity;
          for (let other = 1; cmd.targetEid === undefined && other < world.nextEid; other++) {
            if (!hasComponents(world, other, POSITION | HEALTH)) continue;
            if (faction[other] === myFac || faction[other] === 0) continue;
            if (hpCurrent[other] <= 0) continue;
            // Must be within cast range of the Infestor
            const dxR = posX[other] - posX[eid];
            const dyR = posY[other] - posY[eid];
            if (dxR * dxR + dyR * dyR > NP_RANGE_PX * NP_RANGE_PX) continue;
            // Pick closest to click position
            const refX = npClickX ?? posX[eid];
            const refY = npClickY ?? posY[eid];
            const dx = posX[other] - refX;
            const dy = posY[other] - refY;
            const distSq = dx * dx + dy * dy;
            if (distSq < bestDist) {
              bestDist = distSq;
              bestTgt = other;
            }
          }
          if (bestTgt === 0) continue;
          // Start channel: deduct energy, set neural state, stop Infestor movement
          energy[eid] -= NEURAL_PARASITE_COST;
          setOrderRelationship(world, 'neural', eid, bestTgt);
          neuralEndTime[eid] = gameTime + NEURAL_PARASITE_DURATION;
          neuralStunEndTime[bestTgt] = gameTime + NEURAL_PARASITE_DURATION;
          // Stop Infestor movement (must remain stationary)
          targetEntity[eid] = -1;
          commandMode[eid] = CommandMode.Idle;
          movePathIndex[eid] = -1;
          velX[eid] = 0;
          velY[eid] = 0;
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0xcc44ff, gameTime);
          break; // only one Infestor casts per command
        }
        break;
      }

      case CommandType.DepotLower: {
        if (!cmd.units) break;
        for (const eid of cmd.units) {
          if (!hasComponents(world, eid, BUILDING)) continue;
          if (buildingType[eid] !== BuildingType.SupplyDepot) continue;
          if (buildState[eid] !== BuildState.Complete) continue;
          const tile = worldToTile(posX[eid], posY[eid]);
          const def = BUILDING_DEFS[BuildingType.SupplyDepot];
          if (depotLowered[eid] === 0) {
            // Lower the depot — make tiles walkable
            depotLowered[eid] = 1;
            clearBuildingTiles(map, tile.col, tile.row, def.tileWidth, def.tileHeight);
          } else {
            // Raise the depot — make tiles unwalkable
            depotLowered[eid] = 0;
            markBuildingTiles(map, tile.col, tile.row, def.tileWidth, def.tileHeight);
          }
        }
        break;
      }

      case CommandType.Cancel:
        if (resources) effect = cancelSelectedBuildings(world, resources, cmd.units)
          ? { status: 'applied' } : { status: 'rejected', reason: 'invalid-state' };
        else effect = { status: 'rejected', reason: 'unavailable' };
        break;

      case CommandType.Produce:
        effect = resources
          ? handleProductionCommand(world, cmd, resources)
          : { status: 'rejected', reason: 'unavailable' };
        break;

      case CommandType.BuildPlace:
        effect = executeBuildPlacement(world, cmd, map, resources, playerFaction, createBuilding, gameTime, events);
        break;

      case CommandType.Research:
        effect = executeResearch(world, cmd, resources, playerFaction);
        break;

      case CommandType.Addon:
        effect = executeAddon(world, cmd, resources, playerFaction);
        break;

      case CommandType.BuildingUpgrade:
        effect = executeBuildingUpgrade(world, cmd, resources, playerFaction);
        break;

      case CommandType.CalldownMule:
      case CommandType.ScannerSweep:
      case CommandType.ExtraSupplies:
        effect = executeOrbitalCall(world, cmd, resources, playerFaction, gameTime, events);
        break;

      case CommandType.Morph: {
        // Morph command: data = target UnitType
        if (!cmd.units || !resources) break;
        const morphToType = cmd.data as UnitType;
        const morphDef = MORPH_DEFS.find((def) => def.to === morphToType);
        if (!morphDef) break;
        const morphFac = faction[cmd.units[0]];
        // Check tech requirement
        if (!hasCompletedBuilding(world, morphFac as Faction, morphDef.requires)) break;
        const res = resources[morphFac];
        if (!res) break;
        for (const eid of cmd.units) {
          if (unitType[eid] !== morphDef.from) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (morphTarget[eid] !== 0) continue; // already morphing
          if (res.minerals < morphDef.minerals || res.gas < morphDef.gas) break;
          res.minerals -= morphDef.minerals;
          res.gas -= morphDef.gas;
          // Begin morph: unit becomes immobile cocoon
          morphTarget[eid] = morphDef.to;
          morphProgress[eid] = morphDef.time;
          morphTimeTotal[eid] = morphDef.time;
          commandMode[eid] = CommandMode.Idle;
          movePathIndex[eid] = -1;
          velX[eid] = 0;
          velY[eid] = 0;
        }
        break;
      }

      case CommandType.LoadTransport: {
        // Load: data = target unit to load
        if (!cmd.units) break;
        const loadTarget = cmd.data ?? cmd.targetEid ?? 0;
        if (loadTarget <= 0) break;
        for (const eid of cmd.units) if (board(world, eid, loadTarget)) break;
        break;
      }

      case CommandType.UnloadTransport: {
        if (!cmd.units) break;
        for (const eid of cmd.units) if (hpCurrent[eid] > 0 && cargoCount[eid] > 0) unloadAll(world, eid, map);
        break;
      }

      case CommandType.Burrow: {
        const down = cmd.data !== 2;
        for (const eid of cmd.units ?? []) setBurrow(world, eid, down, gameTime);
        break;
      }

      case CommandType.SpawnLocusts:
        for (const eid of cmd.units ?? []) spawnLocusts(world, eid, cmd.wx!, cmd.wy!, gameTime);
        break;

      case CommandType.DefenderZone:
        for (const eid of cmd.units ?? []) deployZone(world, eid, cmd.wx!, cmd.wy!, gameTime);
        break;

      case CommandType.FighterMode:
        for (const eid of cmd.units ?? []) leaveZone(eid, gameTime);
        break;

      case CommandType.AutoTurret:
        for (const eid of cmd.units ?? []) dropAutoTurret(world, eid, cmd.wx!, cmd.wy!, map, gameTime);
        break;

      case CommandType.InterferenceMatrix:
        for (const eid of cmd.units ?? []) if (jam(world, eid, cmd.targetEid ?? 0, gameTime, events)) break;
        break;

      case CommandType.AntiArmorMissile:
        for (const eid of cmd.units ?? []) if (shredArmor(world, eid, cmd.wx!, cmd.wy!, gameTime, events)) break;
        break;

      case CommandType.PlantTumor:
        if (createBuilding && cmd.wx !== undefined && cmd.wy !== undefined) {
          let refusal: TumorRefusal | null = 'unavailable';
          for (const eid of cmd.units ?? []) {
            refusal = plantTumor(world, eid, cmd.wx, cmd.wy, map, gameTime, createBuilding);
            if (refusal === null) break;
          }
          effect = refusal === null ? { status: 'applied' } : { status: 'rejected', reason: refusal === 'on-cooldown' ? 'unavailable' : refusal };
        }
        break;

      case CommandType.Salvage:
        for (const eid of cmd.units ?? []) salvage(world, eid, map, gameTime);
        break;

      case CommandType.MedivacBoost:
        if (cmd.units) {
          activateMedivacBoost(cmd.units, gameTime);
        }
        break;

      case CommandType.TacticalJump: {
        if (!cmd.units || cmd.wx === undefined || cmd.wy === undefined) break;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Battlecruiser) continue;
          if (hpCurrent[eid] <= 0) continue;
          if (jumpChannelEnd[eid] > 0) continue; // already channeling
          if (jumpCooldownEnd[eid] > gameTime) continue; // on cooldown
          // Start channel
          jumpChannelEnd[eid] = gameTime + TACTICAL_JUMP_CHANNEL;
          jumpCooldownEnd[eid] = gameTime + TACTICAL_JUMP_COOLDOWN;
          jumpTargetX[eid] = cmd.wx;
          jumpTargetY[eid] = cmd.wy;
          // Immobilize during channel
          commandMode[eid] = CommandMode.Idle;
          movePathIndex[eid] = -1;
          velX[eid] = 0;
          velY[eid] = 0;
          emitCommandPing(events, cmd.wx, cmd.wy, 0xff4444, gameTime);
          break; // one BC per command
        }
        break;
      }

      case CommandType.AttackMove: {
        if (!cmd.units?.length) break;
        // Check if clicking on an enemy
        const enemy = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | SELECTABLE | RENDERABLE | HEALTH, (eid) => faction[eid] !== playerFaction && faction[eid] !== 0)
          : findEnemyAt(world, cmd.wx!, cmd.wy!, playerFaction);
        const units = focusStructures(world, cmd.units, enemy);
        if (units.length === 0) {
          if (enemy > 0) emitCommandPing(events, cmd.wx!, cmd.wy!, 0xff8844, gameTime);
          break;
        }
        if (enemy > 0) {
          if (cmd.shiftHeld && units.some((eid) => !canAppendOrder(world, eid))) {
            effect = effectRejected('queue-full');
          } else {
            for (const eid of units) {
              const queued = issueSemanticOrder(world, eid, 'AttackMove', posX[enemy], posY[enemy], cmd.shiftHeld ?? false, enemy);
              if (!queued.accepted) effect = effectRejected('queue-full');
              else if (queued.activated) {
                cancelWorkerActivity(world, eid);
                releaseBuilderAssignment(world, eid);
                cancelChannels(world, eid);
                targetEntity[eid] = enemy;
                commandMode[eid] = CommandMode.AttackTarget;
              }
            }
          }
        } else {
          if (!issuePathCommand(world, units, cmd.wx!, cmd.wy!, map, CommandMode.AttackMove, cmd.shiftHeld ?? false)) {
            effect = effectRejected('queue-full');
          }
        }
        emitCommandPing(events, cmd.wx!, cmd.wy!, 0xff8844, gameTime);
        break;
      }

      case CommandType.Move: {
        // Right-click — CommandSystem reclassifies based on world state
        let units = cmd.units ?? [];
        const wx = cmd.wx!;
        const wy = cmd.wy!;

        // Set rally point for selected buildings
        const selectedBuildings = getSelectedBuildings(world, cmd.units);
        const rallyResource = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | RESOURCE | RENDERABLE, (eid) => resourceRemaining[eid] > 0)
          : findResourceAt(world, wx, wy);
        for (const eid of selectedBuildings) {
          if (BUILDING_DEFS[buildingType[eid]]?.produces.length === 0) continue;
          rallyX[eid] = wx;
          rallyY[eid] = wy;
          setOrderRelationship(world, 'rally', eid, rallyResource);
        }

        if (units.length === 0) break;

        // Check if right-clicking on a mineral patch
        const resource = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | RESOURCE | RENDERABLE, (eid) => resourceRemaining[eid] > 0)
          : findResourceAt(world, wx, wy);
        if (resource > 0 && resourceType[resource] === ResourceType.Mineral) {
          const workers: number[] = [];
          const nonWorkers: number[] = [];
          for (const eid of units) {
            const ut = unitType[eid] as UnitType;
            (ut === UnitType.SCV || ut === UnitType.Drone || ut === UnitType.MULE ? workers : nonWorkers).push(eid);
          }
          // Distribute workers evenly across nearby mineral patches (SC2 smart-gather)
          const nearbyMinerals = findNearbyMinerals(world, wx, wy, 12 * TILE_SIZE);
          const patches = nearbyMinerals.length > 0 ? nearbyMinerals : [resource];

          for (let wi = 0; wi < workers.length; wi++) {
            const eid = workers[wi];
            // Round-robin assignment: each worker gets the next least-saturated patch
            const patch = patches[wi % patches.length];
            if (!cmd.shiftHeld || !queueWorkerTask(world, eid, { kind: 'gather', target: entityRef(world, patch)! })) gatherFrom(world, eid, patch, map);
          }
          if (nonWorkers.length > 0) issuePathCommand(world, nonWorkers, wx, wy, map, CommandMode.Move);
          if (workers.length > 0) emitCommandPing(events, wx, wy, 0x44bbff, gameTime);
          break;
        }

        // Check gas building (Refinery or Extractor)
        let refinery = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | BUILDING, (eid) =>
            (buildingType[eid] === BuildingType.Refinery || buildingType[eid] === BuildingType.Extractor) && resourceRemaining[eid] > 0)
          : findBuildingAt(world, wx, wy, BuildingType.Refinery);
        if (refinery <= 0 && cmd.targetEid === undefined) refinery = findBuildingAt(world, wx, wy, BuildingType.Extractor);
        if (refinery > 0 && resourceRemaining[refinery] > 0) {
          const workers: number[] = [];
          const nonWorkers: number[] = [];
          for (const eid of units) {
            const ut = unitType[eid] as UnitType;
            (ut === UnitType.SCV || ut === UnitType.Drone ? workers : nonWorkers).push(eid);
          }
          for (const eid of workers) {
            if (!cmd.shiftHeld || !queueWorkerTask(world, eid, { kind: 'gather', target: entityRef(world, refinery)! })) gatherFrom(world, eid, refinery, map);
          }
          if (nonWorkers.length > 0) issuePathCommand(world, nonWorkers, wx, wy, map, CommandMode.Move);
          if (workers.length > 0) emitCommandPing(events, wx, wy, 0x44ff66, gameTime);
          break;
        }

        // Check if right-clicking on a friendly building (SCV repair)
        const friendlyBuilding = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | BUILDING | RENDERABLE | HEALTH, (eid) => faction[eid] === playerFaction)
          : findFriendlyBuildingAt(world, wx, wy, playerFaction);
        // Loaded workers sent to a town hall drop their cargo there
        if (friendlyBuilding > 0 && isTownHall(buildingType[friendlyBuilding]) && buildState[friendlyBuilding] === BuildState.Complete && !cmd.shiftHeld) {
          const orders = bringHome(world, units, map);
          if (orders.some(({ sent }) => sent)) {
            units = orders.filter(({ sent }) => !sent).map(({ eid }) => eid);
            emitCommandPing(events, wx, wy, 0x44ff44, gameTime);
            if (units.length === 0) break;
          }
        }
        // Pick up construction where another SCV left off
        if (friendlyBuilding > 0 && buildState[friendlyBuilding] === BuildState.UnderConstruction && playerFaction === Faction.Terran) {
          const builder = resolveOrderRelationship(world, 'builder', friendlyBuilding);
          let nearest = 0;
          let nearestDist = Infinity;
          for (const eid of units) {
            if (unitType[eid] !== UnitType.SCV) continue;
            const distance = Math.hypot(posX[eid] - posX[friendlyBuilding], posY[eid] - posY[friendlyBuilding]);
            if (distance < nearestDist) { nearest = eid; nearestDist = distance; }
          }
          if (nearest > 0) {
            if (builder === null || hpCurrent[builder] <= 0) assignBuilder(world, nearest, friendlyBuilding, map);
            emitCommandPing(events, wx, wy, 0x44ff44, gameTime);
            break;
          }
        }
        if (friendlyBuilding > 0 && hpCurrent[friendlyBuilding] < hpMax[friendlyBuilding]) {
          const scvs: number[] = [];
          const others: number[] = [];
          for (const eid of units) {
            (unitType[eid] === UnitType.SCV || isMule(eid) ? scvs : others).push(eid);
          }
            for (const eid of scvs) {
              cancelWorkerActivity(world, eid);
              releaseBuilderAssignment(world, eid);
              setOrderRelationship(world, 'worker', eid, friendlyBuilding);
            workerState[eid] = WorkerState.Repairing;
            commandMode[eid] = CommandMode.Gather;
            targetEntity[eid] = -1;
            const bldTile = worldToTile(posX[friendlyBuilding], posY[friendlyBuilding]);
            const walkable = findNearestWalkableTile(map, bldTile.col, bldTile.row);
            if (walkable) {
              const startTile = worldToTile(posX[eid], posY[eid]);
              const tilePath = findPath(map, startTile.col, startTile.row, walkable.col, walkable.row);
              if (tilePath.length > 0) {
                setPath(eid, tilePath.map(([c, r]) => { const wp = tileToWorld(c, r); return [wp.x, wp.y] as [number, number]; }));
              }
            }
          }
          if (others.length > 0) issuePathCommand(world, others, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false);
          if (scvs.length > 0) emitCommandPing(events, wx, wy, 0x44ff44, gameTime);
          break;
        }

        // Check if right-clicking on a friendly unit (Medivac heal-follow, SCV repair)
        const friendly = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | HEALTH | UNIT_TYPE, (eid) => faction[eid] === playerFaction && !hasComponents(world, eid, BUILDING))
          : findFriendlyAt(world, wx, wy, playerFaction);
        if (friendly > 0) {
          const medivacs: number[] = [];
          const scvs: number[] = [];
          const others: number[] = [];
          for (const eid of units) {
            if (unitType[eid] === UnitType.Medivac) medivacs.push(eid);
            else if (unitType[eid] === UnitType.SCV || isMule(eid)) scvs.push(eid);
            else others.push(eid);
          }
          if (medivacs.length > 0) {
            issuePathCommand(world, medivacs, posX[friendly], posY[friendly], map, CommandMode.Move);
            emitCommandPing(events, posX[friendly], posY[friendly], 0x00ffff, gameTime);
          }
          // SCV repair: target must be damaged and Terran faction (mechanical)
          if (scvs.length > 0 && hpCurrent[friendly] < hpMax[friendly] && faction[friendly] === Faction.Terran) {
            for (const eid of scvs) {
              cancelWorkerActivity(world, eid);
              releaseBuilderAssignment(world, eid);
              setOrderRelationship(world, 'worker', eid, friendly);
              workerState[eid] = WorkerState.Repairing;
              commandMode[eid] = CommandMode.Gather;
              targetEntity[eid] = -1;
            }
            issuePathCommand(world, scvs, posX[friendly], posY[friendly], map, CommandMode.Move);
            // Re-set worker state after issuePathCommand (it clears workerState to Idle)
            for (const eid of scvs) {
              workerState[eid] = WorkerState.Repairing;
              setOrderRelationship(world, 'worker', eid, friendly);
              commandMode[eid] = CommandMode.Gather;
            }
            emitCommandPing(events, posX[friendly], posY[friendly], 0x44ff44, gameTime);
          } else if (scvs.length > 0) {
            others.push(...scvs);
          }
          if (others.length > 0) {
            issuePathCommand(world, others, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false);
            emitCommandPing(events, wx, wy, cmd.shiftHeld ? 0xffff44 : 0x44ff44, gameTime);
          }
          break;
        }

        // Check enemy — set target and path the closest unit immediately; CombatSystem handles the rest
        const enemy = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | SELECTABLE | RENDERABLE | HEALTH, (eid) => faction[eid] !== playerFaction && faction[eid] !== 0)
          : findEnemyAt(world, wx, wy, playerFaction);
        if (enemy > 0) {
          units = focusStructures(world, units, enemy);
          if (cmd.shiftHeld && units.some((eid) => !canAppendOrder(world, eid))) {
            effect = effectRejected('queue-full');
          } else {
            for (const eid of units) {
              const queued = issueSemanticOrder(world, eid, 'AttackTarget', posX[enemy], posY[enemy], cmd.shiftHeld ?? false, enemy);
              if (!queued.accepted) effect = effectRejected('queue-full');
              else if (queued.activated) {
                cancelWorkerActivity(world, eid);
                releaseBuilderAssignment(world, eid);
                cancelChannels(world, eid);
                activateUnitOrder(world, eid, map);
              }
            }
          }
          emitCommandPing(events, wx, wy, 0xff4444, gameTime);
          break;
        }

        // Plain move
        if (!issuePathCommand(world, units, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false)) {
          effect = effectRejected('queue-full');
        }
        emitCommandPing(events, wx, wy, cmd.shiftHeld ? 0xffff44 : 0x44ff44, gameTime);
        if (units.length > 0) events?.emit({ type: 'sound', cue: 'voice-line', unitType: unitType[units[0]], action: 'command' });
        break;
      }
    }
    effects.push(effect);
  }
  return effects;
}

function capturedTarget(
  world: World,
  command: GameCommand,
  required: number,
  predicate: (eid: number) => boolean,
): number {
  const eid = command.targetEid;
  if (eid === undefined || eid <= 0 || !hasComponents(world, eid, required) || !predicate(eid)) return 0;
  if (hasComponents(world, eid, HEALTH) && hpCurrent[eid] <= 0) return 0;
  return eid;
}

function emitCommandPing(events: SimulationEventSink | undefined, x: number, y: number, color: number, time: number): void {
  events?.emit({ type: 'command-ping', x, y, color, time });
}

export function applyStim(world: World, units: number[], gameTime: number): void {
  for (const eid of units) {
    const ut = unitType[eid] as UnitType;
    if (ut !== UnitType.Marine && ut !== UnitType.Marauder) continue;

    // Already stimmed — just refresh duration
    if (stimEndTime[eid] > gameTime) {
      stimEndTime[eid] = gameTime + STIM_DURATION;
      continue;
    }

    const hpCost = ut === UnitType.Marauder ? STIM_HP_COST_MARAUDER : STIM_HP_COST;

    // Can't stim if it would kill the unit
    if (hpCurrent[eid] <= hpCost) continue;

    // Apply stim
    hpCurrent[eid] -= hpCost;
    stimEndTime[eid] = gameTime + STIM_DURATION;

    const def = UNIT_DEFS[unitType[eid]];
    if (def) {
      moveSpeed[eid] = def.speed * TILE_SIZE * STIM_SPEED_MULT;
      atkCooldown[eid] = def.attackCooldown * STIM_COOLDOWN_MULT;
    }
  }
}

export function toggleSiegeMode(world: World, units: number[], gameTime: number): void {
  for (const eid of units) {
    if (unitType[eid] !== UnitType.SiegeTank) continue;

    const mode = siegeMode[eid] as SiegeMode;

    // Can't interrupt a transition
    if (mode === SiegeMode.Packing || mode === SiegeMode.Unpacking) continue;

    if (mode === SiegeMode.Mobile) {
      // Start unpacking → will become Sieged
      siegeMode[eid] = SiegeMode.Unpacking;
      siegeTransitionEnd[eid] = gameTime + SIEGE_PACK_TIME;
      movePathIndex[eid] = -1; // Stop movement
    } else {
      // Sieged → start packing → will become Mobile
      siegeMode[eid] = SiegeMode.Packing;
      siegeTransitionEnd[eid] = gameTime + SIEGE_PACK_TIME;
    }
  }
}

export function vikingTransform(world: World, units: number[]): void {
  for (const eid of units) {
    if (unitType[eid] !== UnitType.Viking) continue;
    if (hpCurrent[eid] <= 0) continue;

    if (isAir[eid] === 1) {
      // Fighter (air) → Assault (ground)
      isAir[eid] = 0;
      canTargetGround[eid] = 1;
      canTargetAir[eid] = 0;
      atkRange[eid] = 6 * TILE_SIZE;
      atkDamage[eid] = 12;
      atkHitCount[eid] = 1;
      atkCooldown[eid] = 710;
      bonusDmg[eid] = 0;
      bonusVsTag[eid] = -1;
    } else {
      // Assault (ground) → Fighter (air)
      isAir[eid] = 1;
      canTargetGround[eid] = 0;
      canTargetAir[eid] = 1;
      atkRange[eid] = 9 * TILE_SIZE;
      atkDamage[eid] = 20;
      atkHitCount[eid] = 2;
      atkCooldown[eid] = 1430;
      bonusDmg[eid] = 8;
      bonusVsTag[eid] = ArmorClass.Armored;
    }
  }
}

/** Toggle Hellion ↔ Hellbat transformation */
function hellionTransform(units: number[]): void {
  for (const eid of units) {
    if (unitType[eid] !== UnitType.Hellion) continue;
    if (hpCurrent[eid] <= 0) continue;

    if (hellbatMode[eid] === 0) {
      // Hellion → Hellbat (melee mode)
      hellbatMode[eid] = 1;
      const hpRatio = hpCurrent[eid] / hpMax[eid];
      hpMax[eid] = 135;
      hpCurrent[eid] = Math.min(135, Math.round(hpRatio * 135));
      atkDamage[eid] = 18;
      atkRange[eid] = 2 * TILE_SIZE;
      atkCooldown[eid] = 1430;
      moveSpeed[eid] = 3.15 * TILE_SIZE;
      atkSplash[eid] = 1.0;
      bonusDmg[eid] = 0; // +12 only with Infernal Pre-Igniter, which is not in the game
      renderWidth[eid] = 20;
      renderHeight[eid] = 16;
    } else {
      // Hellbat → Hellion (ranged mode)
      hellbatMode[eid] = 0;
      const hpRatio = hpCurrent[eid] / hpMax[eid];
      hpMax[eid] = 90;
      hpCurrent[eid] = Math.min(90, Math.round(hpRatio * 90));
      atkDamage[eid] = 8;
      atkRange[eid] = 5 * TILE_SIZE;
      atkCooldown[eid] = 1790;
      moveSpeed[eid] = 5.95 * TILE_SIZE;
      atkSplash[eid] = 0;
      bonusDmg[eid] = 6;
      renderWidth[eid] = 16;
      renderHeight[eid] = 12;
    }
  }
}

/** Toggle Thor anti-air mode: Javelin Missiles (0) ↔ Explosive Payload (1) */
function thorModeSwitch(units: number[]): void {
  for (const eid of units) {
    if (unitType[eid] !== UnitType.Thor) continue;
    if (hpCurrent[eid] <= 0) continue;
    thorMode[eid] = thorMode[eid] === 0 ? 1 : 0;
  }
}

/** Point armed structures at `target` if they can hit it, and return the units, which walk there instead. */
function focusStructures(world: World, actors: readonly number[], target: number): number[] {
  const units: number[] = [];
  for (const eid of actors) {
    if (!hasComponents(world, eid, BUILDING)) { units.push(eid); continue; }
    if (target < 1 || !hasComponents(world, eid, ATTACK)) continue;
    const air = isAir[target] === 1;
    if (air ? canTargetAir[eid] === 0 : canTargetGround[eid] === 0) continue;
    if (bodyGap(eid, target) <= weaponRange(eid, air)) targetEntity[eid] = target;
  }
  return units;
}

function stopUnits(world: World, units: number[]): void {
  for (const eid of units) {
    cancelWorkerActivity(world, eid);
    releaseBuilderAssignment(world, eid);
    cancelChannels(world, eid);
    setOrderRelationship(world, 'target', eid, -1);
    targetEntity[eid] = -1;
    commandMode[eid] = CommandMode.Idle;
    moveTargetX[eid] = -1;
    moveTargetY[eid] = -1;
    movePathIndex[eid] = -1;
  }
}

function holdUnits(world: World, units: number[]): void {
  for (const eid of units) {
    cancelWorkerActivity(world, eid);
    releaseBuilderAssignment(world, eid);
    cancelChannels(world, eid);
    setOrderRelationship(world, 'target', eid, -1);
    targetEntity[eid] = -1;
    commandMode[eid] = CommandMode.HoldPosition;
    movePathIndex[eid] = -1;
    velX[eid] = 0;
    velY[eid] = 0;
  }
}

function getSelectedBuildings(world: World, capturedActors?: readonly number[]): number[] {
  const buildings: number[] = [];
  const bits = SELECTABLE | POSITION | BUILDING;
  const candidates = capturedActors ?? Array.from({ length: Math.max(0, world.nextEid - 1) }, (_, i) => i + 1);
  for (const eid of candidates) {
    if (!hasComponents(world, eid, bits)) continue;
    if (capturedActors === undefined && selected[eid] !== 1) continue;
    if (buildState[eid] !== BuildState.Complete) continue;
    buildings.push(eid);
  }
  return buildings;
}

/** Name what is missing for a purchase that failed. */
const shortOf = (res: PlayerResources, minerals: number): CommandEffectRejectionReason => (res.minerals < minerals ? 'insufficient-minerals' : 'insufficient-gas');

function effectRejected(reason: CommandEffectRejectionReason): CommandEffectResult {
  return { status: 'rejected', reason };
}

function executeBuildPlacement(
  world: World,
  cmd: GameCommand,
  map: MapData,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
  createBuilding: CreateBuilding | undefined,
  gameTime: number,
  events?: SimulationEventSink,
): CommandEffectResult {
  const builder = cmd.units?.[0];
  const type = cmd.data as BuildingType;
  const def = BUILDING_DEFS[type];
  const expectedWorker = playerFaction === Faction.Zerg ? UnitType.Drone : UnitType.SCV;
  if (!builder || (cmd.units?.length ?? 0) !== 1 || !def || def.faction !== playerFaction ||
    unitType[builder] !== expectedWorker || faction[builder] !== playerFaction) return effectRejected('invalid-state');
  if (!createBuilding) return effectRejected('unavailable');
  const res = resources?.[playerFaction];
  if (!res) return effectRejected('unavailable');
  if (def.requires !== null && !hasCompletedBuilding(world, playerFaction, def.requires)) return effectRejected('missing-prerequisite');
  if (res.minerals < def.costMinerals || res.gas < def.costGas) return effectRejected(shortOf(res, def.costMinerals));
  if (!Number.isFinite(cmd.wx) || !Number.isFinite(cmd.wy)) return effectRejected('invalid-location');

  let tile = worldToTile(cmd.wx!, cmd.wy!);
  if (type === BuildingType.Refinery || type === BuildingType.Extractor) tile = snapToGeyser(map, tile.col, tile.row, 3) ?? tile;
  if (!canPlace(map, playerFaction, type, tile.col, tile.row)) return effectRejected('invalid-location');
  if (cmd.shiftHeld && queueWorkerTask(world, builder, { kind: 'build', type, col: tile.col, row: tile.row })) return { status: 'applied' };
  if (playerFaction === Faction.Terran && hasUnfinishedConstruction(world, builder)) return effectRejected('invalid-state');
  if (inBuildRange(builder, type, tile.col, tile.row)) {
    return startConstruction(world, builder, type, tile.col, tile.row, map, resources, createBuilding);
  }

  walkToSite(world, builder, type, tile.col, tile.row, map);
  const site = tileToWorld(tile.col, tile.row);
  emitCommandPing(events, site.x, site.y, 0x44ff44, gameTime);
  return { status: 'applied' };
}

/** Walk there first; the site is checked and paid for on arrival. */
function walkToSite(world: World, builder: number, type: BuildingType, col: number, row: number, map: MapData): void {
  const stand = findNearestWalkableTile(map, col, row) ?? { col, row };
  const at = tileToWorld(stand.col, stand.row);
  issuePathCommand(world, [builder], at.x, at.y, map, CommandMode.Move);
  commandMode[builder] = CommandMode.Build;
  plannedBuilding[builder] = type;
  plannedCol[builder] = col;
  plannedRow[builder] = row;
}

/** Hand workers their next Shift-queued job once the current structure is done. */
function runWorkerTasks(world: World, map: MapData): void {
  const tasks = workerTasks(world);
  for (const [worker, list] of tasks) {
    const alive = hpCurrent[worker] > 0 && hasComponents(world, worker, UNIT_TYPE);
    if (alive && commandMode[worker] === CommandMode.Build) continue;
    // Any other order throws the list away
    const next = alive && commandMode[worker] === CommandMode.Idle ? list.shift() : undefined;
    if (!next || list.length === 0) tasks.delete(worker);
    if (!next) continue;
    if (next.kind === 'build') {
      walkToSite(world, worker, next.type, next.col, next.row, map);
    } else {
      const target = resolveEntityRef(world, next.target);
      if (target !== null && resourceRemaining[target] > 0) gatherFrom(world, worker, target, map);
    }
  }
}

/** Send a worker to mine a patch or a gas building. */
/** Send loaded workers to the closest town hall; they go back to mining there afterwards. */
function bringHome(world: World, units: readonly number[], map: MapData): Array<{ eid: number; sent: boolean }> {
  return units.map((eid) => {
    if (!hasComponents(world, eid, WORKER) || workerCarrying[eid] <= 0) return { eid, sent: false };
    cancelWorkerActivity(world, eid);
    releaseBuilderAssignment(world, eid);
    unitOrders(world).clear(eid);
    targetEntity[eid] = -1;
    returnCargo(world, eid, map);
    const sent = workerState[eid] === WorkerState.ReturningToBase;
    commandMode[eid] = sent ? CommandMode.Gather : CommandMode.Idle;
    return { eid, sent };
  });
}

function gatherFrom(world: World, worker: number, target: number, map: MapData): void {
  cancelWorkerActivity(world, worker);
  releaseBuilderAssignment(world, worker);
  unitOrders(world).clear(worker);
  setOrderRelationship(world, 'worker', worker, target);
  assignDropOff(world, worker, posX[target], posY[target]);
  workerState[worker] = WorkerState.MovingToResource;
  commandMode[worker] = CommandMode.Gather;
  targetEntity[worker] = -1;
  const goal = worldToTile(posX[target], posY[target]);
  const walkable = findNearestWalkableTile(map, goal.col, goal.row);
  if (!walkable) return;
  const start = worldToTile(posX[worker], posY[worker]);
  const path = findPath(map, start.col, start.row, walkable.col, walkable.row);
  if (path.length > 0) setPath(worker, path.map(([c, row]) => { const at = tileToWorld(c, row); return [at.x, at.y] as [number, number]; }));
}

function hasUnfinishedConstruction(world: World, worker: number): boolean {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING)) continue;
    if (resolveOrderRelationship(world, 'builder', eid) === worker &&
      buildState[eid] === BuildState.UnderConstruction && hpCurrent[eid] > 0) return true;
  }
  return false;
}

function executeResearch(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
): CommandEffectResult {
  const eid = cmd.units?.[0];
  if (!eid || (cmd.units?.length ?? 0) !== 1 || faction[eid] !== playerFaction || buildState[eid] !== BuildState.Complete) {
    return effectRejected('invalid-state');
  }
  const type = cmd.data as UpgradeType;
  const res = resources?.[playerFaction];
  if (!res) return effectRejected('unavailable');
  switch (startResearch(world, eid, type, res)) {
    case 'started': return { status: 'applied' };
    case 'missing-tech': return effectRejected('missing-prerequisite');
    case 'busy': return effectRejected('invalid-state');
    case 'done': return effectRejected('unavailable');
    case 'too-expensive': return effectRejected(shortOf(res, getUpgradeCost(type, res.upgrades[type])?.minerals ?? 0));
  }
}

function executeAddon(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
): CommandEffectResult {
  const eid = cmd.units?.[0];
  if (!eid || (cmd.units?.length ?? 0) !== 1 || !hasComponents(world, eid, BUILDING) ||
    faction[eid] !== playerFaction || buildState[eid] !== BuildState.Complete ||
    ![BuildingType.Barracks, BuildingType.Factory, BuildingType.Starport].includes(buildingType[eid])) {
    return effectRejected('invalid-state');
  }
  const res = resources?.[playerFaction];
  if (!res) return effectRejected('unavailable');
  if (addonType[eid] !== AddonType.None) return effectRejected('invalid-state');
  if (addonPending[eid] !== AddonType.None || queuedCount(eid) > 0) return effectRejected('invalid-state');
  return startAddon(eid, cmd.data as AddonType.TechLab | AddonType.Reactor, res) ? { status: 'applied' } : effectRejected(shortOf(res, ADDON_DEFS[cmd.data as AddonType.TechLab | AddonType.Reactor].minerals));
}

function executeBuildingUpgrade(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
): CommandEffectResult {
  const eid = cmd.units?.[0];
  if (!eid || (cmd.units?.length ?? 0) !== 1 || !hasComponents(world, eid, BUILDING) ||
    faction[eid] !== playerFaction || buildState[eid] !== BuildState.Complete || upgradingTo[eid] !== 0) {
    return effectRejected('invalid-state');
  }
  const type = cmd.data as BuildingType;
  const current = buildingType[eid];
  if (!((current === BuildingType.Hatchery && type === BuildingType.Lair) ||
    (current === BuildingType.Lair && type === BuildingType.Hive) ||
    (current === BuildingType.CommandCenter && (type === BuildingType.OrbitalCommand || type === BuildingType.PlanetaryFortress) && queuedCount(eid) === 0))) return effectRejected('invalid-state');
  const res = resources?.[playerFaction];
  const def = BUILDING_DEFS[type];
  if (!res || !def) return effectRejected('unavailable');
  if (def.requires !== null && !hasCompletedBuilding(world, playerFaction, def.requires)) return effectRejected('missing-prerequisite');
  if (res.minerals < def.costMinerals || res.gas < def.costGas) return effectRejected(shortOf(res, def.costMinerals));

  res.minerals -= def.costMinerals;
  res.gas -= def.costGas;
  upgradingTo[eid] = type;
  upgradeProgress[eid] = def.buildTime;
  upgradeTimeTotal[eid] = def.buildTime;
  return { status: 'applied' };
}

function executeOrbitalCall(
  world: World, cmd: GameCommand, resources: Record<number, PlayerResources> | undefined, owner: Faction, gameTime: number, events?: SimulationEventSink,
): CommandEffectResult {
  const orbital = cmd.units?.find((eid) => energy[eid] >= ORBITAL_CALL_COST);
  const { wx, wy } = cmd;
  if (orbital === undefined) return effectRejected('insufficient-energy');
  if (wx === undefined || wy === undefined || wx < 0 || wy < 0 || wx >= MAP_COLS * TILE_SIZE || wy >= MAP_ROWS * TILE_SIZE) return effectRejected('invalid-target');
  if (cmd.type === CommandType.ScannerSweep) {
    scannerSweep(world, owner, wx, wy, gameTime, events);
  } else if (cmd.type === CommandType.CalldownMule) {
    // Pods only land where you can see
    if (owner === activePlayerFaction && !isTileVisible(wx, wy)) return effectRejected('invalid-target');
    const mineral = cmd.targetEid !== undefined ? capturedTarget(world, cmd, POSITION | RESOURCE, (eid) => resourceType[eid] === ResourceType.Mineral && resourceRemaining[eid] > 0) : mineralNear(world, wx, wy, TILE_SIZE);
    calldownMule(world, owner, mineral > 0 ? posX[mineral] : wx, mineral > 0 ? posY[mineral] : wy, mineral, gameTime, events);
  } else {
    const depot = cmd.targetEid ?? findBuildingAt(world, wx, wy, BuildingType.SupplyDepot);
    const res = resources?.[owner];
    if (!res || depot <= 0 || !canTakeExtraSupplies(world, depot, owner)) return effectRejected('invalid-target');
    callExtraSupplies(depot, res, gameTime, events);
  }
  energy[orbital] -= ORBITAL_CALL_COST;
  return { status: 'applied' };
}

function handleProductionCommand(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources>,
): CommandEffectResult {
  const slotIndex = cmd.data ?? 0;
  let rejection: CommandEffectResult = effectRejected('unavailable');
  let best = 0;
  let bestLoad = Infinity;
  for (const eid of getSelectedBuildings(world, cmd.units)) {
    const type = BUILDING_DEFS[buildingType[eid]]?.produces[slotIndex];
    const res = resources[faction[eid]];
    if (type === undefined || !UNIT_DEFS[type] || !res) continue;
    const order = productionOrder(type);
    const tech = UNIT_TECH[type];
    if ((tech !== undefined && !hasCompletedBuilding(world, faction[eid] as Faction, tech)) || (TECHLAB_UNITS.has(type) && addonType[eid] !== AddonType.TechLab)) {
      rejection = effectRejected('missing-prerequisite');
    } else if (addonPending[eid] > 0 || (upgradingTo[eid] > 0 && !isHatchType(buildingType[eid]))) {
      rejection = effectRejected('invalid-state');
    } else if (!hasLarvaFor(eid, type)) {
      rejection = effectRejected('no-larva');
    } else if (!hasQueueRoom(eid, type)) {
      rejection = effectRejected('queue-full');
    } else if (res.minerals < order.minerals) {
      return effectRejected('insufficient-minerals');
    } else if (res.gas < order.gas) {
      return effectRejected('insufficient-gas');
    } else if (!hasSupplyFor(world, faction[eid] as Faction, res, type)) {
      return effectRejected('insufficient-supply');
    } else {
      // Spread orders: larvae come from the fullest hatchery, training goes to the shortest queue
      const load = isHatchType(buildingType[eid]) && type !== UnitType.Queen
        ? -larvaCount[eid]
        : queuedCount(eid) / (addonType[eid] === AddonType.Reactor ? 2 : 1);
      if (load < bestLoad) { bestLoad = load; best = eid; }
    }
  }
  if (best === 0) return rejection;
  const type = BUILDING_DEFS[buildingType[best]]!.produces[slotIndex];
  const order = productionOrder(type);
  const res = resources[faction[best]];
  res.minerals -= order.minerals;
  res.gas -= order.gas;
  enqueueProduction(best, type);
  return { status: 'applied' };
}

/** Escape on a structure: stop construction (75% back), the add-on, or the last thing it was told to make. */
function cancelWork(eid: number, res: PlayerResources): boolean {
  if (addonPending[eid] > 0) {
    const def = ADDON_DEFS[addonPending[eid] as AddonType.TechLab | AddonType.Reactor];
    res.minerals += def.minerals;
    res.gas += def.gas;
    addonPending[eid] = 0;
    return true;
  }
  if (upgradingTo[eid] > 0) {
    const def = BUILDING_DEFS[upgradingTo[eid]]!;
    res.minerals += def.costMinerals;
    res.gas += def.costGas;
    upgradingTo[eid] = 0;
    return true;
  }
  return cancelLastProduction(eid, res);
}

function cancelSelectedBuildings(world: World, resources: Record<number, PlayerResources>, capturedActors?: readonly number[]): boolean {
  let canceled = false;
  const bits = SELECTABLE | POSITION | BUILDING;
  const candidates = capturedActors ?? Array.from({ length: Math.max(0, world.nextEid - 1) }, (_, i) => i + 1);
  for (const eid of candidates) {
    if (!hasComponents(world, eid, bits)) continue;
    if (capturedActors === undefined && selected[eid] !== 1) continue;
    if (hpCurrent[eid] > 0 && buildState[eid] === BuildState.Complete && resources[faction[eid]] && !canceled) {
      canceled = cancelWork(eid, resources[faction[eid]]);
      continue;
    }
    if (buildState[eid] !== BuildState.UnderConstruction) continue;
    if (hpCurrent[eid] <= 0) continue; // repeated cancellation must not refund twice

    const fac = faction[eid];
    const res = resources[fac];
    const bDef = BUILDING_DEFS[buildingType[eid]];

    // Refund 75% of mineral/gas cost
    if (res && bDef) {
      res.minerals += Math.floor(bDef.costMinerals * 0.75);
      res.gas += Math.floor(bDef.costGas * 0.75);
    }

    // Kill the building (DeathSystem will clean up tiles, release builder)
    hpCurrent[eid] = 0;
    canceled = true;
  }
  return canceled;
}

export function issuePathCommand(
  world: World,
  units: number[],
  tx: number,
  ty: number,
  map: MapData,
  mode: CommandMode,
  shiftQueue: boolean = false,
  preserveBuilderLink: boolean = false,
): boolean {
  if (units.length === 0) return true;
  if (shiftQueue && units.some((eid) =>
    siegeMode[eid] !== SiegeMode.Sieged && siegeMode[eid] !== SiegeMode.Packing && siegeMode[eid] !== SiegeMode.Unpacking &&
    unitOrders(world).count(eid) >= unitOrders(world).capacity)) return false;

  // Units keep their places relative to the middle of the group
  let centreX = 0;
  let centreY = 0;
  for (const eid of units) { centreX += posX[eid] / units.length; centreY += posY[eid] / units.length; }

  // No group speed restriction — each unit moves at its own speed

  // Snap the formation center to walkable terrain; each unit computes its own path.
  let formationTargetX = tx;
  let formationTargetY = ty;
  let mainEndTile = worldToTile(tx, ty);
  if (mainEndTile.col >= 0 && mainEndTile.col < map.cols && mainEndTile.row >= 0 && mainEndTile.row < map.rows) {
    if (map.walkable[mainEndTile.row * map.cols + mainEndTile.col] !== 1) {
      const walkable = findNearestWalkableTile(map, mainEndTile.col, mainEndTile.row);
      if (walkable) {
        mainEndTile = walkable;
        const wp = tileToWorld(mainEndTile.col, mainEndTile.row);
        formationTargetX = wp.x;
        formationTargetY = wp.y;
      }
    }
  }

  for (let i = 0; i < units.length; i++) {
    const eid = units[i];

    if (siegeMode[eid] === SiegeMode.Sieged || siegeMode[eid] === SiegeMode.Packing || siegeMode[eid] === SiegeMode.Unpacking || rooted(eid)) {
      continue;
    }

    // Compact formation: units converge toward destination in a tight cluster
    // Use relative positions but compress aggressively so group arrives together
    let offsetX = posX[eid] - centreX;
    let offsetY = posY[eid] - centreY;
    const offsetDist = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
    // Scale spread with group size: small groups (2 tiles), larger groups wider (4 tiles)
    const maxSpread = Math.min(4, 1.5 + units.length / 15) * TILE_SIZE;
    if (offsetDist > 0) {
      const scale = Math.min(1, maxSpread / offsetDist);
      offsetX *= scale;
      offsetY *= scale;
    }

    // Store player intent, not precomputed waypoints. The next path is calculated
    // only when this order becomes active, using that then-current position.
    const destX = formationTargetX + offsetX;
    const destY = formationTargetY + offsetY;
    const kind = mode === CommandMode.AttackMove ? 'AttackMove' : mode === CommandMode.Patrol ? 'Patrol' : 'Move';
    const queued = issueSemanticOrder(world, eid, kind, destX, destY, shiftQueue);
    if (!queued.accepted) return false;
    if (queued.activated) {
      if (!preserveBuilderLink) {
        cancelWorkerActivity(world, eid);
        releaseBuilderAssignment(world, eid);
        cancelChannels(world, eid);
      }
      activateUnitOrder(world, eid, map, destX, destY);
    }
  }
  return true;
}
