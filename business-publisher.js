import { normalizeCatalog, normalizeProduct } from './catalog-model.js';
import { normalizePublicBusinesses, normalizeBusinessProfile, normalizeProductDraft, publicBusiness } from './business-model.js';
import { githubJSON, owner, repository, approved, activePublication, draftPublicationIssues, testPublicationBranch } from './admin-api.js';

const repo = `/repos/${owner}/${repository}`;
const shaPattern = /^[0-9a-f]{40}$/;
const equal = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
const reject = (code, issues) => { throw Object.assign(new Error(code), { code, issues }); };

async function branchContent(authorization, branch) {
  const ref = await githubJSON(authorization, repo + '/git/ref/heads/' + branch);
  const head = ref.object?.sha;
  if (!shaPattern.test(head || '')) reject('publication_conflict');
  const commit = await githubJSON(authorization, repo + '/git/commits/' + head);
  if (!shaPattern.test(commit.tree?.sha || '')) reject('publication_conflict');
  const files = [];
  for (const path of ['content/businesses.json', 'content/products.json']) {
    const file = await githubJSON(authorization, repo + '/contents/' + path + '?ref=' + head);
    if (file.encoding !== 'base64' || typeof file.content !== 'string') reject('publication_conflict');
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), character => character.charCodeAt(0));
    files.push(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  }
  return { head, tree: commit.tree.sha, businesses: normalizePublicBusinesses(files[0]), catalog: normalizeCatalog(files[1]) };
}

function currentObjects(main, frozen) {
  return { business: main.businesses.businesses.find(value => value.id === frozen.business.id),
    product: main.catalog.products.find(value => value.id === frozen.product.id) };
}

async function markPublished(db, business, draft, frozen, commit, alreadyPublished) {
  const now = new Date().toISOString(), payload = JSON.stringify(frozen);
  const result = await db.batch([
    db.prepare(`UPDATE businesses SET published_snapshot = ?, published_commit = ?, updated_at = ?
      WHERE id = ? AND version = ? AND EXISTS (SELECT 1 FROM business_drafts WHERE id = ?
        AND publication_state IN ('publishing', 'uncertain') AND frozen_payload = ? AND version = ?)`)
      .bind(JSON.stringify(frozen.business), commit, now, business.id, frozen.businessVersion, draft.id, payload, frozen.draftVersion),
    db.prepare(`UPDATE business_drafts SET publication_state = 'published', published_version = ?,
      published_snapshot = ?, published_commit = ?, updated_at = ? WHERE id = ? AND business_id = ? AND version = ?
      AND frozen_payload = ? AND publication_state IN ('publishing', 'uncertain')`)
      .bind(frozen.draftVersion, JSON.stringify(frozen.product), commit, now, draft.id, business.id, frozen.draftVersion, payload),
  ]);
  if (!result.every(value => value.meta.changes === 1)) reject('publication_uncertain');
  return { ok: true, commit, alreadyPublished };
}

