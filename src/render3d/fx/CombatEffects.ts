import { BuildingType, Faction, TILE_SIZE, UnitType } from '../../constants';
import type { TerrainField } from '../world/TerrainField';
import { Decal, type GroundDecals } from './GroundDecals';
import { Sprite, type Particles } from './Particles';

interface Point3 { x: number; y: number; z: number }

type Delivery = 'bullet' | 'shell' | 'missile' | 'glob' | 'spike' | 'glaive' | 'laser' | 'flame' | 'quake' | 'melee';

interface WeaponLook {
  delivery: Delivery;
  color: number;
  /** Bullets per attack. */
  burst?: number;
  size: number;
  /** Tiles per second. */
  speed: number;
  /** Explosion scale on hit; 0 = small spark. */
  blast: number;
}

const DEFAULT_WEAPON: WeaponLook = { delivery: 'bullet', color: 0xffe0a0, size: 0.1, speed: 40, blast: 0 };

const UNIT_WEAPONS: Partial<Record<number, WeaponLook>> = {
  [UnitType.SCV]: { delivery: 'melee', color: 0xffd080, size: 0.15, speed: 0, blast: 0 },
  [UnitType.Marine]: { delivery: 'bullet', color: 0xffd890, burst: 3, size: 0.09, speed: 45, blast: 0 },
  [UnitType.Marauder]: { delivery: 'shell', color: 0xff8a3a, burst: 1, size: 0.17, speed: 18, blast: 0.35 },
  [UnitType.Reaper]: { delivery: 'bullet', color: 0xffb070, burst: 2, size: 0.08, speed: 45, blast: 0 },
  [UnitType.Ghost]: { delivery: 'bullet', color: 0x9fd8ff, burst: 1, size: 0.12, speed: 60, blast: 0.1 },
  [UnitType.Hellion]: { delivery: 'flame', color: 0xff8a2a, size: 0.4, speed: 12, blast: 0 },
  [UnitType.WidowMine]: { delivery: 'missile', color: 0xff5a3a, size: 0.2, speed: 14, blast: 1.2 },
  [UnitType.Cyclone]: { delivery: 'missile', color: 0xffa050, size: 0.15, speed: 18, blast: 0.35 },
  [UnitType.SiegeTank]: { delivery: 'shell', color: 0xffc060, size: 0.2, speed: 38, blast: 0.6 },
  [UnitType.Thor]: { delivery: 'shell', color: 0xffd080, burst: 2, size: 0.2, speed: 40, blast: 0.5 },
  [UnitType.Viking]: { delivery: 'missile', color: 0x9fd0ff, burst: 2, size: 0.16, speed: 17, blast: 0.4 },
  [UnitType.Banshee]: { delivery: 'missile', color: 0xff9a4a, burst: 2, size: 0.15, speed: 17, blast: 0.4 },
  [UnitType.Liberator]: { delivery: 'missile', color: 0x8fc8ff, burst: 2, size: 0.16, speed: 18, blast: 0.6 },
  [UnitType.Battlecruiser]: { delivery: 'laser', color: 0xff6a4a, size: 0.07, speed: 0, blast: 0.1 },
  [UnitType.Drone]: { delivery: 'melee', color: 0xb0ff60, size: 0.14, speed: 0, blast: 0 },
  [UnitType.Zergling]: { delivery: 'melee', color: 0xff6a5a, size: 0.14, speed: 0, blast: 0 },
  [UnitType.Baneling]: { delivery: 'melee', color: 0x9dff3a, size: 0.2, speed: 0, blast: 0 },
  [UnitType.Ultralisk]: { delivery: 'melee', color: 0xffc08a, size: 0.4, speed: 0, blast: 0 },
  [UnitType.Roach]: { delivery: 'glob', color: 0x9be82a, size: 0.2, speed: 15, blast: 0.3 },
  [UnitType.Ravager]: { delivery: 'glob', color: 0xffa040, size: 0.24, speed: 15, blast: 0.4 },
  [UnitType.Hydralisk]: { delivery: 'spike', color: 0xa8ff70, burst: 2, size: 0.12, speed: 30, blast: 0.12 },
  [UnitType.Queen]: { delivery: 'spike', color: 0xd890ff, burst: 2, size: 0.12, speed: 28, blast: 0.12 },
  [UnitType.Lurker]: { delivery: 'quake', color: 0xd8c090, size: 0.4, speed: 22, blast: 0.3 },
  [UnitType.Mutalisk]: { delivery: 'glaive', color: 0xb8ff50, size: 0.2, speed: 17, blast: 0.2 },
  [UnitType.Corruptor]: { delivery: 'glob', color: 0xb070ff, size: 0.2, speed: 16, blast: 0.3 },
  [UnitType.BroodLord]: { delivery: 'glob', color: 0xc8784a, size: 0.3, speed: 11, blast: 0.3 },
  [UnitType.Raven]: { delivery: 'missile', color: 0x8fe0ff, size: 0.18, speed: 14, blast: 1 },
  [UnitType.AutoTurret]: { delivery: 'bullet', color: 0xffe0a0, burst: 2, size: 0.1, speed: 45, blast: 0 },
  [UnitType.Locust]: { delivery: 'spike', color: 0xb8ff60, size: 0.1, speed: 24, blast: 0.08 },
  [UnitType.Broodling]: { delivery: 'melee', color: 0xff9a5a, size: 0.12, speed: 0, blast: 0 },
  [UnitType.SwarmHost]: { delivery: 'glob', color: 0x9be82a, size: 0.2, speed: 14, blast: 0.2 },
};

