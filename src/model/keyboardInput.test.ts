import { describe as group, expect, it } from 'vitest';
import { voll } from '../modules/voll';
import { describe, ok, p } from '../test/helpers';
import { plain } from './duration';
import { writeNoteAt, writeRestAt } from './overwrite';
import { middlePitch, nearestPitch } from './pitch';
import { createEmptyScore } from './score';
import { neighbourPosition, noteBefore } from './sequence';
import type { Duration, Score } from './types';

/** The model rules for typing notes with a keyboard (CLAUDE.md, "Eingabe über die Tastatur"). */

const Q = plain(48);
const H = plain(96);
const at = (measure: number, tick: number) => ({ staff: 0, measure, tick });
const note = (score: Score, measure: number, tick: number, pitch: string, d: Duration) =>
  ok(writeNoteAt(score, voll, at(measure, tick), [p(pitch)], d));
const m = (score: Score, measure = 0) => describe(score.parts[0].staves[0].measures[measure]);
const name = (x: { step: string; octave: number; alter: number }) => `${x.step}${x.octave}${x.alter ? x.alter : ''}`;

group('nearestPitch: the octave of a typed note', () => {
  it('takes the note nearest to the one before, at most a fourth away', () => {
    expect(name(nearestPitch('D', p('C4')))).toBe('D4');
    expect(name(nearestPitch('B', p('C4')))).toBe('B3'); // h below c', not above
    expect(name(nearestPitch('F', p('C4')))).toBe('F4'); // a fourth up
    expect(name(nearestPitch('G', p('C4')))).toBe('G3'); // a fourth down
    expect(name(nearestPitch('C', p('A4')))).toBe('C5');
    expect(name(nearestPitch('E', p('E4')))).toBe('E4'); // the same name: the same note
  });

  it('ignores accidentals: they come from the key afterwards', () => {
    expect(name(nearestPitch('G', { step: 'F', alter: 1, octave: 4 }))).toBe('G4');
  });

  it('starts in the middle of a range', () => {
    expect(name(middlePitch(p('C4'), p('C6')))).toBe('C5');
    expect(name(middlePitch(p('G3'), p('D6')))).toBe('B4'); // violin: g to d'''
  });
});

group('neighbourPosition: the arrow keys', () => {
  const score = note(note(createEmptyScore(voll), 0, 0, 'C4', Q), 0, 48, 'D4', Q);
  // measure 0: C4 quarter, D4 quarter, half rest; measure 1: whole-measure rest

  it('goes from event to event, over the bar line', () => {
    expect(neighbourPosition(score, at(0, 0), 1)).toEqual(at(0, 48));
    expect(neighbourPosition(score, at(0, 48), 1)).toEqual(at(0, 96));
    expect(neighbourPosition(score, at(0, 96), 1)).toEqual(at(1, 0));
    expect(neighbourPosition(score, at(1, 0), -1)).toEqual(at(0, 96));
  });

  it('stays at the ends of the piece', () => {
    expect(neighbourPosition(score, at(0, 0), -1)).toEqual(at(0, 0));
    const last = score.parts[0].staves[0].measures.length - 1;
    expect(neighbourPosition(score, at(last, 0), 1)).toEqual(at(last, 0));
  });

  it('from inside a rest: to the next event or back to the start of that rest', () => {
    expect(neighbourPosition(score, at(0, 120), 1)).toEqual(at(1, 0));
    expect(neighbourPosition(score, at(0, 120), -1)).toEqual(at(0, 96));
  });
});

group('noteBefore: what the next typed note is near to', () => {
  const score = note(note(createEmptyScore(voll), 0, 0, 'C4', Q), 1, 0, 'A4', Q);

  it('is the last note before the position, also in an earlier measure', () => {
    expect(name(noteBefore(score, at(0, 96))!.pitches[0])).toBe('C4');
    expect(name(noteBefore(score, at(1, 48))!.pitches[0])).toBe('A4');
    expect(name(noteBefore(score, at(1, 0))!.pitches[0])).toBe('C4'); // not the note at it
  });

  it('is null at the start', () => {
    expect(noteBefore(score, at(0, 0))).toBeNull();
  });
});

group('writeRestAt: the key "0"', () => {
  it('overwrites a note with a rest of the chosen value; the cursor goes behind it', () => {
    const score = note(note(createEmptyScore(voll), 0, 0, 'C4', Q), 0, 48, 'D4', Q);
    const result = writeRestAt(score, voll, at(0, 0), Q);
    expect(result.ok && m(result.score)).toEqual(['r48@0', 'n48@48 D4', 'r96@96']);
    expect(result.ok && result.next).toEqual(at(0, 48));
  });

  it('in an empty measure: nothing changes but the cursor goes on by the value', () => {
    const result = writeRestAt(createEmptyScore(voll), voll, at(0, 0), Q);
    expect(result.ok && m(result.score)).toEqual(['r192@0']);
    expect(result.ok && result.next).toEqual(at(0, 48));
  });

  it('a longer rest overwrites what follows', () => {
    const score = note(note(createEmptyScore(voll), 0, 0, 'C4', Q), 0, 48, 'D4', Q);
    const result = writeRestAt(score, voll, at(0, 0), H);
    expect(result.ok && m(result.score)).toEqual(['r192@0']);
    expect(result.ok && result.next).toEqual(at(0, 96));
  });

  it('over the bar line: both parts become rest, nothing stays tied', () => {
    const score = note(note(createEmptyScore(voll), 0, 0, 'C4', Q), 1, 48, 'E4', Q);
    const result = writeRestAt(score, voll, at(0, 96), plain(192));
    expect(result.ok && m(result.score, 0)).toEqual(['n48@0 C4', 'r48@48', 'r96@96']);
    expect(result.ok && m(result.score, 1)).toEqual(['r192@0']);
    expect(result.ok && result.next).toEqual(at(1, 96));
  });
});
