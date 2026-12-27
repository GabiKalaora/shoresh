import { normalizeProduct } from '../catalog-model.js';
import { GitHubCatalog } from './github.js';
import { storeConfig } from '../config.js';
import { getBrandedUrl } from '../branded-url.js';
import { categories, producers } from '../market.js';

const brandedUrl = getBrandedUrl(window.location, storeConfig.publicOrigin);
if (brandedUrl) window.location.replace(brandedUrl);

const $ = id => document.getElementById(id);
const settings = await fetch('./settings.json', { cache: 'no-store' }).then(response => {
  if (!response.ok) throw new Error('Could not load studio settings');
  return response.json();
});
const state = { client: null, catalog: null, selected: null, original: null, image: null,
  pendingPhoto: null, dirty: false, busy: false, filter: 'all', previewUrl: null };
const fields = ['title-he', 'title-en', 'description-he', 'description-en', 'product-price', 'product-group',
  'label-he', 'label-en', 'details-he', 'details-en', 'alt-he', 'alt-en', 'payment-url', 'payment-provider', 'product-category', 'product-producer', 'product-delivery', 'product-subcategory'];
for (const category of categories.filter(item => item.id !== 'all')) {
  const option = document.createElement('option'); option.value = category.id; option.textContent = category.en; $('product-category').append(option);
}
for (const producer of producers) {
  const option = document.createElement('option'); option.value = producer.id; option.textContent = producer.name.en; $('product-producer').append(option);
}

