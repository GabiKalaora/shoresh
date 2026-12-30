import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { localD1 } from '../scripts/local-d1.mjs';
import { onRequest as businesses } from '../functions/api/admin/businesses.js';
import { onRequest as publish } from '../functions/api/admin/publish.js';
import { onRequest as requests } from '../functions/api/admin/requests.js';
import { captureJoiningRequest } from '../joining-workflow-store.js';
import { storeConfig } from '../config.js';
import { draftImageChoices } from '../business-model.js';
import { normalizeCatalog } from '../catalog-model.js';
import { publicationTarget } from '../admin-api.js';

const origin = storeConfig.publicOrigin;
const token = 'Bearer github_pat_SYNTHETIC_BUSINESS_TEST_0123456789';
const requestId = 'a'.repeat(64);
const head = '1'.repeat(40), tree = '2'.repeat(40), commit = '3'.repeat(40);
const profile = { name: { he: 'Fictional farm', en: 'Fictional farm' }, location: { he: 'Example area', en: 'Example area' },
  type: { he: 'Example producer', en: 'Example producer' }, description: { he: 'Fictional example.', en: 'Fictional example.' }, category: 'produce', fictional: true };
const product = { id: 'forged', group: 'pantry', category: 'produce', title: { he: 'Example fruit', en: 'Example fruit' },
  description: { he: 'Fictional product.', en: 'Fictional product.' }, label: { he: '', en: '' }, details: { he: '', en: '' },
  image: { src: draftImageChoices[0], alt: { he: 'Example photo', en: 'Example photo' } }, price: 25,
  producerId: 'forged', paymentUrl: 'https://example.invalid/payment', provider: 'Stripe', published: true };

async function database(t) {
  const db = localD1();
  for (const name of ['0001_joining_workflow', '0002_business_drafts', '0003_add_business_type']) {
    db.sqlite.exec(await readFile(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8'));
  }
  await captureJoiningRequest(db, { business: 'Fictional farm', location: 'Example area', productTypes: ['produce'],
    name: 'PRIVATE OWNER', email: 'private@example.invalid', phone: '', message: 'PRIVATE MESSAGE' }, 'he', 'contact-join/' + requestId);
  db.sqlite.prepare("UPDATE joining_requests SET status = 'approved' WHERE id = ?").run(requestId);
  t.after(() => db.sqlite.close());
  return db;
}
const environment = (db, overrides = {}) => ({ ADMIN_WORKFLOW_ENABLED: 'true', BUSINESS_WORKFLOW_ENABLED: 'true',
  BUSINESS_PUBLISH_ENABLED: 'true', JOINING_DB: db, ...overrides });
function request(route, method = 'POST', body, options = {}) {
  const headers = new Headers({ Authorization: token, Origin: options.origin || origin,
    'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json', ...options.headers });
  for (const name of options.removeHeaders || []) headers.delete(name);
  return new Request((options.origin || origin) + '/api/admin/' + route + (options.query || ''), { method, headers,
    ...(['GET', 'HEAD'].includes(method) ? {} : { body: options.rawBody ?? JSON.stringify(body),
      ...(options.rawBody instanceof ReadableStream ? { duplex: 'half' } : {}) }) });
}
async function call(handler, db, route, body, options = {}) {
  const response = await handler({ request: request(route, options.method || 'POST', body, options), env: environment(db, options.env) });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  return { status: response.status, body: await response.json() };
}

async function github(t, db, options = {}) {
  const calls = [], blobs = [];
  let attemptCommit = commit;
  const original = normalizeCatalog(JSON.parse(await readFile(new URL('../content/products.json', import.meta.url), 'utf8')));
  const state = { head, businesses: { version: 1, businesses: [] }, catalog: structuredClone(original), comparison: 'diverged' };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(url.startsWith('https://api.github.com/'));
    assert.equal(init.headers.Authorization, token);
    assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit'); assert.equal(init.cache, 'no-store'); assert.ok(init.signal);
    assert.ok(!url.includes(token));
    const method = init.method || 'GET', path = new URL(url).pathname, body = init.body && JSON.parse(init.body);
    calls.push({ path, method, body });
    if (options.hook) await options.hook({ path, method, body, state, calls });
    if (options.fail === path || options.fail === method + ' ' + path) throw new Error('PRIVATE FAILURE');
    let value;
    if (path === '/user') value = { login: options.owner || 'GabiKalaora' };
    else if (path === '/repos/GabiKalaora/shoresh') value = { permissions: { push: options.push ?? true } };
    else if (path.endsWith('/git/ref/heads/' + (options.branch || 'main'))) value = { object: { sha: state.head } };
    else if (path.includes('/git/commits/') && method === 'GET') value = { tree: { sha: tree } };
    else if (path.includes('/contents/')) {
      assert.equal(new URL(url).searchParams.get('ref'), state.head);
      const content = path.endsWith('businesses.json') ? state.businesses : state.catalog;
      value = { encoding: 'base64', content: Buffer.from(JSON.stringify(content)).toString('base64') };
    } else if (path.endsWith('/git/blobs')) { blobs.push(JSON.parse(body.content)); value = { sha: '4'.repeat(40) }; }
    else if (path.endsWith('/git/trees')) {
      assert.equal(body.base_tree, tree); assert.deepEqual(body.tree.map(entry => entry.path), ['content/businesses.json', 'content/products.json']);
      value = { sha: '5'.repeat(40) };
    } else if (path.endsWith('/git/commits') && method === 'POST') {
      assert.deepEqual(body.parents, [state.head]);
      attemptCommit = calls.filter(call => call.method === 'POST' && call.path.endsWith('/git/commits')).length === 1 ? commit : '7'.repeat(40);
      value = { sha: attemptCommit };
    } else if (path.endsWith('/git/refs/heads/' + (options.branch || 'main'))) {
      assert.equal(method, 'PATCH'); assert.deepEqual(body, { sha: attemptCommit, force: false });
      const row = db.sqlite.prepare('SELECT * FROM business_drafts WHERE publication_state = ?').get('publishing');
      assert.equal(row.attempt_commit, attemptCommit); assert.equal(row.attempt_base_commit, state.head); assert.ok(row.frozen_payload);
      if (options.advance !== false) {
        state.head = attemptCommit; state.businesses = structuredClone(blobs.at(-2)); state.catalog = structuredClone(blobs.at(-1)); state.comparison = 'identical';
      }
      if (options.refFailure) throw new Error('PRIVATE AMBIGUOUS REF FAILURE');
      value = { object: { sha: attemptCommit } };
    } else if (path.includes('/compare/')) value = { status: state.comparison };
    else assert.fail('Unexpected mocked GitHub endpoint ' + path);
    return new Response(JSON.stringify(value));
  });
  return { calls, state, original, writes: () => calls.filter(value => value.method !== 'GET') };
}

