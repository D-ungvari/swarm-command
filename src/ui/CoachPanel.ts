import { getKeymap } from '../input/Keymap';
import type { ControlStats } from '../training/ControlStats';
import { ON_TIME_MARGIN, type MacroReport, type MacroTracker } from '../training/MacroTracker';

export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
const tone = (late: number): string => late <= ON_TIME_MARGIN ? 'coach-good' : late <= 20 ? 'coach-late' : 'coach-bad';
const signed = (late: number): string => `${late >= 0 ? '+' : '-'}${Math.abs(late) < 99.5 ? `${Math.abs(Math.round(late))}s` : clock(Math.abs(late))}`;

/** The build order beside the match: what is next, when the reference starts it, and how far off you are. */
export class CoachPanel {
  private readonly root = document.createElement('div');
  private readonly list = document.createElement('ol');
  private last = '';

  constructor(container: HTMLElement, private readonly tracker: MacroTracker) {
    this.root.id = 'coach';
    const header = document.createElement('header');
    header.textContent = tracker.order?.name ?? '';
    header.addEventListener('click', () => this.root.classList.toggle('folded'));
    this.root.append(header, this.list);
    container.appendChild(this.root);
  }

  update(time: number): void {
    const { order, done } = this.tracker;
    if (!order) return;
    const nextStep = this.tracker.nextStep(time);
    // Two finished steps for feedback, then what lies ahead
    const from = nextStep < 0 ? Math.max(0, order.steps.length - 3) : Math.max(0, nextStep - 2);
    const html = order.steps.slice(from, from + 7).map((step, k) => {
      const i = from + k;
      const at = done[i];
      const late = (at ?? time) - step.time;
      const leftOut = this.tracker.leftOut(i, time);
      const note = leftOut ? '<b class="coach-bad">left out</b>' : at !== null ? `<b class="${tone(late)}">${signed(late)}</b>` : i === nextStep && late > 0 ? `<b class="${tone(late)}">${signed(late)}</b>` : '<b></b>';
      return `<li class="${at !== null || leftOut ? 'done' : i === nextStep ? 'next' : ''}"><span>${step.supply}</span><span>${step.label}</span><span>${clock(step.time)}</span>${note}</li>`;
    }).join('');
    if (html === this.last) return;
    this.last = html;
    this.list.innerHTML = html;
  }
}

const row = (label: string, value: string, cls = ''): string => `<div class="over-row"><span>${label}</span><b class="${cls}">${value}</b></div>`;

/** How the match was steered: control groups, saved views, minimap. */
export function controlReportHtml(controls: ControlStats, seconds: number): string {
  const perMinute = (count: number): string => (count / Math.max(1, seconds / 60)).toFixed(1);
  return [
    controls.recalls > 0
      ? row('Control groups', `${controls.groupsUsed} used, ${perMinute(controls.recalls)} recalls per minute`)
      : row('Control groups', `Never used. ${getKeymap().label('controlgroupassign1') || 'A right hotkey'} sets the first`, 'coach-bad'),
    controls.views > 0 ? row('Saved views', `${perMinute(controls.views)} jumps per minute`) : row('Saved views', `Never used. ${getKeymap().label('camerasave0') || 'A right-click on the strip'} saves one`, 'coach-late'),
    row('Minimap jumps', String(controls.minimapJumps)),
  ].join('');
}

/** Macro section of the end screen. */
export function macroReportHtml(report: MacroReport, zerg: boolean): string {
  const rows = [
    row('Supply blocked', clock(report.supplyBlocked), report.supplyBlocked < 15 ? 'coach-good' : report.supplyBlocked < 45 ? 'coach-late' : 'coach-bad'),
    zerg ? row('Larva capped', clock(report.larvaWasted)) : row('Command centers idle', clock(report.townHallIdle)),
    ...(report.energyWasted > 0 ? [row('Orbital energy unused', clock(report.energyWasted))] : []),
    row('Idle worker time', clock(report.idleWorkerSeconds)),
    row('Average unspent', `${Math.round(report.averageMinerals)} minerals, ${Math.round(report.averageGas)} gas`),
  ];
  if (report.workersByMinute.length > 0) rows.push(row('Workers each minute', report.workersByMinute.slice(0, 10).join(', ')));
  const steps = report.steps.filter((step) => step.done !== null);
  // Only what was due while there was a base to build it
  const due = report.steps.filter((step) => step.done !== null || step.target + ON_TIME_MARGIN <= report.standing);
  if (due.length > 0) {
    const onTime = steps.filter((step) => step.done! - step.target <= ON_TIME_MARGIN).length;
    rows.push(row('Build steps on time', `${onTime} of ${due.length}`));
    const worst = steps.reduce<(typeof steps)[number] | null>((a, b) => (!a || b.done! - b.target > a.done! - a.target ? b : a), null);
    if (worst && worst.done! - worst.target > ON_TIME_MARGIN) rows.push(row('Latest step', `${worst.label}, ${signed(worst.done! - worst.target)}`));
  }
  return rows.join('');
}
