import { storeConfig } from './config.js';
import { products } from './catalog-data.js';
import { getBrandedUrl } from './branded-url.js';
import { getDeliverySchedule, getAvailableDeliveryDates, isCheckoutReady } from './schedule.js';
import { categories, producers } from './market.js';
import { english, dynamicEnglish, hebrew } from './translations.js';
Object.assign(english, dynamicEnglish);
const brandedUrl = getBrandedUrl(window.location, storeConfig.publicOrigin);
if (brandedUrl) window.location.replace(brandedUrl);
storeConfig.products = Object.fromEntries(products.map(product => [product.id, product]));
let language = storeConfig.defaultLanguage === 'he' ? 'he' : 'en';
try {
  const saved = localStorage.getItem('shoresh-language');
  if (saved === 'en' || saved === 'he') language = saved;
} catch { /* Storage is optional. */ }
const t = (key, values = {}) => {
  let value = (language === 'he' ? hebrew[key] : english[key]) ?? english[key] ?? key;
  Object.entries(values).forEach(([name, replacement]) => { value = value.replaceAll('{' + name + '}', String(replacement)); });
  return value;
};
const orderDialog = document.querySelector('#order-dialog');
const policyDialog = document.querySelector('#policy-dialog');
const orderForm = document.querySelector('#order-form');
const deliveryCitySelect = document.querySelector('#delivery-city');
const deliveryDateSelect = document.querySelector('#delivery-date');
const quantityInput = document.querySelector('#order-quantity');
const checkoutButton = document.querySelector('#checkout-button');
let availableDates = [];
let activeCategory = 'all';
let activePolicy = null;
const locale = () => language === 'he' ? 'he-IL' : 'en-GB';
const dateLabel = date => new Intl.DateTimeFormat(locale(), {
  weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: storeConfig.timeZone,
}).format(date);
const priceLabel = id => {
  const price = storeConfig.products[id]?.price;
  return Number.isFinite(price) && price > 0
    ? new Intl.NumberFormat(locale(), { style: 'currency', currency: 'ILS', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(price)
    : t('priceSoon');
};
const selectedPackage = () => orderForm.elements.package?.value || products[0]?.id || '';

function contactUrl(message) {
  if (/^\d{9,15}$/.test(storeConfig.whatsappNumber)) {
    return 'https://wa.me/' + storeConfig.whatsappNumber + '?text=' + encodeURIComponent(message);
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(storeConfig.contactEmail)) {
    return 'mailto:' + storeConfig.contactEmail + '?subject=' + encodeURIComponent(message);
  }
  return null;
}

function renderCheckout(overrideMessage) {
  const id = selectedPackage();
  const product = storeConfig.products[id];
  renderDates();
  const delivery = availableDates.find(item => item.key === deliveryDateSelect.value);
  document.querySelector('#order-delivery').textContent = delivery ? t('selectedDelivery', { date: dateLabel(delivery.date) }) : t('noDeliverySelected');
  const quantity = Number(quantityInput.value);
  const validQuantity = quantityInput.validity.valid && Number.isInteger(quantity) && quantity >= 1 && quantity <= 20;
  document.querySelector('#order-total').textContent = product?.price && validQuantity
    ? new Intl.NumberFormat(locale(), { style: 'currency', currency: 'ILS', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(product.price * quantity) : priceLabel(id);
  document.querySelector('#order-product-title').textContent = product?.title[language] || '';
  document.querySelector('#order-product-description').textContent = product?.description[language] || '';
  document.querySelector('#order-product-details').textContent = product?.details[language] || '';
  const photo = document.querySelector('#order-image');
  if (product) { photo.src = product.image.src; photo.alt = product.image.alt[language]; }
  else { photo.removeAttribute('src'); photo.alt = ''; }
  document.querySelector('#friday-reminder').hidden = product?.fulfillment !== 'friday';
  const ready = isCheckoutReady(storeConfig.products[id], storeConfig);
  const validCity = storeConfig.deliveryCities.some(city => city.id === deliveryCitySelect.value);
  checkoutButton.disabled = !ready || !validCity || !delivery || !validQuantity;
  document.querySelector('#order-message').textContent = overrideMessage || (!ready ? t('checkoutUnavailable')
    : !validCity ? t('chooseCityFirst')
    : !delivery ? t('chooseDate')
    : t('checkoutReady', { provider: storeConfig.products[id].provider }));
  const contact = document.querySelector('#order-contact');
  const url = contactUrl(t('contactText'));
  contact.hidden = !url;
  if (url) { contact.href = url; contact.textContent = t('contact'); }
}

function renderDates() {
  const selected = deliveryDateSelect.value;
  const product = storeConfig.products[selectedPackage()];
  availableDates = getAvailableDeliveryDates(new Date(), storeConfig, { cityId: deliveryCitySelect.value, fulfillment: product?.fulfillment });
  const placeholder = document.createElement('option'); placeholder.value = '';
  placeholder.textContent = t(!deliveryCitySelect.value ? 'chooseCityFirst' : !availableDates.length ? 'datesUnavailable' : 'datePlaceholder');
  deliveryDateSelect.replaceChildren(placeholder, ...availableDates.map(item => {
    const option = document.createElement('option'); option.value = item.key; option.textContent = dateLabel(item.date); return option;
  }));
  deliveryDateSelect.disabled = !availableDates.length;
  deliveryDateSelect.value = availableDates.some(item => item.key === selected) ? selected : '';
}

function renderSchedule() {
  const schedule = getDeliverySchedule(new Date(), storeConfig);
  document.querySelector('#friday-delivery-status').textContent = t('deliveryOn', { date: dateLabel(schedule.delivery) });
  const time = String(storeConfig.orderCutoffHour).padStart(2, '0') + ':00';
  document.querySelector('#friday-cutoff-status').textContent = schedule.rolledOver
    ? t('rolledOver', { date: dateLabel(schedule.delivery) })
    : t('cutoffOn', { date: dateLabel(schedule.cutoff), time });
  if (orderDialog.open) {
    const before = deliveryDateSelect.value;
    renderDates();
    const changed = before && !deliveryDateSelect.value;
    renderCheckout(changed ? t('scheduleChanged', { date: dateLabel(schedule.delivery) }) : null);
  }
}

function renderMarket() {
  const query = document.querySelector('#market-search').value.trim().normalize('NFKC').toLocaleLowerCase();
  const producer = document.querySelector('#producer-filter').value;
  let count = 0;
  document.querySelectorAll('#catalog-grid .product-card').forEach(card => {
    const product = products.find(item => item.id === card.querySelector('[data-order]').dataset.order);
    const maker = producers.find(item => item.id === product.producerId);
    const category = categories.find(item => item.id === product.category);
    const searchable = [product.title.he, product.title.en, product.description.he, product.description.en, maker?.name.he, maker?.name.en, category?.he, category?.en].join(' ').normalize('NFKC').toLocaleLowerCase();
    const visible = (activeCategory === 'all' || product.category === activeCategory) && (!producer || producer === product.producerId) && (!query || searchable.includes(query));
    card.hidden = !visible; if (visible) count++;
  });
  document.querySelectorAll('[data-category-filter]').forEach(button => {
    const active = button.dataset.categoryFilter === activeCategory; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active));
  });
  document.querySelector('#product-count').textContent = t('productCount', { count });
  document.querySelector('#category-results-title').textContent = activeCategory === 'all' ? t('categoryAllTitle') : categories.find(category => category.id === activeCategory)?.[language] || '';
  document.querySelector('#catalog-grid').classList.toggle('category-selection', categories.some(category => category.id === activeCategory && category.featured));
  document.querySelector('#catalog-empty').hidden = count > 0;
}

function renderMarketControls() {
  const selected = document.querySelector('#producer-filter').value;
  document.querySelector('#category-filters').replaceChildren(...categories.filter(category => !category.featured && (category.id === 'all' || products.some(product => product.category === category.id))).map(category => {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.categoryFilter = category.id;
    const count = category.id === 'all' ? products.length : products.filter(product => product.category === category.id).length;
    button.textContent = category[language] + ' · ' + count; return button;
  }));
  document.querySelectorAll('[data-category-title]').forEach(element => { element.textContent = categories.find(category => category.id === element.dataset.categoryTitle)?.[language] || ''; });
  document.querySelectorAll('[data-category-description]').forEach(element => { element.textContent = categories.find(category => category.id === element.dataset.categoryDescription)?.description[language] || ''; });
  document.querySelectorAll('[data-category-count]').forEach(element => {
    const count = products.filter(product => product.category === element.dataset.categoryCount).length;
    element.textContent = t('productCount', { count });
  });
  document.querySelectorAll('.category-tile').forEach(button => {
    const category = categories.find(item => item.id === button.dataset.categoryFilter);
    const count = products.filter(product => product.category === category.id).length;
    button.setAttribute('aria-label', category[language] + ' · ' + t('productCount', { count }));
  });
  const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = t('allProducers');
  document.querySelector('#producer-filter').replaceChildren(placeholder, ...producers.filter(maker => products.some(product => product.producerId === maker.id)).map(maker => {
    const option = document.createElement('option'); option.value = maker.id; option.textContent = maker.name[language]; return option;
  }));
  document.querySelector('#producer-filter').value = selected;
  renderMarket();
}

function renderPolicy() {
  if (!activePolicy) return;
  document.querySelector('#policy-title').textContent = t(activePolicy + 'Title');
  const content = document.querySelector('#policy-content');
  content.replaceChildren(...[1, 2, 3].map(index => {
    const p = document.createElement('p'); p.textContent = t(activePolicy + 'Body' + index); return p;
  }));
  const url = contactUrl(t('contactText'));
  if (url) {
    const link = document.createElement('a'); link.href = url; link.textContent = t('contact'); content.append(link);
  }
}

function renderLanguage() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'he' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-alt]').forEach(el => { el.alt = t(el.dataset.i18nAlt); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  document.querySelectorAll('[data-maker]').forEach(el => { const maker = producers.find(item => item.id === el.dataset.maker); if (maker) el.textContent = maker[el.dataset.makerField][language]; });
  document.querySelectorAll('[data-producer-name]').forEach(el => { const maker = producers.find(item => item.id === el.dataset.producerName); if (maker) el.textContent = maker.name[language]; });
  document.querySelectorAll('[data-brand]').forEach(el => { el.textContent = language === 'he' ? storeConfig.brandHebrew : storeConfig.brand; });
  document.querySelectorAll('[data-product-text]').forEach(el => {
    const product = storeConfig.products[el.dataset.productId];
    const copy = product?.[el.dataset.productText];
    if (copy) el.textContent = copy[language] || copy.he;
  });
  document.querySelectorAll('[data-product-image]').forEach(el => {
    const product = storeConfig.products[el.dataset.productImage];
    if (product) el.alt = product.image.alt[language] || product.title[language] || product.title.he;
  });
  document.querySelectorAll('[data-product-aria]').forEach(el => {
    const product = storeConfig.products[el.dataset.productAria];
    if (product) el.setAttribute('aria-label', product.title[language] || product.title.he);
  });
  const switcher = document.querySelector('.language-switch');
  switcher.textContent = language === 'he' ? 'EN ↗' : 'עברית ↗';
  switcher.setAttribute('aria-label', t('switchLanguage'));
  document.querySelectorAll('[data-price]').forEach(el => { el.textContent = priceLabel(el.dataset.price); });
  document.querySelectorAll('.sample-badge').forEach(el => { el.hidden = !storeConfig.sampleMode; });
  const fridayAvailable = products.some(product => product.id === 'friday-box');
  document.querySelector('#friday-box-section').hidden = !fridayAvailable;
  document.querySelector('.hero-friday-link').hidden = !fridayAvailable;
  document.querySelectorAll('button[data-order]').forEach(button => { button.disabled = !products.length; });
  document.querySelectorAll('.payment-buttons button').forEach(el => {
    el.setAttribute('aria-label', t('paymentNotConnected', { provider: el.textContent }));
  });
  const selectedCity = deliveryCitySelect.value;
  const placeholder = document.createElement('option');
  placeholder.value = ''; placeholder.textContent = t('cityPlaceholder');
  deliveryCitySelect.replaceChildren(placeholder, ...storeConfig.deliveryCities.map(city => {
    const option = document.createElement('option'); option.value = city.id; option.textContent = city[language]; return option;
  }));
  deliveryCitySelect.value = selectedCity;
  document.querySelectorAll('#order-product option').forEach(option => { option.textContent = storeConfig.products[option.value]?.title[language] || option.textContent; });
  document.querySelector('#delivery-area-chips').replaceChildren(...storeConfig.deliveryAreas.map(area => {
    const span = document.createElement('span'); span.textContent = area[language]; return span;
  }));
  const deliveryContact = document.querySelector('.contact-link');
  const url = contactUrl(t('contactText'));
  deliveryContact.href = url || '#faq';
  deliveryContact.querySelector('span').textContent = t(url ? 'contactDelivery' : 'deliveryCta');
  document.title = language === 'he' ? storeConfig.brandHebrew + ' — דברים טובים מהשורש'
    : storeConfig.brand + ' — Good things, from the hills.';
  renderMarketControls(); renderSchedule(); renderCheckout(); renderPolicy();
}