async function fixture(db, overrides = {}) {
  const created = await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1 });
  assert.equal(created.status, 200);
  const saved = await call(businesses, db, 'businesses', { action: 'saveBusiness', businessId: created.body.business.id, version: 1, profile: overrides.profile || profile });
  assert.equal(saved.status, 200);
  const drafted = await call(businesses, db, 'businesses', { action: 'createDraft', businessId: saved.body.business.id,
    businessVersion: saved.body.business.version, product: overrides.product || product, rightsConfirmed: overrides.rightsConfirmed ?? true });
  assert.equal(drafted.status, 200);
  return { business: saved.body.business, draft: drafted.body.draft, input: { action: 'publish', businessId: saved.body.business.id,
    draftId: drafted.body.draft.id, businessVersion: saved.body.business.version, draftVersion: drafted.body.draft.version, confirm: true } };
}

test('Feature gates, origin and authentication fail closed before private reads or mutations', async t => {
  const db = await database(t), mock = await github(t, db);
  for (const options of [
    { env: { BUSINESS_WORKFLOW_ENABLED: 'false' }, expected: 503 }, { env: { ADMIN_WORKFLOW_ENABLED: 'false' }, expected: 503 },
    { env: { JOINING_DB: null }, expected: 503 }, { removeHeaders: ['Authorization'], expected: 401 },
    { headers: { Authorization: 'Bearer INVALID' }, expected: 401 }, { headers: { Origin: 'https://foreign.example.invalid' }, expected: 403 },
    { removeHeaders: ['Origin'], expected: 403 }, { headers: { 'Sec-Fetch-Site': 'cross-site' }, expected: 403 },
  ]) {
    assert.equal((await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1 }, options)).status, options.expected);
  }
  assert.equal(mock.calls.length, 0);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM businesses').get().n, 0);
});

test('Only the fixed owner with push permission can access private businesses', async t => {
  const db = await database(t);
  for (const options of [{ owner: 'another-owner' }, { push: false }]) {
    const mock = await github(t, db, options);
    const result = await call(businesses, db, 'businesses', undefined, { method: 'GET' });
    assert.equal(result.status, 403); assert.equal(result.body.error, 'forbidden'); assert.equal(mock.writes().length, 0);
  }
});

test('Approved requests create one stable fictional business without copying contacts or overwriting edits', async t => {
  const db = await database(t), mock = await github(t, db);
  let result = await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 2 });
  assert.equal(result.body.error, 'conflict');
  const first = await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1, id: 'forged' });
  assert.match(first.body.business.id, /^business-[0-9a-f-]{36}$/);
  assert.deepEqual(first.body.business.profile.name, { he: 'Fictional farm', en: '' });
  assert.equal(first.body.business.profile.type.he, ''); assert.equal(first.body.business.publishedSnapshot, null);
  assert.equal(first.body.business.profile.fictional, true);
  const saved = await call(businesses, db, 'businesses', { action: 'saveBusiness', businessId: first.body.business.id, version: 1, profile });
  const duplicate = await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1 });
  assert.deepEqual(duplicate.body.business, saved.body.business);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM businesses').get().n, 1);
  assert.ok(!JSON.stringify(duplicate.body.business).includes('PRIVATE')); assert.equal(mock.writes().length, 0);
});

test('Unapproved parents, invalid profiles, and stale business versions cannot create or save', async t => {
  const db = await database(t); await github(t, db);
  db.sqlite.prepare("UPDATE joining_requests SET status = 'pilot'").run();
  assert.equal((await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1 })).body.error, 'not_approved');
  db.sqlite.prepare("UPDATE joining_requests SET status = 'products'").run();
  const value = await fixture(db);
  assert.equal((await call(businesses, db, 'businesses', { action: 'saveBusiness', businessId: value.business.id, version: 1, profile })).body.error, 'conflict');
  assert.equal((await call(businesses, db, 'businesses', { action: 'saveBusiness', businessId: value.business.id, version: 2, profile: { ...profile, category: 'invalid' } })).body.error, 'invalid_profile');
  db.sqlite.prepare("UPDATE joining_requests SET status = 'withdrawn'").run();
  assert.equal((await call(businesses, db, 'businesses', { action: 'createDraft', businessId: value.business.id, businessVersion: 2, product, rightsConfirmed: true })).body.error, 'not_approved');
});

