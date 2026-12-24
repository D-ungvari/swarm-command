import { chord } from './KeyChord';

/** Reader for StarCraft II's .SC2Hotkeys files: sections of `Id=Key,Key`, where a missing id keeps the base layout's key. */

export type BaseLayout = 'standard' | 'lefty' | 'grid' | 'grid-lefty' | 'classic';

export interface HotkeyProfile {
  name: string;
  base: BaseLayout;
  /** Keys by id in lower case. An empty list means the player took the key away. */
  bindings: ReadonlyMap<string, readonly string[]>;
  /** Keys this browser cannot see, as written in the file. */
  unknownKeys: readonly string[];
}

const SUFFIXES: Record<string, BaseLayout> = { _nrs: 'lefty', _gls: 'grid', _grs: 'grid-lefty', _sc1: 'classic' };

const TOKENS: Record<string, string> = {
  escape: 'Escape', tab: 'Tab', space: 'Space', capslock: 'CapsLock', enter: 'Enter', backspace: 'Backspace', pause: 'Pause', home: 'Home', end: 'End', pageup: 'PageUp',
  pagedown: 'PageDown', delete: 'Delete', insert: 'Insert', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', printscreen: 'PrintScreen', numlock: 'NumLock',
  scrolllock: 'ScrollLock', clear: 'NumpadClear', grave: 'Backquote', minus: 'Minus', equals: 'Equal', bracketopen: 'BracketLeft', bracketclose: 'BracketRight', backslash: 'Backslash',
  semicolon: 'Semicolon', apostrophe: 'Quote', comma: 'Comma', period: 'Period', slash: 'Slash', oem102: 'IntlBackslash', numpadplus: 'NumpadAdd', numpadminus: 'NumpadSubtract',
  numpadmultiply: 'NumpadMultiply', numpaddivide: 'NumpadDivide', numpaddecimal: 'NumpadDecimal', middlemousebutton: 'Mouse3', backmousebutton: 'Mouse4', forwardmousebutton: 'Mouse5',
  control: 'ControlLeft', shift: 'ShiftLeft', alt: 'AltLeft', option: 'AltLeft',
};
/** The mouse buttons every game has anyway. */
const PLAIN_BUTTONS = new Set(['leftmousebutton', 'rightmousebutton']);

/** Key code of one key name, or null when there is none. */
export function keyToken(token: string): string | null {
  const name = token.trim().toLowerCase();
  if (/^[a-z]$/.test(name)) return `Key${name.toUpperCase()}`;
  if (/^[0-9]$/.test(name)) return `Digit${name}`;
  if (/^f([1-9]|1[0-9]|2[0-4])$/.test(name)) return name.toUpperCase();
  if (/^numpad[0-9]$/.test(name)) return `Numpad${name.slice(-1)}`;
  return TOKENS[name] ?? null;
}

/** "Control+Shift+A" as a chord. Modifiers come in any order; Macs write Option for Alt. */
function readChord(text: string): string | null {
  const parts = text.split('+').map((part) => part.trim().toLowerCase());
  const code = keyToken(parts.pop() ?? '');
  if (!code || parts.some((part) => !['control', 'shift', 'alt', 'option', 'command'].includes(part))) return null;
  return chord(code, parts.includes('control') || parts.includes('command'), parts.includes('shift'), parts.includes('alt') || parts.includes('option'));
}

export function parseProfile(name: string, text: string): HotkeyProfile {
  const bindings = new Map<string, string[]>();
  const unknownKeys = new Set<string>();
  let base: BaseLayout = 'standard';
  let section = '';
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    const heading = /^\[(.+)\]$/.exec(line);
    if (heading) { section = heading[1].trim().toLowerCase(); continue; }
    const split = line.indexOf('=');
    if (split <= 0) continue;
    const id = line.slice(0, split).trim().toLowerCase();
    const value = line.slice(split + 1).trim();
    if (section === 'settings') {
      if (id === 'suffix') base = SUFFIXES[value.toLowerCase()] ?? base;
      else if (id === 'grid' && value === '1' && base === 'standard') base = 'grid';
      continue;
    }
    if (section !== 'hotkeys' && section !== 'commands') continue;
    const chords: string[] = [];
    for (const part of value.split(',')) {
      const token = part.trim();
      if (!token || token.toLowerCase() === 'none' || PLAIN_BUTTONS.has(token.toLowerCase())) continue;
      const read = readChord(token);
      if (read) { if (!chords.includes(read)) chords.push(read); } else unknownKeys.add(token);
    }
    bindings.set(id, chords);
  }
  if (bindings.size === 0) throw new Error('This is not a StarCraft II hotkey file: it has no key bindings in it.');
  return { name, base, bindings, unknownKeys: [...unknownKeys] };
}

/** Combinations the browser keeps for itself unless the game runs in full screen. */
export const RESERVED_CHORDS: ReadonlySet<string> = new Set(['Ctrl+KeyW', 'Ctrl+KeyT', 'Ctrl+KeyN', 'Ctrl+Tab', 'Ctrl+Shift+KeyW', 'Ctrl+Shift+KeyT', 'Ctrl+Shift+KeyN', 'Ctrl+Shift+Tab', 'Ctrl+F4', 'Alt+F4', 'Alt+Tab', 'Alt+Space']);
