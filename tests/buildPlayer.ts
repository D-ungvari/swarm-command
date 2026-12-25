import {
  AddonType, BuildingType, BuildState, CommandMode, Faction, isCommandCenter, isHatchType, isTownHall, MAX_ENTITIES, Mobility, ORBITAL_CALL_COST, ResourceType, setActivePlayerFaction,
  STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType, WorkerState,
} from '../src/constants';
import { ADDON_DEFS, productionOrder, UNIT_TECH } from '../src/data/techTree';
import { BUILDING_DEFS } from '../src/data/buildings';
import { upgradeDef } from '../src/data/upgrades';
import {
  addonEid, addonPending, addonType, BUILDING, buildingType, buildState, commandMode, energy, faction, hpCurrent, larvaCount, mobility, moveSpeed, POSITION, posX, posY, prodUnitType, RESOURCE,
  resetComponents, resourceRemaining, resourceType, unitType, upgradingTo, vanished, WORKER, workerState, workerTargetEid, injectTimer, buildProgress,
} from '../src/ecs/components';
import { createWorld, hasComponents, type World } from '../src/ecs/world';
import type { CameraView } from '../src/input/CameraView';
import { CommandType, type GameCommand } from '../src/input/CommandQueue';
import { expansionSites, generateMap, playerStart, snapToGeyser, tileToWorld, worldToTile, type MapData, type MapType } from '../src/map/MapData';
import { giveOrder } from '../src/simulation/AiOrders';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../src/simulation/Orders';
import { Simulation } from '../src/simulation/Simulation';
import { Spawner } from '../src/simulation/Spawner';
import { addonProblem, addonSite, canPlace, isGasBuilding } from '../src/systems/Construction';
import { queenGrowing } from '../src/systems/UpgradeSystem';
import { addUnitsInProduction, queuedCount, supplyInProduction } from '../src/systems/ProductionQueue';
import type { BuildOrder, BuildStep } from '../src/training/buildOrders';
import { MacroTracker } from '../src/training/MacroTracker';
import type { PlayerResources } from '../src/types';
import { seedRng } from '../src/utils/SeededRng';

const STEP = 1 / 60;
/** Seconds before its time that a step may be started though its supply is not reached. */
const EARLY = 8;
/** The player looks and clicks this often. */
const THINK = 0.3;
interface Price { minerals: number; gas: number }
interface Site { col: number; row: number }
const ADDON_HOSTS: readonly number[] = [BuildingType.Barracks, BuildingType.Factory, BuildingType.Starport];
const NEEDS_LAB: ReadonlySet<number> = new Set([UnitType.Banshee, UnitType.SiegeTank, UnitType.Marauder]);

/**
 * Plays a build order of the coach alone on a map, by the rules and with the commands of a player: workers without a pause, the next step as soon as its
 * supply is reached and it can be paid for, MULEs and injections, and more supply before it runs out. What it can't keep up with, a person can't.
 */
export class BuildPlayer {
  readonly world: World = createWorld();
  readonly map: MapData;
  readonly res: PlayerResources;
  readonly tracker: MacroTracker;
  /** Supply when each step was started. */
  readonly supplyAt: number[] = [];
  time = 0;
  private readonly owner: Faction;
  private readonly resources: Record<number, PlayerResources>;
  private readonly simulation: Simulation;
  private readonly spawner: Spawner;
  private readonly sites: Site[];
  private nextThought = 0;
  /** A worker on its way to break ground, and where. */
  private errand: { worker: number; type: BuildingType; at: Site; since: number } | null = null;

