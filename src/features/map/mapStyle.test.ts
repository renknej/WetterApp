import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBasemapStyle } from './mapStyle';

const sampleStyle = () => ({
  version: 8,
  name: 'Liberty',
  sources: { osm: { type: 'vector', url: 'https://example.invalid/tiles.json' } },
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eeeeee' } }],
});

describe('fetchBasemapStyle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lädt den farbigen Style unverändert', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => sampleStyle(),
      })),
    );
    const result = await fetchBasemapStyle(false);
    expect(result).toEqual(sampleStyle());
  });

  it('ruft für dark die dunkle Style-URL ab', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => sampleStyle(),
    }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchBasemapStyle(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://tiles.openfreemap.org/styles/dark',
      expect.anything(),
    );
  });

  it('ruft für hell die liberty-Style-URL ab', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => sampleStyle(),
    }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchBasemapStyle(false);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://tiles.openfreemap.org/styles/liberty',
      expect.anything(),
    );
  });

  it('fällt bei Netzwerkfehler auf den hellen Fallback zurück', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    );
    const result = await fetchBasemapStyle(false);
    expect(result.sources).toEqual({});
    expect(result.layers).toHaveLength(1);
    expect(result.layers[0]?.paint).toMatchObject({ 'background-color': '#f3f0e8' });
  });

  it('fällt bei HTTP-Fehler auf den dunklen Fallback zurück', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );
    const result = await fetchBasemapStyle(true);
    expect(result.layers[0]?.paint).toMatchObject({ 'background-color': '#11110f' });
  });

  it('fällt bei ungültigem JSON auf den Fallback zurück', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, status: 200, json: async () => 'kein Objekt' })),
    );
    const result = await fetchBasemapStyle(false);
    expect(result.layers).toHaveLength(1);
  });
});
