import { describe as group, expect, it } from 'vitest';
import { modul1 } from '../modules/modul1';
import { voll } from '../modules/voll';
import { ok, p } from '../test/helpers';
import { plain } from './duration';
import { isValidLyric, lyricAt, lyricPosition, nextLyricPosition, setLyric, splitLyric, typeLyric } from './lyrics';
import { octaveAt, stepAt } from './octave';
import { changeNoteDuration, changeNotePitch, deleteNoteAt, setTie, writeNoteAt } from './overwrite';
import { copyRange, pasteClip, rangeBetween } from './range';
import { createConfiguredScore } from './setup';
import { transposePiece } from './transposePiece';
import type { Position, Score } from './types';
import { parseScore } from './validate';

const at = (measure: number, tick: number, staff = 0): Position => ({ staff, measure, tick });

/** Flute and piano; measure 1 of the flute: c d rest e (quarters), measure 2: f (half). */
function song(): Score {
  let s = ok(createConfiguredScore(voll, { instruments: ['flute', 'piano'], timeSignature: '4/4', keySignature: 0, pickup: 0, tempo: 90 }));
  for (const [tone, place] of [['C5', at(0, 0)], ['D5', at(0, 48)], ['E5', at(0, 144)]] as const) {
    s = ok(writeNoteAt(s, voll, place, [p(tone)], plain(48)));
  }
  return ok(writeNoteAt(s, voll, at(1, 0), [p('F5')], plain(96)));
}
const text = (s: Score, staff = 0) =>
  (staff === 0 ? s.parts[0].staves[0] : s.parts[1].staves[staff - 1]).measures.flat().flatMap((e) => (e.kind === 'note' ? [e.lyric ?? ''] : []));

group('syllables', () => {
  it('set, replace and remove; the dash is part of the syllable', () => {
    let s = ok(setLyric(song(), voll, at(0, 0), 'Hal', true));
    expect(text(s)).toEqual(['Hal-', '', '', '']);
    expect(splitLyric(lyricAt(s, at(0, 0)))).toEqual({ text: 'Hal', hyphen: true });
    s = ok(setLyric(s, voll, at(0, 0), 'Oh'));
    expect(text(s)).toEqual(['Oh', '', '', '']);
    s = ok(setLyric(s, voll, at(0, 0), ' '));
    expect(text(s)).toEqual(['', '', '', '']);
  });

  it('not on a rest, not in Modul 1', () => {
    expect(setLyric(song(), voll, at(0, 96), 'la')).toEqual({ ok: false, error: 'no-note' });
    expect(setLyric(song(), modul1, at(0, 0), 'la')).toEqual({ ok: false, error: 'not-allowed' });
  });

  it('the next note skips rests and tied notes; none after the last', () => {
    expect(nextLyricPosition(song(), at(0, 0))).toEqual(at(0, 48));
    expect(nextLyricPosition(song(), at(0, 48))).toEqual(at(0, 144));
    expect(nextLyricPosition(song(), at(1, 0))).toBeNull();
    let s = ok(changeNotePitch(song(), voll, at(0, 48), p('C5')));
    s = ok(setTie(s, voll, at(0, 0), true));
    expect(nextLyricPosition(s, at(0, 0))).toEqual(at(0, 144));
    expect(lyricPosition(s, at(0, 48))).toEqual(at(0, 0)); // text stands under the first of them
    expect(lyricPosition(s, at(0, 96))).toBeNull();
  });
});

