import test from 'node:test';
import assert from 'node:assert/strict';
import { getBrandedUrl } from '../branded-url.js';

const origin = 'https://shoresh-israel.pages.dev';
test('Legacy storefront and studio links preserve their path, query, and section', () => {
  assert.equal(getBrandedUrl(new URL('https://gabikalaora.github.io/shoresh/#delivery'), origin), origin + '/#delivery');
  assert.equal(getBrandedUrl(new URL('https://gabikalaora.github.io/shoresh/admin/?view=products'), origin), origin + '/admin/?view=products');
  assert.equal(getBrandedUrl(new URL('https://gabikalaora.github.io/shoresh'), origin), origin + '/');
});
test('Local previews, other repositories, and the branded site stay on their own URL', () => {
  for (const url of ['http://localhost:5173/', origin + '/', 'https://gabikalaora.github.io/other/', 'https://gabikalaora.github.io/shoresh-other/']) {
    assert.equal(getBrandedUrl(new URL(url), origin), null);
  }
});
test('Redirect targets require HTTPS and stay on the configured domain', () => {
  const legacy = new URL('https://gabikalaora.github.io/shoresh/');
  for (const target of ['', 'javascript:alert(1)', 'http://example.com', 'https://user:password@example.com', 'https://gabikalaora.github.io/']) {
    assert.equal(getBrandedUrl(legacy, target), null);
  }
  assert.equal(new URL(getBrandedUrl(new URL('https://gabikalaora.github.io/shoresh//example.com/path'), origin)).origin, origin);
});
