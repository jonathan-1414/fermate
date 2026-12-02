import { describe, expect, it } from 'vitest';
import { moduleById, moduleFromSearch } from './index';
import { modul1 } from './modul1';
import { voll } from './voll';

describe('moduleFromSearch', () => {
  it('uses the full version without a parameter', () => {
    expect(moduleFromSearch('')).toBe(voll);
    expect(moduleFromSearch('?modul=voll')).toBe(voll);
  });

  it('reads ?modul=1', () => {
    expect(moduleFromSearch('?modul=1')).toBe(modul1);
  });

  it('falls back to the full version for unknown modules', () => {
    expect(moduleFromSearch('?modul=99')).toBe(voll);
    expect(moduleFromSearch('?modul=')).toBe(voll);
  });

  it('switches on setting rests with &pausen=ja', () => {
    expect(moduleFromSearch('?modul=1&pausen=ja')).toEqual({ ...modul1, manualRests: true });
    // Only Modul 1 has a rest button; the full version stays as it is.
    expect(moduleFromSearch('?pausen=ja')).toBe(voll);
  });

  it('leaves rests off without pausen=ja, and does not change Modul 1 itself', () => {
    expect(moduleFromSearch('?modul=1&pausen=nein').manualRests).toBe(false);
    expect(moduleFromSearch('?modul=1').manualRests).toBe(false);
    moduleFromSearch('?modul=1&pausen=ja');
    expect(modul1.manualRests).toBe(false);
  });

  it('reads ?modul=voll (the full version beta)', () => {
    expect(moduleFromSearch('?modul=voll')).toBe(voll);
    expect(moduleById('voll')).toBe(voll);
    expect(moduleById('1')).toBe(modul1);
  });
});
