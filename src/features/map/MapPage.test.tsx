import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wmsCapabilitiesXml } from '../../test/fixtures';
import { server } from '../../test/server';
import MapPage from './MapPage';

const webglMock = vi.hoisted(() => ({ value: true }));

vi.mock('./webgl', () => ({
  supportsWebGL2: () => webglMock.value,
}));

vi.mock('./BigPictureMap', () => ({
  default: function MapStub(props: { layer: { id: string }; frameTimeSec: number | null }) {
    return (
      <div
        data-testid="map-stub"
        data-layer={props.layer.id}
        data-time={props.frameTimeSec ?? ''}
      />
    );
  },
}));

const isCapabilitiesRequest = ({ request }: { request: Request }): boolean =>
  new URL(request.url).searchParams.get('request') === 'GetCapabilities';

function capabilitiesResponse() {
  return HttpResponse.text(wmsCapabilitiesXml, {
    headers: { 'Content-Type': 'application/xml' },
  });
}

function renderMapPage(initialPath: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/karte/:layer?" element={<MapPage />} />
          <Route path="/" element={<p>Wetter-Home</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  webglMock.value = true;
});

afterEach(() => {
  localStorage.clear();
  webglMock.value = true;
});

describe('MapPage', () => {
  it('/karte/lage zeigt Chips, Legende, Zeitleiste, Quellenzeile und Attribution', async () => {
    renderMapPage('/karte/lage');

    expect(await screen.findByRole('heading', { name: 'Großes Wetterbild' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zurück zum Wetter' })).toHaveAttribute('href', '/');
    // LayerChips
    expect(screen.getByRole('navigation', { name: 'Kartenlayer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Wetterlage/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Legende
    expect(screen.getByRole('button', { name: 'Legende' })).toBeInTheDocument();
    // Zeitleiste (Range-Input) nach Capabilities-Load
    expect(await screen.findByRole('slider', { name: 'Zeitschritt' })).toBeInTheDocument();
    expect(screen.getByTestId('map-stub')).toHaveAttribute('data-layer', 'lage');
    // Quellen-/Zeitfensterzeile
    expect(await screen.findByText(/DWD ICON-EU · Wetterlage ·/)).toBeInTheDocument();
    // Attributionslinks
    expect(screen.getByRole('link', { name: /OpenFreeMap/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /OpenFreeMap © OpenMapTiles/ })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Deutscher Wetterdienst \(DWD\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Kartendaten: Deutscher Wetterdienst/)).toBeInTheDocument();
    expect(screen.getByText(/nicht offline gespeichert/)).toBeInTheDocument();
  });

  it('frameTimeSec im Stub entspricht einem Zeitschritt der Fixture', async () => {
    renderMapPage('/karte/lage');
    await screen.findByRole('slider', { name: 'Zeitschritt' });
    const stub = await screen.findByTestId('map-stub');
    const expected = Array.from(
      { length: 9 },
      (_, i) => Math.floor(Date.parse('2026-12-21T00:00:00Z') / 1000) + i * 3 * 3600,
    );
    expect(expected).toContain(Number(stub.getAttribute('data-time')));
  });

  it('Klick auf Chip "Radar (Deutschland)" wechselt Layer und zeigt Deutschland-Hinweis', async () => {
    renderMapPage('/karte/lage');
    await screen.findByRole('slider', { name: 'Zeitschritt' });

    await userEvent.click(screen.getByRole('button', { name: /Radar/ }));

    await waitFor(() => {
      expect(screen.getByTestId('map-stub')).toHaveAttribute('data-layer', 'radar');
    });
    expect(screen.getByRole('button', { name: /Radar/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Radar/ }).textContent).toContain('Deutschland');
    expect(await screen.findByRole('slider', { name: 'Zeitschritt' })).toBeInTheDocument();
  });

  it('Capabilities 500 → Fehler mit Retry; Retry mit Erfolg lädt Zeitleiste', async () => {
    server.use(http.get(isCapabilitiesRequest, () => HttpResponse.text('kaputt', { status: 500 })));
    renderMapPage('/karte/lage');

    expect(await screen.findByText('Layer derzeit nicht verfügbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument();

    server.use(http.get(isCapabilitiesRequest, () => capabilitiesResponse()));
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    expect(await screen.findByRole('slider', { name: 'Zeitschritt' })).toBeInTheDocument();
    expect(screen.queryByText('Layer derzeit nicht verfügbar')).not.toBeInTheDocument();
  });

  it('supportsWebGL2 false → img-Fallback und Chips bleiben', async () => {
    webglMock.value = false;
    renderMapPage('/karte/lage');
    await screen.findByRole('slider', { name: 'Zeitschritt' });

    const img = await screen.findByRole('img');
    expect(img).toHaveAttribute('src', expect.stringContaining('GetMap'));
    expect(
      within(screen.getByRole('navigation', { name: 'Kartenlayer' })).getAllByRole('button'),
    ).toHaveLength(7);
    expect(screen.queryByTestId('map-stub')).not.toBeInTheDocument();
  });

  it('supportsWebGL2 false bei radar → Text "ohne WebGL2"', async () => {
    webglMock.value = false;
    renderMapPage('/karte/radar');
    await screen.findByRole('slider', { name: 'Zeitschritt' });
    expect(await screen.findByText(/ohne WebGL2/i)).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Kartenlayer' })).getAllByRole('button'),
    ).toHaveLength(7);
  });

  it('unbekannter Layer /karte/quatsch → Wetterlage', async () => {
    renderMapPage('/karte/quatsch');
    expect(await screen.findByRole('heading', { name: 'Großes Wetterbild' })).toBeInTheDocument();
    await screen.findByRole('slider', { name: 'Zeitschritt' });
    expect(screen.getByTestId('map-stub')).toHaveAttribute('data-layer', 'lage');
    expect(screen.getByRole('button', { name: /Wetterlage/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('warnungen zeigt "Aktueller Stand" ohne Zeitleiste', async () => {
    renderMapPage('/karte/warnungen');
    expect(await screen.findByText('Aktueller Stand')).toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: 'Zeitschritt' })).not.toBeInTheDocument();
    expect(screen.getByTestId('map-stub')).toHaveAttribute('data-layer', 'warnungen');
  });
});
