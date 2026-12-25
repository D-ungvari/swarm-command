import { autocastData } from '../data/autocast';
import { takesMoves } from '../systems/MobileStructures';
import { chordOf, type KeyPress } from './KeyChord';
import { getKeymap, type Keymap } from './Keymap';
import { castsAhead } from '../systems/CastOrders';
import { wrongAim } from '../systems/Aim';
import { RALLY_UNITS, RALLY_WORKERS } from '../systems/Rally';
import { CASTERS, readyAt, unfit, type Unfit } from '../systems/CasterChoice';
import { canBoard, inBunker, isBunker, passengersOf, standReach } from '../systems/CargoSystem';
import { weaponRange } from '../systems/weapons';
import { bodyGap } from '../ecs/bodies';
import { planted } from '../systems/SpecialistSystem';
import { canRepair, repairable } from '../systems/QueuedOrders';
import { waitingBuilds, type SiteProblem } from '../systems/Construction';
import { type World, hasComponents, entityRef, resolveEntityRef, type EntityRef } from '../ecs/world';
import {
  BUILDING, buildingType, canTargetAir, canTargetGround, cargoCapacity, cargoCount, commandMode, energy, faction, hpCurrent, isAir, loadedInto, plannedBuilding, posX, posY, resourceType, selected, unitType,
  WORKER,
} from '../ecs/components';
import type { PlayerResources } from '../types';
import { buttonFor, commandCard, type CardButton, type CardPage } from './CommandCard';
import { isEgg } from '../systems/Eggs';
import { eggHome, eggSerial } from '../ecs/components';
import { isMemory } from '../systems/Memory';
import { findEntitiesInBox, findEntityAt } from '../systems/SelectionSystem';
import { getSelectionController } from './SelectionController';
import { kindOf, subgroupsOf } from './Subgroups';
import { InputManager, type InputState } from './InputManager';
import type { KeyInputEvent, PointerInputEvent } from './InputEvents';
import { CommandType, type GameCommand, GameCommandQueue } from './CommandQueue';
import type { CommandAdmission } from '../simulation/Commands';
import { CommandMode, Faction, isHatchType, TILE_SIZE, UnitType } from '../constants';
import type { CameraView } from './CameraView';
import { InteractionModeController, TARGET_COMMANDS, type CommandTarget } from './InteractionMode';

const GROUP_DOUBLE_TAP_MS = 400;
/** Tiles that a click on the minimap may miss a unit by. */
/** Pixels the mouse must be dragged over an armed order to draw a box instead. */
const ARMED_DRAG = 20;
/** Pixels the mouse must travel before a held key queues another order. */
const RAPID_FIRE_STEP = 12;
const MINIMAP_REACH = 1.5;

interface DoubleClickTarget {
  entity: EntityRef;
  /** Unit type, or 1000 + building type. */
  unitType: number;
}

export type Refusal = 'insufficient-minerals' | 'insufficient-gas' | 'insufficient-energy' | 'on-cooldown' | 'no-cargo' | 'no-worker' | 'missing-prerequisite' | 'invalid-target' | SiteProblem;

export interface CardSettings {
  resources?: PlayerResources;
  allowBuilding?: boolean;
  allowProduction?: boolean;
  gameTime?: number;
}

