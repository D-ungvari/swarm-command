import { type World, hasComponents } from '../ecs/world';
import {
  BUILDING, UNIT_TYPE, buildState, buildingType, faction, hpCurrent, larvaCount, mobility,
  prodUnitType, unitType, upgradingTo, workerState, WORKER, commandMode, energy,
} from '../ecs/components';
import { AddonType, BuildingType, BuildState, Faction, LARVA_MAX, Mobility, UnitType, isHatchType, ORBITAL_CALL_COST, isCommandCenter, isTownHall } from '../constants';
import type { PlayerResources } from '../types';
import { addUnitsInProduction, supplyInProduction } from '../systems/ProductionQueue';
import { researchAt } from '../systems/UpgradeSystem';
import type { BuildOrder, StepGoal } from './buildOrders';

const SAMPLE_INTERVAL = 0.25;
/** A step within this many seconds of the reference counts as on time. */
export const ON_TIME_MARGIN = 5;
/** Seconds behind the reference after which a step counts as left out, once a later one has been started. */
const PASSED_OVER = 20;
/** Nobody is still on an opening this many seconds after its last step. */
const BUILD_OVER = 180;

export interface MacroReport {
  /** Seconds spent at the supply limit. */
  supplyBlocked: number;
  /** How long there was a town hall to play from. */
  standing: number;
  /** Seconds in which a town hall stood idle although there were minerals for a worker. */
  townHallIdle: number;
  /** Seconds an Orbital Command sat on enough energy for another call, summed over all of them. */
  energyWasted: number;
  /** Seconds of wasted larva regeneration, summed over hatcheries. */
  larvaWasted: number;
  averageMinerals: number;
  averageGas: number;
  idleWorkerSeconds: number;
  /** Worker count at each full minute. */
  workersByMinute: number[];
  steps: { label: string; supply: number; target: number; done: number | null }[];
}

/** Watches one player's economy against a reference build. It only reads the match, never changes it. */
export class MacroTracker {
  readonly done: (number | null)[];
  private sampled = 0;
  private lastSample = 0;
  private standing = 0;
  private supplyBlocked = 0;
  private townHallIdle = 0;
  private energyWasted = 0;
  private larvaWasted = 0;
  private bankMinerals = 0;
  private bankGas = 0;
  private idleWorkerSeconds = 0;
  private readonly workersByMinute: number[] = [];
  private readonly units = new Uint16Array(256);
  private readonly structures = new Uint16Array(256);
  private readonly addons = new Uint16Array(8);

  constructor(private readonly owner: Faction, readonly order: BuildOrder | null) {
    this.done = (order?.steps ?? []).map(() => null);
  }

  /**
   * The step to do now, or -1 once the build is behind you. A step that you left out holds nobody up: it is passed over when a later one
   * has been started and it is late itself.
   */
  nextStep(time: number): number { return this.over(time) ? -1 : this.done.findIndex((at, i) => at === null && !this.leftOut(i, time)); }

  /** Not done, and either the player went on without it or the whole build is long past. */
  leftOut(i: number, time: number): boolean {
    if (this.done[i] !== null || !this.order) return false;
    return this.over(time) || (time - this.order.steps[i].time > PASSED_OVER && this.done.some((at, later) => later > i && at !== null));
  }

  private over(time: number): boolean { return this.order !== null && time > (this.order.steps.at(-1)?.time ?? 0) + BUILD_OVER; }

  /** Returns true when a build step was completed. */
  update(world: World, res: PlayerResources, time: number): boolean {
    const dt = time - this.lastSample;
    if (dt < SAMPLE_INTERVAL) return false;
    this.lastSample = time;
    this.sampled += dt;
    this.sampleEconomy(world, res, dt, time);

    let changed = false;
    this.order?.steps.forEach((step, i) => {
      if (this.done[i] !== null || !this.reached(step.goal, res, world)) return;
      this.done[i] = time;
      changed = true;
    });
    return changed;
  }

