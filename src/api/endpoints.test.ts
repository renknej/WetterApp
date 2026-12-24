import { describe, expect, it } from 'vitest';
import {
  buildAirQualityUrl,
  buildDwdWfsUrl,
  buildDwdWmsGetCapabilitiesUrl,
  buildDwdWmsGetMapUrl,
  buildForecastUrl,
  buildGeocodingUrl,
  buildMapStyleUrl,
  buildPollenUrl,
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

  it('baut DWD-WFS- und WMS-URLs', () => {
    const wfs = new URL(buildDwdWfsUrl());
    expect(wfs.searchParams.get('service')).toBe('WFS');
    expect(wfs.searchParams.get('typeName')).toBe('dwd:Warnungen_Gemeinden_vereinigt');
    expect(wfs.searchParams.get('outputFormat')).toBe('application/json');

    const map = new URL(buildDwdWmsGetMapUrl({ layer: 'dwd:Warnungen', bbox: '0,0,1,1' }));
    expect(map.searchParams.get('request')).toBe('GetMap');
    expect(map.searchParams.get('layers')).toBe('dwd:Warnungen');
    expect(map.searchParams.get('format')).toBe('image/png');

    expect(new URL(buildDwdWmsGetCapabilitiesUrl()).searchParams.get('request')).toBe(
      'GetCapabilities',
    );
  });

  it('liefert die Basiskarten-Style-URL', () => {
    expect(buildMapStyleUrl()).toBe('https://tiles.openfreemap.org/styles/positron');
  });
});
