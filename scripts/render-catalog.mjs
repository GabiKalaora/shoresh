import { readFile, writeFile } from 'node:fs/promises';
import { normalizeCatalog } from '../catalog-model.js';
import { hebrew } from '../translations.js';

export const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const localized = (product, field, tag, className = '') => '<' + tag + (className ? ' class="' + className + '"' : '')
  + ' data-product-id="' + product.id + '" data-product-text="' + field + '">' + escapeHtml(product[field].he) + '</' + tag + '>';
const money = price => price === null ? hebrew.priceSoon : new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(price);
const arrow = '<svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';

function card(product) {
  const id = escapeHtml(product.id);
  const cta = product.group === 'boxes' ? 'chooseBox' : 'exploreProduct';
  return '<article class="product-card' + (product.group === 'pantry' ? ' pantry-card' : '') + '">'
    + '<button class="product-image" data-order="' + id + '" data-product-aria="' + id + '" aria-label="' + escapeHtml(product.title.he) + '">'
    + '<img src="' + escapeHtml(product.image.src) + '" width="840" height="700" loading="lazy" alt="' + escapeHtml(product.image.alt.he || product.title.he) + '" data-product-image="' + id + '">'
    + (product.label.he ? localized(product, 'label', 'span', 'product-label') : '')
    + '<span class="image-arrow">' + arrow + '</span></button>'
    + '<div class="product-info"><div class="product-title-row">' + localized(product, 'title', 'h3')
    + '<span class="price" data-price="' + id + '">' + escapeHtml(money(product.price)) + '</span></div>'
    + localized(product, 'description', 'p') + '<div class="product-footer">' + localized(product, 'details', 'span')
    + '<button class="text-link" data-order="' + id + '"><span data-i18n="' + cta + '">' + escapeHtml(hebrew[cta]) + '</span>' + arrow + '</button></div></div></article>';
}

export async function writeCatalogPages() {
  const catalog = normalizeCatalog(JSON.parse(await readFile(new URL('../content/products.json', import.meta.url), 'utf8')));
  const products = catalog.products.filter(product => product.published);
  const file = new URL('../index.html', import.meta.url);
  let html = await readFile(file, 'utf8');
  for (const group of ['boxes', 'pantry']) {
    const className = group === 'boxes' ? 'product-grid' : 'pantry-grid';
    const replacement = '<!-- catalog:' + group + ':start -->\n<div class="' + className + '">'
      + products.filter(product => product.group === group).map(card).join('\n') + '</div>\n<!-- catalog:' + group + ':end -->';
    const pattern = new RegExp('<!-- catalog:' + group + ':start -->[\\s\\S]*?<!-- catalog:' + group + ':end -->');
    if (!pattern.test(html)) throw new Error('Missing catalog marker: ' + group);
    html = html.replace(pattern, () => replacement);
  }
  const options = '<fieldset class="box-options"><legend class="sr-only" data-i18n="selectBox">' + escapeHtml(hebrew.selectBox) + '</legend>'
    + products.map((product, index) => '<label><input type="radio" name="package" value="' + escapeHtml(product.id) + '"' + (index === 0 ? ' checked' : '') + '>'
      + '<span>' + localized(product, 'title', 'strong') + '<small data-price="' + product.id + '">' + escapeHtml(money(product.price)) + '</small></span>'
      + '<svg class="icon" aria-hidden="true"><use href="#i-box"/></svg></label>').join('') + '</fieldset>';
  html = html.replace(/<fieldset class="box-options">[\s\S]*?<\/fieldset>/, () => options);
  await writeFile(file, html);
  await writeFile(new URL('../catalog-data.js', import.meta.url), 'export const products = ' + JSON.stringify(products, null, 2) + ';\n');
  return products;
}
