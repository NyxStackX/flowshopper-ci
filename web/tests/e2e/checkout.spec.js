import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function expectNoAxeViolation(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

// Without Stripe keys, the store uses its test payment page: same server path as Stripe.
test.describe('order, payment and back-office', () => {
  test('a villager pays, the order is confirmed live and the cart is emptied', async ({ page }) => {
    await page.goto('/aisles/Bakery');
    await page.getByRole('button', { name: /^Add .* to cart$/ }).first().click();
    await page.getByRole('link', { name: /^Cart 1/ }).click();
    await page.getByRole('button', { name: /^Pay \d+ bells$/ }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Test payment' })).toBeVisible();
    await expectNoAxeViolation(page);
    await page.getByRole('button', { name: /^Pay .* \(test\)$/ }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Order confirmed' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Cart 0/ })).toBeVisible();
    await expectNoAxeViolation(page);
  });

  test('a declined card keeps the cart', async ({ page }) => {
    await page.goto('/aisles/Frozen');
    await page.getByRole('button', { name: /^Add .* to cart$/ }).first().click();
    await page.goto('/cart');
    await page.getByRole('button', { name: /^Pay \d+ bells$/ }).click();
    await page.getByRole('button', { name: 'Simulate a declined card' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Payment not completed' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Cart 1/ })).toBeVisible();
  });

  test('the back-office shows a new order without reloading', async ({ page, context }) => {
    await page.goto('/backoffice');
    await expect(page.getByRole('heading', { level: 1, name: 'Sales and stock' })).toBeVisible();
    const paid = page.locator('.tile', { hasText: 'Paid orders' }).locator('.tile__value');
    const before = Number(await paid.innerText());

    const shop = await context.newPage();
    await shop.goto('/aisles/Pantry');
    await shop.getByRole('button', { name: /^Add .* to cart$/ }).first().click();
    await shop.goto('/cart');
    await shop.getByRole('button', { name: /^Pay \d+ bells$/ }).click();
    await shop.getByRole('button', { name: /^Pay .* \(test\)$/ }).click();
    await expect(shop.getByRole('heading', { level: 1, name: 'Order confirmed' })).toBeVisible();

    await expect(paid).toHaveText(String(before + 1));
  });

  for (const [path, title] of [['/backoffice', 'Sales and stock'], ['/backoffice/villagers', 'Villager data'], ['/backoffice/data-flow', 'Data flow'], ['/backoffice/recommendations', 'Recommendations and usage']]) {
    test(`has no accessibility violation found by axe-core on ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expectNoAxeViolation(page);
    });
  }
});
