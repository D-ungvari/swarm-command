import { armorBonus, volleyBonus, volleyBonusTags, volleyDamage, volleyShots, weaponCooldown, weaponLevel, weaponRange, weaponStep } from '../../systems/weapons';
import { bonusDmg, bonusVsTag, labProgress, labResearch, labTimeTotal, RESEARCH_WAITING_MAX, researchWaiting, researchWaitingLen } from '../../ecs/components';
import { tumorReady, isTumor } from '../../systems/CreepTumorSystem';
import { isBunker, passengersOf } from '../../systems/CargoSystem';
import { armorUpgrade, HI_SEC_STRUCTURES, UNIT_UPGRADES, WEAPON_STEPS } from '../../data/upgrades';
import { isEgg } from '../../systems/Eggs';
import { isMemory, seenAt } from '../../systems/Memory';
import { adrift, takesMoves } from '../../systems/MobileStructures';
import { isAddon, MOBILE_FORMS } from '../../data/mobileStructures';
import { expiresAt, mobility, mobilityUntil, tumorReadyAt } from '../../ecs/components';
import './console.css';
import { AddonType, ArmorClass, BuildState, Faction, isHatchType, Mobility, ResourceType, TILE_SIZE, UnitType, BuildingType, UpgradeType } from '../../constants';
import { BUILDING_DEFS } from '../../data/buildings';
import { salvageable } from '../../data/cargo';
import { COCOONS } from '../../data/cocoons';
import { UPGRADE_NAMES } from '../../data/techTree';
import { UNIT_DEFS } from '../../data/units';
import {
  addonEid, addonHost, addonPending, addonType, armorClass, atkCooldown, atkDamage, atkLastTime, baseArmor, canTargetAir, canTargetGround, BUILDING, buildingType, buildProgress, buildState, buildTimeTotal, burrowed,
  cargoCapacity, cargoCount, energy, faction, hellbatMode, hpCurrent, hpMax, injectTimer, isAir, killCount, larvaCount, mindHome, morphProgress, morphTarget, morphTimeTotal, moveSpeed, prodProgress, prodQueue,
  PROD_QUEUE_MAX, prodQueueLen, prodQueueProgress, prodQueueTimeTotal, prodSlot2Progress, prodSlot2TimeTotal, prodSlot2UnitType, prodTimeTotal, prodUnitType, RESOURCE,
  resourceRemaining, resourceType, siegeMode, thorMode, unitType, UNIT_TYPE, upgradeProgress, upgradeTimeTotal, upgradingTo,
} from '../../ecs/components';
import { hasComponents, type World } from '../../ecs/world';
import { chordLabel } from '../../input/KeyChord';
import type { Keymap } from '../../input/Keymap';
import { upgradeGlyph, type CardButton, type CardIcon } from '../../input/CommandCard';
import type { Subgroup } from '../../input/Subgroups';
import { UPGRADE_RESEARCH_OFFSET } from '../../systems/UpgradeSystem';
import type { PlayerResources } from '../../types';
import { ATTACHED_TEXT, BUILDING_TEXT, UNIT_TEXT } from '../../data/descriptions';
import { queueSlots } from '../../systems/ProductionQueue';
import { clock } from '../CoachPanel';
import { uiScale } from '../scale';
import { ConsoleFrame } from './ConsoleFrame';
import { glyphSvg } from './glyphs';
import { PORTRAIT_SIZE, type PortraitStudio, type Subject } from './PortraitStudio';

const CRYSTAL = '<svg viewBox="0 0 16 16"><path d="M5 14L3 7l4-5 3 4 2-2 2 4-2 6z" fill="#4ec5ff"/></svg>';
const GAS = '<svg viewBox="0 0 16 16"><path d="M8 1c3 4 5 6 5 9a5 5 0 01-10 0c0-3 2-5 5-9z" fill="#43d873"/></svg>';

const GROUP_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
const CASTERS = new Set<number>([
  UnitType.Ghost, UnitType.Banshee, UnitType.Raven, UnitType.Medivac, UnitType.Queen, UnitType.Infestor, UnitType.Viper,
]);
const TILE_ROWS = 3;
const TILE_STEP = 50;
const LARGE_STEP = 70;

export type TileAction = 'select' | 'select-type' | 'remove' | 'remove-type';

export type QuickAction = 'idle-workers' | 'army' | 'idle-production';

export interface ConsoleHooks {
  onPress(button: CardButton, shift: boolean): void;
  /** The right button on a card button that carries a switch for automatic use. */
  onAutocast(button: CardButton): void;
  onTile(eid: number, action: TileAction): void;
  onGroup(index: number, center: boolean): void;
  onPortrait(): void;
  onCancelLast(): void;
  /** A passenger clicked on gets out. */
  onPassenger(transport: number, eid: number): void;
  onQuick(action: QuickAction, all: boolean): void;
}

export interface ConsoleState {
  world: World;
  time: number;
  card: readonly CardButton[];
  /** Hotkey of the order waiting for a target. */
  armed: string | null;
  /** Everything selected, enemies and minerals included. */
  selection: readonly number[];
  /** Own subgroups in Tab order. */
  subgroups: readonly Subgroup[];
  focus: number;
  resources: PlayerResources;
  /** What every side owns and has researched: a selected enemy shows its upgrades too. */
  sides: Record<number, PlayerResources>;
  groups: ReadonlyArray<{ count: number; eids: readonly number[] }>;
  activeGroup: number;
  idleWorkers: number;
  idleProduction: number;
  army: number;
}

