import { Difficulty, Faction, UpgradeType } from '../constants';
import { faction, hpCurrent, posX, posY, supplyCost, UNIT_TYPE, WORKER } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import { LEVEL_NAMES } from '../observer/levels';
import { TROUBLE_TEXT, type Report, type Watchdog } from '../observer/Watchdog';
import { getAIState } from '../systems/AISystem';
import type { PlayerResources } from '../types';
import { clock } from './CoachPanel';

export const OBSERVER_SPEEDS = [0.5, 1, 2, 4, 8] as const;
const SHOWN = 80;

/** The two computer players of a match without a human. The same number plays the same match again. */
export interface ObserverSetup { terran: Difficulty; zerg: Difficulty; home: Faction.Terran | Faction.Zerg; number: number; mapName: string; terranPlan: string; zergPlan: string }
export type Side = Faction.Terran | Faction.Zerg;
/** Whose fog of war is on screen; null lifts it. */
export type Sight = Side | null;

export interface ObserverHooks {
  onSight(sight: Sight): void;
  onSpeed(index: number): void;
  onFollow(follow: boolean): void;
  /** Bring a spot on screen and select the unit if it is still there. */
  onJump(x: number, y: number, eid: number, generation: number): void;
  onPause(): void;
  /** What the spectator is looking at, for a note. */
  onMark(): { x: number; y: number; eid: number; detail: string };
}

interface Note { time: number; x: number; y: number; eid: number; generation: number; detail: string; text: string }

const node = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
};

/** Everything a spectator needs: the score of both sides, the controls, and the list of units that seem confused. */
export class ObserverPanel {
  private readonly score = node('div');
  private readonly list = node('ol');
  private readonly count = node('b');
  private readonly speeds: HTMLButtonElement[];
  private readonly followButton: HTMLButtonElement;
  private pauseOnFinding = false;
  private readonly notes: Note[] = [];
  private lastScore = '';
  private nextCount = 0;
  private readonly banked = { [Faction.Terran]: [0, 0], [Faction.Zerg]: [0, 0] } as Record<Side, [number, number]>;
  private readonly gathered = { [Faction.Terran]: [0, 0], [Faction.Zerg]: [0, 0] } as Record<Side, [number, number]>;
  private readonly income = { [Faction.Terran]: [0, 0], [Faction.Zerg]: [0, 0] } as Record<Side, [number, number]>;
  private incomeSince = 0;

  constructor(container: HTMLElement, private readonly world: World, private readonly watchdog: Watchdog, private readonly setup: ObserverSetup, private readonly hooks: ObserverHooks) {
    this.score.id = 'observer-score';
    const root = node('div');
    root.id = 'observer';
    const choice = <T>(label: string, options: ReadonlyArray<readonly [string, T]>, start: T, pick: (value: T) => void): HTMLButtonElement[] => {
      const line = node('div', 'line');
      line.append(node('span', '', label));
      const group = node('div', 'pick');
      const buttons = options.map(([text, value]) => {
        const button = node('button', '', text);
        button.setAttribute('aria-pressed', String(value === start));
        button.addEventListener('click', () => {
          button.blur();
          for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
          pick(value);
        });
        return button;
      });
      group.append(...buttons);
      line.append(group);
      root.append(line);
      return buttons;
    };
    choice<Sight>('Vision', [['Terran', Faction.Terran], ['All', null], ['Zerg', Faction.Zerg]], null, (sight) => hooks.onSight(sight));
    this.speeds = choice('Speed', OBSERVER_SPEEDS.map((speed, i) => [`${speed}x`, i] as const), 1, (index) => hooks.onSpeed(index));
    [, this.followButton] = choice('Camera', [['Free', false], ['Follow fights', true]], false, (follow) => hooks.onFollow(follow));
    choice('Finding', [['Keep playing', false], ['Pause', true]], false, (pause) => { this.pauseOnFinding = pause; });

    const header = node('header');
    header.append(node('span', '', 'Confused units'), this.count);
    const empty = node('p', '', 'Nobody yet. Units that get stuck, idle or lost are listed here. Click one to see it.');
    const footer = node('footer');
    const mark = node('button', '', 'Add a note');
    mark.title = 'Write down something you noticed at this spot and moment';
    mark.addEventListener('click', () => { mark.blur(); this.addNote(); });
    const copy = node('button', '', 'Copy report');
    copy.addEventListener('click', () => { copy.blur(); void this.copyReport(copy); });
    footer.append(mark, copy);
    root.append(header, empty, this.list, footer, node('small', '', `${setup.mapName}, match ${setup.number}`));
    container.append(this.score, root);
    watchdog.onReport = (report) => this.add(report);
  }

  /** The camera was moved by hand. */
  stopFollowing(): void {
    if (this.followButton.getAttribute('aria-pressed') === 'true') (this.followButton.previousElementSibling as HTMLButtonElement).click();
  }

