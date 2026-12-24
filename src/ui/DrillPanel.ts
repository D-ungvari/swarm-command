import type { Keymap } from '../input/Keymap';
import type { ControlDrill, DrillTask } from '../training/ControlDrill';

const caps = (keymap: Keymap, { action, index }: DrillTask): string => {
  const cap = `<kbd>${keymap.label(`${action === 'view' ? 'cameraview' : 'controlgrouprecall'}${index}`) || 'No key'}</kbd>`;
  return action === 'centre' ? cap + cap : cap;
};

/** Shows the key the hotkey drill is waiting for. */
export class DrillPanel {
  private readonly root = document.createElement('div');
  private last = '';

  constructor(container: HTMLElement, private readonly drill: ControlDrill, private readonly keymap: Keymap) {
    this.root.id = 'drill';
    this.root.className = 'plate';
    container.appendChild(this.root);
  }

  update(): void {
    const { prompt, progress, index, prompts, average, misses } = this.drill;
    if (!prompt) { this.root.style.display = 'none'; return; }
    const tasks = prompt.tasks.map((task, i) => `<div class="task${i < progress ? ' done' : ''}">${caps(this.keymap, task)}<div>${task.name}</div></div>`).join('');
    const html = `<div class="tasks">${tasks}</div><div class="foot">${index + 1} of ${prompts.length} · ${average > 0 ? average.toFixed(2) : '-'} s per key · ${misses} wrong</div>`;
    if (html === this.last) return;
    this.last = html;
    this.root.innerHTML = html;
  }

  answer(result: 'right' | 'wrong' | 'ignored'): void {
    if (result === 'ignored') return;
    this.root.animate([{ borderColor: result === 'right' ? '#6fe08a' : '#ff6a55', background: result === 'right' ? 'rgba(24,70,40,.9)' : 'rgba(90,24,18,.9)' }, {}], { duration: 260, easing: 'ease-out' });
  }
}
