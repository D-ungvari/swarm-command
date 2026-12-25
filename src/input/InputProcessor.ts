import { takesMoves } from '../systems/MobileStructures';
import { chordOf, type KeyPress } from './KeyChord';
import { getKeymap, type Keymap } from './Keymap';
import { rooted } from '../systems/SpecialistSystem';
import { ANTI_ARMOR, AUTO_TURRET, INTERFERENCE, LOCUST } from '../constants';
import { CREEP_TUMOR_COST, CREEP_TUMOR_RANGE, TILE_SIZE } from '../constants';
import { hasCastOrder } from '../systems/CastOrders';
import { isTumor, tumorReady } from '../systems/CreepTumorSystem';
import { canBoard } from '../systems/CargoSystem';
import { waitingBuilds } from '../systems/Construction';
import { type World, hasComponents, entityRef, resolveEntityRef, type EntityRef } from '../ecs/world';
import {
  abilityReadyAt, atkLastTime, BUILDING, buildingType, cargoCapacity, cargoCount, commandMode, energy, faction, isAir, plannedBuilding, posX, posY, resourceType, selected, unitType, WORKER, buildState,
} from '../ecs/components';
import type { PlayerResources } from '../types';
import { buttonFor, commandCard, type CardButton, type CardPage } from './CommandCard';
import { findEntityAt } from '../systems/SelectionSystem';
import { getSelectionController } from './SelectionController';
import { subgroupsOf } from './Subgroups';
import { InputManager, type InputState } from './InputManager';
import type { KeyInputEvent, PointerInputEvent } from './InputEvents';
import { CommandType, type GameCommand, GameCommandQueue } from './CommandQueue';
import type { CommandAdmission } from '../simulation/Commands';
import {
  BLINDING_CLOUD_COST, FUNGAL_COST, CommandMode, EMP_ENERGY_COST, Faction, INJECT_LARVA_COST, NEURAL_PARASITE_COST, PARASITIC_BOMB_COST,
  SNIPE_ENERGY_COST, TRANSFUSE_ENERGY_COST, UnitType, BuildingType, BuildState, ORBITAL_CALL_COST,
} from '../constants';
import type { CameraView } from './CameraView';
import { InteractionModeController, type CommandTarget } from './InteractionMode';

const GROUP_DOUBLE_TAP_MS = 400;

interface DoubleClickTarget {
  entity: EntityRef;
  /** Unit type, or 1000 + building type. */
  unitType: number;
}

const TARGET_COMMANDS: Record<CommandTarget, CommandType> = {
  attackMove: CommandType.AttackMove,
  patrol: CommandType.Patrol,
  corrosiveBile: CommandType.CorrosiveBile,
  fungal: CommandType.FungalGrowth,
  snipe: CommandType.Snipe,
  yamato: CommandType.Yamato,
  abduct: CommandType.Abduct,
  transfuse: CommandType.Transfuse,
  lockOn: CommandType.LockOn,
  causticSpray: CommandType.CausticSpray,
  blindingCloud: CommandType.BlindingCloud,
  parasiticBomb: CommandType.ParasiticBomb,
  emp: CommandType.EMP,
  kd8Charge: CommandType.KD8Charge,
  neuralParasite: CommandType.NeuralParasite,
  tacticalJump: CommandType.TacticalJump,
  mule: CommandType.CalldownMule,
  scan: CommandType.ScannerSweep,
  extraSupplies: CommandType.ExtraSupplies,
  move: CommandType.Move,
  gather: CommandType.Move,
  rally: CommandType.Move,
  consume: CommandType.ViperConsume,
  load: CommandType.LoadTransport,
  inject: CommandType.InjectLarva,
  tumor: CommandType.PlantTumor,
  locusts: CommandType.SpawnLocusts,
  zone: CommandType.DefenderZone,
  autoTurret: CommandType.AutoTurret,
  matrix: CommandType.InterferenceMatrix,
  antiArmor: CommandType.AntiArmorMissile,
};

