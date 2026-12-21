import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { normalizeAttribution, normalizeInterest, WAITLIST_PRIVACY_VERSION } from '../waitlist-model.js';
import { products } from '../catalog-data.js';
import { onRequest as capture } from '../functions/api/waitlist.js';
import { onRequest as confirm } from '../functions/api/waitlist/confirm.js';
import { onRequest as unsubscribe } from '../functions/api/waitlist/unsubscribe.js';
import { hashToken, rateKey } from '../functions/_lib/waitlist.js';

const schema = readFileSync(new URL('../migrations/0001_waitlist.sql', import.meta.url), 'utf8');
const origin = 'https://review.example.invalid';
const customer = overrides => ({
  kind: 'customer', email: 'Reader@Example.invalid', area: 'Test area', boxId: 'friday-box',
  consent: true, privacyVersion: WAITLIST_PRIVACY_VERSION, language: 'en', website: '', turnstileToken: 'test-challenge', ...overrides,
});
const producer = overrides => customer({ kind: 'producer', boxId: 'any', businessName: 'Test farm', note: 'Seasonal harvest', ...overrides });

// A D1-shaped mock executes the real parameterized SQL in an isolated, in-memory SQLite database.
function database(t) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  t.after(() => sqlite.close());
  const calls = [];
  const db = {
    calls, sqlite, fail: false, failCapture: false,
    prepare(sql) {
      const statement = {
        sql, values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          calls.push({ sql, values: this.values });
          if (db.fail) throw new Error('private storage diagnostic');
          return sqlite.prepare(sql).get(...this.values) ?? null;
        },
      };
      return statement;
    },
    async batch(statements) {
      if (db.fail || (db.failCapture && statements.some(statement => statement.sql.includes('INSERT INTO waitlist_interests')))) {
        throw new Error('private storage diagnostic');
      }
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(({ sql, values }) => {
          calls.push({ sql, values });
          const rows = sqlite.prepare(sql).all(...values);
          const changes = sqlite.prepare('SELECT changes() AS n').get().n;
          return { success: true, results: rows, meta: { changes: Number(changes) } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (cause) { sqlite.exec('ROLLBACK'); throw cause; }
    },
  };
  return db;
}

function fixture(t, envOverrides = {}) {
  const db = database(t);
  const env = {
    CAPTURE_ENABLED: 'true', WAITLIST_DB: db, RESEND_API_KEY: 'test-not-a-secret',
    WAITLIST_FROM_EMAIL: 'sender@example.invalid', TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
    TURNSTILE_SITE_KEY: 'test-site-key', WAITLIST_RATE_LIMIT_SECRET: 'test-only-rate-key-with-32-characters',
    WAITLIST_PUBLIC_ORIGIN: origin, ...envOverrides,
  };
  const network = { emails: [], verifications: [], emailFailure: false, verifyFailure: false,
    hostname: 'review.example.invalid', action: 'waitlist' };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      network.verifications.push(options);
      if (network.verifyFailure === 'throw') throw new Error('private verification diagnostic');
      if (network.verifyFailure === 'http') return new Response('{}', { status: 503 });
      return Response.json({ success: !network.verifyFailure, hostname: network.hostname, action: network.action });
    }
    assert.equal(url, 'https://api.resend.com/emails', 'No real network calls permitted');
    network.emails.push({ ...options, body: JSON.parse(options.body) });
    if (network.emailFailure === 'throw') throw new Error('private provider diagnostic');
    if (network.emailFailure === 'malformed') return new Response('not json');
    if (network.emailFailure === 'empty') return Response.json({ id: '' });
    return Response.json(network.emailFailure ? { message: 'private provider diagnostic' } : { id: 'mock-message' }, { status: network.emailFailure ? 503 : 200 });
  });
  const post = (input = customer(), options = {}) => {
    const headers = { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', 'Sec-Fetch-Site': 'same-origin', ...options.headers };
    for (const [key, value] of Object.entries(headers)) if (value === null) delete headers[key];
    return capture({ env, request: new Request(options.url ?? `${origin}/api/waitlist`, {
      method: 'POST', headers, body: options.raw ?? JSON.stringify(input),
    }) });
  };
  const action = (handler, token, options = {}) => {
    const headers = { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded', ...options.headers };
    for (const [key, value] of Object.entries(headers)) if (value === null) delete headers[key];
    return handler({ env, request: new Request(`${origin}/api/waitlist/${handler === confirm ? 'confirm' : 'unsubscribe'}`, {
      method: 'POST', headers, body: options.raw ?? new URLSearchParams({ token }),
    }) });
  };
  const rows = () => db.sqlite.prepare('SELECT * FROM waitlist_interests').all();
  const tokens = () => db.sqlite.prepare('SELECT * FROM waitlist_tokens').all();
  const emailToken = (purpose, index = network.emails.length - 1) => {
    const match = network.emails[index].body.text.match(new RegExp(`/api/waitlist/${purpose}#([a-f0-9]{64})`));
    assert.ok(match); return match[1];
  };
  return { db, env, network, post, action, rows, tokens, emailToken };
}

test('Customer normalization requires only email, area, consent and language; defaults to any box', () => {
  const input = customer({ email: ' READER@EXAMPLE.INVALID ', area: ' Test area ', boxId: undefined, businessName: 'discard', note: 'discard' });
  const result = normalizeInterest(input);
  assert.equal(result.email, 'reader@example.invalid');
  assert.equal(result.area, 'Test area');
  assert.equal(result.boxId, 'any');
  assert.equal(result.businessName, ''); assert.equal(result.note, '');
  assert.equal(result.privacyVersion, '2026-12-21');
  assert.ok(!('turnstileToken' in result)); assert.ok(!('website' in result));
  assert.equal(input.email, ' READER@EXAMPLE.INVALID ');
});

test('Producer normalization requires a business and accepts optional multiline notes', () => {
  const result = normalizeInterest(producer({ businessName: ' Farm ', language: 'he', note: ' Line one\nLine two ' }));
  assert.equal(result.businessName, 'Farm'); assert.equal(result.note, 'Line one\nLine two');
  assert.equal(normalizeInterest(producer({ note: undefined })).note, '');
  for (const overrides of [{ businessName: '' }, { businessName: undefined }, { boxId: 'produce' }, { boxId: null }, { note: 1 }, { note: null }, { note: 'x'.repeat(1001) }]) {
    assert.throws(() => normalizeInterest(producer(overrides)), /invalid_input/);
  }
});

test('Only published box products and any are accepted, not arbitrary or pantry IDs', () => {
  for (const product of products) {
    if (product.published === true && product.group === 'boxes') assert.equal(normalizeInterest(customer({ boxId: product.id })).boxId, product.id);
    else assert.throws(() => normalizeInterest(customer({ boxId: product.id })), /invalid_input/);
  }
  for (const boxId of ['nonexistent', 'constructor', {}, 12, 'produce; DROP TABLE waitlist_interests']) {
    assert.throws(() => normalizeInterest(customer({ boxId })), /invalid_input/);
  }
  const product = products.find(item => item.group === 'boxes');
  const published = product.published;
  try { product.published = false; assert.throws(() => normalizeInterest(customer({ boxId: product.id })), /invalid_input/); }
  finally { product.published = published; }
});

test('Email, area, kind, language and size validation rejects malformed input', () => {
  for (const email of ['', 'plain', 'a@@example.invalid', 'a..b@example.invalid', '.a@example.invalid', 'a@-example.invalid',
    'a@example', 'a@example.c', 'a@exam_ple.invalid', 'a\n@example.invalid', `${'a'.repeat(65)}@example.invalid`, 'x'.repeat(255), 1]) {
    assert.throws(() => normalizeInterest(customer({ email })), /invalid_input/);
  }
  for (const overrides of [{ area: '' }, { area: '  ' }, { area: 'x'.repeat(121) }, { area: 'a\u0000b' },
    { kind: 'admin' }, { language: 'fr' }, { email: null }, { area: null }, { businessName: 'x'.repeat(121), kind: 'producer', boxId: 'any' }]) {
    assert.throws(() => normalizeInterest(customer(overrides)), /invalid_input/);
  }
  for (const input of [null, [], 'hello', 1]) assert.throws(() => normalizeInterest(input), /invalid_input/);
  for (const consent of [false, 'true', 1, undefined]) assert.throws(() => normalizeInterest(customer({ consent })), /consent_required/);
  for (const privacyVersion of ['2026-12-20', null, undefined]) assert.throws(() => normalizeInterest(customer({ privacyVersion })), /consent_required/);
  assert.equal(normalizeInterest(customer({ area: 'x'.repeat(120) })).area.length, 120);
});

test('Attribution uses only bounded UTM keys, accepts URLSearchParams, strips controls and ignores nonstrings', () => {
  assert.deepEqual(normalizeAttribution({ utm_source: ' social ', utm_medium: '\u0000email\n', utm_campaign: 'x'.repeat(121),
    utm_content: 4, utm_term: '', email: 'discard@example.invalid', referrer: 'discard', constructor: 'discard' }), {
    utm_source: 'social', utm_medium: 'email', utm_campaign: 'x'.repeat(120),
  });
  assert.deepEqual(normalizeAttribution(new URLSearchParams('utm_source=share&utm_term=box&secret=discard')), { utm_source: 'share', utm_term: 'box' });
  for (const input of [null, [], 'utm_source=discard']) assert.deepEqual(normalizeAttribution(input), {});
});

test('Public status is safe and defaults disabled for every missing configuration or wrong flag', async t => {
  const f = fixture(t);
  const status = () => capture({ env: f.env, request: new Request(`${origin}/api/waitlist`) });
  assert.deepEqual(await (await status()).json(), { enabled: true, turnstileSiteKey: 'test-site-key' });
  assert.equal(f.db.calls.length, 1);
  for (const key of Object.keys(f.env)) {
    const value = f.env[key]; delete f.env[key];
    assert.deepEqual(await (await status()).json(), { enabled: false }, key);
    const response = await f.post(); assert.equal(response.status, 503); assert.equal((await response.json()).error, 'capture_unavailable');
    f.env[key] = value;
  }
  for (const flag of ['false', 'TRUE', true, '1', ' true ']) {
    f.env.CAPTURE_ENABLED = flag; assert.deepEqual(await (await status()).json(), { enabled: false });
  }
  f.env.CAPTURE_ENABLED = 'true'; f.db.fail = true;
  assert.deepEqual(await (await status()).json(), { enabled: false });
  assert.equal(f.network.emails.length, 0);
});

test('Unsafe origin configuration and short rate secrets disable capture; secrets never appear in status', async t => {
  const f = fixture(t);
  for (const value of ['http://review.example.invalid', `${origin}/path`, `${origin}/?a=b`, `${origin}/#token`, 'https://user:pass@review.example.invalid', 'not-url']) {
    f.env.WAITLIST_PUBLIC_ORIGIN = value;
    assert.equal((await f.post()).status, 503);
  }
  f.env.WAITLIST_PUBLIC_ORIGIN = origin; f.env.WAITLIST_RATE_LIMIT_SECRET = 'short';
  assert.equal((await f.post()).status, 503);
  f.env.WAITLIST_RATE_LIMIT_SECRET = 'x'.repeat(32);
  f.env.WAITLIST_FROM_EMAIL = 'bad\naddress@example.invalid'; assert.equal((await f.post()).status, 503);
  f.env.WAITLIST_FROM_EMAIL = 'sender@example.invalid\n'; assert.equal((await f.post()).status, 503);
  f.env.WAITLIST_FROM_EMAIL = 'sender@example.invalid';
  f.env.TURNSTILE_SITE_KEY = 'test-site-key\n'; assert.equal((await f.post()).status, 503);
  f.env.TURNSTILE_SITE_KEY = 'test-site-key';
  const response = await capture({ env: f.env, request: new Request(`${origin}/api/waitlist`) });
  const text = await response.text();
  for (const secret of ['test-not-a-secret', 'test-turnstile-secret', 'sender@example.invalid', 'x'.repeat(32)]) assert.ok(!text.includes(secret));
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Origins, missing origin, cross-site metadata, JSON content type and body limits fail before storage or network', async t => {
  const f = fixture(t);
  for (const headers of [{ Origin: 'https://other.example.invalid' }, { Origin: null }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }]) {
    const response = await f.post(customer(), { headers }); assert.equal(response.status, 403); assert.equal((await response.json()).error, 'invalid_input');
  }
  assert.equal((await f.post(customer(), { url: 'https://other.example.invalid/api/waitlist' })).status, 503);
  for (const contentType of ['text/plain', 'application/x-www-form-urlencoded', null]) {
    assert.equal((await f.post(customer(), { headers: { 'Content-Type': contentType } })).status, 415);
  }
  for (const raw of ['not-json', 'null', '[]']) assert.equal((await f.post(customer(), { raw })).status, 400);
  assert.equal((await f.post(customer(), { raw: 'x'.repeat(8193) })).status, 413);
  assert.equal((await f.post(customer(), { raw: '\u00e9'.repeat(4097) })).status, 413);
  assert.equal((await f.post(customer(), { headers: { 'Content-Length': '9000' } })).status, 413);
  assert.equal((await f.post(customer({ consent: false }))).status, 400);
  assert.equal(f.db.calls.length, 0); assert.equal(f.network.verifications.length, 0);
  const response = await capture({ env: f.env, request: new Request(`${origin}/api/waitlist`, { method: 'PUT' }) });
  assert.equal(response.status, 405); assert.equal(response.headers.get('allow'), 'GET, POST');
});

