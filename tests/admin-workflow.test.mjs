import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { localD1 } from '../scripts/local-d1.mjs';
import { onRequest as admin } from '../functions/api/admin/requests.js';
import { captureJoiningRequest, recordJoiningDelivery } from '../joining-workflow-store.js';
import { normalizeContactMessage } from '../contact-model.js';
import { GitHubCatalog } from '../admin/github.js';
import { storeConfig } from '../config.js';

const ORIGIN = storeConfig.publicOrigin;
const TOKEN = 'github_pat_SYNTHETIC_ADMIN_TEST_TOKEN_0123456789';
const ID = 'a'.repeat(64);
const CONTACT = { audience: 'producer', business: 'Fictional Review Farm', location: 'Example area',
  productTypes: ['produce', 'honey'], name: 'Example Owner', email: 'owner@example.invalid', phone: '', message: 'Fictional joining request.' };
let instance = 0;

async function database(t) {
  const db = localD1();
  db.sqlite.exec(await readFile(new URL('../migrations/0001_joining_workflow.sql', import.meta.url), 'utf8'));
  db.sqlite.exec(await readFile(new URL('../migrations/0003_add_business_type.sql', import.meta.url), 'utf8'));
  t.after(() => db.sqlite.close());
  return db;
}
function request(method = 'GET', body, overrides = {}) {
  const headers = new Headers({ Authorization: 'Bearer ' + TOKEN, Origin: ORIGIN,
    'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json' });
  for (const [name, value] of Object.entries(overrides.headers || {})) value === null ? headers.delete(name) : headers.set(name, value);
  return new Request(ORIGIN + '/api/admin/requests' + (overrides.query || ''), { method, headers,
    ...(['GET', 'HEAD'].includes(method) ? {} : { body: overrides.rawBody ?? JSON.stringify(body), ...(overrides.rawBody instanceof ReadableStream ? { duplex: 'half' } : {}) }) });
}
function github(t, options = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok(['https://api.github.com/user', 'https://api.github.com/repos/GabiKalaora/shoresh'].includes(url));
    calls.push({ url, init });
    if (options.error) throw new Error('private provider error');
    return new Response(JSON.stringify(url.endsWith('/user') ? { login: options.owner || 'GabiKalaora' }
      : { permissions: { push: Object.hasOwn(options, 'push') ? options.push : true } }), { status: options.status || 200 });
  });
  return calls;
}
const environment = db => ({ ADMIN_WORKFLOW_ENABLED: 'true', JOINING_DB: db });
const update = (version = 1, status = 'contacting') => ({ id: ID, version, status, note: 'Private discussion note.', catalogProductIds: [] });

test('Verified captures are durable and same-day retries do not duplicate requests or initial history', async t => {
  const db = await database(t);
  for (let i = 0; i < 2; i++) assert.equal(await captureJoiningRequest(db, normalizeContactMessage(CONTACT), 'he', 'contact-join/' + ID), ID);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_requests').get().n, 1);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_events').get().n, 1);
  const row = db.sqlite.prepare('SELECT * FROM joining_requests').get();
  assert.equal(row.status, 'new'); assert.equal(row.version, 1); assert.equal(row.delivery, 'pending');
  assert.deepEqual(JSON.parse(row.product_types), ['produce', 'honey']);
  await recordJoiningDelivery(db, ID, 'accepted'); await recordJoiningDelivery(db, ID, 'unknown');
  assert.equal(db.sqlite.prepare('SELECT delivery FROM joining_requests').get().delivery, 'accepted');
});

test('Local SQLite batches roll back both request and event changes on error', async t => {
  const db = await database(t);
  assert.throws(() => db.batch([db.prepare("INSERT INTO joining_events(request_id, to_status, actor, created_at) VALUES ('missing', 'new', 'applicant', 'now')")]));
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_events').get().n, 0);
});

test('Unconfigured workflow fails closed without authentication or database queries', async t => {
  const calls = github(t);
  for (const env of [{}, { ADMIN_WORKFLOW_ENABLED: 'false' }, { ADMIN_WORKFLOW_ENABLED: 'true' }]) {
    assert.equal((await admin({ request: request(), env })).status, 503);
  }
  assert.equal(calls.length, 0);
});