const STRUCTURE_WEAPONS: Partial<Record<number, WeaponLook>> = {
  [BuildingType.MissileTurret]: { delivery: 'missile', color: 0xffb060, burst: 2, size: 0.15, speed: 18, blast: 0.35 },
  [BuildingType.PlanetaryFortress]: { delivery: 'shell', color: 0xffb040, burst: 2, size: 0.26, speed: 45, blast: 1.1 },
  [BuildingType.SpineCrawler]: { delivery: 'melee', color: 0xff8a6a, size: 0.35, speed: 0, blast: 0 },
  [BuildingType.SporeCrawler]: { delivery: 'glob', color: 0xa8ff50, size: 0.22, speed: 18, blast: 0.3 },
};

const SIEGE_CANNON: WeaponLook = { delivery: 'shell', color: 0xffb040, size: 0.3, speed: 70, blast: 1.5 };
const DEFENDER_GUN: WeaponLook = { delivery: 'shell', color: 0x9fd8ff, size: 0.26, speed: 80, blast: 0.9 };
const HELLBAT_FLAME: WeaponLook = { delivery: 'flame', color: 0xff9a30, size: 0.6, speed: 9, blast: 0 };

interface Shot {
  look: WeaponLook;
  from: Point3;
  to: Point3;
  start: number;
  duration: number;
  arc: number;
  nextTrail: number;
}

interface Mark { kind: Decal; x: number; z: number; radius: number; color: number; start: number; life: number; seed: number }

const random = Math.random;
const spread = (amount: number): number => (random() - 0.5) * 2 * amount;

/** Turns combat into light, smoke and debris. Purely visual: nothing here feeds back into the game. */
export class CombatEffects {
  private shots: Shot[] = [];
  private marks: Mark[] = [];

  constructor(private readonly particles: Particles, private readonly decals: GroundDecals, private readonly field: TerrainField) {}

  private get now(): number { return this.particles.now; }

  weaponFor(unitType: number, structureType: number, alternate: boolean): WeaponLook {
    if (structureType) return STRUCTURE_WEAPONS[structureType] ?? DEFAULT_WEAPON;
    if (alternate && unitType === UnitType.SiegeTank) return SIEGE_CANNON;
    if (alternate && unitType === UnitType.Liberator) return DEFENDER_GUN;
    if (alternate && unitType === UnitType.Hellion) return HELLBAT_FLAME;
    return UNIT_WEAPONS[unitType] ?? DEFAULT_WEAPON;
  }

