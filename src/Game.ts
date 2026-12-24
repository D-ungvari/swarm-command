import { ArmorClass } from './constants';
import { armStructure } from './systems/BuildSystem';
import { ANTI_ARMOR, DEFENDER_ZONE, INTERFERENCE } from './constants';
import { structureCargo } from './data/cargo';
import { METABOLIC_BOOST_SPEED, MUSCULAR_AUGMENTS_SPEED, ADRENAL_COOLDOWN_MULT, isTownHall, SCAN_RADIUS } from './constants';
import {
  MAP_COLS, MAP_ROWS, TILE_SIZE,
  Faction, UnitType, ResourceType, BuildingType, BuildState,
  MINERAL_PER_PATCH, MINERAL_PER_PATCH_RICH, GAS_PER_GEYSER, MINERAL_COLOR, GAS_COLOR, 
  STARTING_MINERALS, STARTING_GAS, STARTING_WORKERS, STARTING_LARVA, LARVA_ON_NEW_HATCHERY, 
  TileType, CommandMode, WorkerState,
  Difficulty, UpgradeType, isHatchType, 
  GAME_SPEEDS, setActivePlayerFaction,
  SNIPE_RANGE, TRANSFUSE_RANGE, LOCKON_RANGE,
  EMP_RANGE, EMP_RADIUS,
  BLINDING_CLOUD_RANGE, BLINDING_CLOUD_RADIUS,
  PARASITIC_BOMB_RANGE,
  KD8_RANGE, KD8_RADIUS,
} from './constants';
import { createWorld, addEntity, hasComponents, type World } from './ecs/world';
import {
  addUnitComponents, addWorkerComponent, addResourceComponents, addBuildingComponents,
  POSITION, WORKER, MOVEMENT, BUILDING, UNIT_TYPE, SELECTABLE, HEALTH,
  posX, posY,
  moveSpeed, bodyRadius, renderWidth, renderHeight, renderTint,
  hpCurrent, hpMax, faction, unitType,
  atkDamage, atkRange, atkCooldown, atkLastTime, atkSplash, atkHitCount, movePathIndex,
  bonusDmg, bonusVsTag, armorClass, baseArmor, pendingDamage, killCount,
  targetEntity, commandMode,
  stimEndTime, slowEndTime, slowFactor,
  siegeMode, siegeTransitionEnd, lastCombatTime,
  workerState, workerCarrying, workerTargetEid, workerMineTimer,
  workerBaseX, workerBaseY,
  resourceType, resourceRemaining,
  buildingType, buildState, buildProgress, buildTimeTotal, builderEid,
  rallyX, rallyY, prodUnitType, prodProgress, prodTimeTotal,
  
  supplyProvided, supplyCost,
  setPath,
  energy, cloaked, veterancyLevel, cargoCapacity, isDetector, detectionRange,
  isAir, canTargetGround, canTargetAir,
  larvaCount, larvaRegenTimer,
  RESOURCE,
  
  vanished, addonPending, upgradingTo,
} from './ecs/components';
import { UNIT_DEFS } from './data/units';
import { BUILDING_DEFS } from './data/buildings';
import {
  generateMap, spawnRockEntities, tileToWorld, worldToTile, getResourceTiles,
  markBuildingTiles, snapToGeyser,
  findNearestWalkableTile,
  playerStart, enemyStart, type MapData, type MapType,
} from './map/MapData';
import type { TilePos } from './map/layouts';
import { unitRadius } from './data/bodies';
import { canPlace } from './systems/Construction';
import { BUILD_ORDERS } from './training/buildOrders';
import { MacroTracker } from './training/MacroTracker';
import { CoachPanel, controlReportHtml, macroReportHtml } from './ui/CoachPanel';
import { queuedCount, supplyInProduction } from './systems/ProductionQueue';
import { findPath } from './map/Pathfinder';
import { InputManager } from './input/InputManager';
import { BattlefieldOverlay } from './rendering/BattlefieldOverlay';
import { CameraSlotsRenderer } from './rendering/CameraSlotsRenderer';
import { WorldMarkers, type AreaPreview, type PlacementPreview, type RangePreview } from './rendering/WorldMarkers';
import { WorldView } from './render3d/WorldView';
import { CameraGestures, type WorldCamera } from './render3d/WorldCamera';
import { HudRenderer } from './rendering/HudRenderer';
import { ModeIndicatorRenderer } from './rendering/ModeIndicatorRenderer';
import { Console, type TileAction } from './ui/console/Console';
import { ControlDrill, type ControlAction } from './training/ControlDrill';
import { ControlStats } from './training/ControlStats';
import { DrillPanel } from './ui/DrillPanel';
import { HotkeyHelp } from './ui/HotkeyHelp';
import { MinimapRenderer } from './rendering/MinimapRenderer';
import { GameOverRenderer } from './rendering/GameOverRenderer';
import { AlertRenderer } from './rendering/AlertRenderer';
import { DebugOverlay } from './rendering/DebugOverlay';
import { findEntitiesInBox, selectionSystem, } from './systems/SelectionSystem';
import { issuePathCommand } from './systems/CommandSystem';
import { CommandType, GameCommandQueue, type GameCommand } from './input/CommandQueue';
import { InputProcessor } from './input/InputProcessor';
import { CameraController, type CameraSettings } from './input/CameraController';
import { getSelectionController, type SelectionController } from './input/SelectionController';
import { InteractionModeController, type CommandTarget, } from './input/InteractionMode';
import type { KeyInputEvent } from './input/InputEvents';
import type { PointerInputEvent } from './input/InputEvents';
import { getLastTerranHit, damageEvents, DAMAGE_EVENT_LIFETIME, MAX_DAMAGE_EVENTS } from './systems/CombatSystem';
import { aiSystem, initAI, getAIState } from './systems/AISystem';
import { resetFogSystem } from './systems/FogSystem';
import { deathEvents, DEATH_EVENT_LIFETIME, MAX_DEATH_EVENTS } from './systems/DeathSystem';
import type { PlayerResources } from './types';
import { soundManager } from './audio/SoundManager';
import { GameStats } from './stats/GameStats';
import { consumeCameraShake, triggerCameraShake } from './rendering/CameraShake';
import { seedRng } from './utils/SeededRng';
import { CommandRecorder, type ReplayFrame } from './replay/CommandRecorder';
import { isTouchDevice } from './utils/DeviceDetect';
import { ScenarioManager } from './scenarios/ScenarioManager';
import type { Scenario } from './scenarios/ScenarioTypes';
import { ScenarioResultRenderer } from './rendering/ScenarioResultRenderer';
import { ScenarioHudRenderer } from './rendering/ScenarioHudRenderer';
import { PauseMenu } from './ui/PauseMenu';
import { applyUiScale } from './ui/scale';
import { checkAchievements, showAchievementToast } from './stats/Achievements';
import { Simulation } from './simulation/Simulation';
import { SimulationEventQueue } from './simulation/SimulationEvents';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from './simulation/Orders';
import type { CommandAdmission } from './simulation/Commands';
import { SimulationClock, SIM_DT } from './simulation/SimulationClock';

/** A gas building jumps to a geyser this close to the cursor. */
const GEYSER_SNAP_TILES = 3;
const CAMERA_KEYS = ['F5', 'F6', 'F7', 'F8'];
const TARGET_HINTS: Record<CommandTarget, string> = {
  attackMove: 'Attack: choose a target or place', patrol: 'Patrol: choose a place', move: 'Move: choose a place', gather: 'Gather: choose minerals or gas',
  rally: 'Rally: choose a place or resource', load: 'Load: choose a unit', tumor: 'Creep Tumor: choose a place on creep',
  locusts: 'Spawn Locusts: choose where to attack', zone: 'Defender Mode: choose an area', autoTurret: 'Auto-Turret: choose a place',
  matrix: 'Interference Matrix: choose a machine or caster', antiArmor: 'Anti-Armor Missile: choose an area', inject: 'Spawn Larva: choose a hatchery', consume: 'Consume: choose your own structure',
  corrosiveBile: 'Corrosive Bile: choose an area', fungal: 'Fungal Growth: choose an area', snipe: 'Steady Targeting: choose an enemy', yamato: 'Yamato Cannon: choose an enemy',
  abduct: 'Abduct: choose an enemy', transfuse: 'Transfusion: choose an ally', lockOn: 'Lock On: choose an enemy', causticSpray: 'Caustic Spray: choose a structure',
  blindingCloud: 'Blinding Cloud: choose an area', parasiticBomb: 'Parasitic Bomb: choose an air unit', emp: 'EMP Round: choose an area', kd8Charge: 'KD8 Charge: choose an area',
  neuralParasite: 'Neural Parasite: choose an enemy', tacticalJump: 'Tactical Jump: choose a place',
  mule: 'MULE: choose a mineral patch or place', scan: 'Scanner Sweep: choose an area', extraSupplies: 'Extra Supplies: choose a Supply Depot',
};
const FAILURE_TEXT: Record<string, string> = {
  'insufficient-minerals': 'Not enough minerals', 'insufficient-gas': 'Not enough gas', 'insufficient-resources': 'Not enough resources',
  'insufficient-supply': 'Not enough supply', 'insufficient-energy': 'Not enough energy', 'on-cooldown': 'Ability is on cooldown', 'queue-full': 'Queue is full',
  'no-larva': 'No larvae left', 'no-worker': 'Select a worker to build', 'missing-prerequisite': 'Requires more tech', 'invalid-location': "Can't build there",
  'invalid-target': 'Not a valid target', 'invalid-state': "Can't do that right now", 'incapable-actor': "Can't do that right now", 'unavailable': 'Not available',
};
const NO_UNITS: ReadonlySet<number> = new Set();

const ABILITY_RANGES: Partial<Record<CommandTarget, RangePreview>> = {
  snipe: { range: SNIPE_RANGE * TILE_SIZE, unitType: UnitType.Ghost, color: 0x40d0ff },
  emp: { range: EMP_RANGE * TILE_SIZE, unitType: UnitType.Ghost, color: 0x40d0ff },
  yamato: { range: 10 * TILE_SIZE, unitType: UnitType.Battlecruiser, color: 0xff7a30 },
  abduct: { range: 9 * TILE_SIZE, unitType: UnitType.Viper, color: 0xcc55ff },
  transfuse: { range: TRANSFUSE_RANGE * TILE_SIZE, unitType: UnitType.Queen, color: 0x55ff66 },
  lockOn: { range: LOCKON_RANGE * TILE_SIZE, unitType: UnitType.Cyclone, color: 0xff5544 },
  corrosiveBile: { range: 9 * TILE_SIZE, unitType: UnitType.Ravager, color: 0xff7a30 },
  fungal: { range: 10 * TILE_SIZE, unitType: UnitType.Infestor, color: 0x55ff88 },
  blindingCloud: { range: BLINDING_CLOUD_RANGE * TILE_SIZE, unitType: UnitType.Viper, color: 0x9a55ff },
  parasiticBomb: { range: PARASITIC_BOMB_RANGE * TILE_SIZE, unitType: UnitType.Viper, color: 0xff5599 },
  zone: { range: DEFENDER_ZONE.range * TILE_SIZE, unitType: UnitType.Liberator, color: 0x6fb8ff },
  matrix: { range: INTERFERENCE.range * TILE_SIZE, unitType: UnitType.Raven, color: 0x6fd8ff },
  antiArmor: { range: ANTI_ARMOR.range * TILE_SIZE, unitType: UnitType.Raven, color: 0xffb060 },
  kd8Charge: { range: KD8_RANGE * TILE_SIZE, unitType: UnitType.Reaper, color: 0xff7a30 },
};

