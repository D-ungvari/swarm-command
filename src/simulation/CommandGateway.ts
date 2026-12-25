import { rallies } from '../systems/Rally';
import { inTransit } from '../ecs/casting';
import { isGasBuilding } from '../systems/Construction';
import { inBunker } from '../systems/CargoSystem';
import { canAimAt } from '../systems/FogSystem';
import { adrift, takesMoves } from '../systems/MobileStructures';
import { cocoonAnswers, inCocoon } from '../systems/MorphSystem';
import { changingForm, planted, rooted } from '../systems/SpecialistSystem';
import {
  BUILDING, HEALTH, MOVEMENT, ATTACK, POSITION, RENDERABLE, SELECTABLE, UNIT_TYPE, WORKER,
  buildState, buildingType, burrowed, faction, hpCurrent, isAir, posX, posY, renderHeight, renderWidth, selected, unitType, loadedInto, cargoCount, resourceType,
} from '../ecs/components';
import { AddonType, BuildState, BuildingType, Faction, isHatchType, ResourceType, TILE_SIZE, UnitType, UpgradeType, MORPH_DEFS, morphsFrom, NEXT_FORMS } from '../constants';
import { autocastsOf, readAutocast } from '../data/autocast';
import { BUILDING_DEFS } from '../data/buildings';
import { salvageable } from '../data/cargo';
import { MOBILE_FORMS } from '../data/mobileStructures';
import { UNIT_DEFS } from '../data/units';
import { abilityStructure, abilityUpgrade, BURROW_TIMES } from '../data/upgrades';
import { entityRef, hasComponents, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import type { PlayerResources } from '../types';
import { findAttackTargetAt, findBuildingAt, findEnemyAt, findFriendlyAt, findFriendlyBuildingAt, findResourceAt, hasCompletedBuilding } from '../ecs/queries';
import {
  type ActorCommandResult, type CommandAdmission, type CommandEnvelope,
  type CommandExecutionResult, type CommandRejectionReason, type CommandSource,
  commandFromEnvelope, isCommandEnvelope,
} from './Commands';

let fallbackSessionSequence = 0;

export interface CommandIssueContext {
  issuer?: number;
  source?: CommandSource;
  executeTick?: number;
  playerFaction?: Faction;
}

export interface CommandBatchResult {
  readonly commands: GameCommand[];
  readonly results: CommandExecutionResult[];
}

const VALID_COMMAND_TYPES = new Set<number>([
  CommandType.Move, CommandType.AttackMove, CommandType.AttackTarget, CommandType.Stop,
  CommandType.HoldPosition, CommandType.Patrol, CommandType.Stim, CommandType.SiegeToggle,
  CommandType.Gather, CommandType.SetRally, CommandType.BuildPlace, CommandType.Produce,
  CommandType.Cancel, CommandType.Select, CommandType.BoxSelect, CommandType.AddSelect,
  CommandType.DoubleClickSelect, CommandType.ControlGroupAssign, CommandType.ControlGroupRecall,
  CommandType.ControlGroupAdd, CommandType.CycleSubgroup, CommandType.Cloak, CommandType.GenerateCreep, CommandType.InjectLarva,
  CommandType.Yamato, CommandType.CorrosiveBile, CommandType.FungalGrowth, CommandType.Abduct,
  CommandType.Snipe, CommandType.Transfuse, CommandType.DepotLower, CommandType.ControlGroupRecallCenter,
  CommandType.ControlGroupSteal, CommandType.CausticSpray, CommandType.LockOn, CommandType.BlindingCloud,
  CommandType.ParasiticBomb, CommandType.ViperConsume, CommandType.BanelingBurrow, CommandType.RoachBurrow,
  CommandType.EMP, CommandType.KD8Charge, CommandType.NeuralParasite, CommandType.Morph,
  CommandType.LoadTransport, CommandType.UnloadTransport, CommandType.MedivacBoost, CommandType.TacticalJump, CommandType.ReturnCargo,
  CommandType.Research, CommandType.Addon, CommandType.BuildingUpgrade,
  CommandType.CalldownMule, CommandType.ScannerSweep, CommandType.ExtraSupplies, CommandType.Salvage, CommandType.PlantTumor,
  CommandType.Burrow, CommandType.SpawnLocusts, CommandType.DefenderZone, CommandType.FighterMode,
  CommandType.AutoTurret, CommandType.InterferenceMatrix, CommandType.AntiArmorMissile, CommandType.LeaveGround, CommandType.Settle, CommandType.Repair,
  CommandType.Explode, CommandType.StructureAttack,
  CommandType.ToggleAutocast, CommandType.Heal, CommandType.MineAttack,
]);
// Only actions routed by Simulation.step into CommandSystem are admissible here.
// Selection and control-group inputs remain owned by SelectionController.
const SIMULATION_COMMAND_TYPES = new Set<number>([
  CommandType.Move, CommandType.AttackMove, CommandType.Stop, CommandType.HoldPosition, CommandType.Patrol,
  CommandType.Stim, CommandType.SiegeToggle, CommandType.Cloak, CommandType.GenerateCreep, CommandType.InjectLarva, CommandType.Yamato,
  CommandType.CorrosiveBile, CommandType.FungalGrowth, CommandType.Abduct, CommandType.Snipe,
  CommandType.Transfuse, CommandType.DepotLower, CommandType.Cancel, CommandType.CausticSpray,
  CommandType.LockOn, CommandType.BlindingCloud, CommandType.ParasiticBomb, CommandType.ViperConsume,
  CommandType.BanelingBurrow, CommandType.RoachBurrow, CommandType.EMP, CommandType.KD8Charge,
  CommandType.NeuralParasite, CommandType.Morph, CommandType.LoadTransport, CommandType.UnloadTransport,
  CommandType.MedivacBoost, CommandType.TacticalJump, CommandType.ReturnCargo, CommandType.Produce, CommandType.BuildPlace,
  CommandType.Research, CommandType.Addon, CommandType.BuildingUpgrade,
  CommandType.CalldownMule, CommandType.ScannerSweep, CommandType.ExtraSupplies, CommandType.Salvage, CommandType.PlantTumor,
  CommandType.Burrow, CommandType.SpawnLocusts, CommandType.DefenderZone, CommandType.FighterMode,
  CommandType.AutoTurret, CommandType.InterferenceMatrix, CommandType.AntiArmorMissile, CommandType.LeaveGround, CommandType.Settle, CommandType.Repair,
  CommandType.Explode, CommandType.StructureAttack,
  CommandType.ToggleAutocast, CommandType.Heal, CommandType.MineAttack,
]);

const BUILDING_COMMANDS = new Set<number>([
  CommandType.Cancel,
  CommandType.Research, CommandType.Addon, CommandType.BuildingUpgrade,
  CommandType.CalldownMule, CommandType.ScannerSweep, CommandType.ExtraSupplies,
]);
const WORLD_POINT_COMMANDS = new Set<number>([
  CommandType.Move, CommandType.AttackMove, CommandType.Patrol, CommandType.BuildPlace, CommandType.Yamato,
  CommandType.CorrosiveBile, CommandType.FungalGrowth, CommandType.Abduct, CommandType.Transfuse,
  CommandType.Snipe, CommandType.CausticSpray, CommandType.LockOn, CommandType.BlindingCloud,
  CommandType.ParasiticBomb, CommandType.EMP, CommandType.KD8Charge, CommandType.NeuralParasite,
  CommandType.TacticalJump, CommandType.CalldownMule, CommandType.ScannerSweep, CommandType.ExtraSupplies, CommandType.PlantTumor,
  CommandType.SpawnLocusts, CommandType.DefenderZone, CommandType.AutoTurret, CommandType.InterferenceMatrix, CommandType.AntiArmorMissile, CommandType.Settle, CommandType.Repair,
  CommandType.Heal, CommandType.MineAttack,
]);
/** All that a structure in the air or on its roots answers to. */
const ADRIFT_ANSWERS = new Set<number>([
  CommandType.Move, CommandType.Stop, CommandType.HoldPosition, CommandType.Patrol, CommandType.AttackMove, CommandType.LeaveGround, CommandType.Settle, CommandType.Cancel,
]);
/** All that a burrowed unit answers to. Whether it can move is up to `rooted`. */
const BURROWED_ANSWERS = new Set<number>([
  CommandType.Burrow, CommandType.BanelingBurrow, CommandType.RoachBurrow, CommandType.Move, CommandType.AttackMove, CommandType.Patrol, CommandType.Stop, CommandType.HoldPosition,
  CommandType.Explode, CommandType.StructureAttack,
  CommandType.ToggleAutocast, CommandType.MineAttack,
]);
/** Orders that dug-in and deployed units ignore. Those that are coming up take them, and go once they are out. */
const ROOTED_REFUSES = new Set<number>([CommandType.Move, CommandType.AttackMove, CommandType.Patrol]);
const UNIT_COMMAND_TYPES = new Map<CommandType, readonly UnitType[]>([
  [CommandType.Stim, [UnitType.Marine, UnitType.Marauder]],
  [CommandType.SiegeToggle, [UnitType.SiegeTank, UnitType.Viking, UnitType.Hellion, UnitType.Thor]],
  [CommandType.Cloak, [UnitType.Banshee, UnitType.Ghost]],
  [CommandType.GenerateCreep, [UnitType.Overlord, UnitType.OverlordTransport]],
  [CommandType.InjectLarva, [UnitType.Queen]],
  [CommandType.Yamato, [UnitType.Battlecruiser]],
  [CommandType.CorrosiveBile, [UnitType.Ravager]],
  [CommandType.FungalGrowth, [UnitType.Infestor]],
  [CommandType.Abduct, [UnitType.Viper]],
  [CommandType.Snipe, [UnitType.Ghost]],
  [CommandType.Transfuse, [UnitType.Queen]],
  [CommandType.CausticSpray, [UnitType.Corruptor]],
  [CommandType.LockOn, [UnitType.Cyclone]],
  [CommandType.BlindingCloud, [UnitType.Viper]],
  [CommandType.ParasiticBomb, [UnitType.Viper]],
  [CommandType.ViperConsume, [UnitType.Viper]],
  [CommandType.BanelingBurrow, [UnitType.Baneling]],
  [CommandType.RoachBurrow, [UnitType.Roach]],
  [CommandType.EMP, [UnitType.Ghost]],
  [CommandType.KD8Charge, [UnitType.Reaper]],
  [CommandType.NeuralParasite, [UnitType.Infestor]],
  [CommandType.LoadTransport, [UnitType.Medivac, UnitType.OverlordTransport]],
  [CommandType.UnloadTransport, [UnitType.Medivac, UnitType.OverlordTransport]],
  [CommandType.MedivacBoost, [UnitType.Medivac]],
  [CommandType.TacticalJump, [UnitType.Battlecruiser]],
  [CommandType.Burrow, Object.keys(BURROW_TIMES).map(Number)],
  [CommandType.SpawnLocusts, [UnitType.SwarmHost]],
  [CommandType.DefenderZone, [UnitType.Liberator]],
  [CommandType.FighterMode, [UnitType.Liberator]],
  [CommandType.AutoTurret, [UnitType.Raven]],
  [CommandType.InterferenceMatrix, [UnitType.Raven]],
  [CommandType.AntiArmorMissile, [UnitType.Raven]],
  [CommandType.Repair, [UnitType.SCV, UnitType.MULE]],
  [CommandType.Explode, [UnitType.Baneling]],
  [CommandType.StructureAttack, [UnitType.Baneling]],
  [CommandType.ToggleAutocast, Object.keys(UNIT_DEFS).map(Number).filter((type) => autocastsOf(type) !== 0)],
  [CommandType.Heal, [UnitType.Medivac]],
  [CommandType.MineAttack, [UnitType.WidowMine]],
]);

function createSessionId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  fallbackSessionSequence++;
  return `swarm-session-${Date.now()}-${fallbackSessionSequence}`;
}

