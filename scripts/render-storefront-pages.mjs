import { mkdir,readFile,writeFile,rm } from 'node:fs/promises';
import { categories,categoryPath } from '../market.js';
import { normalizeCatalog } from '../catalog-model.js';
import { storeConfig } from '../config.js';
import { hebrew } from '../translations.js';
import { escapeHtml,renderProductCard } from './render-catalog.mjs';
const root = new URL('../',import.meta.url);
const e = escapeHtml;
const label = key => e(hebrew[key]);
let products=[];
function nav(current) {return '<nav class="category-page-nav" aria-label="'+label('catalogFilters')+'" data-i18n-aria="catalogFilters">'+categories.filter(category=>category.id==='all'||products.some(product=>product.category===category.id)).map(category=>'<a href="'+categoryPath(category.id)+'"'+(category.id===current?' aria-current="page"':'')+' data-category-label="'+category.id+'">'+e(category.he)+'</a>').join('')+'</nav>';}
function catalogMain(category) {
  const items=category.id==='all'?products:products.filter(product=>product.category===category.id);
  const image=category.image||'./assets/harvest-box.webp';
  return '<main id="main" class="category-page"><section class="category-hero"><div><nav class="breadcrumbs" aria-label="'+label('breadcrumbs')+'" data-i18n-aria="breadcrumbs"><a href="./" data-i18n="home">'+label('home')+'</a><span aria-hidden="true">/</span><span data-category-label="'+category.id+'">'+e(category.he)+'</span></nav><p class="eyebrow" data-i18n="boxesEyebrow">'+label('boxesEyebrow')+'</p><h1 data-category-heading="'+category.id+'">'+e(category.he)+'</h1><p class="category-page-description" data-category-description="'+category.id+'">'+e(category.description?.he||hebrew.categoryPageIntro)+'</p></div><img src="'+image+'" width="840" height="700" alt=""></section>'+nav(category.id)
    +'<section class="category-catalog" aria-label="'+label('categoryProducts')+'" data-i18n-aria="categoryProducts"><div class="market-search-row"><div class="market-search"><label class="sr-only" for="market-search" data-i18n="searchProducts">'+label('searchProducts')+'</label><input id="market-search" type="search" placeholder="'+label('searchPlaceholder')+'" data-i18n-placeholder="searchPlaceholder"></div><div class="maker-filter"><label class="sr-only" for="producer-filter" data-i18n="producerFilter">'+label('producerFilter')+'</label><select id="producer-filter"><option value="">'+label('allProducers')+'</option></select></div></div><div id="subcategory-filters" class="subcategory-filters" role="group" aria-label="'+label('subcategoryFilter')+'" data-i18n-aria="subcategoryFilter"></div><div class="market-results-heading"><div><h2 id="category-results-title">'+e(category.he)+'</h2><p id="product-count" class="product-count" role="status" aria-live="polite">'+items.length+' מוצרים</p></div><a class="text-link" href="./#category-overview" data-i18n="chooseAnotherCategory">'+label('chooseAnotherCategory')+'</a></div><div class="shop-grid" id="catalog-grid">'+items.map(renderProductCard).join('\n')+'</div><div id="catalog-empty" class="catalog-empty" hidden><p data-i18n="noProducts">'+label('noProducts')+'</p><button class="text-link" id="clear-filters" data-i18n="clearFilters">'+label('clearFilters')+'</button></div></section></main>';
}
function cartMain() {
  const options='<option value="">'+label('cityPlaceholder')+'</option>'+storeConfig.deliveryCities.map(city=>'<option value="'+city.id+'">'+e(city.he)+'</option>').join('');
  return '<main id="main" class="cart-page"><nav class="breadcrumbs" aria-label="'+label('breadcrumbs')+'" data-i18n-aria="breadcrumbs"><a href="./" data-i18n="home">'+label('home')+'</a><span aria-hidden="true">/</span><span data-i18n="cartTitle">'+label('cartTitle')+'</span></nav><div class="cart-page-heading"><div><p class="eyebrow" data-i18n="cartEyebrow">'+label('cartEyebrow')+'</p><h1 data-i18n="cartTitle">'+label('cartTitle')+'</h1><p id="cart-page-count" class="product-count"></p></div><a class="text-link" href="./#category-overview" data-i18n="continueShopping">'+label('continueShopping')+'</a></div><div id="cart-empty" class="cart-empty"><h2 data-i18n="cartEmptyTitle">'+label('cartEmptyTitle')+'</h2><p data-i18n="cartEmptyText">'+label('cartEmptyText')+'</p><a class="button button-green" href="./#category-overview" data-i18n="continueShopping">'+label('continueShopping')+'</a></div><div id="cart-layout" class="cart-layout" hidden><section class="cart-list" aria-label="'+label('cartItems')+'" data-i18n-aria="cartItems"><div id="cart-items"></div><p id="cart-status" class="field-note" role="status" aria-live="polite"></p></section><aside class="cart-summary" aria-labelledby="cart-summary-title"><h2 id="cart-summary-title" data-i18n="cartSummary">'+label('cartSummary')+'</h2><form id="cart-delivery-form"><label class="field-label" for="delivery-city" data-i18n="deliveryCity">'+label('deliveryCity')+'</label><select id="delivery-city">'+options+'</select><label class="field-label" for="delivery-date" data-i18n="deliveryDate">'+label('deliveryDate')+'</label><select id="delivery-date" disabled><option value="">'+label('chooseCityFirst')+'</option></select><p id="cart-friday-note" class="field-note" hidden></p><p class="field-note" data-i18n="deliveryPreviewNote">'+label('deliveryPreviewNote')+'</p><div class="order-summary"><div><span data-i18n="cartProductsSubtotal">'+label('cartProductsSubtotal')+'</span><strong id="cart-subtotal"></strong></div><p id="cart-delivery" class="field-note"></p><p class="field-note" data-i18n="deliveryPriceNote">'+label('deliveryPriceNote')+'</p></div><button type="submit" id="checkout-button" class="button button-green" disabled data-i18n="cartCheckoutSoon">'+label('cartCheckoutSoon')+'</button><p class="checkout-note" data-i18n="cartPaymentInactive">'+label('cartPaymentInactive')+'</p><div class="payment-preview"><p data-i18n="paymentsLabel">'+label('paymentsLabel')+'</p><div class="payment-buttons"><button type="button" disabled>stripe</button><button type="button" disabled>PayPal</button><button type="button" disabled>bit</button></div></div></form></aside></div><template id="cart-item-template"><article class="cart-row"><img width="140" height="140" alt=""><div class="cart-row-copy"><h2 class="cart-row-title"></h2><p class="cart-row-details"></p><p class="cart-unit-price"></p><button type="button" class="cart-remove" data-cart-action="remove"></button></div><div class="cart-row-controls"><div class="quantity-control"><button type="button" data-cart-action="decrease">−</button><input type="number" min="1" max="20" step="1" inputmode="numeric" data-cart-action="quantity"><button type="button" data-cart-action="increase">+</button></div><strong class="cart-line-price"></strong></div></article></template></main>';
}
function partnerList(keys) {
  return '<ul class="partner-points">' + keys.map(key => '<li data-i18n="' + key + '">' + label(key) + '</li>').join('') + '</ul>';
}
function partnerFaq() {
  return [1, 2, 3, 4, 5, 6].map(n => '<details><summary data-i18n="partnerFaq' + n + 'Q">' + label('partnerFaq' + n + 'Q') + '</summary><p data-i18n="partnerFaq' + n + 'A">' + label('partnerFaq' + n + 'A') + '</p></details>').join('');
}
function partnerWhatsappDigits() {
  // Prefer an explicitly configured WhatsApp number; otherwise derive from the public contact phone.
  // Deriving here does NOT change the policy/customer contactUrl() helper, which is left untouched.
  if (/^\d{9,15}$/.test(storeConfig.whatsappNumber)) return storeConfig.whatsappNumber;
  const digits = (storeConfig.contactPhone || '').replace(/\D/g, '');
  return /^\d{9,15}$/.test(digits) ? digits : null;
}
function partnerMain() {
  const waText = encodeURIComponent(hebrew.growWhatsappText);
  const digits = partnerWhatsappDigits();
  const waLink = digits ? 'https://wa.me/' + digits + '?text=' + waText : null;
  const apply = '<details class="joining-dropdown" data-joining-dropdown><summary class="button button-green" data-contact="producer" aria-controls="contact-panel"><span data-i18n="partnerApplyCta">' + label('partnerApplyCta') + '</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></summary><div data-joining-slot></div></details>';
  const whats = waLink ? '<a class="button button-orange" href="' + e(waLink) + '" target="_blank" rel="noopener"><span data-i18n="growWhatsappCta">' + label('growWhatsappCta') + '</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>' : '';
  return '<main id="main" class="partner-page">'
    + '<section class="partner-hero section-space"><nav class="breadcrumbs" aria-label="' + label('breadcrumbs') + '" data-i18n-aria="breadcrumbs"><a href="./" data-i18n="home">' + label('home') + '</a><span aria-hidden="true">/</span><span data-i18n="partnerPageTitle">' + label('partnerPageTitle') + '</span></nav>'
    + '<p class="eyebrow" data-i18n="partnerEyebrow">' + label('partnerEyebrow') + '</p>'
    + '<h1><span data-i18n="growTitle1">' + label('growTitle1') + '</span> <em data-i18n="growTitle2">' + label('growTitle2') + '</em></h1>'
    + '<p class="partner-lede" data-i18n="partnerHeroSupport">' + label('partnerHeroSupport') + '</p>'
    + '<div class="partner-cta-row">' + apply + whats + '</div></section>'
    + '<section class="partner-audiences section-space"><article class="partner-audience"><p class="eyebrow" data-i18n="partnerFarmersAudience">' + label('partnerFarmersAudience') + '</p><h2 data-i18n="partnerFarmersTitle">' + label('partnerFarmersTitle') + '</h2>' + partnerList(['partnerFarmersPoint1', 'partnerFarmersPoint2', 'partnerFarmersPoint3', 'partnerFarmersPoint4', 'partnerFarmersPoint5']) + '</article>'
    + '<article class="partner-audience"><p class="eyebrow" data-i18n="partnerStoresAudience">' + label('partnerStoresAudience') + '</p><h2 data-i18n="partnerStoresTitle">' + label('partnerStoresTitle') + '</h2>' + partnerList(['partnerStoresPoint1', 'partnerStoresPoint2', 'partnerStoresPoint3', 'partnerStoresPoint4', 'partnerStoresPoint5']) + '</article></section>'
    + '<section class="partner-why section-space"><h2 data-i18n="partnerWhyTitle">' + label('partnerWhyTitle') + '</h2><div class="partner-why-grid">'
    + [1, 2, 3, 4].map(n => '<article><span aria-hidden="true">0' + n + '</span><h3 data-i18n="partnerWhy' + n + '">' + label('partnerWhy' + n) + '</h3><p data-i18n="partnerWhy' + n + 'Text">' + label('partnerWhy' + n + 'Text') + '</p></article>').join('') + '</div></section>'
    + '<section class="partner-stages section-space"><h2 data-i18n="partnerStagesTitle">' + label('partnerStagesTitle') + '</h2><div class="partner-stage-groups">'
    + '<div class="partner-stage partner-stage-now"><h3 data-i18n="partnerAvailableTitle">' + label('partnerAvailableTitle') + '</h3>' + partnerList(['partnerAvailable1', 'partnerAvailable2', 'partnerAvailable3', 'partnerAvailable4', 'partnerAvailable5']) + '</div>'
    + '<div class="partner-stage partner-stage-before"><h3 data-i18n="partnerBeforeTitle">' + label('partnerBeforeTitle') + '</h3>' + partnerList(['partnerBefore1', 'partnerBefore2', 'partnerBefore3', 'partnerBefore4', 'partnerBefore5']) + '</div></div>'
    + '<p class="partner-stage-note" data-i18n="partnerStagesNote">' + label('partnerStagesNote') + '</p></section>'
    + '<section class="partner-founding section-space"><h2 data-i18n="partnerFoundingTitle">' + label('partnerFoundingTitle') + '</h2><p class="partner-lede" data-i18n="partnerFoundingText">' + label('partnerFoundingText') + '</p>' + partnerList(['partnerFounding1', 'partnerFounding2', 'partnerFounding3', 'partnerFounding4']) + '</section>'
    + '<section class="partner-faq section-space" id="partner-faq"><h2 data-i18n="partnerFaqTitle">' + label('partnerFaqTitle') + '</h2><div class="faq-list">' + partnerFaq() + '</div></section>'
    + '<section class="partner-apply section-space"><h2 data-i18n="partnerApplyCta">' + label('partnerApplyCta') + '</h2>' + apply + whats + '</section>'
    + '</main>';
}