const el = (tag: string, className: string, parent?: HTMLElement): HTMLElement => {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
};

const hpClass = (fraction: number): string => (fraction > 0.6 ? 'bar' : fraction > 0.3 ? 'bar mid' : 'bar low');
const hpColor = (fraction: number): string => (fraction > 0.6 ? '#49e05a' : fraction > 0.3 ? '#ffc53a' : '#ff4a38');
const num = (value: number): string => String(Math.round(value * 100) / 100);

interface QueueEntry { subject: Subject | null; glyph?: string; label: string; fraction: number; left: number }

/** Bottom bar: control groups, selection, live portrait and command card. The minimap sits on its left plate. */
/** Armour tags as a list that starts with a comma. */
const tagNames = (tags: number): string => (tags <= 0 ? '' : `${tags & ArmorClass.Light ? ', light' : ''}${tags & ArmorClass.Armored ? ', armored' : ''}${tags & ArmorClass.Biological ? ', biological' : ''}${tags & ArmorClass.Mechanical ? ', mechanical' : ''}${tags & ArmorClass.Psionic ? ', psionic' : ''}${tags & ArmorClass.Massive ? ', massive' : ''}`);

const TIRED_TEXT = { 'on-cooldown': 'On cooldown', 'insufficient-energy': 'Not enough energy', 'no-cargo': 'No cargo to unload' } as const;

type StatLine = (label: string, read: (state: ConsoleState) => string) => void;

export class Console {
  readonly element = document.createElement('div');
  private readonly slots: HTMLElement[] = [];
  private readonly slotKeys: string[] = [];
  private readonly sweeps: string[] = [];
  private readonly tabs = el('div', 'group-tabs');
  private readonly body: HTMLElement;
  private readonly portrait = document.createElement('canvas');
  private readonly tip = el('div', 'card-tip plate');
  private readonly frame: ConsoleFrame;
  private readonly quick: Record<QuickAction, { node: HTMLElement; count: HTMLElement }>;
  private tilesPerPage = 24;
  private card: readonly CardButton[] = [];
  private hovered = -1;
  private bodyKey = '';
  private tabKey = '';
  private page = 0;
  private tiles: Array<{ eid: number; bar: HTMLElement }> = [];
  private live: Array<(state: ConsoleState) => void> = [];

  constructor(container: HTMLElement, private owner: Faction, private readonly keymap: Keymap, private readonly studio: PortraitStudio, private readonly hooks: ConsoleHooks) {
    this.element.id = 'console';
    this.element.className = owner === Faction.Zerg ? 'console zerg' : 'console';
    this.frame = new ConsoleFrame(owner);
    this.element.appendChild(this.frame.canvas);
    el('div', 'console-plate console-left', this.element);
    const mid = el('div', 'console-plate console-mid', this.element);
    this.body = el('div', 'sel well', mid);
    const frame = el('div', 'portrait well', mid);
    this.portrait.width = this.portrait.height = PORTRAIT_SIZE;
    frame.appendChild(this.portrait);
    frame.addEventListener('pointerdown', () => hooks.onPortrait());
    const right = el('div', 'console-plate console-right', this.element);
    const grid = el('div', 'card-grid', right);
    for (let slot = 0; slot < 15; slot++) {
      const node = el('div', 'card-slot', grid);
      node.addEventListener('pointerdown', (event) => {
        const button = this.card.find((candidate) => candidate.slot === slot);
        if (button && event.button === 0) { this.flash(slot); hooks.onPress(button, event.shiftKey); }
        else if (button?.autocast && event.button === 2) { this.flash(slot); hooks.onAutocast(button); }
      });
      node.addEventListener('pointerenter', () => { this.hovered = slot; });
      node.addEventListener('pointerleave', () => { if (this.hovered === slot) this.hovered = -1; });
      this.slots.push(node);
      this.slotKeys.push('');
    }
    const bar = el('div', 'quick', this.element);
    const zerg = owner === Faction.Zerg;
    const quick = (action: QuickAction, subject: Subject, key: string, title: string): { node: HTMLElement; count: HTMLElement } => {
      const node = el('div', `quick-item ${action}`, bar);
      node.title = title;
      this.icon(node, subject, owner);
      if (key) el('kbd', '', node).textContent = key;
      const count = el('b', '', node);
      node.addEventListener('pointerdown', (event) => { if (event.button === 0) hooks.onQuick(action, event.ctrlKey || event.metaKey); });
      return { node, count };
    };
    this.quick = {
      'idle-workers': quick('idle-workers', { kind: 'unit', type: zerg ? UnitType.Drone : UnitType.SCV }, keymap.label('idleworker'), 'Idle workers. Click for the next one, Ctrl + click for all'),
      army: quick('army', { kind: 'unit', type: zerg ? UnitType.Zergling : UnitType.Marine }, keymap.label('armyselect'), 'Select the whole army'),
      'idle-production': quick('idle-production', { kind: 'building', type: zerg ? BuildingType.Hatchery : BuildingType.Barracks }, '', 'Production structures with nothing to do. Click for the next one'),
    };
    this.element.append(this.tabs, this.tip);
    this.element.addEventListener('contextmenu', (event) => event.preventDefault());
    container.appendChild(this.element);
  }

  /** Dip a button, for clicks and for its hotkey alike. */
  flash(slot: number): void {
    const node = this.slots[slot];
    node?.classList.add('pressed');
    setTimeout(() => node?.classList.remove('pressed'), 90);
  }

