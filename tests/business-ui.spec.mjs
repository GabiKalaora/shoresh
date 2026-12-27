import { test, expect } from '@playwright/test';
import { joiningWorkflowStages } from '../joining-workflow-model.js';
import { products } from '../catalog-data.js';
import { draftImageChoices, publicationIssues, publicBusiness } from '../business-model.js';

const TOKEN = 'github_pat_FICTIONAL_BUSINESS_UI_ONLY';
const BUSINESS = 'business-11111111-1111-4111-8111-111111111111';
const DRAFT = 'product-22222222-2222-4222-8222-222222222222';
const COMMIT = 'a'.repeat(40);
const pair = (he, en) => ({ he, en });
const requestFixture = status => ({ id: 'a'.repeat(64), reference: 'a'.repeat(20), business: 'Fictional request business',
  location: 'Fictional area', productTypes: ['produce'], name: 'Fictional contact', email: 'owner@example.invalid',
  phone: '', message: 'Fictional private request', language: 'he', status, version: 3,
  createdAt: '2026-12-24T12:00:00.000Z', updatedAt: '2026-12-24T12:00:00.000Z', delivery: 'accepted', catalogProductIds: [] });
const profileFixture = () => ({ name: pair('עסק בדיוני', 'Fictional business'), location: pair('אזור לדוגמה', 'Example area'),
  type: pair('יצרן בדיוני', 'Fictional producer'), description: pair('תיאור בדיוני', 'Fictional description'), category: 'produce', fictional: true });
const productFixture = () => ({ id: DRAFT, producerId: BUSINESS, title: pair('מוצר בדיוני', 'Fictional product'),
  description: pair('תיאור מוצר בדיוני', 'Fictional product description'), label: pair('דוגמה', 'Example'), details: pair('500 גרם', '500 g'),
  group: 'pantry', category: 'produce', subcategory: '', price: 24, fulfillment: 'standard', published: false,
  image: { src: draftImageChoices[0], alt: pair('תמונה מייצגת', 'Representative image') }, paymentUrl: '', provider: 'PayPal' });

