import {
  ANTI_ARMOR, BLINDING_CLOUD_RADIUS, CAUSTIC_SPRAY_WARM_UP, EMP_RADIUS, FUNGAL_RADIUS, INTERFERENCE, KD8_RADIUS, MAX_ENTITIES, PARASITIC_BOMB_DURATION, PARASITIC_BOMB_RADIUS, SNIPE_DAMAGE,
  TILE_SIZE, UnitType, YAMATO_DAMAGE,
} from '../../constants';
import {
  armorShredEnd, blindingCloudEndTime, castAbility, castLength, castStage, castStart, castTarget, castX, castY, draggedBy, draggedSince, draggedUntil, faction, fungalEnd, hpCurrent, isAir,
  jammedUntil, jumpTargetX, jumpTargetY, loadedInto, parasiticBombEndTime, posX, posY, unitType,
} from '../../ecs/components';
import { BILE_RADIUS } from '../../data/castTimes';
import { CastStage, inTransit } from '../../ecs/casting';
import type { World } from '../../ecs/world';
import { CommandType } from '../../input/CommandQueue';
import { activeClouds } from '../../systems/CastSystem';
import { followed, inFlight, type Projectile } from '../../systems/Projectiles';
import { Vector3 } from 'three';
import type { TerrainField } from '../world/TerrainField';
import { BILE_THROW, CHARGE_THROW } from './attackTiming';
import { type Bursts, spread, type Point3 } from './Bursts';
import type { Bodies, CombatEffects } from './CombatEffects';
import { CLOUD_RIM, Decal, type GroundDecals } from './GroundDecals';
import type { GroundLines } from './GroundLines';
import { Sprite, type Particles } from './Particles';
import { SPELL_LOOKS } from './weapons';

/** What the spells need from whoever draws the bodies. */
export interface Casters extends Bodies {
  readonly drawn: Uint8Array;
  /** Where a weapon or an emitter of a unit is in this very frame; false when it was not drawn. */
  muzzleOf(eid: number, index: number, out: Vector3): boolean;
  /** The caster turns to this spot and plays the movement of its cast. */
  casts(eid: number, x: number, z: number): void;
  /** Whether the player may see what this unit does there, in tiles. */
  watched(eid: number, x: number, z: number): boolean;
}

/** A spell in the air, as it is seen: it leaves the mouth or the barrel, not the middle of the caster. */
interface Track {
  flight: Projectile | null;
  caster: number;
  target: number;
  born: number;
  seen: number;
  /** From the place of the caster in the rules to its muzzle, in tiles; the height of that. */
  offX: number; offY: number; offZ: number;
  /** Pixels it had to go. */
  way: number;
  x: number; y: number; z: number;
  released: boolean;
  /** 0..1: how much of its way is behind it, and how steeply it goes. Only for what is tossed. */
  done: number;
  slope: number;
  /** Tiles since the last piece of its trail, and its place in the last frame. */
  trailed: number;
  px: number; py: number; pz: number;
  seed: number;
}

const random = Math.random;
const TAU = Math.PI * 2;
const TILE = 1 / TILE_SIZE;
const STEP = 1 / 60;
/** Place of the big gun among the muzzles of a Battlecruiser. */
export const YAMATO_MUZZLE = 6;
/** Height above the ground at which a Battlecruiser flies, at its middle. */
const SHIP_HEIGHT = 2.9;
/** Pieces of the jet of a Corruptor: each begins as wide as the last one ends. */
const GUSH = 16;
const JOINTS = 9;
/** Height from which a bile falls, and the share of its flight that it climbs: 2 of 3 seconds in the rules. */
const BILE_PEAK = 6.5;
const BILE_CLIMBS = 2 / 3;
/** Seconds a KD8 Charge is in the air; then it lies there and counts down. */
const CHARGE_FLIGHT = 0.34;
/** Seconds that an EMP keeps the lights of its victims out, for the eye. */
const BLACKOUT = 1.4;
/** Seconds before its arrival at which a jumping ship announces itself. */
const HERALD = 0.85;
/** Seconds a web lies on the ground: as long as it holds anybody. */
const WEB_STAYS = 3;
/** Units that get the full dress of a fungal in one frame. */
const MOST_HELD = 40;
/** Height of the flight curve as a share of the way. */
const ARCS: Partial<Record<number, number>> = {
  [CommandType.FungalGrowth]: 0.16, [CommandType.EMP]: 0.06, [CommandType.ParasiticBomb]: 0.05, [CommandType.AntiArmorMissile]: 0.07,
};
/** The same for what the rules land at a set time and that is simply tossed there. */
const LOBS: Partial<Record<number, number>> = { [CommandType.PlantTumor]: 0.3, [CommandType.AutoTurret]: 0.1 };
/** Tiles after which the slime behind a creep seed tears, and the pieces it is drawn in. */
const STRAND_TEARS = 2.6;
const STRAND_PIECES = 5;
/** Numbers kept for each thing that has just landed, and the seconds that a seed and a turret are drawn there: until the tumor and the real turret are. */
const LYING = 8;
const SEED_RESTS = 0.35;
const TURRET_RESTS = 0.03;
/** Tiles from the middle of a folded turret to its jets. */
const JET_CIRCLE = 0.3;
/** Light that is spilt when a cast is broken off. */
const SPILL: Partial<Record<number, number>> = {
  [CommandType.Yamato]: 0xff6a2a, [CommandType.TacticalJump]: 0x7ab8ff, [CommandType.Snipe]: 0x40e0ff, [CommandType.EMP]: 0x7ab8ff, [CommandType.Abduct]: 0xa8525e,
  [CommandType.NeuralParasite]: 0x40ffd0, [CommandType.Transfuse]: 0xa8e83a,
};

/** Signs on the ground that an army standing on them must not hide show through bodies of this height, in tiles. */
const OVER_UNITS = 2.2;
const clamp01 = (u: number): number => Math.max(0, Math.min(1, u));
const smooth = (u: number): number => { const v = clamp01(u); return v * v * (3 - 2 * v); };

/**
 * Everything that spells look like: on the caster while it gets ready, in the air, where they land, and on whoever suffers them. All of it is read from the state of
 * the rules in every frame, so a spell can neither land without its effect nor be seen where it is not.
 */
export class Spells {
  private readonly tracks: Track[] = [];
  private readonly spare: Track[] = [];
  private readonly bursts: Bursts;
  private world: World | null = null;
  private time = 0;
  private dt = 0;
  private held = 0;
  private readonly at = new Vector3();
  /** The rope that `rope` drew last. */
  private readonly root: Point3 = { x: 0, y: 0, z: 0 };
  private readonly tip: Point3 = { x: 0, y: 0, z: 0 };
  private sag = 0;
  private wave = 0;
  // What every caster did in the last frame
  private readonly ability = new Uint8Array(MAX_ENTITIES);
  private readonly stage = new Uint8Array(MAX_ENTITIES);
  private readonly start = new Float32Array(MAX_ENTITIES);
  private readonly length = new Float32Array(MAX_ENTITIES);
  private readonly aimedAt = new Int16Array(MAX_ENTITIES);
  private readonly away = new Uint8Array(MAX_ENTITIES);
  private readonly blackout = new Float32Array(MAX_ENTITIES).fill(-99);
  /** Webs on the ground: x, z, start. */
  private readonly webs = new Float32Array(8 * 3).fill(-99);
  private nextWeb = 0;
  /** What has just landed: ability, owner, x, y, z, heading, seed, time. */
  private readonly lying = new Float32Array(8 * LYING);
  private nextLying = 0;
  /** Start of the last cloud that has been seen. */
  private lastCloud = 0;

  constructor(
    private readonly particles: Particles, private readonly decals: GroundDecals, private readonly lines: GroundLines, private readonly field: TerrainField,
    private readonly effects: CombatEffects, private readonly bodies: Casters,
  ) {
    this.bursts = effects.bursts;
  }

  /** 0..1: how much of the light of a unit an EMP has put out. It comes back in fits and starts. */
  dark(eid: number, time: number): number {
    const u = (time - this.blackout[eid]) / BLACKOUT;
    if (u < 0 || u >= 1) return 0;
    return u < 0.45 || Math.sin(time * 47 + eid) > u * 2 - 0.9 ? 1 - u * 0.4 : 0.15;
  }

