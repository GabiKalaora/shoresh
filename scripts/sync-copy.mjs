import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { hebrew } from '../translations.js';
import { storeConfig } from '../config.js';
import { writeCatalogPages } from './render-catalog.mjs';
import { writeStorefrontPages } from './render-storefront-pages.mjs';
import { emailLink, phoneLink, joiningProductTypes } from '../contact-model.js';

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export async function syncFallbackCopy() {
  await writeCatalogPages();
  const file = new URL('../index.html', import.meta.url);
  let html = await readFile(file, 'utf8');
  html = html.replace(/(<([a-z0-9]+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g,
    (match, start, tag, key, content, end) => {
      if (!hebrew[key]) throw new Error('Missing Hebrew fallback: ' + key);
      return start + escape(hebrew[key]) + end;
    });
  html = html.replace(/<[^>]+>/g, tag => {
    for (const [suffix, attribute] of [['alt', 'alt'], ['aria', 'aria-label']]) {
      const key = tag.match(new RegExp('data-i18n-' + suffix + '="([^"]+)"'))?.[1];
      if (!key) continue;
      if (!hebrew[key]) throw new Error('Missing Hebrew attribute: ' + key);
      tag = tag.replace(new RegExp(' ' + attribute + '="[^"]*"'), ' ' + attribute + '="' + escape(hebrew[key]) + '"');
    }
    return tag;
  });
  const chips = storeConfig.deliveryAreas.map(area => '<span>' + escape(area.he) + '</span>').join('');
  html = html.replace(/(<div class="delivery-areas" id="delivery-area-chips">)[\s\S]*?(<\/div>)/,
    (match, start, end) => start + chips + end);
  const options = '<option value="">' + escape(hebrew.cityPlaceholder) + '</option>'
    + storeConfig.deliveryCities.map(city => '<option value="' + escape(city.id) + '">' + escape(city.he) + '</option>').join('');
  html = html.replace(/(<select id="delivery-city"[^>]*>)[\s\S]*?(<\/select>)/,
    (match, start, end) => start + options + end);
  const joiningOptions = joiningProductTypes.map(type => '<label><input type="checkbox" name="productTypes" value="' + escape(type.id)
    + '" aria-describedby="contact-product-types-hint contact-field-error"><span data-join-product-type="' + escape(type.id) + '">' + escape(type.he) + '</span></label>').join('');
  html = html.replace(/(<div id="contact-product-type-options"[^>]*>)[\s\S]*?(<\/div>)/,
    (match, start, end) => start + joiningOptions + end);
  html = html.replace(/(<a\b[^>]*\b(?:data-contact(?:="(?:customer|producer)"|-address)|id="contact-open-email")(?=[\s>])[^>]*>)([\s\S]*?)(<\/a>)/g,
    (match, start, content, end) => {
      const audience = start.match(/\bdata-contact="(customer|producer)"/)?.[1];
      const href = emailLink(storeConfig.contactEmail, audience ? hebrew[audience === 'producer' ? 'contactProducerSubject' : 'contactCustomerSubject'] : '');
      let opening = start.replace(/\s+hidden(?:="[^"]*")?/g, '').replace(/href="[^"]*"/, 'href="' + escape(href || './#contact') + '"');
      if (!href) opening = opening.replace('>', ' hidden>');
      return opening + (/\bdata-contact-address(?=[\s>])/.test(start) ? escape(storeConfig.contactEmail) : content) + end;
    });
  html = html.replace(/(<span\b[^>]*\bid="contact-dialog-recipient"[^>]*>)[\s\S]*?(<\/span>)/,
    (match, start, end) => start + escape(storeConfig.contactEmail) + end);
  html = html.replace(/(<a\b[^>]*\bdata-contact-phone(?=[\s>])[^>]*>)[\s\S]*?(<\/a>)/g,
    (match, start, end) => {
      const href = phoneLink(storeConfig.contactPhone);
      const opening = start.replace(/\s+hidden(?:="[^"]*")?/g, '').replace(/\s+href="[^"]*"/g, '')
        .replace('>', href ? ' href="' + escape(href) + '">' : ' hidden>');
      return opening + (href ? escape(storeConfig.contactPhone) : '') + end;
    });
  await writeFile(file, html);
  await writeStorefrontPages();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await syncFallbackCopy();
