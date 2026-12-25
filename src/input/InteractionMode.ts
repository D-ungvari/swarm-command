import { CommandType } from './CommandQueue';

export type CommandTarget =
  | 'attackMove' | 'patrol' | 'corrosiveBile' | 'fungal' | 'snipe' | 'yamato'
  | 'abduct' | 'transfuse' | 'lockOn' | 'causticSpray' | 'blindingCloud'
  | 'parasiticBomb' | 'emp' | 'kd8Charge' | 'neuralParasite' | 'tacticalJump'
  | 'move' | 'gather' | 'rally' | 'rallyWorkers' | 'consume' | 'load' | 'unload' | 'repair' | 'inject' | 'tumor' | 'locusts' | 'zone' | 'autoTurret' | 'matrix' | 'antiArmor' | 'mule' | 'scan' | 'extraSupplies' | 'heal' | 'mineAttack';

/** The command that each armed order gives in the end. */
export const TARGET_COMMANDS: Record<CommandTarget, CommandType> = {
  attackMove: CommandType.AttackMove,
  patrol: CommandType.Patrol,
  corrosiveBile: CommandType.CorrosiveBile,
  fungal: CommandType.FungalGrowth,
  snipe: CommandType.Snipe,
  yamato: CommandType.Yamato,
  abduct: CommandType.Abduct,
  transfuse: CommandType.Transfuse,
  lockOn: CommandType.LockOn,
  causticSpray: CommandType.CausticSpray,
  blindingCloud: CommandType.BlindingCloud,
  parasiticBomb: CommandType.ParasiticBomb,
  emp: CommandType.EMP,
  kd8Charge: CommandType.KD8Charge,
  neuralParasite: CommandType.NeuralParasite,
  tacticalJump: CommandType.TacticalJump,
  mule: CommandType.CalldownMule,
  scan: CommandType.ScannerSweep,
  extraSupplies: CommandType.ExtraSupplies,
  move: CommandType.Move,
  gather: CommandType.Move,
  rally: CommandType.Move,
  rallyWorkers: CommandType.Move,
  consume: CommandType.ViperConsume,
  load: CommandType.LoadTransport,
  unload: CommandType.UnloadTransport,
  repair: CommandType.Repair,
  inject: CommandType.InjectLarva,
  tumor: CommandType.PlantTumor,
  locusts: CommandType.SpawnLocusts,
  zone: CommandType.DefenderZone,
  autoTurret: CommandType.AutoTurret,
  matrix: CommandType.InterferenceMatrix,
  antiArmor: CommandType.AntiArmorMissile,
  heal: CommandType.Heal,
  mineAttack: CommandType.MineAttack,
};

export type InteractionMode =
  | { kind: 'normal' }
  | { kind: 'command-targeting'; command: CommandTarget }
  | { kind: 'build-menu'; page: 'build' | 'advanced' }
  | { kind: 'larva' }
  /** `settle`: one of the selected structures goes down there, instead of a new one going up. */
  | { kind: 'build-placement'; buildingType: number; settle?: boolean }
  | { kind: 'modal'; modal: string };

/** One session's mutually exclusive pointer/keyboard interaction state. */
export class InteractionModeController {
  private mode: InteractionMode = { kind: 'normal' };

  get current(): InteractionMode {
    return this.mode;
  }

  isTargeting(command: CommandTarget): boolean {
    return this.mode.kind === 'command-targeting' && this.mode.command === command;
  }

  setTargeting(command: CommandTarget, enabled: boolean): void {
    if (enabled) {
      this.mode = { kind: 'command-targeting', command };
    } else if (this.isTargeting(command)) {
      this.mode = { kind: 'normal' };
    }
  }

  cancelTargeting(): void {
    if (this.mode.kind === 'command-targeting') this.mode = { kind: 'normal' };
  }

  enterBuildMenu(page: 'build' | 'advanced' = 'build'): void {
    this.mode = { kind: 'build-menu', page };
  }

  /** The hatchery's larva card: unit keys now hatch eggs. */
  enterLarva(): void {
    this.mode = { kind: 'larva' };
  }

  /** Drop any armed order, build page or larva card. Dialogs stay. */
  reset(): void {
    // The same mode stays the same object: a press that began in it is still good
    if (this.mode.kind !== 'modal' && this.mode.kind !== 'normal') this.mode = { kind: 'normal' };
  }

  enterBuildPlacement(buildingType: number, settle = false): void {
    this.mode = { kind: 'build-placement', buildingType, ...(settle ? { settle } : {}) };
  }

  returnToBuildMenu(): void {
    if (this.mode.kind === 'build-placement') this.mode = { kind: 'build-menu', page: 'build' };
  }

  exitBuildMode(): void {
    if (this.mode.kind === 'build-menu' || this.mode.kind === 'build-placement') {
      this.mode = { kind: 'normal' };
    }
  }

  enterModal(modal: string): void {
    this.mode = { kind: 'modal', modal };
  }

  closeModal(): void {
    if (this.mode.kind === 'modal') this.mode = { kind: 'normal' };
  }
}

export const DOUBLE_CLICK_MS = 300;
export const DOUBLE_CLICK_DISTANCE_CSS_PX = 6;

export interface ClickSample {
  readonly x: number;
  readonly y: number;
  readonly time: number;
  readonly source: 'mouse' | 'touch';
}

/** True only when two presses are close in both time and CSS-pixel position. */
export function isDoubleClick(previous: ClickSample | null, next: ClickSample): boolean {
  if (!previous || previous.source !== next.source) return false;
  const elapsed = next.time - previous.time;
  if (elapsed < 0 || elapsed >= DOUBLE_CLICK_MS) return false;
  const dx = next.x - previous.x;
  const dy = next.y - previous.y;
  return dx * dx + dy * dy <= DOUBLE_CLICK_DISTANCE_CSS_PX * DOUBLE_CLICK_DISTANCE_CSS_PX;
}
