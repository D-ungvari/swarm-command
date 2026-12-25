import { createOptions } from './OptionsPanel';

export interface PauseHooks { onResume(): void; onHotkeys(): void; onLeave(): void; onRestart?: () => void }

/** Shown while the match is paused: resume, options, hotkeys, leave. */
export class PauseMenu {
  private readonly root = document.createElement('div');
  private readonly main = document.createElement('div');
  private readonly options = document.createElement('div');
  private readonly box = document.createElement('div');

  constructor(container: HTMLElement, leaveLabel: string, hooks: PauseHooks) {
    this.root.id = 'pause-menu';
    this.root.className = 'layer';
    const { box } = this;
    box.className = 'box plate';
    const button = (parent: HTMLElement, label: string, action: () => void, main = false): void => {
      const node = document.createElement('button');
      node.className = main ? 'btn main' : 'btn';
      node.textContent = label;
      node.addEventListener('click', () => { node.blur(); action(); });
      parent.appendChild(node);
    };
    this.main.innerHTML = '<h2>Paused</h2><p>The match waits for you.</p>';
    const stack = document.createElement('div');
    stack.className = 'stack';
    button(stack, 'Resume', hooks.onResume, true);
    if (hooks.onRestart) button(stack, 'Start over', hooks.onRestart);
    button(stack, 'Options', () => this.page(true));
    button(stack, 'Hotkeys', hooks.onHotkeys);
    button(stack, leaveLabel, hooks.onLeave);
    this.main.appendChild(stack);
    this.options.innerHTML = '<h2>Options</h2><p>Changes are saved right away.</p>';
    this.options.appendChild(createOptions(true));
    button(this.options, 'Back', () => this.page(false));
    box.append(this.main, this.options);
    this.root.appendChild(box);
    container.appendChild(this.root);
    this.page(false);
  }

  private page(options: boolean): void {
    this.main.hidden = options;
    this.options.hidden = !options;
    this.box.classList.toggle('wide', options);
  }

  show(visible: boolean): void {
    if (this.root.classList.contains('shown') === visible) return;
    this.root.classList.toggle('shown', visible);
    if (visible) this.page(false);
  }
}
