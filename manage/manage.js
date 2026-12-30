import { joiningWorkflowStages, joiningTransitions } from '../joining-workflow-model.js';
import { products } from '../catalog-data.js';
import { joiningProductTypes, joiningBusinessTypes, emailLink } from '../contact-model.js';
import { initBusinesses } from './businesses.js';

const $ = id => document.getElementById(id);
const copy = {
  title: ['SHORESH | ניהול הצטרפות', 'SHORESH | Joining workspace'],
  skip: ['מעבר לתוכן', 'Skip to content'], ownerWorkspace: ['מרחב הבעלים', 'OWNER WORKSPACE'],
  storefront: ['לחנות', 'Storefront'], eyebrow: ['שורש · חיבורים מקומיים', 'SHORESH / LOCAL CONNECTIONS'],
  heading: ['מקום לחיבורים חדשים.', 'Room for new connections.'],
  subtitle: ['מהיכרות ראשונה ועד מוצרים מוכנים לפרסום, בקצב הנכון.', 'From a first introduction to products ready to publish, at a thoughtful pace.'],
  disconnect: ['ניתוק', 'Disconnect'], views: ['תצוגות', 'Views'],
  requestsTab: ['בקשות הצטרפות', 'Joining requests'], catalogTab: ['הקטלוג הציבורי', 'Public catalog'],
  businessesTab: ['עסקים ומוצרים פרטיים', 'Private businesses & products'],
  requestBusiness: ['יצירה או פתיחה של עסק פרטי', 'Create or open private business'],
  privateNote: ['בקשות והערות נשארות פרטיות', 'Requests and notes stay private'],
  welcomeEyebrow: ['מעט תשומת לב, מאחורי הקלעים', 'A LITTLE CARE BEHIND THE SCENES'],
  welcomeHeading: ['האנשים שמאחורי הדברים הטובים.', 'The people behind the good things.'],
  welcomeText: ['כל בקשה מתחילה בהיכרות. כאן אפשר לקרוא, לתעד ולבחור את הצעד הבא, בלי לפרסם או לשלוח הודעות אוטומטיות.', 'Every request starts with a conversation. Read, keep private notes and choose the next step, without publishing or sending automatic messages.'],
  welcomeOne: ['היכרות', 'Introduction'], welcomeTwo: ['התאמה לפיילוט', 'Pilot fit'], welcomeThree: ['מוצרים לפרסום', 'Ready to publish'],
  ownerOnly: ['גישה לבעלים בלבד', 'OWNER-ONLY ACCESS'], connectHeading: ['טוב לחזור לשורש.', 'Welcome back to your roots.'],
  tokenExplanation: ['החיבור נעשה עם טוקן GitHub שלך; מומלץ PAT אישי מסוג fine-grained. הוא נשלח רק ל־API הפרטי באותו אתר, והשרת מאמת אותו מול GitHub ומוודא שהחשבון הוא GabiKalaora.', 'Use your GitHub access token; a fine-grained personal access token is recommended. It is sent only to this site\'s private admin API. The server verifies it with GitHub and checks that the account is GabiKalaora.'],
  tokenLabel: ['GitHub access token', 'GitHub access token'], connect: ['חיבור למרחב הפרטי', 'Connect to private workspace'],
  tokenPrivacy: ['הטוקן נשמר בזיכרון הלשונית בלבד, לא באחסון או בכתובת. אין צורך במפתחות דוא״ל. רענון, סגירה או ניתוק מסיימים את החיבור.', 'The token stays only in this tab\'s memory, never in storage or URLs. No email keys are involved. Refreshing, closing or disconnecting ends the session.'],
  dashboard: ['בקשות פרטיות', 'Private requests'], stageNavigation: ['שלבי הבקשות', 'Request stages'],
  workflowNotice: ['שינוי שלב שומר תיעוד פרטי בלבד. אין הודעות אישור ללקוחות, אין שליחת דוא״ל ואין פרסום אוטומטי.', 'Stage changes only save private records. No customer approval notices, email sending or automatic publication.'],
  refresh: ['רענון בקשות ופרטים', 'Refresh requests and details'], searchLabel: ['חיפוש בבקשות שנטענו בלבד', 'Search loaded requests only'],
  searchPlaceholder: ['עסק, איש קשר או מספר בקשה', 'Business, contact or reference'], loadMore: ['טעינת בקשות נוספות', 'Load more requests'],
  selectHeading: ['כל חיבור מתחיל בהקשבה.', 'Every connection starts by listening.'],
  selectText: ['בחרו בקשה כדי לקרוא את הפרטים ולתכנן את הצעד הבא.', 'Choose a request to read the details and plan the next step.'],
  description: ['על העסק', 'About the business'], nextStep: ['הצעד הבא', 'The next step'], stageLabel: ['שלב הבקשה', 'Request stage'],
  productsMeaning: ['״מוצרים לפרסום״ הוא שלב הכנה בלבד. הוא אינו מפרסם דבר בחנות.', '"Products to publish" is preparation only. It does not publish anything to the storefront.'],
  association: ['שיוך מוצרים ציבוריים · רשות', 'Public product associations / optional'],
  associationHelp: ['שיוך זמין רק לעסק מאושר או למוצרים לפרסום, עד 50 מוצרים. מעבר לשלב אחר מסיר את השיוכים הפרטיים בשמירה, לא את המוצרים בקטלוג.', 'Associate up to 50 public products only in Approved business or Products to publish. Saving another stage clears private associations, not catalog products.'],
  noteLabel: ['הערה פרטית לצעד הזה', 'Private note for this step'], notePlaceholder: ['מה סוכם, ומה כדאי לזכור להמשך?', 'What was agreed, and what should we remember?'],
  noteHelp: ['ההערה מצטרפת להיסטוריה הפרטית. היא לא נשלחת למבקש.', 'The note joins the private history. It is not sent to the applicant.'],
  save: ['שמירת הצעד', 'Save this step'], privateSave: ['נשמר רק במאגר הבקשות הפרטי', 'Saved only in the private request store'],
  history: ['היסטוריה והערות', 'History and notes'], deleteHeading: ['מחיקת בקשה', 'Delete request'],
  deleteWarning: ['מחיקה לצמיתות מסירה את הבקשה, ההערות וכל פרופיל וטיוטות פרטיים מקושרים. עותקים ציבוריים ב־GitHub אינם מוסרים, ודוא״ל שכבר נשלח אינו מוחזר.', 'Permanent deletion removes the request, notes and linked PRIVATE business profile and drafts. Public GitHub copies are not unpublished, and sent emails are not recalled.'],
  delete: ['מחיקה לצמיתות', 'Delete permanently'],
  deleteConfirm: ['למחוק לצמיתות את הבקשה, ההערות וכל פרופיל וטיוטות פרטיים מקושרים? לא ניתן לבטל זאת. עותקים ציבוריים ב־GitHub לא יוסרו ודוא״ל שכבר נשלח לא יוחזר.', 'Permanently delete this request, notes and linked PRIVATE profile and drafts? This cannot be undone. Public GitHub copies will not be unpublished and sent emails will not be recalled.'],
  catalogEyebrow: ['מה שכבר נמצא על המדף', 'ALREADY ON THE SHELF'], catalogHeading: ['הקטלוג הציבורי.', 'The public collection.'],
  readOnly: ['קריאה בלבד', 'Read-only'],
  catalogNotice: ['אלו המוצרים מהקטלוג הציבורי, לא מבקשות ההצטרפות. הקישור לסטודיו זמין רק בסביבת סקירת הענף שהופעלה במפורש, לקריאה בלבד; פרסום הקטלוג חסום בסקירה.', 'These are public catalog products, not joining-request records. Studio links are available only in explicitly enabled branch review, read-only; catalog publication is blocked in review.'],
  catalogOwnerNotice: ['אלו המוצרים מהקטלוג הציבורי, לא מבקשות ההצטרפות. עריכה ופרסום נעשים בנפרד בסטודיו הבעלים, בפעולה מפורשת ולאחר אישור התוכן. שינוי שלב בקשה אינו מפרסם מוצרים.', 'These are public catalog products, not joining-request records. Editing and publication are separate, explicit actions in the owner studio after content approval. Changing a request stage does not publish products.'],
  catalogSearchLabel: ['חיפוש בקטלוג הציבורי', 'Search the public catalog'], catalogSearchPlaceholder: ['שם מוצר', 'Product name'],
  reviewLink: ['סטודיו בסקירה · קריאה בלבד', 'Studio in review / read-only'], footer: ['שורשים מקומיים. חיבורים עם תשומת לב.', 'Local roots. Thoughtful connections.'],
  ownerStudioLink: ['עריכה בסטודיו הבעלים', 'Edit in owner studio'],
  verifying: ['מאמתים את חשבון הבעלים וטוענים בקשות פרטיות…', 'Verifying the owner account and loading private requests...'],
  loading: ['טוענים בקשות…', 'Loading requests...'], loadingDetail: ['טוענים את הבקשה וההיסטוריה הפרטית…', 'Loading this request and its private history...'],
  saving: ['שומרים את הצעד במאגר הפרטי…', 'Saving this step in the private store...'], deleting: ['מוחקים את הבקשה וההערות הפרטיות…', 'Deleting the request and private notes...'],
  saved: ['הצעד נשמר במאגר הפרטי. לא נשלחה הודעה ולא פורסמו מוצרים.', 'The step was saved privately. No notice was sent and no products were published.'],
  deleted: ['הבקשה וההערות הפרטיות נמחקו. הודעות שכבר נשלחו לא הוחזרו.', 'The request and private notes were deleted. Previously sent emails were not recalled.'],
  disconnected: ['החיבור נותק. הטוקן, הבקשות, ההערות וההיסטוריה נוקו מהלשונית.', 'Disconnected. The token, requests, notes and history were cleared from this tab.'],
  discard: ['יש שינויים שלא נשמרו, כולל הערה פרטית. להמשיך ולוותר עליהם?', 'There are unsaved changes, including any private note. Continue and discard them?'],
  empty: ['אין בקשות בשלב הזה.', 'No requests in this stage.'], noMatches: ['אין התאמות בבקשות שנטענו. אפשר לטעון עוד בקשות או לשנות את החיפוש.', 'No matches in loaded requests. Load more requests or change the search.'],
  noHistory: ['אין עדיין אירועים בהיסטוריה.', 'No history events yet.'], noProducts: ['אין מוצרים ציבוריים תואמים.', 'No matching public products.'],
  unavailable: ['השירות הפרטי אינו זמין. יש לבדוק עם מנהל האתר שה־API הפרטי ומאגר D1 זמינים בסביבה הזו, ואז לנסות שוב. לא מוצגים נתוני דוגמה.', 'The private service is unavailable. Ask the site administrator to check the private API and D1 store in this environment, then try again. No sample records are shown.'],
  invalid_request: ['העדכון אינו תקין. בדקו את השלב, אורך ההערה ושיוכי המוצרים.', 'The update is invalid. Check the stage, note length and product associations.'],
  invalid_transition: ['המעבר לשלב הזה אינו מותר. רעננו את הבקשה ובחרו שלב זמין.', 'This stage transition is not allowed. Refresh the request and choose an available stage.'],
  conflict: ['הבקשה השתנתה במקום אחר. חובה לרענן את הבקשה לפני שמירה נוספת. ההערה שלא נשמרה עדיין כאן.', 'This request changed elsewhere. Refresh it before saving again. Your unsaved note is still here.'],
  not_found: ['הבקשה אינה זמינה עוד. רעננו את הרשימה לפני המשך העבודה.', 'This request is no longer available. Refresh the list before continuing.'],
  auth_unavailable: ['שירות אימות הבעלים אינו זמין כרגע. נסו להתחבר שוב מאוחר יותר או פנו למנהל האתר.', 'Owner verification is currently unavailable. Try connecting again later or contact the site administrator.'],
  unauthorized: ['החיבור אינו תקף עוד. כל הנתונים הפרטיים נוקו. התחברו מחדש עם PAT תקף.', 'The session is no longer valid. All private data was cleared. Reconnect with a valid PAT.'],
  forbidden: ['הגישה מיועדת לבעלים GabiKalaora בלבד. כל הנתונים הפרטיים נוקו.', 'Access is restricted to owner GabiKalaora. All private data was cleared.'],
  productLimit: ['אפשר לשייך עד 50 מוצרים ייחודיים.', 'Associate at most 50 unique products.'],
  contact: ['איש קשר', 'Contact'], email: ['דוא״ל', 'Email'], phone: ['טלפון', 'Phone'], types: ['סוגי מוצרים', 'Product types'],
  language: ['שפת הבקשה', 'Request language'], created: ['התקבלה', 'Received'], updated: ['עודכנה', 'Updated'], delivery: ['מסירת דוא״ל הבקשה', 'Request email delivery'],
  pending: ['ממתינה למסירה', 'Pending delivery'], accepted: ['התקבלה למסירה (לא אישור קריאה)', 'Accepted for delivery (not a read receipt)'],
  failed: ['המסירה נכשלה', 'Delivery failed'], unknown: ['מצב המסירה אינו ידוע', 'Delivery unknown'],
  unspecified: ['לא צוין', 'Not specified'], received: ['התקבלה', 'Received'], pricePending: ['מחיר בהמשך', 'Price coming soon'],
  loaded: ['נטענו', 'loaded'], of: ['מתוך', 'of'], shown: ['מוצגים', 'shown'], reference: ['בקשה', 'Request'],
};
let language = 'he';
let catalogWritesEnabled = false;
let token = '';
let generation = 0;
let listGeneration = 0;
let detailGeneration = 0;
const state = {
  connected: false, connecting: false, tab: 'requests', filter: 'new', rows: [], counts: null,
  cursor: null, selected: null, detail: null, events: [], listLoading: false, detailLoading: false,
  saving: false, conflict: false, loginStatus: '', listStatus: '', detailStatus: '', editorStatus: '', notice: '',
};
const publicProducts = products.filter(product => product.published === true);
const stages = new Set(joiningWorkflowStages.map(stage => stage.id));
const t = key => copy[key]?.[language === 'he' ? 0 : 1] || copy.unavailable[language === 'he' ? 0 : 1];
const stageName = id => joiningWorkflowStages.find(stage => stage.id === id)?.[language] || t('unspecified');
const productName = product => product.title?.[language] || product.title?.he || product.id;
const eligible = status => ['approved', 'products'].includes(status);
const stale = () => Object.assign(new Error('stale'), { code: 'stale' });
const failure = (code, issues = [], status) => Object.assign(new Error('private_api_error'), { code, issues, status });
const apiErrors = new Set(['invalid_request', 'invalid_transition', 'conflict', 'not_found', 'not_approved', 'invalid_profile', 'invalid_draft',
  'publication_invalid', 'publication_disabled', 'publication_conflict', 'publication_uncertain', 'publication_pending',
  'storage_unavailable', 'auth_unavailable', 'unauthorized', 'forbidden']);
