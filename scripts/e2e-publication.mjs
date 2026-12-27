import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, lstat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { normalizeCatalog } from '../catalog-model.js';
import { products as catalogProducts } from '../catalog-data.js';
import { normalizePublicBusinesses, publicBusiness, publicationIssues } from '../business-model.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const repo = '/repos/GabiKalaora/shoresh';
const dataFiles = ['content/businesses.json', 'content/products.json'];
const branchPattern = /^e2e-business-[a-z0-9-]{8,48}$/;
const shaPattern = /^[a-f0-9]{40}$/;
const requestPattern = /^[a-f0-9]{64}$/;
const businessPattern = /^business-[a-z0-9-]{8,48}$/;
const productPattern = /^product-[a-z0-9-]{8,48}$/;
const privateNote = 'PRIVATE_E2E_NOTE';
const fakeEmail = 'e2e-publication@example.invalid';
const profile = {
  name: { he: '\u05de\u05db\u05d5\u05d5\u05e8\u05ea \u05d1\u05d3\u05d9\u05e7\u05ea \u05e4\u05e8\u05e1\u05d5\u05dd', en: 'Publication Test Apiary' },
  location: { he: '\u05d0\u05d6\u05d5\u05e8 \u05d1\u05d3\u05d9\u05e7\u05d4 \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9', en: 'Fictional test area' },
  type: { he: '\u05de\u05db\u05d5\u05d5\u05e8\u05ea \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9\u05ea \u05dc\u05d1\u05d3\u05d9\u05e7\u05d4', en: 'Fictional test apiary' },
  description: { he: '\u05e2\u05e1\u05e7 \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9 \u05dc\u05d1\u05d3\u05d9\u05e7\u05ea \u05e4\u05e8\u05e1\u05d5\u05dd \u05d1\u05dc\u05d1\u05d3.', en: 'Explicitly fictional business for publication testing only.' },
  category: 'honey', fictional: true,
};
const productFields = {
  title: { he: '\u05d3\u05d1\u05e9 \u05d1\u05d3\u05d9\u05e7\u05ea \u05e4\u05e8\u05e1\u05d5\u05dd', en: 'Publication Test Honey' },
  description: { he: '\u05d3\u05d1\u05e9 \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9 \u05dc\u05d1\u05d3\u05d9\u05e7\u05ea \u05e4\u05e8\u05e1\u05d5\u05dd \u05d1\u05dc\u05d1\u05d3.', en: 'Explicitly fictional honey for publication testing only.' },
  label: { he: '\u05de\u05d5\u05e6\u05e8 \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9 \u05dc\u05d1\u05d3\u05d9\u05e7\u05d4', en: 'Fictional test product' },
  details: { he: '\u05e6\u05e0\u05e6\u05e0\u05ea \u05d1\u05d3\u05d9\u05e7\u05d4 \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9\u05ea', en: 'Fictional test jar' },
};
const image = { src: catalogProducts.find(product => product.id === 'honey')?.image.src, alt: {
  he: '\u05ea\u05de\u05d5\u05e0\u05ea \u05d3\u05d1\u05e9 \u05de\u05d9\u05d9\u05e6\u05d2\u05ea \u05dc\u05d1\u05d3\u05d9\u05e7\u05d4 \u05d1\u05d3\u05d9\u05d5\u05e0\u05d9\u05ea', en: 'Representative honey image for a fictional test' },
};
const resultKeys = new Set(['publicationEnabled', 'legacyPublicationBlocked', 'seeded', 'contacting', 'pilot', 'approved',
  'profileSaved', 'draftSaved', 'privateDraftValid', 'previewHe', 'previewEn', 'absentBeforePublication',
  'publicationRequested', 'authoritativePublished', 'branchContainsCommit', 'publicationFilesOnly',
  'existingProductsUnchanged', 'existingBusinessesUnchanged', 'publicObjectsOnly', 'privateDataAbsent',
  'idempotentPublication', 'mainUnchanged', 'anonymousPrivateAPI401', 'publicImageHealthy',
  'storefrontHe', 'storefrontEn', 'viewport1440', 'viewport390', 'viewport320', 'browserCartOnly', 'noPageErrors']);
const screenshotPattern = /^(?:preview-(?:he|en)|storefront-(?:he|en)-(?:1440|390|320))\.png$/;
const errorNames = new Set(['Error', 'TypeError', 'ReferenceError', 'SyntaxError', 'RangeError', 'URIError', 'EvalError']);
let mode = 'invalid', branch, target, token = '', browser, evidence, evidenceDir, evidenceFile;
let restartEvidence;
const pageErrors = [];

class DriverError extends Error {
  constructor(code) { super(code); this.code = code; }
}
function check(condition, code) { if (!condition) throw new DriverError(code); }
const version = value => Number.isSafeInteger(value) && value > 0;
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
function expectedProduct(id, businessId, published) {
  return { id, producerId: businessId, group: 'pantry', category: 'honey', subcategory: 'wildflower',
    fulfillment: 'standard', ...productFields, image, price: 39.7, paymentUrl: '', provider: 'PayPal', published };
}