test('Honeypot, absent or oversized challenge and missing trusted IP reject without pretend saves', async t => {
  const f = fixture(t);
  for (const overrides of [{ website: 'bot' }, { website: null }, { website: 1 }, { turnstileToken: '' }, { turnstileToken: undefined }, { turnstileToken: 'x'.repeat(2049) }]) {
    assert.equal((await (await f.post(customer(overrides))).json()).error, 'verification_failed');
  }
  assert.equal((await (await f.post(customer(), { headers: { 'CF-Connecting-IP': null } })).json()).error, 'verification_failed');
  assert.equal(f.rows().length, 0); assert.equal(f.db.calls.length, 0); assert.equal(f.network.emails.length, 0);
});

test('Turnstile must succeed with the configured hostname and waitlist action, including network failures', async t => {
  const f = fixture(t);
  for (const failure of [true, 'throw', 'http']) {
    f.network.verifyFailure = failure; assert.equal((await (await f.post()).json()).error, 'verification_failed');
  }
  f.network.verifyFailure = false; f.network.hostname = 'other.example.invalid';
  assert.equal((await (await f.post()).json()).error, 'verification_failed');
  f.network.hostname = 'review.example.invalid'; f.network.action = 'other';
  assert.equal((await (await f.post()).json()).error, 'verification_failed');
  assert.equal(f.rows().length, 0); assert.equal(f.network.emails.length, 0);
  const verification = f.network.verifications[0];
  assert.equal(verification.body.get('secret'), f.env.TURNSTILE_SECRET_KEY);
  assert.equal(verification.body.get('response'), 'test-challenge');
  assert.ok(!verification.body.has('remoteip'));
});

