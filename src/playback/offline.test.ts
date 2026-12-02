import { describe, expect, it } from 'vitest';
import { plain } from '../model/duration';
import { writeNoteAt } from '../model/overwrite';
import { createConfiguredScore } from '../model/setup';
import { voll } from '../modules/voll';
import { ok, p } from '../test/helpers';
import { audibleSchedule, audioProgress, fileSampleRate, hasAudio, sections } from './offline';

function score() {
  let s = ok(createConfiguredScore(voll, { instruments: ['flute', 'violin'], timeSignature: '4/4', keySignature: 0, pickup: 0, tempo: 60 }));
  s = ok(writeNoteAt(s, voll, { staff: 0, measure: 0, tick: 0 }, [p('C5')], plain(48)));
  return ok(writeNoteAt(s, voll, { staff: 1, measure: 1, tick: 0 }, [p('E5')], plain(48)));
}

describe('what is heard in the audio file', () => {
  it('the whole piece, all instruments', () => {
    const schedule = audibleSchedule(score());
    expect(schedule.notes.map((n) => [n.part, n.note, n.time])).toEqual([[0, 'C5', 0], [1, 'E5', 4]]);
    expect(schedule.end).toBe(5);
  });

  it('follows the mixer: mute, solo, volume 0', () => {
    const muted = score();
    muted.parts[1].mute = true;
    expect(audibleSchedule(muted)).toMatchObject({ notes: [{ note: 'C5' }], end: 1 });
    const solo = score();
    solo.parts[1].solo = true;
    expect(audibleSchedule(solo).notes.map((n) => n.note)).toEqual(['E5']);
    const silent = score();
    silent.parts[0].volume = 0;
    expect(audibleSchedule(silent).notes.map((n) => n.note)).toEqual(['E5']);
  });

  it('nothing to hear: an empty piece or everything muted', () => {
    expect(hasAudio(score())).toBe(true);
    const s = score();
    s.parts.forEach((part) => (part.mute = true));
    expect(hasAudio(s)).toBe(false);
    expect(hasAudio(ok(createConfiguredScore(voll, { instruments: ['flute'], timeSignature: '4/4', keySignature: 0, pickup: 0, tempo: 90 })))).toBe(false);
  });
});

describe('sample rate', () => {
  it('follows the device, as far as MP3 allows', () => {
    expect([44100, 48000, 96000, 16000].map(fileSampleRate)).toEqual([44100, 48000, 48000, 48000]);
  });
});

describe('computing in sections', () => {
  it('every note is in the section in which it starts; empty sections are left out', () => {
    const note = (time: number) => ({ time, duration: 5, note: 'C4', at: { staff: 0, measure: 0, tick: 0 }, part: 0 });
    const notes = [0, 1.9, 2, 9].map(note);
    expect(sections(notes, 2)).toEqual([
      { start: 0, notes: [notes[0], notes[1]] },
      { start: 2, notes: [notes[2]] },
      { start: 8, notes: [notes[3]] },
    ]);
  });
});

describe('progress of the MP3', () => {
  it('one number for loading, computing and converting, always going forward', () => {
    expect(audioProgress('load', 0)).toBe(0);
    const steps = [audioProgress('load', 1), audioProgress('render', 0.5), audioProgress('render', 1), audioProgress('encode', 0.5)];
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(audioProgress('encode', 1)).toBe(1);
    expect(audioProgress('render', 2)).toBe(audioProgress('render', 1));
  });
});