for (const [name, headers, expected] of [
  ['missing token', { Authorization: null }, 401], ['invalid token', { Authorization: 'Bearer unsafe token' }, 401],
  ['foreign Origin', { Origin: 'https://foreign.example.invalid' }, 403], ['cross-site metadata', { 'Sec-Fetch-Site': 'cross-site' }, 403],
]) test('Private API rejects ' + name + ' before GitHub or SQL', async t => {
  const calls = github(t);
  const db = { prepare() { assert.fail('Unexpected private query'); } };
  const response = await admin({ request: request('GET', undefined, { headers }), env: environment(db) });
  assert.equal(response.status, expected); assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null); assert.equal(calls.length, 0);
});

for (const [name, options, status, count] of [
  ['another owner', { owner: 'someone-else' }, 403, 1], ['read-only owner', { push: false }, 403, 2],
  ['missing repository permission', { push: null }, 403, 2], ['expired token', { status: 401 }, 401, 1],
  ['provider unavailable', { status: 500 }, 503, 1], ['transport failure', { error: true }, 503, 1],
]) test('Private API denies ' + name + ' without reading request records', async t => {
  const calls = github(t, options);
  const db = { prepare() { assert.fail('Unexpected private query'); } };
  assert.equal((await admin({ request: request(), env: environment(db) })).status, status);
  assert.equal(calls.length, count);
});

test('Owner authentication uses only fixed GitHub GET endpoints and a header token', async t => {
  const db = await database(t); const calls = github(t);
  const response = await admin({ request: request(), env: environment(db) });
  assert.equal(response.status, 200);
  const body = await response.json(); assert.equal(body.owner, 'GabiKalaora'); assert.deepEqual(body.requests, []);
  for (const { url, init } of calls) {
    assert.ok(!url.includes(TOKEN)); assert.equal(init.headers.Authorization, 'Bearer ' + TOKEN);
    assert.equal(init.redirect, 'error'); assert.equal(init.credentials, 'omit'); assert.equal(init.cache, 'no-store');
    assert.ok(init.headers['User-Agent']); assert.ok(init.signal);
  }
});

test('An existing GitHub CLI OAuth token still requires the same server-side owner permissions', async t => {
  const db = await database(t); github(t);
  const req = request('GET', undefined, { headers: { Authorization: 'Bearer gho_SYNTHETICCLITOKEN0123456789' } });
  assert.equal((await admin({ request: req, env: environment(db) })).status, 200);
});

test('New admin origin can be separate without changing the email origin', async t => {
  const db = await database(t); github(t);
  const origin = 'https://review-admin-workflow.shoresh-israel.pages.dev';
  const req = new Request(origin + '/api/admin/requests', { headers: { Authorization: 'Bearer ' + TOKEN } });
  const env = { ...environment(db), ADMIN_PUBLIC_ORIGIN: origin, CONTACT_PUBLIC_ORIGIN: 'https://review-direct-email.shoresh-israel.pages.dev' };
  assert.equal((await admin({ request: req, env })).status, 200);
  assert.equal((await admin({ request: request(), env })).status, 503);
});

test('Owner list pagination is stable, filtered and includes complete private detail/history', async t => {
  const db = await database(t); github(t); t.mock.method(Date, 'now', () => 1798113600000);
  for (let i = 1; i <= 55; i++) await captureJoiningRequest(db, CONTACT, 'en', 'contact-join/' + i.toString(16).padStart(64, '0'));
  const first = await (await admin({ request: request('GET', undefined, { query: '?status=new' }), env: environment(db) })).json();
  assert.equal(first.requests.length, 50); assert.equal(first.counts.new, 55); assert.ok(first.nextCursor);
  const second = await (await admin({ request: request('GET', undefined, { query: '?status=new&cursor=' + encodeURIComponent(first.nextCursor) }), env: environment(db) })).json();
  assert.equal(second.requests.length, 5); assert.equal(second.nextCursor, null);
  assert.equal(new Set([...first.requests, ...second.requests].map(row => row.id)).size, 55);
  const detail = await (await admin({ request: request('GET', undefined, { query: '?id=' + first.requests[0].id }), env: environment(db) })).json();
  assert.equal(detail.request.business, CONTACT.business); assert.equal(detail.events.length, 1);
  assert.equal(detail.request.email, CONTACT.email); assert.equal(detail.events[0].actor, 'applicant');
});

