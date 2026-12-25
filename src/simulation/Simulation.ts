import { eggsSystem } from '../systems/Eggs';
import { specialistSystem } from '../systems/SpecialistSystem';
import { salvageSystem, unloadSystem } from '../systems/CargoSystem';
import type { CameraView } from '../input/CameraView';
import type { GameCommand } from '../input/CommandQueue';
import { takeOrders } from './AiOrders';
import { CommandGateway } from './CommandGateway';
import { type CommandEnvelope, type CommandExecutionResult } from './Commands';
import type { World } from '../ecs/world';
import type { MapData } from '../map/MapData';
import type { PlayerResources } from '../types';
import { activePlayerFaction, type Faction } from '../constants';
import { SimulationEventQueue, type SimulationEvent, type SimulationEventSink } from './SimulationEvents';
import { spatialHash } from '../ecs/SpatialHash';
import { commandSystem, issuePathCommand } from '../systems/CommandSystem';
import type { CommandEffectResult } from './Commands';
import { buildSystem } from '../systems/BuildSystem';
import { productionSystem } from '../systems/ProductionSystem';
import { transformSystem } from '../systems/Transform';
import { upgradeSystem } from '../systems/UpgradeSystem';
import { mobileStructureSystem } from '../systems/MobileStructures';
import { movementSystem, restartMovement } from '../systems/MovementSystem';
import { betterWays } from '../map/Routes';
import { queuedOrderSystem, restartQueuedOrders } from '../systems/QueuedOrders';
import { rallySystem } from '../systems/Rally';
import { fogSystem } from '../systems/FogSystem';
import { memorySystem } from '../systems/Memory';
import { detectionSystem } from '../systems/DetectionSystem';
import { combatSystem } from '../systems/CombatSystem';
import { autocastSystem, restartAutocast } from '../systems/Autocast';
import { abilitySystem } from '../systems/AbilitySystem';
import { regenSystem } from '../systems/RegenSystem';
import { plantTumor } from '../systems/CreepTumorSystem';
import { siegedGroundSystem } from '../systems/SiegedGround';
import { mindControlSystem } from '../systems/MindControl';
import { morphSystem } from '../systems/MorphSystem';
import { orbitalSystem } from '../systems/OrbitalSystem';
import { gatherSystem } from '../systems/GatherSystem';
import { deathSystem } from '../systems/DeathSystem';
import { creepSystem } from '../systems/CreepSystem';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from './Orders';

export interface SimulationContext {
  world: World;
  map: MapData;
  resources: Record<number, PlayerResources>;
  /** Maximum queued intents from the active ruleset; required outside development fixtures. */
  unitOrderCapacity?: number;
  events?: SimulationEventSink;
}

export interface SimulationStep {
  dt: number;
  gameTime: number;
  commands: Array<GameCommand | CommandEnvelope>;
  viewport: CameraView;
  playerFaction: Faction;
  fogEnabled: boolean;
  /** Whose sight fills the fog grid; the active player's unless a spectator picks a side. */
  fogViewer?: Faction;
  spawnUnit: (type: number, faction: number, x: number, y: number) => number;
  spawnProducedUnit: (type: number, faction: number, x: number, y: number) => number;
  /** Optional in headless or non-building sessions; BuildPlace rejects when absent. */
  spawnBuilding?: (type: number, faction: number, col: number, row: number) => number;
  /** Nothing calls it any more: units that morph stay who they are. */
  clearEntity?: (eid: number) => void;
  afterGather?: (gatheredResources: number, damageDealt: number, damageTaken: number, gatheredGas: number) => void;
  afterDeath?: () => void;
  /** Called whenever a part of the tick is done; for tools/profile.ts. */
  lap?: (part: string) => void;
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
  readonly commandGateway: CommandGateway;
  lastCommandResults: CommandExecutionResult[] = [];
  /** Eggs laid in the last step, for whoever shows them. */
  laidEggs: number[] = [];
  private tick = 0;

  constructor(readonly context: SimulationContext) {
    if (Simulation.activeSession) throw new Error('Only one active simulation session is supported until E10');
    const devBuild = (import.meta as ImportMeta & { readonly env?: { readonly DEV?: boolean } }).env?.DEV === true;
    const orderCapacity = context.unitOrderCapacity ?? (devBuild ? DEVELOPMENT_MAX_UNIT_ORDERS : undefined);
    if (orderCapacity === undefined) {
      throw new Error('A ruleset-certified unit order capacity is required before production simulation can start');
    }
    configureUnitOrders(context.world, orderCapacity);
    this.events = context.events ?? new SimulationEventQueue();
    this.commandGateway = new CommandGateway(context.world);
    restartMovement();
    restartQueuedOrders();
    restartAutocast();
    Simulation.activeSession = this;
  }

