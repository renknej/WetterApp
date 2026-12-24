import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { ENSEMBLE_BASE_URL } from '../../api/endpoints';
import type { ForecastData, Place } from '../../domain/types';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { ensembleFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { WeatherPage } from '../weather/WeatherPage';
import { UncertaintyPanel } from './UncertaintyPanel';

const berlin: Place = {
  id: 'geo:1',
  kind: 'search',
  name: 'Berlin',
  admin1: 'Berlin',
  country: 'Deutschland',
  latitude: 52.52,
  longitude: 13.405,
  timezone: 'Europe/Berlin',
  createdAt: 1_700_000_000,
};

const forecast: ForecastData = {
  latitude: 52.52,
  longitude: 13.405,
  timezone: 'Europe/Berlin',
  utcOffsetSeconds: 3600,
  current: {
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
  },
  hourly: [],
  minutely15: [],
  daily: [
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
    {
      time: 1767042000,
      weatherCode: 51,
      temperatureMaxC: 7.1,
      temperatureMinC: 3.0,
      apparentTemperatureMaxC: 4.4,
      apparentTemperatureMinC: 0.8,
      sunrise: 1767066000,
      sunset: 1767094200,
      daylightDurationSec: 29000,
      sunshineDurationSec: 5400,
      uvIndexMax: 1.5,
      precipitationSumMm: 1.4,
      rainSumMm: 1.4,
      showersSumMm: 0,
      snowfallSumCm: 0,
      precipitationHours: 3,
      precipitationProbabilityMax: 60,
      windSpeedMaxKmh: 17.2,
      windGustsMaxKmh: 29.8,
      windDirectionDominantDeg: 235,
    },
  ],
};

function renderPanel(enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(
    createElement(UncertaintyPanel, {
      place: berlin,
      forecast,
      enabled,
      settings: DEFAULT_SETTINGS,
    }),
    { wrapper },
  );
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        MemoryRouter,
        { initialEntries: ['/ort/geo:1'] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: '/ort/:placeId', element: children }),
        ),
      ),
    );
  return render(createElement(WeatherPage), { wrapper });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify({ places: [berlin], activeId: null }));
});

describe('UncertaintyPanel', () => {
  it('zeigt Skeleton, solange nicht aktiviert', () => {
    renderPanel(false);
    expect(screen.getByText('Ensemble wird geladen …')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('zeigt nach Laden Mitgliederzahl, Bänder und Umschalter', async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(await screen.findByText(/3 Mitglieder des ECMWF-Ensembles/)).toBeInTheDocument();
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(screen.getByText('Wie sicher ist die Vorhersage?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Temperatur max' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const maxText = screen
      .getAllByText(/25–75 %:/)
      .map((el) => el.textContent)
      .join(' ');
    await user.click(screen.getByRole('button', { name: 'Temperatur min' }));
    await waitFor(() => {
      const minText = screen
        .getAllByText(/25–75 %:/)
        .map((el) => el.textContent)
        .join(' ');
      expect(minText).not.toBe(maxText);
    });

    await user.click(screen.getByRole('button', { name: 'Niederschlag 24 h' }));
    expect(await screen.findByText(/≥ 1 mm: 0 von 3 \(0 %\)/)).toBeInTheDocument();
    expect(screen.getByText(/Mehr zur Unsicherheit/)).toBeInTheDocument();
  });

  it('zeigt bei 500 einen Fehlerzustand ohne erfundene Bänder', async () => {
    server.use(http.get(ENSEMBLE_BASE_URL, () => new HttpResponse(null, { status: 500 })));
    renderPanel();

    expect(await screen.findByText('Unsicherheit derzeit nicht verfügbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ensemble erneut versuchen' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText(/Mitglieder des ECMWF-Ensembles/)).not.toBeInTheDocument();
  });

  it('öffnet über „Was bedeutet das?“ das Erklär-Sheet mit Link zur Erklärseite und schließt es per Escape', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Was bedeutet das?' }));

    const dialog = await screen.findByRole('dialog', { name: 'Unsicherheit kurz erklärt' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/51 Modellläufe/)).toBeInTheDocument();
    expect(screen.getByText(/keine Garantie/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ausführlich erklärt' })).toHaveAttribute(
      'href',
      '#/info/unsicherheit',
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lädt nach Retry mit danach erfolgreichem Handler Daten', async () => {
    const user = userEvent.setup();
    server.use(http.get(ENSEMBLE_BASE_URL, () => new HttpResponse(null, { status: 500 })));
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Ensemble erneut versuchen' }));
    server.use(http.get(ENSEMBLE_BASE_URL, () => HttpResponse.json(ensembleFixture)));
    await user.click(screen.getByRole('button', { name: 'Ensemble erneut versuchen' }));

    expect(await screen.findByText(/3 Mitglieder des ECMWF-Ensembles/)).toBeInTheDocument();
    expect(screen.getByRole('img')).toBeInTheDocument();
  });
});

describe('WeatherPage – Unsicherheit (lazy)', () => {
  it('lädt das Ensemble nicht beim Mount', async () => {
    let ensembleRequests = 0;
    server.use(
      http.get(ENSEMBLE_BASE_URL, () => {
        ensembleRequests += 1;
        return HttpResponse.json(ensembleFixture);
      }),
    );
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByText('Ensemble wird geladen …')).not.toBeInTheDocument());
    expect(ensembleRequests).toBe(0);
  });

  it('lädt das Ensemble erst beim Öffnen des Unsicherheits-Sheets', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /Unsicherheit/ }));

    expect(await screen.findByText(/3 Mitglieder des ECMWF-Ensembles/)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Unsicherheit' })).toBeInTheDocument();
  });
});
