import { storeConfig } from './config.js';
import { emailLink, normalizeContactMessage, contactEmailText, joiningProductTypes } from './contact-model.js';

export function initContactDialog({ t }) {
  const $ = id => document.getElementById(id);
  const dialog = $('contact-dialog');
  if (!dialog) return null;
  const panel = $('contact-panel');
  const form = $('contact-message-form');
  const direct = storeConfig.contactDelivery === 'direct';
  const endpoint = new URL('./api/contact', document.baseURI);
  let audience = 'customer';
  let delivery = direct ? 'direct' : new URLSearchParams(location.search).get('contact_delivery') === 'demo' ? 'demo' : 'draft';
  let state = 'editing', opener = null, generation = 0, draftBody = '', errorField = '';
  let session = 0, capability = null, token = '', widget = null, challengeScript;
  let directStatus = 'contactDirectChecking', sendError = '';
  let dropdown = null;

  function isOpen() {
    return dialog.open || Boolean(dropdown?.open && dropdown.contains(panel));
  }

  function clearChallenge() {
    token = '';
    if (widget !== null && window.turnstile) window.turnstile.remove(widget);
    widget = null;
    $('contact-security').replaceChildren();
  }

  async function prepareDirect(version) {
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(8000) });
      const result = response.ok ? await response.json() : { enabled: false };
      if (version !== session || !isOpen() || delivery !== 'direct') return;
      capability = result.enabled === true && typeof result.turnstileSiteKey === 'string' ? result : { enabled: false };
      if (!capability.enabled && storeConfig.presentationMode) { delivery = 'draft'; render(); return; }
      directStatus = capability.enabled ? 'contactDirectVerify' : 'contactServiceUnavailable';
      render();
      if (!capability.enabled) return;
      if (!window.turnstile) {
        challengeScript ||= new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
          script.async = true;
          const timer = setTimeout(() => reject(new Error('challenge_timeout')), 12000);
          script.onload = () => { clearTimeout(timer); resolve(); };
          script.onerror = () => { clearTimeout(timer); reject(new Error('challenge_unavailable')); };
          document.head.append(script);
        });
        await challengeScript;
      }
      if (version !== session || !isOpen() || delivery !== 'direct') return;
      if (!window.turnstile?.render) throw new Error('challenge_unavailable');
      widget = window.turnstile.render($('contact-security'), {
        sitekey: result.turnstileSiteKey, action: 'contact', language: document.documentElement.lang,
        size: innerWidth <= 600 || $('contact-security').clientWidth < 300 ? 'compact' : 'normal',
        callback: value => { if (version === session && isOpen()) { token = value; directStatus = 'contactDirectNotice'; render(); } },
        'expired-callback': () => { if (version === session && isOpen()) { token = ''; directStatus = 'contactDirectVerify'; render(); } },
        'error-callback': () => { if (version === session && isOpen()) { token = ''; directStatus = 'contactChallengeUnavailable'; render(); } },
      });
    } catch {
      challengeScript = null;
      if (version === session && isOpen() && delivery === 'direct') {
        if (storeConfig.presentationMode) { delivery = 'draft'; clearChallenge(); render(); return; }
        directStatus = capability?.enabled ? 'contactChallengeUnavailable' : 'contactServiceUnavailable';
        render();
      }
    }
  }

  function render() {
    const producer = audience === 'producer';
    const busy = state === 'working';
    $('contact-dialog-audience').textContent = t(producer ? 'contactProducerTitle' : 'contactCustomerTitle');
    $('contact-dialog-title').textContent = t(producer ? 'contactDialogProducerTitle' : 'contactDialogCustomerTitle');
    $('contact-dialog-description').textContent = t(producer ? 'contactDialogProducerText' : 'contactDialogCustomerText');
    $('contact-dialog-recipient').textContent = storeConfig.contactEmail;
    panel.querySelectorAll('[data-producer-field]').forEach(field => { field.hidden = !producer; });
    const workflowNotice = $('contact-workflow-notice');
    if (workflowNotice) workflowNotice.hidden = !(producer && delivery === 'direct' && capability?.joiningWorkflow === true);
    form.querySelector('[for="contact-name"]').textContent = t(producer ? 'contactPersonLabel' : 'contactNameLabel');
    form.querySelector('[for="contact-message"]').textContent = t(producer ? 'contactBusinessDescriptionLabel' : 'contactMessageLabel');
    $('contact-message').placeholder = t(producer ? 'contactBusinessDescriptionPlaceholder' : 'contactMessagePlaceholder');
    panel.querySelectorAll('[data-join-product-type]').forEach(label => {
      const type = joiningProductTypes.find(type => type.id === label.dataset.joinProductType);
      if (type) label.textContent = type[document.documentElement.lang];
    });
    form.querySelector('.contact-delivery').hidden = direct;
    $('contact-security').hidden = delivery !== 'direct' || !capability?.enabled;
    $('contact-use-email').hidden = delivery !== 'direct';
    $('contact-use-email').disabled = busy;
    $('contact-delivery-note').textContent = t(delivery === 'direct' ? sendError || directStatus : delivery === 'demo' ? 'contactDemoNotice' : 'contactDraftNotice');
    $('contact-primary-label').textContent = t(busy ? delivery === 'direct' ? 'contactSending' : 'contactWorking' : delivery === 'direct' ? sendError ? 'contactRetrySending' : producer ? 'contactProducerAction' : 'contactSendMessage' : delivery === 'demo' ? 'contactPreviewSend' : 'contactPrepareDraft');
    $('contact-primary').disabled = busy || !emailLink(storeConfig.contactEmail) || (delivery === 'direct' && (!capability?.enabled || !token));
    $('contact-message-count').textContent = t('contactMessageCount', { count: $('contact-message').value.length });
    form.hidden = state === 'draft' || state === 'demo' || state === 'sent';
    form.setAttribute('aria-busy', String(busy));
    form.querySelectorAll('input,textarea,select').forEach(input => { input.disabled = busy || (!producer && Boolean(input.closest('[data-producer-field]'))); });
    form.querySelectorAll('[name="contact-delivery"]').forEach(input => { input.checked = input.value === delivery; });
    $('contact-result').hidden = state !== 'draft' && state !== 'demo' && state !== 'sent';
    $('contact-result-title').textContent = t(state === 'sent' ? producer ? 'contactJoiningAcceptedTitle' : 'contactAcceptedTitle' : state === 'demo' ? 'contactDemoResultTitle' : 'contactDraftResultTitle');
    $('contact-result-text').textContent = t(state === 'sent' ? producer ? 'contactJoiningAcceptedText' : 'contactAcceptedText' : state === 'demo' ? 'contactDemoResultText' : 'contactDraftResultText');
    $('contact-edit-message').textContent = t(state === 'sent' ? 'contactAnotherMessage' : 'contactEditMessage');
    $('contact-open-email').hidden = state !== 'draft';
    $('contact-copy-message').hidden = state !== 'draft';
    $('contact-field-error').hidden = !errorField;
    $('contact-field-error').textContent = errorField ? t('contactError' + errorField[0].toUpperCase() + errorField.slice(1)) : '';
  }

  function clearError() {
    errorField = '';
    form.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
  }

  function open(trigger) {
    generation++;
    const currentSession = ++session;
    clearChallenge();
    capability = null;
    directStatus = 'contactDirectChecking';
    sendError = '';
    if (direct) delivery = 'direct';
    const nextAudience = trigger.dataset.contact === 'producer' ? 'producer' : 'customer';
    if (nextAudience !== audience) {
      for (const id of ['contact-message', 'contact-business', 'contact-location', 'contact-phone', 'contact-business-type']) $(id).value = '';
      form.querySelectorAll('[name="productTypes"]').forEach(input => { input.checked = false; });
    }
    audience = nextAudience;
    opener = trigger;
    state = 'editing';
    clearError();
    $('contact-copy-status').textContent = '';
    $('contact-copy-text').hidden = true;
    document.querySelectorAll('dialog[open]').forEach(other => other.close());
    const nextDropdown = nextAudience === 'producer' ? trigger.closest('[data-joining-dropdown]') : null;
    document.querySelectorAll('[data-joining-dropdown]').forEach(details => { if (details !== nextDropdown) details.open = false; });
    dropdown = nextDropdown;
    if (dropdown) {
      dropdown.querySelector('[data-joining-slot]').append(panel);
      panel.classList.add('contact-inline-panel');
      panel.setAttribute('role', 'region');
    } else {
      dialog.append(panel);
      panel.classList.remove('contact-inline-panel');
      panel.removeAttribute('role');
    }
    render();
    if (!dropdown) {
      dialog.showModal();
      document.body.classList.add('dialog-open');
      (innerWidth <= 600 ? $('contact-dialog-title') : $('contact-name')).focus({ preventScroll: true });
    }
    if (delivery === 'direct') prepareDirect(currentSession);
  }

  document.querySelectorAll('[data-contact]').forEach(link => {
    if (link.tagName === 'SUMMARY') return;
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', 'contact-dialog');
  });
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-contact]');
    if (!trigger || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (trigger.tagName === 'SUMMARY') return;
    event.preventDefault();
    open(trigger);
  });
  form.addEventListener('change', event => {
    if (!direct && event.target.name === 'contact-delivery') { delivery = event.target.value === 'demo' ? 'demo' : 'draft'; clearError(); render(); }
    if (event.target.name === 'productTypes') { clearError(); sendError = ''; render(); }
  });
  form.addEventListener('input', event => { if (event.target.name !== 'contact-delivery') { clearError(); sendError = ''; render(); } });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (state === 'working') return;
    if (delivery === 'direct' && (!capability?.enabled || !token)) return;
    clearError();
    let message;
    try {
      message = normalizeContactMessage({ audience, name: $('contact-name').value, email: $('contact-email').value, business: $('contact-business').value,
        location: $('contact-location').value, phone: $('contact-phone').value, businessType: $('contact-business-type').value,
        productTypes: [...form.querySelectorAll('[name="productTypes"]:checked')].map(input => input.value), message: $('contact-message').value });
    } catch (error) {
      errorField = error.field || 'message';
      render();
      const field = errorField === 'productTypes' ? $('contact-product-types-field') : errorField === 'businessType' ? $('contact-business-type') : $('contact-' + errorField);
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
    const version = ++generation;
    if (delivery === 'draft') {
      draftBody = audience === 'producer' ? contactEmailText(message, document.documentElement.lang) :
        [t('contactNameLabel') + ': ' + message.name, t('contactReplyEmail') + ': ' + message.email, '', message.message].join('\n');
      const subject = audience === 'producer' ? t('contactJoiningSubject') + ' | ' + message.business : t('contactCustomerSubject');
      const href = emailLink(storeConfig.contactEmail, subject, draftBody);
      if (!href) { errorField = 'email'; render(); return; }
      $('contact-open-email').href = href;
      state = 'draft';
    } else if (delivery === 'direct') {
      state = 'working';
      sendError = '';
      render();
      try {
        const response = await fetch(endpoint, {
          method: 'POST', credentials: 'same-origin', redirect: 'error', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...message, language: document.documentElement.lang, website: $('contact-website').value, turnstileToken: token }),
          signal: AbortSignal.timeout(20000),
        });
        const result = await response.json();
        if (version !== generation || !isOpen()) return;
        if (response.ok && result.ok === true && result.accepted === true) state = 'sent';
        else {
          state = 'editing';
          sendError = result.error === 'rate_limited' ? 'contactRateLimited' : result.error === 'verification_failed' ? 'contactVerificationFailed' : result.error === 'invalid_contact' ? 'contactServiceInvalid' : result.error === 'capture_unavailable' ? 'contactServiceUnavailable' : result.error === 'delivery_failed' ? 'contactDeliveryFailed' : 'contactDeliveryUnknown';
        }
      } catch {
        if (version !== generation || !isOpen()) return;
        state = 'editing';
        sendError = 'contactDeliveryUnknown';
      } finally {
        if (version === generation && isOpen()) {
          token = '';
          if (state === 'editing' && widget !== null && window.turnstile) window.turnstile.reset(widget);
        }
      }
    } else {
      state = 'working';
      render();
      await new Promise(resolve => setTimeout(resolve, 600));
      if (version !== generation || !isOpen()) return;
      state = 'demo';
    }
    render();
    if (state !== 'editing') $('contact-result-title').focus();
  });
  $('contact-edit-message').addEventListener('click', () => {
    if (state === 'sent') $('contact-message').value = '';
    generation++; state = 'editing'; $('contact-copy-text').hidden = true; $('contact-copy-status').textContent = '';
    sendError = '';
    if (delivery === 'direct') { token = ''; if (widget !== null && window.turnstile) window.turnstile.reset(widget); }
    render(); $('contact-message').focus();
  });
  $('contact-use-email').addEventListener('click', () => {
    session++; clearChallenge(); delivery = 'draft'; capability = null; sendError = ''; state = 'editing';
    clearError(); render(); $('contact-message').focus();
  });
  $('contact-copy-message').addEventListener('click', async () => {
    if (state !== 'draft') return;
    const version = generation;
    const body = draftBody;
    try {
      await navigator.clipboard.writeText(body);
      if (version === generation && isOpen() && state === 'draft' && body === draftBody) $('contact-copy-status').textContent = t('contactCopied');
    } catch {
      if (version !== generation || !isOpen() || state !== 'draft' || body !== draftBody) return;
      $('contact-copy-text').value = body;
      $('contact-copy-text').hidden = false;
      $('contact-copy-text').focus();
      $('contact-copy-text').select();
      $('contact-copy-status').textContent = t('contactCopyManual');
    }
  });
  function closed() {
    if (isOpen()) return;
    generation++; session++; clearChallenge(); state = 'editing';
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-joining-dropdown]').forEach(details => {
    details.addEventListener('toggle', () => {
      if (details.open) open(details.querySelector('summary'));
      else if (details.contains(panel)) closed();
    });
    details.addEventListener('keydown', event => {
      if (event.key === 'Escape' && details.open) { event.preventDefault(); details.open = false; }
    });
  });
  $('contact-close').addEventListener('click', () => {
    if (dropdown?.contains(panel)) dropdown.open = false;
    else dialog.close();
  });
  dialog.addEventListener('close', closed);
  render();
  return { render };
}
