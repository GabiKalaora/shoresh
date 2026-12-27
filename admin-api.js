import { storeConfig } from './config.js';
import { publicationIssues } from './business-model.js';

export const owner = 'GabiKalaora';
export const repository = 'shoresh';
export const requestIdPattern = /^[0-9a-f]{64}$/;
export const validVersion = value => Number.isSafeInteger(value) && value > 0;
export const approved = row => row && ['approved', 'products'].includes(row.status);
export const activePublication = row => ['publishing', 'uncertain'].includes(row.publication_state);
export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', Vary: 'Origin, Authorization', ...headers },
});
export const fail = (error, status = 400, extra = {}) => json({ ok: false, error, ...extra }, status);

export const testPublicationBranch = /^e2e-business-[a-z0-9-]{8,48}$/;
export function publicationTarget(request, env) {
  if (env.BUSINESS_PUBLISH_ENABLED !== 'true') return null;
  const origin = new URL(request.url).origin;
  const branch = env.BUSINESS_PUBLISH_BRANCH ?? 'main';
  if (branch === 'main') return origin === storeConfig.publicOrigin ? branch : null;
  return typeof branch === 'string' && testPublicationBranch.test(branch)
    && origin === `https://${branch}.shoresh-israel.pages.dev` ? branch : null;
}
export const publicationEnabled = (request, env) => publicationTarget(request, env) !== null;

export async function githubJSON(authorization, path, method = 'GET', body) {
  const response = await fetch('https://api.github.com' + path, {
    method, headers: { Authorization: authorization, Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json', 'User-Agent': 'SHORESH-owner-workflow', 'X-GitHub-Api-Version': '2022-11-28' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), credentials: 'omit', redirect: 'error',
    cache: 'no-store', signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Object.assign(new Error('github_unavailable'), { status: response.status });
  return readJSON(response, 2 * 1024 * 1024);
}

async function readJSON(message, limit) {
  const length = message.headers.get('Content-Length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) throw new Error('invalid_request');
  if (!message.body) throw new Error('invalid_request');
  const reader = message.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '', size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { void reader.cancel().catch(() => {}); throw new Error('invalid_request'); }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}

export async function ownerAccess(request, env, methods) {
  if (!methods.includes(request.method)) return fail('invalid_request', 405);
  let origin;
  try {
    const value = env.ADMIN_PUBLIC_ORIGIN ?? env.CONTACT_PUBLIC_ORIGIN ?? storeConfig.publicOrigin;
    if (typeof value === 'string' && new URL(value).protocol === 'https:' && value === new URL(value).origin) origin = value;
  } catch { /* Invalid configuration fails closed. */ }
  if (env.ADMIN_WORKFLOW_ENABLED !== 'true' || env.BUSINESS_WORKFLOW_ENABLED !== 'true'
      || !env.JOINING_DB || !origin || new URL(request.url).origin !== origin) return fail('storage_unavailable', 503);
  const requestOrigin = request.headers.get('Origin'), site = request.headers.get('Sec-Fetch-Site');
  if ((request.method !== 'GET' && requestOrigin !== origin) || (requestOrigin !== null && requestOrigin !== origin)
      || (site !== null && site !== 'same-origin')) return fail('forbidden', 403);
  const authorization = request.headers.get('Authorization');
  if (!/^Bearer (?:github_pat_[A-Za-z0-9_]{20,240}|(?:ghp|gho)_[A-Za-z0-9]{20,100})$/.test(authorization || '')) return fail('unauthorized', 401);
  try {
    if ((await githubJSON(authorization, '/user')).login?.toLowerCase() !== owner.toLowerCase()) return fail('forbidden', 403);
    if ((await githubJSON(authorization, `/repos/${owner}/${repository}`)).permissions?.push !== true) return fail('forbidden', 403);
  } catch (error) {
    return fail(error.status === 401 ? 'unauthorized' : [403, 404].includes(error.status) ? 'forbidden' : 'auth_unavailable',
      error.status === 401 ? 401 : [403, 404].includes(error.status) ? 403 : 503);
  }
  return null;
}

export async function readInput(request) {
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(request.headers.get('Content-Type') || '')
      || ![null, 'identity'].includes(request.headers.get('Content-Encoding'))) throw new Error('invalid_request');
  const input = await readJSON(request, 16384);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid_request');
  return input;
}

export function businessRecord(row) {
  return { id: row.id, requestId: row.request_id, profile: JSON.parse(row.profile), version: row.version,
    createdAt: row.created_at, updatedAt: row.updated_at,
    publishedSnapshot: row.published_snapshot ? JSON.parse(row.published_snapshot) : null, publishedCommit: row.published_commit };
}

export function draftRecord(row, business) {
  const product = JSON.parse(row.product);
  return { id: row.id, businessId: row.business_id, product, version: row.version, rightsConfirmed: row.rights_confirmed === 1,
    publicationState: row.publication_state, publishedVersion: row.published_version, publishedCommit: row.published_commit,
    publicationIssues: draftPublicationIssues(JSON.parse(business.profile), product, row.rights_confirmed === 1),
    createdAt: row.created_at, updatedAt: row.updated_at };
}

export const draftPublicationIssues = publicationIssues;
