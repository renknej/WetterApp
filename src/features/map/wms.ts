/**
 * WMS-Helfer: Web-Mercator-Projektion (EPSG:3857) und URL-Aufbau für
 * DWD-WMS `GetMap` / `GetCapabilities` (WMS 1.1.1, keine externen Libs).
 */

import { DWD_WMS_URL } from '../../api/endpoints';

const EARTH_RADIUS = 6378137;

function baseUrl(): string {
  return DWD_WMS_URL.replace(/\/+$/, '');
}

/** Projektion von Lon/Lat (Grad) nach EPSG:3857 (Meter). */
export function lonLatToWebMercator(lon: number, lat: number): [number, number] {
  const x = EARTH_RADIUS * lon * (Math.PI / 180);
  const y = EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return [x, y];
}

export interface BuildWmsGetMapOptions {
  wmsLayer: string;
  style: string;
  bbox3857: [number, number, number, number];
  width?: number;
  height?: number;
  timeSec?: number | null;
}

function formatBbox(bbox3857: [number, number, number, number]): string {
  // WMS 1.1.1: Reihenfolge minx,miny,maxx,maxy.
  return bbox3857.map((value) => value.toFixed(6)).join(',');
}

/**
 * Baut eine WMS-1.1.1-`GetMap`-URL. `timeSec` (UTC-Epoch-Sekunden) wird nur
 * als ISO-Zeitstempel gesetzt, wenn er gesetzt und nicht `null` ist.
 */
export function buildWmsGetMapUrl(options: BuildWmsGetMapOptions): string {
  const { wmsLayer, style, bbox3857, width = 512, height = 512, timeSec } = options;
  const params = new URLSearchParams();
  params.set('service', 'WMS');
  params.set('version', '1.1.1');
  params.set('request', 'GetMap');
  params.set('layers', wmsLayer);
  params.set('styles', style);
  params.set('format', 'image/png');
  params.set('transparent', 'true');
  params.set('srs', 'EPSG:3857');
  params.set('bbox', formatBbox(bbox3857));
  params.set('width', String(width));
  params.set('height', String(height));
  if (timeSec !== undefined && timeSec !== null) {
    params.set('time', new Date(timeSec * 1000).toISOString());
  }
  return `${baseUrl()}?${params.toString()}`;
}

/** Baut eine WMS-1.1.1-`GetCapabilities`-URL auf derselben Basis. */
export function buildWmsCapabilitiesUrl(): string {
  const params = new URLSearchParams();
  params.set('service', 'WMS');
  params.set('version', '1.1.1');
  params.set('request', 'GetCapabilities');
  return `${baseUrl()}?${params.toString()}`;
}

/** Projektion einer Lon/Lat-Ausschnitt-Grenze nach EPSG:3857. */
export function projectBbox(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): [number, number, number, number] {
  const [minx, miny] = lonLatToWebMercator(lonMin, latMin);
  const [maxx, maxy] = lonLatToWebMercator(lonMax, latMax);
  return [minx, miny, maxx, maxy];
}

/** Europa-Ausschnitt: ca. lon -25..45, lat 34..72. */
export function europeBbox3857(): [number, number, number, number] {
  return projectBbox(-25, 34, 45, 72);
}

/** Deutschland-Ausschnitt: ca. lon 5.9..15.0, lat 47.3..55.1. */
export function germanyBbox3857(): [number, number, number, number] {
  return projectBbox(5.9, 47.3, 15, 55.1);
}
