import { Vector3 } from 'three';
import { DEFENDER_ZONE } from '../constants';
import { zoneState, zoneX, zoneY } from '../ecs/components';
import { RADAR_RANGE, SCAN_RADIUS } from '../constants';
import { activeScans, type Scan } from '../systems/OrbitalSystem';
import { BuildingType, BuildState, CommandMode, Faction, TILE_SIZE, UnitType } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { ADDON_OFFSET, takesAddon } from '../data/mobileStructures';
import { WEAPON_RADII } from '../data/bodies';
import { siteCentre } from '../map/Footprint';
import { forEachPlannedSite } from '../systems/Construction';
import { eggs } from '../systems/Eggs';
import { memories } from '../systems/Memory';
import { blips, heard, radars } from '../systems/Radar';
import { takesMoves } from '../systems/MobileStructures';
import { forEachRallyLeg } from '../systems/Rally';
import {
  atkRange, blowStart, blowTarget, buildingType, buildState, commandMode, detectionRange, faction,
  fungalEnd, hpCurrent, isAir, isDetector, lockOnEndTime, lockOnTarget, movePathIndex,
  MOVEMENT, pathLengths, paths, POSITION, posX, posY, selected,
  slowEndTime, targetEntity, unitType,
} from '../ecs/components';
import { damagePoint } from '../systems/weapons';
import { rallies } from '../systems/Rally';
import { hasComponents, type World } from '../ecs/world';
import { propModel } from '../render3d/entityModels';
import { Decal } from '../render3d/fx/GroundDecals';
import { Sprite } from '../render3d/fx/Particles';
import type { WorldView } from '../render3d/WorldView';

const BLOCKED = 0xff3a2a;

export interface RangePreview { range: number; unitType: number; color: number }
export interface AreaPreview { x: number; y: number; radius: number; color: number }
export interface PlacementPreview {
  type: number; x: number; y: number; valid: boolean; faction: Faction;
  /** Whether this very tile, counted from the upper left one, will not do. */
  blocked: (col: number, row: number) => boolean;
  /** There is room for an add-on beside it, or one waits there. */
  addon: boolean;
}

export interface MarkerInput {
  time: number;
  dt: number;
  playerFaction: Faction;
  hovered: number;
  showOrders: boolean;
  range: RangePreview | null;
  area: AreaPreview | null;
  placement: PlacementPreview | null;
  /** Units that would be picked up by the box being dragged. */
  boxed: ReadonlySet<number>;
}

/** Pulses of a healing stream per second, as the emitter of the Medivac beats. */
const HEAL_BEAT = 1.05;
/** Square tiles of light that one stream adds in a second, see `Crowd`. */
const HEAL_LIGHT = 1.4;
const OWN = 0x35ff4a;
const ENEMY = 0xff3a2a;
const NEUTRAL = 0xffe14a;
const MOVE = 0x4dff6a;
/** Rally of the workers of a hatchery, beside that of its army. */
const WORKER_RALLY = 0x6fd8ff;
const PLAN = 0x3dff5a;
const SCAN_COLOR = 0x6fd8ff;
const RADAR_COLOR = 0x5fe0c8;
const ATTACK = 0xff4a3a;

const relation = (eid: number, player: Faction): number => faction[eid] === player ? OWN : faction[eid] === Faction.None ? NEUTRAL : ENEMY;

/** Selection rings, order lines, ability areas and the building ghost, laid on the 3D terrain. */
export class WorldMarkers {
  private readonly muzzle = new Vector3();

  constructor(private readonly view: WorldView) {}
  /** Where the line through one worker's sites has got to. */
  private planWorker = 0;
  private planX = 0;
  private planZ = 0;