test('Draft saves pin IDs, keep English incomplete, disable payment and require Hebrew titles and licensed images', async t => {
  const db = await database(t), mock = await github(t, db);
  const incomplete = structuredClone(product); incomplete.title.en = ''; incomplete.image.alt.en = '';
  const value = await fixture(db, { product: incomplete, rightsConfirmed: false });
  assert.match(value.draft.id, /^product-[0-9a-f-]{36}$/);
  assert.equal(value.draft.product.id, value.draft.id); assert.equal(value.draft.product.producerId, value.business.id);
  assert.equal(value.draft.product.published, false); assert.equal(value.draft.product.paymentUrl, ''); assert.equal(value.draft.product.provider, 'PayPal');
  assert.equal(value.draft.product.title.en, ''); assert.equal(value.draft.publicationState, 'draft');
  assert.ok(value.draft.publicationIssues.includes('product.title.en')); assert.ok(value.draft.publicationIssues.includes('rightsConfirmed'));
  const save = { action: 'saveDraft', businessId: value.business.id, draftId: value.draft.id, version: 1, product, rightsConfirmed: true, publicationState: 'published' };
  const result = await call(businesses, db, 'businesses', save);
  assert.equal(result.body.draft.version, 2); assert.equal(result.body.draft.publicationState, 'draft');
  assert.equal((await call(businesses, db, 'businesses', save)).body.error, 'conflict');
  for (const invalid of [{ ...product, title: { he: '', en: 'English only' } }, { ...product, image: { src: './assets/unlicensed.webp', alt: product.image.alt } }]) {
    assert.equal((await call(businesses, db, 'businesses', { ...save, version: 2, product: invalid })).body.error, 'invalid_draft');
  }
  assert.equal(mock.writes().length, 0);
});

test('Private list/detail have bounded results, draft validation and explicit publication availability', async t => {
  const db = await database(t); await github(t, db); const value = await fixture(db);
  const list = await call(businesses, db, 'businesses', undefined, { method: 'GET', removeHeaders: ['Origin'] });
  assert.equal(list.body.businesses.length, 1); assert.equal(list.body.publicationEnabled, true);
  const detail = await call(businesses, db, 'businesses', undefined, { method: 'GET', query: '?businessId=' + value.business.id, env: { BUSINESS_PUBLISH_ENABLED: 'false' } });
  assert.deepEqual(detail.body.business, value.business); assert.equal(detail.body.drafts.length, 1); assert.equal(detail.body.publicationEnabled, false);
  assert.equal(Object.hasOwn(detail.body.drafts[0], 'frozenPayload'), false);
  assert.equal((await call(businesses, db, 'businesses', undefined, { method: 'GET', query: '?businessId=forged' })).status, 400);
});

for (const state of ['publishing', 'uncertain']) test('Bounded detail keeps the oldest ' + state + ' attempt first and recoverable beyond 100 newer drafts', async t => {
  const db = await database(t), mock = await github(t, db, { refFailure: true }); const value = await fixture(db);
  assert.equal((await call(publish, db, 'publish', value.input)).body.error, 'publication_uncertain');
  db.sqlite.prepare('UPDATE business_drafts SET publication_state = ?, created_at = ? WHERE id = ?')
    .run(state, '2000-01-01T00:00:00.000Z', value.draft.id);
  const recent = [];
  for (let i = 1; i <= 101; i++) {
    const id = 'product-' + String(i).padStart(8, '0'); recent.push(id);
    db.sqlite.prepare('INSERT INTO business_drafts (id, business_id, product, rights_confirmed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, value.business.id, JSON.stringify({ ...value.draft.product, id }), 1, '2026-12-27T00:00:00.000Z', '2026-12-27T00:00:00.000Z');
  }
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM business_drafts').get().n, 102);
  const writes = mock.writes().length;
  const detail = await call(businesses, db, 'businesses', undefined, { method: 'GET', query: '?businessId=' + value.business.id });
  assert.equal(detail.status, 200); assert.equal(detail.body.drafts.length, 100);
  assert.equal(detail.body.drafts[0].id, value.draft.id); assert.equal(detail.body.drafts[0].publicationState, state);
  assert.deepEqual(detail.body.drafts.slice(1).map(draft => draft.id), recent.reverse().slice(0, 99));
  assert.equal(mock.writes().length, writes);
  const resolution = await call(publish, db, 'publish', { action: 'resolve', businessId: detail.body.business.id,
    draftId: detail.body.drafts[0].id, businessVersion: detail.body.business.version, draftVersion: detail.body.drafts[0].version, confirm: true });
  assert.deepEqual(resolution.body, { ok: true, commit, alreadyPublished: true }); assert.equal(mock.writes().length, writes);
});

test('Bounded business list prioritizes an old business with an active attempt over 101 newer businesses', async t => {
  const db = await database(t), mock = await github(t, db, { refFailure: true }); const value = await fixture(db);
  db.sqlite.prepare('UPDATE businesses SET created_at = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', value.business.id);
  assert.equal((await call(publish, db, 'publish', value.input)).body.error, 'publication_uncertain');
  const recent = [];
  for (let i = 1; i <= 101; i++) {
    const id = 'business-' + String(i).padStart(8, '0'), parentId = i.toString(16).padStart(64, '0'); recent.push(id);
    db.sqlite.prepare(`INSERT INTO joining_requests (id, business, location, product_types, name, email, phone, message, language, created_at, updated_at)
      SELECT ?, business, location, product_types, name, email, phone, message, language, created_at, updated_at FROM joining_requests WHERE id = ?`)
      .run(parentId, requestId);
    db.sqlite.prepare('INSERT INTO businesses (id, request_id, profile, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, parentId, JSON.stringify(profile), '2026-12-27T00:00:00.000Z', '2026-12-27T00:00:00.000Z');
  }
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM businesses').get().n, 102);
  const writes = mock.writes().length;
  const list = await call(businesses, db, 'businesses', undefined, { method: 'GET' });
  assert.equal(list.status, 200); assert.equal(list.body.businesses.length, 100); assert.equal(list.body.businesses[0].id, value.business.id);
  assert.deepEqual(list.body.businesses.slice(1).map(business => business.id), recent.reverse().slice(0, 99));
  const detail = await call(businesses, db, 'businesses', undefined, { method: 'GET', query: '?businessId=' + list.body.businesses[0].id });
  assert.equal(detail.body.drafts[0].publicationState, 'uncertain'); assert.equal(mock.writes().length, writes);
});

test('Request deletion cascades private businesses/drafts and leaves public data untouched', async t => {
  const db = await database(t), mock = await github(t, db); await fixture(db);
  const response = await call(requests, db, 'requests', { id: requestId, version: 1 }, { method: 'DELETE' });
  assert.equal(response.status, 200);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM businesses').get().n, 0);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM business_drafts').get().n, 0); assert.equal(mock.writes().length, 0);
});

