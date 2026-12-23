import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { DWD_WFS_URL } from './endpoints';
import { fetchDwdWarnings } from './dwdWarnings';
import { dwdWarningsFixture } from '../test/fixtures';
import { server } from '../test/server';

describe('fetchDwdWarnings', () => {
  it('gibt außerhalb Deutschlands ohne Netzabruf nicht anwendbar zurück', async () => {
    let calls = 0;
    server.use(
      http.get(DWD_WFS_URL, () => {
        calls += 1;
        return HttpResponse.json(dwdWarningsFixture);
      }),
    );

    await expect(fetchDwdWarnings(48.8566, 2.3522)).resolves.toEqual({
      applicable: false,
      alerts: [],
    });
    expect(calls).toBe(0);
  });

  it('sendet die WFS-Parameter mit CQL_FILTER (Länge zuerst)', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(DWD_WFS_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(dwdWarningsFixture);
      }),
    );

    await fetchDwdWarnings(52.52, 13.405);

    expect(seen).toBeDefined();
    const params = seen!.searchParams;
    expect(params.get('service')).toBe('WFS');
    expect(params.get('version')).toBe('2.0.0');
    expect(params.get('request')).toBe('GetFeature');
    expect(params.get('typeNames')).toBe('dwd:Warnungen_Gemeinden_vereinigt');
    expect(params.get('outputFormat')).toBe('application/json');
    expect(params.get('CQL_FILTER')).toBe('INTERSECTS(THE_GEOM,POINT(13.4050 52.5200))');
  });

  it('parst aktive Warnungen und Prepare, filtert abgelaufene und null-Properties', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
    try {
      const result = await fetchDwdWarnings(52.52, 13.405);

      expect(result.applicable).toBe(true);
      expect(result.alerts.map((alert) => alert.id)).toEqual(['DWD-ACTIVE-1', 'DWD-PREPARE-1']);
      expect(result.alerts[0]).toMatchObject({
        event: 'Windböen',
        severity: 'Severe',
        responseType: 'Alert',
        state: 'active',
        onset: Date.parse('2026-12-22T08:00:00Z') / 1000,
        expires: Date.parse('2026-12-22T20:00:00Z') / 1000,
      });
      expect(result.alerts[1]).toMatchObject({
        event: 'Schnee',
        severity: 'Moderate',
        responseType: 'Prepare',
        state: 'prepare',
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
