import 'fake-indexeddb/auto';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORECAST_BASE_URL } from '../../api/endpoints';
import { writeCache } from '../../api/cache';
import { fetchForecast } from '../../api/openMeteo';
import type { Place } from '../../domain/types';
import { forecastFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { WeatherPage } from './WeatherPage';

const berlin: Place = {
  id: 'ort-1',
  kind: 'search',
  name: 'Berlin',
  admin1: 'Berlin',
  country: 'Deutschland',
  latitude: 52.52,
  longitude: 13.405,
  createdAt: 1_700_000_000_000,
};

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        MemoryRouter,
        { initialEntries: ['/ort/ort-1'] },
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WeatherPage offline', () => {
  it('zeigt gecachte Daten und Banner, wenn offline und der Abruf fehlschlägt', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    // Zuerst normalisierte Daten über die Standard-Handler abrufen,
    // dann den Handler auf Fehler umstellen und den Cache befüllen.
    const normalized = await fetchForecast(52.52, 13.405);
    server.use(http.get(FORECAST_BASE_URL, () => HttpResponse.error()));
    await writeCache('ort-1', 'forecast', normalized, {
      timezone: 'Europe/Berlin',
    });

    renderPage();

    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
    expect(screen.getByText(/^Offline – Daten vom/)).toBeInTheDocument();
    expect(screen.queryByText(/Wetterdaten konnten nicht geladen werden/)).not.toBeInTheDocument();
  });

  it('zeigt den Offline-Leerzustand ohne Cache', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    server.use(http.get(FORECAST_BASE_URL, () => HttpResponse.error()));

    renderPage();

    expect(
      await screen.findByText(/noch keine gespeicherten Wetterdaten vorhanden/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument();
  });

  it('lädt automatisch neu, wenn die Verbindung wiederhergestellt wird', async () => {
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    server.use(http.get(FORECAST_BASE_URL, () => HttpResponse.error()));

    renderPage();

    expect(
      await screen.findByText(/noch keine gespeicherten Wetterdaten vorhanden/),
    ).toBeInTheDocument();

    server.use(http.get(FORECAST_BASE_URL, () => HttpResponse.json(forecastFixture)));
    act(() => {
      onLineSpy.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
    });

    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });
});
