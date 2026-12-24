import { Sprite, type Particles } from '../fx/Particles';
import type { ThemeLook } from './themes';

interface Drift { sprite: Sprite; rate: number; color: number; size: number; life: number; speed: readonly [number, number, number]; jitter: number; gain: number; alpha: number; additive: number; height: number }

const DRIFTS: Record<Exclude<ThemeLook['weather'], 'none'>, Drift> = {
  dust: { sprite: Sprite.Smoke, rate: 1.6, color: 0xc89868, size: 5, life: 7, speed: [1.6, 0.05, 0.4], jitter: 0.4, gain: 0.7, alpha: 0.055, additive: 0.2, height: 1.4 },
  embers: { sprite: Sprite.Glow, rate: 10, color: 0xff7a28, size: 0.09, life: 5, speed: [0.5, 0.9, -0.2], jitter: 0.6, gain: 3, alpha: 1, additive: 1, height: 1 },
  snow: { sprite: Sprite.Glow, rate: 42, color: 0xeaf4ff, size: 0.1, life: 6, speed: [0.7, -1.2, 0.3], jitter: 0.4, gain: 0.8, alpha: 0.8, additive: 0.4, height: 7 },
  pollen: { sprite: Sprite.Glow, rate: 4, color: 0xffe8a8, size: 0.07, life: 7, speed: [0.35, 0.06, 0.1], jitter: 0.3, gain: 1.2, alpha: 0.7, additive: 0.9, height: 2 },
};

/** Sparse drifting particles around the visible ground. */
export class Weather {
  private owed = 0;
  private readonly drift: Drift | null;

  constructor(theme: ThemeLook) { this.drift = theme.weather === 'none' ? null : DRIFTS[theme.weather]; }

  update(particles: Particles, dt: number, seen: { left: number; right: number; top: number; bottom: number }): void {
    const d = this.drift;
    if (!d) return;
    this.owed = Math.min(6, this.owed + d.rate * dt);
    while (this.owed >= 1) {
      this.owed--;
      const r = (): number => (Math.random() - 0.5) * 2 * d.jitter;
      particles.spawn(d.sprite, {
        x: seen.left + Math.random() * (seen.right - seen.left), z: seen.top + Math.random() * (seen.bottom - seen.top), y: d.height * (0.4 + Math.random() * 0.8),
        vx: d.speed[0] + r(), vy: d.speed[1] + r() * 0.3, vz: d.speed[2] + r(), life: d.life * (0.7 + Math.random() * 0.6),
        size: d.size * (0.6 + Math.random() * 0.8), color: d.color, gain: d.gain, alpha: d.alpha, additive: d.additive, spin: 0.1,
      });
    }
  }
}
