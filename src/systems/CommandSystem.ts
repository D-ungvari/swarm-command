import { leavePost } from './Posts';
import { canHit } from './weapons';
import { onCreep } from './CreepSystem';
import { adrift, leaveGround, standsStill, stopRooting, takesMoves } from './MobileStructures';
import { deployZone, dropAutoTurret, jam, leaveZone, setBurrow, shredArmor, spawnLocusts, rooted } from './SpecialistSystem';
import { isTumor, plantTumor, refusesTumor, type TumorRefusal } from './CreepTumorSystem';
import { board, inBunker, salvage, standReach } from './CargoSystem';
import { isTileVisible } from './FogSystem';
import { calldownMule, callExtraSupplies, canTakeExtraSupplies, mineralNear, scannerSweep } from './OrbitalSystem';
import { type World, entityRef, hasComponents, resolveEntityRef } from '../ecs/world';
import { castsAhead, holdOrders, resolveCastRange } from './CastOrders';
import { assignCasters } from './CasterChoice';
import { mindSought } from './Aim';
import { beginCast, mayCast } from './CastSystem';
import { castRange } from './castRanges';
import { castTimes, faster } from '../data/castTimes';
import {
  ATTACK, WORKER, workerCarrying, POSITION, SELECTABLE, RENDERABLE, UNIT_TYPE, BUILDING, HEALTH, RESOURCE, posX, posY, selected, moveTargetX, moveTargetY, hpMax,
  faction, movePathIndex, unitType, velX, velY, targetEntity, commandMode, stimEndTime, hpCurrent, stoppedAt, armorClass, moveSpeed, atkCooldown, siegeMode,
  siegeTransitionEnd, workerState, resourceType, resourceRemaining, buildState, buildingType, addonEid, addonHost, addonPending, addonType, plannedBuilding, plannedCol, plannedPatience,
  plannedRow, upgradingTo, upgradeProgress, upgradeTimeTotal, cloaked, creepGen, burrowed, energy, larvaCount, isAir, canTargetGround, canTargetAir, abilityReadyAt, castAbility,
  draggedBy, fungalEnd, loadedInto, depotLowered, lockOnTarget, lockOnEndTime, cargoCount, labResearch, bitesStructures,
  bodyRadius, calledOff, droneInside,
} from '../ecs/components';
import { productionOrder, UNIT_TECH } from '../data/techTree';
import { untieAddon } from '../ecs/addons';
import { siteProblem, clearFootprint, inBuildRange, isGasBuilding, overlapsPlannedSite, queueWorkerTask, startAddon, assignBuilder, startConstruction, siteOccupant, workerTasks, type CreateBuilding } from './Construction';
import { releaseWorkerJobs, takeTurn } from './WorkerQueue';
import { cancelEgg, cancelLastProduction, countOf, enqueueProduction, hasLarvaFor, hasQueueRoom, hasSupplyFor, queuedCount } from './ProductionQueue';
import { UNIT_DEFS } from '../data/units';
import { BUILDING_DEFS } from '../data/buildings';
import { isAddon, MOBILE_FORMS } from '../data/mobileStructures';
import { findAttackTargetAt, findEnemyAt, findResourceAt, findBuildingAt, findFriendlyAt, findFriendlyBuildingAt, hasCompletedBuilding, findNearbyMinerals } from '../ecs/queries';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import type { MapData } from '../map/MapData';
import { riseFrom, sinkInto, siteCentre } from '../map/Footprint';
import { worldToTile, tileToWorld, findNearestWalkableTile, snapToGeyser } from '../map/MapData';
import { sendTogether } from '../map/Routes';
import {
  Faction, CommandMode, UnitType, SiegeMode, ResourceType, WorkerState, BuildState, BuildingType, AddonType, ArmorClass, TILE_SIZE, isHatchType, isTownHall,
  UpgradeType, NEXT_FORMS, CLOAK_ENERGY_COST, STIM_DURATION, STIM_HP_COST, STIM_HP_COST_MARAUDER, STIM_SPEED_MULT, STIM_COOLDOWN_MULT, TECHLAB_UNITS, SIEGE_PACK_TIME, SIEGE_UNPACK_TIME,
  CAUSTIC_SPRAY_RANGE, LOCKON_RANGE, LOCKON_DURATION, VIPER_CONSUME_STEP, activePlayerFaction, MAP_COLS, MAP_ROWS, ORBITAL_CALL_COST,
} from '../constants';
import type { PlayerResources } from '../types';
import type { CameraView } from '../input/CameraView';
import { activateMedivacBoost, aimMine, healThis } from './AbilitySystem';
import { lockOn, setAutocast } from './Autocast';
import { readAutocast } from '../data/autocast';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { getUpgradeCost, startResearch } from './UpgradeSystem';
import { abilityStructure, abilityUpgrade } from '../data/upgrades';
import { beginTransform, inOtherForm } from './Transform';
import { callOff, weaponRange } from './weapons';
import { explode } from './CombatSystem';
import { bringHome, canRepair, gatherFrom, repairable, repairWith, stayInside, unload } from './QueuedOrders';
import { RALLY_UNITS, RALLY_WORKERS, rallies, setRally } from './Rally';
import { returnCargo } from './GatherSystem';
import { cancelMorph, morphUnits, rallyCocoons, withoutCocoons } from './MorphSystem';
import { bodyGap } from '../ecs/bodies';
import type { CommandEffectRejectionReason, CommandEffectResult } from '../simulation/Commands';
import { activateUnitOrder, canAppendOrder, issueSemanticOrder, unitOrders } from '../simulation/Orders';
import { cancelChannels, cancelWorkerActivity, releaseBuilderAssignment, resolveOrderRelationship, setOrderRelationship } from '../simulation/OrderTransitions';

const THROWERS: Partial<Record<CommandType, UnitType>> = {
  [CommandType.CorrosiveBile]: UnitType.Ravager, [CommandType.KD8Charge]: UnitType.Reaper, [CommandType.FungalGrowth]: UnitType.Infestor,
  [CommandType.EMP]: UnitType.Ghost, [CommandType.BlindingCloud]: UnitType.Viper,
};
const THROW_COLORS: Partial<Record<CommandType, number>> = {
  [CommandType.CorrosiveBile]: 0x88ff00, [CommandType.KD8Charge]: 0xff6622, [CommandType.FungalGrowth]: 0x00ff44, [CommandType.EMP]: 0x00ccff, [CommandType.BlindingCloud]: 0x8844ff,
};