async function fixtures(page, { empty = false, enabled = false, status = 'approved', intercept, state: publicationState = 'draft' } = {}) {
  const request = requestFixture(status);
  const business = { id: BUSINESS, requestId: request.id, profile: profileFixture(), version: 1,
    createdAt: request.createdAt, updatedAt: request.updatedAt, publishedSnapshot: null, publishedCommit: null };
  const draft = { id: DRAFT, businessId: BUSINESS, product: productFixture(), version: 1, rightsConfirmed: true,
    publicationState, publishedVersion: null, publishedCommit: null, publicationIssues: [], createdAt: request.createdAt, updatedAt: request.updatedAt };
  const data = { request, businesses: empty ? [] : [business], drafts: empty ? [] : [draft], writes: [], external: [] };
  await page.route('https://**', route => { data.external.push(route.request().url()); return route.abort(); });
  await page.route('**/admin/settings.json', route => route.fulfill({ contentType: 'application/json', body: '{"catalogWritesEnabled":false}' }));
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url());
    const respond = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    expect(req.headers().authorization).toBe('Bearer ' + TOKEN);
    if (intercept && await intercept(route, data, respond)) return;
    if (url.pathname === '/api/admin/requests') {
      if (req.method() === 'GET') return respond(url.searchParams.has('id') ? { ok: true, request: data.request, events: [] }
        : { ok: true, owner: 'GabiKalaora', requests: url.searchParams.get('status') === data.request.status ? [data.request] : [],
          counts: Object.fromEntries(joiningWorkflowStages.map(stage => [stage.id, Number(stage.id === data.request.status)])), nextCursor: null });
      data.writes.push({ resource: 'requests', input: req.postDataJSON() });
      return respond({ ok: true });
    }
    if (url.pathname === '/api/admin/businesses') {
      if (req.method() === 'GET') return respond(url.searchParams.has('businessId')
        ? { ok: true, business: data.businesses.find(value => value.id === url.searchParams.get('businessId')), drafts: data.drafts, publicationEnabled: enabled }
        : { ok: true, businesses: data.businesses, publicationEnabled: enabled });
      const input = req.postDataJSON(); data.writes.push({ resource: 'businesses', input });
      if (input.action === 'createBusiness') { data.businesses.push(business); return respond({ ok: true, business }); }
      if (input.action === 'saveBusiness') {
        expect(input.version).toBe(business.version); Object.assign(business, { profile: input.profile, version: business.version + 1 });
        return respond({ ok: true, business });
      }
      const value = input.action === 'createDraft' ? { ...draft, id: 'product-33333333-3333-4333-8333-333333333333' }
        : data.drafts.find(value => value.id === input.draftId);
      if (input.action === 'createDraft') { expect(input.product.id).toBe(''); expect(input.businessVersion).toBe(business.version); }
      else expect(input.version).toBe(value.version);
      Object.assign(value, { product: { ...input.product, id: value.id }, rightsConfirmed: input.rightsConfirmed,
        version: input.action === 'createDraft' ? 1 : value.version + 1, publicationState: 'draft',
        publicationIssues: publicationIssues(business.profile, input.product, input.rightsConfirmed) });
      data.drafts = [value, ...data.drafts.filter(row => row.id !== value.id)]; return respond({ ok: true, draft: value });
    }
    if (url.pathname === '/api/admin/publish') {
      const input = req.postDataJSON(); data.writes.push({ resource: 'publish', input });
      expect(input.confirm).toBe(true); expect(input.businessVersion).toBe(business.version); expect(input.draftVersion).toBe(draft.version);
      Object.assign(draft, { publicationState: 'published', publishedVersion: draft.version, publishedCommit: COMMIT });
      Object.assign(business, { publishedSnapshot: publicBusiness(business.id, business.profile), publishedCommit: COMMIT });
      return respond({ ok: true, commit: COMMIT });
    }
    return respond({ ok: false, error: 'unavailable' }, 503);
  });
  return data;
}
async function connect(page) {
  await page.locator('#github-token').fill(TOKEN); await page.locator('#connect-button').click();
  await expect(page.locator('#dashboard')).toBeVisible();
}
async function openBusiness(page) {
  await page.goto('/manage/'); await connect(page); await page.locator('#businesses-tab').click();
  await page.locator('#business-list button').first().click(); await expect(page.locator('#business-editor')).toBeVisible();
}

for (const language of ['he', 'en']) for (const width of [1440, 390, 320]) test(`Business editor and bilingual preview ${language} at ${width}px`, async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const data = await fixtures(page); await page.setViewportSize({ width, height: 1000 }); await openBusiness(page);
  if (language === 'en') await page.locator('#language-switch').click();
  await expect(page.locator('html')).toHaveAttribute('dir', language === 'he' ? 'rtl' : 'ltr');
  await expect(page.locator('#draft-title-he')).toHaveValue('מוצר בדיוני');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#business-preview-' + (language === 'he' ? 'en' : 'he')).click();
  await expect(page.locator('#business-preview')).toHaveAttribute('dir', language === 'he' ? 'ltr' : 'rtl');
  await expect(page.locator('#business-preview-content')).toContainText(language === 'he' ? 'Fictional business' : 'עסק בדיוני');
  await expect(page.locator('#business-preview img')).toBeVisible();
  expect(await page.locator('#business-preview').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
  await expect(page.locator('#business-preview-close')).toBeFocused(); await page.keyboard.press('Escape');
  await expect(page.locator('#business-preview')).not.toBeVisible();
  expect(data.writes).toHaveLength(0); expect(data.external).toHaveLength(0); expect(errors).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `test-results/business-${language}-${width}.png`, fullPage: true });
});

