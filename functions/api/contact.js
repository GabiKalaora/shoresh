import { emailLink, normalizeContactMessage, contactEmailText } from '../../contact-model.js';
import { storeConfig } from '../../config.js';
import { dynamicEnglish, hebrew } from '../../translations.js';
import { captureJoiningRequest, recordJoiningDelivery } from '../../joining-workflow-store.js';

const BODY_LIMIT = 16 * 1024;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 5;
const RATE_MAX_KEYS = 1000;
const rateLimits = new Map();
let rateSalt;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
      ...headers,
    },
  });
}

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function rateLimit(request) {
  rateSalt ||= crypto.randomUUID();
  const now = Date.now();
  for (const [key, entry] of rateLimits) {
    if (entry.expires <= now) rateLimits.delete(key);
  }
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip || !/^[a-f0-9:.]{3,64}$/i.test(ip)) return 0;
  const key = await digest(`${rateSalt}:${ip}`);
  const entry = rateLimits.get(key);
  if (entry) {
    if (entry.count >= RATE_LIMIT) return Math.max(1, Math.ceil((entry.expires - now) / 1000));
    entry.count += 1;
  } else {
    // Reject new keys at capacity instead of evicting active limits.
    if (rateLimits.size >= RATE_MAX_KEYS) return Math.max(1, Math.ceil((Math.min(...Array.from(rateLimits.values(), item => item.expires)) - now) / 1000));
    rateLimits.set(key, { count: 1, expires: now + RATE_WINDOW_MS });
  }
  return 0;
}

async function readContact(request) {
  const length = request.headers.get('Content-Length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > BODY_LIMIT)) {
    throw Object.assign(new Error('invalid_contact'), { status: 413 });
  }
  if (!request.body) throw new Error('invalid_contact');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BODY_LIMIT) {
        void reader.cancel().catch(() => {});
        throw Object.assign(new Error('invalid_contact'), { status: 413 });
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  const input = JSON.parse(text);
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !['he', 'en'].includes(input.language) || typeof input.website !== 'string' ||
      typeof input.turnstileToken !== 'string' || !/^[^\s\u0000-\u001f\u007f]{1,2048}$/.test(input.turnstileToken) ||
      (input.business !== undefined && (typeof input.business !== 'string' || input.business.length > 120 || /[\u0000-\u001f\u007f]/.test(input.business))) ||
      (input.businessType !== undefined && (typeof input.businessType !== 'string' || input.businessType.length > 20 || /[\u0000-\u001f\u007f]/.test(input.businessType)))) {
    throw new Error('invalid_contact');
  }
  return { contact: normalizeContactMessage(input), language: input.language, website: input.website, token: input.turnstileToken };
}

