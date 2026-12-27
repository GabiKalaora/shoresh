import { businessIdPattern, draftIdPattern } from '../../../business-model.js';
import { ownerAccess, publicationTarget, readInput, validVersion, json, fail } from '../../../admin-api.js';
import { publishBusiness } from '../../../business-publisher.js';

export async function onRequest({ request, env = {} }) {
  const denied = await ownerAccess(request, env, ['POST']);
  if (denied) return denied;
  const target = publicationTarget(request, env);
  if (!target) return fail('publication_disabled', 503);
  let input;
  try { input = await readInput(request); } catch { return fail('invalid_request'); }
  if (!['publish', 'resolve'].includes(input.action) || input.confirm !== true
      || typeof input.businessId !== 'string' || !businessIdPattern.test(input.businessId)
      || typeof input.draftId !== 'string' || !draftIdPattern.test(input.draftId)
      || !validVersion(input.businessVersion) || !validVersion(input.draftVersion)) return fail('invalid_request');
  try { return json(await publishBusiness(env.JOINING_DB, request.headers.get('Authorization'), input, target)); }
  catch (error) {
    const code = error.code || 'storage_unavailable';
    const status = ['invalid_request', 'invalid_profile', 'invalid_draft', 'publication_invalid'].includes(code) ? 400
      : code === 'storage_unavailable' ? 503 : 409;
    return fail(code, status, error.issues ? { issues: error.issues } : {});
  }
}