function reject(reason: CommandRejectionReason): CommandAdmission {
  return { status: 'rejected', reason };
}

function immutableAction(command: GameCommand): CommandEnvelope['action'] {
  return Object.freeze({
    type: command.type,
    ...(command.wx !== undefined ? { wx: command.wx } : {}),
    ...(command.wy !== undefined ? { wy: command.wy } : {}),
    ...(command.data !== undefined && command.type !== CommandType.LoadTransport ? { data: command.data } : {}),
    ...(command.shiftHeld !== undefined ? { shiftHeld: command.shiftHeld } : {}),
    ...(command.pointOnly ? { pointOnly: true } : {}),
    ...(command.forced ? { forced: true } : {}),
  });
}

function isFiniteOptional(value: number | undefined): boolean {
  return value === undefined || Number.isFinite(value);
}

export class CommandGateway {
  readonly sessionId = createSessionId();
  private nextSequence = 1;
  private currentTick = 0;
  private lastConsumedSequence = 0;

  constructor(readonly world: World) {}

  get tick(): number { return this.currentTick; }
  get nextTick(): number { return this.currentTick + 1; }

  /** Capture immutable intent and generation-stamped identities at issue time. */
  admit(command: GameCommand, context: CommandIssueContext = {}): CommandAdmission {
    if (!command || !Number.isInteger(command.type) || !VALID_COMMAND_TYPES.has(command.type) ||
      !isFiniteOptional(command.wx) || !isFiniteOptional(command.wy) || !isFiniteOptional(command.data) ||
      (command.units !== undefined && !Array.isArray(command.units)) ||
      (command.data !== undefined && !Number.isInteger(command.data)) ||
      (command.shiftHeld !== undefined && typeof command.shiftHeld !== 'boolean') ||
      (WORLD_POINT_COMMANDS.has(command.type) && (!Number.isFinite(command.wx) || !Number.isFinite(command.wy))) ||
      (command.targetEid !== undefined && !Number.isInteger(command.targetEid)) ||
      (context.issuer !== undefined && (!Number.isInteger(context.issuer) || context.issuer <= 0)) ||
      (context.source !== undefined && !['human', 'ai', 'scenario'].includes(context.source)) ||
      (context.executeTick !== undefined && !Number.isInteger(context.executeTick))) {
      return reject('malformed-command');
    }
    if (!SIMULATION_COMMAND_TYPES.has(command.type)) return reject('unsupported-command');
    if (context.executeTick !== undefined && context.executeTick !== this.nextTick) return reject('wrong-tick');
    if (!this.validActionPayload(command.type, command.data)) return reject('malformed-command');

    const actorIds = command.units ?? [];
    if (actorIds.some((id) => !Number.isInteger(id) || id <= 0)) return reject('invalid-actor');
    if (new Set(actorIds).size !== actorIds.length) return reject('malformed-command');
    const actors: EntityRef[] = [];
    for (const id of actorIds) {
      const ref = entityRef(this.world, id);
      if (!ref) return reject('invalid-actor');
      if (resolveEntityRef(this.world, ref) === null) return reject('dead-actor');
      actors.push(ref);
    }

    const capturedTargetId = command.targetEid ??
      (command.type === CommandType.LoadTransport ? command.data : this.findIssueTarget(command, context.playerFaction));
    if (command.type === CommandType.LoadTransport && (!Number.isInteger(capturedTargetId) || capturedTargetId! <= 0)) {
      return reject('invalid-target');
    }
    let target: EntityRef | undefined;
    if (capturedTargetId !== undefined && capturedTargetId > 0) {
      const ref = entityRef(this.world, capturedTargetId);
      if (!ref) return reject('invalid-target');
      if (resolveEntityRef(this.world, ref) === null) return reject('invalid-target');
      target = ref;
    }

    const sequence = this.nextSequence++;
    const envelope: CommandEnvelope = Object.freeze({
      sessionId: this.sessionId,
      sequence,
      token: `${this.sessionId}:${sequence}`,
      executeTick: context.executeTick ?? this.nextTick,
      issuer: context.issuer ?? 1,
      source: context.source ?? 'human',
      actors: Object.freeze(actors),
      ...(target ? { target } : {}),
      action: immutableAction(command),
    });
    return { status: 'accepted', envelope };
  }