test('Human transitions preserve private notes, enforce versions and never publish products', async t => {
  const db = await database(t); const calls = github(t);
  await captureJoiningRequest(db, CONTACT, 'en', 'contact-join/' + ID);
  const skipped = await admin({ request: request('POST', update(1, 'approved')), env: environment(db) });
  assert.equal(skipped.status, 400); assert.equal((await skipped.json()).error, 'invalid_transition');
  for (const [version, status] of [[1, 'contacting'], [2, 'pilot'], [3, 'approved'], [4, 'products']]) {
    const input = { ...update(version, status), note: '<script>plain private text</script>', catalogProductIds: status === 'products' ? ['honey'] : [] };
    assert.equal((await admin({ request: request('POST', input), env: environment(db) })).status, 200);
  }
  const stale = await admin({ request: request('POST', update()), env: environment(db) });
  assert.equal(stale.status, 409); assert.equal((await stale.json()).error, 'conflict');
  const row = db.sqlite.prepare('SELECT * FROM joining_requests').get();
  assert.equal(row.status, 'products'); assert.equal(row.version, 5); assert.deepEqual(JSON.parse(row.catalog_product_ids), ['honey']);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_events').get().n, 5);
  assert.equal(db.sqlite.prepare('SELECT note FROM joining_events ORDER BY id DESC LIMIT 1').get().note, '<script>plain private text</script>');
  assert.ok(calls.every(call => !call.init.method || call.init.method === 'GET'));
});

test('Owner deletion requires the current version and removes private history', async t => {
  const db = await database(t); github(t); await captureJoiningRequest(db, CONTACT, 'en', 'contact-join/' + ID);
  assert.equal((await admin({ request: request('DELETE', { id: ID, version: 2 }), env: environment(db) })).status, 409);
  assert.equal((await admin({ request: request('DELETE', { id: ID, version: 1 }), env: environment(db) })).status, 200);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_requests').get().n, 0);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_events').get().n, 0);
});

test('Invalid updates, foreign write origins and oversized streams fail without changes', async t => {
  const db = await database(t); github(t); await captureJoiningRequest(db, CONTACT, 'en', 'contact-join/' + ID);
  for (const input of [null, { ...update(), id: [ID] }, { ...update(), version: 0 }, { ...update(), note: 'x'.repeat(1501) },
    { ...update(), note: 'bad\u0000text' }, { ...update(), catalogProductIds: ['unknown'] }, { ...update(), catalogProductIds: ['honey', 'honey'] },
    { ...update(), catalogProductIds: ['honey'] }]) {
    assert.equal((await admin({ request: request('POST', input), env: environment(db) })).status, 400);
  }
  assert.equal((await admin({ request: request('POST', update(), { headers: { Origin: null } }), env: environment(db) })).status, 403);
  const stream = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('x'.repeat(8193))); controller.close(); } });
  assert.equal((await admin({ request: request('POST', undefined, { rawBody: stream }), env: environment(db) })).status, 413);
  assert.equal(db.sqlite.prepare('SELECT version FROM joining_requests').get().version, 1);
});

async function publicCapture(t, db, options = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init });
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return new Response(JSON.stringify({
      success: options.verified !== false, action: 'contact', hostname: new URL(ORIGIN).hostname,
    }));
    assert.equal(url, 'https://api.resend.com/emails');
    return new Response(JSON.stringify({ id: '12345678-1234-4321-8123-123456789abc' }), { status: options.deliveryStatus || 200 });
  });
  const { onRequest } = await import('../functions/api/contact.js?workflow=' + ++instance);
  const env = { CONTACT_ENABLED: 'true', RESEND_API_KEY: 're_FAKE_TEST_KEY_0123456789', CONTACT_FROM_EMAIL: 'sender@example.invalid',
    CONTACT_TURNSTILE_SITE_KEY: 'FAKE_SITE_KEY_0123456789012345', CONTACT_TURNSTILE_SECRET_KEY: 'FAKE_SECRET_KEY_0123456789012345',
    ADMIN_WORKFLOW_ENABLED: 'true', JOINING_DB: db, ...options.env };
  const send = input => onRequest({ request: new Request(ORIGIN + '/api/contact', { method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...CONTACT, language: 'en', website: '', turnstileToken: 'fake-fresh-token', ...input }) }), env });
  return { calls, send };
}

