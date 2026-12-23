import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { DailyPoint, HourlyPoint } from '../../domain/types';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { DailyList } from './DailyList';

const TIMEZONE = 'Europe/Berlin';
/** 2025-12-29T00:00:00+01:00 — Tagesbeginn des ersten Tages. */
const START_DAY = 1766962800;
const DAY_SEC = 86_400;

function makeDay(index: number): DailyPoint {
  const time = START_DAY + index * DAY_SEC;
  return {
    time,
    weatherCode: 3,
    temperatureMaxC: 6 + index,
    temperatureMinC: index,
    apparentTemperatureMaxC: 5 + index,
    apparentTemperatureMinC: index - 1,
    sunrise: time + 8 * 3600,
    sunset: time + 16 * 3600,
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
}

const days: DailyPoint[] = Array.from({ length: 10 }, (_, index) => makeDay(index));

function makeHour(offsetHours: number, overrides: Partial<HourlyPoint> = {}): HourlyPoint {
  return {
    time: START_DAY + offsetHours * 3600,
    temperatureC: 3,
    apparentTemperatureC: 1,
    relativeHumidity: 80,
    isDay: offsetHours >= 6 && offsetHours < 20,
    precipitationMm: 0,
    rainMm: 0,
    showersMm: 0,
    snowfallCm: 0,
    precipitationProbability: 20,
    weatherCode: 3,
    cloudCover: 90,
    pressureMsl: 1015,
    visibilityM: null,
    windSpeedKmh: 12,
    windDirectionDeg: 240,
    windGustsKmh: 24,
    dewPointC: 0,
    uvIndex: 1,
    ...overrides,
  };
}

const hours: HourlyPoint[] = [
  makeHour(6, { temperatureC: 1, precipitationProbability: 10, windSpeedKmh: 10 }),
  makeHour(8, { temperatureC: 3, precipitationProbability: 20, windSpeedKmh: 12 }),
  makeHour(13, { temperatureC: 6, precipitationProbability: 30, windSpeedKmh: 14 }),
  makeHour(17, { temperatureC: 5, precipitationProbability: 40, windSpeedKmh: 16 }),
  makeHour(23, {
    temperatureC: 2,
    precipitationProbability: 50,
    windSpeedKmh: 18,
    isDay: false,
  }),
  // Stunde des Folgetags darf nicht in den Details des ersten Tages auftauchen.
  makeHour(DAY_SEC / 3600 + 8, { temperatureC: 99, precipitationProbability: 99 }),
];

function renderList(nowSec: number = START_DAY) {
  return render(
    <DailyList
      days={days}
      hours={hours}
      timezone={TIMEZONE}
      settings={DEFAULT_SETTINGS}
      nowSec={nowSec}
    />,
  );
}

describe('DailyList', () => {
  it('rendert 10 Zeilen mit Heute und Morgen', () => {
    renderList();
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getAllByRole('list')).toHaveLength(1);
    expect(screen.getByText('Heute')).toBeInTheDocument();
    expect(screen.getByText('Morgen')).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('öffnet Details per Klick und schließt sie beim zweiten Klick', async () => {
    const user = userEvent.setup();
    renderList();

    const firstButton = screen.getAllByRole('button')[0];
    expect(firstButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(firstButton);
    expect(firstButton).toHaveAttribute('aria-expanded', 'true');

    const region = screen.getByRole('region', { name: /Details/ });
    expect(region).toBeVisible();
    expect(within(region).getByText('Regenmenge')).toBeInTheDocument();
    expect(within(region).getByText('Sonnenaufgang')).toBeInTheDocument();
    expect(within(region).getByText('Morgen')).toBeInTheDocument();
    expect(within(region).getByText('Mittag')).toBeInTheDocument();
    expect(within(region).getByText('Abend')).toBeInTheDocument();
    expect(within(region).getByText('Nacht')).toBeInTheDocument();
    // Repräsentant des Morgens (08:00, 3 °C) wird angezeigt.
    expect(within(region).getByText(/08:00.*3 °C/)).toBeInTheDocument();
    // Keine Stunde des Folgetags (99 °C) in den Details des ersten Tages.
    expect(within(region).queryByText(/99 °C/)).not.toBeInTheDocument();

    await user.click(firstButton);
    expect(firstButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('öffnet Details per Tastatur (Fokus + Enter)', async () => {
    const user = userEvent.setup();
    renderList();

    const firstButton = screen.getAllByRole('button')[0];
    firstButton.focus();
    await user.keyboard('{Enter}');

    expect(firstButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: /Details/ })).toBeVisible();
  });

  it('öffnet mehrere Tage gleichzeitig', async () => {
    const user = userEvent.setup();
    renderList();

    const buttons = screen.getAllByRole('button');
    await user.click(buttons[0]);
    await user.click(buttons[2]);

    expect(buttons[0]).toHaveAttribute('aria-expanded', 'true');
    expect(buttons[2]).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('region')).toHaveLength(2);
  });

  it('zeigt keine NaN- oder null-Werte im DOM', () => {
    const { container } = renderList();
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('null');
    expect(container.textContent).not.toContain('undefined');
  });
});