const businesses = initBusinesses({ api: (query, method, body, current, resource = 'businesses') =>
  privateAPI(query, method, body, generation, current, resource), language: () => language, connected: () => state.connected,
  onChange: () => controls() });

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function showStatus(id, key, type = 'error') {
  const node = $(id);
  node.textContent = key ? t(key) : '';
  node.classList.toggle('error', Boolean(key) && type === 'error');
  node.classList.toggle('success', Boolean(key) && type === 'success');
}
function date(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? t('unspecified') : new Intl.DateTimeFormat(language === 'he' ? 'he-IL' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}
function selectedProducts() {
  return eligible($('next-stage').value) ? [...$('association-options').querySelectorAll('input:checked')].map(input => input.value) : [];
}
function dirty() {
  if (!state.detail) return false;
  return Boolean($('private-note').value) || $('next-stage').value !== state.detail.status
    || JSON.stringify(selectedProducts().sort()) !== JSON.stringify([...state.detail.catalogProductIds].sort());
}
function mayDiscard() { return !dirty() || window.confirm(t('discard')); }

// Generations also cover authentication failures, so an old 401 cannot end a new session.
async function privateAPI(query = '', method = 'GET', body, session = generation, current = () => true, resource = 'requests') {
  try {
    if (!['requests', 'businesses', 'publish'].includes(resource)) throw failure('invalid_request');
    const response = await fetch('../api/admin/' + resource + query, {
      method, mode: 'same-origin', credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(resource === 'publish' ? 60000 : 10000),
    });
    if (session !== generation || !current()) throw stale();
    if ([401, 403].includes(response.status)) {
      const code = response.status === 401 ? 'unauthorized' : 'forbidden';
      clearSession(code);
      throw stale();
    }
    const data = await response.json().catch(() => null);
    if (session !== generation || !current()) throw stale();
    if (!response.ok || data?.ok !== true) {
      const reported = data?.error?.code || data?.error || data?.code;
      const code = response.status === 409 ? (apiErrors.has(reported) ? reported : 'conflict') : response.status === 404 ? 'not_found' : reported;
      const issues = data?.error?.issues || data?.issues;
      throw failure(apiErrors.has(code) ? code : 'unavailable', Array.isArray(issues)
        ? issues.filter(value => typeof value === 'string' && /^(?:profile\.(?:name|location|type|description)\.(?:he|en)|product\.(?:title|description|image\.alt)\.(?:he|en)|product\.(?:image|price)|rightsConfirmed)$/.test(value)).slice(0, 40) : [], response.status);
    }
    return data;
  } catch (error) {
    if (session !== generation || !current() || error.code === 'stale') throw stale();
    if (['unauthorized', 'forbidden'].includes(error.code)) { clearSession(error.code); throw stale(); }
    throw error.code ? error : failure('unavailable');
  }
}
function validRecord(record) {
  return record && /^[a-f0-9]{64}$/i.test(record.id) && stages.has(record.status)
    && Number.isInteger(record.version) && record.version > 0
    && Array.isArray(record.productTypes) && Array.isArray(record.catalogProductIds)
    && record.catalogProductIds.length <= 50;
}
function acceptList(data, more) {
  if (data.owner !== 'GabiKalaora') { clearSession('forbidden'); throw stale(); }
  if (!Array.isArray(data.requests) || data.requests.length > 50 || !data.requests.every(validRecord)
    || !joiningWorkflowStages.every(stage => Number.isInteger(data.counts?.[stage.id]) && data.counts[stage.id] >= 0)
    || !(data.nextCursor === null || (typeof data.nextCursor === 'string' && data.nextCursor.length))) throw failure('unavailable');
  state.rows = [...new Map([...(more ? state.rows : []), ...data.requests].map(record => [record.id, record])).values()];
  state.counts = data.counts;
  state.cursor = data.nextCursor;
}

function clearSession(message = 'disconnected') {
  generation++;
  listGeneration++;
  detailGeneration++;
  token = '';
  businesses.reset();
  Object.assign(state, { connected: false, connecting: false, tab: 'requests', filter: 'new', rows: [], counts: null,
    cursor: null, selected: null, detail: null, events: [], listLoading: false, detailLoading: false,
    saving: false, conflict: false, loginStatus: message, listStatus: '', detailStatus: '', editorStatus: '', notice: '' });
  $('connect-form').reset();
  $('update-form').reset();
  $('request-search').value = '';
  $('request-list').replaceChildren();
  $('status-nav').replaceChildren();
  $('contact-details').replaceChildren();
  $('request-history').replaceChildren();
  $('association-options').replaceChildren();
  $('next-stage').replaceChildren();
  for (const id of ['request-reference', 'detail-heading', 'request-location', 'request-stage', 'request-message', 'loaded-count', 'association-count']) $(id).textContent = '';
  for (const detail of $('detail-content').querySelectorAll('details')) detail.open = false;
  render();
}
function controls() {
  const blocked = state.saving || state.connecting;
  $('connect-button').disabled = state.connecting;
  $('github-token').disabled = state.connecting;
  $('refresh').disabled = blocked || state.listLoading || state.detailLoading;
  $('load-more').disabled = blocked || state.listLoading;
  $('request-search').disabled = state.saving;
  for (const button of $('status-nav').querySelectorAll('button')) button.disabled = blocked || state.listLoading;
  for (const button of $('request-list').querySelectorAll('button')) button.disabled = state.saving;
  for (const id of ['requests-tab', 'catalog-tab']) $(id).disabled = state.saving || businesses.busy();
  $('businesses-tab').disabled = !state.connected || state.saving || businesses.busy();
  $('request-business').hidden = !state.detail || !eligible(state.detail.status);
  $('request-business').disabled = !state.connected || !state.detail || state.saving || state.detailLoading || state.conflict || businesses.busy() || dirty();
  $('editor-fields').disabled = state.saving || state.detailLoading || !state.detail || state.conflict;
  $('save-update').disabled = !state.detail || state.conflict || state.saving || state.detailLoading || !dirty();
  $('delete-request').disabled = !state.detail || state.conflict || state.saving || state.detailLoading;
  for (const input of $('association-options').querySelectorAll('input')) input.disabled = !eligible($('next-stage').value);
  $('association-count').textContent = String(selectedProducts().length);
  $('private-note').readOnly = state.conflict;
  $('note-count').textContent = $('private-note').value.length + ' / 1500';
  $('request-list').setAttribute('aria-busy', String(state.listLoading));
  $('detail-content').setAttribute('aria-busy', String(state.detailLoading || state.saving));
}
function renderStages() {
  $('status-nav').replaceChildren(...joiningWorkflowStages.map(stage => {
    const button = element('button', '', 'stage-button');
    button.type = 'button';
    button.classList.toggle('active', stage.id === state.filter);
    button.setAttribute('aria-pressed', String(stage.id === state.filter));
    button.append(element('span', stage[language]), element('span', state.counts ? String(state.counts[stage.id]) : '—', 'stage-count'));
    button.addEventListener('click', () => {
      if (state.filter === stage.id || state.saving || state.listLoading || !mayDiscard()) return;
      state.filter = stage.id;
      state.rows = []; state.cursor = null; state.selected = null; state.detail = null; state.events = [];
      state.detailStatus = ''; state.editorStatus = ''; state.notice = ''; state.conflict = false; state.detailLoading = false;
      detailGeneration++;
      $('private-note').value = '';
      renderDetail();
      loadList();
    });
    return button;
  }));
}
function renderList() {
  $('list-heading').textContent = stageName(state.filter);
  const query = $('request-search').value.trim().toLocaleLowerCase(language);
  const rows = state.rows.filter(record => [record.business, record.location, record.name, record.reference, record.email]
    .some(value => String(value || '').toLocaleLowerCase(language).includes(query)));
  $('loaded-count').textContent = state.connected
    ? `${state.rows.length} ${t('loaded')} ${t('of')} ${state.counts?.[state.filter] ?? '—'}` : '';
  $('request-list').replaceChildren(...rows.map(record => {
    const button = element('button', '', 'request-card'); button.type = 'button';
    button.classList.toggle('selected', record.id === state.selected);
    button.setAttribute('aria-pressed', String(record.id === state.selected));
    const business = element('strong', record.business); business.dir = 'auto';
    const contact = element('small', [record.location, record.name].filter(Boolean).join(' · ')); contact.dir = 'auto';
    const meta = element('span', '', 'card-meta');
    meta.append(element('small', stageName(record.status)), element('small', date(record.createdAt)));
    const reference = element('span', record.reference, 'card-reference'); reference.dir = 'ltr';
    button.append(business, contact, meta, reference);
    button.addEventListener('click', () => {
      if (state.selected === record.id || state.saving || !mayDiscard()) return;
      state.selected = record.id; state.notice = ''; state.editorStatus = ''; state.conflict = false;
      loadDetail(record.id, true);
    });
    return button;
  }));
  if (!rows.length && !state.listLoading && !state.listStatus && state.connected) $('request-list').append(element('p', t(query ? 'noMatches' : 'empty'), 'empty-list'));
  $('load-more').hidden = !state.cursor || !state.connected;
  showStatus('list-status', state.listLoading ? 'loading' : state.listStatus, state.listLoading ? '' : 'error');
}
function renderDetail(reset = true) {
  $('detail-content').hidden = !state.detail;
  $('detail-empty').hidden = Boolean(state.selected);
  showStatus('detail-status', state.detailLoading ? 'loadingDetail' : state.detailStatus, state.detailLoading ? '' : 'error');
  if (!state.detail) {
    for (const id of ['contact-details', 'request-history', 'association-options', 'next-stage']) $(id).replaceChildren();
    for (const id of ['request-reference', 'detail-heading', 'request-location', 'request-stage', 'request-message']) $(id).textContent = '';
    return;
  }
  const record = state.detail;
  $('request-reference').textContent = `${t('reference')} / ${record.reference}`;
  $('detail-heading').textContent = record.business;
  $('request-location').textContent = record.location;
  $('request-stage').textContent = stageName(record.status);
  $('request-message').textContent = record.message;
  const phone = typeof record.phone === 'string' && /^\+?[0-9 ()-]+$/.test(record.phone) ? record.phone.replace(/[ ()-]/g, '') : '';
  const phoneURL = /^\+?\d{7,15}$/.test(phone) ? 'tel:' + encodeURIComponent(phone) : null;
  const fields = [
    ['contact', record.name], ['email', record.email, emailLink(record.email)], ['phone', record.phone, phoneURL],
    ...(record.businessType ? [['businessType', joiningBusinessTypes.find(type => type.id === record.businessType)?.[language] || record.businessType]] : []),
    ['types', record.productTypes.map(id => joiningProductTypes.find(type => type.id === id)?.[language] || id).join(', ')],
    ['language', record.language === 'he' ? 'עברית' : record.language === 'en' ? 'English' : t('unspecified')],
    ['delivery', t(['pending', 'accepted', 'failed', 'unknown'].includes(record.delivery) ? record.delivery : 'unknown')],
    ['created', date(record.createdAt)], ['updated', date(record.updatedAt)],
  ];
  $('contact-details').replaceChildren(...fields.map(([key, value, href]) => {
    const group = element('div'); const content = element('dd'); content.dir = 'auto';
    if (href) { const link = element('a', value); link.href = href; link.dir = 'ltr'; content.append(link); }
    else content.textContent = value || t('unspecified');
    group.append(element('dt', t(key)), content); return group;
  }));
  const next = reset ? record.status : $('next-stage').value;
  const associations = reset ? record.catalogProductIds : selectedProducts();
  $('next-stage').replaceChildren(...joiningTransitions(record.status).filter(id => stages.has(id)).map(id => {
    const option = element('option', stageName(id)); option.value = id; return option;
  }));
  $('next-stage').value = next;
  $('association-options').replaceChildren(...publicProducts.map(product => {
    const label = element('label', '', 'product-choice'); const input = document.createElement('input');
    input.type = 'checkbox'; input.value = product.id; input.checked = associations.includes(product.id);
    input.addEventListener('change', () => {
      if (selectedProducts().length > 50) { input.checked = false; state.editorStatus = 'productLimit'; showStatus('editor-status', state.editorStatus); }
      controls();
    });
    const name = element('span', productName(product)); name.dir = 'auto'; label.append(input, name); return label;
  }));
  if (!publicProducts.length) $('association-options').append(element('p', t('noProducts'), 'fine-print'));
  if (reset) { $('private-note').value = ''; $('association-panel').open = false; }
  $('request-history').replaceChildren(...state.events.map(event => {
    const item = element('li');
    item.append(element('strong', `${event.fromStatus ? stageName(event.fromStatus) : t('received')} → ${stageName(event.toStatus)}`));
    item.append(element('span', `${date(event.createdAt)} · ${event.actor || t('unspecified')}`, 'event-meta'));
    if (event.note) { const note = element('p', event.note); note.dir = 'auto'; item.append(note); }
    return item;
  }));
  if (!state.events.length) $('request-history').append(element('li', t('noHistory'), 'fine-print'));
}
function renderCatalog() {
  const query = $('catalog-search').value.trim().toLocaleLowerCase(language);
  const visible = publicProducts.filter(product => [product.title?.he, product.title?.en, product.id].some(value => String(value || '').toLocaleLowerCase(language).includes(query)));
  $('catalog-count').textContent = `${visible.length} ${t('shown')} ${t('of')} ${publicProducts.length}`;
  $('public-catalog').replaceChildren(...visible.map(product => {
    const card = element('article', '', 'catalog-card');
    if (product.image?.src) {
      const url = new URL(product.image.src, new URL('../', import.meta.url));
      if (url.origin === location.origin && url.pathname.startsWith(new URL('../assets/', import.meta.url).pathname)) {
        const image = document.createElement('img'); image.src = url.href; image.alt = product.image.alt?.[language] || productName(product); image.loading = 'lazy'; image.width = 400; image.height = 300; card.append(image);
      }
    }
    const content = element('div', '', 'catalog-copy'); const heading = element('h3', productName(product)); heading.dir = 'auto';
    const meta = element('div', '', 'catalog-meta');
    const category = joiningProductTypes.find(type => type.id === product.category)?.[language] || product.category;
    const price = Number.isFinite(product.price) ? new Intl.NumberFormat(language === 'he' ? 'he-IL' : 'en-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 2 }).format(product.price) : t('pricePending');
    meta.append(element('span', category), element('span', price));
    const link = element('a', t(catalogWritesEnabled ? 'ownerStudioLink' : 'reviewLink')); link.href = '../admin/?product=' + encodeURIComponent(product.id); link.target = '_blank'; link.rel = 'noopener noreferrer';
    content.append(heading, meta, link); card.append(content); return card;
  }));
  if (!visible.length) $('public-catalog').append(element('p', t('noProducts'), 'fine-print'));
}
function render() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'he' ? 'rtl' : 'ltr';
  document.title = t('title');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n === 'catalogNotice' && catalogWritesEnabled ? 'catalogOwnerNotice' : node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-placeholder]')) node.placeholder = t(node.dataset.placeholder);
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  $('language-switch').textContent = language === 'he' ? 'English' : 'עברית';
  $('language-switch').lang = language === 'he' ? 'en' : 'he';
  $('requests-view').hidden = state.tab !== 'requests';
  $('catalog-view').hidden = state.tab !== 'catalog';
  $('businesses-view').hidden = state.tab !== 'businesses' || !state.connected;
  $('login-panel').hidden = state.connected;
  $('dashboard').hidden = !state.connected;
  $('session-actions').hidden = !state.connected && !state.connecting;
  for (const tab of ['requests', 'catalog', 'businesses']) {
    $(tab + '-tab').classList.toggle('active', state.tab === tab);
    $(tab + '-tab').setAttribute('aria-pressed', String(state.tab === tab));
  }
  showStatus('login-status', state.connecting ? 'verifying' : state.loginStatus, state.connecting || state.loginStatus === 'disconnected' ? '' : 'error');
  showStatus('global-status', state.notice, ['saved', 'deleted'].includes(state.notice) ? 'success' : '');
  showStatus('editor-status', state.editorStatus, state.saving ? '' : 'error');
  if (state.connected) renderStages();
  renderList();
  renderDetail(false);
  renderCatalog();
  businesses.render();
  controls();
}

