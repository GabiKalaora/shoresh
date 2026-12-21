import test from 'node:test';
import assert from 'node:assert/strict';
import { interestAttribution, interestPayload } from '../interest.js';

test('Interest attribution carries only bounded campaign fields between pages', () => {
  const attribution = interestAttribution('?box=friday-box&utm_source=instagram&utm_campaign=friday&email=private@example.invalid');
  assert.deepEqual(attribution, { utm_source: 'instagram', utm_campaign: 'friday' });
  assert.deepEqual(interestAttribution('', attribution), attribution);
  assert.equal(interestAttribution('?utm_content=' + 'x'.repeat(150)).utm_content.length, 120);
});

test('A new campaign does not inherit unrelated fields from an older campaign', () => {
  assert.deepEqual(interestAttribution('?utm_source=new', { utm_source: 'old', utm_campaign: 'old-campaign' }), { utm_source: 'new' });
});

test('Customer interest keeps box attribution but discards producer details', () => {
  const payload = interestPayload({
    kind: 'customer', email: ' Reader@example.invalid ', area: ' Test area ', boxId: 'friday-box',
    businessName: 'Not a producer', note: 'Not needed', consent: true,
  }, 'en', { utm_source: 'test' });
  assert.equal(payload.email, 'reader@example.invalid');
  assert.equal(payload.area, 'Test area');
  assert.equal(payload.boxId, 'friday-box');
  assert.equal(payload.businessName, '');
  assert.equal(payload.note, '');
  assert.deepEqual(payload.attribution, { utm_source: 'test' });
});

test('Producer inquiries are separate and require explicit consent', () => {
  const input = { kind: 'producer', email: 'maker@example.invalid', area: 'Test area', businessName: 'Test farm', note: 'Test products', consent: true };
  assert.equal(interestPayload(input, 'he', {}).kind, 'producer');
  assert.equal(interestPayload(input, 'he', {}).boxId, 'any');
  assert.throws(() => interestPayload({ ...input, consent: false }, 'he', {}), /consent_required/);
});
