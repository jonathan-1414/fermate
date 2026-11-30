import type { ModuleConfig } from '../modules/types';
import type { EditResult } from './edit';
import { sortPitches } from './overwrite';
import { diatonicIndex, isInRange, pitchToMidi } from './pitch';
import { spell } from './transpose';
import type { Pitch, Score } from './types';

/**
 * Transposing the whole piece into another key (CLAUDE.md, section 5, "Transponieren des
 * Stücks"): all instruments, all measures, the key signature changes too. Not to be confused
 * with transposing instruments (transpose.ts), which only changes how a part is shown.
 */

export type Direction = 1 | -1; // up, down

/** How far every note moves: steps on the staff and semitones (negative = down). */
export interface PieceInterval {
  steps: number;
  semitones: number;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/**
 * From one key to another, up or down (never further than an octave). Each sharp more in
 * the key signature moves the keynote by a fifth: 7 semitones, 4 steps on the staff.
 */
export function pieceInterval(from: number, to: number, direction: Direction): PieceInterval {
  const fifths = to - from;
  if (fifths === 0) return { steps: 0, semitones: 0 };
  const semitones = mod(7 * fifths, 12);
  let steps = mod(4 * fifths, 7);
  // A → As upwards: 11 semitones, the same letter one octave higher.
  if (steps === 0 && semitones > 6) steps = 7;
  return direction > 0 ? { steps, semitones } : { steps: steps - 7, semitones: semitones - 12 };
}

/** The shorter way (C → D up, C → B flat down); the same both ways (a tritone): up. */
export function shorterDirection(from: number, to: number): Direction {
  return pieceInterval(from, to, 1).semitones <= 6 ? 1 : -1;
}

/**
 * The piece in another key. If any tone would leave the module's range (the piano
 * keyboard), nothing changes; beyond an instrument's range is allowed (shown marked).
 */
export function transposePiece(score: Score, module: ModuleConfig, to: number, direction: Direction): EditResult {
  if (!module.keySignatures.includes(to) || to === score.keySignature) return { ok: false, error: 'not-allowed' };
  const { steps, semitones } = pieceInterval(score.keySignature, to, direction);
  const move = (p: Pitch) => spell(pitchToMidi(p) + semitones, diatonicIndex(p) + steps);
  const copy: Score = { ...structuredClone(score), keySignature: to };
  for (const part of copy.parts) {
    for (const staff of part.staves) {
      for (const event of staff.measures.flat()) {
        if (event.kind !== 'note') continue;
        // Every tone moves by the same interval, so ties still fit.
        event.pitches = sortPitches(event.pitches.map(move));
        if (!event.pitches.every((p) => isInRange(p, module.range))) return { ok: false, error: 'out-of-range' };
      }
    }
  }
  return { ok: true, score: copy };
}