  update(state: ConsoleState): void {
    this.studio.update();
    this.frame.draw(window.innerWidth / uiScale(), Math.min(2, window.devicePixelRatio || 1) * uiScale());
    this.updateQuick(state);
    this.updateCard(state);
    this.updateTabs(state);
    this.updateSelection(state);
    this.updateTip(state);
  }

  private updateQuick(state: ConsoleState): void {
    const set = (action: QuickAction, count: number): void => {
      const { node, count: label } = this.quick[action];
      node.classList.toggle('none', count === 0);
      if (label.textContent !== String(count)) label.textContent = String(count);
    };
    set('idle-workers', state.idleWorkers);
    set('army', state.army);
    set('idle-production', state.idleProduction);
  }

  private subject(icon: CardIcon): Subject | null { return icon.kind === 'glyph' ? null : { kind: icon.kind, type: icon.type }; }

  private icon(parent: HTMLElement, subject: Subject, owner: number): void {
    const canvas = document.createElement('canvas');
    parent.appendChild(canvas);
    this.studio.paint(canvas, subject, owner);
  }

  private updateCard(state: ConsoleState): void {
    this.card = state.card;
    for (let slot = 0; slot < 15; slot++) {
      const button = state.card.find((candidate) => candidate.slot === slot);
      const node = this.slots[slot];
      const key = button ? `${button.key}|${button.icon.kind}|${button.icon.kind === 'glyph' ? button.icon.name : button.icon.type}` : '';
      if (key !== this.slotKeys[slot]) {
        this.slotKeys[slot] = key;
        node.replaceChildren();
        if (button) {
          const subject = this.subject(button.icon);
          if (subject) this.icon(node, subject, this.owner); else if (button.icon.kind === 'glyph') node.innerHTML = glyphSvg(button.icon.name);
          el('i', 'card-sweep', node);
          el('span', 'card-key', node).textContent = chordLabel(button.key);
        }
      }
      if (!button) { node.className = 'card-slot'; continue; }
      const poor = state.resources.minerals < (button.minerals ?? 0) || state.resources.gas < (button.gas ?? 0);
      node.classList.add('on');
      node.classList.toggle('locked', button.locked !== undefined);
      node.classList.toggle('poor', poor || button.tired !== undefined);
      const sweep = `${Math.ceil((button.cooldown ?? 0) * 360)}deg`;
      if (this.sweeps[slot] !== sweep) { this.sweeps[slot] = sweep; node.style.setProperty('--left', sweep); }
      node.classList.toggle('armed', state.armed === button.key);
      node.classList.toggle('auto', button.autocast !== undefined);
      node.classList.toggle('auto-on', button.autocast?.on === true);
    }
  }

  private updateTip(state: ConsoleState): void {
    const button = this.hovered >= 0 ? state.card.find((candidate) => candidate.slot === this.hovered) : undefined;
    this.tip.style.display = button ? 'block' : 'none';
    if (!button) return;
    const { resources } = state;
    const cost: string[] = [];
    if (button.minerals) cost.push(`<span class="m ${resources.minerals < button.minerals ? 'bad' : ''}">${CRYSTAL}${button.minerals}</span>`);
    if (button.gas) cost.push(`<span class="g ${resources.gas < button.gas ? 'bad' : ''}">${GAS}${button.gas}</span>`);
    if (button.energy) cost.push(`<span class="e">${button.energy} energy</span>`);
    if (button.supply) cost.push(`<span class="s">${button.supply} supply</span>`);
    if (button.time) cost.push(`<span class="t">${button.time} s</span>`);
    const html = `<header><b>${button.label}</b>${button.key ? `<kbd>${(button.keys ?? [button.key]).map(chordLabel).join(' ')}</kbd>` : ''}</header>${cost.length ? `<div class="cost">${cost.join('')}</div>` : ''}${button.text ? `<p>${button.text}</p>` : ''}${button.autocast ? `<div class="auto">Automatic use: <b>${button.autocast.on ? 'on' : 'off'}</b>. Right-click to switch.</div>` : ''}${button.locked ? `<div class="bad">${button.locked}</div>` : ''}${button.tired ? `<div class="bad">${TIRED_TEXT[button.tired]}</div>` : ''}`;
    if (this.tip.innerHTML !== html) this.tip.innerHTML = html;
  }

  private updateTabs(state: ConsoleState): void {
    const { world } = state;
    const entries = GROUP_KEYS.map((group) => {
      const info = state.groups[group];
      if (!info || info.count === 0) return null;
      const counts = new Map<string, { subject: Subject; count: number }>();
      for (const eid of info.eids) {
        const subject = this.subjectOf(world, eid);
        const key = `${subject.kind}${subject.type}`;
        const entry = counts.get(key);
        if (entry) entry.count++; else counts.set(key, { subject, count: 1 });
      }
      return { group, count: info.count, subject: [...counts.values()].sort((a, b) => b.count - a.count)[0].subject };
    });
    const key = `${state.activeGroup};${entries.map((e) => (e ? `${e.group}:${e.count}:${e.subject.kind}${e.subject.type}` : '')).join()}`;
    if (key === this.tabKey) return;
    this.tabKey = key;
    this.tabs.replaceChildren();
    for (const entry of entries) {
      if (!entry) continue;
      const tab = el('div', entry.group === state.activeGroup ? 'group-tab on' : 'group-tab', this.tabs);
      el('b', '', tab).textContent = this.keymap.label(`controlgrouprecall${entry.group}`) || String(entry.group);
      this.icon(tab, entry.subject, this.owner);
      el('span', '', tab).textContent = String(entry.count);
      // The browser counts quick successive presses for us
      let last = 0;
      tab.addEventListener('pointerdown', (event) => {
        this.hooks.onGroup(entry.group, event.timeStamp - last < 400);
        last = event.timeStamp;
      });
    }
  }

