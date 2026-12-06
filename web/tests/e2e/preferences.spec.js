import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn } from './session.js';

async function expectNoAxeViolation(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

// The store is connected to the recommendation mock (mocks/reco-mock).
test.describe('first visit, preferences and my data', () => {
  test('a new villager declares an allergy, then sees it on a product', async ({ page }) => {
    await signIn(page, 'V-0004');
    await page.goto('/');
    await page.getByRole('link', { name: 'Régler ma boutique' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Réglez votre boutique' })).toBeVisible();
    await page.getByRole('checkbox', { name: /Lait/ }).check();
    await page.getByRole('checkbox', { name: /Boulangerie/ }).check();
    await page.getByRole('button', { name: 'Commencer mes courses' }).click();
    await expect(page.getByText('Votre boutique est prête.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Régler ma boutique' })).toHaveCount(0);

    await page.goto('/products/FS-0016');
    await expect(page.getByRole('alert')).toContainText('Contient : lait');
  });

  test('larger text and buttons apply to the whole store', async ({ page }) => {
    await signIn(page);
    await page.goto('/account');
    await page.getByRole('switch', { name: /Texte plus grand/ }).check();
    await page.getByRole('switch', { name: /Boutons plus grands/ }).check();
    await expect(page.locator('html')).toHaveClass(/large-text/);
    await expect(page.locator('html')).toHaveClass(/large-buttons/);
    await page.goto('/aisles');
    await expect(page.locator('html')).toHaveClass(/large-text/);
  });

  test('a villager erases their data after a confirmation', async ({ page }) => {
    await signIn(page, 'V-0005');
    await page.goto('/account');
    await page.getByRole('checkbox', { name: /Sésame/ }).check();
    await page.getByRole('button', { name: 'Enregistrer mes préférences' }).click();
    await expect(page.getByText('Préférences enregistrées.')).toBeVisible();

    await page.getByRole('main').getByRole('link', { name: /Mes données/ }).click();
    await expect(page.getByText('Sésame')).toBeVisible();
    await page.getByRole('button', { name: 'Effacer mes données' }).click();
    await page.getByRole('button', { name: 'Oui, tout effacer' }).click();
    await expect(page.getByText(/Vos données sont effacées/)).toBeVisible();
    await expect(page.getByText('Sésame')).toHaveCount(0);
  });

  for (const path of ['/welcome', '/account', '/account/data']) {
    test(`has no accessibility violation found by axe-core on ${path}`, async ({ page }) => {
      await signIn(page);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoAxeViolation(page);
    });
  }
});