/** Spells one unit casts per click, whoever is closest with enough energy. */
interface CasterNeed { unit?: UnitType; structure?: BuildingType; energy: number; able?: (eid: number) => boolean }
const SMART_CAST: Partial<Record<CommandTarget, CasterNeed>> = {
  mule: { structure: BuildingType.OrbitalCommand, energy: ORBITAL_CALL_COST },
  scan: { structure: BuildingType.OrbitalCommand, energy: ORBITAL_CALL_COST },
  extraSupplies: { structure: BuildingType.OrbitalCommand, energy: ORBITAL_CALL_COST },
  snipe: { unit: UnitType.Ghost, energy: SNIPE_ENERGY_COST },
  emp: { unit: UnitType.Ghost, energy: EMP_ENERGY_COST },
  yamato: { unit: UnitType.Battlecruiser, energy: 0 },
  tacticalJump: { unit: UnitType.Battlecruiser, energy: 0 },
  lockOn: { unit: UnitType.Cyclone, energy: 0 },
  kd8Charge: { unit: UnitType.Reaper, energy: 0 },
  corrosiveBile: { unit: UnitType.Ravager, energy: 0 },
  transfuse: { unit: UnitType.Queen, energy: TRANSFUSE_ENERGY_COST },
  inject: { unit: UnitType.Queen, energy: INJECT_LARVA_COST },
  fungal: { unit: UnitType.Infestor, energy: FUNGAL_COST },
  zone: { unit: UnitType.Liberator, energy: 0, able: (eid) => !rooted(eid) },
  autoTurret: { unit: UnitType.Raven, energy: AUTO_TURRET.energy },
  matrix: { unit: UnitType.Raven, energy: INTERFERENCE.energy },
  antiArmor: { unit: UnitType.Raven, energy: ANTI_ARMOR.energy },
  neuralParasite: { unit: UnitType.Infestor, energy: NEURAL_PARASITE_COST },
  abduct: { unit: UnitType.Viper, energy: 75 },
  blindingCloud: { unit: UnitType.Viper, energy: BLINDING_CLOUD_COST },
  parasiticBomb: { unit: UnitType.Viper, energy: PARASITIC_BOMB_COST },
  consume: { unit: UnitType.Viper, energy: 0 },
};

export type Refusal = 'insufficient-minerals' | 'insufficient-gas' | 'insufficient-energy' | 'on-cooldown' | 'no-worker' | 'missing-prerequisite' | 'invalid-target' | 'invalid-location';

export interface CardSettings {
  resources?: PlayerResources;
  allowBuilding?: boolean;
  allowProduction?: boolean;
  gameTime?: number;
}

export class InputProcessor {
  private readonly pointerGestures = new Map<string, { x: number; y: number; source: 'mouse' | 'touch'; target: DoubleClickTarget | null }>();
  private readonly mode: InteractionModeController;
  private lastRecalledGroup = -1;
  private lastRecalledTime = 0;
  private pendingDoubleClick = false;
  private pendingDoubleClickPointerId: string | null = null;
  private lastCompletedClickTarget: DoubleClickTarget | null = null;
  private acceptSimulationCommands = true;
  private lastCommandAdmission: CommandAdmission | null = null;

  keymap: Keymap = getKeymap();
  /** A card button was pressed from the keyboard. */
  onHotkey?: (button: CardButton) => void;
  /** A control group was recalled from the keyboard; `centred` on the second tap. */
  onGroupKey?: (centred: boolean, group: number) => void;

  constructor(
    private input: InputManager,
    public readonly selectionQueue: GameCommandQueue,
    public readonly simulationQueue: GameCommandQueue,
    private viewport: CameraView,
    private world: World,
    private playerFaction: Faction = Faction.Terran,
    private readonly applySelectionCommands: () => void = () => {},
    private readonly handleOrderedKeyEvent: (event: KeyInputEvent) => void = () => {},
    private readonly handleOrderedPointerEvent: (event: PointerInputEvent) => boolean = () => false,
    private readonly getCommandableSelection?: () => readonly number[],
    interactionMode?: InteractionModeController,
    private readonly onSimulationAdmission?: (admission: CommandAdmission | undefined, command: GameCommand) => void,
  ) {
    this.mode = interactionMode ?? new InteractionModeController();
  }


  get interactionMode(): InteractionModeController { return this.mode; }

  setPlayerFaction(f: Faction): void { this.playerFaction = f; }

