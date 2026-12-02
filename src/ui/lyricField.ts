/**
 * The field for typing text below a note ("Liedtext"). One single field that moves from note
 * to note: on the iPad the keyboard only stays open while the same field keeps the focus,
 * and it only opens directly from a tap (so open() must be called from the button).
 */
export interface LyricField {
  open(text: string): void;
  close(): void;
  isOpen(): boolean;
  value(): string;
  /** A new note: shows its syllable, selected, so that typing replaces it. */
  setValue(text: string): void;
  /** The cursor behind the text (it was taken over from what was typed). */
  moveToEnd(): void;
  /** Puts the field below a note (screen coordinates of the text's baseline). */
  place(centerX: number, baselineY: number, fontSize: number): void;
  contains(target: EventTarget | null): boolean;
}

export interface LyricFieldEvents {
  /** Something was typed (not while a letter is still being put together, e.g. ´ + e). */
  onInput(text: string): void;
  /** Return, Escape, the keyboard was closed or something else was tapped. */
  onEnd(): void;
}

export function createLyricField(parent: HTMLElement, events: LyricFieldEvents): LyricField {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'lyric-field';
  input.setAttribute('aria-label', 'Liedtext unter der Note');
  input.hidden = true;
  // The keyboard must not change anything: every syllable would get a capital letter.
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('autocapitalize', 'off');
  input.enterKeyHint = 'done';
  input.maxLength = 400;
  parent.append(input);

  const width = () => {
    input.style.width = `${Math.max(3, input.value.length + 2)}ch`;
  };
  const typed = () => {
    width();
    events.onInput(input.value);
  };
  input.addEventListener('input', (event) => {
    if (!(event as InputEvent).isComposing) typed();
  });
  input.addEventListener('compositionend', typed);
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    events.onEnd();
  });
  input.addEventListener('blur', () => {
    if (!input.hidden) events.onEnd();
  });

  return {
    open(text) {
      input.hidden = false;
      input.value = text;
      width();
      input.focus({ preventScroll: true });
      input.select();
    },
    close() {
      input.hidden = true; // first, so that losing the focus does not end it a second time
      input.blur();
    },
    isOpen: () => !input.hidden,
    value: () => input.value,
    setValue(text) {
      input.value = text;
      width();
      input.select();
    },
    moveToEnd: () => input.setSelectionRange(input.value.length, input.value.length),
    place(centerX, baselineY, fontSize) {
      const box = parent.getBoundingClientRect();
      // Below 16px the iPad would zoom the whole page into the field.
      const size = Math.max(16, fontSize);
      input.style.fontSize = `${size}px`;
      // Never over the edge (the page would get wider).
      const half = input.offsetWidth / 2;
      input.style.left = `${Math.max(half, Math.min(box.width - half, centerX - box.left))}px`;
      input.style.top = `${baselineY - box.top - size * 1.15}px`;
    },
    contains: (target) => target === input,
  };
}