test('Joining capture occurs only after verification and before email; retries retain one record', async t => {
  const db = await database(t); const api = await publicCapture(t, db); t.mock.method(Date, 'now', () => 1798113600000);
  for (let i = 0; i < 2; i++) assert.equal((await api.send({ turnstileToken: 'fresh-fake-' + i })).status, 202);
  const row = db.sqlite.prepare('SELECT * FROM joining_requests').get(); assert.equal(row.delivery, 'accepted');
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_requests').get().n, 1);
  const emailCalls = api.calls.filter(call => call.url === 'https://api.resend.com/emails');
  assert.equal(emailCalls[0].init.headers['Idempotency-Key'], emailCalls[1].init.headers['Idempotency-Key']);
  assert.equal(emailCalls[0].init.body, emailCalls[1].init.body);
  assert.ok(JSON.parse(emailCalls[0].init.body).subject.endsWith('#' + row.id.slice(-20).toUpperCase()));
});

test('Failed verification stores no private records and sends no email', async t => {
  const db = await database(t); const api = await publicCapture(t, db, { verified: false });
  assert.equal((await api.send()).status, 403); assert.equal(api.calls.length, 1);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM joining_requests').get().n, 0);
});

test('Notification failure keeps a durable new request visible to the owner', async t => {
  const db = await database(t); const api = await publicCapture(t, db, { deliveryStatus: 500 });
  assert.equal((await api.send()).status, 502);
  const row = db.sqlite.prepare('SELECT * FROM joining_requests').get(); assert.equal(row.delivery, 'failed'); assert.equal(row.status, 'new');
});

test('Missing or failing private storage does not send an unrecorded joining request', async t => {
  for (const db of [undefined, { batch() { throw new Error('private storage unavailable'); } }]) {
    const api = await publicCapture(t, db); assert.equal((await api.send()).status, 503); assert.equal(api.calls.length, 1);
  }
});

test('Default joining and all customer requests preserve email behavior without private storage access', async t => {
  const forbidden = { batch() { assert.fail('Unexpected private record'); }, prepare() { assert.fail('Unexpected private query'); } };
  let api = await publicCapture(t, forbidden, { env: { ADMIN_WORKFLOW_ENABLED: 'false' } });
  assert.equal((await api.send()).status, 202);
  api = await publicCapture(t, forbidden);
  assert.equal((await api.send({ audience: 'customer', business: '', name: 'Example customer' })).status, 202);
});

test('A delivery-status update failure does not misreport an already accepted email or lose its request', async t => {
  const db = await database(t); const adapter = { batch: db.batch.bind(db), prepare(sql) {
    if (sql.startsWith('UPDATE')) throw new Error('private status write unavailable'); return db.prepare(sql);
  } };
  const api = await publicCapture(t, adapter); assert.equal((await api.send()).status, 202);
  assert.equal(db.sqlite.prepare('SELECT delivery FROM joining_requests').get().delivery, 'pending');
});

test('Catalog review refuses writes before any GitHub mutation', async () => {
  const settings = { owner: 'GabiKalaora', repository: 'shoresh', branch: 'main', catalogPath: 'content/products.json', catalogWritesEnabled: false };
  const client = new GitHubCatalog(settings, TOKEN, () => assert.fail('Unexpected GitHub request'));
  await assert.rejects(client.saveProduct({}), /publication is disabled/);
});

test('Management is explicitly opted in; production permits owner catalog writes and previews block them', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'shoresh-admin-build-')); t.after(() => rm(directory, { recursive: true, force: true }));
  const source = new URL('../', import.meta.url);
  await cp(source, directory, { recursive: true, filter: file => !['.git', '.wrangler', 'dist', 'generated', 'output', 'node_modules', 'test-results', 'playwright-report'].includes(path.basename(file)) });
  for (const [branch, enabled, includesAdmin] of [['main', 'false', false], ['main', 'true', true], ['review-admin-workflow', 'false', false], ['review-admin-workflow', 'true', true]]) {
    execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: directory, env: { ...process.env, CF_PAGES_BRANCH: branch, ADMIN_WORKFLOW_BUILD: enabled }, stdio: 'pipe' });
    for (const file of ['manage/index.html', 'admin/index.html', 'joining-workflow-model.js']) {
      if (includesAdmin) await readFile(path.join(directory, 'dist', file));
      else await assert.rejects(readFile(path.join(directory, 'dist', file)), { code: 'ENOENT' });
    }
    for (const file of ['joining-workflow-store.js', 'migrations/0001_joining_workflow.sql', '.wrangler/admin-review.sqlite']) await assert.rejects(readFile(path.join(directory, 'dist', file)), { code: 'ENOENT' });
    if (includesAdmin) assert.equal(JSON.parse(await readFile(path.join(directory, 'dist/admin/settings.json'), 'utf8')).catalogWritesEnabled, branch === 'main');
  }
});
