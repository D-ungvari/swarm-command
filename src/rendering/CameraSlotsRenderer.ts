import { fonts } from '../ui/theme';

const LABELS = ['F5', 'F6', 'F7', 'F8'];

/** Strip above the minimap showing which camera views are stored. */
export class CameraSlotsRenderer {
  private readonly slots: HTMLDivElement[] = [];

  constructor(container: HTMLElement, onRecall: (slot: number) => void, onSave: (slot: number) => void) {
    const strip = document.createElement('div');
    strip.id = 'camera-slots';
    strip.title = 'Camera locations: click to go there, right-click to save the current view';
    strip.style.cssText = 'position:fixed;left:14px;bottom:246px;width:224px;display:flex;gap:4px;z-index:10;';
    LABELS.forEach((label, slot) => {
      const el = document.createElement('div');
      el.textContent = label;
      el.style.cssText = `flex:1;height:20px;line-height:20px;text-align:center;font:11px/20px ${fonts.family};
        border:1px solid #2b3a4d;background:rgba(5,9,15,.75);color:#4c5f75;cursor:pointer;user-select:none;`;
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
    const el = this.slots[slot];
    el.style.color = '#d8ecff';
    el.style.borderColor = '#5fa8e8';
    this.flash(slot, '#7cff9a');
  }

  recalled(slot: number): void { this.flash(slot, '#8fd0ff'); }

  /** Nothing stored here yet. */
  empty(slot: number): void { this.flash(slot, '#ff6a5a'); }

  private flash(slot: number, color: string): void {
    this.slots[slot].animate([{ background: color, color: '#000' }, { background: 'rgba(5,9,15,.75)' }], { duration: 380, easing: 'ease-out' });
  }
}
