import { Faction, UnitType } from '../../constants';
import type { TerrainField } from '../world/TerrainField';
import { flightTime, frontSpeed, volleyGap } from './attackTiming';
import { Bursts, spread, type Point3 } from './Bursts';
import { Crowd } from './Crowd';
import type { GroundDecals } from './GroundDecals';
import { Tint } from './HitFlash';
import { Matter, type Substance } from './matter';
import { Sprite, type Particles } from './Particles';
import { type Delivery, weaponLook, type WeaponLook } from './weapons';
import { Stuff } from './Ruins';

/** What the effects need to know about the bodies that fight. */
export interface Bodies {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly height: Float32Array;
  readonly radius: Float32Array;
  /** Drawn speed in tiles per second. */
  readonly velocityX: Float32Array;
  readonly velocityZ: Float32Array;
  airborne(eid: number): boolean;
  substance(eid: number): Substance;
  /** Half the width of a structure; 0 for units. */
  halfWidth(eid: number): number;
  /** Within the next `seconds` a loss of health is not shown by itself, because a visible blow is on its way. */
  expect(eid: number, seconds: number): void;
  /** A blow lands: flash there. `damage` in hit points; 0 for a body that is only washed over. */
  struck(eid: number, damage: number, tint: Tint, x: number, y: number, z: number): void;
  /** Enemies of `attacker` within a circle; fills `found` and returns how many. */
  near(x: number, z: number, radius: number, attacker: number, except: number): number;
  readonly found: Int32Array;
}

/** Seconds a transfusion flows. */
const STREAM = 0.5;

/** One attack at the moment its shot leaves or its blow lands. The renderer keeps one and fills it in anew every time. */
export interface AttackShot {
  look: WeaponLook;
  attacker: number;
  target: number;
  /** x, y, z of every muzzle. */
  muzzles: Float32Array;
  muzzleCount: number;
  /** Running number of this attacker's attacks: alternates barrels and claws. */
  count: number;
  /** The attacker is out of sight: only what arrives is shown. */
  veiled: boolean;
  /** Seconds until the damage falls; 0 when it fell with the start of the attack. */
  due: number;
  /** Hit points of the whole attack. */
  damage: number;
  /** Weapon range in tiles, for weapons that run their full length. */
  range: number;
  x: number; y: number; z: number;
  radius: number;
  /** Its target is, or was, in the air. */
  airborne: boolean;
  /** Width and brightness of streaks and flashes: several shooters behind one slit would add up to a white bar. */
  slender: number;
}

/** Something on its way to a target. Streaks are drawn by the graphics card and only wait here for their hit. */
interface Flight {
  look: WeaponLook;
  attacker: number;
  target: number;
  fx: number; fy: number; fz: number;
  /** Last known position of the target. */
  tx: number; ty: number; tz: number;
  /** Where on the target it lands, relative to that. */
  ox: number; oy: number; oz: number;
  start: number;
  duration: number;
  arc: number;
  damage: number;
  stray: boolean;
  x: number; y: number; z: number;
  /** Particle slots redrawn every frame; -1 before the first. */
  body: number;
  glow: number;
  /** Distance since the last piece of trail, how much of the way has its thread of smoke, and where that ends. */
  trailed: number;
  threaded: number;
  bent: number;
  px: number; py: number; pz: number;
  seed: number;
  /** How many legs of a glaive came before this one. */
  hop: number;
  /** Number of the shot in the rules, 0 for what only the eye sees. */
  rule: number;
  /** Shots of the rules: 0..1 how far it has come in the last two ticks, how far it has turned to its target, and the frame in which it was last heard of. */
  before: number;
  come: number;
  turned: number;
  heard: number;
  /** To which side it is thrown. */
  side: number;
  /** In the fog. */
  hidden: boolean;
}

const random = Math.random;
const TAU = Math.PI * 2;
/** Attacks per second on the screen from which effects get thinner. */
const BUSY = 45;
/** Each bounce takes some of its size, as of its damage. */
export const GLAIVE_SHRINKS = 0.86;
/** Baneling acid reaches this far, in tiles. */
const ACID_REACH = 2.2;

/** Turns combat into light, smoke and debris. Purely visual: nothing here feeds back into the game. */
export class CombatEffects {
  private readonly flights: Flight[] = [];
  /** Shots of the rules by their number: these fly as the rules say, and land when the rules have done with them. */
  private readonly ruled = new Map<number, Flight>();
  private frame = 0;
  private readonly spare: Flight[] = [];
  readonly bursts: Bursts;
  readonly crowd = new Crowd();
  private bodies: Bodies | null = null;
  private attackRate = 0;
  /** Bodies that the glaive now landing has cut before, see `bite`. */
  private hop = 0;
  private lastUpdate = 0;
  private readonly aim: Point3 = { x: 0, y: 0, z: 0 };

  constructor(private readonly particles: Particles, decals: GroundDecals, private readonly field: TerrainField, private readonly quality = 1) {
    this.bursts = new Bursts(particles, decals, field);
    this.bursts.density = quality;
  }

  /** What `covers` so many square tiles at full size gets only the room that is left here. Set `particles.room` back to what this returns when done. */
  private squeeze(x: number, z: number, covers: number): number {
    const before = this.particles.room;
    this.particles.room = this.crowd.enter(x, z, covers);
    return before;
  }

  attach(bodies: Bodies): void { this.bodies = bodies; }

  private get now(): number { return this.particles.now; }

  // ---- Attacks ----

  /** Just before the blow lands: sweeps and lashes are seen on their way. `at` seconds from now it connects. */
  swing(shot: AttackShot, at: number): void {
    const { look, target } = shot;
    const { bodies, particles: p } = this;
    if (!bodies) return;
    if (look.swing === 'sweep') {
      const angle = Math.atan2(bodies.x[target] - shot.x, bodies.z[target] - shot.z);
      const side = shot.count % 2 === 0 ? 1 : -1;
      const reach = (shot.radius + look.size) * 2;
      const y = shot.y + 0.42;
      p.spawn(Sprite.Sweep, { x: shot.x, y, z: shot.z, life: at + 0.26, size: reach, endSize: reach * 1.06, angle, spin: side, span: 1.15, color: look.color, gain: 0.95, alpha: 0.75 });
      p.spawn(Sprite.Sweep, { x: shot.x, y: y - 0.12, z: shot.z, life: at + 0.3, size: reach * 0.82, endSize: reach * 0.9, angle, spin: side, span: 0.95, color: 0xb88a6a, gain: 0.7, alpha: 0.5 });
    }
  }

  /** The shot leaves the muzzle, or the blow lands. */
  attack(shot: AttackShot): void {
    this.attackRate++;
    const { look, target } = shot;
    const { bodies } = this;
    if (!bodies || target <= 0) return;
    switch (look.delivery) {
      case 'burst': return;
      case 'melee': this.connect(shot); return;
      case 'lash': {
        const at = this.surface(target, shot.x, shot.z, 0.15, 0.5);
        this.land(look, shot.attacker, target, at.x, at.y, at.z, at.x - shot.x, -0.4, at.z - shot.z, shot.damage);
        return;
      }
      case 'flame': this.burn(shot); return;
      case 'spines': this.erupt(shot); return;
      default: this.launch(shot);
    }
  }

  private launch(shot: AttackShot): void {
    const { look, target, muzzles } = shot;
    const p = this.particles;
    const bodies = this.bodies!;
    const [wanted, available] = look.muzzles ?? [0, shot.muzzleCount];
    // An attacker that is not drawn has a single muzzle, whatever its weapon
    const first = wanted < shot.muzzleCount ? wanted : 0;
    const barrels = Math.max(1, Math.min(available, shot.muzzleCount - first));
    const burst = look.burst ?? 1;
    // In a big fight a burst shrinks to its first shots, but every attack is still seen
    const shots = Math.max(1, Math.round(burst * Math.min(1, 0.25 + this.bursts.density)));
    const gap = volleyGap(look.gap ?? 0, shots, look.spread);
    for (let i = 0; i < shots; i++) {
      const barrel = first + ((look.alternate ? shot.count + i : i) % barrels);
      const m = barrel * 3;
      const fx = muzzles[m];
      const fy = muzzles[m + 1];
      const fz = muzzles[m + 2];
      const delay = look.pairs ? Math.floor(i / 2) * look.pairs + (i % 2) * gap : i * gap;
      const at = this.surface(target, fx, fz, 0.5, 0.45);
      const stray = look.stray !== undefined && random() < look.stray;
      if (stray) this.goWide(target, fx, fz, at);
      const rough = Math.hypot(at.x - fx, at.y - fy, at.z - fz);
      // What hits at once has to be quicker still
      const flight = shot.due > 0 ? Math.min(shot.due, flightTime(rough, look.speed, look.delivery === 'streak') * 1.2) : flightTime(rough, look.speed, look.delivery === 'streak') * 0.75;
      const lead = Math.min(0.4, flight + delay);
      const toX = at.x + bodies.velocityX[target] * lead;
      const toY = at.y;
      const toZ = at.z + bodies.velocityZ[target] * lead;
      const distance = Math.max(0.05, Math.hypot(toX - fx, toY - fy, toZ - fz));
      const ux = (toX - fx) / distance;
      const uy = (toY - fy) / distance;
      const uz = (toZ - fz) / distance;
      if (!shot.veiled) this.muzzle(look, fx, fy, fz, ux, uy, uz, delay, i, shot.slender);
      const f = this.flight(look, shot.attacker, target, fx, fy, fz, at, this.now + delay, flight, shot.damage / shots);
      f.stray = stray;
      f.arc = (look.arc ?? 0) * distance * (look.delivery === 'missile' ? 0.6 + random() * 0.8 : 1);
      if (look.delivery === 'streak') this.streak(look, fx, fy, fz, toX, toY, toZ, flight, delay, shot.slender);
      if (look.cases && !shot.veiled && i % 2 === 0) this.ejectCase(look, fx - ux * 0.35, fy, fz - uz * 0.35, ux, uz, delay);
    }
  }

  /** The batteries at the tips of a Battlecruiser have two barrels one above the other, those on its arms side by side, those between them one. */
  private beams(look: WeaponLook, barrel: number, x: number, y: number, z: number, toX: number, toY: number, toZ: number, flight: number): void {
    const kind = barrel % 3;
    if (kind === 2) { this.beam(look, look.size, x, y, z, toX, toY, toZ, flight); return; }
    const flat = Math.max(0.01, Math.hypot(toX - x, toZ - z));
    const ox = kind === 1 ? ((toZ - z) / flat) * 0.1 : 0;
    const oy = kind === 0 ? 0.07 : 0;
    const oz = kind === 1 ? (-(toX - x) / flat) * 0.1 : 0;
    // They meet in the target
    for (let side = -1; side <= 1; side += 2) this.beam(look, look.size * 0.62, x + ox * side, y + oy * side, z + oz * side, toX + ox * side * 0.5, toY + oy * side * 0.5, toZ + oz * side * 0.5, flight);
  }

