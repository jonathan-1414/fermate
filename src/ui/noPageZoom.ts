/**
 * Switches off the browser's own page zoom (pinch and double tap) everywhere on the page,
 * for the full version (decided 5.12.2026: page zoom caused errors; the music has its own
 * zoom with the magnifiers). Modul 1 keeps the browser zoom (CLAUDE.md section 4).
 *
 * - Viewport meta tag: Android Chrome follows it, iOS Safari ignores it.
 * - CSS `touch-action: pan-x pan-y` on html/body (class `no-page-zoom`, see style.css).
 * - iOS Safari: its gesture events, two-finger moves and a quick second tap are cancelled.
 * - Computer: Ctrl + mouse wheel / trackpad pinch never zooms the page (the music still
 *   zooms itself with its own handler).
 */

/** Two taps closer together than this count as a double tap. */
export const DOUBLE_TAP_MS = 300;

/** What to do with a touchend: nothing, cancel it, or cancel it and click by hand. */
export type TapAction = 'none' | 'cancel' | 'cancel-and-click';

/**
 * Decides about one touchend. `sinceLast` is the time since the previous touchend in ms,
 * `target` describes what was touched. Fields keep their own behaviour (double tap selects
 * a word). Buttons, links and labels get their click by hand, because cancelling the
 * touchend also cancels the click and quick taps ("Ton höher" twice) must all arrive.
 * The music and overview bars use pointer events, which a cancelled touchend keeps.
 */
export function tapAction(
  sinceLast: number,
  target: 'field' | 'clickable' | 'other',
): TapAction {
  if (!(sinceLast >= 0 && sinceLast < DOUBLE_TAP_MS)) return 'none';
  if (target === 'field') return 'none';
  return target === 'clickable' ? 'cancel-and-click' : 'cancel';
}

const FIELDS = 'input, select, textarea, [contenteditable]';
const CLICKABLE = 'button, a, label, summary';

export function preventPageZoom(): void {
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  viewport?.setAttribute(
    'content',
    'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no',
  );
  document.documentElement.classList.add('no-page-zoom');

  // iOS Safari zooms with its own gesture events.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }

  // Two fingers moving: never a page pinch.
  document.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length > 1) event.preventDefault();
    },
    { passive: false },
  );

  // Double tap: the second touchend is cancelled (no zoom), buttons still get their click.
  let lastTouchEnd = -Infinity;
  document.addEventListener(
    'touchend',
    (event) => {
      const now = event.timeStamp;
      const sinceLast = now - lastTouchEnd;
      lastTouchEnd = now;
      // Only when the last finger leaves; a second finger lifting is no tap.
      if (event.touches.length > 0) return;
      const element = event.target instanceof Element ? event.target : null;
      const clickable = element?.closest<HTMLElement>(CLICKABLE) ?? null;
      const kind = element?.closest(FIELDS) ? 'field' : clickable ? 'clickable' : 'other';
      const action = tapAction(sinceLast, kind);
      if (action === 'none') return;
      event.preventDefault();
      // The finger must still be on the button, as with a normal click.
      const touch = event.changedTouches[0];
      if (action === 'cancel-and-click' && clickable && touch) {
        const below = document.elementFromPoint(touch.clientX, touch.clientY);
        if (below && clickable.contains(below)) clickable.click();
      }
    },
    { passive: false },
  );

  // Computer: Ctrl + wheel / trackpad pinch never zooms the page.
  document.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey) event.preventDefault();
    },
    { passive: false },
  );
}