async function saveEvidence() {
  if (!evidenceFile || !evidence) return;
  evidence.pageErrors = [...new Set(pageErrors)];
  await writeFile(evidenceFile + '.tmp', JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600 });
  await rename(evidenceFile + '.tmp', evidenceFile);
}
async function progress(phase, results = {}) {
  evidence.phase = phase;
  for (const [key, value] of Object.entries(results)) {
    check(resultKeys.has(key) && typeof value === 'boolean', 'INVALID_EVIDENCE');
    evidence.results[key] = value;
  }
  await saveEvidence();
}

async function jsonRequest(url, { method = 'GET', body, authorization = false, timeout = 15000, github = false } = {}) {
  const parsed = new URL(url);
  check(github ? parsed.origin === 'https://api.github.com' && parsed.pathname.startsWith(repo + '/') && method === 'GET'
    : parsed.origin === target, 'UNSAFE_NETWORK_TARGET');
  if (authorization && !github) check(/^\/api\/admin\/(businesses|requests|publish)$/.test(parsed.pathname), 'UNSAFE_AUTH_TARGET');
  const response = await fetch(url, {
    method, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(timeout),
    headers: { Accept: github ? 'application/vnd.github+json' : 'application/json',
      ...(authorization ? { Authorization: 'Bearer ' + token } : {}),
      ...(github ? { 'User-Agent': 'SHORESH-publication-e2e', 'X-GitHub-Api-Version': '2022-11-28' } : { Origin: target }),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  check(response.ok, github ? 'GITHUB_READ_FAILED' : 'PRIVATE_OR_PUBLIC_API_FAILED');
  const text = await response.text();
  check(Buffer.byteLength(text) <= 4 * 1024 * 1024, 'RESPONSE_TOO_LARGE');
  return JSON.parse(text);
}
const github = suffix => jsonRequest('https://api.github.com' + repo + suffix, { github: true, authorization: true });
async function head(ref) {
  check(ref === 'main' || ref === branch, 'UNSAFE_REF');
  const data = await github('/git/ref/heads/' + ref);
  check(shaPattern.test(data.object?.sha || ''), 'INVALID_GITHUB_SHA');
  return data.object.sha;
}
async function sources(ref) {
  check(ref === branch || shaPattern.test(ref), 'UNSAFE_REF');
  const values = [];
  for (const file of dataFiles) {
    const data = await github('/contents/' + file + '?ref=' + ref);
    check(data.encoding === 'base64' && typeof data.content === 'string', 'INVALID_GITHUB_CONTENT');
    values.push(JSON.parse(Buffer.from(data.content.replace(/\s/g, ''), 'base64').toString('utf8')));
  }
  return { rawBusinesses: values[0], rawCatalog: values[1],
    businesses: normalizePublicBusinesses(values[0]), catalog: normalizeCatalog(values[1]) };
}
async function privateAPI(resource, query = '', body) {
  check(['businesses', 'requests', 'publish'].includes(resource), 'UNSAFE_PRIVATE_RESOURCE');
  const value = await jsonRequest(target + '/api/admin/' + resource + query, {
    authorization: true, method: body === undefined ? 'GET' : 'POST', body, timeout: resource === 'publish' ? 60000 : 10000,
  });
  check(value?.ok === true, 'PRIVATE_API_REJECTED');
  return value;
}
async function detail() {
  check(businessPattern.test(evidence.businessId || ''), 'INVALID_BUSINESS_ID');
  const data = await privateAPI('businesses', '?businessId=' + evidence.businessId);
  check(data.publicationEnabled === true && data.business?.id === evidence.businessId
    && data.business.requestId === evidence.requestId && Array.isArray(data.drafts), 'INVALID_SYNTHETIC_DETAIL');
  return data;
}
async function poll(read, ready, code, timeout = 60000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const data = await read();
    if (ready(data)) return data;
    await delay(Math.min(1000, Math.max(0, deadline - Date.now())));
  }
  throw new DriverError(code);
}
async function enabled(page, selector) {
  await page.waitForFunction(selector => {
    const element = document.querySelector(selector);
    return element && element.getClientRects().length > 0 && !element.matches(':disabled');
  }, selector);
}
async function saved(page, selector) {
  await page.waitForFunction(selector => {
    const element = document.querySelector(selector);
    return element?.disabled && document.querySelector('#businesses-view')?.getAttribute('aria-busy') === 'false';
  }, selector);
}
async function newPage(owner = false) {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  // This is an outbound safety guard, not a mock: every permitted response is live.
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    const safe = url.origin === target && (request.method() === 'GET' || (owner && request.method() === 'POST'
      && /^\/api\/admin\/(businesses|requests|publish)$/.test(url.pathname)))
      && (!request.headers().authorization || /^\/api\/admin\/(businesses|requests|publish)$/.test(url.pathname));
    if (!safe) { pageErrors.push('Error'); await route.abort(); return; }
    await route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  page.on('pageerror', error => { pageErrors.push(errorNames.has(error.name) ? error.name : 'Error'); });
  page.on('dialog', dialog => { if (dialog.type() !== 'confirm') void dialog.dismiss().catch(() => {}); });
  return page;
}
async function goto(page, pathname) {
  const response = await page.goto(target + pathname, { waitUntil: 'domcontentloaded' });
  check(response?.ok() && page.url() === target + pathname, 'PAGE_TARGET_OR_LOAD_FAILED');
}
async function screenshot(page, locator, filename) {
  check(screenshotPattern.test(filename), 'UNSAFE_SCREENSHOT');
  check(await page.locator('#github-token').count() === 0 || await page.locator('#github-token').inputValue() === '', 'TOKEN_NOT_CLEARED');
  await locator.screenshot({ path: path.join(evidenceDir, filename) });
  if (!evidence.screenshots.includes(filename)) evidence.screenshots.push(filename);
}
async function preview(page, language) {
  await enabled(page, '#business-preview-' + language);
  await page.locator('#business-preview-' + language).click();
  const dialog = page.locator('#business-preview[open]');
  await dialog.waitFor({ state: 'visible' });
  check(await dialog.getAttribute('lang') === language && await dialog.getAttribute('dir') === (language === 'he' ? 'rtl' : 'ltr'), 'PREVIEW_DIRECTION_FAILED');
  check(await page.locator('#business-preview-title').textContent() === productFields.title[language], 'PREVIEW_TITLE_FAILED');
  const text = await page.locator('#business-preview-content').textContent();
  for (const field of ['description', 'label', 'details']) check(text.includes(productFields[field][language]), 'PREVIEW_TEXT_FAILED');
  for (const field of ['name', 'location', 'type', 'description']) check(text.includes(profile[field][language]), 'PREVIEW_BUSINESS_FAILED');
  const img = dialog.locator('img');
  check(await img.getAttribute('alt') === image.alt[language], 'PREVIEW_IMAGE_FAILED');
  await img.evaluate(img => img.decode());
  check(await img.evaluate((img, pathname) => img.naturalWidth > 0 && new URL(img.src).pathname === pathname, new URL(image.src, target).pathname), 'PREVIEW_IMAGE_FAILED');
  check(await dialog.locator('.business-issues li').count() === 0, 'PREVIEW_ISSUES');
  await screenshot(page, dialog, 'preview-' + language + '.png');
  await page.locator('#business-preview-close').click();
  await dialog.waitFor({ state: 'hidden' });
  await progress('preview-' + language, { [language === 'he' ? 'previewHe' : 'previewEn']: true });
}
function assertPublicSources(data) {
  const serialized = JSON.stringify([data.rawBusinesses, data.rawCatalog]);
  check(![fakeEmail, privateNote, evidence.requestId, evidence.reference].some(value => serialized.toLowerCase().includes(value.toLowerCase())), 'PRIVATE_DATA_IN_PUBLIC_SOURCE');
  check(equal(data.rawBusinesses, data.businesses) && equal(data.rawCatalog, data.catalog), 'NON_PUBLIC_SOURCE_OBJECTS');
  const businesses = data.businesses.businesses.filter(value => value.id === evidence.businessId);
  const products = data.catalog.products.filter(value => value.id === evidence.productId);
  check(businesses.length === 1 && equal(businesses[0], publicBusiness(evidence.businessId, profile)), 'PUBLIC_BUSINESS_MISMATCH');
  check(products.length === 1 && equal(products[0], expectedProduct(evidence.productId, evidence.businessId, true)), 'PUBLIC_PRODUCT_MISMATCH');
  return { business: businesses[0], product: products[0] };
}
async function assertCommit(commit, currentHead) {
  check(shaPattern.test(commit || '') && shaPattern.test(currentHead || ''), 'INVALID_PUBLICATION_COMMIT');
  if (currentHead !== commit) {
    const comparison = await github('/compare/' + commit + '...' + currentHead);
    check(comparison.status === 'ahead' && comparison.base_commit?.sha === commit, 'BRANCH_DOES_NOT_CONTAIN_COMMIT');
  }
  const data = await github('/commits/' + commit + '?per_page=100');
  check(data.sha === commit && Array.isArray(data.files) && data.files.length === 2
    && equal(data.files.map(file => file.filename).sort(), [...dataFiles].sort())
    && data.files.every(file => file.status === 'modified' && !file.previous_filename), 'UNEXPECTED_PUBLICATION_FILES');
  check(data.parents?.length === 1 && data.parents[0].sha === evidence.branchBefore, 'UNEXPECTED_PUBLICATION_PARENT');
}

async function publish() {
  evidence.mainBefore = await head('main');
  evidence.branchBefore = await head(branch);
  await progress('baseline');
  const list = await privateAPI('businesses');
  check(list.publicationEnabled === true, 'PUBLICATION_NOT_ENABLED');
  const settings = await jsonRequest(target + '/admin/settings.json');
  check(settings.catalogWritesEnabled === false, 'LEGACY_PUBLICATION_NOT_BLOCKED');
  await progress('target-ready', { publicationEnabled: true, legacyPublicationBlocked: true });
  const seeded = (await privateAPI('businesses', '', { action: 'seedExample', confirm: true })).request;
  check(requestPattern.test(seeded?.id || '') && seeded.reference === seeded.id.slice(-20).toUpperCase()
    && seeded.status === 'new' && version(seeded.version) && seeded.email === fakeEmail, 'INVALID_SYNTHETIC_SEED');
  evidence.requestId = seeded.id;
  evidence.reference = seeded.reference;
  await progress('seeded', { seeded: true });

  const page = await newPage(true);
  await goto(page, '/manage/');
  await page.locator('#github-token').fill(token);
  await page.locator('#connect-button').click();
  await page.locator('#dashboard').waitFor({ state: 'visible' });
  check(await page.locator('#github-token').inputValue() === '', 'TOKEN_NOT_CLEARED');
  await page.locator('#request-search').fill(evidence.reference);
  const card = page.locator('#request-list .request-card').filter({ has: page.locator('.card-reference', { hasText: evidence.reference }) });
  await poll(async () => {
    if (await card.count() === 1) return true;
    if (await page.locator('#load-more').isVisible()) {
      await enabled(page, '#load-more');
      await page.locator('#load-more').click();
      await page.waitForFunction(() => document.querySelector('#request-list')?.getAttribute('aria-busy') === 'false');
    }
    return false;
  }, Boolean, 'SYNTHETIC_CARD_NOT_FOUND');
  check(await card.count() === 1 && await card.locator('.card-reference').textContent() === evidence.reference, 'AMBIGUOUS_REQUEST_CARD');
  await card.click();
  await page.locator('#detail-content').waitFor({ state: 'visible' });
  check((await page.locator('#request-reference').textContent()).endsWith(evidence.reference), 'WRONG_REQUEST_SELECTED');
  for (const stage of ['contacting', 'pilot', 'approved']) {
    await enabled(page, '#next-stage');
    await page.locator('#next-stage').selectOption(stage);
    await page.locator('#private-note').fill(privateNote);
    await enabled(page, '#save-update');
    await page.locator('#save-update').click();
    await poll(() => privateAPI('requests', '?id=' + evidence.requestId), data => {
      check(data.request?.id === evidence.requestId, 'WRONG_REQUEST_DETAIL');
      return data.request.status === stage;
    }, 'REQUEST_STAGE_NOT_SAVED', 30000);
    await page.waitForFunction(stage => document.querySelector('#next-stage')?.value === stage
      && document.querySelector('#private-note')?.value === ''
      && document.querySelector('#detail-content')?.getAttribute('aria-busy') === 'false'
      && document.querySelector('#save-update')?.disabled, stage);
    await progress('stage-' + stage, { [stage]: true });
  }
  await enabled(page, '#request-business');
  await page.locator('#request-business').click();
  await page.locator('#business-editor').waitFor({ state: 'visible' });
  const business = await poll(async () => {
    const data = await privateAPI('businesses');
    check(data.publicationEnabled === true && Array.isArray(data.businesses), 'INVALID_BUSINESS_LIST');
    const matches = data.businesses.filter(value => value.requestId === evidence.requestId);
    check(matches.length <= 1, 'AMBIGUOUS_SYNTHETIC_BUSINESS');
    return matches[0];
  }, value => Boolean(value), 'BUSINESS_NOT_CREATED', 30000);
  check(businessPattern.test(business.id), 'INVALID_BUSINESS_ID');
  evidence.businessId = business.id;
  await progress('business-created');
  for (const field of ['name', 'location', 'type', 'description']) for (const language of ['he', 'en']) {
    await page.locator('#business-' + field + '-' + language).fill(profile[field][language]);
  }
  await page.locator('#business-category').selectOption('honey');
  await enabled(page, '#business-save-profile');
  await page.locator('#business-save-profile').click();
  await saved(page, '#business-save-profile');
  check(equal((await detail()).business.profile, profile), 'PROFILE_NOT_SAVED');
  await progress('profile-saved', { profileSaved: true });
  await enabled(page, '#business-new-draft');
  await progress('creating-draft');
  await page.locator('#business-new-draft').click();
  for (const field of ['title', 'description', 'label', 'details', 'alt']) for (const language of ['he', 'en']) {
    await page.locator('#draft-' + field + '-' + language).fill((field === 'alt' ? image.alt : productFields[field])[language]);
  }
  await page.locator('#draft-price').fill('39.7');
  await page.locator('#draft-category').selectOption('honey');
  await page.locator('#draft-subcategory').fill('wildflower');
  await page.locator('#draft-fulfillment').selectOption('standard');
  await page.locator('#draft-image').selectOption(image.src);
  await page.locator('#draft-rights').check();
  await progress('draft-fields-filled');
  await enabled(page, '#business-save-draft');
  await page.locator('#business-save-draft').click();
  await saved(page, '#business-save-draft');
  const savedDetail = await detail();
  check(savedDetail.drafts.length === 1, 'AMBIGUOUS_SYNTHETIC_DRAFT');
  const draft = savedDetail.drafts[0];
  check(productPattern.test(draft.id || '') && draft.businessId === evidence.businessId && version(draft.version)
    && version(savedDetail.business.version), 'INVALID_DRAFT_ID_OR_VERSION');
  evidence.productId = draft.id;
  evidence.businessVersion = savedDetail.business.version;
  evidence.draftVersion = draft.version;
  check(draft.publicationState === 'draft' && equal(draft.publicationIssues, []) && draft.rightsConfirmed === true
    && equal(draft.product, expectedProduct(draft.id, evidence.businessId, false))
    && publicationIssues(savedDetail.business.profile, draft.product, draft.rightsConfirmed).length === 0
    && !draft.publishedCommit && !savedDetail.business.publishedCommit, 'PRIVATE_DRAFT_INVALID');
  await progress('draft-saved', { draftSaved: true, privateDraftValid: true });
  await preview(page, 'he');
  await preview(page, 'en');

  const before = await sources(branch);
  check(!before.businesses.businesses.some(value => value.id === evidence.businessId)
    && !before.catalog.products.some(value => value.id === evidence.productId), 'SYNTHETIC_IDS_ALREADY_PUBLIC');
  check(await head(branch) === evidence.branchBefore, 'TEST_BRANCH_CHANGED_BEFORE_PUBLICATION');
  check(await head('main') === evidence.mainBefore, 'MAIN_CHANGED');
  evidence.sourceHashes = { beforeBusinesses: hash(before.businesses), beforeProducts: hash(before.catalog) };
  await progress('before-publication', { absentBeforePublication: true });
  await enabled(page, '#business-publish');
  check(process.env.E2E_PUBLICATION_CONFIRM === branch, 'PUBLICATION_NOT_CONFIRMED');
  await progress('publication-requested', { publicationRequested: true });
  const confirmation = new Promise((resolve, reject) => {
    page.once('dialog', async dialog => {
      try {
        check(dialog.type() === 'confirm' && process.env.E2E_PUBLICATION_CONFIRM === branch, 'UNEXPECTED_PUBLICATION_DIALOG');
        await dialog.accept();
        resolve();
      } catch { await dialog.dismiss().catch(() => {}); reject(new DriverError('PUBLICATION_DIALOG_FAILED')); }
    });
  });
  // Never automatically retry a UI publication whose outcome might be uncertain.
  await Promise.all([page.locator('#business-publish').click(), Promise.race([confirmation,
    delay(20000, undefined, { ref: false }).then(() => { throw new DriverError('PUBLICATION_DIALOG_TIMEOUT'); })])]);
  const published = await poll(detail, data => {
    const current = data.drafts.find(value => value.id === evidence.productId);
    if (shaPattern.test(current?.publishedCommit || '')) evidence.commit = current.publishedCommit;
    return current?.publicationState === 'published' && shaPattern.test(current.publishedCommit || '')
      && data.business.publishedCommit === current.publishedCommit;
  }, 'PUBLICATION_NOT_AUTHORITATIVE', 60000);
  const currentDraft = published.drafts.find(value => value.id === evidence.productId);
  check(published.business.version === evidence.businessVersion && currentDraft.version === evidence.draftVersion
    && currentDraft.publishedVersion === evidence.draftVersion && equal(currentDraft.publicationIssues, [])
    && equal(currentDraft.product, expectedProduct(evidence.productId, evidence.businessId, false))
    && equal(published.business.publishedSnapshot, publicBusiness(evidence.businessId, profile)), 'PUBLISHED_METADATA_INVALID');
  await progress('published', { authoritativePublished: true });
  evidence.branchAfter = await head(branch);
  await assertCommit(evidence.commit, evidence.branchAfter);
  await progress('commit-verified', { branchContainsCommit: true, publicationFilesOnly: true });
  const after = await sources(branch);
  const publicObjects = assertPublicSources(after);
  check(after.catalog.products.length === before.catalog.products.length + 1
    && before.catalog.products.every(old => equal(old, after.catalog.products.find(value => value.id === old.id))), 'EXISTING_PRODUCTS_CHANGED');
  check(after.businesses.businesses.length === before.businesses.businesses.length + 1
    && before.businesses.businesses.every(old => equal(old, after.businesses.businesses.find(value => value.id === old.id))), 'EXISTING_BUSINESSES_CHANGED');
  evidence.publicBusiness = publicObjects.business;
  evidence.publicProduct = publicObjects.product;
  Object.assign(evidence.sourceHashes, { afterBusinesses: hash(after.businesses), afterProducts: hash(after.catalog) });
  await progress('public-source-verified', { existingProductsUnchanged: true, existingBusinessesUnchanged: true,
    publicObjectsOnly: true, privateDataAbsent: true });
  const repeatHead = await head(branch);
  const repeated = await privateAPI('publish', '', { action: 'publish', businessId: evidence.businessId,
    draftId: evidence.productId, businessVersion: evidence.businessVersion, draftVersion: evidence.draftVersion, confirm: true });
  check(repeated.alreadyPublished === true && repeated.commit === evidence.commit
    && await head(branch) === repeatHead && repeatHead === evidence.branchAfter, 'PUBLICATION_NOT_IDEMPOTENT');
  const repeatedDetail = await detail();
  check(repeatedDetail.drafts.find(value => value.id === evidence.productId)?.publicationState === 'published'
    && repeatedDetail.drafts.find(value => value.id === evidence.productId)?.publishedCommit === evidence.commit, 'REPEATED_PUBLICATION_METADATA_INVALID');
  check(await head('main') === evidence.mainBefore, 'MAIN_CHANGED');
  check(pageErrors.length === 0, 'BROWSER_PAGE_ERRORS');
  evidence.result = 'PUBLISHED_AWAITING_DEPLOYMENT';
  await progress('awaiting-cloudflare-deployment', { idempotentPublication: true, mainUnchanged: true, noPageErrors: true });
}

function readEvidence(value) {
  check(value?.version === 1 && value.branch === branch && value.targetURL === target
    && ['PUBLISHED_AWAITING_DEPLOYMENT', 'PASS', 'FAIL'].includes(value.result)
    && shaPattern.test(value.mainBefore || '') && shaPattern.test(value.branchBefore || '')
    && shaPattern.test(value.commit || '') && shaPattern.test(value.branchAfter || '')
    && requestPattern.test(value.requestId || '') && value.reference === value.requestId.slice(-20).toUpperCase()
    && businessPattern.test(value.businessId || '') && productPattern.test(value.productId || '')
    && version(value.businessVersion) && version(value.draftVersion), 'INVALID_PUBLICATION_EVIDENCE');
  check(equal(value.publicBusiness, publicBusiness(value.businessId, profile))
    && equal(value.publicProduct, expectedProduct(value.productId, value.businessId, true)), 'INVALID_PUBLIC_OBJECT_EVIDENCE');
  check(value.results?.idempotentPublication === true && value.results?.mainUnchanged === true
    && value.results?.privateDataAbsent === true && value.results?.publicationFilesOnly === true, 'PUBLICATION_EVIDENCE_INCOMPLETE');
  const results = Object.fromEntries(Object.entries(value.results).filter(([key, flag]) => resultKeys.has(key) && typeof flag === 'boolean'));
  const sourceHashes = Object.fromEntries(['beforeBusinesses', 'beforeProducts', 'afterBusinesses', 'afterProducts'].map(key => {
    check(/^[a-f0-9]{64}$/.test(value.sourceHashes?.[key] || ''), 'INVALID_SOURCE_HASH');
    return [key, value.sourceHashes[key]];
  }));
  return { version: 1, branch, targetURL: target, mode, phase: 'storefront-starting', result: 'IN_PROGRESS',
    mainBefore: value.mainBefore, branchBefore: value.branchBefore, branchAfter: value.branchAfter, commit: value.commit,
    requestId: value.requestId, reference: value.reference, businessId: value.businessId, productId: value.productId,
    businessVersion: value.businessVersion, draftVersion: value.draftVersion,
    publicBusiness: value.publicBusiness, publicProduct: value.publicProduct, sourceHashes, results,
    screenshots: Array.isArray(value.screenshots) ? value.screenshots.filter(name => typeof name === 'string' && screenshotPattern.test(name)) : [], pageErrors: [] };
}
async function storefrontCard(page, language) {
  const card = page.locator('article[data-product-id="' + evidence.productId + '"]');
  await card.waitFor({ state: 'visible' });
  check(await card.count() === 1 && await card.getAttribute('data-producer') === evidence.businessId, 'STOREFRONT_PRODUCT_IDENTITY_FAILED');
  check(await card.locator('[data-product-text="title"]').textContent() === productFields.title[language], 'STOREFRONT_TITLE_FAILED');
  check(await card.locator('[data-producer-name="' + evidence.businessId + '"]').textContent() === profile.name[language], 'STOREFRONT_PRODUCER_FAILED');
  for (const field of ['description', 'label', 'details']) {
    check(await card.locator('[data-product-text="' + field + '"]').textContent() === productFields[field][language], 'STOREFRONT_TEXT_FAILED');
  }
  const img = card.locator('img[data-product-image="' + evidence.productId + '"]');
  await card.scrollIntoViewIfNeeded();
  await img.evaluate(img => img.decode());
  check(await img.getAttribute('alt') === image.alt[language]
    && await img.evaluate((img, pathname) => img.naturalWidth > 0 && new URL(img.src).pathname === pathname, new URL(image.src, target).pathname), 'STOREFRONT_IMAGE_FAILED');
  check(await page.locator('html').getAttribute('lang') === language
    && await page.locator('html').getAttribute('dir') === (language === 'he' ? 'rtl' : 'ltr'), 'STOREFRONT_DIRECTION_FAILED');
  return card;
}
async function verifyStorefront() {
  check(await head('main') === evidence.mainBefore, 'MAIN_CHANGED');
  check((await jsonRequest(target + '/admin/settings.json')).catalogWritesEnabled === false, 'LEGACY_PUBLICATION_NOT_BLOCKED');
  await assertCommit(evidence.commit, await head(branch));
  const source = await sources(branch);
  assertPublicSources(source);
  check(hash(source.businesses) === evidence.sourceHashes.afterBusinesses && hash(source.catalog) === evidence.sourceHashes.afterProducts, 'PUBLIC_SOURCE_CHANGED_AFTER_PUBLICATION');
  await progress('storefront-source-verified');
  for (const resource of ['businesses', 'requests']) {
    const response = await fetch(target + '/api/admin/' + resource, { credentials: 'omit', redirect: 'error',
      cache: 'no-store', headers: { Origin: target }, signal: AbortSignal.timeout(10000) });
    check(response.status === 401, 'ANONYMOUS_PRIVATE_API_NOT_401');
    await response.body?.cancel();
  }
  const response = await fetch(new URL(image.src, target), { credentials: 'omit', redirect: 'error',
    cache: 'no-store', signal: AbortSignal.timeout(15000) });
  check(response.ok && /^image\/webp(?:;|$)/i.test(response.headers.get('Content-Type') || ''), 'PUBLIC_IMAGE_UNHEALTHY');
  await response.body?.cancel();
  await progress('public-access-verified', { anonymousPrivateAPI401: true, publicImageHealthy: true });
  const page = await newPage();
  await goto(page, '/categories/honey/');
  await page.waitForFunction(() => ['he', 'en'].includes(document.documentElement.lang)
    && document.querySelector('.language-switch') && document.querySelector('article[data-product-id]'));
  if (await page.locator('html').getAttribute('lang') !== 'he') await page.locator('.language-switch').click();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const language of ['he', 'en']) {
      if (await page.locator('html').getAttribute('lang') !== language) {
        await page.locator('.language-switch').click();
      }
      const card = await storefrontCard(page, language);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'STOREFRONT_HORIZONTAL_OVERFLOW');
      check(await card.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.left >= -1 && bounds.right <= document.documentElement.clientWidth + 1 && element.scrollWidth <= element.clientWidth + 1;
      }), 'PRODUCT_HORIZONTAL_OVERFLOW');
      await screenshot(page, card, 'storefront-' + language + '-' + width + '.png');
      await progress('storefront-' + language + '-' + width, { [language === 'he' ? 'storefrontHe' : 'storefrontEn']: true, ['viewport' + width]: true });
    }
  }
  await page.locator('article[data-product-id="' + evidence.productId + '"] [data-add-to-cart="' + evidence.productId + '"]').click();
  await page.waitForFunction(id => {
    for (const storage of [localStorage, sessionStorage]) {
      const value = storage.getItem('shoresh-cart-v1');
      if (value && JSON.parse(value).items?.some(item => item.id === id && item.quantity === 1)) return true;
    }
    return false;
  }, evidence.productId);
  await goto(page, '/cart/');
  const row = page.locator('#cart-items > *').filter({ has: page.locator('[data-cart-id="' + evidence.productId + '"]') });
  await row.waitFor({ state: 'visible' });
  check(await row.count() === 1 && await row.locator('.cart-row-title').textContent() === productFields.title.en
    && await row.locator('[data-cart-action="quantity"]').inputValue() === '1', 'BROWSER_CART_PRODUCT_MISSING');
  check(await page.evaluate(id => {
    for (const storage of [localStorage, sessionStorage]) {
      const value = storage.getItem('shoresh-cart-v1');
      if (!value) continue;
      const cart = JSON.parse(value);
      if (cart.items?.length === 1 && cart.items[0].id === id && cart.items[0].quantity === 1 && cart.cityId === '' && cart.deliveryDate === '') return true;
    }
    return false;
  }, evidence.productId), 'CART_NOT_SYNTHETIC_ONLY');
  check(await head('main') === evidence.mainBefore, 'MAIN_CHANGED');
  check(pageErrors.length === 0, 'BROWSER_PAGE_ERRORS');
  evidence.verifiedLiveURL = target + '/categories/honey/';
  evidence.result = 'PASS';
  await progress('complete', { browserCartOnly: true, mainUnchanged: true, noPageErrors: true });
}

