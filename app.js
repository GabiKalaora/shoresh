import { storeConfig } from './config.js';
import { products } from './catalog-data.js';
import { getBrandedUrl } from './branded-url.js';
import { getDeliverySchedule, isCheckoutReady } from './schedule.js';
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
const deliveryAreaSelect = document.querySelector('#delivery-area');
const checkoutButton = document.querySelector('#checkout-button');
let reviewedDelivery = null;
let activePolicy = null;
const locale = () => language === 'he' ? 'he-IL' : 'en-GB';
const dateLabel = date => new Intl.DateTimeFormat(locale(), {
  weekday: 'long', day: 'numeric', month: 'short', timeZone: storeConfig.timeZone,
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
  const schedule = getDeliverySchedule(new Date(), storeConfig);
  document.querySelector('#order-delivery').textContent = t('deliveryOn', { date: dateLabel(schedule.delivery) });
  document.querySelector('#order-total').textContent = priceLabel(id);
  const ready = isCheckoutReady(storeConfig.products[id], storeConfig);
  const validArea = storeConfig.deliveryAreas.some(area => area.id === deliveryAreaSelect.value);
  checkoutButton.disabled = !ready || !validArea;
  document.querySelector('#order-message').textContent = overrideMessage || (!ready ? t('checkoutUnavailable')
    : !validArea ? t('chooseDeliveryArea')
    : t('checkoutReady', { provider: storeConfig.products[id].provider }));
  const contact = document.querySelector('#order-contact');
  const url = contactUrl(t('contactText'));
  contact.hidden = !url;
  if (url) { contact.href = url; contact.textContent = t('contact'); }
}

function renderSchedule() {
  const schedule = getDeliverySchedule(new Date(), storeConfig);
  document.querySelector('#delivery-status').textContent = t('deliveryOn', { date: dateLabel(schedule.delivery) });
  const time = String(storeConfig.orderCutoffHour).padStart(2, '0') + ':00';
  document.querySelector('#cutoff-status').textContent = schedule.rolledOver
    ? t('rolledOver', { date: dateLabel(schedule.delivery) })
    : t('cutoffOn', { date: dateLabel(schedule.cutoff), time });
  if (orderDialog.open) {
    const changed = reviewedDelivery !== schedule.delivery.getTime();
    renderCheckout(changed ? t('scheduleChanged', { date: dateLabel(schedule.delivery) }) : null);
  }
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
  document.querySelectorAll('.payment-buttons button').forEach(el => {
    el.setAttribute('aria-label', t('paymentNotConnected', { provider: el.textContent }));
  });
  const selectedArea = deliveryAreaSelect.value;
  const placeholder = document.createElement('option');
  placeholder.value = ''; placeholder.textContent = t('deliveryAreaPlaceholder');
  deliveryAreaSelect.replaceChildren(placeholder, ...storeConfig.deliveryAreas.map(area => {
    const option = document.createElement('option'); option.value = area.id; option.textContent = area[language]; return option;
  }));
  deliveryAreaSelect.value = selectedArea;
  document.querySelector('#delivery-area-chips').replaceChildren(...storeConfig.deliveryAreas.map(area => {
    const span = document.createElement('span'); span.textContent = area[language]; return span;
  }));
  const deliveryContact = document.querySelector('.contact-link');
  const url = contactUrl(t('contactText'));
  deliveryContact.href = url || '#faq';
  deliveryContact.querySelector('span').textContent = t(url ? 'contactDelivery' : 'deliveryCta');
  document.title = language === 'he' ? storeConfig.brandHebrew + ' — דברים טובים מהשורש'
    : storeConfig.brand + ' — Good things, from the hills.';
  renderSchedule(); renderCheckout(); renderPolicy();
}

document.querySelector('.language-switch').addEventListener('click', () => {
  language = language === 'en' ? 'he' : 'en';
  try { localStorage.setItem('shoresh-language', language); } catch { /* Storage is optional. */ }
  renderLanguage();
});
document.querySelectorAll('[data-order]').forEach(button => button.addEventListener('click', () => {
  if (!products.length) return;
  orderForm.elements.package.value = storeConfig.products[button.dataset.order] ? button.dataset.order : products[0].id;
  reviewedDelivery = getDeliverySchedule(new Date(), storeConfig).delivery.getTime();
  renderCheckout(); orderDialog.showModal(); document.body.classList.add('dialog-open');
}));
orderForm.addEventListener('change', () => renderCheckout());
orderForm.addEventListener('submit', event => {
  event.preventDefault();
  const product = storeConfig.products[selectedPackage()];
  if (!isCheckoutReady(product, storeConfig)
    || !storeConfig.deliveryAreas.some(area => area.id === deliveryAreaSelect.value)) return;
  const schedule = getDeliverySchedule(new Date(), storeConfig);
  if (reviewedDelivery !== schedule.delivery.getTime()) {
    reviewedDelivery = schedule.delivery.getTime();
    renderSchedule();
    renderCheckout(t('scheduleChanged', { date: dateLabel(schedule.delivery) }));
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
document.querySelector('#year').textContent = new Date().getFullYear();
renderLanguage();
setInterval(renderSchedule, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderSchedule(); });
