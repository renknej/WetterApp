import { expect, test } from '@playwright/test';
import { expectWeatherLoaded, gotoWeather, mockApis, seedBerlin } from './helpers';

test.describe('Fehlerbehandlung und Offline', () => {
  test('Forecast 500 zuerst, dann 200: Fehler mit „Erneut versuchen“', async ({ page }) => {
    // Drei Fehlversuche: Initial + 2 automatische Wiederholungen der Query.
    await mockApis(page, {
      forecastStatus: (attempt) => (attempt <= 3 ? 500 : 200),
    });
    await seedBerlin(page);

    await gotoWeather(page, 'geo:2867784');
    await expect(page.getByText('Wetterdaten konnten nicht geladen werden.')).toBeVisible();
    await page.getByRole('button', { name: 'Erneut versuchen' }).first().click();
    await expectWeatherLoaded(page, 'Berlin');
    await expect(page.getByText('4 °C').first()).toBeVisible();
  });

  test('Air Quality 500, Forecast 200: Kernwetter bleibt sichtbar', async ({ page }) => {
    await mockApis(page, { airQualityStatus: 500 });
    await seedBerlin(page);

    await gotoWeather(page, 'geo:2867784');
    await expectWeatherLoaded(page, 'Berlin');
    await expect(page.getByRole('heading', { name: '10-Tage-Vorhersage' })).toBeVisible();

    // Luftqualität wird erst im Details-Sheet angezeigt; der Fehler bleibt dort sichtbar,
    // während das Kernwetter (Hero, Vorhersage) weiterhin steht.
    await page.getByRole('button', { name: /AQI/ }).click();
    await expect(page.getByRole('dialog', { name: 'Details' })).toBeVisible();
    await expect(page.getByText('Luftqualität konnte nicht geladen werden.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Berlin' })).toBeVisible();
  });

  test('Offline-Reload zeigt App-Shell und letzte Daten aus dem Cache', async ({
    context,
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === 'webkit',
      'Offline-Reload mit Service Worker in WebKit ist instabil – Chromium ist maßgeblich.',
    );
    await mockApis(page);
    await seedBerlin(page);

    await gotoWeather(page, 'geo:2867784');
    await expectWeatherLoaded(page, 'Berlin');
    await page.waitForFunction(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const registration = await navigator.serviceWorker.ready;
      return registration !== undefined;
    });
    await page.waitForFunction(async () => {
      const databases = await indexedDB.databases();
      return databases.length > 0;
    });

    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Berlin' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Karte', exact: true })).toBeVisible();
      await expect(page.getByText('4 °C').first()).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
});
