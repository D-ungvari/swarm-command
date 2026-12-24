import { Faction, UpgradeType } from '../constants';
import { glyphSvg } from '../ui/console/glyphs';

const STYLE = `
#resource-hud { position:fixed; top:0; right:0; z-index:10; display:flex; gap:22px; padding:9px 18px 9px 34px; pointer-events:none; user-select:none;
  font:600 17px 'Segoe UI',Roboto,Arial,sans-serif; font-variant-numeric:tabular-nums; color:#e9f3ff; text-shadow:0 1px 3px #000,0 0 6px #000;
  background:linear-gradient(90deg,transparent,rgba(4,8,14,.72) 14%); }
#resource-hud div { display:flex; align-items:center; gap:7px; min-width:62px; }
#resource-hud small { font-weight:400; font-size:11px; color:#90a9c4; }
#resource-hud svg { width:20px; height:20px; filter:drop-shadow(0 0 3px #000); }
#match-hud { position:fixed; left:0; top:0; z-index:10; display:flex; gap:18px; align-items:baseline; padding:9px 30px 9px 14px; pointer-events:none; user-select:none;
  font:13px 'Segoe UI',Roboto,Arial,sans-serif; font-variant-numeric:tabular-nums; color:#a9bfd8; text-shadow:0 1px 3px #000; background:linear-gradient(270deg,transparent,rgba(4,8,14,.66) 18%); }
#match-hud b { font-size:16px; color:#fff; font-weight:600; }
.scenario-countdown #match-hud { display:none; }
body[data-cursor='target'] { cursor:crosshair; } body[data-cursor='target'] #game-container canvas { cursor:crosshair; }
body[data-cursor='place'] #game-container canvas { cursor:none; }
body[data-cursor='enemy'] #game-container canvas { cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32' fill='none' stroke='%23ff4a38' stroke-width='2.5'%3E%3Ccircle cx='16' cy='16' r='9'/%3E%3Cpath d='M16 3v8M16 21v8M3 16h8M21 16h8'/%3E%3C/svg%3E") 16 16, crosshair; }
`;

export interface HudState {
  minerals: number;
  gas: number;
  supplyUsed: number;
  supplyProvided: number;
  time: number;
  workers: number;
  idleWorkers: number;
  upgrades: Uint8Array;
  apm: number;
  speed: number;
  mineralIncome: number;
  gasIncome: number;
  idleProduction: number;
}

/** Resources in the top right, match clock and macro readouts in the top left. */
export class HudRenderer {
  private readonly values: Record<'minerals' | 'gas' | 'supply', HTMLElement>;
  private readonly incomes: Record<'minerals' | 'gas', HTMLElement>;
  private readonly match = document.createElement('div');
  private lastMatch = '';

  constructor(container: HTMLElement, owner: Faction) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
    const hud = document.createElement('div');
    hud.id = 'resource-hud';
    const entry = (icon: string, color: string): { value: HTMLElement; note: HTMLElement } => {
      const box = document.createElement('div');
      box.style.color = '#fff';
      box.innerHTML = `<span style="color:${color};display:flex">${icon}</span>`;
      const value = document.createElement('span');
      const note = document.createElement('small');
      box.append(value, note);
      hud.appendChild(box);
      return { value, note };
    };
    const crystal = '<svg viewBox="0 0 32 32"><path d="M10 28L6 13l5-9 5 8 4-6 6 9-4 13z" fill="#4ec5ff" stroke="#d5f3ff" stroke-width="1.5"/><path d="M16 12v16M11 4l1 24" stroke="#d5f3ff" fill="none"/></svg>';
    const gasIcon = '<svg viewBox="0 0 32 32"><path d="M16 3c5 7 9 11 9 17a9 9 0 01-18 0c0-6 4-10 9-17z" fill="#43d873" stroke="#d3ffdf" stroke-width="1.5"/><circle cx="13" cy="20" r="2.5" fill="#d3ffdf"/></svg>';
    const supplyIcon = owner === Faction.Zerg ? glyphSvg('larva') : glyphSvg('techlab');
    const minerals = entry(crystal, '#4ec5ff');
    const gas = entry(gasIcon, '#43d873');
    const supply = entry(supplyIcon, '#ffd27a');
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
    this.values.supply.style.color = state.supplyProvided === 0 ? '#fff' : free <= 0 ? '#ff5a48' : free <= 3 && state.supplyProvided < 200 ? '#ffc53a' : '#fff';
    set(this.incomes.minerals, state.mineralIncome > 0 ? `+${Math.round(state.mineralIncome)}/min` : '');
    set(this.incomes.gas, state.gasIncome > 0 ? `+${Math.round(state.gasIncome)}/min` : '');

    const seconds = Math.floor(state.time);
    const parts = [`<b>${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}</b>`, `APM ${state.apm}`, `Workers ${state.workers}`];
    if (state.speed !== 1) parts.push(`Speed ${state.speed}x`);
    if (state.idleWorkers > 0) parts.push(`<span style="color:#ffc53a">Idle workers ${state.idleWorkers}</span>`);
    if (state.idleProduction > 0) parts.push(`<span style="color:#ffc53a">Idle production ${state.idleProduction}</span>`);
    const { upgrades } = state;
    const levels = upgrades[UpgradeType.InfantryWeapons] + upgrades[UpgradeType.ZergMelee] + upgrades[UpgradeType.ZergRanged];
    const armor = upgrades[UpgradeType.InfantryArmor] + upgrades[UpgradeType.ZergCarapace];
    if (levels + armor > 0) parts.push(`Upgrades ${levels} / ${armor}`);
    const html = parts.map((part) => `<span>${part}</span>`).join('');
    if (html !== this.lastMatch) { this.lastMatch = html; this.match.innerHTML = html; }
  }
}