test('Preview and local origins reject publication even when both flags and confirmation are true', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  for (const preview of ['https://preview.shoresh-israel.pages.dev', 'https://review-admin-workflow.shoresh-israel.pages.dev']) {
    const result = await call(publish, db, 'publish', value.input, { origin: preview, env: { ADMIN_PUBLIC_ORIGIN: preview } });
    assert.equal(result.status, 503); assert.equal(result.body.error, 'publication_disabled');
  }
  const disabled = await call(publish, db, 'publish', value.input, { env: { BUSINESS_PUBLISH_ENABLED: 'false' } });
  assert.equal(disabled.status, 503); assert.equal(disabled.body.error, 'publication_disabled');
  const calls = mock.calls.length;
  const forbidden = await call(publish, db, 'publish', value.input, { env: { BUSINESS_PUBLISH_ENABLED: 'false' }, headers: { Origin: 'https://foreign.example.invalid' } });
  assert.equal(forbidden.status, 403); assert.equal(forbidden.body.error, 'forbidden');
  const unauthorized = await call(publish, db, 'publish', value.input, { env: { BUSINESS_PUBLISH_ENABLED: 'false' }, removeHeaders: ['Authorization'] });
  assert.equal(unauthorized.status, 401); assert.equal(unauthorized.body.error, 'unauthorized'); assert.equal(mock.calls.length, calls);
  assert.equal(mock.writes().length, 0); assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'draft');
});

test('Publishing requires explicit confirmation, current versions, continued approval and complete bilingual data/rights', async t => {
  const db = await database(t), mock = await github(t, db);
  const value = await fixture(db, { profile: { ...profile, name: { he: 'Example', en: '' } }, product: { ...product, description: { he: 'Example', en: '' } }, rightsConfirmed: false });
  assert.equal((await call(publish, db, 'publish', { ...value.input, confirm: false })).body.error, 'invalid_request');
  assert.equal((await call(publish, db, 'publish', { ...value.input, businessVersion: 1 })).body.error, 'conflict');
  assert.equal((await call(publish, db, 'publish', { ...value.input, draftVersion: 2 })).body.error, 'conflict');
  const invalid = await call(publish, db, 'publish', value.input);
  assert.equal(invalid.body.error, 'publication_invalid');
  assert.ok(invalid.body.issues.includes('profile.name.en')); assert.ok(invalid.body.issues.includes('product.description.en')); assert.ok(invalid.body.issues.includes('rightsConfirmed'));
  db.sqlite.prepare("UPDATE joining_requests SET status = 'declined'").run();
  assert.equal((await call(publish, db, 'publish', value.input)).body.error, 'not_approved'); assert.equal(mock.writes().length, 0);
});

test('Bounded bodies and malformed content cannot change private records', async t => {
  const db = await database(t), mock = await github(t, db);
  for (const options of [{ rawBody: '{' }, { rawBody: 'x'.repeat(16385) }, { headers: { 'Content-Type': 'text/plain' } },
    { headers: { 'Content-Encoding': 'gzip' } }, { rawBody: new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(16385)); controller.close(); } }) }]) {
    assert.equal((await call(businesses, db, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1 }, options)).body.error, 'invalid_request');
  }
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM businesses').get().n, 0); assert.equal(mock.writes().length, 0);
});

test('Publication atomically writes only two allowlisted public files, preserving unrelated records and private snapshots', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  const result = await call(publish, db, 'publish', value.input);
  assert.deepEqual(result.body, { ok: true, commit, alreadyPublished: false });
  assert.equal(mock.calls.filter(call => call.method === 'PATCH').length, 1);
  assert.equal(mock.calls.filter(call => call.method === 'POST' && call.path.endsWith('/git/commits')).length, 1);
  const publicProfile = mock.state.businesses.businesses[0], publicProduct = mock.state.catalog.products.at(-1);
  assert.deepEqual(Object.keys(publicProfile).sort(), ['id', 'name', 'location', 'type', 'description', 'category', 'fictional'].sort());
  assert.equal(publicProfile.fictional, true); assert.equal(publicProduct.producerId, value.business.id); assert.equal(publicProduct.published, true); assert.equal(publicProduct.paymentUrl, '');
  assert.deepEqual(mock.state.catalog.products.slice(0, -1), mock.original.products);
  assert.ok(!JSON.stringify(mock.writes()).includes('PRIVATE')); assert.ok(!JSON.stringify(mock.writes()).includes(requestId));
  const row = db.sqlite.prepare('SELECT * FROM business_drafts').get();
  assert.equal(row.publication_state, 'published'); assert.equal(row.published_version, 1); assert.equal(row.published_commit, commit);
  assert.equal(JSON.parse(row.product).published, false); assert.equal(JSON.parse(row.published_snapshot).published, true);
  const writes = mock.writes().length;
  assert.deepEqual((await call(publish, db, 'publish', value.input)).body, { ok: true, commit, alreadyPublished: true });
  assert.equal(mock.writes().length, writes);
});