async function loadList(more = false, connecting = false) {
  const session = generation, ticket = ++listGeneration;
  const query = new URLSearchParams({ status: state.filter });
  if (more && state.cursor) query.set('cursor', state.cursor);
  state.listLoading = true; state.listStatus = '';
  renderList(); controls();
  try {
    const data = await privateAPI('?' + query, 'GET', undefined, session, () => ticket === listGeneration);
    if (session !== generation || ticket !== listGeneration) return;
    acceptList(data, more);
    if (connecting) { state.connected = true; state.loginStatus = ''; }
  } catch (error) {
    if (session !== generation || ticket !== listGeneration || error.code === 'stale') return;
    if (connecting) { state.loginStatus = error.code; token = ''; }
    else state.listStatus = error.code;
  } finally {
    if (session === generation && ticket === listGeneration) {
      state.listLoading = false; state.connecting = false;
      render();
    }
  }
}
async function loadDetail(id, focus = false) {
  const session = generation, ticket = ++detailGeneration;
  state.detail = null; state.events = []; state.detailLoading = true; state.detailStatus = '';
  $('private-note').value = '';
  renderDetail(); renderList(); controls();
  try {
    const data = await privateAPI('?id=' + encodeURIComponent(id), 'GET', undefined, session, () => ticket === detailGeneration && state.selected === id);
    if (session !== generation || ticket !== detailGeneration || state.selected !== id) return;
    if (!validRecord(data.request) || data.request.id !== id || !Array.isArray(data.events)
      || data.events.some(event => !event || !stages.has(event.toStatus) || (event.fromStatus && !stages.has(event.fromStatus)))) throw failure('unavailable');
    state.detail = data.request; state.events = data.events; state.conflict = false; state.editorStatus = '';
    renderDetail();
    if (focus && state.tab === 'requests') $('detail-heading').focus();
  } catch (error) {
    if (session !== generation || ticket !== detailGeneration || state.selected !== id || error.code === 'stale') return;
    state.detailStatus = error.code;
  } finally {
    if (session === generation && ticket === detailGeneration && state.selected === id) {
      state.detailLoading = false;
      showStatus('detail-status', state.detailStatus); controls();
    }
  }
}

