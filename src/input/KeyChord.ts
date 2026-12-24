/** A key with modifiers, as written in a layout: "Ctrl+Shift+KeyA". Codes are KeyboardEvent.code names, or Mouse3 to Mouse5. */
export interface KeyPress { code: string; shift: boolean; ctrl: boolean; alt: boolean; /** Position on the keyboard, whatever is printed there. */ place?: string }

const MODIFIER_KEYS: Record<string, string> = { AltRight: 'AltLeft', ShiftRight: 'ShiftLeft', ControlRight: 'ControlLeft' };

export function chord(code: string, ctrl = false, shift = false, alt = false): string {
  return `${ctrl ? 'Ctrl+' : ''}${shift ? 'Shift+' : ''}${alt ? 'Alt+' : ''}${code}`;
}

/** A leading @ binds a place on the keyboard instead of a letter, for the Grid layout. */
export const placeChord = (code: string): string => `@${code}`;

export function chordOf(press: KeyPress): string {
  const code = MODIFIER_KEYS[press.code] ?? press.code;
  // A modifier pressed alone also reports itself as held
  return chord(code, press.ctrl && code !== 'ControlLeft', press.shift && code !== 'ShiftLeft', press.alt && code !== 'AltLeft');
}

export type Match = 'exact' | 'queued' | null;

/** Shift queues orders, so a key without Shift still answers while Shift is held. */
export function matches(binding: string, press: KeyPress): Match {
  if (binding.startsWith('@')) {
    if (press.ctrl || press.alt || (press.place ?? press.code) !== binding.slice(1)) return null;
    return press.shift ? 'queued' : 'exact';
  }
  if (binding === chordOf(press)) return 'exact';
  return press.shift && binding === chordOf({ ...press, shift: false }) ? 'queued' : null;
}

const NAMES: Record<string, string> = {
  Escape: 'Esc', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Backspace: 'Bksp', CapsLock: 'Caps', Delete: 'Del', Insert: 'Ins', PageUp: 'PgUp', PageDown: 'PgDn', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  AltLeft: 'Alt', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', Mouse3: 'Mouse 3', Mouse4: 'Mouse 4', Mouse5: 'Mouse 5', IntlBackslash: '<',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
};

/** What is printed on the key. */
export function chordLabel(binding: string): string {
  if (binding === '') return '';
  if (binding.startsWith('@')) return chordLabel(printed.get(binding.slice(1)) ?? binding.slice(1));
  const parts = binding.split('+');
  const code = parts.pop()!;
  return [...parts, NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ')].join('+');
}

/** Letter code by place, for keyboards that are not US. SC2 binds the printed letter, not the place. */
const printed = new Map<string, string>();
const SYMBOLS: Record<string, string> = {
  '`': 'Backquote', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', ',': 'Comma', '.': 'Period', '/': 'Slash',
};

function codeFor(character: string): string | undefined {
  if (/^[a-z]$/i.test(character)) return `Key${character.toUpperCase()}`;
  if (/^[0-9]$/.test(character)) return `Digit${character}`;
  return SYMBOLS[character];
}

export function learnKeyboard(layout: Iterable<readonly [string, string]>): void {
  printed.clear();
  for (const [place, character] of layout) {
    const code = place.startsWith('Numpad') ? undefined : codeFor(character);
    if (code && code !== place) printed.set(place, code);
  }
}

/** Ask the browser what is printed on the keys. Without an answer the first plain press of a key tells. */
export async function detectKeyboard(): Promise<void> {
  const keyboard = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Iterable<readonly [string, string]>> } }).keyboard;
  const layout = await keyboard?.getLayoutMap?.();
  if (layout) learnKeyboard(layout);
}

/** The code of the letter printed on a pressed key. */
export function printedCode(event: { code: string; key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean }): string {
  const { code } = event;
  if (!event.shiftKey && !event.ctrlKey && !event.altKey && !code.startsWith('Numpad')) {
    const seen = codeFor(event.key);
    if (seen && seen !== code) printed.set(code, seen);
  }
  return printed.get(code) ?? code;
}
