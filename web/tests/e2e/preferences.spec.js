import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function expectNoAxeViolation(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

// The store is connected to the recommendation mock (mocks/reco-mock).
test.describe('first visit, preferences and my data', () => {
  test('a new villager declares an allergy, then sees it on a product', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Set up my store' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Set up your store' })).toBeVisible();
    await page.getByRole('checkbox', { name: /Milk/ }).check();
    await page.getByRole('checkbox', { name: /Bakery/ }).check();
    await page.getByRole('button', { name: 'Start shopping' }).click();
    await expect(page.getByText('Your store is ready.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Set up my store' })).toHaveCount(0);

    await page.goto('/products/FS-0016');
    await expect(page.getByRole('alert')).toContainText('Contains milk');
  });

  test('larger text and buttons apply to the whole store', async ({ page }) => {
    await page.goto('/account');
    await page.getByRole('switch', { name: /Larger text/ }).check();
    await page.getByRole('switch', { name: /Larger buttons/ }).check();
    await expect(page.locator('html')).toHaveClass(/large-text/);
    await expect(page.locator('html')).toHaveClass(/large-buttons/);
    await page.goto('/aisles');
    await expect(page.locator('html')).toHaveClass(/large-text/);
  });

  test('a villager erases their data after a confirmation', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Demo sign-in' }).selectOption('V-0005');
    await page.goto('/account');
    await page.getByRole('checkbox', { name: /Sesame/ }).check();
    await page.getByRole('button', { name: 'Save my preferences' }).click();
    await expect(page.getByText('Preferences saved.')).toBeVisible();

    await page.getByRole('main').getByRole('link', { name: /My data/ }).click();
    await expect(page.getByText('Sesame')).toBeVisible();
    await page.getByRole('button', { name: 'Erase my data' }).click();
    await page.getByRole('button', { name: 'Yes, erase everything' }).click();
    await expect(page.getByText(/Your data is erased/)).toBeVisible();
    await expect(page.getByText('Sesame')).toHaveCount(0);
  });

  for (const path of ['/welcome', '/account', '/account/data']) {
    test(`has no accessibility violation found by axe-core on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectNoAxeViolation(page);
    });
  }
});