group('typing', () => {
  it('a space goes on, a hyphen goes on with a dash', () => {
    const typed = typeLyric(song(), voll, at(0, 0), 'Hal-');
    expect(text(typed.score)).toEqual(['Hal-', '', '', '']);
    expect(typed).toMatchObject({ at: at(0, 48), rest: null, ended: false });
    expect(typeLyric(song(), voll, at(0, 0), 'Ha')).toMatchObject({ at: at(0, 0), rest: 'Ha', ended: false });
  });

  it('several words at once (pasted), also with blanks around the hyphen', () => {
    const typed = typeLyric(song(), voll, at(0, 0), ' Al - le  Vö-gel');
    expect(text(typed.score)).toEqual(['Al-', 'le', 'Vö-', '']);
    expect(typed).toMatchObject({ at: at(1, 0), rest: 'gel', ended: false });
  });

  it('after the last note typing ends', () => {
    const typed = typeLyric(song(), voll, at(1, 0), 'da ');
    expect(text(typed.score)).toEqual(['', '', '', 'da']);
    expect(typed.ended).toBe(true);
  });

  it('a space on an unchanged syllable leaves it, also its dash; an empty field removes it', () => {
    const s = ok(setLyric(song(), voll, at(0, 0), 'Hal', true));
    expect(text(typeLyric(s, voll, at(0, 0), 'Hal ').score)).toEqual(['Hal-', '', '', '']);
    expect(text(typeLyric(s, voll, at(0, 0), 'Ha ').score)).toEqual(['Ha', '', '', '']);
    expect(text(typeLyric(s, voll, at(0, 0), ' ').score)).toEqual(['', '', '', '']);
    // A note without text is skipped.
    expect(typeLyric(song(), voll, at(0, 0), ' ')).toMatchObject({ at: at(0, 48), ended: false });
  });
});

group('editing notes with text', () => {
  const sung = () => typeLyric(song(), voll, at(0, 0), 'Al-le mei-ne ').score;

  it('pitch, octave, step, value and transposing keep the syllable', () => {
    const s = sung();
    expect(text(s)).toEqual(['Al-', 'le', 'mei-', 'ne']);
    for (const changed of [
      changeNotePitch(s, voll, at(0, 0), p('G5')),
      octaveAt(s, voll, at(0, 0), 1),
      stepAt(s, voll, at(0, 0), -1),
      changeNoteDuration(s, voll, at(0, 0), plain(24)),
      transposePiece(s, voll, 2, 1),
    ]) {
      expect(text(ok(changed))).toEqual(['Al-', 'le', 'mei-', 'ne']);
    }
  });

  it('longer over the bar line: the syllable stays under the first note only', () => {
    const s = ok(changeNoteDuration(sung(), voll, at(0, 144), plain(96)));
    expect(text(s)).toEqual(['Al-', 'le', 'mei-', '']);
  });

  it('deleting and overwriting remove it', () => {
    expect(text(ok(deleteNoteAt(sung(), at(0, 0))))).toEqual(['le', 'mei-', 'ne']);
    expect(text(ok(changeNoteDuration(sung(), voll, at(0, 0), plain(96))))).toEqual(['Al-', 'mei-', 'ne']);
    expect(text(ok(writeNoteAt(sung(), voll, at(0, 0), [p('A5')], plain(48))))).toEqual(['', 'le', 'mei-', 'ne']);
  });

  it('a tie: the second note has no text', () => {
    const s = ok(changeNotePitch(sung(), voll, at(0, 48), p('C5')));
    expect(text(ok(setTie(s, voll, at(0, 0), true)))).toEqual(['Al-', '', 'mei-', 'ne']);
  });

  it('copying takes the text along (canon), also into the piano', () => {
    const s = sung();
    const clip = copyRange(s, rangeBetween(s, at(0, 0), at(0, 144)))!;
    const pasted = ok(pasteClip(s, voll, at(0, 0, 2), clip));
    expect(text(pasted, 2)).toEqual(['Al-', 'le', 'mei-']);
  });
});

group('files', () => {
  it('text is kept and checked', () => {
    const s = typeLyric(song(), voll, at(0, 0), 'Hal-lo ').score;
    expect(parseScore(JSON.parse(JSON.stringify(s)), voll)).toEqual(s);
    expect(['la', 'Hal-', 'Süß,', 'a’b'].every(isValidLyric)).toBe(true);
    expect(['', '-', 'a b', 'a-b', 5, 'x'.repeat(99)].some(isValidLyric)).toBe(false);
    const broken = JSON.parse(JSON.stringify(s));
    broken.parts[0].staves[0].measures[0][0].lyric = 'a b';
    expect(parseScore(broken, voll)).toBeNull();
  });
});
