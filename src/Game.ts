import { ANTI_ARMOR, DEFENDER_ZONE, INTERFERENCE, MINE_RANGE } from './constants';
import { isTownHall, SCAN_RADIUS } from './constants';
import {
  MAP_COLS, MAP_ROWS, TILE_SIZE, Faction, UnitType, BuildingType, BuildState, STARTING_MINERALS, STARTING_GAS, TileType, CommandMode,
  Difficulty, UpgradeType, isHatchType, GAME_SPEEDS, setActivePlayerFaction, SNIPE_RANGE, TRANSFUSE_RANGE, LOCKON_RANGE, EMP_RANGE,
  EMP_RADIUS, BLINDING_CLOUD_RANGE, BLINDING_CLOUD_RADIUS, PARASITIC_BOMB_RANGE, KD8_RANGE, KD8_RADIUS,
} from './constants';
import { createWorld, hasComponents, type World } from './ecs/world';
import {
  POSITION, WORKER, MOVEMENT, BUILDING, UNIT_TYPE, SELECTABLE, HEALTH, posX, posY, hpCurrent, faction, unitType, commandMode, workerState,
  buildingType, buildState, energy, larvaCount, vanished, addonPending, upgradingTo,
} from './ecs/components';
import { BUILDING_DEFS } from './data/buildings';
import { generateMap, spawnRockEntities, tileToWorld, worldToTile, snapToGeyser, playerStart, type MapData, type MapType } from './map/MapData';
import { MOBILE_FORMS } from './data/mobileStructures';
import { answerTo } from './data/openingAnswers';
import { BALLISTICS_RANGE } from './data/upgrades';
import { siteAt, siteCentre } from './map/Footprint';
import { homeOf } from './systems/MindControl';
import { addonProblem, isGasBuilding, overlapsPlannedSite, siteOccupant, siteProblem, tileProblem, type SiteProblem } from './systems/Construction';
import { adrift, waitingAddon } from './systems/MobileStructures';
import { BUILD_ORDERS } from './training/buildOrders';
import { MacroTracker } from './training/MacroTracker';
import { CoachPanel, controlReportHtml, macroReportHtml } from './ui/CoachPanel';
import { queuedCount, supplyInProduction } from './systems/ProductionQueue';
import { InputManager } from './input/InputManager';
import { BattlefieldOverlay } from './rendering/BattlefieldOverlay';
import { CAMERA_SLOTS, CameraSlotsRenderer } from './rendering/CameraSlotsRenderer';
import { WorldMarkers, type AreaPreview, type PlacementPreview, type RangePreview } from './rendering/WorldMarkers';
import { WorldView } from './render3d/WorldView';
import { CursorCapture } from './input/CursorCapture';
import { CameraGestures, type WorldCamera } from './render3d/WorldCamera';
import { HudRenderer } from './rendering/HudRenderer';
import { ModeIndicatorRenderer } from './rendering/ModeIndicatorRenderer';
import { dropPoint } from './systems/CargoSystem';
import { Console, type TileAction } from './ui/console/Console';
import { PortraitStudio } from './ui/console/PortraitStudio';
import { ControlDrill, type ControlAction } from './training/ControlDrill';
import { ControlStats } from './training/ControlStats';
import { DrillPanel } from './ui/DrillPanel';
import { HotkeyHelp } from './ui/HotkeyHelp';
import { MinimapRenderer } from './rendering/MinimapRenderer';
import { GameOverRenderer } from './rendering/GameOverRenderer';
import { AlertRenderer } from './rendering/AlertRenderer';
import { DebugOverlay } from './rendering/DebugOverlay';
import { findEntitiesInBox, findEntityAt, selectionSystem } from './systems/SelectionSystem';
import { issuePathCommand } from './systems/CommandSystem';
import { CommandType, GameCommandQueue, type GameCommand } from './input/CommandQueue';
import { InputProcessor } from './input/InputProcessor';
import { CameraController, type CameraSettings } from './input/CameraController';
import { cameraSettings, onCameraOptions } from './input/cameraOptions';
import { getSelectionController, type SelectionController } from './input/SelectionController';
import { InteractionModeController, type CommandTarget, } from './input/InteractionMode';
import type { KeyInputEvent } from './input/InputEvents';
import type { PointerInputEvent } from './input/InputEvents';
import { damageEvents, DAMAGE_EVENT_LIFETIME, MAX_DAMAGE_EVENTS } from './systems/CombatSystem';
import { ObserverPanel, OBSERVER_SPEEDS, type ObserverSetup, type Sight } from './ui/ObserverPanel';
import { TROUBLE_TEXT, Watchdog } from './observer/Watchdog';
import { addAI, aiSystem, hasConceded, initAI, getAIState } from './systems/AISystem';
import { fogSystem, isTileVisible, resetFogSystem } from './systems/FogSystem';
import { eggsSystem } from './systems/Eggs';
import { creepSeen, memorySystem } from './systems/Memory';
import { radarSystem } from './systems/Radar';
import { deathEvents, DEATH_EVENT_LIFETIME, MAX_DEATH_EVENTS } from './systems/DeathSystem';
import type { PlayerResources } from './types';
import { soundManager } from './audio/SoundManager';
import type { LineKind, Notice } from './audio/Speech';
import { WorldEars } from './audio/WorldEars';
import { Subtitles } from './rendering/Subtitles';
import { GameStats, type GameStatsSnapshot } from './stats/GameStats';
import { consumeCameraShake, triggerCameraShake } from './rendering/CameraShake';
import { seedRng } from './utils/SeededRng';
import { CommandRecorder, type ReplayFrame } from './replay/CommandRecorder';
import { isTouchDevice } from './utils/DeviceDetect';
import { ScenarioManager } from './scenarios/ScenarioManager';
import { gradeFromScore, type Scenario } from './scenarios/ScenarioTypes';
import { ScenarioResultRenderer } from './rendering/ScenarioResultRenderer';
import { ScenarioHudRenderer } from './rendering/ScenarioHudRenderer';
import { PauseMenu } from './ui/PauseMenu';
import { applyUiScale } from './ui/scale';
import { checkAchievements, showAchievementToast, type Outcome } from './stats/Achievements';
import { Simulation } from './simulation/Simulation';
import { SimulationEventQueue } from './simulation/SimulationEvents';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from './simulation/Orders';
import type { CommandAdmission } from './simulation/Commands';
import { inArmy } from './data/army';
import { getKeymap } from './input/Keymap';
import { Spawner } from './simulation/Spawner';
import { SimulationClock, SIM_DT } from './simulation/SimulationClock';

