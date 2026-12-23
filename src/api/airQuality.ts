import type { AirQualityData, PollenData } from '../domain/types';
import { buildAirQualityUrl, buildPollenUrl } from './endpoints';
import { fetchJson, HttpError } from './http';
import { isInEurope } from './regions';
import {
  airQualityResponseSchema,
  pollenResponseSchema,
  type AirQualityResponse,
  type PollenResponse,
} from './schemas';

/** EU-AQI-Kategorie nach den offiziellen Bereichen. */
export function europeanAqiCategory(aqi: number | null): string {
  if (aqi === null || !Number.isFinite(aqi) || aqi < 0) {
    return 'nicht verfügbar';
  }
  if (aqi <= 20) {
    return 'gut';
  }
  if (aqi <= 40) {
    return 'befriedigend';
  }
  if (aqi <= 60) {
    return 'mäßig';
  }
  if (aqi <= 80) {
    return 'schlecht';
  }
  if (aqi <= 100) {
    return 'sehr schlecht';
  }
  return 'extrem schlecht';
}

/** Pollen-Intensitätsstufe. */
export function pollenLevel(value: number | null): 'niedrig' | 'mittel' | 'hoch' | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  if (value < 10) {
    return 'niedrig';
  }
  if (value < 50) {
    return 'mittel';
  }
  return 'hoch';
}

function normalizeAirQuality(response: AirQualityResponse): AirQualityData {
  const current = response.current;
  return {
    time: current.time,
    european_aqi: current.european_aqi ?? null,
    us_aqi: current.us_aqi ?? null,
    pm10: current.pm10 ?? null,
    pm2_5: current.pm2_5 ?? null,
    carbon_monoxide: current.carbon_monoxide ?? null,
    nitrogen_dioxide: current.nitrogen_dioxide ?? null,
    sulphur_dioxide: current.sulphur_dioxide ?? null,
    ozone: current.ozone ?? null,
  };
}

function normalizePollen(response: PollenResponse): PollenData {
  const current = response.current;
  return {
    time: current.time,
    alder_pollen: current.alder_pollen ?? null,
    birch_pollen: current.birch_pollen ?? null,
    grass_pollen: current.grass_pollen ?? null,
    mugwort_pollen: current.mugwort_pollen ?? null,
    olive_pollen: current.olive_pollen ?? null,
    ragweed_pollen: current.ragweed_pollen ?? null,
  };
}

/** Luftqualität (`forecast_days=2`, Timeout 15 s) als aktuelle Werte. */
export async function fetchAirQuality(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<AirQualityData> {
  const response = await fetchJson(
    buildAirQualityUrl(latitude, longitude),
    airQualityResponseSchema,
    {
      signal,
      timeoutMs: 15_000,
    },
  );
  return normalizeAirQuality(response);
}

/**
 * Pollen (`forecast_days=1`, Timeout 15 s) — nur in Europa. Außerhalb
 * Europas, bei HTTP 400 oder wenn alle Pollenwerte `null` sind, wird
 * `null` zurückgegeben; andere Fehler werden geworfen.
 */
export async function fetchPollen(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<PollenData | null> {
  if (!isInEurope(latitude, longitude)) {
    return null;
  }

  let response: PollenResponse;
  try {
    response = await fetchJson(buildPollenUrl(latitude, longitude), pollenResponseSchema, {
      signal,
      timeoutMs: 15_000,
    });
  } catch (error) {
    if (error instanceof HttpError && error.status === 400) {
      return null;
    }
    throw error;
  }

  const data = normalizePollen(response);
  const values = [
    data.alder_pollen,
    data.birch_pollen,
    data.grass_pollen,
    data.mugwort_pollen,
    data.olive_pollen,
    data.ragweed_pollen,
  ];
  if (values.every((value) => value === null)) {
    return null;
  }
  return data;
}
