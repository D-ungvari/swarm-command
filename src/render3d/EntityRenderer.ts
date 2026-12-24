import { digState, jammedUntil, zoneState } from '../ecs/components';
import type { MapData } from '../map/MapData';
import { Vector3 } from 'three';
import {
  BuildingType, BuildState, CommandMode, Faction, isHatchType, MAX_ENTITIES, ResourceType, SiegeMode, TILE_SIZE, TileType, UnitType, WorkerState,
} from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import {
  addonPending, addonProgress, addonTimeTotal, addonType, atkCooldown, atkLastTime, BUILDING, builderEid, buildingType, buildProgress, buildState, burrowed, cloaked, commandMode, deathTime,
  depotLowered, faction, HEALTH, hellbatMode, hpCurrent, hpMax, isAir, larvaCount, loadedInto, morphProgress, morphTarget, morphTimeTotal, moveSpeed,
  POSITION, posX, posY, PROD_QUEUE_MAX, prodProgress, prodQueue, prodQueueLen, prodQueueProgress, prodQueueTimeTotal, prodSlot2UnitType, prodTimeTotal,
  prodUnitType, RESOURCE, vanished, resourceRemaining, resourceType, revealed, siegeMode, stimEndTime, targetEntity, unitType, UNIT_TYPE, upgradingTo,
  workerCarrying, workerState, workerTargetEid, movePathIndex, RENDERABLE,
} from '../ecs/components';
import { hasComponentsIncludingDead, type World } from '../ecs/world';
import { isTileVisible } from '../systems/FogSystem';
import { isZergStructure, LANDS_WHEN_ALTERNATE, propModel, SLOW_TURN, structureModel, TURRETED, unitModel } from './entityModels';
import type { CombatEffects } from './fx/CombatEffects';
import { Decal, type GroundDecals } from './fx/GroundDecals';
import { type AnimState, type Model, transformPoint } from './kit';
import type { InstanceLook, ModelField } from './ModelField';
import { teamColor } from './TeamColors';
import type { WorldCamera } from './WorldCamera';
import type { TerrainField } from './world/TerrainField';

const DEFAULT_HOVER = 2.6;
const TELEPORT_TILES = 2.5;
const CORPSE_SECONDS = 1.1;
const CORPSE_SINK_SECONDS = 1.2;

interface Corpse {
  model: Model; x: number; y: number; z: number; yaw: number; start: number; faction: number; seed: number; air: boolean; alt: number; stride: number;
}

export interface FrameContext {
  world: World;
  playerFaction: Faction;
  /** Interpolated simulation time in seconds. */
  time: number;
  /** Interpolation between the last two ticks. */
  alpha: number;
  /** Simulation seconds since the previous frame. */
  dt: number;
  fogEnabled: boolean;
}

function approach(current: number, target: number, step: number): number {
  return current < target ? Math.min(target, current + step) : Math.max(target, current - step);
}

function wrapAngle(a: number): number {
  return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
}

/** Turns simulation state into posed, lit models, and answers "what is under the cursor". */
export class EntityRenderer {
  // Interpolated draw state, indexed by entity
  readonly x = new Float32Array(MAX_ENTITIES);
  readonly z = new Float32Array(MAX_ENTITIES);
  readonly y = new Float32Array(MAX_ENTITIES);
  /** Model height and radius actually used this frame. */
  readonly height = new Float32Array(MAX_ENTITIES);
  readonly radius = new Float32Array(MAX_ENTITIES);
  /** 1 when the entity was drawn this frame. */
  readonly drawn = new Uint8Array(MAX_ENTITIES);
  private readonly previousX = new Float32Array(MAX_ENTITIES);
  private readonly previousY = new Float32Array(MAX_ENTITIES);
  private readonly yaw = new Float32Array(MAX_ENTITIES);
  private readonly turn = new Float32Array(MAX_ENTITIES);
  private readonly stride = new Float32Array(MAX_ENTITIES);
  private readonly move = new Float32Array(MAX_ENTITIES);
  private readonly combat = new Float32Array(MAX_ENTITIES);
  private readonly aim = new Float32Array(MAX_ENTITIES);
  private readonly alt = new Float32Array(MAX_ENTITIES);
  private readonly work = new Float32Array(MAX_ENTITIES);
  private readonly busy = new Float32Array(MAX_ENTITIES);
  private readonly flash = new Float32Array(MAX_ENTITIES);
  private readonly lastHp = new Float32Array(MAX_ENTITIES);
  private readonly lastAttack = new Float32Array(MAX_ENTITIES);
  private readonly generation = new Int32Array(MAX_ENTITIES).fill(-1);
  private readonly remembered = new Uint8Array(MAX_ENTITIES);
  private readonly constructing = new Uint8Array(MAX_ENTITIES);
  private corpses: Corpse[] = [];
  private effects!: CombatEffects;
  private decals!: GroundDecals;
  private field!: TerrainField;
  private map!: MapData;
  /** Tiles holding a gas building this frame; the geyser under it is not drawn. */
  private readonly tapped = new Set<number>();
  private sparkClock = 0;

