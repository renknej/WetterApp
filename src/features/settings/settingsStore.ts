import type {
  PrecipitationUnit,
  TemperatureUnit,
  ThemeSetting,
  WindUnit,
} from '../../domain/types';

export const SETTINGS_STORAGE_KEY = 'wetter.settings.v1';
export const SETTINGS_CHANGED_EVENT = 'wetter:settings-changed';

export interface AppSettings {
  temperature: TemperatureUnit;
  wind: WindUnit;
  precipitation: PrecipitationUnit;
  hour12: boolean;
  theme: ThemeSetting;
}

export const DEFAULT_SETTINGS: AppSettings = {
  temperature: 'c',
  wind: 'kmh',
  precipitation: 'mm',
  hour12: false,
  theme: 'system',
};

const TEMPERATURE_UNITS: readonly TemperatureUnit[] = ['c', 'f'];
const WIND_UNITS: readonly WindUnit[] = ['kmh', 'ms', 'mph'];
const PRECIPITATION_UNITS: readonly PrecipitationUnit[] = ['mm', 'in'];
const THEMES: readonly ThemeSetting[] = ['system', 'light', 'dark'];

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

/** Ergänzt fehlende oder ungültige Felder mit den Standardwerten. */
export function normalizeSettings(input: Partial<AppSettings> | unknown): AppSettings {
  const source =
    typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  return {
    temperature: isOneOf(source.temperature, TEMPERATURE_UNITS)
      ? source.temperature
      : DEFAULT_SETTINGS.temperature,
    wind: isOneOf(source.wind, WIND_UNITS) ? source.wind : DEFAULT_SETTINGS.wind,
    precipitation: isOneOf(source.precipitation, PRECIPITATION_UNITS)
      ? source.precipitation
      : DEFAULT_SETTINGS.precipitation,
    hour12: typeof source.hour12 === 'boolean' ? source.hour12 : DEFAULT_SETTINGS.hour12,
    theme: isOneOf(source.theme, THEMES) ? source.theme : DEFAULT_SETTINGS.theme,
  };
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch {
    // Persistenz ist Best-effort.
  }
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const next = normalizeSettings({ ...loadSettings(), ...partial });
  saveSettings(next);
  return next;
}