  fire(look: WeaponLook, muzzles: ReadonlyArray<Point3>, to: Point3, targetSize: number): void {
    const p = this.particles;
    const burst = look.burst ?? 1;
    const count = Math.max(burst, 1);
    for (let i = 0; i < count; i++) {
      const from = muzzles[i % muzzles.length];
      const delay = i * 0.055;
      const aim: Point3 = { x: to.x + spread(targetSize * 0.35), y: to.y + spread(targetSize * 0.25), z: to.z + spread(targetSize * 0.35) };
      const dx = aim.x - from.x;
      const dy = aim.y - from.y;
      const dz = aim.z - from.z;
      const distance = Math.max(0.05, Math.hypot(dx, dy, dz));
      const ux = dx / distance;
      const uy = dy / distance;
      const uz = dz / distance;
      const muzzleFlash = (size: number): void => {
        p.spawn(Sprite.Glow, { ...from, life: 0.07, delay, size, color: look.color, gain: 3 });
        p.spawn(Sprite.Spark, { ...from, vx: ux * 5, vy: uy * 5, vz: uz * 5, life: 0.07, delay, size: size * 0.6, color: 0xfff0c0, gain: 3 });
      };
      switch (look.delivery) {
        case 'bullet': {
          muzzleFlash(0.38);
          const life = distance / look.speed;
          p.spawn(Sprite.Spark, { ...from, vx: ux * look.speed, vy: uy * look.speed, vz: uz * look.speed, life, delay, size: look.size, color: look.color, gain: 3.2 });
          p.spawn(Sprite.Glow, { ...aim, life: 0.09, delay: delay + life, size: 0.28, color: look.color, gain: 2 });
          for (let k = 0; k < 2; k++) {
            p.spawn(Sprite.Spark, { ...aim, vx: spread(3) - ux * 2, vy: 1 + random() * 2.5, vz: spread(3) - uz * 2, life: 0.18 + random() * 0.12, delay: delay + life, size: 0.06, color: 0xffc070, gain: 2, gravity: 12 });
          }
          break;
        }
        case 'laser': {
          p.spawn(Sprite.Beam, { ...from, toX: aim.x, toY: aim.y, toZ: aim.z, life: 0.16, size: look.size, color: look.color, gain: 3 });
          p.spawn(Sprite.Glow, { ...from, life: 0.12, size: 0.4, color: look.color, gain: 2 });
          p.spawn(Sprite.Glow, { ...aim, life: 0.16, size: 0.45, color: look.color, gain: 2.5 });
          this.sparks(aim, 2, look.color, 2.5);
          break;
        }
        case 'flame': {
          for (let k = 0; k < 16; k++) {
            const t = k / 16;
            const s = look.speed * (0.85 + random() * 0.3);
            p.spawn(Sprite.Flame, {
              ...from, vx: ux * s + spread(1.4), vy: uy * s + random() * 0.9, vz: uz * s + spread(1.4), life: (distance / look.speed) * (0.9 + random() * 0.5) + 0.12,
              delay: t * 0.26, size: 0.12, endSize: look.size * (1.6 + random()), color: 0xffc050, endColor: 0xd02a08, gain: 2.4, additive: 0.85, drag: 0.8, spin: spread(3),
            });
          }
          this.scorch(aim.x, aim.z, 0.8, 4);
          break;
        }
        case 'melee': {
          p.spawn(Sprite.Spark, { ...aim, vx: ux * 4 + spread(2), vy: spread(2), vz: uz * 4 + spread(2), life: 0.12, size: look.size * 2, color: 0xffe8d0, gain: 2 });
          for (let k = 0; k < 3; k++) {
            p.spawn(Sprite.Spark, { ...aim, vx: ux * 2 + spread(2.4), vy: 1 + random() * 2, vz: uz * 2 + spread(2.4), life: 0.22 + random() * 0.12, size: look.size * 0.6, color: look.color, gain: 1.4, gravity: 12 });
          }
          break;
        }
        case 'quake': {
          // Spines erupt in a line along the ground
          const steps = Math.ceil(distance / 0.55);
          for (let k = 1; k <= steps; k++) {
            const x = from.x + dx * (k / steps);
            const z = from.z + dz * (k / steps);
            const y = this.field.heightAt(x, z);
            const at = (k * 0.55) / look.speed;
            for (let n = 0; n < 3; n++) {
              p.spawn(Sprite.Spark, { x: x + spread(0.2), y, z: z + spread(0.2), vx: spread(0.6), vy: 5 + random() * 3, vz: spread(0.6), life: 0.24, delay: at, size: 0.24, color: 0xe8d8b0, gain: 0.8, additive: 0, gravity: 26 });
            }
            this.dust(x, y, z, 1, 0.35, at);
          }
          break;
        }
        default: {
          muzzleFlash(look.delivery === 'shell' ? 0.6 + look.size * 2.5 : 0.35);
          const speed = look.speed * (0.92 + random() * 0.16);
          this.shots.push({
            look, from: { ...from }, to: aim, start: this.now + delay, duration: distance / speed,
            arc: look.delivery === 'glob' ? distance * 0.16 : look.delivery === 'missile' ? 0.35 + random() * 0.3 : 0, nextTrail: 0,
          });
          if (look === SIEGE_CANNON) {
            for (let k = 0; k < 8; k++) {
              p.spawn(Sprite.Smoke, { ...from, vx: ux * (3 + random() * 4) + spread(1.2), vy: uy * 3 + random(), vz: uz * (3 + random() * 4) + spread(1.2), life: 0.7 + random() * 0.5, size: 0.4, endSize: 1.5, color: 0x9a8f80, alpha: 0.4, additive: 0, drag: 3, spin: spread(1) });
            }
            p.spawn(Sprite.Flame, { ...from, vx: ux * 5, vy: uy * 5, vz: uz * 5, life: 0.16, size: 1.1, endSize: 2, color: 0xffd080, endColor: 0xff6a10, gain: 4 });
          }
        }
      }
    }
  }

