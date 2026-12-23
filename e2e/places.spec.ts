import { expect, test, type Page } from '@playwright/test';
import { BERLIN_PLACE, HAMBURG_PLACE, hashUrl, mockApis, seedBerlin } from './helpers';

function placeItems(page: Page) {
  return page.locator('li:has(> button[aria-label^="Anzeigen:"])');
}

async function expectPlaceOrder(page: Page, names: string[]): Promise<void> {
  const texts = await placeItems(page).allTextContents();
  expect(texts.map((text) => text.trim().split(/[,\s]/)[0])).toEqual(names);
}

test.describe('Orte verwalten', () => {
  test.beforeEach(async ({ page }) => {
    await mockApis(page);
    await seedBerlin(page);
  });

  test('Hamburg suchen, anzeigen, Reihenfolge ändern, entfernen, Reload', async ({ page }) => {
    await page.goto(hashUrl('/orte'));
    await expect(page.getByRole('heading', { name: 'Orte' })).toBeVisible();
    await expect(page.getByText('1 von 12')).toBeVisible();

    await page.getByLabel('Ort oder Postleitzahl suchen').fill('Hamburg');
    await expect(page.getByRole('button', { name: /^Hamburg,/ })).toBeVisible();
    await page.getByRole('button', { name: /^Hamburg,/ }).click();

    await expect(page.getByText('2 von 12')).toBeVisible();
    await expectPlaceOrder(page, ['Berlin', 'Hamburg']);

    await page.getByRole('button', { name: 'Anzeigen: Hamburg' }).click();
    await expect(page).toHaveURL(/#\/ort\/geo%3A6549590/);
    await expect(page.getByRole('heading', { name: 'Hamburg' })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Orte' })
      .click();
    await expect(page.getByRole('heading', { name: 'Orte' })).toBeVisible();
    await page.getByRole('button', { name: 'Anzeigen: Berlin' }).click();
    await expect(page).toHaveURL(/#\/ort\/geo%3A2867784/);
    await expect(page.getByRole('heading', { name: 'Berlin' })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Orte' })
      .click();
    await page.getByRole('button', { name: 'Nach unten: Berlin' }).click();
    await expectPlaceOrder(page, ['Hamburg', 'Berlin']);

    await page.getByRole('button', { name: 'Entfernen: Hamburg' }).click();
    await expect(page.getByText('1 von 12')).toBeVisible();
    await expectPlaceOrder(page, ['Berlin']);

    await page.reload();
    await expect(page.getByText('1 von 12')).toBeVisible();
    await expectPlaceOrder(page, ['Berlin']);
  });

  test('Seed nutzt die erwarteten Orte', async ({ page }) => {
    await page.goto(hashUrl('/orte'));
    await expect(page.getByText('1 von 12')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Anzeigen: Berlin' })).toBeVisible();
    expect(BERLIN_PLACE.id).toBe('geo:2867784');
    expect(HAMBURG_PLACE.id).toBe('geo:6549590');
  });
});
