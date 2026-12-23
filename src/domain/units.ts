import type { PrecipitationUnit, TemperatureUnit, WindUnit } from './types';

/* ------------------------------------------------------------------ */
/* Umrechnungen (interne Werte bleiben metrisch)                       */
/* ------------------------------------------------------------------ */

export function celsiusToFahrenheit(celsius: number): number {
  return (celsius * 9) / 5 + 32;
}

export function fahrenheitToCelsius(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}

export function kmhToMs(kmh: number): number {
  return kmh / 3.6;
}

export function msToKmh(ms: number): number {
  return ms * 3.6;
}

export function kmhToMph(kmh: number): number {
  return kmh / 1.609344;
}

export function mphToKmh(mph: number): number {
  return mph * 1.609344;
}

export function msToMph(ms: number): number {
  return msToKmh(ms) / 1.609344;
}

export function mphToMs(mph: number): number {
  return mphToKmh(mph) / 3.6;
}

export function mmToInch(mm: number): number {
  return mm / 25.4;
}

export function inchToMm(inch: number): number {
  return inch * 25.4;
}

/* ------------------------------------------------------------------ */
/* Formatierung                                                        */
/* ------------------------------------------------------------------ */

/** Vermeidet „-0“: Rundet auf `digits` Dezimalstellen und mappt -0 auf 0. */
function roundValue(value: number, digits: number): number {
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}): string {
  const { maximumFractionDigits, minimumFractionDigits, ...rest } = options;
  if (maximumFractionDigits === undefined && minimumFractionDigits === undefined) {
    return new Intl.NumberFormat('de-DE', rest).format(value === 0 ? 0 : value);
  }
  const digits = maximumFractionDigits ?? minimumFractionDigits ?? 0;
  return new Intl.NumberFormat('de-DE', {
    ...rest,
    minimumFractionDigits: minimumFractionDigits ?? 0,
    maximumFractionDigits: maximumFractionDigits ?? digits,
  }).format(roundValue(value, digits));
}

export function formatTemperature(celsius: number, unit: TemperatureUnit): string {
  const value = unit === 'f' ? celsiusToFahrenheit(celsius) : celsius;
  return `${formatNumber(value, { maximumFractionDigits: 0 })} ${unit === 'f' ? '°F' : '°C'}`;
}

export function formatWind(kmh: number, unit: WindUnit): string {
  switch (unit) {
    case 'ms':
      return `${formatNumber(kmhToMs(kmh), { maximumFractionDigits: 1, minimumFractionDigits: 1 })} m/s`;
    case 'mph':
      return `${formatNumber(kmhToMph(kmh), { maximumFractionDigits: 0 })} mph`;
    case 'kmh':
      return `${formatNumber(kmh, { maximumFractionDigits: 0 })} km/h`;
  }
}

export function formatPrecip(mm: number, unit: PrecipitationUnit): string {
  if (unit === 'in') {
    return `${formatNumber(mmToInch(mm), { maximumFractionDigits: 2 })} Zoll`;
  }
  return `${formatNumber(mm, { maximumFractionDigits: 1 })} mm`;
}

/* ------------------------------------------------------------------ */
/* Windrichtung                                                        */
/* ------------------------------------------------------------------ */

const COMPASS_8 = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] as const;

/** 8-teilige deutsche Himmelsrichtung (woher der Wind kommt). */
export function windDirectionLabel(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  return COMPASS_8[Math.round(normalized / 45) % 8];
}

/**
 * Rotation für einen Pfeil, dessen Spitze zeigt, wohin der Wind weht:
 * meteorologische Richtung (woher) + 180°, auf [0, 360) normiert.
 */
export function windArrowRotation(deg: number): number {
  return (((deg + 180) % 360) + 360) % 360;
}
