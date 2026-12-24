import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAYERS } from './layers';
import BigPictureMap from './BigPictureMap';

const mockState = vi.hoisted(() => ({
  instances: [] as Array<Record<string, unknown>>,
  markers: [] as Array<Record<string, unknown>>,
  failConstructor: false,
}));

vi.mock('maplibre-gl', () => {
  class MockSource {
    setTilesCalls: Array<unknown[]> = [];
    constructor(public spec: Record<string, unknown>) {}
    setTiles = (...args: unknown[]): void => {
      this.setTilesCalls.push(args);
    };
  }
  class MockMap {
    options: Record<string, unknown>;
    addSourceCalls: Array<{ id: string; spec: Record<string, unknown> }> = [];
    addLayerCalls: Array<Record<string, unknown>> = [];
    sources = new Map<string, MockSource>();
    handlers = new Map<string, Array<(event: unknown) => void>>();
    removed = false;
    constructor(options: Record<string, unknown>) {
      if (mockState.failConstructor) {
        throw new Error('WebGL nicht verfügbar');
      }
      this.options = options;
      mockState.instances.push(this as unknown as Record<string, unknown>);
    }
    addSource(id: string, spec: Record<string, unknown>): this {
      this.addSourceCalls.push({ id, spec });
      this.sources.set(id, new MockSource(spec));
      return this;
    }
    addLayer(layer: Record<string, unknown>): this {
      this.addLayerCalls.push(layer);
      return this;
    }
    getSource(id: string): MockSource | undefined {
      return this.sources.get(id);
    }
    on(type: string, handler: (event: unknown) => void): this {
      const list = this.handlers.get(type) ?? [];
      list.push(handler);
      this.handlers.set(type, list);
      return this;
    }
    once(type: string, handler: (event: unknown) => void): this {
      if (type === 'load') {
        handler(undefined);
      } else {
        this.on(type, handler);
      }
      return this;
    }
    addControl(): this {
      return this;
    }
    remove(): void {
      this.removed = true;
    }
    emit(type: string, event: unknown): void {
      for (const handler of this.handlers.get(type) ?? []) handler(event);
    }
  }
  class MockMarker {
    options: Record<string, unknown>;
    lngLat: unknown;
    constructor(options: Record<string, unknown> = {}) {
      this.options = options;
      mockState.markers.push(this as unknown as Record<string, unknown>);
    }
    setLngLat(lngLat: unknown): this {
      this.lngLat = lngLat;
      return this;
    }
    addTo(): this {
      return this;
    }
  }
  class AttributionControl {}
  return {
    Map: MockMap,
    Marker: MockMarker,
    AttributionControl,
    setWorkerUrl: vi.fn(),
    getWorkerUrl: vi.fn(),
  };
});

const FRAME_1 = 1735689600; // 2025-01-01T00:00:00.000Z
const FRAME_2 = 1735700400; // 2025-01-01T03:00:00.000Z

function stubBasemapFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        version: 8,
        sources: {},
        layers: [{ id: 'background', type: 'background', paint: {} }],
      }),
    })),
  );
}

function lastInstance(): Record<string, unknown> {
  const instance = mockState.instances.at(-1);
  if (!instance) throw new Error('keine Map-Instanz');
  return instance;
}

const PLACE = { name: 'Berlin', latitude: 52.52, longitude: 13.405 };

beforeEach(() => {
  mockState.instances = [];
  mockState.markers = [];
  mockState.failConstructor = false;
  // jsdom liefert keinen WebGL2-Kontext – für die Map-Tests vortäuschen.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((type: string) =>
    type === 'webgl2' ? ({} as never) : null,
  );
  stubBasemapFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockState.failConstructor = false;
});

