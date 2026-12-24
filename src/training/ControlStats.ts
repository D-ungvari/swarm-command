import type { ControlAction } from './ControlDrill';

/** Counts how a match was steered: control groups, saved views and the minimap. */
export class ControlStats {
  recalls = 0;
  views = 0;
  minimapJumps = 0;
  private readonly groups = new Set<number>();

  record(action: ControlAction, index: number): void {
    if (action === 'view') { this.views++; return; }
    // The second tap of a double tap belongs to the first
    if (action === 'recall') this.recalls++;
    this.groups.add(index);
  }

  get groupsUsed(): number { return this.groups.size; }
}
