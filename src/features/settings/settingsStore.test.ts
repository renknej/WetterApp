import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  saveSettings,
  updateSettings,
} from './settingsStore';

beforeEach(() => {
  localStorage.clear();
});

describe('settingsStore', () => {
  it('liefert Standardwerte, wenn nichts gespeichert ist', () => {
    expect(loadSettings()).toEqual({
      temperature: 'c',
      wind: 'kmh',
      precipitation: 'mm',
      hour12: false,
      theme: 'system',
    });
    expect(DEFAULT_SETTINGS).toEqual(loadSettings());
  });

  it('ergänzt fehlende Felder und ignoriert ungültige Werte', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ temperature: 'f', theme: 'dunkel', hour12: 'ja' }),
    );
    expect(loadSettings()).toEqual({
      temperature: 'f',
      wind: 'kmh',
      precipitation: 'mm',
      hour12: false,
      theme: 'system',
    });
  });

  it('liefert Standardwerte bei defektem JSON', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, '{kaputt');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('updateSettings ändert Teilfelder und persistiert', () => {
    const next = updateSettings({ temperature: 'f', wind: 'ms', hour12: true });
    expect(next).toEqual({
      temperature: 'f',
      wind: 'ms',
      precipitation: 'mm',
      hour12: true,
      theme: 'system',
    });
    expect(loadSettings()).toEqual(next);
  });

  it('updateSettings überschreibt nur gegebene Felder', () => {
    updateSettings({ theme: 'dark' });
    expect(updateSettings({ precipitation: 'in' })).toEqual({
      temperature: 'c',
      wind: 'kmh',
      precipitation: 'in',
      hour12: false,
      theme: 'dark',
    });
  });

  it('saveSettings speichert den Zustand', () => {
    const settings = { ...DEFAULT_SETTINGS, wind: 'mph' as const };
    saveSettings(settings);
    expect(loadSettings()).toEqual(settings);
  });
});