  /** What the player may do right now; supplies costs and scenario limits to the command card. */
  cardSettings: () => CardSettings = () => ({});
  /** An order that could not even be started, with the reason and any detail for the player. */
  onRefused?: (reason: Refusal, detail?: string) => void;
  /** Whether a structure fits at a world point. A bad spot is refused without leaving placement. */
  canPlaceAt: (type: number, wx: number, wy: number, queued?: boolean) => boolean = () => true;
  /** Middle of the site a structure would take when placed at a point. */
  siteAt: (type: number, wx: number, wy: number) => { x: number; y: number } = (_type, x, y) => ({ x, y });

  /** Cancel all pending ability modes */
  cancelAllPending(): void {
    this.mode.cancelTargeting();
  }

  /** Clear input gestures that cannot safely survive a pause or browser-tab transition. */
  resetTransientInput(): void {
    this.cancelAllPending();
    this.pointerGestures.clear();
    this.clearDoubleClickSequence();
    this.lastRecalledGroup = -1;
    this.lastRecalledTime = 0;
  }

  /** Stop an in-progress gesture after a UI or minimap claims its pointer. */
  cancelPointerGesture(pointerId: string | undefined): void {
    if (!pointerId) return;
    this.pointerGestures.delete(pointerId);
    this.clearDoubleClickSequence(pointerId);
  }

  get lastAdmission(): CommandAdmission | null {
    return this.lastCommandAdmission;
  }

  pushSimulation(cmd: GameCommand): CommandAdmission | undefined {
    this.lastCommandAdmission = null;
    if (!this.acceptSimulationCommands) {
      this.onSimulationAdmission?.(undefined, cmd);
      return undefined;
    }
    const admission = this.simulationQueue.push(cmd, {
      issuer: 1,
      source: 'human',
      playerFaction: this.playerFaction,
    });
    if (admission) this.lastCommandAdmission = admission;
    this.onSimulationAdmission?.(admission, cmd);
    return admission;
  }

  /** Issue the same canonical right-click or active targeting order from the minimap. */
  pushMinimapCommand(wx: number, wy: number, shiftHeld = false): CommandAdmission | undefined {
    const active = this.mode.current;
    if (active.kind === 'modal' || active.kind === 'build-placement') return undefined;
    if (active.kind === 'command-targeting') {
      const admission = this.orderAt(active.command, { x: wx, y: wy }, 0, shiftHeld);
      if (!shiftHeld) this.cancelAllPending();
      return admission;
    }
    return this.pushSimulation({ type: CommandType.Move, wx, wy, units: this.snapshotSelection(), ...(shiftHeld ? { shiftHeld: true } : {}) });
  }

  setSimulationCommandsEnabled(enabled: boolean): void { this.acceptSimulationCommands = enabled; }

  /** Call once per frame, after InputManager.update(), before the tick loop. */
  processFrame(): void {
    const frameState = this.input.state;
    const events = this.input.rawEvents;
    // Compatibility for older test/input adapters; the browser InputManager always supplies ordered events.
    if (!events) {
      for (const code of frameState.keysJustPressed) this.processKey({ code, shift: frameState.shiftHeld, ctrl: frameState.ctrlHeld, alt: frameState.altHeld }, performance.now(), false);
    }
    for (const event of [...(events ?? [])]) {
      const modeBeforeEvent = this.mode.current;
      const state: InputState = {
        ...frameState,
        shiftHeld: event.shift,
        ctrlHeld: event.ctrl,
        altHeld: event.alt,
        keysJustPressed: event.kind === 'key' ? new Set([event.code]) : new Set(),
      };
      if (event.kind === 'key') {
        const used = this.mode.current.kind !== 'modal' && this.processKey(event, event.time, event.repeat);
        if (!event.repeat && !used) this.handleOrderedKeyEvent(event);
      } else {
        const routed = this.handleOrderedPointerEvent(event);
        if (routed) {
          this.pointerGestures.delete(event.pointerId);
          this.clearDoubleClickSequence(event.pointerId);
        } else if (this.mode.current.kind !== 'modal') {
          this.processPointerEvent(event, state);
        }
      }
      if (this.mode.current !== modeBeforeEvent) {
        // A press belongs to the mode that received its down edge. Never reinterpret
        // its eventual release after keyboard, UI, or pointer handling changes that mode.
        this.pointerGestures.clear();
        this.clearDoubleClickSequence();
      }
      // Selection is state for later events, so apply it at its exact place in the stream.
      if (this.selectionQueue.length > 0) this.applySelectionCommands();
    }
    this.input.clearPendingEvents();
  }