test('Both kinds persist pending consent, attribution, private hashes and truthful confirmation delivery', async t => {
  const f = fixture(t);
  const response = await f.post(customer({ attribution: { utm_source: 'share', utm_medium: 'email', utm_campaign: 'review', utm_content: 'box', utm_term: 'friday', arbitrary: 'discard' } }));
  assert.equal(response.status, 202); assert.deepEqual(await response.json(), { ok: true, confirmationSent: true });
  assert.equal((await f.post(producer())).status, 202);
  const [customerRow, producerRow] = f.rows();
  assert.equal(customerRow.email, 'reader@example.invalid'); assert.equal(customerRow.state, 'pending');
  assert.equal(customerRow.privacy_version, WAITLIST_PRIVACY_VERSION); assert.ok(customerRow.consent_at > 0);
  assert.equal(customerRow.utm_source, 'share'); assert.equal(customerRow.utm_medium, 'email'); assert.equal(customerRow.utm_campaign, 'review');
  assert.equal(customerRow.utm_content, 'box'); assert.equal(customerRow.utm_term, 'friday');
  assert.equal(producerRow.kind, 'producer'); assert.equal(producerRow.box_id, 'any'); assert.equal(producerRow.note, 'Seasonal harvest');
  assert.equal(f.tokens().length, 4);
  const token = f.emailToken('confirm', 0);
  assert.equal(f.tokens()[0].token_hash, await hashToken(token));
  assert.ok(!JSON.stringify(f.tokens()).includes(token));
  assert.equal(f.tokens()[0].expires_at - f.tokens()[0].created_at, 86400);
  assert.equal(f.tokens()[1].expires_at - f.tokens()[1].created_at, 180 * 86400);
  assert.equal(f.network.emails[0].headers.Authorization, 'Bearer test-not-a-secret');
  assert.deepEqual(f.network.emails[0].body.to, ['reader@example.invalid']);
  assert.ok(f.network.emails[0].body.text.includes('not an order')); assert.ok(f.network.emails[0].body.text.includes('/unsubscribe#'));
  assert.ok(!f.network.emails[0].body.text.includes('?token='));
  const sql = JSON.stringify(f.db.calls.map(call => call.sql));
  assert.ok(!sql.includes('reader@example.invalid')); assert.ok(!sql.includes('192.0.2.1'));
  assert.ok(!JSON.stringify(f.db.calls).includes('192.0.2.1')); assert.ok(!JSON.stringify(f.db.calls).includes(token));
  assert.ok(!JSON.stringify(f.db.calls).includes('arbitrary'));
});