test('Published product edits stay private, retain snapshots and require explicit re-publication', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  assert.equal((await call(publish, db, 'publish', value.input)).status, 200);
  const before = structuredClone(mock.state.catalog), writes = mock.writes().length;
  const saved = await call(businesses, db, 'businesses', { action: 'saveDraft', businessId: value.business.id, draftId: value.draft.id,
    version: 1, product: { ...product, price: 30 }, rightsConfirmed: true });
  assert.equal(saved.body.draft.publicationState, 'draft'); assert.equal(saved.body.draft.publishedVersion, 1);
  assert.equal(saved.body.draft.product.published, false); assert.equal(saved.body.draft.product.price, 30);
  assert.deepEqual(mock.state.catalog, before); assert.equal(mock.writes().length, writes);
  assert.equal(JSON.parse(db.sqlite.prepare('SELECT published_snapshot FROM business_drafts').get().published_snapshot).price, 25);
  assert.equal((await call(publish, db, 'publish', { ...value.input, draftVersion: 2 })).status, 200);
  assert.equal(mock.state.catalog.products.at(-1).price, 30);
});

test('Profile-only re-publication updates the public business snapshot without changing draft version or any products', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  const unrelated = { id: 'business-unrelated-example', ...profile };
  mock.state.businesses.businesses.push(unrelated);
  assert.equal((await call(publish, db, 'publish', value.input)).status, 200);
  const before = structuredClone(mock.state), draftBefore = db.sqlite.prepare('SELECT * FROM business_drafts WHERE id = ?').get(value.draft.id);
  const writes = mock.writes().length;
  const updatedProfile = { ...profile, description: { he: 'Updated fictional example.', en: 'Updated fictional example.' } };
  const saved = await call(businesses, db, 'businesses', { action: 'saveBusiness', businessId: value.business.id, version: value.business.version, profile: updatedProfile });
  assert.equal(saved.status, 200); assert.equal(saved.body.business.version, value.business.version + 1);
  assert.deepEqual(saved.body.business.publishedSnapshot, before.businesses.businesses.find(business => business.id === value.business.id));
  assert.equal(db.sqlite.prepare('SELECT version FROM business_drafts WHERE id = ?').get(value.draft.id).version, value.draft.version);
  assert.deepEqual(mock.state, before); assert.equal(mock.writes().length, writes);
  const result = await call(publish, db, 'publish', { ...value.input, businessVersion: saved.body.business.version });
  assert.deepEqual(result.body, { ok: true, commit: '7'.repeat(40), alreadyPublished: false });
  const expected = { id: value.business.id, ...updatedProfile };
  assert.deepEqual(mock.state.businesses.businesses.find(business => business.id === value.business.id), expected);
  assert.deepEqual(mock.state.businesses.businesses.filter(business => business.id !== value.business.id), before.businesses.businesses.filter(business => business.id !== value.business.id));
  assert.deepEqual(mock.state.catalog, before.catalog);
  const businessAfter = db.sqlite.prepare('SELECT * FROM businesses WHERE id = ?').get(value.business.id);
  assert.deepEqual(JSON.parse(businessAfter.published_snapshot), expected); assert.equal(businessAfter.published_commit, result.body.commit);
  const draftAfter = db.sqlite.prepare('SELECT * FROM business_drafts WHERE id = ?').get(value.draft.id);
  assert.equal(draftAfter.version, draftBefore.version); assert.equal(draftAfter.published_version, draftBefore.published_version);
  assert.equal(draftAfter.product, draftBefore.product); assert.equal(draftAfter.published_snapshot, draftBefore.published_snapshot);
  assert.equal(draftAfter.publication_state, 'published'); assert.equal(draftAfter.published_commit, result.body.commit);
  assert.equal(mock.calls.filter(call => call.method === 'PATCH').length, 2);
  assert.equal(mock.calls.filter(call => call.method === 'POST' && call.path.endsWith('/git/commits')).length, 2);
});

test('Target ID conflicts fail before GitHub writes and safely release the reservation', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  mock.state.businesses.businesses.push({ id: value.business.id, ...profile, name: { he: 'Different', en: 'Different' } });
  const result = await call(publish, db, 'publish', value.input);
  assert.equal(result.body.error, 'publication_conflict'); assert.equal(mock.writes().length, 0);
  assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'draft');
});

test('Re-publication detects external product changes instead of silently overwriting', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  await call(publish, db, 'publish', value.input);
  const writes = mock.writes().length; mock.state.catalog.products.at(-1).price = 40;
  const result = await call(publish, db, 'publish', value.input);
  assert.equal(result.body.error, 'publication_conflict'); assert.equal(mock.writes().length, writes);
});

test('Already matching main is adopted without any mutation, including missing D1 publication metadata', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  await call(publish, db, 'publish', value.input);
  db.sqlite.prepare("UPDATE business_drafts SET publication_state = 'draft', published_snapshot = NULL, published_commit = NULL, published_version = NULL").run();
  db.sqlite.prepare('UPDATE businesses SET published_snapshot = NULL, published_commit = NULL').run();
  const writes = mock.writes().length;
  const result = await call(publish, db, 'publish', value.input);
  assert.deepEqual(result.body, { ok: true, commit, alreadyPublished: true }); assert.equal(mock.writes().length, writes);
});

for (const point of ['/git/blobs', '/git/trees', 'POST /repos/GabiKalaora/shoresh/git/commits']) {
  test('Known pre-ref failure releases safely at ' + point, async t => {
    const db = await database(t); const mock = await github(t, db, { fail: point.startsWith('POST') ? point : '/repos/GabiKalaora/shoresh' + point });
    const value = await fixture(db); const result = await call(publish, db, 'publish', value.input);
    assert.equal(result.status, 503); assert.equal(result.body.error, 'storage_unavailable'); assert.equal(mock.state.head, head);
    const row = db.sqlite.prepare('SELECT * FROM business_drafts').get();
    assert.equal(row.publication_state, 'draft'); assert.equal(row.frozen_payload, null); assert.equal(mock.calls.filter(call => call.method === 'PATCH').length, 0);
  });
}