const ABILITY_AREAS: Partial<Record<CommandTarget, { radius: number; color: number }>> = {
  zone: { radius: DEFENDER_ZONE.radius * TILE_SIZE, color: 0x6fb8ff },
  antiArmor: { radius: ANTI_ARMOR.radius * TILE_SIZE, color: 0xffb060 },
  autoTurret: { radius: 1 * TILE_SIZE, color: 0x6fd8ff },
  tumor: { radius: 10 * TILE_SIZE, color: 0xb060ff },
  corrosiveBile: { radius: 1.5 * TILE_SIZE, color: 0xff6a30 },
  fungal: { radius: 2.25 * TILE_SIZE, color: 0x55ff88 },
  blindingCloud: { radius: BLINDING_CLOUD_RADIUS * TILE_SIZE, color: 0x9a55ff },
  emp: { radius: EMP_RADIUS * TILE_SIZE, color: 0x40d0ff },
  kd8Charge: { radius: KD8_RADIUS * TILE_SIZE, color: 0xff7a30 },
  scan: { radius: SCAN_RADIUS * TILE_SIZE, color: 0x6fd8ff },
};

export class Game {
  view!: WorldView;
  viewport!: WorldCamera;
  private gestures!: CameraGestures;
  private animationFrame = 0;
  private cameraController?: CameraController;
  world: World;
  map: MapData;
  private simulation?: Simulation;
  private simulationEvents?: SimulationEventQueue;
  input!: InputManager;