  /** Subgroups of the current selection with the focused one first. */
  private focusedSubgroups(): ReturnType<typeof subgroupsOf> {
    const groups = subgroupsOf(this.world, this.snapshotSelection());
    if (groups.length < 2) return groups;
    const focus = getSelectionController(this.world).getActiveSubgroupIndex() % groups.length;
    return [groups[focus], ...groups.slice(0, focus), ...groups.slice(focus + 1)];
  }

  private get page(): CardPage {
    const mode = this.mode.current;
    if (mode.kind === 'build-menu') return mode.page;
    if (mode.kind === 'larva') return 'larva';
    return mode.kind === 'command-targeting' || mode.kind === 'build-placement' ? 'targeting' : 'main';
  }

  /** The command card for the current selection and mode. Hotkeys and on-screen buttons share it. */
  card(page: CardPage = this.page): CardButton[] {
    const settings = this.cardSettings();
    return commandCard({ world: this.world, owner: this.playerFaction, page, groups: this.focusedSubgroups(), keymap: this.keymap, ...settings });
  }

  /** Run a card button, from its hotkey or from a click. */
  press(button: CardButton, shiftHeld = false): void {
    if (button.locked) { this.onRefused?.('missing-prerequisite', button.locked); return; }
    const { resources } = this.cardSettings();
    if (resources && resources.minerals < (button.minerals ?? 0)) { this.onRefused?.('insufficient-minerals'); return; }
    if (resources && resources.gas < (button.gas ?? 0)) { this.onRefused?.('insufficient-gas'); return; }
    const { action } = button;
    switch (action.kind) {
      case 'cancel': this.mode.reset(); break;
      case 'page':
        if (action.page === 'larva') this.mode.enterLarva(); else this.mode.enterBuildMenu(action.page);
        break;
      case 'place': this.mode.enterBuildPlacement(action.building); break;
      case 'settle': this.mode.enterBuildPlacement(action.building, true); break;
      case 'target': this.mode.setTargeting(action.target, true); break;
      case 'command':
        // Hatching stays on the larva card so eggs can be laid in bulk
        if (this.mode.current.kind !== 'larva') this.mode.reset();
        this.pushSimulation({
          type: action.command, units: [...action.actors], ...(action.data !== undefined ? { data: action.data } : {}), ...(shiftHeld ? { shiftHeld: true } : {}),
        });
    }
  }

  /** Returns true when the press belonged to the command card, a control group or the cursor. */
  private processKey(press: KeyPress, time: number, repeat: boolean): boolean {
    const hit = this.cardButton(press);
    let key = this.keymap.global(press);
    // A key the player's profile puts on the card beats a default of the game
    if (hit?.button.custom && key && !key.custom) key = null;
    if (key?.id === 'targetchoose' && this.chooseTarget(press.shift)) return true;
    if (repeat) {
      if (hit && (hit.button.repeat || this.keymap.global(press)?.id === 'targetchoose')) this.pressKey(hit, press);
      return hit !== null;
    }
    if (key && this.runGlobal(key.id, press, time)) return true;
    // A key of the game itself: Game handles it
    if (key && !['targetchoose', 'targetcancel'].includes(key.id)) return false;
    if (hit) { this.pressKey(hit, press); return true; }
    if (press.code === 'Escape' || key?.id === 'targetcancel') this.mode.reset();
    return false;
  }

  private pressKey(hit: { button: CardButton; exact: boolean }, press: KeyPress): void {
    this.onHotkey?.(hit.button);
    // Shift that is part of the hotkey itself does not queue the order
    this.press(hit.button, press.shift && !(hit.exact && hit.button.custom === true && chordOf(press).includes('Shift+')));
  }

  /** With an order armed the other commands still answer, so a mistyped key costs nothing. */
  private cardButton(press: KeyPress): { button: CardButton; exact: boolean } | null {
    return buttonFor(this.card(), press) ?? (this.mode.current.kind === 'command-targeting' ? buttonFor(this.card('main'), press) : null);
  }

