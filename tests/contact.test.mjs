import test from 'node:test';
import assert from 'node:assert/strict';
import { emailLink } from '../contact-model.js';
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
