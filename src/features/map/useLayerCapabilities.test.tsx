import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { wmsCapabilitiesXml } from '../../test/fixtures';
import { server } from '../../test/server';
import { LAYERS } from './layers';
import { useLayerCapabilities } from './useLayerCapabilities';

const isCapabilitiesRequest = ({ request }: { request: Request }): boolean =>
  new URL(request.url).searchParams.get('request') === 'GetCapabilities';

function capabilitiesResponse() {
  return HttpResponse.text(wmsCapabilitiesXml, {
    headers: { 'Content-Type': 'application/xml' },
  });
}

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('useLayerCapabilities', () => {
  it('lädt und parsed Metas für "lage" in Katalogreihenfolge und setzt localStorage', async () => {
    const { result } = renderHook(() => useLayerCapabilities(LAYERS.lage), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.metas).toHaveLength(2));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.metas.map((m) => m.name)).toEqual([
      'dwd:Icon-eu_reg00625_fd_sl_QFF',
      'dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H',
    ]);
    expect(result.current.metas[0].times.length).toBeGreaterThan(0);

    const stored = JSON.parse(localStorage.getItem('wetter.wmscaps.v1:lage') ?? 'null') as {
      fetchedAt: number;
      metas: unknown[];
    } | null;
    expect(stored?.metas).toHaveLength(2);
    expect(typeof stored?.fetchedAt).toBe('number');
    expect(Date.now() - (stored?.fetchedAt ?? 0)).toBeLessThan(1_800_000);
  });

  it('findet Layer auch ohne dwd:-Präfix in den Capabilities (Live-Format)', async () => {
    const unprefixed = wmsCapabilitiesXml.replaceAll('<Name>dwd:', '<Name>');
    server.use(
      http.get(isCapabilitiesRequest, () =>
        HttpResponse.text(unprefixed, { headers: { 'Content-Type': 'application/xml' } }),
      ),
    );
    const { result } = renderHook(() => useLayerCapabilities(LAYERS.lage), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.metas).toHaveLength(2));
    expect(result.current.metas.map((m) => m.name)).toEqual([
      'dwd:Icon-eu_reg00625_fd_sl_QFF',
      'dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H',
    ]);
    expect(result.current.metas[0].times.length).toBeGreaterThan(0);
  });

  it('zweiter Mount innerhalb 30 min löst keinen weiteren Request aus', async () => {
    let requestCount = 0;
    server.use(
      http.get(isCapabilitiesRequest, () => {
        requestCount += 1;
        return capabilitiesResponse();
      }),
    );

    const first = renderHook(() => useLayerCapabilities(LAYERS.lage), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(first.result.current.metas).toHaveLength(2));
    first.unmount();

    const second = renderHook(() => useLayerCapabilities(LAYERS.lage), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(second.result.current.metas).toHaveLength(2));

    expect(requestCount).toBe(1);
  });

  it('HTTP 500 → error und refetch lädt erfolgreich nach', async () => {
    server.use(http.get(isCapabilitiesRequest, () => HttpResponse.text('kaputt', { status: 500 })));

    const { result } = renderHook(() => useLayerCapabilities(LAYERS.lage), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.metas).toEqual([]);

    server.use(http.get(isCapabilitiesRequest, () => capabilitiesResponse()));
    await act(async () => {
      result.current.refetch();
    });
    await waitFor(() => expect(result.current.metas).toHaveLength(2));
    expect(result.current.error).toBeNull();
  });

  it('abgelaufener Cache → neuer Request und frischer Cache-Eintrag', async () => {
    let requestCount = 0;
    server.use(
      http.get(isCapabilitiesRequest, () => {
        requestCount += 1;
        return capabilitiesResponse();
      }),
    );
    localStorage.setItem(
      'wetter.wmscaps.v1:lage',
      JSON.stringify({
        fetchedAt: Date.now() - 31 * 60 * 1000,
        metas: [{ name: 'dwd:Alt', title: 'alt', styles: [], times: [1] }],
      }),
    );

    const { result } = renderHook(() => useLayerCapabilities(LAYERS.lage), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.metas).toHaveLength(2));
    expect(result.current.metas[0].name).toBe('dwd:Icon-eu_reg00625_fd_sl_QFF');
    expect(requestCount).toBeGreaterThanOrEqual(1);

    const stored = JSON.parse(localStorage.getItem('wetter.wmscaps.v1:lage') ?? 'null') as {
      fetchedAt: number;
    } | null;
    expect(Date.now() - (stored?.fetchedAt ?? 0)).toBeLessThan(60_000);
  });
});