  showSpeed(index: number): void { this.speeds.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index))); }

  private entry(time: number, owner: number, text: string): HTMLLIElement {
    const item = node('li', owner === Faction.Zerg ? 'zerg' : owner === Faction.Terran ? 'terran' : 'note');
    item.append(node('time', '', clock(time)), node('span', '', text));
    this.list.prepend(item);
    while (this.list.children.length > SHOWN) this.list.lastElementChild!.remove();
    this.count.textContent = String(this.watchdog.reports.length);
    return item;
  }

  private add(report: Report): void {
    const generation = this.world.generation[report.eid];
    const item = this.entry(report.since, report.owner, `${report.name} ${TROUBLE_TEXT[report.kind]}`);
    item.title = report.detail;
    const jump = (): void => this.hooks.onJump(report.x, report.y, report.eid, generation);
    item.addEventListener('click', () => { this.stopFollowing(); jump(); });
    if (this.pauseOnFinding) { jump(); this.hooks.onPause(); }
  }

  private addNote(): void {
    const at = this.hooks.onMark();
    const note: Note = { ...at, time: this.time, generation: this.world.generation[at.eid] ?? 0, text: '' };
    this.notes.push(note);
    const item = this.entry(note.time, Faction.None, '');
    const input = node('input');
    input.placeholder = 'What did you notice?';
    input.maxLength = 200;
    input.addEventListener('input', () => { note.text = input.value; });
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === 'Escape') input.blur(); });
    item.querySelector('span')!.replaceWith(input);
    item.querySelector('time')!.addEventListener('click', () => { this.stopFollowing(); this.hooks.onJump(note.x, note.y, note.eid, note.generation); });
    input.focus();
  }

  /** Plain text for a bug report. The setup line is what `npm run observe` takes to play the match again. */
  report(): string {
    const { setup } = this;
    const lines = [
      `Swarm Command, AI against AI on ${setup.mapName}. Terran ${LEVEL_NAMES[setup.terran]}, Zerg ${LEVEL_NAMES[setup.zerg]}, ${setup.home === Faction.Zerg ? 'Zerg' : 'Terran'} on the first start, match ${setup.number}, watched to ${clock(this.time)}.`,
      `Builds: Terran ${getAIState(Faction.Terran).plan}, Zerg ${getAIState(Faction.Zerg).plan}.`,
      ...this.notes.map((note) => `${clock(note.time)} NOTE ${note.text || '(no text)'} [${note.detail}]`),
      ...this.watchdog.reports.map((report) => `${clock(report.since)} ${report.name} #${report.eid} ${TROUBLE_TEXT[report.kind]} [${report.kind}: ${report.detail}]`),
    ];
    return lines.join('\n');
  }

  private async copyReport(button: HTMLButtonElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.report());
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Could not copy';
    }
    setTimeout(() => { button.textContent = 'Copy report'; }, 1500);
  }

  private time = 0;

  /** Once per tick: what came in, seen from the bank. */
  countIncome(resources: Record<number, PlayerResources>): void {
    for (const side of [Faction.Terran, Faction.Zerg] as const) {
      const { minerals, gas } = resources[side];
      const bank = this.banked[side];
      this.gathered[side][0] += Math.max(0, minerals - bank[0]);
      this.gathered[side][1] += Math.max(0, gas - bank[1]);
      bank[0] = minerals;
      bank[1] = gas;
    }
  }

  update(time: number, resources: Record<number, PlayerResources>): void {
    this.time = time;
    if (time - this.incomeSince >= 5) {
      for (const side of [Faction.Terran, Faction.Zerg] as const) for (const kind of [0, 1] as const) {
        this.income[side][kind] = (this.gathered[side][kind] / (time - this.incomeSince)) * 60;
        this.gathered[side][kind] = 0;
      }
      this.incomeSince = time;
    }
    const now = performance.now();
    if (now < this.nextCount) return;
    this.nextCount = now + 250;
    const html = `${this.side(Faction.Terran, resources)}<strong>${clock(time)}</strong>${this.side(Faction.Zerg, resources)}`;
    if (html !== this.lastScore) { this.lastScore = html; this.score.innerHTML = html; }
  }

  private side(side: Side, resources: Record<number, PlayerResources>): string {
    let workers = 0;
    let army = 0;
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (faction[eid] !== side || hpCurrent[eid] <= 0) continue;
      if (hasComponents(this.world, eid, WORKER)) workers++; else if (hasComponents(this.world, eid, UNIT_TYPE)) army += supplyCost[eid];
    }
    const { minerals, gas, supplyUsed, supplyProvided, upgrades } = resources[side];
    const [mineralIncome, gasIncome] = this.income[side];
    const levels = side === Faction.Terran
      ? [Math.max(upgrades[UpgradeType.InfantryWeapons], upgrades[UpgradeType.VehicleWeapons], upgrades[UpgradeType.ShipWeapons]), Math.max(upgrades[UpgradeType.InfantryArmor], upgrades[UpgradeType.VehicleArmor])]
      : [Math.max(upgrades[UpgradeType.ZergMelee], upgrades[UpgradeType.ZergRanged], upgrades[UpgradeType.FlyerAttacks]), Math.max(upgrades[UpgradeType.ZergCarapace], upgrades[UpgradeType.FlyerCarapace])];
    const cell = (label: string, value: string, note = ''): string => `<div><small>${label}</small>${value}${note ? `<i>${note}</i>` : ''}</div>`;
    const level = LEVEL_NAMES[side === Faction.Terran ? this.setup.terran : this.setup.zerg];
    return `<section class="${side === Faction.Terran ? 'terran' : 'zerg'}"><b>${side === Faction.Terran ? 'Terran' : 'Zerg'}<small>${level}</small><small>${getAIState(side).opening}</small></b>${[
      cell('Supply', `${Math.ceil(supplyUsed)}/${Math.min(200, supplyProvided)}`), cell('Workers', String(workers)), cell('Army', String(Math.ceil(army))),
      cell('Minerals', String(Math.floor(minerals)), `+${Math.round(mineralIncome)}`), cell('Gas', String(Math.floor(gas)), `+${Math.round(gasIncome)}`),
      cell('Upgrades', levels.join('/')),
    ].join('')}</section>`;
  }

  /** The unit under a report or note, for the camera. */
  static at(world: World, eid: number, generation: number): { x: number; y: number } | null {
    return eid > 0 && world.generation[eid] === generation && hpCurrent[eid] > 0 ? { x: posX[eid], y: posY[eid] } : null;
  }
}
