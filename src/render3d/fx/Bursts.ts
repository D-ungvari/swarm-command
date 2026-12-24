import type { TerrainField } from '../world/TerrainField';
import { Decal, type GroundDecals } from './GroundDecals';
import { Tint } from './HitFlash';
import { Matter, type Substance } from './matter';
import { Sprite, type Particles } from './Particles';
import type { WeaponLook } from './weapons';

export interface Point3 { x: number; y: number; z: number }

interface Mark { kind: Decal; x: number; z: number; radius: number; color: number; start: number; life: number; seed: number; wet: boolean }

const random = Math.random;
export const spread = (amount: number): number => (random() - 0.5) * 2 * amount;

/** Small splashes under a fight; bigger marks have a limit of their own. */
const MAX_DROPS = 72;
const MAX_MARKS = 160;
/** Patches around the middle one, and how far in tiles the ground may stray from a flat mark. */
const PATCHES = 6;
const UNEVEN = 0.12;
/** A splash this close to an older one feeds it instead. */
const DROP_MERGE = 0.2;

/** From one colour towards another. */
function blend(a: number, b: number, k: number): number {
  const mix = (shift: number): number => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return mix(16) | mix(8) | mix(0);
}

/** A bright liquid turns dark as it soaks into the soil. */
export function soaked(color: number): number {
  const r = color >> 16;
  const g = (color >> 8) & 255;
  const b = color & 255;
  const k = Math.min(1, 116 / Math.max(r, g, b, 1)) * 0.78;
  return (Math.round(r * k + 9) << 16) | (Math.round(g * k + 6) << 8) | Math.round(b * k + 4);
}

/** The vocabulary of effects: sparks, chips, spray, dust, fire, marks on the ground. */
export class Bursts {
  private marks: Mark[] = [];
  private drops = 0;
  /** 0..1: how lavish effects may be; falls with the quality tier and in big fights. */
  density = 1;

  constructor(readonly particles: Particles, private readonly decals: GroundDecals, readonly field: TerrainField) {}

  get now(): number { return this.particles.now; }

  /** `count` thinned by the density; the remainder is left to chance, so small numbers still show up now and then. */
  some(count: number): number { return Math.floor(count * this.density + random()); }

  groundAt(x: number, z: number): number { return this.field.heightAt(x, z) + 0.03; }

  sparks(at: Point3, count: number, color: number, speed: number, delay = 0): void {
    for (let i = this.some(count); i > 0; i--) {
      const a = random() * Math.PI * 2;
      const s = speed * (0.4 + random() * 0.8);
      this.particles.spawn(Sprite.Spark, { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * s, vy: s * (0.3 + random() * 0.9), vz: Math.sin(a) * s, life: 0.25 + random() * 0.35, delay, size: 0.09, color, gain: 2.6, gravity: 11, drag: 0.6 });
    }
  }

  dust(x: number, y: number, z: number, count: number, size: number, delay = 0, color = 0x8a7d6a, alpha = 0.22): void {
    for (let i = this.some(count); i > 0; i--) {
      this.particles.spawn(Sprite.Smoke, { x: x + spread(size * 0.5), y: y + 0.08, z: z + spread(size * 0.5), vx: spread(0.5), vy: 0.25 + random() * 0.5, vz: spread(0.5), life: 0.7 + random() * 0.6, delay, size: size * 0.6, endSize: size * 2, color, alpha, additive: 0, drag: 1.5, spin: spread(1) });
    }
  }

  /** Earth thrown up from the ground. */
  dirt(x: number, z: number, count: number, force: number, delay = 0): void {
    const y = this.groundAt(x, z);
    for (let i = this.some(count); i > 0; i--) {
      const a = random() * Math.PI * 2;
      const s = force * (0.15 + random() * 0.35);
      this.particles.spawn(Sprite.Chunk, { x, y: y + 0.03, z, vx: Math.cos(a) * s, vy: force * (0.6 + random() * 0.7), vz: Math.sin(a) * s, life: 0.35 + force * 0.1 + random() * 0.2, delay, size: 0.035 + random() * 0.045, color: 0x4a3f30, additive: 0, gravity: 14, spin: spread(9), floor: y });
    }
  }