  constructor(readonly order: BuildOrder, map: MapType = 0, private readonly habits: { gasStopsAt?: number } = {}) {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    this.owner = order.faction;
    this.map = generateMap(map);
    const purse = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    this.resources = { [Faction.Terran]: purse(), [Faction.Zerg]: purse() };
    this.res = this.resources[this.owner];
    this.simulation = new Simulation({ world: this.world, map: this.map, resources: this.resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS });
    this.spawner = new Spawner(this.world, this.map, this.resources);
    this.spawner.setUpMatch(this.owner, true);
    seedRng(1);
    setActivePlayerFaction(Faction.None);
    this.sites = expansionSites(this.map, 'player');
    this.tracker = new MacroTracker(this.owner, order);
  }

  /** Play until the last step is started, or for so many seconds. */
  play(limit: number): void {
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => this.spawner.spawnUnitAt(type, owner, x, y);
    while (this.time < limit && this.tracker.done.includes(null)) {
      this.time += STEP;
      this.simulation.step({
        dt: STEP, gameTime: this.time, commands: [], viewport: {} as CameraView, playerFaction: this.owner, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: (type, owner, col, row) => this.spawner.spawnBuilding(type, owner, col, row),
        clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
      });
      if (this.tracker.update(this.world, this.res, this.time)) this.tracker.done.forEach((at, i) => { if (at !== null) this.supplyAt[i] ??= this.used; });
      if (this.time < this.nextThought) continue;
      this.nextThought = this.time + THINK;
      this.think();
    }
  }

  dispose(): void { this.simulation.dispose(); }

  private get used(): number { return this.res.supplyUsed + supplyInProduction(this.world, this.owner); }

  // ── Looking ──
  private *own(mask = POSITION): Generator<number> {
    for (let eid = 1; eid < this.world.nextEid; eid++) if (faction[eid] === this.owner && hpCurrent[eid] > 0 && hasComponents(this.world, eid, mask)) yield eid;
  }
  private structures(accept: (type: number) => boolean, finished = true): number[] {
    return [...this.own(BUILDING)].filter((eid) => accept(buildingType[eid]) && (!finished || buildState[eid] === BuildState.Complete)).sort((a, b) => a - b);
  }
  private has(type: number): boolean {
    return this.structures((t) => t === type || (type === BuildingType.CommandCenter && isCommandCenter(t)) || (type === BuildingType.Hatchery && isHatchType(t))).length > 0;
  }
  private idle(eid: number): boolean { return queuedCount(eid) < (addonType[eid] === AddonType.Reactor ? 2 : 1) && addonPending[eid] === 0 && upgradingTo[eid] === 0 && mobility[eid] === Mobility.Fixed; }
  private away(eid: number, x: number, y: number): number { return Math.hypot(posX[eid] - x, posY[eid] - y); }
  private get halls(): number[] { return this.structures(isTownHall); }

  // ── Acting ──
  private give(type: CommandType, units: number[], extra: Partial<GameCommand> = {}): void { giveOrder(this.world, { type, units, ...extra }); }
  private affords(price: Price, kept: Price = { minerals: 0, gas: 0 }): boolean {
    return this.res.minerals - kept.minerals >= price.minerals && (price.gas === 0 || this.res.gas - kept.gas >= price.gas);
  }
  private pay(price: Price): void { this.spent.minerals += price.minerals; this.spent.gas += price.gas; }
  /** What orders of this look will cost, before the rules take it. */
  private spent: Price = { minerals: 0, gas: 0 };

  private train(type: UnitType, kept?: Price, queue = false): boolean {
    const { supply, ...price } = productionOrder(type);
    if (this.used + supply > this.res.supplyProvided && supply > 0) return false;
    const tech = UNIT_TECH[type];
    if (tech !== undefined && !this.has(tech)) return false;
    const from = this.structures((t) => BUILDING_DEFS[t]?.produces.includes(type) === true)
      .filter((eid) => this.owner === Faction.Zerg && type !== UnitType.Queen ? larvaCount[eid] > 0 : (type === UnitType.Queen ? !queenGrowing(eid) && upgradingTo[eid] === 0 : this.idle(eid) || (queue && queuedCount(eid) < 2 && addonPending[eid] === 0)))
      .filter((eid) => !this.moving(eid) && mobility[eid] === Mobility.Fixed)
      .filter((eid) => !NEEDS_LAB.has(type) || addonType[eid] === AddonType.TechLab)[0];
    if (from === undefined || !this.affords({ minerals: price.minerals + this.spent.minerals, gas: price.gas + (price.gas > 0 ? this.spent.gas : 0) }, kept)) return false;
    this.give(CommandType.Produce, [from], { data: BUILDING_DEFS[buildingType[from]]!.produces.indexOf(type) });
    this.pay(price);
    return true;
  }

