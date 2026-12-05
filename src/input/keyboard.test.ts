import { describe, expect, it } from 'vitest';
import { keyCommand, type KeyPress } from './keyboard';

const press = (key: string, extra: Partial<KeyPress> = {}): KeyPress => ({
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  repeat: false,
  ...extra,
});

describe('keyCommand: notes and values', () => {
  it('German note names write notes; h is B', () => {
    expect(keyCommand(press('c'))).toEqual({ kind: 'note', step: 'C', chord: false });
    expect(keyCommand(press('h'))).toEqual({ kind: 'note', step: 'B', chord: false });
  });

  it('Shift + letter adds a chord tone; Caps Lock alone does not', () => {
    expect(keyCommand(press('E', { shiftKey: true }))).toEqual({ kind: 'note', step: 'E', chord: true });
    expect(keyCommand(press('E'))).toEqual({ kind: 'note', step: 'E', chord: false });
  });

  it('b is the flat sign, # the sharp, n the natural', () => {
    expect(keyCommand(press('b'))).toEqual({ kind: 'accidental', alter: -1 });
    expect(keyCommand(press('#'))).toEqual({ kind: 'accidental', alter: 1 });
    expect(keyCommand(press('#', { shiftKey: true }))).toEqual({ kind: 'accidental', alter: 1 }); // English keyboard
    expect(keyCommand(press('n'))).toEqual({ kind: 'accidental', alter: 0 });
  });

  it('numbers are the fraction; dot, triplet, tie, rest', () => {
    expect(keyCommand(press('1'))).toEqual({ kind: 'value', base: 192 });
    expect(keyCommand(press('2'))).toEqual({ kind: 'value', base: 96 });
    expect(keyCommand(press('4'))).toEqual({ kind: 'value', base: 48 });
    expect(keyCommand(press('8'))).toEqual({ kind: 'value', base: 24 });
    expect(keyCommand(press('6'))).toEqual({ kind: 'value', base: 12 });
    expect(keyCommand(press('.'))).toEqual({ kind: 'dot' });
    expect(keyCommand(press('3'))).toEqual({ kind: 'triplet' });
    expect(keyCommand(press('t'))).toEqual({ kind: 'tie' });
    expect(keyCommand(press('0'))).toEqual({ kind: 'rest' });
  });

  it('other keys are not the app’s', () => {
    for (const key of ['x', '5', '7', '9', 'Enter', 'Tab', 'Escape', 'PageUp', 'F5']) {
      expect(keyCommand(press(key))).toBeNull();
    }
  });
});

describe('keyCommand: moving and editing', () => {
  it('arrows move the cursor or the note; Shift marks', () => {
    expect(keyCommand(press('ArrowRight'))).toEqual({ kind: 'move', direction: 1, mark: false });
    expect(keyCommand(press('ArrowLeft', { shiftKey: true }))).toEqual({ kind: 'move', direction: -1, mark: true });
    expect(keyCommand(press('ArrowUp'))).toEqual({ kind: 'step', direction: 1 });
    expect(keyCommand(press('ArrowDown'))).toEqual({ kind: 'step', direction: -1 });
  });

  it('Ctrl or ⌘ + up/down: octave', () => {
    expect(keyCommand(press('ArrowUp', { ctrlKey: true }))).toEqual({ kind: 'octave', direction: 1 });
    expect(keyCommand(press('ArrowDown', { metaKey: true }))).toEqual({ kind: 'octave', direction: -1 });
  });

  it('undo, redo, copy, paste with Ctrl or ⌘', () => {
    expect(keyCommand(press('z', { ctrlKey: true }))).toEqual({ kind: 'undo' });
    expect(keyCommand(press('z', { metaKey: true }))).toEqual({ kind: 'undo' });
    expect(keyCommand(press('Z', { ctrlKey: true, shiftKey: true }))).toEqual({ kind: 'redo' });
    expect(keyCommand(press('c', { ctrlKey: true }))).toEqual({ kind: 'copy' });
    expect(keyCommand(press('v', { metaKey: true }))).toEqual({ kind: 'paste' });
  });

  it('Ctrl + plus/minus/0: the magnifiers instead of the browser zoom', () => {
    expect(keyCommand(press('+', { ctrlKey: true }))).toEqual({ kind: 'zoom', direction: 1 });
    expect(keyCommand(press('=', { metaKey: true }))).toEqual({ kind: 'zoom', direction: 1 });
    expect(keyCommand(press('-', { ctrlKey: true }))).toEqual({ kind: 'zoom', direction: -1 });
    expect(keyCommand(press('0', { ctrlKey: true }))).toEqual({ kind: 'zoom', direction: 0 });
  });

  it('space plays, Delete and Backspace delete', () => {
    expect(keyCommand(press(' '))).toEqual({ kind: 'play' });
    expect(keyCommand(press('Delete'))).toEqual({ kind: 'delete' });
    expect(keyCommand(press('Backspace'))).toEqual({ kind: 'delete' });
  });
});

describe('keyCommand: leaves the browser and the system alone', () => {
  it('other shortcuts with Ctrl or ⌘ stay with the browser', () => {
    for (const key of ['1', 'r', 't', 'w', 'f', 'a', ' ']) {
      expect(keyCommand(press(key, { ctrlKey: true }))).toBeNull();
      expect(keyCommand(press(key, { metaKey: true }))).toBeNull();
    }
  });

  it('nothing with Alt (Option): other characters', () => {
    expect(keyCommand(press('c', { altKey: true }))).toBeNull();
    expect(keyCommand(press('ArrowUp', { altKey: true }))).toBeNull();
  });

  it('a held key repeats only for the arrows', () => {
    expect(keyCommand(press('ArrowUp', { repeat: true }))).toEqual({ kind: 'step', direction: 1 });
    expect(keyCommand(press('ArrowRight', { repeat: true, shiftKey: true }))).toEqual({ kind: 'move', direction: 1, mark: true });
    expect(keyCommand(press('c', { repeat: true }))).toBeNull();
    expect(keyCommand(press('4', { repeat: true }))).toBeNull();
    expect(keyCommand(press(' ', { repeat: true }))).toBeNull();
    expect(keyCommand(press('z', { repeat: true, ctrlKey: true }))).toBeNull();
  });

  it('Shift + other letters and Shift + up/down do nothing', () => {
    expect(keyCommand(press('X', { shiftKey: true }))).toBeNull();
    expect(keyCommand(press('B', { shiftKey: true }))).toBeNull();
    expect(keyCommand(press('ArrowUp', { shiftKey: true }))).toBeNull();
  });
});
