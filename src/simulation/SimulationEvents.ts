export type SoundCue =
  | 'stim-activation' | 'siege-mode' | 'cloak-toggle' | 'yamato' | 'snipe' | 'transfuse'
  | 'gather' | 'production-complete' | 'death'
  | 'bile-impact' | 'fungal-growth' | 'attack-at' | 'hit-at' | 'select-unit' | 'select'
  | 'scan' | 'emp' | 'cloud' | 'abduct' | 'consume' | 'gadget' | 'hit-small';

export interface DamageIndicatorEvent {
  readonly x: number;
  readonly y: number;
  readonly amount: number;
  readonly time: number;
  readonly color: number;
  readonly isMiss?: boolean;
}

export interface SoundEvent {
  readonly type: 'sound';
  readonly cue: SoundCue;
  readonly x?: number;
  readonly y?: number;
  readonly faction?: number;
  readonly unitType?: number;
  readonly structureType?: number;
  /** An attack made in the attacker's second shape, or against something in the air, and where it lands; without that the impact is heard as 'hit-at' when it comes. */
  readonly form?: boolean;
  readonly versusAir?: boolean;
  readonly toX?: number;
  readonly toY?: number;
  /** Selected with a control group key instead of a click. */
  readonly recalled?: boolean;
}

/** Data-only effects emitted by simulation/input systems and consumed by presentation adapters. */
export type SimulationEvent =
  | SoundEvent
  | { readonly type: 'projectile'; readonly fromX: number; readonly fromY: number; readonly toX: number; readonly toY: number; readonly unitType: number; readonly speed: number; readonly time: number; /** Set for weapon attacks, whose visuals come from the attacker itself. */ readonly attacker?: number }
  | { readonly type: 'build-failed'; readonly faction: number; readonly reason: string }
  | { readonly type: 'drop-pod'; readonly x: number; readonly y: number; readonly time: number; readonly delay: number }
  /** A ship goes off on its tactical jump, or arrives. */
  | { readonly type: 'warp'; readonly x: number; readonly y: number; readonly leaves: boolean }
  /** A unit went over to this side: taken by a caster, or 0 when it is back with its own. */
  | { readonly type: 'new-owner'; readonly eid: number; readonly faction: number; readonly caster: number }
  /** A side is told of a danger it can see before anyone is hurt. */
  | { readonly type: 'warning'; readonly x: number; readonly y: number; readonly faction: number }
  | { readonly type: 'camera-shake'; readonly amount: number }
  | { readonly type: 'command-ping'; readonly x: number; readonly y: number; readonly color: number; readonly time: number }
  | { readonly type: 'damage-indicator'; readonly damage: DamageIndicatorEvent }
  | { readonly type: 'death'; readonly x: number; readonly y: number; readonly faction: number; readonly time: number; readonly size: number; readonly unitType: number; /** Not a loss: called off by its owner, or one of those that only live for a while. */ readonly noLoss?: true };

export interface SimulationEventSink {
  emit(event: SimulationEvent): void;
}

/** Bounded event buffer keeps presentation work outside the authoritative tick. */
export class SimulationEventQueue implements SimulationEventSink {
  private readonly pending: SimulationEvent[] = [];
  droppedCount = 0;

  constructor(private readonly capacity = 512) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Simulation event capacity must be a positive integer');
  }

  emit(event: SimulationEvent): void {
    if (this.pending.length >= this.capacity) {
      this.pending.shift();
      this.droppedCount++;
    }
    this.pending.push(event);
  }

  drain(): SimulationEvent[] {
    return this.pending.splice(0, this.pending.length);
  }

  snapshot(): readonly SimulationEvent[] {
    return this.pending.slice();
  }

  get length(): number {
    return this.pending.length;
  }
}
