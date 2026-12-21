// Calendar math is performed in Jerusalem, regardless of the visitor's timezone.
export function wallTime(date, timeZone = 'Asia/Jerusalem') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return new Date(Date.UTC(+values.year, +values.month - 1, +values.day,
    +values.hour, +values.minute, +values.second));
}

function toInstant(wall, timeZone) {
  let candidate = new Date(wall);
  for (let attempt = 0; attempt < 3; attempt++) {
    const difference = wall.getTime() - wallTime(candidate, timeZone).getTime();
    candidate = new Date(candidate.getTime() + difference);
    if (difference === 0) break;
  }
  return candidate;
}

export function getDeliverySchedule(now = new Date(), {
  timeZone = 'Asia/Jerusalem', orderCutoffHour = 20,
} = {}) {
  const localNow = wallTime(now, timeZone);
  const cutoffWall = new Date(localNow);
  cutoffWall.setUTCDate(cutoffWall.getUTCDate() + (3 - localNow.getUTCDay() + 7) % 7);
  cutoffWall.setUTCHours(orderCutoffHour, 0, 0, 0);
  if (localNow >= cutoffWall) cutoffWall.setUTCDate(cutoffWall.getUTCDate() + 7);
  const deliveryWall = new Date(cutoffWall);
  deliveryWall.setUTCDate(deliveryWall.getUTCDate() + 2);
  deliveryWall.setUTCHours(9, 0, 0, 0);
  const cutoff = toInstant(cutoffWall, timeZone);
  const delivery = toInstant(deliveryWall, timeZone);
  const minutesLeft = Math.max(0, Math.ceil((cutoff - now) / 60000));
  return {
    cutoff, delivery,
    daysLeft: Math.floor(minutesLeft / 1440),
    hoursLeft: Math.floor(minutesLeft % 1440 / 60),
    minutesLeft: minutesLeft % 60,
    rolledOver: (localNow.getUTCDay() === 3 && localNow.getUTCHours() >= orderCutoffHour)
      || localNow.getUTCDay() === 4 || localNow.getUTCDay() === 5,
  };
}

export function isCheckoutReady(product, config) {
  if (config.sampleMode || !product || !Number.isFinite(product.price) || product.price <= 0
    || !config.checkoutCollectsDeliveryDetails) return false;
  try {
    const url = new URL(product.paymentUrl);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

const dateKey = wall => wall.toISOString().slice(0, 10);

// Proposed city routes for the presentation. A future order service must enforce real availability.
export function getAvailableDeliveryDates(now = new Date(), config = {}, { cityId, fulfillment = 'standard' } = {}) {
  const city = config.deliveryCities?.find(item => item.id === cityId);
  if (!city || !['standard', 'friday'].includes(fulfillment)) return [];
  const timeZone = config.timeZone || 'Asia/Jerusalem';
  const localNow = wallTime(now, timeZone);
  const paused = new Set(config.deliveryPausedDates || []);
  const allowedDays = new Set(city.days || [0, 1, 2, 3, 4, 5]);
  const horizon = Math.min(60, Math.max(7, config.deliveryHorizonDays || 21));
  const end = new Date(localNow); end.setUTCDate(end.getUTCDate() + horizon); end.setUTCHours(23, 59, 59, 999);
  let first;
  if (fulfillment === 'friday') {
    first = wallTime(getDeliverySchedule(now, config).delivery, timeZone);
  } else {
    first = new Date(localNow);
    if (first.getUTCHours() >= (config.orderCutoffHour ?? 20)) first.setUTCDate(first.getUTCDate() + 1);
    first.setUTCHours(9, 0, 0, 0);
    const leadDays = Math.max(1, Math.min(14, config.deliveryLeadDays ?? 2));
    let prepared = 0;
    while (prepared < leadDays) {
      first.setUTCDate(first.getUTCDate() + 1);
      if (first.getUTCDay() !== 6) prepared++;
    }
  }
  first.setUTCHours(9, 0, 0, 0);
  const dates = [];
  for (const day = new Date(first); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const weekday = day.getUTCDay(); const key = dateKey(day);
    if (weekday === 6 || !allowedDays.has(weekday) || paused.has(key) || (fulfillment === 'friday' && weekday !== 5)) continue;
    dates.push({ key, date: toInstant(day, timeZone) });
  }
  return dates;
}