test('Parameterized SQL preserves input without SQL execution, and email HTML escapes all user content', async t => {
  const f = fixture(t);
  const businessName = '<script>alert("x")</script> & farm';
  const area = "x'); DROP TABLE waitlist_interests; --";
  const note = '<img src=x onerror=alert(1)>\nPrivate note';
  assert.equal((await f.post(producer({ businessName, area, note }))).status, 202);
  const row = f.rows()[0]; assert.equal(row.business_name, businessName); assert.equal(row.area, area); assert.equal(row.note, note);
  const html = f.network.emails[0].body.html;
  assert.ok(!html.includes('<script>')); assert.ok(html.includes('&lt;script&gt;')); assert.ok(html.includes('&quot;x&quot;'));
  assert.ok(!html.includes(note)); assert.ok(!f.network.emails[0].body.text.includes(note));
  assert.ok(f.db.calls.some(call => call.values.includes(area)));
  assert.ok(f.db.calls.every(call => !call.sql.includes(area) && !call.sql.includes(businessName)));
});

test('Durable identity deduplicates retries without leaking state or overwriting original details', async t => {
  const f = fixture(t);
  for (let i = 0; i < 3; i++) {
    const response = await f.post(customer({ email: ' READER@EXAMPLE.INVALID ', area: i ? 'changed area' : 'Original area' }));
    assert.deepEqual(await response.json(), { ok: true, confirmationSent: true });
  }
  assert.equal(f.rows().length, 1); assert.equal(f.tokens().length, 6); assert.equal(f.network.emails.length, 3);
  assert.equal(f.rows()[0].area, 'Original area');
  assert.ok(f.network.emails[2].body.text.includes('Original area')); assert.ok(!f.network.emails[2].body.text.includes('changed area'));
});

