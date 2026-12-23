import { expect, test } from '@playwright/test';
import { hashUrl, mockApis, seedBerlin } from './helpers';

test.describe('Großes Wetterbild', () => {
  test.beforeEach(async ({ page }) => {
    await mockApis(page);
    await seedBerlin(page);
  });

  test('Wetterlage: Chips, Legende, Attributionen, Karte oder Fallback', async ({ page }) => {
    await page.goto(hashUrl('/karte/lage'));
    await expect(page.getByRole('heading', { name: 'Großes Wetterbild' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Wetterlage/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Radar \(Deutschland\)/ })).toBeVisible();
    await expect(page.getByText('OpenFreeMap')).toBeVisible();
    await expect(page.getByText('Deutscher Wetterdienst (DWD), CC BY 4.0').first()).toBeVisible();

    const legendButton = page.getByRole('button', { name: 'Legende' });
    await legendButton.click();
    await expect(legendButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Isobaren (Bodendruck, hPa)')).toBeVisible();
    await expect(page.getByText('Niederschlag 3 h (mm)')).toBeVisible();

    await expect
      .poll(async () =>
        page.locator('canvas, img[alt^="Wetterkarte:"]').count(),
      )
      .toBeGreaterThan(0);
  });

  test('Radar: URL, Deutschland-Hinweis, Jetzt-Button, kein Auto-Play', async ({ page }) => {
    await page.goto(hashUrl('/karte/lage'));
    await expect(page.getByRole('heading', { name: 'Großes Wetterbild' })).toBeVisible();

    await page.getByRole('button', { name: /Radar \(Deutschland\)/ }).click();
    await expect(page).toHaveURL(/#\/karte\/radar/);

    const legendButton = page.getByRole('button', { name: 'Legende' });
    if ((await legendButton.getAttribute('aria-expanded')) !== 'true') {
      await legendButton.click();
    }
    await expect(page.getByText('Nur für Deutschland verfügbar')).toBeVisible();

    await expect(page.getByRole('button', { name: 'Jetzt' })).toBeVisible();

    const playButton = page.getByRole('button', { name: 'Abspielen' });
    if (await playButton.isVisible().catch(() => false)) {
      await expect(playButton).toHaveAttribute('aria-pressed', 'false');
      await page.waitForTimeout(1500);
      await expect(playButton).toHaveAttribute('aria-pressed', 'false');
    }
  });
});
