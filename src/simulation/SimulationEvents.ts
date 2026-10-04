export type SimulationEventValue = string | number | boolean | null;

/** Data-only effects emitted by the simulation and consumed by presentation adapters. */
export interface SimulationEvent {
  readonly type: string;
  readonly data?: Readonly<Record<string, SimulationEventValue>>;
}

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
