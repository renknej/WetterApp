import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ENSEMBLE_BASE_URL } from './endpoints';
import { fetchEnsemble } from './ensemble';
import { server } from '../test/server';
import { ensembleFixture } from '../test/fixtures';

describe('fetchEnsemble', () => {
  it('sendet die Ensemble-Parameter und normalisiert 3 Reihen je Variable', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(ENSEMBLE_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(ensembleFixture);
      }),
    );

    const data = await fetchEnsemble(52.52, 13.405);

    expect(seen!.searchParams.get('latitude')).toBe('52.5200');
    expect(seen!.searchParams.get('models')).toBe('ecmwf_ifs025');
    expect(seen!.searchParams.get('timezone')).toBe('auto');
    expect(seen!.searchParams.get('timeformat')).toBe('unixtime');
    expect(seen!.searchParams.get('forecast_days')).toBe('10');
    expect(seen!.searchParams.get('hourly')).toBe('temperature_2m,precipitation,wind_gusts_10m');

    expect(data.timezone).toBe('Europe/Berlin');
    expect(data.utcOffsetSeconds).toBe(3600);
    expect(data.time).toEqual([1767000000, 1767003600, 1767007200]);
    expect(data.members.temperature_2m).toHaveLength(3);
    expect(data.members.temperature_2m[0]).toEqual([4.2, 4.6, 5.1]);
    expect(data.members.temperature_2m[2]).toEqual([4.4, 4.8, null]);
    expect(data.members.precipitation).toHaveLength(3);
    expect(data.members.wind_gusts_10m).toHaveLength(3);
    expect(data.members.wind_gusts_10m[1]).toEqual([29.0, 27.5, 26.0]);
  });

  it('sammelt Mitglieder dynamisch und sortiert numerisch (member10 nach member02)', async () => {
    const payload = {
      ...ensembleFixture,
      hourly: {
        time: [1767000000, 1767003600],
        temperature_2m: [4.2, 4.6],
        temperature_2m_member10: [1, 2],
        temperature_2m_member02: [3, 4],
        temperature_2m_member01: [5, 6],
        precipitation: [0, 0],
        wind_gusts_10m: [10, 11],
        snowfall: [9, 9],
      },
    };
    server.use(http.get(ENSEMBLE_BASE_URL, () => HttpResponse.json(payload)));
    const data = await fetchEnsemble(52.52, 13.405);

    expect(data.members.temperature_2m).toEqual([
      [4.2, 4.6],
      [5, 6],
      [3, 4],
      [1, 2],
    ]);
    expect(data.members.precipitation).toEqual([[0, 0]]);
    expect(data.members.wind_gusts_10m).toEqual([[10, 11]]);
  });
});
