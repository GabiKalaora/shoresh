import { getAvailableDeliveryDates } from './schedule.js';

export const CART_KEY = 'shoresh-cart-v1';
export function normalizeCart(value, catalog) {
  const byId = new Map(catalog.map(product => [product.id, product]));
  const quantities = new Map();
  for (const item of Array.isArray(value?.items) ? value.items : []) {
    if (!item || !byId.has(item.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) continue;
    quantities.set(item.id, Math.min(20, (quantities.get(item.id) || 0) + item.quantity));
  }
  return { version: 1, items: [...quantities].map(([id,quantity]) => ({id,quantity})),
    cityId: typeof value?.cityId === 'string' ? value.cityId : '',
    deliveryDate: typeof value?.deliveryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.deliveryDate) ? value.deliveryDate : '' };
}
export function addCartItem(cart, id, quantity, catalog) {
  if (!catalog.some(product => product.id === id)) throw new Error('Unknown product');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new RangeError('Quantity must be from 1 to 20');
  const next = normalizeCart(cart, catalog);
  const existing = next.items.find(item => item.id === id);
  if ((existing?.quantity || 0) + quantity > 20) throw new RangeError('Quantity limit reached');
  if (existing) existing.quantity += quantity; else next.items.push({id,quantity});
  return next;
}
export function updateCartItem(cart, id, quantity, catalog) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) throw new RangeError('Quantity must be from 0 to 20');
  const next = normalizeCart(cart, catalog);
  next.items = quantity === 0 ? next.items.filter(item => item.id !== id) : next.items.map(item => item.id === id ? {...item,quantity} : item);
  return next;
}
export function cartSummary(cart, catalog) {
  const byId = new Map(catalog.map(product => [product.id, product]));
  const items = normalizeCart(cart, catalog).items;
  const lines = items.map(item => ({...item,product:byId.get(item.id)}));
  const priced = lines.every(line => Number.isFinite(line.product.price) && line.product.price > 0);
  return { lines, count: items.reduce((sum,item)=>sum+item.quantity,0),
    subtotal: priced ? lines.reduce((sum,line)=>sum+Math.round(line.product.price*100)*line.quantity,0)/100 : null,
    hasFriday: lines.some(line=>line.product.fulfillment==='friday'),
    mixed: lines.some(line=>line.product.fulfillment==='friday') && lines.some(line=>line.product.fulfillment!=='friday') };
}
export function cartDeliveryDates(cart, now, config, catalog) {
  const summary = cartSummary(cart,catalog);
  if (!summary.lines.length) return [];
  const standard = getAvailableDeliveryDates(now,config,{cityId:cart.cityId,fulfillment:'standard'});
  if (!summary.hasFriday) return standard;
  const friday = getAvailableDeliveryDates(now,config,{cityId:cart.cityId,fulfillment:'friday'});
  if (!summary.mixed) return friday;
  const valid = new Set(standard.map(item=>item.key));
  return friday.filter(item=>valid.has(item.key));
}
