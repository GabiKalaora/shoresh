import { products } from './catalog-data.js';
import { storeConfig } from './config.js';
import { normalizeAttribution, normalizeInterest, WAITLIST_PRIVACY_VERSION } from './waitlist-model.js';

export function interestAttribution(search, previous = {}) {
  const current = normalizeAttribution(new URLSearchParams(search));
  return Object.keys(current).length ? current : normalizeAttribution(previous);
}

export function interestPayload(form, language, attribution) {
  return normalizeInterest({ ...form, language, attribution, privacyVersion: WAITLIST_PRIVACY_VERSION });
}

export function initInterest({ t, getLanguage }) {
  const settings = storeConfig.interest;
  const dialog = document.getElementById('interest-dialog');
  if (!settings?.enabled || !dialog) return null;
  const $ = id => document.getElementById(id);
  const form = $('interest-form');
  const boxes = products.filter(product => product.group === 'boxes');
  const storageKey = 'shoresh-interest-attribution';
  let previous = {};
  try { previous = JSON.parse(sessionStorage.getItem(storageKey) || '{}'); } catch {}
  const attribution = interestAttribution(location.search, previous);
  try { sessionStorage.setItem(storageKey, JSON.stringify(attribution)); } catch {}
  let kind = 'customer', availability = null, busy = false, token = '', widget = null, generation = 0;
  let message = 'interestChecking';
  let outcome = '';
  let challengeScript;

  function render() {
    const producer = kind === 'producer';
    $('interest-title').textContent = t(producer ? 'interestProducerTitle' : 'interestCustomerTitle');
    $('interest-description').textContent = t(producer ? 'interestProducerDescription' : 'interestCustomerDescription');
    $('interest-consent-copy').textContent = t(producer ? 'interestProducerConsent' : 'interestCustomerConsent');
    $('interest-area-label').textContent = t(producer ? 'interestProducerArea' : 'interestArea');
    $('interest-producer-fields').hidden = !producer;
    $('interest-producer-fields').disabled = !producer;
    $('interest-box-field').hidden = producer;
    const selected = $('interest-box').value;
    const options = [{ id: 'any', title: { he: t('interestAnyBox'), en: t('interestAnyBox') } }, ...boxes];
    $('interest-box').replaceChildren(...options.map(box => {
      const option = document.createElement('option');
      option.value = box.id;
      option.textContent = box.title[getLanguage()];
      return option;
    }));
    $('interest-box').value = options.some(box => box.id === selected) ? selected : 'any';
    $('interest-submit').disabled = busy || !availability?.enabled || !token || outcome === 'interestSuccess' || outcome === 'interestRateLimited';
    $('interest-submit').textContent = t(busy ? 'interestSending' : outcome && outcome !== 'interestSuccess' ? 'interestRetry' : producer ? 'interestProducerSubmit' : 'interestSubmit');
    $('interest-status').textContent = t(outcome || message);
    $('interest-demo').hidden = !settings.reviewMode || availability?.enabled === true;
    $('interest-preview-note').hidden = !settings.reviewMode;
    form.setAttribute('aria-busy', String(busy));
    form.querySelectorAll('input,select,textarea').forEach(input => {
      input.disabled = busy || (!producer && $('interest-producer-fields').contains(input));
    });
  }

  function clearChallenge() {
    token = '';
    if (widget !== null && window.turnstile) window.turnstile.remove(widget);
    widget = null;
    $('interest-challenge').replaceChildren();
  }

  async function prepareChallenge(siteKey, version) {
    if (!window.turnstile) {
      challengeScript ||= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        const timer = setTimeout(() => reject(new Error('verification_failed')), 12000);
        script.onload = () => { clearTimeout(timer); resolve(); };
        script.onerror = () => { clearTimeout(timer); reject(new Error('verification_failed')); };
        document.head.append(script);
      });
      await challengeScript;
    }
    if (version !== generation || !dialog.open) return;
    widget = window.turnstile.render($('interest-challenge'), {
      sitekey: siteKey, action: 'waitlist', language: getLanguage(),
      callback: value => { if (version === generation && dialog.open) { token = value; message = 'interestReady'; render(); } },
      'expired-callback': () => { token = ''; message = 'interestVerification'; render(); },
      'error-callback': () => { token = ''; message = 'interestVerification'; render(); },
    });
  }

  async function open(button) {
    generation++;
    const version = generation;
    clearChallenge();
    kind = button.dataset.interest === 'producer' ? 'producer' : 'customer';
    form.reset();
    busy = false;
    availability = null;
    message = 'interestChecking';
    outcome = '';
    render();
    const selected = button.dataset.interestBox || new URLSearchParams(location.search).get('box');
    $('interest-box').value = boxes.some(box => box.id === selected) ? selected : 'any';
    $('interest-area').value = button.dataset.interestArea || '';
    document.querySelectorAll('dialog[open]').forEach(other => other.close());
    dialog.showModal();
    document.body.classList.add('dialog-open');
    $('interest-email').focus();
    try {
      const response = await fetch(new URL(settings.endpoint, document.baseURI), {
        credentials: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      const status = response.ok ? await response.json() : { enabled: false };
      if (version !== generation || !dialog.open) return;
      availability = status.enabled === true && typeof status.turnstileSiteKey === 'string' ? status : { enabled: false };
      message = availability.enabled ? 'interestVerification' : settings.reviewMode ? 'interestReviewUnavailable' : 'interestUnavailable';
      render();
      if (availability.enabled) await prepareChallenge(status.turnstileSiteKey, version);
    } catch {
      if (version === generation && dialog.open) {
        message = availability?.enabled ? 'interestChallengeUnavailable' : 'interestStatusUnavailable';
        if (!availability?.enabled) availability = { enabled: false };
        render();
      }
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-interest]');
    if (button) { event.preventDefault(); open(button); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !availability?.enabled || !token || !form.reportValidity()) return;
    let payload;
    try {
      payload = interestPayload({
        kind, email: $('interest-email').value, area: $('interest-area').value,
        boxId: kind === 'producer' ? 'any' : $('interest-box').value,
        businessName: $('interest-business').value, note: $('interest-note').value,
        consent: $('interest-consent').checked,
      }, getLanguage(), attribution);
    } catch { outcome = 'interestInvalid'; render(); return; }
    const version = generation;
    busy = true;
    outcome = '';
    render();
    try {
      const response = await fetch(new URL(settings.endpoint, document.baseURI), {
        method: 'POST', credentials: 'same-origin', redirect: 'error', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, website: $('interest-website').value, turnstileToken: token }),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json();
      if (version !== generation || !dialog.open) return;
      if (response.ok && result.ok === true && typeof result.confirmationSent === 'boolean') {
        outcome = result.confirmationSent ? 'interestSuccess' : 'interestEmailDelayed';
      } else {
        outcome = result.error === 'rate_limited' ? 'interestRateLimited' : result.error === 'verification_failed' ? 'interestVerification' : result.error === 'invalid_input' || result.error === 'consent_required' ? 'interestInvalid' : 'interestUnavailable';
      }
    } catch { if (version === generation && dialog.open) outcome = 'interestNetworkError'; }
    finally {
      if (version === generation && dialog.open) {
        busy = false;
        token = '';
        render();
        if (widget !== null && window.turnstile) window.turnstile.reset(widget);
      }
    }
  });
  form.addEventListener('input', () => {
    if (outcome && !busy) { outcome = ''; message = token ? 'interestReady' : 'interestVerification'; render(); }
  });
  $('interest-demo').addEventListener('click', () => { outcome = 'interestDemoSuccess'; render(); });
  dialog.addEventListener('close', () => { generation++; clearChallenge(); busy = false; });
  document.querySelectorAll('[data-review-banner]').forEach(element => { element.hidden = !settings.reviewMode; });
  render();
  return { render };
}
