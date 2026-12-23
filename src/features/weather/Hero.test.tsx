import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CurrentWeather, DailyPoint } from '../../domain/types';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import type { AppSettings } from '../settings/settingsStore';
import { Hero } from './Hero';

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

const today: DailyPoint = {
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
};

const fahrenheitSettings: AppSettings = { ...DEFAULT_SETTINGS, temperature: 'f' };

describe('Hero', () => {
  it('zeigt Ort, Temperatur in °C, Gefühlt wie, Tageshoch/-tief und Wetterzustand', () => {
    render(
      <Hero
        placeName="Berlin"
        region="Berlin, Deutschland"
        current={current}
        today={today}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    expect(screen.getByText('Berlin, Deutschland')).toBeInTheDocument();
    expect(screen.getByText('4 °C')).toBeInTheDocument();
    expect(screen.getByText(/Gefühlt wie/)).toBeInTheDocument();
    expect(screen.getByText(/Tageshoch 6 °C/)).toBeInTheDocument();
    expect(screen.getByText(/Tagestief 2 °C/)).toBeInTheDocument();
    expect(screen.getByText('Bedeckt')).toBeInTheDocument();
  });

  it('zeigt Temperatur in °F bei settings.temperature "f"', () => {
    render(
      <Hero
        placeName="Berlin"
        current={current}
        today={today}
        timezone="Europe/Berlin"
        settings={fahrenheitSettings}
      />,
    );
    // 4.2 °C ≈ 39.56 °F → 40 °F
    expect(screen.getByText('40 °F')).toBeInTheDocument();
    expect(screen.getByText(/Tageshoch 44 °F/)).toBeInTheDocument();
  });

  it('rendert Tag-Glyph mit data-time day und Größe 96', () => {
    const { container } = render(
      <Hero
        placeName="Berlin"
        current={{ ...current, weatherCode: 0, isDay: true }}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('data-category', 'clear');
    expect(svg).toHaveAttribute('data-time', 'day');
    expect(svg).toHaveAttribute('width', '96');
    expect(svg).toHaveAttribute('height', '96');
    expect(screen.getByText('Klar')).toBeInTheDocument();
  });

  it('rendert Nacht-Glyph mit data-time night', () => {
    const { container } = render(
      <Hero
        placeName="Berlin"
        current={{ ...current, weatherCode: 0, isDay: false }}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('data-category', 'clear');
    expect(svg).toHaveAttribute('data-time', 'night');
    expect(container.querySelector('.night')).not.toBeNull();
    expect(container.querySelector('.day')).toBeNull();
  });
});