  debris(at: Point3, count: number, scale: number, color: number, wet: boolean): void {
    const floor = this.groundAt(at.x, at.z);
    for (let i = this.some(count); i > 0; i--) {
      const a = random() * Math.PI * 2;
      const s = (1 + random() * 2.6) * (0.7 + scale * 0.5);
      this.particles.spawn(wet ? Sprite.Drop : Sprite.Chunk, { x: at.x + spread(scale * 0.3), y: at.y, z: at.z + spread(scale * 0.3), vx: Math.cos(a) * s, vy: 2 + random() * 3.4, vz: Math.sin(a) * s, life: 0.7 + random() * 0.5, size: (0.07 + random() * 0.12) * (0.6 + scale * 0.6), color, additive: 0, gravity: 13, drag: 0.4, spin: spread(9), floor });
    }
  }

  /**
   * The white is over after two or three frames and no wider than the target; from then on fire, ring and debris run outwards and leave the
   * middle open, so that one sees what was hit. (dx, dz) is the direction of the shot, if it is known: most of the fire goes on that way.
   * `wet`: a blister bursts and splashes in shades of its own colour, instead of burning.
   */
  explosion(at: Point3, scale: number, wet = false, color = wet ? 0x9dff3a : 0xffa040, dx = 0, dz = 0): void {
    const p = this.particles;
    const { x, y, z } = at;
    const floor = this.groundAt(x, z);
    const low = y - floor < 1.9;
    // Towards the camera, so that the ground does not cut the flash in half
    const lift = low ? scale * 0.5 : 0;
    const core = Math.min(0.95, 0.34 + scale * 0.6);
    p.spawn(Sprite.Glow, { x, y: y + lift, z: z + lift * 0.6, life: 0.05, size: core, endSize: core * 0.7, color: wet ? blend(color, 0xffffff, 0.35) : 0xffe0a8, gain: wet ? 1 : 1.15 });
    p.spawn(Sprite.Star, { x, y: y + lift, z: z + lift * 0.6, life: 0.065, size: core * 1.1, endSize: core * 1.5, color: wet ? color : 0xffa850, gain: wet ? 0.9 : 0.8 });
    if (scale > 0.3) p.spawn(Sprite.Ring, { x, y: low ? Math.max(floor + 0.05, y - 0.1) : y, z, life: 0.28, size: scale * 0.7, endSize: 0.6 + scale * 2.4, color, gain: 0.8, alpha: 0.34 });
    if (low) {
      p.spawn(Sprite.Pool, { x, y: floor + 0.06, z, life: 0.2, size: Math.min(3.8, 1 + scale * 2), color, gain: 0.2 });
      if (!wet && scale > 0.5) this.dirt(x, z, 6 + scale * 8, 2.5 + scale * 2.2);
    }
    const heading = Math.atan2(dx, dz);
    const directed = dx !== 0 || dz !== 0;
    const away = (): number => (directed && random() < 0.65 ? heading + spread(0.8) : random() * Math.PI * 2);
    const rim = scale * 0.32;
    if (!wet && scale > 0.3) {
      for (let i = Math.max(2, this.some(2 + scale * 3)); i > 0; i--) {
        const a = away();
        const reach = rim * 1.4 + scale * (0.25 + random() * 0.6);
        const up = random() * 0.45 * scale;
        p.spawn(Sprite.Tongue, {
          x: x + Math.sin(a) * rim * 1.4, y: y + up * 0.3, z: z + Math.cos(a) * rim * 1.4, toX: x + Math.sin(a) * reach, toY: y + up, toZ: z + Math.cos(a) * reach,
          life: 0.07 + random() * 0.09, size: scale * 0.2, endSize: scale * 0.3, color: 0xff7422, gain: 0.62, alpha: 0.8,
        });
      }
    }
    const dark = blend(color, 0, 0.66);
    const puffs = this.some(4 + scale * 6);
    for (let i = 0; i < puffs; i++) {
      const a = away();
      const s = scale * (1.4 + random() * 2);
      p.spawn(wet ? Sprite.Smoke : Sprite.Flame, {
        x: x + Math.sin(a) * rim, y, z: z + Math.cos(a) * rim, vx: Math.sin(a) * s, vy: (0.3 + random() * 1.6) * scale, vz: Math.cos(a) * s, life: 0.22 + random() * 0.28, size: scale * 0.26, endSize: scale * (0.45 + random() * 0.35),
        color: wet ? color : 0xff9438, endColor: wet ? dark : 0x7a1804, gain: wet ? 0.85 : 0.95, additive: wet ? 0.3 : 0.4, alpha: 0.66, drag: 3, spin: spread(2),
      });
    }
    if (!wet) {
      // Thin, and thrown outwards: whoever stands in it stays visible
      for (let i = this.some(puffs * 0.6); i > 0; i--) {
        const a = random() * Math.PI * 2;
        const s = scale * (1.4 + random());
        p.spawn(Sprite.Smoke, { x: x + Math.sin(a) * rim, y, z: z + Math.cos(a) * rim, vx: Math.sin(a) * s, vy: 0.4 + random() * scale * 0.7, vz: Math.cos(a) * s, life: 0.45 + random() * 0.3 + scale * 0.15, delay: 0.1, size: scale * 0.4, endSize: scale * 1.1, color: 0x6a645c, gain: 0.6, alpha: 0.18, additive: 0, drag: 1.6, spin: spread(0.8) });
      }
      if (scale > 0.6) this.debris(at, 2 + scale * 4, 0.5, 0x3a3836, false);
    }
    this.sparks(at, 3 + scale * 8, color, 2.5 + scale * 3);
  }