  /** A spectator looks at the units of either side. */
  setOwner(owner: Faction): void {
    this.owner = owner;
    this.bodyKey = this.tabKey = '';
  }

  private subjectOf(world: World, eid: number): Subject {
    if (hasComponents(world, eid, BUILDING)) return { kind: 'building', type: buildingType[eid] };
    if (hasComponents(world, eid, RESOURCE)) return { kind: 'prop', type: resourceType[eid] === ResourceType.Gas ? 'geyser' : 'minerals' };
    // An egg shows what is coming out of it
    if (morphTarget[eid] > 0 && !isEgg(eid)) return { kind: 'prop', type: isAir[eid] === 1 ? 'airCocoon' : 'cocoon' };
    return { kind: 'unit', type: unitType[eid] };
  }

  private updateSelection(state: ConsoleState): void {
    const { world } = state;
    const ids = state.subgroups.length > 0 ? state.subgroups.flatMap((group) => group.ids) : [...state.selection];
    const focused = state.subgroups[state.focus % Math.max(1, state.subgroups.length)];
    const lead = focused?.ids[0] ?? ids[0] ?? 0;
    const queue = ids.length === 1 ? this.queueOf(world, lead) : [];
    const inside = ids.length === 1 && faction[lead] === this.owner && mindHome[lead] === 0 ? passengersOf(world, lead) : [];
    // Several structures of the player's own that make things are shown by what they are making
    const making = ids.length > 1 && ids.every((eid) => hasComponents(world, eid, BUILDING) && faction[eid] === this.owner && buildState[eid] === BuildState.Complete && this.makes(eid));
    const work = making ? ids.map((eid) => this.queueOf(world, eid).map((entry) => entry.label).join('+')).join('/') : '';
    const key = `${ids.join()}|${state.focus}|${work}|${inside.join()}|${this.page}|${queue.map((q) => q.label).join()}|${ids.length === 1 ? `${buildState[lead]}${addonType[lead]}${addonHost[lead]}/${mobility[lead]},${unitType[lead]},${morphTarget[lead]}` : ids.map((eid) => unitType[eid] + 256 * morphTarget[eid]).join()}`;
    if (key !== this.bodyKey) {
      const sameUnits = this.bodyKey.split('|')[0] === ids.join();
      if (!sameUnits) this.page = 0;
      this.bodyKey = key;
      this.body.replaceChildren();
      this.tiles = [];
      this.live = [];
      if (ids.length === 1) this.buildSingle(world, lead, queue);
      else if (making) this.buildProduction(world, ids, new Set(focused?.ids ?? ids));
      else if (ids.length > 1) this.buildGrid(world, ids, new Set(focused?.ids ?? ids));
    }
    for (const update of this.live) update(state);
    for (const { eid, bar } of this.tiles) {
      // An egg's bar is how far it is along
      const fraction = isEgg(eid) ? Math.max(0, 1 - prodProgress[eid] / (prodTimeTotal[eid] || 1)) : hpMax[eid] > 0 ? Math.max(0, hpCurrent[eid] / hpMax[eid]) : 1;
      bar.style.width = `${fraction * 100}%`;
      bar.style.background = isEgg(eid) ? 'var(--trim)' : hpColor(fraction);
    }
    if (lead === 0 || (hpCurrent[lead] <= 0 && !hasComponents(world, lead, RESOURCE))) { this.studio.clearPortrait(this.portrait); return; }
    const period = Math.max(0.2, atkCooldown[lead] / 1000);
    const since = state.time - atkLastTime[lead];
    this.studio.portrait(this.portrait, this.subjectOf(world, lead), faction[lead], {
      alt: takesMoves(lead) || siegeMode[lead] === 1 || hellbatMode[lead] === 1 || thorMode[lead] === 1 || (unitType[lead] === UnitType.Viking && isAir[lead] === 0) ? 1 : 0,
      combat: atkLastTime[lead] > 0 && since < 1.5 ? 1 : 0, sinceAttack: atkLastTime[lead] > 0 ? Math.min(99, since) : 99, attackPeriod: period,
      busy: queue.length > 0 ? 1 : 0, health: hpMax[lead] > 0 ? hpCurrent[lead] / hpMax[lead] : 1,
    });
  }

