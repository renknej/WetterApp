import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GEOCODING_BASE_URL } from '../../api/endpoints';
import { geocodingFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { PlaceSearch } from './PlaceSearch';

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSelect = vi.fn();
  render(createElement(PlaceSearch, { onSelect }), { wrapper: wrapper(client) });
  return { onSelect };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('PlaceSearch', () => {
  it('löst bei 1 Zeichen keine Anfrage aus und zeigt keine Treffer', async () => {
    let requests = 0;
    server.use(
      http.get(GEOCODING_BASE_URL, () => {
        requests += 1;
        return HttpResponse.json(geocodingFixture);
      }),
    );
    const user = userEvent.setup();
    renderSearch();
    expect(screen.getByText('Mindestens 2 Zeichen eingeben')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Ort oder Postleitzahl suchen'), 'B');
    await sleep(400);
    expect(requests).toBe(0);
    expect(screen.queryByRole('button', { name: /Berlin/ })).not.toBeInTheDocument();
  });

  it('zeigt nach Debounce bei 3 Zeichen Treffer', async () => {
    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByLabelText('Ort oder Postleitzahl suchen'), 'Ber');
    expect(await screen.findByRole('button', { name: /Berlin/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bern/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Berlin/ })).toHaveTextContent('Deutschland');
  });

  it('liefert bei Auswahl einen Place mit id geo:…', async () => {
    const user = userEvent.setup();
    const { onSelect } = renderSearch();
    await user.type(screen.getByLabelText('Ort oder Postleitzahl suchen'), 'Ber');
    await user.click(await screen.findByRole('button', { name: /Berlin/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'geo:2867784',
        kind: 'search',
        name: 'Berlin',
        admin1: 'Berlin',
        country: 'Deutschland',
        countryCode: 'DE',
        latitude: 52.52437,
        longitude: 13.41053,
        timezone: 'Europe/Berlin',
      }),
    );
    expect(onSelect.mock.calls[0][0].createdAt).toEqual(expect.any(Number));
  });

  it('zeigt bei leerer Antwort „Keine Orte gefunden.“', async () => {
    server.use(http.get(GEOCODING_BASE_URL, () => HttpResponse.json({ generationtime_ms: 1 })));
    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByLabelText('Ort oder Postleitzahl suchen'), 'Ber');
    expect(await screen.findByText('Keine Orte gefunden.')).toBeInTheDocument();
  });

  it('zeigt bei 500 einen Fehler und Retry lädt erneut', async () => {
    server.use(http.get(GEOCODING_BASE_URL, () => HttpResponse.json({}, { status: 500 })));
    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByLabelText('Ort oder Postleitzahl suchen'), 'Ber');
    expect(await screen.findByText('Suche fehlgeschlagen.')).toBeInTheDocument();
    server.use(http.get(GEOCODING_BASE_URL, () => HttpResponse.json(geocodingFixture)));
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByRole('button', { name: /Berlin/ })).toBeInTheDocument();
  });

  it('zeigt während des Ladens „Suche läuft …“', async () => {
    server.use(
      http.get(GEOCODING_BASE_URL, async () => {
        await sleep(150);
        return HttpResponse.json(geocodingFixture);
      }),
    );
    const user = userEvent.setup();
    renderSearch();
    await user.type(screen.getByLabelText('Ort oder Postleitzahl suchen'), 'Ber');
    await waitFor(() => expect(screen.getByText('Suche läuft …')).toBeInTheDocument());
    expect(await screen.findByRole('button', { name: /Berlin/ })).toBeInTheDocument();
  });
});
