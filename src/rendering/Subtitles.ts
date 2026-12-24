const KEY = 'swarm-subtitles';

export const subtitlesOn = (): boolean => localStorage.getItem(KEY) === 'on';
export function setSubtitles(on: boolean): void { localStorage.setItem(KEY, on ? 'on' : 'off'); }

/** The words of the latest line, for as long as it is spoken. */
export class Subtitles {
  private readonly panel = document.createElement('div');
  private timer = 0;

  constructor(container: HTMLElement) {
    this.panel.id = 'subtitles';
    container.append(this.panel);
  }

  show(who: 'unit' | 'announcer', words: string, seconds: number): void {
    if (!words || !subtitlesOn()) return;
    window.clearTimeout(this.timer);
    this.panel.textContent = words;
    this.panel.className = `shown ${who}`;
    this.timer = window.setTimeout(() => { this.panel.className = ''; }, seconds * 1000 + 500);
  }
}