test('Concurrent requests use database uniqueness and both receive real confirmation attempts', async t => {
  const f = fixture(t);
  const responses = await Promise.all([f.post(), f.post()]);
  assert.equal(f.rows().length, 1); assert.equal(f.tokens().length, 4);
  for (const response of responses) assert.deepEqual(await response.json(), { ok: true, confirmationSent: true });
});

test('A failed email leaves a genuine pending save and retries can send again', async t => {
  const f = fixture(t);
  f.network.emailFailure = true;
  const failed = await f.post(); assert.equal(failed.status, 202);
  assert.deepEqual(await failed.json(), { ok: true, confirmationSent: false, error: 'email_unavailable' });
  assert.equal(f.rows().length, 1); assert.equal(f.rows()[0].state, 'pending');
  f.network.emailFailure = false;
  assert.deepEqual(await (await f.post()).json(), { ok: true, confirmationSent: true });
  assert.equal(f.rows().length, 1); assert.equal(f.network.emails.length, 2);
});

test('Provider timeouts, malformed acceptance and empty IDs never claim sent', async t => {
  const f = fixture(t);
  for (const emailFailure of ['throw', 'malformed', 'empty']) {
    f.network.emailFailure = emailFailure;
    assert.equal((await (await f.post()).json()).confirmationSent, false);
  }
  assert.equal(f.rows().length, 1);
});

