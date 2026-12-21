const encoder = new TextEncoder();
const securityHeaders = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

export function publicOrigin(env) {
  try {
    const url = new URL(env.WAITLIST_PUBLIC_ORIGIN);
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
        (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) return null;
    return url.origin;
  } catch { return null; }
}

export function captureConfigured(env, request) {
  const origin = publicOrigin(env);
  return Boolean(env.CAPTURE_ENABLED === 'true' && env.WAITLIST_DB?.prepare && env.WAITLIST_DB?.batch &&
    typeof env.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim() &&
    typeof env.WAITLIST_FROM_EMAIL === 'string' && env.WAITLIST_FROM_EMAIL.trim() === env.WAITLIST_FROM_EMAIL &&
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(env.WAITLIST_FROM_EMAIL) &&
    typeof env.TURNSTILE_SECRET_KEY === 'string' && env.TURNSTILE_SECRET_KEY.trim() &&
    typeof env.TURNSTILE_SITE_KEY === 'string' && env.TURNSTILE_SITE_KEY.trim() === env.TURNSTILE_SITE_KEY &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(env.TURNSTILE_SITE_KEY) &&
    typeof env.WAITLIST_RATE_LIMIT_SECRET === 'string' && env.WAITLIST_RATE_LIMIT_SECRET.length >= 32 &&
    origin && new URL(request.url).origin === origin);
}

export function sameOrigin(request, env) {
  const origin = publicOrigin(env);
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  return origin && new URL(request.url).origin === origin && request.headers.get('Origin') === origin &&
    (!fetchSite || fetchSite === 'same-origin');
}

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...securityHeaders, 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}

export function error(code, status = 400, headers = {}) {
  return json({ ok: false, error: code }, status, headers);
}

