import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RAINVIEWER_MAPS_URL } from '../../api/endpoints';
import { clearRadarMapsCache } from '../../api/radar';
import { rainViewerMapsFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import MapPage from './MapPage';

const webglMock = vi.hoisted(() => ({ value: true }));

vi.mock('./webgl', () => ({
  supportsWebGL2: () => webglMock.value,
}));

vi.mock('./BigPictureMap', () => ({
  default: function MapStub(props: { host: string; path: string | null }) {
    return (
      <div data-testid="map-stub" data-host={props.host} data-path={props.path ?? ''} />
    );
  },
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-probe">{location.pathname}</div>;
}

function renderAt(initialPath: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <LocationProbe />
        <Routes>
          <Route path="/karte" element={<MapPage />} />
          <Route path="/karte/:layer" element={<MapPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  clearRadarMapsCache();
  localStorage.clear();
});

describe('MapPage', () => {
  it('zeigt Reginradar, Zeitleiste und Radar-Quelle', async () => {
    renderAt('/karte');

    expect(screen.getByRole('heading', { name: 'Regenradar' })).toBeInTheDocument();
    // Zeitleiste erscheint, sobald die Radar-Metadaten geladen sind.
    await screen.findByRole('button', { name: 'Jetzt' });

    const stub = screen.getByTestId('map-stub');
    expect(stub).toHaveAttribute('data-host', 'https://tilecache.rainviewer.com');
    expect(stub.getAttribute('data-path')).not.toBe('');

    // Quellenhinweise.
    expect(screen.getByText('OpenFreeMap © OpenMapTiles · Data from OpenStreetMap')).toBeInTheDocument();
    expect(screen.getByText('Regenradar: RainViewer')).toBeInTheDocument();
  });

  it('leitet /karte/:layer auf /karte um', async () => {
    renderAt('/karte/lage');
    await waitFor(() =>
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/karte'),
    );
    expect(screen.getByRole('heading', { name: 'Regenradar' })).toBeInTheDocument();
  });

  it('zeigt bei fehlgeschlagenen Metadaten einen Hinweis und behält die Basiskarte', async () => {
    server.use(http.get(RAINVIEWER_MAPS_URL, () => HttpResponse.text('kaputt', { status: 500 })));
    renderAt('/karte');

    expect(await screen.findByRole('alert')).toHaveTextContent('Radar derzeit nicht verfügbar');
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument();

    // Basiskarte ohne Radar bleibt sichtbar (kein Pfad).
    const stub = screen.getByTestId('map-stub');
    expect(stub).toHaveAttribute('data-path', '');
  });

  it('lädt nach Klick auf „Erneut versuchen“ die Frames nach', async () => {
    server.use(http.get(RAINVIEWER_MAPS_URL, () => HttpResponse.text('kaputt', { status: 500 })));
    const user = userEvent.setup();
    renderAt('/karte');

    await screen.findByRole('alert');
    server.use(http.get(RAINVIEWER_MAPS_URL, () => HttpResponse.json(rainViewerMapsFixture)));

    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    await screen.findByRole('button', { name: 'Jetzt' });
    expect(screen.getByTestId('map-stub').getAttribute('data-path')).not.toBe('');
  });
});
