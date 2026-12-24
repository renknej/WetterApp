import { expect, test } from '@playwright/test';
import { hashUrl, mockApis, seedBerlin } from './helpers';

test.describe('Regenradar', () => {
  test.beforeEach(async ({ page }) => {
    await mockApis(page);
    await seedBerlin(page);
  });

  test('zeigt Radar, Zeitleiste und Quellenhinweise', async ({ page }) => {
    await page.goto(hashUrl('/karte'));
    await expect(page.getByRole('heading', { name: 'Regenradar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Jetzt' })).toBeVisible();
    await expect(
      page.getByText('OpenFreeMap © OpenMapTiles · Data from OpenStreetMap'),
    ).toBeVisible();
    await expect(page.getByText('Regenradar: RainViewer').first()).toBeVisible();

    // Karte (Canvas) oder Fallback (ohne WebGL2) wird gerendert.
    await expect
      .poll(async () => page.locator('canvas, [data-testid="map-fallback"]').count())
      .toBeGreaterThan(0);
  });

  test('leitet /karte/:layer auf /karte um', async ({ page }) => {
    await page.goto(hashUrl('/karte/lage'));
    await expect(page).toHaveURL(/#\/karte$/);
    await expect(page.getByRole('heading', { name: 'Regenradar' })).toBeVisible();
  });

  test('kein Auto-Play und keine DWD-Anfragen', async ({ page }) => {
    const dwdRequests: string[] = [];
    await page.route('https://maps.dwd.de/**', (route) => {
      dwdRequests.push(route.request().url());
      return route.abort();
    });

    await page.goto(hashUrl('/karte'));
    await expect(page.getByRole('heading', { name: 'Regenradar' })).toBeVisible();

    const playButton = page.getByRole('button', { name: 'Abspielen' });
    if (await playButton.isVisible().catch(() => false)) {
      await expect(playButton).toHaveAttribute('aria-pressed', 'false');
      await page.waitForTimeout(1500);
      await expect(playButton).toHaveAttribute('aria-pressed', 'false');
    }

    expect(dwdRequests).toHaveLength(0);
  });
});
