import { BuildingType, BuildState, Faction, isTownHall, MAX_ENTITIES, Mobility, ResourceType, SiegeMode, TILE_SIZE, UnitType, WorkerState } from '../constants';
import {
  addonPending, bileLandTime, boostEndTime, BUILDING, buildingType, buildProgress, buildState, burrowed, builderEid, castAbility, causticTarget, cloaked, depotLowered, energy, expiresAt, faction,
  fungalLandTime, hellbatMode, hpCurrent, injectTimer, isAir, jammedUntil, jumpChannelEnd, kd8LandTime, lastCombatTime, loadedInto, lockOnTarget, mobility, morphTarget, movePathIndex, neuralTarget,
  posX, posY, prodUnitType, RESOURCE, resourceRemaining, resourceType, siegeMode, snipeEnd, stimEndTime, thorMode, UNIT_TYPE, unitType, WORKER, workerState, workerTargetEid, zoneState,
} from '../ecs/components';
import { CommandType } from '../input/CommandQueue';
import { MOBILE_FORMS } from '../data/mobileStructures';
import { hasComponents, type World } from '../ecs/world';
import type { Notice } from './Speech';

export interface EarsHost {
  /** A sound at a place in the world. */
  at(cue: string, x: number, y: number, gain?: number, weight?: number): void;
  /** Something the player should be told, and where. */
  notice(notice: Notice, x: number, y: number): void;
  hurt(eid: number): void;
  /** A unit of this type is on its way, so its voice will be needed. */
  expect(unitType: number): void;
}

type Watched = readonly [store: ArrayLike<number>, told: (eid: number, now: number, before: number) => string | null];

const rises = (cue: string) => (_: number, now: number, before: number): string | null => now > before ? cue : null;
const appears = (cue: string) => (_: number, now: number, before: number): string | null => before <= 0 && now > 0 ? cue : null;

/** Values that make a sound when they change, whoever changed them: the player, the computer or time. */
const WATCHED: readonly Watched[] = [
  [siegeMode, (_, now) => now === SiegeMode.Unpacking ? 'siege-up' : now === SiegeMode.Packing ? 'siege-down' : null],
  [isAir, (eid, now) => buildingType[eid] > 0 ? null : now === 1 ? 'transform-up' : 'transform-down'],
  [hellbatMode, (_, now) => now === 1 ? 'transform-down' : 'transform-up'],
  [thorMode, () => 'gadget'],
  [cloaked, (eid, now) => unitType[eid] !== UnitType.Ghost && unitType[eid] !== UnitType.Banshee ? null : now === 1 ? 'cloak' : 'decloak'],
  [burrowed, (eid, now) => buildingType[eid] > 0 ? null : now === 1 ? 'burrow' : 'unburrow'],
  [stimEndTime, rises('stim')],
  [boostEndTime, rises('boost')],
  [jumpChannelEnd, appears('jump')],
  [zoneState, (_, now, before) => before === 0 ? 'zone' : now === 0 ? 'transform-up' : null],
  [lockOnTarget, (_, now, before) => before < 0 && now >= 0 ? 'lock' : null],
  [snipeEnd, appears('lock')],
  [castAbility, (_, now) => now === CommandType.Yamato ? 'yamato-charge' : null],
  [kd8LandTime, appears('charge-beep')],
  [bileLandTime, appears('bile-launch')],
  [fungalLandTime, appears('gland')],
  [neuralTarget, (_, now, before) => before < 0 && now >= 0 ? 'neural' : null],
  [causticTarget, (_, now, before) => before < 0 && now >= 0 ? 'spray' : null],
  [injectTimer, appears('inject')],
  [jammedUntil, rises('jam')],
  [depotLowered, (_, now) => now === 1 ? 'lower' : 'raise'],
  // Half-grown roots that are pulled out again go from Settling to Loose
  [mobility, (eid, now, before) => MOBILE_FORMS[buildingType[eid]]?.air ? (now === Mobility.Rising ? 'transform-up' : now === Mobility.Settling ? 'transform-down' : null)
    : now === Mobility.Rising || (now === Mobility.Loose && before === Mobility.Settling) ? 'unburrow' : now === Mobility.Settling ? 'burrow' : null],
  [morphTarget, appears('morph')],
  [expiresAt, (eid, now, before) => buildingType[eid] === BuildingType.Bunker && before <= 0 && now > 0 ? 'salvage' : null],
];

