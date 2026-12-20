export function getBrandedUrl(location, publicOrigin) {
  if (location.hostname !== 'gabikalaora.github.io' || !/^\/shoresh(?:\/|$)/.test(location.pathname)) return null;
  let target;
  try { target = new URL(publicOrigin); } catch { return null; }
  if (target.protocol !== 'https:' || target.username || target.password || target.hostname === location.hostname) return null;
  target.pathname = location.pathname.slice('/shoresh'.length) || '/';
  target.search = location.search || '';
  target.hash = location.hash || '';
  return target.href;
}
