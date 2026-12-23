import 'fake-indexeddb/auto';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCache, writeCache } from '../../api/cache';
import { ENSEMBLE_BASE_URL } from '../../api/endpoints';
import type { EnsembleData } from '../../api/ensemble';
import type { ForecastData, Place } from '../../domain/types';
import { server } from '../../test/server';
import { ensembleFixture } from '../../test/fixtures';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { UncertaintyPanel } from './UncertaintyPanel';

const HOUR_MS = 60 * 60 * 1000;

const placeA: Place = {
  id: 'ort-1',
  kind: 'search',
  name: 'Berlin',
  admin1: 'Berlin',
  country: 'Deutschland',
  latitude: 52.52,
  longitude: 13.405,
  timezone: 'Europe/Berlin',
  createdAt: 1_700_000_000,
};

const placeB: Place = {
  id: 'ort-2',
  kind: 'search',
  name: 'München',
  admin1: 'Bayern',
  country: 'Deutschland',
  latitude: 48.137,
  longitude: 11.582,
  timezone: 'Europe/Berlin',
  createdAt: 1_700_000_000,
};

const forecast: ForecastData = {
  latitude: 52.52,
  longitude: 13.405,
  timezone: 'Europe/Berlin',
  utcOffsetSeconds: 3600,
  current: {
    time: 1767000000,
    temperatureC: 4.2,
    relativeHumidity: 81,
    apparentTemperatureC: 1.8,
    isDay: true,
    precipitationMm: 0,
    rainMm: 0,
    showersMm: 0,
    snowfallCm: 0,
    weatherCode: 3,
    cloudCover: 92,
    pressureMsl: 1015.4,
    surfacePressure: 1012.1,
    windSpeedKmh: 14.2,
    windDirectionDeg: 240,
    windGustsKmh: 28.6,
  },
  hourly: [],
  minutely15: [],
  daily: [
    {
      time: 1766955600,
      weatherCode: 3,
      temperatureMaxC: 6.4,
      temperatureMinC: 2.3,
      apparentTemperatureMaxC: 3.9,
      apparentTemperatureMinC: 0.1,
      sunrise: 1766979600,
      sunset: 1767007800,
      daylightDurationSec: 28800,
      sunshineDurationSec: 3600,
      uvIndexMax: 1.2,
      precipitationSumMm: 0.2,
      rainSumMm: 0.2,
      showersSumMm: 0,
      snowfallSumCm: 0,
      precipitationHours: 1,
      precipitationProbabilityMax: 30,
      windSpeedMaxKmh: 18.5,
      windGustsMaxKmh: 31.4,
      windDirectionDominantDeg: 240,
    },
    {
      time: 1767042000,
      weatherCode: 51,
      temperatureMaxC: 7.1,
      temperatureMinC: 3.0,
      apparentTemperatureMaxC: 4.4,
      apparentTemperatureMinC: 0.8,
      sunrise: 1767066000,
      sunset: 1767094200,
      daylightDurationSec: 29000,
      sunshineDurationSec: 5400,
      uvIndexMax: 1.5,
      precipitationSumMm: 1.4,
      rainSumMm: 1.4,
      showersSumMm: 0,
      snowfallSumCm: 0,
      precipitationHours: 3,
      precipitationProbabilityMax: 60,
      windSpeedMaxKmh: 17.2,
      windGustsMaxKmh: 29.8,
      windDirectionDominantDeg: 235,
    },
  ],
};

/** Baut eine normalisierte `EnsembleData` (wie von `fetchEnsemble` geliefert). */
function makeEnsembleData(tempOffset = 0): EnsembleData {
  const shift = (values: (number | null)[]) =>
    values.map((value) => (value === null ? null : value + tempOffset));
  const hourly = ensembleFixture.hourly;
  return {
    timezone: 'Europe/Berlin',
    utcOffsetSeconds: 3600,
    time: [...hourly.time],
    members: {
      temperature_2m: [
        shift(hourly.temperature_2m),
        shift(hourly.temperature_2m_member01),
        shift(hourly.temperature_2m_member02),
      ],
      precipitation: [
        [...hourly.precipitation],
        [...hourly.precipitation_member01],
        [...hourly.precipitation_member02],
      ],
      wind_gusts_10m: [
        [...hourly.wind_gusts_10m],
        [...hourly.wind_gusts_10m_member01],
        [...hourly.wind_gusts_10m_member02],
      ],
    },
  };
}

/** Roh-Fixture wie von der API, mit verschobenen Temperaturreihen. */
function makeRawEnsembleFixture(tempOffset: number) {
  const raw = JSON.parse(JSON.stringify(ensembleFixture)) as typeof ensembleFixture;
  for (const key of Object.keys(raw.hourly)) {
    if (!key.startsWith('temperature_2m')) continue;
    const values = raw.hourly[key as keyof typeof raw.hourly];
    if (Array.isArray(values)) {
      raw.hourly[key as keyof typeof raw.hourly] = values.map((value) =>
        value === null ? null : value + tempOffset,
      ) as never;
    }
  }
  return raw;
}

