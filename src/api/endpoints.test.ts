import { describe, expect, it } from 'vitest';
import {
  buildAirQualityUrl,
  buildForecastUrl,
  buildGeocodingUrl,
  buildMapStyleUrl,
  buildPollenUrl,
  buildRainViewerMapsUrl,
  buildRainViewerTileTemplate,
  buildRainViewerTileUrl,
  buildReverseGeocodingUrl,
  formatCoordinate,
} from './endpoints';

describe('endpoints', () => {
  it('formatiert Koordinaten mit 4 Nachkommastellen', () => {
    expect(formatCoordinate(52.52)).toBe('52.5200');
    expect(formatCoordinate(-13.4)).toBe('-13.4000');
  });

  it('baut Forecast-URLs mit optionalem lokalem Modell', () => {
    const auto = new URL(buildForecastUrl(52.52, 13.405));
    expect(auto.searchParams.get('latitude')).toBe('52.5200');
    expect(auto.searchParams.get('longitude')).toBe('13.4050');
    expect(auto.searchParams.get('models')).toBeNull();

    const local = new URL(buildForecastUrl(52.52, 13.405, 'icon_seamless'));
    expect(local.searchParams.get('models')).toBe('icon_seamless');
    expect(local.searchParams.get('forecast_days')).toBe('10');
    expect(local.searchParams.get('forecast_hours')).toBe('120');

    expect(new URL(buildForecastUrl(52.52, 13.405, null)).searchParams.get('models')).toBeNull();
    expect(new URL(buildForecastUrl(52.52, 13.405, '')).searchParams.get('models')).toBeNull();
  });

  it('baut die Reverse-Geocoding-URL für den Standort', () => {
    const url = new URL(buildReverseGeocodingUrl(52.52, 13.405));
    expect(url.origin + url.pathname).toBe(
      'https://api.bigdatacloud.net/data/reverse-geocode-client',
    );
    expect(url.searchParams.get('latitude')).toBe('52.5200');
    expect(url.searchParams.get('longitude')).toBe('13.4050');
    expect(url.searchParams.get('localityLanguage')).toBe('de');
  });

  it('baut Geocoding-, Air-Quality- und Pollen-URLs', () => {
    expect(buildGeocodingUrl(' Berlin ').startsWith('https://geocoding-api.open-meteo.com')).toBe(
      true,
    );
    expect(buildGeocodingUrl('Berlin')).toContain('name=Berlin');
    expect(buildAirQualityUrl(52.52, 13.405)).toContain('latitude=52.5200');
    expect(buildPollenUrl(52.52, 13.405)).toContain('alder_pollen');
  });

  it('liefert die Basiskarten-Style-URL abhängig von hell/dunkel', () => {
    expect(buildMapStyleUrl()).toBe('https://tiles.openfreemap.org/styles/liberty');
    expect(buildMapStyleUrl(true)).toBe('https://tiles.openfreemap.org/styles/dark');
  });

  it('liefert die RainViewer-Metadaten-URL', () => {
    expect(buildRainViewerMapsUrl()).toBe('https://api.rainviewer.com/public/weather-maps.json');
  });

  it('baut RainViewer-Kachel-Templates mit {z}/{x}/{y}', () => {
    const template = buildRainViewerTileTemplate('https://tilecache.rainviewer.com/', '/v2/radar/abc');
    expect(template).toBe(
      'https://tilecache.rainviewer.com/v2/radar/abc/256/{z}/{x}/{y}/2/1_1.png',
    );
  });

  it('baut konkrete RainViewer-Kachel-URLs', () => {
    expect(
      buildRainViewerTileUrl('https://tilecache.rainviewer.com', 'v2/radar/abc', 3, 4, 5),
    ).toBe('https://tilecache.rainviewer.com/v2/radar/abc/256/3/4/5/2/1_1.png');
    expect(
      buildRainViewerTileUrl('https://tilecache.rainviewer.com/', '/v2/radar/abc', 1, 2, 3, {
        color: 4,
        smooth: 0,
        snow: 0,
      }),
    ).toBe('https://tilecache.rainviewer.com/v2/radar/abc/256/1/2/3/4/0_0.png');
  });
});
