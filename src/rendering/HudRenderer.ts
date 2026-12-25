import { Faction, UpgradeType } from '../constants';

export interface HudState {
  minerals: number;
  gas: number;
  supplyUsed: number;
  supplyProvided: number;
  time: number;
  workers: number;
  upgrades: Uint8Array;
  apm: number;
  speed: number;
  mineralIncome: number;
  gasIncome: number;
}

const WEAPONS = [UpgradeType.InfantryWeapons, UpgradeType.VehicleWeapons, UpgradeType.ShipWeapons, UpgradeType.ZergMelee, UpgradeType.ZergRanged, UpgradeType.FlyerAttacks];
const ARMOR = [UpgradeType.InfantryArmor, UpgradeType.VehicleArmor, UpgradeType.ZergCarapace, UpgradeType.FlyerCarapace];

/** Resources in the top right, match clock and macro readouts in the top left. */
export class HudRenderer {
  private readonly values: Record<'minerals' | 'gas' | 'supply', HTMLElement>;
  private readonly incomes: Record<'minerals' | 'gas', HTMLElement>;
  private readonly match = document.createElement('div');
  private lastMatch = '';

  constructor(container: HTMLElement, owner: Faction) {
    const hud = document.createElement('div');
    hud.id = 'resource-hud';
    const entry = (icon: string): { value: HTMLElement; note: HTMLElement } => {
      const box = document.createElement('div');
      box.className = 'bank';
      box.innerHTML = icon;
      const text = document.createElement('div');
      const value = document.createElement('span');
      const note = document.createElement('small');
      text.append(value, note);
      box.appendChild(text);
      hud.appendChild(box);
      return { value, note };
    };
    const crystal = '<svg viewBox="0 0 32 32"><path d="M10 28L6 13l5-9 5 8 4-6 6 9-4 13z" fill="#4ec5ff" stroke="#d5f3ff" stroke-width="1.5"/><path d="M16 12v16M11 4l1 24" stroke="#d5f3ff" fill="none"/></svg>';
    const gasIcon = '<svg viewBox="0 0 32 32"><path d="M16 3c5 7 9 11 9 17a9 9 0 01-18 0c0-6 4-10 9-17z" fill="#43d873" stroke="#d3ffdf" stroke-width="1.5"/><circle cx="13" cy="20" r="2.5" fill="#d3ffdf"/></svg>';
    // Stacked crates for Terran, a brood sac for Zerg
    const supplyIcon = owner === Faction.Zerg
      ? '<svg viewBox="0 0 32 32"><path d="M16 4c7 0 11 6 11 12s-4 9-6 9l1 5-4-4h-4l-4 4 1-5c-2 0-6-3-6-9S9 4 16 4z" fill="#c2613a" stroke="#ffd2ac" stroke-width="1.5"/><path d="M10 11c4 3 8 3 12 0M9 17c4 3 10 3 14 0" stroke="#ffd2ac" fill="none" stroke-width="1.3"/></svg>'
      : '<svg viewBox="0 0 32 32"><path d="M16 3l12 6v13l-12 7-12-7V9z" fill="#8b6d2c" stroke="#ffe3a0" stroke-width="1.5" stroke-linejoin="round"/><path d="M4 9l12 6 12-6M16 15v14M10 6l12 6v6" stroke="#ffe3a0" fill="none" stroke-width="1.3"/></svg>';
    const minerals = entry(crystal);
    const gas = entry(gasIcon);
    const supply = entry(supplyIcon);
    this.values = { minerals: minerals.value, gas: gas.value, supply: supply.value };
    this.incomes = { minerals: minerals.note, gas: gas.note };
    this.match.id = 'match-hud';
    container.append(hud, this.match);
  }

  update(state: HudState): void {
    const set = (node: HTMLElement, text: string): void => { if (node.textContent !== text) node.textContent = text; };
    set(this.values.minerals, String(Math.floor(state.minerals)));
    set(this.values.gas, String(Math.floor(state.gas)));
    set(this.values.supply, `${Math.ceil(state.supplyUsed)} / ${Math.min(200, state.supplyProvided)}`);
    const free = Math.min(200, state.supplyProvided) - state.supplyUsed;
    this.values.supply.className = state.supplyProvided === 0 || (state.supplyProvided >= 200 && free > 0) ? 'supply' : free <= 0 ? 'supply blocked' : free <= 3 ? 'supply close' : 'supply';
    set(this.incomes.minerals, state.mineralIncome > 0 ? `+${Math.round(state.mineralIncome)}/min` : '');
    set(this.incomes.gas, state.gasIncome > 0 ? `+${Math.round(state.gasIncome)}/min` : '');

    const seconds = Math.floor(state.time);
    const parts = [`<b>${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}</b>`, `APM <i>${state.apm}</i>`, `Workers <i>${state.workers}</i>`];
    if (state.speed !== 1) parts.push(`Speed <i>${state.speed}x</i>`);
    const { upgrades } = state;
    const sum = (types: readonly UpgradeType[]): number => types.reduce((total, type) => total + upgrades[type], 0);
    const levels = sum(WEAPONS);
    const armor = sum(ARMOR);
    if (levels + armor > 0) parts.push(`Upgrades <i>${levels} / ${armor}</i>`);
    const html = parts.map((part) => `<span>${part}</span>`).join('');
    if (html !== this.lastMatch) { this.lastMatch = html; this.match.innerHTML = html; }
  }
}