  report(): MacroReport {
    const seconds = Math.max(1, this.sampled);
    return {
      standing: this.standing, supplyBlocked: this.supplyBlocked, townHallIdle: this.townHallIdle, energyWasted: this.energyWasted, larvaWasted: this.larvaWasted,
      averageMinerals: this.bankMinerals / seconds, averageGas: this.bankGas / seconds, idleWorkerSeconds: this.idleWorkerSeconds,
      workersByMinute: [...this.workersByMinute],
      steps: (this.order?.steps ?? []).map((step, i) => ({ label: step.label, supply: step.supply, target: step.time, done: this.done[i] })),
    };
  }

  private sampleEconomy(world: World, res: PlayerResources, dt: number, time: number): void {
    this.units.fill(0);
    this.structures.fill(0);
    this.addons.fill(0);
    let workers = 0;
    let idleHall = false;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (faction[eid] !== this.owner || hpCurrent[eid] <= 0) continue;
      if (hasComponents(world, eid, BUILDING)) {
        const type = buildingType[eid];
        this.structures[type]++;
        // A Lair is still a hatchery, and one that is being grown already counts as started
        if (type !== BuildingType.Hatchery && isHatchType(type)) this.structures[BuildingType.Hatchery]++;
        if (upgradingTo[eid] > 0) this.structures[upgradingTo[eid]]++;
        if (isTownHall(type)) this.standing = time;
        // Also one that stands alone while two structures change places
        if (type === BuildingType.TechLab) this.addons[AddonType.TechLab]++;
        if (type === BuildingType.Reactor) this.addons[AddonType.Reactor]++;
        if (buildState[eid] !== BuildState.Complete) continue;
        if (type === BuildingType.OrbitalCommand) {
          this.structures[BuildingType.CommandCenter]++;
          if (energy[eid] >= ORBITAL_CALL_COST) this.energyWasted += dt;
        }
        if (isCommandCenter(type) && mobility[eid] === Mobility.Fixed && prodUnitType[eid] === 0 && upgradingTo[eid] === 0) idleHall = true;
        if (isHatchType(type) && larvaCount[eid] >= LARVA_MAX) this.larvaWasted += dt;
      } else if (hasComponents(world, eid, UNIT_TYPE)) {
        this.units[unitType[eid]]++;
        if (hasComponents(world, eid, WORKER) && unitType[eid] !== UnitType.MULE) {
          workers++;
          if (workerState[eid] === 0 && commandMode[eid] === 0) this.idleWorkerSeconds += dt;
        }
      }
    }
    if (idleHall && res.minerals >= 50) this.townHallIdle += dt;
    if (res.supplyProvided < 200 && res.supplyUsed + supplyInProduction(world, this.owner) >= res.supplyProvided) this.supplyBlocked += dt;
    this.bankMinerals += res.minerals * dt;
    this.bankGas += res.gas * dt;
    if (time >= (this.workersByMinute.length + 1) * 60) this.workersByMinute.push(workers);
    // Morphs use their source up; an Overseer or a transport was an Overlord once
    this.units[UnitType.Overlord] += this.units[UnitType.Overseer] + this.units[UnitType.OverlordTransport];
    addUnitsInProduction(world, this.owner, this.units);
  }

  private reached(goal: StepGoal, res: PlayerResources, world: World): boolean {
    switch (goal.kind) {
      case 'structure': return this.structures[goal.type] >= goal.count;
      case 'unit': return this.units[goal.type] >= goal.count;
      case 'addon': return this.addons[goal.type] >= goal.count;
      case 'research': {
        if (res.upgrades[goal.type] > 0) return true;
        for (let eid = 1; eid < world.nextEid; eid++) {
          if (faction[eid] === this.owner && hpCurrent[eid] > 0 && researchAt(eid) === goal.type) return true;
        }
        return false;
      }
    }
  }
}
