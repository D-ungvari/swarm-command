const LABELS = ['F5', 'F6', 'F7', 'F8'];

/** Strip above the minimap showing which camera views are stored. */
export class CameraSlotsRenderer {
  private readonly slots: HTMLDivElement[] = [];

  constructor(container: HTMLElement, onRecall: (slot: number) => void, onSave: (slot: number) => void) {
    const strip = document.createElement('div');
    strip.id = 'camera-slots';
    strip.title = 'Camera locations: click to go there, right-click to save the current view';
    LABELS.forEach((label, slot) => {
      const el = document.createElement('div');
      el.textContent = label;
      el.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        if (event.button === 2) onSave(slot); else onRecall(slot);
      });
      el.addEventListener('contextmenu', (event) => event.preventDefault());
      this.slots.push(el);
      strip.appendChild(el);
    });
    container.appendChild(strip);
  }

  saved(slot: number): void {
    this.slots[slot].classList.add('saved');
    this.flash(slot, '#7cff9a');
  }

  recalled(slot: number): void { this.flash(slot, '#8fd0ff'); }

  /** Nothing stored here yet. */
  empty(slot: number): void { this.flash(slot, '#ff6a5a'); }

  private flash(slot: number, color: string): void {
    this.slots[slot].animate([{ background: color, color: '#000' }, {}], { duration: 380, easing: 'ease-out' });
  }
}