  render(world: World, input: MarkerInput): void {
    for (let n = 1; n < world.nextEid + memories.length; n++) {
      const eid = n < world.nextEid ? n : memories[n - world.nextEid];
      if (!hasComponents(world, eid, POSITION) || hpCurrent[eid] <= 0) continue;
      const isSelected = selected[eid] === 1;
      if (this.view.entities.drawn[eid] === 1) {
        if (isSelected || input.boxed.has(eid)) this.ring(eid, Decal.Selection, relation(eid, input.playerFaction), isSelected ? 0.95 : 0.55);
        else if (eid === input.hovered) this.ring(eid, Decal.Hover, relation(eid, input.playerFaction), 0.9);
        if (isSelected) this.selectedExtras(world, eid, input);
      }
      if (buildingType[eid] === 0) this.effects(eid, input);
      if (zoneState[eid] !== 0) this.zone(eid, input);
    }
    // Eggs are not among the drawn entities: their rings go by where they lie
    for (const id of eggs) {
      const picked = selected[id] === 1;
      if (picked || input.boxed.has(id) || id === input.hovered) {
        this.view.decals.add(picked || input.boxed.has(id) ? Decal.Selection : Decal.Hover, posX[id] / TILE_SIZE, posY[id] / TILE_SIZE, 0.42, relation(id, input.playerFaction), 0.9);
      }
    }
    this.radar(input);
    this.planWorker = 0;
    forEachPlannedSite(world, input.playerFaction, (worker, type, col, row) => this.plan(worker, type, col, row, input));
    for (const scan of activeScans(world)) this.scan(scan, input.time);
    if (input.area) this.view.decals.add(Decal.Area, input.area.x / TILE_SIZE, input.area.y / TILE_SIZE, input.area.radius / TILE_SIZE, input.area.color, 1);
    if (input.placement) this.placement(input.placement);
  }

  private ring(eid: number, kind: Decal, color: number, alpha: number): void {
    const { entities, decals, lines } = this.view;
    const structure = buildingType[eid] > 0;
    const def = structure ? BUILDING_DEFS[buildingType[eid]] : undefined;
    const radius = def ? Math.max(def.tileWidth, def.tileHeight) * 0.66 : entities.radius[eid] * 1.12 + 0.08;
    const x = entities.x[eid];
    const z = entities.z[eid];
    // A flyer wears its ring; on the ground it would circle whatever stands there
    if (isAir[eid] === 1) {
      const picked = kind === Decal.Selection;
      lines.circle(x, z, radius, color, picked ? alpha * 0.75 : alpha, picked ? 0.05 : 0.08, picked ? -0.17 : 0, entities.y[eid] - 0.05);
      return;
    }
    decals.add(kind, x, z, radius, color, alpha);
  }

  private selectedExtras(world: World, eid: number, input: MarkerInput): void {
    if (faction[eid] !== input.playerFaction) return;
    const { entities, lines, decals } = this.view;
    const x = entities.x[eid];
    const z = entities.z[eid];
    if (buildingType[eid] > 0) {
      if (rallies(buildingType[eid]) && buildState[eid] === BuildState.Complete) {
        this.rally(world, eid, false, MOVE, input);
        this.rally(world, eid, true, WORKER_RALLY, input);
      }
      if (atkRange[eid] > 0) lines.circle(x, z, atkRange[eid] / TILE_SIZE + (WEAPON_RADII[buildingType[eid] as BuildingType] ?? 0), ATTACK, 0.35, 0.05, 0.7);
      if (isDetector[eid] === 1 && detectionRange[eid] > 0) lines.circle(x, z, detectionRange[eid] / TILE_SIZE, 0x6fd8ff, 0.3, 0.05, 0.7);
      if (!takesMoves(eid)) return;
    }
    if (input.range && unitType[eid] === input.range.unitType) lines.circle(x, z, input.range.range / TILE_SIZE, input.range.color, 0.65, 0.07, 0.6);
    if (unitType[eid] === UnitType.SiegeTank && atkRange[eid] > 9 * TILE_SIZE) lines.circle(x, z, atkRange[eid] / TILE_SIZE, ATTACK, 0.35, 0.05, 0.8);
    if (!input.showOrders || !hasComponents(world, eid, MOVEMENT)) return;
    const path = paths[eid];
    const last = pathLengths[eid];
    const attacking = commandMode[eid] === CommandMode.AttackMove || commandMode[eid] === CommandMode.AttackTarget;
    const color = attacking ? ATTACK : MOVE;
    if (path && last > 0 && movePathIndex[eid] >= 0) {
      let px = x;
      let pz = z;
      for (let i = Math.min(movePathIndex[eid], last - 1); i < last; i++) {
        const nx = path[i * 2] / TILE_SIZE;
        const nz = path[i * 2 + 1] / TILE_SIZE;
        lines.line(px, pz, nx, nz, color, 0.55, 0.06, 0.6);
        px = nx;
        pz = nz;
      }
      decals.add(Decal.Area, px, pz, 0.28, color, 0.8);
    } else if (attacking && targetEntity[eid] > 0) {
      lines.line(x, z, entities.x[targetEntity[eid]], entities.z[targetEntity[eid]], color, 0.5, 0.06, 0.6);
    }
  }

