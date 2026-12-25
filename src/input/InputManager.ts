import { isTouchDevice } from '../utils/DeviceDetect';
import { detectKeyboard, printedCode } from './KeyChord';
import { getKeymap } from './Keymap';
import type { OrderedInputEvent } from './InputEvents';
import { isDoubleClick, type ClickSample } from './InteractionMode';

/** Tracks mouse and keyboard state each frame */
export interface MouseState {
  x: number;
  y: number;
  leftDown: boolean;
  rightDown: boolean;
  leftJustPressed: boolean;
  rightJustPressed: boolean;
  leftJustReleased: boolean;
  leftDoubleClick: boolean;
  /** True if the current left-button interaction started from a touch event */
  fromTouch: boolean;
  /** Drag start position (screen space) */
  dragStartX: number;
  dragStartY: number;
  isDragging: boolean;
  leftPressSequence?: number;
  leftPressPointerId?: string;
  leftPressX?: number;
  leftPressY?: number;
  leftReleaseSequence?: number;
  leftReleasePointerId?: string;
  leftReleaseX?: number;
  leftReleaseY?: number;
  rightPressSequence?: number;
  rightPressPointerId?: string;
  rightPressX?: number;
  rightPressY?: number;
}

export interface InputState {
  mouse: MouseState;
  keys: Set<string>;
  keysJustPressed: Set<string>;
  shiftHeld: boolean;
  ctrlHeld: boolean;
  altHeld: boolean;
}

/** Keys the game owns; the browser would reload (F5), search (F3, '), move focus (Tab) or switch tabs (Ctrl+1). */
function isGameKey(e: KeyboardEvent): boolean {
  if (/^F([1-9]|10)$/.test(e.code)) return true;
  if (['Tab', 'Space', 'Backspace', 'AltLeft', 'AltRight', 'Quote', 'Slash', 'Home', 'End'].includes(e.code) || e.code.startsWith('Arrow')) return true;
  if (e.code.startsWith('Digit')) return e.ctrlKey || e.altKey || e.metaKey;
  return e.ctrlKey && !e.shiftKey && /^Key[ASDFGHBEP]$/.test(e.code);
}

export class InputManager {
  state: InputState;
  private canvas: HTMLCanvasElement;
  private prevLeftDown = false;
  private prevRightDown = false;
  private rawLeftDown = false;
  private rawRightDown = false;
  private rawX = 0;
  private rawY = 0;
  private rawKeysDown = new Set<string>();
  private rawKeysJustPressed = new Set<string>();
  private lastClickTime = 0;
  private lastClick: ClickSample | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private touchStarted2Fingers = false;
  private touch1StartTime = 0;
  private touch1StartX = 0;
  private touch1StartY = 0;
  private touch2StartTime = 0;
  private touchPointerId = 'touch:0';
  private nextInputSequence = 1;
  private activePointers = new Map<string, 'mouse' | 'touch'>();

  // Buffered events — survive even if mousedown+mouseup happens between frames
  private pendingMouseEvents: OrderedInputEvent[] = [];

  private pushPointerEvent(
    type: 'leftdown' | 'leftup' | 'rightdown' | 'cancel',
    x: number,
    y: number,
    time: number,
    pointerId: string,
    source: 'mouse' | 'touch',
    modifiers: { shift: boolean; ctrl: boolean; alt: boolean },
    isDouble?: boolean,
  ): void {
    if (type === 'leftdown') this.activePointers.set(pointerId, source);
    else if (type === 'leftup' || type === 'cancel') this.activePointers.delete(pointerId);
    this.pendingMouseEvents.push(Object.freeze({
      kind: 'pointer', type, x, y, time, pointerId, source, ...modifiers,
      sequence: this.nextInputSequence++, repeat: false as const,
      isDouble: isDouble || undefined,
    }));
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.state = {
      mouse: {
        x: 0, y: 0,
        leftDown: false, rightDown: false,
        leftJustPressed: false, rightJustPressed: false,
        leftJustReleased: false, leftDoubleClick: false,
        dragStartX: 0, dragStartY: 0, isDragging: false,
        fromTouch: false,
      },
      keys: new Set(),
      keysJustPressed: new Set(),
      shiftHeld: false,
      ctrlHeld: false,
      altHeld: false,
    };

    detectKeyboard().catch(() => { /* the first plain press of a key tells */ });
    this.bindEvents();
  }

  // Stored handler references for cleanup
  private handlers: Array<{ target: EventTarget; event: string; handler: EventListener }> = [];

  private on(target: EventTarget, event: string, handler: EventListener, opts?: AddEventListenerOptions): void {
    target.addEventListener(event, handler, opts);
    this.handlers.push({ target, event, handler });
  }

