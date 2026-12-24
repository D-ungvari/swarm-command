import { MAX_ENTITIES } from '../../constants';

/** Colour of a hit flash. The numbers are read by the unit shader. */
export const enum Tint { Plain = 0, Hot = 1, Acid = 2, Cold = 3 }

/** Shortest time between two flashes on one body. */
const REST = 0.07;
/** Share of the tiredness that is left after a second under no fire. */
const RECOVERY = 0.12;
const DECAY = 11;
/** Focus fire settles near this much light. */
const TIRING = 1.5;

/** 0..1: how brightly one hit shows on a body with this much life. */
export function hitStrength(damage: number, life: number): number {
  return Math.min(1, 0.34 + Math.sqrt(Math.max(0, damage) / Math.max(1, life)) * 0.95);
}

/**
 * A short, local glow where a blow lands. A body under constant fire tires of flashing, so forty
 * Marines light up a corner of an Ultralisk and do not turn it white.
 */
export class HitFlash {
  readonly level = new Float32Array(MAX_ENTITIES);
  readonly tint = new Uint8Array(MAX_ENTITIES);
  /** Where it landed, relative to the entity, and how far the glow reaches. */
  readonly x = new Float32Array(MAX_ENTITIES);
  readonly y = new Float32Array(MAX_ENTITIES);
  readonly z = new Float32Array(MAX_ENTITIES);
  readonly reach = new Float32Array(MAX_ENTITIES);
  private readonly last = new Float64Array(MAX_ENTITIES).fill(-1);
  private readonly tired = new Float32Array(MAX_ENTITIES);

  reset(eid: number): void {
    this.level[eid] = this.tired[eid] = 0;
    this.last[eid] = -1;
  }

  /** Returns whether the hit is shown. */
  hit(eid: number, time: number, strength: number, tint: Tint, x: number, y: number, z: number, reach: number): boolean {
    const since = time - this.last[eid];
    if (this.last[eid] >= 0 && since >= 0) {
      if (since < REST && strength < this.level[eid] * 1.6) return false;
      this.tired[eid] *= RECOVERY ** since;
    }
    const shown = strength / (1 + this.tired[eid] * TIRING);
    this.tired[eid] = Math.min(3, this.tired[eid] + strength * 0.3);
    this.last[eid] = time;
    if (shown <= this.level[eid]) return false;
    this.level[eid] = shown;
    this.tint[eid] = tint;
    this.x[eid] = x; this.y[eid] = y; this.z[eid] = z;
    this.reach[eid] = reach;
    return true;
  }

  fade(eid: number, dt: number): void {
    if (this.level[eid] > 0) this.level[eid] = this.level[eid] < 0.01 ? 0 : this.level[eid] * Math.exp(-dt * DECAY);
  }
}
