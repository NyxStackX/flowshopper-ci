import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The store is connected to the recommendation mock (mocks/reco-mock), shopping as V-0003.
test.describe('suggestions', () => {
  test('popular products need no consent, personal ones do', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Popular on the island' })).toBeVisible();
    await expect(page.getByText(/Bought by \d+ villagers this month/).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: "Don't forget" })).toHaveCount(0);

    await page.getByRole('button', { name: 'Turn on personal suggestions' }).click();
    await expect(page.getByRole('heading', { name: "Don't forget" })).toBeVisible();
    await expect(page.getByText(/You bought it in \d+ of your last \d+ orders/).first()).toBeVisible();
  });

  test('"Not now" hides a suggestion', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn on personal suggestions' }).click();
    const section = page.getByRole('region', { name: "Don't forget" });
    const firstName = section.locator('.card__name').first();
    await expect(firstName).toBeVisible();
    const name = await firstName.innerText();
    await section.locator('.card').first().getByRole('button', { name: /^Not now/ }).click();
    await expect(section.locator('.card__name', { hasText: name })).toHaveCount(0);
  });

  test('"Redo my usual cart" fills the cart, then lets the villager check it', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn on personal suggestions' }).click();
    await page.getByRole('button', { name: 'Redo my usual cart' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Your cart' })).toBeVisible();
    await expect(page.getByText(/usual products added\. Check them before paying\./)).toBeVisible();
    expect(await page.locator('.cart__line').count()).toBeGreaterThan(0);
  });

  test('home page with suggestions has no accessibility violation found by axe-core', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn on personal suggestions' }).click();
    await expect(page.getByRole('heading', { name: "Don't forget" })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
