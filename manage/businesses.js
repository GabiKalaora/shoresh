import { businessCategories, draftImageChoices, businessIdPattern, draftIdPattern,
  normalizeBusinessProfile, normalizeProductDraft, publicationIssues, publicBusiness } from '../business-model.js';
import { joiningProductTypes } from '../contact-model.js';

const copy = {
  heading: ['עסקים ומוצרים, לפני המדף.', 'Businesses & products, before the shelf.'],
  private: ['פרטי · נתונים בדיוניים לפיתוח בלבד', 'PRIVATE / FICTIONAL DEVELOPMENT DATA'],
  notice: ['פרופילים וטיוטות נשמרים במאגר הפרטי בלבד. אין פרסום אוטומטי, תשלום, העלאת תמונות או שליחת הודעות.', 'Profiles and drafts save only to the private store. No automatic publication, payments, uploads or messages.'],
  refresh: ['רענון עסקים וטיוטות', 'Refresh businesses & drafts'],
  empty: ['בחרו בקשה מאושרת או בשלב מוצרים כדי ליצור עסק פרטי.', 'Choose an Approved or Products request to create a private business.'],
  choose: ['בחרו עסק לעבודה פרטית.', 'Choose a business to work privately.'],
  profile: ['פרופיל עסק בדיוני', 'Fictional business profile'], product: ['טיוטת מוצר פרטית', 'Private product draft'],
  name: ['שם העסק', 'Business name'], location: ['מיקום', 'Location'], type: ['סוג העסק', 'Business type'],
  description: ['תיאור', 'Description'], category: ['קטגוריה', 'Category'], subcategory: ['תת־קטגוריה · רשות', 'Subcategory / optional'],
  title: ['שם המוצר', 'Product title'], label: ['תווית', 'Label'], details: ['גודל ופרטים', 'Size & details'], alt: ['תיאור התמונה', 'Image description'],
  saveProfile: ['שמירת פרופיל פרטי', 'Save private profile'], saveDraft: ['שמירת טיוטה פרטית', 'Save private draft'],
  newDraft: ['טיוטה בדיונית חדשה', 'New fictional draft'], price: ['מחיר בש״ח · ריק = טרם נקבע', 'Price in ILS / empty = not set'],
  fulfillment: ['מועד אספקה', 'Fulfillment'], standard: ['רגיל', 'Standard'], friday: ['יום שישי', 'Friday'],
  image: ['תמונה מייצגת מהקטלוג המורשה', 'Representative licensed catalog image'], noImage: ['ללא תמונה', 'No image'],
  imageNotice: ['תמונה מייצגת בלבד, לא צילום של היצרן בפועל. רק תמונות ציבוריות מורשות מהקטלוג; אין העלאות.', 'Representative only, not an actual producer photo. Only licensed public catalog images; no uploads.'],
  rights: ['אישרתי זכויות לתוכן ולתמונה המייצגת', 'I confirm rights to the content and representative image'],
  hePreview: ['תצוגה מקדימה בעברית', 'Preview in Hebrew'], enPreview: ['תצוגה מקדימה באנגלית', 'Preview in English'],
  close: ['סגירת תצוגה מקדימה', 'Close preview'], previewNotice: ['בדיוני · טיוטה פרטית · לא פורסם בחנות', 'FICTIONAL / PRIVATE DRAFT / NOT LIVE IN THE STORE'],
  previewHelp: ['התצוגה משתמשת בעריכה הנוכחית בלבד, ללא שמירה, שליחה או פרסום. תרגומים חסרים אינם מוחלפים.', 'Preview uses current edits only, without saving, sending or publishing. Missing translations are not replaced.'],
  missing: ['חסרה תרגום או דרישה לפרסום:', 'Missing translation or publication requirement:'],
  blocked: ['הפרסום חסום בסביבת סקירה זו. אפשר לשמור טיוטות פרטיות ולהציג תצוגה מקדימה בלבד.', 'Publication is blocked in review. Private saves and local previews remain available.'],
  publicationHelp: ['פרסום הוא פעולה נפרדת ומפורשת, רק אחרי שמירה והשלמת הדרישות. עדכון GitHub אינו אישור שהאתר נבנה או נפרס.', 'Publication is a separate explicit action, after saving and completing requirements. A GitHub commit does not mean the site has built or deployed.'],
  publish: ['פרסום מפורש לאחר אישור', 'Explicitly publish after confirmation'], resolve: ['בירור פרסום לא ודאי', 'Resolve uncertain publication'],
  confirmPublish: ['לפרסם במפורש את הפרופיל והמוצר הבדיוניים השמורים ב־GitHub? האתר ידרוש בנייה נפרדת. אין שליחת הודעות.', 'Explicitly publish this saved fictional profile and product to GitHub? The site still requires a separate build. No messages are sent.'],
  confirmResolve: ['לבדוק במפורש את תוצאת ניסיון הפרסום? אין פרסום חוזר אוטומטי.', 'Explicitly check the publication attempt outcome? There is no automatic retry publication.'],
  draft: ['טיוטה פרטית', 'Private draft'], publishing: ['פרסום בבירור · העריכה חסומה', 'Publication pending / editing blocked'],
  uncertain: ['תוצאת הפרסום אינה ודאית · העריכה חסומה', 'Publication uncertain / editing blocked'],
  published: ['נשמר עותק ב־GitHub · לא אישור פריסה', 'Copy recorded in GitHub / deployment not confirmed'],
  commit: ['צפייה בעדכון GitHub', 'View GitHub commit'], saved: ['נשמר במאגר הפרטי בלבד. לא נשלחה הודעה ולא פורסם דבר.', 'Saved only in the private store. No message or publication.'],
  loading: ['טוענים נתונים פרטיים…', 'Loading private data...'], saving: ['שומרים באופן פרטי…', 'Saving privately...'],
  publicationWorking: ['בודקים את פעולת הפרסום המפורשת…', 'Checking the explicit publication action...'],
  discard: ['יש עריכות פרטיות שלא נשמרו. לוותר עליהן ולהמשיך?', 'There are unsaved private edits. Discard them and continue?'],
  conflict: ['הנתונים השתנו. העריכות נשמרות בטופס; חובה לרענן לפני כתיבה נוספת.', 'Data changed elsewhere. Edits remain in the form; refresh before another write.'],
  invalid: ['העדכון אינו תקין. בדקו את השדות; הטופס לא נמחק.', 'The update is invalid. Check the fields; your form was not cleared.'],
  unavailable: ['השירות הפרטי אינו זמין כעת. נסו שוב מאוחר יותר; העריכות לא נמחקו.', 'The private service is unavailable. Try later; your edits were not cleared.'],
  notApproved: ['הבקשה אינה מאושרת לעבודה במוצרים. רעננו לפני המשך עבודה.', 'The request is not approved for product work. Refresh before continuing.'],
  fictionalName: ['עסק לדוגמה בדיוני', 'Fictional example business'], fictionalLocation: ['אזור לדוגמה', 'Example area'],
  fictionalType: ['יצרן בדיוני לפיתוח', 'Fictional development producer'], fictionalDescription: ['תוכן בדיוני לפיתוח ותצוגה מקדימה בלבד.', 'Fictional content for development and preview only.'],
  fictionalTitle: ['מוצר לדוגמה בדיוני', 'Fictional example product'], pricePending: ['מחיר טרם נקבע', 'Price not set'],
};
const $ = id => document.getElementById(id);
function node(tag, text = '', className = '') {
  const value = document.createElement(tag); value.textContent = text;
  if (className) value.className = className;
  return value;
}
const validVersion = value => Number.isInteger(value) && value > 0;
const validBusiness = value => value && businessIdPattern.test(value.id) && validVersion(value.version) && value.profile;
const validDraft = (value, id) => value && draftIdPattern.test(value.id) && value.businessId === id && validVersion(value.version)
  && value.product && ['draft', 'publishing', 'published', 'uncertain'].includes(value.publicationState);
