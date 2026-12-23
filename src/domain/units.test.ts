import { describe, expect, it } from 'vitest';
import {
  celsiusToFahrenheit,
  fahrenheitToCelsius,
  formatNumber,
  formatPrecip,
  formatTemperature,
  formatWind,
  inchToMm,
  kmhToMph,
  kmhToMs,
  mmToInch,
  mphToKmh,
  mphToMs,
  msToKmh,
  msToMph,
  windArrowRotation,
  windDirectionLabel,
} from './units';

describe('Temperaturumrechnung', () => {
  it('wandelt bekannte Punkte korrekt um', () => {
    expect(celsiusToFahrenheit(0)).toBe(32);
    expect(celsiusToFahrenheit(100)).toBe(212);
    expect(celsiusToFahrenheit(-40)).toBe(-40);
    expect(celsiusToFahrenheit(20)).toBe(68);
    expect(fahrenheitToCelsius(32)).toBe(0);
    expect(fahrenheitToCelsius(212)).toBe(100);
    expect(fahrenheitToCelsius(-40)).toBe(-40);
  });

  it('ist rundungsstabil hin und zurück', () => {
    expect(fahrenheitToCelsius(celsiusToFahrenheit(21.5))).toBeCloseTo(21.5);
  });
});

describe('Windumrechnung', () => {
  it('wandelt km/h, m/s und mph ineinander um', () => {
    expect(kmhToMs(36)).toBe(10);
    expect(msToKmh(10)).toBe(36);
    expect(kmhToMph(160.9344)).toBeCloseTo(100);
    expect(mphToKmh(100)).toBeCloseTo(160.9344);
    expect(msToMph(10)).toBeCloseTo(22.36936292054402);
    expect(mphToMs(60)).toBeCloseTo(26.8224);
  });
});

describe('Niederschlagsumrechnung', () => {
  it('wandelt mm und Zoll ineinander um', () => {
    expect(mmToInch(25.4)).toBe(1);
    expect(inchToMm(1)).toBe(25.4);
    expect(inchToMm(mmToInch(12.7))).toBeCloseTo(12.7);
  });
});

describe('formatTemperature', () => {
  it('formatiert Celsius und Fahrenheit gerundet', () => {
    expect(formatTemperature(20, 'c')).toBe('20 °C');
    expect(formatTemperature(20, 'f')).toBe('68 °F');
    expect(formatTemperature(-5, 'c')).toBe('-5 °C');
    expect(formatTemperature(-5, 'f')).toBe('23 °F');
    expect(formatTemperature(21.6, 'c')).toBe('22 °C');
  });

  it('zeigt keine negative Null', () => {
    expect(formatTemperature(0, 'c')).toBe('0 °C');
    expect(formatTemperature(-0.4, 'c')).toBe('0 °C');
    expect(formatTemperature(0.4, 'c')).toBe('0 °C');
  });
});

describe('formatWind', () => {
  it('formatiert je nach Einheit', () => {
    expect(formatWind(36, 'kmh')).toBe('36 km/h');
    expect(formatWind(36, 'ms')).toBe('10,0 m/s');
    expect(formatWind(160.9344, 'mph')).toBe('100 mph');
    expect(formatWind(3.6, 'ms')).toBe('1,0 m/s');
  });

  it('zeigt keine negative Null', () => {
    expect(formatWind(0, 'kmh')).toBe('0 km/h');
    expect(formatWind(0, 'ms')).toBe('0,0 m/s');
    expect(formatWind(0, 'mph')).toBe('0 mph');
    expect(formatWind(-0.1, 'kmh')).toBe('0 km/h');
  });
});

describe('formatPrecip', () => {
  it('formatiert mm mit einer und Zoll mit zwei Dezimalstellen', () => {
    expect(formatPrecip(2.5, 'mm')).toBe('2,5 mm');
    expect(formatPrecip(25.4, 'in')).toBe('1 Zoll');
    expect(formatPrecip(12.7, 'in')).toBe('0,5 Zoll');
    expect(formatPrecip(0, 'mm')).toBe('0 mm');
  });

  it('zeigt keine negative Null', () => {
    expect(formatPrecip(-0.01, 'mm')).toBe('0 mm');
  });
});

describe('formatNumber', () => {
  it('nutzt de-DE-Formatierung', () => {
    expect(formatNumber(1234.5)).toBe('1.234,5');
    expect(formatNumber(1.5, { maximumFractionDigits: 1 })).toBe('1,5');
  });

  it('zeigt keine negative Null', () => {
    expect(formatNumber(-0.04, { maximumFractionDigits: 0 })).toBe('0');
    expect(formatNumber(-0)).toBe('0');
  });
});

describe('windDirectionLabel', () => {
  it('deckt die 8 Himmelsrichtungen ab', () => {
    expect(windDirectionLabel(0)).toBe('N');
    expect(windDirectionLabel(45)).toBe('NO');
    expect(windDirectionLabel(90)).toBe('O');
    expect(windDirectionLabel(135)).toBe('SO');
    expect(windDirectionLabel(180)).toBe('S');
    expect(windDirectionLabel(225)).toBe('SW');
    expect(windDirectionLabel(270)).toBe('W');
    expect(windDirectionLabel(315)).toBe('NW');
  });

  it('rundet auf die nächste Richtung und normiert', () => {
    expect(windDirectionLabel(22.4)).toBe('N');
    expect(windDirectionLabel(22.5)).toBe('NO');
    expect(windDirectionLabel(337.5)).toBe('N');
    expect(windDirectionLabel(360)).toBe('N');
    expect(windDirectionLabel(-45)).toBe('NW');
  });
});

describe('windArrowRotation', () => {
  it('dreht um 180°, sodass die Pfeilspitze zeigt, wohin der Wind weht', () => {
    expect(windArrowRotation(0)).toBe(180);
    expect(windArrowRotation(90)).toBe(270);
    expect(windArrowRotation(180)).toBe(0);
    expect(windArrowRotation(270)).toBe(90);
    expect(windArrowRotation(360)).toBe(180);
    expect(windArrowRotation(-90)).toBe(90);
  });
});
