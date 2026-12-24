import { z } from 'zod';

/**
 * Zod-Schemas für die Open-Meteo-Antworten.
 *
 * Tolerant gegenüber zusätzlichen Feldern (`.passthrough()`), Pflichtfelder
 * sind streng. Zeitstempel sind Epoch-Sekunden (`timeformat=unixtime`),
 * alle Werte metrisch.
 */

const nullableNumber = z.number().nullable();
const nullableNumberArray = z.array(z.number().nullable());

const currentSchema = z
  .object({
    time: z.number(),
    temperature_2m: nullableNumber,
    relative_humidity_2m: nullableNumber,
    apparent_temperature: nullableNumber,
    is_day: z.number(),
    precipitation: nullableNumber,
    rain: nullableNumber,
    showers: nullableNumber,
    snowfall: nullableNumber,
    weather_code: nullableNumber,
    cloud_cover: nullableNumber,
    pressure_msl: nullableNumber,
    surface_pressure: nullableNumber,
    wind_speed_10m: nullableNumber,
    wind_direction_10m: nullableNumber,
    wind_gusts_10m: nullableNumber,
  })
  .passthrough();

const hourlySchema = z
  .object({
    time: z.array(z.number()),
    temperature_2m: nullableNumberArray,
    apparent_temperature: nullableNumberArray,
    relative_humidity_2m: nullableNumberArray,
    dew_point_2m: nullableNumberArray,
    precipitation_probability: nullableNumberArray,
    precipitation: nullableNumberArray,
    rain: nullableNumberArray,
    showers: nullableNumberArray,
    snowfall: nullableNumberArray,
    weather_code: nullableNumberArray,
    pressure_msl: nullableNumberArray,
    cloud_cover: nullableNumberArray,
    visibility: nullableNumberArray,
    wind_speed_10m: nullableNumberArray,
    wind_direction_10m: nullableNumberArray,
    wind_gusts_10m: nullableNumberArray,
    uv_index: nullableNumberArray,
    is_day: nullableNumberArray,
  })
  .passthrough();

const minutely15Schema = z
  .object({
    time: z.array(z.number()),
    precipitation: nullableNumberArray,
    weather_code: nullableNumberArray,
  })
  .passthrough();

const dailySchema = z
  .object({
    time: z.array(z.number()),
    weather_code: nullableNumberArray,
    temperature_2m_max: nullableNumberArray,
    temperature_2m_min: nullableNumberArray,
    apparent_temperature_max: nullableNumberArray,
    apparent_temperature_min: nullableNumberArray,
    sunrise: nullableNumberArray,
    sunset: nullableNumberArray,
    daylight_duration: nullableNumberArray,
    sunshine_duration: nullableNumberArray,
    uv_index_max: nullableNumberArray,
    precipitation_sum: nullableNumberArray,
    rain_sum: nullableNumberArray,
    showers_sum: nullableNumberArray,
    snowfall_sum: nullableNumberArray,
    precipitation_hours: nullableNumberArray,
    precipitation_probability_max: nullableNumberArray,
    wind_speed_10m_max: nullableNumberArray,
    wind_gusts_10m_max: nullableNumberArray,
    wind_direction_10m_dominant: nullableNumberArray,
  })
  .passthrough();

export const forecastResponseSchema = z
  .object({
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string(),
    utc_offset_seconds: z.number(),
    current: currentSchema,
    hourly: hourlySchema,
    minutely_15: minutely15Schema,
    daily: dailySchema,
  })
  .passthrough();

export type ForecastResponse = z.infer<typeof forecastResponseSchema>;

export const ensembleResponseSchema = z
  .object({
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string(),
    utc_offset_seconds: z.number(),
    hourly: z.record(z.string(), nullableNumberArray),
  })
  .passthrough();

export type EnsembleResponse = z.infer<typeof ensembleResponseSchema>;

export const geocodingResultSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    admin1: z.string().optional(),
    country: z.string().optional(),
    country_code: z.string().optional(),
    timezone: z.string().optional(),
    population: z.number().optional(),
    elevation: z.number().optional(),
  })
  .passthrough();

export const geocodingResponseSchema = z
  .object({
    results: z.array(geocodingResultSchema).optional(),
  })
  .passthrough();

export type GeocodingResult = z.infer<typeof geocodingResultSchema>;
export type GeocodingResponse = z.infer<typeof geocodingResponseSchema>;

export const reverseGeocodingResponseSchema = z
  .object({
    countryCode: z.string().optional(),
    countryName: z.string().optional(),
    principalSubdivision: z.string().optional(),
  })
  .passthrough();

export type ReverseGeocodingResponse = z.infer<typeof reverseGeocodingResponseSchema>;

const airQualityCurrentSchema = z
  .object({
    time: z.number(),
    european_aqi: nullableNumber.optional(),
    us_aqi: nullableNumber.optional(),
    pm10: nullableNumber.optional(),
    pm2_5: nullableNumber.optional(),
    carbon_monoxide: nullableNumber.optional(),
    nitrogen_dioxide: nullableNumber.optional(),
    sulphur_dioxide: nullableNumber.optional(),
    ozone: nullableNumber.optional(),
  })
  .passthrough();

export const airQualityResponseSchema = z
  .object({
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string(),
    utc_offset_seconds: z.number(),
    current: airQualityCurrentSchema,
  })
  .passthrough();

export type AirQualityResponse = z.infer<typeof airQualityResponseSchema>;

const pollenCurrentSchema = z
  .object({
    time: z.number(),
    alder_pollen: nullableNumber.optional(),
    birch_pollen: nullableNumber.optional(),
    grass_pollen: nullableNumber.optional(),
    mugwort_pollen: nullableNumber.optional(),
    olive_pollen: nullableNumber.optional(),
    ragweed_pollen: nullableNumber.optional(),
  })
  .passthrough();

export const pollenResponseSchema = z
  .object({
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string(),
    utc_offset_seconds: z.number(),
    current: pollenCurrentSchema,
  })
  .passthrough();

export type PollenResponse = z.infer<typeof pollenResponseSchema>;

const rainViewerFrameSchema = z
  .object({
    time: z.number(),
    path: z.string(),
  })
  .passthrough();

export const rainViewerMapsSchema = z
  .object({
    version: z.string().optional(),
    generated: z.number().optional(),
    host: z.string(),
    radar: z
      .object({
        past: z.array(rainViewerFrameSchema).default([]),
        nowcast: z.array(rainViewerFrameSchema).default([]),
      })
      .passthrough(),
  })
  .passthrough();

export type RainViewerMapsResponse = z.infer<typeof rainViewerMapsSchema>;

// Aliase für Kompatibilität mit dem Schritt-Auftrag.
export const ForecastSchema = forecastResponseSchema;
export const EnsembleSchema = ensembleResponseSchema;
export const GeocodingSchema = geocodingResponseSchema;
export const AirQualitySchema = airQualityResponseSchema;
export const PollenSchema = pollenResponseSchema;
export const RainViewerSchema = rainViewerMapsSchema;