  /** A bolt of light, half as long as its way. */
  private beam(look: WeaponLook, size: number, x: number, y: number, z: number, toX: number, toY: number, toZ: number, flight: number): void {
    const distance = Math.hypot(toX - x, toY - y, toZ - z);
    const o = this.particles.draft();
    o.x = x; o.y = y; o.z = z; o.toX = toX; o.toY = toY; o.toZ = toZ; o.life = flight * 1.5; o.flight = flight; o.length = distance * 0.55; o.size = size * 2.6;
    o.color = look.color; o.gain = 1.4; o.alpha = 0.5;
    this.particles.emit(Sprite.Tracer);
    o.length = distance * 0.5; o.size = size; o.color = 0xff8060; o.gain = 2.2; o.alpha = 1;
    this.particles.emit(Sprite.Tracer);
  }

  private streak(look: WeaponLook, x: number, y: number, z: number, toX: number, toY: number, toZ: number, flight: number, delay: number, slender = 1): void {
    const p = this.particles;
    // The faster, the longer it is drawn: at such speeds the eye sees a stroke, not a dot
    const length = Math.max(look.length ?? 1, Math.min(look.rim ? 1.5 : 2.4, Math.hypot(toX - x, toY - y, toZ - z) * (look.rim ? 0.21 : 0.32)));
    if (look.solid) {
      p.spawn(Sprite.Tracer, { x, y, z, toX, toY, toZ, life: flight, flight, length: length * 1.9, delay, size: look.size * 1.9, color: look.color, gain: 0.9, alpha: 0.5 });
      p.spawn(Sprite.Tracer, { x, y, z, toX, toY, toZ, life: flight, flight, length, delay, size: look.size, color: look.color, gain: 0.95, additive: 0 });
    } else {
      p.spawn(Sprite.Tracer, { x, y, z, toX, toY, toZ, life: flight, flight, length: length * 1.15, delay, size: look.size * 3.2 * slender, color: look.rim ?? look.color, gain: slender, alpha: 0.42 });
      p.spawn(Sprite.Tracer, { x, y, z, toX, toY, toZ, life: flight, flight, length, delay, size: look.size * slender, color: look.color, gain: (look.rim ? 2.1 : 3.2) * slender });
    }
    if (look.vapour) p.spawn(Sprite.Beam, { x, y, z, toX, toY, toZ, life: 0.34, delay: delay + flight * 0.6, size: look.size * 0.5, endSize: look.size * 2.4, color: look.color, gain: 0.35, alpha: 0.24, additive: 0.3 });
  }

  /** The flash, smoke or spray of a weapon as it goes off; (ux, uy, uz) is the way of the shot. */
  muzzle(look: WeaponLook, x: number, y: number, z: number, ux: number, uy: number, uz: number, delay: number, index: number, slender = 1): void {
    const p = this.particles;
    const before = this.squeeze(x, z, look.flash * look.flash * slender * (look.muzzle === 'cannon' ? 1.2 : 0.3));
    const size = look.flash * slender * (index === 0 ? 1 : 0.75) * (0.85 + random() * 0.3);
    switch (look.muzzle) {
      case 'star':
        p.spawn(Sprite.Star, { x: x + ux * 0.06, y: y + uy * 0.06, z: z + uz * 0.06, life: 0.055, delay, size: size * 1.5, endSize: size, color: look.color, gain: 1.7 });
        p.spawn(Sprite.Tongue, { x, y, z, toX: x + ux * size * 1.35, toY: y + uy * size * 1.35, toZ: z + uz * size * 1.35, life: 0.06, delay, size: size * 0.5, color: look.color, gain: 1.5 });
        if (index === 0 && random() < 0.5 * this.bursts.density) this.wisp(x, y, z, ux, uy, uz, 0.12, delay + 0.05);
        break;
      case 'cannon': {
        p.spawn(Sprite.Star, { x: x + ux * 0.1, y: y + uy * 0.1, z: z + uz * 0.1, life: 0.07, delay, size: Math.min(1.25, size * 1.3), endSize: Math.min(1.5, size * 1.7), color: look.color, gain: size > 0.95 ? 0.95 : 1.3 });
        p.spawn(Sprite.Tongue, { x, y, z, toX: x + ux * size * 1.6, toY: y + uy * size * 1.6, toZ: z + uz * size * 1.6, life: 0.09, delay, size: size * 0.6, endSize: size * 0.85, color: look.color, gain: 1.15 });
        const floor = this.bursts.groundAt(x, z);
        if (y - floor < 1.8 && size > 0.6) {
          p.spawn(Sprite.Pool, { x: x + ux * size * 0.5, y: floor + 0.06, z: z + uz * size * 0.5, life: 0.12, delay, size: size * 2.8, color: look.color, gain: 0.26 });
          if (size > 0.95) {
            // The blast sweeps the ground on both sides of the barrel
            this.bursts.dust(x + ux * 0.5, floor, z + uz * 0.5, 7, 0.8, delay);
            for (const side of SIDES) {
              const angle = Math.atan2(ux, uz) + side * 1.1;
              p.spawn(Sprite.Tongue, { x, y, z, toX: x + Math.sin(angle) * size * 0.55, toY: y, toZ: z + Math.cos(angle) * size * 0.55, life: 0.09, delay, size: size * 0.4, color: look.color, gain: 1 });
            }
          }
        }
        for (let i = this.bursts.some(1 + size * 3); i > 0; i--) {
          const s = 1.5 + random() * 2.5 * size;
          p.spawn(Sprite.Smoke, { x, y, z, vx: ux * s + spread(0.4 + size * 0.3), vy: uy * s + random() * 0.6, vz: uz * s + spread(0.4 + size * 0.3), life: 0.35 + size * 0.35 + random() * 0.3, delay: delay + 0.03, size: 0.2 + size * 0.1, endSize: 0.35 + size * 0.7, color: 0x9a9184, alpha: 0.3, additive: 0, drag: 3, spin: spread(1) });
        }
        break;
      }
      case 'puff':
        p.spawn(Sprite.Star, { x, y, z, life: 0.06, delay, size: size * 1.2, color: look.color, gain: 2 });
        p.spawn(Sprite.Tongue, { x, y, z, toX: x - ux * size * 0.7, toY: y - uy * size * 0.7, toZ: z - uz * size * 0.7, life: 0.08, delay, size: size * 0.45, color: look.color, gain: 1.6 });
        this.wisp(x, y, z, ux, uy, uz, 0.2, delay);
        break;
      case 'spit':
        p.spawn(Sprite.Glow, { x, y, z, life: 0.09, delay, size: size * 1.2, color: look.color, gain: 1 });
        for (let i = this.bursts.some(3 + size * 4); i > 0; i--) {
          const s = 2 + random() * 3;
          p.spawn(Sprite.Drop, { x, y, z, vx: ux * s + spread(0.7), vy: uy * s + 0.4 + random() * 0.6, vz: uz * s + spread(0.7), life: 0.2 + random() * 0.16, delay, size: 0.04 + size * 0.05, endSize: 0.02, color: look.color, gain: 0.8, additive: 0.1, gravity: 9 });
        }
        break;
      case 'none':
    }
    p.room = before;
  }

  private wisp(x: number, y: number, z: number, ux: number, uy: number, uz: number, size: number, delay: number): void {
    this.particles.spawn(Sprite.Smoke, { x, y, z, vx: ux * 0.9 + spread(0.15), vy: uy + 0.35, vz: uz * 0.9 + spread(0.15), life: 0.35 + random() * 0.25, delay, size, endSize: size * 2.6, color: 0xa8a49c, alpha: 0.24, additive: 0, drag: 2.5, spin: spread(1) });
  }

  private ejectCase(look: WeaponLook, x: number, y: number, z: number, ux: number, uz: number, delay: number): void {
    if (random() > this.bursts.density) return;
    const s = 1.1 + random() * 0.7;
    this.particles.spawn(Sprite.Case, {
      x, y, z, vx: -uz * s - ux * 0.3 + spread(0.25), vy: 1.7 + random() * 0.7, vz: ux * s - uz * 0.3 + spread(0.25), life: 0.75 + random() * 0.3, delay: delay + 0.02,
      size: 0.045 + look.size * 0.45, color: 0xd8a848, gain: 1.1, additive: 0, gravity: 10, drag: 0.6, spin: spread(16), floor: this.bursts.groundAt(x, z),
    });
  }

  /** A line of fire along the ground, or a short wide cone. Everything on the way is set alight. */
  private burn(shot: AttackShot): void {
    const { look, target } = shot;
    const p = this.particles;
    const bodies = this.bodies!;
    const wide = look.size > 0.5;
    const dx = bodies.x[target] - shot.x;
    const dz = bodies.z[target] - shot.z;
    const away = Math.max(0.1, Math.hypot(dx, dz));
    const ux = dx / away;
    const uz = dz / away;
    const reach = wide ? Math.max(2.1, Math.min(away + 0.4, shot.range + shot.radius + 0.5)) : shot.range + shot.radius;
    const barrels = Math.max(1, shot.muzzleCount);
    const before = this.squeeze(shot.x + ux * reach * 0.6, shot.z + uz * reach * 0.6, 2.2);
    // The front reaches the target with the damage
    const front = Math.max(frontSpeed(look.speed, reach), shot.due > 0 ? (away - bodies.radius[target] * 0.7) / shot.due : 0);
    for (let b = 0; b < Math.min(2, barrels); b++) {
      const x = shot.muzzles[b * 3];
      const y = shot.muzzles[b * 3 + 1];
      const z = shot.muzzles[b * 3 + 2];
      const drop = (this.bursts.groundAt(x, z) + 0.25 - y) / reach;
      p.spawn(Sprite.Tongue, { x, y, z, toX: x + ux * reach * 0.8, toY: y + drop * reach * 0.8, toZ: z + uz * reach * 0.8, life: 0.2, size: look.size * (wide ? 0.9 : 0.6), endSize: look.size * 1.4, color: wide ? 0xff9028 : 0xffa848, gain: 0.9, alpha: 0.8 });
      if (!wide) p.spawn(Sprite.Tracer, { x, y, z, toX: x + ux * reach, toY: y + drop * reach, toZ: z + uz * reach, life: reach / front, flight: reach / front, length: reach * 0.7, size: 0.2, color: 0xff8a28, gain: 1.1 });
      const puffs = Math.max(3, this.bursts.some(wide ? 11 : 10));
      for (let k = 0; k < puffs; k++) {
        const fan = wide ? spread(0.55) : spread(0.035);
        const s = front * (0.6 + random() * 0.4);
        const vx = (ux * Math.cos(fan) - uz * Math.sin(fan)) * s;
        const vz = (uz * Math.cos(fan) + ux * Math.sin(fan)) * s;
        p.spawn(Sprite.Flame, {
          x, y, z, vx, vy: drop * s + spread(0.3), vz, life: reach / s * (0.85 + random() * 0.3), delay: (k / puffs) * (wide ? 0.2 : 0.12),
          size: 0.2, endSize: look.size * 1.6 + random() * 0.25, color: 0xffa83c, endColor: 0xb82a06, gain: 1.1, alpha: 0.8, additive: 0.55, spin: spread(3), drag: wide ? 0.6 : 0,
        });
      }
    }
    // Small fires stay on the ground below the stream for a moment
    const last = Math.min(2, barrels) - 1;
    const fromX = (shot.muzzles[0] + shot.muzzles[last * 3]) / 2;
    const fromZ = (shot.muzzles[2] + shot.muzzles[last * 3 + 2]) / 2;
    const steps = Math.ceil(reach / 0.55);
    for (let k = 1; k <= steps; k++) {
      if (random() > 0.35 + this.bursts.density * 0.65) continue;
      const along = ((k - random() * 0.9) / steps) * reach;
      const side = wide ? spread(along * 0.5) : spread(0.16);
      const x = fromX + ux * along - uz * side;
      const z = fromZ + uz * along + ux * side;
      const y = this.bursts.groundAt(x, z);
      const at = along / front;
      p.spawn(Sprite.Flame, { x, y: y + 0.1, z, vy: 0.7, life: 0.45 + random() * 0.4, delay: at, size: 0.2 + random() * 0.2, endSize: 0.1, color: 0xffa838, endColor: 0xa82006, gain: 1.5, additive: 0.7, spin: spread(1.5) });
      if (k % 3 === 0) p.spawn(Sprite.Smoke, { x, y: y + 0.3, z, vy: 0.9, life: 0.8, delay: at + 0.15, size: 0.2, endSize: 0.7, color: 0x2a2624, alpha: 0.22, additive: 0, spin: spread(1) });
    }
    p.room = before;
    this.bursts.scorch(shot.x + ux * reach * 0.7, shot.z + uz * reach * 0.7, wide ? 0.8 : 0.5, 4);
    this.hitAlong(shot, ux, uz, reach, wide ? 0.75 : 0.25, front);
  }

