import { expect, type Page } from '@playwright/test';
import {
  airQualityFixture,
  dwdWarningsFixture,
  ensembleFixture,
  forecastFixture,
  geocodingResults,
  mapStyleFixture,
  pollenFixture,
  transparentPngBuffer,
  wmsCapabilitiesXml,
} from './fixtures';

export const BERLIN_PLACE = {
  id: 'geo:2867784',
  kind: 'search',
  name: 'Berlin',
  admin1: 'Berlin',
  country: 'Deutschland',
  countryCode: 'DE',
  latitude: 52.52,
  longitude: 13.405,
  timezone: 'Europe/Berlin',
  createdAt: 1_700_000_000_000,
};

export const HAMBURG_PLACE = {
  id: 'geo:6549590',
  kind: 'search',
  name: 'Hamburg',
  admin1: 'Hamburg',
  country: 'Deutschland',
  countryCode: 'DE',
  latitude: 53.5511,
  longitude: 9.9937,
  timezone: 'Europe/Berlin',
  createdAt: 1_700_000_100_000,
};

export interface MockApisOptions {
  /** Status je Versuch (1-basiert) für die Forecast-Antwort; Standard: immer 200. */
  forecastStatus?: (attempt: number) => number;
  /** Fester HTTP-Status für Air-Quality- und Pollen-Antworten. */
  airQualityStatus?: number;
  /** Fester HTTP-Status für die DWD-WFS-Antwort. */
  dwdWfsStatus?: number;
}

export interface MockApisHandle {
  /** Anzahl der Forecast-Anfragen seit `mockApis` (inkl. Fehlversuche). */
  forecastRequests: () => number;
  unknownRequests: () => string[];
}

export async function mockApis(page: Page, options: MockApisOptions = {}): Promise<MockApisHandle> {
  let forecastAttempts = 0;
  const unknownRequests: string[] = [];

  // Fallback zuerst registrieren: Playwright wendet zuletzt registrierte
  // Routen zuerst an, die spezifischen Handler unten greifen also zuerst.
  await page.route('https://**/*', async (route) => {
    const url = route.request().url();
    unknownRequests.push(url);
    console.log(`[e2e] Unbekannte externe HTTPS-Anfrage abgebrochen: ${url}`);
    await route.abort();
  });

  await page.route('https://api.open-meteo.com/**', async (route) => {
    forecastAttempts += 1;
    const status = options.forecastStatus ? options.forecastStatus(forecastAttempts) : 200;
    if (status !== 200) {
      await route.fulfill({ status, body: 'Fehler' });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(forecastFixture) });
  });

  await page.route('https://ensemble-api.open-meteo.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(ensembleFixture),
    });
  });

  await page.route('https://geocoding-api.open-meteo.com/**', async (route) => {
    const url = new URL(route.request().url());
    const query = (url.searchParams.get('name') ?? '').toLowerCase();
    const results =
      query === ''
        ? []
        : geocodingResults.filter((result) => result.name.toLowerCase().includes(query));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(results.length > 0 ? { results } : {}),
    });
  });

  await page.route('https://api.bigdatacloud.net/data/reverse-geocode-client**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        countryCode: 'DE',
        countryName: 'Deutschland',
        principalSubdivision: 'Berlin',
      }),
    });
  });

  await page.route('https://air-quality-api.open-meteo.com/**', async (route) => {
    if (options.airQualityStatus !== undefined && options.airQualityStatus !== 200) {
      await route.fulfill({ status: options.airQualityStatus, body: 'Fehler' });
      return;
    }
    const url = new URL(route.request().url());
    const current = url.searchParams.get('current') ?? '';
    const body = current.includes('pollen') ? pollenFixture : airQualityFixture;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });

  await page.route('https://maps.dwd.de/geoserver/ows**', async (route) => {
    const url = new URL(route.request().url());
    if ((url.searchParams.get('request') ?? '').toLowerCase() === 'getcapabilities') {
      await route.fulfill({
        status: 200,
        contentType: 'text/xml',
        body: '<?xml version="1.0" encoding="UTF-8"?><WFS_Capabilities version="2.0.0"></WFS_Capabilities>',
      });
      return;
    }
    if (options.dwdWfsStatus !== undefined && options.dwdWfsStatus !== 200) {
      await route.fulfill({ status: options.dwdWfsStatus, body: 'Fehler' });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(dwdWarningsFixture),
    });
  });

  await page.route('https://maps.dwd.de/geoserver/dwd/wms**', async (route) => {
    const url = new URL(route.request().url());
    const request = (url.searchParams.get('request') ?? '').toLowerCase();
    if (request === 'getcapabilities') {
      await route.fulfill({
        status: 200,
        contentType: 'application/xml',
        body: wmsCapabilitiesXml,
      });
      return;
    }
    if (request === 'getmap') {
      await route.fulfill({ status: 200, contentType: 'image/png', body: transparentPngBuffer });
      return;
    }
    await route.fulfill({ status: 200, body: '' });
  });

  await page.route('https://tiles.openfreemap.org/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/styles/positron')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mapStyleFixture),
      });
      return;
    }
    await route.fulfill({ status: 204, body: '' });
  });

  return {
    forecastRequests: () => forecastAttempts,
    unknownRequests: () => [...unknownRequests],
  };
}

/** Sät Orte in `localStorage` (Struktur aus `placesStore`), vor dem ersten Laden. */
export async function seedPlaces(
  page: Page,
  places: Array<Record<string, unknown>>,
  activeId?: string,
): Promise<void> {
  await page.addInitScript(
    ({ places: seeded, activeId: seededActiveId }) => {
      window.localStorage.setItem(
        'wetter.places.v1',
        JSON.stringify({ places: seeded, activeId: seededActiveId ?? seeded[0]?.['id'] ?? null }),
      );
    },
    { places, activeId },
  );
}

export async function seedBerlin(page: Page): Promise<void> {
  await seedPlaces(page, [BERLIN_PLACE]);
}

export function hashUrl(hash: string): string {
  return `/WetterApp/#${hash}`;
}

export async function gotoWeather(page: Page, placeId: string): Promise<void> {
  await page.goto(hashUrl(`/ort/${placeId}`));
}

export async function expectWeatherLoaded(page: Page, placeName: string): Promise<void> {
  await expect(page.getByRole('heading', { name: placeName })).toBeVisible();
  await expect(page.getByText(/°[CF]/).first()).toBeVisible();
}