test('Storage failure prevents provider calls and errors contain no private diagnostics', async t => {
  const f = fixture(t);
  f.db.fail = true;
  let response = await f.post(); assert.equal(response.status, 503); assert.deepEqual(await response.json(), { ok: false, error: 'storage_unavailable' });
  f.db.fail = false; f.db.failCapture = true;
  response = await f.post(); assert.equal(response.status, 503); assert.equal((await response.json()).error, 'storage_unavailable');
  assert.equal(f.rows().length, 0); assert.equal(f.tokens().length, 0); assert.equal(f.network.emails.length, 0);
});

test('Email rate limit spans boxes and kinds, with a predictable Retry-After and no existence leak', async t => {
  const f = fixture(t);
  for (const input of [customer(), customer({ boxId: 'produce' }), producer()]) assert.equal((await f.post(input)).status, 202);
  const response = await f.post(customer({ boxId: 'any' }));
  assert.equal(response.status, 429); assert.equal((await response.json()).error, 'rate_limited');
  assert.ok(Number(response.headers.get('retry-after')) > 0); assert.ok(Number(response.headers.get('retry-after')) <= 3600);
  assert.equal(f.network.emails.length, 3); assert.equal(f.rows().length, 3);
});

test('IP rate limit is hashed and atomic, prunes expired keys, and blocks verification before the eleventh attempt', async t => {
  const f = fixture(t); f.network.verifyFailure = true;
  f.db.sqlite.prepare('INSERT INTO waitlist_rate_limits VALUES (?, ?, ?)').run('expired-key', 1, 1);
  for (let i = 0; i < 10; i++) assert.equal((await f.post(customer({ email: `reader${i}@example.invalid` }))).status, 400);
  assert.equal((await f.post(customer({ email: 'last@example.invalid' }))).status, 429);
  assert.equal(f.network.verifications.length, 10);
  const rates = f.db.sqlite.prepare('SELECT * FROM waitlist_rate_limits').all();
  assert.equal(rates.length, 1); assert.equal(rates[0].attempts, 10); assert.match(rates[0].key, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(rates).includes('192.0.2.1'));
  assert.equal(f.rows().length, 0);
});

test('Global hourly cap blocks email and storage after verified input; previous-hour counters do not leak into the next hour', async t => {
  const f = fixture(t);
  const hour = Math.floor(Date.now() / 3600000);
  f.db.sqlite.prepare('INSERT INTO waitlist_rate_limits VALUES (?, ?, ?)').run(`global:${hour}`, 100, (hour + 2) * 3600);
  const response = await f.post(); assert.equal(response.status, 429); assert.equal(f.network.emails.length, 0); assert.equal(f.rows().length, 0);
  assert.notEqual(await rateKey(f.env.WAITLIST_RATE_LIMIT_SECRET, `${hour}:ip:192.0.2.1`), await rateKey(f.env.WAITLIST_RATE_LIMIT_SECRET, `${hour + 1}:ip:192.0.2.1`));
  f.db.sqlite.prepare('DELETE FROM waitlist_rate_limits WHERE key = ?').run(`global:${hour}`);
  for (const [key, attempts] of [
    [`global:${hour - 1}`, 100],
    [await rateKey(f.env.WAITLIST_RATE_LIMIT_SECRET, `${hour - 1}:ip:192.0.2.1`), 10],
    [await rateKey(f.env.WAITLIST_RATE_LIMIT_SECRET, `${hour - 1}:email:reader@example.invalid`), 3],
  ]) f.db.sqlite.prepare('INSERT INTO waitlist_rate_limits VALUES (?, ?, ?)').run(key, attempts, (hour + 1) * 3600);
  assert.equal((await f.post()).status, 202); assert.equal(f.network.emails.length, 1); assert.equal(f.rows().length, 1);
});

