import { type Bursts, type Point3, spread } from './Bursts';
import { type Particles, Sprite } from './Particles';

const random = Math.random;
const LUMPS = 3;
/** Seconds after the start of the cast at which the first lump leaves the mouth, from one to the next, and in the air. */
const FIRST = 0.35;
const APART = 0.36;
const FLIGHT = 0.42;
const HUMOUR = 0xffc24a;
const DEEP = 0xe8641e;

/** Seconds after the start of an injection at which lump `i` reaches the hatchery: from then on its egg grows there. */
export const lumpLands = (i: number): number => FIRST + i * APART + FLIGHT;
/** Eggs that one injection leaves on a hatchery. */
export const EGGS = LUMPS;

/** Inject Larva as it is seen: glowing lumps from the jaws of the Queen into the hatchery, eggs that ripen on it, larvae that burst out. */
export class Injection {
  constructor(private readonly particles: Particles, private readonly bursts: Bursts) {}

  /** `since` counts from the start of the cast; call once a frame. */
  feed(from: Point3, x: number, y: number, z: number, since: number, dt: number): void {
    const p = this.particles;
    for (let i = 0; i < LUMPS; i++) {
      const u = (since - FIRST - i * APART) / FLIGHT;
      if (u < 0) continue;
      if (u >= 1) {
        if ((since - dt - FIRST - i * APART) / FLIGHT < 1) this.splash(x, y, z);
        continue;
      }
      // A chain of drops that thins out behind the lump
      for (let k = 0; k < 5; k++) {
        const v = u - k * 0.07;
        if (v < 0) break;
        const px = from.x + (x - from.x) * v;
        const py = from.y + (y - from.y) * v + Math.sin(v * Math.PI) * 0.75;
        const pz = from.z + (z - from.z) * v;
        const size = k === 0 ? 0.46 : 0.26 - k * 0.04;
        p.still(Sprite.Drop, px, py, pz, size, k === 0 ? HUMOUR : DEEP, 1.15, 1, 0.15);
        if (k === 0) p.still(Sprite.Glow, px, py, pz, 1.1, DEEP, 0.9);
      }
    }
  }

  /** A lump sinks in: light runs over the hide and humours run down. */
  private splash(x: number, y: number, z: number): void {
    const p = this.particles;
    p.spawn(Sprite.Glow, { x, y: y + 0.1, z, life: 0.45, size: 1.5, endSize: 3, color: DEEP, gain: 0.9 });
    p.spawn(Sprite.Ring, { x, y: y + 0.05, z, life: 0.42, size: 0.8, endSize: 2.7, color: HUMOUR, gain: 0.42 });
    this.drops(x, y, z, 8, 2.4);
  }

  /** The eggs give light while they ripen, in slow beats that come faster towards the end. */
  ripen(x: number, y: number, z: number, ripe: number, time: number, seed: number): void {
    const beat = 0.5 + 0.5 * Math.sin(time * (2.2 + (ripe > 0.85 ? 7 : 0)) + seed * 2.1);
    this.particles.still(Sprite.Glow, x, y + 0.22, z, 0.75 + ripe * 0.35, DEEP, 0.28 + ripe * 0.3 + beat * 0.22);
  }

  /** One egg bursts: skin and humours fly, and a larva is out. */
  hatch(x: number, y: number, z: number): void {
    const p = this.particles;
    p.spawn(Sprite.Glow, { x, y: y + 0.2, z, life: 0.22, size: 1.1, endSize: 1.7, color: HUMOUR, gain: 0.85 });
    p.spawn(Sprite.Ring, { x, y: y + 0.1, z, life: 0.36, size: 0.4, endSize: 1.8, color: HUMOUR, gain: 0.45 });
    this.drops(x, y + 0.2, z, 12, 3.2);
    this.bursts.chips(0x7a4a3a, x, y + 0.25, z, 0, 0, 6, 0.09, this.bursts.groundAt(x, z));
  }

  /** The pod of a Locust bursts: smaller than an egg of a hatchery, and there are always several at once. */
  crack(x: number, y: number, z: number): void {
    this.particles.spawn(Sprite.Glow, { x, y, z, life: 0.16, size: 0.7, endSize: 0.4, color: HUMOUR, gain: 0.6 });
    this.drops(x, y, z, 9, 2.4);
    this.bursts.chips(0x7a4a3a, x, y, z, 0, 0, 4, 0.06, this.bursts.groundAt(x, z));
  }

  /** A larva in the air, wet and glowing. */
  leap(x: number, y: number, z: number, u: number): void { this.particles.still(Sprite.Glow, x, y, z, 0.95, HUMOUR, 0.6 * (1 - u * 0.6)); }

  /** A larva comes down on the ground. */
  land(x: number, z: number): void {
    const y = this.bursts.groundAt(x, z);
    this.bursts.dust(x, y, z, 2, 0.35);
    this.drops(x, y + 0.08, z, 3, 1.2);
  }

  private drops(x: number, y: number, z: number, count: number, speed: number): void {
    for (let i = this.bursts.some(count); i > 0; i--) {
      this.particles.spawn(Sprite.Drop, {
        x: x + spread(0.2), y, z: z + spread(0.2), vx: spread(speed), vy: speed * (0.5 + random() * 0.7), vz: spread(speed), life: 0.4 + random() * 0.3,
        size: 0.09 + random() * 0.07, endSize: 0.04, color: HUMOUR, gain: 0.9, additive: 0.1, gravity: 9, floor: this.bursts.groundAt(x, z),
      });
    }
  }
}