  /** Call once a frame, after the bodies have been placed. */
  render(world: World, time: number, dt: number, alpha: number): void {
    const leapt = time < this.time || time - this.time > 1;
    this.time = time;
    this.dt = dt;
    if (world !== this.world || leapt) this.forget(world, time);
    this.held = 0;
    this.fly(world, alpha);
    this.lieLow(world);
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (castAbility[eid] !== 0 || this.ability[eid] !== 0) this.follow(eid);
      // Seeds and pods are nowhere for a while too, but only ships jump
      if (this.away[eid] !== 0 || (loadedInto[eid] === eid && unitType[eid] === UnitType.Battlecruiser && hpCurrent[eid] > 0)) this.jumps(eid);
      if (this.bodies.drawn[eid] === 1 && hpCurrent[eid] > 0) this.ails(eid);
    }
  }

  /** Another match, or another moment of a recording: nothing of what was seen counts any more. */
  private forget(world: World, time: number): void {
    this.world = world;
    for (const track of this.tracks) { track.flight = null; this.spare.push(track); }
    this.tracks.length = 0;
    this.webs.fill(-99);
    this.lying.fill(-99);
    this.blackout.fill(-99);
    this.away.fill(0);
    this.lastCloud = time;
    this.ability.set(castAbility);
    this.stage.set(castStage);
    this.start.set(castStart);
    this.length.set(castLength);
    this.aimedAt.set(castTarget);
  }

  /** True `rate` times a second on average, less often in a big fight. */
  private often(rate: number): boolean { return random() < this.dt * rate * (0.35 + this.bursts.density * 0.65); }

  private middle(eid: number): number { return this.bodies.y[eid] + this.bodies.height[eid] * (isAir[eid] === 1 ? 0.35 : 0.5); }

  // ---- In the air ----

  private fly(world: World, alpha: number): void {
    const { tracks } = this;
    const flights = inFlight(world);
    for (let i = 0; i < flights.length; i++) {
      const flight = flights[i];
      let track: Track | null = null;
      for (let k = 0; k < tracks.length; k++) if (tracks[k].flight === flight) { track = tracks[k]; break; }
      track ??= this.launch(flight);
      track.seen = this.time;
      track.target = followed(world, flight);
      this.place(track, flight, alpha);
      if (track.released) this.draw(track, flight);
    }
    let kept = 0;
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      if (track.seen === this.time) { tracks[kept++] = track; continue; }
      this.land(track, track.flight!);
      track.flight = null;
      this.spare.push(track);
    }
    tracks.length = kept;
  }

  private launch(flight: Projectile): Track {
    const track = this.spare.pop() ?? {
      flight: null, caster: 0, target: 0, born: 0, seen: 0, offX: 0, offY: 0, offZ: 0, way: 0, x: 0, y: 0, z: 0, released: false, done: 0, slope: 0, trailed: 0, px: 0, py: 0, pz: 0, seed: 0,
    };
    track.flight = flight;
    track.caster = flight.caster?.id ?? 0;
    track.born = this.time;
    track.way = 0.01;
    track.released = false;
    track.trailed = track.done = track.slope = 0;
    track.seed = random();
    this.tracks.push(track);
    if (flight.at > 0) return track;
    if (track.caster > 0) this.bodies.casts(track.caster, flight.toX * TILE, flight.toY * TILE);
    this.release(track, flight);
    return track;
  }

  /** It leaves the hand, the mouth or the barrel, wherever that is in this frame. */
  private release(track: Track, flight: Projectile): void {
    const { at, bodies } = this;
    const { caster } = track;
    const x = flight.x * TILE;
    const z = flight.y * TILE;
    const muzzle = flight.ability === CommandType.Yamato ? YAMATO_MUZZLE : flight.ability === CommandType.KD8Charge ? 1 : 0;
    if (caster === 0 || !bodies.muzzleOf(caster, muzzle, at)) { at.x = x; at.y = (caster > 0 ? bodies.y[caster] : this.field.heightAt(x, z)) + (flight.ability === CommandType.PlantTumor ? 0.25 : 0.6); at.z = z; }
    track.released = true;
    track.born = this.time;
    track.offX = at.x - x; track.offY = at.y; track.offZ = at.z - z;
    track.x = track.px = at.x; track.y = track.py = at.y; track.z = track.pz = at.z;
    const look = SPELL_LOOKS[flight.ability];
    if (!look || (caster > 0 && bodies.drawn[caster] !== 1)) return;
    const dx = flight.toX * TILE - at.x;
    const dz = flight.toY * TILE - at.z;
    const away = Math.hypot(dx, dz) || 1;
    this.effects.muzzle(look, at.x, at.y, at.z, dx / away, flight.at > 0 ? 1 : 0, dz / away, 0, 0);
  }

  private place(track: Track, flight: Projectile, alpha: number): void {
    const toX = flight.toX * TILE;
    const toZ = flight.toY * TILE;
    const ground = this.field.heightAt(toX, toZ);
    const lob = LOBS[flight.ability];
    if (lob !== undefined) {
      if (!track.released) this.release(track, flight);
      const u = clamp01((this.time - track.born) / Math.max(0.05, flight.at - track.born));
      const fromX = flight.x * TILE + track.offX;
      const fromZ = flight.y * TILE + track.offZ;
      const wide = Math.hypot(toX - fromX, toZ - fromZ);
      track.done = u;
      track.x = fromX + (toX - fromX) * u;
      track.z = fromZ + (toZ - fromZ) * u;
      track.y = track.offY + (ground + 0.15 - track.offY) * u + Math.sin(u * Math.PI) * wide * lob;
      track.slope = Math.atan2(ground + 0.15 - track.offY + Math.cos(u * Math.PI) * Math.PI * wide * lob, Math.max(0.1, wide));
      return;
    }
    if (flight.at > 0) {
      const charge = flight.ability === CommandType.KD8Charge;
      if (!track.released) {
        if (this.time - track.born < (charge ? CHARGE_THROW : BILE_THROW)) return;
        this.release(track, flight);
      }
      const t = this.time - track.born;
      let u: number;
      if (charge) {
        u = clamp01(t / CHARGE_FLIGHT);
        // One small hop, then it lies
        const hop = clamp01((t - CHARGE_FLIGHT) / 0.22);
        track.y = track.offY + (ground + 0.12 - track.offY) * u + Math.sin(u * Math.PI) * 1.1 + Math.sin(hop * Math.PI) * 0.24;
      } else {
        const v = clamp01(t / Math.max(0.05, flight.at - track.born));
        const climb = clamp01(v / BILE_CLIMBS);
        const fall = clamp01((v - BILE_CLIMBS) / (1 - BILE_CLIMBS));
        u = climb * 0.8 + fall * 0.2;
        const peak = Math.max(track.offY, ground) + BILE_PEAK;
        track.y = fall > 0 ? peak + (ground + 0.15 - peak) * fall ** 1.7 : track.offY + (peak - track.offY) * (1 - (1 - climb) ** 2);
      }
      const fromX = flight.x * TILE + track.offX;
      const fromZ = flight.y * TILE + track.offZ;
      track.x = fromX + (toX - fromX) * u;
      track.z = fromZ + (toZ - fromZ) * u;
      return;
    }
    const dx = flight.toX - flight.x;
    const dy = flight.toY - flight.y;
    const left = Math.hypot(dx, dy);
    track.way = Math.max(track.way, left);
    // Like the bodies, it is drawn between the last two steps of the rules
    const back = Math.min(track.way - left, flight.speed * STEP * (1 - alpha)) / Math.max(1, left);
    const u = 1 - Math.min(1, (left * (1 + back)) / track.way);
    const { target } = track;
    const toY = target > 0 && this.bodies.height[target] > 0 ? this.middle(target) : ground + 0.25;
    track.x = (flight.x - dx * back) * TILE + track.offX * (1 - u);
    track.z = (flight.y - dy * back) * TILE + track.offZ * (1 - u);
    track.y = track.offY + (toY - track.offY) * u + Math.sin(u * Math.PI) * track.way * TILE * (ARCS[flight.ability] ?? 0);
  }

  /** The flying thing itself and what it leaves behind. */
  private draw(track: Track, flight: Projectile): void {
    const { particles: p, time } = this;
    const o = p.sheet;
    const { x, y, z, px, py, pz, seed } = track;
    let dx = x - px;
    let dy = y - py;
    let dz = z - pz;
    const step = Math.hypot(dx, dy, dz);
    const moved = step > 1e-4 && step < 3;
    if (moved) { dx /= step; dy /= step; dz /= step; } else { dx = dz = 0; dy = 1; }
    switch (flight.ability) {
      case CommandType.Yamato: {
        const hum = 1 + Math.sin(time * 70) * 0.08;
        p.still(Sprite.Glow, x, y, z, 2.3 * hum, 0xff5a1a, 0.9);
        p.still(Sprite.Glow, x, y, z, 0.95 * hum, 0xffb060, 1.8);
        p.still(Sprite.Star, x, y, z, 1.5, 0xff8a3a, 1, 1, 1, time * 9);
        this.lightBelow(x, y, z, 3.2, 0xff6a20, 0.22);
        if (!moved) break;
        p.draft();
        o.x = px; o.y = py; o.z = pz; o.toX = x; o.toY = y; o.toZ = z; o.life = 0.34; o.size = 0.72; o.endSize = 0.02; o.color = 0xff6a2a;
        o.endColor = 0x8a1404; o.gain = 0.8; o.alpha = 0.6; o.additive = 0.7;
        p.emit(Sprite.Beam);
        p.draft();
        o.x = px; o.y = py; o.z = pz; o.toX = x; o.toY = y; o.toZ = z; o.life = 0.2; o.size = 0.28; o.endSize = 0.02; o.color = 0xffc890; o.gain = 1.4;
        p.emit(Sprite.Beam);
        break;
      }
      case CommandType.EMP:
        p.still(Sprite.Shell, x, y, z, 0.62, 0x7ab8ff, 1.6);
        p.still(Sprite.Glow, x, y, z, 0.5, 0xe8f6ff, 2);
        for (let i = 0; i < 2; i++) {
          const a = time * 21 + i * 3 + seed * 9;
          p.link(Sprite.Lightning, x, y, z, x + Math.cos(a) * 0.5, y + Math.sin(a * 1.7) * 0.4, z + Math.sin(a) * 0.5, 0.12, 0xbfe4ff, 1.6);
        }
        if (moved) {
          p.draft();
          o.x = px; o.y = py; o.z = pz; o.toX = x; o.toY = y; o.toZ = z; o.life = 0.22; o.size = 0.16; o.endSize = 0.02; o.color = 0x6ab0ff; o.gain = 1.1;
          p.emit(Sprite.Beam);
        }
        break;
      case CommandType.FungalGrowth:
        // A clump of spore sacs that tumble round each other, threads streaming behind
        for (let i = 0; i < 5; i++) {
          const a = time * 13 + i * 1.257 + seed * 9;
          const r = i === 0 ? 0 : 0.17;
          p.still(Sprite.Drop, x + Math.cos(a) * r, y + Math.sin(a * 1.3) * r, z + Math.sin(a) * r, i === 0 ? 0.42 : 0.27, i % 2 === 0 ? 0xd8cf9a : 0x9aa05a, 0.95, 1, 0);
        }
        for (let i = 0; i < 4; i++) {
          const sway = Math.sin(time * 26 + i * 1.9) * 0.16;
          const out = 0.75 + i * 0.12;
          p.link(Sprite.Cord, x, y, z, x - dx * out - dz * sway, y - dy * out + (i - 1.5) * 0.09, z - dz * out + dx * sway, 0.09, 0xcfc690, 1, 1, 0, 0.015, 0x8a8a4a);
        }
        if (this.trails(track, step, 0.3)) this.puff(x, y, z, 0.3, 0xa8a868, 0.34);
        break;
      case CommandType.ParasiticBomb: {
        // A barbed sac that beats
        const beat = 1 + Math.sin(time * 38) * 0.14;
        p.still(Sprite.Glow, x, y, z, 1, 0xff3aa8, 0.7);
        p.still(Sprite.Drop, x, y, z, 0.42 * beat, 0xc02a7a, 1.1, 1, 0);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257 + time * 9;
          p.link(Sprite.Cord, x, y, z, x + Math.cos(a) * 0.36, y + Math.sin(a * 1.6) * 0.22, z + Math.sin(a) * 0.36, 0.08, 0x5a1238, 1, 1, 0, 0.01, 0xff8ad0);
        }
        if (this.trails(track, step, 0.22)) {
          p.draft();
          o.x = x + spread(0.12); o.y = y + spread(0.1); o.z = z + spread(0.12); o.vx = spread(0.6); o.vy = spread(0.4); o.vz = spread(0.6); o.life = 0.4;
          o.size = 0.14; o.endSize = 0.04; o.color = 0xff6ac0; o.gain = 1.5;
          p.emit(Sprite.Glow);
        }
        break;
      }
      case CommandType.InterferenceMatrix:
        // A small drone between four burning pins
        p.still(Sprite.Star, x, y, z, 0.8, 0xffc040, 1.3, 1, 1, time * 14);
        for (let i = 0; i < 4; i++) {
          const ax = x + Math.cos(time * 10 + i * (TAU / 4)) * 0.32;
          const az = z + Math.sin(time * 10 + i * (TAU / 4)) * 0.32;
          p.link(Sprite.Beam, ax, y - 0.16, az, ax, y + 0.2, az, 0.09, 0xffd070, 1.7);
        }
        if (moved) {
          p.draft();
          o.x = px; o.y = py; o.z = pz; o.toX = x; o.toY = y; o.toZ = z; o.life = 0.3; o.size = 0.13; o.endSize = 0.02; o.color = 0xffb030; o.gain = 0.9;
          p.emit(Sprite.Beam);
        }
        break;
      case CommandType.AntiArmorMissile: {
        const jet = 1.5 + Math.sin(time * 90) * 0.15;
        p.link(Sprite.Cord, x - dx * 0.62, y - dy * 0.62, z - dz * 0.62, x + dx * 0.12, y + dy * 0.12, z + dz * 0.12, 0.22, 0x8a8e94, 1, 1, 0, 0.13, 0xe05028);
        p.link(Sprite.Tongue, x - dx * 0.6, y - dy * 0.6, z - dz * 0.6, x - dx * jet, y - dy * jet, z - dz * jet, 0.42, 0xff5a28, 2.2);
        if (this.trails(track, step, 0.16)) {
          p.draft();
          o.x = x - dx * 0.8; o.y = y - dy * 0.8; o.z = z - dz * 0.8; o.vx = spread(0.2); o.vy = 0.15; o.vz = spread(0.2); o.life = 0.7; o.size = 0.2;
          o.endSize = 0.6; o.color = 0xb0a8a0; o.alpha = 0.42; o.additive = 0; o.drag = 1; o.spin = spread(1);
          p.emit(Sprite.Smoke);
        }
        break;
      }
      case CommandType.CorrosiveBile: {
        const falls = time > track.born + (flight.at - track.born) * BILE_CLIMBS;
        const size = falls ? 0.62 : 0.44;
        p.still(Sprite.Glow, x, y, z, size * 2.7, 0xff7a1a, 0.8);
        p.still(Sprite.Drop, x, y, z, size * (1 + Math.sin(time * 40) * 0.1), 0xffa030, 1.1, 1, 0.1);
        if (moved) {
          p.draft();
          o.x = px; o.y = py; o.z = pz; o.toX = x; o.toY = y; o.toZ = z; o.life = falls ? 0.3 : 0.2; o.size = size * 0.7; o.endSize = 0.03; o.color = 0xff8a2a;
          o.endColor = 0x8a2404; o.gain = 0.85; o.alpha = 0.7; o.additive = 0.6;
          p.emit(Sprite.Beam);
        }
        this.marker(flight, 0xff7a30, BILE_RADIUS);
        break;
      }
      case CommandType.KD8Charge: {
        // Beats faster and faster
        const left = flight.at - time;
        const lit = Math.sin(62 / (left + 0.32)) > 0 || left < 0.12 ? 1 : 0.12;
        p.still(Sprite.Drop, x, y, z, 0.24, 0x5c564e, 1, 1, 0);
        p.still(Sprite.Glow, x, y + 0.08, z, 0.34 + lit * 0.3, 0xffa030, 0.5 + lit * 1.6);
        if (time - track.born < CHARGE_FLIGHT) break;
        this.lightBelow(x, y, z, 1.6, 0xff8a28, 0.35 * lit);
        this.marker(flight, 0xff9a40, KD8_RADIUS);
        break;
      }
      case CommandType.PlantTumor:
        // The seed itself is a model
        p.still(Sprite.Glow, x, y, z, 0.6, 0xffa860, 0.13);
        this.strand(track, flight);
        if (!moved || !this.trails(track, step, 0.32)) break;
        p.draft();
        o.x = px + spread(0.08); o.y = py - 0.05; o.z = pz + spread(0.08); o.vx = dx * 1.2 + spread(0.4); o.vz = dz * 1.2 + spread(0.4); o.life = 0.5; o.size = 0.09; o.endSize = 0.03;
        o.color = 0x8a3a34; o.gain = 0.8; o.additive = 0; o.gravity = 8;
        p.emit(Sprite.Drop);
        break;
      case CommandType.AutoTurret: this.thrusters(track); break;
      default: p.still(Sprite.Glow, x, y, z, 0.6, 0xffffff, 1);
    }
    track.px = x; track.py = y; track.pz = z;
  }

  /** Things that are tossed are models, drawn by whoever draws the bodies. Call after `render`. */
  forEachTossed(draw: (ability: number, owner: number, x: number, y: number, z: number, heading: number, slope: number, done: number, seed: number) => void): void {
    for (let i = 0; i < this.tracks.length; i++) {
      const track = this.tracks[i];
      const flight = track.flight!;
      if (LOBS[flight.ability] === undefined || !track.released) continue;
      draw(flight.ability, flight.owner, track.x, track.y, track.z, Math.atan2(flight.toX - flight.x, flight.toY - flight.y), track.slope, track.done, track.seed);
    }
    // What it turns into comes a moment after it has landed
    const { lying } = this;
    for (let i = 0; i < lying.length; i += LYING) {
      const rests = lying[i] === CommandType.PlantTumor ? SEED_RESTS : TURRET_RESTS;
      const u = (this.time - lying[i + 7]) / rests;
      if (u >= 0 && u < 1) draw(lying[i], lying[i + 1], lying[i + 2], lying[i + 3] - u * (rests === SEED_RESTS ? 0.2 : 0), lying[i + 4], lying[i + 5], 0, 1, lying[i + 6]);
    }
  }

  private lie(track: Track, flight: Projectile): void {
    const { lying } = this;
    const i = this.nextLying;
    this.nextLying = (i + LYING) % lying.length;
    lying[i] = flight.ability; lying[i + 1] = flight.owner;
    lying[i + 2] = flight.toX * TILE; lying[i + 3] = this.field.heightAt(lying[i + 2], flight.toY * TILE) + 0.15; lying[i + 4] = flight.toY * TILE;
    lying[i + 5] = Math.atan2(flight.toX - flight.x, flight.toY - flight.y); lying[i + 6] = track.seed; lying[i + 7] = this.time;
  }

  /** A rope of slime from the mouth that threw the seed: it stretches, thins, tears, and what is left of it whips along behind. */
  private strand(track: Track, flight: Projectile): void {
    const { particles: p, time } = this;
    const { x, y, z, done, seed } = track;
    const fromX = flight.x * TILE + track.offX;
    const fromZ = flight.y * TILE + track.offZ;
    const wide = Math.hypot(x - fromX, z - fromZ);
    if (wide < 0.05) return;
    // Up to here it still hangs on the mouth
    const held = wide < STRAND_TEARS;
    const long = held ? wide : Math.max(0.9, STRAND_TEARS - (wide - STRAND_TEARS) * 2.2);
    const back = done * (long / wide);
    const thin = held ? 1 - (wide / STRAND_TEARS) * 0.55 : 0.6;
    let ax = x;
    let ay = y;
    let az = z;
    for (let i = 1; i <= STRAND_PIECES; i++) {
      const u = i / STRAND_PIECES;
      // Along the way it has come, sagging in the middle, and loose at the end once it is torn
      const v = done - back * u;
      const share = done > 0 ? v / done : 0;
      const wag = Math.sin(time * 19 - u * 5 + seed * 9) * 0.07 * u * (held ? 1 - u : 1);
      const bx = fromX + (x - fromX) * share - ((z - fromZ) / wide) * wag;
      const bz = fromZ + (z - fromZ) * share + ((x - fromX) / wide) * wag;
      const by = this.tossedHeight(track, flight, v) - Math.sin(u * Math.PI) * 0.12 * (held ? 1 : 0.4);
      const size = 0.17 * thin * (1 - u * 0.55) + (held && i === STRAND_PIECES ? 0.04 : 0);
      p.link(Sprite.Cord, ax, ay, az, bx, by, bz, size, 0x8a3438, 1, 1, 0, size * 0.8, 0xb05a4c);
      p.link(Sprite.Beam, ax, ay + size * 0.3, az, bx, by + size * 0.3, bz, size * 0.4, 0xffd8c0, 0.7, 0.6);
      ax = bx; ay = by; az = bz;
    }
  }

  private tossedHeight(track: Track, flight: Projectile, u: number): number {
    const toX = flight.toX * TILE;
    const toZ = flight.toY * TILE;
    const wide = Math.hypot(toX - flight.x * TILE - track.offX, toZ - flight.y * TILE - track.offZ);
    return track.offY + (this.field.heightAt(toX, toZ) + 0.15 - track.offY) * u + Math.sin(u * Math.PI) * wide * (LOBS[flight.ability] ?? 0);
  }

  /** Four small jets under a folded turret: a cough as it is let go, full power just before the ground. */
  private thrusters(track: Track): void {
    const { particles: p, time } = this;
    const { x, y, z, done } = track;
    const power = Math.max(1 - done * 5, smooth((done - 0.3) / 0.35)) * (0.85 + Math.sin(time * 90) * 0.15);
    const floor = this.bursts.groundAt(x, z);
    p.still(Sprite.Pool, x, floor + 0.04, z, 1.9, 0x5ab4ff, power * 0.5 * clamp01(1.6 - (y - floor)));
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + TAU / 8;
      const jx = x + Math.sin(a) * JET_CIRCLE;
      const jz = z + Math.cos(a) * JET_CIRCLE;
      const long = 0.15 + power * 0.5;
      p.still(Sprite.Glow, jx, y + 0.05, jz, 0.2 + power * 0.16, 0x9ad8ff, 0.5 + power);
      p.link(Sprite.Tongue, jx, y + 0.06, jz, jx + Math.sin(a) * 0.1, y + 0.06 - long, jz + Math.cos(a) * 0.1, 0.2, 0x7ac4ff, 0.6 + power);
    }
    if (done > 0.5 && y - floor < 0.9 && this.often(60)) this.bursts.dust(x, floor, z, 2, 0.6);
  }

  /** Whether the next piece of a trail is due, one every so many tiles. */
  private trails(track: Track, step: number, spacing: number): boolean {
    track.trailed += Math.min(step, spacing * 1.5);
    if (track.trailed < spacing / Math.max(0.4, this.bursts.density)) return false;
    track.trailed = 0;
    return true;
  }

  private lightBelow(x: number, y: number, z: number, size: number, color: number, gain: number): void {
    const floor = this.bursts.groundAt(x, z);
    if (y - floor < 5) this.particles.still(Sprite.Pool, x, floor + 0.05, z, size, color, gain);
  }

  /** Where something is going to come down, for both sides: an area, and a ring that closes on it. */
  private marker(flight: Projectile, color: number, radius: number): void {
    const x = flight.toX * TILE;
    const z = flight.toY * TILE;
    const left = clamp01((flight.at - this.time) / 1.6);
    this.decals.add(Decal.Area, x, z, radius, color, 0.9, 1, OVER_UNITS);
    // Whoever stands there has to see it: smoke and flashes keep small
    this.effects.crowd.claim(x, z);
    this.decals.add(Decal.Selection, x, z, radius * (1 + left * 1.3), color, 0.9 * (1 - left * 0.6), 0, OVER_UNITS);
  }

  // ---- Where they land ----

  private land(track: Track, flight: Projectile): void {
    const { bodies, bursts, effects, at, particles: p } = this;
    const { target } = track;
    const x = flight.toX * TILE;
    const z = flight.toY * TILE;
    const ground = this.field.heightAt(x, z);
    const onBody = target > 0 && bodies.height[target] > 0;
    const y = onBody ? this.middle(target) : ground + 0.25;
    const look = SPELL_LOOKS[flight.ability];
    at.x = x; at.y = y; at.z = z;
    switch (flight.ability) {
      case CommandType.Yamato:
        if (!onBody) { this.fizzle(x, y, z, 0xff6a2a); return; }
        effects.strike(look!, track.caster, target, track.x, track.y, track.z, YAMATO_DAMAGE);
        this.flash(x, y, z, 0xffb070, 3.4, 5.2);
        bursts.sparks(at, 22, 0xffa050, 7);
        return;
      case CommandType.EMP: this.empLands(x, ground, z); return;
      case CommandType.FungalGrowth: this.fungalLands(x, ground, z); return;
      case CommandType.CorrosiveBile:
        bursts.explosion(at, 0.8, true, 0xff8a2a);
        this.flash(x, ground + 0.1, z, 0xff9a40, 1.6, 2.6);
        bursts.strikeMark(look!, x, y, z, 0, 0, 1);
        bursts.scorch(x, z, 0.7, 7);
        return;
      case CommandType.KD8Charge:
        bursts.explosion(at, 0.75, false, 0xff9a40);
        this.flash(x, ground + 0.1, z, 0xffa050, KD8_RADIUS * 0.8, KD8_RADIUS * 2);
        return;
      case CommandType.ParasiticBomb:
        if (!onBody) { this.fizzle(x, y, z, 0xff4ab0); return; }
        effects.strike(look!, track.caster, target, track.x, track.y, track.z, 0);
        for (let i = bursts.some(16); i > 0; i--) {
          const a = random() * TAU;
          const s = 2 + random() * 3;
          p.spawn(Sprite.Drop, { x, y, z, vx: Math.cos(a) * s, vy: spread(1.6), vz: Math.sin(a) * s, life: 0.35 + random() * 0.3, size: 0.13, endSize: 0.04, color: 0xe03a9a, additive: 0.2, drag: 3 });
        }
        return;
      case CommandType.InterferenceMatrix:
        if (!onBody) { this.fizzle(x, y, z, 0xffc040); return; }
        this.flash(x, y, z, 0xffc850, 1.6, 2.6);
        bursts.sparks(at, 9, 0xffd070, 3.4);
        return;
      case CommandType.AntiArmorMissile:
        bursts.explosion(at, 0.95, false, 0xff5a30);
        this.flash(x, ground + 0.1, z, 0xff5a30, 1, ANTI_ARMOR.radius * 2.1);
        // Splinters go through everything within its reach
        for (let i = bursts.some(26); i > 0; i--) {
          const a = random() * TAU;
          const s = 9 + random() * 4;
          p.spawn(Sprite.Spark, { x, y: y + 0.1, z, vx: Math.cos(a) * s, vy: random() * 1.4, vz: Math.sin(a) * s, life: (ANTI_ARMOR.radius / s) * 1.1, size: 0.12, color: 0xffa070, gain: 2.4 });
        }
        return;
      case CommandType.PlantTumor:
        this.lie(track, flight);
        bursts.spray(0x8a3a34, x, ground + 0.12, z, 0, 1, 0, 9, 0.1, bursts.groundAt(x, z), 0.4);
        bursts.splat(x, z, 0.55, 0x5a2030, 6);
        bursts.dirt(x, z, 5, 1.8);
        p.spawn(Sprite.Glow, { x, y: ground + 0.15, z, life: 0.14, size: 0.8, endSize: 0.3, color: 0xffa860, gain: 0.22 });
        return;
      case CommandType.AutoTurret:
        this.lie(track, flight);
        bursts.dust(x, ground, z, 5, 0.6);
        at.y = ground + 0.1;
        bursts.sparks(at, 5, 0xffd090, 2.2);
        return;
      default:
    }
  }

  /** A ring that opens, over a short flash. */
  private flash(x: number, y: number, z: number, color: number, from: number, to: number): void {
    const p = this.particles;
    p.spawn(Sprite.Glow, { x, y, z, life: 0.12, size: from, endSize: from * 0.6, color, gain: 1.1 });
    p.spawn(Sprite.Ring, { x, y: y + 0.05, z, life: 0.38, size: from * 0.4, endSize: to, color, gain: 0.95, alpha: 0.6 });
  }

  /** A ball of light swells to the size of the effect, crackles, and takes the light of whoever is inside with it. */
  private empLands(x: number, ground: number, z: number): void {
    const { particles: p, bodies, bursts } = this;
    const wide = EMP_RADIUS * 2;
    const y = ground + 0.35;
    p.spawn(Sprite.Glow, { x, y, z, life: 0.1, size: 2, endSize: 1.2, color: 0xe8f6ff, gain: 1.3 });
    p.spawn(Sprite.Shell, { x, y, z, life: 0.55, size: 0.5, endSize: wide * 1.08, color: 0x8ac8ff, endColor: 0x2a6adf, gain: 1.7, angle: 0 });
    p.spawn(Sprite.Shell, { x, y, z, life: 0.34, size: 0.3, endSize: wide * 0.8, color: 0xf0faff, endColor: 0x5aa0ff, gain: 1.1, angle: 2 });
    p.spawn(Sprite.Ring, { x, y: ground + 0.08, z, life: 0.75, size: 0.8, endSize: wide * 1.06, color: 0x8ac8ff, gain: 1, alpha: 0.7 });
    p.spawn(Sprite.Pool, { x, y: ground + 0.07, z, life: 0.6, size: wide * 1.5, color: 0x4a90ff, gain: 0.55 });
    for (let i = Math.max(6, bursts.some(15)); i > 0; i--) {
      const a = random() * TAU;
      const b = a + 0.4 + random() * 0.7;
      const up = random() * 1.1;
      const r = EMP_RADIUS * (1 - up * 0.28);
      p.spawn(Sprite.Lightning, { x: x + Math.cos(a) * r, y: ground + up, z: z + Math.sin(a) * r, toX: x + Math.cos(b) * r, toY: ground + random() * 1.1, toZ: z + Math.sin(b) * r, life: 0.09 + random() * 0.08, delay: 0.06 + random() * 0.4, size: 0.2, color: 0xb8e0ff, gain: 1.7 });
    }
    for (let i = bodies.near(x, z, EMP_RADIUS, 0, -1) - 1; i >= 0; i--) {
      const eid = bodies.found[i];
      if (unitType[eid] === 0 || (posX[eid] * TILE - x) ** 2 + (posY[eid] * TILE - z) ** 2 > EMP_RADIUS ** 2) continue;
      this.blackout[eid] = this.time;
      // Its energy leaves it
      for (let k = Math.max(2, bursts.some(4)); k > 0; k--) {
        p.spawn(Sprite.Glow, { x: bodies.x[eid] + spread(0.3), y: this.middle(eid), z: bodies.z[eid] + spread(0.3), vx: spread(0.5), vy: 1.4 + random(), vz: spread(0.5), life: 0.5 + random() * 0.4, delay: random() * 0.25, size: 0.17, endSize: 0.03, color: 0x7ac0ff, gain: 1.8, drag: 1 });
      }
    }
  }

  private fungalLands(x: number, ground: number, z: number): void {
    const { particles: p, bursts, webs } = this;
    const i = this.nextWeb;
    this.nextWeb = (i + 3) % webs.length;
    webs[i] = x; webs[i + 1] = z; webs[i + 2] = this.time;
    p.spawn(Sprite.Ring, { x, y: ground + 0.1, z, life: 0.36, size: 0.6, endSize: FUNGAL_RADIUS * 2, color: 0xe0d890, gain: 0.8, alpha: 0.6 });
    for (let k = Math.max(9, bursts.some(22)); k > 0; k--) {
      const a = random() * TAU;
      const s = 2.4 + random() * 5;
      p.spawn(Sprite.Smoke, { x, y: ground + 0.35, z, vx: Math.cos(a) * s, vy: 0.5 + random() * 1.3, vz: Math.sin(a) * s, life: 0.5 + random() * 0.5, size: 0.3, endSize: 0.9, color: k % 3 === 0 ? 0xe0d8a0 : 0x8f9450, alpha: 0.44, additive: 0, drag: 3.2, spin: spread(1.4) });
    }
    bursts.spray(0xd0c888, x, ground + 0.3, z, 0, 1, 0, 12, 0.12, ground, 1);
  }

  // ---- On the ground ----

  /** Clouds and webs. */
  private lieLow(world: World): void {
    const { decals, webs, time } = this;
    for (let i = 0; i < webs.length; i += 3) {
      const age = time - webs[i + 2];
      if (age < 0 || age > WEB_STAYS + 0.8) continue;
      if (age < WEB_STAYS) this.effects.crowd.claim(webs[i], webs[i + 1]);
      decals.add(Decal.Web, webs[i], webs[i + 1], FUNGAL_RADIUS * 1.06, 0xe4dca8, Math.min(1, (WEB_STAYS + 0.8 - age) / 0.8), i + Math.min(0.998, 0.2 + age * 3.4));
    }
    const clouds = activeClouds(world);
    let newest = this.lastCloud;
    for (let i = 0; i < clouds.length; i++) {
      const cloud = clouds[i];
      const x = cloud.x * TILE;
      const z = cloud.y * TILE;
      if (cloud.start > this.lastCloud) { newest = Math.max(newest, cloud.start); this.cloudFalls(world, x, z, cloud.owner); }
      const age = time - cloud.start;
      const left = cloud.end - time;
      const there = smooth(age / 0.3) * smooth(left / 0.6);
      decals.add(Decal.Cloud, x, z, (BLINDING_CLOUD_RADIUS / CLOUD_RIM) * (0.55 + 0.45 * smooth(age / 0.35)), 0x3c3050, there, (cloud.start * 0.37) % 1);
      if (left > 0) this.effects.crowd.claim(x, z);
      if (left > 0.7 && this.often(26)) this.billow(x, z);
    }
    this.lastCloud = newest;
  }

  /** Low smoke over a cloud, most of it along the rim, so that it is a thing and not a stain, and whoever stands inside is still seen. */
  private billow(x: number, z: number): void {
    const a = random() * TAU;
    const r = BLINDING_CLOUD_RADIUS * (random() < 0.7 ? 0.82 + random() * 0.12 : random() * 0.7);
    const o = this.particles.draft();
    o.x = x + Math.cos(a) * r; o.y = this.bursts.groundAt(x, z) + 0.16; o.z = z + Math.sin(a) * r; o.vx = -Math.sin(a) * 0.35; o.vy = 0.12;
    o.vz = Math.cos(a) * 0.35; o.life = 1.3 + random() * 0.6; o.size = 0.5; o.endSize = 1.05; o.color = random() < 0.5 ? 0x4a3d62 : 0x1c1628;
    o.alpha = 0.5; o.additive = 0; o.drag = 0.3; o.spin = spread(0.7);
    this.particles.emit(Sprite.Smoke);
  }

  /** The Viper breathes it out: a dark jet from the mouth to the ground, then the cloud runs apart. */
  private cloudFalls(world: World, x: number, z: number, owner: number): void {
    const { particles: p, bodies, at } = this;
    let viper = 0;
    let nearest = 14;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (unitType[eid] !== UnitType.Viper || faction[eid] !== owner || hpCurrent[eid] <= 0 || castAbility[eid] !== 0) continue;
      const away = Math.hypot(posX[eid] * TILE - x, posY[eid] * TILE - z);
      if (away < nearest) { nearest = away; viper = eid; }
    }
    const ground = this.bursts.groundAt(x, z);
    if (viper > 0) {
      bodies.casts(viper, x, z);
      if (bodies.muzzleOf(viper, 0, at)) {
        const dx = x - at.x;
        const dy = ground + 0.2 - at.y;
        const dz = z - at.z;
        for (let u = 0; u < 1; u += 0.1) {
          p.spawn(Sprite.Smoke, { x: at.x + dx * u, y: at.y + dy * u, z: at.z + dz * u, vx: dx * 0.5, vy: -0.6, vz: dz * 0.5, life: 0.35 + u * 0.25, size: 0.25 + u * 0.4, endSize: 0.6 + u * 0.8, color: 0x2a2038, alpha: 0.75, additive: 0, drag: 3, spin: spread(2) });
        }
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + spread(0.2);
      p.spawn(Sprite.Smoke, { x, y: ground + 0.25, z, vx: Math.cos(a) * 7, vy: 0.5, vz: Math.sin(a) * 7, life: 0.7 + random() * 0.3, size: 0.6, endSize: 1.4, color: 0x352a48, alpha: 0.6, additive: 0, drag: 3.6, spin: spread(1.5) });
    }
  }

  // ---- Casters ----

  /** Keeps up with a cast: what it shows now, and how the last stage ended. */
  private follow(eid: number): void {
    const before = this.ability[eid];
    const now = castAbility[eid];
    const over = now !== before || castStart[eid] !== this.start[eid];
    if (over && before !== 0) {
      const stage = this.stage[eid];
      const passed = this.time - this.start[eid];
      const early = passed < this.length[eid] - 0.05;
      if (now !== before && early && stage !== CastStage.Finish) this.broken(eid, before, stage, clamp01(passed / Math.max(0.01, this.length[eid])));
      else if (before === CommandType.Snipe && stage === CastStage.Channel && !early) this.snipeShot(eid, this.aimedAt[eid]);
    }
    const target = castTarget[eid];
    if (now !== 0 && now !== before) this.bodies.casts(eid, (target > 0 ? posX[target] : castX[eid]) * TILE, (target > 0 ? posY[target] : castY[eid]) * TILE);
    this.ability[eid] = now;
    this.stage[eid] = castStage[eid];
    this.start[eid] = castStart[eid];
    this.length[eid] = castLength[eid];
    this.aimedAt[eid] = target;
    if (now !== 0 && loadedInto[eid] === 0 && this.bodies.drawn[eid] === 1) this.holds(eid, now, castStage[eid], target);
  }

  private holds(eid: number, ability: number, stage: number, target: number): void {
    const { bodies, at, particles: p, time } = this;
    const since = time - castStart[eid];
    const u = clamp01(since / Math.max(0.01, castLength[eid]));
    if (ability === CommandType.TacticalJump) { if (stage === CastStage.Prepare) this.windsUp(eid, u); return; }
    if (!bodies.muzzleOf(eid, ability === CommandType.Yamato ? YAMATO_MUZZLE : 0, at)) return;
    if (ability === CommandType.Yamato && stage === CastStage.Prepare) this.effects.gather(at, u, this.dt);
    if (target <= 0 || bodies.drawn[target] !== 1) return;
    const ready = stage === CastStage.Prepare;
    switch (ability) {
      case CommandType.Yamato: if (ready) this.aimsAt(at, target, 0xff5a28, u); return;
      case CommandType.Snipe: if (stage === CastStage.Channel) this.takesAim(at, target, u); return;
      case CommandType.CausticSpray: if (stage === CastStage.Channel) this.sprays(target, clamp01(since / CAUSTIC_SPRAY_WARM_UP)); return;
      case CommandType.Abduct:
        if (!ready) return;
        this.rope(at, target, u, 0.12, 0.07, 0.17, 0.09, 0x4a1226, 0x8a2c3c);
        this.claw(u, 0xc87a70);
        return;
      case CommandType.ViperConsume:
        this.rope(at, target, ready ? u : 1, 0.5, 0.05, 0.16, 0.13, 0x5a2414, 0x8a4418);
        if (ready) { this.claw(u, 0xe09a50); return; }
        // Lumps of what it sucks out travel up the tongue and end in its throat
        for (let i = 0; i < 5; i++) {
          this.along(1 - ((time * 0.9 + i / 5) % 1));
          p.still(Sprite.Glow, at.x, at.y, at.z, 0.7, 0xffa020, 0.7);
          p.still(Sprite.Drop, at.x, at.y, at.z, 0.3, 0xffb840, 1.2, 1, 0.1);
        }
        this.along(1);
        p.still(Sprite.Glow, at.x, at.y, at.z, 1.1 + Math.sin(time * 9) * 0.2, 0xff8a20, 0.7);
        if (this.often(9)) this.bursts.spray(0xd07818, at.x, at.y + 0.1, at.z, 0, 0, 0, 4, 0.1, this.bursts.groundAt(at.x, at.z), 1);
        p.still(Sprite.Glow, bodies.x[eid], bodies.y[eid] + 0.1, bodies.z[eid], 1.8, 0xffa030, 0.35 + Math.sin(time * 5.6) * 0.12);
        return;
      case CommandType.NeuralParasite:
        // It starts from rest and speeds up
        this.rope(at, target, ready ? u * u : 1, ready ? 0.1 : 0.32, ready ? 0.1 : 0.03, 0.15, 0.075, 0x14403c, 0x2a7a6c);
        if (ready) { this.claw(u * u, 0x8affe0); return; }
        for (let i = 0; i < 4; i++) {
          this.along((time * 1.3 + i / 4) % 1);
          p.still(Sprite.Glow, at.x, at.y, at.z, 0.5, 0x40ffd0, 1.1);
        }
        this.crown(target);
        return;
      default:
    }
  }

  /** Whom a big gun is meant for, and how soon it goes off. */
  private aimsAt(from: Point3, target: number, color: number, u: number): void {
    const { bodies } = this;
    this.lines.circle(bodies.x[target], bodies.z[target], bodies.radius[target] + 0.25 + (1 - u) * 0.9, color, 0.35 + u * 0.5, 0.06, 0.5, isAir[target] === 1 ? bodies.y[target] : undefined);
    this.particles.link(Sprite.Beam, from.x, from.y, from.z, bodies.x[target], this.middle(target), bodies.z[target], 0.05, color, 0.5, 0.15 + u * 0.3);
  }

  /** Two hair lines from the rifle close on the target as the aim settles, inside a frame of four ticks that tightens with them. */
  private takesAim(from: Point3, target: number, u: number): void {
    const { bodies, particles: p, time } = this;
    const x = bodies.x[target];
    const z = bodies.z[target];
    const y = this.middle(target);
    const away = Math.hypot(x - from.x, z - from.z) || 1;
    const open = (1 - u) ** 1.5 * (bodies.radius[target] + 1);
    const sx = (-(z - from.z) / away) * open;
    const sz = ((x - from.x) / away) * open;
    const color = u > 0.8 && Math.sin(time * 60) > 0 ? 0xa8f4ff : 0x40e0ff;
    for (let side = -1; side <= 1; side += 2) p.link(Sprite.Beam, from.x, from.y, from.z, x + sx * side, y, z + sz * side, 0.045 + u * 0.02, color, 1 + u * 0.4, 0.5 + u * 0.35);
    const r = bodies.radius[target] * 0.9 + 0.15 + (1 - u) * 0.9;
    const height = isAir[target] === 1 ? bodies.y[target] : undefined;
    this.lines.circle(x, z, r, color, 0.9, 0.055, 0, height);
    const floor = height ?? this.bursts.groundAt(x, z) + 0.06;
    for (let i = 0; i < 4; i++) {
      const c = Math.cos((1 - u) * 1.6 + i * (TAU / 4));
      const s = Math.sin((1 - u) * 1.6 + i * (TAU / 4));
      p.link(Sprite.Beam, x + c * (r + 0.32), floor, z + s * (r + 0.32), x + c * (r - 0.12), floor, z + s * (r - 0.12), 0.12, color, 1.6);
    }
    p.still(Sprite.Glow, x, y + 0.1, z, 0.22 + u * 0.1, color, 1.2);
    p.still(Sprite.Glow, from.x, from.y, from.z, 0.14 + u * 0.14, color, 0.8 + u * 0.4);
  }

  private snipeShot(eid: number, target: number): void {
    const { bodies, at, particles: p } = this;
    if (target <= 0 || bodies.height[target] === 0 || !bodies.muzzleOf(eid, 0, at)) return;
    const { x, y, z } = at;
    const toX = bodies.x[target];
    const toY = this.middle(target);
    const toZ = bodies.z[target];
    const look = SPELL_LOOKS[CommandType.Snipe]!;
    p.spawn(Sprite.Beam, { x, y, z, toX, toY, toZ, life: 0.4, size: 0.1, endSize: 0.32, color: 0x9ae8ff, endColor: 0x2a7ac0, gain: 0.8, alpha: 0.5, additive: 0.7 });
    p.spawn(Sprite.Beam, { x, y, z, toX, toY, toZ, life: 0.12, size: 0.17, endSize: 0.03, color: 0xd0f6ff, gain: 1.15 });
    const away = Math.hypot(toX - x, toZ - z) || 1;
    this.effects.muzzle(look, x, y, z, (toX - x) / away, 0, (toZ - z) / away, 0, 0);
    this.effects.strike(look, eid, target, x, y, z, SNIPE_DAMAGE);
    p.spawn(Sprite.Star, { x: toX, y: toY + 0.3, z: toZ + 0.2, life: 0.12, size: 1.5, color: 0xb0f0ff, gain: 1.8 });
  }

  /**
   * Space bends around the hull: rings fall inwards faster and faster, arcs leap over the plates, the ground below lights up. Everybody sees it and has this
   * long to shoot.
   */
  private windsUp(eid: number, u: number): void {
    const { bodies, particles: p, time } = this;
    const x = bodies.x[eid];
    const y = bodies.y[eid] + 0.3;
    const z = bodies.z[eid];
    const r = bodies.radius[eid];
    p.still(Sprite.Pool, x, this.bursts.groundAt(x, z) + 0.05, z, r * (4.8 - u * 1.2), 0x4a9aff, 0.3 + u * 0.6);
    const beats = u * 2 + u * u * 5;
    for (let i = 0; i < 3; i++) {
      const v = (beats + i / 3) % 1;
      this.lines.circle(x, z, r * (2.7 - v * 1.9), 0x9ad4ff, v * (0.35 + u * 0.6), 0.07 + u * 0.05, 0, y - 0.35);
    }
    p.still(Sprite.Shell, x, y, z, r * (3.5 - u * 0.7), 0x6ab4ff, 0.35 + u * 1.1);
    if (u > 0.75) p.still(Sprite.Glow, x, y, z, r * 3 * (u - 0.6), 0xc0e4ff, (u - 0.75) * 4);
    if (this.often(10 + u * 46)) {
      const a = random() * TAU;
      const b = a + 1 + random() * 1.5;
      p.spawn(Sprite.Lightning, { x: x + Math.cos(a) * r, y: y + spread(0.3), z: z + Math.sin(a) * r, toX: x + Math.cos(b) * r * 0.8, toY: y + 0.2 + spread(0.3), toZ: z + Math.sin(b) * r * 0.8, life: 0.08, size: 0.2, color: 0xa8d8ff, gain: 1.7 });
    }
    if (this.often(20 + u * 70)) {
      const a = random() * TAU;
      const life = 0.5 - u * 0.25;
      const ox = Math.cos(a) * r * 2.4;
      const oz = Math.sin(a) * r * 2.4;
      p.spawn(Sprite.Spark, { x: x + ox, y: y + spread(0.6), z: z + oz, vx: -ox / life, vz: -oz / life, life, size: 0.1, color: 0xa8d8ff, gain: 2 });
    }
  }

  /** A ship that is neither here nor there: it is torn out, announces itself where it is going, and falls back into the world. */
  private jumps(eid: number): void {
    const { bodies, particles: p, time } = this;
    const gone = inTransit(eid);
    if (gone !== (this.away[eid] === 1) && hpCurrent[eid] > 0) {
      const x = gone ? bodies.x[eid] : posX[eid] * TILE;
      const z = gone ? bodies.z[eid] : posY[eid] * TILE;
      if (bodies.watched(eid, x, z)) this.effects.warp(x, this.field.heightAt(x, z) + SHIP_HEIGHT, z, gone);
    }
    this.away[eid] = gone ? 1 : 0;
    const left = castStart[eid] + castLength[eid] - time;
    const x = jumpTargetX[eid] * TILE;
    const z = jumpTargetY[eid] * TILE;
    if (!gone || left > HERALD || !bodies.watched(eid, x, z)) return;
    const u = 1 - clamp01(left / HERALD);
    const floor = this.field.heightAt(x, z);
    const y = floor + SHIP_HEIGHT;
    p.still(Sprite.Pool, x, floor + 0.08, z, 1.5 + u * 4, 0x4a9aff, 0.2 + u * 0.6);
    p.still(Sprite.Shell, x, y, z, 0.4 + u * 2.6, 0x8ac4ff, 0.6 + u);
    p.still(Sprite.Star, x, y, z, 0.6 + u * 1.6, 0xc8e8ff, 0.7 + u, 1, 1, time * 5);
    if (!this.often(30 * u)) return;
    const a = random() * TAU;
    p.spawn(Sprite.Lightning, { x, y, z, toX: x + Math.cos(a) * 2 * u, toY: y + spread(0.8), toZ: z + Math.sin(a) * 2 * u, life: 0.08, size: 0.2, color: 0xa8d8ff, gain: 1.6 });
  }

  /** From `at`: an acid jet that widens and brightens as it gets to its full strength, and eats into the roof. */
  private sprays(target: number, strength: number): void {
    const { bodies, particles: p, bursts, time } = this;
    const { x, y, z } = this.at;
    const dx = bodies.x[target] - x;
    const dz = bodies.z[target] - z;
    const away = Math.hypot(dx, dz) || 1;
    const half = Math.max(bodies.halfWidth(target), bodies.radius[target] * 0.5);
    const share = Math.max(0.3, 1 - (half * 0.7) / away);
    const toX = x + dx * share;
    const toZ = z + dz * share;
    const toY = bodies.y[target] + bodies.height[target] * 0.55;
    const thick = 0.12 + strength * 0.3;
    let px = x;
    let py = y;
    let pz = z;
    let last = thick * 0.6;
    for (let i = 1; i <= GUSH; i++) {
      const u = i / GUSH;
      const shiver = Math.sin(time * 31 - u * 13) * 0.05 * u;
      const nx = x + (toX - x) * u - (dz / away) * shiver;
      const ny = y + (toY - y) * u + Math.sin(u * Math.PI) * 0.4;
      const nz = z + (toZ - z) * u + (dx / away) * shiver;
      const wide = thick * (0.6 + u * 0.8) * (1 + Math.sin(time * 40 - u * 17) * 0.16 * u);
      p.link(Sprite.Beam, px, py, pz, nx, ny, nz, wide * 2, 0x4aa010, 0.3, 0.45);
      p.link(Sprite.Cord, px, py, pz, nx, ny, nz, last, 0x62b414, 0.8, 0.95, 0, wide);
      px = nx; py = ny; pz = nz; last = wide;
    }
    // The longer it runs, the thicker it is and the more it foams; it never gets brighter
    const bubbles = 3 + Math.round(strength * 6);
    for (let i = 0; i < bubbles; i++) {
      const u = (time * 2.6 + i * 0.382) % 1;
      const off = Math.sin(i * 2.4 + time * 9) * thick * 0.5;
      p.still(Sprite.Drop, x + (toX - x) * u - (dz / away) * off, y + (toY - y) * u + Math.sin(u * Math.PI) * 0.4 + Math.cos(i * 1.7 + time * 7) * thick * 0.4, z + (toZ - z) * u + (dx / away) * off, thick * (0.3 + (i % 3) * 0.13), i % 2 === 0 ? 0x8ccc30 : 0x3c7a0c, 0.8, 0.95, 0);
    }
    for (let i = 0; i < 2 + strength * 5; i++) {
      // Blisters on the hull: each swells and bursts
      const u = (time * 1.9 + i * 0.618) % 1;
      const a = i * 2.4;
      p.still(Sprite.Drop, toX + Math.cos(a) * half * 0.55, toY + 0.12 + Math.sin(a) * 0.16, toZ + 0.2 + Math.sin(a) * half * 0.45, (0.08 + strength * 0.16) * u, 0x7cbc24, 0.8, 1 - u * u, 0);
    }
    p.still(Sprite.Glow, toX, toY, toZ, 0.8 + strength * 0.9, 0x4c9410, 0.3);
    const floor = bursts.groundAt(toX, toZ);
    if (this.often(16 + strength * 26)) bursts.spray(0xa8e028, toX + spread(0.2), toY, toZ + spread(0.2), dx / away, 0, dz / away, 2, 0.1 + strength * 0.07, floor, 0.4);
    if (this.often(8 + strength * 14)) bursts.fumes(0xb8d868, toX + spread(half * 0.6), toY + 0.1, toZ + spread(half * 0.6), 1);
    if (strength > 0.5 && this.often(5)) bursts.chips(bodies.substance(target).chips, toX, toY, toZ, dx / away, dz / away, 2, 0.08, floor);
  }

  // ---- Ropes ----

  /** A living rope from a mouth to a body, out to share `out` of the way. `wave` is how far it ripples, `sag` how far it hangs through. */
  private rope(from: Point3, target: number, out: number, sag: number, wave: number, thick: number, thin: number, flesh: number, light: number): void {
    const { bodies, particles: p, root: a, tip: b, at } = this;
    a.x = from.x; a.y = from.y; a.z = from.z;
    const dx = bodies.x[target] - a.x;
    const dz = bodies.z[target] - a.z;
    const far = out * Math.max(0, 1 - (bodies.radius[target] * 0.4) / Math.max(0.5, Math.hypot(dx, dz)));
    b.x = a.x + dx * far;
    b.y = a.y + (this.middle(target) - a.y) * out;
    b.z = a.z + dz * far;
    this.sag = sag; this.wave = wave;
    let { x, y, z } = a;
    for (let i = 1; i <= JOINTS; i++) {
      this.along(i / JOINTS);
      const odd = i % 2 === 1;
      p.link(Sprite.Cord, x, y, z, at.x, at.y, at.z, thick + ((thin - thick) * (i - 1)) / JOINTS, odd ? light : flesh, 1.35, 1, 0, thick + ((thin - thick) * i) / JOINTS, odd ? flesh : light);
      x = at.x; y = at.y; z = at.z;
    }
  }

  /** The point at share `u` of the last rope, in `at`. */
  private along(u: number): void {
    const { root: a, tip: b, at } = this;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz) || 1;
    const held = Math.sin(u * Math.PI);
    const side = Math.sin(u * 11 - this.time * 34) * this.wave * held;
    at.x = a.x + dx * u - (dz / length) * side;
    at.y = a.y + (b.y - a.y) * u - held * this.sag;
    at.z = a.z + dz * u + (dx / length) * side;
  }

  /** The end of a rope on its way out: three hooks, open until they have something. */
  private claw(out: number, color: number): void {
    const { root: a, tip: b, particles: p } = this;
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const ux = (b.x - a.x) / length;
    const uz = (b.z - a.z) / length;
    const open = 0.24 * (1 - Math.max(0, out - 0.85) * 5);
    for (let i = -1; i <= 1; i++) p.link(Sprite.Cord, b.x, b.y, b.z, b.x + ux * 0.32 - uz * i * open, b.y + (i === 0 ? 0.14 : -0.05), b.z + uz * 0.32 + ux * i * open, 0.13, color, 1.1, 1, 0, 0.02);
  }

  /** Whoever hangs on the tongue of a Viper. */
  private dragged(eid: number): void {
    const viper = draggedBy[eid];
    const { bodies, at, particles: p, time } = this;
    if (viper <= 0 || hpCurrent[viper] <= 0 || !bodies.muzzleOf(viper, 0, at)) return;
    this.rope(at, eid, 1, 0.05, 0.05, 0.18, 0.13, 0x4a1226, 0x8a2c3c);
    // Wound round its prey
    const { y } = this.tip;
    const r = bodies.radius[eid] * 0.75;
    let x = bodies.x[eid] + Math.cos(time * 2) * r;
    let z = bodies.z[eid] + Math.sin(time * 2) * r;
    for (let i = 1; i <= 6; i++) {
      const nx = bodies.x[eid] + Math.cos(i * 1.05 + time * 2) * r;
      const nz = bodies.z[eid] + Math.sin(i * 1.05 + time * 2) * r;
      p.link(Sprite.Cord, x, y, z, nx, y, nz, 0.13, 0x6a1c30, 1.3, 1, 0);
      x = nx; z = nz;
    }
    if (time - draggedSince[eid] > 0.1 && isAir[eid] === 0 && this.often(26)) this.bursts.dust(bodies.x[eid], this.bursts.groundAt(bodies.x[eid], bodies.z[eid]), bodies.z[eid], 1, 0.4);
  }

  // ---- Whoever suffers them ----

  private ails(eid: number): void {
    const { time } = this;
    if (draggedUntil[eid] > time) this.dragged(eid);
    if (fungalEnd[eid] > time && ++this.held <= MOST_HELD) this.heldDown(eid);
    if (parasiticBombEndTime[eid] > time) this.infested(eid, parasiticBombEndTime[eid] - time);
    if (jammedUntil[eid] > time) this.caged(eid, jammedUntil[eid] - time);
    if (armorShredEnd[eid] > time) this.flayed(eid, armorShredEnd[eid] - time);
    if (time - this.blackout[eid] < BLACKOUT && this.often(9)) this.arc(eid, 0xa8d8ff);
    if (blindingCloudEndTime[eid] > time && this.often(5)) {
      const { bodies } = this;
      const o = this.particles.draft();
      o.x = bodies.x[eid] + spread(0.15); o.y = bodies.y[eid] + bodies.height[eid] * 0.9; o.z = bodies.z[eid] + spread(0.15); o.vy = 0.35; o.life = 0.6;
      o.size = 0.2; o.endSize = 0.45; o.color = 0x2a2238; o.alpha = 0.6; o.additive = 0; o.spin = spread(1);
      this.particles.emit(Sprite.Smoke);
    }
  }

  private arc(eid: number, color: number): void {
    const { bodies } = this;
    const a = random() * TAU;
    const ox = Math.cos(a) * bodies.radius[eid] * 0.8;
    const oz = Math.sin(a) * bodies.radius[eid] * 0.8;
    const x = bodies.x[eid];
    const y = this.middle(eid);
    const z = bodies.z[eid];
    const o = this.particles.draft();
    o.x = x + ox; o.y = y + spread(0.2); o.z = z + oz; o.toX = x - ox; o.toY = y + bodies.height[eid] * 0.4; o.toZ = z - oz; o.life = 0.09; o.size = 0.15;
    o.color = color; o.gain = 1.6;
    this.particles.emit(Sprite.Lightning);
  }

  /** Threads that have grown out of the ground hold the feet; they tear when their time is over. */
  private heldDown(eid: number): void {
    const { bodies, particles: p, time } = this;
    const left = fungalEnd[eid] - time;
    const hold = Math.min(smooth((WEB_STAYS - left) / 0.22), smooth(left / 0.25));
    const x = bodies.x[eid];
    const z = bodies.z[eid];
    const r = bodies.radius[eid];
    const foot = bodies.y[eid] + (isAir[eid] === 1 ? -0.35 : 0.02);
    const o = p.draft();
    o.additive = o.angle = 0;
    for (let i = 0; i < 5; i++) {
      const c = Math.cos(i * (TAU / 5) + eid * 0.7);
      const s = Math.sin(i * (TAU / 5) + eid * 0.7);
      const out = r * 1.25 + 0.18;
      const bend = r * 0.95 + Math.sin(time * 7 + i * 2.1 + eid) * 0.05;
      const up = bodies.height[eid] * (0.3 + (i % 3) * 0.09) * hold;
      o.x = x + c * out; o.y = foot; o.z = z + s * out; o.toX = x + c * bend; o.toY = foot + up; o.toZ = z + s * bend;
      o.size = 0.16; o.endSize = 0.1; o.color = 0x857d48; o.endColor = 0xb4aa70; o.alpha = 1;
      p.show(Sprite.Cord);
      o.x = o.toX; o.y = o.toY; o.z = o.toZ; o.toX = x + (c - s * 0.7) * r * 0.45; o.toY = foot + up * 1.5; o.toZ = z + (s + c * 0.7) * r * 0.45;
      o.size = 0.1; o.endSize = 0.025; o.color = 0xb4aa70; o.endColor = 0xe0d8a0; o.alpha = hold;
      p.show(Sprite.Cord);
    }
    if (this.often(3)) this.puff(x + spread(r), foot + 0.2, z + spread(r), 0.22, 0xa8a868, 0.3);
  }

  private puff(x: number, y: number, z: number, size: number, color: number, alpha: number): void {
    const o = this.particles.draft();
    o.x = x; o.y = y; o.z = z; o.vx = spread(0.25); o.vy = 0.3; o.vz = spread(0.25); o.life = 0.55; o.size = size; o.endSize = size * 2.4;
    o.color = color; o.alpha = alpha; o.additive = 0; o.drag = 1.5; o.spin = spread(1);
    this.particles.emit(Sprite.Smoke);
  }

  /** A swarm hatches on its host and flies about it as far as it bites others. */
  private infested(eid: number, left: number): void {
    const { bodies, particles: p, time } = this;
    const x = bodies.x[eid];
    const y = bodies.y[eid] + 0.15;
    const z = bodies.z[eid];
    const top = y + bodies.height[eid] * 0.6;
    const out = PARASITIC_BOMB_RADIUS * clamp01((PARASITIC_BOMB_DURATION - left) / 0.5 + 0.12) * smooth(left / 0.4);
    const beat = 1 + Math.sin(time * 17) * 0.16;
    p.still(Sprite.Glow, x, top, z, 1.1 * beat, 0xff3aa8, 0.8);
    p.still(Sprite.Drop, x, top, z, 0.36 * beat, 0xb82a78, 1.1, 1, 0);
    this.lines.circle(x, z, out, 0xff4ab0, 0.5, 0.06, 0.45, y - 0.3);
    const o = p.draft();
    o.angle = 0;
    for (let i = 0; i < 34; i++) {
      // Every mite has an uneven orbit of its own, so that it is a swarm and not a wheel; behind it the air is streaked
      const own = (i * 0.618) % 1;
      const r = out * (0.2 + 0.74 * own + Math.sin(time * (2.1 + own) + i) * 0.1);
      const way = i % 3 === 0 ? -1 : 1;
      const a = time * way * (3.2 - own * 1.4) + i * 2.4;
      const my = y + Math.sin(time * 5 + i * 1.7) * 0.35;
      const mx = x + Math.cos(a) * r;
      const mz = z + Math.sin(a) * r;
      const b = a - way * (0.2 + 0.24 * (1 - own));
      o.x = x + Math.cos(b) * r; o.y = o.toY = my; o.z = z + Math.sin(b) * r; o.toX = mx; o.toZ = mz;
      o.size = 0.03; o.endSize = 0.12; o.color = 0xff4ab0; o.gain = 0.9; o.alpha = 0.5; o.additive = 0.6;
      p.show(Sprite.Beam);
      o.x = mx; o.z = mz; o.size = o.endSize = 0.2; o.color = i % 4 === 0 ? 0xffb0e0 : 0xc02a7a; o.gain = 1.3; o.alpha = 1; o.additive = 0.1;
      p.show(Sprite.Drop);
    }
    if (this.often(26)) this.puff(x + spread(2.2) * out / 3, y + spread(0.3), z + spread(2.2) * out / 3, 0.5, 0x7a1850, 0.32);
  }

  /** A cage of light: four posts and two frames, and a bar that runs up and down between them. */
  private caged(eid: number, left: number): void {
    const { bodies, particles: p, time } = this;
    const x = bodies.x[eid];
    const z = bodies.z[eid];
    // It fails in fits towards its end
    const lit = left < 1.2 && Math.sin(time * 40) < 0 ? 0.35 : 1;
    const r = (bodies.radius[eid] * 1.15 + 0.2) * (2 - clamp01((INTERFERENCE.duration - left) / 0.25));
    const low = bodies.y[eid] + (isAir[eid] === 1 ? -0.25 : 0.05);
    const high = low + bodies.height[eid] * 1.15 + 0.3;
    const bar = low + (high - low) * (0.5 + 0.5 * Math.sin(time * 4));
    let ax = x + Math.cos(time * 0.6) * r;
    let az = z + Math.sin(time * 0.6) * r;
    for (let i = 1; i <= 4; i++) {
      const bx = x + Math.cos(time * 0.6 + i * (TAU / 4)) * r;
      const bz = z + Math.sin(time * 0.6 + i * (TAU / 4)) * r;
      p.link(Sprite.Beam, ax, low, az, ax, high, az, 0.13, 0xffc040, 1.2 * lit);
      p.link(Sprite.Beam, ax, low, az, bx, low, bz, 0.09, 0xffb030, 0.9 * lit);
      p.link(Sprite.Beam, ax, high, az, bx, high, bz, 0.09, 0xffb030, 0.9 * lit);
      p.link(Sprite.Beam, ax, bar, az, bx, bar, bz, 0.05, 0xffe8a0, 1.2 * lit, 0.6);
      p.still(Sprite.Glow, ax, high, az, 0.3, 0xffd070, 1.1 * lit);
      ax = bx; az = bz;
    }
    if (this.often(4)) this.arc(eid, 0xffd070);
  }

  /** Plates torn open: a broken ring in the red of the missile, and splinters that keep coming off. */
  private flayed(eid: number, left: number): void {
    const { bodies, bursts } = this;
    const x = bodies.x[eid];
    const z = bodies.z[eid];
    const r = bodies.radius[eid];
    // Quieter than the mark of a bile: it lasts long, and there is nothing to run from
    const alpha = Math.min(1, left / 0.8) * 0.42;
    if (isAir[eid] === 1) this.lines.circle(x, z, r * 1.05, 0xd84030, alpha, 0.06, 0.4, bodies.y[eid] - 0.15);
    else this.decals.add(Decal.Hover, x, z, r * 1.2 + 0.06, 0xd84030, alpha);
    if (!this.often(2.2)) return;
    const y = this.middle(eid);
    const a = random() * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    bursts.chips(bodies.substance(eid).chips, x + c * r * 0.6, y, z + s * r * 0.6, -c, -s, 2, 0.07, bursts.groundAt(x, z));
    this.particles.spawn(Sprite.Spark, { x: x + c * r * 0.6, y, z: z + s * r * 0.6, vx: c * 1.4, vy: 1.2, vz: s * 1.4, life: 0.35, size: 0.1, color: 0xff7a40, gain: 2.2, gravity: 8 });
  }

  /** Feelers on the head of somebody whose mind is no longer its own. */
  private crown(eid: number): void {
    const { bodies, particles: p, time } = this;
    const x = bodies.x[eid];
    const y = bodies.y[eid] + bodies.height[eid] * 0.95;
    const z = bodies.z[eid];
    const r = bodies.radius[eid] * 0.7;
    p.still(Sprite.Glow, x, y, z, 0.8 + r + Math.sin(time * 11) * 0.15, 0x30e8b8, 0.7);
    for (let i = 0; i < 5; i++) {
      const a = i * (TAU / 5) + Math.sin(time * 3 + i) * 0.25;
      p.link(Sprite.Cord, x, y + 0.12, z, x + Math.cos(a) * r, y - bodies.height[eid] * 0.35, z + Math.sin(a) * r, 0.12, 0x2a7a6c, 1.3, 1, 0, 0.03, 0x7affdc);
    }
  }

  // ---- Broken off ----

  /** The cast came to nothing: its light goes out with a cough, so that both sides see that it was stopped. `u`: how far it had got. */
  private broken(eid: number, ability: number, stage: number, u: number): void {
    const { bodies, at } = this;
    const color = SPILL[ability];
    if (color === undefined || bodies.height[eid] === 0 || !bodies.watched(eid, bodies.x[eid], bodies.z[eid])) return;
    const jump = ability === CommandType.TacticalJump;
    if (jump || !bodies.muzzleOf(eid, ability === CommandType.Yamato ? YAMATO_MUZZLE : 0, at)) { at.x = bodies.x[eid]; at.y = this.middle(eid); at.z = bodies.z[eid]; }
    const { x, y, z } = at;
    const target = this.aimedAt[eid];
    const roped = ability === CommandType.Abduct || ability === CommandType.NeuralParasite;
    if (target > 0 && bodies.height[target] > 0 && (roped || ability === CommandType.Snipe)) this.snaps(x, y, z, target, color, roped ? (stage === CastStage.Prepare ? Math.max(0.2, u) : 1) : 0);
    this.fizzle(x, y, z, color, jump ? 2.2 : ability === CommandType.Yamato ? 1.5 : 1);
  }

  private fizzle(x: number, y: number, z: number, color: number, size = 1): void {
    const { particles: p, bursts, at } = this;
    p.spawn(Sprite.Ring, { x, y, z, life: 0.3, size: size * 1.2, endSize: size * 0.2, color, gain: 0.8, alpha: 0.5 });
    p.spawn(Sprite.Glow, { x, y, z, life: 0.22, size: size * 1.1, endSize: 0.1, color, gain: 0.8 });
    at.x = x; at.y = y; at.z = z;
    bursts.sparks(at, 8 * size, color, 2);
    for (let i = Math.max(3, bursts.some(5 * size)); i > 0; i--) {
      p.spawn(Sprite.Smoke, { x: x + spread(0.2 * size), y, z: z + spread(0.2 * size), vx: spread(0.5), vy: 0.6 + random() * 0.6, vz: spread(0.5), life: 0.7 + random() * 0.4, size: 0.25 * size, endSize: 0.8 * size, color: 0x5a5854, alpha: 0.5, additive: 0, drag: 1.4, spin: spread(1.2) });
    }
  }

  /** A rope that was `out` this far drops to the ground in pieces; with 0 it is a line of sight that falls to dust. */
  private snaps(x: number, y: number, z: number, target: number, color: number, out: number): void {
    const { bodies, particles: p } = this;
    const dx = (bodies.x[target] - x) * (out || 1);
    const dy = (this.middle(target) - y) * (out || 1);
    const dz = (bodies.z[target] - z) * (out || 1);
    for (let i = 0; i < 12; i++) {
      const k = (i + random() * 0.6) / 12;
      const at = { x: x + dx * k, y: y + dy * k, z: z + dz * k };
      if (out > 0) p.spawn(Sprite.Drop, { ...at, vx: spread(1), vy: 0.6, vz: spread(1), life: 0.6, size: 0.18, endSize: 0.08, color, gain: 0.6, additive: 0, gravity: 9, floor: this.bursts.groundAt(at.x, at.z) });
      else p.spawn(Sprite.Spark, { ...at, vx: spread(0.4), vy: 0.2, vz: spread(0.4), life: 0.3 + random() * 0.2, size: 0.1, color, gain: 1.6, gravity: 5 });
    }
  }
}
