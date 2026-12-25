import { inTransit } from '../ecs/casting';
import { loadedInto } from '../ecs/components';
import {
  faction, hpCurrent, posX, posY, selected, unitType, buildingType, BUILDING, SELECTABLE,
} from '../ecs/components';
import {
  entityRef, hasComponents, resolveEntityRef, type EntityRef, type World,
} from '../ecs/world';
import { registerEntityLifecycleCleanup } from '../ecs/EntityLifecycle';
import { Faction, MAX_ENTITIES, MAX_LIVE_ENTITIES, TILE_SIZE } from '../constants';
import { kindOf, subgroupsOf, type Subgroup } from './Subgroups';
import type { CameraView } from './CameraView';

export interface ControlGroupSlot {
  count: number;
  types: Record<number, number>;
  eids: number[];
}

export interface CameraCenterRequest {
  x: number;
  y: number;
  revision: number;
}

const controllers = new WeakMap<World, SelectionController>();

registerEntityLifecycleCleanup((world, eid) => {
  controllers.get(world)?.removeDeadEntity(eid);
});

/** Session-owned selection, control groups, subgroup focus, and camera requests. */
export class SelectionController {
  private selection: EntityRef[] = [];
  private readonly groups: EntityRef[][] = Array.from({ length: 10 }, () => []);
  private lastActiveGroup = -1;
  private activeSubgroupIndex = 0;
  /** The kind Tab is on: its place in the order moves when others die. */
  private focusedKind: number | null = null;
  private focusOwner = Faction.Terran;
  private cameraCenter: CameraCenterRequest = { x: 0, y: 0, revision: 0 };
  private pendingRecallFilter: { group: number; type: number } | null = null;
  private bootstrapped = false;

  constructor(private readonly world: World) {}