  private think(): void {
    this.spent = { minerals: 0, gas: 0 };
    this.sendWorkers();
    this.callDown();
    this.handOver();
    // What is due, in its order. One that waits for something other than money lets the next ones past, but its price is put aside
    const ahead = this.order.steps.filter((_, i) => this.tracker.done[i] === null).slice(0, 4);
    const kept: Price = { minerals: 0, gas: 0 };
    let short = false;
    if (this.errand) this.build(this.errand.type);
    for (const step of ahead) {
      if (this.used < step.supply && this.time < step.time - EARLY) break;
      if (this.start(step, kept)) continue;
      const price = this.priceOf(step, this.missing(step));
      kept.minerals += price.minerals;
      kept.gas += price.gas;
      if (!this.blocked(step)) short = true;
      if (!this.affords(price)) break;
    }
    // Workers come first, save for the Orbital Command that is about to be possible
    const terran = this.owner === Faction.Terran;
    if (terran) this.trainScvs(ahead); else if (!short) this.train(UnitType.Drone, kept);
    this.moreSupply(ahead, kept);
    const busy = ahead.some(({ goal }) => (goal.kind === 'addon' && goal.by === BuildingType.Barracks) || (goal.kind === 'unit' && BUILDING_DEFS[BuildingType.Barracks]!.produces.includes(goal.type)));
    if (terran && !busy) this.train(UnitType.Marine, kept);
  }

  /** The next step waits for something other than money. */
  private blocked(step: BuildStep): boolean {
    const { goal } = step;
    if (goal.kind === 'structure') { const needs = BUILDING_DEFS[goal.type]!.requires; return needs !== null && !this.has(needs); }
    if (goal.kind === 'research') return !upgradeDef(goal.type)!.at.some((type) => this.has(type));
    if (goal.kind === 'unit') { const tech = UNIT_TECH[goal.type]; return tech !== undefined && !this.has(tech); }
    return false;
  }

  /** How many of the units of a step are still to be made. */
  private missing({ goal }: BuildStep): number {
    if (goal.kind !== 'unit') return 1;
    const counts = new Uint16Array(256);
    addUnitsInProduction(this.world, this.owner, counts);
    for (const eid of this.own()) if (!hasComponents(this.world, eid, BUILDING)) counts[unitType[eid]]++;
    return Math.max(1, (goal.count - counts[goal.type]) / productionOrder(goal.type).units);
  }

  private priceOf(step: BuildStep, times = 1): Price {
    const { goal } = step;
    switch (goal.kind) {
      case 'structure': { const def = BUILDING_DEFS[goal.type]!; return { minerals: def.costMinerals, gas: def.costGas }; }
      case 'unit': { const order = productionOrder(goal.type); return { minerals: order.minerals * times, gas: order.gas * times }; }
      case 'addon': { const def = ADDON_DEFS[goal.type as keyof typeof ADDON_DEFS]; return { minerals: def.minerals, gas: def.gas }; }
      case 'research': return upgradeDef(goal.type)!.costs[0];
    }
  }