  /**
   * What a hit knocks out of a body. (dx, dy, dz) is the direction of the blow; matter flies back out of the wound, some of it on
   * through. `power` 0..1 is the weight of the hit, `size` the radius of the body.
   */
  wound(of: Substance, x: number, y: number, z: number, dx: number, dy: number, dz: number, power: number, size: number): void {
    const floor = this.groundAt(x, z);
    switch (of.matter) {
      case Matter.Infantry:
        this.ricochet(x, y, z, dx, dy, dz, 1.5 + power * 3, power);
        this.spray(of.wet, x, y, z, dx, dy, dz, 1.5 + power * 11, 0.05 + power * 0.06, floor, 0.35);
        if (power > 0.3) this.puff(of.mist, x, y, z, 0.1 + power * 0.25, 0.4);
        this.chips(of.chips, x, y, z, dx, dz, power * 1.6, 0.05, floor);
        break;
      case Matter.Steel:
        this.ricochet(x, y, z, dx, dy, dz, 2.5 + power * 6, power);
        this.chips(of.chips, x, y, z, dx, dz, 0.4 + power * 3, 0.05 + power * 0.03, floor);
        if (power > 0.3) this.puff(0x3a3632, x, y, z, 0.16 + power * 0.25, 0.3);
        break;
      case Matter.Masonry:
      case Matter.Rock:
        if (of.matter === Matter.Masonry) this.ricochet(x, y, z, dx, dy, dz, 1 + power * 3, power);
        this.chips(of.chips, x, y, z, dx, dz, 1 + power * 5, 0.05 + power * 0.05, floor);
        this.puff(0x9a9080, x, y, z, 0.22 + power * 0.4, 0.34);
        break;
      default: {
        const heavy = of.matter === Matter.Growth ? 1.25 : 1;
        this.spray(of.wet, x, y, z, dx, dy, dz, (2.2 + power * 9) * heavy, (0.055 + power * 0.06) * heavy, floor, 0.25);
        this.chips(of.chips, x, y, z, dx, dz, 0.35 + power * 3.5, 0.05 + power * 0.05, floor);
        this.puff(of.mist, x, y, z, 0.12 + power * 0.3, 0.42);
      }
    }
    if (of.matter !== Matter.Steel && of.matter !== Matter.Masonry && of.matter !== Matter.Rock && y - floor < 2.2 && random() < (0.12 + power * 0.7) * (0.4 + this.density * 0.6)) {
      const reach = size * (0.5 + random() * 0.7);
      this.drop(x + dx * reach + spread(size * 0.6), z + dz * reach + spread(size * 0.6), (0.1 + power * 0.16 + size * 0.06) * (0.6 + random() * 0.8), of.wet);
    }
  }