  /** Spines break out of the ground one after the other, all the way along the weapon's reach. */
  private erupt(shot: AttackShot): void {
    const { look, target } = shot;
    const p = this.particles;
    const bodies = this.bodies!;
    const dx = bodies.x[target] - shot.x;
    const dz = bodies.z[target] - shot.z;
    const away = Math.max(0.1, Math.hypot(dx, dz));
    const ux = dx / away;
    const uz = dz / away;
    const reach = shot.range + shot.radius;
    const front = frontSpeed(look.speed, reach);
    const spacing = 0.42 / Math.max(0.6, Math.min(1, 0.5 + this.bursts.density * 0.5));
    for (let along = shot.radius * 0.9; along <= reach; along += spacing) {
      const at = along / front;
      const near = Math.abs(along - away) < 0.45;
      for (const side of SIDES) {
        const off = side * (0.1 + random() * 0.14);
        const x = shot.x + ux * along - uz * off;
        const z = shot.z + uz * along + ux * off;
        const y = this.bursts.groundAt(x, z);
        const tall = look.size * (1.1 + random() * 0.7) * (near ? 1.5 : 1);
        p.spawn(Sprite.Thorn, {
          x, y: y - 0.05, z, toX: x + ux * tall * 0.35 - uz * side * tall * 0.3, toY: y + tall, toZ: z + uz * tall * 0.35 + ux * side * tall * 0.3,
          life: 0.36 + random() * 0.1, delay: at, size: 0.13 + tall * 0.08, color: look.color, additive: 0,
        });
      }
      const x = shot.x + ux * along;
      const z = shot.z + uz * along;
      this.bursts.dirt(x, z, 1.6, 2.6, at);
      if (random() < 0.5) this.bursts.dust(x, this.bursts.groundAt(x, z), z, 1, 0.34, at);
    }
    this.hitAlong(shot, ux, uz, reach, 0.3, front);
  }

  /** Lets everybody on a line from the attacker feel it as it passes. */
  private hitAlong(shot: AttackShot, ux: number, uz: number, reach: number, halfWidth: number, speed: number): void {
    const bodies = this.bodies!;
    const middle = reach / 2;
    const count = bodies.near(shot.x + ux * middle, shot.z + uz * middle, middle + 0.5, shot.attacker, -1);
    for (let i = 0; i < count; i++) {
      const eid = bodies.found[i];
      const rx = bodies.x[eid] - shot.x;
      const rz = bodies.z[eid] - shot.z;
      const along = rx * ux + rz * uz;
      if (eid !== shot.target && (along < 0 || along > reach + bodies.radius[eid] || Math.abs(rx * uz - rz * ux) > halfWidth + bodies.radius[eid])) continue;
      if (bodies.airborne(eid)) continue;
      const at = this.surface(eid, shot.x, shot.z, 0.3, 0.35);
      this.flight(shot.look, shot.attacker, eid, shot.x, shot.y + 0.2, shot.z, at, this.now, Math.max(0.02, (along - bodies.radius[eid] * 0.7) / speed), shot.damage);
    }
  }

  /** A melee weapon meets the target. */
  private connect(shot: AttackShot): void {
    const { look, target } = shot;
    const p = this.particles;
    const at = this.surface(target, shot.x, shot.z, 0.12, 0.55);
    const { x, y, z } = at;
    const dx = x - shot.x;
    const dz = z - shot.z;
    const side = shot.count % 2 === 0 ? 1 : -1;
    // The camera looks north and down: world x is right on the screen, world z is down
    const heading = Math.atan2(-dz * 0.83, dx);
    // Lift it off the body towards the camera, so that the body does not swallow it
    const over = 0.12 + this.bodies!.radius[target] * 0.15;
    switch (look.swing) {
      case 'scratch':
        p.spawn(Sprite.Cuts, { x, y: y + over, z: z + over * 0.6, life: 0.13, size: look.size, endSize: look.size * 1.1, angle: heading + side * 0.85, strokes: 3, color: look.color, gain: 0.9, alpha: 0.8 });
        break;
      case 'peck':
        p.spawn(Sprite.Cuts, { x, y: y + over, z: z + over * 0.6, life: 0.11, size: look.size, angle: heading + side * 0.6, strokes: 2, color: look.color, gain: 1.1, alpha: 0.8 });
        break;
      case 'weld':
        p.spawn(Sprite.Star, { x, y, z, life: 0.08, size: 0.28, color: 0xbfe4ff, gain: 1.1 });
        p.spawn(Sprite.Glow, { x, y, z, life: 0.12, size: 0.34, color: 0x7fc4ff, gain: 0.55 });
        this.bursts.sparks(at, 5, 0xffc870, 2.2);
        break;
      case 'sweep': {
        this.bursts.dust(x, this.bursts.groundAt(x, z), z, 3, 0.5);
        const bodies = this.bodies!;
        // Everything the blades pass bleeds, the target most
        const count = bodies.near(x, z, look.splash ?? 1, shot.attacker, target);
        for (let i = 0; i < Math.min(count, 6); i++) {
          const eid = bodies.found[i];
          if (bodies.airborne(eid)) continue;
          const other = this.surface(eid, shot.x, shot.z, 0.2, 0.5);
          this.land(look, shot.attacker, eid, other.x, other.y, other.z, other.x - shot.x, -0.2, other.z - shot.z, shot.damage / 3);
        }
        const again = this.surface(target, shot.x, shot.z, 0.12, 0.55);
        p.spawn(Sprite.Star, { x: again.x, y: again.y + over, z: again.z + over * 0.5, life: 0.1, size: 1.5, color: look.color, gain: 1.8 });
        this.land(look, shot.attacker, target, again.x, again.y, again.z, dx, -0.2, dz, shot.damage);
        return;
      }
    }
    this.land(look, shot.attacker, target, x, y, z, dx, -0.15, dz, shot.damage);
  }

  // ---- Flights ----

  private flight(look: WeaponLook, attacker: number, target: number, fx: number, fy: number, fz: number, at: Point3, start: number, duration: number, damage: number): Flight {
    const f = this.spare.pop() ?? {
      look, attacker: 0, target: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, ox: 0, oy: 0, oz: 0, start: 0, duration: 0, arc: 0, damage: 0, stray: false,
      x: 0, y: 0, z: 0, body: -1, glow: -1, trailed: 0, threaded: 0, bent: 0, px: 0, py: 0, pz: 0, seed: 0, hop: 0, rule: 0, before: 0, come: 0, turned: 1, heard: 0, side: 1, hidden: false,
    };
    const { bodies } = this;
    f.look = look; f.attacker = attacker; f.target = target;
    f.fx = f.x = f.px = fx; f.fy = f.y = f.py = fy; f.fz = f.z = f.pz = fz;
    f.tx = target > 0 && bodies ? bodies.x[target] : at.x;
    f.ty = target > 0 && bodies ? bodies.y[target] : at.y;
    f.tz = target > 0 && bodies ? bodies.z[target] : at.z;
    f.ox = at.x - f.tx; f.oy = at.y - f.ty; f.oz = at.z - f.tz;
    f.start = start; f.duration = Math.max(0.01, duration); f.damage = damage;
    f.arc = 0; f.stray = false; f.body = f.glow = -1; f.trailed = f.threaded = f.bent = 0; f.seed = random(); f.hop = f.rule = f.before = f.come = f.heard = 0; f.turned = f.side = 1; f.hidden = false;
    this.flights.push(f);
    return f;
  }

  /** Point on the near side of a body as seen from (x, z), scattered by shares of its width and height. The result is reused. */
  private surface(eid: number, x: number, z: number, wide: number, high: number): Point3 {
    const bodies = this.bodies!;
    const out = this.aim;
    const cx = bodies.x[eid];
    const cz = bodies.z[eid];
    const dx = x - cx;
    const dz = z - cz;
    const away = Math.max(0.01, Math.hypot(dx, dz));
    const ux = dx / away;
    const uz = dz / away;
    const half = bodies.halfWidth(eid);
    const r = bodies.radius[eid];
    const h = bodies.height[eid];
    const across = spread(r * wide * 0.8);
    if (half > 0) {
      const depth = Math.min(half / Math.max(0.01, Math.max(Math.abs(ux), Math.abs(uz))), away) * 0.86;
      out.x = cx + ux * depth - uz * across;
      out.z = cz + uz * depth + ux * across;
      out.y = bodies.y[eid] + Math.min(1.1, h * 0.45) * (1 + spread(high * 0.8));
      return out;
    }
    const depth = Math.min(r * 0.68, away * 0.8) * Math.sqrt(Math.max(0.2, 1 - (across / r) ** 2));
    out.x = cx + ux * depth - uz * across;
    out.z = cz + uz * depth + ux * across;
    out.y = bodies.airborne(eid) ? bodies.y[eid] + h * spread(high * 0.35) : bodies.y[eid] + h * (0.52 + spread(high * 0.4));
    return out;
  }

