import { modul1 } from './modul1';
import { voll } from './voll';
import type { ModuleConfig } from './types';

const MODULES: Record<string, ModuleConfig> = { '1': modul1, voll };

/**
 * Picks the module from the link (…/?modul=1, …/?modul=voll). Unknown or missing → the full
 * version (since 2.12.2026, before: Modul 1; nobody used Modul 1 yet).
 * In Modul 1 the teacher can switch on setting rests with an extra part of the link
 * (…/?modul=1&pausen=ja); students cannot change this in the app. The full version has no
 * rest button (rests come by themselves), so there it changes nothing.
 */
export function moduleFromSearch(search: string): ModuleConfig {
  const params = new URLSearchParams(search);
  const id = params.get('modul');
  const module = (id !== null && MODULES[id]) || voll;
  if (params.get('pausen') === 'ja' && module === modul1) return { ...module, manualRests: true };
  return module;
}

/** The module a score belongs to (by its moduleId). Unknown → Modul 1 (old files without a known module). */
export function moduleById(id: string): ModuleConfig {
  return MODULES[id] ?? modul1;
}