export class InputProcessor {
  /** A button held down: where, on what, and the order that was armed then. */
  private readonly pointerGestures = new Map<string, { x: number; y: number; source: 'mouse' | 'touch'; target: DoubleClickTarget | null; armed: CommandTarget | null }>();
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
  /** What keeps a structure from standing at a world point. A bad spot is refused without leaving placement. */
  siteProblem: (type: number, wx: number, wy: number, queued?: boolean) => SiteProblem | null = () => null;
  /** Why an ability cannot be used on this ground, in the words for the player, or null. */
  wrongPlace: (target: CommandTarget, wx: number, wy: number) => string | null = () => null;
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
    // Eggs are the viewer's own handles on a queue: the rules never hear of them, only of the hatchery and the number
    if (cmd.units?.some(isEgg)) {
      const units = cmd.units.filter((eid) => !isEgg(eid));
      if (cmd.type === CommandType.Cancel) {
        for (const id of cmd.units.filter(isEgg)) this.pushSimulation({ type: CommandType.Cancel, units: [eggHome[id]], data: eggSerial[id] });
      }
      if (units.length === 0) return undefined;
      cmd = { ...cmd, units };
    }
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
      this.fromMinimap = true;
      const answer = this.orderAt(active.command, { x: wx, y: wy }, active.command === 'load' ? this.passengerNear(wx, wy) : 0, shiftHeld);
      this.fromMinimap = false;
      if (answer === 'missed') return undefined;
      if (!shiftHeld) this.cancelAllPending();
      return answer;
    }
    const units = this.snapshotSelection();
    if (!shiftHeld && this.staysPut(units, 0)) return undefined;
    return this.pushSimulation({ type: CommandType.Move, wx, wy, units, ...(shiftHeld ? { shiftHeld: true } : {}) });
  }

  /** Own ground unit under the cursor on the minimap, where a tile is only two pixels wide. */
  private passengerNear(wx: number, wy: number): number {
    let best = 0;
    let bestDistance = MINIMAP_REACH * TILE_SIZE;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (faction[eid] !== this.playerFaction || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || isAir[eid] === 1 || buildingType[eid] > 0 || unitType[eid] === 0) continue;
      const distance = Math.hypot(posX[eid] - wx, posY[eid] - wy);
      if (distance < bestDistance) { best = eid; bestDistance = distance; }
    }
    return best;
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
      if (event.kind === 'key' && event.released) {
        if (this.shiftPlaced === this.mode.current) this.mode.reset();
        this.shiftPlaced = null;
      } else if (event.kind === 'key') {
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
      this.dropOrphanedOrder();
    }
    // Deaths and clicks on the panel change the selection without an event of their own
    this.dropOrphanedOrder();
    this.input.clearPendingEvents();
  }

  private fromMinimap = false;
  /** The armed mode under which an order has been given with Shift: letting go of Shift drops it, as in StarCraft II. */
  private shiftPlaced: unknown = null;
  /** Who was selected when the order on the cursor was armed. With none of them left, nobody is there to carry it out. */
  private armedFor: { mode: unknown; units: readonly number[] } = { mode: null, units: [] };

  private dropOrphanedOrder(): void {
    const mode = this.mode.current;
    if (mode.kind !== 'command-targeting' && mode.kind !== 'build-placement') return;
    const selection = this.snapshotSelection();
    if (this.armedFor.mode !== mode) { this.armedFor = { mode, units: selection }; return; }
    if (this.armedFor.units.length > 0 && !this.armedFor.units.some((eid) => selection.includes(eid))) this.mode.reset();
  }

  /** While the larva card is open: the hatcheries it was opened for, and the eggs laid from it. */
  private larvaSources: number[] = [];
  private laid: number[] = [];

  /** As in StarCraft II, larvae that were told to hatch are selected as eggs. The card stays with their hatcheries. */
  eggsLaid(ids: readonly number[]): void {
    if (this.mode.current.kind !== 'larva') return;
    const mine = ids.filter((id) => this.larvaSources.includes(eggHome[id]));
    if (mine.length === 0) return;
    this.laid.push(...mine);
    getSelectionController(this.world).replaceSelection(this.laid);
  }

  /** Subgroups of the current selection with the focused one first. */
  private focusedSubgroups(): ReturnType<typeof subgroupsOf> {
    const groups = subgroupsOf(this.world, this.mode.current.kind === 'larva' ? this.larvaSources.filter((eid) => hpCurrent[eid] > 0) : this.snapshotSelection());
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
    if (button.tired) { this.onRefused?.(button.tired); return; }
    if (button.locked) { this.onRefused?.('missing-prerequisite', button.locked); return; }
    const { resources } = this.cardSettings();
    if (resources && resources.minerals < (button.minerals ?? 0)) { this.onRefused?.('insufficient-minerals'); return; }
    if (resources && resources.gas < (button.gas ?? 0)) { this.onRefused?.('insufficient-gas'); return; }
    const { action } = button;
    switch (action.kind) {
      case 'cancel': this.mode.reset(); break;
      case 'page':
        if (action.page === 'larva') {
          this.larvaSources = this.snapshotSelection().filter((eid) => isHatchType(buildingType[eid]));
          this.laid = [];
          this.mode.enterLarva();
        } else this.mode.enterBuildMenu(action.page);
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

  /** The right button on an ability that units can use by themselves. Works however tired or locked the ability is. */
  toggleAutocast({ autocast }: CardButton): void {
    if (autocast) this.pushSimulation({ type: CommandType.ToggleAutocast, units: [...autocast.actors], data: autocastData(autocast.ability, !autocast.on) });
  }

  /** Returns true when the press belonged to the command card, a control group or the cursor. */
  private processKey(press: KeyPress, time: number, repeat: boolean): boolean {
    const hit = this.cardButton(press);
    let key = this.keymap.global(press);
    // A key the player's profile puts on the card beats a default of the game
    if (hit?.button.custom && key && !key.custom) key = null;
    if (key?.id === 'targetchoose' && this.chooseTarget(press.shift)) return true;
    if (repeat) {
      // Held down, the key that armed an order places it again and again at the cursor, the rapid fire players set up in StarCraft II
      if (press.code === this.armedBy && this.rapidFire(press.shift)) return true;
      if (hit && (hit.button.repeat || this.keymap.global(press)?.id === 'targetchoose' || (press.code === this.armedBy && hit.button.action.kind === 'target'))) this.pressKey(hit, press);
      return hit !== null;
    }
    this.armedBy = '';
    if (key && this.runGlobal(key.id, press, time)) return true;
    // A key of the game itself: Game handles it
    if (key && !['targetchoose', 'targetcancel'].includes(key.id)) return false;
    if (hit) {
      this.pressKey(hit, press);
      if (this.mode.current.kind === 'command-targeting' || this.mode.current.kind === 'build-placement') { this.armedBy = press.code; this.firedAt = null; }
      return true;
    }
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

  /** The key that armed the order now on the cursor, and where it was last fired by being held. */
  private armedBy = '';
  private firedAt: { x: number; y: number } | null = null;

  private rapidFire(shift: boolean): boolean {
    if (this.mode.current.kind !== 'command-targeting' && this.mode.current.kind !== 'build-placement') return false;
    const { x, y } = this.input.state.mouse;
    // Queued orders are not stacked on one spot while the mouse rests
    if (shift && this.firedAt && Math.hypot(x - this.firedAt.x, y - this.firedAt.y) < RAPID_FIRE_STEP) return true;
    this.firedAt = { x, y };
    return this.chooseTarget(shift);
  }

  /** Use a key as the left button to place an armed order. Held down, it repeats, which is how players fire in quick succession. */
  private chooseTarget(shift: boolean): boolean {
    const { x, y } = this.input.state.mouse;
    const click: PointerInputEvent = { kind: 'pointer', type: 'leftdown', source: 'mouse', pointerId: 'key', x, y, time: performance.now(), sequence: 0, shift, ctrl: false, alt: false, repeat: false };
    if (this.mode.current.kind === 'command-targeting') { if (!this.handleOrderedPointerEvent(click)) this.issueTargetedOrder(click, shift); }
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
        if (!this.handleOrderedPointerEvent(click)) this.processPointerEvent(click, { ...this.input.state, shiftHeld: press.shift, ctrlHeld: press.ctrl, altHeld: press.alt });
        return true;
      }
      default: return false;
    }
  }

  /**
   * World point for an order. Snaps to the unit or object drawn under the cursor, because a tall
   * model or a flyer covers ground well behind its feet. Own units on the ground count on demand, `except` those that are to go there.
   */
  private orderPoint(screenX: number, screenY: number, ownUnits = false, except: readonly number[] = []): { x: number; y: number; eid: number } {
    const eid = this.viewport.pickEntity?.(screenX, screenY, 4, (candidate) =>
      (ownUnits && !except.includes(candidate)) || faction[candidate] !== this.playerFaction || resourceType[candidate] > 0 || buildingType[candidate] > 0
      || cargoCapacity[candidate] > 0 || isAir[candidate] === 1) ?? 0;
    return eid > 0 ? { x: posX[eid], y: posY[eid], eid } : { ...this.viewport.toWorld(screenX, screenY), eid: 0 };
  }

  private issueTargetedOrder(evt: PointerInputEvent, shiftHeld: boolean): void {
    const mode = this.mode.current;
    if (mode.kind !== 'command-targeting') return;
    const at = this.orderPoint(evt.x, evt.y, mode.command === 'attackMove' || mode.command === 'transfuse' || mode.command === 'heal' || mode.command === 'repair' || mode.command === 'load' || mode.command === 'rally' || mode.command === 'move', mode.command === 'move' ? this.snapshotSelection() : []);
    const answer = this.orderAt(mode.command, at, at.eid, shiftHeld, () => this.orderPoint(evt.x, evt.y, true).eid);
    // Shift keeps the cursor armed so orders can be chained, and a wrong target leaves it for another try
    if (!shiftHeld && answer !== 'missed') this.cancelAllPending();
    if (shiftHeld && answer !== 'missed') this.shiftPlaced = mode === this.mode.current ? mode : null;
    this.lastCompletedClickTarget = null;
  }

  /** `other` finds whatever is drawn at the click, to say why it will not do. */
  private orderAt(target: CommandTarget, at: { x: number; y: number }, eid: number, shiftHeld: boolean, other: () => number = () => eid): CommandAdmission | undefined | 'missed' {
    let units = this.snapshotSelection();
    const queued = shiftHeld ? { shiftHeld: true } : {};
    if (target === 'load') {
      const transport = units.find((unit) => cargoCapacity[unit] > cargoCount[unit]);
      if (transport === undefined || eid <= 0 || faction[eid] !== this.playerFaction || buildingType[eid] > 0 || isAir[eid] === 1) { this.onRefused?.('invalid-target', eid > 0 ? "Can't load that unit" : 'Must target unit'); return 'missed'; }
      return this.pushSimulation({ type: CommandType.LoadTransport, units: [transport], data: eid, ...queued });
    }
    if (target === 'unload') {
      units = units.filter((unit) => !hasComponents(this.world, unit, BUILDING) && cargoCount[unit] > 0);
      if (units.length === 0) { this.onRefused?.('no-cargo'); return undefined; }
      // Clicked on one of them, that one lets its passengers out where it is
      const itself = units.includes(eid);
      const wrong = itself ? null : this.wrongPlace(target, at.x, at.y);
      if (wrong !== null) { this.onRefused?.('invalid-location', wrong); return 'missed'; }
      return this.pushSimulation({ type: CommandType.UnloadTransport, wx: at.x, wy: at.y, units, ...(itself ? { targetEid: eid } : {}), ...queued });
    }
    if (target === 'gather') units = units.filter((unit) => hasComponents(this.world, unit, WORKER));
    if (target === 'rally' || target === 'rallyWorkers') {
      units = units.filter((unit) => hasComponents(this.world, unit, BUILDING));
      return this.pushSimulation({ type: CommandType.Move, wx: at.x, wy: at.y, units, data: target === 'rally' ? RALLY_UNITS : RALLY_WORKERS, ...queued });
    }
    // Every Swarm Host answers at once, as in SC2
    if (target === 'locusts') {
      const now = this.cardSettings().gameTime ?? 0;
      const ready = units.filter((unit) => unitType[unit] === UnitType.SwarmHost && readyAt(unit, CommandType.SpawnLocusts) <= now);
      if (ready.length === 0) { this.onRefused?.('on-cooldown'); return undefined; }
      return this.pushSimulation({ type: CommandType.SpawnLocusts, wx: at.x, wy: at.y, units: ready });
    }
    const wrong = wrongAim(this.world, TARGET_COMMANDS[target], this.playerFaction, eid, at.x, at.y, other) ?? this.wrongPlace(target, at.x, at.y);
    if (wrong !== null) { this.onRefused?.('invalid-target', wrong); return 'missed'; }
    if (target === 'attackMove') {
      // A Bunker passes the order on to its garrison, which stays inside
      units = units.flatMap((unit) => (isBunker(unit) ? passengersOf(this.world, unit) : [unit]));
      if (units.length > 0 && units.every(inBunker)) {
        if (eid <= 0 || faction[eid] === this.playerFaction || faction[eid] === 0) { this.onRefused?.('invalid-target', 'Must target enemy units'); return 'missed'; }
        const air = isAir[eid] === 1;
        if (!units.some((unit) => (air ? canTargetAir : canTargetGround)[unit] === 1 && bodyGap(unit, eid) <= weaponRange(unit, air) + standReach(unit))) {
          this.onRefused?.('invalid-target', 'Target is out of range');
          return 'missed';
        }
      }
    }
    if (target === 'repair') {
      units = units.filter(canRepair);
      return this.pushSimulation({ type: CommandType.Repair, wx: at.x, wy: at.y, units, ...(repairable(this.world, eid, this.playerFaction) ? { targetEid: eid } : {}), ...queued });
    }
    if (CASTERS[TARGET_COMMANDS[target]]) {
      units = this.casters(units, TARGET_COMMANDS[target], at, shiftHeld);
      if (units.length === 0) return undefined;
    }
    const attack: Pick<GameCommand, 'pointOnly' | 'forced' | 'targetEid'> = target !== 'attackMove' ? {}
      : this.fromMinimap ? { pointOnly: true }
        // Clicked right on one of the player's own, it is attacked, as in StarCraft II
        : eid > 0 && faction[eid] === this.playerFaction ? { targetEid: eid, forced: true } : {};
    return this.pushSimulation({ type: TARGET_COMMANDS[target], wx: at.x, wy: at.y, units: attack.forced ? units.filter((unit) => unit !== eid) : units, ...attack, ...queued });
  }

  /** Says so where nobody can go to the place clicked on, because all of them have dug in. An enemy they may still shoot at. */
  private staysPut(units: readonly number[], eid: number): boolean {
    if (units.length === 0 || !units.every(planted) || (eid > 0 && faction[eid] !== this.playerFaction && faction[eid] !== 0)) return false;
    this.onRefused?.('invalid-target', "Can't move while dug in");
    return true;
  }

  /** Everybody of the group who could answer now. The rules pick the best placed of them, one per click (CasterChoice). */
  private casters(units: readonly number[], ability: CommandType, at: { x: number; y: number }, shiftHeld: boolean): number[] {
    const now = this.cardSettings().gameTime ?? Infinity;
    let refusal: Unfit | null = null;
    const able = units.filter((eid) => {
      const why = unfit(this.world, eid, ability, at, shiftHeld ? castsAhead(this.world, eid) : [], now);
      if (why !== null && why !== 'unavailable' && refusal !== 'insufficient-energy') refusal = why;
      return why === null;
    });
    if (able.length === 0) this.onRefused?.(refusal ?? 'invalid-target');
    return able;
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
      const problem = this.siteProblem(mode.buildingType, at.x, at.y);
      if (problem) { this.onRefused?.(problem); return; }
      this.pushSimulation({ type: CommandType.Settle, data: mode.buildingType, wx: at.x, wy: at.y, units, ...(shiftHeld ? { shiftHeld: true } : {}) });
      if (!shiftHeld) this.mode.reset();
      this.lastCompletedClickTarget = null;
      return;
    }
    const workers = this.snapshotSelection().filter((eid) => hasComponents(this.world, eid, WORKER) && unitType[eid] !== UnitType.MULE)
      // A Drone becomes the structure it was sent to put up, so it takes no second job
      .filter((eid) => !shiftHeld || unitType[eid] !== UnitType.Drone || commandMode[eid] !== CommandMode.Build);
    // Prefer the worker with the least lined up, then the closest one
    const jobs = (eid: number): number => (commandMode[eid] === CommandMode.Build ? Math.max(1, waitingBuilds(this.world, eid) + (plannedBuilding[eid] > 0 ? 0 : 1)) : waitingBuilds(this.world, eid));
    const score = (eid: number): number => jobs(eid) * 1e12 + (posX[eid] - at.x) ** 2 + (posY[eid] - at.y) ** 2;
    const worker = workers.reduce((best, eid) => (best === 0 || score(eid) < score(best) ? eid : best), 0);
    if (worker === 0) { this.onRefused?.('no-worker'); this.mode.reset(); return; }
    const problem = this.siteProblem(mode.buildingType, at.x, at.y, shiftHeld);
    if (problem) { this.onRefused?.(problem); return; }
    this.pushSimulation({ type: CommandType.BuildPlace, data: mode.buildingType, wx: at.x, wy: at.y, units: [worker], ...(shiftHeld ? { shiftHeld: true } : {}) });
    if (shiftHeld) this.shiftPlaced = mode; else this.mode.reset();
    this.lastCompletedClickTarget = null;
  }

  private processPointerEvent(evt: PointerInputEvent, state: InputState): void {
    if (evt.type === 'leftdown') {
      // A structure goes down on the press. An armed order waits for the release: the press may be the start of a box, which goes before it
      if (evt.source === 'mouse' && this.mode.current.kind === 'build-placement') { this.placeStructure(evt, state.shiftHeld); return; }
      this.pointerGestures.set(evt.pointerId, {
        x: evt.x,
        y: evt.y,
        source: evt.source,
        target: this.findDoubleClickTarget(evt.x, evt.y),
        armed: this.mode.current.kind === 'command-targeting' ? this.mode.current.command : null,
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
        // 10px, and more over an armed order: a quick cast on a unit must not turn into selecting it
        const isDrag = dx * dx + dy * dy > (gesture.armed === null ? 100 : ARMED_DRAG ** 2);
        // A click elsewhere closes an open build or larva page
        if (this.mode.current.kind === 'build-menu' || this.mode.current.kind === 'larva') this.mode.reset();

        if (gesture.armed !== null) {
          const mode = this.mode.current;
          // Called off or changed while the button was down
          if (mode.kind !== 'command-targeting' || mode.command !== gesture.armed) return;
          const boxed = isDrag && gesture.source !== 'touch' && findEntitiesInBox(this.world, this.viewport, dragStartX, dragStartY, evt.x, evt.y, this.playerFaction).length > 0;
          // A box with nobody in it was a click by an unsteady hand, and goes where the button went down
          if (!boxed) {
            if (!isDrag) this.issueTargetedOrder(evt, state.shiftHeld);
            else if (gesture.source !== 'touch') this.issueTargetedOrder({ ...evt, x: dragStartX, y: dragStartY }, state.shiftHeld);
            return;
          }
          this.mode.reset();
        }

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
        // Clicked on an own unit they follow it, and a rally point sits on it. Among themselves the click means the ground.
        let units = this.snapshotSelection();
        const worldPos = this.orderPoint(evt.x, evt.y, true, units);
        // What the player only remembers may be gone: the army goes and looks, and fights on the way
        if (isMemory(worldPos.eid) && faction[worldPos.eid] !== this.playerFaction && units.some((eid) => !hasComponents(this.world, eid, BUILDING))) {
          this.pushSimulation({ type: CommandType.AttackMove, wx: worldPos.x, wy: worldPos.y, units, shiftHeld: state.shiftHeld });
          if (this.mode.current.kind === 'build-menu') this.mode.reset();
          this.lastCompletedClickTarget = null;
          return;
        }
        const passengers = cargoCapacity[worldPos.eid] > 0 && faction[worldPos.eid] === this.playerFaction
          ? units.filter((eid) => canBoard(this.world, worldPos.eid, eid)) : [];
        if (passengers.length > 0) {
          for (const eid of passengers) this.pushSimulation({ type: CommandType.LoadTransport, units: [worldPos.eid], data: eid, shiftHeld: state.shiftHeld });
          return;
        }
        // A transport takes in the one clicked on, as in StarCraft II; the others go along
        const transport = worldPos.eid > 0 ? units.find((eid) => !hasComponents(this.world, eid, BUILDING) && canBoard(this.world, eid, worldPos.eid)) : undefined;
        if (transport !== undefined) {
          this.pushSimulation({ type: CommandType.LoadTransport, units: [transport], data: worldPos.eid, shiftHeld: state.shiftHeld });
          units = units.filter((eid) => eid !== transport);
          if (units.length === 0) return;
        }
        if (!state.shiftHeld && this.staysPut(units, worldPos.eid)) return;
        this.pushSimulation({
          type: CommandType.Move,
          wx: worldPos.x, wy: worldPos.y,
          units,
          shiftHeld: state.shiftHeld,
        });
        if (this.mode.current.kind === 'build-menu') this.mode.reset();
        this.lastCompletedClickTarget = null;
      }
  }

  private findDoubleClickTarget(screenX: number, screenY: number): DoubleClickTarget | null {
    const eid = findEntityAt(this.world, this.viewport, screenX, screenY, 0, this.playerFaction);
    const entity = eid > 0 && faction[eid] === this.playerFaction ? entityRef(this.world, eid) : null;
    return entity ? { entity, unitType: kindOf(this.world, eid) } : null;
  }

  private sameTarget(a: DoubleClickTarget | null, b: DoubleClickTarget | null): boolean {
    return a !== null && b !== null && a.entity.id === b.entity.id && a.entity.generation === b.entity.generation &&
      a.unitType === b.unitType && resolveEntityRef(this.world, a.entity) !== null &&
      resolveEntityRef(this.world, b.entity) !== null && kindOf(this.world, a.entity.id) === a.unitType;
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
