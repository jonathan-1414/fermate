import { TRANSPOSITIONS } from '../model/transpose';
import { shorterDirection, type Direction } from '../model/transposePiece';
import { canSwitch, INSTRUMENTS, instrumentById, isAvailable, onlyOnce, partNames, switchTargets } from '../model/instruments';
import { instrumentSelect } from './instrumentSelect';
import { fullMeasureLength, isCompound, pickupUnit } from '../model/meter';
import { parseTimeSignature } from '../model/score';
import type { Score } from '../model/types';
import type { ModuleConfig } from '../modules/types';
import { el, metaFields, showDialog, textButton } from './dialogs';
import type { Meta } from '../model/meta';

/**
 * The start wizard of the full version (pages 2 and 3; page 1 is the details dialog)
 * and the settings menu (gear). See CLAUDE.md, section 5.
 */

export const KEY_NAMES: Record<number, string> = {
  [-4]: 'As-Dur / f-Moll',
  [-3]: 'Es-Dur / c-Moll',
  [-2]: 'B-Dur / g-Moll',
  [-1]: 'F-Dur / d-Moll',
  0: 'C-Dur / a-Moll',
  1: 'G-Dur / e-Moll',
  2: 'D-Dur / h-Moll',
  3: 'A-Dur / fis-Moll',
  4: 'E-Dur / cis-Moll',
};

/** Possible pickup lengths (ticks) with their names: quarters, in 6/8 eighths. */
export function pickupChoices(timeSignature: string): Array<{ ticks: number; label: string }> {
  const ts = parseTimeSignature(timeSignature);
  const unit = pickupUnit(ts);
  const name = isCompound(ts) ? 'Achtel' : 'Viertel';
  const choices = [];
  for (let ticks = unit; ticks < fullMeasureLength(ts); ticks += unit) choices.push({ ticks, label: `${ticks / unit} ${name}` });
  return choices;
}

/** The beat the tempo is counted in (music font) and its factor to quarters. */
export function tempoUnitOf(timeSignature: string): { glyph: string; factor: number } {
  const ts = parseTimeSignature(timeSignature);
  if (isCompound(ts)) return { glyph: '', factor: 1.5 };
  if (ts.beatValue === 2) return { glyph: '', factor: 2 };
  return { glyph: '', factor: 1 };
}

/** Chosen instruments in score order, with numbers where one is there more than once. */
function namesInOrder(ids: string[]): Array<{ id: string; name: string; index: number }> {
  const order = (id: string) => INSTRUMENTS.findIndex((i) => i.id === id);
  const sorted = ids.map((id, index) => ({ id, index })).sort((a, b) => order(a.id) - order(b.id) || a.index - b.index);
  return sorted.map(({ id, index }, k) => {
    const same = sorted.filter((s) => s.id === id);
    const name = instrumentById(id)?.name ?? id;
    return { id, index, name: same.length > 1 ? `${name} ${sorted.slice(0, k + 1).filter((s) => s.id === id).length}` : name };
  });
}

function select(label: string, options: Array<{ value: string; label: string }>, value: string): { field: HTMLElement; input: HTMLSelectElement } {
  const input = el('select', {});
  for (const option of options) input.append(el('option', { value: option.value, textContent: option.label }));
  input.value = value;
  const field = el('label', { className: 'field' }, el('span', { textContent: label }), input);
  return { field, input };
}

