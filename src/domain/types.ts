import type { WeatherAlert } from './alerts';

/**
 * Zentrale fachliche Typen der Wetter-App.
 *
 * Alle Zeitpunkte sind Epoch-Sekunden (UTC), alle physikalischen Werte
 * werden intern metrisch gespeichert (Grad Celsius, km/h, mm, cm, Meter).
 * Umrechnung in andere Einheiten erfolgt nur in der Anzeige
 * (siehe `units.ts`); ein Einheitenwechsel löst keinen Netzabruf aus.
 */

export type PlaceKind = 'search' | 'current';

export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
  admin1?: string;
  country?: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  /** Erstellungszeitpunkt in Epoch-Sekunden. */
  createdAt: number;
}

export type TemperatureUnit = 'c' | 'f';
export type WindUnit = 'kmh' | 'ms' | 'mph';
export type PrecipitationUnit = 'mm' | 'in';

export interface UnitSettings {
  temperature: TemperatureUnit;
  wind: WindUnit;
  precipitation: PrecipitationUnit;
}

export type ThemeSetting = 'system' | 'light' | 'dark';

export interface AppSettings {
  units: UnitSettings;
  hour12: boolean;
  theme: ThemeSetting;
}

export const DEFAULT_UNIT_SETTINGS: UnitSettings = {
  temperature: 'c',
  wind: 'kmh',
  precipitation: 'mm',
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  units: DEFAULT_UNIT_SETTINGS,
  hour12: false,
  theme: 'system',
};

/** Treffer der Geocodierung (Open-Meteo Geocoding API). */
export interface GeoResult {
  id?: string;
  name: string;
  admin1?: string;
  country?: string;
  countryCode?: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  population?: number;
}

export interface CurrentWeather {
  /** Epoch-Sekunden. */
  time: number;
  temperatureC: number | null;
  relativeHumidity: number | null;
  apparentTemperatureC: number | null;
  isDay: boolean;
  precipitationMm: number | null;
  rainMm: number | null;
  showersMm: number | null;
  snowfallCm: number | null;
  weatherCode: number | null;
  cloudCover: number | null;
  pressureMsl: number | null;
  surfacePressure: number | null;
  windSpeedKmh: number | null;
  /** Meteorologische Windrichtung in Grad (woher der Wind kommt). */
  windDirectionDeg: number | null;
  windGustsKmh: number | null;
}

export interface HourlyPoint {
  /** Epoch-Sekunden. */
  time: number;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  relativeHumidity: number | null;
  dewPointC: number | null;
  precipitationProbability: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  showersMm: number | null;
  snowfallCm: number | null;
  weatherCode: number | null;
  pressureMsl: number | null;
  cloudCover: number | null;
  visibilityM: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  windGustsKmh: number | null;
  uvIndex: number | null;
  isDay: boolean;
}

export interface DailyPoint {
  /** Epoch-Sekunden (lokaler Tagesbeginn in der Zielzeitzone). */
  time: number;
  weatherCode: number | null;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
  apparentTemperatureMaxC: number | null;
  apparentTemperatureMinC: number | null;
  sunrise: number | null;
  sunset: number | null;
  daylightDurationSec: number | null;
  sunshineDurationSec: number | null;
  uvIndexMax: number | null;
  precipitationSumMm: number | null;
  rainSumMm: number | null;
  showersSumMm: number | null;
  snowfallSumCm: number | null;
  precipitationHours: number | null;
  precipitationProbabilityMax: number | null;
  windSpeedMaxKmh: number | null;
  windGustsMaxKmh: number | null;
  /** Dominante Windrichtung in Grad (woher der Wind kommt). */
  windDirectionDominantDeg: number | null;
}

export interface MinutelyPoint {
  /** Epoch-Sekunden. */
  time: number;
  precipitationMm: number | null;
  weatherCode: number | null;
}

export interface ForecastData {
  latitude: number;
  longitude: number;
  /** IANA-Zeitzone der API-Antwort (`response.timezone`). */
  timezone: string;
  utcOffsetSeconds: number;
  current: CurrentWeather;
  hourly: HourlyPoint[];
  minutely15: MinutelyPoint[];
  daily: DailyPoint[];
}

/**
 * Platzhalter für Ensemble-Daten (wird in einem späteren Schritt erweitert).
 * `members` bildet die Variablen auf je Mitglied eine Zeitreihe ab
 * (Einträge können `null` sein, wenn ein Mitglied keinen Wert liefert).
 */
export interface EnsembleData {
  latitude: number;
  longitude: number;
  timezone: string;
  utcOffsetSeconds: number;
  /** Epoch-Sekunden. */
  times: number[];
  members: Record<string, (number | null)[]>;
}

/** Aktuelle Luftqualität (Open-Meteo Air-Quality-API, `current`). */
export interface AirQualityData {
  /** Epoch-Sekunden. */
  time: number;
  european_aqi: number | null;
  us_aqi: number | null;
  pm10: number | null;
  pm2_5: number | null;
  carbon_monoxide: number | null;
  nitrogen_dioxide: number | null;
  sulphur_dioxide: number | null;
  ozone: number | null;
}

/** Aktuelle Pollenwerte (Open-Meteo Air-Quality-API, `current`). */
export interface PollenData {
  /** Epoch-Sekunden. */
  time: number;
  alder_pollen: number | null;
  birch_pollen: number | null;
  grass_pollen: number | null;
  mugwort_pollen: number | null;
  olive_pollen: number | null;
  ragweed_pollen: number | null;
}

/** Ergebnis eines DWD-Warnungsabrufs. */
export interface DwdWarningsResult {
  applicable: boolean;
  alerts: WeatherAlert[];
}
