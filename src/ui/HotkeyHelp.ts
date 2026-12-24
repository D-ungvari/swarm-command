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

/** Full-screen hotkey list, opened with F11 or the corner button. */
export class HotkeyHelp {
  private readonly panel = document.createElement('div');

  constructor(container: HTMLElement, owner: Faction) {
    this.panel.id = 'hotkey-help';
    this.panel.style.cssText = `position:fixed;inset:48px 60px 60px;z-index:60;display:none;overflow:auto;padding:22px 28px;columns:240px;column-gap:28px;
      background:rgba(5,9,15,.95);border:1px solid #35506f;border-radius:6px;font:13px/1.6 'Segoe UI',Roboto,Arial,sans-serif;color:#cfe0f2;`;
    for (const section of getHotkeyLayout() === 'grid' ? [...GENERAL.filter((s) => s.title !== 'Orders'), ...GRID_HELP] : [...GENERAL, ...hotkeyReference(owner)]) {
      const block = document.createElement('section');
      block.style.cssText = 'break-inside:avoid;margin-bottom:14px;';
      const title = document.createElement('div');
      title.textContent = section.title;
      title.style.cssText = 'font-weight:600;color:#fff;border-bottom:1px solid #24384f;margin-bottom:3px;';
      block.appendChild(title);
      for (const [key, label] of section.rows) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;justify-content:space-between;gap:12px;';
        const name = document.createElement('span');
        name.textContent = label;
        const code = document.createElement('span');
        code.textContent = key;
        code.style.cssText = 'color:#ffe27a;white-space:nowrap;';
        row.append(name, code);
        block.appendChild(row);
      }
      this.panel.appendChild(block);
    }
    this.panel.addEventListener('click', () => this.toggle());
    const button = document.createElement('button');
    button.id = 'hotkey-button';
    button.textContent = 'Hotkeys (F11)';
    button.style.cssText = `position:fixed;left:12px;top:40px;z-index:11;padding:4px 10px;cursor:pointer;color:#9db7d4;background:rgba(6,12,20,.6);
      border:1px solid #2b3f57;border-radius:3px;font:12px 'Segoe UI',Roboto,Arial,sans-serif;`;
    button.addEventListener('click', () => { this.toggle(); button.blur(); });
    container.append(this.panel, button);
  }

  toggle(): void { this.panel.style.display = this.panel.style.display === 'none' ? 'block' : 'none'; }
}
