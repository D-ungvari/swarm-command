import { soundManager } from '../audio/SoundManager';
import { getHotkeyLayout, setHotkeyLayout, type HotkeyLayout } from '../input/hotkeyLayout';
import { getQualitySetting, setQualitySetting, type QualitySetting } from '../render3d/quality';
import { getUiSize, setUiSize, type UiSize } from './scale';

let serial = 0;

/** Settings shared by the main menu and the pause menu. Each is saved as soon as it changes. */
export function createOptions(inMatch: boolean): HTMLElement {
  const root = document.createElement('div');
  root.className = 'options';
  const row = (label: string, note: string, control: HTMLElement): void => {
    const text = document.createElement('label');
    control.id = `option-${++serial}`;
    text.htmlFor = control.id;
    text.textContent = label;
    if (note) { const small = document.createElement('small'); small.textContent = note; text.appendChild(small); }
    root.append(text, control);
  };
  const select = <T extends string>(label: string, note: string, value: T, choices: ReadonlyArray<readonly [T, string]>, apply: (value: T) => void): void => {
    const node = document.createElement('select');
    for (const [key, name] of choices) node.add(new Option(name, key, false, key === value));
    node.addEventListener('change', () => { apply(node.value as T); node.blur(); });
    row(label, note, node);
  };
  const next = inMatch ? 'From the next match' : '';
  const volume = document.createElement('input');
  volume.type = 'range';
  volume.max = '100';
  volume.value = String(Math.round(soundManager.volume * 100));
  volume.addEventListener('input', () => soundManager.setVolume(Number(volume.value) / 100));
  row('Volume', '', volume);
  select<UiSize>('Interface size', '', getUiSize(), [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], setUiSize);
  select<QualitySetting>('Graphics', next || 'Automatic steps down on slow machines', getQualitySetting(),
    [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], setQualitySetting);
  select<HotkeyLayout>('Hotkeys', next || 'Grid uses the keys as they sit on the keyboard', getHotkeyLayout(), [['standard', 'Standard'], ['grid', 'Grid']], setHotkeyLayout);
  return root;
}
