export function phoneLink(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value) || !/^\+[0-9 ()-]+$/.test(value)) return null;
  const number = value.replace(/[ ()-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(number) ? 'tel:' + number : null;
}

export function emailLink(address, subject = '', body = '') {
  if (typeof address !== 'string' || address.length > 254 ||
      !/^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(address)) return null;
  if (typeof subject !== 'string' || /[\u0000-\u001f\u007f]/.test(subject)) return null;
  if (typeof body !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body)) return null;
  const recipient = address.split('@').map(encodeURIComponent).join('@');
  const parameters = [];
  if (subject) parameters.push('subject=' + encodeURIComponent(subject));
  if (body) parameters.push('body=' + encodeURIComponent(body));
  return 'mailto:' + recipient + (parameters.length ? '?' + parameters.join('&') : '');
}

export function normalizeContactMessage(input) {
  const fail = field => { const error = new Error('invalid_contact'); error.field = field; throw error; };
  if (!input || !['customer', 'producer'].includes(input.audience)) fail('message');
  const text = (field, limit, required = false, multiline = false) => {
    const value = input[field] ?? '';
    if (typeof value !== 'string' || value.length > limit ||
        (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) fail(field);
    const normalized = value.replace(/\r\n?/g, '\n').trim();
    if (required && !normalized) fail(field);
    return normalized;
  };
  const name = text('name', 80, true);
  const email = text('email', 254, true);
  if (!emailLink(email)) fail('email');
  return {
    audience: input.audience, name, email,
    business: input.audience === 'producer' ? text('business', 120) : '',
    message: text('message', 2000, true, true),
  };
}
