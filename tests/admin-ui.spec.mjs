import { test, expect } from '@playwright/test';
import { joiningWorkflowStages } from '../joining-workflow-model.js';
import { products } from '../catalog-data.js';

const TOKEN = 'github_pat_SYNTHETIC_BROWSER_ONLY_0123456789';
const fixture = (index, status) => ({
  id: String(index).repeat(64), reference: String(index).repeat(20), business: 'Fictional review business ' + index,
  location: 'Example area', productTypes: ['produce', 'honey'], name: 'Fictional owner ' + index,
  email: 'owner' + index + '@example.invalid', phone: '', message: '<script>plain fictional description</script>',
  language: 'he', status, version: 1, createdAt: '2026-12-24T12:00:00.000Z', updatedAt: '2026-12-24T12:00:00.000Z',
  delivery: 'accepted', catalogProductIds: [],
});

async function privateFixtures(page, intercept) {
  const rows = joiningWorkflowStages.map((stage, index) => fixture(index + 1, stage.id));
  const events = new Map(rows.map(row => [row.id, [{ fromStatus: null, toStatus: row.status, note: '', actor: 'applicant', createdAt: row.createdAt }]]));
  const writes = [];
  await page.route('**/api/admin/requests*', async route => {
    if (intercept && await intercept(route, rows)) return;
    const request = route.request(), url = new URL(request.url());
    const respond = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (request.method() === 'GET') {
      const id = url.searchParams.get('id');
      if (id) return respond({ ok: true, request: rows.find(row => row.id === id), events: events.get(id) || [] });
      return respond({ ok: true, owner: 'GabiKalaora', requests: rows.filter(row => !url.searchParams.get('status') || row.status === url.searchParams.get('status')),
        counts: Object.fromEntries(joiningWorkflowStages.map(stage => [stage.id, rows.filter(row => row.status === stage.id).length])), nextCursor: null });
    }
    const input = request.postDataJSON(); writes.push({ method: request.method(), input });
    const row = rows.find(row => row.id === input.id);
    if (request.method() === 'DELETE') { rows.splice(rows.indexOf(row), 1); return respond({ ok: true }); }
    events.get(row.id).unshift({ fromStatus: row.status, toStatus: input.status, note: input.note, actor: 'GabiKalaora', createdAt: row.updatedAt });
    Object.assign(row, { status: input.status, catalogProductIds: input.catalogProductIds, version: row.version + 1 });
    return respond({ ok: true });
  });
  return { rows, writes };
}

async function connect(page) {
  await page.locator('#github-token').fill(TOKEN);
  await page.locator('#connect-button').click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('#github-token')).toHaveValue('');
}
async function selectRequest(page) {
  await page.locator('.request-card').first().click();
  await expect(page.locator('#detail-content')).toBeVisible();
}

for (const language of ['he', 'en']) for (const width of [1440, 390, 320]) test(`Private workspace ${language} at ${width}px`, async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width, height: 1000 });
  await privateFixtures(page); await page.goto('/manage/');
  if (language === 'en') await page.locator('#language-switch').click();
  await expect(page.locator('html')).toHaveAttribute('dir', language === 'he' ? 'rtl' : 'ltr');
  await connect(page); await selectRequest(page);
  await expect(page.locator('#request-message')).toHaveText('<script>plain fictional description</script>');
  await expect(page.locator('#request-message script')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#catalog-tab').click();
  await expect(page.locator('.catalog-card')).toHaveCount(products.filter(product => product.published).length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('Updates keep private history and product planning separate from public publication', async ({ page }) => {
  const { writes } = await privateFixtures(page); await page.goto('/manage/'); await connect(page); await selectRequest(page);
  await page.locator('#next-stage').selectOption('contacting');
  await page.locator('#private-note').fill('Fictional private discussion note.');
  await page.locator('#save-update').click();
  await expect(page.locator('#request-stage')).toHaveText('שיחת היכרות');
  await expect(page.locator('#request-history')).toContainText('Fictional private discussion note.');
  await expect(page.locator('#private-note')).toHaveValue('');
  await page.locator('.stage-button').filter({ hasText: 'עסק מאושר' }).click(); await selectRequest(page);
  await page.locator('#association-panel > summary').click();
  await page.locator('#association-options input[value="honey"]').check();
  await page.locator('#next-stage').selectOption('products'); await page.locator('#save-update').click();
  await expect(page.locator('#request-stage')).toHaveText('מוצרים לפרסום');
  expect(writes[1].input.catalogProductIds).toEqual(['honey']);
  expect(writes.every(write => write.method === 'POST')).toBe(true);
});

test('A conflict preserves the note and blocks another write until explicit refresh', async ({ page }) => {
  let posts = 0;
  await privateFixtures(page, async route => {
    if (route.request().method() !== 'POST') return false;
    posts++; await route.fulfill({ status: 409, contentType: 'application/json', body: '{"ok":false,"error":"conflict"}' }); return true;
  });
  await page.goto('/manage/'); await connect(page); await selectRequest(page);
  await page.locator('#private-note').fill('Keep this unsaved fictional note.'); await page.locator('#save-update').click();
  await expect(page.locator('#editor-status')).toContainText('הבקשה השתנתה');
  await expect(page.locator('#private-note')).toHaveValue('Keep this unsaved fictional note.');
  await expect(page.locator('#save-update')).toBeDisabled(); await expect(page.locator('#private-note')).toHaveAttribute('readonly', '');
  expect(posts).toBe(1);
  page.once('dialog', dialog => dialog.accept()); await page.locator('#refresh').click();
  await expect(page.locator('#private-note')).toHaveValue(''); await expect(page.locator('#editor-fields')).toBeEnabled();
});

for (const status of [200, 401]) test(`Late ${status} detail response cannot revive private data or terminate a newer session`, async ({ page }) => {
  let release, started;
  const pending = new Promise(resolve => { release = resolve; });
  const requested = new Promise(resolve => { started = resolve; });
  let delayed = true;
  await privateFixtures(page, async (route, rows) => {
    if (!delayed || !new URL(route.request().url()).searchParams.has('id')) return false;
    delayed = false; started(); await pending;
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 401 ? { ok: false, error: 'unauthorized' }
      : { ok: true, request: rows[0], events: [] }) }); return true;
  });
  await page.goto('/manage/'); await connect(page);
  await page.locator('.request-card').first().click(); await requested;
  await page.locator('#disconnect').click();
  await expect(page.locator('#login-panel')).toBeVisible(); await expect(page.locator('#detail-content')).toBeHidden();
  await expect(page.locator('#request-message')).toHaveText(''); await expect(page.locator('#private-note')).toHaveValue('');
  await connect(page);
  const response = page.waitForResponse(r => r.url().includes('requests?id=')); release(); await response;
  await expect(page.locator('#dashboard')).toBeVisible(); await expect(page.locator('#detail-content')).toBeHidden();
  await expect(page.locator('#request-message')).toHaveText('');
});

