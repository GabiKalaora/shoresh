import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getDeliverySchedule, getAvailableDeliveryDates, isCheckoutReady } from '../schedule.js';
import { storeConfig } from '../config.js';
import { dynamicEnglish, hebrew } from '../translations.js';

test('Wednesday before 20:00 Jerusalem keeps the same Friday', () => {
  const schedule = getDeliverySchedule(new Date('2026-12-23T17:59:59Z'));
  assert.equal(schedule.cutoff.toISOString(), '2026-12-23T18:00:00.000Z');
  assert.equal(schedule.delivery.toISOString(), '2026-12-25T07:00:00.000Z');
  assert.equal(schedule.rolledOver, false);
});
test('The exact cutoff rolls to the following Friday', () => {
  const schedule = getDeliverySchedule(new Date('2026-12-23T18:00:00Z'));
  assert.equal(schedule.cutoff.toISOString(), '2026-12-30T18:00:00.000Z');
  assert.equal(schedule.delivery.toISOString(), '2027-01-01T07:00:00.000Z');
  assert.equal(schedule.rolledOver, true);
});
test('Thursday and Friday do not promise delivery for closed orders', () => {
  for (const date of ['2026-12-24T08:00:00Z', '2026-12-25T06:00:00Z']) {
    const schedule = getDeliverySchedule(new Date(date));
    assert.equal(schedule.delivery.toISOString(), '2027-01-01T07:00:00.000Z');
    assert.equal(schedule.rolledOver, true);
  }
});
test('Jerusalem daylight saving uses 20:00 local, rather than UTC', () => {
  const schedule = getDeliverySchedule(new Date('2026-07-01T16:59:59Z'));
  assert.equal(schedule.cutoff.toISOString(), '2026-07-01T17:00:00.000Z');
  assert.equal(schedule.delivery.toISOString(), '2026-07-03T06:00:00.000Z');
});
test('Friday delivery across the spring DST boundary remains local morning', () => {
  const schedule = getDeliverySchedule(new Date('2026-03-25T10:00:00Z'));
  assert.equal(schedule.cutoff.toISOString(), '2026-03-25T18:00:00.000Z');
  assert.equal(schedule.delivery.toISOString(), '2026-03-27T06:00:00.000Z');
});
test('Sunday picks the next Wednesday and Friday', () => {
  const schedule = getDeliverySchedule(new Date('2026-12-20T10:00:00Z'));
  assert.equal(schedule.delivery.toISOString(), '2026-12-25T07:00:00.000Z');
});
test('Sample mode, missing delivery collection, and unsafe URLs block payment', () => {
  const product = { price: 129, paymentUrl: 'https://www.paypal.com/ncp/payment/example' };
  const config = { sampleMode: false, checkoutCollectsDeliveryDetails: true };
  assert.equal(isCheckoutReady(product, config), true);
  assert.equal(isCheckoutReady(product, { ...config, sampleMode: true }), false);
  assert.equal(isCheckoutReady(product, { ...config, checkoutCollectsDeliveryDetails: false }), false);
  for (const paymentUrl of ['', 'javascript:alert(1)', 'http://example.com', 'https://user:password@example.com']) {
    assert.equal(isCheckoutReady({ ...product, paymentUrl }, config), false);
  }
  for (const price of [null, 0, -1, NaN, '129']) {
    assert.equal(isCheckoutReady({ ...product, price }, config), false);
  }
});
test('Every page and dynamic string has a Hebrew translation', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-alt|-aria)?="([^"]+)"/g)].map(match => match[1]);
  for (const key of [...keys, ...Object.keys(dynamicEnglish)]) assert.ok(hebrew[key], 'Missing Hebrew: ' + key);
});

test('Standard delivery offers weekdays with preparation time and skips Saturday', () => {
  const dates = getAvailableDeliveryDates(new Date('2026-12-24T10:00:00Z'), storeConfig, { cityId: 'jerusalem' });
  assert.equal(dates[0].key, '2026-12-27');
  assert.ok(dates.length > 5);
  assert.ok(dates.every(item => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', weekday: 'long' }).format(item.date) !== 'Saturday'));
});
test('Friday Box dates retain the Wednesday cutoff independently of standard products', () => {
  const before = getAvailableDeliveryDates(new Date('2026-12-23T17:59:59Z'), storeConfig, { cityId: 'tel-aviv', fulfillment: 'friday' });
  const after = getAvailableDeliveryDates(new Date('2026-12-23T18:00:00Z'), storeConfig, { cityId: 'tel-aviv', fulfillment: 'friday' });
  assert.equal(before[0].key, '2026-12-25');
  assert.equal(after[0].key, '2027-01-01');
  assert.ok(after.every(item => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', weekday: 'long' }).format(item.date) === 'Friday'));
});
test('City route days and paused dates restrict offered delivery dates', () => {
  const config = { ...storeConfig, deliveryCities: [{ id: 'route', days: [2, 4] }], deliveryPausedDates: ['2026-12-22'] };
  const dates = getAvailableDeliveryDates(new Date('2026-12-20T10:00:00Z'), config, { cityId: 'route' });
  assert.equal(dates[0].key, '2026-12-24');
  assert.ok(!dates.some(item => item.key === '2026-12-22'));
  assert.ok(dates.every(item => [2, 4].includes(new Date(item.key + 'T12:00:00Z').getUTCDay())));
  assert.deepEqual(getAvailableDeliveryDates(new Date(), config, { cityId: 'missing' }), []);
  assert.deepEqual(getAvailableDeliveryDates(new Date(), config, { cityId: 'route', fulfillment: 'friday' }), []);
});
test('Delivery dates use Jerusalem daylight saving and move after the daily cutoff', () => {
  const before = getAvailableDeliveryDates(new Date('2026-07-01T16:59:59Z'), storeConfig, { cityId: 'jerusalem' });
  const after = getAvailableDeliveryDates(new Date('2026-07-01T17:00:00Z'), storeConfig, { cityId: 'jerusalem' });
  assert.equal(before[0].key, '2026-07-03');
  assert.equal(before[0].date.toISOString(), '2026-07-03T06:00:00.000Z');
  assert.equal(after[0].key, '2026-07-05');
});