export function renderContactReview(source, main) {
  const options=source.match(/<section class="contact-section" id="contact"[\s\S]*?<\/section>/)?.[0];
  if(!options||!main.includes('<!-- CONTACT_OPTIONS -->'))throw new Error('Missing contact review template');
  return source.replace(/<main id="main">[\s\S]*?<\/main>/,()=>main.replace('<!-- CONTACT_OPTIONS -->',options))
    .replace('<body data-page="home">','<body data-page="contact-review">')
    .replace('<head>','<head>\n<base href="../">\n<meta name="robots" content="noindex,nofollow">')
    .replace(/<title>[\s\S]*?<\/title>/,'<title>'+label('contactReviewTitle')+' — שורש / SHORESH</title>')
    .replace(/<meta name="description"[^>]*>/,'<meta name="description" content="'+label('contactReviewIntro')+'">')
    .replace(/<meta property="og:title"[^>]*>/,'<meta property="og:title" content="'+label('contactReviewTitle')+'">')
    .replace('href="#main"','href="./contact-review/#main"')
    .replace(/href="#(boxes|producers|how-it-works|delivery|faq)"/g,'href="./#$1"');
}
export async function writeStorefrontPages() {
  const preview=process.env.CF_PAGES_BRANCH&&process.env.CF_PAGES_BRANCH!=='main';
  const noindex=storeConfig.presentationMode||preview;
  products=normalizeCatalog(JSON.parse(await readFile(new URL('content/products.json',root),'utf8'))).products.filter(product=>product.published);
  const source=await readFile(new URL('index.html',root),'utf8');
  const generated=new URL('generated/',root);await rm(generated,{recursive:true,force:true});await mkdir(generated,{recursive:true});
  for(const category of categories) {
    const path=category.id==='all'?'shop/':'categories/'+category.slug+'/';
    const base=category.id==='all'?'../':'../../';
    let html=source.replace(/<main id="main">[\s\S]*?<\/main>/,()=>catalogMain(category));
    html=html.replace('<body data-page="home">','<body data-page="category" data-category="'+category.id+'">');
    html=html.replace('<head>','<head>\n  <base href="'+base+'">');
    html=html.replace(/<title>[\s\S]*?<\/title>/,'<title>'+e(category.he)+' — שורש / SHORESH</title>');
    html=html.replace('href="#main"','href="./'+path+'#main"');
    const canonical=storeConfig.publicOrigin+'/'+path;
    html=html.replace(/<meta name="description"[^>]*>/,'<meta name="description" content="'+e(category.he+' — השוק המקומי של שורש. '+(category.description?.he||hebrew.categoryPageIntro))+'">');
    html=html.replace(/<meta property="og:title"[^>]*>/,'<meta property="og:title" content="'+e(category.he+' — שורש / SHORESH')+'">');
    html=html.replace('</head>',(noindex?'<meta name="robots" content="noindex,nofollow">':'<link rel="canonical" href="'+canonical+'">\n<meta property="og:url" content="'+canonical+'">')+'\n</head>');
    const folder=new URL(path,generated);await mkdir(folder,{recursive:true});await writeFile(new URL('index.html',folder),html);
  }
  let cart=source.replace(/<main id="main">[\s\S]*?<\/main>/,()=>cartMain());
  if(storeConfig.presentationMode){
    cart=cart.replace(/<div class="payment-preview">[\s\S]*?<\/div><\/div>/,'');
    cart=cart.replace('data-i18n="cartCheckoutSoon"','data-i18n="exampleCheckout"');
  }
  cart=cart.replace('<body data-page="home">','<body data-page="cart">').replace('<head>','<head>\n<base href="../">\n<meta name="robots" content="noindex,follow">').replace('href="#main"','href="./cart/#main"').replace(/<title>[\s\S]*?<\/title>/,'<title>'+label('cartTitle')+' — שורש / SHORESH</title>');
  const folder=new URL('cart/',generated);await mkdir(folder,{recursive:true});await writeFile(new URL('index.html',folder),cart);
  // Dedicated partner landing page (for producers & farmers). Same noindex gate as category pages.
  let partner=source.replace(/<main id="main">[\s\S]*?<\/main>/,()=>partnerMain());
  partner=partner.replace('<body data-page="home">','<body data-page="partner">');
  partner=partner.replace('<head>','<head>\n<base href="../">');
  partner=partner.replace(/<title>[\s\S]*?<\/title>/,'<title>'+label('partnerPageTitle')+' — שורש / SHORESH</title>');
  partner=partner.replace('href="#main"','href="./for-producers/#main"');
  const partnerCanonical=storeConfig.publicOrigin+'/for-producers/';
  partner=partner.replace(/<meta name="description"[^>]*>/,'<meta name="description" content="'+e(hebrew.partnerHeroSupport)+'">');
  partner=partner.replace(/<meta property="og:title"[^>]*>/,'<meta property="og:title" content="'+e(hebrew.partnerPageTitle+' — שורש / SHORESH')+'">');
  partner=partner.replace('</head>',(noindex?'<meta name="robots" content="noindex,nofollow">':'<link rel="canonical" href="'+partnerCanonical+'">\n<meta property="og:url" content="'+partnerCanonical+'">')+'\n</head>');
  partner=partner.replace(/href="#(boxes|producers|how-it-works|delivery|faq|grow-with-us|contact)"/g,'href="./#$1"');
  const partnerFolder=new URL('for-producers/',generated);await mkdir(partnerFolder,{recursive:true});await writeFile(new URL('index.html',partnerFolder),partner);
  if(preview) {
    const review=renderContactReview(source,await readFile(new URL('contact-review.html',root),'utf8'));
    const folder=new URL('contact-review/',generated);await mkdir(folder,{recursive:true});await writeFile(new URL('index.html',folder),review);
  }
}