  /** Use a key as the left button to place an armed order. Held down, it repeats, which is how players fire in quick succession. */
  private chooseTarget(shift: boolean): boolean {
    const { x, y } = this.input.state.mouse;
    const click: PointerInputEvent = { kind: 'pointer', type: 'leftdown', source: 'mouse', pointerId: 'key', x, y, time: performance.now(), sequence: 0, shift, ctrl: false, alt: false, repeat: false };
    if (this.mode.current.kind === 'command-targeting') this.issueTargetedOrder(click, shift);
    else if (this.mode.current.kind === 'build-placement') this.placeStructure(click, shift);
    else return false;
    return true;
  }

  private runGlobal(id: string, press: KeyPress, time: number): boolean {
    const group = /^controlgroup(recall|assign|append|assignandsteal|appendandsteal)(\d)$/.exec(id);
    if (group) {
      const data = Number(group[2]);
      switch (group[1]) {
        case 'assign': this.selectionQueue.push({ type: CommandType.ControlGroupAssign, data }); break;
        case 'append': this.selectionQueue.push({ type: CommandType.ControlGroupAdd, data }); break;
        case 'assignandsteal': this.selectionQueue.push({ type: CommandType.ControlGroupSteal, data }); break;
        case 'appendandsteal': this.selectionQueue.push({ type: CommandType.ControlGroupSteal, data, shiftHeld: true }); break;
        default: {
          const doubleTap = this.lastRecalledGroup === data && time - this.lastRecalledTime < GROUP_DOUBLE_TAP_MS;
          this.selectionQueue.push({ type: doubleTap ? CommandType.ControlGroupRecallCenter : CommandType.ControlGroupRecall, data });
          this.onGroupKey?.(doubleTap, data);
          this.lastRecalledGroup = data;
          this.lastRecalledTime = time;
          // The armed order belonged to the old selection
          this.mode.reset();
        }
      }
      return true;
    }
    switch (id) {
      case 'subgroupnext': case 'subgroupprev':
        this.mode.reset();
        this.selectionQueue.push({ type: CommandType.CycleSubgroup, data: id === 'subgroupprev' ? -1 : 1 });
        return true;
      case 'game:cancel': this.pushSimulation({ type: CommandType.Cancel, units: this.snapshotSelection() }); return true;
      case 'smartcommand': {
        const { x, y } = this.input.state.mouse;
        const click: PointerInputEvent = { kind: 'pointer', type: 'rightdown', source: 'mouse', pointerId: 'key', x, y, time, sequence: 0, shift: press.shift, ctrl: press.ctrl, alt: press.alt, repeat: false };
        this.processPointerEvent(click, { ...this.input.state, shiftHeld: press.shift, ctrlHeld: press.ctrl, altHeld: press.alt });
        return true;
      }
      default: return false;
    }
  }

  /**
   * World point for an order. Snaps to the unit or object drawn under the cursor, because a tall
   * model or a flyer covers ground well behind its feet.
   */
  private orderPoint(screenX: number, screenY: number, ownUnits = false): { x: number; y: number; eid: number } {
    const eid = this.viewport.pickEntity?.(screenX, screenY, 4, (candidate) =>
      ownUnits || faction[candidate] !== this.playerFaction || resourceType[candidate] > 0 || buildingType[candidate] > 0
      || cargoCapacity[candidate] > 0 || isAir[candidate] === 1) ?? 0;
    return eid > 0 ? { x: posX[eid], y: posY[eid], eid } : { ...this.viewport.toWorld(screenX, screenY), eid: 0 };
  }

  private issueTargetedOrder(evt: PointerInputEvent, shiftHeld: boolean): void {
    const mode = this.mode.current;
    if (mode.kind !== 'command-targeting') return;
    const at = this.orderPoint(evt.x, evt.y, mode.command === 'transfuse' || mode.command === 'load');
    this.orderAt(mode.command, at, at.eid, shiftHeld);
    // Shift keeps the cursor armed so orders can be chained
    if (!shiftHeld) this.cancelAllPending();
    this.lastCompletedClickTarget = null;
  }

