import { expect, test } from '@playwright/test';
import { expectWeatherLoaded, mockApis } from './helpers';

test.describe('Erststart ohne gespeicherte Orte', () => {
  test('Suche nach „Ber“, Auswahl Berlin, Wetter-Seite und Persistenz', async ({ page }) => {
    await mockApis(page);

    await page.goto('/WetterApp/');
    await expect(page.getByRole('heading', { name: 'Wetter' })).toBeVisible();
    await expect(page.getByLabel('Ort oder Postleitzahl suchen')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Meinen Standort verwenden' })).toBeVisible();

    await page.getByLabel('Ort oder Postleitzahl suchen').fill('Ber');
    await expect(page.getByRole('button', { name: /^Berlin,/ })).toBeVisible();
    await page.getByRole('button', { name: /^Berlin,/ }).click();

    await expect(page).toHaveURL(/#\/ort\//);
    await expectWeatherLoaded(page, 'Berlin');
    await expect(page.getByText('4 °C').first()).toBeVisible();

    await page.reload();
    await expectWeatherLoaded(page, 'Berlin');
  });

  test('Geolokalisierung speichert „Mein Standort“', async ({ context, page }) => {
    await mockApis(page);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 52.52, longitude: 13.405 });

    await page.goto('/WetterApp/');
    await page.getByRole('button', { name: 'Meinen Standort verwenden' }).click();

    await expect(page).toHaveURL(/#\/ort\/here/);
    await expectWeatherLoaded(page, 'Mein Standort');
    await expect(page.getByRole('heading', { name: 'Mein Standort' })).toBeVisible();
  });
});
