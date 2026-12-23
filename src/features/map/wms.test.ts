import { describe, expect, it } from 'vitest';
import { DWD_WMS_URL } from '../../api/endpoints';
import {
  buildWmsCapabilitiesUrl,
  buildWmsGetMapUrl,
  europeBbox3857,
  germanyBbox3857,
  lonLatToWebMercator,
  projectBbox,
} from './wms';

describe('lonLatToWebMercator', () => {
  it('projektiert (0, 0) auf (0, 0)', () => {
    const [x, y] = lonLatToWebMercator(0, 0);
    expect(x).toBeCloseTo(0, 6);
    expect(y).toBeCloseTo(0, 6);
  });

  it('projektiert lon 180 auf ca. 20037508.34', () => {
    const [x] = lonLatToWebMercator(180, 0);
    expect(x).toBeCloseTo(20037508.34, 1);
  });

  it('projektiert lat 85.05 auf ca. 20037508', () => {
    const [, y] = lonLatToWebMercator(0, 85.05);
    expect(Math.abs(y - 20037508)).toBeLessThan(2000);
  });
});

describe('buildWmsGetMapUrl', () => {
  const bbox3857: [number, number, number, number] = [0, 0, 100, 200];

  it('baut eine WMS-1.1.1-GetMap-URL mit allen Parametern', () => {
    const url = new URL(
      buildWmsGetMapUrl({ wmsLayer: 'dwd:Icon-eu_reg00625_fd_sl_QFF', style: 'iso', bbox3857 }),
    );
    expect(url.origin + url.pathname).toBe(DWD_WMS_URL);
    expect(url.searchParams.get('service')).toBe('WMS');
    expect(url.searchParams.get('version')).toBe('1.1.1');
    expect(url.searchParams.get('request')).toBe('GetMap');
    expect(url.searchParams.get('layers')).toBe('dwd:Icon-eu_reg00625_fd_sl_QFF');
    expect(url.searchParams.get('styles')).toBe('iso');
    expect(url.searchParams.get('srs')).toBe('EPSG:3857');
    expect(url.searchParams.get('bbox')).toBe('0.000000,0.000000,100.000000,200.000000');
    expect(url.searchParams.get('width')).toBe('512');
    expect(url.searchParams.get('height')).toBe('512');
    expect(url.searchParams.get('transparent')).toBe('true');
    expect(url.searchParams.get('format')).toBe('image/png');
    expect(url.searchParams.has('time')).toBe(false);
  });

  it('setzt time als ISO-UTC, wenn timeSec gesetzt ist', () => {
    const url = new URL(buildWmsGetMapUrl({ wmsLayer: 'dwd:X', style: 's', bbox3857, timeSec: 0 }));
    expect(url.searchParams.get('time')).toBe('1970-01-01T00:00:00.000Z');
    const url2 = new URL(
      buildWmsGetMapUrl({ wmsLayer: 'dwd:X', style: 's', bbox3857, timeSec: 1735689600 }),
    );
    expect(url2.searchParams.get('time')).toBe(new Date(1735689600 * 1000).toISOString());
  });

  it('lässt time aus, wenn timeSec null ist', () => {
    const url = new URL(
      buildWmsGetMapUrl({ wmsLayer: 'dwd:X', style: 's', bbox3857, timeSec: null }),
    );
    expect(url.searchParams.has('time')).toBe(false);
  });

  it('übernimmt width/height und codiert die Query-Werte', () => {
    const url = new URL(
      buildWmsGetMapUrl({ wmsLayer: 'dwd:X Y', style: 'a b', bbox3857, width: 256, height: 128 }),
    );
    expect(url.searchParams.get('width')).toBe('256');
    expect(url.searchParams.get('height')).toBe('128');
    expect(url.searchParams.get('layers')).toBe('dwd:X Y');
  });
});

describe('buildWmsCapabilitiesUrl', () => {
  it('baut eine GetCapabilities-URL auf derselben Basis', () => {
    const url = new URL(buildWmsCapabilitiesUrl());
    expect(url.origin + url.pathname).toBe(DWD_WMS_URL);
    expect(url.searchParams.get('service')).toBe('WMS');
    expect(url.searchParams.get('version')).toBe('1.1.1');
    expect(url.searchParams.get('request')).toBe('GetCapabilities');
  });
});

describe('BBox-Helfer', () => {
  it('europeBbox3857 entspricht projectBbox(-25, 34, 45, 72)', () => {
    expect(europeBbox3857()).toEqual(projectBbox(-25, 34, 45, 72));
    const [minx, miny, maxx, maxy] = europeBbox3857();
    expect(minx).toBeLessThan(maxx);
    expect(miny).toBeLessThan(maxy);
  });

  it('germanyBbox3857 liegt innerhalb der Europa-BBox', () => {
    const [gMinx, gMiny, gMaxx, gMaxy] = germanyBbox3857();
    const [eMinx, eMiny, eMaxx, eMaxy] = europeBbox3857();
    expect(gMinx).toBeGreaterThan(eMinx);
    expect(gMaxx).toBeLessThan(eMaxx);
    expect(gMiny).toBeGreaterThan(eMiny);
    expect(gMaxy).toBeLessThan(eMaxy);
  });

  it('projectBbox bildet die Ecken in minx,miny,maxx,maxy ab', () => {
    expect(projectBbox(0, 0, 180, 85.05)).toEqual([
      lonLatToWebMercator(0, 0)[0],
      lonLatToWebMercator(0, 0)[1],
      lonLatToWebMercator(180, 85.05)[0],
      lonLatToWebMercator(0, 85.05)[1],
    ]);
  });
});