  private readonly state: AnimState = {
    time: 0, seed: 0, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, contactAt: 0.119, chained: 1, combat: 0, aim: 0, alt: 0, work: 0, cargo: 0,
    death: 0, build: 1, busy: 0, health: 1,
  };
  private readonly look: { -readonly [K in keyof InstanceLook]: InstanceLook[K] } = { team: teamColor(0) };
  private readonly point = new Vector3();

  constructor(private readonly models: ModelField, private readonly view: WorldCamera) {
    view.pickEntity = (sx, sy, tolerance, accept) => this.pick(sx, sy, tolerance, accept);
    view.entityScreenBounds = (eid) => this.screenBounds(eid);
  }

  attach(map: MapData, field: TerrainField, effects: CombatEffects, decals: GroundDecals): void {
    this.map = map;
    this.field = field;
    this.effects = effects;
    this.decals = decals;
  }

  /** Call right before each simulation tick. */
  capturePositions(world: World): void {
    const n = world.nextEid;
    this.previousX.set(posX.subarray(0, n));
    this.previousY.set(posY.subarray(0, n));
  }

  private reset(world: World, eid: number): void {
    this.generation[eid] = world.generation[eid];
    this.previousX[eid] = posX[eid];
    this.previousY[eid] = posY[eid];
    this.x[eid] = posX[eid] / TILE_SIZE;
    this.z[eid] = posY[eid] / TILE_SIZE;
    // New units face the camera, slightly varied
    this.yaw[eid] = ((eid * 37) % 100) / 100 - 0.5;
    this.move[eid] = this.combat[eid] = this.aim[eid] = this.alt[eid] = this.work[eid] = this.busy[eid] = this.flash[eid] = this.stride[eid] = this.turn[eid] = 0;
    this.lastHp[eid] = hpCurrent[eid];
    this.lastAttack[eid] = atkLastTime[eid];
    this.remembered[eid] = 0;
    this.height[eid] = 0;
  }

  private resetState(time: number, eid: number): AnimState {
    const s = this.state;
    s.seed = ((eid * 73) % 97) / 97;
    s.time = time + s.seed * 7;
    s.move = 0; s.stride = 0; s.turn = 0; s.sinceAttack = 99; s.attackPeriod = 1; s.contactAt = 0.119; s.chained = 1; s.combat = 0; s.aim = 0; s.alt = 0; s.work = 0; s.cargo = 0;
    s.death = 0; s.build = 1; s.busy = 0; s.health = 1;
    return s;
  }

  private resetLook(owner: number): typeof this.look {
    const l = this.look;
    l.team = teamColor(owner);
    l.clipY = undefined;
    l.fade = l.flash = l.shimmer = 0;
    return l;
  }

