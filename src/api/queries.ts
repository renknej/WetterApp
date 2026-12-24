import { QueryClient, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect } from 'react';
import type {
  AirQualityData,
  DwdWarningsResult,
  ForecastData,
  GeoResult,
  Place,
  PollenData,
} from '../domain/types';
import { fetchAirQuality, fetchPollen } from './airQuality';
import { readCache, writeCache, type CacheKind } from './cache';
import { fetchDwdWarnings } from './dwdWarnings';
import { fetchEnsemble, type EnsembleData } from './ensemble';
import { searchPlaces } from './geocoding';
import { DataFormatError, HttpError, NetworkError } from './http';
import { fetchForecast } from './openMeteo';
import { isInEurope, isInGermany } from './regions';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Rundet eine Koordinate auf 4 Nachkommastellen (ca. 11 m) für stabile Query-Keys. */
export function roundCoord(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export const queryKeys = {
  forecast: (latitude: number, longitude: number): QueryKey => [
    'forecast',
    roundCoord(latitude),
    roundCoord(longitude),
  ],
  ensemble: (latitude: number, longitude: number): QueryKey => [
    'ensemble',
    roundCoord(latitude),
    roundCoord(longitude),
  ],
  air: (latitude: number, longitude: number): QueryKey => [
    'air',
    roundCoord(latitude),
    roundCoord(longitude),
  ],
  pollen: (latitude: number, longitude: number): QueryKey => [
    'pollen',
    roundCoord(latitude),
    roundCoord(longitude),
  ],
  alerts: (latitude: number, longitude: number): QueryKey => [
    'alerts',
    roundCoord(latitude),
    roundCoord(longitude),
  ],
  geocode: (query: string): QueryKey => ['geocode', query],
  wmsCaps: (name: string): QueryKey => ['wms-caps', name],
};

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name: unknown }).name === 'AbortError'
  );
}

/**
 * Wiederholungs-Logik: Abbruch-, Format- und HTTP-4xx-Fehler (außer 429)
 * werden nicht wiederholt; Netzwerkfehler (inkl. Timeout) und HTTP 429/5xx
 * werden maximal zweimal wiederholt (`failureCount < 2`).
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isAbortError(error)) return false;
  if (error instanceof DataFormatError) return false;
  if (error instanceof HttpError) {
    if (error.status === 429 || error.status >= 500) return failureCount < 2;
    return false;
  }
  if (error instanceof NetworkError) return failureCount < 2;
  return false;
}

/** Exponentielle Verzögerung mit Cap und Jitter: `min(1000 * 2^n, 8000) * (0.75 + rnd*0.5)`. */
export function retryDelay(attemptIndex: number): number {
  return Math.min(1000 * 2 ** attemptIndex, 8000) * (0.75 + Math.random() * 0.5);
}

/** Query-Client mit den projekteigenen Standardwerten (stale 10 min, gc 24 h). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10 * MINUTE_MS,
        gcTime: 24 * HOUR_MS,
        retry: shouldRetry,
        retryDelay,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function extractTimezone(data: unknown): string | undefined {
  if (typeof data === 'object' && data !== null && 'timezone' in data) {
    const timezone = (data as { timezone: unknown }).timezone;
    if (typeof timezone === 'string') return timezone;
  }
  return undefined;
}

export interface UseCachedQueryOptions<T> {
  key: QueryKey;
  kind: CacheKind;
  placeId: string;
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
  refetchInterval?: number | false;
  /** Erhält das `signal` von TanStack Query und reicht es an den Client weiter. */
  queryFn: (signal: AbortSignal) => Promise<T>;
}

/**
 * Query mit IndexedDB-Hydrierung: Beim Mount/Key-Wechsel wird ein vorhandener
 * persistierter Stand in den Query-Cache geschrieben (sofern kein Neuerer
 * vorhanden ist); nach erfolgreichem Abruf wird in den Cache gespeichert.
 */