for (const status of ['approved', 'products']) test(`Create a private business from selected ${status} request without replacing server fields`, async ({ page }) => {
  const data = await fixtures(page, { empty: true, status }); await page.goto('/manage/');
  await expect(page.locator('#businesses-tab')).toBeDisabled(); await connect(page);
  await page.locator('.stage-button').filter({ hasText: status === 'approved' ? 'עסק מאושר' : 'מוצרים לפרסום' }).click();
  await page.locator('.request-card').click(); await page.locator('#request-business').click();
  await expect(page.locator('#business-editor')).toBeVisible();
  await expect(page.locator('#business-name-en')).toHaveValue('Fictional business');
  expect(data.writes[0].input).toEqual({ action: 'createBusiness', requestId: data.request.id, requestVersion: 3 });
  await expect(page.locator('#business-save-profile')).toBeDisabled();
  await page.locator('#business-name-en').fill('Edited fictional business');
  await page.locator('#business-save-profile').click(); await expect(page.locator('#business-save-profile')).toBeDisabled();
  expect(data.writes[1].input.profile.fictional).toBe(true); expect(data.writes.every(value => value.resource === 'businesses')).toBe(true);
});

test('A saved business-profile change can be explicitly republished without changing its product', async ({ page }) => {
  const data = await fixtures(page, { enabled: true }); await openBusiness(page);
  page.once('dialog', dialog => dialog.accept()); await page.locator('#business-publish').click();
  await expect(page.locator('#business-publish')).toBeDisabled();
  await page.locator('#business-description-en').fill('A revised fictional business story.');
  await page.locator('#business-save-profile').click();
  await expect(page.locator('#business-publish')).toBeEnabled();
  page.once('dialog', dialog => dialog.accept()); await page.locator('#business-publish').click();
  await expect(page.locator('#business-publish')).toBeDisabled();
  expect(data.writes.filter(value => value.resource === 'publish')).toHaveLength(2);
  expect(data.drafts[0].version).toBe(1); expect(data.external).toHaveLength(0);
});

test('Publication disabled after loading does not sign out the owner or block private editing', async ({ page }) => {
  const data = await fixtures(page, { enabled: true, intercept: async (route, current, respond) => {
    if (!route.request().url().endsWith('/api/admin/publish')) return false;
    await respond({ ok: false, error: 'publication_disabled' }, 503); return true;
  } });
  await openBusiness(page);
  page.once('dialog', dialog => dialog.accept()); await page.locator('#business-publish').click();
  await expect(page.locator('#session-actions')).toBeVisible(); await expect(page.locator('#business-editor')).toBeVisible();
  await expect(page.locator('#business-publish')).toBeDisabled(); await expect(page.locator('#business-profile-fields')).toBeEnabled();
  await page.locator('#business-description-en').fill('Private fictional edits are still allowed.');
  await page.locator('#business-save-profile').click();
  await expect(page.locator('#business-save-profile')).toBeDisabled();
  expect(data.writes.filter(value => value.resource === 'businesses')).toHaveLength(1);
  expect(data.external).toHaveLength(0);
});

test('Existing approved request opens its linked business without creating another', async ({ page }) => {
  const data = await fixtures(page); await page.goto('/manage/'); await connect(page);
  await page.locator('.stage-button').filter({ hasText: 'עסק מאושר' }).click(); await page.locator('.request-card').click();
  await page.locator('#request-business').click(); await expect(page.locator('#business-name-en')).toHaveValue('Fictional business');
  expect(data.writes).toHaveLength(0);
});

test('Nonapproved requests cannot create a business; unsaved request notes disable the business action', async ({ page }) => {
  await fixtures(page, { status: 'new' }); await page.goto('/manage/'); await connect(page); await page.locator('.request-card').click();
  await expect(page.locator('#request-business')).toBeHidden();
  await fixtures(page); await page.reload(); await connect(page); await page.locator('.stage-button').filter({ hasText: 'עסק מאושר' }).click();
  await page.locator('.request-card').click(); await page.locator('#private-note').fill('Fictional unsaved note');
  await expect(page.locator('#request-business')).toBeDisabled();
});

