import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { producers, categories } from '../market.js';
import { normalizeCatalog } from '../catalog-model.js';
import { storeConfig } from '../config.js';
import { cartDeliveryDates } from '../cart-model.js';
import { exampleOrder } from '../presentation-model.js';
import { dynamicEnglish, hebrew } from '../translations.js';

test('Presentation makers are fictional, internally linked and consistently assigned', async () => {
  const catalog = normalizeCatalog(JSON.parse(await readFile(new URL('../content/products.json', import.meta.url), 'utf8')));
  const ids = new Set(producers.map(producer => producer.id));
  assert.equal(ids.size, producers.length);
  assert.ok(producers.every(producer => producer.fictional === true && !producer.source && categories.some(category => category.id === producer.category)));
  assert.ok(catalog.products.every(product => !product.producerId || ids.has(product.producerId)));
});

test('Storefront copy stays clean while checkout explicitly submits no order or payment', async () => {
  const catalog = normalizeCatalog(JSON.parse(await readFile(new URL('../content/products.json', import.meta.url), 'utf8')));
  const demoCopy = /להמחשה|לדוגמה|פיקטיבי|בדיוני|\b(?:fictional|illustrative|example|demo|simulation)\b/i;
  for (const language of ['he', 'en']) {
    const copy = language === 'he' ? hebrew : dynamicEnglish;
    for (const key of ['announcement', 'fridayPriceNote', 'producerFilter', 'allProducers', 'producerInspiration',
      'producersEyebrow', 'producersIntro', 'producerDirectory', 'growIntro', 'mapFootnote',
      'deliveryPreviewNote', 'faq1Answer', 'cartPaymentInactive', 'exampleCheckout', 'exampleCheckoutRequired',
      'exampleOrderTitle', 'exampleOrderNotice', 'exampleOrderProducts', 'exampleDeliveryFee', 'exampleOrderTotal', 'exampleBackToCart']) {
      assert.equal(typeof copy[key], 'string', key);
      assert.doesNotMatch(copy[key], demoCopy, key);
    }
    for (const product of catalog.products) {
      for (const field of ['description', 'label', 'details']) assert.doesNotMatch(product[field][language], demoCopy, product.id);
    }
    for (const producer of producers) {
      for (const field of ['location', 'description']) assert.doesNotMatch(producer[field][language], demoCopy, producer.id);
    }
  }
  for (const copy of [dynamicEnglish, hebrew]) {
    for (const key of ['cartPaymentInactive', 'exampleOrderNotice']) {
      assert.match(copy[key], /No order is submitted|לא נשלחת הזמנה/i);
      assert.match(copy[key], /no payment is collected|לא מתבצע חיוב/i);
      assert.match(copy[key], /no delivery is booked|לא מוזמן משלוח|הזמנת משלוח/i);
    }
  }
  for (const path of ['index.html', 'generated/shop/index.html', 'generated/cart/index.html',
    ...categories.filter(category => category.id !== 'all').map(category => 'generated/categories/' + category.slug + '/index.html')]) {
    const html = await readFile(new URL('../' + path, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /data-i18n="(?:sampleBadge|collectionNote|fictionalMaker|producerSourceNote)"/, path);
    assert.match(html, /data-i18n="exampleOrderNotice"/, path);
  }
  assert.equal(storeConfig.presentationMode, true);
  assert.ok(catalog.products.every(product => !product.paymentUrl));
});

const products = [
  { id: 'friday', price: 12.5, fulfillment: 'friday' },
  { id: 'daily', price: 3.2, fulfillment: 'standard' },
];
const config = { ...storeConfig, presentationMode: true, presentationDeliveryFee: 18,
  deliveryCities: [{ id: 'demo', he: 'עיר לדוגמה', en: 'Demo city', days: [0, 1, 2, 3, 4, 5] }] };
const now = new Date('2026-12-21T08:00:00Z');
const cart = { items: [{ id: 'friday', quantity: 2 }, { id: 'daily', quantity: 3 }], cityId: 'demo', deliveryDate: '' };
cart.deliveryDate = cartDeliveryDates(cart, now, config, products)[0].key;

test('Example checkout calculates a coherent fictional order without changing the cart', () => {
  const original = structuredClone(cart);
  const order = exampleOrder(cart, products, config, now);
  assert.equal(order.subtotal, 34.6);
  assert.equal(order.deliveryFee, 18);
  assert.equal(order.total, 52.6);
  assert.equal(order.city.id, 'demo');
  assert.equal(order.delivery.key, cart.deliveryDate);
  assert.deepEqual(cart, original);
});

test('Example checkout cannot run outside presentation mode or with incomplete data', () => {
  assert.throws(() => exampleOrder(cart, products, { ...config, presentationMode: false }, now), /disabled/);
  assert.throws(() => exampleOrder({ ...cart, items: [] }, products, config, now), /priced/);
  assert.throws(() => exampleOrder(cart, [{ ...products[0], price: null }, products[1]], config, now), /priced/);
  assert.throws(() => exampleOrder({ ...cart, cityId: '' }, products, config, now), /city/);
  assert.throws(() => exampleOrder({ ...cart, deliveryDate: '2000-01-01' }, products, config, now), /date/);
  assert.throws(() => exampleOrder(cart, products, { ...config, presentationDeliveryFee: -1 }, now), /fee/);
});

test('Presentation server blocks normal and encoded owner-studio paths', { timeout: 10000 }, async t => {
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const child = spawn(process.execPath, ['scripts/serve.mjs', '--port', String(port)], { cwd: new URL('../', import.meta.url), stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { child.kill('SIGTERM'); });
  await once(child.stdout, 'data');
  for (const path of ['/admin', '/admin/', '/%61dmin/', '/%61dmin/studio.js', '//admin/settings.json', '/foo/../admin/']) {
    const response = await fetch('http://127.0.0.1:' + port + path);
    assert.equal(response.status, 404, path);
    assert.ok(!(await response.text()).includes('GitHub'));
  }
});
