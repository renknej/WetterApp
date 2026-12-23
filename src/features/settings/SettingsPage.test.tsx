import 'fake-indexeddb/auto';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { FORECAST_BASE_URL } from '../../api/endpoints';
import { readCache, writeCache } from '../../api/cache';
import type { Place } from '../../domain/types';
import { routes } from '../../app/router';
import { PLACES_STORAGE_KEY } from '../places/placesStore';
import { forecastFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { loadSettings } from './settingsStore';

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

function deleteCacheDatabase(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase('wetter-cache');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

function seedPlaces(): void {
  localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify({ places: [berlin], activeId: 'ort-1' }));
}

function renderRoutes(initialEntries: string[]) {
  const queryClient = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries });
  const element = createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(RouterProvider, { router }),
  );
  return { ...render(element), queryClient, router };
}

function renderSettingsPage() {
  const queryClient = new QueryClient();
  const router = createMemoryRouter(routes, { initialEntries: ['/einstellungen'] });
  const element = createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(RouterProvider, { router }),
  );
  return render(element);
}

beforeEach(async () => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  await deleteCacheDatabase();
});

describe('SettingsPage', () => {
  it('a) Einheitenwechsel ohne Netzabruf: °C → °F, Forecast-Request bleibt bei 1', async () => {
    const user = userEvent.setup();
    let forecastRequests = 0;
    server.use(
      http.get(FORECAST_BASE_URL, () => {
        forecastRequests += 1;
        return HttpResponse.json(forecastFixture);
      }),
    );
    seedPlaces();

    renderRoutes(['/ort/ort-1']);

    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    expect((await screen.findAllByText('4 °C')).length).toBeGreaterThan(0);
    await waitFor(() => expect(forecastRequests).toBe(1));

    await user.click(screen.getByRole('link', { name: 'Einstellungen' }));
    expect(await screen.findByRole('heading', { name: 'Einheiten' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '°F' }));

    await user.click(screen.getByRole('link', { name: 'Wetter' }));
    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    expect((await screen.findAllByText('40 °F')).length).toBeGreaterThan(0);
    await waitFor(() => expect(forecastRequests).toBe(1));
  });

  it('b) Theme: „Dunkel" setzt data-theme, „System" entfernt das Attribut', async () => {
    const user = userEvent.setup();
    renderSettingsPage();

    await user.click(screen.getByRole('radio', { name: 'Dunkel' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));

    await user.click(screen.getByRole('radio', { name: 'System' }));
    await waitFor(() => expect(document.documentElement).not.toHaveAttribute('data-theme'));
  });

  it('c) Cache leeren: Statusmeldung, readCache null, gespeicherte Orte bleiben', async () => {
    const user = userEvent.setup();
    seedPlaces();
    await writeCache('ort-1', 'forecast', forecastFixture);
    expect(await readCache('ort-1', 'forecast')).not.toBeNull();

    renderSettingsPage();
    await user.click(screen.getByRole('button', { name: 'Cache leeren' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Cache geleert.');
    await expect(readCache('ort-1', 'forecast')).resolves.toBeNull();
    expect(localStorage.getItem(PLACES_STORAGE_KEY)).toContain('Berlin');
  });

  it('d) Version, Info-Links und 12-Stunden-Umschaltung', async () => {
    const user = userEvent.setup();
    seedPlaces();
    renderSettingsPage();

    expect(screen.getByRole('heading', { name: 'Über' })).toBeInTheDocument();
    expect(screen.getByText(/Version\s*\S+/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quellen & Datenschutz' })).toHaveAttribute(
      'href',
      '#/info/quellen',
    );
    expect(screen.getByRole('link', { name: 'Unsicherheit erklärt' })).toHaveAttribute(
      'href',
      '#/info/unsicherheit',
    );

    await user.click(screen.getByRole('checkbox', { name: '12-Stunden-Uhr' }));
    expect(loadSettings().hour12).toBe(true);

    await user.click(screen.getByRole('link', { name: 'Wetter' }));
    expect(await screen.findByRole('heading', { name: 'Berlin' })).toBeInTheDocument();
    expect((await screen.findAllByText(/AM|PM/)).length).toBeGreaterThan(0);
  });
});
