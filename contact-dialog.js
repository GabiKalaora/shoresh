import { storeConfig } from './config.js';
import { emailLink, normalizeContactMessage } from './contact-model.js';

export function initContactDialog({ t }) {
  const $ = id => document.getElementById(id);
  const dialog = $('contact-dialog');
  if (!dialog) return null;
  const form = $('contact-message-form');
  let audience = 'customer';
  let delivery = new URLSearchParams(location.search).get('contact_delivery') === 'demo' ? 'demo' : 'draft';
  let state = 'editing', opener = null, generation = 0, draftBody = '', errorField = '';

  function render() {
    const producer = audience === 'producer';
    const busy = state === 'working';
    $('contact-dialog-audience').textContent = t(producer ? 'contactProducerTitle' : 'contactCustomerTitle');
    $('contact-dialog-title').textContent = t(producer ? 'contactDialogProducerTitle' : 'contactDialogCustomerTitle');
    $('contact-dialog-description').textContent = t(producer ? 'contactDialogProducerText' : 'contactDialogCustomerText');
    $('contact-dialog-recipient').textContent = storeConfig.contactEmail;
    $('contact-business-field').hidden = !producer;
    $('contact-business').disabled = !producer || busy;
    $('contact-delivery-note').textContent = t(delivery === 'demo' ? 'contactDemoNotice' : 'contactDraftNotice');
    $('contact-primary-label').textContent = t(busy ? 'contactWorking' : delivery === 'demo' ? 'contactPreviewSend' : 'contactPrepareDraft');
    $('contact-primary').disabled = busy || !emailLink(storeConfig.contactEmail);
    $('contact-message-count').textContent = t('contactMessageCount', { count: $('contact-message').value.length });
    form.hidden = state === 'draft' || state === 'demo';
    form.setAttribute('aria-busy', String(busy));
    form.querySelectorAll('input,textarea').forEach(input => { input.disabled = busy || (input.id === 'contact-business' && !producer); });
    form.querySelectorAll('[name="contact-delivery"]').forEach(input => { input.checked = input.value === delivery; });
    $('contact-result').hidden = state !== 'draft' && state !== 'demo';
    $('contact-result-title').textContent = t(state === 'demo' ? 'contactDemoResultTitle' : 'contactDraftResultTitle');
    $('contact-result-text').textContent = t(state === 'demo' ? 'contactDemoResultText' : 'contactDraftResultText');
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
    if (event.target.name === 'contact-delivery') { delivery = event.target.value; clearError(); render(); }
  });
  form.addEventListener('input', event => { if (event.target.name !== 'contact-delivery') { clearError(); render(); } });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (state === 'working') return;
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
    } else {
      state = 'working';
      render();
      await new Promise(resolve => setTimeout(resolve, 600));
      if (version !== generation || !dialog.open) return;
      state = 'demo';
    }
    render();
    $('contact-result-title').focus();
  });
  $('contact-edit-message').addEventListener('click', () => {
    generation++; state = 'editing'; $('contact-copy-text').hidden = true; $('contact-copy-status').textContent = '';
    render(); $('contact-message').focus();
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
  dialog.addEventListener('close', () => { generation++; state = 'editing'; if (opener?.isConnected) opener.focus({ preventScroll: true }); });
  render();
  return { render };
}