  private pushKey(code: string, place: string, modifiers: { shift: boolean; ctrl: boolean; alt: boolean }, repeat: boolean, released = false): void {
    this.pendingMouseEvents.push(Object.freeze({
      kind: 'key', code, place, time: performance.now(), source: 'keyboard', ...modifiers, sequence: this.nextInputSequence++, repeat, ...(released ? { released } : {}),
    }));
  }

  private bindEvents(): void {
    const el = this.canvas;
    const keymap = getKeymap();

    // The side buttons would leave the page. Bound mouse buttons count as keys.
    this.on(window, 'mouseup', (e) => { if ((e as MouseEvent).button >= 3) e.preventDefault(); });
    this.on(window, 'pointerdown', (e) => {
      const pe = e as PointerEvent;
      const code = ({ 1: 'Mouse3', 3: 'Mouse4', 4: 'Mouse5' } as Record<number, string>)[pe.button];
      if (pe.pointerType !== 'mouse' || !code) return;
      const modifiers = { shift: pe.shiftKey, ctrl: pe.ctrlKey, alt: pe.altKey };
      if (pe.button >= 3) e.preventDefault();
      if (keymap.uses({ code, ...modifiers })) this.pushKey(code, code, modifiers, false);
    });

    // Tracked across the whole window: edge scrolling and the cursor must work over the console too
    this.on(window, 'pointermove', (e) => {
      const pe = e as PointerEvent;
      this.rawX = pe.clientX;
      this.rawY = pe.clientY;
    });

    this.on(el, 'pointerdown', (e) => {
      const pe = e as PointerEvent;
      if (pe.pointerType !== 'mouse') return;
      // Refused while the mouse is held by CursorCapture, which keeps a drag with the canvas itself
      try { el.setPointerCapture?.(pe.pointerId); } catch { /* not needed then */ }
      const modifiers = { shift: pe.shiftKey, ctrl: pe.ctrlKey, alt: pe.altKey };
      if (pe.button === 0) {
        this.rawLeftDown = true;
        const now = performance.now();
        const click: ClickSample = { x: pe.clientX, y: pe.clientY, time: now, source: 'mouse' };
        const isDouble = isDoubleClick(this.lastClick, click);
        this.lastClickTime = now;
        this.lastClick = click;
        this.pushPointerEvent('leftdown', pe.clientX, pe.clientY, now, `mouse:${pe.pointerId}`, 'mouse', modifiers, isDouble);
      }
      if (pe.button === 2) {
        this.rawRightDown = true;
        this.pushPointerEvent('rightdown', pe.clientX, pe.clientY, performance.now(), `mouse:${pe.pointerId}`, 'mouse', modifiers);
      }
    });

    this.on(el, 'pointerup', (e) => {
      const pe = e as PointerEvent;
      if (pe.pointerType !== 'mouse') return;
      const modifiers = { shift: pe.shiftKey, ctrl: pe.ctrlKey, alt: pe.altKey };
      if (pe.button === 0) {
        this.rawLeftDown = false;
        this.pushPointerEvent('leftup', pe.clientX, pe.clientY, performance.now(), `mouse:${pe.pointerId}`, 'mouse', modifiers);
      }
      if (pe.button === 2) this.rawRightDown = false;
    });

    this.on(el, 'pointercancel', (e) => {
      const pe = e as PointerEvent;
      this.pushPointerEvent('cancel', pe.clientX, pe.clientY, performance.now(), `mouse:${pe.pointerId}`, 'mouse', { shift: pe.shiftKey, ctrl: pe.ctrlKey, alt: pe.altKey });
      this.rawLeftDown = false;
      this.rawRightDown = false;
      this.state.mouse.isDragging = false;
    });

    this.on(window, 'contextmenu', (e) => e.preventDefault());

    this.on(window, 'keydown', (e) => {
      const ke = e as KeyboardEvent;
      const target = ke.target as HTMLElement | null;
      if (target?.isContentEditable || target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const code = printedCode(ke);
      const modifiers = { shift: ke.shiftKey, ctrl: ke.ctrlKey || ke.metaKey, alt: ke.altKey };
      if (isGameKey(ke) || keymap.uses({ code, place: ke.code, ...modifiers })) ke.preventDefault();
      this.rawKeysDown.add(code);
      this.rawKeysJustPressed.add(code);
      this.pushKey(code, ke.code, modifiers, ke.repeat);
    });

    this.on(window, 'keyup', (e) => {
      const ke = e as KeyboardEvent;
      // Releasing Alt would otherwise open the browser menu
      if (ke.code === 'AltLeft' || ke.code === 'AltRight') ke.preventDefault();
      this.rawKeysDown.delete(printedCode(ke));
      // What was armed to place several with Shift is dropped with it
      if (ke.key === 'Shift') this.pushKey(printedCode(ke), ke.code, { shift: false, ctrl: ke.ctrlKey || ke.metaKey, alt: ke.altKey }, false, true);
    });

    this.on(window, 'blur', () => this.clearTransientState());

    // ── Touch event layer (translates touch → pendingMouseEvents) ──
    if (isTouchDevice) {
      this.on(el, 'touchstart', (e) => {
        e.preventDefault();
        const te = e as TouchEvent;
        if (te.touches.length === 1) {
          const t = te.touches[0];
          this.rawX = t.clientX;
          this.rawY = t.clientY;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
          this.rawLeftDown = true;
          this.touchStarted2Fingers = false;
          this.touch1StartTime = performance.now();
          this.touch1StartX = t.clientX;
          this.touch1StartY = t.clientY;
          this.touchPointerId = `touch:${t.identifier}`;
          const now = performance.now();
          const click: ClickSample = { x: t.clientX, y: t.clientY, time: now, source: 'touch' };
          const isDouble = isDoubleClick(this.lastClick, click);
          this.lastClickTime = now;
          this.lastClick = click;
          this.pushPointerEvent('leftdown', t.clientX, t.clientY, now, this.touchPointerId, 'touch', { shift: false, ctrl: false, alt: false }, isDouble);
        } else if (te.touches.length === 2) {
          if (!this.touchStarted2Fingers) {
            this.touchStarted2Fingers = true;
            this.touch2StartTime = performance.now();
            if (this.rawLeftDown) {
              this.rawLeftDown = false;
              this.pushPointerEvent('leftup', this.lastTouchX, this.lastTouchY, performance.now(), this.touchPointerId, 'touch', { shift: false, ctrl: false, alt: false });
            }
          }
        }
      }, { passive: false });

      this.on(el, 'touchmove', (e) => {
        e.preventDefault();
        const te = e as TouchEvent;
        if (te.touches.length === 1 && !this.touchStarted2Fingers) {
          const t = te.touches[0];
          this.rawX = t.clientX;
          this.rawY = t.clientY;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
        }
      }, { passive: false });

      this.on(el, 'touchend', (e) => {
        e.preventDefault();
        const te = e as TouchEvent;
        if (te.touches.length === 0) {
          if (this.touchStarted2Fingers) {
            const elapsed = performance.now() - this.touch2StartTime;
            if (elapsed < 300) {
              this.pushPointerEvent('rightdown', this.lastTouchX, this.lastTouchY, performance.now(), this.touchPointerId, 'touch', { shift: false, ctrl: false, alt: false });
            }
            this.touchStarted2Fingers = false;
          } else {
            this.rawLeftDown = false;
            this.pushPointerEvent('leftup', this.lastTouchX, this.lastTouchY, performance.now(), this.touchPointerId, 'touch', { shift: false, ctrl: false, alt: false });
          }
        }
      }, { passive: false });

      this.on(el, 'touchcancel', (e) => {
        const te = e as TouchEvent;
        const touch = te.changedTouches[0];
        if (touch) this.pushPointerEvent('cancel', touch.clientX, touch.clientY, performance.now(), `touch:${touch.identifier}`, 'touch', { shift: false, ctrl: false, alt: false });
        this.rawLeftDown = false;
        this.touchStarted2Fingers = false;
      }, { passive: false });
    }
  }

  /** Call once per frame to snapshot input state */
  update(): void {
    const m = this.state.mouse;
    m.x = this.rawX;
    m.y = this.rawY;

    // Reset per-frame flags before promoting new events
    m.leftJustPressed = false;
    m.leftJustReleased = false;
    m.rightJustPressed = false;
    m.leftDoubleClick = false;
    m.leftPressSequence = undefined;
    m.leftPressPointerId = undefined;
    m.leftReleaseSequence = undefined;
    m.leftReleasePointerId = undefined;
    m.rightPressSequence = undefined;
    m.rightPressPointerId = undefined;

    // Promote first event of each type to InputState flags (backward compat)
    // InputProcessor will handle the full array separately.
    for (const evt of this.pendingMouseEvents) {
      if (evt.kind === 'pointer' && evt.type === 'leftdown' && !m.leftJustPressed) {
        m.leftJustPressed = true;
        m.leftPressSequence = evt.sequence;
        m.leftPressPointerId = evt.pointerId;
        m.leftPressX = evt.x;
        m.leftPressY = evt.y;
        m.dragStartX = evt.x;
        m.dragStartY = evt.y;
        m.isDragging = false;
        m.fromTouch = evt.source === 'touch';
      }
      if (evt.kind === 'pointer' && evt.type === 'leftup' && !m.leftJustReleased) {
        m.leftJustReleased = true;
        m.leftReleaseSequence = evt.sequence;
        m.leftReleasePointerId = evt.pointerId;
        m.leftReleaseX = evt.x;
        m.leftReleaseY = evt.y;
      }
      if (evt.kind === 'pointer' && evt.type === 'rightdown' && !m.rightJustPressed) {
        m.rightJustPressed = true;
        m.rightPressSequence = evt.sequence;
        m.rightPressPointerId = evt.pointerId;
        m.rightPressX = evt.x;
        m.rightPressY = evt.y;
      }
      if (evt.kind === 'pointer' && evt.isDouble && !m.leftDoubleClick) {
        m.leftDoubleClick = true;
      }
    }

    if (this.rawLeftDown && !m.isDragging) {
      const dx = m.x - m.dragStartX;
      const dy = m.y - m.dragStartY;
      const threshold = isTouchDevice ? 400 : 100; // 20px touch, 10px mouse
      if (dx * dx + dy * dy > threshold) {
        m.isDragging = true;
      }
    }

    m.leftDown = this.rawLeftDown;
    m.rightDown = this.rawRightDown;

    this.prevLeftDown = this.rawLeftDown;
    this.prevRightDown = this.rawRightDown;

    this.state.keys = new Set(this.rawKeysDown);
    this.state.keysJustPressed = new Set(this.rawKeysJustPressed);
    this.rawKeysJustPressed.clear();

    this.state.shiftHeld = this.rawKeysDown.has('ShiftLeft') || this.rawKeysDown.has('ShiftRight');
    this.state.ctrlHeld = this.rawKeysDown.has('ControlLeft') || this.rawKeysDown.has('ControlRight');
    this.state.altHeld = this.rawKeysDown.has('AltLeft') || this.rawKeysDown.has('AltRight');
  }

  /** Reset per-frame flags (call at end of frame) */
  lateUpdate(): void {
    const m = this.state.mouse;
    if (m.leftJustReleased) {
      m.isDragging = false;
    }
  }

  /** Read pending mouse events without draining. InputProcessor calls this. */
  get rawEvents(): ReadonlyArray<OrderedInputEvent> {
    return this.pendingMouseEvents;
  }

  /** Drain all pending events. Called by InputProcessor after it has consumed them. */
  clearPendingEvents(): void {
    this.pendingMouseEvents.length = 0;
  }

  /** Drop gestures and held keys when pausing or losing the active browser tab. */
  clearTransientState(): void {
    const interruptedPointers = [...(this.activePointers?.entries() ?? [])];
    this.pendingMouseEvents.length = 0;
    this.activePointers?.clear();
    this.lastClickTime = Number.NEGATIVE_INFINITY;
    this.lastClick = null;
    this.rawKeysDown.clear();
    this.rawKeysJustPressed.clear();
    this.rawLeftDown = false;
    this.rawRightDown = false;
    this.prevLeftDown = false;
    this.prevRightDown = false;
    this.touchStarted2Fingers = false;
    this.state.keys.clear();
    this.state.keysJustPressed.clear();
    this.state.shiftHeld = false;
    this.state.ctrlHeld = false;
    this.state.altHeld = false;
    this.state.mouse.leftDown = false;
    this.state.mouse.rightDown = false;
    this.state.mouse.leftJustPressed = false;
    this.state.mouse.rightJustPressed = false;
    this.state.mouse.leftJustReleased = false;
    this.state.mouse.leftDoubleClick = false;
    this.state.mouse.isDragging = false;
    for (const [pointerId, source] of interruptedPointers) {
      this.pushPointerEvent('cancel', this.rawX, this.rawY, performance.now(), pointerId, source, { shift: false, ctrl: false, alt: false });
    }
  }

  /** Remove all event listeners. Call when the game is destroyed. */
  destroy(): void {
    for (const { target, event, handler } of this.handlers) {
      target.removeEventListener(event, handler);
    }
    this.handlers.length = 0;
  }

  /** Remove the exact browser event claimed by a UI/minimap adapter. */
  consumeEvent(sequence: number | undefined): void {
    if (sequence === undefined) return;
    for (let i = this.pendingMouseEvents.length - 1; i >= 0; i--) {
      const evt = this.pendingMouseEvents[i];
      if (evt.sequence === sequence) {
        this.pendingMouseEvents.splice(i, 1);
        return;
      }
    }
  }
}
