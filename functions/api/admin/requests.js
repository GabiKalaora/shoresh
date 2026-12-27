import { storeConfig } from '../../../config.js';
import { products } from '../../../catalog-data.js';
import { joiningWorkflowStages, joiningTransitions, workflowRecord } from '../../../joining-workflow-model.js';

const OWNER = 'GabiKalaora';
const REPOSITORY = 'shoresh';
const ID = /^[0-9a-f]{64}$/;

export async function onRequest({ request, env = {} }) {
  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', Vary: 'Origin, Authorization', ...headers },
  });
  const fail = (error, status) => json({ ok: false, error }, status);
  if (!['GET', 'POST', 'DELETE'].includes(request.method)) return json({ ok: false, error: 'invalid_request' }, 405, { Allow: 'GET, POST, DELETE' });
  let origin;
  try {
    const value = env.ADMIN_PUBLIC_ORIGIN ?? env.CONTACT_PUBLIC_ORIGIN ?? storeConfig.publicOrigin;
    if (typeof value === 'string' && new URL(value).protocol === 'https:' && value === new URL(value).origin) origin = value;
  } catch { /* Invalid configuration stays unavailable. */ }
  if (env.ADMIN_WORKFLOW_ENABLED !== 'true' || !env.JOINING_DB || !origin || new URL(request.url).origin !== origin) return fail('workflow_unavailable', 503);
  const requestOrigin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if ((request.method !== 'GET' && requestOrigin !== origin) || (requestOrigin !== null && requestOrigin !== origin)
      || (fetchSite !== null && fetchSite !== 'same-origin')) return fail('forbidden', 403);
  const authorization = request.headers.get('Authorization');
  if (typeof authorization !== 'string' || !/^Bearer (?:github_pat_[A-Za-z0-9_]{20,240}|(?:ghp|gho)_[A-Za-z0-9]{20,100})$/.test(authorization)) return fail('unauthorized', 401);
  try {
    for (const [path, validate] of [
      ['/user', data => data.login?.toLowerCase() === OWNER.toLowerCase()],
      [`/repos/${OWNER}/${REPOSITORY}`, data => data.permissions?.push === true],
    ]) {
      const response = await fetch('https://api.github.com' + path, { headers: { Authorization: authorization,
        Accept: 'application/vnd.github+json', 'User-Agent': 'SHORESH-owner-workflow', 'X-GitHub-Api-Version': '2022-11-28' },
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (response.status === 401) return fail('unauthorized', 401);
      if ([403, 404].includes(response.status)) return fail('forbidden', 403);
      if (!response.ok) return fail('auth_unavailable', 503);
      if (!validate(await response.json())) return fail('forbidden', 403);
    }
  } catch { return fail('auth_unavailable', 503); }

  const db = env.JOINING_DB;
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const id = url.searchParams.get('id');
    const status = url.searchParams.get('status');
    const cursor = url.searchParams.get('cursor');
    if ((id !== null && !ID.test(id)) || (status !== null && !joiningWorkflowStages.some(stage => stage.id === status))
        || (cursor !== null && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z\|[0-9a-f]{64}$/.test(cursor))) return fail('invalid_request', 400);
    try {
      if (id) {
        const row = await db.prepare('SELECT * FROM joining_requests WHERE id = ?').bind(id).first();
        if (!row) return fail('not_found', 404);
        const events = await db.prepare(`SELECT from_status AS fromStatus, to_status AS toStatus, note, actor, created_at AS createdAt
          FROM joining_events WHERE request_id = ? ORDER BY id DESC LIMIT 100`).bind(id).all();
        return json({ ok: true, request: workflowRecord(row), events: events.results });
      }
      const clauses = [], values = [];
      if (status) { clauses.push('status = ?'); values.push(status); }
      if (cursor) {
        const [date, lastId] = cursor.split('|');
        clauses.push('(created_at < ? OR (created_at = ? AND id < ?))'); values.push(date, date, lastId);
      }
      const rows = await db.prepare(`SELECT * FROM joining_requests ${clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''}
        ORDER BY created_at DESC, id DESC LIMIT 51`).bind(...values).all();
      const summary = await db.prepare('SELECT status, COUNT(*) AS count FROM joining_requests GROUP BY status').all();
      const page = rows.results.slice(0, 50), last = page.at(-1);
      return json({ ok: true, owner: OWNER, requests: page.map(workflowRecord),
        counts: Object.fromEntries(joiningWorkflowStages.map(stage => [stage.id, summary.results.find(row => row.status === stage.id)?.count || 0])),
        nextCursor: rows.results.length > 50 ? `${last.created_at}|${last.id}` : null });
    } catch { return fail('storage_unavailable', 503); }
  }
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(request.headers.get('Content-Type') ?? '')
      || ![null, 'identity'].includes(request.headers.get('Content-Encoding'))) return fail('invalid_request', 415);
  let input;
  try {
    const length = request.headers.get('Content-Length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > 8192)) return fail('invalid_request', 413);
    if (!request.body) return fail('invalid_request', 400);
    const reader = request.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = '', size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8192) { void reader.cancel().catch(() => {}); return fail('invalid_request', 413); }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } finally { reader.releaseLock(); }
    input = JSON.parse(text);
    if (!input || Array.isArray(input) || typeof input.id !== 'string' || !ID.test(input.id) || !Number.isSafeInteger(input.version) || input.version < 1) return fail('invalid_request', 400);
    if (request.method === 'POST' && (!joiningWorkflowStages.some(stage => stage.id === input.status)
        || typeof input.note !== 'string' || input.note.length > 1500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.note)
        || !Array.isArray(input.catalogProductIds) || input.catalogProductIds.length > 50
        || new Set(input.catalogProductIds).size !== input.catalogProductIds.length
        || input.catalogProductIds.some(id => !products.some(product => product.id === id))
        || (input.catalogProductIds.length && !['approved', 'products'].includes(input.status)))) return fail('invalid_request', 400);
  } catch { return fail('invalid_request', 400); }
  try {
    const row = await db.prepare('SELECT * FROM joining_requests WHERE id = ?').bind(input.id).first();
    if (!row) return fail('not_found', 404);
    if (row.version !== input.version) return fail('conflict', 409);
    if (env.BUSINESS_WORKFLOW_ENABLED === 'true' && (request.method === 'DELETE' || !['approved', 'products'].includes(input.status))) {
      const active = await db.prepare(`SELECT d.id FROM businesses b JOIN business_drafts d ON d.business_id = b.id
        WHERE b.request_id = ? AND d.publication_state IN ('publishing', 'uncertain') LIMIT 1`).bind(input.id).first();
      if (active) return fail('publication_pending', 409);
    }
    if (request.method === 'DELETE') {
      const result = await db.prepare('DELETE FROM joining_requests WHERE id = ? AND version = ?').bind(input.id, input.version).run();
      return result.meta.changes ? json({ ok: true }) : fail('conflict', 409);
    }
    if (!joiningTransitions(row.status).includes(input.status)) return fail('invalid_transition', 400);
    const now = new Date(Date.now()).toISOString();
    const results = await db.batch([
      db.prepare(`INSERT INTO joining_events (request_id, from_status, to_status, note, actor, created_at)
        SELECT id, status, ?, ?, ?, ? FROM joining_requests WHERE id = ? AND version = ?`)
        .bind(input.status, input.note.trim().replace(/\r\n?/g, '\n'), OWNER, now, input.id, input.version),
      db.prepare(`UPDATE joining_requests SET status = ?, catalog_product_ids = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?`)
        .bind(input.status, JSON.stringify(input.catalogProductIds), now, input.id, input.version),
    ]);
    return results[1].meta.changes ? json({ ok: true }) : fail('conflict', 409);
  } catch (error) { return fail(error.message?.includes('publication_pending') ? 'publication_pending' : 'storage_unavailable',
    error.message?.includes('publication_pending') ? 409 : 503); }
}