test('Unmigrated D1 disables public status and a reported failed write cannot claim a save', async t => {
  const f = fixture(t);
  f.db.sqlite.exec('DROP TABLE waitlist_tokens; DROP TABLE waitlist_interests;');
  assert.deepEqual(await (await capture({ env: f.env, request: new Request(`${origin}/api/waitlist`) })).json(), { enabled: false });
  const response = await f.post(); assert.equal(response.status, 503); assert.equal((await response.json()).error, 'storage_unavailable');
  assert.equal(f.network.emails.length, 0);
  f.env.WAITLIST_DB = { prepare: sql => ({ sql, bind() { return this; } }), batch: async () => [{ success: false }] };
  assert.deepEqual(await (await f.post()).json(), { ok: false, error: 'storage_unavailable' });
  assert.equal(f.network.emails.length, 0);
});

test('Confirmation and unsubscribe GETs have accessible bilingual forms and NEVER read or mutate the database', async t => {
  const f = fixture(t);
  await f.post(); const count = f.db.calls.length;
  for (const handler of [confirm, unsubscribe]) {
    const token = f.emailToken(handler === confirm ? 'confirm' : 'unsubscribe');
    const path = handler === confirm ? 'confirm' : 'unsubscribe';
    const response = await handler({ env: f.env, request: new Request(`${origin}/api/waitlist/${path}?token=${token}`) });
    const html = await response.text();
    assert.equal(response.status, 200); assert.ok(html.includes('method="post"')); assert.ok(html.includes('<label for="token">'));
    assert.ok(html.includes('lang="he"')); assert.ok(html.includes('location.hash')); assert.ok(html.includes('history.replaceState'));
    assert.ok(!html.includes(token)); assert.ok(!html.includes('fetch(')); assert.ok(!html.includes('.submit('));
    assert.equal(response.headers.get('referrer-policy'), 'strict-origin'); assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(response.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
  }
  assert.equal(f.db.calls.length, count); assert.equal(f.rows()[0].state, 'pending');
});

test('Confirmation POST consumes all confirmation tokens atomically; replay cannot reactivate after unsubscribe', async t => {
  const f = fixture(t);
  await f.post(); const first = f.emailToken('confirm'); const optout = f.emailToken('unsubscribe');
  await f.post(); const second = f.emailToken('confirm');
  const response = await f.action(confirm, first);
  assert.equal(response.status, 200); assert.ok((await response.text()).includes('Your request is confirmed'));
  assert.equal(f.rows()[0].state, 'confirmed'); assert.ok(f.rows()[0].confirmed_at);
  assert.equal(f.tokens().filter(token => token.purpose === 'confirm').length, 0);
  assert.equal((await f.action(confirm, second)).status, 400);
  assert.equal((await f.action(unsubscribe, optout)).status, 200); assert.equal(f.rows()[0].state, 'unsubscribed');
  assert.equal((await f.action(confirm, first)).status, 400); assert.equal(f.rows()[0].state, 'unsubscribed');
});

test('Expired, missing, wrong-purpose, duplicate and malformed tokens do not mutate subscription state', async t => {
  const f = fixture(t);
  await f.post(); const token = f.emailToken('confirm');
  f.db.sqlite.prepare('UPDATE waitlist_tokens SET expires_at = ? WHERE token_hash = ?').run(Math.floor(Date.now() / 1000), await hashToken(token));
  assert.equal((await (await f.action(confirm, token)).json()).error, 'verification_failed');
  assert.equal((await f.action(confirm, f.emailToken('unsubscribe'))).status, 400);
  assert.equal((await f.action(unsubscribe, token)).status, 400);
  assert.equal((await f.action(confirm, 'a'.repeat(64))).status, 400);
  for (const raw of ['token=bad', 'token=', `token=${token}&token=${token}`, '']) assert.equal((await f.action(confirm, token, { raw })).status, 400);
  assert.equal((await (await f.action(confirm, token, { raw: `token=${token}%0A` })).json()).error, 'invalid_input');
  assert.equal((await f.action(confirm, token, { raw: 'x'.repeat(1025) })).status, 413);
  assert.equal(f.rows()[0].state, 'pending');
});

test('Action POST enforces origin, content type and storage availability without leaking tokens', async t => {
  const f = fixture(t);
  await f.post(); const token = f.emailToken('confirm');
  for (const handler of [confirm, unsubscribe]) {
    assert.equal((await f.action(handler, token, { headers: { Origin: 'https://other.example.invalid' } })).status, 403);
    assert.equal((await f.action(handler, token, { headers: { Origin: null } })).status, 403);
    assert.equal((await f.action(handler, token, { headers: { 'Content-Type': 'application/json' } })).status, 415);
    const response = await handler({ env: f.env, request: new Request(`${origin}/api/waitlist/confirm`, { method: 'DELETE' }) });
    assert.equal(response.status, 405);
  }
  f.db.fail = true; const response = await f.action(confirm, token); assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { ok: false, error: 'storage_unavailable' });
  assert.equal(f.rows()[0].state, 'pending');
  f.db.fail = false; f.env.WAITLIST_DB = undefined;
  assert.equal((await f.action(unsubscribe, f.emailToken('unsubscribe'))).status, 503);
});