  /**
   * Import the legacy render bitset once while migrating existing adapters.
   * Game constructs its controller before spawning actors; test and compatibility
   * adapters that first create it after setting selected[] retain their fixture.
   */
  bootstrapFromSelectionView(): void {
    if (this.bootstrapped) return;
    this.bootstrapped = true;
    const initial: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (selected[eid] === 1) initial.push(eid);
    }
    this.selection = this.captureRefs(initial);
    this.writeSelectionView();
  }

  getSelectedEntityIds(): number[] {
    const live: EntityRef[] = [];
    const ids: number[] = [];
    for (const ref of this.selection) {
      const eid = resolveEntityRef(this.world, ref);
      // Passengers drop out; a ship on a Tactical Jump stays selected
      if (eid === null || (loadedInto[eid] > 0 && !inTransit(eid))) continue;
      live.push(ref);
      ids.push(eid);
    }
    if (live.length !== this.selection.length) {
      this.selection = live;
      this.writeSelectionView();
    }
    return ids;
  }

  /** Return the full, living, owned portion of the inspection selection for orders. */
  getCommandableEntityIds(playerFaction: Faction): number[] {
    return this.getSelectedEntityIds().filter((eid) =>
      faction[eid] === playerFaction && hpCurrent[eid] > 0 && hasComponents(this.world, eid, SELECTABLE),
    );
  }

  replaceSelection(eids: readonly number[]): void {
    this.bootstrapped = true;
    this.selection = this.captureRefs(eids);
    this.lastActiveGroup = -1;
    { this.activeSubgroupIndex = 0; this.focusedKind = null; }
    this.writeSelectionView();
  }

  /** Adopt selection-system edits into the session and refresh the render projection. */
  commitSelectionView(resetSubgroup = false): void {
    this.bootstrapped = true;
    const eids: number[] = [];
    for (let eid = 1; eid < this.world.nextEid; eid++) {
      if (selected[eid] === 1) eids.push(eid);
    }
    // and structures the player only remembers
    for (let eid = MAX_LIVE_ENTITIES; eid < MAX_ENTITIES; eid++) if (selected[eid] === 1) eids.push(eid);
    this.selection = this.captureRefs(eids);
    this.lastActiveGroup = -1;
    if (resetSubgroup) { this.activeSubgroupIndex = 0; this.focusedKind = null; }
    this.writeSelectionView();
  }

  /** Put one entity in the place of another, or of none with 0: a structure that went out of sight and the memory of it. Groups and subgroups stay. */
  exchange(from: number, to: number): void {
    const by = to > 0 ? entityRef(this.world, to) : null;
    this.selection = this.selection.flatMap((ref) => (ref.id !== from ? [ref] : by ? [by] : []));
    selected[from] = 0;
    if (by) selected[to] = 1;
  }

  /** An egg is done with: what came out of it takes its place in the selection and in every control group. */
  hatch(egg: number, into: readonly number[]): void {
    const born = this.captureRefs(into);
    const swap = (refs: readonly EntityRef[]): EntityRef[] => refs.flatMap((ref) => (ref.id === egg ? born : [ref]));
    this.selection = swap(this.selection);
    for (const group of this.groups) group.splice(0, group.length, ...swap(group));
    selected[egg] = 0;
    for (const { id } of born) if (this.selection.some((ref) => ref.id === id)) selected[id] = 1;
  }

  clearSelection(): void {
    this.replaceSelection([]);
  }

  assignControlGroup(index: number, playerFaction: Faction): void {
    const group = this.getGroup(index);
    const own = this.getSelectedEntityIds().filter((eid) => faction[eid] === playerFaction);
    // An accidental press with nothing selected must not wipe the group
    if (!group || own.length === 0) return;
    group.splice(0, group.length, ...this.captureRefs(own));
  }

  addSelectionToControlGroup(index: number, playerFaction: Faction): void {
    const group = this.getGroup(index);
    if (!group) return;
    const refs = new Map(group.map((ref) => [`${ref.id}:${ref.generation}`, ref]));
    for (const ref of this.captureRefs(this.getSelectedEntityIds().filter((eid) => faction[eid] === playerFaction))) {
      refs.set(`${ref.id}:${ref.generation}`, ref);
    }
    group.splice(0, group.length, ...refs.values());
  }

  /** Move the selection out of every other group. `add` keeps what the target group already holds. */
  stealSelectionToControlGroup(index: number, playerFaction: Faction, add = false): void {
    const group = this.getGroup(index);
    if (!group) return;
    const refs = this.captureRefs(this.getSelectedEntityIds().filter((eid) => faction[eid] === playerFaction));
    if (refs.length === 0) return;
    const selectedKeys = new Set(refs.map((ref) => `${ref.id}:${ref.generation}`));
    for (const other of this.groups) {
      for (let i = other.length - 1; i >= 0; i--) {
        if (selectedKeys.has(`${other[i].id}:${other[i].generation}`)) other.splice(i, 1);
      }
    }
    const combined = new Map((add ? group : []).map((ref) => [`${ref.id}:${ref.generation}`, ref]));
    for (const ref of refs) combined.set(`${ref.id}:${ref.generation}`, ref);
    group.splice(0, group.length, ...combined.values());
  }

  recallControlGroup(index: number, playerFaction: Faction, center = false): void {
    const group = this.getGroup(index);
    if (!group) {
      this.pendingRecallFilter = null;
      return;
    }
    const filter = this.pendingRecallFilter?.group === index ? this.pendingRecallFilter : null;
    this.pendingRecallFilter = null;
    if (group.length === 0) return;
    const ids = this.validOwnedGroupIds(group, playerFaction);
    group.splice(0, group.length, ...this.captureRefs(ids));
    const chosen = filter ? ids.filter((eid) => unitType[eid] === filter.type) : ids;
    this.selection = this.captureRefs(chosen);
    this.lastActiveGroup = index;
    { this.activeSubgroupIndex = 0; this.focusedKind = null; }
    this.writeSelectionView();
    if (center) this.centerOn(chosen);
  }

  prepareRecallTypeFilter(group: number, type: number): void {
    this.pendingRecallFilter = this.getGroup(group) ? { group, type } : null;
  }

  removeTypeFromControlGroup(index: number, type: number): void {
    const group = this.getGroup(index);
    if (!group) return;
    for (let i = group.length - 1; i >= 0; i--) {
      const eid = resolveEntityRef(this.world, group[i]);
      if (eid === null || unitType[eid] === type) group.splice(i, 1);
    }
  }

  getControlGroupInfo(playerFaction: Faction): ControlGroupSlot[] {
    return this.groups.map((group) => {
      const eids = this.validOwnedGroupIds(group, playerFaction);
      group.splice(0, group.length, ...this.captureRefs(eids));
      const types: Record<number, number> = {};
      for (const eid of eids) {
        const type = unitType[eid] || 0;
        types[type] = (types[type] || 0) + 1;
      }
      return { count: eids.length, types, eids };
    });
  }

  getLastActiveGroup(): number {
    return this.lastActiveGroup;
  }

  getActiveSubgroupIndex(): number {
    // Every change of focus sets the index; the kind holds it in place when groups come and go
    if (this.focusedKind !== null) {
      const groups = subgroupsOf(this.world, this.getCommandableEntityIds(this.focusOwner));
      const at = groups.findIndex((group) => kindOf(this.world, group.ids[0]) === this.focusedKind);
      if (at >= 0) this.activeSubgroupIndex = at;
      else this.focusedKind = null;
    }
    return this.activeSubgroupIndex;
  }

  /** Subgroups of the owned selection, in Tab order. */
  getSubgroups(playerFaction: Faction): Subgroup[] {
    return subgroupsOf(this.world, this.getCommandableEntityIds(playerFaction));
  }

  /** Type of the focused unit subgroup, or -1 when the selection has only one. */
  getActiveSubgroupType(playerFaction: Faction): number {
    const groups = this.getSubgroups(playerFaction);
    if (groups.length <= 1) return -1;
    this.focusOwner = playerFaction;
    return groups[this.getActiveSubgroupIndex() % groups.length].type;
  }

  cycleSubgroup(playerFaction: Faction, direction: 1 | -1): void {
    this.focusOwner = playerFaction;
    const groups = this.getSubgroups(playerFaction);
    const count = groups.length;
    this.activeSubgroupIndex = count <= 1 ? 0 : (this.getActiveSubgroupIndex() + direction + count) % count;
    this.focusedKind = count <= 1 ? null : kindOf(this.world, groups[this.activeSubgroupIndex].ids[0]);
  }

  getCameraCenterRequest(): CameraCenterRequest {
    return { ...this.cameraCenter };
  }

  /** Explicit building focus is separate from Tab subgroup cycling and selection. */
  focusActiveBuildingSubgroup(viewport: CameraView, playerFaction: Faction): boolean {
    const ids = this.getSelectedEntityIds().filter((eid) => faction[eid] === playerFaction && (this.world.mask[eid] & BUILDING) !== 0);
    const types = [...new Set(ids.map((eid) => buildingType[eid]))].sort((a, b) => a - b);
    if (types.length === 0) return false;
    const type = types[this.activeSubgroupIndex % types.length];
    const eid = ids.find((candidate) => buildingType[candidate] === type);
    if (eid === undefined) return false;
    viewport.moveCenter(posX[eid], posY[eid]);
    return true;
  }

  removeDeadEntity(eid: number): void {
    const generation = this.world.generation[eid];
    this.selection = this.selection.filter((ref) => ref.id !== eid || ref.generation !== generation);
    for (const group of this.groups) {
      for (let i = group.length - 1; i >= 0; i--) {
        if (group[i].id === eid && group[i].generation === generation) group.splice(i, 1);
      }
    }
  }

  private centerOn(ids: readonly number[]): void {
    if (ids.length === 0) return;
    // Centre on the biggest cluster: the average of two separate squads is empty ground
    const reach = (9 * TILE_SIZE) ** 2;
    let best: number[] = [];
    for (const eid of ids) {
      const near = ids.filter((other) => (posX[other] - posX[eid]) ** 2 + (posY[other] - posY[eid]) ** 2 <= reach);
      if (near.length > best.length) best = near;
      if (best.length === ids.length) break;
    }
    const x = best.reduce((sum, eid) => sum + posX[eid], 0) / best.length;
    const y = best.reduce((sum, eid) => sum + posY[eid], 0) / best.length;
    this.cameraCenter = { x, y, revision: this.cameraCenter.revision + 1 };
  }

  private validOwnedGroupIds(group: EntityRef[], playerFaction: Faction): number[] {
    const ids: number[] = [];
    for (const ref of group) {
      const eid = resolveEntityRef(this.world, ref);
      if (eid === null || !hasComponents(this.world, eid, SELECTABLE) || faction[eid] !== playerFaction || hpCurrent[eid] <= 0) continue;
      ids.push(eid);
    }
    return ids;
  }

  private captureRefs(eids: readonly number[]): EntityRef[] {
    const refs = new Map<string, EntityRef>();
    for (const eid of eids) {
      const ref = entityRef(this.world, eid);
      if (ref) refs.set(`${ref.id}:${ref.generation}`, ref);
    }
    return [...refs.values()];
  }

  private getGroup(index: number): EntityRef[] | null {
    return Number.isInteger(index) && index >= 0 && index < this.groups.length ? this.groups[index] : null;
  }

  private writeSelectionView(): void {
    selected.fill(0);
    this.selection = this.selection.filter((ref) => {
      const eid = resolveEntityRef(this.world, ref);
      if (eid === null || (this.world.mask[eid] & SELECTABLE) === 0) return false;
      selected[eid] = 1;
      return true;
    });
  }
}

/** Get the selection authority attached to one gameplay world. */
export function getSelectionController(world: World): SelectionController {
  let controller = controllers.get(world);
  if (!controller) {
    controller = new SelectionController(world);
    controllers.set(world, controller);
    controller.bootstrapFromSelectionView();
  }
  return controller;
}