$('connect-form').addEventListener('submit', event => {
  event.preventDefault();
  if (state.connecting || state.connected) return;
  token = $('github-token').value.trim(); $('github-token').value = '';
  if (!token) return;
  generation++;
  state.connecting = true; state.loginStatus = '';
  render();
  loadList(false, true);
});
$('disconnect').addEventListener('click', () => { clearSession(); $('github-token').focus(); });
$('language-switch').addEventListener('click', () => { language = language === 'he' ? 'en' : 'he'; render(); });
for (const tab of ['requests', 'catalog', 'businesses']) $(tab + '-tab').addEventListener('click', () => {
  if (state.tab === tab || state.saving || businesses.busy() || (tab === 'businesses' && !state.connected) || !mayDiscard() || !businesses.mayLeave()) return;
  if (state.detail) { $('private-note').value = ''; state.editorStatus = ''; renderDetail(); }
  state.tab = tab; render();
  if (tab === 'businesses') businesses.load();
});
$('request-business').addEventListener('click', async () => {
  if (!state.connected || !state.detail || !eligible(state.detail.status) || state.saving || state.detailLoading || state.conflict || dirty()) return;
  const record = state.detail, session = generation;
  state.saving = true; controls();
  try {
    await businesses.createFromRequest(record, () => session === generation && state.selected === record.id);
    if (session === generation && state.connected) { state.tab = 'businesses'; render(); }
  } finally {
    if (session === generation) { state.saving = false; render(); }
  }
});
$('request-search').addEventListener('input', () => { renderList(); controls(); });
$('catalog-search').addEventListener('input', renderCatalog);
$('load-more').addEventListener('click', () => { if (state.connected && state.cursor && !state.listLoading && !state.saving) loadList(true); });
$('refresh').addEventListener('click', async () => {
  if (!state.connected || state.saving || state.listLoading || state.detailLoading || !mayDiscard()) return;
  state.notice = '';
  showStatus('global-status', '');
  const id = state.selected, session = generation;
  if (id) await loadDetail(id);
  if (session === generation && state.connected) await loadList();
});
$('next-stage').addEventListener('change', () => {
  if (!eligible($('next-stage').value)) for (const input of $('association-options').querySelectorAll('input')) input.checked = false;
  controls();
});
$('private-note').addEventListener('input', controls);
$('update-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!state.connected || !state.detail || state.saving || state.detailLoading || state.conflict || !dirty()) return;
  const record = state.detail, session = generation;
  const status = $('next-stage').value, note = $('private-note').value, catalogProductIds = selectedProducts();
  if (!joiningTransitions(record.status).includes(status) || note.length > 1500 || catalogProductIds.length > 50
    || new Set(catalogProductIds).size !== catalogProductIds.length || catalogProductIds.some(id => !publicProducts.some(product => product.id === id))) {
    state.editorStatus = 'invalid_request'; showStatus('editor-status', state.editorStatus); return;
  }
  state.saving = true; state.editorStatus = 'saving'; state.notice = '';
  showStatus('editor-status', 'saving', ''); controls();
  try {
    await privateAPI('', 'POST', { id: record.id, version: record.version, status, note, catalogProductIds }, session);
    if (session !== generation || state.selected !== record.id) return;
    state.notice = 'saved'; state.editorStatus = '';
    await loadDetail(record.id);
    if (session === generation) await loadList();
  } catch (error) {
    if (session !== generation || state.selected !== record.id || error.code === 'stale') return;
    state.editorStatus = error.code;
    state.conflict = ['conflict', 'not_found'].includes(error.code);
  } finally {
    if (session === generation) { state.saving = false; render(); }
  }
});
$('delete-request').addEventListener('click', async () => {
  if (!state.connected || !state.detail || state.saving || state.detailLoading || state.conflict) return;
  const record = state.detail, session = generation;
  if (!window.confirm(`${t('deleteConfirm')}\n\n${record.business}\n${record.reference}`)) return;
  state.saving = true; state.editorStatus = 'deleting'; state.notice = '';
  showStatus('editor-status', 'deleting', ''); controls();
  try {
    await privateAPI('', 'DELETE', { id: record.id, version: record.version }, session);
    if (session !== generation || state.selected !== record.id) return;
    detailGeneration++;
    state.detail = null; state.events = []; state.selected = null; state.detailStatus = ''; state.editorStatus = ''; state.notice = 'deleted';
    state.rows = state.rows.filter(item => item.id !== record.id);
    businesses.reset();
    $('private-note').value = '';
    renderDetail();
    await loadList();
  } catch (error) {
    if (session !== generation || error.code === 'stale') return;
    state.editorStatus = error.code; state.conflict = ['conflict', 'not_found'].includes(error.code);
  } finally {
    if (session === generation) { state.saving = false; render(); }
  }
});
window.addEventListener('beforeunload', event => { if (dirty() || businesses.dirty()) { event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('pagehide', () => clearSession());
try {
  const response = await fetch('../admin/settings.json', { credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (response.ok) catalogWritesEnabled = (await response.json()).catalogWritesEnabled === true;
} catch { /* Unavailable studio settings keep catalog links read-only. */ }
render();
$('boot-status').hidden = true;
