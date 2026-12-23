import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { updateSettings } from './settingsStore';
import { applyThemePreference, useTheme } from './useTheme';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('applyThemePreference', () => {
  it('setzt data-theme="dark" bei "dark"', () => {
    applyThemePreference('dark');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('setzt data-theme="light" bei "light"', () => {
    applyThemePreference('light');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('entfernt das Attribut bei "system"', () => {
    applyThemePreference('dark');
    applyThemePreference('system');
    expect(document.documentElement).not.toHaveAttribute('data-theme');
  });
});

describe('useTheme', () => {
  it('wendet "dark" aus den Einstellungen an', () => {
    updateSettings({ theme: 'dark' });
    renderHook(() => useTheme());
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('wendet "light" aus den Einstellungen an', () => {
    updateSettings({ theme: 'light' });
    renderHook(() => useTheme());
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('entfernt das Attribut bei "system"', () => {
    document.documentElement.dataset.theme = 'dark';
    updateSettings({ theme: 'system' });
    renderHook(() => useTheme());
    expect(document.documentElement).not.toHaveAttribute('data-theme');
  });
});
