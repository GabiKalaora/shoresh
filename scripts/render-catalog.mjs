import { readFile, writeFile } from 'node:fs/promises';
import { normalizeCatalog } from '../catalog-model.js';
import { hebrew } from '../translations.js';
import { categories, producers, categoryPath } from '../market.js';
import { normalizePublicBusinesses } from '../business-model.js';

export const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const localized = (product, field, tag, className = '') => '<' + tag + (className ? ' class="' + className + '"' : '')
  + ' data-product-id="' + product.id + '" data-product-text="' + field + '">' + escapeHtml(product[field].he) + '</' + tag + '>';
const money = price => price === null ? hebrew.priceSoon : new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(price);
const arrow = '<svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';

export function renderProductCard(product) {
  const id = escapeHtml(product.id);
  const cta = product.group === 'boxes' ? 'chooseBox' : 'exploreProduct';
  const producer = producers.find(item => item.id === product.producerId);
  return '<article class="product-card pantry-card" data-product-id="' + id + '" data-category="' + product.category + '" data-producer="' + product.producerId + '">'
    + '<button class="product-image" data-order="' + id + '" data-product-aria="' + id + '" aria-label="' + escapeHtml(product.title.he) + '">'
    + '<img src="' + escapeHtml(product.image.src) + '" width="840" height="700" loading="lazy" alt="' + escapeHtml(product.image.alt.he || product.title.he) + '" data-product-image="' + id + '">'
    + (product.label.he ? localized(product, 'label', 'span', 'product-label') : '')
    + '<span class="image-arrow">' + arrow + '</span></button>'
    + '<div class="product-info"><div class="product-title-row">' + localized(product, 'title', 'h3')
    + '<span class="price" data-price="' + id + '">' + escapeHtml(money(product.price)) + '</span></div>'
    + (producer ? '<p class="producer-reference"><span data-i18n="producerInspiration">' + escapeHtml(hebrew.producerInspiration) + '</span> <span data-producer-name="' + producer.id + '">' + escapeHtml(producer.name.he) + '</span></p>' : '')
    + (product.fulfillment === 'friday' ? '<p class="friday-only" data-i18n="fridayOnly">' + escapeHtml(hebrew.fridayOnly) + '</p>' : '')
    + localized(product, 'description', 'p') + '<div class="product-footer">' + localized(product, 'details', 'span')
    + '<button class="text-link add-cart-button" data-add-to-cart="' + id + '"><span data-i18n="addToCart">' + escapeHtml(hebrew.addToCart) + '</span>' + arrow + '</button></div></div></article>';
}

export async function writeCatalogPages() {
  const publicProfiles = normalizePublicBusinesses(JSON.parse(await readFile(new URL('../content/businesses.json', import.meta.url), 'utf8')));
  await writeFile(new URL('../business-data.js', import.meta.url), 'export const businesses = ' + JSON.stringify(publicProfiles.businesses, null, 2) + ';\n');
  // Imports are cached during generation; refresh the shared list before rendering all pages.
  producers.splice(0, producers.length, ...producers.filter(producer => !producer.id.startsWith('business-')), ...publicProfiles.businesses);
  const catalog = normalizeCatalog(JSON.parse(await readFile(new URL('../content/products.json', import.meta.url), 'utf8')));
  const products = catalog.products.filter(product => product.published);
  if (products.some(product => product.producerId && !producers.some(producer => producer.id === product.producerId))) throw new Error('Published product references an unknown business');
  const file = new URL('../index.html', import.meta.url);
  let html = await readFile(file, 'utf8');
  const gallery = categories.filter(category => category.featured && products.some(product => product.category === category.id)).map(category => {
    const count = products.filter(product => product.category === category.id).length;
    return '<a class="category-tile" href="' + categoryPath(category.id) + '" data-category-link="' + category.id + '">'
      + '<span class="category-photo"><img src="' + category.image + '" width="840" height="700" loading="lazy" alt=""></span>'
      + '<span class="category-tile-copy"><span class="category-title" data-category-title="' + category.id + '">' + escapeHtml(category.he) + '</span>'
      + '<span class="category-count" data-category-count="' + category.id + '">' + count + ' מוצרים</span>'
      + '<span class="category-description" data-category-description="' + category.id + '">' + escapeHtml(category.description.he) + '</span></span></a>';
  }).join('\n');
  html = html.replace(/<!-- categories:start -->[\s\S]*?<!-- categories:end -->/, () => '<!-- categories:start -->\n<div class="category-overview" id="category-overview" role="group" aria-label="סינון מוצרים לפי קטגוריה" data-i18n-aria="catalogFilters">' + gallery + '</div>\n<!-- categories:end -->');
  const shortcuts=categories.filter(category=>!category.featured&&(category.id==='all'||products.some(product=>product.category===category.id))).map(category=>'<a class="category-shortcut" href="'+categoryPath(category.id)+'"><span data-category-label="'+category.id+'">'+escapeHtml(category.he)+'</span><small>'+ (category.id==='all'?products.length:products.filter(product=>product.category===category.id).length)+'</small></a>').join('');
  html=html.replace(/(<div class="category-filters" id="category-filters"[^>]*>)[\s\S]*?(<\/div>)/,(match,start,end)=>start+shortcuts+end);
  const options = products.map(product => '<option value="' + escapeHtml(product.id) + '">' + escapeHtml(product.title.he) + '</option>').join('');
  html = html.replace(/(<select id="order-product"[^>]*>)[\s\S]*?(<\/select>)/, (match,start,end)=>start+options+end);
  const profiles = producers.map(producer => '<article class="producer-card"><p class="eyebrow" data-maker="' + producer.id + '" data-maker-field="type">' + escapeHtml(producer.type.he) + '</p>'
    + '<h3 data-maker="' + producer.id + '" data-maker-field="name">' + escapeHtml(producer.name.he) + '</h3><p class="producer-location" data-maker="' + producer.id + '" data-maker-field="location">' + escapeHtml(producer.location.he) + '</p>'
    + '<p data-maker="' + producer.id + '" data-maker-field="description">' + escapeHtml(producer.description.he) + '</p><p class="producer-demo-label" data-i18n="fictionalMaker">' + escapeHtml(hebrew.fictionalMaker) + '</p><a class="text-link" href="' + categoryPath(producer.category) + '"><span data-i18n="producerDirectory">' + escapeHtml(hebrew.producerDirectory) + '</span>' + arrow + '</a></article>').join('\n');
  html = html.replace(/<!-- producers:start -->[\s\S]*?<!-- producers:end -->/, () => '<!-- producers:start -->\n<div class="producers-grid">' + profiles + '</div>\n<!-- producers:end -->');
  html = html.replace(/(<strong\b[^>]*data-price="([^"]+)"[^>]*>)[\s\S]*?(<\/strong>)/g,
    (match, start, id, end) => { const product=products.find(item=>item.id===id);return product?start+escapeHtml(money(product.price))+end:match; });
  await writeFile(file, html);
  await writeFile(new URL('../catalog-data.js', import.meta.url), 'export const products = ' + JSON.stringify(products, null, 2) + ';\n');
  return products;
}