  private queueOf(world: World, eid: number): QueueEntry[] {
    if (!hasComponents(world, eid, BUILDING) || faction[eid] !== this.owner || buildState[eid] !== BuildState.Complete) return [];
    const out: QueueEntry[] = [];
    const add = (type: number, left: number, total: number): void => {
      if (type >= UPGRADE_RESEARCH_OFFSET) out.push({ subject: null, glyph: upgradeGlyph(type - UPGRADE_RESEARCH_OFFSET), label: UPGRADE_NAMES[type - UPGRADE_RESEARCH_OFFSET] ?? 'Research', fraction: total > 0 ? 1 - left / total : 0, left });
      else if (type > 0) out.push({ subject: { kind: 'unit', type }, label: UNIT_DEFS[type]?.name ?? '', fraction: total > 0 ? 1 - left / total : 0, left });
    };
    if (addonPending[eid] > 0) out.push({ subject: null, glyph: addonPending[eid] === AddonType.TechLab ? 'techlab' : 'reactor', label: 'Add-on', fraction: buildProgress[addonEid[eid]], left: (1 - buildProgress[addonEid[eid]]) * buildTimeTotal[addonEid[eid]] });
    if (upgradingTo[eid] > 0) out.push({ subject: { kind: 'building', type: upgradingTo[eid] }, label: BUILDING_DEFS[upgradingTo[eid]]?.name ?? '', fraction: upgradeTimeTotal[eid] > 0 ? 1 - upgradeProgress[eid] / upgradeTimeTotal[eid] : 0, left: upgradeProgress[eid] });
    add(prodUnitType[eid], prodProgress[eid], prodTimeTotal[eid]);
    if (labResearch[eid] > 0) add(labResearch[eid] - 1 + UPGRADE_RESEARCH_OFFSET, labProgress[eid], labTimeTotal[eid]);
    add(prodSlot2UnitType[eid], prodSlot2Progress[eid], prodSlot2TimeTotal[eid]);
    for (let i = 0; i < prodQueueLen[eid]; i++) {
      const slot = eid * PROD_QUEUE_MAX + i;
      add(prodQueue[slot], prodQueueProgress[slot], prodQueueTimeTotal[slot]);
    }
    for (let i = 0; i < researchWaitingLen[eid]; i++) add(researchWaiting[eid * RESEARCH_WAITING_MAX + i] - 1 + UPGRADE_RESEARCH_OFFSET, 1, 1);
    return out;
  }

  private makes(eid: number): boolean {
    return (BUILDING_DEFS[buildingType[eid]]?.produces.length ?? 0) > 0 || labResearch[eid] > 0 || prodUnitType[eid] > 0;
  }

