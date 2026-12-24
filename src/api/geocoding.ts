import type { GeoResult } from '../domain/types';
import { buildGeocodingUrl, buildReverseGeocodingUrl } from './endpoints';
import { fetchJson } from './http';
import {
  geocodingResponseSchema,
  reverseGeocodingResponseSchema,
  type GeocodingResult,
} from './schemas';

function toGeoResult(result: GeocodingResult): GeoResult {
  return {
    id: result.id !== undefined ? String(result.id) : undefined,
    name: result.name,
    admin1: result.admin1,
    country: result.country,
    countryCode: result.country_code,
    latitude: result.latitude,
    longitude: result.longitude,
    elevation: result.elevation,
    timezone: result.timezone,
    population: result.population,
  };
}

/** Ortssuche (`name`, `count=8`, `language=de`, `format=json`); fehlende `results` → `[]`. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const response = await fetchJson(buildGeocodingUrl(query), geocodingResponseSchema, { signal });
  return (response.results ?? []).map(toGeoResult);
}

export interface ReverseGeocodeResult {
  admin1?: string;
  country?: string;
  countryCode: string;
}

/**
 * Ermittelt Land und Region zu aktuellen Gerätekoordinaten (nur für
 * „Mein Standort“). Kurzer Timeout (4 s), Aufrufer behandeln Fehler als
 * optionalen Zusatz und fallen auf Open-Meteo Best Match zurück.
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<ReverseGeocodeResult | null> {
  const response = await fetchJson(
    buildReverseGeocodingUrl(latitude, longitude),
    reverseGeocodingResponseSchema,
    { signal, timeoutMs: 4_000 },
  );
  const countryCode = response.countryCode?.trim().toUpperCase();
  if (!countryCode) return null;
  const admin1 = response.principalSubdivision?.trim();
  const country = response.countryName?.trim();
  return {
    ...(admin1 ? { admin1 } : {}),
    ...(country ? { country } : {}),
    countryCode,
  };
}
