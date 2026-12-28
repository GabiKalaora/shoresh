import { test, expect } from '@playwright/test';
import { categories } from '../market.js';

for (const language of ['he', 'en']) test('Clean storefront and safe checkout in ' + language, async ({ page }, testInfo) => {
  const errors = [];
  const writes = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', async route => {
    if (route.request().method() !== 'GET') writes.push(route.request().url());
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ enabled: false }) });
  });
  await page.addInitScript(language => localStorage.setItem('shoresh-language', language), language);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', language === 'he' ? 'rtl' : 'ltr');
  await expect(page.locator('.category-tile')).toHaveCount(8);
  await expect(page.locator('.producer-card')).toHaveCount(8);
  await expect(page.locator('[data-i18n="sampleBadge"], [data-i18n="fictionalMaker"], [data-i18n="collectionNote"], [data-i18n="producerSourceNote"]')).toHaveCount(0);
  await expect(page.locator('[data-i18n="fridayPriceNote"]')).toHaveText(language === 'he' ? 'ל־3–4 אנשים' : 'For 3–4 people');
  await page.screenshot({ path: testInfo.outputPath('home-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('[data-order="friday-box"]').click();
  await expect(page.locator('#order-dialog')).toBeVisible();
  await page.locator('#modal-add-button').click();
  for (const category of categories.filter(category => category.featured)) {
    await page.goto('/categories/' + category.slug + '/');
    await expect(page.locator('.product-card').first()).toBeVisible();
    await expect(page.locator('.sample-badge, [data-i18n="collectionNote"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto('/categories/honey/');
  await page.locator('[data-add-to-cart]').first().click();
  await page.goto('/cart/');
  await expect(page.locator('.cart-row')).toHaveCount(2);
  await expect(page.locator('#checkout-button')).toBeDisabled();
  await page.locator('#delivery-city').selectOption({ index: 1 });
  await page.locator('#delivery-date').selectOption({ index: 1 });
  await expect(page.locator('#checkout-button')).toBeEnabled();
  await expect(page.locator('#checkout-button')).toHaveText(language === 'he' ? 'לצפות בסיכום ההזמנה' : 'Review order summary');
  await page.locator('#checkout-button').click();
  await expect(page.locator('#example-order-dialog')).toBeVisible();
  await expect(page.locator('#example-order-notice')).toContainText(language === 'he' ? 'לא נשלחת הזמנה ולא מתבצע חיוב' : 'No order is submitted and no payment is collected');
  await expect(page.locator('#example-order-lines li')).toHaveCount(2);
  await expect(page.locator('#example-order-total')).not.toBeEmpty();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('summary-mobile.png'), fullPage: true });
  await page.locator('#example-order-dialog [data-i18n="exampleBackToCart"]').click();
  await expect(page.locator('.cart-row')).toHaveCount(2);
  await page.locator('.language-switch').click();
  await expect(page.locator('html')).toHaveAttribute('lang', language === 'he' ? 'en' : 'he');
  expect(errors).toEqual([]);
  expect(writes).toEqual([]);
});
