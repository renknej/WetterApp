import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CurrentWeather, DailyPoint, HourlyPoint } from '../../domain/types';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { DetailsGrid } from './DetailsGrid';

const TIMEZONE = 'Europe/Berlin';

const current: CurrentWeather = {
  time: 1767000000,
  temperatureC: 4.2,
  relativeHumidity: 81,
  apparentTemperatureC: 1.8,
  isDay: true,
  precipitationMm: 0,
  rainMm: 0,
  showersMm: 0,
  snowfallCm: 0,
  weatherCode: 3,
  cloudCover: 92,
  pressureMsl: 1015.4,
  surfacePressure: 1012.1,
  windSpeedKmh: 14.2,
  windDirectionDeg: 240,
  windGustsKmh: 28.6,
};

function makeHourly(overrides: Partial<HourlyPoint> = {}): HourlyPoint {
  return {
    time: 1767000000,
    temperatureC: 4.2,
    apparentTemperatureC: 1.8,
    relativeHumidity: 81,
    dewPointC: 1.9,
    precipitationProbability: 10,
    precipitationMm: 0,
    rainMm: 0,
    showersMm: 0,
    snowfallCm: 0,
    weatherCode: 3,
    pressureMsl: 1015.4,
    cloudCover: 92,
    visibilityM: 24000,
    windSpeedKmh: 14.2,
    windDirectionDeg: 240,
    windGustsKmh: 28.6,
    uvIndex: 0.1,
    isDay: true,
    ...overrides,
  };
}

const daily: DailyPoint[] = [
  {
    time: 1766955600,
    weatherCode: 3,
    temperatureMaxC: 6.4,
    temperatureMinC: 2.3,
    apparentTemperatureMaxC: 3.9,
    apparentTemperatureMinC: 0.1,
    sunrise: 1766979600,
    sunset: 1767007800,
    daylightDurationSec: 28800,
    sunshineDurationSec: 3600,
    uvIndexMax: 1.2,
    precipitationSumMm: 0.2,
    rainSumMm: 0.2,
    showersSumMm: 0,
    snowfallSumCm: 0,
    precipitationHours: 1,
    precipitationProbabilityMax: 30,
    windSpeedMaxKmh: 18.5,
    windGustsMaxKmh: 31.4,
    windDirectionDominantDeg: 240,
  },
];

const nowMs = Date.parse('2026-12-22T12:00:00Z');

function renderGrid(overrides: Partial<Parameters<typeof DetailsGrid>[0]> = {}) {
  return render(
    <DetailsGrid
      current={current}
      hourly={[makeHourly()]}
      daily={daily}
      timezone={TIMEZONE}
      settings={DEFAULT_SETTINGS}
      nowMs={nowMs}
      {...overrides}
    />,
  );
}

describe('DetailsGrid', () => {
  it('zeigt alle Detail-Labels mit Berliner Werten', () => {
    renderGrid();
    for (const label of [
      'Wind',
      'Luftdruck',
      'Luftfeuchte',
      'Taupunkt',
      'Sicht',
      'UV-Index',
      'Wolken',
      'Sonnenaufgang',
      'Sonnenuntergang',
      'Tageslänge',
      'Mondphase',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('14 km/h')).toBeInTheDocument();
    expect(screen.getByText('29 km/h')).toBeInTheDocument();
    expect(screen.getByText(/1\.015,4 hPa/)).toBeInTheDocument();
    expect(screen.getByText('81 %')).toBeInTheDocument();
    expect(screen.getByText('2 °C')).toBeInTheDocument();
    expect(screen.getByText('24 km')).toBeInTheDocument();
    expect(screen.getByText('0,1 (niedrig)')).toBeInTheDocument();
    expect(screen.getByText('92 %')).toBeInTheDocument();
    expect(screen.getByText('8 Std.')).toBeInTheDocument();
    expect(screen.getByText(/\(.*%\)/)).toBeInTheDocument();
  });

  it('zeigt Windrichtung als Pfeil mit Rotation und zugänglichem Text', () => {
    const { container } = renderGrid();
    expect(screen.getByText('Wind aus SW, weht nach NO')).toBeInTheDocument();
    const arrow = container.querySelector('svg');
    expect(arrow).not.toBeNull();
    expect((arrow as SVGSVGElement).style.transform).toBe('rotate(60deg)');
  });

  it('zeigt Taupunkt in °F bei settings.temperature "f"', () => {
    renderGrid({ settings: { ...DEFAULT_SETTINGS, temperature: 'f' } });
    // 1,9 °C ≈ 35,4 °F → 35 °F
    expect(screen.getByText('35 °F')).toBeInTheDocument();
  });

  it('zeigt bei fehlenden Stundenwerten „–“ statt NaN', () => {
    const { container } = renderGrid({
      current: { ...current, cloudCover: null },
      hourly: [
        makeHourly({
          dewPointC: null,
          visibilityM: null,
          uvIndex: null,
          cloudCover: null,
          pressureMsl: null,
        }),
      ],
    });
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('null');
    expect(screen.getAllByText('–').length).toBeGreaterThanOrEqual(3);
  });

  it('ordnet UV-Index 7 als „hoch“ ein', () => {
    renderGrid({ hourly: [makeHourly({ uvIndex: 7 })] });
    expect(screen.getByText('7,0 (hoch)')).toBeInTheDocument();
  });
});