  /** Sparks that glance off along the blow and back from it. */
  private ricochet(x: number, y: number, z: number, dx: number, dy: number, dz: number, count: number, power: number): void {
    for (let i = this.some(count); i > 0; i--) {
      const back = random() < 0.6 ? -(0.5 + random()) : 0.4 + random() * 0.5;
      const s = 2.4 + power * 3;
      this.particles.spawn(Sprite.Spark, {
        x, y, z, vx: dx * back * s + spread(s * 0.7), vy: 0.8 + random() * s * 0.9 - dy * s * 0.4, vz: dz * back * s + spread(s * 0.7),
        life: 0.13 + random() * 0.2, size: 0.06 + power * 0.03, color: 0xffc878, gain: 2.6, gravity: 13,
      });
    }
  }

  /** A fan of drops back towards the attacker, and a few out of the far side. */
  spray(color: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, count: number, size: number, floor: number, through: number): void {
    for (let i = this.some(count); i > 0; i--) {
      const out = random() < through ? 1.2 + random() * 1.4 : -(0.7 + random() * 1.7);
      this.particles.spawn(Sprite.Drop, {
        x, y, z, vx: dx * out + spread(1.3), vy: 1 + random() * 2.1 - dy, vz: dz * out + spread(1.3),
        life: 0.3 + random() * 0.28, size: size * (0.6 + random() * 0.9), endSize: size * 0.5, color, additive: 0, gravity: 11, floor,
      });
    }
  }

  chips(color: number, x: number, y: number, z: number, dx: number, dz: number, count: number, size: number, floor: number): void {
    for (let i = this.some(count); i > 0; i--) {
      this.particles.spawn(Sprite.Chunk, {
        x, y, z, vx: -dx * (0.6 + random() * 1.6) + spread(1.6), vy: 1.6 + random() * 2, vz: -dz * (0.6 + random() * 1.6) + spread(1.6),
        life: 0.45 + random() * 0.3, size: size * (0.7 + random() * 0.8), color, additive: 0, gravity: 13, spin: spread(14), floor,
      });
    }
  }

  puff(color: number, x: number, y: number, z: number, size: number, alpha: number): void {
    if (random() > 0.35 + this.density) return;
    this.particles.spawn(Sprite.Smoke, { x, y, z, vx: spread(0.3), vy: 0.35 + random() * 0.3, vz: spread(0.3), life: 0.24 + size * 0.5, size: size * 0.8, endSize: size * 2.1, color, alpha, additive: 0, drag: 2, spin: spread(1.5) });
  }

