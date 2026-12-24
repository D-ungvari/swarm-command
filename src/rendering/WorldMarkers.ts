import { Vector3 } from 'three';
import { DEFENDER_ZONE, NEURAL_PARASITE_DURATION } from '../constants';
import { zoneState, zoneX, zoneY } from '../ecs/components';
import { SCAN_RADIUS } from '../constants';
import { activeScans, type Scan } from '../systems/OrbitalSystem';
import { BuildingType, BuildState, CommandMode, Faction, TILE_SIZE, UnitType } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { forEachPlannedSite, siteCentre } from '../systems/Construction';
import { takesMoves } from '../systems/MobileStructures';
import {
  atkRange, bileLandTime, bileLandX, bileLandY, blindingCloudEndTime, blowStart, blowTarget, snipeEnd, snipeTarget, buildingType, buildState, causticTarget, commandMode, detectionRange, faction,
  fungalLandTime, fungalLandX, fungalLandY, hpCurrent, isAir, isDetector, kd8LandTime, kd8LandX, kd8LandY, lockOnEndTime, lockOnTarget, movePathIndex,
  MOVEMENT, neuralEndTime, neuralTarget, parasiticBombEndTime, pathLengths, paths, POSITION, rallyX, rallyY, selected,
  slowEndTime, targetEntity, unitType,
} from '../ecs/components';
import { damagePoint } from '../systems/weapons';
import { hasComponents, type World } from '../ecs/world';
import { propModel } from '../render3d/entityModels';
import { Decal } from '../render3d/fx/GroundDecals';
import { Sprite } from '../render3d/fx/Particles';
import type { WorldView } from '../render3d/WorldView';

