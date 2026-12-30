import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeContactMessage, contactEmailText, joiningProductTypes, joiningBusinessTypes } from '../contact-model.js';
import { dynamicEnglish, hebrew } from '../translations.js';

const input = { audience: 'producer', business: ' Example Store ', location: ' Example Town ',
  productTypes: ['produce', 'cheese'], name: ' Example Owner ', email: ' owner@example.invalid ',
  message: ' A short business description.\r\nSeasonal products. ' };

test('Joining requests normalize required details and canonical product choices', () => {
  assert.deepEqual(normalizeContactMessage(input), { audience: 'producer', business: 'Example Store', location: 'Example Town',
    productTypes: ['cheese', 'produce'], name: 'Example Owner', email: 'owner@example.invalid', phone: '',
    message: 'A short business description.\nSeasonal products.' });
  assert.deepEqual(normalizeContactMessage(input), normalizeContactMessage({ ...input, productTypes: ['cheese', 'produce'] }));
  assert.equal(joiningProductTypes.length, 9);
  assert.equal(new Set(joiningProductTypes.map(type => type.id)).size, 9);
  assert.ok(joiningProductTypes.some(type => type.id === 'other'));
});

test('Optional applicant phones accept local and international formatting', () => {
  for (const phone of ['', '053-829-8810', '+972 53-829-8810', '(03) 1234567']) {
    assert.equal(normalizeContactMessage({ ...input, phone }).phone, phone);
  }
});

for (const [field, value] of [['business', ''], ['business', 'x'.repeat(121)], ['business', 'Store\r\nBcc:test'],
  ['location', ''], ['location', null], ['location', 'x'.repeat(121)], ['productTypes', undefined], ['productTypes', []],
  ['productTypes', ['all']], ['productTypes', ['pantry']], ['productTypes', ['produce', 'produce']], ['productTypes', [1]],
  ['phone', '123'], ['phone', '+1234567890123456'], ['phone', 'javascript:alert(1)'], ['phone', '053\n8298810'], ['message', '']]) {
  test(`Joining validation identifies invalid ${field}: ${JSON.stringify(value)}`, () => {
    assert.throws(() => normalizeContactMessage({ ...input, [field]: value }), error => error.field === field);
  });
}

test('Optional business type stays out of the payload and email when absent or empty, preserving the idempotency shape', () => {
  const legacy = normalizeContactMessage(input);
  assert.equal('businessType' in legacy, false);
  for (const businessType of [undefined, '', '   ']) {
    const result = normalizeContactMessage({ ...input, businessType });
    assert.equal('businessType' in result, false);
    // Byte-identical serialization keeps the contact.js idempotency hash and ON CONFLICT dedup unchanged.
    assert.equal(JSON.stringify(result), JSON.stringify(legacy));
    assert.equal(contactEmailText(result, 'he'), contactEmailText(legacy, 'he'));
    assert.equal(contactEmailText(result, 'en'), contactEmailText(legacy, 'en'));
  }
});

test('A populated business type is validated, normalized stably and surfaced in the email', () => {
  assert.equal(joiningBusinessTypes.length, 5);
  assert.ok(joiningBusinessTypes.some(type => type.id === 'other'));
  for (const type of joiningBusinessTypes) {
    const result = normalizeContactMessage({ ...input, businessType: type.id });
    assert.equal(result.businessType, type.id);
    // Stable across retries → same idempotency key.
    assert.equal(JSON.stringify(result), JSON.stringify(normalizeContactMessage({ ...input, businessType: type.id })));
    for (const language of ['he', 'en']) assert.ok(contactEmailText(result, language).includes(type[language]));
  }
  assert.throws(() => normalizeContactMessage({ ...input, businessType: 'not-a-type' }), error => error.field === 'businessType');
  assert.throws(() => normalizeContactMessage({ ...input, businessType: 'x'.repeat(21) }), error => error.field === 'businessType');
});

test('Customer payload and email remain unchanged and omit producer-only details', () => {
  const customer = normalizeContactMessage({ ...input, audience: 'customer' });
  assert.deepEqual(customer, { audience: 'customer', name: 'Example Owner', email: 'owner@example.invalid', business: '',
    message: 'A short business description.\nSeasonal products.' });
  assert.equal(contactEmailText(customer, 'he'), 'Name: Example Owner\nEmail: owner@example.invalid\nBusiness: \n\nMessage:\nA short business description.\nSeasonal products.');
});

