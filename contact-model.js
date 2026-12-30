import { categories } from './market.js';
import { dynamicEnglish, hebrew } from './translations.js';

export const joiningProductTypes = [...categories.filter(category => category.featured).map(({ id, en, he }) => ({ id, en, he })),
  { id: 'other', en: 'Other', he: 'אחר' }];

export const joiningBusinessTypes = [
  { id: 'farmer', en: 'Farmer', he: 'חקלאי/ת' },
  { id: 'grower', en: 'Grower', he: 'מגדל/ת' },
  { id: 'boutiqueStore', en: 'Boutique store', he: 'חנות בוטיק' },
  { id: 'foodProducer', en: 'Food producer', he: 'יצרן/ית מזון' },
  { id: 'other', en: 'Other', he: 'אחר' },
];

export function phoneLink(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value) || !/^\+[0-9 ()-]+$/.test(value)) return null;
  const number = value.replace(/[ ()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(number) ? 'tel:' + number : null;
}

export function emailLink(address, subject = '', body = '') {
  if (typeof address !== 'string' || address.length > 254 ||
      !/^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(address)) return null;
  if (typeof subject !== 'string' || /[\u0000-\u001f\u007f]/.test(subject)) return null;
  if (typeof body !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body)) return null;
  const recipient = address.split('@').map(encodeURIComponent).join('@');
  const parameters = [];
  if (subject) parameters.push('subject=' + encodeURIComponent(subject));
  if (body) parameters.push('body=' + encodeURIComponent(body));
  return 'mailto:' + recipient + (parameters.length ? '?' + parameters.join('&') : '');
}

export function normalizeContactMessage(input) {
  const fail = field => { const error = new Error('invalid_contact'); error.field = field; throw error; };
  if (!input || !['customer', 'producer'].includes(input.audience)) fail('message');
  const text = (field, limit, required = false, multiline = false) => {
    const value = input[field] ?? '';
    if (typeof value !== 'string' || value.length > limit ||
        (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) fail(field);
    const normalized = value.replace(/\r\n?/g, '\n').trim();
    if (required && !normalized) fail(field);
    return normalized;
  };
  const joining = input.audience === 'producer';
  const business = joining ? text('business', 120, true) : '';
  const name = text('name', 80, true);
  const email = text('email', 254, true);
  if (!emailLink(email)) fail('email');
  let details = {};
  if (joining) {
    const location = text('location', 120, true);
    const selected = input.productTypes;
    if (!Array.isArray(selected) || !selected.length || selected.length > joiningProductTypes.length ||
        new Set(selected).size !== selected.length || selected.some(id => !joiningProductTypes.some(type => type.id === id))) fail('productTypes');
    const phone = text('phone', 32);
    if (phone && (!/^\+?[0-9 ()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) fail('phone');
    const businessType = text('businessType', 20);
    if (businessType && !joiningBusinessTypes.some(type => type.id === businessType)) fail('businessType');
    details = { location, productTypes: joiningProductTypes.filter(type => selected.includes(type.id)).map(type => type.id), phone,
      ...(businessType ? { businessType } : {}) };
  }
  return {
    audience: input.audience, name, email, business,
    message: text('message', 2000, true, true),
    ...details,
  };
}

export function contactEmailText(contact, language) {
  if (contact.audience !== 'producer') return `Name: ${contact.name}\nEmail: ${contact.email}\nBusiness: ${contact.business}\n\nMessage:\n${contact.message}`;
  const copy = language === 'he' ? hebrew : dynamicEnglish;
  return [
    `${copy.contactJoiningBusinessLabel}: ${contact.business}`,
    `${copy.contactLocationLabel}: ${contact.location}`,
    ...(contact.businessType ? [`${copy.contactBusinessTypeLabel}: ${joiningBusinessTypes.find(type => type.id === contact.businessType)[language]}`] : []),
    `${copy.contactProductTypesLabel}: ${contact.productTypes.map(id => joiningProductTypes.find(type => type.id === id)[language]).join(', ')}`,
    `${copy.contactPersonLabel}: ${contact.name}`,
    `${copy.contactReplyEmail}: ${contact.email}`,
    ...(contact.phone ? [`${copy.contactApplicantPhoneLabel}: ${contact.phone}`] : []),
    '', `${copy.contactBusinessDescriptionLabel}:`, contact.message, '', copy.contactJoiningNotice,
  ].join('\n');
}
