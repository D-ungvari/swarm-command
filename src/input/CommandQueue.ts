import type { CommandGateway, CommandIssueContext } from '../simulation/CommandGateway';
import { commandFromEnvelope, isCommandEnvelope, type CommandAdmission, type CommandEnvelope } from '../simulation/Commands';

export const enum CommandType {
  Move = 0,
  AttackMove = 1,
  AttackTarget = 2,
  Stop = 3,
  HoldPosition = 4,
  Patrol = 5,
  Stim = 6,
  SiegeToggle = 7,
  Gather = 8,
  SetRally = 9,
  BuildPlace = 10,
  Produce = 11,
  Cancel = 12,
  Select = 13,
  BoxSelect = 14,
  AddSelect = 15,
  DoubleClickSelect = 16,
  ControlGroupAssign = 17,
  ControlGroupRecall = 18,
  ControlGroupAdd = 26,
  CycleSubgroup = 19,
  Cloak = 20,
  InjectLarva = 21,
  Yamato = 22,
  CorrosiveBile = 23,
  FungalGrowth = 24,
  Abduct = 25,
  Snipe = 27,
  Transfuse = 28,
  DepotLower = 29,
  ControlGroupRecallCenter = 30,
  ControlGroupSteal = 31,
  CausticSpray = 32,
  LockOn = 33,
  BlindingCloud = 34,
  ParasiticBomb = 35,
  ViperConsume = 36,
  BanelingBurrow = 37,
  RoachBurrow = 38,
  EMP = 39,
  KD8Charge = 40,
  NeuralParasite = 41,
  Morph = 42,
  LoadTransport = 43,
  UnloadTransport = 44,
  MedivacBoost = 45,
  TacticalJump = 46,
  Research = 47,
  Addon = 48,
  BuildingUpgrade = 49,
  CalldownMule = 50,
  ScannerSweep = 51,
  ExtraSupplies = 52,
  Salvage = 53,
  PlantTumor = 54,
  Burrow = 55,
  SpawnLocusts = 56,
  DefenderZone = 57,
  FighterMode = 58,
  AutoTurret = 59,
  InterferenceMatrix = 60,
  AntiArmorMissile = 61,
  ReturnCargo = 62,
  /** Lift off or uproot. */
  LeaveGround = 63,
  /** Land or take root at a point; `data` is the structure type meant. */
  Settle = 64,
  Repair = 65,
  Explode = 66,
  /** Whether Banelings pick structures by themselves: `data` 1 = yes, 2 = no. */
  StructureAttack = 67,
  /** Let units use an ability by themselves, or not; `data` as in `autocastData`. */
  ToggleAutocast = 68,
  Heal = 69,
  /** Sentinel Missiles: the Widow Mine takes this target. */
  MineAttack = 70,
  /** An Overlord starts (`data` 1) or stops (2) spreading creep. */
  GenerateCreep = 71,
}

export interface GameCommand {
  type: CommandType;
  wx?: number;
  wy?: number;
  sx?: number;
  sy?: number;
  sx2?: number;
  sy2?: number;
  targetEid?: number;
  /** Meant for the ground at that place, whatever stands there: an attack ordered on the minimap. */
  pointOnly?: boolean;
  /** An attack on exactly what was clicked, one's own side included. */
  forced?: boolean;
  units?: number[];
  data?: number;
  shiftHeld?: boolean;
  /** Given by a computer player: obeyed like any other, but without pings and voice lines. */
  computer?: boolean;
}

export class GameCommandQueue {
  private _commands: Array<GameCommand | CommandEnvelope> = [];

  constructor(private readonly gateway?: CommandGateway) {}

  push(cmd: GameCommand, context?: CommandIssueContext): CommandAdmission | undefined {
    if (this.gateway) {
      const admission = this.gateway.admit(cmd, context);
      if (admission.status === 'rejected') return admission;
      this._commands.push(admission.envelope);
      return admission;
    }
    this._commands.push({ ...cmd, units: cmd.units ? [...cmd.units] : undefined });
    return undefined;
  }

  /** Drain and return all queued commands. Queue is empty after this call. */
  flush(): GameCommand[] {
    const out = this._commands;
    this._commands = [];
    return out.map((command) => isCommandEnvelope(command) ? commandFromEnvelope(command) : command);
  }

  /**
   * Drain commands, recording each into a CommandRecorder before returning.
   * Pass null recorder to skip recording (no-op equivalent to flush()).
   */
  flushWithRecord(
    recorder: { record(tick: number, gameTime: number, command: GameCommand): void } | null,
    tick: number,
    gt: number,
  ): GameCommand[] {
    const out = this._commands;
    if (recorder) {
      for (const c of out) recorder.record(tick, gt, isCommandEnvelope(c) ? commandFromEnvelope(c) : c);
    }
    this._commands = [];
    return out.map((command) => isCommandEnvelope(command) ? commandFromEnvelope(command) : command);
  }

  /** Drain admitted envelopes for the authoritative simulation step. */
  flushForSimulationWithRecord(
    recorder: { record(tick: number, gameTime: number, command: GameCommand): void } | null,
    tick: number,
    gt: number,
  ): Array<GameCommand | CommandEnvelope> {
    const out = this._commands;
    if (recorder) {
      for (const command of out) recorder.record(tick, gt, isCommandEnvelope(command) ? commandFromEnvelope(command) : command);
    }
    this._commands = [];
    return out;
  }

  get length(): number {
    return this._commands.length;
  }
}
