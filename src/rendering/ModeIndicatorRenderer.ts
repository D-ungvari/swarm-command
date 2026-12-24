/** One line above the console that says what the next click will do. */
export class ModeIndicatorRenderer {
  private readonly el = document.createElement('div');

  constructor(container: HTMLElement) {
    this.el.id = 'mode-indicator';
    container.appendChild(this.el);
  }

  update(text: string): void {
    if (this.el.textContent !== text) this.el.textContent = text;
    this.el.style.display = text ? 'block' : 'none';
  }

  showPaused(): void { this.update('Paused. Press Esc to resume.'); }
}