test('Authentication failure clears all private detail and returns to login', async ({ page }) => {
  let expired = false;
  await privateFixtures(page, async route => {
    if (!expired) return false;
    await route.fulfill({ status: 401, contentType: 'application/json', body: '{"ok":false,"error":"unauthorized"}' }); return true;
  });
  await page.goto('/manage/'); await connect(page); await selectRequest(page); expired = true;
  await page.locator('#refresh').click(); await expect(page.locator('#login-panel')).toBeVisible();
  await expect(page.locator('#request-list')).toBeEmpty(); await expect(page.locator('#contact-details')).toBeEmpty();
  await expect(page.locator('#request-history')).toBeEmpty(); await expect(page.locator('#request-message')).toHaveText('');
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('Owner deletion is deliberate and removes the selected private case', async ({ page }) => {
  const { writes } = await privateFixtures(page); await page.goto('/manage/'); await connect(page); await selectRequest(page);
  await page.locator('.danger-zone > summary').click();
  page.once('dialog', dialog => dialog.accept()); await page.locator('#delete-request').click();
  await expect(page.locator('#detail-content')).toBeHidden(); await expect(page.locator('#request-list')).not.toContainText('Fictional review business 1');
  expect(writes).toHaveLength(1); expect(writes[0].method).toBe('DELETE');
});

test('Catalog studio allows owner inspection but disables draft saves and publication', async ({ page }) => {
  const calls = [];
  await page.route('https://api.github.com/**', async route => {
    const request = route.request(), url = new URL(request.url()); calls.push(request.method());
    let body;
    if (url.pathname === '/user') body = { login: 'GabiKalaora', id: 123 };
    else if (url.pathname.endsWith('/shoresh')) body = { permissions: { push: true } };
    else if (url.pathname.includes('/git/ref/')) body = { object: { sha: 'fictional-head' } };
    else if (url.pathname.includes('/git/commits/')) body = { tree: { sha: 'fictional-tree' } };
    else body = { encoding: 'base64', content: Buffer.from(JSON.stringify({ version: 1, products })).toString('base64') };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto('/admin/?product=honey'); await page.locator('#github-token').fill(TOKEN); await page.locator('#connect-button').click();
  await expect(page.locator('#studio-panel')).toBeVisible(); await expect(page.locator('#product-id')).toHaveText('honey');
  await expect(page.locator('#save-draft')).toBeDisabled(); await expect(page.locator('#publish-product')).toBeDisabled();
  await page.locator('#new-product').click(); await expect(page.locator('#save-draft')).toBeDisabled(); await expect(page.locator('#publish-product')).toBeDisabled();
  expect(calls.every(method => method === 'GET')).toBe(true);
});

test('Production catalog settings expose an explicit owner-edit link without automatic publication', async ({ page }) => {
  await page.route('**/admin/settings.json', route => route.fulfill({ contentType: 'application/json', body: '{"catalogWritesEnabled":true}' }));
  await page.goto('/manage/'); await page.locator('#catalog-tab').click();
  await expect(page.locator('.catalog-card').first()).toContainText('עריכה בסטודיו הבעלים');
  await expect(page.locator('[data-i18n="catalogNotice"]')).toContainText('בפעולה מפורשת');
});
