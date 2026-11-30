import { describe as group, expect, it } from 'vitest';
import { voll } from '../modules/voll';
import { describe, ok, p } from '../test/helpers';
import { inKey } from './accidentals';
import { plain } from './duration';
import { setTie, writeNoteAt } from './overwrite';
import { pitchToMidi } from './pitch';
import { createConfiguredScore } from './setup';
import { setTransposed, staffKeys, writtenView } from './transpose';
import { pieceInterval, shorterDirection, transposePiece } from './transposePiece';
import type { Pitch, Score } from './types';

function score(instruments: string[], keySignature = 0): Score {
  return ok(createConfiguredScore(voll, { instruments, timeSignature: '4/4', keySignature, pickup: 0, tempo: 90 }));
}
const write = (s: Score, tones: string[], tick = 0, staff = 0, measure = 0) =>
  ok(writeNoteAt(s, voll, { staff, measure, tick }, tones.map(p), plain(48)));
const first = (s: Score, part = 0, staff = 0, measure = 0) => describe(s.parts[part].staves[staff].measures[measure]);

/** The scale of a major key, from its keynote. */
const KEYNOTES: Record<number, string> = { [-4]: 'A', [-3]: 'E', [-2]: 'B', [-1]: 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E' };

group('interval and direction', () => {
  it('suggests the shorter way', () => {
    expect(shorterDirection(0, 2)).toBe(1); // C → D
    expect(shorterDirection(0, -2)).toBe(-1); // C → B flat
    expect(shorterDirection(0, 1)).toBe(-1); // C → G: a fourth down
    expect(shorterDirection(0, -1)).toBe(1); // C → F: a fourth up
    expect(shorterDirection(3, -3)).toBe(1); // A → E flat: a tritone, both ways the same
  });

  it('steps and semitones', () => {
    expect(pieceInterval(0, 2, 1)).toEqual({ steps: 1, semitones: 2 });
    expect(pieceInterval(0, 2, -1)).toEqual({ steps: -6, semitones: -10 });
    expect(pieceInterval(-4, 3, 1)).toEqual({ steps: 0, semitones: 1 }); // A flat → A
    expect(pieceInterval(3, -4, -1)).toEqual({ steps: 0, semitones: -1 });
    expect(pieceInterval(3, -4, 1)).toEqual({ steps: 7, semitones: 11 });
    expect(pieceInterval(-4, 3, -1)).toEqual({ steps: -7, semitones: -11 });
  });

  it('every key into every other: the keynote becomes the keynote, the scale needs no accidentals', () => {
    for (const from of voll.keySignatures) {
      for (const to of voll.keySignatures) {
        if (from === to) continue;
        for (const direction of [1, -1] as const) {
          for (const step of ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const) {
            const before: Pitch = inKey({ step, alter: 0, octave: 4 }, from);
            const s = score(['piano'], from);
            const written = ok(writeNoteAt(s, voll, { staff: 0, measure: 0, tick: 0 }, [before], plain(48)));
            const after = ok(transposePiece(written, voll, to, direction));
            const note = after.parts[0].staves[0].measures[0][0];
            if (note.kind !== 'note') throw new Error('no note');
            const [pitch] = note.pitches;
            expect(pitch).toEqual(inKey(pitch, to));
            expect(pitchToMidi(pitch) - pitchToMidi(before)).toBe(pieceInterval(from, to, direction).semitones);
            if (step === KEYNOTES[from]) expect(pitch.step).toBe(KEYNOTES[to]);
          }
        }
      }
    }
  });
});

group('transposing the piece', () => {
  it('moves all instruments, both piano staves and all measures; rhythm and rests stay', () => {
    let s = score(['flute', 'piano']);
    s = write(s, ['C5']);
    s = write(s, ['E5'], 96, 0, 7);
    s = write(s, ['C4', 'E4', 'G4'], 0, 1);
    s = write(s, ['C3'], 48, 2);
    const t = ok(transposePiece(s, voll, 2, 1));
    expect(t.keySignature).toBe(2);
    expect(first(t)).toEqual(['n48@0 D5', 'r48@48', 'r96@96']);
    expect(first(t, 0, 0, 7)).toEqual(['r96@0', 'n48@96 F#5', 'r48@144']);
    expect(first(t, 1, 0)[0]).toBe('n48@0 D4+F#4+A4');
    expect(first(t, 1, 1)).toContain('n48@48 D3');
    expect(first(s)[0]).toBe('n48@0 C5'); // the given score is unchanged
  });

  it('up or down', () => {
    const s = write(score(['flute']), ['C5']);
    expect(first(ok(transposePiece(s, voll, -2, -1)))[0]).toBe('n48@0 Bb4');
    expect(first(ok(transposePiece(s, voll, -2, 1)))[0]).toBe('n48@0 Bb5');
  });

  it('accidentals move along; never a double sharp', () => {
    expect(first(ok(transposePiece(write(score(['flute']), ['F#5']), voll, 1, -1)))[0]).toBe('n48@0 C#5');
    expect(first(ok(transposePiece(write(score(['flute']), ['G#5']), voll, 4, 1)))[0]).toBe('n48@0 B#5'); // one sharp is fine
    expect(first(ok(transposePiece(write(score(['flute']), ['B#4']), voll, 4, 1)))[0]).toBe('n48@0 E5'); // d## → e
  });

  it('ties stay', () => {
    let s = write(write(score(['flute']), ['C5']), ['C5'], 48);
    s = ok(setTie(s, voll, { staff: 0, measure: 0, tick: 0 }, true));
    expect(first(ok(transposePiece(s, voll, 4, -1))).slice(0, 2)).toEqual(['n48@0 E4~', 'n48@48 E4']);
  });

  it('there and back again', () => {
    const s = write(score(['piano'], 1), ['G4', 'B4', 'D5']);
    expect(ok(transposePiece(ok(transposePiece(s, voll, -3, 1)), voll, 1, -1))).toEqual(s);
  });

  it('a part shown transposed follows', () => {
    const s = ok(setTransposed(write(score(['clarinet']), ['C5']), 0, true));
    const t = ok(transposePiece(s, voll, 1, 1));
    expect(staffKeys(t)).toEqual([3]);
    expect(first(writtenView(t))[0]).toBe('n48@0 A5');
  });

  it('beyond the instrument is allowed, beyond the piano keyboard nothing changes', () => {
    const flute = write(score(['flute']), ['C4']);
    expect(first(ok(transposePiece(flute, voll, -2, -1)))[0]).toBe('n48@0 Bb3');
    const high = write(score(['piano']), ['C8']);
    expect(transposePiece(high, voll, 2, 1)).toEqual({ ok: false, error: 'out-of-range' });
    expect(transposePiece(write(score(['piano']), ['A0']), voll, 1, -1)).toEqual({ ok: false, error: 'out-of-range' });
  });

  it('only into another key of the module', () => {
    expect(transposePiece(score(['flute']), voll, 0, 1)).toEqual({ ok: false, error: 'not-allowed' });
    expect(transposePiece(score(['flute']), voll, 5, 1)).toEqual({ ok: false, error: 'not-allowed' });
  });
});
