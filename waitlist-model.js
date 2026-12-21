import { products } from './catalog-data.js';

export const WAITLIST_PRIVACY_VERSION = '2026-12-21';
const attributionKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const invalid = () => { throw new Error('invalid_input'); };

export function normalizeAttribution(input = {}) {
  const result = {};
  if (!object(input)) return result;
  for (const key of attributionKeys) {
    const value = input instanceof URLSearchParams ? input.get(key) : input[key];
    if (typeof value !== 'string') continue;
    const normalized = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
    if (normalized) result[key] = normalized;
  }
  return result;
}

export function normalizeInterest(input) {
  if (!object(input)) invalid();
  if (input.consent !== true || input.privacyVersion !== WAITLIST_PRIVACY_VERSION) {
    throw new Error('consent_required');
  }
  const text = (value, limit, multiline = false) => {
    if (typeof value !== 'string' || value.length > limit ||
        (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) invalid();
    return value.trim();
  };
  if (!['customer', 'producer'].includes(input.kind) || !['he', 'en'].includes(input.language)) invalid();
  const email = text(input.email, 254).toLowerCase();
  const [local, domain, extra] = email.split('@');
  if (!local || local.length > 64 || extra !== undefined || !domain ||
      !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) invalid();
  const area = text(input.area, 120);
  if (!area) invalid();
  const boxId = input.boxId === undefined ? 'any' : input.boxId;
  if (boxId !== 'any' && (input.kind === 'producer' ||
      !products.some(product => product.published === true && product.group === 'boxes' && product.id === boxId))) invalid();
  const businessName = input.kind === 'producer' ? text(input.businessName, 120) : '';
  const note = input.kind === 'producer' ? text(input.note === undefined ? '' : input.note, 1000, true) : '';
  if (input.kind === 'producer' && !businessName) invalid();
  return {
    kind: input.kind, email, area, boxId, businessName, note, language: input.language,
    attribution: normalizeAttribution(input.attribution), consent: true, privacyVersion: WAITLIST_PRIVACY_VERSION,
  };
}