  /** Moves an aim point beside the target, into the ground a little behind it. */
  private goWide(target: number, x: number, z: number, at: Point3): void {
    const bodies = this.bodies!;
    const dx = bodies.x[target] - x;
    const dz = bodies.z[target] - z;
    const away = Math.max(0.1, Math.hypot(dx, dz));
    const side = (random() < 0.5 ? -1 : 1) * (bodies.radius[target] * 0.9 + 0.12 + random() * 0.3);
    const beyond = 0.2 + random() * 0.7;
    at.x = bodies.x[target] + (dx / away) * beyond - (dz / away) * side;
    at.z = bodies.z[target] + (dz / away) * beyond + (dx / away) * side;
    at.y = bodies.airborne(target) ? bodies.y[target] + spread(0.5) : this.bursts.groundAt(at.x, at.z);
  }

  /** A spell hits a body: what it does there, what that sheds, and the flash on it. (x, y, z) is where it comes from. */
  strike(look: WeaponLook, attacker: number, target: number, x: number, y: number, z: number, damage: number): void {
    if (!this.bodies || target <= 0) return;
    const at = this.surface(target, x, z, 0.1, 0.2);
    this.land(look, attacker, target, at.x, at.y, at.z, at.x - x, Math.min(0, at.y - y), at.z - z, damage);
  }

  /**
   * A big gun gathers itself for a shot: light is drawn in from all sides, faster and denser towards the end, and a ball grows in the muzzle.
   * Call every frame; `amount` runs from 0 at the order to 1 at the shot.
   */
  gather(at: Point3, amount: number, dt: number, color = 0xff6a2a): void {
    if (amount <= 0) return;
    const p = this.particles;
    const swell = amount * amount;
    const hum = 1 + Math.sin(this.now * (24 + amount * 60)) * 0.12 * amount;
    p.still(Sprite.Glow, at.x, at.y, at.z, (0.35 + swell * 1.3) * hum, color, 0.8 + swell);
    p.still(Sprite.Glow, at.x, at.y, at.z, (0.1 + swell * 0.44) * hum, 0xffd0a0, 1.3 + swell * 1.2);
    const thick = 0.4 + this.bursts.density * 0.6;
    for (let i = Math.floor(dt * (24 + swell * 150) * thick + random()); i > 0; i--) {
      const a = random() * TAU;
      const up = spread(0.8);
      const r = (0.7 + random() * 0.7) * (0.8 + amount * 0.5);
      const flat = Math.sqrt(1 - up * up) * r;
      const life = 0.45 - amount * 0.22;
      const ox = Math.cos(a) * flat;
      const oy = up * r;
      const oz = Math.sin(a) * flat;
      p.spawn(Sprite.Spark, { x: at.x + ox, y: at.y + oy, z: at.z + oz, vx: -ox / life, vy: -oy / life, vz: -oz / life, life, size: 0.07 + random() * 0.06, endSize: 0.04, color: random() < 0.3 ? 0xffc890 : color, gain: 1.7 });
    }
    if (random() < dt * 14 * swell) {
      const a = random() * TAU;
      p.spawn(Sprite.Lightning, { x: at.x + Math.cos(a) * 0.7, y: at.y + spread(0.4), z: at.z + Math.sin(a) * 0.7, toX: at.x, toY: at.y, toZ: at.z, life: 0.07, size: 0.09, color: 0xffa060, gain: 1.3 });
    }
  }

  /** An aircraft on its way down drags fire and black smoke behind it. */
  falling(at: Point3, size: number, dt: number): void {
    if (random() > dt * 46 * (0.35 + this.bursts.density * 0.65)) return;
    const p = this.particles;
    p.spawn(Sprite.Smoke, { x: at.x + spread(0.12), y: at.y, z: at.z + spread(0.12), vx: spread(0.3), vy: 0.5 + random() * 0.4, vz: spread(0.3), life: 0.8 + random() * 0.5, size: 0.2 + size * 0.12, endSize: 0.5 + size * 0.5, color: 0x2e2a28, alpha: 0.42, additive: 0, drag: 1, spin: spread(1.2) });
    if (random() < 0.5) p.spawn(Sprite.Flame, { x: at.x, y: at.y, z: at.z, vx: spread(0.3), vy: 0.4, vz: spread(0.3), life: 0.2 + random() * 0.15, size: 0.18 + size * 0.14, endSize: 0.08, color: 0xffa040, endColor: 0x9a2004, gain: 1.2, additive: 0.6 });
  }

  /** A Queen gives of her own strength: a stream of bright drops, and whoever gets it glows and gives off motes. `since` counts from the cast. */
  transfusion(from: Point3, patient: number, since: number, dt: number): void {
    const { bodies, particles: p } = this;
    if (!bodies || bodies.height[patient] === 0) return;
    const x = bodies.x[patient];
    const y = bodies.y[patient] + bodies.height[patient] * 0.55;
    const z = bodies.z[patient];
    const r = bodies.radius[patient];
    if (since < STREAM) {
      const length = Math.hypot(x - from.x, z - from.z);
      const arch = 0.35 + length * 0.07;
      // The gush itself: it runs out, spans the gap and runs dry
      const head = Math.min(1, since / (STREAM * 0.45));
      const tail = Math.max(0, (since - STREAM * 0.55) / (STREAM * 0.45));
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (let i = 0; i <= 8; i++) {
        const u = tail + (head - tail) * (i / 8);
        const sway = Math.sin(u * 9 - since * 26) * 0.07 * Math.sin(u * Math.PI);
        const bx = from.x + (x - from.x) * u + sway;
        const by = from.y + (y - from.y) * u + Math.sin(u * Math.PI) * arch;
        const bz = from.z + (z - from.z) * u + sway;
        if (i > 0) {
          const thick = 0.13 + Math.sin(u * 16 - since * 34) * 0.035;
          p.link(Sprite.Cord, ax, ay, az, bx, by, bz, thick, 0x8ad030, 1.1, 0.95, 0.15);
          p.link(Sprite.Beam, ax, ay, az, bx, by, bz, thick * 3, 0x8ade30, 0.5, 0.6);
        }
        ax = bx; ay = by; az = bz;
      }
      const drops = Math.ceil(Math.min(14, 4 + length * 2));
      for (let i = 0; i < drops; i++) {
        // Each drop leaves a little after the one before; all of them land within the stream's time
        const u = (since - (i / drops) * STREAM * 0.55) / (STREAM * 0.45);
        if (u <= 0 || u >= 1) continue;
        const sway = Math.sin(i * 2.4 + since * 14) * 0.13 * Math.sin(u * Math.PI);
        const px = from.x + (x - from.x) * u + sway;
        const py = from.y + (y - from.y) * u + Math.sin(u * Math.PI) * arch;
        const pz = from.z + (z - from.z) * u + sway;
        p.still(Sprite.Drop, px, py, pz, 0.21 + (i % 3) * 0.06, 0xc8f45a, 1.1, 1, 0.1);
        p.still(Sprite.Glow, px, py, pz, 0.5, 0x8ade30, 0.8);
      }
    }
    const glow = Math.max(0, Math.min(1, (since - STREAM * 0.45) / 0.15)) * Math.max(0, 1 - (since - STREAM) / 0.7);
    if (glow <= 0) return;
    p.still(Sprite.Pool, x, this.bursts.groundAt(x, z) + 0.04, z, 1.2 + r * 2.2, 0x8ade30, 0.6 * glow);
    // A band of light climbs the body twice, closing wounds as it goes
    const climb = ((since - STREAM * 0.45) * 2.2) % 1;
    p.still(Sprite.Ring, x, bodies.y[patient] + bodies.height[patient] * climb, z, r * (2.7 - climb * 0.7), 0xb0f050, 0.9 * glow * Math.sin(climb * Math.PI));
    if (random() > dt * 34 * (0.4 + this.bursts.density * 0.6)) return;
    const a = random() * TAU;
    p.spawn(Sprite.Glow, { x: x + Math.cos(a) * r * 0.9, y: y - bodies.height[patient] * 0.3, z: z + Math.sin(a) * r * 0.9 + r * 0.3, vy: 1.1 + random() * 0.7, life: 0.55 + random() * 0.3, size: 0.15, endSize: 0.04, color: 0xc4f060, gain: 1.5, drag: 0.6 });
  }

  /** Stim: hot red vapour off the back of the suit, and an ember now and then. The suit itself keeps its colours. */
  stimmed(x: number, y: number, z: number, r: number, dt: number): void {
    if (random() > dt * 9 * (0.4 + this.bursts.density * 0.6)) return;
    const p = this.particles;
    const px = x + spread(r * 0.6);
    const pz = z + spread(r * 0.6);
    p.spawn(Sprite.Smoke, { x: px, y, z: pz, vx: spread(0.15), vy: 0.7 + random() * 0.4, vz: spread(0.15), life: 0.45 + random() * 0.25, size: 0.13, endSize: 0.4, color: 0xe86a48, endColor: 0x5a2a20, gain: 0.8, alpha: 0.2, additive: 0.35, drag: 0.8, spin: spread(1) });
    if (random() < 0.4) p.spawn(Sprite.Spark, { x: px, y, z: pz, vx: spread(0.5), vy: 1.1 + random() * 0.7, vz: spread(0.5), life: 0.4, size: 0.05, color: 0xff6a40, gain: 1.8, drag: 1 });
  }

  /** A ship is torn out of space, or falls back into it: a ring of light around a short flash. */
  warp(x: number, y: number, z: number, leaves: boolean): void {
    const p = this.particles;
    p.spawn(Sprite.Glow, { x, y, z, life: 0.22, size: 1.3, endSize: 2.4, color: 0x7ab8ff, gain: 0.8 });
    p.spawn(Sprite.Ring, { x, y: y - 0.4, z, life: 0.4, size: leaves ? 3.4 : 0.6, endSize: leaves ? 0.4 : 4, color: 0x8ac4ff, gain: 0.75 });
    for (let i = this.bursts.some(12); i > 0; i--) {
      const a = random() * TAU;
      const r = 0.7 + random() * 1.4;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const out = leaves ? -3 : 2.6;
      p.spawn(Sprite.Spark, { x: x + cx, y: y + spread(0.5), z: z + cz, vx: cx * out, vz: cz * out, life: 0.24 + random() * 0.2, size: 0.09, color: 0xa8d4ff, gain: 2, drag: 1.5 });
    }
    this.bursts.dust(x, this.field.heightAt(x, z), z, 6, 0.9);
  }

  /** The attack was called off after its shot had left: whatever is still under way does no harm. The rules look after their own shots. */
  recall(attacker: number): void {
    const { flights } = this;
    let kept = 0;
    for (const f of flights) {
      if (f.rule === 0 && f.attacker === attacker && f.start + f.duration > this.now) this.spare.push(f);
      else flights[kept++] = f;
    }
    flights.length = kept;
  }