test('Opt-out remains available when capture and email are disabled, is idempotent, and cancels pending tokens', async t => {
  const f = fixture(t);
  await f.post(); const token = f.emailToken('unsubscribe'); const confirmation = f.emailToken('confirm');
  f.env.CAPTURE_ENABLED = 'false'; delete f.env.RESEND_API_KEY; delete f.env.TURNSTILE_SECRET_KEY;
  assert.equal((await f.action(confirm, confirmation)).status, 503);
  assert.equal((await f.action(unsubscribe, token)).status, 200); const timestamp = f.rows()[0].unsubscribed_at;
  assert.equal((await f.action(unsubscribe, token)).status, 200);
  assert.equal(f.rows()[0].state, 'unsubscribed'); assert.equal(f.rows()[0].unsubscribed_at, timestamp);
  assert.equal(f.tokens().filter(row => row.purpose === 'confirm').length, 0);
  assert.equal(f.network.emails.length, 1);
});

test('A new signup does not silently reactivate an unsubscribe or downgrade a confirmed interest', async t => {
  const f = fixture(t);
  await f.post(); await f.action(confirm, f.emailToken('confirm'));
  await f.post(); assert.equal(f.rows()[0].state, 'confirmed');
  await f.action(unsubscribe, f.emailToken('unsubscribe'));
  await f.post(); assert.equal(f.rows()[0].state, 'unsubscribed');
  await f.action(confirm, f.emailToken('confirm')); assert.equal(f.rows()[0].state, 'confirmed');
  assert.equal(f.rows().length, 1);
});

test('Unsubscribe expiry is enforced and deleting an interest cascades to its private tokens', async t => {
  const f = fixture(t);
  await f.post(); const token = f.emailToken('unsubscribe');
  f.db.sqlite.prepare('UPDATE waitlist_tokens SET expires_at = 1 WHERE token_hash = ?').run(await hashToken(token));
  assert.equal((await f.action(unsubscribe, token)).status, 400); assert.equal(f.rows()[0].state, 'pending');
  f.db.sqlite.prepare('DELETE FROM waitlist_interests WHERE email = ?').run('reader@example.invalid');
  assert.equal(f.rows().length, 0); assert.equal(f.tokens().length, 0);
});