  private findIssueTarget(command: GameCommand, playerFaction?: Faction): number | undefined {
    if (command.wx === undefined || command.wy === undefined || playerFaction === undefined) return undefined;
    const { wx, wy } = command;
    switch (command.type) {
      case CommandType.Move:
        return this.resourceAt(wx, wy) ||
          findBuildingAt(this.world, wx, wy, BuildingType.Refinery) ||
          findBuildingAt(this.world, wx, wy, BuildingType.Extractor) ||
          findFriendlyBuildingAt(this.world, wx, wy, playerFaction) ||
          findFriendlyAt(this.world, wx, wy, playerFaction) ||
          findEnemyAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.AttackMove:
      case CommandType.AttackTarget:
        return command.pointOnly ? undefined : findAttackTargetAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.Yamato:
      case CommandType.Abduct:
      case CommandType.Snipe:
      case CommandType.LockOn:
      case CommandType.NeuralParasite:
      case CommandType.InterferenceMatrix:
      case CommandType.MineAttack:
        return findEnemyAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.CalldownMule:
        return findResourceAt(this.world, wx, wy) || undefined;
      case CommandType.ExtraSupplies:
        return findBuildingAt(this.world, wx, wy, BuildingType.SupplyDepot) || undefined;
      case CommandType.ParasiticBomb:
        return findEnemyAirAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.CausticSpray: {
        const target = findEnemyAt(this.world, wx, wy, playerFaction);
        return target > 0 && hasComponents(this.world, target, BUILDING) ? target : undefined;
      }
      case CommandType.Heal:
        return findFriendlyAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.Transfuse:
      case CommandType.Repair:
        return findFriendlyAt(this.world, wx, wy, playerFaction) || findFriendlyBuildingAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.ViperConsume:
        return findFriendlyBuildingAt(this.world, wx, wy, playerFaction) || undefined;
      case CommandType.InjectLarva:
        return this.nearestHatchery(wx, wy, playerFaction) || undefined;
      default:
        return undefined;
    }
  }