async function providerRequest(url, init, timeout) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('provider_timeout'));
    }, timeout);
  });
  try {
    return await Promise.race([deadline, (async () => {
      const response = await fetch(url, { ...init, signal: controller.signal, redirect: 'error' });
      if (!response.ok) return { response, data: null };
      let data = null;
      try {
        data = await response.json();
      } catch (error) {
        if (controller.signal.aborted || !(error instanceof SyntaxError)) throw error;
      }
      return { response, data };
    })()]);
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest({ request, env = {} }) {
  const fail = (error, status, headers) => json({ ok: false, error }, status, headers);
  let origin;
  let configured = false;
  try {
    const value = env.CONTACT_PUBLIC_ORIGIN === undefined ? storeConfig.publicOrigin : env.CONTACT_PUBLIC_ORIGIN;
    const url = new URL(value);
    if (typeof value === 'string' && url.protocol === 'https:' && value === url.origin) origin = url.origin;
    configured = Boolean(origin && env.CONTACT_ENABLED === 'true' &&
      typeof env.RESEND_API_KEY === 'string' && /^re_[a-z0-9_-]{16,128}$/i.test(env.RESEND_API_KEY) &&
      emailLink(env.CONTACT_FROM_EMAIL) && emailLink(storeConfig.contactEmail) &&
      typeof env.CONTACT_TURNSTILE_SITE_KEY === 'string' && /^[a-z0-9_-]{20,128}$/i.test(env.CONTACT_TURNSTILE_SITE_KEY) &&
      typeof env.CONTACT_TURNSTILE_SECRET_KEY === 'string' && /^[a-z0-9_-]{20,128}$/i.test(env.CONTACT_TURNSTILE_SECRET_KEY) &&
      new URL(request.url).origin === origin);
  } catch {
    configured = false;
  }
  const requestOrigin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  const sameOrigin = requestOrigin === origin && (fetchSite === null || fetchSite === 'same-origin');
  if (request.method === 'GET') {
    if (!configured || (requestOrigin !== null && requestOrigin !== origin) || (fetchSite !== null && fetchSite !== 'same-origin')) return json({ enabled: false });
    return json({ enabled: true, turnstileSiteKey: env.CONTACT_TURNSTILE_SITE_KEY,
      ...(env.ADMIN_WORKFLOW_ENABLED === 'true' ? { joiningWorkflow: Boolean(env.JOINING_DB) } : {}) });
  }
  if (request.method !== 'POST') return fail('invalid_contact', 405, { Allow: 'GET, POST' });
  if (!configured) return fail('capture_unavailable', 503);
  if (!sameOrigin) return fail('invalid_contact', 403);
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(request.headers.get('Content-Type') ?? '') ||
      ![null, 'identity'].includes(request.headers.get('Content-Encoding'))) return fail('invalid_contact', 415);
  try {
    const retryAfter = await rateLimit(request);
    if (retryAfter) return fail('rate_limited', 429, { 'Retry-After': String(retryAfter) });
  } catch {
    return fail('capture_unavailable', 503);
  }
  let input;
  try {
    input = await readContact(request);
  } catch (error) {
    return fail('invalid_contact', error.status === 413 ? 413 : 400);
  }
  if (input.website !== '') return fail('verification_failed', 403);
  const debug = env.CONTACT_DEBUG === 'true' && origin !== storeConfig.publicOrigin;
  try {
    const { response, data } = await providerRequest('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.CONTACT_TURNSTILE_SECRET_KEY, response: input.token }),
    }, 5000);
    const verification = {
      event: 'contact_verification', providerStatus: response.status, success: data?.success === true,
      actionMatches: data?.action === 'contact', hostnameMatches: data?.hostname === new URL(origin).hostname,
      errorCodes: Array.isArray(data?.['error-codes']) ? data['error-codes'].filter(code => ['missing-input-secret', 'invalid-input-secret', 'missing-input-response', 'invalid-input-response', 'bad-request', 'timeout-or-duplicate', 'internal-error'].includes(code)) : [],
    };
    if (debug) console.log(JSON.stringify(verification));
    if (!response.ok || data?.success !== true || data.action !== 'contact' || data.hostname !== new URL(origin).hostname) return fail('verification_failed', 403,
      debug ? { 'X-Contact-Verification': JSON.stringify(verification) } : {});
  } catch {
    if (debug) console.log(JSON.stringify({ event: 'contact_verification', providerRequestFailed: true }));
    return fail('verification_failed', 403, debug ? { 'X-Contact-Verification': '{"event":"contact_verification","providerRequestFailed":true}' } : {});
  }
  const { contact, language } = input;
  const copy = language === 'he' ? hebrew : dynamicEnglish;
  const joining = contact.audience === 'producer';
  let idempotencyKey;
  try {
    // Exclude the single-use CAPTCHA token so retries share the same delivery key.
    // Joining emails use a new namespace because their subject changes the provider payload.
    idempotencyKey = (joining ? 'contact-join/' : 'contact/') + await digest(JSON.stringify([contact, language, new Date(Date.now()).toISOString().slice(0, 10)]));
  } catch {
    return fail('capture_unavailable', 503);
  }
  let workflowId;
  const workflow = joining && env.ADMIN_WORKFLOW_ENABLED === 'true';
  if (workflow) {
    try {
      if (!env.JOINING_DB) return fail('capture_unavailable', 503);
      workflowId = await captureJoiningRequest(env.JOINING_DB, contact, language, idempotencyKey);
    } catch { return fail('capture_unavailable', 503); }
  }
  const recordDelivery = async delivery => {
    if (!workflowId) return;
    // The request is already durable; a notification-status failure must not resend or misreport email acceptance.
    try { await recordJoiningDelivery(env.JOINING_DB, workflowId, delivery); } catch { /* Remains pending for owner review. */ }
  };
  const body = {
    from: `SHORESH <${env.CONTACT_FROM_EMAIL}>`,
    to: [storeConfig.contactEmail],
    reply_to: contact.email,
    subject: joining ? `${copy.contactJoiningSubject} | ${contact.business || contact.name} | #${idempotencyKey.slice(-20).toUpperCase()}` : copy.contactCustomerSubject,
    text: contactEmailText(contact, language),
  };
  try {
    const { response, data } = await providerRequest('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }, 8000);
    if (!response.ok) { await recordDelivery('failed'); return fail('delivery_failed', 502); }
    if (typeof data?.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id)) {
      await recordDelivery('unknown'); return fail('delivery_unknown', 504);
    }
    await recordDelivery('accepted');
    return json({ ok: true, accepted: true }, 202);
  } catch {
    await recordDelivery('unknown');
    return fail('delivery_unknown', 504);
  }
}