  /** Whether something is still on its way to this body. */
  inbound(eid: number): boolean {
    for (const f of this.flights) if (f.target === eid && !f.stray) return true;
    return false;
  }

  /** Flights whose shape is a real model, drawn by the entity renderer. */
  forEachThrown(kind: Delivery, draw: (x: number, y: number, z: number, heading: number, progress: number, seed: number, thrower: number, hop: number) => void): void {
    for (const f of this.flights) {
      if (f.look.delivery !== kind || f.rule === 0 || f.hidden) continue;
      draw(f.x, f.y, f.z, Math.atan2(f.tx + f.ox - f.x, f.tz + f.oz - f.z), f.come, f.seed, f.attacker, f.hop);
    }
  }

  // ---- Shots of the rules ----

  /** Whether this shot has been seen to leave. */
  knows(id: number): boolean { return this.ruled.has(id); }

  /**
   * A shot of the rules leaves the gun of `shot`, which is the barrel for its place `index` in the volley. `launched` is the moment of that,
   * `flight` the seconds it will take; (toX, toZ) is where it goes if there is nobody to follow.
   */
  fire(id: number, shot: AttackShot, index: number, launched: number, flight: number, toX: number, toZ: number): void {
    this.attackRate++;
    const { look, target, muzzles } = shot;
    const { bodies } = this;
    if (!bodies) return;
    const [wanted, available] = look.muzzles ?? [0, shot.muzzleCount];
    const first = wanted < shot.muzzleCount ? wanted : 0;
    const barrels = Math.max(1, Math.min(available, shot.muzzleCount - first));
    const glaive = look.delivery === 'glaive';
    const barrel = first + ((look.alternate ? shot.count + index : glaive ? 0 : index) % barrels);
    const x = muzzles[barrel * 3];
    const y = muzzles[barrel * 3 + 1];
    const z = muzzles[barrel * 3 + 2];
    let at = this.aim;
    if (target > 0 && bodies.height[target] > 0) at = this.surface(target, x, z, 0.5, 0.45);
    else { at.x = toX; at.z = toZ; at.y = shot.airborne ? shot.y : this.bursts.groundAt(toX, toZ) + 0.3; }
    const distance = Math.max(0.05, Math.hypot(at.x - x, at.y - y, at.z - z));
    const f = this.flight(look, shot.attacker, target, x, y, z, at, launched, flight, shot.damage);
    f.rule = id;
    f.hidden = shot.veiled;
    f.turned = look.path ? 0 : 1;
    // Away from the body, to the side on which its tube is
    const across = (f.tx - x) * (z - shot.z) - (f.tz - z) * (x - shot.x);
    f.side = Math.abs(across) > 0.05 ? Math.sign(across) : index % 2 === 0 ? 1 : -1;
    f.hop = glaive ? index : 0;
    f.arc = f.hop > 0 ? 0.22 + distance * 0.12 : (look.arc ?? 0) * distance * (look.delivery === 'missile' ? 0.6 + random() * 0.8 : 1);
    this.ruled.set(id, f);
    if (shot.veiled) return;
    if (f.hop > 0) {
      // Off the body it has cut and on to the next: a tongue of light shows which way, in front of whoever stands between
      const reach = Math.min(1, 0.95 / distance);
      const over = 0.45;
      this.particles.spawn(Sprite.Tongue, {
        x, y: y + over * 0.83, z: z + over * 0.56, toX: x + (f.tx + f.ox - x) * reach, toY: y + (f.ty + f.oy - y) * reach + over * 0.83, toZ: z + (f.tz + f.oz - z) * reach + over * 0.56,
        life: 0.12, size: look.size * 0.85, color: look.color, gain: 0.75 * GLAIVE_SHRINKS ** f.hop,
      });
      return;
    }
    this.muzzle(look, x, y, z, (f.tx + f.ox - x) / distance, (f.ty + f.oy - y) / distance, (f.tz + f.oz - z) / distance, 0, index, shot.slender);
    // These two are drawn by the graphics card from here to there
    const span = Math.max(0.03, flight);
    if (look.delivery === 'streak') this.streak(look, x, y, z, f.tx + f.ox, f.ty + f.oy, f.tz + f.oz, span, 0, shot.slender);
    else if (look.delivery === 'laser') this.beams(look, barrel, x, y, z, f.tx + f.ox, f.ty + f.oy, f.tz + f.oz, span);
  }

  /** One frame of a shot of the rules: whom it follows, 0..1 how far it has come, `alpha` how far this frame is from the tick before to the last one. */
  guide(id: number, target: number, toX: number, toZ: number, come: number, alpha: number, hidden: boolean): void {
    const f = this.ruled.get(id);
    const { bodies } = this;
    if (!f || !bodies) return;
    f.heard = this.frame;
    if (target > 0 && bodies.height[target] > 0) { f.tx = bodies.x[target]; f.ty = bodies.y[target]; f.tz = bodies.z[target]; } else if (f.target > 0) {
      // Its target is gone: on to the spot where that was
      f.target = 0;
      f.tx = toX; f.tz = toZ;
    }
    if (come !== f.come) { f.before = f.come; f.come = Math.max(f.come, Math.min(1, come)); }
    const { path } = f.look;
    if (path) f.turned = Math.max(0, Math.min(1, (this.now - f.start) / path.turns));
    const t = f.before + (f.come - f.before) * alpha;
    if (f.hidden && !hidden) this.appear(f, t);
    f.hidden = hidden;
    if (!hidden) { this.fly(f, t); return; }
    this.place(f, t, f.turned);
    f.px = f.x; f.py = f.y; f.pz = f.z;
    f.threaded = t; f.bent = f.turned; f.trailed = 0;
  }

  /** A streak or beam out of the dark was not drawn at the gun: it begins where it comes into sight, for the rest of its way. */
  private appear(f: Flight, t: number): void {
    const { look } = f;
    if (look.delivery !== 'streak' && look.delivery !== 'laser') return;
    this.place(f, t, f.turned);
    const left = Math.max(0.03, f.duration * (1 - t));
    if (look.delivery === 'streak') this.streak(look, f.x, f.y, f.z, f.tx + f.ox, f.ty + f.oy, f.tz + f.oz, left, 0);
    else this.beams(look, 0, f.x, f.y, f.z, f.tx + f.ox, f.ty + f.oy, f.tz + f.oz, left);
  }

  /** After the last shot of a frame: those that the rules no longer know have arrived. */
  settle(): void {
    if (this.ruled.size > 0) {
      const { flights } = this;
      let kept = 0;
      for (let i = 0; i < flights.length; i++) {
        const f = flights[i];
        if (f.rule === 0 || f.heard === this.frame) { flights[kept++] = f; continue; }
        this.ruled.delete(f.rule);
        if (!f.hidden) this.arrive(f);
        this.spare.push(f);
      }
      flights.length = kept;
    }
    this.frame++;
  }