/** A gas building jumps to a geyser this close to the cursor. */
const GEYSER_SNAP_TILES = 3;
const TARGET_HINTS: Record<CommandTarget, string> = {
  attackMove: 'Attack: choose a target or place', patrol: 'Patrol: choose a place', move: 'Move: choose a place', gather: 'Gather: choose minerals or gas', repair: 'Repair: choose a damaged machine or structure',
  rally: 'Rally: choose a place, resource or unit', rallyWorkers: 'Worker rally: choose a place or resource', load: 'Load: choose a unit', unload: 'Unload: choose a place, or the transport itself to let them out on the way', tumor: 'Creep Tumor: choose a place on creep',
  locusts: 'Spawn Locusts: choose where to attack', zone: 'Defender Mode: choose an area', autoTurret: 'Auto-Turret: choose a place',
  matrix: 'Interference Matrix: choose a machine or caster', antiArmor: 'Anti-Armor Missile: choose an area', inject: 'Spawn Larva: choose a hatchery', consume: 'Consume: choose your own structure',
  corrosiveBile: 'Corrosive Bile: choose an area', fungal: 'Fungal Growth: choose an area', snipe: 'Steady Targeting: choose an enemy', yamato: 'Yamato Cannon: choose an enemy',
  abduct: 'Abduct: choose an enemy', transfuse: 'Transfusion: choose an ally', lockOn: 'Lock On: choose an enemy', causticSpray: 'Caustic Spray: choose a structure',
  blindingCloud: 'Blinding Cloud: choose an area', parasiticBomb: 'Parasitic Bomb: choose an air unit', emp: 'EMP Round: choose an area', kd8Charge: 'KD8 Charge: choose an area',
  neuralParasite: 'Neural Parasite: choose an enemy', tacticalJump: 'Tactical Jump: choose a place',
  heal: 'Heal: choose a wounded unit', mineAttack: 'Sentinel Missiles: choose an enemy in reach',
  mule: 'MULE: choose a mineral patch or place', scan: 'Scanner Sweep: choose an area', extraSupplies: 'Extra Supplies: choose a Supply Depot',
};
const FAILURE_TEXT: Record<string, string> = {
  'insufficient-minerals': 'Not enough minerals', 'insufficient-gas': 'Not enough gas', 'insufficient-resources': 'Not enough resources',
  'insufficient-supply': 'Not enough supply', 'insufficient-energy': 'Not enough energy', 'on-cooldown': 'Cooldown is active', 'queue-full': 'Queue is full',
  'no-larva': 'No larvae left', 'no-cargo': 'No cargo to unload', 'no-worker': 'Select a worker to build', 'missing-prerequisite': 'Requires more tech', 'invalid-location': "Can't build there",
  'on-creep': "Can't place on Creep", 'needs-creep': 'Must place on Creep', 'near-resources': 'Too close to minerals or gas',
  'invalid-target': 'Not a valid target', 'invalid-state': "Can't do that right now", 'incapable-actor': "Can't do that right now", 'unavailable': 'Not available',
};
const NO_UNITS: ReadonlySet<number> = new Set();
const ECONOMY_COMMANDS: ReadonlySet<CommandType> = new Set([
  CommandType.BuildPlace, CommandType.Produce, CommandType.Cancel, CommandType.Research, CommandType.CalldownMule, CommandType.ScannerSweep,
  CommandType.ExtraSupplies, CommandType.Addon, CommandType.BuildingUpgrade,
]);
/** What a unit says to an order; anything else is an ability. */
const ORDER_LINES: Partial<Record<CommandType, LineKind>> = {
  [CommandType.Move]: 'move', [CommandType.Patrol]: 'move', [CommandType.LoadTransport]: 'move', [CommandType.UnloadTransport]: 'move',
  [CommandType.AttackMove]: 'attack', [CommandType.AttackTarget]: 'attack', [CommandType.Gather]: 'work', [CommandType.ReturnCargo]: 'work', [CommandType.Repair]: 'work', [CommandType.BuildPlace]: 'build',
};
const ATTACK_NOTICES: ReadonlySet<Notice> = new Set<Notice>(['base-attacked', 'workers-attacked', 'army-attacked']);

