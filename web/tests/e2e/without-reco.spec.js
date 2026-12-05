import { expect, test } from '@playwright/test';

// The store runs with no recommendation system behind it (project "without-reco").
// The subject requires the reference journey to work with and without suggestions.
test('the store works when the recommendation system does not answer', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /Vos courses de la semaine/ })).toBeVisible();
  await expect(page.getByText('Les suggestions ne sont pas disponibles pour le moment.', { exact: false })).toBeVisible();

  await page.getByRole('link', { name: 'Parcourir les rayons' }).click();
  await expect(page.getByText('896 produits')).toBeVisible();
  await page.getByRole('button', { name: /^Ajouter .* au panier$/ }).first().click();
  await page.getByRole('link', { name: /^Panier 1/ }).click();
  await expect(page.locator('.cart__line')).toHaveCount(1);
});

test('a product page works without similar products', async ({ page }) => {
  await page.goto('/products/FS-0016');
  await expect(page.getByRole('heading', { level: 1, name: 'Croissants pack of 4' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Produits similaires|Remplacer par/ })).toHaveCount(0);
});
