import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderContactReview } from '../scripts/render-storefront-pages.mjs';
import { english, dynamicEnglish, hebrew } from '../translations.js';

test('Contact review reuses the real dialogs and contact options without indexing the page', async () => {
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const main = await readFile(new URL('../contact-review.html', import.meta.url), 'utf8');
  const html = renderContactReview(source, main);
  assert.ok(html.includes('data-i18n="contactReviewScope">' + hebrew.contactReviewScope + '</p>'));
  assert.equal((html.match(/<main\b/g) || []).length, 1);
  assert.equal((html.match(/id="contact-dialog"/g) || []).length, 1);
  assert.equal((html.match(/id="contact-message-form"/g) || []).length, 1);
  assert.match(html, /data-page="contact-review"/);
  assert.match(html, /<base href="\.\.\/">/);
  assert.match(html, /content="noindex,nofollow"/);
  assert.match(html, /id="contact-review-status"[^>]*role="status"/);
  assert.match(html, /data-contact="customer"/);
  assert.match(html, /data-contact="producer"/);
  assert.match(html, /href="\.\/#boxes"/);
  assert.doesNotMatch(html, /CONTACT_OPTIONS|id="catalog-grid"|id="grow-with-us"/);
  for (const [, key] of main.matchAll(/data-i18n="([^"]+)"/g)) {
    assert.equal(typeof (dynamicEnglish[key] ?? english[key]), 'string', key);
    assert.equal(typeof hebrew[key], 'string', key);
  }
});

test('Contact review requires the shared contact section and its insertion marker', () => {
  assert.throws(() => renderContactReview('', '<!-- CONTACT_OPTIONS -->'), /Missing contact/);
  assert.throws(() => renderContactReview('<section class="contact-section" id="contact"></section>', ''), /Missing contact/);
});

test('Final privacy copy discloses contact processing rather than denying name collection', () => {
  assert.match(dynamicEnglish.privacyBody1, /name, reply email/);
  assert.match(hebrew.privacyBody1, /השם, הדוא״ל למענה/);
  assert.doesNotMatch(dynamicEnglish.privacyBody1, /does not collect your name/);
  for (const copy of [dynamicEnglish, hebrew]) {
    assert.match(copy.privacyBody2, /Resend/);
    assert.match(copy.privacyBody2, /Turnstile/);
  }
});
