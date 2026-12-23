import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBasemapStyle, recolorStyle } from './mapStyle';

const sampleStyle = () => ({
  version: 8,
  name: 'Positron',
  sources: { osm: { type: 'vector', url: 'https://example.invalid/tiles.json' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#eeeeee' } },
    {
      id: 'water',
      type: 'fill',
      source: 'osm',
      'source-layer': 'water',
      paint: { 'fill-color': '#aad3df' },
    },
    {
      id: 'land',
      type: 'fill',
      source: 'osm',
      'source-layer': 'landcover',
      paint: { 'fill-color': '#e8e4d8' },
    },
    {
      id: 'boundary',
      type: 'line',
      source: 'osm',
      'source-layer': 'boundary',
      paint: { 'line-color': '#999999' },
    },
    {
      id: 'label',
      type: 'symbol',
      source: 'osm',
      'source-layer': 'place',
      paint: { 'text-color': '#333333', 'text-halo-color': '#ffffff' },
    },
    {
      id: 'raster-layer',
      type: 'raster',
      source: 'raster',
      paint: { 'raster-opacity': 0.5 },
    },
    {
      id: 'circle',
      type: 'circle',
      source: 'osm',
      paint: { 'circle-color': '#ff0000' },
    },
  ],
});

describe('recolorStyle', () => {
  it('färbt Hintergrund, Wasser, Land, Linien und Symbole monochrom (hell)', () => {
    const result = recolorStyle(sampleStyle(), false) as {
      layers: Array<Record<string, unknown>>;
    };
    const byId = new Map(result.layers.map((l) => [l['id'] as string, l]));
    expect((byId.get('background')!['paint'] as Record<string, unknown>)['background-color']).toBe(
      '#f3f0e8',
    );
    expect((byId.get('water')!['paint'] as Record<string, unknown>)['fill-color']).toBe('#dad5c9');
    const landPaint = byId.get('land')!['paint'] as Record<string, unknown>;
    expect(landPaint['fill-color']).toBe('#faf8f2');
    expect(landPaint['fill-opacity']).toBeLessThan(1);
    expect((byId.get('boundary')!['paint'] as Record<string, unknown>)['line-color']).toBe(
      '#a9a497',
    );
    const symbolPaint = byId.get('label')!['paint'] as Record<string, unknown>;
    expect(symbolPaint['text-color']).toBe('#11100d');
    expect(symbolPaint['text-halo-color']).toBe('#f3f0e8');
  });

  it('färbt sonstige Linien in Graphit (Grenzen bleiben gedämpft)', () => {
    const result = recolorStyle(
      {
        layers: [
          { id: 'road', type: 'line', paint: { 'line-color': '#ff0000' } },
          { id: 'boundary', type: 'line', paint: { 'line-color': '#ff0000' } },
        ],
      },
      false,
    ) as { layers: Array<Record<string, unknown>> };
    const byId = new Map(result.layers.map((l) => [l['id'] as string, l]));
    expect((byId.get('road')!['paint'] as Record<string, unknown>)['line-color']).toBe('#4c4a44');
    expect((byId.get('boundary')!['paint'] as Record<string, unknown>)['line-color']).toBe(
      '#a9a497',
    );
  });

  it('mutiert das Original nicht', () => {
    const input = sampleStyle();
    const before = JSON.parse(JSON.stringify(input)) as unknown;
    recolorStyle(input, false);
    expect(input).toEqual(before);
  });

  it('nutzt dunkle Töne, wenn dark true ist', () => {
    const result = recolorStyle(sampleStyle(), true) as {
      layers: Array<Record<string, unknown>>;
    };
    const byId = new Map(result.layers.map((l) => [l['id'] as string, l]));
    expect((byId.get('background')!['paint'] as Record<string, unknown>)['background-color']).toBe(
      '#11110f',
    );
    expect((byId.get('water')!['paint'] as Record<string, unknown>)['fill-color']).toBe('#2c2b27');
    expect((byId.get('label')!['paint'] as Record<string, unknown>)['text-color']).toBe('#f2efe6');
    expect((byId.get('label')!['paint'] as Record<string, unknown>)['text-halo-color']).toBe(
      '#11110f',
    );
  });

  it('lässt raster- und fremde Layer-Typen unverändert durch und wirft nicht', () => {
    const result = recolorStyle(sampleStyle(), false) as {
      layers: Array<Record<string, unknown>>;
    };
    const byId = new Map(result.layers.map((l) => [l['id'] as string, l]));
    expect(byId.get('raster-layer')!['paint']).toEqual({ 'raster-opacity': 0.5 });
    expect(byId.get('circle')!['paint']).toEqual({ 'circle-color': '#ff0000' });
    expect(() => recolorStyle(null, false)).not.toThrow();
    expect(() => recolorStyle('kein Style', false)).not.toThrow();
    expect(() => recolorStyle({ layers: 'kaputt' }, false)).not.toThrow();
    expect(() =>
      recolorStyle({ layers: [null, 42, { type: 'fill', paint: 'kaputt' }] }, false),
    ).not.toThrow();
    expect(() => recolorStyle({}, false)).not.toThrow();
  });
});

describe('fetchBasemapStyle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lädt den Style und färbt ihn monochrom', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => sampleStyle(),
      })),
    );
    const result = await fetchBasemapStyle(false);
    expect(result.layers[0]?.paint).toMatchObject({ 'background-color': '#f3f0e8' });
  });

  it('fällt bei Netzwerkfehler auf den Papier-Fallback zurück', async () => {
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
});