  /** What the weapon itself leaves at the point it hits, whatever it hits. */
  strikeMark(look: WeaponLook, x: number, y: number, z: number, dx: number, dz: number, power: number): void {
    const p = this.particles;
    const floor = this.groundAt(x, z);
    const low = y - floor < 1.9;
    switch (look.mark) {
      case 'ring':
        if (low) {
          // A slow, not an explosion: a small cold ripple, and frost that sinks around the feet
          p.spawn(Sprite.Ring, { x, y: floor + 0.08, z, life: 0.34, size: 0.25, endSize: 1.05, color: 0x7fa8cc, gain: 0.55, alpha: 0.2 });
          for (let i = this.some(3); i > 0; i--) p.spawn(Sprite.Smoke, { x: x + spread(0.25), y: floor + 0.3, z: z + spread(0.25), vx: spread(0.4), vy: -0.3, vz: spread(0.4), life: 0.4 + random() * 0.2, size: 0.18, endSize: 0.42, color: 0x9cc4e4, alpha: 0.2, additive: 0.15, drag: 2 });
        }
        break;
      case 'acid':
        this.spray(look.color, x, y, z, dx, 0, dz, 4 + power * 12, 0.08 + power * 0.07, floor, 0.4);
        p.spawn(Sprite.Glow, { x, y, z, life: 0.16, size: 0.5 + power * 0.7, color: look.color, gain: 1.1 });
        this.fumes(look.color, x, y, z, 1 + power * 2);
        if (low) for (let i = 0; i < 2; i++) this.drop(x + spread(0.28), z + spread(0.28), (0.13 + power * 0.16) * (0.6 + random() * 0.8), 0x567a16, 3.5);
        break;
      case 'plasma':
        for (let i = this.some(5); i > 0; i--) p.spawn(Sprite.Flame, { x, y, z, vx: spread(1.4), vy: 0.4 + random() * 1.3, vz: spread(1.4), life: 0.3 + random() * 0.25, size: 0.3, endSize: 0.12, color: 0xffb050, endColor: 0xc02a08, gain: 1.8, additive: 0.7, drag: 2 });
        if (low) this.drop(x, z, 0.38, 0xb0480c, 3);
        break;
      case 'spore':
        p.spawn(Sprite.Glow, { x, y, z, life: 0.18, size: 1, color: look.color, gain: 1.2 });
        for (let i = this.some(5); i > 0; i--) p.spawn(Sprite.Smoke, { x, y, z, vx: spread(1.1), vy: spread(0.8), vz: spread(1.1), life: 0.5 + random() * 0.4, size: 0.2, endSize: 0.55, color: look.color, alpha: 0.42, additive: 0.25, drag: 2.4, spin: spread(1) });
        break;
      case 'crater':
        if (low) this.scorch(x, z, 0.4 + look.blast * 0.75, 12);
        break;
      default:
        if (look.tint === Tint.Acid && look.solid) p.spawn(Sprite.Glow, { x, y, z, life: 0.1, size: 0.34, color: look.color, gain: 0.9 });
    }
  }

  /** Vapour off burning acid. */
  fumes(color: number, x: number, y: number, z: number, count: number): void {
    for (let i = this.some(count); i > 0; i--) {
      this.particles.spawn(Sprite.Smoke, { x: x + spread(0.15), y, z: z + spread(0.15), vx: spread(0.2), vy: 0.5 + random() * 0.4, vz: spread(0.2), life: 0.6 + random() * 0.5, delay: random() * 0.25, size: 0.14, endSize: 0.5, color, alpha: 0.26, additive: 0.3, drag: 0.8, spin: spread(1) });
    }
  }

  scorch(x: number, z: number, radius: number, life = 12): void { this.mark(Decal.Scorch, x, z, radius, 0x201810, life); }

  splat(x: number, z: number, radius: number, color: number, life = 9): void { this.mark(Decal.Splat, x, z, radius, color, life); }

  /** What runs out of a dead body: a pool, and spatter around it. */
  gore(x: number, z: number, size: number, wet: number, life: number): void {
    const color = soaked(wet);
    this.splat(x + spread(size * 0.2), z + spread(size * 0.2), size * 0.95, color, life);
    for (let i = Math.max(1, this.some(2 + size * 2.5)); i > 0; i--) {
      const a = random() * Math.PI * 2;
      const r = size * (0.7 + random() * 0.8);
      this.splat(x + Math.cos(a) * r, z + Math.sin(a) * r, size * (0.2 + random() * 0.3), color, life * (0.6 + random() * 0.3));
    }
  }