function status(id, message = '', type = '') {
  const element = $(id); element.textContent = message;
  element.classList.toggle('error', type === 'error'); element.classList.toggle('success', type === 'success');
}
function renderSubcategories(selected='') {
  const options=categories.find(category=>category.id===$('product-category').value)?.subcategories||[];
  const blank=document.createElement('option');blank.value='';blank.textContent='Not specified';
  $('product-subcategory').replaceChildren(blank,...options.map(subtype=>{const option=document.createElement('option');option.value=subtype.id;option.textContent=subtype.en;return option;}));
  if(selected&&!options.some(option=>option.id===selected)){const option=document.createElement('option');option.value=selected;option.textContent=selected;$('product-subcategory').append(option);}
  $('product-subcategory').value=selected;
}
$('product-category').addEventListener('change',()=>renderSubcategories());
function setBusy(value) {
  state.busy = value;
  for (const id of ['save-draft', 'publish-product', 'new-product', 'reload-catalog', 'disconnect']) $(id).disabled = value;
  for (const id of fields) $(id).disabled = value;
  $('product-photo').disabled = value;
  for (const id of ['save-draft', 'publish-product']) $(id).disabled = value || settings.catalogWritesEnabled === false;
  document.querySelectorAll('.catalog-item').forEach(button => { button.disabled = value; });
}
function imageUrl(src) {
  if (!src) return '';
  return 'https://raw.githubusercontent.com/' + settings.owner + '/' + settings.repository + '/'
    + settings.branch + '/' + src.replace(/^\.\//, '');
}
function resetPreview() {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state.previewUrl = null;
}
function showPhoto(url) {
  const preview = $('photo-preview'); preview.hidden = !url; $('photo-prompt').hidden = !!url;
  if (url) preview.src = url; else preview.removeAttribute('src');
}
function mayLeaveEditor() {
  return !state.dirty || window.confirm('You have unsaved product changes. Leave this editor without saving?');
}
function openProduct(product = null, checkDirty = true) {
  if (checkDirty && !mayLeaveEditor()) return;
  resetPreview();
  $('product-form').reset(); $('product-photo').value = '';
  state.selected = product?.id || 'product-' + crypto.randomUUID().slice(0, 8);
  state.original = product ? structuredClone(product) : null;
  state.image = product ? structuredClone(product.image) : { src: '', alt: { he: '', en: '' } };
  state.pendingPhoto = null; state.dirty = false;
  const values = {
    'title-he': product?.title.he, 'title-en': product?.title.en,
    'description-he': product?.description.he, 'description-en': product?.description.en,
    'product-price': product?.price, 'product-group': product?.group || 'pantry',
    'product-category': product?.category || 'pantry', 'product-producer': product?.producerId || '', 'product-delivery': product?.fulfillment || 'standard',
    'label-he': product?.label.he, 'label-en': product?.label.en,
    'details-he': product?.details.he, 'details-en': product?.details.en,
    'alt-he': product?.image.alt.he, 'alt-en': product?.image.alt.en,
    'payment-url': product?.paymentUrl, 'payment-provider': product?.provider || 'PayPal',
  };
  for (const id of fields) $(id).value = values[id] ?? '';
  renderSubcategories(product?.subcategory||'');
  $('editor-state').textContent = product ? product.published ? 'PUBLISHED PRODUCT' : 'DRAFT PRODUCT' : 'NEW PRODUCT';
  $('editor-heading').textContent = product?.title.en || 'Something good to add.';
  $('product-id').textContent = product ? product.id : '';
  $('publish-product').firstChild.textContent = product?.published ? 'Update published product ' : 'Publish product ';
  showPhoto(imageUrl(state.image.src));
  status('editor-status'); renderList();
}
function renderList() {
  if (!state.catalog) return;
  const query = $('product-search').value.trim().toLowerCase();
  const products = state.catalog.products.filter(product => {
    return (state.filter === 'all' || (state.filter === 'published') === product.published)
      && (!query || (product.title.he + ' ' + product.title.en).toLowerCase().includes(query));
  });
  const list = $('product-list'); list.replaceChildren();
  for (const product of products) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'catalog-item';
    button.classList.toggle('selected', product.id === state.selected); button.disabled = state.busy;
    if (product.image.src) {
      const img = document.createElement('img'); img.src = imageUrl(product.image.src); img.alt = ''; img.loading = 'lazy'; button.append(img);
    } else { const placeholder = document.createElement('span'); placeholder.className = 'catalog-thumb'; placeholder.textContent = '✳'; placeholder.setAttribute('aria-hidden', 'true'); button.append(placeholder); }
    const copy = document.createElement('span'); const name = document.createElement('strong'); name.dir = 'auto'; name.textContent = product.title.he;
    const detail = document.createElement('small');
    detail.textContent = (product.published ? 'Published' : 'Draft') + ' · ' + (product.price === null ? 'No price yet' : '₪' + product.price);
    copy.append(name, detail); button.append(copy);
    button.addEventListener('click', () => { if (!state.busy) openProduct(product); }); list.append(button);
  }
  if (!products.length) { const empty = document.createElement('p'); empty.className = 'empty-list'; empty.textContent = 'No products here yet. Add a little something good.'; list.append(empty); }
}
function readProduct(published) {
  const pair = prefix => ({ he: $(prefix + '-he').value, en: $(prefix + '-en').value });
  const title = pair('title');
  return normalizeProduct({
    id: state.selected, title, description: pair('description'), label: pair('label'), details: pair('details'),
    group: $('product-category').value === 'boxes' ? 'boxes' : 'pantry', category: $('product-category').value,
    producerId: $('product-producer').value, fulfillment: $('product-delivery').value,
    subcategory: $('product-subcategory').value,
    price: $('product-price').value === '' ? null : Number($('product-price').value),
    image: { src: state.image.src, alt: { he: $('alt-he').value || title.he, en: $('alt-en').value || title.en || title.he } },
    paymentUrl: $('payment-url').value, provider: $('payment-provider').value, published,
  });
}
function disconnect() {
  state.client?.disconnect(); state.client = null; state.catalog = null; state.dirty = false;
  resetPreview(); $('product-list').replaceChildren(); $('product-form').reset(); showPhoto('');
  $('studio-panel').hidden = true; $('login-panel').hidden = false; status('login-status', 'Disconnected. Your token is no longer held by the studio.');
}

