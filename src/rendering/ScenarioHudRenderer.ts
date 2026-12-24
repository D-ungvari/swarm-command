const node = (tag: string, className: string, parent: HTMLElement): HTMLElement => {
  const el = document.createElement(tag);
  el.className = className;
  parent.appendChild(el);
  return el;
};

/** Drill briefing with its countdown, then the objective and clock at the top of the screen. */
export class ScenarioHudRenderer {
  private readonly panel = document.createElement('div');
  private readonly title: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly countdown = document.createElement('div');
  private readonly number: HTMLElement;
  private readonly briefing: { title: HTMLElement; goal: HTMLElement; tips: HTMLElement };
  private readonly go = document.createElement('div');
  private lastSecond = -1;

  constructor(container: HTMLElement) {
    this.panel.id = 'scenario-hud';
    this.title = node('b', '', this.panel);
    this.objective = node('div', '', this.panel);
    this.timer = node('div', 'time', this.panel);
    this.countdown.id = 'countdown';
    const title = node('h2', '', this.countdown);
    const goal = node('div', 'goal', this.countdown);
    this.number = node('div', 'number', this.countdown);
    this.briefing = { title, goal, tips: node('ul', '', this.countdown) };
    node('div', 'skip', this.countdown).innerHTML = '<kbd>Space</kbd> starts now';
    this.go.id = 'go-flash';
    this.go.textContent = 'Go';
    container.append(this.panel, this.countdown, this.go);
  }

  /** Returns true while the countdown runs. */
  updateCountdown(remaining: number, scenarioTitle: string, objectiveLabel: string, tips: string[]): boolean {
    if (remaining <= 0) {
      if (this.lastSecond >= 0) { this.countdown.style.display = 'none'; this.lastSecond = -1; this.flash(); }
      return false;
    }
    if (this.lastSecond < 0) {
      this.countdown.style.display = 'flex';
      this.briefing.title.textContent = scenarioTitle;
      this.briefing.goal.textContent = objectiveLabel;
      this.briefing.tips.replaceChildren(...tips.map((tip) => { const li = document.createElement('li'); li.textContent = tip; return li; }));
    }
    const seconds = Math.ceil(remaining);
    if (seconds !== this.lastSecond) {
      this.lastSecond = seconds;
      this.number.textContent = String(seconds);
      this.number.classList.toggle('soon', seconds <= 3);
      this.number.animate?.([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    }
    return true;
  }

  private flash(): void {
    this.go.style.display = 'flex';
    const fade = this.go.animate?.([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.35)' }], { duration: 700, easing: 'ease-out' });
    if (fade) fade.onfinish = () => { this.go.style.display = 'none'; }; else this.go.style.display = 'none';
  }

  update(title: string, objectiveLabel: string, gameTime: number, timeLimit?: number): void {
    const set = (el: HTMLElement, text: string): void => { if (el.textContent !== text) el.textContent = text; };
    set(this.title, title);
    set(this.objective, objectiveLabel);
    const left = timeLimit ? Math.max(0, Math.ceil(timeLimit - gameTime)) : -1;
    set(this.timer, left < 0 ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    this.timer.classList.toggle('short', left >= 0 && left <= 10);
  }

  show(): void { this.panel.style.display = 'block'; }

  hide(): void {
    this.panel.style.display = this.countdown.style.display = this.go.style.display = 'none';
    this.lastSecond = -1;
  }
}
