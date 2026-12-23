import type { GeoResult } from '../domain/types';
import { buildGeocodingUrl } from './endpoints';
import { fetchJson } from './http';
import { geocodingResponseSchema, type GeocodingResult } from './schemas';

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
