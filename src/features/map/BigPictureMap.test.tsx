import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const HOST = 'https://tilecache.rainviewer.com';
const PATH_1 = 'v2/radar/nowcast_2h/20261222/1200';
const PATH_2 = 'v2/radar/nowcast_2h/20261222/1210';
const PLACE = { name: 'Berlin', latitude: 52.52, longitude: 13.405 };

function templateFor(path: string): string {
  return `${HOST}/${path}/256/{z}/{x}/{y}/2/1_1.png`;
}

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
        host={HOST}
        path={PATH_1}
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

  it('legt eine RainViewer-Rasterquelle mit Template an', async () => {
    render(<BigPictureMap host={HOST} path={PATH_1} place={PLACE} dark={false} />);
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as {
      addSourceCalls: Array<{ id: string; spec: Record<string, unknown> }>;
      addLayerCalls: Array<Record<string, unknown>>;
    };
    await waitFor(() => expect(instance.addSourceCalls).toHaveLength(1));

    const source = instance.addSourceCalls[0];
    expect(source.id).toBe('rainviewer-radar');
    expect(source.spec['type']).toBe('raster');
    expect(source.spec['tileSize']).toBe(256);
    expect(source.spec['tiles']).toEqual([templateFor(PATH_1)]);

    expect(instance.addLayerCalls).toHaveLength(1);
    const layer = instance.addLayerCalls[0];
    expect(layer['type']).toBe('raster');
    expect(layer['source']).toBe('rainviewer-radar');
    expect(layer['paint']).toMatchObject({ 'raster-opacity': 0.75 });
  });

  it('fügt ohne Pfad keine Radar-Quelle hinzu, meldet aber onReady', async () => {
    const onReady = vi.fn();
    render(
      <BigPictureMap host={HOST} path={null} place={PLACE} dark={false} onReady={onReady} />,
    );
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as {
      addSourceCalls: Array<unknown>;
    };
    await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
    expect(instance.addSourceCalls).toHaveLength(0);
  });

  it('setzt eine Standortmarkierung an den Ortskoordinaten', async () => {
    render(<BigPictureMap host={HOST} path={PATH_1} place={PLACE} dark={false} />);
    await waitFor(() => expect(mockState.markers).toHaveLength(1));
    expect(mockState.markers[0]?.['lngLat']).toEqual([13.405, 52.52]);
  });

  it('aktualisiert bei Frame-Wechsel die Quelle per setTiles, ohne neue Karte', async () => {
    const props = { host: HOST, place: PLACE, dark: false } as const;
    const { rerender } = render(<BigPictureMap {...props} path={PATH_1} />);
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as {
      sources: Map<string, { setTilesCalls: Array<unknown[]> }>;
    };
    await waitFor(() => expect(instance.sources.size).toBe(1));

    rerender(<BigPictureMap {...props} path={PATH_2} />);

    await waitFor(() => {
      expect(instance.sources.get('rainviewer-radar')?.setTilesCalls).toHaveLength(1);
    });
    expect(mockState.instances).toHaveLength(1);
    const newTiles = instance.sources.get('rainviewer-radar')?.setTilesCalls[0]?.[0] as string[];
    expect(newTiles).toEqual([templateFor(PATH_2)]);
  });

  it('ruft remove beim Unmount auf', async () => {
    const { unmount } = render(
      <BigPictureMap host={HOST} path={PATH_1} place={PLACE} dark={false} />,
    );
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    unmount();
    expect(lastInstance()['removed']).toBe(true);
  });

  it('meldet einen error-Event einmalig als "Radar derzeit nicht verfügbar"', async () => {
    const onLayerError = vi.fn();
    render(
      <BigPictureMap
        host={HOST}
        path={PATH_1}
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
    expect(onLayerError).toHaveBeenCalledWith('Radar derzeit nicht verfügbar');
  });

  it('baut die Karte trotzdem, wenn der Style-Fetch fehlschlägt (Fallback)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    );
    render(<BigPictureMap host={HOST} path={PATH_1} place={PLACE} dark={false} />);
    await waitFor(() => expect(mockState.instances).toHaveLength(1));
    const instance = lastInstance() as unknown as { addSourceCalls: Array<unknown> };
    await waitFor(() => expect(instance.addSourceCalls).toHaveLength(1));
  });

  it('zeigt bei fehlgeschlagener Initialisierung einen Hinweis statt zu crashen', async () => {
    mockState.failConstructor = true;
    render(<BigPictureMap host={HOST} path={PATH_1} place={PLACE} dark={false} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Karte konnte nicht geladen werden.',
    );
    expect(screen.getByTestId('big-picture-map')).toBeInTheDocument();
  });
});