  /** Ability projectiles that carry no attacker: Yamato, bile, snipe and so on. */
  bolt(from: Point3, to: Point3, unitType: number, speedTiles: number): void {
    const look = UNIT_WEAPONS[unitType] ?? DEFAULT_WEAPON;
    const heavy = unitType === UnitType.Battlecruiser;
    this.shots.push({
      look: { ...look, delivery: 'glob', size: heavy ? 0.7 : look.size * 1.4, blast: heavy ? 2 : Math.max(0.5, look.blast) },
      from, to, start: this.now, duration: Math.max(0.05, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / Math.max(4, speedTiles)),
      arc: unitType === UnitType.Ravager ? 3 : 0, nextTrail: 0,
    });
  }

  private sparks(at: Point3, count: number, color: number, speed: number, delay = 0): void {
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2;
      const s = speed * (0.4 + random() * 0.8);
      this.particles.spawn(Sprite.Spark, { ...at, vx: Math.cos(a) * s, vy: s * (0.3 + random() * 0.9), vz: Math.sin(a) * s, life: 0.25 + random() * 0.35, delay, size: 0.09, color, gain: 2.6, gravity: 11, drag: 0.6 });
    }
  }

  dust(x: number, y: number, z: number, count: number, size: number, delay = 0, color = 0x8a7d6a): void {
    for (let i = 0; i < count; i++) {
      this.particles.spawn(Sprite.Smoke, { x: x + spread(size * 0.5), y: y + 0.08, z: z + spread(size * 0.5), vx: spread(0.5), vy: 0.25 + random() * 0.5, vz: spread(0.5), life: 0.7 + random() * 0.6, delay, size: size * 0.6, endSize: size * 2, color, alpha: 0.22, additive: 0, drag: 1.5, spin: spread(1) });
    }
  }

  explosion(at: Point3, scale: number, organic = false, color = organic ? 0x9dff3a : 0xffa040): void {
    const p = this.particles;
    p.spawn(Sprite.Glow, { ...at, life: 0.18, size: scale * 2.6, endSize: scale * 1.4, color: organic ? 0xd0ff90 : 0xfff0c8, gain: 2.6 });
    p.spawn(Sprite.Ring, { x: at.x, y: at.y - 0.1, z: at.z, life: 0.34, size: scale * 0.6, endSize: scale * 3.2, color, gain: 1.2, alpha: 0.7 });
    const puffs = Math.round(5 + scale * 5);
    for (let i = 0; i < puffs; i++) {
      const a = random() * Math.PI * 2;
      const s = scale * (0.6 + random() * 1.6);
      p.spawn(organic ? Sprite.Smoke : Sprite.Flame, {
        ...at, vx: Math.cos(a) * s, vy: random() * scale * 1.8, vz: Math.sin(a) * s, life: 0.3 + random() * 0.4, size: scale * 0.5, endSize: scale * (1 + random() * 0.7),
        color: organic ? color : 0xffc860, endColor: organic ? 0x3a5a10 : 0xa02404, gain: organic ? 0.9 : 2.2, additive: organic ? 0.3 : 0.7, alpha: 0.9, drag: 2.5, spin: spread(2),
      });
    }
    if (!organic) {
      for (let i = 0; i < puffs * 0.7; i++) {
        p.spawn(Sprite.Smoke, { ...at, vx: spread(scale), vy: 0.6 + random() * scale * 1.3, vz: spread(scale), life: 0.9 + random() * 1.1, delay: 0.08, size: scale * 0.5, endSize: scale * 1.8, color: 0x2a2826, alpha: 0.5, additive: 0, drag: 1.4, spin: spread(0.8) });
      }
    }
    this.sparks(at, Math.round(5 + scale * 8), color, 2.5 + scale * 3);
  }

  debris(at: Point3, count: number, scale: number, color: number, wet: boolean): void {
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2;
      const s = (1 + random() * 2.6) * (0.7 + scale * 0.5);
      this.particles.spawn(wet ? Sprite.Smoke : Sprite.Chunk, { x: at.x + spread(scale * 0.3), y: at.y, z: at.z + spread(scale * 0.3), vx: Math.cos(a) * s, vy: 2 + random() * 3.4, vz: Math.sin(a) * s, life: 0.7 + random() * 0.5, size: (0.07 + random() * 0.12) * (0.6 + scale * 0.6), color, additive: 0, gravity: 13, spin: spread(9) });
    }
  }

  scorch(x: number, z: number, radius: number, life = 12): void { this.mark(Decal.Scorch, x, z, radius, 0x201810, life); }

  splat(x: number, z: number, radius: number, color: number, life = 9): void { this.mark(Decal.Splat, x, z, radius, color, life); }

  private mark(kind: Decal, x: number, z: number, radius: number, color: number, life: number): void {
    if (this.marks.length > 160) this.marks.shift();
    this.marks.push({ kind, x, z, radius, color, start: this.now, life, seed: random() });
  }

  /** Supply pod from orbit: a burning streak, then an impact when it lands. */
  dropPod(x: number, z: number, delay: number): void {
    const y = this.field.heightAt(x, z);
    const speed = 26;
    for (let i = 0; i < 3; i++) {
      this.particles.spawn(i === 0 ? Sprite.Glow : Sprite.Flame, {
        x, y: y + speed * delay + i * 0.5, z, vy: -speed, life: delay, size: 0.9 - i * 0.2, endSize: 0.7 - i * 0.2, color: i === 0 ? 0xfff0c8 : 0xffa040, gain: 2.4,
      });
    }
    this.particles.spawn(Sprite.Ring, { x, y: y + 0.1, z, life: 0.4, delay, size: 0.4, endSize: 3, color: 0xffc070, gain: 1.4, alpha: 0.7 });
    this.sparks({ x, y: y + 0.2, z }, 12, 0xffb050, 3.5, delay);
    this.dust(x, y, z, 10, 1.3, delay);
    this.scorch(x, z, 0.8, 8);
  }

  /** Order confirmation on the ground. */
  order(x: number, z: number, color: number): void {
    this.marks.push({ kind: Decal.Order, x, z, radius: 0.75, color, start: this.now, life: 0.45, seed: 0 });
  }

  unitDeath(x: number, y: number, z: number, size: number, faction: number, unitType: number, isStructure: boolean): void {
    const at = { x, y: y + size * 0.5, z };
    const onGround = y - this.field.heightAt(x, z) < 1;
    const terran = faction === Faction.Terran;
    if (unitType === UnitType.Baneling) {
      this.explosion(at, 1.15, true);
      if (onGround) this.splat(x, z, 1.6, 0x7ad020, 7);
      this.debris(at, 10, 0.8, 0x9ae030, true);
      return;
    }
    if (isStructure) {
      for (let i = 0; i < 5; i++) {
        const o = { x: x + spread(size * 0.8), y: at.y + spread(0.4), z: z + spread(size * 0.8) };
        this.explosion(o, size * 0.6, !terran, terran ? undefined : 0xd06a50);
      }
      this.debris(at, 34, size, terran ? 0x5a6068 : 0x6a2a2a, !terran);
      this.scorch(x, z, size * 1.5, 40);
      this.dust(x, y, z, 12, size);
      return;
    }
    if (terran) {
      const machine = size > 0.42 && unitType !== UnitType.Marauder;
      if (machine) {
        this.explosion(at, size * 1.15);
        this.debris(at, 12, size, 0x4a525c, false);
        if (onGround) this.scorch(x, z, size * 1.3, 18);
      } else {
        this.debris(at, 6, 0.4, 0x5a1410, true);
        this.sparks(at, 5, 0xffb060, 2.5);
        this.splat(x, z, 0.42, 0x6a1210, 9);
      }
    } else {
      this.debris(at, Math.round(8 + size * 9), size, 0x7a1c2c, true);
      for (let i = 0; i < 4; i++) {
        this.particles.spawn(Sprite.Smoke, { ...at, vx: spread(1), vy: random(), vz: spread(1), life: 0.45, size: size * 0.6, endSize: size * 1.8, color: 0x8a2430, alpha: 0.55, additive: 0, drag: 3 });
      }
      if (onGround) this.splat(x, z, size * 1.35, 0x6e1430, 11);
    }
  }

  /** Smoke and fire from a damaged structure; call every frame with the time step. */
  burning(x: number, y: number, z: number, size: number, severity: number, terran: boolean, dt: number): void {
    if (random() > dt * (3 + severity * 12)) return;
    const o = { x: x + spread(size * 0.6), y: y + 0.5 + random() * 0.7, z: z + spread(size * 0.6) };
    if (terran) {
      this.particles.spawn(Sprite.Flame, { ...o, vy: 1.2, life: 0.55, size: 0.5, endSize: 0.9, color: 0xffb040, endColor: 0xc03008, gain: 2, additive: 0.8 });
      this.particles.spawn(Sprite.Smoke, { ...o, y: o.y + 0.5, vy: 1.3, vx: 0.4, life: 1.9, size: 0.5, endSize: 1.7, color: 0x1e1c1b, alpha: 0.4, additive: 0, spin: spread(0.7) });
    } else {
      this.particles.spawn(Sprite.Smoke, { ...o, vx: spread(1), vy: 1.6, vz: spread(1), life: 0.6, size: 0.2, endSize: 0.45, color: 0x8a1c2c, alpha: 0.8, additive: 0, gravity: 7 });
    }
  }

  exhaust(at: Point3, color: number, size: number): void {
    this.particles.spawn(Sprite.Glow, { ...at, life: 0.14, size, endSize: size * 0.3, color, gain: 1.6, alpha: 0.7 });
  }

  spark(at: Point3): void {
    this.particles.spawn(Sprite.Glow, { ...at, life: 0.08, size: 0.4, color: 0xa8d8ff, gain: 3 });
    this.sparks(at, 3, 0xffd890, 2);
  }

  update(): void {
    const now = this.now;
    const p = this.particles;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const t = (now - s.start) / s.duration;
      if (t < 0) continue;
      if (t >= 1) {
        this.impact(s);
        this.shots[i] = this.shots[this.shots.length - 1];
        this.shots.pop();
        continue;
      }
      const at = {
        x: s.from.x + (s.to.x - s.from.x) * t,
        y: s.from.y + (s.to.y - s.from.y) * t + Math.sin(t * Math.PI) * s.arc,
        z: s.from.z + (s.to.z - s.from.z) * t,
      };
      if (now < s.nextTrail) continue;
      s.nextTrail = now + 0.012;
      const { look } = s;
      const dx = (s.to.x - s.from.x) / s.duration;
      const dy = (s.to.y - s.from.y) / s.duration;
      const dz = (s.to.z - s.from.z) / s.duration;
      if (look.delivery === 'missile') {
        p.spawn(Sprite.Spark, { ...at, vx: dx, vy: dy, vz: dz, life: 0.035, size: look.size, color: 0xfff0d0, gain: 3 });
        p.spawn(Sprite.Glow, { ...at, life: 0.09, size: look.size * 2.2, color: look.color, gain: 2 });
        p.spawn(Sprite.Smoke, { ...at, vx: spread(0.2), vy: 0.15, vz: spread(0.2), life: 0.5, size: 0.1, endSize: 0.32, color: 0xb0aca6, alpha: 0.32, additive: 0 });
      } else if (look.delivery === 'glaive') {
        p.spawn(Sprite.Chunk, { ...at, life: 0.05, size: look.size * 1.5, color: look.color, gain: 1.5, additive: 0.4, spin: 60 });
        p.spawn(Sprite.Glow, { ...at, life: 0.16, size: look.size * 1.6, color: look.color, gain: 1 });
      } else if (look.delivery === 'glob') {
        p.spawn(Sprite.Glow, { ...at, life: 0.05, size: look.size * 2.6, color: look.color, gain: 1.8 });
        p.spawn(Sprite.Smoke, { ...at, vx: spread(0.4), vy: spread(0.4), vz: spread(0.4), life: 0.26, size: look.size, endSize: look.size * 0.3, color: look.color, additive: 0.4, gravity: 4 });
      } else {
        p.spawn(Sprite.Spark, { ...at, vx: dx, vy: dy, vz: dz, life: 0.04, size: look.size, color: look.color, gain: 3 });
        if (look.delivery === 'shell') p.spawn(Sprite.Glow, { ...at, life: 0.07, size: look.size * 2, color: look.color, gain: 1.6 });
      }
    }
    let kept = 0;
    for (const m of this.marks) {
      const age = now - m.start;
      if (age >= m.life || age < 0) continue;
      this.marks[kept++] = m;
      if (m.kind === Decal.Order) this.decals.add(m.kind, m.x, m.z, m.radius, m.color, 1, age / m.life);
      else this.decals.add(m.kind, m.x, m.z, m.radius * Math.min(1, 0.5 + age * 6), m.color, Math.min(1, (m.life - age) / (m.life * 0.4)) * 0.85, m.seed);
    }
    this.marks.length = kept;
  }

  private impact(s: Shot): void {
    const { look } = s;
    const organic = look.delivery === 'glob' || look.delivery === 'spike' || look.delivery === 'glaive';
    if (look.blast >= 0.3) this.explosion(s.to, look.blast, organic, look.color);
    else {
      this.particles.spawn(Sprite.Glow, { ...s.to, life: 0.12, size: 0.5, color: look.color, gain: 1.8 });
      this.sparks(s.to, 3, look.color, 2.2);
    }
    const onGround = s.to.y - this.field.heightAt(s.to.x, s.to.z) < 1.2;
    if (onGround && look.blast >= 0.6) this.scorch(s.to.x, s.to.z, look.blast * 0.9, 14);
    if (onGround && look.delivery === 'glob' && look.blast >= 0.3) this.splat(s.to.x, s.to.z, 0.45, look.color, 3);
  }
}

export function toTiles(px: number): number { return px / TILE_SIZE; }