test('Private saves preserve bilingual editing, nullable prices and server-assigned IDs without public leakage', async ({ page }) => {
  const data = await fixtures(page); await openBusiness(page);
  await page.locator('#business-name-en').fill('Edited fictional maker'); await page.locator('#business-save-profile').click();
  await expect(page.locator('#business-save-profile')).toBeDisabled(); await page.locator('#business-new-draft').click();
  await page.locator('#draft-title-he').fill('<script>מוצר בדיוני ערוך</script>'); await page.locator('#draft-title-en').fill('');
  await page.locator('#draft-description-en').fill(''); await page.locator('#draft-category').selectOption('boxes');
  await page.locator('#draft-fulfillment').selectOption('friday'); await page.locator('#business-save-draft').click();
  await expect(page.locator('#business-save-draft')).toBeDisabled();
  const saved = data.writes[1].input;
  expect(saved.action).toBe('createDraft'); expect(saved.product.id).toBe(''); expect(saved.product.price).toBeNull();
  expect(saved.product.group).toBe('boxes'); expect(saved.product.published).toBe(false);
  expect(saved.product.paymentUrl).toBe(''); expect(saved.product.provider).toBe('PayPal'); expect(saved.product.title.en).toBe('');
  await page.locator('#business-preview-he').click(); await expect(page.locator('#business-preview-title')).toHaveText('<script>מוצר בדיוני ערוך</script>');
  await expect(page.locator('#business-preview script')).toHaveCount(0); await page.keyboard.press('Escape');
  await page.locator('#catalog-tab').click(); await expect(page.locator('.catalog-card')).toHaveCount(products.filter(value => value.published).length);
  await expect(page.locator('#public-catalog')).not.toContainText('מוצר בדיוני ערוך'); expect(data.external).toHaveLength(0);
});

test('Local preview uses unsaved text and missing translations remain publication blockers', async ({ page }) => {
  const data = await fixtures(page, { enabled: true }); await openBusiness(page);
  await page.locator('#business-name-en').fill('Unsaved fictional maker'); await page.locator('#draft-title-en').fill('');
  await page.locator('#draft-alt-en').fill(''); await page.locator('#business-preview-en').click();
  await expect(page.locator('#business-preview-title')).toHaveText(''); await expect(page.locator('#business-preview-content')).toContainText('Unsaved fictional maker');
  await expect(page.locator('#business-preview-content')).toContainText('product.title.en');
  await expect(page.locator('#business-preview-content')).toContainText('product.image.alt.en'); await page.keyboard.press('Escape');
  await expect(page.locator('#business-publish')).toBeDisabled(); expect(data.writes).toHaveLength(0);
  await page.locator('#language-switch').click(); await expect(page.locator('#business-name-en')).toHaveValue('Unsaved fictional maker');
});