export function useCachedQuery<T>(options: UseCachedQueryOptions<T>) {
  const { key, kind, placeId, enabled, staleTime, gcTime, refetchInterval, queryFn } = options;
  const queryClient = useQueryClient();
  const keyString = JSON.stringify(key);

  useEffect(() => {
    if (enabled === false || !placeId) return;
    let cancelled = false;
    void readCache<T>(placeId, kind)
      .then((envelope) => {
        if (cancelled || !envelope) return;
        const existing = queryClient.getQueryState(key);
        if (existing?.dataUpdatedAt && existing.dataUpdatedAt > envelope.fetchedAt) return;
        queryClient.setQueryData(key, envelope.data, { updatedAt: envelope.fetchedAt });
      })
      .catch(() => {
        // Cache-Fehler sind nicht fatal: Die Query läuft weiter.
      });
    return () => {
      cancelled = true;
    };
    // `key` wird über `keyString` abgebildet, damit ein neues Array pro Render
    // die Hydrierung nicht endlos auslöst.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyString, kind, placeId, enabled, queryClient]);

  return useQuery<T>({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const data = await queryFn(signal);
      const timezone = extractTimezone(data);
      try {
        await writeCache(placeId, kind, data, timezone !== undefined ? { timezone } : undefined);
      } catch {
        // writeCache wirft nicht; defensive Absicherung, Daten bleiben nutzbar.
      }
      return data;
    },
    enabled,
    staleTime,
    gcTime,
    refetchInterval,
  });
}

export type PlaceRef = Pick<Place, 'id' | 'latitude' | 'longitude' | 'countryCode'>;

export interface CachedQueryOptions {
  enabled?: boolean;
}

export function useForecast(place: PlaceRef, options?: CachedQueryOptions) {
  return useCachedQuery<ForecastData>({
    key: queryKeys.forecast(place.latitude, place.longitude),
    kind: 'forecast',
    placeId: place.id,
    enabled: options?.enabled,
    staleTime: 10 * MINUTE_MS,
    refetchInterval: 10 * MINUTE_MS,
    queryFn: (signal) =>
      fetchForecast(place.latitude, place.longitude, signal, place.countryCode),
  });
}

export function useEnsemble(place: PlaceRef, options?: CachedQueryOptions) {
  return useCachedQuery<EnsembleData>({
    key: queryKeys.ensemble(place.latitude, place.longitude),
    kind: 'ensemble',
    placeId: place.id,
    enabled: options?.enabled,
    staleTime: 6 * HOUR_MS,
    gcTime: 24 * HOUR_MS,
    queryFn: (signal) => fetchEnsemble(place.latitude, place.longitude, signal),
  });
}

export function useAirQuality(place: PlaceRef, options?: CachedQueryOptions) {
  return useCachedQuery<AirQualityData>({
    key: queryKeys.air(place.latitude, place.longitude),
    kind: 'air',
    placeId: place.id,
    enabled: options?.enabled,
    staleTime: 3 * HOUR_MS,
    queryFn: (signal) => fetchAirQuality(place.latitude, place.longitude, signal),
  });
}

export function usePollen(place: PlaceRef, options?: CachedQueryOptions) {
  return useCachedQuery<PollenData | null>({
    key: queryKeys.pollen(place.latitude, place.longitude),
    kind: 'pollen',
    placeId: place.id,
    enabled: options?.enabled !== false && isInEurope(place.latitude, place.longitude),
    staleTime: 3 * HOUR_MS,
    queryFn: (signal) => fetchPollen(place.latitude, place.longitude, signal),
  });
}

export function useDwdWarnings(place: PlaceRef, options?: CachedQueryOptions) {
  return useCachedQuery<DwdWarningsResult>({
    key: queryKeys.alerts(place.latitude, place.longitude),
    kind: 'alerts',
    placeId: place.id,
    enabled: options?.enabled !== false && isInGermany(place.latitude, place.longitude),
    staleTime: 5 * MINUTE_MS,
    queryFn: (signal) => fetchDwdWarnings(place.latitude, place.longitude, signal),
  });
}

export function useGeocode(query: string) {
  const trimmed = query.trim();
  return useQuery<GeoResult[]>({
    queryKey: queryKeys.geocode(trimmed),
    queryFn: ({ signal }) => searchPlaces(trimmed, signal),
    enabled: trimmed.length >= 2,
    staleTime: 5 * MINUTE_MS,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