/** Page 2: the instruments (at least one, at most `max`, the piano only once). No preselection. */
export function askInstruments(chosen: string[], max: number): Promise<string[] | 'back'> {
  return new Promise((resolve) => {
    const list = [...chosen];
    const dialog = el('dialog', { className: 'dialog wide' });
    const body = el('div', {});
    const back = textButton('Zurück');
    const next = textButton('Weiter', 'tool primary');
    dialog.append(
      el('h2', { textContent: 'Instrumente' }),
      el('p', { className: 'dialog-text', textContent: `Wähle bis zu ${max} Instrumente. Das Klavier gibt es mit zwei Notenzeilen oder mit einer, jedes nur einmal.` }),
      body,
      el('div', { className: 'dialog-actions' }, back, next),
    );

    function draw(): void {
      const full = list.length >= max;
      const offer = el(
        'div',
        { className: 'instrument-choice' },
        ...INSTRUMENTS.map((instrument) => {
          const b = textButton(`+ ${instrument.name}`);
          b.disabled = full || (onlyOnce(instrument.id) && list.includes(instrument.id));
          b.addEventListener('click', () => {
            list.push(instrument.id);
            draw();
          });
          return b;
        }),
      );
      const chosenList = el(
        'ul',
        { className: 'instrument-list' },
        ...namesInOrder(list).map(({ index, name }) => {
          const remove = textButton('Entfernen');
          remove.setAttribute('aria-label', `${name} entfernen`);
          remove.addEventListener('click', () => {
            list.splice(index, 1);
            draw();
          });
          return el('li', {}, el('span', { textContent: name }), remove);
        }),
      );
      const empty = el('p', { className: 'dialog-text muted-text', textContent: 'Noch kein Instrument gewählt.' });
      body.replaceChildren(offer, el('h3', { textContent: 'Gewählt' }), list.length ? chosenList : empty);
      next.disabled = list.length === 0;
    }
    draw();

    const close = showDialog(dialog, null); // cannot be cancelled: it is part of the start
    back.addEventListener('click', () => {
      close();
      resolve('back');
    });
    next.addEventListener('click', () => {
      close();
      resolve(list);
    });
    dialog.focus();
  });
}

export interface MeterChoice {
  timeSignature: string;
  keySignature: number;
  pickup: number;
  tempo: number; // quarters per minute
}

/** Page 3: time signature, key, pickup and tempo (with the usual defaults). */
export function askMeter(module: ModuleConfig, current: MeterChoice): Promise<MeterChoice | 'back'> {
  return new Promise((resolve) => {
    const choice = { ...current };
    const dialog = el('dialog', { className: 'dialog wide' });
    const body = el('div', {});
    const back = textButton('Zurück');
    const go = textButton('Los geht’s', 'tool primary');
    dialog.append(el('h2', { textContent: 'Takt und Tonart' }), body, el('div', { className: 'dialog-actions' }, back, go));

    function draw(): void {
      const meters = el(
        'div',
        { className: 'segmented', role: 'radiogroup' },
        ...module.timeSignatures.map((text) => {
          const b = textButton(text);
          b.setAttribute('aria-pressed', String(text === choice.timeSignature));
          b.addEventListener('click', () => {
            const unit = tempoUnitOf(choice.timeSignature);
            const beats = Math.round(choice.tempo / unit.factor);
            choice.timeSignature = text;
            choice.tempo = beats * tempoUnitOf(text).factor; // the beats per minute stay
            if (!pickupChoices(text).some((c) => c.ticks === choice.pickup)) choice.pickup = 0;
            draw();
          });
          return b;
        }),
      );
      const key = select(
        'Tonart',
        module.keySignatures.map((k) => ({ value: String(k), label: KEY_NAMES[k] ?? String(k) })),
        String(choice.keySignature),
      );
      key.input.addEventListener('change', () => (choice.keySignature = Number(key.input.value)));
      const pickup = pickupField(choice.timeSignature, choice.pickup, (ticks) => (choice.pickup = ticks));
      const unit = tempoUnitOf(choice.timeSignature);
      const tempoValue = el('span', { className: 'tempo-value' });
      const slider = el('input', { type: 'range', min: '40', max: '200', className: 'tempo-slider' });
      slider.value = String(Math.round(choice.tempo / unit.factor));
      slider.setAttribute('aria-label', 'Tempo (Schläge pro Minute)');
      const showTempo = () => (tempoValue.textContent = `= ${slider.value}`);
      slider.addEventListener('input', () => {
        choice.tempo = Number(slider.value) * unit.factor;
        showTempo();
      });
      showTempo();
      const glyph = el('span', { className: 'glyph music', textContent: unit.glyph });
      body.replaceChildren(
        el('div', { className: 'field' }, el('span', { textContent: 'Taktart' }), meters),
        key.field,
        // Tempo matters for everyone, a pickup not always: the pickup comes last (23.11.2026).
        el('div', { className: 'field' }, el('span', { textContent: 'Tempo' }), el('p', { className: 'tempo-line' }, glyph, tempoValue), slider),
        pickup,
      );
    }
    draw();

    const close = showDialog(dialog, null);
    back.addEventListener('click', () => {
      close();
      resolve('back');
    });
    go.addEventListener('click', () => {
      close();
      resolve(choice);
    });
    dialog.focus();
  });
}

