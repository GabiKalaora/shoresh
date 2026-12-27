import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { storeConfig } from '../config.js';
import { dynamicEnglish, hebrew } from '../translations.js';
import { contactEmailText, normalizeContactMessage } from '../contact-model.js';

const ORIGIN = storeConfig.publicOrigin;
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const RESEND_URL = 'https://api.resend.com/emails';
const DELIVERY_ID = '12345678-1234-4321-8123-123456789abc';
// Deliberately synthetic values. Tests never use environment credentials or real fetch.
const ENV = {
  CONTACT_ENABLED: 'true',
  RESEND_API_KEY: 're_FAKE_TEST_KEY_0123456789',
  CONTACT_FROM_EMAIL: 'sender@example.invalid',
  CONTACT_TURNSTILE_SITE_KEY: 'FAKE_SITE_KEY_0123456789012345',
  CONTACT_TURNSTILE_SECRET_KEY: 'FAKE_SECRET_KEY_0123456789012345',
};
const CONTACT = {
  audience: 'customer', name: 'Example Visitor', email: 'visitor@example.invalid',
  message: 'A fictional delivery question.', language: 'en', website: '', turnstileToken: 'fake-fresh-token',
};
const JOINING = { ...CONTACT, audience: 'producer', business: 'Example Store', location: 'Example Town', productTypes: ['produce'] };
let instance = 0;

async function setup(t, options = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.ok([VERIFY_URL, RESEND_URL].includes(url), `Unexpected outbound URL: ${url}`);
    calls.push({ url, init });
    if (options.fetch) return options.fetch(url, init);
    if (url === VERIFY_URL) return new Response(JSON.stringify(options.verification ?? {
      success: true, action: 'contact', hostname: new URL(options.origin ?? ORIGIN).hostname,
    }), { status: options.verificationStatus ?? 200 });
    return new Response(JSON.stringify(options.delivery ?? { id: DELIVERY_ID }), { status: options.deliveryStatus ?? 200 });
  });
  const { onRequest } = await import(`../functions/api/contact.js?test=${++instance}`);
  const env = new Proxy({ ...ENV, ...options.env }, {
    get(target, key) {
      assert.ok(!/^(?:DB|D1|DATABASE|KV|R2|CONTACT_STORE)$/.test(String(key)), `Unexpected storage access: ${String(key)}`);
      return target[key];
    },
  });
  return {
    calls,
    async send(input = CONTACT, requestOptions = {}) {
      const method = requestOptions.method ?? 'POST';
      const headers = new Headers({
        'Content-Type': 'application/json', Origin: options.origin ?? ORIGIN,
        'Sec-Fetch-Site': 'same-origin', 'CF-Connecting-IP': '192.0.2.1',
      });
      for (const [key, value] of Object.entries(requestOptions.headers ?? {})) {
        if (value === null) headers.delete(key);
        else headers.set(key, value);
      }
      const init = { method, headers };
      if (!['GET', 'HEAD'].includes(method)) {
        init.body = requestOptions.body ?? JSON.stringify(input);
        if (init.body instanceof ReadableStream) init.duplex = 'half';
      }
      return onRequest({ request: new Request(requestOptions.url ?? `${options.origin ?? ORIGIN}/api/contact`, init), env });
    },
  };
}

async function error(response, status, code) {
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), { ok: false, error: code });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
}

async function accepted(response) {
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { ok: true, accepted: true });
}

