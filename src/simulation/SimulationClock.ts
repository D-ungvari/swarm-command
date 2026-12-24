export const SIM_DT = 1 / 60;
export const MAX_CATCHUP_TICKS = 6;
const TICK_EPSILON = 1e-9;

export interface ClockAdvance {
  ticks: number;
  droppedTicks: number;
  droppedSeconds: number;
  interpolationAlpha: number;
}

/** Wall-time accumulator for fixed-step simulation; rendering cadence stays independent. */
export class SimulationClock {
  private accumulator = 0;

  constructor(private readonly maxTicks = MAX_CATCHUP_TICKS) {}

  droppedTicks = 0;
  droppedSeconds = 0;

  advance(wallDeltaSeconds: number, speed: number, paused = false): ClockAdvance {
    if (!Number.isFinite(wallDeltaSeconds) || wallDeltaSeconds < 0) throw new RangeError('Wall delta must be finite and non-negative.');
    if (!Number.isFinite(speed) || speed <= 0) throw new RangeError('Simulation speed must be finite and positive.');
    if (paused) {
      this.reset();
      return { ticks: 0, droppedTicks: 0, droppedSeconds: 0, interpolationAlpha: 0 };
    }

    this.accumulator += wallDeltaSeconds * speed;
    const dueTicks = Math.floor(this.accumulator / SIM_DT + TICK_EPSILON);
    const ticks = Math.min(dueTicks, this.maxTicks);
    this.accumulator -= ticks * SIM_DT;

    const droppedTicks = Math.floor(this.accumulator / SIM_DT + TICK_EPSILON);
    const droppedSeconds = droppedTicks * SIM_DT;
    this.accumulator -= droppedSeconds;
    if (this.accumulator < 0 && this.accumulator > -TICK_EPSILON) this.accumulator = 0;
    this.droppedTicks += droppedTicks;
    this.droppedSeconds += droppedSeconds;

    return {
      ticks,
      droppedTicks,
      droppedSeconds,
      interpolationAlpha: Math.min(1, this.accumulator / SIM_DT),
    };
  }

  recordDiscardedTicks(ticks: number): void {
    if (!Number.isSafeInteger(ticks) || ticks < 0) throw new RangeError('Discarded ticks must be a non-negative safe integer.');
    this.droppedTicks += ticks;
    this.droppedSeconds += ticks * SIM_DT;
  }

  reset(): void {
    this.accumulator = 0;
  }
}
