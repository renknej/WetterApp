import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { AIR_QUALITY_BASE_URL } from './endpoints';
import { HttpError } from './http';
import { europeanAqiCategory, fetchAirQuality, fetchPollen, pollenLevel } from './airQuality';
import { airQualityFixture, pollenFixture } from '../test/fixtures';
import { server } from '../test/server';

describe('europeanAqiCategory', () => {
  it('ordnet die EU-AQI-Bereiche ein', () => {
    expect(europeanAqiCategory(0)).toBe('gut');
    expect(europeanAqiCategory(20)).toBe('gut');
    expect(europeanAqiCategory(21)).toBe('befriedigend');
    expect(europeanAqiCategory(40)).toBe('befriedigend');
    expect(europeanAqiCategory(41)).toBe('mäßig');
    expect(europeanAqiCategory(60)).toBe('mäßig');
    expect(europeanAqiCategory(61)).toBe('schlecht');
    expect(europeanAqiCategory(80)).toBe('schlecht');
    expect(europeanAqiCategory(81)).toBe('sehr schlecht');
    expect(europeanAqiCategory(100)).toBe('sehr schlecht');
    expect(europeanAqiCategory(101)).toBe('extrem schlecht');
  });

  it('gibt bei fehlenden oder negativen Werten „nicht verfügbar“', () => {
    expect(europeanAqiCategory(null)).toBe('nicht verfügbar');
    expect(europeanAqiCategory(-1)).toBe('nicht verfügbar');
  });
});

describe('pollenLevel', () => {
  it('ordnet Pollenwerte in niedrig/mittel/hoch ein', () => {
    expect(pollenLevel(0)).toBe('niedrig');
    expect(pollenLevel(9)).toBe('niedrig');
    expect(pollenLevel(10)).toBe('mittel');
    expect(pollenLevel(49)).toBe('mittel');
    expect(pollenLevel(50)).toBe('hoch');
    expect(pollenLevel(120)).toBe('hoch');
  });

  it('gibt bei null null zurück', () => {
    expect(pollenLevel(null)).toBeNull();
  });
});

describe('fetchAirQuality', () => {
  it('sendet die erwarteten Parameter', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(AIR_QUALITY_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(airQualityFixture);
      }),
    );

    await fetchAirQuality(52.52, 13.405);

    expect(seen).toBeDefined();
    const params = seen!.searchParams;
    expect(params.get('latitude')).toBe('52.5200');
    expect(params.get('longitude')).toBe('13.4050');
    expect(params.get('timezone')).toBe('auto');
    expect(params.get('timeformat')).toBe('unixtime');
    expect(params.get('forecast_days')).toBe('2');
    expect(params.get('current')).toBe(
      'european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone',
    );
  });

  it('normalisiert in AirQualityData', async () => {
    await expect(fetchAirQuality(52.52, 13.405)).resolves.toEqual({
      time: 1797940800,
      european_aqi: 42,
      us_aqi: 58,
      pm10: 18.4,
      pm2_5: 11.2,
      carbon_monoxide: 312,
      nitrogen_dioxide: 23.7,
      sulphur_dioxide: 1.1,
      ozone: 84.5,
    });
  });

  it('übernimmt null-Werte unverändert', async () => {
    server.use(
      http.get(AIR_QUALITY_BASE_URL, () =>
        HttpResponse.json({
          ...airQualityFixture,
          current: { ...airQualityFixture.current, ozone: null, pm10: null },
        }),
      ),
    );
    const data = await fetchAirQuality(52.52, 13.405);
    expect(data.ozone).toBeNull();
    expect(data.pm10).toBeNull();
    expect(data.european_aqi).toBe(42);
  });
});

describe('fetchPollen', () => {
  it('gibt außerhalb Europas null ohne Netzabruf zurück', async () => {
    let calls = 0;
    server.use(
      http.get(AIR_QUALITY_BASE_URL, () => {
        calls += 1;
        return HttpResponse.json(pollenFixture);
      }),
    );

    await expect(fetchPollen(30, 0)).resolves.toBeNull();
    expect(calls).toBe(0);
  });

  it('normalisiert Pollenwerte und sendet forecast_days=1', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(AIR_QUALITY_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(pollenFixture);
      }),
    );

    await expect(fetchPollen(52.52, 13.405)).resolves.toEqual({
      time: 1797940800,
      alder_pollen: 5,
      birch_pollen: 25,
      grass_pollen: 75,
      mugwort_pollen: null,
      olive_pollen: null,
      ragweed_pollen: 0,
    });
    expect(seen!.searchParams.get('forecast_days')).toBe('1');
    expect(seen!.searchParams.get('current')).toBe(
      'alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen',
    );
  });

  it('gibt bei HTTP 400 null zurück', async () => {
    server.use(
      http.get(AIR_QUALITY_BASE_URL, () =>
        HttpResponse.json({ error: 'bad request' }, { status: 400 }),
      ),
    );
    await expect(fetchPollen(52.52, 13.405)).resolves.toBeNull();
  });

  it('gibt bei allen Pollenwerten null null zurück', async () => {
    server.use(
      http.get(AIR_QUALITY_BASE_URL, () =>
        HttpResponse.json({
          ...pollenFixture,
          current: {
            time: 1797940800,
            alder_pollen: null,
            birch_pollen: null,
            grass_pollen: null,
            mugwort_pollen: null,
            olive_pollen: null,
            ragweed_pollen: null,
          },
        }),
      ),
    );
    await expect(fetchPollen(52.52, 13.405)).resolves.toBeNull();
  });

  it('wirft andere Fehler', async () => {
    server.use(http.get(AIR_QUALITY_BASE_URL, () => HttpResponse.json({}, { status: 500 })));
    await expect(fetchPollen(52.52, 13.405)).rejects.toBeInstanceOf(HttpError);
  });
});