  /** The chain of rally points of a structure: a line from each to the next, a flag on every one. */
  private rally(world: World, eid: number, workers: boolean, color: number, input: MarkerInput): void {
    const { entities, lines, decals } = this.view;
    let x = entities.x[eid];
    let z = entities.z[eid];
    forEachRallyLeg(world, eid, workers, (legX, legY) => {
      const rx = legX / TILE_SIZE;
      const rz = legY / TILE_SIZE;
      lines.line(x, z, rx, rz, color, 0.75, 0.09, 0.9);
      const flag = propModel('rallyFlag');
      if (flag) this.view.drawProp(flag, rx, rz, input.playerFaction, input.time); else decals.add(Decal.Area, rx, rz, 0.4, color, 0.9);
      x = rx;
      z = rz;
    });
  }

  /** Defender Mode: a circle both sides can see, thin while the Liberator is still setting up. */
  private zone(eid: number, input: MarkerInput): void {
    if (faction[eid] !== input.playerFaction && this.view.entities.drawn[eid] === 0) return;
    const color = faction[eid] === input.playerFaction ? 0x6fb8ff : 0xff5a3a;
    const active = zoneState[eid] === 2;
    const x = zoneX[eid] / TILE_SIZE;
    const z = zoneY[eid] / TILE_SIZE;
    const { lines, decals } = this.view;
    if (active) decals.add(Decal.Area, x, z, DEFENDER_ZONE.radius, color, 0.1);
    lines.circle(x, z, DEFENDER_ZONE.radius, color, active ? 0.85 : 0.35, 0.08, active ? 0 : 0.7);
  }

  /** Scanner sweep: a bright edge with a beam turning over the ground inside. */
  private scan(scan: Scan, time: number): void {
    const { lines, decals } = this.view;
    const x = scan.x / TILE_SIZE;
    const z = scan.y / TILE_SIZE;
    const opening = Math.min(1, (time - scan.start) / 0.35);
    const fade = Math.min(1, (scan.end - time) / 0.8) * opening;
    if (fade <= 0) return;
    const radius = SCAN_RADIUS * opening;
    decals.add(Decal.Area, x, z, radius, SCAN_COLOR, 0.1 * fade);
    lines.circle(x, z, radius, SCAN_COLOR, 0.9 * fade, 0.09, 0);
    lines.circle(x, z, radius * (((time - scan.start) * 0.6) % 1), SCAN_COLOR, 0.35 * fade, 0.07, 0);
    for (let i = 0; i < 6; i++) {
      const a = time * 1.8 - i * 0.07;
      lines.line(x, z, x + Math.cos(a) * radius, z + Math.sin(a) * radius, SCAN_COLOR, (0.6 - i * 0.09) * fade, 0.08, 0);
    }
  }

  /** The circle of every Sensor Tower, for both players, and a beating mark where one of the player's hears something. */
  private radar(input: MarkerInput): void {
    const { lines } = this.view;
    for (let i = 0; i < heard.radars; i++) {
      const own = faction[radars[i]] === input.playerFaction;
      lines.circle(posX[radars[i]] / TILE_SIZE, posY[radars[i]] / TILE_SIZE, RADAR_RANGE, own ? RADAR_COLOR : ENEMY, own ? 0.4 : 0.6, 0.09, 1.1);
    }
    const beat = (input.time * 0.8) % 1;
    for (let i = 0; i < heard.blips; i++) {
      const x = posX[blips[i]] / TILE_SIZE;
      const z = posY[blips[i]] / TILE_SIZE;
      // Level, so that a cliff does not bend it
      const y = this.view.terrain.field.heightAt(x, z) + 0.3;
      lines.circle(x, z, 0.16, ENEMY, 0.95, 0.3, 0, y);
      lines.circle(x, z, 0.3 + beat * 0.7, ENEMY, 0.9 * (1 - beat), 0.09, 0, y);
    }
  }