try {
  const restart = process.argv.length === 4 && process.argv[3] === '--restart-before-publication' && process.argv[2] === 'publish';
  check((process.argv.length === 3 || restart) && ['publish', 'verify-storefront'].includes(process.argv[2]), 'INVALID_MODE');
  mode = process.argv[2];
  branch = process.env.E2E_PUBLICATION_BRANCH;
  check(typeof branch === 'string' && branchPattern.test(branch), 'UNSAFE_PUBLICATION_BRANCH');
  check(process.env.E2E_PUBLICATION_CONFIRM === branch, 'PUBLICATION_NOT_CONFIRMED');
  target = 'https://' + branch + '.shoresh-israel.pages.dev';
  check(typeof image.src === 'string' && /^\.\/assets\/[a-zA-Z0-9/_-]+\.webp$/.test(image.src), 'INVALID_CATALOG_IMAGE');
  check(new URL(target).origin === target && new URL(target).hostname === branch + '.shoresh-israel.pages.dev', 'UNSAFE_PUBLICATION_URL');
  check(!process.env.DEBUG && !process.env.PWDEBUG && !process.env.GH_DEBUG
    && !process.env.NODE_OPTIONS, 'UNSAFE_DEBUG_ENVIRONMENT');
  evidenceDir = path.join(root, '.wrangler', 'e2e-publication', branch);
  evidenceFile = path.join(evidenceDir, 'evidence.json');
  // Refuse symlinks so evidence never escapes the repository's ignored directory.
  for (const directory of [path.join(root, '.wrangler'), path.dirname(evidenceDir), evidenceDir]) {
    await mkdir(directory, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    check((await lstat(directory)).isDirectory() && !(await lstat(directory)).isSymbolicLink(), 'UNSAFE_EVIDENCE_DIRECTORY');
  }
  if (mode === 'publish') {
    if (restart) {
      check((await lstat(evidenceFile)).isFile() && !(await lstat(evidenceFile)).isSymbolicLink(), 'UNSAFE_EVIDENCE_FILE');
      restartEvidence = JSON.parse(await readFile(evidenceFile, 'utf8'));
      check(restartEvidence.branch === branch && restartEvidence.targetURL === target && restartEvidence.result === 'FAIL'
        && !restartEvidence.results?.publicationRequested && !restartEvidence.commit
        && shaPattern.test(restartEvidence.branchBefore || '') && shaPattern.test(restartEvidence.mainBefore || ''), 'RESTART_NOT_SAFE');
    } else {
      await writeFile(evidenceFile, '', { flag: 'wx', mode: 0o600 }).catch(() => { throw new DriverError('EVIDENCE_EXISTS_OR_UNWRITABLE'); });
      evidence = { version: 1, branch, targetURL: target, mode, phase: 'starting', result: 'IN_PROGRESS', results: {}, screenshots: [], pageErrors: [] };
    }
  } else {
    check((await lstat(evidenceFile)).isFile() && !(await lstat(evidenceFile)).isSymbolicLink(), 'UNSAFE_EVIDENCE_FILE');
    evidence = readEvidence(JSON.parse(await readFile(evidenceFile, 'utf8')));
  }
  await saveEvidence();
  const ghEnv = { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_NO_EXTENSION_UPDATE_NOTIFIER: '1' };
  for (const key of ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'GH_HOST', 'GH_DEBUG']) delete ghEnv[key];
  const gh = args => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: ghEnv, timeout: 20000 }).trim();
  check(gh(['api', '--hostname', 'github.com', 'user', '--jq', '.login']) === 'GabiKalaora', 'GITHUB_OWNER_MISMATCH');
  token = gh(['auth', 'token', '--hostname', 'github.com']);
  check(/^(?:github_pat_[A-Za-z0-9_]{20,240}|(?:ghp|gho)_[A-Za-z0-9]{20,100})$/.test(token), 'UNSUPPORTED_OWNER_TOKEN');
  if (restartEvidence) {
    check(await head(branch) === restartEvidence.branchBefore && await head('main') === restartEvidence.mainBefore, 'RESTART_REF_CHANGED');
    await rename(evidenceFile, path.join(evidenceDir, 'evidence-failed-' + Date.now() + '.json'));
    await writeFile(evidenceFile, '', { flag: 'wx', mode: 0o600 });
    evidence = { version: 1, branch, targetURL: target, mode, phase: 'starting', result: 'IN_PROGRESS', results: {}, screenshots: [], pageErrors: [] };
    await saveEvidence();
  }
  if (mode === 'publish') await publish();
  else await verifyStorefront();
} catch (error) {
  const code = error instanceof DriverError ? error.code : 'DRIVER_FAILED';
  const detail = code === 'DRIVER_FAILED' ? String(error.message || '').split(token || '\u0000').join('[REDACTED]').slice(0, 500) : undefined;
  if (evidence) {
    evidence.result = 'FAIL';
    evidence.errorCode = code;
    if (detail) evidence.errorDetail = detail;
    await saveEvidence().catch(() => {});
  }
  console.error(JSON.stringify({ mode, code, phase: evidence?.phase, detail }));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(async () => {
    if (evidence) {
      evidence.result = 'FAIL';
      evidence.errorCode = 'BROWSER_CLOSE_FAILED';
      await saveEvidence().catch(() => {});
    }
    console.error(JSON.stringify({ mode, code: 'BROWSER_CLOSE_FAILED' }));
    process.exitCode = 1;
  });
  token = '';
}
if (process.exitCode !== 1) console.log(JSON.stringify({ mode, result: evidence.result,
  productId: evidence.productId, businessId: evidence.businessId, commit: evidence.commit,
  commitURL: 'https://github.com/GabiKalaora/shoresh/commit/' + evidence.commit,
  liveURL: evidence.verifiedLiveURL || null, previewURL: target, results: evidence.results }));
