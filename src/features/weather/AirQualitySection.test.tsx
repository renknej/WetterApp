import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { http, HttpResponse, type DefaultBodyType } from 'msw';
import { describe, expect, it } from 'vitest';
import { AIR_QUALITY_BASE_URL } from '../../api/endpoints';
import { airQualityFixture, pollenFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { AirQualitySection } from './AirQualitySection';

function renderSection(placeId: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(
    createElement(AirQualitySection, {
      place: { id: placeId, latitude: 52.52, longitude: 13.405 },
      settings: DEFAULT_SETTINGS,
    }),
    { wrapper },
  );
}

function airHandler(
  airResponse: () => HttpResponse<DefaultBodyType>,
  pollenResponse: () => HttpResponse<DefaultBodyType> = () => HttpResponse.json(pollenFixture),
) {
  return http.get(AIR_QUALITY_BASE_URL, ({ request }) => {
    const current = new URL(request.url).searchParams.get('current') ?? '';
    return current.includes('pollen') ? pollenResponse() : airResponse();
  });
}

describe('AirQualitySection', () => {
  it('zeigt EU-AQI-Zahl, Kategorie, Schadstoffbalken und Quellenhinweis', async () => {
    renderSection('air-basic');

    expect(await screen.findByRole('heading', { name: 'Luftqualität' })).toBeInTheDocument();
    expect(await screen.findByText('42')).toBeInTheDocument();
    expect(screen.getByText('mäßig')).toBeInTheDocument();
    expect(screen.getByText('Europäischer Luftqualitätsindex (CAMS)')).toBeInTheDocument();
    expect(screen.getByText('11,2 µg/m³')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'PM2,5: 11,2 µg/m³' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'PM10: 18,4 µg/m³' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ozon: 84,5 µg/m³' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'CO: 312 µg/m³' })).toBeInTheDocument();
    expect(screen.getByText(/Quelle: CAMS \(Copernicus\) über/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open-Meteo' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
  });

  it('zeigt den Pollen-Unterabschnitt mit Stufen, wenn Pollenwerte geliefert werden', async () => {
    renderSection('air-pollen');

    expect(await screen.findByRole('heading', { name: 'Pollen' })).toBeInTheDocument();
    expect(screen.getByText('Erle: 5 (niedrig)')).toBeInTheDocument();
    expect(screen.getByText('Birke: 25 (mittel)')).toBeInTheDocument();
    expect(screen.getByText('Gräser: 75 (hoch)')).toBeInTheDocument();
    expect(screen.getByText('Ambrosia: 0 (niedrig)')).toBeInTheDocument();
  });

  it('blendet den Pollen-Unterabschnitt bei null-Werten aus', async () => {
    let pollenCalls = 0;
    server.use(
      airHandler(
        () => HttpResponse.json(airQualityFixture),
        () => {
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
        },
      ),
    );

    renderSection('air-pollen-null');

    expect(await screen.findByText('42')).toBeInTheDocument();
    await waitFor(() => expect(pollenCalls).toBeGreaterThan(0));
    expect(screen.queryByRole('heading', { name: 'Pollen' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Gräser:/)).not.toBeInTheDocument();
  });

  it('zeigt bei Fehler „Erneut versuchen“ und lädt danach erfolgreich', async () => {
    const user = userEvent.setup();
    server.use(airHandler(() => new HttpResponse(null, { status: 500 })));

    renderSection('air-error');

    expect(
      await screen.findByText('Luftqualität konnte nicht geladen werden.'),
    ).toBeInTheDocument();

    server.use(airHandler(() => HttpResponse.json(airQualityFixture)));
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    expect(await screen.findByText('42')).toBeInTheDocument();
    expect(screen.getByText('mäßig')).toBeInTheDocument();
  });
});
