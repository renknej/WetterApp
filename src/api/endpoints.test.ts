import { describe, expect, it } from 'vitest';
import {
  buildAirQualityUrl,
  buildDwdWfsUrl,
  buildDwdWmsGetCapabilitiesUrl,
  buildDwdWmsGetMapUrl,
  buildGeocodingUrl,
  buildMapStyleUrl,
  buildPollenUrl,
  formatCoordinate,
} from './endpoints';

describe('endpoints', () => {
  it('formatiert Koordinaten mit 4 Nachkommastellen', () => {
    expect(formatCoordinate(52.52)).toBe('52.5200');
    expect(formatCoordinate(-13.4)).toBe('-13.4000');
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
