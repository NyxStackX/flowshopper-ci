import { expect, test } from '@playwright/test';

// The store runs with no recommendation system behind it (project "without-reco").
// The subject requires the reference journey to work with and without suggestions.
test('the store works when the recommendation system does not answer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /Your weekly shop/ })).toBeVisible();
  await expect(page.getByText('Suggestions are not available right now.', { exact: false })).toBeVisible();

  await page.getByRole('link', { name: 'Browse the aisles' }).click();
  await expect(page.getByText('896 products')).toBeVisible();
  await page.getByRole('button', { name: /^Add .* to cart$/ }).first().click();
  await page.getByRole('link', { name: /^Cart 1/ }).click();
  await expect(page.locator('.cart__line')).toHaveCount(1);
});

test('a product page works without similar products', async ({ page }) => {
  await page.goto('/products/FS-0016');
  await expect(page.getByRole('heading', { level: 1, name: 'Croissants pack of 4' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Similar products|Replace with/ })).toHaveCount(0);
});
