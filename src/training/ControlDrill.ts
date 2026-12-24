export type ControlAction = 'recall' | 'centre' | 'view';
export interface DrillTask { action: ControlAction; index: number; name: string }
export interface DrillPrompt { tasks: readonly DrillTask[] }

/** What the drill can ask for, by control group number and saved-view slot. */
export interface DrillTargets { groups: ReadonlyArray<{ index: number; name: string }>; views: ReadonlyArray<{ index: number; name: string }> }

const PROMPTS = 24;
/** Average seconds per key press that still earn full marks, and that earn none. */
const FAST = 0.75;
const SLOW = 3;
const MISS_COST = 3;

/**
 * Reaction drill for control groups and saved views. It asks for groups first, then mixes in views and
 * double taps, and ends with the pair that matters in a match: jump to a view, then grab the group there.
 */
export class ControlDrill {
  readonly prompts: readonly DrillPrompt[];
  misses = 0;
  private current = 0;
  private step = 0;
  private startedAt = 0;
  private spent = 0;
  private last: { action: ControlAction; index: number } | null = null;

  constructor(targets: DrillTargets, random: () => number = Math.random) {
    this.prompts = makePrompts(targets, random);
  }

  get index(): number { return this.current; }
  get prompt(): DrillPrompt | null { return this.prompts[this.current] ?? null; }
  /** How many keys of the current prompt are already done. */
  get progress(): number { return this.step; }
  get finished(): boolean { return this.current >= this.prompts.length; }

  start(time: number): void { this.startedAt = time; }

  /** Feed one key press. Returns whether it was the one asked for. */
  press(action: ControlAction, index: number, time: number): 'right' | 'wrong' | 'ignored' {
    const wanted = this.prompt?.tasks[this.step];
    if (!wanted) return 'ignored';
    const before = this.last;
    this.last = { action, index };
    // The first tap of a double tap, and a second tap on a group just recalled, are not mistakes
    if (wanted.action === 'centre' && action === 'recall' && index === wanted.index) return 'ignored';
    if (action === 'centre' && wanted.action !== 'centre' && before?.index === index && before.action === 'recall' && wanted.index !== index) return 'ignored';
    const fits = index === wanted.index && (action === wanted.action || (wanted.action === 'recall' && action === 'centre'));
    if (!fits) { this.misses++; return 'wrong'; }
    this.step++;
    if (this.step === this.prompt!.tasks.length) {
      this.spent += time - this.startedAt;
      this.startedAt = time;
      this.step = 0;
      this.current++;
    }
    return 'right';
  }

  /** Average seconds per requested key press so far. */
  get average(): number {
    const presses = this.prompts.slice(0, this.current).reduce((sum, prompt) => sum + prompt.tasks.length, 0);
    return presses === 0 ? 0 : this.spent / presses;
  }

  /** 0 to 100, from speed less a penalty for wrong keys. */
  get score(): number {
    const speed = Math.max(0, Math.min(1, (SLOW - this.average) / (SLOW - FAST)));
    return Math.max(0, Math.round(speed * 100 - this.misses * MISS_COST));
  }
}

function makePrompts(targets: DrillTargets, random: () => number): DrillPrompt[] {
  const groups = targets.groups.map(({ index, name }) => ({ index, name }));
  const views = targets.views.map(({ index, name }) => ({ index, name }));
  const prompts: DrillPrompt[] = [];
  const pick = <T>(list: readonly T[], avoid?: T): T => {
    const options = list.length > 1 ? list.filter((item) => item !== avoid) : list;
    return options[Math.min(options.length - 1, Math.floor(random() * options.length))];
  };
  let group: (typeof groups)[number] | undefined;
  let view: (typeof views)[number] | undefined;
  for (let i = 0; i < PROMPTS; i++) {
    const roll = random();
    const phase = i < PROMPTS / 3 ? 0 : i < (PROMPTS * 2) / 3 ? 1 : 2;
    if (phase === 1 && roll < 0.55) {
      view = pick(views, view);
      prompts.push({ tasks: [{ action: 'view', ...view }] });
      continue;
    }
    group = pick(groups, group);
    if (phase === 0 || (phase === 1 && roll < 0.75)) {
      prompts.push({ tasks: [{ action: 'recall', ...group }] });
    } else if (phase === 1) {
      prompts.push({ tasks: [{ action: 'centre', ...group }] });
    } else {
      view = pick(views, view);
      prompts.push({ tasks: [{ action: 'view', ...view }, { action: 'recall', ...group }] });
    }
  }
  return prompts;
}