export async function readBody(request, limit) {
  const declared = request.headers.get('Content-Length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) throw new Error('body_limit');
  if (!request.body) throw new Error('invalid_input');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('body_limit'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function hashToken(token) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function newToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function rateKey(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function batch(db, statements) {
  const results = await db.batch(statements);
  if (results.some(result => result.success === false)) throw new Error('storage_unavailable');
  return results;
}

export async function consumeRate(db, key, limit, now) {
  const expires = (Math.floor(now / 3600) + 2) * 3600;
  const results = await batch(db, [
    db.prepare('DELETE FROM waitlist_rate_limits WHERE expires_at <= ?').bind(now),
    db.prepare(`INSERT INTO waitlist_rate_limits (key, attempts, expires_at) VALUES (?, 1, ?)
      ON CONFLICT(key) DO UPDATE SET attempts = attempts + 1 WHERE attempts < ? RETURNING attempts`).bind(key, expires, limit),
  ]);
  return results[1].results.length === 1;
}

export const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function actionPage(action, completed = false) {
  const confirm = action === 'confirm';
  const title = confirm ? 'Confirm your request' : 'Unsubscribe from this request';
  const heTitle = confirm ? '\u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d1\u05e7\u05e9\u05d4' : '\u05d1\u05d9\u05d8\u05d5\u05dc \u05d4\u05d1\u05e7\u05e9\u05d4';
  const message = confirm ? 'Your request is confirmed. This is not an order or a payment.' : 'This request is unsubscribed. No further notifications will be sent for this interest.';
  const heMessage = confirm ? '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05d0\u05d5\u05e9\u05e8\u05d4. \u05d6\u05d5 \u05d0\u05d9\u05e0\u05d4 \u05d4\u05d6\u05de\u05e0\u05d4 \u05d0\u05d5 \u05ea\u05e9\u05dc\u05d5\u05dd.' : '\u05d4\u05d1\u05e7\u05e9\u05d4 \u05d1\u05d5\u05d8\u05dc\u05d4. \u05dc\u05d0 \u05d9\u05d9\u05e9\u05dc\u05d7\u05d5 \u05e2\u05d3\u05db\u05d5\u05e0\u05d9\u05dd \u05e0\u05d5\u05e1\u05e4\u05d9\u05dd \u05e2\u05d1\u05d5\u05e8 \u05d1\u05e7\u05e9\u05d4 \u05d6\u05d5.';
  const nonce = newToken();
  const form = `<p>Only pressing the button changes your request. Opening this page does not.</p>
    <p lang="he" dir="rtl">\u05e8\u05e7 \u05dc\u05d7\u05d9\u05e6\u05d4 \u05e2\u05dc \u05d4\u05db\u05e4\u05ea\u05d5\u05e8 \u05de\u05e9\u05e0\u05d4 \u05d0\u05ea \u05d4\u05d1\u05e7\u05e9\u05d4. \u05e4\u05ea\u05d9\u05d7\u05ea \u05d4\u05e2\u05de\u05d5\u05d3 \u05d0\u05d9\u05e0\u05d4 \u05de\u05e9\u05e0\u05d4 \u05d3\u05d1\u05e8.</p>
    <form method="post" action="/api/waitlist/${action}">
      <label for="token">Email link code / <span lang="he" dir="rtl">\u05e7\u05d5\u05d3 \u05de\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05d1\u05d3\u05d5\u05d0\u05e8</span></label>
      <p id="help">Filled from your email link. If JavaScript is disabled, paste the code after # in that link.</p>
      <p lang="he" dir="rtl">\u05d4\u05e7\u05d5\u05d3 \u05de\u05ea\u05de\u05dc\u05d0 \u05de\u05d4\u05e7\u05d9\u05e9\u05d5\u05e8. \u05d0\u05dd JavaScript \u05de\u05d5\u05e9\u05d1\u05ea, \u05d4\u05d3\u05d1\u05d9\u05e7\u05d5 \u05d0\u05ea \u05d4\u05e7\u05d5\u05d3 \u05e9\u05d0\u05d7\u05e8\u05d9 # \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8.</p>
      <input id="token" name="token" required pattern="[a-f0-9]{64}" maxlength="64" autocomplete="off" aria-describedby="help">
      <button type="submit">${title} / <span lang="he">${heTitle}</span></button>
    </form><script nonce="${nonce}">const token=location.hash.slice(1);if(/^[a-f0-9]{64}$/.test(token))document.getElementById('token').value=token;history.replaceState(null,'',location.pathname);</script>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SHORESH - ${title}</title></head>
    <body><main><h1>${title}</h1><h2 lang="he" dir="rtl">${heTitle}</h2>${completed ? `<p role="status">${message}</p><p lang="he" dir="rtl">${heMessage}</p>` : form}<p><a href="/">SHORESH</a></p></main></body></html>`;
  return new Response(html, { headers: { ...securityHeaders, 'Content-Type': 'text/html; charset=utf-8',
    'Referrer-Policy': 'strict-origin',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` } });
}

export async function handleAction({ request, env }, action) {
  if (request.method === 'GET') return actionPage(action);
  if (request.method !== 'POST') return error('invalid_input', 405, { Allow: 'GET, POST' });
  if (!env.WAITLIST_DB?.prepare || !env.WAITLIST_DB?.batch || !publicOrigin(env) ||
      (action === 'confirm' && !captureConfigured(env, request))) return error('capture_unavailable', 503);
  if (!sameOrigin(request, env)) return error('invalid_input', 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') return error('invalid_input', 415);
  let token;
  try {
    const form = new URLSearchParams(await readBody(request, 1024));
    if (form.getAll('token').length !== 1) throw new Error('invalid_input');
    token = form.get('token');
    if (typeof token !== 'string' || token.length !== 64 || !/^[a-f0-9]{64}$/.test(token)) throw new Error('invalid_input');
  } catch (cause) { return error('invalid_input', cause.message === 'body_limit' ? 413 : 400); }
  const now = Math.floor(Date.now() / 1000);
  const hash = await hashToken(token);
  const db = env.WAITLIST_DB;
  try {
    const selector = 'SELECT interest_id FROM waitlist_tokens WHERE token_hash = ? AND purpose = ? AND expires_at > ?';
    const update = action === 'confirm'
      ? `UPDATE waitlist_interests SET confirmed_at = CASE WHEN state = 'confirmed' THEN confirmed_at ELSE ? END,
          state = 'confirmed', unsubscribed_at = NULL WHERE id = (${selector}) RETURNING id`
      : `UPDATE waitlist_interests SET state = 'unsubscribed', unsubscribed_at = COALESCE(unsubscribed_at, ?)
          WHERE id = (${selector}) RETURNING id`;
    const results = await batch(db, [
      db.prepare(update).bind(now, hash, action, now),
      db.prepare(`DELETE FROM waitlist_tokens WHERE purpose = 'confirm' AND interest_id = (${selector})`).bind(hash, action, now),
    ]);
    if (!results[0].results.length) return error('verification_failed');
    return actionPage(action, true);
  } catch { return error('storage_unavailable', 503); }
}