test('Review blocks publication even with a complete saved draft and preview makes no network mutations', async ({ page }) => {
  const data = await fixtures(page); await openBusiness(page);
  await expect(page.locator('#business-publication-notice')).toContainText('הפרסום חסום'); await expect(page.locator('#business-publish')).toBeDisabled();
  await page.locator('#business-preview-en').click(); await page.keyboard.press('Escape');
  expect(data.writes).toHaveLength(0); expect(data.external).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('Conflicted business save retains all form inputs and blocks further writes until refresh', async ({ page }) => {
  let posts = 0;
  await fixtures(page, { intercept: async (route, data, respond) => {
    if (route.request().method() !== 'POST') return false;
    posts++; await respond({ ok: false, error: 'conflict', issues: ['profile.name.en', 'owner@example.invalid'] }, 409); return true;
  } });
  await openBusiness(page); await page.locator('#business-name-en').fill('Retained fictional profile');
  await page.locator('#draft-description-en').fill('Retained fictional product'); await page.locator('#business-save-profile').click();
  await expect(page.locator('#business-status')).toContainText('הנתונים השתנו');
  await expect(page.locator('#business-name-en')).toHaveValue('Retained fictional profile'); await expect(page.locator('#draft-description-en')).toHaveValue('Retained fictional product');
  await expect(page.locator('#business-save-profile')).toBeDisabled(); await expect(page.locator('#business-save-draft')).toBeDisabled();
  await expect(page.locator('#business-issues')).not.toContainText('owner@example.invalid'); expect(posts).toBe(1);
  page.once('dialog', dialog => dialog.accept()); await page.locator('#business-refresh').click();
  await expect(page.locator('#business-profile-fields')).toBeEnabled(); await expect(page.locator('#business-name-en')).toHaveValue('Fictional business');
});

test('Draft save failure retains inputs, while a conflict also locks versioned writes', async ({ page }) => {
  let code = 'invalid_draft';
  await fixtures(page, { intercept: async (route, data, respond) => {
    if (route.request().method() !== 'POST') return false;
    await respond({ ok: false, error: code }, code === 'conflict' ? 409 : 400); return true;
  } });
  await openBusiness(page); await page.locator('#draft-title-en').fill('Retained fictional draft'); await page.locator('#business-save-draft').click();
  await expect(page.locator('#business-status')).toContainText('העדכון אינו תקין'); await expect(page.locator('#draft-title-en')).toHaveValue('Retained fictional draft');
  await expect(page.locator('#business-save-draft')).toBeEnabled(); code = 'conflict'; await page.locator('#business-save-draft').click();
  await expect(page.locator('#business-save-draft')).toBeDisabled(); await expect(page.locator('#draft-title-en')).toHaveValue('Retained fictional draft');
});

test('Any HTTP 409 blocks business writes even when its safe error code is validation-related', async ({ page }) => {
  await fixtures(page, { intercept: async (route, data, respond) => {
    if (route.request().method() !== 'POST') return false;
    await respond({ ok: false, error: 'invalid_profile' }, 409); return true;
  } });
  await openBusiness(page); await page.locator('#business-name-en').fill('Retained fictional profile'); await page.locator('#business-save-profile').click();
  await expect(page.locator('#business-name-en')).toHaveValue('Retained fictional profile');
  await expect(page.locator('#business-save-profile')).toBeDisabled(); await expect(page.locator('#business-save-draft')).toBeDisabled();
});

test('Publication requires separate explicit confirmation, then refreshes private status and fixed commit link', async ({ page }) => {
  const data = await fixtures(page, { enabled: true }); await openBusiness(page); await expect(page.locator('#business-publish')).toBeEnabled();
  page.once('dialog', dialog => dialog.dismiss()); await page.locator('#business-publish').click(); expect(data.writes).toHaveLength(0);
  await page.locator('#business-name-en').fill('Dirty fictional profile'); await expect(page.locator('#business-publish')).toBeDisabled();
  await page.locator('#business-save-profile').click(); await expect(page.locator('#business-publish')).toBeEnabled();
  await page.locator('#draft-title-en').fill('Dirty fictional product'); await expect(page.locator('#business-publish')).toBeDisabled();
  await page.locator('#business-save-draft').click(); await expect(page.locator('#business-publish')).toBeEnabled();
  page.once('dialog', dialog => dialog.accept()); await page.locator('#business-publish').click();
  await expect(page.locator('#business-publication-state')).toContainText('לא אישור פריסה');
  await expect(page.locator('#business-commit a')).toHaveAttribute('href', 'https://github.com/GabiKalaora/shoresh/commit/' + COMMIT);
  await expect(page.locator('#business-publish')).toBeDisabled();
  expect(data.writes.filter(value => value.resource === 'publish')).toHaveLength(1); expect(data.external).toHaveLength(0);
});

test('A saved incomplete English translation is still a publication blocker, not a fallback approval', async ({ page }) => {
  const data = await fixtures(page, { enabled: true }); await openBusiness(page);
  await page.locator('#draft-title-en').fill(''); await page.locator('#business-save-draft').click();
  await expect(page.locator('#business-save-draft')).toBeDisabled(); await expect(page.locator('#business-publish')).toBeDisabled();
  await expect(page.locator('#business-issues')).toContainText('product.title.en'); expect(data.drafts[0].product.title.en).toBe('');
  expect(data.writes.every(value => value.resource === 'businesses')).toBe(true);
});

for (const enabled of [false, true]) test(`Uncertain publication locks edits and resolve is separately gated (${enabled})`, async ({ page }) => {
  const data = await fixtures(page, { enabled, state: 'uncertain' }); await openBusiness(page);
  await expect(page.locator('#business-name-en')).toBeDisabled(); await expect(page.locator('#draft-title-en')).toBeDisabled();
  await expect(page.locator('#business-publish')).toBeDisabled(); await expect(page.locator('#business-resolve')).toBeVisible();
  if (!enabled) { await expect(page.locator('#business-resolve')).toBeDisabled(); return; }
  page.once('dialog', dialog => dialog.accept()); await page.locator('#business-resolve').click();
  await expect(page.locator('#business-publication-state')).toContainText('לא אישור פריסה'); expect(data.writes[0].input.action).toBe('resolve');
});

for (const status of [200, 401, 403]) test(`Late business response ${status} cannot revive data or end a newer session`, async ({ page }) => {
  let release, started, delay = true;
  const pending = new Promise(resolve => { release = resolve; }); const requested = new Promise(resolve => { started = resolve; });
  await fixtures(page, { intercept: async (route, data, respond) => {
    if (!delay || !route.request().url().includes('businessId=')) return false;
    delay = false; started(); await pending;
    await respond(status === 200 ? { ok: true, business: data.businesses[0], drafts: data.drafts, publicationEnabled: false }
      : { ok: false, error: 'unauthorized' }, status); return true;
  } });
  await page.goto('/manage/'); await connect(page); await page.locator('#businesses-tab').click(); await page.locator('#business-list button').click(); await requested;
  await page.locator('#disconnect').click(); await expect(page.locator('#business-list')).toBeEmpty();
  await expect(page.locator('#business-name-en')).toHaveValue(''); await connect(page);
  const response = page.waitForResponse(value => value.url().includes('businessId=')); release(); await response;
  await expect(page.locator('#dashboard')).toBeVisible(); await expect(page.locator('#business-editor')).toBeHidden();
  await expect(page.locator('#business-name-en')).toHaveValue(''); await expect(page.locator('#business-list')).toBeEmpty();
});

for (const reason of ['disconnect', 'pagehide', 'authfail']) test(`All private business forms and preview data clear on ${reason}`, async ({ page }) => {
  let expired = false;
  await fixtures(page, { intercept: async (route, data, respond) => {
    if (!expired) return false; await respond({ ok: false, error: 'unauthorized' }, 401); return true;
  } });
  await openBusiness(page); await page.locator('#business-name-en').fill('Private unsaved fictional business');
  await page.locator('#draft-title-en').fill('Private unsaved fictional product');
  if (reason === 'disconnect') { await page.locator('#business-preview-en').click(); await page.keyboard.press('Escape'); await page.locator('#disconnect').click(); }
  if (reason === 'pagehide') { await page.locator('#business-preview-en').click(); await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); }
  if (reason === 'authfail') { expired = true; page.once('dialog', dialog => dialog.accept()); await page.locator('#business-refresh').click(); }
  await expect(page.locator('#login-panel')).toBeVisible(); await expect(page.locator('#businesses-tab')).toBeDisabled();
  for (const id of ['business-name-en', 'business-description-he', 'draft-title-en', 'draft-description-he', 'draft-price']) await expect(page.locator('#' + id)).toHaveValue('');
  for (const id of ['business-list', 'business-draft-list', 'business-preview-content', 'business-preview-title', 'business-commit']) await expect(page.locator('#' + id)).toBeEmpty();
  await expect(page.locator('#business-preview')).not.toBeVisible();
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0); expect(page.url()).not.toContain(TOKEN);
});
