import { businessCategories, businessIdPattern, draftIdPattern, normalizeBusinessProfile, normalizeProductDraft } from '../../../business-model.js';
import { ownerAccess, json, fail, readInput, requestIdPattern, validVersion, approved,
  businessRecord, draftRecord, publicationEnabled, publicationTarget } from '../../../admin-api.js';
import { captureJoiningRequest } from '../../../joining-workflow-store.js';
import { workflowRecord } from '../../../joining-workflow-model.js';

export async function onRequest({ request, env = {} }) {
  const denied = await ownerAccess(request, env, ['GET', 'POST']);
  if (denied) return denied;
  const db = env.JOINING_DB, enabled = publicationEnabled(request, env);
  if (request.method === 'GET') {
    const id = new URL(request.url).searchParams.get('businessId');
    if (id !== null && !businessIdPattern.test(id)) return fail('invalid_request');
    try {
      if (!id) {
        const rows = await db.prepare(`SELECT b.* FROM businesses b ORDER BY EXISTS (
          SELECT 1 FROM business_drafts d WHERE d.business_id = b.id AND d.publication_state IN ('publishing', 'uncertain')
        ) DESC, b.created_at DESC, b.id DESC LIMIT 100`).all();
        return json({ ok: true, businesses: rows.results.map(businessRecord), publicationEnabled: enabled });
      }
      const row = await db.prepare('SELECT * FROM businesses WHERE id = ?').bind(id).first();
      if (!row) return fail('invalid_request', 404);
      const drafts = await db.prepare(`SELECT * FROM business_drafts WHERE business_id = ?
        ORDER BY publication_state IN ('publishing', 'uncertain') DESC, created_at DESC, id DESC LIMIT 100`).bind(id).all();
      return json({ ok: true, business: businessRecord(row), drafts: drafts.results.map(draft => draftRecord(draft, row)), publicationEnabled: enabled });
    } catch { return fail('storage_unavailable', 503); }
  }
  let input;
  try { input = await readInput(request); } catch { return fail('invalid_request'); }
  const now = new Date().toISOString();
  try {
    if (input.action === 'seedExample') {
      const target = publicationTarget(request, env);
      if (!target || target === 'main') return fail('forbidden', 403);
      if (input.confirm !== true) return fail('invalid_request');
      const id = Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join('');
      await captureJoiningRequest(db, { audience: 'producer', business: 'בדיקת פרסום פיקטיבית', location: 'אזור בדיקה',
        productTypes: ['honey'], name: 'איש קשר פיקטיבי', email: 'e2e-publication@example.invalid', phone: '',
        message: 'בקשת בדיקה שנוצרה על ידי הבעלים בלבד; אין לשלוח דוא״ל.' }, 'he', 'contact-join/' + id);
      await db.prepare("UPDATE joining_events SET actor = 'owner-example' WHERE request_id = ?").bind(id).run();
      return json({ ok: true, request: workflowRecord(await db.prepare('SELECT * FROM joining_requests WHERE id = ?').bind(id).first()) });
    }
    if (input.action === 'createBusiness') {
      if (typeof input.requestId !== 'string' || !requestIdPattern.test(input.requestId) || !validVersion(input.requestVersion)) return fail('invalid_request');
      const parent = await db.prepare('SELECT * FROM joining_requests WHERE id = ?').bind(input.requestId).first();
      if (!approved(parent)) return fail('not_approved', 409);
      if (parent.version !== input.requestVersion) return fail('conflict', 409);
      const existing = await db.prepare('SELECT * FROM businesses WHERE request_id = ?').bind(parent.id).first();
      if (existing) return json({ ok: true, business: businessRecord(existing) });
      let profile;
      try { profile = normalizeBusinessProfile({ name: { he: parent.business, en: '' }, location: { he: parent.location, en: '' },
        type: { he: '', en: '' }, description: { he: '', en: '' },
        category: JSON.parse(parent.product_types).find(type => businessCategories.includes(type)) || 'produce' });
      } catch { return fail('invalid_profile'); }
      await db.prepare(`INSERT INTO businesses (id, request_id, profile, created_at, updated_at)
        SELECT ?, id, ?, ?, ? FROM joining_requests WHERE id = ? AND version = ? AND status IN ('approved', 'products')
        ON CONFLICT(request_id) DO NOTHING`).bind('business-' + crypto.randomUUID(), JSON.stringify(profile), now, now, parent.id, input.requestVersion).run();
      const row = await db.prepare('SELECT * FROM businesses WHERE request_id = ?').bind(parent.id).first();
      return row ? json({ ok: true, business: businessRecord(row) }) : fail('conflict', 409);
    }
    if (!['saveBusiness', 'createDraft', 'saveDraft'].includes(input.action) || typeof input.businessId !== 'string' || !businessIdPattern.test(input.businessId)) return fail('invalid_request');
    const business = await db.prepare('SELECT * FROM businesses WHERE id = ?').bind(input.businessId).first();
    if (!business) return fail('invalid_request', 404);
    const parent = await db.prepare('SELECT * FROM joining_requests WHERE id = ?').bind(business.request_id).first();
    if (!approved(parent)) return fail('not_approved', 409);
    const active = await db.prepare("SELECT id FROM business_drafts WHERE business_id = ? AND publication_state IN ('publishing', 'uncertain')").bind(business.id).first();
    if (active) return fail('publication_pending', 409);
    if (input.action === 'saveBusiness') {
      if (!validVersion(input.version)) return fail('invalid_request');
      if (business.version !== input.version) return fail('conflict', 409);
      let profile;
      try { profile = normalizeBusinessProfile(input.profile); } catch { return fail('invalid_profile'); }
      const result = await db.prepare(`UPDATE businesses SET profile = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?
        AND EXISTS (SELECT 1 FROM joining_requests WHERE id = businesses.request_id AND status IN ('approved', 'products'))
        AND NOT EXISTS (SELECT 1 FROM business_drafts WHERE business_id = businesses.id AND publication_state IN ('publishing', 'uncertain'))`)
        .bind(JSON.stringify(profile), now, business.id, input.version).run();
      if (!result.meta.changes) return fail('conflict', 409);
      return json({ ok: true, business: businessRecord(await db.prepare('SELECT * FROM businesses WHERE id = ?').bind(business.id).first()) });
    }
    if (typeof input.rightsConfirmed !== 'boolean') return fail('invalid_request');
    let draft;
    if (input.action === 'createDraft') {
      if (!validVersion(input.businessVersion)) return fail('invalid_request');
      if (business.version !== input.businessVersion) return fail('conflict', 409);
    } else {
      if (typeof input.draftId !== 'string' || !draftIdPattern.test(input.draftId) || !validVersion(input.version)) return fail('invalid_request');
      draft = await db.prepare('SELECT * FROM business_drafts WHERE id = ? AND business_id = ?').bind(input.draftId, business.id).first();
      if (!draft || draft.version !== input.version) return fail('conflict', 409);
    }
    const id = draft?.id || 'product-' + crypto.randomUUID();
    let product;
    try { product = normalizeProductDraft({ ...input.product, id }, business.id); } catch { return fail('invalid_draft'); }
    const result = input.action === 'createDraft'
      ? await db.prepare(`INSERT INTO business_drafts (id, business_id, product, rights_confirmed, created_at, updated_at)
        SELECT ?, b.id, ?, ?, ?, ? FROM businesses b JOIN joining_requests r ON r.id = b.request_id
        WHERE b.id = ? AND b.version = ? AND r.status IN ('approved', 'products')
        AND NOT EXISTS (SELECT 1 FROM business_drafts WHERE business_id = b.id AND publication_state IN ('publishing', 'uncertain'))`)
        .bind(id, JSON.stringify(product), Number(input.rightsConfirmed), now, now, business.id, input.businessVersion).run()
      : await db.prepare(`UPDATE business_drafts SET product = ?, rights_confirmed = ?, version = version + 1,
        publication_state = 'draft', frozen_payload = NULL, attempt_base_commit = NULL, attempt_commit = NULL, updated_at = ?
        WHERE id = ? AND business_id = ? AND version = ? AND publication_state IN ('draft', 'published')
        AND EXISTS (SELECT 1 FROM businesses b JOIN joining_requests r ON r.id = b.request_id WHERE b.id = business_drafts.business_id AND r.status IN ('approved', 'products'))
        AND NOT EXISTS (SELECT 1 FROM business_drafts d WHERE d.business_id = business_drafts.business_id AND d.publication_state IN ('publishing', 'uncertain'))`)
        .bind(JSON.stringify(product), Number(input.rightsConfirmed), now, id, business.id, input.version).run();
    if (!result.meta.changes) return fail('conflict', 409);
    return json({ ok: true, draft: draftRecord(await db.prepare('SELECT * FROM business_drafts WHERE id = ?').bind(id).first(), business) });
  } catch { return fail('storage_unavailable', 503); }
}