  /** Ability effects whose state lives on the unit that has them. Spells are drawn by render3d/fx/Spells.ts. */
  private effects(eid: number, input: MarkerInput): void {
    const { time, dt } = input;
    const { particles, entities } = this.view;
    if (unitType[eid] === UnitType.WidowMine && blowTarget[eid] > 0 && entities.drawn[blowTarget[eid]] === 1) this.mineLock(eid, blowTarget[eid], time);
    if (entities.drawn[eid] !== 1) return;
    const x = entities.x[eid];
    const y = entities.y[eid];
    const z = entities.z[eid];
    const { muzzle } = this;
    const beam = (target: number, color: number, size: number): void => {
      if (target <= 0 || entities.drawn[target] !== 1) return;
      if (!entities.muzzleOf(eid, 0, muzzle)) muzzle.set(x, y + 0.5, z);
      particles.spawn(Sprite.Beam, { x: muzzle.x, y: muzzle.y, z: muzzle.z, toX: entities.x[target], toY: entities.y[target] + 0.4, toZ: entities.z[target], life: 0.025, size, color, gain: 1.6 });
    };
    if (lockOnEndTime[eid] > time) beam(lockOnTarget[eid], 0xff5040, 0.05);
    if (unitType[eid] === UnitType.Medivac && targetEntity[eid] > 0) this.healing(eid, targetEntity[eid], time, dt);
    const drip = (color: number, rate: number, alpha: number): void => {
      if (Math.random() > dt * rate) return;
      const r = entities.radius[eid];
      particles.spawn(Sprite.Smoke, { x: x + (Math.random() - 0.5) * r * 2, y: y + 0.2, z: z + (Math.random() - 0.5) * r * 2, vy: 0.5, life: 0.8, size: 0.25, endSize: 0.7, color, alpha, additive: 0.2 });
    };
    if (slowEndTime[eid] > time && fungalEnd[eid] <= time) drip(0x4aa84a, 6, 0.35);
  }

  /** The healing stream of a Medivac: a soft thread that swells with every beat, light running down it, and motes that rise from the patient. */
  private healing(medivac: number, patient: number, time: number, dt: number): void {
    const { entities, particles } = this.view;
    if (entities.drawn[patient] !== 1) return;
    const { muzzle } = this;
    if (!entities.muzzleOf(medivac, 0, muzzle)) muzzle.set(entities.x[medivac], entities.y[medivac] + 0.2, entities.z[medivac]);
    const toX = entities.x[patient];
    const toY = entities.y[patient] + entities.height[patient] * 0.55;
    const toZ = entities.z[patient];
    const beat = Math.sin(((time * HEAL_BEAT + medivac * 0.37) % 1) * Math.PI) ** 2;
    const { crowd } = this.view.effects;
    // Several of them over one crowd would drown it in green light
    const room = crowd.enter(toX, toZ, dt * HEAL_LIGHT);
    const r = entities.radius[patient];
    const o = particles.draft();
    o.x = muzzle.x; o.y = muzzle.y; o.z = muzzle.z; o.toX = toX; o.toY = toY; o.toZ = toZ; o.color = 0x58e89a; o.angle = 0;
    o.size = (0.13 + beat * 0.05) * room; o.gain = 0.22; o.alpha = 0.3 * room;
    particles.show(Sprite.Beam);
    o.size = 0.028 + beat * 0.014; o.gain = 0.75; o.alpha = 0.55 + beat * 0.3;
    particles.show(Sprite.Beam);
    o.color = 0x9affc8; o.gain = 0.9; o.alpha = room;
    for (let i = 0; i < 3; i++) {
      const u = (time * 1.5 + medivac * 0.37 + i / 3) % 1;
      o.x = muzzle.x + (toX - muzzle.x) * u; o.y = muzzle.y + (toY - muzzle.y) * u; o.z = muzzle.z + (toZ - muzzle.z) * u;
      o.size = (0.13 + 0.09 * Math.sin(u * Math.PI)) * (0.4 + room * 0.6);
      particles.show(Sprite.Glow);
    }
    o.x = toX; o.y = entities.y[patient] + 0.05; o.z = toZ; o.size = r * 3; o.color = 0x3ad080; o.gain = 0.1 + beat * 0.08; o.alpha = room;
    particles.show(Sprite.Pool);
    if (Math.random() < dt * 9 * room) {
      const a = Math.random() * Math.PI * 2;
      const mote = particles.draft();
      mote.x = toX + Math.cos(a) * r * 0.9; mote.y = entities.y[patient] + 0.15; mote.z = toZ + Math.sin(a) * r * 0.9; mote.vy = 0.9; mote.life = 0.75;
      mote.size = 0.13; mote.color = 0x7dffc0; mote.gain = 1.2;
      particles.emit(Sprite.Glow);
    }
  }

