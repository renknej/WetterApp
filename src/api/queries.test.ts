import 'fake-indexeddb/auto';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCache, writeCache } from './cache';
import { DataFormatError, HttpError, NetworkError, TimeoutError } from './http';
import {
  createQueryClient,
  queryKeys,
  retryDelay,
  roundCoord,
  shouldRetry,
  useCachedQuery,
} from './queries';

function abortError(): Error {
  const error = new Error('aborted');
  error.name = 'AbortError';
  return error;
}

function deleteDatabase(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase('wetter-cache');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

describe('roundCoord', () => {
  it('rundet auf 4 Nachkommastellen', () => {
    expect(roundCoord(52.520008)).toBe(52.52);
    expect(roundCoord(13.405123)).toBe(13.4051);
    expect(roundCoord(52.12345)).toBe(52.1235);
    expect(roundCoord(-0.123456)).toBe(-0.1235);
  });

  it('lässt ganze Zahlen und kurze Dezimalstellen unverändert', () => {
    expect(roundCoord(52)).toBe(52);
    expect(roundCoord(13.4)).toBe(13.4);
    expect(roundCoord(0)).toBe(0);
  });
});

describe('queryKeys', () => {
  it('baut Orts-Keys mit gerundeten Koordinaten', () => {
    expect(queryKeys.forecast(52.520008, 13.405123)).toEqual(['forecast', 52.52, 13.4051]);
    expect(queryKeys.ensemble(52.52, 13.405)).toEqual(['ensemble', 52.52, 13.405]);
    expect(queryKeys.air(52.52, 13.405)).toEqual(['air', 52.52, 13.405]);
    expect(queryKeys.pollen(52.52, 13.405)).toEqual(['pollen', 52.52, 13.405]);
    expect(queryKeys.alerts(52.52, 13.405)).toEqual(['alerts', 52.52, 13.405]);
  });

  it('baut geocode- und wms-caps-Keys', () => {
    expect(queryKeys.geocode('Berlin')).toEqual(['geocode', 'Berlin']);
    expect(queryKeys.wmsCaps('dwd:Warnungen')).toEqual(['wms-caps', 'dwd:Warnungen']);
  });
});

describe('shouldRetry', () => {
  it('lehnt AbortError, DataFormatError und HTTP 4xx außer 429 ab', () => {
    for (const failureCount of [0, 1, 2]) {
      expect(shouldRetry(failureCount, abortError())).toBe(false);
      expect(shouldRetry(failureCount, new DataFormatError('kaputt'))).toBe(false);
      expect(shouldRetry(failureCount, new HttpError(400, 'https://x'))).toBe(false);
      expect(shouldRetry(failureCount, new HttpError(404, 'https://x'))).toBe(false);
      expect(shouldRetry(failureCount, new HttpError(499, 'https://x'))).toBe(false);
    }
  });

  it('wiederholt Netzwerkfehler und HTTP 429/5xx nur bei failureCount < 2', () => {
    const retryable: unknown[] = [
      new NetworkError('offline'),
      new TimeoutError('https://x', 15_000),
      new HttpError(429, 'https://x'),
      new HttpError(500, 'https://x'),
      new HttpError(503, 'https://x'),
    ];
    for (const error of retryable) {
      expect(shouldRetry(0, error)).toBe(true);
      expect(shouldRetry(1, error)).toBe(true);
      expect(shouldRetry(2, error)).toBe(false);
      expect(shouldRetry(3, error)).toBe(false);
    }
  });

  it('lehnt unbekannte Fehler ab', () => {
    expect(shouldRetry(0, new Error('sonstiges'))).toBe(false);
    expect(shouldRetry(0, 'string')).toBe(false);
    expect(shouldRetry(0, undefined)).toBe(false);
  });
});

describe('retryDelay', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('wächst exponentiell und wird bei 8000 ms gekappt (Jitter-Faktor 0.75)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(retryDelay(0)).toBe(750);
    expect(retryDelay(1)).toBe(1500);
    expect(retryDelay(2)).toBe(3000);
    expect(retryDelay(3)).toBe(6000);
    expect(retryDelay(4)).toBe(6000);
    expect(retryDelay(10)).toBe(6000);
  });

  it('wendet den Jitter-Faktor an (Math.random = 0.5 → Faktor 1)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(retryDelay(0)).toBe(1000);
    expect(retryDelay(3)).toBe(8000);
  });

  it('wendet den Jitter-Faktor an (Math.random = 1 → Faktor 1.25)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1);
    expect(retryDelay(0)).toBe(1250);
    expect(retryDelay(4)).toBe(10_000);
  });
});

describe('createQueryClient', () => {
  it('setzt die projekteigenen Defaults', () => {
    const client = createQueryClient();
    const defaults = client.getDefaultOptions();
    expect(defaults.queries?.staleTime).toBe(10 * 60 * 1000);
    expect(defaults.queries?.gcTime).toBe(24 * 60 * 60 * 1000);
    expect(defaults.queries?.retry).toBe(shouldRetry);
    expect(defaults.queries?.retryDelay).toBe(retryDelay);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(true);
    expect(defaults.queries?.refetchOnReconnect).toBe(true);
    expect(defaults.mutations?.retry).toBe(false);
  });

  it('erzeugt jeweils eine neue Instanz', () => {
    expect(createQueryClient()).not.toBe(createQueryClient());
  });
});

describe('useCachedQuery Hydrierung', () => {
  beforeEach(async () => {
    await deleteDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function wrapper(client: QueryClient) {
    return function Wrapper({ children }: { children: ReactNode }) {
      return createElement(QueryClientProvider, { client }, children);
    };
  }

  it('zeigt persistierte Daten, wenn der Abruf fehlschlägt', async () => {
    await writeCache('place-1', 'forecast', 'cached-forecast');
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(
      () =>
        useCachedQuery<string>({
          key: queryKeys.forecast(52.52, 13.405),
          kind: 'forecast',
          placeId: 'place-1',
          queryFn: () => Promise.reject(new NetworkError('offline')),
        }),
      { wrapper: wrapper(client) },
    );
    // Hydrierung läuft nach dem Abruf und stellt die Daten wieder her;
    // entscheidend ist, dass der persistierte Stand sichtbar bleibt.
    await waitFor(() => expect(result.current.data).toBe('cached-forecast'));
  });

  it('überschreibt neuere Query-Daten nicht mit älterem Cache', async () => {
    await writeCache('place-1', 'forecast', 'cached-forecast');
    const envelope = await readCache('place-1', 'forecast');
    const key = queryKeys.forecast(52.52, 13.405);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(key, 'newer', {
      updatedAt: (envelope?.fetchedAt ?? 0) + 1000,
    });
    const { result } = renderHook(
      () =>
        useCachedQuery<string>({
          key,
          kind: 'forecast',
          placeId: 'place-1',
          staleTime: -1,
          queryFn: () => Promise.reject(new NetworkError('offline')),
        }),
      { wrapper: wrapper(client) },
    );
    // Hydrierung muss den neueren Stand nicht überschreiben (kurz warten,
    // bis die async Cache-Lektüre durch ist).
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(result.current.data).toBe('newer');
  });
});
