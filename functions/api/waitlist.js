import { normalizeInterest } from '../../waitlist-model.js';
import { batch, captureConfigured, consumeRate, error, escapeHtml, hashToken, json, newToken, publicOrigin, rateKey, readBody, sameOrigin } from '../_lib/waitlist.js';

export async function onRequest({ request, env }) {
  if (request.method === 'GET') {
    let enabled = captureConfigured(env, request);
    if (enabled) {
      try { await env.WAITLIST_DB.prepare('SELECT id FROM waitlist_interests LIMIT 1').first(); }
      catch { enabled = false; }
    }
    return json(enabled ? { enabled: true, turnstileSiteKey: env.TURNSTILE_SITE_KEY } : { enabled: false });
  }
  if (request.method !== 'POST') return error('invalid_input', 405, { Allow: 'GET, POST' });
  if (!captureConfigured(env, request)) return error('capture_unavailable', 503);
  if (!sameOrigin(request, env)) return error('invalid_input', 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return error('invalid_input', 415);
  let input, interest;
  try {
    input = JSON.parse(await readBody(request, 8192));
    interest = normalizeInterest(input);
  } catch (cause) { return error(cause.message === 'consent_required' ? 'consent_required' : 'invalid_input', cause.message === 'body_limit' ? 413 : 400); }
  if ((input.website !== undefined && input.website !== '') || typeof input.turnstileToken !== 'string' ||
      !input.turnstileToken.trim() || input.turnstileToken.length > 2048) return error('verification_failed');
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip || ip.length > 64) return error('verification_failed');
  const db = env.WAITLIST_DB;
  const now = Math.floor(Date.now() / 1000);
  const hour = Math.floor(now / 3600);
  const limited = () => error('rate_limited', 429, { 'Retry-After': String((hour + 1) * 3600 - now) });
  try {
    if (!await consumeRate(db, await rateKey(env.WAITLIST_RATE_LIMIT_SECRET, `${hour}:ip:${ip}`), 10, now)) return limited();
  } catch { return error('storage_unavailable', 503); }
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: input.turnstileToken }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return error('verification_failed');
    const verification = await response.json();
    if (verification.success !== true || verification.hostname !== new URL(publicOrigin(env)).hostname ||
        verification.action !== 'waitlist') return error('verification_failed');
  } catch { return error('verification_failed'); }
  try {
    if (!await consumeRate(db, await rateKey(env.WAITLIST_RATE_LIMIT_SECRET, `${hour}:email:${interest.email}`), 3, now)) return limited();
    if (!await consumeRate(db, `global:${hour}`, 100, now)) return limited();
  } catch { return error('storage_unavailable', 503); }

  const confirmToken = newToken(), unsubscribeToken = newToken();
  const confirmHash = await hashToken(confirmToken), unsubscribeHash = await hashToken(unsubscribeToken);
  const identity = [interest.kind, interest.email, interest.boxId];
  let saved;
  try {
    const tokenInsert = `INSERT INTO waitlist_tokens (token_hash, interest_id, purpose, created_at, expires_at)
      SELECT ?, id, ?, ?, ? FROM waitlist_interests WHERE kind = ? AND email = ? AND box_id = ?`;
    const results = await batch(db, [
      db.prepare(`INSERT INTO waitlist_interests
        (id, kind, email, area, box_id, business_name, note, language, utm_source, utm_medium, utm_campaign, utm_content, utm_term, consent_at, privacy_version, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(kind, email, box_id) DO NOTHING`).bind(
        crypto.randomUUID(), interest.kind, interest.email, interest.area, interest.boxId, interest.businessName, interest.note, interest.language,
        interest.attribution.utm_source ?? '', interest.attribution.utm_medium ?? '', interest.attribution.utm_campaign ?? '',
        interest.attribution.utm_content ?? '', interest.attribution.utm_term ?? '', now, interest.privacyVersion, now),
      db.prepare(tokenInsert).bind(confirmHash, 'confirm', now, now + 86400, ...identity),
      db.prepare(tokenInsert).bind(unsubscribeHash, 'unsubscribe', now, now + 180 * 86400, ...identity),
      db.prepare('SELECT id, area, business_name FROM waitlist_interests WHERE kind = ? AND email = ? AND box_id = ?').bind(...identity),
    ]);
    saved = results[3].results[0];
    if (!saved || results[1].meta.changes !== 1 || results[2].meta.changes !== 1) throw new Error('storage_unavailable');
  } catch { return error('storage_unavailable', 503); }
  const origin = publicOrigin(env);
  const confirmUrl = `${origin}/api/waitlist/confirm#${confirmToken}`;
  const unsubscribeUrl = `${origin}/api/waitlist/unsubscribe#${unsubscribeToken}`;
  const purpose = interest.kind === 'customer'
    ? `You requested an email when SHORESH boxes become available in your area (${saved.area}), with interest in: ${interest.boxId}.`
    : `You requested an email response about supplying SHORESH as a producer (${saved.business_name}), in ${saved.area}.`;
  const hePurpose = interest.kind === 'customer'
    ? `\u05d1\u05d9\u05e7\u05e9\u05ea\u05dd \u05e2\u05d3\u05db\u05d5\u05df \u05d1\u05d3\u05d5\u05d0\u05e8 \u05e2\u05dc \u05d6\u05de\u05d9\u05e0\u05d5\u05ea \u05de\u05d0\u05e8\u05d6\u05d9 \u05e9\u05d5\u05e8\u05e9 \u05d1\u05d0\u05d6\u05d5\u05e8 ${saved.area}, \u05e2\u05d1\u05d5\u05e8 ${interest.boxId}.`
    : `\u05d1\u05d9\u05e7\u05e9\u05ea\u05dd \u05de\u05e2\u05e0\u05d4 \u05d1\u05d3\u05d5\u05d0\u05e8 \u05d1\u05e0\u05d5\u05d2\u05e2 \u05dc\u05d0\u05e1\u05e4\u05e7\u05d4 \u05dc\u05e9\u05d5\u05e8\u05e9 \u05db\u05d9\u05e6\u05e8\u05df (${saved.business_name}), \u05d1\u05d0\u05d6\u05d5\u05e8 ${saved.area}.`;
  const instruction = 'Confirm only if you made this request. The confirmation link expires in 24 hours. This is not an order, payment, or general marketing subscription. To decline, unsubscribe below. If this was not you, you can ignore this email; an unconfirmed request receives no availability or producer follow-up notifications.';
  const heInstruction = '\u05d0\u05e9\u05e8\u05d5 \u05e8\u05e7 \u05d0\u05dd \u05d0\u05ea\u05dd \u05d4\u05d2\u05e9\u05ea\u05dd \u05d0\u05ea \u05d4\u05d1\u05e7\u05e9\u05d4. \u05d4\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05d0\u05d9\u05e9\u05d5\u05e8 \u05ea\u05e7\u05e3 \u05dc-24 \u05e9\u05e2\u05d5\u05ea. \u05d6\u05d5 \u05d0\u05d9\u05e0\u05d4 \u05d4\u05d6\u05de\u05e0\u05d4, \u05ea\u05e9\u05dc\u05d5\u05dd \u05d0\u05d5 \u05d4\u05e8\u05e9\u05de\u05d4 \u05dc\u05d3\u05d9\u05d5\u05d5\u05e8 \u05e9\u05d9\u05d5\u05d5\u05e7\u05d9 \u05db\u05dc\u05dc\u05d9. \u05dc\u05d1\u05d9\u05d8\u05d5\u05dc, \u05d4\u05e9\u05ea\u05de\u05e9\u05d5 \u05d1\u05e7\u05d9\u05e9\u05d5\u05e8 \u05dc\u05de\u05d8\u05d4. \u05d0\u05dd \u05dc\u05d0 \u05d1\u05d9\u05e7\u05e9\u05ea\u05dd, \u05d0\u05e4\u05e9\u05e8 \u05dc\u05d4\u05ea\u05e2\u05dc\u05dd; \u05d1\u05e7\u05e9\u05d4 \u05e9\u05dc\u05d0 \u05d0\u05d5\u05e9\u05e8\u05d4 \u05dc\u05d0 \u05ea\u05e7\u05d1\u05dc \u05e2\u05d3\u05db\u05d5\u05e0\u05d9 \u05d6\u05de\u05d9\u05e0\u05d5\u05ea \u05d0\u05d5 \u05de\u05e2\u05e0\u05d4 \u05dc\u05d9\u05e6\u05e8\u05e0\u05d9\u05dd.';
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `waitlist-${confirmHash}` },
      body: JSON.stringify({
        from: env.WAITLIST_FROM_EMAIL, to: [interest.email], subject: 'SHORESH - Confirm your request / \u05d0\u05d9\u05e9\u05d5\u05e8 \u05d4\u05d1\u05e7\u05e9\u05d4',
        text: `${purpose}\n\n${instruction}\n\n${hePurpose}\n\n${heInstruction}\n\nConfirm / \u05d0\u05d9\u05e9\u05d5\u05e8: ${confirmUrl}\n\nUnsubscribe / \u05d1\u05d9\u05d8\u05d5\u05dc: ${unsubscribeUrl}`,
        html: `<h1>SHORESH</h1><p>${escapeHtml(purpose)}</p><p>${instruction}</p><p lang="he" dir="rtl">${escapeHtml(hePurpose)}</p><p lang="he" dir="rtl">${heInstruction}</p><p><a href="${confirmUrl}">Confirm / \u05d0\u05d9\u05e9\u05d5\u05e8</a></p><p><a href="${unsubscribeUrl}">Unsubscribe / \u05d1\u05d9\u05d8\u05d5\u05dc</a></p>`,
      }),
    });
    if (!response.ok) throw new Error('email_unavailable');
    const delivery = await response.json();
    if (typeof delivery.id !== 'string' || !delivery.id.trim()) throw new Error('email_unavailable');
    return json({ ok: true, confirmationSent: true }, 202);
  } catch { return json({ ok: true, confirmationSent: false, error: 'email_unavailable' }, 202); }
}
