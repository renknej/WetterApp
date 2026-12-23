import { useSyncExternalStore } from 'react';
import {
  SETTINGS_CHANGED_EVENT,
  SETTINGS_STORAGE_KEY,
  loadSettings,
  saveSettings,
  updateSettings,
  type AppSettings,
} from './settingsStore';

let cachedRaw: string | null | undefined;
let cachedSettings: AppSettings | undefined;

function getSnapshot(): AppSettings {
  let raw: string | null;
  try {
    raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw && cachedSettings !== undefined) return cachedSettings;
  cachedRaw = raw;
  cachedSettings = loadSettings();
  return cachedSettings;
}

function subscribe(onStoreChange: () => void): () => void {
  const handleCustom = () => onStoreChange();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SETTINGS_STORAGE_KEY) onStoreChange();
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(SETTINGS_CHANGED_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

function dispatchChanged(): void {
  window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT));
}

export interface UseSettingsResult {
  settings: AppSettings;
  update: (partial: Partial<AppSettings>) => AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => AppSettings;
  setSettings: (settings: AppSettings) => AppSettings;
}

export function useSettings(): UseSettingsResult {
  const settings = useSyncExternalStore(subscribe, getSnapshot);

  const update = (partial: Partial<AppSettings>): AppSettings => {
    const next = updateSettings(partial);
    dispatchChanged();
    return next;
  };

  const setSettings = (next: AppSettings): AppSettings => {
    saveSettings(next);
    dispatchChanged();
    return loadSettings();
  };

  return { settings, update, updateSettings: update, setSettings };
}
