import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AIR_QUALITY_BASE_URL } from '../../api/endpoints';
import type { Place } from '../../domain/types';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { airQualityFixture, pollenFixture } from '../../test/fixtures';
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

async function openDetailsSheet() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /Wind:/ }));
  return await screen.findByRole('dialog', { name: 'Details' });
}

describe('WeatherPage Details und Luftqualität', () => {
  it('zeigt Details, Luftqualitätskategorie und Schadstoffe in Berlin', async () => {
    seedPlace(berlin);
    renderPage(berlin);

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    const dialog = await openDetailsSheet();
    const inSheet = within(dialog);

    // Details-Abschnitt.
    expect(inSheet.getByText('Wind aus SW, weht nach NO')).toBeInTheDocument();
    expect(inSheet.getByText('Mondphase')).toBeInTheDocument();

    // Luftqualität: EU-AQI-Kategorie und Schadstoffe (µg/m³).
    expect(await inSheet.findByRole('heading', { name: 'Luftqualität' })).toBeInTheDocument();
    expect(inSheet.getByText('42')).toBeInTheDocument();
    expect(inSheet.getByText('mäßig')).toBeInTheDocument();
    expect(inSheet.getByText('11,2 µg/m³')).toBeInTheDocument();
    expect(inSheet.getByText('18,4 µg/m³')).toBeInTheDocument();
    expect(inSheet.getByText('84,5 µg/m³')).toBeInTheDocument();
    expect(inSheet.getByText(/Quelle: CAMS \(Copernicus\) über/)).toBeInTheDocument();
    expect(inSheet.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );

    // Pollen-Unterabschnitt (Fixture liefert Werte).
    expect(inSheet.getByRole('heading', { name: 'Pollen' })).toBeInTheDocument();
    expect(inSheet.getByText('Gräser: 75 (hoch)')).toBeInTheDocument();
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

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    const dialog = await openDetailsSheet();
    const inSheet = within(dialog);

    expect(await inSheet.findByText('42')).toBeInTheDocument();
    await waitFor(() => expect(pollenCalls).toBeGreaterThan(0));
    expect(inSheet.queryByRole('heading', { name: 'Pollen' })).not.toBeInTheDocument();
    expect(inSheet.queryByText(/Gräser:/)).not.toBeInTheDocument();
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

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    const dialog = await openDetailsSheet();
    const inSheet = within(dialog);

    expect(await inSheet.findByText('Luftqualität konnte nicht geladen werden.')).toBeInTheDocument();
    expect(inSheet.getByText('Wind aus SW, weht nach NO')).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
  });
});