/** Pickup: switched on or off, and its length. */
function pickupField(timeSignature: string, pickup: number, onChange: (ticks: number) => void): HTMLElement {
  const choices = pickupChoices(timeSignature);
  const on = el('input', { type: 'checkbox', checked: pickup > 0 });
  const length = el('select', {});
  for (const c of choices) length.append(el('option', { value: String(c.ticks), textContent: c.label }));
  length.value = String(pickup > 0 ? pickup : choices[0].ticks);
  length.disabled = pickup === 0;
  on.addEventListener('change', () => {
    length.disabled = !on.checked;
    onChange(on.checked ? Number(length.value) : 0);
  });
  length.addEventListener('change', () => onChange(Number(length.value)));
  return el(
    'div',
    { className: 'field' },
    el('label', { className: 'check' }, on, el('span', { textContent: 'Auftakt' })),
    el('label', { className: 'inline' }, el('span', { textContent: 'Länge: ' }), length),
  );
}

export interface SettingsActions {
  score(): Score;
  /** Name(s), class and title changed (only complete details arrive here). */
  setMeta(meta: Meta): void;
  /** "Impressum und Lizenzen" (only here, to save room on the screen). */
  showInfo(): void;
  /** The welcome page again ("Kurzanleitung"). */
  showGuide(): void;
  addInstrument(id: string): void;
  removeInstrument(index: number): Promise<void>;
  /** One place up (-1) or down (+1). */
  moveInstrument(index: number, direction: -1 | 1): void;
  /** Another instrument for this part (the notes stay). False if it was not switched. */
  switchInstrument(index: number, id: string): Promise<boolean>;
  /** Show a transposing instrument transposed (written) or sounding. */
  setTransposed(index: number, on: boolean): void;
  setKey(key: number): void;
  /** The whole piece into another key. Returns why it was not possible, or null. */
  transposePiece(key: number, direction: Direction): string | null;
  setTimeSignature(text: string): void;
  setPickup(ticks: number): void;
}

/** The tabs of the settings menu (full version). */
const SETTINGS_TABS = ['Angaben', 'Instrumente', 'Takt und Tonart'] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

/**
 * The settings menu (gear), in three tabs (2.12.2026, so that each part fits on the screen):
 * details (name(s), class, title), instruments, and key, time signature (only while the score
 * is empty), pickup. It always opens on "Angaben". Every change applies at once and can be
 * undone (except the details).
 */