interface TargetSpell { readonly caster: UnitType; readonly color: number; /** On an own unit or structure. */ readonly friends?: boolean; fits(world: World, eid: number, other: number): boolean }
const TARGET_SPELLS: Partial<Record<CommandType, TargetSpell>> = {
  [CommandType.Yamato]: { caster: UnitType.Battlecruiser, color: 0xff6600, fits: (_, eid, other) => (isAir[other] === 1 ? canTargetAir[eid] : canTargetGround[eid]) === 1 },
  [CommandType.Snipe]: { caster: UnitType.Ghost, color: 0x00ccff, fits: (world, _, other) => hasComponents(world, other, UNIT_TYPE) && (armorClass[other] & ArmorClass.Biological) !== 0 },
  // Not the Frenzied Ultralisk, nor a ship that charges for a jump
  [CommandType.Abduct]: { caster: UnitType.Viper, color: 0xcc44ff, fits: (world, _, other) => !hasComponents(world, other, BUILDING) && unitType[other] !== UnitType.Ultralisk
    && castAbility[other] !== CommandType.TacticalJump && draggedBy[other] < 1 },
  [CommandType.ParasiticBomb]: { caster: UnitType.Viper, color: 0xff4488, fits: (_, __, other) => isAir[other] === 1 },
  [CommandType.NeuralParasite]: { caster: UnitType.Infestor, color: 0xcc44ff, fits: (world, _, other) => !hasComponents(world, other, BUILDING) && unitType[other] !== UnitType.Ultralisk
    && cargoCount[other] === 0 && !mindSought(world, other) },
  [CommandType.ViperConsume]: { caster: UnitType.Viper, color: 0x66ff44, friends: true, fits: (world, eid, other) => hasComponents(world, other, BUILDING) && hpCurrent[other] > VIPER_CONSUME_STEP.life && energy[eid] < 200 },
  [CommandType.Transfuse]: { caster: UnitType.Queen, color: 0x44ff44, friends: true, fits: (_, __, other) => hpCurrent[other] < hpMax[other] },
};

/** Leaves out the units whose ability has not been researched. */
function withoutLocked(world: World, command: GameCommand, resources: Record<number, PlayerResources> | undefined): GameCommand {
  if (!resources || !command.units?.some((eid) => !unlocked(world, command.type, eid, command.data, resources))) return command;
  return { ...command, units: command.units.filter((eid) => unlocked(world, command.type, eid, command.data, resources)) };
}

