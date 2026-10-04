export type SoundCue =
  | 'stim-activation' | 'siege-mode' | 'cloak-toggle' | 'yamato' | 'snipe' | 'transfuse'
  | 'attack-at' | 'voice-line' | 'select-unit' | 'select';

/** Data-only effects emitted by simulation/input systems and consumed by presentation adapters. */
export type SimulationEvent =
  | { readonly type: 'sound'; readonly cue: SoundCue; readonly unitType?: number; readonly action?: 'select' | 'command'; readonly x?: number; readonly y?: number }
  | { readonly type: 'projectile' | 'camera-shake' | 'damage-indicator' | 'command-ping' | 'death' | 'gather'; readonly data?: Readonly<Record<string, string | number | boolean | null>> };

export interface SimulationEventSink {
  emit(event: SimulationEvent): void;
}

/** Bounded event buffer keeps presentation work outside the authoritative tick. */
export class SimulationEventQueue implements SimulationEventSink {
  private readonly pending: SimulationEvent[] = [];

  constructor(private readonly capacity = 512) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Simulation event capacity must be a positive integer');
  }

  emit(event: SimulationEvent): void {
    if (this.pending.length >= this.capacity) throw new Error(`Simulation event queue capacity reached (${this.capacity})`);
    this.pending.push(event);
  }

  drain(): SimulationEvent[] {
    return this.pending.splice(0, this.pending.length);
  }

  get length(): number {
    return this.pending.length;
  }
}
