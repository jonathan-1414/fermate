import * as Tone from 'tone';
import { soundingParts } from '../model/mix';
import type { Score } from '../model/types';
import { SAMPLES } from './samples';
import { buildSchedule, type Schedule, type ScheduledNote } from './schedule';

/**
 * Computes the sound of the whole piece (for the MP3 file) without playing it, as
 * "Abspielen" would sound: tempo, swing, volumes, mute and solo of the mixer.
 */

/**
 * The rate the device plays with, so that the file sounds like "Abspielen" (the recorded
 * notes are loaded at this rate; converting them once more costs high tones). MP3 only
 * knows some rates; anything unusual becomes 48 kHz.
 */
export function fileSampleRate(deviceRate: number): number {
  return deviceRate === 44100 || deviceRate === 48000 ? deviceRate : 48000;
}

/** Silence before the first note and time for the last one to fade out (seconds). */
const LEAD_IN = 0.1;
const FADE_OUT = 1.2;
/** Whole seconds, so that sections start exactly on a sample. */
const SECTION_SECONDS = 2;

/** The notes that are heard in the file. */
export function audibleSchedule(score: Score): Schedule {
  const sounding = soundingParts(score.parts);
  const { notes } = buildSchedule(score);
  const heard = notes.filter((n) => n.note !== null && sounding[n.part] && score.parts[n.part].volume > 0);
  return { notes: heard, end: Math.max(0, ...heard.map((n) => n.time + n.duration)) };
}

/** Is there anything to hear at all? (Empty piece, or everything muted: no.) */
export function hasAudio(score: Score): boolean {
  return audibleSchedule(score).notes.length > 0;
}

/** Loads the recorded notes of one instrument. */
async function loadSamples(instrument: string): Promise<Record<string, AudioBuffer>> {
  const entries = Object.entries((SAMPLES[instrument] ?? SAMPLES.piano).urls).map(async ([note, path]) => {
    const buffer = await Tone.ToneAudioBuffer.load(`${import.meta.env.BASE_URL}samples/${path}`);
    return [note, buffer] as const;
  });
  return Object.fromEntries(await Promise.all(entries));
}

/**
 * The notes sorted into sections by when they start. Computing everything in one go gets
 * slower and slower the longer the piece is (the browser carries along every note all the
 * time); short sections, added up, take the same time per measure and sound the same.
 */
export function sections(notes: ScheduledNote[], seconds: number): Array<{ start: number; notes: ScheduledNote[] }> {
  const byStart = new Map<number, ScheduledNote[]>();
  for (const n of notes) {
    const start = Math.floor(n.time / seconds) * seconds;
    byStart.set(start, [...(byStart.get(start) ?? []), n]);
  }
  return [...byStart].map(([start, list]) => ({ start, notes: list })).sort((a, b) => a.start - b.start);
}

type Samples = Map<string, Record<string, AudioBuffer>>;

/** Computes some notes; the result begins LEAD_IN before `start` and lasts until the last note has faded out. */
async function renderNotes(score: Score, notes: ScheduledNote[], start: number, samples: Samples, sampleRate: number): Promise<Tone.ToneAudioBuffer> {
  const end = Math.max(...notes.map((n) => n.time - start + n.duration));
  // Like Tone.Offline, but without its waiting in between (needed only for the transport,
  // which is not used here): browsers slow such waiting down a lot in hidden tabs.
  const online = Tone.getContext();
  const offline = new Tone.OfflineContext(2, LEAD_IN + end + FADE_OUT, sampleRate);
  let rendering: Promise<Tone.ToneAudioBuffer>;
  Tone.setContext(offline);
  try {
    const samplers = new Map(
      [...new Set(notes.map((n) => n.part))].map((i) => {
        const { instrument, volume } = score.parts[i];
        const channel = new Tone.Channel({ volume: 20 * Math.log10(volume) }).toDestination();
        const { release } = SAMPLES[instrument] ?? SAMPLES.piano;
        return [i, new Tone.Sampler({ urls: samples.get(instrument), release }).connect(channel)] as const;
      }),
    );
    for (const n of notes) samplers.get(n.part)?.triggerAttackRelease(n.note!, n.duration, LEAD_IN + n.time - start);
    rendering = offline.render(false);
  } finally {
    Tone.setContext(online); // also if something failed: the player needs its own context
  }
  return rendering;
}

/** Reports how far a task has got: 0 = just started, 1 = done. */
export type Progress = (fraction: number) => void;

/**
 * How far making the MP3 has got, as one number from 0 to 1, so that the bar moves evenly.
 * Converting takes the most time (measured 2.12.2026: about five times as long as
 * computing); loading the recorded notes is short.
 */
export function audioProgress(stage: 'load' | 'render' | 'encode', fraction: number): number {
  const [from, to] = { load: [0, 0.05], render: [0.05, 0.2], encode: [0.2, 1] }[stage];
  return from + (to - from) * Math.max(0, Math.min(1, fraction));
}

/** Reports its progress already as part of the whole MP3 (see audioProgress). */
export async function renderAudio(
  score: Score,
  progress: Progress = () => {},
): Promise<{ left: Float32Array; right: Float32Array; sampleRate: number }> {
  const schedule = audibleSchedule(score);
  if (schedule.notes.length === 0) throw new Error('Nothing to hear');
  const instruments = [...new Set(schedule.notes.map((n) => score.parts[n.part].instrument))];
  // Loaded first: while the offline context is set, nothing may be waited for (the player
  // must not get hold of it in between).
  let loaded = 0;
  progress(audioProgress('load', 0));
  const samples: Samples = new Map(
    await Promise.all(
      instruments.map(async (id) => {
        const result = [id, await loadSamples(id)] as const;
        progress(audioProgress('load', ++loaded / instruments.length));
        return result;
      }),
    ),
  );
  const sampleRate = fileSampleRate(Tone.getContext().sampleRate);
  const length = Math.ceil((LEAD_IN + schedule.end + FADE_OUT) * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const all = sections(schedule.notes, SECTION_SECONDS);
  for (const [done, section] of all.entries()) {
    progress(audioProgress('render', done / all.length));
    const buffer = await renderNotes(score, section.notes, section.start, samples, sampleRate);
    const offset = section.start * sampleRate;
    [left, right].forEach((channel, c) => {
      const part = buffer.getChannelData(c);
      for (let i = 0; i < part.length && offset + i < length; i++) channel[offset + i] += part[i];
    });
    buffer.dispose();
  }
  progress(audioProgress('render', 1));
  return { left, right, sampleRate };
}
