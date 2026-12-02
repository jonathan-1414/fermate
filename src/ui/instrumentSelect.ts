import { el } from './dialogs';

/** An instrument a part can switch to. */
export interface InstrumentChoice {
  id: string;
  name: string;
}

/**
 * The name of an instrument as a choice list (2.12.2026): picking another instrument
 * switches it (settings menu and mixer). The current one shows its name as numbered in
 * the score ("Violine 2"). The list goes back to the current instrument at once; the
 * caller draws again once the switch is done (it may still ask first).
 */
export function instrumentSelect(
  name: string,
  current: string,
  choices: InstrumentChoice[],
  pick: (id: string) => void,
): HTMLSelectElement {
  const input = el('select', { className: 'instrument-select' });
  for (const choice of choices) {
    input.append(el('option', { value: choice.id, textContent: choice.id === current ? name : choice.name }));
  }
  input.value = current;
  input.setAttribute('aria-label', `Instrument wechseln: ${name}`);
  input.title = 'Instrument wechseln';
  input.addEventListener('change', () => {
    const id = input.value;
    input.value = current;
    if (id !== current) pick(id);
  });
  return input;
}
