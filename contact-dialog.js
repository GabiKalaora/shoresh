import { storeConfig } from './config.js';
import { emailLink, normalizeContactMessage } from './contact-model.js';

export function initContactDialog({ t }) {
  const $ = id => document.getElementById(id);
  const dialog = $('contact-dialog');
  if (!dialog) return null;
  const form = $('contact-message-form');
  const direct = storeConfig.contactDelivery === 'direct';
  const endpoint = new URL('./api/contact', document.baseURI);
  let audience = 'customer';
  let delivery = direct ? 'direct' : new URLSearchParams(location.search).get('contact_delivery') === 'demo' ? 'demo' : 'draft';
  let state = 'editing', opener = null, generation = 0, draftBody = '', errorField = '';
  let session = 0, capability = null, token = '', widget = null, challengeScript;
  let directStatus = 'contactDirectChecking', sendError = '';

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
      if (version !== session || !dialog.open || delivery !== 'direct') return;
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
      if (version !== session || !dialog.open || delivery !== 'direct') return;
      if (!window.turnstile?.render) throw new Error('challenge_unavailable');
      widget = window.turnstile.render($('contact-security'), {
        sitekey: result.turnstileSiteKey, action: 'contact', language: document.documentElement.lang,
        size: innerWidth <= 600 ? 'compact' : 'normal',
        callback: value => { if (version === session && dialog.open) { token = value; directStatus = 'contactDirectNotice'; render(); } },
        'expired-callback': () => { if (version === session && dialog.open) { token = ''; directStatus = 'contactDirectVerify'; render(); } },
        'error-callback': () => { if (version === session && dialog.open) { token = ''; directStatus = 'contactChallengeUnavailable'; render(); } },
      });
    } catch {
      challengeScript = null;
      if (version === session && dialog.open && delivery === 'direct') {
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
    $('contact-business-field').hidden = !producer;
    $('contact-business').disabled = !producer || busy;
    form.querySelector('.contact-delivery').hidden = direct;
    $('contact-security').hidden = delivery !== 'direct' || !capability?.enabled;
    $('contact-use-email').hidden = delivery !== 'direct';
    $('contact-use-email').disabled = busy;
    $('contact-delivery-note').textContent = t(delivery === 'direct' ? sendError || directStatus : delivery === 'demo' ? 'contactDemoNotice' : 'contactDraftNotice');
    $('contact-primary-label').textContent = t(busy ? delivery === 'direct' ? 'contactSending' : 'contactWorking' : delivery === 'direct' ? sendError ? 'contactRetrySending' : 'contactSendMessage' : delivery === 'demo' ? 'contactPreviewSend' : 'contactPrepareDraft');
    $('contact-primary').disabled = busy || !emailLink(storeConfig.contactEmail) || (delivery === 'direct' && (!capability?.enabled || !token));
    $('contact-message-count').textContent = t('contactMessageCount', { count: $('contact-message').value.length });
    form.hidden = state === 'draft' || state === 'demo' || state === 'sent';
    form.setAttribute('aria-busy', String(busy));
    form.querySelectorAll('input,textarea').forEach(input => { input.disabled = busy || (input.id === 'contact-business' && !producer); });
    form.querySelectorAll('[name="contact-delivery"]').forEach(input => { input.checked = input.value === delivery; });
    $('contact-result').hidden = state !== 'draft' && state !== 'demo' && state !== 'sent';
    $('contact-result-title').textContent = t(state === 'sent' ? 'contactAcceptedTitle' : state === 'demo' ? 'contactDemoResultTitle' : 'contactDraftResultTitle');
    $('contact-result-text').textContent = t(state === 'sent' ? 'contactAcceptedText' : state === 'demo' ? 'contactDemoResultText' : 'contactDraftResultText');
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
    if (nextAudience !== audience) { $('contact-message').value = ''; $('contact-business').value = ''; }
    audience = nextAudience;
    opener = trigger;
    state = 'editing';
    clearError();
    $('contact-copy-status').textContent = '';
    $('contact-copy-text').hidden = true;
    document.querySelectorAll('dialog[open]').forEach(other => other.close());
    render();
    dialog.showModal();
    document.body.classList.add('dialog-open');
    (innerWidth <= 600 ? $('contact-dialog-title') : $('contact-name')).focus({ preventScroll: true });
    if (delivery === 'direct') prepareDirect(currentSession);
  }

  document.querySelectorAll('[data-contact]').forEach(link => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', 'contact-dialog');
  });
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-contact]');
    if (!trigger || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(trigger);
  });
  form.addEventListener('change', event => {
    if (!direct && event.target.name === 'contact-delivery') { delivery = event.target.value === 'demo' ? 'demo' : 'draft'; clearError(); render(); }
  });
  form.addEventListener('input', event => { if (event.target.name !== 'contact-delivery') { clearError(); sendError = ''; render(); } });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (state === 'working') return;
    if (delivery === 'direct' && (!capability?.enabled || !token)) return;
    clearError();
    let message;
    try {
      message = normalizeContactMessage({ audience, name: $('contact-name').value, email: $('contact-email').value, business: $('contact-business').value, message: $('contact-message').value });
    } catch (error) {
      errorField = error.field || 'message';
      render();
      $('contact-' + errorField).setAttribute('aria-invalid', 'true');
      $('contact-' + errorField).focus();
      return;
    }
    const version = ++generation;
    if (delivery === 'draft') {
      draftBody = [t('contactNameLabel') + ': ' + message.name, t('contactReplyEmail') + ': ' + message.email,
        ...(message.business ? [t('contactBusinessLabel') + ': ' + message.business] : []), '', message.message].join('\n');
      const href = emailLink(storeConfig.contactEmail, t(audience === 'producer' ? 'contactProducerSubject' : 'contactCustomerSubject'), draftBody);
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
        if (version !== generation || !dialog.open) return;
        if (response.ok && result.ok === true && result.accepted === true) state = 'sent';
        else {
          state = 'editing';
          sendError = result.error === 'rate_limited' ? 'contactRateLimited' : result.error === 'verification_failed' ? 'contactVerificationFailed' : result.error === 'invalid_contact' ? 'contactServiceInvalid' : result.error === 'capture_unavailable' ? 'contactServiceUnavailable' : result.error === 'delivery_failed' ? 'contactDeliveryFailed' : 'contactDeliveryUnknown';
        }
      } catch {
        if (version !== generation || !dialog.open) return;
        state = 'editing';
        sendError = 'contactDeliveryUnknown';
      } finally {
        if (version === generation && dialog.open) {
          token = '';
          if (state === 'editing' && widget !== null && window.turnstile) window.turnstile.reset(widget);
        }
      }
    } else {
      state = 'working';
      render();
      await new Promise(resolve => setTimeout(resolve, 600));
      if (version !== generation || !dialog.open) return;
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
      if (version === generation && dialog.open && state === 'draft' && body === draftBody) $('contact-copy-status').textContent = t('contactCopied');
    } catch {
      if (version !== generation || !dialog.open || state !== 'draft' || body !== draftBody) return;
      $('contact-copy-text').value = body;
      $('contact-copy-text').hidden = false;
      $('contact-copy-text').focus();
      $('contact-copy-text').select();
      $('contact-copy-status').textContent = t('contactCopyManual');
    }
  });
  dialog.addEventListener('close', () => { generation++; session++; clearChallenge(); state = 'editing'; if (opener?.isConnected) opener.focus({ preventScroll: true }); });
  render();
  return { render };
}
