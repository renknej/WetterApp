import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AIR_QUALITY_BASE_URL, DWD_WFS_URL } from '../../api/endpoints';
import type { Place } from '../../domain/types';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { airQualityFixture, dwdWarningsFixture, pollenFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { WeatherPage } from './WeatherPage';

const berlin: Place = {
  id: 'geo:1',
  kind: 'search',
  name: 'Berlin',
  admin1: 'Berlin',
  country: 'Deutschland',
  latitude: 52.52,
  longitude: 13.405,
  createdAt: 1_700_000_000_000,
};

const paris: Place = {
  id: 'geo:2',
  kind: 'search',
  name: 'Paris',
  admin1: 'Île-de-France',
  country: 'Frankreich',
  latitude: 48.8566,
  longitude: 2.3522,
  createdAt: 1_700_000_000_000,
};

function renderPage(place: Place) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        MemoryRouter,
        { initialEntries: [`/ort/${place.id}`] },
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
});

afterEach(() => {
  vi.restoreAllMocks();
});

function seedPlace(place: Place) {
  localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify({ places: [place], activeId: null }));
}

describe('WeatherPage Details, Luftqualität und Warnungen', () => {
  it('zeigt Details, Luftqualitätskategorie, Schadstoffe und DWD-Warnungen in Berlin', async () => {
    // Systemzeit passend zur Warnungs-Fixture (2026-12-22T12:00:00Z).
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-22T12:00:00Z'));
    seedPlace(berlin);

    renderPage(berlin);

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();

    // Details-Abschnitt.
    expect(await screen.findByRole('heading', { name: 'Details' })).toBeInTheDocument();
    expect(screen.getByText('Wind aus SW, weht nach NO')).toBeInTheDocument();
    expect(screen.getByText('Mondphase')).toBeInTheDocument();

    // Luftqualität: EU-AQI-Kategorie und Schadstoffe (µg/m³).
    expect(await screen.findByRole('heading', { name: 'Luftqualität' })).toBeInTheDocument();
    expect(await screen.findByText('42')).toBeInTheDocument();
    expect(screen.getByText('mäßig')).toBeInTheDocument();
    expect(screen.getByText('11,2 µg/m³')).toBeInTheDocument();
    expect(screen.getByText('18,4 µg/m³')).toBeInTheDocument();
    expect(screen.getByText('84,5 µg/m³')).toBeInTheDocument();
    expect(screen.getByText(/Quelle: CAMS \(Copernicus\) über/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );

    // Pollen-Unterabschnitt (Fixture liefert Werte).
    expect(screen.getByRole('heading', { name: 'Pollen' })).toBeInTheDocument();
    expect(screen.getByText('Gräser: 75 (hoch)')).toBeInTheDocument();

    // Warnungen inkl. Vorabinformation und Quellenhinweis.
    expect(await screen.findByText('Windböen')).toBeInTheDocument();
    expect(screen.getByText('Vorabinformation')).toBeInTheDocument();
    expect(screen.getByText('Schweregrad: Schwer')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: 'Deutscher Wetterdienst (DWD), CC BY 4.0' }).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('zeigt in Paris nur den Deutschland-Hinweis und löst keinen WFS-Request aus', async () => {
    let wfsCalls = 0;
    server.use(
      http.get(DWD_WFS_URL, () => {
        wfsCalls += 1;
        return HttpResponse.json(dwdWarningsFixture);
      }),
    );
    seedPlace(paris);

    renderPage(paris);

    expect(await screen.findByRole('heading', { name: 'Paris' })).toBeInTheDocument();
    expect(
      await screen.findByText('Amtliche DWD-Warnungen sind nur für Deutschland verfügbar.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Vorabinformation')).not.toBeInTheDocument();
    expect(wfsCalls).toBe(0);
  });

  it('blendet den Pollen-Unterabschnitt aus, wenn keine Pollenwerte geliefert werden', async () => {
    let pollenCalls = 0;
    server.use(
      http.get(AIR_QUALITY_BASE_URL, ({ request }) => {
        const current = new URL(request.url).searchParams.get('current') ?? '';
        if (current.includes('pollen')) {
          pollenCalls += 1;
          return HttpResponse.json({
            ...pollenFixture,
            current: {
              time: 1_797_940_800,
              alder_pollen: null,
              birch_pollen: null,
              grass_pollen: null,
              mugwort_pollen: null,
              olive_pollen: null,
              ragweed_pollen: null,
            },
          });
        }
        return HttpResponse.json(airQualityFixture);
      }),
    );
    seedPlace(berlin);

    renderPage(berlin);

    expect(await screen.findByText('42')).toBeInTheDocument();
    await waitFor(() => expect(pollenCalls).toBeGreaterThan(0));
    expect(screen.queryByRole('heading', { name: 'Pollen' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Gräser:/)).not.toBeInTheDocument();
  });

  it('zeigt bei Luftqualitäts-Fehler eine Fehlermeldung, Wetterdaten bleiben sichtbar', async () => {
    server.use(
      http.get(AIR_QUALITY_BASE_URL, ({ request }) => {
        const current = new URL(request.url).searchParams.get('current') ?? '';
        return current.includes('pollen')
          ? HttpResponse.json(pollenFixture)
          : new HttpResponse(null, { status: 500 });
      }),
    );
    seedPlace(berlin);

    renderPage(berlin);

    expect(
      await screen.findByText('Luftqualität konnte nicht geladen werden.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Aktuelle Lage' })).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
  });
});