test('Failure to persist attempt commit hash forbids public ref mutation', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  const adapter = { batch: db.batch.bind(db), prepare(sql) {
    if (sql.startsWith('UPDATE business_drafts SET attempt_commit')) throw new Error('PRIVATE DB FAILURE');
    return db.prepare(sql);
  } };
  const result = await call(publish, adapter, 'publish', value.input);
  assert.equal(result.body.error, 'storage_unavailable'); assert.equal(mock.calls.filter(call => call.method === 'PATCH').length, 0);
  assert.equal(mock.state.head, head); assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'draft');
});

test('The frozen CAS reservation blocks profile/draft edits, sibling publication and parent transitions/deletion', async t => {
  const db = await database(t); let value, checked = false;
  const mock = await github(t, db, { hook: async ({ path }) => {
    if (!path.endsWith('/git/ref/heads/main') || checked) return;
    checked = true;
    const row = db.sqlite.prepare('SELECT * FROM business_drafts').get(); assert.equal(row.publication_state, 'publishing');
    const frozen = JSON.parse(row.frozen_payload); assert.equal(frozen.businessVersion, value.business.version); assert.equal(frozen.draftVersion, value.draft.version);
    for (const input of [
      { action: 'saveBusiness', businessId: value.business.id, version: 2, profile },
      { action: 'saveDraft', businessId: value.business.id, draftId: value.draft.id, version: 1, product, rightsConfirmed: true },
      { action: 'createDraft', businessId: value.business.id, businessVersion: 2, product, rightsConfirmed: true },
    ]) assert.equal((await call(businesses, db, 'businesses', input)).body.error, 'publication_pending');
    assert.equal((await call(publish, db, 'publish', value.input)).body.error, 'publication_pending');
    for (const method of ['POST', 'DELETE']) {
      const result = await call(requests, db, 'requests', { id: requestId, version: 1, status: 'withdrawn', note: '', catalogProductIds: [] }, { method });
      assert.equal(result.body.error, 'publication_pending');
    }
    assert.throws(() => db.sqlite.prepare("UPDATE joining_requests SET status = 'withdrawn'").run(), /publication_pending/);
    assert.throws(() => db.sqlite.prepare('DELETE FROM joining_requests').run(), /publication_pending/);
  } });
  value = await fixture(db);
  assert.equal((await call(publish, db, 'publish', value.input)).status, 200); assert.equal(checked, true);
  assert.equal(mock.calls.filter(call => call.method === 'PATCH').length, 1);
});

for (const advance of [true, false]) test('Ambiguous ref update preserves frozen payload/hash and resolve never retries writes: advance=' + advance, async t => {
  const db = await database(t), mock = await github(t, db, { refFailure: true, advance }); const value = await fixture(db);
  const result = await call(publish, db, 'publish', value.input);
  assert.equal(result.body.error, 'publication_uncertain');
  const row = db.sqlite.prepare('SELECT * FROM business_drafts').get();
  assert.equal(row.publication_state, 'uncertain'); assert.equal(row.attempt_commit, commit); assert.ok(row.frozen_payload);
  const writes = mock.writes().length;
  assert.equal((await call(publish, db, 'publish', value.input)).body.error, 'publication_uncertain');
  const resolution = await call(publish, db, 'publish', { ...value.input, action: 'resolve' });
  if (advance) assert.deepEqual(resolution.body, { ok: true, commit, alreadyPublished: true });
  else { assert.equal(resolution.body.error, 'publication_uncertain'); assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'uncertain'); }
  assert.equal(mock.writes().length, writes);
});

test('Successful ref followed by D1 metadata failure remains recoverable with a read-only resolve', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  const adapter = { prepare: db.prepare.bind(db), batch() { throw new Error('PRIVATE METADATA FAILURE'); } };
  const failed = await call(publish, adapter, 'publish', value.input);
  assert.equal(failed.body.error, 'publication_uncertain'); assert.equal(mock.state.head, commit);
  assert.equal(db.sqlite.prepare('SELECT published_commit FROM businesses').get().published_commit, null);
  const writes = mock.writes().length;
  assert.deepEqual((await call(publish, db, 'publish', { ...value.input, action: 'resolve' })).body, { ok: true, commit, alreadyPublished: true });
  assert.equal(mock.writes().length, writes);
});

test('Resolve can prove commit ancestry after later main edits without further writes', async t => {
  const db = await database(t), mock = await github(t, db, { refFailure: true }); const value = await fixture(db);
  await call(publish, db, 'publish', value.input);
  mock.state.head = '6'.repeat(40); mock.state.catalog.products.at(-1).price = 99; mock.state.comparison = 'ahead';
  const writes = mock.writes().length;
  const result = await call(publish, db, 'publish', { ...value.input, action: 'resolve' });
  assert.deepEqual(result.body, { ok: true, commit, alreadyPublished: true }); assert.equal(mock.writes().length, writes);
  assert.equal(JSON.parse(db.sqlite.prepare('SELECT published_snapshot FROM business_drafts').get().published_snapshot).price, 25);
});

test('A pending reservation without a provable commit fails closed on resolve and blocks edits', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  const frozen = { branch: 'main', businessVersion: 2, draftVersion: 1, business: { id: value.business.id, ...profile }, product: { ...value.draft.product, published: true } };
  db.sqlite.prepare("UPDATE business_drafts SET publication_state = 'publishing', frozen_payload = ?").run(JSON.stringify(frozen));
  const result = await call(publish, db, 'publish', { ...value.input, action: 'resolve' });
  assert.equal(result.body.error, 'publication_pending'); assert.equal(mock.writes().length, 0);
  assert.equal((await call(businesses, db, 'businesses', { action: 'saveBusiness', businessId: value.business.id, version: 2, profile })).body.error, 'publication_pending');
});