  private start(step: BuildStep, kept: Price): boolean {
    const { goal } = step;
    const price = this.priceOf(step);
    if (goal.kind === 'unit') return this.train(goal.type, kept, true);
    if (goal.kind === 'structure') {
      const grown = goal.type === BuildingType.OrbitalCommand || goal.type === BuildingType.Lair;
      if (!grown) return this.build(goal.type, kept);
      const hall = this.halls.find((eid) => buildingType[eid] === (goal.type === BuildingType.Lair ? BuildingType.Hatchery : BuildingType.CommandCenter) && queuedCount(eid) === 0 && upgradingTo[eid] === 0);
      if (hall === undefined || this.blocked(step) || !this.affords(price, kept)) return false;
      this.give(CommandType.BuildingUpgrade, [hall], { data: goal.type });
    } else if (goal.kind === 'addon') {
      const host = this.structures((type) => type === goal.by).find((eid) => queuedCount(eid) === 0 && addonType[eid] === 0 && addonPending[eid] === 0 && mobility[eid] === Mobility.Fixed);
      if (host === undefined || !this.affords(price, kept)) return false;
      this.give(CommandType.Addon, [host], { data: goal.type });
    } else {
      const { at, lab } = upgradeDef(goal.type)!;
      // A Tech Lab does its research itself
      const place = this.structures((type) => at.includes(type)).filter((eid) => !lab || addonType[eid] === AddonType.TechLab).map((eid) => (lab ? addonEid[eid] : eid)).find((eid) => queuedCount(eid) === 0);
      if (place === undefined || !this.affords(price, kept)) return false;
      this.give(CommandType.Research, [place], { data: goal.type });
    }
    this.pay(price);
    return true;
  }

  private trainScvs(ahead: readonly BuildStep[]): void {
    const orbital = ahead.slice(0, 2).some(({ goal }) => goal.kind === 'structure' && goal.type === BuildingType.OrbitalCommand);
    for (const hall of this.halls) {
      if (!this.idle(hall)) continue;
      // An SCV takes 12 seconds; the hall should be free when the Barracks is done
      if (orbital && buildingType[hall] === BuildingType.CommandCenter && (this.has(BuildingType.Barracks) || this.structures((t) => t === BuildingType.Barracks, false).some((eid) => buildProgress[eid] > 0.85))) continue;
      if (this.res.minerals - this.spent.minerals < 50 || this.used >= this.res.supplyProvided || [...this.own(WORKER)].length >= 66) continue;
      this.give(CommandType.Produce, [hall], { data: 0 });
      this.pay({ minerals: 50, gas: 0 });
    }
  }

  /** Room for what will be made while the next Overlord or Supply Depot grows, unless the build is about to add some itself. */
  private moreSupply(ahead: readonly BuildStep[], kept: Price): void {
    const type = this.owner === Faction.Terran ? BuildingType.SupplyDepot : UnitType.Overlord;
    const listed = ahead.some(({ goal, supply }) => (goal.kind === 'structure' || goal.kind === 'unit') && goal.type === type && supply <= this.used + 4);
    if (listed || this.used < 20 || this.res.supplyProvided >= 200) return;
    let coming = 0;
    if (this.owner === Faction.Terran) for (const eid of this.structures((t) => t === BuildingType.SupplyDepot || t === BuildingType.CommandCenter, false)) { if (buildState[eid] !== BuildState.Complete) coming += BUILDING_DEFS[buildingType[eid]]!.supplyProvided; }
    else { const units = new Uint16Array(256); addUnitsInProduction(this.world, this.owner, units); coming += units[UnitType.Overlord] * 8; }
    if (this.used + 3 + this.halls.length * 3 < this.res.supplyProvided + coming) return;
    if (this.owner === Faction.Terran) { if (!this.errand && this.affords({ minerals: 80, gas: 0 }, kept)) this.build(BuildingType.SupplyDepot); } else this.train(UnitType.Overlord, kept);
  }

