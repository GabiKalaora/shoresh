import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { emailLink, phoneLink, normalizeContactMessage } from '../contact-model.js';
import { storeConfig } from '../config.js';
import { dynamicEnglish, hebrew } from '../translations.js';

test('Public contact email creates a direct email link', () => {
  assert.equal(emailLink('owner@example.com'), 'mailto:owner@example.com');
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

test('The approved public phone is labeled and rendered as a safe call action', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<a\b[^>]*data-contact-phone[^>]*href="tel:\+972538298810"/);
  assert.equal(phoneLink(storeConfig.contactPhone), 'tel:+972538298810');
  assert.equal(dynamicEnglish.contactPhoneLabel, 'Phone');
  assert.equal(hebrew.contactPhoneLabel, 'טלפון');
  assert.doesNotMatch(html, /contactPhoneExampleLabel/);
});

test('Public phone links normalize approved international-number formatting', () => {
  for (const value of ['+972538298810', '+972 53-829-8810', '+972 (53) 829-8810']) {
    assert.equal(phoneLink(value), 'tel:+972538298810');
  }
});

test('Public phone links reject unsafe, missing and non-international numbers', () => {
  for (const value of [undefined, '', 123, '053-829-8810', 'javascript:alert(1)', 'tel:+972538298810', '+972538298810\n', '+0123456789', '+123', '+1234567890123456']) {
    assert.equal(phoneLink(value), null);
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

test('Producer messages accept an optional business without forcing extra fields', () => {
  const input = { audience: 'producer', name: 'Test Maker', email: 'maker@example.invalid', message: 'A fictional partnership question.' };
  assert.equal(normalizeContactMessage(input).business, '');
  assert.equal(normalizeContactMessage({ ...input, business: ' Test Farm ' }).business, 'Test Farm');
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
