/** Small motion helpers shared by the animators. */

export const TAU = Math.PI * 2;

export function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
export function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
export function smooth(t: number): number { const x = clamp01(t); return x * x * (3 - 2 * x); }

/** 1 at the moment of an attack, easing back to 0 after `duration` seconds. Recoil, muzzle climb. */
export function kick(sinceAttack: number, duration: number): number {
  return sinceAttack < duration ? (1 - sinceAttack / duration) ** 2 : 0;
}

/** 0 -> 1 -> 0 swing that peaks at the strike; `windup` before and `recover` after, for melee. */
export function strike(sinceAttack: number, period: number, windup: number, recover: number): number {
  if (sinceAttack < recover) return 1 - smooth(sinceAttack / recover);
  const until = period - sinceAttack;
  if (until > 0 && until < windup) return smooth(1 - until / windup) * 0.6;
  return 0;
}

/** Two-segment leg solver: hip and knee pitch that put the foot `reach` ahead and `lift` up. */
export function stepCycle(phase: number, stance = 0.6): { swing: number; lift: number } {
  const t = phase - Math.floor(phase);
  if (t < stance) return { swing: 1 - (t / stance) * 2, lift: 0 };
  const u = (t - stance) / (1 - stance);
  return { swing: -1 + smooth(u) * 2, lift: Math.sin(u * Math.PI) };
}
