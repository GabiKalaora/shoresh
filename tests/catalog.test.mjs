import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { normalizeCatalog, normalizeProduct, visibleProducts } from '../catalog-model.js';
import { escapeHtml } from '../scripts/render-catalog.mjs';
import { categories, categoryPath, producers } from '../market.js';
import { GitHubCatalog, encodeUtf8, decodeUtf8 } from '../admin/github.js';

const settings = { owner: 'GabiKalaora', repository: 'shoresh', branch: 'main', catalogPath: 'content/products.json' };
const product = normalizeProduct({
  id: 'produce', group: 'boxes', title: { he: 'מארז תוצרת', en: 'Produce box' },
  description: { he: 'תוצרת עונתית', en: 'Seasonal produce' },
  label: { he: 'טרי', en: 'Fresh' }, details: { he: 'מארז שבועי', en: 'Weekly box' },
  image: { src: './assets/vegetables.webp', alt: { he: 'ירקות טריים', en: 'Fresh vegetables' } },
  price: 129, paymentUrl: '', provider: 'PayPal', published: true,
});
const response = data => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });

test('Drafts are excluded from the customer catalog', () => {
  const draft = { ...product, id: 'private-draft', published: false, image: { src: '', alt: product.title } };
  assert.deepEqual(visibleProducts({ version: 1, products: [product, draft] }).map(item => item.id), [product.id]);
});
test('Category, producer and delivery metadata survive owner catalog updates', () => {
  const enriched = normalizeProduct({ ...product, category: 'bread', subcategory: 'rustic', producerId: 'stone-grain', fulfillment: 'friday' });
  assert.equal(enriched.subcategory,'rustic');
  assert.equal(enriched.category, 'bread'); assert.equal(enriched.producerId, 'stone-grain'); assert.equal(enriched.fulfillment, 'friday');
  assert.throws(() => normalizeProduct({ ...product, category: 'unknown' }), /category/);
  assert.throws(() => normalizeProduct({ ...product, fulfillment: 'saturday' }), /schedule/);
  assert.throws(() => normalizeProduct({ ...product, producerId: '<script>' }), /producer/);
});
test('Presentation catalog references fictional bilingual producers without source URLs', async () => {
  const producerIds = new Set(producers.map(item => item.id));
  assert.equal(producerIds.size, producers.length);
  for (const producer of producers) {
    assert.equal(producer.fictional, true);
    assert.ok(!('source' in producer) && !('sourceURL' in producer));
    assert.ok(categories.some(category => category.id === producer.category && category.id !== 'all'));
    for (const field of ['name', 'location', 'type', 'description']) {
      assert.ok(producer[field].he && producer[field].en);
    }
  }
  const catalog = normalizeCatalog(JSON.parse(await readFile(new URL('../content/products.json', import.meta.url), 'utf8')));
  for (const item of catalog.products) {
    assert.ok(!item.producerId || producerIds.has(item.producerId), item.id + ' has an unknown producer');
  }
});
test('Bread and honey have complete homepage category cards', async () => {
  for (const id of ['bread', 'honey']) {
    const category = categories.find(item => item.id === id);
    assert.equal(category.featured, true);
    assert.equal(categoryPath(id), './categories/' + id + '/');
    assert.ok(category.description.he);
    assert.ok(category.description.en);
    await access(new URL('../' + category.image, import.meta.url));
  }
});
test('Pickles and pickled vegetables have a homepage card and category route', async () => {
  const category = categories.find(item => item.id === 'pickles');
  assert.equal(category.featured, true);
  assert.equal(category.he, 'חמוצים וירקות כבושים');
  assert.equal(categoryPath('pickles'), './categories/pickles/');
  assert.ok(category.description.he && category.description.en);
  await access(new URL('../' + category.image, import.meta.url));
});
test('Pickle samples retain their category, subtype and unconfirmed price', () => {
  const sample = normalizeProduct({ ...product, group: 'pantry', category: 'pickles', subcategory: 'cucumbers', price: null });
  assert.equal(sample.category, 'pickles');
  assert.equal(sample.subcategory, 'cucumbers');
  assert.equal(sample.price, null);
});
test('Catalog rejects duplicate IDs and unsafe image or payment URLs', () => {
  assert.throws(() => normalizeCatalog({ version: 1, products: [product, product] }), /Duplicate/);
  for (const src of ['./assets/../private.jpg', 'https://evil.example/photo.jpg', './assets/photo.svg']) {
    assert.throws(() => normalizeProduct({ ...product, image: { ...product.image, src } }), /image/);
  }
  for (const paymentUrl of ['javascript:alert(1)', 'http://example.com', 'https://user:password@example.com']) {
    assert.throws(() => normalizeProduct({ ...product, paymentUrl }), /HTTPS/);
  }
});
test('Published products need a photo; drafts can be saved without one', () => {
  assert.throws(() => normalizeProduct({ ...product, image: { src: '', alt: product.title } }), /photo/);
  assert.equal(normalizeProduct({ ...product, published: false, image: { src: '', alt: product.title } }).published, false);
});
test('Hebrew catalog content survives UTF-8 encoding and is escaped in HTML', () => {
  const text = 'דבש <script>alert("x")</script> & olive oil';
  assert.equal(decodeUtf8(encodeUtf8(text)), text);
  assert.ok(escapeHtml(text).includes('&lt;script&gt;'));
  assert.ok(!escapeHtml(text).includes('<script>'));
});
test('Owner login rejects a different GitHub account before loading products', async () => {
  const urls = [];
  const client = new GitHubCatalog(settings, 'test-token', async url => { urls.push(url); return response({ login: 'different-owner' }); });
  await assert.rejects(client.connect(), /GabiKalaora/);
  assert.deepEqual(urls, ['https://api.github.com/user']);
  await assert.rejects(client.saveProduct(product), /Connect/);
});
test('The access token only travels in a header to the selected GitHub API', async () => {
  const calls = [];
  const client = new GitHubCatalog(settings, 'test-token', async (url, options) => { calls.push({ url, options }); return response({ login: 'GabiKalaora' }); });
  await client.request('/user');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls[0].options.redirect, 'error');
  assert.ok(!calls[0].url.includes('test-token'));
  await assert.rejects(client.request('https://evil.example'), /outside/);
  assert.equal(calls.length, 1);
});
test('The default fetch keeps its browser-global receiver', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = function () {
    assert.equal(this, globalThis);
    return Promise.resolve(response({ login: 'GabiKalaora' }));
  };
  try {
    const client = new GitHubCatalog(settings, 'test-token');
    assert.equal((await client.request('/user')).login, 'GabiKalaora');
  } finally { globalThis.fetch = original; }
});
async function connectedClient(snapshot, calls) {
  const client = new GitHubCatalog(settings, 'test-token', async (url, options) => {
    calls.push({ url, options, body: options.body ? JSON.parse(options.body) : null });
    if (url.endsWith('/user')) return response({ login: 'GabiKalaora', id: 123 });
    if (url.endsWith('/GabiKalaora/shoresh')) return response({ permissions: { push: true } });
    return response({ sha: 'new-sha' });
  });
  client.readSnapshot = async () => snapshot;
  await client.connect(); calls.length = 0;
  return client;
}
test('Saving rejects concurrent changes to the same product before writing', async () => {
  const calls = [];
  const changed = { ...product, price: product.price + 10 };
  const client = await connectedClient({ head: 'head', tree: 'tree', catalog: { version: 1, products: [changed] } }, calls);
  await assert.rejects(client.saveProduct(product, { original: product }), /edited elsewhere/);
  assert.equal(calls.length, 0);
});
test('A product save preserves other products and updates the branch without force', async () => {
  const calls = [];
  const other = { ...product, id: 'another-product', price: 99 };
  const client = await connectedClient({ head: 'head', tree: 'tree', catalog: { version: 1, products: [product, other] } }, calls);
  await client.saveProduct({ ...product, price: 149 }, { original: product });
  const blob = calls.find(call => call.url.endsWith('/git/blobs'));
  const saved = JSON.parse(decodeUtf8(blob.body.content));
  assert.equal(saved.products[0].price, 149);
  assert.equal(saved.products[1].price, 99);
  const ref = calls.find(call => call.options.method === 'PATCH');
  assert.equal(ref.body.force, false);
  assert.equal(calls.find(call => call.url.endsWith('/git/commits')).body.parents[0], 'head');
  assert.equal(calls.find(call => call.url.endsWith('/git/commits')).body.author.email, '123+GabiKalaora@users.noreply.github.com');
});