test('Unconfigured service is public-safe and rejects POST without any provider calls', async t => {
  const api = await setup(t, { env: Object.fromEntries(Object.keys(ENV).map(key => [key, undefined])) });
  const response = await api.send(undefined, { method: 'GET' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { enabled: false });
  await error(await api.send(), 503, 'capture_unavailable');
  assert.equal(api.calls.length, 0);
});

for (const key of Object.keys(ENV)) {
  test(`Missing ${key} disables GET and POST`, async t => {
    const api = await setup(t, { env: { [key]: undefined } });
    assert.deepEqual(await (await api.send(undefined, { method: 'GET' })).json(), { enabled: false });
    await error(await api.send(), 503, 'capture_unavailable');
    assert.equal(api.calls.length, 0);
  });
}

for (const [key, value] of [
  ['CONTACT_ENABLED', true], ['CONTACT_ENABLED', 'TRUE'], ['CONTACT_ENABLED', 'false'],
  ['RESEND_API_KEY', 'not-a-provider-key'], ['RESEND_API_KEY', `re_${'x'.repeat(129)}`],
  ['CONTACT_FROM_EMAIL', 'SHORESH <sender@example.invalid>'],
  ['CONTACT_FROM_EMAIL', ' sender@example.invalid'], ['CONTACT_FROM_EMAIL', 'sender@example.invalid\r\nBcc:other@example.invalid'],
  ['CONTACT_TURNSTILE_SITE_KEY', 'short'], ['CONTACT_TURNSTILE_SECRET_KEY', 'bad secret key with spaces'],
  ['CONTACT_PUBLIC_ORIGIN', ''], ['CONTACT_PUBLIC_ORIGIN', null], ['CONTACT_PUBLIC_ORIGIN', false],
  ['CONTACT_PUBLIC_ORIGIN', `${ORIGIN}/`],
  ['CONTACT_PUBLIC_ORIGIN', 'http://shoresh-israel.pages.dev'],
  ['CONTACT_PUBLIC_ORIGIN', `${ORIGIN}/path`], ['CONTACT_PUBLIC_ORIGIN', `${ORIGIN}?query=1`],
  ['CONTACT_PUBLIC_ORIGIN', `${ORIGIN}#fragment`], ['CONTACT_PUBLIC_ORIGIN', 'https://user:password@shoresh-israel.pages.dev'],
]) {
  test(`Malformed binding disables without leaking diagnostics: ${key} ${JSON.stringify(value)}`, async t => {
    const api = await setup(t, { env: { [key]: value } });
    assert.deepEqual(await (await api.send(undefined, { method: 'GET' })).json(), { enabled: false });
    await error(await api.send(), 503, 'capture_unavailable');
    assert.equal(api.calls.length, 0);
  });
}

test('Enabled GET exposes only the public site key and is not cached or CORS-enabled', async t => {
  const api = await setup(t);
  const response = await api.send(undefined, { method: 'GET', headers: { Origin: null, 'Sec-Fetch-Site': null } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { enabled: true, turnstileSiteKey: ENV.CONTACT_TURNSTILE_SITE_KEY });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Vary'), 'Origin');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(api.calls.length, 0);
});

for (const url of ['https://unapproved-preview.pages.dev/api/contact', 'http://shoresh-israel.pages.dev/api/contact', `${ORIGIN}:444/api/contact`]) {
  test(`Production bindings do not enable an unconfigured request origin: ${url}`, async t => {
    const api = await setup(t);
    assert.deepEqual(await (await api.send(undefined, { method: 'GET', url })).json(), { enabled: false });
    await error(await api.send(CONTACT, { url }), 503, 'capture_unavailable');
    assert.equal(api.calls.length, 0);
  });
}

test('An exact approved origin override works and disables the default hostname', async t => {
  const origin = 'https://approved-preview.pages.dev:444';
  const api = await setup(t, { origin, env: { CONTACT_PUBLIC_ORIGIN: origin } });
  assert.deepEqual(await (await api.send(undefined, { method: 'GET' })).json(), { enabled: true, turnstileSiteKey: ENV.CONTACT_TURNSTILE_SITE_KEY });
  await accepted(await api.send());
  await error(await api.send(CONTACT, { url: `${ORIGIN}/api/contact` }), 503, 'capture_unavailable');
  assert.equal(api.calls.length, 2);
});

for (const headers of [
  { Origin: null }, { Origin: 'null' }, { Origin: `${ORIGIN}/` },
  { Origin: 'https://attacker.example.invalid' }, { Origin: `${ORIGIN}:443` },
  { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' }, { 'Sec-Fetch-Site': 'none' },
]) {
  test(`POST requires exact Origin and compatible fetch metadata: ${JSON.stringify(headers)}`, async t => {
    const api = await setup(t);
    await error(await api.send(CONTACT, { headers }), 403, 'invalid_contact');
    assert.equal(api.calls.length, 0);
  });
}

test('POST permits absent fetch metadata but never absent Origin', async t => {
  const api = await setup(t);
  await accepted(await api.send(CONTACT, { headers: { 'Sec-Fetch-Site': null } }));
});

test('GET refuses cross-origin browser access without exposing configuration', async t => {
  const api = await setup(t);
  for (const headers of [{ Origin: 'https://attacker.example.invalid' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.deepEqual(await (await api.send(undefined, { method: 'GET', headers })).json(), { enabled: false });
  }
});

for (const method of ['PUT', 'DELETE', 'OPTIONS', 'HEAD']) {
  test(`Unsupported method ${method} has a predictable error and Allow header`, async t => {
    const api = await setup(t);
    const response = await api.send(undefined, { method });
    assert.equal(response.headers.get('Allow'), 'GET, POST');
    await error(response, 405, 'invalid_contact');
    assert.equal(api.calls.length, 0);
  });
}

for (const type of [null, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonp', 'application/json; charset=iso-8859-1', 'application/problem+json']) {
  test(`Unsupported content type is rejected: ${type}`, async t => {
    const api = await setup(t);
    await error(await api.send(CONTACT, { headers: { 'Content-Type': type } }), 415, 'invalid_contact');
    assert.equal(api.calls.length, 0);
  });
}

test('JSON with a UTF-8 charset is accepted; compressed bodies are not', async t => {
  const api = await setup(t);
  for (const type of ['application/json; charset=utf-8', 'Application/JSON; charset="UTF-8"']) {
    await accepted(await api.send(CONTACT, { headers: { 'Content-Type': type } }));
  }
  await error(await api.send(CONTACT, { headers: { 'Content-Encoding': 'gzip' } }), 415, 'invalid_contact');
  assert.equal(api.calls.length, 4);
});

test('A declared oversized body is refused before provider calls', async t => {
  const api = await setup(t);
  await error(await api.send(CONTACT, { headers: { 'Content-Length': '16385' } }), 413, 'invalid_contact');
  assert.equal(api.calls.length, 0);
});

test('The actual body is bounded even with a misleading Content-Length', async t => {
  const api = await setup(t);
  await error(await api.send({ ...CONTACT, padding: 'x'.repeat(16384) }, { headers: { 'Content-Length': '1' } }), 413, 'invalid_contact');
  assert.equal(api.calls.length, 0);
});

test('Exact 16 KiB JSON is allowed while an extra byte is refused', async t => {
  const api = await setup(t);
  const base = JSON.stringify({ ...CONTACT, padding: '' });
  const body = JSON.stringify({ ...CONTACT, padding: 'x'.repeat(16384 - Buffer.byteLength(base)) });
  assert.equal(Buffer.byteLength(body), 16384);
  await accepted(await api.send(CONTACT, { body }));
  await error(await api.send(CONTACT, { body: `${body} ` }), 413, 'invalid_contact');
  assert.equal(api.calls.length, 2);
});

test('Body limit counts UTF-8 bytes, not characters', async t => {
  const api = await setup(t);
  const body = JSON.stringify({ ...CONTACT, padding: '\u05d0'.repeat(9000) });
  assert.ok(body.length < 16384 && Buffer.byteLength(body) > 16384);
  await error(await api.send(CONTACT, { body }), 413, 'invalid_contact');
  assert.equal(api.calls.length, 0);
});

test('Chunked oversized streams are canceled at the byte cap', async t => {
  const api = await setup(t);
  let canceled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(8192));
      controller.enqueue(new Uint8Array(8193));
    },
    cancel() { canceled = true; },
  });
  await error(await api.send(CONTACT, { body }), 413, 'invalid_contact');
  assert.equal(canceled, true);
  assert.equal(api.calls.length, 0);
});

test('UTF-8 split across stream chunks is correctly decoded', async t => {
  const api = await setup(t);
  const bytes = new TextEncoder().encode(JSON.stringify({ ...CONTACT, name: '\u05d0' }));
  const split = bytes.indexOf(0xd7) + 1;
  const body = new ReadableStream({ start(controller) {
    controller.enqueue(bytes.slice(0, split));
    controller.enqueue(bytes.slice(split));
    controller.close();
  } });
  await accepted(await api.send(CONTACT, { body }));
  assert.match(JSON.parse(api.calls[1].init.body).text, /Name: \u05d0/);
});

for (const body of ['', '{bad json', 'null', '[]', 'true', '"text"', new Uint8Array([0xff, 0xff])]) {
  test(`Malformed or nonobject JSON/UTF-8 is invalid: ${String(body)}`, async t => {
    const api = await setup(t);
    await error(await api.send(CONTACT, { body }), 400, 'invalid_contact');
    assert.equal(api.calls.length, 0);
  });
}

for (const [field, value] of [
  ['audience', 'subscriber'], ['audience', null], ['name', ' '], ['name', 'x'.repeat(81)],
  ['name', 'Header\r\nBcc:other@example.invalid'], ['name', 1], ['email', ''], ['email', 'bad-address'],
  ['email', 'visitor@example.invalid\r\nBcc:other@example.invalid'], ['email', 'x'.repeat(255)],
  ['message', ' '], ['message', 'x'.repeat(2001)], ['message', 'bad\u0000message'],
  ['message', 'bad\u000bmessage'], ['message', 'bad\u007fmessage'], ['message', {}],
  ['business', 'x'.repeat(121)], ['business', 'Header\nvalue'], ['business', 1], ['business', null],
  ['language', 'fr'], ['language', undefined], ['website', undefined], ['website', false],
  ['turnstileToken', ''], ['turnstileToken', undefined], ['turnstileToken', 'bad token'],
  ['turnstileToken', 'bad\u0000token'], ['turnstileToken', 'x'.repeat(2049)],
]) {
  test(`Invalid field is rejected by the shared/server model: ${field} ${JSON.stringify(value)?.slice(0, 45)}`, async t => {
    const api = await setup(t);
    await error(await api.send({ ...CONTACT, [field]: value }), 400, 'invalid_contact');
    assert.equal(api.calls.length, 0);
  });
}

test('Required fields cannot be omitted', async t => {
  const api = await setup(t);
  for (const field of ['name', 'email', 'message', 'audience']) {
    const input = { ...CONTACT };
    delete input[field];
    await error(await api.send(input), 400, 'invalid_contact');
  }
  assert.equal(api.calls.length, 0);
});

test('Shared model exact limits and optional joining phone are accepted', async t => {
  const api = await setup(t);
  const email = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`;
  assert.equal(email.length, 254);
  await accepted(await api.send({ ...JOINING, name: 'n'.repeat(80), email, business: 'b'.repeat(120), location: 'l'.repeat(120), message: 'm'.repeat(2000) }));
  await accepted(await api.send(JOINING));
});

for (const audience of ['customer', 'producer']) {
  for (const language of ['he', 'en']) {
    test(`Fixed recipient, sender, reply-to, localized subject, and plaintext: ${audience}/${language}`, async t => {
      const api = await setup(t);
      const input = {
        ...CONTACT, audience, language, name: ' Example Visitor ', email: " o'connor+tag@example.invalid ",
        business: ' Example Farm ', location: ' Example Town ', productTypes: ['cheese', 'produce'], phone: '053-829-8810',
        message: ' First line\r\n<script>alert(1)</script>\tlast line ',
        to: 'attacker@example.invalid', from: 'spoof@example.invalid', reply_to: 'spoof@example.invalid',
        subject: 'Injected\r\nBcc:attacker@example.invalid', bcc: 'attacker@example.invalid', html: '<h1>Injected</h1>',
      };
      await accepted(await api.send(input));
      assert.equal(api.calls.length, 2);
      const verify = api.calls[0];
      assert.equal(verify.init.method, 'POST');
      assert.equal(verify.init.body.get('secret'), ENV.CONTACT_TURNSTILE_SECRET_KEY);
      assert.equal(verify.init.body.get('response'), input.turnstileToken);
      assert.deepEqual([...verify.init.body.keys()], ['secret', 'response']);
      const resend = api.calls[1];
      const copy = language === 'he' ? hebrew : dynamicEnglish;
      const key = resend.init.headers['Idempotency-Key'];
      assert.deepEqual(JSON.parse(resend.init.body), {
        from: `SHORESH <${ENV.CONTACT_FROM_EMAIL}>`, to: [storeConfig.contactEmail], reply_to: "o'connor+tag@example.invalid",
        subject: audience === 'producer' ? `${copy.contactJoiningSubject} | Example Farm | #${key.slice(-20).toUpperCase()}` : copy.contactCustomerSubject,
        text: audience === 'producer' ? contactEmailText(normalizeContactMessage(input), language) :
          `Name: Example Visitor\nEmail: o'connor+tag@example.invalid\nBusiness: \n\nMessage:\nFirst line\n<script>alert(1)</script>\tlast line`,
      });
      assert.equal(resend.init.headers.Authorization, `Bearer ${ENV.RESEND_API_KEY}`);
      assert.equal(resend.init.headers['Content-Type'], 'application/json');
      assert.match(key, audience === 'producer' ? /^contact-join\/[0-9a-f]{64}$/ : /^contact\/[0-9a-f]{64}$/);
      assert.equal(verify.init.redirect, 'error');
      assert.equal(resend.init.redirect, 'error');
      assert.ok(verify.init.signal instanceof AbortSignal && resend.init.signal instanceof AbortSignal);
    });
  }
}