$('connect-form').addEventListener('submit', async event => {
  event.preventDefault(); const token = $('github-token').value.trim(); $('github-token').value = '';
  if (!token) return;
  const client = new GitHubCatalog(settings, token); $('connect-button').disabled = true;
  status('login-status', 'Checking your GitHub account and loading the collection…');
  try {
    const connection = await client.connect(); state.client = client; state.catalog = connection.snapshot.catalog;
    $('account-name').textContent = connection.login + ' / ' + settings.repository;
    $('login-panel').hidden = true; $('studio-panel').hidden = false;
    const requested = new URLSearchParams(location.search).get('product');
    openProduct(state.catalog.products.find(product => product.id === requested) || state.catalog.products[0] || null, false);
    if (settings.catalogWritesEnabled === false) {
      setBusy(false); status('studio-status', 'Read-only catalog review. Draft saves and publication to main are disabled.');
    } else status('studio-status');
  } catch (error) { client.disconnect(); status('login-status', error.message || 'Could not connect to GitHub.', 'error'); }
  finally { $('connect-button').disabled = false; }
});
$('disconnect').addEventListener('click', () => { if (mayLeaveEditor()) disconnect(); });
$('new-product').addEventListener('click', () => { openProduct(); });
$('product-search').addEventListener('input', renderList);
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  state.filter = button.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(item => { item.classList.toggle('active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
  renderList();
}));
$('reload-catalog').addEventListener('click', async () => {
  if (!state.client || !mayLeaveEditor()) return;
  setBusy(true); status('studio-status', 'Loading the latest collection from GitHub…');
  try {
    const snapshot = await state.client.readSnapshot(); state.catalog = snapshot.catalog;
    openProduct(state.catalog.products.find(product => product.id === state.selected) || state.catalog.products[0] || null, false);
    status('studio-status', 'Your collection is up to date.', 'success');
  } catch (error) { status('studio-status', error.message, 'error'); }
  finally { setBusy(false); }
});
$('product-form').addEventListener('input', () => { state.dirty = true; });
$('product-photo').addEventListener('change', async () => {
  const file = $('product-photo').files[0]; if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    $('product-photo').value = ''; status('editor-status', 'Choose a JPEG, PNG, or WebP photograph up to 12 MB.', 'error'); return;
  }
  setBusy(true); status('editor-status', 'Preparing your photograph…');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (bitmap.width * bitmap.height > 60000000) throw new Error('This photograph is too large. Choose an image under 60 megapixels.');
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .82));
    if (!blob || blob.type !== 'image/webp') throw new Error('This browser could not prepare a WebP photo. Please use a current browser.');
    if (blob.size > 3500000) throw new Error('Try a smaller photograph so the storefront stays fast.');
    const bytes = new Uint8Array(await blob.arrayBuffer()); let binary = '';
    for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
    const path = 'assets/products/' + state.selected + '-' + crypto.randomUUID().slice(0, 8) + '.webp';
    state.pendingPhoto = { path, base64: btoa(binary) }; state.image.src = './' + path;
    resetPreview(); state.previewUrl = URL.createObjectURL(blob); showPhoto(state.previewUrl); state.dirty = true;
    status('editor-status', 'Photograph ready. Save the product to upload it to GitHub.');
  } catch (error) { status('editor-status', error.message || 'Could not read this photograph.', 'error'); }
  finally { bitmap?.close(); setBusy(false); }
});
$('product-form').addEventListener('submit', async event => {
  event.preventDefault(); if (!state.client || state.busy) return;
  let product;
  try { product = readProduct(event.submitter?.value === 'publish'); }
  catch (error) { status('editor-status', error.message, 'error'); return; }
  setBusy(true); status('editor-status', 'Saving your product and photograph to GitHub…');
  try {
    const saved = await state.client.saveProduct(product, { original: state.original, photo: state.pendingPhoto });
    state.catalog = saved.catalog; openProduct(saved.product, false);
    status('editor-status', product.published ? 'Saved to GitHub. Your published product will appear after the automatic site build.' : 'Draft saved to GitHub. It is not shown in the storefront.', 'success');
    const message = $('studio-status'); status('studio-status', 'Saved successfully. ' + (product.published ? 'Follow the automatic site build: ' : 'Your draft is ready for another day.'), 'success');
    if (product.published) { const link = document.createElement('a'); link.href = 'https://github.com/' + settings.owner + '/' + settings.repository + '/commit/' + saved.commit + '/checks'; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'View deployment status ↗'; message.append(link); }
  } catch (error) { status('editor-status', error.message || 'Could not save this product.', 'error'); }
  finally { setBusy(false); }
});
window.addEventListener('beforeunload', event => { if (state.dirty) { event.preventDefault(); event.returnValue = ''; } });
