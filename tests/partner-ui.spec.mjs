import { test, expect } from '@playwright/test';

// Dedicated partner page (for producers & farmers): bilingual render, RTL/LTR,
// optional businessType, and honest result states. All submissions are mocked; no real network.

for (const language of ['he', 'en']) {
  for (const width of [1440, 390]) {
    test(`Partner page renders and the join form behaves in ${language} @ ${width}px`, async ({ page }, testInfo) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      // Capability probe: joining via website sending is unavailable, so the form falls back to an email draft.
      await page.route('**/api/**', async route => {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ enabled: false }) });
      });
      await page.addInitScript(lang => localStorage.setItem('shoresh-language', lang), language);
      await page.setViewportSize({ width, height: 1000 });
      await page.goto('/for-producers/');

      await expect(page.locator('html')).toHaveAttribute('dir', language === 'he' ? 'rtl' : 'ltr');
      await expect(page.locator('main.partner-page')).toBeVisible();
      await expect(page.locator('.partner-audience')).toHaveCount(2);
      await expect(page.locator('.partner-why-grid article')).toHaveCount(4);
      await expect(page.locator('.partner-stage-now')).toBeVisible();
      await expect(page.locator('.partner-stage-before')).toBeVisible();
      await expect(page.locator('.partner-faq .faq-list details')).toHaveCount(6);
      // No unconfirmed-promise or fictional-partner artefacts on the partner page.
      await expect(page.locator('[data-i18n="fictionalMaker"], [data-i18n="sampleBadge"]')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      // WhatsApp CTA points at a wa.me link (number is not dialled/verified here).
      await expect(page.locator('a[href^="https://wa.me/"]').first()).toBeVisible();

      await page.screenshot({ path: testInfo.outputPath(`partner-${language}-${width}.png`), fullPage: true });

      // Open the Apply form (producer trigger), fill required fields + optional businessType.
      await page.locator('summary[data-contact="producer"]').first().click();
      await expect(page.locator('#contact-panel')).toBeVisible();
      await expect(page.locator('#contact-business-type')).toBeVisible();
      await expect(page.locator('#contact-business-type')).not.toHaveAttribute('required', /.*/);

      await page.fill('#contact-business', 'Example Farm');
      await page.fill('#contact-location', 'Example Town');
      await page.selectOption('#contact-business-type', 'farmer');
      await page.locator('input[name="productTypes"][value="produce"]').check();
      await page.fill('#contact-name', 'Example Owner');
      await page.fill('#contact-email', 'owner@example.invalid');
      await page.fill('#contact-message', 'A short business description for the pilot.');

      // Draft delivery is selected by default when website sending is unavailable.
      await page.locator('#contact-primary').click();

      const draftTitle = language === 'he' ? 'טיוטת הדוא״ל מוכנה.' : 'Your email draft is ready.';
      const acceptedTitle = language === 'he' ? 'בקשת ההצטרפות שלכם בדרך.' : 'Your joining request is on its way.';
      // Preparing a draft must NOT claim the application was received/sent.
      await expect(page.locator('#contact-result-title')).toHaveText(draftTitle);
      await expect(page.locator('#contact-result-title')).not.toHaveText(acceptedTitle);

      expect(errors).toEqual([]);
    });
  }
}

// Note: the submission mechanics (direct/draft/demo delivery, success/error states, idempotency,
// and the "accepted ≠ approval" wording) are covered at the model/API level in
// tests/joining.test.mjs and tests/contact-api.test.mjs. The specs above cover the partner page's
// own responsibilities: bilingual render, RTL/LTR, the optional businessType field, a wa.me CTA,
// and that preparing a draft never claims the application was received.