test('Local server installs only missing local schema and explicitly disables publishing/email', async () => {
  const source = await readFile(new URL('../scripts/serve-admin-review.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes("name = 'businesses'")); assert.ok(source.includes("BUSINESS_WORKFLOW_ENABLED: 'true'"));
  assert.ok(source.includes("BUSINESS_PUBLISH_ENABLED: 'false'")); assert.ok(source.includes(".listen(port, '127.0.0.1'"));
  assert.ok(!source.includes('CONTACT_ENABLED')); assert.ok(!source.includes('RESEND_API_KEY'));
});

test('Optional product labels/details require both translations when present', async t => {
  const db = await database(t), mock = await github(t, db);
  const value = await fixture(db, { product: { ...product, label: { he: 'Example label', en: '' }, details: { he: '', en: 'Example details' } } });
  assert.ok(value.draft.publicationIssues.includes('product.label.en')); assert.ok(value.draft.publicationIssues.includes('product.details.he'));
  const result = await call(publish, db, 'publish', value.input);
  assert.equal(result.body.error, 'publication_invalid'); assert.equal(mock.writes().length, 0);
});

for (const race of ['business', 'draft', 'parent']) test('Reservation CAS rejects concurrent ' + race + ' changes before mutation', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  let raced = false;
  const adapter = { batch: db.batch.bind(db), prepare(sql) {
    if (sql.startsWith("UPDATE business_drafts SET publication_state = 'publishing'") && !raced) {
      raced = true;
      if (race === 'business') db.sqlite.prepare('UPDATE businesses SET version = version + 1').run();
      else if (race === 'draft') db.sqlite.prepare('UPDATE business_drafts SET version = version + 1').run();
      else db.sqlite.prepare("UPDATE joining_requests SET status = 'withdrawn'").run();
    }
    return db.prepare(sql);
  } };
  const result = await call(publish, adapter, 'publish', value.input);
  assert.equal(result.body.error, 'conflict'); assert.equal(mock.writes().length, 0);
  assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'draft');
});

test('Concurrent createBusiness retries adopt one stable ID without overwriting the winner', async t => {
  const db = await database(t); await github(t, db);
  const winner = 'business-' + crypto.randomUUID(); let raced = false;
  const adapter = { batch: db.batch.bind(db), prepare(sql) {
    if (sql.startsWith('INSERT INTO businesses') && !raced) {
      raced = true;
      db.sqlite.prepare('INSERT INTO businesses (id, request_id, profile, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(winner, requestId, JSON.stringify(profile), 'now', 'now');
    }
    return db.prepare(sql);
  } };
  const result = await call(businesses, adapter, 'businesses', { action: 'createBusiness', requestId, requestVersion: 1 });
  assert.equal(result.body.business.id, winner); assert.deepEqual(result.body.business.profile, profile);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM businesses').get().n, 1);
});

test('Failed metadata and uncertainty writes still leave the durable publishing reservation for resolve', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  const adapter = { batch() { throw new Error('PRIVATE DB FAILURE'); }, prepare(sql) {
    if (sql.startsWith("UPDATE business_drafts SET publication_state = 'uncertain'")) throw new Error('PRIVATE DB FAILURE');
    return db.prepare(sql);
  } };
  const result = await call(publish, adapter, 'publish', value.input);
  assert.equal(result.body.error, 'publication_uncertain');
  const row = db.sqlite.prepare('SELECT * FROM business_drafts').get();
  assert.equal(row.publication_state, 'publishing'); assert.equal(row.attempt_commit, commit); assert.ok(row.frozen_payload);
  const writes = mock.writes().length;
  assert.deepEqual((await call(publish, db, 'publish', { ...value.input, action: 'resolve' })).body, { ok: true, commit, alreadyPublished: true });
  assert.equal(mock.writes().length, writes);
});

test('Known pre-ref failure with failed release stays pending and never mutates main', async t => {
  const db = await database(t), mock = await github(t, db, { fail: '/repos/GabiKalaora/shoresh/git/blobs' }); const value = await fixture(db);
  const adapter = { batch: db.batch.bind(db), prepare(sql) {
    if (sql.startsWith("UPDATE business_drafts SET publication_state = 'draft', frozen_payload")) throw new Error('PRIVATE DB FAILURE');
    return db.prepare(sql);
  } };
  assert.equal((await call(publish, adapter, 'publish', value.input)).body.error, 'publication_pending');
  assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'publishing');
  assert.equal(mock.state.head, head); assert.equal(mock.calls.filter(call => call.method === 'PATCH').length, 0);
});

test('No Origin, forged identifiers and malformed publish actions fail before mutation', async t => {
  const db = await database(t), mock = await github(t, db); const value = await fixture(db);
  assert.equal((await call(publish, db, 'publish', value.input, { removeHeaders: ['Origin'] })).body.error, 'forbidden');
  for (const input of [{ ...value.input, businessId: [value.business.id] }, { ...value.input, draftId: [value.draft.id] },
    { ...value.input, action: 'save' }, { ...value.input, confirm: 'true' }, { ...value.input, draftVersion: 0 }]) {
    assert.equal((await call(publish, db, 'publish', input)).body.error, 'invalid_request');
  }
  assert.equal((await call(businesses, db, 'businesses', { action: 'createBusiness', requestId: [requestId], requestVersion: 1 })).body.error, 'invalid_request');
  assert.equal(mock.writes().length, 0);
});

