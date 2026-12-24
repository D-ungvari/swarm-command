import type { ControlDrill, DrillTask } from '../training/ControlDrill';

const STYLE = `
#drill { position:fixed; left:50%; top:92px; transform:translateX(-50%); z-index:31; min-width:340px; padding:14px 26px 12px; text-align:center; pointer-events:none; user-select:none;
  font:15px 'Segoe UI',Roboto,Arial,sans-serif; color:#cfe0f3; background:rgba(6,12,20,.86); border:1px solid rgba(120,165,215,.35); border-radius:6px; }
#drill .tasks { display:flex; justify-content:center; gap:26px; } #drill .task.done { opacity:.3; }
#drill kbd { display:inline-block; min-width:44px; padding:5px 10px; margin:0 3px 7px; font:700 28px/1.2 'Segoe UI',Roboto,Arial,sans-serif; color:#fff;
  background:#1c3350; border:1px solid #5fa8e8; border-bottom-width:4px; border-radius:6px; }
#drill .foot { margin-top:10px; font-size:13px; color:#8fa9c6; font-variant-numeric:tabular-nums; }
.scenario-countdown #drill { display:none; }
`;

const caps = ({ action, index }: DrillTask): string =>
  action === 'view' ? `<kbd>F${index + 5}</kbd>` : action === 'centre' ? `<kbd>${index}</kbd><kbd>${index}</kbd>` : `<kbd>${index}</kbd>`;

/** Shows the key the hotkey drill is waiting for. */
export class DrillPanel {
  private readonly root = document.createElement('div');
  private last = '';

  constructor(container: HTMLElement, private readonly drill: ControlDrill) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
    this.root.id = 'drill';
    container.appendChild(this.root);
  }

  update(): void {
    const { prompt, progress, index, prompts, average, misses } = this.drill;
    if (!prompt) { this.root.style.display = 'none'; return; }
    const tasks = prompt.tasks.map((task, i) => `<div class="task${i < progress ? ' done' : ''}">${caps(task)}<div>${task.name}</div></div>`).join('');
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
