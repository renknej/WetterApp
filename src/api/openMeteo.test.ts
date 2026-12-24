import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { FORECAST_BASE_URL } from './endpoints';
import { fetchForecast } from './openMeteo';
import { server } from '../test/server';
import { forecastFixture } from '../test/fixtures';

describe('fetchForecast', () => {
  it('sendet exakt die Parameter aus PLAN 6.2 mit 4 Nachkommastellen', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(FORECAST_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(forecastFixture);
      }),
    );

    await fetchForecast(52.52, 13.405);

    expect(seen).toBeDefined();
    const params = seen!.searchParams;
    expect(params.get('latitude')).toBe('52.5200');
    expect(params.get('longitude')).toBe('13.4050');
    expect(params.get('timezone')).toBe('auto');
    expect(params.get('timeformat')).toBe('unixtime');
    expect(params.get('forecast_days')).toBe('10');
    expect(params.get('forecast_hours')).toBe('120');
    expect(params.get('forecast_minutely_15')).toBe('8');
    expect(params.get('models')).toBeNull();
    expect(params.get('current')).toBe(
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    );
    expect(params.get('hourly')).toBe(
      'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,rain,showers,snowfall,weather_code,pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day',
    );
    expect(params.get('minutely_15')).toBe('precipitation,weather_code');
    expect(params.get('daily')).toBe(
      'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,daylight_duration,sunshine_duration,uv_index_max,precipitation_sum,rain_sum,showers_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant',
    );
  });

  it('fordert für Orte das nationale Modell des Landes an (z. B. DWD in Deutschland)', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(FORECAST_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(forecastFixture);
      }),
    );

    await fetchForecast(52.52, 13.405, undefined, 'DE');
    expect(seen?.searchParams.get('models')).toBe('icon_seamless');

    await fetchForecast(48.85, 2.35, undefined, 'FR');
    expect(seen?.searchParams.get('models')).toBe('meteofrance_seamless');

    await fetchForecast(40.71, -74, undefined, 'US');
    expect(seen?.searchParams.get('models')).toBe('gfs_seamless');

    await fetchForecast(40.42, -3.7, undefined, 'ES');
    expect(seen?.searchParams.get('models')).toBeNull();
  });

  it('normalisiert in ForecastData (Epoch-Sekunden, Arrays je Zeitschritt)', async () => {
    const data = await fetchForecast(52.52, 13.405);

    expect(data.timezone).toBe('Europe/Berlin');
    expect(data.utcOffsetSeconds).toBe(3600);
    expect(data.current).toMatchObject({
      time: 1767000000,
      temperatureC: 4.2,
      isDay: true,
      windGustsKmh: 28.6,
    });
    expect(data.hourly).toHaveLength(4);
    expect(data.hourly[0]).toMatchObject({
      time: 1767000000,
      temperatureC: 4.2,
      windDirectionDeg: 240,
      isDay: true,
    });
    expect(data.hourly[3].temperatureC).toBe(5.8);
    expect(data.minutely15).toEqual([
      { time: 1767000000, precipitationMm: 0, weatherCode: 3 },
      { time: 1767000900, precipitationMm: 0.05, weatherCode: 3 },
    ]);
    expect(data.daily).toHaveLength(2);
    expect(data.daily[1]).toMatchObject({
      temperatureMaxC: 7.1,
      precipitationSumMm: 1.4,
      windDirectionDominantDeg: 235,
    });
  });

  it('setzt fehlende Werte auf null', async () => {
    const shortened = {
      ...forecastFixture,
      hourly: {
        ...forecastFixture.hourly,
        temperature_2m: [4.2],
      },
    };
    server.use(http.get(FORECAST_BASE_URL, () => HttpResponse.json(shortened)));
    const data = await fetchForecast(52.52, 13.405);
    expect(data.hourly[0].temperatureC).toBe(4.2);
    expect(data.hourly[1].temperatureC).toBeNull();
  });
});
