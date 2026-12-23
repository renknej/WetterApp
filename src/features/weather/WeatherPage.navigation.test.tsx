import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NavigateFunction } from 'react-router-dom';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORECAST_BASE_URL } from '../../api/endpoints';
import type { Place } from '../../domain/types';
import { forecastFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { WeatherPage } from './WeatherPage';

const placeA: Place = {
  id: 'ort-a',
  kind: 'search',
  name: 'Alpha',
  admin1: 'Alpha-Land',
  country: 'Deutschland',
  latitude: 52.52,
  longitude: 13.405,
  createdAt: 1_700_000_000_000,
};

const placeB: Place = {
  id: 'ort-b',
  kind: 'search',
  name: 'Beta',
  admin1: 'Beta-Land',
  country: 'Deutschland',
  latitude: 48.137,
  longitude: 11.582,
  createdAt: 1_700_000_000_001,
};

/** Fixture für Ort B mit deutlich anderen Temperaturen als die Standard-Fixture. */
const fixtureB = {
  ...forecastFixture,
  latitude: placeB.latitude,
  longitude: placeB.longitude,
  current: { ...forecastFixture.current, temperature_2m: 21.7, apparent_temperature: 20.5 },
  hourly: {
    ...forecastFixture.hourly,
    temperature_2m: [21.7, 22.1, 22.4, 22.8],
    apparent_temperature: [20.5, 20.9, 21.2, 21.6],
  },
  daily: {
    ...forecastFixture.daily,
    temperature_2m_max: [23.5, 24.1],
    temperature_2m_min: [17.2, 18.0],
  },
};

let navigateFn: NavigateFunction | undefined;

function CaptureNavigate() {
  const navigate = useNavigate();
  useEffect(() => {
    navigateFn = navigate;
  }, [navigate]);
  return null;
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/ort/ort-a']}>
        <CaptureNavigate />
        <Routes>
          <Route path="/ort/:placeId" element={<WeatherPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    PLACES_STORAGE_KEY,
    JSON.stringify({ places: [placeA, placeB], activeId: null }),
  );
  // Forecast je nach Koordinaten: Ort A Standard-Fixture, Ort B eigene Fixture.
  server.use(
    http.get(FORECAST_BASE_URL, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const isB =
        Math.abs(Number(params.get('latitude')) - placeB.latitude) < 0.001 &&
        Math.abs(Number(params.get('longitude')) - placeB.longitude) < 0.001;
      return HttpResponse.json(isB ? fixtureB : forecastFixture);
    }),
  );
});

afterEach(() => {
  navigateFn = undefined;
  vi.restoreAllMocks();
});

describe('WeatherPage – Ortswechsel', () => {
  it('wechselt zu Ort B: h1 mit Fokus, Temperatur B, keine Temperatur von A, scrollTo', async () => {
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);

    act(() => {
      navigateFn?.('/ort/ort-b');
    });

    const headingB = await screen.findByRole('heading', { name: 'Beta' });
    await waitFor(() => expect(document.activeElement).toBe(headingB));
    expect(headingB).toHaveAttribute('tabindex', '-1');
    expect((await screen.findAllByText('22 °C')).length).toBeGreaterThan(0);
    expect(screen.queryByText('4 °C')).not.toBeInTheDocument();
    expect(scrollSpy).toHaveBeenCalledWith(0, 0);
  });

  it('zeigt beim Teilen mit navigator.share die passende Statusmeldung', async () => {
    const user = userEvent.setup();
    let resolveShare!: () => void;
    const share = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveShare = resolve;
        }),
    );
    vi.stubGlobal('navigator', { share });
    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);

    act(() => {
      navigateFn?.('/ort/ort-b');
    });
    expect(await screen.findByRole('heading', { name: 'Beta' })).toBeInTheDocument();
    // Auf geladene Daten warten, damit die ShareControl stabil montiert ist.
    expect((await screen.findAllByText('22 °C')).length).toBeGreaterThan(0);

    const button = screen.getByRole('button', { name: 'Ort teilen' });
    await user.click(button);
    // Während des Teilens ist der Button nicht doppelt auslösbar.
    expect(button).toBeDisabled();
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({
      title: 'Wetter – Beta',
      url: expect.stringContaining('#/ort/ort-b'),
    });

    resolveShare();
    const status = await screen.findByText('Link geteilt.');
    expect(status).toHaveAttribute('role', 'status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(scrollSpy).toHaveBeenCalledWith(0, 0);
  });
});
