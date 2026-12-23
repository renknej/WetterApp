import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { HourlyPoint } from '../../domain/types';
import { formatClock } from '../../domain/time';
import { formatTemperature } from '../../domain/units';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { HourlySection } from './HourlySection';

const START = 1767000000; // Berlin, Europe/Berlin
const CODES = [0, 1, 2, 3, 51, 61, 71, 95];

function makeHours(): HourlyPoint[] {
  return Array.from({ length: 120 }, (_, index) => ({
    time: START + index * 3600,
    temperatureC: Math.round((4 + 3 * Math.sin(index / 6)) * 10) / 10,
    apparentTemperatureC: 2,
    relativeHumidity: 70,
    dewPointC: 1,
    precipitationProbability: index % 17 === 0 ? null : (index * 7) % 100,
    precipitationMm: index % 19 === 0 ? null : (index % 5) * 0.2,
    rainMm: 0,
    showersMm: 0,
    snowfallCm: 0,
    weatherCode: CODES[index % CODES.length],
    pressureMsl: 1015,
    cloudCover: 50,
    visibilityM: 24000,
    windSpeedKmh: 10 + (index % 8),
    windDirectionDeg: 240,
    windGustsKmh: 20 + (index % 8),
    uvIndex: 0.5,
    isDay: index % 24 < 12,
  }));
}

function renderSection() {
  return render(
    <HourlySection hours={makeHours()} timezone="Europe/Berlin" settings={DEFAULT_SETTINGS} />,
  );
}

describe('HourlySection', () => {
  it('zeigt 120 Einträge in der Scroll-Leiste mit korrekt formatierten Endpunkten', () => {
    renderSection();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(120);
    expect(within(items[0]).getByText(formatClock(START, 'Europe/Berlin', false))).toBeVisible();
    expect(
      within(items[119]).getByText(formatClock(START + 119 * 3600, 'Europe/Berlin', false)),
    ).toBeVisible();
    expect(within(items[0]).getByText(formatTemperature(4, 'c'))).toBeVisible();
  });

  it('schaltet per Klick auf „Niederschlag“ um und ändert das Diagramm-aria-label', async () => {
    const user = userEvent.setup();
    renderSection();
    const temperatureButton = screen.getByRole('button', { name: 'Temperatur' });
    const precipitationButton = screen.getByRole('button', { name: 'Niederschlag' });
    expect(temperatureButton).toHaveAttribute('aria-pressed', 'true');
    expect(precipitationButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(precipitationButton);

    expect(precipitationButton).toHaveAttribute('aria-pressed', 'true');
    expect(temperatureButton).toHaveAttribute('aria-pressed', 'false');
    const svg = screen.getByRole('img');
    expect(svg).toHaveAttribute('aria-label', expect.stringContaining('Niederschlag'));
    expect(svg).toHaveAttribute('aria-label', expect.stringContaining('%'));
  });

  it('öffnet die Datentabelle mit Werten im 3-Stunden-Raster', async () => {
    const user = userEvent.setup();
    renderSection();
    const details = document.querySelector('details') as HTMLDetailsElement;
    expect(details).not.toHaveAttribute('open');

    await user.click(screen.getByText('Datentabelle'));

    expect(details).toHaveAttribute('open');
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(41); // Kopfzeile + 40 Einträge (alle 3 Stunden)
    expect(within(rows[1]).getByText(formatClock(START, 'Europe/Berlin', false))).toBeVisible();
    expect(within(rows[1]).getByText(formatTemperature(4, 'c'))).toBeVisible();
  });

  it('erzeugt keine „NaN“-Strings im DOM bei Stunden-Fixture mit null-Werten', () => {
    const { container } = renderSection();
    expect(container.textContent ?? '').not.toContain('NaN');
    for (const element of container.querySelectorAll('[d], [cx], [cy], [x], [y]')) {
      for (const attr of ['d', 'cx', 'cy', 'x', 'y']) {
        expect(element.getAttribute(attr) ?? '').not.toContain('NaN');
      }
    }
  });
});