test('Nonempty and whitespace honeypots reject without CAPTCHA or email calls', async t => {
  const api = await setup(t);
  for (const website of ['https://spam.example.invalid', ' ']) {
    await error(await api.send({ ...CONTACT, website }), 403, 'verification_failed');
  }
  assert.equal(api.calls.length, 0);
});

for (const verification of [
  { success: false, action: 'contact', hostname: new URL(ORIGIN).hostname },
  { success: 'true', action: 'contact', hostname: new URL(ORIGIN).hostname },
  { success: true, action: 'login', hostname: new URL(ORIGIN).hostname },
  { success: true, action: 'contact', hostname: 'attacker.example.invalid' },
  { success: true, action: 'contact', hostname: `sub.${new URL(ORIGIN).hostname}` },
  { success: true, action: 'contact', hostname: ORIGIN }, { success: true }, {},
]) {
  test(`Turnstile requires exact success, action, and hostname: ${JSON.stringify(verification)}`, async t => {
    const api = await setup(t, { verification });
    await error(await api.send(), 403, 'verification_failed');
    assert.equal(api.calls.length, 1);
  });
}

test('Turnstile HTTP rejection never sends email or exposes provider diagnostics', async t => {
  const api = await setup(t, { verificationStatus: 500, verification: { secret: ENV.CONTACT_TURNSTILE_SECRET_KEY } });
  await error(await api.send(), 403, 'verification_failed');
  assert.equal(api.calls.length, 1);
});