/** Whether `eid` has the research and the structure its ability needs. */
export function unlocked(world: World, type: CommandType, eid: number, data: number | undefined, resources: Record<number, PlayerResources>): boolean {
  const upgrade = abilityUpgrade(type, unitType[eid], data);
  if (upgrade !== null && !resources[faction[eid]]?.upgrades[upgrade]) return false;
  const structure = abilityStructure(type, unitType[eid], data);
  return structure === null || hasCompletedBuilding(world, faction[eid] as Faction, structure);
}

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
  activeFaction: Faction = Faction.Terran,
  allEvents?: SimulationEventSink,
  createBuilding?: (type: BuildingType, factionId: Faction, col: number, row: number) => number,
  spawnUnit?: (type: UnitType, factionId: Faction, x: number, y: number) => number,
): Array<CommandEffectResult | undefined> {
  const effects: Array<CommandEffectResult | undefined> = [];
  // Listed jobs that fall due go after this step's own orders, so that the results stay in line with those
  const ordered = new Set(commands.flatMap((command) => (command.shiftHeld ? [] : command.units ?? [])));
  const due = releaseWorkerJobs(world, ordered, (worker, task) => walkToSite(world, worker, task.type, task.col, task.row, map, true));
  const ready = resolveCastRange(world, holdOrders(world, assignCasters(world, [...commands, ...due].map((command) => withoutLocked(world, withoutCocoons(command), resources)), gameTime, (eid) => castsAhead(world, eid), (eid, type) => type !== CommandType.Transfuse || onCreep(map, eid)), gameTime), gameTime, (eid, x, y) => issuePathCommand(world, [eid], x, y, map, CommandMode.Move));
  const hushed: SimulationEventSink = { emit: (event) => {
    if (event.type !== 'command-ping' && (event.type !== 'sound' || event.x !== undefined)) allEvents?.emit(event);
  } };
  for (const given of ready) {
    const cmd = takeTurn(world, given);
    if (!cmd) { effects.push(undefined); continue; }
    const playerFaction = cmd.computer && cmd.units?.length ? faction[cmd.units[0]] as Faction : activeFaction;
    const events = cmd.computer ? hushed : allEvents;
    let effect: CommandEffectResult | undefined;
    switch (cmd.type) {
      case CommandType.Stop:
        if (cmd.units) {
          for (const eid of cmd.units) if (hasComponents(world, eid, BUILDING)) targetEntity[eid] = -1;
          for (const eid of cmd.units) { unitOrders(world).clear(eid); leavePost(eid); stoppedAt[eid] = gameTime; if (cargoCount[eid] > 0 && !hasComponents(world, eid, BUILDING)) stayInside(world, eid); }
          stopUnits(world, cmd.units.filter((eid) => !standsStill(world, eid)));
        }
        break;

      case CommandType.HoldPosition:
        if (cmd.units) {
          for (const eid of cmd.units) {
            if (standsStill(world, eid)) continue;
            const queued = issueSemanticOrder(world, eid, 'HoldPosition', posX[eid], posY[eid], cmd.shiftHeld ?? false);
            if (queued.activated) holdUnits(world, [eid]);
          }
        }
        break;

      case CommandType.ReturnCargo: {
        let units = cmd.units ?? [];
        if (cmd.shiftHeld) {
          // Behind what a worker has to do already
          const later = units.filter((eid) => unitOrders(world).count(eid) > 0 && canAppendOrder(world, eid));
          for (const eid of later) issueSemanticOrder(world, eid, 'Return', posX[eid], posY[eid], true);
          units = units.filter((eid) => !later.includes(eid));
          if (units.length === 0) break;
        }
        if (!bringHome(world, units, map).some(({ sent }) => sent)) effect = effectRejected('invalid-state');
        break;
      }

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
        if (cmd.units?.length && resources) {
          applyStim(world, cmd.units, gameTime);
          events?.emit({ type: 'sound', cue: 'stim-activation' });
        }
        break;

      case CommandType.SiegeToggle:
        if (cmd.units) {
          // data: 1 = into the special form, 2 = back out of it, absent = switch each unit
          const wanted = (inForm: boolean): boolean => cmd.data === undefined || (cmd.data === 1) !== inForm;
          toggleSiegeMode(world, cmd.units.filter((eid) => wanted(siegeMode[eid] !== SiegeMode.Mobile)), gameTime);
          // For Vikings the special form is the one in the air
          for (const eid of cmd.units) if (wanted(inOtherForm(eid) !== (unitType[eid] === UnitType.Viking))) beginTransform(world, eid, gameTime);
          events?.emit({ type: 'sound', cue: 'siege-mode' });
        }
        break;

      case CommandType.Cloak:
        if (cmd.units) {
          for (const eid of cmd.units) {
            if (unitType[eid] !== UnitType.Ghost && unitType[eid] !== UnitType.Banshee) continue;
            const on = cmd.data === undefined ? 1 - cloaked[eid] : cmd.data === 1 ? 1 : 0;
            // Going under costs energy at once; staying under goes on costing it
            if (on === 1 && cloaked[eid] === 0) {
              if (energy[eid] < CLOAK_ENERGY_COST) continue;
              energy[eid] -= CLOAK_ENERGY_COST;
            }
            cloaked[eid] = on;
          }
          events?.emit({ type: 'sound', cue: 'cloak-toggle' });
        }
        break;

      case CommandType.GenerateCreep:
        for (const eid of cmd.units ?? []) {
          if (unitType[eid] === UnitType.Overlord || unitType[eid] === UnitType.OverlordTransport) creepGen[eid] = cmd.data === 2 ? 0 : 1;
        }
        break;

      case CommandType.InjectLarva: {
        if (!cmd.units) break;
        for (const qEid of cmd.units) {
          if (unitType[qEid] !== UnitType.Queen) continue;
          if (!mayCast(qEid, cmd.type, gameTime)) continue;
          // The hatchery clicked on, or else the nearest one
          const best = pickTarget(world, cmd, qEid, BUILDING, Infinity, (eid) => faction[eid] === faction[qEid] && isHatchType(buildingType[eid]) && buildState[eid] === BuildState.Complete);
          if (best === 0) continue;
          beginCast(world, qEid, cmd.type, best, posX[best], posY[best], gameTime, events);
        }
        break;
      }

      case CommandType.CorrosiveBile:
      case CommandType.KD8Charge:
      case CommandType.FungalGrowth:
      case CommandType.EMP:
      case CommandType.BlindingCloud: {
        for (const eid of cmd.units ?? []) {
          if (unitType[eid] !== THROWERS[cmd.type] || !mayCast(eid, cmd.type, gameTime)) continue;
          if (Math.hypot(cmd.wx! - posX[eid], cmd.wy! - posY[eid]) > (castRange(cmd.type) + 0.5) * TILE_SIZE) continue;
          beginCast(world, eid, cmd.type, 0, cmd.wx!, cmd.wy!, gameTime, events);
          emitCommandPing(events, cmd.wx!, cmd.wy!, THROW_COLORS[cmd.type]!, gameTime);
        }
        break;
      }

      case CommandType.Yamato:
      case CommandType.Snipe:
      case CommandType.Abduct:
      case CommandType.ParasiticBomb:
      case CommandType.NeuralParasite:
      case CommandType.ViperConsume:
      case CommandType.Transfuse: {
        const spell = TARGET_SPELLS[cmd.type]!;
        for (const eid of cmd.units ?? []) {
          if (unitType[eid] !== spell.caster || !mayCast(eid, cmd.type, gameTime)) continue;
          // QueenOnCreep
          if (cmd.type === CommandType.Transfuse && !onCreep(map, eid)) continue;
          const own = faction[eid];
          const target = pickTarget(world, cmd, eid, POSITION | HEALTH, castRange(cmd.type) * TILE_SIZE, (other) =>
            other !== eid && loadedInto[other] === 0 && (spell.friends ? faction[other] === own : faction[other] !== own && faction[other] !== 0) && spell.fits(world, eid, other));
          if (target === 0) continue;
          beginCast(world, eid, cmd.type, target, posX[target], posY[target], gameTime, events);
          emitCommandPing(events, posX[target], posY[target], spell.color, gameTime);
        }
        break;
      }

      case CommandType.CausticSpray: {
        if (!cmd.units) break;
        const CAUSTIC_RANGE_PX = CAUSTIC_SPRAY_RANGE * TILE_SIZE;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Corruptor) continue;
          if (!mayCast(eid, cmd.type, gameTime)) continue;
          const myFac = faction[eid];
          const bestTgt = pickTarget(world, cmd, eid, POSITION | HEALTH | BUILDING, CAUSTIC_RANGE_PX, (other) => faction[other] !== myFac && faction[other] !== 0);
          if (bestTgt === 0) continue;
          beginCast(world, eid, cmd.type, bestTgt, posX[bestTgt], posY[bestTgt], gameTime, events);
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0x88ff22, gameTime);
        }
        break;
      }

      case CommandType.LockOn: {
        if (!cmd.units) break;
        const LOCKON_RANGE_PX = LOCKON_RANGE * TILE_SIZE;
        for (const eid of cmd.units) {
          if (unitType[eid] !== UnitType.Cyclone) continue;
          if (hpCurrent[eid] <= 0) continue;
          // Cooldown check
          if (abilityReadyAt[eid] > gameTime) continue;
          // Already locked on? Skip
          if (lockOnTarget[eid] >= 0) continue;
          const myFac = faction[eid];
          const bestTgt = pickTarget(world, cmd, eid, POSITION | HEALTH, LOCKON_RANGE_PX, (other) => faction[other] !== myFac && faction[other] !== 0);
          if (bestTgt === 0) continue;
          lockOn(world, eid, bestTgt, gameTime);
          emitCommandPing(events, posX[bestTgt], posY[bestTgt], 0xff4444, gameTime);
        }
        break;
      }

      case CommandType.ToggleAutocast: {
        const flip = readAutocast(cmd.data ?? 0);
        if (flip) for (const eid of cmd.units ?? []) setAutocast(eid, flip.ability, flip.on);
        break;
      }

      case CommandType.Heal: {
        const patient = capturedTarget(world, cmd, POSITION | HEALTH | UNIT_TYPE, (eid) => hpCurrent[eid] > 0);
        for (const eid of cmd.units ?? []) if (healThis(world, eid, patient)) emitCommandPing(events, posX[patient], posY[patient], 0x44ff44, gameTime);
        break;
      }

      case CommandType.MineAttack: {
        const victim = capturedTarget(world, cmd, POSITION | HEALTH | UNIT_TYPE, (eid) => hpCurrent[eid] > 0);
        for (const eid of cmd.units ?? []) if (aimMine(world, eid, victim, gameTime)) emitCommandPing(events, posX[victim], posY[victim], 0xff4444, gameTime);
        break;
      }

      case CommandType.DepotLower: {
        if (!cmd.units) break;
        for (const eid of cmd.units) {
          if (!hasComponents(world, eid, BUILDING)) continue;
          if (buildingType[eid] !== BuildingType.SupplyDepot) continue;
          if (buildState[eid] !== BuildState.Complete) continue;
          const tile = worldToTile(posX[eid], posY[eid]);
          depotLowered[eid] ^= 1;
          if (depotLowered[eid] === 1) { sinkInto(map, BuildingType.SupplyDepot, tile.col, tile.row); continue; }
          riseFrom(map, BuildingType.SupplyDepot, tile.col, tile.row);
          clearFootprint(world, eid, BuildingType.SupplyDepot, tile.col, tile.row, map);
        }
        break;
      }

      case CommandType.LeaveGround:
        effect = executeLeaveGround(world, cmd, map, gameTime);
        break;

      case CommandType.Settle:
        effect = executeSettle(world, cmd, map);
        if (effect.status === 'applied') emitCommandPing(events, cmd.wx!, cmd.wy!, cmd.shiftHeld ? 0xffff44 : 0x44ff44, gameTime);
        break;

      case CommandType.Cancel:
        // With a number it is one egg of that hatchery
        if (cmd.data !== undefined) {
          const home = cmd.units?.[0] ?? 0;
          effect = resources?.[faction[home]] && cancelEgg(home, cmd.data, resources[faction[home]])
            ? { status: 'applied' } : { status: 'rejected', reason: 'invalid-state' };
        } else if (resources && cancelMorphs(world, cmd.units, resources)) effect = { status: 'applied' };
        else if (resources) effect = cancelSelectedBuildings(world, resources, cmd.units, map, spawnUnit, (eid) => stopRooting(world, eid, map, gameTime))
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
        effect = executeAddon(world, cmd, resources, playerFaction, map, createBuilding);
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
        const why = resources ? morphUnits(world, cmd.units ?? [], cmd.data as UnitType, resources) : 'unavailable';
        if (why !== null) effect = effectRejected(why);
        break;
      }

      case CommandType.Repair: {
        const target = capturedTarget(world, cmd, POSITION | HEALTH, (eid) => repairable(world, eid, playerFaction));
        const menders = (cmd.units ?? []).filter((eid) => canRepair(eid) && eid !== target);
        if (target <= 0 || menders.length === 0) { effect = effectRejected('invalid-target'); break; }
        if (!repairInTurn(world, menders, target, map, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
        emitCommandPing(events, posX[target], posY[target], 0x44ff44, gameTime);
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
        if (!unload(world, cmd, map)) effect = effectRejected('queue-full');
        if (cmd.wx !== undefined && cmd.wy !== undefined && cmd.targetEid === undefined) emitCommandPing(events, cmd.wx, cmd.wy, cmd.shiftHeld ? 0xffff44 : 0x44ff44, gameTime);
        break;
      }

      // Recordings from before all Zerg could burrow hold the first two
      case CommandType.BanelingBurrow:
      case CommandType.RoachBurrow:
      case CommandType.Burrow: {
        for (const eid of cmd.units ?? []) {
          // Mines and Lurkers go down unless told otherwise; an order without a direction from an old recording switches
          const down = cmd.data !== undefined ? cmd.data !== 2 : cmd.type === CommandType.Burrow || burrowed[eid] === 0;
          if (setBurrow(world, eid, down, gameTime, allEvents, map)) { cancelWorkerActivity(world, eid); releaseBuilderAssignment(world, eid); cancelChannels(world, eid); }
        }
        break;
      }

      case CommandType.Explode:
        for (const eid of cmd.units ?? []) {
          if (unitType[eid] !== UnitType.Baneling || !resources) continue;
          // With Shift it goes off where the orders it has have brought it
          if (cmd.shiftHeld && !issueSemanticOrder(world, eid, 'Explode', posX[eid], posY[eid], true).activated) continue;
          explode(world, eid, map, gameTime, resources, allEvents);
        }
        break;

      case CommandType.StructureAttack:
        for (const eid of cmd.units ?? []) if (unitType[eid] === UnitType.Baneling) bitesStructures[eid] = cmd.data === 2 ? 0 : 1;
        break;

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
        for (const eid of cmd.units ?? []) if (shredArmor(world, eid, cmd.targetEid ?? 0, cmd.wx!, cmd.wy!, gameTime, events)) break;
        break;

      case CommandType.PlantTumor:
        if (createBuilding && cmd.wx !== undefined && cmd.wy !== undefined) {
          let refusal: TumorRefusal | null = 'unavailable';
          for (const eid of cmd.units ?? []) {
            if (isTumor(eid)) refusal = plantTumor(world, eid, cmd.wx, cmd.wy, map, gameTime, createBuilding);
            else {
              refusal = refusesTumor(world, eid, cmd.wx, cmd.wy, map, gameTime);
              if (refusal === null && !mayCast(eid, cmd.type, gameTime)) refusal = 'unavailable';
              if (refusal === null) beginCast(world, eid, cmd.type, 0, cmd.wx, cmd.wy, gameTime, events);
            }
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
          // Fungal Growth holds it here
          if (!mayCast(eid, cmd.type, gameTime) || fungalEnd[eid] > gameTime) continue;
          beginCast(world, eid, cmd.type, 0, cmd.wx, cmd.wy, gameTime, events);
          emitCommandPing(events, cmd.wx, cmd.wy, 0xff4444, gameTime);
        }
        break;
      }

      case CommandType.AttackMove: {
        if (!cmd.units?.length) break;
        // Check if clicking on an enemy
        const attackable = (eid: number): boolean => cmd.forced === true || (faction[eid] !== playerFaction && (faction[eid] !== 0 || buildingType[eid] === BuildingType.Rock));
        const enemy = cmd.pointOnly ? 0 : cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | SELECTABLE | RENDERABLE | HEALTH, attackable)
          : findAttackTargetAt(world, cmd.wx!, cmd.wy!, playerFaction);
        let units = focusStructures(world, cmd.units, enemy);
        const crawlers = cmd.units.filter((eid) => takesMoves(eid) && !MOBILE_FORMS[buildingType[eid]]?.air);
        if (!issuePathCommand(world, crawlers, cmd.wx!, cmd.wy!, map, CommandMode.Move, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
        if (units.length === 0) {
          if (enemy > 0 || crawlers.length > 0) emitCommandPing(events, cmd.wx!, cmd.wy!, 0xff8844, gameTime);
          break;
        }
        if (enemy > 0) {
          // Who has no weapon for it attack-moves there, and so a Medivac goes on healing
          const unarmed = units.filter((eid) => unitType[eid] !== UnitType.WidowMine && !canHit(world, eid, enemy));
          if (unarmed.length > 0) {
            if (!issuePathCommand(world, unarmed, cmd.wx!, cmd.wy!, map, CommandMode.AttackMove, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
            units = units.filter((eid) => !unarmed.includes(eid));
          }
          if (cmd.shiftHeld && units.some((eid) => !canAppendOrder(world, eid))) {
            effect = effectRejected('queue-full');
          } else {
            if (!walkMines(world, units, enemy, map, CommandMode.AttackMove, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
            for (const eid of units) {
              if (unitType[eid] === UnitType.WidowMine) continue;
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
        // A rally point may be set while the structure is still going up
        const selectedBuildings = getSelectedBuildings(world, cmd.units, false);
        const rallyResource = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | RENDERABLE, (eid) => resourceRemaining[eid] > 0
            && (hasComponents(world, eid, BUILDING) ? isGasBuilding(buildingType[eid]) && faction[eid] === playerFaction : resourceType[eid] === ResourceType.Mineral))
          : findResourceAt(world, wx, wy);
        // Or one of the player's own units, which the new ones will follow
        const rallyTarget = rallyResource > 0 ? rallyResource : cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | HEALTH | UNIT_TYPE, (eid) => faction[eid] === playerFaction && !hasComponents(world, eid, BUILDING))
          : findFriendlyAt(world, wx, wy, playerFaction);
        for (const eid of selectedBuildings) {
          if (!rallies(buildingType[eid]) || adrift(eid)) continue;
          if (!setRally(world, eid, wx, wy, rallyTarget, cmd.shiftHeld ?? false, cmd.data === RALLY_UNITS ? 'units' : cmd.data === RALLY_WORKERS ? 'workers' : 'smart')) effect = effectRejected('queue-full');
        }

        units = rallyCocoons(world, units, wx, wy, rallyResource > 0 ? 0 : rallyTarget, cmd.shiftHeld ?? false);
        if (units.length === 0) break;

        // Structures on the move simply go there, whatever was clicked. The others stay out of it, but armed ones may take aim.
        const roaming = units.filter((eid) => takesMoves(eid));
        if (!issuePathCommand(world, roaming, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
        units = units.filter((eid) => !hasComponents(world, eid, BUILDING) || (!adrift(eid) && hasComponents(world, eid, ATTACK)));
        if (units.length === 0) {
          emitCommandPing(events, wx, wy, cmd.shiftHeld ? 0xffff44 : 0x44ff44, gameTime);
          break;
        }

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
            // One worker goes to the field that was clicked; of several each gets the next least taken one
            const patch = workers.length === 1 ? resource : patches[wi % patches.length];
            mineAt(world, eid, patch, map, cmd.shiftHeld ?? false);
          }
          if (nonWorkers.length > 0) issuePathCommand(world, nonWorkers, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false);
          if (workers.length > 0) emitCommandPing(events, wx, wy, 0x44bbff, gameTime);
          break;
        }

        // Check gas building (Refinery or Extractor)
        let refinery = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | BUILDING, (eid) =>
            isGasBuilding(buildingType[eid]) && faction[eid] === playerFaction && resourceRemaining[eid] > 0)
          : findBuildingAt(world, wx, wy, BuildingType.Refinery);
        if (refinery <= 0 && cmd.targetEid === undefined) refinery = findBuildingAt(world, wx, wy, BuildingType.Extractor);
        // One that its builder left half done needs a builder first, see below
        const abandoned = refinery > 0 && playerFaction === Faction.Terran && buildState[refinery] === BuildState.UnderConstruction
          && !(hpCurrent[resolveOrderRelationship(world, 'builder', refinery) ?? 0] > 0);
        if (refinery > 0 && !abandoned && faction[refinery] === playerFaction && resourceRemaining[refinery] > 0) {
          const workers: number[] = [];
          const nonWorkers: number[] = [];
          for (const eid of units) {
            const ut = unitType[eid] as UnitType;
            (ut === UnitType.SCV || ut === UnitType.Drone ? workers : nonWorkers).push(eid);
          }
          for (const eid of workers) {
            // Its own builder goes in by itself when it is done
            if (buildState[refinery] === BuildState.UnderConstruction && resolveOrderRelationship(world, 'builder', refinery) === eid) continue;
            mineAt(world, eid, refinery, map, cmd.shiftHeld ?? false);
          }
          if (nonWorkers.length > 0) issuePathCommand(world, nonWorkers, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false);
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
        if (friendlyBuilding > 0 && buildState[friendlyBuilding] === BuildState.UnderConstruction && playerFaction === Faction.Terran && !isAddon(buildingType[friendlyBuilding])) {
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
            (canRepair(eid) ? scvs : others).push(eid);
          }
          if (!repairInTurn(world, scvs, friendlyBuilding, map, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
          if (others.length > 0) issuePathCommand(world, others, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false);
          if (scvs.length > 0) emitCommandPing(events, wx, wy, 0x44ff44, gameTime);
          break;
        }

        // Check if right-clicking on a friendly unit (SCVs repair, everybody else follows)
        const friendly = cmd.targetEid !== undefined
          ? capturedTarget(world, cmd, POSITION | HEALTH | UNIT_TYPE, (eid) => faction[eid] === playerFaction && !hasComponents(world, eid, BUILDING))
          : findFriendlyAt(world, wx, wy, playerFaction);
        if (friendly > 0) {
          const menders = repairable(world, friendly, playerFaction) ? units.filter((eid) => canRepair(eid) && eid !== friendly) : [];
          const others = menders.length > 0 ? units.filter((eid) => !menders.includes(eid)) : units;
          if (menders.length > 0) {
            if (!repairInTurn(world, menders, friendly, map, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
            emitCommandPing(events, posX[friendly], posY[friendly], 0x44ff44, gameTime);
          }
          // Clicked on its body they go with it; beside it, or among themselves, it is only a place to go to
          const follows = !cmd.computer && !units.includes(friendly) && Math.hypot(posX[friendly] - wx, posY[friendly] - wy) <= bodyRadius[friendly] + 4;
          if (others.length > 0) {
            if (!(follows ? followInTurn(world, others, friendly, map, cmd.shiftHeld ?? false) : issuePathCommand(world, others, wx, wy, map, CommandMode.Move, cmd.shiftHeld ?? false))) effect = effectRejected('queue-full');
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
          // Who has no weapon for it follows it (a Medivac, a tank under a Mutalisk)
          const unarmed = units.filter((eid) => unitType[eid] !== UnitType.WidowMine && !canHit(world, eid, enemy));
          if (unarmed.length > 0) {
            if (!followInTurn(world, unarmed, enemy, map, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
            units = units.filter((eid) => !unarmed.includes(eid));
          }
          if (cmd.shiftHeld && units.some((eid) => !canAppendOrder(world, eid))) {
            effect = effectRejected('queue-full');
          } else {
            if (!walkMines(world, units, enemy, map, CommandMode.Move, cmd.shiftHeld ?? false)) effect = effectRejected('queue-full');
            for (const eid of units) {
              if (unitType[eid] === UnitType.WidowMine) continue;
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

/**
 * Target of a cast: the one captured when the order was given, or else the candidate closest to the click.
 * Reach is edge to edge, the same rule the approach in CastOrders walks by.
 */
function pickTarget(world: World, command: GameCommand, caster: number, required: number, reach: number, suits: (eid: number) => boolean): number {
  const fits = (eid: number): boolean => suits(eid) && bodyGap(caster, eid) <= reach;
  if (command.targetEid !== undefined) return capturedTarget(world, command, required, fits);
  const x = command.wx ?? posX[caster];
  const y = command.wy ?? posY[caster];
  let best = 0;
  let bestDistance = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, required) || hpCurrent[eid] <= 0 || !fits(eid)) continue;
    const distance = (posX[eid] - x) ** 2 + (posY[eid] - y) ** 2;
    if (distance < bestDistance) { bestDistance = distance; best = eid; }
  }
  return best;
}

function emitCommandPing(events: SimulationEventSink | undefined, x: number, y: number, color: number, time: number): void {
  events?.emit({ type: 'command-ping', x, y, color, time });
}

const STIM_AGAIN = faster(1);

export function applyStim(world: World, units: number[], gameTime: number): void {
  for (const eid of units) {
    const ut = unitType[eid] as UnitType;
    if (ut !== UnitType.Marine && ut !== UnitType.Marauder) continue;

    // Every pack costs its health again; there is only a moment between two
    if (stimEndTime[eid] - gameTime > STIM_DURATION - STIM_AGAIN) continue;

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

    // The order takes the place of whatever the tank was doing, or it would drive on afterwards and never open fire meanwhile
    unitOrders(world).clear(eid);
    leavePost(eid);
    callOff(eid);
    setOrderRelationship(world, 'target', eid, -1);
    targetEntity[eid] = -1;
    commandMode[eid] = CommandMode.Idle;
    moveTargetX[eid] = moveTargetY[eid] = -1;
    velX[eid] = velY[eid] = 0;

    if (mode === SiegeMode.Mobile) {
      // Start unpacking → will become Sieged
      siegeMode[eid] = SiegeMode.Unpacking;
      siegeTransitionEnd[eid] = gameTime + SIEGE_PACK_TIME;
      movePathIndex[eid] = -1; // Stop movement
    } else {
      // Sieged → start packing → will become Mobile
      siegeMode[eid] = SiegeMode.Packing;
      siegeTransitionEnd[eid] = gameTime + SIEGE_UNPACK_TIME;
    }
  }
}

/** A Widow Mine above ground has no weapon to point at an enemy: told to attack one it walks there. */
function walkMines(world: World, units: readonly number[], enemy: number, map: MapData, mode: CommandMode, append: boolean): boolean {
  const mines = units.filter((eid) => unitType[eid] === UnitType.WidowMine);
  return mines.length === 0 || issuePathCommand(world, mines, posX[enemy], posY[enemy], map, mode, append);
}

/** Point armed structures at `target` if they can hit it, and return the units, which walk there instead. */
function focusStructures(world: World, actors: readonly number[], target: number): number[] {
  const units: number[] = [];
  for (const eid of actors) {
    const crew = inBunker(eid);
    if (!crew && !hasComponents(world, eid, BUILDING)) { units.push(eid); continue; }
    if (target < 1 || !hasComponents(world, eid, ATTACK)) continue;
    const air = isAir[target] === 1;
    if (air ? canTargetAir[eid] === 0 : canTargetGround[eid] === 0) continue;
    if (bodyGap(eid, target) > weaponRange(eid, air) + standReach(eid)) continue;
    targetEntity[eid] = target;
    if (crew) commandMode[eid] = CommandMode.AttackTarget;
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

function getSelectedBuildings(world: World, capturedActors?: readonly number[], finishedOnly = true): number[] {
  const buildings: number[] = [];
  const bits = SELECTABLE | POSITION | BUILDING;
  const candidates = capturedActors ?? Array.from({ length: Math.max(0, world.nextEid - 1) }, (_, i) => i + 1);
  for (const eid of candidates) {
    if (!hasComponents(world, eid, bits)) continue;
    if (capturedActors === undefined && selected[eid] !== 1) continue;
    if (finishedOnly && buildState[eid] !== BuildState.Complete) continue;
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
  const problem = siteProblem(map, playerFaction, type, tile.col, tile.row);
  if (problem) return effectRejected(problem);
  if (siteOccupant(world, builder, playerFaction, type, tile.col, tile.row, true) > 0) return effectRejected('invalid-location');
  if (cmd.shiftHeld && overlapsPlannedSite(world, playerFaction, type, tile.col, tile.row)) return effectRejected('invalid-location');
  // A Drone becomes what it builds, so nothing can wait behind that
  if (cmd.shiftHeld && playerFaction === Faction.Zerg && commandMode[builder] === CommandMode.Build) return effectRejected('invalid-state');
  if (cmd.shiftHeld && queueWorkerTask(world, builder, { kind: 'build', type, col: tile.col, row: tile.row })) return { status: 'applied' };
  if (inBuildRange(builder, type, tile.col, tile.row)) {
    const result = startConstruction(world, builder, type, tile.col, tile.row, map, resources, createBuilding);
    if (result.status === 'applied') workerTasks(world).delete(builder);
    return result;
  }

  // The new order takes an SCV off whatever it was building, which waits for another
  workerTasks(world).delete(builder);
  releaseBuilderAssignment(world, builder);
  walkToSite(world, builder, type, tile.col, tile.row, map, cmd.shiftHeld ?? false);
  const site = siteCentre(type, tile.col, tile.row);
  emitCommandPing(events, site.x, site.y, 0x44ff44, gameTime);
  return { status: 'applied' };
}

/** Walk there first; the site is checked and paid for on arrival. */
function walkToSite(world: World, builder: number, type: BuildingType, col: number, row: number, map: MapData, patient: boolean): void {
  const stand = findNearestWalkableTile(map, col, row, worldToTile(posX[builder], posY[builder])) ?? { col, row };
  const at = tileToWorld(stand.col, stand.row);
  issuePathCommand(world, [builder], at.x, at.y, map, CommandMode.Move);
  commandMode[builder] = CommandMode.Build;
  plannedBuilding[builder] = type;
  plannedCol[builder] = col;
  plannedRow[builder] = row;
  plannedPatience[builder] = patient ? 1 : 0;
}

/** Send a worker mining, with Shift after what it has to do already. */
function mineAt(world: World, worker: number, target: number, map: MapData, append: boolean): void {
  if (append && unitOrders(world).count(worker) > 0) issueSemanticOrder(world, worker, 'Gather', posX[target], posY[target], true, target);
  else gatherFrom(world, worker, target, map);
}

/** Set SCVs and MULEs to mend something, with Shift after what they have to do already. False when a queue is full. */
function repairInTurn(world: World, workers: readonly number[], target: number, map: MapData, append: boolean): boolean {
  if (append && workers.some((eid) => !canAppendOrder(world, eid))) return false;
  for (const eid of workers) {
    // It has no order to wait for while it mines or builds, so with Shift the repair starts at once
    if (issueSemanticOrder(world, eid, 'Repair', posX[target], posY[target], append, target).activated) repairWith(world, eid, target, map);
  }
  return true;
}

/** Walk behind an own unit until it is gone or another order comes; with Shift after what they already have to do. */
function followInTurn(world: World, units: readonly number[], target: number, map: MapData, append: boolean): boolean {
  const able = units.filter((eid) => !standsStill(world, eid) && !rooted(eid) && siegeMode[eid] === SiegeMode.Mobile);
  if (append && able.some((eid) => !canAppendOrder(world, eid))) return false;
  for (const eid of able) {
    if (!issueSemanticOrder(world, eid, 'Follow', posX[target], posY[target], append, target).activated) continue;
    cancelWorkerActivity(world, eid);
    releaseBuilderAssignment(world, eid);
    cancelChannels(world, eid);
    activateUnitOrder(world, eid, map);
  }
  return true;
}

function executeResearch(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
): CommandEffectResult {
  const eid = cmd.units?.[0];
  if (!eid || (cmd.units?.length ?? 0) !== 1 || faction[eid] !== playerFaction || buildState[eid] !== BuildState.Complete || adrift(eid) ||
    (isHatchType(buildingType[eid]) && upgradingTo[eid] > 0)) {
    return effectRejected('invalid-state');
  }
  const type = cmd.data as UpgradeType;
  const res = resources?.[playerFaction];
  if (!res) return effectRejected('unavailable');
  switch (startResearch(world, eid, type, res, true)) {
    case 'started': case 'queued': return { status: 'applied' };
    case 'missing-tech': return effectRejected('missing-prerequisite');
    case 'busy': return effectRejected('invalid-state');
    case 'queue-full': return effectRejected('queue-full');
    case 'done': return effectRejected('unavailable');
    case 'too-expensive': return effectRejected(shortOf(res, getUpgradeCost(type, res.upgrades[type])?.minerals ?? 0));
  }
}

function executeAddon(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
  map: MapData,
  createBuilding: CreateBuilding | undefined,
): CommandEffectResult {
  const eid = cmd.units?.[0];
  if (!eid || (cmd.units?.length ?? 0) !== 1 || !hasComponents(world, eid, BUILDING) ||
    faction[eid] !== playerFaction || buildState[eid] !== BuildState.Complete || adrift(eid) ||
    ![BuildingType.Barracks, BuildingType.Factory, BuildingType.Starport].includes(buildingType[eid])) {
    return effectRejected('invalid-state');
  }
  const res = resources?.[playerFaction];
  if (!res || !createBuilding) return effectRejected('unavailable');
  if (addonType[eid] !== AddonType.None) return effectRejected('invalid-state');
  if (addonPending[eid] !== AddonType.None || queuedCount(eid) > 0) return effectRejected('invalid-state');
  return startAddon(world, eid, cmd.data as AddonType.TechLab | AddonType.Reactor, res, map, createBuilding);
}

function executeBuildingUpgrade(
  world: World,
  cmd: GameCommand,
  resources: Record<number, PlayerResources> | undefined,
  playerFaction: Faction,
): CommandEffectResult {
  const eid = cmd.units?.[0];
  if (!eid || (cmd.units?.length ?? 0) !== 1 || !hasComponents(world, eid, BUILDING) ||
    faction[eid] !== playerFaction || buildState[eid] !== BuildState.Complete || adrift(eid) || upgradingTo[eid] !== 0 || labResearch[eid] > 0) {
    return effectRejected('invalid-state');
  }
  const type = cmd.data as BuildingType;
  const current = buildingType[eid];
  // A Hatchery goes on hatching meanwhile; the others have to be idle
  if (!NEXT_FORMS[current]?.includes(type) || (isHatchType(current) ? countOf(eid, UnitType.Queen) : queuedCount(eid)) > 0) return effectRejected('invalid-state');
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

function executeLeaveGround(world: World, cmd: GameCommand, map: MapData, gameTime: number): CommandEffectResult {
  let result: CommandEffectResult = effectRejected('invalid-state');
  for (const eid of cmd.units ?? []) {
    // Told ahead of time, on the way to where it lands
    if (cmd.shiftHeld && adrift(eid)) {
      result = issueSemanticOrder(world, eid, 'LeaveGround', posX[eid], posY[eid], true).accepted ? { status: 'applied' } : effectRejected('queue-full');
    } else if (leaveGround(world, eid, map, gameTime)) result = { status: 'applied' };
  }
  return result;
}

/** One structure goes down per click: the nearest that is not on its way to another site already. */
function executeSettle(world: World, cmd: GameCommand, map: MapData): CommandEffectResult {
  const tile = worldToTile(cmd.wx!, cmd.wy!);
  const store = unitOrders(world);
  let best = 0;
  let bestScore = Infinity;
  for (const eid of cmd.units ?? []) {
    if (!takesMoves(eid) || (cmd.data !== undefined && buildingType[eid] !== cmd.data)) continue;
    const taken = store.snapshot(eid).some((order) => order.kind === 'Settle');
    const score = Math.hypot(posX[eid] - cmd.wx!, posY[eid] - cmd.wy!) + (taken ? 1e6 : 0);
    if (score < bestScore) { best = eid; bestScore = score; }
  }
  if (best === 0) return effectRejected('invalid-state');
  const problem = siteProblem(map, faction[best] as Faction, buildingType[best], tile.col, tile.row);
  if (problem) return effectRejected(problem);
  const at = siteCentre(buildingType[best], tile.col, tile.row);
  const queued = issueSemanticOrder(world, best, 'Settle', at.x, at.y, cmd.shiftHeld ?? false);
  if (!queued.accepted) return effectRejected('queue-full');
  if (queued.activated) activateUnitOrder(world, best, map);
  return { status: 'applied' };
}

function executeOrbitalCall(
  world: World, cmd: GameCommand, resources: Record<number, PlayerResources> | undefined, owner: Faction, gameTime: number, events?: SimulationEventSink,
): CommandEffectResult {
  const orbital = cmd.units?.find((eid) => energy[eid] >= ORBITAL_CALL_COST && !adrift(eid));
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
    callExtraSupplies(world, depot, res, gameTime, events);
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
    // A hatchery that turns into its next form goes on with its larvae, but not with Queens (DisableAbils)
    } else if (adrift(eid) || addonPending[eid] > 0 || (upgradingTo[eid] > 0 && !(isHatchType(buildingType[eid]) && type !== UnitType.Queen))) {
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
      // Spread orders: larvae come from the fullest hatchery, training goes to the shortest queue. Eggs do not hold a Queen up
      const load = !isHatchType(buildingType[eid]) ? queuedCount(eid) / (addonType[eid] === AddonType.Reactor ? 2 : 1)
        : type !== UnitType.Queen ? -larvaCount[eid]
          : countOf(eid, UnitType.Queen) + (labResearch[eid] > 0 ? 1 : 0);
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

/** Give up an unfinished structure for 75% of its price. DeathSystem frees the ground and the builder. */
function abandon(eid: number, res: PlayerResources | undefined): void {
  const def = BUILDING_DEFS[buildingType[eid]];
  if (res && def) {
    res.minerals += Math.floor(def.costMinerals * 0.75);
    res.gas += Math.floor(def.costGas * 0.75);
  }
  // Death clears up the ground and frees the builder
  hpCurrent[eid] = 0;
  calledOff[eid] = 1;
  if (addonHost[eid] > 0) untieAddon(addonHost[eid]);
}

/** Escape on a structure: stop its add-on, its upgrade, or the last thing it was told to make. */
function cancelWork(eid: number, res: PlayerResources): boolean {
  if (addonPending[eid] > 0) {
    abandon(addonEid[eid], res);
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

/** Cancel on cocoons. False if there is none among the units. */
function cancelMorphs(world: World, units: readonly number[] | undefined, resources: Record<number, PlayerResources>): boolean {
  return (units ?? []).filter((eid) => cancelMorph(world, eid, resources)).length > 0;
}

/** The Drone in a cancelled structure climbs out as it went in. A geyser stays closed, so there it comes out beside. */
function releaseDrone(site: number, map: MapData, spawnUnit: (type: UnitType, side: Faction, x: number, y: number) => number): void {
  let x = posX[site];
  let y = posY[site];
  if (isGasBuilding(buildingType[site])) {
    const { col, row } = worldToTile(x, y);
    const beside = findNearestWalkableTile(map, col, row);
    if (beside) ({ x, y } = tileToWorld(beside.col, beside.row));
  }
  const drone = spawnUnit(UnitType.Drone, faction[site] as Faction, x, y);
  if (drone > 0) hpCurrent[drone] = Math.min(hpMax[drone], droneInside[site]);
  droneInside[site] = 0;
}

function cancelSelectedBuildings(world: World, resources: Record<number, PlayerResources>, capturedActors: readonly number[] | undefined, map: MapData, spawnUnit: ((type: UnitType, side: Faction, x: number, y: number) => number) | undefined, stopRooting: (eid: number) => boolean): boolean {
  let canceled = false;
  const bits = SELECTABLE | POSITION | BUILDING;
  const candidates = capturedActors ?? Array.from({ length: Math.max(0, world.nextEid - 1) }, (_, i) => i + 1);
  for (const eid of candidates) {
    if (!hasComponents(world, eid, bits)) continue;
    if (capturedActors === undefined && selected[eid] !== 1) continue;
    if (hpCurrent[eid] > 0 && buildState[eid] === BuildState.Complete && resources[faction[eid]] && !canceled) {
      canceled = adrift(eid) ? stopRooting(eid) : cancelWork(eid, resources[faction[eid]]);
      continue;
    }
    if (buildState[eid] !== BuildState.UnderConstruction) continue;
    if (hpCurrent[eid] <= 0) continue; // repeated cancellation must not refund twice

    abandon(eid, resources[faction[eid]]);
    canceled = true;
    if (droneInside[eid] > 0 && spawnUnit) releaseDrone(eid, map, spawnUnit);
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
  units = units.filter((eid) => !standsStill(world, eid));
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
  if (units.some((eid) => isAir[eid] === 0) && mainEndTile.col >= 0 && mainEndTile.col < map.cols && mainEndTile.row >= 0 && mainEndTile.row < map.rows) {
    if (map.walkable[mainEndTile.row * map.cols + mainEndTile.col] !== 1) {
      const walkable = findNearestWalkableTile(map, mainEndTile.col, mainEndTile.row, worldToTile(centreX, centreY));
      if (walkable) {
        mainEndTile = walkable;
        const wp = tileToWorld(mainEndTile.col, mainEndTile.row);
        formationTargetX = wp.x;
        formationTargetY = wp.y;
      }
    }
  }

  let accepted = true;
  const send = (eid: number): void => {
    if (!accepted || siegeMode[eid] === SiegeMode.Sieged || siegeMode[eid] === SiegeMode.Packing || siegeMode[eid] === SiegeMode.Unpacking || rooted(eid)) return;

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
    if (!queued.accepted) { accepted = false; return; }
    if (queued.activated) {
      if (!preserveBuilderLink) {
        cancelWorkerActivity(world, eid);
        releaseBuilderAssignment(world, eid);
        cancelChannels(world, eid);
      }
      activateUnitOrder(world, eid, map, destX, destY);
    }
  };
  if (units.length < SHARED_FROM) units.forEach(send);
  else sendTogether(map, mainEndTile.row * map.cols + mainEndTile.col, () => { units.forEach(send); });
  return accepted;
}

/** From this many units on, one search for all of them is cheaper than one for each. */
const SHARED_FROM = 4;
