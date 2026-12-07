import { contactLink, el, imprintText, showDialog, textButton } from './dialogs';
import { createWordmark } from './wordmark';

/**
 * The welcome page of the full version (23.11.2026): what Fermate is, that it is a test
 * version, and the few things to know about using it, with a picture for marking.
 * Shown every time the page is opened (for now, while it is a test version), and via
 * "Kurzanleitung" in the settings.
 */

/** Three small pictures: tap the first note, hold on the last one, marked. */
function markingPicture(): HTMLElement {
  // Our own drawing (no user input): staff lines, four notes, a finger as a ring.
  const staff = '<path d="M4 14H116M4 22H116M4 30H116M4 38H116M4 46H116" class="lines"/>';
  const notes = [
    [24, 38],
    [48, 34],
    [72, 30],
    [96, 26],
  ];
  const heads = (accentFirst: boolean) =>
    notes
      .map(
        ([x, y], i) =>
          `<ellipse cx="${x}" cy="${y}" rx="5.5" ry="4" transform="rotate(-20 ${x} ${y})" class="${accentFirst && i === 0 ? 'accent' : 'note'}"/>` +
          `<path d="M${x + 5} ${y - 1}V${y - 24}" class="stem${accentFirst && i === 0 ? ' accent-stroke' : ''}"/>`,
      )
      .join('');
  const finger = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="10" class="finger"/>`;
  const panel = (inner: string, caption: string, number: string) =>
    el(
      'figure',
      { className: 'welcome-step' },
      Object.assign(document.createElement('div'), {
        className: 'welcome-picture',
        innerHTML: `<svg viewBox="0 0 120 56" aria-hidden="true">${inner}</svg>`,
      }),
      el('figcaption', {}, el('span', { className: 'step-number', textContent: number }), caption),
    );
  return el(
    'div',
    { className: 'welcome-steps' },
    panel(staff + heads(true) + finger(24, 38), 'Erste Note antippen', '1'),
    panel(staff + heads(true) + finger(96, 26), 'Auf der letzten Note den Finger kurz liegen lassen', '2'),
    panel(`<rect x="16" y="6" width="92" height="46" rx="4" class="marked"/>` + staff + heads(true), 'Markiert: kopieren, löschen, versetzen …', '3'),
  );
}

/** A small padlock in front of the privacy line (our own drawing). */
function lockIcon(): HTMLElement {
  return Object.assign(document.createElement('span'), {
    className: 'welcome-lock',
    innerHTML:
      '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
  });
}

/** Shows the welcome page; resolves when it is closed. */
export function showWelcome(buttonLabel = 'Los geht’s'): Promise<void> {
  return new Promise((resolve) => {
    const dialog = el('dialog', { className: 'dialog info welcome' });
    const go = textButton(buttonLabel, 'tool primary');
    const mark = createWordmark();
    mark.classList.add('large');
    const item = (title: string, text: string) => el('li', {}, el('strong', { textContent: title }), ` ${text}`);
    // The text scrolls on its own, the button stays below it, always visible (Safari
    // scrolled the whole dialog down to the button at the bottom, 23.11.2026).
    const scroller = el('div', { className: 'welcome-body' });
    scroller.append(
      el(
        'div',
        { className: 'welcome-head' },
        mark,
        el('p', { className: 'welcome-tagline', textContent: 'Notensatz für den Musikunterricht, klar gestaltet, fürs iPad gemacht' }),
        // Privacy first (7.12.2026): the first question of colleagues and parents.
        el('p', { className: 'welcome-privacy' }, lockIcon(), 'Alle Daten bleiben auf diesem Gerät. Fermate braucht kein Konto und schickt nichts an einen Server.'),
      ),
      el(
        'p',
        { className: 'welcome-test' },
        el('strong', { textContent: 'Testversion: ' }),
        'Fermate wird gerade erprobt. Manches ändert sich noch. Zukünftig soll es Module für konkrete Unterrichtssituationen geben, die nur zeigen, was gerade gebraucht wird. Rückmeldungen sind willkommen: ',
        contactLink(),
      ),
      el(
        'ul',
        {},
        item('Schreiben und hören:', 'Jedes Stück lässt sich sofort mit echten Instrumentenklängen abspielen. Die Klänge lassen sich jederzeit ändern.'),
        item('Bewusst reduziert:', 'bis zu 10 Instrumente, Klavier mit Akkorden, gängige Takt- und Tonarten.'),
        item('Ruhiges Erscheinungsbild:', 'Das Notenbild steht im Mittelpunkt.'),
        item('Speichern und weitergeben:', 'als Datei, PDF oder Audio (MP3), über das Teilen-Menü.'),
      ),
      el('h3', { textContent: 'So geht’s' }),
      el(
        'ul',
        {},
        el('li', {}, el('strong', { textContent: 'Notenwert' }), ' unten wählen, dann den Finger aufs Notensystem legen: Die Note erscheint grau. Auf die richtige Linie schieben, loslassen, fertig.'),
        el('li', {}, 'Antippen ', el('strong', { textContent: 'wählt aus' }), ', ein zweiter Tipp ', el('strong', { textContent: 'ändert' }), '.'),
        el('li', {}, el('strong', { textContent: 'Pausen' }), ' entstehen von selbst. Wer eine Pause will, löscht eine Note.'),
        el('li', {}, el('strong', { textContent: 'Scrollen im Stück:' }), ' auf die Leiste unter den Noten tippen (bei vielen Instrumenten auch rechts). Wischen scrollt nicht.'),
        el('li', {}, el('strong', { textContent: 'Markieren:' }), ' Ganze Takte: auf die Taktnummer tippen. Sonst so:'),
      ),
      markingPicture(),
      // Keyboard input (5.12.2026): at the computer or with a keyboard attached to the iPad.
      el('h3', { textContent: 'Mit der Tastatur' }),
      el('p', { textContent: 'Am Rechner oder mit angesteckter Tastatur am iPad. Die Tasten stehen auch im Tooltip der Buttons.' }),
      el(
        'ul',
        {},
        item('Noten:', 'c d e f g a h schreiben und gehen weiter. Umschalt + Buchstabe: Ton zum Akkord (Klavier).'),
        item('Notenwerte:', '1 Ganze, 2 Halbe, 4 Viertel, 8 Achtel, 6 Sechzehntel. Dazu Punkt (.), Triole (3), Haltebogen (t), Pause (0).'),
        item('Vorzeichen:', '# Kreuz, b Be, n Auflösung.'),
        item('Bewegen:', '← → zur nächsten Note, ↑ ↓ Ton höher/tiefer, Strg + ↑ ↓ Oktave, Umschalt + ← → markieren.'),
        item('Sonst:', 'Leertaste Abspielen, Entf Löschen, Strg + Z Rückgängig, Strg + C/V Kopieren/Einfügen (am Mac und iPad ⌘ statt Strg).'),
      ),
      // Imprint at the very bottom, so it is one tap away via the wordmark (7.12.2026).
      el('h3', { textContent: 'Impressum' }),
      imprintText(),
    );
    dialog.append(scroller, el('div', { className: 'dialog-actions' }, go));
    // The dialog itself takes the focus, not the button (it would show as marked).
    dialog.autofocus = true;
    dialog.tabIndex = -1;
    const close = showDialog(dialog, null);
    go.addEventListener('click', () => {
      close();
      resolve();
    });
    dialog.focus({ preventScroll: true }); // not every browser honours `autofocus` here
    const toTop = () => (scroller.scrollTop = 0);
    toTop();
    requestAnimationFrame(() => {
      toTop();
      setTimeout(toTop, 100);
    });
  });
}
