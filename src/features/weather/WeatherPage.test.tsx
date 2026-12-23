import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { FORECAST_BASE_URL } from '../../api/endpoints';
import type { Place } from '../../domain/types';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { forecastFixture } from '../../test/fixtures';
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
  localStorage.setItem(
    PLACES_STORAGE_KEY,
    JSON.stringify({ places: [berlin], activeId: null }),
  );
});

describe('WeatherPage', () => {
  it('zeigt aktuelle Lage, Nowcast, Stundenverlauf und 10-Tage-Vorhersage', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
    expect(
      screen.getByText('In den nächsten 2 Stunden kein Niederschlag erwartet.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Stundenverlauf' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '10-Tage-Vorhersage' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Berlin, Deutschland')).toBeInTheDocument();
  });

  it('zeigt bei Fehler eine Meldung und lädt nach Klick auf „Erneut versuchen“ neu', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(FORECAST_BASE_URL, () => new HttpResponse(null, { status: 500 })),
    );

    renderPage();

    expect(await screen.findByText('Wetterdaten konnten nicht geladen werden.')).toBeInTheDocument();
    const retry = screen.getByRole('button', { name: 'Erneut versuchen' });
    await user.click(retry);

    // Handler auf Erfolg umstellen: der nächste Abruf liefert die Fixture.
    server.use(http.get(FORECAST_BASE_URL, () => HttpResponse.json(forecastFixture)));

    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(screen.queryByText('Wetterdaten konnten nicht geladen werden.')).not.toBeInTheDocument(),
    );
  });
});
