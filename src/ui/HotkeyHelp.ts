import type { Faction } from '../constants';
import { getHotkeyLayout } from '../input/hotkeyLayout';
import { hotkeyReference, type HotkeySection } from '../input/CommandCard';

const GENERAL: HotkeySection[] = [
  { title: 'Control groups', rows: [
    ['1 to 0', 'Recall. Tap twice to centre'], ['Ctrl + number', 'Set group'], ['Shift + number', 'Add to group'],
    ['Alt + number', 'Set, and leave other groups'], ['Alt + Shift + number', 'Add, and leave other groups'], ['Tab', 'Next unit type'],
  ] },
  { title: 'Camera', rows: [
    ['F5 to F8', 'Go to saved view'], ['Shift or Ctrl + F5 to F8', 'Save view'], ['Space', 'Last alert'], ['Backspace', 'Next town hall'], ['Home', 'First town hall'],
  ] },
  { title: 'Selection', rows: [
    ['F1', 'Next idle worker'], ['Ctrl + F1', 'All idle workers'], ['F2', 'Army'], ['F3', 'All workers'], ['Ctrl + click', 'Same type on screen'], ['Shift + click', 'Add or remove'],
  ] },
  { title: 'Orders', rows: [
    ['A', 'Attack'], ['S', 'Stop'], ['H', 'Hold position'], ['P', 'Patrol'], ['M', 'Move'], ['G', 'Gather'], ['C', 'Return cargo'], ['Shift', 'Queue orders'], ['Esc', 'Back or cancel'], ['F10', 'Pause'],
  ] },
];

const GRID_HELP: HotkeySection[] = [
  { title: 'Grid hotkeys', rows: [
    ['Q W E R T', 'Top row of the command card'], ['A S D F G', 'Middle row'], ['Z X C V B', 'Bottom row'], ['Esc', 'Back or cancel'],
  ] },
  { title: 'Orders', rows: [
    ['Q', 'Move'], ['W', 'Stop'], ['E', 'Hold position'], ['R', 'Patrol'], ['T', 'Attack'], ['A', 'Gather (workers)'], ['S', 'Return cargo (workers)'], ['Z', 'Build (workers)'], ['X', 'Build advanced (workers)'],
    ['G', 'Rally point (structures)'], ['Shift', 'Queue orders'], ['F10', 'Pause'],
  ] },
];

/** Full-screen hotkey list, opened with F11. */
export class HotkeyHelp {
  private readonly panel = document.createElement('div');

  constructor(container: HTMLElement, owner: Faction) {
    this.panel.id = 'hotkey-help';
    const sections = getHotkeyLayout() === 'grid' ? [...GENERAL.filter((s) => s.title !== 'Orders'), ...GRID_HELP] : [...GENERAL, ...hotkeyReference(owner)];
    const list = sections.map(({ title, rows }) =>
      `<section><h3>${title}</h3>${rows.map(([key, label]) => `<div class="row"><span>${label}</span><kbd>${key}</kbd></div>`).join('')}</section>`).join('');
    this.panel.innerHTML = `<header><h2>Hotkeys</h2><button class="btn">Close</button></header><div class="list">${list}</div>`;
    this.panel.querySelector('button')!.addEventListener('click', () => this.toggle());
    container.append(this.panel);
  }

  get open(): boolean { return this.panel.style.display === 'flex'; }

  toggle(): void { this.panel.style.display = this.open ? 'none' : 'flex'; }
}
