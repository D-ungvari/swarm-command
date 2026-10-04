import { type World, hasComponents, entityRef, resolveEntityRef, type EntityRef } from '../ecs/world';
import {
  selected, faction, BUILDING, unitType, POSITION, SELECTABLE, RENDERABLE,
  UNIT_TYPE, posX, posY, renderWidth, renderHeight,
} from '../ecs/components';
import { InputManager, type InputState } from './InputManager';
import type { KeyInputEvent, OrderedInputEvent, PointerInputEvent } from './InputEvents';
import { CommandType, type GameCommand, GameCommandQueue } from './CommandQueue';
import type { CommandAdmission } from '../simulation/Commands';
import { Faction, UnitType } from '../constants';
import type { Viewport } from 'pixi-viewport';
import { InteractionModeController, type CommandTarget } from './InteractionMode';

interface DoubleClickTarget {
  entity: EntityRef;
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
};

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

  constructor(
    private input: InputManager,
    public readonly selectionQueue: GameCommandQueue,
    public readonly simulationQueue: GameCommandQueue,
    private viewport: Viewport,
    private world: World,
    private playerFaction: Faction = Faction.Terran,
    private readonly applySelectionCommands: () => void = () => {},
    private readonly handleOrderedKeyEvent: (event: KeyInputEvent) => void = () => {},
    private readonly handleOrderedPointerEvent: (event: PointerInputEvent) => boolean = () => false,
    private readonly isOrderedKeyClaimed: (event: KeyInputEvent) => boolean = () => false,
    private readonly getCommandableSelection?: () => readonly number[],
    interactionMode?: InteractionModeController,
    private readonly onSimulationAdmission?: (admission: CommandAdmission | undefined, command: GameCommand) => void,
  ) {
    this.mode = interactionMode ?? new InteractionModeController();
  }

  private get attackMovePending(): boolean { return this.mode.isTargeting('attackMove'); }
  private set attackMovePending(value: boolean) { this.mode.setTargeting('attackMove', value); }
  private get patrolPending(): boolean { return this.mode.isTargeting('patrol'); }
  private set patrolPending(value: boolean) { this.mode.setTargeting('patrol', value); }
  private get corrosiveBilePending(): boolean { return this.mode.isTargeting('corrosiveBile'); }
  private set corrosiveBilePending(value: boolean) { this.mode.setTargeting('corrosiveBile', value); }
  private get fungalPending(): boolean { return this.mode.isTargeting('fungal'); }
  private set fungalPending(value: boolean) { this.mode.setTargeting('fungal', value); }
  private get snipePending(): boolean { return this.mode.isTargeting('snipe'); }
  private set snipePending(value: boolean) { this.mode.setTargeting('snipe', value); }
  private get yamatoPending(): boolean { return this.mode.isTargeting('yamato'); }
  private set yamatoPending(value: boolean) { this.mode.setTargeting('yamato', value); }
  private get abductPending(): boolean { return this.mode.isTargeting('abduct'); }
  private set abductPending(value: boolean) { this.mode.setTargeting('abduct', value); }
  private get transfusePending(): boolean { return this.mode.isTargeting('transfuse'); }
  private set transfusePending(value: boolean) { this.mode.setTargeting('transfuse', value); }
  private get lockOnPending(): boolean { return this.mode.isTargeting('lockOn'); }
  private set lockOnPending(value: boolean) { this.mode.setTargeting('lockOn', value); }
  private get causticSprayPending(): boolean { return this.mode.isTargeting('causticSpray'); }
  private set causticSprayPending(value: boolean) { this.mode.setTargeting('causticSpray', value); }
  private get blindingCloudPending(): boolean { return this.mode.isTargeting('blindingCloud'); }
  private set blindingCloudPending(value: boolean) { this.mode.setTargeting('blindingCloud', value); }
  private get parasiticBombPending(): boolean { return this.mode.isTargeting('parasiticBomb'); }
  private set parasiticBombPending(value: boolean) { this.mode.setTargeting('parasiticBomb', value); }
  private get empPending(): boolean { return this.mode.isTargeting('emp'); }
  private set empPending(value: boolean) { this.mode.setTargeting('emp', value); }
  private get kd8ChargePending(): boolean { return this.mode.isTargeting('kd8Charge'); }
  private set kd8ChargePending(value: boolean) { this.mode.setTargeting('kd8Charge', value); }
  private get neuralParasitePending(): boolean { return this.mode.isTargeting('neuralParasite'); }
  private set neuralParasitePending(value: boolean) { this.mode.setTargeting('neuralParasite', value); }
  private get tacticalJumpPending(): boolean { return this.mode.isTargeting('tacticalJump'); }
  private set tacticalJumpPending(value: boolean) { this.mode.setTargeting('tacticalJump', value); }

  get interactionMode(): InteractionModeController { return this.mode; }

  setPlayerFaction(f: Faction): void { this.playerFaction = f; }

  get isAttackMovePending(): boolean {
    return this.attackMovePending;
  }

  get isPatrolPending(): boolean {
    return this.patrolPending;
  }

  get isCorrosiveBilePending(): boolean {
    return this.corrosiveBilePending;
  }

  get isFungalPending(): boolean {
    return this.fungalPending;
  }

  get isSnipePending(): boolean { return this.snipePending; }
  get isYamatoPending(): boolean { return this.yamatoPending; }
  get isAbductPending(): boolean { return this.abductPending; }
  get isTransfusePending(): boolean { return this.transfusePending; }
  get isLockOnPending(): boolean { return this.lockOnPending; }
  get isCausticSprayPending(): boolean { return this.causticSprayPending; }
  get isBlindingCloudPending(): boolean { return this.blindingCloudPending; }
  get isParasiticBombPending(): boolean { return this.parasiticBombPending; }
  get isEmpPending(): boolean { return this.empPending; }
  get isKD8ChargePending(): boolean { return this.kd8ChargePending; }
  get isNeuralParasitePending(): boolean { return this.neuralParasitePending; }
  get isTacticalJumpPending(): boolean { return this.tacticalJumpPending; }

  /** True if any ability targeting mode is active */
  get isAnyAbilityPending(): boolean {
    return this.corrosiveBilePending || this.fungalPending ||
      this.snipePending || this.yamatoPending || this.abductPending || this.transfusePending ||
      this.lockOnPending || this.causticSprayPending ||
      this.blindingCloudPending || this.parasiticBombPending || this.empPending ||
      this.kd8ChargePending || this.neuralParasitePending || this.tacticalJumpPending;
  }

  /** Allow external UI (TouchCommandBar) to set attack-move mode */
  setAttackMovePending(v: boolean): void {
    this.attackMovePending = v;
  }

  /** Allow external UI (TouchCommandBar) to set patrol mode */
  setPatrolPending(v: boolean): void {
    this.patrolPending = v;
  }

  /** Allow external UI (TouchCommandBar) to set corrosive bile mode */
  setCorrosiveBilePending(v: boolean): void {
    this.corrosiveBilePending = v;
  }

  /** Allow external UI (TouchCommandBar) to set fungal growth mode */
  setFungalPending(v: boolean): void {
    this.fungalPending = v;
  }

  setSnipePending(v: boolean): void { this.cancelAllPending(); this.snipePending = v; }
  setYamatoPending(v: boolean): void { this.cancelAllPending(); this.yamatoPending = v; }
  setAbductPending(v: boolean): void { this.cancelAllPending(); this.abductPending = v; }
  setTransfusePending(v: boolean): void { this.cancelAllPending(); this.transfusePending = v; }
  setLockOnPending(v: boolean): void { this.cancelAllPending(); this.lockOnPending = v; }
  setCausticSprayPending(v: boolean): void { this.cancelAllPending(); this.causticSprayPending = v; }
  setBlindingCloudPending(v: boolean): void { this.cancelAllPending(); this.blindingCloudPending = v; }
  setParasiticBombPending(v: boolean): void { this.cancelAllPending(); this.parasiticBombPending = v; }
  setEmpPending(v: boolean): void { this.cancelAllPending(); this.empPending = v; }
  setKD8ChargePending(v: boolean): void { this.cancelAllPending(); this.kd8ChargePending = v; }
  setNeuralParasitePending(v: boolean): void { this.cancelAllPending(); this.neuralParasitePending = v; }
  setTacticalJumpPending(v: boolean): void { this.cancelAllPending(); this.tacticalJumpPending = v; }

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
    if (active.kind === 'modal' || active.kind === 'build-menu' || active.kind === 'build-placement') return undefined;
    const type = active.kind === 'command-targeting' ? TARGET_COMMANDS[active.command] : CommandType.Move;
    const admission = this.pushSimulation({
      type, wx, wy, units: this.snapshotSelection(),
      ...(shiftHeld ? { shiftHeld: true } : {}),
    });
    if (active.kind === 'command-targeting') this.cancelAllPending();
    return admission;
  }

  setSimulationCommandsEnabled(enabled: boolean): void { this.acceptSimulationCommands = enabled; }

  /** Call once per frame, after InputManager.update(), before the tick loop. */
  processFrame(): void {
    const frameState = this.input.state;
    const events = this.input.rawEvents;
    // Compatibility for older test/input adapters; the browser InputManager always supplies ordered events.
    if (!events) this.processKeys(frameState);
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
        if (!event.repeat) {
          const mode = this.mode.current.kind;
          const normalMode = mode === 'normal';
          const targetingCancel = mode === 'command-targeting' && event.code === 'Escape';
          if (!this.isOrderedKeyClaimed(event) && (normalMode || targetingCancel)) this.processKeys(state, event.time);
          this.handleOrderedKeyEvent(event);
        }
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

  /** Check if any selected entity is a building */
  private isSelectedBuilding(): boolean {
    if (this.getCommandableSelection) {
      return this.getCommandableSelection().some((eid) => hasComponents(this.world, eid, BUILDING));
    }
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (selected[eid] === 1 && hasComponents(this.world, eid, BUILDING)) return true;
    }
    return false;
  }

  /** Check if any selected unit matches a specific UnitType */
  private hasSelectedUnitOfType(ut: UnitType): boolean {
    if (this.getCommandableSelection) {
      return this.getCommandableSelection().some((eid) => unitType[eid] === ut);
    }
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (selected[eid] === 1 && faction[eid] === this.playerFaction && unitType[eid] === ut) return true;
    }
    return false;
  }

  private processKeys(state: InputState, eventTime = performance.now()): void {
    const keys = state.keysJustPressed;

    // Control groups: Ctrl+0–9 assign, Alt+0–9 steal, Shift+0–9 add, 0–9 recall, double-tap centers camera
    const now = eventTime;
    for (let i = 0; i <= 9; i++) {
      const key = `Digit${i}`;
      if (keys.has(key)) {
        if (state.ctrlHeld) {
          this.selectionQueue.push({ type: CommandType.ControlGroupAssign, data: i });
        } else if (state.altHeld) {
          this.selectionQueue.push({ type: CommandType.ControlGroupSteal, data: i });
        } else if (state.shiftHeld) {
          this.selectionQueue.push({ type: CommandType.ControlGroupAdd, data: i });
        } else {
          // Double-tap detection: same group within 400ms → center camera
          if (this.lastRecalledGroup === i && now - this.lastRecalledTime < 400) {
            this.selectionQueue.push({ type: CommandType.ControlGroupRecallCenter, data: i });
            this.lastRecalledGroup = -1; // reset to avoid triple-tap
          } else {
            this.selectionQueue.push({ type: CommandType.ControlGroupRecall, data: i });
            this.lastRecalledGroup = i;
            this.lastRecalledTime = now;
          }
        }
      }
    }

    // Escape: cancel all pending targeting modes
    if (keys.has('Escape')) {
      this.cancelAllPending();
    }

    // Tab / CycleSubgroup — works in both building and unit contexts
    if (keys.has('Tab') || keys.has('ArrowRight')) {
      this.selectionQueue.push({ type: CommandType.CycleSubgroup, data: 1 });
    }
    if (keys.has('ArrowLeft')) {
      this.selectionQueue.push({ type: CommandType.CycleSubgroup, data: -1 });
    }

    // Delete (Cancel) — works in both contexts
    if (keys.has('Delete')) {
      this.pushSimulation({ type: CommandType.Cancel, units: this.snapshotSelection() });
    }

    // Context-aware hotkeys: building vs unit selection
    const selectionIsBuilding = this.isSelectedBuilding();

    if (selectionIsBuilding) {
      // Production hotkeys (mapped to produces[] slot index)
      // Row 1: Q=0  W=1  E=2  R=3  T=4
      // Row 2: A=5  S=6  D=7  F=8  G=9
      // Row 3: Z=10 X=11 C=12 V=13
      const prodKeys: [string, number][] = [
        ['KeyQ', 0], ['KeyW', 1], ['KeyE', 2], ['KeyR', 3], ['KeyT', 4],
        ['KeyA', 5], ['KeyS', 6], ['KeyD', 7], ['KeyF', 8], ['KeyG', 9],
        ['KeyZ', 10], ['KeyX', 11], ['KeyC', 12], ['KeyV', 13],
      ];
      for (const [key, slot] of prodKeys) {
        if (keys.has(key)) {
          this.pushSimulation({ type: CommandType.Produce, data: slot, units: this.snapshotSelection() });
        }
      }
      // L: toggle Supply Depot lowering
      if (keys.has('KeyL')) {
        this.pushSimulation({ type: CommandType.DepotLower, units: this.snapshotSelection() });
      }
    } else {
      // Unit ability keybindings

      // A: enter attack-move mode
      if (keys.has('KeyA')) {
        this.attackMovePending = true;
      }

      // Unit orders — snapshot selection at key time
      if (keys.has('KeyS')) {
        this.pushSimulation({ type: CommandType.Stop, units: this.snapshotSelection() });
      }
      if (keys.has('KeyH')) {
        this.pushSimulation({ type: CommandType.HoldPosition, units: this.snapshotSelection() });
      }
      if (keys.has('KeyP')) {
        // Context-aware: Viper → Parasitic Bomb (targeted), otherwise → Patrol
        if (this.hasSelectedUnitOfType(UnitType.Viper)) {
          this.cancelAllPending();
          this.parasiticBombPending = true;
        } else {
          this.patrolPending = true;
        }
      }
      if (keys.has('KeyT')) {
        this.pushSimulation({ type: CommandType.Stim, units: this.snapshotSelection() });
      }
      if (keys.has('KeyE')) {
        // Context-aware: Ghost → EMP (ground-targeted AoE), otherwise → SiegeToggle
        if (this.hasSelectedUnitOfType(UnitType.Ghost)) {
          this.cancelAllPending();
          this.empPending = true;
        } else {
          this.pushSimulation({ type: CommandType.SiegeToggle, units: this.snapshotSelection() });
        }
      }
      if (keys.has('KeyC')) {
        // Context-aware: Corruptor → Caustic Spray (targeted), otherwise → Cloak (toggle)
        if (this.hasSelectedUnitOfType(UnitType.Corruptor)) {
          this.cancelAllPending();
          this.causticSprayPending = true;
        } else {
          this.pushSimulation({ type: CommandType.Cloak, units: this.snapshotSelection() });
        }
      }
      // V: Inject Larva (Queen only)
      if (keys.has('KeyV') && this.hasSelectedUnitOfType(UnitType.Queen)) {
        this.pushSimulation({ type: CommandType.InjectLarva, units: this.snapshotSelection() });
      }
      // Y: Yamato Cannon (Battlecruiser only)
      if (keys.has('KeyY') && this.hasSelectedUnitOfType(UnitType.Battlecruiser)) {
        this.cancelAllPending();
        this.yamatoPending = true;
      }
      // R: context-aware — Roach → Burrow, Baneling → Burrow, Ravager → Corrosive Bile
      if (keys.has('KeyR')) {
        if (this.hasSelectedUnitOfType(UnitType.Roach)) {
          this.pushSimulation({ type: CommandType.RoachBurrow, units: this.snapshotSelection() });
        } else if (this.hasSelectedUnitOfType(UnitType.Baneling)) {
          this.pushSimulation({ type: CommandType.BanelingBurrow, units: this.snapshotSelection() });
        } else if (this.hasSelectedUnitOfType(UnitType.Ravager)) {
          this.cancelAllPending();
          this.corrosiveBilePending = true;
        }
      }
      // F: Fungal Growth (Infestor only)
      if (keys.has('KeyF') && this.hasSelectedUnitOfType(UnitType.Infestor)) {
        this.cancelAllPending();
        this.fungalPending = true;
      }
      // G: Abduct (Viper only)
      if (keys.has('KeyG') && this.hasSelectedUnitOfType(UnitType.Viper)) {
        this.cancelAllPending();
        this.abductPending = true;
      }
      // D: context-aware — Reaper → KD8 Charge, Ghost → Snipe
      if (keys.has('KeyD')) {
        if (this.hasSelectedUnitOfType(UnitType.Reaper)) {
          this.cancelAllPending();
          this.kd8ChargePending = true;
        } else if (this.hasSelectedUnitOfType(UnitType.Ghost)) {
          this.cancelAllPending();
          this.snipePending = true;
        }
      }
      // X: Transfuse (Queen only)
      if (keys.has('KeyX') && this.hasSelectedUnitOfType(UnitType.Queen)) {
        this.cancelAllPending();
        this.transfusePending = true;
      }
      // Q: Lock-On (Cyclone only)
      if (keys.has('KeyQ') && this.hasSelectedUnitOfType(UnitType.Cyclone)) {
        this.cancelAllPending();
        this.lockOnPending = true;
      }
      // B: Blinding Cloud (Viper only) — does NOT fire for workers (B = build menu in Game.ts)
      if (keys.has('KeyB') && this.hasSelectedUnitOfType(UnitType.Viper)) {
        this.cancelAllPending();
        this.blindingCloudPending = true;
      }
      // Neural Parasite (Infestor) — enter aim mode, click enemy to mind-control
      if (keys.has('KeyN')) {
        if (this.hasSelectedUnitOfType(UnitType.Infestor)) {
          this.cancelAllPending();
          this.neuralParasitePending = true;
        }
      }
    }
  }

  private processPointerEvent(evt: PointerInputEvent, state: InputState): void {
    if (evt.type === 'leftdown') {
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
        } else if (this.attackMovePending) {
          // Attack-move: convert to world space now
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.AttackMove,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.attackMovePending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.patrolPending) {
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.Patrol,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.patrolPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.corrosiveBilePending) {
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.CorrosiveBile,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.corrosiveBilePending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.fungalPending) {
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.FungalGrowth,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.fungalPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.snipePending) {
          // Snipe: click on enemy to snipe
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.Snipe,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.snipePending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.yamatoPending) {
          // Yamato Cannon: click on enemy to fire
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.Yamato,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.yamatoPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.abductPending) {
          // Abduct: click on enemy to pull
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.Abduct,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.abductPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.transfusePending) {
          // Transfuse: click on friendly to heal
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.Transfuse,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.transfusePending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.lockOnPending) {
          // Lock-On: click on enemy to lock onto
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.LockOn,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.lockOnPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.causticSprayPending) {
          // Caustic Spray: click on enemy building to channel
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.CausticSpray,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.causticSprayPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.empPending) {
          // EMP Round: ground-targeted AoE
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.EMP,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.empPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.kd8ChargePending) {
          // KD8 Charge: ground-targeted AoE
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.KD8Charge,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.kd8ChargePending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.blindingCloudPending) {
          // Blinding Cloud: ground-targeted AoE
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.BlindingCloud,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.blindingCloudPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.parasiticBombPending) {
          // Parasitic Bomb: click on enemy air unit
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.ParasiticBomb,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.parasiticBombPending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.neuralParasitePending) {
          // Neural Parasite: click on enemy to mind-control (stun)
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.NeuralParasite,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.neuralParasitePending = false;
          this.lastCompletedClickTarget = null;
        } else if (this.tacticalJumpPending) {
          // BC Tactical Jump: click on ground to teleport
          const worldPos = this.viewport.toWorld(evt.x, evt.y);
          this.pushSimulation({
            type: CommandType.TacticalJump,
            wx: worldPos.x, wy: worldPos.y,
            units: this.snapshotSelection(),
          });
          this.tacticalJumpPending = false;
          this.lastCompletedClickTarget = null;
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
        if (this.mode.current.kind === 'command-targeting') {
          this.cancelAllPending();
          this.lastCompletedClickTarget = null;
          return;
        }
        // Right-click: issue move/attack/gather command
        // CommandSystem reclassifies based on what's at wx/wy
        const worldPos = this.viewport.toWorld(evt.x, evt.y);
        this.pushSimulation({
          type: CommandType.Move,
          wx: worldPos.x, wy: worldPos.y,
          units: this.snapshotSelection(),
          shiftHeld: state.shiftHeld,
        });
        this.cancelAllPending();
        this.lastCompletedClickTarget = null;
      }
  }

  private findDoubleClickTarget(screenX: number, screenY: number): DoubleClickTarget | null {
    const worldPos = this.viewport.toWorld(screenX, screenY);
    const bits = POSITION | SELECTABLE | RENDERABLE | UNIT_TYPE;
    let closestEid = 0;
    let closestDist = Infinity;
    const tolerance = 12;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (!hasComponents(this.world, eid, bits) || faction[eid] !== this.playerFaction) continue;
      if (hasComponents(this.world, eid, BUILDING)) continue;
      const dx = posX[eid] - worldPos.x;
      const dy = posY[eid] - worldPos.y;
      const halfWidth = renderWidth[eid] / 2 + tolerance;
      const halfHeight = renderHeight[eid] / 2 + tolerance;
      if (Math.abs(dx) > halfWidth || Math.abs(dy) > halfHeight) continue;
      const distance = dx * dx + dy * dy;
      if (distance < closestDist) {
        closestDist = distance;
        closestEid = eid;
      }
    }
    const entity = closestEid > 0 ? entityRef(this.world, closestEid) : null;
    return entity ? { entity, unitType: unitType[closestEid] } : null;
  }

  private sameTarget(a: DoubleClickTarget | null, b: DoubleClickTarget | null): boolean {
    return a !== null && b !== null && a.entity.id === b.entity.id && a.entity.generation === b.entity.generation &&
      a.unitType === b.unitType && resolveEntityRef(this.world, a.entity) !== null &&
      resolveEntityRef(this.world, b.entity) !== null && unitType[a.entity.id] === a.unitType;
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