  /** A small splash under a body that is being hit. Few of them exist at a time; close ones run together. */
  drop(x: number, z: number, radius: number, wet: number, life = 6): void {
    const color = soaked(wet);
    let oldest = -1;
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i];
      if (!m.wet) continue;
      if (oldest < 0) oldest = i;
      if (m.color !== color || Math.abs(m.x - x) > DROP_MERGE || Math.abs(m.z - z) > DROP_MERGE) continue;
      m.radius = Math.min(0.42, m.radius + radius * 0.16);
      m.life = this.now - m.start + life;
      return;
    }
    if (this.drops >= MAX_DROPS && oldest >= 0) this.marks.splice(oldest, 1);
    this.marks.push({ kind: Decal.Splat, x, z, radius, color, start: this.now, life, seed: random(), wet: true });
  }

  /** A mark is a flat sheet, which a slope or the foot of a cliff would cut off in a straight line: there a big one is laid in patches. */
  private mark(kind: Decal, x: number, z: number, radius: number, color: number, life: number): void {
    if (radius < 0.5 || this.lies(x, z, radius)) { this.lay(kind, x, z, radius, color, life); return; }
    const patch = Math.max(0.24, radius * 0.42);
    const level = this.field.heightAt(x, z);
    for (let i = 0; i <= PATCHES; i++) {
      const r = i === 0 ? 0 : radius * 0.52;
      const px = x + Math.cos(i * 1.05) * r;
      const pz = z + Math.sin(i * 1.05) * r;
      // Nothing runs up a wall
      if (Math.abs(this.field.heightAt(px, pz) - level) < 0.4 && this.lies(px, pz, patch)) this.lay(kind, px, pz, patch, color, life);
    }
  }

  /** Whether the ground under a sheet of this size is flat enough for it. */
  private lies(x: number, z: number, radius: number): boolean {
    const { field } = this;
    const reach = Math.min(0.5, radius);
    const h = field.heightAt(x, z);
    const sx = (field.heightAt(x + reach, z) - field.heightAt(x - reach, z)) / (2 * reach);
    const sz = (field.heightAt(x, z + reach) - field.heightAt(x, z - reach)) / (2 * reach);
    for (let i = 0; i < 6; i++) {
      const dx = Math.cos(i * 1.0472) * radius * 0.8;
      const dz = Math.sin(i * 1.0472) * radius * 0.8;
      if (Math.abs(field.heightAt(x + dx, z + dz) - h - sx * dx - sz * dz) > UNEVEN) return false;
    }
    return true;
  }

  private lay(kind: Decal, x: number, z: number, radius: number, color: number, life: number): void {
    if (this.marks.length - this.drops > MAX_MARKS) this.marks.splice(this.marks.findIndex((m) => !m.wet), 1);
    this.marks.push({ kind, x, z, radius, color, start: this.now, life, seed: random(), wet: false });
  }

  /** Order confirmation on the ground. */
  order(x: number, z: number, color: number): void {
    this.marks.push({ kind: Decal.Order, x, z, radius: 0.75, color, start: this.now, life: 0.45, seed: 0, wet: false });
  }

  drawMarks(): void {
    const { now } = this;
    let kept = 0;
    this.drops = 0;
    for (const m of this.marks) {
      const age = now - m.start;
      if (age >= m.life || age < 0) continue;
      this.marks[kept++] = m;
      if (m.wet) this.drops++;
      if (m.kind === Decal.Order) this.decals.add(m.kind, m.x, m.z, m.radius, m.color, 1, age / m.life);
      else this.decals.add(m.kind, m.x, m.z, m.radius * Math.min(1, 0.5 + age * 6), m.color, Math.min(1, (m.life - age) / (m.life * 0.4)) * 0.85, m.seed);
    }
    this.marks.length = kept;
  }
}
