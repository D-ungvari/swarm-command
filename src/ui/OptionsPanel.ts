import { soundManager } from '../audio/SoundManager';
import { setSubtitles, subtitlesOn } from '../rendering/Subtitles';
import { type CameraOptions, cameraOptions, setCameraOptions } from '../input/cameraOptions';
import { chordLabel } from '../input/KeyChord';
import { getKeymap, isGlobalId, saveProfile, savedProfile, setHotkeyLayout, type HotkeyLayout } from '../input/Keymap';
import { COMMAND_IDS } from '../input/sc2Ids';
import { RESERVED_CHORDS, type HotkeyProfile } from '../input/Sc2Hotkeys';
import { getQualitySetting, setQualitySetting, type QualitySetting } from '../render3d/quality';
import { toggleFullscreen } from './fullscreen';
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
  const select = <T extends string>(label: string, note: string, value: T, choices: ReadonlyArray<readonly [T, string]>, apply: (value: T) => void): HTMLSelectElement => {
    const node = document.createElement('select');
    for (const [key, name] of choices) node.add(new Option(name, key, false, key === value));
    node.addEventListener('change', () => { apply(node.value as T); node.blur(); });
    row(label, note, node);
    return node;
  };
  const next = inMatch ? 'From the next match' : '';
  const slider = (label: string, value: number, apply: (value: number) => void): void => {
    const node = document.createElement('input');
    node.type = 'range';
    node.max = '100';
    node.value = String(Math.round(value * 100));
    node.addEventListener('input', () => apply(Number(node.value) / 100));
    row(label, '', node);
  };
  const { engine } = soundManager;
  slider('Volume', soundManager.volume, (value) => soundManager.setVolume(value));
  slider('Battle sounds', engine.level('effects'), (value) => engine.setLevel('effects', value));
  slider('Voices', engine.level('voices'), (value) => engine.setLevel('voices', value));
  slider('Interface sounds', engine.level('interface'), (value) => engine.setLevel('interface', value));
  select<'on' | 'off'>('Subtitles', 'The words of units and the announcer', subtitlesOn() ? 'on' : 'off', [['off', 'Off'], ['on', 'On']], (value) => setSubtitles(value === 'on'));
  select<UiSize>('Interface size', '', getUiSize(), [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']], setUiSize);
  const camera = cameraOptions();
  slider('Camera speed, arrow keys', camera.keys / 100, (value) => setCameraOptions({ keys: value * 100 }));
  slider('Camera speed, middle button', camera.drag / 100, (value) => setCameraOptions({ drag: value * 100 }));
  select<'on' | 'off'>('Scroll at the screen edge', '', camera.edgeScroll ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], (value) => setCameraOptions({ edgeScroll: value === 'on' }));
  slider('Camera speed, screen edge', camera.edge / 100, (value) => setCameraOptions({ edge: value * 100 }));
  select<CameraOptions['zoomStep']>('Zoom step of the wheel', '', camera.zoomStep, [['fine', 'Small'], ['normal', 'Normal'], ['coarse', 'Large']], (zoomStep) => setCameraOptions({ zoomStep }));
  select<QualitySetting>('Graphics', next || 'Automatic steps down on slow machines', getQualitySetting(),
    [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], setQualitySetting);
  const saved = savedProfile();
  const layout = select<HotkeyLayout>('Hotkeys', next || 'Grid uses the keys as they sit on the keyboard', saved || getKeymap().layout !== 'imported' ? getKeymap().layout : 'standard',
    [['standard', 'Standard'], ['grid', 'Grid'], ...(saved ? [['imported', saved.name] as const] : [])], setHotkeyLayout);

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.SC2Hotkeys';
  file.hidden = true;
  const pick = document.createElement('button');
  pick.className = 'btn small';
  pick.textContent = 'Import file';
  pick.addEventListener('click', () => { file.click(); pick.blur(); });
  const report = document.createElement('p');
  report.className = 'import-report';
  report.setAttribute('role', 'status');
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    chosen.text().then((text) => {
      const profile = saveProfile(chosen.name.replace(/\.SC2Hotkeys$/i, ''), text);
      layout.querySelector('[value="imported"]')?.remove();
      layout.add(new Option(profile.name, 'imported', false, true));
      report.classList.remove('bad');
      report.textContent = describeImport(profile, inMatch);
    }).catch((error: unknown) => {
      report.classList.add('bad');
      report.textContent = error instanceof Error ? error.message : 'The file could not be read.';
    });
  });
  row('StarCraft II hotkeys', 'Your .SC2Hotkeys file, from Documents / StarCraft II / Accounts / your number / Hotkeys', pick);
  if (document.fullscreenEnabled) {
    const full = document.createElement('button');
    full.className = 'btn small';
    full.textContent = 'Switch';
    full.addEventListener('click', () => { toggleFullscreen().catch(() => { /* the browser said no */ }); full.blur(); });
    row('Full screen', 'Gives the game keys the browser keeps, such as Ctrl+W, in Chrome and Edge', full);
  }
  root.append(file, report);
  return root;
}

/** What came out of a hotkey file, in a sentence or three. */
export function describeImport(profile: HotkeyProfile, inMatch: boolean): string {
  const used = [...profile.bindings].filter(([id]) => COMMAND_IDS.has(id) || isGlobalId(id));
  const reserved = [...new Set(used.flatMap(([, keys]) => keys))].filter((key) => RESERVED_CHORDS.has(key)).map(chordLabel);
  const text = [`${profile.name} is loaded: ${used.length} of its ${profile.bindings.size} entries are for commands in this game${inMatch ? ', from the next match' : ''}. Commands it leaves out keep the keys of the layout it was built on.`];
  if (reserved.length > 0) text.push(`The browser takes ${reserved.join(', ')} unless you play in full screen.`);
  if (profile.unknownKeys.length > 0) text.push(`Keys a browser cannot see: ${profile.unknownKeys.slice(0, 6).join(', ')}.`);
  return text.join(' ');
}
