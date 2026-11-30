import type { ModuleConfig } from '../modules/types';
import type { EditResult } from './edit';
import { indexAt, isTiedFromBefore, type Located, staffEvents } from './sequence';
import { allStaves } from './staves';
import type { Position, Score } from './types';

/**
 * Lyrics (CLAUDE.md, section 5, "Liedtext"): one syllable per note. A syllable that ends
 * with "-" belongs to a word that goes on with the next syllable (a dash is drawn).
 * Rests and notes tied over from before have none.
 */

type Fail = Extract<EditResult, { ok: false }>;
const fail = (error: Fail['error']): Fail => ({ ok: false, error });

export const MAX_SYLLABLE = 40;

/** A stored syllable: no spaces; "-" only at its end (then the word goes on). */
export function isValidLyric(text: unknown): boolean {
  return typeof text === 'string' && text.length <= MAX_SYLLABLE + 1 && /^[^\s-]+-?$/.test(text);
}

/** The syllable without the dash, and whether the word goes on. */
export function splitLyric(lyric: string | undefined): { text: string; hyphen: boolean } {
  if (!lyric) return { text: '', hyphen: false };
  return lyric.endsWith('-') ? { text: lyric.slice(0, -1), hyphen: true } : { text: lyric, hyphen: false };
}

function canHaveLyric(events: Located[], i: number): boolean {
  return events[i]?.event.kind === 'note' && !isTiedFromBefore(events, i);
}

/** The note that the lyric of this note stands under: itself, or where its tie begins; null on a rest. */
export function lyricPosition(score: Score, at: Position): Position | null {
  const staff = allStaves(score)[at.staff];
  if (!staff) return null;
  const events = staffEvents(staff);
  let i = indexAt(events, at);
  if (events[i]?.event.kind !== 'note') return null;
  while (isTiedFromBefore(events, i)) i--;
  return { staff: at.staff, measure: events[i].measure, tick: events[i].tick };
}

/** The syllable stored at this note. */
export function lyricAt(score: Score, at: Position): string | undefined {
  const staff = allStaves(score)[at.staff];
  const events = staff ? staffEvents(staff) : [];
  const event = events[indexAt(events, at)]?.event;
  return event?.kind === 'note' ? event.lyric : undefined;
}

/** The next note that can have a syllable (rests and tied notes are skipped), or null. */
export function nextLyricPosition(score: Score, at: Position): Position | null {
  const staff = allStaves(score)[at.staff];
  if (!staff) return null;
  const events = staffEvents(staff);
  for (let i = indexAt(events, at) + 1; i > 0 && i < events.length; i++) {
    if (canHaveLyric(events, i)) return { staff: at.staff, measure: events[i].measure, tick: events[i].tick };
  }
  return null;
}

/** Gives a note its syllable; an empty text removes it. */
export function setLyric(score: Score, module: ModuleConfig, at: Position, text: string, hyphen = false): EditResult {
  if (!module.lyrics) return fail('not-allowed');
  const copy = structuredClone(score);
  const staff = allStaves(copy)[at.staff];
  if (!staff) return fail('invalid-position');
  const events = staffEvents(staff);
  const i = indexAt(events, at);
  const event = events[i]?.event;
  if (event?.kind !== 'note' || !canHaveLyric(events, i)) return fail('no-note');
  const clean = text.replace(/[\s-]/g, '').slice(0, MAX_SYLLABLE);
  if (clean) event.lyric = hyphen ? `${clean}-` : clean;
  else delete event.lyric;
  return { ok: true, score: copy };
}

export interface TypedLyric {
  score: Score;
  /** The note that is written under now. */
  at: Position;
  /** What has been typed for it so far (null: nothing typed yet, its own syllable is shown). */
  rest: string | null;
  /** The text went on past the last note: typing ends. */
  ended: boolean;
}

/**
 * What was typed under a note: a space or a hyphen finishes the syllable and goes on to
 * the next note (also several at once, e.g. pasted text or a word completed by the
 * keyboard). A space on a syllable that was not changed leaves it as it is, also its
 * dash. An empty field that is left removes nothing but what was there before was erased.
 */
export function typeLyric(score: Score, module: ModuleConfig, at: Position, typed: string): TypedLyric {
  let work = score;
  let place = at;
  let current = '';
  // At the start of pasted text spaces mean nothing; a typed space on an empty field skips the note.
  const text = /^\s+\S/.test(typed) ? typed.trimStart() : typed;
  // Syllables and what stands between them ("Hal - lo" or two spaces: one step only).
  for (const piece of text.match(/[\s‐-]+|[^\s‐-]+/g) ?? []) {
    if (!/[\s‐-]/.test(piece)) {
      current = piece;
      continue;
    }
    work = finishSyllable(work, module, place, current, /[‐-]/.test(piece));
    current = '';
    const next = nextLyricPosition(work, place);
    if (!next) return { score: work, at: place, rest: null, ended: true };
    place = next;
  }
  return { score: work, at: place, rest: current === '' && place !== at ? null : current, ended: false };
}

/** The syllable is complete; an unchanged one keeps its dash when the word is left with a space. */
export function finishSyllable(score: Score, module: ModuleConfig, at: Position, text: string, hyphen: boolean): Score {
  const before = splitLyric(lyricAt(score, at));
  if (before.text === text && (!hyphen || before.hyphen)) return score;
  const result = setLyric(score, module, at, text, hyphen);
  return result.ok ? result.score : score;
}