describe('BigPictureMap', () => {
  it('rendert den Container und baut die Karte mit Europa-Ansicht und Attribution', async () => {
    const onReady = vi.fn();
    render(
      <BigPictureMap
        layer={LAYERS.lage}
        frameTimeSec={FRAME_1}
        place={PLACE}
        dark={false}
        onReady={onReady}
      />,
    );
    expect(screen.getByTestId('big-picture-map')).toBeInTheDocument();
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const options = lastInstance()['options'] as Record<string, unknown>;
    expect(options['center']).toEqual([10.5, 50.5]);
    expect(options['zoom']).toBe(3.6);
    expect(options['attributionControl']).toEqual({ compact: false });
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
  });

  it('legt für beide "lage"-Layer eine WMS-Rasterquelle mit GetMap-URL an', async () => {
    render(<BigPictureMap layer={LAYERS.lage} frameTimeSec={FRAME_1} place={PLACE} dark={false} />);
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as {
      addSourceCalls: Array<{ id: string; spec: Record<string, unknown> }>;
      addLayerCalls: Array<Record<string, unknown>>;
    };
    await waitFor(() => expect(instance.addSourceCalls).toHaveLength(2));
    expect(instance.addSourceCalls.map((c) => c.spec['type'])).toEqual(['raster', 'raster']);

    const expected = [
      {
        layer: 'dwd:Icon-eu_reg00625_fd_sl_QFF',
        style: 'icon-eu_reg00625_fd_sl_qff_isolines',
      },
      {
        layer: 'dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H',
        style: 'icon-eu_reg00625_fd_sl_totprec03h_lawa',
      },
    ];
    instance.addSourceCalls.forEach((call, index) => {
      const tiles = call.spec['tiles'] as string[];
      expect(tiles).toHaveLength(1);
      const raw = tiles[0];
      expect(raw).toContain('request=GetMap');
      expect(raw).toContain(`layers=${encodeURIComponent(expected[index]!.layer)}`);
      expect(raw).toContain(`styles=${encodeURIComponent(expected[index]!.style)}`);
      expect(raw).toContain('srs=EPSG%3A3857');
      expect(raw).toContain(`time=${encodeURIComponent(new Date(FRAME_1 * 1000).toISOString())}`);
      expect(raw).toContain('width=512');
      expect(raw).toContain('height=512');
      expect(raw).toContain('bbox={bbox-epsg-3857}');
      const parsed = new URL(raw);
      expect(parsed.searchParams.get('request')).toBe('GetMap');
      expect(parsed.searchParams.get('layers')).toBe(expected[index]!.layer);
      expect(parsed.searchParams.get('styles')).toBe(expected[index]!.style);
      expect(parsed.searchParams.get('srs')).toBe('EPSG:3857');
      expect(parsed.searchParams.get('time')).toBe(new Date(FRAME_1 * 1000).toISOString());
      expect(parsed.searchParams.get('width')).toBe('512');
      expect(parsed.searchParams.get('height')).toBe('512');
    });

    expect(instance.addLayerCalls).toHaveLength(2);
    for (const layer of instance.addLayerCalls) {
      expect(layer['type']).toBe('raster');
      expect(layer['paint']).toMatchObject({
        'raster-saturation': -1,
        'raster-contrast': 0.15,
        'raster-opacity': 0.75,
      });
    }
    // Reihenfolge wie in layer.wmsLayers.
    expect(instance.addLayerCalls.map((l) => l['source'])).toEqual(['wms-0', 'wms-1']);
  });

  it('setzt eine Standortmarkierung an den Ortskoordinaten', async () => {
    render(<BigPictureMap layer={LAYERS.lage} frameTimeSec={FRAME_1} place={PLACE} dark={false} />);
    await waitFor(() => expect(mockState.markers).toHaveLength(1));
    expect(mockState.markers[0]?.['lngLat']).toEqual([13.405, 52.52]);
  });

  it('aktualisiert bei Zeitwechsel die Quellen per setTiles, ohne neue Karte', async () => {
    const props = {
      layer: LAYERS.lage,
      place: PLACE,
      dark: false,
    } as const;
    const { rerender } = render(<BigPictureMap {...props} frameTimeSec={FRAME_1} />);
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as {
      sources: Map<string, { setTilesCalls: Array<unknown[]> }>;
    };
    await waitFor(() => expect(instance.sources.size).toBe(2));

    rerender(<BigPictureMap {...props} frameTimeSec={FRAME_2} />);

    await waitFor(() => {
      expect(instance.sources.get('wms-0')?.setTilesCalls).toHaveLength(1);
    });
    expect(mockState.instances).toHaveLength(1);
    const newTiles = instance.sources.get('wms-0')?.setTilesCalls[0]?.[0] as string[];
    expect(newTiles).toHaveLength(1);
    expect(newTiles[0]).toContain(
      `time=${encodeURIComponent(new Date(FRAME_2 * 1000).toISOString())}`,
    );
    expect(newTiles[0]).toContain('bbox={bbox-epsg-3857}');
  });

  it('ruft remove beim Unmount auf', async () => {
    const { unmount } = render(
      <BigPictureMap layer={LAYERS.lage} frameTimeSec={FRAME_1} place={PLACE} dark={false} />,
    );
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    unmount();
    expect(lastInstance()['removed']).toBe(true);
  });

  it('meldet einen error-Event einmalig als "Layer derzeit nicht verfügbar"', async () => {
    const onLayerError = vi.fn();
    render(
      <BigPictureMap
        layer={LAYERS.lage}
        frameTimeSec={FRAME_1}
        place={PLACE}
        dark={false}
        onLayerError={onLayerError}
      />,
    );
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as { emit: (type: string, event: unknown) => void };
    instance.emit('error', { message: 'tile failed' });
    instance.emit('error', { message: 'tile failed again' });
    expect(onLayerError).toHaveBeenCalledTimes(1);
    expect(onLayerError).toHaveBeenCalledWith('Layer derzeit nicht verfügbar');
  });

  it('baut die Karte trotzdem, wenn der Style-Fetch fehlschlägt (Fallback)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    );
    render(<BigPictureMap layer={LAYERS.lage} frameTimeSec={FRAME_1} place={PLACE} dark={false} />);
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as {
      addSourceCalls: Array<unknown>;
    };
    await waitFor(() => expect(instance.addSourceCalls).toHaveLength(2));
  });

  it('zeigt bei fehlgeschlagener Initialisierung einen Hinweis statt zu crashen', async () => {
    mockState.failConstructor = true;
    const onLayerError = vi.fn();
    render(
      <BigPictureMap
        layer={LAYERS.lage}
        frameTimeSec={FRAME_1}
        place={PLACE}
        dark={false}
        onLayerError={onLayerError}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Karte konnte nicht geladen werden.',
    );
    expect(onLayerError).toHaveBeenCalledWith('Karte konnte nicht geladen werden.');
    expect(screen.getByTestId('big-picture-map')).toBeInTheDocument();
  });
});
