import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_MS, tapAction } from './noPageZoom';

describe('tapAction (double tap guard)', () => {
  it('leaves a single tap alone', () => {
    expect(tapAction(Infinity, 'other')).toBe('none');
    expect(tapAction(Infinity, 'clickable')).toBe('none');
    expect(tapAction(DOUBLE_TAP_MS, 'clickable')).toBe('none');
  });

  it('cancels a quick second tap on empty areas and the music', () => {
    expect(tapAction(120, 'other')).toBe('cancel');
  });

  it('keeps quick taps on buttons: cancel the zoom, click by hand', () => {
    expect(tapAction(120, 'clickable')).toBe('cancel-and-click');
    expect(tapAction(0, 'clickable')).toBe('cancel-and-click');
  });

  it('leaves text fields and choice lists alone', () => {
    expect(tapAction(120, 'field')).toBe('none');
  });

  it('ignores impossible times', () => {
    expect(tapAction(-5, 'other')).toBe('none');
    expect(tapAction(NaN, 'clickable')).toBe('none');
  });
});