test('Approved preview diagnostics log only sanitized verification metadata', async t => {
  const logs = [];
  t.mock.method(console, 'log', value => logs.push(JSON.parse(value)));
  const origin = 'https://approved-preview.pages.dev';
  const api = await setup(t, { origin, env: { CONTACT_PUBLIC_ORIGIN: origin, CONTACT_DEBUG: 'true' },
    verification: { success: false, 'error-codes': ['invalid-input-secret', ENV.CONTACT_TURNSTILE_SECRET_KEY, CONTACT.email] } });
  const response = await api.send();
  await error(response, 403, 'verification_failed');
  assert.deepEqual(logs, [{ event: 'contact_verification', providerStatus: 200, success: false,
    actionMatches: false, hostnameMatches: false, errorCodes: ['invalid-input-secret'] }]);
  assert.deepEqual(JSON.parse(response.headers.get('X-Contact-Verification')), logs[0]);
  assert.equal(api.calls.length, 1);
});

test('Preview diagnostics never activate on the canonical production origin', async t => {
  const logs = [];
  t.mock.method(console, 'log', value => logs.push(value));
  const api = await setup(t, { env: { CONTACT_DEBUG: 'true' }, verification: { success: false } });
  const response = await api.send();
  await error(response, 403, 'verification_failed');
  assert.equal(response.headers.get('X-Contact-Verification'), null);
  assert.deepEqual(logs, []);
});

