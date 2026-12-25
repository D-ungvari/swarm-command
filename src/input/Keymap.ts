import { chord, chordLabel, matches, placeChord, type KeyPress } from './KeyChord';
import { OTHER_BASES } from './sc2Defaults';
import { keyToken, parseProfile, type BaseLayout, type HotkeyProfile } from './Sc2Hotkeys';

export type HotkeyLayout = 'standard' | 'grid' | 'imported';

const LAYOUT_KEY = 'swarm-hotkeys';
const PROFILE_KEY = 'swarm-hotkey-profile';
const GRID = 'QWERTASDFGZXCVB';
const LEFTY_GRID = ['KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'];

export type CameraMove = 'up' | 'down' | 'left' | 'right';

/** Keys that work whatever is selected. Ids are StarCraft II's in lower case; those with a colon are this game's own. */
function globalDefaults(lefty: boolean): Array<readonly [string, string]> {
  const row = lefty ? ['Equal', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'] : Array.from({ length: 10 }, (_, i) => `Digit${i}`);
  const views = lefty ? ['F8', 'F9', 'F10', 'F11'] : ['F5', 'F6', 'F7', 'F8'];
  const next = lefty ? 'Backslash' : 'Tab';
  return [
    ...row.flatMap((code, i): Array<readonly [string, string]> => [
      [`controlgrouprecall${i}`, code], [`controlgroupassign${i}`, chord(code, true)], [`controlgroupappend${i}`, chord(code, false, true)],
      [`controlgroupassignandsteal${i}`, chord(code, false, false, true)], [`controlgroupappendandsteal${i}`, chord(code, false, true, true)],
    ]),
    ...views.flatMap((code, i): Array<readonly [string, string]> => [
      [`cameraview${i}`, code], [`cameraview${i + 4}`, chord(code, false, true)], [`camerasave${i}`, chord(code, true)], [`camerasave${i + 4}`, chord(code, true, true)],
    ]),
    ['subgroupnext', next], ['subgroupprev', chord(next, false, true)], ['idleworker', lefty ? 'Backspace' : 'F1'], ['armyselect', lefty ? 'F5' : 'F2'],
    ['alertrecall', 'Space'], ['towncamera', lefty ? 'BracketRight' : 'Backspace'], ['cameracenter', chord('KeyF', true)],
    ['menugame', lefty ? 'F2' : 'F10'], ['pausegame', 'Pause'], ['menuhelp', lefty ? 'F4' : ''],
    ['cameramoveup', 'ArrowUp'], ['cameramovedown', 'ArrowDown'], ['cameramoveleft', 'ArrowLeft'], ['cameramoveright', 'ArrowRight'],
    ['targetchoose', ''], ['targetcancel', ''], ['smartcommand', ''],
  ];
}
/** This game's extras give way to anything an imported profile puts on the same key. */
const EXTRAS: ReadonlyArray<readonly [string, string]> = [
  ['game:workers', 'F3'], ['game:first-hall', 'Home'], ['game:fog', 'F9'], ['game:faster', 'NumpadAdd'], ['game:slower', 'NumpadSubtract'],
  ['game:help', 'F11'], ['game:debug', 'F12'], ['game:cancel', 'Delete'],
];

export const isGlobalId = (id: string): boolean => GLOBAL_IDS.has(id);
const GLOBAL_IDS: ReadonlySet<string> = new Set(globalDefaults(false).map(([id]) => id));

export interface GlobalKey { id: string; /** Set by an imported profile rather than by default. */ custom: boolean }

/** Which key does what: the built-in layouts, or a StarCraft II profile on top of the layout it was made from. */
export class Keymap {
  private readonly globals = new Map<string, GlobalKey>();
  private readonly chordsById = new Map<string, string[]>();
  readonly base: BaseLayout;

  constructor(readonly layout: HotkeyLayout = 'standard', readonly profile: HotkeyProfile | null = null) {
    this.base = profile?.base ?? 'standard';
    const bind = (id: string, binding: string, custom: boolean): void => {
      // Escape backs out of things first of all; it cannot also open the menu
      if (!binding || this.globals.has(binding) || (id === 'menugame' && binding === 'Escape')) return;
      this.globals.set(binding, { id, custom });
      const list = this.chordsById.get(id);
      if (list) list.push(binding); else this.chordsById.set(id, [binding]);
    };
    const defaults = globalDefaults(this.base === 'lefty' || this.base === 'grid-lefty');
    for (const [id] of defaults) for (const binding of profile?.bindings.get(id) ?? []) bind(id, binding, true);
    for (const [id, binding] of defaults) if (!profile?.bindings.has(id) || (id === 'menugame' && this.keysOf(id).length === 0)) bind(id, binding, false);
    for (const [id, binding] of EXTRAS) bind(id, binding, false);
    // Ctrl with the idle worker key takes all of them, as in SC2
    for (const binding of this.keysOf('idleworker')) if (!binding.includes('+')) bind('game:all-idle', chord(binding, true), false);
  }

  /** What a press does apart from the command card. */
  global(press: KeyPress): GlobalKey | null {
    for (const [binding, key] of this.globals) if (matches(binding, press) === 'exact') return key;
    return null;
  }

  keysOf(id: string): readonly string[] { return this.chordsById.get(id) ?? []; }

  /** Name of the first key of a global command, empty when it has none. */
  label(id: string): string { return chordLabel(this.keysOf(id)[0] ?? ''); }

  /** Keys of a numbered row such as the control groups: "Ctrl + 1 2 3". */
  rowLabel(id: string, numbers: readonly number[]): string {
    const labels = numbers.map((n) => this.label(`${id}${n}`)).filter((label) => label !== '');
    if (labels.length === 0) return 'No key';
    const prefix = /^(?:(?:Ctrl|Shift|Alt)\+)*(?:Num )?/.exec(labels[0])![0];
    const rest = labels.map((label) => (label.startsWith(prefix) ? label.slice(prefix.length) : ''));
    // Ten numbers in a row, as on every keyboard: a list of them would not fit on one line
    if (rest.join('') === '1234567890') return `${prefix.replaceAll('+', ' + ')}1 to 0`;
    return prefix && rest.every((label) => label && !/.[+]/.test(label)) ? `${prefix.replaceAll('+', ' + ')}${rest.join(' ')}` : labels.join(' ');
  }

  /**
   * Keys of a command card button. `ids` are the StarCraft II names it goes by, `slot` its place on the card and
   * `standard` its key code in this game's Standard layout.
   */
  cardKeys(ids: readonly string[], slot: number, standard: string): { keys: readonly string[]; custom: boolean } {
    // A grid has one key for each place, Cancel and Back included; Escape still answers for them
    const back = standard === 'Escape' ? ['Escape'] : [];
    if (this.layout === 'grid') return { keys: [placeChord(`Key${GRID[slot]}`), ...back], custom: false };
    if (standard === 'Escape' && !this.profile) return { keys: back, custom: false };
    if (this.profile) {
      for (const id of ids) {
        const own = this.profile.bindings.get(id);
        // Escape always leads back out, whatever else is bound to it
        if (own) return { keys: standard === 'Escape' && !own.includes('Escape') ? [...own, 'Escape'] : own, custom: true };
      }
      if (this.base === 'grid') return { keys: [`Key${GRID[slot]}`, ...back], custom: false };
      if (this.base === 'grid-lefty') return { keys: [LEFTY_GRID[slot], ...back], custom: false };
      if (standard !== 'Escape' && this.base !== 'standard') {
        for (const id of ids) {
          const token = OTHER_BASES[id]?.[this.base === 'lefty' ? 0 : 1];
          if (token) return { keys: [keyToken(token)!], custom: false };
        }
      }
    }
    return { keys: [standard], custom: false };
  }

  /** Whether the browser must be kept from acting on a press. */
  uses(press: KeyPress): boolean {
    const key = this.global(press);
    // F12 opens the browser's own tools
    if (key && key.id !== 'game:debug') return true;
    if (this.profile) for (const list of this.profile.bindings.values()) if (list.some((binding) => matches(binding, press) !== null)) return true;
    return false;
  }

  /** Held camera keys as arrow keys. */
  heldCameraKeys(held: ReadonlySet<string>): ReadonlySet<string> {
    if (!this.profile) return held;
    const arrows = new Set<string>();
    for (const [id, arrow] of [['cameramoveup', 'ArrowUp'], ['cameramovedown', 'ArrowDown'], ['cameramoveleft', 'ArrowLeft'], ['cameramoveright', 'ArrowRight']] as const) {
      if (this.keysOf(id).some((code) => held.has(code))) arrows.add(arrow);
    }
    return arrows;
  }
}

let current: Keymap | null = null;

/** The layout chosen in the options. */
export function getKeymap(): Keymap {
  if (current) return current;
  if (typeof localStorage === 'undefined') return current = new Keymap();
  const layout = localStorage.getItem(LAYOUT_KEY);
  const profile = layout === 'imported' ? savedProfile() : null;
  return current = profile ? new Keymap('imported', profile) : new Keymap(layout === 'grid' ? 'grid' : 'standard');
}

export function setHotkeyLayout(layout: HotkeyLayout): void {
  localStorage.setItem(LAYOUT_KEY, layout);
  current = null;
}

/** Keep the file as it came, so a later version of the importer can read more out of it. */
export function saveProfile(name: string, text: string): HotkeyProfile {
  const profile = parseProfile(name, text);
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, text }));
  setHotkeyLayout('imported');
  return profile;
}

export function savedProfile(): HotkeyProfile | null {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null') as { name?: unknown; text?: unknown } | null;
    return typeof raw?.name === 'string' && typeof raw.text === 'string' ? parseProfile(raw.name, raw.text) : null;
  } catch { return null; }
}