const invalid = () => Object.assign(new Error('private_data_invalid'), { code: 'unavailable' });

export function initBusinesses({ api, language, connected, onChange }) {
  const root = $('businesses-view');
  const t = key => copy[key]?.[language() === 'he' ? 0 : 1] || copy.unavailable[language() === 'he' ? 0 : 1];
  const state = { rows: [], business: null, drafts: [], draft: null, editing: false, loaded: false,
    enabled: false, busy: false, conflict: false, message: '', issues: [], profileBaseline: '', draftBaseline: '' };
  let generation = 0;
  function text(tag, key, className = '') {
    const value = node(tag, t(key), className); value.dataset.businessText = key; return value;
  }
  function button(id, key, action, primary = false) {
    const value = text('button', key, primary ? 'primary-button' : 'secondary-button');
    value.id = id; value.type = 'button'; value.addEventListener('click', action); return value;
  }
  function field(parent, id, key, { area = false, max = 120, lang, select, type = 'text' } = {}) {
    const group = node('div', '', 'business-field');
    const label = text('label', key); label.htmlFor = id;
    if (lang) label.append(node('span', lang === 'he' ? ' / עברית' : ' / English'));
    const input = node(select ? 'select' : area ? 'textarea' : 'input'); input.id = id;
    if (select) for (const choice of select) {
      const option = node('option'); option.value = choice; input.append(option);
    }
    else { input.maxLength = max; if (area) input.rows = 3; else input.type = type; }
    if (lang) { input.lang = lang; input.dir = lang === 'he' ? 'rtl' : 'ltr'; }
    input.autocomplete = 'off';
    input.addEventListener('input', () => { state.issues = []; render(); });
    input.addEventListener('change', () => { state.issues = []; render(); });
    group.append(label, input); parent.append(group); return input;
  }
  function pairs(parent, prefix, fields) {
    const grid = node('div', '', 'business-pairs');
    for (const [key, max] of fields) for (const lang of ['he', 'en']) field(grid, `${prefix}-${key}-${lang}`, key,
      { max, lang, area: key === 'description' });
    parent.append(grid);
  }
  const top = node('div', '', 'catalog-heading');
  const heading = node('div'); heading.append(text('p', 'private', 'eyebrow'), text('h2', 'heading'));
  top.append(heading, button('business-refresh', 'refresh', () => { if (mayLeave()) load(true); }));
  root.append(top, text('p', 'notice', 'catalog-notice'));
  const status = node('p', '', 'status'); status.id = 'business-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); root.append(status);
  const workspace = node('div', '', 'business-workspace');
  const sidebar = node('aside', '', 'request-sidebar'); sidebar.setAttribute('aria-label', t('heading'));
  const list = node('div', '', 'business-list'); list.id = 'business-list'; sidebar.append(list);
  const panel = node('section', '', 'detail-panel business-panel');
  const empty = text('p', 'choose', 'empty-list'); empty.id = 'business-empty'; panel.append(empty);
  const editor = node('div'); editor.id = 'business-editor'; editor.hidden = true;
  const profileForm = node('form'); profileForm.id = 'business-profile-form'; profileForm.autocomplete = 'off';
  const profileFields = node('fieldset'); profileFields.id = 'business-profile-fields'; profileFields.append(text('legend', 'profile'));
  pairs(profileFields, 'business', [['name', 120], ['location', 120], ['type', 120], ['description', 1600]]);
  field(profileFields, 'business-category', 'category', { select: businessCategories });
  const profileSave = button('business-save-profile', 'saveProfile', () => {}, true); profileSave.type = 'submit';
  profileFields.append(profileSave); profileForm.append(profileFields);
  profileForm.addEventListener('submit', event => { event.preventDefault(); saveProfile(); }); editor.append(profileForm);
  const draftTop = node('div', '', 'business-draft-top');
  draftTop.append(text('h3', 'product'), button('business-new-draft', 'newDraft', newDraft));
  editor.append(draftTop);
  const draftList = node('div', '', 'business-draft-list'); draftList.id = 'business-draft-list'; editor.append(draftList);
  const draftForm = node('form'); draftForm.id = 'business-draft-form'; draftForm.autocomplete = 'off';
  const draftFields = node('fieldset'); draftFields.id = 'business-draft-fields';
  pairs(draftFields, 'draft', [['title', 120], ['description', 1600], ['label', 160], ['details', 200], ['alt', 240]]);
  const productGrid = node('div', '', 'business-pairs');
  field(productGrid, 'draft-category', 'category', { select: businessCategories });
  field(productGrid, 'draft-subcategory', 'subcategory', { max: 64 });
  const price = field(productGrid, 'draft-price', 'price', { type: 'number' }); price.min = '0.01'; price.max = '100000'; price.step = '0.01';
  field(productGrid, 'draft-fulfillment', 'fulfillment', { select: ['standard', 'friday'] });
  draftFields.append(productGrid);
  field(draftFields, 'draft-image', 'image', { select: ['', ...draftImageChoices] });
  draftFields.append(text('p', 'imageNotice', 'fine-print'));
  const rightsLabel = text('label', 'rights', 'business-rights'); const rights = node('input'); rights.id = 'draft-rights'; rights.type = 'checkbox';
  rights.addEventListener('change', () => { state.issues = []; render(); }); rightsLabel.prepend(rights); draftFields.append(rightsLabel);
  const draftSave = button('business-save-draft', 'saveDraft', () => {}, true); draftSave.type = 'submit'; draftFields.append(draftSave);
  draftForm.append(draftFields); draftForm.addEventListener('submit', event => { event.preventDefault(); saveDraft(); }); editor.append(draftForm);
  const actions = node('div', '', 'save-row'); actions.append(button('business-preview-he', 'hePreview', () => preview('he')),
    button('business-preview-en', 'enPreview', () => preview('en'))); editor.append(actions, text('p', 'previewHelp', 'fine-print'));
  const issues = node('ul', '', 'business-issues'); issues.id = 'business-issues'; editor.append(issues);
  const publication = node('section', '', 'business-publication');
  const publicationNotice = node('p', '', 'catalog-notice'); publicationNotice.id = 'business-publication-notice';
  const publicationState = node('p', '', 'stage-badge'); publicationState.id = 'business-publication-state';
  const commit = node('div'); commit.id = 'business-commit';
  publication.append(publicationNotice, publicationState, commit, button('business-publish', 'publish', () => publish('publish'), true),
    button('business-resolve', 'resolve', () => publish('resolve'))); editor.append(publication); panel.append(editor);
  workspace.append(sidebar, panel); root.append(workspace);
  const dialog = node('dialog', '', 'business-preview'); dialog.id = 'business-preview'; dialog.setAttribute('aria-labelledby', 'business-preview-title');
  const previewTitle = node('h2'); previewTitle.id = 'business-preview-title';
  const previewContent = node('div'); previewContent.id = 'business-preview-content';
  dialog.append(button('business-preview-close', 'close', () => dialog.close()), previewTitle, previewContent); root.append(dialog);
  dialog.addEventListener('close', () => { previewTitle.textContent = ''; previewContent.replaceChildren(); });

  function profile() {
    return { ...Object.fromEntries(['name', 'location', 'type', 'description'].map(key => [key,
      Object.fromEntries(['he', 'en'].map(lang => [lang, $(`business-${key}-${lang}`).value]))])), category: $('business-category').value, fictional: true };
  }
  function product() {
    return { id: state.draft?.id || '', producerId: state.business?.id || '', published: false,
      paymentUrl: '', provider: 'PayPal', category: $('draft-category').value,
      group: $('draft-category').value === 'boxes' ? 'boxes' : 'pantry', subcategory: $('draft-subcategory').value,
      fulfillment: $('draft-fulfillment').value, price: $('draft-price').value === '' ? null : Number($('draft-price').value),
      ...Object.fromEntries(['title', 'description', 'label', 'details'].map(key => [key,
        Object.fromEntries(['he', 'en'].map(lang => [lang, $(`draft-${key}-${lang}`).value]))])),
      image: { src: draftImageChoices.includes($('draft-image').value) ? $('draft-image').value : '',
        alt: Object.fromEntries(['he', 'en'].map(lang => [lang, $(`draft-alt-${lang}`).value])) } };
  }
  const draftSnapshot = () => JSON.stringify([product(), $('draft-rights').checked]);
  const profileDirty = () => Boolean(state.business) && JSON.stringify(profile()) !== state.profileBaseline;
  const draftDirty = () => state.editing && draftSnapshot() !== state.draftBaseline;
  const dirty = () => profileDirty() || draftDirty();
  const pending = () => state.drafts.some(draft => ['publishing', 'uncertain'].includes(draft.publicationState));
  const locked = () => !connected() || !state.business || state.busy || state.conflict || pending();
  function publishedCurrent() {
    if (state.draft?.publishedVersion !== state.draft?.version || state.draft?.publicationState !== 'published') return false;
    try { return JSON.stringify(state.business.publishedSnapshot) === JSON.stringify(publicBusiness(state.business.id, state.business.profile)); }
    catch { return false; }
  }
  function currentIssues() {
    if (!state.editing) return [];
    const p = profile(), value = product();
    for (const pair of [...Object.values(p), value.title, value.description, value.image.alt]) {
      if (pair && typeof pair === 'object') for (const lang of ['he', 'en']) pair[lang] = pair[lang]?.trim() || '';
    }
    return [...new Set([...publicationIssues(p, value, $('draft-rights').checked), ...state.issues])];
  }
  function populateProfile() {
    profileForm.reset();
    for (const key of ['name', 'location', 'type', 'description']) for (const lang of ['he', 'en']) {
      $(`business-${key}-${lang}`).value = state.business?.profile[key]?.[lang] || '';
    }
    $('business-category').value = state.business?.profile.category || businessCategories[0];
    state.profileBaseline = JSON.stringify(profile());
  }
  function populateDraft() {
    draftForm.reset();
    const value = state.draft?.product;
    for (const key of ['title', 'description', 'label', 'details', 'alt']) for (const lang of ['he', 'en']) {
      $(`draft-${key}-${lang}`).value = (key === 'alt' ? value?.image?.alt : value?.[key])?.[lang] || '';
    }
    $('draft-category').value = value?.category || state.business?.profile.category || businessCategories[0];
    $('draft-subcategory').value = value?.subcategory || '';
    $('draft-price').value = value?.price ?? '';
    $('draft-fulfillment').value = value?.fulfillment || 'standard';
    $('draft-image').value = draftImageChoices.includes(value?.image?.src) ? value.image.src : '';
    $('draft-rights').checked = state.draft?.rightsConfirmed === true;
    state.draftBaseline = draftSnapshot();
  }
  function mayLeave() {
    if (state.busy || (dirty() && !window.confirm(t('discard')))) return false;
    populateProfile(); populateDraft(); if (dialog.open) dialog.close(); return true;
  }
  function render() {
    for (const value of root.querySelectorAll('[data-business-text]')) {
      for (const child of value.childNodes) if (child.nodeType === Node.TEXT_NODE) child.textContent = t(value.dataset.businessText);
    }
    sidebar.setAttribute('aria-label', t('heading'));
    for (const id of ['business-category', 'draft-category']) for (const option of $(id).options) {
      option.textContent = joiningProductTypes.find(type => type.id === option.value)?.[language()] || option.value;
    }
    for (const option of $('draft-fulfillment').options) option.textContent = t(option.value);
    for (const [index, option] of [...$('draft-image').options].entries()) option.textContent = index ? `${index} / ${option.value.split('/').pop()}` : t('noImage');
    list.replaceChildren(...state.rows.map(business => {
      const item = button('', 'profile', () => { if (mayLeave()) select(business.id); });
      item.className = 'request-card'; item.textContent = business.profile.name?.[language()] || business.profile.name?.he || t('profile');
      item.setAttribute('aria-pressed', String(state.business?.id === business.id)); item.disabled = state.busy; return item;
    }));
    if (state.loaded && connected() && !state.rows.length) list.append(text('p', 'empty', 'empty-list'));
    editor.hidden = !state.business; empty.hidden = Boolean(state.business);
    draftForm.hidden = !state.editing;
    draftList.replaceChildren(...state.drafts.map(draft => {
      const item = button('', 'draft', () => {
        if (state.busy || (draftDirty() && !window.confirm(t('discard')))) return;
        state.draft = draft; state.editing = true; state.issues = []; populateDraft(); render();
      });
      item.textContent = `${draft.product.title?.[language()] || t('draft')} / ${t(draft.publicationState)}`;
      item.setAttribute('aria-pressed', String(state.draft?.id === draft.id)); item.disabled = state.busy; return item;
    }));
    status.textContent = state.message ? t(state.message) : '';
    status.classList.toggle('error', Boolean(state.message) && !['loading', 'saving', 'saved', 'publicationWorking', 'published'].includes(state.message));
    profileFields.disabled = locked(); draftFields.disabled = locked();
    profileSave.disabled = locked() || !profileDirty(); draftSave.disabled = locked() || !state.editing || (Boolean(state.draft) && !draftDirty());
    $('business-new-draft').disabled = locked(); $('business-refresh').disabled = state.busy || !connected();
    for (const lang of ['he', 'en']) $('business-preview-' + lang).disabled = !state.business || !state.editing;
    issues.replaceChildren(...currentIssues().map(key => { const item = node('li', `${t('missing')} ${key}`); item.dir = 'auto'; return item; }));
    publicationNotice.textContent = t(state.enabled ? 'publicationHelp' : 'blocked');
    publicationState.textContent = state.draft ? t(state.draft.publicationState) : t('draft');
    $('business-publish').disabled = !state.enabled || locked() || !state.draft || dirty() || currentIssues().length > 0
      || publishedCurrent();
    $('business-resolve').hidden = !state.draft || !['publishing', 'uncertain'].includes(state.draft.publicationState);
    $('business-resolve').disabled = !state.enabled || !connected() || state.busy || state.conflict || dirty();
    commit.replaceChildren();
    if (/^[a-f0-9]{40}$/i.test(state.draft?.publishedCommit || '')) {
      const link = text('a', 'commit'); link.href = 'https://github.com/GabiKalaora/shoresh/commit/' + state.draft.publishedCommit;
      link.target = '_blank'; link.rel = 'noopener noreferrer'; commit.append(link);
    }
    root.setAttribute('aria-busy', String(state.busy));
    onChange();
  }
  function reset() {
    generation++;
    Object.assign(state, { rows: [], business: null, drafts: [], draft: null, editing: false, loaded: false,
      enabled: false, busy: false, conflict: false, message: '', issues: [], profileBaseline: '', draftBaseline: '' });
    profileForm.reset(); draftForm.reset();
    if (dialog.open) dialog.close(); previewTitle.textContent = ''; previewContent.replaceChildren();
    list.replaceChildren(); draftList.replaceChildren(); issues.replaceChildren(); commit.replaceChildren(); status.textContent = '';
    editor.hidden = true; empty.hidden = false;
  }
  async function run(task, message = 'loading', selectionCurrent = () => true) {
    if (!connected() || state.busy) return false;
    const ticket = ++generation; state.busy = true; state.message = message; render();
    const current = () => ticket === generation && connected() && selectionCurrent();
    const call = (query = '', method = 'GET', body, resource = 'businesses') => api(query, method, body, current, resource);
    try {
      await task(call, current);
      return current();
    } catch (error) {
      if (!current() || error.code === 'stale') return false;
      if (error.status === 409) state.conflict = true;
      state.issues = Array.isArray(error.issues) ? error.issues : [];
      if (['conflict', 'publication_conflict', 'not_found'].includes(error.code)) { state.conflict = true; state.message = 'conflict'; }
      else if (['publication_pending', 'publication_uncertain'].includes(error.code)) { state.conflict = true; state.message = error.code === 'publication_pending' ? 'publishing' : 'uncertain'; }
      else if (error.code === 'not_approved') { state.conflict = true; state.message = 'notApproved'; }
      else if (error.code === 'publication_disabled') { state.enabled = false; state.message = 'blocked'; }
      else state.message = ['invalid_request', 'invalid_profile', 'invalid_draft', 'publication_invalid'].includes(error.code) ? 'invalid' : 'unavailable';
      if (error.status === 409 && ['invalid', 'unavailable'].includes(state.message)) state.message = 'conflict';
      return false;
    } finally {
      if (ticket === generation) { state.busy = false; render(); }
    }
  }
  async function fetchList(call, current) {
    const data = await call();
    if (!current()) return;
    if (!Array.isArray(data.businesses) || !data.businesses.every(validBusiness) || typeof data.publicationEnabled !== 'boolean') throw invalid();
    state.rows = data.businesses; state.enabled = data.publicationEnabled; state.loaded = true;
  }
  async function fetchDetail(call, current, id, draftId) {
    const data = await call('?businessId=' + encodeURIComponent(id));
    if (!current()) return;
    if (!validBusiness(data.business) || data.business.id !== id || !Array.isArray(data.drafts)
      || !data.drafts.every(value => validDraft(value, id)) || typeof data.publicationEnabled !== 'boolean') throw invalid();
    state.business = data.business; state.drafts = data.drafts; state.enabled = data.publicationEnabled;
    state.draft = data.drafts.find(value => value.id === draftId) || data.drafts[0] || null;
    state.editing = Boolean(state.draft); state.conflict = false; state.issues = [];
    populateProfile(); populateDraft();
  }
  async function load(force = false) {
    if (state.loaded && !force) { render(); return; }
    return run(async (call, current) => {
      await fetchList(call, current);
      if (state.business) await fetchDetail(call, current, state.business.id, state.draft?.id);
      if (current()) state.message = '';
    });
  }
  async function select(id) {
    state.business = null; state.drafts = []; state.draft = null; state.editing = false; state.conflict = false;
    populateProfile(); populateDraft();
    return run(async (call, current) => { await fetchDetail(call, current, id); if (current()) state.message = ''; });
  }
  async function createFromRequest(request, selectionCurrent) {
    if (!connected() || state.busy || !['approved', 'products'].includes(request.status)) return false;
    state.business = null; state.drafts = []; state.draft = null; state.editing = false; state.conflict = false;
    populateProfile(); populateDraft();
    return run(async (call, current) => {
      await fetchList(call, current); if (!current()) return;
      let business = state.rows.find(value => value.requestId === request.id);
      if (!business) {
        const data = await call('', 'POST', { action: 'createBusiness', requestId: request.id, requestVersion: request.version });
        if (!current()) return; business = data.business; if (!validBusiness(business)) throw invalid();
        await fetchList(call, current);
      }
      await fetchDetail(call, current, business.id);
      if (current()) state.message = '';
    }, 'loading', selectionCurrent);
  }
  function newDraft() {
    if (locked() || (draftDirty() && !window.confirm(t('discard')))) return;
    state.draft = null; state.editing = true; state.issues = []; state.message = ''; populateDraft();
    for (const lang of ['he', 'en']) {
      $('draft-title-' + lang).value = copy.fictionalTitle[lang === 'he' ? 0 : 1];
      $('draft-description-' + lang).value = copy.fictionalDescription[lang === 'he' ? 0 : 1];
    }
    render(); $('draft-title-he').focus();
  }
  function saveProfile() {
    if (locked() || !profileDirty()) return;
    let value; try { value = normalizeBusinessProfile(profile()); } catch { state.message = 'invalid'; render(); return; }
    const business = state.business;
    return run(async (call, current) => {
      const data = await call('', 'POST', { action: 'saveBusiness', businessId: business.id, version: business.version, profile: value });
      if (!current()) return;
      if (!validBusiness(data.business) || data.business.id !== business.id) throw invalid();
      state.business = data.business; state.rows = state.rows.map(row => row.id === business.id ? data.business : row);
      populateProfile(); state.issues = []; state.message = 'saved';
    }, 'saving');
  }
  function saveDraft() {
    if (locked() || !state.editing || (state.draft && !draftDirty())) return;
    let value; try {
      value = normalizeProductDraft({ ...product(), id: state.draft?.id || 'product-preview-new' }, state.business.id);
      value.id = state.draft?.id || '';
    } catch { state.message = 'invalid'; render(); return; }
    const business = state.business, draft = state.draft;
    return run(async (call, current) => {
      const data = await call('', 'POST', { action: draft ? 'saveDraft' : 'createDraft', businessId: business.id,
        ...(draft ? { draftId: draft.id, version: draft.version } : { businessVersion: business.version }),
        product: value, rightsConfirmed: $('draft-rights').checked });
      if (!current()) return;
      if (!validDraft(data.draft, business.id)) throw invalid();
      state.draft = data.draft; state.drafts = [data.draft, ...state.drafts.filter(row => row.id !== data.draft.id)];
      populateDraft(); state.issues = []; state.message = 'saved';
    }, 'saving');
  }
  function preview(lang) {
    if (!state.business || !state.editing) return;
    const index = lang === 'he' ? 0 : 1, p = profile(), value = product();
    dialog.lang = lang; dialog.dir = lang === 'he' ? 'rtl' : 'ltr';
    previewTitle.textContent = value.title[lang]; previewContent.replaceChildren();
    previewContent.append(node('p', copy.previewNotice[index], 'business-fictional-notice'));
    if (draftImageChoices.includes(value.image.src)) {
      const image = node('img'); image.src = new URL(value.image.src, new URL('../', import.meta.url)).href;
      image.alt = value.image.alt[lang]; image.width = 480; image.height = 360; previewContent.append(image);
    }
    previewContent.append(node('p', copy.imageNotice[index], 'fine-print'), node('p', value.label[lang], 'eyebrow'),
      node('p', value.description[lang], 'plain-text'), node('p', value.details[lang]),
      node('p', Number.isFinite(value.price) ? new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en-IL', { style: 'currency', currency: 'ILS' }).format(value.price) : copy.pricePending[index]),
      node('h3', p.name[lang]), node('p', p.location[lang]), node('p', p.type[lang]), node('p', p.description[lang], 'plain-text'));
    const warnings = node('ul', '', 'business-issues');
    warnings.append(...currentIssues().map(key => node('li', `${copy.missing[index]} ${key}`))); previewContent.append(warnings);
    if (!dialog.open) dialog.showModal(); $('business-preview-close').focus();
  }
  function publish(action) {
    if (!connected() || !state.enabled || !state.draft || state.busy || state.conflict || dirty()) return;
    if (action === 'publish' && (locked() || currentIssues().length || publishedCurrent())) return;
    if (action === 'resolve' && !['publishing', 'uncertain'].includes(state.draft.publicationState)) return;
    if (!window.confirm(t(action === 'publish' ? 'confirmPublish' : 'confirmResolve'))) return;
    const business = state.business, draft = state.draft;
    return run(async (call, current) => {
      try {
        await call('', 'POST', { action, businessId: business.id, draftId: draft.id,
          businessVersion: business.version, draftVersion: draft.version, confirm: true }, 'publish');
      } catch (error) {
        if (current() && error.code !== 'publication_disabled') state.conflict = true;
        throw error;
      }
      if (!current()) return;
      // The authoritative private state determines the outcome, not a successful HTTP response alone.
      state.conflict = true;
      await fetchDetail(call, current, business.id, draft.id); await fetchList(call, current);
      if (current()) state.message = state.draft?.publicationState === 'published' ? 'published' : state.draft?.publicationState || '';
    }, 'publicationWorking');
  }
  return { load, reset, render, createFromRequest, dirty, mayLeave, busy: () => state.busy };
}