  /**
   * A mine has picked its victim: a thin line between the two, seen by both sides even while the mine itself is hidden, and a mark
   * around the victim: Blizzard made both easier to see for the sake of counterplay (patch 5.0.13). They flicker faster towards the shot. */
  private mineLock(mine: number, victim: number, time: number): void {
    const { entities, particles, terrain, decals } = this.view;
    const x = entities.x[mine];
    const z = entities.z[mine];
    const charge = Math.min(1, (time - blowStart[mine]) / damagePoint(mine, false));
    const lit = 0.55 + 0.45 * Math.sin(charge * charge * 60);
    const toY = entities.y[victim] + 0.35;
    const radius = (entities.radius[victim] + 0.25) * (1.5 - charge * 0.5);
    decals.add(Decal.Hover, entities.x[victim], entities.z[victim], radius, 0xff3a28, 0.55 + lit * 0.45);
    particles.spawn(Sprite.Beam, { x, y: terrain.field.heightAt(x, z) + 0.2, z, toX: entities.x[victim], toY, toZ: entities.z[victim], life: 0.025, size: 0.036 + charge * 0.024, color: 0xff3a28, gain: 0.9 + lit * 0.9, alpha: 0.5 + lit * 0.4 });
    particles.spawn(Sprite.Glow, { x: entities.x[victim], y: toY, z: entities.z[victim], life: 0.025, size: 0.12 + lit * 0.08, color: 0xff3a28, gain: 1.2 });
  }

  /** A structure its builder has not started yet: a green see-through model in a bright frame, joined up in building order. */
  private plan(worker: number, type: number, col: number, row: number, input: MarkerInput): void {
    const def = BUILDING_DEFS[type];
    if (!def) return;
    const { entities, decals, lines } = this.view;
    const centre = siteCentre(type, col, row);
    const x = centre.x / TILE_SIZE;
    const z = centre.y / TILE_SIZE;
    const right = def.tileWidth / 2 - 0.06;
    const down = def.tileHeight / 2 - 0.06;
    for (let r = 0; r < def.tileHeight; r++) {
      for (let c = 0; c < def.tileWidth; c++) decals.add(Decal.Tile, x - def.tileWidth / 2 + c + 0.5, z - def.tileHeight / 2 + r + 0.5, 0.5, PLAN, 0.16);
    }
    lines.line(x - right, z - down, x + right, z - down, PLAN, 0.95, 0.09);
    lines.line(x + right, z - down, x + right, z + down, PLAN, 0.95, 0.09);
    lines.line(x + right, z + down, x - right, z + down, PLAN, 0.95, 0.09);
    lines.line(x - right, z + down, x - right, z - down, PLAN, 0.95, 0.09);
    entities.drawPlacement(type, x, z, true, input.playerFaction, 0.36);
    if (selected[worker] !== 1) return;
    if (this.planWorker !== worker) { this.planWorker = worker; this.planX = entities.x[worker]; this.planZ = entities.z[worker]; }
    lines.line(this.planX, this.planZ, x, z, PLAN, 0.6, 0.07, 0.6);
    this.planX = x;
    this.planZ = z;
  }

  private placement(p: PlacementPreview): void {
    const def = BUILDING_DEFS[p.type];
    if (!def) return;
    const x = p.x / TILE_SIZE;
    const z = p.y / TILE_SIZE;
    const color = p.valid ? 0x3dff5a : BLOCKED;
    let partly = false;
    for (let r = 0; r < def.tileHeight; r++) for (let c = 0; c < def.tileWidth; c++) partly ||= p.blocked(c, r);
    for (let r = 0; r < def.tileHeight; r++) {
      for (let c = 0; c < def.tileWidth; c++) {
        const tile = p.valid ? color : p.blocked(c, r) ? BLOCKED : partly ? 0x3dff5a : color;
        this.view.decals.add(Decal.Tile, x - def.tileWidth / 2 + c + 0.5, z - def.tileHeight / 2 + r + 0.5, 0.48, tile, 0.9);
      }
    }
    // Room an add-on would take: yellow where something is in its way
    if (takesAddon(p.type)) {
      const color = p.addon ? 0x3dff5a : 0xffc23a;
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) this.view.decals.add(Decal.Tile, x + ADDON_OFFSET.col - 1 + c, z + ADDON_OFFSET.row - 1 + r, 0.48, color, 0.4);
    }
    this.view.entities.drawPlacement(p.type, x, z, p.valid, p.faction);
    const reach = def.range ? def.range + (WEAPON_RADII[p.type as BuildingType] ?? def.tileWidth / 2) : 0;
    if (reach > 0) this.view.lines.circle(x, z, reach, color, 0.5, 0.06, 0.7);
    if (p.type === BuildingType.SensorTower) this.view.lines.circle(x, z, RADAR_RANGE, color, 0.5, 0.09, 1.1);
  }
}
