import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DEMO_PASSWORD, signIn, signInStaff } from './session.js';

async function expectNoAxeViolation(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

// Without Stripe keys, the store uses its test payment page: same server path as Stripe.
test.describe('order, payment and back-office', () => {
  test('a visitor fills a cart, signs in to pay, and the order is confirmed live', async ({ page }) => {
    await page.goto('/aisles/Bakery');
    await page.getByRole('button', { name: /^Ajouter .* au panier$/ }).first().click();
    await page.getByRole('link', { name: /^Panier 1/ }).click();
    await page.getByRole('button', { name: /^Payer [\d,\s]+€$/ }).click();

    // Paying needs an account: the sign-in page keeps the cart and comes back to it.
    await expect(page.getByRole('heading', { level: 1, name: 'Connexion' })).toBeVisible();
    await expectNoAxeViolation(page);
    await page.getByLabel('Identifiant villageois').fill('V-0003');
    await page.getByLabel('Mot de passe', { exact: true }).fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Votre panier' })).toBeVisible();
    await page.getByRole('button', { name: /^Payer [\d,\s]+€$/ }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Paiement test' })).toBeVisible();
    await expectNoAxeViolation(page);
    await page.getByRole('button', { name: /^Payer .* \(test\)$/ }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Commande confirmée' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Panier 0/ })).toBeVisible();
    await expectNoAxeViolation(page);
  });

  test('a declined card keeps the cart', async ({ page }) => {
    await signIn(page, 'V-0004');
    await page.goto('/aisles/Frozen');
    await page.getByRole('button', { name: /^Ajouter .* au panier$/ }).first().click();
    await page.goto('/cart');
    await page.getByRole('button', { name: /^Payer [\d,\s]+€$/ }).click();
    await page.getByRole('button', { name: 'Simuler une carte refusée' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Paiement non abouti' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Panier 1/ })).toBeVisible();
  });

  test('the back-office shows a new order without reloading', async ({ page, browser }, testInfo) => {
    await signInStaff(page);
    await page.goto('/backoffice');
    await expect(page.getByRole('heading', { level: 1, name: 'Ventes et stock' })).toBeVisible();
    const paid = page.locator('.tile', { hasText: 'Commandes payées' }).locator('.tile__value');
    const before = Number(await paid.innerText());

    // The villager shops in another browser, with their own session.
    const villager = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    const shop = await villager.newPage();
    await signIn(shop, 'V-0005');
    await shop.goto('/aisles/Pantry');
    await shop.getByRole('button', { name: /^Ajouter .* au panier$/ }).first().click();
    await shop.goto('/cart');
    await shop.getByRole('button', { name: /^Payer [\d,\s]+€$/ }).click();
    await shop.getByRole('button', { name: /^Payer .* \(test\)$/ }).click();
    await expect(shop.getByRole('heading', { level: 1, name: 'Commande confirmée' })).toBeVisible();

    await expect(paid).toHaveText(String(before + 1));
  });

  for (const [path, title] of [['/backoffice', 'Ventes et stock'], ['/backoffice/villagers', 'Données villageois'], ['/backoffice/data-flow', 'Flux de données'], ['/backoffice/recommendations', 'Recommandations et usage']]) {
    test(`has no accessibility violation found by axe-core on ${path}`, async ({ page }) => {
      await signInStaff(page);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expectNoAxeViolation(page);
    });
  }

  test('the back-office asks for its password', async ({ page }) => {
    await page.goto('/backoffice');
    await expect(page.getByRole('heading', { level: 1, name: 'Back-office' })).toBeVisible();
    await expectNoAxeViolation(page);
    await page.getByLabel('Mot de passe du back-office').fill('test-backoffice');
    await page.getByRole('button', { name: 'Entrer' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ventes et stock' })).toBeVisible();
  });
});
