import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { emailLink, phoneLink, normalizeContactMessage } from '../contact-model.js';
import { storeConfig } from '../config.js';
import { dynamicEnglish, hebrew } from '../translations.js';

test('Public contact email creates a direct email link', async () => {
  assert.equal(emailLink('owner@example.com'), 'mailto:owner@example.com');
  assert.equal(storeConfig.contactEmail, 'shoreshconnections@gmail.com');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('<span id="contact-dialog-recipient" dir="ltr">' + storeConfig.contactEmail + '</span>'));
  assert.ok(html.includes('id="contact-open-email" class="button button-green" href="' + emailLink(storeConfig.contactEmail) + '"'));
  const recipients = [...html.matchAll(/href="mailto:([^"?]+)/g)].map(match => match[1]);
  assert.equal(recipients.length, 4);
  assert.ok(recipients.every(recipient => recipient === storeConfig.contactEmail));
});

test('Customer and producer links have distinct localized subjects', () => {
  for (const copy of [dynamicEnglish, hebrew]) {
    const customer = new URL(emailLink('owner@example.com', copy.contactCustomerSubject));
    const producer = new URL(emailLink('owner@example.com', copy.contactProducerSubject));
    assert.equal(customer.searchParams.get('subject'), copy.contactCustomerSubject);
    assert.equal(producer.searchParams.get('subject'), copy.contactProducerSubject);
    assert.notEqual(customer.href, producer.href);
  }
});

test('Email links reject missing, unsafe or malformed recipient addresses', () => {
  for (const address of ['', undefined, 'owner@example.com\r\nBcc:other@example.com', 'javascript:alert(1)', 'owner@example.com?bcc=other@example.com', ' owner@example.com', 'owner@-example.com', 'owner@example..com']) {
    assert.equal(emailLink(address), null);
  }
});

test('Recipients and subjects cannot inject additional email headers', () => {
  const url = new URL(emailLink('owner+tag%0D@example.com', 'A question?bcc=other@example.com&body=test'));
  assert.equal(decodeURIComponent(url.pathname), 'owner+tag%0D@example.com');
  assert.deepEqual([...url.searchParams.keys()], ['subject']);
  assert.equal(emailLink('owner@example.com', 'Subject\r\nBcc:other@example.com'), null);
});

test('The public phone is labeled and rendered as a call action', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const links = [...html.matchAll(/<a\b[^>]*data-contact-phone[^>]*>[^<]*<\/a>/g)];
  assert.equal(links.length, 2);
  assert.equal(storeConfig.contactPhone, '+972 53-829-8810');
  for (const [link] of links) {
    assert.ok(link.includes('href="' + phoneLink(storeConfig.contactPhone) + '"'));
    assert.ok(link.includes('dir="ltr"'));
    assert.ok(link.includes('>' + storeConfig.contactPhone + '</a>'));
    assert.doesNotMatch(link, /\bhidden\b/);
  }
  assert.doesNotMatch(html, /<span\b[^>]*data-contact-phone/);
  assert.equal(dynamicEnglish.contactPhoneLabel, 'Phone');
  assert.equal(hebrew.contactPhoneLabel, 'טלפון');
  assert.equal([...html.matchAll(/data-i18n="contactPhoneLabel">טלפון<\/small>/g)].length, 2);
});

test('Phone links normalize formatted E.164 numbers', () => {
  for (const number of ['+972538298810', '+972 53-829-8810', '+972 (53) 829-8810']) {
    assert.equal(phoneLink(number), 'tel:+972538298810');
  }
  assert.equal(phoneLink('+12345678'), 'tel:+12345678');
  assert.equal(phoneLink('+123456789012345'), 'tel:+123456789012345');
});

test('Phone links reject missing, unsafe and non-E.164 numbers', () => {
  for (const number of [undefined, null, 972538298810, {}, [], '', '+', '+ ()-', '053-829-8810', '972538298810', '+0538298810', '+1234567', '+1234567890123456', ' +972538298810', 'tel:+972538298810', 'javascript:alert(1)', '+972538298810?ext=1', '+972538298810;ext=1', '+972538298810#1', '+972.538298810', '+972/538298810', '+972+538298810', '+972５３８２９８８１０']) {
    assert.equal(phoneLink(number), null);
  }
  for (const control of ['\u0000', '\t', '\n', '\r', '\r\n', '\u001f', '\u007f']) {
    assert.equal(phoneLink('+972538298810' + control), null);
    assert.equal(phoneLink('+97253' + control + '8298810'), null);
  }
});

test('The compact desktop contact link leads to the shared contact section', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /class="nav-contact"[^>]*href="\.\/#contact"/);
});

test('Contact messages normalize fields and preserve message line breaks', () => {
  const message = normalizeContactMessage({ audience: 'customer', name: ' Test Name ', email: ' reader@example.invalid ', business: 'Unused business', message: ' First line\r\nSecond line ' });
  assert.equal(message.name, 'Test Name');
  assert.equal(message.email, 'reader@example.invalid');
  assert.equal(message.business, '');
  assert.equal(message.message, 'First line\nSecond line');
});

test('Joining requests require business details while phone stays optional', () => {
  const input = { audience: 'producer', name: 'Test Maker', email: 'maker@example.invalid', message: 'A fictional business description.',
    business: ' Test Farm ', location: ' Test Town ', productTypes: ['produce'] };
  assert.equal(normalizeContactMessage(input).business, 'Test Farm');
  assert.equal(normalizeContactMessage(input).location, 'Test Town');
  assert.equal(normalizeContactMessage(input).phone, '');
  assert.throws(() => normalizeContactMessage({ ...input, business: '' }), error => error.field === 'business');
});

test('Valid reply-address punctuation is accepted and safely encoded', () => {
  for (const email of ["o'connor@example.invalid", 'farm&market@example.invalid', 'farm?contact@example.invalid']) {
    const message = normalizeContactMessage({ audience: 'customer', name: 'Test', email, message: 'A test question.' });
    assert.equal(message.email, email);
    const url = new URL(emailLink(email, 'Question'));
    assert.equal(decodeURIComponent(url.pathname), email);
    assert.deepEqual([...url.searchParams.keys()], ['subject']);
  }
});

test('Contact validation identifies missing and oversized fields', () => {
  const valid = { audience: 'customer', name: 'Test Name', email: 'reader@example.invalid', message: 'A test question.' };
  for (const [field, value] of [['name', ' '], ['email', 'not-an-email'], ['message', ' '], ['message', 'x'.repeat(2001)]]) {
    assert.throws(() => normalizeContactMessage({ ...valid, [field]: value }), error => error.field === field);
  }
  assert.throws(() => normalizeContactMessage({ ...valid, audience: 'producer', business: 'x'.repeat(121) }), error => error.field === 'business');
});

test('Email drafts encode Unicode and multiline text without additional headers', () => {
  const body = 'Name: Test\nMessage: שאלה & bcc=other@example.invalid';
  const url = new URL(emailLink('owner@example.invalid', 'Test question', body));
  assert.deepEqual([...url.searchParams.keys()], ['subject', 'body']);
  assert.equal(url.searchParams.get('body'), body);
  assert.equal(emailLink('owner@example.invalid', 'Test question', 'bad\u0000text'), null);
});
