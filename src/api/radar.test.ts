import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RAINVIEWER_MAPS_URL } from './endpoints';
import { clearRadarMapsCache, fetchRadarMaps } from './radar';
import { rainViewerMapsFixture } from '../test/fixtures';
import { server } from '../test/server';

describe('fetchRadarMaps', () => {
  beforeEach(() => {
    clearRadarMapsCache();
  });

  afterEach(() => {
    clearRadarMapsCache();
    vi.restoreAllMocks();
  });

  it('normalisiert host und Frames (Past + Nowcast, chronologisch sortiert)', async () => {
    const data = await fetchRadarMaps();
    expect(data.host).toBe('https://tilecache.rainviewer.com');
    expect(data.frames.map((frame) => frame.time)).toEqual([1797939600, 1797940200, 1797940800]);
    expect(data.frames[0]?.path).toBe('v2/radar/nowcast_2h/20261222/1140');
  });

  it('sortiert Nowcast-Frames nach der Vergangenheit ein', async () => {
    server.use(
      http.get(RAINVIEWER_MAPS_URL, () =>
        HttpResponse.json({
          host: 'https://tilecache.rainviewer.com',
          radar: {
            past: [{ time: 100, path: 'past' }],
            nowcast: [
              { time: 200, path: 'nowcast-2' },
              { time: 150, path: 'nowcast-1' },
            ],
          },
        }),
      ),
    );
    const data = await fetchRadarMaps();
    expect(data.frames.map((frame) => frame.path)).toEqual(['past', 'nowcast-1', 'nowcast-2']);
  });

  it('filtert Frames mit leerem Pfad heraus', async () => {
    server.use(
      http.get(RAINVIEWER_MAPS_URL, () =>
        HttpResponse.json({
          host: 'https://tilecache.rainviewer.com',
          radar: {
            past: [
              { time: 100, path: 'ok' },
              { time: 200, path: '' },
              { time: 300, path: '   ' },
            ],
            nowcast: [],
          },
        }),
      ),
    );
    const data = await fetchRadarMaps();
    expect(data.frames).toEqual([{ time: 100, path: 'ok' }]);
  });

  it('weist Frames mit fehlender Zeit über das Schema ab', async () => {
    server.use(
      http.get(RAINVIEWER_MAPS_URL, () =>
        HttpResponse.json({
          host: 'https://tilecache.rainviewer.com',
          radar: {
            past: [{ time: null, path: 'keine-zeit' }],
            nowcast: [],
          },
        }),
      ),
    );
    await expect(fetchRadarMaps()).rejects.toThrow();
  });

  it('cacht 5 Minuten im Speicher und lädt danach neu', async () => {
    let calls = 0;
    server.use(
      http.get(RAINVIEWER_MAPS_URL, () => {
        calls += 1;
        return HttpResponse.json(rainViewerMapsFixture);
      }),
    );

    await fetchRadarMaps();
    await fetchRadarMaps();
    expect(calls).toBe(1);

    const base = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(base + 6 * 60_000);
    await fetchRadarMaps();
    nowSpy.mockRestore();
    expect(calls).toBe(2);
  });

  it('gibt HTTP-Fehler als Fehler weiter', async () => {
    server.use(http.get(RAINVIEWER_MAPS_URL, () => HttpResponse.text('kaputt', { status: 500 })));
    await expect(fetchRadarMaps()).rejects.toThrow();
  });
});
