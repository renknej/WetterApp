import type {
  CurrentWeather,
  DailyPoint,
  ForecastData,
  HourlyPoint,
  MinutelyPoint,
} from '../domain/types';
import { buildForecastUrl } from './endpoints';
import { resolveForecastModel } from './forecastModels';
import { fetchJson } from './http';
import { forecastResponseSchema, type ForecastResponse } from './schemas';

/** Wert eines Parallel-Arrays an Index `index`; fehlende Werte bleiben `null`. */
function at(values: readonly (number | null)[], index: number): number | null {
  return values[index] ?? null;
}

function normalizeCurrent(current: ForecastResponse['current']): CurrentWeather {
  return {
    time: current.time,
    temperatureC: current.temperature_2m,
    relativeHumidity: current.relative_humidity_2m,
    apparentTemperatureC: current.apparent_temperature,
    isDay: current.is_day === 1,
    precipitationMm: current.precipitation,
    rainMm: current.rain,
    showersMm: current.showers,
    snowfallCm: current.snowfall,
    weatherCode: current.weather_code,
    cloudCover: current.cloud_cover,
    pressureMsl: current.pressure_msl,
    surfacePressure: current.surface_pressure,
    windSpeedKmh: current.wind_speed_10m,
    windDirectionDeg: current.wind_direction_10m,
    windGustsKmh: current.wind_gusts_10m,
  };
}

function normalizeHourly(hourly: ForecastResponse['hourly']): HourlyPoint[] {
  return hourly.time.map((time, index) => ({
    time,
    temperatureC: at(hourly.temperature_2m, index),
    apparentTemperatureC: at(hourly.apparent_temperature, index),
    relativeHumidity: at(hourly.relative_humidity_2m, index),
    dewPointC: at(hourly.dew_point_2m, index),
    precipitationProbability: at(hourly.precipitation_probability, index),
    precipitationMm: at(hourly.precipitation, index),
    rainMm: at(hourly.rain, index),
    showersMm: at(hourly.showers, index),
    snowfallCm: at(hourly.snowfall, index),
    weatherCode: at(hourly.weather_code, index),
    pressureMsl: at(hourly.pressure_msl, index),
    cloudCover: at(hourly.cloud_cover, index),
    visibilityM: at(hourly.visibility, index),
    windSpeedKmh: at(hourly.wind_speed_10m, index),
    windDirectionDeg: at(hourly.wind_direction_10m, index),
    windGustsKmh: at(hourly.wind_gusts_10m, index),
    uvIndex: at(hourly.uv_index, index),
    isDay: at(hourly.is_day, index) === 1,
  }));
}

function normalizeMinutely15(minutely: ForecastResponse['minutely_15']): MinutelyPoint[] {
  return minutely.time.map((time, index) => ({
    time,
    precipitationMm: at(minutely.precipitation, index),
    weatherCode: at(minutely.weather_code, index),
  }));
}

function normalizeDaily(daily: ForecastResponse['daily']): DailyPoint[] {
  return daily.time.map((time, index) => ({
    time,
    weatherCode: at(daily.weather_code, index),
    temperatureMaxC: at(daily.temperature_2m_max, index),
    temperatureMinC: at(daily.temperature_2m_min, index),
    apparentTemperatureMaxC: at(daily.apparent_temperature_max, index),
    apparentTemperatureMinC: at(daily.apparent_temperature_min, index),
    sunrise: at(daily.sunrise, index),
    sunset: at(daily.sunset, index),
    daylightDurationSec: at(daily.daylight_duration, index),
    sunshineDurationSec: at(daily.sunshine_duration, index),
    uvIndexMax: at(daily.uv_index_max, index),
    precipitationSumMm: at(daily.precipitation_sum, index),
    rainSumMm: at(daily.rain_sum, index),
    showersSumMm: at(daily.showers_sum, index),
    snowfallSumCm: at(daily.snowfall_sum, index),
    precipitationHours: at(daily.precipitation_hours, index),
    precipitationProbabilityMax: at(daily.precipitation_probability_max, index),
    windSpeedMaxKmh: at(daily.wind_speed_10m_max, index),
    windGustsMaxKmh: at(daily.wind_gusts_10m_max, index),
    windDirectionDominantDeg: at(daily.wind_direction_10m_dominant, index),
  }));
}

/**
 * Lädt die Forecast-Antwort (Parameter exakt wie in PLAN 6.2, Timeout 15 s)
 * und normalisiert sie in `ForecastData` mit Epoch-Sekunden und metrischen
 * Werten. `countryCode` (ISO 3166-1 alpha-2 des Orts) bestimmt das lokale
 * nationale Wettermodell; ohne Zuordnung greift Open-Meteo Best Match.
 * `hourly`/`minutely15`/`daily` sind Arrays von Objekten je Zeitschritt in
 * der Reihenfolge von `time`; fehlende Werte sind `null`.
 */
export async function fetchForecast(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
  countryCode?: string,
): Promise<ForecastData> {
  const model = resolveForecastModel(countryCode);
  const response = await fetchJson(
    buildForecastUrl(latitude, longitude, model.id),
    forecastResponseSchema,
    {
      signal,
      timeoutMs: 15_000,
    },
  );
  return {
    latitude: response.latitude,
    longitude: response.longitude,
    timezone: response.timezone,
    utcOffsetSeconds: response.utc_offset_seconds,
    current: normalizeCurrent(response.current),
    hourly: normalizeHourly(response.hourly),
    minutely15: normalizeMinutely15(response.minutely_15),
    daily: normalizeDaily(response.daily),
  };
}