  // Per-player resource state
  resources: Record<number, PlayerResources> = {
    [Faction.Terran]: { minerals: STARTING_MINERALS, gas: STARTING_GAS, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) },
    [Faction.Zerg]: { minerals: STARTING_MINERALS, gas: STARTING_GAS, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) },
  };

  private interactionMode?: InteractionModeController;
  playerFaction: Faction = Faction.Terran;
  private scenarioManager?: ScenarioManager;
  private scenarioResult?: ScenarioResultRenderer;
  private scenarioHud?: ScenarioHudRenderer;
  private initialPlayerUnitCount = 0;
  private scenarioCountdown = 0;  // seconds remaining in pre-game countdown (0 = active)
  private scenarioCountdownEnded = false;
  private lastSelectionCameraRevision = 0;
  private selectionController: SelectionController;
  private containerEl?: HTMLElement;
  private readonly pendingEconomyCommands = new Map<string, CommandType>();

  private getInteractionModeController(): InteractionModeController {
    this.interactionMode ??= new InteractionModeController();
    return this.interactionMode;
  }

  setPlayerFaction(f: Faction): void {
    this.playerFaction = f;
    setActivePlayerFaction(f);
  }

  setScenario(scenario: Scenario): void {
    this.scenarioManager = new ScenarioManager();
    this.scenarioManager.load(scenario);
  }

  /**
   * Load a replay JSON (from localStorage) and start the game in replay mode.
   * Must be called before init().
   */
  prepareReplay(json: string): void {
    const data = CommandRecorder.fromJSON(json);
    this.gameSeed = data.seed;
    this.setDifficulty(data.difficulty as Difficulty);
    this.setPlayerFaction(data.faction as Faction);
    this.replayMode = true;
    this.replayFrames = data.frames;
    this.replayFrameIndex = 0;
  }

  // Renderers
  private overlay!: BattlefieldOverlay;
  private markers!: WorldMarkers;
  private hudRenderer!: HudRenderer;
  private console!: Console;
  private modeIndicatorRenderer!: ModeIndicatorRenderer;
  private hotkeyHelp!: HotkeyHelp;
  private minimapRenderer!: MinimapRenderer;
  private gameOverRenderer!: GameOverRenderer;
  private macro!: MacroTracker;
  private readonly controls = new ControlStats();
  private drill?: ControlDrill;
  private drillPanel?: DrillPanel;
  private drillClock = 0;
  private drillFrame = 0;
  private coachPanel?: CoachPanel;
  private coachEnabled = true;
  private alertRenderer!: AlertRenderer;
  private debugOverlay!: DebugOverlay;
  private difficulty: Difficulty = Difficulty.Normal;
  private mapType: MapType = 0 as MapType;
  private lastAIAttacking = false;
  private lastUnderAttackAlert = 0;
  private selectionQueue!: GameCommandQueue;
  private simulationQueue!: GameCommandQueue;
  private inputProcessor!: InputProcessor;
  private minimapPointerGestures = new Map<string, { x: number; y: number }>();

  // Game speed
  private gameSpeedIndex = 1; // index into GAME_SPEEDS; 1 = 1.0x normal

  // Custom settings
  private startingMinerals = STARTING_MINERALS;
  private fogEnabled = true;
  private resizeHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private survivalMode = false;
  private turboMode = false;
  private winCondition: string = 'destroy';

  // Fixed timestep accumulator
  private simulationClock = new SimulationClock();
  private lastTime = 0;
  /** Position between the last two ticks, for smooth drawing at any refresh rate. */
  private interpolation = 1;
  private lastRenderTime = 0;
  private townHallCycle = -1;
  private lastIdleWorker = 0;
  private hoveredEid = 0;
  private cameraSlots!: CameraSlotsRenderer;
  /** Loading progress 0..1 while models are built. */
  onLoadProgress?: (fraction: number) => void;
  private gameTime = 0;
  private paused = false;
  private lastIdleProducer = 0;
  private pauseMenu!: PauseMenu;
  private backgroundSuspended = false;
  private cameraLocations: Array<{x: number, y: number} | null> = [null, null, null, null];
  private lastAlertX = -1;
  private lastAlertY = -1;
  private lastAlertTime = -1;
  private attackIndicators: Array<{angle: number, time: number}> = [];
  private attackIndicatorEls: HTMLDivElement[] = [];

  // Income rate tracking (minerals and gas per minute)
  private mineralPrev = 0;
  private gasPrev = 0;
  private lastIncomeCheck = 0;
  private readonly gathered = { minerals: 0, gas: 0 };
  private mineralIncomeRate = 0;
  private gasIncomeRate = 0;

  // Stats tracking
  private stats = new GameStats();
  private lastWaveCount = 0;
  private gameEnded = false;

  // RNG seed (stored for replay system)
  private gameSeed = 0;

  // Replay system
  private recorder = new CommandRecorder();
  private tickCount = 0;
  private replayMode = false;
  private replayFrames: ReplayFrame[] = [];
  private replayFrameIndex = 0;

  constructor() {
    this.world = createWorld();
    this.selectionController = getSelectionController(this.world);
    // Map is regenerated in init() once mapType is set; provide a default here
    this.map = generateMap();
  }

  setDifficulty(d: Difficulty): void {
    this.difficulty = d;
  }

  setMapType(m: MapType): void {
    this.mapType = m;
  }

  /** Set custom tiles from the map editor (used instead of procedural generation) */
  private customTiles: Uint8Array | null = null;
  setCustomTiles(tiles: Uint8Array): void {
    this.customTiles = tiles;
  }

  setStartingMinerals(n: number): void {
    this.startingMinerals = n;
  }

  setCoachEnabled(enabled: boolean): void { this.coachEnabled = enabled; }

  setFogEnabled(v: boolean): void {
    this.fogEnabled = v;
  }

  setGameSpeedIndex(n: number): void {
    this.gameSpeedIndex = Math.max(0, Math.min(3, n));
  }

  setSurvivalMode(v: boolean): void {
    this.survivalMode = v;
  }

  setTurboMode(v: boolean): void {
    this.turboMode = v;
    if (v) this.gameSpeedIndex = 3; // lock to 2x
  }

  setWinCondition(v: string): void {
    this.winCondition = v;
  }

  async init(container: HTMLElement): Promise<void> {
    this.simulationEvents = new SimulationEventQueue();
    this.containerEl = container;
    // Generate map with selected layout (setMapType is called before init)
    if (this.customTiles) {
      // Custom map from editor — build MapData from raw tiles
      const tiles = this.customTiles;
      const walkable = new Uint8Array(tiles.length);
      const destructibleHP = new Uint16Array(tiles.length);
      const creepMap = new Uint8Array(tiles.length);
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        walkable[i] = (t === TileType.Ground || t === TileType.Ramp) ? 1 : 0;
        if (t === TileType.Destructible) destructibleHP[i] = 500;
      }
      const elevation = new Uint8Array(tiles.length);
      this.map = { tiles, walkable, destructibleHP, creepMap, elevation, watchtowerPositions: [], cols: MAP_COLS, rows: MAP_ROWS };
    } else {
      this.map = generateMap(this.mapType);
    }
    this.view = await WorldView.create(this.map, (done, total) => this.onLoadProgress?.(done / total));
    this.viewport = this.view.camera;
    const canvas = this.view.stage.canvas;
    canvas.style.cssText = 'position:absolute;inset:0;display:block;touch-action:none;';
    container.appendChild(canvas);
    this.view.stage.resize(window.innerWidth, window.innerHeight);
    this.gestures = new CameraGestures(this.viewport, canvas);
    this.overlay = new BattlefieldOverlay(container);
    this.overlay.resize(window.innerWidth, window.innerHeight);
    this.markers = new WorldMarkers(this.view);

    const hall = playerStart(this.map);
    const startPos = tileToWorld(hall.col, hall.row);
    this.viewport.snapTo(startPos.x, startPos.y);
    this.cameraController = new CameraController(this.viewport, canvas);

    // Re-initialize resources based on player faction
    if (this.playerFaction === Faction.Zerg) {
      this.resources = {
        [Faction.Terran]: { minerals: STARTING_MINERALS, gas: STARTING_GAS, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) },
        [Faction.Zerg]: { minerals: STARTING_MINERALS, gas: STARTING_GAS, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) },
      };
    }

    // Simulation must receive the final resource table; Zerg setup replaces it above.
    this.simulation = new Simulation({
      world: this.world,
      map: this.map,
      resources: this.resources,
      events: this.simulationEvents,
      unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS,
    });

    this.input = new InputManager(canvas);

    this.selectionQueue = new GameCommandQueue();
    this.simulationQueue = new GameCommandQueue(this.simulation.commandGateway);
    this.inputProcessor = new InputProcessor(
      this.input,
      this.selectionQueue,
      this.simulationQueue,
      this.cameraController.viewportForInput,
      this.world,
      this.playerFaction,
      () => this.applySelectionCommands(),
      (event) => this.handleOrderedKeyEvent(event),
      (event) => this.handleOrderedPointerEvent(event),
      () => this.selectionController.getCommandableEntityIds(this.playerFaction),
      this.getInteractionModeController(),
      (admission, command) => this.onSimulationAdmission(admission, command),
    );
    this.inputProcessor.canPlaceAt = (type, wx, wy) => {
      const tile = this.siteTile(type, wx, wy);
      return canPlace(this.map, this.playerFaction, type, tile.col, tile.row);
    };
    this.inputProcessor.cardSettings = () => {
      const setup = this.scenarioManager?.getScenario()?.setup;
      return {
        resources: this.resources[this.playerFaction], gameTime: this.gameTime,
        allowBuilding: !setup?.disableBuilding, allowProduction: !setup?.disableProduction,
      };
    };
    this.inputProcessor.onGroupKey = (centred, group) => this.recordControl(centred ? 'centre' : 'recall', group);
    this.inputProcessor.onRefused = (reason, detail) => this.showCommandFailure(reason, detail);
    this.visibilityHandler = () => {
      this.lastTime = performance.now();
      this.simulationClock.reset();
      if (document.hidden) {
        this.backgroundSuspended = true;
        this.paused = true;
        this.clearTransientInput();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    document.body.dataset.race = this.playerFaction === Faction.Zerg ? 'zerg' : 'terran';
    this.hudRenderer = new HudRenderer(container, this.playerFaction);
    this.console = new Console(container, this.playerFaction, {
      onPress: (button, shift) => { if (this.acceptsOrders()) this.inputProcessor.press(button, shift); },
      onTile: (eid, action) => this.pickFromConsole(eid, action),
      onGroup: (group, center) => this.selectionQueue.push({ type: center ? CommandType.ControlGroupRecallCenter : CommandType.ControlGroupRecall, data: group }),
      onPortrait: () => {
        const eid = this.selectionController.getSelectedEntityIds()[0];
        if (eid) this.viewport.moveCenter(posX[eid], posY[eid]);
      },
      onQuick: (action, all) => {
        if (action === 'army') this.selectAllCombatUnits(); else if (action === 'idle-workers') this.selectIdleWorkers(all); else this.selectIdleProduction();
      },
      onCancelLast: () => {
        if (!this.acceptsOrders()) return;
        this.inputProcessor.pushSimulation({ type: CommandType.Cancel, units: this.selectionController.getCommandableEntityIds(this.playerFaction) });
      },
    });
    this.modeIndicatorRenderer = new ModeIndicatorRenderer(container);
    const drillId = this.scenarioManager?.getScenario()?.id;
    this.pauseMenu = new PauseMenu(container, drillId ? 'Back to drills' : 'Leave match', {
      onResume: () => this.setPaused(false),
      onHotkeys: () => this.hotkeyHelp.toggle(),
      onLeave: () => { if (drillId) sessionStorage.setItem('show-scenarios', '1'); window.location.reload(); },
      onRestart: drillId ? () => { sessionStorage.setItem('retry-scenario', drillId); window.location.reload(); } : undefined,
    });
    const corner = document.createElement('div');
    corner.id = 'corner-buttons';
    for (const [label, key, action] of [['Menu', 'F10', () => this.setPaused(!this.paused)], ['Hotkeys', 'F11', () => this.hotkeyHelp.toggle()]] as const) {
      const button = document.createElement('button');
      button.innerHTML = `${label}<kbd>${key}</kbd>`;
      button.addEventListener('click', () => { action(); button.blur(); });
      corner.appendChild(button);
    }
    container.appendChild(corner);
    this.hotkeyHelp = new HotkeyHelp(container, this.playerFaction);

    this.gameOverRenderer = new GameOverRenderer(container);
    const order = this.coachEnabled && !this.scenarioManager ? BUILD_ORDERS.find((build) => build.faction === this.playerFaction) ?? null : null;
    this.macro = new MacroTracker(this.playerFaction, order);
    if (order) this.coachPanel = new CoachPanel(container, this.macro);
    this.scenarioResult = new ScenarioResultRenderer(container);
    if (this.scenarioManager) {
      this.scenarioHud = new ScenarioHudRenderer(container);
      // Panel shows after countdown ends; countdown overlay shows during countdown
      if (this.scenarioCountdown <= 0) {
        this.scenarioHud.show();
      } else {
        // Hide game UI during countdown
        container.classList.add('scenario-countdown');
      }
    }
    this.alertRenderer = new AlertRenderer(container);

    // Screen-edge attack indicators (up to 3)
    for (let i = 0; i < 3; i++) {
      const el = document.createElement('div');
      el.style.cssText = `
        position: fixed; display: none; width: 0; height: 0;
        border-left: 10px solid transparent; border-right: 10px solid transparent;
        border-bottom: 18px solid #ff4444;
        z-index: 40; pointer-events: none; filter: drop-shadow(0 0 4px rgba(255,50,50,0.6));
      `;
      container.appendChild(el);
      this.attackIndicatorEls.push(el);
    }
    this.debugOverlay = new DebugOverlay(container);

    this.simulation!.context.map = this.map;
    this.simulation!.context.resources = this.resources;

    this.cameraSlots = new CameraSlotsRenderer(container, (slot) => this.recallCameraLocation(slot), (slot) => this.saveCameraLocation(slot));
    this.minimapRenderer = new MinimapRenderer(container, this.viewport, this.map);

    // Apply custom starting minerals (set via setStartingMinerals before init)
    this.resources[this.playerFaction].minerals = this.startingMinerals;

    if (this.scenarioManager) {
      // Scenario mode: disable fog and spawn preset units, skip normal bases
      this.fogEnabled = false;
      this.scenarioManager.applySetup(
        (type, fac, x, y) => this.spawnUnitAt(type, fac, x, y),
        (minerals, gas) => {
          this.resources[this.playerFaction].minerals = minerals;
          this.resources[this.playerFaction].gas = gas;
        },
        tileToWorld,
        (eid, val) => { energy[eid] = val; },
      );
      this.setUpDrill(this.scenarioManager);
      // Countdown phase: freeze simulation, lock camera, start time set when countdown ends
      // Scale countdown by difficulty if not explicitly set: 1★=5s, 2★=7s, 3★=10s
      const sc = this.scenarioManager.getScenario();
      const difficultyDefault = sc ? [5, 5, 7, 10][sc.difficulty] ?? 10 : 10;
      const countdownDuration = sc?.setup.countdownDuration ?? difficultyDefault;
      this.beginScenarioCountdown(countdownDuration);
      // Disable viewport interaction during countdown
      this.gestures.enabled = false;
      // Count initial player units and center camera on them
      let count = 0;
      let sumX = 0;
      let sumY = 0;
      for (let eid = 1; eid < this.world.nextEid; eid++) {
        if (hasComponents(this.world, eid, POSITION | HEALTH) && faction[eid] === this.playerFaction && hpCurrent[eid] > 0) {
          count++;
          sumX += posX[eid];
          sumY += posY[eid];
        }
      }
      this.initialPlayerUnitCount = count;
      if (count > 0) {
        this.viewport.snapTo(sumX / count, sumY / count);
      }
      spawnRockEntities(this.world, this.map);
    } else {
      // Normal game: spawn resource nodes + bases
      this.spawnResourceNodes();
      if (this.playerFaction === Faction.Zerg) {
        this.spawnZergBase(playerStart(this.map));
        this.spawnTerranBase(enemyStart(this.map));
        this.sendWorkersToMine(Faction.Terran); // auto-mine for AI workers
      } else {
        this.spawnTerranBase(playerStart(this.map));
        this.spawnZergBase(enemyStart(this.map));
        this.sendWorkersToMine(Faction.Zerg);   // auto-mine for AI workers
      }
      spawnRockEntities(this.world, this.map);
    }

    // Seed RNG at game start (replayMode reuses stored seed; live game picks a new one)
    if (!this.replayMode) {
      this.gameSeed = Date.now() & 0x7fffffff;
    }
    seedRng(this.gameSeed);
    if (!this.replayMode) {
      this.recorder.startRecording(this.gameSeed, this.difficulty, this.playerFaction);
    }

    // Skip AI in scenario mode when disableAI is set
    const scenarioDisableAI = this.scenarioManager?.getScenario()?.setup.disableAI;
    if (!scenarioDisableAI) {
      initAI(this.difficulty, this.playerFaction === Faction.Zerg ? Faction.Terran : Faction.Zerg, this.map);
    }
    resetFogSystem();

    this.resizeHandler = () => {
      applyUiScale();
      this.view.stage.resize(window.innerWidth, window.innerHeight);
      this.overlay.resize(window.innerWidth, window.innerHeight);
      this.minimapRenderer.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', this.resizeHandler);

    this.lastTime = performance.now();
    soundManager.startMusic();
    this.view.terrain.settleCreep();
    const frame = (): void => {
      this.animationFrame = requestAnimationFrame(frame);
      this.loop();
    };
    this.animationFrame = requestAnimationFrame(frame);
  }

  private loop(): void {
    const now = performance.now();
    const frameTime = Math.max(0, now - this.lastTime);
    this.lastTime = now;
    this.debugOverlay.recordFrameTime(frameTime);

    this.input.update();

    // Scenario countdown — tick down using real frame time, then unpause
    if (this.scenarioCountdown > 0) {
      if (this.backgroundSuspended) {
        if (this.input.state.keysJustPressed.has('Space') || this.input.state.keysJustPressed.has('Enter')) {
          this.backgroundSuspended = false;
          this.scenarioCountdown = 0;
        } else {
          this.clearTransientInput();
          this.render(frameTime);
          this.input.lateUpdate();
          return;
        }
      }
      // Space or Enter skips countdown
      if (this.input.state.keysJustPressed.has('Space') || this.input.state.keysJustPressed.has('Enter')) {
        this.scenarioCountdown = 0;
      } else {
        // The first frames compile shaders; they must not eat the briefing
        this.scenarioCountdown -= Math.min(frameTime, 100) / 1000;
      }
      if (this.scenarioCountdown <= 0) {
        this.scenarioCountdown = 0;
        this.paused = false;
        this.simulationClock.reset(); // countdown wall time never enters the simulation clock
        this.scenarioManager?.setStartTime(0);
        this.containerEl?.classList.remove('scenario-countdown');
        this.clearTransientInput();
        // Re-enable viewport interaction
        this.gestures.enabled = true;
      } else {
        // Lock camera on player unit center during countdown
        let cx = 0, cy = 0, n = 0;
        for (let eid = 1; eid < this.world.nextEid; eid++) {
          if (hasComponents(this.world, eid, POSITION | HEALTH) && faction[eid] === this.playerFaction && hpCurrent[eid] > 0) {
            cx += posX[eid];
            cy += posY[eid];
            n++;
          }
        }
        if (n > 0) this.viewport.moveCenter(cx / n, cy / n);
      }
      this.clearTransientInput();
      // During countdown: skip all input processing and simulation
      this.render(frameTime);
      this.input.lateUpdate();
      return;
    }

    // Escape backs out of targeting, build pages and queues. It never pauses by accident; it only ends a pause.
    const pressed = this.input.state.keysJustPressed;
    if (pressed.has('Escape') && this.hotkeyHelp.open) this.hotkeyHelp.toggle();
    else if (pressed.has('F10') || pressed.has('Pause') || (pressed.has('Escape') && this.paused)) this.setPaused(!this.paused);

    this.handleMinimapClick();         // runs first — consumes minimap clicks
    this.cameraController?.update(
      frameTime / 1000,
      this.input.state.keys,
      (x, y) => this.isCameraHudPoint(x, y),
      isTouchDevice && this.input.state.mouse.isDragging,
    );
    if (!this.replayMode) {
      this.setSimulationCommandsEnabled(!this.paused);
      this.inputProcessor.processFrame(); // processes remaining raw events into queues
      if (this.paused) this.inputProcessor.cancelAllPending(); // paused targeting stays uncommitted
      this.applySelectionCommands();     // frame-rate: drain selectionQueue immediately
      // Double-tap control group → center camera
      const cameraRequest = this.selectionController.getCameraCenterRequest();
      if (cameraRequest.revision > this.lastSelectionCameraRevision) {
        this.lastSelectionCameraRevision = cameraRequest.revision;
        this.viewport.moveCenter(cameraRequest.x, cameraRequest.y);
      }
    }

    this.setSimulationCommandsEnabled(!this.paused);
    const clockAdvance = this.simulationClock.advance(frameTime / 1000, GAME_SPEEDS[this.gameSpeedIndex], this.paused);
    if (clockAdvance.droppedTicks > 0) {
      console.warn(`Simulation clock discarded ${clockAdvance.droppedTicks} catch-up ticks (${clockAdvance.droppedSeconds.toFixed(3)}s).`);
    }
    for (let tick = 0; tick < clockAdvance.ticks; tick++) {
      if (this.paused) {
        const discardedTicks = clockAdvance.ticks - tick;
        this.simulationClock.recordDiscardedTicks(discardedTicks);
        console.warn(`Simulation pause discarded ${discardedTicks} remaining catch-up ticks.`);
        break;
      }
      this.view.entities.capturePositions(this.world);
      this.tick(SIM_DT);
    }
    this.interpolation = clockAdvance.interpolationAlpha;

    this.render(frameTime);
    this.input.lateUpdate();
  }

  private setPaused(paused: boolean): void {
    // The end screens hold the match for good
    if (this.scenarioCountdown > 0 || this.scenarioResult?.isVisible || this.gameOverRenderer.isShown) return;
    this.paused = paused;
    this.backgroundSuspended = false;
    this.simulationClock.reset();
    this.clearTransientInput();
  }

  private clearTransientInput(): void {
    this.input?.clearTransientState();
    this.inputProcessor?.resetTransientInput();
    this.setSimulationCommandsEnabled(!this.paused);
    this.getInteractionModeController().reset();
  }

  private setSimulationCommandsEnabled(enabled: boolean): void {
    const canAccept = enabled && this.scenarioCountdown <= 0 && !this.backgroundSuspended;
    this.inputProcessor?.setSimulationCommandsEnabled(canAccept);
  }

  private acceptsOrders(): boolean { return !this.paused && this.scenarioCountdown <= 0 && !this.replayMode; }

  /** Clicks on the unit tiles narrow the selection the way they do in SC2. */
  private pickFromConsole(eid: number, action: TileAction): void {
    const selection = this.selectionController.getSelectedEntityIds();
    const same = (other: number): boolean => unitType[other] === unitType[eid] && buildingType[other] === buildingType[eid];
    const next = action === 'select' ? [eid]
      : action === 'select-type' ? selection.filter(same)
      : action === 'remove' ? selection.filter((other) => other !== eid)
      : selection.filter((other) => !same(other));
    this.getInteractionModeController().reset();
    this.selectionController.replaceSelection(next);
  }

  private beginScenarioCountdown(durationSeconds: number): void {
    this.scenarioCountdown = durationSeconds;
    this.paused = true;
    this.setSimulationCommandsEnabled(false);
  }

  /** Drain selectionQueue and apply selection changes immediately (frame-rate). */
  private applySelectionCommands(): void {
    const cmds = this.selectionQueue.flushWithRecord(this.recorder, this.tickCount, this.gameTime);
    if (cmds.length > 0) {
      this.stats.recordAction();
      const touchExtra = isTouchDevice ? 8 / this.viewport.scale.x : 0;
      selectionSystem(this.world, cmds, this.cameraController?.viewportForInput ?? this.viewport,
        this.playerFaction, touchExtra, this.simulationEvents, this.selectionController);
      this.flushSimulationEvents();
    }
  }

  /** Selection hotkeys must take effect before later browser events snapshot actors. */
  private handleOrderedKeyEvent(event: KeyInputEvent): void {
    if (this.scenarioCountdown > 0 || event.repeat) return;
    // The camera answers in every mode, even with a targeting cursor or a building on the mouse
    if (this.handleCameraKey(event)) return;
    const mode = this.getInteractionModeController();
    if (mode.current.kind === 'modal') return;
    if (event.code === 'F1' || event.code === 'F2' || event.code === 'F3') mode.reset();
    switch (event.code) {
      case 'F1': this.selectIdleWorkers(this.input.state.ctrlHeld); break;
      case 'F2': this.selectAllCombatUnits(); break;
      case 'F3': this.selectAllWorkers(); break;
      case 'F9': this.fogEnabled = !this.fogEnabled; this.minimapRenderer.fogEnabled = this.fogEnabled; break;
      case 'NumpadAdd': this.changeGameSpeed(1); break;
      case 'NumpadSubtract': this.changeGameSpeed(-1); break;
    }
  }

  private changeGameSpeed(step: number): void {
    if (!this.turboMode) this.gameSpeedIndex = Math.max(0, Math.min(GAME_SPEEDS.length - 1, this.gameSpeedIndex + step));
  }

  /** Saved views, last alert and town-hall cycling. Returns true when the key belonged to the camera. */
  private handleCameraKey(event: KeyInputEvent): boolean {
    const slot = CAMERA_KEYS.indexOf(event.code);
    if (slot >= 0) {
      const { ctrlHeld, shiftHeld } = this.input.state;
      if (ctrlHeld || shiftHeld) this.saveCameraLocation(slot);
      else {
        this.recallCameraLocation(slot);
        this.recordControl('view', slot);
      }
      return true;
    }
    if (event.code === 'Space') {
      if (this.lastAlertTime > 0 && this.gameTime - this.lastAlertTime < 20) this.viewport.moveCenter(this.lastAlertX, this.lastAlertY);
      else this.cycleTownHalls(false);
      return true;
    }
    if (event.code === 'Backspace') { this.cycleTownHalls(true); return true; }
    if (event.code === 'Home') { this.townHallCycle = -1; this.cycleTownHalls(true); return true; }
    return false;
  }

  /** Keyboard use of control groups and saved views feeds the report and the hotkey drill. */
  private recordControl(action: ControlAction, index: number): void {
    this.controls.record(action, index);
    if (!this.drill || this.scenarioCountdown > 0 || this.paused) return;
    this.drillPanel?.answer(this.drill.press(action, index, this.drillClock));
  }

  /** Hand out the drill's control groups and saved views. */
  private setUpDrill(manager: ScenarioManager): void {
    const scenario = manager.getScenario();
    if (scenario?.objective.type !== 'hotkeys') return;
    const { controlGroups = [], views = [] } = scenario.setup;
    for (const group of controlGroups) {
      this.selectionController.replaceSelection(group.units.map((i) => manager.playerEids[i]));
      this.selectionController.assignControlGroup(group.index, this.playerFaction);
    }
    this.selectionController.clearSelection();
    for (const view of views) {
      this.cameraLocations[view.index] = tileToWorld(view.col, view.row);
      this.cameraSlots.saved(view.index);
    }
    this.drill = new ControlDrill({ groups: controlGroups, views });
    this.drillPanel = new DrillPanel(this.containerEl!, this.drill);
  }

  private updateDrill(): void {
    if (!this.drill || !this.scenarioManager || this.scenarioCountdown > 0) return;
    // Real seconds, whatever the game speed; a pause does not count
    const now = performance.now() / 1000;
    if (!this.paused && this.drillFrame > 0) this.drillClock += now - this.drillFrame;
    this.drillFrame = now;
    this.drillPanel?.update();
    if (!this.drill.finished || this.scenarioResult?.isVisible) return;
    const scenario = this.scenarioManager.getScenario()!;
    const { score, average, misses } = this.drill;
    this.scenarioResult?.show({
      scenarioId: scenario.id, scenarioTitle: scenario.title, won: true, score, maxScore: 100, timeElapsed: this.gameTime, unitsLost: 0, tips: scenario.tips,
      detail: `${average.toFixed(2)} s per key · ${misses} wrong ${misses === 1 ? 'key' : 'keys'} · Score: ${score}/100`,
    });
    this.paused = true;
  }

  saveCameraLocation(slot: number): void {
    this.cameraLocations[slot] = { x: this.viewport.center.x, y: this.viewport.center.y };
    this.cameraSlots.saved(slot);
    this.simulationEvents?.emit({ type: 'sound', cue: 'select' });
  }

  recallCameraLocation(slot: number): void {
    const at = this.cameraLocations[slot];
    if (!at) { this.cameraSlots.empty(slot); return; }
    this.viewport.moveCenter(at.x, at.y);
    this.cameraSlots.recalled(slot);
  }

  /** Centre on the next town hall, or on the current one when `advance` is false. */
  private cycleTownHalls(advance: boolean): void {
    const halls: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (hasComponents(this.world, eid, BUILDING) && faction[eid] === this.playerFaction && hpCurrent[eid] > 0
        && isTownHall(buildingType[eid])) halls.push(eid);
    }
    if (halls.length === 0) return;
    this.townHallCycle = advance ? (this.townHallCycle + 1) % halls.length : Math.max(0, this.townHallCycle) % halls.length;
    const hall = halls[this.townHallCycle];
    this.viewport.moveCenter(posX[hall], posY[hall]);
  }

  /** Claim minimap pointer gestures in stream order so commands see prior selection changes. */
  private handleOrderedPointerEvent(event: PointerInputEvent): boolean {
    if (event.type === 'leftdown' && this.isMinimapPoint(event.x, event.y)) {
      this.minimapPointerGestures.set(event.pointerId, { x: event.x, y: event.y });
      return true;
    }
    if (event.type === 'leftup') {
      const start = this.minimapPointerGestures.get(event.pointerId);
      if (start) {
        this.minimapPointerGestures.delete(event.pointerId);
        const dx = event.x - start.x;
        const dy = event.y - start.y;
        if (dx * dx + dy * dy <= 100) {
          const screen = this.toViewportPoint(event.x, event.y);
          this.minimapRenderer.handleClick(screen.x, screen.y);
          this.controls.minimapJumps++;
        }
        return true;
      }
    }
    if (event.type === 'cancel' && this.minimapPointerGestures.delete(event.pointerId)) return true;
    if (event.type === 'rightdown' && this.isMinimapPoint(event.x, event.y)) {
      if (this.getInteractionModeController().current.kind === 'modal') return true;
      if (this.getInteractionModeController().current.kind === 'build-placement') { this.getInteractionModeController().reset(); return true; }
      const screen = this.toViewportPoint(event.x, event.y);
      const dest = this.minimapRenderer.handleRightClick(screen.x, screen.y);
      if (dest) this.issueMinimapCommand(dest.x, dest.y, event.shift);
      return true;
    }

    return false;
  }

  private isMinimapPoint(x: number, y: number): boolean {
    const screen = this.toViewportPoint(x, y);
    return this.minimapRenderer.containsScreenPoint(screen.x, screen.y);
  }

  private toViewportPoint(clientX: number, clientY: number): { x: number; y: number } {
    return this.cameraController?.toViewportPoint(clientX, clientY) ?? { x: clientX, y: clientY };
  }

  private toWorld(clientX: number, clientY: number): { x: number; y: number } {
    return this.cameraController?.toWorld(clientX, clientY) ?? this.viewport.toWorld(clientX, clientY);
  }

  private issueMinimapCommand(wx: number, wy: number, shiftHeld = false): void {
    this.moveSelectedUnitsTo(wx, wy, shiftHeld);
  }

  private moveSelectedUnitsTo(wx: number, wy: number, shiftHeld = false): void {
    this.inputProcessor.pushMinimapCommand(wx, wy, shiftHeld);
  }

  private flushSimulationEvents(): void {
    for (const event of this.simulationEvents?.drain() ?? []) {
      switch (event.type) {
        case 'sound':
          soundManager.playSimulationEvent(event);
          break;
        case 'build-failed':
          if (event.faction === this.playerFaction) this.showCommandFailure(event.reason);
          break;
        case 'projectile':
          this.showProjectile(event);
          break;
        case 'camera-shake':
          triggerCameraShake(event.amount);
          break;
        case 'drop-pod':
          this.view.effects.dropPod(event.x / TILE_SIZE, event.y / TILE_SIZE, event.delay);
          break;
        case 'command-ping':
          this.view.effects.order(event.x / TILE_SIZE, event.y / TILE_SIZE, event.color);
          break;
        case 'damage-indicator':
          while (damageEvents.length >= MAX_DAMAGE_EVENTS) damageEvents.shift();
          damageEvents.push(event.damage);
          break;
        case 'death':
          while (deathEvents.length >= MAX_DEATH_EVENTS) deathEvents.shift();
          deathEvents.push({
            x: event.x, y: event.y, faction: event.faction, time: event.time,
            size: event.size, unitType: event.unitType,
          });
          break;
      }
    }
    while (damageEvents.length > 0 && this.gameTime - damageEvents[0].time > DAMAGE_EVENT_LIFETIME) damageEvents.shift();
    while (deathEvents.length > 0 && this.gameTime - deathEvents[0].time > DEATH_EVENT_LIFETIME) deathEvents.shift();
  }

  private tick(dt: number): void {
    this.tickCount++;
    this.gameTime += dt;

    // In replay mode, inject recorded commands at their original ticks
    if (this.replayMode) {
      while (
        this.replayFrameIndex < this.replayFrames.length &&
        this.replayFrames[this.replayFrameIndex].tick <= this.tickCount
      ) {
        const frame = this.replayFrames[this.replayFrameIndex++];
        this.simulationQueue.push(frame.command);
      }
    }

    // Rebuild spatial hash once per tick — must run before any system that queries it

    // APM: count simulation commands issued this tick
    if (this.simulationQueue.length > 0) {
      this.stats.recordAction();
    }
    this.simulation!.step({
      dt,
      gameTime: this.gameTime,
      commands: this.simulationQueue.flushForSimulationWithRecord(this.replayMode ? null : this.recorder, this.tickCount, this.gameTime),
      viewport: this.viewport,
      playerFaction: this.playerFaction,
      fogEnabled: this.fogEnabled,
      spawnProducedUnit: (type, fac, x, y) => {
        const eid = this.spawnUnitAt(type, fac, x, y);
        if (fac === this.playerFaction) this.stats.recordUnitProduced();
        return eid;
      },
      spawnBuilding: (type, fac, col, row) => this.spawnBuilding(type as BuildingType, fac as Faction, col, row),
      spawnUnit: (type, fac, x, y) => this.spawnUnitAt(type, fac, x, y),
      clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
      afterGather: (gatheredResources, damageDealt, damageTaken, gatheredGas) => {
        this.gathered.minerals += gatheredResources - gatheredGas;
        this.gathered.gas += gatheredGas;
        if (gatheredResources > 0) this.stats.recordResourceGathered(gatheredResources);
        if (damageDealt > 0) this.stats.recordDamageDealt(damageDealt);
        if (damageTaken > 0) this.stats.recordDamageTaken(damageTaken);
      },
      afterDeath: () => {
        if (!this.scenarioManager?.getScenario()?.setup.disableAI) {
          aiSystem(this.world, dt, this.gameTime, this.map,
            (type, fac, x, y) => this.spawnUnitAt(type, fac, x, y), this.resources,
            (type, fac, col, row) => this.spawnBuilding(type as BuildingType, fac as Faction, col, row));
        }
      },
    });
    this.flushCommandFeedback();
    this.flushSimulationEvents();

    // Scenario wave scripting — issue attack-move commands at scheduled times
    if (this.scenarioManager) {
      this.scenarioManager.tickBehavior(
        this.gameTime,
        (eids, targetX, targetY) => {
          const alive = eids.filter(eid => hpCurrent[eid] > 0);
          if (alive.length > 0) {
            issuePathCommand(this.world, alive, targetX, targetY, this.map, CommandMode.AttackMove);
          }
        },
        tileToWorld,
      );
    }

    // Track waves defeated
    const aiState = getAIState();
    if (aiState.waveCount > this.lastWaveCount) {
      const newWaves = aiState.waveCount - this.lastWaveCount;
      for (let i = 0; i < newWaves; i++) this.stats.recordWaveDefeated();
      this.lastWaveCount = aiState.waveCount;
    }

    // Scenario objective check
    if (this.scenarioManager) {
      let playerAlive = 0, enemyAlive = 0;
      const playerFac = this.playerFaction;
      const enemyFac = playerFac === Faction.Terran ? Faction.Zerg : Faction.Terran;
      for (let eid = 1; eid < this.world.nextEid; eid++) {
        if (!hasComponents(this.world, eid, POSITION | HEALTH)) continue;
        if (hpCurrent[eid] > 0) {
          if (faction[eid] === playerFac) playerAlive++;
          else if (faction[eid] === enemyFac) enemyAlive++;
        }
      }
      const playerLost = Math.max(0, this.initialPlayerUnitCount - playerAlive);

      const result = this.scenarioManager.checkObjective(
        this.gameTime, playerAlive, enemyAlive, playerLost
      );
      if (result?.completed && this.scenarioResult && !this.scenarioResult.isVisible) {
        const scenario = this.scenarioManager.getScenario()!;
        this.scenarioResult.show({
          scenarioId: scenario.id,
          scenarioTitle: scenario.title,
          won: result.won,
          score: result.score,
          maxScore: result.maxScore,
          timeElapsed: this.gameTime,
          unitsLost: playerLost,
          tips: scenario.tips,
          objectiveType: scenario.objective.type,
          totalPlayerUnits: this.initialPlayerUnitCount,
        });
        // Pause the game when result shows
        this.paused = true;
      }
    }
  }

  /** Ability projectiles; weapon attacks are drawn from the attacker's own muzzle. */
  private showProjectile(event: { fromX: number; fromY: number; toX: number; toY: number; unitType: number; speed: number; attacker?: number }): void {
    if (event.attacker !== undefined) return;
    const { field } = this.view.terrain;
    const point = (px: number, py: number): { x: number; y: number; z: number } =>
      ({ x: px / TILE_SIZE, y: field.heightAtPx(px, py) + 0.8, z: py / TILE_SIZE });
    this.view.effects.bolt(point(event.fromX, event.fromY), point(event.toX, event.toY), event.unitType, event.speed / TILE_SIZE);
  }

  private abilityRange(): RangePreview | null {
    const mode = this.getInteractionModeController().current;
    return mode.kind === 'command-targeting' ? ABILITY_RANGES[mode.command] ?? null : null;
  }

  private abilityArea(): AreaPreview | null {
    const mode = this.getInteractionModeController().current;
    const area = mode.kind === 'command-targeting' ? ABILITY_AREAS[mode.command] : undefined;
    if (!area) return null;
    const at = this.toWorld(this.input.state.mouse.x, this.input.state.mouse.y);
    return { x: at.x, y: at.y, radius: area.radius, color: area.color };
  }

  private renderWorld(frameTime: number): void {
    const { mouse } = this.input.state;
    const time = this.gameTime - SIM_DT * (1 - this.interpolation);
    const dt = Math.max(0, Math.min(0.1, time - this.lastRenderTime));
    this.lastRenderTime = time;
    this.viewport.update(frameTime / 1000, consumeCameraShake(frameTime / 1000), performance.now() / 1000);
    const screen = this.toViewportPoint(mouse.x, mouse.y);
    const overWorld = !this.isCameraHudPoint(mouse.x, mouse.y);
    const hovered = overWorld && !mouse.isDragging && this.getInteractionModeController().current.kind !== 'build-placement' ? this.viewport.pickEntity?.(screen.x, screen.y, 4) ?? 0 : 0;
    this.hoveredEid = hovered;
    const boxed = mouse.leftDown && mouse.isDragging && !mouse.fromTouch ? this.boxedUnits() : NO_UNITS;
    this.view.render(
      { world: this.world, playerFaction: this.playerFaction, time, alpha: this.interpolation, dt, fogEnabled: this.fogEnabled },
      frameTime,
      () => this.markers.render(this.world, {
        time, dt, playerFaction: this.playerFaction, hovered, showOrders: this.input.state.shiftHeld, boxed,
        range: this.abilityRange(), area: this.abilityArea(), placement: this.placementPreview(),
      }),
    );
    this.overlay.render(this.world, this.view, this.input.state, this.gameTime, hovered, this.playerFaction);
  }

  private boxedUnits(): ReadonlySet<number> {
    const m = this.input.state.mouse;
    const a = this.toViewportPoint(m.dragStartX, m.dragStartY);
    const b = this.toViewportPoint(m.x, m.y);
    return new Set(findEntitiesInBox(this.world, this.viewport, a.x, a.y, b.x, b.y, this.playerFaction));
  }

  private render(frameTime: number): void {
    // Update positional audio and adaptive music
    soundManager.setCameraPosition(this.viewport.center.x, this.viewport.center.y);
    const recentDamage = damageEvents.filter(e => this.gameTime - e.time < 2).length;
    const intensity = Math.min(1, recentDamage / 10);
    soundManager.setCombatIntensity(intensity);
    this.renderWorld(frameTime);
    const res = this.resources[this.playerFaction];
    // Compute income rate every 5 seconds of game time
    if (this.gameTime - this.lastIncomeCheck >= 5) {
      const elapsed = this.gameTime - this.lastIncomeCheck;
      // Gathered, not banked: spending must not show up as lost income
      this.mineralIncomeRate = (this.gathered.minerals - this.mineralPrev) / elapsed * 60;
      this.gasIncomeRate = (this.gathered.gas - this.gasPrev) / elapsed * 60;
      this.mineralPrev = this.gathered.minerals;
      this.gasPrev = this.gathered.gas;
      this.lastIncomeCheck = this.gameTime;
    }
    this.macro.update(this.world, res, this.gameTime);
    this.coachPanel?.update(this.gameTime);
    const macro = this.countMacro();
    this.hudRenderer.update({
      minerals: res.minerals, gas: res.gas, supplyUsed: res.supplyUsed + supplyInProduction(this.world, this.playerFaction), supplyProvided: res.supplyProvided,
      time: this.gameTime, upgrades: res.upgrades, apm: this.stats.getCurrentAPM(this.gameTime), speed: GAME_SPEEDS[this.gameSpeedIndex],
      mineralIncome: this.mineralIncomeRate, gasIncome: this.gasIncomeRate, workers: macro.workers,
    });
    this.updateConsole(res, macro);
    this.modeIndicatorRenderer.update(this.modeHint());
    const menu = this.paused && this.scenarioCountdown <= 0 && !this.scenarioResult?.isVisible && !this.gameOverRenderer.isShown;
    this.pauseMenu.show(menu);
    if (menu) this.modeIndicatorRenderer.showPaused();
    if (this.input.state.keysJustPressed.has('F11')) this.hotkeyHelp.toggle();
    this.minimapRenderer.render(this.world, this.gameTime);

    this.updateDrill();

    // Scenario HUD: countdown or active timer
    if (this.scenarioHud && this.scenarioManager) {
      const sc = this.scenarioManager.getScenario();
      if (sc) {
        if (this.scenarioCountdown > 0) {
          this.scenarioHud.updateCountdown(this.scenarioCountdown, sc.title, sc.objective.label, sc.tips);
        } else {
          if (!this.scenarioCountdownEnded) {
            // One-time transition from countdown to active
            this.scenarioHud.updateCountdown(0, sc.title, sc.objective.label, sc.tips);
            this.scenarioHud.show();
            this.scenarioCountdownEnded = true;
          }
          this.scenarioHud.update(sc.title, sc.objective.label, this.gameTime, sc.setup.timeLimit);
        }
      }
    }

    if (this.input.state.keysJustPressed.has('F12')) this.debugOverlay.toggle();
    this.debugOverlay.update(this.world.nextEid - 1, 197, this.gameTime);

    const wasShown = this.gameOverRenderer.isShown;
    const snapshot = this.stats.getSnapshot(this.gameTime);
    // Skip normal game-over check in scenario mode — ScenarioManager handles win/loss
    if (!this.scenarioManager) {
      this.gameOverRenderer.update(this.world, this.gameTime, this.winCondition, snapshot.resourcesGathered);
    }
    if (!wasShown && this.gameOverRenderer.isShown && !this.gameEnded) {
      this.gameEnded = true;
      this.gameOverRenderer.setStats(snapshot, macroReportHtml(this.macro.report(), this.playerFaction === Faction.Zerg) + controlReportHtml(this.controls, this.gameTime));
      this.recorder.stopRecording();
      this.gameOverRenderer.setReplay(this.recorder.toJSON(), this.recorder.frameCount);

      // Check achievements
      const newAchievements = this.gameOverRenderer.won ? checkAchievements(snapshot) : [];
      for (const title of newAchievements) {
        showAchievementToast(title);
      }
    }

    // AI attack warning — jump camera to base on attack
    const aiState = getAIState();
    if (aiState.isAttacking && !this.lastAIAttacking && this.difficulty === Difficulty.Easy) {
      this.alertRenderer.show('Enemy attack on the way', 4, this.gameTime);
      soundManager.playWaveAlert();
    }
    this.lastAIAttacking = aiState.isAttacking;

    // Under-attack alert (throttled to every 10 seconds)
    const hit = getLastTerranHit();
    if (hit.time > 0 && hit.time > this.lastUnderAttackAlert + 10 && this.gameTime - hit.time < 1) {
      // Check if camera is far from the attack location
      const camX = this.viewport.center.x;
      const camY = this.viewport.center.y;
      const dx = hit.x - camX;
      const dy = hit.y - camY;
      if (dx * dx + dy * dy > (15 * TILE_SIZE) * (15 * TILE_SIZE)) {
        this.alertRenderer.show('UNDER ATTACK', 3, this.gameTime);
        this.lastUnderAttackAlert = this.gameTime;
      }
      // Track last alert position for Spacebar camera jump
      this.lastAlertX = hit.x;
      this.lastAlertY = hit.y;
      this.lastAlertTime = this.gameTime;
      // Always place a minimap ping regardless of camera distance
      this.minimapRenderer.showAttackPing(hit.x, hit.y, this.gameTime);

      // Screen-edge attack indicator (only for off-screen attacks)
      const onScreen = this.viewport.toScreen(hit.x, hit.y);
      const screenW = this.viewport.screenWidth;
      const screenH = this.viewport.screenHeight;
      if (onScreen.x < 0 || onScreen.y < 0 || onScreen.x > screenW || onScreen.y > screenH) {
        const angle = Math.atan2(hit.y - this.viewport.center.y, hit.x - this.viewport.center.x);
        // Merge with existing indicator within 30°
        const merged = this.attackIndicators.find(ind =>
          Math.abs(ind.angle - angle) < 0.52 && this.gameTime - ind.time < 5);
        if (merged) {
          merged.time = this.gameTime;
        } else if (this.attackIndicators.length < 3) {
          this.attackIndicators.push({ angle, time: this.gameTime });
        }
      }
    }


    this.alertRenderer.update(this.gameTime);

    // Update screen-edge attack indicators
    this.attackIndicators = this.attackIndicators.filter(ind => this.gameTime - ind.time < 5);
    for (let i = 0; i < 3; i++) {
      const el = this.attackIndicatorEls[i];
      if (!el) continue;
      const ind = this.attackIndicators[i];
      if (!ind) { el.style.display = 'none'; continue; }
      const alpha = Math.max(0, 1 - (this.gameTime - ind.time) / 5);
      if (alpha <= 0) { el.style.display = 'none'; continue; }
      // Project angle to screen edge
      const sw = window.innerWidth;
      const sh = window.innerHeight;
      const cx = sw / 2;
      const cy = sh / 2;
      const cosA = Math.cos(ind.angle);
      const sinA = Math.sin(ind.angle);
      // Find intersection with screen edge (inset 30px)
      const margin = 30;
      let ex = cx + cosA * 1000;
      let ey = cy + sinA * 1000;
      // Clamp to screen bounds
      if (ex < margin) { const t = (margin - cx) / cosA; ex = margin; ey = cy + sinA * t; }
      if (ex > sw - margin) { const t = (sw - margin - cx) / cosA; ex = sw - margin; ey = cy + sinA * t; }
      if (ey < margin) { const t = (margin - cy) / sinA; ey = margin; ex = cx + cosA * t; }
      if (ey > sh - margin) { const t = (sh - margin - cy) / sinA; ey = sh - margin; ex = cx + cosA * t; }
      el.style.display = 'block';
      el.style.left = `${ex - 10}px`;
      el.style.top = `${ey - 9}px`;
      el.style.opacity = String(alpha);
      el.style.transform = `rotate(${ind.angle + Math.PI / 2}rad)`;
    }

    const mode = this.getInteractionModeController().current.kind;
    document.body.dataset.cursor = mode === 'build-placement' ? 'place' : mode === 'command-targeting' ? 'target'
      : this.hoveredEid > 0 && faction[this.hoveredEid] !== this.playerFaction && faction[this.hoveredEid] !== Faction.None ? 'enemy' : '';
  }

  private updateConsole(res: PlayerResources, macro: { idleWorkers: number; idleProduction: number; army: number }): void {
    const mode = this.getInteractionModeController().current;
    const controller = this.selectionController;
    this.console.update({
      world: this.world, time: this.gameTime, card: this.inputProcessor.card(), armed: null, resources: res,
      selection: controller.getSelectedEntityIds(), subgroups: controller.getSubgroups(this.playerFaction), focus: controller.getActiveSubgroupIndex(),
      groups: controller.getControlGroupInfo(this.playerFaction), activeGroup: controller.getLastActiveGroup(),
      idleWorkers: macro.idleWorkers, idleProduction: macro.idleProduction, army: macro.army,
    });
    // Hotkeys dip their button too
    if (mode.kind !== 'modal') {
      for (const button of this.inputProcessor.card()) if (this.input.state.keysJustPressed.has(button.key)) this.console.flash(button.slot);
    }
  }

  private modeHint(): string {
    const mode = this.getInteractionModeController().current;
    switch (mode.kind) {
      case 'command-targeting': return TARGET_HINTS[mode.command];
      case 'build-placement': return `Place ${BUILDING_DEFS[mode.buildingType]?.name ?? 'structure'}. Hold Shift to place several.`;
      default: return '';
    }
  }

  /** Tile a structure would take when placed at a world point; gas works jump onto a nearby geyser. */
  private siteTile(type: number, wx: number, wy: number): { col: number; row: number } {
    const tile = worldToTile(wx, wy);
    const isGas = type === BuildingType.Refinery || type === BuildingType.Extractor;
    return (isGas && snapToGeyser(this.map, tile.col, tile.row, GEYSER_SNAP_TILES)) || tile;
  }

  private placementPreview(): PlacementPreview | null {
    const mode = this.getInteractionModeController().current;
    if (mode.kind !== 'build-placement') return null;
    const type = mode.buildingType;
    const def = BUILDING_DEFS[type];
    if (!def) return null;
    const at = this.toWorld(this.input.state.mouse.x, this.input.state.mouse.y);
    const tile = this.siteTile(type, at.x, at.y);
    const center = tileToWorld(tile.col, tile.row);
    // Even-sized footprints are centred on a tile corner
    const x = center.x - (def.tileWidth % 2 === 0 ? TILE_SIZE / 2 : 0);
    const y = center.y - (def.tileHeight % 2 === 0 ? TILE_SIZE / 2 : 0);
    const valid = canPlace(this.map, this.playerFaction, type, tile.col, tile.row);
    return { type, x, y, valid, faction: this.playerFaction };
  }

  /** Keep camera movement responsive while a minimap pointer remains held. */
  private handleMinimapClick(): void {
    const m = this.input.state.mouse;
    const screen = this.toViewportPoint(m.x, m.y);
    this.minimapRenderer.handleDrag(screen.x, screen.y, m.leftDown);
  }

  private hasIdleProduction(eid: number): boolean {
    if (!hasComponents(this.world, eid, BUILDING) || buildState[eid] !== BuildState.Complete || queuedCount(eid) > 0) return false;
    if ((BUILDING_DEFS[buildingType[eid]]?.produces.length ?? 0) === 0 || addonPending[eid] !== 0 || upgradingTo[eid] !== 0) return false;
    return !isHatchType(buildingType[eid]) || larvaCount[eid] > 0;
  }

  /** Counts for the quick buttons and the match readout. */
  private countMacro(): { workers: number; idleWorkers: number; idleProduction: number; army: number } {
    let workers = 0;
    let idleWorkers = 0;
    let idleProduction = 0;
    let army = 0;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (faction[eid] !== this.playerFaction || hpCurrent[eid] <= 0) continue;
      if (hasComponents(this.world, eid, WORKER | POSITION)) {
        if (unitType[eid] === UnitType.MULE) continue;
        workers++;
        if (workerState[eid] === 0 && commandMode[eid] === 0) idleWorkers++;
      } else if (this.isArmy(eid)) army++;
      else if (this.hasIdleProduction(eid)) idleProduction++;
    }
    return { workers, idleWorkers, idleProduction, army };
  }

  private isArmy(eid: number): boolean {
    if (!hasComponents(this.world, eid, UNIT_TYPE | POSITION | SELECTABLE) || hasComponents(this.world, eid, BUILDING)) return false;
    const type = unitType[eid] as UnitType;
    return type !== UnitType.SCV && type !== UnitType.Drone && type !== UnitType.MULE;
  }

  /** Step through production structures that have nothing to do. */
  private selectIdleProduction(): void {
    const idle: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) if (faction[eid] === this.playerFaction && hpCurrent[eid] > 0 && this.hasIdleProduction(eid)) idle.push(eid);
    if (idle.length === 0) return;
    const next = idle.find((eid) => eid > this.lastIdleProducer) ?? idle[0];
    this.lastIdleProducer = next;
    this.selectionController.replaceSelection([next]);
    this.viewport.moveCenter(posX[next], posY[next]);
  }

  private getSelectedCombatUnits(): number[] {
    const units: number[] = [];
    for (const eid of this.selectionController.getCommandableEntityIds(this.playerFaction)) {
      if (!hasComponents(this.world, eid, POSITION | MOVEMENT)) continue;
      if (hasComponents(this.world, eid, BUILDING)) continue;
      if (hpCurrent[eid] <= 0) continue;
      units.push(eid);
    }
    return units;
  }

  private selectAllCombatUnits(): void {
    const selection: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) if (faction[eid] === this.playerFaction && hpCurrent[eid] > 0 && this.isArmy(eid)) selection.push(eid);
    if (selection.length > 0) this.selectionController.replaceSelection(selection);
  }

  private selectAllWorkers(): void {
    const selection: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, WORKER | POSITION | SELECTABLE)) continue;
      if (faction[eid] !== this.playerFaction) continue;
      if (hpCurrent[eid] <= 0) continue;
      selection.push(eid);
    }
    if (selection.length > 0) this.selectionController.replaceSelection(selection);
  }

  /** F1 steps through idle workers one at a time; with Ctrl it takes all of them. */
  private selectIdleWorkers(all: boolean): void {
    const idle: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, WORKER | POSITION) || faction[eid] !== this.playerFaction || hpCurrent[eid] <= 0) continue;
      if (workerState[eid] === 0 && commandMode[eid] === 0) idle.push(eid);
    }
    if (idle.length === 0) return;
    if (all) { this.selectionController.replaceSelection(idle); return; }
    const next = idle.find((eid) => eid > this.lastIdleWorker) ?? idle[0];
    this.lastIdleWorker = next;
    this.selectionController.replaceSelection([next]);
    this.viewport.moveCenter(posX[next], posY[next]);
  }

  setCameraSettings(settings: Partial<CameraSettings>): void {
    this.cameraController?.setSettings(settings);
    const scale = this.cameraController?.settings.hudScale ?? 1;
    const panels = this.containerEl?.querySelectorAll<HTMLElement>(
      '#resource-hud, #console, #hotkey-help, #mode-indicator, #alert-panel, #game-over',
    );
    panels?.forEach((panel) => { panel.style.zoom = String(scale); });
  }

  private isCameraHudPoint(clientX: number, clientY: number): boolean {
    const screen = this.toViewportPoint(clientX, clientY);
    if (this.minimapRenderer?.containsScreenPoint(screen.x, screen.y)) return true;
    const hit = typeof document === 'undefined' ? null : document.elementFromPoint(clientX, clientY);
    if (!hit) return false;
    return !!hit && hit !== this.view?.stage.canvas && hit !== document.body && hit !== document.documentElement;
  }

  /** Place a finished, full-health building, as at match start. */
  private spawnCompletedBuilding(type: BuildingType, fac: Faction, col: number, row: number): number {
    const eid = this.spawnBuilding(type, fac, col, row);
    buildState[eid] = BuildState.Complete;
    buildProgress[eid] = 1;
    hpCurrent[eid] = hpMax[eid];
    cargoCapacity[eid] = structureCargo(type);
    armStructure(this.world, eid, BUILDING_DEFS[type]);
    const supply = BUILDING_DEFS[type].supplyProvided;
    supplyProvided[eid] = supply;
    this.resources[fac].supplyProvided += supply;
    return eid;
  }

  /** LotV start: 12 workers lined up between the town hall and its minerals. */
  private spawnStartingWorkers(fac: Faction, hall: TilePos): void {
    const centre = tileToWorld(hall.col, hall.row);
    const toMinerals = hall.col < MAP_COLS / 2 ? -1 : 1;
    for (let i = 0; i < STARTING_WORKERS; i++) {
      const along = (i % 6 - 2.5) * TILE_SIZE;
      const out = toMinerals * TILE_SIZE * (4 + Math.floor(i / 6));
      const eid = this.spawnUnitAt(fac === Faction.Zerg ? UnitType.Drone : UnitType.SCV, fac, centre.x + along, centre.y + out);
      workerBaseX[eid] = centre.x;
      workerBaseY[eid] = centre.y;
    }
  }

  private spawnTerranBase(hall: TilePos): void {
    this.spawnCompletedBuilding(BuildingType.CommandCenter, Faction.Terran, hall.col, hall.row);
    this.spawnStartingWorkers(Faction.Terran, hall);
  }

  private spawnZergBase(hall: TilePos): void {
    const hatchery = this.spawnCompletedBuilding(BuildingType.Hatchery, Faction.Zerg, hall.col, hall.row);
    larvaCount[hatchery] = STARTING_LARVA;
    this.spawnStartingWorkers(Faction.Zerg, hall);
    const centre = tileToWorld(hall.col, hall.row);
    const inward = hall.col < MAP_COLS / 2 ? 1 : -1;
    this.spawnUnitAt(UnitType.Overlord, Faction.Zerg, centre.x + inward * 5 * TILE_SIZE, centre.y + inward * 4 * TILE_SIZE);
  }

  /** Send all idle workers of a given faction to mine the nearest mineral patch. */
  private sendWorkersToMine(fac: number): void {
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, WORKER | POSITION)) continue;
      if (faction[eid] !== fac) continue;
      if (workerState[eid] !== WorkerState.Idle) continue;

      // Find nearest mineral patch
      let bestDist = Infinity;
      let bestMineral = -1;
      for (let rid = 1; rid < this.world.nextEid; rid++) {
        if (!hasComponents(this.world, rid, RESOURCE | POSITION)) continue;
        if (resourceType[rid] !== ResourceType.Mineral) continue;
        const dx = posX[rid] - posX[eid];
        const dy = posY[rid] - posY[eid];
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          bestMineral = rid;
        }
      }
      if (bestMineral < 0) continue;

      // Set worker to gather from this mineral
      workerState[eid] = WorkerState.MovingToResource;
      workerTargetEid[eid] = bestMineral;
      commandMode[eid] = CommandMode.Gather;

      // Path the worker to the mineral patch
      const resTile = worldToTile(posX[bestMineral], posY[bestMineral]);
      const walkable = findNearestWalkableTile(this.map, resTile.col, resTile.row);
      if (walkable) {
        const startTile = worldToTile(posX[eid], posY[eid]);
        const tilePath = findPath(this.map, startTile.col, startTile.row, walkable.col, walkable.row);
        if (tilePath.length > 0) {
          setPath(eid, tilePath.map(([c, r]) => {
            const wp = tileToWorld(c, r);
            return [wp.x, wp.y] as [number, number];
          }));
        }
      }
    }
  }

  private spawnResourceNodes(): void {
    const tiles = getResourceTiles(this.map);
    let mineralIdx = 0;
    for (const t of tiles) {
      const eid = addEntity(this.world);
      addResourceComponents(this.world, eid);

      const wp = tileToWorld(t.col, t.row);
      posX[eid] = wp.x;
      posY[eid] = wp.y;

      if (t.type === TileType.Minerals) {
        resourceType[eid] = ResourceType.Mineral;
        // SC2: 4 rich (1800) + 4 normal (1500) per base, repeating
        const amount = (mineralIdx % 8) < 4 ? MINERAL_PER_PATCH_RICH : MINERAL_PER_PATCH;
        mineralIdx++;
        resourceRemaining[eid] = amount;
        hpCurrent[eid] = amount;
        hpMax[eid] = amount;
        renderWidth[eid] = TILE_SIZE - 6;
        renderHeight[eid] = TILE_SIZE - 10;
        renderTint[eid] = MINERAL_COLOR;
      } else {
        resourceType[eid] = ResourceType.Gas;
        resourceRemaining[eid] = GAS_PER_GEYSER;
        hpCurrent[eid] = GAS_PER_GEYSER;
        hpMax[eid] = GAS_PER_GEYSER;
        renderWidth[eid] = TILE_SIZE - 4;
        renderHeight[eid] = TILE_SIZE - 4;
        renderTint[eid] = GAS_COLOR;
      }

      faction[eid] = Faction.None;
    }
  }

  spawnBuilding(type: BuildingType, fac: Faction, col: number, row: number): number {
    const def = BUILDING_DEFS[type];
    if (!def) throw new Error(`Unknown building type: ${type}`);

    const eid = addEntity(this.world);
    addBuildingComponents(this.world, eid);

    const wp = tileToWorld(col, row);
    posX[eid] = wp.x;
    posY[eid] = wp.y;

    hpCurrent[eid] = def.hp * 0.1; // starts at 10% HP
    hpMax[eid] = def.hp;

    buildingType[eid] = type;
    armorClass[eid] = ArmorClass.Armored;
    baseArmor[eid] = type === BuildingType.CreepTumor ? 0 : type === BuildingType.SpineCrawler ? 2 : 1;
    buildState[eid] = BuildState.UnderConstruction;
    buildProgress[eid] = 0;
    buildTimeTotal[eid] = def.buildTime;
    builderEid[eid] = -1;
    rallyX[eid] = -1;
    rallyY[eid] = -1;
    prodUnitType[eid] = 0;
    prodProgress[eid] = 0;
    prodTimeTotal[eid] = 0;
    supplyProvided[eid] = 0;
    supplyCost[eid] = 0;

    bodyRadius[eid] = (Math.min(def.tileWidth, def.tileHeight) * TILE_SIZE) / 2;
    renderWidth[eid] = def.tileWidth * TILE_SIZE;
    renderHeight[eid] = def.tileHeight * TILE_SIZE;
    renderTint[eid] = def.color;

    faction[eid] = fac;

    // Zerg Hatchery/Lair/Hive start with full larva
    if (isHatchType(type)) {
      larvaCount[eid] = LARVA_ON_NEW_HATCHERY;
      larvaRegenTimer[eid] = 0;
    }

    // Gas buildings: store resource data on the building entity
    if (type === BuildingType.Refinery || type === BuildingType.Extractor) {
      resourceType[eid] = ResourceType.Gas;
      resourceRemaining[eid] = GAS_PER_GEYSER;
    }

    // Mark tiles as occupied
    // Units walk over a burrowed tumor, but nothing can be built on it
    if (type === BuildingType.CreepTumor) (this.map.tumors ??= new Set()).add(row * this.map.cols + col);
    else markBuildingTiles(this.map, col, row, def.tileWidth, def.tileHeight);

    return eid;
  }

  /** Spawn a unit at world coordinates — used by both demo setup and ProductionSystem */
  spawnUnitAt(type: number, fac: number, x: number, y: number): number {
    const def = UNIT_DEFS[type];
    if (!def) throw new Error(`Unknown unit type: ${type}`);

    const eid = addEntity(this.world);
    addUnitComponents(this.world, eid);

    posX[eid] = x;
    posY[eid] = y;

    hpCurrent[eid] = def.hp;
    hpMax[eid] = def.hp;
    moveSpeed[eid] = def.speed * TILE_SIZE;
    movePathIndex[eid] = -1;

    atkDamage[eid] = def.damage;
    atkRange[eid] = def.range * TILE_SIZE;
    atkCooldown[eid] = def.attackCooldown;
    atkSplash[eid] = def.splashRadius;
    atkLastTime[eid] = 0;
    // Multi-hit units: Reaper 4×2, Queen 4×2 (ground), Thor 6×4 (Javelin)
    if (type === UnitType.Reaper) atkHitCount[eid] = 2;
    else if (type === UnitType.Queen) atkHitCount[eid] = 2;
    else if (type === UnitType.Thor) atkHitCount[eid] = 4;
    else if (type === UnitType.Banshee || type === UnitType.BroodLord || type === UnitType.Viking || type === UnitType.Liberator) atkHitCount[eid] = 2;
    else atkHitCount[eid] = 1;
    bonusDmg[eid] = def.bonusDamage;
    bonusVsTag[eid] = def.bonusVsTag;
    armorClass[eid] = def.armorClass;
    baseArmor[eid] = def.baseArmor;
    pendingDamage[eid] = 0;
    killCount[eid] = 0;
    targetEntity[eid] = -1;
    commandMode[eid] = 0;
    stimEndTime[eid] = 0;
    slowEndTime[eid] = 0;
    slowFactor[eid] = 0;
    siegeMode[eid] = 0;
    siegeTransitionEnd[eid] = 0;
    lastCombatTime[eid] = 0;
    supplyCost[eid] = def.supply;

    bodyRadius[eid] = unitRadius(type);
    renderWidth[eid] = def.width;
    renderHeight[eid] = def.height;
    renderTint[eid] = def.color;

    faction[eid] = fac;
    unitType[eid] = def.type;
    isAir[eid] = def.isAir;
    canTargetGround[eid] = def.canTargetGround;
    canTargetAir[eid] = def.canTargetAir;
    cloaked[eid] = 0;
    veterancyLevel[eid] = 0;

    // Energy setup for caster units (SC2: casters spawn with 50 energy, Queen with 25)
    if (type === UnitType.Ghost || type === UnitType.Banshee) {
      energy[eid] = 50;
    }
    if (type === UnitType.Raven) {
      energy[eid] = 50;
    }
    if (type === UnitType.Infestor) {
      energy[eid] = 50;
    }
    if (type === UnitType.Viper) {
      energy[eid] = 50;
    }
    if (type === UnitType.Queen) {
      energy[eid] = 25;
    }
    if (type === UnitType.Medivac) {
      cargoCapacity[eid] = 8;
      energy[eid] = 50;
    }
    // Mobile detectors
    if (type === UnitType.Raven || type === UnitType.Overseer) {
      isDetector[eid] = 1;
      detectionRange[eid] = 11 * TILE_SIZE;
    }

    // Overlord provides 8 supply when spawned
    if (type === UnitType.Overlord || type === UnitType.Overseer) {
      const res = this.resources[fac];
      if (res) res.supplyProvided += 8;
    }

    // Worker setup
    if (type === UnitType.SCV || type === UnitType.Drone || type === UnitType.MULE) {
      addWorkerComponent(this.world, eid);
      workerBaseX[eid] = x;
      workerBaseY[eid] = y;
      workerTargetEid[eid] = -1;
      workerState[eid] = 0;
      workerCarrying[eid] = 0;
      workerMineTimer[eid] = 0;
    }

    // Track supply
    const res = this.resources[fac];
    if (res) {
      res.supplyUsed += def.supply;
    }

    // Apply already-researched stat buffs to newly spawned units
    if (res) {
      if (type === UnitType.Marine && res.upgrades[UpgradeType.CombatShield]) {
        hpMax[eid] += 10;
        hpCurrent[eid] += 10;
      }
      if (type === UnitType.Zergling && res.upgrades[UpgradeType.MetabolicBoost]) {
        moveSpeed[eid] += METABOLIC_BOOST_SPEED * TILE_SIZE;
      }
      if (type === UnitType.Zergling && res.upgrades[UpgradeType.AdrenalGlands]) {
        atkCooldown[eid] = Math.round(atkCooldown[eid] * ADRENAL_COOLDOWN_MULT);
      }
      if (type === UnitType.Hydralisk && res.upgrades[UpgradeType.GroovedSpines]) {
        atkRange[eid] += 1 * TILE_SIZE;
      }
      if (type === UnitType.Hydralisk && res.upgrades[UpgradeType.MuscularAugments]) {
        moveSpeed[eid] += MUSCULAR_AUGMENTS_SPEED * TILE_SIZE;
      }
    }

    return eid;
  }

  private onSimulationAdmission(admission: CommandAdmission | undefined, command: GameCommand): void {
    const isEconomyCommand = command.type === CommandType.BuildPlace || command.type === CommandType.Produce ||
      command.type === CommandType.Cancel || command.type === CommandType.Research ||
      command.type === CommandType.CalldownMule || command.type === CommandType.ScannerSweep || command.type === CommandType.ExtraSupplies ||
      command.type === CommandType.Addon || command.type === CommandType.BuildingUpgrade;
    if (!isEconomyCommand || !admission) return;
    if (admission.status === 'rejected') {
      this.showCommandFailure(admission.reason);
      return;
    }
    this.pendingEconomyCommands.set(admission.envelope.token, command.type);
  }

  private flushCommandFeedback(): void {
    for (const result of this.simulation?.lastCommandResults ?? []) {
      const type = this.pendingEconomyCommands.get(result.token);
      if (type === undefined) continue;
      const reason = result.status === 'rejected'
        ? result.reason
        : result.effect?.status === 'rejected' ? result.effect.reason : undefined;
      if (reason) this.showCommandFailure(reason);
      else if (type === CommandType.BuildPlace && result.status === 'dispatched') soundManager.playBuild();
      this.pendingEconomyCommands.delete(result.token);
    }
  }

  /** Say why an order did nothing. */
  private showCommandFailure(reason: string, detail?: string): void {
    this.alertRenderer?.warn(detail ?? FAILURE_TEXT[reason] ?? 'Order rejected', this.gameTime);
    soundManager.playError();
  }

  destroy(): void {
    this.pendingEconomyCommands.clear();
    this.cameraController?.destroy();
    this.cameraController = undefined;
    this.simulation?.dispose();
    this.simulation = undefined;
    this.simulationEvents = undefined;
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    this.input?.destroy();
    cancelAnimationFrame(this.animationFrame);
    this.gestures?.destroy();
    this.overlay?.destroy();
    this.minimapRenderer?.destroy();
    this.console?.destroy();
    this.view?.dispose();
  }
}