  private orderAt(target: CommandTarget, at: { x: number; y: number }, eid: number, shiftHeld: boolean): CommandAdmission | undefined {
    let units = this.snapshotSelection();
    const queued = shiftHeld ? { shiftHeld: true } : {};
    if (target === 'load') {
      const transport = units.find((unit) => cargoCapacity[unit] > cargoCount[unit]);
      if (transport === undefined || eid <= 0 || faction[eid] !== this.playerFaction || buildingType[eid] > 0 || isAir[eid] === 1) { this.onRefused?.('invalid-target'); return undefined; }
      return this.pushSimulation({ type: CommandType.LoadTransport, units: [transport], data: eid });
    }
    if (target === 'gather') units = units.filter((unit) => hasComponents(this.world, unit, WORKER));
    if (target === 'rally') units = units.filter((unit) => hasComponents(this.world, unit, BUILDING));
    if (target === 'tumor') {
      const caster = this.pickTumorSource(units, at);
      return caster === 0 ? undefined : this.pushSimulation({ type: CommandType.PlantTumor, wx: at.x, wy: at.y, units: [caster], ...queued });
    }
    // Every Swarm Host answers at once, as in SC2
    if (target === 'locusts') {
      const now = this.cardSettings().gameTime ?? 0;
      const ready = units.filter((unit) => unitType[unit] === UnitType.SwarmHost && (atkLastTime[unit] === 0 || now - atkLastTime[unit] >= LOCUST.cooldown));
      if (ready.length === 0) { this.onRefused?.('on-cooldown'); return undefined; }
      return this.pushSimulation({ type: CommandType.SpawnLocusts, wx: at.x, wy: at.y, units: ready });
    }
    const cast = SMART_CAST[target];
    if (cast) {
      const caster = this.pickCaster(units, target, cast, at);
      if (caster === 0) return undefined;
      units = [caster];
    }
    return this.pushSimulation({ type: TARGET_COMMANDS[target], wx: at.x, wy: at.y, units, ...queued });
  }

  /** The closest ready tumor that reaches the spot, or the closest Queen with the energy. */
  private pickTumorSource(units: readonly number[], at: { x: number; y: number }): number {
    const now = this.cardSettings().gameTime ?? 0;
    let best = 0;
    let bestDistance = Infinity;
    let refusal: Refusal = 'invalid-target';
    for (const eid of units) {
      const tumor = isTumor(eid);
      if (!tumor && unitType[eid] !== UnitType.Queen) continue;
      if (tumor ? !tumorReady(eid, now) : energy[eid] < CREEP_TUMOR_COST) { refusal = tumor ? 'on-cooldown' : 'insufficient-energy'; continue; }
      const distance = Math.hypot(posX[eid] - at.x, posY[eid] - at.y);
      if (tumor && distance > (CREEP_TUMOR_RANGE + 0.5) * TILE_SIZE) { refusal = 'invalid-location'; continue; }
      if (distance < bestDistance) { best = eid; bestDistance = distance; }
    }
    if (best === 0) this.onRefused?.(refusal);
    return best;
  }

  /** Nearest unit able to cast, so one click never spends the whole group's energy. */
  private pickCaster(units: readonly number[], target: CommandTarget, cast: CasterNeed, at: { x: number; y: number }): number {
    const now = this.cardSettings().gameTime;
    let best = 0;
    let bestDistance = Infinity;
    let refusal: Refusal | null = null;
    for (const eid of units) {
      if (cast.structure !== undefined ? buildingType[eid] !== cast.structure || buildState[eid] !== BuildState.Complete : unitType[eid] !== cast.unit) continue;
      if (cast.able && !cast.able(eid)) continue;
      if (energy[eid] < cast.energy) { refusal = 'insufficient-energy'; continue; }
      if (now !== undefined && abilityReadyAt[eid] > now) { refusal ??= 'on-cooldown'; continue; }
      // Calls from orbit reach everywhere, so spend from the fullest
      const distance = cast.structure !== undefined ? -energy[eid] : (posX[eid] - at.x) ** 2 + (posY[eid] - at.y) ** 2;
      // Two quick clicks send two casters, not the same one twice
      const cost = hasCastOrder(this.world, eid) ? distance + 1e12 : distance;
      if (cost < bestDistance) { bestDistance = cost; best = eid; }
    }
    if (best === 0 && refusal) this.onRefused?.(refusal);
    return best;
  }

