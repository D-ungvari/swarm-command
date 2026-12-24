import type { ControlStats } from '../training/ControlStats';
import { ON_TIME_MARGIN, type MacroReport, type MacroTracker } from '../training/MacroTracker';

const STYLE = `
#coach { position:fixed; left:12px; top:76px; z-index:9; width:226px; font:13px 'Segoe UI',Roboto,Arial,sans-serif; color:#cfe0f3; user-select:none; font-variant-numeric:tabular-nums;
  background:rgba(6,12,20,.78); border:1px solid rgba(120,165,215,.28); border-radius:4px; }
#coach header { display:flex; justify-content:space-between; padding:7px 10px; cursor:pointer; color:#fff; font-weight:600; }
#coach header::after { content:'Hide'; font-weight:400; color:#8fa9c6; } #coach.folded header::after { content:'Show'; } #coach.folded ol { display:none; }
#coach ol { list-style:none; margin:0; padding:0 4px 6px; }
#coach li { display:grid; grid-template-columns:24px 1fr auto auto; gap:7px; padding:3px 6px; border-radius:3px; }
#coach li span:first-child { color:#8fa9c6; text-align:right; } #coach li.done { color:#8197af; }
#coach li.next { background:rgba(90,160,235,.2); color:#fff; } #coach b { font-weight:600; min-width:32px; text-align:right; }
.coach-good { color:#6fe08a; } .coach-late { color:#ffb545; } .coach-bad { color:#ff6a55; }
.scenario-countdown #coach { display:none; }
`;

export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
const tone = (late: number): string => late <= ON_TIME_MARGIN ? 'coach-good' : late <= 20 ? 'coach-late' : 'coach-bad';
const signed = (late: number): string => `${late >= 0 ? '+' : '-'}${Math.abs(Math.round(late))}s`;

/** The build order beside the match: what is next, when the reference starts it, and how far off you are. */
export class CoachPanel {
  private readonly root = document.createElement('div');
  private readonly list = document.createElement('ol');
  private last = '';

  constructor(container: HTMLElement, private readonly tracker: MacroTracker) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
    this.root.id = 'coach';
    const header = document.createElement('header');
    header.textContent = tracker.order?.name ?? '';
    header.addEventListener('click', () => this.root.classList.toggle('folded'));
    this.root.append(header, this.list);
    container.appendChild(this.root);
  }

  update(time: number): void {
    const { order, done, nextStep } = this.tracker;
    if (!order) return;
    // Two finished steps for feedback, then what lies ahead
    const from = nextStep < 0 ? Math.max(0, order.steps.length - 3) : Math.max(0, nextStep - 2);
    const html = order.steps.slice(from, from + 7).map((step, k) => {
      const i = from + k;
      const at = done[i];
      const late = (at ?? time) - step.time;
      const note = at !== null ? `<b class="${tone(late)}">${signed(late)}</b>` : i === nextStep && late > 0 ? `<b class="${tone(late)}">${signed(late)}</b>` : '<b></b>';
      return `<li class="${at !== null ? 'done' : i === nextStep ? 'next' : ''}"><span>${step.supply}</span><span>${step.label}</span><span>${clock(step.time)}</span>${note}</li>`;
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
      : row('Control groups', 'Never used. Ctrl + number sets one', 'coach-bad'),
    controls.views > 0 ? row('Saved views', `${perMinute(controls.views)} jumps per minute`) : row('Saved views', 'Never used. Ctrl + F5 saves one', 'coach-late'),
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
  if (report.steps.length > 0) {
    const onTime = steps.filter((step) => step.done! - step.target <= ON_TIME_MARGIN).length;
    rows.push(row('Build steps on time', `${onTime} of ${report.steps.length}`));
    const worst = steps.reduce<(typeof steps)[number] | null>((a, b) => (!a || b.done! - b.target > a.done! - a.target ? b : a), null);
    if (worst && worst.done! - worst.target > ON_TIME_MARGIN) rows.push(row('Latest step', `${worst.label}, ${signed(worst.done! - worst.target)}`));
  }
  return rows.join('');
}