test('Preview transport diagnostics do not log private exception details', async t => {
  const logs = [];
  t.mock.method(console, 'log', value => logs.push(JSON.parse(value)));
  const origin = 'https://approved-preview.pages.dev';
  const api = await setup(t, { origin, env: { CONTACT_PUBLIC_ORIGIN: origin, CONTACT_DEBUG: 'true' },
    fetch: async () => { throw new Error('private ' + ENV.CONTACT_TURNSTILE_SECRET_KEY); } });
  const response = await api.send();
  await error(response, 403, 'verification_failed');
  assert.deepEqual(logs, [{ event: 'contact_verification', providerRequestFailed: true }]);
  assert.deepEqual(JSON.parse(response.headers.get('X-Contact-Verification')), logs[0]);
});

test('Malformed Turnstile JSON and network errors fail verification only', async t => {
  let malformed = true;
  const api = await setup(t, { fetch: async () => {
    if (malformed) return new Response('not JSON');
    throw new Error(`provider-private-detail ${ENV.CONTACT_TURNSTILE_SECRET_KEY}`);
  } });
  await error(await api.send(), 403, 'verification_failed');
  malformed = false;
  await error(await api.send(), 403, 'verification_failed');
  assert.equal(api.calls.length, 2);
});

for (const target of [VERIFY_URL, RESEND_URL]) {
  for (const phase of ['fetch', 'body']) {
    test(`Bounded ${target === VERIFY_URL ? 'Turnstile' : 'Resend'} ${phase} timeout aborts and never claims success`, async t => {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      let reached;
      const started = new Promise(resolve => { reached = resolve; });
      let signal;
      const api = await setup(t, { fetch: async (url, init) => {
        if (url !== target) return new Response(JSON.stringify({ success: true, action: 'contact', hostname: new URL(ORIGIN).hostname }));
        signal = init.signal;
        reached();
        // Ignore abort on purpose: the endpoint's deadline must still bound the call.
        if (phase === 'fetch') return new Promise(() => {});
        return { ok: true, json: () => new Promise(() => {}) };
      } });
      const pending = api.send();
      await started;
      t.mock.timers.tick(target === VERIFY_URL ? 5000 : 8000);
      await error(await pending, target === VERIFY_URL ? 403 : 504, target === VERIFY_URL ? 'verification_failed' : 'delivery_unknown');
      assert.equal(signal.aborted, true);
      assert.equal(api.calls.length, target === VERIFY_URL ? 1 : 2);
    });
  }
}

