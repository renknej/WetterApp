import { expect, test } from '@playwright/test';
import { expectWeatherLoaded, gotoWeather, mockApis, seedBerlin } from './helpers';

test.describe('Einstellungen', () => {
  test('°F und dunkles Theme ohne neue Forecast-Anfrage, Persistenz, Cache leeren', async ({
    page,
  }) => {
    const mock = await mockApis(page);
    await seedBerlin(page);

    await gotoWeather(page, 'geo:2867784');
    await expectWeatherLoaded(page, 'Berlin');
    await expect(page.getByText('4 °C').first()).toBeVisible();
    const forecastBefore = mock.forecastRequests();

    await page.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible();
    await page.getByRole('radio', { name: '°F' }).check();
    await page.getByRole('radio', { name: 'Dunkel' }).check();
    await page.getByRole('link', { name: 'Wetter' }).click();

    await expect(page).toHaveURL(/#\/ort\/geo%3A2867784/);
    await expect(page.getByText('40 °F').first()).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(mock.forecastRequests()).toBe(forecastBefore);

    await page.reload();
    await expect(page.getByText('40 °F').first()).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('link', { name: 'Einstellungen' }).click();
    await page.getByRole('button', { name: 'Cache leeren' }).click();
    await expect(page.getByText('Cache geleert.')).toBeVisible();
  });
});
