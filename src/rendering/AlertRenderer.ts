const FONT = "'Segoe UI', Roboto, Arial, sans-serif";

/** Timed messages: match alerts near the top, order problems just above the console. */
export class AlertRenderer {
  private readonly panel = document.createElement('div');
  private readonly warning = document.createElement('div');
  private hideTime = 0;
  private warnUntil = 0;

  constructor(container: HTMLElement) {
    this.panel.id = 'alert-panel';
    this.panel.style.cssText = `position:fixed;top:16%;left:50%;transform:translateX(-50%);display:none;z-index:50;pointer-events:none;user-select:none;
      font:700 22px ${FONT};letter-spacing:1px;color:#ff6a58;text-shadow:0 0 14px rgba(255,50,30,.7),0 2px 4px #000;`;
    this.warning.id = 'order-warning';
    this.warning.style.cssText = `position:fixed;bottom:258px;left:50%;transform:translateX(-50%);display:none;z-index:50;pointer-events:none;user-select:none;
      font:600 17px ${FONT};color:#ffd35c;text-shadow:0 0 8px #000,0 1px 3px #000;`;
    container.append(this.panel, this.warning);
  }

  show(text: string, duration: number, gameTime: number): void {
    this.panel.textContent = text;
    this.panel.style.display = 'block';
    this.hideTime = gameTime + duration;
  }

  /** Tell the player why an order did nothing. */
  warn(text: string, gameTime: number): void {
    this.warning.textContent = text;
    this.warning.style.display = 'block';
    this.warning.animate?.([{ opacity: 0.4 }, { opacity: 1 }], 120);
    this.warnUntil = gameTime + 2;
  }

  update(gameTime: number): void {
    if (this.hideTime > 0 && gameTime >= this.hideTime) { this.panel.style.display = 'none'; this.hideTime = 0; }
    if (this.warnUntil > 0 && gameTime >= this.warnUntil) { this.warning.style.display = 'none'; this.warnUntil = 0; }
  }
}