document.querySelector('.language-switch').addEventListener('click', () => {
  language = language === 'en' ? 'he' : 'en';
  try { localStorage.setItem('shoresh-language', language); } catch { /* Storage is optional. */ }
  renderLanguage();
});
document.querySelectorAll('[data-order]').forEach(button => button.addEventListener('click', () => {
  if (!products.length) return;
  orderForm.elements.package.value = storeConfig.products[button.dataset.order] ? button.dataset.order : products[0].id;
  quantityInput.value = '1';
  renderCheckout(); orderDialog.showModal(); document.body.classList.add('dialog-open');
}));
orderForm.addEventListener('change', () => renderCheckout());
quantityInput.addEventListener('input', () => renderCheckout());
orderForm.addEventListener('submit', event => {
  event.preventDefault();
  const product = storeConfig.products[selectedPackage()];
  if (!isCheckoutReady(product, storeConfig)
    || !storeConfig.deliveryCities.some(city => city.id === deliveryCitySelect.value)) return;
  const validDate = getAvailableDeliveryDates(new Date(), storeConfig, { cityId: deliveryCitySelect.value, fulfillment: product.fulfillment }).some(item => item.key === deliveryDateSelect.value);
  if (!validDate) {
    renderCheckout(t('scheduleChanged'));
    return;
  }
  window.location.assign(new URL(product.paymentUrl).href);
});
document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !dialog.open) return;
    const focusable = [...dialog.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      .filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0 && !element.hidden);
    if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    const outside = !dialog.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || outside)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || outside)) {
      event.preventDefault(); first.focus();
    }
  });
  dialog.addEventListener('close', () => document.body.classList.remove('dialog-open'));
  dialog.addEventListener('click', event => {
    const bounds = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right
      || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
  });
});
document.querySelectorAll('[data-policy]').forEach(button => button.addEventListener('click', () => {
  activePolicy = button.dataset.policy; renderPolicy(); policyDialog.showModal(); document.body.classList.add('dialog-open');
}));
const menuToggle = document.querySelector('.mobile-menu-toggle');
const mobileMenu = document.querySelector('#mobile-menu');
function closeMenu() { mobileMenu.hidden = true; menuToggle.setAttribute('aria-expanded', 'false'); }
menuToggle.addEventListener('click', () => {
  mobileMenu.hidden = !mobileMenu.hidden; menuToggle.setAttribute('aria-expanded', String(!mobileMenu.hidden));
});
mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
document.querySelectorAll('#category-filters, #category-overview').forEach(container => container.addEventListener('click', event => {
  const button = event.target.closest('[data-category-filter]'); if (!button) return;
  activeCategory = button.dataset.categoryFilter; renderMarket();
  if (button.classList.contains('category-tile')) document.querySelector('#market-results').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
}));
document.querySelector('#market-search').addEventListener('input', renderMarket);
document.querySelector('#producer-filter').addEventListener('change', renderMarket);
document.querySelector('#clear-filters').addEventListener('click', () => {
  activeCategory = 'all'; document.querySelector('#market-search').value = ''; document.querySelector('#producer-filter').value = ''; renderMarket();
});
document.querySelector('#year').textContent = new Date().getFullYear();
renderLanguage();
setInterval(renderSchedule, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderSchedule(); });