for (const language of ['he', 'en']) {
  test(`Structured email includes every joining detail without implying approval: ${language}`, () => {
    const copy = language === 'he' ? hebrew : dynamicEnglish;
    const contact = normalizeContactMessage({ ...input, phone: '053-829-8810' });
    const body = contactEmailText(contact, language);
    for (const value of [contact.business, contact.location, contact.name, contact.email, contact.phone, contact.message,
      joiningProductTypes.find(type => type.id === 'cheese')[language], joiningProductTypes.find(type => type.id === 'produce')[language], copy.contactJoiningNotice]) {
      assert.ok(body.includes(value));
    }
    assert.doesNotMatch(body, /undefined|null/);
    assert.ok(!contactEmailText(normalizeContactMessage(input), language).includes(copy.contactApplicantPhoneLabel));
  });
}

test('Joining markup has required business/location, optional phone and checkbox choices', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['contact-business', 'contact-location']) assert.match(html, new RegExp('<input id="' + id + '"[^>]*required'));
  const phone = html.match(/<input id="contact-phone"[^>]*>/)?.[0];
  assert.ok(phone);
  assert.doesNotMatch(phone, /\brequired\b/);
  const businessType = html.match(/<select id="contact-business-type"[^>]*>/)?.[0];
  assert.ok(businessType);
  assert.doesNotMatch(businessType, /\brequired\b/);
  assert.equal(businessType.includes('data-producer-field'), false); // the wrapping div carries data-producer-field
  for (const type of joiningBusinessTypes) assert.match(html, new RegExp('<option value="' + type.id + '"'));
  assert.equal([...html.matchAll(/name="productTypes"/g)].length, joiningProductTypes.length);
  assert.ok(html.includes('data-i18n="contactJoiningNotice"'));
  for (const key of ['contactLocationLabel', 'contactProductTypesLabel', 'contactPersonLabel', 'contactBusinessDescriptionLabel',
    'contactJoiningAcceptedTitle', 'contactJoiningAcceptedText', 'contactErrorLocation', 'contactErrorProductTypes', 'contactErrorPhone',
    'contactBusinessTypeLabel', 'contactErrorBusinessType']) {
    assert.equal(typeof dynamicEnglish[key], 'string', key);
    assert.equal(typeof hebrew[key], 'string', key);
  }
});

test('Joining actions expand in place and share one form panel with the customer dialog', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal([...html.matchAll(/data-joining-dropdown/g)].length, 2);
  assert.equal([...html.matchAll(/data-joining-slot/g)].length, 2);
  assert.equal([...html.matchAll(/<summary[^>]*data-contact="producer"[^>]*aria-controls="contact-panel"/g)].length, 2);
  assert.equal([...html.matchAll(/id="contact-panel"/g)].length, 1);
  assert.equal([...html.matchAll(/id="contact-message-form"/g)].length, 1);
  const close = html.match(/<button[^>]*id="contact-close"[^>]*>/)?.[0];
  assert.ok(close);
  assert.doesNotMatch(close, /data-close-dialog/);
});

test('Pilot copy assigns logistics and customer service to the SHORESH owner without claiming active services', () => {
  assert.match(dynamicEnglish.growPilotOperationsText, /SHORESH owner will be responsible/);
  assert.match(dynamicEnglish.growPilotOperationsText, /delivery and collection/);
  assert.match(dynamicEnglish.growPilotOperationsText, /cold-chain handling and customer service/);
  assert.match(dynamicEnglish.growPilotOperationsText, /not active yet/);
  assert.match(hebrew.growPilotOperationsText, /בעל המיזם יהיה אחראי/);
  assert.match(hebrew.growPilotOperationsText, /משלוח ואיסוף/);
  assert.match(hebrew.growPilotOperationsText, /לשרשרת הקירור ולשירות הלקוחות/);
  assert.match(hebrew.growPilotOperationsText, /אינם פעילים/);
});

test('Compact introduction keeps owner responsibilities visible and pilot details collapsed', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<p class="grow-owner-summary" data-i18n="growOwnerSummary">/);
  assert.match(html, /<details class="grow-pilot">\s*<summary id="grow-pilot-title" data-i18n="growPilotTitle">/);
  assert.doesNotMatch(html, /<details class="grow-pilot"[^>]*\bopen\b/);
  for (const copy of [dynamicEnglish, hebrew]) {
    assert.equal(typeof copy.growOwnerSummary, 'string');
    assert.equal(typeof copy.growPilotTitle, 'string');
  }
  assert.match(hebrew.growOwnerSummary, /באחריות בעל המיזם/);
  assert.match(dynamicEnglish.growOwnerSummary, /SHORESH owner will handle/);
});
