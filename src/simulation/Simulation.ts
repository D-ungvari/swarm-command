import type { Viewport } from 'pixi-viewport';
import type { GameCommand } from '../input/CommandQueue';
import type { World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import type { PlayerResources } from '../types';
import type { Faction } from '../constants';
import { SimulationEventQueue, type SimulationEventSink } from './SimulationEvents';
import { spatialHash } from '../ecs/SpatialHash';
import { commandSystem } from '../systems/CommandSystem';
import { buildSystem } from '../systems/BuildSystem';
import { productionSystem } from '../systems/ProductionSystem';
import { upgradeSystem } from '../systems/UpgradeSystem';
import { movementSystem } from '../systems/MovementSystem';
import { fogSystem } from '../systems/FogSystem';
import { detectionSystem } from '../systems/DetectionSystem';
import { combatSystem } from '../systems/CombatSystem';
import { abilitySystem } from '../systems/AbilitySystem';
import { morphSystem } from '../systems/MorphSystem';
import { gatherSystem } from '../systems/GatherSystem';
import { deathSystem } from '../systems/DeathSystem';
import { creepSystem } from '../systems/CreepSystem';

export interface SimulationContext {
  world: World;
  map: MapData;
  resources: Record<number, PlayerResources>;
  events?: SimulationEventSink;
}

export interface SimulationStep {
  dt: number;
  gameTime: number;
  commands: GameCommand[];
  viewport: Viewport;
  playerFaction: Faction;
  fogEnabled: boolean;
  spawnUnit: (type: number, faction: number, x: number, y: number) => number;
  spawnProducedUnit: (type: number, faction: number, x: number, y: number) => number;
  clearEntity: (eid: number) => void;
  afterGather?: (gatheredResources: number) => void;
  afterDeath?: () => void;
}

export interface SimulationStepResult {
  gatheredResources: number;
}

/**
 * Headless-capable owner of the production simulation tick sequence.
 * Clock accumulation and browser lifecycle remain with Game until E02/E10.
 */
export class Simulation {
  private static activeSession: Simulation | null = null;
  private disposed = false;
  readonly events: SimulationEventSink;

  constructor(readonly context: SimulationContext) {
    if (Simulation.activeSession) throw new Error('Only one active simulation session is supported until E10');
    this.events = context.events ?? new SimulationEventQueue();
    Simulation.activeSession = this;
  }

  static hasActiveSession(): boolean {
    return Simulation.activeSession !== null;
  }

  step(input: SimulationStep): SimulationStepResult {
    if (this.disposed || Simulation.activeSession !== this) throw new Error('Cannot step a disposed or inactive simulation');
    const { world, map, resources } = this.context;
    const { dt, gameTime } = input;
    spatialHash.rebuild(world);
    commandSystem(world, input.commands, input.viewport, map, gameTime, resources, input.playerFaction, this.events);
    buildSystem(world, dt, resources, gameTime, map);
    productionSystem(world, dt, resources, map, input.spawnProducedUnit, gameTime, this.events);
    upgradeSystem(world, dt, resources);
    movementSystem(world, dt, map, gameTime);
    if (input.fogEnabled) fogSystem(world, map);

    const playerResources = resources[input.playerFaction];
    const resourcesBefore = playerResources.minerals + playerResources.gas;
    detectionSystem(world);
    combatSystem(world, dt, gameTime, map, resources, this.events);
    abilitySystem(world, dt, gameTime, this.events);
    morphSystem(world, dt, input.spawnUnit, input.clearEntity);
    gatherSystem(world, dt, map, resources, this.events);
    const resourcesAfter = playerResources.minerals + playerResources.gas;
    const gatheredResources = resourcesAfter - resourcesBefore;
    input.afterGather?.(gatheredResources);
    deathSystem(world, gameTime, map, resources, dt, this.events);
    input.afterDeath?.();
    creepSystem(world, map, dt);

    return { gatheredResources };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (Simulation.activeSession === this) Simulation.activeSession = null;
  }
}