  static hasActiveSession(): boolean {
    return Simulation.activeSession !== null;
  }

  step(input: SimulationStep): SimulationStepResult {
    if (this.disposed || Simulation.activeSession !== this) throw new Error('Cannot step a disposed or inactive simulation');
    const { world, map, resources } = this.context;
    const { dt, gameTime, lap } = input;
    let damageDealt = 0;
    let damageTaken = 0;
    const tickEvents: SimulationEventSink = {
      emit: (event: SimulationEvent) => {
        this.events.emit(event);
        if (event.type === 'damage-indicator' && event.damage.time === gameTime) {
          if (event.damage.color === 0xaaddff) damageDealt += event.damage.amount;
          else damageTaken += event.damage.amount;
        }
      },
    };
    spatialHash.rebuild(world);
    lap?.('hash');
    const executionTick = this.tick + 1;
    const commandBatch = this.commandGateway.execute(input.commands, executionTick, input.playerFaction, resources);
    this.tick = executionTick;
    const effects = commandSystem(
      world, [...commandBatch.commands, ...takeOrders(world)], input.viewport, map, gameTime, resources, input.playerFaction,
      tickEvents, input.spawnBuilding, input.spawnUnit,
    );
    let dispatchedIndex = 0;
    this.lastCommandResults = commandBatch.results.map((result) => {
      if (result.status !== 'dispatched') return result;
      const effect: CommandEffectResult | undefined = effects[dispatchedIndex++];
      return effect ? { ...result, effect } : result;
    });
    lap?.('orders');
    // Commands such as cancel and lethal targeted abilities can kill an entity.
    // Make that death logical before build/production systems inspect it.
    deathSystem(world, gameTime, map, resources, 0, tickEvents);
    buildSystem(world, dt, resources, gameTime, map, input.spawnBuilding, tickEvents);
    productionSystem(world, dt, resources, map, input.spawnProducedUnit, gameTime, tickEvents);
    this.laidEggs = eggsSystem(world);
    upgradeSystem(world, dt, resources);
    mobileStructureSystem(world, dt, gameTime, map, tickEvents);
    rallySystem(world);
    queuedOrderSystem(world, map, gameTime);
    unloadSystem(world, map, gameTime);
    betterWays(map);
    lap?.('build');
    movementSystem(world, dt, map, gameTime);
    lap?.('movement');
    if (input.fogEnabled) fogSystem(world, map, input.fogViewer);
    lap?.('fog');

    const playerResources = resources[input.playerFaction];
    const gasBefore = playerResources.gas;
    const resourcesBefore = playerResources.minerals + playerResources.gas;
    detectionSystem(world, gameTime);
    lap?.('detection');
    combatSystem(world, dt, gameTime, map, resources, tickEvents);
    lap?.('combat');
    // Make combat deaths logically dead before later ability, morph, or worker phases.
    deathSystem(world, gameTime, map, resources, 0, tickEvents);
    autocastSystem(world, map, gameTime);
    abilitySystem(world, dt, gameTime, tickEvents, map, input.spawnBuilding && ((queen, x, y) => { plantTumor(world, queen, x, y, map, gameTime, input.spawnBuilding!); }));
    regenSystem(world, dt);
    mindControlSystem(world, gameTime, resources, tickEvents);
    lap?.('abilities');
    siegedGroundSystem(world, map);
    lap?.('tank ground');
    // Ability damage can also kill workers/buildings before they gather or repair.
    deathSystem(world, gameTime, map, resources, 0, tickEvents);
    morphSystem(world, dt, map, gameTime, resources);
    specialistSystem(world, dt, gameTime, map, input.spawnUnit, (units, x, y, mode) => { issuePathCommand(world, units, x, y, map, mode); });
    transformSystem(world, gameTime, resources);
    salvageSystem(world, gameTime, resources);
    orbitalSystem(world, dt, gameTime, map, input.spawnUnit);
    lap?.('specialists');
    gatherSystem(world, dt, map, resources, tickEvents);
    lap?.('gather');
    const resourcesAfter = playerResources.minerals + playerResources.gas;
    const gatheredResources = resourcesAfter - resourcesBefore;
    input.afterGather?.(gatheredResources, damageDealt, damageTaken, playerResources.gas - gasBefore);
    deathSystem(world, gameTime, map, resources, dt, tickEvents);
    lap?.('death');
    input.afterDeath?.();
    lap?.('computer player');
    creepSystem(world, map, dt);
    lap?.('creep');
    if (input.fogEnabled) memorySystem(world, map, input.fogViewer ?? activePlayerFaction, gameTime);

    return { gatheredResources };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (Simulation.activeSession === this) Simulation.activeSession = null;
  }
}
