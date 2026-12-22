export function emailLink(address, subject = '') {
  if (typeof address !== 'string' || address.length > 254 ||
      !/^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(address)) return null;
  if (typeof subject !== 'string' || /[\u0000-\u001f\u007f]/.test(subject)) return null;
  const recipient = address.split('@').map(encodeURIComponent).join('@');
  return 'mailto:' + recipient + (subject ? '?subject=' + encodeURIComponent(subject) : '');
}
