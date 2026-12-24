/**
 * Zentrale API-Endpunkte.
 *
 * Basis-URLs sind per Build-Umgebungsvariablen überschreibbar
 * (`VITE_*_BASE_URL` bzw. `VITE_RAINVIEWER_URL`, `VITE_MAP_STYLE_URL`,
 * `VITE_MAP_STYLE_DARK_URL`), ohne dass Feature-Code geändert werden muss.
 * Koordinaten werden in Query-URLs immer mit 4 Nachkommastellen geschrieben.
 */

export const FORECAST_BASE_URL: string =
  import.meta.env.VITE_FORECAST_BASE_URL ?? 'https://api.open-meteo.com/v1/forecast';

export const ENSEMBLE_BASE_URL: string =
  import.meta.env.VITE_ENSEMBLE_BASE_URL ?? 'https://ensemble-api.open-meteo.com/v1/ensemble';

export const GEOCODING_BASE_URL: string =
  import.meta.env.VITE_GEOCODING_BASE_URL ?? 'https://geocoding-api.open-meteo.com/v1/search';

/**
 * Reverse-Geocoding nur für „Mein Standort“ (BigDataCloud Free Client-Side
 * API, Fair Use: ausschließlich aktuelle Gerätekoordinaten mit Freigabe).
 * Liefert Land/Region für die Wahl des nationalen Prognosemodells.
 */
export const REVERSE_GEOCODING_BASE_URL: string =
  import.meta.env.VITE_REVERSE_GEOCODING_BASE_URL ??
  'https://api.bigdatacloud.net/data/reverse-geocode-client';

export const AIR_QUALITY_BASE_URL: string =
  import.meta.env.VITE_AIR_QUALITY_BASE_URL ??
  'https://air-quality-api.open-meteo.com/v1/air-quality';

export const RAINVIEWER_MAPS_URL: string =
  import.meta.env.VITE_RAINVIEWER_URL ?? 'https://api.rainviewer.com/public/weather-maps.json';

/** Farbe Basiskarte (OpenFreeMap) und dunkle Variante. */
export const MAP_STYLE_URL: string =
  import.meta.env.VITE_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/liberty';

export const MAP_STYLE_DARK_URL: string =
  import.meta.env.VITE_MAP_STYLE_DARK_URL ?? 'https://tiles.openfreemap.org/styles/dark';

export const BASE_URLS = {
  forecast: FORECAST_BASE_URL,
  ensemble: ENSEMBLE_BASE_URL,
  geocoding: GEOCODING_BASE_URL,
  reverseGeocoding: REVERSE_GEOCODING_BASE_URL,
  airQuality: AIR_QUALITY_BASE_URL,
  rainViewer: RAINVIEWER_MAPS_URL,
  mapStyle: MAP_STYLE_URL,
  mapStyleDark: MAP_STYLE_DARK_URL,
} as const;

/** Koordinaten für Query-URLs mit 4 Nachkommastellen formatieren. */
export function formatCoordinate(value: number): string {
  return value.toFixed(4);
}

function withQuery(base: string, params: Record<string, string>): string {
  const search = new URLSearchParams(params);
  return `${base}?${search.toString()}`;
}

function coordinateParams(latitude: number, longitude: number): Record<string, string> {
  return { latitude: formatCoordinate(latitude), longitude: formatCoordinate(longitude) };
}

export const FORECAST_CURRENT_VARIABLES = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'is_day',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'surface_pressure',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
] as const;

export const FORECAST_HOURLY_VARIABLES = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'dew_point_2m',
  'precipitation_probability',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'weather_code',
  'pressure_msl',
  'cloud_cover',
  'visibility',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'uv_index',
  'is_day',
] as const;

export const FORECAST_MINUTELY_15_VARIABLES = ['precipitation', 'weather_code'] as const;

export const FORECAST_DAILY_VARIABLES = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'sunrise',
  'sunset',
  'daylight_duration',
  'sunshine_duration',
  'uv_index_max',
  'precipitation_sum',
  'rain_sum',
  'showers_sum',
  'snowfall_sum',
  'precipitation_hours',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
] as const;

export const ENSEMBLE_HOURLY_VARIABLES = [
  'temperature_2m',
  'precipitation',
  'wind_gusts_10m',
] as const;

/**
 * Vollständige Forecast-URL mit den Parametern aus PLAN 6.2.
 *
 * `model` ist die Open-Meteo-Modell-ID des lokalen Wetterdienstes
 * (z. B. `icon_seamless` für den DWD). Ohne `model` wählt Open-Meteo
 * per Best Match automatisch ein passendes Modell.
 */
