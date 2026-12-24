import type { Faction } from '../constants';
import type { Keymap } from '../input/Keymap';
import { hotkeyReference, type HotkeySection } from '../input/CommandCard';

function general(keymap: Keymap): HotkeySection[] {
  const groups = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0], views = [0, 1, 2, 3, 4, 5, 6, 7];
  const row = (id: string, label: string): readonly [string, string] => [keymap.label(id) || 'No key', label];
  return [
    { title: 'Control groups', rows: [
      [keymap.rowLabel('controlgrouprecall', groups), 'Recall. Tap twice to centre'], [keymap.rowLabel('controlgroupassign', groups), 'Set'], [keymap.rowLabel('controlgroupappend', groups), 'Add'],
      [keymap.rowLabel('controlgroupassignandsteal', groups), 'Set, and leave others'], [keymap.rowLabel('controlgroupappendandsteal', groups), 'Add, and leave others'],
      row('subgroupnext', 'Next unit type'), row('subgroupprev', 'Previous unit type'),
    ] },
    { title: 'Camera', rows: [
      [keymap.rowLabel('cameraview', views), 'Go to view'], [keymap.rowLabel('camerasave', views), 'Save view'],
      row('alertrecall', 'Last alert'), row('towncamera', 'Next town hall'), row('game:first-hall', 'First town hall'), row('cameracenter', 'Centre on selection'),
    ] },
    { title: 'Selection', rows: [
      row('idleworker', 'Next idle worker'), row('game:all-idle', 'All idle workers'), row('armyselect', 'Army'), row('game:workers', 'All workers'),
      ['Ctrl + click', 'Same type on screen'], ['Shift + click', 'Add or remove'],
    ] },
    { title: 'Match', rows: [row('menugame', 'Menu'), row('pausegame', 'Pause'), row('game:faster', 'Faster'), row('game:slower', 'Slower')] },
  ];
}

/** Full-screen list of the keys in the player's layout. */
export class HotkeyHelp {
  private readonly panel = document.createElement('div');

  constructor(container: HTMLElement, owner: Faction, keymap: Keymap) {
    this.panel.id = 'hotkey-help';
    this.panel.innerHTML = '<header><h2>Hotkeys</h2><button class="btn">Close</button></header>';
    const list = document.createElement('div');
    list.className = 'list';
    for (const { title, rows } of [...general(keymap), ...hotkeyReference(owner, keymap)]) {
      const section = document.createElement('section');
      const heading = document.createElement('h3');
      heading.textContent = title;
      section.append(heading, ...rows.map(([key, label]) => {
        const row = document.createElement('div');
        row.className = 'row';
        const name = document.createElement('span'), cap = document.createElement('kbd');
        name.textContent = label;
        cap.textContent = key;
        row.append(name, cap);
        return row;
      }));
      list.appendChild(section);
    }
    this.panel.append(list);
    this.panel.querySelector('button')!.addEventListener('click', () => this.toggle());
    container.append(this.panel);
  }

  get open(): boolean { return this.panel.style.display === 'flex'; }

  toggle(): void { this.panel.style.display = this.open ? 'none' : 'flex'; }
}