const ABILITY_RANGES: Partial<Record<CommandTarget, RangePreview>> = {
  snipe: { range: SNIPE_RANGE * TILE_SIZE, unitType: UnitType.Ghost, color: 0x40d0ff },
  emp: { range: EMP_RANGE * TILE_SIZE, unitType: UnitType.Ghost, color: 0x40d0ff },
  yamato: { range: 10 * TILE_SIZE, unitType: UnitType.Battlecruiser, color: 0xff7a30 },
  abduct: { range: 9 * TILE_SIZE, unitType: UnitType.Viper, color: 0xcc55ff },
  transfuse: { range: TRANSFUSE_RANGE * TILE_SIZE, unitType: UnitType.Queen, color: 0x55ff66 },
  mineAttack: { range: MINE_RANGE * TILE_SIZE, unitType: UnitType.WidowMine, color: 0xff5544 },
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
  private capture?: CursorCapture;
  private lostMouseAt = Number.NEGATIVE_INFINITY;
  private animationFrame = 0;
  private cameraController?: CameraController;
  private forgetCameraOptions?: () => void;
  world: World;
  map: MapData;
  private simulation?: Simulation;
  private spawner!: Spawner;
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
  private readonly pendingCommands = new Map<string, CommandType>();

  private getInteractionModeController(): InteractionModeController {
    this.interactionMode ??= new InteractionModeController();
    return this.interactionMode;
  }

  setPlayerFaction(f: Faction): void {
    this.playerFaction = f;
    setActivePlayerFaction(f);
  }

  /** Watch two computer players instead of playing. */
  setObserver(setup: ObserverSetup): void {
    this.observer = setup;
    this.setPlayerFaction(Faction.Terran);
    setActivePlayerFaction(Faction.None); // nobody's orders and nobody's fog
    this.fogEnabled = false;
    this.simulationClock = new SimulationClock(30);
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
    if (data.setup) {
      this.setMapType(data.setup.map as MapType);
      this.setStartingMinerals(data.setup.minerals);
      this.setWinCondition(data.setup.win);
      this.setSurvivalMode(data.setup.survival);
      this.setEnemyPlan(data.setup.plan);
      this.replayFog = this.fogEnabled = data.setup.fog ?? true;
    }
    this.replayMode = true;
    this.replayFrames = data.frames;
    this.replayFrameIndex = 0;
  }

  private observer: ObserverSetup | null = null;
  private observerPanel?: ObserverPanel;
  private watchdog?: Watchdog;
  private sight: Sight = null;
  private followFights = false;
  private nextCut = 0;
  private lastCut = { x: 0, y: 0 };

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
  /** The build that the coach goes through, by id; empty for none, null for the first of the race. */
  private coachBuild: string | null = null;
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
  /** Whether the recorded match was played with fog. */
  private replayFog = true;
  private resizeHandler: (() => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private survivalMode = false;
  private enemyPlan = '';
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
  private readonly keymap = getKeymap();
  private cameraLocations: Array<{x: number, y: number} | null> = Array.from({ length: CAMERA_SLOTS }, () => null);
  private readonly ears = new WorldEars({
    at: (cue, x, y, gain, weight) => soundManager.at(cue, x, y, gain, weight),
    notice: (notice, x, y) => this.hear(notice, x, y),
    hurt: (eid) => { if (unitType[eid] > 0 && Math.random() < 0.02 && this.onScreen(posX[eid], posY[eid])) soundManager.speech.remark(unitType[eid], 'hurt', 0.6); },
    expect: (type) => soundManager.speech.prepare([type]),
  });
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

  /** The build the computer plays, as opening/style; what is left empty is drawn at random. */
  setEnemyPlan(plan: string): void { this.enemyPlan = plan; }

  setCoachBuild(id: string): void { this.coachBuild = id; }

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
    let studio!: PortraitStudio;
    this.view = await WorldView.create(this.map, (done, total) => this.onLoadProgress?.(done / total), undefined, async (view) => {
      studio = new PortraitStudio(view.stage);
      await studio.warmUp();
    });
    this.viewport = this.view.camera;
    const canvas = this.view.stage.canvas;
    canvas.style.cssText = 'position:absolute;inset:0;display:block;touch-action:none;';
    container.appendChild(canvas);
    this.view.stage.resize(window.innerWidth, window.innerHeight);
    this.gestures = new CameraGestures(this.viewport, canvas);
    // Watching two computers is done with the panel beside it, and fingers have nothing to hold
    if (!this.observer && !isTouchDevice) {
      this.capture = new CursorCapture(container, {
        wanted: () => !this.paused && !this.hotkeyHelp?.open && !this.gameOverRenderer?.isShown && !this.scenarioResult?.isVisible,
        onLost: () => { this.lostMouseAt = performance.now(); this.setPaused(true); },
      });
    }
    this.overlay = new BattlefieldOverlay(container);
    this.overlay.resize(window.innerWidth, window.innerHeight);
    this.markers = new WorldMarkers(this.view);

    const hall = playerStart(this.map);
    const startPos = tileToWorld(hall.col, hall.row);
    this.viewport.snapTo(startPos.x, startPos.y);
    this.cameraController = new CameraController(this.viewport, canvas);
    this.setCameraSettings(cameraSettings());
    this.forgetCameraOptions = onCameraOptions((settings) => this.setCameraSettings(settings));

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
    this.inputProcessor.siteAt = (type, wx, wy) => {
      const tile = this.siteTile(type, wx, wy);
      return siteCentre(type, tile.col, tile.row);
    };
    this.inputProcessor.siteProblem = (type, wx, wy, queued) => this.problemAt(type, this.siteTile(type, wx, wy), queued ?? false);
    this.inputProcessor.cardSettings = () => {
      const setup = this.scenarioManager?.getScenario()?.setup;
      return {
        resources: this.resources[this.playerFaction], gameTime: this.gameTime,
        allowBuilding: !setup?.disableBuilding, allowProduction: !setup?.disableProduction,
      };
    };
    this.inputProcessor.wrongPlace = (target, wx, wy) => this.wrongPlace(target, wx, wy);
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
    this.inputProcessor.onHotkey = (button) => this.console.flash(button.slot);
    this.console = new Console(container, this.playerFaction, this.keymap, studio, {
      onPress: (button, shift) => { if (!this.acceptsOrders()) return; soundManager.ui('click'); this.inputProcessor.press(button, shift); },
      onAutocast: (button) => { if (!this.acceptsOrders()) return; soundManager.ui('click'); this.inputProcessor.toggleAutocast(button); },
      onTile: (eid, action) => this.pickFromConsole(eid, action),
      onGroup: (group, center) => this.selectionQueue.push({ type: center ? CommandType.ControlGroupRecallCenter : CommandType.ControlGroupRecall, data: group }),
      onPortrait: () => {
        const eid = this.selectionController.getSelectedEntityIds()[0];
        if (eid) this.viewport.moveCenter(posX[eid], posY[eid]);
      },
      onQuick: (action, all) => {
        if (action === 'army') this.selectAllCombatUnits(); else if (action === 'idle-workers') this.selectIdleWorkers(all); else this.selectIdleProduction();
      },
      onPassenger: (transport, eid) => {
        if (this.acceptsOrders()) this.inputProcessor.pushSimulation({ type: CommandType.UnloadTransport, units: [transport], data: eid });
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
    for (const [label, key, action] of [['Menu', this.keymap.label('menugame'), () => this.setPaused(!this.paused)], ['Hotkeys', this.keymap.label('menuhelp') || this.keymap.label('game:help'), () => this.hotkeyHelp.toggle()]] as const) {
      const button = document.createElement('button');
      button.innerHTML = key ? `${label}<kbd>${key}</kbd>` : label;
      button.addEventListener('click', () => { action(); button.blur(); });
      corner.appendChild(button);
    }
    container.appendChild(corner);
    this.hotkeyHelp = new HotkeyHelp(container, this.playerFaction, this.keymap);

    this.gameOverRenderer = new GameOverRenderer(container);
    const order = this.scenarioManager || this.observer ? null : BUILD_ORDERS.find((build) => build.faction === this.playerFaction && build.id === (this.coachBuild ?? build.id)) ?? null;
    this.macro = new MacroTracker(this.playerFaction, order);
    if (order) this.coachPanel = new CoachPanel(container, this.macro);
    this.scenarioResult = new ScenarioResultRenderer(container);
    if (this.scenarioManager) {
      this.scenarioHud = new ScenarioHudRenderer(container);
    }
    this.alertRenderer = new AlertRenderer(container);
    const subtitles = new Subtitles(container);
    soundManager.speech.onWords = (who, words, seconds) => subtitles.show(who, words, seconds);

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
    this.spawner = new Spawner(this.world, this.map, this.resources);

    this.cameraSlots = new CameraSlotsRenderer(container, this.keymap, (slot) => this.recallCameraLocation(slot), (slot) => this.saveCameraLocation(slot));
    this.minimapRenderer = new MinimapRenderer(container, this.viewport, this.map);

    // Apply custom starting minerals (set via setStartingMinerals before init)
    this.resources[this.playerFaction].minerals = this.startingMinerals;

    if (this.scenarioManager) {
      // Scenario mode: disable fog and spawn preset units, skip normal bases
      this.fogEnabled = false;
      // Before the units appear, so that they have it
      for (const type of this.scenarioManager.getScenario()?.setup.research ?? []) this.resources[this.playerFaction].upgrades[type] = 1;
      this.scenarioManager.applySetup(
        (type, fac, x, y) => this.spawner.spawnUnitAt(type, fac, x, y),
        (minerals, gas) => {
          this.resources[this.playerFaction].minerals = minerals;
          this.resources[this.playerFaction].gas = gas;
        },
        tileToWorld,
        (eid, val) => { energy[eid] = val; },
      );
      // A drill without a base has no supply of its own; its limit is the one of a match
      const purse = this.resources[this.playerFaction];
      if (purse.supplyProvided < purse.supplyUsed) purse.supplyProvided = 200;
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
      this.spawner.setUpMatch(this.observer?.home ?? this.playerFaction, this.observer !== null);
    }

    // Seed RNG at game start (replayMode reuses stored seed; live game picks a new one)
    if (!this.replayMode) {
      this.gameSeed = this.observer?.number ?? Date.now() & 0x7fffffff;
    }
    seedRng(this.gameSeed);
    if (!this.replayMode && !this.observer) {
      this.recorder.startRecording(this.gameSeed, this.difficulty, this.playerFaction, {
        map: this.mapType, minerals: this.startingMinerals, win: this.winCondition, survival: this.survivalMode, plan: this.enemyPlan, fog: this.fogEnabled,
      });
    }

    // Skip AI in scenario mode when disableAI is set
    const scenarioDisableAI = this.scenarioManager?.getScenario()?.setup.disableAI;
    if (this.observer) this.setUpObserver(container, this.observer);
    else if (!scenarioDisableAI) {
      initAI(this.difficulty, this.playerFaction === Faction.Zerg ? Faction.Terran : Faction.Zerg, this.map, 'enemy', this.enemyPlan);
    }
    resetFogSystem();
    if (this.fogEnabled) { fogSystem(this.world, this.map, this.playerFaction); memorySystem(this.world, this.map, this.playerFaction, 0); }

    this.resizeHandler = () => {
      applyUiScale();
      this.view.stage.resize(window.innerWidth, window.innerHeight);
      this.overlay.resize(window.innerWidth, window.innerHeight);
      this.minimapRenderer.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', this.resizeHandler);

    this.lastTime = performance.now();
    this.startSound();
    this.view.terrain.settleCreep(this.fogEnabled ? this.playerFaction : Faction.None);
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
    else if (this.globalPressed('menugame', 'pausegame') || (pressed.has('Escape') && this.paused && performance.now() - this.lostMouseAt > 250)) this.setPaused(!this.paused);
    this.capture?.update();

    this.handleMinimapClick();         // runs first — consumes minimap clicks
    this.cameraController?.update(
      frameTime / 1000,
      this.keymap.heldCameraKeys(this.input.state.keys),
      (x, y) => this.isCameraHudPoint(x, y),
      isTouchDevice && this.input.state.mouse.isDragging,
    );
    if (!this.replayMode) {
      this.setSimulationCommandsEnabled(!this.paused);
      this.inputProcessor.processFrame(); // processes remaining raw events into queues
      if (this.paused || this.observer) this.inputProcessor.cancelAllPending(); // paused targeting stays uncommitted
      this.applySelectionCommands();     // frame-rate: drain selectionQueue immediately
      // Double-tap control group → center camera
      const cameraRequest = this.selectionController.getCameraCenterRequest();
      if (cameraRequest.revision > this.lastSelectionCameraRevision) {
        this.lastSelectionCameraRevision = cameraRequest.revision;
        this.viewport.moveCenter(cameraRequest.x, cameraRequest.y);
      }
    }

    this.setSimulationCommandsEnabled(!this.paused);
    const clockAdvance = this.simulationClock.advance(frameTime / 1000, this.speeds[this.gameSpeedIndex], this.paused);
    if (clockAdvance.droppedTicks > 0 && !this.observer) {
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
    const canAccept = enabled && !this.observer && this.scenarioCountdown <= 0 && !this.backgroundSuspended;
    this.inputProcessor?.setSimulationCommandsEnabled(canAccept);
  }

  private acceptsOrders(): boolean { return !this.paused && this.scenarioCountdown <= 0 && !this.replayMode && !this.observer; }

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
    // Nothing but the briefing until it is over
    this.containerEl?.classList.toggle('scenario-countdown', durationSeconds > 0);
    this.setSimulationCommandsEnabled(false);
  }

  /** Drain selectionQueue and apply selection changes immediately (frame-rate). */
  private applySelectionCommands(): void {
    const cmds = this.selectionQueue.flushWithRecord(this.recorder, this.tickCount, this.gameTime);
    if (cmds.length > 0) {
      if (this.observer) this.adoptSide(cmds);
      if (cmds.some(({ type }) => type === CommandType.ControlGroupAssign || type === CommandType.ControlGroupAdd || type === CommandType.ControlGroupSteal)) soundManager.ui('group');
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
    const id = this.keymap.global(event)?.id;
    if (id === 'idleworker' || id === 'game:all-idle' || id === 'armyselect' || id === 'game:workers') mode.reset();
    switch (id) {
      case 'idleworker': this.selectIdleWorkers(false); break;
      case 'game:all-idle': this.selectIdleWorkers(true); break;
      case 'armyselect': this.selectAllCombatUnits(); break;
      case 'game:workers': this.selectAllWorkers(); break;
      case 'game:fog':
        // In a match against the computer nobody gets to look behind the fog
        if (!this.scenarioManager && !this.replayMode && !this.observer) break;
        this.fogEnabled = !this.fogEnabled;
        if (!this.replayMode) resetFogSystem();
        this.minimapRenderer.fogEnabled = this.fogEnabled;
        break;
      case 'game:faster': this.changeGameSpeed(1); break;
      case 'game:slower': this.changeGameSpeed(-1); break;
    }
  }

  /** Whether a key of one of these commands went down this frame. For the few that also work while the match is paused. */
  private globalPressed(...ids: string[]): boolean {
    const { keysJustPressed, shiftHeld, ctrlHeld, altHeld } = this.input.state;
    for (const code of keysJustPressed) {
      const id = this.keymap.global({ code, shift: shiftHeld, ctrl: ctrlHeld, alt: altHeld })?.id;
      if (id !== undefined && ids.includes(id)) return true;
    }
    return false;
  }

  private changeGameSpeed(step: number): void {
    if (!this.turboMode) this.gameSpeedIndex = Math.max(0, Math.min(this.speeds.length - 1, this.gameSpeedIndex + step));
    this.observerPanel?.showSpeed(this.gameSpeedIndex);
  }

  /** Saved views, last alert and town-hall cycling. Returns true when the key belonged to the camera. */
  private handleCameraKey(event: KeyInputEvent): boolean {
    const id = this.keymap.global(event)?.id ?? '';
    const view = /^camera(view|save)(\d)$/.exec(id);
    if (view) {
      const slot = Number(view[2]);
      if (view[1] === 'save') this.saveCameraLocation(slot);
      else {
        this.recallCameraLocation(slot);
        this.recordControl('view', slot);
      }
      return true;
    }
    switch (id) {
      case 'alertrecall':
        if (this.lastAlertTime > 0 && this.gameTime - this.lastAlertTime < 20) this.viewport.moveCenter(this.lastAlertX, this.lastAlertY);
        else this.cycleTownHalls(false);
        return true;
      case 'towncamera': this.cycleTownHalls(true); return true;
      case 'game:first-hall': this.townHallCycle = -1; this.cycleTownHalls(true); return true;
      case 'cameracenter': this.centerOnSelection(); return true;
      default: return false;
    }
  }

  private centerOnSelection(): void {
    const units = this.selectionController.getSelectedEntityIds();
    if (units.length === 0) return;
    let x = 0, y = 0;
    for (const eid of units) { x += posX[eid]; y += posY[eid]; }
    this.viewport.moveCenter(x / units.length, y / units.length);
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
    this.drillPanel = new DrillPanel(this.containerEl!, this.drill, this.keymap);
  }

  /** Achievements are for playing, not for watching a recording. */
  private award(stats: GameStatsSnapshot, outcome: Outcome): void {
    if (this.replayMode) return;
    for (const title of checkAchievements(stats, outcome)) showAchievementToast(title);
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
    this.award(this.stats.getSnapshot(this.gameTime), { won: true, grade: gradeFromScore(score, 100) });
    this.paused = true;
  }

  saveCameraLocation(slot: number): void {
    this.cameraLocations[slot] = { x: this.viewport.center.x, y: this.viewport.center.y };
    this.cameraSlots.saved(slot);
    soundManager.ui('camera');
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
      // An armed order goes to the place on the map; the button moves the camera only when there is none
      if (this.getInteractionModeController().current.kind === 'command-targeting') this.orderOnMinimap(event);
      else this.minimapPointerGestures.set(event.pointerId, { x: event.x, y: event.y });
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
      const mode = this.getInteractionModeController();
      if (mode.current.kind === 'modal') return true;
      // As on the battlefield, the right button puts an armed order or a structure away
      if (mode.current.kind === 'build-placement' || mode.current.kind === 'command-targeting') { mode.reset(); return true; }
      this.orderOnMinimap(event);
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

  private orderOnMinimap(event: PointerInputEvent): void {
    const screen = this.toViewportPoint(event.x, event.y);
    const at = this.minimapRenderer.handleRightClick(screen.x, screen.y);
    if (at) this.moveSelectedUnitsTo(at.x, at.y, event.shift);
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
        // Read from the shots, the spells in flight and the state of the ship
        case 'projectile':
        case 'warp': break;
        case 'new-owner': {
          // As in StarCraft II (SelectTransferUnit, SingleOnly) the unit takes the place of an Infestor selected alone
          const held = this.selectionController.getSelectedEntityIds();
          if (event.caster > 0 && event.faction === this.playerFaction && held.length === 1 && held[0] === event.caster) this.selectionController.replaceSelection([event.eid]);
          break;
        }
        case 'warning':
          if (event.faction === this.playerFaction) this.hear('army-attacked', event.x, event.y);
          break;
        case 'camera-shake':
          triggerCameraShake(event.amount);
          break;
        case 'drop-pod':
          soundManager.playSimulationEvent(event);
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
          this.stats.recordDeath(event, this.playerFaction);
          soundManager.playSimulationEvent(event);
          if (event.unitType === 0 && event.faction === this.playerFaction && !event.noLoss) this.hear('structure-lost', event.x, event.y);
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
      playerFaction: this.observer ? Faction.Terran : this.playerFaction,
      // A replay may be watched without the fog, but its rules still go by what the player saw
      fogEnabled: this.replayMode ? this.replayFog : this.fogEnabled,
      fogViewer: this.sight ?? undefined,
      spawnProducedUnit: (type, fac, x, y) => {
        const eid = this.spawner.spawnUnitAt(type, fac, x, y);
        if (fac === this.playerFaction) this.stats.recordUnitProduced();
        return eid;
      },
      spawnBuilding: (type, fac, col, row) => this.spawner.spawnBuilding(type as BuildingType, fac as Faction, col, row),
      spawnUnit: (type, fac, x, y) => this.spawner.spawnUnitAt(type, fac, x, y),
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
          aiSystem(this.world, dt, this.gameTime, this.map, this.resources, (type, side, col, row) => this.spawner.spawnBuilding(type, side, col, row));
        }
      },
    });
    // After production, so what has just hatched takes its egg's place
    const laid = eggsSystem(this.world, this.observer ? Faction.None : this.playerFaction);
    if (laid.length > 0) this.inputProcessor.eggsLaid(laid);
    this.flushCommandFeedback();
    this.flushSimulationEvents();
    this.ears.update(this.world, this.gameTime, this.playerFaction, this.resources[this.playerFaction].upgrades);
    this.observerPanel?.countIncome(this.resources);
    this.watchdog?.update(this.gameTime);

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
          // One under a Neural Parasite still counts for its own side
          if (homeOf(eid) === playerFac) playerAlive++;
          else if (homeOf(eid) === enemyFac) enemyAlive++;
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
        this.award(this.stats.getSnapshot(this.gameTime), { won: result.won, grade: gradeFromScore(result.score, result.maxScore) });
        // Pause the game when result shows
        this.paused = true;
      }
    }
  }

  private abilityRange(): RangePreview | null {
    const mode = this.getInteractionModeController().current;
    const preview = mode.kind === 'command-targeting' ? ABILITY_RANGES[mode.command] ?? null : null;
    // Advanced Ballistics
    return preview && mode.kind === 'command-targeting' && mode.command === 'zone' && this.resources[this.playerFaction].upgrades[UpgradeType.AdvancedBallistics] > 0
      ? { ...preview, range: preview.range + BALLISTICS_RANGE * TILE_SIZE } : preview;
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
    radarSystem(this.world, this.fogEnabled ? this.playerFaction : null);
    this.view.render(
      { world: this.world, playerFaction: this.playerFaction, time, alpha: this.interpolation, dt, fogEnabled: this.fogEnabled },
      frameTime,
      () => this.markers.render(this.world, {
        time, dt, playerFaction: this.playerFaction, hovered, showOrders: this.input.state.shiftHeld, boxed,
        range: this.abilityRange(), area: this.abilityArea(), placement: this.placementPreview(),
      }),
    );
    this.overlay.allCrews = this.observer !== null && this.observer !== undefined;
    this.overlay.render(this.world, this.view, this.input.state, this.gameTime, hovered, this.playerFaction);
  }

  private get speeds(): readonly number[] { return this.observer ? OBSERVER_SPEEDS : GAME_SPEEDS; }

  private setUpObserver(container: HTMLElement, setup: ObserverSetup): void {
    initAI(setup.terran, Faction.Terran, this.map, setup.home === Faction.Terran ? 'player' : 'enemy', setup.terranPlan);
    addAI(setup.zerg, Faction.Zerg, this.map, setup.home === Faction.Zerg ? 'player' : 'enemy', setup.zergPlan);
    document.body.dataset.observer = '1';
    this.gameSpeedIndex = 1;
    this.minimapRenderer.neutral = true;
    this.watchdog = new Watchdog(this.world, this.map);
    this.observerPanel = new ObserverPanel(container, this.world, this.watchdog, setup, {
      onSight: (sight) => {
        this.sight = sight;
        this.fogEnabled = sight !== null;
        resetFogSystem();
        if (sight !== null) { this.showSide(sight); this.minimapRenderer.viewer = sight; }
      },
      onSpeed: (index) => { this.gameSpeedIndex = index; },
      onFollow: (follow) => { this.followFights = follow; this.nextCut = 0; },
      onJump: (x, y, eid, generation) => {
        const now = ObserverPanel.at(this.world, eid, generation);
        this.viewport.moveCenter(now?.x ?? x, now?.y ?? y);
        if (!now) return;
        if (this.sight === null) this.showSide(faction[eid]);
        this.selectionController.replaceSelection([eid]);
      },
      onPause: () => this.setPaused(true),
      onMark: () => {
        const eid = this.selectionController.getSelectedEntityIds()[0] ?? 0;
        const { x, y } = eid > 0 ? { x: posX[eid], y: posY[eid] } : this.viewport.center;
        const tile = worldToTile(x, y);
        return { x, y, eid, detail: eid > 0 ? this.watchdog!.describe(eid) : `camera at ${tile.col},${tile.row}` };
      },
    });
  }

  /** The panels, markers and selection work from the point of view of one side at a time. */
  private showSide(side: number): void {
    if (side === this.playerFaction || (side !== Faction.Terran && side !== Faction.Zerg)) return;
    this.playerFaction = side;
    soundManager.hearAs(side);
    this.inputProcessor.setPlayerFaction(side);
    this.console.setOwner(side);
  }

  /** Clicking, boxing or recalling units of the other side changes the point of view. */
  private adoptSide(commands: readonly GameCommand[]): void {
    if (this.sight !== null) return;
    const other = this.playerFaction === Faction.Terran ? Faction.Zerg : Faction.Terran;
    const view = this.cameraController?.viewportForInput ?? this.viewport;
    for (const { type, sx = 0, sy = 0, sx2 = 0, sy2 = 0, data = 0 } of commands) {
      if (type === CommandType.Select || type === CommandType.DoubleClickSelect) this.showSide(faction[findEntityAt(this.world, view, sx, sy, 0, this.playerFaction) ?? 0]);
      else if (type === CommandType.BoxSelect) {
        const count = (side: Faction): number => findEntitiesInBox(this.world, view, sx, sy, sx2, sy2, side).length;
        if (count(other) > count(this.playerFaction)) this.showSide(other);
      } else if (type === CommandType.ControlGroupRecall || type === CommandType.ControlGroupRecallCenter) {
        const count = (side: Faction): number => this.selectionController.getControlGroupInfo(side)[data]?.count ?? 0;
        if (count(this.playerFaction) === 0 && count(other) > 0) this.showSide(other);
      }
    }
  }

  private observe(setup: ObserverSetup): void {
    this.observerPanel!.update(this.gameTime, this.resources);
    const { x, y } = this.viewport.center;
    if (this.followFights) {
      // Steering by hand takes the camera back
      if (this.nextCut > 0 && Math.hypot(x - this.lastCut.x, y - this.lastCut.y) > TILE_SIZE) this.observerPanel!.stopFollowing();
      else if (this.lastTime > this.nextCut) this.cutToFight();
    }
    if (this.gameEnded || this.gameTime < 2) return;
    const standing = (side: Faction): boolean => {
      if (hasConceded(side)) return false;
      for (let eid = 1; eid < this.world.nextEid; eid++) {
        if (faction[eid] === side && hpCurrent[eid] > 0 && hasComponents(this.world, eid, BUILDING) && buildingType[eid] !== BuildingType.CreepTumor) return true;
      }
      return false;
    };
    const terran = standing(Faction.Terran);
    if (terran && standing(Faction.Zerg)) return;
    this.gameEnded = true;
    const rows = [...this.watchdog!.tally()].map(([kind, times]) => `<div class="over-row"><span>${TROUBLE_TEXT[kind]}</span><b>${times}</b></div>`).join('');
    this.gameOverRenderer.announce(`${terran ? 'Terran' : 'Zerg'} wins`, `${hasConceded(terran ? Faction.Zerg : Faction.Terran) ? `${terran ? 'Zerg' : 'Terran'} left the match: \u201cgg\u201d.` : `Every ${terran ? 'Zerg' : 'Terran'} structure is down.`} Match ${setup.number}.`, `<div><h3>Confused units</h3>${rows || 'None.'}</div>`);
  }

  /** Show the place where the most damage was dealt in the last seconds. */
  private cutToFight(): void {
    this.nextCut = this.lastTime + 2500;
    let best = { x: 0, y: 0 };
    let most = 0;
    for (const at of damageEvents) {
      if (this.gameTime - at.time > 2) continue;
      let near = 0;
      for (const other of damageEvents) if (Math.hypot(other.x - at.x, other.y - at.y) < 6 * TILE_SIZE) near += other.amount;
      if (near > most) { most = near; best = at; }
    }
    const { x, y } = this.viewport.center;
    if (most > 0 && Math.hypot(best.x - x, best.y - y) > 5 * TILE_SIZE) this.viewport.moveCenter(best.x, best.y);
    this.lastCut = { x: this.viewport.center.x, y: this.viewport.center.y };
  }

  private startSound(): void {
    const own = this.playerFaction === Faction.Zerg ? [UnitType.Drone, UnitType.Zergling, UnitType.Queen] : [UnitType.SCV, UnitType.Marine];
    soundManager.startMatch(this.playerFaction, own);
  }

  private onScreen(worldX: number, worldY: number): boolean {
    const { x, y } = this.viewport.toScreen(worldX, worldY);
    return x >= 0 && y >= 0 && x <= this.viewport.screenWidth && y <= this.viewport.screenHeight;
  }

  /** News from the match: the announcer tells it, and an attack also marks the map. */
  private hear(notice: Notice, x: number, y: number): void {
    if (this.observer || this.gameEnded) return;
    if (!ATTACK_NOTICES.has(notice)) { soundManager.announce(notice); return; }
    this.lastAlertX = x;
    this.lastAlertY = y;
    this.lastAlertTime = this.gameTime;
    if (this.gameTime < this.lastUnderAttackAlert + 10) return;
    // A fight the player is looking at needs no telling
    if (this.onScreen(x, y)) return;
    const { center } = this.viewport;
    this.lastUnderAttackAlert = this.gameTime;
    this.alertRenderer.show('UNDER ATTACK', 3, this.gameTime);
    this.minimapRenderer.showAttackPing(x, y, this.gameTime);
    soundManager.announce(notice);
    const angle = Math.atan2(y - center.y, x - center.x);
    const merged = this.attackIndicators.find((one) => Math.abs(one.angle - angle) < 0.52 && this.gameTime - one.time < 5);
    if (merged) merged.time = this.gameTime;
    else if (this.attackIndicators.length < 3) this.attackIndicators.push({ angle, time: this.gameTime });
  }

  private boxedUnits(): ReadonlySet<number> {
    const m = this.input.state.mouse;
    const a = this.toViewportPoint(m.dragStartX, m.dragStartY);
    const b = this.toViewportPoint(m.x, m.y);
    return new Set(findEntitiesInBox(this.world, this.viewport, a.x, a.y, b.x, b.y, this.playerFaction));
  }

  private render(frameTime: number): void {
    const { center, scale } = this.viewport;
    soundManager.setListener(center.x, center.y, window.innerWidth / 2 / scale.x, window.innerHeight / 2 / scale.y, (x, y) => !this.fogEnabled || isTileVisible(x, y));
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
    if (!this.gameEnded) this.macro.update(this.world, res, this.gameTime);
    this.coachPanel?.update(this.gameTime);
    const macro = this.countMacro();
    this.hudRenderer.update({
      minerals: res.minerals, gas: res.gas, supplyUsed: res.supplyUsed + supplyInProduction(this.world, this.playerFaction), supplyProvided: res.supplyProvided,
      time: this.gameTime, upgrades: res.upgrades, apm: this.stats.getCurrentAPM(this.gameTime), speed: this.speeds[this.gameSpeedIndex],
      mineralIncome: this.mineralIncomeRate, gasIncome: this.gasIncomeRate, workers: macro.workers,
    });
    this.updateConsole(res, macro);
    this.modeIndicatorRenderer.update(this.modeHint());
    const menu = this.paused && this.scenarioCountdown <= 0 && !this.scenarioResult?.isVisible && !this.gameOverRenderer.isShown;
    this.pauseMenu.show(menu);
    if (menu) this.modeIndicatorRenderer.showPaused();
    if (this.globalPressed('menuhelp', 'game:help')) this.hotkeyHelp.toggle();
    this.minimapRenderer.fogEnabled = this.fogEnabled;
    this.minimapRenderer.render(this.world, this.gameTime);
    if (this.observer) this.observe(this.observer);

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

    if (this.globalPressed('game:debug')) this.debugOverlay.toggle();
    this.debugOverlay.update(this.world.nextEid - 1, 197, this.gameTime);

    const wasShown = this.gameOverRenderer.isShown;
    const snapshot = this.stats.getSnapshot(this.gameTime);
    // Skip normal game-over check in scenario mode — ScenarioManager handles win/loss
    if (!this.scenarioManager && !this.observer) {
      this.gameOverRenderer.update(this.world, this.gameTime, this.winCondition, snapshot.resourcesGathered, hasConceded(this.playerFaction === Faction.Zerg ? Faction.Terran : Faction.Zerg));
    }
    if (!wasShown && this.gameOverRenderer.isShown && !this.gameEnded && !this.observer) {
      this.gameEnded = true;
      soundManager.announce(this.gameOverRenderer.won ? 'victory' : 'defeat');
      this.gameOverRenderer.setStats(snapshot, macroReportHtml(this.macro.report(), this.playerFaction === Faction.Zerg) + controlReportHtml(this.controls, this.gameTime), getAIState().planName, answerTo(getAIState().plan));
      this.recorder.stopRecording();
      this.gameOverRenderer.setReplay(this.recorder.toJSON(), this.recorder.frameCount);

      this.award(snapshot, { won: this.gameOverRenderer.won, difficulty: this.difficulty });
    }

    // AI attack warning — jump camera to base on attack
    const aiState = getAIState();
    if (aiState.isAttacking && !this.lastAIAttacking && !this.observer && this.difficulty === Difficulty.Easy) {
      this.alertRenderer.show('Early warning on Easy: an enemy attack is on the way', 4, this.gameTime);
      soundManager.alarm();
    }
    this.lastAIAttacking = aiState.isAttacking;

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
    const controller = this.selectionController;
    this.console.update({
      world: this.world, time: this.gameTime, card: this.observer ? [] : this.inputProcessor.card(), armed: null, resources: res, sides: this.resources,
      selection: controller.getSelectedEntityIds(), subgroups: controller.getSubgroups(this.playerFaction), focus: controller.getActiveSubgroupIndex(),
      groups: controller.getControlGroupInfo(this.playerFaction), activeGroup: controller.getLastActiveGroup(),
      idleWorkers: macro.idleWorkers, idleProduction: macro.idleProduction, army: macro.army,
    });
  }

  private modeHint(): string {
    const mode = this.getInteractionModeController().current;
    switch (mode.kind) {
      case 'command-targeting': return TARGET_HINTS[mode.command];
      case 'build-placement': {
        const at = this.toWorld(this.input.state.mouse.x, this.input.state.mouse.y);
        const problem = this.problemAt(mode.buildingType, this.siteTile(mode.buildingType, at.x, at.y), this.input.state.shiftHeld);
        if (problem !== null && problem !== 'invalid-location') return `${BUILDING_DEFS[mode.buildingType]?.name ?? 'Structure'}: ${FAILURE_TEXT[problem].toLowerCase()}.`;
        if (mode.settle) return `${MOBILE_FORMS[mode.buildingType]?.air ? 'Land' : 'Root'} the ${BUILDING_DEFS[mode.buildingType]?.name ?? 'structure'}. ${MOBILE_FORMS[mode.buildingType]?.air ? 'It needs room.' : 'It needs creep.'}`;
        return `Place ${BUILDING_DEFS[mode.buildingType]?.name ?? 'structure'}. Hold Shift to line up several.`;
      }
      default: return '';
    }
  }

  /** Tile a structure would take when placed at a world point; gas works jump onto a nearby geyser. */
  private siteTile(type: number, wx: number, wy: number): { col: number; row: number } {
    const tile = siteAt(type, wx, wy);
    const isGas = type === BuildingType.Refinery || type === BuildingType.Extractor;
    return (isGas && snapToGeyser(this.map, tile.col, tile.row, GEYSER_SNAP_TILES)) || tile;
  }

  /** The map with the creep as far as the player has seen it. Whoever is sent to build on the rest finds out there. */
  private get knownGround(): MapData { return this.fogEnabled ? { ...this.map, creepMap: creepSeen } : this.map; }

  /** Sites lined up with Shift may not lie on top of each other. */
  private problemAt(type: number, tile: { col: number; row: number }, queued: boolean): SiteProblem | null {
    return siteProblem(this.knownGround, this.playerFaction, type, tile.col, tile.row)
      ?? (siteOccupant(this.world, 0, this.playerFaction, type, tile.col, tile.row, true) > 0 ? 'invalid-location' : null)
      ?? (queued && overlapsPlannedSite(this.world, this.playerFaction, type, tile.col, tile.row) ? 'invalid-location' : null);
  }

  private placementPreview(): PlacementPreview | null {
    const mode = this.getInteractionModeController().current;
    if (mode.kind !== 'build-placement') return null;
    const type = mode.buildingType;
    const def = BUILDING_DEFS[type];
    if (!def) return null;
    const at = this.toWorld(this.input.state.mouse.x, this.input.state.mouse.y);
    const tile = this.siteTile(type, at.x, at.y);
    const { x, y } = siteCentre(type, tile.col, tile.row);
    const valid = this.problemAt(type, tile, this.input.state.shiftHeld) === null;
    const left = tile.col - (def.tileWidth >> 1);
    const top = tile.row - (def.tileHeight >> 1);
    // Where only a part of the ground will not do, the preview shows which
    const blocked = (c: number, r: number): boolean => !valid && !isGasBuilding(type) && tileProblem(this.knownGround, this.playerFaction, type, left + c, top + r) !== null;
    return { type, x, y, valid, blocked, addon: addonProblem(this.map, tile.col, tile.row) === null || waitingAddon(this.world, this.playerFaction, tile.col, tile.row) > 0, faction: this.playerFaction };
  }

  /** Keep camera movement responsive while a minimap pointer remains held. */
  private handleMinimapClick(): void {
    const m = this.input.state.mouse;
    // A button that gave an order, or that went down on the battlefield, leaves the camera alone
    if (!this.replayMode && this.minimapPointerGestures.size === 0) return;
    const screen = this.toViewportPoint(m.x, m.y);
    this.minimapRenderer.handleDrag(screen.x, screen.y, m.leftDown);
  }

  private hasIdleProduction(eid: number): boolean {
    if (!hasComponents(this.world, eid, BUILDING) || buildState[eid] !== BuildState.Complete || adrift(eid) || queuedCount(eid) > 0) return false;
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
    return inArmy(unitType[eid]);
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
    if (this.cameraController) this.gestures.dragSpeed = this.cameraController.settings.dragSpeed;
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

  /** Ground that will not do for an ability, in StarCraft II's words. */
  private wrongPlace(target: CommandTarget, wx: number, wy: number): string | null {
    const { col, row } = worldToTile(wx, wy);
    const { cols, rows, walkable, creepMap } = this.knownGround;
    if (col < 0 || row < 0 || col >= cols || row >= rows) return 'Must target visible location';
    const at = row * cols + col;
    if (target === 'tumor') return creepMap[at] === 0 ? 'Must place on Creep' : this.problemAt(BuildingType.CreepTumor, { col, row }, false) === null ? null : 'Unsuitable placement location';
    if (target === 'unload') return dropPoint(this.map, wx, wy) ? null : "Can't unload units there";
    if (target === 'autoTurret') return walkable[at] === 1 ? null : 'Unsuitable placement location';
    if (target === 'mule') return !this.fogEnabled || isTileVisible(wx, wy) ? null : 'Must target visible ground or minerals';
    return null;
  }

  private onSimulationAdmission(admission: CommandAdmission | undefined, command: GameCommand): void {
    if (admission?.status !== 'rejected') this.answer(command);
    if (!admission) return;
    if (admission.status === 'rejected') {
      // An order to nobody is nothing to complain about
      if (ECONOMY_COMMANDS.has(command.type)) this.showCommandFailure(admission.reason);
      return;
    }
    this.pendingCommands.set(admission.envelope.token, command.type);
  }

  /** One of the units given an order says so. */
  private answer({ type, units }: GameCommand): void {
    if (type === CommandType.SetRally || type === CommandType.Stop || type === CommandType.HoldPosition) { soundManager.ui('order'); return; }
    if (ECONOMY_COMMANDS.has(type) && type !== CommandType.BuildPlace) return;
    const speaker = units?.find((eid) => unitType[eid] > 0 && hpCurrent[eid] > 0);
    if (speaker) soundManager.ordered(unitType[speaker], ORDER_LINES[type] ?? 'ability');
  }

  private flushCommandFeedback(): void {
    for (const result of this.simulation?.lastCommandResults ?? []) {
      const type = this.pendingCommands.get(result.token);
      if (type === undefined) continue;
      // The rules say why an order came to nothing; that its unit died in the meantime matters only where something was to be bought
      const reason = result.status === 'rejected'
        ? ECONOMY_COMMANDS.has(type) ? result.reason : undefined
        : result.effect?.status === 'rejected' ? result.effect.reason : undefined;
      if (reason) this.showCommandFailure(reason);
      else if (type === CommandType.BuildPlace && result.status === 'dispatched') soundManager.ui('place');
      this.pendingCommands.delete(result.token);
    }
  }

  /** Say why an order did nothing. */
  private showCommandFailure(reason: string, detail?: string): void {
    this.alertRenderer?.warn(detail ?? FAILURE_TEXT[reason] ?? 'Order rejected', this.gameTime);
    soundManager.refused(reason);
  }

  destroy(): void {
    this.pendingCommands.clear();
    this.forgetCameraOptions?.();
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
    this.capture?.destroy();
    this.overlay?.destroy();
    this.minimapRenderer?.destroy();
    this.console?.destroy();
    this.view?.dispose();
  }
}