  // ── Workers ──
  private sendWorkers(): void {
    // They can be sent a little before it is done, and wait beside it
    const gasWorks = this.structures(isGasBuilding, false).filter((eid) => resourceRemaining[eid] > 0 && (buildState[eid] === BuildState.Complete || buildProgress[eid] > 0.9));
    const onGas = new Map(gasWorks.map((eid) => [eid, 0]));
    const miners: number[] = [];
    const idle: number[] = [];
    for (const eid of this.own(WORKER)) {
      if (unitType[eid] === UnitType.MULE || eid === this.errand?.worker) continue;
      if (workerState[eid] === WorkerState.Idle) { if (commandMode[eid] === 0) idle.push(eid); continue; }
      const works = gasWorks.find((g) => workerTargetEid[eid] === g);
      if (works !== undefined) onGas.set(works, onGas.get(works)! + 1); else miners.push(eid);
    }
    const enough = this.habits.gasStopsAt !== undefined && (this.gasMined ||= this.res.gas >= this.habits.gasStopsAt);
    this.assigned = this.assigned.filter(({ until }) => until > this.time);
    for (const [works, count] of onGas) {
      const coming = this.assigned.filter((a) => a.works === works).length;
      if (enough) {
        for (const eid of this.own(WORKER)) if (workerTargetEid[eid] === works && !this.leaving.has(eid)) { this.leaving.add(eid); this.mine(eid); }
        continue;
      }
      if (count + coming >= 3) continue;
      const near = [...idle, ...miners].filter((eid) => !this.assigned.some((a) => a.worker === eid)).sort((a, b) => this.away(a, posX[works], posY[works]) - this.away(b, posX[works], posY[works]))[0];
      if (near === undefined) continue;
      this.assigned.push({ worker: near, works, until: this.time + 6 });
      this.give(CommandType.Move, [near], { wx: posX[works], wy: posY[works], targetEid: works });
    }
    for (const eid of idle) if (!this.assigned.some((a) => a.worker === eid)) this.mine(eid);
    this.spread(miners);
  }
  private assigned: { worker: number; works: number; until: number }[] = [];
  private gasMined = false;
  private readonly leaving = new Set<number>();