/** Upgrades that come in levels are announced as upgrades, the others as research. */
const LEVELLED = 7;
const QUIET_STRUCTURES: ReadonlySet<number> = new Set([BuildingType.SupplyDepot, BuildingType.CreepTumor, BuildingType.Refinery, BuildingType.Extractor]);

/** Listens to the state of the match after every step and turns what changed into sounds and news. It never changes anything. */
export class WorldEars {
  private readonly before = WATCHED.map(() => new Float32Array(MAX_ENTITIES));
  private readonly kind = new Uint16Array(MAX_ENTITIES);
  private readonly health = new Float32Array(MAX_ENTITIES);
  private readonly state = new Uint8Array(MAX_ENTITIES);
  private readonly work = new Uint8Array(MAX_ENTITIES);
  private readonly carrier = new Int16Array(MAX_ENTITIES);
  private readonly addon = new Uint8Array(MAX_ENTITIES);
  private readonly charge = new Float32Array(MAX_ENTITIES);
  private readonly making = new Uint8Array(MAX_ENTITIES);
  private readonly nextLoop = new Float32Array(MAX_ENTITIES);
  private upgrades: Uint8Array | null = null;
  private owner = -1;

  constructor(private readonly host: EarsHost) {}

  update(world: World, gameTime: number, player: number, upgrades?: Uint8Array): void {
    const { host } = this;
    // The start of a match is a hundred things appearing at once
    const settled = gameTime > 0.5;
    if (this.owner !== player) { this.owner = player; this.upgrades = null; }
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (hasComponents(world, eid, RESOURCE)) { this.resource(world, eid, player, settled); continue; }
      const structure = hasComponents(world, eid, BUILDING);
      if (hpCurrent[eid] <= 0 || (!structure && !hasComponents(world, eid, UNIT_TYPE))) { this.kind[eid] = 0; continue; }
      const kind = structure ? 256 + buildingType[eid] : unitType[eid];
      const x = posX[eid];
      const y = posY[eid];
      const zerg = faction[eid] === Faction.Zerg;
      if (this.kind[eid] !== kind) {
        const was = this.kind[eid];
        this.kind[eid] = kind;
        this.remember(eid);
        if (!structure && faction[eid] === player) host.expect(kind);
        if (settled && structure && was === 0 && buildState[eid] === BuildState.UnderConstruction) {
          host.at(buildingType[eid] === BuildingType.CreepTumor ? 'tumor' : zerg ? 'found-zerg' : 'found', x, y);
        } else if (settled && structure && was > 256) {
          host.at(zerg ? 'built-zerg' : 'built', x, y);
          if (faction[eid] === player) host.notice('structure', x, y);
        } else if (settled && kind === UnitType.AutoTurret) host.at('gadget', x, y);
        else if (settled && kind === UnitType.Locust) host.at('locusts', x, y);
        continue;
      }

      for (let i = 0; i < WATCHED.length; i++) {
        const now = WATCHED[i][0][eid];
        const before = this.before[i][eid];
        if (now === before) continue;
        this.before[i][eid] = now;
        const cue = WATCHED[i][1](eid, now, before);
        if (cue && settled) host.at(cue, x, y, 1, 2);
      }

      if (hpCurrent[eid] < this.health[eid] - 0.01 && faction[eid] === player && gameTime - lastCombatTime[eid] < 0.2) {
        host.hurt(eid);
        host.notice(structure ? 'base-attacked' : hasComponents(world, eid, WORKER) ? 'workers-attacked' : 'army-attacked', x, y);
      }
      this.health[eid] = hpCurrent[eid];

      if (structure) this.structure(eid, x, y, zerg, player, gameTime, settled);
      else this.unit(eid, x, y, zerg, gameTime);
      if (prodUnitType[eid] !== this.making[eid]) {
        this.making[eid] = prodUnitType[eid];
        if (prodUnitType[eid] > 0 && faction[eid] === player) host.expect(prodUnitType[eid]);
      }
    }
    if (upgrades) {
      if (this.upgrades) {
        for (let type = 0; type < upgrades.length; type++) if (upgrades[type] > this.upgrades[type]) host.notice(type < LEVELLED ? 'upgrade' : 'research', -1, -1);
        this.upgrades.set(upgrades);
      } else this.upgrades = upgrades.slice();
    }
  }

  private remember(eid: number): void {
    for (let i = 0; i < WATCHED.length; i++) this.before[i][eid] = WATCHED[i][0][eid];
    this.health[eid] = hpCurrent[eid];
    this.state[eid] = buildState[eid];
    this.work[eid] = workerState[eid];
    this.carrier[eid] = loadedInto[eid];
    this.addon[eid] = addonPending[eid];
    this.charge[eid] = energy[eid];
    this.nextLoop[eid] = 0;
  }

  private structure(eid: number, x: number, y: number, zerg: boolean, player: number, gameTime: number, settled: boolean): void {
    const { host } = this;
    if (buildState[eid] !== this.state[eid]) {
      this.state[eid] = buildState[eid];
      if (buildState[eid] === BuildState.Complete && settled) {
        if (buildingType[eid] !== BuildingType.CreepTumor) host.at(zerg ? 'built-zerg' : 'built', x, y, 1, 2);
        if (faction[eid] === player && !QUIET_STRUCTURES.has(buildingType[eid])) host.notice(isTownHall(buildingType[eid]) ? 'expansion' : 'structure', x, y);
      }
    } else if (!zerg && buildState[eid] === BuildState.UnderConstruction && buildProgress[eid] > 0 && gameTime >= this.nextLoop[eid]) {
      const builder = builderEid[eid];
      if (builder > 0 && movePathIndex[builder] < 0) host.at('torch', x, y, 0.55, 0.4);
      this.nextLoop[eid] = gameTime + 0.45 + Math.random() * 0.7;
    }
    if (addonPending[eid] !== this.addon[eid]) {
      if (this.addon[eid] === 0) host.at('found', x, y);
      else if (buildState[eid] === BuildState.Complete) {
        host.at('built', x, y);
        if (faction[eid] === player) host.notice('addon', x, y);
      }
      this.addon[eid] = addonPending[eid];
    }
  }

  private unit(eid: number, x: number, y: number, zerg: boolean, gameTime: number): void {
    const { host } = this;
    if (workerState[eid] !== this.work[eid]) {
      this.work[eid] = workerState[eid];
      if (workerState[eid] === WorkerState.Mining) {
        const target = workerTargetEid[eid];
        host.at(target > 0 && resourceType[target] === ResourceType.Gas ? 'mine-gas' : zerg ? 'mine-ore-claw' : 'mine-ore', x, y, 0.8, 0.2);
      }
    }
    // A ship on a tactical jump is carried by itself; its flash is an event
    if (loadedInto[eid] !== this.carrier[eid] && loadedInto[eid] !== eid && this.carrier[eid] !== eid) {
      const [inside, was] = [loadedInto[eid], this.carrier[eid]];
      const vehicle = inside > 0 ? inside : was;
      if (vehicle > 0) host.at(inside > 0 ? 'load' : 'unload', posX[vehicle], posY[vehicle], 0.8);
      this.carrier[eid] = inside;
    }
    if (unitType[eid] === UnitType.Medivac) {
      // Healing is what drains it bit by bit
      if (energy[eid] < this.charge[eid] && gameTime >= this.nextLoop[eid]) { host.at('heal', x, y, 0.8, 0.5); this.nextLoop[eid] = gameTime + 0.65; }
      this.charge[eid] = energy[eid];
    }
  }

  private resource(world: World, eid: number, player: number, settled: boolean): void {
    const left = resourceRemaining[eid];
    if (left <= 0 && this.health[eid] > 0 && settled) {
      for (let hall = 1; hall < world.nextEid; hall++) {
        if (faction[hall] !== player || hpCurrent[hall] <= 0 || !hasComponents(world, hall, BUILDING) || !isTownHall(buildingType[hall])) continue;
        if (Math.hypot(posX[hall] - posX[eid], posY[hall] - posY[eid]) > 12 * TILE_SIZE) continue;
        this.host.notice(resourceType[eid] === ResourceType.Gas ? 'gas-out' : 'minerals-out', posX[eid], posY[eid]);
        break;
      }
    }
    this.health[eid] = left;
  }
}
