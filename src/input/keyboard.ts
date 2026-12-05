import type { BaseValue, Step } from '../model/types';

/**
 * Note input with a keyboard (full version, CLAUDE.md section 5, "Eingabe über die
 * Tastatur", decided 5.12.2026): which key does what. Only the arithmetic, without a screen.
 */

export type KeyCommand =
  | { kind: 'note'; step: Step; chord: boolean }
  | { kind: 'rest' }
  | { kind: 'value'; base: BaseValue }
  | { kind: 'dot' }
  | { kind: 'triplet' }
  | { kind: 'tie' }
  | { kind: 'accidental'; alter: -1 | 0 | 1 }
  | { kind: 'move'; direction: 1 | -1; mark: boolean }
  | { kind: 'step'; direction: 1 | -1 }
  | { kind: 'octave'; direction: 1 | -1 }
  | { kind: 'delete' }
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'copy' }
  | { kind: 'paste' }
  | { kind: 'play' }
  | { kind: 'zoom'; direction: 1 | -1 | 0 };

/** What matters about a key press (the fields of a KeyboardEvent). */
export interface KeyPress {
  /** The character or name of the key ("c", "C", "#", "ArrowUp", " "). */
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  /** The key is held and repeats. */
  repeat: boolean;
}

/** German note names: h is B; b is the flat sign, not a note. */
const NOTE_KEYS: Record<string, Step> = { c: 'C', d: 'D', e: 'E', f: 'F', g: 'G', a: 'A', h: 'B' };

/** The number is the fraction: 1 whole, 2 half, 4 quarter, 8 eighth, 6 sixteenth. */
const VALUE_KEYS: Record<string, BaseValue> = { '1': 192, '2': 96, '4': 48, '8': 24, '6': 12 };

const ARROWS: Record<string, 'left' | 'right' | 'up' | 'down'> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/**
 * The command for a key press, or null if the key is not one of the app's (then the
 * browser or the system keeps it). The character counts, not where the key lies, so that
 * Ctrl + Z works on German keyboards (Z and Y swapped) and "#" on every layout.
 */
export function keyCommand(press: KeyPress): KeyCommand | null {
  const { key, shiftKey } = press;
  // Alt (Option on the Mac) makes other characters and belongs to the system.
  if (press.altKey) return null;
  const arrow = ARROWS[key];
  // Ctrl, or ⌘ on the Mac and iPad (there Ctrl + arrows belong to Mission Control).
  const command = press.ctrlKey || press.metaKey;
  // A held key repeats only for the arrows: letters, digits and the space bar would
  // write a row of notes or let the playback flicker.
  if (press.repeat && !arrow) return null;

  if (command) {
    if (arrow === 'up' || arrow === 'down') return { kind: 'octave', direction: arrow === 'up' ? 1 : -1 };
    switch (key.toLowerCase()) {
      case 'z':
        return shiftKey ? { kind: 'redo' } : { kind: 'undo' };
      case 'c':
        return shiftKey ? null : { kind: 'copy' };
      case 'v':
        return shiftKey ? null : { kind: 'paste' };
      case '+':
      case '=': // "+" on an English keyboard without Shift
        return { kind: 'zoom', direction: 1 };
      case '-':
        return { kind: 'zoom', direction: -1 };
      case '0':
        return { kind: 'zoom', direction: 0 };
    }
    return null; // all other shortcuts stay with the browser (Ctrl + 1, Ctrl + R …)
  }

  if (arrow === 'left' || arrow === 'right') return { kind: 'move', direction: arrow === 'right' ? 1 : -1, mark: shiftKey };
  if (arrow) return shiftKey ? null : { kind: 'step', direction: arrow === 'up' ? 1 : -1 };

  // Letters: Shift adds a chord tone. Caps Lock alone makes a capital letter, but no chord.
  const letter = key.length === 1 ? key.toLowerCase() : '';
  const step = NOTE_KEYS[letter];
  if (step) return { kind: 'note', step, chord: shiftKey };
  if (shiftKey && /^[a-z]$/.test(letter)) return null;
  switch (letter) {
    case 'b':
      return { kind: 'accidental', alter: -1 };
    case 'n':
      return { kind: 'accidental', alter: 0 };
    case 't':
      return { kind: 'tie' };
  }

  // Signs: the character as it arrives (on an English keyboard "#" needs Shift).
  if (key === '#') return { kind: 'accidental', alter: 1 };
  if (key === '.') return { kind: 'dot' };
  if (key === '3') return { kind: 'triplet' };
  if (key === '0') return { kind: 'rest' };
  if (VALUE_KEYS[key]) return { kind: 'value', base: VALUE_KEYS[key] };
  if (key === ' ') return { kind: 'play' };
  if (key === 'Delete' || key === 'Backspace') return { kind: 'delete' };
  return null;
}

/** The key as the tooltips show it ("Viertel (4)"). */
export const KEY_HINTS = {
  192: '1',
  96: '2',
  48: '4',
  24: '8',
  12: '6',
  dot: '.',
  triplet: '3',
  tie: 'T',
  sharp: '#',
  flat: 'B',
  natural: 'N',
  stepUp: '↑',
  stepDown: '↓',
  octaveUp: 'Strg + ↑',
  octaveDown: 'Strg + ↓',
  undo: 'Strg + Z',
  redo: 'Strg + Umschalt + Z',
  copy: 'Strg + C',
  paste: 'Strg + V',
  delete: 'Entf',
  play: 'Leertaste',
  zoomIn: 'Strg + Plus',
  zoomOut: 'Strg + Minus',
} as const;
