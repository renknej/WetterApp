/**
 * Zentrale API-Endpunkte.
 *
 * Basis-URLs sind per Build-Umgebungsvariablen überschreibbar
 * (`VITE_*_BASE_URL` bzw. `VITE_DWD_*_URL`, `VITE_MAP_STYLE_URL`),
 * ohne dass Feature-Code geändert werden muss. Koordinaten werden
 * in Query-URLs immer mit 4 Nachkommastellen geschrieben.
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

export const DWD_WFS_URL: string =
  import.meta.env.VITE_DWD_WFS_URL ?? 'https://maps.dwd.de/geoserver/ows';

export const DWD_WMS_URL: string =
  import.meta.env.VITE_DWD_WMS_URL ?? 'https://maps.dwd.de/geoserver/dwd/wms';

export const MAP_STYLE_URL: string =
  import.meta.env.VITE_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron';

export const BASE_URLS = {
  forecast: FORECAST_BASE_URL,
  ensemble: ENSEMBLE_BASE_URL,
  geocoding: GEOCODING_BASE_URL,
  reverseGeocoding: REVERSE_GEOCODING_BASE_URL,
  airQuality: AIR_QUALITY_BASE_URL,
  dwdWfs: DWD_WFS_URL,
  dwdWms: DWD_WMS_URL,
  mapStyle: MAP_STYLE_URL,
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

export interface DwdWfsOptions {
  typeName?: string;
  typeNames?: string;
  count?: number;
  startPosition?: number;
  bbox?: string;
  cqlFilter?: string;
}

/** DWD-WFS-URL für Warnungen (`dwd:Warnungen_Gemeinden_vereinigt`, GeoJSON). */
export function buildDwdWfsUrl(options: DwdWfsOptions = {}): string {
  const params: Record<string, string> = {
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    outputFormat: 'application/json',
  };
  if (options.typeNames !== undefined) {
    params.typeNames = options.typeNames;
  } else {
    params.typeName = options.typeName ?? 'dwd:Warnungen_Gemeinden_vereinigt';
  }
  if (options.count !== undefined) params.count = String(options.count);
  if (options.startPosition !== undefined) params.startPosition = String(options.startPosition);
  if (options.bbox !== undefined) params.bbox = options.bbox;
  if (options.cqlFilter !== undefined) params.CQL_FILTER = options.cqlFilter;
  return withQuery(DWD_WFS_URL, params);
}

export const buildDwdWarningsUrl = buildDwdWfsUrl;
export const dwdWfsUrl = buildDwdWfsUrl;

export interface DwdWmsGetMapOptions {
  layer: string;
  bbox: string;
  width?: number;
  height?: number;
  crs?: string;
  format?: string;
  time?: string;
}

/** DWD-WMS-`GetMap`-URL. */
export function buildDwdWmsGetMapUrl(options: DwdWmsGetMapOptions): string {
  const params: Record<string, string> = {
    service: 'WMS',
    version: '1.3.0',
    request: 'GetMap',
    layers: options.layer,
    bbox: options.bbox,
    width: String(options.width ?? 512),
    height: String(options.height ?? 512),
    crs: options.crs ?? 'EPSG:3857',
    format: options.format ?? 'image/png',
  };
  if (options.time !== undefined) params.time = options.time;
  return withQuery(DWD_WMS_URL, params);
}

export const buildWmsGetMapUrl = buildDwdWmsGetMapUrl;
export const dwdWmsGetMapUrl = buildDwdWmsGetMapUrl;

/** DWD-WMS-`GetCapabilities`-URL. */
export function buildDwdWmsGetCapabilitiesUrl(): string {
  return withQuery(DWD_WMS_URL, {
    service: 'WMS',
    version: '1.3.0',
    request: 'GetCapabilities',
  });
}

export const buildWmsGetCapabilitiesUrl = buildDwdWmsGetCapabilitiesUrl;
export const dwdWmsGetCapabilitiesUrl = buildDwdWmsGetCapabilitiesUrl;

/** Basiskarten-Stil-URL (OpenFreeMap). */
export function buildMapStyleUrl(): string {
  return MAP_STYLE_URL;
}

export const mapStyleUrl = buildMapStyleUrl;
