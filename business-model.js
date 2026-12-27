import { normalizeProduct } from './catalog-model.js';
import { products } from './catalog-data.js';

export const businessCategories = ['produce', 'cheese', 'bread', 'honey', 'oliveOil', 'wine', 'pickles', 'boxes'];
export const draftImageChoices = [...new Set(products.map(product => product.image.src).filter(Boolean))];
export const businessIdPattern = /^business-[a-z0-9-]{8,48}$/;
export const draftIdPattern = /^product-[a-z0-9-]{8,48}$/;

function pair(value, limit, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid ' + field);
  return Object.fromEntries(['he', 'en'].map(language => {
    const text = value[language] ?? '';
    if (typeof text !== 'string' || text.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new Error('Invalid ' + field);
    return [language, text.trim().replace(/\r\n?/g, '\n')];
  }));
}

export function normalizeBusinessProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !businessCategories.includes(input.category)
      || (input.fictional !== undefined && input.fictional !== true)) throw new Error('Invalid business profile');
  return { name: pair(input.name, 120, 'business name'), location: pair(input.location, 120, 'business location'),
    type: pair(input.type, 120, 'business type'), description: pair(input.description, 1600, 'business description'),
    category: input.category, fictional: true };
}

export function normalizeProductDraft(input, businessId) {
  if (!businessIdPattern.test(businessId || '') || !draftIdPattern.test(input?.id || '')) throw new Error('Invalid draft identity');
  const value = normalizeProduct({ ...input, producerId: businessId, published: false, paymentUrl: '', provider: 'PayPal' });
  if (value.image.src && !draftImageChoices.includes(value.image.src)) throw new Error('Choose a licensed catalog image');
  // Keep missing translations visible rather than treating the catalog's fallback as approval.
  for (const [field, limit] of [['title', 120], ['description', 1600], ['label', 160], ['details', 200]]) value[field] = pair(input[field] || { he: '', en: '' }, limit, field);
  value.image.alt = pair(input.image?.alt || { he: '', en: '' }, 240, 'image description');
  return value;
}

export function publicationIssues(profile, product, rightsConfirmed) {
  const issues = [];
  for (const field of ['name', 'location', 'type', 'description']) for (const language of ['he', 'en']) {
    if (!profile[field]?.[language]) issues.push('profile.' + field + '.' + language);
  }
  for (const field of ['title', 'description']) for (const language of ['he', 'en']) {
    if (!product[field]?.[language]) issues.push('product.' + field + '.' + language);
  }
  for (const field of ['label', 'details']) if (product[field]?.he || product[field]?.en) {
    for (const language of ['he', 'en']) if (!product[field][language]) issues.push('product.' + field + '.' + language);
  }
  if (!product.image?.src || !draftImageChoices.includes(product.image.src)) issues.push('product.image');
  for (const language of ['he', 'en']) if (!product.image?.alt?.[language]) issues.push('product.image.alt.' + language);
  if (!(product.price > 0)) issues.push('product.price');
  if (rightsConfirmed !== true) issues.push('rightsConfirmed');
  return issues;
}

export function publicBusiness(id, profile) {
  if (!businessIdPattern.test(id)) throw new Error('Invalid public business identity');
  const value = normalizeBusinessProfile(profile);
  for (const field of ['name', 'location', 'type', 'description']) if (!value[field].he || !value[field].en) throw new Error('Complete both business languages before publication');
  return { id, ...value };
}

export function normalizePublicBusinesses(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.businesses) || input.businesses.length > 200) throw new Error('Invalid public businesses');
  const businesses = input.businesses.map(value => publicBusiness(value.id, value));
  if (new Set(businesses.map(value => value.id)).size !== businesses.length) throw new Error('Duplicate business identity');
  return { version: 1, businesses };
}
