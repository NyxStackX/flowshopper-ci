import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn } from './session.js';

// The store is connected to the recommendation mock (mocks/reco-mock), shopping as V-0003.
test.describe('suggestions', () => {
  test.beforeEach(async ({ page }) => { await signIn(page); });

  test('popular products need no consent, personal ones do', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: "Populaires sur l'île" })).toBeVisible();
    await expect(page.getByText(/Acheté par \d+ villageois ce mois-ci/).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: "N'oubliez pas" })).toHaveCount(0);

    await page.getByRole('button', { name: 'Activer les suggestions personnelles' }).click();
    await expect(page.getByRole('heading', { name: "N'oubliez pas" })).toBeVisible();
    await expect(page.getByText(/Acheté dans \d+ de vos \d+ dernières commandes/).first()).toBeVisible();
  });

  test('"Not now" hides a suggestion', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Activer les suggestions personnelles' }).click();
    const section = page.getByRole('region', { name: "N'oubliez pas" });
    const firstName = section.locator('.card__name').first();
    await expect(firstName).toBeVisible();
    const name = await firstName.innerText();
    await section.locator('.card').first().getByRole('button', { name: /^Pas maintenant/ }).click();
    await expect(section.locator('.card__name', { hasText: name })).toHaveCount(0);
  });

  test('"Redo my usual cart" fills the cart, then lets the villager check it', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Activer les suggestions personnelles' }).click();
    await page.getByRole('button', { name: 'Refaire mon panier habituel' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Votre panier' })).toBeVisible();
    await expect(page.getByText(/ajoutés?\. Vérifiez votre panier avant de payer\./)).toBeVisible();
    expect(await page.locator('.cart__line').count()).toBeGreaterThan(0);
  });

  test('home page with suggestions has no accessibility violation found by axe-core', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Activer les suggestions personnelles' }).click();
    await expect(page.getByRole('heading', { name: "N'oubliez pas" })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
