import type { BaseValue, Duration } from '../model/types';
import { DURATION_NAMES } from '../model/constants';
import { ICONS } from './icons';
import { DURATION_GLYPHS, button, iconButton } from './toolbar';
import type { RevealPhase } from './timedReveal';
import { KEY_HINTS } from '../input/keyboard';

/**
 * The two toolbars of the full version (CLAUDE.md, section 5, "Leisten"):
 * at the top what concerns the whole piece, at the bottom what is needed for writing.
 */

/** Music font symbols (SMuFL code points in Bravura). */
const GLYPH = {
  dot: '',
  triplet: '',
  sharp: '',
  flat: '',
  natural: '',
  ottava: '\uE511', // "8va"
};

export interface FullToolbarState {
  /** The value to write with; null when none is shown (whole-measure rest selected). */
  duration: Duration | null;
  /** Note values offered (values that never fit into a measure are hidden). */
  bases: BaseValue[];
  canDot: boolean;
  /** Triplets are offered at all (not in 6/8). */
  tripletsShown: boolean;
  canTriplet: boolean;
  /** Alter of the selected note, or null when no note is selected. */
  alter: -1 | 0 | 1 | null;
  /** Tie of the selected note, or null when no note is selected. */
  tie: boolean | null;
  /** The "Akkord" button is shown (only for an instrument with chords: the piano). */
  chordShown: boolean;
  chordMode: boolean;
  canDelete: boolean;
  /** A marking with notes: "Kopieren" works. */
  canCopy: boolean;
  /** A note or a marking with notes is selected: "Ton" and "Oktave" höher/tiefer work. */
  canOctave: boolean;
  /** Something was copied: "Einfügen" works. */
  canPaste: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** "Liedtext" works (a note is selected); pressed while text is being typed. */
  canType: boolean;
  typing: boolean;
  playing: boolean;
  /** Abspielen was tapped, the sounds are still loading. */
  loading: boolean;
  /** Tempo as shown on its button: the beat (music font) and the number. */
  tempoGlyph: string;
  tempo: number;
  swing: boolean;
  /** The music can get larger / smaller (Lupe + / −). */
  canZoomIn: boolean;
  canZoomOut: boolean;
  /** Swing can be switched (not in 6/8: greyed out). */
  canSwing: boolean;
}

export interface FullToolbarActions {
  togglePlay(): void;
  openTempo(): void;
  toggleSwing(): void;
  openMixer(): void;
  zoomIn(): void;
  zoomOut(): void;
  undo(): void;
  redo(): void;
  showNoteNames(): void;
  /** "Liedtext": lyrics below the selected note. */
  toggleText(): void;
  /** "+": new score or open a file. */
  openScoreMenu(): void;
  handIn(): void;
  openSettings(): void;
  selectBase(base: BaseValue): void;
  toggleDot(): void;
  toggleTriplet(): void;
  setAccidental(alter: -1 | 0 | 1): void;
  /** "Oktave ↑" (+1) and "Oktave ↓" (-1). */
  octave(direction: 1 | -1): void;
  /** "Ton höher" (+1) and "Ton tiefer" (-1): one step in the key (diatonic sequences). */
  step(direction: 1 | -1): void;
  toggleTie(): void;
  toggleChord(): void;
  deleteSelection(): void;
  copy(): void;
  paste(): void;
}

export interface FullToolbar {
  update(state: FullToolbarState): void;
  setNoteNamesPhase(phase: RevealPhase, durationMs: number): void;
}

/**
 * Note values and accidentals show only their sign (CLAUDE.md, "Gestaltung"): the name
 * stays as tooltip and for screen readers.
 */
function symbolOnly(b: HTMLButtonElement, name: string): HTMLButtonElement {
  b.querySelector('span:not(.glyph)')?.remove();
  b.classList.add('symbol');
  b.setAttribute('aria-label', name);
  b.title = name;
  return b;
}

