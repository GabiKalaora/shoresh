import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeBusinessProfile, normalizeProductDraft, publicationIssues, publicBusiness, normalizePublicBusinesses } from '../business-model.js';

const ID = 'business-fixture-1234';
const profile = { name: { he: 'בית בד פיקטיבי', en: 'Fictional Olive Press' },
  location: { he: 'אזור לדוגמה', en: 'Example area' }, type: { he: 'בית בד', en: 'Olive press' },
  description: { he: 'עסק פיקטיבי להדגמה בלבד.', en: 'A fictional business for demonstration only.' }, category: 'oliveOil', fictional: true };
const product = { id: 'product-fixture-1234', group: 'pantry', category: 'oliveOil', fulfillment: 'standard', subcategory: 'picual',
  title: { he: 'שמן לדוגמה', en: 'Example olive oil' }, description: { he: 'מוצר פיקטיבי.', en: 'A fictional product.' },
  label: { he: '', en: '' }, details: { he: '', en: '' }, price: 69,
  image: { src: './assets/olive-oil.webp', alt: { he: 'תמונת המחשה של שמן', en: 'Illustrative olive oil photo' } } };

test('Private business and draft normalization never forward applicant contacts or private metadata', () => {
  const value = publicBusiness(ID, { ...profile, email: 'private@example.invalid', note: 'PRIVATE_NOTE', requestId: 'secret-reference' });
  assert.deepEqual(Object.keys(value), ['id', 'name', 'location', 'type', 'description', 'category', 'fictional']);
  assert.doesNotMatch(JSON.stringify(value), /private@example|PRIVATE_NOTE|secret-reference/);
  const draft = normalizeProductDraft({ ...product, producerId: 'someone-else', published: true, paymentUrl: 'https://example.invalid/pay', privateNotes: 'PRIVATE_NOTE' }, ID);
  assert.equal(draft.producerId, ID); assert.equal(draft.published, false); assert.equal(draft.paymentUrl, '');
  assert.doesNotMatch(JSON.stringify(draft), /PRIVATE_NOTE/);
});

test('Missing English remains visible before publication rather than silently falling back', () => {
  const draft = normalizeProductDraft({ ...product, title: { he: product.title.he, en: '' }, label: { he: 'תווית', en: '' } }, ID);
  assert.equal(draft.title.en, '');
  assert.ok(publicationIssues(profile, draft, true).includes('product.title.en'));
  assert.ok(publicationIssues(profile, draft, true).includes('product.label.en'));
  assert.deepEqual(publicationIssues(profile, normalizeProductDraft(product, ID), true), []);
});

test('Publication requires priced bilingual content, image descriptions and rights confirmation', () => {
  const draft = normalizeProductDraft({ ...product, price: null, image: { src: '', alt: { he: '', en: '' } } }, ID);
  const issues = publicationIssues({ ...profile, name: { he: '', en: '' } }, draft, false);
  for (const key of ['profile.name.he', 'profile.name.en', 'product.price', 'product.image', 'product.image.alt.he', 'product.image.alt.en', 'rightsConfirmed']) assert.ok(issues.includes(key));
});

test('Profile and product identities stay in their own namespace and imagery stays licensed', () => {
  assert.throws(() => publicBusiness('brook-field', profile), /identity/);
  assert.throws(() => normalizeProductDraft({ ...product, id: 'honey' }, ID), /identity/);
  assert.throws(() => normalizeProductDraft({ ...product, image: { ...product.image, src: './assets/not-a-licensed-image.webp' } }, ID), /licensed/);
  assert.throws(() => normalizeBusinessProfile({ ...profile, fictional: false }), /profile/);
  assert.throws(() => normalizePublicBusinesses({ version: 1, businesses: [publicBusiness(ID, profile), publicBusiness(ID, profile)] }), /Duplicate/);
});

async function copySite(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'shoresh-business-storefront-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await cp(new URL('../', import.meta.url), directory, { recursive: true,
    filter: file => !['.git', '.wrangler', 'node_modules', 'dist', 'generated', 'output', 'test-results', 'playwright-report'].includes(path.basename(file)) });
  return directory;
}

test('An approved public profile and its product build together into the bilingual storefront', async t => {
  const directory = await copySite(t);
  const catalog = JSON.parse(await readFile(path.join(directory, 'content/products.json'), 'utf8'));
  const oldIds = catalog.products.map(value => value.id);
  catalog.products.push({ ...normalizeProductDraft(product, ID), published: true });
  await writeFile(path.join(directory, 'content/products.json'), JSON.stringify(catalog));
  const existingProfiles = JSON.parse(await readFile(path.join(directory, 'content/businesses.json'), 'utf8'));
  await writeFile(path.join(directory, 'content/businesses.json'), JSON.stringify({ version: 1, businesses: [...existingProfiles.businesses, publicBusiness(ID, profile)] }));
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: directory, env: { ...process.env, CF_PAGES_BRANCH: 'review-business-publishing', ADMIN_WORKFLOW_BUILD: 'true' }, stdio: 'pipe' });
  const html = await readFile(path.join(directory, 'dist/index.html'), 'utf8');
  assert.match(html, /בית בד פיקטיבי/); assert.match(html, /data-maker="business-fixture-1234"/);
  const category = await readFile(path.join(directory, 'dist/categories/oils/index.html'), 'utf8');
  assert.match(category, /שמן לדוגמה/); assert.match(category, /data-producer-name="business-fixture-1234"/);
  const generated = await import(pathToFileURL(path.join(directory, 'dist/business-data.js')).href);
  const generatedBusiness = generated.businesses.find(value => value.id === ID);
  assert.equal(generatedBusiness.name.en, profile.name.en); assert.equal(generatedBusiness.fictional, true);
  const generatedProducts = await import(pathToFileURL(path.join(directory, 'dist/catalog-data.js')).href);
  for (const id of oldIds) assert.ok(generatedProducts.products.some(value => value.id === id));
  assert.equal(generatedProducts.products.find(value => value.id === product.id).producerId, ID);
  for (const file of ['business-publisher.js', 'admin-api.js', 'migrations/0002_business_drafts.sql', '.wrangler/admin-review.sqlite']) {
    await assert.rejects(readFile(path.join(directory, 'dist', file)), { code: 'ENOENT' });
  }
});

test('A published product cannot appear with an unresolved producer reference', async t => {
  const directory = await copySite(t);
  const catalog = JSON.parse(await readFile(path.join(directory, 'content/products.json'), 'utf8'));
  catalog.products.push({ ...normalizeProductDraft(product, ID), published: true });
  await writeFile(path.join(directory, 'content/products.json'), JSON.stringify(catalog));
  assert.throws(() => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: directory, stdio: 'pipe' }), error => /unknown business/.test(error.stderr.toString()));
});