for (const deliveryStatus of [400, 401, 403, 409, 429, 500]) {
  test(`Resend rejection ${deliveryStatus} is delivery_failed, never a fake acceptance`, async t => {
    const api = await setup(t, { deliveryStatus, delivery: { message: `private ${ENV.RESEND_API_KEY} ${ENV.CONTACT_FROM_EMAIL}`, id: DELIVERY_ID } });
    await error(await api.send(), 502, 'delivery_failed');
    assert.equal(api.calls.length, 2);
  });
}

for (const delivery of [{}, { id: null }, { id: '' }, { id: 'not-a-delivery-uuid' }, { id: '<script>bad</script>' }]) {
  test(`Resend 2xx without a valid delivery ID is not success: ${JSON.stringify(delivery)}`, async t => {
    const api = await setup(t, { delivery });
    await error(await api.send(), 504, 'delivery_unknown');
  });
}

for (const deliveryStatus of [200, 201, 202]) {
  test(`Resend ${deliveryStatus} with UUID means only accepted for sending`, async t => {
    const api = await setup(t, { deliveryStatus });
    await accepted(await api.send());
    assert.equal(api.calls.length, 2);
  });
}

test('Resend malformed successful JSON and transport errors preserve delivery uncertainty', async t => {
  let malformed = true;
  const api = await setup(t, { fetch: async url => {
    if (url === VERIFY_URL) return new Response(JSON.stringify({ success: true, action: 'contact', hostname: new URL(ORIGIN).hostname }));
    if (malformed) return new Response('provider non-JSON private diagnostics');
    throw new TypeError(`private transport details ${ENV.RESEND_API_KEY}`);
  } });
  await error(await api.send(), 504, 'delivery_unknown');
  malformed = false;
  await error(await api.send(), 504, 'delivery_unknown');
});

test('Known provider HTTP rejections do not read potentially stalled/private error bodies', async t => {
  let rejectVerification = true;
  const api = await setup(t, { fetch: async url => {
    if (!rejectVerification && url === VERIFY_URL) return new Response(JSON.stringify({ success: true, action: 'contact', hostname: new URL(ORIGIN).hostname }));
    return { ok: false, json: () => assert.fail('Provider rejection body must not be read') };
  } });
  await error(await api.send(), 403, 'verification_failed');
  rejectVerification = false;
  await error(await api.send(), 502, 'delivery_failed');
});

test('Equivalent normalized retries with fresh tokens have the same hashed idempotency key', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-22T12:00:00Z'));
  const api = await setup(t);
  await accepted(await api.send({ ...CONTACT, name: ' Example Visitor ', message: ' First\r\nSecond ' }));
  await accepted(await api.send({ ...CONTACT, message: 'First\nSecond', turnstileToken: 'another-fresh-fake-token' }));
  const deliveries = api.calls.filter(call => call.url === RESEND_URL);
  assert.equal(deliveries[0].init.headers['Idempotency-Key'], deliveries[1].init.headers['Idempotency-Key']);
  assert.match(deliveries[0].init.headers['Idempotency-Key'], /^contact\/[0-9a-f]{64}$/);
  assert.doesNotMatch(deliveries[0].init.headers['Idempotency-Key'], /Visitor|example|192\.0\.2|token/);
});