  /** Put down the structure on the cursor. Shift keeps it there for the next one. */
  private placeStructure(evt: PointerInputEvent, shiftHeld: boolean): void {
    const mode = this.mode.current;
    if (mode.kind !== 'build-placement') return;
    const cursor = this.viewport.toWorld(evt.x, evt.y);
    const at = this.siteAt(mode.buildingType, cursor.x, cursor.y);
    if (mode.settle) {
      const units = this.snapshotSelection().filter((eid) => takesMoves(eid) && buildingType[eid] === mode.buildingType);
      if (units.length === 0) { this.mode.reset(); return; }
      if (!this.canPlaceAt(mode.buildingType, at.x, at.y)) { this.onRefused?.('invalid-location'); return; }
      this.pushSimulation({ type: CommandType.Settle, data: mode.buildingType, wx: at.x, wy: at.y, units, ...(shiftHeld ? { shiftHeld: true } : {}) });
      if (!shiftHeld) this.mode.reset();
      this.lastCompletedClickTarget = null;
      return;
    }
    const workers = this.snapshotSelection().filter((eid) => hasComponents(this.world, eid, WORKER) && unitType[eid] !== UnitType.MULE)
      // A Drone becomes the structure it was sent to put up, so it takes no second job
      .filter((eid) => !shiftHeld || unitType[eid] !== UnitType.Drone || commandMode[eid] !== CommandMode.Build);
    // Prefer the worker with the least lined up, then the closest one
    const jobs = (eid: number): number => (commandMode[eid] === CommandMode.Build ? Math.max(1, waitingBuilds(this.world, eid) + (plannedBuilding[eid] > 0 ? 0 : 1)) : 0);
    const score = (eid: number): number => jobs(eid) * 1e12 + (posX[eid] - at.x) ** 2 + (posY[eid] - at.y) ** 2;
    const worker = workers.reduce((best, eid) => (best === 0 || score(eid) < score(best) ? eid : best), 0);
    if (worker === 0) { this.onRefused?.('no-worker'); this.mode.reset(); return; }
    if (!this.canPlaceAt(mode.buildingType, at.x, at.y, shiftHeld)) { this.onRefused?.('invalid-location'); return; }
    this.pushSimulation({ type: CommandType.BuildPlace, data: mode.buildingType, wx: at.x, wy: at.y, units: [worker], ...(shiftHeld ? { shiftHeld: true } : {}) });
    if (!shiftHeld) this.mode.reset();
    this.lastCompletedClickTarget = null;
  }