  private mine(worker: number, near = worker): void {
    let best = 0;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, RESOURCE) || resourceType[eid] !== ResourceType.Mineral || resourceRemaining[eid] <= 0) continue;
      if (best === 0 || this.away(eid, posX[near], posY[near]) < this.away(best, posX[near], posY[near])) best = eid;
    }
    if (best > 0) this.give(CommandType.Move, [worker], { wx: posX[best], wy: posY[best], targetEid: best });
  }

  /** Move a few over to a hall that has just been finished. */
  private spread(miners: number[]): void {
    const { halls } = this;
    if (halls.length < 2 || this.time < this.nextSpread) return;
    this.nextSpread = this.time + 4;
    const at = halls.map((hall) => miners.filter((eid) => this.away(eid, posX[hall], posY[hall]) < 9 * TILE_SIZE));
    const full = at.findIndex((list) => list.length > 16);
    const free = at.findIndex((list) => list.length < 14);
    if (full >= 0 && free >= 0) for (const eid of at[full].slice(0, Math.min(4, at[full].length - 16))) this.mine(eid, halls[free]);
  }
  private nextSpread = 0;

  private callDown(): void {
    for (const eid of this.structures((type) => type === BuildingType.OrbitalCommand)) {
      if (energy[eid] < ORBITAL_CALL_COST) continue;
      let patch = 0;
      for (let r = 1; r < this.world.nextEid; r++) if (hasComponents(this.world, r, RESOURCE) && resourceType[r] === ResourceType.Mineral && this.away(r, posX[eid], posY[eid]) < 9 * TILE_SIZE && (patch === 0 || resourceRemaining[r] > resourceRemaining[patch])) patch = r;
      if (patch > 0) this.give(CommandType.CalldownMule, [eid], { wx: posX[patch], wy: posY[patch], targetEid: patch });
    }
    for (const queen of this.own()) {
      if (hasComponents(this.world, queen, BUILDING) || unitType[queen] !== UnitType.Queen || energy[queen] < 25) continue;
      const hall = this.halls.filter((eid) => injectTimer[eid] <= 0).sort((a, b) => this.away(a, posX[queen], posY[queen]) - this.away(b, posX[queen], posY[queen]))[0];
      if (hall !== undefined) this.give(CommandType.InjectLarva, [queen], { targetEid: hall, wx: posX[hall], wy: posY[hall] });
    }
  }

  // ── Structures ──
  /** Sends a worker so that it arrives when the money is there, and lets it break ground. */
  private build(type: BuildingType, kept: Price = { minerals: 0, gas: 0 }): boolean {
    const def = BUILDING_DEFS[type]!;
    if (def.requires !== null && !this.has(def.requires)) return false;
    if (this.placed.some(({ until }) => this.time < until - 4)) return false;
    if (!this.errand) {
      const at = this.siteFor(type);
      if (!at) return false;
      const middle = tileToWorld(at.col, at.row);
      const worker = [...this.own(WORKER)].filter((eid) => unitType[eid] !== UnitType.MULE && commandMode[eid] !== CommandMode.Build && workerState[eid] !== WorkerState.Idle && !this.assigned.some((a) => a.worker === eid))
        .sort((a, b) => this.away(a, middle.x, middle.y) - this.away(b, middle.x, middle.y))[0];
      if (worker === undefined) return false;
      const walk = this.away(worker, middle.x, middle.y) / moveSpeed[worker];
      const income = [...this.own(WORKER)].length * 0.9;
      if (this.res.minerals - this.spent.minerals - kept.minerals + walk * income < def.costMinerals || (def.costGas > 0 && this.res.gas - kept.gas + walk * 2 < def.costGas)) return false;
      this.errand = { worker, type, at, since: this.time };
      this.give(CommandType.Move, [worker], { wx: middle.x, wy: middle.y });
      return false;
    }
    const { worker, at, since } = this.errand;
    if (this.errand.type !== type) return false;
    if (hpCurrent[worker] <= 0 || this.time - since > 40 || !canPlace(this.map, this.owner, type, at.col, at.row)) { this.errand = null; return false; }
    const middle = tileToWorld(at.col, at.row);
    if (this.away(worker, middle.x, middle.y) > TILE_SIZE * (def.tileWidth / 2 + 2) || !this.affords({ minerals: def.costMinerals, gas: def.costGas })) return false;
    this.give(CommandType.BuildPlace, [worker], { wx: middle.x, wy: middle.y, data: type });
    this.pay({ minerals: def.costMinerals, gas: def.costGas });
    this.errand = null;
    this.placed.push({ ...at, until: this.time + 5 });
    return true;
  }

  /** Sites given away a moment ago, which the map does not show yet. */
  private placed: (Site & { until: number })[] = [];

  private siteFor(type: BuildingType): Site | null {
    const { map, owner } = this;
    if (isTownHall(type)) return this.sites.find(({ col, row }) => canPlace(map, owner, type, col, row)) ?? null;
    const home = playerStart(map);
    if (isGasBuilding(type)) {
      for (const hall of this.structures(isTownHall)) { const { col, row } = worldToTile(posX[hall], posY[hall]); const geyser = snapToGeyser(map, col, row, 9); if (geyser) return geyser; }
      return null;
    }
    // On the side of the hall that has no minerals, with room for an add-on and to walk around it
    const host = ADDON_HOSTS.includes(type);
    const { tileWidth, tileHeight } = BUILDING_DEFS[type]!;
    let ox = 0;
    let oy = 0;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      const at = worldToTile(posX[eid], posY[eid]);
      if (hasComponents(this.world, eid, RESOURCE) && Math.hypot(at.col - home.col, at.row - home.row) < 10) { ox += home.col - at.col; oy += home.row - at.row; }
    }
    const reach = Math.hypot(ox, oy) || 1;
    const from = { col: home.col + Math.round((ox / reach) * 7), row: home.row + Math.round((oy / reach) * 7) };
    const waiting = this.structures((t) => ADDON_HOSTS.includes(t), false).filter((eid) => addonType[eid] === 0 && mobility[eid] === Mobility.Fixed).map(addonSite);
    for (let radius = 0; radius < 16; radius++) {
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
          const col = from.col + dc;
          const row = from.row + dr;
          if (waiting.some((s) => Math.abs(s.col - 0.5 - col) < 1 + tileWidth / 2 + (host ? 1 : 0) && Math.abs(s.row - 0.5 - row) < 1 + tileHeight / 2)) continue;
          if (this.placed.some((s) => this.time < s.until && Math.abs(s.col - col) < 7 && Math.abs(s.row - row) < 4)) continue;
          if (this.handovers.some((h) => !h.landed && Math.abs(h.place.col - col) < 7 && Math.abs(h.place.row - row) < 5)) continue;
          if (!canPlace(map, owner, type, col, row) || (host && addonProblem(map, col, row))) continue;
          let clear = true;
          for (let r = row - (tileHeight >> 1) - 1; r <= row - (tileHeight >> 1) + tileHeight && clear; r++) {
            for (let c = col - (tileWidth >> 1) - 1; c <= col - (tileWidth >> 1) + tileWidth + (host ? 2 : 0) && clear; c++) clear = map.walkable[r * map.cols + c] === 1;
          }
          if (clear) return { col, row };
        }
      }
    }
    return null;
  }

  /** Add-ons that one structure puts up for another: the first leaves as soon as it stands, the second lands in its place once it is done. */
  private handOver(): void {
    this.order.steps.forEach(({ goal }, i) => {
      if (goal.kind !== 'addon' || goal.goesTo === undefined || this.tracker.done[i] === null || this.handovers.some((h) => h.step === i)) return;
      const giver = this.structures((type) => type === goal.by).find((eid) => addonType[eid] === goal.type && mobility[eid] === Mobility.Fixed && queuedCount(eid) === 0);
      if (giver === undefined) return;
      this.handovers.push({ step: i, giver, to: goal.goesTo, taker: 0, place: worldToTile(posX[giver], posY[giver]), landed: false });
      this.give(CommandType.LeaveGround, [giver]);
    });
    for (const h of this.handovers) {
      if (h.giver > 0 && mobility[h.giver] === Mobility.Loose) {
        const site = this.siteFor(buildingType[h.giver]);
        if (site) this.settle(h.giver, site);
        h.giver = 0;
      }
      if (h.landed) continue;
      h.taker ||= this.structures((type) => type === h.to).find((eid) => mobility[eid] === Mobility.Fixed && queuedCount(eid) === 0 && addonType[eid] === 0 && addonPending[eid] === 0) ?? 0;
      if (h.taker === 0 || (h.giver > 0 && mobility[h.giver] === Mobility.Fixed)) continue;
      if (mobility[h.taker] === Mobility.Fixed) {
        if (addonType[h.taker] !== 0) h.landed = true; else this.give(CommandType.LeaveGround, [h.taker]);
      } else if (mobility[h.taker] === Mobility.Loose && this.time > this.nextLanding) { this.nextLanding = this.time + 3; this.settle(h.taker, h.place); }
    }
  }
  private nextLanding = 0;
  private readonly handovers: { step: number; giver: number; to: BuildingType; taker: number; place: Site; landed: boolean }[] = [];
  private settle(eid: number, { col, row }: Site): void { const to = tileToWorld(col, row); this.give(CommandType.Settle, [eid], { wx: to.x, wy: to.y, data: buildingType[eid] }); }
  /** An add-on is on its way to a structure of this kind, which should have nothing in its queue when it is time to fly over. */
  private moving(eid: number): boolean {
    return this.order.steps.some(({ goal }, i) => goal.kind === 'addon' && goal.goesTo === buildingType[eid] && this.tracker.done[i] !== null && !this.handovers.some((h) => h.step === i && h.landed));
  }
}
