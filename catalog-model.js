const groups = new Set(['boxes', 'pantry']);
const categories = new Set(['boxes', 'produce', 'cheese', 'bread', 'honey', 'oliveOil', 'wine', 'pickles', 'pantry']);
const providers = new Set(['PayPal', 'Stripe', 'Bit']);
const text = (value, limit, field) => {
  if (typeof value !== 'string' || value.length > limit) throw new Error('Invalid ' + field);
  return value.trim();
};
const localized = (value, limit, field) => {
  if (!value || typeof value !== 'object') throw new Error('Invalid ' + field);
  const he = text(value.he ?? '', limit, field + ' (Hebrew)');
  const en = text(value.en ?? '', limit, field + ' (English)');
  return { he, en: en || he };
};

export function normalizeProduct(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid product');
  const id = text(input.id, 64, 'product ID');
  if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(id) || ['constructor', 'prototype'].includes(id)) throw new Error('Invalid product ID');
  if (!groups.has(input.group)) throw new Error('Choose a product collection');
  const category = input.category ?? (input.group === 'boxes' ? 'boxes' : 'pantry');
  if (!categories.has(category)) throw new Error('Choose a product category');
  const subcategory = text(input.subcategory ?? '', 64, 'product subcategory');
  if (subcategory && !/^[a-z][a-z0-9-]*$/.test(subcategory)) throw new Error('Invalid product subcategory');
  const fulfillment = input.fulfillment ?? 'standard';
  if (!['standard', 'friday'].includes(fulfillment)) throw new Error('Choose a delivery schedule');
  const producerId = text(input.producerId ?? '', 64, 'producer');
  if (producerId && !/^[a-z][a-z0-9-]*$/.test(producerId)) throw new Error('Invalid producer');
  const title = localized(input.title, 120, 'product name');
  if (!title.he) throw new Error('A Hebrew product name is required');
  const price = input.price;
  if (price !== null && (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || price > 100000)) {
    throw new Error('Price must be a positive amount in shekels, or left empty');
  }
  const paymentUrl = text(input.paymentUrl ?? '', 2048, 'payment URL');
  if (paymentUrl) {
    let url;
    try { url = new URL(paymentUrl); } catch { throw new Error('Use a valid HTTPS payment link'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use a public HTTPS payment link');
  }
  if (!providers.has(input.provider)) throw new Error('Choose Stripe, PayPal, or Bit');
  if (typeof input.published !== 'boolean') throw new Error('Invalid product status');
  const image = input.image || { src: '', alt: title };
  const src = text(image.src ?? '', 240, 'image path');
  if (src && (!/^\.\/assets\/[a-zA-Z0-9/_-]+\.(webp|png|jpg|jpeg)$/.test(src) || src.includes('..'))) {
    throw new Error('Use an uploaded product image');
  }
  if (input.published && !src) throw new Error('Add a photo before publishing this product');
  return {
    id, group: input.group, category, subcategory, fulfillment, producerId, title,
    description: localized(input.description, 1600, 'description'),
    label: localized(input.label, 160, 'image label'),
    details: localized(input.details, 200, 'product details'),
    image: { src, alt: localized(image.alt || title, 240, 'image description') },
    price: price === null ? null : Math.round(price * 100) / 100,
    paymentUrl, provider: input.provider, published: input.published,
  };
}

export function normalizeCatalog(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.products) || input.products.length > 200) {
    throw new Error('Invalid product catalog');
  }
  const products = input.products.map(normalizeProduct);
  const ids = new Set();
  for (const product of products) {
    if (ids.has(product.id)) throw new Error('Duplicate product ID: ' + product.id);
    ids.add(product.id);
  }
  return { version: 1, products };
}

export function visibleProducts(input) { return normalizeCatalog(input).products.filter(product => product.published); }
