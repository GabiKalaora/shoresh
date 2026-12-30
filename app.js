import { storeConfig } from './config.js';
import { products } from './catalog-data.js';
import { getBrandedUrl } from './branded-url.js';
import { getDeliverySchedule } from './schedule.js';
import { categories, producers, categoryPath } from './market.js';
import { CART_KEY, normalizeCart, addCartItem, updateCartItem, cartSummary, cartDeliveryDates } from './cart-model.js';
import { english, dynamicEnglish, hebrew } from './translations.js';
import { emailLink, phoneLink } from './contact-model.js';
import { initContactDialog } from './contact-dialog.js';
import { exampleOrder } from './presentation-model.js';
Object.assign(english, dynamicEnglish);
const redirect = getBrandedUrl(window.location,storeConfig.publicOrigin);
if (redirect) window.location.replace(redirect);
const byId = new Map(products.map(product=>[product.id,product]));
const $ = id => document.getElementById(id);
const text = (id,value) => { const element=$(id); if(element) element.textContent=value; };
let language = storeConfig.defaultLanguage === 'he' ? 'he' : 'en';
try { const saved=localStorage.getItem('shoresh-language');if(['he','en'].includes(saved))language=saved; } catch {}
const t = (key,values={}) => {let result=(language==='he'?hebrew[key]:english[key])??english[key]??key;for(const [name,value] of Object.entries(values))result=result.replaceAll('{'+name+'}',String(value));return result;};
const locale = () => language==='he'?'he-IL':'en-GB';
const money = value => Number.isFinite(value)?new Intl.NumberFormat(locale(),{style:'currency',currency:'ILS',minimumFractionDigits:0,maximumFractionDigits:2}).format(value):t('priceSoon');
const dateLabel = value => new Intl.DateTimeFormat(locale(),{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:storeConfig.timeZone}).format(value);
const pageCategory = document.body.dataset.category || 'all';
let activeSubtype='all'; let selectedProduct=null; let activePolicy=null; let toastTimer;
function readCart() {
  for(const name of ['localStorage','sessionStorage'])try {const raw=window[name].getItem(CART_KEY);if(raw)return normalizeCart(JSON.parse(raw),products);}catch{}
  return normalizeCart({},products);
}
let cart=readCart();
function saveCart() {
  for(const name of ['localStorage','sessionStorage'])try {window[name].setItem(CART_KEY,JSON.stringify(cart));return true;}catch{}
  return false;
}
function reconcileDate() {
  if(!storeConfig.deliveryCities.some(city=>city.id===cart.cityId)){cart.cityId='';cart.deliveryDate='';}
  if(cart.deliveryDate&&!cartDeliveryDates(cart,new Date(),storeConfig,products).some(item=>item.key===cart.deliveryDate)){cart.deliveryDate='';return true;}
  return false;
}
function feedback(message) {
  const toast=$('cart-toast');if(!toast)return;
  text('cart-feedback',message);toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.hidden=true;},6500);
}
function updateCart(next,message) {
  cart=next;const changed=reconcileDate();const saved=saveCart();renderCart();
  if(message)feedback(message+(!saved?' '+t('cartStorageUnavailable'):''));
  if(changed)text('cart-status',t('cartDateChanged'));
}
function addProduct(id,quantity=1) {
  try {updateCart(addCartItem(cart,id,quantity,products),t('addedToCart',{name:byId.get(id)?.title[language]||'',quantity}));return true;}
  catch {feedback(t('cartQuantityLimit'));return false;}
}
function renderDates() {
  if(!$('delivery-city'))return;
  $('delivery-city').value=cart.cityId;
  const dates=cartDeliveryDates(cart,new Date(),storeConfig,products);
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent=t(!cart.cityId?'chooseCityFirst':dates.length?'datePlaceholder':'datesUnavailable');
  $('delivery-date').replaceChildren(placeholder,...dates.map(item=>{const option=document.createElement('option');option.value=item.key;option.textContent=dateLabel(item.date);return option;}));
  $('delivery-date').disabled=!dates.length;$('delivery-date').value=dates.some(item=>item.key===cart.deliveryDate)?cart.deliveryDate:'';
  const summary=cartSummary(cart,products);
  const note=$('cart-friday-note');note.hidden=!summary.hasFriday;note.textContent=t(summary.mixed?'cartMixedFriday':'cartFridayOnly');
  const selected=dates.find(item=>item.key===cart.deliveryDate);
  text('cart-delivery',selected?t('selectedDelivery',{date:dateLabel(selected.date)}):t('noDeliverySelected'));
}
function renderCart() {
  const summary=cartSummary(cart,products);
  document.querySelectorAll('[data-cart-count]').forEach(element=>{element.textContent=String(summary.count);});
  document.querySelectorAll('[data-cart-link]').forEach(element=>{element.setAttribute('aria-label',t('cartLink',{count:summary.count}));});
  if(!$('cart-items'))return;
  const active=document.activeElement;const restore=active?.dataset.cartAction?{action:active.dataset.cartAction,id:active.dataset.cartId}:null;
  $('cart-items').replaceChildren(...summary.lines.map(line=>{
    const row=$('cart-item-template').content.firstElementChild.cloneNode(true);const product=line.product;
    const image=row.querySelector('img');image.src=product.image.src;image.alt=product.image.alt[language];
    row.querySelector('.cart-row-title').textContent=product.title[language];
    row.querySelector('.cart-row-details').textContent=product.details[language];
    row.querySelector('.cart-unit-price').textContent=money(product.price);
    row.querySelector('.cart-line-price').textContent=money(Number.isFinite(product.price)?product.price*line.quantity:null);
    for(const control of row.querySelectorAll('[data-cart-action]')){
      control.dataset.cartId=line.id;
      const action=control.dataset.cartAction;control.setAttribute('aria-label',t('cart'+action[0].toUpperCase()+action.slice(1),{name:product.title[language]}));
      if(action==='quantity')control.value=String(line.quantity);
      if(action==='decrease')control.disabled=line.quantity===1;
      if(action==='increase')control.disabled=line.quantity===20;
      if(action==='remove')control.textContent=t('removeFromCart');
    }
    return row;
  }));
  $('cart-empty').hidden=summary.lines.length>0;$('cart-layout').hidden=!summary.lines.length;
  text('cart-page-count',t('cartItemCount',{count:summary.count}));text('cart-subtotal',money(summary.subtotal));
  renderDates();
  $('checkout-button').textContent=t(storeConfig.presentationMode?'exampleCheckout':'cartCheckoutSoon');
  $('checkout-button').disabled=!storeConfig.presentationMode||!summary.lines.length||!Number.isFinite(summary.subtotal)||!cart.cityId||!cart.deliveryDate;
  if(restore){
    const controls=[...$('cart-items').querySelectorAll('[data-cart-action]')];
    const target=controls.find(el=>el.dataset.cartAction===restore.action&&el.dataset.cartId===restore.id&&!el.disabled)||controls.find(el=>el.dataset.cartAction==='quantity'&&el.dataset.cartId===restore.id)||controls.find(el=>el.dataset.cartAction==='remove')||$('cart-empty').querySelector('a');
    target?.focus({preventScroll:true});
  }
}
function renderCatalog() {
  if(!$('catalog-grid'))return;
  const query=($('market-search')?.value||'').trim().normalize('NFKC').toLocaleLowerCase();const producer=$('producer-filter')?.value||'';
  let count=0;
  document.querySelectorAll('#catalog-grid .product-card').forEach(card=>{
    const product=byId.get(card.dataset.productId);if(!product){card.hidden=true;return;}
    const maker=producers.find(item=>item.id===product.producerId);const category=categories.find(item=>item.id===product.category);
    const subtype=category?.subcategories.find(item=>item.id===product.subcategory);
    const searchable=[product.title.he,product.title.en,product.description.he,product.description.en,maker?.name.he,maker?.name.en,category?.he,category?.en,subtype?.he,subtype?.en].join(' ').normalize('NFKC').toLocaleLowerCase();
    const visible=(activeSubtype==='all'||product.subcategory===activeSubtype)&&(!producer||producer===product.producerId)&&(!query||searchable.includes(query));card.hidden=!visible;if(visible)count++;
  });
  text('product-count',t('productCount',{count}));if($('catalog-empty'))$('catalog-empty').hidden=count>0;
  text('category-results-title',document.body.dataset.page==='home'?t('featuredProducts'):pageCategory==='all'?t('categoryAllTitle'):categories.find(category=>category.id===pageCategory)?.[language]||'');
  document.querySelectorAll('[data-subcategory-filter]').forEach(button=>{const active=button.dataset.subcategoryFilter===activeSubtype;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
}
function renderCatalogControls() {
  const catalog=pageCategory==='all'?products:products.filter(product=>product.category===pageCategory);
  if($('producer-filter')){
    const selected=$('producer-filter').value;const all=document.createElement('option');all.value='';all.textContent=t('allProducers');
    $('producer-filter').replaceChildren(all,...producers.filter(maker=>catalog.some(product=>product.producerId===maker.id)).map(maker=>{const option=document.createElement('option');option.value=maker.id;option.textContent=maker.name[language];return option;}));$('producer-filter').value=selected;
  }
  if($('subcategory-filters')){
    const category=categories.find(item=>item.id===pageCategory);const subtypes=category?.subcategories.filter(subtype=>catalog.some(product=>product.subcategory===subtype.id))||[];
    $('subcategory-filters').replaceChildren(...[{id:'all',he:t('allCategoryProducts'),en:t('allCategoryProducts')},...subtypes].map(subtype=>{const button=document.createElement('button');button.type='button';button.dataset.subcategoryFilter=subtype.id;button.textContent=subtype[language];return button;}));
  }
  renderCatalog();
}
function renderModal() {
  const product=byId.get(selectedProduct);if(!product)return;
  const quantity=Number($('order-quantity').value);
  text('order-product-title',product.title[language]);text('order-product-description',product.description[language]);text('order-product-details',product.details[language]);
  $('order-image').src=product.image.src;$('order-image').alt=product.image.alt[language];$('order-image').hidden=false;
  text('order-total',money(Number.isFinite(product.price)?product.price*quantity:null));
  $('modal-add-button').disabled=!$('order-quantity').validity.valid||!Number.isInteger(quantity);
}
function renderHomeSchedule() {
  if(!$('friday-delivery-status'))return;
  const schedule=getDeliverySchedule(new Date(),storeConfig);text('friday-delivery-status',t('deliveryOn',{date:dateLabel(schedule.delivery)}));
  text('friday-cutoff-status',schedule.rolledOver?t('rolledOver',{date:dateLabel(schedule.delivery)}):t('cutoffOn',{date:dateLabel(schedule.cutoff),time:String(storeConfig.orderCutoffHour).padStart(2,'0')+':00'}));
}
function contactUrl() {
  if(/^\d{9,15}$/.test(storeConfig.whatsappNumber))return 'https://wa.me/'+storeConfig.whatsappNumber+'?text='+encodeURIComponent(t('contactText'));
  if(emailLink(storeConfig.contactEmail))return emailLink(storeConfig.contactEmail);
  return null;
}
function renderPolicy() {
  if(!activePolicy)return;text('policy-title',t(activePolicy+'Title'));
  $('policy-content').replaceChildren(...[1,2,3].map(index=>{const p=document.createElement('p');p.textContent=t(activePolicy+'Body'+index);return p;}));
  const url=contactUrl();if(url){const link=document.createElement('a');link.href=url;link.textContent=t('contact');$('policy-content').append(link);}
}
function renderLanguage() {
  document.documentElement.lang=language;document.documentElement.dir=language==='he'?'rtl':'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n);});
  document.querySelectorAll('[data-i18n-alt]').forEach(el=>{el.alt=t(el.dataset.i18nAlt);});
  document.querySelectorAll('[data-i18n-aria]').forEach(el=>{el.setAttribute('aria-label',t(el.dataset.i18nAria));});
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>{el.placeholder=t(el.dataset.i18nPlaceholder);});
  document.querySelectorAll('[data-brand]').forEach(el=>{el.textContent=language==='he'?storeConfig.brandHebrew:storeConfig.brand;});
  document.querySelectorAll('[data-product-text]').forEach(el=>{const product=byId.get(el.dataset.productId);if(product)el.textContent=product[el.dataset.productText][language];});
  document.querySelectorAll('[data-product-image]').forEach(el=>{const product=byId.get(el.dataset.productImage);if(product)el.alt=product.image.alt[language];});
  document.querySelectorAll('[data-product-aria]').forEach(el=>{const product=byId.get(el.dataset.productAria);if(product)el.setAttribute('aria-label',product.title[language]);});
  document.querySelectorAll('[data-price]').forEach(el=>{el.textContent=money(byId.get(el.dataset.price)?.price);});
  document.querySelectorAll('[data-add-to-cart]').forEach(el=>{const product=byId.get(el.dataset.addToCart);el.disabled=!product;if(product)el.setAttribute('aria-label',t('addNamedProduct',{name:product.title[language]}));});
  document.querySelectorAll('a[data-contact]').forEach(link=>{
    const href=emailLink(storeConfig.contactEmail,t(link.dataset.contact==='producer'?'contactProducerSubject':'contactCustomerSubject'));
    link.hidden=!href;if(href)link.href=href;
  });
  document.querySelectorAll('[data-contact-address]').forEach(link=>{
    const href=emailLink(storeConfig.contactEmail);link.hidden=!href;
    if(href){link.href=href;link.textContent=storeConfig.contactEmail;}
  });
  document.querySelectorAll('[data-contact-phone]').forEach(link=>{
    const href=phoneLink(storeConfig.contactPhone);link.hidden=!href;
    link.textContent=href?storeConfig.contactPhone:'';
    if(href)link.href=href;else link.removeAttribute('href');
  });
  document.querySelectorAll('[data-maker]').forEach(el=>{const maker=producers.find(item=>item.id===el.dataset.maker);if(maker)el.textContent=maker[el.dataset.makerField][language];});
  document.querySelectorAll('[data-producer-name]').forEach(el=>{const maker=producers.find(item=>item.id===el.dataset.producerName);if(maker)el.textContent=maker.name[language];});
  for(const [attribute,field] of [['categoryTitle',null],['categoryLabel',null],['categoryHeading',null],['categoryDescription','description']]){
    const selector='[data-'+attribute.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase())+']';
    document.querySelectorAll(selector).forEach(el=>{const category=categories.find(item=>item.id===el.dataset[attribute]);if(category)el.textContent=field?category.description?.[language]||t('categoryPageIntro'):category[language];});
  }
  document.querySelectorAll('[data-category-count]').forEach(el=>{el.textContent=t('productCount',{count:products.filter(product=>product.category===el.dataset.categoryCount).length});});
  document.querySelectorAll('.category-tile').forEach(link=>{const category=categories.find(item=>item.id===link.dataset.categoryLink);if(category)link.setAttribute('aria-label',t('openCategory',{name:category[language]}));});
  document.querySelectorAll('.sample-badge').forEach(el=>{el.hidden=!storeConfig.sampleMode;});
  const switcher=document.querySelector('.language-switch');switcher.textContent=language==='he'?'EN ↗':'עברית ↗';switcher.setAttribute('aria-label',t('switchLanguage'));
  const friday=products.some(product=>product.id==='friday-box');if($('friday-box-section'))$('friday-box-section').hidden=!friday;const fridayLink=document.querySelector('.hero-friday-link');if(fridayLink)fridayLink.hidden=!friday;
  if($('delivery-area-chips'))$('delivery-area-chips').replaceChildren(...storeConfig.deliveryAreas.map(area=>{const span=document.createElement('span');span.textContent=area[language];return span;}));
  if($('delivery-city')){const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent=t('cityPlaceholder');$('delivery-city').replaceChildren(placeholder,...storeConfig.deliveryCities.map(city=>{const option=document.createElement('option');option.value=city.id;option.textContent=city[language];return option;}));}
  document.querySelectorAll('.payment-buttons button').forEach(el=>{el.setAttribute('aria-label',t('paymentNotConnected',{provider:el.textContent}));});
  const title=document.body.dataset.page==='contact-review'?t('contactReviewTitle'):document.body.dataset.page==='partner'?t('partnerPageTitle'):document.body.dataset.page==='cart'?t('cartTitle'):document.body.dataset.page==='category'?(pageCategory==='all'?t('categoryAllTitle'):categories.find(item=>item.id===pageCategory)?.[language]):t('siteTitle');
  document.title=title+' — '+storeConfig.brandHebrew+' / SHORESH';
  renderCatalogControls();renderCart();renderModal();renderHomeSchedule();renderPolicy();contactDialog?.render();
}
document.querySelector('.language-switch').addEventListener('click',()=>{language=language==='he'?'en':'he';try{localStorage.setItem('shoresh-language',language);}catch{}renderLanguage();});
document.addEventListener('click',event=>{
  const add=event.target.closest('[data-add-to-cart]');if(add){addProduct(add.dataset.addToCart);return;}
  const order=event.target.closest('[data-order]');if(order&&byId.has(order.dataset.order)){selectedProduct=order.dataset.order;$('order-quantity').value='1';text('order-message',t('productCartHint'));renderModal();$('order-dialog').showModal();document.body.classList.add('dialog-open');}
});
$('order-quantity').addEventListener('input',renderModal);
$('order-form').addEventListener('submit',event=>{event.preventDefault();if(!selectedProduct||!$('order-quantity').validity.valid)return;if(addProduct(selectedProduct,Number($('order-quantity').value)))$('order-dialog').close();else text('order-message',t('cartQuantityLimit'));});
$('market-search')?.addEventListener('input',renderCatalog);$('producer-filter')?.addEventListener('change',renderCatalog);
$('subcategory-filters')?.addEventListener('click',event=>{const button=event.target.closest('[data-subcategory-filter]');if(button){activeSubtype=button.dataset.subcategoryFilter;renderCatalog();}});
$('clear-filters')?.addEventListener('click',()=>{activeSubtype='all';if($('market-search'))$('market-search').value='';if($('producer-filter'))$('producer-filter').value='';renderCatalog();});
$('cart-items')?.addEventListener('click',event=>{
  const button=event.target.closest('button[data-cart-action]');if(!button)return;const item=cart.items.find(item=>item.id===button.dataset.cartId);if(!item)return;
  const quantity=button.dataset.cartAction==='remove'?0:item.quantity+(button.dataset.cartAction==='increase'?1:-1);
  updateCart(updateCartItem(cart,item.id,quantity,products),t(quantity?'cartUpdated':'cartRemoved',{name:byId.get(item.id).title[language]}));
});
$('cart-items')?.addEventListener('change',event=>{const input=event.target.closest('[data-cart-action="quantity"]');if(!input)return;const quantity=Number(input.value);if(!input.validity.valid||!Number.isInteger(quantity)){feedback(t('cartQuantityLimit'));renderCart();return;}updateCart(updateCartItem(cart,input.dataset.cartId,quantity,products),t('cartUpdated'));});
$('delivery-city')?.addEventListener('change',()=>{updateCart({...cart,cityId:$('delivery-city').value,deliveryDate:''});text('cart-status','');});
$('delivery-date')?.addEventListener('change',()=>{updateCart({...cart,deliveryDate:$('delivery-date').value});text('cart-status','');});
$('cart-delivery-form')?.addEventListener('submit',event=>event.preventDefault());
$('checkout-button')?.addEventListener('click',()=>{
  if(!storeConfig.presentationMode)return;
  try {
    const order=exampleOrder(cart,products,storeConfig);
    $('example-order-lines').replaceChildren(...order.lines.map(line=>{
      const row=document.createElement('li');const name=document.createElement('span');const price=document.createElement('strong');
      name.textContent=line.quantity+' × '+line.product.title[language];price.textContent=money(line.product.price*line.quantity);row.append(name,price);return row;
    }));
    text('example-order-city',order.city[language]);text('example-order-date',dateLabel(order.delivery.date));
    text('example-order-subtotal',money(order.subtotal));text('example-order-fee',money(order.deliveryFee));text('example-order-total',money(order.total));
    $('example-order-dialog').showModal();document.body.classList.add('dialog-open');
  } catch {text('cart-status',t('exampleCheckoutRequired'));}
});
$('dismiss-cart-toast')?.addEventListener('click',()=>{$('cart-toast').hidden=true;clearTimeout(toastTimer);});
window.addEventListener('storage',event=>{if(event.key===CART_KEY){cart=readCart();reconcileDate();renderCart();}});
window.addEventListener('pageshow',event=>{if(event.persisted){cart=readCart();reconcileDate();renderCart();}});
document.querySelectorAll('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>button.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||!dialog.open)return;
    const elements=[...dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex]:not([tabindex="-1"])')].filter(el=>el.tabIndex>=0&&el.getClientRects().length&&!el.hidden);
    const first=elements[0],last=elements.at(-1);const outside=!dialog.contains(document.activeElement);
    if(!first){event.preventDefault();dialog.focus();return;}
    if(event.shiftKey&&(document.activeElement===first||outside)){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(document.activeElement===last||outside)){event.preventDefault();first.focus();}
  });
  dialog.addEventListener('close',()=>document.body.classList.toggle('dialog-open',Boolean(document.querySelector('dialog[open]'))));
  dialog.addEventListener('click',event=>{const bounds=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom))dialog.close();});
});
document.querySelectorAll('[data-policy]').forEach(button=>button.addEventListener('click',()=>{activePolicy=button.dataset.policy;renderPolicy();$('policy-dialog').showModal();document.body.classList.add('dialog-open');}));
const toggle=document.querySelector('.mobile-menu-toggle'),menu=$('mobile-menu');
function closeMenu(){menu.hidden=true;toggle.setAttribute('aria-expanded','false');}
toggle.addEventListener('click',()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden));});
menu.querySelectorAll('a').forEach(link=>link.addEventListener('click',closeMenu));document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenu();});
function refresh(){renderHomeSchedule();if(reconcileDate()){saveCart();renderCart();text('cart-status',t('cartDateChanged'));}else if($('cart-items'))renderDates();}
const contactDialog=initContactDialog({t});
if($('contact-review-status')) {
  fetch(new URL('./api/contact',document.baseURI),{credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(8000)})
    .then(response=>response.ok?response.json():{enabled:false}).catch(()=>({enabled:false})).then(result=>{
      const status=$('contact-review-status');status.dataset.i18n=result.enabled===true?'contactReviewConfigured':'contactReviewUnavailable';status.textContent=t(status.dataset.i18n);
    });
}
text('year',new Date().getFullYear());if(reconcileDate())saveCart();renderLanguage();setInterval(refresh,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
