/**
 * Holds the mouse inside the match, as StarCraft II does, so that the screen edge always scrolls.
 *
 * A page can only hold the mouse by locking it, which takes the browser's pointer away: events then carry movement but no place and all go to
 * the locked element. So this keeps a cursor of its own, and hands each event on to whatever lies under it. Everything else in the game goes
 * on listening as before.
 */
export interface CaptureHooks {
  /** Whether the match is being played: not paused, not over, nothing open over it. */
  wanted(): boolean;
  /** The browser gave the mouse back on its own: Escape, or another window. */
  onLost(): void;
}

const HOVER = 'hover';

export class CursorCapture {
  private x = 0;
  private y = 0;
  private under: Element | null = null;
  private pressed: Element | null = null;
  private downOn: Element | null = null;
  private locked = false;
  /** We let go ourselves, so it is no loss. */
  private releasing = false;
  private image = '';
  private readonly cursor = document.createElement('div');
  private readonly undo: Array<() => void> = [];

  constructor(private readonly root: HTMLElement, private readonly hooks: CaptureHooks) {
    this.cursor.id = 'held-cursor';
    this.cursor.hidden = true;
    root.appendChild(this.cursor);
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu', 'wheel']) {
      this.on(window, type, (event) => this.redirect(event), true);
    }
    // Any press in the match takes hold again, and so does the click on Resume
    this.on(window, 'pointerdown', (event) => this.take(event as PointerEvent), false);
    this.on(window, 'click', (event) => this.take(event as PointerEvent), false);
    this.on(document, 'pointerlockchange', () => this.changed(), false);
  }

  get held(): boolean { return this.locked; }

  /** Once a frame: let go where the mouse is needed elsewhere, and keep the cursor's picture right. */
  update(): void {
    if (!this.locked) return;
    if (!this.hooks.wanted()) { this.release(); return; }
    this.picture();
  }

  destroy(): void {
    this.release();
    for (const undo of this.undo) undo();
    this.cursor.remove();
  }

  private on(target: EventTarget, type: string, handler: (event: Event) => void, capture: boolean): void {
    const options = { capture, passive: false };
    target.addEventListener(type, handler, options);
    this.undo.push(() => target.removeEventListener(type, handler, options));
  }

  private take(event: PointerEvent): void {
    // A click made by a key has no place
    if (!event.isTrusted || this.locked || event.pointerType === 'touch' || (event.type === 'click' && event.detail === 0) || !this.hooks.wanted()) return;
    if (!this.root.contains(event.target as Node)) return;
    this.x = event.clientX;
    this.y = event.clientY;
    // Refused for a moment after Escape; the next press asks again
    try { void (this.root.requestPointerLock() as unknown as Promise<void> | undefined)?.catch(() => undefined); } catch { /* not to be had */ }
  }

  private release(): void {
    if (!this.locked) return;
    this.releasing = true;
    document.exitPointerLock();
  }

  private changed(): void {
    const locked = document.pointerLockElement === this.root;
    if (locked === this.locked) return;
    this.locked = locked;
    this.cursor.hidden = !locked;
    if (locked) { this.releasing = false; this.move(); this.picture(); return; }
    this.hover(null);
    this.pressed = this.downOn = null;
    const own = this.releasing;
    this.releasing = false;
    if (!own && this.hooks.wanted()) this.hooks.onLost();
  }

  private redirect(event: Event): void {
    if (!this.locked || !event.isTrusted) return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
    const mouse = event as PointerEvent;
    // Each movement is told twice, as a pointer's and as a mouse's; one of them counts
    if (event.type === 'mousemove' || event.type === 'mousedown' || event.type === 'mouseup' || event.type === 'click' || event.type === 'auxclick' || event.type === 'dblclick') return;
    if (event.type === 'pointermove') {
      this.x = Math.max(0, Math.min(window.innerWidth - 1, this.x + mouse.movementX));
      this.y = Math.max(0, Math.min(window.innerHeight - 1, this.y + mouse.movementY));
      this.move();
    }
    const over = document.elementFromPoint(this.x, this.y) ?? this.root;
    this.hover(over);
    // A drag that began on the battlefield stays with it over the console, as a captured pointer would
    const dragged = this.downOn instanceof HTMLCanvasElement && (event.type === 'pointerup' || (event.type === 'pointermove' && mouse.buttons !== 0));
    const target = dragged ? this.downOn! : over;
    if (event.type === 'pointerdown') this.downOn = over;

    const init = {
      bubbles: true, cancelable: true, composed: true, view: window, detail: mouse.detail, clientX: this.x, clientY: this.y,
      button: mouse.button, buttons: mouse.buttons, shiftKey: mouse.shiftKey, ctrlKey: mouse.ctrlKey, altKey: mouse.altKey, metaKey: mouse.metaKey,
    };
    if (event.type === 'wheel') {
      const wheel = event as WheelEvent;
      target.dispatchEvent(new WheelEvent('wheel', { ...init, deltaX: wheel.deltaX, deltaY: wheel.deltaY, deltaMode: wheel.deltaMode }));
      return;
    }
    if (event.type === 'contextmenu') { target.dispatchEvent(new MouseEvent('contextmenu', init)); return; }
    const pointer = { ...init, pointerId: mouse.pointerId, pointerType: 'mouse', isPrimary: true };
    target.dispatchEvent(new PointerEvent(event.type, pointer));
    // Buttons that listen for a click need it made for them
    if (event.type === 'pointerdown' && mouse.button === 0) this.pressed = target.closest('button, a, [role="button"], li, time');
    if (event.type === 'pointerup' && mouse.button === 0) {
      if (this.pressed?.contains(target)) (this.pressed as HTMLElement).dispatchEvent(new MouseEvent('click', init));
      this.pressed = null;
    }
  }

  /** `:hover` does not follow a locked mouse, and neither do enter and leave. */
  private hover(target: Element | null): void {
    if (target === this.under) return;
    const chain = (from: Element | null): Element[] => {
      const list: Element[] = [];
      for (let node = from; node && node !== this.root; node = node.parentElement) list.push(node);
      return list;
    };
    const before = chain(this.under);
    const after = chain(target);
    for (const node of before) if (!after.includes(node)) { node.classList.remove(HOVER); node.dispatchEvent(new PointerEvent('pointerleave')); }
    for (const node of after) if (!before.includes(node)) { node.classList.add(HOVER); node.dispatchEvent(new PointerEvent('pointerenter')); }
    this.under = target;
  }

  private move(): void {
    this.cursor.style.transform = `translate(${this.x}px, ${this.y}px)`;
  }

  /** The pointer the style sheet would show here, drawn by hand. */
  private picture(): void {
    const target = document.elementFromPoint(this.x, this.y) ?? this.root;
    this.hover(target);
    let css = getComputedStyle(target).cursor;
    // A hand over a button and the like have no picture of ours: the arrow of the match stands in
    if (css !== 'none' && !css.startsWith('url(')) css = getComputedStyle(this.root).cursor;
    if (css === this.image) return;
    this.image = css;
    const [, url, x = '0', y = '0'] = /url\("((?:[^"\\]|\\.)*)"\)(?:\s+(\d+)\s+(\d+))?/.exec(css) ?? [];
    // Where the game shows none, as with a building on the mouse, neither does this
    this.cursor.style.backgroundImage = url ? `url("${url}")` : '';
    this.cursor.style.margin = `-${y}px 0 0 -${x}px`;
  }
}