export function showSettings(module: ModuleConfig, actions: SettingsActions): void {
  const dialog = el('dialog', { className: 'dialog wide settings' });
  const instrumentsPanel = el('div', { className: 'tab-panel' });
  const meterPanel = el('div', { className: 'tab-panel' });
  const done = textButton('Fertig', 'tool primary');
  const info = el('button', { type: 'button', className: 'link-button', textContent: 'Impressum und Lizenzen' });
  info.addEventListener('click', () => actions.showInfo());
  const guide = el('button', { type: 'button', className: 'link-button', textContent: 'Kurzanleitung' });
  guide.addEventListener('click', () => actions.showGuide());
  const details = detailsSection(actions.score().meta, actions);
  const detailsPanel = el('div', { className: 'tab-panel' }, ...details.fields);
  const panels: Record<SettingsTab, HTMLDivElement> = { Angaben: detailsPanel, Instrumente: instrumentsPanel, 'Takt und Tonart': meterPanel };
  const tabs = SETTINGS_TABS.map((name) => {
    const tab = textButton(name, 'tool tab');
    tab.setAttribute('role', 'tab');
    tab.addEventListener('click', () => showTab(name));
    return { name, tab };
  });
  const tabList = el('div', { className: 'tabs' }, ...tabs.map((t) => t.tab));
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Einstellungen');
  for (const { name, tab } of tabs) {
    const panel = panels[name];
    panel.id = `settings-${tabs.findIndex((t) => t.name === name)}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-label', name);
    tab.setAttribute('aria-controls', panel.id);
  }
  function showTab(shown: SettingsTab): void {
    for (const { name, tab } of tabs) {
      tab.setAttribute('aria-selected', String(name === shown));
      // Not hidden but invisible: all tabs keep their room, so the menu does not change its
      // height (and the tabs do not jump) when switching.
      panels[name].inert = name !== shown;
    }
    dialog.scrollTop = 0;
  }
  dialog.append(
    el('h2', { textContent: 'Einstellungen' }),
    tabList,
    el('div', { className: 'tab-panels' }, detailsPanel, instrumentsPanel, meterPanel),
    el('div', { className: 'dialog-actions settings-actions' }, guide, info, done),
  );
  showTab('Angaben');

  function draw(): void {
    const score = actions.score();
    const ids = score.parts.map((p) => p.instrument);
    // In the order of the score; numbers by place (the upper violin is "Violine 1").
    const names = partNames(score);
    const list = el(
      'ul',
      { className: 'instrument-list' },
      ...names.map((name, index) => {
        const arrow = (direction: -1 | 1) => {
          const label = direction < 0 ? 'nach oben' : 'nach unten';
          const b = textButton(direction < 0 ? '↑' : '↓', 'tool arrow');
          b.setAttribute('aria-label', `${name} ${label}`);
          b.title = `${name} ${label}`;
          b.disabled = direction < 0 ? index === 0 : index === ids.length - 1;
          b.addEventListener('click', () => {
            actions.moveInstrument(index, direction);
            draw();
          });
          return b;
        };
        const remove = textButton('Entfernen');
        remove.setAttribute('aria-label', `${name} entfernen`);
        remove.disabled = ids.length <= 1;
        remove.addEventListener('click', async () => {
          await actions.removeInstrument(index);
          draw();
        });
        // Transposing instruments: a switch with the tuning ("in B"), pressed = shown transposed.
        const part = score.parts[index];
        const t = TRANSPOSITIONS[part.instrument];
        const switches: HTMLButtonElement[] = [];
        if (t) {
          const tuning = t.label === 'Oktave' ? 'Oktave' : `in ${t.label}`;
          const b = textButton(tuning, 'tool transpose');
          const on = part.transposed === true;
          b.setAttribute('aria-pressed', String(on));
          b.title = `${name}: ${on ? 'transponiert' : 'klingend'} (tippen zum Umschalten)`;
          b.setAttribute('aria-label', `${name} transponiert anzeigen (${tuning})`);
          b.addEventListener('click', () => {
            actions.setTransposed(index, !on);
            draw();
          });
          switches.push(b);
        }
        // The name is a choice list: another instrument for the same notes (not the piano
        // with two staves).
        const label = canSwitch(part)
          ? instrumentSelect(name, part.instrument, switchTargets(score, index), async (id) => {
              await actions.switchInstrument(index, id);
              draw();
            })
          : el('span', { textContent: name });
        return el('li', {}, label, ...switches, arrow(-1), arrow(1), remove);
      }),
    );
    const staffCount = score.parts.reduce((n, p) => n + p.staves.length, 0);
    const available = INSTRUMENTS.filter((i) => isAvailable(score, i.id));
    const add = select('Instrument hinzufügen', available.map((i) => ({ value: i.id, label: i.name })), available[0]?.id ?? '');
    const addButton = textButton('Hinzufügen');
    const full = ids.length >= module.maxParts || staffCount >= module.maxStaves;
    addButton.disabled = full;
    add.input.disabled = full;
    addButton.addEventListener('click', () => {
      actions.addInstrument(add.input.value);
      draw();
    });

    const key = select(
      'Tonart',
      module.keySignatures.map((k) => ({ value: String(k), label: KEY_NAMES[k] ?? String(k) })),
      String(score.keySignature),
    );
    const text = `${score.timeSignature.beats}/${score.timeSignature.beatValue}`;
    const hasNotes = score.parts.some((p) => p.staves.some((s) => s.measures.some((m) => m.some((e) => e.kind === 'note'))));
    // With notes, a new key usually means transposing: asked first (see askKeyChange).
    key.input.addEventListener('change', async () => {
      const target = Number(key.input.value);
      if (hasNotes) await askKeyChange(score.keySignature, target, actions);
      else actions.setKey(target);
      draw();
    });
    const meter = select('Taktart', module.timeSignatures.map((t) => ({ value: t, label: t })), text);
    meter.input.disabled = hasNotes;
    meter.input.addEventListener('change', () => {
      actions.setTimeSignature(meter.input.value);
      draw();
    });
    const meterHint = el('p', {
      className: 'dialog-text muted-text',
      textContent: hasNotes ? 'Die Taktart lässt sich nur ändern, solange die Partitur leer ist.' : '',
    });

    const pickup = pickupField(text, score.pickup, (ticks) => {
      actions.setPickup(ticks);
      draw();
    });

    instrumentsPanel.replaceChildren(list, el('div', { className: 'inline-field' }, add.field, addButton));
    meterPanel.replaceChildren(key.field, meter.field, meterHint, pickup);
  }
  draw();

  const finish = () => {
    if (details.read()) close();
    else showTab('Angaben'); // so that one sees what is missing
  };
  const close = showDialog(dialog, finish);
  done.addEventListener('click', finish);
  dialog.focus();
}

/**
 * "Tonart ändern" (2.12.2026), when a new key is chosen while there are notes already:
 * usually the notes move with it ("Transponieren", the whole piece, the shorter way
 * suggested, changeable with two buttons); "Nur Vorzeichnung ändern" keeps the notes as they
 * are (e.g. the piece was begun in the wrong key). If transposing is not possible, the reason
 * is shown and another choice can be made. "Abbrechen" leaves the key as it was.
 */
function askKeyChange(
  current: number,
  target: number,
  actions: Pick<SettingsActions, 'transposePiece' | 'setKey'>,
): Promise<void> {
  return new Promise((resolve) => {
    let direction: Direction = shorterDirection(current, target);
    const dialog = el('dialog', { className: 'dialog key-change' });
    const up = textButton('nach oben');
    const down = textButton('nach unten');
    const error = el('p', { className: 'dialog-error' });
    error.setAttribute('role', 'alert');
    const cancel = textButton('Abbrechen');
    const keep = textButton('Nur Vorzeichnung ändern');
    const go = textButton('Transponieren', 'tool primary');
    const from = KEY_NAMES[current] ?? String(current);
    const to = KEY_NAMES[target] ?? String(target);
    dialog.append(
      el('h2', { textContent: 'Tonart ändern' }),
      el('p', {
        className: 'dialog-text',
        textContent: `Von ${from} nach ${to}. Beim Transponieren wandern alle Noten mit, in allen Instrumenten.`,
      }),
      el('div', { className: 'field' }, el('span', { textContent: 'Richtung' }), el('div', { className: 'segmented' }, up, down)),
      el('p', {
        className: 'dialog-text muted-text',
        textContent: '„Nur Vorzeichnung ändern“ lässt die Töne stehen, z. B. wenn die Tonart am Anfang falsch gewählt war.',
      }),
      error,
      el('div', { className: 'dialog-actions key-change-actions' }, cancel, keep, go),
    );

    function draw(): void {
      error.textContent = '';
      for (const [b, d] of [[up, 1], [down, -1]] as const) b.setAttribute('aria-pressed', String(direction === d));
    }
    draw();
    up.addEventListener('click', () => {
      direction = 1;
      draw();
    });
    down.addEventListener('click', () => {
      direction = -1;
      draw();
    });

    const finish = () => {
      close();
      resolve();
    };
    const close = showDialog(dialog, finish);
    cancel.addEventListener('click', finish);
    keep.addEventListener('click', () => {
      actions.setKey(target);
      finish();
    });
    go.addEventListener('click', () => {
      const reason = actions.transposePiece(target, direction);
      if (reason === null) finish();
      else error.textContent = reason;
    });
    dialog.focus();
  });
}

/**
 * "Angaben" at the top of the settings: name(s), class and title, changed right in place.
 * Every complete change applies at once; with a name or the class missing, the menu
 * cannot be closed (the error is shown instead).
 */
function detailsSection(current: Meta, actions: { setMeta(meta: Meta): void }) {
  const fields = metaFields(current, 'settings', () => {
    const meta = fields.peek();
    if (meta) actions.setMeta(meta);
  });
  return { heading: el('h3', { textContent: 'Angaben' }), fields: fields.elements, read: fields.read };
}

export interface BasicSettingsActions {
  setMeta(meta: Meta): void;
  showInfo(): void;
}

/** The settings menu of module 1 (gear): only the details and "Impressum und Lizenzen". */
export function showBasicSettings(current: Meta, actions: BasicSettingsActions): void {
  const dialog = el('dialog', { className: 'dialog' });
  const done = textButton('Fertig', 'tool primary');
  const info = el('button', { type: 'button', className: 'link-button', textContent: 'Impressum und Lizenzen' });
  info.addEventListener('click', () => actions.showInfo());
  const details = detailsSection(current, actions);
  dialog.append(
    el('h2', { textContent: 'Einstellungen' }),
    details.heading,
    ...details.fields,
    el('div', { className: 'dialog-actions settings-actions' }, info, done),
  );
  const finish = () => {
    if (details.read()) close();
  };
  const close = showDialog(dialog, finish);
  done.addEventListener('click', finish);
  dialog.focus();
}