test('Oversized GitHub content is bounded and releases without any ref update or private error disclosure', async t => {
  const db = await database(t); await github(t, db); const value = await fixture(db);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/user')) return new Response(JSON.stringify({ login: 'GabiKalaora' }));
    if (url.endsWith('/repos/GabiKalaora/shoresh')) return new Response(JSON.stringify({ permissions: { push: true } }));
    return new Response('PRIVATE CONTENT', { headers: { 'Content-Length': String(2 * 1024 * 1024 + 1) } });
  });
  const result = await call(publish, db, 'publish', value.input);
  assert.equal(result.body.error, 'storage_unavailable'); assert.ok(!JSON.stringify(result.body).includes('PRIVATE'));
  assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'draft');
  assert.ok(calls.every(call => call.init.method === 'GET'));
});

test('Unavailable private storage returns a generic error and cannot reach the publisher', async t => {
  const db = await database(t), mock = await github(t, db);
  const broken = { prepare() { throw new Error('PRIVATE DB CONNECTION STRING'); } };
  assert.deepEqual((await call(businesses, broken, 'businesses', undefined, { method: 'GET' })).body, { ok: false, error: 'storage_unavailable' });
  const value = await fixture(db);
  assert.deepEqual((await call(publish, broken, 'publish', value.input)).body, { ok: false, error: 'storage_unavailable' });
  assert.equal(mock.writes().length, 0);
});

test('A synthetic GitHub CLI OAuth token uses the same fixed owner verification', async t => {
  const db = await database(t), authorization = 'Bearer gho_SYNTHETICCLITOKEN0123456789'; const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(url); assert.equal(init.headers.Authorization, authorization);
    return new Response(JSON.stringify(url.endsWith('/user') ? { login: 'GabiKalaora' } : { permissions: { push: true } }));
  });
  const result = await call(businesses, db, 'businesses', undefined, { method: 'GET', headers: { Authorization: authorization } });
  assert.equal(result.status, 200); assert.deepEqual(calls, ['https://api.github.com/user', 'https://api.github.com/repos/GabiKalaora/shoresh']);
});

test('Unavailable GitHub proof or D1 metadata during resolve preserves uncertainty without mutation', async t => {
  const db = await database(t), options = { refFailure: true }, mock = await github(t, db, options); const value = await fixture(db);
  await call(publish, db, 'publish', value.input);
  const writes = mock.writes().length;
  options.fail = '/repos/GabiKalaora/shoresh/git/ref/heads/main';
  assert.equal((await call(publish, db, 'publish', { ...value.input, action: 'resolve' })).body.error, 'publication_uncertain');
  options.fail = null;
  const adapter = { prepare: db.prepare.bind(db), batch() { throw new Error('PRIVATE DB FAILURE'); } };
  assert.equal((await call(publish, adapter, 'publish', { ...value.input, action: 'resolve' })).body.error, 'publication_uncertain');
  assert.equal(db.sqlite.prepare('SELECT publication_state FROM business_drafts').get().publication_state, 'uncertain');
  assert.equal(mock.writes().length, writes);
});

test('Test publication requires a server-selected e2e branch and its exact HTTPS preview origin', () => {
  const branch = 'e2e-business-20261227-test';
  const url = 'https://' + branch + '.shoresh-israel.pages.dev';
  const env = { BUSINESS_PUBLISH_ENABLED: 'true', BUSINESS_PUBLISH_BRANCH: branch };
  assert.equal(publicationTarget(new Request(url), env), branch);
  for (const origin of ['https://shoresh-israel.pages.dev', 'https://another.shoresh-israel.pages.dev', 'http://' + branch + '.shoresh-israel.pages.dev']) {
    assert.equal(publicationTarget(new Request(origin), env), null);
  }
  assert.equal(publicationTarget(new Request(url), { ...env, BUSINESS_PUBLISH_ENABLED: 'false' }), null);
  assert.equal(publicationTarget(new Request(url), { ...env, BUSINESS_PUBLISH_BRANCH: 'other-branch' }), null);
  assert.equal(publicationTarget(new Request(origin), { BUSINESS_PUBLISH_ENABLED: 'true' }), 'main');
});

test('A real test-target publication cannot read or mutate the main ref', async t => {
  const db = await database(t), branch = 'e2e-business-20261227-test', mock = await github(t, db, { branch });
  const value = await fixture(db);
  const targetOrigin = 'https://' + branch + '.shoresh-israel.pages.dev';
  const result = await call(publish, db, 'publish', value.input, { origin: targetOrigin,
    env: { BUSINESS_PUBLISH_BRANCH: branch, ADMIN_PUBLIC_ORIGIN: targetOrigin } });
  assert.equal(result.status, 200); assert.equal(result.body.commit, commit);
  assert.ok(mock.calls.some(value => value.path.endsWith('/git/refs/heads/' + branch)));
  assert.ok(!mock.calls.some(value => /\/heads\/main$/.test(value.path)));
  assert.equal(JSON.parse(db.sqlite.prepare('SELECT frozen_payload FROM business_drafts').get().frozen_payload).branch, branch);
});

test('Owner-only synthetic examples are enabled only on the isolated test target and never send email', async t => {
  const db = await database(t), mock = await github(t, db), branch = 'e2e-business-20261227-test';
  const targetOrigin = 'https://' + branch + '.shoresh-israel.pages.dev';
  assert.equal((await call(businesses, db, 'businesses', { action: 'seedExample', confirm: true })).status, 403);
  const created = await call(businesses, db, 'businesses', { action: 'seedExample', confirm: true }, { origin: targetOrigin,
    env: { BUSINESS_PUBLISH_BRANCH: branch, ADMIN_PUBLIC_ORIGIN: targetOrigin } });
  assert.equal(created.status, 200); assert.equal(created.body.request.status, 'new');
  assert.equal(created.body.request.email, 'e2e-publication@example.invalid');
  assert.equal(mock.writes().length, 0);
});
