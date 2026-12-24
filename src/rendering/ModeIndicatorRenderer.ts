/** One line above the console that says what the next click will do. */
export class ModeIndicatorRenderer {
  private readonly el = document.createElement('div');

  constructor(container: HTMLElement) {
    this.el.id = 'mode-indicator';
    this.el.style.cssText = `position:fixed;left:50%;bottom:222px;transform:translateX(-50%);padding:5px 16px;z-index:10;display:none;
      font:600 14px 'Segoe UI',Roboto,Arial,sans-serif;color:#e8f4ff;background:rgba(6,12,20,.72);border-radius:3px;pointer-events:none;user-select:none;`;
    container.appendChild(this.el);
  }

  update(text: string): void {
    if (this.el.textContent !== text) this.el.textContent = text;
    this.el.style.display = text ? 'block' : 'none';
  }

  showPaused(): void { this.update('Paused. Press Esc to resume.'); }
}
