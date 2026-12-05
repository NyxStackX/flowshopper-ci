import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function axeViolations(page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}

// Runs on a desktop screen and on a phone screen (see playwright.config.js).
test.describe('shopping without suggestions', () => {
  test('lists every product and one aisle', async ({ page }) => {
    await page.goto('/aisles');
    await expect(page.getByText('896 produits')).toBeVisible();
    await page.getByRole('navigation', { name: 'Rayons' }).getByRole('link', { name: 'Surgelés', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Surgelés' })).toBeVisible();
    await expect(page.getByText('44 produits')).toBeVisible();
  });

  test('searches, opens a product and fills the cart', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('searchbox', { name: 'Rechercher un produit' }).fill('croissants');
    await page.getByRole('searchbox', { name: 'Rechercher un produit' }).press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Résultats pour « croissants »' })).toBeVisible();
    await page.getByRole('link', { name: 'Croissants pack of 4' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Croissants pack of 4' })).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter au panier' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'au panier' })).toBeVisible();
    await page.getByRole('link', { name: /^Panier 1/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Votre panier' })).toBeVisible();
    await expect(page.locator('.cart__line')).toHaveCount(1);
  });

  for (const path of ['/aisles', '/products/FS-0016']) {
    test(`has no accessibility violation found by axe-core on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('fits a phone screen without sideways scrolling', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone only');
    for (const path of ['/', '/aisles', '/products/FS-0016', '/cart']) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