  /** A mineral field or a free geyser. One with a structure on top is out of reach: the click means the structure. */
  private resourceAt(wx: number, wy: number): number {
    const resource = findResourceAt(this.world, wx, wy);
    if (resource <= 0 || resourceType[resource] !== ResourceType.Gas) return resource;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (hasComponents(this.world, eid, BUILDING) && hpCurrent[eid] > 0 && isGasBuilding(buildingType[eid])
        && Math.abs(posX[eid] - posX[resource]) <= TILE_SIZE * 1.5 && Math.abs(posY[eid] - posY[resource]) <= TILE_SIZE * 1.5) return 0;
    }
    return resource;
  }

  /** The hatchery clicked on. A click beside one still means that one. */
  private nearestHatchery(wx: number, wy: number, owner: Faction): number {
    let best = 0;
    let bestDistance = Infinity;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, BUILDING) || faction[eid] !== owner || hpCurrent[eid] <= 0 || buildState[eid] !== BuildState.Complete || !isHatchType(buildingType[eid])) continue;
      const distance = (posX[eid] - wx) ** 2 + (posY[eid] - wy) ** 2;
      if (distance < bestDistance) { bestDistance = distance; best = eid; }
    }
    return best;
  }

  /** Validate once at the authoritative tick, preserving accepted sequence order. */
  execute(
    inputs: readonly (GameCommand | CommandEnvelope)[],
    tick: number,
    playerFaction: Faction,
    resources?: Record<number, PlayerResources>,
  ): CommandBatchResult {
    if (!Number.isInteger(tick) || tick !== this.nextTick) {
      return {
        commands: [],
        results: inputs.map((input) => this.rejectionResult(
          isCommandEnvelope(input) ? input.sequence : 0,
          tick,
          'wrong-tick',
          isCommandEnvelope(input) ? input.sessionId : this.sessionId,
        )),
      };
    }
    const normalized: Array<CommandEnvelope | { raw: GameCommand }> = inputs.map((input) =>
      isCommandEnvelope(input) ? input : { raw: input });
    const due: CommandEnvelope[] = [];
    const rejected: CommandExecutionResult[] = [];

    for (const item of normalized) {
      if ('raw' in item) {
        const command = item.raw;
        // Direct Simulation callers are a compatibility adapter; production queues
        // already carry issue-time refs. Both paths use the same ownership checks.
        const legacyUnits = command.units ?? this.selectedActors();
        const admission = this.admit({ ...command, units: legacyUnits }, { executeTick: tick });
        if (admission.status === 'accepted') {
          due.push(admission.envelope);
        }
        else rejected.push(this.rejectionResult(0, tick, admission.reason));
      } else {
        due.push(item);
      }
    }

    due.sort((a, b) => a.executeTick - b.executeTick || a.sequence - b.sequence);
    const commands: GameCommand[] = [];
    for (const envelope of due) {
      const reason = this.validateEnvelope(envelope, tick);
      if (reason) {
        rejected.push(this.rejectionResult(envelope.sequence, tick, reason, envelope.sessionId));
        continue;
      }
      if (envelope.sequence <= this.lastConsumedSequence) {
        rejected.push(this.rejectionResult(envelope.sequence, tick, 'duplicate-sequence', envelope.sessionId));
        continue;
      }
      this.lastConsumedSequence = envelope.sequence;

      const aim = envelope.target ? resolveEntityRef(this.world, envelope.target) : null;
      const shoots = aim !== null && faction[aim] !== playerFaction && faction[aim] !== 0;
      const validActors: EntityRef[] = [];
      const actorResults: ActorCommandResult[] = [];
      for (const actor of envelope.actors) {
        const eid = resolveEntityRef(this.world, actor);
        const actorReason: CommandRejectionReason | undefined = eid === null ? 'dead-actor'
          : faction[eid] !== playerFaction ? 'foreign-issuer'
          : !this.canActorExecute(envelope.action.type, eid, envelope.action.data, resources, playerFaction, shoots) ? 'incapable-actor'
          : undefined;
        if (actorReason) actorResults.push({ actor, status: 'rejected', reason: actorReason });
        else {
          validActors.push(actor);
          actorResults.push({ actor, status: 'dispatched' });
        }
      }
      if (validActors.length === 0) {
        const reason = actorResults[0]?.reason ?? 'invalid-actor';
        rejected.push({
          sessionId: envelope.sessionId, sequence: envelope.sequence, token: envelope.token, executeTick: envelope.executeTick,
          status: 'rejected', reason, actors: Object.freeze(actorResults),
        });
        continue;
      }

      commands.push(commandFromEnvelope({ ...envelope, actors: Object.freeze(validActors) }));
      rejected.push({
        sessionId: envelope.sessionId, sequence: envelope.sequence, token: envelope.token, executeTick: envelope.executeTick,
        status: 'dispatched', actors: Object.freeze(actorResults),
      });
    }

    this.currentTick = Math.max(this.currentTick, tick);
    rejected.sort((a, b) => a.executeTick - b.executeTick || a.sequence - b.sequence);
    return { commands, results: rejected };
  }

  toLegacyCommand(command: GameCommand | CommandEnvelope): GameCommand {
    return isCommandEnvelope(command) ? commandFromEnvelope(command) : { ...command, units: command.units ? [...command.units] : undefined };
  }

  private validateEnvelope(envelope: CommandEnvelope, tick: number): CommandRejectionReason | undefined {
    if (!envelope || typeof envelope !== 'object' || typeof envelope.sessionId !== 'string' ||
      !Array.isArray(envelope.actors) || !envelope.action || typeof envelope.action !== 'object') return 'malformed-command';
    if (envelope.sessionId !== this.sessionId) return 'stale-session';
    if (!Number.isInteger(envelope.sequence) || envelope.sequence <= 0 || envelope.token !== `${envelope.sessionId}:${envelope.sequence}` ||
      !Number.isInteger(envelope.issuer) || envelope.issuer <= 0 ||
      !['human', 'ai', 'scenario'].includes(envelope.source)) return 'malformed-command';
    if (envelope.sequence >= this.nextSequence || envelope.issuer !== 1) return 'foreign-issuer';
    if (envelope.executeTick !== tick) return 'wrong-tick';
    if (!Number.isInteger(envelope.action.type) || !VALID_COMMAND_TYPES.has(envelope.action.type)) return 'malformed-command';
    if (!SIMULATION_COMMAND_TYPES.has(envelope.action.type)) return 'unsupported-command';
    if (!this.validActionPayload(envelope.action.type, envelope.action.data)) return 'malformed-command';
    if (!isFiniteOptional(envelope.action.data) ||
      (envelope.action.data !== undefined && !Number.isInteger(envelope.action.data)) ||
      (envelope.action.shiftHeld !== undefined && typeof envelope.action.shiftHeld !== 'boolean')) return 'malformed-command';
    if (WORLD_POINT_COMMANDS.has(envelope.action.type) &&
      (!Number.isFinite(envelope.action.wx) || !Number.isFinite(envelope.action.wy))) return 'malformed-command';
    if (envelope.actors.length === 0) return 'invalid-actor';
    if (envelope.actors.some((actor) => !actor || !Number.isInteger(actor.id) || !Number.isInteger(actor.generation))) return 'malformed-command';
    if (envelope.target && (!Number.isInteger(envelope.target.id) || !Number.isInteger(envelope.target.generation))) return 'malformed-command';
    if (envelope.target && resolveEntityRef(this.world, envelope.target) === null) return 'invalid-target';
    return undefined;
  }

  private canActorExecute(
    commandType: CommandType,
    eid: number,
    data: number | undefined,
    resources: Record<number, PlayerResources> | undefined,
    playerFaction: Faction,
    /** The order is aimed at an enemy. */
    shoots = false,
  ): boolean {
    if (commandType === CommandType.BuildPlace) return hasComponents(this.world, eid, WORKER);
    if (commandType === CommandType.LeaveGround || commandType === CommandType.Settle) {
      return hasComponents(this.world, eid, BUILDING) && buildState[eid] === BuildState.Complete && MOBILE_FORMS[buildingType[eid]] !== undefined;
    }
    if (hasComponents(this.world, eid, BUILDING) && adrift(eid)) {
      if (!ADRIFT_ANSWERS.has(commandType)) return false;
      if (commandType === CommandType.Cancel) return true;
      // Crawlers can be sent along with an attack, though they do not fight on the way
      return takesMoves(eid) && (commandType !== CommandType.AttackMove || !MOBILE_FORMS[buildingType[eid]]?.air);
    }
    if (commandType === CommandType.Produce) {
      if (!hasComponents(this.world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) return false;
      const produces = BUILDING_DEFS[buildingType[eid]]?.produces;
      const slotIndex = data ?? 0;
      return produces !== undefined && Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < produces.length;
    }
    if (commandType === CommandType.Cancel) {
      return hasComponents(this.world, eid, BUILDING) || inCocoon(eid);
    }
    if (commandType === CommandType.DepotLower) {
      return hasComponents(this.world, eid, BUILDING) && buildingType[eid] === BuildingType.SupplyDepot &&
        buildState[eid] === BuildState.Complete;
    }
    // A rally point may be set while the structure is still going up
    if (commandType === CommandType.SetRally) {
      return hasComponents(this.world, eid, BUILDING) && (buildState[eid] === BuildState.Complete || rallies(buildingType[eid]));
    }
    if (commandType === CommandType.Research) {
      return hasComponents(this.world, eid, BUILDING) && buildState[eid] === BuildState.Complete;
    }
    if (commandType === CommandType.Addon) {
      return hasComponents(this.world, eid, BUILDING) && buildState[eid] === BuildState.Complete &&
        [BuildingType.Barracks, BuildingType.Factory, BuildingType.Starport].includes(buildingType[eid]);
    }
    if (commandType === CommandType.BuildingUpgrade) {
      if (!hasComponents(this.world, eid, BUILDING) || buildState[eid] !== BuildState.Complete) return false;
      return data !== undefined && NEXT_FORMS[buildingType[eid]]?.includes(data) === true;
    }
    const structure = hasComponents(this.world, eid, BUILDING);
    if (commandType === CommandType.PlantTumor) return structure ? buildingType[eid] === BuildingType.CreepTumor : unitType[eid] === UnitType.Queen;
    if (structure && (commandType === CommandType.LoadTransport || commandType === CommandType.UnloadTransport)) {
      return buildingType[eid] === BuildingType.Bunker;
    }
    if (commandType === CommandType.Salvage) return structure && salvageable(buildingType[eid]);
    // Passengers take no orders, apart from what a Bunker passes on to its garrison
    if (loadedInto[eid] > 0 && !inTransit(eid) && !(inBunker(eid) && (commandType === CommandType.Stim || commandType === CommandType.AttackMove || commandType === CommandType.Stop))) return false;
    if (commandType === CommandType.CalldownMule || commandType === CommandType.ScannerSweep || commandType === CommandType.ExtraSupplies) {
      return hasComponents(this.world, eid, BUILDING) && buildingType[eid] === BuildingType.OrbitalCommand;
    }
    if (BUILDING_COMMANDS.has(commandType)) return hasComponents(this.world, eid, BUILDING);
    if (inCocoon(eid)) return cocoonAnswers(eid, commandType);
    if (rooted(eid) && ROOTED_REFUSES.has(commandType) && (planted(eid) || !changingForm(eid)) && !(shoots && unitType[eid] === UnitType.Lurker)) return false;
    if (commandType === CommandType.Move) {
      if (hasComponents(this.world, eid, BUILDING)) return buildState[eid] === BuildState.Complete || rallies(buildingType[eid]);
      return hasComponents(this.world, eid, UNIT_TYPE | MOVEMENT);
    }
    if (structure && (commandType === CommandType.AttackMove || commandType === CommandType.Stop)) {
      return hasComponents(this.world, eid, ATTACK) && buildState[eid] === BuildState.Complete;
    }
    if (!hasComponents(this.world, eid, UNIT_TYPE | MOVEMENT)) return false;
    if (commandType === CommandType.Gather || commandType === CommandType.ReturnCargo) return hasComponents(this.world, eid, WORKER);
    const research = abilityUpgrade(commandType, unitType[eid], data);
    if (research !== null && !resources?.[playerFaction]?.upgrades[research]) return false;
    const needed = abilityStructure(commandType, unitType[eid], data);
    if (needed !== null && !hasCompletedBuilding(this.world, playerFaction, needed)) return false;
    if (burrowed[eid] === 1 && !BURROWED_ANSWERS.has(commandType) && !(commandType === CommandType.SpawnLocusts && unitType[eid] === UnitType.SwarmHost)) return false;
    if (commandType === CommandType.Morph) {
      const morph = MORPH_DEFS.find((def) => def.to === data);
      return morph !== undefined && morphsFrom(morph, unitType[eid]) && cargoCount[eid] === 0;
    }
    const allowedTypes = UNIT_COMMAND_TYPES.get(commandType);
    return allowedTypes === undefined || allowedTypes.includes(unitType[eid] as UnitType);
  }

  private validActionPayload(commandType: CommandType, data: number | undefined): boolean {
    if (commandType === CommandType.BuildPlace) {
      return data !== undefined && BUILDING_DEFS[data] !== undefined;
    }
    if (commandType === CommandType.ToggleAutocast) return data !== undefined && readAutocast(data) !== null;
    if (commandType === CommandType.Settle) return data === undefined || MOBILE_FORMS[data] !== undefined;
    if (commandType === CommandType.Research) {
      return data !== undefined && data >= 0 && data < UpgradeType.COUNT;
    }
    if (commandType === CommandType.Addon) {
      return data === AddonType.TechLab || data === AddonType.Reactor;
    }
    if (commandType === CommandType.BuildingUpgrade) {
      return Object.values(NEXT_FORMS).some((forms) => forms!.includes(data as BuildingType));
    }
    return true;
  }

  private selectedActors(): number[] {
    const actors: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (selected[eid] === 1 &&
        (hasComponents(this.world, eid, UNIT_TYPE) || hasComponents(this.world, eid, BUILDING))) actors.push(eid);
    }
    return actors;
  }

  private rejectionResult(
    sequence: number,
    tick: number,
    reason: CommandRejectionReason,
    sessionId = this.sessionId,
  ): CommandExecutionResult {
    return { sessionId, sequence, token: `${sessionId}:${sequence}`, executeTick: tick, status: 'rejected', reason, actors: [] };
  }
}

function findEnemyAirAt(world: World, wx: number, wy: number, playerFaction: Faction): number {
  const required = POSITION | SELECTABLE | RENDERABLE | HEALTH;
  let closest = 0;
  let closestDistance = Infinity;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, required) || isAir[eid] !== 1 || faction[eid] === playerFaction || faction[eid] === 0 || hpCurrent[eid] <= 0) continue;
    if (!canAimAt(world, playerFaction, eid)) continue;
    const dx = posX[eid] - wx;
    const dy = posY[eid] - wy;
    if (Math.abs(dx) > renderWidth[eid] / 2 + 4 || Math.abs(dy) > renderHeight[eid] / 2 + 4) continue;
    const distance = dx * dx + dy * dy;
    if (distance < closestDistance && canAimAt(world, playerFaction, eid)) {
      closestDistance = distance;
      closest = eid;
    }
  }
  return closest;
}