for (const language of ['he', 'en']) {
  test(`Different store owners and requests have distinct joining subjects: ${language}`, async t => {
    t.mock.method(Date, 'now', () => Date.parse('2026-12-24T12:00:00Z'));
    const api = await setup(t);
    const input = { ...JOINING, language };
    await accepted(await api.send({ ...input, email: 'first@example.invalid' }));
    await accepted(await api.send({ ...input, email: 'second@example.invalid' }));
    await accepted(await api.send({ ...input, email: 'first@example.invalid', message: 'A different joining request.' }));
    const deliveries = api.calls.filter(call => call.url === RESEND_URL);
    const subjects = deliveries.map(call => JSON.parse(call.init.body).subject);
    const prefix = (language === 'he' ? hebrew : dynamicEnglish).contactJoiningSubject;
    assert.equal(new Set(subjects).size, 3);
    for (const subject of subjects) {
      assert.ok(subject.startsWith(prefix + ' | Example Store | #'));
      assert.match(subject, /#[A-F0-9]{20}$/);
    }
  });
}

test('Joining retries preserve the complete provider payload and use a new key namespace', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-24T12:00:00Z'));
  const api = await setup(t);
  await accepted(await api.send({ ...JOINING, name: ' Example Visitor ', business: ' Example Store ', message: ' First\r\nSecond ', productTypes: ['cheese', 'produce'] }));
  await accepted(await api.send({ ...JOINING, message: 'First\nSecond', productTypes: ['produce', 'cheese'], turnstileToken: 'another-fresh-fake-token' }));
  const deliveries = api.calls.filter(call => call.url === RESEND_URL);
  assert.equal(deliveries[0].init.body, deliveries[1].init.body);
  assert.equal(deliveries[0].init.headers['Idempotency-Key'], deliveries[1].init.headers['Idempotency-Key']);
  assert.match(deliveries[0].init.headers['Idempotency-Key'], /^contact-join\/[0-9a-f]{64}$/);
});

test('Joining requests without a business name fail before any provider calls', async t => {
  const api = await setup(t);
  await error(await api.send({ ...JOINING, business: '', language: 'he' }), 400, 'invalid_contact');
  assert.equal(api.calls.length, 0);
});

for (const [field, value] of [['location', ''], ['location', 'x'.repeat(121)], ['location', 'Town\nHeader'],
  ['productTypes', []], ['productTypes', 'produce'], ['productTypes', ['unknown']], ['productTypes', ['produce', 'produce']],
  ['phone', 'call-me'], ['phone', '053\n8298810'], ['message', ' ']]) {
  test(`Invalid structured joining field is rejected before providers: ${field} ${JSON.stringify(value)}`, async t => {
    const api = await setup(t);
    await error(await api.send({ ...JOINING, [field]: value }), 400, 'invalid_contact');
    assert.equal(api.calls.length, 0);
  });
}

test('Message, audience, language, and UTC date distinguish delivery keys', async t => {
  let now = Date.parse('2026-12-22T23:59:59Z');
  t.mock.method(Date, 'now', () => now);
  const api = await setup(t);
  for (const input of [CONTACT, { ...CONTACT, message: 'Different' }, JOINING, { ...CONTACT, language: 'he' }]) {
    await accepted(await api.send(input));
  }
  now = Date.parse('2026-12-23T00:00:00Z');
  await accepted(await api.send());
  const keys = api.calls.filter(call => call.url === RESEND_URL).map(call => call.init.headers['Idempotency-Key']);
  assert.equal(new Set(keys).size, 5);
});

test('Independent isolates share delivery keys but not local rate-limit maps', async t => {
  t.mock.method(Date, 'now', () => Date.parse('2026-12-22T12:00:00Z'));
  const first = await setup(t);
  for (let i = 0; i < 5; i++) await accepted(await first.send());
  await error(await first.send(), 429, 'rate_limited');
  const key = first.calls[1].init.headers['Idempotency-Key'];
  const second = await setup(t);
  await accepted(await second.send());
  assert.equal(second.calls[1].init.headers['Idempotency-Key'], key);
});

test('IP limit bounds attempts, returns Retry-After, and expires after ten minutes', async t => {
  let now = Date.parse('2026-12-22T12:00:00Z');
  t.mock.method(Date, 'now', () => now);
  const api = await setup(t);
  for (let i = 0; i < 5; i++) await accepted(await api.send());
  const limited = await api.send();
  assert.equal(limited.headers.get('Retry-After'), '600');
  await error(limited, 429, 'rate_limited');
  assert.equal(api.calls.length, 10);
  now += 600000;
  await accepted(await api.send());
  assert.equal(api.calls.length, 12);
});

