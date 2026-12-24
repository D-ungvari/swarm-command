import type { AnimState } from '../../kit';

/** Units share a seed with every 97th entity; the ground they covered tells those apart. */
const SEEDS = 97;
const TWINS = 4;
const FIELDS = 9;
const enum F { Time, Stride, Move, Pitch, PitchRate, Roll, RollRate, Slip, SlipRate }

export interface Springs {
  /** Radians per second the nose rises when it gets going from rest, and dips when it stops. */
  squat: number;
  /** Radians the body leans out of the sharpest turn. */
  lean: number;
  /** Radians the tail steps out in the sharpest turn at full speed. */
  slip: number;
  /** Swings per second and share of critical damping. */
  frequency: number;
  damping: number;
}

/**
 * Body of a wheeled vehicle on its springs. An animator only sees the present moment; this remembers the last one, so a hull squats when
 * it sets off, dives and rocks when it stops, and rolls late into and out of a turn. Call `step`, then read the fields.
 */
export class Ride {
  /** Positive = nose down. */
  pitch = 0;
  /** Positive = leaning toward -X, out of a turn toward +X. */
  roll = 0;
  /** Yaw of the hull ahead of its course: the tail steps out. */
  slip = 0;
  private readonly memory = new Float64Array(SEEDS * TWINS * FIELDS).fill(-1);

  constructor(private readonly springs: Springs) {}

  step(s: AnimState): void {
    const m = this.memory;
    const first = (Math.round(s.seed * SEEDS) % SEEDS) * TWINS * FIELDS;
    let at = first;
    let oldest = Infinity;
    let known = false;
    for (let k = 0; k < TWINS; k++) {
      const o = first + k * FIELDS;
      const age = s.time - m[o + F.Time];
      const gone = s.stride - m[o + F.Stride];
      if (age >= 0 && age < 0.2 && gone >= 0 && gone < 1.6) { at = o; known = true; break; }
      if (m[o + F.Time] < oldest) { oldest = m[o + F.Time]; at = o; }
    }
    const turn = Math.max(-1, Math.min(1, s.turn / 4));
    const rollTo = turn * this.springs.lean * (0.35 + 0.65 * s.move);
    const slipTo = turn * this.springs.slip * s.move;
    if (known) {
      const dt = s.time - m[at + F.Time];
      m[at + F.PitchRate] -= (s.move - m[at + F.Move]) * this.springs.squat;
      const w = this.springs.frequency * Math.PI * 2;
      const steps = Math.ceil(dt / 0.012);
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        const drag = 2 * this.springs.damping * w;
        m[at + F.PitchRate] -= (m[at + F.Pitch] * w * w + m[at + F.PitchRate] * drag) * h;
        m[at + F.Pitch] += m[at + F.PitchRate] * h;
        m[at + F.RollRate] += ((rollTo - m[at + F.Roll]) * w * w - m[at + F.RollRate] * drag) * h;
        m[at + F.Roll] += m[at + F.RollRate] * h;
        m[at + F.SlipRate] += ((slipTo - m[at + F.Slip]) * w * w - m[at + F.SlipRate] * drag * 1.6) * h;
        m[at + F.Slip] += m[at + F.SlipRate] * h;
      }
    } else {
      m[at + F.Pitch] = m[at + F.PitchRate] = m[at + F.RollRate] = m[at + F.SlipRate] = 0;
      m[at + F.Roll] = rollTo;
      m[at + F.Slip] = slipTo;
    }
    m[at + F.Time] = s.time;
    m[at + F.Stride] = s.stride;
    m[at + F.Move] = s.move;
    this.pitch = m[at + F.Pitch];
    this.roll = m[at + F.Roll];
    this.slip = m[at + F.Slip];
  }
}

/** Height of the ground under a wheel after `d` tiles: long swells, now and then a stone. Rear wheels meet what the front ones met. */
export function bump(d: number): number {
  const stone = Math.sin(d * 2.9) * Math.sin(d * 1.13 + 0.7);
  return 0.0045 * (1 + Math.sin(d * 7.1)) + (stone > 0.62 ? (stone - 0.62) * 0.075 : 0);
}