export interface RangePreview { range: number; unitType: number; color: number }
export interface AreaPreview { x: number; y: number; radius: number; color: number }
export interface PlacementPreview { type: number; x: number; y: number; valid: boolean; faction: Faction }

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
const OWN = 0x35ff4a;
const ENEMY = 0xff3a2a;
const NEUTRAL = 0xffe14a;
const MOVE = 0x4dff6a;
const PLAN = 0x3dff5a;
const SCAN_COLOR = 0x6fd8ff;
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
    for (let eid = 1; eid < world.nextEid; eid++) {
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
      lines.circle(x, z, radius, color, alpha, kind === Decal.Selection ? 0.11 : 0.08, 0, entities.y[eid] - 0.05);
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
      const produces = (BUILDING_DEFS[buildingType[eid]]?.produces.length ?? 0) > 0;
      if (produces && buildState[eid] === BuildState.Complete && rallyX[eid] >= 0) {
        const rx = rallyX[eid] / TILE_SIZE;
        const rz = rallyY[eid] / TILE_SIZE;
        lines.line(x, z, rx, rz, MOVE, 0.75, 0.09, 0.9);
        const flag = propModel('rallyFlag');
        if (flag) this.view.drawProp(flag, rx, rz, input.playerFaction, input.time); else decals.add(Decal.Area, rx, rz, 0.4, MOVE, 0.9);
      }
      if (atkRange[eid] > 0) lines.circle(x, z, atkRange[eid] / TILE_SIZE, ATTACK, 0.35, 0.05, 0.7);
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

  /** Ability effects whose state lives on the unit that cast or suffers them. */
  private effects(eid: number, input: MarkerInput): void {
    const { time, dt } = input;
    const { particles, decals, entities, effects } = this.view;
    const incoming = (x: number, y: number, lands: number, radius: number, color: number, warning: number, thrown = false): void => {
      if (lands <= time || lands - time > warning) return;
      const tx = x / TILE_SIZE;
      const tz = y / TILE_SIZE;
      decals.add(Decal.Area, tx, tz, radius, color, 0.6 + 0.4 * (1 - (lands - time) / warning));
      // What was thrown is drawn on its whole way from the thrower, by the entity renderer
      if (thrown) return;
      const ground = this.view.terrain.field.heightAt(tx, tz);
      const height = ((lands - time) / warning) * 9;
      particles.spawn(Sprite.Glow, { x: tx, y: ground + height, z: tz, life: 0.09, size: 0.9, color, gain: 2 });
      if (lands - time <= dt * 1.5) effects.explosion({ x: tx, y: ground + 0.3, z: tz }, radius, true, color);
    };
    incoming(bileLandX[eid], bileLandY[eid], bileLandTime[eid], 0.75, 0xff7a30, 2.5, true);
    incoming(fungalLandX[eid], fungalLandY[eid], fungalLandTime[eid], 2.25, 0x6dff5a, 2.5);
    incoming(kd8LandX[eid], kd8LandY[eid], kd8LandTime[eid], 1.6, 0xff9a40, 2.5, true);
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
    if (snipeEnd[eid] > time) beam(snipeTarget[eid], 0x40d0ff, 0.035);
    const mind = neuralEndTime[eid] > time ? neuralTarget[eid] : 0;
    if (mind > 0 && entities.drawn[mind] === 1 && entities.muzzleOf(eid, 0, muzzle)) {
      const out = Math.min(1, (time - neuralEndTime[eid] + NEURAL_PARASITE_DURATION) / 0.15);
      const toY = entities.y[mind] + entities.height[mind] * 0.6;
      effects.tongue(muzzle, entities.x[mind], toY, entities.z[mind], out, 0x3a1450, 0xb868e8);
      // What it sends runs along the cord into the mind of its victim
      for (let i = 0; i < 3; i++) {
        const u = (time * 1.1 + i / 3) % 1;
        if (u < out) particles.spawn(Sprite.Glow, { x: muzzle.x + (entities.x[mind] - muzzle.x) * u, y: muzzle.y + (toY - muzzle.y) * u - Math.sin(u * Math.PI) * 0.12, z: muzzle.z + (entities.z[mind] - muzzle.z) * u, life: 0.025, size: 0.34, color: 0xc060ff, gain: 0.9 });
      }
    }
    if (causticTarget[eid] > 0) beam(causticTarget[eid], 0x9be82a, 0.14);
    if (unitType[eid] === UnitType.Medivac && targetEntity[eid] > 0) this.healing(eid, targetEntity[eid], time, dt);
    const drip = (color: number, rate: number, alpha: number): void => {
      if (Math.random() > dt * rate) return;
      const r = entities.radius[eid];
      particles.spawn(Sprite.Smoke, { x: x + (Math.random() - 0.5) * r * 2, y: y + 0.2, z: z + (Math.random() - 0.5) * r * 2, vy: 0.5, life: 0.8, size: 0.25, endSize: 0.7, color, alpha, additive: 0.2 });
    };
    if (blindingCloudEndTime[eid] > time) drip(0x5a3a8a, 14, 0.45);
    if (parasiticBombEndTime[eid] > time) drip(0xd04a9a, 14, 0.5);
    if (slowEndTime[eid] > time) drip(0x4aa84a, 6, 0.35);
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
    const line = (size: number, gain: number, alpha: number): void => { particles.spawn(Sprite.Beam, { x: muzzle.x, y: muzzle.y, z: muzzle.z, toX, toY, toZ, life: 0.025, size, color: 0x58e89a, gain, alpha }); };
    line(0.13 + beat * 0.05, 0.22, 0.3);
    line(0.028 + beat * 0.014, 0.75, 0.55 + beat * 0.3);
    for (let i = 0; i < 3; i++) {
      const u = (time * 1.5 + medivac * 0.37 + i / 3) % 1;
      particles.spawn(Sprite.Glow, {
        x: muzzle.x + (toX - muzzle.x) * u, y: muzzle.y + (toY - muzzle.y) * u, z: muzzle.z + (toZ - muzzle.z) * u, life: 0.025, size: 0.13 + 0.09 * Math.sin(u * Math.PI), color: 0x9affc8, gain: 0.9,
      });
    }
    const r = entities.radius[patient];
    if (Math.random() < dt * 9) {
      const a = Math.random() * Math.PI * 2;
      particles.spawn(Sprite.Glow, { x: toX + Math.cos(a) * r * 0.9, y: entities.y[patient] + 0.15, z: toZ + Math.sin(a) * r * 0.9, vy: 0.9, life: 0.75, size: 0.13, color: 0x7dffc0, gain: 1.2 });
    }
    particles.spawn(Sprite.Pool, { x: toX, y: entities.y[patient] + 0.05, z: toZ, life: 0.025, size: r * 3, color: 0x3ad080, gain: 0.1 + beat * 0.08 });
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
    const color = p.valid ? 0x3dff5a : 0xff3a2a;
    for (let r = 0; r < def.tileHeight; r++) {
      for (let c = 0; c < def.tileWidth; c++) {
        this.view.decals.add(Decal.Tile, x - def.tileWidth / 2 + c + 0.5, z - def.tileHeight / 2 + r + 0.5, 0.48, color, 0.9);
      }
    }
    this.view.entities.drawPlacement(p.type, x, z, p.valid, p.faction);
    const reach = def.range ? def.range + def.tileWidth / 2 : 0;
    if (reach > 0) this.view.lines.circle(x, z, reach, color, 0.5, 0.06, 0.7);
  }
}