test('Invalid and honeypot attempts also consume the IP budget', async t => {
  const api = await setup(t);
  for (let i = 0; i < 4; i++) await error(await api.send({ ...CONTACT, name: '' }), 400, 'invalid_contact');
  await error(await api.send({ ...CONTACT, website: 'spam' }), 403, 'verification_failed');
  await error(await api.send(), 429, 'rate_limited');
  assert.equal(api.calls.length, 0);
});

test('Map capacity is bounded at 1000, preserves existing limits, and prunes expired keys', async t => {
  let now = Date.parse('2026-12-22T12:00:00Z');
  t.mock.method(Date, 'now', () => now);
  const api = await setup(t);
  const ip = index => `198.51.${Math.floor(index / 256)}.${index % 256}`;
  for (let i = 0; i < 1000; i++) {
    await error(await api.send({}, { headers: { 'CF-Connecting-IP': ip(i) } }), 400, 'invalid_contact');
  }
  await error(await api.send(CONTACT, { headers: { 'CF-Connecting-IP': ip(1000) } }), 429, 'rate_limited');
  for (let i = 0; i < 4; i++) await accepted(await api.send(CONTACT, { headers: { 'CF-Connecting-IP': ip(0) } }));
  await error(await api.send(CONTACT, { headers: { 'CF-Connecting-IP': ip(0) } }), 429, 'rate_limited');
  assert.equal(api.calls.length, 8);
  now += 600000;
  for (let i = 1000; i < 1010; i++) await accepted(await api.send(CONTACT, { headers: { 'CF-Connecting-IP': ip(i) } }));
  assert.equal(api.calls.length, 28);
});

test('GET and invalid origins do not consume the POST IP budget', async t => {
  const api = await setup(t);
  for (let i = 0; i < 6; i++) {
    assert.equal((await api.send(undefined, { method: 'GET' })).status, 200);
    await error(await api.send(CONTACT, { headers: { Origin: 'https://attacker.example.invalid' } }), 403, 'invalid_contact');
  }
  await accepted(await api.send());
});

test('Absent or malformed trusted IP headers bypass only the secondary local limit', async t => {
  const api = await setup(t);
  for (const ip of [null, 'not-an-ip']) {
    for (let i = 0; i < 6; i++) await accepted(await api.send(CONTACT, { headers: { 'CF-Connecting-IP': ip } }));
  }
  assert.equal(api.calls.filter(call => call.url === VERIFY_URL).length, 12);
});

test('Handler logs nothing by default and private joining storage remains explicitly opt-in', async t => {
  for (const method of ['log', 'warn', 'error', 'info', 'debug']) {
    t.mock.method(console, method, () => assert.fail(`Unexpected app log: ${method}`));
  }
  const api = await setup(t, { deliveryStatus: 500 });
  await error(await api.send(), 502, 'delivery_failed');
  const source = await readFile(new URL('../functions/api/contact.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\b(?:D1|DATABASE|localStorage|sessionStorage|indexedDB|waitlist|subscribe)\b|env\.(?:DB|KV|R2)|\.put\(|node:fs/);
  assert.match(source, /const rateLimits = new Map\(\)/);
  assert.match(source, /digest\(`\$\{rateSalt\}:\$\{ip\}`\)/);
  assert.match(source, /const workflow = joining && env.ADMIN_WORKFLOW_ENABLED === 'true'/);
});

test('Setup documentation has required frontmatter and accurately names all bindings', async () => {
  const doc = await readFile(new URL('../CONTACT_SETUP.md', import.meta.url), 'utf8');
  assert.match(doc, /^---\ndoc_type: architecture\ntitle: .+\ndescription: .+\ntags:\n(?:  - .+\n)+---\n/);
  for (const key of [...Object.keys(ENV), 'CONTACT_PUBLIC_ORIGIN']) assert.ok(doc.includes(`\`${key}\``));
  assert.ok(doc.includes('not global enforcement'));
  assert.ok(doc.includes('onboarding@resend.dev'));
  assert.ok(doc.includes('provider might already have accepted'));
  assert.ok(doc.includes('fetch_redirect_error'));
  assert.ok(doc.includes('2026-12-22'));
});