export function buildForecastUrl(
  latitude: number,
  longitude: number,
  model?: string | null,
): string {
  const params: Record<string, string> = {
    ...coordinateParams(latitude, longitude),
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '10',
    forecast_hours: '120',
    forecast_minutely_15: '8',
    current: FORECAST_CURRENT_VARIABLES.join(','),
    hourly: FORECAST_HOURLY_VARIABLES.join(','),
    minutely_15: FORECAST_MINUTELY_15_VARIABLES.join(','),
    daily: FORECAST_DAILY_VARIABLES.join(','),
  };
  if (model) params.models = model;
  return withQuery(FORECAST_BASE_URL, params);
}

export const forecastUrl = buildForecastUrl;

/** Vollständige Ensemble-URL mit den Parametern aus PLAN 6.3. */
export function buildEnsembleUrl(
  latitude: number,
  longitude: number,
  model = 'ecmwf_ifs025',
): string {
  return withQuery(ENSEMBLE_BASE_URL, {
    ...coordinateParams(latitude, longitude),
    timezone: 'auto',
    timeformat: 'unixtime',
    models: model,
    forecast_days: '10',
    hourly: ENSEMBLE_HOURLY_VARIABLES.join(','),
  });
}

export const ensembleUrl = buildEnsembleUrl;

/** Geocoding-URL (`name`, `count=8`, `language=de`, `format=json`). */
export function buildGeocodingUrl(query: string): string {
  return withQuery(GEOCODING_BASE_URL, {
    name: query.trim(),
    count: '8',
    language: 'de',
    format: 'json',
  });
}

export const geocodingUrl = buildGeocodingUrl;

/** Reverse-Geocoding-URL für aktuelle Gerätekoordinaten (Land, Region). */
export function buildReverseGeocodingUrl(latitude: number, longitude: number): string {
  return withQuery(REVERSE_GEOCODING_BASE_URL, {
    ...coordinateParams(latitude, longitude),
    localityLanguage: 'de',
  });
}

/** Luftqualitäts-URL (aktuelle Werte, `forecast_days=2`). */
export function buildAirQualityUrl(latitude: number, longitude: number): string {
  return withQuery(AIR_QUALITY_BASE_URL, {
    ...coordinateParams(latitude, longitude),
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '2',
    current:
      'european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone',
  });
}

export const airQualityUrl = buildAirQualityUrl;

/** Pollen-URL über die Air-Quality-API (aktuelle Werte, `forecast_days=1`). */
export function buildPollenUrl(latitude: number, longitude: number): string {
  return withQuery(AIR_QUALITY_BASE_URL, {
    ...coordinateParams(latitude, longitude),
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '1',
    current: 'alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen',
  });
}

export const pollenUrl = buildPollenUrl;

export interface RainViewerTileOptions {
  color?: number;
  smooth?: number;
  snow?: number;
}

/**
 * RainViewer-Radar-Kachel-Template für MapLibre-Rasterquellen (`{z}/{x}/{y}`).
 * `host` und `path` stammen aus den Metadaten von `weather-maps.json`; nur
 * gelieferte Frames werden angefragt.
 */
export function buildRainViewerTileTemplate(
  host: string,
  path: string,
  options: RainViewerTileOptions = {},
): string {
  const { color = 2, smooth = 1, snow = 1 } = options;
  const base = host.replace(/\/+$/, '');
  const cleanPath = path.replace(/^\/+/, '');
  return `${base}/${cleanPath}/256/{z}/{x}/{y}/${color}/${smooth}_${snow}.png`;
}

/** Konkrete RainViewer-Radar-Kachel-URL für eine einzelne Kachel. */
export function buildRainViewerTileUrl(
  host: string,
  path: string,
  z: number,
  x: number,
  y: number,
  options: RainViewerTileOptions = {},
): string {
  return buildRainViewerTileTemplate(host, path, options)
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y));
}

/** Basiskarten-Stil-URL (OpenFreeMap), abhängig von hell/dunkel. */
export function buildMapStyleUrl(dark = false): string {
  return dark ? MAP_STYLE_DARK_URL : MAP_STYLE_URL;
}

export const mapStyleUrl = buildMapStyleUrl;

/** Metadaten-URL für RainViewer-Radar. */
export function buildRainViewerMapsUrl(): string {
  return RAINVIEWER_MAPS_URL;
}

export const rainViewerMapsUrl = buildRainViewerMapsUrl;