/** Mac, iPhone and iPad: ⌘ instead of Ctrl (CLAUDE.md, "Eingabe über die Tastatur"). */
const APPLE = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(`${navigator.platform} ${navigator.userAgent}`);

/** The tooltip names the key as well: "Viertel (4)", "Rückgängig (Strg + Z)". */
function withKey(b: HTMLButtonElement, name: string, key: string): void {
  const shown = APPLE ? key.replace('Strg', '⌘').replace('Umschalt', '⇧') : key;
  b.title = `${name} (${shown})`;
}

function group(label: string, ...buttons: HTMLButtonElement[]): HTMLDivElement {
  const g = document.createElement('div');
  g.className = 'tool-group';
  g.setAttribute('role', 'group');
  g.setAttribute('aria-label', label);
  g.append(...buttons);
  return g;
}

export function createFullToolbar(top: HTMLElement, bottom: HTMLElement, actions: FullToolbarActions): FullToolbar {
  // Top: playing, delete measure, undo/redo, note names; new and hand in in the corner.
  // Abspielen and Mischpult only as symbols (23.11.2026), the name as tooltip.
  const playButton = iconButton('Abspielen', ICONS.play, actions.togglePlay);
  let playIcon = 'play';
  // Tempo: shows "♩ = 90" and opens a slider.
  const tempoButton = button('', actions.openTempo, { music: '' });
  tempoButton.setAttribute('aria-label', 'Tempo');
  const tempoGlyph = tempoButton.querySelector('.glyph')!;
  const tempoLabel = tempoButton.querySelector('span:not(.glyph)')!;
  // Swing: one tap switches, also to compare while listening.
  const swingButton = button('Swing', actions.toggleSwing);
  const mixerButton = iconButton('Mischpult', ICONS.mixer, actions.openMixer);
  // Lupe + / Lupe −: the music larger or smaller (instead of two fingers, 23.11.2026).
  const zoomInButton = iconButton('Größer', ICONS.zoomIn, actions.zoomIn);
  const zoomOutButton = iconButton('Kleiner', ICONS.zoomOut, actions.zoomOut);
  // Only their symbols (30.11.2026, makes room for "Liedtext").
  const undoButton = iconButton('Rückgängig', ICONS.undo, actions.undo);
  const redoButton = iconButton('Wiederholen', ICONS.redo, actions.redo);
  const namesButton = button('Notennamen', actions.showNoteNames);
  namesButton.classList.add('timed');
  const namesBar = document.createElement('span');
  namesBar.className = 'time-bar';
  namesBar.setAttribute('aria-hidden', 'true');
  namesButton.prepend(namesBar);

  const textButton = button('Liedtext', actions.toggleText);
  textButton.dataset.tool = 'text'; // tapping it does not end typing by itself
  textButton.title = 'Liedtext unter die Note schreiben';
  textButton.addEventListener('mousedown', (event) => event.preventDefault()); // the field keeps the focus
  const topMain = document.createElement('div');
  topMain.className = 'toolbar-main';
  topMain.append(group('Wiedergabe', playButton, tempoButton, swingButton, mixerButton),
    group('Ansicht', zoomOutButton, zoomInButton), group('Bearbeiten', undoButton, redoButton, namesButton, textButton));
  const corner = group(
    'Partitur',
    iconButton('Neu oder öffnen', ICONS.plus, actions.openScoreMenu),
    iconButton('Speichern und teilen', ICONS.share, actions.handIn),
    iconButton('Einstellungen', ICONS.gear, actions.openSettings),
  );
  corner.classList.add('corner');
  top.append(topMain, corner);

  // Bottom: note values, dot, triplet | accidentals | octave | tie, chord, copy, paste, delete.
  const bases: BaseValue[] = [192, 96, 48, 24, 12];
  const baseButtons = bases.map((base) => {
    const b = button(DURATION_NAMES[base], () => actions.selectBase(base), { music: DURATION_GLYPHS[base] });
    b.classList.add('duration');
    b.dataset.value = String(base); // for the position of its sign (style.css)
    symbolOnly(b, DURATION_NAMES[base]);
    return { base, b };
  });
  const dotButton = button('Punkt', actions.toggleDot, { music: GLYPH.dot });
  const tripletButton = button('Triole', actions.toggleTriplet, { music: GLYPH.triplet });
  const accidentalButtons = (
    [
      [1, 'Kreuz', GLYPH.sharp],
      [-1, 'Be', GLYPH.flat],
      [0, 'Auflösung', GLYPH.natural],
    ] as const
  ).map(([alter, label, glyph]) => {
    const b = button(label, () => actions.setAccidental(alter), { music: glyph });
    b.classList.add('accidental');
    b.dataset.alter = String(alter);
    symbolOnly(b, label);
    return { alter, b };
  });
  // Oktave: the sign "8va" with an arrow, like the note values only the sign (chosen 23.11.2026).
  const octaveButton = (direction: 1 | -1) => {
    const name = direction === 1 ? 'Oktave höher' : 'Oktave tiefer';
    const b = symbolOnly(button(name, () => actions.octave(direction), { music: GLYPH.ottava }), name);
    b.classList.add('octave');
    const arrow = document.createElement('span');
    arrow.className = 'arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = direction === 1 ? '↑' : '↓';
    b.append(arrow);
    return b;
  };
  // Ton höher / tiefer: a note head with an arrow (23.11.2026).
  const stepUpButton = iconButton('Ton höher', ICONS.stepUp, () => actions.step(1));
  const stepDownButton = iconButton('Ton tiefer', ICONS.stepDown, () => actions.step(-1));
  const octaveUpButton = octaveButton(1);
  const octaveDownButton = octaveButton(-1);
  // Haltebogen: only the tie, right of "Triole" (23.11.2026, makes room in the toolbar).
  const tieButton = iconButton('Haltebogen', ICONS.tieLarge, actions.toggleTie);
  // Akkord: while pressed, a tap adds a tone to the selected note instead of moving it.
  const chordButton = button('Akkord', actions.toggleChord);
  // Kopieren and Einfügen: only their well-known symbols (chosen 23.11.2026, saves room).
  const copyButton = iconButton('Kopieren', ICONS.copy, actions.copy);
  const pasteButton = iconButton('Einfügen', ICONS.paste, actions.paste);
  const deleteButton = button('Löschen', actions.deleteSelection, { svg: ICONS.cross });

  // The keys of the keyboard input in the tooltips (5.12.2026).
  for (const { base, b } of baseButtons) withKey(b, DURATION_NAMES[base], KEY_HINTS[base]);
  withKey(dotButton, 'Punkt', KEY_HINTS.dot);
  withKey(tripletButton, 'Triole', KEY_HINTS.triplet);
  withKey(tieButton, 'Haltebogen', KEY_HINTS.tie);
  for (const { alter, b } of accidentalButtons) {
    withKey(b, b.getAttribute('aria-label') ?? '', alter === 1 ? KEY_HINTS.sharp : alter === -1 ? KEY_HINTS.flat : KEY_HINTS.natural);
  }
  withKey(stepUpButton, 'Ton höher', KEY_HINTS.stepUp);
  withKey(stepDownButton, 'Ton tiefer', KEY_HINTS.stepDown);
  withKey(octaveUpButton, 'Oktave höher', KEY_HINTS.octaveUp);
  withKey(octaveDownButton, 'Oktave tiefer', KEY_HINTS.octaveDown);
  withKey(copyButton, 'Kopieren', KEY_HINTS.copy);
  withKey(pasteButton, 'Einfügen', KEY_HINTS.paste);
  withKey(deleteButton, 'Löschen', KEY_HINTS.delete);
  withKey(undoButton, 'Rückgängig', KEY_HINTS.undo);
  withKey(redoButton, 'Wiederholen', KEY_HINTS.redo);
  withKey(zoomInButton, 'Größer', KEY_HINTS.zoomIn);
  withKey(zoomOutButton, 'Kleiner', KEY_HINTS.zoomOut);

  const bottomMain = document.createElement('div');
  bottomMain.className = 'toolbar-main';
  bottomMain.append(
    group('Notenwert', ...baseButtons.map(({ b }) => b), dotButton, tripletButton, tieButton),
    group('Vorzeichen', ...accidentalButtons.map(({ b }) => b)),
    group('Tonhöhe', stepUpButton, stepDownButton, octaveUpButton, octaveDownButton),
    group('Note', chordButton, copyButton, pasteButton, deleteButton),
  );
  bottom.append(bottomMain);

  return {
    update(state) {
      for (const { base, b } of baseButtons) {
        b.hidden = !state.bases.includes(base);
        b.setAttribute('aria-pressed', String(base === state.duration?.base));
      }
      dotButton.setAttribute('aria-pressed', String(state.duration?.dotted === true));
      dotButton.disabled = !state.canDot;
      tripletButton.hidden = !state.tripletsShown;
      tripletButton.setAttribute('aria-pressed', String(state.duration?.triplet === true));
      tripletButton.disabled = !state.canTriplet;
      for (const { alter, b } of accidentalButtons) {
        b.disabled = state.alter === null;
        b.setAttribute('aria-pressed', String(state.alter === alter));
      }
      stepUpButton.disabled = !state.canOctave;
      stepDownButton.disabled = !state.canOctave;
      octaveUpButton.disabled = !state.canOctave;
      octaveDownButton.disabled = !state.canOctave;
      tieButton.disabled = state.tie === null;
      chordButton.hidden = !state.chordShown;
      chordButton.setAttribute('aria-pressed', String(state.chordMode));
      tieButton.setAttribute('aria-pressed', String(state.tie === true));
      deleteButton.disabled = !state.canDelete;
      textButton.disabled = !state.canType;
      textButton.setAttribute('aria-pressed', String(state.typing));
      copyButton.disabled = !state.canCopy;
      pasteButton.disabled = !state.canPaste;
      undoButton.disabled = !state.canUndo;
      redoButton.disabled = !state.canRedo;
      const playName = state.loading ? 'Lädt …' : state.playing ? 'Stopp' : 'Abspielen';
      const icon = state.loading ? 'loading' : state.playing ? 'stop' : 'play';
      if (icon !== playIcon) {
        playButton.innerHTML = ICONS[icon]; // our own SVG
        playIcon = icon;
      }
      playButton.setAttribute('aria-label', playName);
      withKey(playButton, playName, KEY_HINTS.play);
      playButton.setAttribute('aria-pressed', String(state.playing));
      zoomInButton.disabled = !state.canZoomIn;
      zoomOutButton.disabled = !state.canZoomOut;
      tempoGlyph.textContent = state.tempoGlyph;
      tempoLabel.textContent = `= ${state.tempo}`;
      tempoButton.setAttribute('aria-label', `Tempo ${state.tempo}`);
      swingButton.setAttribute('aria-pressed', String(state.swing && state.canSwing));
      swingButton.disabled = !state.canSwing;
    },

    setNoteNamesPhase(phase, durationMs) {
      namesButton.dataset.phase = phase;
      namesButton.disabled = phase === 'cooldown';
      namesButton.setAttribute('aria-pressed', String(phase === 'showing'));
      if (phase === 'idle') return;
      const [from, to] = phase === 'showing' ? [1, 0] : [0, 1];
      namesBar.style.transition = 'none';
      namesBar.style.transform = `scaleX(${from})`;
      void namesBar.offsetWidth;
      namesBar.style.transition = `transform ${durationMs}ms linear`;
      namesBar.style.transform = `scaleX(${to})`;
    },
  };
}