  update(): void {
    const { now } = this;
    const dt = Math.max(0, Math.min(0.25, now - this.lastUpdate));
    this.lastUpdate = now;
    this.attackRate *= Math.exp(-dt);
    this.crowd.fade(dt);
    this.bursts.density = this.quality * Math.max(0.2, Math.min(1, BUSY / Math.max(1, this.attackRate)));
    const { bodies } = this;
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      if (now < f.start || f.rule > 0) continue;
      if (f.target > 0 && bodies && bodies.height[f.target] > 0) { f.tx = bodies.x[f.target]; f.ty = bodies.y[f.target]; f.tz = bodies.z[f.target]; }
      const t = (now - f.start) / f.duration;
      if (t < 1) { this.fly(f, t); continue; }
      this.arrive(f);
      const last = this.flights.pop()!;
      if (last !== f) this.flights[i] = last;
      this.spare.push(f);
    }
    this.bursts.drawMarks();
  }

  private fly(f: Flight, t: number): void {
    const { look } = f;
    if (look.delivery === 'streak' || look.delivery === 'laser' || look.delivery === 'lash' || look.delivery === 'flame' || look.delivery === 'spines') return;
    const p = this.particles;
    const o = p.sheet;
    const beforeX = f.x;
    const beforeY = f.y;
    const beforeZ = f.z;
    this.place(f, t, f.turned);
    let vx = f.x - beforeX;
    let vy = f.y - beforeY;
    let vz = f.z - beforeZ;
    const moved = Math.hypot(vx, vy, vz);
    let step = moved;
    if (step < 1e-4) {
      vx = f.tx + f.ox - f.fx; vy = f.ty + f.oy - f.fy + f.arc * 3; vz = f.tz + f.oz - f.fz;
      step = Math.max(1e-4, Math.hypot(vx, vy, vz));
    }
    const ux = vx / step;
    const uy = vy / step;
    const uz = vz / step;
    const { x, y, z } = f;
    const { size, color } = look;
    // Particles are moved, not spawned anew: a body that is one thing from muzzle to target
    if (f.body < 0) { f.body = p.spawn(Sprite.Glow, HIDDEN); f.glow = p.spawn(Sprite.Glow, HIDDEN); }
    const speed = 8;
    switch (look.delivery) {
      case 'missile': {
        p.draft();
        o.x = x; o.y = y; o.z = z; o.vx = ux * speed; o.vy = uy * speed; o.vz = uz * speed; o.life = 0.05; o.size = size * 0.9; o.color = 0xd8d4cc;
        o.additive = 0; o.gravity = 0;
        p.move(f.body, Sprite.Drop);
        // What is dropped or thrown first lights its engine only when it has turned
        const lit = look.path ? Math.max(0, Math.min(1, (f.turned - 0.6) / 0.3)) : 1;
        const tail = (0.38 + size * 1.6 + Math.sin(this.now * 90 + f.seed * 9) * 0.06) * lit;
        p.draft();
        o.x = x - ux * size * 0.6; o.y = y - uy * size * 0.6; o.z = z - uz * size * 0.6; o.toX = x - ux * tail; o.toY = y - uy * tail; o.toZ = z - uz * tail;
        o.life = 0.05; o.size = size * 1.7 * lit; o.color = color; o.gain = 2.8;
        p.move(f.glow, Sprite.Tongue);
        break;
      }
      case 'grenade':
        p.draft();
        o.x = x; o.y = y; o.z = z; o.vx = ux * 5; o.vy = uy * 5; o.vz = uz * 5; o.life = 0.05; o.size = size; o.color = 0x6a6258; o.additive = 0;
        p.move(f.body, Sprite.Drop);
        p.draft();
        o.x = x - ux * 0.6; o.y = y - uy * 0.6; o.z = z - uz * 0.6; o.toX = x; o.toY = y; o.toZ = z; o.life = 1; o.flight = 0.001; o.length = 0.6;
        o.delay = -0.001; o.size = size * 1.2; o.color = color; o.gain = 2.2;
        p.move(f.glow, Sprite.Tracer);
        break;
      case 'glaive':
        // The blade itself is a model; this is the blur of its edge and the venom it glows with
        p.draft();
        o.x = x; o.y = y; o.z = z; o.life = 0.2; o.size = size * 2.9 * GLAIVE_SHRINKS ** f.hop; o.color = color; o.gain = 0.32; o.alpha = 0.5;
        p.move(f.body, Sprite.Ring);
        p.draft();
        o.x = x; o.y = y; o.z = z; o.life = 0.2; o.size = size * 3.6 * GLAIVE_SHRINKS ** f.hop; o.color = color; o.gain = 0.28;
        p.move(f.glow, Sprite.Glow);
        break;
      case 'barb': {
        const long = size * 3.4;
        p.draft();
        o.x = x - ux * long * 0.4; o.y = y - uy * long * 0.4; o.z = z - uz * long * 0.4; o.toX = x + ux * long * 0.6; o.toY = y + uy * long * 0.6;
        o.toZ = z + uz * long * 0.6; o.life = 0.2; o.size = size; o.endSize = 0.015; o.color = 0xb89a74; o.endColor = 0xf4e8cc; o.gain = 1.2; o.additive = 0;
        p.move(f.body, Sprite.Cord);
        p.draft();
        o.x = x - ux * 0.2; o.y = y - uy * 0.2; o.z = z - uz * 0.2; o.life = 0.2; o.size = size * 3.6; o.color = color; o.gain = 0.8;
        p.move(f.glow, Sprite.Glow);
        break;
      }
      case 'brood':
        // The body is a model; a short strand of slime tears off behind it
        p.link(Sprite.Cord, x - ux * 0.12, y - uy * 0.12, z - uz * 0.12, x - ux * 0.42, y - uy * 0.42, z - uz * 0.42, 0.055, 0x5a141e, 1, 1, 0, 0.01, 0x7a1c2a);
        break;
      default: {
        // Wobbles as it flies
        const wobble = 1 + Math.sin(this.now * 40 + f.seed * 20) * 0.12;
        p.draft();
        o.x = x; o.y = y; o.z = z; o.vx = ux * speed; o.vy = uy * speed; o.vz = uz * speed; o.life = 0.05; o.size = size * 1.35 * wobble; o.color = color;
        o.gain = 0.95; o.additive = 0.1;
        p.move(f.body, Sprite.Drop);
        p.draft();
        o.x = x; o.y = y; o.z = z; o.life = 0.2; o.size = size * 4; o.color = color; o.gain = 0.75;
        p.move(f.glow, Sprite.Glow);
      }
    }
    this.trail(f, t, beforeX, beforeY, beforeZ, ux, uy, uz, moved);
  }

  /** Puts a shot where it is after the share `t` of its way. */
  private place(f: Flight, t: number, turned: number): void {
    const { path } = f.look;
    const weave = f.look.delivery === 'missile' ? Math.sin(t * Math.PI) * 0.12 : 0;
    const turn = t * 9 + f.seed * TAU;
    const dx = f.tx + f.ox - f.fx;
    const dz = f.tz + f.oz - f.fz;
    f.x = f.fx + dx * t + Math.cos(turn) * weave;
    f.y = f.fy + (f.ty + f.oy - f.fy) * t + Math.sin(t * Math.PI) * f.arc + Math.sin(turn) * weave;
    f.z = f.fz + dz * t;
    if (!path || f.rule === 0) return;
    // Thrown out of its tube first; from there it goes straight for the target
    const off = turned * (2 - turned) * (1 - t);
    const aside = (path.aside * f.side * off) / Math.max(0.01, Math.hypot(dx, dz));
    f.x -= dz * aside;
    f.y += path.lift * off;
    f.z += dx * aside;
  }

  /** Smoke along the curve itself up to `t`, in pieces short enough to look round, however far apart the frames are. It leaves the shot at `t`. */
  private thread(f: Flight, t: number, turned: number): void {
    const p = this.particles;
    const missile = f.look.delivery === 'missile';
    const { size } = f.look;
    const piece = 0.14 / Math.max(0.35, this.bursts.density);
    this.place(f, t, turned);
    const pieces = Math.min(8, Math.round(Math.hypot(f.x - f.px, f.y - f.py, f.z - f.pz) / piece));
    if (pieces === 0) return;
    const from = f.threaded;
    const room = this.crowd.room(f.x, f.z);
    const { bent } = f;
    for (let i = 1; i <= pieces; i++) {
      this.place(f, from + ((t - from) * i) / pieces, bent + ((turned - bent) * i) / pieces);
      const o = p.draft();
      o.x = f.px; o.y = f.py; o.z = f.pz; o.toX = f.x; o.toY = f.y; o.toZ = f.z; o.life = missile ? 0.5 : 0.28; o.size = size * 0.6;
      o.endSize = size * (missile ? 2.4 : 1.6); o.color = 0xa8a298; o.gain = 0.45; o.alpha = (missile ? 0.34 : 0.24) * room; o.additive = 0;
      // The older end of it is wider already
      o.delay = -(1 - i / pieces) * Math.min(0.05, (t - from) * f.duration);
      p.emit(Sprite.Beam);
      f.px = f.x; f.py = f.y; f.pz = f.z;
    }
    f.threaded = t;
    f.bent = turned;
  }

  /** Laid down by distance, so that it looks the same at any frame rate. */
  private trail(f: Flight, t: number, x: number, y: number, z: number, ux: number, uy: number, uz: number, step: number): void {
    const p = this.particles;
    const o = p.sheet;
    const { look } = f;
    if (look.delivery === 'missile' || look.delivery === 'grenade') { this.thread(f, t, f.turned); return; }
    if (look.delivery === 'barb' && step > 0 && step < 4) {
      p.draft();
      o.x = x; o.y = y; o.z = z; o.toX = f.x; o.toY = f.y; o.toZ = f.z; o.life = 0.05; o.size = look.size * 1.3; o.endSize = 0.03; o.color = look.color;
      o.gain = 1; o.alpha = 0.8; o.additive = 0.5;
      p.emit(Sprite.Beam);
    }
    f.trailed += Math.min(step, 2);
    // A thrown body is to be seen itself
    if (look.delivery === 'brood') return;
    const spacing = (look.delivery === 'glaive' ? 0.3 : 0.24) / Math.max(0.35, this.bursts.density);
    const { size } = look;
    while (f.trailed >= spacing) {
      f.trailed -= spacing;
      p.draft();
      o.x = f.x - ux * f.trailed + spread(0.05); o.y = f.y - uy * f.trailed; o.z = f.z - uz * f.trailed + spread(0.05); o.vx = ux * 3 + spread(0.5);
      o.vy = uy * 3 + spread(0.5); o.vz = uz * 3 + spread(0.5); o.life = 0.2 + random() * 0.14; o.size = size * (0.25 + random() * 0.25); o.endSize = 0.02;
      o.color = look.color; o.gain = 0.85; o.additive = 0.1; o.gravity = 8;
      p.emit(Sprite.Drop);
    }
  }

  private arrive(f: Flight): void {
    const p = this.particles;
    if (f.look.delivery === 'missile' || f.look.delivery === 'grenade') this.thread(f, 1, 1);
    if (f.body >= 0) { p.respawn(f.body, Sprite.Glow, HIDDEN); p.respawn(f.glow, Sprite.Glow, HIDDEN); }
    const x = f.tx + f.ox;
    const y = f.ty + f.oy;
    const z = f.tz + f.oz;
    if (f.stray) {
      const floor = this.bursts.groundAt(x, z);
      if (y - floor > 1) return;
      this.bursts.dirt(x, z, 4, 2.2);
      this.bursts.puff(0x9a8a70, x, floor + 0.08, z, 0.2, 0.42);
      return;
    }
    const slope = f.arc > 0 ? -f.arc * 2 : 0;
    this.hop = f.hop;
    this.land(f.look, f.attacker, f.target, x, y, z, x - f.fx, y - f.fy + slope, z - f.fz, f.damage);
  }

  /** The end of every shot and blow: what the weapon does there, what the body sheds, and the flash on it. */
  private land(look: WeaponLook, attacker: number, target: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, damage: number): void {
    const { bodies, bursts, particles: p } = this;
    const before = this.squeeze(x, z, look.blast * look.blast * 3 + 0.06 + look.weight * (look.mark ? 0.7 : 0.3));
    const length = Math.max(0.01, Math.hypot(dx, dy, dz));
    const ux = dx / length;
    const uy = dy / length;
    const uz = dz / length;
    if (bodies && target > 0) {
      bodies.struck(target, damage, look.tint, x, y, z);
      // Straight towards the camera: the same place on the screen, but in front of the body instead of inside it
      const front = 0.1 + bodies.radius[target] * 0.7;
      y += front * 0.83;
      z += front * 0.56;
    }
    const at = this.aim;
    at.x = x; at.y = y; at.z = z;
    const organic = look.tint === Tint.Acid;
    if (look.delivery === 'glaive') this.bite(look, x, y, z, ux, uz, target > 0 && bodies ? bodies.radius[target] : 0.4);
    else if (look.solid) {
      // A needle has no fire: it splinters, and a wet flash says where
      p.spawn(Sprite.Star, { x: x - ux * 0.05, y, z: z - uz * 0.05, life: 0.09, size: 0.34 + look.weight * 0.6, color: look.color, gain: 1.5 });
      bursts.spray(look.color, x, y, z, ux, uy, uz, 2 + look.weight * 6, 0.05, bursts.groundAt(x, z), 0.2);
    } else if (look.blast > 0) bursts.explosion(at, look.blast, organic || look.tint === Tint.Cold || look.mark === 'plasma' || look.mark === 'spore', look.color, ux, uz);
    else if (look.delivery === 'streak') {
      p.spawn(Sprite.Star, { x: x - ux * 0.05, y, z: z - uz * 0.05, life: 0.07, size: 0.24 + look.weight * 0.55, color: look.color, gain: 1.9 });
    } else if (look.delivery === 'laser') {
      p.spawn(Sprite.Star, { x, y, z, life: 0.1, size: 0.6, color: look.color, gain: 2 });
      bursts.sparks(at, 1.5, look.color, 2.4);
    } else if (look.delivery === 'flame' && random() < 0.5 + bursts.density) {
      for (let i = Math.max(1, bursts.some(3)); i > 0; i--) p.spawn(Sprite.Flame, { x: x + spread(0.15), y, z: z + spread(0.15), vx: ux * 0.8, vy: 0.9 + random() * 0.6, vz: uz * 0.8, life: 0.35 + random() * 0.3, delay: random() * 0.12, size: 0.42, endSize: 0.14, color: 0xffa030, endColor: 0xb02606, gain: 1.4, additive: 0.65, spin: spread(2) });
    }
    if (look.mark) bursts.strikeMark(look, x, y, z, ux, uz, look.weight);
    if (look.mark === 'spore' && bodies && target > 0) bursts.stain(look.color, x, y, z, bodies.velocityX[target], bodies.velocityZ[target], Math.min(0.42, bodies.radius[target] * 0.5));
    if (!bodies) { p.room = before; return; }
    if (target > 0 && bodies.height[target] > 0) {
      const body = bodies.substance(target);
      // A small body gives way more easily than a big one
      const size = bodies.radius[target];
      const power = Math.min(1, look.weight * (size < 0.45 ? 1.15 : size > 0.9 ? 0.85 : 1));
      if (look.delivery !== 'flame' || body.matter === Matter.Flesh) bursts.wound(body, x, y, z, ux, uy, uz, look.delivery === 'flame' ? power * 0.4 : power, size);
    }
    if (look.splash && look.delivery !== 'flame' && look.swing !== 'sweep') {
      const count = bodies.near(x, z, look.splash, attacker, target);
      for (let i = 0; i < Math.min(count, 8); i++) {
        const eid = bodies.found[i];
        if (bodies.airborne(eid) !== (target > 0 && bodies.airborne(target))) continue;
        const from = this.surface(eid, x, z, 0.2, 0.4);
        bursts.wound(bodies.substance(eid), from.x, from.y, from.z, bodies.x[eid] - x, 0, bodies.z[eid] - z, look.weight * 0.35, bodies.radius[eid]);
        bodies.struck(eid, damage * 0.4, look.tint, from.x, from.y, from.z);
      }
    }
    p.room = before;
  }

  /** A glaive cuts through the body: two bright strokes across it, a flash of its own light and what it tears loose. Weaker from body to body, like its damage. */
  private bite(look: WeaponLook, x: number, y: number, z: number, ux: number, uz: number, radius: number): void {
    const { bursts, particles: p } = this;
    const power = GLAIVE_SHRINKS ** this.hop;
    const size = (0.42 + Math.min(0.4, radius * 0.4)) * power;
    p.spawn(Sprite.Glow, { x, y, z, life: 0.15, size: size * 1.3, endSize: size * 0.6, color: look.color, gain: 0.7 * power });
    p.spawn(Sprite.Star, { x, y, z, life: 0.08, size: size * 1.1, color: 0xf0ffc0, gain: 1.4 * power });
    p.spawn(Sprite.Cuts, { x, y, z, life: 0.17, size, endSize: size * 1.2, angle: random() * TAU, strokes: 2, color: 0xe4ff9a, gain: 1.7, alpha: 1 });
    bursts.spray(look.color, x, y, z, ux, 0, uz, 7 * power, 0.07, bursts.groundAt(x, z), 0.5);
  }

  // ---- The rest ----

  dust(x: number, y: number, z: number, count: number, size: number, delay = 0, color = 0x8a7d6a): void { this.bursts.dust(x, y, z, count, size, delay, color); }

  explosion(at: Point3, scale: number, organic = false, color = organic ? 0x9dff3a : 0xffa040): void { this.bursts.explosion(at, scale, organic, color); }

  debris(at: Point3, count: number, scale: number, color: number, wet: boolean): void { this.bursts.debris(at, count, scale, color, wet); }

  scorch(x: number, z: number, radius: number, life = 12): void { this.bursts.scorch(x, z, radius, life); }

  splat(x: number, z: number, radius: number, color: number, life = 9): void { this.bursts.splat(x, z, radius, color, life); }

  order(x: number, z: number, color: number): void { this.bursts.order(x, z, color); }

  /** A heavy foot comes down. */
  footfall(x: number, z: number, size: number): void {
    const y = this.bursts.groundAt(x, z);
    for (let i = this.bursts.some(3); i > 0; i--) {
      const a = random() * TAU;
      this.particles.spawn(Sprite.Smoke, { x: x + Math.cos(a) * size * 0.4, y: y + 0.06, z: z + Math.sin(a) * size * 0.4, vx: Math.cos(a) * 0.9, vy: 0.2, vz: Math.sin(a) * 0.9, life: 0.45 + random() * 0.25, size: size * 0.4, endSize: size * 1.3, color: 0x8a7d6a, alpha: 0.26, additive: 0, drag: 3, spin: spread(1) });
    }
  }

  /** Supply pod from orbit: a burning streak, then an impact when it lands. */
  dropPod(x: number, z: number, delay: number): void {
    const y = this.field.heightAt(x, z);
    const speed = 26;
    for (let i = 0; i < 3; i++) {
      this.particles.spawn(i === 0 ? Sprite.Glow : Sprite.Flame, {
        x, y: y + speed * delay + i * 0.5, z, vy: -speed, life: delay, size: 0.6 - i * 0.12, endSize: 0.45 - i * 0.12, color: i === 0 ? 0xffe0a8 : 0xff8c34, gain: 0.95,
      });
    }
    this.particles.spawn(Sprite.Ring, { x, y: y + 0.1, z, life: 0.4, delay, size: 0.4, endSize: 2, color: 0xffc070, gain: 0.7, alpha: 0.35 });
    this.bursts.sparks({ x, y: y + 0.2, z }, 12, 0xffb050, 3.5, delay);
    this.dust(x, y, z, 10, 1.3, delay);
    this.scorch(x, z, 0.8, 8);
  }

  unitDeath(x: number, y: number, z: number, size: number, faction: number, unitType: number, body: Substance | null = null): void {
    const before = this.squeeze(x, z, unitType === UnitType.Baneling ? 4 : size * size * (faction === Faction.Terran ? 4 : 2));
    this.dies(x, y, z, size, faction, unitType, body);
    this.particles.room = before;
  }

  private dies(x: number, y: number, z: number, size: number, faction: number, unitType: number, body: Substance | null): void {
    const at = { x, y: y + size * 0.5, z };
    const onGround = y - this.field.heightAt(x, z) < 1;
    const terran = faction === Faction.Terran;
    if (unitType === UnitType.Baneling) { this.acidBurst(x, y, z, onGround); return; }
    if (terran) {
      const machine = body ? body.matter === Matter.Steel : size > 0.42 && unitType !== UnitType.Marauder;
      if (machine) {
        this.explosion(at, size * 1.15);
        this.debris(at, 12, size, 0x4a525c, false);
        if (onGround) this.scorch(x, z, size * 1.3, 18);
      } else {
        this.debris(at, 7, 0.4, 0x5a1410, true);
        this.debris(at, 3, 0.35, 0x5a6a86, false);
        this.bursts.sparks(at, 5, 0xffb060, 2.5);
        this.bursts.gore(x, z, 0.36, 0x6a1210, 9);
      }
    } else {
      const wet = body?.wet ?? 0x7a1c2c;
      this.debris(at, Math.round(7 + size * 9), size, wet, true);
      this.debris(at, Math.round(3 + size * 4), size, body?.chips ?? 0x5a2a20, false);
      for (let i = this.bursts.some(3); i > 0; i--) {
        this.particles.spawn(Sprite.Smoke, { ...at, vx: spread(1), vy: random(), vz: spread(1), life: 0.4, size: size * 0.6, endSize: size * 1.8, color: body?.mist ?? 0x450f1c, alpha: 0.5, additive: 0, drag: 3 });
      }
      if (onGround) this.bursts.gore(x, z, size, wet, 11);
    }
  }

  /** The ground below a structure that is lost. */
  ruinMark(x: number, z: number, size: number, stuff: Stuff): void {
    if (stuff === Stuff.Steel) this.scorch(x, z, size * 1.45, 40);
    else if (stuff === Stuff.Growth) this.splat(x, z, size * 1.2, 0x3a0c14, 26);
  }

  /** A wall gives way: fire and sparks, or a hide that tears. (dx, dz) points outwards. */
  seamBreaks(at: Point3, size: number, stuff: Stuff, dx: number, dz: number): void {
    const b = this.bursts;
    const floor = b.groundAt(at.x, at.z);
    const length = Math.hypot(dx, dz) || 1;
    if (stuff === Stuff.Steel) {
      this.explosion(at, 0.3 + size * 0.24);
      b.sparks(at, 7, 0xffc070, 3.4);
      b.chips(0x5a6068, at.x, at.y, at.z, -dx / length * 2, -dz / length * 2, 5, 0.1, floor);
    } else if (stuff === Stuff.Growth) {
      b.spray(0x7a1420, at.x, at.y, at.z, dx / length, 0.5, dz / length, Math.round(8 + size * 5), 0.17, floor, 1);
      b.spray(0x9a3020, at.x, at.y, at.z, dx / length, 0.9, dz / length, 5, 0.12, floor, 1);
      this.particles.spawn(Sprite.Smoke, { x: at.x, y: at.y, z: at.z, vx: dx / length, vy: 0.5, vz: dz / length, life: 0.45, size: 0.3 + size * 0.2, endSize: 0.8 + size * 0.6, color: 0x5a1a1c, alpha: 0.4, additive: 0, drag: 3, spin: spread(1) });
    } else {
      b.chips(0x6e675c, at.x, at.y, at.z, -dx / length * 2, -dz / length * 2, 8, 0.14, floor);
      this.dust(at.x, at.y, at.z, 3, 0.7);
    }
  }

  /** The weight of the wreck reaches the ground: the largest blast, then a skirt of dust that runs outwards. */
  ruinFalls(at: Point3, size: number, stuff: Stuff, floor: number): void {
    const b = this.bursts;
    if (stuff === Stuff.Steel) {
      this.explosion(at, 0.3 + size * 0.3);
      this.debris(at, Math.round(8 + size * 7), 0.4 + size * 0.3, 0x5a6068, false);
      this.debris(at, Math.round(3 + size * 4), 0.3 + size * 0.2, 0x2a2826, false);
    } else if (stuff === Stuff.Growth) {
      this.debris(at, Math.round(12 + size * 12), 0.3 + size * 0.3, 0x64101a, true);
      this.debris(at, Math.round(4 + size * 5), 0.3 + size * 0.3, 0x4a2430, false);
      for (let i = b.some(3 + size * 3); i > 0; i--) {
        const a = random() * TAU;
        this.particles.spawn(Sprite.Smoke, { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * size * 1.5, vy: 0.4 + random() * 1.4, vz: Math.sin(a) * size * 1.5, life: 0.5 + random() * 0.35, size: size * 0.5, endSize: size * 1.2, color: 0x40141a, alpha: 0.3, additive: 0, drag: 2.6, spin: spread(1.5) });
      }
    } else this.debris(at, Math.round(8 + size * 6), size, 0x6e675c, false);
    const color = stuff === Stuff.Growth ? 0x4a3430 : 0x8a7d6a;
    for (let i = b.some(6 + size * 7); i > 0; i--) {
      const a = random() * TAU;
      const s = size * (1.3 + random() * 0.9);
      this.particles.spawn(Sprite.Smoke, {
        x: at.x + Math.cos(a) * size * 0.6, y: floor + 0.15, z: at.z + Math.sin(a) * size * 0.6, vx: Math.cos(a) * s, vy: 0.25 + random() * 0.5, vz: Math.sin(a) * s,
        life: 0.8 + random() * 0.6, delay: random() * 0.08, size: 0.3 + size * 0.25, endSize: 0.8 + size * 0.7, color, alpha: 0.34, additive: 0, drag: 2.4, spin: spread(1),
      });
    }
  }

  /** What burns on where a structure stood; `u` runs from 0 to 1 until it is out. */
  smoulder(x: number, floor: number, z: number, size: number, stuff: Stuff, u: number, dt: number): void {
    if (stuff === Stuff.Rock || random() > dt * (4 + size * 5) * (1 - u) * (1 - u) * (0.4 + this.bursts.density)) return;
    const o = { x: x + spread(size * 0.6), y: floor + 0.1, z: z + spread(size * 0.6) };
    if (stuff === Stuff.Growth) { this.bursts.fumes(0x7a5040, o.x, o.y, o.z, 1); return; }
    if (random() < 0.6 - u) this.particles.spawn(Sprite.Flame, { ...o, vy: 0.9, life: 0.5, size: 0.4, endSize: 0.7, color: 0xffb040, endColor: 0xb02c08, gain: 1.6, additive: 0.7 });
    this.particles.spawn(Sprite.Smoke, { ...o, y: o.y + 0.4, vx: 0.35, vy: 1.1, life: 1.7, size: 0.4 + size * 0.1, endSize: 1.1 + size * 0.3, color: 0x24211f, alpha: 0.32, additive: 0, spin: spread(0.7) });
  }

  /** Smoke from a chimney: a breath of it while the works rest, a thick column while they run. Dark unless `color` is given: thinner steam or gas. */
  chimney(x: number, y: number, z: number, busy: number, dt: number, color?: number): void {
    if (random() > dt * (1.6 + busy * 9.5) * (0.35 + this.bursts.density * 0.65)) return;
    this.particles.spawn(Sprite.Smoke, {
      x, y, z, vx: 0.25 + spread(0.14), vy: 0.75 + busy * 0.45 + random() * 0.25, vz: spread(0.14), life: 1.2 + busy * 0.5 + random() * 0.4,
      size: 0.17 + busy * 0.1, endSize: 0.55 + busy * 0.55, color: color ?? (busy > 0.5 ? 0x6a645c : 0x9a948a), gain: 0.75, alpha: (0.2 + busy * 0.3) * (color === undefined ? 1 : 0.42), additive: 0, drag: 0.35, spin: spread(0.8),
    });
  }

  /** Troops go in or out: light falls from the bay to the ground, and the engines blow the dust aside. From above, that shows more than the doors. */
  loadingBay(x: number, y: number, z: number, ground: number, open: number, dt: number): void {
    const p = this.particles;
    p.spawn(Sprite.Beam, { x, y: y - 0.1, z: z + 0.1, toX: x, toY: ground + 0.05, toZ: z + 0.1, life: 0.025, size: 0.6 * open, color: 0x9ad0f0, gain: 0.14, alpha: 0.2 * open });
    p.spawn(Sprite.Pool, { x, y: ground + 0.06, z, life: 0.025, size: 1.9, color: 0x9ad4ff, gain: 0.3 * open });
    if (random() > dt * 22 * open * (0.4 + this.bursts.density * 0.6)) return;
    const a = random() * TAU;
    p.spawn(Sprite.Smoke, { x: x + Math.cos(a) * 0.5, y: ground + 0.12, z: z + Math.sin(a) * 0.5, vx: Math.cos(a) * 1.7, vy: 0.2, vz: Math.sin(a) * 1.7, life: 0.55 + random() * 0.25, size: 0.3, endSize: 1, color: 0x9a8d78, alpha: 0.42, additive: 0, drag: 2.4, spin: spread(1.2) });
  }

  /** A welder at work inside a structure. */
  weld(at: Point3, busy: number, dt: number): void {
    if (random() > dt * busy * 5) return;
    this.particles.spawn(Sprite.Glow, { x: at.x, y: at.y, z: at.z, life: 0.07, size: 0.17, endSize: 0.09, color: 0xbfe0ff, gain: 0.7 });
    this.bursts.sparks(at, 3, 0xffd090, 1.7);
  }

  /** A Baneling goes off: a wave of acid that climbs, falls and stays. */
  private acidBurst(x: number, y: number, z: number, onGround: boolean): void {
    const p = this.particles;
    const at = { x, y: y + 0.3, z };
    const floor = this.bursts.groundAt(x, z);
    p.spawn(Sprite.Glow, { x, y: at.y, z, life: 0.06, size: 1.15, endSize: 0.9, color: 0xb8f050, gain: 0.95 });
    p.spawn(Sprite.Pool, { x, y: floor + 0.06, z, life: 0.26, size: 3.6, color: 0x8ae030, gain: 0.22 });
    p.spawn(Sprite.Ring, { x, y: floor + 0.08, z, life: 0.34, size: 0.6, endSize: 4.6, color: 0x98e040, gain: 0.7, alpha: 0.4 });
    for (let i = Math.max(8, this.bursts.some(26)); i > 0; i--) {
      // A crown of ropes thrown outwards
      const a = random() * TAU;
      const s = 2 + random() * 3.4;
      p.spawn(Sprite.Drop, { x, y: at.y, z, vx: Math.cos(a) * s, vy: 2 + random() * 3.4, vz: Math.sin(a) * s, life: 0.45 + random() * 0.35, size: 0.12 + random() * 0.16, endSize: 0.05, color: 0x9ee02c, gain: 0.95, additive: 0.1, gravity: 13, drag: 0.6, floor });
    }
    for (let i = Math.max(4, this.bursts.some(9)); i > 0; i--) {
      const a = random() * TAU;
      p.spawn(Sprite.Smoke, { x: x + Math.cos(a) * 0.5, y: at.y, z: z + Math.sin(a) * 0.5, vx: Math.cos(a) * 3.4, vy: 0.3 + random() * 0.9, vz: Math.sin(a) * 3.4, life: 0.35 + random() * 0.25, size: 0.35, endSize: 1, color: 0x587f1e, gain: 0.75, alpha: 0.3, additive: 0.1, drag: 3, spin: spread(2) });
    }
    this.bursts.chips(0x5a6a24, x, at.y, z, 0, 0, 6, 0.09, floor);
    if (this.bodies) {
      const { bodies } = this;
      for (let i = bodies.near(x, z, ACID_REACH, 0, -1) - 1; i >= 0; i--) {
        const eid = bodies.found[i];
        const { matter, chips } = bodies.substance(eid);
        if (matter === Matter.Flesh || matter === Matter.Growth || matter === Matter.Rock || bodies.airborne(eid) === onGround) continue;
        const on = this.surface(eid, x, z, 0.2, 0.4);
        bodies.struck(eid, 25, Tint.Acid, on.x, on.y, on.z);
        // It eats into the plates
        this.bursts.fumes(0x9cc850, on.x, on.y + 0.15, on.z, 1);
        if (random() < 0.5) this.bursts.chips(chips, on.x, on.y + 0.2, on.z, bodies.x[eid] - x, bodies.z[eid] - z, 2, 0.05, floor);
      }
    }
    if (!onGround) return;
    this.splat(x, z, 1.55, 0x42680f, 8);
    for (let i = 0; i < 5; i++) {
      const a = random() * TAU;
      const r = 1.1 + random() * 0.9;
      this.splat(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.22 + random() * 0.26, 0x42680f, 6);
      this.bursts.fumes(0xa8e040, x + Math.cos(a) * r * 0.6, floor + 0.1, z + Math.sin(a) * r * 0.6, 2);
    }
  }

  /** Smoke and fire from a damaged Terran structure; call every frame with the time step. Those of the swarm bleed: see Wounds. */
  burning(x: number, y: number, z: number, size: number, severity: number, dt: number): void {
    if (random() > dt * (3 + severity * 12)) return;
    const o = { x: x + spread(size * 0.6), y: y + 0.5 + random() * 0.7, z: z + spread(size * 0.6) };
    this.particles.spawn(Sprite.Flame, { ...o, vy: 1.2, life: 0.55, size: 0.5, endSize: 0.9, color: 0xffb040, endColor: 0xc03008, gain: 2, additive: 0.8 });
    this.particles.spawn(Sprite.Smoke, { ...o, y: o.y + 0.5, vy: 1.3, vx: 0.4, life: 1.9, size: 0.5, endSize: 1.7, color: 0x1e1c1b, alpha: 0.4, additive: 0, spin: spread(0.7) });
  }

  /** An engine coughs as the gun goes off. */
  stackPuff(x: number, y: number, z: number, size: number, delay: number): void {
    for (let i = Math.max(1, this.bursts.some(2)); i > 0; i--) {
      this.particles.spawn(Sprite.Smoke, { x, y, z, vx: spread(0.25), vy: 1 + random() * 0.6, vz: spread(0.25), life: 0.45 + random() * 0.3, delay: delay + i * 0.03, size: size * 0.8, endSize: size * 3, color: 0x8a847a, gain: 0.75, alpha: 0.42, additive: 0, drag: 2.4, spin: spread(1.2) });
    }
  }

  /** Something heavy comes down on the ground. */
  slam(x: number, z: number, size: number, hard: boolean): void {
    this.footfall(x, z, size);
    this.footfall(x, z, size);
    if (hard) this.bursts.dirt(x, z, 7, 2.4);
  }

  exhaust(at: Point3, color: number, size: number): void {
    this.particles.spawn(Sprite.Glow, { ...at, life: 0.14, size, endSize: size * 0.3, color, gain: 1.6, alpha: 0.7 });
  }

  /** A tool in a mineral patch: splinters of crystal fly back to the worker, and a glint at the point. Steel strikes sparks as well. */
  mine(at: Point3, dx: number, dz: number, steel: boolean, dt: number): void {
    const p = this.particles;
    p.still(Sprite.Star, at.x, at.y, at.z, 0.16 + 0.16 * Math.abs(Math.sin(this.now * 47)), 0x9adcff, 1.1, 0.8);
    if (random() < dt * 16) this.bursts.chips(0x58b8ff, at.x, at.y, at.z, dx, dz, 1.4, 0.055, this.bursts.groundAt(at.x, at.z));
    if (steel && random() < dt * 10) this.bursts.sparks(at, 2, 0xffd890, 2);
    if (random() < dt * 5) this.bursts.dust(at.x, at.y - 0.15, at.z, 1, 0.18, 0, 0x7fb4e0);
  }

  spark(at: Point3): void {
    this.particles.spawn(Sprite.Glow, { ...at, life: 0.08, size: 0.4, color: 0xa8d8ff, gain: 3 });
    this.bursts.sparks(at, 3, 0xffd890, 2);
  }
}

const SIDES = [1, -1] as const;
const HIDDEN = { x: 0, y: -50, z: 0, life: 0.001, size: 0, color: 0 } as const;