  /** What several structures are making: the sum of it all, and each one with its own queue. */
  private buildProduction(world: World, ids: readonly number[], focused: ReadonlySet<number>): void {
    const queues = ids.map((eid) => this.queueOf(world, eid));
    const totals = new Map<string, { entry: QueueEntry; count: number }>();
    for (const entry of queues.flat()) {
      const known = totals.get(entry.label);
      if (known) known.count++; else totals.set(entry.label, { entry, count: 1 });
    }
    const picture = (parent: HTMLElement, entry: QueueEntry): void => {
      if (entry.subject) this.icon(parent, entry.subject, this.owner); else parent.innerHTML = glyphSvg(entry.glyph ?? 'weapon');
    };
    const box = el('div', 'production', this.body);
    const sum = el('div', 'production-sum', box);
    el('b', '', sum).textContent = totals.size > 0 ? 'In production' : 'Nothing in production';
    for (const { entry, count } of totals.values()) {
      const chip = el('div', 'production-chip', sum);
      chip.title = entry.label;
      picture(el('span', 'production-icon', chip), entry);
      el('span', '', chip).textContent = `×${count}`;
    }
    const list = el('div', 'production-list', box);
    ids.forEach((eid, i) => {
      const row = el('div', focused.has(eid) ? 'production-row focus' : 'production-row', list);
      this.icon(el('span', 'production-icon', row), this.subjectOf(world, eid), faction[eid]);
      const items = el('div', 'production-items', row);
      // Eggs all grow at once and a Reactor makes two, so several bars can run side by side
      queues[i].slice(0, 4).forEach((entry, n) => {
        const item = el('span', 'production-icon', items);
        item.title = entry.label;
        picture(item, entry);
        const fill = el('i', '', el('em', '', item));
        this.live.push((state) => { fill.style.width = `${(this.queueOf(state.world, eid)[n]?.fraction ?? 0) * 100}%`; });
      });
      if (queues[i].length > 4) el('span', 'production-more', items).textContent = `+${queues[i].length - 4}`;
      if (queues[i].length === 0) el('span', 'production-idle', items).textContent = 'Idle';
      row.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        const wide = event.ctrlKey || event.metaKey;
        this.hooks.onTile(eid, event.shiftKey ? (wide ? 'remove-type' : 'remove') : wide ? 'select-type' : 'select');
      });
    });
  }

  /** The levels of weapon and armour and the research that bears on what is selected, lit where its owner has it. */
  private upgradeRow(eid: number, parent: HTMLElement): void {
    const structure = buildingType[eid] > 0;
    const type = unitType[eid];
    const zerg = (mindHome[eid] || faction[eid]) === Faction.Zerg;
    const levelled: UpgradeType[] = [];
    const once: UpgradeType[] = [];
    if (structure) {
      if (faction[eid] !== Faction.Terran) return;
      once.push(UpgradeType.BuildingArmor, ...(HI_SEC_STRUCTURES.has(buildingType[eid]) ? [UpgradeType.HiSecTracking] : []));
    } else {
      const weapon = WEAPON_STEPS[type]?.by;
      const armor = armorUpgrade(type, zerg);
      levelled.push(...[weapon, armor].filter((upgrade): upgrade is UpgradeType => upgrade !== undefined && upgrade !== null));
      once.push(...UNIT_UPGRADES[type] ?? []);
    }
    if (levelled.length + once.length === 0) return;
    const row = el('div', 'upgrades', parent);
    for (const upgrade of [...levelled, ...once]) {
      const levels = levelled.includes(upgrade);
      const badge = el('div', 'upgrade', row);
      badge.innerHTML = glyphSvg(upgradeGlyph(upgrade));
      const level = el('b', '', badge);
      this.live.push((state) => {
        const have = state.sides[faction[eid]]?.upgrades[upgrade] ?? 0;
        badge.classList.toggle('on', have > 0);
        if (levels && level.textContent !== String(have)) level.textContent = String(have);
        badge.title = levels ? `${UPGRADE_NAMES[upgrade]}: level ${have} of 3` : `${UPGRADE_NAMES[upgrade]}${have > 0 ? '' : ' (not researched)'}`;
      });
    }
  }

  private buildSingle(world: World, eid: number, queue: readonly QueueEntry[]): void {
    const structure = hasComponents(world, eid, BUILDING);
    const resource = !structure && hasComponents(world, eid, RESOURCE);
    const row = el('div', 'sel-one', this.body);
    const main = el('div', 'sel-main', row);
    const def = structure ? undefined : UNIT_DEFS[unitType[eid]];
    const name = structure ? BUILDING_DEFS[buildingType[eid]]?.name ?? 'Structure' : resource ? (resourceType[eid] === ResourceType.Gas ? 'Geyser' : 'Mineral Field') : def?.name ?? 'Unit';
    el('div', 'sel-name', main).textContent = isEgg(eid) ? `Egg: ${name}` : COCOONS[morphTarget[eid]]?.name ?? name;
    const sub = el('div', 'sel-sub', main);
    if (resource) {
      const text = el('div', 'bar-text', main);
      this.live.push(() => { text.textContent = `${Math.max(0, Math.round(resourceRemaining[eid]))} remaining`; });
      return;
    }
    if (isMemory(eid)) el('div', 'sel-seen', main).textContent = `As last seen at ${clock(seenAt[eid])}`;
    const hp = el('div', 'bar', main);
    const hpFill = el('i', '', hp);
    const hpText = el('div', 'bar-text', main);
    this.live.push(() => {
      const fraction = hpMax[eid] > 0 ? Math.max(0, hpCurrent[eid] / hpMax[eid]) : 0;
      hp.className = hpClass(fraction);
      hpFill.style.width = `${fraction * 100}%`;
      hpText.textContent = `${Math.max(0, Math.ceil(hpCurrent[eid]))} / ${Math.round(hpMax[eid])}`;
    });
    if (structure ? buildingType[eid] === BuildingType.OrbitalCommand && buildState[eid] === BuildState.Complete : CASTERS.has(unitType[eid])) {
      const bar = el('div', 'bar energy', main);
      const fill = el('i', '', bar);
      const text = el('div', 'bar-text', main);
      this.live.push(() => { fill.style.width = `${energy[eid] / 2}%`; text.textContent = `${Math.floor(energy[eid])} / 200 energy`; });
    }
    if (structure) this.structureDetails(eid, sub, main, row, queue); else this.unitDetails(eid, sub, row);
    if (faction[eid] === this.owner) this.passengers(world, eid, row);
  }

  private structureDetails(eid: number, sub: HTMLElement, main: HTMLElement, row: HTMLElement, queue: readonly QueueEntry[]): void {
    if (buildState[eid] !== BuildState.Complete) {
      const bar = el('div', 'bar work', main);
      const fill = el('i', '', bar);
      this.live.push(() => { sub.textContent = `Under construction, ${Math.floor(buildProgress[eid] * 100)}%`; fill.style.width = `${buildProgress[eid] * 100}%`; });
      return;
    }
    if (adrift(eid)) {
      const flies = MOBILE_FORMS[buildingType[eid]]?.air;
      sub.textContent = mobility[eid] === Mobility.Rising ? (flies ? 'Lifting off' : 'Uprooting') : mobility[eid] === Mobility.Settling ? (flies ? 'Landing' : 'Taking root') : flies ? 'In the air' : 'On its roots';
      if (mobility[eid] === Mobility.Loose) { el('p', 'sel-text', row).textContent = flies ? 'Works again once it has landed.' : 'Works again once it has taken root on creep.'; return; }
      const fill = el('i', '', el('div', 'bar work', main));
      const total = mobility[eid] === Mobility.Rising ? MOBILE_FORMS[buildingType[eid]]!.leaveTime : MOBILE_FORMS[buildingType[eid]]!.settleTime;
      this.live.push((state) => { fill.style.width = `${Math.max(0, Math.min(1, 1 - (mobilityUntil[eid] - state.time) / total)) * 100}%`; });
      return;
    }
    const attached = addonType[eid] === AddonType.TechLab ? 'With Tech Lab' : addonType[eid] === AddonType.Reactor ? 'With Reactor'
      : addonHost[eid] > 0 ? `Of a ${BUILDING_DEFS[buildingType[addonHost[eid]]]?.name}` : isAddon(buildingType[eid]) && !isMemory(eid) ? 'Without a building' : 'Structure';
    // Larvae, the garrison and what is being made are the business of its owner
    const own = faction[eid] === this.owner;
    this.live.push((state) => {
      sub.textContent = !own ? attached : isHatchType(buildingType[eid])
        ? `${larvaCount[eid]} ${larvaCount[eid] === 1 ? 'larva' : 'larvae'}${injectTimer[eid] > 0 ? `, more in ${Math.max(0, Math.ceil(injectTimer[eid] - state.time))} s` : ''}`
        : isTumor(eid) ? (tumorReadyAt[eid] === 0 ? 'Has spread' : tumorReady(eid, state.time) ? 'Ready to spread' : `Can spread in ${Math.ceil(tumorReadyAt[eid] - state.time)} s`)
        : salvageable(buildingType[eid]) && expiresAt[eid] > 0 ? 'Being salvaged'
        : isBunker(eid) ? `Garrison ${cargoCount[eid]}/${cargoCapacity[eid]}`
        : resourceRemaining[eid] > 0 ? `${Math.round(resourceRemaining[eid])} gas remaining` : attached;
    });
    if (queue.length === 0 && atkDamage[eid] > 0) {
      const line = this.statLines(row);
      this.weaponLines(eid, line);
      line('Armor', () => num(baseArmor[eid]));
      line('Kills', () => String(killCount[eid]));
      this.upgradeRow(eid, el('div', 'sel-about', row));
      return;
    }
    if (!own || (!BUILDING_DEFS[buildingType[eid]]?.produces.length && queue.length === 0)) {
      el('p', 'sel-text', row).textContent = (addonHost[eid] > 0 ? ATTACHED_TEXT : BUILDING_TEXT)[buildingType[eid]] ?? '';
      return;
    }
    const box = el('div', 'work', row);
    const now = el('div', 'work-now', box);
    const title = el('b', '', now);
    const left = el('span', '', now);
    const progress = el('i', '', el('div', 'bar work-bar', box));
    const list = el('div', 'queue', box);
    const slots = isHatchType(buildingType[eid]) ? Math.max(5, queue.length) : Math.max(queueSlots(eid), queue.length);
    for (let i = 0; i < slots; i++) {
      const entry = queue[i];
      const item = el('div', entry ? 'queue-item' : 'queue-item empty', list);
      if (!entry) { item.textContent = String(i + 1); continue; }
      item.title = `${entry.label} (Esc cancels the last one)`;
      if (entry.subject) this.icon(item, entry.subject, this.owner); else item.innerHTML = glyphSvg(entry.glyph ?? 'weapon');
      const fill = el('i', '', el('em', '', item));
      item.addEventListener('pointerdown', () => this.hooks.onCancelLast());
      this.live.push((state) => { fill.style.width = `${(this.queueOf(state.world, eid)[i]?.fraction ?? 0) * 100}%`; });
    }
    this.live.push((state) => {
      const first = this.queueOf(state.world, eid)[0];
      const name = first ? first.label : isHatchType(buildingType[eid]) ? 'No eggs' : 'Nothing in production';
      if (title.textContent !== name) title.textContent = name;
      const seconds = first ? `${Math.ceil(first.left)} s` : '';
      if (left.textContent !== seconds) left.textContent = seconds;
      progress.style.width = `${(first?.fraction ?? 0) * 100}%`;
      box.classList.toggle('idle', !first);
    });
  }

  private statLines(row: HTMLElement): StatLine {
    const stats = el('div', 'stat', row);
    return (label, read) => {
      el('span', '', stats).textContent = label;
      const value = el('b', '', stats);
      this.live.push((state) => { const text = read(state); if (value.textContent !== text) value.textContent = text; });
    };
  }

  private weaponLines(eid: number, line: StatLine): void {
    if (atkDamage[eid] <= 0) return;
    const damage = (air: boolean, state?: ConsoleState): string => {
      const shots = volleyShots(eid, air);
      const bonus = volleyBonus(eid, air) > 0 ? ` (+${num(volleyBonus(eid, air) / shots)} vs ${tagNames(volleyBonusTags(eid, air)).slice(2)})` : '';
      const more = state && faction[eid] === this.owner ? weaponLevel(eid, { [this.owner]: state.resources }) * weaponStep(eid, air)[0] : 0;
      return `${num(volleyDamage(eid, air) / shots)}${more > 0 ? ` + ${num(more)}` : ''}${shots > 1 ? ` ×${shots}` : ''}${bonus}`;
    };
    const range = (air: boolean): string => num(weaponRange(eid, air) / TILE_SIZE);
    const ground = canTargetGround[eid] === 1;
    const twoWeapons = ground && canTargetAir[eid] === 1 && (damage(true) !== damage(false) || range(true) !== range(false));
    line('Damage', (state) => damage(!ground, state));
    if (twoWeapons) line('Damage to air', (state) => damage(true, state));
    const pause = (air: boolean): string => num(weaponCooldown(eid, air) / 1000);
    line('Weapon cooldown', () => (twoWeapons && pause(true) !== pause(false) ? `${pause(false)} s, air ${pause(true)} s` : `${pause(!ground)} s`));
    line('Range', () => (twoWeapons && range(true) !== range(false) ? `${range(false)}, air ${range(true)}` : range(!ground)));
  }

  private unitDetails(eid: number, sub: HTMLElement, row: HTMLElement): void {
    const type = unitType[eid];
    if (isEgg(eid)) { this.eggDetails(eid, sub, row); return; }
    if (morphTarget[eid] > 0) { this.cocoonDetails(eid, sub, row); return; }
    const line = this.statLines(row);
    this.live.push(() => {
      const kind = `${isAir[eid] === 1 ? 'Air' : 'Ground'}${tagNames(armorClass[eid])}`;
      sub.textContent = burrowed[eid] === 1 ? `${kind}, burrowed` : siegeMode[eid] === 1 ? `${kind}, sieged` : kind;
    });
    this.weaponLines(eid, line);
    line('Armor', (state) => {
      const more = faction[eid] === this.owner ? armorBonus(eid, { [this.owner]: state.resources }) : 0;
      return `${num(baseArmor[eid])}${more > 0 ? ` + ${num(more)}` : ''}`;
    });
    line('Speed', () => num(moveSpeed[eid] / TILE_SIZE));
    if (cargoCapacity[eid] > 0 && faction[eid] === this.owner) line('Cargo', () => `${cargoCount[eid]} / ${cargoCapacity[eid]}`);
    line('Kills', () => String(killCount[eid]));
    const about = el('div', 'sel-about', row);
    this.upgradeRow(eid, about);
    el('p', 'sel-text', about).textContent = UNIT_TEXT[type] ?? '';
  }

  private eggDetails(eid: number, sub: HTMLElement, row: HTMLElement): void {
    sub.textContent = 'Hatching';
    const box = el('div', 'work', row);
    const now = el('div', 'work-now', box);
    el('b', '', now).textContent = UNIT_DEFS[unitType[eid]]?.name ?? '';
    const left = el('span', '', now);
    const progress = el('i', '', el('div', 'bar work-bar', box));
    el('p', 'sel-text', box).textContent = 'Put it in a control group: what hatches takes its place there.';
    this.live.push(() => {
      const seconds = `${Math.max(0, Math.ceil(prodProgress[eid]))} s`;
      if (left.textContent !== seconds) left.textContent = seconds;
      progress.style.width = `${prodTimeTotal[eid] > 0 ? Math.max(0, Math.min(1, 1 - prodProgress[eid] / prodTimeTotal[eid])) * 100 : 0}%`;
    });
  }

  /** A morph under way, shown like something in production. */
  private cocoonDetails(eid: number, sub: HTMLElement, row: HTMLElement): void {
    sub.textContent = `${isAir[eid] === 1 ? 'Air' : 'Ground'}${tagNames(armorClass[eid])}`;
    const box = el('div', 'work', row);
    const now = el('div', 'work-now', box);
    el('b', '', now).textContent = `Morphing into ${UNIT_DEFS[morphTarget[eid]]?.name ?? 'another unit'}`;
    const left = el('span', '', now);
    const progress = el('i', '', el('div', 'bar work-bar', box));
    el('p', 'sel-text', box).textContent = `Armor ${num(baseArmor[eid])}. Cancel gives the old unit back.`;
    this.live.push(() => {
      const seconds = `${Math.max(0, Math.ceil(morphProgress[eid]))} s`;
      if (left.textContent !== seconds) left.textContent = seconds;
      progress.style.width = `${Math.max(0, Math.min(1, 1 - morphProgress[eid] / morphTimeTotal[eid])) * 100}%`;
    });
  }

  /** Who is inside a transport or Bunker, in place of the text. A click lets that one out. */
  private passengers(world: World, transport: number, row: HTMLElement): void {
    const inside = passengersOf(world, transport);
    if (inside.length === 0) return;
    row.querySelector('.sel-text')?.remove();
    const grid = el('div', 'cargo', row);
    for (const eid of inside) {
      const tile = el('div', 'unit-tile focus', grid);
      tile.title = `${UNIT_DEFS[unitType[eid]]?.name ?? 'Unit'}. Click to let it out`;
      this.icon(tile, this.subjectOf(world, eid), faction[eid]);
      this.tiles.push({ eid, bar: el('i', '', el('em', '', tile)) });
      tile.addEventListener('pointerdown', (event) => { if (event.button === 0) this.hooks.onPassenger(transport, eid); });
    }
  }

  private buildGrid(world: World, ids: readonly number[], focused: ReadonlySet<number>): void {
    const width = this.body.clientWidth || 700;
    // A small selection gets two rows of larger tiles
    const large = ids.length <= Math.floor((width - 24) / LARGE_STEP) * 2;
    const columns = Math.max(4, Math.floor((width - 24) / (large ? LARGE_STEP : TILE_STEP)));
    const fits = columns * (large ? 2 : TILE_ROWS);
    this.tilesPerPage = ids.length <= fits ? fits : Math.max(4, columns - 1) * TILE_ROWS; // the page buttons take a column
    const pages = Math.ceil(ids.length / this.tilesPerPage);
    this.page = Math.min(this.page, pages - 1);
    if (pages > 1) {
      const nav = el('div', 'sel-pages', this.body);
      for (let p = 0; p < Math.min(6, pages); p++) {
        const button = el('button', p === this.page ? 'on' : '', nav);
        button.textContent = String(p + 1);
        button.addEventListener('pointerdown', () => { this.page = p; });
      }
    }
    const grid = el('div', pages > 1 ? 'sel-grid paged' : large ? 'sel-grid large' : 'sel-grid', this.body);
    for (const eid of ids.slice(this.page * this.tilesPerPage, (this.page + 1) * this.tilesPerPage)) {
      const tile = el('div', focused.has(eid) ? 'unit-tile focus' : 'unit-tile', grid);
      this.icon(tile, this.subjectOf(world, eid), faction[eid]);
      const bar = el('i', '', el('em', '', tile));
      if (isEgg(eid) || hasComponents(world, eid, UNIT_TYPE) || hasComponents(world, eid, BUILDING)) this.tiles.push({ eid, bar });
      tile.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        const wide = event.ctrlKey || event.metaKey;
        this.hooks.onTile(eid, event.shiftKey ? (wide ? 'remove-type' : 'remove') : wide ? 'select-type' : 'select');
      });
    }
  }

  destroy(): void {
    this.studio.dispose();
    this.element.remove();
  }
}