export async function publishBusiness(db, authorization, input, branch = 'main') {
  if (branch !== 'main' && !testPublicationBranch.test(branch)) reject('publication_disabled');
  const business = await db.prepare('SELECT * FROM businesses WHERE id = ?').bind(input.businessId).first();
  const draft = await db.prepare('SELECT * FROM business_drafts WHERE id = ? AND business_id = ?').bind(input.draftId, input.businessId).first();
  if (!business || !draft) reject('invalid_request');
  const parent = await db.prepare('SELECT * FROM joining_requests WHERE id = ?').bind(business.request_id).first();
  if (!approved(parent)) reject('not_approved');
  if (business.version !== input.businessVersion || draft.version !== input.draftVersion) reject('conflict');

  if (input.action === 'resolve') {
    if (!activePublication(draft)) {
      if (draft.publication_state === 'published' && draft.published_version === draft.version) {
        return { ok: true, commit: draft.published_commit, alreadyPublished: true };
      }
      reject('conflict');
    }
    if (!draft.frozen_payload) reject('publication_uncertain');
    let commit;
    try {
      const frozen = JSON.parse(draft.frozen_payload);
      if (frozen.branch !== branch) reject('publication_conflict');
      const main = await branchContent(authorization, branch), current = currentObjects(main, frozen);
      if (equal(current.business, frozen.business) && equal(current.product, frozen.product)) commit = main.head;
      else if (shaPattern.test(draft.attempt_commit || '')) {
        // Read-only proof: the attempted commit must be main itself or an ancestor of main.
        const comparison = await githubJSON(authorization, repo + '/compare/' + draft.attempt_commit + '...' + main.head);
        if (['ahead', 'identical'].includes(comparison.status)) commit = draft.attempt_commit;
      }
      if (!commit) reject('publication_uncertain');
      return await markPublished(db, business, draft, frozen, commit, true);
    } catch {
      reject(commit || draft.publication_state === 'uncertain' ? 'publication_uncertain' : 'publication_pending');
    }
  }
  if (activePublication(draft)) reject(draft.publication_state === 'uncertain' ? 'publication_uncertain' : 'publication_pending');
  let profile, product;
  try { profile = normalizeBusinessProfile(JSON.parse(business.profile)); } catch { reject('invalid_profile'); }
  try { product = normalizeProductDraft({ ...JSON.parse(draft.product), id: draft.id }, business.id); } catch { reject('invalid_draft'); }
  const issues = draftPublicationIssues(profile, product, draft.rights_confirmed === 1);
  if (issues.length) reject('publication_invalid', issues);
  const frozen = { branch, businessVersion: business.version, draftVersion: draft.version,
    business: publicBusiness(business.id, profile), product: normalizeProduct({ ...product, published: true }),
    previousBusiness: business.published_snapshot ? JSON.parse(business.published_snapshot) : null,
    previousProduct: draft.published_snapshot ? JSON.parse(draft.published_snapshot) : null };
  const payload = JSON.stringify(frozen);
  const reservation = await db.prepare(`UPDATE business_drafts SET publication_state = 'publishing', frozen_payload = ?,
    attempt_base_commit = NULL, attempt_commit = NULL, updated_at = ? WHERE id = ? AND business_id = ? AND version = ?
    AND publication_state IN ('draft', 'published')
    AND EXISTS (SELECT 1 FROM businesses b JOIN joining_requests r ON r.id = b.request_id
      WHERE b.id = business_drafts.business_id AND b.version = ? AND r.status IN ('approved', 'products'))
    AND NOT EXISTS (SELECT 1 FROM business_drafts d WHERE d.business_id = business_drafts.business_id AND d.publication_state IN ('publishing', 'uncertain'))`)
    .bind(payload, new Date().toISOString(), draft.id, business.id, draft.version, business.version).run();
  if (!reservation.meta.changes) reject('conflict');
  let refAttempted = false, publicProven = false;
  try {
    const main = await branchContent(authorization, branch), current = currentObjects(main, frozen);
    if (equal(current.business, frozen.business) && equal(current.product, frozen.product)) {
      publicProven = true;
      return await markPublished(db, business, draft, frozen, main.head, true);
    }
    for (const [key, previous, desired] of [['business', frozen.previousBusiness, frozen.business], ['product', frozen.previousProduct, frozen.product]]) {
      if (!equal(current[key], desired) && !equal(current[key], previous)) reject('publication_conflict');
    }
    const base = await db.prepare(`UPDATE business_drafts SET attempt_base_commit = ? WHERE id = ? AND frozen_payload = ? AND publication_state = 'publishing'`)
      .bind(main.head, draft.id, payload).run();
    if (!base.meta.changes) reject('publication_pending');
    const replace = (values, value) => values.some(item => item.id === value.id)
      ? values.map(item => item.id === value.id ? value : item) : [...values, value];
    const businesses = normalizePublicBusinesses({ version: 1, businesses: replace(main.businesses.businesses, frozen.business) });
    const catalog = normalizeCatalog({ version: 1, products: replace(main.catalog.products, frozen.product) });
    const tree = [];
    for (const [path, value] of [['content/businesses.json', businesses], ['content/products.json', catalog]]) {
      const blob = await githubJSON(authorization, repo + '/git/blobs', 'POST', { content: JSON.stringify(value, null, 2) + '\n', encoding: 'utf-8' });
      if (!shaPattern.test(blob.sha || '')) reject('publication_conflict');
      tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const createdTree = await githubJSON(authorization, repo + '/git/trees', 'POST', { base_tree: main.tree, tree });
    if (!shaPattern.test(createdTree.sha || '')) reject('publication_conflict');
    const commit = await githubJSON(authorization, repo + '/git/commits', 'POST', {
      message: 'Publish fictional business product', tree: createdTree.sha, parents: [main.head],
    });
    if (!shaPattern.test(commit.sha || '')) reject('publication_conflict');
    // Persist the recovery identity BEFORE the only public ref mutation.
    const saved = await db.prepare(`UPDATE business_drafts SET attempt_commit = ? WHERE id = ? AND frozen_payload = ? AND publication_state = 'publishing'`)
      .bind(commit.sha, draft.id, payload).run();
    if (!saved.meta.changes) reject('publication_pending');
    refAttempted = true;
    const updated = await githubJSON(authorization, repo + '/git/refs/heads/' + branch, 'PATCH', { sha: commit.sha, force: false });
    if (updated.object?.sha !== commit.sha) reject('publication_uncertain');
    publicProven = true;
    return await markPublished(db, business, draft, frozen, commit.sha, false);
  } catch (error) {
    if (refAttempted || publicProven) {
      try { await db.prepare(`UPDATE business_drafts SET publication_state = 'uncertain' WHERE id = ? AND frozen_payload = ? AND publication_state = 'publishing'`)
        .bind(draft.id, payload).run(); } catch { /* The durable publishing reservation still blocks edits. */ }
      reject('publication_uncertain');
    }
    try {
      await db.prepare(`UPDATE business_drafts SET publication_state = 'draft', frozen_payload = NULL,
        attempt_base_commit = NULL, attempt_commit = NULL WHERE id = ? AND frozen_payload = ? AND publication_state = 'publishing'`)
        .bind(draft.id, payload).run();
    } catch { reject('publication_pending'); }
    reject(error.code || 'storage_unavailable');
  }
}