  private processPointerEvent(evt: PointerInputEvent, state: InputState): void {
    if (evt.type === 'leftdown') {
      // Orders go out on the press; waiting for the release feels late. A finger may still turn into a pan.
      if (evt.source === 'mouse' && this.mode.current.kind === 'command-targeting') { this.issueTargetedOrder(evt, state.shiftHeld); return; }
      if (evt.source === 'mouse' && this.mode.current.kind === 'build-placement') { this.placeStructure(evt, state.shiftHeld); return; }
      this.pointerGestures.set(evt.pointerId, {
        x: evt.x,
        y: evt.y,
        source: evt.source,
        target: this.findDoubleClickTarget(evt.x, evt.y),
      });
      if (evt.isDouble) {
        this.pendingDoubleClick = true;
        this.pendingDoubleClickPointerId = evt.pointerId;
      }
    } else if (evt.type === 'leftup') {
        const gesture = this.pointerGestures.get(evt.pointerId);
        if (!gesture) return;
        this.pointerGestures.delete(evt.pointerId);
        const doubleClickSignal = this.pendingDoubleClick && this.pendingDoubleClickPointerId === evt.pointerId;
        const isDouble = doubleClickSignal && this.sameTarget(gesture.target, this.lastCompletedClickTarget);
        if (this.pendingDoubleClickPointerId === evt.pointerId) {
          this.pendingDoubleClick = false;
          this.pendingDoubleClickPointerId = null;
        }
        const dragStartX = gesture.x;
        const dragStartY = gesture.y;
        const dx = evt.x - dragStartX;
        const dy = evt.y - dragStartY;
        const isDrag = dx * dx + dy * dy > 100; // 10px threshold
        // A click elsewhere closes an open build or larva page
        if (this.mode.current.kind === 'build-menu' || this.mode.current.kind === 'larva') this.mode.reset();

        if (isDrag && gesture.source !== 'touch') {
          // Box select — coordinates stay in screen space; SelectionSystem converts
          // Suppressed on touch: single-finger drag pans the viewport instead
          this.selectionQueue.push({
            type: CommandType.BoxSelect,
            sx: dragStartX, sy: dragStartY,
            sx2: evt.x,    sy2: evt.y,
            shiftHeld: state.shiftHeld,
          });
          this.lastCompletedClickTarget = null;
        } else if (isDrag && gesture.source === 'touch') {
          // Touch drag = pan (handled by viewport). No-op here.
          this.lastCompletedClickTarget = null;
        } else if (this.mode.current.kind === 'command-targeting') {
          this.issueTargetedOrder(evt, state.shiftHeld);
        } else if (this.mode.current.kind === 'build-placement') {
          this.placeStructure(evt, state.shiftHeld);
        } else {
          // Single click — select (isDouble is on leftdown, not leftup)
          const type: CommandType = isDouble
            ? CommandType.DoubleClickSelect
            : CommandType.Select;
          this.selectionQueue.push({
            type,
            sx: evt.x, sy: evt.y,
            shiftHeld: state.shiftHeld,
            data: (state.ctrlHeld && type === CommandType.Select) ? 1 : undefined,
          });
          this.lastCompletedClickTarget = gesture.target;
        }
    } else if (evt.type === 'cancel') {
      this.pointerGestures.delete(evt.pointerId);
      this.lastCompletedClickTarget = null;
      if (this.pendingDoubleClickPointerId === evt.pointerId) {
        this.pendingDoubleClick = false;
        this.pendingDoubleClickPointerId = null;
      }
      this.cancelAllPending();
    } else if (evt.type === 'rightdown') {
        if (this.mode.current.kind === 'command-targeting' || this.mode.current.kind === 'build-placement') {
          this.mode.reset();
          this.lastCompletedClickTarget = null;
          return;
        }
        // Right-click: issue move/attack/gather command
        // CommandSystem reclassifies based on what's at wx/wy
        const worldPos = this.orderPoint(evt.x, evt.y);
        const passengers = cargoCapacity[worldPos.eid] > 0 && faction[worldPos.eid] === this.playerFaction
          ? this.snapshotSelection().filter((eid) => canBoard(this.world, worldPos.eid, eid)) : [];
        if (passengers.length > 0) {
          for (const eid of passengers) this.pushSimulation({ type: CommandType.LoadTransport, units: [worldPos.eid], data: eid });
          return;
        }
        this.pushSimulation({
          type: CommandType.Move,
          wx: worldPos.x, wy: worldPos.y,
          units: this.snapshotSelection(),
          shiftHeld: state.shiftHeld,
        });
        if (this.mode.current.kind === 'build-menu') this.mode.reset();
        this.lastCompletedClickTarget = null;
      }
  }

  private findDoubleClickTarget(screenX: number, screenY: number): DoubleClickTarget | null {
    const eid = findEntityAt(this.world, this.viewport, screenX, screenY, 0, this.playerFaction);
    const entity = eid > 0 && faction[eid] === this.playerFaction ? entityRef(this.world, eid) : null;
    return entity ? { entity, unitType: this.typeKey(eid) } : null;
  }

  private typeKey(eid: number): number { return hasComponents(this.world, eid, BUILDING) ? 1000 + buildingType[eid] : unitType[eid]; }

  private sameTarget(a: DoubleClickTarget | null, b: DoubleClickTarget | null): boolean {
    return a !== null && b !== null && a.entity.id === b.entity.id && a.entity.generation === b.entity.generation &&
      a.unitType === b.unitType && resolveEntityRef(this.world, a.entity) !== null &&
      resolveEntityRef(this.world, b.entity) !== null && this.typeKey(a.entity.id) === a.unitType;
  }

  private clearDoubleClickSequence(pointerId?: string): void {
    this.lastCompletedClickTarget = null;
    if (pointerId === undefined || pointerId === this.pendingDoubleClickPointerId) {
      this.pendingDoubleClick = false;
      this.pendingDoubleClickPointerId = null;
    }
  }

  /** Snapshot the eligible player selection at the instant intent is issued. */
  private snapshotSelection(): number[] {
    if (this.getCommandableSelection) return [...this.getCommandableSelection()];
    const out: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (selected[eid] === 1 && faction[eid] === this.playerFaction) {
        out.push(eid);
      }
    }
    return out;
  }
}
