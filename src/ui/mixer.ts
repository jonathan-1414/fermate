import { soundingParts, toggleMute, toggleSolo } from '../model/mix';
import { el, showDialog, textButton } from './dialogs';
import { instrumentSelect, type InstrumentChoice } from './instrumentSelect';

/**
 * The mixer (full version): a window over the music with one row per instrument:
 * the instrument (a choice list to switch it, 2.12.2026), volume, mute ("Stumm") and solo.
 * Every change applies at once, also while playing (switching stops the playback).
 */
export interface MixerPart {
  name: string;
  volume: number; // 0..1
  mute: boolean;
  solo: boolean;
  /** The instrument id and what it can switch to; null: it cannot switch (piano with two staves). */
  instrument: { current: string; choices: InstrumentChoice[] } | null;
}

export function showMixer(
  parts: MixerPart[],
  onChange: (parts: MixerPart[]) => void,
  /** Switches an instrument; returns the rows afresh (names and numbers change), or null if not switched. */
  switchInstrument: (index: number, id: string) => Promise<MixerPart[] | null>,
): void {
  let current = parts.map((p) => ({ ...p }));
  const dialog = el('dialog', { className: 'dialog mixer' });
  const rowsBox = el('div', {});
  let syncs: Array<() => void> = [];
  /** All rows again: one instrument's solo makes the others silent (grey). */
  const changed = () => {
    for (const sync of syncs) sync();
    onChange(current.map((p) => ({ ...p })));
  };
  function draw(): void {
    syncs = [];
    rowsBox.replaceChildren(
      ...current.map((part, i) => {
        const slider = el('input', {
          type: 'range',
          min: '0',
          max: '100',
          value: String(Math.round(part.volume * 100)),
          className: 'mixer-volume',
        });
        slider.setAttribute('aria-label', `Lautstärke ${part.name}`);
        const mute = textButton('Stumm');
        const solo = textButton('Solo');
        const name: HTMLElement = part.instrument
          ? instrumentSelect(part.name, part.instrument.current, part.instrument.choices, async (id) => {
              const fresh = await switchInstrument(i, id);
              if (!fresh) return;
              current = fresh.map((p) => ({ ...p }));
              draw();
            })
          : el('span', { textContent: part.name });
        name.classList.add('mixer-name');
        syncs.push(() => {
          mute.setAttribute('aria-pressed', String(current[i].mute));
          solo.setAttribute('aria-pressed', String(current[i].solo));
          name.classList.toggle('muted', !soundingParts(current)[i]);
          name.classList.toggle('solo', current[i].solo);
        });
        slider.addEventListener('input', () => {
          current[i].volume = Number(slider.value) / 100;
          onChange(current.map((p) => ({ ...p })));
        });
        mute.addEventListener('click', () => {
          current[i] = toggleMute(current[i]);
          changed();
        });
        solo.addEventListener('click', () => {
          current[i] = toggleSolo(current[i]);
          changed();
        });
        return el('div', { className: 'mixer-row' }, name, slider, mute, solo);
      }),
    );
    for (const sync of syncs) sync();
  }
  draw();
  const done = textButton('Fertig', 'tool primary');
  dialog.append(el('h2', { textContent: 'Mischpult' }), rowsBox, el('div', { className: 'dialog-actions' }, done));
  const close = showDialog(dialog, () => close());
  done.addEventListener('click', () => close());
  dialog.focus();
}

/**
 * The tempo: a window with a slider (40 to 200 beats per minute). `unit` is the beat
 * as a music font symbol (quarter, in 6/8 dotted quarter, in 2/2 half).
 */
export function showTempo(unit: string, beats: number, onChange: (beats: number) => void): void {
  const dialog = el('dialog', { className: 'dialog tempo' });
  const value = el('span', { className: 'tempo-value' });
  const symbol = el('span', { className: 'glyph music', textContent: unit });
  symbol.setAttribute('aria-hidden', 'true');
  const slider = el('input', { type: 'range', min: '40', max: '200', value: String(beats), className: 'tempo-slider' });
  slider.setAttribute('aria-label', 'Tempo (Schläge pro Minute)');
  const show = () => {
    value.textContent = `= ${slider.value}`;
  };
  slider.addEventListener('input', () => {
    show();
    onChange(Number(slider.value));
  });
  show();
  const done = textButton('Fertig', 'tool primary');
  dialog.append(
    el('h2', { textContent: 'Tempo' }),
    el('p', { className: 'tempo-line' }, symbol, value),
    slider,
    el('div', { className: 'dialog-actions' }, done),
  );
  const close = showDialog(dialog, () => close());
  done.addEventListener('click', () => close());
  dialog.focus();
}