function deleteDatabase(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase('wetter-cache');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

/** Schreibt einen Cache-Eintrag und friert die Systemzeit auf Schreibzeit + Offset ein. */
async function seedCacheAndFreezeTime(
  placeId: string,
  data: EnsembleData,
  offsetMs: number,
): Promise<void> {
  await writeCache(placeId, 'ensemble', data, { timezone: 'Europe/Berlin' });
  const entry = await readCache(placeId, 'ensemble');
  if (!entry) throw new Error(`Kein Cache-Eintrag für ${placeId}`);
  vi.spyOn(Date, 'now').mockReturnValue(entry.fetchedAt + offsetMs);
}

function renderPanel(place: Place) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(
    createElement(UncertaintyPanel, {
      place,
      forecast,
      enabled: true,
      settings: DEFAULT_SETTINGS,
    }),
    { wrapper },
  );
}

beforeEach(async () => {
  localStorage.clear();
  await deleteDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('UncertaintyPanel – Persistenz und Offline', () => {
  it('zeigt 13 h alte Cache-Bänder offline und den Veraltet-Hinweis', async () => {
    server.use(http.get(ENSEMBLE_BASE_URL, () => new HttpResponse(null, { status: 503 })));
    await seedCacheAndFreezeTime(placeA.id, makeEnsembleData(), 13 * HOUR_MS);

    renderPanel(placeA);

    expect(await screen.findByText(/3 Mitglieder des ECMWF-Ensembles/)).toBeInTheDocument();
    expect(await screen.findByText(/älter als 12 Stunden/)).toBeInTheDocument();
    expect(screen.queryByText('Unsicherheit derzeit nicht verfügbar')).not.toBeInTheDocument();
  });

  it('zeigt 1 h alten Cache ohne Veraltet-Hinweis, wenn das Netz ausfällt', async () => {
    server.use(http.get(ENSEMBLE_BASE_URL, () => HttpResponse.error()));
    await seedCacheAndFreezeTime(placeA.id, makeEnsembleData(), HOUR_MS);

    renderPanel(placeA);

    expect(await screen.findByText(/3 Mitglieder des ECMWF-Ensembles/)).toBeInTheDocument();
    expect(screen.queryByText(/älter als 12 Stunden/)).not.toBeInTheDocument();
    expect(screen.queryByText('Unsicherheit derzeit nicht verfügbar')).not.toBeInTheDocument();
  });

  it('zeigt Daten normal, wenn das Cache-Schreiben (Quota) fehlschlägt', async () => {
    const putSpy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });

    renderPanel(placeA);

    expect(await screen.findByText(/3 Mitglieder des ECMWF-Ensembles/)).toBeInTheDocument();
    expect(screen.getByRole('img')).toBeInTheDocument();
    await waitFor(() => expect(putSpy).toHaveBeenCalled());
    expect(screen.queryByText('Unsicherheit derzeit nicht verfügbar')).not.toBeInTheDocument();
  });

  it('wechselt beim Ortswechsel zu den B-Werten und bricht die A-Anfrage ab', async () => {
    let aAborted = false;
    await writeCache(placeA.id, 'ensemble', makeEnsembleData(0), {
      timezone: 'Europe/Berlin',
    });
    await writeCache(placeB.id, 'ensemble', makeEnsembleData(20), {
      timezone: 'Europe/Berlin',
    });
    server.use(
      http.get(ENSEMBLE_BASE_URL, async ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get('latitude') === '52.5200') {
          request.signal.addEventListener(
            'abort',
            () => {
              aAborted = true;
            },
            { once: true },
          );
          await new Promise((resolve) => setTimeout(resolve, 1500));
          return HttpResponse.json(ensembleFixture);
        }
        return HttpResponse.json(makeRawEnsembleFixture(20));
      }),
    );

    const view = renderPanel(placeA);
    // A-Bänder kommen aus dem Cache, lange bevor die verzögerte A-Anfrage endet.
    expect(await screen.findByText(/25–75 %: 5–5 °C/)).toBeInTheDocument();

    view.rerender(
      createElement(UncertaintyPanel, {
        place: placeB,
        forecast,
        enabled: true,
        settings: DEFAULT_SETTINGS,
      }),
    );

    expect(await screen.findByText(/25–75 %: 25–25 °C/)).toBeInTheDocument();
    expect(screen.queryByText(/25–75 %: 5–5 °C/)).not.toBeInTheDocument();
    expect(screen.queryByText('Unsicherheit derzeit nicht verfügbar')).not.toBeInTheDocument();
    await waitFor(() => expect(aAborted).toBe(true), { timeout: 3000 });
  });
});