  render(ctx: FrameContext): void {
    const { world } = ctx;
    this.drawn.fill(0, 0, world.nextEid);
    this.constructing.fill(0, 0, world.nextEid);
    this.sparkClock += ctx.dt;
    this.tapped.clear();
    const needed = POSITION | HEALTH;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponentsIncludingDead(world, eid, BUILDING)) continue;
      if (hpCurrent[eid] > 0 && (buildingType[eid] === BuildingType.Refinery || buildingType[eid] === BuildingType.Extractor)) {
        this.tapped.add(Math.floor(posY[eid] / TILE_SIZE) * this.map.cols + Math.floor(posX[eid] / TILE_SIZE));
      }
      if (buildState[eid] === BuildState.UnderConstruction && builderEid[eid] > 0 && hpCurrent[eid] > 0) this.constructing[builderEid[eid]] = 1;
    }
    const seen = this.view.visibleTiles(5);
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponentsIncludingDead(world, eid, needed)) continue;
      if (this.generation[eid] !== world.generation[eid]) this.reset(world, eid);
      const dead = deathTime[eid] > 0 || hpCurrent[eid] <= 0;
      this.interpolate(eid, ctx.alpha);
      const x = this.x[eid];
      const z = this.z[eid];
      const onScreen = x > seen.left && x < seen.right && z > seen.top && z < seen.bottom;
      if (hasComponentsIncludingDead(world, eid, RESOURCE) && !hasComponentsIncludingDead(world, eid, BUILDING)) {
        if (!dead && onScreen) this.drawResource(ctx, eid);
      } else if (hasComponentsIncludingDead(world, eid, BUILDING)) {
        if (this.isVisible(ctx, eid, true)) {
          if (dead) this.die(ctx, eid, true); else this.drawStructure(ctx, eid, onScreen);
        }
      } else if (hasComponentsIncludingDead(world, eid, UNIT_TYPE | RENDERABLE)) {
        if (loadedInto[eid] > 0 && this.drawn[loadedInto[eid]] === 1 && buildingType[loadedInto[eid]] === BuildingType.Bunker && !dead && this.fired(eid)) this.shootFrom(eid, loadedInto[eid]);
        if (loadedInto[eid] > 0) { this.previousX[eid] = posX[eid]; this.previousY[eid] = posY[eid]; continue; }
        if (!this.isVisible(ctx, eid, false)) { this.trackQuietly(eid); continue; }
        if (dead) this.die(ctx, eid, false); else this.drawUnit(ctx, eid, onScreen);
      }
    }
    this.drawCorpses(ctx);
  }

  private interpolate(eid: number, alpha: number): void {
    const dx = posX[eid] - this.previousX[eid];
    const dy = posY[eid] - this.previousY[eid];
    const jump = Math.abs(dx) + Math.abs(dy) > TELEPORT_TILES * TILE_SIZE;
    const t = jump ? 1 : alpha;
    this.x[eid] = (this.previousX[eid] + dx * t) / TILE_SIZE;
    this.z[eid] = (this.previousY[eid] + dy * t) / TILE_SIZE;
    // Even-sized footprints are centred on a tile corner; the simulation stores the tile centre
    const def = buildingType[eid] > 0 ? BUILDING_DEFS[buildingType[eid]] : undefined;
    if (def && def.tileWidth % 2 === 0) this.x[eid] -= 0.5;
    if (def && def.tileHeight % 2 === 0) this.z[eid] -= 0.5;
  }

  private trackQuietly(eid: number): void {
    this.lastAttack[eid] = atkLastTime[eid];
    this.lastHp[eid] = hpCurrent[eid];
  }

  private isVisible(ctx: FrameContext, eid: number, structure: boolean): boolean {
    const owner = faction[eid];
    if (owner === ctx.playerFaction || !ctx.fogEnabled || owner === Faction.None) {
      if ((structure && burrowed[eid] === 0) || owner === ctx.playerFaction || owner === Faction.None) return true;
    }
    // A burrowed tumor is hidden like any burrowed unit
    if (structure && owner !== ctx.playerFaction && owner !== Faction.None && burrowed[eid] === 1 && revealed[eid] !== 1) return false;
    const inSight = !ctx.fogEnabled || isTileVisible(posX[eid], posY[eid]);
    if (structure) {
      // Scouted structures stay on the map until someone looks again
      if (inSight) this.remembered[eid] = 1;
      return this.remembered[eid] === 1;
    }
    if (!inSight) return false;
    return !((cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] !== 1);
  }

  private drawResource(ctx: FrameContext, eid: number): void {
    const gas = resourceType[eid] === ResourceType.Gas;
    if (gas && !this.isGeyserAnchor(eid)) return;
    const model = propModel(gas ? 'geyser' : (['mineralA', 'mineralB', 'mineralC'] as const)[eid % 3]);
    if (!model) return;
    const s = this.resetState(ctx.time, eid);
    s.health = hpMax[eid] > 0 ? Math.max(0.05, resourceRemaining[eid] / hpMax[eid]) : 1;
    const y = this.field.heightAt(this.x[eid], this.z[eid]);
    this.models.add(model, s, this.x[eid], y, this.z[eid], gas ? 0 : ((eid * 29) % 7) * 0.12 - 0.36, this.resetLook(0));
    this.remember(eid, model, y);
  }

  /** A geyser is a 2x2 block of resource tiles; its bottom-right tile carries the model for all four. */
  private isGeyserAnchor(eid: number): boolean {
    const col = Math.floor(posX[eid] / TILE_SIZE);
    const row = Math.floor(posY[eid] / TILE_SIZE);
    const gasAt = (c: number, r: number): boolean => c >= 0 && r >= 0 && this.map.tiles[r * this.map.cols + c] === TileType.Gas;
    let left = 0;
    let up = 0;
    while (gasAt(col - left - 1, row)) left++;
    while (gasAt(col, row - up - 1)) up++;
    if (left % 2 === 0 || up % 2 === 0 || this.tapped.has(row * this.map.cols + col)) return false;
    this.x[eid] -= 0.5;
    this.z[eid] -= 0.5;
    return true;
  }

  private remember(eid: number, model: Model, y: number): void {
    this.y[eid] = y;
    this.height[eid] = model.meta.height;
    this.radius[eid] = model.meta.radius;
    this.drawn[eid] = 1;
  }

  private drawStructure(ctx: FrameContext, eid: number, onScreen: boolean): void {
    const type = buildingType[eid];
    const model = structureModel(type);
    if (!model) return;
    const def = BUILDING_DEFS[type];
    const x = this.x[eid];
    const z = this.z[eid];
    const y = type === BuildingType.Rock ? this.field.heightAt(x, z) : this.field.heightAt(x, z);
    const zerg = isZergStructure(type);
    const building = buildState[eid] === BuildState.UnderConstruction;
    const progress = building ? Math.max(0, Math.min(1, buildProgress[eid])) : 1;
    const health = hpMax[eid] > 0 ? hpCurrent[eid] / hpMax[eid] : 1;
    this.noteDamage(eid, ctx.dt);
    this.remember(eid, model, y);
    if (!onScreen) { this.trackQuietly(eid); return; }

    const working = !building && (prodUnitType[eid] > 0 || prodSlot2UnitType[eid] > 0 || prodQueueLen[eid] > 0 || upgradingTo[eid] > 0 || addonPending[eid] > 0);
    this.busy[eid] = approach(this.busy[eid], working ? 1 : 0, ctx.dt * 2);
    this.alt[eid] = approach(this.alt[eid], depotLowered[eid], ctx.dt * 2.2);
    const s = this.resetState(ctx.time, eid);
    s.busy = this.busy[eid];
    s.alt = this.alt[eid];
    s.build = progress;
    s.health = health;
    this.applyAttack(ctx, eid, s, 0);
    const look = this.resetLook(type === BuildingType.Rock ? Faction.None : faction[eid]);
    look.flash = this.flash[eid];
    if (building && !zerg) look.clipY = y + Math.max(0.06, progress * model.meta.height * 1.02);
    const yaw = type === BuildingType.Rock ? ((eid * 13) % 4) * (Math.PI / 2) : 0;
    const offset = this.models.add(model, s, x, y, z, yaw, look);
    if (this.fired(eid)) this.shoot(ctx, eid, model, offset, false);

    const size = Math.max(def?.tileWidth ?? 1, def?.tileHeight ?? 1);
    if (building) {
      const name = zerg ? 'buildCocoon' : 'bunkerScaffold';
      const helper = propModel(name);
      const shrink = zerg ? 1 - Math.max(0, (progress - 0.55) / 0.45) : 1;
      if (helper && shrink > 0.02 && type !== BuildingType.Rock) {
        const h = this.resetState(ctx.time, eid);
        h.busy = 1;
        this.models.add(helper, h, x, y, z, 0, this.resetLook(faction[eid]), (size / 3) * (zerg ? 0.55 + 0.45 * shrink : 1) * Math.max(0.02, Math.min(1, shrink * 3)));
      }
      if (!zerg && Math.random() < ctx.dt * 7) {
        const a = Math.random() * 4 | 0;
        const u = (Math.random() - 0.5) * size * 0.85;
        const edge = size * 0.43;
        this.effects.spark({ x: x + (a === 0 ? edge : a === 1 ? -edge : u), y: y + progress * model.meta.height * 0.95, z: z + (a === 2 ? edge : a === 3 ? -edge : u) });
      }
    } else if (health < 0.67 && type !== BuildingType.Rock) {
      this.effects.burning(x, y, z, size * 0.5, 1 - health, !zerg, ctx.dt);
    }
    if (type !== BuildingType.Rock) this.decals.add(Decal.Contact, x, z, size * 0.72, 0, 0.75);
    const addonKind = addonType[eid] || addonPending[eid];
    if (addonKind > 0) {
      const addon = propModel(addonKind === 1 ? 'techLab' : 'reactor');
      if (addon) {
        const a = this.resetState(ctx.time, eid);
        a.busy = this.busy[eid];
        const ax = x + size / 2 + 1;
        const az = z + size / 2 - 1;
        const ay = this.field.heightAt(ax, az);
        const addonLook = this.resetLook(faction[eid]);
        if (addonPending[eid] > 0) {
          a.build = 1 - addonProgress[eid] / addonTimeTotal[eid];
          addonLook.clipY = ay + Math.max(0.05, a.build * addon.meta.height);
        }
        this.models.add(addon, a, ax, ay, az, 0, addonLook);
      }
    }
    if (isHatchType(type) && !building) this.drawBrood(ctx, eid, x, z);
  }

  /** Larvae and eggs lie in front of their hatchery. */
  private drawBrood(ctx: FrameContext, eid: number, x: number, z: number): void {
    const larva = propModel('larva');
    const egg = propModel('egg');
    let slot = 0;
    const place = (): { x: number; z: number } => {
      const row = (slot / 5) | 0;
      const col = slot % 5;
      slot++;
      return { x: x + (col - 2) * 0.85 + (row % 2) * 0.4, z: z + 3.1 + row * 0.7 };
    };
    if (egg) {
      const count = Math.min(PROD_QUEUE_MAX, prodQueueLen[eid]);
      const drawEgg = (remaining: number, total: number): void => {
        const at = place();
        const s = this.resetState(ctx.time, eid + slot * 11);
        s.busy = total > 0 ? 1 - Math.max(0, remaining) / total : 0;
        const y = this.field.heightAt(at.x, at.z);
        this.models.add(egg, s, at.x, y, at.z, slot * 0.7, this.resetLook(faction[eid]));
        this.decals.add(Decal.Contact, at.x, at.z, 0.4, 0, 0.8);
      };
      if (prodUnitType[eid] > 0) drawEgg(prodProgress[eid], prodTimeTotal[eid]);
      for (let i = 0; i < count; i++) {
        const q = eid * PROD_QUEUE_MAX + i;
        if (prodQueue[q] > 0 && prodQueueTimeTotal[q] > 0) drawEgg(prodQueueProgress[q], prodQueueTimeTotal[q]);
      }
    }
    if (larva) {
      const count = Math.min(19, larvaCount[eid]);
      for (let i = 0; i < count; i++) {
        const at = place();
        const wander = ctx.time * 0.35 + i * 2.1 + eid;
        const lx = at.x + Math.sin(wander) * 0.22;
        const lz = at.z + Math.cos(wander * 0.8) * 0.16;
        const s = this.resetState(ctx.time, eid + i * 7);
        s.move = 1;
        s.stride = ctx.time * 0.4;
        this.models.add(larva, s, lx, this.field.heightAt(lx, lz), lz, wander + Math.PI / 2, this.resetLook(faction[eid]));
        this.decals.add(Decal.Contact, lx, lz, 0.24, 0, 0.7);
      }
    }
  }

  drawProp(model: Model, x: number, z: number, owner: number, time: number): void {
    this.models.add(model, this.resetState(time, 1), x, this.field.heightAt(x, z), z, 0, this.resetLook(owner));
  }

  /** See-through structure that does not stand yet: under the cursor, or waiting for its builder. */
  drawPlacement(type: number, x: number, z: number, valid: boolean, owner: number, fade = 0.35): void {
    const model = structureModel(type);
    if (!model) return;
    const look = this.resetLook(owner);
    look.fade = fade;
    look.shimmer = valid ? 2 : 3;
    this.models.add(model, this.resetState(0, 1), x, this.field.heightAt(x, z), z, 0, look);
  }

  private noteDamage(eid: number, dt: number): void {
    if (hpCurrent[eid] < this.lastHp[eid] - 0.4) this.flash[eid] = 1;
    this.lastHp[eid] = hpCurrent[eid];
    this.flash[eid] = Math.max(0, this.flash[eid] - dt * 9);
  }

  /** Alternate form 0..1: siege, burrow, hellbat, landed. */
  private alternate(eid: number): number {
    const siege = siegeMode[eid];
    // Packing leaves siege mode, so only "sieged" and "unpacking into siege" count
    return siege === SiegeMode.Sieged || siege === SiegeMode.Unpacking || burrowed[eid] === 1 || digState[eid] === 1 || zoneState[eid] === 1 || zoneState[eid] === 2 || hellbatMode[eid] === 1 ? 1 : 0;
  }

  private drawUnit(ctx: FrameContext, eid: number, onScreen: boolean): void {
    const type = unitType[eid];
    const model = unitModel(type);
    if (!model) return;
    const { dt } = ctx;
    const x = this.x[eid];
    const z = this.z[eid];
    this.noteDamage(eid, dt);

    // Motion from the simulation step, so it is exact at any frame rate
    const vx = (posX[eid] - this.previousX[eid]) / TILE_SIZE * 60;
    const vz = (posY[eid] - this.previousY[eid]) / TILE_SIZE * 60;
    const speed = Math.hypot(vx, vz);
    const travelling = speed > 0.25 && speed < 40;
    const full = Math.max(1, moveSpeed[eid] / TILE_SIZE);
    if (dt > 0) {
      this.move[eid] += (Math.min(1, travelling ? speed / full + 0.15 : 0) - this.move[eid]) * (1 - Math.exp(-dt * 14));
      if (travelling) this.stride[eid] = (this.stride[eid] + speed * dt) % 4096;
    }

    const target = targetEntity[eid];
    const fighting = target > 0 && hpCurrent[target] > 0 && ctx.time - atkLastTime[eid] < Math.max(0.7, (atkCooldown[eid] / 1000) * 1.3) && atkLastTime[eid] > 0;
    let targetYaw = this.yaw[eid];
    if (fighting) targetYaw = Math.atan2(this.x[target] - x, this.z[target] - z);
    let desired = this.yaw[eid];
    if (travelling) desired = Math.atan2(vx, vz);
    else if (fighting && !TURRETED.has(type)) desired = targetYaw;
    else if (hasWork(eid, this.constructing[eid]) && workerTargetEid[eid] > 0) desired = Math.atan2(this.x[workerTargetEid[eid]] - x, this.z[workerTargetEid[eid]] - z);
    if (dt > 0) {
      const rate = SLOW_TURN[type];
      const delta = wrapAngle(desired - this.yaw[eid]);
      const step = rate ? Math.max(-rate * dt, Math.min(rate * dt, delta)) : delta * (1 - Math.exp(-dt * 22));
      this.yaw[eid] = wrapAngle(this.yaw[eid] + step);
      this.turn[eid] += (Math.max(-4, Math.min(4, step / dt)) - this.turn[eid]) * (1 - Math.exp(-dt * 7));
      this.combat[eid] = approach(this.combat[eid], fighting ? 1 : 0, dt * (fighting ? 9 : 2.2));
      const aimAt = fighting ? wrapAngle(targetYaw - this.yaw[eid]) : 0;
      this.aim[eid] = wrapAngle(this.aim[eid] + wrapAngle(aimAt - this.aim[eid]) * (1 - Math.exp(-dt * 16)));
      this.alt[eid] = approach(this.alt[eid], this.alternate(eid), dt * (type === UnitType.SiegeTank ? 0.42 : 1.6));
      this.work[eid] = approach(this.work[eid], hasWork(eid, this.constructing[eid]) ? 1 : 0, dt * 6);
    }

    const ground = this.field.heightAt(x, z);
    const hover = isAir[eid] === 1 ? (model.meta.hover ?? DEFAULT_HOVER) * (LANDS_WHEN_ALTERNATE.has(type) ? 1 - this.alt[eid] : 1) : 0;
    const y = isAir[eid] === 1 ? Math.max(ground, 0.4) + hover : ground;
    this.remember(eid, model, y);
    // Workers vanish inside the refinery while they collect gas
    if (workerState[eid] === WorkerState.Mining && workerTargetEid[eid] > 0 && resourceType[workerTargetEid[eid]] === ResourceType.Gas) {
      this.drawn[eid] = 0;
      return;
    }
    if (!onScreen) { this.lastAttack[eid] = atkLastTime[eid]; return; }

    const s = this.resetState(ctx.time, eid);
    s.move = this.move[eid];
    s.stride = this.stride[eid];
    s.turn = this.turn[eid];
    s.alt = this.alt[eid];
    s.work = this.work[eid];
    s.health = hpMax[eid] > 0 ? hpCurrent[eid] / hpMax[eid] : 1;
    s.cargo = workerCarrying[eid] > 0 ? (workerTargetEid[eid] > 0 && resourceType[workerTargetEid[eid]] === ResourceType.Gas ? 2 : 1) : 0;
    this.applyAttack(ctx, eid, s, this.aim[eid]);
    const look = this.resetLook(faction[eid]);
    look.flash = this.flash[eid];
    // A burrowed unit is a disturbed patch of ground, not a ghost
    if (cloaked[eid] === 1 && burrowed[eid] === 0) { look.fade = 0.55; look.shimmer = 1; }
    if (jammedUntil[eid] > ctx.time) look.shimmer = 0.8;
    if (stimEndTime[eid] > ctx.time) look.shimmer = Math.max(look.shimmer ?? 0, 0.35);
    const slopeX = isAir[eid] === 1 ? 0 : this.field.heightAt(x + 0.3, z) - this.field.heightAt(x - 0.3, z);
    const slopeZ = isAir[eid] === 1 ? 0 : this.field.heightAt(x, z + 0.3) - this.field.heightAt(x, z - 0.3);
    const yaw = this.yaw[eid];
    // Lean with the ramp
    const pitch = -Math.atan((slopeX * Math.sin(yaw) + slopeZ * Math.cos(yaw)) / 0.6) * 0.8;

    if (morphTarget[eid] > 0 && morphTimeTotal[eid] > 0) {
      const cocoon = propModel(isAir[eid] === 1 ? 'airCocoon' : 'cocoon');
      if (cocoon) {
        s.busy = 1 - Math.max(0, morphProgress[eid]) / morphTimeTotal[eid];
        this.models.add(cocoon, s, x, y, z, yaw, look);
        this.decals.add(Decal.Contact, x, z, 0.6, 0, 0.8);
        return;
      }
    }
    const offset = this.models.add(model, s, x, y, z, yaw, look, 1, pitch);
    const airborne = y - ground;
    this.decals.add(Decal.Contact, x, z, model.meta.radius * (airborne > 1 ? 1.1 : 1.3), 0, airborne > 1 ? 0.45 : 0.9);
    if (this.fired(eid)) this.shoot(ctx, eid, model, offset, this.alt[eid] > 0.5);

    if (model.meta.exhausts && this.move[eid] > 0.3 && Math.random() < dt * 40) {
      const e = model.meta.exhausts[(Math.random() * model.meta.exhausts.length) | 0];
      transformPoint(this.models.matrices, offset + (model.partIndex.get(e.part) ?? 0) * 12, e.at, this.point);
      this.effects.exhaust({ x: this.point.x, y: this.point.y, z: this.point.z }, 0x6fc0ff, model.meta.radius * 0.45);
    }
    if (this.move[eid] > 0.6 && airborne < 1 && model.meta.radius > 0.55 && Math.random() < dt * 7) this.effects.dust(x - Math.sin(yaw) * 0.4, ground, z - Math.cos(yaw) * 0.4, 1, model.meta.radius * 0.8);
    if (this.work[eid] > 0.5 && Math.random() < dt * 9) {
      const reach = model.meta.radius + 0.25;
      const at = { x: x + Math.sin(yaw) * reach, y: y + 0.4, z: z + Math.cos(yaw) * reach };
      if (type === UnitType.Drone) this.effects.dust(at.x, y, at.z, 1, 0.2, 0, 0x6fa8d8); else this.effects.spark(at);
    }
  }

  private applyAttack(ctx: FrameContext, eid: number, s: AnimState, aim: number): void {
    s.attackPeriod = Math.max(0.15, atkCooldown[eid] / 1000);
    s.sinceAttack = atkLastTime[eid] > 0 ? Math.max(0, ctx.time - atkLastTime[eid]) : 99;
    if (buildingType[eid] > 0) {
      const target = targetEntity[eid];
      const live = target > 0 && hpCurrent[target] > 0 && s.sinceAttack < 2;
      this.combat[eid] = approach(this.combat[eid], live ? 1 : 0, ctx.dt * 4);
      if (live) {
        const wanted = Math.atan2(this.x[target] - this.x[eid], this.z[target] - this.z[eid]);
        this.aim[eid] = wrapAngle(this.aim[eid] + wrapAngle(wanted - this.aim[eid]) * (1 - Math.exp(-ctx.dt * 14)));
      }
      aim = this.aim[eid];
    }
    s.combat = this.combat[eid];
    s.aim = aim;
  }

  private fired(eid: number): boolean {
    if (atkLastTime[eid] === this.lastAttack[eid]) return false;
    this.lastAttack[eid] = atkLastTime[eid];
    return atkLastTime[eid] > 0;
  }

  /** Fire out of the slit that faces the target. */
  private shootFrom(eid: number, bunker: number): void {
    const target = targetEntity[eid];
    const model = structureModel(buildingType[bunker]);
    if (target <= 0 || this.height[target] === 0 || !model?.meta.muzzles) return;
    const angle = Math.atan2(this.x[target] - this.x[bunker], this.z[target] - this.z[bunker]);
    let best = model.meta.muzzles[0].at;
    let facing = -Infinity;
    for (const { at } of model.meta.muzzles) {
      const f = at[0] * Math.sin(angle) + at[2] * Math.cos(angle);
      if (f > facing) { facing = f; best = at; }
    }
    const from = { x: this.x[bunker] + best[0], y: this.y[bunker] + best[1], z: this.z[bunker] + best[2] };
    const to = { x: this.x[target], y: this.y[target] + (isAir[target] === 1 ? 0 : this.height[target] * 0.5), z: this.z[target] };
    this.effects.fire(this.effects.weaponFor(unitType[eid], 0, false), [from], to, this.radius[target]);
  }

  private shoot(_ctx: FrameContext, eid: number, model: Model, offset: number, alternate: boolean): void {
    const target = targetEntity[eid];
    if (target <= 0 || this.height[target] === 0) return;
    const muzzles = (model.meta.muzzles ?? []).map((m) => {
      transformPoint(this.models.matrices, offset + (model.partIndex.get(m.part) ?? 0) * 12, m.at, this.point);
      return { x: this.point.x, y: this.point.y, z: this.point.z };
    });
    if (muzzles.length === 0) muzzles.push({ x: this.x[eid], y: this.y[eid] + model.meta.height * 0.6, z: this.z[eid] });
    const airborne = isAir[target] === 1;
    const to = { x: this.x[target], y: this.y[target] + (airborne ? 0 : this.height[target] * 0.5), z: this.z[target] };
    const look = this.effects.weaponFor(unitType[eid], buildingType[eid], alternate);
    this.effects.fire(look, muzzles, to, this.radius[target]);
  }

  private die(ctx: FrameContext, eid: number, structure: boolean): void {
    if (vanished[eid] === 1) return;
    if (this.drawnDeath(eid)) return;
    const type = structure ? buildingType[eid] : unitType[eid];
    const model = structure ? structureModel(type) : unitModel(type);
    if (!model) return;
    const y = this.y[eid] || this.field.heightAt(this.x[eid], this.z[eid]);
    const size = structure ? Math.max(BUILDING_DEFS[type]?.tileWidth ?? 1, 1) * 0.5 : model.meta.radius;
    // Killed on purpose (morph, cancel) entities never took damage: skip the gore for finished structures only
    this.effects.unitDeath(this.x[eid], y, this.z[eid], size, faction[eid], structure ? 0 : type, structure);
    if (!structure && type !== UnitType.Baneling) {
      if (this.corpses.length > 80) this.corpses.shift();
      this.corpses.push({
        model, x: this.x[eid], y, z: this.z[eid], yaw: this.yaw[eid], start: ctx.time, faction: faction[eid], seed: this.state.seed,
        air: isAir[eid] === 1, alt: this.alt[eid], stride: this.stride[eid],
      });
    }
  }

  /** Marks the death as handled; true if it already was. */
  private drawnDeath(eid: number): boolean {
    if (this.lastHp[eid] === -1) return true;
    this.lastHp[eid] = -1;
    return false;
  }

  private drawCorpses(ctx: FrameContext): void {
    let kept = 0;
    for (const c of this.corpses) {
      const age = ctx.time - c.start;
      if (age > CORPSE_SECONDS + CORPSE_SINK_SECONDS || age < 0) continue;
      this.corpses[kept++] = c;
      const s = this.resetState(ctx.time, 1);
      s.seed = c.seed;
      s.stride = c.stride;
      s.alt = c.alt;
      s.death = Math.min(1, age / CORPSE_SECONDS);
      const look = this.resetLook(c.faction);
      const sink = Math.max(0, (age - CORPSE_SECONDS) / CORPSE_SINK_SECONDS);
      look.fade = sink;
      const y = c.y - sink * 0.25;
      // Flyers tumble inside their own death pose; mark the crash
      if (c.air && age >= 0.8 && age - ctx.dt < 0.8) {
        this.effects.explosion({ x: c.x, y: this.field.heightAt(c.x, c.z) + 0.4, z: c.z }, c.model.meta.radius, c.faction === Faction.Zerg);
      }
      this.models.add(c.model, s, c.x, y, c.z, c.yaw, look);
    }
    this.corpses.length = kept;
  }

  private readonly projected = { x: 0, y: 0, scale: 1 };

  screenBounds(eid: number): { x: number; y: number; halfWidth: number; halfHeight: number } | null {
    if (this.drawn[eid] !== 1) return null;
    const h = this.height[eid];
    const r = this.radius[eid];
    const airborne = isAir[eid] === 1;
    if (!this.view.project(this.x[eid], this.y[eid] + (airborne ? 0 : h * 0.5), this.z[eid], this.projected)) return null;
    const k = this.projected.scale;
    return { x: this.projected.x, y: this.projected.y, halfWidth: r * k, halfHeight: (r * 0.83 + h * 0.28) * k };
  }

  /** Entity whose model is under a screen point: units first, then structures, then resources. */
  private pick(screenX: number, screenY: number, tolerance = 5, accept?: (eid: number) => boolean): number {
    let best = 0;
    let bestScore = Infinity;
    const ground = this.view.toWorld(screenX, screenY);
    for (let eid = 1; eid < MAX_ENTITIES; eid++) {
      if (this.drawn[eid] !== 1 || hpCurrent[eid] <= 0 || (accept && !accept(eid))) continue;
      const b = this.screenBounds(eid);
      if (!b) continue;
      const isBuilding = buildingType[eid] > 0;
      const isResource = !isBuilding && resourceType[eid] > 0;
      let score: number;
      const dx = Math.abs(screenX - b.x) / (b.halfWidth + tolerance);
      const dy = Math.abs(screenY - b.y) / (b.halfHeight + tolerance);
      if (isBuilding) {
        const def = BUILDING_DEFS[buildingType[eid]];
        const inside = Math.abs(ground.x - this.x[eid] * TILE_SIZE) <= ((def?.tileWidth ?? 1) * TILE_SIZE) / 2 + 2
          && Math.abs(ground.y - this.z[eid] * TILE_SIZE) <= ((def?.tileHeight ?? 1) * TILE_SIZE) / 2 + 2;
        if (!inside && (dx > 0.92 || dy > 0.92)) continue;
        score = 10 + (inside ? 0 : 1) + dx + dy;
      } else {
        // Elliptical hit area hugs a unit better than its box
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        score = (isResource ? 20 : 0) + Math.sqrt(d);
      }
      if (score < bestScore) { bestScore = score; best = eid; }
    }
    return best;
  }
}

function hasWork(eid: number, constructing: number): boolean {
  return workerState[eid] === WorkerState.Mining || workerState[eid] === WorkerState.Repairing
    || (constructing === 1 && commandMode[eid] === CommandMode.Build && movePathIndex[eid] < 0);
}
