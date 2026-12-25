import { BuildingType, type Difficulty, Faction, MAX_ENTITIES, isTownHall, setActivePlayerFaction, STARTING_MINERALS, UpgradeType } from '../constants';
import { atkDamage, BUILDING, buildingType, faction, hpCurrent, POSITION, resetComponents, vanished, WORKER } from '../ecs/components';
import { createWorld, hasComponents, type World } from '../ecs/world';
import type { CameraView } from '../input/CameraView';
import { generateMap, type MapData, type MapType } from '../map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../simulation/Orders';
import { Simulation } from '../simulation/Simulation';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { Spawner } from '../simulation/Spawner';
import { addAI, aiSystem, hasConceded, initAI } from '../systems/AISystem';
import type { PlayerResources } from '../types';
import { seedRng } from '../utils/SeededRng';
import { Watchdog } from './Watchdog';

const STEP = 1 / 60;
const DEAF: SimulationEventSink = { emit: () => { /* nobody is watching */ } };

export interface AiMatchSetup {
  map: MapType;
  seed: number;
  /** The faction on the first starting position. */
  home?: Faction.Terran | Faction.Zerg;
  terran?: Difficulty;
  zerg?: Difficulty;
  /** Builds to play instead of random ones; see data/aiPlans.ts. */
  terranPlan?: string;
  zergPlan?: string;
}

/** Two computer players without a screen, watched by a Watchdog. The same seed plays the same match. */
export class AiMatch {
  readonly world: World = createWorld();
  readonly map: MapData;
  readonly resources: Record<number, PlayerResources>;
  readonly watchdog: Watchdog;
  time = 0;
  /** Called after each part of every tick; for tools/profile.ts. */
  lap?: (part: string) => void;
  private readonly simulation: Simulation;
  private readonly spawner: Spawner;

  constructor({ map, seed, home = Faction.Terran, terran = 1, zerg = 1, terranPlan, zergPlan }: AiMatchSetup) {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid); // component arrays outlive a world
    this.map = generateMap(map);
    const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    this.resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    this.simulation = new Simulation({ world: this.world, map: this.map, resources: this.resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: DEAF });
    this.spawner = new Spawner(this.world, this.map, this.resources);
    this.spawner.setUpMatch(home, true);
    seedRng(seed);
    setActivePlayerFaction(Faction.None);
    initAI(terran, Faction.Terran, this.map, home === Faction.Terran ? 'player' : 'enemy', terranPlan);
    addAI(zerg, Faction.Zerg, this.map, home === Faction.Zerg ? 'player' : 'enemy', zergPlan);
    this.watchdog = new Watchdog(this.world, this.map);
  }

  /** Play on for some game seconds. Returns false once the match is decided. */
  run(seconds: number): boolean {
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => this.spawner.spawnUnitAt(type, owner, x, y);
    const spawnBuilding = (type: number, owner: number, col: number, row: number): number => this.spawner.spawnBuilding(type, owner, col, row);
    for (let i = 0; i < seconds * 60; i++) {
      this.time += STEP;
      this.simulation.step({
        dt: STEP, gameTime: this.time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding,
        clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
        lap: this.lap,
        afterDeath: () => aiSystem(this.world, STEP, this.time, this.map, this.resources, (type, side, col, row) => this.spawner.spawnBuilding(type, side, col, row)),
      });
      this.watchdog.update(this.time);
      if (i % 60 === 0 && this.winner() !== null) return false;
    }
    return true;
  }

  /** The one that said "gg" instead of fighting to the last structure, or null. */
  conceded(): Faction | null {
    return [Faction.Terran, Faction.Zerg].find(hasConceded) ?? null;
  }

  /** The faction that is left, or null while both play on. */
  winner(): Faction | null {
    const standing = [Faction.Terran, Faction.Zerg].filter((owner) => {
      if (hasConceded(owner)) return false;
      for (let eid = 1; eid < this.world.nextEid; eid++) {
        if (faction[eid] === owner && hpCurrent[eid] > 0 && hasComponents(this.world, eid, BUILDING) && buildingType[eid] !== BuildingType.CreepTumor) return true;
      }
      return false;
    });
    return standing.length === 1 ? standing[0] : null;
  }

  /** Workers, fighting units and town halls of one side. */
  census(owner: Faction): { workers: number; army: number; bases: number } {
    const census = { workers: 0, army: 0, bases: 0 };
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (faction[eid] !== owner || hpCurrent[eid] <= 0 || !hasComponents(this.world, eid, POSITION)) continue;
      if (hasComponents(this.world, eid, BUILDING)) { if (isTownHall(buildingType[eid])) census.bases++; }
      else if (hasComponents(this.world, eid, WORKER)) census.workers++;
      else if (atkDamage[eid] > 0) census.army++;
    }
    return census;
  }

  dispose(): void { this.simulation.dispose(); }
}
